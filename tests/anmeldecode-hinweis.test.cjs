// KC-KASSE-ANMELDECODE-HINWEIS (08.12.2026, Hansi: Am Stand wurde für den Tagesabschluss der Anmeldecode der Kasse gescannt –
// „Bau die Meldung um. Wenn der Anmeldecode gescannt wird, Meldung ausgeben, dass für den Tagesabschluss die Rückseite der
// Kassenkarte gescannt werden muss.“). Echte Kasse und Schulungskasse, Handscanner als Tastatur. Kein Netz nach außen.
const http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');
for(const d of ['pos','schulung/pos']){
  pruefe(d+': app.js r92 in Seite und Zwischenspeicher',read(d+'/index.html').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')&&read(d+'/service-worker.js').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht'));
  pruefe(d+': Hinweis eingebaut',read(d+'/app.js').includes('KC-KASSE-ANMELDECODE-HINWEIS'));
}
let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('  Browserteil uebersprungen');process.exit(fehler?1:0)}
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
async function scanne(pg,code){await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.activeElement&&document.activeElement.blur&&document.activeElement.blur()});await pg.waitForTimeout(900);await pg.keyboard.type(code,{delay:3});await pg.keyboard.press('Enter');await pg.waitForTimeout(700);}
const meldung=pg=>pg.evaluate(()=>{const d=document.getElementById('messageDialog');return d&&d.open?{t:document.getElementById('messageTitle').textContent,x:document.getElementById('messageText').textContent}:null});
const TOKEN='TestGeheim_ABC123xyz';
(async()=>{
  await new Promise(r=>server.listen(8792,r));
  const browser=await chromium.launch();
  try{
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8792\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8792/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}});
    // 1. Anmeldecode, richtiges Layout
    await scanne(pg,`http://192.168.1.103:8090/pos/index.html?kcPort=47501&kcToken=${TOKEN}&kcRegisterId=KASSE-02`);
    let m=await meldung(pg);
    pruefe(seite+': Anmeldecode → „Das ist der Anmeldecode“',m?.t==='Das ist der Anmeldecode',JSON.stringify(m));
    pruefe(seite+': Hinweis auf die Rückseite der Kassenkarte für den Tagesabschluss',/Tagesabschluss/.test(m?.x||'')&&/RÜCKSEITE der Kassenkarte/.test(m?.x||''));
    pruefe(seite+': Zugangsschlüssel wird nicht angezeigt',!(m?.x||'').includes(TOKEN)&&!(await pg.evaluate(t=>document.body.innerText.includes(t),TOKEN)));
    // 2. Anmeldecode mit falschem Scanner-Layout (Sonderzeichen verdreht)
    // Ein Wiederholversuch: in der Schulungskasse stiehlt selten ein Hinweis kurz den Fokus, dann kommt der nachgestellte Scan
    // nur halb an (im Fehlerfall steht der Anfang „http“ noch im Sammelspeicher). Das betrifft den nachgestellten Scanner,
    // nicht die Erkennung: die wird mit dem vollständigen Text geprüft.
    const verdreht=`httpÖ--192.168.1.103Ö8090-pos-index.html_kcPort047501&kcToken0${TOKEN}`;
    await scanne(pg,verdreht);m=await meldung(pg);
    if(!m){await pg.evaluate(()=>{try{state.scanBuffer=''}catch(e){}});await scanne(pg,verdreht);m=await meldung(pg);}
    pruefe(seite+': auch bei falschem Scanner-Layout erkannt',m?.t==='Das ist der Anmeldecode',JSON.stringify(m));
    // 3. Andere unbekannte Codes wie bisher
    await scanne(pg,'XYZ12345');
    m=await meldung(pg);
    pruefe(seite+': anderer unbekannter Code wie bisher „Code nicht erkannt“',m?.t==='Code nicht erkannt'&&/XYZ12345/.test(m?.x||''),JSON.stringify(m));
    // 4. Rückseite (CMD-TAGESABSCHLUSS) öffnet weiter den Tagesabschluss
    await scanne(pg,'CMD-TAGESABSCHLUSS');
    pruefe(seite+': Rückseite der Kassenkarte öffnet den Tagesabschluss',await pg.evaluate(()=>!!document.getElementById('closingDialog')?.open));
    pruefe(seite+': keine Seitenfehler',!errs.length,errs.join(' | ').slice(0,200));
    await pg.close();
  }
  }finally{await browser.close();server.close()}
  console.log(fehler?`\n${fehler} Fehler`:'\nalle Pruefungen bestanden');process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
