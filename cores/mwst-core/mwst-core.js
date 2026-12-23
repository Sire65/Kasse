/* KC-MWST-KERN (19.12.2026, Paket MwSt): EINE Stelle, die einen Bon nach Steuersätzen aufteilt.
   Genutzt von: Kassenbon (MwSt-Ausweis), X-/Z-Bericht, PC-Manager-Auswertung und Finanzamt-Export (DSFinV-K).
   So rechnen alle Ausgaben gleich - auf den Cent.

   Regeln (gerechnet wird in ganzen Cent, nie mit Gleitkomma-Resten):
   - Ware: Steuersatz der Bonzeile (taxRate). Kombi mit verschiedenen Sätzen: Aufteilung nach den Einzelpreisen der
     Bestandteile (components mit price + taxRate, oder satzGewichte [[satz, gewicht], ...] aus schlankem Bon/PC-Manager).
   - Pfand an der Zeile: Satz des einzelnen Pfandteils (deposits[].taxRate), sonst pfandTeile [[satz, centJeStueck]],
     sonst pfandSatz. Pfand ist nur dann eigener Anteil, wenn der Zeilenbetrag es enthält (wie im Finanzamt-Export).
   - Eigene Pfand-Artikel (Rückgabe, Pfandmarke): wie Ware, mit ihrem eigenen Steuersatz.
   - Rabatt: mindert die rabattierte Ware anteilig je Steuersatz (Quelle sourceItemKey bzw. sourceItemKeys/rabattAufListe, sonst alle Waren des Bons).
   - Gutschein-Einlösung ist Zahlung, kein Umsatz - zählt nicht.
   - Was keinem Satz sicher zuzuordnen ist (alter Bon ohne Satz), steht als „ohne Steuersatz“ - es wird nichts geraten.
   - Netto je Satz = Brutto / (1 + Satz), auf den Cent gerundet; MwSt = Brutto - Netto (je Satz auf der Summe). */
