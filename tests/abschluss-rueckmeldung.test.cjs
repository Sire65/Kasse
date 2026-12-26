// KC-KASSE-ABSCHLUSS-RUECKMELDUNG (09.12.2026, Wunsch Hansi: „nach Tagesabschluss eine Erfolgsmeldung oder Fehlermeldung“).
// Nach „Abschließen“ kommt immer ein klares Fenster: ✅ gespeichert (danach „übergeben“ oder „wartet auf Verbindung“)
// oder ❌ NICHT gespeichert mit Grund (rot). Die schlichte Ansicht zeigt den Erfolg weiter selbst; der Fern-Abschluss bleibt still.
// Echte Kasse und Schulungskasse im Browser, ohne Netz nach außen.
// Aufruf: node tests/abschluss-rueckmeldung.test.cjs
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
  const app=read(d+'/app.js');
  pruefe(d+': Knopf „Abschließen“ mit Rückmeldung, Fern-Abschluss weiter über createClosing',app.includes('el("createClosingCode").onclick=()=>abschliessenMitRueckmeldung();')&&read('pos/kc-abschluss-fern.js').includes('ergebnis = createClosing({ bisZeit: auftrag.bisZeit, warnungen: auftrag.warnungen })'));
  pruefe(d+': neue app.js in Seite und Zwischenspeicher',read(d+'/index.html').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')&&read(d+'/service-worker.js').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht'));
}
pruefe('Kasse und Schulung: gleiche Rückmeldung',read('pos/app.js').match(/function abschliessenMitRueckmeldung[\s\S]*?\n}\n/)[0]===read('schulung/pos/app.js').match(/function abschliessenMitRueckmeldung[\s\S]*?\n}\n/)[0]);

const zu=async pg=>{await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await pg.waitForTimeout(400)};
const anzahl=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('kc_closings')||'[]').length);
const meldung=pg=>pg.evaluate(()=>{const d=document.getElementById('messageDialog');return {offen:!!d?.open,wert:document.getElementById('messageValue')?.textContent,text:document.getElementById('messageText')?.textContent||'',rot:!!d?.classList.contains('kc-auszahlung')}});
const verkauf=pg=>pg.evaluate(()=>saveTransactions([...readTransactions(),{transactionId:'t-'+Math.random(),time:new Date().toISOString(),registerId:state.master.registerId,type:'sale',payment:'cash',paymentMethod:'cash',total:4,due:4,items:[]}]));
const warteText=async(pg,re)=>{for(let i=0;i<40;i++){const m=await meldung(pg);if(re.test(m.text))return m;await pg.waitForTimeout(250)}return meldung(pg)};

