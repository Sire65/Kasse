// KC Sync Baustufe 2.2 – Manager-Companion (natives Programm, kein Browser-Tab, löst A-01).
// Serviert den API-Vertrag über echtes TLS, mit persistenter SQLite-Ablage (A-06) und echter
// mDNS/DNS-SD-Ankündigung (A-01) statt Browser-Netzwerkscan.
'use strict';
const KassenHerkunft = require('./herkunft.js');
const https = require('https');
const { WebSocketServer } = require('ws');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Bonjour } = require('bonjour-service');
const { openManagerDb } = require('./db');
const { KassenStatistik } = require('./kassen-statistik');
const { VerkehrsZaehler } = require('./verkehr-zaehler');
const { AusgabeStelle } = require('./ausgabe-stelle');
const { loadOrCreateIdentity, renewCertificate } = require('./identity');
const { protectSecretFile } = require('./secure-file');

const gutscheinSignatur = require('./kc-gutschein-signatur.js');
const API_VERSION = '1.0';
const API_MAJOR = API_VERSION.split('.')[0];
// Befund N-07 (jetzt vollständig geschlossen, Vierter Nachprüfbericht MITTEL): eine fehlende
// Version wurde bisher stillschweigend wie die aktuelle Version behandelt und durchgelassen -
// das entwertete die Durchsetzung fast vollständig, da praktisch jede Anfrage ohne Versionsfeld
// unbemerkt akzeptiert wurde. Da es keine älteren, bereits im Feld befindlichen Clients gibt,
// die auf diese Nachsicht angewiesen wären, wird eine fehlende Version jetzt genauso behandelt
// wie eine erkennbar inkompatible: abgelehnt.
function isCompatibleVersion(requested) {
  if (requested === undefined || requested === null) return false;
  const major = String(requested).split('.')[0];
  return major === API_MAJOR;
}
// KC-FINANCE-WARTESCHLANGE-TAG (05.12.2026): Geschaeftstag wie an der Kasse (Kalendertag in
// Deutschland) und Auswahl der naechsten Geldfuellung aus der Warteschlange einer Kasse.
function geschaeftstagBerlin(jetzt = new Date()) {
  return jetzt.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}
// rows: offene Eintraege einer Kasse, aelteste zuerst. Liefert die aelteste Uebergabe fuer
// heute (oder ohne Datum, aeltere Pakete) - Eintraege fuer andere Tage blockieren nicht mehr.
function waehleFinanceUebergabe(rows, heute) {
  for (const row of rows || []) {
    let payload;
    try { payload = JSON.parse(row.payload); } catch { continue; }
    const tag = payload && (payload.businessDate || payload.effectiveDate);
    if (tag && tag !== heute) continue;
    return { transferId: row.transfer_id, payload };
  }
  return null;
}
// KC-KASSE-WECHSELGELD-MELDUNGEN (10.12.2026, Wunsch Hansi „in der Auflistung auch das Bestätigen bzw. den Empfang von Wechselgeld sehen –
// in der Club App und im Live-Monitor“): Betrag einer Geldübergabe für EINE Kasse – dieselbe Rechnung wie an der Kasse (kc-finance-transfer-kasse.js
// betragFuerKasse): Geldkassette (scope split) → nur der Anteil dieser Kasse, sonst amount/total. Unklar → null (nie ein geratener Betrag).
function wechselgeldBetrag(payload, registerId) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.scope !== 'split') { const b = Number(payload.amount ?? payload.total); return Number.isFinite(b) ? Math.round(b * 100) / 100 : null; }
  const teilung = payload.split, id = String(registerId || '').toUpperCase();
  const ziele = Array.isArray(payload.registerIds) ? payload.registerIds.map((k) => String(k).toUpperCase()) : [];
  if (!teilung || !ziele.includes(id)) return null;
  const erste = id === String(teilung.ersteKasse || '').toUpperCase();
  let summe = 0;
  for (const [rawWert, rawGesamt] of Object.entries(payload.looseBreakdown || {})) {
    const wert = Number(rawWert), gesamt = Math.max(0, Number(rawGesamt) || 0), beiErster = Math.min(Math.max(0, Number(teilung.lose?.[rawWert]) || 0), gesamt);
    summe += (erste ? beiErster : gesamt - beiErster) * wert;
  }
  for (const [rawWert, rolle] of Object.entries(payload.coinRolls || {})) {
    const wert = Number(rawWert), gesamt = Math.max(0, Number(rolle?.rolls) || 0), proRolle = Math.max(0, Number(rolle?.coinsPerRoll) || 0);
    const beiErster = Math.min(Math.max(0, Number(teilung.rollen?.[rawWert]) || 0), gesamt);
    summe += (erste ? beiErster : gesamt - beiErster) * proRolle * wert;
  }
  return Number.isFinite(summe) ? +summe.toFixed(2) : null;
}
// KC-PCM-BARGELD-TAGESSTAND (Wunsch Hansi 07.12.2026: „Entnahme, Trinkgeld etc. auch anzeigen, dann brauche ich nicht auf den
// Tagesabschluss warten“): Summen je Kasse und Markttag aus den Trinkgeld- und Entnahme-Meldungen, die seit 26.11.2026 über den
// sicheren Weg ankommen (received_events, type 'sale' mit kcArt, KC-MANAGER-TRINKGELD-ENTNAHME). Nur lesen, nur Summen und
// Anzahl – keine Notizen, Gründe oder Belegfotos. Markttag wie im Live-Monitor: 06:00 bis 06:00 (deutsche Zeit).
const BARGELD_MARKTTAG_STUNDE = 6;
const BARGELD_TAGE = 14;
function bargeldMarkttag(zeit) {
  const ms = Date.parse(zeit);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms - BARGELD_MARKTTAG_STUNDE * 3600000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}
function bargeldTagesstand(payloads, jetzt = new Date()) {
  const heute = bargeldMarkttag(jetzt.toISOString());
  const grenze = bargeldMarkttag(new Date(jetzt.getTime() - BARGELD_TAGE * 86400000).toISOString());
  const tage = {};
  const zahl = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  // KC-BARGELD-EINMAL (r141, Paket F7): Kam die Bestätigung einer Meldung nicht bei der Kasse an, reicht sie dieselbe
  // Buchung nach – im Manager liegt sie dann mit neuer Ereigniskennung zweimal. Jede Buchung zählt hier nur einmal,
  // erkannt an Art + Kasse + eigener Kennung (id, bei Entnahmen auch withdrawalId). Ohne Kennung: zählt wie bisher.
  const gesehen = new Set();
  for (const p of payloads || []) {
    if (!p || typeof p !== 'object' || p.training) continue;
    const art = p.kcArt === 'trinkgeld' ? 'trinkgeld' : p.kcArt === 'entnahme' ? 'entnahme' : null;
    const kasse = typeof p.registerId === 'string' && p.registerId ? p.registerId.toUpperCase() : null;
    const tag = bargeldMarkttag(p.time);
    if (!art || !kasse || !tag || tag < grenze || tag > heute) continue;
    const eigeneKennung = p.id || p.withdrawalId || p.transactionId;
    if (eigeneKennung) {
      const schluessel = art + '|' + kasse + '|' + String(eigeneKennung);
      if (gesehen.has(schluessel)) continue;
      gesehen.add(schluessel);
    }
    const k = ((tage[tag] = tage[tag] || {})[kasse] = tage[tag][kasse] || {
      registerName: null, trinkgeld: 0, trinkgeldKasse: 0, trinkgeldAnzahl: 0, entnahmen: 0, entnahmenAnzahl: 0, letzteUm: null });
    if (typeof p.registerName === 'string' && p.registerName) k.registerName = p.registerName.slice(0, 40);
    const betrag = zahl(p.amount);
    if (art === 'trinkgeld') {
      k.trinkgeld += betrag; k.trinkgeldAnzahl += 1;
      // wie im Tagesabschluss (closingSnapshot): Pfand als Trinkgeld bewegt kein Bargeld
      if (!String(p.source || '').startsWith('pfand-behalten')) k.trinkgeldKasse += betrag;
    } else if (betrag !== 0) { k.entnahmen += betrag; k.entnahmenAnzahl += 1; }
    if (!k.letzteUm || String(p.time) > k.letzteUm) k.letzteUm = String(p.time);
  }
  for (const t of Object.values(tage)) for (const k of Object.values(t)) {
    k.trinkgeld = +k.trinkgeld.toFixed(2); k.trinkgeldKasse = +k.trinkgeldKasse.toFixed(2); k.entnahmen = +k.entnahmen.toFixed(2);
  }
  return { markttag: heute, tage, abgefragtUm: jetzt.toISOString() };
}
const SERVICE_TYPE = 'kcsync';
const ROTATION_GRACE_MS = 10 * 60 * 1000; // Übergangsfrist nach einer Rotation

// KASSE-AKKU-LIVE (04.12.2026): Akku-Angabe aus dem Lebenszeichen einer Kasse pruefen. Nur ein
// Prozentwert 0..100 mit eindeutigem "laedt ja/nein" gilt als bekannt; alles andere wird
// "unbekannt" (KICC-Regel 11: unbekannt nie als ok). gemeldetUm ist die Uhr des Mini-PCs.
const AKKU_GRUENDE = new Set(['nicht_unterstuetzt', 'keine_sichere_seite', 'nicht_verfuegbar', 'noch_nicht_gemessen', 'wert_ungueltig', 'unbekannt']);
function normalisiereAkku(akku, gemeldetUm) {
  const um = typeof gemeldetUm === 'string' ? gemeldetUm : new Date().toISOString();
  if (!akku || typeof akku !== 'object') return { stand: null, laedt: null, unbekannt: true, grund: 'kasse_meldet_nicht', gemeldetUm: um };
  const stand = akku.stand;
  if (typeof stand === 'number' && Number.isFinite(stand) && stand >= 0 && stand <= 100 && typeof akku.laedt === 'boolean' && !akku.unbekannt) {
    return { stand: Math.round(stand), laedt: akku.laedt, gemeldetUm: um };
  }
  const grund = AKKU_GRUENDE.has(akku.grund) ? akku.grund : 'unbekannt';
  return { stand: null, laedt: null, unbekannt: true, grund, gemeldetUm: um };
}

function newId(prefix) { return `${prefix}_${crypto.randomBytes(8).toString('hex')}`; }
// Befund N-05: 64 Bit sind für online prüfbare, langfristige Bearer-Geheimnisse zu knapp
// bemessen - mindestens 128, hier 256 Bit für ausreichenden Abstand.
function newSecretValue() { return crypto.randomBytes(32).toString('hex'); }
function hashSecret(secret) { return crypto.createHash('sha256').update(secret).digest('hex'); }
function timingSafeStringEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8'), bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

class ManagerCompanion {
  constructor({ dbPath = ':memory:' } = {}) {
    this.dbPath = dbPath;
    this.db = openManagerDb(dbPath);
    this.bonjour = null;
    this.mdnsService = null;
    this.server = null;
    // KC-PCM-LIVE-LEDS Stufe 3: Gerät/Zeit/Größe je echter Meldung -> höchstens 1 Paket "verkehr" je Sekunde an die
    // Live-Monitor-Fenster (nur Technik, keine Inhalte; wird selbst nicht gezählt). Siehe verkehr-zaehler.js.
    this.verkehr = new VerkehrsZaehler({ senden: (paket) => this.broadcastLiveEvent({ type: 'verkehr', receivedAt: new Date().toISOString(), payload: paket }) });
    const {TimeClockCloudQueue} = require('./time-clock-cloud-queue');
    this.timeClockCloud = new TimeClockCloudQueue({db:this.db,
      send:async() => {throw new Error('Bitte den PC-Manager bei Supabase anmelden, damit die Buchungen übertragen werden.');},
      people:() => {const row=this.db.prepare('SELECT settings_json FROM master_data ORDER BY id LIMIT 1').get();
        return JSON.parse(row?.settings_json || '{}').zeiterfassung?.people || [];},
      // KC-STEMPEL-WAECHTER (13.12.2026): ein hängender Abgleich wird abgebrochen und im schwarzen Fenster gemeldet
      onHaenger:({frist}) => { try { console.error(`[Stempel-Übertrag] Übertragung ins Stempelbuch hing länger als ${Math.round(frist / 1000)} s – abgebrochen, wird automatisch neu angestoßen. Am Stand wird normal weiter gestempelt; nichts geht verloren.`); } catch (e) { /* */ } }});
    // KC-KASSE-AUSGABE-TABLET (07.12.2026): offene Bons zum Fertigmachen für das Ausgabe-Tablet - nur im Arbeitsspeicher.
    // Auswahl am Ausgabe-Tablet: alle gekoppelten Kassen (run-manager-service.js setzt bei Tablet-Kassen die Namen dazu).
    this.ausgabe = new AusgabeStelle({ kassenListe: () => this.db.prepare(
      "SELECT DISTINCT register_label AS id FROM credentials WHERE revoked = 0 AND register_label IS NOT NULL AND register_label <> ''").all() });
    this._nachrichtTextNachZustellungEntfernen();   // KC-F-N10: auch was vor diesem Stand schon zugestellt war
  }

  async start(port = 0) {
    this._startedAt = Date.now();
    this.identity = await loadOrCreateIdentity(this.db, this.dbPath);
    // Befund D-04: fail-closed statt fail-open. Konnte der Dateischutz nicht nachweislich
    // greifen (weder beim Erzeugen noch - Befund T-03 - bei einem bereits vorhandenen Schlüssel
    // nach einem Neustart), darf der Manager nicht stillschweigend ungeschützt weiterlaufen.
    if (this.identity.keyProtection && !this.identity.keyProtection.ok) {
      throw new Error(
        `Schlüsseldatei konnte nicht nachweislich geschützt werden (${this.identity.keyProtection.platform}/` +
        `${this.identity.keyProtection.method}): ${this.identity.keyProtection.error}. Start abgebrochen (fail-closed).`
      );
    }
    this.adminToken = this._loadOrCreateAdminToken();
    this.server = https.createServer(
      { cert: this.identity.cert, key: this.identity.key },
      (req, res) => this._handle(req, res)
    );
    this.server.timeout = 10000; // Befund S-04: langsame/hängende Verbindungen dürfen keinen Socket unbegrenzt belegen
    this.server.headersTimeout = 8000;
    this.server.keepAliveTimeout = 5000;
    this._pairAttempts = new Map(); // einfacher Ratenschutz für den sensibelsten unauthentifizierten Endpunkt
    // KS-02: ein belegter Port (zweites Fenster) loeste bisher ein unbehandeltes 'error'-Ereignis
    // aus - der Prozess stuerzte mit rohem Node-Absturz ab, statt den Fehler zu melden. Jetzt wird
    // er als Fehler zurueckgegeben, der Start meldet ihn mit Ursache und Loesung.
    await new Promise((resolve, reject) => {
      const fehler = (err) => reject(err);
      this.server.once('error', fehler);
      this.server.listen(port, '0.0.0.0', () => { this.server.off('error', fehler); resolve(); });
    });
    this.port = this.server.address().port;
    // BEFUND 01.09.2026 beim Verein: der Live-Kanal kam nicht hoch, der Fehler wurde hier
    // verschluckt, und der Start meldete trotzdem "ALLES BEREIT". Im PC-Manager blieben die
    // Kassen-LEDs grau, und die Prueseite sagte "Port 47392 antwortet nicht" - waehrend das
    // schwarze Fenster Erfolg meldete. Eine Meldung, die nicht stimmt, ist schlimmer als eine
    // fehlende. Der Manager startet weiterhin auch ohne diesen Kanal (er ist ein Zusatz), aber
    // der Grund wird jetzt gemerkt und vom Marktstart ausdruecklich genannt.
    this.liveMonitorFehler = null;
    try { await this._setupLiveMonitor(); }
    catch (e) { this.liveMonitorFehler = String(e && e.message ? e.message : e); }

    // Echte mDNS/DNS-SD-Ankündigung (A-01) - kein Browser-Netzwerkscan, ein natives Programm.
    // Befund T-01: mDNS bleibt plattformabhängig unzuverlässig (unter anderem unter Windows/
    // Node v24 im Prüfbericht bestätigt) - deshalb bewusst mit try/catch, damit ein Manager auf
    // einer Plattform ohne funktionierendes mDNS trotzdem startet und über die dokumentierte
    // statische Ausweichadresse (device-companion) erreichbar bleibt, statt komplett zu scheitern.
    try {
      this.bonjour = new Bonjour();
      this.mdnsService = this.bonjour.publish({
        name: `KC-Manager-${this.identity.managerId.slice(4, 10)}`,
        type: SERVICE_TYPE,
        port: this.port,
        txt: { managerId: this.identity.managerId, fingerprint: this.identity.fingerprint, apiVersion: API_VERSION },
      });
      await Promise.race([
        new Promise(resolve => this.mdnsService.on('up', resolve)),
        new Promise(resolve => setTimeout(resolve, 3000)),
      ]);
    } catch (err) {
      console.error('[KC Sync] mDNS-Ankündigung fehlgeschlagen, Manager bleibt trotzdem erreichbar (statische Ausweichadresse nötig):', err.message);
    }
    // KC-STAND-STEMPEL (08.12.2026): mit Stand-Zugang sendet der Dienst selbst; ohne Stand-Zugang wie bisher (Fenster-Weg).
    this._timeClockCloudTimer = setInterval(() => this._stempelTakt(), 30000);
    this._timeClockCloudTimer.unref?.();
    this._stempelTakt();
    this._verbindungsPruefTimer = setInterval(() => { this._pruefeVerbindungen(); this._statistikTick(); }, 5000);
    return { port: this.port, managerId: this.identity.managerId, fingerprint: this.identity.fingerprint };
  }

  // Admin-Token für den Widerrufs-Endpunkt (Loopback allein ist keine starke Authentisierung).
  // Eigene Datei neben der Datenbank, plattformgerecht geschützt, bleibt über Neustarts stabil.
  // Befund D-04/T-03: Schutz wird bei JEDEM Start erneut geprüft (nicht nur bei Neuerzeugung),
  // und ein nicht nachweisbarer Schutz führt zum Startabbruch (fail-closed).
  _loadOrCreateAdminToken() {
    if (this.dbPath === ':memory:') return newSecretValue(); // Testbetrieb ohne Dateisystem
    const tokenPath = path.join(path.dirname(this.dbPath), path.basename(this.dbPath) + '.admin-token.txt');
    if (fs.existsSync(tokenPath)) {
      const protection = protectSecretFile(tokenPath); // bei jedem Start erneut durchsetzen/prüfen
      if (!protection.ok) throw new Error(`Admin-Token-Datei konnte nicht nachweislich geschützt werden (${protection.platform}/${protection.method}): ${protection.error}. Start abgebrochen (fail-closed).`);
      return fs.readFileSync(tokenPath, 'utf8').trim();
    }
    const token = newSecretValue();
    fs.writeFileSync(tokenPath, token, { mode: 0o600 });
    const protection = protectSecretFile(tokenPath);
    if (!protection.ok) throw new Error(`Admin-Token-Datei konnte nicht nachweislich geschützt werden (${protection.platform}/${protection.method}): ${protection.error}. Start abgebrochen (fail-closed).`);
    return token;
  }

