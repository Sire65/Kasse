// KC-KASSE-SICHERUNG-OHNE-HTTPS (15.12.2026, nach dem Weihnachtsmarkt am Tablet gefunden: „Vollständiges Backup (.kcbak)“ fragte
// nach dem Passwort und tat dann NICHTS). Ursache: Das Tablet ruft die Kasse über http://<WLAN-Adresse>:8090 auf. Dort gibt der
// Browser crypto.subtle nicht frei, die Verschlüsselung warf einen Fehler, den niemand anzeigte.
// Geprüft wird im echten Browser auf beiden Wegen: über eine Adresse wie am Tablet (kein sicherer Kontext) und über 127.0.0.1.
// Aufruf: node tests/sicherung-ohne-https.test.cjs
try{require.resolve('playwright')}catch(e){console.log('  ueberspringen: Playwright nicht installiert');process.exit(0)}
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
const PORT=8797,TABLET=`http://kasse-tablet.test:${PORT}`,PC=`http://127.0.0.1:${PORT}`;
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{let f=path.join(W,decodeURIComponent(q.url.split('?')[0]));try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch(e){}
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});r.end(d)})});
let fehler=0;const pruefe=(n,b,z='')=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}${z?'  ['+z+']':''}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');
const PASSWORT='Test-Passwort-2026';

// --- statisch ---
for(const d of ['pos','schulung/pos']){
  const app=read(d+'/app.js');
  pruefe(d+': Verschlüsselung wird vorher geprüft, nicht erst beim Absturz',app.includes('function verschluesselungVerfuegbar()')&&(app.match(/if\(!verschluesselungVerfuegbar\(\)\)return meldeKeineVerschluesselung\(\);/g)||[]).length===4);
  pruefe(d+': Sicherung meldet Erfolg und Fehler sichtbar',app.includes('showMessage("Sicherung gespeichert"')&&app.includes('showMessage("Sicherung fehlgeschlagen"'));
  pruefe(d+': Wiederherstellen nimmt die eigene Sicherung an (auch mit Passwort)',app.includes('b.format!=="KCB_BACKUP_1"')&&app.includes('b=await decryptObject(b,pw)'));
}

const zu=async pg=>{await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));await pg.waitForTimeout(400)};
const meldung=pg=>pg.evaluate(()=>{const d=document.querySelector('#messageDialog');return d&&d.open?d.textContent.replace(/\s+/g,' ').trim():''});
const verkauf=(pg,id)=>pg.evaluate(id=>{saveTransactions([...readTransactions(),{transactionId:id,time:new Date().toISOString(),registerId:state.master.registerId,type:'sale',payment:'cash',paymentMethod:'cash',total:4,due:4,items:[{id:'test',name:'Test',qty:1,price:4,total:4}]}],false)},id);

async function oeffne(browser,basis,seite){
  const ctx=await browser.newContext({viewport:{width:1280,height:800},acceptDownloads:true});
  const pg=await ctx.newPage();
  pg._errs=[];pg.on('pageerror',e=>pg._errs.push(e.message));
  await pg.route(u=>!u.href.startsWith(basis+'/'),r=>r.abort());
  await pg.goto(`${basis}/${seite}/index.html`);await pg.waitForTimeout(3500);
  const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
  for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
  if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
  await zu(pg);
  return pg;
}
const ladeDatei=async dl=>{const p=await dl.path();return {name:dl.suggestedFilename(),text:fs.readFileSync(p,'utf8').replace(/^﻿/,''),pfad:p}};

