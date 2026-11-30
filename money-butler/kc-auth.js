/* PRODUKTIVER SOURCE-OF-TRUTH: money-butler/ – Auth- und Rollenlogik nicht aus Schulungs-/Suite-Kopien zurückkopieren. */
(function(global){
  'use strict';

  const BASE_URL='https://ptblnpiroqftcvlsrhac.supabase.co';
  const PUBLISHABLE_KEY='sb_publishable_SqXIeGN-clcZ4gjmpLdSww_4DLfyy24';
  const ORG_ID='KC_WERNE';
  const APP_ID='KC_MONEY_BUTLER';
  const SESSION_KEY='kc_money_butler_auth_session_v1';
  const ROLE_LABELS={admin:'Admin',manager:'Kassenwart',operator:'Vertretung'};
  const ALLOWED_ROLES=new Set(Object.keys(ROLE_LABELS));
  let current=null;
  let readyResolve;
  const ready=new Promise(resolve=>{readyResolve=resolve});

  const el=id=>document.getElementById(id);
  const jsonHeaders=()=>({'Content-Type':'application/json','apikey':PUBLISHABLE_KEY});
  const authHeaders=token=>({'apikey':PUBLISHABLE_KEY,'Authorization':'Bearer '+token});
  const safeJson=async response=>{try{return await response.json()}catch{return {}}};

  function readStored(){
    for(const storage of [localStorage,sessionStorage]){
      try{
        const value=JSON.parse(storage.getItem(SESSION_KEY)||'null');
        if(value?.access_token&&value?.refresh_token)return {...value,_storage:storage===localStorage?'local':'session'};
      }catch{}
    }
    return null;
  }
  function clearStored(){
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  }
  function normalizeSession(data,remember){
    const expiresAt=Number(data?.expires_at)||Math.floor(Date.now()/1000)+Math.max(60,Number(data?.expires_in)||3600);
    return {
      access_token:String(data?.access_token||''),
      refresh_token:String(data?.refresh_token||''),
      token_type:String(data?.token_type||'bearer'),
      expires_at:expiresAt,
      user:data?.user||null,
      remember:remember!==false
    };
  }
  function store(session){
    if(!session)return;
    const target=session.remember===false?sessionStorage:localStorage;
    const other=session.remember===false?localStorage:sessionStorage;
    other.removeItem(SESSION_KEY);
    target.setItem(SESSION_KEY,JSON.stringify(session));
  }
  // KC-MB-PASSWORT-VERGESSEN: Links aus Mails (Bestaetigung, Passwort vergessen) fuehren zurueck in genau diese App.
  // Die Adresse muss in Supabase unter Authentication -> URL Configuration -> Redirect URLs eingetragen sein,
  // sonst leitet Supabase auf die allgemeine Site URL um.
  const appUrl=()=>location.origin+location.pathname;
  const AUTH_ERRORS={
    invalid_credentials:'E-Mail oder Passwort ist falsch.',
    email_not_confirmed:'Die E-Mail-Adresse ist noch nicht bestätigt. Bitte den Link in der Bestätigungs-E-Mail öffnen.',
    over_email_send_rate_limit:'Es wurden gerade zu viele E-Mails verschickt. Bitte in etwa einer Stunde erneut versuchen.',
    over_request_rate_limit:'Zu viele Versuche. Bitte einige Minuten warten.',
    weak_password:'Das Passwort ist zu schwach. Bitte mindestens 8 Zeichen verwenden.',
    same_password:'Das neue Passwort muss sich vom bisherigen unterscheiden.',
    user_already_exists:'Für diese E-Mail gibt es bereits einen Zugang. Bitte anmelden oder „Passwort vergessen?“ nutzen.'
  };
  async function authRequest(path,body,options={}){
    const response=await fetch(BASE_URL+path,{method:options.method||'POST',headers:options.token?{...jsonHeaders(),'Authorization':'Bearer '+options.token}:jsonHeaders(),body:JSON.stringify(body||{})});
    const data=await safeJson(response);
    if(!response.ok){
      const code=String(data?.error_code||data?.code||'');
      const err=new Error(AUTH_ERRORS[code]||(response.status===429?AUTH_ERRORS.over_request_rate_limit:'')||data?.msg||data?.error_description||data?.error||('Anmeldung fehlgeschlagen (HTTP '+response.status+')'));
      err.code=code;
      throw err;
    }
    return data;
  }
  async function refresh(session){
    if(!session?.refresh_token)throw new Error('Keine gespeicherte Sitzung.');
    const data=await authRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});
    const next=normalizeSession(data,session.remember!==false);
    store(next);
    return next;
  }
  async function accessToken(){
    let session=readStored();
    if(!session)return null;
    const expiresAt=Number(session.expires_at||0)*1000;
    if(!expiresAt||expiresAt-Date.now()<90000){
      try{session=await refresh(session)}
      catch{clearStored();current=null;return null}
    }
    return session.access_token||null;
  }
  async function getUser(token){
    const response=await fetch(BASE_URL+'/auth/v1/user',{headers:authHeaders(token)});
    const data=await safeJson(response);
    if(!response.ok||!data?.id)throw new Error('Die gespeicherte Anmeldung ist nicht mehr gültig.');
    return data;
  }
  async function rows(table,params,token){
    const qs=new URLSearchParams(params);
    const response=await fetch(BASE_URL+'/rest/v1/'+table+'?'+qs.toString(),{headers:{...authHeaders(token),'Accept':'application/json'}});
    const data=await safeJson(response);
    if(!response.ok)throw new Error(data?.message||('Berechtigungsprüfung fehlgeschlagen (HTTP '+response.status+')'));
    return Array.isArray(data)?data:[];
  }
  async function bootstrapAccess(token){
    const response=await fetch(BASE_URL+'/functions/v1/kc-money-butler-account-bootstrap',{
      method:'POST',
      headers:{...authHeaders(token),'Content-Type':'application/json'},
      body:'{}'
    });
    const data=await safeJson(response);
    if(!response.ok){
      const map={
        NO_ELIGIBLE_KC_PERSON:'Diese E-Mail ist keinem freigegebenen KC-Mitglied zugeordnet.',
        MONEY_BUTLER_NOT_ENABLED:'Für dieses Mitglied ist Money Butler nicht freigeschaltet.',
        PERSON_ALREADY_LINKED:'Dieses KC-Mitglied ist bereits mit einem anderen Benutzerkonto verknüpft.',
        AMBIGUOUS_EMAIL_MATCH:'Die E-Mail ist im Mitgliederbestand nicht eindeutig.'
      };
      const err=new Error(map[data?.error]||data?.error||('Zugangsprüfung fehlgeschlagen (HTTP '+response.status+')'));
      err.code=data?.error||'BOOTSTRAP_FAILED';
      throw err;
    }
    return data;
  }
  async function checkAccess(){
    const token=await accessToken();
    if(!token)return null;
    const user=await getUser(token);
    const result=await bootstrapAccess(token);
    const resolvedRole=['admin','superadmin'].includes(String(result?.coreRole||''))?'admin':String(result?.accessRole||'');
    if(!ALLOWED_ROLES.has(resolvedRole)){
      const err=new Error('Der Money-Butler-Zugang ist derzeit nicht freigeschaltet.');
      err.code='ACCESS_DISABLED';
      throw err;
    }
    current={
      user,
      link:{org_id:result.orgId,person_id:result.personId,core_role:result.coreRole,active:true},
      access:{app_id:result.appId,access_role:result.accessRole,active:true},
      displayName:result.displayName||user.email||'KC Benutzer',
      role:resolvedRole,
      roleLabel:ROLE_LABELS[resolvedRole]||resolvedRole
    };
    return current;
  }
  function showGate(message='',keepEmail=true){
    document.body.classList.add('mb-auth-locked');
    document.body.classList.remove('mb-auth-pending');
    const gate=el('mbAuthGate');
    if(gate)gate.hidden=false;
    if(message)el('mbAuthMessage').textContent=message;
    if(!keepEmail&&el('mbAuthEmail'))el('mbAuthEmail').value='';
    el('mbAuthPassword')?.focus();
  }
  function showApp(){
    document.body.classList.remove('mb-auth-locked','mb-auth-pending');
    const gate=el('mbAuthGate');
    if(gate)gate.hidden=true;
    const status=el('mbAuthUserStatus');
    if(status&&current)status.textContent=current.displayName+' · '+current.roleLabel;
    const logout=el('mbAuthLogout');
    if(logout)logout.hidden=false;
    global.dispatchEvent(new CustomEvent('kc-money-butler-auth-changed',{detail:current}));
  }
  async function signIn(email,password,remember=true){
    const data=await authRequest('/auth/v1/token?grant_type=password',{email:String(email||'').trim(),password:String(password||'')});
    const session=normalizeSession(data,remember);
    clearStored();
    store(session);
    try{
      const access=await checkAccess();
      showApp();
      return access;
    }catch(err){
      if(err?.code!=='ACCESS_DISABLED')clearStored();
      throw err;
    }
  }
  async function signUp(email,password,remember=true){
    const mail=String(email||'').trim();
    const pwd=String(password||'');
    if(!mail)throw new Error('Bitte die E-Mail-Adresse eintragen.');
    if(pwd.length<8)throw new Error('Das Passwort muss mindestens 8 Zeichen haben.');
    const data=await authRequest('/auth/v1/signup?redirect_to='+encodeURIComponent(appUrl()),{email:mail,password:pwd});
    // Supabase meldet ein bereits bestehendes Konto absichtlich nicht als Fehler, sondern liefert ein Konto ohne
    // Identitaeten zurueck. Dann wurde weder ein Passwort gesetzt noch eine Mail verschickt.
    const signupUser=data?.user||data;
    if(!data?.access_token&&Array.isArray(signupUser?.identities)&&signupUser.identities.length===0){
      const err=new Error(AUTH_ERRORS.user_already_exists);err.code='user_already_exists';throw err;
    }
    if(data?.access_token&&data?.refresh_token){
      const session=normalizeSession(data,remember);
      clearStored();store(session);
      const access=await checkAccess();
      showApp();
      return {confirmationRequired:false,access};
    }
    return {confirmationRequired:true,user:data?.user||null};
  }
  async function signOut(){
    const token=await accessToken();
    if(token){
      try{await fetch(BASE_URL+'/auth/v1/logout',{method:'POST',headers:{...authHeaders(token),'Content-Type':'application/json'}})}catch{}
    }
    clearStored();
    current=null;
    const status=el('mbAuthUserStatus');if(status)status.textContent='Nicht angemeldet';
    const logout=el('mbAuthLogout');if(logout)logout.hidden=true;
    showGate('Bitte mit dem persönlichen KC-Zugang anmelden.',false);
  }
  // --- KC-MB-PASSWORT-VERGESSEN ---------------------------------------------------------------
  async function requestPasswordReset(email){
    const mail=String(email||'').trim();
    if(!mail)throw new Error('Bitte oben die E-Mail-Adresse eintragen.');
    await authRequest('/auth/v1/recover?redirect_to='+encodeURIComponent(appUrl()),{email:mail});
  }
  async function updatePassword(password){
    const pwd=String(password||'');
    if(pwd.length<8)throw new Error('Das Passwort muss mindestens 8 Zeichen haben.');
    const token=await accessToken();
    if(!token)throw new Error('Der Link ist abgelaufen. Bitte „Passwort vergessen?“ erneut anfordern.');
    await authRequest('/auth/v1/user',{password:pwd},{method:'PUT',token});
  }
  // Supabase haengt nach dem Klick auf einen Mail-Link die Sitzung (oder einen Fehler) als #... an die Adresse.
  // Wir lesen das einmal aus und entfernen es sofort aus der Adresszeile, damit keine Zugangsdaten dort stehen bleiben.
  function takeAuthLink(){
    const hash=String(location.hash||'').replace(/^#/,'');
    if(!/(^|&)(access_token|error|error_code)=/.test(hash))return null;
    const params=new URLSearchParams(hash);
    try{history.replaceState(null,'',location.pathname+location.search)}catch{}
    if(params.get('error')||params.get('error_code')){
      const code=params.get('error_code')||params.get('error');
      return {error:code==='otp_expired'
        ?'Der Link ist ungültig oder abgelaufen. Jeder Link gilt nur einmal. Bitte bei Bedarf „Passwort vergessen?“ erneut anfordern.'
        :('Der Link konnte nicht verwendet werden: '+(params.get('error_description')||code))};
    }
    const session=normalizeSession({
      access_token:params.get('access_token'),
      refresh_token:params.get('refresh_token'),
      token_type:params.get('token_type'),
      expires_in:params.get('expires_in'),
      expires_at:params.get('expires_at')
    },el('mbAuthRemember')?.checked!==false);
    if(!session.access_token||!session.refresh_token)return null;
    return {type:params.get('type')||'',session};
  }
  function showRecovery(message){
    showGate(message,true);
    const box=el('mbAuthRecoveryBox');
    if(box)box.hidden=false;
    el('mbAuthRecoverPassword')?.focus();
  }

  // KC-MB-PASSWORT-AUGE: Augen-Schalter zum Ein-/Ausblenden der Passwortfelder im Anmeldefenster.
  const EYE_OPEN='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const EYE_CLOSED='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 3l18 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function setPasswordVisible(input,button,visible){
    input.type=visible?'text':'password';
    button.innerHTML=visible?EYE_CLOSED:EYE_OPEN;
    button.setAttribute('aria-pressed',visible?'true':'false');
    const label=visible?'Passwort verbergen':'Passwort anzeigen';
    button.setAttribute('aria-label',label);
    button.title=label;
  }
  function setupPasswordEyes(){
    ['mbAuthPassword','mbAuthNewPassword','mbAuthNewPassword2','mbAuthRecoverPassword','mbAuthRecoverPassword2'].forEach(id=>{
      const input=el(id);
      if(!input||input.dataset.mbEye==='1')return;
      input.dataset.mbEye='1';
      const wrap=document.createElement('span');
      wrap.className='mb-pw-wrap';
      input.parentNode.insertBefore(wrap,input);
      wrap.appendChild(input);
      const button=document.createElement('button');
      button.type='button';
      button.className='mb-pw-eye';
      button.setAttribute('aria-controls',id);
      setPasswordVisible(input,button,false);
      button.addEventListener('click',()=>{
        setPasswordVisible(input,button,input.type==='password');
        input.focus({preventScroll:true});
      });
      wrap.appendChild(button);
    });
  }
  function hideAllPasswords(){
    document.querySelectorAll('.mb-pw-wrap').forEach(wrap=>{
      const input=wrap.querySelector('input'),button=wrap.querySelector('.mb-pw-eye');
      if(input&&button)setPasswordVisible(input,button,false);
    });
  }
  async function init(){
    setupPasswordEyes();
    const form=el('mbAuthForm');
    form?.addEventListener('submit',async event=>{
      event.preventDefault();
      hideAllPasswords();
      const button=el('mbAuthSubmit'),message=el('mbAuthMessage');
      button.disabled=true;button.textContent='Anmeldung läuft …';
      try{
        await signIn(el('mbAuthEmail').value,el('mbAuthPassword').value,el('mbAuthRemember').checked);
        el('mbAuthPassword').value='';
        message.textContent='Angemeldet.';
      }catch(err){
        message.textContent=err?.message||String(err);
        showGate(message.textContent,true);
      }finally{button.disabled=false;button.textContent='Anmelden'}
    });
    el('mbAuthActivateToggle')?.addEventListener('click',()=>{
      const box=el('mbAuthActivateBox');
      if(!box)return;
      box.hidden=!box.hidden;
      if(!box.hidden)el('mbAuthNewPassword')?.focus();
    });
    el('mbAuthActivate')?.addEventListener('click',async()=>{
      const message=el('mbAuthMessage'),button=el('mbAuthActivate');
      const email=el('mbAuthEmail')?.value||'';
      const p1=String(el('mbAuthNewPassword')?.value||'');
      const p2=String(el('mbAuthNewPassword2')?.value||'');
      if(p1!==p2){message.textContent='Die beiden Passwörter stimmen nicht überein.';return;}
      hideAllPasswords();
      button.disabled=true;button.textContent='Zugang wird eingerichtet …';
      try{
        const result=await signUp(email,p1,el('mbAuthRemember')?.checked!==false);
        if(result.confirmationRequired){
          message.textContent='Bestätigungs-E-Mail wurde gesendet (bitte auch im Spam-Ordner nachsehen). Den Link einmal öffnen und danach hier mit dem neuen Passwort anmelden.';
          el('mbAuthActivateBox').hidden=true;
          el('mbAuthPassword').value='';
        }else{
          message.textContent='Zugang ist eingerichtet und angemeldet.';
          el('mbAuthActivateBox').hidden=true;
        }
      }catch(err){
        message.textContent=err?.message||String(err);
      }finally{button.disabled=false;button.textContent='Erstzugang einrichten'}
    });
    el('mbAuthForgot')?.addEventListener('click',async()=>{
      const message=el('mbAuthMessage'),button=el('mbAuthForgot');
      button.disabled=true;button.textContent='E-Mail wird angefordert …';
      try{
        await requestPasswordReset(el('mbAuthEmail')?.value||'');
        message.textContent='Falls zu dieser E-Mail ein Zugang besteht, wurde ein Link zum Zurücksetzen verschickt (bitte auch im Spam-Ordner nachsehen). Den Link einmal öffnen und dort das neue Passwort festlegen.';
      }catch(err){
        message.textContent=err?.message||String(err);
      }finally{button.disabled=false;button.textContent='Passwort vergessen?'}
    });
    el('mbAuthRecoverSave')?.addEventListener('click',async()=>{
      const message=el('mbAuthMessage'),button=el('mbAuthRecoverSave');
      const p1=String(el('mbAuthRecoverPassword')?.value||'');
      const p2=String(el('mbAuthRecoverPassword2')?.value||'');
      if(p1!==p2){message.textContent='Die beiden Passwörter stimmen nicht überein.';return;}
      hideAllPasswords();
      button.disabled=true;button.textContent='Passwort wird gespeichert …';
      try{
        await updatePassword(p1);
        el('mbAuthRecoverPassword').value='';el('mbAuthRecoverPassword2').value='';
        el('mbAuthRecoveryBox').hidden=true;
        message.textContent='Neues Passwort gespeichert.';
        try{await checkAccess();showApp()}catch(err){showGate(err?.message||String(err),true)}
      }catch(err){
        message.textContent=err?.message||String(err);
      }finally{button.disabled=false;button.textContent='Neues Passwort speichern'}
    });
    el('mbAuthRetry')?.addEventListener('click',async()=>{
      const message=el('mbAuthMessage');message.textContent='Zugang wird erneut geprüft …';
      try{await checkAccess();showApp()}catch(err){showGate(err?.message||String(err),true)}
    });
    el('mbAuthLogout')?.addEventListener('click',signOut);
    const link=takeAuthLink();
    if(link?.error){
      showGate(link.error,true);
      readyResolve(null);
      return;
    }
    if(link?.session){
      clearStored();store(link.session);
      if(link.type==='recovery'){
        try{const u=await getUser(link.session.access_token);if(el('mbAuthEmail')&&u?.email)el('mbAuthEmail').value=u.email}catch{}
        showRecovery('Bitte jetzt das neue Passwort festlegen.');
        readyResolve(null);
        return;
      }
      if(el('mbAuthMessage'))el('mbAuthMessage').textContent=link.type==='signup'?'E-Mail bestätigt.':'Angemeldet.';
    }
    const stored=readStored();
    if(!stored){
      showGate('Bitte mit dem persönlichen KC-Zugang anmelden.',false);
      readyResolve(null);
      return;
    }
    if(el('mbAuthRemember'))el('mbAuthRemember').checked=stored.remember!==false;
    try{await checkAccess();showApp();readyResolve(current)}
    catch(err){showGate(err?.message||String(err),true);readyResolve(null)}
  }

  global.KCMoneyButlerAuth={
    BASE_URL,PUBLISHABLE_KEY,ORG_ID,APP_ID,ROLE_LABELS,
    ready,
    getAccessToken:accessToken,
    getCurrent:()=>current,
    checkAccess,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    signOut
  };

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})(window);