  // KC-STAND-STEMPEL (08.12.2026, Freigabe Hansi): Stechuhr-Buchungen gingen bisher nur über das geöffnete, bei Supabase
  // angemeldete PC-Manager-Fenster nach Supabase (Anlass: am 08.12. blieb eine Kommen-Buchung nach einem Neustart liegen).
  // Ist dieser PC als Stand angemeldet (stand-zugang.json), überträgt der Dienst offene Buchungen jetzt selbst mit dem
  // Stand-Zugang. Dieselbe Warteschlange, dieselben Quittungen: quittiert wird nur, was Supabase angenommen hat; alles
  // andere bleibt gespeichert und wird erneut gesendet. Der Fenster-Weg (/zeiterfassung/cloud-senden) bleibt unverändert.
  _stempelTakt() {
    try {
      let zugang = null;
      try { zugang = typeof this.standZugangQuelle === 'function' ? this.standZugangQuelle() : null; } catch (e) { zugang = null; }
      const { standClockTransport } = require('./time-clock-stand-transport');
      const weg = Date.now() < (this._standStempelPauseBis || 0) ? null : standClockTransport({ zugang });
      // KC-STAND-STEMPEL-ANZEIGE: Zustand des Stand-Wegs für die Anzeige im PC-Manager
      this.timeClockCloud.standWeg = weg ? 'aktiv' : (Date.now() < (this._standStempelPauseBis || 0) ? 'pausiert' : 'aus');
      if (!weg) return this.timeClockCloud.flush(); // ohne Stand-Zugang: unverändert, wartet auf das Fenster
      let offen = 0;
      try { offen = this.timeClockCloud.pending().length; } catch (e) { offen = 1; } // im Zweifel senden
      // KC-STEMPEL-WAECHTER: seit zu langer Zeit kein Abgleich begonnen → melden und sofort einen anstoßen
      let haengt = false;
      try { haengt = !!this.timeClockCloud.haengt?.(); } catch (e) { haengt = false; }
      if (haengt && !this.timeClockCloud.busy) {
        try { console.error('[Stempel-Übertrag] Wächter: Übertragung ins Stempelbuch war angehalten – wird neu angestoßen.'); } catch (e) { /* */ }
        this._standStempelStandZuletzt = 0;
      }
      const standFaellig = Date.now() - (this._standStempelStandZuletzt || 0) >= 5 * 60 * 1000;
      if (!offen && !standFaellig) return Promise.resolve(null); // nichts offen: Datenvolumen sparen
      if (standFaellig) this._standStempelStandZuletzt = Date.now();
      return this.timeClockCloud.flush({ send: weg.send, readState: weg.readState, weg: 'stand' }).then((r) => {
        // Migration fehlt (z. B. Schulungsumgebung): eine Stunde Pause, solange gilt der Fenster-Weg wie bisher.
        if (r && r.error && /kennt den Stand-Zugang noch nicht/.test(r.error)) { this._standStempelPauseBis = Date.now() + 60 * 60 * 1000; this.timeClockCloud.standWeg = 'pausiert'; }
        return r;
      });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  // Neue Stempelung angekommen: kurz bündeln, dann sofort übertragen (nicht erst im 30-s-Takt).
  _stempelBald() {
    if (this._stempelBaldTimer) return;
    this._stempelBaldTimer = setTimeout(() => { this._stempelBaldTimer = null; this._stempelTakt(); }, 1500);
    this._stempelBaldTimer.unref?.();
  }

  async stop() {
    clearInterval(this._timeClockCloudTimer);
    if (this._stempelBaldTimer) { clearTimeout(this._stempelBaldTimer); this._stempelBaldTimer = null; }
    try { this.verkehr.stop(); } catch (e) { /* */ }
    await this.timeClockCloud.stop();
    if (this._verbindungsPruefTimer) clearInterval(this._verbindungsPruefTimer);
    this._statistikTick({ erzwingen: true }); // KASSE-STATISTIK: angefangene Fenster beim Beenden sichern
    if (this.mdnsService) this.mdnsService.stop();
    if (this.bonjour) this.bonjour.destroy();
    if (this._liveMonitorClients) { for (const ws of this._liveMonitorClients) { try { ws.close(); } catch (e) {} } this._liveMonitorClients.clear(); }
    if (this._liveMonitorServer) await new Promise((resolve) => this._liveMonitorServer.close(resolve));
    if (this.server) await new Promise(resolve => this.server.close(resolve));
  }

  issuePairingToken(ttlMs = 10 * 60 * 1000) {
    const token = newSecretValue();
    this.db.prepare('INSERT INTO pairing_tokens (token, used, expires_at) VALUES (?, 0, ?)')
      .run(token, new Date(Date.now() + ttlMs).toISOString());
    return token;
  }

  _json(res, status, body) {
    const data = JSON.stringify({ apiVersion: API_VERSION, ...body });
    res.writeHead(status, { 'Content-Type': 'application/json', 'Connection': 'close' });
    res.end(data);
  }

  // Befund T-02 (zweiter Anlauf): der vorherige Versuch zerstörte den Socket aktiv, sobald die
  // Antwort "fertig geschrieben" war (finish-Ereignis) - das bestätigt nur, dass Node die Daten
  // an den Kernel übergeben hat, NICHT dass der Client sie gelesen hat, und führte weiterhin zu
  // ECONNRESET. Jetzt wird die Anfrage stattdessen kontrolliert bis zum Ende durchgelassen
  // (überzählige Bytes werden verworfen, nicht gespeichert), erst danach ganz normal mit
  // "Connection: close" geantwortet - Node schließt die Verbindung dann selbst geordnet, erst
  // nachdem der Client die Antwort vollständig empfangen hat. Kein manuelles destroy() mehr,
  // außer als allerletzte Notbremse nach einem harten Timeout.
  _handle(req, res) {
    const MAX_BODY_BYTES = 256 * 1024; // 256 KB reicht für realistische Sync-Batches deutlich
    let body = '';
    let bytes = 0;
    let oversized = false;
    const deadline = setTimeout(() => { try { req.socket.destroy(); } catch (e) { /* bereits zu */ } }, 15000);
    // KC-PCM-LIVE-LEDS Stufe 3: jede Anfrage einer angemeldeten Kasse zählt (Größe: Anfrage + Antwort). Welche Kasse, sagt
    // allein die Kopplung (_authenticate setzt req.__kcKasse) - nie der Inhalt.
    const geschriebenVorher = req.socket ? req.socket.bytesWritten : 0;
    res.on('finish', () => {
      if (!req.__kcKasse) return;
      const aus = req.socket ? Math.max(0, req.socket.bytesWritten - geschriebenVorher) : 0;
      try { this.verkehr.notiere('kasse:' + req.__kcKasse, bytes + aus); } catch (e) { /* nie die Kasse stören */ }
    });
    req.on('data', (c) => {
      bytes += c.length;
      if (bytes > MAX_BODY_BYTES) {
        oversized = true;
        body = ''; // ab hier nichts Weiteres mehr im Speicher halten, nur noch zählen/verwerfen
        return;
      }
      body += c;
    });
    req.on('end', () => {
      clearTimeout(deadline);
      if (oversized) return this._json(res, 413, { error: 'payload_too_large' });
      let parsed = {};
      try { parsed = body ? JSON.parse(body) : {}; } catch (e) { /* pro Route validiert */ }
      try { this._route(req, res, parsed); }
      catch (err) { this._json(res, 500, { error: 'internal_error', message: err.message }); }
    });
    req.on('error', () => clearTimeout(deadline));
  }

  _route(req, res, body) {
    const url = new URL(req.url, 'https://localhost');
    if (req.method === 'POST' && !isCompatibleVersion(body?.apiVersion)) {
      return this._json(res, 400, { error: 'version_unsupported', supported: API_VERSION });
    }
    if (req.method === 'GET' && url.pathname === '/api/v1/health') return this._health(res);
    if (req.method === 'POST' && url.pathname === '/api/v1/pair') return this._pair(req, res, body);
    if (req.method === 'POST' && url.pathname === '/api/v1/fernzugriff/pairing-token') {
      const admin = this._checkAdminFernzugriff(req);
      if (!admin.ok) return this._json(res, admin.status, { error: admin.error });
      return this._json(res, 200, { pairingToken: this.issuePairingToken(), fingerprint: this.identity.fingerprint });
    }
    if (req.method === 'POST' && url.pathname === '/api/v1/sync/push') return this._push(req, res, body);
    if (req.method === 'GET' && url.pathname === '/api/v1/master-data') return this._masterDataGet(req, res, url);
    // Dienstplan (Sollplan aus dp2, siehe Dienstplan-Bruecke): dieselbe Authentisierung wie
    // Stammdaten - jede gekoppelte Kasse darf ihn abrufen, er soll fuer ALLE Kollegen frei
    // einsehbar sein (kein PIN-Bereich), nur eben nur ueber eine echt gekoppelte Kasse.
    if (req.method === 'GET' && url.pathname === '/api/v1/dienstplan') return this._dienstplanGet(req, res);
    // Datenschluessel der anfragenden Kasse - laeuft ueber denselben angemeldeten und
    // verschluesselten Kanal wie die Stammdaten. Jede Kasse bekommt ausschliesslich ihren
    // eigenen; die Zuordnung kommt aus der Kopplung, nicht aus der Anfrage.
    if (req.method === 'GET' && url.pathname === '/api/v1/data-key') return this._dataKeyGet(req, res);
    if (req.method === 'GET' && url.pathname === '/api/v1/remote-command') return this._remoteCommandPoll(req, res, url);
    if (req.method === 'POST' && url.pathname === '/api/v1/remote-command/ack') return this._remoteCommandAck(req, res, body);
    if (req.method === 'GET' && url.pathname === '/api/v1/sold-out-status') return this._soldOutStatusGet(req, res);
    // Anwesenheits-Ampel (LED neben dem Pseudonym in der Bedienerliste, kassenuebergreifend):
    // liefert die rohen Zeitbuchungen, die Kasse rechnet mit derselben summarize()-Logik wie
    // der PC-Manager selbst den Status aus - beide Seiten zeigen dadurch immer denselben Stand.
    if (req.method === 'GET' && url.pathname === '/api/v1/zeiterfassung-status') return this._zeiterfassungStatusGet(req, res);
    // Nummernvorrat fuer die Kassen. Laeuft ueber denselben angemeldeten, verschluesselten
    // Kanal wie die Stammdaten - das Geheimnis selbst verlaesst den Manager dabei NICHT, es
    // gehen nur fertig signierte Nummern raus.
    if (req.method === 'GET' && url.pathname === '/api/v1/voucher-numbers') return this._voucherNumbersGet(req, res, url);
    // KC-GUTSCHEIN-ALLE-KASSEN: eine Kasse fragt einen Gutschein nach, der an einer anderen Kasse ausgestellt wurde.
    if (req.method === 'GET' && url.pathname === '/api/v1/voucher-lookup') {
      const auth = this._authenticate(req);
      if (!auth.ok) return this._json(res, 401, { error: auth.error });
      const g = this._gutscheinLesen(url.searchParams.get('code'));
      return this._json(res, g ? 200 : 404, g ? { gutschein: g } : { error: 'not_found' });
    }
    if (req.method === 'GET' && url.pathname === '/api/v1/sync/status') return this._status(req, res, url);
    if (req.method === 'POST' && url.pathname === '/api/v1/credential/revoke') return this._revoke(req, res, body);
    if (req.method === 'POST' && url.pathname === '/api/v1/credential/rotate') return this._rotateCredential(req, res, body);
    if (req.method === 'POST' && url.pathname === '/api/v1/admin/renew-certificate') return this._renewCertificate(req, res, body);
    if (req.method === 'GET' && url.pathname === '/api/v1/admin/diagnostics') return this._diagnostics(req, res);
    if (req.method === 'POST' && url.pathname === '/api/v1/admin/dead-letter/action') return this._deadLetterAction(req, res, body);
    if (req.method === 'POST' && url.pathname === '/api/v1/live-event') return this._liveEvent(req, res, body);
    // KC-FEIERABEND: Feierabend-Knopf an der Kasse (über den gekoppelten Kassen-Dienst) - nur angemeldete Kassen.
    if (req.method === 'POST' && url.pathname === '/api/v1/feierabend') return this._feierabend(req, res, body);
    // KC-KASSE-AUSGABE-TABLET: Bon ans Ausgabe-Tablet, Abgleich, "ausgegeben" - nur angemeldete Kassen (Kasse aus der Kopplung).
    if (req.method === 'POST' && url.pathname === '/api/v1/ausgabe') return this._ausgabe(req, res, body);
    // KC-REKLAMATION-ANDERE-KASSE (r197): Bons der anderen Kassen und Vormerkung einer Reklamation - nur angemeldete Kassen.
    if (req.method === 'POST' && url.pathname === '/api/v1/bon-auskunft') return this._bonAuskunft(req, res, body);
    if (req.method === 'POST' && url.pathname === '/api/v1/cash-transfer/queue') return this._cashTransferQueue(req, res, body);
    if (req.method === 'GET' && url.pathname === '/api/v1/cash-transfer/pending') return this._cashTransferPending(req, res);
    if (req.method === 'POST' && url.pathname === '/api/v1/cash-transfer/ack') return this._cashTransferAck(req, res, body);
    // 10.09.2026 (Betreiber: "vollstaendiger Gelduebergabe-Weg Money Butler -> PC Manager ->
    // Kasse", Finance Bridge): bewusst GETRENNT von den drei Routen direkt darueber (die
    // bleiben unveraendert fuer "Money Butler direkt am Stand, automatische Uebernahme ohne
    // Rueckfrage") - hier verlangt der Betreiber ausdruecklich eine bewusste Bestaetigung an
    // der Kasse, nicht automatisch. Gleiches Muster, eigene Tabelle (finance_bridge_transfers,
    // siehe db.js Version 23), damit beide Wege sich nie in die Quere kommen koennen.
    if (req.method === 'POST' && url.pathname === '/api/v1/finance-transfer/queue') return this._financeTransferQueue(req, res, body);
    if (req.method === 'GET' && url.pathname === '/api/v1/finance-transfer/pending') return this._financeTransferPending(req, res);
    if (req.method === 'POST' && url.pathname === '/api/v1/finance-transfer/ack') return this._financeTransferAck(req, res, body);
    this._json(res, 404, { error: 'not_found' });
  }

  _health(res) {
    this._json(res, 200, {
      managerId: this.identity.managerId,
      publicKeyFingerprint: this.identity.fingerprint,
      serverTime: new Date().toISOString(),
      status: 'ok',
    });
  }

  // Befund D-05: Credentials/Kopplungstoken bestanden bisher aus einem einzigen Klartextwert,
  // der zugleich Datenbankschlüssel UND Geheimnis war - ein Datenbankabzug hätte sofort
  // nutzbare Bearer-Token geliefert. Jetzt: öffentliche ID (unkritisch, dient nur dem
  // Nachschlagen) + separates Geheimnis, von dem nur ein SHA-256-Hash gespeichert wird. Der an
  // die Kasse ausgegebene Wert ist "id.geheimnis" - die Kasse behandelt das weiterhin als einen
  // einzigen Token-String, der Manager zerlegt ihn intern.
  _issueCredential(deviceInstanceId, registerLabel, ttlMs = 30 * 24 * 3600 * 1000, { unclaimed = false } = {}) {
    const id = newId('cred');
    const secret = newSecretValue();
    const resumeKey = crypto.randomBytes(32).toString('hex');
    const issuedAt = new Date(), expiresAt = new Date(Date.now() + ttlMs);
    this.db.prepare(
      'INSERT INTO credentials (credential_id, secret_hash, device_instance_id, register_label, revoked, issued_at, expires_at, pending_secret, pending_resume_key, claimed, resume_key_hash) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)'
    ).run(id, hashSecret(secret), deviceInstanceId, registerLabel || null, issuedAt.toISOString(), expiresAt.toISOString(), unclaimed ? secret : null, unclaimed ? resumeKey : null, unclaimed ? 0 : 1, hashSecret(resumeKey));
    return { credentialId: `${id}.${secret}`, credentialExpiresAt: expiresAt.toISOString(), resumeKey, row: { credential_id: id } };
  }

  _pair(req, res, body) {
    // Einfacher Ratenschutz: begrenzt wiederholte Versuche von einer Adresse, damit Pairing
    // nicht für Denial-of-Service oder Token-Raten missbraucht wird.
    const addr = req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const attempts = (this._pairAttempts.get(addr) || []).filter((t) => now - t < 60000);
    if (attempts.length >= 10) return this._json(res, 429, { error: 'rate_limited' });
    attempts.push(now); this._pairAttempts.set(addr, attempts);

    // Nutzlast wird VOR dem Verbrauch des Tokens geprüft - ein Request mit gültigem Token aber
    // fehlerhafter Nutzlast darf den Token nicht verbrennen.
    if (!body.deviceInstanceId || typeof body.deviceInstanceId !== 'string') {
      return this._json(res, 400, { error: 'payload_invalid' });
    }
    const row = this.db.prepare('SELECT * FROM pairing_tokens WHERE token = ?').get(body.pairingToken);
    if (!row || row.used || new Date(row.expires_at) < new Date()) {
      return this._json(res, 410, { error: 'pairing_token_invalid' });
    }

    let issued;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      // Token wird atomar und bedingt (WHERE used = 0) verbraucht - schützt zusätzlich gegen
      // gleichzeitige Mehrfachverwendung desselben Tokens durch zwei parallele Anfragen.
      const consumed = this.db.prepare('UPDATE pairing_tokens SET used = 1 WHERE token = ? AND used = 0').run(body.pairingToken);
      if (consumed.changes === 0) { this.db.exec('ROLLBACK'); return this._json(res, 410, { error: 'pairing_token_invalid' }); }
      issued = this._issueCredential(body.deviceInstanceId, body.registerLabel);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      return this._json(res, 500, { error: 'internal_error', message: err.message });
    }

    this._json(res, 200, {
      managerId: this.identity.managerId,
      publicKeyFingerprint: this.identity.fingerprint,
      credentialId: issued.credentialId,
      credentialExpiresAt: issued.credentialExpiresAt,
      resumeKey: issued.resumeKey,
    });
  }

  // Zerlegt den von der Kasse präsentierten Bearer-Wert. Zwei Formate werden unterstützt:
  // - NEU ("id.geheimnis", seit D-05): Geheimnis wird zeitkonstant gegen den gespeicherten Hash
  //   geprüft, der Klartext selbst wird nie abgelegt.
  // - ALT (reine credential_id, aus 2.1 vor D-05): die ID selbst WAR das gesamte Bearer-Geheimnis.
  //   Befund K-01: die Migration ergänzte zwar die neue Spalte, machte aber jedes bestehende
  //   2.1-Credential dadurch sofort ungültig, weil nur noch das neue Format akzeptiert wurde -
  //   das hätte jede bestehende Kopplung beim Update zerstört. Ein Alt-Wert wird jetzt direkt als
  //   credential_id nachgeschlagen und akzeptiert, wenn die Zeile erkennbar noch unmigriert ist
  //   (secret_hash leer) - das ist exakt dieselbe Berechtigungsstärke, die das alte Schema schon
  //   bot (Besitz der ID war der Beweis), keine Abschwächung.
  _authenticate(req) {
    const presented = req.headers['x-kc-credential'] || '';
    const dot = presented.indexOf('.');
    let row, isLegacyFormat = false, claimingLegacyUpgrade = false;
    if (dot < 0) {
      row = this.db.prepare('SELECT * FROM credentials WHERE credential_id = ?').get(presented);
      // Befund G-02: secret_hash darf hier NICHT sofort beim ersten Kontakt gesetzt werden -
      // solange die Aufwertung noch nicht tatsächlich verwendet wurde, muss das alte Bearer-
      // Format weiterhin funktionieren, sonst sperrt eine verlorene Antwort dauerhaft aus.
      if (!row || row.secret_hash) return { ok: false, error: 'credential_invalid' }; // kein Alt-Datensatz (mehr) / bereits final aufgewertet
      isLegacyFormat = true;
    } else {
      const id = presented.slice(0, dot), secret = presented.slice(dot + 1);
      row = this.db.prepare('SELECT * FROM credentials WHERE credential_id = ?').get(id);
      if (!row) return { ok: false, error: 'credential_invalid' };
      if (row.secret_hash && timingSafeStringEqual(hashSecret(secret), row.secret_hash)) {
        // regulärer, bereits abgeschlossener Aufwertungs-/Ausstellungspfad
      } else if (!row.secret_hash && row.legacy_upgrade_secret && timingSafeStringEqual(secret, row.legacy_upgrade_secret)) {
        // Befund G-02: erste erfolgreiche Verwendung der neu ausgegebenen Aufwertung - wird
        // unten final "beansprucht" (secret_hash gesetzt, altes Bearer-Format erlischt danach).
        claimingLegacyUpgrade = true;
      } else {
        return { ok: false, error: 'credential_invalid' };
      }
    }
    if (row.revoked) return { ok: false, error: 'credential_revoked' };
    if (new Date(row.expires_at) < new Date()) return { ok: false, error: 'credential_invalid' };
    if (row.superseded_by) {
      const graceExpired = Date.now() - new Date(row.superseded_at).getTime() > ROTATION_GRACE_MS;
      if (graceExpired) return { ok: false, error: 'credential_invalid' };
    }
    // Befund M-01/G-02: ein Alt-Credential blieb bisher unbegrenzt im schwächeren Format
    // gültig, solange niemand manuell rotierte. Erst NACHDEM feststeht, dass das Credential
    // überhaupt noch gültig ist (nicht widerrufen/abgelaufen), wird bei dieser ersten
    // erfolgreichen Verwendung eine Aufwertung ins neue Format ANGESTOSSEN - aber NICHT sofort
    // final gemacht (secret_hash bleibt vorerst leer). Eine Wiederholung mit demselben alten
    // Credential (z.B. nach verlorener Antwort) liefert dieselbe, bereits vorbereitete
    // Aufwertung unverändert erneut zurück, statt eine neue zu erzeugen oder auszusperren.
    let legacyUpgrade = null;
    if (isLegacyFormat) {
      if (row.legacy_upgrade_secret) {
        legacyUpgrade = { credentialId: `${row.credential_id}.${row.legacy_upgrade_secret}`, resumeKey: row.legacy_upgrade_resume_key };
      } else {
        const freshSecret = newSecretValue();
        const resumeKey = crypto.randomBytes(32).toString('hex');
        this.db.prepare('UPDATE credentials SET legacy_upgrade_secret = ?, legacy_upgrade_resume_key = ? WHERE credential_id = ?')
          .run(freshSecret, resumeKey, row.credential_id);
        legacyUpgrade = { credentialId: `${row.credential_id}.${freshSecret}`, resumeKey };
      }
    }
    // Erste erfolgreiche Verwendung der Aufwertung im neuen Format: jetzt final beanspruchen -
    // ab hier funktioniert das alte Bearer-Format für diese Zeile nicht mehr.
    if (claimingLegacyUpgrade) {
      this.db.prepare('UPDATE credentials SET secret_hash = ?, resume_key_hash = ?, legacy_upgrade_secret = NULL, legacy_upgrade_resume_key = NULL WHERE credential_id = ?')
        .run(hashSecret(row.legacy_upgrade_secret), hashSecret(row.legacy_upgrade_resume_key), row.credential_id);
    }
    // Befund H-01: sobald ein noch "unbeanspruchtes" Nachfolge-Credential (aus einer Rotation)
    // hier zum ersten Mal erfolgreich verwendet wird, gilt es ab sofort als beansprucht - das
    // temporär rückgewinnbare Klartext-Geheimnis wird gelöscht, eine erneute Ausgabe über den
    // Rotationsendpunkt (per altem Credential) ist danach nicht mehr möglich.
    if (!row.claimed) {
      this.db.prepare('UPDATE credentials SET claimed = 1, pending_secret = NULL, pending_resume_key = NULL WHERE credential_id = ?').run(row.credential_id);
    }
    if (row.register_label) { try { req.__kcKasse = String(row.register_label); } catch (e) { /* */ } } // KC-PCM-LIVE-LEDS Stufe 3
    return { ok: true, row, legacyUpgrade };
  }

  _push(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    if (body.deviceInstanceId !== auth.row.device_instance_id) {
      return this._json(res, 403, { error: 'device_identity_mismatch' });
    }
    // Befund B3-M02 (Betriebs-Gate B): Bestätigungen bereits von der Kasse angewendeter
    // Dead-Letter-Aktionen entgegennehmen, damit sie nicht bei jedem weiteren Sync erneut
    // zugestellt werden.
    if (Array.isArray(body.acknowledgedDeadLetterActionIds) && body.acknowledgedDeadLetterActionIds.length) {
      const markApplied = this.db.prepare('UPDATE dead_letter_actions SET applied = 1 WHERE id = ? AND device_instance_id = ?');
      for (const id of body.acknowledgedDeadLetterActionIds) markApplied.run(id, body.deviceInstanceId);
    }
    if (!Array.isArray(body.events)) return this._json(res, 400, { error: 'payload_invalid' });
    const MAX_BATCH = 200;
    if (body.events.length > MAX_BATCH) return this._json(res, 400, { error: 'batch_too_large' });
    // Zeiten, Gutscheine und Abschluesse laufen jetzt ueber DIESEN Kanal (Outbox der Kasse ->
    // Sync), nicht mehr ueber den nur-lokalen Kanal 47392.
    //
    // BEFUND, der dazu gefuehrt hat: die Kasse meldete Zeiten und Gutscheine direkt an
    // http://<host>:47392 - das ist der Loopback-Kanal des Managers, der Fremdzugriffe
    // absichtlich abweist. Auf demselben Rechner ging es, von einem echten Tablet im WLAN kam
    // NIE etwas an (die Kasse behielt die Daten und meldete endlos nach). Ueber den Sync-Kanal
    // gelten dagegen alle bereits abgesicherten Garantien: Wiederholung, Duplikatschutz,
    // Sequenzpruefung - und er funktioniert vom Tablet aus, weil der Kassen-Companion auf dem
    // Tablet selbst laeuft und authentifiziert weiterleitet.
    // 10.09.2026 (Betreiber: "vollstaendiger Gelduebergabe-Weg Money Butler -> Manager ->
    // Kasse"): neuer Typ fuer die zuverlaessige Rueckbestaetigung der Kasse, wenn sie eine vom
    // Manager freigegebene Geldfuellung erfolgreich lokal gebucht hat. Derselbe bewaehrte
    // Meldeweg wie Verkauf/Abschluss/Zeiterfassung/Gutschein - keine neue Datenlogik.
    // 17.12.2026 (KC-KASSE-PERSOENLICH): 'operator_prefs' = persoenliche Kassen-Einstellungen eines Bedieners.
    const ALLOWED_TYPES = new Set(['sale', 'void', 'closing', 'time_clock', 'voucher', 'cash_transfer_confirmed', 'operator_prefs', 'register_log', 'audit_log']); // audit_log: M19 (r197)

    const acknowledged = [], duplicates = [], rejected = [], neueWechselgeldBestaetigungen = [], neueBons = [];
    const insertEvent = this.db.prepare(
      'INSERT INTO received_events (event_id, device_instance_id, sequence_number, type, payload, received_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const findEvent = this.db.prepare('SELECT event_id FROM received_events WHERE event_id = ?');
    const findBySeq = this.db.prepare('SELECT event_id FROM received_events WHERE device_instance_id = ? AND sequence_number = ?');
    const logAnomaly = this.db.prepare(
      'INSERT INTO sequence_anomalies (device_instance_id, event_id, sequence_number, expected_sequence, kind, detected_at) VALUES (?, ?, ?, ?, ?, ?)'
    );

    // Befund D-01 (KRITISCH): zwei getrennte Werte statt einem einzigen Maximum - "höchste
    // jemals gesehene Sequenz" (nur Information) und "höchste LÜCKENLOSE Sequenz" (das ist die
    // einzige Zahl, die anderswo als Bestätigung gilt, siehe _status()). Ein später
    // eintreffendes Ereignis, das eine frühere Lücke schließt, wird jetzt angenommen und die
    // lückenlose Sequenz entsprechend nachgezogen - vorher wäre es fälschlich als "Regression"
    // abgelehnt worden, obwohl es die Lücke gerade heilen sollte.
    const seqRow = this.db.prepare('SELECT highest_seen, highest_contiguous FROM last_acked_sequence WHERE device_instance_id = ?').get(body.deviceInstanceId);
    let highestSeen = seqRow ? seqRow.highest_seen : 0;
    let highestContiguous = seqRow ? seqRow.highest_contiguous : 0;
    const orderedEvents = [...body.events].sort((a, b) => (a.sequenceNumber || 0) - (b.sequenceNumber || 0));

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const ev of orderedEvents) {
        const validId = typeof ev.eventId === 'string' && ev.eventId.length > 0 && ev.eventId.length <= 128;
        const validSeq = Number.isInteger(ev.sequenceNumber) && ev.sequenceNumber > 0 && ev.sequenceNumber < Number.MAX_SAFE_INTEGER;
        const validType = ALLOWED_TYPES.has(ev.type);
        const validPayload = ev.payload === undefined || (typeof ev.payload === 'object' && JSON.stringify(ev.payload).length <= 8192);
        if (!validId || !validSeq || !validType || !validPayload) { rejected.push({ eventId: ev.eventId || null, reason: 'payload_invalid', permanent: true }); continue; }
        if (findEvent.get(ev.eventId)) { duplicates.push(ev.eventId); continue; } // idempotent (A-04)

        // Ist diese Sequenznummer für dieses Gerät bereits durch ein ANDERES Ereignis belegt?
        // Das ist eine echte Regression/ein Konflikt (zwei verschiedene Ereignis-IDs beanspruchen
        // dieselbe Sequenznummer) - nicht bloß "schon gesehen". Wird abgelehnt.
        const existing = findBySeq.get(body.deviceInstanceId, ev.sequenceNumber);
        if (existing) {
          logAnomaly.run(body.deviceInstanceId, ev.eventId, ev.sequenceNumber, highestContiguous + 1, 'sequence_conflict', new Date().toISOString());
          rejected.push({ eventId: ev.eventId, reason: 'sequence_conflict', permanent: true });
          continue;
        }

        if (ev.sequenceNumber > highestSeen + 1) {
          // Lücke oberhalb des bisherigen Maximums: nur protokollieren, nicht ablehnen - das
          // fehlende Ereignis kann noch unterwegs sein und die Lücke später selbst schließen.
          logAnomaly.run(body.deviceInstanceId, ev.eventId, ev.sequenceNumber, highestSeen + 1, 'gap', new Date().toISOString());
        }

        try {
          insertEvent.run(ev.eventId, body.deviceInstanceId, ev.sequenceNumber, ev.type, JSON.stringify(ev.payload || {}), new Date().toISOString());
        } catch (constraintErr) {
          // Letzte Verteidigungslinie: der UNIQUE-Constraint hat etwas abgefangen, das die
          // vorherige Anwendungslogik übersehen hat.
          logAnomaly.run(body.deviceInstanceId, ev.eventId, ev.sequenceNumber, highestContiguous + 1, 'constraint_conflict', new Date().toISOString());
          rejected.push({ eventId: ev.eventId, reason: 'constraint_conflict', permanent: true });
          continue;
        }
        // In die jeweilige Fachtabelle uebernehmen. received_events bleibt die massgebliche
        // Aufzeichnung; die Fachtabellen sind die auswertbare Sicht darauf. Schlaegt die
        // Uebernahme fehl, ist das Ereignis trotzdem sicher gespeichert - die Bestaetigung an
        // die Kasse haengt bewusst NICHT daran, sonst wuerde sie ewig nachmelden.
        try { this._uebernehmeFachereignis(ev); }
        catch (fachFehler) { /* Auswertungssicht ist nachrangig, die Buchung selbst steht */ }
        if (ev.type === 'cash_transfer_confirmed') neueWechselgeldBestaetigungen.push(ev.payload || {}); // KC-KASSE-WECHSELGELD-MELDUNGEN
        if (ev.type === 'sale') neueBons.push(ev.payload || {}); // KICC-F-118: nur neu gespeicherte Ereignisse; nachgereichte Bons (neue Ereigniskennung) erkennt buchung() seit r141
        highestSeen = Math.max(highestSeen, ev.sequenceNumber);
        acknowledged.push(ev.eventId);
      }

      // Lückenlosen Stand nachziehen: so weit vorrücken, wie fortlaufend gespeicherte
      // Sequenznummern existieren - das schließt auch Lücken, die durch dieses oder frühere
      // Ereignisse gerade erst geheilt wurden.
      while (findBySeq.get(body.deviceInstanceId, highestContiguous + 1)) highestContiguous += 1;

      this.db.prepare(
        `INSERT INTO last_acked_sequence (device_instance_id, highest_seen, highest_contiguous) VALUES (?, ?, ?)
         ON CONFLICT(device_instance_id) DO UPDATE SET highest_seen = excluded.highest_seen, highest_contiguous = excluded.highest_contiguous`
      ).run(body.deviceInstanceId, highestSeen, highestContiguous);

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      return this._json(res, 500, { error: 'internal_error', message: err.message });
    }
    // KICC-F-118 KASSE-STATISTIK-AUSLASTUNG: Buchungen je 5-Minuten-Fenster zaehlen (nur die Anzahl, nach Bon-Zeit). Kasse wie bei den
    // Lebenszeichen = Kopplung (KASSE-EINE-KENNUNG), nicht der mitgeschickte Name. Nach dem COMMIT und nachrangig: die Bestaetigung an die
    // Kasse haengt nie daran.
    if (neueBons.length) {
      const kasse = auth.row.register_label || null;
      for (const bon of neueBons) {
        try { this._statistik()?.buchung(kasse || (typeof bon.registerId === 'string' ? bon.registerId.slice(0, 40) : null), bon); } catch (e) { /* nachrangig */ }
      }
    }
    // KC-KASSE-WECHSELGELD-MELDUNGEN: jede NEU gespeicherte Empfangsbestätigung (nicht Wiederholungen) als Meldung „Wechselgeld bestätigt“
    for (const b of neueWechselgeldBestaetigungen) {
      const kasse = String(b.registerId || String(b.transferId || '').split('#')[1] || '').toUpperCase().slice(0, 40);
      const betrag = Number(b.amount);
      if (kasse) this._protokolliereMiniPc('wechselgeld_bestaetigt', kasse, { betrag: Number.isFinite(betrag) ? Math.round(betrag * 100) / 100 : null,
        transferId: String(b.transferId || '').slice(0, 140), businessDate: b.businessDate || null, bestaetigtUm: b.confirmedAt || null });
    }

    if (this._dropNextResponse) { this._dropNextResponse = false; req.socket.destroy(); return; }
    const pendingDeadLetterActions = this.db.prepare(
      'SELECT id, event_id, action, operator_note FROM dead_letter_actions WHERE device_instance_id = ? AND applied = 0'
    ).all(body.deviceInstanceId);
    this._json(res, 200, {
      acknowledged, duplicates, rejected,
      ...(auth.legacyUpgrade ? { credentialUpgrade: auth.legacyUpgrade } : {}),
      ...(pendingDeadLetterActions.length ? { pendingDeadLetterActions } : {}),
    });
  }

