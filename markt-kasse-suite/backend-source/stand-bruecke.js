// KC MarktKasse – Stand-Brücke (KS-04 „Tablet -> Mini-PC -> Supabase -> PC-Manager zuhause“)
//
// Läuft im Manager-Dienst auf dem Mini-PC am Stand. Ohne geöffneten Browser.
//   Stand -> Zuhause: jedes Live-Ereignis (live_event_log: Verkauf, Storno, Ausverkauft, Abschluss,
//                     Stempeln, Kassenstart …) fortlaufend + alle 30 s ein „Spiegel“ der Übersichten,
//                     die der PC-Manager vom Manager-Dienst liest.
//   Zuhause -> Stand: „Aufträge“ aus Supabase abholen, hier genau so ausführen, als kämen sie vom
//                     PC-Manager vor Ort (gleicher Pfad auf 127.0.0.1:47392), Ergebnis zurückmelden.
// Grundsätze: Kassieren hängt nie hiervon ab. Nichts geht verloren (Merkstelle: bis wohin gesendet,
// welche Aufträge erledigt). Nicht erreichbar -> nachreichen, mit klarer Meldung.
// Zugang: Stand-ID + Stand-Geheimnis (Datei stand-zugang.json im Datenordner, nie im Repository).
// KC-KASSE-SPARSAM (18.11.2026, Freigabe Hansi): Takt passt sich an - alle 5 s, solange in der letzten
// Minute Ereignisse oder Aufträge kamen, sonst alle 30 s (Lebenszeichen bleibt < 60 s, Anzeige zu Hause
// bleibt grün). Große, sich ständig ändernde Übersichten nur alle 5 Minuten spiegeln.
// KC-STAND-LEITUNG (19.11.2026, Freigabe Hansi „so viel wie möglich über die direkte Leitung“): die Brücke hält über
// shared/kc-direkte-leitung.js eine Leitung zum eigenen Stand-Kanal (Name kommt aus kc_stand_melden). Signal „auftrag“
// → sofort melden und den Auftrag abholen. Steht die Leitung, ohne Neues nur alle 60 s melden; fällt sie aus, wieder
// alle 30 s (Neuverbinden mit wachsender Pause übernimmt der Baustein). Ohne Leitung: Verhalten wie vorher.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const { meldung, druckeKasten, SCHRITT_BETREUER } = require('./fehlerhilfe');
const updateInfo = require('./update-info');

// [Schlüssel, Pfad am Manager-Dienst, Mindestabstand in ms (ohne Angabe: bei jedem Spiegel-Takt)]
const FUENF_MINUTEN = 5 * 60 * 1000;
const SPIEGEL = [
  ['/kassen-verbindungen', '/kassen-verbindungen'],
  ['/sold-out-status-alle', '/sold-out-status-alle'],
  ['/abschluesse/liste', '/abschluesse/liste'],
  ['/gutscheine/liste', '/gutscheine/liste'],
  ['/zeiterfassung/liste', '/zeiterfassung/liste'],
  ['/cash-transfer-confirmations', '/cash-transfer-confirmations'],
  ['/bargeld/uebergaben', '/bargeld/uebergaben'],
  ['/bargeld/protokolle', '/bargeld/protokolle'],
  ['/bargeld/tagesstand', '/bargeld/tagesstand'], // KC-PCM-BARGELD-TAGESSTAND: Trinkgeld + Entnahmen je Kasse (nur Summen)
  // Antwortzeiten: ändern sich mit jedem Herzschlag - nur die letzten 100, nur alle 5 Minuten
  ['/verbindungsqualitaet', '/verbindungsqualitaet?limit=100', FUENF_MINUTEN],
  ['/kassen/startprotokoll', '/kassen/startprotokoll'],
  // KC-PCM-LIVE-LEDS Stufe 4: Fernseher-Zustand und gesperrte Kassen für die Geräte-Leiste zu Hause (nur Technik)
  ['/stand-geraete', '/stand-geraete'],
  // Verlauf: der PC-Manager zu Hause liest ihn seit 18.11.2026 aus den Ereignissen (kc_stand_ereignisse).
  // Nur noch alle 5 Minuten als Rückfall für ältere PC-Manager-Stände.
  ['/live-event-log', '/live-event-log?limit=200', FUENF_MINUTEN],
  // KC-KASSENPROTOKOLL: kleine Kopie für zu Hause (letzte 7 Tage, höchstens 1500 Einträge), höchstens alle 15 Minuten und
  // nur, wenn sich etwas geändert hat. In der Cloud liegt immer nur diese eine Kopie - sie wächst nicht an.
  ['/kassenprotokoll/liste', '/kassenprotokoll/spiegel', 3 * FUENF_MINUTEN],
];
const AUFTRAG_PFADE = new Set(['/master-data/push', '/dienstplan/push', '/sold-out-status/setzen', '/remote-command/queue',
  '/kassen/kopplung-widerrufen', '/api/v1/cash-transfer/queue', '/api/v1/finance-transfer/queue', '/bargeld/uebergabe', '/bargeld/protokoll',
  '/fernseher/tv-paket', '/fernseher/tv-programm', '/update/freigeben',
  // KC-PCM-LED-DETAILS Stufe 3: harmlose Neustart-Knöpfe von zu Hause (Senden anstoßen, Router abfragen, Präsentation neu starten).
  // Der Manager-Dienst nimmt dort NUR diese drei an (nurHarmlos) – Kassen-Neustarts gehen nur am Stand.
  '/geraete/neustart-harmlos']);
