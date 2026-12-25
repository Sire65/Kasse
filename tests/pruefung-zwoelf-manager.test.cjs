/* r182 (25.12.2026) – Korrekturen aus der zwölften Prüfung, PC-Manager (im Browser, echt und Schulung).
   Aufruf: node tests/pruefung-zwoelf-manager.test.cjs
   Z1 KC-PCM-KCPOS-GROSS: Konfigurationsdatei (.kcpos) entsteht auch mit großem Inhalt (Logo, Artikelbild, viele Artikel),
      lässt sich wieder entschlüsseln, und ein Fehlschlag wird gemeldet.
   Z2 KC-PCM-HAPPYHOUR-STAMM-BLEIBT: Änderungen an Happy-Hour-Artikeln und an der Gruppe bleiben nach dem Neuladen.
   Z3 KC-PCM-ANALYSE-NUMMERNWECHSEL: Filter der Analyse-Seite finden alte Verkäufe auch nach einer Nummernänderung.
   Z4 KC-PCM-BESTAND-TEXT: Bemerkung, Grund, Einheit, Messwert und Name im Bestand werden nur als Text ausgegeben.
   Z5 KC-PCM-GRUNDEINSTELLUNG-MELDUNG: „Empfohlene Grundeinstellung“ zählt richtig und sagt, was wirklich passiert.
   Z6 KC-PCM-WIEDERHERSTELLEN-GANZ-ODER-GAR-NICHT: passt eine Sicherung nicht in den Speicher, bleibt der alte Stand vollständig.
   Z7 KC-PCM-NUMMER-MIT-ALTLAST: Rückfrage, bevor ein Artikel die Nummer (und die Altlasten) eines gelöschten Artikels übernimmt.
   Z8 KC-PCM-ALTER-PREIS: „Alter Preis“ einer Preisänderung ist der heutige Artikelpreis, auch nach einer Änderung im Formular.
   Z9 KC-PCM-HALBGRUPPE-NUR-ECHTE: eine neue Gruppe mit der frei gewordenen Nummer WG01/WG02 bekommt keine halben Portionen.
   Z10 KC-PCM-BESTAND-ABLAGE-BESCHAEDIGT: eine unlesbare Bestands-Ablage legt das Modul nicht mehr lahm, sie wird gemeldet. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const W = path.join(__dirname, '..');
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) f++; };
const lies = (d) => { try { return fs.readFileSync(path.join(W, d), 'utf8'); } catch (e) { return ''; } };
setTimeout(() => { console.log('FEHLER  Zeitlimit (12 min) überschritten'); process.exit(1); }, 12 * 60 * 1000).unref();
const BAEUME = ['pc-manager', 'schulung/pc-manager'];

// Jeder Abschnitt: { name, code(d, app) -> Prüfungen am Programmtext, browser(k) -> Prüfungen im Browser }
const ABSCHNITTE = [];

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z1 Kennung KC-PCM-KCPOS-GROSS, b64 stückweise`, app.includes('KC-PCM-KCPOS-GROSS') && !app.includes('function b64(bytes){return btoa(String.fromCharCode(...bytes))}')); },
  browser: async (k) => {
    const { p, d } = k;
    const versuch = async () => { k.dateien.length = 0; const t0 = await p.evaluate(() => new Date().toISOString()); await p.evaluate(() => { el('configPassword').value = 'geheim12'; el('createConfig').click(); }); await p.waitForTimeout(2500); return { datei: k.dateien[0] || null, meldung: await k.meldungenSeit(t0) }; };
    await p.evaluate(() => { settings.clubLogo = 'data:image/png;base64,' + 'A'.repeat(300000); for (let i = 0; i < 60; i++) articles.push(cleanArticle({ id: 'ZW' + i, name: 'Zusatzartikel ' + i, category: 'Speisen', price: 2, taxRate: 7 })); saveAll(); });
    const gross = await versuch();
    const inhalt = gross.datei ? fs.readFileSync(gross.datei.pfad, 'utf8') : '';
    const zurueck = inhalt ? await p.evaluate(async (t) => { try { const o = await decryptObject(JSON.parse(t), 'geheim12'); return { format: o.format, artikel: (o.articles || o.products || []).length, logo: String(o.settings?.clubLogo || '').length, zeichen: t.length }; } catch (e) { return { fehler: String(e.message || e) }; } }, inhalt) : null;
    pr(`${d}: Z1 große Konfiguration (Logo 300.000 Zeichen, 60 Zusatzartikel): Datei entsteht, Erfolgsmeldung`, !!gross.datei && /\.kcpos$/.test(gross.datei.name) && gross.meldung.some((m) => m.type === 'success' && /Konfigurationsdatei/.test(m.message)), JSON.stringify(gross.meldung).slice(0, 160));
    pr(`${d}: Z1 Datei lässt sich entschlüsseln und enthält Logo und Artikel`, !!zurueck && zurueck.format === 'KC_POS_CONFIG' && zurueck.artikel >= 60 && zurueck.logo > 300000 && zurueck.zeichen > 400000, JSON.stringify(zurueck));
    await p.evaluate(() => { window.__enc = encryptObject; encryptObject = async () => { throw new Error('Testfehler'); }; });
    const kaputt = await versuch(); await p.evaluate(() => { encryptObject = window.__enc; });
    pr(`${d}: Z1 Fehlschlag: keine Datei, Fehlermeldung „es wurde keine Datei gespeichert“`, !kaputt.datei && kaputt.meldung.some((m) => m.type === 'error' && /keine Datei gespeichert/.test(m.message)), JSON.stringify(kaputt.meldung).slice(0, 160));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z2 Kennung KC-PCM-HAPPYHOUR-STAMM-BLEIBT`, app.includes('KC-PCM-HAPPYHOUR-STAMM-BLEIBT') && app.includes("filter(x=>x.category==='Happy Hour')),managerArtikelGespeichert)")); },
  browser: async (k) => {
    const { p, d } = k;
    const stand = () => p.evaluate(() => ({ art: articles.filter((x) => /^hh-/.test(x.id)).map((x) => [x.id, x.name, x.price, x.active !== false, x.category]), grp: groups.filter((g) => g.name === 'Happy Hour' || g.id === 'WG-HH').map((g) => [g.id, g.name, g.sortOrder]) }));
    const vorher = await stand();
    pr(`${d}: Z2 Ausgangslage: Happy-Hour-Artikel und Gruppe vorhanden`, vorher.art.length >= 2 && vorher.grp.length === 1, JSON.stringify(vorher).slice(0, 200));
    await p.evaluate(() => { const a = articles.find((x) => x.id === 'hh-grot'); a.price = 1.11; a.name = 'HH geändert'; a.active = false; const g = groups.find((x) => x.name === 'Happy Hour'); g.sortOrder = 5; saveAll(); });
    await k.lade(); const nach = await stand(); const a = nach.art.find((x) => x[0] === 'hh-grot'), b = nach.art.find((x) => x[0] !== 'hh-grot');
    pr(`${d}: Z2 nach dem Neuladen: Preis 1,11, neuer Name und „inaktiv“ sind noch da`, !!a && a[1] === 'HH geändert' && a[2] === 1.11 && a[3] === false, JSON.stringify(a));
    pr(`${d}: Z2 nach dem Neuladen: Sortierung der Gruppe bleibt, der zweite Artikel ist unverändert`, nach.grp.length === 1 && nach.grp[0][2] === 5 && JSON.stringify(b) === JSON.stringify(vorher.art.find((x) => x[0] === b[0])), JSON.stringify(nach.grp));
    // Umbenennen der Gruppe wird abgelehnt (die Kasse erkennt sie am Namen)
    const tUm = await p.evaluate(() => new Date().toISOString());
    const um = await p.evaluate(() => { const i = groups.findIndex((g) => g.name === 'Happy Hour'); document.querySelector('.nav[data-view="groups"]')?.click(); loadGroup(i); el('gName').value = 'Glückliche Stunde'; const kn = document.querySelector('#groupToolbar button[data-cmd="save"]'); if (kn) kn.click(); return { knopf: !!kn, i }; }); await p.waitForTimeout(600); um.name = await p.evaluate((i) => groups[i].name, um.i); um.meldung = await k.meldungenSeit(tUm);
    pr(`${d}: Z2 Gruppe „Happy Hour“ umbenennen: abgelehnt mit Begründung, Name bleibt`, um.knopf && um.name === 'Happy Hour' && um.meldung.some((m) => m.type === 'warning' && /Happy Hour.*nicht umbenannt/.test(m.message) && /Es wurde nichts geändert/.test(m.message)), JSON.stringify(um).slice(0, 220));
    // Gegenprobe: gelöschter Happy-Hour-Artikel kommt nicht zurück (wie bisher)
    await p.evaluate(() => { const i = articles.findIndex((x) => x.id === 'hh-gweiss'); const x = articles[i]; articles.splice(i, 1); kcmArtikelGeloeschtMerken(x.id, true); saveAll(); });
    await k.lade(); const ende = await stand();
    pr(`${d}: Z2 Gegenprobe – gelöschter Happy-Hour-Artikel kommt nicht zurück`, !ende.art.some((x) => x[0] === 'hh-gweiss') && ende.art.some((x) => x[0] === 'hh-grot' && x[2] === 1.11), JSON.stringify(ende.art));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { const m = lies(d + '/manager-sales-inventory-dashboard.js'); pr(`${d}: Z3 Kennung KC-PCM-ANALYSE-NUMMERNWECHSEL, Bestands-Modul 0.1.5 eingebunden`, app.includes('KC-PCM-ANALYSE-NUMMERNWECHSEL') && m.includes('const VERSION="0.1.5"') && lies(d + '/index.html').includes('manager-sales-inventory-dashboard.js?build=0.1.5') && m === lies('pc-manager/manager-sales-inventory-dashboard.js')); },
  browser: async (k) => {
    const { p, d } = k;
    const mk = (n, id) => ({ transactionId: 'zw-' + n, bon: n, time: `2026-12-0${n}T10:00:00.000Z`, endTime: `2026-12-0${n}T10:00:00.000Z`, registerId: 'KASSE-01', registerName: 'Kasse 1', method: 'cash', due: 7, total: 7, given: 7, change: 0, operator: 'Anna', items: [{ id, name: 'Glühwein weiß', category: 'Getränke', qty: 2, price: 3.5, lineTotal: 7, taxRate: 19 }] });
    const analyse = () => p.evaluate(() => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'dashboard').click(); document.querySelector('[data-kc-dashboard="analysis"]').click(); });
    const lesen = async (artikel, gruppe) => { await p.evaluate(([a, g]) => { const x = document.getElementById('kcAnaArticle'), y = document.getElementById('kcAnaGroup'); x.value = a; y.value = g; y.dispatchEvent(new Event('change', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }, [artikel, gruppe]); await p.waitForTimeout(350); return p.evaluate(() => document.getElementById('kcAnaRevenue').textContent.replace(/\s/g, ' ') + '/' + document.getElementById('kcAnaCustomers').textContent); };
    const nummer = async (von, nach) => { await p.evaluate(([v, n]) => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'articles').click(); loadArticle(articles.findIndex((a) => a.id === v)); el('aId').value = n; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); }, [von, nach]); await p.waitForTimeout(700); await k.frei(); };
    // 5 Verkäufe des Artikels + 1 Verkauf eines anderen Getränks
    const basis = await p.evaluate(() => { const g = sales.reduce((s, t) => s + Number(t.due || 0), 0); return Math.round(g * 100); });
    await p.evaluate((l) => { l.forEach((x) => sales.push(cleanTransaction(x))); saveAll(); }, [1, 2, 3, 4, 5].map((n) => mk(n, 'gweiss')));
    await analyse(); const vorG = await lesen('', 'Getränke'), vorA = await lesen('gweiss', ''), vorAlle = await lesen('', '');
    await nummer('gweiss', 'GW-2027'); await analyse();
    const nachG = await lesen('', 'Getränke'), nachA = await lesen('GW-2027', ''), nachAlle = await lesen('', '');
    pr(`${d}: Z3 Ausgangslage: der Artikel hat Umsatz im Filter „Artikel“ (Schulung: mit Vorführdaten)`, !/^0,00/.test(vorA), `${vorA} | ${vorG} | ${vorAlle} | Basis ${basis}`);
    pr(`${d}: Z3 nach der Nummernänderung: Filter „Warengruppe“ zeigt denselben Umsatz wie vorher`, nachG === vorG, `${vorG} -> ${nachG}`);
    pr(`${d}: Z3 nach der Nummernänderung: Filter „Artikel“ (neue Nummer) zeigt die alten Verkäufe`, nachA === vorA, `${vorA} -> ${nachA}`);
    pr(`${d}: Z3 Gesamtsumme unverändert, gespeicherte Verkäufe tragen weiter die alte Nummer`, nachAlle === vorAlle && (await p.evaluate(() => sales.filter((t) => String(t.transactionId).startsWith('zw-')).every((t) => t.items[0].id === 'gweiss'))), `${vorAlle} -> ${nachAlle}`);
    // zweite Änderung (Kette) und nach Neuladen
    await nummer('GW-2027', 'GW-2028'); await k.lade(); await analyse(); const kette = await lesen('GW-2028', '');
    pr(`${d}: Z3 zweite Nummernänderung und Neuladen: alte Verkäufe bleiben beim Artikel`, kette === vorA, `${vorA} -> ${kette}`);
    // Gegenprobe: gibt es wieder einen Artikel mit der alten Nummer, gehören die alten Verkäufe ihm
    await p.evaluate(() => { articles.push(cleanArticle({ id: 'gweiss', name: 'Neuer Artikel alte Nummer', category: 'Speisen', price: 1, taxRate: 7 })); kcmArtikelGeloeschtMerken('gweiss', false); saveAll(); });
    await analyse(); const wieder = await lesen('GW-2028', ''), alt = await lesen('gweiss', '');
    pr(`${d}: Z3 Gegenprobe – neuer Artikel mit der alten Nummer: keine Umleitung mehr`, /^0,00/.test(wieder) && alt === vorA, `${wieder} | ${alt}`);
    pr(`${d}: Z3 Zuordnung alt → neu ist Teil der Vollsicherung`, await p.evaluate(() => vollbackupZusatzUmfang().includes('kcm_artikelnummer_alias_v1')));
  },
});

ABSCHNITTE.push({
  code: (d) => { const m = lies(d + '/manager-sales-inventory-dashboard.js'); pr(`${d}: Z4 Kennung KC-PCM-BESTAND-TEXT, keine ungeschützte Ausgabe von Grund/Bemerkung/Einheit/Messwert mehr`, m.includes('KC-PCM-BESTAND-TEXT') && !/<td>\$\{row\.(reason|note)/.test(m) && !/<td>\$\{item\.(unit|measure)/.test(m)); },
  browser: async (k) => {
    const { p, d } = k;
    const BOESE = 'Lieferung <b data-zw="1">fett</b> & Co <img src=x onerror="window.__zw=1">';
    const zumBestand = async () => { await p.evaluate(() => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'dashboard').click(); document.querySelector('[data-kc-dashboard="inventory"]')?.click(); }); await p.waitForTimeout(400); };
    // erst normal über die Oberfläche buchen (legt die Ablagen an) – zugleich die Gegenprobe mit harmlosem Text
    await zumBestand();
    const buch = await p.evaluate(() => { const n = document.getElementById('kcStockNote'), q = document.getElementById('kcStockQuantity'), kn = document.getElementById('kcStockBook'); if (!n || !q || !kn) return { felder: false }; n.value = 'Müller & Söhne'; q.value = '3'; kn.click(); return { felder: true }; }); await p.waitForTimeout(500);
    const j = await p.evaluate(() => document.getElementById('kcStockLedger').textContent.includes('Müller & Söhne'));
    pr(`${d}: Z4 Gegenprobe – normale Bemerkung „Müller & Söhne“ steht lesbar im Journal`, buch.felder && j, JSON.stringify(buch));
    const schluessel = await p.evaluate(() => Object.keys(localStorage).filter((x) => /stock/i.test(x)));
    // dann die Ablagen mit bösem Text füllen (wie aus einer zurückgespielten Sicherung) und neu laden
    await p.evaluate((t) => { const st = JSON.parse(localStorage.getItem('kcm_manager_stock_v1')); st[0].unit = t; st[0].measure = t; st[0].name = t; localStorage.setItem('kcm_manager_stock_v1', JSON.stringify(st)); const lk = 'kcm_manager_stock_ledger_v1'; const l = JSON.parse(localStorage.getItem(lk) || '[]'); l.push({ id: 'zw-1', time: new Date().toISOString(), stockId: st[0].id, quantity: 1, reason: t, note: t }); l.push({ id: 'zw-2', time: new Date().toISOString(), stockId: t, quantity: 1, reason: 'Zugang', note: '' }); localStorage.setItem(lk, JSON.stringify(l)); }, BOESE);
    await k.lade(); await p.evaluate(() => { window.__zw = 0; [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'dashboard').click(); document.querySelector('[data-kc-dashboard="inventory"]')?.click(); }); await p.waitForTimeout(900);
    const r = await p.evaluate((t) => { const b = document.querySelector('#kcStockTable')?.closest('section,div.kc-dashboard-panel,main') || document.body; return { ausgefuehrt: window.__zw || 0, elemente: document.querySelectorAll('[data-zw]').length + document.querySelectorAll('img[src="x"]').length, tabelle: document.getElementById('kcStockTable')?.textContent.includes(t), journal: document.getElementById('kcStockLedger')?.textContent.split(t).length - 1, karten: document.getElementById('kcStockCards')?.textContent.includes(t), zeilen: document.getElementById('kcStockLedger')?.querySelectorAll('tr').length }; }, BOESE);
    pr(`${d}: Z4 Ablagen des Bestands gefunden und Journal angezeigt`, schluessel.includes('kcm_manager_stock_v1') && r.zeilen >= 2, JSON.stringify({ schluessel, z: r.zeilen }));
    pr(`${d}: Z4 nichts wird ausgeführt, kein fremdes Element entsteht`, r.ausgefuehrt === 0 && r.elemente === 0, JSON.stringify(r));
    pr(`${d}: Z4 der Text steht wörtlich da (Tabelle, Karten, Journal: Name, Grund, Bemerkung)`, r.tabelle && r.karten && r.journal >= 4, JSON.stringify(r));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z5 Kennung KC-PCM-GRUNDEINSTELLUNG-MELDUNG, alter Satz „gilt erst nach“ ist weg`, app.includes('KC-PCM-GRUNDEINSTELLUNG-MELDUNG') && !app.includes('Sie gilt erst nach „Funktionskonfiguration speichern“')); },
  browser: async (k) => {
    const { p, d } = k;
    const druck = async () => { const t = await p.evaluate(() => new Date().toISOString()); await p.waitForTimeout(15); await p.evaluate(() => document.getElementById('featureConfigRecommended').click()); await p.waitForTimeout(300); return k.meldungenSeit(t); };
    await p.evaluate(() => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'featureConfig' || x.dataset.view === 'features')?.click(); renderFeatureConfig(); });
    // frischer Stand: nur „Rückgeldablauf verpflichtend“ weicht ab -> genau 1 Schalter
    const vor = await p.evaluate(() => { MANAGER_FEATURES.forEach((f) => { settings[f.key] = f.locked ? true : f.default !== false; }); settings.requireChangeFlow = false; renderFeatureConfig(); return settings.requireChangeFlow; });
    const m1 = await druck();
    pr(`${d}: Z5 nur „Rückgeldablauf verpflichtend“ weicht ab: Meldung nennt genau 1 Schalter`, vor === false && m1.length === 1 && /\(1 Schalter geändert\)/.test(m1[0].message), JSON.stringify(m1.map((x) => x.message)).slice(0, 260));
    pr(`${d}: Z5 Meldung sagt: wirkt sofort, bitte „Funktionskonfiguration speichern“ drücken`, m1.length === 1 && /wirkt im PC-Manager sofort/.test(m1[0].message) && /Funktionskonfiguration speichern/.test(m1[0].message) && !/gilt erst/.test(m1[0].message) && (await p.evaluate(() => settings.requireChangeFlow)) === true);
    // zwei weitere Schalter verstellen -> 2 Schalter
    await p.evaluate(() => { const frei = MANAGER_FEATURES.filter((x) => !x.locked && !x.hidden && x.default !== false && x.key !== 'requireChangeFlow').slice(0, 2); frei.forEach((x) => { settings[x.key] = false; }); renderFeatureConfig(); });
    const m2 = await druck(), m3 = await druck();
    pr(`${d}: Z5 zwei Schalter verstellt: Meldung nennt 2 Schalter`, m2.length === 1 && /\(2 Schalter geändert\)/.test(m2[0].message), JSON.stringify(m2.map((x) => x.message)).slice(0, 200));
    pr(`${d}: Z5 Gegenprobe – nichts abweichend: Warnung „es wurde nichts geändert“`, m3.length === 1 && m3[0].type === 'warning' && /nichts geändert/.test(m3[0].message), JSON.stringify(m3.map((x) => x.message)).slice(0, 200));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z6 Kennung KC-PCM-WIEDERHERSTELLEN-GANZ-ODER-GAR-NICHT`, app.includes('KC-PCM-WIEDERHERSTELLEN-GANZ-ODER-GAR-NICHT') && app.includes('kcAllesZurueck()')); },
  browser: async (k) => {
    const { p, d } = k; const krypto = require('crypto');
    const mitSumme = (o) => { const c = JSON.parse(JSON.stringify(o)); delete c.checksum; c.checksum = krypto.createHash('sha256').update(JSON.stringify(c), 'utf8').digest('hex'); return JSON.stringify(c); };
    const bild = () => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((x) => [x, localStorage.getItem(x)])));
    await p.evaluate(() => { settings.clubName = 'VORHER'; localStorage.setItem('kc_packages_v100', '[{"id":"ALT","componentIds":["grot"],"name":"alt"}]'); localStorage.setItem('kcm_exchange_log', '["alt"]'); saveAll(); });
    await k.lade();
    const B = JSON.parse(await p.evaluate(() => JSON.stringify(fullBackupObject())));
    const neu = (fn) => { const o = JSON.parse(JSON.stringify(B)); o.settings.clubName = 'AUS-SICHERUNG'; o.kombiPakete = [{ id: 'NEU', componentIds: ['grot'], name: 'neu' }]; fn(o); return o; };
    const spielen = async (o, warte) => { const t = await p.evaluate(() => new Date().toISOString()); await p.setInputFiles('#restoreFile', { name: 'zw.kcfullbackup', mimeType: 'application/octet-stream', buffer: Buffer.from(mitSumme(o)) }); await p.evaluate(() => el('restoreBackup').click()); await p.waitForTimeout(warte); return t; };
    for (const [name, aendern] of [['übergroße Zusatz-Ablage (Fehler erst nach dem Hauptspeichern)', (o) => { o.zusatzAblagen.kcm_exchange_log = JSON.stringify(['x'.repeat(12000000)]); }], ['übergroße Verkaufsliste (Hauptspeichern scheitert)', (o) => { o.sales = Array.from({ length: 45000 }, (_, n) => ({ transactionId: 'zw-g-' + n, bon: n + 1, time: '2026-12-06T10:00:00.000Z', endTime: '2026-12-06T10:00:00.000Z', registerId: 'KASSE-01', registerName: 'Kasse 1', method: 'cash', due: 3.5, total: 3.5, given: 5, change: 1.5, operator: 'Anna', items: [{ id: 'grot', name: 'Glühwein rot', qty: 1, price: 3.5, lineTotal: 3.5, category: 'Getränke', taxRate: 19 }] })); }]]) {
      const vor = await bild(); const t = await spielen(neu(aendern), 12000);
      const st = await p.evaluate(() => ({ status: el('restoreStatus').textContent, club: settings.clubName })); const nach = await bild(), ml = await k.meldungenSeit(t);
      const anders = Object.keys({ ...vor, ...nach }).filter((x) => vor[x] !== nach[x] && !/diagnos|heartbeat|lebenszeichen|kcm_sync_log|_seen|messages/i.test(x));
      pr(`${d}: Z6 ${name}: keine einzige Ablage geändert, Arbeitsstand ist der alte`, anders.length === 0 && st.club === 'VORHER', JSON.stringify({ anders, club: st.club }).slice(0, 240));
      pr(`${d}: Z6 ${name}: deutsche Meldung „NICHT eingespielt … nichts geändert“, kein englischer Text`, /NICHT eingespielt/.test(st.status) && /Es wurde nichts geändert/.test(st.status) && !/Failed to execute|quota/i.test(st.status) && ml.some((m) => m.type === 'error' && /NICHT eingespielt/.test(m.message)), st.status.slice(0, 160));
      await k.lade(); const neuGeladen = await p.evaluate(() => ({ club: settings.clubName, kombi: localStorage.getItem('kc_packages_v100'), log: localStorage.getItem('kcm_exchange_log') }));
      pr(`${d}: Z6 ${name}: auch nach dem Neuladen der alte Stand (Verein, Kombi)`, neuGeladen.club === 'VORHER' && /"ALT"/.test(neuGeladen.kombi), JSON.stringify(neuGeladen).slice(0, 200));
    }
    // Gegenprobe: eine passende Sicherung wird weiterhin ganz eingespielt
    await spielen(neu(() => {}), 5000); await k.frei().catch(() => {}); await p.waitForTimeout(500);
    const gut = await p.evaluate(() => ({ club: settings.clubName, kombi: localStorage.getItem('kc_packages_v100') }));
    pr(`${d}: Z6 Gegenprobe – passende Sicherung wird vollständig eingespielt (Verein und Kombi aus der Sicherung)`, gut.club === 'AUS-SICHERUNG' && /"NEU"/.test(gut.kombi), JSON.stringify(gut).slice(0, 200));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z7 Kennung KC-PCM-NUMMER-MIT-ALTLAST in Programm und Bestands-Modul`, app.includes('KC-PCM-NUMMER-MIT-ALTLAST') && lies(d + '/manager-sales-inventory-dashboard.js').includes('regelnFuerArtikel')); },
  browser: async (k) => {
    const { p, d } = k;
    const nummer = async (von, nach, ja) => { k.st.ja = ja; k.dialoge.length = 0; await p.evaluate(([v, n]) => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'articles').click(); loadArticle(articles.findIndex((a) => a.id === v)); el('aId').value = n; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); }, [von, nach]); await p.waitForTimeout(700); k.st.ja = true; await k.frei(); return k.dialoge.slice(); };
    const da = (id) => p.evaluate((i) => articles.some((a) => a.id === i), id);
    const last = await p.evaluate(() => ({ feuer: kcmNummerAltlasten('feuer'), frei: kcmNummerAltlasten('ZW-FREI-1'), hatFeuer: articles.some((a) => a.id === 'feuer'), hatApfel: articles.some((a) => a.id === 'apfel') }));
    pr(`${d}: Z7 Ausgangslage: Artikel „feuer“ und „apfel“ vorhanden, an „feuer“ hängen Bestandsregeln, an einer freien Nummer nichts`, last.hatFeuer && last.hatApfel && last.feuer.some((x) => /Bestandsregel/.test(x)) && last.frei.length === 0, JSON.stringify(last));
    // „feuer“ löschen (mit Sicherheitsabfrage), dann „apfel“ auf „feuer“ umnummerieren
    await p.evaluate(() => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'articles').click(); loadArticle(articles.findIndex((a) => a.id === 'feuer')); document.querySelector('#articleToolbar button[data-cmd="delete"]').click(); }); await p.waitForTimeout(600); await k.frei();
    pr(`${d}: Z7 „feuer“ ist gelöscht`, !(await da('feuer')));
    const nein = await nummer('apfel', 'feuer', false);
    pr(`${d}: Z7 Nummer des gelöschten Artikels: Rückfrage nennt die Altlasten`, nein.some((t) => /gehörte schon einmal zu einem anderen Artikel/.test(t) && /Bestandsregel/.test(t) && /Abbrechen = nichts speichern/.test(t)), JSON.stringify(nein).slice(0, 260));
    pr(`${d}: Z7 „Abbrechen“: nichts gespeichert, Artikel behält seine Nummer`, (await da('apfel')) && !(await da('feuer')));
    const ja = await nummer('apfel', 'feuer', true);
    pr(`${d}: Z7 „OK“: Nummer wird übernommen (wie bisher, jetzt aber bewusst)`, ja.some((t) => /gehörte schon einmal/.test(t)) && (await da('feuer')) && !(await da('apfel')));
    // Gegenprobe: freie Nummer ohne Altlast -> keine Rückfrage; unveränderte Nummer -> keine Rückfrage
    const freiNr = await nummer('feuer', 'ZW-FREI-1', false);
    pr(`${d}: Z7 Gegenprobe – freie Nummer ohne Altlast: keine Rückfrage, gespeichert`, !freiNr.some((t) => /gehörte schon einmal/.test(t)) && (await da('ZW-FREI-1')), JSON.stringify(freiNr).slice(0, 200));
    const gleich = await nummer('ZW-FREI-1', 'ZW-FREI-1', false);
    pr(`${d}: Z7 Gegenprobe – Speichern ohne Nummernänderung: keine Rückfrage`, !gleich.some((t) => /gehörte schon einmal/.test(t)), JSON.stringify(gleich).slice(0, 200));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z8 Kennung KC-PCM-ALTER-PREIS`, app.includes('KC-PCM-ALTER-PREIS') && app.includes('return active&&active.status!=="active"?Number(active.newPrice):Number(article.price||0);')); },
  browser: async (k) => {
    const { p, d } = k; const ID = 'eier';
    const wann = (plusMin) => p.evaluate((m) => { const t = new Date(Date.now() + m * 60000), z = (n) => String(n).padStart(2, '0'); return { datum: `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`, zeit: `${z(t.getHours())}:${z(t.getMinutes())}` }; }, plusMin);
    const aendere = async (preis, w) => { await p.evaluate(({ preis, w, ID }) => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'articles').click(); loadArticle(articles.findIndex((a) => a.id === ID)); el('priceNew').value = preis; el('priceValidDate').value = w.datum; el('priceValidTime').value = w.zeit; el('schedulePriceChange').click(); }, { preis, w, ID }); await p.waitForTimeout(350); await k.frei(); };
    const st = () => p.evaluate((ID) => ({ preis: articles.find((a) => a.id === ID).price, hist: articlePriceHistory(ID).map((h) => [h.oldPrice, h.newPrice, h.status]) }), ID);
    const start = (await st()).preis;
    await aendere('5,00', await wann(-1)); const a1 = await st();
    pr(`${d}: Z8 erste Änderung sofort: Alter Preis = Ausgangspreis`, a1.preis === 5 && a1.hist.length === 1 && a1.hist[0][0] === start && a1.hist[0][1] === 5, JSON.stringify(a1));
    await p.evaluate((ID) => { loadArticle(articles.findIndex((a) => a.id === ID)); el('aPrice').value = '6,00'; document.querySelector('#articleToolbar button[data-cmd="save"]').click(); }, ID); await p.waitForTimeout(500); await k.frei();
    await aendere('7,00', await wann(-1)); const a2 = await st();
    pr(`${d}: Z8 nach Preis 6,00 im Formular: nächste Änderung zeigt Alter Preis 6,00 (nicht 5,00)`, a2.preis === 7 && a2.hist[0][0] === 6 && a2.hist[0][1] === 7, JSON.stringify(a2));
    await aendere('8,00', await wann(600)); const a3 = await st();
    pr(`${d}: Z8 geplante Änderung: Alter Preis 7,00, Artikelpreis bleibt bis dahin 7,00`, a3.preis === 7 && a3.hist[0][0] === 7 && a3.hist[0][1] === 8 && a3.hist[0][2] === 'scheduled', JSON.stringify(a3.hist[0]));
    // Gegenprobe: fälliger, noch nicht angewendeter Eintrag geht dem Artikelpreis vor (wie bisher)
    const g = await p.evaluate((ID) => { const a = articles.find((x) => x.id === ID); const h = articlePriceHistory(ID)[0]; const merk = h.validFrom; h.validFrom = new Date(Date.now() - 60000).toISOString(); const w = effectivePrice(a); h.validFrom = merk; return { w, ohne: effectivePrice(a) }; }, ID);
    pr(`${d}: Z8 Gegenprobe – fälliger, noch nicht angewendeter Eintrag zählt (8,00), sonst der Artikelpreis (7,00)`, g.w === 8 && g.ohne === 7, JSON.stringify(g));
    await k.lade(); const a4 = await st();
    pr(`${d}: Z8 nach dem Neuladen unverändert (Preis 7,00, drei Einträge)`, a4.preis === 7 && a4.hist.length === 3, JSON.stringify(a4));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z9 Kennung KC-PCM-HALBGRUPPE-NUR-ECHTE`, app.includes('KC-PCM-HALBGRUPPE-NUR-ECHTE') && app.includes('g.halfGroup!==false&&(g.halfGroup===true')); },
  browser: async (k) => {
    const { p, d } = k; const G = (c) => `#groupToolbar button[data-cmd="${c}"]`;
    const gruppe = async (suchName, felder) => { await p.evaluate(([n, f, neuSel]) => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'groups').click(); if (n === null) document.querySelector(neuSel).click(); else loadGroup(groups.findIndex((g) => g.name === n)); if (f.id != null) el('gId').value = f.id; if (f.name != null) el('gName').value = f.name; if (f.sort != null) el('gSort').value = f.sort; }, [suchName, felder, G('new')]); await p.waitForTimeout(150); await p.evaluate((s) => document.querySelector(s).click(), G('save')); await p.waitForTimeout(500); await k.frei(); };
    const st = () => p.evaluate(() => Object.fromEntries(groups.map((g) => [g.name, [g.id, g.halfGroup, kcHalbGruppe(g.name)]])));
    const s0 = await st();
    pr(`${d}: Z9 Ausgangslage: „Speisen“ (WG02) und „Getränke“ (WG01) mit halben Portionen`, s0['Speisen']?.[0] === 'WG02' && s0['Speisen'][2] === true && s0['Getränke']?.[2] === true, JSON.stringify(s0));
    // echte Gruppe: Name und Nummer ändern -> Kennzeichen bleibt
    await gruppe('Speisen', { id: 'WG20', name: 'Imbiss' });
    // neue Gruppe mit der frei gewordenen Nummer
    await gruppe(null, { id: 'WG02', name: 'Deko', sort: '90' });
    const s1 = await st();
    pr(`${d}: Z9 umbenannte echte Gruppe „Imbiss“ (WG20) behält die halben Portionen`, s1['Imbiss']?.[0] === 'WG20' && s1['Imbiss'][2] === true, JSON.stringify(s1['Imbiss']));
    pr(`${d}: Z9 neue Gruppe „Deko“ mit Nummer WG02: keine halben Portionen`, s1['Deko']?.[0] === 'WG02' && s1['Deko'][1] === false && s1['Deko'][2] === false, JSON.stringify(s1['Deko']));
    await k.lade(); const s2 = await st();
    pr(`${d}: Z9 nach dem Neuladen genauso (Deko ohne, Imbiss und Getränke mit)`, s2['Deko']?.[2] === false && s2['Imbiss']?.[2] === true && s2['Getränke']?.[2] === true && !s2['Speisen'], JSON.stringify(s2));
    // „Deko“ nur umbenennen -> bleibt ohne; Gegenprobe: heißt eine Gruppe wieder „Speisen“, hat sie halbe Portionen
    await gruppe('Deko', { name: 'Schmuck' }); const s3 = await st();
    pr(`${d}: Z9 „Deko“ → „Schmuck“ (Nummer bleibt WG02): weiter keine halben Portionen`, s3['Schmuck']?.[2] === false, JSON.stringify(s3['Schmuck']));
    await gruppe('Schmuck', { name: 'Speisen' }); await k.lade(); const s4 = await st();
    pr(`${d}: Z9 Gegenprobe – Gruppe heißt wieder „Speisen“: halbe Portionen (Standardname gilt immer)`, s4['Speisen']?.[2] === true && s4['Speisen'][1] === true, JSON.stringify(s4['Speisen']));
    // Gegenprobe alte Daten: Gruppe mit Nummer WG01 ohne Kennzeichen (Stand vor r181) gilt weiter als Halbgruppe
    const alt = await p.evaluate(() => { const g = cleanGroup({ id: 'WG01', name: 'Trinken' }), n = cleanGroup({ id: 'WG01', name: 'Trinken', halfGroup: false }); return [g.halfGroup, n.halfGroup]; });
    pr(`${d}: Z9 Gegenprobe – alte Daten ohne Kennzeichen (WG01 „Trinken“): weiterhin halbe Portionen; ausdrückliches „false“ bleibt`, alt[0] === true && alt[1] === false, JSON.stringify(alt));
  },
});

ABSCHNITTE.push({
  code: (d, app) => { pr(`${d}: Z10 Kennung KC-PCM-BESTAND-ABLAGE-BESCHAEDIGT in Modul und Programm (lesbare Namen)`, lies(d + '/manager-sales-inventory-dashboard.js').includes('KC-PCM-BESTAND-ABLAGE-BESCHAEDIGT') && app.includes('kcm_manager_stock_v1:"Bestand"')); },
  browser: async (k) => {
    const { p, d } = k;
    for (const [schluessel, wert, name] of [['kcm_manager_stock_v1', '[{"id":"zucker","na', 'Bestand'], ['kcm_manager_stock_ledger_v1', '{"kein":"Feld"}', 'Bestandsbuchungen']]) {
      await p.evaluate(([s, w]) => { Object.keys(localStorage).filter((x) => x.startsWith('kcm_beschaedigt:')).forEach((x) => localStorage.removeItem(x)); localStorage.setItem(s, w); }, [schluessel, wert]);
      k.js.length = 0; await k.lade();
      const r = await p.evaluate(([s]) => { [...document.querySelectorAll('.nav')].find((x) => x.dataset.view === 'dashboard').click(); document.querySelector('[data-kc-dashboard="inventory"]')?.click(); return { modul: !!window.KCManagerSalesInventoryDashboard, kopie: localStorage.getItem('kcm_beschaedigt:' + s), meldung: document.getElementById('kcmAblageBeschaedigt')?.textContent || '' }; }, [schluessel]); await p.waitForTimeout(400);
      const zeilen = await p.evaluate(() => document.querySelectorAll('#kcStockTable tr').length);
      pr(`${d}: Z10 ${schluessel} unlesbar: Modul läuft, Bestandstabelle wird angezeigt, keine Skriptfehler`, r.modul && zeilen > 0 && k.js.length === 0, JSON.stringify({ modul: r.modul, zeilen, js: k.js.slice(0, 1) }));
      pr(`${d}: Z10 ${schluessel} unlesbar: rote Meldung nennt „${name}“, Inhalt als Kopie aufgehoben`, r.kopie === wert && new RegExp(name).test(r.meldung), JSON.stringify({ kopie: r.kopie, m: r.meldung.slice(0, 120) }));
      await p.evaluate(([s]) => { localStorage.removeItem(s); localStorage.removeItem('kcm_beschaedigt:' + s); }, [schluessel]);
    }
    await k.lade(); const heil = await p.evaluate(() => ({ modul: !!window.KCManagerSalesInventoryDashboard, meldung: !!document.getElementById('kcmAblageBeschaedigt'), kopien: Object.keys(localStorage).filter((x) => x.startsWith('kcm_beschaedigt:')).length }));
    pr(`${d}: Z10 Gegenprobe – heile Ablagen: keine Meldung, keine Kopie`, heil.modul && !heil.meldung && heil.kopien === 0, JSON.stringify(heil));
  },
});

(async () => {
  for (const d of BAEUME) { const app = lies(d + '/app.js'); for (const a of ABSCHNITTE) if (a.code) a.code(d, app); }
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/pruefung-zwoelf-manager.test.cjs'));
  let pw; try { pw = require('playwright'); } catch (e) { console.log('  Browser-Teil übersprungen: Playwright fehlt'); }
  if (pw) {
    const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
    const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(dd); }); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
    const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
    try {
      for (const d of BAEUME) {
        console.log(`— ${d} —`);
        for (const a of ABSCHNITTE) {
          if (!a.browser) continue;
          // jeder Abschnitt bekommt einen frischen Manager (leerer Speicher)
          const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
          await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
          await ctx.routeWebSocket(/.*/, (ws) => ws.close());
          const p = await ctx.newPage(), js = [], dialoge = [], dateien = [], st = { ja: true };
          p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => { dialoge.push(dl.message()); (st.ja ? dl.accept() : dl.dismiss()).catch(() => {}); });
          p.on('download', async (dl) => { try { dateien.push({ name: dl.suggestedFilename(), pfad: await dl.path() }); } catch (e) { /* */ } });
          const bereit = () => p.waitForFunction(() => typeof articles !== 'undefined' && Array.isArray(articles) && articles.length > 0 && typeof kcmBetrag === 'function' && !!window.KCManagerMessages && !!window.KCManagerSalesInventoryDashboard, null, { timeout: 60000 });
          const frei = () => p.evaluate(() => { try { managerUnlocked = true; } catch (e) {} document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) {} }); });
          const lade = async () => { await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await bereit(); await p.waitForTimeout(d === 'pc-manager' ? 3000 : 6000); await bereit(); await frei(); };
          const meldungenSeit = (t0) => p.evaluate((t) => (window.KCManagerMessages?.history?.() || []).filter((m) => String(m.at) >= t).map((m) => ({ type: m.type, message: m.message })), t0);
          await lade();
          const k = { p, d, js, dialoge, dateien, st, lade, frei, meldungenSeit };
          await a.browser(k);
          pr(`${d}: keine Skriptfehler (Abschnitt ${ABSCHNITTE.indexOf(a) + 1})`, js.length === 0, js.slice(0, 2).join(' | '));
          await ctx.close();
        }
      }
    } finally { await b.close(); server.close(); }
  }
  console.log(`\n${n - f}/${n} bestanden`); process.exit(f ? 1 : 0);
})();
