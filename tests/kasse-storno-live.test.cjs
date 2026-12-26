'use strict';
// KC-KASSE-STORNO-LIVE: ein Storno erscheint sofort im Live-Verlauf (wie ein Verkauf), nur zur Anzeige.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
let ok = 0;
function check(name, fn) { fn(); ok++; console.log('ok - ' + name); }

for (const dir of ['pos', 'schulung/pos']) {
  const app = fs.readFileSync(path.join(root, dir, 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, dir, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(root, dir, 'service-worker.js'), 'utf8');
  const start = app.indexOf('async function reverseCompletedTransaction(');   // r142 (G8): enthält jetzt Sperre + kcStornoBuchen
  const ende = app.indexOf('\nfunction requestCompletedReversal(', start);
  const fn = app.slice(start, ende);
  check(dir + ': Storno-Funktion gefunden', () => assert.ok(start > 0 && ende > start));
  check(dir + ': zuverlässige Meldung bleibt (kcSicherMelden)', () => assert.ok(fn.includes('if(!original.training)still("Nachreichen",()=>kcSicherMelden(rec));')   /* r140 E3: geschützt, bricht den Storno nicht mehr ab */));
  const zeile = fn.split('\n').find(l => l.includes('KCSyncLiveEvent.send("sale"'));
  check(dir + ': Live-Meldung vorhanden', () => assert.ok(zeile));
  check(dir + ': Live-Meldung erst nach dem Speichern', () => assert.ok(fn.indexOf('saveTransactions(rows)') < 0 && fn.includes('STORE_SALES,rows,{verbindlich:true});') && fn.indexOf(zeile) > fn.indexOf('await window.KCTransactionStore.replaceAll(window.KCTransactionStore.STORE_SALES,rows,{verbindlich:true});') && fn.indexOf(zeile) < fn.indexOf('return rec;')));
  check(dir + ': keine Schulungs-Stornos, Fehler abgefangen', () => assert.ok(/try\{if\(!original\.training&&window\.KCSyncLiveEvent\)/.test(zeile) && /catch\(err\)/.test(zeile)));
  check(dir + ': nicht abgewartet', () => assert.ok(!/await[^;]*KCSyncLiveEvent/.test(zeile)));
  check(dir + ': neue Fassung geladen', () => assert.ok(html.includes("'app.js?build=0.31.3.6-r187-schulung-sendet-nicht'") && sw.includes('"./app.js?build=0.31.3.6-r187-schulung-sendet-nicht"')));

  // Verhalten der eingefügten Zeile mit nachgebauter Umgebung
  const lauf = (training, sendWirft) => {
    const gesendet = [];
    const window = { KCSyncLiveEvent: { send: (t, p) => { if (sendWirft) throw new Error('x'); gesendet.push([t, p]); } } };
    const console = { error: () => {} };
    const original = { training };
    const rec = { registerId: 'k2', registerName: 'Kasse 2', operator: 'A', bon: '2607', method: 'bar', due: -11, originalBon: '2598', time: 't',
      items: [{ qty: -1 }, { qty: 1, discountLine: true }] };
    new Function('window', 'console', 'original', 'rec', zeile)(window, console, original, rec);
    return gesendet;
  };
  check(dir + ': meldet Storno mit negativem Betrag und Ursprungsbon', () => {
    const g = lauf(false, false);
    assert.strictEqual(g.length, 1);
    assert.strictEqual(g[0][0], 'sale');
    assert.deepStrictEqual(g[0][1], { registerId: 'k2', registerName: 'Kasse 2', operator: 'A', bon: '2607', type: 'reversal', method: 'bar', due: -11, originalBon: '2598', itemCount: 1, time: 't' });
  });
  check(dir + ': Schulung meldet nichts', () => assert.strictEqual(lauf(true, false).length, 0));
  check(dir + ': Fehler beim Senden stört den Storno nicht', () => assert.doesNotThrow(() => lauf(false, true)));
}
const mon = fs.readFileSync(path.join(root, 'pc-manager/kc-live-monitor.js'), 'utf8');
check('PC-Manager zeigt negativen Betrag als Storno', () => assert.ok(mon.includes("const isStorno = p.isPayout || (typeof p.due === 'number' && p.due < 0);")));
console.log(ok + ' Prüfungen grün');
