// KC-KASSE-ABSCHLUSS-QR – Durchlauf „ganzer Weg“ (Wunsch Hansi 29.11.2026: „Spiel den gesamten Weg einmal durch mit selbst gezählt und mit
// Kassenwart soll zählen … an den Kassen, Übergabe an PC-Manager, zählen im Money Butler, Übergabe an die Datenbank, Übernahme in KC Verwaltung.“)
//
// Echte Programme, nachgebaute Datenbank:
//   Kasse (pos/, Browser) → Kassen-Companion (hier: Übergabe-Stelle im Test) → ECHTER Manager-Dienst (markt-kasse-suite/backend-source,
//   eingebaute SQLite, Port 47392) → PC-Manager (pc-manager/, Browser) ← Money Butler (money-butler/, Browser) über die Datenbank.
// Die Datenbank-Funktion kc-finance-bridge ist im Test mit denselben Regeln nachgebaut wie die produktive (Pflichtfelder, Status) –
// es geht NIE etwas an die echte Datenbank (alle fremden Adressen werden abgebrochen).
//   Fall A „selbst gezählt“:   KASSE-01, Soll 273,50 € (150 Anfangsbestand + 123,50 bar), an der Kasse gezählt 273,50 € → Differenz 0.
//   Fall B „Kassenwart zählt“: KASSE-02, Soll 180,00 € (100 + 80), Money Butler zählt 179,50 € → Differenz −0,50 €.
// KC Verwaltung: übernimmt mit closing_report_list (nur nicht übernommene) und closing_report_mark_imported – hier mit derselben Abfrage geprüft.
// Aufruf: node tests/abschluss-gesamtweg.test.cjs   (braucht Playwright und die Pakete des Manager-Dienstes: npm install in markt-kasse-suite/backend-source)
try{require.resolve('playwright')}catch(e){console.log('  ueberspringen: Playwright nicht installiert');process.exit(0)}
const path=require('path'),fs=require('fs'),http=require('http');
const W=path.join(__dirname,'..'),DIENST=path.join(W,'markt-kasse-suite/backend-source');
let ManagerCompanion;try{({ManagerCompanion}=require(path.join(DIENST,'manager-companion')))}catch(e){console.log('  ueberspringen: Pakete des Manager-Dienstes fehlen (npm install in markt-kasse-suite/backend-source)');process.exit(0)}
const {chromium}=require('playwright');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg','.woff2':'font/woff2'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z!==''?'  ['+z+']':''}`);if(!b)fehler++};
const euro=(n)=>Math.round(Number(n)*100)/100;

