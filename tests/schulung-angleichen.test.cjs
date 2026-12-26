/* KC-SCHULUNG-ANGLEICHEN / KC-SCHULUNG-FEST (r167, 22.12.2026) – N25 aus PRUEFUNG_FUENF.md. Aufruf: node tests/schulung-angleichen.test.cjs
   Die Schulungskasse ist eine Kopie der echten Kasse (ohne Feierabend), der Übungsmodus lässt sich auf keinem Weg abschalten. */
'use strict';
const fs = require('fs'), path = require('path');
const H = require('./hilfe-kasse-browser.cjs'), { W, lies } = H, pr = H.pruefer();
(async () => {
  pr('Test läuft in der Kassen-Prüfung (CI)', lies('.github/workflows/kassen-marktbetrieb.yml').includes('node tests/schulung-angleichen.test.cjs'));
  let A = null; try { A = require('../tools/schulung-angleichen.cjs'); } catch (e) { /* alter Stand */ }
  const ab = A ? A.abweichungen() : ['Werkzeug fehlt'];
  pr('Schulungskasse = echte Kasse bis auf die festgelegten Unterschiede', ab.length === 0, ab.slice(0, 5).join(' | '));
  pr('app.js und styles.css byte-gleich', ['app.js', 'styles.css'].every((d) => lies('pos/' + d) === lies('schulung/pos/' + d)));
  const si = lies('schulung/pos/index.html'), sw = lies('schulung/pos/service-worker.js'), da = (d) => fs.existsSync(path.join(W, 'schulung/pos', d));
  pr('Fehlende Module da: Kassenprotokoll, Programm-Version, Scanner-Status', ['kc-kassenprotokoll.js', 'kc-programm-version.js', 'kc-scanner-status.js'].every((d) => da(d) && si.includes(d) && sw.includes(d)));
  pr('Feierabend fehlt bewusst (Datei, Seite, Offline-Liste)', !da('kc-feierabend.js') && !si.includes('kc-feierabend.js') && !sw.includes('kc-feierabend.js'));
  const liste = [...sw.slice(sw.indexOf('const ASSETS=['), sw.indexOf('];')).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const fehlt = liste.filter((x) => x !== './' && !da(x.split('?')[0]));
  pr('Offline-Liste: jede Datei vorhanden', liste.length > 200 && fehlt.length === 0, fehlt.slice(0, 3).join(' | '));
  pr('Echte Kasse ist nie fest im Übungsmodus', !lies('pos/index.html').includes('KC_SCHULUNG_FEST') && !lies('rechner/index.html').includes('KC_SCHULUNG_FEST'));

  const master = { registerId: 'KASSE-01', pinLockEnabled: false, trainingMode: false };
  for (const adresse of ['', '?schulung=0', '?schulung=1']) {
    await H.mitKasse(['schulung/pos'], async (p, seite, js) => {
      const r = await p.evaluate(async () => {
        const o = {}, w = (ms) => new Promise((x) => setTimeout(x, ms)), zu = () => document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        await window.__kcTxHydrated; zu(); state.operatorConfirmedForSale = true; state.cart = []; OFFERS = []; window.confirm = () => true;
        const an = () => state.master.trainingMode === true && document.body.classList.contains('training-mode');
        o.start = an(); o.band = !!document.getElementById('kcSchulungBand'); o.gespeichert = JSON.parse(localStorage.getItem('kc_master_v040')).trainingMode;
        document.getElementById('trainingModeBtn').click(); document.getElementById('trainingModeTopBtn').click(); setTrainingMode(false); o.knopf = an();
        document.getElementById('rushModeBtn').click(); await w(100); o.stoss = an() && state.master.rushMode === true;
        const buche = async () => { const vorT = readTrainingTransactions().length, vorE = readTransactions().length; state.cart = []; addConfiguredProduct(PRODUCTS.find((x) => x.id === 'grot'), null); state.given = 20; await completeSale('cash', { silent: true }); zu(); await w(100); return [readTrainingTransactions().length - vorT, readTransactions().length - vorE]; };
        o.verkaufStoss = await buche(); document.getElementById('rushModeBtn').click(); await w(100); o.verkauf = await buche();
        // Stammdaten vom Manager / Sicherung: schreiben den Modus auf „aus“
        const m = JSON.parse(localStorage.getItem('kc_master_v040')); m.trainingMode = false; m.allowTraining = false; localStorage.setItem('kc_master_v040', JSON.stringify(m));
        applyMasterSettings(); o.stammdaten = an(); state.master = { ...state.master, trainingMode: false }; state.master.trainingMode = false; applyModes(); o.sicherung = an(); o.verkaufDanach = await buche();
        o.konten = kcAccounts().map((k) => k.id);
        o.feierabend = !!window.KCFeierabend || /Feierabend/.test(document.getElementById('moreDialog')?.textContent || '');
        o.scanner = !!window.KCScannerStatus; o.version = !!window.KCProgrammVersion;
        state.master.kassenprotokoll = true; const vorP = window.KCKassenprotokoll?.wartend().length; window.KCMessageCore.add('Testwarnung Schulung', 'warning'); await w(100); o.protokoll = [vorP, window.KCKassenprotokoll?.wartend().length];
        zu(); openWithdrawal(); await w(200); o.entnahmeAlt = !!document.getElementById('withdrawAmountAnders'); o.entnahme = [...document.querySelectorAll('#withdrawDialog [data-withdraw-reason]')].map((b) => b.dataset.withdrawReason).join(','); zu();
        return o;
      });
      const T = `[${adresse || 'ohne Zusatz'}] `;
      pr(T + 'Übungsmodus an, Band sichtbar, gemeinsame Einstellungen der echten Kasse bleiben auf echt (r186)', r.start && r.band && r.gespeichert === false, JSON.stringify([r.start, r.band, r.gespeichert]));
      pr(T + 'Trainings-Knöpfe schalten nicht ab', r.knopf);
      pr(T + 'Stoßzeiten: Übung läuft weiter, Verkauf bleibt Übung', r.stoss && JSON.stringify(r.verkaufStoss) === '[1,0]', JSON.stringify([r.stoss, r.verkaufStoss]));
      pr(T + 'Verkauf nur als Übung, nie als Umsatz', JSON.stringify(r.verkauf) === '[1,0]', JSON.stringify(r.verkauf));
      pr(T + 'Stammdaten und Sicherung schalten nicht ab', r.stammdaten && r.sicherung && JSON.stringify(r.verkaufDanach) === '[1,0]', JSON.stringify([r.stammdaten, r.sicherung, r.verkaufDanach]));
      pr(T + 'Übungskonto „Testfirma“ da, Stadtmarketing wie in der Kasse', r.konten.includes('ACC-TESTFIRMA') && r.konten.includes('ACC-STADTMARKETING'), r.konten.join(','));
      pr(T + 'kein Feierabend, Scanner-Status und Programm-Version laufen', !r.feierabend && r.scanner && r.version, JSON.stringify([r.feierabend, r.scanner, r.version]));
      pr(T + 'Kassenprotokoll geladen, zeichnet in der Schulung nichts auf', JSON.stringify(r.protokoll) === '[0,0]', JSON.stringify(r.protokoll));
      pr(T + 'Entnahme wie an der echten Kasse', !r.entnahmeAlt && r.entnahme.length > 0, r.entnahme);
      pr(T + 'keine Skriptfehler', js.length === 0, js.slice(0, 2).join(' | '));
      const nach = await p.evaluate(() => localStorage.getItem('kc_master_v040')); await p.reload(); await p.waitForTimeout(3000);
      pr(T + 'nach Neuladen weiter Übung', await p.evaluate(() => state.master.trainingMode === true && JSON.parse(localStorage.getItem('kc_master_v040')).trainingMode !== true), String(nach).slice(0, 0));
    }, { master, adresse, uebung: true });
  }
  await H.mitKasse(['pos'], async (p) => {
    const r = await p.evaluate(() => { setTrainingMode(true); const an = state.master.trainingMode; setTrainingMode(false); return [an, state.master.trainingMode, kcAccounts().some((k) => k.id === 'ACC-TESTFIRMA'), !!document.getElementById('kcSchulungBand')]; });
    pr('Echte Kasse unverändert: Testmodus schaltbar, kein Übungskonto, kein Band', JSON.stringify(r) === '[true,false,false,false]', JSON.stringify(r));
  }, { master });
  pr.ende();
})().catch((e) => { console.log('FEHLER  Abbruch: ' + e.stack); process.exit(1); });
