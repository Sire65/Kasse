// KC PC-Manager – Geräte-Leiste (KC-PCM-LIVE-LEDS, Stufe 1) · 06.12.2026
//
// Wunsch Hansi: „Die Objekte in eine waagerechte Linie. Mini-PC-LED, darunter die gelbe flackernde Datenverkehr-LED, daneben
// die Kassen mit der Verbindungs-LED, darunter die flackernden gelben usw. Rot keine Verbindung, Blau Wartung, Grau nicht
// verbunden, Grün verbunden.“ – „Grün blinkend, wenn Bildschirm Standby.“ – „Lebenszeichen ja, auch klein auf der Startseite.
// Alles ordentlich gebaut und ausgerichtet, bedienerfreundlich, logisch, kein unnötiger Platz.“
// Konzept: KONZEPT_LIVE_MONITOR_LEDS.md
//
// Stufe 2 (06.12.2026): Fernseher-Spalte und Wartung „Update“ / „gesperrt“. Der Fernseher kommt aus GET /stand-geraete des
// Manager-Dienstes (Wächter-Zustand + letzte Abfrage), ebenso die gesperrten Kassen („Gerät verloren“ = Kopplung widerrufen).
// „Update“ meldet die Kasse selbst im Lebenszeichen: neue Programmversion erkannt, lädt in der nächsten Ruhepause neu.
//
// Stufe 3 (06.12.2026): echtes Netzwerkkarten-Flackern. Der Manager-Dienst zählt je Gerät jede Meldung (Zeit + Größe) und
// schickt höchstens 1×/s ein Paket „verkehr“. Hier werden die Impulse in GENAU den Abständen abgespielt, in denen die
// Meldungen ankamen; die Mini-PC-LED ist die Summe (plus Uploads der Stand-Brücke). Solange solche Pakete kommen, zählen die
// einzelnen Live-Ereignisse nicht zusätzlich (sonst doppelt). Ältere Mini-PCs ohne Zählung: weiter wie Stufe 1.
// Stufe 4 (06.12.2026): zu Hause (Fernmodus) werden die Meldungen mit ihren echten Zeitabständen nachgespielt („verzögert“),
// der Fernseher kommt aus dem Spiegel, und ist der Stand älter als 120 s, wird die Leiste gedimmt und „veraltet“ angezeigt.
//
// KC-PCM-LED-DETAILS (12.12.2026): Ein Klick auf eine LED öffnet das Infofenster (kc-geraete-info.js) – für Mini-PC, Kassen und
// Fernseher. Dafür merkt sich die Leiste, seit wann jedes Gerät seine aktuelle Farbe hat (seitWann). Ohne das Infofenster
// (älterer Stand) bleibt der bisherige Klick: Kasse -> Kasseninfo.
//
// KEIN Parallel-Core: Alle Daten kommen aus dem vorhandenen Live-Monitor (kc-live-monitor.js): Kopplungsauskunft und
// Lebenszeichen des Manager-Dienstes (/kassen-verbindungen, zu Hause der Spiegel der Stand-Brücke) und die Meldungen der
// Live-Monitor-Leitung. Hier wird nur entschieden, welche Farbe eine LED hat, und gezeichnet.
//
// Regel 5 (Status und Verkehr getrennt): Die obere LED zeigt nur den Verbindungszustand. Die untere gelbe LED leuchtet NUR,
// wenn über die Live-Monitor-Leitung wirklich eine Meldung dieses Geräts ankam – je Meldung ein kurzer Impuls, in der
// Reihenfolge der Ankunft. Kein Zufall, keine Endlosschleife. Die eigenen Abfragen des PC-Managers zählen nicht.
// Regel 11: Ohne Antwort ist nichts grün („prüft …“), ein zu alter Stand zu Hause heißt „unbekannt“.
// Regel 4: Die Kassen kommen aus der Kassenverwaltung (window.registers), keine fest eingebauten Geräte.
(function (global) {
  'use strict';
  const VERSION = '1.4.0';
  const FRISCH_SEK = 45;              // Lebenszeichen alle 15 s – wie „Verbindung prüfen“ (kc-verbindung-pruefen.js)
  const TV_FRISCH_SEK = 75;           // der Fernseher fragt alle 30 s nach – zweimal verpasst ist eine Störung
  const TV_FRISCH_FERN_SEK = 150;     // zu Hause kommt die Abfragezeit über den Spiegel (alle 30 s + Zwischenspeicher)
  const ECHT_GUELTIG_MS = 60000;      // so lange nach dem letzten Verkehrspaket gilt die echte Zählung als aktiv
  const NACHSPIEL_MAX_MS = 20000;     // zu Hause: höchstens so weit in die Zukunft nachspielen
  const SPIEGEL_ZU_ALT_SEK = 120;     // wie VERALTET_SEK im Fernmodus
  const IMPULS_MS = 45, PAUSE_MS = 45, IMPULS_LANG_MS = 90, LANG_AB_BYTES = 2048, STAU_MAX_MS = 1500;
  const doc = global.document;

  // ---------------------------------------------------------------- Zustände (reine Funktionen, getestet)
  // farbe: gruen · gruen-blink · blau · grau · pruefen · rot
  const dauer = (sek) => (sek < 90 ? `${sek} s` : sek < 5400 ? `${Math.round(sek / 60)} Min.` : `${Math.round(sek / 3600)} Std.`);

  function miniPcZustand({ dienst, fernmodus }) {
    if (dienst === null || dienst === undefined) return { farbe: 'pruefen', wort: 'prüft …', hinweis: 'Verbindung zum Mini-PC wird geprüft' };
    if (dienst === false) return { farbe: 'rot', wort: 'keine Verbindung', hinweis: fernmodus === false || fernmodus === undefined
      ? 'Der Manager-Dienst auf dem Mini-PC antwortet nicht (Port 47392) – ist das schwarze Fenster offen?'
      : 'Keine Verbindung zum Stand über das Internet' };
    if (fernmodus) {
      const alt = Math.max(0, Number(fernmodus.sekundenAlt) || 0);
      if (alt > SPIEGEL_ZU_ALT_SEK) return { farbe: 'rot', wort: 'keine Meldung', hinweis: `Der Stand hat sich seit ${dauer(alt)} nicht gemeldet – Mini-PC aus oder ohne Internet?` };
      return { farbe: 'gruen', wort: 'über Internet', hinweis: `Verbunden über das Internet – letzte Meldung vom Stand vor ${dauer(alt)}` };
    }
    return { farbe: 'gruen', wort: 'verbunden', hinweis: 'Manager-Dienst auf dem Mini-PC antwortet' };
  }

  // KC-KASSE-AKKU-WARNUNG (16.12.2026): Stufe des Akkus nach dem an der Kasse eingestellten Grenzwert (warnAb im
  // Lebenszeichen). Ohne gemeldeten Grenzwert gilt wie bisher 30 %; „rot“ ab dem halben Grenzwert (30 → 15 wie bisher).
  // Nur ein gemeldeter Stand wird bewertet – unbekannt bleibt unbekannt (null), ein ladendes Tablet ist in Ordnung.
  function akkuStufe(a) {
    if (!a || a.unbekannt || typeof a.stand !== 'number' || !Number.isFinite(a.stand)) return null;
    const ab = typeof a.warnAb === 'number' && a.warnAb >= 5 && a.warnAb <= 90 ? a.warnAb : 30;
    if (a.laedt === true || a.stand > ab) return { ton: 'ok', ab };
    return { ton: a.stand <= Math.max(5, Math.floor(ab / 2)) ? 'rot' : 'warn', ab };
  }
  function kasseZustand({ dienst, fernmodus, gekoppelt, lebenszeichen, training, update, gesperrt, akku }) {
    if (dienst === null || dienst === undefined) return { farbe: 'pruefen', wort: 'prüft …', hinweis: 'Verbindung wird geprüft' };
    if (dienst === false) return { farbe: 'rot', wort: 'keine Verbindung', hinweis: 'Der Mini-PC antwortet nicht – der Zustand der Kasse ist darum unbekannt' };
    if (fernmodus && Number(fernmodus.sekundenAlt) > SPIEGEL_ZU_ALT_SEK) {
      return { farbe: 'pruefen', wort: 'unbekannt', hinweis: `Der letzte Stand vom Mini-PC ist ${dauer(Math.round(Number(fernmodus.sekundenAlt)))} alt – ob die Kasse jetzt verbunden ist, lässt sich nicht sagen` };
    }
    if (!gekoppelt && gesperrt) return { farbe: 'blau', wort: 'gesperrt', hinweis: 'Wartung: Diese Kasse ist als verloren gesperrt (Kopplung widerrufen). Neu koppeln hebt die Sperre auf.' };
    if (!gekoppelt) return { farbe: 'grau', wort: 'nicht gekoppelt', hinweis: 'Diese Kasse ist nicht mit dem Mini-PC gekoppelt' };
    if (!lebenszeichen) return { farbe: 'grau', wort: 'nicht verbunden', hinweis: 'Seit dem Start des Mini-PCs hat sich diese Kasse noch nicht gemeldet' };
    const sek = Math.max(0, Number(lebenszeichen.zuletztGehoertVorSek) || 0);
    if (lebenszeichen.standby) return { farbe: 'gruen-blink', wort: 'Bildschirm aus', hinweis: 'Verbunden – der Bildschirm des Tablets ist aus (Standby). Sobald jemand es anfasst, meldet es sich wieder.' };
    if (sek <= FRISCH_SEK) {
      if (update) return { farbe: 'blau', wort: 'Update', hinweis: `Wartung: Die Kasse hat eine neue Programmversion erkannt und lädt in der nächsten Ruhepause neu – zuletzt gehört vor ${dauer(sek)}` };
      if (training) return { farbe: 'blau', wort: 'Training', hinweis: `Wartung: Die Kasse ist im Trainingsmodus – zuletzt gehört vor ${dauer(sek)}` };
      // KC-KASSE-AKKU-WARNUNG: Die Verbindungs-LED bleibt grün (die Kasse IST verbunden) – das Wort darunter warnt.
      const st = akkuStufe(akku);
      if (st && st.ton !== 'ok') return { farbe: 'gruen', wort: `Akku ${akku.stand} %`, akkuWarnung: st.ton,
        hinweis: `Verbunden – Akku ${akku.stand} %, das Tablet lädt nicht (Warnung ab ${st.ab} %). Bitte Ladegerät anschließen. Zuletzt gehört vor ${dauer(sek)}` };
      return { farbe: 'gruen', wort: 'verbunden', hinweis: `Verbunden – zuletzt gehört vor ${dauer(sek)}` };
    }
    return { farbe: 'rot', wort: 'keine Verbindung', hinweis: `Kein Lebenszeichen seit ${dauer(sek)} – ist die Kasse noch geöffnet?` };
  }

  // Fernseher (Stufe 2): Wächter-Zustand und letzte Abfrage aus GET /stand-geraete. geraete = null heißt: unbekannt.
  function fernseherZustand({ dienst, fernmodus, geraete }) {
    if (dienst === null || dienst === undefined) return { farbe: 'pruefen', wort: 'prüft …', hinweis: 'Verbindung wird geprüft' };
    if (dienst === false) return { farbe: 'rot', wort: 'keine Verbindung', hinweis: 'Der Mini-PC antwortet nicht – der Zustand des Fernsehers ist darum unbekannt' };
    const tv = geraete && geraete.fernseher;
    if (fernmodus) {
      if (!tv) return { farbe: 'pruefen', wort: 'unbekannt', hinweis: 'Der Stand meldet den Fernseher noch nicht über das Internet – Mini-PC-Update nötig?' };
      const alt = Number(geraete.fernmodus?.sekundenAlt ?? fernmodus.sekundenAlt) || 0;
      if (alt > SPIEGEL_ZU_ALT_SEK) return { farbe: 'pruefen', wort: 'unbekannt', hinweis: `Der letzte Stand vom Mini-PC ist ${dauer(Math.round(alt))} alt – ob der Fernseher jetzt läuft, lässt sich nicht sagen` };
    }
    if (!tv) return { farbe: 'pruefen', wort: 'unbekannt', hinweis: 'Der Mini-PC meldet den Fernseher nicht – läuft dort noch eine ältere Programmversion?' };
    const vor = tv.zuletztAbrufVorSek === null || tv.zuletztAbrufVorSek === undefined ? null : Math.max(0, Number(tv.zuletztAbrufVorSek) || 0);
    const frisch = vor !== null && vor <= (fernmodus ? TV_FRISCH_FERN_SEK : TV_FRISCH_SEK);
    if (frisch) return { farbe: 'gruen', wort: 'läuft', hinweis: `Verbunden – der Fernseher hat die Präsentation vor ${dauer(vor)} abgefragt` };
    if (tv.vomNutzerGeschlossen) return { farbe: 'blau', wort: 'geschlossen', hinweis: 'Wartung: Das Fernsehbild wurde bewusst geschlossen. Wieder öffnen: im PC-Manager „📺 An den Fernseher senden“ oder das schwarze Fenster neu starten.' };
    if (!tv.eingerichtet) return { farbe: 'grau', wort: 'nicht eingerichtet', hinweis: 'An diesem Stand ist kein Fernseher eingerichtet' };
    if (tv.wartetAufFernseher && !tv.laeuft) return { farbe: 'grau', wort: 'Fernseher aus', hinweis: 'Der Mini-PC sieht keinen zweiten Bildschirm (Fernseher aus oder Kabel lose). Die Präsentation startet von selbst, sobald er an ist.' };
    if (tv.laeuft && (tv.laeuftSeitSek ?? Infinity) <= (fernmodus ? TV_FRISCH_FERN_SEK : TV_FRISCH_SEK)) return { farbe: 'pruefen', wort: 'startet …', hinweis: 'Die Präsentation wurde gerade gestartet – die erste Abfrage kommt gleich' };
    return { farbe: 'rot', wort: 'keine Abfrage', hinweis: tv.laeuft
      ? `Die Präsentation ist offen, fragt aber nichts mehr ab${vor !== null ? ` (zuletzt vor ${dauer(vor)})` : ''} – hängt das Fernsehbild?`
      : `Die Präsentation läuft nicht${vor !== null ? ` (letzte Abfrage vor ${dauer(vor)})` : ''} – der Wächter startet sie neu; sonst das schwarze Fenster neu starten` };
  }

  // ---------------------------------------------------------------- Geräte (aus der Kassenverwaltung)
  const klein = (s) => String(s ?? '').toLowerCase();
  function suche(karte, id) {
    if (!karte) return null;
    const g = klein(id);
    for (const [k, v] of karte) if (klein(k) === g) return v;
    return null;
  }
  function geraete() {
    const liste = [{ schluessel: 'mini-pc', art: 'mini', name: 'Mini-PC', symbol: '🖥️' }];
    (global.registers || []).filter((r) => r && r.active !== false && r.id).forEach((r) => {
      liste.push({ schluessel: 'kasse:' + klein(r.id), art: 'kasse', registerId: r.id, name: r.name || r.id, symbol: '🧾' });
    });
    liste.push({ schluessel: 'fernseher', art: 'tv', name: 'Fernseher', symbol: '📺' });
    return liste;
  }
  function zustandVon(g) {
    const z = global.KCLiveMonitor?.zustand?.() || {};
    if (g.art === 'mini') return miniPcZustand({ dienst: z.dienstErreichbar, fernmodus: z.fernmodus });
    if (g.art === 'tv') return fernseherZustand({ dienst: z.dienstErreichbar, fernmodus: z.fernmodus, geraete: z.standGeraete });
    const kopplung = suche(z.kassen, g.registerId);
    const lz = suche(z.lebenszeichen, g.registerId);
    const eintrag = suche(z.perRegister, g.registerId);
    const gesperrt = (z.standGeraete?.kassenGesperrt || []).some((k) => klein(k) === klein(g.registerId));
    return kasseZustand({ dienst: z.dienstErreichbar, fernmodus: z.fernmodus, gekoppelt: !!kopplung?.gekoppelt, lebenszeichen: lz,
      training: !!eintrag?.training, update: !!eintrag?.update, gesperrt, akku: eintrag?.akku || null });
  }

  // ---------------------------------------------------------------- Datenverkehr: echte Impulse je Gerät
  const reduziert = () => { try { return global.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const impulse = new Map();          // schluessel -> {frei, ruhigTimer}
  // ab: Zeitpunkt (performance.now), zu dem der Impuls frühestens kommen soll – so bleiben die echten Abstände erhalten.
  function impuls(schluessel, lang, ab) {
    const leds = doc.querySelectorAll(`.kc-gl-geraet[data-schluessel="${schluessel}"] .kc-gl-verkehr`);
    if (!leds.length) return;
    const p = impulse.get(schluessel) || { frei: 0, ruhig: 0 };
    impulse.set(schluessel, p);
    if (reduziert()) {                 // ruhiges Leuchten, solange Verkehr fließt
      leds.forEach((l) => l.classList.add('an'));
      clearTimeout(p.ruhig); p.ruhig = setTimeout(() => leds.forEach((l) => l.classList.remove('an')), 800);
      return;
    }
    const jetzt = jetztMs();
    const soll = Math.max(jetzt, Number(ab) || 0);
    const start = Math.max(soll, p.frei);
    if (start - soll > STAU_MAX_MS) return;    // Stau: die LED ist ohnehin fast durchgehend an
    const an = lang ? IMPULS_LANG_MS : IMPULS_MS;
    p.frei = start + an + PAUSE_MS;
    setTimeout(() => {
      leds.forEach((l) => l.classList.add('an'));
      setTimeout(() => leds.forEach((l) => l.classList.remove('an')), an);
    }, start - jetzt);
  }
  const jetztMs = () => (global.performance ? global.performance.now() : Date.now());
  let letztesPaket = 0;                // Date.now() des letzten Verkehrspakets vom Mini-PC (Stufe 3)
  const echteZaehlung = () => letztesPaket > 0 && Date.now() - letztesPaket < ECHT_GUELTIG_MS;

  // Aufgerufen vom Live-Monitor für JEDE Meldung, die über die Leitung ankommt (auch Lebenszeichen).
  // Mit echter Zählung (Stufe 3) kommen dieselben Meldungen schon im Verkehrspaket - dann hier nichts (nicht doppelt).
  function verkehr(evt, bytes) {
    const z = global.KCLiveMonitor?.zustand?.() || {};
    if (!z.fernmodus && echteZaehlung()) return;
    const lang = Number(bytes) > LANG_AB_BYTES;
    const ab = z.fernmodus ? nachspielZeit(evt) : 0;
    if (ab === null) return;           // zu alt zum Nachspielen
    zaehler.push(Date.now());
    impuls('mini-pc', lang, ab);       // alles läuft über den Mini-PC
    const id = evt?.payload?.registerId || evt?.registerId;
    if (id) impuls('kasse:' + klein(id), lang, ab);
  }

  // Stufe 4: zu Hause kommen die Meldungen gebündelt (alle 10 s). Mit festem Versatz werden sie in ihren echten Abständen
  // nachgespielt. Gerät der Takt aus dem Tritt (Lücke, Rückstand), beginnt ein neuer Versatz.
  let nachspielBasis = null;           // { stand: ms (Uhr des Stands), lokal: performance.now() }
  function nachspielZeit(evt) {
    const stand = Date.parse(evt?.receivedAt || '');
    const jetzt = jetztMs();
    if (Number.isNaN(stand)) return jetzt;
    let ziel = nachspielBasis ? nachspielBasis.lokal + (stand - nachspielBasis.stand) : NaN;
    if (!nachspielBasis || stand < nachspielBasis.stand || ziel < jetzt - 1000 || ziel - jetzt > NACHSPIEL_MAX_MS) {
      nachspielBasis = { stand, lokal: jetzt }; ziel = jetzt;
    }
    return ziel;
  }

  // Stufe 3: Verkehrspaket des Mini-PCs abspielen. { startMs, geraete: { 'kasse:K1': [[abstandMs, bytes], ...], fernseher, 'mini-pc' } }
  function verkehrPaket(paket) {
    if (!paket || typeof paket !== 'object' || !paket.geraete || typeof paket.geraete !== 'object') return;
    letztesPaket = Date.now();
    const basis = jetztMs();
    const alle = [];
    for (const [geraet, liste] of Object.entries(paket.geraete)) {
      if (!Array.isArray(liste)) continue;
      const schluessel = geraet.startsWith('kasse:') ? 'kasse:' + klein(geraet.slice(6)) : geraet === 'fernseher' ? 'fernseher' : geraet === 'mini-pc' ? null : undefined;
      if (schluessel === undefined) continue;
      for (const eintrag of liste) {
        const abstand = Math.max(0, Number(eintrag?.[0]) || 0), bytes = Number(eintrag?.[1]) || 0;
        alle.push({ schluessel, ab: basis + Math.min(abstand, 5000), lang: bytes > LANG_AB_BYTES });
      }
    }
    alle.sort((a, b) => a.ab - b.ab);   // Ankunftsreihenfolge, auch geräteübergreifend für die Mini-PC-Summe
    for (const e of alle) {
      zaehler.push(Date.now());
      if (e.schluessel) impuls(e.schluessel, e.lang, e.ab);
      impuls('mini-pc', e.lang, e.ab);  // Summe: alles läuft über den Mini-PC
    }
  }
  // Fernseher (Stufe 2): jede neue Abfrage des Fernsehers beim Mini-PC = ein Impuls beim Fernseher und beim Mini-PC. Erkannt an der
  // geänderten Uhrzeit der letzten Abfrage (GET /stand-geraete, alle 5 s) – also echt, nur bis zu 5 s später. Der erste Wert nach dem
  // Öffnen zählt nicht (er ist alt).
  let tvAbrufBekannt;
  function tvVerkehrPruefen(z) {
    if (echteZaehlung()) { tvAbrufBekannt = undefined; return; }   // Stufe 3: der Fernseher steht schon im Verkehrspaket
    const abruf = z.dienstErreichbar === true && !z.fernmodus ? z.standGeraete?.fernseher?.zuletztAbruf || null : undefined;
    if (abruf === undefined) { tvAbrufBekannt = undefined; return; }
    if (tvAbrufBekannt !== undefined && abruf && abruf !== tvAbrufBekannt) { zaehler.push(Date.now()); impuls('fernseher', false); impuls('mini-pc', false); }
    tvAbrufBekannt = abruf;
  }
  const zaehler = [];                  // Zeitpunkte der letzten Minute – für die Zahl neben der Überschrift
  function meldungenLetzteMinute() {
    const grenze = Date.now() - 60000;
    while (zaehler.length && zaehler[0] < grenze) zaehler.shift();
    return zaehler.length;
  }

  // ---------------------------------------------------------------- Zeichnen
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FARBWORT = { gruen: 'verbunden', 'gruen-blink': 'verbunden, Bildschirm aus', blau: 'Wartung', grau: 'nicht verbunden', pruefen: 'unbekannt', rot: 'keine Verbindung' };

  function geraetHtml(g, gross) {
    return `<button type="button" class="kc-gl-geraet kc-gl-${g.art}" data-schluessel="${esc(g.schluessel)}">
      ${gross ? `<span class="kc-gl-symbol" aria-hidden="true">${g.symbol}</span>` : ''}
      <span class="kc-gl-name">${esc(g.name)}</span>
      <span class="kc-gl-leds"><span class="kc-gl-led kc-gl-status"></span><span class="kc-gl-led kc-gl-verkehr" title="Datenverkehr – leuchtet nur bei echten Meldungen"></span></span>
      <span class="kc-gl-wort"></span></button>`;
  }
  function geruest(ziel, gross) {
    const liste = geraete();
    const signatur = liste.map((g) => g.schluessel + '=' + g.name).join('|');
    if (ziel.dataset.signatur !== signatur) {
      ziel.dataset.signatur = signatur;
      ziel.querySelector('.kc-gl-reihe').innerHTML = liste.map((g) => geraetHtml(g, gross)).join('');
    }
    return liste;
  }
  // KC-PCM-LED-DETAILS: seit wann hat ein Gerät seine aktuelle Farbe? { farbe, seit (ms), beobachtetAb (ms) }. Beim ersten Blick
  // ist der Beginn unbekannt - dann gilt „seit mindestens“ (erstesMal = true), nie eine erfundene Uhrzeit.
  const seitKarte = new Map();
  const geladenUm = Date.now();
  function merkeSeit(schluessel, farbe, jetzt = Date.now()) {
    const alt = seitKarte.get(schluessel);
    // Der Wechsel von „prüft …“ (noch keine Antwort) auf den ersten echten Zustand ist kein Beginn - der bleibt unbekannt.
    if (!alt || alt.farbe !== farbe) seitKarte.set(schluessel, { farbe, seit: jetzt, erstesMal: !alt || (alt.erstesMal && alt.farbe === 'pruefen') });
    return seitKarte.get(schluessel);
  }
  function seitWann(schluessel) { const s = seitKarte.get(schluessel); return s ? { ...s, geladenUm } : null; }
  function fuellen(ziel, liste) {
    liste.forEach((g) => {
      const knoten = ziel.querySelector(`.kc-gl-geraet[data-schluessel="${g.schluessel}"]`); if (!knoten) return;
      const z = zustandVon(g);
      merkeSeit(g.schluessel, z.farbe);
      const led = knoten.querySelector('.kc-gl-status');
      const klasse = 'kc-gl-led kc-gl-status kc-gl-' + z.farbe;
      if (led.className !== klasse) led.className = klasse;          // nur bei Änderung – sonst würde das Blinken neu starten
      const wort = knoten.querySelector('.kc-gl-wort');
      if (wort.textContent !== z.wort) wort.textContent = z.wort;
      // KC-KASSE-AKKU-WARNUNG: Akku-Warnung im Wort hervorheben (gelb, beim halben Grenzwert rot)
      wort.style.color = z.akkuWarnung === 'rot' ? '#f87171' : z.akkuWarnung ? '#fbbf24' : '';
      wort.style.fontWeight = z.akkuWarnung ? '800' : '';
      knoten.dataset.farbe = z.farbe;
      knoten.title = `${g.name}: ${z.hinweis}`;
      knoten.setAttribute('aria-label', `${g.name}: ${FARBWORT[z.farbe] || z.wort}. ${z.hinweis}`);
    });
  }

  function grossEinbauen() {
    const reihe = doc.getElementById('kcLiveGaugeRow'); if (!reihe) return null;
    let ziel = doc.getElementById('kcGeraeteLeiste');
    if (!ziel) {
      ziel = doc.createElement('section'); ziel.id = 'kcGeraeteLeiste'; ziel.className = 'kc-gl kc-gl-gross';
      ziel.innerHTML = `<div class="kc-gl-kopf"><h2>Geräte am Stand</h2><span class="kc-gl-info"></span></div>
        <div class="kc-gl-reihe"></div>
        <div class="kc-gl-legende"><span><i class="kc-gl-led kc-gl-gruen"></i>verbunden</span><span><i class="kc-gl-led kc-gl-gruen-blink"></i>blinkt: Bildschirm aus</span><span><i class="kc-gl-led kc-gl-blau"></i>Wartung</span><span><i class="kc-gl-led kc-gl-grau"></i>nicht verbunden</span><span><i class="kc-gl-led kc-gl-rot"></i>keine Verbindung</span><span><i class="kc-gl-led kc-gl-pruefen"></i>unbekannt</span><span><i class="kc-gl-led kc-gl-verkehr an"></i>flackert: echter Datenverkehr</span></div>`;
      ziel.addEventListener('click', klick);
      reihe.appendChild(ziel);
    }
    return ziel;
  }
  function kleinEinbauen() {
    const seite = doc.querySelector('[data-view-panel="dashboard"]'); if (!seite) return null;
    let ziel = doc.getElementById('kcGeraeteLeisteKlein');
    if (!ziel) {
      ziel = doc.createElement('section'); ziel.id = 'kcGeraeteLeisteKlein'; ziel.className = 'kc-gl kc-gl-klein';
      ziel.innerHTML = `<div class="kc-gl-kopf"><h2>Geräte am Stand</h2><button type="button" class="kc-gl-mehr">Live-Monitor ›</button></div><div class="kc-gl-reihe"></div>`;
      ziel.addEventListener('click', klick);
      const kopf = seite.querySelector('.page-head');
      if (kopf) kopf.insertAdjacentElement('afterend', ziel); else seite.prepend(ziel);
    }
    return ziel;
  }
  function klick(ev) {
    if (ev.target.closest('.kc-gl-mehr')) { doc.querySelector('.nav[data-view="live-monitor"]')?.click(); return; }
    const knoten = ev.target.closest('.kc-gl-geraet'); if (!knoten) return;
    const g = geraete().find((x) => x.schluessel === knoten.dataset.schluessel);
    if (g && global.KCGeraeteInfo?.oeffne) { global.KCGeraeteInfo.oeffne(g.schluessel); return; }   // KC-PCM-LED-DETAILS
    if (g?.art === 'kasse' && global.KCLiveMonitor?.zeigeKasseninfo) global.KCLiveMonitor.zeigeKasseninfo(g.registerId);
    else if (ev.currentTarget.id === 'kcGeraeteLeisteKlein') doc.querySelector('.nav[data-view="live-monitor"]')?.click();
  }

  function aktualisieren() {
    const z = global.KCLiveMonitor?.zustand?.() || {};
    try { tvVerkehrPruefen(z); } catch (e) { /* nie die Anzeige stören */ }
    [[grossEinbauen(), true], [kleinEinbauen(), false]].forEach(([ziel, gross]) => {
      if (!ziel) return;
      fuellen(ziel, geruest(ziel, gross));
      // Stufe 4: Stand zu Hause länger als 120 s ohne Meldung -> gedimmt + „veraltet“ (Regel 11)
      const veraltet = !!z.fernmodus && Number(z.fernmodus.sekundenAlt) > SPIEGEL_ZU_ALT_SEK;
      ziel.classList.toggle('kc-gl-veraltet', veraltet);
      const info = ziel.querySelector('.kc-gl-info');
      if (info) {
        const n = meldungenLetzteMinute();
        const text = (veraltet ? `veraltet (Stand vor ${dauer(Math.round(Number(z.fernmodus.sekundenAlt)))}) · ` : z.fernmodus ? 'über Internet, verzögert · ' : '')
          + `${n} Meldung${n === 1 ? '' : 'en'} in der letzten Minute`;
        if (info.textContent !== text) info.textContent = text;
      }
    });
  }

  if (doc) {
    const los = () => { aktualisieren(); setInterval(aktualisieren, 2000); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', los); else los();
  }
  global.KCGeraeteLeiste = { version: VERSION, aktualisieren, verkehr, verkehrPaket, kasseZustand, akkuStufe, miniPcZustand, fernseherZustand,
    geraete, zustandVon, seitWann, merkeSeit, dauer };
})(typeof window !== 'undefined' ? window : globalThis);