// ---------- nachgebaute Datenbank (Regeln wie die produktive Edge Function kc-finance-bridge) ----------
const DB={cash_counts:[],closing_reports:[],anhaenge:0,id:0};
function bridge(b){
  const money=(v)=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)?Math.round(n*100)/100:null};
  switch(b.action){
    case 'cash_count_create':{
      if(b.sourceProgram!=='kc-money-butler')return[403,{error:'SOURCE_PROGRAM_NOT_ALLOWED'}];
      const actual=money(b.actualCash);
      if(!b.correlationId||!b.countId||!b.registerId||!b.businessDate||actual===null||actual<0)return[400,{error:'CASH_COUNT_FIELDS_REQUIRED'}];
      const row={id:'c'+(++DB.id),correlation_id:b.correlationId,count_id:b.countId,register_id:b.registerId,business_date:b.businessDate,actual_cash:actual,
        counted_at:b.countedAt||new Date().toISOString(),count_kind:b.countKind||'same-day',payload:b.payload||{},status:'pending_manager',source_program:'kc-money-butler',created_at:new Date().toISOString()};
      const i=DB.cash_counts.findIndex(x=>x.correlation_id===row.correlation_id);if(i>=0)DB.cash_counts[i]={...DB.cash_counts[i],...row,id:DB.cash_counts[i].id};else DB.cash_counts.push(row);
      return[200,{ok:true,count:row}];}
    case 'cash_count_list':return[200,{ok:true,items:DB.cash_counts.filter(x=>!(b.statuses||[]).length||b.statuses.includes(x.status))}];
    case 'cash_count_mark':{const x=DB.cash_counts.find(r=>r.id===b.id);if(!x||b.status!=='manager_received')return[404,{error:'CASH_COUNT_NOT_FOUND'}];x.status='manager_received';return[200,{ok:true,count:x}];}
    case 'cash_transfer_list':return[200,{ok:true,items:[]}];
    case 'closing_report_upsert':{
      const e=money(b.expectedCash),a=money(b.actualCash),d=money(b.difference);
      if(!b.correlationId||!b.registerId||!b.businessDate||e===null||a===null||d===null)return[400,{error:'CLOSING_REPORT_FIELDS_REQUIRED'}];
      const row={id:'r'+(++DB.id),correlation_id:b.correlationId,register_id:b.registerId,business_date:b.businessDate,expected_cash:e,actual_cash:a,difference:d,payload:b.payload||{},status:'pending',verwaltung_imported_at:null,source_program:'kc-bilderrechner'};
      const i=DB.closing_reports.findIndex(x=>x.correlation_id===row.correlation_id);if(i>=0)DB.closing_reports[i]={...DB.closing_reports[i],...row,id:DB.closing_reports[i].id,status:DB.closing_reports[i].status,verwaltung_imported_at:DB.closing_reports[i].verwaltung_imported_at};else DB.closing_reports.push(row);
      return[200,{ok:true,report:row}];}
    case 'closing_report_list':return[200,{ok:true,items:DB.closing_reports.filter(x=>b.onlyUnimported!==true||!x.verwaltung_imported_at)}];
    case 'closing_report_mark_imported':{const x=DB.closing_reports.find(r=>r.id===b.id);if(!x)return[404,{error:'CLOSING_REPORT_NOT_FOUND'}];x.status='verwaltung_imported';x.verwaltung_imported_at=new Date().toISOString();return[200,{ok:true,report:x}];}
    default:return[400,{error:'UNSUPPORTED_ACTION'}];
  }
}
async function abschirmen(pg){
  await pg.route(u=>!/^http:\/\/127\.0\.0\.1:(8797|47392)\//.test(u.href),r=>r.abort());        // nie ins echte Netz
  await pg.route(/\/functions\/v1\//,async r=>{                                                  // nachgebaute Datenbank
    const url=r.request().url();
    if(/kc-finance-bridge/.test(url)){let b={};try{b=JSON.parse(r.request().postData()||'{}')}catch(e){}const[st,j]=bridge(b);return r.fulfill({status:st,contentType:'application/json',body:JSON.stringify(j)});}
    if(/kc-communication-attachments/.test(url))return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,attachment:{id:'anhang-'+(++DB.anhaenge)}})});
    return r.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});
  });
}

