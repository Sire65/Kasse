// KC-STAND-BRUECKE-WAECHTER (12.12.2026): Am 12.12. sendete der Mini-PC von 17:51 bis 21:45 Uhr nichts nach Hause –
// ohne jede Meldung. Die Sendeschleife hing in einer Runde fest. Dieser Test prüft:
//  1. lokal() antwortet auch dann, wenn der lokale Dienst nach den Kopfzeilen stockt (vorher: für immer offen).
//  2. Eine zu lange Runde wird vom Wächter abgebrochen, mit sichtbarem Kasten; die nächste Runde läuft normal.
//  3. Eine abgebrochene Runde schreibt nichts mehr fest, wenn sie später doch noch fertig wird.
//  4. Ist die Schleife beendet, startet der Wächter sie neu.
//  5. status().haengt + PC-Manager zeigt „hängt“ rot statt „verbunden“ (Regel 11).
// Aufruf: node tests/stand-bruecke-waechter.test.cjs
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { StandBruecke, lokal, HAENGT_NACH_MS } = require('../markt-kasse-suite/backend-source/stand-bruecke.js');
let fehler = 0; const ok = (b, t, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

function neueBruecke(opt = {}) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-waechter-'));
  fs.writeFileSync(path.join(ordner, 'stand-zugang.json'), JSON.stringify({ url: 'http://127.0.0.1:1', publishableKey: 'x'.repeat(24),
    standId: '00000000-0000-0000-0000-000000000001', geheimnis: 'a'.repeat(64), name: 'Test' }));
  const logs = [], fehlerLogs = [];
  const b = new StandBruecke({ manager: {}, datenOrdner: ordner, log: (t) => logs.push(String(t)), fehlerLog: (t) => fehlerLogs.push(String(t)),
    mitLeitung: false, takt: 20, ruheTakt: 20, leitungsRuheTakt: 20, ...opt });
  return { b, logs, fehlerLogs };
}

(async () => {
  // 1. lokal(): Kopfzeilen kommen, dann Stillstand
  const srv = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write('{"teil":'); /* stockt */ });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const t0 = Date.now();
  const r = await lokal(port, 'GET', '/haengt', undefined, 400);
  const dauer = Date.now() - t0;
  ok(r.status === 0 && r.fehler, 'lokal(): stockende Antwort endet mit Fehler statt ewig zu hängen', JSON.stringify(r));
  ok(dauer < 2000, 'lokal(): spätestens nach der Frist zurück', `${dauer} ms`);
  srv.closeAllConnections && srv.closeAllConnections(); srv.close();
  const tot = await lokal(1, 'GET', '/x', undefined, 2000);
  ok(tot.status === 0, 'lokal(): Dienst nicht erreichbar -> Fehler (wie bisher)');

  // 2.+3. Runde hängt -> Wächter bricht ab, sichtbarer Kasten, nächste Runde ok, alte Runde schreibt nichts fest
  {
    const { b, fehlerLogs, logs } = neueBruecke({ rundenFrist: 150, waechterTakt: 0 });
    let aufrufe = 0, festgeschrieben = 0;
    b._runde = async function (nr) {
      aufrufe++;
      if (aufrufe === 1) { await warte(400); this._nochAktuell(nr); festgeschrieben++; return { ok: true }; }
      this._nochAktuell(nr); return { ok: true };
    };
    b.start();
    await warte(700);
    b.stop();
    const kasten = fehlerLogs.join('\n');
    ok(/Senden hing/.test(kasten), 'Wächter: hängende Runde -> sichtbarer Kasten im schwarzen Fenster', kasten.slice(0, 120));
    ok(aufrufe >= 2, 'Wächter: danach läuft die nächste Runde', `Runden: ${aufrufe}`);
    ok(b.zustand.verbunden === true && logs.some((l) => /Verbindung nach Hause: OK/.test(l)), 'Wächter: danach wieder „verbunden“');
    ok(festgeschrieben === 0, 'Abgebrochene Runde schreibt nichts mehr fest (keine Doppel-Ausführung)');
    ok(!!b.zustand.letzterHaenger, 'Zeitpunkt des Hängers wird gemerkt');
  }

  // 4. Schleife beendet -> Wächter startet neu
  {
    const { b, logs } = neueBruecke({ waechterTakt: 50 });
    let runden = 0;
    b._runde = async () => { runden++; return { ok: true }; };
    b._schleife = async function () { runden++; throw new Error('kaputt'); };
    b.start();
    await warte(30);
    delete b._schleife; // ab jetzt die echte Schleife
    await warte(200);
    b.stop();
    ok(logs.some((l) => /Wächter: Senden nach Hause war angehalten/.test(l)), 'Wächter: beendete Schleife wird neu gestartet');
    ok(runden >= 2, 'Wächter: danach wird wieder gesendet', `Runden: ${runden}`);
  }

  // 5. status().haengt
  {
    const { b } = neueBruecke({ waechterTakt: 0 });
    b._runde = () => new Promise(() => {}); // hängt, Wächter-Frist sehr lang
    b.rundenFrist = 10 * 60000;
    b.start();
    await warte(20);
    ok(b.status().haengt === false, 'status: frisch gestartet -> hängt nicht');
    b.zustand.letzterVersuch = new Date(Date.now() - HAENGT_NACH_MS - 1000).toISOString();
    ok(b.status().haengt === true, 'status: seit über 3 Min. kein Sendeversuch -> haengt');
    b.stop();
    ok(b.status().haengt === false, 'status: absichtlich gestoppt -> kein Alarm');
  }

  // 5b. PC-Manager: rot „hängt“ statt grün „verbunden“
  const code = fs.readFileSync(path.join(__dirname, '../pc-manager/kc-stand-bruecke-manager.js'), 'utf8');
  const window = {}; const document = { readyState: 'loading', addEventListener() {}, getElementById() { return null; } };
  vm.runInNewContext(code, { window, document, fetch: async () => ({}), setInterval() {}, setTimeout() {}, console });
  const html = window.KCStandBrueckeManager.standStatusHtml;
  const h = html({ standName: 'Weihnachtsmarkt', verbunden: true, haengt: true, letzterVersuch: '2026-12-12T16:51:53.000Z', letzterErfolg: '2026-12-12T16:51:53.000Z' });
  ok(/hängt – wird neu angestoßen/.test(h) && !/>verbunden</.test(h), 'PC-Manager: „hängt“ rot, nie „verbunden“');
  ok(/Seit \d\d:\d\d Uhr wurde nichts mehr nach Hause gesendet/.test(h) && /KC Kasse starten/.test(h), 'PC-Manager: seit wann + was tun');
  const g = html({ standName: 'Weihnachtsmarkt', verbunden: true, haengt: false });
  ok(/>verbunden</.test(g) && !/hängt/.test(g), 'PC-Manager: normal -> „verbunden“ wie bisher');
  ok(fs.readFileSync(path.join(__dirname, '../pc-manager/index.html'), 'utf8').includes('kc-stand-bruecke-manager.js?build=1.3.1'), 'PC-Manager lädt die neue Fassung (build 1.3.1)');

  console.log(fehler ? `\n${fehler} FEHLER` : '\nStand-Brücke-Wächter: alles bestanden'); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
