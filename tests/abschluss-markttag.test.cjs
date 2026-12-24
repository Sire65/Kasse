// KC-KASSE-ABSCHLUSS-MARKTTAG (06.12.2026, Wunsch Hansi: Tagesabschluss an Kasse 3 am nächsten Tag zu Hause nachgeholt –
// „Ja, bau das mit der Markttag-Auswahl ein“). Liegen die Verkäufe eines Abschlusses vor heute, fragt der Tagesabschluss
// „Für welchen Markttag?“ (Tag der Verkäufe vorgewählt / Heute). Sonst bleibt alles wie bisher.
// Echte Kasse und Schulungskasse im Browser, ohne Netz nach außen.
// Aufruf: node tests/abschluss-markttag.test.cjs
try{require.resolve('playwright')}catch(e){console.log('  ueberspringen: Playwright nicht installiert');process.exit(0)}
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
  pruefe(d+': neue Datei in Seite und Zwischenspeicher (atomar)',read(d+'/index.html').includes("'kc-abschluss-markttag.js?build=1.0.0'")&&read(d+'/service-worker.js').includes('"./kc-abschluss-markttag.js?build=1.0.0"'));
  pruefe(d+': Schulung und echte Kasse nutzen dieselbe Datei',read(d+'/kc-abschluss-markttag.js')===read('pos/kc-abschluss-markttag.js'));
  const app=read(d+'/app.js');
  pruefe(d+': createClosing fragt den gewählten Markttag ab, nie Zukunft',app.includes('window.KCAbschlussMarkttag?.gewaehlterTag?.()')&&app.includes('isBusinessDate(tag)&&tag<=heute'));
}
const modul=read('pos/kc-abschluss-markttag.js');
pruefe('kein Parallel-Core: kein eigener Abschluss, kein Freitext-Datum',!/function createClosing|KCLOSE1:|type="date"|<input/.test(modul));

