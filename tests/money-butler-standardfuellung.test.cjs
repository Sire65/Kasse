/* KC-MB-STANDARDFUELLUNG (03.12.2026): Standardfüllung für den Anfangsbestand - Ende-zu-Ende im echten Browser.
 * Prüft Knopf, Sicherheitsfragen, Wochentag/Wochenende nach dem Datum „Gültig für“, zentrale Speicherung
 * (ohne Gewichte anderer Geräte zu überschreiben), Cloudfehler sichtbar, Vermerk in der Übergabe,
 * QR-Größe bei voller Kassette und den behobenen Fehler „Zahnrad löscht eingetragene Rollen“.
 * Kein echter Netzwerkzugriff: Supabase und kc-finance-bridge werden hier nachgebildet. */
try{require.resolve('playwright')}catch(e){console.log('  ueberspringen: Playwright nicht installiert');process.exit(0)}
const {chromium}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm');

const WURZEL=path.join(__dirname,'..');
const TYPEN={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const p=path.join(WURZEL,decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p,(err,daten)=>{
    if(err){res.writeHead(404);return res.end('weg')}
    res.writeHead(200,{'Content-Type':TYPEN[path.extname(p)]||'application/octet-stream'});
    res.end(daten);
  });
});
const PORT=8491;
const BILDER=process.env.KC_BILDER||''; // optional: Ordner fuer Bildschirmabzuege
const bild=async(seite,name,sel)=>{if(!BILDER)return;const z=sel?await seite.$(sel):null;await (z||seite).screenshot({path:path.join(BILDER,name+'.png')})};
let fehler=0;
function pruefe(name,bedingung,zusatz=''){
  console.log(`${bedingung?'  OK  ':'FEHLER'}  ${name}${zusatz?'  ['+zusatz+']':''}`);
  if(!bedingung)fehler++;
}
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function naechster(wochentag){const d=new Date();d.setDate(d.getDate()+1);while(d.getDay()!==wochentag)d.setDate(d.getDate()+1);return iso(d)}

// ---- 1. Gemeinsame Einstellungsdatei (ohne Browser) ----------------------------------------
{
  const speicher={};
  const ctx={localStorage:{getItem:k=>k in speicher?speicher[k]:null,setItem:(k,v)=>{speicher[k]=String(v)},removeItem:k=>{delete speicher[k]}}};
  ctx.globalThis=ctx;vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(WURZEL,'shared/kc-cash-measure-settings.js'),'utf8'),ctx);
  const S=ctx.KCCashMeasureSettings;
  const s=S.read();s.standardFill={alleTageGleich:true,standards:{alle:{lose:{50:2}}}};s.coins[0].grams=9.99;S.save(s);
  pruefe('read() behält standardFill',S.read().standardFill?.standards?.alle?.lose?.[50]===2);
  const r=S.reset();
  pruefe('„Standard wiederherstellen“ setzt Gewichte zurück',r.coins[0].grams===8.5);
  pruefe('„Standard wiederherstellen“ behält die Standardfüllung',r.standardFill?.standards?.alle?.lose?.[50]===2);
  speicher[S.KEY]=JSON.stringify({coins:[],rolls:[],notes:[],standardFill:'kaputt'});
  pruefe('Kaputte standardFill wird ignoriert',S.read().standardFill===undefined);
}

