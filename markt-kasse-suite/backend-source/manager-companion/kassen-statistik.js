'use strict';
// KASSE-STATISTIK Stufe 1 (05.12.2026): technische Verbindungsstatistik je Kasse in 5-Minuten-Fenstern.
//
// Anlass: Weihnachtsmarkt 05.12.2026 - „Kassen live“ zeigte Kassen gelb/rot, obwohl gebucht wurde. Der
// Augenblicks-Zustand allein sagt nicht, wie oft und wie lange eine Kasse wirklich weg war, ob nur der
// Bildschirm dunkel war oder wie traege das WLAN antwortete. Darum fasst der Mini-PC je Kasse und
// 5-Minuten-Fenster zusammen:
//   - Lebenszeichen (Anzahl),
//   - Antwortzeit des Lebenszeichens (vom Tablet gemessen, kommt im NAECHSTEN Lebenszeichen mit):
//     typisch (Median) und langsamste,
//   - Sekunden verbunden / Standby (Bildschirm aus) / weg (Verbindung verloren),
//   - Abbrueche (connection_lost) und Standby-Wechsel (screen_off),
//   - niedrigster Akkustand (nur wenn das Tablet ihn wirklich meldet - sonst leer, nie ein angenommener Wert).
// Nur technische Werte: keine Bons, Betraege, Artikel oder Namen (auch der Bedienername wird NICHT uebernommen).
//
// Zustaende:
//   verbunden - die Kasse meldet sich (jedes Live-Ereignis ausser screen_off),
//   standby   - die Kasse hat sich mit screen_off abgemeldet (Bildschirm aus),
//   weg       - der Mini-PC hat connection_lost eingetragen,
//   (keiner)  - noch nichts gehoert, oder laenger als WEG_HOECHSTENS_MS weg bzw. STANDBY_HOECHSTENS_MS im
//               Standby (Feierabend, Tablet aus). Diese Zeit wird NICHT gezaehlt, damit die Nacht die
//               Verfuegbarkeit nicht verfaelscht. Ehrlich sichtbar bleibt sie trotzdem: verbunden + standby
//               + weg < 300 s im Fenster.
// Die Zahlen werden laufend (jede Minute) in die Tabelle geschrieben, ein Neustart des Mini-PCs kostet
// hoechstens die letzte Minute.

const FENSTER_MS = 5 * 60 * 1000;
const SCHREIBEN_ALLE_MS = 60 * 1000;
const WEG_HOECHSTENS_MS = 30 * 60 * 1000;
const STANDBY_HOECHSTENS_MS = 4 * 60 * 60 * 1000;
const ANTWORT_HOECHSTENS_MS = 120 * 1000; // groessere Werte sind keine Antwortzeit, sondern ein angehaltener Browser
const AUFBEWAHRUNG_FENSTER_TAGE = 90;

