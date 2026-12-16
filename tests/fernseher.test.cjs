/* KS-05 – Fernseher am Stand: Präsentation startet von selbst, „An den Fernseher senden“, Störungen auf den Tablets.
 *   A  Bausteine (Windows nachgestellt): Fernseher an HDMI + Monitor an VGA -> Präsentation auf dem Fernseher;
 *      nur ein Bildschirm -> PC-Manager nicht davor; Edge fehlt -> Meldung mit Lösung; Absturz -> Neustart;
 *      bewusst geschlossen -> bleibt zu.
 *   B  Echter Start: TV-Player im Fernsehmodus ohne Paket (eingebaute Präsentation, keine Bedienleiste),
 *      „📺 An den Fernseher senden“ im PC-Manager -> Fernseher zeigt sie, Änderung ohne Neustart,
 *      Sicherheit (Paket nur am PC selbst), Störung am PC -> Hinweis mit Lösung auf dem Tablet.
 */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), net = require('net');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const WURZEL = path.join(__dirname, '..');
const BACKEND = path.join(WURZEL, 'markt-kasse-suite', 'backend-source');
const { Fernseher } = require(path.join(BACKEND, 'fernseher.js'));
let ok = 0, rot = 0;
const p = (n, b, z = '') => { b ? ok++ : rot++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '   [' + String(z).slice(0, 180) + ']' : ''}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const ARBEIT = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-fernseher-'));
const einst = (o) => { const f = path.join(ARBEIT, `e${Math.random().toString(36).slice(2)}.json`); fs.writeFileSync(f, JSON.stringify({ fernseher: o })); return f; };
const MONITOR = { name: '\\\\.\\DISPLAY1', x: 0, y: 0, breite: 1280, hoehe: 1024, haupt: true };
const TV = { name: '\\\\.\\DISPLAY2', x: 1280, y: 0, breite: 1920, hoehe: 1080, haupt: false };

function nachbauStarter() {
  const aufrufe = [];
  const starter = (exe, args) => { const k = new EventEmitter(); k.kill = () => k.emit('exit', 0); aufrufe.push({ exe, args, kind: k }); return k; };
  return { starter, aufrufe };
}

