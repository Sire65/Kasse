'use strict';
// 06.12.2026 Befund Markttag: Ausbuchen um 20:35, gewuenscht 20:30 - Zurueckdrehen am Rad ging nicht, nur 20:35
// liess sich buchen (= 5 Minuten zu viel). Ursache: die Kasse rundete die Abweichung auf ganze Minuten
// (20:35:20 -> 20:30 = "5 Min., kein Grund noetig"), der Kern rechnet exakt (5,33 Min.) und verlangt dann
// einen Korrekturgrund - die Buchung wurde abgelehnt. Geprueft wird hier genau dieser Fall.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/clock.css"><header class="header-status"><button id="menuBtn">Menü</button></header><script>window.KCMeldeweg={melde:async()=>({ok:false})};</script><script src="/core.js"></script><script src="/pos.js"></script>';
(async () => {
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : req.url.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(req.url === '/clock.css' ? fs.readFileSync('pos/time-clock-pos.css') : req.url === '/core.js' ? fs.readFileSync('cores/time-clock-core/time-clock-core.js') : req.url === '/pos.js' ? fs.readFileSync('pos/time-clock-pos.js') : fixture);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let browser;
  try {
    browser = await chromium.launch({headless: true, ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const url = 'http://127.0.0.1:' + server.address().port;
    const fall = async (jetzt, kommen, stunde, minute, erwartet) => {
      await page.clock.setFixedTime(new Date(jetzt));
      await page.goto(url);
      await page.evaluate((k) => {
        localStorage.clear();
        localStorage.setItem('kc_time_clock_config_v1', JSON.stringify({enabled: true, eventId: 'WM-2026', allowBirthCode: true, allowManualTime: true}));
        localStorage.setItem('kc_time_clock_people_v1', JSON.stringify([{id: 'P', credential: 'KC-0003', displayName: 'Test', birthCode: '010180', active: true, type: 'member'}]));
        localStorage.setItem('kc_time_clock_events_v1', JSON.stringify(k ? [{id: 'K', personId: 'P', kind: 'in', effectiveAt: k, recordedAt: k}] : []));
      }, kommen && new Date(kommen).toISOString());
      await page.reload();
      await page.click('#timeClockBtn'); await page.fill('#tcPosCredential', '010180'); await page.click('#tcPosIdentify');
      await page.waitForTimeout(300);
      if (stunde !== null) await page.click(`#tcPosStunde .tc-wert[data-wert="${stunde}"]`);
      await page.waitForTimeout(300);
      await page.click(`#tcPosMinute .tc-wert[data-wert="${minute}"]`);
      await page.waitForTimeout(400);
      await page.click('#tcPosCommit');
      const liste = await page.evaluate(() => KCTimeClockPOS.ereignisse());
      const meldung = await page.textContent('#tcPosMessage');
      assert.equal(liste.length, kommen ? 2 : 1, `${jetzt}: Buchung muss angenommen werden (Meldung: ${meldung})`);
      const b = new Date(liste[liste.length - 1].effectiveAt);
      assert.equal(`${String(b.getHours()).padStart(2, '0')}:${String(b.getMinutes()).padStart(2, '0')}`, erwartet);
      return liste[liste.length - 1];
    };
    // Genau der Befund: 20:35:20 gescannt, auf 20:30 zurueckgedreht
    let e = await fall('2026-12-06T20:35:20', '2026-12-06T12:00:00', null, 30, '20:30');
    assert.equal(e.correctionReason, 'Von Hand auf 20:30 gestellt (erfasst 20:35).', 'Korrekturgrund wird automatisch und ehrlich gesetzt');
    // 09.12.2026 Befund Maus (KC-TC-VERMERK-VON-HAND): 19:52 gescannt, von Hand auf 20:00 gestellt – nicht „automatisch gerundet“
    e = await fall('2026-12-08T19:52:33', '2026-12-08T15:00:00', 20, 0, '20:00');
    assert.equal(e.correctionReason, 'Von Hand auf 20:00 gestellt (erfasst 19:52).');
    assert.ok(!/gerundet/.test(e.correctionReason), 'kein Vermerk „gerundet“ mehr');
    assert.equal(new Date(e.recordedAt).getMinutes(), 52, 'echte Scan-Zeit bleibt erhalten');
    // Weiter zurueck, ueber die Stunde: 20:05:40 -> 19:55
    e = await fall('2026-12-06T20:05:40', '2026-12-06T12:00:00', 19, 55, '19:55');
    // Kommen ebenfalls rueckwaerts: 10:07:30 -> 10:00
    e = await fall('2026-12-06T10:07:30', null, null, 0, '10:00');
    // Innerhalb von 5 Minuten bleibt es ohne Grund
    e = await fall('2026-12-06T20:32:00', '2026-12-06T12:00:00', null, 30, '20:30');
    assert.equal(e.correctionReason, '');
    assert.deepEqual(errors, []);
    console.log('PASS Zurueckdrehen: 20:35:20 -> 20:30, Vermerk von Hand (19:52 -> 20:00), ueber die Stunde, Kommen, kleine Abweichung ohne Grund.');
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
