// KC Sync Live-Monitor – gemeinsamer, bewusst "fire and forget" arbeitender Sender.
//
// Wird von app.js (Verkäufe/Stornos/Auszahlungen) und time-clock-pos.js (Kommen/Gehen)
// aufgerufen. Sendet an den lokal laufenden Kassen-Companion, der es an den Manager und von
// dort an alle offenen PC-Manager-Live-Monitor-Fenster weiterreicht - rein zur Anzeige, KEIN
// Archiv, die eigentliche Buchung läuft komplett unabhängig über den bestehenden, zuverlässigen
// Sync-Kanal.
//
// Absichtlich denkbar einfach gehalten: kein Warten auf die Antwort, kein Wiederholungsversuch,
// jeder Fehler wird stillschweigend verworfen. Ein fehlendes Live-Anzeige-Ereignis ist
// hinnehmbar, eine spürbar verzögerte Kassenbedienung wäre es nicht.
(function (global) {
  'use strict';
  const LIVE_EVENT_URL = (global.KC_SYNC_LIVE_EVENT_URL) || (global.KCSyncConnection?.buildUrl('/kc-sync-live-event')) || 'http://127.0.0.1:47391/kc-sync-live-event';

  // Echte Kopplung an tatsächlichen Datenverkehr (Befund: die LED zeigte bisher nur ein festes
  // Animationsmuster, keinen echten Zusammenhang zum Netzwerkverkehr). Wird an jeder Stelle
  // aufgerufen, an der TATSÄCHLICH eine Anfrage das Gerät verlässt - die LED blitzt dadurch
  // genau dann auf, wenn wirklich etwas gesendet wird, nicht nach einem festen Rhythmus. Die
  // anschließende poll()-Aktualisierung gleicht den Zählerstand sofort ab, damit dasselbe
  // Ereignis nicht Sekunden später bei der regulären Abfrage noch ein zweites Mal als "neue"
  // Aktivität erkannt und doppelt angezeigt wird.
  function markRealActivity() {
    global.KCSyncStatusLeds?.flickerActivityLed();
    setTimeout(() => { global.KCSyncStatusLeds?.poll({ silent: true }); }, 900);
  }

  // ---- Akkustand (KASSE-AKKU-LIVE, 04.12.2026) ----------------------------------------------
  // Anlass: am 04.12. ging Kasse 1 um 17:43 aus, vermutlich war der Akku leer. Darum meldet jedes
  // Lebenszeichen den Akkustand mit (Prozent und ob das Tablet laedt) - der Mini-PC fuehrt ihn in
  // /kassen-verbindungen, die Club-App zeigt ihn in "Kassen live".
  // Quelle ist die Batterie-Schnittstelle des Browsers (navigator.getBattery). Wo der Browser sie
  // nicht anbietet (z. B. Safari auf dem iPad) oder sie verweigert, wird ehrlich "unbekannt"
  // gemeldet - niemals ein angenommener guter Wert (KICC-Regel 11: UNKNOWN nie als OK).
  const akku = { bekannt: false, stand: null, laedt: null, gemessenUm: null, grund: 'noch_nicht_gemessen' };
  function akkuLesen(b) {
    const stufe = Number(b?.level);
    if (!Number.isFinite(stufe) || stufe < 0 || stufe > 1 || typeof b.charging !== 'boolean') {
      akku.bekannt = false; akku.stand = null; akku.laedt = null; akku.grund = 'wert_ungueltig';
      return;
    }
    akku.bekannt = true; akku.stand = Math.round(stufe * 100); akku.laedt = b.charging;
    akku.gemessenUm = new Date().toISOString(); akku.grund = null;
  }
  function akkuBeobachten() {
    try {
      // Chrome gibt die Schnittstelle nur auf sicheren Seiten (https/localhost) heraus - die Tablets oeffnen die
      // Kasse aber ueber http://<Mini-PC>. Safari (iPad) kennt sie gar nicht. Beides getrennt melden, damit man
      // in der Club-App sieht, warum der Wert fehlt.
      if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') {
        akku.grund = global.isSecureContext === false ? 'keine_sichere_seite' : 'nicht_unterstuetzt';
        return;
      }
      navigator.getBattery().then((b) => {
        akkuLesen(b);
        const neu = () => akkuLesen(b);
        b.addEventListener?.('levelchange', neu);
        b.addEventListener?.('chargingchange', neu);
      }).catch(() => { akku.grund = 'nicht_verfuegbar'; });
    } catch (e) { akku.grund = 'nicht_verfuegbar'; }
  }
  // KC-KASSE-AKKU-WARNUNG (16.12.2026): der an DIESER Kasse eingestellte Grenzwert geht mit, damit der
  // PC-Manager mit demselben Wert warnt. null = Warnung an der Kasse aus oder Baustein nicht geladen.
  function akkuWarnAb() {
    try { const w = global.KCAkkuWarnung ? global.KCAkkuWarnung.grenze() : null; return typeof w === 'number' ? w : null; } catch (e) { return null; }
  }
  function akkuMeldung() {
    return akku.bekannt
      ? { stand: akku.stand, laedt: akku.laedt, gemessenUm: akku.gemessenUm, warnAb: akkuWarnAb() }
      : { stand: null, laedt: null, unbekannt: true, grund: akku.grund || 'unbekannt' };
  }
  akkuBeobachten();

  // ---- Lebenszeichen ---------------------------------------------------------------------
  // BEFUND aus dem Betrieb: der Manager erfuhr nur dann von einer Kasse, wenn diese ein
  // Ereignis meldete - also praktisch erst nach dem ersten Verkauf. Bis dahin stand dort
  // "Noch nie verbunden", obwohl die Kasse laengst offen und angemeldet war. Eine
  // Verbindungsanzeige, die in Wahrheit den letzten Umsatz zeigt, ist irrefuehrend: am
  // Markttag steht jemand davor und weiss nicht, ob die Kasse angebunden ist.
  //
  // Deshalb meldet sich eine geoeffnete Kasse jetzt von sich aus alle 30 Sekunden. Das
  // Lebenszeichen ist als eigene Art gekennzeichnet, damit es im Live-Monitor nicht die
  // echten Verkaeufe ueberdeckt - es dient nur der Verbindungsanzeige.
  function sendeLebenszeichen() {
    if (global.document?.hidden) return; // KASSE-STANDBY: bei dunklem Bildschirm meldet sich die Kasse ab (screen_off), siehe unten
    try {
      sendLiveEvent('heartbeat', {
        registerId: global.KCSyncConnection?.config?.registerId || null,
        registerName: document.getElementById('registerName')?.textContent?.trim() || null,
        // KC System Check / Leitstand: nur technische Betriebsdaten, keine Bon-/Artikeldaten.
        programId: 'kc-marktkasse',
        version: global.__kcVersion || null,
        queueDepth: global.KCSyncNachreichen?.offene?.() ?? (() => {
          try { return JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]').length; }
          catch (e) { return null; }
        })(),
        offenSeit: startZeit,
        akku: akkuMeldung(),
        antwortMs: nimmAntwortMs(), // KASSE-STATISTIK: Antwortzeit des vorigen Lebenszeichens (null = nicht gemessen)
      });
    } catch (e) { /* wie alle Live-Ereignisse: Fehler sind hinnehmbar */ }
  }
  const startZeit = new Date().toISOString();
  setTimeout(sendeLebenszeichen, 3000);      // gleich nach dem Start, damit man nicht 30s wartet
  setInterval(sendeLebenszeichen, 30000);

  // ---- Antwortzeit (KASSE-STATISTIK Stufe 1, 05.12.2026) ----------------------------------
  // Der Browser kann keine WLAN-Staerke oder Datenrate lesen, wohl aber messen, wie lange der Mini-PC fuer die
  // Antwort auf ein Lebenszeichen braucht. Gemessen wird nur, ohne zu warten (die Kasse bleibt "fire and forget");
  // der Wert reist im NAECHSTEN Lebenszeichen mit (antwortMs) und wird genau einmal gemeldet. Ging der Bildschirm
  // waehrend der Anfrage aus, wird nicht gemessen - die Zeit waere die Pause des Browsers, nicht die Leitung.
  let letzteAntwortMs = null;
  let bildschirmWechsel = 0;
  const uhrMs = () => (global.performance && typeof global.performance.now === 'function' ? global.performance.now() : Date.now());
  function nimmAntwortMs() { const ms = letzteAntwortMs; letzteAntwortMs = null; return ms; }

  function sendLiveEvent(type, payload) {
    try {
      markRealActivity();
      const messen = type === 'heartbeat';
      const start = messen ? uhrMs() : 0;
      const wechselVorher = bildschirmWechsel;
      const anfrage = fetch(LIVE_EVENT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, payload }),
        keepalive: true, // Anfrage darf auch überleben, falls die Seite direkt danach etwas anderes tut
      });
      (messen && anfrage && typeof anfrage.then === 'function' ? anfrage.then((r) => {
        if (r && r.ok && wechselVorher === bildschirmWechsel && !global.document?.hidden) letzteAntwortMs = Math.max(0, Math.round(uhrMs() - start));
      }) : anfrage).catch(() => { /* KC Sync nicht eingerichtet/nicht erreichbar - bewusst kein Fehler für die Kasse */ });
    } catch (e) { /* dito - niemals eine Ausnahme nach außen durchreichen */ }
  }

  // uhrVersatzMs (KC-KASSE-BON-ZEILE): nur lesen – 0, solange der Kassen-PC keine Abweichung gemeldet hat.
  global.KCSyncLiveEvent = { send: sendLiveEvent, akku: akkuMeldung, uhrVersatzMs: () => uhrVersatzMs };

  // Zuverlässige Aufzeichnung über den echten KC-Sync-Kanal (Outbox, Wiederholung,
  // Duplikatschutz - alles bereits im Companion vorhanden). Anders als sendLiveEvent() oben
  // wird ein Fehlschlag hier NICHT stillschweigend verworfen: bei mehrfachem Scheitern bekommt
  // die Bedienperson eine sichtbare Warnung, da hier die eigentliche Buchung betroffen ist.
  const RECORD_EVENT_URL = (global.KC_SYNC_RECORD_EVENT_URL) || (global.KCSyncConnection?.buildUrl('/kc-sync-record-event')) || 'http://127.0.0.1:47391/kc-sync-record-event';
  // Sicherheitsebene 2: Nachrichtenverschlüsselung für den lokalen Tablet<->Kasse-Kanal - nur
  // aktiv, wenn ein Zugangs-Schlüssel vorhanden ist (WLAN-Mehrgeräte-Fall, wo tatsächlich ein
  // Netzwerk-Hop mit Mitlese-Risiko existiert). Im reinen Loopback-Fall (Windows-Rechner selbst)
  // bleibt es unverändert unverschlüsselt - dort gibt es kein Netzwerk, das mitlesen könnte.
  // KC-KASSE-UHR-ABWEICHUNG (18.12.2026): Der Kassen-PC nimmt verschluesselte Buchungen nur an, wenn ihr Zeitstempel
  // hoechstens 60 Sekunden von seiner Uhr abweicht (Schutz gegen mitgeschnittene, spaeter wiederholte Nachrichten).
  // Ging die Uhr dieses Geraets falsch, kam deshalb KEINE Buchung mehr an - ohne Hinweis. Jetzt nennt der Kassen-PC
  // bei dieser Ablehnung seine Uhrzeit (verschluesselt mit demselben Schluessel, also nicht faelschbar); der Abstand
  // wird hier gemerkt und in den Zeitstempel eingerechnet. Die Uhr des Geraets selbst wird nicht verstellt.
  let uhrVersatzMs = 0, uhrHinweisGezeigt = false;
  async function uebernimmUhr(uhr, token) {
    try {
      const vonB64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      const keyMaterial = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
      const key = await crypto.subtle.importKey('raw', keyMaterial, 'AES-GCM', false, ['decrypt']);
      const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: vonB64(uhr.iv) }, key, vonB64(uhr.data));
      const zeit = JSON.parse(new TextDecoder().decode(klar)).serverTime;
      if (typeof zeit !== 'number' || !isFinite(zeit)) return false;
      uhrVersatzMs = zeit - Date.now();
      if (!uhrHinweisGezeigt && Math.abs(uhrVersatzMs) > 60000) {
        uhrHinweisGezeigt = true;
        const minuten = Math.max(1, Math.round(Math.abs(uhrVersatzMs) / 60000));
        try { global.setSystemHint?.(`Die Uhr dieses Geräts geht etwa ${minuten} Minute(n) ${uhrVersatzMs < 0 ? 'vor' : 'nach'} (verglichen mit dem Kassen-PC). Verkäufe werden trotzdem gesichert – bitte die Uhrzeit des Geräts richtig stellen.`, 'warn'); } catch (e) { /* egal */ }
      }
      return true;
    } catch (e) { return false; }   // nicht mit unserem Schluessel verschluesselt -> nicht glauben
  }
  async function encryptPayload(payload, token) {
    const keyMaterial = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const key = await crypto.subtle.importKey('raw', keyMaterial, 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify({ ts: Date.now() + uhrVersatzMs, payload }));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    return { encrypted: true, iv: toB64(iv), data: toB64(cipher) };
  }

  // Warteschlange fuer noch nicht gesicherte Buchungen.
  //
  // BEFUND (Tiefenpruefung): frueher wurde dreimal binnen drei Sekunden versucht und dann
  // ENDGUELTIG aufgegeben. Der Verkauf blieb zwar auf dem Geraet - die Kassensumme stimmte -,
  // aber im Manager fehlte er fuer immer. Ein WLAN-Aussetzer von zehn Sekunden am Stand
  // reichte dafuer. Zeitbuchungen, Gutscheine und Abschluesse merken sich laengst, was noch
  // nicht angekommen ist; ausgerechnet die Verkaeufe taten es nicht.
  //
  // Jetzt wandert jede nicht bestaetigte Buchung in diese Warteschlange und wird weiter
  // nachgereicht, bis der Companion sie ausdruecklich bestaetigt.
  // r141 (Paket F7) - Korrektur: Der Companion erkennt Dubletten NICHT. Jede Meldung bekommt dort
  // eine neue Ereigniskennung; kam die Bestaetigung nicht an und wurde nachgereicht, lag derselbe
  // Bon zweimal im Manager. Deshalb zaehlen die Auswertungen (Bargeld-Tagesstand im Manager,
  // Kassen-Statistik) jeden Bon jetzt nur einmal - erkannt an transactionId bzw. id/withdrawalId.
  // Mehrfaches Melden bleibt damit ungefaehrlich; nachreichen laeuft zudem nur in einem Durchgang.
  const WARTESCHLANGE_KEY = 'kc_sync_offene_buchungen_v1';
  const WARTESCHLANGE_MAX_ZEICHEN = 1500000;   // KC-F-N7: etwa ein Drittel des üblichen Gerätespeichers
  const liesWarteschlange = () => { try { return JSON.parse(localStorage.getItem(WARTESCHLANGE_KEY) || '[]'); } catch (e) { return []; } };
  const schreibWarteschlange = (liste) => {
    // Aeltestes zuerst verwerfen, falls der Speicher wirklich voll laufen sollte - dann lieber
    // die aeltesten Buchungen als gar keine neuen mehr annehmen.
    // 08.10.2026 (Gesamtpruefung): bisher still verworfen - dem Manager fehlten dann Verkaeufe ohne jeden
    // Hinweis. Die Bons bleiben auf der Kasse; jetzt wird es aber sichtbar gemeldet.
    // KC-F-N7 (22.12.2026, Prüfung fünf): Begrenzt war nur die ANZAHL (500). Große Einträge (lange Bons) konnten den
    // Gerätespeicher füllen, den auch die Bons selbst brauchen - und dann ging gar nichts mehr hinein. Jetzt zusätzlich
    // eine Größengrenze (WARTESCHLANGE_MAX_ZEICHEN), und ist der Speicher trotzdem voll, werden die ältesten Einträge
    // verworfen, bis die neuen passen. Jede Lücke wird wie bisher sichtbar gemeldet; die Bons bleiben auf der Kasse.
    let behalten = liste.slice(-500);
    const groessen = behalten.map((x) => { try { return JSON.stringify(x).length + 1; } catch (e) { return 1; } });
    let summe = groessen.reduce((a, b) => a + b, 2);
    while (behalten.length > 1 && summe > WARTESCHLANGE_MAX_ZEICHEN) { summe -= groessen.shift(); behalten.shift(); }
    for (;;) {
      try { localStorage.setItem(WARTESCHLANGE_KEY, JSON.stringify(behalten)); break; }
      catch (e) {
        if (!behalten.length) { meldeLuecke('Speicher voll – neue Buchungen können nicht an den Manager nachgemeldet werden'); return false; }
        behalten = behalten.slice(Math.max(1, Math.ceil(behalten.length / 4)));   // ein Viertel der ältesten weg, neu versuchen
      }
    }
    const verworfen = liste.length - behalten.length;
    if (verworfen) meldeLuecke(`${verworfen} ältere Buchungen konnten nicht an den Manager nachgemeldet werden (lange ohne Verbindung oder Speicher knapp)`);
    if (liste.length && !behalten.length) return false;
    return behalten.length === 0 || behalten[behalten.length - 1] === liste[liste.length - 1];
  };
  function meldeLuecke(text) {
    try { localStorage.setItem('kc_sync_nachmeldung_luecke_v1', JSON.stringify({zeit: new Date().toISOString(), text})); } catch (e) { /* egal */ }
    try { global.setSystemHint?.(`${text} – Bons bleiben auf dieser Kasse, bitte X-Bericht/Abschluss nutzen`, 'warn'); } catch (e) { /* egal */ }
  };
  // KC-KASSE-SUPERGAU-PRUEFUNG (16.12.2026): Ein wartender Bon wird an seiner EINMALIGEN Nummer (transactionId)
  // erkannt, nicht mehr an der Bon-Nummer. Vorher galten zwei verschiedene Bons mit gleicher Bon-Nummer (Zaehlung
  // neu begonnen, waehrend noch alte Bons warteten) als derselbe: der zweite wurde nicht vorgemerkt, und kam der
  // eine an, wurde der andere mit abgehakt. Buchungen ohne transactionId (Stempel, Gutschein ...) wie bisher.
  // Die Kennung wird immer aus dem Inhalt berechnet - so passen auch Eintraege, die noch nach alter Art warten.
  function kennungVon(payload) {
    return payload?.transactionId || payload?.id || payload?.bonNumber || payload?.bon || JSON.stringify(payload).slice(0, 60);
  }
  const istDerselbe = (eintrag, type, kennung) => eintrag.type === type && kennungVon(eintrag.payload) === kennung;
  // Rückgabe (r141, F6): true = die Buchung steht in der Warteschlange (schon vorher oder jetzt), false = Speicher voll.
  function merkeOffen(type, payload) {
    const liste = liesWarteschlange();
    const kennung = kennungVon(payload);
    if (liste.some((x) => istDerselbe(x, type, kennung))) return true;
    liste.push({ kennung, type, payload, seit: new Date().toISOString() });
    return schreibWarteschlange(liste);
  }
  function hakeAb(type, payload) {
    const kennung = kennungVon(payload);
    const liste = liesWarteschlange().filter((x) => !istDerselbe(x, type, kennung));
    schreibWarteschlange(liste);
  }
  // Regelmaessig nachreichen. Bewusst leise: am Stand soll niemand ein Fenster wegklicken
  // muessen, waehrend die Schlange wartet - sichtbar wird es nur ueber die Statuszeile und
  // die Startklar-Pruefung, die die offenen Buchungen ausweist.
  // KC-NACHREICHEN-OHNE-STAU (19.12.2026, zweite Prüfung Paket 4): Früher brach das Nachreichen beim ERSTEN Fehlschlag ab.
  // Lehnte der Companion eine einzelne Buchung dauerhaft ab, kam sie bei jedem Durchgang wieder zuerst dran - und keine
  // spätere Buchung erreichte je den Manager. Jetzt wird unterschieden:
  //  - keine Antwort (Netz weg, Zeitüberschreitung): aufhören und später weiter, wie bisher;
  //  - ausdrücklich abgelehnt: Buchung ans Ende, mit den übrigen weitermachen. Nach 5 Ablehnungen wandert sie in die
  //    Problemliste. Gelöscht wird nichts: die Problemliste bleibt auf dem Gerät, wird alle 30 Minuten erneut versucht
  //    und ist in der Statuszeile sichtbar (Bons bleiben ohnehin auf der Kasse).
  const PROBLEM_KEY = 'kc_sync_problem_buchungen_v1';
  const MAX_ABLEHNUNGEN = 5;
  const liesProbleme = () => { try { return JSON.parse(localStorage.getItem(PROBLEM_KEY) || '[]'); } catch (e) { return []; } };
  const schreibProbleme = (liste) => { try { localStorage.setItem(PROBLEM_KEY, JSON.stringify(liste)); } catch (e) { meldeLuecke('Speicher voll – Problemfälle der Nachmeldung können nicht gemerkt werden'); } };
  let letzterProblemVersuch = 0;
  function abgelehnt(eintrag, grund) {
    const liste = liesWarteschlange().filter((x) => !istDerselbe(x, eintrag.type, kennungVon(eintrag.payload)));
    const neu = { ...eintrag, ablehnungen: Number(eintrag.ablehnungen || 0) + 1, letzterGrund: String(grund || 'abgelehnt').slice(0, 120) };
    if (neu.ablehnungen >= MAX_ABLEHNUNGEN) {
      const probleme = liesProbleme();
      if (!probleme.some((x) => istDerselbe(x, neu.type, kennungVon(neu.payload)))) probleme.push({ ...neu, problemSeit: new Date().toISOString() });
      schreibProbleme(probleme);
      schreibWarteschlange(liste);
      zeigeProbleme();
      return;
    }
    liste.push(neu);   // ans Ende: die anderen kommen zuerst dran
    schreibWarteschlange(liste);
  }
  function zeigeProbleme() {
    const n = liesProbleme().length;
    if (n) try { global.setSystemHint?.(`${n} Buchung(en) werden vom Kassen-PC abgelehnt – sie bleiben auf dieser Kasse. Bitte X-Bericht/Abschluss nutzen und Bescheid geben.`, 'warn'); } catch (e) { /* egal */ }
  }
  async function problemeErneut() {
    const probleme = liesProbleme();
    if (!probleme.length || Date.now() - letzterProblemVersuch < 30 * 60000) return 0;
    letzterProblemVersuch = Date.now();
    let geschafft = 0;
    for (const eintrag of probleme) {
      const r = await sendeErgebnis(eintrag.type, eintrag.payload);
      if (r.status === 'offline') break;
      if (r.status === 'ok') { geschafft++; schreibProbleme(liesProbleme().filter((x) => !istDerselbe(x, eintrag.type, kennungVon(eintrag.payload)))); }
    }
    return geschafft;
  }
  // KC-NACHREICHEN-EIN-DURCHLAUF (r141, Paket F7): Takt (30 s), Startversuch und Aufrufe von außen liefen bisher
  // gleichzeitig, wenn ein Durchgang lange dauerte (5 s Zeitlimit je Buchung) – dieselbe Buchung ging dann mehrfach
  // hinaus. Jetzt läuft immer nur ein Durchgang; wer währenddessen ruft, bekommt dessen Ergebnis.
  let nachreichenLaeuft = null;
  function reicheNach() {
    if (!nachreichenLaeuft) nachreichenLaeuft = reicheNachDurchlauf().finally(() => { nachreichenLaeuft = null; });
    return nachreichenLaeuft;
  }
  async function reicheNachDurchlauf() {
    const liste = liesWarteschlange();
    let erfolgreich = 0;
    for (const eintrag of liste.slice(0, 20)) {
      const r = await sendeErgebnis(eintrag.type, eintrag.payload);
      if (r.status === 'offline') break;    // Verbindung weiterhin weg - spaeter erneut
      if (r.status === 'abgelehnt') { abgelehnt(eintrag, r.grund); continue; }
      hakeAb(eintrag.type, eintrag.payload);
      erfolgreich += 1;
    }
    erfolgreich += await problemeErneut();
    if (erfolgreich && typeof window.setSystemHint === 'function') {
      window.setSystemHint(`${erfolgreich} nachgereichte Buchung(en) gesichert`);
    }
    return erfolgreich;
  }
  setInterval(reicheNach, 30000);
  setTimeout(reicheNach, 8000);
  setTimeout(zeigeProbleme, 9000);
  global.KCSyncNachreichen = { reicheNach, offene: () => liesWarteschlange().length, probleme: () => liesProbleme().length };

  // Ein einzelner Sendeversuch. Gibt true zurueck, wenn der Companion die Uebernahme
  // ausdruecklich bestaetigt hat - alles andere gilt als nicht angekommen.
  async function sendeEinmal(type, payload) { return (await sendeErgebnis(type, payload)).status === 'ok'; }
  // Ergebnis: {status: 'ok'} | {status: 'offline'} (keine Antwort) | {status: 'abgelehnt', grund} (Companion hat geantwortet, aber nicht übernommen)
  async function sendeErgebnis(type, payload, nachUhrAbgleich = false) {
    const token = global.KCSyncConnection?.config?.token;
    let body;
    try {
      body = token ? JSON.stringify(await encryptPayload({ type, payload }, token)) : JSON.stringify({ type, payload });
    } catch (e) {
      body = JSON.stringify({ type, payload });
    }
    try {
      const antwort = await fetch(RECORD_EVENT_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
        signal: AbortSignal.timeout(5000),
      });
      const ergebnis = await antwort.json().catch(() => null);
      if (ergebnis?.recorded === true) {
        // r144 (PRUEFUNG_FUENF H4): der Kassen-PC nennt die hoechste Bonnummer dieser Kasse - darunter nie weiterzaehlen.
        if (ergebnis.hoechsteBonNr != null) { try { global.kcBonNrMindestens?.(ergebnis.hoechsteBonNr, ergebnis.registerId); } catch (e) { /* Anzeige */ } }
        return { status: 'ok' };
      }
      // Abgelehnt wegen der Uhrzeit: Abstand uebernehmen und genau EINMAL sofort neu senden.
      if (token && !nachUhrAbgleich && ergebnis?.uhr && await uebernimmUhr(ergebnis.uhr, token)) return sendeErgebnis(type, payload, true);
      // Keine verwertbare Antwort (z. B. Proxy-Fehlerseite) gilt als „nicht erreichbar“, nicht als Ablehnung.
      if (!ergebnis || typeof ergebnis !== 'object' || !('recorded' in ergebnis)) return { status: 'offline' };
      return { status: 'abgelehnt', grund: ergebnis.error || `HTTP ${antwort.status}` };
    } catch (e) { return { status: 'offline' }; }
  }

  async function recordReliableEvent(type, payload, attempt = 1) {
    // Kein separates markRealActivity() hier: sendLiveEvent() (siehe completeSale()-Aufrufe)
    // feuert für denselben Vorgang bereits und würde sonst ein zweites, dicht aufeinander
    // folgendes Aufblitzen erzeugen - für den Bediener nicht als zwei unterschiedliche
    // Ereignisse erkennbar, wirkt dann wieder wie ein künstliches Doppel-Blinken.
    // Sofort in die Warteschlange, DANN senden. Reihenfolge ist wichtig: bricht der Browser
    // mitten im Senden ab (Tablet gesperrt, Seite neu geladen), ist die Buchung trotzdem
    // vorgemerkt und wird nachgereicht.
    // KC-KASSE-MELDEFENSTER (r141, Paket F6): Hier wurde vorher ZUERST verschlüsselt (await) und erst danach vorgemerkt –
    // in dieser Lücke konnte ein Neuladen die Buchung verlieren. Das Ergebnis der Verschlüsselung wurde nicht einmal
    // benutzt (sendeErgebnis verschlüsselt selbst). Jetzt wird vor dem ersten await vorgemerkt: wer recordReliable aufruft,
    // weiß beim Rücksprung, dass die Buchung gesichert ist.
    // Rückgabe: true = angekommen oder sicher vorgemerkt; false = weder angekommen noch vormerkbar (Speicher voll).
    const vorgemerkt = merkeOffen(type, payload);
    if (await sendeEinmal(type, payload)) { hakeAb(type, payload); return true; }

    // Zwei schnelle Wiederholungen fuer den haeufigen Fall einer kurzen Stoerung.
    for (const wartezeit of [1000, 2000]) {
      await new Promise((f) => setTimeout(f, wartezeit));
      if (await sendeEinmal(type, payload)) { hakeAb(type, payload); return true; }
    }

    // Weiterhin nicht durchgekommen: die Buchung BLEIBT in der Warteschlange und wird alle
    // 30 Sekunden erneut versucht. Frueher war an dieser Stelle Schluss und der Vorgang fuer
    // den Manager verloren.
    const offen = liesWarteschlange().length;
    if (typeof window.setSystemHint === 'function') {
      window.setSystemHint(`Sicherung gerade nicht erreichbar - ${offen} Buchung(en) werden automatisch nachgereicht`, 'warn');
    }
    if (typeof window.notify === 'function') {
      window.notify('warn', `Sicherung nicht erreichbar - ${offen} Buchung(en) warten und werden automatisch nachgereicht`, 'kc-sync-record-warteschlange', 12000);
    }
    return vorgemerkt;
  }
  global.KCSyncLiveEvent.recordReliable = recordReliableEvent;

  // Leichtes Herzschlag-Signal für die Verbindungs-Ampel im PC Manager: zeigt "verbunden", auch
  // wenn gerade keine Verkäufe stattfinden - unabhängig vom eigentlichen Umsatzverkehr.
  //
  // Befund (User-Screenshot: LED-Gruppen im PC Manager blieben dauerhaft grau): hier wurde
  // bisher die sichtbare ANZEIGEBEZEICHNUNG ("Kasse 1") aus dem Kopfzeilentext gelesen - echte
  // Verkaufsereignisse senden aber die TECHNISCHE ID ("KASSE-01", state.master.registerId), die
  // auch als data-register-id an den LED-Gruppen hinterlegt ist. Beide passten nie zusammen,
  // der Herzschlag lief dadurch ins Leere.
  function registerIdFromHeader() {
    // KASSE-EINE-KENNUNG: zuerst die Kennung vom Kopplungs-Zettel. app.js wird nachgeladen - beim ersten
    // Lebenszeichen gibt es "state" oft noch nicht, dann stand hier der Kopfzeilen-Text "Kasse 1".
    const kennung = global.KCSyncConnection?.kasseId?.();
    if (kennung) return kennung;
    if (typeof state !== 'undefined' && state?.master?.registerId) return state.master.registerId;
    return document.getElementById('registerName')?.textContent?.trim() || null; // Rückfallweg, falls state (noch) nicht verfügbar ist
  }
  function erkenneGeraeteart() {
    const ua = navigator.userAgent || '';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/Android/.test(ua)) return 'Android-Gerät';
    if (/Windows/.test(ua)) return 'Windows-Rechner';
    if (/Macintosh/.test(ua)) return 'Mac';
    return 'Unbekanntes Gerät';
  }
  // KC-KASSE-HAENGER-MESSUNG: Zahlen der Hänger-Messung abholen; fehlt sie oder klemmt sie -> undefined (= unbekannt).
  function nimmTempo() { try { return global.KCHaengerMessung?.nimm?.() || undefined; } catch (e) { return undefined; } }
  function updateWartet() { try { return !!global.KCProgrammVersion?.status?.().neu; } catch (e) { return false; } }
  function programmStand() { const b = global.__kcBuild; return typeof b === 'string' && b && b !== '?' ? b.slice(0, 40) : undefined; }
  function heartbeat() {
    if (document.hidden) return; // KASSE-STANDBY: siehe bildschirmGeaendert()
    const registerId = registerIdFromHeader();
    if (registerId) sendLiveEvent('heartbeat', { registerId, geraeteart: erkenneGeraeteart(), operator: (typeof state !== 'undefined' ? state?.master?.operatorName : null) || null, akku: akkuMeldung(), antwortMs: nimmAntwortMs(), training: (typeof state !== 'undefined' ? !!state?.master?.trainingMode : false), update: updateWartet(), tempo: nimmTempo(), version: programmStand() });
    // KC-VERSIONSSTAND (17.12.2026): version = Build-Kennung der Kasse -> PC-Manager zeigt und vergleicht den Stand
    // KC-KASSE-HAENGER-MESSUNG (13.12.2026): tempo = Hänger/Bon-Dauer seit dem letzten Lebenszeichen (kc-haenger-messung.js)
    // KC-PCM-LIVE-LEDS (06.12.2026): training = Wartung -> im PC-Manager blaue LED fuer diese Kasse
    // KC-PCM-LIVE-LEDS Stufe 2: update = neue Programmversion erkannt, laedt in der naechsten Ruhepause neu (kc-programm-version.js) -> blau
  }
  // KASSE-STANDBY (05.12.2026, Fund Hansi am Weihnachtsmarkt: „Warum geht zwischendurch die Verbindung immer verloren?“):
  // Geht der Bildschirm des Tablets aus (Bildschirm-Timeout), haelt Android den Browser an - es kommen keine Lebenszeichen
  // mehr, und der Mini-PC trug nach 30 s „Verbindung verloren“ ein, obwohl nur der Bildschirm dunkel war (5x an einem
  // Vormittag). Darum meldet die Kasse sich beim Dunkelwerden ausdruecklich ab („screen_off“, keepalive - die Anfrage
  // geht auch noch raus, waehrend die Seite angehalten wird) und schweigt danach bewusst, auch wenn der Browser noch ein
  // gedrosseltes Lebenszeichen ausloesen wuerde. Wird der Bildschirm wieder hell, geht sofort ein Lebenszeichen raus;
  // der Mini-PC traegt dann „Bildschirm wieder an“ ein. Ein echter Netzausfall bei hellem Bildschirm bleibt
  // „Verbindung verloren“. Buchungen sind davon unberuehrt (eigene Warteschlange, recordReliable).
  function bildschirmGeaendert() {
    bildschirmWechsel++; // KASSE-STATISTIK: laufende Antwortzeit-Messung verwerfen
    if (document.hidden) {
      const registerId = registerIdFromHeader();
      if (registerId) sendLiveEvent('screen_off', { registerId, geraeteart: erkenneGeraeteart(), akku: akkuMeldung() });
    } else heartbeat();
  }
  document.addEventListener('visibilitychange', bildschirmGeaendert);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { heartbeat(); setInterval(heartbeat, 15000); });
  } else {
    heartbeat(); setInterval(heartbeat, 15000);
  }
})(window);
