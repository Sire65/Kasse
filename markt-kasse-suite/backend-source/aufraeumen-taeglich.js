// KC-DB-AUFRAEUMEN (13.12.2026, Prüfbericht Kassenverkehr Paket 1 / A4)
// Die Aufräum-Routinen pruneOperationalData() (Manager) und pruneAcked() (Kassen-Dienst) gab es schon, mit Fristen - sie wurden
// nur nirgends aufgerufen. Dieser kleine Zeitgeber ruft sie einmal kurz nach dem Start und dann einmal täglich auf.
//
// Schonend: es wird in Portionen gelöscht (schritt() löscht höchstens N Zeilen je Tabelle und meldet, wie viele es waren), mit
// einer kurzen Pause dazwischen. So hängt der Dienst nie spürbar, auch nicht beim allerersten Lauf mit vielen alten Zeilen -
// Kassen können währenddessen ganz normal buchen. Ein Fehler beim Aufräumen wird nur gemeldet, nie weitergeworfen: das Aufräumen
// ist nachrangig und darf den Betrieb nie stören.
'use strict';

const STUNDE = 3600 * 1000;

function starteTaeglichesAufraeumen({ name, schritt, log = console.log, ersteNachMs = 10 * 60 * 1000, taktMs = 24 * STUNDE,
  portion = 2000, pauseMs = 50, maxRunden = 500 } = {}) {
  if (typeof schritt !== 'function') throw new Error('schritt fehlt');
  let laeuft = false, gestoppt = false;
  const warte = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });

  async function einmal() {
    if (laeuft || gestoppt) return null;
    laeuft = true;
    const summe = {};
    try {
      for (let runde = 0; runde < maxRunden && !gestoppt; runde++) {
        const ergebnis = schritt(portion) || {};
        let voll = false;
        for (const [k, v] of Object.entries(ergebnis)) {
          if (typeof v !== 'number') continue;
          summe[k] = (summe[k] || 0) + v;
          if (v >= portion) voll = true; // diese Tabelle hatte mehr - noch eine Portion
        }
        if (!voll) break;
        await warte(pauseMs);
      }
      const gesamt = Object.values(summe).reduce((a, b) => a + b, 0);
      if (gesamt > 0) log(`[Aufräumen] ${name}: ${gesamt} alte Diagnose-Zeile(n) entfernt ${JSON.stringify(summe)}`);
      return summe;
    } catch (e) {
      log(`[Aufräumen] ${name}: übersprungen (${e && e.message ? e.message : e}) – nächster Versuch beim nächsten Lauf`);
      return null;
    } finally { laeuft = false; }
  }

  const erste = setTimeout(() => { einmal(); }, ersteNachMs);
  if (erste.unref) erste.unref();
  const takt = setInterval(() => { einmal(); }, taktMs);
  if (takt.unref) takt.unref();
  return { einmal, stopp() { gestoppt = true; clearTimeout(erste); clearInterval(takt); } };
}

module.exports = { starteTaeglichesAufraeumen };
