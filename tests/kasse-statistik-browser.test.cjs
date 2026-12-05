// KASSE-STATISTIK Stufe 4 im Browser: Reiter „📈 Statistik“ im Live-Monitor des PC-Managers (und Schulungs-Managers).
// Der Mini-PC-Dienst (127.0.0.1:47392) wird durch einen Test-Dienst ersetzt (abgefangene Anfragen) - nie der echte.
// Aufruf: node tests/kasse-statistik-browser.test.cjs   (Bildschirmfoto: BILD=/pfad/bild.png, zu Hause: BILD_ZUHAUSE=/pfad/bild.png)
// Zu Hause (Fernmodus): Supabase wird durch eine Test-RPC im Browser ersetzt, Anfragen an *.supabase.co werden abgebrochen.
'use strict';
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0]).replace(/^\/Kasse/, '')); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const PORT = Number(process.env.P || 8975);
const ohneLaerm = (js) => js.filter((x) => !/access control|kc-sync|Load failed|Failed to fetch|127\.0\.0\.1:4739|ERR_|net::|WebSocket/.test(x));

// Test-Dienst: ein Markttag mit zwei Kassen, Fenster ab jetzt minus 3 Stunden.
function testDienst() {
  const d = { modus: 'ok', abrufe: [] };
  const jetzt = Date.now(), start = Math.floor((jetzt - 3 * 3600000) / 300000) * 300000;
  const tag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(jetzt));
  const fenster = [];
  for (let i = 0; start + i * 300000 < jetzt; i++) {
    const s0 = new Date(start + i * 300000).toISOString();
    const weg = i >= 10 && i < 13, dunkel = i >= 20 && i < 26;
    fenster.push({ kasse: 'KASSE-01', start: s0, tag, lebenszeichen: 20, antwortTypischMs: i === 15 ? 1300 : 120 + (i % 5) * 20, antwortMaxMs: i === 15 ? 3800 : 400 + (i % 3) * 100, antwortAnzahl: 18,
      sekVerbunden: weg ? 60 : dunkel ? 0 : 300, sekStandby: dunkel ? 300 : 0, sekWeg: weg ? 240 : 0, abbrueche: i === 10 ? 1 : 0, standbyWechsel: i === 20 ? 1 : 0, akkuMin: 90 - i, abgeschlossen: 1, geaendertUm: s0 });
    fenster.push({ kasse: 'KASSE-02', start: s0, tag, lebenszeichen: 20, antwortTypischMs: 180, antwortMaxMs: 650, antwortAnzahl: 19,
      sekVerbunden: 300, sekStandby: 0, sekWeg: 0, abbrueche: 0, standbyWechsel: 0, akkuMin: null, abgeschlossen: 1, geaendertUm: s0 });
  }
  const tage = [{ kasse: 'KASSE-01', tag: '2026-11-28', fenster: 120, lebenszeichen: 2400, antwortTypischMs: 150, antwortMaxMs: 2100, antwortAnzahl: 2300, sekVerbunden: 33000,
    sekStandby: 2000, sekWeg: 1000, abbrueche: 4, standbyWechsel: 9, akkuMin: 25, erstesFenster: '2026-11-28T10:00:00Z', letztesFenster: '2026-11-28T20:00:00Z', geaendertUm: '2026-11-28T20:00:00Z' }];
  d.antwort = (url) => {
    d.abrufe.push(url);
    const seit = new URL(url).searchParams.get('seit');
    const bis = fenster[fenster.length - 1].start;
    return seit ? { fenster: [], tage: [], bis: seit, vollstaendig: true } : { fenster, tage, bis, vollstaendig: true };
  };
  return d;
}

