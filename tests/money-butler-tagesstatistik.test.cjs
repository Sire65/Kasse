// KC-MB-TAGESSTATISTIK (30.11.2026)
// Money Butler, Abschnitt 6: Tagesstatistik aus der Datenbank (alle Geräte). Pro Tag Ausgabe (Anfangsbestand/Nachfüllung
// mit Stückelung), Zählung (Abend-/Nachzählung) und Tagesabschluss (Soll/Ist/Differenz). Nur Kassenwart und Admin.
// Quelle: vorhandene Edge Function kc-finance-bridge, Aktion market_protocol_list (nur lesend).
// Aufruf: node tests/money-butler-tagesstatistik.test.cjs
const fs=require('fs'),path=require('path'),vm=require('vm');
const read=(p)=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const ok=(v,msg)=>{if(!v)throw new Error(msg);n++;};

const js=read('money-butler/kc-tagesstatistik.js'),html=read('money-butler/index.html');

// --- 1. Einbau ----------------------------------------------------------------------------------------------------------
ok(html.includes('<span>V0.33.0</span>'),'Version nicht auf V0.33.0 erhöht');
ok(html.includes('<script src="kc-tagesstatistik.js?build=abschluss-irrtum-20261212"></script>'),'Modul wird nicht geladen');
const posTs=html.indexOf('<script src="kc-tagesstatistik.js');ok(posTs>html.indexOf('<script src="kc-auth.js')&&posTs>html.indexOf('kc-communication-client.js"></script>'),'Modul muss nach Auth und Communication-Client geladen werden');
ok(/data-money-section="tagesstatistik"[^>]*hidden/.test(html),'Abschnitt muss ohne Anmeldung verborgen sein');
for(const id of ['mbTsVon','mbTsBis','mbTsAktualisieren','mbTagesStatistik'])ok(html.includes(`id="${id}"`),'Element fehlt: '+id);
ok(js.includes("action: 'market_protocol_list'"),'muss die vorhandene Server-Funktion market_protocol_list nutzen');
ok(!/action:\s*'(cash_transfer_mark|cash_count_mark|closing_report_upsert|closing_report_mark_imported|market_start_reset|cash_transfer_create|cash_count_create)'/.test(js),'Tagesstatistik darf nichts schreiben');
ok(!/localStorage/.test(js),'Tagesstatistik darf keine Kassendaten auf dem Gerät ablegen');
// Schulung bleibt ohne Datenbankzugriff
ok(!read('schulung/money-butler/index.html').includes('kc-tagesstatistik.js'),'Schulung darf die echte Datenbank nicht lesen');

// --- 2. Logik im Sandkasten ------------------------------------------------------------------------------------------------
const ctx={};ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(js,ctx);
const T=ctx.KCMoneyButlerTagesstatistik;
ok(T&&typeof T.auswerten==='function','Modul exportiert auswerten nicht');

// Rollen
ok(T.hatZugriff({role:'admin'})&&T.hatZugriff({role:'manager'}),'Admin und Kassenwart müssen Zugriff haben');
ok(!T.hatZugriff({role:'operator'})&&!T.hatZugriff(null)&&!T.hatZugriff({}),'Vertretung/Unangemeldet dürfen keinen Zugriff haben');

// Stückelung: lose + Rollen getrennt, keine Doppelzählung der Rollenmünzen aus breakdown
const p1={looseBreakdown:{50:2,20:0,2:5},coinRolls:{2:{rolls:1,coinsPerRoll:25},1:{rolls:0}},breakdown:{50:2,2:30}};
const s1=T.stueckelung(p1);
ok(s1.length===2&&s1[0].wert===50&&s1[0].stueck===2&&s1[1].wert===2&&s1[1].stueck===5&&s1[1].rollen===1,'Stückelung falsch: '+JSON.stringify(s1));
ok(T.stueckelungText(p1)==='2× 50 € · 5× 2 € + 1 Rolle 2 €','Stückelungstext falsch: '+T.stueckelungText(p1));
ok(T.stueckelungText({looseBreakdown:{0.5:3}})==='3× 50 ct','Centwerte falsch: '+T.stueckelungText({looseBreakdown:{0.5:3}}));
ok(T.stueckelungText({})==='','leere Stückelung muss leer sein');

