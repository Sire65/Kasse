// KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026) – Plausibilitätsprüfung vor jedem Tagesabschluss.
// Anlass: Kasse 1 am 12.12. um 09:46 von zu Hause versehentlich abgeschlossen (nur Wechselgeld 739,50 €), bei Kasse 2 landete das
// Wechselgeld vom 12.12. im Abschluss vom 11.12., am 11.12. zwei leere Abschlüsse über 0 € an Kasse 1.
// Geprüft: Regeln (im Sandkasten), am Tablet (echte Kasse + Schulungskasse im Browser, „Trotzdem“, „Abbrechen“, „Nur bis zum
// Markttagwechsel“, schlichte Ansicht), Fern-Abschluss (Warnung statt Selbst-Abschluss, erneutes „Trotzdem“), PC-Manager (Vorprüfung,
// Kassenname groß, Warnung der Kasse → „Trotzdem“ schickt den neuen Auftrag). Aufruf: node tests/abschluss-pruefung.test.cjs
const http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm');
const W=path.join(__dirname,'..');
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z!==''?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');

// --- statisch: atomar eingebaut, Schulung gleich ---
for(const d of ['pos','schulung/pos']){
  const h=read(d+'/index.html'),sw=read(d+'/service-worker.js');
  pruefe(d+': Prüfmodul + Fern 1.1.0 + Fernbefehl 1.5.0 + app r98 in Seite und Zwischenspeicher',
    h.includes('<script src="kc-abschluss-pruefung.js?build=1.1.1"></script>')&&sw.includes('"./kc-abschluss-pruefung.js?build=1.1.1"')
    &&h.includes('kc-abschluss-fern.js?build=1.1.2')&&sw.includes('kc-abschluss-fern.js?build=1.1.2')
    &&h.includes('kc-sync-remote-command.js?build=1.8.6')&&sw.includes('kc-sync-remote-command.js?build=1.8.6')
    &&h.includes("'app.js?build=0.31.3.6-r187-schulung-sendet-nicht'")&&sw.includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')
    &&h.includes("'kc-abschluss-schnell.js?build=1.0.2'")&&sw.includes('kc-abschluss-schnell.js?build=1.0.2'));
  for(const f of ['kc-abschluss-pruefung.js','kc-abschluss-fern.js','kc-sync-remote-command.js','kc-abschluss-schnell.js'])
    pruefe(d+': '+f+' gleich wie Kasse',read(d+'/'+f)===read('pos/'+f));
}
pruefe('PC-Manager und Schulung: gleiche kc-abschluesse-manager.js 0.4.0',read('pc-manager/kc-abschluesse-manager.js')===read('schulung/pc-manager/kc-abschluesse-manager.js')
  &&['pc-manager','schulung/pc-manager'].every(d=>read(d+'/index.html').includes('kc-abschluesse-manager.js?build=0.4.4')));
