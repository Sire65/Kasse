/* KC-PRUEFUNG-ZWEI, Paket 3 (19.12.2026, r127): weitere Befunde der zweiten Prüfung.
   Kasse: Gutschein stornieren (nur unbenutzt, nur an der ausstellenden Kasse) · PIN beim Einrichten zweimal eingeben ·
   Rückgeld nach dem Verkauf groß sichtbar · Reklamation mit Auszahlung: Protokoll erst mit dem Bon, verworfener Bon = kein Eintrag ·
   Ersatz wird bei vollem Speicher nicht doppelt gebucht.
   PC-Manager: stornierte Gutscheine zählen weder als ausgegeben noch als eingelöst.
   Ohne echten Server (Netzsperre). */
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.join(__dirname, '..');
const lies = (d) => fs.readFileSync(path.join(W, d), 'utf8');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { let p = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith(path.sep) || (fs.existsSync(p) && fs.statSync(p).isDirectory())) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0, n = 0; const pr = (name, b, z = '') => { n++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${name}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };

(async () => {
  /* ---- PC-Manager: Gutschein-Übersicht ---- */
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const js = lies(d + '/kc-gutscheine-manager.js');
    const m = js.match(/const abgelaufen = [^\n]*\n[\s\S]*?const zustand = [\s\S]*?'offen';/);
    const box = {}; vm.createContext(box); vm.runInContext(m[0] + ';this.z=zustand;', box);
    const bis = new Date(Date.now() + 9e9).toISOString();
    pr(`${d}: stornierter Gutschein heißt „Storniert“, nicht „eingelöst“`, box.z({ amount: 20, balance: 0, expiresAt: bis, redemptions: [{ amount: 20, stornoAusstellung: true }] }) === 'storniert' && box.z({ amount: 20, balance: 0, expiresAt: bis, redemptions: [{ amount: 20 }] }) === 'eingeloest' && box.z({ amount: 20, balance: 20, expiresAt: bis, redemptions: [] }) === 'offen');
    pr(`${d}: Summen ohne stornierte, Filter „Storniert“ vorhanden`, js.includes('gueltige.reduce((s, g) => s + g.amount, 0)') && js.includes('gueltige.reduce((s, g) => s + (g.amount - g.balance), 0)') && lies(d + '/index.html').includes('<option value="storniert">Storniert</option>'));
  }

  const PORT = Number(process.env.P || 8970); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  const kontext = async (pinSperre) => { const c = await ohneUebungszwang(b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }));
    await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort())); await c.routeWebSocket(/.*/, (ws) => ws.close());
    await c.addInitScript((sperre) => { if (!localStorage.getItem('kc_master_v040')) localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', registerName: 'Kasse 1', pinLockEnabled: sperre })); }, pinSperre); return c; };
  const seiteAuf = async (c, adresse, start = true) => { const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message)); p.on('dialog', (d) => d.accept().catch(() => {}));
    await p.goto(`http://127.0.0.1:${PORT}/${adresse}`); await p.waitForTimeout(2600); if (start) { await p.getByText('KASSE STARTEN').click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(700); } return { p, js }; };
  try {
    for (const seite of ['pos', 'schulung/pos']) {
      const c = await kontext(false); const { p, js } = await seiteAuf(c, `${seite}/index.html`);
      const r = await p.evaluate(async () => {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        const aus = {}; const K = KCGutschein; const leer = () => { resetDiscount(); state.cart = []; state.given = 0; state.cashSelections = []; renderCart(); };
        const art = (id) => addConfiguredProduct(PRODUCTS.find((x) => x.id === id), null);
        const entnahmen = () => JSON.parse(localStorage.getItem('kc_cash_withdrawals_v018') || '[]');
        // --- Gutschein-Storno ---
        const g1 = K.ausstellen(20, 'gutschein'), g2 = K.ausstellen(10, 'gutschein');
        const offenVor = K.offeneVerpflichtung();
        K.einloesen(g2.code, 4, { bon: 'x' });
        const s1 = K.stornieren(g1.code, 'Test'), s1b = K.stornieren(g1.code, 'Test'), s2 = K.stornieren(g2.code, 'Test');
        const nach = K.finde(g1.code);
        aus.storno = s1.ok && s1.betrag === 20 && !s1b.ok && !s2.ok && K.zustand(nach) === 'storniert' && nach.balance === 0 && Math.abs(offenVor - K.offeneVerpflichtung() - 24) < 0.001;
        aus.stornoKeinEinloesen = K.einloesen(g1.code, 5, {}).ok === false && K.gutschreiben(g1.code, 5, {}).ok === false;
        aus.stornoVermerk = nach.redemptions.length === 1 && nach.redemptions[0].stornoAusstellung === true;
        // --- Rückgeld ---
        leer(); art('grot'); const preis = +grossTotal().toFixed(2); state.given = preis + 5; await completeSale('cash', {});
        const feld = document.getElementById('kcRueckgeld');
        aus.rueckgeld = !!feld && /RÜCKGELD/.test(feld.textContent) && feld.textContent.includes('5,00');
        art('grot'); aus.rueckgeldWeg = !document.getElementById('kcRueckgeld');
        state.given = +grossTotal().toFixed(2); await completeSale('cash', {});
        aus.ohneRueckgeld = !document.getElementById('kcRueckgeld');
        document.querySelectorAll('dialog[open]').forEach((d) => d.close());
        // --- Reklamation mit Auszahlung ---
        leer(); const e0 = entnahmen().length;
        await kcReklamationBuchenPosten([{ id: 'grot', optionId: null, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', '');
        aus.rekVorBon = entnahmen().length === e0 && state.cart.some((z) => z.refund && z.complaint && z.complaint.protokoll);
        leer();
        aus.rekVerworfen = entnahmen().length === e0;
        await kcReklamationBuchenPosten([{ id: 'grot', optionId: null, qty: 1 }], 'Kalt ausgegeben', 'auszahlung', '');
        const rec = await completeSale('cash', { silent: true });
        const e1 = entnahmen(), letzter = e1[e1.length - 1];
        const bon = readTransactions().slice(-1)[0];
        aus.rekMitBon = e1.length === e0 + 1 && letzter.reason === 'Reklamation' && letzter.complaint.outcome === 'auszahlung' && !!letzter.complaint.refundBon && letzter.complaint.refundBon === bon.bon;
        aus.rekBonSauber = !JSON.stringify(bon).includes('"protokoll"');
        // --- Ersatz bei vollem Speicher ---
        leer(); const t0 = readTransactions().length; const echt = Storage.prototype.setItem; let fehler = '';
        Storage.prototype.setItem = function (k, v) { if (k === 'kc_cash_withdrawals_v018') throw new DOMException('voll', 'QuotaExceededError'); return echt.call(this, k, v); };
        try { await kcReklamationBuchenPosten([{ id: 'grot', optionId: null, qty: 1 }], 'Kalt ausgegeben', 'ersatz', ''); } catch (e) { fehler = e.message; }
        Storage.prototype.setItem = echt;
        aus.ersatzEinmal = fehler === '' && readTransactions().length === t0 + 1; aus.ersatzFehler = fehler;
        return aus;
      });
      pr(`${seite}: unbenutzter Gutschein lässt sich stornieren, benutzter und schon stornierter nicht`, r.storno, JSON.stringify(r));
      pr(`${seite}: stornierter Gutschein ist nichts mehr wert (kein Einlösen, kein Gutschreiben)`, r.stornoKeinEinloesen);
      pr(`${seite}: Storno-Vermerk wird mit an die Sammelstelle gemeldet`, r.stornoVermerk);
      pr(`${seite}: Rückgeld steht nach dem Verkauf groß da`, r.rueckgeld);
      pr(`${seite}: Rückgeld-Feld weicht dem nächsten Artikel; ohne Rückgeld kein Feld`, r.rueckgeldWeg && r.ohneRueckgeld);
      pr(`${seite}: Reklamation mit Auszahlung schreibt vor dem Bon kein Protokoll`, r.rekVorBon);
      pr(`${seite}: verworfener Reklamations-Bon hinterlässt keinen Protokolleintrag`, r.rekVerworfen);
      pr(`${seite}: Protokoll entsteht mit dem Bon und nennt die Bonnummer`, r.rekMitBon && r.rekBonSauber);
      pr(`${seite}: Ersatz wird bei vollem Speicher genau einmal gebucht und meldet keinen Fehlschlag`, r.ersatzEinmal, r.ersatzFehler);
      // Gutschein-Storno über die Oberfläche
      const ui = await p.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const g = KCGutschein.ausstellen(15, 'gutschein'); KCGutscheinUI.oeffne(); KCGutscheinUI.zeichneListe();
        const knopf = document.querySelector(`[data-gs-storno="${g.code}"]`); if (!knopf) return { knopf: false };
        knopf.click(); for (let i = 0; i < 60 && !document.getElementById('confirmDialog').open; i++) await new Promise((x) => setTimeout(x, 100)); /* r128: vor der Rückfrage kurzer Abgleich mit dem Kassen-PC */ const frage = document.getElementById('confirmDialog').open, text = document.getElementById('confirmText').textContent; const davor = KCGutschein.zustand(KCGutschein.finde(g.code));
        document.getElementById('confirmAction').click(); await new Promise((x) => setTimeout(x, 100));
        return { knopf: true, frage, text, davor, danach: KCGutschein.zustand(KCGutschein.finde(g.code)), knopfWeg: !document.querySelector(`[data-gs-storno="${g.code}"]`) }; });
      pr(`${seite}: „Stornieren“ in der Gutscheinliste fragt nach und storniert dann`, ui.knopf && ui.frage && /15,00/.test(ui.text) && ui.davor === 'offen' && ui.danach === 'storniert' && ui.knopfWeg, JSON.stringify(ui));
      pr(`${seite}: keine Skriptfehler`, js.length === 0, js.join(' | '));
      await c.close();
    }
    // PIN zweimal eingeben
    {
      const c = await kontext(true); const { p } = await seiteAuf(c, 'pos/index.html');
      await p.evaluate(() => { const g = document.getElementById('fullscreenGate'); if (g) g.hidden = true; });
      await p.waitForSelector('#kcPinLockOverlay #kcPinInput:not([readonly])', { state: 'attached', timeout: 20000 }); await p.waitForTimeout(400);   // das Feld wird beim Öffnen noch einmal geleert
      const tippe = async (pin) => { for (const z of pin) await p.evaluate((t) => document.querySelector(`[data-pin-taste="${t}"]`).click(), z); await p.evaluate(() => document.getElementById('kcPinSubmit').click()); await p.waitForTimeout(350); };
      const lage = () => p.evaluate(() => ({ titel: document.querySelector('#kcPinLockOverlay div div')?.textContent || '', hash: !!localStorage.getItem('kc_pin_lock_hash_v1'), fehler: document.getElementById('kcPinError')?.textContent || '', da: !!document.getElementById('kcPinLockOverlay') }));
      await tippe('1234'); const a = await lage();
      pr('pos: nach der ersten Eingabe „PIN wiederholen“, noch nichts gespeichert', /wiederholen/.test(a.titel) && !a.hash && a.da, JSON.stringify(a));
      await tippe('1235'); const b2 = await lage();
      pr('pos: abweichende Wiederholung wird abgelehnt, nichts gespeichert', /stimmen nicht überein/.test(b2.fehler) && !b2.hash && /festlegen/.test(b2.titel), JSON.stringify(b2));
      await tippe('1234'); await tippe('1234'); await p.waitForTimeout(800); const c3 = await lage();
      pr('pos: zweimal dieselbe PIN wird gespeichert, Kasse ist offen', c3.hash && !c3.da, JSON.stringify(c3));
      await c.close();
    }
  } catch (e) { pr('Testlauf ohne Abbruch', false, e.message.split('\n')[0]); } finally { await b.close(); s.close(); }
  console.log(`\n${n - f}/${n} Prüfungen bestanden`); process.exit(f ? 1 : 0);
})();
