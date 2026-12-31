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
//
// KICC-F-118 KASSE-STATISTIK-AUSLASTUNG (12.12.2026, Wunsch Hansi nach dem 11.12.: Spitzen 90 s / 105 s - Auslastung oder
// Technik?): zusaetzlich die ANZAHL der Buchungen je Kasse und Fenster (Spalte buchungen). Nur die Zahl - keine Betraege,
// Artikel, Bons oder Namen. Gezaehlt wird jeder neu ueber den sicheren Sync-Kanal angekommene Bon (received_events,
// type 'sale', Doppelte werden dort schon abgewiesen) nach seiner EIGENEN Uhrzeit (Bon-Zeit) - ein nachgereichter Bon
// landet also im richtigen Fenster, auch wenn er erst Minuten spaeter ankommt. Nicht gezaehlt: Schulung (training) und
// Bargeld-Bewegungen ohne Kunde (kcArt: Trinkgeld, Entnahme). Kasse = Kopplung (register_label), wie bei den
// Lebenszeichen. null = unbekannt (Fenster aus der Zeit vor diesem Update) - nie 0.
// Die Spalte wird beim ersten Gebrauch angelegt (kein neuer Schema-Stand: eine aeltere Mini-PC-Version startet weiter,
// falls zurueckgerollt werden muss - sie kennt die Spalte nicht und laesst sie in Ruhe).

// KC-KASSE-HAENGER-MESSUNG (13.12.2026, Wunsch Hansi: „merkst du, ob die Kassen bei der Bearbeitung am Stand Hänger haben?
// – Messung einbauen, aber vorsichtig“): Das Tablet misst selbst (pos/kc-haenger-messung.js) und schickt im Lebenszeichen
// nur Zahlen mit: tempo = { h: Hänger (Bildschirm > 1 s ohne Reaktion), hMax: längster Hänger in ms, b: gespeicherte Bons,
// bMax: längste Bon-Speicherung in ms }. Hier je 5-Minuten-Fenster aufsummiert (Spalten haenger_anzahl, haenger_ms_max,
// speichern_anzahl, speichern_ms_max). null = die Kasse meldet (noch) nicht – nie 0. Spalten werden beim ersten Gebrauch angelegt
// (wie buchungen): eine ältere Mini-PC-Version läuft weiter und lässt sie in Ruhe.
// KC-KASSE-WECHSEL-MESSUNG (15.12.2026, Wunsch Hansi: Mitglieder sagten, der Wechsel der Warengruppe habe manchmal länger
// gedauert): tempo bringt zusätzlich g (Wechsel der Warengruppe) und gMax (längster Wechsel in ms) mit. Spalten
// wechsel_anzahl, wechsel_ms_max. Eine Kasse mit älterer Messung schickt g nicht: dann bleiben beide null (unbekannt, nie 0).
const TEMPO_HOECHSTENS_MS = 120 * 1000;
const TEMPO_HOECHSTENS_ANZAHL = 1000;
function gueltigeZahl(v, max) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null; }
function gueltigesTempo(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
  const h = gueltigeZahl(t.h, TEMPO_HOECHSTENS_ANZAHL), b = gueltigeZahl(t.b, TEMPO_HOECHSTENS_ANZAHL);
  if (h === null || b === null) return null;
  const g = gueltigeZahl(t.g, TEMPO_HOECHSTENS_ANZAHL);
  return { h, hMax: h ? gueltigeZahl(t.hMax, TEMPO_HOECHSTENS_MS) : null, b, bMax: b ? gueltigeZahl(t.bMax, TEMPO_HOECHSTENS_MS) : null,
    g, gMax: g ? gueltigeZahl(t.gMax, TEMPO_HOECHSTENS_MS) : null };
}
const TEMPO_SPALTEN = ['haenger_anzahl', 'haenger_ms_max', 'speichern_anzahl', 'speichern_ms_max', 'wechsel_anzahl', 'wechsel_ms_max'];

