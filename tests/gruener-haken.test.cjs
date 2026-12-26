// KC-KASSE-GRUENER-HAKEN (10.12.2026, Wunsch Hansi): Ist der Kassenton (🔊) aus, erscheint nach jedem
// gespeicherten Verkauf kurz ein großer grüner Haken. Mit Ton bleibt alles wie bisher.
// Mehr -> „✅ Grüner Haken“: ein-/ausschalten und Einblendezeit wählen (0,5–5 s, Auswahl statt Freitext).
// Echte Kasse und Schulungskasse im Browser, ohne Netz nach außen.
// Aufruf: node tests/gruener-haken.test.cjs
try{require.resolve('playwright')}catch(e){console.log('  ueberspringen: Playwright nicht installiert');process.exit(0)}
const { ohneUebungszwang } = require('./hilfe-kasse-browser.cjs');   // r167: Schulungskasse bucht sonst nur Übungsbons
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');

// --- statisch ---
for(const d of ['pos','schulung/pos']){
  const app=read(d+'/app.js');
  pruefe(d+': Haken erst nach dem Speichern, gleich nach dem Kassenton',/sicher\(\(\)=>playCompletedSaleSound\(\),"Ton"\);\n\s*sicher\(\(\)=>kcGruenerHakenZeigen\(\),"Grüner Haken"\);/.test(app));
  pruefe(d+': Knopf im Mehr-Fenster',read(d+'/index.html').includes('data-action="haken"')&&app.includes('if(action==="haken")return leaveMore(kcGruenerHakenEinstellungenOeffnen);'));
  pruefe(d+': neue app.js in Seite und Zwischenspeicher',read(d+'/index.html').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')&&read(d+'/service-worker.js').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht'));
}
for(const d of ['pos','schulung/pos']){
  const app=read(d+'/app.js'),rek=read(d+'/kc-reklamation.js');
  pruefe(d+': Haken bei Trinkgeld (Fenster und direkt)',/Trinkgeld gespeichert`\);\n\s*kcGruenerHakenZeigen\("Trinkgeld"\);/.test(app)&&/kcGruenerHakenZeigen\("Trinkgeld"\);\n\s*return setSystemHint\(`\$\{money\(betrag\)\} Trinkgeld sofort verbucht`/.test(app));
  pruefe(d+': Haken bei Entnahme/Reklamationsauszahlung',app.includes('kcGruenerHakenZeigen(record.reason==="Reklamation"?"Reklamationsauszahlung":"Entnahme");'));
  pruefe(d+': Haken bei Reklamation Ersatz/ohne Ausgleich',rek.includes("if (ergebnis !== 'auszahlung' && window.KCGruenerHaken) window.KCGruenerHaken.zeigen('Reklamation');"));
  pruefe(d+': Verkauf weiter nur bei Ton aus',app.includes('if(!einstellung.an||(!was&&!kcKassentonIstAus()))return false;'));
}
const block=p=>read(p).match(/\/\/ KC-KASSE-GRUENER-HAKEN[\s\S]*?window\.KCGruenerHaken=[^\n]*\n/)[0];
pruefe('Kasse und Schulung: gleicher Haken-Code',block('pos/app.js')===block('schulung/pos/app.js'));

const zu=async pg=>{await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await pg.waitForTimeout(300)};
const haken=pg=>pg.evaluate(()=>{const n=document.getElementById('kcGruenerHaken');if(!n)return {da:false};const r=n.getBoundingClientRect();
  let oben=false;try{oben=n.matches(':popover-open')}catch(e){oben=!('popover' in n)}
  return {da:n.classList.contains('sichtbar')&&getComputedStyle(n).display!=='none'&&r.width>200,oben,durch:getComputedStyle(n).pointerEvents==='none'}});
const verkaufe=async pg=>{
  const vorher=await pg.evaluate(()=>readTransactions().length);
  await pg.evaluate(async()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());state.cart=[];
    addConfiguredProduct(PRODUCTS.find(p=>Number(p.price)>0&&!p.deposits?.length)||PRODUCTS[0],null);state.given=100;await completeSale('cash',{})});
  await pg.waitForTimeout(150);
  return (await pg.evaluate(()=>readTransactions().length))===vorher+1;
};
const ton=(pg,an)=>pg.evaluate(a=>window.KCSoundCore.setEnabled(a),an);

(async()=>{
  await new Promise(r=>server.listen(8798,r));
  const browser=await chromium.launch();
  for(const seite of ['pos','schulung/pos']){
    const pg=await ohneUebungszwang(browser.newPage({viewport:{width:1280,height:800}}));
    // KC-KASSE-ABSCHLUSS-PRUEFUNG: Dieser Test prüft etwas anderes und schließt absichtlich mehrmals kurz hintereinander ab.
    // Die Plausibilitätsprüfung (eigener Test tests/abschluss-pruefung.test.cjs) meldet hier deshalb nichts.
    await pg.addInitScript(()=>{let v;Object.defineProperty(window,'KCAbschlussPruefung',{configurable:true,get:()=>v,set:x=>{v=x&&Object.assign({},x,{pruefe:()=>[]})}})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8798\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8798/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await zu(pg);await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}});
    await zu(pg);
    await pg.evaluate(()=>localStorage.removeItem('kc_gruener_haken_v1'));
    pruefe(seite+': Standard: Haken an, 1,5 s',JSON.stringify(await pg.evaluate(()=>window.KCGruenerHaken.einstellungen()))==='{"an":true,"sekunden":1.5}');

    // 1. Ton AN -> kein Haken (alles wie bisher)
    await ton(pg,true);
    pruefe(seite+': Ton an: Verkauf gespeichert',await verkaufe(pg));
    pruefe(seite+': Ton an: kein Haken',!(await haken(pg)).da);

    // 2. Ton AUS -> großer grüner Haken, über dem Meldungsfenster, Tippen geht durch
    await ton(pg,false);
    pruefe(seite+': Ton aus: Verkauf gespeichert',await verkaufe(pg));
    let h=await haken(pg);
    pruefe(seite+': Ton aus: großer grüner Haken sichtbar',h.da);
    pruefe(seite+': Haken liegt obenauf (auch über dem Meldungsfenster)',h.oben);
    pruefe(seite+': Haken fängt keine Berührung ab',h.durch);
    const farbe=await pg.evaluate(()=>getComputedStyle(document.querySelector('#kcGruenerHaken .kc-haken-kreis')).backgroundColor);
    pruefe(seite+': Haken ist grün',farbe==='rgb(22, 163, 74)',farbe);
    await pg.waitForTimeout(2100);
    pruefe(seite+': nach der Einblendezeit (1,5 s) wieder weg',!(await haken(pg)).da);

    // 3. Ton aus, aber Lautstärke 0 zählt auch als aus; Ton an + Lautstärke 0 ebenso
    await ton(pg,true);await pg.evaluate(()=>window.KCSoundCore.setVolume(0));
    await verkaufe(pg);
    pruefe(seite+': Lautstärke 0 gilt als Ton aus: Haken sichtbar',(await haken(pg)).da);
    await pg.evaluate(()=>window.KCSoundCore.setVolume(0.55));await ton(pg,false);await pg.waitForTimeout(2100);

    // 4. Mehr -> Grüner Haken: Einstellungen per Auswahl
    await pg.evaluate(()=>document.getElementById('moreDialog').showModal());await pg.waitForTimeout(200);
    pruefe(seite+': Mehr-Knopf zeigt Zustand „an“',/Grüner Haken: an/.test(await pg.textContent('.more-grid button[data-action="haken"]')));
    await pg.click('#kcMehrReiter [data-kc-reiter="einstellungen"]');await pg.click('#kcMehrEinst [data-kc-zeile="haken"] [data-kc-mehr]');await pg.waitForTimeout(250);
    pruefe(seite+': Einstellungsfenster offen',await pg.evaluate(()=>document.getElementById('kcHakenDialog')?.open===true));
    pruefe(seite+': zeigt: Ton gerade aus -> Haken erscheint',/Kassenton ist gerade AUS/.test(await pg.textContent('#kcHakenTonStand')));
    await pg.click('#kcHakenDialog [data-sekunden="0.5"]');
    pruefe(seite+': Einblendezeit 0,5 s gespeichert',(await pg.evaluate(()=>window.KCGruenerHaken.einstellungen().sekunden))===0.5);
    pruefe(seite+': gewählte Zeit markiert',(await pg.getAttribute('#kcHakenDialog [data-sekunden="0.5"]','aria-pressed'))==='true'&&(await pg.getAttribute('#kcHakenDialog [data-sekunden="1.5"]','aria-pressed'))==='false');
    await pg.click('#kcHakenDialog [data-haken="probe"]');await pg.waitForTimeout(100);
    pruefe(seite+': Vorschau zeigt den Haken',(await haken(pg)).da);
    await pg.waitForTimeout(1000);
    pruefe(seite+': Vorschau nach 0,5 s wieder weg',!(await haken(pg)).da);
    await pg.click('#kcHakenDialog [data-haken="aus"]');
    pruefe(seite+': Haken AUS gespeichert',(await pg.evaluate(()=>window.KCGruenerHaken.einstellungen().an))===false);
    await zu(pg);
    pruefe(seite+': Mehr-Knopf zeigt Zustand „aus“',/Grüner Haken: aus/.test(await pg.textContent('.more-grid button[data-action="haken"]')));

    // 5. Haken ausgeschaltet -> auch bei Ton aus kein Haken
    await verkaufe(pg);
    pruefe(seite+': ausgeschaltet: kein Haken trotz Ton aus',!(await haken(pg)).da);

    // 6. wieder an mit 0,5 s -> kurz sichtbar, dann weg
    await pg.evaluate(()=>window.KCGruenerHaken.speichern({an:true}));
    await verkaufe(pg);
    pruefe(seite+': wieder an: Haken sichtbar',(await haken(pg)).da);
    await pg.waitForTimeout(1000);
    pruefe(seite+': 0,5 s Einblendezeit eingehalten',!(await haken(pg)).da);

    // 7. ungültiger Speicherwert -> sichere Vorgabe
    await pg.evaluate(()=>localStorage.setItem('kc_gruener_haken_v1','{"sekunden":99}'));
    pruefe(seite+': ungültige Zeit -> 1,5 s',(await pg.evaluate(()=>window.KCGruenerHaken.einstellungen().sekunden))===1.5);
    await pg.evaluate(()=>localStorage.setItem('kc_gruener_haken_v1','kaputt'));
    pruefe(seite+': kaputter Speicher -> Standard',(await pg.evaluate(()=>window.KCGruenerHaken.einstellungen().an))===true);

    // 8. KC-KASSE-GRUENER-HAKEN-UEBERALL: Trinkgeld direkt -> Haken auch bei Ton AN (dort gibt es keinen Kassenton)
    await pg.evaluate(()=>{localStorage.removeItem('kc_gruener_haken_v1');window.KCGruenerHaken.speichern({an:true,sekunden:1.5})});
    await ton(pg,true);await zu(pg);await pg.waitForTimeout(400);
    const tipsVorher=await pg.evaluate(()=>tipRecords().length);
    await pg.evaluate(()=>{state.cart=[];setGiven(2);document.getElementById('tipBtn').click()});await pg.waitForTimeout(150);
    pruefe(seite+': Trinkgeld direkt gespeichert',(await pg.evaluate(()=>tipRecords().length))===tipsVorher+1);
    h=await haken(pg);
    pruefe(seite+': Trinkgeld: grüner Haken auch bei Ton an',h.da);
    pruefe(seite+': Trinkgeld: Haken sagt, was gespeichert ist',(await pg.getAttribute('#kcGruenerHaken','aria-label'))==='Trinkgeld gespeichert');
    await pg.waitForTimeout(2100);
    await pg.evaluate(()=>window.KCGruenerHaken.speichern({an:false}));
    await pg.evaluate(()=>{setGiven(1);document.getElementById('tipBtn').click()});await pg.waitForTimeout(150);
    pruefe(seite+': Trinkgeld bei ausgeschaltetem Haken: kein Haken',!(await haken(pg)).da);
    await pg.evaluate(()=>window.KCGruenerHaken.speichern({an:true}));

    await ton(pg,true);
    pruefe(seite+': keine Seitenfehler',errs.length===0,errs.slice(0,2).join(' | '));
    await pg.close();
  }
  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nGrüner Haken nach Verkauf, Trinkgeld, Entnahme, Reklamation (KC-KASSE-GRUENER-HAKEN): alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
