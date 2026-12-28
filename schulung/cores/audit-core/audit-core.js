/* KC Audit-Core 0.3.0 – lückenloses Änderungsprotokoll (KC-PROTOKOLL-LUECKENLOS, M19, r197).
 *
 * Jeder Eintrag bekommt je Gerät eine fortlaufende Nummer und eine Prüfsumme über sich und seinen Vorgänger.
 * Fehlt später ein Eintrag oder wurde er geändert, ist das erkennbar (hier und im PC-Manager).
 *
 * Ablauf:  append() schreibt den Eintrag sofort in den Eingang (localStorage, ein Schlüssel je Eintrag) und kehrt zurück –
 *          kein Verkauf und keine Anmeldung wartet auf das Protokoll. Danach bekommt er in der IndexedDB Nummer und
 *          Prüfsumme; erst wenn das gespeichert ist, verschwindet er aus dem Eingang. Stürzt das Gerät dazwischen ab, holt
 *          der nächste Start ihn nach (gleiche auditId = nie doppelt).
 * Löschen: Der Kern löscht nichts. Eine Frist ist noch nicht entschieden (Betreiber 28.12.2026).
 * Namen:   Im Protokoll steht nur eine Kennung (kennung()), nie der Name. Namensfelder werden vor dem Speichern geleert.
 *          PINs, Passwörter und Schlüssel kommen wie bisher nicht hinein.
 * Alte Einträge (vor 0.3.0) liegen in der Ablage „alt“: ohne Nummer, nur auf dem Gerät, nicht Teil der Kette.
 */