const app=read('pos/app.js');
pruefe('kein Parallel-Core: Prüfmodul baut keinen Abschluss',!/createClosing\(|KCLOSE1:|format:\s*['"]KC_CASH_CLOSING/.test(read('pos/kc-abschluss-pruefung.js')));
pruefe('Kasse: geprüft wird VOR createClosing, „Trotzdem“ wird im Abschluss vermerkt',/function abschliessenMitRueckmeldung\(opts=\{\}\)\{\n  if\(!opts\.geprueft&&window\.KCAbschlussPruefung\?\.pruefe\)/.test(app)&&app.includes('payload.pruefungTrotzdem='));
pruefe('Kasse: nächster Abschluss beginnt bei periodEnd (nur bis Markttagwechsel)',app.includes('const startAt=(prior?.periodEnd&&String(prior.periodEnd)<=String(prior.createdAt)?prior.periodEnd:prior?.createdAt)||null;'));
pruefe('Kasse und Schulung: gleiche Abschluss-Logik',['function closingSnapshot','function createClosing','function abschliessenMitRueckmeldung'].every(k=>{
  const s=t=>t.slice(t.indexOf(k),t.indexOf('\n}\n',t.indexOf(k))).split('\n').filter(z=>!/^\s*\/\//.test(z)).join('\n');return s(app)===s(read('schulung/pos/app.js'))}));
const fb=read('pos/kc-sync-remote-command.js');
pruefe('Fernbefehl: „abschluss_fern:{…}“ übernimmt nur trotzdem/bisMarkttag',fb.includes("startsWith('abschluss_fern:')")&&fb.includes('fernOpts = { trotzdem: j.trotzdem === true, bisMarkttag: j.bisMarkttag === true }'));

// --- Regeln im Sandkasten ---
{
  const ctx={localStorage:{getItem:()=>null},Date,JSON,Math,Number,String,Array,Set,console};ctx.globalThis=ctx;vm.createContext(ctx);
  vm.runInContext(read('pos/kc-abschluss-pruefung.js'),ctx);
  const P=ctx.KCAbschlussPruefung;const codes=w=>w.map(x=>x.code).sort().join(',');
  const iso=(d,h,m=0)=>new Date(2026,11,d,h,m).toISOString();
  const jetzt=iso(12,9,46);
  // Kasse 1, 12.12. 09:46: nur Wechselgeld, letzter Abschluss gestern 22:31
  let w=P.pruefe({tx:[],movements:[{total:739.5,importedAt:iso(12,8,30)}],withdrawals:[],tips:[],cashIn:739.5,expectedCash:739.5},{jetzt,prior:{createdAt:iso(11,22,31),expectedCash:0}});
  pruefe('Regel: nur Wechselgeld, kein Verkauf → „kein_verkauf“',codes(w)==='kein_verkauf'&&/739,50/.test(w[0].text),codes(w));
  // Kasse 1, 11.12. 22:31: leerer Abschluss, zweimal gedrückt
  w=P.pruefe({tx:[],movements:[],withdrawals:[],tips:[],cashIn:0,expectedCash:0},{jetzt:iso(11,22,32),prior:{createdAt:iso(11,22,31),expectedCash:0}});
  pruefe('Regel: leerer Abschluss kurz nach dem letzten → „leer“ + „kurz_danach“',codes(w)==='kurz_danach,leer',codes(w));
  // Kasse 2, 12.12. 11:01: Verkäufe vom 11.12., Wechselgeld vom 12.12.
  w=P.pruefe({tx:[{time:iso(11,19,0)},{time:iso(11,21,40)}],movements:[{total:500,importedAt:iso(11,10,0)},{total:739.5,importedAt:iso(12,8,30)}],withdrawals:[],tips:[],cashIn:1239.5,expectedCash:3000},{jetzt:iso(12,11,1),prior:{createdAt:iso(10,22,0)}});
  const wg=w.find(x=>x.code==='wechselgeld_neuer_markttag');
  pruefe('Regel: Wechselgeld vom neuen Markttag im Abschluss des Vortags erkannt (739,50 €)',codes(w)==='wechselgeld_neuer_markttag'&&wg.betrag===739.5,codes(w));
  pruefe('Regel: „Nur bis zum Markttagwechsel“ endet direkt vor dem Wechselgeld des neuen Tags',wg&&wg.bisZeit===new Date(Date.parse(iso(12,8,30))-1).toISOString(),wg&&wg.bisZeit);
  w=P.pruefe({tx:[{time:iso(11,19,0)},{time:iso(12,10,0)}],movements:[],withdrawals:[],tips:[],cashIn:0,expectedCash:8},{jetzt:iso(12,11,0),prior:null});
  pruefe('Regel: Verkäufe aus zwei Markttagen → „mehrere_markttage“',codes(w)==='mehrere_markttage',codes(w));
  w=P.pruefe({tx:[{time:iso(12,12,0)},{time:iso(12,21,0)}],movements:[{total:739.5,importedAt:iso(12,8,30)}],withdrawals:[],tips:[],cashIn:739.5,expectedCash:1500},{jetzt:iso(12,21,30),prior:{createdAt:iso(11,22,0)}});
  pruefe('Regel: normaler Abend-Abschluss → keine Meldung',w.length===0,codes(w));
}

let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('  Browserteil uebersprungen: Playwright nicht installiert');process.exit(fehler?1:0)}
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const PORT=8793;
const zu=async pg=>{await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await pg.waitForTimeout(300)};
const abschluesse=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('kc_closings')||'[]'));
const verkauf=(pg,zeit)=>pg.evaluate(zeit=>{saveTransactions([...readTransactions(),{transactionId:'p-'+Math.random(),time:zeit||new Date().toISOString(),registerId:state.master.registerId,type:'sale',payment:'cash',paymentMethod:'cash',total:4,due:4,items:[]}])},zeit);
const wechselgeld=(pg,betrag,zeit)=>pg.evaluate(({betrag,zeit})=>{const mv=JSON.parse(localStorage.getItem('kc_cash_movements')||'[]');mv.push({registerId:state.master.registerId,total:betrag,type:'opening',time:zeit,importedAt:zeit,transferId:'wg-'+Math.random()});localStorage.setItem('kc_cash_movements',JSON.stringify(mv))},{betrag,zeit});
// alle bisherigen Abschlüsse „vor drei Tagen“ (sonst meldet die Prüfung „kurz danach“)
// (bereits abgeschlossene Bons und Wechselgeld rücken mit nach hinten, damit sie nicht erneut in den Abschluss fallen)
const alt=pg=>pg.evaluate(()=>{const l=JSON.parse(localStorage.getItem('kc_closings')||'[]');const t=new Date(Date.now()-3*86400000).toISOString(),v=new Date(Date.now()-4*86400000).toISOString();l.forEach(c=>{c.createdAt=t;c.periodEnd=t});localStorage.setItem('kc_closings',JSON.stringify(l));
  saveTransactions(readTransactions().map(x=>({...x,time:v})));const mv=JSON.parse(localStorage.getItem('kc_cash_movements')||'[]').map(m=>({...m,time:v,importedAt:v}));localStorage.setItem('kc_cash_movements',JSON.stringify(mv))});
const fenster=pg=>pg.evaluate(()=>{const d=document.getElementById('kcAbschlussPruefung');return d?{offen:d.open,text:d.innerText,codes:[...d.querySelectorAll('[data-warnung]')].map(x=>x.dataset.warnung),bis:!!d.querySelector('[data-wahl="bis_markttag"]')}:null});
const tag=(d)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

(async()=>{
  await new Promise(r=>server.listen(PORT,r));
  const browser=await chromium.launch();
  try{
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    /* r181 (KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN): hier wird der Abschluss mit echten Bons geprüft (gleicher Programmtext wie die Kasse) - deshalb ohne den festen Übungsmodus der Schulungskasse */
    await pg.addInitScript(()=>{Object.defineProperty(window,'KC_SCHULUNG_FEST',{value:false,writable:false})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    let befehl=null;
    await pg.route('**/kc-sync-pending-command*',r=>{const b=befehl;befehl=null;r.fulfill({contentType:'application/json',body:JSON.stringify({befehl:b})})});
    await pg.route(u=>!new RegExp(`^http://127\\.0\\.0\\.1:${PORT}/`).test(u.href)&&!/kc-sync-pending-command/.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:${PORT}/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await zu(pg);
    await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}
      window.__fern=[];const lev=window.KCSyncLiveEvent||(window.KCSyncLiveEvent={});const a=lev.send;
      lev.send=(typ,p)=>{if(typ==='abschluss_status')window.__fern.push(p);try{return a&&a.call(lev,typ,p)}catch(e){}};});
    // Ausgangslage: alles abgeschlossen, alter Abschluss
    await pg.evaluate(()=>{openClosingDialog();createClosing()});await zu(pg);await alt(pg);
    let vorher=(await abschluesse(pg)).length;

    // 1. Am Tablet: normaler Abschluss mit Verkauf → keine Rückfrage, wie bisher
    await verkauf(pg);
    await pg.evaluate(()=>openClosingDialog());await pg.click('#createClosingCode');await pg.waitForTimeout(500);
    pruefe(seite+': normaler Abschluss → keine Rückfrage, gespeichert',!(await fenster(pg))&&(await abschluesse(pg)).length===vorher+1);
    await zu(pg);vorher++;

    // 2. Gleich noch einmal (leer, < 30 Min.) → Rückfrage; „Abbrechen“ → nichts gespeichert
    await pg.evaluate(()=>openClosingDialog());await pg.click('#createClosingCode');await pg.waitForTimeout(400);
    let f=await fenster(pg);
    pruefe(seite+': leerer Abschluss kurz danach → klare Rückfrage mit Kassenname',f&&f.offen&&f.codes.includes('leer')&&f.codes.includes('kurz_danach')&&/Trotzdem abschließen/.test(f.text)&&/Abbrechen/.test(f.text),JSON.stringify(f&&f.codes));
    await pg.click('#kcAbschlussPruefung [data-wahl="abbrechen"]');await pg.waitForTimeout(300);
    pruefe(seite+': „Abbrechen“ → kein Abschluss, Tagesabschluss-Dialog bleibt offen',(await abschluesse(pg)).length===vorher&&await pg.evaluate(()=>document.getElementById('closingDialog').open));
    // 3. „Trotzdem abschließen“ → Abschluss mit Vermerk pruefungTrotzdem
    await pg.click('#createClosingCode');await pg.waitForTimeout(400);
    await pg.click('#kcAbschlussPruefung [data-wahl="trotzdem"]');await pg.waitForTimeout(600);
    let l=await abschluesse(pg);
    pruefe(seite+': „Trotzdem abschließen“ → Abschluss gespeichert, Hinweis vermerkt',l.length===vorher+1&&(l.at(-1).pruefungTrotzdem||[]).includes('leer'),JSON.stringify(l.at(-1)?.pruefungTrotzdem));
    await zu(pg);await alt(pg);vorher++;

    // 4. Kasse-2-Fall: Verkäufe gestern, Wechselgeld heute früh → „Nur bis zum Markttagwechsel“
    const gestern=new Date(Date.now()-86400000);gestern.setHours(20,0,0,0);
    // „heute früh“: nie vor 00:00 Uhr heute – sonst fällt es in der ersten Minute nach Mitternacht auf den Vortag (CI-Lauf 00:00:42)
    const heuteNull=new Date();heuteNull.setHours(0,0,0,1);const frueh=new Date(Math.max(heuteNull.getTime(),Date.now()-60000));
    await verkauf(pg,gestern.toISOString());await wechselgeld(pg,739.5,frueh.toISOString());
    await pg.evaluate(()=>openClosingDialog());await pg.click('#createClosingCode');await pg.waitForTimeout(400);
    f=await fenster(pg);
    pruefe(seite+': Wechselgeld vom neuen Markttag erkannt, „Nur bis zum Markttagwechsel“ angeboten',f&&f.codes.includes('wechselgeld_neuer_markttag')&&f.bis&&/739,50/.test(f.text),JSON.stringify(f&&f.codes));
    await pg.click('#kcAbschlussPruefung [data-wahl="bis_markttag"]');await pg.waitForTimeout(600);
    l=await abschluesse(pg);const b=l.at(-1);
    pruefe(seite+': Abschluss nur bis zum Markttagwechsel: 1 Bon, ohne das neue Wechselgeld, Markttag gestern',l.length===vorher+1&&b.transactionCount===1&&b.cashIn===0&&b.bisMarkttagwechsel===true&&b.businessDate===tag(gestern)&&b.periodEnd<b.createdAt,JSON.stringify({tc:b?.transactionCount,ein:b?.cashIn,tag:b?.businessDate}));
    const rest=await pg.evaluate(()=>{const s=closingSnapshot();return {tx:s.tx.length,ein:s.cashIn}});
    pruefe(seite+': das Wechselgeld von heute bleibt für den nächsten Abschluss (739,50 €)',rest.tx===0&&rest.ein===739.5,JSON.stringify(rest));
    await zu(pg);vorher++;

    // 5. Fern-Abschluss mit Auffälligkeit (nur Wechselgeld) → Warnung zurück, KEIN Fenster, KEIN Selbst-Abschluss
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=2});
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(3500);
    let m=await pg.evaluate(()=>window.__fern.slice());
    pruefe(seite+': Fern-Abschluss nur Wechselgeld → Meldung „warnung“ mit Hinweis an den PC-Manager',m.at(-1)?.status==='warnung'&&m.at(-1).warnungen.some(w=>w.code==='kein_verkauf')&&m.at(-1).quelle==='fern',JSON.stringify(m.at(-1)));
    pruefe(seite+': … kein Fenster und auch nach Ablauf der Uhr kein Abschluss',!(await pg.evaluate(()=>!!document.getElementById('kcAbschlussFernOverlay')))&&(await abschluesse(pg)).length===vorher);
    // 6. Erneutes „Trotzdem“ vom PC-Manager über den Companion → Fenster mit Hinweis, nach der Uhr Abschluss
    befehl='abschluss_fern:{"trotzdem":true}';
    for(let i=0;i<30&&!(await pg.evaluate(()=>!!document.getElementById('kcAbschlussFernOverlay')));i++)await pg.waitForTimeout(1000);
    const ov=await pg.evaluate(()=>document.getElementById('kcAbschlussFernOverlay')?.innerText||'');
    pruefe(seite+': „Trotzdem“ vom PC-Manager → Kasse fragt wie gewohnt nach und nennt den Hinweis',/Kassenwart möchte/.test(ov)&&/trotz Hinweis/.test(ov),ov.slice(0,120));
    await pg.waitForTimeout(3500);
    l=await abschluesse(pg);m=await pg.evaluate(()=>window.__fern.slice());
    pruefe(seite+': danach Abschluss von zu Hause mit Vermerk',l.length===vorher+1&&l.at(-1).ausgeloest==='fern'&&(l.at(-1).pruefungTrotzdem||[]).includes('kein_verkauf')&&m.at(-1)?.status==='gemacht',JSON.stringify(m.at(-1)?.status));
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=undefined});await alt(pg);vorher++;

    // 7. Schlichte Ansicht (Abschluss-Karte): „Trotzdem“ → Erfolgsmeldung erscheint trotzdem
    await pg.evaluate(()=>KCAbschlussSchnell.oeffnen());await pg.waitForTimeout(500);
    await pg.evaluate(()=>{const l=JSON.parse(localStorage.getItem('kc_closings')||'[]');l.at(-1).createdAt=new Date(Date.now()-60000).toISOString();l.at(-1).periodEnd=l.at(-1).createdAt;localStorage.setItem('kc_closings',JSON.stringify(l))});
    await pg.click('#createClosingCode');await pg.waitForTimeout(400);
    pruefe(seite+': schlichte Ansicht: Rückfrage erscheint über dem Abschluss',!!(await fenster(pg))?.offen);
    await pg.click('#kcAbschlussPruefung [data-wahl="trotzdem"]');await pg.waitForTimeout(800);
    pruefe(seite+': schlichte Ansicht: nach „Trotzdem“ „Tagesabschluss gespeichert“',/Tagesabschluss gespeichert/.test(await pg.evaluate(()=>document.getElementById('kcSchnellFertig')?.textContent||''))&&(await abschluesse(pg)).length===vorher+1);
    await zu(pg);
    pruefe(seite+': keine Seitenfehler',!errs.length,errs.join(' | ').slice(0,200));
    await pg.close();
  }

  // 8. PC-Manager: Vorprüfung, Kassenname groß, Warnung der Kasse → „Trotzdem“ schickt einen neuen Auftrag
  {
    const pg=await browser.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!new RegExp(`^http://127\\.0\\.0\\.1:${PORT}/`).test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:${PORT}/pc-manager/vendor/qrcode-generator.js`);
    await pg.setContent('<select id="mgrAbschlussKasse"><option value="KASSE-01">KASSE-01</option></select><button id="mgrAbschlussFern"></button><p id="mgrAbschlussStand"></p><div id="mgrAbschluesse"></div>');
    await pg.evaluate(()=>{window.__auftrag=[];window.__status=null;
      window.registers=undefined;
      const vor=new Date(Date.now()-10*60000).toISOString();
      window.fetch=async(u,o)=>{u=String(u);
        if(u.endsWith('/remote-command/queue')){__auftrag.push(JSON.parse(o.body));return new Response('{"eingereiht":true}',{status:200})}
        if(u.includes('/live-event-log'))return new Response(JSON.stringify({events:__status?[{type:'abschluss_status',receivedAt:new Date().toISOString(),payload:__status}]:[]}),{status:200});
        if(u.includes('/abschluesse/liste'))return new Response(JSON.stringify({abschluesse:[{closingId:'c1',registerId:'KASSE-01',registerName:'Kasse 1',createdAt:vor,businessDate:'2026-12-12',expectedCash:0,transactionCount:0}],vermerke:[]}),{status:200});
        return new Response('{}',{status:404})};});
    for(const f of ['shared/kc-abschluss-vermerk.js','pc-manager/kc-abschluesse-manager.js'])await pg.addScriptTag({content:read(f)});
    await pg.evaluate(()=>KCAbschluesseManager.laden());await pg.waitForTimeout(300);
    await pg.click('#mgrAbschlussFern');await pg.waitForTimeout(300);
    const d=await pg.evaluate(()=>{const k=document.getElementById('mgrAbschlussFrageKasse');return {offen:!!document.getElementById('mgrAbschlussFrage')?.open,kasse:k?.textContent||'',gross:parseFloat(getComputedStyle(k).fontSize),text:document.getElementById('mgrAbschlussFrage')?.innerText||'',codes:[...document.querySelectorAll('#mgrAbschlussFrage [data-warnung]')].map(x=>x.dataset.warnung)}});
    pruefe('PC-Manager: Rückfrage mit Kassenname GROSS',d.offen&&/Kasse 1/.test(d.kasse)&&/KASSE-01/.test(d.kasse)&&d.gross>=30,JSON.stringify({k:d.kasse,g:d.gross}));
    pruefe('PC-Manager: Vorprüfung vor dem Absenden (letzter Abschluss vor 10 Min., leer)',d.codes.includes('kurz_danach')&&d.codes.includes('letzter_leer')&&/Trotzdem auslösen/.test(d.text),JSON.stringify(d.codes));
    await pg.click('#mgrAbschlussFrage [data-wahl="abbrechen"]');await pg.waitForTimeout(200);
    pruefe('PC-Manager: „Abbrechen“ → kein Auftrag',await pg.evaluate(()=>__auftrag.length===0));
    await pg.click('#mgrAbschlussFern');await pg.waitForTimeout(300);
    await pg.click('#mgrAbschlussFrage [data-wahl="ok"]');await pg.waitForTimeout(500);
    pruefe('PC-Manager: nach Bestätigung genau ein Auftrag abschluss_fern',await pg.evaluate(()=>__auftrag.length===1&&__auftrag[0].command==='abschluss_fern'&&__auftrag[0].registerId==='KASSE-01'));
    await pg.evaluate(()=>{__status={registerId:'KASSE-01',quelle:'fern',status:'warnung',warnungen:[{code:'wechselgeld_neuer_markttag',text:'Wechselgeld vom Sa., 12.12. (739,50 €) würde in den Abschluss für den Markttag Fr., 11.12. fallen.'}],bisMarkttagMoeglich:true,expectedCash:2739.5,transactionCount:80}});
    for(let i=0;i<20&&!(await pg.evaluate(()=>!!document.getElementById('mgrAbschlussFrage')?.open));i++)await pg.waitForTimeout(1000);
    const w=await pg.evaluate(()=>({stand:document.getElementById('mgrAbschlussStand').textContent,text:document.getElementById('mgrAbschlussFrage')?.innerText||'',kn:[...document.querySelectorAll('#mgrAbschlussFrage [data-wahl]')].map(b=>b.dataset.wahl)}));
    pruefe('PC-Manager: Warnung der Kasse wird angezeigt – „NICHT abgeschlossen“, nie „erledigt“',/NICHT abgeschlossen/.test(w.stand)&&/739,50/.test(w.text)&&!/✅/.test(w.stand),w.stand.slice(0,100));
    pruefe('PC-Manager: Auswahl Abbrechen / Nur bis Markttagwechsel / Trotzdem',w.kn.join()==='abbrechen,bis_markttag,trotzdem',w.kn.join());
    await pg.click('#mgrAbschlussFrage [data-wahl="bis_markttag"]');await pg.waitForTimeout(500);
    const a2=await pg.evaluate(()=>__auftrag.slice());
    pruefe('PC-Manager: „Nur bis zum Markttagwechsel“ → neuer Auftrag abschluss_fern:{"bisMarkttag":true}',a2.length===2&&a2[1].command==='abschluss_fern:{"bisMarkttag":true}',JSON.stringify(a2[1]));
    pruefe('PC-Manager: keine Seitenfehler',!errs.length,errs.join(' | '));
    await pg.close();
  }
  }finally{await browser.close();server.close()}
  console.log(fehler?`\n${fehler} FEHLER`:'\nPlausibilitätsprüfung vor dem Tagesabschluss (KC-KASSE-ABSCHLUSS-PRUEFUNG): alles grün.');process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