(async()=>{
  await new Promise(r=>server.listen(8797,r));
  const dienst=new ManagerCompanion({dbPath:':memory:'});dienst._setupLiveMonitor(47392);      // ECHTER Manager-Dienst des Mini-PCs
  const browser=await chromium.launch();
  const heute=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);

  // =============== 1. KASSE: Tag läuft, abends Karte scannen ===============
  const kasse=await browser.newPage({viewport:{width:1280,height:800}});const kErr=[];kasse.on('pageerror',e=>kErr.push(e.message));
  await abschirmen(kasse);
  // Kassen-Companion: nimmt den Abschluss an (recorded:true) und reicht ihn an den Manager-Dienst weiter – wie Outbox → _push → _uebernehmeFachereignis
  const anCompanion=[];
  await kasse.route('http://127.0.0.1:8797/companion/**',async r=>{const b=JSON.parse(r.request().postData()||'{}');anCompanion.push(b);
    try{dienst._uebernehmeFachereignis({type:b.type,payload:b.payload})}catch(e){console.log('Manager-Dienst:',e.message)}
    r.fulfill({status:200,contentType:'application/json',body:'{"recorded":true}'})});
  await kasse.goto('http://127.0.0.1:8797/pos/index.html');await kasse.waitForTimeout(3500);
  const start=kasse.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
  for(let i=0;i<20&&!(await kasse.locator('#kcPinLockOverlay').count());i++)await kasse.waitForTimeout(300);
  if(await kasse.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await kasse.locator('#kcPinLockOverlay').count();i++){if(i)await kasse.waitForTimeout(300);for(const z of '1234')await kasse.click(`[data-pin-taste="${z}"]`);await kasse.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await kasse.waitForTimeout(1500);}
  await kasse.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    window.KCSyncConnection=Object.assign(window.KCSyncConnection||{},{buildUrl:(p)=>'http://127.0.0.1:8797/companion'+p});});
  async function tagLaeuft(kasseId,anfang,bar){
    await kasse.evaluate(({kasseId,anfang,bar})=>{state.master.registerId=kasseId;state.cart.length=0;const t=new Date().toISOString();
      const mv=JSON.parse(localStorage.getItem('kc_cash_movements')||'[]');mv.push({registerId:kasseId,total:anfang,type:'opening',time:t,importedAt:t,transferId:'test-'+kasseId});localStorage.setItem('kc_cash_movements',JSON.stringify(mv));
      saveTransactions([...readTransactions(),{id:'tx-'+kasseId,registerId:kasseId,time:new Date(Date.now()+1000).toISOString(),method:'cash',total:bar,due:bar,lines:[]}]);},{kasseId,anfang,bar});
  }
  async function scanne(code){await kasse.evaluate(()=>document.activeElement?.blur?.());await kasse.keyboard.type(code,{delay:5});await kasse.keyboard.press('Enter');await kasse.waitForTimeout(700);}
  const weg=async()=>{for(let i=0;i<12;i++){const t=await kasse.evaluate(()=>document.querySelector('#kcSchnellWeg')?.textContent||'');if(/Übergeben/.test(t))return t;await kasse.waitForTimeout(600);}return kasse.evaluate(()=>document.querySelector('#kcSchnellWeg')?.textContent||'');};

  // Fall A – selbst gezählt
  await tagLaeuft('KASSE-01',150,123.5);await kasse.waitForTimeout(1200);
  await scanne('CMD-TAGESABSCHLUSS');
  pruefe('A Kasse: Karte öffnet den Abschluss, Soll 273,50 €',/273,50/.test(await kasse.evaluate(()=>document.querySelector('#kcSchnellSoll')?.textContent||'')));
  await kasse.click('#kcSchnellZaehlen');await kasse.click('#closingDialog [data-closing-count-mode="count"]');await kasse.waitForTimeout(300);
  for(const [wert,anzahl] of [[100,2],[50,1],[20,1],[2,1],[1,1],[0.5,1]]){const sel=`#closingCountInputs input[data-value="${wert}"]`;await kasse.fill(sel,String(anzahl));await kasse.dispatchEvent(sel,'input');}
  await kasse.waitForTimeout(300);await kasse.click('#createClosingCode');
  pruefe('A Kasse: „Übergeben – geht automatisch an den PC-Manager“',/Übergeben/.test(await weg()));
  await kasse.click('#kcSchnellOk');

  // Fall B – Kassenwart zählt
  await tagLaeuft('KASSE-02',100,80);await kasse.waitForTimeout(1200);
  await scanne('CMD-TAGESABSCHLUSS');
  pruefe('B Kasse: Karte öffnet den Abschluss, Soll 180,00 €',/180,00/.test(await kasse.evaluate(()=>document.querySelector('#kcSchnellSoll')?.textContent||'')));
  await kasse.click('#createClosingCode');
  pruefe('B Kasse: „Übergeben“',/Übergeben/.test(await weg()));
  await kasse.click('#kcSchnellOk');
  pruefe('Kasse: keine Seitenfehler',kErr.length===0,kErr.slice(0,2).join(' | '));

  // =============== 2. MANAGER-DIENST (Mini-PC): hat beide Abschlüsse? ===============
  const liste=await (await fetch('http://127.0.0.1:47392/abschluesse/liste')).json();
  const a1=liste.abschluesse.find(x=>x.registerId==='KASSE-01'),a2=liste.abschluesse.find(x=>x.registerId==='KASSE-02');
  pruefe('Manager-Dienst: beide Abschlüsse gespeichert',!!a1&&!!a2,liste.abschluesse.length);
  pruefe('Manager-Dienst: liefert sie vollständig (format KC_CASH_CLOSING, Geschäftstag)',a1?.format==='KC_CASH_CLOSING'&&a1?.businessDate===heute&&a2?.format==='KC_CASH_CLOSING');
  pruefe('Manager-Dienst: Soll A 273,50 / B 180,00',euro(a1?.expectedCash)===273.5&&euro(a2?.expectedCash)===180,`${a1?.expectedCash} / ${a2?.expectedCash}`);
  pruefe('Manager-Dienst: A bringt die Zählung der Kasse mit, B nicht',euro(a1?.cashCount?.total)===273.5&&!a2?.cashCount);

  // =============== 3. MONEY BUTLER (Kassenwart, nächster Tag): Kasse 2 zählen und senden ===============
  const mb=await browser.newPage({viewport:{width:1280,height:900}});const mErr=[];mb.on('pageerror',e=>mErr.push(e.message));const meldungen=[];mb.on('dialog',d=>{meldungen.push(d.message());d.accept()});
  await abschirmen(mb);
  await mb.goto('http://127.0.0.1:8797/money-butler/index.html');await mb.waitForTimeout(2500);
  await mb.evaluate(()=>{window.KCMoneyButlerAuth=Object.assign(window.KCMoneyButlerAuth||{},{getAccessToken:async()=>'test-token'});document.body.classList.remove('mb-auth-locked','mb-auth-pending');const g=document.getElementById('mbAuthGate');if(g)g.hidden=true;});   // wie showApp() nach erfolgreicher Anmeldung
  await mb.click('[data-type="count"]');await mb.selectOption('#register','KASSE-02');await mb.fill('#effectiveDate',heute);await mb.dispatchEvent('#effectiveDate','change');
  for(const [wert,anzahl] of [[100,1],[50,1],[20,1],[5,1],[2,2],[0.5,1]]){const sel=`#denoms input[data-value="${wert}"]`;await mb.fill(sel,String(anzahl));await mb.dispatchEvent(sel,'input');}
  await mb.click('#generate');await mb.waitForTimeout(600);
  pruefe('Money Butler: Zählung erzeugt (KCOUNT1) über 179,50 €',await mb.evaluate(()=>/^KCOUNT1:/.test(document.getElementById('payload').value))&&/179,50/.test(await mb.evaluate(()=>document.getElementById('total')?.textContent||'')),meldungen.join(' | '));
  await mb.click('[data-handover-method="communicator"]');await mb.waitForTimeout(300);await mb.click('#handoverStartButton');   // wie der Kassenwart: „📨 KC Communicator – von zuhause an den PC-Manager“ → Starten
