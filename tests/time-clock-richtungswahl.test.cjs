'use strict';
// KC-TC-RICHTUNGSWAHL (06.12.2026): Kommt/Geht-Wahl an der Stempeluhr.
// Befund Markttag: Person stand auf "geht, angemeldet seit 14:15" und konnte nicht auf Kommen umstellen.
// Teil 1 prueft den Kern (Vorschlag + ausdrueckliche Luecke), Teil 2 die Oberflaeche im Browser (390 px).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const vm = require('node:vm');

// ---- Teil 1: Kern ------------------------------------------------------------------------
const win = {};
vm.runInNewContext(fs.readFileSync('cores/time-clock-core/time-clock-core.js', 'utf8'), {window: win, Date, Math, JSON, Number, String, Object, Set, Map, Error});
const core = win.KCTimeClockCore;
assert.equal(core.version, '0.2.0');
const at = (s) => new Date(s);
const ev = (kind, zeit, id) => ({id, personId: 'P', kind, effectiveAt: at(zeit).toISOString(), recordedAt: at(zeit).toISOString()});
const jetzt = at('2026-12-06T16:00:00');
const vorschlag = (liste, opt = {}) => core.plausibleState(liste, 'P', Object.assign({now: jetzt}, opt));

assert.equal(vorschlag([]).plausibleKind, 'in', 'ohne Buchung: Kommen');
assert.equal(vorschlag([ev('in', '2026-12-06T10:00:00', 'a'), ev('out', '2026-12-06T12:00:00', 'b')]).plausibleKind, 'in', 'nach Gehen: Kommen');
let s = vorschlag([ev('in', '2026-12-06T14:15:00', 'a')]);
assert.equal(s.plausibleKind, 'out'); assert.equal(s.reason, 'offenes_kommen'); assert.equal(s.stale, false);
s = vorschlag([ev('in', '2026-12-05T14:15:00', 'a')]);
assert.equal(s.plausibleKind, 'in', 'offenes Kommen vom Vortag: Kommen vorschlagen'); assert.equal(s.stale, true); assert.equal(s.nextKind, 'out', 'nextKind bleibt unveraendert');
s = vorschlag([ev('in', '2026-12-06T15:58:00', 'a')]);
assert.equal(s.plausibleKind, 'out'); assert.equal(s.doubleScan, true, 'Kommen vor 2 Minuten: moeglicher Doppelscan');
assert.equal(vorschlag([ev('in', '2026-12-06T00:30:00', 'a')], {staleAfterHours: 12}).plausibleKind, 'in', 'aelter als eingestellte Stunden: Kommen');
assert.equal(vorschlag([ev('in', '2026-12-06T00:30:00', 'a')]).plausibleKind, 'out', 'Vorgabe 16 h: 15,5 h am selben Tag bleibt Gehen');

// Reihenfolge-Regel bleibt ohne ausdrueckliche Freigabe wie bisher
const offen = [ev('in', '2026-12-05T14:15:00', 'alt')];
assert.throws(() => core.createEvent({personId: 'P', kind: 'in', recordedAt: jetzt}, offen), /bereits angemeldet/);
assert.throws(() => core.createEvent({personId: 'P', kind: 'out', recordedAt: jetzt}, []), /nicht angemeldet/);
let neu = core.createEvent({personId: 'P', kind: 'in', recordedAt: jetzt, allowSequenceGap: true, suggestedKind: 'in'}, offen);
assert.equal(neu.sequenceGap, 'gehen_fehlt'); assert.equal(neu.gapAfterId, 'alt'); assert.equal(neu.suggestedKind, undefined, 'Vorschlag befolgt: nichts vermerkt');
neu = core.createEvent({personId: 'P', kind: 'out', recordedAt: jetzt, allowSequenceGap: true, suggestedKind: 'in'}, []);
assert.equal(neu.sequenceGap, 'kommen_fehlt'); assert.equal(neu.suggestedKind, 'in', 'bewusst gegen den Vorschlag: vermerkt');
neu = core.createEvent({personId: 'P', kind: 'out', recordedAt: jetzt, allowSequenceGap: true}, [ev('in', '2026-12-06T14:15:00', 'a')]);
assert.equal(neu.sequenceGap, undefined, 'normale Reihenfolge: keine Luecke, auch mit Freigabe');
// Stunden: ein offenes Kommen vom Vortag erzeugt keine erfundenen Stunden
const summe = core.summarize([...offen, ev('in', '2026-12-06T10:00:00', 'n1'), ev('out', '2026-12-06T12:00:00', 'n2')], []);
assert.equal(summe[0].hours, 2);
console.log('PASS Kern: Vorschlag (Vortag/Doppelscan/Stunden), Luecke nur mit Freigabe, keine erfundenen Stunden.');

