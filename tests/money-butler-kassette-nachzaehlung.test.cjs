// KC-MB-KASSETTE-NACHZAEHLUNG (29.11.2026)
// Am Weihnachtsmarkt kommt das Geld aus BEIDEN Kassenladen abends gemischt in eine Geldkassette. Der Kassenwart zaehlt sie
// am naechsten Tag zu Hause im Money Butler nach ("Geldkassette – beide Kassen gemeinsam"). Der PC-Manager ordnet diese
// EINE Zaehlung den Abschluessen beider Kassen desselben Geschaeftstags zu und vergleicht mit der SUMME der Soll-Betraege.
// Regel 11: keine falsche Einzeldifferenz je Kasse, fehlender Abschluss wird nie als OK angezeigt.
// Aufruf: node tests/money-butler-kassette-nachzaehlung.test.cjs
const fs=require('fs'),path=require('path'),vm=require('vm');
const read=(p)=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const ok=(v,msg)=>{if(!v)throw new Error(msg);n++;};

// --- 1. Money Butler (live + Schulung): Ziel waehlbar, Payload eindeutig, vorhandene Schutzmechanismen bleiben -----------
for(const dir of ['money-butler','schulung/money-butler']){
  const app=read(dir+'/app.js'),bridge=read(dir+'/kc-communicator-bridge.js'),html=read(dir+'/index.html');
  ok(app.includes('option.textContent=currentType==="count"?"Geldkassette – beide Kassen gemeinsam":"Geldkassette – auf beide Laden aufteilen";'),dir+': Ziel „beide Kassen gemeinsam“ fehlt');
  ok(!app.includes('bei der Abendzählung nicht möglich'),dir+': alte Sperre des Kassetten-Ziels ist noch aktiv');
  ok(app.includes('payload.registerId=KASSETTE_ZIEL;')&&app.includes('payload.scope="combined";')&&app.includes('payload.registers=KASSETTE_KASSEN.slice();'),dir+': Kennzeichnung registerId/scope/registers fehlt');
  ok(app.includes('}else if(istKassette()){'),dir+': gemeinsame Zählung darf nicht aufgeteilt werden (anPayload)');
  ok(app.includes('countKind:currentType==="count"?(istNachzaehlung?"late":"same-day")'),dir+': countKind fehlt');
  ok(app.includes('countedAt:currentType==="count"?countedAt:undefined'),dir+': countedAt fehlt');
  ok(app.includes('Eine Zählung kann keinem zukünftigen Tagesabschluss zugeordnet werden.'),dir+': Zukunftssperre fehlt');
  ok(bridge.includes('if(sendPromise)return sendPromise;'),dir+': Doppeltipp-Schutz beim Senden fehlt');
  ok(bridge.includes('correlationId:payload.countId'),dir+': correlation_id/Duplikatschutz fehlt');
  ok(bridge.includes('registerId:payload.registerId'),dir+': registerId (KASSETTE) wird nicht an die Finance-Bridge gegeben');
  ok(html.includes('id="kassetteZaehlHinweis"'),dir+': Hinweis zur gemeinsamen Zählung fehlt');
  ok(/app\.js\?build=(kassette-nachzaehlung-20261129|zaehlfelder-leer-20261130|ergebnisfenster-20261201|standardfuellung-20261203|uebergabe-nummer-20261227)/.test(html),dir+': neue Buildkennung wird nicht geladen'); // ab 30.11.: MB-ZAEHLFELDER-LEER, ab 01.12.: KC-MB-ERGEBNISFENSTER
}
ok(/<span>V0\.(29|30|31|32|33)\.0<\/span>/.test(read('money-butler/index.html')),'Money Butler Version nicht erhöht (ab V0.29.0)'); // ab 30.11.: KC-MB-TAGESSTATISTIK V0.30.0, ab 12.12.: KC-KASSE-ABSCHLUSS-IRRTUM V0.33.0

