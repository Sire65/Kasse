/* KC-KASSE-MEHR-EINSTELLUNGEN (16.12.2026, Betreiber: „Die Anordnung muss noch unter Mehr, damit Mitglieder sich
   das selber schnell einstellen können. An die geheimen Einstellungen kommen die nicht dran. Ordne die
   Einstellungen unter Mehr besser, ordentlicher, bedienerfreundlich, logisch, sauber, gleichmäßig“ –
   Konzept freigegeben: „Ja, so bauen mit zwei Reitern“).
   Geprüft in Kasse und Schulungskasse, mit echten Klicks im geöffneten Fenster:
   - MEHR öffnet auf „Funktionen“, dort stehen keine Einstellungs-Schalter mehr
   - Reiter „⚙ Einstellungen“: gleichmäßige Zeilen in vier Gruppen, Schließen bleibt erreichbar
   - jede Zeile stellt die VORHANDENE Einstellung um (kein zweiter Speicher) und zeigt den Stand sofort
   - „Artikel nebeneinander“ wirkt sofort und steht genauso in den geschützten Einstellungen
   - die bisherigen Schalter bleiben an ihrem Platz im Fenster (nur ausgeblendet)
   - nach dem Schließen öffnet MEHR wieder auf „Funktionen“ */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const BILD = process.env.BILD || '';