(async()=>{
  await new Promise(r=>server.listen(8797,r));
  const browser=await chromium.launch();
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    /* r181 (KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN): hier wird der Abschluss mit echten Bons geprüft (gleicher Programmtext wie die Kasse) - deshalb ohne den festen Übungsmodus der Schulungskasse */
    await pg.addInitScript(()=>{Object.defineProperty(window,'KC_SCHULUNG_FEST',{value:false,writable:false})});
    // KC-KASSE-ABSCHLUSS-PRUEFUNG: Dieser Test prüft etwas anderes und schließt absichtlich mehrmals kurz hintereinander ab.
    // Die Plausibilitätsprüfung (eigener Test tests/abschluss-pruefung.test.cjs) meldet hier deshalb nichts.
    await pg.addInitScript(()=>{let v;Object.defineProperty(window,'KCAbschlussPruefung',{configurable:true,get:()=>v,set:x=>{v=x&&Object.assign({},x,{pruefe:()=>[]})}})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8797\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8797/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await zu(pg);await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}});
    const echterMeldeweg=await pg.evaluate(()=>{window.__echt=window.KCMeldeweg.ueberCompanion;return typeof window.__echt});

    // 1. Großer Abschluss, PC-Manager bestätigt → ✅ gespeichert … übergeben
    await verkauf(pg);
    await pg.evaluate(()=>{window.KCMeldeweg.ueberCompanion=async()=>true});
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    let vorher=await anzahl(pg);
    await pg.click('#createClosingCode');
    let m=await meldung(pg);
    pruefe(seite+': Erfolg: Fenster ✅ „Tagesabschluss gespeichert“ mit Soll',m.offen&&m.wert==='✅'&&/Tagesabschluss gespeichert\. Soll in der Kasse:/.test(m.text)&&!m.rot,m.text.slice(0,90));
    m=await warteText(pg,/übergeben\.$/);
    pruefe(seite+': nach Bestätigung: „An den PC-Manager übergeben“',/✅ An den PC-Manager übergeben\./.test(m.text));
    pruefe(seite+': Abschluss wirklich gespeichert',(await anzahl(pg))===vorher+1);
    await zu(pg);

    // 2. Keine Verbindung zum PC-Manager → gespeichert, wartet (Regel 11: nie „übergeben“ ohne Bestätigung)
    await verkauf(pg);
    await pg.evaluate(()=>{window.KCMeldeweg.ueberCompanion=async()=>false});
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    await pg.click('#createClosingCode');
    m=await warteText(pg,/keine Verbindung/);
    pruefe(seite+': ohne Verbindung: gespeichert, „geht von selbst raus“, nicht „übergeben“',m.wert==='✅'&&/Gerade keine Verbindung zum PC-Manager/.test(m.text)&&!/An den PC-Manager übergeben/.test(m.text));
    await zu(pg);

    // 3. Fehler beim Abschluss (z. B. Zählung unvollständig) → ❌ rot mit Grund, nichts gespeichert
    await pg.evaluate(()=>{window.__bp=window.KCClosingCountUI.buildPayload;window.KCClosingCountUI.buildPayload=()=>{throw new Error('Bitte den Ist-Bestand erfassen.')}});
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    vorher=await anzahl(pg);
    await pg.click('#createClosingCode');await pg.waitForTimeout(200);
    m=await meldung(pg);
    pruefe(seite+': Fehler: Fenster ❌ rot „NICHT gespeichert“ mit Grund',m.offen&&m.wert==='❌'&&m.rot&&/NICHT gespeichert: Bitte den Ist-Bestand erfassen\./.test(m.text),m.text.slice(0,90));
    pruefe(seite+': Fehler: kein Abschluss gespeichert',(await anzahl(pg))===vorher);
    await zu(pg);
    // danach ist das nächste normale Fenster wieder nicht rot
    await pg.evaluate(()=>showMessage('Test','✓','normal'));
    pruefe(seite+': nächste normale Meldung wieder ohne Rot',!(await meldung(pg)).rot);
    await zu(pg);
    await pg.evaluate(()=>{window.KCClosingCountUI.buildPayload=window.__bp});

    // 4. Unerwarteter Fehler (Speicher voll) → ❌ statt still nichts
    await pg.evaluate(()=>{window.__setItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='kc_closings')throw new Error('Speicher voll');return window.__setItem.call(this,k,v)}});
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    await pg.click('#createClosingCode');await pg.waitForTimeout(200);
    m=await meldung(pg);
    pruefe(seite+': unerwarteter Fehler: ❌ mit Grund',m.wert==='❌'&&/NICHT gespeichert: Speicher voll/.test(m.text));
    await pg.evaluate(()=>{Storage.prototype.setItem=window.__setItem});
    await zu(pg);

    // 5. Schlichte Ansicht: Erfolg zeigt sie selbst (kein zweites Fenster), Fehler kommt als ❌
    await verkauf(pg);
    await pg.evaluate(()=>{window.KCMeldeweg.ueberCompanion=async()=>true});
    await pg.evaluate(()=>{const l=JSON.parse(localStorage.getItem('kc_closings')||'[]');l.forEach(c=>{c.createdAt=new Date(Date.now()-3*86400000).toISOString()});localStorage.setItem('kc_closings',JSON.stringify(l))});
    await pg.evaluate(()=>window.KCAbschlussSchnell.oeffnen());await pg.waitForTimeout(400);
    await pg.click('#createClosingCode');await pg.waitForTimeout(800);
    m=await meldung(pg);
    pruefe(seite+': schlichte Ansicht: Erfolg im Abschluss-Fenster, kein zweites Fenster',!m.offen&&/Tagesabschluss gespeichert/.test(await pg.textContent('#kcSchnellFertig')));
    await zu(pg);
    await pg.evaluate(()=>{window.__bp=window.KCClosingCountUI.buildPayload;window.KCClosingCountUI.buildPayload=()=>{throw new Error('Zählung unvollständig.')}});
    await pg.evaluate(()=>window.KCAbschlussSchnell.oeffnen());await pg.waitForTimeout(400);
    const knopfAn=await pg.evaluate(()=>!document.getElementById('createClosingCode').disabled);
    if(knopfAn){await pg.click('#createClosingCode');await pg.waitForTimeout(300);m=await meldung(pg);
      pruefe(seite+': schlichte Ansicht: Fehler als ❌ mit Grund',m.wert==='❌'&&/Zählung unvollständig/.test(m.text));}
    else pruefe(seite+': schlichte Ansicht: Abschließen gesperrt (Fehler kann nicht entstehen)',true);
    await pg.evaluate(()=>{window.KCClosingCountUI.buildPayload=window.__bp});
    await zu(pg);

    // 6. Fern-Abschluss (createClosing direkt) bleibt still: kein Fenster
    await verkauf(pg);
    await pg.evaluate(()=>{openClosingDialog();createClosing()});await pg.waitForTimeout(300);
    pruefe(seite+': Fern-Abschluss/direkter Aufruf: kein Meldungsfenster',!(await meldung(pg)).offen);
    await zu(pg);

    await pg.evaluate(()=>{window.KCMeldeweg.ueberCompanion=window.__echt});
    pruefe(seite+': Meldeweg vorhanden',echterMeldeweg==='function');
    pruefe(seite+': keine Seitenfehler',errs.length===0,errs.slice(0,2).join(' | '));
    await pg.close();
  }
  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nRückmeldung nach dem Tagesabschluss (KC-KASSE-ABSCHLUSS-RUECKMELDUNG): alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