// --- 2. PC-Manager closingRows (live + Schulung): echte Funktion im Sandkasten -----------------------------------------
function rowsAus(p){
  const m=read(p),start=m.indexOf('function closingRows(){'),ende=m.indexOf('window.KCClosingCore=',start);
  ok(start>0&&ende>start,p+': closingRows nicht gefunden');
  const ctx={closings:[],cashCounts:[],closingBusinessDate:(x)=>String(x.businessDate||x.effectiveDate||x.createdAt||x.time||'').slice(0,10)};
  vm.createContext(ctx);vm.runInContext(m.slice(start,ende)+';this.closingRows=closingRows;this.ist=istKassettenZaehlung;',ctx);
  return ctx;
}
const K1={closingId:'C1',registerId:'KASSE-01',businessDate:'2026-12-04',expectedCash:300};
const K2={closingId:'C2',registerId:'KASSE-02',businessDate:'2026-12-04',expectedCash:200.5};
const gemeinsam=(total,time,extra={})=>({countId:'G'+time,registerId:'KASSETTE',scope:'combined',registers:['KASSE-01','KASSE-02'],effectiveDate:'2026-12-04',countKind:'late',total,time,...extra});
for(const p of ['pc-manager/app.js','schulung/pc-manager/app.js']){
  // a) Differenz einmal fuer beide Kassen, keine Einzeldifferenz
  let ctx=rowsAus(p);ctx.closings.push(K1,K2);ctx.cashCounts.push(gemeinsam(495,'2026-12-05T10:00:00Z'));
  let r=ctx.closingRows();
  ok(r.length===2&&r.every(x=>x.kassette&&x.diff===null&&x.actual===null),p+': Einzeldifferenz je Kasse entstanden: '+JSON.stringify(r.map(x=>[x.actual,x.diff])));
  ok(r[0].kassette.expected===500.5&&r[0].kassette.actual===495&&r[0].kassette.diff===-5.5,p+': Summe der Soll-Beträge falsch: '+JSON.stringify(r[0].kassette&&{e:r[0].kassette.expected,d:r[0].kassette.diff}));
  ok(r[0].kassette.erste===true&&r[1].kassette.erste===false,p+': Kassetten-Zeile muss genau einmal erscheinen');
  ok(r[0].kassette.letzte===false&&r[1].kassette.letzte===true,p+': Kassetten-Zeile muss unter der letzten beteiligten Kasse stehen');
  // b) Stimmt
  ctx=rowsAus(p);ctx.closings.push(K1,K2);ctx.cashCounts.push(gemeinsam(500.5,'2026-12-05T10:00:00Z'));
  ok(ctx.closingRows()[0].kassette.diff===0,p+': exakte Kassetten-Zählung muss 0 ergeben');
  // c) Abschluss einer Kasse fehlt -> kein Vergleich, nicht OK
  ctx=rowsAus(p);ctx.closings.push(K1);ctx.cashCounts.push(gemeinsam(495,'2026-12-05T10:00:00Z'));
  r=ctx.closingRows();
  ok(r[0].kassette.diff===null&&r[0].kassette.expected===null&&r[0].kassette.fehlt.join()==='KASSE-02'&&r[0].diff===null,p+': fehlender Abschluss darf keinen Vergleich ergeben');
  // d) doppelter Abschluss einer Kasse -> mehrdeutig, kein Vergleich
  ctx=rowsAus(p);ctx.closings.push(K1,K2,{...K2,closingId:'C2b'});ctx.cashCounts.push(gemeinsam(495,'2026-12-05T10:00:00Z'));
  ok(ctx.closingRows()[0].kassette.mehrdeutig.join()==='KASSE-02'&&ctx.closingRows()[0].kassette.diff===null,p+': mehrdeutiger Abschluss muss ohne Vergleich bleiben');
  // e) neuere Kassetten-Zaehlung ersetzt aeltere Einzelzaehlungen
  ctx=rowsAus(p);ctx.closings.push(K1,K2);
  ctx.cashCounts.push({countId:'E1',registerId:'KASSE-01',effectiveDate:'2026-12-04',total:280,time:'2026-12-04T22:00:00Z'},gemeinsam(500.5,'2026-12-05T10:00:00Z'));
  r=ctx.closingRows();ok(r[0].kassette&&r[0].kassette.diff===0,p+': neuere Kassetten-Zählung muss ältere Einzelzählung ersetzen');
  // f) neuere Einzelzaehlung ersetzt Kassetten-Zaehlung fuer diese Kasse; die andere Kasse bekommt KEINE falsche Differenz
  ctx=rowsAus(p);ctx.closings.push(K1,K2);
  ctx.cashCounts.push(gemeinsam(495,'2026-12-05T10:00:00Z'),{countId:'E2',registerId:'KASSE-02',effectiveDate:'2026-12-04',total:201,time:'2026-12-05T11:00:00Z'});
  r=ctx.closingRows();
  ok(!r[1].kassette&&r[1].diff===0.5,p+': neuere Einzelzählung Kasse 2 muss gelten');
  ok(r[0].kassette&&r[0].kassette.ersetzt.join()==='KASSE-02'&&r[0].kassette.diff===null&&r[0].diff===null,p+': Kasse 1 darf nach Ersetzung keine Differenz zeigen');
  // g) anderer Geschaeftstag wird nicht zugeordnet
  ctx=rowsAus(p);ctx.closings.push(K1,K2);ctx.cashCounts.push({...gemeinsam(495,'2026-12-06T10:00:00Z'),effectiveDate:'2026-12-05'});
  r=ctx.closingRows();ok(r.every(x=>!x.kassette&&!x.count),p+': Kassetten-Zählung darf nicht auf einen anderen Tag springen');
  // h) Nur Scheine bleibt ohne Differenz – einzeln (KC-KASSE-NUR-SCHEINE) und gemeinsam
  ctx=rowsAus(p);ctx.closings.push(K1,K2);
  ctx.cashCounts.push({registerId:'KASSE-01',businessDate:'2026-12-04',total:250,inputMode:'notes',coinsLater:true,time:'2026-12-04T22:00:00Z'});
  r=ctx.closingRows();ok(r[0].nurScheine===true&&r[0].diff===null&&!r[0].kassette,p+': Nur Scheine (einzeln) kaputt');
  ctx.cashCounts.push(gemeinsam(450,'2026-12-05T10:00:00Z',{coinsLater:true}));
  r=ctx.closingRows();ok(r[0].kassette.nurScheine===true&&r[0].kassette.diff===null,p+': Nur Scheine (gemeinsam) darf keine Differenz ergeben');
  // i) Einzelzaehlung je Kasse unveraendert
  ctx=rowsAus(p);ctx.closings.push(K1,K2);
  ctx.cashCounts.push({countId:'E3',registerId:'KASSE-01',effectiveDate:'2026-12-04',total:301,time:'2026-12-04T22:00:00Z'});
  r=ctx.closingRows();ok(r[0].diff===1&&!r[0].kassette&&r[1].count===null,p+': Einzelzählung je Kasse verändert');
  ok(ctx.ist({scope:'combined',registers:['KASSE-01']})===false,p+': Kassetten-Zählung mit nur einer Kasse darf nicht gelten');
  const m=read(p);
  ok(m.includes('return `Kassette gemeinsam · ${art} · ${k.diff===0?"Stimmt":"Differenz"}`;'),p+': Anzeige „Kassette gemeinsam · Nachzählung · Stimmt/Differenz“ fehlt');
  ok(m.includes('Abschluss fehlt: ${k.fehlt.join(", ")} – kein Vergleich'),p+': Anzeige für fehlenden Abschluss fehlt');
  ok(m.includes('if(payload.scope==="combined"&&!istKassettenZaehlung(payload))throw new Error("Kassetten-Zählung ohne beteiligte Kassen.");'),p+': Eingangsprüfung für Kassetten-Zählung fehlt');
}

