/* KC-ENDVERSION-ALLERGENE-NAEHRWERTE (01.12.2026, Betreiber: „Bau jetzt die Endversion … sämtliche bekannten Allergene und Nährwerte“).
 * Geprüft in Kasse, Schulungskasse, PC-Manager und Schulungs-PC-Manager (frisches Gerät, ohne Server, Netzsperre):
 *   - Rum, Amaretto, Feuerzangenbowle: alle 14 Allergene geklärt; Nährwerte wie belegt/berechnet
 *   - Eierlikörpunsch: Energie berechnet; Mettendchen Richtwerte; Glühwein Lieferantenwerte auch im PC-Manager
 *   - Kasse und PC-Manager haben dieselben Allergene und Nährwerte
 *   - Kasse-Infofenster: Feuerzangenbowle zeigt die Tabelle, Kartoffel mit Hering den Hinweis „keine Nährwerte … lose abgegeben“ */
const pw = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const OHNE_ECHTSERVER = ['--no-proxy-server', '--host-resolver-rules=MAP *.supabase.co 0.0.0.0, MAP *.supabase.com 0.0.0.0, MAP *.workers.dev 0.0.0.0, MAP speed.cloudflare.com 0.0.0.0, MAP api.github.com 0.0.0.0'];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const s = http.createServer((q, r) => { const p = path.join(W, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
let f = 0; const pr = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) f++; };
const ALLE = ['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk', 'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs'];
(async () => {
  const PORT = Number(process.env.P || 9003); await new Promise((r) => s.listen(PORT, r));
  const b = await pw.chromium.launch({ args: OHNE_ECHTSERVER });
  const stand = {};
  try {
    for (const [name, url, liste] of [['pos', '/pos/index.html', 'PRODUCTS'], ['schulung/pos', '/schulung/pos/index.html', 'PRODUCTS'], ['pc-manager', '/pc-manager/index.html', 'articles'], ['schulung/pc-manager', '/schulung/pc-manager/index.html', 'articles']]) {
      const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
      await c.route('**/*', (r) => (r.request().url().startsWith(`http://127.0.0.1:${PORT}/`) ? r.continue() : r.abort()));
      await c.routeWebSocket(/.*/, (ws) => ws.close());
      const p = await c.newPage(); const js = []; p.on('pageerror', (e) => js.push(e.message));
      await p.addInitScript(() => localStorage.setItem('kc_master_v040', JSON.stringify({ registerId: 'KASSE-01', pinLockEnabled: false })));
      await p.goto(`http://127.0.0.1:${PORT}${url}`); await p.waitForTimeout(3000);
      const d = await p.evaluate((l) => Object.fromEntries(eval(l).map((a) => [a.id, { al: (a.info || {}).allergens || {}, n: (a.info || {}).nutrition || {} }])), liste);
      stand[name] = d;
      const geklaert = (id) => ALLE.every((k) => /^(contained|traces|not-contained)$/.test(d[id]?.al?.[k] || ''));
      pr(`${name}: Rum, Amaretto, Feuerzangenbowle – alle 14 Allergene geklärt`, ['schussrum', 'schussamaretto', 'feuer'].every(geklaert));
      pr(`${name}: Rum 916 kJ / 221 kcal je 100 ml`, d.schussrum.n.energyKj === 916 && d.schussrum.n.energyKcal === 221 && d.schussrum.n.sugars === 0);
      pr(`${name}: Amaretto 752 kJ / 180 kcal (nur Energie)`, d.schussamaretto.n.energyKj === 752 && d.schussamaretto.n.energyKcal === 180 && d.schussamaretto.n.sugars == null);
      pr(`${name}: Feuerzangenbowle berechnet 505 kJ / 121 kcal, Zucker 12,7 g`, d.feuer.n.energyKj === 505 && d.feuer.n.energyKcal === 121 && d.feuer.n.sugars === 12.7, JSON.stringify(d.feuer.n));
      pr(`${name}: Feuerzangenbowle Sulfite enthalten, sonst nichts`, d.feuer.al.sulphites === 'contained' && ALLE.filter((k) => k !== 'sulphites').every((k) => d.feuer.al[k] === 'not-contained'));
      pr(`${name}: Eierlikörpunsch Energie 546 kJ / 131 kcal, Ei/Milch/Sulfite bleiben enthalten`, d.eier.n.energyKcal === 131 && d.eier.al.eggs === 'contained' && d.eier.al.milk === 'contained' && d.eier.al.sulphites === 'contained' && d.eier.al.fish === 'not-contained');
      pr(`${name}: Eierlikörpunsch alle 14 Allergene geklärt, Soja Spuren (Backkakao)`, geklaert('eier') && d.eier.al.soy === 'traces' && ['gluten', 'peanuts', 'nuts', 'sesame'].every((k) => d.eier.al[k] === 'not-contained'), JSON.stringify(d.eier.al));
      pr(`${name}: Mettendchen Richtwerte 315 kcal, Senf bleibt enthalten`, d.mettwurst.n.energyKcal === 315 && d.mettwurst.al.mustard === 'contained');
      pr(`${name}: Mettendchen alle 14 Allergene geklärt (Metzger: nur Senf)`, geklaert('mettwurst') && d.mettwurst.al.celery === 'not-contained');
      pr(`${name}: Glühwein rot/weiß mit Lieferantenwerten`, d.grot.n.energyKcal === 85 && d.gweiss.n.energyKcal === 84);
      pr(`${name}: Kartoffelcreme Ei, Milch, Senf, Sulfite enthalten`, ['eggs', 'milk', 'mustard', 'sulphites'].every((k) => d.knirpsecreme.al[k] === 'contained'));
      pr(`${name}: Kartoffel mit Hering ohne Nährwerte, Sulfite enthalten`, !Object.keys(d.hering.n).some((k) => d.hering.n[k] !== null && d.hering.n[k] !== '') && d.hering.al.sulphites === 'contained');
      if (name.endsWith('pos')) {
        await p.getByText('KASSE STARTEN').click().catch(() => {}); await p.waitForTimeout(600);
        const fenster = await p.evaluate(async () => { const zeige = async (id) => { document.querySelectorAll('dialog[open]').forEach((x) => x.close()); currentInfoProduct = PRODUCTS.find((x) => x.id === id); openFullProductInfo(); await new Promise((ok) => setTimeout(ok, 200)); return document.getElementById('productDetailsContent').innerText; };
          return { feuer: await zeige('feuer'), hering: await zeige('hering') }; });
        pr(`${name}: Infofenster Feuerzangenbowle zeigt Nährwerttabelle (121 kcal)`, /121 kcal/.test(fenster.feuer) && /12,7 g/.test(fenster.feuer), fenster.feuer.slice(fenster.feuer.indexOf('Nährwerte'), fenster.feuer.indexOf('Nährwerte') + 80).replace(/\s+/g, ' '));
        pr(`${name}: Infofenster Kartoffel mit Hering zeigt Hinweis statt leerer Tabelle`, /keine Nährwerte vor: hausgemacht und lose abgegeben/.test(fenster.hering) && !/Energie\s+– kJ/.test(fenster.hering));
      }
      pr(`${name}: keine Skriptfehler`, !js.filter((x) => !/Failed to fetch|Load failed|net::ERR|access control/.test(x)).length, js.join('|').slice(0, 200));
      await c.close();
    }
    const vergleich = (a, b2) => ['schussrum', 'schussamaretto', 'feuer', 'eier', 'mettwurst', 'grot', 'gweiss', 'hering', 'knirpsecreme', 'gruenkohl', 'sauerkraut'].filter((id) =>
      JSON.stringify(ALLE.map((k) => a[id].al[k] || 'not-checked')) !== JSON.stringify(ALLE.map((k) => b2[id].al[k] || 'not-checked')) || ['energyKj', 'energyKcal', 'sugars', 'fat'].some((k) => (a[id].n[k] ?? null) !== (b2[id].n[k] ?? null)));
    const abw = vergleich(stand.pos, stand['pc-manager']);
    pr('Kasse und PC-Manager: gleiche Allergene und Nährwerte', !abw.length, abw.join(','));
    const abw2 = vergleich(stand['schulung/pos'], stand['schulung/pc-manager']);
    pr('Schulungskasse und Schulungs-PC-Manager: gleiche Allergene und Nährwerte', !abw2.length, abw2.join(','));
  } catch (e) { console.log('ABBRUCH:', e && e.stack || e); f++; }
  await b.close(); s.close(); console.log(f ? `\n${f} FEHLER` : '\nAlles OK'); process.exit(f ? 1 : 0);
})();
