'use strict';
// 09.12.2026 Fall #131 (neu gebaut):
//  KC-TC-RAD-GLEICH-BUCHUNG - gebucht wird, was das Rad zeigt (Scan 11:01 -> Rad 11:00 -> Buchung 11:00).
//  KC-TC-PLANZEIT          - Knopf "Auf Dienstbeginn/-ende setzen", NIE automatisch; nur bei eindeutigem Namen,
//                            Schicht heute, hoechstens 30 Min. Abstand, manuelle Zeit erlaubt.
// Kein Netz: nur ein lokaler Testserver; der Dienstplan ist ein Platzhalter im Fenster (KCDienstplanKasse).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/clock.css"><header class="header-status"><button id="menuBtn">Menü</button></header><script>window.KCMeldeweg={melde:async()=>({ok:false})};window.KCDienstplanKasse={schichten:()=>JSON.parse(localStorage.getItem("testplan")||"[]")};window.normalizeOperatorProfiles=()=>JSON.parse(localStorage.getItem("testprofile")||"[]");</script><script src="/core.js"></script><script src="/pos.js"></script>';
const hhmm = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
let ok = 0; const p = (name, wahr) => { assert.ok(wahr, name); ok++; console.log('  OK  ', name); };

(async () => {
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : req.url.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(req.url === '/clock.css' ? fs.readFileSync('pos/time-clock-pos.css') : req.url === '/core.js' ? fs.readFileSync('cores/time-clock-core/time-clock-core.js') : req.url === '/pos.js' ? fs.readFileSync(process.env.TC_DATEI || 'pos/time-clock-pos.js') : fixture);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let browser;
  try {
    browser = await chromium.launch({headless: true, args: ['--no-proxy-server'], ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    const url = 'http://127.0.0.1:' + server.address().port;
    await page.route('**/*', (route) => (route.request().url().startsWith(url) ? route.continue() : route.abort()));
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));

    const start = async ({jetzt, kommen = null, plan = [], profile = [{name: 'Test', memberNo: 'KC-0003'}], manuell = true}) => {
      await page.clock.setFixedTime(new Date(jetzt));
      await page.goto(url);
      await page.evaluate(({k, plan, profile, manuell}) => {
        localStorage.clear();
        localStorage.setItem('kc_time_clock_config_v1', JSON.stringify({enabled: true, eventId: 'WM-2026', allowBirthCode: true, allowManualTime: manuell}));
        localStorage.setItem('kc_time_clock_people_v1', JSON.stringify([{id: 'P', credential: 'KC-0003', displayName: 'Test', birthCode: '010180', active: true, type: 'member'}]));
        localStorage.setItem('kc_time_clock_events_v1', JSON.stringify(k ? [{id: 'K', personId: 'P', kind: 'in', effectiveAt: k, recordedAt: k}] : []));
        localStorage.setItem('testplan', JSON.stringify(plan));
        localStorage.setItem('testprofile', JSON.stringify(profile));
      }, {k: kommen && new Date(kommen).toISOString(), plan, profile, manuell});
      await page.reload();
      await page.click('#timeClockBtn'); await page.fill('#tcPosCredential', '010180'); await page.click('#tcPosIdentify');
      await page.waitForTimeout(400);
    };
    const buchen = async () => {
      await page.click('#tcPosCommit');
      const liste = await page.evaluate(() => KCTimeClockPOS.ereignisse());
      return {e: liste[liste.length - 1], anzahl: liste.length, meldung: await page.textContent('#tcPosMessage')};
    };
    const planKnopf = async () => page.evaluate(() => { const k = document.getElementById('tcPosPlanZeit'); return {sichtbar: !k.hidden, text: k.textContent}; });
    const heute = '2026-12-06';
    const plan = [{date: heute, pseudonym: 'Test', area: 'Kasse', start: '11:00', end: '20:00'}];

    // 1) Befund 04.12.: Scan 11:01:30, Rad zeigt 11:00 -> gebucht wird 11:00, ohne Korrekturgrund
    await start({jetzt: `${heute}T11:01:30`});
    let knopf = await page.textContent('#tcPosCommit');
    p('Knopf zeigt den Radwert 11:00', /11:00/.test(knopf));
    let r = await buchen();
    p('Rad unberuehrt: gebucht 11:00 (was das Rad zeigt)', hhmm(r.e.effectiveAt) === '11:00');
    p('echte Scanzeit bleibt als recordedAt 11:01', hhmm(r.e.recordedAt) === '11:01');
    p('kein Korrekturgrund bei 1,5 Min.', r.e.correctionReason === '');
    // 1b) nie in die Zukunft: Scan 10:58:30 -> Rad und Buchung 10:55 (nicht 11:00)
    await start({jetzt: `${heute}T10:58:30`});
    p('Scan 10:58:30: Knopf zeigt 10:55', /10:55/.test(await page.textContent('#tcPosCommit')));
    r = await buchen();
    p('Scan 10:58:30: gebucht 10:55, nicht spaeter als der Scan', hhmm(r.e.effectiveAt) === '10:55' && new Date(r.e.effectiveAt) <= new Date(r.e.recordedAt));
    p('Scan 10:58:30: kein Korrekturgrund (3,5 Min.)', r.e.correctionReason === '');
    // 1c) genau auf dem Raster bleibt es
    await start({jetzt: `${heute}T14:15:00`});
    r = await buchen();
    p('Scan 14:15:00: gebucht 14:15', hhmm(r.e.effectiveAt) === '14:15');

    // 2) Scan 10:50 mit Dienstbeginn 11:00: Knopf sichtbar, ohne Tipp bleibt 10:50
    await start({jetzt: `${heute}T10:50:10`, plan});
    let k = await planKnopf();
    p('Planknopf "Auf Dienstbeginn 11:00 setzen" sichtbar', k.sichtbar && /Dienstbeginn 11:00 setzen/.test(k.text));
    r = await buchen();
    p('ohne Tipp: echte Zeit 10:50 (nichts automatisch)', hhmm(r.e.effectiveAt) === '10:50');

    // 3) mit Tipp: 11:00, Grund "geplante Dienstzeit"
    await start({jetzt: `${heute}T10:50:10`, plan});
    await page.click('#tcPosPlanZeit'); await page.waitForTimeout(400);
    k = await planKnopf();
    p('nach Tipp: Knopf zeigt gesetzt', /✓ Auf Dienstbeginn 11:00 gesetzt/.test(k.text));
    p('Buchungsknopf zeigt 11:00', /11:00/.test(await page.textContent('#tcPosCommit')));
    r = await buchen();
    p('mit Tipp: gebucht 11:00', r.anzahl === 1 && hhmm(r.e.effectiveAt) === '11:00');
    p('Korrekturgrund nennt geplante Dienstzeit und Scanzeit', /geplante Dienstzeit.*10:50/.test(r.e.correctionReason));

    // 4) zweiter Tipp nimmt es zurueck
    await start({jetzt: `${heute}T10:50:10`, plan});
    await page.click('#tcPosPlanZeit'); await page.waitForTimeout(400);
    await page.click('#tcPosPlanZeit'); await page.waitForTimeout(400);
    r = await buchen();
    p('zweiter Tipp: zurueck auf echte Zeit 10:50', hhmm(r.e.effectiveAt) === '10:50' && r.e.correctionReason === '');

    // 5) Gehen: Kommen 11:00, Scan 20:22, Dienstende 20:00
    await start({jetzt: `${heute}T20:22:00`, kommen: `${heute}T11:00:00`, plan});
    k = await planKnopf();
    p('Gehen: Knopf "Auf Dienstende 20:00 setzen"', k.sichtbar && /Dienstende 20:00 setzen/.test(k.text));
    await page.click('#tcPosPlanZeit'); await page.waitForTimeout(400);
    r = await buchen();
    p('Gehen mit Tipp: 20:00', r.anzahl === 2 && r.e.kind === 'out' && hhmm(r.e.effectiveAt) === '20:00');

    // 6) Richtung umschalten nimmt die Planzeit zurueck
    await start({jetzt: `${heute}T10:50:10`, plan});
    await page.click('#tcPosPlanZeit'); await page.waitForTimeout(400);
    await page.click('#tcPosWahlOut'); await page.waitForTimeout(400);
    p('nach Umschalten auf Geht: Buchungsknopf wieder 10:50', /10:50/.test(await page.textContent('#tcPosCommit')));

    // 7) mehr als 30 Minuten Abstand -> kein Knopf
    await start({jetzt: `${heute}T10:20:00`, plan});
    p('Scan 10:20, Beginn 11:00 (40 Min.): kein Knopf', !(await planKnopf()).sichtbar);

    // 8) gleicher Name zweimal -> kein Knopf (keine Verwechslung)
    await start({jetzt: `${heute}T10:50:10`, plan, profile: [{name: 'Test', memberNo: 'KC-0003'}, {name: 'test ', memberNo: 'KC-0009'}]});
    p('gleiches Pseudonym bei zwei Mitgliedern: kein Knopf', !(await planKnopf()).sichtbar);
    await start({jetzt: `${heute}T10:50:10`, plan, profile: []});
    p('ohne Bedienerprofil (nur Mitgliedsnummer): kein Knopf', !(await planKnopf()).sichtbar);

    // 9) anderer Name im Plan / anderer Tag -> kein Knopf
    await start({jetzt: `${heute}T10:50:10`, plan: [{date: heute, pseudonym: 'Anna', start: '11:00', end: '20:00'}, {date: '2026-12-07', pseudonym: 'Test', start: '11:00', end: '20:00'}]});
    p('kein eigener Eintrag heute: kein Knopf', !(await planKnopf()).sichtbar);

    // 10) manuelle Zeit nicht freigegeben -> kein Knopf
    await start({jetzt: `${heute}T10:50:10`, plan, manuell: false});
    p('ohne Freigabe fuer manuelle Zeit: kein Knopf', !(await planKnopf()).sichtbar);

    // 11) ohne Dienstplan (z. B. Companion fehlt) -> kein Knopf, kein Fehler
    await page.addInitScript(() => { delete window.KCDienstplanKasse; });
    await start({jetzt: `${heute}T10:50:10`});
    p('ohne Dienstplan: kein Knopf', !(await planKnopf()).sichtbar);

    p('keine JS-Fehler', errors.length === 0);
    console.log(`PASS Planzeit/Rad (${ok} Pruefungen): Rad = Buchung, Planzeit nur per Knopf, Verwechslungsschutz.`);
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
