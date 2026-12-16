// KC Tagesabschluss-Zentrale: fertige Soll/Ist-Paare aus dem PC-Manager zentral bereitstellen.
(function(global){
  'use strict';
  const el=id=>document.getElementById(id);
  const LAST_KEY='kcm_closing_central_last_v1';

  function client(){
    if(typeof global.KCCommunicationClient!=='function')return null;
    return new global.KCCommunicationClient({
      sourceProgram:'kc-bilderrechner',
      getAccessToken:async()=>global.KCSupabase?.holeZugriffsToken?.()||null
    });
  }
  function bridge(){
    const c=client();
    return c&&typeof global.createKCFinanceBridge==='function'?global.createKCFinanceBridge(c):null;
  }
  function status(text,art=''){
    const n=el('closingCentralStatus');if(!n)return;
    n.textContent=text;n.className='tc-status'+(art?(' '+art):'');
  }
  function payloadFuer(row){
    const c=row.closing,k=row.count;
    return {
      closingId:c.closingId,
      countId:k?.countId||k?.transferId||null,
      registerName:c.registerName||null,
      operator:c.operator||null,
      createdAt:c.createdAt||null,
      periodStart:c.periodStart||null,
      periodEnd:c.periodEnd||null,
      cashIn:Number(c.cashIn||0),
      cashSales:Number(c.cashSales||0),
      cashTips:Number(c.cashTips||0),
      cashOut:Number(c.cashOut||0),
      expectedCash:Number(c.expectedCash||0),
      actualCash:Number(row.actual||0),
      difference:Number(row.diff||0),
      staffTotal:Number(c.staffTotal||0),
      staffCount:Number(c.staffCount||0),
      accountSales:Number(c.accountSales||0),
      accountBreakdown:Array.isArray(c.accountBreakdown)?c.accountBreakdown:[],
      totalSales:Number(c.totalSales||0),
      transactionCount:Number(c.transactionCount||0),
      receiptExpected:Number(c.receiptExpected||0),
      note:c.note||'',
      countNote:k?.note||'',
      countInputMode:k?.inputMode||null,
      countKind:k?.countKind||null,
      countedAt:k?.countedAt||k?.time||null,
      countBreakdown:k?.breakdown||{},
      countCoinRolls:k?.coinRolls||{},
      countMeasurements:Array.isArray(k?.measurements)?k.measurements:[],
      // KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026): Soll mit Übertrag aus einem als Irrtum gekennzeichneten Abschluss sichtbar machen
      ...(c.uebertragRein?{sollKasse:Number(c.sollKasse||0),uebertragAusIrrtum:Number(c.uebertragRein||0),uebertragAus:Array.isArray(c.uebertragAus)?c.uebertragAus:[]}:{}),
      ...(c.irrtum?{irrtum:{umfang:c.irrtum.umfang||null,betrag:Number(c.irrtum.betrag||0),grund:String(c.irrtum.grund||''),name:String(c.irrtum.name||''),zeit:c.irrtum.zeit||null},sollKasse:Number(c.sollKasse||0)}:{})
    };
  }

  async function sync(manuell=false){
    const fb=bridge();
    if(!fb){if(manuell)status('Zentraler Sync nicht bereit – Anmeldung oder Finance-Bridge fehlt.','warn');return {ok:false,count:0};}
    const rows=global.KCClosingCore?.rows?.()||[];
    // Number(null) ist 0 und damit "endlich" - ohne die null-Pruefung wuerde eine Zeile OHNE Vergleich (Nur Scheine, Kassette)
    // als Differenz 0 gemeldet (Regel 11, Fund 29.11.2026).
    const fertig=rows.filter(r=>!r.kassette&&r.count&&r.businessDate&&r.actual!==null&&r.diff!==null&&Number.isFinite(Number(r.actual))&&Number.isFinite(Number(r.diff)));
    // KC-MB-KASSETTE-NACHZAEHLUNG: eine gemeinsame Kassetten-Zaehlung wird EINMAL als Kassette gemeldet (Summe der Soll-Betraege,
    // eine Differenz) - nie als Einzeldifferenz je Kasse. Nur wenn der Vergleich vollstaendig ist (r.kassette.diff gesetzt).
    const kassetten=rows.filter(r=>r.kassette&&r.kassette.erste&&r.businessDate&&r.kassette.diff!==null&&Number.isFinite(Number(r.kassette.diff)));
    for(const r of kassetten)fertig.push({kassette:r.kassette,businessDate:r.businessDate});
    if(!fertig.length){if(manuell)status('Noch kein vollständiges Soll/Ist-Paar vorhanden.','');return {ok:true,count:0};}
    let ok=0,fehler=null;
    for(const row of fertig){
      try{
        if(row.kassette){
          const k=row.kassette;
          const resK=await fb.upsertClosingReport({
            correlationId:`KASSETTE-${row.businessDate}-${k.count.countId||k.count.transferId}`,
            registerId:'KASSETTE',
            businessDate:row.businessDate,
            expectedCash:Number(k.expected||0),
            actualCash:Number(k.actual||0),
            difference:Number(k.diff||0),
            payload:{scope:'combined',registers:k.registers.slice(),closingIds:k.registers.map(id=>k.closings[id]?.closingId||null),
              expectedByRegister:Object.fromEntries(k.registers.map(id=>[id,Number(k.closings[id]?.expectedCash||0)])),
              countId:k.count.countId||k.count.transferId||null,countKind:k.count.countKind||null,countedAt:k.count.countedAt||k.count.time||null,
              countNote:k.count.note||'',countBreakdown:k.count.breakdown||{},countCoinRolls:k.count.coinRolls||{},
              expectedCash:Number(k.expected||0),actualCash:Number(k.actual||0),difference:Number(k.diff||0)}
          });
          if(!resK?.ok)throw new Error(resK?.error||'Zentraler Kassetten-Abschluss wurde nicht bestätigt.');
          ok++;
          continue;
        }
        const c=row.closing;
        const res=await fb.upsertClosingReport({
          correlationId:c.closingId,
          registerId:c.registerId,
          businessDate:row.businessDate,
          expectedCash:Number(c.expectedCash||0),
          actualCash:Number(row.actual||0),
          difference:Number(row.diff||0),
          payload:payloadFuer(row)
        });
        if(!res?.ok)throw new Error(res?.error||'Zentraler Abschluss wurde nicht bestätigt.');
        ok++;
      }catch(e){fehler=e;}
    }
    localStorage.setItem(LAST_KEY,new Date().toISOString());
    if(fehler)status(`${ok} von ${fertig.length} Tagesabschlüssen zentral synchronisiert; Rest wird erneut versucht.`,'warn');
    else status(`${ok} vollständige(r) Tagesabschluss/Tagesabschlüsse zentral synchronisiert.`,'ok');
    return {ok:!fehler,count:ok,total:fertig.length};
  }

  el('closingCentralSync')?.addEventListener('click',()=>sync(true));
  document.querySelectorAll('[data-view="closing"]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>sync(false),400)));
  setTimeout(()=>sync(false),8000);
  global.KCTagesabschlussZentrale={sync};
})(window);
