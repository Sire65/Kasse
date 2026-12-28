// KC-PROTOKOLL-LUECKENLOS (M19, r197): das nummerierte Änderungsprotokoll (cores/audit-core) an den Dienst am Stand-PC geben.
//
// Weg: derselbe wie Kassenprotokoll und Verkäufe (KCMeldeweg → Kassen-Dienst → Manager), eigene Meldungsart "audit_log".
// Gesendet wird höchstens einmal pro Minute in kleinen Bündeln und erst, wenn der Dienst es ankündigt (auditProtokoll in den
// Stammdaten). Auf der Kasse bleibt alles liegen; „gesendet“ heißt nur: nicht noch einmal schicken. Fehlt im PC-Manager etwas,
// schickt „Protokoll noch einmal senden“ alles erneut – der Dienst nimmt nichts doppelt.
// Die Schulungskasse führt ihr eigenes Protokoll und sendet nichts.
(function (global) {
  'use strict';
  const VERSION = '1.0.0', TAKT_MS = 60000, BUENDEL_ZEICHEN = 7000, BUENDEL_JE_TAKT = 4;   // der Dienst nimmt höchstens 8192 Zeichen je Meldung
  const sicher = (fn, sonst) => { try { return fn(); } catch (e) { return sonst; } };
  let laeuft = null;
  async function lauf() {
    const kern = global.KCAuditCore, melden = global.KCMeldeweg && global.KCMeldeweg.ueberCompanion;
    if (!kern || kern.APP !== 'kasse' || typeof melden !== 'function') return 0;
    if (sicher(() => state.master.auditProtokoll, null) !== true) return 0;
    const kasse = String(sicher(() => state.master.registerId, '') || ''); if (!kasse) return 0;
    let n = 0;
    for (let runde = 0; runde < BUENDEL_JE_TAKT; runde++) {
      const d = await kern.nichtGesendet(25);
      if (!d || !d.e.length) break;
      const teil = [];
      for (const z of d.e) { if (teil.length && JSON.stringify({ registerId: kasse, kette: d.kette, bis: d.bis, e: teil.concat([z]) }).length > BUENDEL_ZEICHEN) break; teil.push(z); }
      if ((await melden('audit_log', { registerId: kasse, kette: d.kette, bis: d.bis, e: teil })) !== true) break;
      await kern.gesendet(d.kette, teil[teil.length - 1][0]); n += teil.length;
    }
    return n;
  }
  function senden() { if (!laeuft) laeuft = lauf().catch((e) => { console.warn('Protokoll: Senden später erneut', e); return 0; }).finally(() => { laeuft = null; }); return laeuft; }

  const knopf = document.getElementById('auditErneutSenden');
  if (knopf) knopf.addEventListener('click', async () => {
    const aus = document.getElementById('auditErneutStatus'), zeigen = (t) => { if (aus) aus.textContent = t; };
    if (sicher(() => state.master.auditProtokoll, null) !== true) return zeigen('Der Kassen-PC nimmt das Protokoll nicht an (ältere Version oder noch keine Verbindung). Es bleibt vollständig auf diesem Gerät.');
    knopf.disabled = true;
    try {
      await laeuft; await global.KCAuditCore.erneutSenden(); await senden();
      const s = await global.KCAuditCore.stand();
      zeigen(!s.ok ? 'Protokoll: Stand unbekannt.' : s.gesendetBis >= s.bis ? `Übergeben: Nr. 1 bis ${s.bis}.` : s.gesendetBis ? `Übergeben bis Nr. ${s.gesendetBis} von ${s.bis}, der Rest folgt von selbst.` : 'Noch nichts übergeben – es wird jede Minute erneut versucht.');
    } catch (e) { zeigen('Nicht gesendet: ' + ((e && e.message) || e)); } finally { knopf.disabled = false; }
  });
  setInterval(senden, TAKT_MS);
  global.addEventListener('online', senden);
  global.KCAuditSenden = { version: VERSION, senden };
})(window);
