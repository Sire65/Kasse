// 07.12.2026: Das Übernahme-Fenster an beiden Kassen zeigte "Anfangsbestand: 0,00 €", obwohl
// beim Übernehmen richtig 581,50 € gebucht wurden. Ursache: Das Fenster suchte die Kassen-ID
// nur in window.state (gibt es an der echten Kasse nicht) bzw. payload.registerId (fehlt bei
// der Geldkassette, scope=split). Das Fenster muss denselben Betrag zeigen, der gebucht wird.
const fs=require('fs');
const path=require('path');
const vm=require('vm');

const code=fs.readFileSync(path.join(__dirname,'..','pos','kc-finance-transfer-kasse.js'),'utf8');
function assert(v,msg){if(!v)throw new Error(msg);}

// Echte Aufteilung der Geldkassette vom 07.12.2026 (1.163,00 €, je Kasse 581,50 €).
function payload(){
  return {
    format:'KC_CASH_TRANSFER',type:'opening',scope:'split',transferId:'0b90dd8f-test',
    total:1163,effectiveDate:'2026-12-07',registerIds:['KASSE-01','KASSE-02'],confirmationRequested:true,
    split:{lose:{'1':15,'2':155,'5':12,'10':10,'0.5':43},rollen:{'1':3},ersteKasse:'KASSE-01'},
    looseBreakdown:{'1':30,'2':310,'5':24,'10':20,'20':0,'50':0,'100':0,'200':0,'0.1':0,'0.2':0,'0.5':86,'0.01':0,'0.02':0,'0.05':0},
    coinRolls:{'1':{rolls:6,coinsPerRoll:25,valuePerRoll:25},'2':{rolls:0,coinsPerRoll:25,valuePerRoll:50}}
  };
}

async function fensterText(registerId){
  const store=new Map([['kc_master_v040',JSON.stringify({registerId})]]);
  const elements=new Map();
  const document={
    documentElement:{appendChild(el){elements.set(el.id,el);}},
    getElementById(id){return elements.get(id)||null;},
    createElement(){return {id:'',style:{},querySelectorAll:()=>[],set innerHTML(v){this._html=v;},get innerHTML(){return this._html||'';}};}
  };
  // getElementById für die Knöpfe liefert ein Dummy mit addEventListener.
  const getById=document.getElementById;
  document.getElementById=id=>getById(id)||(/^kcFinanceTransfer(Spaeter|Uebernehmen)$/.test(id)?{addEventListener(){}}:null);
  const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))};
  const transferId='money-butler-cash-0b90dd8f-test#'+registerId;
  const window={KCSyncConnection:{buildUrl:p=>p}}; // bewusst KEIN window.state - wie an der echten Kasse
  const fetch=async(url)=>{
    if(url==='/kc-sync-finance-transfer')return {ok:true,json:async()=>({pending:{transferId,payload:payload()}})};
    throw new Error('Unerwartete URL '+url);
  };
  const context={window,document,localStorage,fetch,console,setInterval:()=>0,setTimeout:()=>0,AbortSignal,Date,
    localBusinessDate:()=> '2026-12-07',safeArray:k=>JSON.parse(localStorage.getItem(k)||'[]'),setSystemHint:()=>{}};
  vm.createContext(context);
  vm.runInContext(code,context,{filename:'kc-finance-transfer-kasse.js'});
  await window.KCFinanceTransferKasse.pruefeAufUebergabe();
  const overlay=elements.get('kcFinanceTransferOverlay');
  assert(overlay,'Übernahme-Fenster wurde an '+registerId+' nicht angezeigt');
  return overlay.innerHTML.replace(/ /g,' ');
}

(async()=>{
  for(const kasse of ['KASSE-01','KASSE-02']){
    const html=await fensterText(kasse);
    assert(!html.includes('0,00 €'),kasse+': Fenster zeigt 0,00 €');
    assert(html.includes('581,50 €'),kasse+': Fenster muss 581,50 € zeigen');
    assert(html.includes('Für: <strong>'+kasse+'</strong>'),kasse+': Fenster muss die eigene Kasse nennen');
  }
  console.log('Übernahme-Fenster zeigt an beiden Kassen den richtigen Anteil (581,50 €): OK');
})().catch(e=>{console.error(e);process.exit(1);});
