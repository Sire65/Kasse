// KC Sync Baustufe 2.2 – Kassen-Companion (natives Programm, kein Browser-Tab, löst A-01).
// mDNS/DNS-SD-Suche ist gezielt auf die GEPINNTE Manager-ID gefiltert (A-03) - findet die
// Suche einen Dienst mit abweichender ID oder abweichendem Fingerprint, wird er ignoriert,
// nie automatisch übernommen.
'use strict';
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Bonjour } = require('bonjour-service');
const { openDeviceDb } = require('./db');
const KassenHerkunft = require('../manager-companion/herkunft.js'); // r143 (H1): dasselbe Herkunfts-Tor wie 47392

const SERVICE_TYPE = 'kcsync';
const API_VERSION = '1.0';
// Vorrat an Gutscheinnummern: unter MIN wird auf TARGET aufgefuellt.
const VOUCHER_STOCK_MIN = 10;
const VOUCHER_STOCK_TARGET = 40;
const API_MAJOR = API_VERSION.split('.')[0];

class DeviceCompanion {
  constructor({ dbPath = ':memory:', sicherungsOrdner = null } = {}) {
    this.db = openDeviceDb(dbPath);
    // KC-KASSE-SICHERUNG-AN-PC: Ablage für Sicherungen, die das Tablet herüberschickt - neben der Kassen-Datenbank,
    // also im Datenordner, der ohnehin gesichert wird. Ohne Datei-Datenbank (Tests im Speicher) gibt es keine Ablage.
    this.sicherungsOrdner = sicherungsOrdner || (dbPath && dbPath !== ':memory:' ? path.join(path.dirname(path.resolve(dbPath)), 'tablet-sicherungen') : null);
    this._ensureIdentity();
    this.knownManagerHost = null; // {host, port} der zuletzt erfolgreich erreichten Adresse
    // Mehrgeräte-Betrieb: erkennt, wenn ein ZWEITES physisches Gerät dieselbe Kassen-Adresse
    // nutzt (z.B. versehentlich dieselbe Tablet-Adresse zweimal geöffnet). Rein im
    // Arbeitsspeicher - kein hartes Sperren, nur eine Warnung fuer beide Seiten.
    this._activeSession = null; // { sessionId, lastSeenAt }
  }

  _ensureIdentity() {
    const row = this.db.prepare('SELECT * FROM device_identity WHERE id = 1').get();
    if (row) { this.deviceInstanceId = row.device_instance_id; this.sequenceNumber = row.sequence_number; return; }
    this.deviceInstanceId = crypto.randomUUID();
    this.sequenceNumber = 0;
    this.db.prepare('INSERT INTO device_identity (id, device_instance_id, sequence_number) VALUES (1, ?, 0)')
      .run(this.deviceInstanceId);
  }

  get pinned() {
    const row = this.db.prepare('SELECT pinned_manager_id, pinned_fingerprint, credential_id, pending_rotation_nonce, resume_key FROM device_identity WHERE id = 1').get();
    return { managerId: row.pinned_manager_id, fingerprint: row.pinned_fingerprint, credentialId: row.credential_id, pendingRotationNonce: row.pending_rotation_nonce, resumeKey: row.resume_key };
  }

  // Mehrgeräte-Betrieb am Marktstand: Zugangs-Schlüssel für den lokalen Status-/Ereignis-Server,
  // wenn er (für ein Tablet als eigene Kasse) auch aus dem WLAN erreichbar ist - ersetzt dort
  // "läuft auf demselben Rechner" als Vertrauensgrenze. Wird beim ersten Zugriff einmalig
  // erzeugt und bleibt danach über Neustarts stabil.
  get kasseAccessToken() {
    const row = this.db.prepare('SELECT kasse_access_token FROM device_identity WHERE id = 1').get();
    if (row.kasse_access_token) return row.kasse_access_token;
    const token = crypto.randomBytes(24).toString('base64url');
    this.db.prepare('UPDATE device_identity SET kasse_access_token = ? WHERE id = 1').run(token);
    return token;
  }

  // Sicherheitsebene 2: Nachrichtenverschlüsselung für den lokalen Tablet<->Kasse-Kanal (bisher
  // unverschlüsseltes HTTP, bewusst so gebaut um Browser-Zertifikatswarnungen bei
  // selbstsignierten Zertifikaten zu vermeiden - siehe Sicherheitskonzept). Der Schlüssel wird
  // aus dem bereits vorhandenen Zugangs-Schlüssel abgeleitet (SHA-256) - kein neuer Austausch
  // noetig, beide Seiten kennen den Zugangs-Schlüssel bereits. AES-256-GCM (Web-Crypto-Standard),
  // mit Zeitstempel im Klartext-Anteil gegen Replay-Angriffe (eine mitgeschnittene, spaeter
  // wiederholte Nachricht wird als zu alt erkannt und abgelehnt).
  _encryptionKey() {
    return crypto.createHash('sha256').update(this.kasseAccessToken).digest();
  }

  // Entschlüsselt eine eingehende Nachricht, falls sie verschlüsselt ankam (erkennbar am Feld
  // "encrypted"). Unverschlüsselte Nachrichten werden weiterhin akzeptiert (Rückwärtskompatibilität
  // waehrend der Umstellung, z.B. wenn Kasse und Tablet noch unterschiedliche Dateiversionen
  // haben) - liefert dafuer aber KEINE Wiedergabeschutz-Garantie.
  _decryptIfNeeded(parsed) {
    if (!parsed?.encrypted) return parsed;
    try {
      const key = this._encryptionKey();
      const iv = Buffer.from(parsed.iv, 'base64');
      const data = Buffer.from(parsed.data, 'base64');
      const tag = data.subarray(data.length - 16);
      const ciphertext = data.subarray(0, data.length - 16);
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      const inner = JSON.parse(plaintext);
      // Replay-Schutz: eine mitgeschnittene, spaeter wiederholte Nachricht ist aelter als 60s alt.
      if (typeof inner.ts !== 'number' || Math.abs(Date.now() - inner.ts) > 60000) {
        throw new Error('nachricht_zu_alt_oder_zeitstempel_fehlt');
      }
      return inner.payload;
    } catch (err) {
      throw new Error('entschluesselung_fehlgeschlagen: ' + err.message);
    }
  }

