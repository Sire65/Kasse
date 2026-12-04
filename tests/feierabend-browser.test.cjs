// KC-FEIERABEND im Browser: Knopf „🌙 Feierabend“ an der Kasse (MEHR-Menü) und im PC-Manager (Kopfzeile + Karte).
// Der PC wird durch einen Test-Dienst ersetzt (abgefangene Anfragen) – es wird nichts heruntergefahren.
// Aufruf: node tests/feierabend-browser.test.cjs
'use strict';
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const PORT = Number(process.env.P || 8974);
const ohneLaerm = (js) => js.filter((x) => !/access control|kc-sync|Load failed|Failed to fetch|127\.0\.0\.1:4739|ERR_|net::/.test(x));

function testPc() {
  const pc = { plan: null, aufrufe: [], einst: { sicherheitsnetz: true, uhrzeit: '23:30' }, vorwarnung: false, protokoll: [] };
  const um = new Date(Date.now() + 60000).toISOString();
  pc.status = () => ({ plan: pc.plan, einstellungen: pc.einst, sicherheitsnetz: { aktiv: pc.einst.sicherheitsnetz && !pc.plan, naechsteAbschaltung: new Date(new Date().setHours(23, 30, 0, 0)).toISOString(), verschoben: null, vorwarnung: pc.vorwarnung }, protokoll: pc.protokoll });
  pc.aktion = (aktion, von, daten = {}) => {
    pc.aufrufe.push(`${aktion}:${von}`);
    if (aktion === 'pruefen') return { allesUebertragen: false, punkte: [{ ok: true, text: 'Kasse 1: alles beim Manager' }, { ok: false, text: 'Nach Hause: 2 Ereignis(se) warten' }] };
    if (aktion === 'starten') { pc.plan = { von, phase: 'faehrt_herunter', abschaltungUm: um, allesUebertragen: false, punkte: [] }; pc.protokoll.push({ zeit: new Date().toISOString(), art: 'gestartet', von }); }
    if (aktion === 'abbrechen') { pc.plan = null; pc.protokoll.push({ zeit: new Date().toISOString(), art: 'abgebrochen', von }); }
    if (aktion === 'verschieben') pc.vorwarnung = false;
    if (aktion === 'einstellungen') pc.einst = { sicherheitsnetz: daten.sicherheitsnetz, uhrzeit: daten.uhrzeit };
    return pc.status();
  };
  return pc;
}

