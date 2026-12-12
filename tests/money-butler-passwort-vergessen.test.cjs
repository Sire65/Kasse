// KC-MB-PASSWORT-VERGESSEN (30.11.2026)
// Money Butler: "Passwort vergessen?" schickt einen Link per Mail; der Link fuehrt zurueck in den Money Butler,
// dort wird das neue Passwort festgelegt. Ausserdem: Bestaetigungslinks melden direkt an, abgelaufene Links
// werden verstaendlich erklaert, und "Erstzugang" bei bestehendem Konto meldet das ehrlich statt "Mail gesendet".
// Definition of Done:
//  - Button "Passwort vergessen?" -> POST /auth/v1/recover mit redirect_to = Adresse des Money Butler
//  - Erstzugang (signup) sendet ebenfalls redirect_to
//  - Link-Rueckkehr (#access_token...&type=recovery) zeigt Feld "Neues Passwort", PUT /auth/v1/user setzt es
//  - Zugangsdaten werden sofort aus der Adresszeile entfernt (history.replaceState)
//  - abgelaufener Link (#error_code=otp_expired) -> deutsche Erklaerung, keine Anmeldung
//  - bestehendes Konto bei Erstzugang (identities: []) -> Hinweis statt falscher Erfolgsmeldung
//  - Mail-Limit (over_email_send_rate_limit) -> deutsche Meldung
//  - neue Passwortfelder haben Augen-Schalter; Version V0.29.0, Auth-Build 0.29.0
// Aufruf: node tests/money-butler-passwort-vergessen.test.cjs
const fs=require('fs'),path=require('path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const ok=(v,msg)=>{if(!v)throw new Error(msg);n++;};
const auth=read('money-butler/kc-auth.js'),html=read('money-butler/index.html');
ok(auth.includes('KC-MB-PASSWORT-VERGESSEN'),'Feature-ID fehlt');
ok(html.includes('id="mbAuthForgot" type="button"'),'Button Passwort vergessen fehlt (muss type=button sein)');
ok(/id="mbAuthRecoveryBox"[^>]*hidden/.test(html),'Feld fuer neues Passwort fehlt oder ist nicht standardmaessig verborgen');
for(const id of ['mbAuthRecoverPassword','mbAuthRecoverPassword2']){
  ok(new RegExp('id="'+id+'" type="password"').test(html),id+' fehlt');
  ok(auth.includes("'"+id+"'"),id+' ohne Augen-Schalter');
}
ok(auth.includes("'/auth/v1/recover?redirect_to='+encodeURIComponent(appUrl())"),'recover ohne Ruecksprungadresse');
ok(auth.includes("'/auth/v1/signup?redirect_to='+encodeURIComponent(appUrl())"),'signup ohne Ruecksprungadresse');
ok(auth.includes("authRequest('/auth/v1/user',{password:pwd},{method:'PUT',token})"),'Passwort wird nicht per PUT /auth/v1/user gesetzt');
ok(auth.includes('history.replaceState(null,\'\',location.pathname+location.search)'),'Zugangsdaten bleiben in der Adresszeile');
ok(auth.includes("code==='otp_expired'"),'abgelaufener Link wird nicht erklaert');
ok(auth.includes('signupUser.identities.length===0'),'bestehendes Konto beim Erstzugang wird nicht erkannt');
ok(auth.includes('over_email_send_rate_limit:'),'Mail-Limit ohne deutsche Meldung');
ok(auth.indexOf('const link=takeAuthLink();')<auth.indexOf('const stored=readStored();',auth.indexOf('const link=takeAuthLink();')),'Link muss vor gespeicherter Sitzung ausgewertet werden');
ok(/<span>V0\.(29|30|31|32|33)\.0<\/span>/.test(html)&&html.includes('kc-auth.js?build=0.29.0'),'Version/Build nicht erhoeht'); // ab 30.11.: V0.30.0 (KC-MB-TAGESSTATISTIK)
console.log('money-butler-passwort-vergessen: '+n+' Pruefungen OK');
