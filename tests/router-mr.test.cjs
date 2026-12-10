// Router-Auslesen (TP-Link MR, verschlüsselte Oberfläche) gegen einen nachgebauten Router.
// Prüft den Ablauf getParm -> login -> Token -> cgi_gdpr -> logout und die Verschlüsselung.
// Ob die echte Firmware genau so antwortet, prüft erst KC_Router_Pruefen.cmd am Mini-PC.
// KC-ROUTER-JSON-FIRMWARE: beide Firmware-Arten - klassisch ('var ee=…', '$.ret=0;') und JSON
// ({"ee":…,"nn":…,"seq":…,"ret":0}, so am Stand-MR200 am 09.12.2026 gesehen). Signatur 'key=…&iv=…', RSA ohne Polsterung.
const http = require('http'), crypto = require('crypto'), path = require('path');
const { TpLinkMr, leseSchluessel, leseRet } = require(path.join(__dirname, '../markt-kasse-suite/backend-source/router-mr.js'));
let fehler = 0; const ok = (b, t, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 512 });
const jwk = publicKey.export({ format: 'jwk' });
const hex = (b64u) => Buffer.from(b64u, 'base64url').toString('hex');
const NN = hex(jwk.n), EE = hex(jwk.e).replace(/^0+/, '') || '1', SEQ = '458712345', PASS = 'Geheim-123';
let sitzung = null; const angefragt = []; let FIRMWARE = 'klassisch';
const ret = (n) => (FIRMWARE === 'json' ? JSON.stringify({ ret: n }) : `$.ret=${n};`);
function rsaAuf(signHex) {
  const block = NN.length; let t = '';
  if (signHex.length % block) throw new Error('Signaturlänge passt nicht zur Schlüssellänge');
  for (let i = 0; i < signHex.length; i += block) t += crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_NO_PADDING }, Buffer.from(signHex.slice(i, i + block), 'hex')).toString('utf8').replace(/\0+$/, '');
  return Object.fromEntries(new URLSearchParams(t));
}
const aes = (k, iv, b64) => { const d = crypto.createDecipheriv('aes-128-cbc', Buffer.from(k), Buffer.from(iv)); return Buffer.concat([d.update(Buffer.from(b64, 'base64')), d.final()]).toString('utf8'); };
const aesZu = (k, iv, t) => { const c = crypto.createCipheriv('aes-128-cbc', Buffer.from(k), Buffer.from(iv)); return Buffer.concat([c.update(t), c.final()]).toString('base64'); };
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