  _status(req, res, url) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const deviceInstanceId = url.searchParams.get('deviceInstanceId');
    if (deviceInstanceId !== auth.row.device_instance_id) return this._json(res, 403, { error: 'device_identity_mismatch' });
    const row = this.db.prepare('SELECT highest_seen, highest_contiguous FROM last_acked_sequence WHERE device_instance_id = ?').get(deviceInstanceId);
    // Befund D-01: lastAckedSequence meldet AUSSCHLIESSLICH den lückenlosen Stand, nicht das
    // bloße Maximum - eine offene Lücke darf nach außen nicht als "bestätigt" erscheinen.
    this._json(res, 200, { managerSync: 'verbunden', lastAckedSequence: row ? row.highest_contiguous : 0, highestSeenSequence: row ? row.highest_seen : 0, serverTime: new Date().toISOString(), ...(auth.legacyUpgrade ? { credentialUpgrade: auth.legacyUpgrade } : {}) });
  }

  // Live-Monitor (getrennter Kanal, siehe ausführliche Begründung in der Konzept-Abstimmung mit
  // dem Betreiber): schnell, "fire and forget", KEIN Archiv - Ereignisse werden nur an gerade
  // verbundene PC-Manager-Fenster durchgereicht, nie in einer Datenbank gespeichert. Die
  // eigentliche, zuverlässige Buchung läuft komplett unabhängig über den bestehenden Sync-Kanal
  // weiter - dieser Kanal darf sie niemals verlangsamen oder blockieren.
  _setupLiveMonitor(port = 47392) {
    this._liveMonitorClients = new Set();
    // Befund (echter Browsertest): eine wss://-Verbindung zu einem selbstsignierten Zertifikat
    // lässt ein echter Browser ohne vorherige manuelle Bestätigung nicht zu - anders als meine
    // eigenen Testskripte, die die Zertifikatsprüfung bewusst umgehen können. Genau dasselbe
    // Prinzip wie beim einfachen Kassen-Status-Endpunkt: ein eigener, reiner (nicht-TLS)
    // WebSocket-Server, ausschließlich auf Loopback gebunden - PC Manager und Manager-Companion
    // laufen auf derselben Maschine, keine Verschlüsselung nötig, kein Zertifikatsproblem.
    const http = require('http');
    const plainServer = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost');
      // KC-SEC-FERNBEFEHL-HERKUNFT (r141, F1): EIN Tor fuer alle Wege dieses Kanals (Begruendung in herkunft.js).
      // Fremde Webseiten im Browser des Stand-PCs bekommen weder Antworten noch duerfen sie etwas ausloesen.
      const tor = KassenHerkunft.tor(req, url.pathname);
      if (!tor.ok) {
        res.writeHead(tor.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin' });
        res.end(JSON.stringify({ error: tor.fehler })); return;
      }
      if (req.method === 'OPTIONS' && url.pathname !== '/geraete/neustart-harmlos') return KassenHerkunft.vorabfrage(req, res);
      if (req.method === 'POST' && url.pathname === '/master-data/push') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 2_000_000) req.destroy(); }); // großzügig, aber begrenzt (viele Artikel+Bilder als Text)
        req.on('end', () => { try { this._masterDataPush(req, res, JSON.parse(koerper)); } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); } });
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/master-data/push') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end();
        return;
      }
      // Dienstplan-Bruecke: der PC-Manager (Browser, dort ist die Supabase-Anmeldung vorhanden)
      // holt den Sollplan aus dp2 (kc_dp_plan_published), uebersetzt person_id -> Pseudonym
      // und legt das Ergebnis HIER ab - genau dasselbe Loopback-Muster wie /master-data/push.
      if (req.method === 'POST' && url.pathname === '/dienstplan/push') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 2_000_000) req.destroy(); });
        req.on('end', () => { try { this._dienstplanPush(req, res, JSON.parse(koerper)); } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); } });
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/dienstplan/push') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end();
        return;
      }
      // 28.09.2026 (Befund Geldweg Money Butler -> PC-Manager -> Kasse): der PC-Manager laeuft im
      // normalen Browser und schickte die Geld-Uebergaben an den HTTPS-Kanal 8543. Dort scheiterten
      // sie immer - ohne apiVersion mit 400, und ein normaler Browser vertraut dem selbstsignierten
      // Zertifikat ohnehin nicht. "An Kasse freigeben" zielte schon auf 47392, dort fehlte aber die
      // Route (404). Beide Ablagen laufen jetzt - wie Stammdaten, Dienstplan und Fernbefehle - ueber
      // diesen nur lokal erreichbaren Kanal. Die Handler pruefen die Loopback-Herkunft selbst.
      if (url.pathname === '/api/v1/cash-transfer/queue' || url.pathname === '/api/v1/finance-transfer/queue') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Methods', 'POST');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.writeHead(204); res.end();
          return;
        }
        if (req.method === 'POST') {
          let koerper = '';
          req.on('data', (c) => { koerper += c; if (koerper.length > 16384) req.destroy(); });
          req.on('end', () => {
            let daten;
            try { daten = JSON.parse(koerper || '{}'); } catch (e) { return this._json(res, 400, { error: 'payload_invalid' }); }
            if (url.pathname === '/api/v1/cash-transfer/queue') return this._cashTransferQueue(req, res, daten);
            return this._financeTransferQueue(req, res, daten);
          });
          return;
        }
      }
      if (req.method === 'POST' && url.pathname === '/remote-command/queue') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 4096) req.destroy(); });
        req.on('end', () => {
          try {
            const daten = JSON.parse(koerper);
            if (!daten.registerId || !daten.command) throw new Error('payload_invalid');
            // KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026): „Abschluss als Irrtum kennzeichnen“ kommt über DIESEN, schon freigegebenen
            // Auftragsweg (zu Hause: Fernmodus → Stand-Brücke). Er ist KEIN Befehl an die Kasse: hier als eigener Vermerk gespeichert.
            if (String(daten.command).startsWith('abschluss_vermerk:')) {
              const erg = this._abschlussVermerk(daten.registerId, String(daten.command).slice('abschluss_vermerk:'.length));
              res.writeHead(erg.ok ? 200 : (erg.status || 400), { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(erg.ok ? { eingereiht: true, vermerk: erg.vermerk } : { error: erg.error }));
              return;
            }
            this.db.prepare('INSERT INTO remote_commands (register_id, command, created_at) VALUES (?, ?, ?)')
              .run(daten.registerId, daten.command, new Date().toISOString());
            // KC-KASSE-NACHRICHT: Nachricht an eine Kasse auch in Live-Monitor/Protokoll („gesendet“; gelesen meldet die Kasse selbst)
            if (String(daten.command).startsWith('nachricht:')) {
              let n = {}; try { n = JSON.parse(String(daten.command).slice(10)) || {}; } catch (e) { n = {}; }
              // KC-KASSE-MITGLIEDER-NACHRICHT (11.12.2026): persönliche Nachricht (Feld „an“) OHNE Text ins Protokoll – das Protokoll sehen
              // auch Live-Monitor und Club-App „Kassen live“; dort steht nur, dass und an wie viele sie ging.
              this._protokolliereMiniPc('nachricht_gesendet', String(daten.registerId).toUpperCase().slice(0, 40), n.an && typeof n.an === 'object'
                ? { nachrichtId: String(n.id || '').slice(0, 60), persoenlich: true, empfaenger: n.an.alle === true ? 'alle'
                  : String((Array.isArray(n.an.nr) ? n.an.nr.length : 0) + (Array.isArray(n.an.ps) ? n.an.ps.length : 0)) }
                : { nachrichtId: String(n.id || '').slice(0, 60), text: String(n.text || '').slice(0, 200) });
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ eingereiht: true }));
          } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); }
        });
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/remote-command/queue') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end();
        return;
      }
      if (req.method === 'GET' && url.pathname === '/sold-out-status-alle') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare('SELECT article_id, sold_out, updated_at, updated_by_register FROM sold_out_status WHERE sold_out = 1').all();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ausverkauft: zeilen.map((z) => ({ articleId: z.article_id, updatedAt: z.updated_at, updatedBy: z.updated_by_register })) }));
        return;
      }
      // Verbindungsübersicht: welche Kassen sind gekoppelt und wann kam zuletzt etwas an?
      //
      // BEFUND aus dem Betrieb: die Kassen-LEDs im Manager wurden erst gruen, wenn eine Kasse
      // ein EREIGNIS meldete - also praktisch erst nach dem ersten Verkauf. Bis dahin stand
      // dort "Noch nie verbunden", obwohl die Kasse laengst angemeldet war. Eine
      // Verbindungsanzeige, die in Wahrheit den letzten Umsatz zeigt, ist irrefuehrend:
      // am Markttag steht jemand davor und weiss nicht, ob die Kasse angebunden ist.
      // Dieser Endpunkt liefert den Kopplungszustand unabhaengig von Verkaeufen.
      if (req.method === 'GET' && url.pathname === '/kassen-verbindungen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare(`
          SELECT credential_id, device_instance_id, register_label, revoked, issued_at, expires_at
          FROM credentials ORDER BY issued_at DESC
        `).all();
        // Letzte Meldung je Kasse aus dem Ereignisprotokoll - fuer "zuletzt gesehen".
        // KC-KASSE-WECHSELGELD-MELDUNGEN: die vom Mini-PC selbst erzeugten Wechselgeld-/Nachricht-Meldungen zaehlen nicht als Meldung der Kasse.
        let letzte = [];
        try {
          letzte = this.db.prepare(`
            SELECT register_id, MAX(received_at) AS zuletzt FROM live_event_log
            WHERE type NOT IN ('wechselgeld_geschickt', 'wechselgeld_bestaetigt', 'nachricht_gesendet') GROUP BY register_id
          `).all();
        } catch (e) { /* Protokoll evtl. leer - dann gibt es nur den Kopplungszustand */ }
        const zuletztNach = Object.fromEntries(letzte.map((z) => [z.register_id, z.zuletzt]));
        const jetzt = Date.now();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          managerLaeuft: true,
          abgefragtUm: new Date().toISOString(),
          // KASSE-LEBENSZEICHEN (05.12.2026): "zuletztGemeldet" oben kommt aus dem Ereignisprotokoll, also ohne Lebenszeichen.
          // Hier, wann der Dienst jede Kasse wirklich zuletzt gehoert hat und ob sie im Standby ist (je registerId). Steht in
          // dieser Uebersicht, weil die Stand-Bruecke sie ohnehin alle 30 s spiegelt - so stimmt es auch im Fernmodus zu Hause.
          lebenszeichen: this._kassenLebenszeichen(jetzt).kassen,
          kassen: zeilen.filter((z) => !z.revoked).map((z) => {
            const kasse = z.register_label || z.device_instance_id;
            const zuletzt = zuletztNach[kasse] || null;
            const alterSek = zuletzt ? Math.round((jetzt - new Date(zuletzt).getTime()) / 1000) : null;
            return {
              kasse,
              gekoppelt: true,                  // Schluessel vorhanden und nicht zurueckgezogen
              gekoppeltSeit: z.issued_at,
              zuletztGemeldet: zuletzt,
              zuletztGemeldetVorSek: alterSek,
              // KASSE-AKKU-LIVE: Akkustand aus dem letzten Lebenszeichen (gemeldetUm = Uhr des Mini-PCs)
              akku: this._akkuFuer(z.credential_id),
              // "verbunden" heisst hier: gekoppelt. Ob gerade Daten fliessen, sagt zuletztGemeldet.
              zustand: alterSek === null ? 'gekoppelt_ohne_meldung'
                     : alterSek < 90 ? 'aktiv'
                     : 'gekoppelt_still',
            };
          }),
        }));
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/kassen-verbindungen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.writeHead(204); res.end(); return;
      }
      // KC-PCM-LIVE-LEDS Stufe 2 (06.12.2026): Geräte am Stand für die Geräte-Leiste im PC-Manager – nur Technik, keine Inhalte.
      //   fernseher:      Wächter-Zustand + letzte Abfrage des Fernsehers (vom Startprozess, run-manager-service.js)
      //   kassenGesperrt: Kassen, deren Kopplung vollständig widerrufen ist ("Gerät verloren") - Wartung, nicht "nicht gekoppelt"
      if (req.method === 'GET' && url.pathname === '/stand-geraete') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(this.standGeraete()));
        return;
      }
      // KC-PCM-LED-DETAILS Stufe 2: Neustart-Knöpfe im Infofenster (feste Aktionsliste, geraete-neustart.js). Nur vom PC selbst und
      // nur mit eigenem Kopf X-KC-Aktion (erzwingt bei fremden Webseiten eine Vorabfrage, die nur für den PC selbst erlaubt wird).
      // KC-PCM-LED-DETAILS Stufe 3: Auftrag von zu Hause (über die Stand-Brücke, die auf demselben PC läuft). Nur Loopback und
      // ohne Origin – ein Browser schickt bei POST immer einen Origin-Kopf, kann diesen Weg also nicht nutzen. Nur harmlose Aktionen.
      if (url.pathname === '/geraete/neustart-harmlos') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        const json = (status, o) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
        if (!isLoopback || req.headers.origin) return json(403, { error: 'nur_stand_bruecke' });
        if (req.method !== 'POST') return json(405, { error: 'nur_post' });
        if (!this.geraeteNeustart) return json(503, { error: 'neustart_nicht_bereit' });
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 2048) req.destroy(); });
        req.on('end', async () => {
          let d = {};
          try { d = JSON.parse(koerper || '{}') || {}; } catch (e) { return json(400, { error: 'json_ungueltig' }); }
          const erg = await this.geraeteNeustart.ausfuehren({ aktion: String(d.aktion || ''), ziel: d.ziel == null ? null : String(d.ziel), von: 'zuhause', nurHarmlos: true });
          json(erg.status || (erg.ok ? 200 : 409), erg);
        });
        return;
      }
      if (url.pathname === '/geraete/neustart' || url.pathname === '/geraete/neustart-protokoll') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        const herkunft = req.headers.origin;
        const herkunftOk = !herkunft || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(herkunft);
        if (herkunft && herkunftOk) res.setHeader('Access-Control-Allow-Origin', herkunft);
        const json = (status, o) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
        if (!isLoopback || !herkunftOk) return json(403, { error: 'nur_am_pc_selbst' });
        if (req.method === 'OPTIONS') {
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-KC-Aktion');
          res.writeHead(204); res.end(); return;
        }
        if (!this.geraeteNeustart) return json(503, { error: 'neustart_nicht_bereit' });
        if (req.method === 'GET' && url.pathname === '/geraete/neustart-protokoll') {
          return json(200, { abgefragtUm: new Date().toISOString(), eintraege: this.geraeteNeustart.protokoll(Number(url.searchParams.get('limit')) || 30) });
        }
        if (req.method === 'POST' && url.pathname === '/geraete/neustart') {
          if (req.headers['x-kc-aktion'] !== '1') return json(403, { error: 'herkunft_abgelehnt' });
          let koerper = '';
          req.on('data', (c) => { koerper += c; if (koerper.length > 2048) req.destroy(); });
          req.on('end', async () => {
            let d = {};
            try { d = JSON.parse(koerper || '{}') || {}; } catch (e) { return json(400, { error: 'json_ungueltig' }); }
            const erg = await this.geraeteNeustart.ausfuehren({ aktion: String(d.aktion || ''), ziel: d.ziel == null ? null : String(d.ziel), von: 'stand' });
            json(erg.status || (erg.ok ? 200 : 409), erg);
          });
          return;
        }
        return json(405, { error: 'methode_nicht_erlaubt' });
      }
      if (req.method === 'OPTIONS' && url.pathname === '/stand-geraete') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.writeHead(204); res.end(); return;
      }
      // Bestätigte Finance-Bridge-Geldübergaben für den lokalen PC-Manager.
      // Nur bereits zuverlässig aus der Kassen-Outbox empfangene Ereignisse werden geliefert.
      if (req.method === 'GET' && url.pathname === '/cash-transfer-confirmations') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        const seit = url.searchParams.get('since');
        const zeilen = seit
          ? this.db.prepare(`SELECT event_id, device_instance_id, payload, received_at FROM received_events WHERE type = 'cash_transfer_confirmed' AND received_at > ? ORDER BY received_at ASC`).all(seit)
          : this.db.prepare(`SELECT event_id, device_instance_id, payload, received_at FROM received_events WHERE type = 'cash_transfer_confirmed' ORDER BY received_at ASC LIMIT 200`).all();
        const bestaetigungen = [];
        for (const z of zeilen) {
          try { bestaetigungen.push({ eventId:z.event_id, deviceInstanceId:z.device_instance_id, receivedAt:z.received_at, ...JSON.parse(z.payload) }); }
          catch (e) { /* einzelnen defekten Datensatz überspringen */ }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ bestaetigungen, anzahl:bestaetigungen.length, abgefragtUm:new Date().toISOString() }));
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/cash-transfer-confirmations') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.writeHead(204); res.end(); return;
      }
      // 10.09.2026 (Betreiber: "wenn die Daten schon da sind, können sie ja auch direkt
      // angezeigt werden, am besten auch ein Knopf um die Daten manuell zu holen"): Verkäufe
      // kommen über den zuverlässigen Sync-Kanal schon lange sicher hier an (received_events)
      // - landeten bisher aber nur als Rohdatensatz, ohne dass der PC-Manager sie je abgeholt
      // hätte. Dieser Endpunkt liefert sie aus, damit der Manager sie ins Dashboard übernehmen
      // kann. "seit" (optional, ISO-Zeit) für schlankes, wiederholtes Abholen - nur neu
      // Angekommenes, nicht jedes Mal alles.
      if (req.method === 'GET' && url.pathname === '/verkaeufe-abholen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const seit = url.searchParams.get('seit');
        const zeilen = seit
          ? this.db.prepare(`SELECT event_id, device_instance_id, payload, received_at FROM received_events WHERE type = 'sale' AND received_at > ? ORDER BY received_at ASC`).all(seit)
          : this.db.prepare(`SELECT event_id, device_instance_id, payload, received_at FROM received_events WHERE type = 'sale' ORDER BY received_at ASC`).all();
        const verkaeufe = [];
        for (const z of zeilen) {
          try { verkaeufe.push(JSON.parse(z.payload)); } catch (e) { /* einzelner defekter Datensatz - Rest bleibt nutzbar */ }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ verkaeufe, anzahl: verkaeufe.length, abgefragtUm: new Date().toISOString() }));
        return;
      }
      // KC-PCM-BARGELD-TAGESSTAND: Trinkgeld und Entnahmen je Kasse und Markttag (Summen) - für Live-Monitor, Stand-Brücke, Club-App.
      if (req.method === 'GET' && url.pathname === '/bargeld/tagesstand') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const ab = new Date(Date.now() - (BARGELD_TAGE + 2) * 86400000).toISOString();
        const zeilen = this.db.prepare(`SELECT payload FROM received_events WHERE type = 'sale' AND received_at > ? AND payload LIKE '%"kcArt":%'`).all(ab);
        const payloads = [];
        for (const z of zeilen) { try { payloads.push(JSON.parse(z.payload)); } catch (e) { /* defekt - Rest bleibt nutzbar */ } }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(bargeldTagesstand(payloads)));
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/verkaeufe-abholen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.writeHead(204); res.end(); return;
      }
      // 10.09.2026 (Finance Bridge): Rueckbestaetigungen der Kassen abholen - dieselbe
      // received_events-Tabelle, derselbe bewaehrte Weg wie /verkaeufe-abholen, nur type =
      // 'cash_transfer_confirmed'. Der Manager nutzt das, um die zentrale Finance Bridge
      // (Supabase) auf "handed_to_register" zu setzen, sobald eine Kasse wirklich bestaetigt hat.
      if (req.method === 'GET' && url.pathname === '/gelduebergaben-bestaetigungen-abholen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const seit = url.searchParams.get('seit');
        const zeilen = seit
          ? this.db.prepare(`SELECT event_id, payload, received_at FROM received_events WHERE type = 'cash_transfer_confirmed' AND received_at > ? ORDER BY received_at ASC`).all(seit)
          : this.db.prepare(`SELECT event_id, payload, received_at FROM received_events WHERE type = 'cash_transfer_confirmed' ORDER BY received_at ASC`).all();
        const bestaetigungen = [];
        for (const z of zeilen) {
          try { bestaetigungen.push(JSON.parse(z.payload)); } catch (e) { /* einzelner defekter Datensatz - Rest bleibt nutzbar */ }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ bestaetigungen, anzahl: bestaetigungen.length, abgefragtUm: new Date().toISOString() }));
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/gelduebergaben-bestaetigungen-abholen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.writeHead(204); res.end(); return;
      }
      // --- Zentrale KC-Datenhaltung -------------------------------------------------------
      // Der Manager stößt an, der Companion führt aus. Der Dienstschlüssel bleibt auf diesem
      // Rechner und geht nie in den Browser.
      if (url.pathname.startsWith('/zentral/')) {
        // KC-SEC-ZENTRAL-HERKUNFT (17.12.2026): bisher bekam JEDE im Browser dieses PCs offene Webseite die Antworten
        // (Herkunft wurde ungeprueft zurueckgespiegelt) - darunter die Personenliste.
        // r143 (PRUEFUNG_FUENF H2): seitdem steht /zentral/* unter dem F1-Tor oben (KassenHerkunft.tor): nur Seiten
        // dieses PCs (127.0.0.1/localhost/[::1], beliebiger Port) oder Aufrufe ohne Browser-Herkunft; "null" (Sandbox-
        // Rahmen einer fremden Seite) ist fremd; Schreiben nur mit X-KC-Aktion: 1 und JSON; Vorabfrage ueber vorabfrage().
        // Hier bleibt nur die Freigabe der Antwort fuer die gepruefte Herkunft (doppelt gesichert ueber amPc).
        const zHerkunft = req.headers.origin;
        if (zHerkunft !== undefined && !KassenHerkunft.amPc(zHerkunft)) {
          res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin' });
          res.end(JSON.stringify({ fehler: 'nur_am_pc_selbst' })); return;
        }
        if (zHerkunft) { res.setHeader('Access-Control-Allow-Origin', zHerkunft); res.setHeader('Vary', 'Origin'); }
        const zentral = require('./zentral-sync.js');
        const konfig = zentral.ladeKonfig();
        const orgId = (konfig && konfig.orgId) || 'KC_WERNE';
        const antworte = (code, daten) => { res.writeHead(code, {'Content-Type':'application/json'}); res.end(JSON.stringify(daten)); };

        if (req.method === 'GET' && url.pathname === '/zentral/zustand') {
          zentral.zustand(orgId).then((z) => antworte(200, z))
            .catch((e) => antworte(200, {eingerichtet: !!konfig, fehler: e.message}));
          return;
        }
        if (req.method === 'GET' && url.pathname === '/zentral/personen') {
          zentral.personenHolen(orgId).then((p) => antworte(200, {personen: p}))
            .catch((e) => antworte(502, {fehler: e.message}));
          return;
        }
        if (req.method === 'POST' && (url.pathname === '/zentral/zeiten' || url.pathname === '/zentral/pseudonyme')) {
          let koerper = '';
          req.on('data', (c) => { koerper += c; if (koerper.length > 4 * 1024 * 1024) req.destroy(); });
          req.on('end', () => {
            let daten; try { daten = JSON.parse(koerper); } catch (e) { return antworte(400, {fehler: 'payload_invalid'}); }
            const aufgabe = url.pathname === '/zentral/zeiten'
              ? zentral.zeitenMelden(orgId, daten.ereignisse || [])
              : zentral.pseudonymeSchreiben(orgId, daten.pseudonyme || {});
            aufgabe.then((r) => antworte(200, {ok: true, ...r}))
                   .catch((e) => antworte(502, {fehler: e.message}));
          });
          return;
        }
        antworte(404, {fehler: 'unbekannt'});
        return;
      }

      // Gutscheine von den Kassen entgegennehmen.
      // Wie bei den Arbeitszeiten: die Kasse BEHAELT ihre Gutscheine und meldet sie nur -
      // dadurch liegen sie an zwei Stellen und ein Ausfall kostet kein Guthaben.
      if (req.method === 'OPTIONS' && url.pathname === '/gutscheine/melden') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/gutscheine/melden') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 512 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const daten = JSON.parse(koerper);
            const liste = Array.isArray(daten.gutscheine) ? daten.gutscheine : [];
            const jetzt = new Date().toISOString();
            const nummerVerbraucht = this.db.prepare(
              "UPDATE voucher_numbers SET used = 1, used_at = ? WHERE code = ? AND used = 0");
            // Signatur pruefen, aber NIEMALS deswegen eine Meldung verwerfen: hinter jedem
            // Restwert steht Geld, das ein Gast bezahlt hat. Ein auffaelliger Gutschein soll
            // im Manager sichtbar sein, nicht verschwinden. Ohne Signatur (alte GS-Nummern
            // aus der Zeit vor der Umstellung) bleibt das Feld leer statt "falsch".
            const signaturBewerten = (g) => {
              if (!g.qr) return null;
              return gutscheinSignatur.pruefe(this.db, g.qr).gueltig ? 1 : 0;
            };
            const angekommen = [];
            this.db.exec('BEGIN IMMEDIATE');
            try {
              for (const g of liste) {
                if (!g || !g.code || typeof g.amount !== 'number') continue;
                if (g.training === true) continue;   // Übungsgutscheine sind kein Geld (KC-GUTSCHEIN-ALLE-KASSEN)
                this._gutscheinZusammenfuehren(g, jetzt, signaturBewerten(g));
                nummerVerbraucht.run(jetzt, String(g.code));
                angekommen.push(String(g.code));
              }
              this.db.exec('COMMIT');
            } catch (fehler) { try { this.db.exec('ROLLBACK'); } catch (e) {} throw fehler; }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, angekommen, gesamt: angekommen.length }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'payload_invalid' }));
          }
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/gutscheine/abfrage') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const g = this._gutscheinLesen(url.searchParams.get('code'));
        res.writeHead(g ? 200 : 404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(g ? { gutschein: g } : { error: 'not_found' }));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/gutscheine/liste') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare(`
          SELECT code, kind, amount, balance, issued_at, expires_at, issued_by_register, redemptions, updated_at, signature_ok
          FROM vouchers ORDER BY issued_at DESC LIMIT 5000
        `).all();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ gutscheine: zeilen.map((z) => ({
          code: z.code, kind: z.kind, amount: z.amount, balance: z.balance,
          issuedAt: z.issued_at, expiresAt: z.expires_at, registerId: z.issued_by_register,
          redemptions: JSON.parse(z.redemptions || '[]'), updatedAt: z.updated_at,
          // null = aus der Zeit vor der Umstellung, nicht bewertbar. 0 = auffaellig.
          signaturGeprueft: z.signature_ok,
        })) }));
        return;
      }
      // Arbeitszeiten von den Kassen entgegennehmen.
      //
      // GRUNDSATZ: Stunden duerfen nicht verloren gehen. Die Kasse meldet ihre Buchungen
      // laufend hierher und BEHAELT sie trotzdem. Sie bekommt zurueck, welche Buchungen
      // angekommen sind, und merkt sich das - geloescht wird auf der Kasse nichts.
      // Dieselbe Buchung darf beliebig oft gemeldet werden: der Schluessel ist die
      // Ereigniskennung, doppelte Meldungen landen nur einmal in der Tabelle. Damit ist es
      // ungefaehrlich, wenn eine Bestaetigung unterwegs verloren geht.
      if (req.method === 'OPTIONS' && url.pathname === '/zeiterfassung/melden') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/zeiterfassung/melden') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 512 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const daten = JSON.parse(koerper);
            const ereignisse = Array.isArray(daten.ereignisse) ? daten.ereignisse : [];
            const jetzt = new Date().toISOString();
            const einfuegen = this.db.prepare(`
              INSERT INTO time_clock_events
                (event_id, person_id, member_no, person_type, kind, recorded_at, effective_at,
                 register_id, event_name, source, correction_reason, shift_reason, voided_at, received_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(event_id) DO UPDATE SET
                member_no=COALESCE(excluded.member_no,time_clock_events.member_no), effective_at=excluded.effective_at, correction_reason=excluded.correction_reason,
                shift_reason=excluded.shift_reason, voided_at=excluded.voided_at
            `);
            const angekommen = [];
            this.db.exec('BEGIN IMMEDIATE');
            try {
              for (const e of ereignisse) {
                if (!e || !e.id || !e.personId || !e.kind || !e.effectiveAt) continue;
                if (e.training === true) { angekommen.push(String(e.id)); continue; }   // KC-STEMPELN-UEBUNG-GETRENNT (r184): keine Arbeitszeit
                einfuegen.run(String(e.id), String(e.personId), e.credential || null, e.personType || null, String(e.kind),
                  String(e.recordedAt || e.effectiveAt), String(e.effectiveAt),
                  e.registerId || null, e.eventId || null, e.source || null,
                  e.correctionReason || null, e.shiftReason || null, e.voidedAt || null, jetzt);
                angekommen.push(String(e.id));
              }
              this.db.exec('COMMIT');
            } catch (fehler) {
              try { this.db.exec('ROLLBACK'); } catch (e2) { /* nichts zu verwerfen */ }
              throw fehler;
            }
            if (angekommen.length) this._stempelBald();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, angekommen, gesamt: angekommen.length }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'payload_invalid' }));
          }
        });
        return;
      }
      // Bargeldübergabe zur Auswertung melden (QR-Weg: der PC-Manager erzeugt den Code selbst,
      // der Manager-Dienst bekommt davon sonst nichts mit).
      if (req.method === 'OPTIONS' && url.pathname === '/bargeld/uebergabe') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/bargeld/uebergabe') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 64 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const daten = JSON.parse(koerper);
            const ok = this._protokolliereUebergabe(daten.uebergabe || daten.payload || daten, daten.quelle || 'qr');
            res.writeHead(ok ? 200 : 400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(ok ? { ok: true } : { error: 'payload_invalid' }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'payload_invalid' }));
          }
        });
        return;
      }
      // Alle protokollierten Übergaben lesen (Statistikseite im Manager und im Money Butler).
      if (req.method === 'GET' && url.pathname === '/bargeld/uebergaben') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare(`
          SELECT transfer_id, register_id, type, effective_date, created_at, source,
                 total, loose_total, roll_total, breakdown, loose_breakdown, coin_rolls, note
          FROM cash_transfer_log ORDER BY created_at DESC LIMIT 2000
        `).all();
        const json = (t) => { try { return JSON.parse(t || '{}'); } catch (e) { return {}; } };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ uebergaben: zeilen.map((z) => ({
          transferId: z.transfer_id, registerId: z.register_id, type: z.type,
          effectiveDate: z.effective_date, time: z.created_at, source: z.source,
          total: z.total, looseTotal: z.loose_total, rollTotal: z.roll_total,
          breakdown: json(z.breakdown), looseBreakdown: json(z.loose_breakdown),
          coinRolls: json(z.coin_rolls), note: z.note,
        })) }));
        return;
      }
      // Uebergabeprotokoll der Geldkassette melden (Weg 1: der Money Butler meldet beim
      // Erzeugen; Weg 2 ist das Nachtragen per Beleg-QR aus dem PC-Manager - beide landen hier).
      if (req.method === 'OPTIONS' && url.pathname === '/bargeld/protokoll') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/bargeld/protokoll') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 64 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const daten = JSON.parse(koerper);
            const ok = this._protokolliereBeleg(daten.beleg || daten.payload || daten, daten.quelle || 'qr');
            res.writeHead(ok ? 200 : 400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(ok ? { ok: true } : { error: 'beleg_invalid' }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'beleg_invalid' }));
          }
        });
        return;
      }
      // Alle Uebergabeprotokolle lesen (Archiv im PC-Manager).
      if (req.method === 'GET' && url.pathname === '/bargeld/protokolle') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare(`
          SELECT payload, received_at, source FROM cash_protocol_log
          ORDER BY created_at DESC LIMIT 1000
        `).all();
        const protokolle = [];
        for (const z of zeilen) {
          try {
            const beleg = JSON.parse(z.payload);
            beleg.empfangen = z.received_at; beleg.quelle = z.source;
            protokolle.push(beleg);
          } catch (e) { /* eine unlesbare Zeile darf nicht das ganze Archiv blockieren */ }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ protokolle }));
        return;
      }
      // Gemeldete Arbeitszeiten abrufen (fuer die Anzeige im Manager und die Weitergabe).
      // Datenschluessel einer Kasse hinterlegen (der PC-Manager erzeugt die Security Card).
      if (req.method === 'OPTIONS' && url.pathname === '/kassen/datenschluessel') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/kassen/datenschluessel') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 16 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const d = JSON.parse(koerper);
            if (!d.registerId || !d.dataKey || !d.cardKey) throw new Error('unvollstaendig');
            const jetzt = new Date().toISOString();
            this.db.prepare(`
              INSERT INTO register_data_keys (register_id, data_key, card_key, ausgabe, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(register_id) DO UPDATE SET data_key=excluded.data_key, card_key=excluded.card_key,
                ausgabe=excluded.ausgabe, updated_at=excluded.updated_at
            `).run(String(d.registerId), String(d.dataKey), String(d.cardKey), Number(d.ausgabe || 1), jetzt, jetzt);
            res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' }));
          }
        });
        return;
      }
      // Kopplung einer Kasse widerrufen - der wirksame Schritt bei Diebstahl.
      //
      // Anders als Sperre und Löschbefehl braucht das GERAET dafür nicht erreichbar zu sein:
      // ab hier wird jede Anfrage von ihm abgewiesen, es bekommt weder Schlüssel noch
      // Stammdaten, und seine Meldungen werden nicht mehr angenommen.
      if (req.method === 'OPTIONS' && url.pathname === '/kassen/kopplung-widerrufen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end(); return;
      }
      if (req.method === 'POST' && url.pathname === '/kassen/kopplung-widerrufen') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 8 * 1024) req.destroy(); });
        req.on('end', () => {
          try {
            const d = JSON.parse(koerper);
            if (!d.registerId) throw new Error('registerId fehlt');
            const betroffen = this.db.prepare('SELECT credential_id, device_instance_id FROM credentials WHERE LOWER(register_label) = LOWER(?) AND revoked = 0').all(String(d.registerId));
            this.db.prepare('UPDATE credentials SET revoked = 1 WHERE LOWER(register_label) = LOWER(?)').run(String(d.registerId));
            betroffen.forEach((z) => this._writeAuditLog('revoke_lost_device', z.device_instance_id, addr, 'ok'));
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, widerrufen: betroffen.length }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'payload_invalid' }));
          }
        });
        return;
      }
      // Startprotokoll der Kassen: wer sich wann und auf welchem Weg angemeldet hat.
      //
      // Der Live-Monitor zeigt nur den Moment. Für die Frage "war Kasse 2 heute früh überhaupt
      // an?" braucht es den Verlauf - der liegt bereits im Live-Protokoll, hier nur gefiltert.
      if (req.method === 'GET' && url.pathname === '/kassen/startprotokoll') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare(`
          SELECT register_id, payload, received_at FROM live_event_log
          WHERE type = 'kasse_start' ORDER BY received_at DESC LIMIT 300
        `).all();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ starts: zeilen.map((z) => {
          let p = {};
          try { p = JSON.parse(z.payload) || {}; } catch (e) { p = {}; }
          return { registerId: z.register_id || p.registerId || null, zeit: z.received_at,
                   gemeldeteZeit: p.zeit || null, freigabe: p.freigabe || null, geraet: p.geraet || null };
        }) }));
        return;
      }
      // KC-KASSENPROTOKOLL: Protokoll der Kassen-Meldungen für den PC-Manager. Lesen wie /abschluesse/liste (auch für den
      // Spiegel der Stand-Brücke); Löschen nur vom Stand-PC selbst, aus lokal geladener Seite und mit Bestätigung.
      if (req.method === 'GET' && (url.pathname === '/kassenprotokoll/liste' || url.pathname === '/kassenprotokoll/spiegel')) {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        try {
          const kp = require('./kassenprotokoll');
          if (url.pathname === '/kassenprotokoll/spiegel') return this._json(res, 200, kp.spiegel(this.db));
          const q = url.searchParams;
          return this._json(res, 200, kp.liste(this.db, { von: q.get('von'), bis: q.get('bis'), kasse: q.get('kasse'), bediener: q.get('bediener'), typ: q.get('typ'), kat: q.get('kat'), suche: q.get('suche'), limit: q.get('limit') }));
        } catch (e) { return this._json(res, 500, { error: 'lesen_fehlgeschlagen' }); }
      }
      // KC-PROTOKOLL-LUECKENLOS (M19, r197): nummeriertes Änderungsprotokoll je Gerät mit Prüfergebnis. Nur Lesen und das Zurückspielen
      // aus einer Vollsicherung (nimmt nur Einträge mit stimmender Prüfsumme an, ändert und löscht nichts).
      if (url.pathname.startsWith('/audit-protokoll/')) {
        const lokal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
        const origin = req.headers.origin;
        let herkunftOk = !origin || origin === 'null';
        try { const o = new URL(origin); herkunftOk = ['http:', 'https:'].includes(o.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(o.hostname); } catch (_) { /* kein Origin */ }
        if (!lokal || !herkunftOk) return this._json(res, 403, { error: 'loopback_only' });
        if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
        if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET, POST'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.writeHead(204); res.end(); return; }
        const ap = require('./audit-protokoll'), q = url.searchParams;
        try {
          if (req.method === 'GET' && url.pathname === '/audit-protokoll/stand') return this._json(res, 200, ap.stand(this.db));
          if (req.method === 'GET' && url.pathname === '/audit-protokoll/liste') return this._json(res, 200, ap.liste(this.db, { von: q.get('von'), bis: q.get('bis'), kasse: q.get('kasse'), suche: q.get('suche'), limit: q.get('limit') }));
          if (req.method === 'GET' && url.pathname === '/audit-protokoll/export') return this._json(res, 200, ap.exportieren(this.db, { ab: q.get('ab'), limit: q.get('limit') }));
        } catch (e) { return this._json(res, 500, { error: 'lesen_fehlgeschlagen' }); }
        if (req.method !== 'POST' || url.pathname !== '/audit-protokoll/zurueckspielen') return this._json(res, 404, { error: 'not_found' });
        const teile = []; let gross = 0;
        req.on('data', (c) => { gross += c.length; if (gross > 4 * 1024 * 1024) req.destroy(); else teile.push(c); });
        req.on('end', () => {
          let daten;
          try { daten = JSON.parse(Buffer.concat(teile).toString('utf8') || '{}'); } catch (e) { return this._json(res, 400, { error: 'payload_invalid' }); }
          try { return this._json(res, 200, ap.zurueckspielen(this.db, daten)); } catch (e) { return this._json(res, 500, { error: 'schreiben_fehlgeschlagen' }); }
        });
        return;
      }
      if (url.pathname === '/kassenprotokoll/alt-loeschen') {
        const lokal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
        const origin = req.headers.origin;
        let herkunftOk = !origin || origin === 'null';
        try { const o = new URL(origin); herkunftOk = ['http:', 'https:'].includes(o.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(o.hostname); } catch (_) { /* kein Origin */ }
        if (!lokal || !herkunftOk) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
        if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'POST'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.writeHead(204); res.end(); return; }
        if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 4096) req.destroy(); });
        req.on('end', () => {
          let daten;
          try { daten = JSON.parse(koerper || '{}'); } catch (e) { return this._json(res, 400, { error: 'payload_invalid' }); }
          try { const erg = require('./kassenprotokoll').altLoeschen(this.db, daten); return this._json(res, erg.ok ? 200 : 400, erg); }
          catch (e) { return this._json(res, 500, { error: 'loeschen_fehlgeschlagen' }); }
        });
        return;
      }
      // KC-KASSE-PERSOENLICH-MANAGER: persoenliche Einstellungen der Bediener im PC-Manager ansehen und setzen.
      // Nur vom Stand-PC selbst und nur aus einer lokal geladenen Seite (wie /zeiterfassung/cloud-senden).
      if (url.pathname === '/bediener-einstellungen/liste' || url.pathname === '/bediener-einstellungen/setzen') {
        const lokal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
        const origin = req.headers.origin;
        let herkunftOk = !origin || origin === 'null';
        try { const o = new URL(origin); herkunftOk = ['http:', 'https:'].includes(o.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(o.hostname); } catch (_) { /* kein Origin */ }
        if (!lokal || !herkunftOk) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
        const be = require('./bediener-einstellungen');
        if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET, POST'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.writeHead(204); res.end(); return; }
        if (req.method === 'GET' && url.pathname === '/bediener-einstellungen/liste') {
          try { return this._json(res, 200, { ok: true, bediener: be.uebersicht(this.db), stand: new Date().toISOString() }); }
          catch (e) { return this._json(res, 500, { error: 'lesen_fehlgeschlagen' }); }
        }
        if (req.method === 'POST' && url.pathname === '/bediener-einstellungen/setzen') {
          let koerper = '';
          req.on('data', (c) => { koerper += c; if (koerper.length > 262144) req.destroy(); });
          req.on('end', () => {
            let daten;
            try { daten = JSON.parse(koerper || '{}'); } catch (e) { return this._json(res, 400, { error: 'payload_invalid' }); }
            try {
              const erg = be.vomManagerSetzen(this.db, daten);
              if (!erg) return this._json(res, 400, { error: 'payload_invalid' });
              // Nur zaehlen, nie eine Stammdaten-Zeile anlegen (sonst bekaemen die Kassen leere Artikel).
              if (erg.geaendert) this.db.prepare('UPDATE master_data SET revision = revision + 1 WHERE id = 1').run();
              return this._json(res, 200, { ok: true, ...erg, bediener: be.uebersicht(this.db) });
            } catch (e) { return this._json(res, 500, { error: 'speichern_fehlgeschlagen' }); }
          });
          return;
        }
        res.writeHead(405); res.end(); return;
      }
      // Gemeldete Tagesabschlüsse lesen (Anzeige im PC-Manager).
      if (req.method === 'GET' && url.pathname === '/abschluesse/liste') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const ab = Math.max(0, Math.min(1000000, Math.floor(Number(url.searchParams.get('ab')) || 0)));
        const zeilen = this.db.prepare(`
          SELECT closing_id, register_id, register_name, created_at, period_start, period_end, status,
                 cash_in, cash_sales, cash_tips, cash_out, expected_cash, staff_total, staff_count,
                 transaction_count, note, received_at, account_sales, total_sales, account_breakdown, cash_count_json, payload
          FROM closings ORDER BY created_at DESC, closing_id DESC LIMIT 500 OFFSET ?
        `).all(ab);
        // KC-F-N15 (22.12.2026, Prüfung fünf): Ab dem 501. Abschluss fielen die ältesten still aus der Liste; ein frisch
        // eingerichteter PC-Manager kannte sie nicht, und die Z-Nummern im Finanzamt-Export verschoben sich. Jetzt seitenweise
        // (?ab=500, ?ab=1000 …) mit Gesamtzahl, damit der PC-Manager den Rest nachholen kann.
        let gesamt = zeilen.length + ab;
        try { gesamt = Number(this.db.prepare('SELECT COUNT(*) AS n FROM closings').get().n) || 0; } catch (e) { /* Zahl unbekannt: so viel wie geliefert */ }
        // KC-KASSE-ABSCHLUSS-IRRTUM: Vermerke als eigene Liste neben den unveränderten Abschlüssen (ältere PC-Manager ignorieren sie)
        let vermerke = [];
        try { vermerke = this.db.prepare('SELECT payload FROM closing_vermerke ORDER BY created_at ASC LIMIT 1000').all().map((z) => JSON.parse(z.payload)); } catch (e) { vermerke = []; }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        // KC-KASSE-ABSCHLUSS-QR (29.11.2026, Durchlauf „ganzer Weg“): Die Liste enthielt nur einzelne Spalten – ohne
        // format:"KC_CASH_CLOSING" und ohne Geschäftstag. Der PC-Manager nimmt aber nur Abschlüsse mit dieser Kennung an
        // (ingestClosingPayload) und verwarf darum jeden gemeldeten Abschluss still. Jetzt kommt der vollständige, unverändert
        // gespeicherte Abschluss der Kasse mit (Spalte payload); die Spalten darunter bleiben wie bisher maßgeblich.
        res.end(JSON.stringify({ abschluesse: zeilen.map((z) => ({
          ...(() => { try { const g = JSON.parse(z.payload || '{}'); return g && typeof g === 'object' ? g : {}; } catch (e) { return {}; } })(),
          closingId: z.closing_id, registerId: z.register_id, registerName: z.register_name,
          createdAt: z.created_at, periodStart: z.period_start, periodEnd: z.period_end, status: z.status,
          cashIn: z.cash_in, cashSales: z.cash_sales, cashTips: z.cash_tips, cashOut: z.cash_out,
          expectedCash: z.expected_cash, staffTotal: z.staff_total, staffCount: z.staff_count,
          transactionCount: z.transaction_count, note: z.note, receivedAt: z.received_at,
          accountSales: z.account_sales, totalSales: z.total_sales,
          accountBreakdown: (() => { try { return JSON.parse(z.account_breakdown || '[]'); } catch (e) { return []; } })(),
          cashCount: (() => { try { return z.cash_count_json ? JSON.parse(z.cash_count_json) : null; } catch (e) { return null; } })(),
        })), vermerke, gesamt, ab, weitere: ab + zeilen.length < gesamt }));
        return;
      }
      if (url.pathname === '/zeiterfassung/cloud-senden' && ['POST','OPTIONS'].includes(req.method)) {
        const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');
        const origin=req.headers.origin;
        let allowedOrigin=!origin || origin==='null';
        try {const parsed=new URL(origin);allowedOrigin=['http:','https:'].includes(parsed.protocol)&&['127.0.0.1','localhost','[::1]'].includes(parsed.hostname);}catch(_){}
        if(!local||!allowedOrigin){res.writeHead(403);res.end();return;}
        if(origin)res.setHeader('Access-Control-Allow-Origin',origin);
        res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
        res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
        if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
        const token=String(req.headers.authorization || '').replace(/^Bearer /,'');
        if(!req.headers.authorization?.startsWith('Bearer ')||!token){res.writeHead(401);res.end();return;}
        let body='';
        req.on('data',chunk=>{body+=chunk;if(body.length>8192)req.destroy();});
        req.on('end',async()=>{
          try {
            const input=JSON.parse(body);
            const {authenticatedClockTransport}=require('./time-clock-auth-relay');
            const transport=authenticatedClockTransport({token,publishableKey:input.publishableKey});
            const result=await this.timeClockCloud.flush(transport);
            res.writeHead(result.ok?200:503,{'Content-Type':'application/json'});
            res.end(JSON.stringify({...result,...this.timeClockCloud.status()}));
          }catch(_){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Zentraler Abgleich derzeit nicht bestätigt.'}));}
        });
        return;
      }
      if (req.method === 'GET' && url.pathname === '/zeiterfassung/cloud-status') {
        const addr=req.socket.remoteAddress || '';
        if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(addr)) {res.writeHead(403);res.end();return;}
        if(req.headers.origin)res.setHeader('Access-Control-Allow-Origin',req.headers.origin);
        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify(this.timeClockCloud.status()));return;
      }
      if (req.method === 'GET' && url.pathname === '/zeiterfassung/liste') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const zeilen = this.db.prepare(`
          SELECT event_id, person_id, member_no, person_type, kind, recorded_at, effective_at, register_id,
                 event_name, source, correction_reason, shift_reason, voided_at, received_at
          FROM time_clock_events ORDER BY effective_at DESC LIMIT 2000
        `).all();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ zeiten: zeilen.map((z) => ({
          id: z.event_id, personId: z.person_id, credential: z.member_no, personType: z.person_type, kind: z.kind,
          recordedAt: z.recorded_at, effectiveAt: z.effective_at, registerId: z.register_id,
          eventId: z.event_name, source: z.source, correctionReason: z.correction_reason,
          shiftReason: z.shift_reason, voidedAt: z.voided_at, receivedAt: z.received_at,
        })) }));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/sold-out-status/setzen') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 2048) req.destroy(); });
        req.on('end', () => {
          try {
            const daten = JSON.parse(koerper);
            if (!daten.articleId) throw new Error('payload_invalid');
            this.db.prepare(`
              INSERT INTO sold_out_status (article_id, sold_out, updated_at, updated_by_register) VALUES (?, ?, ?, ?)
              ON CONFLICT(article_id) DO UPDATE SET sold_out=excluded.sold_out, updated_at=excluded.updated_at, updated_by_register=excluded.updated_by_register
            `).run(daten.articleId, daten.soldOut ? 1 : 0, new Date().toISOString(), 'PC-Manager');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ gesetzt: true }));
          } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); }
        });
        return;
      }
      if (req.method === 'OPTIONS' && url.pathname === '/sold-out-status/setzen') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.writeHead(204); res.end();
        return;
      }
      /* 08.09.2026: Herzschlag der Kassen-Kopfzeile (pos/kc-kopfzeile.js). Vom Tablet aus ist nur
         dieser Klartext-Port erreichbar (die /api/v1-Seite ist HTTPS mit eigenem Zertifikat, das
         der Browser eines Tablets nicht annimmt). Verraet nur Kennung und Uhrzeit, offen fuer jeden
         Ursprung. */
      if (req.method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ status: 'ok', managerId: this.identity && this.identity.managerId, serverTime: new Date().toISOString() }));
        return;
      }
      // KASSE-STATISTIK: 5-Minuten-Fenster und Tagessummen je Kasse (nur technische Werte). ?seit=<geaendertUm>
      // liefert nur Neues - fuer die Stand-Bruecke (Stufe 2) und den PC-Manager (Stufe 4).
      if (req.method === 'GET' && url.pathname === '/kassen-statistik') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const st = this._statistik();
        if (!st) { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'keine_datenbank' })); return; }
        st.tick(Date.now(), { erzwingen: true }); // das laufende Fenster mitliefern
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ abgefragtUm: new Date().toISOString(), ...st.lesen({ seit: url.searchParams.get('seit'), limit: url.searchParams.get('limit') }) }));
        return;
      }
      // KC-PCM-WECHSEL-ANALYSE: einzelne Wechsel der Warengruppe (nur technische Werte), ?seit= wie bei /kassen-statistik.
      if (req.method === 'GET' && url.pathname === '/kassen-wechsel') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const st = this._statistik();
        if (!st) { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'keine_datenbank' })); return; }
        st.tick(Date.now(), { erzwingen: true });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ abgefragtUm: new Date().toISOString(), ...st.lesenWechsel({ seit: url.searchParams.get('seit'), limit: url.searchParams.get('limit') }) }));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/verbindungsqualitaet') {
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        const limit = Math.min(1000, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 300));
        const zeilen = this.db.prepare('SELECT register_id, lag_ms, recorded_at FROM connection_quality_log ORDER BY id DESC LIMIT ?').all(limit);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ eintraege: zeilen.reverse() }));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/live-event-log') {
        const addr = req.socket.remoteAddress || '';
        const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
        // CORS: PC-Manager (anderer Port, also anderer Ursprung aus Browsersicht) braucht diese
        // Kopfzeile, sonst blockiert der Browser die Antwort selbst bei erfolgreicher Anfrage.
        // Unbedenklich, da diese Route ohnehin nur von Loopback aus überhaupt etwas liefert.
        if (req.headers.origin) res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'loopback_only' })); return; }
        const limit = Math.min(500, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 200));
        const zeilen = this.db.prepare('SELECT type, register_id, payload, received_at FROM live_event_log ORDER BY id DESC LIMIT ?').all(limit);
        const ereignisse = zeilen.map((z) => ({ type: z.type, receivedAt: z.received_at, payload: JSON.parse(z.payload) }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ events: ereignisse }));
        return;
      }
      res.writeHead(404); res.end();
    });
    const wss = new WebSocketServer({ noServer: true });
    plainServer.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/live-monitor') { socket.destroy(); return; }
      // KC-SEC-FERNBEFEHL-HERKUNFT (r141, F1): nur von diesem PC und nur aus Seiten dieses PCs (Origin), sonst
      // haette jede Webseite im Browser des Stand-PCs den Live-Monitor mitlesen koennen.
      if (!KassenHerkunft.upgradeErlaubt(req)) { socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => {
        this._liveMonitorClients.add(ws);
        ws.on('close', () => this._liveMonitorClients.delete(ws));
        ws.on('error', () => this._liveMonitorClients.delete(ws));
      });
    });
    return new Promise((resolve, reject) => {
      plainServer.once('error', (err) => {
        this._liveMonitorServer = null;
        if (err.code === 'EADDRINUSE') {
          reject(new Error(`kc_sync_live_monitor_port_in_use: Port ${port} ist bereits belegt. Start abgebrochen, kein automatischer Portwechsel.`));
        } else { reject(err); }
      });
      plainServer.once('listening', () => { this._liveMonitorServer = plainServer; resolve(plainServer); });
      plainServer.listen(port, '127.0.0.1');
    });
  }

  // Reicht ein Ereignis sofort an alle gerade verbundenen Live-Monitor-Fenster durch. Bewusst
  // ohne jede Persistenz oder Warteschlange - ist gerade kein Fenster verbunden, geht das
  // Ereignis für die Anzeige einfach verloren (die eigentliche Buchung ist davon unberührt,
  // die läuft über den bestehenden, zuverlässigen Sync-Kanal).
  broadcastLiveEvent(eventData) {
    if (!this._liveMonitorClients || !this._liveMonitorClients.size) return;
    const payload = JSON.stringify(eventData);
    for (const ws of this._liveMonitorClients) {
      if (ws.readyState === ws.OPEN) { try { ws.send(payload); } catch (e) { /* einzelner Client, kein Grund die anderen zu stören */ } }
    }
  }

  // Nimmt ein Live-Ereignis von einer gekoppelten Kasse entgegen. Authentisiert wie der
  // reguläre Sync-Kanal (dasselbe Credential), KEINE Sequenzprüfung, KEINE Idempotenz-Logik -
  // reine, schnelle Durchleitung. Seit Version 9 zusätzlich eine dauerhafte, aber bewusst
  // NACHRANGIGE Aufzeichnung (live_event_log) für Verlauf/Statistik - siehe Kommentar an der
  // Migration in db.js: dies ersetzt NICHT die eigentliche, maßgebliche Buchung
  // (received_events bleibt allein zuständig), sondern ergänzt sie um einen Verlauf dessen,
  // was live zu sehen war. Absichtlich weiterhin so schlank wie möglich gehalten, damit dieser
  // Kanal die eigentliche Kassenbuchung niemals verlangsamt - die Speicherung passiert NACH
  // der Antwort an die Kasse, ein Fehler dabei wird nur geloggt, nie weitergereicht.
  // Ein ueber den Sync-Kanal eingetroffenes Ereignis in die passende Fachtabelle uebernehmen.
  _uebernehmeFachereignis(ev) {
    const jetzt = new Date().toISOString();
    const p = ev.payload || {};

    // KC-KASSE-PERSOENLICH: merken und - nur bei echter Aenderung - die Stammdaten-Revision erhoehen, damit alle
    // Kassen den neuen Stand beim naechsten Abgleich holen (dasselbe Muster wie beim Stempel-Stand).
    // KC-KASSENPROTOKOLL: Meldungen der Info-Zeile in die schlanke Protokoll-Tabelle. Sparsam: der Inhalt steht danach
    // nur dort - im Ereignis-Eingang (received_events) bleibt die Zeile für Duplikatschutz und Reihenfolge, aber ohne Inhalt.
    if (ev.type === 'register_log') {
      require('./kassenprotokoll').uebernehmen(this.db, p);
      if (ev.eventId) { try { this.db.prepare("UPDATE received_events SET payload = '{}' WHERE event_id = ? AND type = 'register_log'").run(ev.eventId); } catch (e) { /* nachrangig */ } }
      return;
    }
    // KC-PROTOKOLL-LUECKENLOS (M19, r197): nummeriertes Änderungsprotokoll der Kassen. Der Inhalt steht danach nur in der Protokoll-Tabelle.
    if (ev.type === 'audit_log') {
      require('./audit-protokoll').uebernehmen(this.db, p);
      if (ev.eventId) { try { this.db.prepare("UPDATE received_events SET payload = '{}' WHERE event_id = ? AND type = 'audit_log'").run(ev.eventId); } catch (e) { /* nachrangig */ } }
      return;
    }
    if (ev.type === 'operator_prefs') {
      if (require('./bediener-einstellungen').uebernehmen(this.db, p, jetzt)) {
        // Nur ERHOEHEN, nie anlegen: ohne Stammdatensatz bekaeme eine Kasse sonst leere Artikel als "Stammdaten".
        // Hat der PC-Manager noch nie Stammdaten gesendet, werden die Einstellungen ab dem ersten Senden verteilt.
        this.db.prepare('UPDATE master_data SET revision = revision + 1 WHERE id = 1').run();
      }
      return;
    }

    if (ev.type === 'time_clock') {
      const einfuegen = this.db.prepare(`
        INSERT INTO time_clock_events
          (event_id, person_id, member_no, person_type, kind, recorded_at, effective_at,
           register_id, event_name, source, correction_reason, shift_reason, voided_at, received_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(event_id) DO UPDATE SET
          member_no=COALESCE(excluded.member_no,time_clock_events.member_no), effective_at=excluded.effective_at, correction_reason=excluded.correction_reason,
          shift_reason=excluded.shift_reason, voided_at=excluded.voided_at
      `);
      for (const e of (Array.isArray(p.ereignisse) ? p.ereignisse : [p])) {
        if (!e || !e.id || !e.personId || !e.kind || !e.effectiveAt || e.training === true) continue;   // KC-STEMPELN-UEBUNG-GETRENNT (r184)
        einfuegen.run(String(e.id), String(e.personId), e.credential || null, e.personType || null, String(e.kind),
          String(e.recordedAt || e.effectiveAt), String(e.effectiveAt), e.registerId || null,
          e.eventId || null, e.source || null, e.correctionReason || null,
          e.shiftReason || null, e.voidedAt || null, jetzt);
      }
      this._stempelBald();
      return;
    }

    if (ev.type === 'voucher') {
      for (const g of (Array.isArray(p.gutscheine) ? p.gutscheine : [p])) {
        if (!g || !g.code || g.training === true) continue;
        this._gutscheinZusammenfuehren(g, jetzt, null);
      }
      return;
    }

    if (ev.type === 'closing') {
      // NUR fertige Abschluesse. Ein Abschluss ohne ausdrueckliches "fertig" wird bewusst
      // nicht uebernommen: eine halbe Tageszahl im Manager waere schlimmer als gar keine,
      // weil sie aussieht wie eine richtige.
      if (p.status && p.status !== 'fertig') return;
      if (!p.closingId) return;
      // KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER (r183): Abschluesse der Schulungskasse sind keine echten Tageszahlen.
      if (p.training === true || /^SCHULUNG-/i.test(String(p.registerId || ''))) return;
      this.db.prepare(`
        INSERT INTO closings (closing_id, register_id, register_name, created_at, period_start, period_end,
          status, cash_in, cash_sales, cash_tips, cash_out, expected_cash,
          staff_total, staff_count, transaction_count, note, payload, received_at,
          account_sales, total_sales, account_breakdown, cash_count_json)
        VALUES (?, ?, ?, ?, ?, ?, 'fertig', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(closing_id) DO UPDATE SET received_at=excluded.received_at, cash_count_json=COALESCE(excluded.cash_count_json,closings.cash_count_json)
      `).run(String(p.closingId), p.registerId || null, p.registerName || null,
        String(p.createdAt || jetzt), p.periodStart || null, p.periodEnd || null,
        Number(p.cashIn || 0), Number(p.cashSales || 0), Number(p.cashTips || 0),
        Number(p.cashOut || 0), Number(p.expectedCash || 0), Number(p.staffTotal || 0),
        Number(p.staffCount || 0), Number(p.transactionCount || 0), p.note || null,
        JSON.stringify(p), jetzt,
        /* 08.09.2026: Kontoumsatz (kein Bargeld), Gesamtumsatz, Aufteilung je Konto */
        Number(p.accountSales || 0), Number(p.totalSales || 0), JSON.stringify(p.accountBreakdown || []),
        p.cashCount ? JSON.stringify(p.cashCount) : null);
    }
  }

  // Den Datenschluessel einer Kasse ausliefern. Die Kasse wird ueber ihren Kopplungsnachweis
  // erkannt - eine Kasse kann den Schluessel einer anderen also nicht abrufen.
  _dataKeyGet(req, res) {
    // BEFUND aus dem Durchlauf: hier wurde der Kopfzeilenwert direkt als Kennung nachgeschlagen.
    // Der Kopf enthaelt aber Kennung UND Geheimnis - der Nachschlag ging immer ins Leere, und
    // die Kasse bekam nie einen Schluessel. Es gilt derselbe Weg wie bei den Stammdaten: die
    // regulaere Anmeldepruefung, die auch Sperrung, Ablauf und Rotation beruecksichtigt.
    const auth = this._authenticate(req);
    if (!auth.ok) { this._json(res, 401, { error: auth.error }); return; }
    const kopplung = auth.row;
    if (!kopplung?.register_label) { this._json(res, 403, { error: 'unknown_device' }); return; }
    const zeile = this.db.prepare('SELECT data_key, ausgabe FROM register_data_keys WHERE LOWER(register_id) = LOWER(?)')
      .get(kopplung.register_label);
    if (!zeile) { this._json(res, 404, { error: 'no_key_for_register' }); return; }
    this._json(res, 200, { registerId: kopplung.register_label, dataKey: zeile.data_key, ausgabe: zeile.ausgabe || 1 });
  }

  async _feierabend(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const fa = this.feierabend;
    if (!fa) return this._json(res, 503, { error: 'feierabend_nicht_verfuegbar' });
    const aktion = String(body?.aktion || 'status');
    const von = `kasse:${String(body?.registerId || auth.row.device_instance_id || 'unbekannt').slice(0, 40)}`;
    try {
      if (aktion === 'status') return this._json(res, 200, fa.status());
      if (aktion === 'pruefen') return this._json(res, 200, await fa.pruefen());
      if (aktion === 'starten') return this._json(res, 200, await fa.starten({ von }));
      if (aktion === 'abbrechen') return this._json(res, 200, fa.abbrechen({ von }));
      if (aktion === 'verschieben') return this._json(res, 200, fa.verschieben({ von, minuten: 60 }));
      return this._json(res, 400, { error: 'aktion_unbekannt' });
    } catch (e) { return this._json(res, 500, { error: 'feierabend_fehler', text: e.message }); }
  }

  // KC-KASSE-AUSGABE-TABLET (07.12.2026): Welche Kasse spricht, sagt allein ihre Kopplung - eine Kasse kann so weder Bons
  // einer anderen Kasse melden noch deren Bons als ausgegeben markieren.
  _ausgabe(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const kasse = auth.row.register_label;
    if (!kasse) return this._json(res, 403, { error: 'unknown_device' });
    const aktion = String(body?.aktion || '');
    if (aktion === 'bon') return this._json(res, 200, this.ausgabe.bonMelden(kasse, { bon: body.bon, zeit: body.zeit, teile: body.teile, kasseName: body.kasseName }));
    if (aktion === 'erledigt') return this._json(res, 200, this.ausgabe.erledigtMelden(kasse, body.bon, 'kasse'));
    if (aktion === 'abgleich') return this._json(res, 200, this.ausgabe.abgleich(kasse, body.offen));
    return this._json(res, 400, { error: 'aktion_unbekannt' });
  }

  // KC-REKLAMATION-ANDERE-KASSE (r197): Regeln und Rechnung in bon-auskunft.js. Welche Kasse fragt, sagt allein die Kopplung.
  _bonAuskunft(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const kasse = auth.row.register_label;
    if (!kasse) return this._json(res, 403, { error: 'unknown_device' });
    const B = require('./bon-auskunft'), aktion = String(body?.aktion || '');
    if (aktion === 'liste') return this._json(res, 200, { ...B.liste(this.db, kasse, body), kassen: this._kassenLebenszeichen().kassen });
    if (aktion === 'vormerken') return this._json(res, 200, B.vormerken(this.db, kasse, body));
    if (aktion === 'freigeben') return this._json(res, 200, B.freigeben(this.db, kasse, body?.anspruchIds));
    return this._json(res, 400, { error: 'aktion_unbekannt' });
  }

  _liveEvent(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    if (!body?.type || typeof body.type !== 'string') return this._json(res, 400, { error: 'payload_invalid' });
    // Kleine, bewusste Begrenzung gegen Missbrauch - auch ein "fire and forget"-Kanal darf nicht
    // beliebig große Nutzlasten durchreichen.
    if (JSON.stringify(body.payload || {}).length > 4096) return this._json(res, 400, { error: 'payload_too_large' });
    const ereignis = {
      type: body.type,
      deviceInstanceId: auth.row.device_instance_id,
      receivedAt: new Date().toISOString(),
      payload: body.payload || {},
    };
    // KASSE-EINE-KENNUNG (04.12.2026): massgeblich ist die Kasse der Kopplung (wer sich angemeldet hat), nicht
    // der Name, den die Seite mitschickt. Aeltere Kassen-Staende schickten bei Kommen/Gehen den Kopfzeilen-Namen
    // ("Kasse 1" - ab Werk auf JEDEM Tablet) -> eigenes Phantom-Geraet mit Fehlalarm "Verbindung verloren"
    // 30 s spaeter. Der mitgeschickte Wert bleibt zur Fehlersuche als registerIdGemeldet erhalten.
    const kennung = auth.row.register_label || null;
    if (kennung && ereignis.payload && typeof ereignis.payload === 'object' && !Array.isArray(ereignis.payload) && ereignis.payload.registerId !== kennung) {
      const gemeldet = ereignis.payload.registerId;
      ereignis.payload = { ...ereignis.payload, registerId: kennung, ...(gemeldet ? { registerIdGemeldet: String(gemeldet).slice(0, 40) } : {}) };
    }
    this.broadcastLiveEvent(ereignis);
    this._json(res, 200, { received: true });
    // Grundlage für die Verbindungsüberwachung (siehe _pruefeVerbindungen()) - JEDES
    // Live-Ereignis zählt als Lebenszeichen dieser Kasse, nicht nur der Herzschlag.
    // KASSE-STANDBY (05.12.2026): "screen_off" = Bildschirm des Tablets ist aus, die Kasse schweigt ab jetzt mit Absicht.
    if (ereignis.payload.registerId) {
      if (ereignis.type === 'screen_off') this._kasseImStandby(ereignis.payload.registerId);
      else this._markKasseGesehen(ereignis.payload.registerId);
      this._statistikEreignis(ereignis.type, ereignis.payload.registerId, ereignis.payload);
    }
    if (ereignis.type === 'sold_out_changed' && ereignis.payload.articleId) {
      try {
        this.db.prepare(`
          INSERT INTO sold_out_status (article_id, sold_out, updated_at, updated_by_register) VALUES (?, ?, ?, ?)
          ON CONFLICT(article_id) DO UPDATE SET sold_out=excluded.sold_out, updated_at=excluded.updated_at, updated_by_register=excluded.updated_by_register
        `).run(ereignis.payload.articleId, ereignis.payload.soldOut ? 1 : 0, ereignis.receivedAt, ereignis.payload.registerId || null);
      } catch (e) { /* nachrangig, Live-Anzeige/Kassenbedienung nie beeinträchtigen */ }
    }
    // KC-KASSE-MITGLIEDER-NACHRICHT (11.12.2026): persönliche Nachricht an EINER Kasse gelesen → den anderen Kassen, die sie bekommen
    // haben, Bescheid geben, damit sie dort nicht noch einmal erscheint.
    if (ereignis.type === 'nachricht_bestaetigt' && ereignis.payload.persoenlich) this._nachrichtGelesenVerteilen(ereignis.payload);
    // KASSE-AKKU-LIVE (04.12.2026): Akkustand aus dem Lebenszeichen je Kopplung merken (nur im
    // Speicher - das naechste Lebenszeichen kommt nach 15-30 s). /kassen-verbindungen gibt ihn aus.
    if (ereignis.type === 'heartbeat') this._merkeAkku(auth.row.credential_id, ereignis.payload.akku, ereignis.receivedAt);
    if (ereignis.type === 'heartbeat' && typeof ereignis.payload.letzteBekannteLagMs === 'number') {
      try {
        this.db.prepare('INSERT INTO connection_quality_log (register_id, lag_ms, recorded_at) VALUES (?, ?, ?)')
          .run(ereignis.payload.registerId || null, ereignis.payload.letzteBekannteLagMs, ereignis.receivedAt);
      } catch (e) { /* Verlaufsspeicherung ist nachrangig */ }
    }
    if (ereignis.type !== 'heartbeat') {
      try {
        this.db.prepare('INSERT INTO live_event_log (type, register_id, payload, received_at) VALUES (?, ?, ?, ?)')
          .run(ereignis.type, ereignis.payload.registerId || null, JSON.stringify(ereignis.payload), ereignis.receivedAt);
      } catch (e) { /* Verlaufsspeicherung ist nachrangig - niemals die Live-Anzeige oder Kassenbedienung dadurch beeinträchtigen */ }
    }
  }

  // Akkustand einer Kasse (KASSE-AKKU-LIVE). Nur geprueft uebernehmen; alles andere ist "unbekannt",
  // nie ein angenommener guter Wert. Aeltere Kassen ohne Akku-Feld: grund 'kasse_meldet_nicht'.
  _merkeAkku(credentialId, akku, empfangenUm) {
    if (!credentialId) return;
    if (!this._kassenAkku) this._kassenAkku = new Map();
    this._kassenAkku.set(credentialId, normalisiereAkku(akku, empfangenUm));
  }

  _akkuFuer(credentialId) {
    const a = this._kassenAkku?.get(credentialId);
    return a ? { ...a } : { stand: null, laedt: null, unbekannt: true, grund: 'keine_meldung', gemeldetUm: null };
  }

  // KASSE-STATISTIK Stufe 1 (05.12.2026): 5-Minuten-Fenster je Kasse, siehe kassen-statistik.js.
  // Nachrangig: ein Fehler hier darf nie die Live-Anzeige oder den Kassenbetrieb stoeren.
  _statistik() {
    if (!this._kassenStatistik && this.db) this._kassenStatistik = new KassenStatistik(this.db);
    return this._kassenStatistik || null;
  }
  _statistikEreignis(type, registerId, payload) {
    try { this._statistik()?.ereignis(type, registerId, payload); } catch (e) { /* nachrangig */ }
  }
  _statistikTick(opt) {
    try { this._statistik()?.tick(Date.now(), opt); } catch (e) { /* nachrangig */ }
  }

  // Serverseitige Verbindungsüberwachung (User-Wunsch: "Verbindung verloren/wiederhergestellt"
  // soll zuverlässig protokolliert werden, nicht nur wenn zufällig gerade ein PC-Manager-Fenster
  // offen ist). Der Manager selbst sieht JEDES Ereignis (auch den Herzschlag alle 15s) - erkennt
  // dadurch Aussetzer unabhängig davon, ob überhaupt jemand gerade zuschaut.
  _markKasseGesehen(registerId) {
    if (!this._kassenLetzteAktivitaet) this._kassenLetzteAktivitaet = new Map();
    if (!this._kassenAlsVerbundenMarkiert) this._kassenAlsVerbundenMarkiert = new Set();
    this._kassenLetzteAktivitaet.set(registerId, Date.now());
    if (!this._kassenAlsVerbundenMarkiert.has(registerId)) {
      this._kassenAlsVerbundenMarkiert.add(registerId);
      // KASSE-STANDBY: kam die Kasse aus dem Standby zurueck, war die Verbindung nie weg - "Bildschirm wieder an"
      const ausStandby = !!this._kassenImStandby?.delete(registerId);
      this._protokolliereVerbindungsEreignis(ausStandby ? 'screen_on' : 'connection_regained', registerId);
    }
  }

  // KC-PCM-LIVE-LEDS Stufe 2: Inhalt von GET /stand-geraete. Ohne Startprozess (Tests, Entwicklung) ist der Fernseher unbekannt (null).
  standGeraete(jetzt = Date.now()) {
    let fernseher = null, miniPc = null;
    try {
      const q = typeof this.standGeraeteQuelle === 'function' ? this.standGeraeteQuelle() || {} : {};
      fernseher = q.fernseher || null;
      miniPc = q.miniPc || null; // KC-PCM-LED-DETAILS: Werte für das Infofenster (nur Technik)
    } catch (e) { fernseher = null; miniPc = null; }
    let kassenGesperrt = [];
    try {
      kassenGesperrt = this.db.prepare(`
        SELECT MAX(register_label) AS kasse FROM credentials WHERE register_label IS NOT NULL AND register_label <> ''
        GROUP BY LOWER(register_label) HAVING SUM(CASE WHEN revoked = 0 THEN 1 ELSE 0 END) = 0
      `).all().map((z) => z.kasse);
    } catch (e) { kassenGesperrt = []; }
    return { managerLaeuft: true, abgefragtUm: new Date(jetzt).toISOString(), programmVersion: process.env.KC_PROGRAMM_VERSION || null, fernseher, kassenGesperrt, miniPc };
  }

  // KC-PCM-LED-DETAILS Stufe 2: Fernbefehl für eine Kasse einreihen (derselbe Weg wie POST /remote-command/queue; die Kasse holt
  // ihn selbst ab). Für „Kasse neu laden“ (Befehl neu_laden – die Kasse lädt erst in der nächsten Ruhepause).
  fernbefehlEinreihen(registerId, befehl) {
    if (!registerId || !befehl) throw new Error('payload_invalid');
    this.db.prepare('INSERT INTO remote_commands (register_id, command, created_at) VALUES (?, ?, ?)').run(String(registerId), String(befehl), new Date().toISOString());
    return true;
  }

  // KASSE-LEBENSZEICHEN: wann hat der Dienst jede Kasse zuletzt gehoert (jedes Ereignis inkl. Lebenszeichen) und ist sie
  // im Standby? Nur im Speicher. Steht in GET /kassen-verbindungen (Feld lebenszeichen) - PC-Manager "Verbindung pruefen".
  _kassenLebenszeichen(jetzt = Date.now()) {
    const kassen = [...(this._kassenLetzteAktivitaet || new Map())].map(([registerId, zuletzt]) => ({
      registerId,
      zuletztGehoert: new Date(zuletzt).toISOString(),
      zuletztGehoertVorSek: Math.max(0, Math.round((jetzt - zuletzt) / 1000)),
      standby: !!this._kassenImStandby?.has(registerId),
    }));
    return { abgefragtUm: new Date(jetzt).toISOString(), kassen };
  }

  // KASSE-STANDBY (05.12.2026, Fund Hansi am Weihnachtsmarkt: 5x "Verbindung verloren" an einem Vormittag, die Buchungen
  // liefen aber): der Bildschirm des Tablets ging aus, Android hielt den Browser an, die Lebenszeichen blieben aus und
  // _pruefeVerbindungen() meldete nach 30 s einen Abbruch. Jetzt meldet die Kasse sich vorher ab ("screen_off"). Sie gilt
  // dann als "im Standby": kein "Verbindung verloren", beim naechsten Lebenszeichen "Bildschirm wieder an". Das
  // screen_off-Ereignis selbst landet wie jedes Ereignis im Protokoll (live_event_log) und geht ueber die Stand-Bruecke hoch.
  _kasseImStandby(registerId) {
    if (!this._kassenLetzteAktivitaet) this._kassenLetzteAktivitaet = new Map();
    if (!this._kassenAlsVerbundenMarkiert) this._kassenAlsVerbundenMarkiert = new Set();
    if (!this._kassenImStandby) this._kassenImStandby = new Set();
    this._kassenLetzteAktivitaet.set(registerId, Date.now());
    this._kassenAlsVerbundenMarkiert.delete(registerId); // nicht mehr ueberwacht -> _pruefeVerbindungen() meldet keinen Abbruch
    this._kassenImStandby.add(registerId);
  }

  // KC-KASSE-WECHSELGELD-MELDUNGEN / KC-KASSE-NACHRICHT: vom Mini-PC selbst erzeugte Meldung zu einer Kasse (Wechselgeld geschickt/bestätigt, Nachricht gesendet) – Live-Monitor + Protokoll (→ Stand-Brücke →
  // Club App). Zählt bewusst NICHT als Lebenszeichen der Kasse (kein _markKasseGesehen, keine Verbindungsstatistik). quelle 'mini-pc' zur Unterscheidung.
  // KC-KASSE-MITGLIEDER-NACHRICHT: „nachricht_gelesen:{id,k}“ an jede andere Kasse, die dieselbe Nachricht (Kennung) bekommen hat.
  // Nur Kennung + Schlüssel (Mitgliedsnummer bzw. „ps:<pseudonym>“) – kein Text. Fehler sind nachrangig (schlimmstenfalls erscheint
  // die Nachricht an der anderen Kasse noch einmal).
  _nachrichtGelesenVerteilen(payload) {
    try {
      const id = String(payload.nachrichtId || '').slice(0, 60), k = String(payload.schluessel || '').slice(0, 64);
      const von = String(payload.registerId || '').toLowerCase();
      if (!/^[A-Za-z0-9._:-]+$/.test(id) || !k) return 0;
      const zeilen = this.db.prepare("SELECT DISTINCT register_id FROM remote_commands WHERE command LIKE 'nachricht:%' AND instr(command, ?) > 0")
        .all('"id":"' + id + '"');
      const befehl = 'nachricht_gelesen:' + JSON.stringify({ id, k });
      const jetzt = new Date().toISOString();
      let n = 0;
      for (const z of zeilen) {
        if (String(z.register_id || '').toLowerCase() === von) continue;
        this.db.prepare('INSERT INTO remote_commands (register_id, command, created_at) VALUES (?, ?, ?)').run(z.register_id, befehl, jetzt);
        n++;
      }
      return n;
    } catch (e) { return 0; }
  }

  _protokolliereMiniPc(type, registerId, daten) {
    const ereignis = { type, deviceInstanceId: null, receivedAt: new Date().toISOString(), payload: { registerId, quelle: 'mini-pc', ...(daten || {}) } };
    try { this.broadcastLiveEvent(ereignis); } catch (e) { /* Anzeige nachrangig */ }
    try {
      this.db.prepare('INSERT INTO live_event_log (type, register_id, payload, received_at) VALUES (?, ?, ?, ?)')
        .run(type, registerId, JSON.stringify(ereignis.payload), ereignis.receivedAt);
    } catch (e) { /* Verlaufsspeicherung ist nachrangig */ }
  }

  _protokolliereVerbindungsEreignis(type, registerId) {
    const ereignis = { type, deviceInstanceId: null, receivedAt: new Date().toISOString(), payload: { registerId } };
    this.broadcastLiveEvent(ereignis);
    if (type === 'connection_lost') this._statistikEreignis(type, registerId, {});
    try {
      this.db.prepare('INSERT INTO live_event_log (type, register_id, payload, received_at) VALUES (?, ?, ?, ?)')
        .run(type, registerId, JSON.stringify(ereignis.payload), ereignis.receivedAt);
    } catch (e) { /* Verlaufsspeicherung ist nachrangig */ }
  }

  // Alle paar Sekunden aufgerufen (siehe start()): Kassen, die länger als FRESHNESS_MS nichts
  // von sich hören ließen, werden EINMALIG als "Verbindung verloren" protokolliert (nicht bei
  // jeder Prüfung erneut) - kommt später wieder ein Lebenszeichen, markiert _markKasseGesehen()
  // sie automatisch als wiederhergestellt.
  _pruefeVerbindungen(freshnessMs = 30000) {
    if (!this._kassenLetzteAktivitaet || !this._kassenAlsVerbundenMarkiert) return;
    const jetzt = Date.now();
    for (const [registerId, zuletzt] of this._kassenLetzteAktivitaet) {
      if (jetzt - zuletzt > freshnessMs && this._kassenAlsVerbundenMarkiert.has(registerId)) {
        this._kassenAlsVerbundenMarkiert.delete(registerId);
        this._protokolliereVerbindungsEreignis('connection_lost', registerId);
      }
    }
  }

  // Zentrale Stammdaten (Warengruppen/Artikel/Pakete) - PC-Manager bleibt die einzige
  // Pflegestelle. Nur vom selben Rechner aus erreichbar (wie die Bargeldübergabe-Warteschlange),
  // da PC-Manager und Manager-Companion immer zusammen auf einer Maschine laufen.
  _masterDataPush(req, res, body) {
    const addr = req.socket.remoteAddress || '';
    const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
    if (!isLoopback) return this._json(res, 403, { error: 'loopback_only' });
    if (!Array.isArray(body?.groups) || !Array.isArray(body?.articles)) return this._json(res, 400, { error: 'payload_invalid' });
    const packages = Array.isArray(body?.packages) ? body.packages : [];
    const accounts = Array.isArray(body?.accounts) ? body.accounts : [];
    // Darstellung mitnehmen - aber NUR das, was der Betreiber verantwortet. Was am Gerät
    // haengt oder waehrend der Schicht persoenlich gewaehlt wird, bleibt ausdruecklich
    // aussen vor (siehe VERBOTEN unten): eine Kasse, die sich beim naechsten Abgleich eine
    // fremde Kassennummer holt oder dem Bediener die gewaehlte Anordnung wegnimmt, waere
    // schlimmer als gar keine Fernpflege.
    const VERBOTEN = new Set([
      'registerId', 'registerName',        // Gerätezuordnung - sonst meldet sich das Tablet als falsche Kasse
      'neuesLayout', 'spiegelModus',       // Ansicht - waehlt der Bediener fuer seine Schicht
      'nextBon', 'trainingMode', 'rushMode', // Betriebszustand des einzelnen Geräts
      'superAdminAccess', 'pinLockEnabled',
    ]);
    const roh = (body && typeof body.settings === 'object' && body.settings) || {};
    const settings = Object.fromEntries(Object.entries(roh).filter(([k]) => !VERBOTEN.has(k)));
    const bisher = this.db.prepare('SELECT revision FROM master_data WHERE id = 1').get();
    const neueRevision = (bisher?.revision || 0) + 1;
    this.db.prepare(`
      INSERT INTO master_data (id, groups_json, articles_json, packages_json, accounts_json, settings_json, revision, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET groups_json=excluded.groups_json, articles_json=excluded.articles_json, packages_json=excluded.packages_json, accounts_json=excluded.accounts_json, settings_json=excluded.settings_json, revision=excluded.revision, updated_at=excluded.updated_at
    `).run(JSON.stringify(body.groups), JSON.stringify(body.articles), JSON.stringify(packages), JSON.stringify(accounts), JSON.stringify(settings), neueRevision, new Date().toISOString());
    this._json(res, 200, { received: true, revision: neueRevision });
  }

  // Abruf durch jede gekoppelte Kasse - dieselbe Authentisierung wie der reguläre Sync-Kanal
  // (Zugangs-Schlüssel aus der Kopplung), damit nur echte, gekoppelte Kassen Stammdaten
  // erhalten, kein unautorisierter Zugriff von außen.
  // Signierte Gutscheinnummern auf Vorrat ausgeben.
  //
  // Der Vorrat ist der Grund, warum das Ganze am Stand auch ohne Verbindung funktioniert: die
  // Kasse holt sich ueber ihren Companion im Voraus einen Stapel Nummern und zieht am
  // Markttag offline daraus. Faellt das WLAN aus, koennen weiter Gutscheine verkauft werden,
  // solange der Vorrat reicht - und das Geheimnis liegt trotzdem nur hier.
  // KC-GUTSCHEIN-ALLE-KASSEN (19.12.2026): Mehrere Kassen melden denselben Gutschein, jede mit ihren Einlösungen.
  // Früher überschrieb die letzte Meldung alles - eine Einlösung an Kasse 2 verschwand, sobald Kasse 1 ihren Stand
  // meldete. Jetzt werden die Einlösungen vereinigt (jede nur einmal) und das Guthaben daraus neu berechnet.
  // Ausgabebetrag, Ausgabetag und ausstellende Kasse bleiben, wie sie zuerst angekommen sind.
  static gutscheinEinloesungSchluessel(r) {
    if (r && r.id) return 'id:' + r.id;
    return [r?.at, r?.registerId || '', r?.bon || '', Number(r?.amount || 0).toFixed(2), r?.storno ? 's' : '', r?.stornoAusstellung ? 'a' : ''].join('|');
  }
  static gutscheinVereinigen(alt, neu) {
    const karte = new Map();
    for (const r of [...(alt || []), ...(neu || [])]) {
      if (!r || typeof r !== 'object') continue;
      const k = ManagerCompanion.gutscheinEinloesungSchluessel(r);
      if (!karte.has(k)) karte.set(k, r);
    }
    return [...karte.values()].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  }
  _gutscheinZusammenfuehren(g, jetzt, signaturOk) {
    const code = String(g.code);
    const alt = this.db.prepare('SELECT amount, issued_at, expires_at, issued_by_register, redemptions FROM vouchers WHERE code = ?').get(code);
    let altListe = [];
    try { altListe = JSON.parse(alt?.redemptions || '[]'); } catch (e) { altListe = []; }
    const einloesungen = ManagerCompanion.gutscheinVereinigen(altListe, Array.isArray(g.redemptions) ? g.redemptions : []);
    const betrag = alt ? Number(alt.amount) : Number(g.amount || 0);
    // Negativ = an zwei Kassen ohne Verbindung zusammen mehr eingelöst als drauf war. Bleibt sichtbar, wird nicht geglättet.
    const rest = +(betrag - einloesungen.reduce((s, r) => s + Number(r.amount || 0), 0)).toFixed(2);
    if (alt) {
      this.db.prepare('UPDATE vouchers SET balance = ?, redemptions = ?, updated_at = ?, signature_ok = COALESCE(?, signature_ok) WHERE code = ?')
        .run(rest, JSON.stringify(einloesungen), jetzt, signaturOk ?? null, code);
    } else {
      this.db.prepare(`INSERT INTO vouchers (code, kind, amount, balance, issued_at, expires_at, issued_by_register, redemptions, updated_at, signature_ok)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(code, g.kind || 'gutschein', betrag, rest, String(g.issuedAt || jetzt), String(g.expiresAt || jetzt),
          g.registerId || g.issuedByRegister || null, JSON.stringify(einloesungen), jetzt, signaturOk ?? null);
    }
  }
  _gutscheinLesen(code) {
    const c = String(code || '').trim().toUpperCase();
    if (!c || c.length > 40) return null;
    const z = this.db.prepare(`SELECT code, kind, amount, balance, issued_at, expires_at, issued_by_register, redemptions, updated_at
      FROM vouchers WHERE UPPER(code) = ?`).get(c);
    if (!z) return null;
    let einloesungen = [];
    try { einloesungen = JSON.parse(z.redemptions || '[]'); } catch (e) { einloesungen = []; }
    return { code: z.code, kind: z.kind, amount: z.amount, balance: z.balance, issuedAt: z.issued_at, expiresAt: z.expires_at,
      registerId: z.issued_by_register, redemptions: einloesungen, updatedAt: z.updated_at };
  }

  _voucherNumbersGet(req, res, url) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const anzahl = Number(url.searchParams.get('anzahl') || 20);
    try {
      const nummern = gutscheinSignatur.nummernVergeben(this.db, anzahl, auth.row?.register_label || auth.row?.device_instance_id || null);
      this._json(res, 200, { nummern, gesamt: nummern.length });
    } catch (fehler) {
      this._json(res, 500, { error: 'voucher_numbers_failed', detail: String(fehler.message || fehler) });
    }
  }

  // Dienstplan-Bruecke (siehe /dienstplan/push oben): eine Zeile mit dem vollstaendigen,
  // aktuellen Sollplan als JSON - Pseudonyme, NIE Klarnamen (das erledigt der PC-Manager beim
  // Abholen aus Supabase, bevor er hier ankommt).
  _dienstplanPush(req, res, body) {
    const addr = req.socket.remoteAddress || '';
    const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
    if (!isLoopback) return this._json(res, 403, { error: 'loopback_only' });
    if (!Array.isArray(body?.schichten)) return this._json(res, 400, { error: 'payload_invalid' });
    const schichtenJson = JSON.stringify(body.schichten);
    const eventId = body.eventId || null;
    const sourceUpdatedAt = body.sourceUpdatedAt || null;
    const bisher = this.db.prepare(
      'SELECT schichten_json, revision, updated_at, event_id, source_updated_at FROM dienstplan WHERE id = 1'
    ).get();

    if (
      bisher &&
      bisher.schichten_json === schichtenJson &&
      (bisher.event_id || null) === eventId &&
      (bisher.source_updated_at || null) === sourceUpdatedAt
    ) {
      return this._json(res, 200, {
        received: true,
        unchanged: true,
        revision: bisher.revision,
        anzahl: body.schichten.length,
        eventId,
        sourceUpdatedAt,
        updatedAt: bisher.updated_at,
      });
    }

    const neueRevision = (bisher?.revision || 0) + 1;
    const jetzt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO dienstplan (id, schichten_json, revision, updated_at, event_id, source_updated_at)
      VALUES (1, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        schichten_json=excluded.schichten_json,
        revision=excluded.revision,
        updated_at=excluded.updated_at,
        event_id=excluded.event_id,
        source_updated_at=excluded.source_updated_at
    `).run(schichtenJson, neueRevision, jetzt, eventId, sourceUpdatedAt);
    this._json(res, 200, {
      received: true,
      unchanged: false,
      revision: neueRevision,
      anzahl: body.schichten.length,
      eventId,
      sourceUpdatedAt,
      updatedAt: jetzt,
    });
  }

  // Abruf durch die Kassen (ueber den device-companion, siehe dort) - dieselbe Authentisierung
  // wie Stammdaten. Der Inhalt selbst ist bewusst fuer ALLE Bediener einsehbar (kein PIN-
  // Bereich in der Kasse), nur der Transportweg braucht eine echte Kopplung.
  _dienstplanGet(req, res) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const zeile = this.db.prepare('SELECT schichten_json, revision, updated_at, event_id, source_updated_at FROM dienstplan WHERE id = 1').get();
    if (!zeile) return this._json(res, 200, { schichten: [], revision: 0, updatedAt: null, sourceUpdatedAt: null, eventId: null });
    this._json(res, 200, {
      schichten: (() => { try { return JSON.parse(zeile.schichten_json || '[]'); } catch (e) { return []; } })(),
      revision: zeile.revision,
      updatedAt: zeile.updated_at,
      sourceUpdatedAt: zeile.source_updated_at,
      eventId: zeile.event_id,
    });
  }

  _masterDataGet(req, res, url = null) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    // KC-SYNC-STAMMDATEN-SPARSAM (13.12.2026, Prüfbericht Kassenverkehr A2): schickt der Kassen-Dienst die Revision mit, die er
    // schon hat (?seit=N), und ist sie noch aktuell, kommt nur die Revision zurück statt bis zu 2 MB. Der Kassen-Dienst verwirft
    // gleiche Revisionen ohnehin (bisher.revision >= antwort.revision). Ohne ?seit= (ältere Kassen-Dienste) wie bisher alles.
    const seit = url && url.searchParams ? url.searchParams.get('seit') : null;
    if (seit !== null && /^\d+$/.test(seit)) {
      const kopf = this.db.prepare('SELECT revision, updated_at FROM master_data WHERE id = 1').get();
      if (kopf && Number(seit) === kopf.revision) return this._json(res, 200, { unveraendert: true, revision: kopf.revision, updatedAt: kopf.updated_at });
    }
    const zeile = this.db.prepare('SELECT groups_json, articles_json, packages_json, accounts_json, settings_json, revision, updated_at FROM master_data WHERE id = 1').get();
    if (!zeile) return this._json(res, 200, { groups: [], articles: [], packages: [], accounts: [], settings: {}, revision: 0, updatedAt: null });
    this._json(res, 200, {
      groups: JSON.parse(zeile.groups_json),
      articles: JSON.parse(zeile.articles_json),
      packages: JSON.parse(zeile.packages_json),
      accounts: (() => { try { return JSON.parse(zeile.accounts_json || '[]'); } catch (e) { return []; } })(),
      settings: (() => { try { const settings=JSON.parse(zeile.settings_json || '{}');
        const shared=this.db.prepare('SELECT payload FROM time_clock_shared_state WHERE id=1').get();
        if(settings.zeiterfassung&&shared)settings.zeiterfassung.sharedState=JSON.parse(shared.payload);
        // KC-KASSE-PERSOENLICH: persoenliche Einstellungen der Bediener mitgeben (eigene Tabelle, s. bediener-einstellungen.js).
        // Immer mitgeben, auch leer: daran erkennt die Kasse, dass dieser Dienst die Meldung "operator_prefs" annimmt.
        try { settings.operatorPrefs=require('./bediener-einstellungen').alle(this.db); } catch (e) { delete settings.operatorPrefs; }
        // KC-KASSENPROTOKOLL: daran erkennt die Kasse, dass dieser Dienst die Meldung "register_log" annimmt.
        settings.kassenprotokoll=true;
        settings.auditProtokoll=true; // KC-PROTOKOLL-LUECKENLOS (M19): dieser Dienst nimmt "audit_log" an
        return settings; } catch (e) { return {}; } })(),
      revision: zeile.revision,
      updatedAt: zeile.updated_at,
    });
  }

  // KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026, Anlass: Kasse 1 am 12.12. um 09:46 versehentlich von zu Hause abgeschlossen).
  // Speichert einen Vermerk zu einem vorhandenen Abschluss. Der Abschluss selbst wird NICHT verändert (Kassenbeleg).
  // art "irrtum": umfang "ganz" (das ganze Soll bleibt in der Kasse) oder "teil" (nur betrag, z. B. Wechselgeld vom neuen
  // Markttag); dieser Betrag wird beim nächsten Abschluss derselben Kasse zum Soll dazugerechnet (Rechnung im PC-Manager,
  // shared/kc-abschluss-vermerk.js). art "aufgehoben": nimmt einen Irrtum-Vermerk zurück (Recovery, ebenfalls ein Eintrag).
  _abschlussVermerk(registerId, text) {
    let v = null;
    try { v = JSON.parse(text || '{}'); } catch (e) { return { ok: false, error: 'payload_invalid' }; }
    if (!v || typeof v !== 'object') return { ok: false, error: 'payload_invalid' };
    const s = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
    const art = v.art === 'aufgehoben' ? 'aufgehoben' : v.art === 'irrtum' ? 'irrtum' : null;
    const closingId = s(v.closingId, 80), vermerkId = s(v.vermerkId, 80), name = s(v.name, 80), grund = s(v.grund, 300);
    if (!art || !closingId || !vermerkId || !name || !grund) return { ok: false, error: 'payload_invalid' };
    const abschluss = this.db.prepare('SELECT closing_id, register_id, expected_cash FROM closings WHERE closing_id = ?').get(closingId);
    if (!abschluss) return { ok: false, status: 404, error: 'abschluss_unbekannt' };
    if (String(abschluss.register_id).toLowerCase() !== String(registerId).toLowerCase()) return { ok: false, error: 'kasse_passt_nicht' };
    const soll = Number(abschluss.expected_cash || 0);
    let umfang = null, betrag = null;
    if (art === 'irrtum') {
      umfang = v.umfang === 'teil' ? 'teil' : 'ganz';
      betrag = umfang === 'ganz' ? soll : Math.round(Number(v.betrag) * 100) / 100;
      if (!Number.isFinite(betrag) || betrag < 0 || (umfang === 'teil' && (betrag <= 0 || betrag > soll))) return { ok: false, error: 'betrag_ungueltig' };
    }
    const vorhanden = this.db.prepare('SELECT payload FROM closing_vermerke WHERE vermerk_id = ?').get(vermerkId);
    if (vorhanden) return { ok: true, vermerk: JSON.parse(vorhanden.payload) };   // doppelt gesendet → derselbe Vermerk
    const zeit = new Date().toISOString();
    const vermerk = { vermerkId, closingId, registerId: abschluss.register_id, art, ...(art === 'irrtum' ? { umfang, betrag } : {}),
      grund, name, ort: v.ort === 'zuhause' ? 'zuhause' : 'stand', zeit, ...(art === 'aufgehoben' ? { hebtAuf: s(v.hebtAuf, 80) || null } : {}) };
    this.db.prepare('INSERT INTO closing_vermerke (vermerk_id, closing_id, register_id, art, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(vermerkId, closingId, abschluss.register_id, art, JSON.stringify(vermerk), zeit);
    try { this._protokolliereMiniPc('abschluss_vermerk', String(abschluss.register_id).toUpperCase().slice(0, 40), { closingId, art, umfang, betrag, name }); } catch (e) { /* Protokoll ist Zusatz */ }
    return { ok: true, vermerk };
  }

  // Fernbefehl für DIESE Kasse abholen (z.B. "Stammdaten sofort neu laden") - dieselbe
  // Authentisierung wie der reguläre Sync-Kanal, liefert nur Befehle für das eigene
  // register_label. Markiert den Befehl direkt als zugestellt (wird nicht erneut geliefert).
  // KC-FERNBEFEHL-QUITTUNG (r141, Paket F3): Bisher galt ein Befehl als „zugestellt“, sobald der Begleitdienst der Kasse
  // ihn abholte. Der Begleitdienst merkte sich aber nur EINEN Befehl im Arbeitsspeicher, jeder neue überschrieb den
  // vorigen: „sperren“ + „datenbank_leeren“ kurz nacheinander → einer kam nie an, hier stand trotzdem „zugestellt“.
  // Jetzt (nur wenn der Begleitdienst ?quittung=1 sagt, ältere Begleitdienste bekommen das alte Verhalten):
  // alle offenen Befehle in Reihenfolge, „zugestellt“ (delivered) erst mit der Quittung der Kasse (/api/v1/remote-command/ack).
  _remoteCommandPoll(req, res, url) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const label = String(auth.row.register_label || '').trim().toLowerCase();
    if (url && url.searchParams.get('quittung') === '1') {
      const offen = this.db.prepare(
        'SELECT id, command FROM remote_commands WHERE LOWER(register_id) = ? AND delivered = 0 ORDER BY id ASC LIMIT 20'
      ).all(label);
      return this._json(res, 200, { befehl: offen[0] ? offen[0].command : null, befehlId: offen[0] ? offen[0].id : null,
        befehle: offen.map((z) => ({ id: z.id, befehl: z.command })) });
    }
    const zeile = this.db.prepare(
      'SELECT id, command FROM remote_commands WHERE LOWER(register_id) = ? AND delivered = 0 ORDER BY created_at ASC LIMIT 1'
    ).get(label);
    if (!zeile) return this._json(res, 200, { befehl: null });
    this.db.prepare('UPDATE remote_commands SET delivered = 1, delivered_at = ? WHERE id = ?').run(new Date().toISOString(), zeile.id);
    this._nachrichtTextNachZustellungEntfernen();
    this._json(res, 200, { befehl: zeile.command });
  }

  // KC-F-N10 (22.12.2026, Prüfung fünf): Der Text persönlicher Mitglieder-Nachrichten blieb nach der Zustellung dauerhaft im
  // Befehl liegen. Jetzt wird er gelöscht, sobald die Kasse den Befehl hat: übrig bleibt nur die Kennung der Nachricht (die
  // braucht _nachrichtGelesenVerteilen, um „gelesen“ an die anderen Kassen zu geben). Kein Text wird gelesen, gezählt oder ausgegeben.
  _nachrichtTextNachZustellungEntfernen() {
    try {
      const zeilen = this.db.prepare("SELECT id, command FROM remote_commands WHERE delivered = 1 AND command LIKE 'nachricht:%' AND command NOT LIKE 'nachricht:{\"id\":%,\"entfernt\":true}'").all();
      const aendern = this.db.prepare('UPDATE remote_commands SET command = ? WHERE id = ?');
      for (const z of zeilen) {
        let id = ''; try { id = String((JSON.parse(String(z.command).slice(10)) || {}).id || '').slice(0, 60); } catch (e) { id = ''; }
        aendern.run('nachricht:' + JSON.stringify({ id, entfernt: true }), z.id);
      }
      return zeilen.length;
    } catch (e) { return 0; }
  }

  // Quittung der Kasse (über ihren Begleitdienst): erst jetzt gilt der Befehl als zugestellt. Nur Befehle DIESER Kasse.
  _remoteCommandAck(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const id = Number(body && body.befehlId);
    if (!Number.isInteger(id) || id <= 0) return this._json(res, 400, { error: 'befehl_id_fehlt' });
    const label = String(auth.row.register_label || '').trim().toLowerCase();
    const r = this.db.prepare('UPDATE remote_commands SET delivered = 1, delivered_at = ? WHERE id = ? AND LOWER(register_id) = ? AND delivered = 0')
      .run(new Date().toISOString(), id, label);
    if (r.changes) this._nachrichtTextNachZustellungEntfernen();
    this._json(res, 200, { acknowledged: true, quittiert: Number(r.changes || 0) });
  }

  // Liefert den kompletten, aktuellen Ausverkauft-Stand - jede Kasse gleicht bei jedem
  // regulären Sync (alle 15s) komplett ab, kein Delta nötig (üblicherweise eine kleine Liste).
  _soldOutStatusGet(req, res) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const zeilen = this.db.prepare('SELECT article_id, sold_out FROM sold_out_status WHERE sold_out = 1').all();
    this._json(res, 200, { ausverkauft: zeilen.map((z) => z.article_id) });
  }

  // Liefert die Zeitbuchungen aller Kassen fuer die Anwesenheits-Ampel. Bewusst dieselbe
  // Begrenzung (2000, neueste zuerst) wie /zeiterfassung/liste fuer den PC-Manager selbst -
  // hier zusaetzlich angemeldet, weil die Anfrage ueber echtes Netzwerk (Kasse -> Companion ->
  // Manager) laeuft, nicht nur lokal auf demselben Rechner.
  _zeiterfassungStatusGet(req, res) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const zeilen = this.db.prepare(`
      SELECT event_id, person_id, person_type, kind, effective_at, voided_at
      FROM time_clock_events ORDER BY effective_at DESC LIMIT 2000
    `).all();
    this._json(res, 200, { ereignisse: zeilen.map((z) => ({
      id: z.event_id, personId: z.person_id, credential: z.member_no, personType: z.person_type,
      kind: z.kind, effectiveAt: z.effective_at, voidedAt: z.voided_at,
    })) });
  }

  // Liefert die gespeicherte Verlaufsliste der Live-Ereignisse (neueste zuerst) - für PC-Manager,
  // um beim Öffnen des Live-Monitors nicht bei null anzufangen, sondern die letzte Zeit
  // nachzuladen. limit begrenzt bewusst, damit eine einzelne Anfrage nicht unbegrenzt groß wird.
  // (Verlaufs-Abruf läuft jetzt über den unverschlüsselten Loopback-Server in
  // _setupLiveMonitor() - siehe dort, gleicher Grund wie beim Live-Monitor-WebSocket selbst.)

  // Money Butler legt hier eine Bargeldübergabe für eine bestimmte Kasse ab. Läuft nur lokal
  // (Money Butler ist Teil des PC-Managers, derselbe Rechner) - kein Gerät-Zugangsschlüssel
  // nötig, dafür strikt auf localhost begrenzt, damit niemand von außen Übergaben einschleusen kann.
  _cashTransferQueue(req, res, body) {
    const addr = req.socket.remoteAddress || '';
    const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
    if (!isLoopback) return this._json(res, 403, { error: 'loopback_only' });
    if (!body?.registerLabel || typeof body.registerLabel !== 'string') return this._json(res, 400, { error: 'register_label_missing' });
    if (!body?.transferId || typeof body.transferId !== 'string' || body.transferId.length > 128) return this._json(res, 400, { error: 'transfer_id_invalid' });
    if (!body?.payload || typeof body.payload !== 'object' || JSON.stringify(body.payload).length > 8192) return this._json(res, 400, { error: 'payload_invalid' });
    try {
      this.db.prepare(
        'INSERT INTO cash_transfer_queue (transfer_id, register_label, payload, created_at, delivered) VALUES (?, ?, ?, ?, 0)'
      ).run(body.transferId, body.registerLabel.trim().toLowerCase(), JSON.stringify(body.payload), new Date().toISOString());
    } catch (e) {
      // gleiche transferId nochmal abgelegt (z.B. Doppelklick) - kein Fehler, einfach ignorieren
      if (!String(e.message || '').includes('UNIQUE')) return this._json(res, 500, { error: 'queue_write_failed' });
    }
    // Fuer die Planungsstatistik gleich mitschreiben. Schlaegt das fehl, ist die Uebergabe
    // selbst davon unberuehrt - Wechselgeld hat Vorrang vor Statistik.
    try { this._protokolliereUebergabe(body.payload, 'wlan'); }
    catch (e) { /* Statistik ist nachrangig, Uebergabe laeuft weiter */ }
    this._json(res, 200, { queued: true });
  }

  // Eine Bargeldübergabe MIT ihrer Stückelung für die spätere Auswertung festhalten.
  //
  // Die Kennung der Übergabe ist der Schlüssel: derselbe Vorgang darf mehrfach gemeldet werden
  // (der QR-Weg meldet aus dem PC-Manager, der WLAN-Weg meldet hier beim Einreihen) und steht
  // trotzdem nur einmal in der Tabelle. Gemeldet wird der Datensatz, wie er auch zur Kasse geht.
  _protokolliereUebergabe(payload, quelle) {
    if (!payload || typeof payload !== 'object' || !payload.transferId) return false;
    this.db.prepare(`
      INSERT INTO cash_transfer_log
        (transfer_id, register_id, type, effective_date, created_at, source,
         total, loose_total, roll_total, breakdown, loose_breakdown, coin_rolls, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(transfer_id) DO UPDATE SET
        register_id=excluded.register_id, type=excluded.type, effective_date=excluded.effective_date,
        total=excluded.total, loose_total=excluded.loose_total, roll_total=excluded.roll_total,
        breakdown=excluded.breakdown, loose_breakdown=excluded.loose_breakdown,
        coin_rolls=excluded.coin_rolls, note=excluded.note
    `).run(
      // Eine Geldkassette gehoert keiner einzelnen Kasse - sie bekommt eine eigene, lesbare
      // Kennung, damit sie in der Statistik nicht ohne Zuordnung dasteht (gleiche Schreibweise
      // wie beim QR-Weg aus dem Money Butler).
      String(payload.transferId), (payload.scope === 'split' ? 'KASSETTE' : payload.registerId) || null, payload.type || null,
      payload.effectiveDate || null, payload.time || new Date().toISOString(), quelle || null,
      Number(payload.total || 0), Number(payload.looseTotal || 0), Number(payload.rollTotal || 0),
      JSON.stringify(payload.breakdown || {}), JSON.stringify(payload.looseBreakdown || {}),
      JSON.stringify(payload.coinRolls || {}), payload.note || null,
    );
    return true;
  }

  // Ein Uebergabeprotokoll festhalten. Schluessel ist die Belegnummer, damit derselbe Beleg
  // ueber beide Wege (automatische Meldung und spaeteres Nachtragen per QR) ankommen darf und
  // trotzdem nur einmal im Archiv steht. Die Pruefsumme wird hier NICHT nachgerechnet - das
  // macht die Seite, die den Beleg einliest, bevor sie ihn ueberhaupt meldet.
  // Prüfsumme eines Übergabebelegs - dieselbe Rechnung wie in shared/kc-uebergabeprotokoll.js
  // (FNV-1a über den Beleg OHNE das Feld pruef). Bewusst hier nachgebildet, weil der Dienst
  // kein Browsermodul laden kann; die Testreihe vergleicht beide Wege gegeneinander.
  static _belegPruefsumme(beleg) {
    const kopie = { ...beleg };
    delete kopie.pruef;
    const text = JSON.stringify(kopie);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  _protokolliereBeleg(beleg, quelle) {
    if (!beleg || typeof beleg !== 'object' || !beleg.id) return false;
    if (beleg.f !== 'KC_UEBERGABE_PROTOKOLL') return false;
    // BEFUND aus der TÜV-Prüfung: bis hierher wurde die mitgelieferte Prüfsumme NIE geprüft.
    // Ein Beleg mit veränderter Summe (300 € -> 3.000 €) wurde deshalb mit ok:true angenommen
    // und hat über ON CONFLICT den echten Eintrag im Archiv ÜBERSCHRIEBEN. Das Archiv ist der
    // Nachweis über die Geldübergaben - es muss sich darauf verlassen können.
    // Jetzt gilt: ohne gültige Prüfsumme kommt nichts ins Archiv.
    const erwartet = ManagerCompanion._belegPruefsumme(beleg);
    const mitgeliefert = String(beleg.pruef || '').toLowerCase();
    if (!mitgeliefert || mitgeliefert !== erwartet) return false;
    // Zusätzlich: ein bereits abgelegter Beleg darf nicht durch einen inhaltlich ANDEREN
    // mit derselben Belegnummer ersetzt werden. Dieselbe Meldung zweimal ist harmlos und
    // bleibt erlaubt (der Money Butler und das Nachtragen vom Papier melden denselben Beleg).
    const vorhanden = this.db.prepare('SELECT payload FROM cash_protocol_log WHERE beleg_id = ?').get(String(beleg.id));
    if (vorhanden && vorhanden.payload) {
      let alt = null;
      try { alt = JSON.parse(vorhanden.payload); } catch (e) { alt = null; }
      if (alt && String(alt.pruef || '').toLowerCase() !== mitgeliefert) return false;
    }
    this.db.prepare(`
      INSERT INTO cash_protocol_log
        (beleg_id, transfer_id, art, typ, effective_date, created_at, received_at, source,
         registers, total, note, payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(beleg_id) DO UPDATE SET
        transfer_id=excluded.transfer_id, art=excluded.art, typ=excluded.typ,
        effective_date=excluded.effective_date, registers=excluded.registers,
        total=excluded.total, note=excluded.note, payload=excluded.payload
    `).run(
      String(beleg.id), beleg.tid || null, beleg.art || null, beleg.typ || null,
      beleg.datum || null, beleg.erstellt || new Date().toISOString(), new Date().toISOString(),
      quelle || null, JSON.stringify(beleg.kassen || []), Number(beleg.summe || 0),
      beleg.notiz || null, JSON.stringify(beleg),
    );
    return true;
  }

  // Die Kasse holt hier ab, ob eine Bargeldübergabe für SIE (ihr eigenes register_label aus der
  // Kopplung) bereitliegt - dieselbe Authentifizierung wie beim normalen Sync-Kanal, damit nur
  // die tatsächlich gepaarte, richtige Kasse ihre eigenen Übergaben sieht.
  _cashTransferPending(req, res) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const label = String(auth.row.register_label || '').trim().toLowerCase();
    if (!label) return this._json(res, 200, { pending: null });
    // KC-FINANCE-WARTESCHLANGE-TAG (05.12.2026): wie bei der Finance Bridge - die Kasse nimmt
    // nur Geld fuer heute an; eine liegengebliebene Uebergabe vom Vortag darf nicht blockieren.
    const pending = waehleFinanceUebergabe(this.db.prepare(
      'SELECT transfer_id, payload FROM cash_transfer_queue WHERE register_label = ? AND delivered = 0 ORDER BY created_at ASC'
    ).all(label), geschaeftstagBerlin());
    this._json(res, 200, { pending });
  }

  // Die Kasse bestätigt, dass sie die Übergabe wirklich übernommen hat - erst danach gilt sie
  // als zugestellt und wird nicht erneut ausgeliefert.
  _cashTransferAck(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    if (!body?.transferId || typeof body.transferId !== 'string') return this._json(res, 400, { error: 'transfer_id_missing' });
    const label = String(auth.row.register_label || '').trim().toLowerCase();
    this.db.prepare(
      'UPDATE cash_transfer_queue SET delivered = 1, delivered_at = ? WHERE transfer_id = ? AND register_label = ?'
    ).run(new Date().toISOString(), body.transferId, label);
    this._json(res, 200, { acknowledged: true });
  }

  // 10.09.2026 (Betreiber: Finance Bridge, Money Butler zuhause -> PC Manager -> Kasse, mit
  // bewusster Bestaetigung an der Kasse statt automatischer Uebernahme): eigene, drei zu den
  // drei Funktionen direkt darueber ANALOGE Handler - selbes Muster, eigene Tabelle
  // (finance_bridge_transfers), damit der bestehende, automatische WLAN-Weg (cash_transfer_
  // queue) unveraendert weiterlaeuft und beide sich nie vermischen koennen.
  //
  // Der PC Manager selbst legt hier ab (loopback-only, dasselbe Muster wie Money Butler oben) -
  // NACHDEM er die Uebergabe aus der zentralen Finance Bridge (Supabase) geholt und "An Kasse
  // freigeben" angetippt hat.
  _financeTransferQueue(req, res, body) {
    const addr = req.socket.remoteAddress || '';
    const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
    if (!isLoopback) return this._json(res, 403, { error: 'loopback_only' });
    if (!body?.registerLabel || typeof body.registerLabel !== 'string') return this._json(res, 400, { error: 'register_label_missing' });
    if (!body?.transferId || typeof body.transferId !== 'string' || body.transferId.length > 128) return this._json(res, 400, { error: 'transfer_id_invalid' });
    if (!body?.payload || typeof body.payload !== 'object' || JSON.stringify(body.payload).length > 8192) return this._json(res, 400, { error: 'payload_invalid' });
    try {
      this.db.prepare(
        'INSERT INTO finance_bridge_transfers (transfer_id, register_label, payload, created_at, delivered) VALUES (?, ?, ?, ?, 0)'
      ).run(body.transferId, body.registerLabel.trim().toLowerCase(), JSON.stringify(body.payload), new Date().toISOString());
      // KC-KASSE-WECHSELGELD-MELDUNGEN: neu in der Warteschlange = „an die Kasse geschickt“ (ein zweites Ablegen derselben Übergabe meldet nichts)
      const kasse = body.registerLabel.trim().toUpperCase();
      this._protokolliereMiniPc('wechselgeld_geschickt', kasse, { betrag: wechselgeldBetrag(body.payload, kasse), art: body.payload.type === 'topup' ? 'topup' : 'opening',
        transferId: body.transferId.slice(0, 140), businessDate: body.payload.businessDate || body.payload.effectiveDate || null });
    } catch (e) {
      // dieselbe transferId nochmal abgelegt (z.B. Doppelklick auf "freigeben") - kein Fehler.
      if (!String(e.message || '').includes('UNIQUE')) return this._json(res, 500, { error: 'queue_write_failed' });
    }
    this._json(res, 200, { queued: true });
  }

  // Die Kasse fragt hier ab, ob eine ueber die Finance Bridge freigegebene Geldfuellung fuer
  // SIE bereitliegt - dieselbe Authentifizierung wie beim normalen Sync-Kanal.
  _financeTransferPending(req, res) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    const label = String(auth.row.register_label || '').trim().toLowerCase();
    if (!label) return this._json(res, 200, { pending: null });
    // KC-FINANCE-WARTESCHLANGE-TAG (05.12.2026, Befund Weihnachtsmarkt): Die Kasse nimmt nur
    // Uebergaben fuer HEUTE an. Bisher kam immer die aelteste offene Uebergabe - lag dort noch
    // eine vom Vortag, lehnte die Kasse sie bei jedem Takt still ab, und die Uebergabe von heute
    // kam nie an die Reihe. Andere Tage bleiben unveraendert liegen - nichts wird geloescht.
    const pending = waehleFinanceUebergabe(this.db.prepare(
      'SELECT transfer_id, payload FROM finance_bridge_transfers WHERE register_label = ? AND delivered = 0 ORDER BY created_at ASC'
    ).all(label), geschaeftstagBerlin());
    this._json(res, 200, { pending });
  }

  // Die Kasse bestaetigt hier ausdruecklich "Uebernehmen" angetippt UND den Betrag lokal
  // erfolgreich gebucht zu haben - erst danach gilt der Eintrag als zugestellt. Ein reines
  // Abholen (GET pending) zaehlt NICHT als Zustellung, sonst wuerde ein Wegtippen ohne echte
  // Buchung die Uebergabe unwiderruflich verschwinden lassen.
  _financeTransferAck(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });
    if (!body?.transferId || typeof body.transferId !== 'string') return this._json(res, 400, { error: 'transfer_id_missing' });
    const label = String(auth.row.register_label || '').trim().toLowerCase();
    this.db.prepare(
      'UPDATE finance_bridge_transfers SET delivered = 1, delivered_at = ? WHERE transfer_id = ? AND register_label = ?'
    ).run(new Date().toISOString(), body.transferId, label);
    this._json(res, 200, { acknowledged: true });
  }


  _checkAdmin(req) {
    const addr = req.socket.remoteAddress || '';
    const isLoopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
    if (!isLoopback) return { ok: false, addr, error: 'admin_only_loopback', status: 403 };
    const provided = req.headers['x-kc-admin-token'] || '';
    if (!this._adminTokenMatches(provided)) return { ok: false, addr, error: 'admin_token_invalid', status: 403 };
    return { ok: true, addr };
  }

  // Eng gefasste Ausnahme NUR für die Fernkopplung (Manager zuhause, Kasse am Markt) - im
  // Unterschied zu _checkAdmin() bewusst OHNE Loopback-Zwang, da hier per Definition ein
  // Zugriff von außen (übers Internet) nötig ist. Verlangt weiterhin denselben Admin-Schlüssel
  // wie jede andere Admin-Aktion - wer den Schlüssel nicht hat, kommt auch hier nicht rein.
  _checkAdminFernzugriff(req) {
    const provided = req.headers['x-kc-admin-token'] || '';
    if (!this._adminTokenMatches(provided)) return { ok: false, error: 'admin_token_invalid', status: 403 };
    return { ok: true };
  }

  _revoke(req, res, body) {
    // Widerruf darf nur der Betreiber am Manager selbst auslösen. Loopback allein ist keine
    // starke Authentisierung - zusätzlich ein beim Start erzeugtes Admin-Token verlangen.
    const admin = this._checkAdmin(req);
    if (!admin.ok) {
      this._writeAuditLog('revoke', body?.deviceInstanceId || null, admin.addr, admin.error === 'admin_only_loopback' ? 'rejected_not_loopback' : 'rejected_bad_token');
      return this._json(res, admin.status, { error: admin.error });
    }
    // Befund D-07: Admin-Aktionen wurden bisher gar nicht protokolliert (wer, wann, wofür,
    // mit welchem Ergebnis) - jetzt in admin_audit_log nachvollziehbar.
    this.db.prepare('UPDATE credentials SET revoked = 1 WHERE device_instance_id = ?').run(body.deviceInstanceId);
    this._writeAuditLog('revoke', body.deviceInstanceId, admin.addr, 'ok');
    this._json(res, 200, { revoked: true });
  }

  // Baustufe 3: Zertifikatserneuerung OHNE neue Kopplung. Nutzt denselben Schlüssel weiter
  // (siehe identity.js) - der Fingerprint bleibt unverändert, bereits gekoppelte Kassen
  // vertrauen dem neuen Zertifikat automatisch weiter. Wird SOFORT auf den laufenden Server
  // angewendet (kein Neustart nötig), damit keine Downtime für bereits verbundene Kassen entsteht.
  async _renewCertificate(req, res, body) {
    const admin = this._checkAdmin(req);
    if (!admin.ok) {
      this._writeAuditLog('renew_certificate', null, admin.addr, admin.error === 'admin_only_loopback' ? 'rejected_not_loopback' : 'rejected_bad_token');
      return this._json(res, admin.status, { error: admin.error });
    }
    try {
      const result = await renewCertificate(this.db, this.identity.key, body?.days || 3650);
      this.identity.cert = result.cert;
      this.server.setSecureContext({ cert: result.cert, key: this.identity.key }); // live übernehmen, kein Neustart
      this._writeAuditLog('renew_certificate', null, admin.addr, 'ok');
      this._json(res, 200, { fingerprint: result.fingerprint, validTo: result.validTo });
    } catch (err) {
      this._writeAuditLog('renew_certificate', null, admin.addr, 'error: ' + err.message);
      this._json(res, 500, { error: 'certificate_renewal_failed', message: err.message });
    }
  }

  // Baustufe 3: technische Diagnoseinformationen OHNE Geheimnisse - explizit keine Credentials,
  // Token, Schlüssel oder Hashes davon, nur Zähler/Zeitstempel/Zustände für die Fehlersuche.
  _diagnostics(req, res) {
    const admin = this._checkAdmin(req);
    if (!admin.ok) return this._json(res, admin.status, { error: admin.error });
    const counts = {
      credentials: this.db.prepare('SELECT COUNT(*) n FROM credentials').get().n,
      revokedCredentials: this.db.prepare('SELECT COUNT(*) n FROM credentials WHERE revoked = 1').get().n,
      receivedEvents: this.db.prepare('SELECT COUNT(*) n FROM received_events').get().n,
      sequenceAnomalies: this.db.prepare('SELECT COUNT(*) n FROM sequence_anomalies').get().n,
      auditLogEntries: this.db.prepare('SELECT COUNT(*) n FROM admin_audit_log').get().n,
    };
    const devices = this.db.prepare('SELECT device_instance_id, highest_seen, highest_contiguous FROM last_acked_sequence').all();
    const auditChain = this.verifyAuditChain();
    this._json(res, 200, {
      managerId: this.identity.managerId,
      uptimeSeconds: Math.round((Date.now() - this._startedAt) / 1000),
      serverTime: new Date().toISOString(),
      counts,
      devices,
      auditChainIntact: auditChain.ok,
      certificateFingerprint: this.identity.fingerprint,
    });
  }

  // Baustufe 3: kontrollierte Dead-Letter-Bearbeitung. "retry" gibt dem Ereignis eine weitere
  // Chance (Manager kann es nicht selbst erneut anfordern - die Kasse muss es erneut senden,
  // dafür wird hier nur der Betreiber-Wunsch protokolliert), "discard" markiert es als bewusst
  // aufgegeben. Fiskalische Ereignisse werden dabei nie gelöscht, nur der Bearbeitungsstatus
  // protokolliert.
  _deadLetterAction(req, res, body) {
    const admin = this._checkAdmin(req);
    if (!admin.ok) return this._json(res, admin.status, { error: admin.error });
    const { deviceInstanceId, eventId, action, note } = body || {};
    if (!deviceInstanceId || !eventId || !['retry', 'discard'].includes(action)) {
      return this._json(res, 400, { error: 'payload_invalid' });
    }
    this.db.prepare('INSERT INTO dead_letter_actions (device_instance_id, event_id, action, operator_note, at) VALUES (?, ?, ?, ?, ?)')
      .run(deviceInstanceId, eventId, action, note || null, new Date().toISOString());
    this._writeAuditLog(`dead_letter_${action}`, deviceInstanceId, admin.addr, 'ok');
    this._json(res, 200, { recorded: true });
  }

  _adminTokenMatches(provided) { return timingSafeStringEqual(provided, this.adminToken); }

  // Credential-Rotation: eine bereits gekoppelte Kasse kann ihr Credential erneuern, ohne
  // erneut per QR koppeln zu müssen - z.B. planmäßig vor Ablauf, oder um nach einem verlorenen
  // Antwortpaket ohne Aussperrung fortzufahren.
  //
  // Befund D-03: Routine-Rotation (verlorene Antwort, Wiederholung durch dasselbe Gerät) und
  // Sicherheitswiderruf bei Kompromittierungsverdacht sind zwei verschiedene Dinge und dürfen
  // nicht über denselben Mechanismus laufen. Eine Wiederholung mit dem alten Credential wird
  // deshalb nur noch dann idempotent mit dem bereits erzeugten Nachfolge-Credential beantwortet,
  // wenn zusätzlich dieselbe, vom Gerät selbst erzeugte Rotations-Nonce mitgeschickt wird (die
  // das Gerät lokal für genau diesen einen Rotationsversuch vorhält, bis er bestätigt ist). Wer
  // nur das nackte alte Credential besitzt (z.B. aus einem separaten Leck, ohne die lokal
  // gespeicherte Nonce des Geräts), bekommt KEIN Nachfolge-Credential ausgehändigt - bei
  // echtem Kompromittierungsverdacht bleibt der sofortige Admin-Widerruf (siehe _revoke) der
  // richtige Weg, nicht die Rotation.
  _rotateCredential(req, res, body) {
    const auth = this._authenticate(req);
    if (!auth.ok) return this._json(res, 401, { error: auth.error });

    // Befund (Sechster Nachprüfbericht, HOCH, AKTIV BESTÄTIGT): das bloße Vorweisen des ALTEN
    // Credentials genügte bisher, um das Nachfolge-Geheimnis auch VOR dessen erster Nutzung zu
    // erhalten - ein Angreifer, dem nur dieses eine (kompromittierte) Bearer-Credential
    // zugespielt wurde, konnte dasselbe tun wie die echte Kasse. Jetzt wird zusätzlich der bei
    // Kopplung/letzter Rotation separat ausgegebene Wiederherstellungsnachweis verlangt (nur
    // sein Hash liegt in der Datenbank, der Klartext wurde nur einmal über den ursprünglichen,
    // bereits durch Fingerprint-Pinning geschützten Kanal übertragen) - ein Angreifer mit
    // ausschließlich dem Bearer-Credential besitzt diesen zweiten Nachweis nicht und scheitert
    // hier, unabhängig davon ob der Nachfolger schon beansprucht wurde oder nicht.
    const presentedResumeKey = req.headers['x-kc-resume-key'] || '';
    if (!auth.row.resume_key_hash || !presentedResumeKey || !timingSafeStringEqual(hashSecret(presentedResumeKey), auth.row.resume_key_hash)) {
      return this._json(res, 401, { error: 'resume_key_invalid' });
    }

    if (auth.row.superseded_by) {
      const successor = this.db.prepare('SELECT * FROM credentials WHERE credential_id = ?').get(auth.row.superseded_by);
      if (successor && !successor.claimed && successor.pending_secret) {
        // Wiederaufnahme nach verlorener Antwort bleibt möglich (derselbe gültige
        // Wiederherstellungsnachweis liegt vor) - liefert exakt dasselbe, bereits ausgestellte
        // Geheimnis erneut, erzeugt kein neues. Befund G-01: der zurückgelieferte resumeKey
        // muss der des NACHFOLGERS sein (pending_resume_key), nicht der zur Authentisierung
        // dieser Anfrage präsentierte (der gehört zum jetzt abgelösten alten Credential und
        // passt nicht zum resume_key_hash des Nachfolgers).
        return this._json(res, 200, { credentialId: `${successor.credential_id}.${successor.pending_secret}`, credentialExpiresAt: successor.expires_at, resumeKey: successor.pending_resume_key });
      }
      return this._json(res, 409, { error: 'rotation_already_completed' });
    }

    let issued;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      issued = this._issueCredential(auth.row.device_instance_id, auth.row.register_label, undefined, { unclaimed: true });
      // Altes Credential wird NICHT sofort widerrufen, sondern nur als "abgelöst" markiert -
      // bleibt für ROTATION_GRACE_MS zusätzlich nutzbar (Wiederaufnahme nach verlorener Antwort,
      // N-01), aber NICHT für regulären Sync/Status (siehe _authenticate).
      this.db.prepare('UPDATE credentials SET superseded_by = ?, superseded_at = ? WHERE credential_id = ?')
        .run(issued.row.credential_id, new Date().toISOString(), auth.row.credential_id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      return this._json(res, 500, { error: 'internal_error', message: err.message });
    }
    this._json(res, 200, { credentialId: issued.credentialId, credentialExpiresAt: issued.credentialExpiresAt, resumeKey: issued.resumeKey });
  }

  // Test-/Ausfall-Hilfsmittel, kein Teil des Vertrags:
  appliedCount() { return this.db.prepare('SELECT COUNT(*) AS n FROM received_events').get().n; }
  anomalies(kind) { return kind ? this.db.prepare('SELECT * FROM sequence_anomalies WHERE kind = ?').all(kind) : this.db.prepare('SELECT * FROM sequence_anomalies').all(); }
  auditLog(action) { return action ? this.db.prepare('SELECT * FROM admin_audit_log WHERE action = ?').all(action) : this.db.prepare('SELECT * FROM admin_audit_log').all(); }

  // Befund D-07 vertieft (Baustufe 3): jeder Eintrag verkettet einen Hash über seinen eigenen
  // Inhalt UND den Hash des unmittelbar vorherigen Eintrags. Eine nachträgliche Änderung,
  // Löschung oder Einfügung MITTEN in der Kette macht ALLE nachfolgenden Hashes ungültig -
  // ohne externes System nachweisbar über verifyAuditChain().
  //
  // Befund B3-M01 (Betriebs-Gate B): das Löschen des NEUESTEN Eintrags blieb bisher unentdeckt -
  // die Kette allein hat kein Konzept von "wo sollte sie enden", ein sauber verkürztes Ende
  // bleibt intern vollkommen widerspruchsfrei. Deshalb wird der jeweils letzte Hash zusätzlich
  // in einer EIGENEN, außerhalb der Datenbank liegenden Ankerdatei festgehalten - wer den
  // letzten Eintrag aus der Datenbank löscht, müsste zusätzlich auch diese separate Datei
  // unbemerkt anpassen.
  _auditAnchorPath() {
    if (this.dbPath === ':memory:') return null;
    return this.dbPath + '.audit-anchor.json';
  }

  _writeAuditLog(action, targetDeviceInstanceId, remoteAddress, result) {
    const at = new Date().toISOString();
    // Nur die letzte Zeile MIT vorhandenem Hash zählt als Kettenvorgänger - eine Alt-Zeile aus
    // der Zeit vor Baustufe 3 (entry_hash NULL) wird hier genauso übersprungen wie beim Prüfen
    // in verifyAuditChain(). Beide Seiten müssen exakt dieselbe Regel anwenden, sonst bricht
    // die Kette schon an der ersten echten Zeile nach einer Alt-Zeile.
    const last = this.db.prepare('SELECT entry_hash FROM admin_audit_log WHERE entry_hash IS NOT NULL ORDER BY id DESC LIMIT 1').get();
    const prevHash = last ? last.entry_hash : 'GENESIS';
    const entryHash = crypto.createHash('sha256')
      .update(`${prevHash}|${action}|${targetDeviceInstanceId || ''}|${remoteAddress || ''}|${result}|${at}`)
      .digest('hex');
    const info = this.db.prepare(
      'INSERT INTO admin_audit_log (action, target_device_instance_id, remote_address, result, at, entry_hash, prev_hash) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(action, targetDeviceInstanceId || null, remoteAddress || null, result, at, entryHash, prevHash);
    const anchorPath = this._auditAnchorPath();
    if (anchorPath) {
      fs.writeFileSync(anchorPath, JSON.stringify({ lastId: Number(info.lastInsertRowid), lastHash: entryHash, count: (this.db.prepare('SELECT COUNT(*) n FROM admin_audit_log WHERE entry_hash IS NOT NULL').get().n) }));
    }
  }

  // Prüft die gesamte Kette von Anfang an UND gleicht das Ende gegen den externen Anker ab.
  // Liefert { ok:true } oder { ok:false, brokenAtId } bzw. { ok:false, reason:'tail_mismatch' },
  // wenn die Kette intern zwar widerspruchsfrei ist, aber nicht mehr zum zuletzt bekannten,
  // extern festgehaltenen Endpunkt passt (z. B. weil der letzte Eintrag gelöscht wurde).
  verifyAuditChain() {
    const rows = this.db.prepare('SELECT * FROM admin_audit_log ORDER BY id ASC').all();
    let prevHash = 'GENESIS';
    for (const row of rows) {
      if (row.entry_hash === null) continue; // Eintrag aus der Zeit vor Baustufe 3, keine Kette möglich
      const expected = crypto.createHash('sha256')
        .update(`${prevHash}|${row.action}|${row.target_device_instance_id || ''}|${row.remote_address || ''}|${row.result}|${row.at}`)
        .digest('hex');
      if (expected !== row.entry_hash || row.prev_hash !== prevHash) return { ok: false, brokenAtId: row.id };
      prevHash = row.entry_hash;
    }
    const actualCount = rows.filter((r) => r.entry_hash !== null).length;
    const anchorPath = this._auditAnchorPath();
    if (anchorPath) {
      if (!fs.existsSync(anchorPath)) {
        // Gate-B-Schlusskorrektur: eine fehlende Ankerdatei wurde bisher stillschweigend
        // übersprungen (fail-open) - das entwertete den ganzen Zweck des Ankers, denn genau ein
        // gelöschter/fehlender Anker wäre die naheliegendste Art, die Erkennung zu umgehen. Gilt
        // NICHT als Fehler, wenn der Audit-Log selbst noch leer ist (frische Installation, für
        // die legitimerweise noch nie ein Anker geschrieben wurde).
        if (actualCount > 0) return { ok: false, reason: 'anchor_missing' };
      } else {
        let anchor;
        try {
          anchor = JSON.parse(fs.readFileSync(anchorPath, 'utf8'));
        } catch (err) {
          return { ok: false, reason: 'anchor_corrupted', message: err.message };
        }
        if (typeof anchor?.count !== 'number' || typeof anchor?.lastHash !== 'string') {
          return { ok: false, reason: 'anchor_corrupted', message: 'Ankerdatei hat kein gültiges Format' };
        }
        if (anchor.count !== actualCount || anchor.lastHash !== prevHash) {
          return { ok: false, reason: 'tail_mismatch', expected: anchor, actualCount, actualLastHash: prevHash };
        }
      }
    }
    return { ok: true };
  }
  simulateResponseDrop() { this._dropNextResponse = true; }

  // Baustufe 3: Speichergrenzen / Log-Rotation. WICHTIG: received_events (die eigentlichen
  // Umsatzdaten samt Deduplizierungsschutz) werden hier bewusst NIE gelöscht - nur reine
  // Diagnose-/Protokolldaten, deren unbegrenztes Wachstum sonst über Monate hinweg den
  // Speicherverbrauch treiben würde. sequence_anomalies sind nach Ablauf der Aufbewahrungsfrist
  // ohne fachlichen Wert mehr (reine Betriebsdiagnose); das Auditprotokoll wird NICHT gelöscht
  // (Manipulationsschutz durch Hash-Kette wäre sonst zwecklos), sondern nur summarisch
  // gemeldet, wenn es sehr groß wird.
  //
  // KC-DB-AUFRAEUMEN (13.12.2026, A4): optional opt = { maxZeilen, liveEventBisId } für den täglichen Lauf (aufraeumen-taeglich.js):
  //   maxZeilen      höchstens so viele Zeilen je Tabelle und Aufruf (schonend, in Portionen; die Kassenstatistik räumt sich
  //                  in diesem Fall selbst auf, siehe kassen-statistik.js)
  //   liveEventBisId live_event_log NUR bis zu dieser id - das ist, was die Stand-Brücke schon nach Hause geschickt hat. Noch nicht
  //                  Gesendetes wird nie gelöscht, egal wie alt. null = keine Stand-Brücke eingerichtet (keine Grenze).
  // Ohne opt verhält sich die Funktion genau wie bisher.
  pruneOperationalData(retentionDays = 90, liveEventRetentionDays = 30, lagRetentionDays = 7, statistikRetentionDays = 90, opt = null) {
    if (opt && typeof opt === 'object') return this._pruneOperationalDataPortion(retentionDays, liveEventRetentionDays, lagRetentionDays, opt);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 3600 * 1000).toISOString();
    const anomalies = this.db.prepare('DELETE FROM sequence_anomalies WHERE detected_at < ?').run(cutoff);
    const deadLetterActions = this.db.prepare('DELETE FROM dead_letter_actions WHERE at < ?').run(cutoff);
    const liveEventCutoff = new Date(Date.now() - liveEventRetentionDays * 24 * 3600 * 1000).toISOString();
    const liveEvents = this.db.prepare('DELETE FROM live_event_log WHERE received_at < ?').run(liveEventCutoff);
    const lagCutoff = new Date(Date.now() - lagRetentionDays * 24 * 3600 * 1000).toISOString();
    const lagEintraege = this.db.prepare('DELETE FROM connection_quality_log WHERE recorded_at < ?').run(lagCutoff);
    // KASSE-STATISTIK: 5-Minuten-Fenster 90 Tage; die Tagessummen bleiben (ganze Saison, wenige Zeilen).
    let statistikFenster = 0;
    try { statistikFenster = this._statistik()?.aufraeumen(statistikRetentionDays) || 0; } catch (e) { /* nachrangig */ }
    return { prunedAnomalies: anomalies.changes, prunedDeadLetterActions: deadLetterActions.changes, prunedLiveEvents: liveEvents.changes, prunedLag: lagEintraege.changes, prunedStatistikFenster: statistikFenster };
  }

  _pruneOperationalDataPortion(retentionDays, liveEventRetentionDays, lagRetentionDays, { maxZeilen = 2000, liveEventBisId = null } = {}) {
    const n = Math.max(1, Math.floor(Number(maxZeilen) || 2000));
    const vor = (tage) => new Date(Date.now() - tage * 24 * 3600 * 1000).toISOString();
    // Immer nur die ältesten n passenden Zeilen; received_events (Buchungen) und das Auditprotokoll kommen hier nicht vor.
    const portion = (tabelle, spalte, grenze, extra = '', extraWert = []) => this.db.prepare(
      `DELETE FROM ${tabelle} WHERE id IN (SELECT id FROM ${tabelle} WHERE ${spalte} < ?${extra} ORDER BY id LIMIT ?)`).run(grenze, ...extraWert, n).changes;
    const bis = liveEventBisId === null || liveEventBisId === undefined ? null : Math.max(0, Math.floor(Number(liveEventBisId) || 0));
    return {
      prunedAnomalies: portion('sequence_anomalies', 'detected_at', vor(retentionDays)),
      prunedDeadLetterActions: portion('dead_letter_actions', 'at', vor(retentionDays)),
      prunedLiveEvents: bis === null ? portion('live_event_log', 'received_at', vor(liveEventRetentionDays))
        : portion('live_event_log', 'received_at', vor(liveEventRetentionDays), ' AND id <= ?', [bis]),
      prunedLag: portion('connection_quality_log', 'recorded_at', vor(lagRetentionDays)),
    };
  }
}

module.exports = { ManagerCompanion, normalisiereAkku, waehleFinanceUebergabe, geschaeftstagBerlin, bargeldTagesstand, wechselgeldBetrag };
