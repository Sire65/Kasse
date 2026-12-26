/* KC-KASSE-WARNFENSTER-BAR + KC-KASSE-KOPF-KLEIN (16.12.2026, Betreiber):
   „Baue im Warnfenster auch den Bar-Button inkl. Preis und Barcode ein. Wenn der geklickt wird, wird der Kauf direkt
    abgeschlossen und man muss nicht 2× klicken. Aber auch einen Button ‚Weiter verkaufen‘ … Oben nur rechts zwei
    wichtige Buttons, z. B. Ausgang und einen, der die Kopfzeile einblendet und alles größer anzeigt, dazu einen, der
    die Leiste wieder ausblendet, und nach kurzer Zeit von selber … die Infozeile etwas größer.“
   Geprüft in Kasse und Schulungskasse mit echten Klicks:
   A) Warnfenster: BAR-Taste mit Betrag und QR-Code, WEITER VERKAUFEN; rote Fläche tut nichts; Tipp genau beim
      Erscheinen tut nichts; BAR schließt den Verkauf über die echte BAR-Taste ab.
   B) Kopfzeile: Voreinstellung wie bisher; „Klein“ über MEHR → Einstellungen; Lämpchen bleiben sichtbar; Meldung groß;
      Leiste groß mit allen Knöpfen, „Zu“, Tipp daneben bucht nichts, geht von selbst zu; Warenkorb bleibt gleich groß. */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const BILD = process.env.BILD || '';
