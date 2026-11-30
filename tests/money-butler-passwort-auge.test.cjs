// KC-MB-PASSWORT-AUGE (30.11.2026)
// Im Anmeldefenster des Money Butler kann das Passwort per Augen-Schalter ein- und ausgeblendet werden.
// Definition of Done:
//  - alle drei Passwortfelder (Anmeldung, neues Passwort, Wiederholung) erhalten einen Augen-Schalter
//  - Standard ist verborgen (type=password); Klick blendet ein/aus, aria-pressed/aria-label folgen dem Zustand
//  - Schalter ist type=button (loest keine Anmeldung aus) und ist per Tastatur bedienbar
//  - beim Absenden (Anmelden / Erstzugang) werden alle Passwoerter wieder verborgen
//  - Version V0.28.1, Auth-Build 0.28.1
// Aufruf: node tests/money-butler-passwort-auge.test.cjs
const fs=require('fs'),path=require('path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const ok=(v,msg)=>{if(!v)throw new Error(msg);n++;};
const auth=read('money-butler/kc-auth.js'),css=read('money-butler/styles.css'),html=read('money-butler/index.html');
ok(auth.includes('KC-MB-PASSWORT-AUGE'),'Feature-ID fehlt in kc-auth.js');
for(const id of ['mbAuthPassword','mbAuthNewPassword','mbAuthNewPassword2']){
  ok(auth.includes("'"+id+"'"),id+' bekommt keinen Augen-Schalter');
  ok(new RegExp('id="'+id+'" type="password"').test(html),id+' muss standardmaessig verborgen sein');
}
ok(auth.includes("button.type='button'"),'Augen-Schalter muss type=button sein');
ok(auth.includes("'aria-pressed'")&&auth.includes('Passwort anzeigen')&&auth.includes('Passwort verbergen'),'Barrierefreie Beschriftung fehlt');
ok(/event\.preventDefault\(\);\s*hideAllPasswords\(\);/.test(auth),'Passwort wird beim Anmelden nicht wieder verborgen');
ok(/nicht überein\.';return;\}\s*hideAllPasswords\(\);/.test(auth),'Passwort wird beim Erstzugang nicht wieder verborgen');
ok(auth.indexOf('setupPasswordEyes();')>auth.indexOf('async function init(){'),'Augen-Schalter wird nicht in init eingerichtet');
ok(css.includes('.mb-auth-card .mb-pw-eye{')&&css.includes('.mb-auth-card .mb-pw-wrap input'),'Styles fuer Augen-Schalter fehlen');
ok(html.includes('<span>V0.28.1</span>')&&html.includes('kc-auth.js?build=0.28.1'),'Version/Build nicht erhoeht');
console.log('money-butler-passwort-auge: '+n+' Pruefungen OK');
