// KC-KASSE-ENTNAHME-AUSHILFE (09.12.2026, Hansi: „Baue in die Kasse ein unter Entnahme einen weiteren Button.
// Direktbezahlung Aushilfe … wenn der Button angeklickt wird, muss Auswahlbox kommen mit den möglichen Aushilfen“).
// Echte Kasse und Schulungskasse. Reine Dateipruefung, kein Netz nach aussen.
const fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..');
let fehler=0;const pruefe=(n,b)=>{console.log(`${b?'  OK  ':'FEHLER'}  ${n}`);if(!b)fehler++};
const read=p=>fs.readFileSync(path.join(W,p),'utf8');
for(const d of ['pos','schulung/pos']){
  const html=read(d+'/index.html'),js=read(d+'/app.js'),css=read(d+'/styles.css'),sw=read(d+'/service-worker.js');
  pruefe(d+': Grund-Knopf "Direktbezahlung Aushilfe" im Entnahmefenster',/data-withdraw-reason="Direktbezahlung Aushilfe"/.test(html));
  pruefe(d+': Auswahlfenster #aushilfeDialog vorhanden',html.includes('id="aushilfeDialog"')&&html.includes('id="aushilfeAuswahl"'));
  pruefe(d+': Aushilfen Maus (kc-0016) und Simba (kc-0018)',/KC_AUSHILFEN_IDS=\["kc-0016","kc-0018"\]/.test(js));
  pruefe(d+': nur Pseudonyme aus dem Bedienerstamm',js.includes('KC_AUSHILFEN_IDS.map(id=>KC_BEDIENERSTAMM.find'));
  pruefe(d+': Speichern ohne Aushilfe gesperrt',js.includes('if(withdrawalReason===KC_AUSHILFE_GRUND&&!withdrawalAushilfe)return setSystemHint'));
  pruefe(d+': Entnahme speichert die Aushilfe',js.includes('aushilfe:withdrawalReason===KC_AUSHILFE_GRUND&&withdrawalAushilfe?{...withdrawalAushilfe}:null'));
  pruefe(d+': Gruende 4 Spalten, Aushilfe doppelt breit',css.includes('grid-template-columns:repeat(4,minmax(0,1fr))!important')&&css.includes('.kc-grund-aushilfe{grid-column:span 2}'));
  pruefe(d+': neue app.js in Seite und Zwischenspeicher',html.includes('app.js?build=0.31.3.6-r100-favoriten-ohne-ausverkauft')&&sw.includes('"./app.js?build=0.31.3.6-r100-favoriten-ohne-ausverkauft"'));
}
pruefe('PC-Manager: Entnahmeliste nennt die Aushilfe',read('pc-manager/app.js').includes('item.aushilfe?.name'));
process.exit(fehler?1:0);
