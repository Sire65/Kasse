'use strict';
// KC-KASSE-PERSOENLICH (17.12.2026, Wunsch Betreiber): persönliche Einstellungen je Bedienung.
// Unter MEHR -> Einstellungen merkt sich die Bedienung ihre Einstellungen; die Kasse gibt sie über den
// Meldeweg weiter. Beim Anwählen per Taste wird gefragt, über Ausweis/Stechuhr wird ohne Frage geladen.
// Wechselt danach wieder „Team“ an die Kasse, kommt der Stand der Kasse von vorher zurück.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  for (const kasse of ['pos', 'schulung/pos']) {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await c.addInitScript(() => {
      localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false,
        operatorProfiles: [{ id: 'team', name: 'Team' }, { id: 'einhorn', name: 'Einhorn' }, { id: 'fuchs', name: 'Fuchs' }],
        // so kommt es vom Manager: Fuchs hat sich an einer ANDEREN Kasse etwas gemerkt
        operatorPrefs: { fuchs: { prefs: { spalten: '4', ton: 'aus', gibtEsHierNicht: 'x' }, updatedAt: '2026-12-01T10:00:00.000Z' } } }));
    });
    const s = await c.newPage(); const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
    const gesendet = []; let verbindung = false;
    await s.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
    await s.route('**/kc-sync-record-event*', (r) => {
      if (!verbindung) return r.abort();
      gesendet.push(JSON.parse(r.request().postData() || '{}'));
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ recorded: true }) });
    });
    const start = async () => {
      await s.goto(`${basis}/${kasse}/index.html`); await s.waitForTimeout(2500);
      await s.addStyleTag({ content: '#fullscreenGate,#kcStartupSummary,#kcPinLockOverlay{display:none!important}' });
      await s.getByText('KASSE STARTEN').first().click({ timeout: 3000 }).catch(() => {});
      await s.waitForTimeout(800);
      await s.evaluate(() => { document.querySelectorAll('[data-kc-sperrend]').forEach((e) => { e.style.display = 'none'; }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
    };
    await start();
    const ist = () => s.evaluate(() => KCPersoenlich.lesen());
    const waehle = (id, quelle) => s.evaluate(([i, q]) => confirmOperator(normalizeOperatorProfiles().find((x) => x.id === i), q), [id, quelle || 'button']);
    const frageOffen = () => s.evaluate(() => !!document.getElementById('kcPersoenlichFrage')?.open);
    const zeile = () => s.evaluate(() => (document.getElementById('notificationBar').textContent || '').replace(/\s+/g, ' ').trim());
    const kasten = () => s.evaluate(() => (document.getElementById('kcPersoenlich')?.textContent || '').replace(/\s+/g, ' ').trim());
    const mehr = () => s.evaluate(() => { document.getElementById('moreDialog').showModal(); KCBedienungFarbig.mehrOrdnen(); KCBedienungFarbig.mehrReiter('einstellungen'); });
    const tippe = (zeileId, wert) => s.evaluate(([z, w]) => document.querySelector(`#kcMehrEinst .kc-me-zeile[data-kc-zeile="${z}"] button[data-kc-wert="${w}"]`).click(), [zeileId, wert]);

    // --- 1) Grundlagen ---
    p(`${kasse}: Modul geladen`, await s.evaluate(() => !!window.KCPersoenlich && typeof KCBedienungFarbig.einstellZeilen === 'function'));
    const standard = await ist();
    p(`${kasse}: Ton und Kachelgröße gehören zu den persönlichen Einstellungen`, 'ton' in standard && 'spalten' in standard, JSON.stringify(standard));
    p(`${kasse}: Akku-Warnung ist NICHT persönlich`, !('akku' in standard) && !(await s.evaluate(() => KCPersoenlich.schluessel.includes('akku'))));
    p(`${kasse}: Kasse startet mit Team`, await s.evaluate(() => state.master.operatorName) === 'Team');
    await mehr();
    p(`${kasse}: MEHR – Zeile „Kassenton“ mit An/Aus`, await s.evaluate(() => { const z = document.querySelector('#kcMehrEinst .kc-me-zeile[data-kc-zeile="ton"]'); return !!z && !z.hidden && z.querySelectorAll('button[data-kc-wert]').length === 2; }));
    p(`${kasse}: Team – Kasten bittet, erst den Namen zu wählen, kein Merken-Knopf`, /Wähle zuerst deinen Namen/.test(await kasten()) && !(await s.$('#kcPersoenlich button[data-kc-ps="merken"]')), await kasten());

    // --- 2) Einhorn merkt sich etwas, Verbindung fehlt noch ---
    await waehle('einhorn');
    p(`${kasse}: Einhorn ohne Gemerktes – keine Frage`, !(await frageOffen()));
    await mehr();
    p(`${kasse}: Kasten nennt Einhorn und „Noch nichts gemerkt“`, /von Einhorn/.test(await kasten()) && /Noch nichts gemerkt/.test(await kasten()), await kasten());
    const andereSpalten = standard.spalten === '4' ? '3' : '4', andererTon = standard.ton === 'an' ? 'aus' : 'an';
    await tippe('spalten', andereSpalten); await tippe('ton', andererTon);
    p(`${kasse}: Zeilen schalten Kachelgröße und Ton`, (await ist()).spalten === andereSpalten && (await ist()).ton === andererTon, JSON.stringify(await ist()));
    await s.click('#kcPersoenlich button[data-kc-ps="merken"]'); await s.waitForTimeout(600);
    p(`${kasse}: Meldung „Einstellungen für Einhorn gemerkt“`, /Einstellungen für Einhorn gemerkt/.test(await zeile()), await zeile());
    p(`${kasse}: ohne Verbindung – nichts als gesendet verbucht, Kasten sagt „sobald die Verbindung da ist“`, gesendet.length === 0 && /sobald die Verbindung da ist/.test(await kasten()), await kasten());
    verbindung = true;
    await s.evaluate(() => KCPersoenlich.senden()); await s.waitForTimeout(500);
    const e1 = gesendet[0] || {};
    p(`${kasse}: nachgesendet als „operator_prefs“ für einhorn mit Kachelgröße und Ton`, gesendet.length === 1 && e1.type === 'operator_prefs' && e1.payload.operatorId === 'einhorn' && e1.payload.prefs.spalten === andereSpalten && e1.payload.prefs.ton === andererTon && e1.payload.registerId === 'KASSE-01' && !!e1.payload.updatedAt, JSON.stringify(e1).slice(0, 200));
    p(`${kasse}: nach Bestätigung kein Wartehinweis mehr, nichts doppelt gesendet`, !/sobald die Verbindung/.test(await kasten()) && (await s.evaluate(() => KCPersoenlich.senden()), await s.waitForTimeout(300), gesendet.length === 1), await kasten());
    p(`${kasse}: Kasten „Gemerkt am … Die Kasse ist gerade so eingestellt“`, /Gemerkt am .*gerade so eingestellt/.test(await kasten()), await kasten());

    // --- 3) Team kommt: Stand der Kasse von vorher ---
    await s.evaluate(() => document.getElementById('moreDialog').close());
    await waehle('team'); await s.waitForTimeout(200);
    p(`${kasse}: Team – Kasse wieder wie vorher`, JSON.stringify(await ist()) === JSON.stringify(standard), JSON.stringify(await ist()));

    // --- 4) Einhorn per Taste: Frage, Nein lässt alles, Ja übernimmt ---
    await waehle('einhorn'); await s.waitForTimeout(200);
    p(`${kasse}: Taste – Frage „Hallo Einhorn! … übernehmen?“`, await frageOffen() && /Hallo Einhorn!.*persönlichen Einstellungen übernehmen/.test(await s.evaluate(() => document.getElementById('kcPersoenlichFrage').textContent.replace(/\s+/g, ' '))));
    p(`${kasse}: vor der Antwort ist noch nichts umgestellt`, JSON.stringify(await ist()) === JSON.stringify(standard));
    await s.click('#kcPersoenlichFrage button[value="nein"]'); await s.waitForTimeout(200);
    p(`${kasse}: „Nein, so lassen“ – nichts umgestellt`, JSON.stringify(await ist()) === JSON.stringify(standard) && !(await frageOffen()));
    await waehle('team'); await waehle('einhorn'); await s.waitForTimeout(200);
    await s.click('#kcPersoenlichJa'); await s.waitForTimeout(300);
    p(`${kasse}: „Ja, übernehmen“ – Kachelgröße und Ton von Einhorn`, (await ist()).spalten === andereSpalten && (await ist()).ton === andererTon, JSON.stringify(await ist()));
    p(`${kasse}: Meldung „Persönliche Einstellungen von Einhorn geladen“`, /Persönliche Einstellungen von Einhorn geladen/.test(await zeile()), await zeile());
    await waehle('einhorn'); await s.waitForTimeout(200);
    p(`${kasse}: schon so eingestellt – keine zweite Frage`, !(await frageOffen()));
    await waehle('team'); await s.waitForTimeout(200);
    p(`${kasse}: danach Team – wieder Stand der Kasse`, JSON.stringify(await ist()) === JSON.stringify(standard));

    // --- 5) Fuchs über Ausweis/Stechuhr: ohne Frage, Einstellungen kommen vom Manager ---
    const fuchsTon = 'aus', fuchsAnders = standard.spalten !== '4' || standard.ton !== fuchsTon;
    await waehle('fuchs', 'qr'); await s.waitForTimeout(300);
    p(`${kasse}: Stechuhr/Ausweis – keine Frage, Einstellungen von Fuchs sofort da`, !(await frageOffen()) && (await ist()).spalten === '4' && (await ist()).ton === 'aus', JSON.stringify(await ist()));
    p(`${kasse}: Meldung nennt Fuchs`, !fuchsAnders || /Persönliche Einstellungen von Fuchs geladen/.test(await zeile()), await zeile());
    p(`${kasse}: unbekannter Wert vom Manager wird übergangen, kein Fehler`, jsf.length === 0, jsf.join(' | '));
    // direkt weiter zu Einhorn (Ausweis), dann Team: es kommt der Stand der KASSE zurück, nicht der von Fuchs
    await waehle('einhorn', 'qr'); await s.waitForTimeout(200);
    p(`${kasse}: von Fuchs direkt zu Einhorn – Einstellungen von Einhorn`, (await ist()).spalten === andereSpalten && (await ist()).ton === andererTon);
    await waehle('team'); await s.waitForTimeout(200);
    p(`${kasse}: danach Team – Stand der Kasse, nicht der von Fuchs`, JSON.stringify(await ist()) === JSON.stringify(standard), JSON.stringify(await ist()));

    // --- 6) Kasse wird mit persönlicher Einstellung geschlossen: beim Start wieder Stand der Kasse ---
    await waehle('einhorn', 'qr'); await s.waitForTimeout(200);
    p(`${kasse}: Einhorn aktiv vor dem Neustart`, (await ist()).spalten === andereSpalten);
    await start(); await s.waitForTimeout(1800);
    p(`${kasse}: nach Neustart Team und Stand der Kasse`, await s.evaluate(() => state.master.operatorName) === 'Team' && JSON.stringify(await ist()) === JSON.stringify(standard), JSON.stringify(await ist()));
    p(`${kasse}: Gemerktes von Einhorn hat den Neustart überstanden`, await s.evaluate(() => !!KCPersoenlich.gemerkt('einhorn')));

    // --- 7) Löschen ---
    await waehle('einhorn', 'qr'); await mehr();
    await s.click('#kcPersoenlich button[data-kc-ps="loeschen"]'); await s.waitForTimeout(600);
    const e2 = gesendet[gesendet.length - 1] || {};
    p(`${kasse}: Löschen – an den Manager geht „leer“ für einhorn`, gesendet.length === 2 && e2.type === 'operator_prefs' && e2.payload.operatorId === 'einhorn' && e2.payload.prefs === null, JSON.stringify(e2).slice(0, 160));
    p(`${kasse}: Löschen – nichts mehr gemerkt, Kasse wieder wie vorher`, await s.evaluate(() => KCPersoenlich.gemerkt('einhorn') === null) && JSON.stringify(await ist()) === JSON.stringify(standard) && /Noch nichts gemerkt/.test(await kasten()), await kasten());
    await s.evaluate(() => document.getElementById('moreDialog').close());
    await waehle('team'); await waehle('einhorn'); await s.waitForTimeout(200);
    p(`${kasse}: nach dem Löschen keine Frage mehr`, !(await frageOffen()));
    // --- 8) Dienst am Stand-PC noch alt (schickt keine Liste): nichts senden, Meldung bleibt liegen ---
    const vorher = gesendet.length;
    await s.evaluate(() => { delete state.master.operatorPrefs; });
    await mehr(); await tippe('spalten', andereSpalten);
    await s.click('#kcPersoenlich button[data-kc-ps="merken"]'); await s.waitForTimeout(500);
    p(`${kasse}: alter Dienst – nichts gesendet, Kasten sagt „sobald die Verbindung da ist“`, gesendet.length === vorher && /sobald die Verbindung da ist/.test(await kasten()), await kasten());
    await s.evaluate(() => { state.master.operatorPrefs = {}; return KCPersoenlich.senden(); }); await s.waitForTimeout(500);
    p(`${kasse}: Dienst aktualisiert – jetzt wird nachgesendet`, gesendet.length === vorher + 1 && gesendet[gesendet.length - 1].payload.prefs.spalten === andereSpalten);
    p(`${kasse}: keine Skriptfehler`, jsf.length === 0, jsf.join(' | '));
    await c.close();
  }
  await b.close(); srv.close();
  console.log(`\n${n - fehler}/${n} Prüfungen bestanden`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