const ev=[
  {id:'transfer:1',kind:'transfer',time:'2026-12-04T15:00:00Z',businessDate:null,registerId:'KASSE-01',amount:150,status:'handed_to_register',
    payload:{cashPayload:{format:'KC_CASH_TRANSFER',type:'opening',effectiveDate:'2026-12-04',looseBreakdown:{50:1,20:5}}}},
  {id:'transfer:2',kind:'transfer',time:'2026-12-04T18:00:00Z',businessDate:'2026-12-04',registerId:'KASSETTE',amount:50,
    payload:{cashPayload:{type:'topup',scope:'split',effectiveDate:'2026-12-04',looseBreakdown:{10:5}}}},
  {id:'count:1',kind:'count',time:'2026-12-04T22:00:00Z',businessDate:'2026-12-04',registerId:'KASSE-01',amount:480,countKind:'same-day',payload:{looseBreakdown:{50:9,20:1,10:1}}},
  {id:'count:2',kind:'count',time:'2026-12-05T10:00:00Z',businessDate:'2026-12-04',registerId:'KASSE-01',amount:482,countKind:'late',payload:{looseBreakdown:{}}},
  {id:'closing:1',kind:'closing',time:'2026-12-04T22:30:00Z',businessDate:'2026-12-04',registerId:'KASSE-01',expectedCash:482,actualCash:480,difference:-2,payload:{}},
  {id:'closing:2',kind:'closing',time:'2026-12-05T10:05:00Z',businessDate:'2026-12-04',registerId:'KASSE-01',expectedCash:482,actualCash:482,difference:0,payload:{}},
  {id:'closing:3',kind:'closing',time:'2026-12-05T10:06:00Z',businessDate:'2026-12-04',registerId:'KASSETTE',expectedCash:300,actualCash:305.5,difference:5.5,payload:{scope:'combined',registers:['KASSE-01','KASSE-02']}},
  {id:'count:3',kind:'count',time:'2026-12-05T22:00:00Z',businessDate:'2026-12-05',registerId:'KASSE-02',amount:100,countKind:'same-day',payload:{}},
  {id:'transfer:9',kind:'transfer',time:'2026-12-06T09:00:00Z',businessDate:'2026-12-06',registerId:'KASSE-02',amount:100,payload:{cashPayload:{type:'opening'}}},
];
const tage=T.auswerten(ev);
ok(tage.map(t=>t.tag).join()==='2026-12-06,2026-12-05,2026-12-04','Tage falsch sortiert/zugeordnet: '+tage.map(t=>t.tag).join());
const d4=tage[2];
ok(d4.ausgaben.length===2&&d4.ausgaben[0].artText==='Anfangsbestand'&&d4.ausgaben[1].artText==='Nachfüllung','Ausgaben falsch');
ok(d4.ausgaben[0].stueckelungText==='1× 50 € · 5× 20 €','Stückelung der Ausgabe falsch: '+d4.ausgaben[0].stueckelungText);
ok(d4.ausgaben[1].kasse==='Geldkassette (aufgeteilt)','aufgeteilte Kassette falsch benannt: '+d4.ausgaben[1].kasse);
ok(d4.summeAusgabe===200,'Summe Ausgabe falsch: '+d4.summeAusgabe);
ok(d4.zaehlungen.length===2&&d4.zaehlungen[0].artText==='Abendzählung'&&d4.zaehlungen[1].artText==='Nachzählung','Abend-/Nachzählung falsch');
// neuester Abschluss je Kasse zählt, älterer als ersetzt gezählt
ok(d4.abschluesse.length===2&&d4.abschluesseErsetzt===1,'neuester Abschluss je Kasse wird nicht gewählt: '+JSON.stringify(d4.abschluesse));
const k1=d4.abschluesse.find(a=>a.registerId==='KASSE-01');
ok(k1.differenz===0&&k1.ist===482,'Nachzählung muss den Abendabschluss ersetzen');
ok(d4.abschluesse.find(a=>a.registerId==='KASSETTE').kasse==='Geldkassette (KASSE-01 + KASSE-02)','gemeinsame Kassette falsch benannt');
ok(d4.summe.soll===782&&Math.abs(d4.summe.differenz-5.5)<1e-9&&d4.status==='abgeschlossen','Tagessumme falsch: '+JSON.stringify(d4.summe));
// Regel 11: gezählt ohne Abschluss / ganz ohne Abschluss ist nie OK
ok(tage[1].status==='gezaehlt-ohne-abschluss'&&tage[1].summe===null,'gezählt ohne Abschluss muss als offen erkannt werden');
ok(tage[0].status==='offen'&&tage[0].summe===null,'Tag ohne Abschluss muss offen sein');
// fehlende Stückelung wird nicht erfunden
ok(tage[0].ausgaben[0].stueckelungText==='','fehlende Stückelung darf nicht erfunden werden');
// Unvollständiger Abschluss (Soll fehlt) ergibt keine Summe
const unv=T.auswerten([{kind:'closing',businessDate:'2026-12-07',registerId:'KASSE-01',time:'x',expectedCash:undefined,actualCash:10,difference:undefined}]);
ok(unv[0].summe===null&&unv[0].status!=='abgeschlossen','unvollständiger Abschluss darf nicht als abgeschlossen gelten');
ok(T.auswerten(null).length===0&&T.auswerten([null,{kind:'flow'}]).length===0,'ungültige Eingaben müssen leer bleiben');