// --- 3. Zentraler Tagesabschluss: Kassette EINMAL, keine Einzeldifferenz ------------------------------------------------
for(const p of ['pc-manager/kc-tagesabschluss-zentrale.js','schulung/pc-manager/kc-tagesabschluss-zentrale.js']){
  const calls=[];
  const ctxRows=rowsAus('pc-manager/app.js');ctxRows.closings.push(K1,K2,{closingId:'C3',registerId:'KASSE-01',businessDate:'2026-12-05',expectedCash:100});
  ctxRows.closings.push({closingId:'C4',registerId:'KASSE-02',businessDate:'2026-12-05',expectedCash:80});
  ctxRows.cashCounts.push(gemeinsam(495,'2026-12-05T10:00:00Z'),{countId:'E9',registerId:'KASSE-01',effectiveDate:'2026-12-05',total:100,time:'2026-12-05T22:00:00Z'},
    {countId:'E10',registerId:'KASSE-02',effectiveDate:'2026-12-05',total:60,coinsLater:true,inputMode:'notes',time:'2026-12-05T22:00:00Z'});
  const g={
    document:{getElementById:()=>null,querySelectorAll:()=>[]},localStorage:{setItem(){}},setTimeout:()=>0,
    KCCommunicationClient:function(){},createKCFinanceBridge:()=>({upsertClosingReport:async(x)=>{calls.push(x);return {ok:true}}}),
    KCClosingCore:{rows:()=>ctxRows.closingRows()}
  };
  g.window=g;
  vm.createContext(g);vm.runInContext(read(p),g);
  (async()=>{
    const res=await g.KCTagesabschlussZentrale.sync(true);
    ok(res.count===2,p+': erwartet 2 zentrale Meldungen (1 Einzel, 1 Kassette), war '+res.count+' '+JSON.stringify(calls.map(c=>[c.correlationId,c.registerId])));
    const k=calls.find(c=>c.registerId==='KASSETTE');
    ok(k&&k.expectedCash===500.5&&k.actualCash===495&&k.difference===-5.5&&k.payload.scope==='combined',p+': Kassetten-Abschluss falsch: '+JSON.stringify(k));
    ok(!calls.some(c=>c.registerId==='KASSE-02')&&!calls.some(c=>c.correlationId==='C1'),p+': Einzeldifferenz je Kasse an die Zentrale gemeldet');
    ok(calls.some(c=>c.correlationId==='C3'&&c.difference===0),p+': normale Einzelmeldung fehlt');
    ok(!calls.some(c=>c.correlationId==='C4'),p+': Nur-Scheine-Zählung (ohne Differenz) wurde als fertiger Abschluss gemeldet');
  })().then(()=>{if(p.startsWith('schulung'))fertig();}).catch(e=>{console.error(e.message);process.exit(1)});
}

