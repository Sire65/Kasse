/* r184 (26.12.2026) – Korrekturen aus der vierzehnten Prüfung, Kasse. Aufruf: node tests/pruefung-vierzehn-kasse.test.cjs [E1 …]
   E1 KC-AUSVERKAUFT-UEBUNG-GETRENNT: „Ausverkauft“ in der Übung bleibt in der Übung.
   E2 KC-STEMPELN-UEBUNG-GETRENNT: Kommen/Gehen in der Übung ist keine Arbeitszeit.
   E3 KC-NEBENDATEN-BESCHAEDIGT: beschädigte Nebendaten verhindern weder Start noch X-Bericht noch Abschluss. */
'use strict';
const H = require('./hilfe-kasse-browser.cjs');
const pr = H.pruefer(10);
const SEITEN = ['pos', 'schulung/pos'], NUR = process.argv.slice(2);
const TEILE = {};
const HILFE = `window.zu=()=>document.querySelectorAll('dialog[open]').forEach((d)=>{try{d.close()}catch(e){}});window.c=(x)=>Math.round(Number(x||0)*100);window.warte=(ms)=>new Promise((r)=>setTimeout(r,ms));
window.bon=async(id)=>{zu();state.cart=[];resetDiscount();addConfiguredProduct(saleProductView(PRODUCTS.find((x)=>x.id===id)),null);state.given=100;const r=await completeSale('cash',{silent:true});zu();return r};
window.lage=()=>{const s=closingSnapshot();return{bons:s.tx.length,soll:c(s.expectedCash),echt:safeArray('kc_closings').length,uebung:safeArray('kc_closings_schulung').length,modus:state.master.trainingMode===true,kasse:state.master.registerId}};
window.einspielen=async(b)=>{pendingBackupImport=b;state.role='superadmin';const k=document.getElementById('applyBackupImport');k.disabled=false;k.onclick();await warte(200);document.getElementById('confirmAction').click();for(let i=0;i<60&&!document.getElementById('messageDialog').open;i++)await warte(100);const t=document.getElementById('messageTitle').textContent+' | '+document.getElementById('messageText').textContent;zu();return t};`;
async function bereit(q) { await q.waitForFunction(() => typeof _txHydrated !== 'undefined' && typeof completeSale === 'function', null, { timeout: 60000 }); await q.waitForTimeout(1800); await q.getByText('KASSE STARTEN').click({ timeout: 2500 }).catch(() => {}); await q.waitForTimeout(400); await q.evaluate(async () => { await _txHydrated; document.querySelectorAll('dialog[open]').forEach((d) => d.close()); }); await q.evaluate(HILFE); }
async function oeffne(ctx, basis, pfad, js) { const q = await ctx.newPage(); q.on('pageerror', (e) => js.push(e.message)); q.on('dialog', (d) => d.accept().catch(() => {})); await q.goto(basis + pfad + '/index.html'); await bereit(q); return q; }

// alle Meldungen an den Kassen-PC abfangen; antwort(pfad) liefert den Inhalt der Antwort
async function abfangen(ctx, basis, post, antwort) {
  await ctx.route((u) => !String(u).startsWith(basis) && /\/kc-sync-[a-z]+-|:47392/.test(String(u)), (q) => {
    const pfad = new URL(q.request().url()).pathname; if (q.request().method() === 'POST') { let b = null; try { b = JSON.parse(q.request().postData()); } catch (e) { b = null; } post.push([pfad, b]); }
    const a = antwort(pfad); if (!a) return q.abort();
    return q.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(a) });
  });
}

