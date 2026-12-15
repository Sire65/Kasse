/* KC-PCM-VERZEHRAUFSTELLUNG im echten PC-Manager (und Schulungs-PC-Manager), ohne Netz:
   Knopf „Verzehraufstellung“ in den Auswertungen -> Auswahl Konto / Zeitraum / Aussehen -> Vorschau -> „Als PDF speichern“.
   Testfall Weihnachtsmarkt 2026, Konto ACC-STADTMARKETING: 271,00 € (Kasse 1: 243,50 € · Kasse 2: 27,50 €), eine A4-Seite.
   Aufruf: node tests/verzehraufstellung-browser.test.cjs  (BILD=ordner speichert Bildschirmfoto und PDFs) */
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const F = require('./fixtures/verzehraufstellung-wm2026.js');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const seitenImPdf = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;

(async () => {
  const PORT = Number(process.env.P || 8497); await new Promise((r) => s.listen(PORT, r));
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const seite of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— ${seite} —`);
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept());
      await p.addInitScript(({ bons, abschluesse }) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem('kcm_sales', JSON.stringify(bons)); localStorage.setItem('kcm_closings', JSON.stringify(abschluesse)); sessionStorage.setItem('gesetzt', '1'); } window.__gedruckt = 0; }, { bons: F.VERKAEUFE, abschluesse: F.ABSCHLUESSE });
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(3000); // der Schulungs-PC-Manager lädt beim ersten Start einmal neu
      await p.waitForSelector('#kcVerzehraufstellungBtn', { state: 'attached' });
      // Der Schulungs-PC-Manager spielt beim Start eigene Vorführdaten ein - darum die Testdaten nach dem Start in den Arbeitsstand setzen.
      const setzen = () => p.evaluate(({ bons, abschluesse }) => { sales = KCSalesImportCore.unpack(bons); closings = abschluesse; }, { bons: F.VERKAEUFE, abschluesse: F.ABSCHLUESSE });
      await setzen();
      await p.evaluate(() => { try { managerUnlocked = true; } catch (e) { /* */ } document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.dataset.viewPanel === 'reports')); });
      const knopf = p.locator('#kcVerzehraufstellungBtn');
      pr('Knopf „Verzehraufstellung“ steht bei den Auswertungen', await knopf.count() === 1 && (await knopf.textContent()).trim() === 'Verzehraufstellung' && await knopf.evaluate((k) => !!k.closest('[data-view-panel="reports"]')));
      await knopf.evaluate((k) => k.click()); await p.waitForTimeout(500);
      const lage = await p.evaluate(() => ({ offen: document.getElementById('kcVzDialog')?.open, konto: document.getElementById('kcVzKonto').value, von: document.getElementById('kcVzVon').value, bis: document.getElementById('kcVzBis').value,
        variante: [...document.getElementById('kcVzVariante').options].map((o) => o.value), name: document.getElementById('kcVzEmpName').value, strasse: document.getElementById('kcVzEmpStrasse').value, plz: document.getElementById('kcVzEmpPlz').value, ort: document.getElementById('kcVzEmpOrt').value,
        status: document.getElementById('kcVzPruefung').dataset.status, pruefung: document.getElementById('kcVzPruefung').textContent }));
      pr('Fenster offen, Konto ACC-STADTMARKETING vorgewählt', lage.offen === true && lage.konto === 'ACC-STADTMARKETING', JSON.stringify(lage.konto));
      pr('Zeitraum = Veranstaltungszeitraum (04.–13.12.2026)', lage.von === '2026-12-04' && lage.bis === '2026-12-13', `${lage.von} – ${lage.bis}`);
      pr('Aussehen wählbar: Kopfbogen oder neutral', lage.variante.join() === 'kopfbogen,neutral');
      pr('Empfängeradresse aus den Kontostammdaten', lage.name === 'Stadtmarketing Werne' && lage.strasse === 'Konrad-Adenauer-Platz 1' && lage.plz === '59368' && lage.ort === 'Werne', JSON.stringify([lage.name, lage.strasse, lage.plz, lage.ort]));
      pr('Prüfung gegen Tagesabschlüsse: stimmt, 271,00 € · Kasse 1: 243,50 € · Kasse 2: 27,50 €', lage.status === 'ok' && lage.pruefung.includes('271,00 €') && lage.pruefung.includes('Kasse 1: 243,50 €') && lage.pruefung.includes('Kasse 2: 27,50 €'), lage.pruefung);

      const rahmen = p.frameLocator('#kcVzVorschau');
      const text = (await rahmen.locator('body').innerText()).replace(/\s+/g, ' ');
      pr('Vorschau: Titel, Adresse, Gesamtbetrag, Bitte um Ausgleich', text.includes('Verzehraufstellung vom 04.12.2026 bis 12.12.2026') && text.includes('Konrad-Adenauer-Platz 1') && text.includes('Gesamtbetrag 271,00 €') && text.includes('Wir bitten um Ausgleich an unseren Kassenwart.'), text.slice(0, 260));
      pr('Vorschau: kein „Rechnung“, kein „Bon“', !/rechnung/i.test(text) && !/\bbon\b/i.test(text));
      const logo = await rahmen.locator('header.kopf img').evaluate((i) => i.complete && i.naturalWidth > 0).catch(() => false);
      const farbe = await rahmen.locator('header.kopf').evaluate((h) => getComputedStyle(h).backgroundColor).catch(() => '');
      pr('Kopfbogen: Kochmützen-Logo geladen, Weinrot #7a1f2b', logo && farbe === 'rgb(122, 31, 43)', `${logo} ${farbe}`);

      // „Als PDF speichern“ ruft den Druck der Vorschau auf
      await p.evaluate(() => { document.getElementById('kcVzVorschau').contentWindow.print = () => { window.__gedruckt++; }; });
      await p.click('#kcVzDrucken');
      pr('„Als PDF speichern“ druckt die Vorschauseite', await p.evaluate(() => window.__gedruckt) === 1 && (await p.locator('#kcVzDrucken').textContent()).trim() === 'Als PDF speichern');
      if (process.env.BILD) { fs.mkdirSync(process.env.BILD, { recursive: true }); await p.screenshot({ path: path.join(process.env.BILD, seite.replace('/', '-') + '-fenster.png') }); }

      // Beide Varianten: genau eine A4-Seite
      for (const variante of ['kopfbogen', 'neutral']) {
        await p.selectOption('#kcVzVariante', variante); await p.waitForTimeout(250);
        const html = await p.evaluate(() => document.getElementById('kcVzVorschau').srcdoc);
        const d = await c.newPage(); await d.goto(`http://127.0.0.1:${PORT}/${seite}/index.html?leer`, { waitUntil: 'commit' }).catch(() => {}); await d.setContent(html, { waitUntil: 'load' });
        const pdf = await d.pdf({ preferCSSPageSize: true, printBackground: true });
        pr(`${variante}: eine A4-Seite`, seitenImPdf(pdf) === 1, `${seitenImPdf(pdf)} Seite(n)`);
        if (variante === 'neutral') pr('neutral: ohne Logo', !html.includes('<img'));
        if (process.env.BILD) fs.writeFileSync(path.join(process.env.BILD, `${seite.replace('/', '-')}-${variante}.pdf`), pdf);
        await d.close();
      }

      // Adresse ändern und am Konto speichern
      await p.fill('#kcVzEmpZusatz', 'z. Hd. Buchhaltung'); await p.click('#kcVzAdresse');
      const gespeichert = await p.evaluate(() => JSON.parse(localStorage.getItem('kcm_accounts')).find((a) => a.id === 'ACC-STADTMARKETING'));
      pr('Adresse am Kundenkonto gespeichert (neue Felder)', gespeichert.addressExtra === 'z. Hd. Buchhaltung' && gespeichert.addressStreet === 'Konrad-Adenauer-Platz 1' && gespeichert.name === 'Stadtmarketing Werne', JSON.stringify(gespeichert));
      pr('Vorschau zeigt die geänderte Adresse', (await rahmen.locator('body').innerText()).includes('z. Hd. Buchhaltung'));
      await p.reload(); await p.waitForTimeout(3000); await p.waitForSelector('#kcVerzehraufstellungBtn', { state: 'attached' });
      pr('Adresse übersteht den Neustart des PC-Managers', await p.evaluate(() => accounts.find((a) => a.id === 'ACC-STADTMARKETING').addressExtra) === 'z. Hd. Buchhaltung');

      // Abweichung: ein Tagesabschluss nennt weniger -> rot und deutlich
      await setzen();
      await p.evaluate(() => { try { managerUnlocked = true; } catch (e) { /* */ } document.querySelectorAll('dialog[open]').forEach((d) => d.close()); closings.find((x) => x.closingId === 'CL-KASSE-01-2026-12-10').accountBreakdown[0].amount = 210; KCVerzehraufstellung.oeffnen(); });
      await p.waitForTimeout(300);
      const ab = await p.evaluate(() => ({ status: document.getElementById('kcVzPruefung').dataset.status, klasse: document.getElementById('kcVzPruefung').className, text: document.getElementById('kcVzPruefung').textContent, farbe: getComputedStyle(document.getElementById('kcVzPruefung')).borderLeftColor }));
      pr('Abweichung zum Tagesabschluss sichtbar gemeldet (rot)', ab.status === 'abweichung' && ab.klasse.includes('abweichung') && ab.text.includes('Abweichung') && ab.text.includes('264,00 €') && ab.farbe === 'rgb(185, 28, 28)', `${ab.text} ${ab.farbe}`);
      // Zeitraum ohne Buchungen: Knopf gesperrt
      await p.fill('#kcVzVon', '2027-01-01'); await p.fill('#kcVzBis', '2027-01-31'); await p.dispatchEvent('#kcVzBis', 'change'); await p.waitForTimeout(200);
      pr('Zeitraum ohne Buchungen: „Als PDF speichern“ gesperrt', await p.locator('#kcVzDrucken').isDisabled());
      await p.click('#kcVzZeitraum');
      pr('Knopf „Veranstaltungszeitraum“ stellt 04.–13.12.2026 wieder ein', await p.inputValue('#kcVzVon') === '2026-12-04' && await p.inputValue('#kcVzBis') === '2026-12-13' && !(await p.locator('#kcVzDrucken').isDisabled()));
      pr('keine Skriptfehler', js.length === 0, js.join(' | '));
      await c.close();
    }
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nPASS verzehraufstellung-browser: Knopf, Auswahl, Prüfung, eine A4-Seite je Variante, Adresse am Konto');
  process.exit(f ? 1 : 0);
})();