async function pruefen(b, ordner, bild) {
  const n = ordner === 'pc-manager' ? 'PC-Manager' : 'Schulungs-Manager';
  const dienst = testDienst();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: bild ? 2 : 1 }); const m = await ctx.newPage(); const js = []; m.on('pageerror', (e) => js.push(e.message));
  m.on('dialog', (d) => d.dismiss());
  await ctx.route((u) => u.hostname === '127.0.0.1' && u.port === '47392', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname !== '/kassen-statistik') return route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' });
    if (dienst.modus === 'weg') return route.abort('connectionrefused');
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ abgefragtUm: new Date().toISOString(), fensterMinuten: 5, ...dienst.antwort(u.href) }) });
  });
  await m.goto(`http://127.0.0.1:${PORT}/Kasse/${ordner}/index.html`); await m.waitForTimeout(3500);
  await m.evaluate(() => { window.managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.getElementById('kcKasseninfoOverlay')?.remove(); });
  await m.evaluate(() => document.querySelector('[data-view="live-monitor"]').click()); await m.waitForTimeout(400);
  const vorher = await m.evaluate(() => { const s = document.querySelector('[data-view-panel="live-monitor"]');
    return { reiter: [...s.querySelectorAll('[data-kstreiter]')].map((x) => x.textContent), liste: !!s.querySelector('.kc-kst-live #kcLiveList'), listeSichtbar: !!document.getElementById('kcLiveList')?.offsetParent,
      filter: !!document.getElementById('kcLiveFilterRegister'), statSichtbar: !document.getElementById('kcKassenStatistik').hidden }; });
  pr(`${n}: Live-Monitor hat Reiter „🧾 Live“ und „📈 Statistik“`, vorher.reiter.join('|') === '🧾 Live|📈 Statistik', vorher.reiter.join('|'));
  pr(`${n}: Live-Ansicht unverändert da und zuerst sichtbar (Ereignisliste, Filter)`, vorher.liste && vorher.listeSichtbar && vorher.filter && !vorher.statSichtbar, JSON.stringify(vorher));
  pr(`${n}: vor dem Öffnen des Reiters kein Abruf der Statistik`, dienst.abrufe.length === 0, String(dienst.abrufe.length));
  await m.click('[data-kstreiter="statistik"]'); await m.waitForTimeout(1200);
  const an = await m.evaluate(() => { const z = document.getElementById('kcKassenStatistik'); return { sortKnopf: z.querySelectorAll('.kc-tablecore-sort').length, text: z.innerText, svg: z.querySelectorAll('svg').length, live: !!document.getElementById('kcLiveList')?.offsetParent,
    rot: z.querySelectorAll('rect[fill="#dc3c3d"]').length, grau: z.querySelectorAll('rect[fill="#9a9a9a"]').length, punktRot: z.querySelectorAll('circle[fill="#dc3c3d"]').length, breite: z.querySelector('svg')?.getBoundingClientRect().width || 0 }; });
  pr(`${n}: Statistik zeigt Überblick, Tagesleiste, Antwortzeit, Akku, Markttage`, ['Überblick', 'Tagesleiste', 'Antwortzeit', 'Akku', 'Markttage im Vergleich', 'Kasse 1', 'Kasse 2', '28.11.2026'].every((x) => an.text.includes(x)), an.text.slice(0, 120));
  pr(`${n}: je Kasse drei Diagramme (6 SVG)`, an.svg === 6, `${an.svg} SVG, ${Math.round(an.breite)} px`);
  pr(`${n}: Zeitleiste zeigt weg (rot) und Standby (grau)`, an.rot >= 3 && an.grau >= 6, `${an.rot} rot, ${an.grau} grau`);
  pr(`${n}: Antwortzeit 3,8 s rot markiert`, an.punktRot >= 1);
  pr(`${n}: Kasse 2 ohne Akku -> „Akku unbekannt“ / „unbekannt“, nicht OK`, /Akku unbekannt – das Tablet meldet ihn nicht/.test(an.text) && /unbekannt/.test(an.text));
  pr(`${n}: Live-Liste beim Statistik-Reiter ausgeblendet`, !an.live);
  pr(`${n}: Tabellen-Hilfe des Managers greift nicht (keine abgeschnittenen Spalten)`, an.sortKnopf === 0, String(an.sortKnopf));
  pr(`${n}: Diagramme nicht auf volle Breite gestreckt (Kassen nebeneinander)`, an.breite > 300 && an.breite < 560, String(Math.round(an.breite)));
  pr(`${n}: Abruf beim Test-Dienst`, dienst.abrufe.length >= 1 && /\/kassen-statistik\?limit=5000$/.test(dienst.abrufe[0]), dienst.abrufe[0]);
  if (bild) { await m.evaluate(() => document.querySelector('.content')?.scrollTo(0, 0)); await m.evaluate(() => { const c = document.querySelector('.content'); if (c) { c.style.overflow = 'visible'; c.style.height = 'auto'; } }); await (await m.$('#kcKassenStatistik')).screenshot({ path: bild }); }
  // Vortag: keine Fenster
  await m.click('[data-kstag="-1"]'); await m.waitForTimeout(300);
  pr(`${n}: Vortag ohne Werte -> „keine Werte vom Mini-PC“`, await m.evaluate(() => /keine Werte vom Mini-PC/.test(document.getElementById('kcKassenStatistik').innerText)));
  await m.click('[data-kstag="1"]'); await m.waitForTimeout(300);
  pr(`${n}: „›“ am heutigen Tag gesperrt`, await m.evaluate(() => document.querySelector('[data-kstag="1"]').disabled));
  // Dienst fällt aus
  dienst.modus = 'weg';
  await m.click('[data-ksneu]'); await m.waitForTimeout(1200);
  const weg = await m.evaluate(() => { const z = document.getElementById('kcKassenStatistik'); return { text: z.innerText, svg: z.querySelectorAll('svg').length }; });
  pr(`${n}: Dienst weg -> „Mini-PC-Dienst nicht erreichbar“, alte Werte als „veraltet“`, /Mini-PC-Dienst nicht erreichbar/.test(weg.text) && /veraltet/.test(weg.text) && weg.svg === 6, weg.text.slice(0, 140));
  await m.click('[data-kstreiter="live"]'); await m.waitForTimeout(300);
  pr(`${n}: zurück zu „🧾 Live“`, await m.evaluate(() => !!document.getElementById('kcLiveList')?.offsetParent && document.getElementById('kcKassenStatistik').hidden));
  pr(`${n}: keine JS-Fehler`, !ohneLaerm(js).length, js.join('|').slice(0, 200));
  await ctx.close();

  // Von Anfang an kein Dienst: nie OK
  const ctx2 = await b.newContext(); const m2 = await ctx2.newPage();
  await ctx2.route((u) => u.hostname === '127.0.0.1' && u.port === '47392', (route) => route.abort('connectionrefused'));
  await m2.goto(`http://127.0.0.1:${PORT}/Kasse/${ordner}/index.html`); await m2.waitForTimeout(3000);
  await m2.evaluate(() => { window.managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelector('[data-view="live-monitor"]').click(); });
  await m2.click('[data-kstreiter="statistik"]'); await m2.waitForTimeout(1200);
  const nie = await m2.evaluate(() => { const z = document.getElementById('kcKassenStatistik'); return { text: z.innerText, ok: /✅/.test(z.innerHTML), svg: z.querySelectorAll('svg').length }; });
  pr(`${n}: ohne Dienst -> „Mini-PC-Dienst nicht erreichbar“, kein ✅, keine Diagramme`, /Mini-PC-Dienst nicht erreichbar/.test(nie.text) && !nie.ok && nie.svg === 0, nie.text.slice(0, 120));
  await ctx2.close();
}