const MAX_SPIEGEL_BYTES = 2 * 1024 * 1024;

function schreibeAtomar(datei, inhalt) {
  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const tmp = `${datei}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, inhalt, { mode: 0o600 });
  fs.renameSync(tmp, datei);
}
function lies(datei, ersatz) { try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch (e) { return ersatz; } }

// Baustein der direkten Leitung (derselbe wie im PC-Manager). Fehlt er (oder kein WebSocket), arbeitet die Brücke im Takt.
function leitungsBaustein() {
  try {
    if (!globalThis.KCDirekteLeitung) require(path.join(__dirname, '..', '..', 'shared', 'kc-direkte-leitung.js'));
    return globalThis.KCDirekteLeitung || null;
  } catch (e) { return null; }
}
function webSocketKlasse() {
  if (typeof globalThis.WebSocket === 'function') return globalThis.WebSocket;
  try { return require('ws'); } catch (e) { return null; }
}

// Anfrage an den eigenen Manager-Dienst (Loopback) - derselbe Weg wie der PC-Manager vor Ort.
// KC-STAND-BRUECKE-WAECHTER (12.12.2026): Antwortet garantiert nach spätestens fristMs. Vorher hing das Promise für
// immer, wenn die Antwort nach den Kopfzeilen stockte (req.destroy feuert dann kein 'error' mehr, 'end' bleibt aus).
// Am 12.12. ging dadurch 4 Std. nichts nach Hause, ohne jede Meldung.
const LOKAL_FRIST_MS = 25000;
function lokal(port, methode, pfad, koerper, fristMs = LOKAL_FRIST_MS) {
  return new Promise((resolve) => {
    let fertig = false;
    const ende = (x) => { if (fertig) return; fertig = true; clearTimeout(uhr); resolve(x); };
    const abbruch = (grund) => ende({ status: 0, json: null, fehler: grund });
    const daten = koerper === undefined ? null : Buffer.from(JSON.stringify(koerper));
    const req = http.request({ host: '127.0.0.1', port, path: pfad, method: methode, timeout: Math.min(20000, fristMs),
      headers: { 'Content-Type': 'application/json', ...(daten ? { 'Content-Length': daten.length } : {}) } }, (res) => {
      const teile = []; res.on('data', (c) => teile.push(c));
      res.on('end', () => { const text = Buffer.concat(teile).toString('utf8'); let json = null; try { json = JSON.parse(text); } catch (e) { /* kein JSON */ } ende({ status: res.statusCode, json, text }); });
      res.on('error', (e) => abbruch(e.message || 'antwort_abgebrochen'));
      res.on('aborted', () => abbruch('antwort_abgebrochen'));
      res.on('close', () => abbruch('antwort_abgebrochen')); // nach 'end' wirkungslos
    });
    const uhr = setTimeout(() => { abbruch('zeitueberschreitung'); try { req.destroy(new Error('zeitueberschreitung')); } catch (e) { /* egal */ } }, fristMs);
    if (uhr.unref) uhr.unref();
    req.on('timeout', () => req.destroy(new Error('zeitueberschreitung')));
    req.on('error', (e) => abbruch(e.message));
    if (daten) req.write(daten);
    req.end();
  });
}

// Höchstdauer einer ganzen Runde (Ereignisse + Spiegel + Aufträge + Statistik). Normal: wenige Sekunden.
const RUNDEN_FRIST_MS = 120000;
// Hat so lange kein Sendeversuch begonnen, gilt die Verbindung nach Hause als „hängt“ (Anzeige im PC-Manager).
const HAENGT_NACH_MS = 3 * 60000;
function mitFrist(versprechen, ms) {
  let uhr;
  const frist = new Promise((_, nein) => { uhr = setTimeout(() => nein(Object.assign(new Error('runde_haengt'), { code: 'runde_haengt' })), ms); if (uhr.unref) uhr.unref(); });
  return Promise.race([versprechen, frist]).finally(() => clearTimeout(uhr));
}

class StandBruecke {
  constructor({ manager, datenOrdner, log = console.log, fehlerLog = console.error, livePort = 47392, takt = 5000, ruheTakt = 30000, leitungsRuheTakt = 60000,
    spiegelTakt = 30000, version = null, mitLeitung = true, rundenFrist = RUNDEN_FRIST_MS, waechterTakt = 60000 } = {}) {
    this.manager = manager;
    this.datenOrdner = datenOrdner;
    this.log = log;
    this.fehlerLog = fehlerLog;
    this.livePort = livePort;
    this.takt = takt;
    this.ruheTakt = Math.max(takt, ruheTakt);
    this.leitungsRuheTakt = Math.max(this.ruheTakt, leitungsRuheTakt);
    this.mitLeitung = mitLeitung;
    this._leitung = null; this._kanal = null; this._wecker = null; this._weckFlag = false;
    this.spiegelTakt = spiegelTakt;
    this.version = version;
    this.zugangDatei = path.join(datenOrdner, 'stand-zugang.json');
    this.merkDatei = path.join(datenOrdner, 'stand-bruecke-merk.json');
    this.zustand = { eingerichtet: false, verbunden: null, letzterErfolg: null, letzterVersuch: null, rueckstand: 0, meldung: null, auftraegeErledigt: 0 };
    this._spiegelHash = new Map();
    this._letzterSpiegel = 0;
    this._spiegelZuletzt = new Map(); // Schlüssel -> Zeit des letzten erfolgreich gesendeten Spiegels
    this._zuletztAktiv = 0;           // letzte Runde mit neuen Ereignissen oder Aufträgen
    this._stopp = false;
    this._laeuft = false;
    this.rundenFrist = rundenFrist;   // KC-STAND-BRUECKE-WAECHTER
    this.waechterTakt = waechterTakt;
    this._rundeNr = 0;                // veraltete (abgelaufene) Runden dürfen nichts mehr festschreiben
    this._gestartetUm = null;
    this._waechter = null;
  }

  get zugang() { const z = lies(this.zugangDatei, null); return z && z.url && z.standId && z.geheimnis && z.publishableKey ? z : null; }

  status() {
    const z = this.zugang;
    return { ...this.zustand, eingerichtet: !!z, standName: z ? z.name : null, standId: z ? z.standId : null, supabase: z ? z.url : null,
      leitung: this._leitung ? this._leitung.steht() : false, leitungSignale: this._leitung ? this._leitung.zustand().signale : 0,
      haengt: !!z && this.haengt() };
  }

  // KC-STAND-BRUECKE-WAECHTER: seit HAENGT_NACH_MS kein Sendeversuch begonnen (oder Schleife nicht aktiv) -> hängt.
  // Unbekannt ist nie OK (Regel 11): Der PC-Manager zeigt das rot, auch wenn der letzte Versuch „verbunden“ war.
  haengt(jetzt = Date.now()) {
    if (this._stopp || !this._gestartetUm) return false;
    if (!this._laeuft) return true;
    const bezug = this.zustand.letzterVersuch ? Date.parse(this.zustand.letzterVersuch) : this._gestartetUm;
    return jetzt - bezug > HAENGT_NACH_MS;
  }

  // Vom PC-Manager am Stand (nach „Diesen PC als Stand anmelden“) über die IPC-Strecke des Webservers.
  einrichten({ url, publishableKey, standId, geheimnis, name } = {}) {
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(String(url || '')) && !/^http:\/\/127\.0\.0\.1:\d+$/.test(String(url || ''))) throw new Error('supabase_adresse_ungueltig');
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(String(publishableKey || '')) && !/^[A-Za-z0-9._-]{20,}$/.test(String(publishableKey || ''))) throw new Error('schluessel_ungueltig');
    if (!/^[0-9a-f-]{36}$/.test(String(standId || '')) || !/^[0-9a-f]{64}$/.test(String(geheimnis || ''))) throw new Error('stand_zugang_ungueltig');
    schreibeAtomar(this.zugangDatei, JSON.stringify({ url, publishableKey, standId, geheimnis, name: String(name || 'Stand').slice(0, 80), eingerichtetAm: new Date().toISOString() }, null, 2));
    // Neuer Stand: alles noch einmal vollständig senden (die Cloud kennt ihn noch nicht).
    schreibeAtomar(this.merkDatei, JSON.stringify({ standId, gesendetBis: 0, erledigt: {} }));
    this._spiegelHash.clear(); this._spiegelZuletzt.clear(); this._letzterSpiegel = 0; this._zuletztAktiv = Date.now();
    this._leitungBeenden();
    this.log(`[Stand-Brücke] Eingerichtet: Stand „${name}“. Buchungen gehen ab jetzt auch nach Hause (Supabase).`);
    this.start();
    return this.status();
  }

  abmelden() {
    try { fs.rmSync(this.zugangDatei, { force: true }); } catch (e) { /* schon weg */ }
    this._leitungBeenden(); this._wecken();
    this.zustand = { ...this.zustand, verbunden: null, meldung: null };
    this.log('[Stand-Brücke] Abgemeldet – es wird nichts mehr nach Hause gesendet.');
    return this.status();
  }

  start() {
    this._stopp = false;
    this._waechterStarten();
    if (this._laeuft) return;
    if (!this.zugang) { this.zustand.eingerichtet = false; return; }
    this._laeuft = true;
    this._gestartetUm = Date.now();
    // KC-PCM-LED-DETAILS Stufe 2: jede Sendeschleife hat eine Nummer. Nach „neu anstoßen“ endet eine alte (hängende) Schleife
    // von selbst, sobald sie weiterläuft – es läuft nie zweimal parallel.
    const gen = this._schleifenNr = (this._schleifenNr || 0) + 1;
    this._schleife(gen).catch((e) => { try { this.fehlerLog(`[Stand-Brücke] Sendeschleife beendet: ${e && e.message}`); } catch (x) { /* */ } })
      .finally(() => { if (gen === this._schleifenNr) this._laeuft = false; });
  }

  // KC-PCM-LED-DETAILS Stufe 2: „Senden nach Hause neu anstoßen“ (Knopf im Infofenster des Mini-PCs). Nur die Stand-Brücke,
  // nie das ganze schwarze Fenster. Läuft die Schleife normal, wird sie nur geweckt (sofort senden). Hängt sie, wird sie
  // neu gestartet: die alte Runde darf nichts mehr festschreiben (_rundeNr), die alte Schleife endet (_schleifenNr).
  // Nichts geht verloren – die Merkstelle bleibt, alles Wartende wird nachgereicht.
  neuAnstossen() {
    if (!this.zugang) throw new Error('stand_nicht_eingerichtet');
    const hing = this.haengt();
    if (this._laeuft && !hing) {
      this._zuletztAktiv = Date.now();
      this._wecken();
      this.log('[Stand-Brücke] Senden nach Hause angestoßen (PC-Manager) – es wird sofort gesendet.');
      return { ...this.status(), neuGestartet: false };
    }
    this._rundeNr++;
    this._schleifenNr = (this._schleifenNr || 0) + 1;
    this._laeuft = false;
    this._wecken();
    this._leitungBeenden();
    this.zustand.letzterNeustart = new Date().toISOString();
    this.log('[Stand-Brücke] Senden nach Hause hing – Sendeschleife wird neu gestartet (PC-Manager). Alles Wartende wird nachgereicht.');
    this.start();
    return { ...this.status(), neuGestartet: true };
  }

  stop() { this._stopp = true; this._leitungBeenden(); this._wecken(); if (this._waechter) { clearInterval(this._waechter); this._waechter = null; } }

  // KC-STAND-BRUECKE-WAECHTER: Ist die Sendeschleife (warum auch immer) nicht mehr aktiv, wird sie neu gestartet.
  _waechterStarten() {
    if (this._waechter || !this.waechterTakt) return;
    this._waechter = setInterval(() => {
      if (this._stopp || this._laeuft || !this.zugang) return;
      this.log('[Stand-Brücke] Wächter: Senden nach Hause war angehalten – wird neu gestartet.');
      this.start();
    }, this.waechterTakt);
    if (this._waechter.unref) this._waechter.unref();
  }

  // ---------- direkte Leitung zum Stand-Kanal ----------
  _leitungPruefen(z, kanal) {
    if (!this.mitLeitung || !kanal || typeof kanal !== 'string') return;
    if (this._leitung && this._kanal === kanal) return;
    this._leitungBeenden();
    const baustein = leitungsBaustein(), WS = webSocketKlasse();
    if (!baustein || !WS) return;
    this._kanal = kanal;
    let stand = null;
    this._leitung = baustein.starte({
      name: 'stand-bruecke', WebSocket: WS, startNachMs: 0,
      url: `${String(z.url).replace(/^http/i, 'ws')}/realtime/v1/websocket`, schluessel: z.publishableKey,
      kanalHolen: async () => this._kanal,
      beiSignal: (art) => { if (art === 'auftrag') { this._zuletztAktiv = Date.now(); this._wecken(); } },
      nachholen: () => this._wecken(), // nach (Wieder-)Verbinden einmal melden: Aufträge aus der Zwischenzeit holen
      beiStatus: (zst) => {
        if (zst.steht === stand) return;
        stand = zst.steht;
        this.log(zst.steht ? '[Stand-Brücke] Direkte Leitung steht – Aufträge von zu Hause kommen sofort an.'
          : '[Stand-Brücke] Direkte Leitung unterbrochen – es wird wieder alle 30 s nachgefragt (Neuverbinden läuft).');
      },
    });
  }
  _leitungBeenden() {
    if (this._leitung) { try { this._leitung.trennen(); } catch (e) { /* egal */ } }
    this._leitung = null; this._kanal = null;
  }
  leitungSteht() { return !!(this._leitung && this._leitung.steht()); }

  // Warten, das ein Signal („auftrag“) vorzeitig beenden kann
  _warten(ms) {
    if (this._weckFlag) { this._weckFlag = false; return Promise.resolve(); }
    return new Promise((r) => {
      const t = setTimeout(() => { this._wecker = null; r(); }, ms); if (t.unref) t.unref();
      this._wecker = () => { clearTimeout(t); this._wecker = null; r(); };
    });
  }
  _wecken() { if (this._wecker) this._wecker(); else this._weckFlag = true; }

  async _schleife(gen) {
    let pause = this.takt;
    while (!this._stopp && this.zugang && (gen === undefined || gen === this._schleifenNr)) {
      let ergebnis;
      const nr = ++this._rundeNr;
      try { ergebnis = await mitFrist(this._runde(nr), this.rundenFrist); }
      catch (e) {
        // Abgelaufene Runde: Nummer weiterzählen, damit sie, falls sie später doch noch fertig wird, nichts festschreibt.
        if (e && e.code === 'runde_haengt') { this._rundeNr++; this.zustand.letzterHaenger = new Date().toISOString(); }
        ergebnis = { ok: false, fehler: e };
      }
      if (gen !== undefined && gen !== this._schleifenNr) return; // inzwischen neu angestoßen: diese alte Schleife meldet nichts mehr
      if (ergebnis.ok) {
        if (this.zustand.verbunden !== true) {
          this.log(`[Stand-Brücke] Verbindung nach Hause: OK (Stand „${this.zugang ? this.zugang.name : ''}“)${this.zustand.verbunden === false ? ' – alles Nachgereichte ist angekommen.' : ''}`);
        }
        this.zustand.verbunden = true; this.zustand.meldung = null;
        pause = ergebnis.mehr ? 300 : this._naechsterTakt();
      } else {
        const m = this._erklaere(ergebnis.fehler);
        if (this.zustand.verbunden !== false || (this.zustand.meldung && this.zustand.meldung.schluessel !== m.schluessel)) druckeKasten(this.fehlerLog, [m]);
        this.zustand.verbunden = false; this.zustand.meldung = m;
        pause = Math.min(60000, pause < this.takt ? this.takt : pause * 2);
      }
      await this._warten(pause);
    }
  }

  // 5 s, solange in der letzten Minute etwas los war (Verkäufe, Aufträge von zu Hause), sonst 30 s –
  // steht die direkte Leitung (Aufträge wecken sofort), sonst 60 s.
  _naechsterTakt() {
    if (Date.now() - this._zuletztAktiv < 60000) return this.takt;
    return this.leitungSteht() ? this.leitungsRuheTakt : this.ruheTakt;
  }

  _erklaere(e) {
    const status = e && e.status;
    if (e && e.code === 'runde_haengt') {
      return meldung('stand-haengt', 'Verbindung nach Hause: Senden hing – wird automatisch neu angestoßen',
        `Ein Sendevorgang nach Hause hat länger als ${Math.round(this.rundenFrist / 1000)} s gedauert und wurde abgebrochen. Am Stand wird ganz normal weiter kassiert; nichts geht verloren.`,
        ['Nichts tun – es wird gleich erneut gesendet, alles Wartende wird nachgereicht.', 'Kommt diese Meldung immer wieder: schwarzes Fenster schließen und „KC Kasse starten“ neu öffnen.', SCHRITT_BETREUER], 'runde_haengt');
    }
    if (status === 401) {
      return meldung('stand-zugang', 'Verbindung nach Hause: Stand-Zugang wird abgelehnt',
        'Der Stand wurde im PC-Manager abgemeldet oder der Zugang ist ungültig. Am Stand wird normal weiter kassiert; nach Hause geht nichts.',
        ['Am Mini-PC den PC-Manager öffnen → Verbindung prüfen → „Diesen PC als Stand anmelden“.', SCHRITT_BETREUER], `HTTP 401 ${e.message || ''}`.trim());
    }
    if (status === 404) {
      return meldung('stand-supabase-fehlt', 'Verbindung nach Hause: Supabase kennt die Stand-Brücke nicht',
        'Die Datenbank-Erweiterung „Stand-Brücke“ ist in Supabase noch nicht eingespielt.',
        ['Betreuer: supabase/migrations/20261113_kc_stand_bruecke.sql in Supabase einspielen.', 'Am Stand wird solange normal kassiert; die Buchungen werden später nachgereicht.'], `HTTP 404 ${e.message || ''}`.trim());
    }
    if (!status) {
      return meldung('stand-offline', 'Verbindung nach Hause gestört – Buchungen werden nachgereicht',
        `Supabase ist gerade nicht erreichbar (kein Internet am Stand oder Störung). ${this.zustand.rueckstand ? `${this.zustand.rueckstand} Ereignis(se) warten auf dem Mini-PC.` : ''} Am Stand wird ganz normal weiter kassiert.`,
        ['Nichts tun – sobald das Internet wieder da ist, wird alles automatisch nachgereicht.', 'Dauert es lange: prüfen, ob der 5G-Router Internet hat (Anzeige am Router).'], String((e && (e.cause && e.cause.code || e.message)) || e));
    }
    return meldung('stand-fehler', 'Verbindung nach Hause: Fehler bei Supabase',
      'Supabase hat die Meldung abgelehnt. Am Stand wird normal weiter kassiert; es wird automatisch erneut versucht.',
      ['Nichts tun – es wird jede Minute erneut versucht.', SCHRITT_BETREUER], `HTTP ${status} ${e.message || ''}`.trim());
  }

  async _rpc(z, name, args) {
    const koerper = JSON.stringify(args);
    const antwort = await fetch(`${z.url}/rest/v1/rpc/${name}`, {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', apikey: z.publishableKey, Authorization: `Bearer ${z.publishableKey}` },
      body: koerper,
    });
    const text = await antwort.text().catch(() => '');
    // KC-PCM-LIVE-LEDS Stufe 3: nur die Größe (gesendet + empfangen) für die Mini-PC-LED im PC-Manager
    if (typeof this.verkehrMelden === 'function') { try { this.verkehrMelden(Buffer.byteLength(koerper) + Buffer.byteLength(text)); } catch (e) { /* nachrangig */ } }
    let daten = null; try { daten = text ? JSON.parse(text) : null; } catch (e) { daten = null; }
    if (!antwort.ok) throw Object.assign(new Error((daten && daten.message) || `HTTP ${antwort.status}`), { status: antwort.status });
    return daten;
  }

  // KC-DB-AUFRAEUMEN (A4): bis zu welcher live_event_log-id schon alles nach Hause geschickt ist. Das tägliche Aufräumen löscht
  // nur bis hierhin. null = kein Stand-Zugang eingerichtet (es wird nichts nach Hause geschickt); bei einem Lesefehler 0
  // (dann wird aus live_event_log nichts gelöscht).
  gesendetBis() {
    try { const z = this.zugang; if (!z) return null; return Math.max(0, Number(this._merk(z).gesendetBis) || 0); }
    catch (e) { return 0; }
  }

  _merk(z) {
    const m = lies(this.merkDatei, null);
    if (m && m.standId === z.standId) return m;
    return { standId: z.standId, gesendetBis: 0, erledigt: {} };
  }

  async _spiegelSammeln() {
    const spiegel = {};
    const jetzt = Date.now();
    for (const [schluessel, pfad, abstand] of SPIEGEL) {
      if (abstand && jetzt - (this._spiegelZuletzt.get(schluessel) || 0) < abstand) continue;
      spiegel.__geprueft = spiegel.__geprueft || [];
      spiegel.__geprueft.push(schluessel);
      const a = await lokal(this.livePort, 'GET', pfad);
      if (a.status !== 200 || !a.json) continue;
      this._nimmInSpiegel(spiegel, schluessel, a.json);
    }
    // Geld-Bestätigungen mit Empfangszeit, damit zu Hause „?seit=…“ genauso filtern kann wie am Stand.
    try {
      const zeilen = this.manager.db.prepare("SELECT payload, received_at FROM received_events WHERE type = 'cash_transfer_confirmed' ORDER BY received_at ASC").all();
      const eintraege = [];
      for (const z of zeilen) { try { eintraege.push({ receivedAt: z.received_at, daten: JSON.parse(z.payload) }); } catch (e) { /* defekt */ } }
      this._nimmInSpiegel(spiegel, '/gelduebergaben-bestaetigungen-abholen', { eintraege });
    } catch (e) { /* Tabelle fehlt - nichts zu spiegeln */ }
    return spiegel;
  }

  _nimmInSpiegel(spiegel, schluessel, inhalt) {
    const text = JSON.stringify(inhalt);
    if (Buffer.byteLength(text) > MAX_SPIEGEL_BYTES) return;
    const hash = crypto.createHash('sha256').update(text).digest('hex');
    if (this._spiegelHash.get(schluessel) === hash) return; // unverändert - nicht erneut senden
    spiegel[schluessel] = inhalt;
    spiegel.__hashes = spiegel.__hashes || {};
    spiegel.__hashes[schluessel] = hash;
  }

  _info() {
    const aktivitaet = {};
    try { for (const [kasse, ms] of (this.manager._kassenLetzteAktivitaet || new Map())) aktivitaet[kasse] = new Date(ms).toISOString(); } catch (e) { /* */ }
    let router = null; try { router = this.routerZaehler ? this.routerZaehler.kurz() : null; } catch (e) { router = null; }
    let update = null; try { update = updateInfo.updateInfo(); if (!update.verwaltet) update = null; } catch (e) { update = null; }
    // 26.11.2026 KC-CLUB-AUFBAU-CHECK: wann der Fernseher zuletzt die Präsentation abgefragt hat (serve-frontend.js schreibt tv-abruf.json)
    let tv = null; try { const t = JSON.parse(fs.readFileSync(path.join(this.datenOrdner, 'tv-abruf.json'), 'utf8')); if (t && typeof t.zuletzt === 'string' && !Number.isNaN(Date.parse(t.zuletzt))) tv = { zuletzt: t.zuletzt }; } catch (e) { tv = null; }
    return { version: this.version, letzteAktivitaet: aktivitaet, gemeldetUm: new Date().toISOString(), rueckstand: this.zustand.rueckstand,
      ...(router ? { router } : {}), ...(update ? { update } : {}), ...(tv ? { tv } : {}) };
  }

  // Wurde diese Runde vom Wächter abgebrochen, darf sie nichts mehr festschreiben (keine Doppel-Ausführung).
  _nochAktuell(nr) {
    if (nr !== undefined && nr !== this._rundeNr) throw Object.assign(new Error('runde_veraltet'), { code: 'runde_veraltet' });
  }

  async _runde(nr) {
    const z = this.zugang;
    if (!z) return { ok: true };
    const merk = this._merk(z);
    this.zustand.letzterVersuch = new Date().toISOString();
    const zeilen = this.manager.db.prepare('SELECT id, type, register_id, payload, received_at FROM live_event_log WHERE id > ? ORDER BY id LIMIT 300').all(merk.gesendetBis);
    this.zustand.rueckstand = this.manager.db.prepare('SELECT COUNT(*) AS n FROM live_event_log WHERE id > ?').get(merk.gesendetBis).n;
    const ereignisse = zeilen.map((r) => {
      let payload = {}; try { payload = JSON.parse(r.payload); } catch (e) { payload = {}; }
      return { quelleId: r.id, art: r.type, kasse: r.register_id || payload.registerId || null, payload, zeitpunkt: r.received_at };
    });
    let spiegel = {};
    if (Date.now() - this._letzterSpiegel >= this.spiegelTakt || this._spiegelSofort) {
      spiegel = await this._spiegelSammeln();
      this._spiegelSofort = false;
    }
    const hashes = spiegel.__hashes || {}; delete spiegel.__hashes;
    const geprueft = spiegel.__geprueft || []; delete spiegel.__geprueft;
    this._nochAktuell(nr);
    const antwort = await this._rpc(z, 'kc_stand_melden', { p_stand: z.standId, p_geheimnis: z.geheimnis, p_ereignisse: ereignisse, p_spiegel: spiegel, p_info: this._info() });
    this._nochAktuell(nr);
    if (Object.keys(hashes).length || Date.now() - this._letzterSpiegel >= this.spiegelTakt) this._letzterSpiegel = Date.now();
    for (const [k, h] of Object.entries(hashes)) this._spiegelHash.set(k, h);
    for (const k of geprueft) this._spiegelZuletzt.set(k, Date.now());
    if (zeilen.length) {
      merk.gesendetBis = zeilen[zeilen.length - 1].id;
      this.zustand.rueckstand = Math.max(0, this.zustand.rueckstand - zeilen.length);
    }
    // Aufträge von zu Hause ausführen
    let ausgefuehrt = 0;
    for (const a of (antwort && antwort.auftraege) || []) {
      this._nochAktuell(nr);
      let ergebnis = merk.erledigt[a.auftragId];
      if (!ergebnis) {
        if (!AUFTRAG_PFADE.has(a.pfad)) ergebnis = { status: 400, antwort: { error: 'pfad_nicht_erlaubt' } };
        else if (a.pfad === '/fernseher/tv-paket') {
          // KS-05: Präsentation von zu Hause auf den Fernseher am Stand (der TV-Player holt sie binnen 30 s)
          const p = a.koerper || {};
          if (!['KC-TV-1', 'kcm-tv-package-v2'].includes(p.schema) || !Array.isArray(p.slides)) ergebnis = { status: 400, antwort: { error: 'kein_gueltiges_tv_paket' } };
          else { schreibeAtomar(path.join(this.datenOrdner, 'tv-paket.kctv'), JSON.stringify(p)); ergebnis = { status: 200, antwort: { gespeichert: true, folien: p.slides.length } }; }
          this.log(`[Stand-Brücke] Auftrag von zu Hause ausgeführt: ${a.pfad} → ${ergebnis.status}`);
        } else if (a.pfad === '/fernseher/tv-programm') {
          // KS-05: HTML-Programm aus dem TV-Designer (von zu Hause) auf den Fernseher am Stand
          const html = a.koerper && typeof a.koerper.html === 'string' ? a.koerper.html : '';
          if (!/<html[\s>]/i.test(html)) ergebnis = { status: 400, antwort: { error: 'kein_gueltiges_tv_programm' } };
          else { schreibeAtomar(path.join(this.datenOrdner, 'tv-programm.html'), html); ergebnis = { status: 200, antwort: { gespeichert: true, groesse: html.length } }; }
          this.log(`[Stand-Brücke] Auftrag von zu Hause ausgeführt: ${a.pfad} → ${ergebnis.status}`);
        } else if (a.pfad === '/update/freigeben') {
          // Marktsperre: Update von zu Hause freigeben - wird beim nächsten Start des Kassen-PCs installiert.
          try { ergebnis = { status: 200, antwort: updateInfo.freigeben({ von: 'zu-hause' }) }; }
          catch (e) { ergebnis = { status: 409, antwort: { error: e.message } }; }
          this.log(`[Stand-Brücke] Auftrag von zu Hause ausgeführt: ${a.pfad} → ${ergebnis.status}`);
        } else {
          const r = await lokal(this.livePort, 'POST', a.pfad, a.koerper || {});
          ergebnis = { status: r.status || 503, antwort: r.json || (r.fehler ? { error: r.fehler } : { text: (r.text || '').slice(0, 500) }) };
          this.log(`[Stand-Brücke] Auftrag von zu Hause ausgeführt: ${a.pfad} → ${ergebnis.status}`);
        }
        merk.erledigt[a.auftragId] = ergebnis;
        schreibeAtomar(this.merkDatei, JSON.stringify(merk)); // vor dem Quittieren merken: kein Doppel-Ausführen nach Absturz
        ausgefuehrt++;
      }
      await this._rpc(z, 'kc_stand_auftrag_erledigt', { p_stand: z.standId, p_geheimnis: z.geheimnis, p_auftrag: a.auftragId, p_status: ergebnis.status, p_antwort: ergebnis.antwort });
      this.zustand.auftraegeErledigt++;
    }
    if (ausgefuehrt) this._spiegelSofort = true; // Änderungen (z. B. Ausverkauft) sofort zurückspiegeln
    this._leitungPruefen(z, antwort && antwort.kanal);
    if (zeilen.length || ((antwort && antwort.auftraege) || []).length) this._zuletztAktiv = Date.now();
    // Merkstelle kurz halten
    const ids = Object.keys(merk.erledigt).map(Number).sort((x, y) => x - y);
    for (const id of ids.slice(0, Math.max(0, ids.length - 300))) delete merk.erledigt[id];
    schreibeAtomar(this.merkDatei, JSON.stringify(merk));
    this._nochAktuell(nr);
    await this._kassenQrMelden(z);
    this._nochAktuell(nr);
    await this._statistikMelden(z, merk);
    await this._wechselMelden(z, merk);
    this.zustand.letzterErfolg = new Date().toISOString();
    return { ok: true, mehr: zeilen.length === 300 || ausgefuehrt > 0 };
  }

  // KC-STAND-KASSEN-QR (23.11.2026): QR-Codes der Tablet-Kassen für den Adminbereich der Club-App. Nur bei Änderung
  // (neuer Schlüssel nach „Gerät verloren“, neue PC-Adresse) und einmal je Start. Lesen darf nur der Club-Server (Admin).
  kassenQrListe() {
    const ks = this.kassenStart;
    if (!ks || !Array.isArray(ks.kassen)) return [];
    return ks.kassen.map((k) => ({ kasse: String(k.id).toUpperCase(), url: ks.qrAdresse(k), port: k.port || null, zettel: k.zettelStatus || null }))
      .filter((k) => k.url);
  }
  async _kassenQrMelden(z) {
    const liste = this.kassenQrListe();
    if (!liste.length) return;
    const fingerabdruck = crypto.createHash('sha256').update(JSON.stringify(liste.map((k) => [k.kasse, k.url, k.port]))).digest('hex');
    if (fingerabdruck === this._kassenQrStand) return;
    try {
      await this._rpc(z, 'kc_stand_kassen_qr_melden', { p_stand: z.standId, p_geheimnis: z.geheimnis, p_kassen: liste });
      this._kassenQrStand = fingerabdruck;
      this.log(`[Stand-Brücke] Kassen-QR-Codes für die Club-App gemeldet (${liste.length}).`);
    } catch (e) {
      // Fehlt die Funktion (Migration noch nicht eingespielt), nicht jede Minute erneut versuchen.
      if (e && e.status === 404) this._kassenQrStand = fingerabdruck;
    }
  }

  // KASSE-STATISTIK Stufe 2 (05.12.2026): 5-Minuten-Fenster und Tagessummen der Kassen fuer den Reiter „📈 Statistik“
  // in Kassen live. Alle 5 Minuten, nur was seit dem letzten erfolgreichen Hochladen neu ist (Merker statistikBis in der
  // Merkstelle - nach einem Neustart oder Netzausfall wird nachgereicht). Nur technische Werte. Kassieren haengt nie davon ab.
  async _statistikMelden(z, merk) {
    if (Date.now() - (this._statistikZuletzt || 0) < FUENF_MINUTEN) return;
    let st = null;
    try { st = this.manager && typeof this.manager._statistik === 'function' ? this.manager._statistik() : null; } catch (e) { st = null; }
    if (!st) return;
    this._statistikZuletzt = Date.now();
    try {
      st.tick(Date.now(), { erzwingen: true }); // das laufende Fenster mitnehmen
      for (let runde = 0; runde < 5; runde++) {
        const d = st.lesen({ seit: merk.statistikBis || null, limit: 1000 });
        if (!d.fenster.length && !d.tage.length) break;
        await this._rpc(z, 'kc_stand_statistik_melden', { p_stand: z.standId, p_geheimnis: z.geheimnis, p_fenster: d.fenster, p_tage: d.tage });
        merk.statistikBis = d.bis;
        schreibeAtomar(this.merkDatei, JSON.stringify(merk));
        if (d.vollstaendig) break;
      }
    } catch (e) {
      // Fehlt die Funktion (Migration noch nicht eingespielt): erst nach einer Stunde wieder versuchen. Sonst naechste Runde.
      if (e && e.status === 404) this._statistikZuletzt = Date.now() + 55 * 60 * 1000;
      else this._statistikZuletzt = 0;
    }
  }

  // KC-PCM-WECHSEL-ANALYSE (31.12.2026): einzelne Wechsel der Warengruppe nach Hause, gleicher Takt, eigener Merker wechselBis und
  // eigene Funktion - geht hier etwas schief, laeuft die Statistik oben unveraendert weiter.
  async _wechselMelden(z, merk) {
    if (Date.now() - (this._wechselZuletzt || 0) < FUENF_MINUTEN) return;
    let st = null;
    try { st = this.manager && typeof this.manager._statistik === 'function' ? this.manager._statistik() : null; } catch (e) { st = null; }
    if (!st || typeof st.lesenWechsel !== 'function') return;
    this._wechselZuletzt = Date.now();
    try {
      for (let runde = 0; runde < 5; runde++) {
        const d = st.lesenWechsel({ seit: merk.wechselBis || null, limit: 1000 });
        if (!d.wechsel.length) break;
        await this._rpc(z, 'kc_stand_wechsel_melden', { p_stand: z.standId, p_geheimnis: z.geheimnis, p_wechsel: d.wechsel });
        merk.wechselBis = d.bis;
        schreibeAtomar(this.merkDatei, JSON.stringify(merk));
        if (d.vollstaendig) break;
      }
    } catch (e) {
      if (e && e.status === 404) this._wechselZuletzt = Date.now() + 55 * 60 * 1000; // Migration fehlt noch
      else this._wechselZuletzt = 0;
    }
  }
}

module.exports = { StandBruecke, SPIEGEL, AUFTRAG_PFADE, lokal, mitFrist, RUNDEN_FRIST_MS, HAENGT_NACH_MS, LOKAL_FRIST_MS };
