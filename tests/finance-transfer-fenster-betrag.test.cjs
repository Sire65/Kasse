// KC-KASSE-FINANCE-FENSTER-BETRAG: Das Uebernahme-Fenster der Kasse zeigt bei einer geteilten
// Geldkassette (scope=split) den Anteil DIESER Kasse - nicht 0,00 EUR.
// Befund 08.12.2026: Fenster zeigte 0,00 EUR, gebucht und im X-Bon standen korrekt 520 EUR.
// Ursache: die Anzeige las global.state; die Kasse deklariert state lexikalisch (const state),
// daher undefined. Buchung nutzte aktuelleKasse() und war richtig.
'use strict';
const path = require('path'), fs = require('fs');
const W = path.join(__dirname, '..');
let fehler = 0;
const pruefe = (name, ok, info) => { console.log(`${ok ? 'OK  ' : 'FEHLER'} ${name}${ok ? '' : '  ' + (info || '')}`); if (!ok) fehler++; };

for (const base of ['pos', 'schulung/pos']) {
  const js = fs.readFileSync(path.join(W, base, 'kc-finance-transfer-kasse.js'), 'utf8');
  pruefe(`${base}: Fenster nutzt aktuelleKasse() fuer den Betrag`, js.includes('geld(betragFuerKasse(payload, aktuelleKasse(payload)))'));
  pruefe(`${base}: kein global.state mehr in der Betragsanzeige`, !/betragFuerKasse\(payload, global\.state/.test(js));
  const html = fs.readFileSync(path.join(W, base, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(W, base, 'service-worker.js'), 'utf8');
  pruefe(`${base}: Build 1.2.1 geladen und vorgehalten`, html.includes('kc-finance-transfer-kasse.js?build=1.3.0') && sw.includes('./kc-finance-transfer-kasse.js?build=1.3.0'));
}

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  Browserteil uebersprungen: Playwright nicht installiert'); return ende(); }
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const skript = fs.readFileSync(path.join(W, 'pos', 'kc-finance-transfer-kasse.js'), 'utf8');
    const heute = new Date().toISOString().slice(0, 10);
    const payload = { format: 'KC_CASH_TRANSFER', scope: 'split', type: 'opening', registerIds: ['KASSE-01', 'KASSE-02'], total: 100,
      effectiveDate: heute, looseBreakdown: { '10': 10 }, coinRolls: { '1': { rolls: 1, coinsPerRoll: 20 } },
      split: { lose: { '10': 4 }, rollen: { '1': 0 }, ersteKasse: 'KASSE-01' } };
    for (const [kasse, erwartet] of [['KASSE-01', '40,00'], ['KASSE-02', '80,00']]) {
      const page = await browser.newPage();
      await page.route('http://kasse.test/**', (r) => r.request().url().endsWith('/kc-sync-finance-transfer')
        ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ pending: { transferId: 'T1', payload } }) })
        : r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
      await page.goto('http://kasse.test/');
      // wie app.js: lexikalisch deklariert, NICHT window.state
      await page.addScriptTag({ content: `const state={master:{registerId:${JSON.stringify(kasse)}},cart:[]};
        window.localBusinessDate=()=>${JSON.stringify(heute)};
        window.KCSyncConnection={buildUrl:(p)=>'http://kasse.test'+p,config:{}};` });
      await page.addScriptTag({ content: skript });
      await page.evaluate(() => window.KCFinanceTransferKasse.pruefeAufUebergabe());
      const text = await page.locator('#kcFinanceTransferOverlay').innerText({ timeout: 3000 }).catch(() => '');
      pruefe(`${kasse}: Fenster zeigt Anteil ${erwartet} €`, text.includes(erwartet + ' €') || text.includes(erwartet + ' €'), JSON.stringify(text.slice(0, 200)));
      pruefe(`${kasse}: Fenster zeigt nicht 0,00 €`, !/(^|[^0-9])0,00\s€/.test(text), JSON.stringify(text.slice(0, 200)));
      pruefe(`${kasse}: Fenster nennt die Kasse`, text.includes(kasse));
      await page.close();
    }
  } finally { await browser.close(); }
  ende();
})().catch((e) => { console.error(e); process.exit(1); });

function ende() { console.log(fehler ? `\n${fehler} Fehler` : '\nalle Pruefungen bestanden'); process.exit(fehler ? 1 : 0); }
