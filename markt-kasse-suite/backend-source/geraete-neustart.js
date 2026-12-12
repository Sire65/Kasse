// KC MarktKasse – Neustart-Knöpfe der Geräte-LEDs (KC-PCM-LED-DETAILS, Stufe 2) · 12.12.2026
//
// Wunsch Hansi: „Unten Neustart-Knöpfe, die nur aktiv sind, wenn es klemmt.“ Die Knöpfe stehen im Infofenster des PC-Managers.
// Hier am Mini-PC wird ausgeführt, was erlaubt ist – und nur das (feste Liste, keine freien Befehle):
//   stand-bruecke-anstossen  Senden nach Hause neu anstoßen (nur die Stand-Brücke, nie das ganze schwarze Fenster)
//   router-abfragen          Router neu abfragen (vorhandener Router-Zähler)
//   fernseher-neustart       Präsentation neu starten
//   kassen-dienst-neustart   Kassen-Verbindung am Mini-PC neu starten (KC-Sync-Dienst dieser Kasse, Port 47500 ff.)
//   kasse-neu-laden          Kasse neu laden – über den vorhandenen Fernbefehl-Weg; die Kasse lädt erst in der nächsten
//                            Ruhepause neu (kein Bon offen, kein Fenster offen, niemand am Bildschirm), nie mitten im Bezahlen.
// HARMLOS = darf (ab Stufe 3) auch von zu Hause kommen: anstoßen, Router abfragen, Präsentation neu starten.
//
// Regel 10 (kritische Aktionen): Rückfrage und Nachkontrolle macht der PC-Manager; hier: Prüfung, Sperrfrist gegen Mehrfachklicks,
// Ausführung und Protokoll (Datei geraete-neustarts.jsonl im Datenordner, eine Zeile je Versuch). Im Protokoll steht nur Technik:
// Zeit, Aktion, Gerät, wer (Stand/zu Hause), Ergebnis – keine Beträge, keine Inhalte.
'use strict';
const fs = require('fs');
const path = require('path');

const AKTIONEN = {
  'stand-bruecke-anstossen': { geraet: 'mini-pc', text: 'Senden nach Hause neu anstoßen', harmlos: true },
  'router-abfragen': { geraet: 'mini-pc', text: 'Router neu abfragen', harmlos: true },
  'fernseher-neustart': { geraet: 'fernseher', text: 'Präsentation neu starten', harmlos: true },
  'kassen-dienst-neustart': { geraet: 'kasse', text: 'Kassen-Verbindung am Mini-PC neu starten', harmlos: false },
  'kasse-neu-laden': { geraet: 'kasse', text: 'Kasse neu laden (in der nächsten Ruhepause)', harmlos: false },
};
const SPERRFRIST_MS = 30000;   // dieselbe Aktion am selben Gerät höchstens alle 30 s
const PROTOKOLL_MAX_ZEILEN = 500;

class GeraeteNeustart {
  // quellen: Funktion, die { standBruecke, routerZaehler, fernseher, kassenStart, manager } liefert (Bausteine werden später angelegt)
  constructor({ datenOrdner, quellen = () => ({}), log = console.log, jetzt = () => Date.now() } = {}) {
    this.datei = datenOrdner ? path.join(datenOrdner, 'geraete-neustarts.jsonl') : null;
    this.quellen = quellen;
    this.log = log;
    this.jetzt = jetzt;
    this._zuletzt = new Map();   // "aktion|ziel" -> ms
  }

  static aktionen() { return AKTIONEN; }