(async () => {
  const PORT = Number(process.env.P || 8994); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  const oeffnen = async (seite, touch) => {
    const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, hasTouch: touch, deviceScaleFactor: BILD ? 2 : 1 }));
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
    await c.routeWebSocket(/.*/, (ws) => ws.close());
    const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
    await p.addInitScript(() => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })); });
    await p.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`); await p.waitForTimeout(2500);
    await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(1000);
    // Der Vollbild-Hinweis („Kasse starten“) kommt im Testbrowser immer wieder – er gehört nicht zur Prüfung.
    await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' });
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    return { c, p, js };
  };
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      // ================= A) Warnfenster =================
      for (const touch of (seite === 'pos' ? [true, false] : [true])) {
        const n = `${seite} ${touch ? 'Finger' : 'Maus'}`;
        const { c, p, js } = await oeffnen(seite, touch);
        const tipp = async (x, y) => { if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); };
        const mitte = (sel) => p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
        const alarm = () => p.evaluate(() => document.body.classList.contains('kc-abschluss-alarm'));
        const stand = () => p.evaluate(() => ({ menge: state.cart.reduce((m, x) => m + (Number(x.qty) || 0), 0), bon: state.master.nextBon }));
        const fuellen = async () => { await p.evaluate(() => { state.cart = []; const a = PRODUCTS.find((x) => /Glühwein/.test(x.name) && x.price > 0); addConfiguredProduct(a, null); addConfiguredProduct(a, null); renderCart(); window.KCMengenfenster?.zu?.(); KCAbschlussErinnerung.setzeSekunden(15); }); };
        await fuellen(); const start = await stand();
        await p.waitForFunction(() => document.body.classList.contains('kc-abschluss-alarm'), null, { timeout: 25000 });
        const bar = await mitte('#kcAbschlussAlarm [data-kc-aa="bar"]');
        await tipp(bar.x, bar.y); await p.waitForTimeout(150);
        pr(`${n}: Tipp auf BAR genau beim Erscheinen wird verschluckt (kein versehentlicher Abschluss)`, await alarm() && (await stand()).menge === start.menge);
        await p.waitForTimeout(900);
        const bild = await p.evaluate(() => { const a = document.getElementById('kcAbschlussAlarm'), q = a.querySelector('.kc-aa-qr'), o = document.getElementById('checkoutQrMini');
          const dunkel = (cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 80 && d[i + 3] > 200) k++; return k; };
          const R = (e) => e.getBoundingClientRect(), ar = R(a), br = R(a.querySelector('[data-kc-aa="bar"]')), wr = R(a.querySelector('[data-kc-aa="weiter"]'));
          return { titel: a.querySelector('.kc-aa-titel').textContent, betrag: a.querySelector('.kc-aa-bar-betrag').textContent, gesamt: document.getElementById('grandTotal').textContent.replace(/\s+/g, ' ').trim(), art: a.querySelector('.kc-aa-bar-titel').textContent,
            weiter: a.querySelector('[data-kc-aa="weiter"]').textContent, qr: dunkel(q), qrOriginal: dunkel(o), qrSichtbar: !q.hidden && R(q).width >= 60,
            innen: br.left >= ar.left && br.right <= ar.right && wr.right <= ar.right && br.bottom <= ar.bottom && wr.bottom <= ar.bottom, barH: Math.round(br.height), weiterH: Math.round(wr.height), ueberlappt: !(br.right <= wr.left || wr.right <= br.left || br.bottom <= wr.top || wr.bottom <= br.top) }; });
        pr(`${n}: Fenster zeigt BAR mit Betrag (${bild.betrag}) und „Weiter verkaufen“`, /abschließen/.test(bild.titel) && /€/.test(bild.betrag) && bild.betrag === bild.gesamt && /BAR/.test(bild.art) && /WEITER VERKAUFEN/.test(bild.weiter), JSON.stringify(bild));
        pr(`${n}: derselbe QR-Code wie auf der BAR-Taste`, bild.qrSichtbar && bild.qr > 500 && bild.qr === bild.qrOriginal, `${bild.qr}/${bild.qrOriginal}`);
        pr(`${n}: beide Tasten groß (≥ 90 px hoch), im Fenster, überlappen nicht`, bild.innen && !bild.ueberlappt && bild.barH >= 90 && bild.weiterH >= 90, `${bild.barH}/${bild.weiterH}`);
        if (BILD && touch) await p.screenshot({ path: path.join(BILD, `warnfenster_${seite.replace('/', '_')}.png`) });
        const rot = await mitte('#kcAbschlussAlarm .kc-aa-titel');
        await tipp(rot.x, rot.y); await p.waitForTimeout(700);
        pr(`${n}: Tipp auf die rote Fläche schließt das Fenster nicht mehr`, await alarm() && (await stand()).menge === start.menge);
        const weiter = await mitte('#kcAbschlussAlarm [data-kc-aa="weiter"]');
        await tipp(weiter.x, weiter.y); await p.waitForTimeout(900);
        const nachWeiter = await stand();
        pr(`${n}: „Weiter verkaufen“ → Fenster weg, Warenkorb bleibt, nichts gebucht`, !(await alarm()) && nachWeiter.menge === start.menge && nachWeiter.bon === start.bon, JSON.stringify(nachWeiter));
        // zweiter Durchlauf: BAR im Fenster schließt den Verkauf ab
        await p.evaluate(() => KCAbschlussErinnerung.setzeSekunden(15));
        await p.waitForFunction(() => document.body.classList.contains('kc-abschluss-alarm'), null, { timeout: 25000 });
        await p.waitForTimeout(900);
        const bar2 = await mitte('#kcAbschlussAlarm [data-kc-aa="bar"]');
        await tipp(bar2.x, bar2.y); await p.waitForTimeout(1500);
        const fertig = await stand();
        pr(`${n}: BAR im Fenster → Verkauf mit EINEM Tipp abgeschlossen (Warenkorb leer, Bon gebucht)`, !(await alarm()) && fertig.menge === 0 && fertig.bon === start.bon + 1, JSON.stringify({ start, fertig }));
        await p.waitForTimeout(2500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
        await tipp(bar2.x, bar2.y); await p.waitForTimeout(500);
        pr(`${n}: danach arbeitet die Kasse normal weiter (Artikel-Tipp bucht)`, (await stand()).menge >= 1);
        // Vergleich: die echte BAR-Taste bucht genauso einen Bon
        await p.evaluate(() => { document.getElementById('payBtn').click(); }); await p.waitForTimeout(1200);
        pr(`${n}: echte BAR-Taste und Fenster-BAR gehen denselben Weg (je ein Bon)`, (await stand()).bon === start.bon + 2 && (await stand()).menge === 0);
        pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
        await c.close();
      }

      // ================= B) Kopfzeile =================
      const { c, p, js } = await oeffnen(seite, false); const n = seite;
      const sicht = (sel) => p.evaluate((q) => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }, sel);
      const lage = () => p.evaluate(() => { const R = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
        const nb = document.getElementById('notificationBar'); return { klein: document.body.classList.contains('kc-kopf-klein'), offen: document.body.classList.contains('kc-kopf-offen'), kopf: R(document.querySelector('.kc-bereich.kopf')), bon: R(document.querySelector('.kc-bereich.bon')), artikel: R(document.querySelector('.kc-bereich.artikel')), schrift: parseFloat(getComputedStyle(nb).fontSize), meldung: R(nb) }; });
      const ALLE = ['#secretTrigger', '#kcProgramStatusBtn', '#mirrorLayoutBtn', '#screenLockBtn', '#cashSoundBtn', '#timeClockBtn', '#dienstplanBtn', '#menuBtn'];
      const vorher = await lage();
      const alleDa = async () => { const r = []; for (const q of ALLE) r.push(await sicht(q)); return r; };
      const daVorher = await alleDa();   // was in dieser Kasse von jeher im Kopf steht (die Schulungskasse zeigt nicht alles)
      pr(`${n}: Voreinstellung „Immer ganz“ – Kopfzeile wie bisher, keine „Leiste“-Taste`, !vorher.klein && daVorher.filter(Boolean).length >= 6 && !(await sicht('#kcKopfAuf')), JSON.stringify(daVorher));
      // über MEHR → Einstellungen umstellen
      await p.evaluate(() => document.getElementById('moreDialog').showModal()); await p.waitForTimeout(250);
      await p.click('#kcMehrReiter [data-kc-reiter="einstellungen"]');
      await p.click('#kcMehrEinst [data-kc-zeile="kopf"] [data-kc-wert="klein"]'); await p.waitForTimeout(250);
      pr(`${n}: Zeile „Kopfzeile“ unter MEHR → Einstellungen stellt um und merkt es sich`, await p.evaluate(() => KCKopfKlein.an() && localStorage.getItem('kc-kopf-klein') === '1' && document.querySelector('#kcMehrEinst [data-kc-zeile="kopf"] .aktiv').dataset.kcWert === 'klein'));
      await p.evaluate(() => { document.getElementById('moreDialog').close(); setSystemHint('Erinnerung nach 45 Sekunden', 'info'); }); await p.waitForTimeout(400);
      const kl = await lage();
      pr(`${n}: klein – acht Knöpfe ausgeblendet, „Leiste“ und „Ausgang“ sichtbar`, kl.klein && (await alleDa()).every((x) => !x) && await sicht('#kcKopfAuf') && await sicht('#headerExitBtn'));
      const gr = await p.evaluate(() => ['kcKopfAuf', 'headerExitBtn'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(), k = document.querySelector('.kc-bereich.kopf').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), innen: r.top >= k.top - 1 && r.bottom <= k.bottom + 1 && r.right <= k.right + 1 }; }));
      pr(`${n}: beide Tasten deutlich größer als vorher (36×36) und ganz im Kopfbereich`, gr.every((x) => x.w >= 90 && x.h >= 44 && x.innen), JSON.stringify(gr));
      const led = await p.evaluate(() => { const k = document.querySelector('.kc-bereich.kopf').getBoundingClientRect(); return ['#kcLedBlock', '.supabase-led-group', '#kcHerz', '#kcLedBlock [data-led="scanner"]'].map((q) => { const e = document.querySelector('header.app-header ' + q); if (!e) return q + ':fehlt'; const r = e.getBoundingClientRect(); return q + ':' + (r.width > 0 && r.top >= k.top - 1 && r.bottom <= k.bottom + 1 && getComputedStyle(e).display !== 'none'); }).join(' '); });
      pr(`${n}: Lämpchen, Herz und Scanner bleiben sichtbar (Störung nie versteckt)`, !/false/.test(led) && /kcLedBlock:true/.test(led), led);
      pr(`${n}: Meldungszeile größer (Schrift ${vorher.schrift} → ${kl.schrift} px, Höhe ${vorher.meldung[3]} → ${kl.meldung[3]} px)`, kl.schrift >= 17 && kl.schrift >= vorher.schrift * 1.3 && kl.meldung[3] >= 46);
      pr(`${n}: Kopfbereich, Warenkorb und Artikel behalten Platz und Größe`, JSON.stringify([kl.kopf, kl.bon, kl.artikel]) === JSON.stringify([vorher.kopf, vorher.bon, vorher.artikel]), JSON.stringify([kl.kopf, vorher.kopf]));
      await p.evaluate(() => setSystemHint('Erinnerung nach 45 Sekunden – bitte den Verkauf abschließen, bevor der nächste Kunde an der Reihe ist und etwas bestellt', 'info')); await p.waitForTimeout(300);
      const lang = await p.evaluate(() => { const nb = document.getElementById('notificationBar').getBoundingClientRect(), k = document.querySelector('.kc-bereich.kopf').getBoundingClientRect(); return nb.top >= k.top - 1 && nb.bottom <= k.bottom + 1 && nb.height > 50; });
      pr(`${n}: lange Meldung läuft über mehrere Zeilen und bleibt im Kopfbereich`, lang);
      if (BILD) await p.screenshot({ path: path.join(BILD, `kopf_klein_${seite.replace('/', '_')}.png`) });
      // große Leiste
      await p.click('#kcKopfAuf'); await p.waitForTimeout(300);
      const of = await p.evaluate(() => { const h = document.querySelector('header.app-header').getBoundingClientRect(); const ids = ['secretTrigger', 'kcProgramStatusBtn', 'mirrorLayoutBtn', 'screenLockBtn', 'cashSoundBtn', 'timeClockBtn', 'dienstplanBtn', 'menuBtn', 'headerExitBtn', 'kcKopfAuf'];
        const r = ids.map((i) => { const e = document.getElementById(i), q = e.getBoundingClientRect(); return { i, w: Math.round(q.width), h: Math.round(q.height), innen: q.left >= h.left && q.right <= h.right + 1 && q.top >= h.top && q.bottom <= h.bottom + 1, name: e.dataset.kcKopfName || e.textContent.trim() }; });
        let ueber = 0; for (let a = 0; a < r.length; a++) for (let c2 = a + 1; c2 < r.length; c2++) { const A = document.getElementById(r[a].i).getBoundingClientRect(), B = document.getElementById(r[c2].i).getBoundingClientRect(); if (!(A.right <= B.left || B.right <= A.left || A.bottom <= B.top || B.bottom <= A.top)) ueber++; }
        return { offen: document.body.classList.contains('kc-kopf-offen'), breit: Math.round(h.width), r, ueber }; });
      pr(`${n}: „Leiste“ zeigt alle Knöpfe groß (≥ 110×80), beschriftet, ohne Überlappung`, of.offen && of.breit > 1200 && of.ueber === 0 && of.r.every((x) => x.w >= 110 && x.h >= 80 && x.innen && x.name), JSON.stringify(of.r.filter((x) => !(x.w >= 110 && x.h >= 80 && x.innen)).concat([{ ueber: of.ueber }])));
      if (BILD) await p.screenshot({ path: path.join(BILD, `kopf_offen_${seite.replace('/', '_')}.png`) });
      await p.click('#cashSoundBtn'); await p.waitForTimeout(200);
      pr(`${n}: „Ton“ schaltet um, Leiste bleibt offen`, (await lage()).offen);
      await p.click('#cashSoundBtn'); await p.click('#kcKopfAuf'); await p.waitForTimeout(250);
      pr(`${n}: „✕ Zu“ blendet die Leiste aus`, !(await lage()).offen && await sicht('#kcKopfAuf'));
      // Tipp daneben: schließt, bucht nichts
      await p.click('#kcKopfAuf'); await p.waitForTimeout(250);
      const kachel = await p.evaluate(() => { const k = [...document.querySelectorAll('#productGrid .product-tile')].find((x) => x.getBoundingClientRect().top > 220); const r = k.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.7 }; });
      const m0 = await p.evaluate(() => state.cart.length);
      await p.mouse.click(kachel.x, kachel.y); await p.waitForTimeout(400);
      pr(`${n}: Tipp neben die Leiste schließt sie und bucht nichts`, !(await lage()).offen && await p.evaluate(() => state.cart.length) === m0);
      await p.waitForTimeout(700); await p.mouse.click(kachel.x, kachel.y); await p.waitForTimeout(500);
      pr(`${n}: danach bucht ein Artikel-Tipp ganz normal`, await p.evaluate(() => state.cart.length) === m0 + 1);
      await p.evaluate(() => { window.KCMengenfenster?.zu?.(); state.cart = []; renderCart(); });
      // Funktion wählen: Fenster geht auf, Leiste zu
      await p.click('#kcKopfAuf'); await p.waitForTimeout(250);
      await p.click('#menuBtn'); await p.waitForTimeout(500);
      pr(`${n}: „Menü“ aus der Leiste öffnet das Menü, Leiste geht zu`, !(await lage()).offen && await p.evaluate(() => !!document.querySelector('dialog[open]')));
      await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
      // geht von selbst zu
      await p.click('#kcKopfAuf'); await p.waitForTimeout(250);
      const frist = await p.evaluate(() => KCKopfKlein.autoZuMs);
      await p.waitForTimeout(frist - 2500);
      const nochOffen = (await lage()).offen;
      await p.waitForTimeout(3200);
      pr(`${n}: Leiste geht nach ${frist / 1000} s ohne Tipp von selbst zu (vorher noch offen)`, nochOffen && !(await lage()).offen);
      // nach Neuladen bleibt „Klein“
      await p.reload(); await p.waitForTimeout(2500); await p.addStyleTag({ content: '#fullscreenGate{display:none!important}' }); await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(1000);
      pr(`${n}: Wahl bleibt nach dem Neuladen erhalten`, (await lage()).klein && await sicht('#kcKopfAuf'));
      await p.evaluate(() => KCKopfKlein.setze(false)); await p.waitForTimeout(300);
      const z = await lage();
      pr(`${n}: zurück auf „Immer ganz“ → wieder genau wie vorher`, !z.klein && JSON.stringify(await alleDa()) === JSON.stringify(daVorher) && !(await sicht('#kcKopfAuf')) && z.schrift === vorher.schrift && JSON.stringify(z.kopf) === JSON.stringify(vorher.kopf));
      pr(`${n}: keine Skriptfehler`, js.length === 0, js.join(' | ').slice(0, 200));
      await c.close();
    }
    for (const d of ['pos', 'schulung/pos']) pr(`${d}: Buildkennungen in Seite und Zwischenspeicher`, ['index.html', 'service-worker.js'].every((x) => { const t = fs.readFileSync(path.join(W, d, x), 'utf8');
      return ['app.js?build=0.31.3.6-r187-schulung-sendet-nicht', 'kc-abschluss-erinnerung.js?build=1.5.0', 'kc-abschluss-erinnerung.css?build=1.4.0', 'kc-kopf-klein.js?build=1.0.1', 'kc-bedienung-farbig.js?build=0.2.0'].every((k) => t.includes(k)); }));
    pr('Kasse und Schulungskasse: kc-kopf-klein.js und kc-abschluss-erinnerung.js gleich', ['kc-kopf-klein.js', 'kc-abschluss-erinnerung.js', 'kc-abschluss-erinnerung.css'].every((x) => fs.readFileSync(path.join(W, 'pos', x), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pos', x), 'utf8')));
  } finally { await b.close(); s.close(); }
  console.log(f ? `FEHLER: ${f}` : 'PASS kasse-warnfenster-kopf'); process.exit(f ? 1 : 0);
})();
