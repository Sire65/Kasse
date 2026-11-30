// KC-MB-TAGESSTATISTIK (30.11.2026) - Serverseite
// Edge Function kc-finance-bridge, Aktion market_protocol_list: zusätzlich lesbar für die Money-Butler-Rollen admin und
// manager (Kassenwart). Vertretung (operator) und Unbekannte nicht. Nur Kern-Admins erhalten technische Flussdaten.
// Alle anderen Aktionen bleiben unverändert (Kern-Admin-Pflicht).
// Der echte Funktionscode läuft hier in Node mit nachgestellter Datenbank - ohne Netz, ohne echte Daten.
// Aufruf: node tests/kc-finance-bridge-tagesstatistik.test.cjs
const fs=require('fs'),path=require('path'),vm=require('vm');
const {stripTypeScriptTypes}=require('node:module');
let n=0;const ok=(v,msg)=>{if(!v)throw new Error(msg);n++;};

const quelle=fs.readFileSync(path.join(__dirname,'..','supabase/functions/kc-finance-bridge/index.ts'),'utf8');
ok(quelle.includes("if(!kernAdmin&&!['admin','manager'].includes(String(mbRole||'')))return json({error:'FORBIDDEN'},403);"),'Rollenprüfung market_protocol_list fehlt');
// Alle anderen Lese-/Schreibaktionen bleiben Kern-Admin-pflichtig
for(const a of ['cash_transfer_list','cash_transfer_mark','cash_count_list','cash_count_mark','closing_report_upsert','closing_report_list','market_start_preview','market_start_reset','closing_report_mark_imported']){
  const i=quelle.indexOf(`if(action==='${a}'){`);
  ok(i>0&&quelle.slice(i,i+120).includes("if(!adminRole(link))return json({error:'FORBIDDEN'},403);"),a+': Kern-Admin-Pflicht verändert');
}

// --- Funktion laden: Import und Deno durch Attrappen ersetzen ---------------------------------------------------------
function lade(db){
  const js=stripTypeScriptTypes(quelle.replace(/^import \{ createClient \} from 'npm:@supabase\/supabase-js@2';/m,'const createClient=globalThis.__createClient;'));
  let handler=null;
  const ctx={Response,JSON,String,Number,Math,Array,Object,Promise,Date,crypto:globalThis.crypto,console,
    Deno:{env:{get:()=>'x'},serve:(h)=>{handler=h;}},__createClient:()=>db};
  ctx.globalThis=ctx;vm.createContext(ctx);vm.runInContext(js,ctx);
  return handler;
}
// Nachgestellte Datenbank: kennt Benutzer, Verknüpfung, App-Zugang und die drei Kassentabellen + Flussdaten.
function fakeDb({coreRole,mbAccess}){
  const tabellen={
    kc_core_user_links:[{org_id:'org1',person_id:'p1',core_role:coreRole,active:true,user_id:'u1'}],
    kc_core_app_access:mbAccess?[{org_id:'org1',person_id:'p1',app_id:'KC_MONEY_BUTLER',access_role:mbAccess,active:true}]:[],
    kc_finance_cash_transfers:[{id:1,org_id:'org1',business_date:'2026-12-04',register_id:'KASSE-01',amount:150,created_at:'2026-12-04T10:00:00Z',payload:{}}],
    kc_finance_cash_counts:[{id:2,org_id:'org1',business_date:'2026-12-04',register_id:'KASSE-01',actual_cash:480,counted_at:'2026-12-04T22:00:00Z',payload:{}}],
    kc_finance_closing_reports:[{id:3,org_id:'org1',business_date:'2026-12-04',register_id:'KASSE-01',expected_cash:482,actual_cash:480,difference:-2,created_at:'2026-12-04T22:30:00Z',payload:{}}],
    kicc_program_flow_events:[{id:9,measured_at:'2026-12-04T12:00:00Z',event_count:1,byte_count:10}],
  };
  const abfragen=[];
  function q(name){
    let rows=(tabellen[name]||[]).slice();
    const api={
      select(){return api},order(){return api},limit(){return api},in(){return api},is(){return api},
      eq(k,v){rows=rows.filter(r=>!(k in r)||String(r[k])===String(v));return api},
      gte(k,v){rows=rows.filter(r=>String(r[k])>=String(v));return api},
      lte(k,v){rows=rows.filter(r=>String(r[k])<=String(v));return api},
      maybeSingle(){return Promise.resolve({data:rows[0]||null,error:null})},
      then(res,rej){return Promise.resolve({data:rows,error:null}).then(res,rej)},
    };
    return api;
  }
  return {abfragen,auth:{getUser:async(t)=>({data:t==='gut'?{user:{id:'u1'}}:{user:null}})},from(name){abfragen.push(name);return q(name)}};
}
async function rufe(rolle,body,token='gut'){
  const db=fakeDb(rolle),h=lade(db);
  const antwort=await h(new Request('http://x/',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)}));
  return {status:antwort.status,daten:await antwort.json(),abfragen:db.abfragen};
}

