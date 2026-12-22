/* r168 KC-KASSE-ZETTEL-UNGUELTIG: Ein Tablet mit altem QR-Zettel darf die Ablehnung (403) lesen und sagt dann „QR-Zettel neu
   scannen“ statt „PC nicht erreichbar“. Der Schutz aus r143 (H1) bleibt: Die Anfrage bleibt abgelehnt, die Antwort enthält keine
   Daten, und „null“, fremde Seiten, Schreibzugriffe und Vorabfragen bekommen keine Freigabe.
   Aufruf: node tests/zettel-ungueltig.test.cjs */
'use strict';
const path = require('path'), http = require('http'), os = require('os');
const B = path.join(__dirname, '..', 'markt-kasse-suite/backend-source');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const H = require(path.join(B, 'manager-companion/herkunft.js'));
const EIGENE = { eigeneHosts: ['127.0.0.1', 'localhost', '192.168.1.5'] };
const tor = (origin, methode = 'GET', adresse = '192.168.1.20') => H.kassenTor({ method: methode, headers: origin === undefined ? {} : { origin }, socket: { remoteAddress: adresse } }, EIGENE);
const lesbar = (t) => t.ok === false && t.status === 403 && t.ablehnungLesbar === true;
const zu = (t) => t.ok === false && !t.ablehnungLesbar && !t.freigabe;

(async () => {
  pr('Tor: Kassenseite dieses PCs mit altem Schlüssel → 403, Ablehnung lesbar', lesbar(tor('http://192.168.1.5:8090')));
  for (const o of ['null', 'https://boese.example', 'http://192.168.1.77:8090', 'http://192.168.1.5.boese.example', 'http://127.0.0.1:8090', 'http://localhost', undefined])
    pr(`Tor: Herkunft ${o} aus dem Netz → 403, nicht lesbar`, zu(tor(o)));
  for (const m of ['POST', 'PUT', 'DELETE', 'OPTIONS']) pr(`Tor: ${m} der Kassenseite ohne gültigen Schlüssel → 403, nicht lesbar`, zu(tor('http://192.168.1.5:8090', m)));
  pr('Tor: fremde Seite im Browser des PCs selbst → 403, nicht lesbar (H1)', zu(tor('https://boese.example', 'GET', '127.0.0.1')));

  const lan = Object.values(os.networkInterfaces()).flat().find((e) => e && e.family === 'IPv4' && !e.internal && !e.address.startsWith('169.254.'));
  let DC = null; try { ({ DeviceCompanion: DC } = require(path.join(B, 'device-companion'))); } catch (e) { console.log('  Dienst-Teil übersprungen: ' + e.message.split('\n')[0]); }
  if (!lan && DC) console.log('  Dienst-Teil übersprungen: keine Netzwerkadresse');
  if (lan && DC) {
    const dev = new DC({ dbPath: ':memory:' });
    const PORT = await new Promise((r) => { const s = http.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
    const frage = (methode, pfad, kopf = {}) => new Promise((res) => {
      const r = http.request({ host: lan.address, localAddress: lan.address, port: PORT, path: pfad, method: methode, headers: kopf }, (a) => { let t = ''; a.on('data', (c) => { t += c; }); a.on('end', () => res({ status: a.statusCode, acao: a.headers['access-control-allow-origin'], vary: a.headers.vary, text: t })); });
      r.on('error', (e) => res({ status: 0, text: e.message })); r.end();
    });
    try {
      await dev.startLocalStatusServer(PORT, { bindAddress: '0.0.0.0' });
      const KASSE = `http://${lan.address}:8090`;
      for (const pfad of ['/kc-sync-status', '/kc-sync-my-connection-info', '/kc-sync-datenschluessel', '/kc-sync-master-data']) {
        const a = await frage('GET', pfad + '?token=alter-zettel', { Origin: KASSE });
        pr(`Dienst: ${pfad} mit altem Schlüssel → 403 lesbar, nur der feste Fehlertext`, a.status === 403 && a.acao === KASSE && a.vary === 'Origin' && a.text === '{"error":"kasse_token_required"}', JSON.stringify(a));
      }
      for (const o of ['null', 'https://boese.example']) {
        const a = await frage('GET', '/kc-sync-status?token=alter-zettel', { Origin: o });
        pr(`Dienst: Herkunft ${o} → 403 ohne Freigabe`, a.status === 403 && a.acao === undefined, JSON.stringify(a));
      }
      const v = await frage('OPTIONS', '/kc-sync-record-event?token=alter-zettel', { Origin: KASSE, 'Access-Control-Request-Method': 'POST' });
      pr('Dienst: Vorabfrage mit altem Schlüssel bekommt keine Freigabe', v.acao === undefined, JSON.stringify(v));
    } finally { try { dev._statusServer && dev._statusServer.close(); } catch (e) { /* */ } }
  }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`);
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
