// KC-MB-VORAUSWAHL-KASSETTE (30.11.2026)
// Im Money Butler ist bei "Kasse" die Geldkassette vorausgewaehlt (Weihnachtsmarkt: Geld beider Laden laeuft ueber die Kassette).
// Definition of Done:
//  - Auswahl "register" startet auf KASSETTE; Kasse 1 und Kasse 2 bleiben waehlbar
//  - Aufteilung wird beim Start gezeichnet (zeichneAufteilung nach pflegeKassettenAuswahl beim Laden)
//  - Version V0.29.0 (app.js unveraendert, nur index.html)
// Aufruf: node tests/money-butler-vorauswahl-kassette.test.cjs
const fs=require('fs'),path=require('path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const ok=(v,msg)=>{if(!v)throw new Error(msg);n++;};
const html=read('money-butler/index.html'),app=read('money-butler/app.js');
const sel=html.match(/<select id="register">([\s\S]*?)<\/select>/);
ok(sel,'Auswahl register fehlt');
const opts=[...sel[1].matchAll(/<option value="([^"]+)"([^>]*)>/g)];
ok(opts.map(o=>o[1]).join(',')==='KASSE-01,KASSE-02,KASSETTE','Kasse 1, Kasse 2 und Geldkassette muessen waehlbar bleiben');
ok(opts.filter(o=>/\bselected\b/.test(o[2])).map(o=>o[1]).join(',')==='KASSETTE','Geldkassette muss (allein) vorausgewaehlt sein');
ok(/pflegeKassettenAuswahl\(\);\s*zeichneAufteilung\(\);/.test(app),'Aufteilung wird beim Start nicht gezeichnet');
ok(/<span>V0\.(29|30|31|32|33)\.0<\/span>/.test(html),'Version nicht erhoeht'); // ab 30.11.: V0.30.0 (KC-MB-TAGESSTATISTIK)
console.log('money-butler-vorauswahl-kassette: '+n+' Pruefungen OK');