(async()=>{
  const prot={action:'market_protocol_list',from:'2026-12-01',to:'2026-12-31'};
  // Kern-Admin: unverändert, inklusive Flussdaten
  let r=await rufe({coreRole:'admin'},prot);
  ok(r.status===200&&r.daten.ok&&r.daten.totals.flows===1&&r.daten.events.some(e=>e.kind==='flow'),'Kern-Admin muss wie bisher alles inklusive Flussdaten bekommen: '+JSON.stringify(r.daten.totals));
  ok(r.daten.totals.transfers===1&&r.daten.totals.counts===1&&r.daten.totals.closings===1,'Kassendaten fehlen beim Kern-Admin');
  // Kassenwart (Money-Butler-Rolle manager), kein Kern-Admin: Kassendaten ja, Flussdaten nein (gar nicht abgefragt)
  r=await rufe({coreRole:'member',mbAccess:'manager'},prot);
  ok(r.status===200&&r.daten.ok,'Kassenwart muss lesen dürfen: '+r.status+' '+JSON.stringify(r.daten));
  ok(r.daten.totals.transfers===1&&r.daten.totals.counts===1&&r.daten.totals.closings===1,'Kassenwart bekommt nicht alle Kassendaten');
  ok(r.daten.totals.flows===0&&!r.daten.events.some(e=>e.kind==='flow')&&!r.abfragen.includes('kicc_program_flow_events'),'Kassenwart darf keine Flussdaten bekommen');
  // Money-Butler-Admin ohne Kern-Admin
  r=await rufe({coreRole:'member',mbAccess:'admin'},prot);
  ok(r.status===200&&r.daten.totals.flows===0,'Money-Butler-Admin muss lesen dürfen, ohne Flussdaten');
  // Vertretung und ohne Zugang: abgelehnt
  r=await rufe({coreRole:'member',mbAccess:'operator'},prot);
  ok(r.status===403&&r.daten.error==='FORBIDDEN','Vertretung darf nicht lesen');
  r=await rufe({coreRole:'member'},prot);
  ok(r.status===403,'ohne Money-Butler-Zugang darf niemand lesen');
  r=await rufe({coreRole:'member',mbAccess:'manager'},prot,'schlecht');
  ok(r.status===401,'ungültige Anmeldung muss 401 ergeben');
  // Kassenwart bleibt für alle anderen Listen/Schreibaktionen gesperrt
  for(const action of ['cash_transfer_list','cash_count_list','closing_report_list','market_start_preview','market_start_reset']){
    r=await rufe({coreRole:'member',mbAccess:'manager'},{action});
    ok(r.status===403,`Kassenwart darf ${action} nicht: ${r.status}`);
  }
  console.log(`OK kc-finance-bridge-tagesstatistik: ${n} Prüfungen`);
})().catch(e=>{console.error('FEHLER:',e.message);process.exit(1);});