const gesternIso=()=>{const d=new Date();d.setDate(d.getDate()-1);d.setHours(18,30,0,0);return d.toISOString()};
const tag=iso=>{const d=new Date(iso);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const sichtbar=(pg,sel)=>pg.evaluate(s=>{const n=document.querySelector(s);return !!(n&&!n.hidden&&n.getClientRects().length&&getComputedStyle(n).display!=='none')},sel);
// Pause danach: das close-Ereignis kommt verzögert. Ohne Pause räumt es auf langsamen Rechnern die gerade geöffnete schlichte Ansicht wieder ab.
const zu=async pg=>{await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await pg.waitForTimeout(400)};
const letzterAbschluss=pg=>pg.evaluate(()=>{const l=JSON.parse(localStorage.getItem('kc_closings')||'[]');return l[l.length-1]||null});
const verkauf=(pg,zeit,id)=>pg.evaluate(([zeit,id])=>{saveTransactions([...readTransactions(),{transactionId:id,time:zeit,registerId:state.master.registerId,type:'sale',payment:'cash',paymentMethod:'cash',total:4,due:4,items:[]}])},[zeit,id]);

(async()=>{
  await new Promise(r=>server.listen(8796,r));
  const browser=await chromium.launch();
  const heute=tag(new Date().toISOString()),gestern=tag(gesternIso());
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    /* r181 (KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN): hier wird der Abschluss mit echten Bons geprüft (gleicher Programmtext wie die Kasse) - deshalb ohne den festen Übungsmodus der Schulungskasse */
    await pg.addInitScript(()=>{Object.defineProperty(window,'KC_SCHULUNG_FEST',{value:false,writable:false})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8796\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8796/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await zu(pg);await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}});

    // 1. Verkäufe von gestern, Abschluss heute → Frage erscheint, Tag der Verkäufe vorgewählt
    await verkauf(pg,gesternIso(),'test-gestern-1');
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    pruefe(seite+': nachgeholter Abschluss fragt „Für welchen Markttag?“',await sichtbar(pg,'#kcMarkttag')&&/Für welchen Markttag/.test(await pg.textContent('#kcMarkttag')));
    pruefe(seite+': zwei Knöpfe: Gestern und Heute, Gestern vorgewählt',await pg.evaluate(([g,h])=>{const b=[...document.querySelectorAll('#kcMarkttag [data-markttag]')];return b.length===2&&b[0].dataset.markttag===g&&b[1].dataset.markttag===h&&b[0].classList.contains('active')&&/Gestern/.test(b[0].textContent)&&/Heute/.test(b[1].textContent)},[gestern,heute]));
    await pg.click('#createClosingCode');await pg.waitForTimeout(500);
    let a=await letzterAbschluss(pg);
    pruefe(seite+': Abschluss bekommt den Markttag (gestern) als Geschäftstag',a?.businessDate===gestern,a?.businessDate);
    pruefe(seite+': nachgeholt ist im Abschluss vermerkt (closedOn = heute)',a?.closedOn===heute&&a?.businessDateSource==='markttag-wahl');
    pruefe(seite+': derselbe Abschluss wie immer (KCLOSE1)',await pg.evaluate(()=>document.querySelector('#closingPayload').value.startsWith('KCLOSE1:')));
    await zu(pg);

    // 2. Wieder gestern verkauft, diesmal „Heute“ gewählt → heutiges Datum, kein Vermerk
    await verkauf(pg,new Date(Date.now()-60000).toISOString().replace(/^.{10}/,gestern),'test-gestern-2');
    await pg.evaluate(()=>{const l=JSON.parse(localStorage.getItem('kc_closings')||'[]');l.forEach(c=>{c.createdAt=new Date(Date.now()-3*86400000).toISOString()});localStorage.setItem('kc_closings',JSON.stringify(l))});
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    await pg.click(`#kcMarkttag [data-markttag="${heute}"]`);await pg.waitForTimeout(100);
    pruefe(seite+': Antippen von „Heute“ wählt heute',await pg.evaluate(h=>document.querySelector(`#kcMarkttag [data-markttag="${h}"]`).classList.contains('active'),heute));
    await pg.click('#createClosingCode');await pg.waitForTimeout(500);
    a=await letzterAbschluss(pg);
    pruefe(seite+': „Heute“ gewählt → heutiges Datum, ohne Nachhol-Vermerk',a?.businessDate===heute&&!('closedOn' in a),a?.businessDate);
    await zu(pg);

    // 3. Normalfall: Verkäufe von heute → keine Frage, heutiges Datum wie bisher
    await verkauf(pg,new Date().toISOString(),'test-heute');
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    pruefe(seite+': Verkäufe von heute → keine Markttag-Frage',!(await sichtbar(pg,'#kcMarkttag')));
    await pg.click('#createClosingCode');await pg.waitForTimeout(500);
    a=await letzterAbschluss(pg);
    pruefe(seite+': Normalfall unverändert: heutiges Datum, kein Zusatzfeld',a?.businessDate===heute&&!('closedOn' in a)&&!('businessDateSource' in a));
    await zu(pg);

    // 4. Schlichte Ansicht (Abschluss-Karte): Frage steht direkt unter dem Kopf, nach dem Abschluss weg
    await pg.evaluate(()=>saveTransactions(readTransactions().filter(t=>t.transactionId!=='test-heute')));
    await verkauf(pg,gesternIso().replace(/T.*/,'T19:00:00.000Z'),'test-gestern-3');
    await pg.evaluate(()=>{const l=JSON.parse(localStorage.getItem('kc_closings')||'[]');l.forEach(c=>{c.createdAt=new Date(Date.now()-3*86400000).toISOString()});localStorage.setItem('kc_closings',JSON.stringify(l))});
    await pg.evaluate(()=>window.KCAbschlussSchnell.oeffnen());await pg.waitForTimeout(400);
    const reihe=await pg.evaluate(()=>['#kcSchnellKopf','#kcMarkttag','#kcSchnellZaehlen','#createClosingCode'].map(s=>document.querySelector(s).getBoundingClientRect().top));
    pruefe(seite+': schlichte Ansicht: Kopf · Markttag · Selbst zählen · Abschließen',await sichtbar(pg,'#kcMarkttag')&&reihe.every((y,i)=>!i||y>reihe[i-1]),reihe.map(Math.round).join(' < '));
    await pg.click('#createClosingCode');await pg.waitForTimeout(800);
    a=await letzterAbschluss(pg);
    pruefe(seite+': schlichte Ansicht: Abschluss für gestern gespeichert',a?.businessDate===gestern);
    pruefe(seite+': nach dem Abschluss ist die Frage ausgeblendet',!(await sichtbar(pg,'#kcMarkttag')));
    await zu(pg);
    pruefe(seite+': keine Seitenfehler',errs.length===0,errs.slice(0,2).join(' | '));
    await pg.close();
  }
  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nMarkttag-Auswahl (KC-KASSE-ABSCHLUSS-MARKTTAG): alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