// --- 4. Cloud-Weg: Communicator -> kc-finance-bridge -> kc_finance_cash_counts -> PC-Manager ----------------------------
// Geprueft am 29.11.2026: register_id ist freier Text (keine Pruefregel), die Edge Function kc-finance-bridge speichert das
// vollstaendige Payload (jsonb). Die Abholung verlangt nur eine registerId - KASSETTE wird angenommen.
for(const p of ['pc-manager/kc-money-butler-cloud-intake.js','schulung/pc-manager/kc-money-butler-cloud-intake.js']){
  const s=read(p);
  ok(s.includes("if(!p.registerId)throw new Error('Kasse der Cloud-Zählung fehlt.');"),p+': Abholung prüft registerId nicht mehr');
  ok(!/registerId[^;]*KASSE-0/.test(s.slice(s.indexOf('function decodeCountRow'),s.indexOf('async function markCount'))),p+': Abholung beschränkt registerId auf KASSE-0x');
  ok(s.includes("payload.scope==='combined'?`Kassette gemeinsam ("),p+': Abholmeldung nennt die Kassette nicht');
  ok(s.includes("ingestCashCountPayload(payload,'communicator-cloud')"),p+': Cloud-Zählung wird nicht übernommen');
}

function fertig(){console.log(`Money Butler Kassette gemeinsam nachzählen (KC-MB-KASSETTE-NACHZAEHLUNG): ${n} Prüfungen OK`);}
