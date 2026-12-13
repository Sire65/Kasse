'use strict';
const crypto = require('node:crypto');

// Rohbuchungen bleiben in SQLite. Eine Quittung gilt nur für genau diesen Inhalt.
// KC-STEMPEL-WAECHTER (13.12.2026): Am 13.12. ging von 23:02 bis ca. 12:30 Uhr keine Stechuhr-Buchung nach Hause – ohne jede
// Meldung und ohne einen einzigen Sendeversuch; erst ein Neustart des schwarzen Fensters half. Ein Abgleich, der nie fertig wird,
// hielt „busy“ fest, und jeder weitere Abgleich wartete dahinter. Darum:
//  - Ein Abgleich dauert höchstens FLUSH_FRIST_MS; danach wird er abgebrochen, sichtbar gemeldet, und der nächste darf starten.
//  - Ein abgebrochener Abgleich, der später doch noch fertig wird, überschreibt weder Fehler-/OK-Anzeige noch den gemeinsamen
//    Anmeldestand und sendet nichts mehr nach. Quittungen für Buchungen, die Supabase bestätigt hat, bleiben gültig (idempotent).
//  - status().haengt: Mit Stand-Zugang läuft mindestens alle 5 Min. ein Abgleich. Gab es seit HAENGT_NACH_MS keinen Versuch,
//    ist das „hängt“ (Regel 11: nie als OK anzeigen).
const FLUSH_FRIST_MS = 120000;
const HAENGT_NACH_MS = 7 * 60000;
class TimeClockCloudQueue {
  constructor({db, send, people, readState = null, onStatus = () => {}, flushFrist = FLUSH_FRIST_MS, haengtNachMs = HAENGT_NACH_MS, onHaenger = () => {}}) {
    this.db = db;
    if(!db.prepare('PRAGMA table_info(time_clock_events)').all().some(c=>c.name==='member_no'))db.exec('ALTER TABLE time_clock_events ADD COLUMN member_no TEXT');
    this.send = send;
    this.people = people;
    this.readState = readState;
    db.exec("CREATE TABLE IF NOT EXISTS time_clock_shared_state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL)");
    this.onStatus = onStatus;
    this.busy = null;
    this.lastError = null;
    // KC-STAND-STEMPEL-ANZEIGE (09.12.2026): über welchen Weg zuletzt erfolgreich abgeglichen wurde und wann (Regel 11: sichtbar statt vermutet).
    // standWeg setzt der Manager-Dienst: 'aktiv' (Stand-Zugang vorhanden), 'pausiert' (Datenbank kennt ihn nicht), 'aus' (kein Stand-Zugang).
    this.lastOkAt = null; this.lastOkWeg = null; this.standWeg = null;
    // KC-STEMPEL-WAECHTER
    this.flushFrist = flushFrist; this.haengtNachMs = haengtNachMs; this.onHaenger = onHaenger;
    this._lauf = 0; this._erstelltUm = Date.now(); this._busySeit = null;
    this.lastAttemptAt = null; this.lastHangAt = null;
    db.exec('CREATE TABLE IF NOT EXISTS time_clock_cloud_receipts (event_id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, acknowledged_at TEXT NOT NULL)');
  }
  pending() {
    const persons = this.people();
    const receipts = new Map(this.db.prepare('SELECT event_id, fingerprint FROM time_clock_cloud_receipts').all().map(r => [r.event_id, r.fingerprint]));
    return this.db.prepare('SELECT * FROM time_clock_events ORDER BY effective_at, event_id').all().map(r => {
      const matches = persons.filter(p => p.id === r.person_id || String(p.credential).toUpperCase() === String(r.person_id).toUpperCase());
      const credential = r.member_no || (matches.length === 1 ? matches[0].credential : null);
      const event = {id:r.event_id, personId:r.person_id, credential, kind:r.kind, recordedAt:r.recorded_at,
        effectiveAt:r.effective_at, registerId:r.register_id, eventId:r.event_name,
        correctionReason:r.correction_reason, shiftReason:r.shift_reason, voidedAt:r.voided_at};
      const fingerprint = crypto.createHash('sha256').update(JSON.stringify(event)).digest('hex');
      return {event, fingerprint};
    }).filter(r => receipts.get(r.event.id) !== r.fingerprint);
  }
  status() {
    const offen = this.pending();
    const aeltesteOffen = offen.reduce((m, r) => { const t = r.event.recordedAt || r.event.effectiveAt || null; return t && (!m || t < m) ? t : m; }, null);
    return {pending:offen.length, sending:!!this.busy, error:this.lastError, oldestPendingAt:aeltesteOffen, lastOkAt:this.lastOkAt, lastOkWeg:this.lastOkWeg, standWeg:this.standWeg,
      haengt:this.haengt(), lastAttemptAt:this.lastAttemptAt, lastHangAt:this.lastHangAt};
  }
  // KC-STEMPEL-WAECHTER: true, wenn ein Abgleich über die Frist läuft oder (mit Stand-Zugang) seit haengtNachMs keiner begann.
  haengt(jetzt = Date.now()) {
    if (this.stopping) return false;
    if (this.busy && this._busySeit && jetzt - this._busySeit > this.flushFrist + 5000) return true;
    if (this.standWeg !== 'aktiv') return false;
    const bezug = this.lastAttemptAt ? Date.parse(this.lastAttemptAt) : this._erstelltUm;
    return jetzt - bezug > this.haengtNachMs;
  }
  async stop() { this.stopping=true; await this.busy; }
  flush(options = null) {
    if(this.stopping)return Promise.resolve({ok:false,acknowledged:0,error:'Der Manager-Dienst wird beendet. Buchungen bleiben gespeichert.'});
    if (this.busy) return options ? this.busy.then(() => this.flush(options)) : this.busy;
    const weg = options?.weg || 'fenster';
    const nr = ++this._lauf;
    this.lastAttemptAt = new Date().toISOString(); this._busySeit = Date.now();
    let uhr = null;
    const frist = new Promise((resolve) => { uhr = setTimeout(() => resolve({__haengt:true}), this.flushFrist); uhr.unref?.(); });
    this.busy = Promise.race([this.drain(options?.send || this.send, options?.readState || this.readState, nr), frist]).then((r) => {
      if (r && r.__haengt) {
        this._lauf++; // der hängende Abgleich ist ab jetzt veraltet
        this.lastHangAt = new Date().toISOString();
        this.lastError = `Die Übertragung ins Stempelbuch hing länger als ${Math.round(this.flushFrist / 1000)} s und wurde abgebrochen – sie wird automatisch neu angestoßen. Die Buchungen bleiben gespeichert.`;
        try { this.onHaenger({weg, frist:this.flushFrist}); } catch (e) { /* Anzeige darf nie stören */ }
        return {ok:false, acknowledged:0, error:this.lastError, haengt:true};
      }
      if (r && r.ok) { this.lastOkAt = new Date().toISOString(); this.lastOkWeg = weg; }
      return r;
    }).finally(() => {clearTimeout(uhr); this.busy = null; this._busySeit = null; this.onStatus(this.status());});
    return this.busy;
  }
  async drain(send, readState, nr) {
    // KC-STEMPEL-WAECHTER: Fehler erst am Ende und nur, solange dieser Abgleich noch der aktuelle ist
    const aktuell = () => nr === undefined || nr === this._lauf;
    let fehler = null;
    let acknowledged = 0;
    const quittiere = row => this.db.prepare('INSERT INTO time_clock_cloud_receipts(event_id, fingerprint, acknowledged_at) VALUES (?, ?, ?) ON CONFLICT(event_id) DO UPDATE SET fingerprint=excluded.fingerprint, acknowledged_at=excluded.acknowledged_at')
      .run(row.event.id, row.fingerprint, new Date().toISOString());
    try {
      const rows = this.pending().slice(0,100);
      for (const row of rows) if (!row.event.credential) fehler='Mitgliedsnummer fehlt. Bitte die Stechuhr-Zugänge im PC-Manager aktualisieren.';
      const sendbar = rows.filter(row => row.event.credential);
      // KC-KASSE-SPARSAM (18.11.2026): mehrere Buchungen in EINEM Aufruf (kc_dp_stempel_kasse_melden nimmt
      // bis zu 100 und schreibt alle oder keine). Lehnt die Zentrale eine davon ab, wie bisher einzeln senden,
      // damit eine fehlerhafte Buchung die anderen nicht aufhält.
      let einzeln = sendbar;
      if (sendbar.length > 1 && !this.stopping && aktuell()) {
        let response = null;
        try { response = await send(sendbar.map(row => row.event)); }
        catch (error) { if (!error.eventRejected) throw error; }
        if (response) {
          if (response.ok !== true || response.contract !== 'KC_DP_STEMPEL_KASSE_V1' || !Array.isArray(response.accepted)) {
            throw new Error('Die zentrale Bestätigung fehlt. Die Buchung bleibt für den nächsten Versuch gespeichert.');
          }
          for (const row of sendbar) if (response.accepted.includes(row.event.id)) { quittiere(row); acknowledged++; }
          einzeln = sendbar.filter(row => !response.accepted.includes(row.event.id));
        }
      }
      for (const row of einzeln) {
        if(this.stopping||!aktuell())break;
        let response;
        try { response=await send([row.event]); }
        catch(error){
          if(error.eventRejected){fehler=error.message;continue;}
          throw error;
        }
        if (response?.ok !== true || response.contract !== 'KC_DP_STEMPEL_KASSE_V1' ||
            !Array.isArray(response.accepted) || !response.accepted.includes(row.event.id)) {
          throw new Error('Die zentrale Bestätigung fehlt. Die Buchung bleibt für den nächsten Versuch gespeichert.');
        }
        quittiere(row);
        acknowledged++;
      }
      if (readState && !this.stopping && aktuell()) {
        const response=await readState();
        if(response?.contract!=='KC_DP_STEMPEL_KASSE_V1'||!Array.isArray(response.events))throw Error('Gemeinsamer Anmeldestand nicht bestätigt.');
        if(!aktuell())return {ok:false, acknowledged, veraltet:true}; // abgebrochener Abgleich schreibt den Anmeldestand nicht mehr
        const payload=JSON.stringify(response.events);
        const previous=this.db.prepare('SELECT payload FROM time_clock_shared_state WHERE id=1').get();
        if(previous?.payload!==payload){
          this.db.prepare('INSERT INTO time_clock_shared_state(id,payload) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(payload);
          this.db.prepare('UPDATE master_data SET revision=revision+1 WHERE id=1').run();
        }
      }
      if (!aktuell()) return {ok:false, acknowledged, veraltet:true};
      this.lastError = fehler;
      return {ok:!fehler, acknowledged, ...(fehler?{error:fehler}:{})};
    } catch (error) {
      if (!aktuell()) return {ok:false, acknowledged, veraltet:true};
      this.lastError = error.message;
      return {ok:false, acknowledged, error:this.lastError};
    }
  }
}
module.exports = {TimeClockCloudQueue, FLUSH_FRIST_MS, HAENGT_NACH_MS};