  _schreibe(eintrag) {
    if (!this.datei) return;
    try {
      fs.mkdirSync(path.dirname(this.datei), { recursive: true });
      fs.appendFileSync(this.datei, JSON.stringify(eintrag) + '\n', { mode: 0o600 });
      const zeilen = fs.readFileSync(this.datei, 'utf8').split('\n').filter(Boolean);
      if (zeilen.length > PROTOKOLL_MAX_ZEILEN * 2) {
        const tmp = `${this.datei}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, zeilen.slice(-PROTOKOLL_MAX_ZEILEN).join('\n') + '\n', { mode: 0o600 });
        fs.renameSync(tmp, this.datei);
      }
    } catch (e) { /* Protokoll nachrangig – die Aktion selbst ist gelaufen */ }
  }

  protokoll(anzahl = 30) {
    if (!this.datei) return [];
    try {
      return fs.readFileSync(this.datei, 'utf8').trim().split('\n').filter(Boolean).slice(-Math.max(1, Math.min(200, anzahl)))
        .map((z) => { try { return JSON.parse(z); } catch (e) { return null; } }).filter(Boolean).reverse();
    } catch (e) { return []; }
  }

  // Ergebnis: { ok, aktion, ziel, ergebnis | fehler, zeit }. Wirft nie – Fehler stehen im Ergebnis (und im Protokoll).
  async ausfuehren({ aktion, ziel = null, von = 'stand', nurHarmlos = false } = {}) {
    const a = AKTIONEN[aktion];
    const zeit = new Date(this.jetzt()).toISOString();
    if (!a) return { ok: false, status: 400, fehler: 'aktion_unbekannt', aktion, zeit };
    const kasse = a.geraet === 'kasse' ? String(ziel || '').trim().toUpperCase().slice(0, 40) : null;
    if (a.geraet === 'kasse' && !/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(kasse)) return { ok: false, status: 400, fehler: 'kasse_fehlt', aktion, zeit };
    if (nurHarmlos && !a.harmlos) {
      // Abgelehnter Versuch von zu Hause wird ebenfalls protokolliert (Regel 10: Audit)
      this._schreibe({ zeit, aktion, geraet: kasse ? `kasse:${kasse}` : a.geraet, von: von === 'zuhause' ? 'zuhause' : 'stand', ok: false, fehler: 'nur_am_stand' });
      return { ok: false, status: 403, fehler: 'nur_am_stand', aktion, zeit };
    }
    const schluessel = `${aktion}|${kasse || ''}`;
    const vorher = this._zuletzt.get(schluessel);
    if (vorher && this.jetzt() - vorher < SPERRFRIST_MS) {
      return { ok: false, status: 429, fehler: 'gerade_erst_ausgefuehrt', wiederInSek: Math.ceil((SPERRFRIST_MS - (this.jetzt() - vorher)) / 1000), aktion, zeit };
    }
    this._zuletzt.set(schluessel, this.jetzt());
    const eintrag = { zeit, aktion, geraet: kasse ? `kasse:${kasse}` : a.geraet, von: von === 'zuhause' ? 'zuhause' : 'stand' };
    let q = {};
    try { q = this.quellen() || {}; } catch (e) { q = {}; }
    try {
      let ergebnis;
      if (aktion === 'stand-bruecke-anstossen') {
        if (!q.standBruecke) throw new Error('stand_bruecke_nicht_bereit');
        const s = q.standBruecke.neuAnstossen();
        ergebnis = { neuGestartet: !!s.neuGestartet };
      } else if (aktion === 'router-abfragen') {
        if (!q.routerZaehler) throw new Error('router_nicht_bereit');
        if (typeof q.routerZaehler.eingerichtet === 'function' && !q.routerZaehler.eingerichtet()) throw new Error('router_nicht_eingerichtet');
        const r = await q.routerZaehler.jetztLesen();
        ergebnis = { gelesen: !!(r && r.letzter && r.letzter.zeit), fehler: r && r.fehler ? String(r.fehler.text || r.fehler).slice(0, 160) : null };
      } else if (aktion === 'fernseher-neustart') {
        if (!q.fernseher) throw new Error('fernseher_nicht_eingerichtet');
        ergebnis = q.fernseher.neuStarten();
      } else if (aktion === 'kassen-dienst-neustart') {
        if (!q.kassenStart) throw new Error('kassen_start_nicht_bereit');
        ergebnis = await q.kassenStart.dienstNeuStarten(kasse);
      } else if (aktion === 'kasse-neu-laden') {
        if (!q.manager || typeof q.manager.fernbefehlEinreihen !== 'function') throw new Error('manager_nicht_bereit');
        q.manager.fernbefehlEinreihen(kasse, 'neu_laden');
        ergebnis = { eingereiht: true, wartetAufRuhepause: true };
      }
      this._schreibe({ ...eintrag, ok: true, ergebnis });
      this.log(`[Neustart] ${a.text}${kasse ? ` (${kasse})` : ''} – ausgeführt (${eintrag.von === 'zuhause' ? 'von zu Hause' : 'am Stand'}).`);
      return { ok: true, status: 200, aktion, ziel: kasse, ergebnis, zeit };
    } catch (e) {
      const fehler = String((e && e.message) || e).slice(0, 160);
      this._schreibe({ ...eintrag, ok: false, fehler });
      this.log(`[Neustart] ${a.text}${kasse ? ` (${kasse})` : ''} – nicht möglich: ${fehler}`);
      return { ok: false, status: 409, fehler, aktion, ziel: kasse, zeit };
    }
  }
}

module.exports = { GeraeteNeustart, AKTIONEN, SPERRFRIST_MS };