let STOERUNG = false;   // 10.12.2026: Stand-Router antwortete zeitweise mit HTTP 500
const server = http.createServer((req, res) => {
  const teile = []; req.on('data', (c) => teile.push(c)); req.on('end', () => {
    const url = new URL(req.url, 'http://x'); const body = Buffer.concat(teile).toString();
    angefragt.push(url.pathname);
    if (url.pathname === '/cgi/getParm' && STOERUNG) { res.statusCode = 500; return res.end('<html><head><title>500 Internal Server Error</title></head><body><center><h1>500 Internal Server Error</h1></center></body></html>'); }
    if (url.pathname === '/cgi/getParm') return res.end(FIRMWARE === 'json'
      ? JSON.stringify({ ee: EE, nn: NN, userSetting: 1, seq: SEQ, ret: 0 })
      : `var ee="${EE}";\nvar nn="${NN}";\nvar seq="${SEQ}";\n$.ret=0;`);
    if (url.pathname === '/cgi/login') {
      const s = rsaAuf(url.searchParams.get('sign')); const daten = url.searchParams.get('data');
      if (!s.key || !s.iv) return res.end(ret(71236));   // echte Firmware: unbekannte Signatur -> Fehler
      const klar = aes(s.key, s.iv, daten);
      const [benutzer, pw] = klar.split('\n');
      const pruef = s.h === md5(benutzer + pw) && Number(s.s) === Number(SEQ) + daten.length;
      if (!pruef || pw !== PASS) return res.end(ret(71233));
      sitzung = { k: s.key, iv: s.iv, hash: s.h, id: 'abc' }; res.setHeader('Set-Cookie', 'JSESSIONID=abc; Path=/'); return res.end(ret(0));
    }
    if (url.pathname === '/') return res.end(sitzung ? '<script>var token="tok-42";</script>' : '');
    if (url.pathname === '/cgi_gdpr') {
      if (!sitzung || req.headers.tokenid !== 'tok-42' || !/JSESSIONID=abc/.test(req.headers.cookie || '')) { res.statusCode = 403; return res.end('nein'); }
      const sign = (body.match(/sign=([0-9a-f]+)/) || [])[1], data = (body.match(/data=([^\r\n]+)/) || [])[1];
      const s = rsaAuf(sign); if (s.h !== sitzung.hash || Number(s.s) !== Number(SEQ) + data.length) { res.statusCode = 403; return res.end('sign'); }
      const anfrage = aes(sitzung.k, sitzung.iv, data);
      let antwort; const sk = sitzung;
      if (anfrage.includes('/cgi/logout')) { sitzung = null; antwort = FIRMWARE === 'json' ? '[cgi]0\r\n{"ret":0}[error]0\r\n' : '[cgi]0\r\n[error]0\r\n'; }
      else antwort = '[2,0,0,0,0,0]0\r\ndataLimit=0\r\nenablePaymentDay=0\r\ncurStatistics=1004000000\r\ntotalStatistics=1997000000\r\nenableDataLimit=1\r\nlimitation=100000000000\r\n[2,1,0,0,0,0]1\r\nsigLevel=3\r\n[2,1,0,0,0,0]2\r\nispName=o2 - de\r\n[error]0\r\n';
      return res.end(aesZu(sk.k, sk.iv, antwort));
    }
    res.statusCode = 404; res.end();
  });
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  // Port über eigene Anfrage-Funktion einspeisen (Produktivcode nutzt Port 80)
  const neu = (pw) => { const r = new TpLinkMr({ adresse: '127.0.0.1', passwort: pw });
    const echt = r._anfrage.bind(r);
    r._anfrage = (m, p, x) => { const h = http.request; http.request = (opt, cb) => h({ ...opt, port }, cb); try { return echt(m, p, x); } finally { http.request = h; } };
    return r; };
  for (const fw of ['klassisch', 'json']) {
  FIRMWARE = fw; sitzung = null; console.log(`-- Firmware: ${fw}`);
  const r = neu(PASS);
  await r.anmelden();
  ok(r.token === 'tok-42', 'Anmeldung: Token gelesen');
  const d = await r.datenverbrauch();
  ok(d.gesamtBytes === 1997000000, 'Gesamtverbrauch gelesen', d.gesamtBytes);
  ok(d.limitAktiv && d.limitBytes === 100000000000, 'Datenlimit gelesen');
  ok(d.anbieter === 'o2 - de' && d.signal === 3, 'Anbieter/Signal gelesen');
  await r.abmelden();
  ok(sitzung === null, 'Abgemeldet (Router für den Browser wieder frei)');
  let falsch = null; try { await neu('falsch').anmelden(); } catch (e) { falsch = e.message; }
  ok(/Passwort falsch/.test(falsch || ''), 'Falsches Passwort: klare Meldung', falsch);
  ok(!JSON.stringify(angefragt).includes(PASS), 'Passwort nie im Klartext in Adressen');
  }
  // Router gestört (HTTP 500 beim Schlüssel holen): klare, vorübergehende Meldung statt „anderes Router-Modell“
  STOERUNG = true; let st = null; try { await neu(PASS).anmelden(); } catch (e) { st = e; } STOERUNG = false;
  ok(st && st.voruebergehend === true && /Router gerade gestört/.test(st.message) && !/anderes Router-Modell/.test(st.message), 'HTTP 500: „Router gerade gestört“, vorübergehend markiert', st && st.message);
  ok(st && /nicht am Passwort/.test(st.message), 'HTTP 500: sagt, dass es nicht am Passwort liegt');
  let wieder = null; try { const r2 = neu(PASS); await r2.anmelden(); wieder = r2.token; await r2.abmelden(); } catch (e) { wieder = e.message; }
  ok(wieder === 'tok-42', 'Nach der Störung klappt die Anmeldung wieder', wieder);
  // Format-Erkennung einzeln (genau die Antwort vom Stand-MR200, gekürzt)
  const stand = leseSchluessel('{"ee":"010001","nn":"C6A259F18FDF8EDD85A798B28398B6ECE3A6F34639C98A94E4A0842DCB3962CCEC50307B314B7E41AE3C1E687A2DACF353","userSetting":1,"seq":"123","ret":0}');
  ok(stand && stand.ee === '010001' && stand.seq === '123', 'JSON-Antwort vom Stand-Router wird gelesen');
  ok(leseSchluessel('<html>Fehler</html>') === null, 'Unbekannte Antwort: kein Schlüssel');
  ok(leseRet('{"ret":71233}') === '71233' && leseRet('$.ret=0;') === '0' && leseRet('[cgi]0\r\n{"ret":0}[error]0') === '0', 'Rückgabecode in beiden Formaten');
  server.close();
  console.log(fehler ? `\n${fehler} FEHLER` : '\nRouter-Auslesen (nachgebaut): alles bestanden');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
