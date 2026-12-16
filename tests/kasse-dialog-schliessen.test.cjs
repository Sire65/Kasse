'use strict';
// KC-KASSE-DIALOG-SCHLIESSEN: × / Abbrechen / Schließen schließen jedes Kassenfenster,
// auch wenn Pflichtfelder leer sind; Speichern-Knöpfe prüfen weiterhin.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
let ok = 0;
function check(name, fn) { fn(); ok++; console.log('ok - ' + name); }

for (const dir of ['pos', 'schulung/pos']) {
  const html = fs.readFileSync(path.join(root, dir, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, dir, 'kc-dialog-schliessen.js'), 'utf8');
  const sw = fs.readFileSync(path.join(root, dir, 'service-worker.js'), 'utf8');
  check(dir + ': Baustein eingebunden', () => assert.ok(html.includes('<script src="kc-dialog-schliessen.js?build=1.0.0" defer></script>')));
  check(dir + ': Baustein im Offline-Speicher', () => assert.ok(sw.includes('"./kc-dialog-schliessen.js?build=1.0.0"')));
  check(dir + ': Baustein identisch zur Kasse', () => assert.strictEqual(js, fs.readFileSync(path.join(root, 'pos/kc-dialog-schliessen.js'), 'utf8')));

  const forms = [...html.matchAll(/<form[^>]*method="dialog"[^>]*>([\s\S]*?)<\/form>/g)].map(m => m[1]);
  check(dir + ': Fenster gefunden', () => assert.ok(forms.length > 20));
  let schliess = 0, speichern = 0;
  for (const f of forms) {
    for (const b of f.match(/<button\b[^>]*>/g) || []) {
      if (/type="button"/.test(b)) continue;
      const istSchliess = /value="(close|cancel)"/.test(b) || /class="[^"]*\bicon-close\b/.test(b);
      if (istSchliess) { schliess++; assert.ok(/formnovalidate/.test(b), dir + ': ohne formnovalidate: ' + b); }
      else if (/formnovalidate/.test(b)) assert.fail(dir + ': Speichern-Knopf darf nicht ohne Prüfung absenden: ' + b);
      else speichern++;
    }
  }
  check(dir + ': alle Schließen-Knöpfe ohne Pflichtfeld-Prüfung (' + schliess + ')', () => assert.ok(schliess > 30));
  check(dir + ': Speichern-Knöpfe prüfen weiter (' + speichern + ')', () => assert.ok(speichern >= 3));
  check(dir + ': Konten & Rechnungen × schließt', () => {
    const m = html.match(/<dialog id="accountControlDialog">[\s\S]*?<\/dialog>/);
    assert.ok(m && /required/.test(m[0]));
    assert.ok(/<button value="close" class="icon-close" formnovalidate>×<\/button>/.test(m[0]));
  });
}

// Logik des Bausteins (auch für später erzeugte Fenster)
const api = require(path.join(root, 'pos/kc-dialog-schliessen.js'));
function knopf(attr, method) {
  const a = Object.assign({}, attr);
  return { tagName: 'BUTTON', className: a.class || '', form: method === null ? null : { getAttribute: () => method || 'dialog' },
    getAttribute: k => (k in a ? a[k] : null) };
}
check('BUILD 1.0.0', () => assert.strictEqual(api.BUILD, '1.0.0'));
check('× erkannt', () => assert.ok(api.istSchliessKnopf(knopf({ value: 'close', class: 'icon-close' }))));
check('Abbrechen erkannt', () => assert.ok(api.istSchliessKnopf(knopf({ value: 'cancel' }))));
check('Speichern nicht betroffen', () => assert.ok(!api.istSchliessKnopf(knopf({ value: 'save' }))));
check('type=button nicht betroffen', () => assert.ok(!api.istSchliessKnopf(knopf({ value: 'close', type: 'button' }))));
check('normale Formulare nicht betroffen', () => assert.ok(!api.istSchliessKnopf(knopf({ value: 'close' }, 'post'))));
check('ohne Formular nicht betroffen', () => assert.ok(!api.istSchliessKnopf(knopf({ value: 'close' }, null))));
console.log(ok + ' Prüfungen grün');