(function (global) {
  'use strict';
  const VERSION = '0.3.0';
  const KEY = 'kc_audit_events_v021';            // Ablage bis 0.2.0 – wird einmal in „alt“ übernommen
  const EINGANG = 'kc_audit_ein_v1:';
  const MAX_EINTRAG = 6000;                      // Zeichen als JSON-Text; der Dienst nimmt höchstens 8192 je Meldung
  const pfad = String((global.location && global.location.pathname) || '');
  const APP = (/\/schulung\//.test(pfad) ? 'schulung-' : '') + (/\/pc-manager\//.test(pfad) ? 'manager' : /\/rechner\//.test(pfad) ? 'rechner' : 'kasse');
  const DB_NAME = 'kc_audit_v1_' + APP;
  const MERKEN = 2000;                           // so viele Einträge hält read() im Arbeitsspeicher

  // ---- Inhalt säubern --------------------------------------------------------------------------------------------------
  const GEHEIM = /pin|password|passwort|secret|token|credential|schluessel/i;
  const PERSON = /^(operator|operators|operatorname|operatorprofiles|owner|holder|actor|bediener|person|people|persons|members?|mitglied(er)?|vorname|nachname|firstname|lastname|email|mail|phone|telefon|address|anschrift|contact|kontakt|changedby|createdby)$/i;
  const sanitize = (v, tiefe = 0) => {
    if (v == null || typeof v === 'number' || typeof v === 'boolean') return v;
    if (typeof v === 'string') return v.slice(0, 500);
    if (tiefe > 8) return '…';
    if (Array.isArray(v)) return v.slice(0, 50).map((x) => sanitize(x, tiefe + 1));
    if (typeof v !== 'object') return undefined;
    const o = {};
    for (const [k, x] of Object.entries(v)) { if (GEHEIM.test(k)) continue; o[k] = PERSON.test(k) && x ? '[Person]' : sanitize(x, tiefe + 1); }
    return o;
  };
  // Kennung einer Person: aus ihrer festen ID gerechnet, ohne den Namen zu nennen (die Bediener-ID ist aus dem Namen gebildet).
  // Der PC-Manager rechnet dieselbe Kennung aus seiner Bedienerliste und zeigt den Namen dazu, solange es die Person dort gibt.
  function kennung(id) {
    const t = String(id == null ? '' : id).trim().toLowerCase(); if (!t) return 'unbekannt';
    let a = 0x811c9dc5, b = 0x01000193;
    for (let i = 0; i < t.length; i++) { a = Math.imul(a ^ t.charCodeAt(i), 0x01000193) >>> 0; b = Math.imul(b + t.charCodeAt(i) * (i + 7), 0x85ebca6b) >>> 0; }
    return 'B-' + (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).slice(0, 10).toUpperCase();
  }
  const istObjekt = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  // Nur was sich geändert hat – ganze Artikel oder Einstellungen wären je Eintrag zu groß und verdecken die Änderung.
  function unterschied(vorher, nachher) {
    if (!istObjekt(vorher) || !istObjekt(nachher)) return { before: vorher, after: nachher };
    const b = {}, a = {};
    for (const k of new Set([...Object.keys(vorher), ...Object.keys(nachher)])) if (JSON.stringify(vorher[k]) !== JSON.stringify(nachher[k])) { b[k] = vorher[k]; a[k] = nachher[k]; }
    return { before: b, after: a };
  }
  const laenge = (o) => JSON.stringify(JSON.stringify(o)).length;
  function kuerzen(row) {
    if (laenge(row) <= MAX_EINTRAG) return row;
    const felder = [...new Set([...Object.keys(istObjekt(row.before) ? row.before : {}), ...Object.keys(istObjekt(row.after) ? row.after : {})])].slice(0, 60).map((f) => f.slice(0, 40));
    row.before = null; row.after = { gekuerzt: true, felder };
    if (laenge(row) > MAX_EINTRAG) row.metadata = { gekuerzt: true };
    return row;
  }

  // ---- Eingang (localStorage) ------------------------------------------------------------------------------------------
  const eingangSchluessel = () => { const p = EINGANG + APP + ':', n = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(p)) n.push(k); } return n.sort(); };
  let zaehler = 0;
  function eingangLesen() {
    const aus = [];
    try { for (const k of eingangSchluessel()) { try { const r = JSON.parse(localStorage.getItem(k)); if (r && r.auditId) aus.push([k, r]); } catch (e) { console.warn('Protokoll: Eintrag im Eingang nicht lesbar', k); } } } catch (e) { /* Speicher gesperrt */ }
    return aus;
  }

  let merker = [];                               // zuletzt gespeicherte Einträge (für read/query)
  function append(event = {}) {
    const d = unterschied(event.before === undefined ? event.oldValue : event.before, event.after === undefined ? event.newValue : event.after);
    const row = kuerzen({ auditId: event.auditId || uuid(), time: event.time || new Date().toISOString(), actor: String(event.actorId || 'unbekannt').slice(0, 60),
      role: event.role || 'unknown', deviceId: event.deviceId || null, registerId: event.registerId || null, sessionId: event.sessionId || null, action: String(event.action || 'unknown').slice(0, 80),
      entity: event.entity || null, entityId: event.entityId == null ? null : String(event.entityId).slice(0, 120), result: event.result || 'success', reason: event.reason == null ? null : String(event.reason).slice(0, 500),
      before: sanitize(d.before), after: sanitize(d.after), metadata: sanitize(event.metadata) });
    if (APP.endsWith('rechner')) { merker.push(row); merker = merker.slice(-MERKEN); return row; }   // der Rechner speichert grundsätzlich nichts
    if (!zaehler) zaehler = eingangSchluessel().reduce((m, k) => Math.max(m, Number(k.slice((EINGANG + APP + ':').length).split(':')[0]) || 0), 0);
    // Wirft bei vollem Speicher – der Aufrufer meldet das sichtbar (nie still verlieren).
    localStorage.setItem(EINGANG + APP + ':' + String(zaehler + 1).padStart(12, '0') + ':' + row.auditId, JSON.stringify(row));
    zaehler++;
    verarbeiten();
    return row;
  }
  function uuid() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID();
    const b = global.crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // ---- Kette (IndexedDB) -----------------------------------------------------------------------------------------------
  let dbVersprechen = null;
  function db() {
    if (dbVersprechen) return dbVersprechen;
    dbVersprechen = new Promise((ok, nein) => {
      if (!global.indexedDB) return nein(new Error('IndexedDB fehlt'));
      const q = global.indexedDB.open(DB_NAME, 1);
      q.onupgradeneeded = () => { const d = q.result; d.createObjectStore('eintraege', { keyPath: 'nr' }).createIndex('id', 'id', { unique: true }); d.createObjectStore('alt', { keyPath: 'auditId' }); d.createObjectStore('kopf', { keyPath: 'k' }); };
      q.onsuccess = () => { const d = q.result; d.onversionchange = () => { d.close(); dbVersprechen = null; }; d.onclose = () => { dbVersprechen = null; }; ok(d); };
      q.onerror = () => nein(q.error); q.onblocked = () => nein(new Error('Protokollspeicher ist belegt'));
    });
    dbVersprechen.catch(() => { dbVersprechen = null; });
    return dbVersprechen;
  }
  // Eine Transaktion; arbeit(tx, setzeErgebnis) stellt die Anfragen, das Ergebnis gilt erst nach dem Speichern.
  async function mitTx(ablagen, art, arbeit) {
    const d = await db();
    return new Promise((ok, nein) => {
      let erg; const tx = d.transaction(ablagen, art);
      tx.oncomplete = () => ok(erg); tx.onabort = () => nein(tx.error || new Error('Protokoll nicht gespeichert')); tx.onerror = () => {};
      arbeit(tx, (w) => { erg = w; });
    });
  }
  const kopfLesen = () => mitTx(['kopf'], 'readonly', (tx, setze) => { const q = tx.objectStore('kopf').get('kopf'); q.onsuccess = () => setze(q.result || null); });
  async function sha256(text) {
    if (global.KCKrypto) return global.KCKrypto.sha256Hex(text);
    const b = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  const pruefsumme = (vorher, text) => sha256(vorher + '\n' + text);

  let laeuft = null, nochmal = false, fehler = null, altErledigt = false;
  function verarbeiten() {
    if (laeuft) { nochmal = true; return laeuft; }
    laeuft = (async () => {
      do { nochmal = false; if (!altErledigt) await altesUebernehmen(); for (let v = 0; v < 100 && await schub() === 'erneut'; v++); } while (nochmal);
      fehler = null;
    })().catch((e) => { fehler = String((e && e.message) || e); console.warn('Protokoll: Nummerierung wartet', e); }).finally(() => { laeuft = null; });
    return laeuft;
  }
  async function altesUebernehmen() {
    let alt = null;
    try { alt = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { console.warn('Protokoll: alte Ablage nicht lesbar, bleibt liegen'); }
    if (Array.isArray(alt)) { if (alt.length) await alteEintraege(alt); localStorage.removeItem(KEY); }
    altErledigt = true;
  }
  // Einträge aus der Zeit vor der Nummerierung aufheben (auch das frühere Verwaltungsprotokoll der Kasse).
  async function alteEintraege(rows) {
    const gut = (rows || []).filter((r) => r && r.auditId);
    if (!gut.length) return 0;
    await mitTx(['alt'], 'readwrite', (tx) => gut.forEach((r) => tx.objectStore('alt').put(r)));
    return gut.length;
  }
  async function schub() {
    const offen = eingangLesen(); if (!offen.length) return 'fertig';
    const kopf = await kopfLesen() || { k: 'kopf', kette: uuid(), seit: new Date().toISOString(), nr: 0, p: 'ANFANG', gesendetBis: 0 };
    const da = await mitTx(['eintraege'], 'readonly', (tx, setze) => { const s = new Set(); offen.forEach(([, r]) => { const q = tx.objectStore('eintraege').index('id').getKey(r.auditId); q.onsuccess = () => { if (q.result !== undefined) s.add(r.auditId); }; }); setze(s); });
    let nr = kopf.nr, p = kopf.p; const neu = [];
    for (const [, r] of offen.slice(0, 200)) {
      if (da.has(r.auditId)) continue; da.add(r.auditId);
      const t = JSON.stringify({ nr: ++nr, kette: kopf.kette, ...r }), v = p;
      p = await pruefsumme(v, t); neu.push({ nr, id: r.auditId, v, p, t });
    }
    // Ein zweites Fenster kann inzwischen weitergeschrieben haben: dann nichts speichern und mit dem neuen Stand noch einmal.
    const erg = await mitTx(['eintraege', 'kopf'], 'readwrite', (tx, setze) => {
      const q = tx.objectStore('kopf').get('kopf');
      q.onsuccess = () => {
        const jetzt = q.result;
        if ((jetzt ? jetzt.nr : 0) !== kopf.nr || jetzt && jetzt.kette !== kopf.kette) return setze('erneut');
        neu.forEach((e) => tx.objectStore('eintraege').add(e));
        tx.objectStore('kopf').put({ ...kopf, ...(jetzt || {}), nr, p }); setze('ok');
      };
    });
    if (erg === 'erneut') return erg;
    offen.slice(0, 200).forEach(([k]) => { try { localStorage.removeItem(k); } catch (e) { /* bleibt liegen, wird nicht doppelt gezählt */ } });
    merker = merker.concat(neu.map((e) => JSON.parse(e.t))).slice(-MERKEN);
    return offen.length > 200 ? 'erneut' : 'ok';
  }

  // ---- Lesen, Prüfen, Weitergeben --------------------------------------------------------------------------------------
  const alle = (ablage, ab = null, anzahl) => mitTx([ablage], 'readonly', (tx, setze) => { const q = tx.objectStore(ablage).getAll(ab === null ? null : global.IDBKeyRange.lowerBound(ab, true), anzahl); q.onsuccess = () => setze(q.result || []); });
  // Sofort verfügbar: die neuesten Einträge (Arbeitsspeicher und Eingang). Das ganze Protokoll liefert exportJson().
  function read() { const da = new Set(merker.map((r) => r.auditId)); return merker.concat(eingangLesen().map(([, r]) => r).filter((r) => !da.has(r.auditId))); }
  function query(filter = {}) { return read().filter((x) => Object.entries(filter).every(([k, v]) => v == null || x[k] === v)); }
  async function stand() {
    try { await verarbeiten(); const k = await kopfLesen(); return { ok: !fehler, fehler, app: APP, kette: k ? k.kette : null, seit: k ? k.seit : null, bis: k ? k.nr : 0, gesendetBis: k ? k.gesendetBis || 0 : 0, wartend: eingangLesen().length }; }
    catch (e) { return { ok: false, fehler: String((e && e.message) || e), app: APP, kette: null, seit: null, bis: 0, gesendetBis: 0, wartend: eingangLesen().length }; }
  }
  // Rechnet die ganze Kette nach. ok nur, wenn jede Nummer da ist und jede Prüfsumme stimmt; sonst die erste schlechte Stelle.
  async function pruefen() {
    await verarbeiten();
    const k = await kopfLesen(), e = await alle('eintraege');
    if (!k) return { ok: null, anzahl: 0, grund: 'noch_kein_eintrag' };
    let v = 'ANFANG';
    for (let i = 0; i < e.length; i++) {
      if (e[i].nr !== i + 1) return { ok: false, anzahl: e.length, nr: i + 1, grund: 'fehlt' };
      if (e[i].v !== v || await pruefsumme(v, e[i].t) !== e[i].p) return { ok: false, anzahl: e.length, nr: e[i].nr, grund: 'geaendert' };
      v = e[i].p;
    }
    if (e.length !== k.nr || v !== k.p) return { ok: false, anzahl: e.length, nr: e.length + 1, grund: 'fehlt' };
    return { ok: true, anzahl: e.length };
  }
  async function nichtGesendet(anzahl = 25) { await verarbeiten(); const k = await kopfLesen(); return k ? { kette: k.kette, bis: k.nr, e: (await alle('eintraege', k.gesendetBis || 0, anzahl)).map((x) => [x.nr, x.v, x.p, x.t]) } : null; }
  const kopfAendern = (f) => mitTx(['kopf'], 'readwrite', (tx, setze) => { const q = tx.objectStore('kopf').get('kopf'); q.onsuccess = () => { if (!q.result) return; const n = f(q.result); tx.objectStore('kopf').put(n); setze(n); }; });
  const gesendet = (kette, bis) => kopfAendern((k) => (k.kette === kette ? { ...k, gesendetBis: Math.max(k.gesendetBis || 0, Math.min(bis, k.nr)) } : k));
  const erneutSenden = () => kopfAendern((k) => ({ ...k, gesendetBis: 0 }));   // der Dienst nimmt nichts doppelt
  async function exportJson() {
    await verarbeiten(); const k = await kopfLesen();
    return { format: 'KC_AUDIT_V2', version: VERSION, createdAt: new Date().toISOString(), app: APP, kette: k ? k.kette : null, seit: k ? k.seit : null, bis: k ? k.nr : 0,
      eintraege: k ? (await alle('eintraege')).map((x) => [x.nr, x.v, x.p, x.t]) : [], alt: await alle('alt'), wartend: eingangLesen().map(([, r]) => r) };
  }
  // Nur für „Datenbank leeren“ / „Gerät verloren“. Danach beginnt eine neue Kette – der PC-Manager zeigt das als Neubeginn.
  function allesLoeschen() {
    eingangLesen().forEach(([k]) => localStorage.removeItem(k)); try { localStorage.removeItem(KEY); } catch (e) { /* */ }
    merker = []; return new Promise((ok) => { try { const q = global.indexedDB.deleteDatabase(DB_NAME); q.onsuccess = q.onerror = q.onblocked = () => ok(); } catch (e) { ok(); } });
  }

  global.KCAuditCore = Object.freeze({ VERSION, KEY, APP, DB_NAME, EINGANG, append, read, query, exportJson, sanitize, kennung, stand, pruefen, nichtGesendet, gesendet, erneutSenden, alteEintraege, allesLoeschen, fertig: verarbeiten });
  // Nach dem Start: Liegengebliebenes nachholen und die neuesten Einträge bereitstellen.
  if (!APP.endsWith('rechner')) setTimeout(() => { verarbeiten().then(async () => { const k = await kopfLesen(); if (k) { const da = new Set(merker.map((r) => r.auditId)); merker = (await alle('eintraege', Math.max(0, k.nr - MERKEN))).map((x) => JSON.parse(x.t)).filter((r) => !da.has(r.auditId)).concat(merker).slice(-MERKEN); } }).catch(() => {}); }, 1500);
  if (!APP.endsWith('rechner')) setInterval(() => { if (fehler || eingangSchluessel().length) verarbeiten(); }, 60000);
})(window);