(function (global) {
  'use strict';
  const VERSION = '1.0.2';
  // 1.0.1 (20.12.2026, dritte Prüfung Paket B, KC-MWST-STORNO-INTERN): Der Storno eines Personal-/Helferbons (type reversal,
  // originalType personal/helfer) zählte negativ in der MwSt - der Bon selbst war nie drin. X-Bericht, Abschluss und
  // PC-Manager-Auswertung zeigten so zu wenig Umsatzsteuer. Jetzt bleibt auch der Storno draußen (wie beim Umsatz).
  const cent = (v) => Math.round(Number(v || 0) * 100);
  const istZahl = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  const satzVon = (v) => { if (!istZahl(v)) return null; const n = Number(v); return n >= 0 && n <= 100 ? n : null; };

  // Betrag (Cent, mit Vorzeichen) nach Gewichten aufteilen, Rundungsrest an die größten Reste: Summe stimmt immer genau.
  function verteilen(betragCent, gewichte) {
    const g = gewichte.filter((x) => x && Number(x[1]) > 0);
    const summe = g.reduce((s, x) => s + Number(x[1]), 0);
    if (!g.length || !(summe > 0)) return null;
    const vz = betragCent < 0 ? -1 : 1, abs = Math.abs(betragCent);
    const roh = g.map((x) => ({ satz: x[0], exakt: abs * Number(x[1]) / summe }));
    roh.forEach((r) => { r.cent = Math.floor(r.exakt); r.rest = r.exakt - r.cent; });
    let fehlt = abs - roh.reduce((s, r) => s + r.cent, 0);
    [...roh].sort((a, b) => b.rest - a.rest).forEach((r) => { if (fehlt > 0) { r.cent++; fehlt--; } });
    const m = new Map();
    roh.forEach((r) => m.set(r.satz, (m.get(r.satz) || 0) + vz * r.cent));
    return m;
  }

  // Gewichte der Steuersätze einer Kombi-Zeile: [[satz, gewicht], ...] oder null.
  function satzGewichte(it) {
    if (Array.isArray(it?.satzGewichte) && it.satzGewichte.length && it.satzGewichte.every((x) => Array.isArray(x) && satzVon(x[0]) !== null && Number(x[1]) > 0)) return it.satzGewichte.map((x) => [satzVon(x[0]), Number(x[1])]);
    const c = Array.isArray(it?.components) ? it.components : [];
    if (c.length && c.every((k) => satzVon(k?.taxRate) !== null && Number(k?.price) > 0)) {
      const m = new Map(); c.forEach((k) => m.set(satzVon(k.taxRate), (m.get(satzVon(k.taxRate)) || 0) + cent(k.price) * (Number(k.qty) > 0 ? Number(k.qty) : 1)));
      return [...m.entries()];
    }
    return null;
  }
  // Ware einer Zeile (Cent) je Satz. Map satz->cent; Schlüssel null = ohne Steuersatz.
  function wareAnteile(it, wareCent) {
    const m = new Map();
    if (!wareCent) return m;
    const s = satzVon(it?.taxRate);
    if (s !== null) { m.set(s, wareCent); return m; }
    const g = satzGewichte(it);
    if (g) { if (g.length === 1) m.set(g[0][0], wareCent); else return verteilen(wareCent, g); return m; }
    m.set(null, wareCent); return m;
  }
  // Pfand einer Zeile je Satz für qty Stück. jeStueckCent = Pfand je Stück laut Bon.
  function pfandAnteile(it, qty, jeStueckCent) {
    const m = new Map(), dazu = (k, v) => { if (v) m.set(k, (m.get(k) || 0) + v); };
    const teile = (Array.isArray(it?.deposits) ? it.deposits : []).filter((d) => cent(d?.price));
    if (teile.length) { teile.forEach((d) => dazu(satzVon(d.taxRate) ?? satzVon(it?.pfandSatz), cent(d.price) * qty)); return m; }
    if (Array.isArray(it?.pfandTeile) && it.pfandTeile.length) { it.pfandTeile.forEach((x) => dazu(satzVon(x[0]), Math.round(Number(x[1]) * qty))); return m; }
    dazu(satzVon(it?.pfandSatz), jeStueckCent * qty);
    return m;
  }
  const istGutschein = (it) => !!(it?.voucherCredit || it?.gutschein || it?.category === 'Gutschein');
  const istRabatt = (it) => !!(it?.discountLine || it?.id === 'DISCOUNT' || it?.category === 'Rabatt' || it?.category === 'Positionsrabatt');

  // Einen Bon aufteilen. Rückgabe in Cent: {anteile: Map satz->brutto, ohne, rest, zeilen:[{index, anteile}]}.
  function bonCent(bon) {
    // r173 (Prüfung 7): auch bei der Pfandregel „included“ steckt das Pfand im Zeilenbetrag (lineUnit) und hat seinen eigenen Satz.
    // Vorher rechnete die Kasse es dort mit dem Satz der Ware, der PC-Manager (kennt die Regel nicht) getrennt – zwei Ergebnisse.
    const pfandImBetrag = bon?.depositRule ? bon.depositRule !== 'manual' : true;
    const gesamt = new Map(), dazu = (k, v) => { if (v) gesamt.set(k, (gesamt.get(k) || 0) + v); };
    const waren = [], rabatte = [], zeilen = []; let gutscheinCent = 0;
    (Array.isArray(bon?.items) ? bon.items : []).forEach((it, index) => {
      const qty = Number(it.qty || 0);
      if (istGutschein(it)) { gutscheinCent += istZahl(it.lineTotal) ? cent(it.lineTotal) : istZahl(it.betrag) ? cent(it.betrag) : cent(Number(it.price || 0) * (qty || 1)); return; }
      const voll = istZahl(it.lineTotal) ? cent(it.lineTotal) : istZahl(it.betrag) ? cent(it.betrag) : cent(Number(it.price || 0) * qty);
      if (istRabatt(it)) { rabatte.push({ cent: voll, quelle: it.sourceItemKey || null, auf: Number.isInteger(it.rabattAuf) ? it.rabattAuf : null, quellen: Array.isArray(it.sourceItemKeys) && it.sourceItemKeys.length ? it.sourceItemKeys.map(String) : null, aufListe: Array.isArray(it.rabattAufListe) && it.rabattAufListe.length ? it.rabattAufListe : null, index }); return; }
      const deps = (Array.isArray(it.deposits) ? it.deposits : []).reduce((s, d) => s + cent(d?.price), 0);
      const jeStueck = deps || (Array.isArray(it.pfandTeile) ? it.pfandTeile.reduce((s, x) => s + Math.round(Number(x[1])), 0) : 0) || cent(it.pfand);
      const mitBetrag = istZahl(it.lineTotal) || istZahl(it.betrag);
      const pfand = pfandImBetrag && jeStueck && mitBetrag ? jeStueck * qty : 0;
      const ware = wareAnteile(it, voll - pfand), pf = pfand ? pfandAnteile(it, qty, jeStueck) : new Map();
      const zeile = new Map();
      ware.forEach((v, k) => { dazu(k, v); zeile.set(k, (zeile.get(k) || 0) + v); });
      pf.forEach((v, k) => { dazu(k, v); zeile.set(k, (zeile.get(k) || 0) + v); });
      waren.push({ key: it.key || null, ware, index });
      zeilen.push({ index, anteile: zeile, pfand: pf });
    });
    for (const r of rabatte) {
      // r173 (Prüfung 7): Bon-Rabatt mit Zeilenliste (aufListe / quellen) mindert nur diese Zeilen – nicht mehr alle Waren des Bons.
      let ziel = r.auf !== null ? waren.filter((w) => w.index === r.auf) : r.quelle ? waren.filter((w) => w.key === r.quelle) : r.aufListe ? waren.filter((w) => r.aufListe.includes(w.index)) : r.quellen ? waren.filter((w) => w.key !== null && r.quellen.includes(String(w.key))) : waren;
      if (!ziel.length) ziel = waren;   // Bezug nicht (mehr) auffindbar: anteilig auf alle Waren
      const g = new Map(); ziel.forEach((w) => w.ware.forEach((v, k) => { if (k !== null) g.set(k, (g.get(k) || 0) + Math.abs(v)); }));
      const ohneSatz = ziel.some((w) => w.ware.has(null));
      const m = !ohneSatz && g.size ? verteilen(r.cent, [...g.entries()]) : null;
      const zeile = m || new Map([[null, r.cent]]);
      zeile.forEach((v, k) => dazu(k, v));
      zeilen.push({ index: r.index, anteile: zeile, rabatt: true });
    }
    // Gutschein-Einlösung als Minus-Zeile ist Zahlung: der Bonbetrag „due“ ist schon um sie gemindert - für den Abgleich wieder dazu.
    const soll = (istZahl(bon?.due) ? cent(bon.due) : cent(bon?.total)) - gutscheinCent;
    const summe = [...gesamt.values()].reduce((s, v) => s + v, 0);
    const rest = soll - summe;
    if (rest) dazu(null, rest);
    const ohne = gesamt.get(null) || 0; gesamt.delete(null);
    return { anteile: gesamt, ohne, rest, zeilen };
  }
  // Map satz->brutto (Cent) in eine sortierte Tabelle mit Netto und Steuer (Euro) umwandeln.
  function tabelle(anteile, ohneCent) {
    const saetze = [...anteile.entries()].filter(([, b]) => b).sort((a, b) => b[0] - a[0]).map(([satz, b]) => {
      const netto = Math.round(b * 100 / (100 + satz));
      return { satz, brutto: b / 100, netto: netto / 100, steuer: (b - netto) / 100 };
    });
    const sum = (f) => Math.round(saetze.reduce((s, x) => s + Math.round(x[f] * 100), 0)) / 100;
    return { saetze, ohneSteuersatz: (ohneCent || 0) / 100, brutto: Math.round(saetze.reduce((s, x) => s + Math.round(x.brutto * 100), 0) + (ohneCent || 0)) / 100, netto: sum('netto'), steuer: sum('steuer') };
  }
  // Öffentlich: ein Bon.
  function bon(b) { const r = bonCent(b); return { ...tabelle(r.anteile, r.ohne), rest: r.rest / 100, zeilen: r.zeilen }; }
  // Personal/Helfer und ihr Storno: kein Entgelt, keine Umsatzsteuer.
  const istIntern = (b) => ['personal', 'helfer'].includes(b?.type) || ['personal', 'helfer'].includes(b?.originalType);
  // Öffentlich: viele Bons (Bericht). Übung und Personal/Helfer (kein Entgelt) bleiben draußen; Stornos zählen negativ mit.
  function bons(liste, opt = {}) {
    const ges = new Map(); let ohne = 0, anzahl = 0;
    for (const b of Array.isArray(liste) ? liste : []) {
      if (!b || b.training || b.kcArt) continue;
      if (!opt.mitPersonal && istIntern(b)) continue;
      const r = bonCent(b); anzahl++;
      r.anteile.forEach((v, k) => ges.set(k, (ges.get(k) || 0) + v)); ohne += r.ohne;
    }
    return { ...tabelle(ges, ohne), bons: anzahl };
  }
  const prozent = (s) => `${String(s).replace('.', ',')} %`;
  // Kennbuchstabe je Steuersatz wie auf üblichen Kassenbons: A = 19 %, B = 7 %, C = 0 %. Andere Sätze (falls eingestellt)
  // bekommen D, E, … in absteigender Reihenfolge der auf dem Bon vorkommenden Sätze - auf einem Bon immer eindeutig.
  function buchstabe(satz, alle = []) {
    const fest = { 19: 'A', 7: 'B', 0: 'C' };
    if (fest[satz]) return fest[satz];
    const andere = [...new Set(alle.filter((x) => !(x in fest)))].sort((a, b) => b - a);
    const i = andere.indexOf(satz);
    return String.fromCharCode(68 + Math.max(0, i));
  }
  const api = { VERSION, bon, bons, istIntern, verteilen, satzGewichte, wareAnteile, pfandAnteile, bonCent, prozent, buchstabe };
  global.KCMwstCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.KCReleaseManifest?.register?.('mwstCore', VERSION);
})(typeof window !== 'undefined' ? window : globalThis);
