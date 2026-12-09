import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const flow = fs.readFileSync('pc-manager/kc-datenfluss-melder.js','utf8');
const monitor = fs.readFileSync('pc-manager/kc-live-monitor.js','utf8');
const managerHtml = fs.readFileSync('pc-manager/index.html','utf8');
const posLive = fs.readFileSync('pos/kc-sync-live-event.js','utf8');

test('PC Manager lädt den echten Datenfluss-Melder',()=>{
  assert.match(managerHtml,/kc-datenfluss-melder\.js/);
  assert.match(flow,/const PROGRAMM = 'pc-manager'/);
  assert.match(flow,/const MONEY_BUTLER = 'money-butler'/);
});

test('Money Butler wird nur im echten cashprep-Bereich als Quelle markiert',()=>{
  assert.match(flow,/data-view-panel=\\?"cashprep\\?"/);
  assert.match(flow,/classList\.contains\('active'\)/);
  assert.match(flow,/return MONEY_BUTLER/);
  assert.match(flow,/return PROGRAMM/);
});

test('Telemetrie erzeugt keinen eigenen Scheinverkehr',()=>{
  assert.match(flow,/const originalFetch = global\.fetch\.bind\(global\)/);
  assert.match(flow,/originalFetch\(`\$\{SUPABASE_URL\}\/realtime\/v1\/api\/broadcast`/);
  assert.match(flow,/originalFetch\(`\$\{SUPABASE_URL\}\/functions\/v1\/kicc-program-heartbeat`/);
});

test('Kassen-Liveereignisse werden real Kasse -> PC Manager gezählt',()=>{
  assert.match(monitor,/KCDatenfluss\?\.kasse\(registerId, evt\)/);
  assert.match(flow,/zaehle\(von, PROGRAMM, bytes, false\)/);
  assert.match(posLive,/setInterval\(sendeLebenszeichen, 30000\)/);
  assert.match(posLive,/sendLiveEvent\('heartbeat'/);
});

test('Unklare Kassen-ID wird nicht künstlich als Kasse 01 ausgegeben',()=>{
  assert.match(flow,/const von = n \? `kasse-\$\{n\[1\]\.padStart\(2, '0'\)\}` : null/);
  assert.match(flow,/if \(!von\) return/);
});

// 09.12.2026: Kassen-Heartbeats kamen nie bei KC System Check an.
// (1) Das Lebenszeichen der Kasse hat keine instanceId, nur registerId.
// (2) Die Edge Function liest sentAt/measuredAt, nicht timestamp.
const helperSrc = monitor.slice(monitor.indexOf('function kasseHeartbeatInstanceId'), monitor.indexOf('\n  }\n', monitor.indexOf('function kasseHeartbeatInstanceId')) + 4);
const kasseHeartbeatInstanceId = new Function(`${helperSrc}; return kasseHeartbeatInstanceId;`)();
const bruecke = monitor.slice(monitor.indexOf("const bridgeId = kasseHeartbeatInstanceId"), monitor.indexOf("bewusst ignoriert - reine Anzeige-Weiterleitung"));

test('Brücke: Kassen-Lebenszeichen ohne instanceId wird über die Kassen-Kennung weitergeleitet', () => {
  assert.doesNotMatch(posLive.slice(posLive.indexOf('function sendeLebenszeichen'), posLive.indexOf('function sendeLebenszeichen') + 900), /instanceId/);
  assert.equal(kasseHeartbeatInstanceId({ registerId: 'KASSE-02' }), 'kasse-02');
  assert.equal(kasseHeartbeatInstanceId({ registerId: 'Kasse 1' }), 'kasse-1');
  assert.equal(kasseHeartbeatInstanceId({ instanceId: 'tab-a', registerId: 'KASSE-01' }), 'tab-a');
  assert.equal(kasseHeartbeatInstanceId({}), null);
  assert.match(bruecke, /evt\.type === 'heartbeat' && bridgeId &&/);
  assert.doesNotMatch(bruecke, /evt\.payload\?\.instanceId &&/);
});

test('Brücke: sendet den Zeitstempel so, wie die Edge Function ihn liest', () => {
  assert.match(bruecke, /programId: 'kc-bilderkasse'/);
  assert.match(bruecke, /instanceId: bridgeId/);
  assert.match(bruecke, /\bsentAt,/);
  assert.match(bruecke, /measuredAt: sentAt/);
  assert.match(bruecke, /status: 'ONLINE'/);
  assert.match(bruecke, /nonce:/);
  assert.doesNotMatch(bruecke, /\btimestamp:/);
});

test('Brücke: Zero-Cost-Drossel höchstens alle 45 s je Kasse', () => {
  assert.match(monitor, /const BRIDGE_MIN_INTERVAL_MS = 45000;/);
  assert.match(bruecke, /jetzt - \(bridgeLastSent\.get\(bridgeId\) \|\| 0\) >= BRIDGE_MIN_INTERVAL_MS/);
});

// 09.12.2026: Automatisierte Testlaeufe (Playwright/CI) meldeten sich als immer neuer,
// DEGRADED PC-Manager bei der produktiven Datenbank (ueber 700 Eintraege).
test('Automatisierter Browser sendet weder Lebenszeichen noch Datenfluss nach außen', async () => {
  const vm = await import('node:vm');
  for (const webdriver of [true, false]) {
    const aufrufe = [];
    const fake = (url) => { aufrufe.push(String(url)); return Promise.resolve({ ok: true, status: 200 }); };
    const timer = [];
    const win = { fetch: fake, location: { href: 'http://localhost/', host: 'localhost' }, addEventListener() {}, KC_VERSION: 'test' };
    win.window = win;
    const ctx = { window: win, fetch: fake, localStorage: { getItem: () => null, setItem() {} }, crypto: { randomUUID: () => '00000000-0000' },
      navigator: { onLine: true, webdriver }, document: { querySelector: () => null, documentElement: { dataset: {} } },
      URL, JSON, Object, String, Math, Date, Promise, Error, AbortController, AbortSignal,
      setInterval: () => 0, setTimeout: (f, ms) => { if (ms === 4000) timer.push(f); return 0; }, clearTimeout() {}, console };
    vm.runInNewContext(flow, ctx);
    await timer[0]();
    const hb = aufrufe.filter((u) => u.includes('kicc-program-heartbeat')).length;
    assert.equal(hb, webdriver ? 0 : 1, `webdriver=${webdriver}`);
    if (webdriver) assert.match(win.KCDatenfluss.zustand().heartbeat.fehler, /Testlauf/);
  }
});

test('Kassen-Brücke sendet aus automatisiertem Browser nichts', () => {
  assert.match(bruecke, /!global\.navigator\?\.webdriver/);
});
