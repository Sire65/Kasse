// Sammelbestellung (Warenkorb-Symbol, „gesamte Übersicht“) und Bons in der Schulung (28.11.2026, Betreiber).
//  BAR → kassieren, danach wieder in der Übersicht; Rückgeld → Zahlen-Seite, nach dem Kassieren zurück in die Übersicht;
//  Übernehmen, Pfeil, Abbrechen → normale Ansicht; Zahlen-Seite ohne Kassieren verlassen → normale Ansicht.
//  Schulung: „Mehr → Letzter Bon“ zeigt die Trainingsbons.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
let n = 0, fehler = 0; const p = (t, b, x) => { n++; if (!b) fehler++; console.log(`${b ? '  OK  ' : 'FEHLER'} ${t}${x ? `  [${x}]` : ''}`); };
const typen = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

async function seite(b, basis, ort) {
  const s = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const jsf = []; s.on('pageerror', (e) => jsf.push(e.message));
  await s.route('**/*', (r) => (r.request().url().startsWith(basis) ? r.continue() : r.abort()));
  await s.goto(`${basis}/${ort}/index.html${ort.startsWith('schulung') ? '?schulung=1' : ''}`); await s.waitForTimeout(2800);
  await s.evaluate(() => { ['fullscreenGate', 'kcStartupSummary', 'kcPinLockOverlay', 'kcStartkarteOverlay'].forEach((id) => { const e = document.getElementById(id); if (e) e.style.display = 'none'; }); document.querySelectorAll('[data-kc-sperrend]').forEach((e) => { e.style.display = 'none'; }); document.querySelectorAll('dialog[open]').forEach((d) => d.close()); });
  const z = () => s.evaluate(() => ({ sammel: !!document.getElementById('kcSammelEbene') && !document.getElementById('kcSammelEbene').hidden, zahlen: document.body.classList.contains('kc-zahlenseite-offen'), bon: state.cart.reduce((a, x) => a + x.qty, 0) }));
  const auf = async () => { await s.click('.cart-heading-icon'); await s.waitForTimeout(350); };
  const waehle = (k = 1) => s.evaluate((k) => { const a = document.querySelector('#kcSammelEbene [data-sammel-key]'); for (let i = 0; i < k; i++) a.click(); }, k);
  const knopf = (x) => s.click(`#kcSammelEbene [data-sammel="${x}"]`);
  if (ort.startsWith('schulung')) p(`${ort}: Schulung läuft im Trainingsmodus`, await s.evaluate(() => state.master.trainingMode === true));
  p(`${ort}: Kasse im Baukasten-Aufbau`, await s.evaluate(() => document.body.classList.contains('kc-aufbau')));
  // BAR
  await auf(); p(`${ort}: Warenkorb-Symbol öffnet die gesamte Übersicht`, (await z()).sammel);
  await waehle(2); await knopf('bar'); await s.waitForTimeout(1800);
  let r = await z();
  p(`${ort}: BAR → kassiert, wieder in der Übersicht`, r.sammel && r.bon === 0 && !r.zahlen, JSON.stringify(r));
  // Rückgeld
  await waehle(1); await knopf('rueckgeld'); await s.waitForTimeout(600);
  r = await z(); p(`${ort}: Rückgeld → Zahlen-Seite`, r.zahlen && !r.sammel && r.bon === 1, JSON.stringify(r));
  await s.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.getBoundingClientRect().width > 0 && /^10\s*€$/.test(b.textContent.trim())).click());
  await s.waitForTimeout(250); await s.click('#payBtn'); await s.waitForTimeout(2200);
  r = await z(); p(`${ort}: nach dem Kassieren mit Rückgeld zurück in der Übersicht`, r.sammel && r.bon === 0 && !r.zahlen, JSON.stringify(r));
  p(`${ort}: „Bon drucken?“ bleibt über der Übersicht bedienbar`, await s.evaluate(() => { const f = document.getElementById('kcBonFrage'); if (!f) return true; const r = f.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && f.contains(e); }));
  // Rückgeld, aber Zahlen-Seite ohne Kassieren verlassen → normale Ansicht
  await waehle(1); await knopf('rueckgeld'); await s.waitForTimeout(600);
  await s.click('#kcZahlenZurueckTaste'); await s.waitForTimeout(1200);
  r = await z(); p(`${ort}: Zahlen-Seite ohne Kassieren verlassen → normale Ansicht, Bon bleibt`, !r.sammel && !r.zahlen && r.bon === 1, JSON.stringify(r));
  await s.evaluate(() => { state.cart = []; renderCart(); });
  // Übernehmen
  await auf(); await waehle(1); await knopf('uebernehmen'); await s.waitForTimeout(1200);
  r = await z(); p(`${ort}: Übernehmen → normale Ansicht mit dem Artikel im Bon`, !r.sammel && r.bon === 1, JSON.stringify(r));
  await s.evaluate(() => { state.cart = []; renderCart(); });
  // Pfeil und Abbrechen
  await auf(); await knopf('zurueck'); await s.waitForTimeout(1200);
  p(`${ort}: Pfeil → normale Ansicht`, !(await z()).sammel);
  await auf(); await knopf('abbruch'); await s.waitForTimeout(1200);
  p(`${ort}: Abbrechen → normale Ansicht`, !(await z()).sammel);
  // Rückgeld-Seite: genau passend gegeben → keine Pfeile neben 0,00; zu viel → rote Pfeile; zu wenig → Pfeile nach links
  await s.evaluate(() => { state.cart = []; renderCart(); });
  await auf(); await waehle(1); await knopf('rueckgeld'); await s.waitForTimeout(600);
  const pfeile = () => s.evaluate(() => { const f = document.querySelector('.kc-bereich.berechnung .change-card .kc-pfeilfeld'); return f ? [...f.querySelectorAll('span')].map((x) => x.textContent).join('') : 'kein Feld'; });
  const geld = (t) => s.evaluate((t) => [...document.querySelectorAll('button')].find((b) => b.getBoundingClientRect().width > 0 && b.textContent.trim() === t).click(), t);
  const due = await s.evaluate(() => Math.round(total() * 100));
  await geld('5 €'); await s.waitForTimeout(400);
  const zuWenig = await pfeile();
  // Rest genau passend: Münzen bis zum Zahlbetrag
  let rest = due - 500;
  for (const [t, c] of [['2 €', 200], ['1 €', 100], ['50 ct', 50], ['20 ct', 20], ['10 ct', 10], ['5 ct', 5], ['2 ct', 2], ['1 ct', 1]]) while (rest >= c) { await geld(t); rest -= c; }
  await s.waitForTimeout(500);
  const passend = await pfeile();
  const rgAnzeige = await s.evaluate(() => document.getElementById('changeDisplay')?.textContent.trim());
  p(`${ort}: Rückgeld-Seite, zu wenig gegeben → Pfeile nach links`, /◀/.test(zuWenig), zuWenig);
  p(`${ort}: genau passend gegeben → keine Pfeile neben ${rgAnzeige}`, passend === '' && /0,00/.test(rgAnzeige || ''), JSON.stringify([passend, rgAnzeige]));
  await geld('10 €'); await s.waitForTimeout(500);
  p(`${ort}: zu viel gegeben → rote Pfeile (Rückgeld)`, /▶/.test(await pfeile()), await pfeile());
  await s.click('#kcZahlenZurueckTaste'); await s.waitForTimeout(800);
  await s.evaluate(() => { state.cart = []; state.given = 0; renderCart(); });
  // Reklamation Schritt 3: AUSZAHLUNG rot, ERSATZ grün
  const rek = await s.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms));
    KCReklamation.oeffnen(); await w(200);
    document.querySelector('[data-rek-plus]').click(); await w(150);
    document.querySelector('[data-rek-weiter]').click(); await w(150);
    const gruende = [...document.querySelectorAll('[data-rek-grund]')].map((b) => b.dataset.rekGrund);
    document.querySelector('[data-rek-grund="Glas defekt / unrein"]').click(); await w(200);
    const titel = document.querySelector('.kc-rek-titel')?.textContent || '';
    const a = document.querySelector('[data-rek-ergebnis="auszahlung"]'), e = document.querySelector('[data-rek-ergebnis="ersatz"]');
    const r = a ? { aus: getComputedStyle(a).backgroundColor, ers: getComputedStyle(e).backgroundColor, gruende, titel } : null; KCReklamation.schliessen(); return r; });
  p(`${ort}: Reklamationsgrund „Glas defekt / unrein“ vorhanden und wählbar`, !!rek && rek.gruende.includes('Glas defekt / unrein') && /Glas defekt \/ unrein/.test(rek.titel), JSON.stringify(rek && rek.gruende));
  p(`${ort}: Reklamation: AUSZAHLUNG rot, ERSATZ grün`, !!rek && rek.aus === 'rgb(185, 28, 28)' && rek.ers === 'rgb(30, 104, 72)', JSON.stringify(rek));
  // Geld eingetippt (Zahl-Zoom blendet die Artikel aus) → Reklamation bzw. Zahlen-Seite verlassen → Artikel wieder da
  const kachelFrei = () => s.evaluate(() => { const t = document.querySelector('#productGrid .product-tile[data-id="eier"]'); const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !document.body.classList.contains('kc-zahl-zoom') && !!e && e.closest('.product-tile') === t && getComputedStyle(document.getElementById('productGrid')).opacity === '1'; });
  for (const weg of ['reklamation', 'zurueck']) {
    await s.evaluate(() => { state.cart = []; state.given = 0; renderCart(); window.KCMengenfenster && KCMengenfenster.zu(); });
    await s.evaluate(() => document.querySelector('#productGrid .product-tile[data-id="eier"]').click()); await s.waitForTimeout(150);
    await s.evaluate(() => window.KCMengenfenster && KCMengenfenster.zu());
    await s.evaluate(() => { keypadAufBargeld(); KCAufbau.zahlenSeite(true); }); await s.waitForTimeout(400);
    await s.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.getBoundingClientRect().width > 0 && /^5\s*€$/.test(b.textContent.trim())).click());
    await s.waitForTimeout(1400);
    const zoomAn = await s.evaluate(() => document.body.classList.contains('kc-zahl-zoom'));
    if (weg === 'reklamation') { await s.evaluate(() => document.getElementById('complaintBtn').click()); await s.waitForTimeout(400); await s.evaluate(() => document.querySelector('[data-rek="schliessen"]').click()); await s.waitForTimeout(300); await s.evaluate(() => KCAufbau.zahlenSeite(false)); }
    else { await s.click('#kcZahlenZurueckTaste'); }
    await s.waitForTimeout(700);
    p(`${ort}: Geld eingetippt (Zoom ${zoomAn ? 'an' : 'aus'}) → ${weg === 'reklamation' ? 'Reklamation und zurück' : 'Zahlen-Seite verlassen'} → Artikel-Kacheln sichtbar und antippbar`, zoomAn && await kachelFrei());
  }
  await s.evaluate(() => { state.cart = []; state.given = 0; renderCart(); });
  // Vorher angetippter Artikel erscheint in der Reklamation; Abbrechen lässt den Bon, Abschluss nimmt ihn heraus
  await s.evaluate(() => { state.cart = []; renderCart(); window.KCMengenfenster && KCMengenfenster.zu(); });
  await s.click('#productGrid .product-tile[data-id="eier"]'); await s.click('#productGrid .product-tile[data-id="eier"]'); await s.waitForTimeout(200);
  await s.evaluate(() => window.KCMengenfenster && KCMengenfenster.zu());
  await s.evaluate(() => document.getElementById('complaintBtn').click()); await s.waitForTimeout(400);
  const vorg = await s.evaluate(() => ({ zeilen: [...document.querySelectorAll('#kcReklamationEbene .kc-rek-zeile b')].map((b) => b.textContent), hinweis: /Aus dem Bon übernommen/.test(document.querySelector('#kcReklamationEbene .kc-rek-auswahl').textContent), weiter: !document.querySelector('[data-rek-weiter]').disabled }));
  p(`${ort}: vorher angetippter Artikel steht schon in der Reklamation (2 ×)`, vorg.zeilen.length === 1 && /^2 × Eierlik/.test(vorg.zeilen[0]) && vorg.hinweis && vorg.weiter, JSON.stringify(vorg));
  await s.evaluate(() => document.querySelector('[data-rek="schliessen"]').click()); await s.waitForTimeout(300);
  p(`${ort}: Abbrechen → Bon unverändert (2 × Eierlikörpunsch)`, await s.evaluate(() => state.cart.length === 1 && state.cart[0].id === 'eier' && state.cart[0].qty === 2));
  await s.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); document.getElementById('complaintBtn').click(); await w(300); document.querySelector('[data-rek-weiter]').click(); await w(150); document.querySelector('[data-rek-grund]').click(); await w(150); document.querySelector('[data-rek-ergebnis="auszahlung"]').click(); await w(1200); });
  const nach = await s.evaluate(() => ({ zeilen: state.cart.map((x) => `${x.id}:${x.qty}:${Math.round(lineUnit(x) * 100)}`), summe: Math.round(total() * 100) }));
  p(`${ort}: Abschluss Auszahlung → angetippter Artikel aus dem Bon, nur noch die Auszahlung (−9,00 €)`, !nach.zeilen.some((z) => /^eier:\d+:[1-9]/.test(z)) && nach.summe === -900, JSON.stringify(nach));
  await s.evaluate(() => { state.cart = []; renderCart(); });
  // Letzter Bon (Mehr → Letzten Bon)
  await s.evaluate(() => document.querySelector('.more-grid button[data-action="lastbon"]').click()); await s.waitForTimeout(500);
  const bons = await s.evaluate(() => document.querySelectorAll('#recentBons .recent-bon').length);
  p(`${ort}: Mehr → Letzten Bon zeigt die eben kassierten Bons`, bons >= 2, String(bons));
  if (ort.startsWith('schulung')) p(`${ort}: es sind Trainingsbons (keine echten Bons angelegt)`, await s.evaluate(() => readTransactions().length === 0 && readTrainingTransactions().length >= 2));
  p(`${ort}: keine JS-Fehler`, jsf.length === 0, jsf.join(' | '));
  await s.close();
}
(async () => {
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  await seite(b, basis, 'pos'); await seite(b, basis, 'schulung/pos');
  await b.close(); srv.close();
  console.log(fehler ? `Sammelbestellung/Bons: ${fehler} von ${n} FEHLGESCHLAGEN` : `Sammelbestellung/Bons: alle ${n} bestanden`);
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
