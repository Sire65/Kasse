// KC-FEIERABEND: Stand-PC vor dem Hauptschalter sauber herunterfahren.
// Kern (Prüfen, kurz warten, Windows-Abschaltung, Abbrechen, Protokoll), Sicherheitsnetz zur Uhrzeit
// (Markttag 06–06, Vorwarnung, „1 Stunde später“, einmal je Nacht, nicht nach spätem Einschalten),
// Weg Kasse -> Kassen-Dienst -> Manager-Dienst, Webserver nur vom PC selbst, Desktop-Knopf.
// Mit Test-Uhr und Test-Abschaltung: es wird NIE wirklich heruntergefahren.
// Aufruf: node tests/feierabend.test.cjs
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { fork, spawn } = require('child_process');
const B = path.join(__dirname, '..', 'markt-kasse-suite', 'backend-source');
const { Feierabend, VORLAUF_S } = require(path.join(B, 'feierabend.js'));
let fehler = 0; const ok = (b, t, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

function aufbau({ start = new Date(2026, 11, 5, 9, 0), offen = { 47401: 0 }, rueckstand = 0, einstellungen } = {}) {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-fa-'));
  if (einstellungen) fs.writeFileSync(path.join(ordner, 'feierabend-einstellungen.json'), JSON.stringify(einstellungen));
  const uhr = { t: start.getTime() };
  const welt = { offen: { ...offen }, rueckstand, abschaltungen: [], abbrueche: 0 };
  const fa = new Feierabend({
    datenOrdner: ordner, log: () => {}, jetzt: () => new Date(uhr.t),
    warten: async (ms) => { uhr.t += ms; await new Promise((r) => setImmediate(r)); },
    kassen: () => Object.keys(welt.offen).map((p, i) => ({ id: `KASSE-0${i + 1}`, name: `Kasse ${i + 1}`, port: Number(p) })),
    standBruecke: { status: () => ({ eingerichtet: true, verbunden: true, rueckstand: welt.rueckstand }) },
    holen: async (url) => { const port = Number(new URL(url).port); if (welt.offen[port] === null) throw new Error('ECONNREFUSED'); return { json: async () => ({ pending: welt.offen[port] }) }; },
    herunterfahren: (s, text) => welt.abschaltungen.push({ s, text }), abbrechenBefehl: () => { welt.abbrueche++; },
  });
  return { fa, uhr, welt, ordner, warteAblauf: async () => { await fa._ablauf; } };
}
const prot = (ordner) => fs.readFileSync(path.join(ordner, 'feierabend-protokoll.jsonl'), 'utf8').trim().split('\n').map((z) => JSON.parse(z));

(async () => {
  // ---------- 1. Alles übertragen: sofort herunterfahren ----------
  {
    const { fa, welt, ordner, warteAblauf } = aufbau();
    const p = await fa.pruefen();
    ok(p.allesUebertragen && p.punkte.every((x) => x.ok), 'Prüfen: alles übertragen', JSON.stringify(p.punkte));
    const st = await fa.starten({ von: 'kasse:KASSE-01' }); await warteAblauf();
    ok(st.plan && st.plan.von === 'kasse:KASSE-01', 'Starten liefert sofort den Plan (Tablet kann anzeigen)');
    ok(welt.abschaltungen.length === 1 && welt.abschaltungen[0].s === VORLAUF_S && /Hauptschalter/.test(welt.abschaltungen[0].text), 'Windows-Abschaltung mit 60 s Vorlauf, Text nennt den Hauptschalter');
    const s2 = fa.status();
    ok(s2.plan.phase === 'faehrt_herunter' && s2.plan.abschaltungUm, 'Status: „fährt herunter“ mit Uhrzeit');
    ok(fa.meldungen().some((m) => m.schluessel === 'feierabend-laeuft'), 'Meldung an Tablets/PC: „fährt gleich herunter“');
    const zweiter = await fa.starten({ von: 'pc-manager' });
    ok(welt.abschaltungen.length === 1 && zweiter.plan.von === 'kasse:KASSE-01', 'Zweimal drücken: nur eine Abschaltung');
    const pr = prot(ordner);
    ok(pr.some((z) => z.art === 'gestartet' && z.von === 'kasse:KASSE-01') && pr.some((z) => z.art === 'windows_abschaltung'), 'Protokoll: wer, wann, Abschaltung');
    ok(!fa.status().sicherheitsnetz.aktiv, 'Nach dem Feierabend greift das Sicherheitsnetz heute nicht mehr');
    fa.abbrechen({ von: 'pc-manager' });
    ok(welt.abbrueche === 1 && fa.status().plan === null, 'Abbrechen während der Minute: shutdown /a, Plan weg');
    ok(fa.status().sicherheitsnetz.aktiv, 'Nach Abbrechen ist das Sicherheitsnetz wieder scharf');
    fs.rmSync(ordner, { recursive: true, force: true });
  }

  // ---------- 2. Noch offen: wartet, dann trotzdem herunter ----------
  {
    const { fa, uhr, welt, ordner, warteAblauf } = aufbau({ offen: { 47401: 3, 47402: 0 }, rueckstand: 5 });
    const p = await fa.pruefen();
    ok(!p.allesUebertragen && p.kassenOffen === 3 && /3 Buchung/.test(p.punkte[0].text) && /5 Ereignis/.test(p.punkte[2].text), 'Prüfen: zeigt offene Buchungen und Rückstand nach Hause', JSON.stringify(p.punkte.map((x) => x.text)));
    const t0 = uhr.t;
    await fa.starten({ von: 'pc-manager' });
    ok(fa.status().plan.phase === 'wartet', 'Erst warten, solange noch übertragen wird');
    await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
    welt.offen[47401] = 0; welt.rueckstand = 0;
    await warteAblauf();
    ok(welt.abschaltungen.length === 1 && fa.status().plan.allesUebertragen === true && uhr.t - t0 < 120000, 'Sobald alles übertragen ist: herunterfahren (vor Ablauf der 2 Minuten)');
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  {
    const { fa, uhr, welt, ordner, warteAblauf } = aufbau({ offen: { 47401: null }, rueckstand: 2 });
    const t0 = uhr.t;
    await fa.starten({ von: 'desktop' }); await warteAblauf();
    ok(welt.abschaltungen.length === 1 && uhr.t - t0 >= 120000 && uhr.t - t0 <= 130000, 'Kein Internet/Kasse aus: höchstens 2 Minuten warten, dann trotzdem herunter (Daten bleiben auf dem PC)', `${(uhr.t - t0) / 1000}s`);
    ok(fa.status().plan.allesUebertragen === false && /Kassen-Dienst antwortet nicht/.test(fa.status().plan.punkte[0].text), 'Status sagt ehrlich: noch nicht alles übertragen');
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  {
    const { fa, welt, ordner } = aufbau({ offen: { 47401: 4 } });
    await fa.starten({ von: 'kasse:KASSE-01' });
    fa.abbrechen({ von: 'kasse:KASSE-01' });
    await fa._ablauf;
    ok(welt.abschaltungen.length === 0 && welt.abbrueche === 0 && fa.status().plan === null, 'Abbrechen während des Wartens: keine Abschaltung');
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  {
    const { fa, ordner } = aufbau();
    fa.herunterfahren = () => { throw new Error('Zugriff verweigert'); };
    await fa.starten({ von: 'pc-manager' }); await fa._ablauf;
    ok(fa.status().plan.phase === 'fehler' && /Zugriff verweigert/.test(fa.status().plan.fehler) && prot(ordner).some((z) => z.art === 'fehler'), 'Windows lehnt ab: Fehler sichtbar und im Protokoll');
    fs.rmSync(ordner, { recursive: true, force: true });
  }

  // ---------- 3. Sicherheitsnetz ----------
  {
    const { fa, uhr, welt, ordner, warteAblauf } = aufbau({ start: new Date(2026, 11, 5, 9, 0) });
    let s = fa.status();
    ok(s.sicherheitsnetz.aktiv && new Date(s.sicherheitsnetz.naechsteAbschaltung).getHours() === 23 && new Date(s.sicherheitsnetz.naechsteAbschaltung).getMinutes() === 30, 'Standard: Sicherheitsnetz 23:30 aktiv');
    uhr.t = new Date(2026, 11, 5, 23, 15).getTime();
    ok(!(await fa.tick()) && !fa.status().sicherheitsnetz.vorwarnung && !fa.meldungen().length, '23:15: noch nichts');
    uhr.t = new Date(2026, 11, 5, 23, 21).getTime();
    ok(fa.status().sicherheitsnetz.vorwarnung && fa.meldungen().some((m) => m.schluessel === 'feierabend-vorwarnung' && /23:30/.test(m.titel)), '23:21: Vorwarnung an Tablets/PC („fährt um 23:30 herunter“)');
    s = fa.verschieben({ von: 'kasse:KASSE-01' });
    ok(new Date(s.sicherheitsnetz.naechsteAbschaltung).getHours() === 0 && new Date(s.sicherheitsnetz.naechsteAbschaltung).getMinutes() === 30 && !s.sicherheitsnetz.vorwarnung, '„1 Stunde später“: neue Zeit 00:30, Warnung weg');
    uhr.t = new Date(2026, 11, 5, 23, 31).getTime();
    ok(!(await fa.tick()) && welt.abschaltungen.length === 0, '23:31: verschoben – läuft weiter');
    uhr.t = new Date(2026, 11, 6, 0, 31).getTime();
    ok(await fa.tick(), '00:31 (selber Markttag): Sicherheitsnetz löst aus');
    await warteAblauf();
    ok(welt.abschaltungen.length === 1 && fa.status().plan.von === 'sicherheitsnetz', 'Abschaltung vom Sicherheitsnetz');
    fa.abbrechen({ von: 'pc-manager' });
    s = fa.status();
    ok(s.sicherheitsnetz.aktiv && new Date(s.sicherheitsnetz.naechsteAbschaltung).getTime() === new Date(2026, 11, 6, 1, 31).getTime(), 'Sicherheitsnetz abgebrochen: greift 1 Stunde später erneut', s.sicherheitsnetz.naechsteAbschaltung);
    uhr.t = new Date(2026, 11, 6, 1, 32).getTime();
    ok(await fa.tick(), '…und löst dann wieder aus');
    await warteAblauf();
    uhr.t = new Date(2026, 11, 6, 2, 0).getTime(); fa.plan = null;
    ok(!(await fa.tick()), 'Nach erfolgter Abschaltung: nicht noch einmal in derselben Nacht');
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  {
    const { fa, uhr, ordner } = aufbau({ start: new Date(2026, 11, 6, 0, 10) });   // PC nachts eingeschaltet (z. B. Aufräumen)
    uhr.t = new Date(2026, 11, 6, 0, 20).getTime();
    ok(!(await fa.tick()) && !fa.status().sicherheitsnetz.aktiv, 'PC erst nach 23:30 eingeschaltet: wird nicht sofort wieder abgeschaltet');
    uhr.t = new Date(2026, 11, 6, 23, 31).getTime();
    ok(await fa.tick(), 'Am nächsten Markttag (23:30) greift es wieder');
    fs.rmSync(ordner, { recursive: true, force: true });
  }
  {
    const { fa, uhr, ordner } = aufbau({ einstellungen: { sicherheitsnetz: true, uhrzeit: '00:45' } });
    ok(new Date(fa.status().sicherheitsnetz.naechsteAbschaltung).getTime() === new Date(2026, 11, 6, 0, 45).getTime(), 'Uhrzeit 00:45 gilt für die Nacht nach dem Markttag');
    let f = null; try { fa.einstellungenSetzen({ uhrzeit: '25:00' }); } catch (e) { f = e; }
    ok(f && fa.einstellungen().uhrzeit === '00:45', 'Ungültige Uhrzeit wird abgelehnt');
    fa.einstellungenSetzen({ sicherheitsnetz: false, uhrzeit: '22:00' });
    uhr.t = new Date(2026, 11, 5, 22, 30).getTime();
    ok(fa.einstellungen().uhrzeit === '22:00' && !fa.status().sicherheitsnetz.aktiv && !(await fa.tick()), 'Sicherheitsnetz aus: nichts passiert');
    fs.rmSync(ordner, { recursive: true, force: true });
  }

  // ---------- 4. Weg Kasse -> Kassen-Dienst -> Manager-Dienst ----------
  {
    const { ManagerCompanion } = require(path.join(B, 'manager-companion', 'index.js'));
    const m = Object.create(ManagerCompanion.prototype);
    const antworten = []; m._json = (res, status, daten) => antworten.push({ status, daten });
    let authOk = false; m._authenticate = () => (authOk ? { ok: true, row: { device_instance_id: 'geraet-1' } } : { ok: false, error: 'invalid_credential' });
    const { fa, ordner } = aufbau();
    m.feierabend = fa;
    await m._feierabend({}, {}, { aktion: 'starten', registerId: 'KASSE-02' });
    ok(antworten[0].status === 401 && !fa.plan, 'Manager: ohne gekoppelte Kasse abgelehnt');
    authOk = true;
    await m._feierabend({}, {}, { aktion: 'pruefen', registerId: 'KASSE-02' });
    ok(antworten[1].status === 200 && antworten[1].daten.allesUebertragen === true, 'Manager: Prüfen für gekoppelte Kasse');
    await m._feierabend({}, {}, { aktion: 'starten', registerId: 'KASSE-02' }); await fa._ablauf;
    ok(antworten[2].status === 200 && fa.plan && fa.plan.von === 'kasse:KASSE-02', 'Manager: Kasse startet Feierabend, Protokoll nennt die Kasse');
    await m._feierabend({}, {}, { aktion: 'abbrechen', registerId: 'KASSE-02' });
    ok(antworten[3].status === 200 && !fa.plan, 'Manager: Kasse bricht ab');
    await m._feierabend({}, {}, { aktion: 'loeschen' });
    ok(antworten[4].status === 400, 'Manager: unbekannte Aktion abgelehnt', String(antworten[4].status));
    m.feierabend = null; await m._feierabend({}, {}, { aktion: 'status' });
    ok(antworten[5].status === 503, 'Manager ohne Feierabend-Funktion: 503');
    fs.rmSync(ordner, { recursive: true, force: true });

    const { DeviceCompanion } = require(path.join(B, 'device-companion', 'index.js'));
    const d = Object.create(DeviceCompanion.prototype);
    const gesendet = [];
    Object.defineProperty(d, 'pinned', { value: { credentialId: 'cred.geheim', fingerprint: 'fp' } });
    d.knownManagerHost = { host: '127.0.0.1', port: 47390 };
    d._request = async (ziel, methode, pfad, body, kopf, fp) => { gesendet.push({ methode, pfad, body, kopf, fp }); return { plan: null }; };
    const r = await d._feierabendAnManager('starten', 'KASSE-01');
    ok(r.ok && gesendet[0].pfad === '/api/v1/feierabend' && gesendet[0].kopf['X-KC-Credential'] === 'cred.geheim' && gesendet[0].fp === 'fp', 'Kassen-Dienst: gibt an den gekoppelten Manager weiter (mit Kopplung und Zertifikat)');
    ok((await d._feierabendAnManager('rm -rf', 'KASSE-01')).reason === 'aktion_unbekannt' && gesendet.length === 1, 'Kassen-Dienst: nur bekannte Aktionen');
    const d2 = Object.create(DeviceCompanion.prototype); Object.defineProperty(d2, 'pinned', { value: {} });
    ok((await d2._feierabendAnManager('starten', 'K')).reason === 'not_paired', 'Kassen-Dienst ohne Kopplung: „nicht gekoppelt“');
    const quelle = fs.readFileSync(path.join(B, 'device-companion', 'index.js'), 'utf8');
    // r143 (PRUEFUNG_FUENF H1): die Schlüssel-Prüfung sitzt im gemeinsamen Tor KassenHerkunft.kassenTor (manager-companion/herkunft.js)
    const posRoute = quelle.indexOf("'/kc-sync-feierabend'"), posToken = quelle.indexOf('KassenHerkunft.kassenTor(');
    const torH = require(path.join(B, 'manager-companion', 'herkunft.js')).kassenTor({ method: 'POST', headers: { 'content-type': 'application/json' }, socket: { remoteAddress: '192.168.1.50' } }, { schluesselOk: false });
    ok(posToken > 0 && posRoute > posToken && torH.ok === false && torH.fehler === 'kasse_token_required', 'Kassen-Dienst: Route liegt hinter der Schlüssel-Prüfung (fremde Geräte im WLAN abgewiesen)');
    ok(/pending: this\.pendingCount\(\)/.test(quelle), 'Kassen-Dienst: /kc-sync-status meldet offene Buchungen');
  }

  // ---------- 5. Webserver (PC-Manager) und Desktop-Knopf ----------
  {
    const { fa, ordner, welt } = aufbau();
    const port = await new Promise((r) => { const t = require('net').createServer(); t.listen(0, '127.0.0.1', () => { const p = t.address().port; t.close(() => r(p)); }); });
    const web = fork(path.join(B, 'serve-frontend.js'), ['--port', String(port), '--root', path.join(__dirname, '..')], { cwd: B, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: { ...process.env, KC_MODUS: 'stand' } });
    let bereit = false; web.stdout.on('data', (x) => { if (/läuft auf Port/.test(String(x))) bereit = true; });
    const vonListe = [];
    web.on('message', async (n) => {
      if (!n || n.art !== 'kassen-start') return;
      const a = (status, daten) => web.send({ art: 'kassen-start-antwort', anfrageId: n.anfrageId, status, daten });
      const d = n.daten || {}, von = d.von === 'desktop' ? 'desktop' : 'pc-manager';
      vonListe.push(n.aktion + ':' + von);
      if (n.aktion === 'feierabend-status') return a(200, { ...fa.status(), protokoll: fa.protokoll(10) });
      if (n.aktion === 'feierabend-pruefen') return a(200, await fa.pruefen());
      if (n.aktion === 'feierabend-starten') { const s = await fa.starten({ von }); await fa._ablauf; return a(200, { ...s, ...fa.status() }); }
      if (n.aktion === 'feierabend-abbrechen') return a(200, fa.abbrechen({ von }));
      if (n.aktion === 'feierabend-einstellungen') { try { return a(200, fa.einstellungenSetzen(d)); } catch (e) { return a(400, { fehler: e.message }); } }
      return a(404, {});
    });
    for (let i = 0; i < 100 && !bereit; i++) await new Promise((r) => setTimeout(r, 100));
    const anfrage = (pfad, methode, kopf = {}, koerper = '{}') => new Promise((res) => {
      const q = http.request({ host: '127.0.0.1', port, path: pfad, method: methode, headers: kopf }, (r) => { let t = ''; r.on('data', (c) => t += c); r.on('end', () => res({ status: r.statusCode, text: t })); });
      q.on('error', (e) => res({ status: 0, text: e.message })); if (methode === 'POST') q.end(koerper); else q.end();
    });
    if (bereit) {
      const s = await anfrage('/kc-kassen-start/feierabend-status', 'GET');
      ok(s.status === 200 && JSON.parse(s.text).sicherheitsnetz, 'Webserver: Status abrufbar');
      const ohne = await anfrage('/kc-kassen-start/feierabend-starten', 'POST', { 'Content-Type': 'application/json' });
      ok(ohne.status === 403 && !fa.plan, 'Webserver: ohne X-KC-Aktion kein Herunterfahren (fremde Webseite)', String(ohne.status));
      const fremd = await anfrage('/kc-kassen-start/feierabend-starten', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1', Origin: 'http://boese.example.com' });
      ok(fremd.status === 403 && !fa.plan, 'Webserver: fremde Herkunft abgelehnt');
      const e = await anfrage('/kc-kassen-start/feierabend-einstellungen', 'POST', { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' }, JSON.stringify({ sicherheitsnetz: true, uhrzeit: '22:45' }));
      ok(e.status === 200 && fa.einstellungen().uhrzeit === '22:45', 'Webserver: Sicherheitsnetz-Uhrzeit speichern');

      // Desktop-Knopf (wie Doppelklick auf „KC Feierabend“, mit --ja statt Enter)
      const knopf = await new Promise((res) => {
        const k = spawn(process.execPath, [path.join(__dirname, '..', 'starter', 'kc-feierabend-knopf.js'), '--port', String(port), '--ja', '--ohne-windows'], { stdio: ['ignore', 'pipe', 'pipe'] });
        let t = ''; k.stdout.on('data', (c) => t += c); k.stderr.on('data', (c) => t += c); k.on('exit', (code) => res({ code, t }));
      });
      ok(knopf.code === 0 && /fährt um \d\d:\d\d Uhr herunter/.test(knopf.t) && /Hauptschalter/.test(knopf.t), 'Desktop-Knopf: startet Feierabend und sagt, wann der Hauptschalter aus darf', knopf.t.split('\n').slice(-4).join(' / '));
      ok(fa.plan && fa.plan.von === 'desktop' && welt.abschaltungen.length === 1 && vonListe.includes('feierabend-starten:desktop'), 'Desktop-Knopf: im Protokoll als „Desktop“');
      web.kill();
    } else ok(false, 'Webserver gestartet');
    const knopfOhne = await new Promise((res) => {
      const k = spawn(process.execPath, [path.join(__dirname, '..', 'starter', 'kc-feierabend-knopf.js'), '--port', '1', '--ja', '--ohne-windows'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, KC_SYNC_WEBSERVER_PORT: '' } });
      let t = ''; k.stdout.on('data', (c) => t += c); k.on('exit', (code) => res({ code, t }));
    });
    ok(/läuft nicht/.test(knopfOhne.t) && /shutdown \/s \/t 60/.test(knopfOhne.t), 'Desktop-Knopf ohne laufenden Dienst: fährt trotzdem herunter', knopfOhne.t.slice(-120));
    fs.rmSync(ordner, { recursive: true, force: true });
  }

  // ---------- 6. Verdrahtung ----------
  const dienst = fs.readFileSync(path.join(B, 'run-manager-service.js'), 'utf8');
  ok(/new Feierabend\(/.test(dienst) && /mgr\.feierabend = feierabend/.test(dienst) && /feierabend\.start\(\)/.test(dienst) && /feierabend\.meldungen\(\)/.test(dienst), 'Manager-Dienst: Feierabend verdrahtet (Sicherheitsnetz läuft, Meldungen an Tablets)');
  ok(/\(stand\|router\|supabase\|feierabend\)-/.test(dienst), 'Manager-Dienst: Feierabend auch vor dem Kassenstart erreichbar');
  const paket = fs.readFileSync(path.join(__dirname, '..', 'starter', 'kc-paket.js'), 'utf8'), starter = fs.readFileSync(path.join(__dirname, '..', 'starter', 'kc-starter.js'), 'utf8');
  ok(/KC Feierabend\.lnk/.test(paket) && /feierabendVerknuepfung/.test(starter) && /o\.modus === 'stand'/.test(starter), 'Starter: Desktop-Verknüpfung „KC Feierabend“ am Stand-PC (auch nach Update)');
  ok(/kc-feierabend\.js/.test(fs.readFileSync(path.join(__dirname, '..', 'pos', 'index.html'), 'utf8')) && /kc-feierabend-manager\.js/.test(fs.readFileSync(path.join(__dirname, '..', 'pc-manager', 'index.html'), 'utf8')), 'Kasse und PC-Manager laden den Feierabend-Knopf');

  console.log(fehler ? `\n${fehler} FEHLER` : '\nFeierabend: alles bestanden'); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
