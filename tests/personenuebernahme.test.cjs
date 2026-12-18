/* KC-PERSONENUEBERNAHME: „Änderungen aus der Club-App“ im echten PC-Manager (beide Fassungen). Alle Antworten der
   Datenbank sind gestellt – es werden keine echten Personendaten gelesen oder geändert. */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const W = path.join(__dirname, '..');
let ok = 0, rot = 0;
const p = (n, g, i = '') => { if (g) ok++; else rot++; console.log(`${g ? '  OK   ' : 'FEHLER '} ${n}${g ? '' : ' – ' + i}`); };
const typen = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.join(W, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(W) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': typen[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const basis = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  p('Schulungs-PC-Manager hat dieselbe Fassung', fs.readFileSync(path.join(W, 'pc-manager/kc-person-change-intake.js'), 'utf8') === fs.readFileSync(path.join(W, 'schulung/pc-manager/kc-person-change-intake.js'), 'utf8'));
  for (const d of ['pc-manager', 'schulung/pc-manager']) {
    const c = await b.newContext({ viewport: { width: 1300, height: 900 }, serviceWorkers: 'block' });
    const s = await c.newPage(); const f = []; s.on('pageerror', (e) => f.push(e.message));
    // Gestellte Anmeldung + Datenbank, bevor irgendein Skript läuft; jeder Aufruf wird mitgezählt.
    await s.addInitScript(() => {
      window.__pi = { rpc: [], tab: [], fest: null };
      const mock = {
        istAngemeldet: () => true, holeZugriffsToken: () => '.' + btoa(JSON.stringify({ sub: 'test-admin' })) + '.',
        rufeTabelleAuf: async (pfad) => { window.__pi.tab.push(pfad); return [{ email: 'alt@example.org' }]; },
        rufeFunktionAuf: async (name, args) => { window.__pi.rpc.push({ name, args });
          if (name === 'kc_core_person_aenderungen_offen') return [
            { id: 'm1', person_id: 'Testperson Eins', art: 'Kontakt', schreibbar: true, felder: { email: 'neu@example.org' }, erwartet_schluessel: { kern: ['email'], manager: [] } },
            { id: 'm2', person_id: 'Testperson Zwei', schreibbar: false, felder: { landline: '02389 000' }, erwartet_schluessel: { kern: [], manager: ['phone'] } }];
          if (name === 'kc_core_person_aenderung_uebernehmen') return { ok: true, status: 'uebernommen' };
          return null; },
      };
      let echt; Object.defineProperty(window, 'KCSupabase', { configurable: true, get: () => (echt ? new Proxy(echt, { get: (t, k) => (k in mock ? mock[k] : t[k]) }) : mock), set: (v) => { echt = v; } });
    });
    await s.goto(`${basis}/${d}/index.html`); await s.waitForTimeout(6000);
    await s.evaluate(() => { document.body.classList.remove('manager-locked'); document.querySelectorAll('dialog[open]').forEach((x) => { try { x.close(); } catch (e) {} }); });
    const start = await s.evaluate(() => ({ v: window.KCPersonChangeIntake?.version, personen: window.__pi.rpc.filter((r) => r.name.startsWith('kc_core_person')).length, tab: window.__pi.tab.filter((t) => /kc_core_people|kc_core_club_memberships/.test(t)).length }));
    p(`${d}: Baustein 1.1.0 geladen`, start.v === '1.1.0', String(start.v));
    p(`${d}: beim Start werden keine Personendaten geholt`, start.personen === 0 && start.tab === 0, JSON.stringify(start));
    const knopf = await s.evaluate(() => { const k = document.querySelector('button.nav[data-view="person-intake"]'); return k ? { text: k.textContent, gruppe: k.closest('.nav-group')?.dataset.navGroup, anzahl: document.querySelectorAll('button.nav[data-view="person-intake"]').length } : null; });
    p(`${d}: Menüpunkt „Änderungen aus der Club-App“ einmal unter Stammdaten`, knopf && knopf.text === 'Änderungen aus der Club-App' && knopf.gruppe === 'masterdata' && knopf.anzahl === 1, JSON.stringify(knopf));
    await s.evaluate(() => document.querySelector('button.nav[data-view="person-intake"]').click());
    await s.waitForFunction(() => /neu@example\.org/.test(document.getElementById('personIntakeRows')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const offen = await s.evaluate(() => { const pan = document.querySelector('[data-view-panel="person-intake"]'); const sichtbar = [...document.querySelectorAll('.view')].filter((v) => !v.hidden && v.offsetParent !== null); return { da: !pan.hidden && pan.offsetParent !== null, andere: sichtbar.filter((v) => v !== pan).length, text: pan.textContent, a0: document.querySelector('[data-apply="0"]')?.disabled, a1: document.querySelector('[data-apply="1"]')?.disabled }; });
    p(`${d}: Ansicht öffnet sich allein`, offen.da && offen.andere === 0, JSON.stringify({ da: offen.da, andere: offen.andere }));
    p(`${d}: alt und neu stehen nebeneinander`, offen.text.includes('alt@example.org') && offen.text.includes('neu@example.org') && offen.text.includes('E-Mail'));
    p(`${d}: Übernehmen möglich, Festnetz gesperrt`, offen.a0 === false && offen.a1 === true && /gesperrt/.test(offen.text));
    s.once('dialog', (dlg) => dlg.dismiss());
    await s.evaluate(() => document.querySelector('[data-apply="0"]').click()); await s.waitForTimeout(600);
    p(`${d}: Rückfrage abgebrochen → nichts wird geschrieben`, await s.evaluate(() => window.__pi.rpc.filter((r) => r.name === 'kc_core_person_aenderung_uebernehmen').length) === 0);
    s.once('dialog', (dlg) => dlg.accept());
    await s.evaluate(() => document.querySelector('[data-apply="0"]').click());
    await s.waitForFunction(() => /übernommen und protokolliert/.test(document.querySelector('[data-view-panel="person-intake"]')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const auftrag = await s.evaluate(() => window.__pi.rpc.filter((r) => r.name === 'kc_core_person_aenderung_uebernehmen'));
    p(`${d}: Rückfrage bestätigt → genau ein Auftrag mit bisherigem Wert und Programm KC_MANAGER`, auftrag.length === 1 && auftrag[0].args.p_id === 'm1' && auftrag[0].args.p_entscheidung === 'uebernehmen' && auftrag[0].args.p_erwartet.kern.email === 'alt@example.org' && auftrag[0].args.p_programm === 'KC_MANAGER' && /^[0-9a-f-]{36}$/.test(auftrag[0].args.p_vorgang), JSON.stringify(auftrag).slice(0, 300));
    await s.evaluate(() => document.querySelector('button.nav[data-view="reports"]').click()); await s.waitForTimeout(500);
    const weg = await s.evaluate(() => { const pan = document.querySelector('[data-view-panel="person-intake"]'), rep = document.querySelector('[data-view-panel="reports"]'); return { panWeg: pan.hidden || pan.offsetParent === null, repDa: !!rep && rep.offsetParent !== null, knopfAktiv: document.querySelector('button.nav[data-view="person-intake"]').classList.contains('active') }; });
    p(`${d}: Wechsel zu einer anderen Ansicht blendet sie wieder aus`, weg.panWeg && weg.repDa && !weg.knopfAktiv, JSON.stringify(weg));
    await s.evaluate(() => document.querySelector('button.nav[data-view="person-intake"]').click()); await s.waitForTimeout(800);
    const wieder = await s.evaluate(() => { const pan = document.querySelector('[data-view-panel="person-intake"]'); return { da: pan.offsetParent !== null, andere: [...document.querySelectorAll('.view')].filter((v) => v !== pan && !v.hidden && v.offsetParent !== null).length }; });
    p(`${d}: erneutes Öffnen zeigt wieder nur diese Ansicht`, wieder.da && wieder.andere === 0, JSON.stringify(wieder));
    p(`${d}: keine Seitenfehler`, f.length === 0, f.join(' | '));
    if (process.env.KC_BILD && d === 'pc-manager') await s.screenshot({ path: process.env.KC_BILD });
    await c.close();
  }
  await b.close(); srv.close();
  console.log(`\n${ok}/${ok + rot} Prüfungen bestanden`);
  process.exit(rot ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
