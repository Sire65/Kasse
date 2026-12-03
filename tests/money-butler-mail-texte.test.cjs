// KC-MB-MAIL-TEXTE (01.12.2026, Fund Hansi): Mail „Geldübergabe für Kasse KASSETTE“ zeigte „Betrag: 400“, leeres Datum/Zeitpunkt und \n als Text.
// Der Money Butler liefert jetzt fertige Texte mit; die Mail-Vorlage v2 nutzt sie. Aufruf: node tests/money-butler-mail-texte.test.cjs
const fs=require('fs'),path=require('path'),vm=require('vm');
const read=(p)=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const ok=(v,m)=>{if(!v)throw new Error(m);n++;};
const js=read('money-butler/kc-communicator-bridge.js'),html=read('money-butler/index.html');
ok(js.includes('...mailTexte(payload) // KC-MB-MAIL-TEXTE'),'Texte werden nicht mitgeschickt');
ok(/registerId:\(payload\.scope==='split'\|\|payload\.scope==='shared'\)\?'KASSETTE':payload\.registerId,\n\s+amount:Number\(payload\.total\),/.test(js),'Rohwerte (registerId, amount) müssen bleiben – PC-Manager und Finance-Bridge nutzen sie');
ok(html.includes('kc-communicator-bridge.js?build=mail-texte-20261201')&&html.includes('<span>V0.32.0</span>'),'Build/Version nicht erhöht');
// Echte Funktion im Sandkasten
const dom={handoverRegister:{textContent:'Kassette – Kasse 1 200,00 € / Kasse 2 200,00 €'}};
const ctx={window:{},document:{readyState:'complete',getElementById:(id)=>dom[id]||null,addEventListener(){}},Number,String,Object,Date,Math,Intl,Promise,console};
ctx.window=ctx;vm.createContext(ctx);vm.runInContext(js.replace(/\}\)\(window\);\s*$/,'})(this);'),ctx);
const t=ctx.KCMoneyButlerCommunicator.mailTexte({type:'opening',total:400,effectiveDate:'2026-12-01',time:'2026-12-01T18:44:00Z',scope:'split',registerId:'KASSETTE',
  looseBreakdown:{50:4,20:5,10:0,'0.5':6},coinRolls:{2:{rolls:1},1:{rolls:0}},note:'',confirmationRequested:true});
ok(t.vorgangText==='Anfangsbestand','Vorgang: '+t.vorgangText);
ok(/^400,00\s€$/.test(t.betragText),'Betrag: '+t.betragText);
ok(t.zielText==='Kassette – Kasse 1 200,00 € / Kasse 2 200,00 €','Ziel: '+t.zielText);
ok(t.datumText==='Dienstag, 01.12.2026','Datum: '+t.datumText);
ok(/^01\.12\.2026, \d\d:\d\d Uhr$/.test(t.zeitText),'Zeitpunkt: '+t.zeitText);
ok(t.stueckelungText==='4 × 50 €, 5 × 20 €, 6 × 50 ct, 1 Rolle 2 €','Stückelung: '+t.stueckelungText);
ok(t.notizText==='–'&&/^Ja/.test(t.bestaetigungText),'Notiz/Bestätigung');
// Ohne Anzeige (z. B. leere Seite): Ziel aus den Daten, nie leer
dom.handoverRegister.textContent='—';
ok(ctx.KCMoneyButlerCommunicator.mailTexte({type:'topup',total:12.5,effectiveDate:'x',scope:'register',registerId:'KASSE-01'}).zielText==='KASSE-01','Ziel-Rückfall');
// Vorlage v2: echte Zeilenumbrüche, nur Variablen, die es gibt
const sql=read('supabase/migrations/20261201_kc_mb_mail_vorlage_v2.sql');
const vars=[...sql.matchAll(/\{\{(\w+)\}\}/g)].map(m=>m[1]);
const erlaubt=new Set([...Object.keys(t),'registerId','amount','effectiveDate','transferId']);
ok(vars.length>5&&vars.every(v=>erlaubt.has(v)),'Vorlage nutzt unbekannte Variablen: '+vars.filter(v=>!erlaubt.has(v)).join(','));
ok(!/\\\\n/.test(sql),'Vorlage darf kein wörtliches \\n enthalten');
ok(sql.includes("set template_id = 'money_butler_cash_transfer_v2'")&&sql.includes('money_butler_cash_transfer_v1'),'Umschalten auf v2 mit Rückweg v1');
console.log(`OK money-butler-mail-texte: ${n} Prüfungen`);
