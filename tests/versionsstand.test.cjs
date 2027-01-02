/* KC-VERSIONSSTAND: Kasse und PC-Manager zeigen denselben Programmstand; er steht an EINER Stelle (Build-Kennung der
   Kasse) und das zentrale Release-Manifest folgt ihr (tools/stand-setzen.cjs). Der PC-Manager nennt Kassen mit anderem
   Stand. Meldet eine Kasse keinen Stand, ist er unbekannt – nie „gleich“. */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
let ok = 0, rot = 0;
const p = (name, gut, info = '') => { if (gut) ok++; else rot++; console.log(`${gut ? '  OK   ' : 'FEHLER '} ${name}${gut ? '' : ' – ' + info}`); };
const typen = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });

(async () => {
  // 1. Eine Quelle
  const { kasseBuild } = require('../tools/stand-setzen.cjs');
  const kb = kasseBuild();
  const j = JSON.parse(lies('latest-release-manifest.json')), js = lies('latest-release-manifest.js');
  p('Kasse hat eine lesbare Build-Kennung', /^\d[\d.]*-r\d+-[a-z0-9-]+$/.test(kb.kasseBuild) && kb.nummer >= 115, JSON.stringify(kb));
  p('Manifest führt denselben Stand wie die Kasse (sonst: node tools/stand-setzen.cjs)', j.stand && j.stand.kasseBuild === kb.kasseBuild && j.stand.nummer === kb.nummer, JSON.stringify(j.stand));
  p('Manifest: Datum des Stands ist ein Datum', /^\d{4}-\d{2}-\d{2}$/.test(j.stand?.datum || ''));
  p('Manifest .js und .json nennen denselben Stand und dieselbe Update-Nummer', js.includes(`nummer: ${j.stand.nummer}, kasseBuild: '${j.stand.kasseBuild}', datum: '${j.stand.datum}'`) && js.includes(`buildId: ${j.update.buildId},`));
  p('Schulungskopie des Manifests ist gleich', lies('schulung/latest-release-manifest.json') === lies('latest-release-manifest.json') && lies('schulung/latest-release-manifest.js') === js);
  p('Update-Nummer ist mindestens so neu wie der Tag des Stands', Number(j.update.buildId) >= Number(j.stand.datum.replace(/-/g, '')) * 100 + 1, String(j.update.buildId));
  for (const d of ['pos', 'schulung/pos']) {
    p(`${d}: Seite und Zwischenspeicher laden denselben Stand`, lies(d + '/index.html').includes(`app.js?build=${kb.kasseBuild}`) && lies(d + '/service-worker.js').includes(`app.js?build=${kb.kasseBuild}`));
    p(`${d}: Lebenszeichen meldet den Stand (0.9.1)`, lies(d + '/kc-sync-live-event.js').includes('version: programmStand()') && lies(d + '/index.html').includes('kc-sync-live-event.js?build=0.9.7') && lies(d + '/service-worker.js').includes('"./kc-sync-live-event.js?build=0.9.7"'));
  }
  p('Rechner ist mit demselben Stand gebaut', lies('rechner/index.html').includes(kb.kasseBuild));
  // Werkzeug: zweiter Lauf ändert nichts (gleicher Stand -> gleiche Update-Nummer)
  const vorher = lies('latest-release-manifest.json') + lies('latest-release-manifest.js');
  require('../tools/stand-setzen.cjs').setzen('2099-01-01');
  p('Werkzeug: erneuter Lauf bei gleichem Stand ändert nichts', lies('latest-release-manifest.json') + lies('latest-release-manifest.js') === vorher);

  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const kurz = `Stand r${kb.nummer}`;

  // 2. Kasse
  const k = await c.newPage(); const kf = []; k.on('pageerror', (e) => kf.push(e.message));
  await k.goto(basis + '/pos/index.html'); await k.waitForTimeout(3000);
  const kv = await k.evaluate(() => ({ text: document.getElementById('version').textContent, titel: document.getElementById('version').title, build: window.__kcBuild }));
  p('Kasse zeigt „V… · Stand rNNN“', kv.text.startsWith('V0.31.3.6 · ' + kurz), kv.text);
  p('Kasse: volle Kennung steht im Hinweistext', kv.titel.includes(kb.kasseBuild) && kv.build === kb.kasseBuild, kv.titel);
  p('Kasse: keine Seitenfehler', kf.length === 0, kf.join(' | '));
  await k.close();

  // 2b. KC-STAND-SICHTBAR (r209): ohne PIN sichtbar – Startbild, Ziffernblock und Sperrseite der Schulung
  for (const [name, pfad, breite, hoehe] of [['Kasse', 'pos/index.html', 1180, 820], ['Kasse hochkant', 'pos/index.html', 768, 1024], ['Kasse am Handy', 'pos/index.html', 390, 700], ['Schulung', 'schulung/pos/index.html?schulung=1', 1180, 820]]) {
    const kx = await b.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block' }), s = await kx.newPage();
    await s.goto(`${basis}/${pfad}`);
    const sicht = (id) => s.evaluate((i) => { const e = document.getElementById(i); if (!e) return 'fehlt'; const r = e.getBoundingClientRect(), o = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e === o && r.bottom <= innerHeight ? e.textContent : 'verdeckt'; }, id);
    await s.waitForFunction(() => document.getElementById('startStand')?.textContent, null, { timeout: 20000 }).catch(() => {});
    const start = await sicht('startStand'); p(`${name}: Startbild zeigt „${kurz}“`, start === kurz, start);
    await s.getByText('KASSE STARTEN').click(); await s.waitForSelector('#kcPinStand', { timeout: 20000 }).catch(() => {});
    const block = await sicht('kcPinStand'); p(`${name}: Ziffernblock zeigt „${kurz}“`, block === kurz, block);
    await kx.close();
  }
  // Über http (Stand-Netz, hier im Test) leitet die Sperrseite gleich weiter; sichtbar geprüft wird sie in schulung-sperre.test.cjs.
  p(`Sperrseite der Schulung nennt „${kurz}“`, lies('schulung/pos/schulung-gesperrt.html').includes(`<p class="klein" id="stand">${kurz}</p>`));

  // 3. PC-Manager
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const s = await c.newPage(); const f = []; s.on('pageerror', (e) => f.push(e.message));
    await s.goto(`${basis}/${d}/index.html`); await s.waitForTimeout(6000);
    const [jj, mm, tt] = j.stand.datum.split('-');
    const kopf = () => s.evaluate(() => { window.KCManagerReleaseGate.refresh(); const l = document.getElementById('managerVersionLine'); return { text: l.textContent, titel: l.title, abw: l.dataset.kassenAbweichend, tab: document.title }; });
    let h = await kopf();
    p(`${d}: Kopf zeigt denselben Stand wie die Kasse mit Datum`, h.text.includes(`V0.31.3.6 · ${kurz} · ${tt}.${mm}.${jj}`) && !/Repair 63/.test(h.text), h.text);
    p(`${d}: Hinweistext nennt die volle Kennung, Fenstertitel den Stand`, h.titel.includes(kb.kasseBuild) && h.tab.includes(kurz), h.tab);
    p(`${d}: ohne Kassen keine Abweichung`, h.abw === '' && !h.text.includes('anderer Stand'), h.text);
    const setze = (eintraege) => s.evaluate((e) => { const per = window.KCLiveMonitor.zustand().perRegister; per.clear(); for (const [id, v] of e) per.set(id, { ...v, lebenszeichenUm: Date.now() - (v.altMs || 0), lastSeenAt: Date.now() }); }, eintraege);
    await setze([['KASSE-01', { version: kb.kasseBuild }], ['KASSE-02', { version: '0.31.3.6-r114-kassenprotokoll' }], ['KASSE-03', {}]]);
    h = await kopf();
    p(`${d}: Kasse mit anderem Stand wird im Kopf genannt, gleiche und unbekannte nicht`, h.abw === 'KASSE-02' && h.text.includes('Kasse 2: anderer Stand') && !h.text.includes('Kasse 1') && !h.text.includes('Kasse 3'), h.text);
    p(`${d}: Hinweistext sagt, was zu tun ist`, h.titel.includes('Kasse 2 läuft mit Stand r114'), h.titel.slice(0, 200));
    await setze([['KASSE-02', { version: '0.31.3.6-r114-kassenprotokoll', altMs: 5 * 60000 }], ['KASSE-04', { version: '0.31.3.6-r114-kassenprotokoll', training: true }]]);
    h = await kopf();
    p(`${d}: veraltete Meldung und Trainingskasse lösen keinen Hinweis aus`, h.abw === '', h.text);
    const zeilen = await s.evaluate((voll) => {
      const per = window.KCLiveMonitor.zustand().perRegister; per.clear();
      per.set('KASSE-01', { version: voll, lebenszeichenUm: Date.now() }); per.set('KASSE-02', { version: '0.31.3.6-r114-kassenprotokoll', lebenszeichenUm: Date.now() }); per.set('KASSE-03', { lebenszeichenUm: Date.now() });
      const z = window.KCLiveMonitor.zustand();
      return ['KASSE-01', 'KASSE-02', 'KASSE-03'].map((id) => { const info = window.KCGeraeteInfo.kasseInfo({ z, zustand: { farbe: 'gruen', wort: 'verbunden' }, seit: null, registerId: id, name: id, statistik: null, letzteBuchungMs: null }); return info.gruppen.flatMap((g) => g.zeilen).find((x) => x.name === 'Version'); });
    }, kb.kasseBuild).catch((e) => ({ fehler: e.message }));
    p(`${d}: Infofenster – gleicher Stand grün „wie der PC-Manager“`, Array.isArray(zeilen) && zeilen[0]?.wert === kurz && zeilen[0].ton === 'ok' && /wie der PC-Manager/.test(zeilen[0].zusatz), JSON.stringify(zeilen));
    p(`${d}: Infofenster – anderer Stand gelb mit Handlung`, Array.isArray(zeilen) && zeilen[1]?.wert === 'Stand r114' && zeilen[1].ton === 'warn' && /Kasse neu laden/.test(zeilen[1].zusatz), JSON.stringify(zeilen && zeilen[1]));
    p(`${d}: Infofenster – Kasse meldet nichts: unbekannt, nicht „gleich“`, Array.isArray(zeilen) && zeilen[2]?.wert === null && zeilen[2].ton === null, JSON.stringify(zeilen && zeilen[2]));
    const upd = await s.evaluate(() => typeof window.KC_CENTRAL_RELEASE_MANIFEST?.update?.buildId);
    p(`${d}: Update-Prüfung hat eine Nummer zum Vergleichen`, upd === 'number');
    p(`${d}: keine Seitenfehler`, f.length === 0, f.join(' | '));
    await s.close();
  }
  await b.close(); srv.close();
  console.log(`\n${ok}/${ok + rot} Prüfungen bestanden`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
