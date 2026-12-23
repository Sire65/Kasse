/* KC-PCM-DSFINVK im echten PC-Manager, ohne Netz: Einstellungen (Steuernummer, Anschrift) -> Menüpunkt
   „Finanzamt-Export (DSFinV-K)“ -> Daten prüfen -> ZIP speichern. Der Manager-Dienst wird nachgebaut (nur GET).
   Aufruf: node tests/dsfinvk-export-browser.test.cjs */
try { require.resolve('playwright'); } catch (e) { console.log('  ueberspringen: Playwright nicht installiert'); process.exit(0); }
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const F = require('./fixtures/dsfinvk-beispiel.js');
const W = path.join(__dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const KASSENSTAND = '0.31.3.6-r100-teststand', BONS = F.BONS.map((x) => ({ ...x, kasseBuild: KASSENSTAND }));
const zipNamen = (zip) => { const e = zip.length - 22, n = zip.readUInt16LE(e + 10); let o = zip.readUInt32LE(e + 16); const out = {}; for (let i = 0; i < n; i++) { const nl = zip.readUInt16LE(o + 28), name = zip.slice(o + 46, o + 46 + nl).toString('utf8'), g = zip.readUInt32LE(o + 24), l = zip.readUInt32LE(o + 42), start = l + 30 + zip.readUInt16LE(l + 26); out[name] = zip.slice(start, start + g).toString('utf8'); o += 46 + nl; } return out; };

(async () => {
  const PORT = Number(process.env.P || 8499); await new Promise((r) => s.listen(PORT, r));
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1500, height: 1100 }, acceptDownloads: true });
    let dienstDa = false; const dienstAufrufe = [];
    await c.route('**/*', (r) => {
      const url = r.request().url();
      if (url.startsWith('http://127.0.0.1:47392/verkaeufe-abholen')) {
        dienstAufrufe.push(r.request().method());
        if (!dienstDa) return r.abort();
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ verkaeufe: [...BONS, ...F.TRINKGELD.map((t) => ({ ...t, kcArt: 'trinkgeld' })), ...F.ENTNAHMEN.map((w) => ({ ...w, kcArt: 'entnahme' })), { kcArt: 'tse', id: 'tse:' + F.BONS[0].transactionId, transactionId: F.BONS[0].transactionId, signatur: 'SIG-1', signaturzaehler: 7, transaktionsnummer: 3, tseSeriennummer: 'SERIE-A' }, { kcArt: 'tse-stamm', id: 'tse-stamm:SERIE-A', tseSeriennummer: 'SERIE-A', zeitformat: 'unixTime' }], anzahl: 1, abgefragtUm: F.JETZT }) });
      }
      return url.startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort();
    });
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); const fragen = []; p.on('dialog', (d) => { fragen.push(d.message()); d.accept(); });
    await p.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`); await p.waitForTimeout(3000);
    await p.waitForSelector('#kcDsfPruefen', { state: 'attached' });
    // Der PC-Manager ist im Test gesperrt (Anmeldefenster liegt darüber) - darum wie in den anderen Tests direkt klicken.
    const klick = (id) => p.evaluate((i) => document.getElementById(i).click(), id);
    const zeige = (name) => p.evaluate((n) => { try { managerUnlocked = true; } catch (e) { /* */ } document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.dataset.viewPanel === n)); }, name);
    // Arbeitsstand: gekürzte Verkäufe wie im Speicher des PC-Managers, Abschlüsse, Artikel
    await p.evaluate(({ bons, abschluesse, artikel, trinkgeld, entnahmen }) => { sales = KCSalesImportCore.unpack(KCSalesImportCore.pack(bons.filter((x) => !x.training))); closings = abschluesse; articles = artikel; managerTips = trinkgeld; cashWithdrawals = entnahmen; }, { bons: BONS, abschluesse: F.ABSCHLUESSE, artikel: F.ARTIKEL, trinkgeld: F.TRINKGELD, entnahmen: F.ENTNAHMEN });

    console.log('— Einstellungen —');
    pr('Menüpunkt unter „Auswertung & Daten“', await p.evaluate(() => { const k = document.querySelector('[data-view="dsfinvk"]'); return !!k && k.closest('.nav-group').dataset.navGroup === 'data' && k.textContent.trim() === 'Finanzamt-Export (DSFinV-K)'; }));
    await zeige('settings');
    pr('Feld „Steuernummer“ steht in den Einstellungen und ist leer', await p.evaluate(() => { const e = document.getElementById('sTaxNumber'); return !!e && e.closest('label').textContent.trim().startsWith('Steuernummer') && e.value === '' && e.maxLength === 20 && !!e.closest('[data-view-panel]'); }));
    await p.evaluate(() => { const set = (id, v) => { document.getElementById(id).value = v; }; set('sTaxNumber', '  123/4567/8901<b>  '); set('sClubStreet', 'Marktplatz 1'); set('sClubZip', '12345'); set('sClubCity', 'Musterstadt'); document.getElementById('saveSettings').click(); });
    await p.waitForTimeout(300);
    const gespeichert = await p.evaluate(() => ({ jetzt: { t: settings.taxNumber, s: settings.clubStreet, z: settings.clubZip, o: settings.clubCity, v: settings.vatId }, dauerhaft: JSON.parse(localStorage.getItem('kcm_settings') || '{}').taxNumber, name: settings.clubName }));
    pr('Speichern: Steuernummer bereinigt übernommen und dauerhaft gespeichert', gespeichert.jetzt.t === '123/4567/8901b' && gespeichert.dauerhaft === '123/4567/8901b' && gespeichert.jetzt.s === 'Marktplatz 1' && gespeichert.jetzt.z === '12345' && gespeichert.jetzt.o === 'Musterstadt' && gespeichert.jetzt.v === '', JSON.stringify(gespeichert));
    await p.evaluate(() => { document.getElementById('sTaxNumber').value = '123/4567/8901'; document.getElementById('saveSettings').click(); });
    pr('Vereinsname und übrige Einstellungen bleiben erhalten', gespeichert.name === 'Köcheclub Werne' && await p.evaluate(() => Array.isArray(settings.operators) && settings.operators.length > 0 && settings.taxNumber === '123/4567/8901'));

    console.log('— Prüfung ohne Manager-Dienst (z. B. zu Hause) —');
    await zeige('dsfinvk'); await p.evaluate(() => document.querySelector('[data-view="dsfinvk"]').dispatchEvent(new Event('click')));
    const vor = await p.evaluate(() => ({ von: document.getElementById('kcDsfVon').value, bis: document.getElementById('kcDsfBis').value, knopf: document.getElementById('kcDsfExport').hidden, angaben: document.getElementById('kcDsfUnternehmen').textContent }));
    pr('Zeitraum vorbelegt (ohne Abschlüsse beim Start: Veranstaltungszeitraum)', /^\d{4}-\d\d-\d\d$/.test(vor.von) && /^\d{4}-\d\d-\d\d$/.test(vor.bis) && vor.von <= vor.bis, `${vor.von} – ${vor.bis}`);
    await p.evaluate(() => { document.getElementById('kcDsfVon').value = '2026-12-05'; document.getElementById('kcDsfBis').value = '2026-12-06'; });
    pr('Unternehmensangaben aus den Einstellungen sichtbar, Export-Knopf noch verborgen', vor.knopf === true && /Steuernummer: 123\/4567\/8901/.test(vor.angaben) && /Straße: Marktplatz 1/.test(vor.angaben) && /Name: Köcheclub Werne/.test(vor.angaben), vor.angaben);
    await klick('kcDsfPruefen'); await p.waitForSelector('.kc-dsf-status');
    const ohne = await p.evaluate(() => ({ status: document.querySelector('.kc-dsf-status').className, text: document.getElementById('kcDsfBericht').innerText, quelleWarn: document.querySelector('.kc-dsf-quelle').classList.contains('warn'), knopf: document.getElementById('kcDsfExport').textContent, verborgen: document.getElementById('kcDsfExport').hidden, codes: [...document.querySelectorAll('.kc-dsf-befunde li')].map((l) => l.dataset.code) }));
    pr('Dienst nicht erreichbar: Quelle „gekürzte Bons“ gelb, Bons als gekürzt gemeldet', ohne.quelleWarn && /Speicher des PC-Managers \(gekürzte Bons/.test(ohne.text) && ohne.codes.includes('BON-GEKUERZT'), ohne.codes.join());
    pr('Ergebnis rot „Unvollständig“, Knopf heißt „Unvollständig exportieren (ZIP)“', /fehler/.test(ohne.status) && /Unvollständig/.test(ohne.text) && ohne.knopf === 'Unvollständig exportieren (ZIP)' && ohne.verborgen === false, ohne.knopf);
    pr('Unternehmensangaben vollständig -> kein Befund dazu; TSE fehlt bleibt Fehler', !ohne.codes.includes('UNTERNEHMEN-UNVOLLSTAENDIG') && ohne.codes.includes('TSE-FEHLT'));

    console.log('— Prüfung mit Manager-Dienst (Stand-PC) —');
    dienstDa = true;
    await klick('kcDsfPruefen'); await p.waitForFunction(() => /vollständige Bons/.test(document.getElementById('kcDsfBericht').innerText));
    const mit = await p.evaluate(() => ({ text: document.getElementById('kcDsfBericht').innerText.replace(/\s+/g, ' '), quelleWarn: document.querySelector('.kc-dsf-quelle').classList.contains('warn'), codes: [...document.querySelectorAll('.kc-dsf-befunde li')].map((l) => l.dataset.code), zeilen: [...document.querySelectorAll('#kcDsfBericht tbody tr')].map((t) => t.innerText.replace(/\s+/g, ' ')), rot: [...document.querySelectorAll('#kcDsfBericht td.kc-dsf-rot')].map((t) => t.textContent) }));
    pr('Quelle „Manager-Dienst am Stand-PC (vollständige Bons)“', !mit.quelleWarn && /Manager-Dienst am Stand-PC \(vollständige Bons\)/.test(mit.text));
    // r129 (KC-MWST-PAKET): der Rabatt über 19 % und 7 % ist jetzt zwei Positionen (anteilig) statt einer „nicht ermittelbaren“.
    pr('3 Tagesabschlüsse · 16 Vorgänge (1 mit TSE-Signatur) · 32 Positionen · Bar 27,40 €', /3 Tagesabschlüsse · 16 Vorgänge \(1 mit TSE-Signatur\) · 32 Positionen · Umsatz ohne Pfand 60,80 €[^·]*· Bar 27,40 €/.test(mit.text), mit.text.slice(0, 260));
    pr('TSE-Stammdaten vom Dienst unvollständig: eigener Fehler im Bericht', /TSE-STAMMDATEN-FEHLEN|SERIE-A/.test(mit.text), '');
    pr('Befunde: TSE fehlt, Bon ohne Abschluss, Steuersatz, Zahlart, Bon-Anzahl', ['TSE-FEHLT', 'BELEG-OHNE-ABSCHLUSS', 'STEUERSATZ-UNBEKANNT', 'ZAHLART-UNBEKANNT', 'ABSCHLUSS-ANZAHL', 'STEUERSATZ-AUS-STAMMDATEN'].every((x) => mit.codes.includes(x)), mit.codes.join());
    pr('Tabelle der Abschlüsse, Abweichung bei Kasse 2 rot', mit.zeilen.length === 3 && /^Kasse 1 1 05\.12\.2026 14 12 \(12\)/.test(mit.zeilen[0]) && mit.rot.join() === '1 (2)', mit.zeilen.join(' | '));
    pr('Dienst nur gelesen (GET)', dienstAufrufe.length >= 2 && dienstAufrufe.every((m) => m === 'GET' || m === 'OPTIONS'), dienstAufrufe.join());

    console.log('— ZIP speichern —');
    const [dl] = await Promise.all([p.waitForEvent('download'), klick('kcDsfExport')]);
    const ziel = path.join(require('os').tmpdir(), `kc-dsfinvk-${process.pid}.zip`); await dl.saveAs(ziel);
    const inhalt = zipNamen(fs.readFileSync(ziel)); fs.unlinkSync(ziel);
    pr('Vor dem Speichern: Rückfrage „UNVOLLSTÄNDIG“', fragen.some((x) => /UNVOLLSTÄNDIG/.test(x) && /KC_Pruefbericht\.txt/.test(x)), fragen.join(' / ').slice(0, 120));
    pr('Dateiname mit Unternehmen und Zeitraum', dl.suggestedFilename() === 'DSFinV-K_Koecheclub-Werne_2026-12-05_bis_2026-12-06.zip', dl.suggestedFilename());
    pr('ZIP: 20 CSV, index.xml, DTD, Prüfbericht', Object.keys(inhalt).length === 23 && Object.keys(inhalt).filter((n) => n.endsWith('.csv')).length === 20 && !!inhalt['index.xml'] && !!inhalt['gdpdu-01-09-2004.dtd'] && /ERGEBNIS: UNVOLLSTÄNDIG/.test(inhalt['KC_Pruefbericht.txt']), Object.keys(inhalt).length);
    pr('Abschluss-Datei trägt Steuernummer und Anschrift aus den Einstellungen', inhalt['cashpointclosing.csv'].split('\r\n')[1].includes('"Köcheclub Werne";"Marktplatz 1";"12345";"Musterstadt";"DEU";"123/4567/8901"'), inhalt['cashpointclosing.csv'].split('\r\n')[1]);
    // r166 (KC-KASSE-BON-BUILD, N14): der Stand kommt vom Bon (Kasse beim Buchen), nicht mehr vom PC-Manager beim Export
    pr('Software-Stand der Kasse in Stamm_Kassen', inhalt['cashregister.csv'].split('\r\n')[1].includes(`"KC MarktKasse";"${KASSENSTAND}";"EUR"`), inhalt['cashregister.csv'].split('\r\n')[1]);
    await p.evaluate(() => { const e = document.getElementById('kcDsfVon'); e.value = '2026-12-06'; e.dispatchEvent(new Event('change')); });
    pr('Zeitraum geändert: Export-Knopf weg, bis neu geprüft ist', await p.evaluate(() => document.getElementById('kcDsfExport').hidden && /neu prüfen/.test(document.getElementById('kcDsfBericht').innerText)));
    pr('Keine JavaScript-Fehler', js.length === 0, js.join(' | ').slice(0, 300));
    if (process.env.BILD) { await p.evaluate(() => { const e = document.getElementById('kcDsfVon'); e.value = '2026-12-05'; }); await klick('kcDsfPruefen'); await p.waitForSelector('.kc-dsf-status'); await p.screenshot({ path: path.join(process.env.BILD, 'dsfinvk-export.png'), fullPage: false }); }
    await c.close();
  } finally { await b.close(); s.close(); }
  console.log(f ? `\n${f} FEHLER` : '\nAlles in Ordnung.');
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
