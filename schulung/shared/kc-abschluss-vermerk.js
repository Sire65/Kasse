// KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026) – EIN Rechenkern für Vermerke zu Tagesabschlüssen, genutzt von PC-Manager
// (Kassenabschluss, Soll/Ist), Live-Monitor und Mini-PC-Tests. Anlass: Kasse 1 wurde am 12.12. um 09:46 von zu Hause
// versehentlich abgeschlossen (nur Wechselgeld 739,50 €); bei Kasse 2 landete das Wechselgeld vom 12.12. im Abschluss vom 11.12.
//
// Grundsätze (Wunsch Hansi):
//  • Der Original-Abschluss bleibt unverändert (Kassenbeleg). Ein Vermerk ist ein eigener, verknüpfter Eintrag mit Grund,
//    Name und Zeit. Rücknahme = weiterer Eintrag (art "aufgehoben"), nie Löschen.
//  • Das Soll eines als Irrtum gekennzeichneten Abschlusses wird beim NÄCHSTEN Abschluss derselben Kasse dazugerechnet:
//      umfang "ganz": das ganze Soll (inkl. eines eigenen Übertrags) blieb in der Kasse → Soll wirksam 0, alles geht weiter.
//      umfang "teil": nur betrag (z. B. Wechselgeld vom neuen Markttag) gehört in den nächsten Abschluss.
//  • Ist der nächste Abschluss noch nicht da, steht der Betrag als „offener Übertrag“ bei der Kasse (nie stillschweigend weg).
(function (global) {
  'use strict';
  const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const k = (id) => String(id || '').toLowerCase();

  // Je Abschluss der gültige Irrtum-Vermerk (letzter Eintrag gewinnt; „aufgehoben“ nimmt ihn zurück).
  function aktive(vermerke) {
    const je = new Map();
    (Array.isArray(vermerke) ? vermerke : []).filter((v) => v && v.closingId && (v.art === 'irrtum' || v.art === 'aufgehoben'))
      .sort((a, b) => String(a.zeit || '').localeCompare(String(b.zeit || '')))
      .forEach((v) => { if (v.art === 'aufgehoben') je.delete(v.closingId); else je.set(v.closingId, v); });
    return je;
  }

  // closings: Abschlüsse (KCLOSE1, unverändert). Ergebnis: { proAbschluss: Map(closingId → info), offen: Map(kasse → {betrag, quellen}) }
  // info: { irrtum, sollKasse, uebertragRein, quellenRein, sollWirksam, uebertragRaus }
  function berechne(closings, vermerke) {
    const akt = aktive(vermerke), proAbschluss = new Map(), offen = new Map();
    const jeKasse = new Map();
    (Array.isArray(closings) ? closings : []).filter((c) => c && c.closingId && c.registerId).forEach((c) => {
      const kasse = k(c.registerId); if (!jeKasse.has(kasse)) jeKasse.set(kasse, []);
      if (!jeKasse.get(kasse).some((x) => x.closingId === c.closingId)) jeKasse.get(kasse).push(c);
    });
    for (const [kasse, liste] of jeKasse) {
      liste.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      let carry = 0, quellen = [];
      for (const c of liste) {
        const soll = r2(c.expectedCash), v = akt.get(c.closingId) || null;
        let raus = 0, neueQuellen = [];
        if (v) {
          if (v.umfang === 'teil') { raus = Math.min(Math.max(r2(v.betrag), 0), soll); neueQuellen = [{ closingId: c.closingId, betrag: raus, createdAt: c.createdAt }]; }
          else { raus = r2(carry + soll); neueQuellen = quellen.concat([{ closingId: c.closingId, betrag: soll, createdAt: c.createdAt }]); }
        }
        proAbschluss.set(c.closingId, { irrtum: v, sollKasse: soll, uebertragRein: r2(carry), quellenRein: quellen.slice(),
          sollWirksam: r2(carry + soll - raus), uebertragRaus: r2(raus) });
        carry = v ? r2(raus) : 0; quellen = v ? neueQuellen : [];
      }
      if (carry) offen.set(kasse, { betrag: carry, quellen });
    }
    return { proAbschluss, offen, aktive: akt };
  }

  // Abschlüsse mit wirksamem Soll (neue Objekte – das Original bleibt unberührt). Für Soll/Ist-Vergleiche.
  function mitWirksamemSoll(closings, vermerke) {
    const { proAbschluss } = berechne(closings, vermerke);
    return (Array.isArray(closings) ? closings : []).map((c) => {
      const i = c && proAbschluss.get(c.closingId);
      if (!i || (!i.irrtum && !i.uebertragRein)) return c;
      return { ...c, expectedCash: i.sollWirksam, sollKasse: i.sollKasse, uebertragRein: i.uebertragRein, uebertragAus: i.quellenRein.map((q) => q.closingId),
        ...(i.irrtum ? { irrtum: { vermerkId: i.irrtum.vermerkId, umfang: i.irrtum.umfang, betrag: i.irrtum.betrag, grund: i.irrtum.grund, name: i.irrtum.name, zeit: i.irrtum.zeit } } : {}) };
    });
  }

  global.KCAbschlussVermerk = { aktive, berechne, mitWirksamemSoll, VERSION: '1.0.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.KCAbschlussVermerk;
})(typeof window !== 'undefined' ? window : globalThis);
