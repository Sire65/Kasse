// KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026) – „Abschluss als Irrtum kennzeichnen“.
// Anlass: Kasse 1 wurde am 12.12. um 09:46 von zu Hause versehentlich abgeschlossen (nur Wechselgeld 739,50 €); bei Kasse 2 landete
// das Wechselgeld vom 12.12. (739,50 €) im Abschluss vom 11.12.
// Geprüft: Rechenkern (shared/kc-abschluss-vermerk.js), ECHTER Manager-Dienst des Mini-PCs (Vermerk als eigener Eintrag, Abschluss
// unverändert, kein Befehl an die Kasse), PC-Manager im Browser (Rückfrage nach Regel 10, Kennzeichnen, Bestätigung, Soll-Übertrag
// beim nächsten Abschluss, Zentrale, Rücknahme), Live-Monitor und Money Butler (sichtbar markiert).
// Aufruf: node tests/abschluss-irrtum.test.cjs  (Browserteil braucht Playwright und npm install in markt-kasse-suite/backend-source)
const path=require('path'),fs=require('fs'),http=require('http'),vm=require('vm');
const W=path.join(__dirname,'..'),DIENST=path.join(W,'markt-kasse-suite/backend-source');
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z!==''?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');
const euro=n=>Math.round(Number(n)*100)/100;

// --- statisch ---
pruefe('Rechenkern in Kasse-Suite und Schulung gleich',read('shared/kc-abschluss-vermerk.js')===read('schulung/shared/kc-abschluss-vermerk.js'));
for(const d of ['pc-manager','schulung/pc-manager']){
  const h=read(d+'/index.html');
  pruefe(d+': Rechenkern vor app.js geladen, Zentrale 1.2.0, Live-Monitor 0.8.0',h.indexOf('../shared/kc-abschluss-vermerk.js?build=1.0.0')>0&&h.indexOf('../shared/kc-abschluss-vermerk.js?build=1.0.0')<h.indexOf('<script src="app.js?build=')
    &&h.includes('kc-tagesabschluss-zentrale.js?build=1.2.0')&&h.includes('kc-live-monitor.js?build=0.8.0'));
}
pruefe('Zentrale, Live-Monitor: Schulung gleich',['kc-tagesabschluss-zentrale.js','kc-live-monitor.js','kc-abschluesse-manager.js'].every(f=>read('pc-manager/'+f)===read('schulung/pc-manager/'+f)));
pruefe('Mini-PC: Schema 29 mit Tabelle closing_vermerke',/const SCHEMA_VERSION = 29;/.test(read('markt-kasse-suite/backend-source/manager-companion/db.js'))&&/CREATE TABLE IF NOT EXISTS closing_vermerke/.test(read('markt-kasse-suite/backend-source/manager-companion/db.js')));
pruefe('Kein neuer Auftragsweg nötig: Vermerk läuft über /remote-command/queue (schon freigegeben)',read('pc-manager/kc-abschluesse-manager.js').includes("command: 'abschluss_vermerk:' + JSON.stringify(vermerk)")&&!read('pc-manager/kc-fernmodus.js').includes('/abschluesse/vermerk'));