(async()=>{
  await new Promise(r=>server.listen(PORT,r));
  const browser=await chromium.launch();

  // Zentraler Datensatz wie in kc_finance_cash_measure_settings (eine Zeile je Verein).
  const zentral={settings:null,upserts:0,upsertFehler:false,gets:0};
  const page=await browser.newPage({viewport:{width:1280,height:1500}});
  const dialoge=[];let antwort=true;
  page.on('dialog',async d=>{dialoge.push(d.message());if(d.type()==='confirm')await(antwort?d.accept():d.dismiss());else await d.accept()});
  const fehlerKonsole=[];page.on('pageerror',e=>fehlerKonsole.push(e.message));

  await page.route(u=>!u.href.startsWith(`http://127.0.0.1:${PORT}/`),async route=>{
    const url=new URL(route.request().url());
    const antworte=(daten,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(daten)});
    if(!/\.supabase\.co$/.test(url.hostname))return route.abort();
    const jetzt=Math.floor(Date.now()/1000);
    if(url.pathname==='/auth/v1/token')return antworte({access_token:'test-zugang',refresh_token:'test-erneuern',token_type:'bearer',expires_in:3600,expires_at:jetzt+3600,user:{id:'test-user',email:'vertretung@test.invalid'}});
    if(url.pathname==='/auth/v1/user')return antworte({id:'test-user',email:'vertretung@test.invalid'});
    // Rolle „operator“ = Vertretung: darf laut Betreiber den Standard auch ändern.
    if(url.pathname==='/functions/v1/kc-money-butler-account-bootstrap')return antworte({orgId:'KC_WERNE',personId:'test-person',appId:'KC_MONEY_BUTLER',coreRole:'member',accessRole:'operator',displayName:'Test Vertretung'});
    if(url.pathname==='/functions/v1/kc-finance-bridge'){
      const body=JSON.parse(route.request().postData()||'{}');
      if(body.action==='cash_measure_settings_get'){zentral.gets++;return antworte({ok:true,settings:zentral.settings})}
      if(body.action==='cash_measure_settings_upsert'){
        if(zentral.upsertFehler)return antworte({error:'CASH_MEASURE_SETTINGS_SAVE_FAILED'},500);
        const s=body.settings;
        if(!s||!Array.isArray(s.coins)||!Array.isArray(s.rolls)||!Array.isArray(s.notes))return antworte({error:'CASH_MEASURE_SETTINGS_INVALID'},400);
        zentral.settings=JSON.parse(JSON.stringify(s));zentral.upserts++;
        return antworte({ok:true,settings:s});
      }
    }
    return antworte({error:'im Test nicht vorgesehen'},404);
  });

  await page.goto(`http://127.0.0.1:${PORT}/money-butler/index.html`);
  await page.waitForSelector('#mbAuthForm',{state:'visible'});
  await page.fill('#mbAuthEmail','vertretung@test.invalid');
  await page.fill('#mbAuthPassword','test-passwort');
  await page.click('#mbAuthSubmit');
  await page.waitForFunction(()=>!document.body.classList.contains('mb-auth-locked')&&!document.body.classList.contains('mb-auth-pending'),null,{timeout:10000});
  await page.waitForTimeout(800); // Einstellungen nach der Anmeldung (app.js: +250 ms) fertig laden lassen
  pruefe('Anmeldung als Vertretung',(await page.textContent('#mbAuthUserStatus')).includes('Vertretung'));
  pruefe('Version V0.32.0 sichtbar',(await page.textContent('.header-tools')).includes('V0.32.0'));

  const sichtbar=sel=>page.$eval(sel,n=>!n.hidden&&!!n.offsetParent).catch(()=>false);
  const info=()=>page.textContent('#mbStandardInfo');
  const knopfGesperrt=()=>page.$eval('#mbStandardEinsetzen',b=>b.disabled);
  const setze=async(sel,wert)=>{await page.fill(sel,String(wert));};
  const summe=()=>page.evaluate(()=>getData().total);
  async function oeffneRollen(){await page.evaluate(()=>setMoneySection(document.querySelector('[data-money-section="rolls"]'),true,false))}

  // ---- 2. Knopf nur beim Anfangsbestand -------------------------------------------------
  pruefe('Knopf beim Anfangsbestand sichtbar',await sichtbar('#mbStandardBar'));
  pruefe('Ohne Datum: Knopf gesperrt mit Hinweis',await knopfGesperrt()&&(await info()).includes('Datum'),await info());
  await page.click('[data-type="topup"]');
  pruefe('Nachfüllung: kein Standard-Knopf',!(await sichtbar('#mbStandardBar')));
  await page.click('[data-type="count"]');
  pruefe('Abend-/Nachzählung: kein Standard-Knopf',!(await sichtbar('#mbStandardBar')));
  await page.click('[data-type="opening"]');
  pruefe('Zurück auf Anfangsbestand: Knopf wieder da',await sichtbar('#mbStandardBar'));

  const samstag=naechster(6),montag=naechster(1),freitag=naechster(5);
  await page.fill('#effectiveDate',samstag);
  await page.waitForTimeout(50);
  pruefe('Datum gewählt, noch kein Standard: gesperrt + Zahnrad-Hinweis',await knopfGesperrt()&&(await info()).includes('Zahnrad'),await info());

  // ---- 3. Eingabe + Zahnrad: Rollen dürfen nicht verschwinden (behobener Fehler) ---------
  // Zentral liegen schon Gewichte eines anderen Geräts (2-€-Gewicht 8,51 g).
  const basis=await page.evaluate(()=>{const s=KCCashMeasureSettings.read();delete s.standardFill;return s});
  basis.coins.find(c=>Number(c.value)===2).grams=8.51;
  zentral.settings=JSON.parse(JSON.stringify(basis));
  await page.evaluate(()=>pullCashMeasureSettings());await page.waitForTimeout(100);
  await setze('[data-value="50"]',2);await setze('[data-value="20"]',5);await setze('[data-value="10"]',10);await setze('[data-value="0.5"]',20);
  await oeffneRollen();
  await setze('[data-roll-value="2"]',2);await setze('[data-roll-value="0.5"]',1);
  const erwartet=2*50+5*20+10*10+20*0.5+2*25*2+1*40*0.5; // 430
  pruefe('Formularsumme vor dem Zahnrad',Math.abs((await summe())-erwartet)<0.001,String(await summe()));
  await page.click('#settingsBtn');
  await page.waitForSelector('#settingsDialog[open]');
  await page.waitForTimeout(100);
  pruefe('Zahnrad öffnen löscht eingetragene Rollen NICHT mehr',await page.$eval('[data-roll-value="2"]',n=>n.value)==='2'&&Math.abs((await summe())-erwartet)<0.001,String(await summe()));
  pruefe('Zentrale Gewichte wurden geladen (8,51 g)',await page.evaluate(()=>KCCashMeasureSettings.read().coins.find(c=>Number(c.value)===2).grams)===8.51);

  // ---- 4. Reiter Standardfüllung: „Alle Tage gleich“, übernehmen -----------------------
  await page.click('[data-settings-tab="standard"]');
  pruefe('Reiter „Standardfüllung“ zeigt Panel',await sichtbar('[data-settings-panel="standard"]'));
  pruefe('Gewichts-Knöpfe im Reiter ausgeblendet',await page.$eval('#resetCashSettings',b=>b.hidden)&&await page.$eval('#saveCashSettings',b=>b.hidden));
  pruefe('Vorgabe: „Alle Tage gleich“ angehakt',await page.$eval('#mbStdAlleGleich',n=>n.checked));
  pruefe('Bei „Alle Tage gleich“ keine Tagesknöpfe sichtbar',!(await page.$eval('.mb-std-tage',n=>!!n.offsetParent)));
  pruefe('Nur eine Karte „Alle Tage“',(await page.$$('[data-std-karte]')).length===1&&!!(await page.$('[data-std-karte="alle"]')));
  // Anderes Gerät ändert inzwischen ein Gewicht - darf durch unser Speichern nicht verloren gehen.
  zentral.settings.coins.find(c=>Number(c.value)===1).grams=7.55;
  antwort=false;dialoge.length=0;
  await page.click('[data-std-uebernehmen="alle"]');
  await page.waitForTimeout(100);
  pruefe('Übernehmen fragt vorher (mit Summe)',dialoge.length===1&&dialoge[0].includes('430,00'),dialoge[0]);
  pruefe('Abbrechen speichert nichts',zentral.upserts===0);
  antwort=true;dialoge.length=0;
  await page.click('[data-std-uebernehmen="alle"]');
  await page.waitForFunction(()=>/gespeichert/i.test(document.querySelector('.mb-std-status')?.textContent||''),null,{timeout:8000});
  pruefe('Status: zentral gespeichert',(await page.textContent('.mb-std-status')).includes('Zentral gespeichert'),await page.textContent('.mb-std-status'));
  const sf=zentral.settings.standardFill;
  pruefe('Zentral: Standard „alle“ mit losem Geld und Rollen',sf?.standards?.alle?.lose?.['50']===2&&sf.standards.alle.rollen?.['2']===2&&sf.standards.alle.rollen?.['0.5']===1,JSON.stringify(sf?.standards?.alle));
  pruefe('Zentral: wer und wann',sf?.standards?.alle?.geaendertVon==='Test Vertretung'&&!!sf.standards.alle.geaendertAm);
  pruefe('Gewicht des anderen Geräts (1 € = 7,55 g) blieb erhalten',zentral.settings.coins.find(c=>Number(c.value)===1).grams===7.55);
  pruefe('Gewichte/Rollen/Scheine weiterhin vollständig',zentral.settings.coins.length===8&&zentral.settings.rolls.length===8&&zentral.settings.notes.length>=5);
  await bild(page,'2-zahnrad-alle-tage','#settingsDialog');
  pruefe('Karte zeigt Summe 430,00 €',(await page.textContent('[data-std-karte="alle"]')).includes('430,00'));
  await page.click('#settingsDialog .settings-actions button[value="close"]');

  // ---- 5. Einsetzen ---------------------------------------------------------------------
  await page.click('#reset');
  await page.fill('#effectiveDate',samstag);await page.waitForTimeout(50);
  pruefe('Nach Zurücksetzen leer',(await summe())===0);
  await bild(page,'1-knopf','#mbStandardBar');
  pruefe('Knopf frei, Info nennt Standard + Betrag',!(await knopfGesperrt())&&(await info()).includes('Alle Tage')&&(await info()).includes('430,00'),await info());
  antwort=false;dialoge.length=0;
  await page.click('#mbStandardEinsetzen');await page.waitForTimeout(150);
  pruefe('Einsetzen fragt vorher (Summe + Datum)',dialoge.length===1&&dialoge[0].includes('430,00')&&dialoge[0].includes('Samstag'),dialoge[0]);
  pruefe('Abbrechen setzt nichts ein',(await summe())===0);
  antwort=true;dialoge.length=0;
  await page.click('#mbStandardEinsetzen');await page.waitForTimeout(150);
  await bild(page,'3-eingesetzt');
  pruefe('Eingesetzt: Summe stimmt',Math.abs((await summe())-erwartet)<0.001,String(await summe()));
  pruefe('Eingesetzt: Rollen stehen im Formular',await page.$eval('[data-roll-value="2"]',n=>n.value)==='2');
  pruefe('Rollen-Bereich ist aufgeklappt',await sichtbar('#money-rolls-body'));
  pruefe('Kassette: Aufteilung sichtbar, beide Anteile gefüllt',await page.evaluate(()=>{const t=kassette.anteile();return t['KASSE-01'].total>0&&t['KASSE-02'].total>0&&Math.abs(t['KASSE-01'].total+t['KASSE-02'].total-getData().total)<0.005}));
  pruefe('„Übergabe vorbereiten“ ist frei',!(await page.$eval('#generate',b=>b.disabled)));
  await page.click('#generate');await page.waitForTimeout(100);
  const payload=await page.evaluate(()=>decodeCurrentTransfer().payload);
  pruefe('Übergabe trägt Vermerk Standard „alle“, unverändert',payload.standardFill==='alle',JSON.stringify(payload.standardFill));
  pruefe('Übergabe ist Kassette mit Gesamt 430 €',payload.scope==='split'&&payload.total===erwartet);
  pruefe('QR-Code passt',await page.evaluate(()=>KCQrCode.zeichne(document.createElement('canvas'),currentPayload,360).ok));
  // Nachträglich geändert -> Vermerk geaendert:true
  await setze('[data-value="20"]',6);await page.click('#generate');await page.waitForTimeout(100);
  const p2=await page.evaluate(()=>decodeCurrentTransfer().payload);
  pruefe('Nach Änderung: Vermerk „geändert“',p2.standardFill==='alle,geaendert',JSON.stringify(p2.standardFill));
  // Nachfüllung trägt keinen Vermerk
  await page.click('[data-type="topup"]');await page.click('#generate');await page.waitForTimeout(100);
  pruefe('Nachfüllung: kein Standard-Vermerk',(await page.evaluate(()=>decodeCurrentTransfer().payload)).standardFill===undefined);
  await page.click('[data-type="opening"]');

  // ---- 6. Wochentag / Wochenende ----------------------------------------------------------
  await page.click('#settingsBtn');await page.waitForSelector('#settingsDialog[open]');
  await page.click('[data-settings-tab="standard"]');
  await page.click('#mbStdAlleGleich');
  await page.waitForFunction(()=>!!document.querySelector('[data-std-karte="wochenende"]'),null,{timeout:8000});
  pruefe('Ohne Haken: Tagesknöpfe sichtbar',await page.$eval('.mb-std-tage',n=>!!n.offsetParent));
  pruefe('Ohne Haken: Karten Wochentag + Wochenende',!!(await page.$('[data-std-karte="wochentag"]'))&&!!(await page.$('[data-std-karte="wochenende"]')));
  pruefe('Wochenende vorbelegt Sa + So',await page.evaluate(()=>[...document.querySelectorAll('[data-std-tag][aria-pressed="true"]')].map(b=>b.textContent).join(','))==='Sa,So');
  pruefe('Zentral: alleTageGleich=false, Standard „alle“ bleibt aufgehoben',zentral.settings.standardFill.alleTageGleich===false&&!!zentral.settings.standardFill.standards.alle);
  // Wochenende-Standard aus aktueller (geänderter) Eingabe: 450 €
  await page.click('[data-std-uebernehmen="wochenende"]');
  await page.waitForFunction(()=>/Wochenende.*gespeichert/.test(document.querySelector('.mb-std-status')?.textContent||''),null,{timeout:8000});
  pruefe('Wochenende gespeichert (450 €)',zentral.settings.standardFill.standards.wochenende?.summe===450,String(zentral.settings.standardFill.standards.wochenende?.summe));
  await page.click('[data-std-tag="5"]');
  await page.waitForFunction(()=>document.querySelector('[data-std-tag="5"]')?.getAttribute('aria-pressed')==='true',null,{timeout:8000});
  await bild(page,'4-zahnrad-wochenende','#settingsDialog');
  pruefe('Freitag zum Wochenende hinzugefügt (zentral)',JSON.stringify([...zentral.settings.standardFill.wochenendTage].sort())==='[0,5,6]');
  await page.click('#settingsDialog .settings-actions button[value="close"]');
  pruefe('Gewichts-Knöpfe nach Reiterwechsel wieder da',await page.evaluate(()=>{document.getElementById('settingsBtn').click();return true})&&(await page.waitForTimeout(300),!(await page.$eval('#saveCashSettings',b=>b.hidden))));
  await page.click('#settingsDialog .settings-actions button[value="close"]');

  await page.fill('#effectiveDate',samstag);await page.waitForTimeout(50);
  pruefe('Samstag -> Standard „Wochenende“ 450 €',(await info()).includes('Wochenende')&&(await info()).includes('450,00'),await info());
  await page.fill('#effectiveDate',freitag);await page.waitForTimeout(50);
  pruefe('Freitag -> Standard „Wochenende“ (Freitag gewählt)',(await info()).includes('Wochenende'),await info());
  await page.fill('#effectiveDate',montag);await page.waitForTimeout(50);
  pruefe('Montag -> „Wochentag“ fehlt: gesperrt + Hinweis',await knopfGesperrt()&&(await info()).includes('Wochentag'),await info());
  await page.click('.date-quick[data-date-offset="1"]');await page.waitForTimeout(50);
  pruefe('Schnellknopf „Morgen“ aktualisiert die Anzeige',(await info()).length>0&&!(await info()).includes('Erst das Datum'),await info());

  // Samstag einsetzen über die bestehende Eingabe (Überschreib-Warnung)
  await page.fill('#effectiveDate',samstag);await page.waitForTimeout(50);
  dialoge.length=0;
  await page.click('#mbStandardEinsetzen');await page.waitForTimeout(150);
  pruefe('Warnung: bisherige Eingabe wird überschrieben',dialoge[0]?.includes('überschrieben'),dialoge[0]);
  pruefe('Wochenende eingesetzt: 450 €',Math.abs((await summe())-450)<0.001,String(await summe()));
  await page.click('#generate');await page.waitForTimeout(100);
  pruefe('Vermerk „wochenende“',(await page.evaluate(()=>decodeCurrentTransfer().payload)).standardFill==='wochenende');

  // ---- 7. Wiegen-Modus wird beim Einsetzen auf Zählen gestellt ----------------------------
  await page.click('[data-entry-mode="weigh"]');
  await page.click('#mbStandardEinsetzen');await page.waitForTimeout(150);
  pruefe('Nach Einsetzen: Eingabeart „Zählen“',await page.evaluate(()=>entryMode)==='count');

  // ---- 8. Einstellungen kommen von einem anderen Gerät (Direkte Leitung) ----------------
  zentral.settings.standardFill.standards.wochenende.lose={'100':1};zentral.settings.standardFill.standards.wochenende.rollen={};
  await page.evaluate(()=>pullCashMeasureSettings());await page.waitForTimeout(100);
  pruefe('Fremde Änderung erscheint sofort in der Anzeige (100 €)',(await info()).includes('100,00'),await info());
  pruefe('Fremde Änderung lässt das Formular stehen (Rollen bleiben)',await page.$eval('[data-roll-value="2"]',n=>n.value)==='2');
  // Tippen, während Einstellungen ankommen: das Feld darf nicht ersetzt werden.
  await page.focus('[data-roll-value="1"]');
  await page.evaluate(()=>pullCashMeasureSettings());await page.waitForTimeout(100);
  await page.keyboard.type('3');
  pruefe('Tippen während fremder Einstellungen geht nicht verloren',await page.$eval('[data-roll-value="1"]',n=>n.value)==='3');
  // Rolleninhalt zentral geändert (1 € = 20 Stück): Felder werden neu gebaut, Werte bleiben.
  zentral.settings.rolls.find(r=>Number(r.value)===1).coins=20;
  await page.evaluate(()=>pullCashMeasureSettings());await page.waitForTimeout(100);
  pruefe('Geänderter Rolleninhalt: Werte bleiben, neuer Inhalt gilt',await page.$eval('[data-roll-value="1"]',n=>n.value+'/'+n.dataset.rollCoins)==='3/20');
  zentral.settings.rolls.find(r=>Number(r.value)===1).coins=25;
  await page.evaluate(()=>pullCashMeasureSettings());await page.waitForTimeout(100);
  await setze('[data-roll-value="1"]','');

  // ---- 9. Cloud-Fehler wird sichtbar gemeldet ---------------------------------------------
  zentral.upsertFehler=true;
  await page.click('#settingsBtn');await page.waitForSelector('#settingsDialog[open]');
  await page.click('[data-settings-tab="standard"]');
  await page.click('[data-std-uebernehmen="wochentag"]');
  await page.waitForFunction(()=>/Nur auf diesem Gerät/.test(document.querySelector('.mb-std-status')?.textContent||''),null,{timeout:12000});
  pruefe('Cloudfehler: Warnung „Nur auf diesem Gerät gespeichert“',(await page.$eval('.mb-std-status',n=>n.className)).includes('warn'));
  zentral.upsertFehler=false;
  await page.click('#settingsDialog .settings-actions button[value="close"]');

  // ---- 10. Volle Kassette: QR-Code bleibt einlesbar ---------------------------------------
  await page.click('#reset');await page.fill('#effectiveDate',samstag);
  for(const v of [200,100,50,20,10,5,2,1,0.5,0.2,0.1,0.05,0.02,0.01])await setze(`[data-value="${v}"]`,v>=5?37:173);
  await oeffneRollen();
  for(const v of [2,1,0.5,0.2,0.1,0.05,0.02,0.01])await setze(`[data-roll-value="${v}"]`,13);
  await page.click('#settingsBtn');await page.waitForSelector('#settingsDialog[open]');
  await page.click('[data-settings-tab="standard"]');
  await page.click('[data-std-uebernehmen="wochenende"]');
  await page.waitForFunction(()=>/Wochenende.*Zentral gespeichert/.test(document.querySelector('.mb-std-status')?.textContent||''),null,{timeout:8000});
  await page.click('#settingsDialog .settings-actions button[value="close"]');
  await page.click('#reset');await page.fill('#effectiveDate',samstag);await page.waitForTimeout(50);
  await page.click('#mbStandardEinsetzen');await page.waitForTimeout(200);
  await page.click('#generate');await page.waitForTimeout(150);
  const voll=await page.evaluate(()=>({art:decodeCurrentTransfer().payload.standardFill,qr:KCQrCode.zeichne(document.createElement('canvas'),currentPayload,360).ok,laenge:currentPayload.length}));
  pruefe('Volle Kassette mit allen Sorten: Vermerk + QR-Code passt',voll.art==='wochenende'&&voll.qr,`Länge ${voll.laenge}`);
  // Im echten Ablauf kommt die Pflicht-Empfangsbestätigung dazu (noch einmal ~80 Zeichen).
  const mitBestaetigung=await page.evaluate(()=>{setConfirmationRequested(true);return {qr:KCQrCode.zeichne(document.createElement('canvas'),currentPayload,360).ok,laenge:currentPayload.length}});
  pruefe('Volle Kassette + Vermerk + Empfangsbestätigung: QR-Code passt',mitBestaetigung.qr,`Länge ${mitBestaetigung.laenge}`);

  // ---- 11. Echte Kassenseiten lesen eine Kassette mit Standard-Vermerk ein --------------
  // Ein nur lokal gespeicherter Standard (Cloudfehler oben) wird beim nächsten Abgleich vom zentralen Stand
  // ersetzt - so angekündigt („bitte später noch einmal speichern“).
  pruefe('Nur lokal gespeicherter Wochentag-Standard ist nach Abgleich nicht zentral',!zentral.settings.standardFill.standards.wochentag);
  await page.click('#settingsBtn');await page.waitForSelector('#settingsDialog[open]');
  await page.click('[data-settings-tab="standard"]');
  await page.click('#mbStdAlleGleich');
  await page.waitForFunction(()=>!!document.querySelector('[data-std-karte="alle"]'),null,{timeout:8000});
  pruefe('Wieder „Alle Tage gleich“: alter Standard „alle“ (430 €) ist noch da',(await page.textContent('[data-std-karte="alle"]')).includes('430,00'));
  await page.click('#settingsDialog .settings-actions button[value="close"]');
  const heuteIso=iso(new Date());
  await page.click('#reset');await page.fill('#effectiveDate',heuteIso);await page.waitForTimeout(50);
  await page.click('#mbStandardEinsetzen');await page.waitForTimeout(200);
  await page.click('#generate');await page.waitForTimeout(150);
  const heuteCode=await page.inputValue('#payload');
  const heutePayload=await page.evaluate(()=>decodeCurrentTransfer().payload);
  pruefe('Heutige Kassette trägt Vermerk',heutePayload.standardFill==='alle',JSON.stringify(heutePayload.standardFill));
  const gebucht={};
  for(const kasse of ['KASSE-01','KASSE-02']){
    const seite=await browser.newPage({viewport:{width:1280,height:900}});
    await seite.addInitScript(id=>{localStorage.setItem('kc_master_v040',JSON.stringify({registerId:id,pinLockEnabled:false}))},kasse);
    await seite.goto(`http://127.0.0.1:${PORT}/pos/index.html`);
    await seite.waitForTimeout(900);
    const r=await seite.evaluate(t=>{try{const p=applyCashPayload(t,'test-standard');return {ok:true,total:p.total}}catch(e){return {ok:false,fehler:e.message}}},heuteCode);
    gebucht[kasse]=r;await seite.close();
    pruefe(`${kasse} nimmt die Kassette mit Standard-Vermerk an`,r.ok,r.fehler||String(r.total));
  }
  pruefe('Beide Kassen zusammen = Kassettenbetrag',Math.abs((gebucht['KASSE-01'].total||0)+(gebucht['KASSE-02'].total||0)-heutePayload.total)<0.005,`${gebucht['KASSE-01'].total} + ${gebucht['KASSE-02'].total} = ${heutePayload.total}`);

  pruefe('Keine Skriptfehler auf der Seite',fehlerKonsole.length===0,fehlerKonsole.join(' | '));
  await browser.close();server.close();
  if(fehler){console.log(`\n${fehler} Fehler`);process.exit(1)}
  console.log('\nMoney Butler Standardfüllung (KC-MB-STANDARDFUELLUNG): alle Prüfungen OK');
})().catch(e=>{console.error(e);process.exit(1)});
