(function(global){
  'use strict';

  const SOURCE='kc-money-butler';
  const el=(id)=>document.getElementById(id);

  async function tokenLesen(){
    return String(await global.KCMoneyButlerAuth?.getAccessToken?.()||'').trim();
  }
  function payloadLesen(){
    const text=String(document.getElementById('payload')?.value||'').trim();
    const prefix=text.startsWith('KCASH1:')?'KCASH1:':text.startsWith('KCOUNT1:')?'KCOUNT1:':null;
    if(!prefix)throw new Error('Zuerst eine Bargeldübergabe oder Zählung erzeugen.');
    const payload=JSON.parse(decodeURIComponent(escape(atob(text.slice(prefix.length)))));
    if(payload?.format==='KC_CASH_TRANSFER'){
      if(!payload.transferId)throw new Error('Transfer-ID fehlt.');
      if(!Number.isFinite(Number(payload.total))||Number(payload.total)<=0)throw new Error('Ungültiger Übergabebetrag.');
      return {text,payload,kind:'transfer'};
    }
    if(payload?.format==='KC_CASH_COUNT'){
      if(!payload.countId)throw new Error('Zählungs-ID fehlt.');
      if(!payload.registerId)throw new Error('Kasse der Zählung fehlt.');
      if(!payload.effectiveDate)throw new Error('Geschäftstag der Zählung fehlt.');
      if(!Number.isFinite(Number(payload.total))||Number(payload.total)<0)throw new Error('Ungültiger Zählbetrag.');
      return {text,payload,kind:'count'};
    }
    throw new Error('Der erzeugte Datensatz ist weder Bargeldübergabe noch Zählung.');
  }
  function dateiname(payload){
    const ziel=payload.scope==='split'?'KASSETTE':(payload.registerId||'KASSE');
    const typ=payload.format==='KC_CASH_COUNT'?(payload.countKind==='late'?'nachzaehlung':'zaehlung'):(payload.type||'transfer');
    // Endung .txt: der Anhang-Dienst nimmt nur bekannte Dateitypen an (sonst ATTACHMENT_TYPE_NOT_ALLOWED).
    // Der Inhalt bleibt der KCASH1-/KCOUNT1-Text; der PC-Manager liest die Uebergabe ohnehin aus den Daten, nicht aus dem Dateinamen.
    return `${ziel}_${typ}_${payload.effectiveDate||'datum'}.kccash.txt`;
  }
  let letzterFehler=null;

  // KC-MB-MAIL-TEXTE (01.12.2026, Fund Hansi: Mail „Geldübergabe für Kasse KASSETTE“ zeigte „Betrag: 400“, leeres Datum/Zeitpunkt und \n als Text):
  // Die Mail-Vorlage im Versanddienst kann nicht formatieren. Darum liefert der Money Butler die fertigen, lesbaren Texte mit (zusätzlich zu den
  // bisherigen Rohwerten, die PC-Manager und Finance-Bridge weiter benutzen). Vorlage: money_butler_cash_transfer_v2 (Variablen *Text).
  const VORGANG={opening:'Anfangsbestand',topup:'Nachfüllung',count:'Zählung'};
  const eur=(n)=>Number(n||0).toLocaleString('de-DE',{style:'currency',currency:'EUR'});
  const tag=(iso)=>{const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return '';const d=new Date(+m[1],+m[2]-1,+m[3]);return d.toLocaleDateString('de-DE',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'})};
  const wert=(w)=>Number(w)>=1?`${Number(w).toLocaleString('de-DE')} €`:`${Math.round(Number(w)*100)} ct`;
  function mailTexte(payload){
    const lose=Object.entries(payload.looseBreakdown||{}).filter(([,n])=>Number(n)>0).sort((a,b)=>b[0]-a[0]).map(([w,n])=>`${n} × ${wert(w)}`);
    const rollen=Object.entries(payload.coinRolls||{}).filter(([,r])=>Number(r?.rolls)>0).sort((a,b)=>b[0]-a[0]).map(([w,r])=>`${r.rolls} ${Number(r.rolls)===1?'Rolle':'Rollen'} ${wert(w)}`);
    const ziel=String(el('handoverRegister')?.textContent||'').trim();
    const zeit=new Date(payload.time||Date.now());
    return {
      vorgangText:VORGANG[payload.type]||'Geldübergabe',
      betragText:eur(payload.total),
      zielText:ziel&&ziel!=='—'?ziel:(payload.scope==='split'?'Geldkassette (auf beide Laden aufgeteilt)':String(payload.registerId||'')),
      datumText:tag(payload.effectiveDate),
      zeitText:Number.isNaN(zeit.getTime())?'':zeit.toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})+' Uhr',
      stueckelungText:[...lose,...rollen].join(', ')||'–',
      notizText:String(payload.note||'').trim()||'–',
      bestaetigungText:payload.confirmationRequested===true?'Ja – die Kasse muss den Eingang bestätigen.':'Nein'
    };
  }
  async function ausfuehren(){
    const status=el('commSendStatus');
    letzterFehler=null;
    try{
      const token=await tokenLesen();
      if(!token)throw new Error('Bitte zuerst im Money Butler anmelden.');
      if(typeof global.KCCommunicationClient!=='function')throw new Error('KC Communication Client konnte nicht geladen werden.');
      const {text,payload,kind}=payloadLesen();
      status.textContent=kind==='count'
        ?'Zählung wird über KC Communicator an den PC-Manager gesendet …'
        :'Wird über KC Communicator an den PC-Manager gesendet …';
      const client=new global.KCCommunicationClient({
        sourceProgram:SOURCE,
        getAccessToken:async()=>token,
        defaultTestOnly:false
      });
      const file=new File([text],dateiname(payload),{type:'text/plain'});
      const uploaded=await client.uploadAttachment(file,{expiresInHours:168});
      if(!uploaded?.id)throw new Error('KC Communicator hat den Anhang nicht bestätigt.');

      if(kind==='count'){
        const result=await client._request('kc-finance-bridge',{
          action:'cash_count_create',
          sourceProgram:SOURCE,
          correlationId:payload.countId,
          countId:payload.countId,
          registerId:payload.registerId,
          businessDate:payload.effectiveDate,
          actualCash:Number(payload.total),
          countedAt:payload.countedAt||payload.time,
          countKind:payload.countKind||'same-day',
          attachmentIds:[uploaded.id],
          payload
        });
        // KC-MB-KASSETTE-NACHZAEHLUNG: gemeinsame Zaehlung beider Kassen klar benennen (registerId ist dann KASSETTE).
        const gemeinsam=payload.scope==='combined'?` · Kassette gemeinsam (${Array.from(payload.registers||[]).join(' + ')})`:'';
        status.textContent=`${payload.countKind==='late'?'Nachzählung':'Abendzählung'} gesendet: ${Number(payload.total).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}${gemeinsam} · Abschluss vom ${payload.effectiveDate} → PC-Manager. Es wird keine neue Geldbewegung erzeugt.`;
        return result;
      }

      const targetRegisterIds=(payload.scope==='split'||payload.scope==='shared')
        ?Array.from(payload.registerIds||[])
        :[payload.registerId].filter(Boolean);
      const result=await client.emitEvent('cash_transfer_ready',{
        recipients:[],
        variables:{
          registerId:(payload.scope==='split'||payload.scope==='shared')?'KASSETTE':payload.registerId,
          amount:Number(payload.total),
          transferId:payload.transferId,
          transferType:payload.type,
          effectiveDate:payload.effectiveDate,
          scope:payload.scope||'register',
          targetRegisterIds,
          fileName:file.name,
          cashPayload:payload,
          confirmationRequested:payload.confirmationRequested===true,
          handoverRoute:'money-butler->kc-communicator->pc-manager',
          ...mailTexte(payload) // KC-MB-MAIL-TEXTE
        },
        attachmentIds:[uploaded.id],
        priority:'high',
        testOnly:false,
        correlationId:`money-butler-cash-${payload.transferId}`
      });
      status.textContent=`Gesendet: ${Number(payload.total).toLocaleString('de-DE',{style:'currency',currency:'EUR'})} · KC Communicator → PC-Manager. Die Kassen erhalten den Betrag erst nach Weitergabe durch den PC-Manager.`;
      return result;
    }catch(err){
      // KC-MB-ERGEBNISFENSTER: den echten Fehler (mit code/status) aufheben, damit das Fehlerfenster ihn deuten kann.
      letzterFehler=err;
      status.textContent='Nicht gesendet: '+(err?.message||String(err));
      return null;
    }
  }

  let sendPromise=null;
  function senden(){
    if(sendPromise)return sendPromise;
    const button=el('commSend');if(button)button.disabled=true;
    sendPromise=ausfuehren().finally(()=>{sendPromise=null;if(button)button.disabled=false;});return sendPromise;
  }

  function init(){
    el('commSend')?.addEventListener('click',senden);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();

  global.KCMoneyButlerCommunicator={senden,tokenLesen,payloadLesen,mailTexte,letzterFehler:()=>letzterFehler};
})(window);