for(let i=0;i<20&&!DB.cash_counts.length;i++)await mb.waitForTimeout(300);
  const z=DB.cash_counts.find(x=>x.register_id==='KASSE-02');
  pruefe('Datenbank: Zählung des Kassenwarts angekommen (KASSE-02, 179,50 €, Markttag)',!!z&&z.actual_cash===179.5&&z.business_date===heute,JSON.stringify(z&&{k:z.register_id,b:z.actual_cash,t:z.business_date}));
  pruefe('Money Butler: keine Seitenfehler',mErr.length===0,mErr.slice(0,2).join(' | '));

  // =============== 4. PC-MANAGER (Mini-PC): holt Abschlüsse + Zählung von selbst, gibt fertige Ergebnisse an die Datenbank ===============
  const pm=await browser.newPage({viewport:{width:1400,height:900}});const pErr=[];pm.on('pageerror',e=>pErr.push(e.message));
  await abschirmen(pm);
  await pm.addInitScript(()=>{localStorage.setItem('kcm_sync',JSON.stringify({token:'test-token'}));window.KC_COMMUNICATION_ACCESS_TOKEN='test-token';});
  await pm.goto('http://127.0.0.1:8797/pc-manager/index.html');
  await pm.evaluate(()=>{window.KCSupabase=Object.assign(window.KCSupabase||{},{holeZugriffsToken:()=> 'test-token'})});
  for(let i=0;i<60&&DB.closing_reports.length<2;i++){await pm.waitForTimeout(1000);if(i===15)await pm.evaluate(()=>window.KCSupabase=Object.assign(window.KCSupabase||{},{holeZugriffsToken:()=> 'test-token'}));}
  pruefe('PC-Manager: Zählung aus der Datenbank übernommen (Status manager_received)',z?.status==='manager_received',z?.status);
  const zeilen=await pm.evaluate(()=>(window.KCClosingCore?.rows?.()||[]).map(r=>({k:r.closing?.registerId,soll:r.closing?.expectedCash,ist:r.actual,diff:r.diff,tag:r.businessDate})));
  const zA=zeilen.find(r=>r.k==='KASSE-01'),zB=zeilen.find(r=>r.k==='KASSE-02');
  pruefe('PC-Manager „Kassenabschluss“: A Soll 273,50 · Ist 273,50 · Differenz 0',euro(zA?.soll)===273.5&&euro(zA?.ist)===273.5&&euro(zA?.diff)===0,JSON.stringify(zA));
  pruefe('PC-Manager „Kassenabschluss“: B Soll 180,00 · Ist 179,50 · Differenz −0,50',euro(zB?.soll)===180&&euro(zB?.ist)===179.5&&euro(zB?.diff)===-0.5,JSON.stringify(zB));
  const rA=DB.closing_reports.find(x=>x.register_id==='KASSE-01'),rB=DB.closing_reports.find(x=>x.register_id==='KASSE-02');
  pruefe('Datenbank: fertiges Ergebnis A (273,50 / 273,50 / 0) – ohne Handgriff',!!rA&&rA.expected_cash===273.5&&rA.actual_cash===273.5&&rA.difference===0,JSON.stringify(rA&&[rA.expected_cash,rA.actual_cash,rA.difference]));
  pruefe('Datenbank: fertiges Ergebnis B (180,00 / 179,50 / −0,50) – ohne Handgriff',!!rB&&rB.expected_cash===180&&rB.actual_cash===179.5&&rB.difference===-0.5,JSON.stringify(rB&&[rB.expected_cash,rB.actual_cash,rB.difference]));
  pruefe('Datenbank: Ergebnis enthält Anfangsbestand, Barverkäufe und Geschäftstag',rB?.payload?.cashIn===100&&rB?.payload?.cashSales===80&&rB?.business_date===heute,JSON.stringify(rB&&{an:rB.payload?.cashIn,bar:rB.payload?.cashSales,t:rB.business_date}));
  pruefe('PC-Manager: keine Seitenfehler',pErr.length===0,pErr.slice(0,2).join(' | '));

  // =============== 5. KC VERWALTUNG: übernimmt die fertigen Tagesabschlüsse ===============
  const[,offen]=bridge({action:'closing_report_list',onlyUnimported:true});
  pruefe('KC Verwaltung: findet beide Tagesabschlüsse zur Übernahme',offen.items.length===2);
  for(const r of offen.items)bridge({action:'closing_report_mark_imported',id:r.id});
  const[,danach]=bridge({action:'closing_report_list',onlyUnimported:true});
  pruefe('KC Verwaltung: nach der Übernahme nichts mehr offen (kein Doppel)',danach.items.length===0);

  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nGanzer Weg Kasse → PC-Manager → Money Butler → Datenbank → KC Verwaltung: alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
