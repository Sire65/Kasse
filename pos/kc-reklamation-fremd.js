/* KC-REKLAMATION-ANDERE-KASSE (r197, 28.12.2026) – Reklamation mit Bons der anderen Kasse.
 * Der Kassen-PC kennt alle angekommenen Bons. Dieses Modul holt sie (nur zum Lesen, nur im Arbeitsspeicher – sie zählen nie zu
 * den Umsätzen dieser Kasse) und meldet jede Reklamation über einen Bon vorher dort an. So zahlen zwei Kassen nie dasselbe Stück aus.
 *   Bon der anderen Kasse: geht nur, wenn der Kassen-PC die Vormerkung bestätigt hat.
 *   Eigener Bon: Kasse fragt nach, ob anderswo schon reklamiert wurde. Ist der Kassen-PC weg, geht es wie bisher weiter – mit Hinweis.
 * Gerechnet wird weiter an einer Stelle (app.js, kcReklamationBonZeilen). Im Übungsmodus bleibt das Modul aus. */
(function (global) {
  'use strict';
  const bons = new Map(), stand = new Map(), gilt = new Map();   // Bon-Kennung -> Bon / Stand; anspruchId -> gültig bis (Uhr der Kasse)
  let kassen = [];
  const uebung = () => (typeof global.kcUebungJetzt === 'function' ? global.kcUebungJetzt() === true : false);
  const eigene = () => { try { return String(state.master.registerId || '').toLowerCase(); } catch (e) { return ''; } };

  async function frage(nutzlast) {
    if (uebung() || typeof global.KCSyncConnection?.buildUrl !== 'function') return null;
    try {
      const a = await fetch(global.KCSyncConnection.buildUrl('/kc-sync-bon-auskunft'), { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nutzlast), signal: AbortSignal.timeout(4500) });
      return a.ok ? await a.json() : null;
    } catch (e) { return null; }
  }
  function merken(antwort) {
    (antwort.bons || []).forEach((b) => { if (b && b.transactionId) bons.set(String(b.transactionId), b); });
    (antwort.stand || []).forEach((s) => { if (s && s.id) stand.set(String(s.id), s); });
    if (Array.isArray(antwort.kassen)) kassen = antwort.kassen;
  }
  // Was diese Kasse selbst schon weiß (Bons, Protokoll, offener Bon) – das zählt sie selbst, vom Kassen-PC käme es doppelt.
  function bekannt() {
    const s = new Set(), zeile = (i) => { if (i?.complaint?.anspruchId) s.add(String(i.complaint.anspruchId)); };
    readTransactions().forEach((r) => { if ((r.items || []).some((i) => i?.refund)) { s.add(String(r.transactionId)); r.items.forEach(zeile); } });
    safeArray(WITHDRAWAL_KEY).forEach((w) => { if (w?.complaint) { s.add(String(w.withdrawalId)); if (w.complaint.anspruchId) s.add(String(w.complaint.anspruchId)); } });
    state.cart.forEach(zeile);
    return s;
  }
  // Reklamationen, die an einer anderen Kasse gebucht oder vorgemerkt sind.
  function ansprueche() {
    if (!stand.size || uebung()) return [];
    const kennt = bekannt(), aus = [];
    stand.forEach((s, id) => (s.ansprueche || []).forEach((a) => {
      if ((a.quelle && kennt.has(a.quelle)) || (a.anspruchId && kennt.has(a.anspruchId))) return;
      if (a.art === 'vormerkung' && String(a.registerId).toLowerCase() === eigene()) return;   // eigene, nicht mehr gebrauchte Vormerkung
      aus.push({ ...a, bonId: id });
    }));
    return aus;
  }
  // Grund, warum über diesen Bon nach dem Stand des Kassen-PCs nicht reklamiert werden darf ("" = keiner).
  function sperre(t) {
    const id = String(t?.transactionId || ''), s = stand.get(id), nr = String(t?.bon || '');
    if (uebung() || !s) return '';
    if (s.storniert) return `Bon ${nr} ist storniert – darüber kann nicht mehr reklamiert werden`;
    if (s.unklar) return `Zu Bon ${nr} gibt es an einer anderen Kasse eine Reklamation, deren Menge hier nicht bekannt ist – bitte die Kassenleitung fragen`;
    if (t.kcSchlank && bons.get(id) === t) return `Bon ${nr} ist sehr lang und hier nur gekürzt bekannt – bitte an ${name(t)} reklamieren`;
    return '';
  }
  const name = (t) => String(t?.registerName || t?.registerId || 'der anderen Kasse');
  const lokal = (id) => readTransactions().some((r) => String(r.transactionId) === id);
  function liste() { if (uebung() || !bons.size) return []; const da = new Set(readTransactions().map((r) => String(r.transactionId))); return [...bons.values()].filter((b) => !da.has(String(b.transactionId))).sort((a, b) => String(b.time).localeCompare(String(a.time))); }
  const bon = (id) => (uebung() ? null : bons.get(String(id)) || null);
  // Andere Kassen, von denen der Kassen-PC gerade nichts hört: ein Storno von dort könnte hier noch fehlen.
  function stille() { return kassen.filter((k) => String(k.registerId).toLowerCase() !== eigene() && !k.standby && Number(k.zuletztGehoertVorSek) > 120).map((k) => k.registerId); }

  async function laden({ nummer = '', ids = [] } = {}) {
    if (uebung()) return 'uebung';
    const a = await frage({ aktion: 'liste', nummer: String(nummer).slice(0, 40), ids: ids.slice(0, 60) });
    if (!a || !Array.isArray(a.bons)) return 'offline';
    merken(a); return 'ok';
  }
  async function auffrischen(ids) {
    if (uebung() || !ids.length) return true;
    const a = await frage({ aktion: 'liste', ids: [...new Set(ids.map(String))], mitBons: true });
    if (!a || !Array.isArray(a.stand)) return false;
    merken(a); return true;
  }
  const GRUND = {
    storniert: 'Der Bon wurde inzwischen storniert.', unklar: 'Zu diesem Bon gibt es eine Reklamation, deren Menge nicht bekannt ist.',
    stand_veraltet: 'Zu diesem Bon wurde gerade an einer anderen Kasse reklamiert.', zu_viel: 'Von diesem Artikel ist schon alles reklamiert.',
  };
  // zeilen: [{bonId, zeile, stueck, cents}]. Ergebnis "" = in Ordnung, sonst Klartext (dann nichts buchen).
  async function vormerken(anspruchId, zeilen) {
    if (uebung() || !zeilen.length) return '';
    const fremd = zeilen.some((z) => !lokal(z.bonId));
    const a = await frage({ aktion: 'vormerken', anspruchId, zeilen, bekannt: [...bekannt(), ...ansprueche().map((x) => x.quelle || x.anspruchId)].slice(-600) });
    if (!a) {
      if (!fremd || Number(gilt.get(anspruchId) || 0) > Date.now()) return '';
      return 'Der Kassen-PC ist gerade nicht erreichbar. Über einen Bon der anderen Kasse kann nur mit Kassen-PC reklamiert werden – es wurde nichts gebucht.';
    }
    if (a.ok) { gilt.set(anspruchId, Date.now() + Number(a.giltMs || 0) - 60000); return ''; }
    merken(a);
    return `${GRUND[a.grund] || 'Der Kassen-PC hat die Reklamation abgelehnt.'} Bitte den Bon neu wählen – es wurde nichts gebucht.`;
  }
  // Direkt vor dem Abrechnen: Bons auffrischen (nach einem Neuladen sind sie weg) und die Vormerkungen verlängern.
  async function vorDemBuchen(korb) {
    const zeilen = korb.filter((z) => z?.refund && z.complaint?.bonTransactionId);
    if (uebung() || !zeilen.length) return '';
    await auffrischen(zeilen.map((z) => z.complaint.bonTransactionId));
    const je = new Map();
    zeilen.forEach((z) => { const k = z.complaint.anspruchId; if (!k) return; if (!je.has(k)) je.set(k, []); je.get(k).push({ bonId: String(z.complaint.bonTransactionId), zeile: String(z.complaint.bonZeile), stueck: Number(z.qty), cents: Math.round(Math.abs(Number(z.price)) * 100) * Number(z.qty) }); });
    for (const [k, liste2] of je) { const f = await vormerken(k, liste2); if (f) return f.replace('Bitte den Bon neu wählen', 'Bitte die Reklamations-Zeile aus dem Bon löschen'); }
    return '';
  }
  // Vormerkungen zurückgeben, deren Zeile aus dem offenen Bon gelöscht wurde.
  async function aufraeumen() {
    if (!gilt.size || uebung()) return;
    const kennt = bekannt(), weg = [...gilt.keys()].filter((k) => !kennt.has(k));
    if (weg.length && await frage({ aktion: 'freigeben', anspruchIds: weg })) weg.forEach((k) => gilt.delete(k));
  }
  let uhr = 0;
  function korbGeaendert() { if (!gilt.size || uhr) return; uhr = setTimeout(() => { uhr = 0; aufraeumen(); }, 3000); }

  global.KCReklamationFremd = Object.freeze({ version: '0.1.0', laden, auffrischen, vormerken, vorDemBuchen, aufraeumen, korbGeaendert, ansprueche, sperre, liste, bon, name, stille });
})(window);