// KC-PCM-WECHSEL-ANALYSE (31.12.2026): tempo.w = { jetzt: Tablet-Uhr, l: [[Zeit, Warengruppe, Kacheln, Warten, Rechnen, Zeichnen, Bilder,
// vorher, unvollständig], …] } - die einzelnen Wechsel, damit der PC-Manager zeigen kann, WARUM einer lange dauerte. Eigene Tabelle
// kassen_wechsel (beim ersten Gebrauch angelegt, 90 Tage). Jeder Wechsel kommt mehrfach an (das Tablet wiederholt ihn, falls ein
// Lebenszeichen verloren geht) - Schlüssel ist Kasse + Zeit auf der Tablet-Uhr, die erste Meldung gilt. Dazu die Länge der
// Warteschlange (queueDepth aus dem Lebenszeichen). Nur Technik und der Name der Warengruppe: keine Bons, Beträge, Artikel, Namen.
const WECHSEL_VORHER = new Set(['bon', 'wach', 'start']);
const WECHSEL_JE_MELDUNG = 40, WECHSEL_WARTEND = 500, WECHSEL_ALT_MS = 15 * 60 * 1000, SCHLANGE_GILT_MS = 90 * 1000, UHR_TOLERANZ_MS = 60 * 1000;
function gueltigeWechsel(w, empfangenMs) {
  if (!w || typeof w !== 'object' || !Array.isArray(w.l) || typeof w.jetzt !== 'number' || !Number.isFinite(w.jetzt)) return [];
  const versatz = empfangenMs - w.jetzt, falsch = Math.abs(versatz) > UHR_TOLERANZ_MS; // Tablet-Uhr geht falsch: auf die Mini-PC-Uhr umrechnen
  const aus = [];
  for (const z of w.l.slice(0, WECHSEL_JE_MELDUNG)) {
    if (!Array.isArray(z) || typeof z[0] !== 'number' || !Number.isFinite(z[0])) continue;
    const alter = w.jetzt - z[0];
    if (alter < -1000 || alter > WECHSEL_ALT_MS) continue;
    const [warten, rechnen, zeichnen, bilder] = [z[3], z[4], z[5], z[6]].map((v) => gueltigeZahl(v, TEMPO_HOECHSTENS_MS));
    if (warten === null || rechnen === null || zeichnen === null) continue;
    aus.push({ kennung: Math.round(z[0]), zeitMs: Math.round(z[0] + (falsch ? versatz : 0)), gruppe: typeof z[1] === 'string' && z[1] ? z[1].slice(0, 40) : null,
      artikel: gueltigeZahl(z[2], 1000), warten, rechnen, zeichnen, bilder, vorher: WECHSEL_VORHER.has(z[7]) ? z[7] : null, unvollstaendig: z[8] ? 1 : 0 });
  }
  return aus;
}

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
// Bon-Zeit in ms. Unlesbar -> Empfangszeit; deutlich in der Zukunft (falsche Tablet-Uhr) -> Empfangszeit.
function bonZeitMs(zeit, empfangenMs) {
  const ms = typeof zeit === 'number' ? zeit : typeof zeit === 'string' ? Date.parse(zeit) : NaN;
  return Number.isFinite(ms) && ms <= empfangenMs + 10 * 60 * 1000 ? ms : empfangenMs;
}
// Zaehlt dieser Bon als Buchung? Schulung und Bargeld-Bewegungen (kcArt) nicht.
function istBuchung(p) {
  return !!p && typeof p === 'object' && !p.training && !p.kcArt;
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
    this._buchungsSpalte = null; // null = noch nicht geprueft, true/false = vorhanden
    this._tempoSpalten = null;   // KC-KASSE-HAENGER-MESSUNG, wie _buchungsSpalte
    this._bonTabelle = null;     // KC-BON-EINMAL (r141), wie _buchungsSpalte
    this._bonAufgeraeumtMs = 0;
    this._wechselTabelle = null; // KC-PCM-WECHSEL-ANALYSE, wie _buchungsSpalte
    this._wechselNeu = new Map(); // `${registerId}|${kennung}` -> Wechsel, bis zum naechsten Schreiben (jede Minute)
    this._schlange = new Map();   // registerId -> { n, ms }
  }

  _wechselBereit() {
    if (this._wechselTabelle !== null || !this.db) return !!this._wechselTabelle;
    try {
      this.db.exec(`CREATE TABLE IF NOT EXISTS kassen_wechsel (register_id TEXT NOT NULL, kennung INTEGER NOT NULL, zeit TEXT NOT NULL, tag TEXT NOT NULL,
        gruppe TEXT, artikel INTEGER, warten_ms INTEGER NOT NULL, rechnen_ms INTEGER NOT NULL, zeichnen_ms INTEGER NOT NULL, bilder_ms INTEGER,
        unvollstaendig INTEGER NOT NULL DEFAULT 0, vorher TEXT, warteschlange INTEGER, geaendert_um TEXT NOT NULL, PRIMARY KEY (register_id, kennung))`);
      this.db.exec('CREATE INDEX IF NOT EXISTS kassen_wechsel_geaendert ON kassen_wechsel (geaendert_um)');
      this._wechselTabelle = true;
    } catch (e) { this._wechselTabelle = false; }
    return this._wechselTabelle;
  }

  _wechselMerken(registerId, payload, zeitMs) {
    try {
      const q = gueltigeZahl(payload && payload.queueDepth, 100000);
      if (q !== null) this._schlange.set(registerId, { n: q, ms: zeitMs });
      const s = this._schlange.get(registerId), schlange = s && zeitMs - s.ms <= SCHLANGE_GILT_MS ? s.n : null;
      for (const w of gueltigeWechsel(payload && payload.tempo && payload.tempo.w, zeitMs)) {
        const k = `${registerId}|${w.kennung}`;
        if (!this._wechselNeu.has(k) && this._wechselNeu.size < WECHSEL_WARTEND) this._wechselNeu.set(k, { registerId, ...w, schlange });
      }
    } catch (e) { /* nachrangig */ }
  }

  _wechselSchreiben(jetztIso) {
    if (!this._wechselNeu.size || !this._wechselBereit()) return;
    const neu = [...this._wechselNeu.values()];
    try {
      const sql = this.db.prepare(`INSERT OR IGNORE INTO kassen_wechsel (register_id, kennung, zeit, tag, gruppe, artikel, warten_ms, rechnen_ms, zeichnen_ms, bilder_ms,
        unvollstaendig, vorher, warteschlange, geaendert_um) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      this.db.exec('BEGIN');
      try {
        for (const w of neu) sql.run(w.registerId, w.kennung, new Date(w.zeitMs).toISOString(), tagBerlin(w.zeitMs), w.gruppe, w.artikel, w.warten, w.rechnen, w.zeichnen, w.bilder,
          w.unvollstaendig, w.vorher, w.schlange, jetztIso);
        this.db.exec('COMMIT');
        this._wechselNeu.clear();
      } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    } catch (e) { /* nachrangig: bleibt gemerkt, naechste Minute wieder (Obergrenze WECHSEL_WARTEND) */ }
  }

  // Fuer PC-Manager (GET /kassen-wechsel) und Stand-Bruecke: nur Neues seit `seit`, nie mitten in einem Zeitstempel abgeschnitten (wie lesen()).
  lesenWechsel({ seit = null, limit = 2000 } = {}) {
    const lim = Math.min(5000, Math.max(1, Number(limit) || 2000)), ab = typeof seit === 'string' && seit ? seit : '';
    if (!this._wechselBereit()) return { wechsel: [], bis: ab || null, vollstaendig: true };
    const S = `SELECT register_id AS kasse, kennung, zeit, tag, gruppe, artikel, warten_ms AS wartenMs, rechnen_ms AS rechnenMs, zeichnen_ms AS zeichnenMs,
      bilder_ms AS bilderMs, unvollstaendig, vorher, warteschlange, geaendert_um AS geaendertUm FROM kassen_wechsel`;
    let l = this.db.prepare(`${S} WHERE geaendert_um > ? ORDER BY geaendert_um, register_id, kennung LIMIT ?`).all(ab, lim);
    const voll = l.length >= lim, bis = l.length ? l[l.length - 1].geaendertUm : ab || null;
    if (voll) l = l.filter((z) => z.geaendertUm !== bis).concat(this.db.prepare(`${S} WHERE geaendert_um = ? ORDER BY register_id, kennung`).all(bis));
    return { wechsel: l, bis, vollstaendig: !voll };
  }

  // KC-BON-EINMAL (r141, Paket F7): Kam die Bestaetigung eines Bons nicht bei der Kasse an, reicht sie ihn nach - im
  // Manager liegt er dann mit neuer Ereigniskennung zweimal, und bisher zaehlte er hier zweimal. Jetzt merkt sich die
  // Statistik je Kasse die schon gezaehlten Bon-Kennungen (nur die Kennung, kein Inhalt). Ein Bon ohne Kennung zaehlt
  // wie bisher. Kann die Tabelle nicht angelegt werden, zaehlt alles wie bisher (nachrangig, nie ein Fehler nach aussen).
  _ersteZaehlung(registerId, kennung, empfangenMs) {
    if (!this.db) return true;
    try {
      if (this._bonTabelle === null) {
        this.db.exec(`CREATE TABLE IF NOT EXISTS kassen_statistik_bons (register_id TEXT NOT NULL, kennung TEXT NOT NULL,
          gezaehlt_um TEXT NOT NULL, PRIMARY KEY (register_id, kennung))`);
        this._bonTabelle = true;
      }
      if (!this._bonTabelle) return true;
      if (empfangenMs - this._bonAufgeraeumtMs > 3600 * 1000) {
        this._bonAufgeraeumtMs = empfangenMs;
        // Bons, deren Fenster laengst aufgeraeumt ist, zaehlt buchung() ohnehin nicht mehr - ihre Kennung kann gehen.
        this.db.prepare('DELETE FROM kassen_statistik_bons WHERE gezaehlt_um < ?')
          .run(new Date(empfangenMs - (AUFBEWAHRUNG_FENSTER_TAGE + 1) * 24 * 3600 * 1000).toISOString());
      }
      const r = this.db.prepare('INSERT OR IGNORE INTO kassen_statistik_bons (register_id, kennung, gezaehlt_um) VALUES (?, ?, ?)')
        .run(String(registerId), String(kennung).slice(0, 200), new Date(empfangenMs).toISOString());
      return r.changes === 1;
    } catch (e) { this._bonTabelle = false; return true; }
  }

  // KC-KASSE-HAENGER-MESSUNG: Spalten bei Bedarf anlegen (nullable, ohne Standardwert).
  _tempoBereit() {
    if (this._tempoSpalten !== null || !this.db) return !!this._tempoSpalten;
    try {
      const da = new Set(this.db.prepare("SELECT name FROM pragma_table_info('kassen_statistik_fenster')").all().map((r) => r.name));
      for (const sp of TEMPO_SPALTEN) if (!da.has(sp)) this.db.exec(`ALTER TABLE kassen_statistik_fenster ADD COLUMN ${sp} INTEGER`);
      this._tempoSpalten = true;
    } catch (e) { this._tempoSpalten = false; }
    return this._tempoSpalten;
  }

  // KICC-F-118: Spalte buchungen bei Bedarf anlegen (nullable, ohne Standardwert: alte Zeilen bleiben "unbekannt").
  _buchungenBereit() {
    if (this._buchungsSpalte !== null || !this.db) return !!this._buchungsSpalte;
    try {
      const da = this.db.prepare("SELECT 1 FROM pragma_table_info('kassen_statistik_fenster') WHERE name = 'buchungen'").get();
      if (!da) this.db.exec('ALTER TABLE kassen_statistik_fenster ADD COLUMN buchungen INTEGER');
      this._buchungsSpalte = true;
    } catch (e) { this._buchungsSpalte = false; }
    return this._buchungsSpalte;
  }

  // Bisherige Buchungszahl eines Fensters aus der Tabelle (nach einem Neustart mitten im Fenster).
  // undefined = keine Zeile (neues Fenster -> 0), null = Zeile aus der Zeit vor dem Update (unbekannt).
  _buchungenAusTabelle(registerId, startMs) {
    if (!this._buchungenBereit()) return undefined;
    try {
      const z = this.db.prepare('SELECT buchungen FROM kassen_statistik_fenster WHERE register_id = ? AND fenster_start = ?')
        .get(registerId, new Date(startMs).toISOString());
      return z ? z.buchungen : undefined;
    } catch (e) { return undefined; }
  }

  _sammler(registerId, startMs) {
    const k = `${registerId}|${startMs}`;
    let f = this.fenster.get(k);
    if (!f) {
      const bisher = this._buchungenAusTabelle(registerId, startMs);
      f = { registerId, startMs, lebenszeichen: 0, antworten: [], antwortMax: null, sek: { verbunden: 0, standby: 0, weg: 0 }, abbrueche: 0, standbyWechsel: 0, akkuMin: null,
        buchungen: bisher === undefined ? 0 : bisher, tempo: null, geaendert: true };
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
      this._wechselMerken(registerId, payload, zeitMs);
      const ms = gueltigeAntwortMs(payload && payload.antwortMs);
      if (ms !== null) { f.antworten.push(ms); f.antwortMax = f.antwortMax === null ? ms : Math.max(f.antwortMax, ms); }
      const tp = gueltigesTempo(payload && payload.tempo);
      if (tp) {
        const t = f.tempo || (f.tempo = { h: 0, hMax: null, b: 0, bMax: null, g: null, gMax: null });
        t.h += tp.h; t.b += tp.b;
        if (tp.hMax !== null) t.hMax = t.hMax === null ? tp.hMax : Math.max(t.hMax, tp.hMax);
        if (tp.bMax !== null) t.bMax = t.bMax === null ? tp.bMax : Math.max(t.bMax, tp.bMax);
        if (tp.g !== null) t.g = (t.g === null ? 0 : t.g) + tp.g;
        if (tp.gMax !== null) t.gMax = t.gMax === null ? tp.gMax : Math.max(t.gMax, tp.gMax);
      }
    }
    const akku = gueltigerAkku(payload && payload.akku);
    if (akku !== null) f.akkuMin = f.akkuMin === null ? akku : Math.min(f.akkuMin, akku);
    if (neu !== k.zustand) { k.zustand = neu; k.seitMs = zeitMs; }
  }

  // KICC-F-118: ein neu angekommener Bon. Genau einmal je Bon: der Sync-Kanal weist nur gleiche Ereigniskennungen ab,
  // ein nachgereichter Bon (neue Ereigniskennung) wird seit r141 hier an seiner Bon-Kennung erkannt (KC-BON-EINMAL).
  // Liegt sein Fenster noch im Speicher (laufend oder gerade abgeschlossen), zaehlt der Sammler mit. Ein spaet
  // nachgereichter Bon fuer ein schon geschriebenes Fenster wird direkt in der Tabelle hochgezaehlt (geaendert_um neu,
  // damit die Stand-Bruecke die Zeile erneut hochlaedt). Gibt es fuer das Fenster noch keine Zeile (Kasse hatte keine
  // Lebenszeichen), entsteht eine mit 0 Sekunden - also "keine Daten" fuer die Verbindung, aber die Buchung zaehlt.
  buchung(registerId, payload, empfangenMs = this.jetzt()) {
    if (!registerId || !istBuchung(payload) || !this._buchungenBereit()) return false;
    const start = fensterStart(bonZeitMs(payload.time, empfangenMs));
    if (start < empfangenMs - AUFBEWAHRUNG_FENSTER_TAGE * 24 * 3600 * 1000) return false; // laengst aufgeraeumt
    const kennung = payload.transactionId || payload.id;
    if (kennung && !this._ersteZaehlung(registerId, kennung, empfangenMs)) return false; // KC-BON-EINMAL: schon gezaehlt
    const k = `${registerId}|${start}`;
    if (this.fenster.has(k) || start >= fensterStart(empfangenMs)) {
      const f = this._sammler(registerId, start);
      if (f.buchungen !== null) f.buchungen++;
      f.geaendert = true;
      return true;
    }
    const jetztIso = new Date(empfangenMs).toISOString(), startIso = new Date(start).toISOString(), tag = tagBerlin(start);
    try {
      const r = this.db.prepare('UPDATE kassen_statistik_fenster SET buchungen = buchungen + 1, geaendert_um = ? WHERE register_id = ? AND fenster_start = ? AND buchungen IS NOT NULL')
        .run(jetztIso, registerId, startIso);
      if (!r.changes) {
        this.db.prepare(`INSERT INTO kassen_statistik_fenster (register_id, fenster_start, tag, buchungen, abgeschlossen, geaendert_um) VALUES (?, ?, ?, 1, 1, ?)
          ON CONFLICT(register_id, fenster_start) DO NOTHING`).run(registerId, startIso, tag, jetztIso);
      }
      this._tagZusammenfassen(registerId, tag, jetztIso);
      return true;
    } catch (e) { return false; /* nachrangig */ }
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
    const mitB = this._buchungenBereit();
    // KC-KASSE-HAENGER-MESSUNG: nur Fenster MIT Messwerten schreiben die Tempo-Spalten (sonst bleiben sie, wie sie sind).
    const mitT = this._tempoBereit();
    const sqlFuer = (tempo) => `
      INSERT INTO kassen_statistik_fenster (register_id, fenster_start, tag, lebenszeichen, antwort_ms_typisch, antwort_ms_max, antwort_anzahl,
        sek_verbunden, sek_standby, sek_weg, abbrueche, standby_wechsel, akku_min, abgeschlossen, geaendert_um${mitB ? ', buchungen' : ''}${tempo ? ', ' + TEMPO_SPALTEN.join(', ') : ''})
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${mitB ? ', ?' : ''}${tempo ? ', ' + TEMPO_SPALTEN.map(() => '?').join(', ') : ''})
      ON CONFLICT(register_id, fenster_start) DO UPDATE SET lebenszeichen=excluded.lebenszeichen, antwort_ms_typisch=excluded.antwort_ms_typisch,${mitB ? ' buchungen=excluded.buchungen,' : ''}${tempo ? ' ' + TEMPO_SPALTEN.map((sp) => `${sp}=excluded.${sp}`).join(', ') + ',' : ''}
        antwort_ms_max=excluded.antwort_ms_max, antwort_anzahl=excluded.antwort_anzahl, sek_verbunden=excluded.sek_verbunden,
        sek_standby=excluded.sek_standby, sek_weg=excluded.sek_weg, abbrueche=excluded.abbrueche, standby_wechsel=excluded.standby_wechsel,
        akku_min=excluded.akku_min, abgeschlossen=excluded.abgeschlossen, geaendert_um=excluded.geaendert_um
    `;
    const upsert = this.db.prepare(sqlFuer(false));
    let upsertT = null;
    for (const [schluessel, f] of this.fenster) {
      const abgeschlossen = f.startMs < offen;
      // Ein Fenster wird auch dann noch einmal geschrieben, wenn es sich nur abgeschlossen hat (abgeschlossen = 1).
      if (f.geaendert || (abgeschlossen && !f.alsAbgeschlossen)) {
        const tag = tagBerlin(f.startMs);
        try {
          const werte = [f.registerId, new Date(f.startMs).toISOString(), tag, f.lebenszeichen, median(f.antworten), f.antwortMax, f.antworten.length,
            Math.round(f.sek.verbunden), Math.round(f.sek.standby), Math.round(f.sek.weg), f.abbrueche, f.standbyWechsel, f.akkuMin,
            abgeschlossen ? 1 : 0, jetztIso, ...(mitB ? [f.buchungen] : [])];
          if (mitT && f.tempo) {
            if (!upsertT) upsertT = this.db.prepare(sqlFuer(true));
            upsertT.run(...werte, f.tempo.h, f.tempo.hMax, f.tempo.b, f.tempo.bMax, f.tempo.g, f.tempo.gMax);
          } else upsert.run(...werte);
          f.geaendert = false; f.alsAbgeschlossen = abgeschlossen; n++;
          tage.add(`${f.registerId}|${tag}`);
        } catch (e) { /* Statistik ist nachrangig - Kassenbetrieb und Live-Anzeige nie beeinträchtigen */ }
      }
      if (abgeschlossen && f.alsAbgeschlossen && !f.geaendert) this.fenster.delete(schluessel);
    }
    for (const t of tage) { const [id, tag] = t.split('|'); this._tagZusammenfassen(id, tag, jetztIso); }
    this._wechselSchreiben(jetztIso);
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
        abbrueche, standby_wechsel AS standbyWechsel, akku_min AS akkuMin, abgeschlossen, geaendert_um AS geaendertUm${this._buchungenBereit() ? ', buchungen' : ''}${this._tempoBereit() ? ', haenger_anzahl AS haengerAnzahl, haenger_ms_max AS haengerMaxMs, speichern_anzahl AS speichernAnzahl, speichern_ms_max AS speichernMaxMs, wechsel_anzahl AS wechselAnzahl, wechsel_ms_max AS wechselMaxMs' : ''} FROM kassen_statistik_fenster`;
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
    if (this._wechselBereit()) this.db.prepare('DELETE FROM kassen_wechsel WHERE zeit < ?').run(grenze);
    return this.db.prepare('DELETE FROM kassen_statistik_fenster WHERE fenster_start < ?').run(grenze).changes;
  }
}

module.exports = { KassenStatistik, gueltigesTempo, gueltigeWechsel, FENSTER_MS, WEG_HOECHSTENS_MS, STANDBY_HOECHSTENS_MS, AUFBEWAHRUNG_FENSTER_TAGE, median, istBuchung, bonZeitMs };