  // KC-KASSE-UHR-ABWEICHUNG (18.12.2026): Geht die Uhr eines Tablets mehr als 60 Sekunden anders als die dieses
  // Rechners, lehnte der Wiedergabeschutz oben JEDE Buchung ab - ohne dass es jemand merkte. Der Schutz bleibt
  // unveraendert. Neu: bei genau dieser Ablehnung (die Nachricht war also mit dem richtigen Schluessel verschluesselt)
  // nennt der Dienst seine Uhrzeit - verschluesselt mit demselben Schluessel, damit sie niemand im WLAN faelschen
  // kann. Die Kasse rechnet den Abstand ein und sendet neu. Das Feld heisst bewusst anders als "ts"/"payload":
  // die Auskunft kann nie als Buchung zurueckgespielt werden.
  _uhrNachweis() {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this._encryptionKey(), iv);
    const daten = Buffer.concat([cipher.update(JSON.stringify({ serverTime: Date.now() }), 'utf8'), cipher.final(), cipher.getAuthTag()]);
    return { iv: iv.toString('base64'), data: daten.toString('base64') };
  }

  // Kopplung per QR-Einmaltoken (A-02). Der Fingerprint kommt aus dem QR-Code selbst
  // (out-of-band, dort steht er neben Token/Adresse) - er wird NICHT aus einer ersten, noch
  // ungesicherten /health-Antwort übernommen. Schon der allererste Kontakt wird also gegen
  // einen unabhängig bekannten Fingerprint geprüft.
  async pair({ pairingToken, expectedFingerprint, host, port, registerLabel }) {
    if (!expectedFingerprint) throw new Error('expectedFingerprint_required'); // kein blindes Erstvertrauen
    const health = await this._request({ host, port }, 'GET', '/api/v1/health', undefined, {}, expectedFingerprint);
    if (health.publicKeyFingerprint !== expectedFingerprint) throw new Error('manager_identity_mismatch');
    const res = await this._request({ host, port }, 'POST', '/api/v1/pair', {
      pairingToken, deviceInstanceId: this.deviceInstanceId, registerLabel: registerLabel || 'Kasse (Prototyp)',
    }, {}, expectedFingerprint);
    if (res.error) throw new Error(res.error);
    // Ab hier gepinnt: künftige Verbindungen müssen managerId UND Fingerprint bestätigen (A-03).
    // Befund H-01 (Sechster Nachprüfbericht): der bei der Kopplung separat ausgegebene
    // Wiederherstellungsnachweis wird von hier an für jede spätere Rotation zusätzlich zum
    // Bearer-Credential benötigt - er wird NIE über denselben Kanal wie reguläre Sync-Aufrufe
    // erneut übertragen, nur bei Kopplung und bei jeder erfolgreichen Rotation neu ausgegeben.
    this.db.prepare('UPDATE device_identity SET pinned_manager_id = ?, pinned_fingerprint = ?, credential_id = ?, resume_key = ? WHERE id = 1')
      .run(health.managerId, health.publicKeyFingerprint, res.credentialId, res.resumeKey);
    this.knownManagerHost = { host, port };
    // Befund T-01: die Ausweich-Adresse ist jetzt automatisch Teil jeder Kopplung, nicht ein
    // separater, leicht vergessener manueller Schritt - besonders wichtig auf Plattformen
    // (laut Prüfbericht: Windows), auf denen mDNS unzuverlässig sein kann. Die beim Pairing
    // ohnehin schon bekannte, per QR bestätigte Adresse wird direkt als Rückfallebene übernommen.
    this.setStaticFallback(host, port);
    return res;
  }

  // Manuelle Ausweich-Adresse hinterlegen/lesen (Befund T-01: mDNS ist plattformabhängig
  // unzuverlässig, u.a. unter Windows/Node v24 im Prüfbericht bestätigt) - dokumentierter,
  // expliziter Ausweg statt stillem Scheitern. Wird trotzdem beim Verbindungsaufbau gegen den
  // gepinnten Fingerprint geprüft, ist also kein Vertrauensbruch gegenüber A-03.
  setStaticFallback(host, port) {
    this.db.prepare('UPDATE device_identity SET static_fallback_host = ?, static_fallback_port = ? WHERE id = 1').run(host, port);
  }
  get staticFallback() {
    const row = this.db.prepare('SELECT static_fallback_host, static_fallback_port FROM device_identity WHERE id = 1').get();
    return row?.static_fallback_host ? { host: row.static_fallback_host, port: row.static_fallback_port } : null;
  }

  // Sucht per echtem mDNS/DNS-SD nach der GEPINNTEN Manager-ID (A-01, A-03). Kein Scan über
  // IP-Bereiche. Liefert null, wenn nichts Passendes innerhalb des Zeitlimits gefunden wird -
  // versucht danach, falls hinterlegt, die manuelle Ausweich-Adresse.
  async discoverPinnedManager(timeoutMs = 4000) {
    const pinned = this.pinned;
    if (!pinned.managerId) return null; // noch nicht gekoppelt - Discovery macht hier keinen Sinn
    const bonjour = new Bonjour();
    const mdnsResult = await new Promise((resolve) => {
      const browser = bonjour.find({ type: SERVICE_TYPE });
      const done = (result) => { browser.stop(); bonjour.destroy(); resolve(result); };
      browser.on('up', (svc) => {
        if (svc.txt?.managerId === pinned.managerId && svc.txt?.fingerprint === pinned.fingerprint) {
          const addr = svc.addresses?.find((a) => a.includes('.')) || svc.host;
          done({ host: addr, port: svc.port });
        }
        // Dienste mit abweichender ID/Fingerprint werden bewusst ignoriert (A-03) - kein Fallback-Raten
      });
      setTimeout(() => done(null), timeoutMs);
    });
    if (mdnsResult) return mdnsResult;

    const fallback = this.staticFallback;
    if (!fallback) return null;
    try {
      const health = await this._request(fallback, 'GET', '/api/v1/health', undefined, {}, pinned.fingerprint);
      if (health.managerId === pinned.managerId && health.publicKeyFingerprint === pinned.fingerprint) return fallback;
    } catch (e) { /* Ausweich-Adresse nicht erreichbar oder falscher Manager - kein Ausweg */ }
    return null;
  }

  /* KC-BONNUMMER-JE-KASSE (r144, PRUEFUNG_FUENF H4): Die Bonnummer zaehlt das Tablet selbst (nextBon gehoert dem Geraet).
     Ein Ersatz-Tablet, das den Zettel KASSE-03 scannt, begann deshalb wieder bei seinem eigenen Stand (ab Werk 123) und
     vergab Bonnummern dieser Kasse doppelt. Der Kassen-Dienst merkt sich jetzt je Kassen-Kennung die hoechste gemeldete
     Bonnummer (local_settings, bleibt beim Marktstart-Aufraeumen erhalten) und nennt sie dem Tablet: beim Start
     (/kc-sync-hoechste-bon) und in jeder Antwort auf eine Buchung. Das Tablet zaehlt dann nie darunter weiter. */
  _bonNummer(payload) {
    if (!payload || typeof payload !== 'object' || payload.kcArt || payload.training) return null;
    const nr = String(payload.bonNumber ?? payload.bon ?? '');
    const id = String(payload.registerId || '');
    return /^\d{1,12}$/.test(nr) && id ? { id, nr: Number(nr) } : null;
  }
  _hoechsteBonMerken(payload) {
    const b = this._bonNummer(payload); if (!b) return;
    const schluessel = 'hoechste_bon:' + b.id;
    const alt = this.db.prepare('SELECT value FROM local_settings WHERE key = ?').get(schluessel);
    if (alt && Number(alt.value) >= b.nr) return;
    this.db.prepare('INSERT INTO local_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(schluessel, String(b.nr));
  }
  hoechsteBon(registerId) {
    const id = String(registerId || ''); if (!id) return null;
    const schluessel = 'hoechste_bon:' + id;
    let zeile = this.db.prepare('SELECT value FROM local_settings WHERE key = ?').get(schluessel);
    // Einmal nachtragen aus den Buchungen, die schon vor r144 in der Ablage lagen.
    if (!this.db.prepare("SELECT value FROM local_settings WHERE key = 'hoechste_bon_nachgetragen'").get()) {
      const vorhanden = {};
      for (const r of this.db.prepare("SELECT payload FROM outbox WHERE type = 'sale'").all()) {
        let p = null; try { p = JSON.parse(r.payload); } catch (e) { continue; }
        const b = this._bonNummer(p); if (b) vorhanden[b.id] = Math.max(vorhanden[b.id] || 0, b.nr);
      }
      this.db.exec('BEGIN IMMEDIATE');
      try {
        for (const [k, nr] of Object.entries(vorhanden)) this._hoechsteBonMerken({ registerId: k, bon: String(nr) });
        this.db.prepare("INSERT OR REPLACE INTO local_settings (key, value) VALUES ('hoechste_bon_nachgetragen', ?)").run(new Date().toISOString());
        this.db.exec('COMMIT');
      } catch (e) { this.db.exec('ROLLBACK'); throw e; }
      zeile = this.db.prepare('SELECT value FROM local_settings WHERE key = ?').get(schluessel);
    }
    return zeile && Number.isFinite(Number(zeile.value)) ? Number(zeile.value) : null;
  }

  recordEvent(type, payload) {
    const nextSeq = this.sequenceNumber + 1;
    const event = {
      eventId: crypto.randomUUID(),
      sequenceNumber: nextSeq,
      type,
      payload,
      createdAtDeviceTime: new Date().toISOString(),
    };
    // Beleg + Outbox-Eintrag + Sequenznummer-Fortschreibung ECHT atomar: entweder alles drei
    // oder nichts, nie ein inkonsistenter Zwischenstand.
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare(
        'INSERT INTO outbox (event_id, sequence_number, type, payload, created_at_device, status) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(event.eventId, event.sequenceNumber, type, JSON.stringify(payload), event.createdAtDeviceTime, 'pending');
      this.db.prepare('UPDATE device_identity SET sequence_number = ? WHERE id = 1').run(nextSeq);
      if (type === 'sale') this._hoechsteBonMerken(payload); // r144 (PRUEFUNG_FUENF H4) - in derselben Transaktion
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.sequenceNumber = nextSeq;
    this._localWriteSeq = (this._localWriteSeq || 0) + 1; this._lastLocalWriteAt = Date.now(); // Baustufe 3/4: Aktivitäts-LED
    return event.eventId;
  }

  pendingCount() {
    return this.db.prepare("SELECT COUNT(*) AS n FROM outbox WHERE status = 'pending'").get().n;
  }
  // Befund N-06: Sichtbarkeit für den Betreiber statt stillem Verwerfen - fiskalische Ereignisse
  // dürfen nicht unbemerkt verschwinden, auch wenn sie nicht automatisch nachgeliefert werden.
  deadLetterEvents() {
    return this.db.prepare("SELECT event_id, sequence_number, type, attempts, last_error FROM outbox WHERE status IN ('dead_letter','oversized')").all();
  }

  // Baustufe 3: Speichergrenze - bereits vom Manager bestätigte (acked) Einträge haben nach
  // Ablauf der Aufbewahrungsfrist keinen fachlichen Wert mehr (die Deduplizierung läuft über
  // den Manager, nicht über die lokale Outbox) und würden die Kassen-Datenbank sonst über
  // Monate hinweg unbegrenzt wachsen lassen. dead_letter/oversized bleiben unangetastet, bis
  // der Betreiber sie bewusst bearbeitet hat.
  // KC-DB-AUFRAEUMEN (A4): optional opt = { maxZeilen } - höchstens so viele Zeilen je Aufruf (täglicher Lauf in Portionen,
  // aufraeumen-taeglich.js). Gelöscht wird weiterhin NUR 'acked' (vom Manager bestätigt); pending/dead_letter/oversized nie.
  pruneAcked(retentionDays = 30, opt = null) {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 3600 * 1000).toISOString();
    if (opt && typeof opt === 'object') {
      const n = Math.max(1, Math.floor(Number(opt.maxZeilen) || 2000));
      const r = this.db.prepare("DELETE FROM outbox WHERE rowid IN (SELECT rowid FROM outbox WHERE status = 'acked' AND created_at_device < ? ORDER BY rowid LIMIT ?)").run(cutoff, n);
      return { pruned: r.changes };
    }
    const result = this.db.prepare("DELETE FROM outbox WHERE status = 'acked' AND created_at_device < ?").run(cutoff);
    return { pruned: result.changes };
  }

  // Erneuert das Credential über das bereits vorhandene, gültige Credential - kein erneutes
  // QR-Scannen nötig.
  //
  // Befund (Vierter Nachprüfbericht) + D-03 gemeinsam neu durchdacht: der bisherige
  // Nonce-Mechanismus wurde entfernt (siehe ausführliche Begründung im Manager). Das erneute
  // Vorweisen desselben alten, noch gültigen Credentials ist die einzig sinnvolle Berechtigung,
  // die an dieser Stelle geprüft werden kann - eine Wiederholung nach einer verlorenen Antwort
  // funktioniert dadurch automatisch, ohne dass die Kasse sich zusätzlich einen Nonce merken muss.
  async rotateCredential() {
    const pinned = this.pinned;
    if (!pinned.credentialId) throw new Error('not_paired');
    const target = this.knownManagerHost || (await this.discoverPinnedManager());
    if (!target) throw new Error('unreachable');

    const res = await this._request(target, 'POST', '/api/v1/credential/rotate', {},
      { 'X-KC-Credential': pinned.credentialId, 'X-KC-Resume-Key': pinned.resumeKey || '' }, pinned.fingerprint);
    if (res.error) throw new Error(res.error);
    this.db.prepare('UPDATE device_identity SET credential_id = ?, resume_key = ? WHERE id = 1').run(res.credentialId, res.resumeKey || pinned.resumeKey);
    return res;
  }

  async _syncInternal() {
    const MAX_BATCH_SIZE = 200; // muss zur Server-Obergrenze passen (siehe manager-companion/index.js)
    const MAX_BATCH_BYTES = 200 * 1024; // etwas Sicherheitsabstand zum 256-KB-Serverlimit
    const pinned = this.pinned;
    if (!pinned.credentialId) return { synced: 0, reason: 'not_paired' };

    let target = this.knownManagerHost;
    if (target) {
      const health = await this._request(target, 'GET', '/api/v1/health', undefined, {}, pinned.fingerprint).catch(() => null);
      if (!health || health.managerId !== pinned.managerId || health.publicKeyFingerprint !== pinned.fingerprint) {
        target = null; // gemerkte Adresse ungültig, falscher Manager, oder TLS-Fingerprint weicht ab
      }
    }
    if (!target) {
      target = await this.discoverPinnedManager();
      if (!target) return { synced: 0, reason: 'unreachable' };
      this.knownManagerHost = target;
    }

    const pendingRows = this.db.prepare("SELECT * FROM outbox WHERE status = 'pending' ORDER BY sequence_number").all();
    const allEvents = pendingRows.map((r) => ({ eventId: r.event_id, sequenceNumber: r.sequence_number, type: r.type, payload: JSON.parse(r.payload), createdAtDeviceTime: r.created_at_device }));

    // Befund D-02: Batches wurden bisher mit JSON.stringify(ev).length gemessen - das zählt
    // UTF-16-Codeeinheiten, nicht die tatsächlich über das Netz gesendeten UTF-8-Bytes, und
    // ignoriert die Größe des umschließenden Anfragekörpers (deviceInstanceId, Klammern,
    // Kommata). Ein Batch mit Umlauten/Emoji/CJK-Zeichen konnte das Serverlimit dadurch
    // trotzdem überschreiten. Jetzt wird der TATSÄCHLICH zu sendende Anfragekörper serialisiert
    // und mit Buffer.byteLength(...,'utf8') gemessen.
    const bodyBytes = (events) => Buffer.byteLength(JSON.stringify({ deviceInstanceId: this.deviceInstanceId, events }), 'utf8');
    const batches = [];
    let current = [];
    const markOversized = this.db.prepare("UPDATE outbox SET status = 'oversized' WHERE event_id = ?");
    for (const ev of allEvents) {
      const singleEventBytes = bodyBytes([ev]);
      if (singleEventBytes > MAX_BATCH_BYTES) {
        // Ein einzelnes Ereignis, das für sich allein schon das Limit sprengt, kann in keinem
        // Batch jemals ankommen - würde sonst bei jedem sync()-Versuch erneut hängen bleiben.
        // Wird als 'oversized' markiert (nicht mehr 'pending'), damit es nicht endlos wiederholt
        // wird. Vollständige Wiederherstellung/Bearbeitung dieses Zustands ist Teil des noch
        // offenen Befunds N-06 (Dead-Letter) und hier bewusst nicht vollständig gelöst.
        markOversized.run(ev.eventId);
        console.error(`[KC Sync] Einzelnes Ereignis ${ev.eventId} überschreitet allein das Batch-Limit (${singleEventBytes} Bytes) und wurde als 'oversized' markiert.`);
        continue;
      }
      const candidate = [...current, ev];
      if (current.length && (candidate.length > MAX_BATCH_SIZE || bodyBytes(candidate) > MAX_BATCH_BYTES)) {
        batches.push(current); current = [ev];
      } else {
        current = candidate;
      }
    }
    if (current.length) batches.push(current);
    // Befund (Gate-B-Schlusskorrektur 1): auch OHNE neue Verkäufe muss sich die Kasse beim
    // Manager melden - sonst werden Dead-Letter-Aktionen (B3-M02) nie abgeholt, solange zufällig
    // keine neuen Ereignisse anfallen. Ein leerer "Check-in"-Batch übernimmt diese Rolle, ohne
    // dass echte Nutzdaten gesendet werden müssen.
    if (!batches.length) batches.push([]);

    let totalSynced = 0, lastReason = 'empty';
    for (const events of batches) {
      let res;
      try {
        res = await this._request(target, 'POST', '/api/v1/sync/push',
          { deviceInstanceId: this.deviceInstanceId, events },
          { 'X-KC-Credential': pinned.credentialId },
          pinned.fingerprint
        );
      } catch (e) { return { synced: totalSynced, reason: totalSynced ? 'partial_network_error' : 'network_error' }; } // bereits gesendete Batches bleiben bestätigt, Rest bleibt 'pending'

      if (res.error) {
        if (res.error === 'credential_revoked') {
          this.db.prepare('UPDATE device_identity SET credential_id = NULL WHERE id = 1').run(); // erzwingt Neukopplung (A-02)
        }
        return { synced: totalSynced, reason: res.error };
      }
      const done = [...(res.acknowledged || []), ...(res.duplicates || [])];
      const markAcked = this.db.prepare("UPDATE outbox SET status = 'acked' WHERE event_id = ?");
      for (const eventId of done) markAcked.run(eventId);

      // Befund B3-M02 (Betriebs-Gate B): "retry"/"discard" waren bisher reine Wünsche im
      // Manager-Protokoll ohne tatsächliche Wirkung auf der Kasse. Wird jetzt hier wirklich
      // angewendet: "retry" gibt dem Ereignis eine neue Chance (zurück auf 'pending', damit der
      // nächste sync()-Lauf es erneut versucht), "discard" schließt es endgültig von weiteren
      // Versuchen aus. Die Bestätigung geht über einen kleinen, sofortigen Folgeaufruf zurück,
      // damit dieselbe Aktion nicht bei jedem weiteren Sync erneut zugestellt wird.
      if (Array.isArray(res.pendingDeadLetterActions) && res.pendingDeadLetterActions.length) {
        const retryEvent = this.db.prepare("UPDATE outbox SET status = 'pending', attempts = 0, last_error = NULL WHERE event_id = ? AND status IN ('dead_letter','oversized')");
        const discardEvent = this.db.prepare("UPDATE outbox SET status = 'discarded' WHERE event_id = ? AND status IN ('dead_letter','oversized')");
        for (const dla of res.pendingDeadLetterActions) {
          if (dla.action === 'retry') retryEvent.run(dla.event_id);
          else if (dla.action === 'discard') discardEvent.run(dla.event_id);
        }
        try {
          await this._request(target, 'POST', '/api/v1/sync/push',
            { deviceInstanceId: this.deviceInstanceId, events: [], acknowledgedDeadLetterActionIds: res.pendingDeadLetterActions.map((a) => a.id) },
            { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
        } catch (e) { /* Bestätigung nicht angekommen - Manager liefert die Aktion beim nächsten Sync einfach erneut, bereits angewendet ist sie lokal trotzdem */ }
      }

      // Befund N-06: dauerhaft ungültige Ereignisse (strukturell falsch, echter Sequenzkonflikt)
      // wurden bisher endlos wiederholt, weil nur 'acknowledged'/'duplicates' lokal abgeschlossen
      // wurden. Permanent abgelehnte Ereignisse gehen jetzt in einen "dead_letter"-Ruhezustand
      // (analog zum bereits vorhandenen 'oversized'-Zustand) statt bei jedem Sync erneut Bandbreite
      // und Serverzeit zu verbrauchen. Fiskalische Ereignisse werden dabei NICHT stillschweigend
      // gelöscht, nur von der automatischen Wiederholung ausgenommen - für den Betreiber bleiben
      // sie über deadLetterEvents() sichtbar und einsehbar.
      const markDeadLetter = this.db.prepare("UPDATE outbox SET status = 'dead_letter', attempts = attempts + 1, last_error = ? WHERE event_id = ?");
      const bumpAttempts = this.db.prepare("UPDATE outbox SET attempts = attempts + 1, last_error = ? WHERE event_id = ?");
      for (const r of (res.rejected || [])) {
        if (!r || !r.eventId) continue;
        if (r.permanent) markDeadLetter.run(r.reason || 'rejected', r.eventId);
        else bumpAttempts.run(r.reason || 'rejected', r.eventId);
      }

      // Befund M-01 (Sechster Nachprüfbericht): der Manager kann bei Verwendung eines noch
      // im Altformat vorliegenden Credentials eine automatische Aufwertung mitteilen - wird
      // sie mitgeschickt, übernimmt die Kasse das neue Credential sofort und transparent für
      // alle künftigen Aufrufe, ohne dass ein Betreiber manuell eingreifen muss.
      if (res.credentialUpgrade?.credentialId) {
        this.db.prepare('UPDATE device_identity SET credential_id = ?, resume_key = COALESCE(?, resume_key) WHERE id = 1')
          .run(res.credentialUpgrade.credentialId, res.credentialUpgrade.resumeKey || null);
      }

      totalSynced += done.length;
      lastReason = done.length ? 'ok' : 'no_progress';
      if (!done.length) break; // kein Fortschritt in diesem Batch - nicht endlos weiterversuchen
    }
    return { synced: totalSynced, reason: lastReason };
  }

  // Baustufe 3: äußere Hülle um die eigentliche Synchronisation, die für die Ampel-/Aktivitäts-
  // Anzeige den Versuchs- und Erfolgszeitpunkt sowie eine etwaige Fehlerursache PERSISTENT
  // festhält (nicht nur im Arbeitsspeicher) - eine Oberfläche muss auch direkt nach einem
  // Neustart der Kasse den zuletzt bekannten, echten Zustand zeigen können, nicht "unbekannt".
  async sync() {
    const attemptAt = new Date().toISOString();
    this.db.prepare('UPDATE device_identity SET last_sync_attempt_at = ? WHERE id = 1').run(attemptAt);
    let result;
    try {
      result = await this._syncInternal();
    } catch (err) {
      this.db.prepare('UPDATE device_identity SET last_sync_error = ? WHERE id = 1').run(err.message);
      throw err;
    }
    if (result.reason === 'ok' || result.reason === 'empty' || result.reason === 'no_progress') {
      this.db.prepare('UPDATE device_identity SET last_sync_success_at = ?, last_sync_error = NULL WHERE id = 1').run(new Date().toISOString());
    } else {
      this.db.prepare('UPDATE device_identity SET last_sync_error = ? WHERE id = 1').run(result.reason);
    }
    // Stammdaten-Abruf ist bewusst NACHRANGIG zum eigentlichen, zuverlässigen Buchungs-Sync -
    // ein Problem hierbei (z. B. Manager kurz nicht erreichbar) darf den obigen, wichtigeren
    // Sync-Erfolg niemals verfälschen oder verzögern.
    try { await this._syncMasterData(); await this._syncDataKey(); } catch (e) { /* nächster Versuch beim nächsten Sync-Zyklus */ }
    try { await this._syncRemoteCommand(); } catch (e) { /* nächster Versuch beim nächsten Sync-Zyklus */ }
    try { await this._syncSoldOutStatus(); } catch (e) { /* nächster Versuch beim nächsten Sync-Zyklus */ }
    try { await this._syncZeiterfassungStatus(); } catch (e) { /* nächster Versuch beim nächsten Sync-Zyklus */ }
    try { await this._syncDienstplan(); } catch (e) { /* nächster Versuch beim nächsten Sync-Zyklus */ }
    try { await this._syncVoucherNumbers(); } catch (e) { /* nächster Versuch beim nächsten Sync-Zyklus */ }
    return result;
  }

  // Holt den Datenschlüssel dieser Kasse vom Manager und legt ihn lokal ab.
  //
  // So bekommt das Tablet ihn morgens, ohne dass jemand etwas eingibt - genau die Vorgabe:
  // keine zusätzlichen Schritte am Marktmorgen. Fehlt das Netz, öffnet die gedruckte Karte.
  async _syncDataKey() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    try {
      const antwort = await this._request(target, 'GET', '/api/v1/data-key', undefined,
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      if (antwort?.dataKey) {
        const setzen = this.db.prepare(`
          INSERT INTO local_settings (key, value) VALUES (?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value`);
        setzen.run('data_key', String(antwort.dataKey));
        setzen.run('data_key_ausgabe', String(antwort.ausgabe || 1));
      }
    } catch (e) { /* kein Schlüssel hinterlegt oder Manager weg - die Karte bleibt der Weg */ }
  }

  // Holt die aktuellen Stammdaten vom Manager, aber NUR wenn sich die Revisionsnummer
  // tatsächlich geändert hat (spart unnötige Übertragung bei jedem Sync-Zyklus).
  async _syncMasterData() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    // KC-SYNC-STAMMDATEN-SPARSAM (A2): die vorhandene Revision mitschicken - ist sie aktuell, antwortet der Manager nur mit der
    // Revision (ein paar Byte statt bis zu 2 MB alle 15 s). Ein älterer Manager kennt ?seit= nicht und schickt wie bisher alles.
    const vorher = this.db.prepare('SELECT revision FROM master_data_cache WHERE id = 1').get();
    const pfad = vorher && Number.isInteger(vorher.revision) ? `/api/v1/master-data?seit=${vorher.revision}` : '/api/v1/master-data';
    const antwort = await this._request(target, 'GET', pfad, undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
    if (!antwort || typeof antwort.revision !== 'number') return;
    if (antwort.unveraendert === true) return; // Kurzantwort: nie in den Zwischenspeicher schreiben
    const bisher = this.db.prepare('SELECT revision FROM master_data_cache WHERE id = 1').get();
    if (bisher && bisher.revision >= antwort.revision) return; // schon aktuell
    this.db.prepare(`
      INSERT INTO master_data_cache (id, groups_json, articles_json, packages_json, accounts_json, settings_json, revision, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET groups_json=excluded.groups_json, articles_json=excluded.articles_json, packages_json=excluded.packages_json, accounts_json=excluded.accounts_json, settings_json=excluded.settings_json, revision=excluded.revision, updated_at=excluded.updated_at
    `).run(JSON.stringify(antwort.groups || []), JSON.stringify(antwort.articles || []), JSON.stringify(antwort.packages || []), JSON.stringify(antwort.accounts || []), JSON.stringify(antwort.settings || {}), antwort.revision, antwort.updatedAt || new Date().toISOString());
    this._stammdatenStandNeu();
  }

  // KC-SYNC-STAMMDATEN-SPARSAM (A2): Kennung des zwischengespeicherten Stammdaten-Stands für die Tablets. Sie ändert sich bei
  // JEDEM Schreiben oder Löschen des Zwischenspeichers (auch bei „Stammdaten neu laden“ mit gleicher Revision) und bei jedem
  // Neustart dieses Dienstes - im Zweifel bekommt das Tablet also einmal zu viel die vollen Daten, nie zu wenig.
  _stammdatenStandNeu() {
    this._stammdatenStandNr = (this._stammdatenStandNr || 0) + 1;
    if (!this._stammdatenStart) this._stammdatenStart = crypto.randomBytes(6).toString('hex');
    this._stammdatenStand = `${this._stammdatenStart}.${this._stammdatenStandNr}`;
  }
  stammdatenStand(revision) {
    if (!this._stammdatenStand) this._stammdatenStandNeu();
    return `${revision}-${this._stammdatenStand}`;
  }

  // KC-FERNBEFEHL-QUITTUNG (r141, Paket F3): Warteschlange statt EINES Befehls im Arbeitsspeicher. Vorher überschrieb jeder
  // neue Befehl den vorigen (z. B. „sperren“ + „datenbank_leeren“ kurz nacheinander → einer ging verloren), und der Manager
  // zeigte schon beim Abholen „zugestellt“. Jetzt:
  //  - Abholen mit ?quittung=1: der Manager schickt alle offenen Befehle in Reihenfolge und behält sie, bis die Kasse quittiert.
  //  - Die Kasse bekommt sie einzeln in Reihenfolge (/kc-sync-pending-command?quittung=1, mit befehlId) und quittiert nach dem
  //    Ausführen (/kc-sync-command-ack). Erst dann geht die Quittung an den Manager. Ohne Quittung nach 60 s gibt es den
  //    Befehl noch einmal (Kasse neu geladen, bevor sie ihn ausführen konnte).
  //  - Ältere Kassen (ohne ?quittung=1): wie bisher – mit dem Aushändigen gilt der Befehl als zugestellt.
  //  - Älterer Manager (ohne befehlId): Befehl wird ohne Quittung durchgereicht wie bisher.
  // Die Warteschlange liegt nur im Arbeitsspeicher: nach einem Neustart dieses Dienstes schickt der Manager die nicht
  // quittierten Befehle einfach noch einmal.
  _befehlsSchlange() {
    if (!this._befehle) { this._befehle = []; this._befehlErledigt = new Set(); this._befehlQuittungOffen = new Set(); }
    return this._befehle;
  }
  async _syncRemoteCommand() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    const schlange = this._befehlsSchlange();
    for (const id of [...this._befehlQuittungOffen]) {
      if (await this._quittiereBefehl(id)) this._befehlQuittungOffen.delete(id); else break;
    }
    const antwort = await this._request(target, 'GET', '/api/v1/remote-command?quittung=1', undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
    const liste = Array.isArray(antwort?.befehle) ? antwort.befehle
      : (antwort?.befehl ? [{ id: antwort.befehlId ?? null, befehl: antwort.befehl }] : []);
    for (const b of liste) {
      if (!b || !b.befehl) continue;
      const id = b.id == null ? null : Number(b.id);
      if (id != null && (this._befehlErledigt.has(id) || schlange.some((x) => x.id === id))) continue;
      schlange.push({ id, befehl: String(b.befehl), ausgehaendigtUm: 0 });
      if (b.befehl === 'reload_stammdaten') {
        // Erzwingt beim nächsten Sync einen vollständigen Neuabruf, egal ob sich die
        // Revisionsnummer seitdem geändert hat - für den Fall, dass der Betreiber gezielt
        // "jetzt neu laden" ausgelöst hat, auch ohne echte inhaltliche Änderung.
        try { this.db.prepare('DELETE FROM master_data_cache WHERE id = 1').run(); } catch (e) { /* nicht kritisch */ }
        this._stammdatenStandNeu();
      }
    }
  }
  async _quittiereBefehl(id) {
    const pinned = this.pinned;
    const target = this.knownManagerHost;
    if (!pinned.credentialId || !target) return false;
    try {
      await this._request(target, 'POST', '/api/v1/remote-command/ack', { befehlId: id }, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      return true;
    } catch (e) { return false; }
  }
  // Nächster Befehl für die Kasse. Streng in Reihenfolge: solange der vorderste ausgehändigt und noch nicht quittiert ist
  // (höchstens 60 s), kommt nichts Neues.
  _befehlAushaendigen(mitQuittung, jetzt = Date.now()) {
    const schlange = this._befehlsSchlange();
    const vorn = schlange[0];
    if (!vorn) return { befehl: null };
    if (!mitQuittung || vorn.id == null) {
      schlange.shift();
      if (vorn.id != null) this._befehlFertig(vorn.id); // ältere Kasse: Aushändigen = zugestellt (wie bisher)
      return { befehl: vorn.befehl };
    }
    if (vorn.ausgehaendigtUm && jetzt - vorn.ausgehaendigtUm < 60000) return { befehl: null, wartetAufQuittung: true };
    vorn.ausgehaendigtUm = jetzt;
    return { befehl: vorn.befehl, befehlId: vorn.id };
  }
  _befehlFertig(id) {
    const schlange = this._befehlsSchlange();
    const i = schlange.findIndex((x) => x.id === id);
    if (i >= 0) schlange.splice(i, 1);
    this._befehlErledigt.add(id);
    if (this._befehlErledigt.size > 500) this._befehlErledigt.delete(this._befehlErledigt.values().next().value);
    this._befehlQuittungOffen.add(id);
    this._quittiereBefehl(id).then((ok) => { if (ok) this._befehlQuittungOffen.delete(id); }, () => {});
  }

  // Vorrat an signierten Gutscheinnummern auffuellen.
  //
  // Nachgefuellt wird nur, wenn der Vorrat zur Neige geht - nicht bei jedem Zyklus. Der
  // Manager vergibt die Nummern fortlaufend und merkt sich jede einzelne; jede unnoetig
  // abgeholte Nummer waere eine Luecke in der Nummernfolge, die spaeter niemand erklaeren kann.
  async _syncVoucherNumbers() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    const vorhanden = this.db.prepare('SELECT COUNT(*) AS n FROM voucher_number_stock').get().n;
    if (vorhanden >= VOUCHER_STOCK_MIN) return;
    const antwort = await this._request(target, 'GET', `/api/v1/voucher-numbers?anzahl=${VOUCHER_STOCK_TARGET - vorhanden}`,
      undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
    const nummern = Array.isArray(antwort?.nummern) ? antwort.nummern : [];
    if (!nummern.length) return;
    const einfuegen = this.db.prepare(
      'INSERT OR IGNORE INTO voucher_number_stock (code, qr, fetched_at) VALUES (?, ?, ?)');
    const jetzt = new Date().toISOString();
    for (const n of nummern) {
      if (n?.nummer && n?.qr) einfuegen.run(String(n.nummer), String(n.qr), jetzt);
    }
  }

  async _syncSoldOutStatus() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    const antwort = await this._request(target, 'GET', '/api/v1/sold-out-status', undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
    if (!antwort || !Array.isArray(antwort.ausverkauft)) return;
    this._ausverkauftListe = antwort.ausverkauft;
  }

  // Anwesenheits-Ampel: holt die Zeitbuchungen ALLER Kassen vom Manager, damit die eigene
  // Kasse eine LED je Pseudonym zeigen kann, die auch weiss, wer an einer ANDEREN Kasse
  // gestempelt hat - nicht nur an sich selbst. Bleibt bei Fehlschlag beim zuletzt bekannten
  // Stand (kein Absturz, keine leere Anzeige nur wegen eines einzelnen verpassten Zyklus).
  async _syncZeiterfassungStatus() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    const antwort = await this._request(target, 'GET', '/api/v1/zeiterfassung-status', undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
    if (!antwort || !Array.isArray(antwort.ereignisse)) return;
    this._zeiterfassungEreignisse = antwort.ereignisse;
  }

  // Dienstplan (Sollplan aus dp2, ueber den PC-Manager) - fuer die Kalender-/Blaetterpfeil-
  // Ansicht in der Kasse, frei einsehbar fuer alle Kollegen.
  async _syncDienstplan() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return;
    const antwort = await this._request(target, 'GET', '/api/v1/dienstplan', undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
    if (!antwort || !Array.isArray(antwort.schichten)) return;
    const jetzt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO dienstplan_cache (id, schichten_json, revision, event_id, source_updated_at, manager_updated_at, cached_at)
      VALUES (1, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        schichten_json=excluded.schichten_json,
        revision=excluded.revision,
        event_id=excluded.event_id,
        source_updated_at=excluded.source_updated_at,
        manager_updated_at=excluded.manager_updated_at,
        cached_at=excluded.cached_at
    `).run(
      JSON.stringify(antwort.schichten),
      Number(antwort.revision || 0),
      antwort.eventId || null,
      antwort.sourceUpdatedAt || null,
      antwort.updatedAt || null,
      jetzt
    );
  }

  // Baustufe 3: liefert den Zustand für die Ampel neben dem Hamburger-Menü. Grün = online und
  // synchronisiert, Rot = Offlinebetrieb, Gelb = Problem oder Rückstau - genau die drei vom
  // Betreiber vorgegebenen Zustände, aus tatsächlich beobachtetem Verhalten abgeleitet, nicht
  // nur aus dem letzten Sync-Versuch allein.
  //
  // Befund B3-M03 (Betriebs-Gate B): Grün bedeutete bisher nur "der LETZTE Versuch war
  // erfolgreich" - ohne neuen Versuch blieb die Ampel unbegrenzt Grün, selbst wenn der Manager
  // inzwischen ausgefallen ist und das schlicht noch nicht bemerkt wurde. Grün gilt jetzt nur
  // noch INNERHALB einer Frischegrenze; danach gilt der Status als veraltet (Gelb), bis ein
  // neuer Versuch ihn bestätigt oder widerlegt.
  connectionStatus(freshnessWindowMs = 5 * 60 * 1000) {
    const row = this.db.prepare('SELECT last_sync_attempt_at, last_sync_success_at, last_sync_error FROM device_identity WHERE id = 1').get();
    const pending = this.pendingCount();
    const deadLetters = this.deadLetterEvents().length;
    if (!row.last_sync_attempt_at) return { color: 'gelb', reason: 'noch_kein_sync_versuch' };
    const successRecent = row.last_sync_success_at && row.last_sync_success_at >= row.last_sync_attempt_at;
    if (!successRecent) return { color: 'rot', reason: row.last_sync_error || 'offline' };
    const ageMs = Date.now() - new Date(row.last_sync_success_at).getTime();
    if (ageMs > freshnessWindowMs) return { color: 'gelb', reason: 'status_veraltet', ageMs };
    if (deadLetters > 0) return { color: 'gelb', reason: 'dead_letter_ereignisse_vorhanden', count: deadLetters };
    if (pending > 20) return { color: 'gelb', reason: 'rueckstau', count: pending }; // deutlich mehr als ein normaler Zwischenstand
    return { color: 'gruen', reason: 'online_synchronisiert' };
  }

  // Baustufe 3: zweite, unabhängige Aktivitäts-LED für lokale Speicherung und Netzwerkverkehr -
  // zeigt ob die Kasse gerade tatsächlich etwas TUT (schreibt/sendet), unabhängig vom
  // grundsätzlichen Verbindungszustand der ersten Ampel.
  // Befund B4-M01 (Baustufe-4-LED-Prüfbericht): ein kurzlebiger Boolean (nur für 2 Sekunden
  // "wahr") konnte eine Aktivität verpassen, die zwischen zwei Abfragen der Oberfläche begann
  // UND endete. Jetzt monotone Zähler statt eines ablaufenden Zustands - die Oberfläche
  // vergleicht den zuletzt gesehenen Zählerstand mit dem aktuellen und erkennt dadurch JEDE
  // Aktivität seit der letzten Abfrage, egal wie kurz sie war, statt nur zufällig getroffene.
  activityStatus() {
    return {
      localStorageWriteCount: this._localWriteSeq || 0,
      lastLocalWriteAt: this._lastLocalWriteAt || null,
      networkActivityCount: this._networkActivitySeq || 0,
      lastNetworkActivityAt: this._lastNetworkActivityAt || null,
    };
  }

  // Baustufe 4: lokaler Status-Server für die im Browser laufende Kassenoberfläche. Die Kasse
  // selbst ist eine Webseite (index.html/app.js), device-companion läuft als eigener, lokaler
  // Node-Prozess daneben - die Oberfläche kann also nicht direkt auf diese Klasse zugreifen,
  // sondern fragt periodisch diesen kleinen, NUR auf 127.0.0.1 lauschenden HTTP-Endpunkt ab.
  // Bewusst ohne Authentisierung, da er ausschließlich lesend ist und keine Geheimnisse, keine
  // Umsatzdaten und keine steuernden Aktionen liefert.
  //
  // Befund B4-M02 (Baustufe-4-LED-Prüfbericht): startLocalStatusServer() bestätigte seinen
  // eigenen Start bisher nicht und behandelte keinen Fehler - ein bereits belegter Port führte
  // zu einem unbehandelten EADDRINUSE-Ereignis und beendete den gesamten Kassen-Companion-
  // Prozess. Jetzt: echte Startbestätigung per Promise, expliziter Fehler-Handler, fail-closed
  // mit verständlicher Diagnose statt eines rohen Absturzes, KEIN stillschweigender Wechsel auf
  // einen anderen Port (die Browser-Seite hat eine feste URL konfiguriert - ein anderer Port
  // wäre dort unsichtbar falsch).
  //
  // Sicherheitshinweis aus demselben Bericht: Access-Control-Allow-Origin:'*' hätte jeder im
  // Browser geöffneten fremden Webseite erlaubt, den lokalen Kassenstatus mitzulesen. Jetzt wird
  // der Origin der anfragenden Seite gegen eine Positivliste geprüft - nur bei Übereinstimmung
  // wird genau dieser eine Origin zurückgegeben, sonst gar kein CORS-Header (der Browser
  // blockiert den Zugriff für fremde Seiten dann selbst).
  startLocalStatusServer(port = 47391, { allowedOrigins = ['http://127.0.0.1', 'http://localhost'], bindAddress = '127.0.0.1' } = {}) {
    // r143 (PRUEFUNG_FUENF H1): "null" steht nicht mehr in der Liste und wird auch aus einer uebergebenen Liste
    // nicht angenommen (KassenHerkunft.kassenTor). Die Eintraege zaehlen nur noch als zusaetzliche bekannte Rechnernamen.
    const zusatzHosts = [];
    for (const a of allowedOrigins || []) { try { if (a !== 'null') zusatzHosts.push(new URL(a).hostname); } catch (_) { /* kein gueltiger Eintrag */ } }
    if (this._statusServer) return Promise.resolve(this._statusServer);
    const http = require('http');
    const server = http.createServer(async (req, res) => {
      const remoteAddr = req.socket.remoteAddress || '';
      const isLoopback = remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr === '::ffff:127.0.0.1';

      // Mehrgeräte-Betrieb: Zugriffe von AUSSERHALB des eigenen Rechners (z. B. ein Tablet im
      // Stand-WLAN) brauchen den Zugangs-Schlüssel - "läuft auf demselben Rechner" ist dafür
      // keine ausreichende Vertrauensgrenze mehr, sobald der Server im Netzwerk erreichbar ist.
      // Loopback-Zugriffe (die bisherige, unveränderte Windows-Kasse) bleiben ohne Schlüssel
      // möglich.
      // r143 (PRUEFUNG_FUENF H1, KC-SEC-KASSE-HERKUNFT): bis r142 galt "tokenOk = isLoopback" - vom selben Rechner
      // ohne Schluessel, dazu die Herkunft "null" in der Positivliste. Jetzt EIN Tor aus manager-companion/herkunft.js
      // (Begruendung dort): Tablets mit Schluessel unveraendert; ohne Schluessel nur Seiten dieses PCs, kein "null",
      // Schreiben nur mit JSON, Browser-Aufrufe ohne Origin (Bild, Link einer fremden Seite) abgelehnt.
      const provided = req.headers['x-kc-kasse-token'] || new URL(req.url, 'http://x').searchParams.get('token');
      const schluesselOk = !!provided && !!this.kasseAccessToken && provided === this.kasseAccessToken;
      // Eigene Netzwerkadressen dieses Rechners gelten als bekannt (Kasse auf DEMSELBEN Rechner ueber die WLAN-Adresse
      // aufgerufen, http://192.168.x.x:8090 - Befund aus dem Betrieb, siehe Verlauf).
      const eigeneHosts = ['127.0.0.1', 'localhost', ...zusatzHosts];
      try {
        const netze = require('os').networkInterfaces();
        for (const name of Object.keys(netze)) {
          for (const eintrag of netze[name] || []) {
            if (eintrag.family === 'IPv4' && !eintrag.internal) eigeneHosts.push(eintrag.address);
          }
        }
      } catch (e) { /* Netzwerkliste nicht lesbar - dann gelten nur die festen Namen */ }
      const tor = KassenHerkunft.kassenTor(req, { schluesselOk, eigeneHosts });
      const origin = req.headers.origin;
      if (tor.ok && tor.freigabe) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }

      if (req.method === 'OPTIONS') {
        // Vorabanfrage des Browsers für POST mit JSON-Körper (CORS-Preflight).
        if (tor.ok && tor.freigabe) {
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-KC-Kasse-Token, X-KC-Aktion');
        }
        res.writeHead(204);
        res.end();
        return;
      }

      if (!tor.ok) {
        // r168 (KC-KASSE-ZETTEL-UNGUELTIG): nur die eigene Kassenseite darf die Ablehnung lesen (Begruendung in herkunft.js)
        if (tor.ablehnungLesbar) res.setHeader('Access-Control-Allow-Origin', origin);
        res.writeHead(tor.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin' });
        res.end(JSON.stringify({ error: tor.fehler }));
        return;
      }

      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-sold-out-status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ausverkauft: this._ausverkauftListe || [] }));
        return;
      }
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-team-status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ereignisse: this._zeiterfassungEreignisse || [] }));
        return;
      }
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-dienstplan') {
        const zeile = this.db.prepare(
          'SELECT schichten_json, revision, event_id, source_updated_at, manager_updated_at, cached_at FROM dienstplan_cache WHERE id = 1'
        ).get();
        let schichten = [];
        if (zeile) {
          try { schichten = JSON.parse(zeile.schichten_json || '[]'); } catch (e) { schichten = []; }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          schichten,
          revision: zeile?.revision || 0,
          eventId: zeile?.event_id || null,
          sourceUpdatedAt: zeile?.source_updated_at || null,
          managerUpdatedAt: zeile?.manager_updated_at || null,
          cachedAt: zeile?.cached_at || null,
        }));
        return;
      }
      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-sold-out-melden') {
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 2048) req.destroy(); });
        req.on('end', async () => {
          try {
            const daten = JSON.parse(koerper);
            if (!daten.articleId) throw new Error('payload_invalid');
            // Sofort im eigenen Zwischenspeicher übernehmen (eigene Kasse zeigt es dadurch
            // augenblicklich, nicht erst beim nächsten Sync) UND sofort an den Manager
            // weiterleiten (derselbe schnelle Weg wie eine Buchung, nicht der 15s-Rhythmus).
            const liste = new Set(this._ausverkauftListe || []);
            if (daten.soldOut) liste.add(daten.articleId); else liste.delete(daten.articleId);
            this._ausverkauftListe = [...liste];
            await this._forwardLiveEvent('sold_out_changed', { articleId: daten.articleId, soldOut: !!daten.soldOut, registerId: daten.registerId || null });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ gemeldet: true }));
          } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); }
        });
        return;
      }
      // KC-KASSE-AUSGABE-TABLET (07.12.2026): Bon ans Ausgabe-Tablet, Abgleich und "ausgegeben" - sofort an den Manager
      // weitergereicht (angemeldet mit der Kopplung dieser Kasse) und die Antwort ehrlich zurück. Kurze Zeitgrenze: die
      // Kasse fragt nur nebenbei, Kassieren wartet nie darauf. Nicht erreichbar = "nicht verbunden", nie ein Fehler am Tablet.
      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-ausgabe') {
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 32768) req.destroy(); });
        req.on('end', async () => {
          let daten;
          try { daten = JSON.parse(koerper); } catch (e) { daten = null; }
          if (!daten || !['bon', 'erledigt', 'abgleich'].includes(daten.aktion)) {
            res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); return;
          }
          const antwort = await this._ausgabeAnManager(daten);
          res.writeHead(antwort ? 200 : 503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(antwort || { error: 'manager_nicht_erreichbar' }));
        });
        return;
      }
      // KC-REKLAMATION-ANDERE-KASSE (r197): Bons der anderen Kassen und Vormerkung einer Reklamation - sofort an den Manager
      // weitergereicht (angemeldet mit der Kopplung dieser Kasse). Nicht erreichbar = 503, nie eine leere Liste.
      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-bon-auskunft') {
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 65536) req.destroy(); });
        req.on('end', async () => {
          let daten;
          try { daten = JSON.parse(koerper); } catch (e) { daten = null; }
          if (!daten || !['liste', 'vormerken', 'freigeben'].includes(daten.aktion)) {
            res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); return;
          }
          const { aktion, nummer, ids, mitBons, anspruchId, zeilen, bekannt, anspruchIds } = daten;
          const antwort = await this._anManager('/api/v1/bon-auskunft', { aktion, nummer, ids, mitBons, anspruchId, zeilen, bekannt, anspruchIds }, 4000);
          res.writeHead(antwort ? 200 : 503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(antwort || { error: 'manager_nicht_erreichbar' }));
        });
        return;
      }
      // Eine Nummer aus dem Vorrat an die Kasse geben. Sie wird dabei sofort aus dem Vorrat
      // entfernt - lieber eine Nummer verlieren, wenn die Kasse danach abstuerzt, als
      // dieselbe Nummer zweimal fuer zwei verschiedene Gutscheine zu vergeben.
      // KC-GUTSCHEIN-ALLE-KASSEN: Gutschein beim Manager nachschlagen (angemeldet, kurze Zeitgrenze).
      // Nicht erreichbar = 503, nicht gefunden = 404 - die Kasse unterscheidet beides.
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-voucher-lookup') {
        const code = new URL(req.url, 'http://x').searchParams.get('code') || '';
        const antwort = /^[A-Za-z0-9-]{4,40}$/.test(code) ? await this._gutscheinNachschlagen(code) : { status: 400 };
        res.writeHead(antwort.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(antwort.gutschein ? { gutschein: antwort.gutschein } : { error: antwort.status === 404 ? 'not_found' : 'manager_nicht_erreichbar' }));
        return;
      }
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-voucher-number') {
        const naechste = this.db.prepare('SELECT code, qr FROM voucher_number_stock ORDER BY code LIMIT 1').get();
        if (naechste) this.db.prepare('DELETE FROM voucher_number_stock WHERE code = ?').run(naechste.code);
        const rest = this.db.prepare('SELECT COUNT(*) AS n FROM voucher_number_stock').get().n;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ nummer: naechste?.code || null, qr: naechste?.qr || null, vorrat: rest }));
        return;
      }
      // KC-FEIERABEND: Feierabend-Knopf der Kasse -> Manager-Dienst auf dem Kassen-PC (gekoppelter, verschlüsselter Kanal).
      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-feierabend') {
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 1024) req.destroy(); });
        req.on('end', async () => {
          let daten = {};
          try { daten = JSON.parse(koerper || '{}'); } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'payload_invalid' })); return; }
          const ergebnis = await this._feierabendAnManager(String(daten.aktion || 'status'), daten.registerId || null);
          res.writeHead(ergebnis.ok ? 200 : 502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(ergebnis));
        });
        return;
      }
      // KC-KASSE-SICHERUNG-AN-PC (15.12.2026): Das Tablet schickt seine vollständige Sicherung an diesen PC.
      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-sicherung') {
        this._sicherungEmpfangen(req, res);
        return;
      }
      // r144 (H4, KC-BONNUMMER-JE-KASSE): hoechste diesem Kassen-PC gemeldete Bonnummer einer Kasse (nur lesen).
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-hoechste-bon') {
        const id = new URL(req.url, 'http://x').searchParams.get('registerId') || '';
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'registerId_fehlt' })); return; }
        let n = null; try { n = this.hoechsteBon(id); } catch (e) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'nicht_lesbar' })); return; }
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ registerId: id, hoechsteBonNr: n }));
        return;
      }
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-pending-command') {
        // r141 (F3): Warteschlange, mit Quittung nur für Kassen, die ?quittung=1 schicken (siehe _befehlAushaendigen)
        const mitQuittung = new URL(req.url, 'http://localhost').searchParams.get('quittung') === '1';
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(this._befehlAushaendigen(mitQuittung)));
        return;
      }
      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-command-ack') {
        let koerper = '';
        req.on('data', (c) => { koerper += c; if (koerper.length > 1024) req.destroy(); });
        req.on('end', () => {
          let d = {}; try { d = JSON.parse(koerper || '{}') || {}; } catch (e) { d = {}; }
          const id = Number(d.befehlId);
          const bekannt = Number.isInteger(id) && id > 0 && this._befehlsSchlange().some((x) => x.id === id);
          if (bekannt) this._befehlFertig(id);
          res.writeHead(bekannt ? 200 : 404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ quittiert: bekannt }));
        });
        return;
      }

      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-datenschluessel') {
        const zeile = this.db.prepare("SELECT value FROM local_settings WHERE key = 'data_key'").get();
        const ausgabe = this.db.prepare("SELECT value FROM local_settings WHERE key = 'data_key_ausgabe'").get();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(zeile?.value
          ? { datenschluessel: zeile.value, ausgabe: Number(ausgabe?.value || 1) }
          : { datenschluessel: null }));
        return;
      }

      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-master-data') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        // KC-SYNC-STAMMDATEN-SPARSAM (A2): kennt das Tablet diesen Stand schon (?stand=…), nur „unverändert“ statt bis zu 2 MB.
        // Ältere Tablets schicken kein ?stand= und bekommen wie bisher alles.
        const kopf = this.db.prepare('SELECT revision FROM master_data_cache WHERE id = 1').get();
        if (kopf && new URL(req.url, 'http://x').searchParams.get('stand') === this.stammdatenStand(kopf.revision)) {
          res.end(JSON.stringify({ vorhanden: true, unveraendert: true, stand: this.stammdatenStand(kopf.revision), revision: kopf.revision }));
          return;
        }
        const zeile = this.db.prepare('SELECT groups_json, articles_json, packages_json, accounts_json, settings_json, revision, updated_at FROM master_data_cache WHERE id = 1').get();
        if (!zeile) { res.end(JSON.stringify({ vorhanden: false })); return; }
        const stand = this.stammdatenStand(zeile.revision);
        res.end(JSON.stringify({
          vorhanden: true,
          stand,
          groups: JSON.parse(zeile.groups_json),
          articles: JSON.parse(zeile.articles_json),
          packages: JSON.parse(zeile.packages_json),
          accounts: (() => { try { return JSON.parse(zeile.accounts_json || '[]'); } catch (e) { return []; } })(),
          settings: (() => { try { return JSON.parse(zeile.settings_json || '{}'); } catch (e) { return {}; } })(),
          revision: zeile.revision,
          updatedAt: zeile.updated_at,
        }));
        return;
      }

      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-my-connection-info') {
        // Bewusst NUR über Loopback erreichbar (nicht wie die anderen Routen auch mit Token
        // von außen) - hier wird der Token selbst preisgegeben, das darf niemals übers WLAN
        // abgefragt werden können, sondern nur direkt auf DIESEM Rechner.
        if (!isLoopback) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'nur_lokal_erreichbar' })); return; }
        const os = require('os');
        const adressen = [];
        for (const [name, liste] of Object.entries(os.networkInterfaces())) {
          for (const eintrag of liste || []) {
            if (eintrag.family === 'IPv4' && !eintrag.internal) adressen.push({ schnittstelle: name, adresse: eintrag.address });
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ token: this.kasseAccessToken, port, netzwerkAdressen: adressen }));
        return;
      }

      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-status') {
        // Mehrgeräte-Erkennung: mit welcher Sitzungs-ID fragt gerade an, und war das eine
        // ANDERE als zuletzt (und diese noch "frisch" - grosszuegig 8s, deckt sowohl den
        // schnellen 1,2s- als auch den normalen 4s-Abfragetakt ab)?
        const params = new URL(req.url, 'http://x').searchParams;
        const sessionId = params.get('sessionId');
        let conflict = false;
        if (sessionId) {
          const prev = this._activeSession;
          if (prev && prev.sessionId !== sessionId && (Date.now() - prev.lastSeenAt) < 8000) conflict = true;
          this._activeSession = { sessionId, lastSeenAt: Date.now() };
        }
        // KC-FEIERABEND: Zahl der noch nicht beim Manager angekommenen Ereignisse (für „Alles übertragen?“ vor dem Herunterfahren).
        const body = JSON.stringify({ connection: this.connectionStatus(), activity: this.activityStatus(), multiDeviceConflict: conflict, pending: this.pendingCount() });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(body);
        return;
      }

      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-release-session') {
        // Bewusstes Abmelden: dieses Geraet gibt seinen Anspruch auf diese Kasse frei, damit ein
        // anderes Geraet (falls es dieselbe Adresse ebenfalls nutzt) keine Konflikt-Warnung mehr
        // bekommt - fuer den Fall eines gewollten Geraetewechsels.
        const params = new URL(req.url, 'http://x').searchParams;
        const sessionId = params.get('sessionId');
        if (this._activeSession && this._activeSession.sessionId === sessionId) this._activeSession = null;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ released: true }));
        return;
      }

      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-cash-transfer') {
        const result = await this._fetchPendingCashTransfer();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
        return;
      }

      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-cash-transfer-ack') {
        let ackBody = '';
        req.on('data', (c) => { ackBody += c; if (ackBody.length > 2048) req.destroy(); });
        req.on('end', async () => {
          let parsed;
          try { parsed = JSON.parse(ackBody); } catch { parsed = {}; }
          const okAck = parsed.transferId ? await this._ackCashTransfer(parsed.transferId) : false;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ acknowledged: okAck }));
        });
        return;
      }

      // 10.09.2026 (Betreiber, Finance Bridge): bewusst ZWEI EIGENE lokale Pfade statt der
      // beiden direkt darueber - jene bleiben unveraendert fuer die bestehende, automatische
      // Uebernahme (Money Butler direkt am Stand). Hier: Geldfuellung kommt ueber die zentrale
      // Finance Bridge, PC Manager gibt sie erst nach eigener Pruefung frei, die Kasse fragt
      // ausdruecklich nach Bestaetigung statt automatisch zu buchen.
      if (req.method === 'GET' && req.url.split('?')[0] === '/kc-sync-finance-transfer') {
        const result = await this._fetchPendingFinanceTransfer();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
        return;
      }

      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-finance-transfer-ack') {
        let ackBody = '';
        req.on('data', (c) => { ackBody += c; if (ackBody.length > 2048) req.destroy(); });
        req.on('end', async () => {
          let parsed;
          try { parsed = JSON.parse(ackBody); } catch { parsed = {}; }
          const okAck = parsed.transferId ? await this._ackFinanceTransfer(parsed.transferId) : false;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ acknowledged: okAck }));
        });
        return;
      }

      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-live-event') {
        // Befund/Konzeptvorgabe: dieser Weg darf die Kassenoberfläche NIEMALS verzögern. Die
        // Antwort geht sofort zurück, die eigentliche Weiterleitung an den Manager läuft
        // unabhängig davon und "fire and forget" - ihr Ausgang wird der Kasse nicht mehr
        // mitgeteilt, ein Fehlschlag (z. B. Manager gerade offline) führt zu nichts weiter als
        // einem fehlenden Live-Anzeige-Eintrag, niemals zu einem Problem in der Kassenbedienung.
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 8192) req.destroy(); });
        req.on('end', () => {
          res.writeHead(202, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ accepted: true }));
          try {
            const parsed = JSON.parse(body);
            this._forwardLiveEvent(parsed.type, parsed.payload).catch(() => { /* bewusst ignoriert, siehe oben */ });
          } catch (e) { /* fehlerhafter Körper - Antwort ist bereits raus, nichts weiter zu tun */ }
        });
        return;
      }

      if (req.method === 'POST' && req.url.split('?')[0] === '/kc-sync-record-event') {
        // Die BISHER FEHLENDE Brücke zum zuverlässigen Sync-Kanal: recordEvent() schreibt ECHT
        // und atomar in die lokale Outbox (dieselbe, bereits über neun Prüfrunden abgesicherte
        // Logik) - der bestehende sync()-Mechanismus überträgt die Buchung von dort zuverlässig
        // zum Manager, mit allen bekannten Garantien (Wiederholung, Duplikatschutz,
        // Sequenzlücken-Erkennung). Anders als der Live-Monitor-Kanal wird das Ergebnis hier
        // EHRLICH zurückgemeldet - ein Fehlschlag beim Schreiben in die eigene lokale
        // Datenbank ist ein echtes, meldenswertes Problem, kein hinnehmbarer Anzeige-Ausfall.
        // KC-NACHREICHEN-OHNE-STAU (19.12.2026): Eine zu große Buchung wurde hier mit req.destroy() abgewürgt. Für die Kasse
        // sah das aus wie „kein Netz“ - sie versuchte genau diese Buchung endlos zuerst, alle späteren stauten sich dahinter.
        // Jetzt: Grenze 192 KB (bleibt unter den 256 KB, die der Manager je Sync-Paket annimmt) und eine EHRLICHE Ablehnung.
        let recordBody = '', zuGross = false;
        req.on('data', (c) => { if (zuGross) return; recordBody += c; if (recordBody.length > 192 * 1024) { zuGross = true; recordBody = ''; } });
        req.on('end', () => {
          if (zuGross) {
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ recorded: false, error: 'zu_gross' }));
            return;
          }
          try {
            const raw = JSON.parse(recordBody);
            const parsed = this._decryptIfNeeded(raw);
            if (!parsed?.type) throw new Error('payload_invalid: type fehlt');
            const eventId = this.recordEvent(parsed.type, parsed.payload || {});
            // r144 (H4): hoechste bekannte Bonnummer dieser Kasse mitgeben - das Tablet zaehlt nie darunter weiter.
            const bonKasse = parsed.type === 'sale' && parsed.payload && parsed.payload.registerId ? String(parsed.payload.registerId) : null;
            let hoechsteBonNr = null; try { hoechsteBonNr = bonKasse ? this.hoechsteBon(bonKasse) : null; } catch (e) { hoechsteBonNr = null; }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ recorded: true, eventId, ...(bonKasse ? { registerId: bonKasse, hoechsteBonNr } : {}) }));
          } catch (err) {
            const antwort = { recorded: false, error: String(err?.message || err) };
            if (antwort.error.includes('nachricht_zu_alt_oder_zeitstempel_fehlt')) { try { antwort.uhr = this._uhrNachweis(); } catch (e) { /* ohne Auskunft bleibt es bei der Ablehnung */ } }
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(antwort));
          }
        });
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'not_found' }));
    });
    return new Promise((resolve, reject) => {
      server.once('error', (err) => {
        this._statusServer = null;
        if (err.code === 'EADDRINUSE') {
          reject(new Error(`kc_sync_status_port_in_use: Port ${port} ist bereits belegt (läuft der Kassen-Companion schon in einem anderen Prozess?). Start abgebrochen, kein automatischer Portwechsel.`));
        } else {
          reject(err);
        }
      });
      server.once('listening', () => {
        this._statusServer = server;
        resolve(server);
      });
      server.listen(port, bindAddress);
    });
  }

  // Leitet ein Live-Ereignis "fire and forget" an den Manager weiter - kurze eigene Zeitgrenze,
  // damit ein gerade nicht erreichbarer Manager niemals zu einer hängenden Anfrage führt. Nutzt
  // bewusst NICHT die Outbox/Wiederholungslogik des zuverlässigen Sync-Kanals - ein verlorenes
  // Live-Ereignis ist für eine reine Anzeige hinnehmbar, anders als eine echte Buchung.
  async _forwardLiveEvent(type, payload) {
    const pinned = this.pinned;
    if (!pinned.credentialId) return;
    const target = this.knownManagerHost;
    if (!target) return; // kein Discovery-Versuch hier - das wäre für einen "fire and forget"-Kanal zu langsam
    const start = Date.now();
    try {
      const nutzlast = type === 'heartbeat' ? { ...payload, letzteBekannteLagMs: this._letzteLagMs } : payload;
      await this._request(target, 'POST', '/api/v1/live-event', { type, payload: nutzlast },
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      this._letzteLagMs = Date.now() - start; // für den NÄCHSTEN Herzschlag, echte Antwortzeit dieser Anfrage
    } catch (e) { /* bewusst ignoriert - siehe Funktionskommentar oben */ }
  }

  // KC-KASSE-AUSGABE-TABLET: eine Anfrage an die Ausgabe-Sammelstelle des Managers. null = nicht erreichbar/abgelehnt.
  async _gutscheinNachschlagen(code, zeitgrenzeMs = 3000) {
    const pinned = this.pinned;
    const target = this.knownManagerHost;
    if (!pinned.credentialId || !target) return { status: 503 };
    let uhr;
    try {
      const antwort = await Promise.race([
        this._request(target, 'GET', `/api/v1/voucher-lookup?code=${encodeURIComponent(code)}`, undefined, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint),
        new Promise((_, nein) => { uhr = setTimeout(() => nein(new Error('zeitueberschreitung')), zeitgrenzeMs); }),
      ]);
      if (antwort?.gutschein) return { status: 200, gutschein: antwort.gutschein };
      if (antwort?.error === 'not_found') return { status: 404 };
      return { status: 503 };
    } catch (e) { return { status: 503 }; } finally { clearTimeout(uhr); }
  }

  async _ausgabeAnManager(daten, zeitgrenzeMs = 4000) {
    return this._anManager('/api/v1/ausgabe', { aktion: daten.aktion, bon: daten.bon, zeit: daten.zeit, teile: daten.teile, kasseName: daten.kasseName, offen: daten.offen }, zeitgrenzeMs);
  }

  // Eine angemeldete Anfrage an den Manager mit kurzer Zeitgrenze. null = nicht erreichbar oder abgelehnt.
  async _anManager(pfad, nutzlast, zeitgrenzeMs) {
    const pinned = this.pinned;
    if (!pinned.credentialId) return null;
    let uhr;
    const zeitgrenze = () => new Promise((_, nein) => { uhr = setTimeout(() => nein(new Error('zeitueberschreitung')), zeitgrenzeMs); });
    // Gleich nach dem Start kennt der Dienst die Adresse des Managers erst nach seinem ersten Sync (bis zu 15 s) -
    // dann wie der Sync selbst suchen (nur eine Suche gleichzeitig), statt die ersten Bons als "nicht erreichbar" zu melden.
    let target = this.knownManagerHost;
    if (!target) {
      if (!this._ausgabeSuche) {
        this._ausgabeSuche = this.discoverPinnedManager().then((t) => { if (t && !this.knownManagerHost) this.knownManagerHost = t; return t; })
          .catch(() => null).finally(() => { this._ausgabeSuche = null; });
      }
      try { target = await Promise.race([this._ausgabeSuche, zeitgrenze()]); } catch (e) { target = null; } finally { clearTimeout(uhr); }
      if (!target) return null;
    }
    try {
      const antwort = await Promise.race([
        this._request(target, 'POST', pfad, nutzlast, { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint),
        zeitgrenze(),
      ]);
      if (!antwort || antwort.error) return null;
      const { apiVersion, ...rest } = antwort; // eslint-disable-line no-unused-vars
      return rest;
    } catch (e) { return null; } finally { clearTimeout(uhr); }
  }

  // Fragt beim Manager nach, ob eine Bargeldübergabe (Money Butler) für DIESE Kasse bereitliegt.
  // Anders als der Live-Event-Kanal wird ein Fehlschlag hier ehrlich als "nichts gefunden"
  // behandelt (kein stiller Fehler), damit die Kassenoberfläche weiß, dass sie es später
  // nochmal versuchen soll, statt fälschlich "keine Übergabe vorhanden" anzunehmen.
  // KC-KASSE-SICHERUNG-AN-PC: nimmt die Sicherung eines Tablets entgegen und legt sie als Datei ab.
  // Der Dateiname trägt Kassen-ID, Kassenname und Zeitpunkt, damit sich die Sicherungen mehrerer Tablets unterscheiden.
  // Gespeichert wird genau, was ankam (Byte für Byte); die Antwort nennt die SHA-256-Summe, das Tablet vergleicht sie.
  // Erst in eine Zwischendatei, dann umbenennen: eine halbe Datei bleibt nie unter dem endgültigen Namen liegen.
  _sicherungEmpfangen(req, res) {
    const antworte = (status, daten) => { if (res.writableEnded) return; res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(daten)); };
    if (!this.sicherungsOrdner) { req.resume(); return antworte(503, { ok: false, reason: 'kein_speicherort', text: 'Auf dem PC ist kein Ordner für Sicherungen eingerichtet.' }); }
    const MAX_BYTES = 64 * 1024 * 1024, BEHALTEN = 30;
    const umlaut = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss' };
    const sauber = (t, ersatz) => (String(t || '').replace(/[äöüÄÖÜß]/g, (c) => umlaut[c]).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40)) || ersatz;
    const frage = new URL(req.url, 'http://x').searchParams;
    const kasseId = sauber(frage.get('registerId'), 'KASSE'), kasseName = sauber(frage.get('registerName'), 'ohne_Name');
    const teile = []; let bytes = 0, zuGross = false;
    req.on('data', (c) => { if (zuGross) return; bytes += c.length; if (bytes > MAX_BYTES) { zuGross = true; teile.length = 0; antworte(413, { ok: false, reason: 'zu_gross', text: 'Die Sicherung ist größer als 64 MB.' }); req.destroy(); return; } teile.push(c); });
    req.on('error', () => {});
    req.on('end', () => {
      if (zuGross) return;
      let zwischen = null;
      try {
        const roh = Buffer.concat(teile);
        let s; try { s = JSON.parse(roh.toString('utf8')); } catch (e) { return antworte(400, { ok: false, reason: 'payload_invalid', text: 'Die Sicherung ist nicht lesbar angekommen.' }); }
        if (!s || s.format !== 'KCB_BACKUP_1' || !Array.isArray(s.transactions) || !s.config) return antworte(400, { ok: false, reason: 'payload_invalid', text: 'Das ist keine vollständige Kassen-Sicherung.' });
        fs.mkdirSync(this.sicherungsOrdner, { recursive: true });
        const d = new Date(), z = (n) => String(n).padStart(2, '0');
        const stempel = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}-${z(d.getMinutes())}-${z(d.getSeconds())}`;
        const datei = `${kasseId}_${kasseName}_${stempel}.kcbak`, ziel = path.join(this.sicherungsOrdner, datei);
        zwischen = ziel + '.teil';
        const fd = fs.openSync(zwischen, 'w');
        try { fs.writeSync(fd, roh); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        fs.renameSync(zwischen, ziel); zwischen = null;
        // Nachlesen: die Summe stammt von der Datei auf der Platte, nicht aus dem Arbeitsspeicher.
        const sha256 = crypto.createHash('sha256').update(fs.readFileSync(ziel)).digest('hex');
        // Je Kasse bleiben die neuesten Sicherungen; ältere dieser Kasse werden entfernt, damit die Platte nicht vollläuft.
        try {
          const eigene = fs.readdirSync(this.sicherungsOrdner).filter((n) => n.startsWith(kasseId + '_') && n.endsWith('.kcbak'))
            .map((n) => ({ n, t: fs.statSync(path.join(this.sicherungsOrdner, n)).mtimeMs })).sort((a, b) => b.t - a.t);
          for (const alt of eigene.slice(BEHALTEN)) fs.unlinkSync(path.join(this.sicherungsOrdner, alt.n));
        } catch (e) { /* Aufräumen ist nachrangig */ }
        antworte(200, { ok: true, datei, ordner: this.sicherungsOrdner, bytes: roh.length, sha256, kasseId, kasseName,
          verkaeufe: s.transactions.length, abschluesse: Array.isArray(s.closings) ? s.closings.length : 0, gespeichertAm: d.toISOString() });
      } catch (e) {
        if (zwischen) { try { fs.unlinkSync(zwischen); } catch (x) { /* nichts zu entfernen */ } }
        antworte(500, { ok: false, reason: 'schreibfehler', text: `Der PC konnte die Sicherung nicht speichern: ${e && e.message ? e.message : e}` });
      }
    });
  }

  async _feierabendAnManager(aktion, registerId) {
    if (!['status', 'pruefen', 'starten', 'abbrechen', 'verschieben'].includes(aktion)) return { ok: false, reason: 'aktion_unbekannt' };
    const pinned = this.pinned;
    if (!pinned.credentialId) return { ok: false, reason: 'not_paired' };
    const target = this.knownManagerHost || (await this.discoverPinnedManager());
    if (!target) return { ok: false, reason: 'unreachable' };
    try {
      const daten = await this._request(target, 'POST', '/api/v1/feierabend', { aktion, registerId },
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      return { ok: true, daten };
    } catch (e) { return { ok: false, reason: 'request_failed', text: String(e && e.message || e).slice(0, 200) }; }
  }

  async _fetchPendingCashTransfer() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return { ok: false, reason: 'not_paired' };
    const target = this.knownManagerHost || (await this.discoverPinnedManager());
    if (!target) return { ok: false, reason: 'unreachable' };
    try {
      const result = await this._request(target, 'GET', '/api/v1/cash-transfer/pending', undefined,
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      return { ok: true, pending: result.pending || null };
    } catch (e) { return { ok: false, reason: 'request_failed' }; }
  }

  // Bestätigt dem Manager, dass eine Übergabe wirklich übernommen wurde - erst danach gilt sie
  // dort als zugestellt.
  async _ackCashTransfer(transferId) {
    const pinned = this.pinned;
    if (!pinned.credentialId) return false;
    const target = this.knownManagerHost;
    if (!target) return false;
    try {
      await this._request(target, 'POST', '/api/v1/cash-transfer/ack', { transferId },
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      return true;
    } catch (e) { return false; }
  }

  // 10.09.2026 (Betreiber, Finance Bridge): analoge Funktionen zu den beiden direkt darueber,
  // aber gegen die eigene /api/v1/finance-transfer/...-Route (eigene Tabelle im Manager,
  // siehe dort) - bewusst getrennt vom bestehenden, automatischen Weg.
  async _fetchPendingFinanceTransfer() {
    const pinned = this.pinned;
    if (!pinned.credentialId) return { ok: false, reason: 'not_paired' };
    const target = this.knownManagerHost || (await this.discoverPinnedManager());
    if (!target) return { ok: false, reason: 'unreachable' };
    try {
      const result = await this._request(target, 'GET', '/api/v1/finance-transfer/pending', undefined,
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      return { ok: true, pending: result.pending || null };
    } catch (e) { return { ok: false, reason: 'request_failed' }; }
  }

  async _ackFinanceTransfer(transferId) {
    const pinned = this.pinned;
    if (!pinned.credentialId) return false;
    const target = this.knownManagerHost;
    if (!target) return false;
    try {
      await this._request(target, 'POST', '/api/v1/finance-transfer/ack', { transferId },
        { 'X-KC-Credential': pinned.credentialId }, pinned.fingerprint);
      return true;
    } catch (e) { return false; }
  }

  stopLocalStatusServer() {
    if (this._statusServer) { this._statusServer.close(); this._statusServer = null; }
  }

  // Zeitabweichungserkennung (Baustufe 3): vergleicht die eigene Uhrzeit mit der zuletzt vom
  // Manager gemeldeten. Wird NICHT automatisch korrigiert (das wäre auf einem Kassensystem
  // riskant), nur als Hinweis bereitgestellt.
  async clockDrift() {
    const pinned = this.pinned;
    const target = this.knownManagerHost || (await this.discoverPinnedManager());
    if (!target) return { checked: false, reason: 'unreachable' };
    const before = Date.now();
    const health = await this._request(target, 'GET', '/api/v1/health', undefined, {}, pinned.fingerprint).catch(() => null);
    const roundTripMs = Date.now() - before;
    if (!health?.serverTime) return { checked: false, reason: 'no_response' };
    const serverTimeMs = new Date(health.serverTime).getTime();
    const localTimeMs = before + roundTripMs / 2; // grobe Kompensation der Laufzeit
    const driftMs = localTimeMs - serverTimeMs;
    return { checked: true, driftMs, roundTripMs, significant: Math.abs(driftMs) > 60000 }; // über 1 Minute gilt als auffällig
  }

  // TLS-Fingerprint-Prüfung (A-08): Ein selbstsigniertes Zertifikat wird bewusst akzeptiert,
  // ABER nur wenn der Fingerabdruck des tatsächlich präsentierten Zertifikats exakt dem bei
  // der Kopplung gepinnten entspricht - echtes Certificate Pinning auf Transportebene.
  // Ausgelagert, damit die Gültigkeits-/Fingerprint-Prüfung selbst auch ohne echten
  // TLS-Handshake gezielt getestet werden kann (z.B. mit einem synthetisch abgelaufenen
  // Zertifikat, ohne dafür einen echten Server mit passendem Schlüssel aufsetzen zu müssen).
  static checkPeerCertificate(cert, expectedFingerprint) {
    const actual = cert && cert.raw ? 'sha256:' + crypto.createHash('sha256')
      .update(new crypto.X509Certificate(cert.raw).publicKey.export({ type: 'spki', format: 'der' }))
      .digest('hex') : null;
    if (actual !== expectedFingerprint) return { ok: false, error: 'tls_fingerprint_mismatch' };
    // Befund (Vierter Nachprüfbericht, MITTEL): fehlende oder nicht auswertbare
    // Gültigkeitsangaben wurden bisher übersprungen statt abgelehnt (ein fehlendes valid_from
    // ergab notBefore=null und übersprang die Prüfung stillschweigend; ein kaputtes Datum ergab
    // NaN, wodurch JEDER Zahlenvergleich damit immer "false" liefert und die Ablehnung nie
    // griff). Konsequent fail-closed wie schon bei D-04: fehlen oder sind die Daten nicht
    // auswertbar, wird das Zertifikat abgelehnt, nicht stillschweigend akzeptiert.
    const now = Date.now();
    const notBefore = cert.valid_from ? new Date(cert.valid_from).getTime() : NaN;
    const notAfter = cert.valid_to ? new Date(cert.valid_to).getTime() : NaN;
    if (Number.isNaN(notBefore) || Number.isNaN(notAfter)) return { ok: false, error: 'tls_certificate_validity_unreadable' };
    if (now < notBefore) return { ok: false, error: 'tls_certificate_not_yet_valid' };
    if (now > notAfter) return { ok: false, error: 'tls_certificate_expired' };
    return { ok: true };
  }

  _request({ host, port }, method, path, body, headers = {}, expectedFingerprint = undefined) {
    this._networkActivitySeq = (this._networkActivitySeq || 0) + 1; this._lastNetworkActivityAt = Date.now(); // Baustufe 3/4: Aktivitäts-LED
    return new Promise((resolve, reject) => {
      const data = body ? JSON.stringify({ apiVersion: API_VERSION, ...body }) : null;
      const req = https.request({
        hostname: host, port, path, method,
        headers: { 'Content-Type': 'application/json', ...headers },
        rejectUnauthorized: false, // eigene Prüfung unten statt der öffentlichen CA-Kette
        agent: false, // erzwingt eine frische TLS-Verbindung je Anfrage, sonst feuert secureConnect bei wiederverwendeten Verbindungen nicht erneut
      });
      req.on('error', reject);
      req.on('response', (res) => {
        let chunks = '';
        res.on('data', (c) => (chunks += c));
        res.on('end', () => {
          let parsed;
          try { parsed = JSON.parse(chunks); } catch (e) { return reject(e); }
          // Befund N-07: die Version der Antwort wird jetzt tatsächlich geprüft, nicht nur
          // entgegengenommen - eine erkennbar inkompatible Hauptversion wird abgelehnt, statt
          // eine möglicherweise anders strukturierte Antwort blind zu verarbeiten.
          // Befund N-07 (vervollständigt, Fünfter Nachprüfbericht M-01): eine fehlende
          // Antwort-Version wurde bisher stillschweigend durchgelassen, nur eine erkennbar
          // inkompatible wurde abgelehnt - symmetrisch zur Server-Seite wird jetzt auch eine
          // fehlende Version als nicht vertrauenswürdig behandelt.
          const responseMajor = parsed?.apiVersion ? String(parsed.apiVersion).split('.')[0] : null;
          if (responseMajor !== API_MAJOR) {
            return reject(new Error(`api_version_missing_or_mismatch: Manager antwortet mit Version ${parsed?.apiVersion ?? '(fehlt)'}, Kasse erwartet ${API_VERSION}`));
          }
          resolve(parsed);
        });
      });
      const send = () => { if (data) req.write(data); req.end(); };
      if (!expectedFingerprint) { send(); return; } // nur zulässig, wenn der Aufrufer selbst noch keinen Pin hat (z.B. nie in pair())
      req.on('socket', (socket) => {
        socket.once('secureConnect', () => {
          const check = DeviceCompanion.checkPeerCertificate(socket.getPeerCertificate(), expectedFingerprint);
          if (!check.ok) { req.destroy(new Error(check.error)); return; }
          send(); // erst JETZT, nach bestätigtem Fingerprint UND bestätigter Gültigkeit, verlassen Credential/Nutzdaten das Gerät (S-02)
        });
      });
    });
  }
}

module.exports = { DeviceCompanion };
