/* KC-KASSE-TESTS-PARALLEL: Der Ablauf „Kassen-Marktbetrieb“ ist auf mehrere gleichzeitige Jobs verteilt. Dieser Test achtet darauf,
   dass dabei kein Test verloren geht oder doppelt läuft. Aufruf: node tests/ci-aufteilung.test.cjs */
'use strict';
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), yml = fs.readFileSync(path.join(W, '.github/workflows/kassen-marktbetrieb.yml'), 'utf8');
let f = 0, n = 0; const pr = (name, liste) => { n++; if (liste.length) f++; console.log(`${liste.length ? 'FEHLER' : '  OK  '}  ${name}${liste.length ? '  [' + liste.join(', ') + ']' : ''}`); };
const zeilen = yml.split('\n').filter((z) => !/^\s*#/.test(z));
const laeufe = zeilen.map((z) => (z.match(/^\s+(?:run: )?node (tests\/\S+\.cjs)\s*$/) || [])[1]).filter(Boolean);
const listen = zeilen.filter((z) => /^\s+paths: \[/.test(z)).map((z) => [...z.matchAll(/'(tests\/[^'*]+\.cjs)'/g)].map((m) => m[1]));
const jobs = yml.slice(yml.indexOf('\njobs:')).split(/\n(?=  [a-z0-9-]+:)/).slice(1);
pr('Laufliste und zwei paths-Listen gefunden', laeufe.length > 200 && listen.length === 2 ? [] : [`${laeufe.length} Läufe, ${listen.length} Listen`]);
pr('kein Test steht doppelt in der Laufliste', laeufe.filter((t, i) => laeufe.indexOf(t) !== i));
pr('jeder Test der Laufliste ist als Datei vorhanden', laeufe.filter((t) => !fs.existsSync(path.join(W, t))));
pr('jeder Test aus den paths-Listen wird auch ausgeführt', [...new Set(listen.flat())].filter((t) => !laeufe.includes(t)));
pr('jeder Job hat eine Zeitgrenze von höchstens 30 Minuten', jobs.filter((j) => !(Number((j.match(/timeout-minutes: (\d+)/) || [])[1]) <= 30)).map((j) => j.trim().split(':')[0]));
pr('jeder Job reserviert zuerst die festen Test-Ports (KC-TEST-PORTS)', jobs.filter((j) => !/\n    steps:\n\s+- name: [^\n]*KC-TEST-PORTS[^\n]*\n\s+run: sudo sysctl -w net\.ipv4\.ip_local_reserved_ports=47000-47999\n/.test(j)).map((j) => j.trim().split(':')[0]));
console.log(f ? `\n${f} von ${n} Prüfungen FEHLGESCHLAGEN` : `\nALLES OK (${n} Prüfungen, ${laeufe.length} Tests in ${jobs.length} Jobs)`);
process.exit(f ? 1 : 0);
