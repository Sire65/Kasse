// KC-KASSE-ABSCHLUSS-QR (29.11.2026, Wunsch Hansi: „ein QR-Code, der genau nur den Tagesabschluss aufmacht … zählen, wiegen, nur Scheine
// oder Abschluss beim Kassenwart“ – „eine Karte für alle, bedienerfreundlich, logisch ausgegraut, ordentlich untereinander“).
// Die Abschluss-Karte CMD-TAGESABSCHLUSS öffnet direkt den Tagesabschluss in der schlichten Ansicht – ohne PIN. Echte Kasse und
// Schulungskasse im Browser; der Handscanner wird wie im Betrieb als Tastatur nachgestellt. Kein Netz nach außen.
// Aufruf: node tests/abschluss-qr.test.cjs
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
for(const d of ['pc-manager','schulung/pc-manager']){
  pruefe(d+': Abschluss-Karte zum Drucken',read(d+'/index.html').includes('id="abschlussCommandQr"')&&read(d+'/app.js').includes('const ABSCHLUSS_COMMAND="CMD-TAGESABSCHLUSS";'));
  pruefe(d+': Bezahl-QR-Druck druckt die Abschluss-Karte nicht mit',read(d+'/styles.css').includes(':not(#kassenfunktionenQrCard):not(#abschlussQrCard)')&&read(d+'/styles.css').includes('body.print-abschluss-qr #abschlussQrCard'));
  pruefe(d+': Kassenfunktionen-Karte (mit PIN) bleibt',read(d+'/index.html').includes('id="kassenfunktionenCommandQr"'));
}
for(const d of ['pos','schulung/pos']){
  pruefe(d+': neue Datei in Seite und Zwischenspeicher (atomar)',read(d+'/index.html').includes("'kc-abschluss-schnell.js?build=1.0.2'")&&read(d+'/service-worker.js').includes('"./kc-abschluss-schnell.js?build=1.0.2"')
    &&read(d+'/index.html').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht')&&read(d+'/service-worker.js').includes('app.js?build=0.31.3.6-r187-schulung-sendet-nicht'));
  pruefe(d+': Schulung und echte Kasse nutzen dieselbe Datei',read(d+'/kc-abschluss-schnell.js')===read('pos/kc-abschluss-schnell.js'));
  pruefe(d+': Kassenfunktionen-QR mit PIN unverändert',/CMD\[\^A-Z0-9\]\?KASSENFUNKTIONEN\$/.test(read(d+'/app.js'))&&read(d+'/app.js').includes('window.KCAbschlussSchnell?.oeffnen?.()'));
}
// Weg zu Ende gedacht (Hansi 29.11. „Ist der ganze Weg plausibel gebaut?“): der PC-Manager holt die Abschlüsse von selbst und gleicht nach
// einer neuen Zählung des Kassenwarts sofort zentral ab – nicht erst, wenn jemand die Seite „Kassenabschluss“ öffnet.
for(const d of ['pc-manager','schulung/pc-manager']){
  const am=read(d+'/kc-abschluesse-manager.js'),ci=read(d+'/kc-money-butler-cloud-intake.js');
  pruefe(d+': Abschlüsse der Kassen werden von selbst geholt (Start + alle 5 Min.)',am.includes('setTimeout(() => laden(true), 10000)')&&am.includes('if (!global.document?.hidden) laden(true); }, 5 * 60000)'));
  pruefe(d+': im Hintergrund nur bei Änderung zentral abgleichen',am.includes('fingerabdruck !== letzterStand'));
  pruefe(d+': nach neuer Zählung des Kassenwarts sofort zentral abgleichen',/if\(neu\)setTimeout\(\(\)=>global\.KCTagesabschlussZentrale\?\.sync\?\.\(\),0\)/.test(ci));
}
const modul=read('pos/kc-abschluss-schnell.js');
pruefe('kein Parallel-Core: derselbe Dialog, dieselbe Zählung, derselbe Abschluss',modul.includes('global.openClosingDialog()')&&modul.includes('KCClosingCountUI')&&!/function createClosing|KCLOSE1:/.test(modul));

async function scanne(pg,code){await pg.evaluate(()=>document.activeElement&&document.activeElement.blur&&document.activeElement.blur());await pg.keyboard.type(code,{delay:5});await pg.keyboard.press('Enter');await pg.waitForTimeout(600);}
const sichtbar=(pg,sel)=>pg.evaluate(s=>{const n=document.querySelector(s);return !!(n&&!n.hidden&&n.getClientRects().length&&getComputedStyle(n).display!=='none')},sel);
const text=(pg,sel)=>pg.evaluate(s=>document.querySelector(s)?.textContent||'',sel);
const aus=(pg)=>pg.evaluate(()=>document.querySelector('#createClosingCode').disabled);

(async()=>{
  await new Promise(r=>server.listen(8795,r));
  const browser=await chromium.launch();
  for(const seite of ['pos','schulung/pos']){
    const pg=await browser.newPage({viewport:{width:1280,height:800}});
    // KC-KASSE-ABSCHLUSS-PRUEFUNG: Dieser Test prüft etwas anderes und schließt absichtlich mehrmals kurz hintereinander ab.
    // Die Plausibilitätsprüfung (eigener Test tests/abschluss-pruefung.test.cjs) meldet hier deshalb nichts.
    await pg.addInitScript(()=>{let v;Object.defineProperty(window,'KCAbschlussPruefung',{configurable:true,get:()=>v,set:x=>{v=x&&Object.assign({},x,{pruefe:()=>[]})}})});
    const errs=[];pg.on('pageerror',e=>errs.push(e.message));
    await pg.route(u=>!/^http:\/\/127\.0\.0\.1:8795\//.test(u.href),r=>r.abort());
    await pg.goto(`http://127.0.0.1:8795/${seite}/index.html`);await pg.waitForTimeout(3500);
    const start=pg.getByText('KASSE STARTEN',{exact:true});if(await start.count())await start.first().click();
    for(let i=0;i<20&&!(await pg.locator('#kcPinLockOverlay').count());i++)await pg.waitForTimeout(300);
    if(await pg.locator('#kcPinLockOverlay').count()){for(let i=0;i<2&&await pg.locator('#kcPinLockOverlay').count();i++){if(i)await pg.waitForTimeout(300);for(const z of '1234')await pg.click(`[data-pin-taste="${z}"]`);await pg.click('#kcPinSubmit');}/* r127: neue PIN zweimal */await pg.waitForTimeout(1500);}
    await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());try{state.cart.length=0}catch(e){}});

    // 1. Karte scannen → direkt der Abschluss, schlichte Ansicht, keine PIN
    await scanne(pg,'CMD-TAGESABSCHLUSS');
    pruefe(seite+': Scan öffnet den Tagesabschluss',await pg.evaluate(()=>!!document.querySelector('#closingDialog[open].kc-schnell')));
    pruefe(seite+': ohne PIN-Abfrage',!(await sichtbar(pg,'#kcPinEbene')));
    pruefe(seite+': Kopf mit Kasse und Soll-Betrag',/€/.test(await text(pg,'#kcSchnellSoll'))&&/Abschluss durch/.test(await text(pg,'#kcSchnellWer')));
    // Einfach (Hansi 29.11. „Ja, einfach, aber den großen Abschluss auch drin lassen, alles mit Einklappbereichen“)
    pruefe(seite+': einfach: Zählbereich ist zugeklappt, „Beim Kassenwart“ gilt',!(await sichtbar(pg,'#closingDialog .closing-count-section'))&&await pg.evaluate(()=>window.KCClosingCountUI.mode==='defer'));
    pruefe(seite+': einfach: nur Notiz und „✅ Abschließen“, bereit',await sichtbar(pg,'#closingNote')&&!(await aus(pg))&&/Abschließen/.test(await text(pg,'#createClosingCode')));
    pruefe(seite+': Einklappbereiche „Selbst zählen“ und „Einzelheiten“ da',/Selbst zählen/.test(await text(pg,'#kcSchnellZaehlen'))&&/Einzelheiten/.test(await text(pg,'#kcSchnellEinzel')));
    const reihe=await pg.evaluate(()=>['#kcSchnellKopf','#kcSchnellZaehlen','#kcSchnellEinzel','#closingNote','#createClosingCode'].map(s=>document.querySelector(s).getBoundingClientRect().top));
    pruefe(seite+': ordentlich untereinander: Kopf · Selbst zählen · Einzelheiten · Notiz · Abschließen',reihe.every((y,i)=>!i||y>reihe[i-1]),reihe.map(Math.round).join(' < '));
    await pg.click('#kcSchnellZaehlen');await pg.waitForTimeout(250);
    pruefe(seite+': „Selbst zählen ▾“ klappt die vier Knöpfe auf',await sichtbar(pg,'#closingDialog .closing-count-section')&&/▾/.test(await text(pg,'#kcSchnellZaehlen')));
    const knoepfe=await pg.evaluate(()=>[...document.querySelectorAll('#closingDialog [data-closing-count-mode]')].sort((a,b)=>getComputedStyle(a).order-getComputedStyle(b).order).map(b=>b.textContent.replace(/\s+/g,' ').trim()));
    pruefe(seite+': vier Knöpfe untereinander/geordnet: Zählen, Wiegen, Nur Scheine, Beim Kassenwart',knoepfe.length===4&&/Zählen/.test(knoepfe[0])&&/Wiegen/.test(knoepfe[1])&&/Nur Scheine/.test(knoepfe[2])&&/Beim Kassenwart/.test(knoepfe[3]),knoepfe.join(' | '));
    pruefe(seite+': Überschrift „Wie willst du abschließen?“',/Wie willst du abschließen\?/.test(await text(pg,'#closingDialog .closing-count-head h3')));
    pruefe(seite+': „Beim Kassenwart“ ist vorgewählt',await pg.evaluate(()=>window.KCClosingCountUI.mode==='defer'&&document.querySelector('[data-closing-count-mode="defer"]').classList.contains('active')));
    pruefe(seite+': „Beim Kassenwart“ erklärt, dass hier nichts gezählt wird',await sichtbar(pg,'#closingCountInputs .kc-schnell-nichts'));
    pruefe(seite+': „✅ Abschließen“ ist bereit',!(await aus(pg))&&/Abschließen/.test(await text(pg,'#createClosingCode')));
    pruefe(seite+': Kennzahlen und X-Bericht erst hinter „Einzelheiten“',!(await sichtbar(pg,'#closingDialog .closing-kpis')));
    await pg.click('#kcSchnellEinzel');await pg.waitForTimeout(200);
    pruefe(seite+': „Einzelheiten anzeigen“ klappt die Kennzahlen auf',await sichtbar(pg,'#closingDialog .closing-kpis'));
    await pg.click('#kcSchnellEinzel');await pg.waitForTimeout(200);

    // 2. Zählarten: ohne Eingabe ausgegraut, mit Eingabe bereit
    await pg.click('#closingDialog [data-closing-count-mode="count"]');await pg.waitForTimeout(250);
    pruefe(seite+': „Zählen“ ohne Eingabe → Abschließen ausgegraut mit Grund',(await aus(pg))&&/Bestand eintragen/.test(await text(pg,'#kcSchnellSperre')));
    await pg.fill('#closingCountInputs input[type="number"]','2');await pg.dispatchEvent('#closingCountInputs input[type="number"]','input');await pg.waitForTimeout(250);
    pruefe(seite+': nach der Eingabe ist Abschließen bereit',!(await aus(pg)));
    await pg.click('#closingDialog [data-closing-count-mode="notes"]');await pg.waitForTimeout(250);
    pruefe(seite+': „Nur Scheine“ ohne Scheine → ausgegraut',(await aus(pg))&&/Scheine eintragen/.test(await text(pg,'#kcSchnellSperre')));
    await pg.click('#closingDialog [data-closing-count-mode="weigh"]');await pg.waitForTimeout(250);
    pruefe(seite+': „Wiegen“ zeigt Gewichtsfelder',await pg.evaluate(()=>!!document.querySelector('#closingCountInputs [data-closing-weight]')));
    await pg.click('#kcSchnellZaehlen');await pg.waitForTimeout(250);
    pruefe(seite+': Zuklappen setzt zurück auf „Beim Kassenwart“ – Abschließen wieder bereit',!(await sichtbar(pg,'#closingDialog .closing-count-section'))&&await pg.evaluate(()=>window.KCClosingCountUI.mode==='defer')&&!(await aus(pg)));

    // 3. Abschließen → klare Rückmeldung, Regel 11: ohne Mini-PC nie „angekommen“
    await pg.click('#createClosingCode');await pg.waitForTimeout(800);
    pruefe(seite+': „Tagesabschluss gespeichert“ erscheint',/Tagesabschluss gespeichert/.test(await text(pg,'#kcSchnellFertig'))&&/Beim Kassenwart/.test(await text(pg,'#kcSchnellFertig')));
    pruefe(seite+': derselbe Abschluss wie immer (KCLOSE1)',await pg.evaluate(()=>document.querySelector('#closingPayload').value.startsWith('KCLOSE1:')));
    pruefe(seite+': nach dem Abschluss nur noch die Rückmeldung (Zählen und Einklappknöpfe weg)',!(await sichtbar(pg,'#closingDialog .closing-count-section'))&&!(await sichtbar(pg,'#kcSchnellZaehlen')));
    await pg.waitForTimeout(9500);
    const weg=await text(pg,'#kcSchnellWeg');
    if(seite.startsWith('schulung'))pruefe(seite+': Übungs-Abschluss: „geht nicht an den PC-Manager“, nie „Übergeben“ (r183)',/Übung/.test(weg)&&/geht nicht an den PC-Manager/.test(weg)&&!/Übergeben/.test(weg),weg);
    else{
    pruefe(seite+': ohne Verbindung steht das so da, nie „Übergeben“ (Regel 11)',/keine Verbindung/.test(weg)&&!/Übergeben/.test(weg),weg);
    pruefe(seite+': Notweg (Code/Zettel) wird dann angeboten',await sichtbar(pg,'#closingQrCanvas'));
    }
    await pg.click('#kcSchnellOk');await pg.waitForTimeout(300);
    pruefe(seite+': „Fertig“ schließt',!(await pg.evaluate(()=>!!document.querySelector('#closingDialog[open]'))));

    // 4. Der bisherige Weg bleibt unverändert
    await pg.evaluate(()=>openClosingDialog());await pg.waitForTimeout(300);
    pruefe(seite+': bisheriger Abschluss ohne schlichte Ansicht, Texte wie vorher',await pg.evaluate(()=>{const d=document.querySelector('#closingDialog');return d.open&&!d.classList.contains('kc-schnell')&&/Später im Money Butler/.test(d.querySelector('[data-closing-count-mode="defer"]').textContent)&&/Abschlusscode erzeugen/.test(d.querySelector('#createClosingCode').textContent)&&/Ist-Bestand erfassen/.test(d.querySelector('.closing-count-head h3').textContent)}));
    pruefe(seite+': dort sind die Kennzahlen wie gewohnt sichtbar',await sichtbar(pg,'#closingDialog .closing-kpis'));
    await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));

    // 5. Heute schon abgeschlossen → Hinweis, Knopf „Trotzdem nochmal“
    await scanne(pg,'CMD-TAGESABSCHLUSS');
    pruefe(seite+': zweiter Abschluss am Tag: Hinweis und „Trotzdem nochmal abschließen“',/heute schon/.test(await text(pg,'#kcSchnellLage'))&&/Trotzdem nochmal/.test(await text(pg,'#createClosingCode')));
    await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));

    // 6. Offener Bon → gesperrt
    await pg.evaluate(()=>{state.cart.push({key:'test',id:'test',name:'Test',qty:1,price:1})});
    await scanne(pg,'CMD-TAGESABSCHLUSS');
    pruefe(seite+': offener Bon sperrt den Abschluss mit klarer Meldung',(await aus(pg))&&/Bon offen/.test(await text(pg,'#kcSchnellLage')));
    await pg.evaluate(()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());state.cart.length=0});

    // 7. Scanner mit falschem Tastaturlayout
    await scanne(pg,'CMDßTAGESABSCHLUSS');
    pruefe(seite+': Scanner mit falschem Tastaturlayout wird erkannt',await pg.evaluate(()=>!!document.querySelector('#closingDialog[open].kc-schnell')));
    await pg.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
    pruefe(seite+': keine Seitenfehler',errs.length===0,errs.slice(0,2).join(' | '));
    await pg.close();
  }
  await browser.close();server.close();
  console.log(fehler?`\n${fehler} FEHLER`:'\nAbschluss-Karte (KC-KASSE-ABSCHLUSS-QR): alles grün.');
  process.exit(fehler?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