(async () => {
  await new Promise((r) => s.listen(PORT, r)); const b = await pw.chromium.launch();
  try {
    // ---------- Kasse ----------
    for (const pin of [false, true]) {
      const pc = testPc(); pc.vorwarnung = true;
      const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      p.on('dialog', (d) => d.accept());
      await ctx.route((u) => u.pathname === '/kc-sync-feierabend', async (route) => {
        const d = JSON.parse(route.request().postData() || '{}');
        const daten = d.aktion === 'status' ? pc.status() : pc.aktion(d.aktion, `kasse:${d.registerId}`);
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, daten }) });
      });
      await p.addInitScript((pin) => {
        localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false }));
        if (pin) localStorage.setItem('kc_pin_lock_hash_v1', 'f'.repeat(64)); // wird im Test durch den echten Hash von 2468 ersetzt
      }, pin);
      await p.goto(`http://127.0.0.1:${PORT}/Kasse/pos/index.html`); await p.waitForTimeout(3000);
      if (pin) await p.evaluate(async () => localStorage.setItem('kc_pin_lock_hash_v1', await KCKrypto.sha256Hex('2468')));
      const n = `Kasse${pin ? ' mit PIN' : ''}`;
      const knopf = await p.evaluate(() => { const b = document.getElementById('kcFeierabendBtn'); return b ? { im: !!b.closest('#moreDialog .more-grid'), text: b.textContent } : null; });
      pr(`${n}: Knopf „🌙 Feierabend“ im MEHR-Menü`, knopf && knopf.im && /Feierabend/.test(knopf.text), JSON.stringify(knopf));
      await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.getElementById('moreDialog').showModal(); document.getElementById('kcFeierabendBtn').click(); });
      await p.waitForTimeout(800);
      const vorher = await p.evaluate(() => ({ offen: document.getElementById('kcFeierabendDialog')?.open, text: document.getElementById('kcFaInhalt')?.textContent || '', pinSichtbar: !document.getElementById('kcFaPinZeile').hidden, spaeter: !!document.getElementById('kcFaSpaeter'), more: document.getElementById('moreDialog').open }));
      pr(`${n}: Dialog zeigt Prüfung (was noch fehlt) und Sicherheitsnetz`, vorher.offen && !vorher.more && /2 Ereignis/.test(vorher.text) && /Sicherheitsnetz/.test(vorher.text), vorher.text.slice(0, 160));
      pr(`${n}: PIN-Feld nur, wenn eine Kassen-PIN eingerichtet ist`, vorher.pinSichtbar === pin);
      pr(`${n}: bei Vorwarnung „1 Stunde später“ angeboten`, vorher.spaeter);
      if (pin) {
        await p.fill('#kcFaPin', '1111'); await p.click('#kcFaStart'); await p.waitForTimeout(400);
        const m = await p.textContent('#kcFaMeldung');
        pr(`${n}: falsche PIN – nichts passiert`, /PIN stimmt nicht/.test(m) && !pc.aufrufe.some((x) => x.startsWith('starten')), m);
        await p.fill('#kcFaPin', '2468');
      }
      await p.click('#kcFaStart'); await p.waitForTimeout(800);
      const nach = await p.evaluate(() => ({ text: document.getElementById('kcFaInhalt').textContent, abbr: !!document.getElementById('kcFaAbbrechen') }));
      pr(`${n}: Starten – Kasse sagt, wann der Hauptschalter aus darf`, pc.aufrufe.includes('starten:kasse:KASSE-01') && /fährt um \d\d:\d\d Uhr herunter/.test(nach.text) && /Hauptschalter/.test(nach.text) && /schwarz/.test(nach.text), pc.aufrufe.join(',') + ' | ' + nach.text.slice(0, 120));
      pr(`${n}: ehrlicher Hinweis „noch nicht alles übertragen – geht nicht verloren“`, /geht nicht verloren/.test(nach.text));
      pr(`${n}: „Abbrechen“ angeboten`, nach.abbr);
      await p.click('#kcFaAbbrechen'); await p.waitForTimeout(800);
      pr(`${n}: Abbrechen erreicht den PC`, pc.aufrufe.includes('abbrechen:kasse:KASSE-01') && pc.plan === null && await p.evaluate(() => !!document.getElementById('kcFaStart')));
      if (!pin) {
        // PC geht aus -> Kasse sagt „PC ist aus“
        await p.click('#kcFaStart'); await p.waitForTimeout(600);
        await ctx.unroute((u) => u.pathname === '/kc-sync-feierabend');
        await ctx.route((u) => u.pathname === '/kc-sync-feierabend', (route) => route.abort());
        let aus = '';
        for (let i = 0; i < 40 && !/ist aus/.test(aus); i++) { await p.waitForTimeout(500); aus = await p.textContent('#kcFaInhalt'); }
        pr(`${n}: PC nicht mehr erreichbar nach dem Herunterfahren: „PC ist aus – jetzt Hauptschalter“`, /ist aus/.test(aus) && /Hauptschalter/.test(aus), aus.slice(0, 120));
      }
      pr(`${n}: keine JS-Fehler`, !ohneLaerm(js).length, js.join('|').slice(0, 200));
      await ctx.close();
    }

    // ---------- PC-Manager ----------
    {
      const pc = testPc();
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const m = await ctx.newPage(); const js = []; m.on('pageerror', (e) => js.push(e.message));
      m.on('dialog', (d) => d.accept());
      await ctx.route((u) => /^\/kc-kassen-start\/feierabend-/.test(u.pathname), async (route) => {
        const aktion = new URL(route.request().url()).pathname.split('/').pop().replace('feierabend-', '');
        const q = route.request();
        if (q.method() === 'POST' && q.headers()['x-kc-aktion'] !== '1') return route.fulfill({ status: 403, body: '{}' });
        const d = JSON.parse(q.postData() || '{}');
        const daten = aktion === 'status' ? pc.status() : pc.aktion(aktion, 'pc-manager', d);
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(daten) });
      });
      await m.goto(`http://127.0.0.1:${PORT}/Kasse/pc-manager/index.html`); await m.waitForTimeout(3500);
      await m.evaluate(() => { managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
      const kopf = await m.evaluate(() => { const b = document.getElementById('kcFeierabendKopf'); return b ? { sichtbar: !b.hidden, text: b.textContent, inKopf: !!b.closest('.header-meta') } : null; });
      pr('PC-Manager: 🌙-Knopf in der Kopfzeile', kopf && kopf.sichtbar && kopf.inKopf, JSON.stringify(kopf));
      const karte = await m.evaluate(() => { const k = document.getElementById('kcFeierabendKarte'); return k ? { im: !!k.closest('[data-view-panel="verbindung"]'), text: k.textContent } : null; });
      pr('PC-Manager: Karte „Feierabend“ unter „Verbindung prüfen“ mit Prüfung und Sicherheitsnetz-Einstellung', karte && karte.im && /2 Ereignis/.test(karte.text) && /23:30/.test(karte.text) && /Sicherheitsnetz/.test(karte.text), karte && karte.text.slice(0, 160));
      await m.evaluate(() => { document.getElementById('kcFaKUhr').value = '22:15'; document.getElementById('kcFaKSpeichern').click(); });
      await m.waitForTimeout(600);
      pr('PC-Manager: Sicherheitsnetz-Uhrzeit speichern', pc.einst.uhrzeit === '22:15' && pc.einst.sicherheitsnetz === true, JSON.stringify(pc.einst));
      await m.click('#kcFeierabendKopf'); await m.waitForTimeout(800);
      const laeuft = await m.evaluate(() => ({ kopf: document.getElementById('kcFeierabendKopf').textContent, karte: document.getElementById('kcFaKInhalt').textContent, prot: document.getElementById('kcFaKProt').textContent }));
      pr('PC-Manager: Kopfknopf startet Feierabend (mit Rückfrage), Karte zeigt Uhrzeit', pc.aufrufe.includes('starten:pc-manager') && /läuft/.test(laeuft.kopf) && /fährt um \d\d:\d\d Uhr herunter/.test(laeuft.karte), laeuft.karte.slice(0, 120));
      pr('PC-Manager: Protokoll zeigt den Eintrag', /Feierabend gedrückt \(PC-Manager\)/.test(laeuft.prot), laeuft.prot.slice(0, 160));
      await m.click('#kcFeierabendKopf'); await m.waitForTimeout(800);
      pr('PC-Manager: nochmal klicken = Abbrechen', pc.aufrufe.includes('abbrechen:pc-manager') && pc.plan === null && await m.evaluate(() => document.getElementById('kcFeierabendKopf').textContent === '🌙'));
      pr('PC-Manager: keine JS-Fehler', !ohneLaerm(js).length, js.join('|').slice(0, 200));
      await ctx.close();
    }
    {
      // Zu Hause (kein Manager-Dienst / Fernmodus): nichts anzeigen
      const ctx = await b.newContext(); const m = await ctx.newPage();
      await ctx.route((u) => /^\/kc-kassen-start\//.test(u.pathname), (route) => route.fulfill({ status: 404, body: '' }));
      await m.goto(`http://127.0.0.1:${PORT}/Kasse/pc-manager/index.html`); await m.waitForTimeout(3000);
      const r = await m.evaluate(() => ({ kopf: document.getElementById('kcFeierabendKopf')?.hidden !== false, karte: document.getElementById('kcFeierabendKarte')?.hidden !== false }));
      pr('PC-Manager ohne Stand-Dienst (zu Hause): kein Feierabend-Knopf', r.kopf && r.karte, JSON.stringify(r));
      await ctx.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nFeierabend im Browser: alles bestanden'); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