// --- Rechenkern ---
const V=require(path.join(W,'shared/kc-abschluss-vermerk.js'));
{
  const c=(id,k,zeit,soll)=>({closingId:id,registerId:k,createdAt:zeit,expectedCash:soll});
  const liste=[c('a0','KASSE-01','2026-12-11T21:31:00Z',0),c('a1','KASSE-01','2026-12-12T08:46:00Z',739.5),c('a2','KASSE-01','2026-12-12T21:00:00Z',1200),
    c('b1','KASSE-02','2026-12-12T10:01:00Z',3000),c('b2','KASSE-02','2026-12-12T21:05:00Z',900)];
  const v=[{vermerkId:'v1',closingId:'a1',art:'irrtum',umfang:'ganz',betrag:739.5,zeit:'2026-12-12T12:00:00Z'},{vermerkId:'v2',closingId:'b1',art:'irrtum',umfang:'teil',betrag:739.5,zeit:'2026-12-12T12:01:00Z'}];
  let r=V.berechne(liste,v).proAbschluss;
  pruefe('Kern: Kasse 1 – Irrtum (ganz) → Soll 0, nächster Abschluss 1.200 + 739,50 = 1.939,50',r.get('a1').sollWirksam===0&&r.get('a2').sollWirksam===1939.5&&r.get('a2').uebertragRein===739.5&&r.get('a0').sollWirksam===0);
  pruefe('Kern: Kasse 2 – Irrtum (Teil 739,50) → 2.260,50, nächster Abschluss 900 + 739,50',r.get('b1').sollWirksam===2260.5&&r.get('b2').sollWirksam===1639.5);
  const ohneNaechsten=V.berechne(liste.slice(0,2),v);
  pruefe('Kern: noch kein nächster Abschluss → offener Übertrag bei der Kasse (geht nicht verloren)',ohneNaechsten.offen.get('kasse-01')?.betrag===739.5);
  r=V.berechne(liste,[...v,{vermerkId:'v3',closingId:'a1',art:'aufgehoben',zeit:'2026-12-12T13:00:00Z'}]).proAbschluss;
  pruefe('Kern: Rücknahme (weiterer Eintrag) → alles wie ohne Vermerk',r.get('a1').sollWirksam===739.5&&r.get('a2').sollWirksam===1200&&!r.get('a1').irrtum);
  r=V.berechne([c('x1','K','1',100),c('x2','K','2',50),c('x3','K','3',10)],[{vermerkId:'w1',closingId:'x1',art:'irrtum',umfang:'ganz',zeit:'1'},{vermerkId:'w2',closingId:'x2',art:'irrtum',umfang:'ganz',zeit:'2'}]).proAbschluss;
  pruefe('Kern: zwei Irrtümer hintereinander → alles kommt im dritten Abschluss an (160)',r.get('x3').sollWirksam===160);
  const orig=JSON.stringify(liste);V.mitWirksamemSoll(liste,v);
  pruefe('Kern: Originale bleiben unverändert',JSON.stringify(liste)===orig);
}

// --- Money Butler (Sandkasten) ---
{
  const ctx={};ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(read('money-butler/kc-tagesstatistik.js'),ctx);
  const T=ctx.KCMoneyButlerTagesstatistik;
  const tage=T.auswerten([{kind:'closing',businessDate:'2026-12-12',registerId:'KASSE-01',time:'2026-12-12T21:00:00Z',expectedCash:1939.5,actualCash:1939.5,difference:0,payload:{sollKasse:1200,uebertragAusIrrtum:739.5}},
    {kind:'closing',businessDate:'2026-12-11',registerId:'KASSE-02',time:'2026-12-12T10:01:00Z',expectedCash:2260.5,actualCash:2260.5,difference:0,payload:{sollKasse:3000,irrtum:{umfang:'teil',betrag:739.5,name:'Hansi',grund:'Wechselgeld vom neuen Markttag im Abschluss'}}}]);
  const ziel={innerHTML:''};T.zeichne(ziel,tage,{});
  pruefe('Money Butler: Übertrag aus Irrtum-Abschluss sichtbar',/inkl\. Übertrag \+739,50/.test(ziel.innerHTML),ziel.innerHTML.length);
  pruefe('Money Butler: Irrtum-Kennzeichnung sichtbar (Teil, Name, Grund)',/⚠ Irrtum gekennzeichnet \(Teil 739,50/.test(ziel.innerHTML)&&/Hansi/.test(ziel.innerHTML));
}

let ManagerCompanion,chromium;
try{({ManagerCompanion}=require(path.join(DIENST,'manager-companion')));({chromium}=require('playwright'))}
catch(e){console.log('  Browser-/Dienstteil uebersprungen: Playwright oder Pakete des Manager-Dienstes fehlen');process.exit(fehler?1:0)}

const PORT=8796;
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg','.woff2':'font/woff2'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const REPORTS=[];
async function abschirmen(pg){
  await pg.route(u=>!new RegExp(`^http://127\\.0\\.0\\.1:(${PORT}|47392)/`).test(u.href),r=>r.abort());
  await pg.route(/\/functions\/v1\//,async r=>{let b={};try{b=JSON.parse(r.request().postData()||'{}')}catch(e){}
    if(b.action==='closing_report_upsert'){const i=REPORTS.findIndex(x=>x.correlationId===b.correlationId);if(i>=0)REPORTS[i]=b;else REPORTS.push(b);return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,report:{id:'r'}})});}
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,items:[]})});});
}
const lokal=new Date(Date.now()-new Date().getTimezoneOffset()*60000);
const heute=lokal.toISOString().slice(0,10),gestern=new Date(lokal.getTime()-86400000).toISOString().slice(0,10);
const vor=(min)=>new Date(Date.now()-min*60000).toISOString();
const abschluss=(id,k,zeit,tag,soll,extra)=>({format:'KC_CASH_CLOSING',version:4,closingId:id,registerId:k,registerName:k==='KASSE-01'?'Kasse 1':'Kasse 2',businessDate:tag,createdAt:zeit,periodStart:null,periodEnd:zeit,
  cashIn:0,cashSales:0,cashTips:0,cashOut:0,expectedCash:soll,transactionCount:0,status:'fertig',...(extra||{})});
