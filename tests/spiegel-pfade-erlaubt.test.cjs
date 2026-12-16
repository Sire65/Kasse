/* Fund 08.12.2026: Die Stand-Brücke spiegelte /stand-geraete und /bargeld/tagesstand, die Cloud nahm sie aber nicht an –
   kc_stand_melden lässt nur Pfade aus kc_stand__spiegel_pfade() zu. Dieser Test hält Stand-Brücke, Fernmodus und die
   Liste der Cloud (neueste Migration) zusammen. */
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..'), lies = (f) => fs.readFileSync(path.join(W, f), 'utf8');
let fehler = 0; const p = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${!b && z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const mig = fs.readdirSync(path.join(W, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort()
  .filter((f) => /create or replace function public\.kc_stand__spiegel_pfade\(\)/.test(lies('supabase/migrations/' + f))).pop();
const def = lies('supabase/migrations/' + mig); const teil = def.slice(def.lastIndexOf('create or replace function public.kc_stand__spiegel_pfade()'));
const cloud = new Set((teil.slice(0, teil.indexOf('$$;')).match(/'\/[^']*'/g) || []).map((s) => s.slice(1, -1)));
const bruecke = [...lies('markt-kasse-suite/backend-source/stand-bruecke.js').matchAll(/^\s*\['(\/[^']+)',\s*'\/[^']*'/gm)].map((m) => m[1]);
const fern = (lies('pc-manager/kc-fernmodus.js').match(/const SPIEGEL = \[([^\]]*)\]/) || [])[1] || '';
p(`neueste Liste der Cloud gefunden (${mig})`, cloud.size >= 12);
p('Stand-Brücke spiegelt mindestens 12 Pfade', bruecke.length >= 12, String(bruecke.length));
for (const b of bruecke) p(`Cloud nimmt ${b} an`, cloud.has(b));
for (const f of (fern.match(/'\/[^']*'/g) || []).map((s) => s.slice(1, -1))) if (f !== '/gelduebergaben-bestaetigungen-abholen') p(`Fernmodus-Pfad ${f} wird gespiegelt`, cloud.has(f));
console.log(fehler ? `\n${fehler} Fehler` : '\nAlle Prüfungen bestanden'); process.exit(fehler ? 1 : 0);