(async () => {
  // ================= A: Bausteine =================
  console.log('-- A: Bausteine --');
  {
    const s = nachbauStarter(); const log = [];
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true, bildschirm: 'auto' }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32',
      bildschirmeErmitteln: () => [MONITOR, TV], browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x), fehlerLog: (x) => log.push(x) });
    const r = f.start();
    const a = s.aufrufe[0] && s.aufrufe[0].args;
    p('A: Fernseher + Monitor: Edge startet im Kiosk-Vollbild mit der Präsentation', r.gestartet && a.includes('--kiosk') && a.includes('http://127.0.0.1:8090/tv-player/fernseher.html?spar=1') && a.includes('--edge-kiosk-type=fullscreen'));
    p('A: … auf dem Fernseher (nicht Hauptanzeige), nicht auf dem Monitor', a.includes('--window-position=1300,20'), a.find((x) => x.startsWith('--window-position')));
    p('A: … ohne Erststart-Dialoge (keine Suchmaschinen-Auswahl chrome://settings/search, kein Standardbrowser-Hinweis)', ['--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen'].every((x) => a.includes(x)));
    p('A: … mit eigenem Browser-Profil im Datenordner (Einstellungen greifen sicher)', a.some((x) => x === `--user-data-dir=${path.join(ARBEIT, 'fernseher-browser')}`));
    p('A: zwei Bildschirme -> PC-Manager darf normal geöffnet werden', r.einBildschirm === false && log.some((x) => /PC-Manager und dieses Fenster bleiben auf der Hauptanzeige/.test(x)));
    f._startZeit = Date.now() - 60000;   // läuft schon eine Weile, dann vom Nutzer geschlossen
    s.aufrufe[0].kind.emit('exit', 0);
    await warte(50);
    p('A: Fernsehbild bewusst geschlossen -> bleibt zu, mit Hinweis wie man es wieder öffnet', s.aufrufe.length === 1 && log.some((x) => /wurde geschlossen\. Wieder öffnen/.test(x)));
    p('A: „An den Fernseher senden“ öffnet ein geschlossenes Fernsehbild wieder', f.sicherstellen() === true && s.aufrufe.length === 2);
    s.aufrufe[1].kind.emit('exit', 1);
    p('A: Absturz -> Meldung „wird in 10 s neu gestartet“', log.some((x) => /unerwartet beendet \(Code 1\) – wird in 10 s neu gestartet/.test(x)));
    await warte(10300);
    p('A: … und nach 10 s läuft der Browser wieder', s.aufrufe.length === 3);
    f.stop();
  }
  {
    // 24.11.2026: Fernseher aus -> Präsentation NIE auf dem kleinen Monitor; startet von selbst, wenn der Fernseher kommt
    const s = nachbauStarter(); const log = []; let schirme = [MONITOR];
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', wachTakt: 100,
      bildschirmeErmitteln: () => schirme, browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x), fehlerLog: (x) => log.push(x) });
    const r = f.start();
    p('A: Fernseher aus (nur kleiner Monitor): Präsentation startet NICHT', !r.gestartet && r.wartet && s.aufrufe.length === 0 && log.some((x) => /Fernseher nicht erkannt.*wartet/.test(x)));
    schirme = [MONITOR, TV]; await warte(250);
    p('A: Fernseher eingeschaltet: Präsentation startet von selbst auf dem Fernseher', s.aufrufe.length === 1 && s.aufrufe[0].args.includes('--window-position=1300,20') && log.some((x) => /Fernseher erkannt – Präsentation startet/.test(x)));
    // 25.11.2026: kurze Aussetzer und gescheiterte Abfragen schließen die Präsentation nicht (Protokoll am Stand: 20-s-Wechsel)
    schirme = []; await warte(450);
    p('A: Bildschirm-Abfrage gescheitert (0 Bildschirme): Präsentation läuft weiter', f.status().laeuft === true && s.aufrufe.length === 1);
    schirme = [MONITOR]; await warte(150); schirme = [MONITOR, TV]; await warte(250);
    p('A: kurzer Aussetzer (Fernseher 1× nicht gemeldet): Präsentation läuft weiter, kein Neustart', f.status().laeuft === true && s.aufrufe.length === 1 && !log.some((x) => /Fernseher ist aus/.test(x)));
    schirme = [MONITOR]; await warte(450);
    p('A: Fernseher ausgeschaltet (3× hintereinander nicht da): Präsentation wird geschlossen (nicht auf den Monitor geschoben)', f.status().laeuft === false && log.some((x) => /Fernseher ist aus \(Windows meldet 1 Bildschirm, 3× hintereinander\) – Präsentation geschlossen/.test(x)));
    await warte(250);
    p('A: … und startet nicht als „Absturz“ neu', s.aufrufe.length === 1 && !log.some((x) => /unerwartet beendet/.test(x)));
    schirme = [MONITOR, TV]; await warte(250);
    p('A: Fernseher wieder an: Präsentation kommt zurück', s.aufrufe.length === 2 && f.status().laeuft === true);
    f.stop();
  }
  {
    const s = nachbauStarter(); const log = [];
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', wachTakt: 100,
      bildschirmeErmitteln: () => { throw new Error('PowerShell weg'); }, browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x) });
    const r = f.start(); await warte(250);
    p('A: Bildschirme nicht erkennbar: Präsentation wartet (lieber gar nicht als auf dem Monitor)', !r.gestartet && s.aufrufe.length === 0);
    f.stop();
  }
  {
    const s = nachbauStarter(); const log = [];
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true, einBildschirm: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32',
      bildschirmeErmitteln: () => [TV], browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x) });
    const r = f.start();
    p('A: „einBildschirm“: true -> Präsentation auf dem einzigen Bildschirm, PC-Manager nicht davor', r.gestartet && r.einBildschirm && log.some((x) => /PC-Manager wird nicht davor geöffnet/.test(x)));
    f.stop();
  }
  {
    // KC-TV-NUR-MONITOR-WARTET (13.12.2026): „einBildschirm“ gesetzt, Fernseher abends vom Strom – morgens nur der kleine
    // Monitor: Präsentation wartet, PC-Manager öffnet sich; Fernseher an -> Präsentation dort. Gilt auch nach Neustart.
    const ORDNER = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-fernseher-merk-'));
    const datei = einst({ aktiv: true, einBildschirm: true });
    const s = nachbauStarter(); const log = []; let schirme = [MONITOR, TV];
    const f = new Fernseher({ einstellungsDatei: datei, datenOrdner: ORDNER, webserverPort: 8090, plattform: 'win32', wachTakt: 100,
      bildschirmeErmitteln: () => schirme, browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x), fehlerLog: (x) => log.push(x) });
    f.start();
    const merk = JSON.parse(fs.readFileSync(path.join(ORDNER, 'fernseher-bildschirme.json'), 'utf8'));
    p('A: Fernseher + Monitor gesehen -> beide gemerkt (überstehen Neustart)', merk.tv.breite === 1920 && merk.monitor.breite === 1280, JSON.stringify(merk));
    schirme = [MONITOR]; await warte(450);
    p('A: einBildschirm + Fernseher vom Strom (nur Monitor): laufende Präsentation wird geschlossen', f.status().laeuft === false && s.aufrufe.length === 1);
    f.stop();
    // Neustart des Mini-PCs mit nur dem kleinen Monitor (Fall vom 13.12.)
    const s2 = nachbauStarter(); const log2 = []; let schirme2 = [MONITOR];
    const f2 = new Fernseher({ einstellungsDatei: datei, datenOrdner: ORDNER, webserverPort: 8090, plattform: 'win32', wachTakt: 100,
      bildschirmeErmitteln: () => schirme2, browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s2.starter, log: (x) => log2.push(x), fehlerLog: (x) => log2.push(x) });
    const r2 = f2.start();
    p('A: Neustart nur mit kleinem Monitor: Präsentation wartet, PC-Manager darf aufgehen', !r2.gestartet && r2.wartet && s2.aufrufe.length === 0 && log2.some((x) => /Nur der kleine Monitor ist da.*PC-Manager öffnet sich/.test(x)));
    schirme2 = [MONITOR, TV]; await warte(250);
    p('A: … Fernseher bekommt Strom: Präsentation startet von selbst auf dem Fernseher', s2.aufrufe.length === 1 && s2.aufrufe[0].args.includes('--window-position=1300,20'));
    f2.stop();
    // Nur-Fernseher-Stand (nie zwei Bildschirme gesehen) bleibt wie bisher
    const s3 = nachbauStarter();
    const f3 = new Fernseher({ einstellungsDatei: datei, datenOrdner: fs.mkdtempSync(path.join(os.tmpdir(), 'kc-fernseher-nurtv-')), webserverPort: 8090, plattform: 'win32',
      bildschirmeErmitteln: () => [TV], browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s3.starter, log: () => {} });
    const r3 = f3.start();
    p('A: Stand mit NUR Fernseher (einBildschirm): Präsentation läuft weiter wie bisher', r3.gestartet && r3.einBildschirm && s3.aufrufe.length === 1);
    f3.stop();
  }
  {
    // 26.11.2026: Fernseher kurz aus/an – Windows schiebt die Präsentation auf den Monitor -> zurückholen
    const s = nachbauStarter(); const log = []; let fenster = { l: 1280, t: 0, r: 3200, b: 1080 };
    const liste = () => { const l = [MONITOR, TV]; l.fenster = fenster; return l; };
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', wachTakt: 100,
      bildschirmeErmitteln: liste, browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x), fehlerLog: (x) => log.push(x) });
    f.start(); await warte(250);
    p('A: Präsentation auf dem Fernseher: bleibt in Ruhe', s.aufrufe.length === 1 && !log.some((x) => /zurückgeholt/.test(x)));
    fenster = { l: 0, t: 0, r: 1280, b: 1024 }; await warte(250);
    p('A: Präsentation auf dem Monitor gelandet: wird geschlossen und zurückgeholt', log.some((x) => /stand nicht auf dem Fernseher.*zurückgeholt/.test(x)));
    fenster = { l: 1280, t: 0, r: 3200, b: 1080 }; await warte(2600);
    p('A: … und startet neu auf dem Fernseher (nicht als „vom Nutzer geschlossen“)', s.aufrufe.length === 2 && s.aufrufe[1].args.includes('--window-position=1300,20') && !log.some((x) => /wurde geschlossen\. Wieder öffnen/.test(x)), `${s.aufrufe.length} Starts`);
    f.stop();
  }
  {
    // Dauer-PowerShell: liefert Bildschirme + Fensterlage über eine Zeile „KCJSON…“
    const { PowerShellDauer, PS_INIT } = require(path.join(BACKEND, 'fernseher.js'));
    const geschrieben = []; let kind;
    const starter = () => { kind = new EventEmitter(); kind.stdin = { write: (x) => { geschrieben.push(x); if (/^KcPruefe/.test(x)) setTimeout(() => kind.stdout.emit('data', 'xyz\r\nKCJSON{"schirme":[{"name":"D1","x":0,"y":0,"breite":10,"hoehe":10,"haupt":true}],"fenster":{"l":1,"t":2,"r":3,"b":4}}\r\n'), 5); }, on() {} };
      kind.stdout = new EventEmitter(); kind.stdout.setEncoding = () => {}; kind.kill = () => kind.emit('exit', 0); return kind; };
    const ps = new PowerShellDauer(starter);
    const r1 = await ps.frage(4711); const r2 = await ps.frage(0);
    p('A: Dauer-PowerShell: einmal gestartet, je Prüfung nur eine Zeile, Antwort mit Bildschirmen und Fensterlage', r1 && r1.fenster.l === 1 && r1.schirme[0].name === 'D1' && r2 && geschrieben[0] === PS_INIT + '\r\n' && geschrieben.filter((x) => /^KcPruefe/.test(x)).length === 2 && geschrieben[1] === 'KcPruefe 4711\r\n');
    p('A: Dauer-PowerShell: Fensterlage per Windows-Funktion, Fenster über Prozess oder Titel „KC Fernseher“', /GetWindowRect/.test(PS_INIT) && /MainWindowTitle -like '\*KC Fernseher\*'/.test(PS_INIT));
    p('A: Dauer-PowerShell hält Bildschirm und PC wach, solange die Präsentation läuft (kein „Kein Signal“ nach Stunden)', /SetThreadExecutionState\(uint f\)/.test(PS_INIT) && /if \(\$kid -gt 0\) \{ \[void\]\[KcFen\]::SetThreadExecutionState\(3\) \}/.test(PS_INIT));
    { const html = fs.readFileSync(path.join(__dirname, '..', 'tv-player', 'fernseher.html'), 'utf8');
      p('A: fernseher.html erneuert die Bildschirm-Wachsperre bei Freigabe und jede Minute', /addEventListener\('release'/.test(html) && /setInterval\(wachHalten, 60000\)/.test(html)); }
    ps.stop();
  }
  {
    // 26.11.2026 Eventualitäten: Fernseher wird Hauptanzeige / Nummern wechseln; Edge schließt sofort; Schleifen-Bremse
    const { waehleBildschirm } = require(path.join(BACKEND, 'fernseher.js'));
    const tvHaupt = { ...TV, name: '\\\\.\\DISPLAY3', haupt: true }, monNeben = { ...MONITOR, haupt: false };
    p('A: Fernseher ist Hauptanzeige geworden: Präsentation trotzdem auf dem Fernseher (größter Bildschirm)', waehleBildschirm([monNeben, tvHaupt], 'auto') === tvHaupt);
    {
      const fb = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', wachTakt: 100000,
        bildschirmeErmitteln: () => [monNeben, tvHaupt], browserFinden: () => 'C:\\Edge\\msedge.exe', starter: nachbauStarter().starter, log: () => {} });
      fb.start();
      p('A: PC-Manager öffnet auf dem Bildschirm OHNE Präsentation (auch wenn der Fernseher Hauptanzeige ist)', fb.bedienBildschirm() === monNeben);
      fb.stop();
    }
    p('A: gleich große Bildschirme: der, der nicht Hauptanzeige ist', waehleBildschirm([{ ...TV, haupt: true, name: 'A' }, { ...TV, x: 1920, haupt: false, name: 'B' }], 'auto').name === 'B');
    const s = nachbauStarter(); const log = [];
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', wachTakt: 100000,
      bildschirmeErmitteln: () => [MONITOR, TV], browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter, log: (x) => log.push(x), fehlerLog: (x) => log.push(x) });
    f.start(); s.aufrufe[0].kind.emit('exit', 0);
    p('A: Edge schließt sofort nach dem Start (alter Rest): kein „vom Nutzer geschlossen“, neuer Versuch', log.some((x) => /sofort wieder geschlossen.*neuer Versuch in 10 s/.test(x)) && !log.some((x) => /wurde geschlossen\. Wieder öffnen/.test(x)));
    await warte(10300);
    p('A: … und nach 10 s läuft die Präsentation wieder', s.aufrufe.length === 2 && f.status().laeuft === true);
    for (let i = 0; i < 7; i++) { f._startZeit = Date.now() - 60000; f.zustand.laeuft = true; f._kind = s.aufrufe[s.aufrufe.length - 1].kind; f._zurueckHolen('Test'); f._absichtlichZu = false; f._danachStarten = false; }
    p('A: Schleifen-Bremse: höchstens 6× je Stunde zurückholen, dann Hinweis mit Lösung', (f.zustand.zurueckgeholt || 0) === 6 && log.some((x) => /6× zurückgeholt.*Hauptanzeige festlegen/.test(x)));
    f.stop();
  }
  {
    // Sparmodus (25.11.2026): Standard an, abschaltbar; Hülle schaltet Dauer-Effekte ab und drosselt die Laufschrift
    const an = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090 });
    const aus = new Fernseher({ einstellungsDatei: einst({ aktiv: true, sparmodus: false, rand: 3 }), datenOrdner: ARBEIT, webserverPort: 8090 });
    p('A: Sparmodus ist Standard (?spar=1), „sparmodus“: false schaltet ihn ab', /\?spar=1$/.test(an.url) && /\?rand=3$/.test(aus.url), `${an.url} | ${aus.url}`);
    const huelle = fs.readFileSync(path.join(WURZEL, 'tv-player', 'fernseher.html'), 'utf8');
    p('A: Sparmodus: Dauer-Effekte aus (Schnee, Funken, Feuerwerk …), Laufschrift bleibt', /var SPAR = q\.get\('spar'\) === '1'/.test(huelle) && /\{animation:none!important\}/.test(huelle) && /ticker\|lauf/.test(huelle) && /\.tvFx,\.tvFireworkBurst/.test(huelle));
    p('A: Sparmodus: Laufschrift mit 20 Schritten je Sekunde statt 60 Bildern', /dauer \/ 1000 \* 20/.test(huelle) && /updateTiming\(\{ easing: 'steps\('/.test(huelle));
  }
  {
    const s = nachbauStarter();
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true, bildschirm: 1 }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32',
      bildschirmeErmitteln: () => [MONITOR, TV], browserFinden: () => 'C:\\Edge\\msedge.exe', starter: s.starter });
    f.start();
    p('A: Bildschirm fest einstellbar („bildschirm“: 1)', s.aufrufe[0].args.includes('--window-position=20,20'));
    f.stop();
  }
  {
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: true }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', bildschirmeErmitteln: () => [TV], browserFinden: () => null });
    const r = f.start();
    p('A: Edge fehlt -> Meldung mit Ursache und Lösung (inkl. Adresse zum Öffnen von Hand)', !r.gestartet && r.meldung && r.meldung.loesung.some((x) => /tv-player\/fernseher\.html/.test(x)));
  }
  {
    const s = nachbauStarter();
    const f = new Fernseher({ einstellungsDatei: einst({ aktiv: false }), datenOrdner: ARBEIT, webserverPort: 8090, plattform: 'win32', starter: s.starter });
    p('A: „aktiv“: false -> kein Fernseher-Start', !f.start().gestartet && s.aufrufe.length === 0);
  }

  // ===== A2: eingebaute Präsentation „Version A“ (Umfragesieger Weihnachtsmarkt 2026) =====
  {
    const anzeige = fs.readFileSync(path.join(WURZEL, 'tv-player', 'fernseher.html'), 'utf8');
    const datei = path.join(WURZEL, 'tv-player', 'weihnachtsmarkt-2026-version-a.html');
    p('A2: Fernseher nimmt Version A als eingebaute Präsentation', anzeige.includes("'weihnachtsmarkt-2026-version-a.html'") && anzeige.includes("zeige(VERSION_A + '?fernseher=1', 'version-a')"));
    p('A2: Fernseher blendet Bedienleiste, Umfrage-Knopf und Build-Hinweis aus', /#tvControls,#tvBigDone,#kcBuildLabel\{display:none!important\}/.test(anzeige));
    p('A2: Version-A-Datei liegt im TV-Player', fs.existsSync(datei));
    if (fs.existsSync(datei)) {
      const a = fs.readFileSync(datei, 'utf8');
      p('A2: Version A hält am Fernseher auf der Schlussfolie nicht an', !a.includes('if(isLast&&playing)tvTogglePause();'));
      p('A2: Version A kennt den Fernsehmodus (?fernseher=1)', a.includes('window.KC_FERNSEHMODUS=/[?&]fernseher=1(&|$)/.test(location.search)') && a.includes('id="kcBuildLabel"'));
      p('A2: am Fernseher keine gespeicherte Designer-Präsentation statt Version A', a.indexOf("k==='fs3.kcTvPresentation'?null") > -1 && a.indexOf("k==='fs3.kcTvPresentation'?null") < a.indexOf("localStorage.getItem('fs3.kcTvPresentation')"));
      p('A2: Endversion: Preislisten mit Allergenen und Pfandregel, kein Umfrage-Knopf mehr', a.includes('"originalRole":"kcPreise"') && a.includes('Pfand: 2,00 € je Glas') && !a.includes('abstimmung.html?seen=A') && a.includes('Endversion · '));
      p('A2: Wetter: Regenwahrscheinlichkeit, alle 30 Minuten neu, Ausfall behält letzte Daten', a.includes('precipitation_probability_max&timezone') && a.includes('loadWeather();setInterval(loadWeather,1800000);') && a.includes('if(weather.today&&weather.today.rain)return;'));
      p('A2: Wetterfolien zeigen echte Werte statt Platzhalter', a.includes('{{weather.today.temp}}') && a.includes('{{weather.day4.minmax}}') && !a.includes('Wetterlage wird aktualisiert') && a.includes('Daten: Open-Meteo.com'));
      p('A2: Rezeptfolie zeigt das Kassenfoto vom Eierlikörpunsch', a.includes('"name": "Foto Eierlikörpunsch"') || a.includes('"name":"Foto Eierlikörpunsch"'));
      const projekt = JSON.parse(a.slice(a.indexOf('window.KC_DESIGNER_MARKET_PRESENTATION=') + 39, a.indexOf('};', a.indexOf('window.KC_DESIGNER_MARKET_PRESENTATION=')) + 1).replace(/\bB\[(\d+)\]/g, '0'));
      const mitglieder = projekt.slides.filter((s) => s.memberMeta);
      const sichtbar = mitglieder.filter((s) => s.rotation && s.rotation.enabled !== false).map((s) => s.memberMeta.name);
      // 25.11.2026: Klaus (zugestimmt), Reinhilde, Marianne und Karla mit Spruch dazu
      p('A2: Endversion: nur Mitglieder mit Zustimmung sichtbar (Steven Linley nicht; Klaus, Reinhilde, Marianne, Karla seit 25.11.)', sichtbar.length === 13 && !sichtbar.includes('Steven Linley')
        && ['Klaus Zander', 'Reinhilde Eggenstein', 'Marianne Bierkämper', 'Karla Kazik'].every((n) => sichtbar.includes(n)), sichtbar.join(', '));
      const sprueche = mitglieder.filter((s) => s.rotation && s.rotation.enabled !== false).map((s) => (s.items.find((i) => i.originalRole === 'memberQuote') || {}).text);
      p('A2: jeder sichtbare Spruch nur einmal vergeben', sprueche.every(Boolean) && new Set(sprueche).size === sprueche.length);
      // 25.11.2026: Speisenfolien „Lust auf …?“ – links mit, rechts ohne, Preise aus der Kasse, Hinweis Serviervorschlag
      const speisen = ['Lust auf Grünkohl?', 'Lust auf Sauerkraut?', 'Lust auf Kartoffeln?'].map((n) => projekt.slides.find((s) => s.name === n));
      const texte = (s) => s.items.filter((i) => i.type === 'text').map((i) => i.text);
      p('A2: Speisenfolien Grünkohl, Sauerkraut, Kartoffeln mit zwei Fotos, Preisen der Kasse und „Serviervorschlag“',
        speisen.every((s) => s && s.rotation.enabled !== false && s.items.filter((i) => i.type === 'image' && /^data:image\//.test(i.src)).length === 2 && texte(s).includes('Serviervorschlag'))
        && ['Grünkohl mit Mettendchen', '7,00 €', 'Grünkohl', '5,50 €'].every((t) => texte(speisen[0]).includes(t))
        && ['Sauerkrauteintopf mit Mettendchen', '7,00 €', 'Sauerkrauteintopf', '5,50 €'].every((t) => texte(speisen[1]).includes(t))
        && ['Kartoffeln mit Heringsstipp', '4,50 €', 'Kartoffeln mit Kartoffelcreme', '3,50 €'].every((t) => texte(speisen[2]).includes(t)),
        speisen.map((s) => s ? texte(s).join('/') : '–').join(' | '));
      const deckt = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      p('A2: Speisenfolien: „Serviervorschlag“ überdeckt weder Preisschild noch Namen oder Foto',
        speisen.every((s) => { const h = s && s.items.find((i) => i.text === 'Serviervorschlag'); return h && !s.items.some((i) => i !== h && i.type !== 'ticker' && i.originalRole !== 'title' && deckt(h, i)); }));
      // 25.11.2026: Laufschrift höher (nicht zu nah am unteren TV-Rand), nichts ragt in sie hinein
      const tickerAlle = projekt.slides.flatMap((s) => s.items.filter((i) => i.type === 'ticker'));
      p('A2: Laufschrift auf allen Folien höher (y=652, unten 28 px Rand), kein Inhalt ragt hinein',
        tickerAlle.length > 0 && tickerAlle.every((i) => i.y === 652 && i.y + i.h <= 692)
        && projekt.slides.every((s) => s.items.every((i) => i.type === 'ticker' || i.y >= 652 || i.y + i.h <= 644)));
      p('A2: Speisenfolien: beide Fotos gleich breit und unten auf einer Linie', speisen.every((s) => { const f = s && s.items.filter((i) => i.type === 'image');
        return f && f.length === 2 && f[0].w === f[1].w && f[0].y + f[0].h === f[1].y + f[1].h; }));
      // 25.11.2026: Durchgänge – mit der Auswahllogik der Präsentation selbst (cycleQueue) über einen ganzen Umlauf geprüft
      {
        const qi = a.indexOf('function cycleQueue('), qj = a.indexOf('function loadCycle(');
        const cycleQueue = new Function('project', 'location', 'localStorage', 'return (' + a.slice(qi, qj) + ')')(projekt, { search: '' }, { getItem: () => null });
        const N = projekt.playback.cycles, zaehl = {}; let ok = N > 0, wetterTakt = true;
        const speiseFolge = ['Lust auf Grünkohl?', 'Lust auf Sauerkraut?', 'Lust auf Kartoffeln?'];
        for (let n = 1; n <= N; n++) {
          const q = cycleQueue(n).map((k) => projekt.slides[k]);
          const sp = q.filter((x) => /^Lust auf/.test(x.name)).map((x) => x.name);
          if (sp.length !== 1 || sp[0] !== speiseFolge[(n - 1) % 3]) ok = false;
          if (q.some((x) => x.name === 'Wetteraussichten') !== (n % 2 === 1)) wetterTakt = false;
          const m = q.filter((x) => x.memberMeta); if (m.length !== 2) ok = false;
          m.forEach((x) => { zaehl[x.memberMeta.name] = (zaehl[x.memberMeta.name] || 0) + 1; });
        }
        const werte = Object.values(zaehl);
        p('A2: Durchgänge: je genau eine Speisenfolie (Grünkohl, Sauerkraut, Kartoffeln im Wechsel) und 2 Mitglieder', ok && N % 6 === 0, `Umlauf ${N}`);
        p('A2: Durchgänge: Wetteraussichten nur in jedem zweiten Durchgang, auch über den Neustart hinweg', wetterTakt && N % 2 === 0);
        p('A2: Durchgänge: alle sichtbaren Mitglieder im Umlauf gleich oft', werte.length === 13 && werte.every((w) => w === werte[0]), JSON.stringify(zaehl));
        // 25.11.2026: wechselnde Sprüche – erster Auftritt eigener Spruch, danach jedes Mal ein anderer, nie doppelt im Durchgang
        const plan = projekt.kcSpruchPlan || {}, je = {}; let planOk = !!projekt.kcSpruchPlan;
        for (let n = 1; n <= N; n++) {
          const m = cycleQueue(n).map((k) => projekt.slides[k]).filter((x) => x.memberMeta);
          const t = m.map((x) => (plan[n] || {})[x.id]);
          if (t.some((x) => !x) || new Set(t).size !== t.length) planOk = false;
          m.forEach((x, i) => { (je[x.id] = je[x.id] || []).push(t[i]); });
        }
        const eigen = (id) => (projekt.slides.find((x) => x.id === id).items.find((i) => i.originalRole === 'memberQuote') || {}).text;
        // je Person: ein Spruch kommt erst wieder, wenn alle 20 einmal dran waren (je 20 Auftritte alle verschieden)
        const reihum = (l) => { for (let i = 0; i < l.length; i += 20) { const t = l.slice(i, i + 20); if (new Set(t).size !== t.length) return false; } return true; };
        p('A2: Sprüche: je Auftritt laut Plan, im Durchgang nie doppelt, je Person erst nach allen 20 wieder derselbe, erster Auftritt eigener Spruch',
          planOk && Object.entries(je).every(([id, l]) => reihum(l) && l[0] === eigen(id)) && Object.keys(je).length === 13);
        // 25.11.2026: Rückblick-Fotos – 5 Fotos, 2 je Durchgang im Wechsel, alle gleich oft, „Bild n von 5“
        const fotos = projekt.slides.filter((x) => /^Rückblick 2025/.test(x.name));
        const fz = {}; let fOk = fotos.length === 5;
        for (let n = 1; n <= N; n++) {
          const q = cycleQueue(n).map((k) => projekt.slides[k]).filter((x) => /^Rückblick 2025/.test(x.name));
          if (q.length !== 2 || q[0] === q[1]) fOk = false; q.forEach((x) => { fz[x.id] = (fz[x.id] || 0) + 1; });
        }
        const fw = Object.values(fz);
        p('A2: Rückblick 2025: 5 Fotos, je Durchgang 2 im Wechsel, alle gleich oft, Beschriftung „Bild n von 5“',
          fOk && fw.length === 5 && fw.every((w) => w === fw[0]) && fotos.every((x, k) => x.items.some((i) => i.text === `Weihnachtsmarkt 2025 · Bild ${k + 1} von 5`)), JSON.stringify(fw));
        p('A2: Sprüche: Präsentation setzt den Spruch je Durchgang aus dem Plan', a.includes("if(project.kcSpruchPlan){const kp=project.kcSpruchPlan[cycle]"));
      }
      const links = (s) => s.items.filter((i) => i.type === 'image').sort((x, y) => x.x - y.x)[0].name;
      p('A2: Speisenfolien: links „mit“ (Mettendchen / Heringsstipp), rechts „ohne“', speisen.every(Boolean) && /Mettendchen/.test(links(speisen[0])) && /Mettendchen/.test(links(speisen[1])) && /Heringsstipp/.test(links(speisen[2])));
      const namen = mitglieder.filter((s) => s.rotation && s.rotation.enabled !== false).map((s) => (s.items.find((i) => i.originalRole === 'memberName') || {}).text);
      p('A2: ohne Fotos (18.11.2026): Mitglieder nur mit Vornamen, keine Fotos', namen.every((n) => n && !/\s/.test(n.replace('Hans-Joachim', 'X'))) && mitglieder.every((s) => !s.items.some((i) => i.originalRole === 'photo')), namen.join(', '));
      const mannschaft = projekt.slides.find((s) => s.name === 'Unsere Mannschaft');
      p('A2: Mannschaftsfolie nur Text „seit 1991 in Werne“, kein Gruppenbild', mannschaft && !mannschaft.items.some((i) => i.type === 'image' && i.originalRole === 'photo') && mannschaft.items.some((i) => i.text === 'Seit 1991 in Werne\nseit 1995 auf dem Weihnachtsmarkt') && mannschaft.items.some((i) => i.text === 'Gemeinsam kochen, gemeinsam helfen'));
      const logoOriginal = 'data:image/webp;base64,' + fs.readFileSync(path.join(WURZEL, 'media', 'kc-kochmuetze-weiss.webp')).toString('base64');
      p('A2: Mannschaftsfolie zeigt die offizielle Kochmütze (Original-Datei, unverändert)', mannschaft.items.some((i) => i.name === 'KC-Logo Kochmütze' && i.src === logoOriginal));
      p('A2: Rezeptfolie: Eierlikörpunsch als Freisteller ohne Rahmen', a.includes('data:image/png;base64,') && (projekt.slides.find((s) => s.name === 'Rezept vom Köcheclub') || { items: [] }).items.some((i) => i.name === 'Foto Eierlikörpunsch' && i.fit === 'contain' && !i.strokeWidth));
      // 18.11.2026: auf allen Folien nur Schnee, Regen oder Sonne (echtes Wetter), keine anderen Effekte; Schlussfolie Feuerwerk
      const schluss = projekt.slides[projekt.slides.length - 1];
      // Wetterfolien mit Kacheln: Wetter nur in den Kacheln, kein Effekt über die ganze Folie
      const kachelFolien = projekt.slides.filter((s) => s.items.some((i) => /^wetter-/.test(i.originalRole || '')));
      p('A2: Wetterfolien: Regen/Schnee nur in den Kacheln, nicht über die ganze Folie', kachelFolien.length === 2 && kachelFolien.every((s) => !s.effectLayer.weatherAuto && ['type', 'type2', 'type3'].every((k) => s.effectLayer[k] === 'none')));
      p('A2: Regen dezent (nur jeder dritte Tropfen, schwach)', a.includes('.tvFx.rain{opacity:.32!important}.tvFx.rain i:not(:nth-child(3n)){display:none}') && !a.includes('.tvFx.rain i,.tvFx.storm i{zoom:1.7}'));
      const andere = projekt.slides.filter((s) => s !== schluss && !kachelFolien.includes(s) && !(s.effectLayer && s.effectLayer.weatherAuto && ['type', 'type2', 'type3'].every((k) => s.effectLayer[k] === 'none'))).map((s) => s.name);
      p('A2: Effekte nur Schnee oder Regen nach echtem Wetter, keine Sonne vor dem Abend-Rathaus (alle Folien außer Schluss), Schlussfolie Feuerwerk', andere.length === 0 && schluss.effectLayer.type === 'fireworks' && !schluss.effectLayer.weatherAuto && a.includes("fx.weatherAuto?[kcWetterEffekt()]") && a.includes("a==='rain'||a==='storm'?'rain':'none'}") && !/function kcWetterEffekt\(\)\{[^}]*'sun'/.test(a) && !/function kcWetterEffekt\(\)\{[^}]*glitter/.test(a), andere.join(', '));
      p('A2: Wetterkacheln zeigen das Wetter ihres Tages', a.includes('"originalRole":"wetter-tomorrow"') && a.includes('"originalRole":"wetter-day4"') && a.includes('kind:kcKachelArt(data.daily.weather_code[n])') && a.includes('.kcKw'));
      const ohneFotoNamen = mitglieder.filter((s) => s.rotation && s.rotation.enabled !== false).map((s) => { const n = s.items.find((i) => i.originalRole === 'memberName'), q = s.items.find((i) => i.originalRole === 'memberQuote'); return n.x === q.x && n.w === q.w; });
      p('A2: Vornamen-Feld genau so breit wie der Spruch', ohneFotoNamen.every(Boolean));
      p('A2: Rückblick heißt 2025, leere Impressionen ausgeblendet', projekt.slides.filter((s) => /^Rückblick/.test(s.name)).every((s) => /2025/.test(s.name) && !s.items.some((i) => /2024/.test(i.text || ''))) && projekt.slides.filter((s) => /^Impressionen \d/.test(s.name)).every((s) => s.rotation.enabled === false));
      // 19.11.2026 (Betreiber: „alles zu klein … Allergene in Klammern dahinter, kleine Legende, erste Spalte breiter, Pünktchen zum Preis“):
      // Preisfolien als Speisekarten-Tafel – keine Tabelle/Allergenkasten mehr, Kennzeichen je Gericht, Legende nur der benutzten Zeichen
      const preisFolien = projekt.slides.filter((s) => /^Preisliste/.test(s.name));
      const tafeln = preisFolien.map((s) => { const t = s.items.find((i) => i.originalRole === 'kcPreise'); return t ? JSON.parse(t.text.slice(t.text.indexOf('@@PL@@') + 6)) : null; });
      const allePosten = tafeln.filter(Boolean).flatMap((t) => t.posten);
      const kz = (n) => (allePosten.find((x) => x.name === n) || {}).kz;
      p('A2: Preisfolien als Speisekarte: Kennzeichen in Klammern, Legende, Preise mit Komma, keine Tabelle/Allergenkasten',
        tafeln.length === 4 && tafeln.every(Boolean) && preisFolien.every((s) => !s.items.some((i) => i.type === 'table' || i.originalRole === 'allergenHinweis'))
        && kz('Grünkohl a la Köcheclub mit Mettendchen') === 'A, I, J, 2, 3, 4' && kz('Kartoffeln mit Kartoffelcreme') === 'C, G, J, L, 2, 3' && kz('Eierlikörpunsch') === 'C, G, L'
        && allePosten.every((x) => /^\d+,\d\d €$/.test(x.preis)) && !allePosten.some((x) => /Aufpreis außer Haus|Mettwurst/.test(x.name))
        && tafeln[1].legende === 'A Gluten · I Sellerie · J Senf · 2 mit Konservierungsstoff · 3 mit Antioxidationsmittel · 4 mit Geschmacksverstärker' // 03.12.2026: Mettendchen laut Metzger (4)
        && a.includes('.kcPlPunkte{'), JSON.stringify(tafeln.map((t) => t && t.posten.length)));
      const laufschriften = projekt.slides.map((s) => s.items.find((i) => i.type === 'ticker')).filter(Boolean).map((i) => i.text);
      p('A2: Laufschrift langsamer, Themenblöcke mit Abstand, Preise je Gruppe und Allergen-Hinweis', a.includes('const TEMPO=30;') && a.includes('kcTickerPause') && laufschriften.some((t) => t.startsWith('Preise alkoholfreie Getränke:')) && laufschriften.some((t) => t.includes('wenden Sie sich gerne an die Standbesetzung')) && new Set(laufschriften).size > 5);
      p('A2: durchgehendes Laufband über allen Folien (kein Flackern beim Folienwechsel)', a.includes('band.id="kcLaufband"') && a.includes('#tvStage .tvItem.ticker{visibility:hidden!important}') && a.includes('window.KC_LAUFSCHRIFT=') && a.includes('if(t===inhalt&&band.firstChild)return;'));
      // 25.11.2026: Mitmachen-QR an die Vereinsadresse, Adresse in Klarschrift darunter, keine private Adresse mehr in der Datei
      const mit = projekt.slides.find((s) => s.name === 'Mitmachen · QR-Code') || { items: [] };
      const code = mit.items.find((i) => i.originalRole === 'photo') || {}, mail = mit.items.find((i) => i.name === 'Clubsprecher-Mail') || {};
      const svg = /^data:image\/svg\+xml;base64,/.test(code.src || '') ? Buffer.from(code.src.split(',')[1], 'base64').toString() : '';
      p('A2: Mitmachen-QR an Koecheclub-Werne@web.de, Adresse in Klarschrift unter dem Code, private Adresse entfernt',
        /width="\d+px"/.test(svg) && mail.text === 'Koecheclub-Werne@web.de' && mail.y >= code.y + code.h && !/zander\.klaus@web\.de/i.test(a), mail.text);
      // 25.11.2026: Bühnenprogramm (heute/morgen, Gesamtprogramm) mit dezentem „Alle Angaben ohne Gewähr“ in der Tafel
      p('A2: Bühnenprogramm: „Alle Angaben ohne Gewähr“ in jeder Bühnen-Tafel (heute, morgen, Gesamtprogramm), dezent',
        a.includes("var GEWAEHR = 'Alle Angaben ohne Gewähr'") && (a.match(/t\.appendChild\(el\('div', 'kcPgewaehr', GEWAEHR\)\)/g) || []).length === 2 && /\.kcPgewaehr\{[^}]*opacity:\.6/.test(a));
      const qr = projekt.slides.flatMap((s) => s.items).filter((i) => i.name === 'official-qr-label' || i.name === 'join-copy').map((i) => i.text);
      p('A2: QR-Folien: Gesamtprogramm im Internet, E-Mail an den Clubsprecher', qr.some((t) => /Gesamtprogramm\nim Internet/.test(t)) && qr.some((t) => /dem Clubsprecher\neine E-Mail senden/.test(t)) && !qr.some((t) => /Klaus Zander/.test(t)));
      const bilder = JSON.parse(a.slice(a.indexOf('const B=[') + 8, a.indexOf('];', a.indexOf('const B=[')) + 1));
      p('A2: entfernte Fotos stecken nicht mehr unsichtbar in der Datei', bilder.filter(Boolean).length <= 6, `${bilder.filter(Boolean).length} Bilder`);
      const { uebernehmen } = require(path.join(WURZEL, 'tools', 'tv-version-a-uebernehmen.cjs'));
      let doppelt = false; try { uebernehmen(a); } catch (e) { doppelt = /bereits angepasst/.test(e.message); }
      p('A2: Werkzeug lehnt bereits angepasste Datei ab (keine Doppel-Anpassung)', doppelt);
    }
  }

  // ================= B: echter Start =================
  console.log('\n-- B: echter Start --');
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('  (B übersprungen: Playwright fehlt)'); }
  for (const m of ['ws', 'selfsigned', 'bonjour-service']) { try { require.resolve(m, { paths: [BACKEND] }); } catch (e) { chromium = null; } }
  const MGR = 8576, WEB = 8897;
  const lan = Object.values(os.networkInterfaces()).flat().find((e) => e && e.family === 'IPv4' && !e.internal);
  const VERBINDUNGSDATEI = path.join(WURZEL, 'pc-manager', 'kassen-verbindungen.json');
  const vorher = fs.existsSync(VERBINDUNGSDATEI) ? fs.readFileSync(VERBINDUNGSDATEI) : null;
  let lauf = null, browser = null, fremd = null;
  if (chromium) {
    try {
      // fremdes Programm auf dem Port von KASSE-03 -> Störung, die auf dem Tablet erscheinen muss
      fremd = spawn(process.execPath, ['-e', "require('http').createServer((q,a)=>a.end('x')).listen(47502,'0.0.0.0',()=>console.log('ok'))"], { stdio: ['ignore', 'pipe', 'ignore'] });
      await new Promise((r) => fremd.stdout.once('data', r));
      lauf = spawn(process.execPath, [path.join(BACKEND, 'run-manager-service.js'), '--db', path.join(ARBEIT, 'm.sqlite'), '--port', String(MGR), '--webserver-port', String(WEB)], {
        cwd: BACKEND, env: { ...process.env, KC_KASSEN_DATEN: path.join(ARBEIT, 'kassen') }, stdio: ['ignore', 'pipe', 'pipe'] });
      let log = ''; lauf.stdout.on('data', (d) => { log += d; }); lauf.stderr.on('data', (d) => { log += d; });
      for (let i = 0; i < 300 && !/\[Marktag-Start\]/.test(log); i++) await warte(250);
      p('B: Start nennt die Fernseher-Adresse', log.includes(`Fernseher-Präsentation: http://127.0.0.1:${WEB}/tv-player/fernseher.html`));
      p('B: (Linux) Hinweis „Automatischer Start nur unter Windows“ statt Fehler', /\[Fernseher\] Automatischer Start nur unter Windows/.test(log));

      browser = await chromium.launch();
      const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
      const tvFehler = []; tv.on('pageerror', (e) => tvFehler.push(e.message));
      await tv.goto(`http://127.0.0.1:${WEB}/tv-player/fernseher.html?pruefen=2&eingebaut=player`);
      await tv.waitForFunction(() => window.KCFernsehAnzeige && window.KCFernsehAnzeige.herkunft(), null, { timeout: 15000 });
      await tv.waitForFunction(() => { const f = window.KCFernsehAnzeige.rahmen(); return f && f.contentWindow && f.contentWindow.KCFernseher && f.contentWindow.KCFernseher.herkunft; }, null, { timeout: 15000 }).catch(() => {});
      const ohne = await tv.evaluate(() => { const f = window.KCFernsehAnzeige.rahmen(); return { h: window.KCFernsehAnzeige.herkunft(), innen: f.contentWindow.KCFernseher && f.contentWindow.KCFernseher.herkunft, text: f.contentDocument.getElementById('screen').innerText, leiste: getComputedStyle(f.contentDocument.getElementById('control')).display }; });
      p('B: noch nichts gesendet: eingebaute Weihnachtsmarkt-Präsentation läuft', ohne.h === 'player' && ohne.innen === 'eingebaut', JSON.stringify({ h: ohne.h, i: ohne.innen }));
      p('B: … nie „TV-Paket bitte einlesen“ vor den Kunden, keine Bedienleiste', !/TV-Paket bitte einlesen/.test(ohne.text) && ohne.leiste === 'none');
      p('B: kein Mauszeiger auf dem Fernseher', await tv.evaluate(() => getComputedStyle(document.body).cursor === 'none'));
      await tv.evaluate(() => { window.__nichtNeuGeladen = true; });

      // PC-Manager -> TV-Designer -> „An den Fernseher senden“
      const pcCtx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      const pc = await pcCtx.newPage();
      const pcFehler = []; pc.on('pageerror', (e) => pcFehler.push(e.message));
      await pc.goto(`http://127.0.0.1:${WEB}/pc-manager/index.html`);
      await pc.waitForFunction(() => window.KCFernseherManager, null, { timeout: 30000 });
      p('B: Knopf „📺 An den Fernseher senden“ ist im PC-Manager (TV-Seite) da', (await pc.locator('#tvDashFernseher').count()) === 1);
      const [designer] = await Promise.all([pcCtx.waitForEvent('page'), pc.evaluate(() => { window.open('tv-designer/index.html', 'kcTvDesigner'); })]);
      const dFehler = []; designer.on('pageerror', (e) => dFehler.push(e.message));
      await designer.waitForFunction(() => window.KCFernseherSenden && typeof buildStandaloneProgram === 'function' && typeof project !== 'undefined' && project.slides && project.slides.length, null, { timeout: 30000 });
      p('B: Knopf „📺 An den Fernseher senden“ ist im TV-Designer da', (await designer.locator('#tvFernseherSendenBtn').count()) === 1);
      const e1 = await designer.evaluate(async () => { project.name = 'FERNSEHER-TEST 1'; return window.KCFernseherSenden.senden(); });
      p('B: Designer sendet über den PC-Manager („spätestens in 30 Sekunden“)', e1.ok && /spätestens in 30 Sekunden/.test(e1.text), e1.text);
      const datei = path.join(ARBEIT, 'kassen', 'tv-programm.html');
      p('B: HTML-Programm liegt im Datenordner des Stands', fs.existsSync(datei) && /FERNSEHER-TEST 1/.test(fs.readFileSync(datei, 'utf8')));
      await tv.waitForFunction(() => window.KCFernsehAnzeige.herkunft() === 'designer', null, { timeout: 15000 }).catch(() => {});
      const d1 = await tv.evaluate(() => { const f = window.KCFernsehAnzeige.rahmen(); const c = f.contentDocument.querySelector('.controls'); return { h: window.KCFernsehAnzeige.herkunft(), titel: f.contentDocument.title, leiste: c ? getComputedStyle(c).display : 'fehlt', seite: !!f.contentDocument.getElementById('page'), inhalt: (f.contentDocument.getElementById('page') || { children: [] }).children.length }; });
      p('B: Fernseher zeigt die Designer-Präsentation (ohne Klick)', d1.h === 'designer' && d1.seite && /FERNSEHER-TEST 1/.test(d1.titel), JSON.stringify(d1));
      p('B: … mit echtem Folieninhalt (nicht leer)', d1.inhalt > 0, `${d1.inhalt} Elemente`);
      p('B: … ohne Bedienleiste (‹ Pause ›)', d1.leiste === 'none');
      await designer.evaluate(async () => { project.name = 'FERNSEHER-TEST 2'; await window.KCFernseherSenden.senden(); });
      await tv.waitForFunction(() => /FERNSEHER-TEST 2/.test(window.KCFernsehAnzeige.rahmen().contentDocument.title), null, { timeout: 15000 }).catch(() => {});
      p('B: geänderte Präsentation erscheint ohne Neustart des Fernsehers', await tv.evaluate(() => /FERNSEHER-TEST 2/.test(window.KCFernsehAnzeige.rahmen().contentDocument.title) && window.__nichtNeuGeladen === true));

      // Sicherheit
      const vonAussen = (methode, pfad) => new Promise((r) => { const q = http.request({ hostname: lan.address, port: WEB, path: pfad, method: methode, localAddress: lan.address, headers: { 'X-KC-Aktion': '1', 'Content-Type': 'application/json' } }, (res) => { res.resume(); r(res.statusCode); }); q.on('error', () => r(0)); q.end(methode === 'POST' ? '{"schema":"KC-TV-1","slides":[{}]}' : undefined); });
      p('B: Präsentation (kann Mitgliederfotos enthalten) übers WLAN NICHT abrufbar', (await vonAussen('GET', '/kc-kassen-start/tv-programm')) === 403 && (await vonAussen('GET', '/kc-kassen-start/tv-paket')) === 403);
      p('B: Präsentation übers WLAN NICHT überschreibbar', (await vonAussen('POST', '/kc-kassen-start/tv-programm')) === 403 && (await vonAussen('POST', '/kc-kassen-start/tv-paket')) === 403);
      p('B: Stand-Meldungen (ohne Geheimnisse) sind für die Tablets erreichbar', (await vonAussen('GET', '/kc-kassen-start/stand-meldungen')) === 200);

      // Störung am PC -> Tablet
      const st = await new Promise((r) => http.get(`http://127.0.0.1:${WEB}/kc-kassen-start/status`, (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => r(JSON.parse(d))); }));
      const tab = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
      await tab.goto(st.kassen[0].qrAdresse);
      await tab.waitForFunction(() => window.KCStandMeldungen, null, { timeout: 30000 });
      await tab.evaluate(() => window.KCStandMeldungen.pruefen());
      await tab.waitForFunction(() => /Am PC:/.test(document.getElementById('notificationBar')?.textContent || ''), null, { timeout: 40000 }).catch(() => {});
      const kurz = await tab.locator('#notificationBar').innerText().catch(() => '');
      p('B: Tablet zeigt oben in der Meldungszeile „Am PC: KASSE-03: Port 47502 ist belegt …“', /Am PC: KASSE-03: Port 47502 ist belegt/.test(kurz), kurz);
      p('B: kein Streifen mehr unten (stört beim Kassieren)', await tab.evaluate(() => !document.getElementById('kcStandMeldungen')));
      await tab.locator('#notificationBar').dispatchEvent('click'); // PIN-Sperre/Startfenster liegen im Test noch darüber
      const lang = await tab.locator('#kcStandMeldungen').innerText();
      p('B: Antippen zeigt Ursache und Lösungsschritte', /Ursache:/.test(lang) && /Task-Manager|beenden/.test(lang));
      fremd.kill(); fremd = null;
      let weg = false;
      for (let i = 0; i < 60 && !weg; i++) { await warte(1000); await tab.evaluate(() => window.KCStandMeldungen.pruefen()); weg = await tab.evaluate(() => !window.KCStandMeldungen.letzte.length && !document.getElementById('kcStandMeldungen') && /wieder alles in Ordnung/.test(document.getElementById('notificationBar').textContent)); }
      p('B: Störung behoben -> Hinweis verschwindet von selbst', weg);
      p('keine Skriptfehler (Fernseher, PC-Manager, Designer)', !tvFehler.length && !pcFehler.length && !dFehler.length, [...tvFehler, ...pcFehler, ...dFehler].slice(0, 2).join(' | ') || 'keine');
    } catch (e) { rot++; console.log('FEHLER  Abbruch: ' + (e && e.stack || e)); }
    finally {
      if (browser) await browser.close();
      if (fremd) fremd.kill();
      if (lauf && lauf.exitCode === null) { const w = new Promise((r) => lauf.once('exit', r)); lauf.kill('SIGINT'); await Promise.race([w, warte(15000)]); }
      if (vorher) fs.writeFileSync(VERBINDUNGSDATEI, vorher); else fs.rmSync(VERBINDUNGSDATEI, { force: true });
    }
  }
  fs.rmSync(ARBEIT, { recursive: true, force: true });
  console.log(`\nFernseher am Stand (KS-05): ${ok}/${ok + rot} bestanden`);
  process.exit(rot ? 1 : 0);
})();