TEILE.E1 = async () => {
  for (const d of SEITEN) pr(`${d}: E1 Kennung und Fernlöschen`, H.lies(d + '/kc-ausverkauft.js').includes('KC-AUSVERKAUFT-UEBUNG-GETRENNT') && H.lies(d + '/kc-sync-remote-command.js').includes("'kc_ausverkauft_schulung_v1'"));
  pr('E1 Marktstart-Leeren räumt die Übungsliste mit auf', H.lies('market-start-reset/app.js').includes("'kc_ausverkauft_schulung_v1'"));
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/', post = []; let liste = ['grot']; await p.close();
    await abfangen(ctx, basis, post, (pfad) => (/sold-out-status/.test(pfad) ? { ausverkauft: liste } : /sold-out-melden/.test(pfad) ? { gemeldet: true } : null));
    const sold = () => post.filter((x) => /sold-out/.test(x[0])).map((x) => x[1]);
    const probe = (q, id) => q.evaluate((id) => { zu(); state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null); const n = state.cart.length; state.cart = []; return n; }, id);
    const setze = (q, id, an) => q.evaluate(([id, an]) => KCAusverkauftSammel.setzeStatusMehrere([id], an), [id, an]);
    const s = await oeffne(ctx, basis, 'schulung/pos', js);
    const v0 = await probe(s, 'hering'), v1 = await probe(s, 'grot'); await setze(s, 'hering', true); const v2 = await probe(s, 'hering');
    pr('E1 Schulungskasse: „Ausverkauft“ wirkt dort, echte Sperren werden nicht übernommen', v0 === 1 && v1 === 1 && v2 === 0, JSON.stringify([v0, v1, v2]));
    pr('E1 Schulungskasse: nichts an den Kassen-PC gemeldet, echte Liste unberührt', sold().length === 0 && await s.evaluate(() => localStorage.getItem('kc_ausverkauft_v1') === null && localStorage.getItem('kc_ausverkauft_schulung_v1') === '["hering"]'), JSON.stringify(sold()));
    await s.reload(); await bereit(s); pr('E1 Schulungskasse: Übungssperre bleibt nach dem Neuladen, Freigeben geht', await probe(s, 'hering') === 0 && (await setze(s, 'hering', false), await probe(s, 'hering')) === 1); await setze(s, 'hering', true); await s.close();
    const e = await oeffne(ctx, basis, 'pos', js);
    pr('E1 echte Kasse im selben Browser: Übungssperre gilt nicht, echte Sperre vom Kassen-PC gilt', await probe(e, 'hering') === 1 && await probe(e, 'grot') === 0);
    await setze(e, 'hering', true); pr('E1 Gegenprobe – echte Kasse: Sperren wirkt und wird gemeldet', await probe(e, 'hering') === 0 && sold().length === 1 && sold()[0].articleId === 'hering' && sold()[0].soldOut === true, JSON.stringify(sold()));
    await e.close(); post.length = 0;
    // Schulungstablet über ?schulung=1
    const t = await ctx.newPage(); t.on('pageerror', (x) => js.push(x.message)); await t.goto(basis + 'pos/index.html?schulung=1'); await bereit(t); await setze(t, 'becher', true);
    pr('E1 Schulungstablet (?schulung=1): „Ausverkauft“ wird nicht gemeldet', sold().length === 0 && await probe(t, 'becher') === 0, JSON.stringify(sold())); await t.close();
    pr('keine Skriptfehler (E1)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

TEILE.E2 = async () => {
  for (const d of SEITEN) pr(`${d}: E2 Kennung, Fernlöschen`, H.lies(d + '/time-clock-pos.js').includes('KC-STEMPELN-UEBUNG-GETRENNT') && H.lies(d + '/kc-sync-remote-command.js').includes("'kc_time_clock_events_schulung_v1'"));
  pr('E2 Kassen-PC nimmt Übungs-Stempel auf beiden Wegen nicht an', (H.lies('markt-kasse-suite/backend-source/manager-companion/index.js').match(/e\.training === true/g) || []).length >= 2);
  await H.mitKasse(['pos'], async (p, seite, js, ctx) => {
    const basis = new URL(p.url()).origin + '/', post = []; await p.close();
    await abfangen(ctx, basis, post, (pfad) => (/time|zeiterfassung|event|melden|push/.test(pfad) ? { ok: true, accepted: true, angekommen: [] } : null));
    const zeit = () => post.filter((x) => /time_clock|ereignisse|"staff"|"in"/.test(JSON.stringify(x)));
    const einrichten = (q) => q.evaluate(() => { localStorage.setItem('kc_time_clock_config_v1', JSON.stringify({ enabled: true, eventId: 'WM-2026', allowBirthCode: true, allowManualTime: true })); });
    const oeffnen = async (q) => { await q.evaluate(() => { zu(); document.getElementById('timeClockBtn').click(); }); await q.fill('#tcPosCredential', 'KC-0010'); await q.click('#tcPosIdentify'); return q.evaluate(() => KCTimeClockPOS.richtung()); };
    const stempeln = async (q) => { const r = await oeffnen(q); await q.evaluate(() => document.getElementById('tcPosCommit').click()); await q.waitForTimeout(500); return [r, await q.evaluate(() => document.getElementById('tcPosMessage').textContent)]; };
    const lager = (q) => q.evaluate(() => ({ echt: JSON.parse(localStorage.getItem('kc_time_clock_events_v1') || '[]'), ueb: JSON.parse(localStorage.getItem('kc_time_clock_events_schulung_v1') || '[]') }));
    const s = await oeffne(ctx, basis, 'schulung/pos', js); await einrichten(s); await s.reload(); await bereit(s);
    const a = await stempeln(s), l1 = await lager(s); await s.evaluate(() => KCTimeClockPOS.meldeZeiten());
    pr('E2 Schulungskasse: Kommen gespeichert, gekennzeichnet, nur in der Übungsliste, Anzeige sagt „Übung“', a[0] === 'in' && /Übung/.test(a[1]) && l1.echt.length === 0 && l1.ueb.length === 1 && l1.ueb[0].training === true, JSON.stringify([a, l1.echt.length, l1.ueb.length]));
    pr('E2 Schulungskasse: nichts gemeldet', zeit().length === 0, JSON.stringify(zeit()).slice(0, 200));
    await s.waitForTimeout(1300); const offen = await s.evaluate(() => document.getElementById('tcPosOffen')?.textContent || '');
    const g = await oeffnen(s); pr('E2 Schulungskasse: danach wird „Gehen“ angeboten – Üben funktioniert vollständig', g === 'out' && /Übung/.test(offen), JSON.stringify([g, offen]));
    pr('E2 Schulungskasse: Anwesenheitsampel zeigt den Übungs-Stempel', await s.evaluate(async () => { await KCTeamPraesenz.aktualisieren(); return KCTeamPraesenz.ereignisse().length === 1 && KCTeamPraesenz.farbe('kc-0010') === 'gruen'; }));
    await s.close();
    const v = await ctx.newPage(); await v.goto(basis + 'pos/version-manifest.json'); await v.evaluate(() => localStorage.setItem('kc_time_clock_events_v1', '[null]')); await v.close();   // leerer Eintrag darf das Stempeln nicht abbrechen
    const e = await oeffne(ctx, basis, 'pos', js);
    pr('E2 echte Kasse im selben Browser: niemand anwesend, „Kommen“ wird angeboten', await e.evaluate(async () => { await KCTeamPraesenz.aktualisieren(); return KCTeamPraesenz.farbe('kc-0010') === 'rot'; }) && await oeffnen(e) === 'in');
    const b = await stempeln(e), l2 = await lager(e);
    pr('E2 Gegenprobe – echte Kasse: Kommen gespeichert ohne Übungskennzeichen und gemeldet', b[0] === 'in' && !/Übung/.test(b[1]) && l2.echt.length === 1 && !l2.echt[0].training && zeit().length > 0, JSON.stringify([b, l2.echt.length, zeit().length]));
    await e.close(); post.length = 0;
    const t = await ctx.newPage(); t.on('pageerror', (x) => js.push(x.message)); await t.goto(basis + 'pos/index.html?schulung=1'); await bereit(t); await t.evaluate(HILFE);
    const c = await stempeln(t); await t.evaluate(() => KCTimeClockPOS.meldeZeiten()); const l3 = await lager(t);
    pr('E2 Schulungstablet (?schulung=1): Übungs-Stempel gekennzeichnet, nicht gemeldet, echter Stempel zählt nicht mit', c[0] === 'in' && l3.echt.length === 2 && l3.echt[1].training === true && zeit().length === 0, JSON.stringify([c, l3.echt.length, zeit().length])); await t.close();
    const r = await ctx.newPage(); await r.goto(basis + 'pos/index.html?schulung=0'); await bereit(r); await r.evaluate(HILFE);
    pr('E2 zurück in der echten Kasse: Übungs-Stempel zählt nicht und wird nicht nachgemeldet', await oeffnen(r) === 'out' && await r.evaluate((id) => !KCTimeClockPOS.offeneEreignisse().includes(id), l3.echt[1].id)); await r.close();
    pr('keine Skriptfehler (E2)', js.length === 0, js.slice(0, 2).join(' | '));
  }, { uebung: true });
};

TEILE.E3 = async () => {
  for (const d of SEITEN) pr(`${d}: E3 Kennung`, H.lies(d + '/app.js').includes('KC-NEBENDATEN-BESCHAEDIGT'));
  const K = '{kaputt', N = 'null', L = '[null]', stumm = 0, neben = /Nebendaten waren beschädigt/, stamm = /Gespeicherte Daten waren beschädigt/;
  const FAELLE = [['kc_pos_display_profile_v014', K, neben], ['kc_pos_display_profile_v014', '[1]', neben], ['kc_offer_overrides_v100', K, neben], ['kc_products_v050', 'MISCH', stamm], ['kc_products_v050', L, stamm], ['kc_groups_v050', 'MISCH', stamm], ['kc_groups_v050', L, stamm],
    ['kc_packages_v100', 'MISCH', stamm], ['kc_offers_v100', L, stamm], ['kc_health_log_v100', N, stumm], ['kc_health_log_v100', '{"x":1}', stumm], ['kc_package_ai_state_v100', K, stumm], ['kc_package_ai_state_v100', N, stumm],
    ['kc_admin_audit_v017', K, neben], ['kc_admin_changes_v017', L, neben], ['kc_cash_import_audit', K, neben], ['kc_cash_used_transfers', K, neben], ['kc_pos_exchange_used', K, neben], ['kc_account_master_v029', K, neben], ['kc_account_events_v029', K, neben], ['kc_account_events_v029', N, stumm], ['kc_account_invoices_v029', L, neben]];
  await H.mitKasse(SEITEN, async (p, seite, js) => {
    const start = async () => { await p.reload(); await p.waitForFunction(() => typeof _txHydrated !== 'undefined' && typeof completeSale === 'function', null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500); };
    await start(); const grund = await p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }), fehl = [];
    for (const [key, wert, erwartet] of (seite === 'pos' ? FAELLE : FAELLE.filter((x, i) => [0, 3, 9, 11, 19].includes(i)))) {
      const n0 = js.length;
      const roh = await p.evaluate(([g, k, w]) => { localStorage.clear(); Object.entries(g).forEach(([a, b]) => localStorage.setItem(a, b)); if (w === 'MISCH') { const l = JSON.parse(g[k]); l.splice(1, 0, null); w = JSON.stringify(l); } localStorage.setItem(k, w); return w; }, [grund, key, wert]);
      await start();
      const r = await p.evaluate(async ([js, k]) => { try { eval(js); const text = [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent).join(' ') + ' ' + (document.getElementById('systemHint')?.textContent || ''); const n = PRODUCTS.length; zu(); await bon('hering'); const s = closingSnapshot(); zu(); const da = PRODUCTS.some((x) => x.id === 'hering');
        const vor = safeArray(CLOSING_KEY).length; createClosing({}); zu(); return { text, da, sperre: letzterAbschlussFehler === KC_SCHULUNG_ECHT_TEXT, n, kopie: localStorage.getItem(k + '__beschaedigt'), due: s.tx.length, zu: safeArray(CLOSING_KEY).length - vor, namen: [...(typeof KC_SPEICHER_SCHADEN === 'undefined' ? [] : KC_SPEICHER_SCHADEN)] }; } catch (e) { return { wirft: String(e.message) }; } }, [HILFE, key]);
      const gut = !r.wirft && js.length === n0 && r.da && r.due >= 1 && (r.zu === 1 || (seite !== 'pos' && r.sperre)) && (erwartet ? erwartet.test(r.text) && r.kopie === roh : !r.namen.includes(key)) && (wert !== 'MISCH' || key !== 'kc_products_v050' || r.n === JSON.parse(grund[key]).length);
      if (!gut) fehl.push([key, wert, { ...r, text: String(r.text || '').slice(0, 160), kopie: String(r.kopie).slice(0, 30) }, js.slice(n0, n0 + 2)]);
    }
    pr(`${seite}: E3 beschädigte Nebendaten – Kasse startet, verkauft, schließt ab und meldet es`, fehl.length === 0, JSON.stringify(fehl).slice(0, 1500));
    await p.evaluate((g) => { localStorage.clear(); Object.entries(g).forEach(([a, b]) => localStorage.setItem(a, b)); }, grund); await start();
    pr(`${seite}: E3 Gegenprobe – unbeschädigt: keine Meldung`, await p.evaluate(() => KC_SPEICHER_SCHADEN.length === 0 && !/beschädigt/.test([...document.querySelectorAll('dialog[open]')].map((d) => d.textContent).join(' '))));
  });
};

(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', H.lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-vierzehn-kasse.test.cjs'));
  for (const k of Object.keys(TEILE)) if (!NUR.length || NUR.includes(k)) await TEILE[k]();
  pr.ende();
})().catch((e) => { console.log('FEHLER  Testlauf abgebrochen', e); process.exit(1); });