// Nachtrag Stufe 4: PC-Manager ZU HAUSE (Fernmodus). Der Mini-PC-Dienst ist nicht da, Supabase wird im Browser durch eine
// Test-RPC ersetzt (Anfragen an *.supabase.co werden abgebrochen) - nie der echte Server.
async function pruefenZuhause(b, bild) {
  const n = 'PC-Manager zu Hause';
  const d = testDienst();
  // Supabase liefert Zeitstempel als +00:00 und den Tag als Datum - genau so testen
  const fenster = d.antwort('http://x/?').fenster.map((f) => ({ ...f, start: f.start.replace('.000Z', '+00:00') }));
  const tage = d.antwort('http://x/?').tage;
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: bild ? 2 : 1 }); const m = await ctx.newPage(); const js = []; m.on('pageerror', (e) => js.push(e.message));
  m.on('dialog', (x) => x.dismiss());
  const dienstAbrufe = [];
  await ctx.route((u) => u.hostname === '127.0.0.1' && u.port === '47392', (route) => { dienstAbrufe.push(route.request().url()); return route.abort('connectionrefused'); });
  await ctx.route((u) => /supabase\.(co|in)$/.test(u.hostname), (route) => route.abort('blockedbyclient'));
  await ctx.route((u) => u.pathname === '/kc-kassen-start/modus', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ modus: 'zuhause' }) }));
  await ctx.addInitScript(({ fenster, tage }) => {
    localStorage.setItem('kc_fernmodus_stand_v1', JSON.stringify({ standId: 'S1', name: 'Weihnachtsmarkt' }));
    window.__rpc = []; window.__statAlt = 180;
    const falsch = async (name, args) => {
      window.__rpc.push([name, args]);
      if (name === 'kc_stand_statistik') {
        const neu = !args.p_seit;
        return { abgefragtUm: new Date().toISOString(), fensterMinuten: 5, fenster: neu ? fenster : [], tage: neu ? tage : [], bis: neu ? fenster[fenster.length - 1].start : args.p_seit,
          vollstaendig: true, zuletztHochgeladen: 'x', sekundenAlt: window.__statAlt, zuletztGemeldet: 'y', sekundenSeitMeldung: 20 };
      }
      if (name === 'kc_stand_ereignisse') return { letzteId: 0, ereignisse: [], sekundenSeitMeldung: 20 };
      if (name === 'kc_stand_liste') return [{ standId: 'S1', name: 'Weihnachtsmarkt', sekundenSeitMeldung: 20 }];
      if (name === 'kc_stand_spiegel') return { vorhanden: false };
      throw new Error('Test: keine Antwort für ' + name);
    };
    let echt = null;
    const stub = new Proxy({}, { get: (_, k) => (k === 'istAngemeldet' ? () => true : k === 'rufeFunktionAuf' ? falsch : (echt && typeof echt[k] === 'function' ? echt[k].bind(echt) : echt && echt[k])) });
    Object.defineProperty(window, 'KCSupabase', { configurable: true, get: () => (echt ? stub : undefined), set: (v) => { echt = v; } });
  }, { fenster, tage });
  await m.goto(`http://127.0.0.1:${PORT}/Kasse/pc-manager/index.html`); await m.waitForTimeout(3500);
  await m.evaluate(() => { window.managerUnlocked = true; document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((x) => x.close()); document.getElementById('kcKasseninfoOverlay')?.remove(); });
  pr(`${n}: Fernmodus aktiv`, await m.evaluate(() => window.KCFernmodus && window.KCFernmodus.modus()) === 'fern');
  await m.evaluate(() => document.querySelector('[data-view="live-monitor"]').click()); await m.waitForTimeout(400);
  await m.click('[data-kstreiter="statistik"]'); await m.waitForTimeout(1500);
  const an = await m.evaluate(() => { const z = document.getElementById('kcKassenStatistik'); return { text: z.innerText, svg: z.querySelectorAll('svg').length, rpc: window.__rpc.filter(([x]) => x === 'kc_stand_statistik') }; });
  pr(`${n}: Statistik kommt über die Lese-RPC kc_stand_statistik für den gewählten Stand`, an.rpc.length >= 1 && an.rpc[0][1].p_stand === 'S1' && an.rpc[0][1].p_seit === null && an.rpc[0][1].p_limit === 5000, JSON.stringify(an.rpc[0]));
  pr(`${n}: kein Abruf beim (nicht vorhandenen) Mini-PC-Dienst`, !dienstAbrufe.some((u) => u.includes('/kassen-statistik')), dienstAbrufe.join(' '));
  pr(`${n}: dieselben Kurven wie am Stand (Überblick, Tagesleiste, Antwortzeit, Akku, Markttage, 6 SVG)`,
    ['Überblick', 'Tagesleiste', 'Antwortzeit', 'Akku', 'Markttage im Vergleich', 'Kasse 1', 'Kasse 2', '28.11.2026'].every((x) => an.text.includes(x)) && an.svg === 6, `${an.svg} SVG`);
  pr(`${n}: Kopfzeile nennt Stand, Supabase und das Alter, nicht veraltet`, /Zu Hause: 5-Minuten-Werte vom Stand „Weihnachtsmarkt“ über Supabase/.test(an.text) && /zuletzt hochgeladen vor 3 Min\./.test(an.text) && !/veraltet/.test(an.text), an.text.slice(0, 200));
  if (bild) { await m.evaluate(() => { const c = document.querySelector('.content'); if (c) { c.scrollTo(0, 0); c.style.overflow = 'visible'; c.style.height = 'auto'; } }); await (await m.$('#kcKassenStatistik')).screenshot({ path: bild }); }
  await m.evaluate(() => { window.__statAlt = 1800; });
  await m.click('[data-ksneu]'); await m.waitForTimeout(1200);
  const alt = await m.evaluate(() => { const z = document.getElementById('kcKassenStatistik'); return { text: z.innerText, svg: z.querySelectorAll('svg').length, seit: window.__rpc.filter(([x]) => x === 'kc_stand_statistik').pop()[1].p_seit }; });
  pr(`${n}: danach nur Neues (seit=<bis>)`, typeof alt.seit === 'string' && alt.seit.endsWith('+00:00'), String(alt.seit));
  pr(`${n}: Hochladen 30 Min. her -> „veraltet“, Werte bleiben sichtbar`, /zuletzt hochgeladen vor 30 Min\./.test(alt.text) && /veraltet/.test(alt.text) && alt.svg === 6, alt.text.slice(0, 200));
  pr(`${n}: keine JS-Fehler`, !ohneLaerm(js).length, js.join('|').slice(0, 200));
  await ctx.close();
}

(async () => {
  await new Promise((r) => s.listen(PORT, r)); const b = await pw.chromium.launch();
  try {
    await pruefen(b, 'pc-manager', process.env.BILD || '');
    await pruefen(b, 'schulung/pc-manager', '');
    await pruefenZuhause(b, process.env.BILD_ZUHAUSE || '');
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nKassen-Statistik im Browser: alles bestanden'); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
