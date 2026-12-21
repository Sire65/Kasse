import { createClient } from 'npm:@supabase/supabase-js@2';

const cors={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST,OPTIONS'
};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const URL=Deno.env.get('SUPABASE_URL')||'';
const SERVICE=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const db=()=>createClient(URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
const safe=(v:any,max=240)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max);
const money=(v:any)=>{const n=Number(String(v??'').replace(',','.').replace(/[^0-9.-]/g,''));return Number.isFinite(n)?Math.round(n*100)/100:null};

async function auth(req:Request,admin:any){
  const token=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!token)return null;
  const {data:u}=await admin.auth.getUser(token);
  if(!u?.user)return null;
  const {data:links}=await admin.from('kc_core_user_links').select('org_id,person_id,core_role,active').eq('user_id',u.user.id).eq('active',true).limit(5);
  if(!links?.length)return null;
  return {user:u.user,links};
}
function chooseLink(links:any[],orgId:string|null){
  if(orgId)return links.find((x:any)=>String(x.org_id)===orgId)||null;
  return links.length===1?links[0]:null;
}
function adminRole(link:any){return !!link&&['admin','superadmin'].includes(String(link.core_role));}
async function moneyButlerRole(client:any,link:any){
  if(!link)return null;
  if(adminRole(link))return 'admin';
  const {data:access}=await client.from('kc_core_app_access').select('access_role,active')
    .eq('org_id',link.org_id).eq('person_id',link.person_id)
    .eq('app_id','KC_MONEY_BUTLER').eq('active',true).maybeSingle();
  const role=String(access?.access_role||'');
  return ['admin','manager','operator'].includes(role)?role:null;
}

// KC-F-M15 (21.12.2026, Prüfung fünf): Geld-Datensätze werden über correlation_id nie mehr still überschrieben.
// Vorher: upsert(onConflict correlation_id) – eine schon weitergegebene Übergabe sprang auf pending_manager zurück,
// ein schon in die Verwaltung übernommener Abschluss ließ sich nachträglich ändern, und die ID einer anderen
// Organisation wäre mit überschrieben worden. Jetzt gilt für alle drei Schreibwege:
//  - ID gehört einer anderen Organisation → 409 CORRELATION_ID_CONFLICT, nichts geschrieben;
//  - gleicher Inhalt (Wiederholung) → idempotent, Antwort mit dem bestehenden Datensatz, Status bleibt;
//  - geänderter Inhalt nur, solange noch nicht verarbeitet (wie bisher korrigierbar), sonst 409;
//  - Status- und Verarbeitungsfelder werden nie zurückgesetzt.
const gleicherInhalt=(alt:any,neu:any,text:string[],betrag:string[])=>
  text.every((f)=>String(alt?.[f]??'')===String(neu?.[f]??''))&&betrag.every((f)=>money(alt?.[f])===money(neu?.[f]));
