'use strict';
// KC-REKLAMATION-ANDERE-KASSE (r197): Der Kassen-PC gibt gekoppelten Kassen Auskunft über Bons der anderen Kassen und
// passt auf, dass über eine Bon-Zeile zusammen nie mehr reklamiert wird, als gekauft wurde.
//   Quelle ist allein received_events (die über den sicheren Weg angekommenen Buchungen) – es gibt keine zweite Bon-Liste.
//   Vormerkung: Bevor eine Kasse erstattet, meldet sie die Stücke hier an (bon_ansprueche). Sie gilt GILT_MS lang und wird durch
//   die gebuchte Reklamation ersetzt (gleiche anspruchId am Bon bzw. im Protokoll). So zahlen zwei Kassen nie dasselbe Stück aus.
//   Unklares (gekürzte alte Meldung ohne Bezug je Zeile) wird als „unklar“ gemeldet, nie als „nichts reklamiert“.
const GILT_MS = 60 * 60 * 1000, HOECHSTENS = 40;
const text = (v, n) => String(v == null ? '' : v).slice(0, n);
const cent = (v) => Math.round(Number(v || 0) * 100);
const ziffern = (v) => String(v || '').replace(/\D/g, '').replace(/^0+/, '');

function tabelle(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS bon_ansprueche (
    anspruch_id TEXT NOT NULL, bon_id TEXT NOT NULL, zeile TEXT NOT NULL, stueck INTEGER NOT NULL, cents INTEGER NOT NULL,
    register_id TEXT NOT NULL, bis INTEGER NOT NULL, PRIMARY KEY (anspruch_id, bon_id, zeile))`);
}

// Verzeichnis im Arbeitsspeicher, wächst mit jeder neuen Buchung mit (rowid). Jede Anfrage liest nur das Neue.
const verzeichnisse = new WeakMap();
const leer = () => ({ bis: 0, bons: new Map(), storniert: new Map(), ansprueche: new Map(), unklar: new Map(), ids: new Set(), gesehen: new Set() });
function verzeichnis(db) {
  let v = verzeichnisse.get(db);
  const hoch = Number(db.prepare('SELECT MAX(rowid) AS n FROM received_events').get().n || 0);
  if (!v || hoch < v.bis) { v = leer(); verzeichnisse.set(db, v); }
  if (hoch === v.bis) return v;
  for (const z of db.prepare("SELECT rowid AS r, payload FROM received_events WHERE rowid > ? AND type = 'sale' ORDER BY rowid").iterate(v.bis)) {
    let p; try { p = JSON.parse(z.payload); } catch (e) { continue; }
    if (p && typeof p === 'object' && p.training !== true) aufnehmen(v, p, Number(z.r));
  }
  v.bis = hoch;
  return v;
}
function aufnehmen(v, p, r) {
  const id = text(p.kcArt === 'entnahme' ? p.withdrawalId || p.id : p.transactionId, 100);
  if (!id || v.gesehen.has(id) || (p.kcArt && p.kcArt !== 'entnahme')) return;   // dieselbe Buchung zweimal gemeldet zählt einmal
  v.gesehen.add(id);
  const wer = { quelle: id, registerId: text(p.registerId, 40), registerName: text(p.registerName, 80) };
  const dazu = (bonId, a) => { const k = text(bonId, 100); if (!v.ansprueche.has(k)) v.ansprueche.set(k, []); v.ansprueche.get(k).push(a); if (a.anspruchId) v.ids.add(a.anspruchId); };
  const unklar = (bonId) => { const k = text(bonId, 100); if (!v.unklar.has(k)) v.unklar.set(k, []); v.unklar.get(k).push(wer); };
  if (p.kcArt === 'entnahme') {
    const c = p.complaint;
    if (!c || c.outcome !== 'ersatz' || !c.bonTransactionId) return;
    if (c.artikelGekuerzt) unklar(c.bonTransactionId);
    for (const a of c.articles || []) {
      if (!a.bonZeile) { unklar(c.bonTransactionId); continue; }
      dazu(c.bonTransactionId, { ...wer, art: 'ersatz', storniertDurch: text(c.refundTransactionId, 100), bon: text(c.refundBon, 40), zeile: text(a.bonZeile, 200), stueck: Math.max(0, Math.floor(Number(a.qty) || 0)), cents: 0, anspruchId: text(c.anspruchId, 64) });
    }
    return;
  }
  if (p.type === 'reversal') { if (p.originalTransactionId) v.storniert.set(text(p.originalTransactionId, 100), text(p.bon || p.bonNumber, 40)); return; }
  const genannt = new Set();
  for (const i of Array.isArray(p.items) ? p.items : []) {
    const c = i && i.refund && i.complaint;
    if (!c || !c.bonTransactionId || !c.bonZeile) continue;
    genannt.add(String(c.bonTransactionId));
    dazu(c.bonTransactionId, { ...wer, art: 'auszahlung', storniertDurch: id, bon: text(p.bon || p.bonNumber, 40), zeile: text(c.bonZeile, 200), stueck: Math.max(0, Math.floor(Number(i.qty) || 0)), cents: cent(Math.abs(Number(i.price || 0))) * Number(i.qty || 0), anspruchId: text(c.anspruchId, 64) });
  }
  for (const b of String(p.complaintOfIds || '').split(',').map((x) => x.trim()).filter(Boolean)) if (!genannt.has(b)) unklar(b);
  if (p.type === 'sale') v.bons.set(id, { r, nummer: ziffern(p.bon || p.bonNumber), registerId: wer.registerId });
}

// Nur, was die andere Kasse zum Rechnen braucht: keine Bediener, keine Gutschein-Nummern, keine Notizen, keine Helfergruppen.
function fuerKasse(db, eintrag) {
  const z = db.prepare('SELECT payload FROM received_events WHERE rowid = ?').get(eintrag.r);
  let p; try { p = JSON.parse(z.payload); } catch (e) { return null; }
  const o = {};
  for (const k of ['transactionId', 'bon', 'bonNumber', 'time', 'registerId', 'registerName', 'type', 'method', 'payment', 'due', 'total', 'kcSchlank']) if (p[k] !== undefined) o[k] = p[k];
  if (p.discount && Array.isArray(p.discount.keys)) o.discount = { keys: p.discount.keys };
  o.items = (Array.isArray(p.items) ? p.items : []).filter(Boolean).map((i) => {
    const x = { ...i }; delete x.complaint; delete x.note; delete x.positionDiscount;
    if (x.voucherCredit) { x.voucherCredit = {}; x.name = 'Gutschein'; x.key = 'gutschein'; } if (x.gutschein) x.gutschein = true;
    return x;
  });
  return o;
}

function ansprueche(db, v, bonId, jetzt) {
  const fest = (v.ansprueche.get(bonId) || []).filter((a) => !v.storniert.has(a.storniertDurch)).map(({ storniertDurch, ...a }) => a);
  const offen = db.prepare('SELECT * FROM bon_ansprueche WHERE bon_id = ? AND bis > ?').all(bonId, jetzt).filter((a) => !v.ids.has(a.anspruch_id))
    .map((a) => ({ quelle: '', art: 'vormerkung', registerId: a.register_id, registerName: '', bon: '', zeile: a.zeile, stueck: Number(a.stueck), cents: Number(a.cents), anspruchId: a.anspruch_id }));
  return fest.concat(offen);
}
function auskunft(db, v, id, jetzt) {
  const b = v.bons.get(id);
  return { id, bekannt: !!b, storniert: v.storniert.has(id), stornoBon: v.storniert.get(id) || '', unklar: (v.unklar.get(id) || []).some((w) => !v.storniert.has(w.quelle)), ansprueche: ansprueche(db, v, id, jetzt) };
}
const idListe = (x) => [...new Set((Array.isArray(x) ? x : []).map((i) => text(i, 100)).filter(Boolean))].slice(0, 80);

// Bons der anderen Kassen (neueste zuerst) oder alle Bons mit dieser Nummer; dazu der Stand der eigenen Bons (ids).
function liste(db, kasse, { nummer, ids, mitBons } = {}, jetzt = Date.now()) {
  tabelle(db);
  const v = verzeichnis(db), treffer = [], n = ziffern(nummer), eigene = idListe(ids);
  if (mitBons) eigene.forEach((id) => { const b = v.bons.get(id); if (b) treffer.push([id, b]); });
  else for (const [id, b] of [...v.bons].reverse()) {
    if (treffer.length >= HOECHSTENS) break;
    if (n ? b.nummer === n : (nummer ? false : b.registerId.toLowerCase() !== String(kasse).toLowerCase())) treffer.push([id, b]);
  }
  return { bons: treffer.map(([, b]) => fuerKasse(db, b)).filter(Boolean), stand: [...new Set([...eigene, ...treffer.map(([id]) => id)])].map((id) => auskunft(db, v, id, jetzt)) };
}

// zeilen: [{bonId, zeile, stueck, cents}], bekannt: Kennungen (quelle/anspruchId) der Reklamationen, die die Kasse schon kennt.
// Läuft in einem Zug durch (kein await) – zwei Kassen können sich nicht überholen.
function vormerken(db, kasse, { anspruchId, zeilen, bekannt } = {}, jetzt = Date.now()) {
  tabelle(db);
  const aid = text(anspruchId, 64), roh = (Array.isArray(zeilen) ? zeilen : []).slice(0, 60).map((z) => ({ bonId: text(z && z.bonId, 100), zeile: text(z && z.zeile, 200), stueck: Math.floor(Number(z && z.stueck) || 0), cents: Math.max(0, Math.round(Number(z && z.cents) || 0)) }));
  if (!aid || !roh.length || roh.some((z) => !z.bonId || !z.zeile || z.stueck < 1)) return { ok: false, grund: 'ungueltig' };
  const v = verzeichnis(db);
  if (v.ids.has(aid)) return { ok: true, gebucht: true, giltMs: GILT_MS };
  const je = new Map();
  roh.forEach((z) => { const k = z.bonId + '\u0000' + z.zeile, a = je.get(k); if (a) { a.stueck += z.stueck; a.cents += z.cents; } else je.set(k, { ...z }); });
  const kennt = new Set((Array.isArray(bekannt) ? bekannt : []).map(String)), stand = idListe([...je.values()].map((z) => z.bonId)).map((id) => auskunft(db, v, id, jetzt));
  const nein = (grund) => ({ ok: false, grund, stand });
  for (const z of je.values()) {
    const s = stand.find((x) => x.id === z.bonId), b = v.bons.get(z.bonId);
    if (s.storniert) return nein('storniert');
    if (s.unklar) return nein('unklar');
    const andere = s.ansprueche.filter((a) => a.anspruchId !== aid && a.zeile === z.zeile);
    if (andere.some((a) => !kennt.has(a.quelle) && !kennt.has(a.anspruchId))) return nein('stand_veraltet');
    if (!b) continue;   // eigener Bon der Kasse, der hier noch nicht angekommen ist: Menge prüft die Kasse selbst
    const p = fuerKasse(db, b), i = p && p.items.find((x) => String(x.key) === z.zeile);
    if (!i && p && p.kcSchlank) continue;   // gekürzte Meldung: Zeile nicht sicher zuzuordnen, die Kasse mit dem Bon rechnet selbst
    if (andere.reduce((n, a) => n + a.stueck, 0) + z.stueck > Math.floor(Number(i && i.qty) || 0)) return nein('zu_viel');
  }
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM bon_ansprueche WHERE anspruch_id = ? OR bis < ?').run(aid, jetzt - 86400000);
    const rein = db.prepare('INSERT INTO bon_ansprueche (anspruch_id, bon_id, zeile, stueck, cents, register_id, bis) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const z of je.values()) rein.run(aid, z.bonId, z.zeile, z.stueck, z.cents, text(kasse, 40), jetzt + GILT_MS);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { ok: true, giltMs: GILT_MS };
}
// Nur die eigene Kasse kann ihre Vormerkung zurücknehmen.
function freigeben(db, kasse, anspruchIds) {
  tabelle(db);
  const weg = db.prepare('DELETE FROM bon_ansprueche WHERE anspruch_id = ? AND LOWER(register_id) = LOWER(?)');
  return { ok: true, frei: idListe(anspruchIds).reduce((n, id) => n + Number(weg.run(id, String(kasse)).changes), 0) };
}

module.exports = { liste, vormerken, freigeben, GILT_MS };
