'use strict';
// KC-PCM-AUTO-ANMELDUNG: Supabase-Anmeldung des PC-Managers am Stand-PC automatisch.
//
// Problem (Weihnachtsmarkt, Strom per Zeituhr): Morgens startet alles von selbst, aber im PC-Manager musste
// jemand die Supabase-Anmeldung (E-Mail + Passwort) von Hand eintippen. Ging die gespeicherte Sitzung verloren
// (z. B. Strom weg genau beim Erneuern des Schlüssels), blieb der PC-Manager ohne Cloud-Verbindung.
//
// Lösung: Die Zugangsdaten werden EINMAL im PC-Manager am Mini-PC eingetragen („Auf diesem PC angemeldet bleiben“)
// und liegen danach nur hier im Datenordner (supabase-manager-zugang.json, Benutzerprofil des Kassen-PCs) –
// wie das Router-Passwort (router-zaehler.js): nicht im Programmordner, nicht auf GitHub, nicht in Supabase,
// nie im Protokoll, nie an den Browser zurück. Der Manager-Dienst meldet sich damit selbst bei Supabase an und
// gibt dem PC-Manager (nur vom PC selbst, siehe serve-frontend.js) eine frische Sitzung.
const fs = require('fs');
const path = require('path');

const DATEI = 'supabase-manager-zugang.json';
const URL_MUSTER = /^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/;

function sitzungOhneGeheimes(d) {
  // Nur was der PC-Manager ohnehin heute in seiner Sitzung hält – nie das Passwort.
  return {
    access_token: d.access_token, refresh_token: d.refresh_token, token_type: d.token_type || 'bearer',
    expires_in: d.expires_in, expires_at: d.expires_at,
    user: d.user ? { id: d.user.id, email: d.user.email } : null,
  };
}

class SupabaseZugang {
  constructor({ datenOrdner, log = console.log, holen = (...a) => fetch(...a) } = {}) {
    this.datei = path.join(datenOrdner, DATEI);
    this.log = log; this.holen = holen;
    this.letzteAnmeldung = null; // { zeit, ok, fehler }
  }

  _zugang() { try { return JSON.parse(fs.readFileSync(this.datei, 'utf8')); } catch (e) { return null; } }
  eingerichtet() { const z = this._zugang(); return !!(z && z.email && z.passwort && z.url && z.publishableKey); }

  async _anmelden(z) {
    let antwort;
    try {
      antwort = await this.holen(`${z.url}/auth/v1/token?grant_type=password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: z.publishableKey },
        body: JSON.stringify({ email: z.email, password: z.passwort }), signal: AbortSignal.timeout(20000),
      });
    } catch (e) { throw new Error(`Supabase nicht erreichbar (Internet/4G-Router prüfen): ${e && e.message || e}`); }
    const daten = await antwort.json().catch(() => ({}));
    if (!antwort.ok || !daten.access_token) {
      const text = daten.error_description || daten.msg || daten.message || `HTTP ${antwort.status}`;
      const e = new Error(/invalid login credentials/i.test(text) ? 'Supabase lehnt E-Mail/Passwort ab.' : `Supabase-Anmeldung fehlgeschlagen: ${text}`);
      e.abgelehnt = antwort.status === 400 || antwort.status === 401;
      throw e;
    }
    return sitzungOhneGeheimes(daten);
  }

  // Aus dem PC-Manager: erst testen, nur bei Erfolg speichern. Gibt die frische Sitzung zurück.
  async einrichten({ email, passwort, url, publishableKey } = {}) {
    email = String(email || '').trim();
    if (!/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email)) throw new Error('Bitte eine gültige E-Mail-Adresse eingeben.');
    if (!passwort || typeof passwort !== 'string' || passwort.length > 256) throw new Error('Bitte das Supabase-Passwort eingeben.');
    if (!URL_MUSTER.test(String(url || ''))) throw new Error('Supabase-Adresse ungültig.');
    if (!/^sb_publishable_[A-Za-z0-9_-]{10,100}$/.test(String(publishableKey || ''))) throw new Error('Öffentlicher Supabase-Schlüssel ungültig.');
    const zugang = { email, passwort, url, publishableKey, eingerichtetAm: new Date().toISOString() };
    const sitzung = await this._anmelden(zugang); // wirft bei falschem Passwort usw. – dann wird nichts gespeichert
    fs.mkdirSync(path.dirname(this.datei), { recursive: true });
    const tmp = `${this.datei}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(zugang, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.datei);
    this.letzteAnmeldung = { zeit: new Date().toISOString(), ok: true, fehler: null };
    this.log(`[Supabase] Automatische Anmeldung für den PC-Manager eingerichtet (${email}).`);
    return { status: this.status(), sitzung };
  }

  // Beim Start des PC-Managers bzw. wenn seine Sitzung nicht mehr erneuert werden kann.
  async anmelden() {
    const z = this._zugang();
    if (!z || !z.passwort) { const e = new Error('nicht_eingerichtet'); e.nichtEingerichtet = true; throw e; }
    try {
      const sitzung = await this._anmelden(z);
      this.letzteAnmeldung = { zeit: new Date().toISOString(), ok: true, fehler: null };
      return { status: this.status(), sitzung };
    } catch (e) {
      this.letzteAnmeldung = { zeit: new Date().toISOString(), ok: false, fehler: e.message };
      this.log(`[Supabase] Automatische Anmeldung des PC-Managers fehlgeschlagen: ${e.message}`);
      throw e;
    }
  }

  entfernen() {
    try { fs.unlinkSync(this.datei); } catch (e) { /* schon weg */ }
    this.letzteAnmeldung = null;
    return this.status();
  }

  // Für den PC-Manager – NIE das Passwort.
  status() {
    const z = this._zugang();
    return { eingerichtet: this.eingerichtet(), email: z && z.email || null, eingerichtetAm: z && z.eingerichtetAm || null,
      letzteAnmeldung: this.letzteAnmeldung };
  }
}

module.exports = { SupabaseZugang, DATEI };
