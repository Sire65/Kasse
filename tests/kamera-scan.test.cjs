// KC-KASSE-KAMERA-SCAN (09.12.2026, Hansi: Scanner laden nicht mehr – „Können wir das auch mit der Kamera machen?“ – „Knopf unter
// MEHR, nur ‚Kamera‘ nennen … kann der Scan dann auch direkt das Abschlussfenster aufmachen?“). Echte Kasse und Schulungskasse.
// Das Foto wird nachgestellt (Bild mit QR-Code, über die Dateiauswahl der Kamera übergeben). Kein Netz nach außen.
const http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');
pruefe('Kasse und Schulung haben dasselbe Kamera-Modul',read('pos/kc-kamera-scan.js')===read('schulung/pos/kc-kamera-scan.js'));
pruefe('QR-Leser jsQR mit Lizenz beigelegt (Apache-2.0, kostenlos)',read('pos/vendor/jsQR.js').includes('Apache License 2.0')&&/Apache License/.test(read('pos/vendor/jsQR.LICENSE'))&&read('pos/vendor/jsQR.js')===read('schulung/pos/vendor/jsQR.js'));
for(const d of ['pos','schulung/pos']){
  pruefe(d+': Modul eingebunden',read(d+'/index.html').includes('<script src="kc-kamera-scan.js?build=1.0.0"></script>'));
  const sw=read(d+'/service-worker.js');
  pruefe(d+': Modul und QR-Leser offline gespeichert',sw.includes('"./kc-kamera-scan.js?build=1.0.0"')&&sw.includes('"./vendor/jsQR.js?build=1.4.0"'));
}
pruefe('Rechner: kein Kamera-Knopf',!/kamera|jsQR/i.test(read('rechner/index.html')+read('rechner/service-worker.js')));
let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('  Browserteil uebersprungen');process.exit(fehler?1:0)}
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const meldung=pg=>pg.evaluate(()=>{const d=document.getElementById('messageDialog');return d&&d.open?{t:document.getElementById('messageTitle').textContent,x:document.getElementById('messageText').textContent}:null});
// „Foto“: QR-Code mit dem Zeichner der Kasse, mit Rand und leicht verkleinert auf ein größeres, graues Bild gesetzt
const foto=(pg,text)=>pg.evaluate(t=>{const q=document.createElement('canvas');q.width=q.height=300;
  if(t)window.KCQrCode.zeichne(q,t);
  const c=document.createElement('canvas');c.width=1600;c.height=1200;const g=c.getContext('2d');g.fillStyle='#b9b4aa';g.fillRect(0,0,1600,1200);
  g.fillStyle='#fff';g.fillRect(560,360,480,480);if(t)g.drawImage(q,600,400,400,400);return c.toDataURL('image/jpeg',0.85).split(',')[1]},text);
async function kamera(pg,bild){
  await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('moreDialog').showModal()});
  const [wahl]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#kcKameraBtn')]);
  await wahl.setFiles({name:'foto.jpg',mimeType:'image/jpeg',buffer:Buffer.from(bild,'base64')});
  await pg.waitForTimeout(1800);
}
(async()=>{
  await new Promise(r=>server.listen(8793,r));
  const browser=await chromium.launch();
  try{
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8793\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8793/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');await pg.waitForTimeout(1500);}
    await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}});
    const knopf=await pg.evaluate(()=>{const b=document.getElementById('kcKameraBtn');return b?{t:b.textContent.trim(),inMehr:!!b.closest('#moreDialog .more-grid')}:null});
    pruefe(seite+': Knopf „📷 Kamera“ unter MEHR, ohne Hinweis auf den Tagesabschluss',knopf&&knopf.t==='\u{1F4F7} Kamera'&&knopf.inMehr,JSON.stringify(knopf));
    // 1. Foto der Kassenkarten-Rückseite → Tagesabschluss öffnet direkt
    await kamera(pg,await foto(pg,'CMD-TAGESABSCHLUSS'));
    pruefe(seite+': Foto der Kassenkarten-Rückseite öffnet direkt den Tagesabschluss',await pg.evaluate(()=>!!document.getElementById('closingDialog')?.open),JSON.stringify(await meldung(pg)));
    pruefe(seite+': Kamera-Eingabe fragt die Rückkamera an',await pg.evaluate(()=>{const i=document.getElementById('kcKameraEingabe');return !!i&&i.getAttribute('capture')==='environment'&&i.accept==='image/*'}));
    pruefe(seite+': MEHR-Fenster ist zu',await pg.evaluate(()=>!document.getElementById('moreDialog').open));
    // 2. Foto ohne Code → verständliche Meldung, nichts passiert
    await kamera(pg,await foto(pg,''));
    let m=await meldung(pg);
    pruefe(seite+': Foto ohne Code → „Kein Code erkannt“',m?.t==='Kein Code erkannt',JSON.stringify(m));
    pruefe(seite+': kein Tagesabschluss geöffnet',await pg.evaluate(()=>!document.getElementById('closingDialog')?.open));
    // 3. Anderer Code geht denselben Weg wie der Handscanner (Anmeldecode → bisheriger Hinweis)
    await kamera(pg,await foto(pg,'http://192.168.1.103:8090/pos/index.html?kcPort=47501&kcToken=Geheim123&kcRegisterId=KASSE-02'));
    m=await meldung(pg);
    pruefe(seite+': Anmeldecode per Kamera → derselbe Hinweis wie beim Scanner',m?.t==='Das ist der Anmeldecode',JSON.stringify(m));
    pruefe(seite+': keine Seitenfehler',!errs.length,errs.join(' | ').slice(0,200));
    await pg.close();
  }
  }finally{await browser.close();server.close()}
  console.log(fehler?`\n${fehler} Fehler`:'\nalle Pruefungen bestanden');process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
