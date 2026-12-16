'use strict';
// KC-PCM-LIVE-LEDS Stufe 3 (06.12.2026): echte Datenverkehr-Zählung am Mini-PC – „wie die LED an der Netzwerkkarte“.
//
// Der Manager-Dienst hat jede Meldung ohnehin in der Hand. Hier wird je Meldung nur notiert: WELCHES Gerät, WANN (ms) und
// WIE GROSS (Bytes) – nie der Inhalt. Höchstens einmal pro Sekunde und NUR wenn etwas kam, geht daraus ein kleines Paket
// `verkehr` an die offenen Live-Monitor-Fenster (vorhandener WebSocket). Das Paket selbst wird nicht mitgezählt, die
// Abfragen des PC-Managers (Port 47392) ebenfalls nicht – sonst zeigte die LED nur sich selbst.
//
// Gerätekennung: 'kasse:<Kassen-ID>', 'fernseher', 'mini-pc' (nur Mini-PC, z. B. Uploads der Stand-Brücke).
// Die Mini-PC-LED im PC-Manager ist die Summe: alles läuft über den Mini-PC.
// Paket: { start: ISO, startMs, geraete: { '<gerät>': [[abstandMs, bytes], ...] } }
class VerkehrsZaehler {
  constructor({ senden, takt = 1000, maxJeGeraet = 100, jetzt = () => Date.now() } = {}) {
    this.senden = typeof senden === 'function' ? senden : () => {};
    this.takt = takt; this.maxJeGeraet = maxJeGeraet; this.jetzt = jetzt;
    this._geraete = new Map(); this._start = 0; this._timer = null;
  }

  notiere(geraet, bytes) {
    if (!geraet || typeof geraet !== 'string') return;
    const t = this.jetzt();
    if (!this._start) this._start = t;
    const b = Math.max(0, Math.round(Number(bytes) || 0));
    const liste = this._geraete.get(geraet) || [];
    // Stoßbetrieb: mehr als maxJeGeraet Meldungen in einer Sekunde – die übrigen werden dem letzten Impuls zugeschlagen
    if (liste.length < this.maxJeGeraet) liste.push([Math.max(0, t - this._start), b]);
    else liste[liste.length - 1][1] += b;
    this._geraete.set(geraet, liste);
    if (!this._timer) {
      this._timer = setTimeout(() => this.abschicken(), this.takt);
      if (this._timer.unref) this._timer.unref();
    }
  }

  abschicken() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (!this._geraete.size) return null;
    const paket = { start: new Date(this._start).toISOString(), startMs: this._start, geraete: Object.fromEntries(this._geraete) };
    this._geraete = new Map(); this._start = 0;
    try { this.senden(paket); } catch (e) { /* die Anzeige darf den Dienst nie stören */ }
    return paket;
  }

  stop() { if (this._timer) clearTimeout(this._timer); this._timer = null; this._geraete = new Map(); this._start = 0; }
}

module.exports = { VerkehrsZaehler };
