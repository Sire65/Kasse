// KC-PCM-ROUTER-STOERUNG (10.12.2026): Antwortet der Stand-Router zeitweise mit „500“, zeigt der PC-Manager
// nicht mehr „anderes Router-Modell“ in Rot, sondern orange „Router gerade gestört (seit …)“ mit dem letzten
// guten Wert und dessen Uhrzeit (Regel 11: veraltete Werte sichtbar markiert). Dauerhafte Fehler bleiben rot.
// Aufruf: node tests/router-stoerung-anzeige.test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
let fehler = 0; const ok = (b, t, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const code = fs.readFileSync(path.join(__dirname, '../pc-manager/kc-stand-bruecke-manager.js'), 'utf8');
const window = {}; const document = { readyState: 'loading', addEventListener() {}, getElementById() { return null; } };
vm.runInNewContext(code, { window, document, fetch: async () => ({}), setInterval() {}, setTimeout() {}, console });
const v = window.KCStandBrueckeManager.verbrauchHtml;
const basis = { gesamtBytes: 7804048398, volumenGB: 100, anbieter: 'o2', zeit: '2026-12-10T17:13:41.419Z' };
const st = v({ ...basis, fehler: 'Router gerade gestört (Schlüssel: Antwort 500) – liegt am Router, nicht am Passwort.', stoerung: true, fehlerSeit: '2026-12-10T17:28:00.000Z' });
ok(/Router gerade gestört/.test(st) && /#b45309/.test(st) && !/#b42318;margin-top/.test(st), 'Störung: orange „Router gerade gestört“, nicht rot');
ok(/seit \d\d:\d\d Uhr/.test(st) && /letzte erfolgreich gelesene \(\d\d:\d\d Uhr\)/.test(st), 'Störung: „seit“ und Uhrzeit des letzten guten Werts sichtbar');
ok(/7,27 GB von 100 GB/.test(st), 'Störung: letzter guter Wert bleibt sichtbar', (st.match(/4G-Verbrauch: [^<]*/) || [])[0]);
ok(/abmelden/.test(st) && /aus- und einschalten/.test(st), 'Störung: Hilfe (Router-Seite abmelden / neu starten)');
ok(!/anderes Router-Modell/.test(st), 'Störung: keine irreführende Modell-Meldung');
const rot = v({ ...basis, fehler: 'Anmeldung am Router abgelehnt: Passwort falsch', stoerung: false });
ok(/#b42318;margin-top/.test(rot) && /Router zuletzt nicht lesbar: Anmeldung am Router abgelehnt: Passwort falsch/.test(rot), 'Dauerhafter Fehler (Passwort falsch) bleibt rot wie bisher');
const alt = v({ ...basis, fehler: 'irgendwas' });
ok(/#b42318;margin-top/.test(alt), 'Alter Stand ohne „stoerung“-Feld: Anzeige wie bisher (rot)');
const gut = v(basis);
ok(!/gestört|nicht lesbar/.test(gut), 'Ohne Fehler: keine Meldung');
ok(fs.readFileSync(path.join(__dirname, '../pc-manager/index.html'), 'utf8').includes('kc-stand-bruecke-manager.js?build=1.3.0'), 'PC-Manager lädt die neue Fassung (build 1.3.0)');
console.log(fehler ? `\n${fehler} FEHLER` : '\nRouter-Störung im PC-Manager: alles bestanden'); process.exit(fehler ? 1 : 0);
