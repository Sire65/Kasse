const fs=require('fs');
const path=require('path');
const vm=require('vm');

const code=fs.readFileSync(path.join(__dirname,'..','pc-manager','kc-cash-confirmation-notifier.js'),'utf8');
function assert(v,msg){if(!v)throw new Error(msg);}

(async()=>{
  const store=new Map();
  store.set('kcm_sync',JSON.stringify({token:'TESTTOKEN'}));
  const localStorage={
    getItem:k=>store.has(k)?store.get(k):null,
    setItem:(k,v)=>store.set(k,String(v)),
    removeItem:k=>store.delete(k)
  };

  const jetzt=new Date().toISOString();
  const event={
    eventId:'evt-cash-1',transferId:'T-100',registerId:'KASSE-01',amount:12.34,
    businessDate:'2026-09-20',confirmedAt:jetzt,
    receivedAt:jetzt,confirmationRequested:true
  };

  let fetchCount=0;
  const fetch=async()=>({ok:true,json:async()=>({bestaetigungen:[event]})});
  let sends=0;
  class Client{
    async emitEvent(type,body){
      sends++;
      assert(type==='cash_transfer_confirmed','Falscher Push-Ereignistyp');
      assert(body.variables.amount===12.34,'Falscher Push-Betrag');
      if(sends===1)throw new Error('simulierter Push-Ausfall');
      return {ok:true};
    }
  }
  const window={KCCommunicationClient:Client};
  const context={window,localStorage,fetch,AbortSignal,Date,console,setInterval:()=>0,setTimeout:()=>0};
  vm.createContext(context);
  vm.runInContext(code,context,{filename:'kc-cash-confirmation-notifier.js'});

  await window.KCCashConfirmationPush.pruefe();
  assert(sends===1,'Erster Push-Versuch fehlt');
  assert(!JSON.parse(store.get('kcm_cash_confirmation_push_sent_v1')||'[]').includes(event.eventId),'Fehlgeschlagener Push darf nicht als gesendet markiert werden');

  await window.KCCashConfirmationPush.pruefe();
  assert(sends===2,'Push wurde nach Fehler nicht erneut versucht');
  assert(JSON.parse(store.get('kcm_cash_confirmation_push_sent_v1')||'[]').includes(event.eventId),'Erfolgreicher Push wurde nicht als gesendet markiert');

  await window.KCCashConfirmationPush.pruefe();
  assert(sends===2,'Derselbe Push wurde doppelt gesendet');

  // KC-WECHSELGELD-PUSH-EINMAL: frischer Browser (leere Merkliste) mit alten und einer neuen Bestätigung
  const vor=(std)=>new Date(Date.now()-std*3600000).toISOString();
  const neuerBrowser=(liste,emit)=>{
    const s2=new Map([['kcm_sync',JSON.stringify({token:'TESTTOKEN'})]]);
    const ls={getItem:k=>s2.has(k)?s2.get(k):null,setItem:(k,v)=>s2.set(k,String(v)),removeItem:k=>s2.delete(k)};
    const w={KCCommunicationClient:class{emitEvent(t,b){return emit(b);}}};
    const c={window:w,localStorage:ls,fetch:async()=>({ok:true,json:async()=>({bestaetigungen:liste})}),AbortSignal,Date,console,setInterval:()=>0,setTimeout:()=>0};
    vm.createContext(c);vm.runInContext(code,c);
    return {api:w.KCCashConfirmationPush,s2};
  };
  const b=(id,std)=>({...event,eventId:id,transferId:id,receivedAt:vor(std),confirmedAt:vor(std)});
  let ids=[];
  let n=neuerBrowser([b('alt1',360),b('alt2',25),b('neu',1)],async(x)=>{ids.push(x.variables.transferId);return {ok:true};});
  await n.api.pruefe();
  assert(ids.join()==='neu','Frischer Browser darf nur neue Bestätigungen melden, war: '+ids.join());
  assert(JSON.parse(n.s2.get('kcm_cash_confirmation_push_sent_v1')).length===3,'Alte Bestätigungen müssen als erledigt gemerkt sein');

  // spät eingegangen (Kasse war offline): zählt ab Eingang beim Kassen-PC
  ids=[];
  n=neuerBrowser([{...b('spaet',1),confirmedAt:vor(48)}],async(x)=>{ids.push(x.variables.transferId);return {ok:true};});
  await n.api.pruefe();
  assert(ids.length===1,'Verspätet eingegangene Bestätigung muss gemeldet werden');

  // zwei Takte gleichzeitig: nur ein Versand; feste Kennung für den Doppelschutz im Communicator
  const kennungen=[];let frei;const warte=new Promise(r=>{frei=r;});
  n=neuerBrowser([b('langsam',1)],async(x)=>{kennungen.push(x.correlationId);await warte;return {ok:true};});
  const erster=n.api.pruefe();await n.api.pruefe();frei();await erster;
  assert(kennungen.length===1,'Überlappende Takte haben doppelt gesendet');
  assert(kennungen[0]==='cash-confirmed-langsam-KASSE-01','Kennung muss je Übergabe und Kasse fest sein');

  console.log('Cash confirmation push: fail once -> retry -> exactly once successful delivery: OK');
})().catch(e=>{console.error(e);process.exit(1);});
