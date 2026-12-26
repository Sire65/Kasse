// KC-KASSE-ABSCHLUSS-FERN (08.12.2026, Wunsch Hansi: Tagesabschluss der Tablet-Kassen von Zuhause über den PC-Manager auslösen).
// Entscheidungen: Zählung „Beim Kassenwart“ · Kasse fragt vorher nach · ohne Antwort und ohne offenen Bon nach 3 Minuten selbst.
// Echte Kasse und Schulungskasse im Browser, ohne Netz nach außen. Aufruf: node tests/abschluss-fern.test.cjs
const http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');

// --- statisch ---
for(const d of ['pos','schulung/pos']){
  pruefe(d+': Modul in Seite und Zwischenspeicher (atomar)',read(d+'/index.html').includes('<script src="kc-abschluss-fern.js?build=1.1.2"></script>')&&read(d+'/service-worker.js').includes('"./kc-abschluss-fern.js?build=1.1.2"'));
  pruefe(d+': Fernbefehl-Modul 1.2.0 in Seite und Zwischenspeicher',read(d+'/index.html').includes('kc-sync-remote-command.js?build=1.8.6')&&read(d+'/service-worker.js').includes('kc-sync-remote-command.js?build=1.8.6'));
  pruefe(d+': Schulung und echte Kasse nutzen dieselben Dateien',read(d+'/kc-abschluss-fern.js')===read('pos/kc-abschluss-fern.js')&&read(d+'/kc-sync-remote-command.js')===read('pos/kc-sync-remote-command.js'));
}
pruefe('Bilderrechner lädt den Fern-Abschluss nicht (meldet „nicht möglich“)',!read('rechner/index.html').includes('kc-abschluss-fern')&&!read('rechner/service-worker.js').includes('kc-abschluss-fern'));
pruefe('Bilderrechner lädt dieselbe Fernbefehl-Fassung',read('rechner/index.html').includes('kc-sync-remote-command.js?build=1.8.6')&&read('rechner/service-worker.js').includes('kc-sync-remote-command.js?build=1.8.6'));
const fb=read('pos/kc-sync-remote-command.js');
pruefe('Fernbefehl „abschluss_fern“ ruft das Modul, sonst ausdrücklich „nicht möglich“',/daten\.befehl === 'abschluss_fern'/.test(fb)&&/KCAbschlussFern\.anfrage\(fernOpts\)/.test(fb)&&/status: 'nicht_moeglich'/.test(fb));
pruefe('„abschluss_melden“ baut weiterhin nie einen Abschluss (Regel 1)',/Auf Anfrage wird ein FERTIGER Abschluss erneut gesichert - aber NIE einer gebaut\./.test(fb));
const modul=read('pos/kc-abschluss-fern.js');
pruefe('kein Parallel-Core: openClosingDialog + createClosing, kein eigenes KCLOSE1',/openClosingDialog\(\)/.test(modul)&&/createClosing\(\)/.test(modul)&&!/KCLOSE1:|KC_CASH_CLOSING/.test(modul));
for(const d of ['pc-manager','schulung/pc-manager']){
  const h=read(d+'/index.html'),j=read(d+'/kc-abschluesse-manager.js');
  pruefe(d+': Knopf „Tagesabschluss von hier auslösen“, Skript 0.3.0',h.includes('id="mgrAbschlussFern"')&&h.includes('kc-abschluesse-manager.js?build=0.4.4'));
  pruefe(d+': vorher Bestätigung mit Auswirkung (Regel 10), Befehl abschluss_fern',/await frage\(\{\n      titel: 'Tagesabschluss von hier auslösen für:'/.test(j)&&/fernSenden\(kasse, 'abschluss_fern'\)/.test(j)&&/Später/.test(j));
  pruefe(d+': ohne Rückmeldung nie „erledigt“ (Regel 11)',/Status unbekannt – nicht als erledigt werten/.test(j));
}
pruefe('Kasse: createClosing setzt ausgeloest:"fern" nur auf Anfrage des Fern-Moduls',['pos','schulung/pos'].every(d=>read(d+'/app.js').includes('if(window.KCAbschlussFern?.ausloeser?.()==="fern")payload.ausgeloest="fern"')&&read(d+'/index.html').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')&&read(d+'/service-worker.js').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')));
pruefe('Live-Monitor 0.8.0 zeigt „von zu Hause“',['pc-manager','schulung/pc-manager'].every(d=>read(d+'/kc-live-monitor.js').includes("l[0].ausgeloest === 'fern' ? ' · von zu Hause'")&&read(d+'/index.html').includes('kc-live-monitor.js?build=0.9.1')));
pruefe('PC-Manager: Spalte „Wie“ und Rückmeldungen am Gerät',/<th>Wie<\/th>/.test(read('pc-manager/kc-abschluesse-manager.js'))&&/am_geraet_gemacht/.test(read('pc-manager/kc-abschluesse-manager.js')));
pruefe('PC-Manager: beide Fassungen gleich',read('pc-manager/kc-abschluesse-manager.js')===read('schulung/pc-manager/kc-abschluesse-manager.js'));

let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('  Browserteil uebersprungen: Playwright nicht installiert');process.exit(fehler?1:0)}
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
const zu=async pg=>{await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await pg.waitForTimeout(400)};
const abschluesse=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('kc_closings')||'[]'));
const verkauf=(pg,id)=>pg.evaluate(id=>{saveTransactions([...readTransactions(),{transactionId:id,time:new Date().toISOString(),registerId:state.master.registerId,type:'sale',payment:'cash',paymentMethod:'cash',total:4,due:4,items:[]}])},id);
const meldungen=pg=>pg.evaluate(()=>window.__fern.slice());
const sichtbar=pg=>pg.evaluate(()=>!!document.getElementById('kcAbschlussFernOverlay'));