(async()=>{
  await new Promise(r=>server.listen(PORT,r));
  // Der Name wird auf diesen Rechner gelenkt. Für den Browser ist das eine fremde http-Adresse – wie die WLAN-Adresse am Tablet.
  const browser=await chromium.launch({args:[`--host-resolver-rules=MAP kasse-tablet.test 127.0.0.1`]});
  for(const seite of ['pos','schulung/pos']){
    // ===== 1. Wie am Tablet: http über eine Adresse, die nicht localhost ist =====
    let pg=await oeffne(browser,TABLET,seite);
    pruefe(seite+' Tablet: Ausgangslage wie am Stand (kein sicherer Kontext, keine Browser-Verschlüsselung)',await pg.evaluate(()=>window.isSecureContext===false&&!crypto.subtle));
    await verkauf(pg,'test-sicherung-1');
    let dialoge=0;pg.on('dialog',d=>{dialoge++;d.dismiss()});
    await pg.evaluate(()=>el('exportFullBackup').click());await pg.waitForTimeout(300);
    pruefe(seite+' Tablet: keine Passwort-Frage, sondern Rückfrage „ohne Passwort speichern?“',dialoge===0&&await pg.evaluate(()=>el('confirmDialog').open&&/ohne Passwort/.test(el('confirmTitle').textContent)));
    let [dl]=await Promise.all([pg.waitForEvent('download',{timeout:15000}).catch(()=>null),pg.click('#confirmAction')]);
    pruefe(seite+' Tablet: nach der Bestätigung entsteht wirklich eine Datei',!!dl);
    let tabletDatei=null;
    if(dl){
      tabletDatei=await ladeDatei(dl);let b=null;try{b=JSON.parse(tabletDatei.text)}catch(e){}
      pruefe(seite+' Tablet: Dateiname sagt, dass kein Passwort darauf liegt',/_ohne_Passwort\.kcbak$/.test(tabletDatei.name),tabletDatei.name);
      pruefe(seite+' Tablet: Sicherung enthält den Verkauf, Abschlüsse-Liste und Prüfsumme',b?.format==='KCB_BACKUP_1'&&b.transactions?.some(t=>t.transactionId==='test-sicherung-1')&&Array.isArray(b.closings)&&/^[0-9a-f]{64}$/.test(b.checksum||''));
    }
    await pg.waitForTimeout(400);
    pruefe(seite+' Tablet: Erfolg wird angezeigt',/Sicherung gespeichert/.test(await meldung(pg)),(await meldung(pg)).slice(0,80));
    await zu(pg);
    // Die übrigen passwortgeschützten Exporte: klare Meldung statt Schweigen, keine Passwort-Frage, kein Skriptfehler.
    for(const knopf of ['exportKCExchangeSales','exportAdminChanges','exportEncryptedSales','exportConfigPackage']){
      const vorher=pg._errs.length;
      await pg.evaluate(k=>{try{state.role='superadmin'}catch(e){}el(k).click()},knopf);await pg.waitForTimeout(300);
      const m=await meldung(pg);
      pruefe(`${seite} Tablet: ${knopf} sagt etwas (kein stiller Abbruch)`,m.length>0&&pg._errs.length===vorher&&dialoge===0,m.slice(0,60));
      await zu(pg);
    }
    // Wiederherstellen der eigenen Datei am selben Gerät
    if(tabletDatei){
      await pg.setInputFiles('#backupImportFile',tabletDatei.pfad);await pg.waitForTimeout(800);
      pruefe(seite+' Tablet: eigene Sicherung wird beim Wiederherstellen angenommen',await pg.evaluate(()=>el('applyBackupImport').disabled===false),await meldung(pg));
      await zu(pg);
    }
    pruefe(seite+' Tablet: keine Skriptfehler',pg._errs.length===0,pg._errs.join(' | ').slice(0,200));
    await pg.context().close();

    // ===== 2. Wie am PC: 127.0.0.1, Verschlüsselung vorhanden – der bisherige Weg bleibt =====
    pg=await oeffne(browser,PC,seite);
    await verkauf(pg,'test-sicherung-2');
    const fragen=[];pg.on('dialog',d=>{fragen.push(d.message());d.accept(PASSWORT)});
    [dl]=await Promise.all([pg.waitForEvent('download',{timeout:20000}).catch(()=>null),pg.evaluate(()=>el('exportFullBackup').click())]);
    pruefe(seite+' PC: Passwort-Frage wie bisher, Datei entsteht',fragen.length===1&&/Passwort/.test(fragen[0])&&!!dl,JSON.stringify(fragen)+' dl='+!!dl+' '+(await meldung(pg)).slice(0,120)+' '+pg._errs.join('|'));
    if(dl){
      const d=await ladeDatei(dl);let w=null;try{w=JSON.parse(d.text)}catch(e){}
      pruefe(seite+' PC: Datei ist verschlüsselt und trägt keinen „ohne Passwort“-Namen',w?.format==='KC_ENCRYPTED_V1'&&!d.text.includes('test-sicherung-2')&&!/ohne_Passwort/.test(d.name),d.name);
      await zu(pg);
      await pg.setInputFiles('#backupImportFile',d.pfad);await pg.waitForTimeout(2500);
      pruefe(seite+' PC: verschlüsselte Sicherung lässt sich mit dem Passwort wieder öffnen',fragen.length===2&&await pg.evaluate(()=>el('applyBackupImport').disabled===false),await meldung(pg));
    }
    pruefe(seite+' PC: keine Skriptfehler',pg._errs.length===0,pg._errs.join(' | ').slice(0,200));
    await pg.context().close();
  }
  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nAlle Prüfungen bestanden.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
