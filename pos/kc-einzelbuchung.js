// KC-KASSE-EINZELBUCHUNG (H7, r205): Gutscheinverkauf, Gutschein-Storno und Wechselgeld-Einlage einzeln an den PC-Manager melden.
//
// Bisher standen beide nur als Summe im Tagesabschluss. Die vorhandenen Listen (kc_vouchers_v1, kc_cash_movements) bleiben die
// einzige Quelle: Dieses Modul bucht nichts und legt keinen zweiten Betrag an. Es liest die Listen und meldet, was noch nicht
// gemeldet ist - gleich nach dem Vorgang und zusätzlich im Takt. Damit ist jeder Weg abgedeckt (QR, Kurzcode, Direktübergabe).
// Weg: wie Trinkgeld und Entnahmen (Meldungsart "sale" mit Kennzeichen kcArt). Kein Umsatz, keine Bonnummer.
// Kennungen: gs:<Gutscheinnummer> Verkauf · gx:<Gutscheinnummer> Storno · wg:<Übergabe>@<Kasse> Einlage. Doppelt gemeldet zählt einmal.
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const LAGER = 'kc_einzelbuchung_gemeldet_v1';
  const TAKT_MS = 20000, MAX_PRO_RUNDE = 20, TSE_FENSTER_MS = 3600000;
  const cent = (v) => Math.round((Number(v) || 0) * 100);
  const uebungsGeraet = () => { try { return kcNurUebungsGeraet() === true; } catch (e) { return true; } };   // unbekannt = nichts melden
  const kasse = () => { try { return String(state.master.registerId || ''); } catch (e) { return ''; } };

  function gutscheinSaetze(g) {
    const aus = [], reg = g.registerId || kasse(), name = state.master.registerName || '';
    if (g.issuedAt && cent(g.amount)) aus.push({ kcArt: 'gutschein', id: 'gs:' + g.code, vorgang: 'verkauf', code: g.code, time: g.issuedAt, amount: +Number(g.amount).toFixed(2), registerId: reg, registerName: name });
    const zurueck = g.cancelledAmount ?? g.amount;
    if (g.cancelledAt && cent(zurueck)) aus.push({ kcArt: 'gutschein', id: 'gx:' + g.code, vorgang: 'storno', code: g.code, time: g.cancelledAt, amount: -Number(Number(zurueck).toFixed(2)), registerId: reg, registerName: name });
    return aus;
  }
  function einlageSatz(m) {
    if (!m.transferId || !cent(m.total)) return null;
    return { kcArt: 'einlage', id: `wg:${m.transferId}@${m.registerId}`, transferId: String(m.transferId), vorgang: m.type === 'opening' ? 'anfangsbestand' : 'nachfuellung',
      time: m.importedAt || m.time, amount: +Number(m.total).toFixed(2), registerId: m.registerId, registerName: state.master.registerName || '' };
  }
  // Dieselbe Auswahl wie im Tagesabschluss (closingSnapshot): eigene Kasse, keine Übung.
  function alle() {
    const k = kasse(), aus = [];
    if (!k || uebungsGeraet()) return aus;
    for (const g of global.KCGutschein?.alle?.() || []) if (g && g.code && !g.training && (!g.registerId || g.registerId === k)) aus.push(...gutscheinSaetze(g));
    for (const m of safeArray('kc_cash_movements')) if (m && !m.training && m.registerId === k) { const s = einlageSatz(m); if (s) aus.push(s); }
    return aus;
  }

  function lies() { try { const o = JSON.parse(localStorage.getItem(LAGER) || 'null'); return o && Array.isArray(o.ids) ? new Set(o.ids) : null; } catch (e) { return null; } }
  function schreib(menge) { try { localStorage.setItem(LAGER, JSON.stringify({ v: 1, ids: [...menge] })); return true; } catch (e) { return false; } }
  // Erster Start: Was schon in einem Tagesabschluss steckt, bleibt wie es war (dort nur als Summe). Gemeldet wird ab dem offenen Tag.
  function gemeldet(saetze) {
    let m = lies(); if (m) return m;
    const grenze = safeArray(CLOSING_KEY).filter((c) => c && c.registerId === kasse()).map(kcAbschlussGrenze).filter(Boolean).sort().pop() || '';
    m = new Set(saetze.filter((s) => grenze && String(s.time) <= grenze).map((s) => s.id));
    schreib(m); return m;
  }

  // TSE: nur frische Vorgänge anstoßen. signiereVorgang (kc-tse-relay.js) stößt jeden Vorgang nur einmal an.
  const tseGesehen = new Set();
  function signieren(s) {
    if (tseGesehen.has(s.id)) return; tseGesehen.add(s.id);
    if (Math.abs(Date.now() - Date.parse(s.time)) < TSE_FENSTER_MS) kcTseSignieren(s, s.kcArt);
  }

  let laeuft = false, nochmal = false;
  async function pruefen() {
    if (laeuft) { nochmal = true; return 0; }
    laeuft = true; let n = 0;
    try {
      const senden = global.KCSyncLiveEvent?.recordReliable, saetze = alle();
      if (typeof senden !== 'function' || !saetze.length) return 0;
      const fertig = gemeldet(saetze), da = new Set(saetze.map((s) => s.id));
      const offen = saetze.filter((s) => !fertig.has(s.id));
      offen.forEach(signieren);
      for (const s of offen.slice(0, MAX_PRO_RUNDE)) {
        if (await senden('sale', s) !== true) break;   // weder angekommen noch vorgemerkt (Speicher voll): nächster Takt
        const jetzt = lies() || new Set(); jetzt.add(s.id);
        for (const id of jetzt) if (!da.has(id)) jetzt.delete(id);   // Vorgänge, die es nicht mehr gibt, nicht ewig merken
        if (!schreib(jetzt)) break;
        n++;
      }
    } catch (e) { console.warn('Einzelbuchung: Melden fehlgeschlagen', e); }
    finally { laeuft = false; if (nochmal) { nochmal = false; setTimeout(pruefen, 50); } }
    return n;
  }

  // Für den Tagesabschluss: nur die Anzahl (der Abschluss-QR-Code hat wenig Platz). Der Export prüft Anzahl und Summe dagegen.
  function fuerAbschluss(s) {
    try {
      const gut = new Map((global.KCGutschein?.alle?.() || []).filter((g) => g && g.code).map((g) => [String(g.code), g]));
      const g = (s.voucherIssuedIds || []).filter((c) => cent(gut.get(String(c))?.amount)).length
        + (s.voucherCancelledIds || []).filter((c) => { const x = gut.get(String(c)); return cent(x?.cancelledAmount ?? x?.amount); }).length;
      const e = (s.movements || []).filter((m) => cent(m?.total)).length;
      return g || e ? { einzelBuchungen: { gutscheine: g, einlagen: e } } : {};
    } catch (e) { return {}; }   // ohne Angabe behält der Export den Befund „nur als Summe“
  }

  setInterval(pruefen, TAKT_MS);
  setTimeout(pruefen, 6000);
  global.KCEinzelbuchung = { VERSION, pruefen, alle, fuerAbschluss };
})(window);
