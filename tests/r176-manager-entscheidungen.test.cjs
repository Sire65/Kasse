/* r176 (23.12.2026) – Entscheidungen des Betreibers vom 23.12.2026, Teil PC-Manager und EC-Taste (im Browser, echt und Schulung).
   Aufruf: node tests/r176-manager-entscheidungen.test.cjs
   E  KC-KASSE-EC-AUSGEBLENDET: Schalter „Kartenzahlung“ im PC-Manager und Taste „EC-Karte“ an der Kasse sind ausgeblendet, der Code bleibt.
   C  KC-PCM-CORE-KATALOG-HAUPTVERWALTER: Reiter „Core-Katalog“ nur für den Hauptverwalter.
   U  KC-PCM-UMSATZ-ERKLAERT: vier „Umsatz“-Zahlen mit eigenem Namen und „i“-Erklärung; die Zahlen selbst bleiben gleich. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const H = require('./hilfe-kasse-browser.cjs');
const W = path.join(__dirname, '..');
const pr = H.pruefer(8), lies = H.lies;

(async () => {
  console.log('— Quelltext —');
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const a = lies(d + '/app.js'), h = lies(d + '/index.html');
    pr(`${d}: E Schalter „Kartenzahlung“ bleibt im Code, ist aber ausgeblendet`, a.includes('{key:"showCard",label:"Kartenzahlung",group:"Zahlung",default:false,hidden:true}') && a.includes('MANAGER_FEATURES.filter(f=>!f.hidden)'));
    pr(`${d}: C Menüknopf und Seite „Core-Katalog“ tragen data-nur-hauptverwalter`, h.includes('data-view="corecatalog" data-nur-hauptverwalter') && h.includes('data-view-panel="corecatalog" data-nur-hauptverwalter') && a.includes('KC-PCM-CORE-KATALOG-HAUPTVERWALTER'));
    pr(`${d}: U Modul 1.0.0 eingebunden, Module mit neuer Kennung`, ['kc-umsatz-erklaerung.js?build=1.0.1', 'kc-mwst-manager.js?build=1.0.4', 'kc-dsfinvk-export.js?build=1.2.3', 'manager-sales-inventory-dashboard.js?build=0.1.3', 'styles.css?build=20261223-entscheidungen'].every((k) => h.includes(k)));
    pr(`${d}: U Finanzamt-Export nennt „Umsatz ohne Pfand“ mit „i“`, lies(d + '/kc-dsfinvk-export.js').includes('Umsatz ohne Pfand ${geld(b.zahlen.umsatz)}<button type="button" class="kc-umsatz-i" data-umsatz-i="export"') && lies(d + '/kc-dsfinvk-export.js').includes('<th>Umsatz ohne Pfand</th>'));
  }
  pr('Schulung: Erklär-Modul gleich dem echten', lies('pc-manager/kc-umsatz-erklaerung.js') === lies('schulung/pc-manager/kc-umsatz-erklaerung.js') && lies('pc-manager/kc-umsatz-erklaerung.js').includes('KC-PCM-UMSATZ-ERKLAERT'));
  for (const d of ['pos', 'schulung/pos']) pr(`${d}: E EC-Taste bleibt im Programm (index.html, app.js), Stil 0.9.29 blendet sie auf der Zahlen-Seite aus`, lies(d + '/index.html').includes('id="cardBtn"') && lies(d + '/app.js').includes('el("cardBtn").onclick') && lies(d + '/kc-oberflaechen-anwenden.css').includes('body.hide-card #kcZahlenEbene #cardBtn { display: none !important; }') && ['index.html', 'service-worker.js'].every((x) => lies(d + '/' + x).includes('kc-oberflaechen-anwenden.css?build=0.9.29')));
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/r176-manager-entscheidungen.test.cjs'));
  pr('Beschreibung vorhanden', ['KC-KASSE-EC-AUSGEBLENDET', 'KC-PCM-CORE-KATALOG-HAUPTVERWALTER', 'KC-PCM-UMSATZ-ERKLAERT'].every((k) => lies('ENTSCHEIDUNGEN_23_12.md').includes(k)));

  // —— Kasse: EC-Taste ——
  const lief = await H.mitKasse(['pos', 'schulung/pos'], async (p, seite, js) => {
    const r = await p.evaluate(async () => {
      const c = document.getElementById('cardBtn'), sicht = () => getComputedStyle(c).display, o = { da: !!c, haupt: c && sicht() };
      o.auf = !!(window.KCAufbau && KCAufbau.zahlenSeite(true)); await new Promise((f) => setTimeout(f, 300));
      o.inZahlenSeite = !!c.closest('#kcZahlenEbene'); o.zahlen = sicht(); o.text = [...document.querySelectorAll('#kcZahlenEbene button')].filter((k) => k.offsetParent).map((k) => k.textContent).join('|');
      document.body.classList.remove('hide-card'); o.gegenprobe = sicht(); document.body.classList.add('hide-card'); o.wiederAus = sicht();
      return o;
    });
    pr(`${seite}: E EC-Taste auf der Kassenseite nicht sichtbar`, r.da && r.haupt === 'none', JSON.stringify(r.haupt));
    pr(`${seite}: E EC-Taste auf der Zahlen-Seite nicht sichtbar (vorher „EC-Karte · in Vorbereitung“)`, r.auf && r.inZahlenSeite && r.zahlen === 'none' && !/EC-KARTE/i.test(r.text), `${r.auf} ${r.inZahlenSeite} ${r.zahlen}`);
    pr(`${seite}: E Gegenprobe – ohne die Kennzeichnung wäre die Taste da (Code bleibt)`, r.gegenprobe === 'flex' && r.wiederAus === 'none', `${r.gegenprobe}/${r.wiederAus}`);
    pr(`${seite}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
  });
  if (!lief) return pr.ende();

  // —— PC-Manager ——
  const pw = require('playwright');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const server = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, dd) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(dd); }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const PORT = server.address().port;
  const b = await pw.chromium.launch({ args: ['--no-proxy-server'] });
  try {
    for (const d of ['pc-manager', 'schulung/pc-manager']) {
      console.log(`— ${d} —`);
      const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await ctx.route('**/*', (q) => (q.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? q.continue() : q.abort()));
      await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await ctx.newPage(), js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (dl) => dl.accept().catch(() => {}));
      await p.goto(`http://127.0.0.1:${PORT}/${d}/index.html`); await p.waitForTimeout(3000);
      const r = await p.evaluate(async () => {
        const o = {}, pause = (ms) => new Promise((f) => setTimeout(f, ms));
        document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) { /* */ } }); document.body.classList.remove('manager-locked');
        const sichtbar = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none';
        // E
        renderFeatureConfig();
        o.eSchalter = !!document.querySelector('[data-feature-key="showCard"]'); o.eAndere = !!document.querySelector('[data-feature-key="showAccount"]');
        o.eWert = settings.showCard; o.eImCode = MANAGER_FEATURES.some((f) => f.key === 'showCard'); o.eText = /Kartenzahlung/.test(document.getElementById('featureConfigSections').textContent);
        document.getElementById('featureConfigRecommended')?.click(); o.eNachEmpfohlen = settings.showCard; o.eSchalterDanach = !!document.querySelector('[data-feature-key="showCard"]');
        // C
        const nav = document.querySelector('.nav[data-view="corecatalog"]'), seite = document.querySelector('[data-view-panel="corecatalog"]');
        const rolle = (x) => { syncSettings = { ...syncSettings, role: x }; loadSyncSettings(); };
        rolle('superadmin'); nav.closest('.nav-group') && setNavGroup(nav.closest('.nav-group'), true);
        o.cHauptNav = sichtbar(nav); nav.click(); o.cHauptSeite = seite.classList.contains('active') && sichtbar(seite);
        rolle('cashier');
        o.cKwNav = sichtbar(nav); o.cKwNavHidden = nav.hidden; o.cKwSeite = sichtbar(seite); o.cKwSeiteAktiv = seite.classList.contains('active');
        o.cKwAktiveSeite = (document.querySelector('.view.active') || {}).dataset?.viewPanel || '';
        nav.click(); await pause(100); o.cKwNachKlick = seite.classList.contains('active') && sichtbar(seite);
        o.cPinVerlangt = !!document.getElementById('authDialog')?.open;
        document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) { /* */ } }); try { kcPinWechselAbbrechen(); } catch (e) { /* */ } document.body.classList.remove('manager-locked');
        rolle('superadmin'); o.cWiederNav = sichtbar(nav); nav.click(); o.cWiederSeite = seite.classList.contains('active') && sichtbar(seite);
        // U
        document.querySelector('.nav[data-view="dashboard"]').click(); renderDashboard(); await pause(200);
        const dlg = () => document.getElementById('kcUmsatzDialog');
        const erklaerung = async (knopf) => { if (!knopf) return null; knopf.click(); await pause(60); const x = dlg(); const e = x && x.open ? { art: x.dataset.umsatzArt, titel: x.querySelector('h2').textContent, text: x.textContent } : null; if (x && x.open) x.querySelector('[data-umsatz-zu]').click(); await pause(30); return e && { ...e, zu: !dlg().open }; };
        const kachel = document.getElementById('kpiRevenue').closest('article');
        o.uKachel = kachel.querySelector('span').textContent.trim(); o.uKachelWert = document.getElementById('kpiRevenue').textContent;
        o.uSoll = money(filteredSales().reduce((s, x) => s + zeilenBetrag(x), 0));
        o.uI1 = await erklaerung(kachel.querySelector('[data-umsatz-i]'));
        o.uKnopf = (() => { const k = kachel.querySelector('[data-umsatz-i]'), m = k.getBoundingClientRect(); return { breit: Math.round(m.width), label: k.getAttribute('aria-label') }; })();
        document.querySelector('[data-kc-dashboard="analysis"]')?.click(); await pause(300);
        const ana = document.getElementById('kcAnaRevenue')?.closest('article');
        o.uAnalyse = ana ? ana.querySelector('span').textContent.trim() : ''; o.uI2 = await erklaerung(ana && ana.querySelector('[data-umsatz-i]'));
        document.querySelector('.nav[data-view="reports"]').click(); try { KCMwstManager.zeichneAuswertung(); } catch (e) { o.mwstFehler = String(e); } await pause(100);
        const mw = document.querySelector('#kcMwstAuswertung h3'); o.uSteuer = mw ? mw.textContent.trim() : ''; o.uI3 = await erklaerung(mw && mw.querySelector('[data-umsatz-i]'));
        o.uI4 = KCUmsatzErklaerung.zeigen('export') ? { titel: dlg().querySelector('h2').textContent, text: dlg().textContent } : null; dlg().close();
        o.uUnbekannt = KCUmsatzErklaerung.zeigen('gibt-es-nicht');
        o.uTexte = Object.entries(KCUmsatzErklaerung.TEXTE).map(([k, t]) => ({ k, titel: t.titel, voll: t.drin.length > 0 && t.ab.length > 0 && t.nicht.length > 0 && t.filter.length > 20 && t.kurz.length > 20 }));
        return o;
      });
      pr(`${d}: E kein Schalter „Kartenzahlung“ in der Funktionskonfiguration`, r.eSchalter === false && r.eText === false, JSON.stringify([r.eSchalter, r.eText]));
      pr(`${d}: E Gegenprobe – andere Schalter (Auf Konto) sind da, „Kartenzahlung“ steht weiter im Code`, r.eAndere === true && r.eImCode === true);
      pr(`${d}: E Kartenzahlung steht auf „aus“, auch nach „Empfohlen“`, r.eWert === false && r.eNachEmpfohlen === false && r.eSchalterDanach === false, JSON.stringify([r.eWert, r.eNachEmpfohlen]));
      pr(`${d}: C Hauptverwalter sieht den Reiter und kann ihn öffnen`, r.cHauptNav && r.cHauptSeite, JSON.stringify([r.cHauptNav, r.cHauptSeite]));
      pr(`${d}: C Kassenwart: Reiter und Seite sind weg, die offene Seite wechselt zum Dashboard`, !r.cKwNav && r.cKwNavHidden && !r.cKwSeite && !r.cKwSeiteAktiv && r.cKwAktiveSeite === 'dashboard', JSON.stringify([r.cKwNav, r.cKwNavHidden, r.cKwSeite, r.cKwSeiteAktiv, r.cKwAktiveSeite]));
      pr(`${d}: C Kassenwart: auch ein Klick per Programm öffnet die Seite nicht, die Master-PIN wird verlangt`, r.cKwNachKlick === false && r.cPinVerlangt === true, JSON.stringify([r.cKwNachKlick, r.cPinVerlangt]));
      pr(`${d}: C Gegenprobe – zurück als Hauptverwalter ist der Reiter wieder da`, r.cWiederNav && r.cWiederSeite);
      pr(`${d}: U Kachel heißt „Gesamtumsatz laut Kasse“ und hat ein „i“`, /^Gesamtumsatz laut Kasse/.test(r.uKachel) && !!r.uI1 && r.uI1.art === 'kasse' && r.uI1.zu, JSON.stringify([r.uKachel, r.uI1 && r.uI1.art]));
      pr(`${d}: U Gegenprobe – die Zahl selbst ist unverändert (gleiche Rechnung)`, r.uKachelWert === r.uSoll, `${r.uKachelWert} / ${r.uSoll}`);
      pr(`${d}: U Analyse heißt „Umsatz in der Analyse“ und hat ein „i“`, /^Umsatz in der Analyse/.test(r.uAnalyse) && !!r.uI2 && r.uI2.art === 'analyse', JSON.stringify([r.uAnalyse, r.uI2 && r.uI2.art]));
      pr(`${d}: U „Umsatz nach Steuersatz (Brutto, Netto, MwSt)“ hat ein „i“`, /Umsatz nach Steuersatz \(Brutto, Netto, MwSt\)/.test(r.uSteuer) && !!r.uI3 && r.uI3.art === 'steuer', JSON.stringify([r.uSteuer, r.uI3 && r.uI3.art, r.mwstFehler]));
      pr(`${d}: U Erklärung zum Finanzamt-Export vorhanden`, !!r.uI4 && /ohne Pfand/.test(r.uI4.titel) && /Pfand und Pfandrückzahlung/.test(r.uI4.text));
      const alle = [r.uI1, r.uI2, r.uI3, r.uI4];
      pr(`${d}: U jede Erklärung nennt „Enthalten“, „Abgezogen“, „Nicht enthalten“ und die Filter`, alle.every((x) => x && ['Enthalten', 'Abgezogen', 'Nicht enthalten', 'Welche Filter gelten?'].every((w) => x.text.includes(w))));
      pr(`${d}: U vier verschiedene Namen, alle Texte vollständig; unbekannte Kennung öffnet nichts`, new Set(r.uTexte.map((x) => x.titel)).size === 4 && r.uTexte.length === 4 && r.uTexte.every((x) => x.voll) && r.uUnbekannt === false, JSON.stringify(r.uTexte.map((x) => x.titel)));
      pr(`${d}: U „i“ ist beschriftet (Vorlesen) und groß genug`, r.uKnopf.breit >= 20 && /Erklärung: Gesamtumsatz laut Kasse/.test(r.uKnopf.label), JSON.stringify(r.uKnopf));
      pr(`${d}: keine Skriptfehler`, js.length === 0, js.slice(0, 2).join(' | '));
      if (d === 'pc-manager') { await p.evaluate(() => { document.querySelector('.nav[data-view="dashboard"]').click(); document.querySelector('[data-kc-dashboard="overview"]')?.click(); document.querySelector('#kpiRevenue').closest('article').querySelector('[data-umsatz-i]').click(); }); await p.waitForTimeout(300); await p.screenshot({ path: process.env.KC_BILD || '/dev/null' }).catch(() => {}); }
      await ctx.close();
    }
  } catch (e) { pr('Ablauf ohne Abbruch', false, String(e && e.stack || e).slice(0, 500)); }
  finally { await b.close(); server.close(); }
  pr.ende();
})();