function fensterStart(ms) { return Math.floor(ms / FENSTER_MS) * FENSTER_MS; }
function tagBerlin(ms) { return new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); }
function median(werte) {
  if (!werte.length) return null;
  const s = werte.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
function gueltigeAntwortMs(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= ANTWORT_HOECHSTENS_MS ? Math.round(v) : null;
}
function gueltigerAkku(a) {
  if (!a || typeof a !== 'object' || a.unbekannt) return null;
  const s = a.stand;
  return typeof s === 'number' && Number.isFinite(s) && s >= 0 && s <= 100 ? Math.round(s) : null;
}

class KassenStatistik {
  constructor(db, { jetzt = () => Date.now() } = {}) {
    this.db = db;
    this.jetzt = jetzt;
    this.kassen = new Map();   // registerId -> { zustand, seitMs, gezaehltBisMs }
    this.fenster = new Map();  // `${registerId}|${start}` -> Sammler
    this.letztesSchreibenMs = 0;
  }

  _sammler(registerId, startMs) {
    const k = `${registerId}|${startMs}`;
    let f = this.fenster.get(k);
    if (!f) {
      f = { registerId, startMs, lebenszeichen: 0, antworten: [], antwortMax: null, sek: { verbunden: 0, standby: 0, weg: 0 }, abbrueche: 0, standbyWechsel: 0, akkuMin: null, geaendert: true };
      this.fenster.set(k, f);
    }
    return f;
  }

  // Zeit seit der letzten Zaehlung dem bisherigen Zustand gutschreiben - ueber Fenstergrenzen hinweg aufgeteilt.
  _zaehleBis(registerId, k, bisMs) {
    if (!k.zustand || bisMs <= k.gezaehltBisMs) { k.gezaehltBisMs = Math.max(k.gezaehltBisMs, bisMs); return; }
    const grenze = k.zustand === 'weg' ? WEG_HOECHSTENS_MS : k.zustand === 'standby' ? STANDBY_HOECHSTENS_MS : Infinity;
    const ende = Math.min(bisMs, k.seitMs + grenze);
    let t = k.gezaehltBisMs;
    while (t < ende) {
      const start = fensterStart(t);
      const stueckEnde = Math.min(ende, start + FENSTER_MS);
      const f = this._sammler(registerId, start);
      f.sek[k.zustand] += (stueckEnde - t) / 1000;
      f.geaendert = true;
      t = stueckEnde;
    }
    k.gezaehltBisMs = bisMs;
    if (ende < bisMs) k.zustand = null; // zu lange weg/Standby: ab hier unbekannt, nicht mehr gezaehlt
  }

  // type: Art des Live-Ereignisses (heartbeat, screen_off, sale ...) oder die vom Mini-PC selbst
  // eingetragenen Verbindungsereignisse (connection_lost, connection_regained, screen_on).
  ereignis(type, registerId, payload = {}, zeitMs = this.jetzt()) {
    if (!registerId || typeof type !== 'string') return;
    let k = this.kassen.get(registerId);
    if (!k) { k = { zustand: null, seitMs: zeitMs, gezaehltBisMs: zeitMs }; this.kassen.set(registerId, k); }
    this._zaehleBis(registerId, k, zeitMs);
    const f = this._sammler(registerId, fensterStart(zeitMs));
    f.geaendert = true;
    let neu;
    if (type === 'screen_off') { neu = 'standby'; f.standbyWechsel++; }
    else if (type === 'connection_lost') { neu = 'weg'; f.abbrueche++; }
    else neu = 'verbunden';
    if (type === 'heartbeat') {
      f.lebenszeichen++;
      const ms = gueltigeAntwortMs(payload && payload.antwortMs);
      if (ms !== null) { f.antworten.push(ms); f.antwortMax = f.antwortMax === null ? ms : Math.max(f.antwortMax, ms); }
    }
    const akku = gueltigerAkku(payload && payload.akku);
    if (akku !== null) f.akkuMin = f.akkuMin === null ? akku : Math.min(f.akkuMin, akku);
    if (neu !== k.zustand) { k.zustand = neu; k.seitMs = zeitMs; }
  }

  // Alle paar Sekunden aufgerufen (Verbindungspruefung des Mini-PCs). Schreibt hoechstens einmal je Minute.
  tick(zeitMs = this.jetzt(), { erzwingen = false } = {}) {
    for (const [id, k] of this.kassen) this._zaehleBis(id, k, zeitMs);
    if (!erzwingen && zeitMs - this.letztesSchreibenMs < SCHREIBEN_ALLE_MS) return 0;
    this.letztesSchreibenMs = zeitMs;
    const n = this.schreiben(zeitMs);
    // Eigene Aufbewahrung (90 Tage) einmal am Tag - unabhaengig von pruneOperationalData(), das derzeit
    // nirgends regelmaessig aufgerufen wird.
    if (this.db && zeitMs - (this.letztesAufraeumenMs || 0) > 24 * 3600 * 1000) {
      this.letztesAufraeumenMs = zeitMs;
      try { this.aufraeumen(AUFBEWAHRUNG_FENSTER_TAGE, zeitMs); } catch (e) { /* nachrangig */ }
    }
    return n;
  }

  schreiben(zeitMs = this.jetzt()) {
    if (!this.db) return 0;
    const jetztIso = new Date(zeitMs).toISOString();
    const offen = fensterStart(zeitMs);
    const tage = new Set();
    let n = 0;
    const upsert = this.db.prepare(`
      INSERT INTO kassen_statistik_fenster (register_id, fenster_start, tag, lebenszeichen, antwort_ms_typisch, antwort_ms_max, antwort_anzahl,
        sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, abgeschlossen, geaendert_um)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(register_id, fenster_start) DO UPDATE SET lebenszeichen=excluded.lebenszeichen, antwort_ms_typisch=excluded.antwort_ms_typisch,
        antwort_ms_max=excluded.antwort_ms_max, antwort_anzahl=excluded.antwort_anzahl, sek_verbunden=excluded.sek_verbunden,
        sek_standby=excluded.sek_standby, sek_weg=excluded.sek_weg, abbrueche=excluded.abbrueche, standby_wechsel=excluded.standby_wechsel,
        akku_min=excluded.akku_min, abgeschlossen=excluded.abgeschlossen, geaendert_um=excluded.geaendert_um
    `);
    for (const [schluessel, f] of this.fenster) {
      const abgeschlossen = f.startMs < offen;
      // Ein Fenster wird auch dann noch einmal geschrieben, wenn es sich nur abgeschlossen hat (abgeschlossen = 1).
      if (f.geaendert || (abgeschlossen && !f.alsAbgeschlossen)) {
        const tag = tagBerlin(f.startMs);
        try {
          upsert.run(f.registerId, new Date(f.startMs).toISOString(), tag, f.lebenszeichen, median(f.antworten), f.antwortMax, f.antworten.length,
            Math.round(f.sek.verbunden), Math.round(f.sek.standby), Math.round(f.sek.weg), f.abbrueche, f.standbyWechsel, f.akkuMin,
            abgeschlossen ? 1 : 0, jetztIso);
          f.geaendert = false; f.alsAbgeschlossen = abgeschlossen; n++;
          tage.add(`${f.registerId}|${tag}`);
        } catch (e) { /* Statistik ist nachrangig - Kassenbetrieb und Live-Anzeige nie beeinträchtigen */ }
      }
      if (abgeschlossen && f.alsAbgeschlossen && !f.geaendert) this.fenster.delete(schluessel);
    }
    for (const t of tage) { const [id, tag] = t.split('|'); this._tagZusammenfassen(id, tag, jetztIso); }
    return n;
  }

  // Tagessumme aus den Fenstern neu bilden (bleibt die ganze Saison, die Fenster nur 90 Tage).
  _tagZusammenfassen(registerId, tag, jetztIso) {
    try {
      const z = this.db.prepare(`
        SELECT COUNT(*) AS fenster, SUM(lebenszeichen) AS lz, MAX(antwort_ms_max) AS amax, SUM(antwort_anzahl) AS aanz,
          SUM(sek_verbunden) AS sv, SUM(sek_standby) AS ss, SUM(sek_weg) AS sw, SUM(abbrueche) AS ab, SUM(standby_wechsel) AS st,
          MIN(akku_min) AS akku, MIN(fenster_start) AS von, MAX(fenster_start) AS bis
        FROM kassen_statistik_fenster WHERE register_id = ? AND tag = ?`).get(registerId, tag);
      const typ = this.db.prepare('SELECT antwort_ms_typisch AS t FROM kassen_statistik_fenster WHERE register_id = ? AND tag = ? AND antwort_ms_typisch IS NOT NULL')
        .all(registerId, tag).map((r) => r.t);
      this.db.prepare(`
        INSERT INTO kassen_statistik_tag (register_id, tag, fenster, lebenszeichen, antwort_ms_typisch, antwort_ms_max, antwort_anzahl,
          sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, erstes_fenster, letztes_fenster, geaendert_um)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(register_id, tag) DO UPDATE SET fenster=excluded.fenster, lebenszeichen=excluded.lebenszeichen,
          antwort_ms_typisch=excluded.antwort_ms_typisch, antwort_ms_max=excluded.antwort_ms_max, antwort_anzahl=excluded.antwort_anzahl,
          sek_verbunden=excluded.sek_verbunden, sek_standby=excluded.sek_standby, sek_weg=excluded.sek_weg, abbrueche=excluded.abbrueche,
          standby_wechsel=excluded.standby_wechsel, akku_min=excluded.akku_min, erstes_fenster=excluded.erstes_fenster,
          letztes_fenster=excluded.letztes_fenster, geaendert_um=excluded.geaendert_um
      `).run(registerId, tag, z.fenster, z.lz || 0, median(typ), z.amax, z.aanz || 0, z.sv || 0, z.ss || 0, z.sw || 0, z.ab || 0, z.st || 0,
        z.akku, z.von, z.bis, jetztIso);
    } catch (e) { /* nachrangig */ }
  }

  // Fuer die Stand-Bruecke (Stufe 2) und den PC-Manager (Stufe 4): nur was seit `seit` geaendert wurde.
  // Alle Zeilen eines Schreibvorgangs haben denselben geaendert_um. Darum wird an einer Seitengrenze nie mitten in
  // einem Zeitstempel abgeschnitten, und "bis" bleibt bei einer vollen Liste auf deren letztem Zeitstempel.
  // Doppelt gelieferte Zeilen schaden nicht (der Empfaenger ueberschreibt je Kasse + Fenster/Tag).
  lesen({ seit = null, limit = 2000 } = {}) {
    const lim = Math.min(5000, Math.max(1, Number(limit) || 2000));
    const ab = typeof seit === 'string' && seit ? seit : '';
    const F = `SELECT register_id AS kasse, fenster_start AS start, tag, lebenszeichen, antwort_ms_typisch AS antwortTypischMs,
        antwort_ms_max AS antwortMaxMs, antwort_anzahl AS antwortAnzahl, sek_verbunden AS sekVerbunden, sek_standby AS sekStandby, sek_weg AS sekWeg,
        abbrueche, standby_wechsel AS standbyWechsel, akku_min AS akkuMin, abgeschlossen, geaendert_um AS geaendertUm FROM kassen_statistik_fenster`;
    const T = `SELECT register_id AS kasse, tag, fenster, lebenszeichen, antwort_ms_typisch AS antwortTypischMs, antwort_ms_max AS antwortMaxMs,
        antwort_anzahl AS antwortAnzahl, sek_verbunden AS sekVerbunden, sek_standby AS sekStandby, sek_weg AS sekWeg, abbrueche,
        standby_wechsel AS standbyWechsel, akku_min AS akkuMin, erstes_fenster AS erstesFenster, letztes_fenster AS letztesFenster, geaendert_um AS geaendertUm
      FROM kassen_statistik_tag`;
    const holen = (sql, ordnung, schluessel) => {
      const l = this.db.prepare(`${sql} WHERE geaendert_um > ? ORDER BY geaendert_um, ${ordnung} LIMIT ?`).all(ab, lim);
      const voll = l.length >= lim;
      if (voll) {
        const letzter = l[l.length - 1].geaendertUm, da = new Set(l.map(schluessel));
        for (const z of this.db.prepare(`${sql} WHERE geaendert_um = ? ORDER BY ${ordnung}`).all(letzter)) if (!da.has(schluessel(z))) l.push(z);
      }
      return { l, voll, letzter: l.length ? l[l.length - 1].geaendertUm : null };
    };
    const f = holen(F, 'register_id, fenster_start', (z) => `${z.kasse}|${z.start}`);
    const t = holen(T, 'register_id, tag', (z) => `${z.kasse}|${z.tag}`);
    let bis = ab || null;
    for (const z of [...f.l, ...t.l]) if (bis === null || z.geaendertUm > bis) bis = z.geaendertUm;
    if (f.voll && f.letzter < bis) bis = f.letzter;
    if (t.voll && t.letzter < bis) bis = t.letzter;
    return { fensterMinuten: FENSTER_MS / 60000, fenster: f.l, tage: t.l, bis, vollstaendig: !f.voll && !t.voll };
  }

  aufraeumen(tage = AUFBEWAHRUNG_FENSTER_TAGE, zeitMs = this.jetzt()) {
    const grenze = new Date(zeitMs - tage * 24 * 3600 * 1000).toISOString();
    return this.db.prepare('DELETE FROM kassen_statistik_fenster WHERE fenster_start < ?').run(grenze).changes;
  }
}

module.exports = { KassenStatistik, FENSTER_MS, WEG_HOECHSTENS_MS, STANDBY_HOECHSTENS_MS, AUFBEWAHRUNG_FENSTER_TAGE, median };
