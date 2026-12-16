'use strict';
// KC-FEIERABEND: Mini-PC am Stand sauber herunterfahren, bevor der letzte Mitarbeiter den Hauptschalter umlegt.
//
// Ablauf (Feierabend-Knopf am Tablet, im PC-Manager oder auf dem Desktop):
//   1. Prüfen: Sind alle Buchungen der Kassen beim Manager und alles nach Hause (Supabase) übertragen?
//   2. Höchstens 2 Minuten warten, bis alles übertragen ist. Nicht Übertragenes geht NICHT verloren: Es liegt in den
//      Datenbanken auf dem PC und wird beim nächsten Start nachgereicht. Darum wird danach trotzdem heruntergefahren.
//   3. Windows-Abschaltung mit 60 s Vorlauf (shutdown /s /t 60) - in dieser Zeit abbrechbar (shutdown /a).
//   4. Jeder Schritt steht im Protokoll (feierabend-protokoll.jsonl im Datenordner).
//
// Sicherheitsnetz: Wurde der Knopf vergessen, fährt der PC zur eingestellten Uhrzeit (Standard 23:30) selbst herunter.
// 10 Minuten vorher erscheint eine Warnung auf den Tablets und im PC-Manager („1 Stunde später“ möglich).
// Der „Markttag“ läuft von 06:00 bis 06:00 - eine Uhrzeit vor 06:00 (z. B. 00:30) gilt also für die Nacht danach.
// Ausgelöst wird nur, wenn der PC schon VOR dieser Uhrzeit lief (wer den PC nachts einschaltet, wird nicht sofort
// wieder abgeschaltet) und höchstens einmal je Markttag.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { meldung } = require('./fehlerhilfe');

const STANDARD = { sicherheitsnetz: true, uhrzeit: '23:30', vorwarnungMin: 10 };
const VORLAUF_S = 60;
const WARTEN_MAX_MS = 2 * 60 * 1000;
const TAGESWECHSEL_STUNDE = 6;

function windowsHerunterfahren(sekunden, text) {
  if (process.platform !== 'win32') throw new Error('Herunterfahren ist nur am Windows-Kassen-PC möglich.');
  const k = spawn('shutdown.exe', ['/s', '/t', String(sekunden), '/d', 'p:0:0', '/c', text], { windowsHide: true, stdio: 'ignore', detached: true });
  k.unref();
}
function windowsAbbrechen() {
  if (process.platform !== 'win32') return;
  const k = spawn('shutdown.exe', ['/a'], { windowsHide: true, stdio: 'ignore', detached: true });
  k.unref();
}
const zweistellig = (n) => String(n).padStart(2, '0');
const uhrzeitGueltig = (u) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(u || ''));

class Feierabend {
  constructor({ datenOrdner, log = console.log, kassen = () => [], standBruecke = null, holen = (...a) => fetch(...a),
    herunterfahren = windowsHerunterfahren, abbrechenBefehl = windowsAbbrechen, jetzt = () => new Date(),
    warten = (ms) => new Promise((r) => setTimeout(r, ms)), pruefTaktMs = 10000, wartenMaxMs = WARTEN_MAX_MS } = {}) {
    this.einstellungsDatei = path.join(datenOrdner, 'feierabend-einstellungen.json');
    this.protokollDatei = path.join(datenOrdner, 'feierabend-protokoll.jsonl');
    this.zustandsDatei = path.join(datenOrdner, 'feierabend-zustand.json');
    Object.assign(this, { log, kassen, standBruecke, holen, herunterfahren, abbrechenBefehl, jetzt, warten, pruefTaktMs, wartenMaxMs });
    this.gestartetUm = jetzt();
    this.plan = null;          // { von, seit, phase: 'wartet' | 'faehrt_herunter', abschaltungUm, pruefung }
    this._abbruch = false;
    this._timer = null;
  }

