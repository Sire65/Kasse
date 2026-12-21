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
  pruefe(d+': Modul eingebunden',read(d+'/index.html').includes('<script src="kc-kamera-scan.js?build=1.1.0"></script>'));
  const sw=read(d+'/service-worker.js');
  pruefe(d+': Modul und QR-Leser offline gespeichert',sw.includes('"./kc-kamera-scan.js?build=1.1.0"')&&sw.includes('"./vendor/jsQR.js?build=1.4.0"'));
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
// r145: Die PIN-Sperre kann beim Start auch nach mehr als 6 s erscheinen (langsamer Rechner, CI). Sie lag dann über
// „Kamera öffnen“ und der Dateidialog kam nie. Vor jedem Kamera-Schritt: ist die Sperre offen, PIN eingeben (wie oben).
async function pinWeg(pg){
  for(let i=0;i<3&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');await pg.waitForTimeout(300)}
}
async function kamera(pg,bild){
  await pinWeg(pg);
  await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('moreDialog').showModal()});
  await pg.click('#kcKameraBtn');await pg.waitForSelector('#kcKameraAnleitung');
  const [wahl]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#kcKameraLos')]);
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
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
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
    // 3b. 1.1.0: Kurzanleitung vor der Kamera („Auslöser drücken“), Abbrechen öffnet keine Kamera
    await pinWeg(pg);await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('moreDialog').showModal()});
    await pg.click('#kcKameraBtn');
    const anl=await pg.evaluate(()=>document.getElementById('kcKameraAnleitung')?.textContent||'');
    pruefe(seite+': Kurzanleitung „Auslöser drücken … mit ✓ / OK bestätigen“, ohne Hinweis auf den Tagesabschluss',/Auslöser drücken/.test(anl)&&/OK/.test(anl)&&/Nur drüberhalten reicht nicht/.test(anl)&&!/abschluss/i.test(anl),anl);
    let kam=false;const hor=()=>{kam=true};pg.on('filechooser',hor);
    await pg.click('#kcKameraZurueck');await pg.waitForTimeout(400);pg.off('filechooser',hor);
    pruefe(seite+': Abbrechen schließt die Anleitung, keine Kamera',!kam&&await pg.evaluate(()=>!document.getElementById('kcKameraAnleitung')));
    // 4. 1.1.0 KC-KASSE-KAMERA-ROBUST: echtes Handyfoto – Karte klein im großen Bild, leicht schräg, etwas unscharf
    const echt=await pg.evaluate(()=>{const q=document.createElement('canvas');q.width=q.height=220;window.KCQrCode.zeichne(q,'CMD-TAGESABSCHLUSS');
      const c=document.createElement('canvas');c.width=4000;c.height=3000;const g=c.getContext('2d');g.fillStyle='#8a8378';g.fillRect(0,0,4000,3000);
      g.save();g.translate(2600,1300);g.rotate(0.12);g.fillStyle='#f4f1ea';g.fillRect(-170,-240,340,480);g.filter='blur(1.5px)';g.drawImage(q,-110,-110,220,220);g.restore();
      return c.toDataURL('image/jpeg',0.8).split(',')[1]});
    await pg.evaluate(()=>document.getElementById('closingDialog')?.close?.());
    await kamera(pg,echt);await pg.waitForTimeout(2500);
    pruefe(seite+': echtes Handyfoto (Code klein, schräg, unscharf) öffnet den Tagesabschluss',await pg.evaluate(()=>!!document.getElementById('closingDialog')?.open),JSON.stringify(await meldung(pg)));
    await pg.evaluate(()=>{document.getElementById('closingDialog')?.close?.();document.getElementById('messageDialog')?.close?.()});
    // 5. „🖼️ Foto wählen“: ohne Kamera-Zwang (Galerie), gleiche Erkennung
    const gk=await pg.evaluate(()=>{const b=document.getElementById('kcKameraGalerieBtn');return b?{t:b.textContent.trim(),nachKamera:b.previousElementSibling?.id==='kcKameraBtn'}:null});
    pruefe(seite+': Knopf „🖼️ Foto wählen“ direkt hinter „📷 Kamera“',gk&&gk.t==='\u{1F5BC}\u{FE0F} Foto wählen'&&gk.nachKamera,JSON.stringify(gk));
    await pinWeg(pg);await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('moreDialog').showModal()});
    const [wahl2]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#kcKameraGalerieBtn')]);
    await wahl2.setFiles({name:'foto.jpg',mimeType:'image/jpeg',buffer:Buffer.from(await foto(pg,'CMD-TAGESABSCHLUSS'),'base64')});await pg.waitForTimeout(1800);
    pruefe(seite+': Foto aus der Galerie öffnet den Tagesabschluss, ohne Kamera-Zwang',await pg.evaluate(()=>!!document.getElementById('closingDialog')?.open&&!document.getElementById('kcKameraGalerie').hasAttribute('capture')));
    await pg.evaluate(()=>document.getElementById('closingDialog')?.close?.());
    // 6. Kein Foto zurück → Meldung statt Stille
    await pg.evaluate(()=>{const i=document.getElementById('kcKameraEingabe');i.dispatchEvent(new Event('change'))});await pg.waitForTimeout(300);
    m=await meldung(pg);
    pruefe(seite+': kein Foto zurückbekommen → „Kein Foto bekommen“',m?.t==='Kein Foto bekommen',JSON.stringify(m));
    await pg.evaluate(()=>document.getElementById('messageDialog')?.close?.());
    // 7. Kasse wird neu geladen, während die Kamera offen ist (Android) → nach dem Neustart eine Erklärung
    await pg.evaluate(()=>localStorage.setItem('kc_kamera_versuch_v1',String(Date.now()-20000)));
    await pg.reload();await pg.waitForTimeout(3500);
    const st=pg.getByText('KASSE STARTEN',{exact:true});if(await st.count())await st.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */}
    let mm=null;for(let i=0;i<15&&!(mm&&mm.t.startsWith('Kamera:'));i++){await pg.waitForTimeout(500);mm=await meldung(pg);}
    pruefe(seite+': nach Neustart mitten im Kamera-Versuch → Erklärung mit „Foto wählen“',mm?.t==='Kamera: Foto ist nicht angekommen'&&/Foto wählen/.test(mm.x),JSON.stringify(mm));
    pruefe(seite+': Erklärung nur einmal (Merker gelöscht)',await pg.evaluate(()=>localStorage.getItem('kc_kamera_versuch_v1')===null));
    pruefe(seite+': keine Seitenfehler',!errs.length,errs.join(' | ').slice(0,200));
    await pg.close();
  }
  }finally{await browser.close();server.close()}
  console.log(fehler?`\n${fehler} Fehler`:'\nalle Pruefungen bestanden');process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
