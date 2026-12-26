// KC-KASSE-KASSENFUNKTIONEN-QR (29.11.2026, Betreiber: "Bau den QR-Code, aber mit PIN-Abfrage")
// Der QR-Code CMD-KASSENFUNKTIONEN oeffnet an der Kasse die PIN-Abfrage des Geheimwegs. Erst mit richtiger PIN erscheint
// die Seite "Kassenfunktionen" (Tagesabschluss). Ohne oder mit falscher PIN oeffnet sich NICHTS.
// Echte Kasse und Schulungskasse im Browser; der Handscanner wird wie im Betrieb als Tastatur nachgestellt.
// Aufruf: node tests/kassenfunktionen-qr.test.cjs
try{require.resolve('playwright')}catch(e){console.log('  ueberspringen: Playwright nicht installiert');process.exit(0)}
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');

// Statisch: PC-Manager bietet die Karte zum Drucken an, Kasse laedt die aktuelle Buildkennung (auch im Zwischenspeicher; seit KC-KASSE-ABSCHLUSS-QR r79)
for(const d of ['pc-manager','schulung/pc-manager']){
  pruefe(d+': Karte „Kassenfunktionen-QR“ vorhanden',read(d+'/index.html').includes('id="kassenfunktionenCommandQr"')&&read(d+'/app.js').includes('const KASSENFUNKTIONEN_COMMAND="CMD-KASSENFUNKTIONEN";'));
  pruefe(d+': Bezahl-QR-Druck druckt die neue Karte nicht mit',read(d+'/styles.css').includes('body.print-checkout-qr .command-qr-card:not(#kassenfunktionenQrCard)'));
}
for(const d of ['pos','schulung/pos'])pruefe(d+': neue app.js in Seite und Zwischenspeicher',read(d+'/index.html').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')&&read(d+'/service-worker.js').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht'));

async function scanne(pg,code){await pg.evaluate(()=>document.activeElement&&document.activeElement.blur&&document.activeElement.blur());await pg.keyboard.type(code,{delay:5});await pg.keyboard.press('Enter');await pg.waitForTimeout(500);}
const sichtbar=(pg,sel)=>pg.evaluate(s=>{const n=document.querySelector(s);return !!(n&&!n.hidden&&n.getClientRects().length)},sel);
async function pin(pg,z){for(const t of z)await pg.click(`#kcPinEbene button[data-pin="${t}"]`);await pg.waitForTimeout(400);}

(async()=>{
  await new Promise(r=>server.listen(8794,r));
  const browser=await chromium.launch();
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    // KC-KASSE-ABSCHLUSS-PRUEFUNG: Dieser Test prüft etwas anderes und schließt absichtlich mehrmals kurz hintereinander ab.
    // Die Plausibilitätsprüfung (eigener Test tests/abschluss-pruefung.test.cjs) meldet hier deshalb nichts.
    await pg.addInitScript(()=>{let v;Object.defineProperty(window,'KCAbschlussPruefung',{configurable:true,get:()=>v,set:x=>{v=x&&Object.assign({},x,{pruefe:()=>[]})}})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8794\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8794/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    // 03.12.2026: auf dem GitHub-Rechner kam die PIN-Sperre der Schulungskasse manchmal erst nach 6 s - dann lag sie
    // spaeter ueber den Kassenfunktionen. Bis zu 20 s warten, erscheint sie nicht (PIN-Sperre aus), geht es ohne weiter.
    // Erst tippen, wenn das Eingabefeld frei ist (readonly faellt 80 ms nach dem Oeffnen weg und leert das Feld dabei).
    await pg.waitForSelector('#kcPinLockOverlay #kcPinInput:not([readonly])',{state:'attached',timeout:20000}).catch(()=>{});
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');await pg.waitForTimeout(i?1500:300);}}   /* r127: neue PIN wird zweimal eingegeben */
    await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));

    await scanne(pg,'CMD-KASSENFUNKTIONEN');
    pruefe(seite+': Scan öffnet die PIN-Abfrage',await sichtbar(pg,'#kcPinEbene'));
    pruefe(seite+': ohne PIN keine Kassenfunktionen',!(await sichtbar(pg,'#kcFunktionenEbene')));
    // Erste Benutzung: PIN festlegen und wiederholen
    await pin(pg,'4711');await pin(pg,'4711');
    pruefe(seite+': nach PIN erscheinen die Kassenfunktionen',await sichtbar(pg,'#kcFunktionenEbene'));
    await pg.click('#kcFunktionenEbene button[data-funk="closing"]');await pg.waitForTimeout(800);
    pruefe(seite+': Tagesabschluss öffnet sich',await pg.evaluate(()=>!!document.querySelector('#closingDialog[open]')));
    await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));

    // Erneuter Scan: PIN wird WIEDER verlangt, falsche PIN oeffnet nichts
    await scanne(pg,'CMD-KASSENFUNKTIONEN');
    pruefe(seite+': erneuter Scan fragt wieder nach der PIN',await sichtbar(pg,'#kcPinEbene')&&!(await sichtbar(pg,'#kcFunktionenEbene')));
    await pin(pg,'0000');
    pruefe(seite+': falsche PIN öffnet nichts',!(await sichtbar(pg,'#kcFunktionenEbene')));
    await pin(pg,'4711');
    pruefe(seite+': richtige PIN öffnet die Kassenfunktionen',await sichtbar(pg,'#kcFunktionenEbene'));
    await pg.click('#kcFunktionenEbene .kc-ebene-zu');await pg.waitForTimeout(300);

    // Scanner mit amerikanischem Tastaturlayout: aus "-" wird "ß"
    await scanne(pg,'CMDßKASSENFUNKTIONEN');
    pruefe(seite+': Scanner mit falschem Tastaturlayout wird erkannt',await sichtbar(pg,'#kcPinEbene'));
    await pg.click('#kcPinEbene button[data-pin="✕"]');await pg.waitForTimeout(200);
    pruefe(seite+': keine Seitenfehler',errs.length===0,errs.slice(0,2).join(' | '));
    await pg.close();
  }
  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nKassenfunktionen-QR (KC-KASSE-KASSENFUNKTIONEN-QR): alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