// ---- Teil 2: Oberflaeche ---------------------------------------------------------------------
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
    const start = async (ereignisse) => {
      await page.goto(url);
      await page.evaluate((e) => {
        localStorage.clear();
        localStorage.setItem('kc_time_clock_config_v1', JSON.stringify({enabled: true, eventId: 'WM-2026', allowBirthCode: true}));
        localStorage.setItem('kc_time_clock_people_v1', JSON.stringify([{id: 'P-TEST', credential: 'KC-9999', displayName: 'Test', birthCode: '010180', active: true, type: 'member'}]));
        localStorage.setItem('kc_time_clock_events_v1', JSON.stringify(e));
      }, ereignisse);
      await page.reload();
      await page.click('#timeClockBtn'); await page.fill('#tcPosCredential', '010180'); await page.click('#tcPosIdentify');
    };
    const klassen = (sel) => page.getAttribute(sel, 'class');
    const gestern = new Date(); gestern.setDate(gestern.getDate() - 1); gestern.setHours(14, 15, 0, 0);
    const offenAlt = {id: 'ALT', personId: 'P-TEST', kind: 'in', effectiveAt: gestern.toISOString(), recordedAt: gestern.toISOString(), credential: 'KC-9999'};

    // A: offenes Kommen vom Vortag -> "Kommt" vorgeschlagen, pulsiert, Hinweis auf fehlendes Gehen
    await start([offenAlt]);
    assert.match(await page.textContent('#tcPosRichtung'), /kommt/);
    assert.match(await klassen('#tcPosWahlIn'), /aktiv/); assert.match(await klassen('#tcPosWahlIn'), /puls/);
    assert.doesNotMatch(await klassen('#tcPosWahlOut'), /aktiv/);
    assert.equal(await page.isVisible('#tcPosWahlHinweis'), true);
    assert.match(await page.textContent('#tcPosWahlHinweis'), /Gehen fehlt/);
    for (const k of ['#tcPosWahlIn', '#tcPosWahlOut']) assert((await page.locator(k).boundingBox()).height >= 44, k + ' mit dem Finger treffbar');
    await page.click('#tcPosCommit');
    let liste = await page.evaluate(() => KCTimeClockPOS.ereignisse());
    assert.equal(liste.length, 2); assert.equal(liste[1].kind, 'in'); assert.equal(liste[1].sequenceGap, 'gehen_fehlt'); assert.equal(liste[1].gapAfterId, 'ALT');

    // B: von Hand umschalten -> Pulsieren endet, Buchen-Knopf wird rot, Gehen wird gebucht
    await start([offenAlt]);
    await page.click('#tcPosWahlOut');
    assert.match(await page.textContent('#tcPosRichtung'), /geht/);
    assert.match(await klassen('#tcPosWahlOut'), /aktiv/); assert.doesNotMatch(await klassen('#tcPosWahlOut'), /puls/);
    assert.equal(await page.getAttribute('#tcPosWahlOut', 'aria-checked'), 'true');
    assert.match(await klassen('#tcPosCommit'), /tc-knopf-geht/);
    assert.match(await page.textContent('#tcPosWahlHinweis'), /Schicht von \d+ Stunden/, 'Warnung bei Gehen auf ein Kommen vom Vortag');
    assert.equal(await page.isVisible('#tcPosGruende'), true, 'Gruende beim Gehen');
    await page.click('#tcPosWahlIn'); await page.click('#tcPosWahlOut');   // hin und zurueck
    await page.click('#tcPosCommit');
    liste = await page.evaluate(() => KCTimeClockPOS.ereignisse());
    assert.equal(liste.length, 2); assert.equal(liste[1].kind, 'out'); assert.equal(liste[1].sequenceGap, undefined, 'Gehen schliesst das offene Kommen regulaer');
    assert.equal(liste[1].suggestedKind, 'in', 'Abweichung vom Vorschlag ist vermerkt');

    // C: keine Buchung -> Kommt; bewusst Geht -> "Kommen fehlt"
    await start([]);
    assert.match(await klassen('#tcPosWahlIn'), /puls/);
    await page.click('#tcPosWahlOut');
    assert.match(await page.textContent('#tcPosWahlHinweis'), /Kommen fehlt/);
    await page.click('#tcPosCommit');
    liste = await page.evaluate(() => KCTimeClockPOS.ereignisse());
    assert.equal(liste.length, 1); assert.equal(liste[0].sequenceGap, 'kommen_fehlt');

    // D: gerade erst gekommen -> Geht vorgeschlagen, aber OHNE Pulsieren und mit Doppelscan-Hinweis
    const eben = new Date(Date.now() - 60000).toISOString();
    await start([{id: 'EBEN', personId: 'P-TEST', kind: 'in', effectiveAt: eben, recordedAt: eben, credential: 'KC-9999'}]);
    assert.match(await page.textContent('#tcPosRichtung'), /geht/);
    assert.doesNotMatch(await klassen('#tcPosWahlOut'), /puls/);
    assert.match(await page.textContent('#tcPosWahlHinweis'), /doppelt gescannt/);

    // E: Bewegung reduziert -> keine Animation
    await page.emulateMedia({reducedMotion: 'reduce'});
    await start([]);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('tcPosWahlIn')).animationName), 'none');

    assert.deepEqual(errors, []);
    console.log('PASS 390px: Vortag -> Kommt pulsiert, Umschalten, Luecken vermerkt, Doppelscan ohne Puls, reduzierte Bewegung.');
  } finally { await browser?.close(); await new Promise((r) => server.close(r)); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
