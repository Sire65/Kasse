#!/usr/bin/env node
'use strict';
// Bildschirmfotos für das PC-Manager-Handbuch (docs/pc-manager-handbuch/bilder/*.jpg + programm.json).
// Aufruf (aus dem Repository):  node docs/pc-manager-handbuch/fotos.cjs
//
// SICHERHEIT – bei jedem Lauf, ohne Ausnahme:
//   * Der Browser startet mit --no-proxy-server und lenkt Supabase, Workers, GitHub Pages und die GitHub-API auf 0.0.0.0.
//   * Jede Anfrage läuft durch einen Filter: durch kommt nur localhost/127.0.0.1, data: und blob:. Alles andere wird
//     abgebrochen und am Ende aufgelistet. Es gibt keine Anmeldung mit echten Konten und keine Geheimnisse.
//   * Der Manager-Dienst (127.0.0.1:47392) läuft hier NICHT. Was nur mit ihm geht, zeigt das Foto so, wie der PC-Manager
//     es ohne Dienst zeigt (rot/„unbekannt“) – es wird nichts nachgestellt.
//   * Zahlen in Auswertungen kommen aus dem Knopf „Demodaten erzeugen“ des Programms (Pseudonyme, als Demo markiert).
// Kein Zusatzpaket: Playwright liegt global (NODE_PATH=/opt/node22/lib/node_modules).
const fs = require('fs'), path = require('path'), http = require('http'), net = require('net');
const { chromium } = require('playwright');

const WURZEL = path.join(__dirname, '..', '..');
const BILDER = path.join(__dirname, 'bilder');
const FENSTER = { width: 1440, height: 900 };
const QUALITAET = 82;   // JPEG

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
  '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };

// ---------- kleiner Webserver nur für das Repository, nur auf 127.0.0.1 ----------
function freierPort(ab) {
  return new Promise((ok) => {
    const s = net.createServer();
    s.once('error', () => ok(freierPort(ab + 1)));
    s.listen(ab, '127.0.0.1', () => s.close(() => ok(ab)));
  });
}
function webserver(port) {
  const srv = http.createServer((q, r) => {
    let datei = path.join(WURZEL, decodeURIComponent(q.url.split('?')[0]));
    if (!datei.startsWith(WURZEL)) { r.writeHead(403); return r.end(); }
    try {
      if (fs.statSync(datei).isDirectory()) datei = path.join(datei, 'index.html');
      r.writeHead(200, { 'content-type': MIME[path.extname(datei).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(datei).pipe(r);
    } catch (e) { r.writeHead(404); r.end(); }
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok(srv)));
}

// ---------- Marken: nummerierte rote Kreise mit Rahmen, nur im Foto ----------
async function marken(seite, liste) {
  await seite.evaluate((liste) => {
    document.getElementById('hbMarken')?.remove();
    const lage = document.createElement('div');
    lage.id = 'hbMarken';
    lage.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const finde = (m) => {
      if (m.sel) return [...document.querySelectorAll(m.sel)].find((e) => e.getClientRects().length && e.getBoundingClientRect().width > 0);
      // kleinstes sichtbares Element, das den Text enthält
      let best = null;
      for (const e of document.querySelectorAll('body *')) {
        if (!e.getClientRects().length || !(e.innerText || '').includes(m.text)) continue;
        const r = e.getBoundingClientRect();
        if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) continue;
        if (!best || r.width * r.height < best.r.width * best.r.height) best = { e, r };
      }
      return best && best.e;
    };
    const fehlt = [];
    liste.forEach((m) => {
      const e = finde(m);
      if (!e) { fehlt.push(m.nr + ':' + (m.sel || m.text)); return; }
      const r = e.getBoundingClientRect(), p = m.pad ?? 4;
      const box = document.createElement('div');
      box.style.cssText = `position:absolute;left:${r.left - p}px;top:${r.top - p}px;width:${r.width + 2 * p}px;height:${r.height + 2 * p}px;`
        + 'border:3px solid #d0021b;border-radius:8px;box-shadow:0 0 0 2px rgba(255,255,255,.85)';
      const k = document.createElement('div');
      const d = 34, rechts = m.ecke === 'r';
      let x = rechts ? r.right + p - d / 2 : r.left - p - d / 2, y = r.top - p - d / 2;
      x = Math.max(2, Math.min(innerWidth - d - 2, x)); y = Math.max(2, Math.min(innerHeight - d - 2, y));
      k.textContent = m.nr;
      k.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${d}px;height:${d}px;border-radius:50%;background:#d0021b;color:#fff;`
        + 'font:800 19px/34px Arial,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)';
      lage.append(box, k);
    });
    // Offene Fenster (<dialog>) liegen über allem – die Marken müssen dann in das Fenster.
    (document.querySelector('dialog[open]') || document.body).appendChild(lage);
    if (fehlt.length) console.warn('MARKE FEHLT ' + fehlt.join(', '));
  }, liste);
}
const ohneMarken = (seite) => seite.evaluate(() => document.getElementById('hbMarken')?.remove());

async function ansicht(seite, view) {
  await ohneMarken(seite);
  await seite.evaluate((v) => {
    const k = document.querySelector(`.sidebar [data-view="${v}"]`);
    const gruppe = k?.closest('.nav-group');
    const t = gruppe?.querySelector('.nav-group-toggle');
    if (t && t.getAttribute('aria-expanded') !== 'true') t.click();
    k?.click();
    window.scrollTo(0, 0); document.querySelector('.content')?.scrollTo?.(0, 0);
  }, view);
  await seite.waitForTimeout(1600);
}
async function zeige(seite, sel) {   // Element in die Fenstermitte holen
  await seite.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'start' }), sel);
  await seite.evaluate(() => window.scrollBy(0, -110));
  await seite.waitForTimeout(500);
}