(async () => {
  const PORT = Number(process.env.P || 8996); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, deviceScaleFactor: BILD ? 2 : 1 });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
      await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(800);
      const n = seite;
      const auf = async () => { await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.getElementById('moreDialog').showModal(); }); await p.waitForTimeout(250); };
      const einst = async () => { await p.click('#kcMehrReiter [data-kc-reiter="einstellungen"]'); await p.waitForTimeout(150); };
      const tippe = async (zeile, wert) => { await p.click(`#kcMehrEinst [data-kc-zeile="${zeile}"] [data-kc-wert="${wert}"]`); await p.waitForTimeout(250); };
      const aktiv = (zeile) => p.evaluate((z) => document.querySelector(`#kcMehrEinst [data-kc-zeile="${z}"] [data-kc-wert].aktiv`)?.dataset.kcWert || '', zeile);
      const ALT = ['#layoutQuickToggle', '#kcMengeSchalter', 'button[data-action="haken"]', '#kcErinnerungSchalter', '#kcErinnerungZeit', '#kcFertigSchalter', '#kcFertigGrossSchalter', '#kcFertigKleinSchalter'];

      // --- Reiter „Funktionen“
      await auf();
      const fu = await p.evaluate((ALT) => { const sicht = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none'; const g = document.querySelector('#moreDialog .more-grid');
        return { reiter: [...document.querySelectorAll('#kcMehrReiter > button')].map((x) => x.textContent.trim() + (x.classList.contains('aktiv') ? '*' : '')).join('|'),
          feld: sicht(document.getElementById('kcMehrEinst')), titel: [...g.querySelectorAll(':scope > .kc-mg-titel')].filter(sicht).map((t) => t.textContent).join('|'),
          alteSichtbar: ALT.filter((q) => sicht(g.querySelector(':scope > ' + q))).join(','), alteDa: ALT.filter((q) => !!g.querySelector(':scope > ' + q)).length,
          entnahme: sicht(g.querySelector('[data-action="withdraw"]')), feierabend: (() => { const x = document.getElementById('kcFeierabendBtn'); return x ? x.dataset.kcGruppe : 'fehlt'; })(),
          kamera: (() => { const x = document.getElementById('kcKameraBtn'); return x ? x.dataset.kcGruppe : 'fehlt'; })() }; }, ALT);
      pr(`${n}: zwei Reiter, MEHR öffnet auf „Funktionen“`, fu.reiter === 'Funktionen*|⚙ Einstellungen' && !fu.feld && fu.entnahme, JSON.stringify(fu));
      pr(`${n}: unter „Funktionen“ steht kein Einstellungs-Schalter mehr`, fu.alteSichtbar === '', fu.alteSichtbar);
      pr(`${n}: bisherige Schalter bleiben an ihrem Platz im Fenster (nur ausgeblendet)`, fu.alteDa === ALT.length, String(fu.alteDa));
      // In der Schulungskasse sind die Kassen-Funktionen (Eröffnung, Abschluss …) von jeher ausgeblendet – dort entfällt die Gruppe.
      pr(`${n}: Gruppen Geld, Rückgabe, ${seite === 'pos' ? 'Kasse, ' : ''}Bon und Übersicht`, (seite === 'pos' ? /Geld\|.*Rückgabe\|.*Kasse\|.*Bon und Übersicht/ : /Geld\|.*Rückgabe\|.*Bon und Übersicht/).test(fu.titel), fu.titel);
      pr(`${n}: „Feierabend“ steht bei Kasse, Kamera in eigener Gruppe`, (fu.feierabend === '2' || fu.feierabend === 'fehlt') && (fu.kamera === '4' || fu.kamera === 'fehlt'), `${fu.feierabend}/${fu.kamera}`);
      if (BILD) await p.screenshot({ path: path.join(BILD, `mehr_funktionen_${seite.replace('/', '_')}.png`) });

      // --- Reiter „Einstellungen“
      await einst();
      const ei = await p.evaluate(() => { const sicht = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none'; const g = document.querySelector('#moreDialog .more-grid'), feld = document.getElementById('kcMehrEinst');
        const zeilen = [...feld.querySelectorAll('.kc-me-zeile')].filter(sicht); const r = zeilen.map((z) => z.getBoundingClientRect());
        const kn = [...feld.querySelectorAll('.kc-me-wahl > button')].filter(sicht).map((x) => x.getBoundingClientRect());
        return { feld: sicht(feld), funktionen: [...g.querySelectorAll(':scope > button:not([value="close"])')].filter(sicht).length, zu: sicht(g.querySelector('button[value="close"]')),
          titel: [...feld.querySelectorAll('.kc-me-titel')].filter(sicht).map((t) => t.textContent).join('|'), zeilen: zeilen.map((z) => z.dataset.kcZeile).join(','),
          links: new Set(r.map((x) => Math.round(x.left))).size, rechts: new Set(r.map((x) => Math.round(x.right))).size, minHoehe: Math.round(Math.min(...r.map((x) => x.height))),
          knopfHoehe: Math.round(Math.min(...kn.map((x) => x.height))), genauEiner: zeilen.filter((z) => z.querySelector('.kc-me-wahl')).every((z) => z.querySelectorAll('[data-kc-wert].aktiv').length === 1),
          oberflaeche: !!document.querySelector('#kcMehrEinst [data-kc-zeile="oberflaeche"] #kcAufbauWahl'), hinweis: feld.querySelector('.kc-me-hinweis')?.textContent || '' }; });
      pr(`${n}: „Einstellungen“ zeigt nur Einstellungen, Schließen bleibt`, ei.feld && ei.funktionen === 0 && ei.zu && /nur für diese Kasse/.test(ei.hinweis), JSON.stringify({ f: ei.funktionen, zu: ei.zu }));
      pr(`${n}: vier Gruppen in fester Reihenfolge`, /Anzeige\|.*Beim Verkaufen\|.*Erinnerung.*\|.*Zum Fertigmachen/.test(ei.titel), ei.titel);
      pr(`${n}: alle Zeilen vorhanden`, ei.zeilen === 'spalten,ansicht,kopf,bonzeile,akku,oberflaeche,ton,menge,haken,erinnerung,erinnerungZeit,fertig,fertigGross,fertigKlein', ei.zeilen);
      pr(`${n}: gleichmäßig – alle Zeilen gleich breit, mindestens 60 px hoch, Tasten mindestens 44 px`, ei.links === 1 && ei.rechts === 1 && ei.minHoehe >= 60 && ei.knopfHoehe >= 44, `${ei.links}/${ei.rechts}/${ei.minHoehe}/${ei.knopfHoehe}`);
      pr(`${n}: in jeder Zeile ist genau eine Wahl markiert`, ei.genauEiner);
      pr(`${n}: Auswahl „Oberfläche“ steht am Ende von „Anzeige“`, ei.oberflaeche);
      if (BILD) await p.screenshot({ path: path.join(BILD, `mehr_einstellungen_${seite.replace('/', '_')}.png`) });

      // --- Artikel nebeneinander: wirkt sofort, selbe Einstellung wie im geschützten Fenster
      const spalten = () => p.evaluate(() => new Set([...document.querySelectorAll('#productGrid .product-tile-wrap')].map((x) => Math.round(x.getBoundingClientRect().left))).size);
      await p.evaluate(() => { state.activeCategory = 'Getränke'; renderCategories(); renderProducts(); }); await p.waitForTimeout(500);
      const vorher = await spalten();
      await tippe('spalten', '4'); await p.waitForTimeout(400);
      const vier = await p.evaluate((ablage) => ({ st: state.master.articleColumns, ls: JSON.parse(localStorage.getItem(ablage)).articleColumns }), (n.startsWith('schulung') ? 'kc_master_schulung_v1' : 'kc_master_v040')); // r186: Schulungskasse speichert in eigener Ablage
      pr(`${n}: „4“ tippen → sofort 4 nebeneinander, gespeichert`, vorher === 3 && await spalten() === 4 && vier.st === '4' && vier.ls === '4' && await aktiv('spalten') === '4', `${vorher}→${await spalten()} ${JSON.stringify(vier)}`);
      const geschuetzt = await p.evaluate(() => { openSettings(); const x = document.getElementById('articleColumnsSelect').value; document.querySelectorAll('dialog[open]').forEach((q) => q.close()); return x; });
      pr(`${n}: derselbe Wert steht in den geschützten Einstellungen`, geschuetzt === '4', geschuetzt);
      await auf(); const nachOeffnen = await p.evaluate(() => document.querySelector('#kcMehrReiter .aktiv')?.dataset.kcReiter + '/' + (getComputedStyle(document.getElementById('kcMehrEinst')).display));
      pr(`${n}: nach Schließen und Öffnen wieder „Funktionen“`, nachOeffnen === 'funktionen/none', nachOeffnen);
      await einst();
      pr(`${n}: Einstellungs-Reiter zeigt weiter „4“`, await aktiv('spalten') === '4');
      await tippe('spalten', '3'); await p.waitForTimeout(400);
      pr(`${n}: zurück auf „3“ → wieder wie vorher`, await spalten() === 3 && await p.evaluate(() => state.master.articleColumns) === '3');

      // --- Ansicht
      await tippe('ansicht', 'schmal');
      const schmal = await p.evaluate(() => KCAnsicht.aktuelle().id + '/' + document.body.classList.contains('kc-layout-neu'));
      pr(`${n}: Ansicht „Schmal“ wird sofort umgestellt`, schmal === 'schmal/false' && await aktiv('ansicht') === 'schmal', schmal);
      await tippe('ansicht', 'normal');
      pr(`${n}: Ansicht zurück auf „Normal“`, await p.evaluate(() => KCAnsicht.aktuelle().id + '/' + document.body.classList.contains('kc-layout-neu')) === 'normal/true');

      // --- Mengenfenster
      const mengeAn = () => p.evaluate(() => KCMengenfenster.an() + '/' + document.getElementById('kcMengeSchalter').getAttribute('aria-pressed'));
      const mStart = await aktiv('menge');
      await tippe('menge', mStart === 'an' ? 'aus' : 'an');
      const mNeu = await mengeAn();
      pr(`${n}: Mengenfenster wird über die Zeile umgeschaltet`, mNeu === (mStart === 'an' ? 'false/false' : 'true/true') && await aktiv('menge') !== mStart, `${mStart} → ${mNeu}`);
      await tippe('menge', mStart); await tippe('menge', mStart);
      pr(`${n}: zweimal dieselbe Wahl tippen ändert nichts`, await mengeAn() === (mStart === 'an' ? 'true/true' : 'false/false'));

      // --- Grüner Haken
      await tippe('haken', 'aus');
      const hAus = await p.evaluate(() => KCGruenerHaken.einstellungen().an + '/' + document.querySelector('.more-grid button[data-action="haken"]').textContent);
      pr(`${n}: Grüner Haken aus – Einstellung und alter Knopf stimmen überein`, /^false\/.*Grüner Haken: aus$/.test(hAus) && await aktiv('haken') === 'aus', hAus);
      await tippe('haken', 'an');
      pr(`${n}: Grüner Haken wieder an`, await p.evaluate(() => KCGruenerHaken.einstellungen().an) === true && await aktiv('haken') === 'an');
      await p.click('#kcMehrEinst [data-kc-zeile="haken"] [data-kc-mehr]'); await p.waitForTimeout(400);
      const hDlg = await p.evaluate(() => !!document.getElementById('kcHakenDialog')?.open + '/' + document.getElementById('moreDialog').open);
      pr(`${n}: „Dauer …“ öffnet das bekannte Haken-Fenster`, hDlg === 'true/false', hDlg);

      // --- Erinnerung
      await auf(); await einst();
      await tippe('erinnerung', 'aus');
      const eAus = await p.evaluate(() => KCAbschlussErinnerung.istAn() + '/' + document.querySelector('#kcMehrEinst [data-kc-zeile="erinnerungZeit"]').classList.contains('kc-me-matt'));
      pr(`${n}: Erinnerung aus – Zeit-Zeile wird blass`, eAus === 'false/true' && await aktiv('erinnerung') === 'aus', eAus);
      const stufen = await p.evaluate(() => [...document.querySelectorAll('#kcMehrEinst [data-kc-zeile="erinnerungZeit"] [data-kc-wert]')].map((x) => x.dataset.kcWert).join(','));
      await tippe('erinnerungZeit', '45');
      const e45 = await p.evaluate(() => KCAbschlussErinnerung.istAn() + '/' + KCAbschlussErinnerung.sekunden() + '/' + document.getElementById('kcErinnerungZeit').textContent.trim());
      pr(`${n}: Zeit direkt wählen (15–90 s) – „45 s“ schaltet ein und gilt sofort`, stufen === '15,20,30,45,60,90' && /^true\/45\/.*45 s$/.test(e45) && await aktiv('erinnerungZeit') === '45' && await aktiv('erinnerung') === 'an', `${stufen} ${e45}`);
      await tippe('erinnerungZeit', '30');

      // --- Zum Fertigmachen
      for (const [zeile, id] of [['fertigGross', 'kcFertigGrossSchalter'], ['fertigKlein', 'kcFertigKleinSchalter'], ['fertig', 'kcFertigSchalter']]) {
        const start = await aktiv(zeile); const neu = start === 'an' ? 'aus' : 'an';
        await tippe(zeile, neu);
        const text = await p.evaluate((i) => document.getElementById(i).textContent, id);
        pr(`${n}: „${zeile}“ ${start} → ${neu}, alter Schalter zeigt dasselbe`, new RegExp(': ' + neu + '$').test(text) && await aktiv(zeile) === neu, text);
        await tippe(zeile, start);
      }
      pr(`${n}: Fenster bleibt beim Umstellen offen`, await p.evaluate(() => document.getElementById('moreDialog').open));
      await p.click('#moreDialog .more-grid button[value="close"]'); await p.waitForTimeout(200);
      pr(`${n}: „Schließen“ im Einstellungs-Reiter schließt das Fenster`, !(await p.evaluate(() => document.getElementById('moreDialog').open)));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
    for (const d of ['pos', 'schulung/pos']) pr(`${d}: Buildkennungen in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => { const t = fs.readFileSync(path.join(W, d, x), 'utf8');
      return ['app.js?build=0.31.3.6-r187-schulung-sendet-nicht', 'kc-bedienung-farbig.js?build=0.2.0', 'kc-abschluss-erinnerung.js?build=1.5.0', 'kc-ansicht-umschalter.js?build=0.1.2', 'kc-oberflaechen-anwenden.js?build=0.9.29'].every((k) => t.includes(k)); }));
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-mehr-einstellungen'); process.exit(f ? 1 : 0);
})();