async function bestehend(client:any,tabelle:string,correlationId:string){
  const {data,error}=await client.from(tabelle).select('*').eq('correlation_id',correlationId).maybeSingle();
  return {alt:data||null,fehler:error||null};
}
const doppelt=(error:any)=>String(error?.code||'')==='23505'||/duplicate key/i.test(String(error?.message||''));

Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return json({error:'POST_REQUIRED'},405);
  const client=db();
  const a=await auth(req,client);
  if(!a)return json({error:'UNAUTHORIZED'},401);
  let body:any={};
  try{body=await req.json()}catch{return json({error:'INVALID_JSON'},400)}
  const action=safe(body.action,80);
  const orgId=safe(body.orgId,120)||null;
  const link=chooseLink(a.links,orgId);
  if(!link)return json({error:'ORG_ID_REQUIRED_OR_INVALID'},400);
  const org=String(link.org_id);
  const mbRole=await moneyButlerRole(client,link);

  if(action==='cash_transfer_create'){
    if(!mbRole)return json({error:'MONEY_BUTLER_FORBIDDEN'},403);
    const source=safe(body.sourceProgram||'kc-money-butler',120);
    if(source!=='kc-money-butler')return json({error:'SOURCE_PROGRAM_NOT_ALLOWED'},403);
    const {data:program}=await client.from('kc_communication_programs').select('status,permissions').eq('id','kc-money-butler').maybeSingle();
    if(!program||program.status!=='active'||program.permissions?.canSend!==true)return json({error:'SOURCE_PROGRAM_NOT_ENABLED'},423);
    const registerId=safe(body.registerId,120),amount=money(body.amount),correlationId=safe(body.correlationId||`money-${crypto.randomUUID()}`,180);
    if(!registerId||amount===null||amount<0)return json({error:'REGISTER_ID_AND_AMOUNT_REQUIRED'},400);
    const businessDate=safe(body.businessDate||body.date,20)||null;
    const row={org_id:org,correlation_id:correlationId,register_id:registerId,amount,business_date:businessDate||null,source_program:'kc-money-butler',status:'pending_manager',payload:body.variables&&typeof body.variables==='object'?body.variables:{}};
    const {alt,fehler}=await bestehend(client,'kc_finance_cash_transfers',correlationId);
    if(fehler)return json({error:'CASH_TRANSFER_SAVE_FAILED',detail:fehler.message},500);
    if(alt){
      if(String(alt.org_id)!==org)return json({error:'CORRELATION_ID_CONFLICT'},409);
      if(gleicherInhalt(alt,row,['register_id','business_date'],['amount']))return json({ok:true,transfer:alt,unchanged:true});
      if(alt.status!=='pending_manager')return json({error:'CASH_TRANSFER_ALREADY_PROCESSED',status:alt.status},409);
      const {status:_status,org_id:_org,correlation_id:_cid,...inhalt}=row;
      const {data,error}=await client.from('kc_finance_cash_transfers').update(inhalt)
        .eq('id',alt.id).eq('org_id',org).eq('status','pending_manager').select('*').maybeSingle();
      if(error)return json({error:'CASH_TRANSFER_SAVE_FAILED',detail:error.message},500);
      if(!data)return json({error:'CASH_TRANSFER_ALREADY_PROCESSED'},409);
      return json({ok:true,transfer:data});
    }
    const {data,error}=await client.from('kc_finance_cash_transfers').insert(row).select('*').single();
    if(error)return doppelt(error)?json({error:'CORRELATION_ID_CONFLICT'},409):json({error:'CASH_TRANSFER_SAVE_FAILED',detail:error.message},500);
    return json({ok:true,transfer:data});
  }

  if(action==='cash_transfer_list'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const statuses=Array.isArray(body.statuses)?body.statuses.map((x:any)=>safe(x,40)).filter(Boolean):[];
    let q=client.from('kc_finance_cash_transfers').select('*').eq('org_id',org).order('created_at',{ascending:true}).limit(Math.min(Math.max(Number(body.limit)||100,1),500));
    if(statuses.length)q=q.in('status',statuses);
    const {data,error}=await q;
    return error?json({error:error.message},400):json({ok:true,items:data||[]});
  }

  if(action==='cash_transfer_mark'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const id=safe(body.id,80),status=safe(body.status,40);
    // KC-FINANCE-UEBERGABE-ERLEDIGT (05.12.2026): Der PC-Manager hakt eine offene Uebergabe von einem VORTAG als
    // erledigt ab (z. B. per QR an der Kasse gebucht). Kein Loeschen: der Eintrag bleibt fuer Tagesstatistik und
    // Nachweis, mit Zeitpunkt und Person. Nur offene Eintraege (nicht von der Kasse bestaetigt), nie heutige.
    if(id&&status==='manager_closed'){
      const heute=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'});
      const {data,error}=await client.from('kc_finance_cash_transfers')
        .update({status,manager_closed_at:new Date().toISOString(),manager_closed_by:String(a.user.id)})
        .eq('id',id).eq('org_id',org).in('status',['pending_manager','manager_received']).lt('business_date',heute)
        .select('*').maybeSingle();
      if(error)return json({error:'TRANSFER_CLOSE_FAILED',detail:error.message},500);
      if(!data)return json({error:'TRANSFER_NOT_CLOSABLE'},409);
      return json({ok:true,transfer:data});
    }
    if(!id||!['manager_received','handed_to_register'].includes(status))return json({error:'INVALID_STATUS'},400);
    const patch:any={status};
    if(status==='manager_received')patch.manager_received_at=new Date().toISOString();
    if(status==='handed_to_register')patch.handed_to_register_at=new Date().toISOString();
    const {data,error}=await client.from('kc_finance_cash_transfers').update(patch).eq('id',id).eq('org_id',org).select('*').maybeSingle();
    if(error||!data)return json({error:'TRANSFER_NOT_FOUND'},404);
    return json({ok:true,transfer:data});
  }

  if(action==='cash_measure_settings_get'){
    if(!mbRole)return json({error:'MONEY_BUTLER_FORBIDDEN'},403);
    const {data,error}=await client.from('kc_finance_cash_measure_settings').select('settings,updated_at,updated_by').eq('org_id',org).maybeSingle();
    if(error)return json({error:'CASH_MEASURE_SETTINGS_READ_FAILED',detail:error.message},500);
    return json({ok:true,settings:data?.settings||null,updatedAt:data?.updated_at||null,updatedBy:data?.updated_by||null});
  }

  if(action==='cash_measure_settings_upsert'){
    const source=safe(body.sourceProgram||'',120);
    const {data:program}=source?await client.from('kc_communication_programs').select('status,permissions').eq('id',source).maybeSingle():{data:null};
    const allowed=!!mbRole&&(adminRole(link)||(source==='kc-money-butler'&&program?.status==='active'&&program?.permissions?.canSend===true));
    if(!allowed)return json({error:'FORBIDDEN'},403);
    const settings=body.settings&&typeof body.settings==='object'?body.settings:null;
    if(!settings||!Array.isArray(settings.coins)||!Array.isArray(settings.rolls)||!Array.isArray(settings.notes))
      return json({error:'CASH_MEASURE_SETTINGS_INVALID'},400);
    const row={org_id:org,settings,updated_at:new Date().toISOString(),updated_by:String(a.user.id)};
    const {data,error}=await client.from('kc_finance_cash_measure_settings').upsert(row,{onConflict:'org_id'}).select('*').single();
    if(error)return json({error:'CASH_MEASURE_SETTINGS_SAVE_FAILED',detail:error.message},500);
    return json({ok:true,settings:data.settings,updatedAt:data.updated_at});
  }

  if(action==='cash_count_create'){
    if(!mbRole)return json({error:'MONEY_BUTLER_FORBIDDEN'},403);
    const source=safe(body.sourceProgram||'kc-money-butler',120);
    if(source!=='kc-money-butler')return json({error:'SOURCE_PROGRAM_NOT_ALLOWED'},403);
    const {data:program}=await client.from('kc_communication_programs').select('status,permissions').eq('id','kc-money-butler').maybeSingle();
    if(!program||program.status!=='active'||program.permissions?.canSend!==true)return json({error:'SOURCE_PROGRAM_NOT_ENABLED'},423);
    const correlationId=safe(body.correlationId||body.countId,180);
    const countId=safe(body.countId||body.correlationId,180);
    const registerId=safe(body.registerId,120);
    const businessDate=safe(body.businessDate,20)||null;
    const actualCash=money(body.actualCash);
    const countedAt=safe(body.countedAt,80)||new Date().toISOString();
    const countKind=safe(body.countKind||'same-day',40);
    if(!correlationId||!countId||!registerId||!businessDate||actualCash===null||actualCash<0)
      return json({error:'CASH_COUNT_FIELDS_REQUIRED'},400);
    const payload=body.payload&&typeof body.payload==='object'?body.payload:{};
    const attachmentIds=Array.isArray(body.attachmentIds)?body.attachmentIds.map((x:any)=>safe(x,120)).filter(Boolean).slice(0,10):[];
    const row={
      org_id:org,correlation_id:correlationId,count_id:countId,register_id:registerId,
      business_date:businessDate,actual_cash:actualCash,counted_at:countedAt,count_kind:countKind,
      attachment_ids:attachmentIds,payload,source_program:'kc-money-butler'
    };
    const {alt,fehler}=await bestehend(client,'kc_finance_cash_counts',correlationId);
    if(fehler)return json({error:'CASH_COUNT_SAVE_FAILED',detail:fehler.message},500);
    if(alt){
      if(String(alt.org_id)!==org)return json({error:'CORRELATION_ID_CONFLICT'},409);
      if(gleicherInhalt(alt,row,['count_id','register_id','business_date'],['actual_cash']))return json({ok:true,count:alt,unchanged:true});
      if(alt.status==='manager_received'||alt.manager_received_at)return json({error:'CASH_COUNT_ALREADY_PROCESSED',status:alt.status||null},409);
      const {org_id:_org,correlation_id:_cid,...inhalt}=row;
      const {data,error}=await client.from('kc_finance_cash_counts').update(inhalt)
        .eq('id',alt.id).eq('org_id',org).is('manager_received_at',null).select('*').maybeSingle();
      if(error)return json({error:'CASH_COUNT_SAVE_FAILED',detail:error.message},500);
      if(!data)return json({error:'CASH_COUNT_ALREADY_PROCESSED'},409);
      return json({ok:true,count:data});
    }
    const {data,error}=await client.from('kc_finance_cash_counts').insert(row).select('*').single();
    if(error)return doppelt(error)?json({error:'CORRELATION_ID_CONFLICT'},409):json({error:'CASH_COUNT_SAVE_FAILED',detail:error.message},500);
    return json({ok:true,count:data});
  }

  if(action==='cash_count_list'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const statuses=Array.isArray(body.statuses)?body.statuses.map((x:any)=>safe(x,40)).filter(Boolean):[];
    let q=client.from('kc_finance_cash_counts').select('*').eq('org_id',org).order('created_at',{ascending:true}).limit(Math.min(Math.max(Number(body.limit)||100,1),500));
    if(statuses.length)q=q.in('status',statuses);
    const {data,error}=await q;
    return error?json({error:error.message},400):json({ok:true,items:data||[]});
  }

  if(action==='cash_count_mark'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const id=safe(body.id,80),status=safe(body.status,40);
    if(!id||status!=='manager_received')return json({error:'INVALID_STATUS'},400);
    const {data,error}=await client.from('kc_finance_cash_counts')
      .update({status,manager_received_at:new Date().toISOString()})
      .eq('id',id).eq('org_id',org).select('*').maybeSingle();
    if(error||!data)return json({error:'CASH_COUNT_NOT_FOUND'},404);
    return json({ok:true,count:data});
  }

  if(action==='closing_report_upsert'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const correlationId=safe(body.correlationId||body.closingId,180);
    const registerId=safe(body.registerId,120);
    const businessDate=safe(body.businessDate,20)||null;
    const expectedCash=money(body.expectedCash),actualCash=money(body.actualCash),difference=money(body.difference);
    if(!correlationId||!registerId||!businessDate||expectedCash===null||actualCash===null||difference===null)
      return json({error:'CLOSING_REPORT_FIELDS_REQUIRED'},400);
    const payload=body.payload&&typeof body.payload==='object'?body.payload:{};
    const row={
      org_id:org,correlation_id:correlationId,register_id:registerId,business_date:businessDate,
      expected_cash:expectedCash,actual_cash:actualCash,difference,
      payload,source_program:'kc-bilderrechner'
    };
    // Der PC-Manager meldet bei jedem Abgleich alle Abschlüsse erneut, eine Nachzählung darf die Ist-Werte noch ändern –
    // aber nur, solange die Verwaltung den Abschluss nicht übernommen hat. Danach: gleicher Betrag → OK ohne Schreiben,
    // anderer Betrag → 409 (der PC-Manager zeigt „Rest wird erneut versucht“, nichts geht still verloren).
    const {alt,fehler}=await bestehend(client,'kc_finance_closing_reports',correlationId);
    if(fehler)return json({error:'CLOSING_REPORT_SAVE_FAILED',detail:fehler.message},500);
    if(alt){
      if(String(alt.org_id)!==org)return json({error:'CORRELATION_ID_CONFLICT'},409);
      const gleich=gleicherInhalt(alt,row,['register_id','business_date'],['expected_cash','actual_cash','difference']);
      if(alt.verwaltung_imported_at){
        if(gleich)return json({ok:true,report:alt,unchanged:true});
        return json({error:'CLOSING_REPORT_ALREADY_IMPORTED'},409);
      }
      const {org_id:_org,correlation_id:_cid,...inhalt}=row;
      const {data,error}=await client.from('kc_finance_closing_reports').update(inhalt)
        .eq('id',alt.id).eq('org_id',org).is('verwaltung_imported_at',null).select('*').maybeSingle();
      if(error)return json({error:'CLOSING_REPORT_SAVE_FAILED',detail:error.message},500);
      if(!data)return json({error:'CLOSING_REPORT_ALREADY_IMPORTED'},409);
      return json({ok:true,report:data});
    }
    const {data,error}=await client.from('kc_finance_closing_reports').insert(row).select('*').single();
    if(error)return doppelt(error)?json({error:'CORRELATION_ID_CONFLICT'},409):json({error:'CLOSING_REPORT_SAVE_FAILED',detail:error.message},500);
    return json({ok:true,report:data});
  }

  if(action==='closing_report_list'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    let q=client.from('kc_finance_closing_reports').select('*').eq('org_id',org).order('created_at',{ascending:false}).limit(Math.min(Math.max(Number(body.limit)||100,1),500));
    if(body.onlyUnimported===true)q=q.is('verwaltung_imported_at',null);
    const {data,error}=await q;
    return error?json({error:error.message},400):json({ok:true,items:data||[]});
  }

  if(action==='market_start_preview'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const [t,cnt,cl,s]=await Promise.all([
      client.from('kc_finance_cash_transfers').select('id',{count:'exact',head:true}).eq('org_id',org),
      client.from('kc_finance_cash_counts').select('id',{count:'exact',head:true}).eq('org_id',org),
      client.from('kc_finance_closing_reports').select('id',{count:'exact',head:true}).eq('org_id',org),
      client.from('kc_finance_cash_measure_settings').select('org_id',{count:'exact',head:true}).eq('org_id',org)
    ]);
    const err=t.error||cnt.error||cl.error||s.error;
    if(err)return json({error:'MARKET_START_PREVIEW_FAILED',detail:err.message},500);
    return json({
      ok:true,
      deleted:{cashTransfers:t.count||0,cashCounts:cnt.count||0,closingReports:cl.count||0},
      preserved:{cashMeasureSettings:s.count||0,masterData:true,usersRoles:true,technicalAudit:true},
      confirmationRequired:'MARKTSTART 2026'
    });
  }

  if(action==='market_start_reset'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const confirm=safe(body.confirm,80);
    if(confirm!=='MARKTSTART 2026')return json({error:'CONFIRMATION_REQUIRED'},400);
    const {data,error}=await client.rpc('kc_finance_market_start_reset',{
      p_org_id:org,
      p_confirm:confirm,
      p_actor_user_id:a.user.id,
      p_actor_person_id:link.person_id||null
    });
    if(error)return json({error:'MARKET_START_RESET_FAILED',detail:error.message},500);
    return json({ok:true,result:data});
  }

  if(action==='market_protocol_list'){
    // KC-MB-TAGESSTATISTIK (30.11.2026): Kern-Admins wie bisher. Zusätzlich NUR LESEND die Money-Butler-Rollen
    // admin und manager (Kassenwart) für die Tagesstatistik im Money Butler. Die Vertretung (operator) nicht.
    // Wer kein Kern-Admin ist, bekommt keine technischen Flussdaten (kicc_program_flow_events).
    const kernAdmin=adminRole(link);
    if(!kernAdmin&&!['admin','manager'].includes(String(mbRole||'')))return json({error:'FORBIDDEN'},403);
    const from=safe(body.from,20)||null,to=safe(body.to,20)||null;
    const limit=Math.min(Math.max(Number(body.limit)||1000,1),3000);
    const applyDateRange=(q:any,col:string)=>{
      let out=q;
      if(from)out=out.gte(col,from);
      if(to)out=out.lte(col,to);
      return out;
    };
    const applyTimeRange=(q:any,col:string)=>{
      let out=q;
      if(from)out=out.gte(col,from+'T00:00:00.000Z');
      if(to)out=out.lte(col,to+'T23:59:59.999Z');
      return out;
    };
    let tq=client.from('kc_finance_cash_transfers').select('*').eq('org_id',org).order('created_at',{ascending:true}).limit(limit);
    let cq=client.from('kc_finance_cash_counts').select('*').eq('org_id',org).order('created_at',{ascending:true}).limit(limit);
    let rq=client.from('kc_finance_closing_reports').select('*').eq('org_id',org).order('created_at',{ascending:true}).limit(limit);
    let fq=kernAdmin?client.from('kicc_program_flow_events').select('id,program_id,instance_id,source_id,target_id,flow_type,event_count,byte_count,status,measured_at,received_at,source,trust').order('measured_at',{ascending:true}).limit(limit):null;
    tq=applyDateRange(tq,'business_date');cq=applyDateRange(cq,'business_date');rq=applyDateRange(rq,'business_date');if(fq)fq=applyTimeRange(fq,'measured_at');
    const [tr,co,re,fl]=await Promise.all([tq,cq,rq,fq||Promise.resolve({data:[],error:null})]);
    const err=tr.error||co.error||re.error||fl.error;
    if(err)return json({error:'MARKET_PROTOCOL_READ_FAILED',detail:err.message},500);
    const events:any[]=[];
    for(const x of tr.data||[])events.push({
      id:'transfer:'+x.id,kind:'transfer',time:x.created_at,businessDate:x.business_date,registerId:x.register_id,
      source:x.source_program||'kc-money-butler',target:'pc-manager',status:x.status,amount:Number(x.amount||0),
      receivedAt:x.manager_received_at,handedAt:x.handed_to_register_at,payload:x.payload||{}
    });
    for(const x of co.data||[])events.push({
      id:'count:'+x.id,kind:'count',time:x.counted_at||x.created_at,businessDate:x.business_date,registerId:x.register_id,
      source:x.source_program||'kc-money-butler',target:'pc-manager',status:x.status,amount:Number(x.actual_cash||0),
      receivedAt:x.manager_received_at,countKind:x.count_kind,payload:x.payload||{}
    });
    for(const x of re.data||[])events.push({
      id:'closing:'+x.id,kind:'closing',time:x.created_at,businessDate:x.business_date,registerId:x.register_id,
      source:x.source_program||'kc-bilderrechner',target:'kc-verwaltung',status:x.status,
      expectedCash:Number(x.expected_cash||0),actualCash:Number(x.actual_cash||0),difference:Number(x.difference||0),
      importedAt:x.verwaltung_imported_at,payload:x.payload||{}
    });
    for(const x of fl.data||[])events.push({
      id:'flow:'+x.id,kind:'flow',time:x.measured_at||x.received_at,businessDate:null,registerId:null,
      source:x.source_id||x.program_id||x.source||'system',target:x.target_id||'system',status:x.status,
      flowType:x.flow_type,eventCount:Number(x.event_count||0),byteCount:Number(x.byte_count||0),trust:x.trust||null
    });
    events.sort((a,b)=>String(a.time||'').localeCompare(String(b.time||'')));
    const totals={
      events:events.length,
      transfers:(tr.data||[]).length,
      counts:(co.data||[]).length,
      closings:(re.data||[]).length,
      flows:(fl.data||[]).length,
      transferAmount:(tr.data||[]).reduce((s:number,x:any)=>s+Number(x.amount||0),0),
      expectedCash:(re.data||[]).reduce((s:number,x:any)=>s+Number(x.expected_cash||0),0),
      actualCash:(re.data||[]).reduce((s:number,x:any)=>s+Number(x.actual_cash||0),0),
      difference:(re.data||[]).reduce((s:number,x:any)=>s+Number(x.difference||0),0),
      trafficBytes:(fl.data||[]).reduce((s:number,x:any)=>s+Number(x.byte_count||0),0),
      trafficEvents:(fl.data||[]).reduce((s:number,x:any)=>s+Number(x.event_count||0),0)
    };
    return json({ok:true,from,to,totals,events});
  }

  if(action==='closing_report_mark_imported'){
    if(!adminRole(link))return json({error:'FORBIDDEN'},403);
    const id=safe(body.id,80);
    if(!id)return json({error:'ID_REQUIRED'},400);
    const {data,error}=await client.from('kc_finance_closing_reports').update({status:'verwaltung_imported',verwaltung_imported_at:new Date().toISOString()}).eq('id',id).eq('org_id',org).select('*').maybeSingle();
    if(error||!data)return json({error:'CLOSING_REPORT_NOT_FOUND'},404);
    return json({ok:true,report:data});
  }

  return json({error:'UNSUPPORTED_ACTION'},400);
});