// Fehlermeldungen
ok(/nicht freigeschaltet/.test(T.fehlerText(new Error('FORBIDDEN'))),'FORBIDDEN-Meldung fehlt');
ok(/abgelaufen/.test(T.fehlerText(new Error('UNAUTHORIZED'))),'UNAUTHORIZED-Meldung fehlt');
ok(/nicht erreichbar/.test(T.fehlerText(new Error('fetch failed'))),'Netzfehler-Meldung fehlt');

// --- 3. Browser: echte Seite, Server-Antwort nachgestellt ---------------------------------------------------------------------
async function browser(){
  let chromium;try{({chromium}=require('playwright'))}catch(e){console.log('Playwright fehlt - Browserteil übersprungen');return;}
  const http=require('http'),root=path.join(__dirname,'..');
  const typ={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
  const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'Content-Type':typ[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(0);
  const port=srv.address().port;
  const b=await chromium.launch();
  try{
    for(const fall of [{rolle:'manager',sichtbar:true},{rolle:'admin',sichtbar:true},{rolle:'operator',sichtbar:false},{rolle:'manager',sichtbar:true,serverFehler:true}]){
      const page=await b.newPage();
      const fehler=[];page.on('pageerror',e=>fehler.push(String(e)));
      let anfrage=null;
      await page.route('**/*',route=>{
        const u=route.request().url();
        if(u.startsWith(`http://127.0.0.1:${port}/`))return route.continue();
        if(u.includes('/functions/v1/kc-finance-bridge')){
          anfrage=JSON.parse(route.request().postData()||'{}');
          if(fall.serverFehler)return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({error:'FORBIDDEN'})});
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,events:ev.concat([{id:'flow:1',kind:'flow',time:'2026-12-04T10:00:00Z'}])})});
        }
        return route.fulfill({status:503,body:''});
      });
      // Anmeldung nachstellen: die echte Auth wird durch eine feste Rolle ersetzt (nur im Test).
      await page.addInitScript((rolle)=>{
        let wert;
        Object.defineProperty(window,'KCMoneyButlerAuth',{configurable:true,get(){return wert},set(v){
          const cur={role:rolle,roleLabel:rolle,link:{org_id:'org-test'}};
          wert={...v,ready:Promise.resolve(cur),getCurrent:()=>cur,getAccessToken:async()=>'test-token'};
        }});
      },fall.rolle);
      await page.goto(`http://127.0.0.1:${port}/money-butler/index.html`);
      await page.waitForTimeout(400);
      // Die echte Anmeldemaske bleibt ohne Sitzung davor - wie nach erfolgreicher Anmeldung freigeben (showApp).
      await page.evaluate(()=>{document.body.classList.remove('mb-auth-locked','mb-auth-pending');const g=document.getElementById('mbAuthGate');if(g)g.hidden=true;});
      const sichtbar=await page.locator('[data-money-section="tagesstatistik"]').isVisible();
      ok(sichtbar===fall.sichtbar,`Rolle ${fall.rolle}: Sichtbarkeit falsch (${sichtbar})`);
      if(fall.sichtbar){
        await page.click('[data-money-section="tagesstatistik"] .section-lock');
        await page.waitForSelector('#mbTagesStatistik p, #mbTagesStatistik details',{timeout:3000});
        ok(anfrage&&anfrage.action==='market_protocol_list'&&anfrage.orgId==='org-test'&&/^\d{4}-\d{2}-\d{2}$/.test(anfrage.from)&&/^\d{4}-\d{2}-\d{2}$/.test(anfrage.to),'Abruf falsch: '+JSON.stringify(anfrage));
        const text=await page.locator('#mbTagesStatistik').innerText();
        if(fall.serverFehler){
          ok(/nicht freigeschaltet/.test(text)&&!/Soll/.test(text),'Serverablehnung muss klar angezeigt werden, ohne Zahlen: '+text);
        }else{
          ok(await page.locator('.mbts-tag').count()===3,'drei Tage erwartet');
          ok(/Anfangsbestand/.test(text)&&/kein Abschluss/.test(text),'neuester Tag muss aufgeklappt sein: '+text.slice(0,300));
          await page.locator('.mbts-tag summary').nth(2).click();
          const d=await page.locator('.mbts-tag').nth(2).innerText();
          ok(/1× 50 € · 5× 20 €/.test(d)&&/Nachzählung/.test(d)&&/Geldkassette \(KASSE-01 \+ KASSE-02\)/.test(d),'Tagesinhalt unvollständig: '+d.slice(0,400));
          ok(/Soll/.test(d)&&/782,00/.test(d)&&/\+5,50/.test(d)&&/stimmt/.test(d),'Abschlusstabelle unvollständig: '+d);
          ok(/kein Abschluss/.test(await page.locator('.mbts-tag').nth(0).innerText()),'offener Tag muss markiert sein');
          ok(/gezählt, Abschluss fehlt/.test(await page.locator('.mbts-tag').nth(1).innerText()),'gezählt ohne Abschluss muss markiert sein');
          // Handybreite: nichts im neuen Abschnitt ragt über seinen eigenen Rand. (Kopfzeile und Eingabeart-Karte sind auf 360 px
          // schon vor dieser Änderung zu breit - eigener Befund, hier bewusst nicht mitgeprüft.)
          await page.setViewportSize({width:360,height:800});
          const zuBreit=await page.evaluate(()=>{const rand=document.getElementById('mbTagesStatistik').getBoundingClientRect().right;return [...document.querySelectorAll('#mbTagesStatistik *')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>rand+1).map(e=>e.tagName+'.'+e.className);});
          ok(!zuBreit.length,'Tagesstatistik ragt auf Handybreite über den Rand: '+zuBreit.slice(0,5).join(', '));
        }
      }
      ok(!fehler.length,'Seitenfehler: '+fehler.join(' | '));
      await page.close();
    }
  }finally{await b.close();srv.close();}
}
browser().then(()=>console.log(`OK money-butler-tagesstatistik: ${n} Prüfungen`)).catch(e=>{console.error('FEHLER:',e.message);process.exit(1);});