(async()=>{
  await new Promise(r=>server.listen(8791,r));
  const browser=await chromium.launch();
  try{
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    /* r181 (KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN): hier wird der Abschluss mit echten Bons geprüft (gleicher Programmtext wie die Kasse) - deshalb ohne den festen Übungsmodus der Schulungskasse */
    await pg.addInitScript(()=>{Object.defineProperty(window,'KC_SCHULUNG_FEST',{value:false,writable:false})});
    // KC-KASSE-ABSCHLUSS-PRUEFUNG: hier wird der Fern-Ablauf selbst geprüft (mehrere Abschlüsse kurz hintereinander). Die
    // Plausibilitätsprüfung samt Warnung an den PC-Manager prüft tests/abschluss-pruefung.test.cjs.
    await pg.addInitScript(()=>{let v;Object.defineProperty(window,'KCAbschlussPruefung',{configurable:true,get:()=>v,set:x=>{v=x&&Object.assign({},x,{pruefe:()=>[]})}})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    let befehl=null;
    await pg.route('**/kc-sync-pending-command*',r=>{const b=befehl;befehl=null;r.fulfill({contentType:'application/json',body:JSON.stringify({befehl:b})})});
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8791\//.test(u.href)&&!/kc-sync-pending-command/.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8791/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await zu(pg);
    await pg.evaluate(()=>{try{state.cart.length=0}catch(e){}
      window.__fern=[];const lev=window.KCSyncLiveEvent||(window.KCSyncLiveEvent={});const alt=lev.send;
      lev.send=(typ,p)=>{if(typ==='abschluss_status')window.__fern.push(p);try{return alt&&alt.call(lev,typ,p)}catch(e){}};});
    // Ausgangslage: alles abgeschlossen
    await pg.evaluate(()=>{openClosingDialog();createClosing()});await zu(pg);
    const vorher=(await abschluesse(pg)).length;

    // 1. Nichts offen → kein leerer Abschluss, Meldung „nichts_offen“
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(300);
    let m=await meldungen(pg);
    pruefe(seite+': nichts offen → „nichts_offen“, kein Fenster, kein leerer Abschluss',m.at(-1)?.status==='nichts_offen'&&!(await sichtbar(pg))&&(await abschluesse(pg)).length===vorher,JSON.stringify(m.at(-1)));

    // 2. Verkauf → Fenster mit Soll; „Später“ → abgelehnt, kein Abschluss
    await verkauf(pg,'fern-1');
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(300);
    const text=await pg.evaluate(()=>document.getElementById('kcAbschlussFernOverlay')?.innerText||'');
    m=await meldungen(pg);
    pruefe(seite+': Kasse fragt sichtbar nach (Kassenwart, Soll, Bons, Uhr)',/Kassenwart möchte von zu Hause den Tagesabschluss machen/.test(text)&&/Soll in der Kasse/.test(text)&&/Bons: 1/.test(text)&&/schließt die Kasse in 3:00 von selbst ab/.test(text),text.slice(0,160));
    pruefe(seite+': Rückmeldung „wartet“ nach Hause',m.at(-1)?.status==='wartet'&&m.at(-1)?.quelle==='fern'&&m.at(-1)?.transactionCount===1);
    await pg.click('#kcAbschlussFernSpaeter');await pg.waitForTimeout(200);
    m=await meldungen(pg);
    pruefe(seite+': „Später“ → abgelehnt, Fenster weg, kein Abschluss',m.at(-1)?.status==='abgelehnt'&&!(await sichtbar(pg))&&(await abschluesse(pg)).length===vorher);

    // 3. „Jetzt abschließen“ → derselbe Abschluss, Zählung beim Kassenwart, Notiz, Meldung „gemacht“
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(300);
    await pg.click('#kcAbschlussFernJetzt');await pg.waitForTimeout(600);
    let l=await abschluesse(pg),a=l.at(-1);m=await meldungen(pg);
    pruefe(seite+': „Jetzt abschließen“ → ein neuer Abschluss mit dem Verkauf',l.length===vorher+1&&a?.transactionCount===1&&a?.format==='KC_CASH_CLOSING',JSON.stringify({n:l.length,tc:a?.transactionCount}));
    pruefe(seite+': Zählung „Beim Kassenwart“, Notiz „Fern-Abschluss“',/Fern-Abschluss/.test(a?.note||'')&&(!a?.cashCount||/defer/.test(JSON.stringify(a.cashCount))),JSON.stringify(a?.cashCount||null).slice(0,120));
    pruefe(seite+': von zu Hause gemacht → ausgeloest:"fern"',a?.ausgeloest==='fern');
    pruefe(seite+': Meldung „gemacht“ mit derselben closingId',m.at(-1)?.status==='gemacht'&&m.at(-1)?.closingId===a?.closingId);
    pruefe(seite+': Dialog wieder zu, Notizfeld leer',await pg.evaluate(()=>!document.querySelector('dialog[open]')&&!document.getElementById('closingNote').value));

    // 4. Ohne Antwort: Uhr läuft ab → schließt selbst; mit offenem Bon steht die Uhr
    await verkauf(pg,'fern-2');
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=2;state.cart.push({key:'x',id:'x',name:'Test',price:1,qty:1})});
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(3500);
    const steht=await pg.evaluate(()=>document.getElementById('kcAbschlussFernUhr')?.textContent||'');
    pruefe(seite+': offener Bon → Uhr steht, kein Abschluss',/Bon ist offen/.test(steht)&&(await abschluesse(pg)).length===vorher+1,steht);
    await pg.evaluate(()=>{state.cart.length=0});await pg.waitForTimeout(3500);
    l=await abschluesse(pg);m=await meldungen(pg);
    pruefe(seite+': ohne Antwort und ohne offenen Bon → Kasse schließt selbst ab',l.length===vorher+2&&l.at(-1)?.transactionCount===1&&m.at(-1)?.status==='gemacht'&&!(await sichtbar(pg)));
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=undefined});

    // 4b. Abschluss am Gerät bleibt unverändert: ohne Feld ausgeloest
    await verkauf(pg,'geraet-1');
    await pg.evaluate(()=>{openClosingDialog();createClosing()});await zu(pg);
    l=await abschluesse(pg);
    pruefe(seite+': Abschluss am Gerät wie bisher, ohne Feld ausgeloest',l.length===vorher+3&&!('ausgeloest' in l.at(-1))&&l.at(-1).transactionCount===1);

    // 4c. „Selbst am Gerät abschließen“ → normaler Dialog, Fenster aus, Uhr steht; Abschluss → „am_geraet_gemacht“
    await verkauf(pg,'geraet-2');
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=3});
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(300);
    await pg.click('#kcAbschlussFernSelbst');await pg.waitForTimeout(4500);
    let z=await pg.evaluate(()=>({dlg:document.getElementById('closingDialog').open,ov:getComputedStyle(document.getElementById('kcAbschlussFernOverlay')).display}));
    m=await meldungen(pg);
    pruefe(seite+': „Selbst am Gerät“ öffnet den normalen Tagesabschluss, Fenster ausgeblendet, Uhr steht',z.dlg&&z.ov==='none'&&(await abschluesse(pg)).length===vorher+3,JSON.stringify(z));
    pruefe(seite+': Rückmeldung „am_geraet“ nach Hause',m.at(-1)?.status==='am_geraet');
    await pg.evaluate(()=>{KCClosingCountUI?.setMode?.('defer');createClosing()});await pg.waitForTimeout(1500);
    l=await abschluesse(pg);m=await meldungen(pg);
    pruefe(seite+': Abschluss am Gerät → „am_geraet_gemacht“, Fenster weg, ohne Feld ausgeloest',m.at(-1)?.status==='am_geraet_gemacht'&&m.at(-1)?.closingId===l.at(-1)?.closingId&&!(await sichtbar(pg))&&!('ausgeloest' in l.at(-1))&&l.length===vorher+4,JSON.stringify(m.at(-1)));
    await zu(pg);

    // 4d. Dialog am Gerät geöffnet und abgebrochen → Fenster kommt zurück, Uhr läuft weiter
    await verkauf(pg,'geraet-3');
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=60});
    await pg.evaluate(()=>KCAbschlussFern.anfrage());await pg.waitForTimeout(300);
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(1500);
    const weg=await pg.evaluate(()=>getComputedStyle(document.getElementById('kcAbschlussFernOverlay')).display);
    await zu(pg);await pg.waitForTimeout(1500);
    z=await pg.evaluate(()=>({ov:getComputedStyle(document.getElementById('kcAbschlussFernOverlay')).display,uhr:document.getElementById('kcAbschlussFernUhr').textContent}));
    m=await meldungen(pg);
    pruefe(seite+': am Gerät abgebrochen → Fenster wieder da, Uhr läuft, Meldung „wartet“',weg==='none'&&z.ov==='flex'&&/von selbst ab/.test(z.uhr)&&m.at(-1)?.status==='wartet'&&m.at(-1)?.grund==='am_geraet_abgebrochen'&&(await abschluesse(pg)).length===vorher+4,JSON.stringify({weg,...z}));
    await pg.click('#kcAbschlussFernSpaeter');
    await pg.evaluate(()=>{KCAbschlussFern.warteSek=undefined});

    // 5. Echter Weg: Fernbefehl über den Kassen-Companion
    await verkauf(pg,'fern-3');befehl='abschluss_fern';
    for(let i=0;i<30&&!(await sichtbar(pg));i++)await pg.waitForTimeout(1000);
    pruefe(seite+': Fernbefehl „abschluss_fern“ vom Companion öffnet die Nachfrage',await sichtbar(pg));
    await pg.click('#kcAbschlussFernSpaeter').catch(()=>{});
    pruefe(seite+': keine Seitenfehler',!errs.length,errs.join(' | ').slice(0,200));
    await pg.close();
  }
  // 6. PC-Manager: Knopf → Bestätigung → Auftrag abschluss_fern → Rückmeldung „gemacht“ wird angezeigt
  {
    const pg=await browser.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8791\//.test(u.href),r=>r.abort());
    await pg.goto('http://127.0.0.1:8791/pc-manager/vendor/qrcode-generator.js');
    await pg.setContent('<select id="mgrAbschlussKasse"><option value="KASSE-02">KASSE-02</option></select><button id="mgrAbschlussFern"></button><p id="mgrAbschlussStand"></p><div id="mgrAbschluesse"></div>');
    await pg.evaluate(()=>{window.__auftrag=[];window.__fragen=[];
      window.fetch=async(u,o)=>{u=String(u);
        if(u.endsWith('/remote-command/queue')){__auftrag.push(JSON.parse(o.body));return new Response('{"eingereiht":true}',{status:200})}
        if(u.includes('/live-event-log'))return new Response(JSON.stringify({events:[{type:'abschluss_status',receivedAt:new Date().toISOString(),payload:{registerId:'KASSE-02',quelle:'fern',status:'gemacht',expectedCash:520,transactionCount:37,businessDate:'2026-12-08'}}]}),{status:200});
        if(u.includes('/abschluesse/liste'))return new Response('{"abschluesse":[]}',{status:200});
        return new Response('{}',{status:404})};});
    await pg.addScriptTag({content:fs.readFileSync(path.join(W,'pc-manager/kc-abschluesse-manager.js'),'utf8')});
    await pg.click('#mgrAbschlussFern');await pg.waitForTimeout(300);
    // KC-KASSE-ABSCHLUSS-PRUEFUNG: Rückfrage jetzt als eigenes Fenster mit großem Kassennamen statt confirm()
    await pg.evaluate(()=>__fragen.push(document.getElementById('mgrAbschlussFrage')?.innerText||''));
    await pg.click('#mgrAbschlussFrage [data-wahl="ok"]');await pg.waitForTimeout(500);
    const f=await pg.evaluate(()=>({auftrag:__auftrag,fragen:__fragen,stand:document.getElementById('mgrAbschlussStand').textContent}));
    pruefe('PC-Manager: fragt vorher mit Auswirkung nach',f.fragen.length===1&&/Später/.test(f.fragen[0])&&/3 Minuten/.test(f.fragen[0])&&/Kassenwart/.test(f.fragen[0]));
    pruefe('PC-Manager: reiht genau einen Auftrag abschluss_fern für KASSE-02 ein',f.auftrag.length===1&&f.auftrag[0].command==='abschluss_fern'&&f.auftrag[0].registerId==='KASSE-02');
    pruefe('PC-Manager: zeigt „unterwegs“, nicht „erledigt“',/unterwegs/.test(f.stand)&&!/gemacht/.test(f.stand),f.stand);
    await pg.waitForTimeout(16000);
    const st=await pg.evaluate(()=>document.getElementById('mgrAbschlussStand').textContent);
    pruefe('PC-Manager: Rückmeldung „gemacht“ mit Soll und Bons',/KASSE-02: ✅ Tagesabschluss gemacht – Soll 520,00/.test(st)&&/37 Bons/.test(st),st);
    pruefe('PC-Manager: keine Seitenfehler',!errs.length,errs.join(' | '));
    await pg.close();
  }
  }finally{await browser.close();server.close()}
  console.log(fehler?`\n${fehler} Fehler`:'\nalle Pruefungen bestanden');process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