const post=(command,registerId)=>fetch('http://127.0.0.1:47392/remote-command/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({registerId,command})});

(async()=>{
  await new Promise(r=>server.listen(PORT,r));
  const dienst=new ManagerCompanion({dbPath:':memory:'});dienst._setupLiveMonitor(47392);
  const browser=await chromium.launch();
  try{
    // Ausgangslage wie am 11./12.12.
    dienst._uebernehmeFachereignis({type:'closing',payload:abschluss('k1-leer','KASSE-01',vor(12*60),gestern,0)});
    dienst._uebernehmeFachereignis({type:'closing',payload:abschluss('k1-irrtum','KASSE-01',vor(180),heute,739.5,{cashIn:739.5,ausgeloest:'fern'})});
    dienst._uebernehmeFachereignis({type:'closing',payload:abschluss('k2-vortag','KASSE-02',vor(120),gestern,3000,{cashIn:1239.5,cashSales:1760.5,transactionCount:80,closedOn:heute,businessDateSource:'markttag-wahl'})});
    const vorher=JSON.stringify(dienst.db.prepare('SELECT * FROM closings ORDER BY closing_id').all());

    // --- Manager-Dienst: Prüfungen am Eingang ---
    let a=await post('abschluss_vermerk:'+JSON.stringify({vermerkId:'x',closingId:'gibt-es-nicht',art:'irrtum',umfang:'ganz',name:'T',grund:'g'}),'KASSE-01');
    pruefe('Mini-PC: unbekannter Abschluss → abgelehnt',a.status===404);
    a=await post('abschluss_vermerk:'+JSON.stringify({vermerkId:'x',closingId:'k1-irrtum',art:'irrtum',umfang:'ganz',name:'T',grund:'g'}),'KASSE-02');
    pruefe('Mini-PC: falsche Kasse → abgelehnt',a.status===400);
    a=await post('abschluss_vermerk:'+JSON.stringify({vermerkId:'x',closingId:'k2-vortag',art:'irrtum',umfang:'teil',betrag:5000,name:'T',grund:'g'}),'KASSE-02');
    pruefe('Mini-PC: Teilbetrag größer als das Soll → abgelehnt',a.status===400);
    a=await post('abschluss_vermerk:'+JSON.stringify({vermerkId:'x',closingId:'k1-irrtum',art:'irrtum',umfang:'ganz',grund:'g'}),'KASSE-01');
    pruefe('Mini-PC: ohne Name → abgelehnt',a.status===400);
    pruefe('Mini-PC: abgelehnte Vermerke hinterlassen nichts',dienst.db.prepare('SELECT COUNT(*) n FROM closing_vermerke').get().n===0);

    // --- PC-Manager im Browser ---
    const pm=await browser.newPage({viewport:{width:1400,height:900}});const pErr=[];pm.on('pageerror',e=>pErr.push(e.message));
    await abschirmen(pm);
    await pm.addInitScript(()=>{localStorage.setItem('kcm_sync',JSON.stringify({token:'test-token'}));window.KC_COMMUNICATION_ACCESS_TOKEN='test-token';});
    await pm.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`);
    await pm.evaluate(()=>{window.KCSupabase=Object.assign(window.KCSupabase||{},{holeZugriffsToken:()=>'test-token'})});
    await pm.click('[data-view="closing"]').catch(()=>{});
    await pm.evaluate(()=>KCAbschluesseManager.laden());await pm.waitForTimeout(500);
    pruefe('PC-Manager: jede Zeile hat „Als Irrtum kennzeichnen“',await pm.evaluate(()=>document.querySelectorAll('#mgrAbschluesse [data-vermerk-irrtum]').length===3));
    await pm.evaluate(()=>document.querySelector('#mgrAbschluesse [data-vermerk-irrtum="k1-irrtum"]').click());await pm.waitForTimeout(300);
    let d=await pm.evaluate(()=>({kasse:document.getElementById('mgrAbschlussFrageKasse')?.textContent||'',text:document.getElementById('mgrAbschlussFrage')?.innerText||'',ganz:document.querySelector('#mgrAbschlussFrage [name="umfang"][value="ganz"]')?.checked}));
    pruefe('PC-Manager: Rückfrage nennt Kasse groß, Abschluss, Auswirkung und „bleibt unverändert“ (Regel 10)',/Kasse 1/.test(d.kasse)&&/bleibt unverändert/.test(d.text)&&/nächsten Abschluss dieser Kasse zum Soll dazugerechnet/.test(d.text)&&/739,50/.test(d.text),d.kasse);
    pruefe('PC-Manager: ohne Verkauf ist „das ganze Soll“ vorgewählt',d.ganz===true);
    await pm.click('#mgrAbschlussFrage [data-wahl="ok"]');await pm.waitForTimeout(200);
    pruefe('PC-Manager: ohne Name/Bestätigung geht nichts raus',/Namen|bestätigen/.test(await pm.evaluate(()=>document.getElementById('mgrAbschlussFrageFehler').textContent))&&dienst.db.prepare('SELECT COUNT(*) n FROM closing_vermerke').get().n===0);
    await pm.fill('#mgrAbschlussFrage [name="name"]','Hansi');await pm.check('#mgrAbschlussFrage [name="geprueft"]');
    await pm.click('#mgrAbschlussFrage [data-wahl="ok"]');
    for(let i=0;i<20&&!/bestätigt/.test(await pm.evaluate(()=>document.getElementById('mgrAbschlussStand').textContent));i++)await pm.waitForTimeout(500);
    const st=await pm.evaluate(()=>document.getElementById('mgrAbschlussStand').textContent);
    pruefe('PC-Manager: „vom Mini-PC bestätigt“ erst nach Rückmeldung (Regel 11)',/✅/.test(st)&&/vom Mini-PC bestätigt/.test(st),st);
    const vm1=dienst.db.prepare('SELECT * FROM closing_vermerke').all();
    const v1=JSON.parse(vm1[0]?.payload||'{}');
    pruefe('Mini-PC: Vermerk als eigener Eintrag mit Grund, Name und Zeit',vm1.length===1&&v1.closingId==='k1-irrtum'&&v1.art==='irrtum'&&v1.umfang==='ganz'&&v1.betrag===739.5&&v1.name==='Hansi'&&!!v1.grund&&!!v1.zeit,JSON.stringify(v1));
    pruefe('Mini-PC: Original-Abschlüsse unverändert (Kassenbeleg)',JSON.stringify(dienst.db.prepare('SELECT * FROM closings ORDER BY closing_id').all())===vorher);
    pruefe('Mini-PC: kein Befehl an die Kasse eingereiht',dienst.db.prepare('SELECT COUNT(*) n FROM remote_commands').get().n===0);
    let tab=await pm.evaluate(()=>document.getElementById('mgrAbschluesse').innerText);
    pruefe('PC-Manager: Zeile „⚠ Irrtum“ mit Name, offener Übertrag 739,50 sichtbar',/⚠ Irrtum/.test(tab)&&/Hansi/.test(tab)&&/offener Übertrag 739,50/.test(tab),tab.slice(0,80));
    let rows=await pm.evaluate(()=>KCClosingCore.rows().map(r=>({id:r.closing.closingId,soll:r.closing.expectedCash,irrtum:!!r.irrtum})));
    pruefe('PC-Manager Soll/Ist: Irrtum-Abschluss zählt mit 0 €',rows.find(r=>r.id==='k1-irrtum')?.soll===0&&rows.find(r=>r.id==='k1-irrtum')?.irrtum,JSON.stringify(rows));

    // Abend: nächster Abschluss Kasse 1 (selbst gezählt 1.939,50 = 1.200 + 739,50) → Soll inkl. Übertrag, Differenz 0, zentral gemeldet
    dienst._uebernehmeFachereignis({type:'closing',payload:abschluss('k1-abend','KASSE-01',vor(1),heute,1200,{transactionCount:120,cashSales:1200,
      cashCount:{countId:'z-k1',registerId:'KASSE-01',businessDate:heute,effectiveDate:heute,total:1939.5,time:vor(1),countKind:'same-day'}})});
    await pm.evaluate(()=>KCAbschluesseManager.laden());await pm.waitForTimeout(800);
    rows=await pm.evaluate(()=>KCClosingCore.rows().map(r=>({id:r.closing.closingId,soll:r.closing.expectedCash,ist:r.actual,diff:r.diff,ueb:r.closing.uebertragRein})));
    const abend=rows.find(r=>r.id==='k1-abend');
    pruefe('PC-Manager: Abend-Abschluss Kasse 1 Soll 1.200 + 739,50 = 1.939,50, Differenz 0',euro(abend?.soll)===1939.5&&euro(abend?.diff)===0&&euro(abend?.ueb)===739.5,JSON.stringify(abend));
    pruefe('PC-Manager: Kassenabschluss-Tabelle zeigt „inkl. Übertrag“',/inkl\. Übertrag \+739,50/.test(await pm.evaluate(()=>document.getElementById('closingBody').innerText)));
    for(let i=0;i<30&&!REPORTS.some(r=>r.correlationId==='k1-abend');i++){await pm.waitForTimeout(500);if(i===4)await pm.evaluate(()=>KCTagesabschlussZentrale.sync(true));}
    const rep=REPORTS.find(r=>r.correlationId==='k1-abend');
    pruefe('Zentrale (→ Money Butler): Soll 1.939,50 mit Übertrag 739,50 gemeldet',euro(rep?.expectedCash)===1939.5&&euro(rep?.payload?.uebertragAusIrrtum)===739.5&&euro(rep?.payload?.sollKasse)===1200,JSON.stringify(rep&&{e:rep.expectedCash,u:rep.payload?.uebertragAusIrrtum}));

    // Kasse 2: nur das Wechselgeld vom neuen Markttag (739,50) als Teil-Irrtum
    await pm.evaluate(()=>document.querySelector('#mgrAbschluesse [data-vermerk-irrtum="k2-vortag"]').click());await pm.waitForTimeout(300);
    await pm.check('#mgrAbschlussFrage [name="umfang"][value="betrag"]');await pm.fill('#mgrAbschlussFrage [name="betrag"]','739.50');
    await pm.selectOption('#mgrAbschlussFrage [name="grund"]','Wechselgeld vom neuen Markttag im Abschluss');
    await pm.check('#mgrAbschlussFrage [name="geprueft"]');
    pruefe('PC-Manager: Name wird vom letzten Mal vorgeschlagen',await pm.inputValue('#mgrAbschlussFrage [name="name"]')==='Hansi');
    await pm.click('#mgrAbschlussFrage [data-wahl="ok"]');
    for(let i=0;i<20&&dienst.db.prepare('SELECT COUNT(*) n FROM closing_vermerke').get().n<2;i++)await pm.waitForTimeout(300);
    await pm.waitForTimeout(2500);
    rows=await pm.evaluate(()=>KCClosingCore.rows().map(r=>({id:r.closing.closingId,soll:r.closing.expectedCash})));
    pruefe('PC-Manager: Kasse 2 Teil-Irrtum → Soll 3.000 − 739,50 = 2.260,50, offener Übertrag 739,50',euro(rows.find(r=>r.id==='k2-vortag')?.soll)===2260.5&&/KASSE-02: offener Übertrag 739,50/.test(await pm.evaluate(()=>document.getElementById('mgrAbschluesse').innerText)),JSON.stringify(rows.find(r=>r.id==='k2-vortag')));

    // Rücknahme (Recovery): weiterer Eintrag, alles wie vorher
    await pm.evaluate(()=>document.querySelector('#mgrAbschluesse [data-vermerk-zurueck="k2-vortag"]').click());await pm.waitForTimeout(300);
    await pm.click('#mgrAbschlussFrage [data-wahl="ok"]');
    for(let i=0;i<20&&!/zurückgenommen – vom Mini-PC bestätigt/.test(await pm.evaluate(()=>document.getElementById('mgrAbschlussStand').textContent));i++)await pm.waitForTimeout(500);
    rows=await pm.evaluate(()=>KCClosingCore.rows().map(r=>({id:r.closing.closingId,soll:r.closing.expectedCash})));
    pruefe('PC-Manager: Vermerk zurückgenommen → Soll wieder 3.000, Vermerk bleibt als Eintrag erhalten',euro(rows.find(r=>r.id==='k2-vortag')?.soll)===3000&&dienst.db.prepare("SELECT COUNT(*) n FROM closing_vermerke WHERE closing_id='k2-vortag'").get().n===2);
    pruefe('PC-Manager: keine Seitenfehler',pErr.length===0,pErr.slice(0,2).join(' | '));

    // --- Live-Monitor (frische Seite): Kasse 1 heute fertig, Irrtum sichtbar ---
    const lm=await browser.newPage({viewport:{width:1400,height:900}});const lErr=[];lm.on('pageerror',e=>lErr.push(e.message));
    await abschirmen(lm);
    await lm.goto(`http://127.0.0.1:${PORT}/pc-manager/index.html`);
    let ab=null;
    for(let i=0;i<30;i++){ab=await lm.evaluate(()=>window.KCLiveMonitor?.abschlussHeute?.('KASSE-01')||null);if(ab&&ab.stand!=='unbekannt')break;await lm.waitForTimeout(500);}
    const markttag=new Date(Date.now()-6*3600000);const mtag=`${markttag.getFullYear()}-${String(markttag.getMonth()+1).padStart(2,'0')}-${String(markttag.getDate()).padStart(2,'0')}`;
    if(mtag===heute)pruefe('Live-Monitor: Kasse 1 „Tagesabschluss ✓“ und „⚠ 1× Irrtum“',ab?.stand==='fertig'&&/⚠ 1× Irrtum/.test(ab.text),ab&&ab.text);
    else console.log('  (Live-Monitor-Prüfung übersprungen: vor 06:00 gehört der Abschluss noch zum Vortag)');
    pruefe('Live-Monitor: keine Seitenfehler',lErr.length===0,lErr.slice(0,2).join(' | '));
  }finally{await browser.close();server.close();try{dienst.close?.()}catch(e){}}
  console.log(fehler?`\n${fehler} FEHLER`:'\nAbschluss als Irrtum kennzeichnen (KC-KASSE-ABSCHLUSS-IRRTUM): alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