(async () => {
  fs.mkdirSync(BILDER, { recursive: true });
  const port = await freierPort(8950);
  const srv = await webserver(port);
  // Datumsfelder deutsch (TT.MM.JJJJ): Chromium richtet sich nach der Sprache der Umgebung.
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'de_DE.UTF-8', LANGUAGE: 'de', LC_ALL: 'de_DE.UTF-8' },
    args: ['--no-proxy-server', '--lang=de-DE',
    '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP *.github.io 0.0.0.0, MAP api.github.com 0.0.0.0'] });
  const ctx = await browser.newContext({ viewport: FENSTER, locale: 'de-DE', timezoneId: 'Europe/Berlin', deviceScaleFactor: 1 });
  const abgewiesen = new Set();
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    if (/^(data:|blob:)/.test(u) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u)) return route.continue();
    abgewiesen.add(u.replace(/\?.*$/, '')); return route.abort();
  });
  const seite = await ctx.newPage();
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push(e.message));
  seite.on('console', (m) => { if (/MARKE FEHLT/.test(m.text())) fehler.push(m.text()); });
  let dialogAntwort = false;
  seite.on('dialog', (d) => (dialogAntwort ? d.accept() : d.dismiss()));

  const fotos = [];
  async function foto(name, liste, ausschnitt) {
    if (liste) await marken(seite, liste);
    const datei = path.join(BILDER, name + '.jpg');
    await seite.screenshot({ path: datei, type: 'jpeg', quality: QUALITAET, clip: ausschnitt });
    await ohneMarken(seite);
    fotos.push(name); console.log('Foto', name);
  }

  // Nach einem Neuladen fragt der PC-Manager die Master-PIN ab (Übungs-PIN dieses Wegwerf-Browsers).
  async function entsperren(mitFoto) {
    if (!(await seite.locator('#authDialog[open]').count())) return;
    if (mitFoto) await foto('01b-entsperren', [{ nr: 1, sel: '#authCode' }, { nr: 2, sel: '#authRememberRow' }, { nr: 3, sel: '#authConfirm' }],
      { x: 420, y: 130, width: 600, height: 640 });
    await seite.fill('#authCode', '135790'); await seite.click('#authConfirm'); await seite.waitForTimeout(1500);
  }

  await seite.goto(`http://127.0.0.1:${port}/pc-manager/index.html`);
  await seite.waitForTimeout(2500);

  // 01 – Erster Start: Master-PIN festlegen (Übungswerte, nur in diesem Wegwerf-Browser)
  await seite.fill('#authOwner', 'Standleitung');
  await foto('01-anmelden', [{ nr: 1, sel: '#authOwner' }, { nr: 2, sel: '#authCode' }, { nr: 3, sel: '#authConfirmCode' },
    { nr: 4, sel: '#authRememberRow' }, { nr: 5, sel: '#authConfirm' }], { x: 420, y: 150, width: 600, height: 560 });
  await seite.fill('#authCode', '135790'); await seite.fill('#authConfirmCode', '135790');
  await seite.click('#authConfirm');
  await seite.waitForTimeout(2500);

  // Versionsanzeige und Beschriftungen für Titel und Prüfschritt
  const programm = await seite.evaluate(() => ({
    versionszeile: document.getElementById('managerVersionLine')?.textContent.trim(),
    versionsHinweis: document.getElementById('managerVersionLine')?.title || '',
    menue: [...document.querySelectorAll('.sidebar .nav-group')].map((g) => ({
      gruppe: g.querySelector('.nav-group-toggle')?.textContent.replace('›', '').trim(),
      punkte: [...g.querySelectorAll('.nav')].map((n) => n.textContent.trim()) })),
  }));

  // 02 – Bildschirm im Überblick
  await seite.waitForSelector('#kcdiagOeffnen', { timeout: 15000 }); // Knopf kommt erst, wenn der Kopf fertig ist
  await foto('02-ueberblick', [{ nr: 9, sel: '#kcdiagOeffnen' }, { nr: 1, sel: '#managerVersionLine' }, { nr: 2, sel: '#kcLiveLedGroups' }, { nr: 3, sel: '#kcSupabaseLedGroup', ecke: 'r' },
    { nr: 4, sel: '.sidebar .nav-home' }, { nr: 5, sel: '[data-nav-group="operation"] .nav-group-toggle' }, { nr: 6, sel: '.kc-vab-leiste' },
    { nr: 7, sel: '#kcGeraeteLeisteKlein' }, { nr: 8, sel: '.kc-dashboard-tabs' }]);

  // 03 – Seitenleiste aufgeklappt (Kassenbetrieb)
  await ansicht(seite, 'verbindung');
  await seite.setViewportSize({ width: FENSTER.width, height: 1500 }); await seite.waitForTimeout(600);
  await foto('03-seitenleiste', [{ nr: 1, sel: '[data-nav-group="operation"] .nav-group-toggle' }, { nr: 2, sel: '.sidebar [data-view="verbindung"]' },
    { nr: 3, sel: '.sidebar [data-view="live-monitor"]' }, { nr: 4, sel: '.sidebar [data-view="admin-center"]' }], { x: 0, y: 84, width: 300, height: 1170 });
  await seite.setViewportSize(FENSTER); await seite.waitForTimeout(600);

  // 04 – Verbindung prüfen
  await foto('04-verbindung', [{ nr: 1, sel: '#vbPruefen' }, { nr: 2, sel: '#vbErgebnis' }, { nr: 3, sel: '#vbKassenZettel' }, { nr: 4, sel: '#kcStandBrueckeKarte' }]);

  // 05 – Kassen
  await ansicht(seite, 'registers');
  await foto('05-kassen', [{ nr: 1, sel: '#newRegister' }, { nr: 2, sel: '#saveRegisters' }, { nr: 3, sel: '#kassenZettelOeffnen' }, { nr: 4, sel: '#registerCards' }]);

  // 06 – Live-Monitor ohne Mini-PC-Dienst (so sieht „keine Verbindung / unbekannt“ aus)
  await ansicht(seite, 'live-monitor');
  await foto('06-live-monitor', [{ nr: 1, sel: '.kc-kst-reiter' }, { nr: 2, sel: '.kc-kst-live .kc-gl-mini' }, { nr: 3, sel: '.kc-kst-live .kc-gl-kasse' },
    { nr: 4, sel: '.kc-kst-live .kc-gl-legende' }, { nr: 5, text: 'Tagesabschluss: unbekannt' }]);

  // 07 – Happy Hour
  await ansicht(seite, 'happyhour');
  await foto('07-happy-hour', [{ nr: 1, text: 'Die Happy Hour ist ausgeschaltet.' }, { nr: 2, sel: '#hhAktiv' }, { nr: 3, text: 'Standardzeiten' }, { nr: 4, text: 'Einzelne Tage abweichend' }]);

  // 08/09 – Verwaltung (Beschriftung im Programm: Knopf + Überschrift)
  await ansicht(seite, 'admin-center');
  await foto('08-verwaltung-oben', [{ nr: 1, sel: '#kcAdminNachrichtKarte' }, { nr: 2, sel: '#kcAdminSammelWort' }, { nr: 3, sel: '.kc-admin-ausverkauft-checkbox' }]);
  await zeige(seite, '.kc-admin-reload-btn');
  await foto('09-verwaltung-unten', [{ nr: 1, sel: '.kc-admin-reload-btn' }, { nr: 2, sel: '.kc-admin-sperren-btn' }, { nr: 3, sel: '.kc-admin-verloren-btn' },
    { nr: 4, sel: '[data-admin-link="live-monitor"]' }]);

  // 10 – Gutscheine
  await ansicht(seite, 'gutscheine');
  await foto('10-gutscheine', [{ nr: 1, sel: '#gsmSuche' }, { nr: 2, sel: '#gsmFilter' }, { nr: 3, sel: '#gsmListe' }]);

  // 11 – Kassenabschluss
  await ansicht(seite, 'closing');
  await zeige(seite, '#mgrAbschlussKarte');
  await foto('11-kassenabschluss', [{ nr: 1, sel: '#mgrAbschlussKasse' }, { nr: 2, sel: '#mgrAbschlussAnfordern' }, { nr: 3, sel: '#mgrAbschlussFern' },
    { nr: 4, sel: '#mgrAbschlussStand' }]);

  // 12 – Kassenprotokoll
  await ansicht(seite, 'kassenprotokoll');
  await foto('12-kassenprotokoll', [{ nr: 1, sel: '[data-view-panel="kassenprotokoll"] .filters' }, { nr: 2, sel: '#kpHeute' }, { nr: 3, sel: '#kpSpeichern' }, { nr: 4, sel: '#kpStand' }]);

  // 13 – TV-Bildschirm
  await ansicht(seite, 'tvscreen');
  await foto('13-fernseher', [{ nr: 1, sel: '#tvDashEdit' }, { nr: 2, sel: '#tvDashTest', ecke: 'r' }, { nr: 3, sel: '#tvDashFernseher' }]);

  // 14 – Vorführdaten
  await ansicht(seite, 'vorfuehrung');
  await foto('14-vorfuehrdaten', [{ nr: 1, sel: '#vfLaden' }, { nr: 2, sel: '#vfEntfernen' }], { x: 270, y: 84, width: 1170, height: 480 });

  // 15 – Supabase-Lampe angeklickt (Anmeldefeld bleibt leer – keine Anmeldung)
  await ansicht(seite, 'dashboard');
  await seite.click('#kcSupabaseLedGroup');
  await seite.waitForTimeout(1200);
  // Projektkennung im Fenster unkenntlich machen (kein Geheimnis, gehört aber nicht ins Handbuch)
  await seite.evaluate(() => document.querySelectorAll('body *').forEach((e) => {
    if (e.children.length === 0 && /^[a-z]{20}$/.test((e.textContent || '').trim())) e.style.filter = 'blur(5px)'; }));
  await foto('15-supabase', [{ nr: 1, sel: '#kcSupabaseLedGroup', ecke: 'r' }, { nr: 2, sel: '#kcSupabaseEmail' }, { nr: 3, sel: '#kcSupabaseLoginBtn' }]);
  await seite.keyboard.press('Escape');
  await seite.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await seite.reload(); await seite.waitForTimeout(2500);
  await entsperren(true);

  // 21 – Fenster „Verbindungen prüfen“ aus der Kopfzeile (misst; ohne Dienst/Internet: rot bzw. „nicht messbar“)
  await seite.click('#kcdiagOeffnen'); await seite.waitForTimeout(4000);
  await foto('21-diagnose', [{ nr: 1, sel: '#kcdiagAlles' }, { nr: 2, sel: '#kcdiagBericht' }, { nr: 3, sel: '#kcdiagListe' }, { nr: 4, sel: '#kcdiagZu' }]);
  await seite.click('#kcdiagZu'); await seite.waitForTimeout(500);

  // 16 – Verkaufstafel ohne Mini-PC-Dienst
  await ansicht(seite, 'dashboard');
  await seite.evaluate(() => [...document.querySelectorAll('.kc-dashboard-tabs button')].find((b) => /Verkaufstafel/.test(b.textContent))?.click());
  await seite.waitForTimeout(1800);
  await foto('16-verkaufstafel', [{ nr: 1, text: '📋 Verkaufstafel' }, { nr: 2, sel: '#kcVerkaufstafel' }]);

  // ---- ab hier mit Demodaten (Knopf des Programms; erfunden, als Demo markiert, bleibt im Browser) ----
  await ansicht(seite, 'dashboard');
  await seite.evaluate(() => [...document.querySelectorAll('.kc-dashboard-tabs button')].find((b) => /Übersicht/.test(b.textContent))?.click());
  dialogAntwort = true;
  await seite.click('#demoDatenErzeugen');
  await seite.waitForTimeout(2500);
  dialogAntwort = false;
  await seite.reload(); await seite.waitForTimeout(2500);
  await entsperren(false);
  await ansicht(seite, 'dashboard');
  await foto('17-dashboard', [{ nr: 1, sel: '#kcDemoHinweis' }, { nr: 2, sel: '.kpis' }, { nr: 3, sel: '.kc-dashboard-tabs' }]);

  // 18 – Statistik im Live-Monitor
  await ansicht(seite, 'live-monitor');
  await seite.evaluate(() => [...document.querySelectorAll('.kc-kst-reiter button')].find((b) => /Statistik/.test(b.textContent))?.click());
  await seite.waitForTimeout(1800);
  await foto('18-statistik', [{ nr: 1, text: '📈 Statistik' }]);

  // 19 – Auswertungen
  await ansicht(seite, 'reports');
  await seite.click('#applyReport'); await seite.waitForTimeout(1200);
  await foto('19-auswertungen', [{ nr: 1, sel: '[data-view-panel="reports"] .filters' }, { nr: 2, sel: '#applyReport', ecke: 'r' },
    { nr: 3, sel: '#kcSonderbuchungen' }, { nr: 4, sel: '#kcVerzehraufstellungBtn', ecke: 'r' }]);

  // 20 – Artikel: an alle Kassen senden, Happy-Hour-Preis
  await ansicht(seite, 'articles');
  await seite.evaluate(() => document.querySelector('#articleBody tr')?.click());
  await seite.click('[data-atab="sale"]'); await seite.waitForTimeout(600);
  await foto('20-artikel', [{ nr: 1, sel: '#masterDataPushBtn' }, { nr: 2, sel: '[data-atab="sale"]' }, { nr: 3, sel: '#aHappyHour', pad: 8 },
    { nr: 4, sel: '#aHappyHourPrice' }]);

  // 22–25 – Kapitel 8: Artikel, Preishistorie, Etiketten, Sicherung
  await seite.click('[data-atab="basic"]'); await seite.waitForTimeout(600);
  await foto('22-artikel-grunddaten', [{ nr: 1, sel: '#articleToolbar [data-cmd="new"]' }, { nr: 2, sel: '#articleToolbar [data-cmd="save"]' }, { nr: 3, sel: '#aId' },
    { nr: 4, sel: '#aActive', pad: 8 }, { nr: 5, sel: '[data-atab="prices"]', ecke: 'r' }]);
  await seite.click('[data-atab="prices"]'); await seite.waitForTimeout(600);
  await foto('23-preishistorie', [{ nr: 1, sel: '#priceNew' }, { nr: 2, sel: '#priceValidDate' }, { nr: 3, sel: '#schedulePriceChange' }]);
  await ansicht(seite, 'labels');
  await seite.click('#refreshLabel'); await seite.waitForTimeout(800);
  await foto('24-etiketten', [{ nr: 1, sel: '#labelArticle' }, { nr: 2, sel: '[data-view-panel="labels"] .checkbox-list' }, { nr: 3, sel: '#labelPreview', ecke: 'r' }, { nr: 4, sel: '#printLabel' }]);
  await ansicht(seite, 'backup');
  await foto('25-sicherung', [{ nr: 1, sel: '#oneClickBackup' }, { nr: 2, sel: '#restoreFile' }, { nr: 3, sel: '#restoreBackup' }], { x: 270, y: 84, width: 1170, height: 480 });

  programm.fotos = fotos;
  programm.abgewiesen = [...abgewiesen].sort();
  programm.seitenfehler = fehler;
  programm.aufgenommen = new Date().toISOString();
  fs.writeFileSync(path.join(BILDER, 'programm.json'), JSON.stringify(programm, null, 2) + '\n');
  console.log('Versionszeile:', programm.versionszeile);
  console.log('Abgewiesene Adressen (nie erreicht):', programm.abgewiesen.length ? programm.abgewiesen.join(', ') : 'keine');
  if (fehler.length) console.log('Hinweise aus der Seite:', fehler.join(' | '));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
