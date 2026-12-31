// Gutscheine und Wertmarken - ein gemeinsames Guthabenkonto.
//
// GRUNDGEDANKE: Beides ist vorab bezahltes Guthaben, das spaeter gegen Ware eingeloest wird.
// Die Wertmarke ist nur der Sonderfall mit festem Betrag. Deshalb EINE Mechanik statt zwei -
// sonst muessten Auswertung, Abschluss und Restwertfuehrung doppelt gepflegt werden.
//
// BUCHUNGSLOGIK (der Punkt, an dem ein Denkfehler teuer wird):
//   VERKAUF   = Geld kommt in die Kasse, es geht KEINE Ware raus -> das ist noch KEIN Umsatz,
//               sondern eine Anzahlung. Der Verein schuldet die Ware noch.
//   EINLOESEN = Ware geht raus, es kommt KEIN Geld -> JETZT entsteht der Umsatz.
// Wuerde beides als Umsatz gebucht, staende der Tag doppelt in den Zahlen. Beim Kassensturz
// faellt das nicht auf, weil das Bargeld stimmt - in der Auswertung aber sehr wohl.
// Das Einloesen laeuft deshalb ueber completeSale("account-charge"): Ware raus, kein Bargeld -
// dieselbe Mechanik wie beim Personalverbrauch.
(function (global) {
  'use strict';

  const SPEICHER = 'kc_vouchers_v1';
  const GUELTIG_JAHRE = 3;
  const BETRAEGE = [5, 10, 20, 50, 100];

  const el = (id) => document.getElementById(id);
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' \u20ac';
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const datum = (iso) => iso ? new Date(iso).toLocaleDateString('de-DE') : '';

  // KC-GELDABLAGE-BESCHAEDIGT (r182): falsche Art (kein Feld) ließ X-Bericht und Abschluss abbrechen - jetzt wie eine leere Liste;
  // die Kasse meldet die beschädigte Ablage beim Start.
  const lies = () => { try { const l = JSON.parse(localStorage.getItem(SPEICHER) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  // KC-GUTSCHEIN-SPEICHER-VOLL (r142, G4): schreib meldet jetzt, ob gespeichert wurde. Vorher wurde ein Fehler (Speicher voll)
  // verschluckt: ein Gutschein galt als ausgestellt (gedruckt, kassiert) ohne gespeichert zu sein, und beim Einloesen blieb der
  // alte Saldo stehen - der Gutschein war doppelt einloesbar.
  const schreib = (liste) => { try { localStorage.setItem(SPEICHER, JSON.stringify(liste)); return true; } catch (e) { console.error('Gutschein: Speicher voll', e); return false; } };
  const NICHT_GESPEICHERT = 'Gutschein konnte nicht gespeichert werden – Speicher voll.';
  const neueId = () => (global.crypto?.randomUUID ? global.crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

  // Gutscheinnummer: Jahr + laufende Nummer + Pruefzeichen. Lesbar genug, um sie im Notfall
  // abzutippen, wenn der QR-Code zerknittert ist.
  //
  // KC-KASSE-GUTSCHEIN-NUMMER (18.12.2026): Die Nummer traegt jetzt die Nummer der Kasse:
  // GS-<Jahr>-<Kasse>-<lfd>-<Pruefzeichen>, z. B. GS-2026-1-0001-xx. Vorher zaehlte jedes Tablet fuer sich ab
  // 0001 - zwei Kassen stellten dieselbe Nummer aus, und der 50-EUR-Gutschein der einen wurde an der anderen
  // als deren 5-EUR-Gutschein gefunden. Alte Nummern (GS-<Jahr>-<lfd>-xx) bleiben gueltig und kollidieren nie
  // mit neuen. Die laufende Nummer steht zusaetzlich in einem eigenen Zaehler: wird die Gutscheinliste geleert
  // (Marktstart), beginnt die Zaehlung NICHT wieder bei 0001 - sonst gaebe es dieselbe Nummer zweimal im Umlauf.
  const ZAEHLER = 'kc_voucher_zaehler_v1';
  const GERAET = 'kc_voucher_geraet_v1';
  // KC-GUTSCHEIN-ALLE-KASSEN: Kennung dieser Kasse für Gutschein, Einlösung und Storno. Früher nur aus den
  // Verbindungsdaten gelesen - dort steht sie oft nicht, dann blieb das Feld leer und niemand wusste, wo eingelöst wurde.
  function kasseKennung() {
    try { if (typeof state !== 'undefined' && state?.master?.registerId) return String(state.master.registerId); } catch (e) { /* weiter */ }   // KC-GUTSCHEIN-EIGENES-FENSTER
    try { const k = JSON.parse(localStorage.getItem('kc_master_v040') || '{}').registerId; if (k) return String(k); } catch (e) { /* weiter */ }
    return String(global.KCSyncConnection?.config?.registerId || '');
  }
  function kassenNummer() {
    const kennung = kasseKennung();
    const nr = Number((kennung.match(/\d+/) || [''])[0]);
    if (nr > 0) return String(nr);
    // Kasse ohne Nummer in der Kennung: feste Zufallsnummer 900-999 je Geraet, damit auch dann nichts doppelt wird.
    let ersatz = '';
    try { ersatz = localStorage.getItem(GERAET) || ''; } catch (e) { ersatz = ''; }
    if (!/^9\d\d$/.test(ersatz)) {
      ersatz = String(900 + Math.floor(Math.random() * 100));
      try { localStorage.setItem(GERAET, ersatz); } catch (e) {}
    }
    return ersatz;
  }
  function neueNummer() {
    const jahr = new Date().getFullYear();
    const vorsatz = `GS-${jahr}-${kassenNummer()}-`;
    const liste = lies();
    let zaehler = {};
    try { zaehler = JSON.parse(localStorage.getItem(ZAEHLER) || '{}') || {}; } catch (e) { zaehler = {}; }
    let lfd = Math.max(Number(zaehler[vorsatz]) || 0, liste.filter((g) => String(g.code || '').startsWith(vorsatz)).length) + 1;
    const baue = (n) => {
      const stamm = `${vorsatz}${String(n).padStart(4, '0')}`;
      let summe = 0;
      for (const z of stamm) summe += z.charCodeAt(0);
      return `${stamm}-${String(summe % 97).padStart(2, '0')}`;
    };
    while (liste.some((g) => g.code === baue(lfd))) lfd++;
    zaehler[vorsatz] = lfd;
    try { localStorage.setItem(ZAEHLER, JSON.stringify(zaehler)); } catch (e) {}
    return baue(lfd);
  }

  const abgelaufen = (g) => new Date(g.expiresAt).getTime() < Date.now();
  const zustand = (g) => g.cancelledAt ? 'storniert'
    : g.balance <= 0.004 ? 'eingeloest'
    : abgelaufen(g) ? 'abgelaufen'
    : g.balance < g.amount - 0.004 ? 'teilweise' : 'offen';
  const ZUSTAND_TEXT = {offen: 'Offen', teilweise: 'Teilweise eingelöst', eingeloest: 'Vollständig eingelöst', abgelaufen: 'Abgelaufen', storniert: 'Storniert'};

  // KC-GUTSCHEIN-UEBUNG (19.12.2026): Ein im Trainingsmodus ausgestellter Gutschein ist kein Geld wert -
  // er darf im echten Verkauf nicht angenommen werden und zaehlt nicht zu den offenen Verpflichtungen.
  // KC-GUTSCHEIN-EIGENES-FENSTER (r186, sechzehnte Prüfung): Ob geübt wird, stand nur im gemeinsamen Speicher. War die Schulungskasse
  // gleichzeitig offen, galt ein echter Gutschein als Übung (wertlos, Geld fehlte im Soll) und ein geübter als echt. Jetzt zählt
  // allein die Kasse in diesem Fenster; der Speicher wird nur gefragt, wenn keine Kasse geladen ist.
  function uebungJetzt() {
    if (typeof global.kcUebungJetzt === 'function') return global.kcUebungJetzt() === true;
    try { return JSON.parse(localStorage.getItem('kc_master_v040') || '{}').trainingMode === true; } catch (e) { return false; }
  }
  const UEBUNG_TEXT = 'Das ist ein Übungs-Gutschein aus dem Trainingsmodus. Er gilt nicht im echten Verkauf.';
  // KC-GUTSCHEIN-STORNO-GETRENNT (r183, dreizehnte Prüfung): In der Übung ließ sich ein ECHTER Gutschein stornieren - er war danach
  // wertlos und das Kassen-Soll der echten Kasse sank. Umgekehrt hieß es im echten Betrieb bei einem Übungs-Gutschein „bar
  // zurückgeben“, obwohl nie Geld geflossen ist. Storniert wird nur dort, wo der Gutschein hingehört.
  function stornoSperre(g) {
    if (!g || (g.training === true) === uebungJetzt()) return '';
    return g.training === true ? 'Das ist ein Übungs-Gutschein. Er ist kein Geld wert – bitte kein Geld zurückgeben. Es wurde nichts geändert.'
      : 'Das ist ein echter Gutschein. Er lässt sich nur in der echten Kasse stornieren, nicht in der Übung. Es wurde nichts geändert.';
  }
  function uebungsSperre(g) { return g && g.training === true && !uebungJetzt() ? UEBUNG_TEXT : ''; }

  function ausstellen(betrag, art) {
    const jetzt = new Date();
    // 08.10.2026: gueltig bis zum 31.12. des dritten Folgejahres (Verjaehrung nach §§ 195, 199 BGB
    // laeuft bis Jahresende) - vorher genau drei Jahre ab Ausstellungstag.
    const ablauf = new Date(jetzt.getFullYear() + GUELTIG_JAHRE, 11, 31, 23, 59, 59);
    const training = uebungJetzt();
    const gutschein = {
      code: neueNummer(),
      kind: art || 'gutschein',           // 'gutschein' oder 'wertmarke'
      amount: +Number(betrag).toFixed(2),
      balance: +Number(betrag).toFixed(2),
      issuedAt: jetzt.toISOString(),
      expiresAt: ablauf.toISOString(),
      registerId: kasseKennung(),
      training,   // Uebungs-Gutscheine zaehlen nicht zum Kassenbestand
      redemptions: [],
    };
    const liste = lies(); liste.push(gutschein);
    // r142 (G4): nicht gespeichert = nicht ausgestellt. Der Aufrufer zeigt das an und druckt/kassiert nicht.
    if (!schreib(liste)) return {...gutschein, gespeichert: false};
    setTimeout(() => { global.KCGutschein?.melden?.(); global.KCEinzelbuchung?.pruefen?.(); }, 200);
    return gutschein;
  }

  const finde = (code) => lies().find((g) => g.code.toUpperCase() === String(code || '').trim().toUpperCase());

  // Einloesen: zieht vom Guthaben ab und schreibt den Vorgang mit. Der Gutschein BEHAELT seine
  // Nummer und seinen Restwert - es wird bewusst kein neuer Gutschein gedruckt. Der Zettel des
  // Gastes funktioniert damit weiter, und es kann nicht passieren, dass zwei Zettel im Umlauf
  // sind und niemand weiss, welcher gilt.
  function einloesen(code, betrag, angaben) {
    const liste = lies();
    const g = liste.find((x) => x.code.toUpperCase() === String(code || '').trim().toUpperCase());
    if (!g) return {ok: false, grund: 'Gutschein nicht gefunden.'};
    // r142 (G4): mit angaben.id ist das Einloesen wiederholbar (Nachtrag nach vollem Speicher) - dieselbe Einloesung zaehlt nur einmal.
    const schon = angaben?.id ? (g.redemptions || []).find((r) => r && r.id === angaben.id) : null;
    if (schon) return {ok: true, schon: true, genutzt: Number(schon.amount || 0), rest: g.balance, gutschein: g};
    if (g.cancelledAt) return {ok: false, grund: 'Dieser Gutschein wurde storniert.'};
    if (abgelaufen(g)) return {ok: false, grund: `Gutschein war bis ${datum(g.expiresAt)} gültig.`};
    if (uebungsSperre(g)) return {ok: false, grund: UEBUNG_TEXT};
    if (g.balance <= 0.004) return {ok: false, grund: 'Auf diesem Gutschein ist kein Guthaben mehr.'};
    const genutzt = Math.min(+Number(betrag).toFixed(2), g.balance);
    g.balance = +(g.balance - genutzt).toFixed(2);
    g.redemptions.push({id: angaben?.id || neueId(), at: new Date().toISOString(), amount: genutzt,
      registerId: kasseKennung(), bon: angaben?.bon || ''});
    if (!schreib(liste)) return {ok: false, nichtGespeichert: true, grund: NICHT_GESPEICHERT};
    setTimeout(() => global.KCGutschein?.melden?.(), 200);
    return {ok: true, genutzt, rest: g.balance, gutschein: g};
  }

  // Laufend an die zentrale Sicherung melden. Die Kasse BEHAELT ihre Gutscheine - gemeldet
  // wird nur zusaetzlich. Der offene Restwert ist eine Verpflichtung des Vereins und darf
  // nicht allein auf einem Tablet liegen.
  // Die Sammelstelle des Managers laeuft auf einem eigenen, festen Port (47392) - NICHT auf dem
  // Port des Kassen-Companions, den buildUrl() liefert. Der Rechner ist derselbe, nur der Port
  // unterscheidet sich. Fruehere Meldungen gingen an den Companion und liefen dort ins Leere.
  function managerUrl(pfad) {
    const host = global.KCSyncConnection?.config?.host || '127.0.0.1';
    return `http://${host}:47392${pfad}`;
  }
  const MELDE_URL = () => managerUrl('/gutscheine/melden');
  // KC-GUTSCHEIN-MELDEN-STUECKWEISE (19.12.2026, zweite Prüfung Paket 4): Früher ging jede Minute die GANZE Liste in einer
  // Meldung raus. Über eine Saison wächst sie - ab etwa 64 KB nahm der Kassen-Companion sie nicht mehr an, und vom Tablet
  // kam still gar nichts mehr an. Jetzt: nur Gutscheine, die sich seit der letzten angekommenen Meldung geändert haben,
  // in Paketen zu höchstens 40; einmal am Tag zusätzlich alles (falls im PC-Manager etwas verloren ging).
  const GEMELDET = 'kc_voucher_gemeldet_v1';
  const fingerabdruck = (g) => [g.balance, (g.redemptions || []).length, g.cancelledAt || ''].join('|');
  let meldetGerade = false;
  async function melden() {
    if (meldetGerade || !global.KCMeldeweg?.melde) return;
    meldetGerade = true;
    try {
      let stand = {};
      try { stand = JSON.parse(localStorage.getItem(GEMELDET) || '{}') || {}; } catch (e) { stand = {}; }
      const alles = !stand._alles || Date.now() - Number(stand._alles) > 24 * 3600000;
      // Übungsgutscheine sind kein Geld - sie gehören nicht in die Gutschein-Übersicht des PC-Managers.
      const liste = lies().filter((g) => g.training !== true && (alles || stand[g.code] !== fingerabdruck(g)));
      for (let i = 0; i < liste.length; i += 40) {
        const paket = liste.slice(i, i + 40);
        const r = await global.KCMeldeweg.melde('voucher', '/gutscheine/melden', {gutscheine: paket});
        if (!r?.ok) return;   // später erneut - nichts als gemeldet vermerken
        paket.forEach((g) => { stand[g.code] = fingerabdruck(g); });
        try { localStorage.setItem(GEMELDET, JSON.stringify(stand)); } catch (e) { /* dann eben beim nächsten Mal noch einmal */ }
      }
      if (alles) { stand._alles = Date.now(); try { localStorage.setItem(GEMELDET, JSON.stringify(stand)); } catch (e) { /* egal */ } }
    } finally { meldetGerade = false; }
  }
  setInterval(melden, 60000);
  setTimeout(melden, 8000);

  // Storno: Guthaben wieder gutschreiben (hoechstens bis zum Ausgabebetrag) und mitschreiben.
  function gutschreiben(code, betrag, angaben) {
    const liste = lies();
    const g = liste.find((x) => x.code.toUpperCase() === String(code || '').trim().toUpperCase());
    if (!g || g.cancelledAt || !(betrag > 0)) return {ok: false};
    if (angaben?.id && (g.redemptions || []).some((r) => r && r.id === angaben.id)) return {ok: true, schon: true, rest: g.balance};
    const zurueck = Math.min(+Number(betrag).toFixed(2), +(g.amount - g.balance).toFixed(2));
    if (zurueck <= 0) return {ok: false};
    g.balance = +(g.balance + zurueck).toFixed(2);
    g.redemptions.push({id: angaben?.id || neueId(), at: new Date().toISOString(), amount: -zurueck, storno: true,
      registerId: kasseKennung(), bon: angaben?.bon || '', originalBon: angaben?.originalBon || ''});
    if (!schreib(liste)) return {ok: false, nichtGespeichert: true, grund: NICHT_GESPEICHERT};
    setTimeout(() => global.KCGutschein?.melden?.(), 200);
    return {ok: true, zurueck, rest: g.balance};
  }
  // Vollzahlung per Gutschein: der Bon kennt den Code nicht, die Einloesung kennt den Bon.
  // KC-GUTSCHEIN-STORNO-DOPPELT (r142, G1): Bei einem Bon mit Teilzahlung (voucherPayments) UND Rest per Gutschein wurden die
  // Teilzahlungen schon einzeln gutgeschrieben - hier noch einmal, weil ihre Einloesung dieselbe Bonnummer traegt. Beispiel:
  // A 20 EUR, frueher 5 EUR genutzt, auf dem Bon 15 EUR Teilzahlung, Rest Gutschein B -> nach Storno hatte A 20 statt 15 EUR.
  // angaben.ohne = die schon gutgeschriebenen Teilzahlungen [{code, amount}]; jede nimmt genau eine passende Einloesung aus.
  // angaben.id macht jede Gutschrift wiederholbar (id je Einloesung). Rueckgabe: Liste der Ergebnisse.
  // r142 (Nachpruefung G): Bonnummern sind nur je Kasse eindeutig. angaben.registerId = Kasse des Original-Bons; eine
  // Einloesung mit anderer Kasse gehoert zu einem fremden Bon gleicher Nummer und wird nicht gutgeschrieben (sonst doppelt).
  function gutschreibenFuerBon(bon, angaben) {
    if (!bon) return [];
    const kasse = String(angaben?.registerId || '');
    const ohne = (Array.isArray(angaben?.ohne) ? angaben.ohne : []).map((v) => ({code: String(v.code || '').toUpperCase(), betrag: Math.abs(Number(v.amount || 0))}));
    const ergebnisse = [];
    lies().forEach((g) => g.redemptions.filter((r) => r.bon === bon && r.amount > 0 && !r.storno && (!kasse || !r.registerId || String(r.registerId) === kasse)).forEach((r) => {
      const i = ohne.findIndex((v) => v.code === g.code.toUpperCase() && Math.abs(v.betrag - Number(r.amount)) < 0.005);
      if (i >= 0) { ohne.splice(i, 1); return; }
      ergebnisse.push(gutschreiben(g.code, r.amount, {bon: angaben?.bon || '', originalBon: bon, ...(angaben?.id ? {id: `${angaben.id}:${r.id}`} : {})}));
    }));
    return ergebnisse;
  }

  // KC-GUTSCHEIN-STORNO (19.12.2026, zweite Prüfung Paket 3): ein falsch ausgestellter Gutschein ließ sich an der Kasse
  // nicht zurücknehmen – das Kassen-Soll blieb zu hoch. Stornieren geht nur, solange nichts eingelöst wurde und nur an der
  // Kasse, die ihn ausgestellt hat (dort liegt das Geld). Der Gutschein bleibt mit Nummer in der Liste, Guthaben 0.
  function stornieren(code, grund) {
    const liste = lies();
    const g = liste.find((x) => x.code.toUpperCase() === String(code || '').trim().toUpperCase());
    if (!g) return {ok: false, grund: 'Gutschein nicht gefunden.'};
    if (g.cancelledAt) return {ok: false, grund: 'Dieser Gutschein ist schon storniert.'};
    if (stornoSperre(g)) return {ok: false, grund: stornoSperre(g)};
    if (g.balance < g.amount - 0.004 || (g.redemptions || []).length) return {ok: false, grund: 'Von diesem Gutschein wurde schon etwas eingelöst – er kann nicht mehr storniert werden.'};
    const hier = kasseKennung();
    if (g.registerId && hier && g.registerId !== hier) return {ok: false, grund: 'Stornieren geht nur an der Kasse, die den Gutschein ausgestellt hat.'};
    g.cancelledAt = new Date().toISOString(); g.cancelReason = String(grund || '').slice(0, 80); g.cancelledAmount = g.amount; g.balance = 0;
    // Der Vermerk steht zusätzlich bei den Einlösungen: nur die werden an die Sammelstelle im PC-Manager übertragen.
    g.redemptions = [{id: neueId(), at: g.cancelledAt, amount: g.amount, stornoAusstellung: true, registerId: hier, bon: ''}];
    if (!schreib(liste)) return {ok: false, nichtGespeichert: true, grund: NICHT_GESPEICHERT + ' Der Gutschein ist NICHT storniert – kein Geld zurückgeben.'};
    setTimeout(() => { global.KCGutschein?.melden?.(); global.KCEinzelbuchung?.pruefen?.(); }, 200);
    return {ok: true, betrag: g.amount, gutschein: g};
  }

  // KC-GUTSCHEIN-ALLE-KASSEN (19.12.2026, zweite Prüfung Paket 4): Ein Gutschein war nur auf dem Tablet bekannt, das ihn
  // ausgestellt hat - an jeder anderen Kasse hieß es „nicht gefunden“. Und die ausstellende Kasse erfuhr nie, dass
  // anderswo schon etwas eingelöst wurde. Jetzt fragt die Kasse vor dem Einlösen (und vor dem Stornieren) beim Kassen-PC
  // nach und führt dessen Stand mit dem eigenen zusammen: jede Einlösung zählt genau einmal, das Guthaben wird daraus
  // neu berechnet. Ohne Verbindung arbeitet die Kasse wie bisher mit dem eigenen Stand und sagt das dazu.
  const schluessel = (r) => r && r.id ? 'id:' + r.id
    : [r?.at, r?.registerId || '', r?.bon || '', Number(r?.amount || 0).toFixed(2), r?.storno ? 's' : '', r?.stornoAusstellung ? 'a' : ''].join('|');
  function vereinigen(alt, neu) {
    const karte = new Map();
    for (const r of [...(alt || []), ...(neu || [])]) if (r && typeof r === 'object' && !karte.has(schluessel(r))) karte.set(schluessel(r), r);
    return [...karte.values()].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  }
  function uebernehmen(fern) {
    if (!fern || !fern.code) return null;
    const liste = lies();
    let g = liste.find((x) => x.code.toUpperCase() === String(fern.code).toUpperCase());
    if (!g) {
      g = {code: String(fern.code), kind: fern.kind || 'gutschein', amount: +Number(fern.amount || 0).toFixed(2), balance: 0,
        issuedAt: fern.issuedAt, expiresAt: fern.expiresAt, registerId: fern.registerId || '', training: false, redemptions: [], fremd: true};
      liste.push(g);
    }
    g.redemptions = vereinigen(g.redemptions, fern.redemptions);
    const rest = +(g.amount - g.redemptions.reduce((s, r) => s + Number(r.amount || 0), 0)).toFixed(2);
    g.balance = Math.max(0, rest);
    const storno = g.redemptions.find((r) => r.stornoAusstellung);
    if (storno && !g.cancelledAt) { g.cancelledAt = storno.at; g.cancelledAmount = g.amount; g.balance = 0; }
    g.abgeglichenAm = new Date().toISOString();
    schreib(liste);
    return g;
  }
  async function holen(url) {
    try {
      const antwort = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(3500)});
      if (antwort.status === 404) return {status: 'unbekannt'};
      if (!antwort.ok) return {status: 'offline'};
      const daten = await antwort.json();
      return daten?.gutschein ? {status: 'gefunden', gutschein: daten.gutschein} : {status: 'offline'};
    } catch (e) { return {status: 'offline'}; }
  }
  // Ergebnis: {verbunden: true|false, gutschein: lokaler Stand nach dem Abgleich oder null}
  async function abgleichen(code) {
    const c = String(code || '').trim();
    if (!/^[A-Za-z0-9-]{4,40}$/.test(c) || uebungJetzt()) return {verbunden: false, gutschein: finde(c) || null};
    const q = '?code=' + encodeURIComponent(c);
    let r = {status: 'offline'};
    if (typeof global.KCSyncConnection?.buildUrl === 'function') r = await holen(global.KCSyncConnection.buildUrl('/kc-sync-voucher-lookup' + q));
    if (r.status === 'offline') r = await holen(managerUrl('/gutscheine/abfrage' + q));
    if (r.status === 'gefunden') return {verbunden: true, gutschein: uebernehmen(r.gutschein)};
    return {verbunden: r.status === 'unbekannt', gutschein: finde(c) || null};
  }

  global.KCGutschein = {
    stornieren, stornoSperre, abgleichen, vereinigen,
    ausstellen, einloesen, gutschreiben, gutschreibenFuerBon, finde, alle: lies, zustand, ZUSTAND_TEXT, melden,
    BETRAEGE, GUELTIG_JAHRE, abgelaufen, uebungsSperre,
    // Offene Verpflichtungen: Summe aller Restwerte. Das ist KEIN Gewinn, sondern Ware, die
    // der Verein noch schuldet - fuer die Jahresauswertung der entscheidende Wert.
    offeneVerpflichtung: () => +lies().filter((g) => !abgelaufen(g) && g.training !== true && g.fremd !== true)
      .reduce((s, g) => s + g.balance, 0).toFixed(2),
  };
})(window);

// ---- Bedienung -------------------------------------------------------------------------
(function (global) {
  'use strict';
  const K = global.KCGutschein;
  const el = (id) => document.getElementById(id);
  const geld = (v) => Number(v || 0).toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' \u20ac';
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const datum = (iso) => iso ? new Date(iso).toLocaleDateString('de-DE') : '';

  let gewaehlt = null;

  function reiter(name) {
    document.querySelectorAll('[data-gs-reiter]').forEach((b) => b.classList.toggle('aktiv', b.dataset.gsReiter === name));
    document.querySelectorAll('[data-gs-bereich]').forEach((s) => { s.hidden = s.dataset.gsBereich !== name; });
    if (name === 'liste') zeichneListe();
  }

  // Ziffernblock fuer den freien Betrag.
  //
  // ANLASS: Auf dem Tablet gibt es keinen Ziffernblock, und die eingeblendete
  // Bildschirmtastatur verdeckt das halbe Fenster - man sieht dann nicht mehr, was man tut.
  // Deshalb hier ein eigener Block, wie schon bei der Entnahme.
  //
  // WICHTIG (Lehre aus der Entnahme): das Eingabefeld fuehrt die Eingabe als TEXT. Ein
  // Zahlenfeld verwirft Zwischenstaende wie "5," stillschweigend - beim Tippen von 5,50 kam
  // dort 550 heraus. Hier steht deshalb der getippte Text unveraendert im Feld, und erst beim
  // Ausstellen wird daraus eine Zahl.
  function zeichneZiffern() {
    const feld = el('gsZiffern');
    const eingabe = el('gsFreiBetrag');
    if (!feld || !eingabe || feld.dataset.fertig) return;
    feld.dataset.fertig = '1';
    feld.innerHTML = [1,2,3,4,5,6,7,8,9,0].map((z) => `<button type="button" data-z="${z}">${z}</button>`).join('')
      + '<button type="button" data-z="," class="kc-gs-komma">,</button>'
      + '<button type="button" data-loeschen="1" class="kc-gs-weg">\u232B</button>';
    feld.querySelectorAll('[data-z]').forEach((b) => {
      b.onclick = () => {
        const z = b.dataset.z;
        let t = String(eingabe.value || '');
        if (z === ',') { if (t.includes(',')) return; t = (t || '0') + ','; }
        else {
          if (t.includes(',') && t.split(',')[1].length >= 2) return;   // hoechstens zwei Nachkommastellen
          if (t === '0') t = '';                                        // fuehrende Null ersetzen
          t += z;
        }
        eingabe.value = t;
        gewaehlt = null;
        document.querySelectorAll('[data-gs-betrag]').forEach((x) => x.classList.remove('aktiv'));
      };
    });
    feld.querySelector('[data-loeschen]').onclick = () => { eingabe.value = String(eingabe.value || '').slice(0, -1); };
  }

  function zeichneBetraege() {
    const feld = el('gsBetraege');
    if (!feld) return;
    feld.innerHTML = K.BETRAEGE.map((b) => `<button type="button" data-gs-betrag="${b}">${geld(b)}</button>`).join('');
    feld.querySelectorAll('[data-gs-betrag]').forEach((b) => {
      b.onclick = () => {
        gewaehlt = Number(b.dataset.gsBetrag);
        el('gsFreiBetrag').value = '';
        feld.querySelectorAll('button').forEach((x) => x.classList.toggle('aktiv', x === b));
      };
    });
  }

  // Bon zum Einlegen in eine Karte. Bewusst schlicht: Betrag gross, Nummer gross genug zum
  // Abtippen, QR-Code zum Scannen und das Ablaufdatum - damit hinterher niemand streiten muss,
  // bis wann er galt.
  // Gutscheinbon zum Einlegen in eine Karte.
  //
  // Er ist Beleg UND Geschenk zugleich - deshalb ordentlich aufgebaut statt als nackter
  // Kassenzettel: Vereinslogo und Name im Kopf, klare Zweitüberschrift "GUTSCHEIN", der Betrag
  // gross, darunter Nummer und QR-Code zum Einlösen.
  // Wichtig sind die Angaben, die hinterher Streit vermeiden: Ausstellungsdatum, Gültigkeit,
  // ausgebende Kasse und Bediener. Wer den Gutschein in zwei Jahren vorlegt, kann damit
  // nachvollzogen werden, auch wenn sich niemand mehr erinnert.
  function bonInhalt(g) {
    // ACHTUNG: state ist in app.js mit const angelegt und haengt NICHT am Fenster - aus diesem
    // Modul ist es nicht erreichbar. Deshalb kommen die Stammdaten aus dem gespeicherten Satz;
    // beim ersten Versuch blieben Kasse und Bediener auf dem Bon sonst leer.
    let m = {};
    try { m = JSON.parse(localStorage.getItem('kc_master_v040') || '{}'); } catch (e) { m = {}; }
    const verein = m.clubName || 'Köcheclub Werne';
    const anlass = m.eventName || '';
    const kasse = document.getElementById('registerName')?.textContent.trim() || m.registerName || g.registerId || '';
    // Auf dem Gutschein steht NIE das Pseudonym des angemeldeten Bedieners. Der Gutschein geht
    // aus dem Haus - "Es bediente Sie Balu" wuerde die interne Kennung nach draussen tragen und
    // ueber die Zeit Rueckschluesse auf die Person erlauben. Deshalb fest "Team".
    // Wer den Gutschein wirklich ausgestellt hat, steht weiterhin im gespeicherten Vorgang und
    // ist im Manager auswertbar - nur eben nicht auf dem Papier beim Kunden.
    const bediener = global.KCBelegBediener || 'Team';
    const logo = document.getElementById('clubLogo')?.src || '';
    return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Gutschein ${esc(g.code)}</title>
      <style>
        @page{size:80mm auto;margin:4mm}
        body{font-family:system-ui,'Segoe UI',sans-serif;margin:0;padding:6px 8px;width:72mm;color:#000}
        .kopf{text-align:center;border-bottom:2px solid #000;padding-bottom:6px}
        .kopf img{max-width:46px;max-height:46px;object-fit:contain}
        .verein{font-size:1.05rem;font-weight:900;letter-spacing:.02em;margin:2px 0 0}
        .anlass{font-size:.74rem;font-style:italic}
        .zeile{display:flex;justify-content:space-between;font-size:.72rem;margin:2px 0}
        .titel{text-align:center;font-size:1.5rem;font-weight:900;letter-spacing:.22em;
               margin:10px 0 2px;padding:5px 0;border-top:2px solid #000;border-bottom:2px solid #000}
        .betrag{text-align:center;font-size:2.6rem;font-weight:900;margin:10px 0 2px;line-height:1}
        .inworten{text-align:center;font-size:.72rem;margin-bottom:8px}
        .qr{text-align:center;margin:6px 0}
        .code{text-align:center;font-family:ui-monospace,'Courier New',monospace;font-size:1.05rem;
              font-weight:900;letter-spacing:.08em;margin:4px 0 8px}
        .gueltig{text-align:center;font-size:.9rem;font-weight:900;border:2px solid #000;
                 border-radius:5px;padding:5px;margin:6px 0}
        .klein{font-size:.68rem;line-height:1.5}
        .fuss{border-top:1px dashed #000;margin-top:8px;padding-top:6px;text-align:center}
        .dank{text-align:center;font-size:.8rem;font-weight:700;margin-top:8px}
        /* 26.11.2026 (Betreiber: "Wenn man den drueckt, kommt kein Button, um dort wieder rauszukommen"):
           derselbe Zurueck-Knopf wie beim Kassenbon (app.js, Bon ansehen 02.10.2026). Steht ueber dem
           Beleg, beim Ausdruck unsichtbar. */
        body{padding-top:58px}
        .kc-bon-zurueck{position:fixed;top:8px;left:8px;padding:10px 16px;font-size:14px;font-weight:800;border:2px solid #334155;border-radius:8px;background:#fff;color:#111;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);font-family:Arial,sans-serif}
        .kc-bon-hinweis{position:fixed;top:58px;left:8px;right:8px;padding:8px 12px;border-radius:8px;background:#fef3c7;color:#78350f;font:700 13px Arial,sans-serif}
        @media print{body{padding-top:6px}.kc-bon-zurueck,.kc-bon-hinweis{display:none!important}}
        ${BELEG_STIL}
      </style></head><body>
      <button type="button" class="kc-bon-zurueck" onclick="kcBonZurueck()">\u2190 Zurück zur Kasse</button>
      <div class="kc-bon-hinweis" id="kcBonHinweis" hidden>Bitte dieses Fenster schließen (oben \u2715), dann ist die Kasse wieder da.</div>
      <script>function kcBonZurueck(){try{if(window.opener&&!window.opener.closed)window.opener.focus()}catch(e){}try{window.close()}catch(e){}setTimeout(function(){if(!window.closed){if(history.length>1)history.back();else document.getElementById("kcBonHinweis").hidden=false}},300)}<\/script>
      <div class="kopf">
        ${logo ? `<img src="${esc(logo)}" alt="">` : ''}
        <div class="verein">${esc(verein)}</div>
        ${anlass ? `<div class="anlass">${esc(anlass)}</div>` : ''}
      </div>

      <div class="zeile"><span>Datum</span><span>${datum(g.issuedAt)} ${new Date(g.issuedAt).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})}</span></div>
      ${kasse ? `<div class="zeile"><span>Kasse</span><span>${esc(kasse)}</span></div>` : ''}
      ${bediener ? `<div class="zeile"><span>Bediener</span><span>${esc(bediener)}</span></div>` : ''}

      <div class="titel">GUTSCHEIN</div>
      <div class="betrag">${geld(g.amount)}</div>
      <div class="inworten">${esc(inWorten(g.amount))}</div>

      <div class="qr"><img id="qr" alt=""></div>
      <div class="code">${esc(g.code)}</div>

      <div class="gueltig">Gültig bis ${datum(g.expiresAt)}</div>

      <div class="klein">
        Einlösbar an unserem Verkaufsstand gegen Speisen und Getränke.<br>
        Restbeträge bleiben auf diesem Gutschein – die Nummer bleibt gültig.<br>
        Keine Barauszahlung. Bitte diesen Beleg aufbewahren und beim Einlösen vorlegen.
      </div>

      <div class="dank">Viel Freude beim Genießen!</div>

      <div class="fuss klein">${esc(verein)}${kasse ? ` · ${esc(kasse)}` : ''}<br>${esc(g.code)}</div>
      ${kaufbeleg(g)}
      </body></html>`;
  }

  // KC-GUTSCHEIN-KAUFBELEG (H7, r205, Betreiber 31.12.: „immer“): Der Kunde bekommt zum Gutschein einen eigenen Kaufbeleg. Er steht im
  // selben Druck auf einer eigenen Seite - so bleibt es bei einem Fenster, und der Gutschein lässt sich ohne Beleg verschenken.
  // Kein Umsatz und keine Bonnummer. Ohne QR-Code, damit ihn niemand für den Gutschein hält. Steuer weist er nicht aus; die
  // steuerliche Einordnung der Gutscheine bestätigt noch der Steuerberater.
  function kaufbeleg(g, {kopie = false} = {}) {
    let m = {};
    try { m = state.master; } catch (e) { try { m = JSON.parse(localStorage.getItem('kc_master_v040') || '{}'); } catch (x) { m = {}; } }
    const t = {transactionId: 'gs:' + g.code, registerId: g.registerId || m.registerId || '', time: g.issuedAt, training: g.training === true};
    const anschrift = typeof kcBonAnschrift === 'function' ? kcBonAnschrift() : [];
    const tse = typeof kcBonTse === 'function' ? kcBonTse(t, esc) : '';
    const wann = new Date(g.issuedAt);
    return `<section class="kaufbeleg">
        <div class="kopf"><div class="verein">${esc(m.clubName || 'Köcheclub Werne')}</div>
          ${m.eventName ? `<div class="anlass">${esc(m.eventName)}</div>` : ''}${anschrift.map((z) => `<div class="klein">${esc(z)}</div>`).join('')}</div>
        ${g.training === true ? '<div class="gueltig">ÜBUNG – kein gültiger Beleg</div>' : ''}${kopie ? '<div class="gueltig">KOPIE – Nachdruck</div>' : ''}
        <div class="belegtitel">Beleg Gutscheinkauf</div>
        <div class="zeile"><span>Datum</span><span>${wann.toLocaleDateString('de-DE')} ${wann.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})}</span></div>
        <div class="zeile"><span>Kasse</span><span>${esc(m.registerName || '')} (${esc(t.registerId)})</span></div>
        <div class="zeile"><span>Bediener</span><span>${esc(global.KCBelegBediener || 'Team')}</span></div>
        <div class="zeile"><span>Gutschein-Nr.</span><span>${esc(g.code)}</span></div>
        <div class="zeile belegsumme"><span>1× Gutschein</span><span>${geld(g.amount)}</span></div>
        <div class="zeile"><span>Zahlart</span><span>Bar</span></div>
        <div class="klein">Keine Umsatzsteuer ausgewiesen.<br><b>Dieser Beleg ist kein Gutschein</b> und kann nicht eingelöst werden.</div>
        ${tse}
      </section>`;
  }
  const BELEG_STIL = `.kaufbeleg{border-top:2px dashed #94a3b8;margin-top:22px;padding-top:12px}
        .belegtitel{text-align:center;font-size:1.05rem;font-weight:900;margin:8px 0}
        .belegsumme{font-size:1rem;font-weight:900;border-top:1px solid #000;padding-top:4px;margin-top:6px}
        .rule{border-top:1px dashed #000;margin:6px 0}.tse{font-size:.62rem;overflow-wrap:anywhere}.tse-qr{display:block;width:48mm;margin:6px auto 0}
        @media print{.kaufbeleg{break-before:page;border-top:0;margin-top:0;padding-top:0}.nur-beleg .kaufbeleg{break-before:auto}}`;
  // Nachdruck des Belegs aus der Gutschein-Liste (Popup blockiert, Papier leer) - nur der Beleg, nie ein zweiter Gutschein.
  function druckeBeleg(g) {
    const fenster = global.open('', '_blank', 'width=400,height=680');
    if (!fenster) { alert('Der Druck wurde vom Browser blockiert. Bitte Pop-ups für diese Seite erlauben.'); return; }
    const seite = bonInhalt(g), kopf = seite.slice(0, seite.indexOf('<div class="kopf">'));
    fenster.document.write(kopf.replace('<body>', '<body class="nur-beleg">') + kaufbeleg(g, {kopie: true}) + '</body></html>');
    fenster.document.close();
    setTimeout(() => { try { fenster.print(); } catch (e) {} }, 400);
  }

  // Betrag in Worten - erschwert nachträgliches Verändern des Zahlenbetrags auf dem Beleg.
  function inWorten(betrag) {
    const einer = ['null','ein','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn',
      'elf','zwölf','dreizehn','vierzehn','fünfzehn','sechzehn','siebzehn','achtzehn','neunzehn'];
    const zehner = ['','','zwanzig','dreißig','vierzig','fünfzig','sechzig','siebzig','achtzig','neunzig'];
    const wort = (n) => {
      if (n < 20) return einer[n];
      if (n < 100) { const z = Math.floor(n / 10), e = n % 10; return e ? `${einer[e]}und${zehner[z]}` : zehner[z]; }
      if (n < 1000) { const h = Math.floor(n / 100), r = n % 100; return `${h === 1 ? 'ein' : einer[h]}hundert${r ? wort(r) : ''}`; }
      return String(n);
    };
    const ganz = Math.floor(betrag), cent = Math.round((betrag - ganz) * 100);
    return `\u2013 ${wort(ganz)} Euro${cent ? ` ${wort(cent)} Cent` : ''} \u2013`;
  }

  // QR-Code für den Gutschein.
  //
  // BEFUND: Ich hatte hier QRCode.toDataURL verwendet - das gibt es in dieser Kasse gar nicht.
  // Sie nutzt qrcode(0,"M") aus qrcode-generator.js. Der Gutschein wäre also OHNE QR-Code
  // gedruckt worden, und das wäre erst am Stand aufgefallen, wenn ihn jemand einlösen will.
  // Jetzt derselbe Weg wie beim Bon-QR der Kasse: als Bildpunkte auf eine Zeichenfläche und
  // von dort als Bild in den Ausdruck.
  function qrBild(text, groesse) {
    try {
      if (typeof qrcode !== 'function') return null;
      const qr = qrcode(0, 'M');
      qr.addData(String(text));
      qr.make();
      const flaeche = document.createElement('canvas');
      flaeche.width = flaeche.height = groesse;
      const ctx = flaeche.getContext('2d');
      const felder = qr.getModuleCount(), rand = 4, zelle = groesse / (felder + rand * 2);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, groesse, groesse);
      ctx.fillStyle = '#000';
      for (let z = 0; z < felder; z++) {
        for (let sp = 0; sp < felder; sp++) {
          if (qr.isDark(z, sp)) {
            ctx.fillRect(Math.floor((sp + rand) * zelle), Math.floor((z + rand) * zelle),
                         Math.ceil(zelle), Math.ceil(zelle));
          }
        }
      }
      return flaeche.toDataURL('image/png');
    } catch (fehler) { return null; }
  }

  const tseAn = () => { try { return state.master.tseEntwicklungAktiv === true && !!global.KCTseRelay?.warteAufSignatur; } catch (e) { return false; } };
  async function druckeBon(g) {
    // QR-Code VOR dem Öffnen erzeugen: im Druckfenster gibt es die Bibliothek nicht.
    const qr = qrBild(g.code, 200);
    const fenster = global.open('', '_blank', 'width=400,height=680');
    if (!fenster) { alert('Der Druck wurde vom Browser blockiert. Bitte Pop-ups für diese Seite erlauben.'); return; }
    // Fenster ist schon offen (sonst blockiert der Browser). Mit TSE kurz auf die Signatur warten, ohne TSE geht es sofort weiter.
    if (tseAn()) { global.KCEinzelbuchung?.pruefen?.(); try { await global.KCTseRelay.warteAufSignatur('gs:' + g.code); } catch (e) { /* der Beleg nennt den Ausfall */ } }
    let inhalt = bonInhalt(g);
    inhalt = qr
      ? inhalt.replace('<img id="qr" alt="">', `<img id="qr" src="${qr}" alt="" style="width:190px;height:190px">`)
      // Ohne QR bleibt die Nummer groß und lesbar - der Gutschein ist dann von Hand
      // einlösbar statt unbrauchbar.
      : inhalt.replace('<div class="qr"><img id="qr" alt=""></div>', '');
    fenster.document.write(inhalt);
    fenster.document.close();
    setTimeout(() => { try { fenster.print(); } catch (e) {} }, 400);
  }

  function ausstellen() {
    const frei = Number(String(el('gsFreiBetrag').value || '').replace(',', '.'));
    const betrag = Math.round(Number(frei > 0 ? frei : gewaehlt) * 100) / 100;
    if (!betrag || betrag <= 0) { melde('gsErgebnis', 'warn', 'Bitte zuerst einen Betrag wählen.'); return; }
    if (betrag > 500) { melde('gsErgebnis', 'warn', 'Höchstbetrag ist 500,00 €.'); return; }
    // KC-GUTSCHEIN-RUECKFRAGE (19.12.2026, zweite Prüfung): Ein ausgestellter Gutschein erhöht sofort das Kassen-Soll und lässt
    // sich an der Kasse nicht zurücknehmen. Deshalb vor dem Ausstellen den Betrag bestätigen lassen (fängt auch den Doppeltipp ab).
    if (typeof global.askConfirm === 'function' && el('confirmDialog')) {
      global.askConfirm('Gutschein ausstellen', `Gutschein über ${geld(betrag)} ausstellen? Den Betrag danach bar kassieren.`, () => ausstellenBestaetigt(betrag));
      return;
    }
    ausstellenBestaetigt(betrag);
  }
  function ausstellenBestaetigt(betrag) {
    const g = K.ausstellen(betrag, 'gutschein');
    // r142 (G4): bei vollem Speicher ist der Gutschein NICHT ausgestellt - nicht drucken, nicht kassieren.
    if (g.gespeichert === false) {
      melde('gsErgebnis', 'warn', '<strong>Gutschein NICHT ausgestellt</strong> – der Speicher der Kasse ist voll.<br>'
        + '<em>Nicht drucken und KEIN Geld kassieren.</em> Bitte den Betreiber informieren.');
      global.KCBedienungFarbig?.gutscheinPruefen?.();
      return;
    }
    melde('gsErgebnis', 'gut',
      `<strong>${esc(g.code)}</strong> über ${geld(g.amount)} ausgestellt.<br>`
      + `Gültig bis ${datum(g.expiresAt)}.<br>`
      + `<em>Bitte den Betrag jetzt als Barzahlung kassieren – der Gutschein ist noch kein Umsatz, sondern eine Anzahlung.</em>`);
    druckeBon(g);
    gewaehlt = null; el('gsFreiBetrag').value = '';
    document.querySelectorAll('[data-gs-betrag]').forEach((x) => x.classList.remove('aktiv'));
    global.KCBedienungFarbig?.gutscheinPruefen?.();   // Anzeige und Druckknopf nachziehen (seit der Rückfrage erst hier)
  }

  let pruefLauf = 0;
  async function pruefen() {
    const code = el('gsCode').value.trim();
    if (!code) { melde('gsPruefErgebnis', 'warn', 'Bitte die Gutscheinnummer eingeben oder scannen.'); return; }
    const lauf = ++pruefLauf;
    melde('gsPruefErgebnis', 'info', 'Gutschein wird geprüft …');
    const ab = await K.abgleichen(code);
    if (lauf !== pruefLauf) return;   // inzwischen eine andere Nummer geprüft
    const g = ab.gutschein;
    if (!g) {
      melde('gsPruefErgebnis', 'warn', ab.verbunden ? 'Kein Gutschein mit dieser Nummer gefunden.'
        : 'Diesen Gutschein kennt diese Kasse nicht, und der Kassen-PC ist gerade nicht erreichbar. Bitte an der Kasse einlösen, an der er gekauft wurde, oder gleich noch einmal versuchen.');
      return;
    }
    const z = K.zustand(g);
    if (z === 'abgelaufen') { melde('gsPruefErgebnis', 'warn', `Dieser Gutschein war bis ${datum(g.expiresAt)} gültig.`); return; }
    if (z === 'storniert') { melde('gsPruefErgebnis', 'warn', 'Dieser Gutschein wurde storniert und ist nichts mehr wert.'); return; }
    if (z === 'eingeloest') { melde('gsPruefErgebnis', 'warn', 'Auf diesem Gutschein ist kein Guthaben mehr.'); return; }
    if (K.uebungsSperre(g)) { melde('gsPruefErgebnis', 'warn', K.uebungsSperre(g)); return; }
    const offen = typeof global.total === 'function' ? +global.total().toFixed(2) : 0;
    // Schon als Teilzahlung auf diesem Bon angerechnet? Dann nicht ein zweites Mal verwenden.
    if (typeof global.kcGutscheinImBon === 'function' && global.kcGutscheinImBon(g.code) > 0) {
      melde('gsPruefErgebnis', 'warn', 'Dieser Gutschein ist auf dem Bon schon angerechnet.'); return;
    }
    const nutzbar = Math.min(g.balance, offen || g.balance);
    const teil = offen > g.balance + 0.004;
    melde('gsPruefErgebnis', 'gut',
      `<strong>${esc(g.code)}</strong><br>Guthaben: <strong>${geld(g.balance)}</strong> · gültig bis ${datum(g.expiresAt)}<br>`
      + (ab.verbunden ? '' : '<small>Kassen-PC nicht erreichbar – Stand dieser Kasse. Einlösungen an anderen Kassen sind darin vielleicht noch nicht enthalten.</small><br>')
      + (offen > 0
        ? `Offener Bon: ${geld(offen)} \u2013 davon werden ${geld(nutzbar)} angerechnet.`
          + (teil ? `<br><em>Rest von ${geld(offen - g.balance)} danach ganz normal kassieren (z. B. BAR).</em>` : '')
          + `<div class="kc-gs-aktion"><button type="button" id="gsBuchen" class="kc-gs-haupt">${teil ? `${geld(nutzbar)} anrechnen \u2013 Rest ${geld(offen - g.balance)} kassieren` : `${geld(nutzbar)} einlösen und Bon abschließen`}</button></div>`
        : '<em>Zurzeit liegt kein Bon an. Bitte zuerst die Artikel erfassen.</em>'));
    el('gsBuchen')?.addEventListener('click', () => buchen(g));
  }

  // Einloesen bucht ueber denselben Weg wie der Personalverbrauch: Ware raus, kein Bargeld.
  // Damit landet der Umsatz genau einmal in den Zahlen - beim Einloesen, nicht beim Verkauf.
  async function buchen(g) {
    const offen = typeof global.total === 'function' ? +global.total().toFixed(2) : 0;
    if (offen <= 0) return;
    // Teilzahlung (08.10.2026): Guthaben als Minus-Zeile in den Warenkorb, Rest normal kassieren.
    // Abgezogen wird erst, wenn der Bon abgeschlossen ist (siehe kcGutscheinAnrechnen in app.js).
    if (offen > g.balance + 0.004) {
      if (typeof global.kcGutscheinAnrechnen !== 'function') {
        melde('gsPruefErgebnis', 'warn', 'Teilzahlung ist an dieser Kasse nicht verfügbar – bitte den Bon wie gewohnt abrechnen.');
        return;
      }
      const r = global.kcGutscheinAnrechnen(g.code, g.balance);
      if (!r.ok) { melde('gsPruefErgebnis', 'warn', r.grund); return; }
      el('gutscheinDialog').close();
      global.showMessage?.('Gutschein angerechnet', geld(r.angerechnet),
        `${g.code} \u00b7 Rest ${geld(r.rest)} jetzt ganz normal kassieren (z. B. BAR).`);
      return;
    }
    try {
      const knopf = el('gsBuchen'); if (knopf) knopf.disabled = true;   // Doppeltipp sperren
      // 0.3.0 (r148, PRUEFUNG_FUENF M11): die Gutscheinnummer steht im Bon (voucherCode) - der Finanzamt-Export braucht sie
      // für MehrzweckgutscheinEinloesung/GUTSCHEIN_NR. Vorher stand ein ganz mit Gutschein bezahlter Bon dort als „Unbar“.
      const beleg = await global.completeSale('voucher', {silent: true, voucherCode: g.code});
      // 08.10.2026: nur abbuchen, wenn der Bon wirklich gespeichert wurde (Doppeltipp/Abbruch
      // zog sonst doppelt bzw. ohne Bon ab) - und Trainingsbons verbrauchen kein Guthaben.
      if (!beleg) { if (knopf) knopf.disabled = false; return; }
      if (beleg.training) { el('gutscheinDialog').close(); global.showMessage?.('Training', geld(offen), 'Trainingsbon – das Guthaben bleibt unverändert.'); return; }
      // r142 (G4): der Bon ist gebucht. Das Abziehen vom Guthaben ist wiederholbar (Einloesungs-id aus dem Bon) und wird bei
      // vollem Speicher wie die anderen Schritte nach dem Bon nachgetragen - sonst bliebe der alte Saldo stehen (doppelt einloesbar).
      const angaben = {bon: beleg.bon || '', id: `${beleg.transactionId || beleg.bon}:${g.code}`};
      let ergebnis = K.einloesen(g.code, offen, angaben);
      if (ergebnis.nichtGespeichert && typeof global.kcNachtragSchritt === 'function') {
        if (!global.kcNachtragSchritt(`Gutschein ${g.code} Bon ${beleg.bon}`, () => { ergebnis = K.einloesen(g.code, offen, angaben); if (ergebnis.nichtGespeichert) throw new Error(ergebnis.grund); }, beleg.transactionId)) {
          global.kcSpeicherVollMelden?.(`Bon ${beleg.bon} ist gebucht. Abzug vom Gutschein ${g.code}`);
          el('gutscheinDialog').close();
          return;
        }
      }
      if (!ergebnis.ok) { melde('gsPruefErgebnis', 'warn', ergebnis.grund); return; }
      el('gutscheinDialog').close();
      global.showMessage?.('Mit Gutschein bezahlt', geld(ergebnis.genutzt),
        `${g.code} \u00b7 Restguthaben ${geld(ergebnis.rest)}`);
    } catch (fehler) {
      melde('gsPruefErgebnis', 'warn', `Buchung fehlgeschlagen: ${fehler.message}`);
    }
  }

  function zeichneListe() {
    const ziel = el('gsListe');
    if (!ziel) return;
    const suche = (el('gsSuche')?.value || '').trim().toUpperCase();
    const filter = el('gsFilter')?.value || 'alle';
    const alle = K.alle().slice().reverse();
    const liste = alle.filter((g) => (!suche || g.code.includes(suche))
      && (filter === 'alle' || K.zustand(g) === filter));
    ziel.innerHTML = liste.length ? liste.map((g) => {
      const z = K.zustand(g);
      return `<div class="kc-gs-zeile kc-gs-${z}">
        <span class="kc-gs-code">${esc(g.code)}</span>
        <span>${geld(g.amount)}</span>
        <span class="kc-gs-rest">${geld(g.balance)}</span>
        <span class="kc-gs-zustand">${K.ZUSTAND_TEXT[z]}</span>
        <span class="kc-gs-datum">bis ${datum(g.expiresAt)}${z !== 'storniert' && g.redemptions.length ? ` \u00b7 ${g.redemptions.length}\u00d7 eingelöst` : ''}</span>
        ${!g.fremd && g.training !== true ? `<button type="button" class="kc-gs-beleg" data-gs-beleg="${esc(g.code)}" style="grid-column:1/-1;justify-self:end;min-height:44px;padding:6px 14px;border:1px solid #334155;border-radius:8px;background:#fff;color:#111;font-weight:800">Beleg nachdrucken</button>` : ''}
        ${g.fremd ? '<small class="kc-gs-fremd" style="grid-column:1/-1">an einer anderen Kasse ausgestellt</small>' : ''}
        ${z === 'offen' && !g.redemptions.length && !g.fremd && !K.stornoSperre(g) ? `<button type="button" class="kc-gs-storno" data-gs-storno="${esc(g.code)}" style="grid-column:1/-1;justify-self:end;min-height:44px;padding:6px 14px;border:1px solid #b91c1c;border-radius:8px;background:#fff;color:#b91c1c;font-weight:800">Stornieren</button>` : ''}
      </div>`;
    }).join('') : '<p class="kc-gs-leer">Keine Gutscheine für diese Auswahl.</p>';
    el('gsSumme').textContent = `Offenes Guthaben insgesamt: ${geld(K.offeneVerpflichtung())}`;
    ziel.querySelectorAll('[data-gs-beleg]').forEach((b) => b.onclick = () => { const g = K.finde(b.dataset.gsBeleg); if (g) druckeBeleg(g); });
    ziel.querySelectorAll('[data-gs-storno]').forEach((b) => b.onclick = () => stornoFragen(b.dataset.gsStorno));
  }
  async function stornoFragen(code) {
    const ab = await K.abgleichen(code);
    const g = ab.gutschein; if (!g) return;
    if (K.zustand(g) !== 'offen' || g.redemptions.length) {
      if (typeof global.notify === 'function') global.notify('warning', 'Von diesem Gutschein wurde inzwischen an einer Kasse etwas eingelöst – er kann nicht mehr storniert werden.', 'gutschein-storno', 8000);
      zeichneListe(); return;
    }
    const tun = () => { const r = K.stornieren(code, 'An der Kasse storniert');
      if (typeof global.notify === 'function') global.notify(r.ok ? 'success' : 'warning', r.ok ? `Gutschein ${g.code} storniert – ${geld(r.betrag)} bar zurückgeben.` : r.grund, 'gutschein-storno', 8000);
      zeichneListe(); };
    if (typeof global.askConfirm === 'function' && el('confirmDialog')) global.askConfirm('Gutschein stornieren', `Gutschein ${g.code} über ${geld(g.amount)} stornieren? Der Zettel ist danach nichts mehr wert – den Betrag bar zurückgeben.${ab.verbunden ? '' : ' Achtung: Der Kassen-PC ist nicht erreichbar. Ob der Gutschein schon an einer anderen Kasse eingelöst wurde, kann nicht geprüft werden.'}`, tun);
    else tun();
  }

  function melde(id, art, html) {
    const feld = el(id);
    if (!feld) return;
    feld.hidden = false;
    feld.className = `kc-gs-ergebnis kc-gs-${art}`;
    feld.innerHTML = html;
  }

  function oeffne() {
    zeichneBetraege(); zeichneZiffern(); reiter('verkauf');
    el('gsErgebnis').hidden = true; el('gsPruefErgebnis').hidden = true;
    el('gsCode').value = ''; el('gsFreiBetrag').value = ''; gewaehlt = null;
    el('gutscheinDialog').showModal();
  }

  function verdrahten() {
    if (!el('gutscheinDialog')) return;
    document.querySelectorAll('[data-gs-reiter]').forEach((b) => b.onclick = () => reiter(b.dataset.gsReiter));
    el('gsAusstellen').onclick = ausstellen;
    el('gsPruefen').onclick = pruefen;
    el('gsSuche').oninput = zeichneListe;
    el('gsFilter').onchange = zeichneListe;
    document.querySelector('[data-gs-schliessen]').onclick = () => el('gutscheinDialog').close();
    document.querySelectorAll('.more-grid button[data-action="gutschein"]').forEach((b) =>
      b.addEventListener('click', () => { el('moreDialog')?.close(); setTimeout(oeffne, 120); }));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', verdrahten);
  else verdrahten();
  global.KCGutscheinUI = {oeffne, zeichneListe};
})(window);