  // ---------- Einstellungen / Zustand ----------
  _lies(datei, standard) { try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch (e) { return standard; } }
  _schreibe(datei, wert) {
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    const tmp = `${datei}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(wert, null, 2)); fs.renameSync(tmp, datei);
  }
  einstellungen() { const e = this._lies(this.einstellungsDatei, {}); return { ...STANDARD, ...e, uhrzeit: uhrzeitGueltig(e.uhrzeit) ? e.uhrzeit : STANDARD.uhrzeit }; }
  einstellungenSetzen({ sicherheitsnetz, uhrzeit } = {}) {
    const e = this.einstellungen();
    if (uhrzeit !== undefined) { if (!uhrzeitGueltig(uhrzeit)) throw new Error('Uhrzeit bitte als HH:MM, z. B. 23:30.'); e.uhrzeit = uhrzeit; }
    if (sicherheitsnetz !== undefined) e.sicherheitsnetz = !!sicherheitsnetz;
    this._schreibe(this.einstellungsDatei, { sicherheitsnetz: e.sicherheitsnetz, uhrzeit: e.uhrzeit });
    this._protokoll('einstellungen', { sicherheitsnetz: e.sicherheitsnetz, uhrzeit: e.uhrzeit });
    return this.status();
  }
  _zustand() { return this._lies(this.zustandsDatei, {}); }

  _protokoll(art, daten = {}) {
    const zeile = { zeit: this.jetzt().toISOString(), art, ...daten };
    try { fs.mkdirSync(path.dirname(this.protokollDatei), { recursive: true }); fs.appendFileSync(this.protokollDatei, JSON.stringify(zeile) + '\n'); } catch (e) { /* Protokoll nie zum Hindernis */ }
    return zeile;
  }

  // ---------- Markttag und Sicherheitsnetz-Zeitpunkt ----------
  _markttag(d = this.jetzt()) {
    const v = new Date(d.getTime() - TAGESWECHSEL_STUNDE * 3600000);
    return `${v.getFullYear()}-${zweistellig(v.getMonth() + 1)}-${zweistellig(v.getDate())}`;
  }
  _frist(d = this.jetzt()) {
    const tag = this._markttag(d), e = this.einstellungen(), z = this._zustand();
    if (z.verschobenTag === tag && z.verschobenBis) return new Date(z.verschobenBis);
    const [j, m, t] = tag.split('-').map(Number), [h, min] = e.uhrzeit.split(':').map(Number);
    const f = new Date(j, m - 1, t, h, min, 0, 0);
    if (h < TAGESWECHSEL_STUNDE) f.setDate(f.getDate() + 1);
    return f;
  }
  verschieben({ minuten = 60, von = 'unbekannt' } = {}) {
    const m = Math.max(15, Math.min(240, Number(minuten) || 60));
    const neu = new Date(Math.max(this._frist().getTime(), this.jetzt().getTime()) + m * 60000);
    if (this.plan && this.plan.von === 'sicherheitsnetz') this.abbrechen({ von });
    this._schreibe(this.zustandsDatei, { ...this._zustand(), verschobenTag: this._markttag(), verschobenBis: neu.toISOString() });
    this._protokoll('verschoben', { von, bis: neu.toISOString() });
    return this.status();
  }

  // ---------- Prüfen ----------
  async pruefen() {
    const kassen = [];
    for (const k of this.kassen() || []) {
      if (!k || !k.port) continue;
      try {
        const a = await this.holen(`http://127.0.0.1:${k.port}/kc-sync-status`, { signal: AbortSignal.timeout(4000) });
        const d = await a.json();
        const offen = Number(d.pending ?? d.connection?.count ?? 0) || 0;
        kassen.push({ id: k.id, name: k.name || k.id, erreichbar: true, offen });
      } catch (e) { kassen.push({ id: k.id, name: k.name || k.id, erreichbar: false, offen: null }); }
    }
    let bruecke = null;
    try {
      const s = this.standBruecke && this.standBruecke.status ? this.standBruecke.status() : null;
      if (s && s.eingerichtet) bruecke = { verbunden: s.verbunden === true, rueckstand: Number(s.rueckstand) || 0 };
    } catch (e) { /* ohne Brücke prüfen */ }
    const kassenOffen = kassen.reduce((n, k) => n + (k.offen || 0), 0);
    const allesUebertragen = kassenOffen === 0 && (!bruecke || bruecke.rueckstand === 0);
    const punkte = [
      ...kassen.map((k) => ({ ok: k.erreichbar && k.offen === 0, text: !k.erreichbar ? `${k.name}: Kassen-Dienst antwortet nicht (Daten liegen sicher auf dem PC)` : k.offen ? `${k.name}: ${k.offen} Buchung(en) noch nicht beim Manager` : `${k.name}: alles beim Manager` })),
      bruecke ? { ok: bruecke.rueckstand === 0, text: bruecke.rueckstand ? `Nach Hause: ${bruecke.rueckstand} Ereignis(se) warten${bruecke.verbunden ? '' : ' (keine Verbindung)'}` : 'Nach Hause (Supabase): alles übertragen' }
        : { ok: true, text: 'Verbindung nach Hause nicht eingerichtet' },
    ];
    return { zeit: this.jetzt().toISOString(), allesUebertragen, kassenOffen, kassen, bruecke, punkte,
      hinweis: allesUebertragen ? 'Alles übertragen.' : 'Noch nicht alles übertragen - geht nicht verloren, wird beim nächsten Start nachgereicht.' };
  }

  // ---------- Starten / Abbrechen ----------
  async starten({ von = 'unbekannt', wartenMaxMs = this.wartenMaxMs } = {}) {
    if (this.plan) return this.status();
    this._abbruch = false;
    const pruefung = await this.pruefen();
    this.plan = { von, seit: this.jetzt().toISOString(), phase: 'wartet', abschaltungUm: null, pruefung };
    this._protokoll('gestartet', { von, allesUebertragen: pruefung.allesUebertragen, kassenOffen: pruefung.kassenOffen, rueckstand: pruefung.bruecke ? pruefung.bruecke.rueckstand : null });
    this.log(`[Feierabend] Gestartet von ${von}. ${pruefung.hinweis}`);
    this._ablauf = this._ablaufen(wartenMaxMs).catch((e) => {
      this._protokoll('fehler', { text: String(e && e.message || e) });
      this.log(`[Feierabend] FEHLER: ${e && e.message || e}`);
      if (this.plan) this.plan = { ...this.plan, phase: 'fehler', fehler: String(e && e.message || e) };
    });
    return this.status();
  }

  async _ablaufen(wartenMaxMs) {
    const start = this.jetzt().getTime();
    let p = this.plan.pruefung;
    while (!p.allesUebertragen && this.jetzt().getTime() - start < wartenMaxMs) {
      await this.warten(this.pruefTaktMs);
      if (this._abbruch) return;
      p = await this.pruefen();
      if (this.plan) this.plan.pruefung = p;
    }
    if (this._abbruch || !this.plan) return;
    const um = new Date(this.jetzt().getTime() + VORLAUF_S * 1000);
    this.herunterfahren(VORLAUF_S, 'KC Feierabend: Der Kassen-PC fährt in 1 Minute herunter. Erst danach den Hauptschalter ausschalten.');
    this.plan = { ...this.plan, phase: 'faehrt_herunter', abschaltungUm: um.toISOString(), pruefung: p };
    this._schreibe(this.zustandsDatei, { ...this._zustand(), erledigtTag: this._markttag() });
    this._protokoll('windows_abschaltung', { von: this.plan.von, um: um.toISOString(), allesUebertragen: p.allesUebertragen, kassenOffen: p.kassenOffen, rueckstand: p.bruecke ? p.bruecke.rueckstand : null });
    this.log(`[Feierabend] Windows fährt um ${um.toLocaleTimeString('de-DE')} herunter. ${p.hinweis}`);
  }

  abbrechen({ von = 'unbekannt' } = {}) {
    if (!this.plan) return this.status();
    const phase = this.plan.phase;
    this._abbruch = true;
    if (phase === 'faehrt_herunter') this.abbrechenBefehl();
    // Wer abbricht, arbeitet weiter: das Sicherheitsnetz bleibt scharf. Hatte es selbst ausgelöst, greift es in 1 Stunde erneut.
    const z = { ...this._zustand() }; delete z.erledigtTag;
    if (this.plan.von === 'sicherheitsnetz') { z.verschobenTag = this._markttag(); z.verschobenBis = new Date(this.jetzt().getTime() + 3600000).toISOString(); }
    this._schreibe(this.zustandsDatei, z);
    this._protokoll('abgebrochen', { von, phase, sicherheitsnetzNeu: z.verschobenTag === this._markttag() ? z.verschobenBis : null });
    this.log(`[Feierabend] Abgebrochen von ${von}.`);
    this.plan = null;
    return this.status();
  }

  // ---------- Sicherheitsnetz ----------
  meldungen() {
    const s = this.status();
    if (this.plan && this.plan.phase === 'faehrt_herunter') {
      return [meldung('feierabend-laeuft', 'Feierabend: Der Kassen-PC fährt gleich herunter',
        'Jemand hat „Feierabend“ gedrückt (oder die Abschaltzeit ist erreicht).',
        ['Erst den Hauptschalter ausschalten, wenn der kleine Monitor schwarz ist.', 'Doch weiterarbeiten? Im PC-Manager oder am Tablet „Abbrechen“ drücken.'])];
    }
    if (s.sicherheitsnetz.vorwarnung) {
      const um = new Date(s.sicherheitsnetz.naechsteAbschaltung).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      return [meldung('feierabend-vorwarnung', `Der Kassen-PC fährt um ${um} Uhr automatisch herunter`,
        'Sicherheitsnetz: Es wurde noch nicht „Feierabend“ gedrückt.',
        ['Wird noch verkauft? Im PC-Manager oder am Tablet „1 Stunde später“ drücken.', 'Sonst nichts tun - der PC fährt sauber herunter.'])];
    }
    return [];
  }

  async tick() {
    const e = this.einstellungen();
    if (!e.sicherheitsnetz || this.plan) return false;
    const jetzt = this.jetzt(), frist = this._frist(jetzt), z = this._zustand();
    if (z.erledigtTag === this._markttag(jetzt)) return false;
    if (this.gestartetUm.getTime() >= frist.getTime()) return false; // PC erst nach der Frist eingeschaltet
    if (jetzt.getTime() < frist.getTime()) return false;
    await this.starten({ von: 'sicherheitsnetz', wartenMaxMs: Math.min(this.wartenMaxMs, 60000) });
    return true;
  }

  start(taktMs = 30000) {
    if (this._timer) return;
    this._timer = setInterval(() => { this.tick().catch((e) => this.log(`[Feierabend] Sicherheitsnetz: ${e.message}`)); }, taktMs);
    if (this._timer.unref) this._timer.unref();
  }
  stop() { if (this._timer) clearInterval(this._timer); this._timer = null; }

  status() {
    const e = this.einstellungen(), jetzt = this.jetzt(), frist = this._frist(jetzt), z = this._zustand();
    const erledigt = z.erledigtTag === this._markttag(jetzt);
    const aktiv = e.sicherheitsnetz && !erledigt && this.gestartetUm.getTime() < frist.getTime();
    const bis = frist.getTime() - jetzt.getTime();
    return {
      plan: this.plan ? { von: this.plan.von, seit: this.plan.seit, phase: this.plan.phase, abschaltungUm: this.plan.abschaltungUm, fehler: this.plan.fehler || null,
        allesUebertragen: this.plan.pruefung ? this.plan.pruefung.allesUebertragen : null, punkte: this.plan.pruefung ? this.plan.pruefung.punkte : [] } : null,
      einstellungen: { sicherheitsnetz: e.sicherheitsnetz, uhrzeit: e.uhrzeit },
      sicherheitsnetz: { aktiv, naechsteAbschaltung: aktiv ? frist.toISOString() : null,
        verschoben: z.verschobenTag === this._markttag(jetzt) ? z.verschobenBis : null,
        vorwarnung: aktiv && !this.plan && bis > 0 && bis <= e.vorwarnungMin * 60000 },
    };
  }

  protokoll(anzahl = 20) {
    try { return fs.readFileSync(this.protokollDatei, 'utf8').trim().split('\n').slice(-anzahl).map((z) => JSON.parse(z)); } catch (e) { return []; }
  }
}

module.exports = { Feierabend, STANDARD, VORLAUF_S };
