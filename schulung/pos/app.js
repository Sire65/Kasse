// Absicherung: crypto.randomUUID() existiert erst seit Safari 15.4 (Maerz 2022) - auf aelteren
// Geraeten (z.B. iPad mit aelterem iOS) wuerde jede der vielen Stellen, die diese Funktion
// nutzen (Verkaufsabschluss, Bon loeschen, Rabatte, Kassenabschluesse, ...), sofort mit einem
// stillen Fehler abbrechen, noch bevor irgendetwas gespeichert wird - der Klick kaeme an, es
// wuerde aber sichtbar nichts passieren. Ersetzt die Funktion einmalig durch eine gleichwertige,
// selbst gebaute Variante, falls sie fehlt - deckt alle bestehenden Aufrufstellen im Programm ab.
if (!crypto.randomUUID) {
  crypto.randomUUID = function () {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0, v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}
// KC-VERSION-AKTUELL (19.12.2026, zweite Prüfung): hier stand fest „V0.31.3.6 Repair 12“ – das landete in Berichten,
// Sicherungen und der Selbstprüfung, obwohl die Kasse längst weiter war. Jetzt aus der geladenen Build-Kennung (eine Quelle).
const VERSION=(()=>{const b=(document.querySelector('script[src*="app.js?build="]')?.src.match(/build=([^&"']+)/)||[])[1]||"",m=b.match(/^(\d[\d.]*)-r(\d+)-/);return m?`V${m[1]} Stand r${m[2]}`:"V0.31.3.6 Repair 12"})();
window.__kcVersion=VERSION;
// Betreiber (22.09.2026): wiederholt Verwirrung, ob ein Geraet den neuesten Stand geladen hat
// (Service-Worker-Cache) - liest die tatsaechlich geladene Build-Kennung direkt aus dem
// eigenen <script>-Tag aus, damit hier nie eine von Hand gepflegte, ggf. veraltete Zahl steht.
const BUILD=(document.querySelector('script[src*="app.js?build="]')?.src.match(/build=([^&"']+)/)||[])[1]||"?";
// KC-KASSE-BON-BUILD (r166, PRUEFUNG_FUENF N14): jeder Bon (Verkauf, Storno, Reklamation) speichert den Programmstand, mit dem er
// gebucht wurde. Der Finanzamt-Export nimmt ihn als KASSE_SW_VERSION. Er steht im Bon vor der Prüfsumme, ist also mit gesichert.
const KC_BON_BUILD=BUILD==="?"?"unbekannt":BUILD;
window.__kcBuild=BUILD;
// KC-VERSIONSSTAND: dieselbe Kurzangabe wie im PC-Manager-Kopf ("Stand r115"); die volle Kennung steht im Hinweistext.
function kcStandText(){const m=String(BUILD).match(/^(\d[\d.]*)-r(\d+)-/);return m?`V${m[1]} · Stand r${m[2]}`:`${VERSION} · Build ${BUILD}`}
// KC-STAND-SICHTBAR (r209, Betreiber 02.01.2027: „Woran erkenne ich die neueste Version“): kurze Angabe für Startbild und Ziffernblock.
// Ist die Kennung nicht lesbar, steht „Stand unbekannt“ da – nie ein geratener Stand.
function kcStandKurz(){const m=String(BUILD).match(/^\d[\d.]*-r(\d+)-/);return m?`Stand r${m[1]}`:"Stand unbekannt"}
window.kcStandKurz=kcStandKurz;
const DEV_ADMIN_ACCESS=window.KC_RUNTIME_FLAGS?.developerAdminAccess===true;   // r173: eigener Schalter, nicht mehr candidateTestAccess===true
// Bedienerstamm der Kasse: NUR Pseudonyme, niemals Klarnamen. Die Zuordnung
// Klarname <-> Pseudonym liegt ausschliesslich im PC-Manager bzw. im Verwaltungsprogramm.
// Die Mitgliedsnummer ist die Klammer: derselbe Schluessel steht im Ausweis-QR, in der
// Stechuhr und im Dienstplan. Fehlt hier ein Profil, zeigt die Stechuhr beim Einstempeln
// die nackte Mitgliedsnummer an (siehe anzeigenameFuer in time-clock-pos.js) - deshalb
// muessen ALLE gefuehrten Mitglieder hier stehen, nicht nur ein Teil.
const KC_BEDIENERSTAMM=[
  {id:"team",name:"Team"},
  {id:"kc-0001",name:"Maja",memberNo:"KC-0001"},
  {id:"kc-0002",name:"Heidi",memberNo:"KC-0002"},
  {id:"kc-0003",name:"Puhbär",memberNo:"KC-0003"},
  {id:"kc-0004",name:"Balu",memberNo:"KC-0004"},
  {id:"kc-0005",name:"Bibi",memberNo:"KC-0005"},
  {id:"kc-0006",name:"Willi",memberNo:"KC-0006"},
  {id:"kc-0007",name:"Einhorn",memberNo:"KC-0007"},
  {id:"kc-0008",name:"Spock",memberNo:"KC-0008"},
  {id:"kc-0009",name:"Tigger",memberNo:"KC-0009"},
  {id:"kc-0010",name:"Pumuckl",memberNo:"KC-0010"},
  {id:"kc-0011",name:"Wickie",memberNo:"KC-0011"},
  {id:"kc-0012",name:"Nemo",memberNo:"KC-0012"},
  {id:"kc-0013",name:"Yoda",memberNo:"KC-0013"},
  {id:"kc-0014",name:"Bambi",memberNo:"KC-0014"},
  {id:"kc-0015",name:"Lillifee",memberNo:"KC-0015"},
  {id:"kc-0016",name:"Maus",memberNo:"KC-0016"},
  {id:"kc-0017",name:"Sandmann",memberNo:"KC-0017"},
  {id:"kc-0018",name:"Simba",memberNo:"KC-0018"}
].map(p=>({...p,code:`KCOPE1:${p.id}`}));
// 23.09.2026 (Betreiber: "Zeige auf den Bons den Bediener mit an - Pseudonym"): bisher stand auf
// Kundenbelegen immer nur "Team". Jetzt steht dort das Pseudonym, mit dem gebucht wurde (nie ein
// Klarname - an der Kasse gibt es nur Pseudonyme). Ohne angemeldeten Bediener bleibt es "Team".
function belegBediener(t){return String((t&&t.operator)||state.master.operatorName||"Team").trim()||"Team"}
Object.defineProperty(window,"KCBelegBediener",{get:()=>belegBediener(null),configurable:true}); // fuer den Gutscheinbon
const DEFAULTS = {workspaceButtons:null,clubName:"Köcheclub Werne",clubLogo:"",eventName:"Weihnachtsmarkt 2026",registerName:"Kasse 1",operatorName:"Team",operators:KC_BEDIENERSTAMM.map(p=>p.name),operatorProfiles:KC_BEDIENERSTAMM.map(p=>({...p})),requireOperatorConfirmation:false,pinLockEnabled:true,nextBon:123,depositRule:"automatic",showProductInfo:true,highlightAllergens:true,notificationProfile:"standard",buttonSize:"standard",articleColumns:"3",buttonMode:"image",showPrice:true,registerId:"KASSE-01",showStaff:true,showTip:true,showDeposit:true,showPrint:true,showMore:true,digitalBonEnabled:false,showChange:true,showCard:true,showAccount:true,showDiscount:true,showHappyHour:true,showRushMode:true,allowTraining:true,requireChangeFlow:false,abschlussErinnerungSek:30,rushMode:false,trainingMode:false,autoFavorites:true,groupColorMode:true,clubStreet:"",clubZip:"",clubCity:"",taxNumber:"",fiscalMode:"off",tseProvider:"",tseSerial:"",tseEntwicklungAktiv:false,tseRelayAdresse:"",superAdminAccess:null,healthMonitor:{enabled:true,level:"normal",autoRushProtection:true},receipt:{header:true,head1:"Köcheclub Werne",head2:"Weihnachtsmarkt",vat:"peritem",foot1:"Vielen Dank!",autoPrint:true}};
DEFAULTS.categoryOrder=null;
const OPTIONS={
  shot:{title:"Schuss wählen",choices:[
    {id:"none",name:"Ohne Schuss",price:0,icon:"✓"},
    {id:"rum",name:"Schuss Rum",price:1.00,icon:"R"},
    {id:"amaretto",name:"Schuss Amaretto",price:1.00,icon:"A"}
  ]},
  dip:{title:"Dip wählen",choices:[
    {id:"kartoffeldip",name:"Kartoffeldip",price:0,icon:"K"},
    
    {id:"ohne",name:"Ohne Dip",price:0,icon:"–"}
  ]}
};
const DEFAULT_PRODUCTS=[
 {id:"schussrum",taxRate:19,ageLimit:18,sortOrder:9000,name:"Schuss Rum",price:1,category:"Getränke",image:"assets/rum_version_3.png"},
 {id:"schussamaretto",taxRate:19,ageLimit:18,sortOrder:9001,name:"Schuss Amaretto",price:1,category:"Getränke",image:"assets/amaretto_version_3.png"},
 {id:"grot",taxRate:19,ageLimit:16,sortOrder:2,name:"Glühwein rot",price:3.50,category:"Getränke",image:"assets/gluehwein_version_3.png",color:"#8b1e24",info:{status:"approved",shortDescription:"Heißer roter Glühwein",ingredients:"Rotwein, Zucker, natürliche Gewürze",additives:"Keine Angaben",allergens:{sulphites:"contained"},important:"Alkoholhaltig. Optional mit Rum oder Amaretto.",manufacturer:"Weinkellerei Emil Kaub & Co KG",supplier:"Kaub 7104 „Luana Glühwein“",nutrition:{energyKj:355,energyKcal:85,fat:0,saturates:0,carbohydrate:9.5,sugars:9.5,protein:0.1,salt:0.01},source:"Lieferantenangabe",approvedAt:"2026-07-17"},optionGroup:"shot",depositComponents:[{id:"glass",name:"Glaspfand",price:2}]},
 {id:"gweiss",taxRate:19,ageLimit:16,sortOrder:3,name:"Glühwein weiß",price:3.50,category:"Getränke",image:"assets/gluehwein_weiss_version_3.png",color:"#a36a20",info:{status:"approved",shortDescription:"Heißer weißer Glühwein",ingredients:"Weißwein, Zucker, natürliche Gewürze",additives:"Keine Angaben",allergens:{sulphites:"contained"},important:"Alkoholhaltig. Optional mit Rum oder Amaretto.",manufacturer:"Weinkellerei Emil Kaub & Co KG",supplier:"Kaub 7301 „Weihnachtsmarkt Glühwein“ aus Weißwein",nutrition:{energyKj:350,energyKcal:84,fat:0,saturates:0,carbohydrate:9.2,sugars:9.2,protein:0.1,salt:0.01},source:"Lieferantenangabe",approvedAt:"2026-07-17"},optionGroup:"shot",depositComponents:[{id:"glass",name:"Glaspfand",price:2}]},
 {id:"feuer",taxRate:19,ageLimit:18,sortOrder:4,name:"Feuerzangenbowle",price:5.00,category:"Getränke",image:"assets/feuerzangenbowle_version_3.png",color:"#a43f18",info:{ingredients:"Rotwein, Gewürze, Zuckerhut, Rum",allergens:"Enthält Sulfite",important:"Alkoholhaltig. Zusätzlich Glaspfand und Feuerzangenpfand beachten."},depositComponents:[{id:"glass",name:"Glaspfand",price:2},{id:"tong",name:"Feuerzangenpfand",price:2}]},
 {id:"apfel",taxRate:19,sortOrder:6,name:"Apfelpunsch",price:2.50,category:"Getränke",image:"assets/apfelpunsch_version_3.png",info:{status:"incomplete",shortDescription:"Alkoholfreier Apfelpunsch mit Gewürzen",ingredients:"Naturtrüber Apfelsaft, Gewürze",additives:"Keine Angaben",allergens:{sulphites:"contained"},important:"Alkoholfrei (0 % vol).",manufacturer:"Weinkellerei Emil Kaub & Co KG",supplier:"Kaub 7602 „Kaub’s Weihnachtsapfel“",source:"Kaub-Preisliste 2026/27; Allergene: Händlerangabe Getränke Volz"},depositComponents:[{id:"glass",name:"Glaspfand",price:2}]},
 {id:"roterfeger",taxRate:19,sortOrder:5,name:"Roter Feger",price:2.50,category:"Getränke",image:"assets/roter_feger_version_3.png",color:"#b3202a",info:{status:"approved",shortDescription:"Alkoholfreier Früchtepunsch mit Glühweingewürz",ingredients:"Fruchtsäfte, Glühweingewürz",additives:"Keine Angaben",allergens:{sulphites:"contained"},important:"Alkoholfrei (0 % vol) - auch für Kinder geeignet.",manufacturer:"Weinkellerei Emil Kaub & Co KG",supplier:"Kaub 7601 „Roter Feger“",source:"Kaub-Preisliste 2026/27; Allergene: Händlerangabe Getränke Volz"},optionGroup:"shot",depositComponents:[{id:"glass",name:"Glaspfand",price:2}]},
 {id:"eier",taxRate:19,ageLimit:18,sortOrder:1,name:"Eierlikörpunsch",price:4.50,category:"Getränke",image:"assets/eierpunsch_version_3.png",info:{status:"incomplete",shortDescription:"Heißer Punsch aus Wein und Eierlikör mit Sahnehaube",ingredients:"Wein „Rebenschoppen“ halbtrocken (ALDI), Eierlikör „Advocaat“ 14 % vol (ALDI), Vanillezucker; Sahnehaube mit Backkakao",additives:"Keine Angaben",allergens:{eggs:"contained",sulphites:"contained",milk:"contained"},important:"Alkoholhaltig.",supplier:"ALDI",source:"Rezeptur des Vereins; Allergene: Eierlikör (Eigelb), Wein (Sulfite), Sahne (Milch)"},depositComponents:[{id:"glass",name:"Glaspfand",price:2}]},
 {id:"sauerkraut",taxRate:7,name:"Sauerkrauteintopf",price:5.50,category:"Speisen",image:"assets/sauerkraut_version_3.png",color:"#77643d",info:{ingredients:"Sauerkraut, Kartoffeln, Speck, Gewürze",allergens:"Kann Sellerie und Senf enthalten",important:"Heiß ausgegeben."}},
 {id:"sauerkrautmett",taxRate:7,name:"Sauerkrauteintopf + Mettwurst",price:7.00,category:"Speisen",image:"assets/sauerkraut_wurst_version_3.png",color:"#785332",info:{ingredients:"Sauerkrauteintopf mit Mettwurst",allergens:"Kann Sellerie, Senf und Spuren von Gluten enthalten",important:"Mettwurst separat im Bestand geführt."}},
 {id:"gruenkohl",taxRate:7,name:"Grünkohl",price:5.50,category:"Speisen",image:"assets/gruenkohl_version_3.png",color:"#315e35",info:{ingredients:"Grünkohl, Kartoffeln, Zwiebeln, Gewürze",allergens:"Kann Senf und Sellerie enthalten",important:"Heiß ausgegeben."}},
 {id:"gruenkohlmett",taxRate:7,name:"Grünkohl + Mettwurst",price:7.00,category:"Speisen",image:"assets/gruenkohl_wurst_version_3.png",color:"#365d36",info:{ingredients:"Grünkohlgericht mit Mettwurst",allergens:"Kann Senf, Sellerie und Spuren von Gluten enthalten",important:"Mettwurst separat im Bestand geführt."}},
 {id:"mettwurst",taxRate:7,name:"Mettwurst",price:1.50,category:"Speisen",image:"assets/mettwurst_version_3.png"},
 {id:"hering",taxRate:7,name:"Kartoffel mit Hering",price:4.50,category:"Speisen",image:"assets/hering_kartoffeln_version_3.png"},
 
 
 {id:"knirpsecreme",taxRate:7,name:"Kartoffel mit Kartoffelcreme",price:3.50,category:"Speisen",image:"assets/creme_kartoffeln_version_3.png",color:"#a66e24",info:{ingredients:"Kartoffeln, \u00d6l, Gew\u00fcrze, Kartoffelcreme",allergens:"Creme kann Milch und Milchprodukte enthalten"}},
 // Wertmarke als eigener Artikel: der VERKAUF einer Wertmarke laeuft damit ueber die
 // Kasse und ist zaehlbar. Das Einloesen ist etwas anderes - dafuer gibt es den
 // Zahlungsknopf unter MEHR, der noch nicht freigeschaltet ist.
 {id:"wertmarke",taxRate:0,name:"Wertmarke",price:5.00,category:"Sonstiges",image:"assets/wertmarke.svg",color:"#7c3aed",info:{important:"Vorab verkaufte Wertmarke. Das Einl\u00f6sen erfolgt sp\u00e4ter \u00fcber die Bezahlfunktion Wertmarke."}},
 {id:"glasplus",taxRate:19,name:"Glaspfand",price:2.00,category:"Pfand",image:"assets/pfand_aufschlag_version_3.png",manualDeposit:true,displayCategories:["Sonstiges"],hideInOwnCategory:true},
 {id:"zangeplus",taxRate:19,name:"Feuerzangenpfand",price:2.00,category:"Pfand",image:"assets/feuerzangenpfand_version_3.webp",manualDeposit:true,displayCategories:["Sonstiges"],hideInOwnCategory:true},
 {id:"glasminus",taxRate:19,name:"Glasrückgabe",price:-2.00,category:"Pfand",image:"assets/pfandrueckgabe_version_3.png"},
 {id:"zangeminus",taxRate:19,name:"Feuerzange Rückgabe",price:-2.00,category:"Pfand",image:"assets/feuerzangerueckgabe_version_3.webp"},
 {id:"glaszangebundleminus",taxRate:19,name:"Glas + Feuerzange Rückgabe",price:-4.00,category:"Pfand",image:"assets/glas_feuerzangerueckgabe_version_3.webp",color:"#9f1239",info:{shortDescription:"Komplettrückgabe von Pfandglas und Feuerzange"}},
 {id:"becher",taxRate:7,name:"Außer-Haus-Becher",price:1.00,category:"Sonstiges",image:"assets/becher_auth.jpg"}
];
// KC-SPEICHER-BESCHAEDIGT (r180, elfte Prüfung): War einer der Stammdaten-Einträge im Speicher des Tablets beschädigt (kein lesbares
// JSON oder falsche Art), startete die Kasse gar nicht (weißer Bildschirm). Jetzt startet sie mit den Standardwerten dieses Eintrags,
// hebt den beschädigten Inhalt unter "<Name>__beschaedigt" auf und sagt es deutlich - nie stillschweigend. Bons sind davon getrennt.
const KC_SPEICHER_SCHADEN=[];
// KC-NEBENDATEN-BESCHAEDIGT (r184, vierzehnte Prüfung): Ein beschädigtes Anzeigeprofil oder ein leerer Eintrag in Artikeln/Warengruppen
// verhinderte den Start; ein beschädigter Merker brach den Start mittendrin ab - verkaufen ging, X-Bericht und Abschluss nicht mehr.
// Listen werden jetzt auch Eintrag für Eintrag geprüft, Nebendaten laufen über denselben Schutz (Kopie aufgehoben, Meldung).
// art: "liste" = Liste von Datensätzen, "werte" = Liste einfacher Werte (z. B. Kennungen), "objekt" = Einstellungen.
function kcLagerLesen(key,art){
  const roh=localStorage.getItem(key);if(roh===null||roh==="")return null;
  let v;try{v=JSON.parse(roh)}catch(e){v=undefined}
  const passt=v===null||(art==="liste"||art==="werte"?Array.isArray(v):(!!v&&typeof v==="object"&&!Array.isArray(v)));
  if(v===undefined||!passt){KC_SPEICHER_SCHADEN.push(key);try{localStorage.setItem(key+"__beschaedigt",roh)}catch(e){console.warn("Beschädigter Speicher nicht aufgehoben",key)}return null}
  if(Array.isArray(v)){
    const heil=v.filter(x=>x!==null&&x!==undefined&&(art==="werte"||(typeof x==="object"&&!Array.isArray(x))));
    if(heil.length!==v.length){KC_SPEICHER_SCHADEN.push(key);try{localStorage.setItem(key+"__beschaedigt",roh)}catch(e){console.warn("Beschädigter Speicher nicht aufgehoben",key)}return heil.length?heil:null}
  }
  return v;
}
// KC-GELDABLAGE-BESCHAEDIGT (r182, zwölfte Prüfung): Die Warnung galt nur für Stammdaten. War eine Geld-Ablage beschädigt (Trinkgeld,
// Spenden, Gutscheine, Wechselgeld, Entnahmen, Abschlüsse), galt sie still als leer - Trinkgeld 0, Gutscheine weg, letzter Abschluss
// vergessen. Jetzt wird das beim Start geprüft, der beschädigte Inhalt unter "<Name>__beschaedigt" aufgehoben und deutlich gemeldet.
const KC_GELD_SCHADEN=[];
const KC_GELD_ABLAGEN={kc_tip_records:"Trinkgeld",kc_donation_records:"Spenden",kc_vouchers_v1:"Gutscheine",kc_cash_movements:"Wechselgeld und Bargeld-Übernahmen",kc_cash_withdrawals_v018:"Entnahmen",kc_closings:"Tagesabschlüsse",kc_closings_schulung:"Übungs-Abschlüsse"};
// KC-GELDABLAGE-SCHADEN-BLEIBT-SICHTBAR (r183, dreizehnte Prüfung): 1. Die Warnung war nach der nächsten Buchung beim Neuladen weg und
// der Abschluss trug keinen Hinweis. Der Schaden bleibt jetzt vermerkt (kc_geld_schaden_v1), bis eine Sicherung zurückgespielt oder
// trotz Rückfrage abgeschlossen wurde - dann steht er im Abschluss (datenSchaden). 2. Einzelne kaputte Einträge in einer sonst lesbaren
// Liste (leer, Betrag keine Zahl) ließen Bericht und Abschluss abbrechen bzw. das Soll wurde 0. Sie werden aussortiert und gemeldet.
const KC_SCHADEN_OFFEN="kc_geld_schaden_v1";
const KC_GELD_BETRAEGE={kc_tip_records:["amount"],kc_donation_records:["amount"],kc_vouchers_v1:["amount","balance"],kc_cash_movements:["total"],kc_cash_withdrawals_v018:["amount"]};
function kcGeldEintragHeil(key,x){return !!x&&typeof x==="object"&&!Array.isArray(x)&&(KC_GELD_BETRAEGE[key]||[]).every(f=>x[f]===undefined||x[f]===null||Number.isFinite(Number(x[f])))}
function kcSchadenOffen(){try{const o=JSON.parse(localStorage.getItem(KC_SCHADEN_OFFEN)||"{}");return o&&typeof o==="object"&&!Array.isArray(o)?o:{}}catch(e){return {}}}
// Welche Schäden diese Kasse betreffen: die Schulungskasse kümmert sich nur um ihre Übungs-Abschlüsse, die echte um alles andere.
function kcSchadenListe(){return KC_GELD_SCHADEN.filter(k=>(k==="kc_closings_schulung")===(window.KC_SCHULUNG_FEST===true))}
function kcSchadenNamen(){return kcSchadenListe().map(k=>KC_GELD_ABLAGEN[k])}
window.kcSchadenNamen=kcSchadenNamen;
function kcSchadenErledigt(schluessel){
  try{const o=kcSchadenOffen();schluessel.forEach(k=>{delete o[k];const i=KC_GELD_SCHADEN.indexOf(k);if(i>=0)KC_GELD_SCHADEN.splice(i,1)});
    if(Object.keys(o).length)localStorage.setItem(KC_SCHADEN_OFFEN,JSON.stringify(o));else localStorage.removeItem(KC_SCHADEN_OFFEN)}catch(e){console.warn("Schadensvermerk",e)}
}
Object.keys(KC_GELD_ABLAGEN).forEach(key=>{try{
  const roh=localStorage.getItem(key);if(roh===null||roh==="")return;
  let v;try{v=JSON.parse(roh)}catch(e){v=undefined}
  const heil=Array.isArray(v)?v.filter(x=>kcGeldEintragHeil(key,x)):[];
  if(Array.isArray(v)&&heil.length===v.length)return;
  KC_GELD_SCHADEN.push(key);
  try{
    // erste Beschädigung bleibt aufgehoben, eine spätere liegt daneben; erst wenn die Kopie liegt, wird die Ablage auf das Lesbare gesetzt
    const kopie=localStorage.getItem(key+"__beschaedigt");
    if(kopie===null)localStorage.setItem(key+"__beschaedigt",roh);else if(kopie!==roh)localStorage.setItem(key+"__beschaedigt_neu",roh);
    const offen=kcSchadenOffen();if(!offen[key])offen[key]={seit:new Date().toISOString()};
    localStorage.setItem(KC_SCHADEN_OFFEN,JSON.stringify(offen));
    localStorage.setItem(key,JSON.stringify(heil));
  }catch(e){console.warn("Beschädigte Geld-Ablage nicht aufgehoben",key)}
}catch(e){/* Speicher nicht lesbar - die Kasse meldet das an anderer Stelle */}});
Object.keys(kcSchadenOffen()).forEach(k=>{if(KC_GELD_ABLAGEN[k]&&!KC_GELD_SCHADEN.includes(k))KC_GELD_SCHADEN.push(k)});
// KC-NEBENDATEN-BESCHAEDIGT: was die Kasse beim Start nicht selbst liest, wird hier einmal geprüft, damit ein Schaden gemeldet wird.
const KC_NEBENDATEN={kc_pos_display_profile_v014:"Anzeigeprofil (es werden alle Artikel gezeigt)",kc_offer_overrides_v100:"von Hand gestartete Angebote",kc_admin_audit_v017:"Verwaltungsprotokoll",kc_admin_changes_v017:"Änderungsprotokoll",kc_cash_import_audit:"Protokoll der Bargeld-Übernahmen",kc_cash_used_transfers:"Merkliste eingelesener Bargeld-Übergaben",kc_pos_exchange_used:"Merkliste eingelesener Austauschpakete",kc_account_master_v029:"Kundenkonten",kc_account_events_v029:"Buchungen auf Kundenkonten",kc_account_invoices_v029:"Rechnungen zu Kundenkonten"};
["kc_admin_audit_v017","kc_admin_changes_v017","kc_cash_import_audit","kc_account_master_v029","kc_account_events_v029","kc_account_invoices_v029"].forEach(k=>kcLagerLesen(k,"liste"));
["kc_cash_used_transfers","kc_pos_exchange_used"].forEach(k=>kcLagerLesen(k,"werte"));
const kcSpeicherSchadenMelden=()=>setTimeout(()=>{
  if(KC_GELD_SCHADEN.length){
    const text=`Gespeicherte Kassendaten waren beschädigt: ${KC_GELD_SCHADEN.map(k=>KC_GELD_ABLAGEN[k]).join(", ")}. Diese Angaben fehlen jetzt in X-Bericht und Tagesabschluss. Bitte NICHT abschließen und den Kassenwart holen (Sicherung zurückspielen). Bons sind davon nicht betroffen.`;
    try{setSystemHint(text,"warn")}catch(e){}
    try{showMessage("Kassendaten beschädigt","",text)}catch(e){console.error(text)}
  }
  const neben=[...new Set(KC_SPEICHER_SCHADEN.filter(k=>KC_NEBENDATEN[k]).map(k=>KC_NEBENDATEN[k]))],stamm=KC_SPEICHER_SCHADEN.filter(k=>!KC_NEBENDATEN[k]);
  if(neben.length){
    const text=`Gespeicherte Nebendaten waren beschädigt: ${neben.join(", ")}. Die Kasse läuft weiter, das Beschädigte ist aufgehoben. Bons und Bargeld sind davon nicht betroffen. Bitte dem Kassenwart sagen.`;
    try{setSystemHint(text,"warn")}catch(e){}
    if(!KC_GELD_SCHADEN.length&&!stamm.length)try{showMessage("Nebendaten beschädigt","",text)}catch(e){console.error(text)}
  }
  if(!stamm.length)return;
  const worte={kc_products_v050:"Artikel",kc_groups_v050:"Warengruppen",kc_packages_v100:"Kombi-Pakete",kc_offers_v100:"Angebote",kc_master_v040:"Einstellungen der Kasse",kc_master_v030:"Einstellungen der Kasse"};
  const was=[...new Set(stamm.map(k=>worte[k]||k))].join(", ");
  const text=`Gespeicherte Daten waren beschädigt: ${was}. Die Kasse läuft dafür mit Standardwerten bzw. ohne die beschädigten Einträge. Bitte Stammdaten vom Kassen-PC neu holen und Preise prüfen, bevor kassiert wird.`;
  try{setSystemHint(text,"warn")}catch(e){}
  try{showMessage("Speicher beschädigt","",text)}catch(e){console.error(text)}
},1200);
// Die Kasse wird nachgeladen, wenn die Seite schon fertig ist - dann kommt kein "load" mehr.
if(document.readyState==="complete")kcSpeicherSchadenMelden();else window.addEventListener("load",kcSpeicherSchadenMelden);
let PRODUCTS=kcLagerLesen("kc_products_v050","liste")||DEFAULT_PRODUCTS;
// KC-MWST-PAKET (19.12.2026): Bei den eingebauten Standardartikeln der Kasse fehlte der Steuersatz (u. a. bei allen Speisen) -
// ohne Artikelpaket vom PC-Manager stand auf keinem Bon ein Satz. Gespeicherte Artikel ohne Satz bekommen ihn hier aus dem
// Standardstamm DERSELBEN Artikelkennung. Ein vorhandener Satz (z. B. aus dem PC-Manager) wird nie verändert; nichts wird geraten.
try{let ergaenzt=0;PRODUCTS.forEach(p=>{if(p&&(p.taxRate===undefined||p.taxRate===null||p.taxRate==="")){const d=DEFAULT_PRODUCTS.find(x=>x.id===p.id);if(d&&Number.isFinite(Number(d.taxRate))){p.taxRate=Number(d.taxRate);ergaenzt++}}});if(ergaenzt&&localStorage.getItem("kc_products_v050"))localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS))}catch(e){console.warn("Steuersatz-Nachpflege",e)}
// 14.10.2026 (Betreiber: "Sind jetzt alle Daten drin und werden bei der naechsten Kassenanmeldung uebernommen?") -
// BEFUND bei der Pruefung: der Stammdaten-Abgleich ersetzt die Artikel der Kasse komplett durch die des PC-Managers. Fuehrte
// der Manager zu einem Artikel GAR KEINE Produktinformation, verschwanden die Angaben, die die Kasse selbst kannte
// (z. B. Feuerzangenbowle "Enthaelt Sulfite", Gruenkohl/Sauerkraut Senf/Sellerie) - Allergene waren dann am Stand
// unsichtbar. Jetzt: ist die Information vom Manager leer, gilt die bekannte Angabe aus der Grundausstattung der Kasse.
// Was der Manager pflegt, hat immer Vorrang - ersetzt wird nur eine komplett leere Information.
function produktInfoHatInhalt(i){if(!i||typeof i!=="object")return false;const n=i.nutrition||{};
  return [i.ingredients,i.legacyAllergens,i.shortDescription].some(x=>String(x||"").trim())||(typeof i.allergens==="string"&&i.allergens.trim())
    ||(i.allergens&&typeof i.allergens==="object"&&Object.values(i.allergens).some(v=>v==="contained"||v==="traces"))
    ||(String(i.additives||"").trim()&&!/^keine angaben?$/i.test(String(i.additives).trim()))||Object.values(n).some(v=>v!==null&&v!==""&&v!==undefined)}
if(PRODUCTS!==DEFAULT_PRODUCTS)PRODUCTS.forEach(p=>{if(produktInfoHatInhalt(p.info))return;const d=DEFAULT_PRODUCTS.find(x=>x.id===p.id);if(d&&produktInfoHatInhalt(d.info))p.info=JSON.parse(JSON.stringify(d.info))});
// Außer-Haus-Becher als Zweitplatzierung: Stammdaten/Auswertung bleiben "Sonstiges",
// zusaetzlich erscheint derselbe Artikel unter "Speisen" als Schnellzugriff.
{
  const becher=PRODUCTS.find(p=>p.id==="becher");
  if(becher){
    let geaendert=false;
    if(becher.category!=="Sonstiges"){becher.category="Sonstiges";geaendert=true}
    const extra=Array.isArray(becher.displayCategories)?becher.displayCategories:[];
    if(!extra.includes("Speisen")){becher.displayCategories=[...new Set([...extra,"Speisen"])];geaendert=true}
    // 22.09.2026 (Betreiber-Wunsch): echtes Foto des Außer-Haus-Bechers statt Platzhalterbild -
    // bereits laufende Geraete haben den alten Bildpfad noch in ihrem localStorage gespeichert
    // und wuerden ihn sonst dauerhaft behalten, obwohl DEFAULT_PRODUCTS laengst geaendert ist.
    if(becher.image!=="assets/becher_auth.jpg"){becher.image="assets/becher_auth.jpg";geaendert=true}
    // 19.12.2026 (Betreiber/Steuer: Thermobecher als Speisenverpackung, KC-BECHER-MWST): Verkauf mit 7 %.
    // Einmalig je Gerät auch einen alten 19-%-Wert aus dem früheren Katalog umstellen; danach bleibt ein im PC-Manager gepflegter Satz.
    if(becher.taxRate===undefined||becher.taxRate===null||becher.taxRate===""||(!localStorage.getItem("kc_becher_mwst7_v1")&&Number(becher.taxRate)!==7)){becher.taxRate=7;geaendert=true}
    localStorage.setItem("kc_becher_mwst7_v1","1");
    if(geaendert)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
  }
}
// 19.12.2026 (Betreiber/Steuer, KC-PFAND-MWST): Glas- und Feuerzangenpfand samt Rückgaben mit 19 %. Die Rückgabe ist eine
// Entgeltminderung (§ 17 UStG) und korrigiert die beim Verkauf vereinnahmte Umsatzsteuer – mit 0 % ging das nicht.
// Einmalig je Gerät: der frühere Standard 0 % (oder kein Satz) wird 19 %; danach bleibt, was im PC-Manager gepflegt wird.
if(!localStorage.getItem("kc_pfand_mwst19_v1")){
  let geaendert=false;
  for(const p of PRODUCTS){if(!["glasplus","zangeplus","glasminus","zangeminus","glaszangebundleminus"].includes(p.id))continue;
    if(p.taxRate===undefined||p.taxRate===null||p.taxRate===""||Number(p.taxRate)===0){p.taxRate=19;geaendert=true}}
  if(geaendert)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
  localStorage.setItem("kc_pfand_mwst19_v1","1");
}
// 30.09.2026 (Betreiber: "Pack die beiden Plus-Positionen in der Pfandgruppe unter Sonstiges, sonst
// vertut man sich zu schnell"): Glaspfand und Feuerzangenpfand (+2 EUR) stehen nicht mehr neben den
// Rueckgaben (-2 EUR), sondern unter "Sonstiges". NUR die Anzeige - Warengruppe bleibt "Pfand", damit
// Pfandzaehlung im Abschluss, Rabattsperre und Auswertung genau wie bisher laufen. Die "+"-Taste an den
// Getraenken bucht das Pfand weiter automatisch. Einmalig umgestellt (Merker), damit eine spaetere
// eigene Einstellung im Artikelstamm nicht bei jedem Start wieder ueberschrieben wird.
// 07.10.2026: Der Merker allein reichte nicht - der PC-Manager sendet die ganze Artikelliste, und ein vor dem
// 07.10. gesendeter Stand kennt "displayCategories" noch nicht; damit standen die Plus-Positionen nach dem
// naechsten Abgleich wieder in "Pfand". Deshalb zusaetzlich: Fehlt die Angabe am Artikel GANZ (alter Stand),
// gilt diese Vorgabe. Eine bewusste Einstellung aus dem Manager (auch eine leere Liste) bleibt unangetastet.
try{
  if(!localStorage.getItem("kc_pfand_plus_unter_sonstiges_v1")||["glasplus","zangeplus"].some(id=>{const p=PRODUCTS.find(x=>x.id===id);return p&&p.category==="Pfand"&&!Array.isArray(p.displayCategories)})){
    let geaendert=false;
    for(const id of ["glasplus","zangeplus"]){
      const p=PRODUCTS.find(x=>x.id===id);
      if(!p||p.category!=="Pfand")continue;
      if(localStorage.getItem("kc_pfand_plus_unter_sonstiges_v1")&&Array.isArray(p.displayCategories))continue;
      const extra=Array.isArray(p.displayCategories)?p.displayCategories:[];
      p.displayCategories=[...new Set([...extra,"Sonstiges"])];p.hideInOwnCategory=true;geaendert=true;
    }
    if(geaendert)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
    localStorage.setItem("kc_pfand_plus_unter_sonstiges_v1","1");
  }
}catch(e){}
// 07.10.2026 (Betreiber: "Baue mir noch die 3 Pfandartikel Glas, Zange, beides kombiniert in die Gruppe
// Getraenke unten drunter, den Rest so lassen"): die drei Rueckgaben erscheinen ZUSAETZLICH unter
// "Getraenke", ganz unten (nach Schuss Rum/Amaretto). In "Pfand" bleiben sie unveraendert; Warengruppe
// bleibt "Pfand" (Pfandzaehlung, Rabattsperre, Auswertung wie bisher). Einmalig per Merker, damit eine
// spaetere eigene Einstellung im Artikelstamm nicht bei jedem Start ueberschrieben wird.
try{
  // Wie oben: auch nach einem Abgleich mit einem alten Manager-Stand (Angabe fehlt ganz) wieder setzen.
  const RUECKGABEN=[["glasminus",9100],["zangeminus",9101],["glaszangebundleminus",9102]];
  const merker=!!localStorage.getItem("kc_pfand_rueckgabe_unter_getraenke_v1");
  if(!merker||RUECKGABEN.some(([id])=>{const p=PRODUCTS.find(x=>x.id===id);return p&&p.category==="Pfand"&&!Array.isArray(p.displayCategories)})){
    let geaendert=false;
    RUECKGABEN.forEach(([id,reihe])=>{
      const p=PRODUCTS.find(x=>x.id===id);
      if(!p||p.category!=="Pfand")return;
      if(merker&&Array.isArray(p.displayCategories))return;
      const extra=Array.isArray(p.displayCategories)?p.displayCategories:[];
      if(!extra.includes("Getränke")){p.displayCategories=[...new Set([...extra,"Getränke"])];geaendert=true}
      if(!(p.sortOrder>0)){p.sortOrder=reihe;geaendert=true}
    });
    if(geaendert)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
    localStorage.setItem("kc_pfand_rueckgabe_unter_getraenke_v1","1");
  }
}catch(e){}
// 22.09.2026 (Betreiber-Wunsch): "Freie Zahlung" fuer Artikel ohne eigene Kassentaste (z.B.
// eine einzelne Feuerzange, eine Tuete Plaetzchen) - Betrag am Zahlenblock eingeben statt fuer
// jeden Einzelfall einen eigenen Knopf anzulegen. Bereits gespeicherte Artikellisten kennen
// diesen Artikel noch nicht - wird hier einmalig nachgetragen, ohne sonst etwas anzufassen.
if(!PRODUCTS.find(p=>p.id==="freie-zahlung")){
  PRODUCTS.push({id:"freie-zahlung",name:"Freie Zahlung",price:0,category:"Sonstiges",image:"assets/divers.svg",color:"#596675",isFreieZahlung:true,info:{important:"Öffnet die Betragseingabe für Artikel ohne eigene Taste. Der Warenkorb zeigt dafür „Divers“."}});
  localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
}
// 20.09.2026: Betreiberregel fuer halbe Portionen.
// Alle Speisen und Getraenke bekommen den 1/2-Knopf. Pfand und Außer-Haus-Gefaesse bleiben
// ausgeschlossen. Bereits bewusst gepflegte Halbpreise bleiben bestehen; fehlt einer, wird
// einmalig 50 % des normalen Verkaufspreises gesetzt.
{
  let geaendert=false;
  const ausgeschlossen=p=>{const text=`${p?.id||""} ${p?.name||""}`.toLowerCase();return p?.category==="Pfand"||/außer[- ]?haus|ausser[- ]?haus|becher|gefäß|gefaess/.test(text)};
  // KC-KASSE-HALB-GRUPPENKENNZEICHEN (r182, zwölfte Prüfung): Der PC-Manager kennzeichnet die Gruppen für halbe Portionen seit r181
  // mit halfGroup - die Kasse sah aber weiter nur auf die Namen „Speisen“/„Getränke“ und nahm nach dem Umbenennen der Gruppe
  // allen Artikeln die halbe Portion. Jetzt gilt zusätzlich das Kennzeichen der gespeicherten Warengruppen.
  const kcHalbGruppen=new Set(["Speisen","Getränke"]);
  try{const g=JSON.parse(localStorage.getItem("kc_groups_v050")||"null");if(Array.isArray(g))g.forEach(x=>{if(x&&x.halfGroup===true&&x.name)kcHalbGruppen.add(String(x.name))})}catch(e){/* beschädigt: es gelten die Standardnamen */}
  PRODUCTS.forEach(p=>{
    const erlaubt=kcHalbGruppen.has(p.category)&&!ausgeschlossen(p)&&Number(p.price||0)>0;
    if(erlaubt){
      if(p.halfAllowed!==true){p.halfAllowed=true;geaendert=true}
      if(!(Number(p.halfPrice||0)>0)){p.halfPrice=Math.round(Number(p.price||0)*50)/100;geaendert=true}
    }else if(p.halfAllowed===true||Number(p.halfPrice||0)!==0){
      p.halfAllowed=false;p.halfPrice=0;geaendert=true;
    }
  });
  if(geaendert)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
}
const REQUIRED_DEPOSIT_RETURNS=[
 {id:"glasminus",taxRate:19,name:"Glasrückgabe",price:-2.00,category:"Pfand",image:"assets/pfandrueckgabe_version_3.png",color:"#9f1239"},
 {id:"zangeminus",taxRate:19,name:"Feuerzange Rückgabe",price:-2.00,category:"Pfand",image:"assets/feuerzangerueckgabe_version_3.webp",color:"#9f1239",info:{shortDescription:"Einzelrückgabe Feuerzange"}},
 {id:"glaszangebundleminus",taxRate:19,name:"Glas + Feuerzange Rückgabe",price:-4.00,category:"Pfand",image:"assets/glas_feuerzangerueckgabe_version_3.webp",color:"#9f1239",info:{shortDescription:"Komplettrückgabe von Pfandglas und Feuerzange"}}
];
let depositReturnMigration=false;
for(const required of REQUIRED_DEPOSIT_RETURNS){const existing=PRODUCTS.find(p=>p.id===required.id);if(!existing){PRODUCTS.push(required);depositReturnMigration=true}else if(required.id!=="glasminus"&&String(existing.image||"").includes("amaretto_auth")){existing.image=required.image;existing.info=required.info;depositReturnMigration=true}}
if(depositReturnMigration)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
// 26.11.2026 (Betreiber: „Großer Fehler. Auf den Kassen wird das Pfand nicht sofort draufgerechnet“, KC-KASSE-PFAND-GLAS):
// Im PC-Manager fehlte bei Glühwein rot/weiß, Eierlikörpunsch, Apfelpunsch und Roter Feger das Pfand – „Stammdaten senden“
// ersetzte die Artikel der Kasse und damit auch ihr Glaspfand durch „keins“. Die Kasse rechnete nur noch den Getränkepreis.
// Sicherheitsnetz bei JEDEM Start: Ein Getränk, das laut Grundstand im Glas ausgegeben wird (Pfand in DEFAULT_PRODUCTS) und
// überhaupt kein Pfand mehr hat, bekommt das Pfand aus dem Grundstand zurück. Ein vom Manager gesendetes Pfand (anderer Betrag,
// weitere Teile) bleibt unangetastet.
{let pfandNeu=false;for(const p of PRODUCTS){const grund=DEFAULT_PRODUCTS.find(d=>d.id===p.id);const soll=(grund?.depositComponents||[]).filter(d=>Number(d.price)>0);
  if(!soll.length||(p.depositComponents||[]).some(d=>Number(d?.price)>0))continue;p.depositComponents=soll.map(d=>({...d}));pfandNeu=true}
 if(pfandNeu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS))}

// Freigegebene Speisenbilder und Preise auf bereits gespeicherte Artikel anwenden.
// Ohne das behielte eine Kasse, die den Artikel schon im Speicher hat, das alte
// Ersatzbild und den alten Preis - der Neustand waere nur auf einem frischen Geraet zu
// sehen. Es werden ausschliesslich diese Felder gesetzt, sonst nichts.
{const patches={zangeplus:{image:"assets/feuerzangenpfand_version_3.webp"},zangeminus:{image:"assets/feuerzangerueckgabe_version_3.webp"},glaszangebundleminus:{image:"assets/glas_feuerzangerueckgabe_version_3.webp"},mettwurst:{image:"assets/mettwurst_auth.webp"},hering:{image:"assets/hering_kartoffeln_auth.webp"},knirpsecreme:{image:"assets/kartoffelcreme_auth.webp"},
};
// 03.09.2026, vom Betreiber bestaetigt: Bei Gluehwein rot/weiss, Eierlikoerpunsch und Apfelpunsch stand der
// Preis MIT Pfand als Artikelpreis. Weil die Kasse das Pfand automatisch draufrechnet, wurde es zweimal
// berechnet - der Gast zahlte 2,00 EUR zu viel je Glas. Das Pfand kommt aus depositComponents.
// Der Rote Feger wird ebenfalls mit Schuss verkauft (Rum oder Amaretto, je 1,00 EUR).
let changed=false;for(const product of PRODUCTS){const patch=patches[product.id];if(!patch)continue;for(const [key,value] of Object.entries(patch)){if(product[key]!==value){product[key]=value;changed=true}}}
// 07.10.2026 (Betreiber: "normalerweise bestueckt nur der Manager die Kassen ... nicht automatisch
// ueberschreiben"): Die Preise oben wurden bisher bei JEDEM Start fest gesetzt - ein im PC-Manager
// geaenderter Preis fuer diese Artikel kam dadurch nie an der Kasse an. Jetzt wird nur noch der alte
// FALSCHE Preis mit eingerechnetem Glaspfand (+2,00 EUR) korrigiert; jeder andere Preis vom Manager gilt.
{const FALSCH_MIT_PFAND={grot:[5.50,3.50],gweiss:[5.50,3.50],eier:[6.50,4.50],apfel:[4.50,2.50]};
 for(const product of PRODUCTS){const k=FALSCH_MIT_PFAND[product.id];if(k&&Math.abs(Number(product.price)-k[0])<0.001){product.price=k[1];changed=true}}
 // Hering/Kartoffelcreme: Preiskorrektur vom 03.09. nur noch EINMAL je Geraet, danach gilt der Manager.
 if(!localStorage.getItem("kc_preis_hering_creme_v1")){for(const [id,preis] of [["hering",4.50],["knirpsecreme",3.50]]){const p=PRODUCTS.find(x=>x.id===id);if(p&&p.price!==preis){p.price=preis;changed=true}}localStorage.setItem("kc_preis_hering_creme_v1","1")}
 // Schuss-Auswahl (Rum/Amaretto) am Roten Feger (03.09.) und am Apfelpunsch (07.10., Betreiber: "bei Apfelpunsch
 // muss noch ein Pluszeichen wegen Amaretto und Rum dazu") nur setzen, wenn die Angabe GANZ fehlt (alter
 // Stand). "Keine" aus dem PC-Manager (leerer Wert) bleibt bestehen.
 for(const id of ["roterfeger","apfel"]){const p=PRODUCTS.find(x=>x.id===id);if(p&&p.optionGroup===undefined){p.optionGroup="shot";changed=true}}}
// 16.11.2026 (Betreiber: "trage auch alles in die Kasse ein und in PC Manager ... damit schon mal alles stimmt"):
// Allergene/Zutaten Weihnachtsmarkt 2026 EINMALIG je Geraet nachtragen. Quellen: Etiketten Kaub (Roter Feger,
// Weihnachtsapfel: keine Allergene, KEINE Sulfite), Luana/Weihnachtsmarkt-Gluehwein (Sulfite, Kaliumsorbat),
// Betreiberangaben (Gruenkohl mit Haferflocken = Gluten, Heringsstip = Fisch/Ei/Milch/Senf, Mettendchen = Senf,
// Sellerie moeglich). Nur die genannten Allergene werden gesetzt; alle anderen Angaben des Artikels bleiben.
// Danach gilt wieder, was im PC-Manager gepflegt wird.
{const MERK="kc_artikelinfo_wm2026_v1";if(!localStorage.getItem(MERK)){const NACHTRAG={
  roterfeger:{allergens:{gluten:"not-contained",crustaceans:"not-contained",eggs:"not-contained",fish:"not-contained",peanuts:"not-contained",soy:"not-contained",milk:"not-contained",nuts:"not-contained",celery:"not-contained",mustard:"not-contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Keine deklarationspflichtigen Allergene laut Etikett (Kaub „Roter Feger“).",additives:"Säuerungsmittel Citronensäure (laut Etikett)"},
  apfel:{allergens:{gluten:"not-contained",crustaceans:"not-contained",eggs:"not-contained",fish:"not-contained",peanuts:"not-contained",soy:"not-contained",milk:"not-contained",nuts:"not-contained",celery:"not-contained",mustard:"not-contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Keine deklarationspflichtigen Allergene laut Etikett (Kaub’s Weihnachtsapfel).",additives:"Ohne Farb- und Konservierungsstoffe (laut Etikett)"},
  grot:{allergens:{...{gluten:"not-contained",crustaceans:"not-contained",eggs:"not-contained",fish:"not-contained",peanuts:"not-contained",soy:"not-contained",milk:"not-contained",nuts:"not-contained",celery:"not-contained",mustard:"not-contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},sulphites:"contained"},legacyAllergens:"Enthält Sulfite.",additives:"Konservierungsstoff und Antioxidationsmittel: Sulfite; Konservierungsstoff: Kaliumsorbat (laut Etikett Luana Glühwein)"},
  gweiss:{allergens:{...{gluten:"not-contained",crustaceans:"not-contained",eggs:"not-contained",fish:"not-contained",peanuts:"not-contained",soy:"not-contained",milk:"not-contained",nuts:"not-contained",celery:"not-contained",mustard:"not-contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},sulphites:"contained"},legacyAllergens:"Enthält Sulfite.",additives:"Konservierungsstoff und Antioxidationsmittel: Sulfite; Konservierungsstoff: Kaliumsorbat (laut Etikett Weihnachtsmarkt Glühwein Weiß)"},
  eier:{allergens:{eggs:"contained",milk:"contained",sulphites:"contained"},legacyAllergens:"Enthält Ei, Milch und Sulfite."},
  feuer:{allergens:{sulphites:"contained"},legacyAllergens:"Enthält Sulfite."},
  gruenkohl:{allergens:{gluten:"contained",mustard:"traces",celery:"traces"},legacyAllergens:"Enthält Gluten (Haferflocken). Kann Senf und Sellerie enthalten.",ingredients:"Grünkohl, Kartoffeln, Zwiebeln, Haferflocken, Gewürze"},
  gruenkohlmett:{allergens:{gluten:"contained",mustard:"contained",celery:"traces"},legacyAllergens:"Enthält Gluten (Haferflocken) und Senf (Mettendchen). Kann Sellerie enthalten.",ingredients:"Grünkohleintopf (Grünkohl, Kartoffeln, Zwiebeln, Haferflocken, Gewürze) mit geräuchertem Mettendchen",additives:"Konservierungsstoff (Natriumnitrit/Nitritpökelsalz), Antioxidationsmittel (Ascorbat) – übliche Angaben für geräucherte Mettenden, am Etikett prüfen"},
  sauerkraut:{allergens:{mustard:"traces",celery:"traces"},legacyAllergens:"Kann Senf und Sellerie enthalten."},
  sauerkrautmett:{allergens:{mustard:"contained",celery:"traces",gluten:"traces"},legacyAllergens:"Enthält Senf (Mettendchen). Kann Sellerie und Spuren von Gluten enthalten.",ingredients:"Sauerkrauteintopf (Sauerkraut, Kartoffeln, Speck, Gewürze) mit geräuchertem Mettendchen",additives:"Konservierungsstoff (Natriumnitrit/Nitritpökelsalz), Antioxidationsmittel (Ascorbat) – übliche Angaben für geräucherte Mettenden, am Etikett prüfen"},
  knirpsecreme:{allergens:{milk:"traces"},legacyAllergens:"Creme kann Milch und Milchprodukte enthalten."},
  hering:{allergens:{fish:"contained",eggs:"contained",milk:"contained",mustard:"contained"},legacyAllergens:"Enthält Fisch, Ei, Milch und Senf.",ingredients:"Kartoffeln, Heringsstip"},
  mettwurst:{allergens:{mustard:"contained",celery:"traces"},legacyAllergens:"Enthält Senf. Kann Sellerie enthalten.",ingredients:"Geräucherte Mettendchen",additives:"Konservierungsstoff (Natriumnitrit/Nitritpökelsalz), Antioxidationsmittel (Ascorbat) – übliche Angaben für geräucherte Mettenden, am Etikett prüfen"}
};let neu=false;
 for(const a of PRODUCTS){const n=NACHTRAG[a.id];if(!n)continue;let alt=(a.info&&typeof a.info==="object")?a.info:{};
  // Verdorbene Daten ("[object Object]") wie in sanitizeProduct zuerst aus der Grundausstattung wiederherstellen,
  // sonst gingen Freigabestatus, Kurzbeschreibung und Naehrwerte verloren.
  if(alt.allergens==="[object Object]"){const std=DEFAULT_PRODUCTS.find(x=>x.id===a.id);if(std&&std.info&&typeof std.info==="object")alt={...std.info}}
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  a.info={...alt,...n,allergens:{...al,...n.allergens},contents:n.additives||alt.contents||alt.additives||"",source:[alt.source,"Allergen-Nachtrag 16.11.2026 (Etiketten/Betreiber)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));localStorage.setItem(MERK,"1")}}
// 18.11.2026 (Betreiber: „alles muss soweit auf den neuesten Stand, wie Daten bekannt sind“): Zweiter Nachtrag, EINMALIG je Geraet.
// Quellen: Rezepte in Supabase (kc_manager_recipe_ingredients: Gruenkohl mit Senf, Kassler, Bauchspeck, Schmelzflocken, CHEF Gemuesefond;
// Sauerkraut mit Kassler, Bauchspeck, CHEF Gemuesefond), Nestle Professional CHEF Gemuesefond (Aromen mit Weizen, Sellerie; kann Senf, Soja,
// Milch, Eier enthalten), Betreiber: Senf im Gruenkohl sicher, Heringsstipp-Rezept. Zusatzstoffe aus Kassler/Speck sind uebliche Angaben.
{const MERK="kc_artikelinfo_wm2026_v2";if(!localStorage.getItem(MERK)){const NACHTRAG={
  gruenkohl:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Hafer, Weizen), Senf, Sellerie. Kann Ei, Soja, Milch enthalten.",ingredients:"Grünkohl, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Schmelzflocken (Hafer), Senf, Zucker, Gemüsefond (CHEF: mit Weizen, Sellerie), Salz, Pfeffer, Wasser",additives:"Konservierungsstoff, Antioxidationsmittel (aus Kassler/Bauchspeck – übliche Angabe, am Etikett prüfen)"},
  gruenkohlmett:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Hafer, Weizen), Senf, Sellerie. Kann Ei, Soja, Milch enthalten.",ingredients:"Grünkohleintopf (Grünkohl, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Schmelzflocken (Hafer), Senf, Zucker, Gemüsefond (CHEF: mit Weizen, Sellerie), Salz, Pfeffer, Wasser) mit geräuchertem Mettendchen",additives:"Konservierungsstoff, Antioxidationsmittel (Kassler/Bauchspeck/Mettendchen – übliche Angabe, am Etikett prüfen)"},
  sauerkraut:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"traces",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Weizen), Sellerie. Kann Ei, Soja, Milch, Senf enthalten.",ingredients:"Sauerkraut, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Gemüsefond (CHEF: mit Weizen, Sellerie), Zucker, Salz, Pfeffer, Lorbeer, Wacholder, Wasser",additives:"Konservierungsstoff, Antioxidationsmittel (aus Kassler/Bauchspeck – übliche Angabe, am Etikett prüfen)"},
  sauerkrautmett:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Weizen), Sellerie, Senf. Kann Ei, Soja, Milch enthalten.",ingredients:"Sauerkrauteintopf (Sauerkraut, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Gemüsefond (CHEF: mit Weizen, Sellerie), Zucker, Salz, Pfeffer, Lorbeer, Wacholder, Wasser) mit geräuchertem Mettendchen",additives:"Konservierungsstoff, Antioxidationsmittel (Kassler/Bauchspeck/Mettendchen – übliche Angabe, am Etikett prüfen)"},
  hering:{allergens:{gluten:"not-contained",crustaceans:"not-contained",eggs:"contained",fish:"contained",peanuts:"not-contained",soy:"not-contained",milk:"contained",nuts:"not-contained",celery:"not-contained",mustard:"contained",sesame:"not-contained",sulphites:"traces",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Fisch, Ei, Milch, Senf. Kann Sulfite enthalten.",ingredients:"Kartoffeln; Heringsstipp aus Heringsfilet, saurer Sahne, Mayonnaise, Zwiebeln, Gurken, Apfel, Salz, Pfeffer, Zitronensaft"}
};let neu=false;
 for(const a of PRODUCTS){const n=NACHTRAG[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  a.info={...alt,...n,allergens:{...n.allergens},contents:n.additives||alt.contents||alt.additives||"",source:[alt.source,"Allergen-Nachtrag 18.11.2026 (Rezepte Supabase, CHEF Gemüsefond, Betreiber)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));localStorage.setItem(MERK,"1")}}
// 18.11.2026 (Betreiber, Etikett „Kartoffelcreme frisch“ FEINKOST Popp, Art.-Nr. 392858): Kartoffel mit Kartoffelcreme
// ENTHAELT Milch (Speisequark, Joghurterzeugnis), Ei (Eigelb), Senf (Senfsaaten) und Konservierungsstoffe – bisher nur „Spuren von Milch“.
// Kartoffeln: Peka Original Garkartoffeln (Hersteller: Kartoffeln, Wasser, Salz, Festigungsmittel Calciumchlorid; ohne Allergene).
{const MERK="kc_artikelinfo_wm2026_v3";if(!localStorage.getItem(MERK)){const K={allergens:{gluten:"not-contained",crustaceans:"not-contained",eggs:"contained",fish:"not-contained",peanuts:"not-contained",soy:"not-contained",milk:"contained",nuts:"not-contained",celery:"not-contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Milch, Ei, Senf (Kartoffelcreme).",ingredients:"Garkartoffeln (Kartoffeln, Wasser, Salz, Festigungsmittel: Calciumchlorid), Öl, Gewürze; Kartoffelcreme (Speisequark Magerstufe 30 %, Rapsöl, Wasser, Gurken 12 %, Joghurterzeugnis 12 %, Zucker, Maisstärke, Eigelb, Branntweinessig, Zwiebeln, Senfsaaten, Speisesalz, Kräuter, Gewürze, Dextrose, Säuerungsmittel: Citronensäure, Weinsäure L(+); Verdickungsmittel: Guarkernmehl; Konservierungsstoffe: Kaliumsorbat, Natriumbenzoat)",additives:"Mit Konservierungsstoff (Kaliumsorbat, Natriumbenzoat)",supplier:"Peka – Original Garkartoffeln 4 kg; FEINKOST Popp – Kartoffelcreme frisch, 3-kg-Eimer, Art.-Nr. 392858",notes:"Nährwerte Kartoffelcreme je 100 g (Etikett): 1022 kJ / 247 kcal, Fett 22,3 g, davon gesättigte Fettsäuren 1,9 g, Kohlenhydrate 6,8 g, davon Zucker 5 g, Eiweiß 4,4 g, Salz 0,9 g."};
 for(const a of PRODUCTS){if(a.id!=="knirpsecreme")continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  a.info={...alt,...K,allergens:{...K.allergens},contents:K.additives,notes:String(alt.notes||"").includes("Nährwerte Kartoffelcreme")?alt.notes:[alt.notes,K.notes].filter(Boolean).join(" "),source:[alt.source,"Etikett Kartoffelcreme FEINKOST Popp (18.11.2026)"].filter(Boolean).join("; ")};
  localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS))}
 localStorage.setItem(MERK,"1")}}
// 25.11.2026 (Betreiber: „Feuerzangenbowle besteht aus dem gleichen Glühwein“): Vierter Nachtrag, EINMALIG je Geraet.
// Die Feuerzangenbowle wird aus dem Glühwein rot (Kaub „Luana Glühwein“) gemacht und traegt daher dieselben
// Zusatzstoffe wie dieser: Konservierungsstoff und Antioxidationsmittel Sulfite, Konservierungsstoff Kaliumsorbat.
{const MERK="kc_artikelinfo_wm2026_v4";if(!localStorage.getItem(MERK)){const Z="Konservierungsstoff und Antioxidationsmittel: Sulfite; Konservierungsstoff: Kaliumsorbat (aus dem Glühwein rot, Etikett Luana Glühwein)";
 for(const a of PRODUCTS){if(a.id!=="feuer")continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  a.info={...alt,allergens:{...al,sulphites:"contained"},additives:Z,contents:Z,source:[alt.source,"Allergen-Nachtrag 25.11.2026 (Betreiber: aus dem Glühwein rot)"].filter(Boolean).join("; ")};
  localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS))}
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Betreiber: „was du hast, trage schon ein, sonst wird die Zeit zu knapp“, KC-ALLERGENE-KARTOFFEL-SULFIT): Fünfter Nachtrag,
// EINMALIG je Gerät. Handelshof-Rechnung 27.11.2026, Herstellerangaben aus dem Netz (Etiketten folgen):
//  - gekochte Kartoffeln 30–50 mm, 2 kg (sehr wahrscheinlich Grocholl/Elbtaler): Kartoffeln, Antioxidationsmittel Natriummetabisulfit
//    -> SULFITE enthalten, geschwefelt - in beiden Kartoffelgerichten (vorher Peka ohne Sulfit angenommen)
//  - Hellmann's Professional Salatmayo: Ei; Konservierungsstoff Kaliumsorbat, Antioxidationsmittel E385
//  - Heringsfilets nach Matjes-Art: Fisch; übliche Gastro-Ware mit Konservierungsstoff (Etikett folgt)
// Vorsichtig: nur Sulfite auf „enthalten“, Zusatzstoffe/Text neu; alle übrigen Allergen-Stufen bleiben, wie sie sind.
{const MERK="kc_artikelinfo_wm2026_v5";if(!localStorage.getItem(MERK)){const N={
  hering:{additives:"Mit Konservierungsstoff, mit Antioxidationsmittel, geschwefelt (Mayonnaise: Kaliumsorbat, E385; Heringsfilets: Konservierungsstoff; Kartoffeln: Natriummetabisulfit)",
   legacyAllergens:"Enthält Fisch, Ei, Milch, Senf, Sulfite (Kartoffeln).",
   ingredients:"Kartoffeln (Kartoffeln, Antioxidationsmittel: Natriummetabisulfit); Heringsstipp aus Heringsfilet, Sahne, Mayonnaise, Zwiebeln, Gurken, Apfel, Salz, Pfeffer, Zucker"},
  knirpsecreme:{additives:"Mit Konservierungsstoff (Kaliumsorbat, Natriumbenzoat), mit Antioxidationsmittel, geschwefelt (Kartoffeln: Natriummetabisulfit)",
   legacyAllergens:"Enthält Milch, Ei, Senf (Kartoffelcreme), Sulfite (Kartoffeln)."}};
 let neu=false;
 for(const a of PRODUCTS){const n=N[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  let zutaten=n.ingredients||String(alt.ingredients||"");if(a.id==="knirpsecreme")zutaten=zutaten.replace(/Garkartoffeln \(Kartoffeln, Wasser, Salz, Festigungsmittel: Calciumchlorid\)/,"Gekochte Kartoffeln (Kartoffeln, Antioxidationsmittel: Natriummetabisulfit)");
  a.info={...alt,allergens:{...al,sulphites:"contained"},additives:n.additives,contents:n.additives,legacyAllergens:n.legacyAllergens,ingredients:zutaten,
   source:[alt.source,"Allergen-Nachtrag 01.12.2026 (Handelshof-Rechnung 27.11.: Grocholl-Kartoffeln mit Natriummetabisulfit, Hellmann's Salatmayo; Herstellerangaben, Etiketten folgen)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Betreiber: „Bau jetzt die Endversion … sämtliche bekannten Allergene und Nährwerte“, KC-ENDVERSION-ALLERGENE-NAEHRWERTE):
// Sechster Nachtrag, EINMALIG je Gerät. Nur Belegtes: Herstellerangaben (POTT Rum, Silverstone Rum 54 %, Kaub-Glühwein, ALDI Amaretto/Advocaat:
// nur Energie angegeben) und daraus berechnete Werte (Feuerzangenbowle, Eierlikörpunsch). Ungeklärtes bleibt „nicht geprüft“.
{const MERK="kc_artikelinfo_wm2026_v6";if(!localStorage.getItem(MERK)){
 const NEIN=k=>Object.fromEntries(["gluten","crustaceans","eggs","fish","peanuts","soy","milk","nuts","celery","mustard","sesame","sulphites","lupin","molluscs"].filter(x=>!k.includes(x)).map(x=>[x,"not-contained"]));
 const N={
  schussrum:{set:{status:"approved",shortDescription:"POTT Echter Übersee-Rum 40 % vol.; Ausschank über festen Spirituosen-Portionierer.",ingredients:"Rum",additives:"Keine deklarationspflichtigen Zusatzstoffe in den geprüften Primär-/Handelsdaten ausgewiesen.",contents:"Keine deklarationspflichtigen Zusatzstoffe in den geprüften Primär-/Handelsdaten ausgewiesen.",
    important:"Alkoholhaltig (40 % vol).",legacyAllergens:"Keine deklarationspflichtigen Big-14-Allergene laut geprüfter Produktinformation.",manufacturer:"H.H. Pott Nfgr. Vertriebsgesellschaft mbH, 24944 Flensburg",
    approvedAt:"2026-09-11",approvedBy:"Hans / Admin",nutritionBasis:"100ml"},al:NEIN([]),nutr:{energyKj:916,energyKcal:221,fat:0,saturates:0,carbohydrate:0,sugars:0,protein:0,salt:0},
   quelle:"Supabase (geprüfte Artikelinformation) POTT_RUM_40: Nährwerte je 100 ml laut Hersteller (POTT, geprüft 11.09.2026)",ersetzeQuelle:true},
  schussamaretto:{set:{status:"approved",shortDescription:"RAVINI Amaretto, Likör mit Mandelaroma, 21,5 % vol., 0,7-l-Flasche",ingredients:"Likör mit Mandelaroma (Zutatenliste auf dem Etikett nicht angegeben)",
    additives:"Keine Zusatzstoffe auf dem Etikett ausgewiesen.",contents:"Keine Zusatzstoffe auf dem Etikett ausgewiesen.",important:"Alkoholhaltig (21,5 % vol).",
    legacyAllergens:"Keine deklarationspflichtigen Big-14-Allergene laut Etikett (Likör mit Mandelaroma; keine Allergenkennzeichnung auf dem Etikett).",manufacturer:"Abgefüllt von Rola GmbH & Co. KG, 84056 Rottenburg/Laaber; Erzeugnis aus Italien",supplier:"ALDI",
    approvedAt:"2026-11-27",approvedBy:"Hans / Admin (Etikettfoto)",nutritionBasis:"100g"},al:NEIN([]),nutr:{energyKj:752,energyKcal:180},
   quelle:"Supabase (geprüfte Artikelinformation) RAVINI_AMARETTO_21_5: Etikettfoto 27.11.2026; Energie je 100 g laut ALDI SÜD, weitere Nährwerte vom Händler nicht angegeben",ersetzeQuelle:true},
  feuer:{al:NEIN(["sulphites"]),nutr:{energyKj:505,energyKcal:121,fat:0,saturates:0,carbohydrate:12.7,sugars:12.7,protein:0.1,salt:0.01},set:{nutritionBasis:"100ml"},
   quelle:"Nährwerte je 100 ml berechnet (Richtwert): 0,2 l Glühwein rot (Kaub, Lieferantenangabe) + 3 Würfelzucker (9 g) + 2 cl Rum 54 % (Silverstone, ALDI) ≈ 220 ml; beim Flambieren verbrennt etwas Alkohol"},
  eier:{al:{crustaceans:"not-contained",fish:"not-contained",celery:"not-contained",mustard:"not-contained",lupin:"not-contained",molluscs:"not-contained"},nutr:{energyKj:546,energyKcal:131},set:{nutritionBasis:"100ml"},
   quelle:"Energie je 100 ml berechnet (Richtwert, ohne Sahnehaube): 6 l Weißwein halbtrocken (typisch 68 kcal/100 ml) + 2,1 l Eierlikör Advocaat 14 % (ALDI: 290 kcal/100 ml) + 150 g Vanillezucker; Fett/Zucker vom Händler nicht angegeben. Gluten, Erdnüsse, Soja, Schalenfrüchte, Sesam: Spurenhinweis Backkakao prüfen"},
  mettwurst:{nutr:{energyKj:1303,energyKcal:315,fat:27,saturates:10.1,carbohydrate:0.3,sugars:0.1,protein:16,salt:2},set:{nutritionBasis:"100g"},
   quelle:"Nährwerte je 100 g: Richtwert Mettwurst gekocht/geräuchert (Bundeslebensmittelschlüssel W331000); Angaben des Metzgers folgen"},
  grot:{nutr:{energyKj:355,energyKcal:85,fat:0,saturates:0,carbohydrate:9.5,sugars:9.5,protein:0.1,salt:0.01},set:{nutritionBasis:"100ml"},onlyIfEmpty:true,quelle:"Nährwerte je 100 ml laut Lieferant (Kaub)"},
  gweiss:{nutr:{energyKj:350,energyKcal:84,fat:0,saturates:0,carbohydrate:9.2,sugars:9.2,protein:0.1,salt:0.01},set:{nutritionBasis:"100ml"},onlyIfEmpty:true,quelle:"Nährwerte je 100 ml laut Lieferant (Kaub)"}};
 let neu=false;
 for(const a of PRODUCTS){const n=N[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  const altN=(alt.nutrition&&typeof alt.nutrition==="object")?alt.nutrition:{};const hatN=Object.values(altN).some(v=>v!==null&&v!==""&&v!==undefined&&Number.isFinite(Number(v)));
  const nutrition=(n.onlyIfEmpty&&hatN)?altN:{...altN,...n.nutr};
  // vorhandene „enthalten“/„Spuren“ bleiben immer; nur ungeklärte werden gesetzt
  const al2={...al};for(const [k,v] of Object.entries(n.al||{}))if(al2[k]!=="contained"&&al2[k]!=="traces")al2[k]=v;
  // Rum/Amaretto: Quelle wie das Supabase-Modul sie schreibt – Supabase bleibt die Quelle und darf später aktualisieren
  a.info={...alt,...(n.set||{}),allergens:al2,nutrition,source:n.ersetzeQuelle?n.quelle:[alt.source,n.quelle].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Fund beim Druck der Kundenpreisliste: aus einem PC-Manager wurde „Kartoffel mit Kartoffelcreme“ mit nur „Milch (Spuren)“
// veröffentlicht – Ei, Milch, Senf fehlten). Popp-Kartoffelcreme ENTHÄLT laut Etikett Milch (Speisequark, Joghurt), Ei (Eigelb), Senf (Senfsaaten).
// Siebter Nachtrag, EINMALIG je Gerät: diese drei auf „enthalten“ (nur hochstufen, nie herab), Sulfite (Kartoffeln) bleiben.
{const MERK="kc_artikelinfo_wm2026_v7";if(!localStorage.getItem(MERK)){let neu=false;
 for(const a of PRODUCTS){if(a.id!=="knirpsecreme")continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  for(const k of ["eggs","milk","mustard"])if(al[k]!=="contained"){al[k]="contained";neu=true}
  if(neu)a.info={...alt,allergens:al,legacyAllergens:"Enthält Milch, Ei, Senf (Kartoffelcreme), Sulfite (Kartoffeln).",source:[alt.source,"Allergen-Nachtrag 01.12.2026 (Popp-Etikett: Milch, Ei, Senf enthalten)"].filter(Boolean).join("; ")}}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
 localStorage.setItem(MERK,"1")}}
// 02.12.2026 (Betreiber schickt das Etikett vom Backkakao: Puda „Feines dunkelbraunes Kakaopulver zum Backen“, Penny – Kakaopulver,
// Säureregulator Kaliumcarbonat/Kaliumhydroxid, „Kann Spuren von Soja enthalten“), KC-ALLERGENE-KAKAO: Achter Nachtrag, EINMALIG je Gerät.
// Eierlikörpunsch (Sahnehaube mit Backkakao): Soja -> Spuren; Gluten, Erdnüsse, Schalenfrüchte, Sesam -> nicht enthalten (bisher „nicht geprüft“).
// Vorhandenes „enthalten“/„Spuren“ bleibt immer; Ei, Milch, Sulfite unverändert.
{const MERK="kc_artikelinfo_wm2026_v8";if(!localStorage.getItem(MERK)){let neu=false;
 for(const a of PRODUCTS){if(a.id!=="eier")continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  const fest=(k,v)=>{if(al[k]!=="contained"&&al[k]!=="traces")al[k]=v};
  fest("soy","traces");for(const k of ["gluten","peanuts","nuts","sesame"])fest(k,"not-contained");
  let zut=String(alt.ingredients||"");if(zut&&!/Säureregulator/.test(zut))zut=zut.replace(/Backkakao/,"Backkakao (Kakaopulver, Säureregulator: Kaliumcarbonat, Kaliumhydroxid; kann Spuren von Soja enthalten)");
  a.info={...alt,allergens:al,ingredients:zut||alt.ingredients,legacyAllergens:"Enthält Ei, Milch, Sulfite. Kann Spuren von Soja enthalten (Backkakao).",
   source:[alt.source,"Allergen-Nachtrag 02.12.2026 (Etikett Backkakao Puda/Penny: kann Spuren von Soja enthalten)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
 localStorage.setItem(MERK,"1")}}
// 03.12.2026 (Betreiber schickt die Zutatenliste des Metzgers: „Westfälische Mettwurst“ – Schweinefleisch, Rindfleisch, Nitritpökelsalz
// (Konservierungsstoff Natriumnitrit E 250), SENFKÖRNER, Glucosesirup, Dextrose, Gewürze, Geschmacksverstärker Mononatriumglutamat (E 621),
// Antioxidationsmittel Natriumascorbat (E 301), Ascorbinsäure (E 300), Säuerungsmittel Citronensäure, natürliches Aroma; „Allergene: SENF“;
// mit Buchenholzspänen geräuchert), KC-ALLERGENE-METTWURST: Neunter Nachtrag, EINMALIG je Gerät.
//  - Mettendchen: alle 14 Allergene laut Etikett – nur Senf enthalten (Sellerie-Spuren fallen weg, nicht auf dem Etikett); Zusatzstoffe neu
//    mit Geschmacksverstärker (Kennzeichen 4).
//  - Grünkohl/Sauerkraut mit Mettendchen: Zusatzstoffe um den Geschmacksverstärker ergänzt; ihre Allergene bleiben (Sellerie u. a. aus dem Eintopf).
{const MERK="kc_artikelinfo_wm2026_v9";if(!localStorage.getItem(MERK)){let neu=false;
 const ZM="Konservierungsstoff (Natriumnitrit, Nitritpökelsalz), Geschmacksverstärker (Mononatriumglutamat), Antioxidationsmittel (Natriumascorbat, Ascorbinsäure); geräuchert (laut Zutatenliste des Metzgers)";
 const ZE="Konservierungsstoff, Antioxidationsmittel, Geschmacksverstärker (Mettendchen laut Metzger: Natriumnitrit, Natriumascorbat, Mononatriumglutamat; Kassler/Bauchspeck: übliche Angabe)";
 const ALLE=["gluten","crustaceans","eggs","fish","peanuts","soy","milk","nuts","celery","mustard","sesame","sulphites","lupin","molluscs"];
 for(const a of PRODUCTS){if(!["mettwurst","gruenkohlmett","sauerkrautmett"].includes(a.id))continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  if(a.id==="mettwurst"){const al=Object.fromEntries(ALLE.map(k=>[k,k==="mustard"?"contained":"not-contained"]));
   a.info={...alt,allergens:al,additives:ZM,contents:ZM,legacyAllergens:"Enthält Senf (laut Metzger).",
    ingredients:"Schweinefleisch, Rindfleisch, Nitritpökelsalz (Konservierungsstoff: Natriumnitrit), Senfkörner, Glucosesirup, Dextrose, Gewürze, Geschmacksverstärker: Mononatriumglutamat, Antioxidationsmittel: Natriumascorbat, Ascorbinsäure, Säuerungsmittel: Citronensäure, natürliches Aroma; mit Buchenholzspänen geräuchert",
    source:[alt.source,"Zutatenliste Metzger 03.12.2026 (Westfälische Mettwurst)"].filter(Boolean).join("; ")}}
  else a.info={...alt,additives:ZE,contents:ZE,source:[alt.source,"Zusatzstoffe Mettendchen laut Metzger 03.12.2026"].filter(Boolean).join("; ")};
  neu=true}
 if(neu)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
 localStorage.setItem(MERK,"1")}}
// Aus dem Sortiment genommen (Betreiber 03.09.2026). Eine Kasse, die sie schon gespeichert
// hat, behielte sie sonst - der Artikel waere nur auf einem frischen Geraet verschwunden.
for(const weg of ["knirpse","knirpseher"]){const n=PRODUCTS.findIndex(p=>p.id===weg);if(n>=0){PRODUCTS.splice(n,1);changed=true}}
if(changed)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));}

// Artikelnummern aus der gemeinsamen Tabelle (shared/kc-artikelnummern-core.js) in das
// vorhandene Feld "barcode" eintragen. Die Artikel-ID bleibt unveraendert - sie haengt in
// Bons, Auswertungen und Bildpfaden. Eine von Hand abweichend gesetzte Nummer wird nicht
// ueberschrieben, sondern nur in der Konsole gemeldet.
{const n=window.KCArtikelnummern;if(n){const bericht=n.eintragen(PRODUCTS);if(bericht.gesetzt)localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
 if(bericht.abweichend.length)console.warn("Artikelnummern weichen vom gemeinsamen Stand ab:",bericht.abweichend);
 if(bericht.ohneNummer.length)console.warn("Artikel ohne Artikelnummer (nicht scannbar):",bericht.ohneNummer);}}
// 19.09.2026: feste Bedienreihenfolge der bekannten Hauptartikel. Fehlende
// sortOrder-Werte aus alten Kassen-/Managerdaten werden nachgetragen; vorhandene
// individuelle Sortierungen bleiben unangetastet.
const SORTORDER_BEKANNT={eier:1,grot:2,gweiss:3,feuer:4,roterfeger:5,apfel:6,schussrum:9000,schussamaretto:9001,gruenkohlmett:1,gruenkohl:2,sauerkrautmett:3,sauerkraut:4,hering:5,knirpsecreme:6,mettwurst:7};
function sortOrderNachtragen(liste){(liste||[]).forEach(p=>{if(p&&!(p.sortOrder>0)&&SORTORDER_BEKANNT[p.id])p.sortOrder=SORTORDER_BEKANNT[p.id]})}
sortOrderNachtragen(PRODUCTS);
window.KCImagesV3.apply(PRODUCTS);
localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS));
const DEFAULT_GROUPS=[{id:"WG01",name:"Getränke",shortName:"Getränke",sortOrder:10,color:"#173765",active:true,notes:"Warme und kalte Getränke"},{id:"WG02",name:"Speisen",shortName:"Speisen",sortOrder:20,color:"#8b4a23",active:true,notes:"Speisen und Eintöpfe"},{id:"WG03",name:"Pfand",shortName:"Pfand",sortOrder:30,color:"#29689a",active:true,notes:"Pfand und Rückgaben"},{id:"WG04",name:"Sonstiges",shortName:"Sonstiges",sortOrder:40,color:"#596675",active:true,notes:"Weitere Artikel"}];
let GROUPS=kcLagerLesen("kc_groups_v050","liste")||DEFAULT_GROUPS;

const PACKAGE_STORAGE_KEY="kc_packages_v100";
const PACKAGE_AI_STATE_KEY="kc_package_ai_state_v100";
const DEFAULT_PACKAGES=[
 {id:"PKG-GK-GR",name:"Grünkohl + Glühwein rot",componentIds:["gruenkohl","grot"],price:11.00,category:"Kombi",active:true,autoManaged:false,source:"manual",note:"Startpackage"},
 {id:"PKG-GK-EI",name:"Grünkohl + Eierlikörpunsch",componentIds:["gruenkohl","eier"],price:12.00,category:"Kombi",active:true,autoManaged:false,source:"manual",note:"Startpackage"}
];
let PACKAGES=kcLagerLesen(PACKAGE_STORAGE_KEY,"liste")||DEFAULT_PACKAGES;
// KC-NUMMERNWECHSEL-NEUES-TABLET (r197, zwanzigste Prüfung): Die mitgelieferten Kombis und Angebote kennen nur die Werksnummern. Wurde
// eine davon im PC-Manager geändert, fehlten auf einem neuen oder neu eingerichteten Tablet alle Kombis mit diesem Artikel.
const KC_START_WECHSEL=(()=>{try{return JSON.parse(localStorage.getItem("kc_master_v040")||"null")?.artikelNummernwechsel||null}catch(e){return null}})();
function kcNummernNachziehen(liste,wechsel=KC_START_WECHSEL){return !!window.KCMasterDataSync?.nummernInListe?.(liste,wechsel,PRODUCTS)}
kcNummernNachziehen(PACKAGES);
// 24.09.2026 (Betreiber): zwei weitere Kombis mit Gruenkohl-Wurst. Jedes Geraet bekommt sie EINMAL
// ergaenzt - auch wenn es schon eine gespeicherte Kombi-Liste hat. Preis wie bei den bestehenden
// Kombis = Summe der Einzelpreise (Pfand kommt ueber die Einzelteile extra dazu). Wer eine davon
// spaeter in der Verwaltung loescht, bekommt sie nicht wieder aufgedraengt (Marke unten).
{const MARKE="kc_kombi_gkm_ergaenzt_v1";
 if(!localStorage.getItem(MARKE)){
  const NEUE_KOMBIS=[
   {id:"PKG-GKM-GR",name:"Grünkohl-Wurst + Glühwein rot",componentIds:["gruenkohlmett","grot"]},
   {id:"PKG-GKM-EI",name:"Grünkohl-Wurst + Eierlikörpunsch",componentIds:["gruenkohlmett","eier"]}
  ];
  kcNummernNachziehen(NEUE_KOMBIS);
  const summe=ids=>ids.reduce((s,id)=>s+Number((PRODUCTS.find(p=>p.id===id)||{}).price||0),0);
  let neu=0;
  NEUE_KOMBIS.forEach(k=>{
   if(PACKAGES.some(p=>p.id===k.id)||!k.componentIds.every(id=>PRODUCTS.some(p=>p.id===id)))return;
   PACKAGES.push({...k,price:+summe(k.componentIds).toFixed(2),category:"Kombi",active:true,autoManaged:false,source:"manual",note:"Kombi 24.09.2026"});neu++;
  });
  if(neu)localStorage.setItem(PACKAGE_STORAGE_KEY,JSON.stringify(PACKAGES));
  localStorage.setItem(MARKE,"1");
 }}
// 10.10.2026 (Betreiber): "jede Kombi nur einmal - Getraenk und Essen". Die Dreier-Kombis vom 07.10.
// (Eierlikoerpunsch bzw. Gluehwein rot + Gruenkohl + Mettwurst) hatten denselben Inhalt und Preis wie
// "Gruenkohl-Wurst + Eierlikoerpunsch" bzw. "Gruenkohl-Wurst + Gluehwein rot" und werden nicht mehr angelegt.
// Vorhandene werden bei jedem Start entfernt - auch wenn sie ueber einen Stammdaten-Abgleich zurueckkaemen.
// Nur genau diese zwei Kennungen; alle anderen Kombis bleiben unberuehrt. Gebuchte Bons bleiben, wie sie sind.
{const DOPPELT=["PKG-EI-GK-MW","PKG-GR-GK-MW"];
 const vorher=PACKAGES.length;PACKAGES=PACKAGES.filter(p=>!DOPPELT.includes(p&&p.id));
 if(PACKAGES.length!==vorher)localStorage.setItem(PACKAGE_STORAGE_KEY,JSON.stringify(PACKAGES));}
let PACKAGE_SUGGESTIONS=[];
// Die Warengruppe hiess "Packages". Am Stand sagt niemand "Package" - es sind Kombinationen
// aus Essen und Getraenk. Der Name steht auf dem Warengruppenknopf, im Bon, in der
// Auswertung und auf dem Etikett, deshalb wird er an EINER Stelle gefuehrt.
const KOMBI_GRUPPE="Kombi";
{// vorhandene Geraete tragen die alte Bezeichnung noch im Speicher - einmalig nachziehen
 let geaendert=false;
 GROUPS.forEach(g=>{if(g.name==="Packages"||g.shortName==="Packages"){g.name=KOMBI_GRUPPE;g.shortName=KOMBI_GRUPPE;geaendert=true}});
 if(!GROUPS.some(g=>g.name===KOMBI_GRUPPE)){GROUPS.push({id:"WG05",name:KOMBI_GRUPPE,shortName:KOMBI_GRUPPE,sortOrder:5,color:"#6d28d9",active:true,notes:"Freigegebene Kombinationen aus Essen und Getr\u00e4nk"});geaendert=true}
 if(geaendert)localStorage.setItem("kc_groups_v050",JSON.stringify(GROUPS));}
function savePackages(){if(kcNurInUebung())return;localStorage.setItem(PACKAGE_STORAGE_KEY,JSON.stringify(PACKAGES))}
// 07.10.2026: runder Vordergrund-Ausschnitt fuer das dritte Teil einer Kombi (Mettwurst). Der Stil kommt
// mit app.js selbst, damit Kachel und Aussehen immer aus derselben Version stammen. Das V3-Bild hat unten
// ein Namensband und oben links ein "i" - der Ausschnitt zeigt nur die Bildmitte mit der Wurst.
(function(){if(document.getElementById("kcKombiVorneStil"))return;const st=document.createElement("style");st.id="kcKombiVorneStil";
 st.textContent="#productGrid .product-tile .kombi-bild .kombi-vorne{position:absolute;left:50%;top:42%;width:58%;aspect-ratio:1/1;transform:translate(-50%,-50%);border-radius:50%;overflow:hidden;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.45);z-index:2;background:#fff}"
 +".kc-ohne-seitenverhaeltnis #productGrid .product-tile .kombi-bild .kombi-vorne{height:0;padding-top:58%}"
 +"#productGrid .product-tile .kombi-bild .kombi-vorne img{position:absolute!important;top:-30%!important;left:-25%!important;right:auto!important;bottom:auto!important;width:150%!important;height:150%!important;max-height:none!important;max-width:none!important;object-fit:cover!important;object-position:50% 50%!important;clip-path:none!important}";
 (document.head||document.documentElement).appendChild(st)})();
function packageProductView(pkg,index=0){
  const components=(pkg.componentIds||[]).map(id=>PRODUCTS.find(p=>p.id===id)).filter(Boolean);
  const lead=components.find(p=>p.id===pkg.imageProductId)||components[0];
  // Eine Kombination aus zwei Artikeln mit NUR EINEM Bild ist am Stand nicht erkennbar -
  // man sieht den Gruenkohl und tippt ihn an, obwohl der Punsch mitverkauft wird. Die Kachel
  // zeigt deshalb beide: das Getraenk oben, das Essen unten rechts, getrennt durch eine
  // schraege Linie. Reihenfolge nach KATEGORIE, nicht nach Eingabereihenfolge - sonst haengt
  // das Bild davon ab, was jemand beim Anlegen zuerst getippt hat.
  const mitBild=components.filter(c=>c.image);
  const getraenk=mitBild.find(c=>c.category==="Getränke");
  const speise=mitBild.find(c=>c!==getraenk);
  // 07.10.2026: Bei drei Teilen (z. B. Punsch + Gruenkohl + Mettwurst) steht das dritte als runder
  // Ausschnitt VORNE in der Mitte - vom Betreiber so gewuenscht ("die Wurst besser in den Vordergrund").
  // Welches Teil vorne steht, legt vorneProductId fest; sonst das dritte Teil mit Bild.
  const vorneTeil=mitBild.length>=3?(mitBild.find(c=>c.id===pkg.vorneProductId)||mitBild.find(c=>c!==getraenk&&c!==speise)):null;
  const speiseHinten=vorneTeil&&speise===vorneTeil?mitBild.find(c=>c!==getraenk&&c!==vorneTeil):speise;
  // 10.10.2026 (Betreiber): "halb Getraenk, halb Essen - die Wurst muss zu sehen sein, aber keine zusaetzliche
  // Wurst". Gibt es einen Artikel, der Essen und drittes Teil schon zusammen zeigt (Name "Grünkohl + Mettwurst"),
  // steht dessen Bild unten rechts und der runde Ausschnitt entfaellt. Nur ohne solchen Artikel bleibt der Ausschnitt.
  const kombiNorm=s=>String(s||"").toLowerCase().replace(/\s+/g," ").trim();
  const essenZusammen=vorneTeil&&speiseHinten?PRODUCTS.find(x=>x.image&&!x.isPackage&&[kombiNorm(speiseHinten.name+" + "+vorneTeil.name),kombiNorm(vorneTeil.name+" + "+speiseHinten.name)].includes(kombiNorm(x.name))):null;
  const untenTeil=essenZusammen||speiseHinten||mitBild[1],vorneBild=essenZusammen?null:vorneTeil;
  const kombiBilder=mitBild.length>=2
    ? {oben:(getraenk||mitBild[0]).image, obenName:(getraenk||mitBild[0]).name,
       unten:untenTeil.image, untenName:untenTeil.name,
       vorne:vorneBild?.image||"", vorneName:vorneBild?.name||""}
    : null;
  return {...pkg,isPackage:true,category:KOMBI_GRUPPE,image:lead?.image||"assets/logo.webp",color:"#6d28d9",kombiBilder,
    barcode:pkg.barcode||window.KCArtikelnummern?.fuerArtikel(pkg.id)
      ||window.KCArtikelnummern?.tagespackageNummer(index+1)||"",
    info:{status:"approved",shortDescription:`Package aus ${components.map(p=>p.name).join(" + ")}`,important:pkg.note||"Extern freigegeben."}};
}
// KC-KOMBI-NUR-VOLLSTAENDIG (r178, Prüfung 9): Fehlt ein Bestandteil (z. B. im PC-Manager gelöscht), wurde die Kombi weiter
// angeboten – nur noch mit dem Rest: „Grünkohl + Glühwein rot“ für 5,50 € statt 11,00 €, ohne Glaspfand. Eine Kombi wird jetzt
// nur verkauft, wenn alle ihre Bestandteile im Sortiment sind. Die Kombi selbst bleibt gespeichert und ist wieder da, sobald der Artikel zurück ist.
// r179 (Prüfung 10): auch ein ausgeschalteter Bestandteil (Haken „Aktiv“ entfernt) zählt als nicht im Sortiment.
function kcKombiVollstaendig(pkg){return (pkg?.componentIds||[]).every(id=>PRODUCTS.some(p=>p.id===id&&p.active!==false))}
function activePackageProducts(){return PACKAGES.filter(p=>p.active!==false&&kcKombiVollstaendig(p)).map(packageProductView)}
function allVisibleSaleProducts(){return [...visibleProducts(),...activePackageProducts()]}


const OFFER_STORAGE_KEY="kc_offers_v100";
const OFFER_OVERRIDE_KEY="kc_offer_overrides_v100";
// Die Happy Hour wird ab jetzt im PC-Manager gesteuert (Ansicht "Happy Hour" plus die
// Felder am Artikel); die Kasse holt sich den Zeitplan beim Stammdaten-Abgleich und
// uebersetzt ihn in Angebote - siehe kc-happyhour-pos.js.
//
// DIESE BEISPIELAKTION IST DESHALB AUSGESCHALTET (active:false). Sie stand ab Werk auf
// aktiv und lief taeglich von 17 bis 18 Uhr von selbst an - also genau zur anlaufenden
// Stosszeit am Markttag, ohne dass jemand sie gestartet haette. Sie bleibt als Vorlage
// stehen, damit man den Aufbau eines Angebots nachlesen kann.
const DEFAULT_OFFERS=[
 {id:"OFFER-HH-GLUEHWEIN",name:"Happy Hour Glühwein (Vorlage, ausgeschaltet)",type:"happyhour",productIds:["grot","gweiss"],priceMode:"percent",priceValue:10,
  startDate:"",endDate:"",startTime:"17:00",endTime:"18:00",weekdays:[1,2,3,4,5,6,0],active:false,manualStart:true,note:"Vorlage – die Happy Hour wird im PC-Manager gepflegt."}
];
let OFFERS=kcLagerLesen(OFFER_STORAGE_KEY,"liste")||DEFAULT_OFFERS;
kcNummernNachziehen(OFFERS);
let OFFER_OVERRIDES=kcLagerLesen(OFFER_OVERRIDE_KEY,"objekt")||{};
let lastOfferRuntimeSignature="";
function saveOffers(){if(kcNurInUebung())return;localStorage.setItem(OFFER_STORAGE_KEY,JSON.stringify(OFFERS))}
function saveOfferOverrides(){localStorage.setItem(OFFER_OVERRIDE_KEY,JSON.stringify(OFFER_OVERRIDES))}
function localDateKey(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`}
function minuteOfDay(time){const [h,m]=String(time||"00:00").split(":").map(Number);return h*60+m}
function offerDateAllowed(offer,now=new Date()){
  const key=localDateKey(now);
  if(offer.startDate&&key<offer.startDate)return false;
  if(offer.endDate&&key>offer.endDate)return false;
  return !Array.isArray(offer.weekdays)||!offer.weekdays.length||offer.weekdays.includes(now.getDay());
}
function scheduledOfferActive(offer,now=new Date()){
  if(offer.active===false||!offerDateAllowed(offer,now))return false;
  const current=now.getHours()*60+now.getMinutes(),start=minuteOfDay(offer.startTime),end=minuteOfDay(offer.endTime);
  return end>start?current>=start&&current<end:(current>=start||current<end);
}
function manualOfferActive(offer,now=new Date()){
  const override=OFFER_OVERRIDES[offer.id];if(!override?.activeUntil)return false;
  if(new Date(override.activeUntil).getTime()<=now.getTime()){delete OFFER_OVERRIDES[offer.id];saveOfferOverrides();return false}
  return true;
}
function activeOffers(now=new Date()){return OFFERS.filter(o=>o.active!==false&&(scheduledOfferActive(o,now)||manualOfferActive(o,now)))}
function offerPrice(base,offer){
  const value=Math.max(0,Number(offer.priceValue||0));
  if(offer.priceMode==="fixed")return Math.max(0,Math.min(base,value));
  // r173 (Prüfung 7): in ganzen Cent rechnen – 3,50 € − 15 % ergab durch Gleitkomma 2,97 statt 2,98 (halber Cent wurde abgerundet).
  return Math.max(0,Math.round(Math.round(base*100)*(100-Math.min(100,value))/100)/100);
}
function bestOfferForProduct(productId,now=new Date()){
  return activeOffers(now).filter(o=>(o.productIds||[]).includes(productId)).map(o=>({offer:o,price:offerPrice(Number(PRODUCTS.find(p=>p.id===productId)?.price||0),o)})).sort((a,b)=>a.price-b.price)[0]||null;
}
function saleProductView(product,now=new Date()){
  const hit=bestOfferForProduct(product.id,now);if(!hit)return product;
  return {...product,price:hit.price,originalPrice:Number(product.price||0),isOffer:true,isHappyHour:hit.offer.type==="happyhour",
    offerId:hit.offer.id,offerName:hit.offer.name,offerType:hit.offer.type};
}
function promotedBaseProducts(now=new Date()){return visibleProducts().map(p=>saleProductView(p,now))}
function dynamicOfferProducts(type,now=new Date()){
  return promotedBaseProducts(now).filter(p=>p.isOffer&&(type==="happyhour"?p.isHappyHour:!p.isHappyHour));
}
function offerCategoryNames(now=new Date()){
  const names=[];if(dynamicOfferProducts("offer",now).length)names.push("Angebote");if(dynamicOfferProducts("happyhour",now).length)names.push("Happy Hour");return names;
}

const previousMaster=kcLagerLesen("kc_master_v040","objekt")||kcLagerLesen("kc_master_v030","objekt")||{};
// KC-SCHULUNG-NICHT-ERBEN (r180, elfte Prüfung) / KC-UEBUNG-SCHREIBT-NICHT-ECHT (r186, sechzehnte Prüfung): Schulungskasse
// (schulung/pos/), Schulungsvideo und interaktive Schulung teilen sich im selben Browser den Speicher mit der echten Kasse. Sie
// schrieben "Übungsmodus an", ihre Kennung und ihre alte Bonnummer in die gemeinsamen Einstellungen. Bis r185 räumte die echte Kasse
// das nur bei ihrem Start auf, und nur nach der Schulungskasse: War sie gleichzeitig offen oder lief vorher das Schulungsvideo,
// buchte sie danach echte Verkäufe als Übung. Jetzt behält ein Übungsfenster diese Angaben für sich (saveMaster).
const KC_ADRESSE=new URLSearchParams(location.search);
const KC_UEBUNG_ADRESSE=KC_ADRESSE.get("embeddedTraining")==="1"||KC_ADRESSE.get("coach")==="1";
const KC_NUR_HIER=window.KC_SCHULUNG_FEST===true?["trainingMode","registerId","registerName","nextBon"]:KC_UEBUNG_ADRESSE?["trainingMode","rushMode"]:[];
const KC_SCHULUNG_VORHER="kc.schulung.fest.vorher";
try{   // Reste der Schulungskasse bis r185 einmalig zurückstellen – egal, welches Fenster zuerst startet
  const vorher=JSON.parse(localStorage.getItem(KC_SCHULUNG_VORHER)||"null");
  if(vorher&&typeof vorher==="object"&&!Array.isArray(vorher)){
    ["trainingMode","registerId","registerName"].forEach(k=>{if(vorher[k]===undefined||vorher[k]===null)delete previousMaster[k];else previousMaster[k]=vorher[k]});
    localStorage.setItem("kc_master_v040",JSON.stringify(previousMaster));
  }
  if(vorher!==null)localStorage.removeItem(KC_SCHULUNG_VORHER);
}catch(e){console.warn("Schulung: Stand vor der Schulung",e)}
let kcMasterStand={};   // nur Übungsfenster: zuletzt gelesener bzw. geschriebener Wert je Einstellung
function kcMasterGelesen(m){Object.keys(m||{}).forEach(k=>{kcMasterStand[k]=JSON.stringify(m[k])})}
if(KC_NUR_HIER.length)kcMasterGelesen(previousMaster);
// KC-SCHULUNG-AENDERT-NICHT-ECHT (r186, sechzehnte Prüfung): Wer in der Schulungskasse das Einstellen übte (Preis, Bonkopf, Knöpfe),
// änderte damit im selben Browser auch die echte Kasse. Eigene Einstellungen der Schulungskasse liegen jetzt in einer eigenen
// Ablage; Artikel, Gruppen, Kombis und Angebote gelten dort nur bis zum Neuladen. Bewusstes Einspielen (Sicherung, Datei vom
// PC-Manager) gilt weiter für beide – dafür steht kcFuerBeide.
const KC_MASTER_SCHULUNG="kc_master_schulung_v1";
const kcMasterEigen=window.KC_SCHULUNG_FEST===true?(kcLagerLesen(KC_MASTER_SCHULUNG,"objekt")||{}):{};
KC_NUR_HIER.forEach(k=>delete kcMasterEigen[k]);
if(KC_NUR_HIER.length)kcMasterGelesen(kcMasterEigen);
let kcFuerBeide=false;
function kcNurInUebung(){
  if(!KC_NUR_HIER.length||kcFuerBeide)return false;
  try{if(state.role!=="cashier")setTimeout(()=>setSystemHint("Übung: Die Änderung gilt nur hier und nur bis zum Neuladen – die echte Kasse bleibt unverändert.","warn"),50)}catch(e){}
  return true;
}
const state={master:{...DEFAULTS,...previousMaster,...kcMasterEigen,...(window.KCSyncConnection?.config?.registerId?{registerId:window.KCSyncConnection.config.registerId}:{})},cart:[],cartStartedAt:null,activeCategory:"Getränke",given:0,cashSelections:[],discount:{percent:0,reason:"",note:"",keys:[]},keypadBuffer:"",lastAdded:null,selectedCartKey:null,operatorConfirmedForSale:previousMaster.requireOperatorConfirmation!==true,role:"cashier",scanBuffer:"",scanTimer:null,pendingProduct:null,groupIndex:0,articleIndex:0,groupEditMode:false,articleEditMode:false,productPage:0,lastSelectedProduct:null,workflowMode:null,keypadMode:"cash"};
// KC-SCHULUNG-FEST (r167, PRUEFUNG_FUENF N25): In der Schulungskasse (schulung/pos/index.html setzt KC_SCHULUNG_FEST) ist der
// Übungsmodus nicht abschaltbar - weder über Knöpfe und Stoßzeiten noch über Stammdaten, Sicherung oder Adresse. Darum hier an
// der einen Quelle: der Wert ist immer true, jeder Schreibversuch läuft ins Leere. In der echten Kasse ist der Schalter nie gesetzt.
const KC_UEBUNG_FEST=window.KC_SCHULUNG_FEST===true;
// KC-UEBUNGSGERAET-BLEIBT (r186, sechzehnte Prüfung): Fest war der Übungsmodus nur in der Schulungskasse. Schulungstablet (?schulung=1),
// Schulungsvideo und interaktive Schulung verloren ihn, sobald jemand „Stoßzeiten“ antippte oder der PC-Manager Training für die
// Kassen abschaltete – ab da buchten sie echte Verkäufe. Jetzt gilt dieselbe feste Sperre für alle Geräte, die nur zum Üben da sind.
const KC_TRAINING_FEST=KC_UEBUNG_FEST||KC_UEBUNG_ADRESSE||KC_ADRESSE.get("schulung")==="1"||(KC_ADRESSE.get("schulung")!=="0"&&(()=>{try{const s=JSON.parse(localStorage.getItem("kc.schulung.v1")||"null");return s?.aktiv===true&&s.fest!==true}catch(e){return false}})());
if(KC_TRAINING_FEST){
  const fest=m=>Object.defineProperty(m,"trainingMode",{get:()=>true,set(){},enumerable:true,configurable:true});
  if(KC_UEBUNG_FEST)try{const k=JSON.parse(localStorage.getItem("kc.schulung.v1")||"null")?.kennung;if(k)Object.assign(state.master,{registerId:k,registerName:`Schulung ${String(k).replace("SCHULUNG-","")}`})}catch(e){}   // Kennung dieses Schulungsgeräts (kc-schulung.js)
  let master=fest(state.master);
  Object.defineProperty(state,"master",{get:()=>master,set(m){master=fest(m)},enumerable:true});
  saveMaster();
}
if(window.KCSyncConnection?.config?.registerId&&window.KCSyncConnection.config.registerId!==previousMaster.registerId)saveMaster();
// KC-KASSE-NAME-AUS-KENNUNG (Wunsch Hansi 08.12.2026 „vorbelegen – es darf nix verwechselt werden“): Der Kassenname (Kopfzeile, Bon,
// X-Bericht) stand ab Werk auf jedem Tablet auf „Kasse 1“ – auch auf KASSE-02. Er folgt jetzt der Kennung vom Kopplungs-Zettel:
// KASSE-02 → „Kasse 2“. Nur Namen der Form „Kasse N“ (oder leer) werden angeglichen; ein eigener Name („Getränke“) bleibt.
// Auswertungen zählen weiter nur nach registerId – der Name ist reine Anzeige, die Kennung wird hier nie geändert.
function kcNameAusKennung(id){const m=/^KASSE-0*(\d+)$/i.exec(String(id||"").trim());return m?`Kasse ${Number(m[1])}`:null;}
function kcKassennameAbgleichen(){const soll=kcNameAusKennung(state.master.registerId),ist=String(state.master.registerName||"").trim();
  if(!soll||ist===soll||(ist&&!/^Kasse\s*0*\d+$/i.test(ist)))return false;state.master.registerName=soll;return true;}
if(kcKassennameAbgleichen())saveMaster();
window.__kcPinLockEnabled=state.master.pinLockEnabled!==false;
const KC_EMBEDDED_TRAINING=KC_ADRESSE.get("embeddedTraining")==="1";
const DISPLAY_PROFILE_KEY="kc_pos_display_profile_v014";
let displayProfile=kcLagerLesen(DISPLAY_PROFILE_KEY,"objekt")||{groupIds:[],productIds:[]};
const isActiveRecord=record=>record?.active!==false;
function normalizeDisplayProfile(){
  const activeGroups=GROUPS.filter(isActiveRecord).map(g=>g.id);
  const activeProducts=PRODUCTS.filter(isActiveRecord).map(p=>p.id);
  const selectedGroups=Array.isArray(displayProfile.groupIds)
    ? displayProfile.groupIds.filter(id=>activeGroups.includes(id))
    : [];
  const selectedProducts=Array.isArray(displayProfile.productIds)
    ? displayProfile.productIds.filter(id=>activeProducts.includes(id))
    : [];
  displayProfile.groupIds=selectedGroups.length?selectedGroups:activeGroups;
  displayProfile.productIds=selectedProducts.length?selectedProducts:activeProducts;
}
function saveDisplayProfile(){localStorage.setItem(DISPLAY_PROFILE_KEY,JSON.stringify(displayProfile))}
// Ein bereits eingeschraenktes Anzeigeprofil (der Betreiber hat nur einen Teil der Artikel
// ausgewaehlt) wuerde den neuen Artikel "Freie Zahlung" sonst dauerhaft verstecken, obwohl er
// oben in PRODUCTS bereits nachgetragen wurde - hier wird er in ein bestehendes, nicht leeres
// Profil ergaenzt. Ein leeres Profil braucht das nicht: das zeigt ohnehin schon alle Artikel.
if(Array.isArray(displayProfile.productIds)&&displayProfile.productIds.length&&!displayProfile.productIds.includes("freie-zahlung")){
  displayProfile.productIds=[...displayProfile.productIds,"freie-zahlung"];
  saveDisplayProfile();
}
function visibleGroups(){normalizeDisplayProfile();return GROUPS.filter(g=>isActiveRecord(g)&&displayProfile.groupIds.includes(g.id)).sort((a,b)=>a.sortOrder-b.sortOrder)}
function visibleProducts(){normalizeDisplayProfile();return PRODUCTS.filter(p=>isActiveRecord(p)&&displayProfile.productIds.includes(p.id))}
function productsForSale(){return [...promotedBaseProducts(),...activePackageProducts()]}

const el=id=>document.getElementById(id);let notifier=null;let currentInfoProduct=null;const money=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n);const bonText=()=>String(state.master.nextBon).padStart(6,"0");
function saveMaster(){
  if(!KC_NUR_HIER.length){localStorage.setItem("kc_master_v040",JSON.stringify(state.master));return}
  // KC-UEBUNG-SCHREIBT-NICHT-ECHT (r186): nur, was in diesem Übungsfenster geändert wurde – nie Übungsmodus, Kennung oder Bonnummer
  // Die Schulungskasse merkt es sich in ihrer eigenen Ablage, Video und interaktive Schulung gar nicht (KC-SCHULUNG-AENDERT-NICHT-ECHT)
  const neu=kcFuerBeide?(kcLagerLesen("kc_master_v040","objekt")||{}):kcMasterEigen,geaendert={};
  Object.keys(state.master).forEach(k=>{const wert=JSON.stringify(state.master[k]);if(!KC_NUR_HIER.includes(k)&&(kcFuerBeide||wert!==kcMasterStand[k])){geaendert[k]=wert;if(wert===undefined)delete neu[k];else neu[k]=state.master[k]}});
  if(!Object.keys(geaendert).length)return;
  if(kcFuerBeide){localStorage.setItem("kc_master_v040",JSON.stringify(neu));Object.keys(kcMasterEigen).forEach(k=>delete kcMasterEigen[k]);localStorage.removeItem(KC_MASTER_SCHULUNG)}
  else if(KC_UEBUNG_FEST)localStorage.setItem(KC_MASTER_SCHULUNG,JSON.stringify(neu));
  Object.assign(kcMasterStand,geaendert);
}
// 07.10.2026: neue Standard-Reihenfolge der Warengruppen (siehe categories()). Eine bisher gespeicherte
// Reihenfolge wird EINMALIG verworfen; der PC-Manager sendet ab jetzt dieselbe neue Reihenfolge mit.
try{if(!localStorage.getItem("kc_warengruppen_reihenfolge_v1")){if(Array.isArray(state.master.categoryOrder)&&state.master.categoryOrder.length){state.master.categoryOrder=null;saveMaster()}localStorage.setItem("kc_warengruppen_reihenfolge_v1","1")}}catch(e){}
function saveGroups(){if(kcNurInUebung())return;localStorage.setItem("kc_groups_v050",JSON.stringify(GROUPS))}
function saveProducts(){if(kcNurInUebung())return;localStorage.setItem("kc_products_v050",JSON.stringify(PRODUCTS))}

const TRANSACTION_KEY="kc_transactions_v040";
const TRAINING_TRANSACTION_KEY="kc_training_transactions_v040";
const TRANSACTION_MIGRATION_KEY="kc_transactions_migrated_v018";
const WITHDRAWAL_KEY="kc_cash_withdrawals_v018";
// KC-KASSE-BELEGFOTO-INDEXEDDB (r138, Paket C): Belegfotos der Entnahmen (Bild als data-URL, bis 1,8 MB)
// lagen bisher MIT im Entnahme-Eintrag in localStorage und wurden nie entfernt. Nach 10-20 Fotos war der
// Speicher voll - danach scheiterten Parken, Trinkgeld und Reklamationsprotokoll. Jetzt liegt das Foto in
// einer eigenen IndexedDB-Ablage (Schluessel = withdrawalId); im Eintrag steht nur noch ein kleiner Verweis
// {name,type,size,ablage:"indexeddb"}. Vorhandene Fotos werden beim Start einmalig umgelagert.
// Sicherung und Umsatz-Export holen die Fotos wieder dazu; eine Wiederherstellung lagert sie wieder aus.
const KC_BELEGFOTO_DB="kc_belegfotos_v1",KC_BELEGFOTO_STORE="fotos";
let kcBelegfotoDbVersprechen=null;
function kcBelegfotoDb(){
  if(kcBelegfotoDbVersprechen)return kcBelegfotoDbVersprechen;
  kcBelegfotoDbVersprechen=new Promise((ja,nein)=>{
    if(!("indexedDB" in window))return nein(new Error("Kein Fotospeicher auf diesem Gerät"));
    const a=indexedDB.open(KC_BELEGFOTO_DB,1);
    a.onupgradeneeded=()=>{if(!a.result.objectStoreNames.contains(KC_BELEGFOTO_STORE))a.result.createObjectStore(KC_BELEGFOTO_STORE,{keyPath:"id"})};
    // KC-KASSE-FERNLOESCHEN-FOTOS (r140, E10): Ohne onversionchange blieb deleteDatabase("kc_belegfotos_v1") beim Fern-Löschen
    // blockiert, solange die Kasse die Ablage offen hielt. Jetzt gibt die Kasse sie frei und öffnet sie bei Bedarf neu.
    a.onsuccess=()=>{const db=a.result;db.onversionchange=()=>{try{db.close()}catch(err){}kcBelegfotoDbVersprechen=null};ja(db)};a.onerror=()=>nein(a.error||new Error("Fotospeicher nicht verfügbar"));
  });
  kcBelegfotoDbVersprechen.catch(()=>{kcBelegfotoDbVersprechen=null});
  return kcBelegfotoDbVersprechen;
}
function kcBelegfotoVerweis(anhang){return{name:String(anhang?.name||""),type:String(anhang?.type||""),size:Number(anhang?.size||0),ablage:"indexeddb"}}
async function kcBelegfotoAblegen(id,anhang){
  if(!id||!anhang?.data)throw new Error("Kein Belegfoto");
  const db=await kcBelegfotoDb();
  await new Promise((ja,nein)=>{const t=db.transaction(KC_BELEGFOTO_STORE,"readwrite");t.objectStore(KC_BELEGFOTO_STORE).put({id,name:anhang.name||"",type:anhang.type||"",size:Number(anhang.size||0),data:anhang.data});t.oncomplete=()=>ja();t.onerror=()=>nein(t.error);t.onabort=()=>nein(t.error||new Error("Belegfoto nicht gespeichert"))});
  return kcBelegfotoVerweis(anhang);
}
async function kcBelegfotoHolen(id){
  const db=await kcBelegfotoDb();
  return new Promise((ja,nein)=>{const r=db.transaction(KC_BELEGFOTO_STORE,"readonly").objectStore(KC_BELEGFOTO_STORE).get(id);r.onsuccess=()=>ja(r.result||null);r.onerror=()=>nein(r.error)});
}
// Fuer Sicherung/Export: Verweise wieder durch das vollstaendige Foto ersetzen (Format wie bisher).
// KC-KASSE-BELEGFOTO-LESEFEHLER (r140, E6): Ein nicht lesbares Foto fiel bisher still weg - die Sicherung meldete trotzdem
// Erfolg. Jetzt bleibt der Verweis stehen, die Zahl steht in kcBelegfotoLesefehler und es kommt eine sichtbare Warnung.
let kcBelegfotoLesefehler=0;
async function kcEntnahmenMitFotos(rows){
  const aus=[];let fehlt=0;
  for(const w of rows||[]){
    if(w?.receiptAttachment?.ablage==="indexeddb"&&!w.receiptAttachment.data&&w.withdrawalId){
      let f=null;try{f=await kcBelegfotoHolen(w.withdrawalId)}catch(err){console.error("Belegfoto lesen",err)}
      if(!f)fehlt++;
      aus.push(f?{...w,receiptAttachment:{name:f.name,type:f.type,size:f.size,data:f.data}}:w);
    }else aus.push(w);
  }
  kcBelegfotoLesefehler=fehlt;
  if(fehlt)try{setSystemHint(`${fehlt} Belegfoto${fehlt===1?"":"s"} der Entnahmen nicht lesbar – in der Datei steht nur der Verweis, das Foto fehlt`,"error")}catch(err){}
  return aus;
}
// Zerlegen: Eintraege mit Foto -> Eintraege mit Verweis + Liste der Fotos.
function kcEntnahmenOhneFotos(rows){
  const fotos=[];
  const ohne=(Array.isArray(rows)?rows:[]).map(w=>{
    if(w&&w.withdrawalId&&typeof w.receiptAttachment?.data==="string"&&w.receiptAttachment.data){fotos.push({id:w.withdrawalId,...w.receiptAttachment});return{...w,receiptAttachment:kcBelegfotoVerweis(w.receiptAttachment)}}
    return w;
  });
  return{ohne,fotos};
}
async function kcBelegfotosAuslagern(){
  const{fotos}=kcEntnahmenOhneFotos(safeArray(WITHDRAWAL_KEY));
  if(!fotos.length)return 0;
  const ok=new Set();
  for(const f of fotos){try{await kcBelegfotoAblegen(f.id,f);ok.add(f.id)}catch(err){console.error("Belegfoto auslagern",err)}}
  if(!ok.size)return 0;
  const aktuell=safeArray(WITHDRAWAL_KEY).map(w=>w&&ok.has(w.withdrawalId)&&w.receiptAttachment?.data?{...w,receiptAttachment:kcBelegfotoVerweis(w.receiptAttachment)}:w);
  localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(aktuell));
  try{kcNachtragVersuchen()}catch(err){}
  return ok.size;
}
window.__kcBelegfotosAusgelagert=new Promise(r=>setTimeout(()=>kcBelegfotosAuslagern().then(r,err=>{console.error("Belegfotos auslagern",err);r(0)}),0));
// KC-KASSE-SPEICHER-VOLL-SICHTBAR (r138, Paket C): Trinkgeld/Spende wurden NACH dem gebuchten Bon in
// localStorage geschrieben, ohne Fehlerbehandlung. Bei vollem Speicher warf das ungefangen: der Bon war
// gebucht, das Trinkgeld fehlte, der Abschluss zeigte einen Ueberschuss. Jetzt bleibt ein nicht
// speicherbarer Eintrag im Arbeitsspeicher, zaehlt in allen Auswertungen mit, wird sichtbar gemeldet und
// automatisch nachgetragen, sobald wieder Platz ist.
const kcNichtGespeichert={kc_tip_records:[],kc_donation_records:[]};
function kcListeMitNachtrag(key){
  let roh=[];try{roh=JSON.parse(localStorage.getItem(key)||"[]");if(!Array.isArray(roh))roh=[]}catch(err){roh=[]}
  const offen=kcNichtGespeichert[key]||[];
  return offen.length?roh.concat(offen.filter(o=>!roh.some(r=>r&&r.id===o.id))):roh;
}
function kcListeSpeichern(key,record){
  const offen=kcNichtGespeichert[key],list=kcListeMitNachtrag(key);
  if(record&&!list.some(r=>r&&r.id===record.id))list.push(record);
  try{localStorage.setItem(key,JSON.stringify(list));offen.length=0;return true}
  catch(err){if(record&&!offen.some(r=>r.id===record.id))offen.push(record);console.error("Speicher voll",key,err);return false}
}
// KC-KASSE-STORNO-SPEICHER-VOLL (r140, E3): Schritte, die nicht in eine Liste passen (Bonnummer, Gegenbuchung der
// Reklamationsauszahlung, Kontobuchung auf „storniert“), merkt sich die Kasse als wiederholbaren Schritt. Jeder Schritt
// ist so gebaut, dass zweimal ausführen nichts doppelt bucht. Sie zählen beim Nachtrag mit (Warnung beim Schließen).
const kcSchrittNachtrag=[];
function kcNachtragSchritt(was,f,tx){try{f();return true}catch(err){console.error("Speicher voll",was,err);if(!kcSchrittNachtrag.some(s=>s.was===was))kcSchrittNachtrag.push({was,f,tx:tx?String(tx):""});return false}}
// r142 (Nachpruefung G, Punkt 1): Schritte, die zu einem Bon gehoeren (Gutschein-Abzug, Kontobelastung), tragen dessen
// transactionId. Vor einem Storno werden sie zuerst nachgetragen; klappt das nicht, ist der Storno gesperrt - sonst kaeme der
// Abzug/die Belastung erst NACH dem Storno an (Storno fand keine Einloesung bzw. Kontobuchung, das Geld war doppelt weg).
function kcNachtragFuerBon(tx){tx=String(tx||"");if(!tx)return 0;const offen=kcSchrittNachtrag.filter(s=>s.tx===tx);
  offen.forEach(s=>{try{s.f();const i=kcSchrittNachtrag.indexOf(s);if(i>=0)kcSchrittNachtrag.splice(i,1)}catch(err){console.error("Speicher voll",s.was,err)}});
  return kcSchrittNachtrag.filter(s=>s.tx===tx).length}
// KC-F-M10 (21.12.2026, Prüfung fünf): Protokolle mit Hash-Kette (verworfene Bons, Rabatte) über die Warteschlange des
// Kerns (KCHashChain.anhaengenGespeichert). Scheitert das Schreiben (Speicher voll), wird der Eintrag wie andere Nachträge
// gemerkt, alle 20 s und vor dem Schließen erneut versucht, und oben steht eine rote Meldung – nie mehr still verloren.
function kcKettenProtokoll(key,entry,idFeld,was,max=0){
  const nochmal=()=>{if(!kcSchrittNachtrag.some(s=>s.was===was))kcSchrittNachtrag.push({was,f:()=>kcKettenProtokoll(key,entry,idFeld,was,max),tx:""})};
  if(!window.KCHashChain?.anhaengenGespeichert){try{const rows=safeArray(key);if(!rows.some(r=>r&&r[idFeld]===entry[idFeld]))rows.push(entry);localStorage.setItem(key,JSON.stringify(max>0?rows.slice(-max):rows))}catch(err){console.error("Speicher voll",was,err);nochmal();kcSpeicherVollMelden(was)}return Promise.resolve()}
  return window.KCHashChain.anhaengenGespeichert(key,entry,{idFeld,max}).catch(err=>{console.error("Speicher voll",was,err);nochmal();kcSpeicherVollMelden(was)});
}
window.kcKettenProtokoll=kcKettenProtokoll;
function kcNachtragOffen(){return kcNichtGespeichert.kc_tip_records.length+kcNichtGespeichert.kc_donation_records.length+kcSchrittNachtrag.length}
function kcNachtragVersuchen(){Object.keys(kcNichtGespeichert).forEach(key=>{if(kcNichtGespeichert[key].length)kcListeSpeichern(key,null)});kcSchrittNachtrag.splice(0).forEach(s=>kcNachtragSchritt(s.was,s.f,s.tx));return kcNachtragOffen()}
// KC-KASSE-FERNLOESCHEN-NACHTRAG (r140, E10): Beim Fern-Löschen alles Vorgemerkte verwerfen - sonst schrieb die
// 20-s-Wiederholung gelöschte Trinkgelder/Spenden wieder hinein.
function kcNachtragVerwerfen(){Object.keys(kcNichtGespeichert).forEach(key=>{kcNichtGespeichert[key].length=0});kcSchrittNachtrag.length=0}
function kcSpeicherVollMelden(was){
  const text=`${was} NICHT dauerhaft gespeichert – Speicher voll. Kasse NICHT neu laden; der Eintrag wird nachgetragen, sobald Platz ist.`;
  try{setSystemHint(text,"error")}catch(err){}
  try{showMessage("Speicher voll","!",text)}catch(err){}
}
setInterval(()=>{try{if(kcNachtragOffen())kcNachtragVersuchen()}catch(err){}},20000);
window.addEventListener("beforeunload",e=>{try{if(kcNachtragOffen())kcNachtragVersuchen();if(kcNachtragOffen()||kcReklamationNachtrag){e.preventDefault();e.returnValue="Noch nicht gespeicherte Einträge"}}catch(err){}});
// KC-SCHULUNG-EIGENE-ABSCHLUESSE (r182, zwölfte Prüfung): Ein Übungs-Abschluss der Schulungskasse stand in derselben Liste wie die
// echten Abschlüsse. Lag echtes Wechselgeld oder Gutscheingeld auf dem Gerät (noch kein echter Bon), fehlte es danach im echten
// Tagesabschluss. Die Schulungskasse führt ihre Abschlüsse jetzt in einer eigenen Ablage - die echte Kasse sieht sie nie.
const CLOSING_KEY=KC_UEBUNG_FEST?"kc_closings_schulung":"kc_closings";
const TUV_REPORT_KEY="kc_tuv_last_v018";
const toCents=value=>Math.round(Number(value||0)*100);
const fromCents=value=>Number(value||0)/100;
function safeArray(key){try{const value=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(value)?value.filter(x=>x!==null&&x!==undefined):[]}catch{return []}}
function safeText(value,max=300){return String(value??"").replace(/[<>"'\u0000-\u001f]/g,"").trim().slice(0,max)}
function safeId(value,fallback){const id=String(value??"").replace(/[^A-Za-z0-9._:-]/g,"-").slice(0,80);return id||fallback}
function safeImage(value){const image=String(value||"").trim();return /^(assets\/[A-Za-z0-9._/-]+|data:image\/(png|jpeg|webp|gif);base64,)/i.test(image)?image:"assets/logo.webp"}
function operatorSlug(value,index=0){return safeId(String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),`bediener-${index+1}`)}
function normalizeOperatorProfiles(){
  const raw=Array.isArray(state.master.operatorProfiles)&&state.master.operatorProfiles.length?state.master.operatorProfiles:(state.master.operators||DEFAULTS.operators).map(name=>({name}));
  const used=new Set();state.master.operatorProfiles=raw.map((item,index)=>{const name=safeText(typeof item==="string"?item:item?.name,60)||`Bediener ${index+1}`;let id=operatorSlug(typeof item==="string"?name:item?.id||name,index),suffix=2;while(used.has(id))id=`${operatorSlug(name,index)}-${suffix++}`;used.add(id);return{id,name,code:`KCOPE1:${id}`,memberNo:typeof item==="object"?item?.memberNo:undefined}});
  state.master.operators=state.master.operatorProfiles.map(x=>x.name);
  if(!state.master.operatorProfiles.some(x=>x.name===state.master.operatorName))state.master.operatorName=state.master.operatorProfiles[0]?.name||"Bediener";
  return state.master.operatorProfiles;
}
// Geraete, die schon laufen, haben die alte, unvollstaendige Bedienerliste im Speicher -
// DEFAULTS greifen dort nicht mehr. Deshalb einmalig die fehlenden Profile nachtragen
// (Abgleich ueber die Mitgliedsnummer, nicht ueber den Namen). Danach bleibt die Liste
// frei bearbeitbar; die Nachruestung wiederholt sich nicht.
// BEFUND 02.09.2026: die Kasse ARBEITET mit ihrer Bedienerliste, legt sie aber nie ab, solange
// niemand etwas in den Einstellungen aendert - im Speicher steht dann nur {neuesLayout}. Fuer die
// Kasse selbst ist das folgenlos (sie faellt auf dieselben Vorgaben zurueck), fuer jedes andere
// Werkzeug auf diesem Geraet aber nicht: das Scanner-Testblatt las dort nach und fand nichts.
// Ein Zustand, den nur ein Teil des Programms kennt, ist genau die Sorte Halbwahrheit, an der
// hier schon mehrfach Zeit verloren ging. Deshalb wird die tatsaechlich benutzte Liste einmal
// festgeschrieben - dieselben Daten, nur nicht mehr unsichtbar.
function sichereBedienerlisteAb(){
  try{
    const roh=JSON.parse(localStorage.getItem("kc_master_v040")||"null");
    if(roh&&Array.isArray(roh.operatorProfiles)&&roh.operatorProfiles.length)return false;
    normalizeOperatorProfiles();
    saveMaster();
    return true;
  }catch(err){return false}
}
function ensureBedienerstamm(){
  const FLAG="kc_bedienerstamm_v18_migriert";
  try{
    if(localStorage.getItem(FLAG)==="done"){sichereBedienerlisteAb();return false}
    const vorhanden=normalizeOperatorProfiles();
    const bekannt=new Set(vorhanden.map(x=>x.memberNo).filter(Boolean));
    const fehlend=KC_BEDIENERSTAMM.filter(x=>x.memberNo&&!bekannt.has(x.memberNo));
    if(fehlend.length){state.master.operatorProfiles=vorhanden.concat(fehlend.map(x=>({...x})));normalizeOperatorProfiles();saveMaster()}
    localStorage.setItem(FLAG,"done");
    sichereBedienerlisteAb();
    return fehlend.length>0;
  }catch(err){console.error("Bedienerstamm konnte nicht nachgetragen werden",err);return false}
}
function sanitizeGroup(group,index){return {...group,id:safeId(group?.id,`WG-${index+1}`),name:safeText(group?.name||`Warengruppe ${index+1}`,80),shortName:safeText(group?.shortName||group?.name,40),notes:safeText(group?.notes,500),color:/^#[0-9a-f]{6}$/i.test(group?.color||"")?group.color:"#173765",sortOrder:Number(group?.sortOrder||((index+1)*10)),active:group?.active!==false}}
// 07.10.2026 (beim Durchspielen fuer die Uebungsliste gefunden: "Kunde fragt, ob im Gluehwein Allergene sind"):
// sanitizeProduct machte aus den strukturierten Artikelinformationen Text - das Allergen-Objekt
// (z. B. {sulphites:"contained"}) wurde zu "[object Object]", Freigabestatus, Kurzbeschreibung und
// Naehrwerte gingen verloren. Das Info-Fenster zeigte deshalb bei JEDEM Artikel "Allergene [object Object]"
// und "nicht vollstaendig geprueft". Jetzt bleiben die Angaben erhalten (nur Text bereinigt, Zahlen geprueft).
// Bereits verdorbene Angaben ("[object Object]") werden aus den eingebauten Standardangaben wiederhergestellt;
// der naechste Stammdaten-Abgleich vom PC-Manager liefert sie ohnehin vollstaendig.
function sanitizeProductInfo(info,id){
  info=info&&typeof info==="object"?info:{};
  if(info.allergens==="[object Object]"){const std=(typeof DEFAULT_PRODUCTS!=="undefined"?DEFAULT_PRODUCTS:[]).find(x=>x.id===id);info=std&&std.info&&typeof std.info==="object"?{...std.info}:{...info,allergens:""}}
  const t=(v,n=1500)=>safeText(v,n);
  if(typeof info.allergens!=="object"||info.allergens===null)return {ingredients:t(info.ingredients),allergens:t(info.allergens),contents:t(info.contents),important:t(info.important),notes:t(info.notes)};
  const STATUS=new Set(["contained","traces","free","unknown","not_checked"]);
  const allergens=Object.fromEntries(Object.entries(info.allergens).filter(([k,v])=>/^[a-z_]{2,20}$/.test(k)&&typeof v==="string").map(([k,v])=>[k,STATUS.has(v)?v:t(v,40)]));
  const nutrition=Object.fromEntries(Object.entries(info.nutrition&&typeof info.nutrition==="object"?info.nutrition:{}).filter(([k,v])=>/^[A-Za-z]{2,20}$/.test(k)&&v!==""&&v!==null&&Number.isFinite(Number(v))).map(([k,v])=>[k,Number(v)]));
  const out={status:info.status==="approved"?"approved":t(info.status||"incomplete",30),version:t(info.version,20),shortDescription:t(info.shortDescription),ingredients:t(info.ingredients),additives:t(info.additives),contents:t(info.contents),important:t(info.important),notes:t(info.notes),allergens,nutrition,
    manufacturer:t(info.manufacturer,120),supplier:t(info.supplier,120),source:t(info.source,200),validAt:t(info.validAt,40),approvedAt:t(info.approvedAt,40),approvedBy:t(info.approvedBy,80)};
  if(info.legacyAllergens)out.legacyAllergens=t(info.legacyAllergens);
  return out;
}
function sanitizeProduct(product,index){product=window.KCImagesV3.migrate({...product});const info=product?.info||{};return {...product,id:safeId(product?.id,`ART-${index+1}`),name:safeText(product?.name||`Artikel ${index+1}`,100),shortName:safeText(product?.shortName,60),receiptText:safeText(product?.receiptText||product?.name,100),category:safeText(product?.category,80),image:safeImage(product?.embeddedImage||product?.image),barcode:safeText(product?.barcode,80),price:Number(product?.price||0),purchasePrice:Number(product?.purchasePrice||0),active:product?.active!==false,info:sanitizeProductInfo(info,product?.id)}}
function transactionIdentity(t,index=0){return t.transactionId||`${t.registerId||"legacy"}:${t.bon||t.bonNumber||"?"}:${t.time||index}`}
// IndexedDB-Umstellung: siehe kc-transaction-store.js für die ausführliche Architektur-
// Begründung. _txCache/_trainingTxCache sind der synchrone Zwischenspeicher, den ALLE
// bestehenden Aufrufstellen von readTransactions()/saveTransactions() unverändert weiter sehen.
let _txCache=[],_trainingTxCache=[];
try{migrateTransactions()}catch(err){console.error("Transaktionsmigration (alte Schlüsselversionen) fehlgeschlagen",err)}
const _txHydrated=hydrateTransactionCache().catch(err=>{console.error("IndexedDB-Umsatzspeicher konnte nicht geladen werden, Kasse arbeitet vorerst nur im Arbeitsspeicher",err);return false});
window.__kcTxHydrated=_txHydrated;
window.__kcRehydrate=hydrateTransactionCache;
async function hydrateTransactionCache(){
  if(!window.KCTransactionStore)return false; // Modul nicht eingebunden (z.B. alter Cache) - Kasse funktioniert trotzdem, nur ohne dauerhafte IndexedDB-Speicherung
  const MIGRATION_DONE_KEY="kc_indexeddb_tx_migrated_v001";
  // Beim allerersten Start auf einem Gerät: die bisherigen localStorage-Daten (bereits durch
  // migrateTransactions() von älteren Schlüsselversionen konsolidiert) als "lokalen Bestand" in
  // die Zusammenführung geben. Bei jedem weiteren Start ist dieser Bestand bewusst leer - die
  // Zusammenführung wirkt dann als reine Selbstheilung: liegt in IndexedDB etwas, das aus
  // irgendeinem Grund gerade nicht im Zwischenspeicher wäre, wird es zurückgeholt.
  const firstRun=localStorage.getItem(MIGRATION_DONE_KEY)!=="done";
  // 08.10.2026: beim Nachladen (z. B. nach dem Einlesen der Startkarte) den laufenden Bestand
  // mitgeben - Verkaeufe seit dem Start bleiben so erhalten.
  const legacySales=firstRun?safeArray(TRANSACTION_KEY):_txCache;
  const legacyTraining=firstRun?safeArray(TRAINING_TRANSACTION_KEY):_trainingTxCache;
  // KC-NACH-PIN-KEIN-BON-WEG (19.12.2026, zweite Prüfung Befund 6): Das Nachladen läuft asynchron (z. B. direkt nach der PIN,
  // bei tausenden Bons Sekunden lang). Ein in dieser Zeit abgeschlossener Bon stand nur im Arbeitsspeicher-Stand und wurde danach
  // mit dem älteren Ergebnis überschrieben – er fehlte in der Anzeige, und ein späteres Speichern mit Löschen hätte ihn auch aus
  // der dauerhaften Speicherung entfernt. Jetzt wird alles, was während des Nachladens dazukam, mit übernommen.
  const startSales=_txCache,startTraining=_trainingTxCache;
  const [salesResult,trainingResult]=await Promise.all([
    window.KCTransactionStore.reconcile(window.KCTransactionStore.STORE_SALES,legacySales),
    window.KCTransactionStore.reconcile(window.KCTransactionStore.STORE_TRAINING,legacyTraining),
  ]);
  const dazu=(ergebnis,jetzt,start)=>jetzt===start?ergebnis:window.KCTransactionStore.inBuchungsreihenfolge(window.KCTransactionStore.mergeRows(ergebnis,jetzt));
  _txCache=dazu(salesResult.rows,_txCache,startSales);_trainingTxCache=dazu(trainingResult.rows,_trainingTxCache,startTraining);
  // Auch nach einem abgebrochenen Schreiben der Einstellungen keine Bonnummer doppelt vergeben.
  const letzteNummer=_txCache.reduce((max,row)=>{
    const nr=String(row.bonNumber??row.bon??"");
    return row.registerId===state.master.registerId&&/^\d+$/.test(nr)?Math.max(max,Number(nr)):max;
  },0);
  if(letzteNummer>=Number(state.master.nextBon||0)){
    state.master.nextBon=letzteNummer+1;try{saveMaster()}catch{}
  }
  kcBonNrVomKassenPc(); // r144 (PRUEFUNG_FUENF H4): nicht abwarten - der Abgleich laeuft auch mit jeder Buchungsantwort

  if(firstRun)localStorage.setItem(MIGRATION_DONE_KEY,"done");
  if(salesResult.recovered||trainingResult.recovered){
    setSystemHint(`Umsatzdaten aus der dauerhaften Speicherung wiederhergestellt · ${_txCache.length} Vorgänge`,"ok");
  }
  window.KCTransactionStore.requestPersistence().then(status=>{window.KC_STORAGE_PERSISTENCE_STATUS=status});
  const gesperrteZeilen=window.KCTransactionStore.gesperrteAnzahl?.()||0;
  if(gesperrteZeilen)setSystemHint(`${gesperrteZeilen} ältere Verkäufe sind verschlüsselt und werden nach dem Einlesen der Startkarte angezeigt – es geht nichts verloren`,"warn");
  return true;
}
// KC-BONNUMMER-JE-KASSE (r144, PRUEFUNG_FUENF H4): nextBon gehoert dem Geraet. Ein Ersatz-Tablet mit dem Zettel einer Kasse
// zaehlte deshalb von seinem eigenen Stand weiter und vergab Bonnummern dieser Kasse doppelt. Der Kassen-PC kennt die hoechste
// gemeldete Nummer je Kasse (beim Start abgefragt und in jeder Buchungsantwort) - darunter wird nie weitergezaehlt.
function kcBonNrMindestens(hoechste,registerId){
  const n=Number(hoechste);if(!Number.isInteger(n)||n<1||n>999999999999)return false;
  if(registerId!=null&&String(registerId)!==String(state.master.registerId))return false;
  if(n<Number(state.master.nextBon||0))return false;
  const alt=Number(state.master.nextBon||0);state.master.nextBon=n+1;
  kcNachtragSchritt("Bonnummer",()=>saveMaster());
  try{setSystemHint(`Bonnummer angehoben: Der Kassen-PC kennt für ${state.master.registerId} schon Bon ${String(n).padStart(6,"0")} – weiter mit ${bonText()} (vorher ${String(alt).padStart(6,"0")}).`,"warn")}catch(e){}
  return true;
}
window.kcBonNrMindestens=kcBonNrMindestens;
async function kcBonNrVomKassenPc(){
  try{
    const C=window.KCSyncConnection;if(!C||typeof C.buildUrl!=="function"||!state.master.registerId)return null;
    const url=new URL(C.buildUrl("/kc-sync-hoechste-bon"));url.searchParams.set("registerId",state.master.registerId);
    const a=await fetch(url.toString(),{cache:"no-store",signal:AbortSignal.timeout(3000)});if(!a.ok)return null;
    const d=await a.json();kcBonNrMindestens(d&&d.hoechsteBonNr,d&&d.registerId);return d;
  }catch(e){return null} // Kassen-PC nicht erreichbar oder aelter: Abgleich dann ueber die Buchungsantworten
}
function readTransactions(){return _txCache}
function readTrainingTransactions(){return _trainingTxCache}
function saveTransactions(rows,training=false,optionen=null){
  if(training)_trainingTxCache=rows;else _txCache=rows;
  // Der Zwischenspeicher wird SOFORT/synchron aktualisiert (Bon-Freigabe wartet auf nichts).
  // Die dauerhafte IndexedDB-Speicherung läuft im Hintergrund - schlägt sie fehl, wird erneut
  // versucht und der Bedienperson eine sichtbare Warnung angezeigt (eine fehlgeschlagene
  // dauerhafte Speicherung darf bei echten Kassendaten NIEMALS unbemerkt bleiben).
  if(window.KCTransactionStore){
    const storeName=training?window.KCTransactionStore.STORE_TRAINING:window.KCTransactionStore.STORE_SALES;
    persistTransactionsWithRetry(storeName,rows,1,optionen);
  }
}
function persistTransactionsWithRetry(storeName,rows,attempt=1,optionen=null){
  window.KCTransactionStore.replaceAll(storeName,rows,optionen).catch(err=>{
    console.error(`IndexedDB-Speicherung fehlgeschlagen (Versuch ${attempt})`,err);
    if(attempt<3){setTimeout(()=>persistTransactionsWithRetry(storeName,rows,attempt+1,optionen),1000*attempt);return}
    setSystemHint("Achtung: Umsatzdaten konnten nicht dauerhaft gespeichert werden - bitte Gerät nicht neu starten und KC Sync/Export prüfen","warn");
    notify("error","Dauerhafte Speicherung fehlgeschlagen","tx-persist-failed",15000);
  });
}
function migrateTransactions(){
  if(localStorage.getItem(TRANSACTION_MIGRATION_KEY)==="done")return;
  const merged=[],seen=new Set();
  [TRANSACTION_KEY,"kc_transactions_v030","kc_transactions_v020"].forEach(key=>safeArray(key).forEach((row,index)=>{
    const id=transactionIdentity(row,index);if(seen.has(id))return;seen.add(id);merged.push({...row,transactionId:row.transactionId||`legacy-${id}`});
  }));
  saveTransactions(merged.filter(row=>!row.training));
  const training=[...readTrainingTransactions(),...merged.filter(row=>row.training)];
  saveTransactions([...new Map(training.map((row,index)=>[transactionIdentity(row,index),row])).values()],true);
  localStorage.setItem(TRANSACTION_MIGRATION_KEY,"done");
}

const ADMIN_AUDIT_KEY="kc_admin_audit_v017",ADMIN_CHANGES_KEY="kc_admin_changes_v017";
// KC-PIN-SPERRE-DAUERHAFT (18.12.2026, Pruefung Punkt 13): Die Fehlversuchssperre lag nur im Arbeitsspeicher - einmal neu
// laden, und es gab wieder fuenf Versuche. Jetzt steht sie im Geraetespeicher, uebersteht das Neuladen und wird bei
// wiederholtem Scheitern laenger (30 s, 60 s, 2 min ... hoechstens 10 min). Ein richtiger Zugang setzt sie zurueck.
const ADMIN_SPERRE_KEY="kc_admin_sperre_v1";
function adminSperreLesen(){try{const s=JSON.parse(localStorage.getItem(ADMIN_SPERRE_KEY)||"{}"),jetzt=Date.now();return {versuche:Math.max(0,Number(s.versuche)||0),bis:Math.min(Math.max(0,Number(s.bis)||0),jetzt+600000),stufe:Math.min(10,Math.max(0,Number(s.stufe)||0))}}catch{return {versuche:0,bis:0,stufe:0}}}
const adminSperreStart=adminSperreLesen();
let adminSession=null,adminNavigationInProgress=false,adminFailedAttempts=adminSperreStart.versuche,adminLockedUntil=adminSperreStart.bis,adminSperrStufe=adminSperreStart.stufe;
function adminSperreMerken(){try{localStorage.setItem(ADMIN_SPERRE_KEY,JSON.stringify({versuche:adminFailedAttempts,bis:adminLockedUntil,stufe:adminSperrStufe}))}catch{}}
function adminSperreZurueck(){adminFailedAttempts=0;adminLockedUntil=0;adminSperrStufe=0;try{localStorage.removeItem(ADMIN_SPERRE_KEY)}catch{}}
const cloneData=value=>value==null?value:JSON.parse(JSON.stringify(value));
// KC-PROTOKOLL-LUECKENLOS (M19, r197): Das Verwaltungsprotokoll führt nur noch der Audit-Core (fortlaufende Nummer und Prüfsumme je
// Eintrag, IndexedDB, nichts fällt mehr weg). Die alte Liste (letzte 2.000) zieht einmal um. Im Protokoll steht nur eine Kennung, kein Name.
function kcProtokollKennung(credentialId){
  const k=window.KCAuditCore?.kennung;if(!k)return "unbekannt";
  if(adminSession)return adminSession.credentialId?k(adminSession.credentialId):"HAUPTVERWALTER";
  if(credentialId)return k(credentialId);
  const p=(state.master.operatorProfiles||[]).find(x=>x&&x.name===state.master.operatorName);return p?k(p.id):"unbekannt";
}
function kcAltesVerwaltungsprotokoll(){
  const rows=kcLagerLesen(ADMIN_AUDIT_KEY,"liste");if(!rows||!window.KCAuditCore?.alteEintraege)return;
  window.KCAuditCore.alteEintraege(rows).then(()=>{try{localStorage.removeItem(ADMIN_AUDIT_KEY)}catch{}}).catch(err=>console.warn("Altes Verwaltungsprotokoll bleibt im Gerätespeicher",err));
}
setTimeout(kcAltesVerwaltungsprotokoll,4000);
function adminChanges(){return kcLagerLesen(ADMIN_CHANGES_KEY,"liste")||[]}
function appendAdminAudit(action,result,details={}){
  try{
    window.KCAuditCore.append({action,result,actorId:kcProtokollKennung(details.credentialId),role:state.role||"cashier",deviceId:state.master.registerId,registerId:state.master.registerId,sessionId:adminSession?.sessionId||null,
      entity:details.entity,entityId:details.entityId,before:details.before,after:details.after,
      metadata:{loginMethod:adminSession?.loginMethod||details.loginMethod||undefined,details:details.message||undefined,uebung:state.master.trainingMode===true||undefined}});
  }catch(err){console.error("Protokolleintrag nicht gespeichert",action,err);kcSpeicherVollMelden("Verwaltungsprotokoll")}
}
// Konten (Namen) und Bons (haben ihre eigene Prüfkette) stehen im Protokoll nur mit der Kennung, nicht mit dem Inhalt.
function kcProtokollInhalt(entity,before,after){
  if(entity==="account"){const f=[...new Set([...Object.keys(before||{}),...Object.keys(after||{})])].filter(k=>JSON.stringify(before?.[k])!==JSON.stringify(after?.[k]));return {after:{felder:f}}}
  if(entity==="transaction")return {before:{bon:before?.bon??null,due:before?.due??null},after:{bon:after?.bon??null,due:after?.due??null}};
  return {before,after};
}
function recordAdminChange(entity,operation,entityId,before,after){
  const rows=adminChanges();rows.push({changeId:crypto.randomUUID(),time:new Date().toISOString(),registerId:state.master.registerId,registerName:state.master.registerName,sessionId:adminSession?.sessionId||null,actor:adminSession?.actor||state.master.operatorName||"Lokal",loginMethod:adminSession?.loginMethod||"local-ui",entity,operation,entityId,before:cloneData(before),after:cloneData(after)});
  appendAdminAudit(`${entity}-${operation}`,"success",{entity,entityId:String(entityId),...kcProtokollInhalt(entity,before,after)});localStorage.setItem(ADMIN_CHANGES_KEY,JSON.stringify(rows.slice(-5000)));renderAdminChangeStatus();   // Liste für den Export, das Protokoll steht im Audit-Core
}
function recordCollectionDiff(entity,before,after){
  const oldMap=new Map((before||[]).map(x=>[x.id,x])),newMap=new Map((after||[]).map(x=>[x.id,x]));
  newMap.forEach((value,id)=>{const old=oldMap.get(id);if(!old||JSON.stringify(old)!==JSON.stringify(value))recordAdminChange(entity,old?"update":"create",id,old||null,value)});
  oldMap.forEach((value,id)=>{if(!newMap.has(id))recordAdminChange(entity,"delete",id,value,null)});
}
function renderAdminChangeStatus(){const node=el("adminChangeCount");if(node)node.textContent=`${adminChanges().length} Änderung(en) · Protokoll wird geprüft …`;kcProtokollStandZeigen(node)}
async function kcProtokollStandZeigen(node){
  if(!node||!window.KCAuditCore?.pruefen)return;
  const zahl=`${adminChanges().length} Änderung(en)`;let text;
  try{const s=await window.KCAuditCore.stand(),p=s.ok?await window.KCAuditCore.pruefen():null;
    text=!s.ok?`Protokoll: Stand unbekannt (${s.fehler||"Speicher nicht lesbar"})`:p.ok===null?"Protokoll: noch kein Eintrag":p.ok?`Protokoll lückenlos: Nr. 1 bis ${p.anzahl}`:`⚠ Protokoll ab Nr. ${p.nr} ${p.grund==="fehlt"?"unvollständig":"verändert"}`;
    if(s.wartend)text+=` · ${s.wartend} noch ohne Nummer`;
  }catch(err){text="Protokoll: Stand unbekannt"}
  if(node.isConnected)node.textContent=`${zahl} · ${text}`;
}function beginAdminSession(loginMethod,actor,credentialId=null){
  adminSession={sessionId:crypto.randomUUID(),startedAt:new Date().toISOString(),loginMethod,actor,credentialId,valid:true};
  state.role="superadmin";
  document.body.classList.add("role-admin","role-superadmin","admin-open");
  appendAdminAudit("login","success");
  // Chromium/Tablet: modale Dialoge nicht im selben Ereigniszyklus wechseln.
  // Der direkte close()+showModal()-Wechsel konnte Backdrop und UI einfrieren.
  runAfterDialogClosed(el("serviceDialog"),()=>{
    const home=el("adminHomeDialog");
    if(home&&!home.open)home.showModal();
  });
}
function endAdminSession(reason="logout"){
  if(adminSession)appendAdminAudit("logout","success",{message:reason});adminSession=null;state.role="cashier";document.body.classList.remove("admin-open","role-admin","role-superadmin");
}
function adminAccessLocked(){
  if(Date.now()<adminLockedUntil){el("serviceError").textContent=`Zu viele Fehlversuche. Bitte ${Math.ceil((adminLockedUntil-Date.now())/1000)} Sekunden warten.`;return true}return false;
}
function registerAdminFailure(loginMethod,message,credentialId=null){
  adminFailedAttempts++;appendAdminAudit("login","rejected",{loginMethod,message,credentialId});if(adminFailedAttempts>=5){adminLockedUntil=Date.now()+Math.min(30000*2**adminSperrStufe,600000);adminSperrStufe=Math.min(10,adminSperrStufe+1);adminFailedAttempts=0}adminSperreMerken();el("serviceError").textContent=message;
}

function salesForStats(){
  return readTransactions();
}
function articleSalesCount(id){
  return salesForStats().reduce((sum,t)=>sum+(t.items||[]).filter(i=>i.id===id).reduce((s,i)=>s+Number(i.qty||0),0),0);
}
// 08.10.2026 (Gesamtpruefung, gemessen): wurde bei JEDEM Antippen fuer JEDE Kachel ueber alle
// Bons neu gezaehlt (bei 3000 Bons ~50 ms je Tipp, am Tablet bis 2 s). Jetzt einmal zaehlen und
// merken, bis ein neuer Bon dazukommt oder sich die Artikelliste aendert - Ergebnis identisch.
let _autoFavMerker={liste:null,anzahl:-1,artikel:"",ids:[]};
// 13.12.2026 KC-KASSE-AUTO-FAVORITEN (Betreiber: „Der Eierpunsch ist laut Verkaufstafel der meistverkaufte Artikel. Warum ist
// der nicht in Favoriten?“ - „Ja, bau die automatischen Favoriten ein“): der Reiter „Favoriten“ (und die Favoritenleiste)
// zeigte nur die feste Liste und die im PC-Manager angehakten Artikel. Die automatischen Favoriten (die 6 meistverkauften
// Artikel dieser Kasse) bekamen nur den Stern auf der Kachel. Jetzt stehen sie auch im Reiter - solange die Einstellung
// „Automatische Favoriten“ an ist. Pfandartikel (Glasrückgabe usw.) bleiben draussen: die haben ihren eigenen Reiter.
const FESTE_FAVORITEN=["grot","gweiss","feuer","sauerkrautmett","gruenkohlmett"];
// 13.12.2026 KC-KASSE-FAVORITEN-OHNE-AUSVERKAUFT, KICC-F-121 (Betreiber: „dass in Favoriten keine Artikel erscheinen die ausverkauft
// sind“): ausverkaufte Artikel (kc-ausverkauft.js, auch über Grundlage wie Glühwein rot → Feuerzangenbowle oder über
// Kombi-Bestandteile) stehen weder im Reiter „Favoriten“ noch in der Favoritenleiste, und der Zähler am Reiter zählt sie
// nicht mit. In ihrer eigenen Warengruppe bleiben sie mit rotem Kreuz sichtbar; nach „Wieder verfügbar“ sind sie zurück.
// KC-NUMMERNWECHSEL-UEBERALL (r197): heutige Nummer eines Artikels, dessen Nummer im PC-Manager geändert wurde (kommt mit den Stammdaten).
// Trägt ein Artikel die alte Nummer noch oder wieder, gilt sie weiter. Bons werden nie umgeschrieben – nur beim Zuordnen gelesen.
function kcHeutigeNummer(id){const m=state.master.artikelNummernwechsel;return m&&typeof m==="object"&&Object.prototype.hasOwnProperty.call(m,id)&&!PRODUCTS.some(p=>p.id===id)?m[id]:id}
window.kcHeutigeNummer=kcHeutigeNummer;
function istFavorit(p){
  if(!p)return false;
  if(window.KCAusverkauftSammel?.istAusverkauft?.(p))return false;
  if(FESTE_FAVORITEN.some(id=>kcHeutigeNummer(id)===p.id)||p.favorite)return true;
  return state.master.autoFavorites!==false&&p.category!=="Pfand"&&!p.manualDeposit&&autoFavoriteIds().includes(p.id);
}
function autoFavoriteIds(){
  const liste=salesForStats();
  const artikel=PRODUCTS.map(p=>p.id).join("|");
  if(_autoFavMerker.liste===liste&&_autoFavMerker.anzahl===liste.length&&_autoFavMerker.artikel===artikel)return _autoFavMerker.ids;
  const zaehler=new Map();
  const heute=new Map(),nr=id=>{if(!heute.has(id))heute.set(id,kcHeutigeNummer(id));return heute.get(id)};
  liste.forEach(t=>(t.items||[]).forEach(i=>zaehler.set(nr(i.id),(zaehler.get(nr(i.id))||0)+Number(i.qty||0))));
  const ids=[...PRODUCTS]
    .map(p=>({id:p.id,count:zaehler.get(p.id)||0}))
    .sort((a,b)=>b.count-a.count)
    .filter(x=>x.count>0)
    .slice(0,6)
    .map(x=>x.id);
  _autoFavMerker={liste,anzahl:liste.length,artikel,ids};
  return ids;
}
function setSystemHint(text,type="ok"){
  if(window.KCMessageCore?.add){window.KCMessageCore.add(text,type);return;}
  const n=el("notificationBar");if(!n)return;n.textContent=String(text||"");
}

const WORKSPACE_BUTTONS=[
  {id:"payBtn",label:"BEZAHLEN",symbol:"💳",locked:true,defaultOrder:10,defaultSize:"xl",defaultColor:"#167447"},
  {id:"discountBtn",label:"RABATT",symbol:"🏷",defaultOrder:15,defaultSize:"md",defaultColor:"#b66b00"},
  {id:"staffBtn",label:"SONDER",symbol:"⭐",defaultOrder:20,defaultSize:"md",defaultColor:"#315d8d"},
  {id:"trainingModeBtn",label:"TESTMODUS",symbol:"🎓",defaultOrder:25,defaultSize:"md",defaultColor:"#075fbd"},
  {id:"depositBtn",label:"PFANDRÜCKGABE",symbol:"♻",defaultOrder:30,defaultSize:"md",defaultColor:"#216b5a"},
  {id:"tipBtn",label:"TRINKGELD",symbol:"💝",defaultOrder:40,defaultSize:"md",defaultColor:"#7b4d8f"},
  {id:"printBonBtn",label:"BONDRUCK",symbol:"🧾",defaultOrder:50,defaultSize:"md",defaultColor:"#4c5b6b"},
  {id:"moreBtn",label:"MEHR",symbol:"•••",defaultOrder:70,defaultSize:"sm",defaultColor:"#354253"}
];
const WORKSPACE_SYMBOLS=["💳","👥","♻","💝","🧾","🔐","•••","💶","🛒","⭐","✓","⚙","☕","🍟","🌭","🥤","🎄"];
function defaultWorkspace(){return Object.fromEntries(WORKSPACE_BUTTONS.map(x=>[x.id,{visible:true,order:x.defaultOrder,size:x.defaultSize,textScale:"normal",color:x.defaultColor,label:x.label,symbol:x.symbol,image:""}]))}
let workspaceDraft=null;
function workspaceConfig(){
  const defaults=defaultWorkspace(),saved=state.master.workspaceButtons&&typeof state.master.workspaceButtons==="object"?state.master.workspaceButtons:{};
  const cfg=Object.fromEntries(Object.keys(defaults).map(id=>[id,{...defaults[id],...(saved[id]||{})}]));
  // KC-KASSE-SONDER (15.12.2026): der Knopf PERSONAL heisst jetzt SONDER. Beim Speichern der
  // Einstellungen wurde die alte Standardbeschriftung mitgespeichert - die gilt weiter als
  // "Standard" und wird umbenannt. Eine selbst gewaehlte Beschriftung bleibt unberuehrt.
  if(cfg.staffBtn.label==="PERSONAL"&&(!cfg.staffBtn.symbol||cfg.staffBtn.symbol==="👥")){cfg.staffBtn.label=defaults.staffBtn.label;cfg.staffBtn.symbol=defaults.staffBtn.symbol}
  return cfg;
}
function applyWorkspace(){
  const cfg=workspaceConfig();
  WORKSPACE_BUTTONS.forEach(def=>{
    const node=el(def.id),c=cfg[def.id];if(!node||!c)return;
    node.style.order=String(Number(c.order)||def.defaultOrder);
    node.style.setProperty("--workspace-color",c.color||def.defaultColor);
    node.classList.add("workspace-button");
    node.dataset.workspaceSize=c.size||"md";node.dataset.workspaceText=c.textScale||"normal";
    if(def.id!=="payBtn") node.hidden=c.visible===false;
    const text=`${c.symbol||""}${c.symbol?" ":""}${c.label||def.label}`;
    // r142 (G12): eigene Beschriftung kennzeichnen - das neue Layout kürzt dann nicht (kc-layout-neu.js 0.1.5).
    if(c.image||(c.label&&c.label!==def.label)||(c.symbol||"")!==(def.symbol||""))node.dataset.kcEigeneBeschriftung="1";else delete node.dataset.kcEigeneBeschriftung;
    if(def.id==="payBtn"){
      const span=node.querySelector("span");if(span)span.textContent=text;
    }else node.innerHTML=c.image?`<img class="workspace-button-image" src="${escapeHtml(c.image)}" alt=""><span>${escapeHtml(text)}</span>`:escapeHtml(text);
  });
}
function renderWorkspaceEditor(){
  const list=el("workspaceEditorList");if(!list)return;
  workspaceDraft=workspaceDraft||workspaceConfig();
  const rows=WORKSPACE_BUTTONS.slice().sort((a,b)=>(workspaceDraft[a.id]?.order||0)-(workspaceDraft[b.id]?.order||0));
  list.innerHTML=rows.map((def,index)=>{const c=workspaceDraft[def.id];return `<article class="workspace-editor-row" data-workspace-id="${def.id}">
    <div class="workspace-order"><button type="button" data-ws-move="up" ${index===0?"disabled":""}>↑</button><button type="button" data-ws-move="down" ${index===rows.length-1?"disabled":""}>↓</button></div>
    <label class="workspace-visible"><input type="checkbox" data-ws-field="visible" ${c.visible!==false||def.locked?"checked":""} ${def.locked?"disabled":""}><span>Sichtbar</span></label>
    <div class="workspace-sample" style="--sample-color:${escapeHtml(c.color)}">${c.image?`<img src="${escapeHtml(c.image)}" alt="">`:escapeHtml(c.symbol)} <b>${escapeHtml(c.label)}</b></div>
    <label>Text<input data-ws-field="label" maxlength="22" value="${String(c.label).replace(/&/g,'&amp;').replace(/"/g,'&quot;')}"></label>
    <label>Symbol<select data-ws-field="symbol">${WORKSPACE_SYMBOLS.map(s=>`<option ${s===c.symbol?"selected":""}>${s}</option>`).join("")}</select></label>
    <label>Größe<select data-ws-field="size"><option value="sm" ${c.size==="sm"?"selected":""}>Klein</option><option value="md" ${c.size==="md"?"selected":""}>Mittel</option><option value="lg" ${c.size==="lg"?"selected":""}>Groß</option><option value="xl" ${c.size==="xl"?"selected":""}>Sehr groß</option></select></label>
    <label>Schrift<select data-ws-field="textScale"><option value="small" ${c.textScale==="small"?"selected":""}>Klein</option><option value="normal" ${c.textScale==="normal"?"selected":""}>Normal</option><option value="large" ${c.textScale==="large"?"selected":""}>Groß</option></select></label>
    <label>Farbe<input type="color" data-ws-field="color" value="${c.color}"></label>
    <label class="workspace-image-upload">Bild<input type="file" data-ws-image accept="image/*"></label><button type="button" data-ws-clear-image ${c.image?"":"disabled"}>Bild löschen</button>
  </article>`}).join("");
  list.querySelectorAll("[data-ws-field]").forEach(input=>input.onchange=()=>{const row=input.closest("[data-workspace-id]"),id=row.dataset.workspaceId,field=input.dataset.wsField;workspaceDraft[id][field]=input.type==="checkbox"?input.checked:input.value;renderWorkspaceEditor()});
  list.querySelectorAll("[data-ws-move]").forEach(btn=>btn.onclick=()=>{const id=btn.closest("[data-workspace-id]").dataset.workspaceId,ordered=WORKSPACE_BUTTONS.map(x=>x.id).sort((a,b)=>workspaceDraft[a].order-workspaceDraft[b].order),i=ordered.indexOf(id),j=btn.dataset.wsMove==="up"?i-1:i+1;if(j<0||j>=ordered.length)return;[ordered[i],ordered[j]]=[ordered[j],ordered[i]];ordered.forEach((key,k)=>workspaceDraft[key].order=(k+1)*10);renderWorkspaceEditor()});
  list.querySelectorAll("[data-ws-image]").forEach(input=>input.onchange=()=>{const file=input.files?.[0];if(!file)return;if(file.size>350000){setSystemHint("Bild ist zu groß (maximal 350 KB)","warn");return}const id=input.closest("[data-workspace-id]").dataset.workspaceId,r=new FileReader();r.onload=()=>{workspaceDraft[id].image=String(r.result);renderWorkspaceEditor()};r.readAsDataURL(file)});
  list.querySelectorAll("[data-ws-clear-image]").forEach(btn=>btn.onclick=()=>{workspaceDraft[btn.closest("[data-workspace-id]").dataset.workspaceId].image="";renderWorkspaceEditor()});
}
function workspacePreset(name){const d=defaultWorkspace();Object.keys(d).forEach((id,i)=>{if(name==="compact"){d[id].size=id==="payBtn"?"lg":"sm";d[id].textScale="small"}else if(name==="touch"){d[id].size=id==="payBtn"?"xl":"lg";d[id].textScale="large"}else{d[id].size=id==="payBtn"?"xl":"md";d[id].textScale="normal"}});workspaceDraft=d;renderWorkspaceEditor()}

function renderWorkspaceModePanel(){
  const training=!!state.master.trainingMode,discount=discountAmount()>0;
  document.body.classList.toggle("training-mode",training);
  document.body.classList.toggle("discount-mode",discount);
  const trainingBanner=el("trainingBanner"),discountBanner=el("discountBanner"),panel=el("workspaceModePanel");
  if(trainingBanner)trainingBanner.hidden=!training;
  if(discountBanner)discountBanner.hidden=!discount;
  if(panel)panel.hidden=!(training||discount);
}
const kcTrainingEndetJetzt=()=>state.master.allowTraining===false&&state.master.trainingMode&&!KC_TRAINING_FEST&&!state.cart.length&&!state.saleInProgress;
function applyModes(){
  // KC-TRAINING-ENDE-NUR-OHNE-BON (r186, sechzehnte Prüfung): Schaltete der PC-Manager Training ab, während ein Übungsbon offen war,
  // wurde dieser Bon als echter Verkauf gebucht. Das Training endet jetzt erst, wenn der Einkaufswagen leer ist (renderCart, completeSale).
  if(kcTrainingEndetJetzt())state.master.trainingMode=false;
  if(state.master.showRushMode===false&&state.master.rushMode)state.master.rushMode=false;
  window.dispatchEvent(new Event("kc-uebung-geaendert")); // KC-TRAININGSKNOPF-GETRENNT (r185): Module schalten zwischen echter und Übungsliste um
  el("rushModeBtn")?.classList.toggle("active",!!state.master.rushMode);
  el("trainingModeBtn")?.classList.toggle("active",!!state.master.trainingMode);
  el("trainingModeTopBtn")?.classList.toggle("active",!!state.master.trainingMode);
  el("trainingModeTopBtn")?.setAttribute("aria-pressed",String(!!state.master.trainingMode));
  el("rushModeBtn")?.setAttribute("aria-pressed",String(!!state.master.rushMode));
  const trainingTop=el("trainingModeTopBtn");if(trainingTop)trainingTop.hidden=!!state.master.rushMode;
  const totalFlag=el("grandTotalTrainingFlag");if(totalFlag)totalFlag.hidden=!state.master.trainingMode;

  const sales=document.querySelector(".sales-area");
  sales?.classList.toggle("mode-training",!!state.master.trainingMode);
  sales?.classList.toggle("mode-rush",!!state.master.rushMode);

  const panel=el("workspaceModePanel");
  const text=el("workspaceModeText");
  const labels=[];
  if(state.master.trainingMode)labels.push("Trainingsmodus aktiv");
  if(state.master.rushMode)labels.push("Stoßzeiten aktiv");
  if(text)text.textContent=labels.join(" · ");
  if(panel)panel.hidden=labels.length===0;

  // BEFUND aus der TÜV-Prüfung: die Anzeige "Normalbetrieb" in der Kopfzeile stand fest
  // im HTML und wurde NIE geändert - sie zeigte also auch im Trainingsmodus und in
  // Stoßzeiten weiter "Normalbetrieb" an. Wer im Betrieb kurz auf die Kopfzeile schaut,
  // bekam damit eine falsche Auskunft darüber, ob echt gebucht wird. Jetzt sagt sie die
  // Wahrheit, und im Trainingsmodus fällt sie zusätzlich farblich auf.
  const modus=el("modeStatus");
  if(modus){
    modus.textContent=labels.length?labels.join(" · "):"Normalbetrieb";
    modus.classList.toggle("modus-training",!!state.master.trainingMode);
    modus.classList.toggle("modus-stoss",!!state.master.rushMode&&!state.master.trainingMode);
    modus.title=state.master.trainingMode
      ?"Trainingsmodus: Buchungen zählen NICHT als echter Umsatz"
      :(state.master.rushMode?"Stoßzeiten: verkürzte Bedienung":"Normalbetrieb: Buchungen zählen als echter Umsatz");
  }

  document.body.classList.toggle("rush-mode",!!state.master.rushMode);

  // BEFUND 31.08.2026 (Generalprobe): body.training-mode wurde AUSSCHLIESSLICH in
  // renderWorkspaceModePanel() gesetzt, und diese Funktion wird nur aus
  // renderDiscountSummary() heraus aufgerufen - also erst beim naechsten Neuzeichnen des
  // Bons. Wer den Trainingsmodus bei leerem Bon einschaltete, bekam deshalb NICHT den
  // orangefarbenen Rahmen um den ganzen Bildschirm, nicht die dunklere Kopfzeile und nicht
  // die blaue Arbeitsflaeche - also genau die Signale, an denen man von weitem erkennt,
  // dass hier gerade NICHT echt gebucht wird. Sie kamen erst, sobald jemand einen Artikel
  // antippte. Am Stand ist das die falsche Reihenfolge: erst sieht man es, dann bucht man.
  // Gemessen: nach dem Umschalten stand in der Kopfzeile "Trainingsmodus aktiv", aber
  // document.body trug die Klasse nicht.
  renderWorkspaceModePanel();
}

// Vom Manager eingetroffene Darstellung sofort anwenden (siehe kc-sync-master-data.js).
// Ohne das wuerde eine geaenderte Knopfgroesse erst nach einem Neustart der Kasse sichtbar -
// am Stand faellt das niemandem auf, und es sieht aus, als sei die Uebertragung gescheitert.
window.applyMasterSettings=function(){
  try{
    const gemeinsam=JSON.parse(localStorage.getItem("kc_master_v040")||"{}");
    if(KC_NUR_HIER.length){[...KC_NUR_HIER,...Object.keys(kcMasterEigen)].forEach(k=>delete gemeinsam[k]);kcMasterGelesen(gemeinsam)}   // KC-UEBUNG-SCHREIBT-NICHT-ECHT
    state.master={...state.master,...gemeinsam};
    applyVisibility();renderHeader();renderCategories();renderProducts();
  }catch(e){console.error("Darstellung konnte nicht angewendet werden",e)}
};
function applyVisibility(){applyModes();
  document.body.classList.toggle("hide-staff",state.master.showStaff===false);
  // Neues Kassenlayout: wird ueber eine einzige Klasse am body geschaltet. Steht sie nicht,
  // greift keine einzige der neuen Regeln und die Kasse sieht exakt aus wie bisher.
  document.body.classList.toggle("kc-layout-neu",state.master.neuesLayout===true);
  document.body.classList.toggle("hide-tip",state.master.showTip===false);
  document.body.classList.toggle("hide-deposit",state.master.showDeposit===false);
  document.body.classList.toggle("hide-print",state.master.showPrint===false);
  document.body.classList.toggle("hide-more",state.master.showMore===false);
  document.body.classList.toggle("hide-change",state.master.showChange===false&&state.master.requireChangeFlow!==true);
  // EC ist derzeit nur ein Platzhalter ohne Buchungsweg und gehört nicht an den Stand.
  document.body.classList.add("hide-card");
  document.body.classList.toggle("hide-account",state.master.showAccount===false);
  document.body.classList.toggle("hide-discount",state.master.showDiscount===false);
  document.body.classList.toggle("hide-happyhour",state.master.showHappyHour===false);
  document.body.classList.toggle("hide-rush",state.master.showRushMode===false);
  document.body.classList.toggle("hide-training",state.master.allowTraining===false);
  const optionalVisible=[state.master.showStaff,state.master.showTip,state.master.showDeposit,state.master.showPrint,state.master.showMore].filter(value=>value!==false).length,actions=el("payBtn")?.closest(".main-actions");
  actions?.classList.toggle("pay-priority",optionalVisible<=3);actions?.classList.toggle("pay-minimal",optionalVisible===1);actions?.classList.toggle("pay-only",optionalVisible===0);
}
function renderHeader(){applyVisibility();normalizeOperatorProfiles();el("clubName").textContent=state.master.clubName;el("clubLogo").src=safeImage(state.master.clubLogo||"assets/kochmuetze-weiss.png");el("eventName").textContent=state.master.eventName;el("registerName").textContent=state.master.registerName;el("operatorName").textContent=`Bediener: ${state.master.operatorName}`;el("version").textContent=kcStandText();el("version").title=`${VERSION} · Build ${BUILD}`;el("operatorBtnName").textContent=state.master.operatorName;const needs=state.master.requireOperatorConfirmation===true&&!state.operatorConfirmedForSale;el("operatorConfirmState").textContent=needs?"vor Artikel bestätigen":"aktiv";el("operatorBtn").classList.toggle("needs-confirmation",needs);aktualisiereOperatorBtnLed()}
// Anwesenheits-LED direkt am Bediener-Knopf im Kopf (nicht nur in der aufgeklappten Liste) -
// zeigt ohne zusaetzlichen Klick, ob der GERADE gebuchte Bediener anwesend ist. Bei "Team"
// (kein echter Mensch) bleibt die LED ausgeblendet, genau wie in der Liste selbst.
function aktualisiereOperatorBtnLed(){
  const led=el("operatorBtnLed");
  if(!led)return;
  const profil=normalizeOperatorProfiles().find(p=>p.name===state.master.operatorName);
  if(!profil||profil.id==="team"){led.style.display="none";return}
  led.style.display="";
  led.className=`operator-led operator-led-${window.KCTeamPraesenz?window.KCTeamPraesenz.farbe(profil.id):"rot"}`;
}
function tick(){const d=new Date();el("dateText").textContent=d.toLocaleDateString("de-DE");el("timeText").textContent=d.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})}
// KC-KASSE-HH-REITER (17.12.2026, Wunsch Betreiber): "Wenn kein Happy Hour eingeschaltet, dann oben keine Warengruppe
// Happy Hour anzeigen, dafuer die anderen breiter." Der Reiter aus dem Zeitplan erscheint ohnehin nur, solange die
// Happy Hour laeuft. Eine im PC-Manager angelegte WARENGRUPPE mit diesem Namen stand dagegen dauernd da - sie wird
// jetzt ebenfalls nur gezeigt, solange die Happy Hour laeuft. Die uebrigen Reiter teilen sich die Breite.
function istHappyHourName(name){return /^happy[\s-]?hour$/i.test(String(name||"").trim())}
function happyHourLaeuft(now=new Date()){return dynamicOfferProducts("happyhour",now).length>0}
function categories(){
  const hhAn=happyHourLaeuft();
  const groups=visibleGroups().filter(g=>hhAn||!istHappyHourName(g.name)),names=groups.map(g=>g.name),base=[...new Set([...offerCategoryNames(),...names,...(names.length?["Favoriten"]:[])])]; // Set: Zeitplan-Reiter und gleichnamige Warengruppe nicht doppelt
  const configured=Array.isArray(state.master.categoryOrder)?state.master.categoryOrder:[];
  // 07.10.2026 (Betreiber): "die Reihenfolge der Warengruppen muss sein: Getraenke, Essen, Pfand, Favoriten,
  // Kombinationen, Sonstiges". Gilt, solange im PC-Manager keine eigene Reihenfolge gesendet wurde.
  // Zeitlich begrenzte Aktionen (Angebote, Happy Hour) bleiben wie bisher vorne, alles Unbekannte hinten.
  if(!configured.length){
    const STANDARD=["Getränke","Speisen","Pfand","Favoriten",KOMBI_GRUPPE,"Sonstiges"],aktionen=offerCategoryNames();
    const rang=(name,index)=>aktionen.includes(name)?-1:STANDARD.includes(name)?STANDARD.indexOf(name):STANDARD.length+index;
    return base.map((name,index)=>({name,r:rang(name,index),index})).sort((x,y)=>x.r-y.r||x.index-y.index).map(x=>x.name);
  }
  const keyFor=name=>name==="Favoriten"?"Favoriten":(groups.find(g=>g.name===name)?.id||name);
  const rank=new Map(configured.map((key,index)=>[String(key),index]));
  // 07.10.2026: Fehlt eine der Standardgruppen in der gesendeten Reihenfolge (der PC-Manager kennt z. B.
  // die Gruppe "Kombi" nicht - die legt die Kasse selbst an), steht sie direkt hinter ihrem Vorgaenger aus
  // der Standard-Reihenfolge statt ganz am Ende. Alles andere wie bisher.
  const STANDARD=["Getränke","Speisen","Pfand","Favoriten",KOMBI_GRUPPE,"Sonstiges"];
  const fehlendRang=(name,index)=>{const k=STANDARD.indexOf(name);if(k<0)return configured.length+index;
    for(let j=k-1;j>=0;j--){const v=base.includes(STANDARD[j])&&rank.get(keyFor(STANDARD[j]));if(typeof v==="number")return v+0.5}
    return -0.5};
  return base.map((name,index)=>({name,index,rank:rank.has(keyFor(name))?rank.get(keyFor(name)):fehlendRang(name,index)})).sort((a,b)=>a.rank-b.rank||a.index-b.index).map(x=>x.name);
}
function ensureActiveCategory(){
  const available=categories();
  if(!available.includes(state.activeCategory))state.activeCategory=available[0]||"Getränke";
}
// Warengruppen-Symbole als gezeichnete Bilder statt Emoji.
//
// BEFUND (User am Stand): "man erkennt die Symbole nicht gut". Ursache: es waren Farb-Emoji.
// Die lassen sich NICHT einfaerben - auf dunklem Gruppen-Hintergrund bleibt das Recycling-Zeichen
// gruen und das Fragezeichen rot, und auf jedem Geraet sehen sie anders aus (Windows, Linux, iPad
// haben eigene Emoji-Schriften). Gezeichnete Symbole nehmen die Schriftfarbe an, sind ueberall
// gleich und beliebig vergroesserbar.
const KATEGORIE_BILDER={
  // Flasche und Glas nebeneinander - vom User so gewuenscht.
  "Getränke":'<path d="M4 8h6l-.7 11a1.6 1.6 0 0 1-1.6 1.5H6.3A1.6 1.6 0 0 1 4.7 19L4 8z"/><path d="M4.4 12h5.2"/><path d="M16 2.5h3v2.2c0 .6.3 1.1.7 1.5.8.7 1.3 1.7 1.3 2.8V19a1.6 1.6 0 0 1-1.6 1.5h-2.8A1.6 1.6 0 0 1 15 19V9c0-1.1.5-2.1 1.3-2.8.4-.4.7-.9.7-1.5V2.5z"/><path d="M15 12h6"/>',
  // Teller in der Mitte, Messer links, Gabel rechts - vom User so gewuenscht.
  "Speisen":'<circle cx="12" cy="12" r="5.6"/><circle cx="12" cy="12" r="2.6"/><path d="M3.4 3.2c1 1.5 1.5 3.1 1.5 4.8 0 1-.5 1.8-1.4 2.2M3.5 21V10.2"/><path d="M19 3.2v4.2M21 3.2v4.2M20 7.4c1 0 1.7.8 1.6 1.8L21 21"/>',
  "Pfand":'<path d="M8.2 3.4 5 8.8M13 8.8 9.8 3.4"/><rect x="3" y="11.8" width="18" height="8.8" rx="1.7"/><path d="M3 11.8h18M9 11.8v8.8M15 11.8v8.8"/><path d="M16.6 3.4c1.7 1.3 2.8 3.3 2.8 5.5"/>',
  "Favoriten":'<path d="m12 3.4 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.5l5.8-.8z" fill="currentColor" stroke="none"/>',
  "Sonstiges":'<path d="M8.6 8.6a3.5 3.5 0 1 1 4.6 3.3c-.9.3-1.5 1.1-1.5 2v.8"/><circle cx="11.7" cy="18.6" r="1.1" fill="currentColor" stroke="none"/>',
  "Kombi":'<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 13h18M12 9v12"/><path d="M12 9c-2.5 0-4-1-4-2.5S9.5 4 12 9zM12 9c2.5 0 4-1 4-2.5S14.5 4 12 9z"/>',
  "Packages":'<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 13h18M12 9v12"/><path d="M12 9c-2.5 0-4-1-4-2.5S9.5 4 12 9zM12 9c2.5 0 4-1 4-2.5S14.5 4 12 9z"/>',
  "Angebote":'<path d="M20.5 12.7 12.8 20.4a1.7 1.7 0 0 1-2.4 0l-6.8-6.8a1.7 1.7 0 0 1-.5-1.2V4.6c0-.9.7-1.6 1.6-1.6h7.8c.5 0 .9.2 1.2.5l6.8 6.8c.7.7.7 1.7 0 2.4z"/><circle cx="7.6" cy="7.6" r="1.3"/>',
  "Happy Hour":'<path d="M3.5 4.5h17L13.4 13v6.5M13.4 19.5H9.2M13.4 19.5h4.2"/><path d="M6.2 8h12"/>',
};
function kategorieSymbol(name){
  const bild=KATEGORIE_BILDER[name];
  if(bild)return `<svg class="kategorie-bild" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${bild}</svg>`;
  // Unbekannte Gruppen (im Manager frei anlegbar) behalten ihr Kuerzel.
  return `<span class="kategorie-kuerzel" aria-hidden="true">${escapeHtml(name.slice(0,2).toUpperCase())}</span>`;
}

// --- Farbe der Warengruppe lesbar machen -------------------------------------------------
// BEFUND (User): "mach die Farben nicht ganz so dunkel, man erkennt die Symbole darin nicht gut".
// Die Farben kommen aus dem PC-Manager und koennen beliebig sein - deshalb wird NICHT pauschal
// aufgehellt, sondern gerechnet: die Flaeche wird zur hellen Fassung der Gruppenfarbe, und
// Schrift und Symbol werden je nach Helligkeit automatisch dunkel oder weiss. Damit bleibt jede
// kuenftig eingestellte Farbe lesbar. Die AUSGEWAEHLTE Gruppe behaelt die kraeftige Farbe.
function farbeZuRgb(farbe){
  const wert=String(farbe||"").trim();
  const kurz=/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(wert);
  if(kurz)return [parseInt(kurz[1]+kurz[1],16),parseInt(kurz[2]+kurz[2],16),parseInt(kurz[3]+kurz[3],16)];
  const lang=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(wert);
  if(lang)return [parseInt(lang[1],16),parseInt(lang[2],16),parseInt(lang[3],16)];
  const rgb=/^rgba?\(([^)]+)\)$/i.exec(wert);
  if(rgb){const t=rgb[1].split(",").map(x=>parseInt(x,10));if(t.length>=3&&t.every(Number.isFinite))return t.slice(0,3)}
  return null;
}
// Wahrgenommene Helligkeit (0-255) nach der ueblichen Gewichtung: Gruen wirkt heller als Blau.
const farbHelligkeit=([r,g,b])=>0.299*r+0.587*g+0.114*b;
const mitWeiss=([r,g,b],anteil)=>[r,g,b].map(x=>Math.round(x+(255-x)*anteil));
const alsHex=([r,g,b])=>"#"+[r,g,b].map(x=>Math.max(0,Math.min(255,x)).toString(16).padStart(2,"0")).join("");
function gruppenFarben(farbe){
  const rgb=farbeZuRgb(farbe)||farbeZuRgb("#173765");
  // Dunkle Farben werden staerker aufgehellt als ohnehin helle - so wird keine Farbe blass.
  const hell=mitWeiss(rgb,farbHelligkeit(rgb)<110?.74:.62);
  const vorder=farbHelligkeit(hell)>150?alsHex(rgb.map(x=>Math.round(x*.45))):"#ffffff";
  return {kraeftig:alsHex(rgb),flaeche:alsHex(hell),vordergrund:vorder,
          aktivVorder:farbHelligkeit(rgb)>150?"#10233f":"#ffffff"};
}
// 30.09.2026: hideInOwnCategory = Kachel erscheint NUR unter displayCategories, nicht in der eigenen
// Warengruppe. Die Warengruppe selbst (Buchung, Abschluss, Rabattsperre) bleibt unveraendert.
function productInCategory(p,category){return (p?.category===category&&p?.hideInOwnCategory!==true)||(Array.isArray(p?.displayCategories)&&p.displayCategories.includes(category))}
function renderCategories(){
  ensureActiveCategory();
  el("categories").innerHTML=categories().map(c=>{
    const g=GROUPS.find(x=>x.name===c);
    const count=c==="Favoriten"?productsForSale().filter(p=>istFavorit(p)).length:
      c==="Angebote"?dynamicOfferProducts("offer").length:c==="Happy Hour"?dynamicOfferProducts("happyhour").length:productsForSale().filter(p=>productInCategory(p,c)).length;
    const f=gruppenFarben(g?.color||"#173765");
    return `<button class="${c===state.activeCategory?"active":""}" data-cat="${c}" title="${c}" style="--group-color:${f.kraeftig};--group-flaeche:${f.flaeche};--group-vorder:${f.vordergrund};--group-aktiv-vorder:${f.aktivVorder}"><span class="kategorie-symbol" aria-hidden="true">${kategorieSymbol(c)}</span><span class="kategorie-name">${escapeHtml(c)}</span><b class="category-count" aria-label="${count} Artikel">${count}</b></button>`;
  }).join("")+(window.KCArtikelSuche?.knopf()||"");el("categories").querySelectorAll("button[data-cat]").forEach(b=>b.onclick=()=>{state.activeCategory=b.dataset.cat;state.productPage=0;el("productSearchInput").value="";renderCategories();renderProducts();window.__kcRenderExpandedProducts?.()})}
function allProductsForCategory(){
  let list=state.activeCategory==="Favoriten"
    ? productsForSale().filter(p=>istFavorit(p))
    : state.activeCategory==="Angebote"?dynamicOfferProducts("offer")
    : state.activeCategory==="Happy Hour"?dynamicOfferProducts("happyhour")
    : productsForSale().filter(p=>productInCategory(p,state.activeCategory));
  // Feste Bedienreihenfolge: sortOrder bestimmt die Position, nicht die Kachelgroesse.
  list=list.map((p,i)=>({p,i})).sort((a,b)=>{const oa=a.p.sortOrder>0?a.p.sortOrder:1000+a.i,ob=b.p.sortOrder>0?b.p.sortOrder:1000+b.i;return oa-ob}).map(x=>x.p);
  const q=(el("productSearchInput")?.value||"").trim().toLowerCase();
  // KC-KASSE-ARTIKELSUCHE (r207): Name oder Nummer, über alle Warengruppen. Die Regeln stehen in kc-artikel-suche.js. Die Nummer gehört
  // dazu, weil sie vom Etikett abgelesen wird und ein Bluetooth-Scanner seinen Code ins Suchfeld tippt, wenn der Cursor dort steht.
  if(q&&window.KCArtikelSuche)list=window.KCArtikelSuche.finden(productsForSale(),q,autoFavoriteIds());
  return list;
}
function productsPerPage(){
  // 19.09.2026: Im neuen Layout bleiben alle Artikel der aktuellen Warengruppe sichtbar.
  // Die Kachelgroesse wird erst nach dem Rendern aus der Artikelzahl bestimmt. Damit kann
  // keine Live-Messung an einer Scrollbalken-Kippschwelle einzelne Artikel auf eine
  // unerwartete zweite Seite verschieben. Die Sortierung der Artikel bleibt unveraendert.
  if(document.body.classList.contains("kc-layout-neu")){
    return allProductsForCategory().length||1;
  }
  if(state.master.buttonSize==="compact")return 8;
  if(state.master.buttonSize==="large")return 4;
  return 6;
}
function productSet(){const all=allProductsForCategory(),per=productsPerPage(),max=Math.max(0,Math.ceil(all.length/per)-1);state.productPage=Math.max(0,Math.min(state.productPage,max));return all.slice(state.productPage*per,state.productPage*per+per)}
function setProductPage(page){
  const pages=Math.max(1,Math.ceil(allProductsForCategory().length/productsPerPage()));
  const target=Math.max(0,Math.min(Number(page)||0,pages-1));
  if(target===state.productPage)return false;
  state.productPage=target;
  renderProducts();
  setSystemHint(`Artikelseite ${target+1} von ${pages}`);
  return true;
}
function renderProductPager(){
  const all=allProductsForCategory();
  const per=productsPerPage();
  const pages=Math.max(1,Math.ceil(all.length/per));
  state.productPage=Math.max(0,Math.min(state.productPage,pages-1));
  el("productPagePrev").disabled=state.productPage<=0;
  el("productPageNext").disabled=state.productPage>=pages-1;
  el("productPageDots").innerHTML=
    `<span class="product-page-label">Seite ${state.productPage+1} / ${pages}</span>`+
    Array.from({length:pages},(_,i)=>`<button type="button" class="${i===state.productPage?"active":""}" data-page="${i}" aria-label="Artikelseite ${i+1}" aria-current="${i===state.productPage?"page":"false"}">${i+1}</button>`).join("");
  el("productPageDots").querySelectorAll("button").forEach(button=>button.onclick=()=>setProductPage(button.dataset.page));
  // Blaetterleiste nur zeigen, wenn es wirklich etwas zu blaettern gibt. Sie belegte sonst
  // dauerhaft 58px - Platz, der genau dann fehlt, wenn eine zweite Kachelreihe hineinpasste.
  // Dadurch wurden Artikel auf Seite 2 geschoben, obwohl darunter noch Flaeche frei war.
  // Nur im neuen Layout, damit sich am bisherigen nichts aendert.
  const leiste=document.querySelector(".pager");
  if(leiste&&document.body.classList.contains("kc-layout-neu")){
    const verstecken=pages<=1;
    if(leiste.hidden!==verstecken){
      leiste.hidden=verstecken;
      // Die Flaeche hat sich geaendert - also neu aufteilen. Der Schutz verhindert, dass sich
      // Ein- und Ausblenden gegenseitig immer wieder ausloesen.
      if(!renderProductPager._laeuft){renderProductPager._laeuft=true;setTimeout(()=>{renderProductPager._laeuft=false;renderProducts();},0);}
    }
  }else if(leiste){leiste.hidden=false;}
}
function hasInfo(p){return !!p; /* Jeder Artikel erhält eine transparente Produktinfo. Fehlende Angaben bleiben ausdrücklich „nicht geprüft“. */}
// 26.11.2026 (Betreiber: „besser die Kacheln inkl. Pfand anzeigen. Auf dem Bon sollte allerdings Pfand extra ausgewiesen werden“,
// KC-KASSE-KACHEL-INKL-PFAND): Die Kachel zeigt den Preis MIT Pfand (Glühwein 5,50), auch bei „Pfand automatisch“ – das ist, was
// der Gast zahlt. Warenkorb und Bon bleiben: Artikel netto, darunter kleiner das Pfand, Summe und Zahlbetrag gesamt.
// Nur bei „Pfand manuell“ steht der reine Artikelpreis (dann bucht das Team das Pfand selbst).
function pfandSumme(p){return Array.isArray(p?.depositComponents)?p.depositComponents.reduce((sum,item)=>sum+Number(item?.price||0),0):0}
function displayPrice(p){
  const base=Number(p?.price||0);
  if(state.master.depositRule==="manual")return base;
  return +(base+pfandSumme(p)).toFixed(2);
}
// KC-KASSE-SCROLL-STABIL (06.12.2026, Betreiber: „wenn ich weit nach unten scrolle und einen Artikel antippe, springt es
// wieder ganz nach oben – ich will unten noch was buchen“): #productGrid ist selbst die scrollbare Flaeche. Jeder Neuaufbau
// (innerHTML, Rasterneuvermessung) setzte dort die Scrollposition auf 0 – beim Artikel-Tipp, aber auch bei Ausverkauft,
// Happy Hour oder neuen Stammdaten im Hintergrund. Jetzt gilt: dieselbe Sicht (Warengruppe, Seite, Suchtext) behaelt
// ihre Scrollposition; erst ein Wechsel der Sicht beginnt bewusst wieder oben.
function artikelSichtSchluessel(){return [state.activeCategory,state.productPage,el("productSearchInput")?.value||""].join("|")}
function renderProducts(){
  window.KCImagesV3.apply(PRODUCTS);
  const grid=el("productGrid");
  const sichtVorher=grid.__kcArtikelSicht,scrollVorher=grid.scrollTop;
  grid.className=`product-grid size-${state.master.buttonSize}`;
  document.body.classList.toggle("hide-product-prices",!state.master.showPrice);
  grid.innerHTML=productSet().map(p=>{
    const imageV3=window.KCImagesV3.isV3(p)&&["image","mixed"].includes(state.master.buttonMode);
    const infoVisible=imageV3||(state.master.showProductInfo&&hasInfo(p));
    const mode=state.master.buttonMode;
    const autoFav=state.master.autoFavorites&&autoFavoriteIds().includes(p.id);
    return `<div class="product-tile-wrap ${imageV3?"image-v3":""} ${p.isPackage?"package-tile":""} ${p.isOffer?(p.isHappyHour?"happyhour-tile":"offer-tile"):""} ${infoVisible?"":"no-info"} ${state.lastSelectedProduct===p.id?"last-selected":""}">
      <button class="product-tile mode-${mode}" data-id="${escapeHtml(p.id)}" style="--tile-color:${escapeHtml(p.color||"#315d8d")};--gruppen-rand:${escapeHtml((GROUPS.find(x=>x.name===p.category)||{}).color||p.color||"#315d8d")}" aria-label="${escapeHtml(p.name)} direkt verkaufen">
        ${p.kombiBilder?`<span class="kombi-bild" role="img" aria-label="${escapeHtml(p.kombiBilder.obenName)} und ${escapeHtml(p.kombiBilder.untenName)}${p.kombiBilder.vorneName?` und ${escapeHtml(p.kombiBilder.vorneName)}`:""}">
          <img class="kombi-oben" src="${escapeHtml(p.kombiBilder.oben)}" alt="">
          <img class="kombi-unten" src="${escapeHtml(p.kombiBilder.unten)}" alt="">
          <svg class="kombi-linie" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="100" x2="100" y2="0" vector-effect="non-scaling-stroke"/></svg>${p.kombiBilder.vorne?`<span class="kombi-vorne"><img src="${escapeHtml(p.kombiBilder.vorne)}" alt=""></span>`:""}
        </span>`:`<img src="${escapeHtml(p.image)}" alt="">`}
        <span class="product-price-tag ${p.isOffer?"offer-price-line":""}">${p.isOffer?`<small class="offer-old-price">${money(state.master.depositRule==="manual"?p.originalPrice:+(Number(p.originalPrice||0)+pfandSumme(p)).toFixed(2))}</small>`:""}${p.isFreieZahlung?"frei":money(displayPrice(p)).replace(/\s?€/,"")}${(()=>{const al=kcAlterArtikel(p);return al?`<span class="kc-alter-ecke kc-alter-ecke-${al}" title="Abgabe ab ${al} Jahren" aria-label="ab ${al}">${al}</span>`:""})()}</span>
        <span class="product-label"><strong>${escapeHtml(p.name)}</strong>${p.isOffer?`<small class="offer-badge" title="${escapeHtml(p.offerName)}">${p.isHappyHour?"HH":"ANGEBOT"}</small>`:""}${p.isPackage?'<small class="package-tag">beides zusammen</small>':""}${p.optionGroup?'<small class="option-tag" title="Auf den Artikel tippen verkauft die Standardausführung. Das + daneben öffnet die Varianten.">+ = Varianten</small>':""}${pfandSumme(p)>0?`<small class="deposit-tag" title="${escapeHtml(depositHint(p))}">${depositKurz(p)}</small>`:""}</span>
      </button>
      ${p.optionGroup&&state.master.showVariantPlus!==false?`<button class="product-variant-button" data-variant-id="${escapeHtml(p.id)}" title="Varianten zu ${escapeHtml(p.name)}" aria-label="Varianten zu ${escapeHtml(p.name)} öffnen">+</button>`:""}
      ${infoVisible?`<button class="product-info-button" data-info-id="${escapeHtml(p.id)}" title="Artikelinformationen" aria-label="Informationen zu ${escapeHtml(p.name)}">i</button>`:""}
      ${autoFav?`<span class="auto-favorite-star" data-star-product-id="${escapeHtml(p.id)}" title="Automatischer Favorit - antippen für Verkaufszeiten" role="button" tabindex="0">★</span>`:""}
    </div>`;
  }).join("");
  grid.querySelectorAll(".product-tile").forEach(b=>b.onclick=()=>selectProduct(b.dataset.id));
  grid.querySelectorAll(".product-variant-button").forEach(b=>b.onclick=e=>{e.stopPropagation();openProductVariants(b.dataset.variantId)});
  grid.querySelectorAll(".product-info-button").forEach(b=>b.onclick=e=>{e.stopPropagation();openProductInfo(b.dataset.infoId)});
  grid.querySelectorAll("[data-star-product-id]").forEach(b=>{
    const oeffnen=e=>{e.stopPropagation();openSalesTimeBreakdown(b.dataset.starProductId)};
    b.onclick=oeffnen;
    b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();oeffnen(e)}};
  });
  renderProductPager();
  passeArtikelgroesseAn();
  syncImageV3RowSpans();
  // KC-KASSE-SCROLL-STABIL: erst NACH Seitenleiste und Rastervermessung zuruecksetzen – vorher stimmt die Hoehe noch nicht.
  // productSet() kann die Seite begrenzt haben, deshalb wird der Schluessel erst hier gebildet. Der Browser begrenzt
  // scrollTop selbst auf das untere Ende, falls die Liste kuerzer geworden ist.
  const sichtJetzt=artikelSichtSchluessel();
  grid.scrollTop=sichtJetzt===sichtVorher?scrollVorher:0;
  grid.__kcArtikelSicht=sichtJetzt;
}
// Verkaufszeiten eines Artikels heute, stundenweise - antippen des Favoritensterns oeffnet
// das. Stornos/Reklamationen desselben Artikels (negative Menge) ziehen von der jeweiligen
// Stunde wieder ab, damit die Anzeige den tatsaechlichen Nettoabsatz zeigt, nicht nur Verkaeufe.
function produktVerkaufszeiten(productId,datumIso=localBusinessDate()){
  const stunden=new Map();
  readTransactions().forEach(t=>{
    if(t.training)return;
    if(kcLokalerTag(t.time||t.endTime)!==datumIso)return;   // KC-KASSE-TAGESGRENZE (r137): deutscher Tag, nicht UTC
    const stunde=new Date(t.time||t.endTime).getHours();
    (t.items||[]).forEach(item=>{
      if(item.id!==productId)return;
      stunden.set(stunde,(stunden.get(stunde)||0)+Number(item.qty||0));
    });
  });
  return [...stunden.entries()].filter(([,menge])=>menge!==0).sort((a,b)=>a[0]-b[0])
    .map(([stunde,menge])=>({label:`${String(stunde).padStart(2,"0")}:00–${String((stunde+1)%24).padStart(2,"0")}:00`,menge}));
}
function openSalesTimeBreakdown(productId){
  // 24.09.2026: Kurve mit Nachfrage-Pfeil und Tagesanteil (kc-verkaufskurve.js); die Textliste unten bleibt als Rueckfall
  if(window.KCVerkaufskurve?.oeffnen?.(productId))return;
  const p=PRODUCTS.find(x=>x.id===productId);
  const zeilen=produktVerkaufszeiten(productId);
  el("salesTimeTitle").textContent=p?p.name:"Artikel";
  const gesamt=zeilen.reduce((sum,z)=>sum+z.menge,0);
  el("salesTimeSubtitle").textContent=zeilen.length?`Heute insgesamt ${gesamt}× verkauft`:"Heute noch keine Verkäufe";
  el("salesTimeDialog").classList.remove("kc-kurve-modus");el("salesTimeList").className="sales-time-list";
  el("salesTimeList").innerHTML=zeilen.length
    ? zeilen.map(z=>`<div class="sales-time-row"><span>${z.label}</span><b>${z.menge}×</b></div>`).join("")
    : `<p class="sales-time-empty">Für ${escapeHtml(p?.name||"diesen Artikel")} liegen heute noch keine Verkäufe vor.</p>`;
  el("salesTimeDialog").showModal();
}
// image-v3-Kacheln sind quadratisch (Spaltenbreite hoch) und passen dadurch so gut wie nie exakt
// in ein Vielfaches der grob eingestellten Zeilenhoehe (96-160px je Ansicht/Aufloesung). Ganze
// Zeilen zusaetzlich reservieren liess eine Luecke darunter frei (die Kachel blieb kleiner als
// der reservierte Platz); die Kachel auf den reservierten Platz strecken schloss die Luecke,
// machte sie dabei aber sichtbar groesser als noetig (Betreiber: "etwas zu gross, nicht so
// gross dass man viel scrollen muss"). Der eigentliche Fehler steckt im groben Zeilenraster
// selbst - darin passt fast keine Hoehe exakt. Deshalb baut diese Funktion das Raster bei jedem
// Render kurz auf ein sehr feines Mass (2px) um und gibt JEDER Kachel - nicht nur image-v3 -
// genau so viele Feinzeilen, wie sie fuer ihre eigene, unveraenderte Hoehe plus den ueblichen
// Reihenabstand braucht. Normale Kacheln behalten dadurch pixelgenau ihre bisherige Groesse,
// image-v3-Kacheln bleiben bei ihrer natuerlichen (quadratischen) Groesse statt gestreckt zu
// werden, und beide Faelle enden mit demselben kleinen, echten Abstand statt einer Luecke.
function syncImageV3RowSpans(){
  const grid=el("productGrid");
  if(!grid)return;
  const wraps=[...grid.querySelectorAll(".product-tile-wrap")];
  if(!wraps.length)return;
  // Alles zuruecksetzen, BEVOR gemessen wird - sonst wuerde ab dem zweiten Durchlauf unter dem
  // bereits feinen Raster von vorher gemessen, und jede Kachel ohne eigenen Zeilenumfang wuerde
  // auf eine einzelne 2px-Zeile zusammenfallen.
  grid.style.removeProperty("grid-auto-rows");
  grid.style.removeProperty("row-gap");
  wraps.forEach(w=>{w.style.removeProperty("grid-row");w.style.removeProperty("height")});
  // 28.09.2026: im neuen Kassenlayout bestimmt das feste Raster (--kc-spalten/--kc-zeilen) die
  // Kachelgroesse, damit ALLE Artikel der Gruppe sichtbar sind. Die Feinzeilen von hier haben dort
  // die quadratischen Bildkacheln ueber das Raster hinaus verlaengert: die zweite Reihe lag
  // unsichtbar unter der Flaeche, obwohl "Seite 1/1" angezeigt wurde.
  if(document.body.classList.contains("kc-layout-neu")&&!document.body.classList.contains("kc-aufbau"))return;
  const gap=parseFloat(getComputedStyle(grid).rowGap)||6;
  const heights=wraps.map(w=>w.getBoundingClientRect().height);
  const FEINEINHEIT=2;
  grid.style.setProperty("grid-auto-rows",`${FEINEINHEIT}px`,"important");
  grid.style.setProperty("row-gap","0px","important");
  wraps.forEach((w,i)=>{
    const spanne=Math.max(1,Math.round((heights[i]+gap)/FEINEINHEIT));
    w.style.setProperty("grid-row",`span ${spanne}`,"important");
  });
}
window.addEventListener("adaptive-layout-change",()=>requestAnimationFrame(syncImageV3RowSpans));
/* Auf der Kachel ist nur wenig Platz. "zzgl. Pfand automatisch" passte nicht hinein und
   wurde mitten im Wort abgeschnitten ("zzgl. Pfand automatis"). Die Kachel zeigt deshalb
   die kurze Form, der vollstaendige Text steht als Tooltip daran. */
function passeArtikelgroesseAn(){
  const grid=el("productGrid");
  if(!grid)return;
  const n=productSet().length;
  if(!n){grid.style.removeProperty("--kc-spalten");grid.style.removeProperty("--kc-zeilen");return}
  const neuesLayout=document.body.classList.contains("kc-layout-neu");
  const maxSpalten=neuesLayout?6:{compact:6,standard:5,large:4}[state.master.buttonSize]||5;
  const maxZeilen=3;
  const zeilen=Math.max(1,Math.min(maxZeilen,Math.ceil(n/maxSpalten)));
  const spalten=Math.max(1,Math.min(maxSpalten,Math.ceil(n/zeilen)));
  grid.style.setProperty("--kc-spalten",spalten);
  grid.style.setProperty("--kc-zeilen",zeilen);
}
function depositKurz(p){if(state.master.depositRule==="automatic")return "inkl. Pfand";/* KC-KASSE-KACHEL-INKL-PFAND */if(state.master.depositRule==="included")return "inkl. Pfand";return "Pfand manuell"}
function depositHint(p){if(state.master.depositRule==="automatic")return `Preis inkl. ${money(pfandSumme(p))} Pfand – im Bon steht das Pfand extra`;if(state.master.depositRule==="included")return "inkl. Pfand";return "Pfand manuell"}

const ALLERGEN_LABELS={gluten:'Glutenhaltiges Getreide',crustaceans:'Krebstiere',eggs:'Eier',fish:'Fisch',peanuts:'Erdnüsse',soy:'Soja',milk:'Milch',nuts:'Schalenfrüchte',celery:'Sellerie',mustard:'Senf',sesame:'Sesam',sulphites:'Schwefeldioxid / Sulfite',lupin:'Lupinen',molluscs:'Weichtiere'};
const ALLERGEN_STATUS={contained:'Enthalten',traces:'Spuren möglich','not-contained':'Nicht enthalten','not-checked':'Nicht geprüft'};
function productInfoRecord(p){
  const raw=p.info||{};
  if(typeof raw.allergens==='string')return {status:'incomplete',shortDescription:raw.notes||'',ingredients:raw.ingredients||'',additives:raw.contents||'',important:raw.important||'',legacyAllergens:raw.allergens,allergens:{},nutrition:{},source:'',approvedAt:''};
  const base={productId:p.id,version:raw.version||'1.0.0',status:raw.status||'incomplete',shortDescription:raw.shortDescription||raw.notes||'',ingredients:raw.ingredients||'',additives:raw.additives||raw.contents||'',important:raw.important||'',allergens:raw.allergens||{},nutrition:raw.nutrition||{},manufacturer:raw.manufacturer||'',supplier:raw.supplier||'',source:raw.source||'',validAt:raw.validAt||'',approvedBy:raw.approvedBy||'',approvedAt:raw.approvedAt||''};
  return window.ProductInfoCore?ProductInfoCore.normalize(base):base;
}
async function openProductInfo(id){
  await _txHydrated;
  const p=PRODUCTS.find(x=>x.id===id)||activePackageProducts().find(x=>x.id===id);if(!p)return;currentInfoProduct=p;
  const r=productInfoRecord(p);el('productInfoTitle').textContent=p.name;el('productInfoImage').src=p.image;
  const head=el('productInfoTitle').closest('.info-dialog-head');if(head&&!head.contains(el('productInfoImage')))head.insertBefore(el('productInfoImage'),head.querySelector('.icon-close'));
  const allergenSummary=r.legacyAllergens||Object.entries(r.allergens||{}).filter(([,v])=>v==='contained'||v==='traces').map(([k,v])=>`${ALLERGEN_LABELS[k]||k}: ${ALLERGEN_STATUS[v]}`).join(' · ');
  const sections=[];if(r.shortDescription)sections.push(infoSection('Kurzinformation',r.shortDescription,''));if(allergenSummary)sections.push(infoSection('Allergene',allergenSummary,state.master.highlightAllergens?'allergen':''));if(r.important)sections.push(infoSection('Wichtiger Hinweis',r.important,'important'));
  if(r.status!=='approved')sections.push(infoSection('Datenstatus','Produktinformation nicht vollständig geprüft – bitte Marktleitung fragen.','important'));
  el('productInfoContent').innerHTML=(window.KCVerkaufskurve?.infoHtml?.(p.id)||'')+sections.join('')||'<p class="info-empty">Keine freigegebenen Schnellinformationen hinterlegt.</p>';
  el('productInfoDetailsBtn').hidden=false;el('productInfoDialog').showModal();notify('info',`${p.name}: Information geöffnet`,'product-info');
  // 25.09.2026 (Betreiber: "Jeder Artikel Button hat einen Info Button. Einige haben
  // Favoriten Sterne, der eine Verkaufsauswertung oeffnet. Baue ueberall im Info-Bereich einen
  // Knopf ein, der dieselbe Info aufruft wie der Stern"): ruft dieselbe Funktion auf wie der
  // Favoriten-Stern (openSalesTimeBreakdown) - jetzt bei JEDEM Artikel erreichbar, nicht nur
  // bei den automatisch erkannten Renner-Artikeln mit Stern.
  el('productInfoSalesBtn').onclick=()=>{el('productInfoDialog').close();openSalesTimeBreakdown(p.id);};
}
function infoSection(title,text,cls){return `<section class="info-section ${cls}"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></section>`}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
// KC-KASSE-STAMMDATEN-MASKIEREN (r141, Paket F5): Farbe aus den Stammdaten nur als echter Farbwert in ein style-Attribut
// (#rgb/#rrggbb/#rrggbbaa, rgb()/rgba()/hsl()/hsla() mit Zahlen oder ein Farbname). Alles andere wird nicht eingesetzt.
function kcFarbeSicher(value){const v=String(value??'').trim();return /^#[0-9a-f]{3,8}$/i.test(v)||/^(rgb|hsl)a?\(\s*[\d.%]+(\s*,\s*[\d.%]+){2,3}\s*\)$/i.test(v)||/^[a-z]{3,20}$/i.test(v)?v:''}
function openFullProductInfo(){const p=currentInfoProduct;if(!p)return;const r=productInfoRecord(p);el('productInfoTitle')?.closest('dialog')?.close();el('productDetailsTitle').textContent=p.name;const approved=r.status==='approved';el('productDetailsStatus').className=`product-data-status ${approved?'approved':'incomplete'}`;el('productDetailsStatus').textContent=approved?`✓ Freigegebene Produktinformation · Stand ${r.approvedAt||'unbekannt'}`:'⚠ Nicht vollständig geprüft – bitte Marktleitung fragen';
  const allergenRows=Object.keys(ALLERGEN_LABELS).map(id=>{const status=r.allergens?.[id]||'not-checked';return `<tr><td>${ALLERGEN_LABELS[id]}</td><td class="allergen-status ${status}">${ALLERGEN_STATUS[status]}</td></tr>`}).join('');
  const n=r.nutrition||{},num=(v,unit)=>Number.isFinite(Number(v))?`${Number(v).toLocaleString('de-DE',{maximumFractionDigits:2})} ${unit}`:'–';
  const nutritionRows=[['Energie',`${num(n.energyKj,'kJ')} / ${num(n.energyKcal,'kcal')}`],['Fett',num(n.fat,'g')],['davon gesättigte Fettsäuren',num(n.saturates,'g')],['Kohlenhydrate',num(n.carbohydrate,'g')],['davon Zucker',num(n.sugars,'g')],['Eiweiß',num(n.protein,'g')],['Salz',num(n.salt,'g')]].map(x=>`<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('');
  el('productDetailsContent').innerHTML=`<section class="info-section"><h3>Übersicht</h3><p>${escapeHtml(r.shortDescription||'Keine Kurzbeschreibung hinterlegt.')}</p></section><section class="info-section"><h3>Zutaten</h3><p>${escapeHtml(r.ingredients||'Nicht hinterlegt')}</p></section><section class="info-section"><h3>Zusatzstoffe</h3><p>${escapeHtml(r.additives||'Nicht hinterlegt')}</p></section><section class="info-section"><h3>Big 14 – Allergene</h3><table class="allergen-table"><thead><tr><th>Allergen</th><th>Status</th></tr></thead><tbody>${allergenRows}</tbody></table></section><section class="info-section"><h3>Nährwerte je 100 g / 100 ml</h3>${['energyKj','energyKcal','fat','saturates','carbohydrate','sugars','protein','salt'].some(k=>Number.isFinite(Number(n[k]))&&n[k]!==null&&n[k]!=='')?`<table class="nutrition-table"><tbody>${nutritionRows}</tbody></table>`:'<p>Für dieses Gericht liegen keine Nährwerte vor: hausgemacht und lose abgegeben (keine Nährwert-Kennzeichnungspflicht). Allergene und Zusatzstoffe stehen oben vollständig.</p>'}</section><section class="info-section"><h3>Verantwortung, Quelle und Freigabe</h3><p>Hersteller: ${escapeHtml(r.manufacturer||'Nicht hinterlegt')}<br>Lieferant: ${escapeHtml(r.supplier||'Nicht hinterlegt')}<br>Quelle: ${escapeHtml(r.source||'Nicht hinterlegt')}<br>Gültig ab: ${escapeHtml(r.validAt||'Nicht hinterlegt')}<br>Freigegeben von: ${escapeHtml(r.approvedBy||'Nicht hinterlegt')}<br>Freigabe: ${escapeHtml(r.approvedAt||'Nicht hinterlegt')}<br>Datensatz-Version: ${escapeHtml(r.version||'1.0.0')}</p></section>`;el('productDetailsDialog').showModal();}
function notify(type,message,key='',duration){setSystemHint(message,type==='error'?'error':type==='warning'?'warn':type==='info'?'info':'ok');return true;}
function operatorReadyForArticle(){if(state.master.requireOperatorConfirmation!==true||state.operatorConfirmedForSale)return true;showMessage("Bediener bestätigen","👤","Bitte vor dem ersten Artikel den Bediener-QR scannen oder oben die Bedienertaste verwenden.");el("operatorBtn").classList.add("needs-confirmation");return false}
function selectProduct(id){if(state.saleInProgress)return;if(!operatorReadyForArticle())return;const p=productsForSale().find(x=>x.id===id);if(!p)return;if(p.isFreieZahlung)return openFreieZahlung();state.lastSelectedProduct=id;addConfiguredProduct(p,null)}
// Freie Zahlung: kein fester Preis wie bei einem normalen Artikel, deshalb kein
// addConfiguredProduct - stattdessen wird derselbe Zahlenblock unten (Cent-Eingabe) auf die
// Erfassung eines Divers-Postens umgeschaltet.
// Betreiber (22.09.2026): "Freie Zahlung hat noch keine Verdrahtung zum Ziffernblock" - der
// Modus wurde zwar gesetzt, aber die eigentliche Zahlen-Seite (Baukasten-Layout, siehe
// kc-oberflaechen-anwenden.js: zahlenSeite) wurde nie geoeffnet, wenn "Freie Zahlung" als
// normale Artikelkachel angetippt wurde - anders als der RÜCKGELD-Knopf, der das selbst macht.
// Ohne das oeffnete sich rein gar nichts sichtbares.
function openFreieZahlung(){if(!operatorReadyForArticle())return;setKeypadMode("freibetrag");window.KCAufbau?.zahlenSeite?.(true)}
// 23.09.2026 (Betreiber: "nur wenn der Ziffernblock ueber den Artikel Sonderverkauf gestartet
// wurde, ist es ein Sonderverkauf mit frei definiertem Betrag"): echter Fund - wer die Freie
// Zahlung startete und ohne OK zurueckging, liess den Zahlenblock im Modus "freibetrag" stehen.
// Beim naechsten RUECKGELD landete der getippte Betrag dann als "Divers" im Bon statt als
// "Gegeben". Jeder andere Weg auf die Zahlen-Seite setzt jetzt ausdruecklich auf Bargeld zurueck.
function keypadAufBargeld(){if(state.keypadMode!=="cash")setKeypadMode("cash")}
window.KCKeypadAufBargeld=keypadAufBargeld;
// KC-KASSE-MENGE-LUECKEN (r182, zwölfte Prüfung): Die Rückfrage ab 100 und die Grenze 999 galten nur bei "Andere Menge" und am
// Zahlenblock. "+" in der Zeile, Tippen auf die Kachel und die Mengenreihe kamen ohne Rückfrage über 100 und über 999 hinaus.
// Eine Stelle für alle: über 999 geht nichts; beim Überschreiten von 99 fragt die Kasse einmal nach.
// Rückgabe true = Menge wurde sofort gesetzt; false = abgelehnt oder Rückfrage offen (setzt nach "Ja" selbst und ruft danach()).
function kcMengeSetzenGeprueft(zeile,neu,vorher,danach){
  if(!zeile)return false;
  if(!Number.isInteger(neu)||neu>999){setSystemHint("Menge höchstens 999","warn");return false}
  const setzen=()=>{if(vorher)vorher();zeile.qty=neu};
  if(Number(zeile.qty)<100&&neu>=100){const k=zeile.key;askConfirm("Große Menge",`${zeile.name}: Menge ${neu} – das sind ${money(fromCents(toCents(lineUnit(zeile)*neu)))}. Stimmt das?`,()=>{const z=state.cart.find(x=>x.key===k);if(!z)return;setzen();state.selectedCartKey=k;if(danach)danach();else{renderProducts();renderCart()}});return false}
  setzen();return true;
}
function kcMengePlus(zeile){return kcMengeSetzenGeprueft(zeile,Number(zeile.qty||0)+1,null,null)}
function addDiversItem(betrag){
  const cents=toCents(betrag),key=`divers:${cents}`,found=state.cart.find(x=>x.key===key);
  const item={key,id:"divers",name:"Divers",price:fromCents(cents),normalPrice:fromCents(cents),halfAllowed:false,halfPrice:0,portionFactor:1,originalPrice:fromCents(cents),offerId:null,offerName:"",offerType:"",category:"Sonstiges",image:"assets/divers.svg",manualDeposit:false,qty:1,option:null,deposits:[]};
  if(!state.cart.length)state.cartStartedAt=new Date().toISOString();
  if(found){if(!kcMengePlus(found))return}else state.cart.push(item);
  state.lastAdded=key;state.selectedCartKey=key;renderProducts();renderCart();
  notify("success",found?`Divers ${money(fromCents(cents))} – Menge jetzt ${found.qty}`:`Divers ${money(fromCents(cents))} wurde dem Einkaufswagen hinzugefügt`,`add:${key}`);
}
// 08.10.2026 Gutschein-Teilzahlung (Betreiber: "Teilzahlung mit einbauen"): deckt das
// Guthaben den Bon nicht, wird es als feste Minus-Zeile "Gutschein GS-..." in den Warenkorb
// gelegt (gleiches Muster wie die Reklamationszeilen). Der Rest wird ganz normal bar, per Konto
// usw. abgerechnet. Abgezogen wird das Guthaben ERST beim Abschluss des Bons (completeSale) -
// wird die Zeile geloescht oder der Bon verworfen, bleibt der Gutschein unberuehrt.
function gutscheinZeile(x){return !!x?.voucherCredit}
function kcGutscheinImBon(code){const c=String(code||"").toUpperCase();return fromCents(state.cart.filter(x=>gutscheinZeile(x)&&String(x.voucherCredit.code).toUpperCase()===c).reduce((s,x)=>s+toCents(-lineUnit(x)*x.qty),0))}
function kcGutscheinAnrechnen(code,betrag){
  if(!state.cart.length)return {ok:false,grund:"Zurzeit liegt kein Bon an. Bitte zuerst die Artikel erfassen."};
  if(kcGutscheinImBon(code)>0)return {ok:false,grund:"Dieser Gutschein ist auf dem Bon schon angerechnet."};
  const offen=total(),cents=Math.min(toCents(betrag),toCents(offen));
  if(cents<=0)return {ok:false,grund:"Auf dem Bon ist nichts mehr offen."};
  const wert=fromCents(cents),key=`gutschein:${String(code).toUpperCase()}`;
  state.cart.push({key,id:`VOUCHER-${code}`,name:`Gutschein ${code}`,price:-wert,normalPrice:-wert,halfAllowed:false,halfPrice:0,portionFactor:1,originalPrice:-wert,offerId:null,offerName:"",offerType:"",category:"Gutschein",image:"assets/divers.svg",manualDeposit:false,qty:1,option:null,deposits:[],lockedQuantity:true,voucherCredit:{code:String(code)}});
  state.lastAdded=key;state.selectedCartKey=key;renderCart();
  notify("success",`Gutschein ${code}: ${money(wert)} angerechnet – Rest ${money(total())}`,`gutschein:${key}`);
  return {ok:true,angerechnet:wert,rest:total()};
}
// Vor dem Abschluss: reicht das Guthaben (noch) fuer alle Gutscheinzeilen? Sonst kein Abschluss.
function kcGutscheinZeilenPruefen(type){
  const zeilen=state.cart.filter(gutscheinZeile);if(!zeilen.length)return "";
  if(type==="personal"||type==="helfer")return "Ein Bon mit Gutschein kann nicht als Personal oder Helfer gebucht werden. Bitte die Gutschein-Zeile löschen.";
  if(toCents(total())<0)return "Der Gutschein ist höher als der Bon. Bitte die Gutschein-Zeile löschen und den Gutschein neu einlösen.";
  const K=window.KCGutschein;if(!K)return "Gutscheine sind an dieser Kasse nicht verfügbar.";
  for(const code of [...new Set(zeilen.map(x=>String(x.voucherCredit.code).toUpperCase()))]){
    const g=K.finde(code);if(!g)return `Gutschein ${code} wurde nicht gefunden.`;
    if(K.abgelaufen(g))return `Gutschein ${code} ist abgelaufen.`;
    const uebung=K.uebungsSperre?.(g);if(uebung)return uebung;
    if(kcGutscheinImBon(code)>Number(g.balance)+0.004)return `Auf Gutschein ${code} sind nur noch ${money(g.balance)}. Bitte die Gutschein-Zeile löschen und neu einlösen.`;
  }
  return "";
}
function openProductVariants(id){if(!operatorReadyForArticle())return;const p=PRODUCTS.find(x=>x.id===id);if(!p?.optionGroup)return;state.lastSelectedProduct=id;renderProducts();openOptions(p)}
function openOptions(p){state.pendingProduct=p;const group=OPTIONS[p.optionGroup];el("optionTitle").textContent=group.title;el("optionSubtitle").textContent=p.name;el("optionButtons").innerHTML=group.choices.map(o=>`<button type="button" class="option-choice" data-option="${escapeHtml(o.id)}"><span class="option-icon">${escapeHtml(o.icon)}</span><span><strong>${escapeHtml(o.name)}</strong><small>${o.price?`Aufpreis ${money(o.price)}`:"ohne Aufpreis"}</small></span><b>${o.price?`+ ${money(o.price)}`:""}</b></button>`).join("");el("optionButtons").querySelectorAll("button").forEach(b=>b.onclick=()=>{const o=group.choices.find(x=>x.id===b.dataset.option);el("optionDialog").close();addConfiguredProduct(p,o)});el("optionDialog").showModal()}
function addConfiguredProduct(p,option){
  if(p?.isPackage){
    const key=`package:${p.id}`;
    const found=state.cart.find(x=>x.key===key);
    const components=(p.componentIds||[]).map(id=>PRODUCTS.find(product=>product.id===id)).filter(Boolean);
    const deposits=[];
    if(state.master.depositRule!=="manual")components.forEach(component=>(component.depositComponents||[]).forEach(dep=>deposits.push({...dep,componentId:component.id})));
    const item={key,id:p.id,packageId:p.id,isPackage:true,name:p.name,price:Number(p.price||0),category:KOMBI_GRUPPE,image:p.image,qty:1,
      // KC-KOMBI-STEUERSATZ-BEIM-ERFASSEN (r182, zwölfte Prüfung): jeder Bestandteil merkt sich seinen Satz vom Erfassen (wie die Einzelzeile seit r180)
      components:components.map(component=>{const c={id:component.id,name:component.name,price:component.price},s=kcSteuersatz(component.id);if(s!==null)c.satzBeimErfassen=s;return c}),deposits};
    if(!state.cart.length)state.cartStartedAt=new Date().toISOString();
    if(found){if(!kcMengePlus(found))return}else state.cart.push(item);
    state.lastAdded=key;state.selectedCartKey=key;state.lastSelectedProduct=p.id;
    renderProducts();renderCart();notify("success",found?`${p.name} – Package-Menge jetzt ${found.qty}`:`Package ${p.name} vollständig hinzugefügt`,`package:${key}`);
    return;
  }
  const key=`${p.id}:${option?.id||"base"}:${p.offerId||"normal"}`;const found=state.cart.find(x=>x.key===key);const item={key,id:p.id,name:p.name,price:p.price,normalPrice:p.price,halfAllowed:p.halfAllowed===true,halfPrice:Number(p.halfPrice||0),portionFactor:1,originalPrice:p.originalPrice||p.price,offerId:p.offerId||null,offerName:p.offerName||"",offerType:p.offerType||"",category:p.category,image:p.image,manualDeposit:!!p.manualDeposit,qty:1,option:option?{...option}:null,deposits:[]};{const kcSatz=kcSteuersatz(p.id);if(kcSatz!==null)item.satzBeimErfassen=kcSatz}/* KC-STEUERSATZ-BEIM-ERFASSEN (r180) */if(p.depositComponents&&state.master.depositRule!=="manual")item.deposits=p.depositComponents.map(d=>({...d}));if(!state.cart.length)state.cartStartedAt=new Date().toISOString();if(found){if(!kcMengePlus(found))return}else state.cart.push(item);state.lastAdded=key;state.selectedCartKey=key;state.lastSelectedProduct=p.id;renderProducts();renderCart();notify("success",found?`${p.name} – Menge jetzt ${found.qty}`:`${p.name} wurde dem Einkaufswagen hinzugefügt`,`add:${key}`)}
function signedMoney(value){const amount=Number(value||0);return amount<0?`− ${money(Math.abs(amount))}`:money(amount)}
function lineUnit(x){return x.price+(x.option?.price||0)+(state.master.depositRule==="included"?x.deposits.reduce((s,d)=>s+d.price,0):0)}
function grossTotal(){return fromCents(state.cart.reduce((sum,item)=>sum+toCents(lineUnit(item)*item.qty)+(state.master.depositRule==="automatic"?toCents(item.deposits.reduce((value,deposit)=>value+Number(deposit.price||0),0)*item.qty):0),0))}
// 26.09.2026 (Betreiber: "der Endpreis soll immer auf 20 Cent aufgerundet werden, zugunsten
// der Kasse, egal wie der Prozentsatz zustande kam"): siehe rabattBetragGerundet (weiter
// unten definiert, wird hier bereits verwendet, da Funktionsdeklarationen gehoisted werden).
function positionDiscountAmount(item){const percent=Math.max(0,Math.min(100,Number(item?.positionDiscount?.percent||0))),unit=Number(item?.price||0)+Number(item?.option?.price||0);if(!item||item.category==="Pfand"||item.refund||item.manualDeposit||unit<=0||percent<=0)return 0;const basis=fromCents(toCents(unit*Number(item.qty||0)));return rabattBetragGerundet(basis,percent)}
function totalPositionDiscountAmount(){return fromCents(state.cart.reduce((sum,item)=>sum+toCents(positionDiscountAmount(item)),0))}
function discountBase(keysOverride=null){const selected=Array.isArray(keysOverride)?keysOverride:(Array.isArray(state.discount?.keys)?state.discount.keys:[]),restrict=selected.length>0;return fromCents(state.cart.reduce((sum,item)=>{const unit=Number(item.price||0)+Number(item.option?.price||0),eligible=item.category!=="Pfand"&&!item.refund&&!item.manualDeposit&&unit>0&&!Number(item.positionDiscount?.percent||0)&&(!state.discount.haendlerausweis||haendlerArtikel(item));if(!eligible)return sum;if(restrict&&!selected.includes(item.key))return sum;return sum+toCents(unit*Number(item.qty||0))},0))}
/* KC-RABATT-STEUERBEZUG (r173): die Zeilen, aus denen discountBase() die Rabattbasis bildet – dieselben Bedingungen. */
function discountBaseKeys(){const selected=Array.isArray(state.discount?.keys)?state.discount.keys:[],restrict=selected.length>0;return state.cart.filter(item=>{const unit=Number(item.price||0)+Number(item.option?.price||0);return item.category!=="Pfand"&&!item.refund&&!item.manualDeposit&&unit>0&&!Number(item.positionDiscount?.percent||0)&&(!state.discount.haendlerausweis||haendlerArtikel(item))&&(!restrict||selected.includes(item.key))}).map(item=>String(item.key))}
function globalDiscountAmount(){const percent=Math.max(0,Math.min(100,Number(state.discount?.percent||0)));if(percent<=0)return 0;return rabattBetragGerundet(discountBase(),percent)}
function discountAmount(){return fromCents(toCents(globalDiscountAmount())+toCents(totalPositionDiscountAmount()))}
function total(){return fromCents(toCents(grossTotal())-toCents(discountAmount()))}
function resetDiscount(){state.discount={percent:0,reason:"",note:"",keys:[]}}
/* KC-KASSE-EINE-RABATTART (r206, Betreiber 31.12.2026: "keine doppelte Rabattierung"): Ein Bon hat entweder Positionsrabatt oder
   Gesamtrabatt (dazu zählt der Händler-Ausweis). Die andere Art ist grau; ein Tipp darauf fragt nach und wechselt auf Wunsch. Alle Wege
   (Zeile, RABATT, SONDER, Zahlenblock, Ausweis, geparkte Bons) prüfen hier. */
function positionsrabattZeilen(){return state.cart.filter(item=>Number(item.positionDiscount?.percent||0)>0)}
function rabattArt(){return positionsrabattZeilen().length?"position":Number(state.discount?.percent||0)>0?"gesamt":null}
function rabattArtGrund(){
  const prozent=n=>`${Number(n).toLocaleString("de-DE")} %`,zeilen=positionsrabattZeilen();
  if(zeilen.length)return `Dieser Bon hat schon Positionsrabatt (${zeilen[0].name} ${prozent(zeilen[0].positionDiscount.percent)}${zeilen.length>1?` und ${zeilen.length-1} weitere`:""}). Es geht nur eine Rabattart.`;
  const ausweis=state.discount?.haendlerausweis;
  return `Dieser Bon hat schon Gesamtrabatt (${ausweis?`Händler-Ausweis Nr. ${ausweis.nr}, `:""}${prozent(state.discount?.percent||0)}). Es geht nur eine Rabattart.`;
}
function gesamtrabattEntfernen(){if(globalDiscountAmount()>0||state.discount?.haendlerausweis)recordDiscountAudit("remove");resetDiscount()}
// true = Weg frei. Sonst Rückfrage; "Wechseln" entfernt den alten Rabatt und führt weiter() aus.
function rabattArtFrei(ziel,weiter,name=ziel==="position"?"Positionsrabatt":"Gesamtrabatt"){
  const art=rabattArt();if(!art||art===ziel)return true;
  const alt=art==="position"?"der Positionsrabatt":state.discount.haendlerausweis?"der Händler-Ausweis mit seinem Rabatt":"der Gesamtrabatt";
  askConfirm("Nur eine Rabattart",`${rabattArtGrund()} Beim Wechseln wird entfernt: ${alt}.`,()=>{
    if(art==="position")positionsrabattZeilen().forEach(item=>{delete item.positionDiscount});else gesamtrabattEntfernen();
    renderCart();weiter();
  },{nein:"Behalten",ja:`Zum ${name} wechseln`});
  return false;
}
// Beim Anhängen geparkter Bons können beide Arten zusammenkommen: Der Positionsrabatt bleibt, der Gesamtrabatt geht (true = entfernt).
function rabattArtBereinigen(){if(!positionsrabattZeilen().length||!(Number(state.discount?.percent||0)>0))return false;gesamtrabattEntfernen();return true}
function rabattOhneWirkung(percent){showMessage("Kein Rabatt gesetzt","!",`${Number(percent).toLocaleString("de-DE")} % ergibt hier keinen Nachlass, weil der Preis auf volle 20 Cent aufgerundet wird. Bitte einen höheren Prozentsatz wählen.`)}
function positionsrabattSetzen(item,percent,reason,note){
  item.positionDiscount={percent,reason,note};const value=positionDiscountAmount(item);
  if(!(value>0))delete item.positionDiscount;
  renderCart();
  if(value>0)setSystemHint(`${percent.toLocaleString("de-DE")} % Positionsrabatt für ${item.name} · − ${money(value)}`,"ok");else rabattOhneWirkung(percent);
}
function renderDiscountSummary(){
  haendlerHinweis();
  const amount=discountAmount(),button=el("discountBtn"),banner=el("discountBannerText"),display=el("discountDisplay");
  const anteil=positionsrabattZeilen().length?"":Number(state.discount.percent).toLocaleString("de-DE");   // KC-KASSE-EINE-RABATTART: bei Positionsrabatt stand hier "0 %"
  if(banner)banner.textContent=amount>0?`${anteil?`${anteil} % Rabatt`:"Positionsrabatt"} · − ${money(amount)}`:"Rabatt aktiv";
  if(display)display.textContent=amount?`− ${money(amount)}${anteil?` (${anteil} %)`:""}`:"0,00 € Rabatt";
  if(button){button.disabled=(!state.cart.length||(discountBase()<=0&&rabattArt()!=="position"))&&!state.discount.haendlerausweis;button.classList.toggle("active",amount>0);button.title=amount&&!anteil?"Positionsrabatt im Bon – antippen, um zum Gesamtrabatt zu wechseln":amount?`${state.discount.percent} % Rabatt${state.discount.reason?` · ${state.discount.reason}`:""}`:"Rabatt festlegen"}
  renderWorkspaceModePanel()
}
const quantityUndoStack=[];
function rememberQuantityChange(item){if(!item)return;quantityUndoStack.push({key:item.key,qty:item.qty});if(quantityUndoStack.length>5)quantityUndoStack.shift();updateQuantityUndoButton()}
function updateQuantityUndoButton(){const button=el("undoQuantityBtn");if(!button)return;button.disabled=quantityUndoStack.length===0;button.title=quantityUndoStack.length?`Letzte Mengenänderung zurücknehmen (${quantityUndoStack.length} gespeichert)`:"Keine Mengenänderung zum Zurücknehmen"}
function undoQuantityChange(){const entry=quantityUndoStack.pop();if(!entry)return setSystemHint("Keine Mengenänderung zum Zurücknehmen","warn");if(entry.halb)return halbeWiederherstellen(entry);const item=state.cart.find(row=>row.key===entry.key);if(!item){updateQuantityUndoButton();return setSystemHint("Der betreffende Artikel ist nicht mehr im Einkaufswagen","warn")}item.qty=entry.qty;state.selectedCartKey=item.key;renderCart();updateQuantityUndoButton();notify("info",`${item.name} – Menge auf ${item.qty} zurückgesetzt`,`undoqty:${item.key}`,1800)}
// KC-KASSE-HALB-RUECKGAENGIG (r139, D2): aufgelöste ½-Portion wiederherstellen.
function halbeWiederherstellen(entry){
  const halb=cloneData(entry.halb);
  if(entry.ganzKey){
    const ganz=state.cart.find(row=>row.key===entry.ganzKey);
    if(!ganz||Number(ganz.qty||0)<1){updateQuantityUndoButton();return setSystemHint("Der betreffende Artikel ist nicht mehr im Einkaufswagen","warn")}
    ganz.qty=Math.max(1,Number(ganz.qty||0)-1);
    state.cart.splice(Math.min(state.cart.indexOf(ganz)+1,state.cart.length),0,halb);
  }else{
    const idx=state.cart.findIndex(row=>row.key===entry.ganzKeyNachher);
    if(idx<0){updateQuantityUndoButton();return setSystemHint("Der betreffende Artikel ist nicht mehr im Einkaufswagen","warn")}
    if(Array.isArray(state.discount?.keys))state.discount.keys=state.discount.keys.filter(k=>k!==entry.ganzKeyNachher);
    state.cart.splice(idx,1,halb);
  }
  if(entry.rabatt&&Array.isArray(state.discount?.keys)&&!state.discount.keys.includes(halb.key))state.discount.keys.push(halb.key);
  state.selectedCartKey=halb.key;renderCart();updateQuantityUndoButton();
  return setSystemHint(`${halb.name}: ½ Portion wiederhergestellt`,"ok");
}
function selectedCartItem(){return state.cart.find(x=>x.key===state.selectedCartKey)||null}

/* Darf diese Bonzeile halbiert werden? Freigabe und Preis kommen aus dem Artikelstamm des
   PC-Managers. Nur wenn beides da ist, erscheint der ½-Knopf in der Zeile - ein Knopf, der
   nur meckert, hat am Stand nichts verloren.

   PFAND WIRD NIE HALBIERT. Halbiert wird ausschliesslich der Artikelpreis (item.price);
   item.deposits bleibt unangetastet. Das Glas ist ganz, egal wie voll es ist - der Gast
   bekommt beim Zurueckbringen die vollen 2,00 EUR. Das gilt in allen drei Pfandregeln:
   "automatic" (Pfand als eigener Betrag neben dem Artikel), "included" (Pfand im
   Zeilenpreis - lineUnit() addiert ihn ungekuerzt dazu) und "manual" (Pfand als eigene
   Bonzeile, die selbst gar keinen ½-Knopf bekommt). */
function istHalbpreisArtikelAusgeschlossen(item={}){
  const text=`${item.id||""} ${item.name||""}`.toLowerCase();
  return item.category==="Pfand"||item.manualDeposit||item.refund||item.discountLine||/außer[- ]?haus|ausser[- ]?haus|becher|gefäß|gefaess/.test(text);
}
function halbePortionMoeglich(item){
  if(!item) return false;
  if(istHalbpreisArtikelAusgeschlossen(item)) return false;
  const produkt=PRODUCTS.find(p=>p.id===item.id);
  const frei=item.halfAllowed===true||produkt?.halfAllowed===true;
  return frei && Number(item.halfPrice||produkt?.halfPrice||0)>0;
}

/* Mengenanzeige einer Zeile. Bei halber Portion steht dort 0,5 statt 1 - bei zwei halben
   entsprechend 1 (zwei Halbe sind eine ganze Portion). Es ist eine PORTIONSANGABE, kein
   Faktor auf den Preis: die Zeilensumme ist Anzahl x ½-Preis, nicht Menge x Einzelpreis. */
function mengeAnzeige(item){
  const menge=Number(item.qty||0)*(Number(item.portionFactor||1)===0.5?0.5:1);
  return menge.toLocaleString("de-DE",{minimumFractionDigits:Number.isInteger(menge)?0:1,maximumFractionDigits:1});
}

/* Halbe Portion. Freigabe und Preis kommen aus dem PC-Manager (Artikel -> Verkauf:
   "½ Portion erlaubt" und "½-Preis"). Bewusst ein fester Preis statt der Haelfte des
   Verkaufspreises: 50 % von 5,50 EUR waeren 2,75 EUR, und am Stand wird Wechselgeld
   abgezaehlt. Pfand, Rabatt- und Rueckgabezeilen sind ausgenommen - eine halbe
   Glasrueckgabe gibt es nicht. */
// KC-KASSE-HALB-AKTION (r164, PRUEFUNG_FUENF N1): Der ½-Preis ist ein fester Preis aus dem PC-Manager. Während Happy Hour oder
// Aktionspreis ersetzte er den Aktionspreis - die halbe Portion konnte mehr kosten als die ganze. Entscheidung Betreiber
// (22.12.2026): dann keine halbe Portion. Der Knopf bleibt sichtbar, ist gesperrt und nennt beim Antippen den Grund.
// Gilt für den Artikel mit Aktionspreis (in der Zeile oder gerade laufend). Eine schon vorhandene ½-Zeile lässt sich weiter auflösen.
function halbAktionsGrund(item){
  if(!item||istHalbeZeile(item))return "";
  const laufend=bestOfferForProduct(item.id)?.offer,typ=item.offerId?item.offerType:laufend?.type;
  if(!item.offerId&&!laufend)return "";
  return typ==="happyhour"?"Während der Happy Hour gibt es keine halbe Portion":`Beim Aktionspreis${(item.offerName||laufend?.name)?` „${item.offerName||laufend.name}“`:""} gibt es keine halbe Portion`;
}
function toggleSelectedHalfPortion(){
  const item=selectedCartItem();
  if(!item)return setSystemHint("Zuerst genau eine Einkaufswagenzeile antippen","warn");
  if(istHalbpreisArtikelAusgeschlossen(item))return setSystemHint("Für diese Position ist keine halbe Portion möglich","warn");
  const product=PRODUCTS.find(p=>p.id===item.id);
  const allowed=item.halfAllowed===true||product?.halfAllowed===true;
  const halfPrice=Number(item.halfPrice||product?.halfPrice||0);
  if(!allowed||halfPrice<=0)return setSystemHint("Für diesen Artikel ist im Manager keine ½ Portion freigegeben","warn");
  const aktion=halbAktionsGrund(item);if(aktion)return setSystemHint(aktion,"warn");
  const isHalf=Number(item.portionFactor||1)===0.5;
  const rabattKeys=Array.isArray(state.discount?.keys)?state.discount.keys:null;
  const alterKey=item.key;
  const globalRabattAufZeile=!!rabattKeys&&rabattKeys.includes(alterKey);
  /* Stehen mehrere Stueck auf einer Zeile, wird EINES abgetrennt und halbiert - sonst
     wuerde aus "3x Gruenkohl" mit einem Tipp "3x halber Gruenkohl". So sind gemischte
     Bons moeglich: ein halber und ein ganzer Gluehwein stehen als zwei Zeilen da. */
  if(!isHalf&&Number(item.qty||1)>1){
    item.qty-=1;
    const half={...item,key:`${item.id}:${item.option?.id||"base"}:${item.offerId||"normal"}:half:${crypto.randomUUID()}`,
      qty:1,portionFactor:0.5,normalPrice:Number(item.normalPrice||item.price),price:halfPrice};
    /* Direkt UNTER die Ursprungszeile, nicht ans Bonende - der halbe und der ganze
       Gluehwein gehoeren beim Vorlesen nebeneinander. */
    state.cart.splice(state.cart.indexOf(item)+1,0,half);
    if(globalRabattAufZeile&&!state.discount.keys.includes(half.key))state.discount.keys.push(half.key);
    state.selectedCartKey=half.key;
  }else if(isHalf){
    return halbeAufloesen(state.cart.indexOf(item));
  }else{
    item.normalPrice=Number(item.normalPrice||item.price);
    item.portionFactor=isHalf?1:0.5;
    item.price=isHalf?Number(item.normalPrice):halfPrice;
    item.key=`${item.id}:${item.option?.id||"base"}:${item.offerId||"normal"}:${item.portionFactor===0.5?"half":"full"}:${crypto.randomUUID()}`;
    if(globalRabattAufZeile)state.discount.keys=state.discount.keys.map(key=>key===alterKey?item.key:key);
    state.selectedCartKey=item.key;
  }
  renderCart();setSystemHint(`${item.name}: ${isHalf?"ganze":"½"} Portion gewählt`,"ok");
}
window.KCToggleHalfPortion=toggleSelectedHalfPortion;
/* 07.10.2026 (Betreiber): "3 Glühwein, 2 wollen einen halben - oben zweimal ½, dann stehen
   zwei eigene Zeilen mit je ½. Dort sind + und − gesperrt. Will der Kunde doch einen ganzen,
   geht das über den Mülleimer: der halbe wird wieder aufgelöst."
   Eine ½-Zeile steht fest auf 0,5 (intern 1 Stück zum halben Preis). Auflösen (🗑 oder ½ nochmal auf der halben Zeile) legt
   sie zur passenden ganzen Zeile zurück (Menge +1); gibt es keine, wird die Zeile selbst wieder
   zur ganzen Portion. Ganz streichen: danach bei der ganzen Zeile −. */
function istHalbeZeile(x){return Number(x?.portionFactor||1)===0.5}
var HALB_GESPERRT="½ Portion steht fest auf 0,5 – für eine ganze Portion den Mülleimer 🗑 antippen (löst den halben auf)";
function halbeAufloesen(i){
  const item=state.cart[i];if(!item||!istHalbeZeile(item))return;
  const alterKey=item.key,teil=x=>`${x.id}|${x.option?.id||"base"}|${x.offerId||"normal"}`;
  const ganz=state.cart.find(x=>x!==item&&teil(x)===teil(item)&&!istHalbeZeile(x)&&!x.positionDiscount&&!x.lockedQuantity);
  // KC-KASSE-HALB-RUECKGAENGIG (r139, D2): bisher merkte sich „Rückgängig“ nur eine Menge. Danach war die ½-Zeile weg
  // (bei vorhandener ganzer Zeile) bzw. nicht mehr auffindbar (neue Kennung). Jetzt wird genau dieser Schritt zurückgenommen.
  quantityUndoStack.push({halb:cloneData(item),index:i,ganzKey:ganz&&!item.positionDiscount?ganz.key:null,ganzQty:ganz?Number(ganz.qty||0):null,
    rabatt:Array.isArray(state.discount?.keys)&&state.discount.keys.includes(alterKey)});if(quantityUndoStack.length>5)quantityUndoStack.shift();updateQuantityUndoButton();
  if(ganz&&!item.positionDiscount){ganz.qty=Number(ganz.qty||0)+1;state.cart.splice(i,1);state.selectedCartKey=ganz.key;
    if(Array.isArray(state.discount?.keys))state.discount.keys=state.discount.keys.filter(k=>k!==alterKey)}
  else{item.portionFactor=1;item.price=Number(item.normalPrice||item.price);item.qty=1;
    item.key=`${item.id}:${item.option?.id||"base"}:${item.offerId||"normal"}:full:${crypto.randomUUID()}`;state.selectedCartKey=item.key;quantityUndoStack.at(-1).ganzKeyNachher=item.key;
    if(Array.isArray(state.discount?.keys))state.discount.keys=state.discount.keys.map(k=>k===alterKey?item.key:k)}
  renderCart();notify("info",`${item.name}: wieder ganze Portion${ganz&&!item.positionDiscount?` – jetzt ${ganz.qty}×`:""}`,`halb:${alterKey}`);
}
function syncCartQuantityBar(){
  const item=selectedCartItem(),buttons=document.querySelectorAll("[data-cart-qty]"),more=el("moreQuantityBtn");
  buttons.forEach(button=>{button.disabled=!item||istHalbeZeile(item)||gutscheinZeile(item)||!!item.lockedQuantity;button.classList.toggle("active",!!item&&Number(button.dataset.cartQty)===item.qty)});
  if(more){
    more.disabled=!item||istHalbeZeile(item)||gutscheinZeile(item)||!!item.lockedQuantity;
    const overflow=!!item&&Number(item.qty)>7;
    more.classList.toggle("quantity-overflow-active",overflow);
    more.dataset.currentQty=overflow?String(item.qty):"";
    more.title=overflow?`Aktuelle Menge ${item.qty}. Antippen zum Ändern.`:"Andere Menge";
  }
  el("selectedCartHint").textContent=item?`${item.name} markiert · aktuell ${item.qty}×`:"Artikel im Einkaufswagen antippen"
}
function selectCartRow(index){const item=state.cart[index];if(!item)return;state.selectedCartKey=item.key;renderCart()}

let lastSettlementNotice="Einkaufswagen abgerechnet";
function setCartNotice(text,type="info"){lastSettlementNotice=text;setSystemHint(text,type==="success"?"ok":"info")}
function showDirectSettlementNotice(){const paymentState=el("changePaymentState");if(paymentState){paymentState.textContent="Direkt abgerechnet";paymentState.classList.add("direct-settlement")}el("changeDisplay").textContent=money(0);el("givenDisplay").textContent=money(0);el("dueDisplay").textContent=money(0)}
function showExactCashSettlementNotice({due,received,tip}){
  const card=el("changeDisplay")?.closest(".change-card"),paymentState=el("changePaymentState");
  if(card){card.classList.remove("payment-insufficient","payment-payout");card.classList.add("payment-sufficient","tip-settlement")}
  const title=card?.querySelector(".change-card-head>span");if(title)title.textContent="KEIN RÜCKGELD";
  el("changeDisplay").textContent=money(0);
  el("givenDisplay").textContent=money(received);
  el("dueDisplay").textContent=money(due);
  if(paymentState){paymentState.textContent=tip>0?`${money(tip)} ALS TRINKGELD VERBUCHT`:"PASSEND BEZAHLT · KEIN RÜCKGELD";paymentState.classList.add("direct-settlement")}
}

// KC-KASSE-RABATT-ALLE (19.12.2026, zweite Prüfung): Wurde der Rabatt auf ALLE Artikel des Bons gesetzt, gilt er auch für
// Artikel, die danach getippt werden. Vorher blieb die Auswahl eingefroren - der spätere Artikel lief ohne Rabatt, ohne Hinweis.
// Wer nur einzelne Artikel ausgewählt hat, behält genau diese Auswahl.
function rabattAlleNachziehen(){const d=state.discount;if(!d||!d.alle||!(Number(d.percent)>0)||d.haendlerausweis||!Array.isArray(d.keys)||!d.keys.length)return;
  for(const item of eligibleDiscountItems())if(!d.keys.includes(item.key))d.keys.push(item.key)}
// KC-KASSE-GEGEBEN-LEER (19.12.2026): Ist der Bon zeilenweise geleert, gilt auch das schon getippte "Gegeben" nicht mehr -
// sonst sah der nächste Kunde sofort Rückgeld und der Bon trug ein falsches "Gegeben".
function gegebenBeiLeeremBon(){if(!state.cart.length&&(state.given||(state.cashSelections&&state.cashSelections.length))){state.given=0;state.cashSelections=[]}}
// KC-ALTERSHINWEIS (r132, Betreiber: "dezent, aber nicht nervig - fast jeder Verkauf ist mit Alkohol"): Altersfreigabe je Artikel
// (ageLimit 0/16/18, im PC-Manager einstellbar; fehlt das Feld, gilt der Standard derselben Artikelkennung). Neben GESAMT steht
// ruhig grau "16+", sobald Wein/Glühwein im Bon ist. Kommt der erste 18er (Spirituose, Schuss, Feuerzangenbowle) in den Bon,
// pulsiert "18+ Ausweis?" kurz (dreimal) und bleibt dann ruhig stehen. Kacheln tragen eine kleine Ecke 16 bzw. 18.
function kcAlterVon(id){const p=PRODUCTS.find(x=>x.id===id),d=DEFAULT_PRODUCTS.find(x=>x.id===id),v=p&&p.ageLimit!==undefined&&p.ageLimit!==null&&p.ageLimit!==""?p.ageLimit:d?.ageLimit;const n=Number(v||0);return n>=18?18:n>=16?16:0}
function kcAlterArtikel(p){if(!p)return 0;let a=kcAlterVon(p.id);(Array.isArray(p.componentIds)?p.componentIds:[]).forEach(id=>{a=Math.max(a,kcAlterVon(id))});return a}
function kcAlterZeile(item){if(!item||item.voucherCredit||item.discountLine)return 0;let a=kcAlterVon(item.id);(Array.isArray(item.components)?item.components:[]).forEach(c=>{a=Math.max(a,kcAlterVon(c?.id))});(Array.isArray(item.componentIds)?item.componentIds:[]).forEach(id=>{a=Math.max(a,kcAlterVon(id))});const o=item.option?.id;if(o&&o!=="none")a=Math.max(a,kcAlterVon("schuss"+o));return a}
let kcAlterPulsBon=null;
function kcAlterHinweis(){const h=el("kcAlterHinweis");if(!h)return;const alter=state.cart.reduce((m,i)=>Math.max(m,kcAlterZeile(i)),0);
  if(!state.cart.length)kcAlterPulsBon=null;
  h.hidden=!alter;h.className="kc-alter"+(alter?` kc-alter-${alter}`:"");h.textContent=alter===18?"18+ Ausweis?":alter===16?"16+":"";
  h.title=alter===18?"Im Bon ist ein Getränk ab 18 (Spirituose). Im Zweifel nach dem Ausweis fragen.":alter===16?"Im Bon ist ein Getränk ab 16 (Wein, Glühwein).":"";
  if(alter===18){const bon=state.cartStartedAt||"bon";if(kcAlterPulsBon!==bon){kcAlterPulsBon=bon;void h.offsetWidth;h.classList.add("puls")}}}
function renderCart(){window.KCReklamationFremd?.korbGeaendert();try{kcAlterHinweis()}catch(e){console.warn("Altershinweis",e)}gegebenBeiLeeremBon();rabattAlleNachziehen();if(state.cart.length)kcRueckgeldAus();else if(kcTrainingEndetJetzt())applyModes();if(state.discount.haendlerausweis){if(state.cart.length)state.discount.haendlerausweis.hatArtikel=true;else if(state.discount.haendlerausweis.hatArtikel)resetDiscount();}const list=el("cartList");if(state.cart.length)setCartNotice("Einkaufswagen geöffnet","info");if(!state.cart.length){state.selectedCartKey=null;if(!state.discount.haendlerausweis)resetDiscount();list.innerHTML='<div class="cart-empty">Artikel antippen oder Barcode scannen.</div>'}else{if(!selectedCartItem())state.selectedCartKey=state.cart[state.cart.length-1].key;list.innerHTML=state.cart.map((x,i)=>`<div class="cart-row ${x.key===state.selectedCartKey?"selected":""}" data-cart-index="${i}" tabindex="0" aria-label="${escapeHtml(x.name)}, Menge ${x.qty}"><img class="cart-thumb" src="${escapeHtml(x.image)}" alt=""><div class="cart-name"><strong>${Number(x.portionFactor||1)===0.5?"½ ":""}${escapeHtml(x.name)}</strong>${Number(x.portionFactor||1)===0.5?`<small class="cart-option">½ Portion</small>`:""}${x.option&&x.option.id!=="none"&&x.option.id!=="ohne"?`<small class="cart-option">+ ${escapeHtml(x.option.name)} (${money(x.option.price)})</small>`:""}${x.option&&(x.option.id==="kartoffeldip")?`<small class="cart-option">mit ${x.option.name}</small>`:""}${x.deposits.length?`<small class="cart-deposit">${x.deposits.map(d=>`${escapeHtml(d.name)} ${money(d.price)}`).join(" · ")} <span class="rule-chip">${state.master.depositRule==="automatic"?"extra":"inkl."}</span></small>`:""}<small>${money(lineUnit(x))} / Stk.</small>${x.positionDiscount?.percent?`<small class="cart-position-discount">Pos.-Rabatt ${Number(x.positionDiscount.percent).toLocaleString("de-DE")} % · − ${money(positionDiscountAmount(x))}</small>`:""}</div><div class="half-portion-cell">${halbePortionMoeglich(x)?`<button type="button" class="half-portion-button ${Number(x.portionFactor||1)===0.5?"active":halbAktionsGrund(x)?"gesperrt":""}" ${halbAktionsGrund(x)?'aria-disabled="true"':""} data-a="half" data-i="${i}" title="${halbAktionsGrund(x)?escapeHtml(halbAktionsGrund(x)):Number(x.portionFactor||1)===0.5?`Zurück auf ganze Portion`:`½ Portion für ${escapeHtml(x.name)}`}" aria-label="Halbe Portion">½</button>`:""}</div><button class="position-discount-button ${x.positionDiscount?.percent?"active":rabattArt()==="gesamt"?"gesperrt":""}" ${rabattArt()==="gesamt"?'aria-disabled="true"':""} data-pos-discount="${i}" title="${rabattArt()==="gesamt"?escapeHtml(rabattArtGrund()):`Positionsrabatt für ${escapeHtml(x.name)}`}">${x.positionDiscount?.percent?`${Number(x.positionDiscount.percent).toLocaleString("de-DE")} % Pos.`:"POS. RABATT"}</button><div class="qty-box"><button data-a="minus" data-i="${i}" ${x.lockedQuantity||istHalbeZeile(x)?"disabled":""}>−</button><span>${mengeAnzeige(x)}</span><button data-a="plus" data-i="${i}" ${x.lockedQuantity||istHalbeZeile(x)?"disabled":""}>+</button></div><div class="row-total ${lineUnit(x)<0?"negative":""} cart-line-price ${x.positionDiscount?.percent?"has-discount":"no-discount"}">${x.positionDiscount?.percent?`<small class="original-price">${money((lineUnit(x)+(state.master.depositRule==="automatic"?x.deposits.reduce((a,d)=>a+d.price,0):0))*x.qty)}</small><strong class="net-price">${signedMoney(fromCents(toCents((lineUnit(x)+(state.master.depositRule==="automatic"?x.deposits.reduce((a,d)=>a+d.price,0):0))*x.qty)-toCents(positionDiscountAmount(x))))}</strong>`:`<strong class="net-price">${signedMoney((lineUnit(x)+(state.master.depositRule==="automatic"?x.deposits.reduce((a,d)=>a+d.price,0):0))*x.qty)}</strong>`}</div><button class="delete-row" data-a="delete" data-i="${i}" title="Artikel stornieren">🗑</button></div>`).join("");list.querySelectorAll(".cart-row").forEach(row=>{row.onclick=()=>selectCartRow(+row.dataset.cartIndex);row.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();selectCartRow(+row.dataset.cartIndex)}}});list.querySelectorAll("button").forEach(button=>button.onclick=event=>{
  event.stopPropagation();
  if(button.dataset.posDiscount!==undefined){
    const index=Number(button.dataset.posDiscount);
    state.selectedCartKey=state.cart[index]?.key||state.selectedCartKey;
    return openPositionDiscount(index);
  }
  state.selectedCartKey=state.cart[+button.dataset.i]?.key||state.selectedCartKey;
  cartAction(button.dataset.a,+button.dataset.i)
})}syncCartQuantityBar();updateQuantityUndoButton();{
  const positions=state.cart.length;
  const withDeposit=state.cart.filter(item=>item.category==="Pfand"||item.manualDeposit||item.deposits?.length).length;
  const withPositionDiscount=state.cart.filter(item=>Number(item.positionDiscount?.percent||0)>0).length;
  el("positionCount").innerHTML=`<b>${positions}</b> ${positions===1?"POSITION":"POSITIONEN"} <i aria-hidden="true">│</i> <b>${withDeposit}</b> ${withDeposit===1?"POSITION MIT PFAND":"POSITIONEN MIT PFAND"} <i aria-hidden="true">│</i> <b>${withPositionDiscount}</b> ${withPositionDiscount===1?"POSITION MIT RABATT":"POSITIONEN MIT RABATT"}`;
}renderDiscountSummary();const currentTotal=total(),isPayout=toCents(currentTotal)<0,totalBox=el("grandTotal")?.closest(".grand-total"),totalLabel=el("grandTotalLabel");if(totalLabel)totalLabel.childNodes[0].nodeValue=isPayout?"AUSZAHLUNG ":"GESAMT ";if(el("grandTotal"))el("grandTotal").textContent=isPayout?money(Math.abs(currentTotal)):money(currentTotal);if(totalBox)totalBox.classList.toggle("is-payout",isPayout);document.body.classList.toggle("kc-bon-auszahlung",state.cart.length>0&&isPayout);if(el("dueDisplay"))el("dueDisplay").textContent=isPayout?money(Math.abs(currentTotal)):money(currentTotal);const dueCaption=el("dueCaption");if(dueCaption)dueCaption.textContent=isPayout?"Auszahlung:":"Zu zahlen:";updateChange();updateStaffButtonState()}
// Personalverbrauch-Ausschluss: pro Artikel laesst sich im Stammdatenblatt "Personalverbrauch
// erlaubt" abwaehlen (Feld allowStaff, gedacht z.B. fuer alkoholische Getraenke). Der Wert wurde
// bisher zwar gespeichert, geladen und im Formular angezeigt - aber an KEINER Stelle geprueft:
// der Personal-Knopf buchte ausnahmslos alles. Diese Funktion liefert die Anzeigenamen aller
// Positionen im aktuellen Bon, die nicht auf Personal gebucht werden duerfen.
// Pakete werden ueber ihre Bestandteile geprueft (ein Paket ist technisch ein eigener Eintrag,
// die einzelnen Bestandteile tragen die Freigabe). Reklamationszeilen sind keine Warenentnahme
// und bleiben aussen vor.
function staffBlockedCartItems(){
  const namen=[];
  const pruefe=(id,anzeigename)=>{
    const product=PRODUCTS.find(item=>item.id===id);
    if(product&&product.allowStaff===false&&!namen.includes(anzeigename))namen.push(anzeigename);
  };
  state.cart.forEach(item=>{
    // KC-ERSTATTUNG-NICHT-GRATIS (r179, Prüfung 10): Eine Erstattungszeile (Reklamation) ist eine Geld-Auszahlung. Zusammen mit Ware
    // ließ sie sich als Personal-/Helfer-Bon buchen: Die Erstattung verschwand dann aus Barbestand und Mehrwertsteuer, galt aber als
    // reklamiert. Solange eine Erstattungszeile im Bon liegt, ist die Gratis-Buchung gesperrt (Zeile entfernen oder normal abrechnen).
    if(item.refund){if(!namen.includes(item.name))namen.push(item.name);return}
    if(gutscheinZeile(item)){if(!namen.includes(item.name))namen.push(item.name);return}
    // KC-PFANDRUECKGABE-NICHT-GRATIS (r180, elfte Prüfung): Eine Pfand-Rückgabe (Minus-Zeile) ist ebenfalls eine Auszahlung. Zusammen mit
    // Ware als Helfer-/Personal-Bon gebucht, minderte sie den Wert der Verpflegung (3,50 - 2,00 = 1,50) und zählte als zurückgenommenes
    // Pfand, obwohl kein Geld ausgezahlt wurde. Gesperrt wie die Erstattungszeile: Rückgabe getrennt normal abrechnen.
    if(!item.discountLine&&Number(item.price)<0){if(!namen.includes(item.name))namen.push(item.name);return}
    if(item.isPackage&&Array.isArray(item.components))return item.components.forEach(component=>pruefe(component.id,component.name));
    pruefe(item.id,item.name);
  });
  return namen;
}
// Sichtbarer Zustand des Personal-Knopfes: sobald eine gesperrte Position im Bon liegt, wird der
// Knopf abgeblendet und nicht mehr klickbar - der Grund steht in der Kurzinfo (title).
function updateStaffButtonState(){
  const button=el("staffBtn");if(!button)return;
  // 12.10.2026 (Betreiber: "Beide angleichen. Spende anbieten, aber wieder Personal danach machen"):
  // Kasse und Schulung gleich. Bei einem Minus-Bon (Pfandrueckgabe) heisst der Knopf "ALS SPENDE" (Klick
  // fragt vorher nach, siehe staffBtn.onclick); sobald der Bon nicht mehr negativ ist, steht wieder genau
  // die vorherige Beschriftung darauf (auch eine eigene aus den Knopf-Einstellungen, mit Bild).
  const isPayout=state.cart.length>0&&toCents(total())<0;
  const blockiert=isPayout?[]:staffBlockedCartItems();
  // KC-KASSE-SONDER (15.12.2026): der Knopf oeffnet jetzt das Sonder-Fenster; dort ist bei einer
  // gesperrten Position nur der GRATIS-Block grau, Rabatt bleibt moeglich - der Knopf selbst bleibt an.
  button.disabled=false;
  button.classList.remove("staff-blocked");
  const SPENDE="\u2665 ALS SPENDE";
  if(isPayout){
    if(button.textContent!==SPENDE){button.dataset.kcPersonalText=button.innerHTML;button.textContent=SPENDE}
  }else if(button.classList.contains("staff-spende")||button.textContent===SPENDE){
    const vorher=button.dataset.kcPersonalText;delete button.dataset.kcPersonalText;
    button.innerHTML=vorher&&vorher.indexOf("ALS SPENDE")<0?vorher:"\u2B50 SONDER";
  }
  button.classList.toggle("staff-spende",isPayout);
  button.title=isPayout?"Pfandbetrag als Spende an den Köcheclub verbuchen (kein Geld auszahlen)":blockiert.length?`Sonderbuchung · nicht gratis buchbar: ${blockiert.join(", ")}`:"Sonderbuchung: Personal, Helfer oder Rabatt";
}
function cartAction(a,i){
  const item=state.cart[i];if(!item)return;
  /* ½-Knopf in der Zeile: er wirkt genau auf DIESE Zeile, nicht auf die markierte.
     So lassen sich gemischte Bons tippen - ein halber und ein ganzer Gluehwein. */
  if(a==="half"){state.selectedCartKey=item.key;toggleSelectedHalfPortion();return}
  if((a==="plus"||a==="minus")&&item.lockedQuantity)return setSystemHint(gutscheinZeile(item)?"Gutschein-Betrag steht fest – zum Ändern 🗑 antippen und neu einlösen":"Reklamationspositionen werden im Reklamationsdialog geändert","warn");
  if((a==="plus"||a==="minus")&&istHalbeZeile(item))return setSystemHint(HALB_GESPERRT,"warn");
  if(a==="delete"&&istHalbeZeile(item)){askConfirm("½ Portion auflösen",`½ ${item.name} wieder zu einer ganzen Portion machen? (Soll er ganz weg: danach bei der ganzen Zeile − antippen.)`,()=>halbeAufloesen(state.cart.indexOf(item)));return}
  if(a==="plus"){const kcMelden=()=>notify("info",`${item.name} – Menge auf ${item.qty} erhöht`,`qty:${item.key}`);if(!kcMengeSetzenGeprueft(item,Number(item.qty||0)+1,()=>rememberQuantityChange(item),()=>{kcMelden();renderCart()}))return;kcMelden()} // KC-KASSE-MENGE-LUECKEN
  if(a==="minus"){rememberQuantityChange(item);item.qty=Math.max(0,item.qty-1);notify("info",`${item.name} – Menge auf ${item.qty} geändert`,`qty:${item.key}`)}
  if(a==="delete"){askConfirm("Artikel stornieren",`${item.name} aus dem Bon entfernen?`,()=>{const removedKey=item.key;state.cart.splice(i,1);if(Array.isArray(state.discount?.keys)&&state.discount.keys.includes(removedKey)){state.discount.keys=state.discount.keys.filter(key=>key!==removedKey);if(!state.discount.keys.length)resetDiscount()}if(state.cart.length)notify("warning",`${item.name} wurde aus dem Einkaufswagen entfernt`,`remove:${removedKey}`);else bonGeloeschtMelden();if(state.selectedCartKey===removedKey)state.selectedCartKey=state.cart[Math.min(i,state.cart.length-1)]?.key||null;renderCart()});return}
  if(state.cart[i]&&state.cart[i].qty===0){const removed=state.cart.splice(i,1)[0];if(Array.isArray(state.discount?.keys)&&state.discount.keys.includes(removed.key)){state.discount.keys=state.discount.keys.filter(key=>key!==removed.key);if(!state.discount.keys.length)resetDiscount()}if(state.selectedCartKey===removed.key)state.selectedCartKey=state.cart[Math.min(i,state.cart.length-1)]?.key||null;if(!state.cart.length)bonGeloeschtMelden()}
  renderCart()
}
function askConfirm(t,txt,act,{ja="Bestätigen",nein="Abbrechen"}={}){el("confirmTitle").textContent=t;el("confirmText").textContent=txt;el("confirmAction").textContent=ja;el("confirmDialog").querySelector('button[value="cancel"]').textContent=nein;el("confirmAction").onclick=e=>{e.preventDefault();el("confirmDialog").close();act()};el("confirmDialog").showModal()}
function zahlungsPfeilePflegen({due,isPayout,hasDue,sufficient}={}){
  const gesamt=el("grandTotal")?.closest(".grand-total");
  if(gesamt){
    let feld=gesamt.querySelector(".kc-pfeilfeld");
    if(!feld){feld=document.createElement("span");feld.className="kc-pfeilfeld";feld.setAttribute("aria-hidden","true");const lab=gesamt.querySelector(".grand-total-label");if(lab&&lab.nextSibling)gesamt.insertBefore(feld,lab.nextSibling);else gesamt.appendChild(feld)}
    const richtung=toCents(Number(due??total()))<0?"aus":"ein";
    const pfeil=richtung==="aus"?"▶":"◀";
    const anzahl=Math.max(1,Math.min(4,Math.floor((gesamt.clientWidth||240)/85)));
    const key=`${richtung}:${anzahl}`;
    if(feld.dataset.kcZahlungsfluss!==key){
      feld.dataset.kcZahlungsfluss=key;
      feld.classList.toggle("kc-pfeilfeld-rot",richtung==="aus");
      feld.classList.toggle("kc-pfeil-ein",richtung==="ein");
      feld.classList.toggle("kc-pfeil-aus",richtung==="aus");
      feld.innerHTML=Array.from({length:anzahl},()=>`<span>${pfeil}</span>`).join("");
    }
  }
  const card=el("changeDisplay")?.closest(".change-card"),kopf=card?.querySelector(".change-card-head");
  if(kopf){
    let feld=kopf.querySelector(".kc-pfeilfeld");
    if(!feld){feld=document.createElement("span");feld.className="kc-pfeilfeld kc-pfeilfeld-klein";feld.setAttribute("aria-hidden","true");kopf.appendChild(feld)}
    const rueckgeld=!isPayout&&hasDue&&sufficient&&toCents(Math.max(0,state.given-Number(due||0)))>0;
    const richtung=isPayout||rueckgeld?"aus":hasDue?"ein":null;
    const key=richtung||"ausblenden";
    if(feld.dataset.kcZahlungsfluss!==key){
      feld.dataset.kcZahlungsfluss=key;
      feld.classList.toggle("kc-pfeilfeld-rot",richtung==="aus");
      feld.classList.toggle("kc-pfeil-ein",richtung==="ein");
      feld.classList.toggle("kc-pfeil-aus",richtung==="aus");
      feld.innerHTML=richtung?Array.from({length:2},()=>`<span>${richtung==="aus"?"▶":"◀"}</span>`).join(""):"";
    }
  }
}
function updateChange(){
  const due=total(),isPayout=toCents(due)<0,payout=Math.abs(due),change=isPayout?payout:Math.max(0,state.given-due),card=el("changeDisplay").closest(".change-card"),paymentState=el("changePaymentState"),hasDue=toCents(due)>0,sufficient=hasDue&&toCents(state.given)>=toCents(due);paymentState.classList.remove("direct-settlement");
  const freieZahlung=state.keypadMode==="freibetrag";
  el("givenDisplay").textContent=money(state.given);
  // Waehrend "Freie Zahlung" zeigt die grosse Zahl den bereits getippten Betrag statt der
  // (hier bedeutungslosen) Rueckgeldberechnung - siehe renderKeypadDisplay().
  if(!freieZahlung)el("changeDisplay").textContent=money(change);
  card.classList.toggle("payment-insufficient",!isPayout&&hasDue&&!sufficient);
  card.classList.toggle("payment-sufficient",!isPayout&&sufficient);
  card.classList.toggle("payment-payout",isPayout);
  const changeTitle=card.querySelector(".change-card-head>span");if(changeTitle)changeTitle.textContent=freieZahlung?"FREIE ZAHLUNG":isPayout?"AUSZAHLUNG":"RÜCKGELD";
  if(freieZahlung)paymentState.textContent="Betrag eingeben, dann OK → wird als „Divers“ in den Warenkorb gelegt";
  else if(isPayout)paymentState.textContent=`AN KUNDEN AUSZAHLEN · ${money(payout)}`;
  else if(!hasDue)paymentState.textContent="Noch kein Zahlbetrag";
  else if(sufficient)paymentState.textContent=`BETRAG AUSREICHEND · ${money(change)} zurück`;
  else paymentState.textContent=`NOCH ${money(Math.max(0,due-state.given))} FEHLEN`;
  const undo=el("undoCashBtn");
  if(undo){undo.disabled=!state.cashSelections.length||isPayout;undo.title=isPayout?"Bei Auszahlung ist keine Geldeingabe erforderlich":state.cashSelections.length?`Letzte Geldwahl zurücknehmen (${state.cashSelections.at(-1).label})`:"Noch keine Schein- oder Münzauswahl"}
  updateBarPaymentButton({due,change,hasDue,sufficient,isPayout});
  // User-Wunsch nach echtem Bedienproblem am Stand: "STIMMT SO" wird erst freigegeben, sobald
  // tatsächlich ein Betrag erfasst wurde - vorher ausgegraut und gesperrt, statt nur eine leicht
  // zu übersehende Warnung zu zeigen, wenn ins Leere getippt wird.
  const exactBtn=el("exactCashBtn");
  if(exactBtn){exactBtn.disabled=!hasDue||toCents(state.given)<=0;exactBtn.title=exactBtn.disabled?"Bitte zuerst einen Zahlbetrag erfassen":"Erfassten Betrag als passend verbuchen (kein Rückgeld)"}
  // Der normale Bar-Weg MIT Rückgeld bekommt einen eigenen Knopf direkt neben "STIMMT SO".
  // Vorher gab es an dieser Stelle nur "STIMMT SO", und der Bar-Knopf lag als schmale Säule
  // weit rechts - wer Rückgeld herausgeben wollte, hatte hier keinen sichtbaren Weg.
  // Er erscheint NUR im Rückgeldfall; ohne Geldeingabe bleibt die Zeile unverändert.
  const changeBtn=el("cashChangeBtn"),finishRow=el("cashFinishRow");
  if(changeBtn&&finishRow){
    const zeigen=!isPayout&&hasDue&&sufficient&&toCents(state.given)>0;
    changeBtn.hidden=!zeigen;
    finishRow.classList.toggle("mit-rueckgeld",zeigen);
    // Betreiber: "wenn Rückgeld gegeben werden muss, muss der Zahlbutton rot sein" - bisher war
    // dieser Knopf immer gruen, egal ob passend bezahlt oder tatsaechlich Rueckgeld faellig war.
    // Genau das Rueckgeld-Herausgeben ist die fehleranfaellige Stelle am Stand, nicht das simple
    // Entgegennehmen eines passenden Betrags - daher jetzt ein eigener, roter Warnhinweis nur
    // dann, wenn wirklich Geld zurueckgegeben werden muss (change > 0).
    changeBtn.classList.toggle("change-button-rueckgeld",zeigen&&toCents(change)>0);
    if(zeigen){
      changeBtn.innerHTML=`<b>BAR KASSIEREN</b><small>${money(change)} zurück</small>`;
      changeBtn.title=`Bon abschließen und ${money(change)} Rückgeld herausgeben`;
    }
  }
  zahlungsPfeilePflegen({due,isPayout,hasDue,sufficient});
}
function updateBarPaymentButton(snapshot=null){
  const button=el("payBtn"),title=el("payModeTitle"),detail=el("payModeDetail");
  if(!button||!title||!detail)return;
  const due=snapshot?.due??total(),isPayout=snapshot?.isPayout??toCents(due)<0,change=snapshot?.change??(isPayout?Math.abs(due):Math.max(0,state.given-due));
  const hasDue=snapshot?.hasDue??toCents(due)>0;
  const cashEntered=toCents(state.given)>0;
  const sufficient=snapshot?.sufficient??(hasDue&&toCents(state.given)>=toCents(due));
  button.classList.toggle("pay-payout",isPayout);
  button.classList.toggle("pay-direct",!cashEntered&&!isPayout);
  button.classList.toggle("pay-change",cashEntered);
  button.classList.toggle("pay-ready",cashEntered&&sufficient);
  button.classList.toggle("pay-insufficient",cashEntered&&!sufficient);
  const tipStattAuszahlungBtn=el("keepAsTipBtn");
  if(tipStattAuszahlungBtn)tipStattAuszahlungBtn.hidden=!(isPayout&&state.cart.length);
  if(isPayout){
    title.textContent="AUSZAHLEN";
    detail.textContent=`${money(Math.abs(due))} AN KUNDEN`;
    button.title=`Pfandrückgabe abschließen und ${money(Math.abs(due))} auszahlen`;
  }else if(!cashEntered){
    title.textContent="BAR KASSIEREN";
    detail.textContent="PASSEND ABSCHLIESSEN";
    button.title="Bon sofort passend abrechnen";
  }else if(sufficient){
    title.textContent="BAR KASSIEREN";
    detail.textContent=`${money(change)} RÜCKGELD`;
    button.title=`Rückgeldzahlung abschließen · ${money(change)} zurück`;
  }else{
    title.textContent="BAR KASSIEREN";
    detail.textContent=`NOCH ${money(Math.max(0,due-state.given))} FEHLEN`;
    button.title="Der gegebene Betrag reicht noch nicht aus";
  }
}
function setGiven(v,{preserveCashSelections=false}={}){if(!preserveCashSelections)state.cashSelections=[];state.given=fromCents(toCents(v));updateChange()}
function addCashSelection(value,label=money(value)){
  const cents=toCents(value);if(cents<=0)return;
  state.cashSelections.push({cents,label});
  setGiven(fromCents(toCents(state.given)+cents),{preserveCashSelections:true});
  state.keypadBuffer="";
  setSystemHint(`${label} hinzugefügt · gegeben ${money(state.given)} · BAR-Taste schließt über Rückgeldfunktion ab`);
  // Vergroesserte Zahlabwicklung anstossen (siehe kc-zahl-zoom.js) - mit Verzoegerung, damit
  // "eine Muenze und dann Trinkgeld" kein Aufspringen ausloest.
  window.KCZahlZoom?.nachGeldeingabe?.({positionen:state.cart.length,gegeben:state.given});
}
function undoCashSelection(){
  const last=state.cashSelections.pop();
  if(!last)return setSystemHint("Noch keine Schein- oder Münzauswahl zum Zurücknehmen","warn");
  setGiven(fromCents(Math.max(0,toCents(state.given)-last.cents)),{preserveCashSelections:true});
  state.keypadBuffer="";
  setSystemHint(`${last.label} zurückgenommen · gegeben ${money(state.given)} · Rückgeld ${money(Math.max(0,state.given-total()))}`);
}

let discountDraftPercent=0,discountDraftReason="",discountDraftKeys=[],discountDraftCategory="Alle",positionDiscountTargetKey=null;
function eligibleDiscountItems(){
  return state.cart.filter(item=>{
    const unit=Number(item.price||0)+Number(item.option?.price||0);
    const eligible=item.category!=="Pfand"&&!item.refund&&!item.manualDeposit&&unit>0&&(!state.discount.haendlerausweis||haendlerArtikel(item));   // r173: Reklamationszeilen nie rabattfähig
    return eligible&&(!positionDiscountTargetKey||item.key===positionDiscountTargetKey);
  })
}
// 26.09.2026 (Betreiber: "der Endpreis nach Abzug soll immer auf 20 Cent aufgerundet werden,
// zugunsten der Kasse, egal wie der Prozentsatz zustande kam"): der natuerliche Rabattbetrag
// (Basis x Prozent) wird so weit VERKLEINERT, dass der sich ergebende Endbetrag exakt auf dem
// naechsten 20-Cent-Schritt landet - nie zugunsten des Kunden, nur zugunsten der Kasse.
function rabattBetragGerundet(basisEuro,percent){
  const basisCents=toCents(basisEuro);
  const natuerlicherRabattCents=Math.round(basisCents*Math.max(0,Math.min(100,Number(percent||0)))/100);
  const endeVorRundung=basisCents-natuerlicherRabattCents;
  const endeGerundet=Math.ceil(endeVorRundung/20)*20;
  const rabattGerundetCents=Math.max(0,basisCents-endeGerundet);
  return fromCents(rabattGerundetCents);
}
function renderDiscountDraft(){
  const percent=Math.max(0,Math.min(100,Number(discountDraftPercent||0)));
  const targetItem=positionDiscountTargetKey?state.cart.find(item=>item.key===positionDiscountTargetKey):null;
  // 26.09.2026 (Betreiber: "zeige oben zuerst an: Anzahl Position im Warenkorb, Zahlbetrag
  // aller Artikel, Endbetrag nach Rabattwahl"): "Zahlbetrag aller Artikel" ist die volle Summe
  // INKLUSIVE Pfand (das der Kunde ja trotzdem zahlt). ECHTER FUND beim eigenen Testen: der
  // "Endbetrag" zeigte vorher nur den rabattierbaren Teil ohne Pfand - das waere leicht
  // misszuverstehen als "das zahlt der Kunde insgesamt". Jetzt korrekt: voller Zahlbetrag
  // minus dem (gerundeten) Rabatt, also das, was tatsaechlich insgesamt zu zahlen ist.
  const zahlbetragVoll=targetItem?fromCents(toCents((Number(targetItem.price||0)+Number(targetItem.option?.price||0)+(state.master.depositRule==="automatic"?targetItem.deposits.reduce((s,d)=>s+Number(d.price||0),0):0))*targetItem.qty)):grossTotal();
  const rabattfaehigeBasis=targetItem?fromCents(toCents((Number(targetItem.price||0)+Number(targetItem.option?.price||0))*targetItem.qty)):discountBase(discountDraftKeys);
  const amount=percent>0?rabattBetragGerundet(rabattfaehigeBasis,percent):0;
  const endbetrag=fromCents(toCents(zahlbetragVoll)-toCents(amount));
  el("discountPreview").textContent=money(endbetrag);
  el("discountSummaryCount").textContent=targetItem?"1":String(state.cart.length);
  el("discountSummaryTotal").textContent=money(zahlbetragVoll);
  document.querySelectorAll("[data-discount-percent]").forEach(button=>button.classList.toggle("active",Number(button.dataset.discountPercent)===percent));
  document.querySelectorAll("[data-discount-reason]").forEach(button=>button.classList.toggle("active",button.dataset.discountReason===discountDraftReason));
  // Schritt 2 (Prozent) erst freischalten, sobald ein Empfaenger gewaehlt wurde - vorher
  // ausgegraut, wie vom Betreiber gefordert ("Buttons erst aktivieren wenn es Sinn macht").
  el("discountStepPercent").disabled=!discountDraftReason;
  // "Rabatt uebernehmen" erst aktiv, wenn zusaetzlich ein gueltiger Prozentsatz feststeht.
  el("applyDiscountBtn").disabled=!discountDraftReason||!(percent>0&&percent<=100);
}
function prepareDiscountDialog(){
  document.querySelector('[data-discount-reason="Marktbeschicker"]').dataset.discountPreset=state.discount.haendlerausweis?"10":"20";
  const card=el("discountDialog").querySelector(".discount-card");
  const target=positionDiscountTargetKey?state.cart.find(item=>item.key===positionDiscountTargetKey):null;
  card.classList.toggle("position-discount-mode",!!target);
  el("discountDialogKicker").textContent=target?"POSITION":"EINKAUFSWAGEN";
  el("discountDialogTitle").textContent=target?`Positionsrabatt · ${target.name}`:"Rabatt festlegen";
}
function openDiscountDialog(){
  positionDiscountTargetKey=null;
  if(!rabattArtFrei("gesamt",openDiscountDialog))return;
  if((!state.cart.length||eligibleDiscountItems().length===0)&&!state.discount.haendlerausweis)return setSystemHint("Für diesen Einkaufswagen ist kein Rabatt möglich","warn");
  // 26.09.2026: keine Artikel-Auswahl mehr - der ganze Warenkorb wird rabattiert, immer alle
  // rabattfaehigen Positionen (Pfand/Rueckgabe bleiben wie bisher automatisch aussen vor). Ein
  // bereits gesetzter Rabatt wird beim erneuten Oeffnen wieder angezeigt (editierbar), nicht
  // zurueckgesetzt.
  discountDraftKeys=eligibleDiscountItems().map(item=>item.key);
  discountDraftPercent=Number(state.discount.percent||0);
  discountDraftReason=state.discount.reason||"";
  el("discountCustomPercent").value=discountDraftPercent||"";
  el("discountReasonNote").value=state.discount.note||"";
  prepareDiscountDialog();
  renderDiscountDraft();
  el("discountDialog").showModal();
}
function openPositionDiscount(index){
  const item=state.cart[index];
  const unit=Number(item?.price||0)+Number(item?.option?.price||0);
  if(!item||item.category==="Pfand"||item.manualDeposit||unit<=0)return setSystemHint("Für diese Position ist kein Rabatt möglich","warn");
  if(!rabattArtFrei("position",()=>openPositionDiscount(state.cart.indexOf(item))))return;
  positionDiscountTargetKey=item.key;
  discountDraftKeys=[item.key];
  discountDraftPercent=Number(item.positionDiscount?.percent||0);
  discountDraftReason=item.positionDiscount?.reason||"";
  el("discountCustomPercent").value=discountDraftPercent||"";
  el("discountReasonNote").value=item.positionDiscount?.note||"";
  prepareDiscountDialog();
  renderDiscountDraft();
  el("discountDialog").showModal();
}
function recordDiscountAudit(operation){const entry={haendlerausweis:haendlerBeleg(),discountId:crypto.randomUUID(),time:new Date().toISOString(),operation,registerId:state.master.registerId,operator:state.master.operatorName,percent:Number(state.discount.percent||0),amount:discountAmount(),reason:state.discount.reason||null,note:state.discount.note||null,keys:Array.isArray(state.discount.keys)?state.discount.keys:[],cartItems:state.cart.map(item=>({id:item.id,name:item.name,qty:item.qty}))};
  kcKettenProtokoll("kc_discount_audit_v020",entry,"discountId",`Rabattprotokoll (${entry.operation})`,2000)}
// KC-KASSE-SONDER (15.12.2026): RABATT im Warenkorb oeffnet dasselbe Sonder-Fenster. Ausnahme:
// mit gescanntem Haendler-Ausweis bleibt es beim Rabattfenster (Prozentsatz aendern/entfernen).
el("discountBtn").onclick=()=>{positionDiscountTargetKey=null;if(state.discount.haendlerausweis||!state.cart.length)return openDiscountDialog();if(!rabattArtFrei("gesamt",openSonder))return;openSonder()};
el("discountDialog").addEventListener("close",()=>{positionDiscountTargetKey=null;el("discountDialog").querySelector(".discount-card")?.classList.remove("position-discount-mode")});
document.querySelectorAll("[data-discount-percent]").forEach(button=>button.onclick=()=>{discountDraftPercent=Number(button.dataset.discountPercent);el("discountCustomPercent").value=String(discountDraftPercent).replace(".",",");renderDiscountDraft()});
// 26.09.2026 (Betreiber: "voreingestellte Werte, die aber geändert werden können"): Empfänger
// waehlen setzt automatisch den vereinbarten Prozentsatz (BEKANNTE/FREUNDE 100/MARKTBESCHICKER 20/
// STAMMGAST 10/REKLAMATION 10/KULANZ 10, SONSTIGES ohne Vorgabe) - bleibt danach ganz normal
// über die Prozent-Knöpfe oder das Ziffernfeld änderbar, wird dadurch nicht gesperrt.
document.querySelectorAll("[data-discount-reason]").forEach(button=>button.onclick=()=>{
  discountDraftReason=discountDraftReason===button.dataset.discountReason?"":button.dataset.discountReason;
  const voreingestellt=button.dataset.discountPreset;
  if(discountDraftReason&&voreingestellt){discountDraftPercent=Number(voreingestellt);el("discountCustomPercent").value=String(discountDraftPercent).replace(".",",")}
  renderDiscountDraft();
});
// Kleines Ziffernfeld-Popup statt der Systemtastatur (Betreiber: "Wenn ich in Zeile klicke
// muss sich ein kleines Ziffernfeld mit Ziffern an aufploppen").
let discountKeypadEingabe="";
function oeffneDiscountKeypad(){
  discountKeypadEingabe=discountDraftPercent?String(discountDraftPercent).replace(".",","):"";
  el("discountMiniKeypad").hidden=false;
}
function schliesseDiscountKeypad(){el("discountMiniKeypad").hidden=true}
el("discountCustomPercent").addEventListener("click",oeffneDiscountKeypad);
el("discountCustomPercent").addEventListener("focus",oeffneDiscountKeypad);
el("discountMiniKeypad").querySelectorAll("[data-key]").forEach(taste=>taste.onclick=()=>{
  const wert=taste.dataset.key;
  if(wert==="back")discountKeypadEingabe=discountKeypadEingabe.slice(0,-1);
  else if(wert===","){if(!discountKeypadEingabe.includes(","))discountKeypadEingabe+=","}
  else if(discountKeypadEingabe.length<5)discountKeypadEingabe+=wert;
  el("discountCustomPercent").value=discountKeypadEingabe;
});
el("discountMiniKeypadOk").onclick=()=>{
  discountDraftPercent=Math.max(0,Math.min(100,Number(discountKeypadEingabe.replace(",","."))||0));
  el("discountCustomPercent").value=discountDraftPercent?String(discountDraftPercent).replace(".",","):"";
  schliesseDiscountKeypad();
  renderDiscountDraft();
};
el("applyDiscountBtn").onclick=()=>{const percent=Number(discountDraftPercent);if(!Number.isFinite(percent)||percent<=0||percent>100)return setSystemHint("Rabatt muss größer als 0 und höchstens 100 Prozent sein","warn");if(positionDiscountTargetKey){const item=state.cart.find(row=>row.key===positionDiscountTargetKey);if(!item)return setSystemHint("Die gewählte Position ist nicht mehr vorhanden","warn");if(!rabattArtFrei("position",()=>{positionDiscountTargetKey=item.key;el("applyDiscountBtn").onclick()}))return;const note=safeText(el("discountReasonNote").value,160);positionDiscountTargetKey=null;el("discountDialog").close();positionsrabattSetzen(item,+percent.toFixed(1),safeText(discountDraftReason,80),note);return}if(!discountDraftKeys.length&&!state.discount.haendlerausweis)return setSystemHint("Mindestens einen Artikel für den Rabatt auswählen","warn");if(!rabattArtFrei("gesamt",()=>el("applyDiscountBtn").onclick()))return;const vorher=state.discount;state.discount={percent:+percent.toFixed(1),reason:safeText(discountDraftReason,80),note:safeText(el("discountReasonNote").value,160),keys:state.discount.haendlerausweis?[]:[...discountDraftKeys],alle:!state.discount.haendlerausweis&&eligibleDiscountItems().every(item=>discountDraftKeys.includes(item.key)),...(state.discount.haendlerausweis?{haendlerausweis:state.discount.haendlerausweis}:{})};if(!state.discount.haendlerausweis&&!(globalDiscountAmount()>0)){state.discount=vorher;gesamtrabattEntfernen();el("discountDialog").close();renderCart();return rabattOhneWirkung(percent)}recordDiscountAudit("apply");el("discountDialog").close();renderCart();setSystemHint(`${state.discount.percent.toLocaleString("de-DE")} % Rabatt · − ${money(globalDiscountAmount())}`,"ok")};
el("clearDiscountBtn").onclick=()=>{if(positionDiscountTargetKey){const item=state.cart.find(row=>row.key===positionDiscountTargetKey);if(item)delete item.positionDiscount;positionDiscountTargetKey=null;el("discountDialog").close();renderCart();setSystemHint("Positionsrabatt entfernt","ok");return}const hadDiscount=globalDiscountAmount()>0;if(hadDiscount)recordDiscountAudit("remove");resetDiscount();el("discountDialog").close();renderCart();setSystemHint("Rabatt entfernt","ok")};
el("exitDiscountModeBtn")?.addEventListener("click",()=>{const hadDiscount=discountAmount()>0;if(hadDiscount)recordDiscountAudit("remove");resetDiscount();renderCart();setSystemHint("Rabattmodus beendet")});

function tipRecords(){
  return kcListeMitNachtrag("kc_tip_records");   // KC-KASSE-SPEICHER-VOLL-SICHTBAR
}
// 09.09.2026 (Betreiber, Pfandrückgabe): "Kunde sagt: kannste behalten als Trinkgeld." - EIN
// Tipp statt Umweg über die Zahlen-Seite. Der Bon wird normal gespeichert (Nachweis, dass das
// Pfandglas zurückgenommen wurde), nur mit einer eigenen Zahlart ("pfand-trinkgeld"), die NICHT
// mit "cash" beginnt - dadurch zaehlt sie im Tagesabschluss nicht als Bargeld (kein Geld hat
// die Kasse verlassen), verringert aber wie jede Auszahlung den Gesamtumsatz - das ist richtig
// so: der Pfandwert war nie echter Verkaufsumsatz. Der Betrag geht stattdessen als Trinkgeld
// an das Team.
async function pfandAlsTrinkgeldVerbuchen(){
  if(!state.cart.length||toCents(total())>=0)return;
  const betrag=+Math.abs(total()).toFixed(2);
  const rec=await completeSale("pfand-trinkgeld",{silent:true,payoutHandledWithoutCash:true});
  if(!rec)return;
  saveTipRecord(betrag,"pfand-behalten",rec.bon,"Pfandrückgabe - Kunde wollte kein Geld zurück");
  if(kcNachtragOffen())return;   // KC-KASSE-SPEICHER-VOLL-SICHTBAR: Fehlermeldung stehen lassen
  // 10.09.2026 (Betreiber: "nach jeder Buchung ein Fenster mit grünem Haken... Pfeile nutzen,
  // rechts für Ausgabe"): statt eines Fensters zum Wegtippen jetzt dieselbe Meldungszeile wie
  // überall - verschwindet von selbst/durch die nächste Buchung, kein Tippen nötig.
  setSystemHint(`${money(betrag)} Trinkgeld verbucht`,"success","aus");
}
// 10.09.2026 (Betreiber: "ein Kunde bringt ein Pfandglas zurück und sagt als Spende für den
// Köcheclub - das ist kein Trinkgeld für Personal, sondern eine Spende an den Club. Muss
// getrennt werden"): fast derselbe Ablauf wie pfandAlsTrinkgeldVerbuchen() oben - EIGENE
// Zahlart ("pfand-spende", ebenfalls kein Bargeld verlassen die Kasse) UND, entscheidend,
// eine KOMPLETT EIGENE, von Trinkgeld getrennte Speicherung (kc_donation_records statt
// kc_tip_records) - eine Spende darf in keiner Auswertung/keinem Dashboard als Trinkgeld
// mitgezählt werden (z.B. Personal-Einkommen).
async function pfandAlsSpendeVerbuchen(){
  if(!state.cart.length||toCents(total())>=0)return;
  const betrag=+Math.abs(total()).toFixed(2);
  const rec=await completeSale("pfand-spende",{silent:true,payoutHandledWithoutCash:true});
  if(!rec)return;
  saveDonationRecord(betrag,"pfand-spende",rec.bon,"Pfandrückgabe - Kunde wollte als Spende für den Verein");
  if(kcNachtragOffen())return;   // KC-KASSE-SPEICHER-VOLL-SICHTBAR
  setSystemHint(`${money(betrag)} Spende verbucht`,"success","aus");
}
// 10.09.2026 (Betreiber: "ein Kunde gibt mir 2 Euro und sagt Trinkgeld, ich klicke auf den
// Trinkgeld-Button, dann muss der Betrag SOFORT gebucht werden, kein Fenster erst"): fast
// derselbe Ablauf wie pfandAlsTrinkgeldVerbuchen() oben, nur fuer den umgekehrten Fall - ein
// normaler Verkauf, bei dem mehr gegeben wurde als noetig, und genau diese Differenz
// (das Ruckgeld) als Trinkgeld behalten werden soll statt es auszuzahlen. Schliesst den Bon
// wie eine normale Barzahlung ab (der Kunde hat ja tatsaechlich diesen Betrag gegeben),
// verbucht aber das Ruckgeld als Trinkgeld statt es dem Kassenbestand als Rueckgeld zu
// entnehmen.
async function wechselgeldAlsTrinkgeldVerbuchen(){
  const due=total();
  if(!state.cart.length||toCents(due)<=0||toCents(state.given)<=toCents(due))return;
  const betrag=+(state.given-due).toFixed(2);
  const rec=await completeSale("cash-trinkgeld",{silent:true,changeTarget:state.given});
  if(!rec)return;
  saveTipRecord(betrag,"wechselgeld-behalten",rec.bon,"Kunde wollte das Wechselgeld als Trinkgeld");
  if(kcNachtragOffen())return;   // KC-KASSE-SPEICHER-VOLL-SICHTBAR
  setSystemHint(`${money(betrag)} Trinkgeld verbucht`,"success","aus");
}
function donationRecords(){
  return kcListeMitNachtrag("kc_donation_records");   // KC-KASSE-SPEICHER-VOLL-SICHTBAR
}
function saveDonationRecord(amount,source,bonNumber=null,note=""){
  const value=Number(amount||0);
  if(value<=0)return null;
  const record={
    id:crypto.randomUUID(),
    time:new Date().toISOString(),
    registerId:state.master.registerId||"KASSE-01",
    registerName:state.master.registerName||"Kasse 1",
    operator:state.master.operatorName||"Hans",
    amount:+value.toFixed(2),
    source,
    bonNumber:bonNumber||null,
    note:note||"",
    training:!!state.master.trainingMode
  };
  if(!kcListeSpeichern("kc_donation_records",record))kcSpeicherVollMelden(`Spende ${money(record.amount)}`);
  return record;
}
function saveTipRecord(amount,source,bonNumber=null,note=""){
  const value=Number(amount||0);
  if(value<=0)return null;
  const record={
    id:crypto.randomUUID(),
    time:new Date().toISOString(),
    registerId:state.master.registerId||"KASSE-01",
    registerName:state.master.registerName||"Kasse 1",
    operator:state.master.operatorName||"Hans",
    amount:+value.toFixed(2),
    source,
    bonNumber:bonNumber||null,
    note:note||"",
    training:!!state.master.trainingMode
  };
  if(!kcListeSpeichern("kc_tip_records",record))kcSpeicherVollMelden(`Trinkgeld ${money(record.amount)}`);
  kcSicherMeldenBeleg("trinkgeld",record);
  return record;
}


function roundTargets(due){
  const values=new Set();
  values.add(Math.ceil(due));
  values.add(Math.ceil(due*2)/2);
  values.add(Math.ceil(due/5)*5);
  values.add(Math.ceil(due/10)*10);
  return [...values].filter(v=>v>due).sort((a,b)=>a-b).slice(0,4);
}
// 10.09.2026 (Betreiber, echter Test: "man weiss nicht ob alles geklappt hat... das Programm
// weiss nicht was ich evtl. an Geld angenommen habe"): zwei Dinge unsichtbar, die es laengst
// gab - was bereits ueber Scheine/Muenzen erfasst wurde (state.given), und wie sich das auf
// Trinkgeld/Ruckgeld aufteilt. Beides jetzt VOR dem Bestaetigen im Fenster sichtbar, nicht
// erst danach erraten muessen.
function openRoundUp(){
  const due=total();if(due<=0)return setSystemHint("Kein offener Bon","warn");
  el("roundUpDue").textContent=money(due);
  const bereits=state.given>0?state.given:0;
  const gegebenFeld=el("roundUpGegeben");
  gegebenFeld.hidden=!bereits;
  gegebenFeld.textContent=bereits?`Bereits über Scheine/Münzen erfasst: ${money(bereits)}`:"";
  el("roundUpChoices").innerHTML=roundTargets(due).map(v=>{
    const empfangen=bereits>0?bereits:v,trinkgeld=Math.max(0,v-due),ruckgeld=Math.max(0,empfangen-v);
    const zeile=ruckgeld>0?`Trinkgeld ${money(trinkgeld)} · Rückgeld ${money(ruckgeld)}`:`Trinkgeld ${money(trinkgeld)}`;
    return `<button type="button" data-target="${v}"><b>${money(v)}</b><small>${zeile}</small></button>`;
  }).join("");
  el("roundUpChoices").querySelectorAll("button").forEach(b=>b.onclick=()=>applyRoundUp(Number(b.dataset.target)));
  el("roundUpCustom").value="";
  el("roundUpDialog").showModal();
}
async function applyRoundUp(target){
  // KC-AUFRUNDEN-NUR-ZAHL (r182, zwölfte Prüfung): Ein Zielbetrag, der keine Zahl ist, lief durch (Trinkgeld „keine Zahl“ wäre verbucht worden).
  // Über die Knöpfe kam das nicht vor; jetzt wird es wie ein zu kleiner Betrag abgelehnt.
  if(!Number.isFinite(Number(target)))return setSystemHint("Zielbetrag muss höher sein","warn");
  target=Math.round(Number(target)*100)/100;
  const due=total(),tip=Math.max(0,Number(target)-due);
  if(!(tip>0))return setSystemHint("Zielbetrag muss höher sein","warn");
  const received=state.given>0?state.given:Number(target);
  if(received<Number(target))return setSystemHint(`Für ${money(target)} fehlen noch ${money(Number(target)-received)}`,"warn");
  const change=Math.max(0,received-Number(target));
  state.given=received;
  const rec=await completeSale("cash-roundup",{silent:true,changeTarget:Number(target)});
  if(!rec)return;
  saveTipRecord(tip,"aufrunden",rec.bon,`Aufgerundet auf ${money(target)}`);
  el("roundUpDialog").close();
  if(kcNachtragOffen())return;   // KC-KASSE-SPEICHER-VOLL-SICHTBAR
  // 10.09.2026: dieselbe kurze, von-selbst-verschwindende Meldungszeile wie bei den anderen
  // Buchungen, statt eines Fensters zum Wegtippen.
  setSystemHint(`${money(tip)} Trinkgeld verbucht${change>0?` · ${money(change)} Rückgeld`:""}`,"success","aus");
}


function renderCashSoundButton(){
  const button=el("cashSoundBtn");if(!button)return;
  const enabled=window.KCSoundCore?.isEnabled?.()!==false;
  button.classList.toggle("active",enabled);button.classList.toggle("muted",!enabled);
  button.setAttribute("aria-pressed",String(enabled));
  button.setAttribute("aria-label",enabled?"Kassenton eingeschaltet":"Kassenton ausgeschaltet");
  button.title=enabled?"Kassenton ausschalten":"Kassenton einschalten";
  button.innerHTML=`<span aria-hidden="true">${enabled?"🔊":"🔇"}</span>`;
}
function toggleCashSound(){
  if(!window.KCSoundCore)return setSystemHint("SoundCore ist nicht geladen","warn");
  window.KCSoundCore.unlock?.();const enabled=window.KCSoundCore.toggle();renderCashSoundButton();
  if(enabled){window.KCSoundCore.playCashRegister?.();setSystemHint("Kassenton eingeschaltet")}else setSystemHint("Kassenton ausgeschaltet");
}
function playCompletedSaleSound(){
  try{window.KCSoundCore?.playCashRegister?.()}catch(err){console.warn("Kassenton übersprungen",err)}
}

function canonicalTransaction(row){const copy=cloneData(row);delete copy.recordHash;return JSON.stringify(copy)}
// KC-KASSE-GRUENER-HAKEN (10.12.2026, Betreiber): Ist der Kassenton (Lautsprecher-Knopf 🔊) aus,
// fehlt am Stand die hoerbare Bestaetigung, dass der Verkauf durch ist. Dann erscheint nach jedem
// gespeicherten Verkauf kurz ein grosser gruener Haken. Ist der Ton an, bleibt alles wie bisher.
// Einschalten/Ausschalten und Einblendezeit: Mehr -> "✅ Grüner Haken". Rein lokal am Tablet,
// keine Auswirkung auf Buchung, Bon oder Abschluss. Der Haken faengt keine Beruehrung ab.
const KC_HAKEN_SCHLUESSEL="kc_gruener_haken_v1";
const KC_HAKEN_ZEITEN=[0.5,1,1.5,2,3,5];
const KC_HAKEN_STANDARD={an:true,sekunden:1.5};
function kcHakenEinstellungen(){
  try{
    const roh=JSON.parse(localStorage.getItem(KC_HAKEN_SCHLUESSEL)||"{}")||{};
    const sekunden=KC_HAKEN_ZEITEN.includes(Number(roh.sekunden))?Number(roh.sekunden):KC_HAKEN_STANDARD.sekunden;
    return {an:roh.an!==false,sekunden};
  }catch(_){return {...KC_HAKEN_STANDARD}}
}
function kcHakenSpeichern(patch){
  const neu={...kcHakenEinstellungen(),...patch};
  try{localStorage.setItem(KC_HAKEN_SCHLUESSEL,JSON.stringify(neu))}catch(_){}
  return neu;
}
function kcKassentonIstAus(){
  const ton=window.KCSoundCore;
  if(!ton)return false;
  if(ton.isEnabled?.()===false)return true;
  const lautstaerke=Number(ton.read?.().volume);
  return Number.isFinite(lautstaerke)&&lautstaerke<=0;
}
let kcHakenTimer=null;
function kcHakenElement(){
  let node=document.getElementById("kcGruenerHaken");
  if(node)return node;
  if(!document.getElementById("kcGruenerHakenStil")){
    const stil=document.createElement("style");stil.id="kcGruenerHakenStil";
    stil.textContent=`#kcGruenerHaken{position:fixed;top:0;right:0;bottom:0;left:0;margin:auto;width:min(62vmin,420px);height:min(62vmin,420px);border:0;padding:0;background:transparent;display:none;align-items:center;justify-content:center;pointer-events:none;z-index:2147483000;overflow:visible}
#kcGruenerHaken.sichtbar{display:flex}
#kcGruenerHaken .kc-haken-kreis{width:100%;height:100%;border-radius:50%;background:#16a34a;box-shadow:0 0 0 12px rgba(22,163,74,.25),0 18px 50px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;animation:kcHakenRein .18s ease-out}
#kcGruenerHaken svg{width:62%;height:62%}
#kcGruenerHaken.weg .kc-haken-kreis{opacity:0;transform:scale(.9);transition:opacity .25s,transform .25s}
@keyframes kcHakenRein{from{transform:scale(.6);opacity:0}to{transform:scale(1);opacity:1}}`;
    document.head.appendChild(stil);
  }
  node=document.createElement("div");
  node.id="kcGruenerHaken";node.setAttribute("role","status");node.setAttribute("aria-label","Verkauf erfolgreich");
  if("popover" in node)node.setAttribute("popover","manual");
  node.innerHTML=`<div class="kc-haken-kreis"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M22 53 L42 72 L79 31" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  document.body.appendChild(node);
  return node;
}
function kcHakenAnzeigen(sekunden,was=""){
  const node=kcHakenElement();
  node.setAttribute("aria-label",was?`${was} gespeichert`:"Verkauf erfolgreich");
  clearTimeout(kcHakenTimer);
  node.classList.remove("weg");node.classList.add("sichtbar");
  // Ueber Meldungsfenster legen: die liegen in der obersten Ebene, ein Popover kommt danach darueber.
  try{if(node.hidePopover&&node.matches(":popover-open"))node.hidePopover();node.showPopover?.()}catch(_){}
  const ms=Math.max(300,Math.round(Number(sekunden||1.5)*1000));
  kcHakenTimer=setTimeout(()=>{
    node.classList.add("weg");
    kcHakenTimer=setTimeout(()=>{node.classList.remove("sichtbar","weg");try{node.hidePopover?.()}catch(_){}},260);
  },ms);
}
// KC-KASSE-GRUENER-HAKEN-UEBERALL (10.12.2026, Betreiber: "Mach, dass der grüne Haken auch bei Trinkgeld usw.
// kommt, wo bisher keine Meldung kommt"): Trinkgeld (Fenster und direkt), Entnahme/Auszahlung und Reklamation
// zeigten nur die kleine Meldungszeile. Diese Buchungen haben auch keinen Kassenton - darum erscheint der Haken
// dort IMMER (solange er eingeschaltet ist), nicht nur bei ausgeschaltetem Ton. Verkaeufe: unveraendert.
// KC-RUECKGELD-SICHTBAR (19.12.2026): großes, nicht zu übersehendes Rückgeld-Feld nach dem Verkauf. Es blockiert nichts
// (keine Bedienung nötig) und verschwindet nach 8 Sekunden oder sobald der nächste Artikel getippt wird.
let kcRueckgeldTimer=null;
function kcRueckgeldAus(){clearTimeout(kcRueckgeldTimer);document.getElementById("kcRueckgeld")?.remove()}
function kcRueckgeldZeigen(betrag){
  kcRueckgeldAus();
  const n=document.createElement("div");n.id="kcRueckgeld";n.setAttribute("role","status");
  n.style.cssText="position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99990;pointer-events:none;background:#14532d;color:#fff;border:4px solid #bbf7d0;border-radius:16px;padding:10px 28px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35);font-weight:900;line-height:1.1";
  n.innerHTML=`<div style="font-size:18px;letter-spacing:.08em">RÜCKGELD</div><div style="font-size:44px">${escapeHtml(money(betrag))}</div>`;
  document.body.appendChild(n);
  kcRueckgeldTimer=setTimeout(kcRueckgeldAus,8000);
}
function kcGruenerHakenZeigen(was=""){
  const einstellung=kcHakenEinstellungen();
  if(!einstellung.an||(!was&&!kcKassentonIstAus()))return false;
  // Erst nach dem Meldungsfenster des Verkaufs einblenden, damit der Haken obenauf liegt.
  setTimeout(()=>{try{kcHakenAnzeigen(einstellung.sekunden,was)}catch(err){console.warn("Grüner Haken",err)}},0);
  return true;
}
function kcGruenerHakenEinstellungenOeffnen(){
  let dialog=document.getElementById("kcHakenDialog");
  if(!dialog){
    dialog=document.createElement("dialog");dialog.id="kcHakenDialog";
    dialog.innerHTML=`<form method="dialog" class="dialog-card">
      <button type="button" class="dialog-close-x" data-haken="zu" aria-label="Schließen" title="Schließen">×</button>
      <h2>✅ Grüner Haken nach dem Verkauf</h2>
      <p>Nach einem <strong>Verkauf</strong> erscheint er, wenn der Kassenton (🔊) <strong>aus</strong> ist – als stille Bestätigung. Bei <strong>Trinkgeld, Entnahme und Reklamation</strong> (dort gibt es keinen Kassenton) erscheint er immer.</p>
      <p id="kcHakenTonStand" style="font-weight:700"></p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin:10px 0">
        <button type="button" data-haken="an" style="min-height:52px;padding:0 18px;border-radius:7px;font-weight:900">Haken EIN</button>
        <button type="button" data-haken="aus" style="min-height:52px;padding:0 18px;border-radius:7px;font-weight:900">Haken AUS</button>
      </div>
      <p style="margin:12px 0 6px;font-weight:700">Einblendezeit</p>
      <div id="kcHakenZeiten" style="display:flex;gap:8px;flex-wrap:wrap">${KC_HAKEN_ZEITEN.map(s=>`<button type="button" data-sekunden="${s}" style="min-height:52px;min-width:70px;border-radius:7px;font-weight:900">${String(s).replace(".",",")} s</button>`).join("")}</div>
      <div class="dialog-actions" style="margin-top:16px">
        <button type="button" data-haken="probe">Vorschau zeigen</button>
        <button value="close" class="primary-action">Fertig</button>
      </div>
    </form>`;
    document.body.appendChild(dialog);
    dialog.addEventListener("click",ereignis=>{
      const knopf=ereignis.target.closest("button");if(!knopf)return;
      if(knopf.dataset.haken==="zu")return dialog.close();
      if(knopf.dataset.haken==="an")kcHakenSpeichern({an:true});
      if(knopf.dataset.haken==="aus")kcHakenSpeichern({an:false});
      if(knopf.dataset.sekunden)kcHakenSpeichern({sekunden:Number(knopf.dataset.sekunden)});
      if(knopf.dataset.haken==="probe")kcHakenAnzeigen(kcHakenEinstellungen().sekunden);
      kcHakenDialogZeichnen();
    });
  }
  kcHakenDialogZeichnen();
  dialog.showModal();
}
function kcHakenKnopfBeschriften(){
  const knopf=document.querySelector('.more-grid button[data-action="haken"]');
  if(knopf)knopf.textContent=kcHakenEinstellungen().an?"✅ Grüner Haken: an":"✅ Grüner Haken: aus";
}
function kcHakenDialogZeichnen(){
  kcHakenKnopfBeschriften();
  const dialog=document.getElementById("kcHakenDialog");if(!dialog)return;
  const e=kcHakenEinstellungen();
  const farbe=(aktiv)=>aktiv?"background:#16a34a;color:#fff":"background:#e7e9ec;color:#111";
  dialog.querySelectorAll("[data-haken='an'],[data-haken='aus']").forEach(b=>{
    const aktiv=(b.dataset.haken==="an")===e.an;b.setAttribute("aria-pressed",String(aktiv));
    b.style.cssText=b.style.cssText.replace(/background:[^;]*;?|color:[^;]*;?/g,"")+";"+farbe(aktiv);
  });
  dialog.querySelectorAll("[data-sekunden]").forEach(b=>{
    const aktiv=Number(b.dataset.sekunden)===e.sekunden;b.setAttribute("aria-pressed",String(aktiv));
    b.style.cssText=b.style.cssText.replace(/background:[^;]*;?|color:[^;]*;?/g,"")+";"+farbe(aktiv);
  });
  const stand=dialog.querySelector("#kcHakenTonStand");
  if(stand)stand.textContent=!e.an?"Der Haken ist ausgeschaltet.":kcKassentonIstAus()?"Kassenton ist gerade AUS → der Haken erscheint nach jedem Verkauf.":"Kassenton ist gerade AN → nach Verkäufen kein Haken (der Ton bestätigt), bei Trinkgeld, Entnahme und Reklamation schon.";
}
// KC-KASSE-MEHR-EINSTELLUNGEN: dieselbe Einstellung wie "Artikel nebeneinander" in den geschuetzten Einstellungen,
// damit Mitglieder sie unter MEHR > Einstellungen selbst umstellen koennen. Wirkt sofort.
window.KCArtikelSpalten=Object.freeze({
  wert(){const w=String(state.master.articleColumns||"3");return ["3","4","auto"].includes(w)?w:"3"},
  setze(w){w=String(w);if(!["3","4","auto"].includes(w))return false;state.master.articleColumns=w;saveMaster();renderProducts();return true}
});
window.KCGruenerHaken=Object.freeze({einstellungen:kcHakenEinstellungen,speichern:kcHakenSpeichern,zeigen:kcGruenerHakenZeigen,oeffnen:kcGruenerHakenEinstellungenOeffnen});
async function completeSale(method,{type="sale",silent=false,changeTarget=null,directSettlement=false,payoutHandledWithoutCash=false,helperGroup=null,voucherCode=null}={}){
  if(state.saleInProgress)return false;
  if(!state.cart.length)return keinBonMeldung();
  if(!haendlerNochGueltig())return false;
  {const gsFehler=kcGutscheinZeilenPruefen(type);if(gsFehler){showMessage("Gutschein","!",gsFehler);return}}
  state.saleInProgress=true;
  document.body.classList.add("sale-in-progress");el("app")?.setAttribute("aria-busy","true");
  try{
    if(!await _txHydrated)throw new Error("Umsatzspeicher nicht bereit. Bitte den Betreiber informieren.");
    // KC-KASSE-EIN-FENSTER: ist dieselbe Kasse in einem anderen Fenster offen, bucht dieses Fenster nichts (sonst doppelte Bonnummer).
    if(window.KCKasseFenster?.gesperrt?.())throw new Error("Diese Kasse ist in einem anderen Fenster geöffnet. Bitte dort weiterarbeiten oder hier „Hier weiterarbeiten“ wählen.");
    // KC-REKLAMATION-VOR-DEM-BUCHEN (r178, Prüfung 9, K1): Erstattungszeilen mit Bon-Bezug gelten nur, wenn der Original-Bon nicht
    // inzwischen storniert und die Menge noch offen ist. Sonst Klartext, nichts wird gebucht, der Warenkorb bleibt.
    // KC-REKLAMATION-ANDERE-KASSE (r197): vorher den Kassen-PC fragen (nur wenn Erstattungen mit Bon-Bezug im Bon stehen).
    {const f=state.cart.some(z=>z?.refund&&z.complaint?.bonTransactionId)&&await window.KCReklamationFremd?.vorDemBuchen(state.cart);if(f){showMessage("Reklamation","!",f);return false}}
    {const rekFehler=kcReklamationImBonPruefen();if(rekFehler){showMessage("Reklamation","!",rekFehler);return false}}
    const training=!!state.master.trainingMode,endTime=new Date().toISOString();
    const trainingCounter=Number(localStorage.getItem("kc_training_next_bon_v018")||1);
    const current=training?`T-${String(trainingCounter).padStart(6,"0")}`:bonText();
    const grossDue=+grossTotal().toFixed(2),globalDiscountValue=+globalDiscountAmount().toFixed(2),positionDiscountValue=+totalPositionDiscountAmount().toFixed(2),discountValue=+(globalDiscountValue+positionDiscountValue).toFixed(2),due=+total().toFixed(2),unbar=method==="account-charge"||method==="voucher",given=(type==="personal"||type==="helfer"||unbar)?0:+state.given.toFixed(2),settlementTarget=changeTarget!==null&&Number.isFinite(Number(changeTarget))?Number(changeTarget):due,isPayout=toCents(due)<0,payout=isPayout&&!payoutHandledWithoutCash?+Math.abs(due).toFixed(2):0,change=type==="personal"||type==="helfer"||payoutHandledWithoutCash||unbar?0:(isPayout?payout:+Math.max(0,given-settlementTarget).toFixed(2));
    const txStart=training?readTrainingTransactions():readTransactions();   // KC-F-M5: Stand vor dem Warten merken
    const rows=[...txStart],previousHash=rows[rows.length-1]?.recordHash||null;
    const items=state.cart.map(item=>kcMitSteuersatz({...cloneData(item),unitTotal:+(lineUnit(item)+(state.master.depositRule==="automatic"?item.deposits.reduce((sum,d)=>sum+Number(d.price||0),0):0)).toFixed(2),lineTotal:+((lineUnit(item)+(state.master.depositRule==="automatic"?item.deposits.reduce((sum,d)=>sum+Number(d.price||0),0):0))*item.qty).toFixed(2)}));
    // KC-REKLAMATION-PROTOKOLL-MIT-BON: das vorgemerkte Reklamationsprotokoll gehört nicht in den Bon, es wird nach dem Speichern geschrieben.
    const rekProtokolle=[];items.forEach(i=>{if(i.complaint?.protokoll){rekProtokolle.push(i.complaint.protokoll);delete i.complaint.protokoll}});
    if(globalDiscountValue>0)items.push({id:"DISCOUNT",name:`Rabatt ${Number(state.discount.percent).toLocaleString("de-DE")} %${state.discount.reason?` · ${state.discount.reason}`:""}${state.discount.haendlerausweis?` · Händler-Ausweis Nr. ${state.discount.haendlerausweis.nr}`:""}`,category:"Rabatt",price:-globalDiscountValue,qty:1,unitTotal:-globalDiscountValue,lineTotal:-globalDiscountValue,discountLine:true,/* KC-RABATT-STEUERBEZUG (r173, Prüfung 7): der Bon-Rabatt mindert nur die Zeilen, auf die er gerechnet wurde – vorher wurde er bei der MwSt auf ALLE Zeilen verteilt */sourceItemKeys:discountBaseKeys()});
    state.cart.filter(item=>item.positionDiscount?.percent).forEach(item=>{const value=+positionDiscountAmount(item).toFixed(2);if(value>0)items.push({id:`POSITION-DISCOUNT-${item.id}`,name:`Positionsrabatt ${Number(item.positionDiscount.percent).toLocaleString("de-DE")} % · ${item.name}`,category:"Positionsrabatt",price:-value,qty:1,unitTotal:-value,lineTotal:-value,discountLine:true,sourceItemKey:item.key,reason:item.positionDiscount.reason||null,note:item.positionDiscount.note||null})});
    const rec={transactionId:crypto.randomUUID(),formatVersion:6,bon:current,bonNumber:current,startTime:state.cartStartedAt||endTime,time:endTime,endTime,registerId:state.master.registerId,registerName:state.master.registerName,operator:state.master.operatorName,kasseBuild:KC_BON_BUILD,type,training,method,payment:method,...(helperGroup?{helperGroup}:{}),...(method==="voucher"&&voucherCode?{voucherCode:String(voucherCode).slice(0,40)}:{}),grossDue,grossDueCents:toCents(grossDue),discount:{haendlerausweis:haendlerBeleg(),percent:Number(state.discount.percent||0),amount:discountValue,amountCents:toCents(discountValue),globalAmount:globalDiscountValue,positionAmount:positionDiscountValue,base:discountBase(),reason:state.discount.reason||null,note:state.discount.note||null,keys:Array.isArray(state.discount.keys)?state.discount.keys:[],positions:state.cart.filter(item=>item.positionDiscount?.percent).map(item=>({key:item.key,id:item.id,name:item.name,percent:Number(item.positionDiscount.percent),amount:positionDiscountAmount(item),reason:item.positionDiscount.reason||null}))},due,total:due,dueCents:toCents(due),given,givenCents:toCents(given),settlementTarget:+settlementTarget.toFixed(2),isPayout,payout,payoutCents:toCents(payout),change,changeCents:toCents(change),depositRule:state.master.depositRule,items,...kcReklamationBezugAmBon(items),previousHash};
    {const gs=items.filter(i=>i.voucherCredit);if(gs.length)rec.voucherPayments=gs.map(i=>({code:i.voucherCredit.code,amount:+(-Number(i.lineTotal||0)).toFixed(2)}))}
    rec.recordHash=await sha256Hex(canonicalTransaction(rec));rows.push(rec);
    // Erst die lokale, dauerhafte Speicherung bestätigen. Kein Warten auf Netz/Manager.
    if(!window.KCTransactionStore)throw new Error("Dauerhafter Umsatzspeicher fehlt");
    window.KCBonRetten?.buchungBeginnt(rec.transactionId);   // KC-KASSE-BON-RETTEN: ein gebuchter Bon kommt nach einem Absturz nie zurück
    await window.KCTransactionStore.replaceAll(training?window.KCTransactionStore.STORE_TRAINING:window.KCTransactionStore.STORE_SALES,rows,{verbindlich:true});
    // KC-F-M5 (22.12.2026, Prüfung fünf): kam während des Wartens (Prüfsumme, verbindliches Speichern) etwas dazu – das Nachladen
    // nach der PIN –, wird zusammengeführt statt überschrieben, wie beim Storno (r142) und bei der Reklamation (r143). Vorher fehlten
    // die nachgeladenen Bons bis zum Neuladen in X-Bericht und Abschluss.
    {const aktuell=training?_trainingTxCache:_txCache,T=window.KCTransactionStore;
     if(aktuell===txStart){if(training)_trainingTxCache=rows;else _txCache=rows}
     else saveTransactions(T.inBuchungsreihenfolge(T.mergeRows(rows,aktuell)),training)}
    // Gutschein-Teilzahlung: Guthaben erst jetzt abziehen, wo der Bon sicher gespeichert ist.
    // Trainingsbons verbrauchen kein echtes Guthaben.
    // 08.10.2026 (Gesamtpruefung): ab hier ist der Bon gespeichert. Jeder weitere Schritt ist einzeln
    // abgesichert - wirft einer (Speicher voll, Ton, Meldung ...), bleibt sonst der Warenkorb voll und
    // derselbe Bon koennte ein zweites Mal abgerechnet werden.
    const sicher=(f,was)=>{try{f()}catch(err){console.error(`Nach dem Speichern von Bon ${current}: ${was}`,err)}};
    let bonNummerNachtrag=false;
    // KC-GUTSCHEIN-SPEICHER-VOLL (r142, G4): bei vollem Speicher blieb der alte Saldo stehen (nur console.warn) - der Gutschein war
    // doppelt einloesbar. Jetzt wiederholbarer Nachtrag-Schritt (Einloesungs-id aus Bon und Code) mit sichtbarer Meldung.
    sicher(()=>{if(!training&&rec.voucherPayments&&window.KCGutschein)rec.voucherPayments.forEach(v=>{const angaben={bon:current,id:`${rec.transactionId}:${v.code}`};
      if(!kcNachtragSchritt(`Gutschein ${v.code} Bon ${current}`,()=>{const r=window.KCGutschein.einloesen(v.code,v.amount,angaben);if(r.nichtGespeichert)throw new Error(r.grund);if(!r.ok)console.warn("Gutschein",v.code,r.grund)},rec.transactionId))kcSpeicherVollMelden(`Bon ${current} ist gebucht. Abzug vom Gutschein ${v.code}`)});},"Gutschein")
    // KC Sync Live-Monitor: rein zur Anzeige im PC Manager, kein Archiv, keine Auswirkung auf
    // die Buchung selbst (siehe kc-sync-live-event.js für die Begründung). NICHT awaited.
    sicher(()=>{if(!training&&window.KCSyncLiveEvent)window.KCSyncLiveEvent.send("sale",{registerId:rec.registerId,registerName:rec.registerName,operator:rec.operator,bon:rec.bon,type:rec.type,method:rec.method,due:rec.due,given:rec.given,change:rec.change,isPayout:rec.isPayout,payout:rec.payout,itemCount:rec.items.filter(i=>!i.discountLine).length,time:rec.time});},"Live-Monitor")
    // BISHER FEHLENDE Brücke zum zuverlässigen KC-Sync-Kanal (Outbox mit Wiederholung/
    // Duplikatschutz) - das war die eigentliche Lücke, die dazu führte, dass die Aktivitäts-LED
    // bei echten Verkäufen nie reagierte. Ebenfalls NICHT awaited, aber anders als der
    // Live-Monitor-Kanal mit echter Wiederholungslogik bei Fehlschlag (siehe kc-sync-live-event.js).
    sicher(()=>{if(!training)kcSicherMelden(rec)},"Nachreichen");
    sicher(()=>kcReklamationProtokollSchreiben(rekProtokolle,rec),"Reklamationsprotokoll");
    sicher(()=>playCompletedSaleSound(),"Ton");
    sicher(()=>kcGruenerHakenZeigen(),"Grüner Haken");
    if(training)sicher(()=>localStorage.setItem("kc_training_next_bon_v018",String(trainingCounter+1)),"Trainingsnummer");else{state.master.nextBon++;bonNummerNachtrag=!kcNachtragSchritt("Bonnummer",()=>saveMaster())}   // KC-KASSE-STORNO-SPEICHER-VOLL (r140, E3): nicht mehr still
    resetDiscount();state.cart=[];state.cartStartedAt=null;state.lastAdded=null;state.selectedCartKey=null;state.given=0;state.cashSelections=[];state.keypadBuffer="";quantityUndoStack.length=0;updateQuantityUndoButton();if(state.master.requireOperatorConfirmation===true)state.operatorConfirmedForSale=false;
    try{
    // Vergroesserte Zahlabwicklung sofort wieder zu - niemand soll etwas schliessen muessen.
    kcLetzterVerkaufMs=Date.now();
    document.dispatchEvent(new CustomEvent("kc:sale-completed"));
    renderHeader();renderCart();
    setCartNotice("Einkaufswagen abgerechnet","success");
    if(directSettlement)showDirectSettlementNotice();
    notify("success","Einkaufswagen abgerechnet","sale-complete",7000);
    // KC-RUECKGELD-SICHTBAR (19.12.2026, zweite Prüfung Paket 3): Rückgeld wird nach dem Verkauf immer genannt – nicht nur,
    // wenn „Rückgeldablauf verpflichtend“ eingeschaltet ist. Ohne Rückgeld bleibt es beim Haken.
    const rueckgeldZeigen=!isPayout&&toCents(Number(change||0))>0;
    if(rueckgeldZeigen){try{kcRueckgeldZeigen(change)}catch(err){console.warn("Rückgeld-Anzeige",err)}}
    if(silent)setSystemHint(rueckgeldZeigen?`RÜCKGELD ${money(change)} · ${training?"Training":"Verkauf"} abgeschlossen`:`${training?"Training":"Verkauf"} abgeschlossen · bereit für den nächsten Verkauf`);
    else if(type==="personal")showMessageAuto("Personalverbrauch",money(due),`${training?"Trainingsvorgang":"Vorgang"} ${current} wurde protokolliert.`);
    else if(type==="helfer")showMessageAuto("Helfer-Verpflegung",money(due),`${training?"Trainingsvorgang":"Vorgang"} ${current} für ${helperGroup||"Helfer"} wurde protokolliert.`);
    else if(isPayout){showMessage(training?"Training abgeschlossen – Auszahlung":"Auszahlung",money(payout),`${training?"Trainingsbon":"Bon"} ${current} gespeichert. Betrag an den Kunden auszahlen.`,"auszahlung");setSystemHint(`AUSZAHLEN: ${money(payout)} an den Kunden · Bon ${current}`,"error");}
    else if(state.master.requireChangeFlow===true||rueckgeldZeigen)showMessageAuto(training?"Training abgeschlossen":"Rückgeld",money(change),`${training?"Trainingsbon":"Bon"} ${current} gespeichert.`);
    else showMessageAuto(training?"Training abgeschlossen":"Verkauf abgeschlossen","✓",`${training?"Trainingsbon":"Bon"} ${current} gespeichert.`);
    // Bondruck nach dem Verkauf.
    // BEFUND: in den Vorgaben stand receipt.autoPrint - die Einstellung wurde aber NIRGENDS
    // ausgewertet. Ein toter Schalter: wer ihn umlegte, änderte nichts.
    // Jetzt drei klare Möglichkeiten (immer / nach jedem Bon fragen / nie). Trainingsbons
    // werden nie gedruckt - sonst landet Papier im Korb, das keinen Vorgang belegt.
    if(!silent&&!training)kcBonDruckAnbieten(current);
    // TSE-Relay (Entwicklung/experimentell, kc-tse-relay.js): erst NACH dem vollständigen
    // Abschluss, nicht awaited, nur bei eingeschaltetem Schalter - sonst passiert hier nichts.
    // Die Signatur landet in einer eigenen Liste, NICHT am Bon (recordHash bleibt gültig).
    if(!training&&state.master.tseEntwicklungAktiv===true){try{window.KCTseRelay?.signiereVorgang(rec)}catch(err){console.warn("TSE-Relay",err)}}
    // Digitaler Bon (26.09.2026, Standard AUS). Abgesichert: ein Fehler beim QR-Code darf den
    // bereits gespeicherten Verkauf nicht nachtraeglich als fehlgeschlagen melden.
    if(!training&&state.master.digitalBonEnabled===true){try{zeigeDigitalenBon(rec)}catch(err){console.warn("Digitaler Bon",err)}}
    }catch(err){console.error(`Anzeige nach Bon ${current}`,err);notify("warning",`Bon ${current} ist gespeichert – Anzeige wurde neu aufgebaut`,"sale-after-error",6000);try{renderHeader();renderCart()}catch(e){}}
    if(bonNummerNachtrag)kcSpeicherVollMelden(`Bon ${current} ist gebucht, die nächste Bonnummer ist aber`);
    return rec;
  }catch(err){
    console.error("Verkauf nicht gespeichert",err);
    showMessage("Nicht gebucht","!","Der Bon wurde nicht abgeschlossen. Warenkorb bleibt erhalten. Bitte erneut versuchen; bei erneutem Fehler den Betreiber informieren.");
    return false;
  }finally{state.saleInProgress=false;document.body.classList.remove("sale-in-progress");el("app")?.removeAttribute("aria-busy");if(kcTrainingEndetJetzt())applyModes()}
}

// Fragt oder druckt, je nach Einstellung. Bewusst NACH der Abschlussmeldung, damit der
// Bediener zuerst das Rückgeld sieht - das ist im Verkauf das Wichtigere.
// KC-MWST-PAKET: MwSt auf dem Bon - "peritem" (Kennbuchstabe an jeder Zeile + MwSt-Block, Standard), "block" (nur MwSt-Block)
// oder "none" (ohne). Einstellbar an der Kasse und in der Bonvorlage des PC-Managers.
function kcBonMwstModus(){const v=(state.master.receipt||{}).vat;return v==="none"||v==="block"?v:"peritem"}   // "summary" (alter Wert, bewirkte bis r129 nichts) = Standard
function kcBonDruckModus(){
  const r=state.master.receipt||{};
  if(r.printMode)return r.printMode;                 // neue Einstellung
  return r.autoPrint===false?"nie":"fragen";         // alte Einstellung sinngemäß übernehmen
}
function kcBonDruckAnbieten(bonNummer){
  const modus=kcBonDruckModus();
  if(modus==="nie"||(state.master.rushMode&&modus==="fragen"))return;
  // KC-KASSE-BON-PFLICHTANGABEN (r170): mit eingeschalteter TSE kurz auf die Signatur warten (höchstens 2,3 s), damit sie auf dem Bon steht.
  if(modus==="immer"){const T=window.KCTseRelay,id=allTransactions().at(-1)?.transactionId,drucken=()=>printBonByNumber(bonNummer);setTimeout(()=>{T?.warteAufSignatur?T.warteAufSignatur(id).then(drucken,drucken):drucken()},350);return;}
  // "fragen": kleine Rückfrage, die den Verkauf nicht aufhält - sie lässt sich mit einem
  // Fingertipp beantworten und verschwindet nach 12 Sekunden von selbst mit "nein".
  const alt=document.getElementById("kcBonFrage");if(alt)alt.remove();
  const box=document.createElement("div");
  box.id="kcBonFrage";box.className="kc-bon-frage";
  box.innerHTML=`<strong>Bon ${bonNummer} drucken?</strong>
    <div><button type="button" data-ja>Ja, drucken</button><button type="button" data-nein>Nein</button></div>`;
  document.body.appendChild(box);
  const weg=()=>{clearTimeout(uhr);box.remove()};
  box.querySelector("[data-ja]").onclick=()=>{weg();printBonByNumber(bonNummer)};
  box.querySelector("[data-nein]").onclick=weg;
  const uhr=setTimeout(weg,12000);
}
// 26.09.2026 (Betreiber: "wäre schon mal hilfreich wenn wir es könnten, und die Funktion sich
// abschalten lässt" - ab 2028 darf der Beleg digital statt auf Papier bereitgestellt werden, aber
// ausdrücklich OHNE den Verkaufsablauf zu verlangsamen: kein Pflicht-Scan, kein Warten, rein
// abschaltbares Angebot). Klartext-Inhalt des Bons für den QR-Code - eigenständig, nicht die
// HTML-Druckvorlage, weil ein QR-Code mit möglichst wenig Zeichen auskommen soll.
function digitalBonText(rec){
  const anschrift=kcBonAnschrift(),beginn=kcBonBeginn(rec);
  const zeilen=[...(anschrift.length?[state.master.clubName||"",...anschrift]:[]),rec.registerName||state.master.clubName||"",`Bon ${rec.bon}`,new Date(rec.time).toLocaleString("de-DE"),...(beginn?[`Beginn ${beginn}`]:[])];
  // KC-KASSE-BON-PFAND (26.11.2026): wie der gedruckte Bon – Artikelpreis, darunter das Pfand, unten Waren/Pfand; geht die Aufteilung
  // nicht genau auf, wie bisher eine Zeile je Artikel
  const cent=v=>Math.round(Number(v||0)*100),z=[];let waren=0,pfand=0;
  for(const i of rec.items.filter(x=>!x.discountLine)){const qty=Number(i.qty||0),line=cent(i.lineTotal),teile=(Array.isArray(i.deposits)?i.deposits:[]).filter(d=>cent(d?.price));
    const pj=teile.reduce((s,d)=>s+cent(d.price),0)*qty;
    if(String(i.category||"")==="Pfand"&&!teile.length){pfand+=line;z.push(`${qty}x ${i.name} ${money(line/100)}`);continue;}
    waren+=line-pj;pfand+=pj;z.push(`${qty}x ${i.name} ${money((line-pj)/100)}`);teile.forEach(d=>z.push(`   + ${d.name||"Pfand"}${qty>1?` ${qty} x ${money(cent(d.price)/100)}`:""} ${money(cent(d.price)*qty/100)}`));}
  const rab=cent(rec.discount&&rec.discount.amount);
  if(pfand!==0&&Math.abs(waren+pfand-rab-cent(rec.due))<=1){zeilen.push(...z,`Waren ${money(waren/100)}`);if(rab>0)zeilen.push(`Rabatt -${money(rab/100)}`);zeilen.push(`Pfand ${money(pfand/100)}`);}
  else{rec.items.filter(i=>!i.discountLine).forEach(i=>zeilen.push(`${i.qty}x ${i.name} ${money(i.lineTotal)}`));
  if(rec.discount&&rec.discount.amount>0)zeilen.push(`Rabatt -${money(rec.discount.amount)}`);}
  zeilen.push(`SUMME ${money(rec.due)}`,`Kassen-ID ${rec.registerId||state.master.registerId||"?"}`);
  const tse=window.KCTseRelay?.belegAngaben?.(rec);
  if(tse)zeilen.push(...(tse.ausfall?[kcBonTseAusfall(tse)]:[...(tse.test?[KC_TSE_TEST]:[]),`TSE ${tse.tseSeriennummer}`,`TA ${tse.transaktionsnummer} · SigZ ${tse.signaturzaehler}`,`${kcUhrzeit(tse.start)} - ${kcUhrzeit(tse.ende)}`,`Prüfwert ${tse.pruefwert}`]));
  return zeilen.join("\n");
}
// KC-KASSE-BON-PFLICHTANGABEN (r170, PRUEFUNG_FUENF K2): Angaben nach § 6 KassenSichV. Anschrift aus den Einstellungen des
// PC-Managers (fehlt sie, bleibt die Zeile weg und die Einstellungen weisen darauf hin), Beginn des Vorgangs aus dem Bon.
function kcBonAnschrift(){const m=state.master;return [m.clubStreet,[m.clubZip,m.clubCity].filter(Boolean).join(" ")].map(x=>String(x||"").trim()).filter(Boolean)}
function kcUhrzeit(v){const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit",second:"2-digit"}):""}
function kcBonBeginn(t){return kcUhrzeit(t.startTime||"")}
const KC_TSE_TEST="TSE-TESTUMGEBUNG – keine gültige Signatur"; // PRUEFUNG_ACHT T4
const kcBonTseAusfall=a=>a.nieAngestossen?"Beleg ohne TSE-Signatur":"TSE ausgefallen – Beleg ohne Signatur";
// TSE-Block: nur wenn der Vorgang signiert ist oder die TSE eingeschaltet, aber ausgefallen ist (kc-tse-relay.js).
function kcBonTse(t,esc){
  const a=window.KCTseRelay?.belegAngaben?.(t);if(!a)return"";
  if(a.ausfall)return`<div class="rule"></div><div class="tse">${kcBonTseAusfall(a)}</div>`;
  let bild="";
  if(a.qr&&window.KCQrCode){try{const c=document.createElement("canvas");if(window.KCQrCode.zeichne(c,a.qr,260)?.ok!==false)bild=`<img class="tse-qr" alt="Prüf-QR-Code der TSE" src="${c.toDataURL("image/png")}">`}catch(err){console.warn("TSE-QR",err)}}
  return`<div class="rule"></div><div class="tse">${a.test?`<div><b>${KC_TSE_TEST}</b></div>`:""}<div>TSE-Transaktion: ${esc(a.transaktionsnummer)} · Signaturzähler: ${esc(a.signaturzaehler)}</div><div>TSE-Start: ${esc(kcUhrzeit(a.start))} · TSE-Ende: ${esc(kcUhrzeit(a.ende))}</div><div>TSE-Seriennummer: ${esc(a.tseSeriennummer)}</div><div>Prüfwert: ${esc(a.pruefwert)}</div>${bild}</div>`;
}
// Nicht-blockierende Anzeige, genau wie kcBonDruckAnbieten: erscheint zusätzlich, haelt
// niemanden auf, verschwindet von selbst. Die Kasse ist sofort wieder fuer den naechsten
// Verkauf bedienbar, auch waehrend der QR-Code noch zu sehen ist.
function zeigeDigitalenBon(rec){
  const alt=document.getElementById("kcDigitalerBon");if(alt)alt.remove();
  const box=document.createElement("div");
  box.id="kcDigitalerBon";box.className="kc-digitaler-bon";
  box.innerHTML=`<strong>Digitaler Bon ${escapeHtml(rec.bon)}</strong><canvas class="kc-digitaler-bon-qr" width="150" height="150" aria-label="QR-Code des Bons"></canvas><button type="button" data-schliessen>Schließen</button>`;
  document.body.appendChild(box);
  // r170: Ist eine TSE eingeschaltet, erst nach der Signatur (höchstens 2,3 s) zeichnen - sonst sofort wie bisher.
  const zeichnen=()=>{if(window.KCQrCode)window.KCQrCode.zeichne(box.querySelector("canvas"),digitalBonText(rec),150)},T=window.KCTseRelay;
  if(state.master.tseEntwicklungAktiv===true&&T?.warteAufSignatur)T.warteAufSignatur(rec.transactionId).then(zeichnen,zeichnen);else zeichnen();
  // 28.09.2026: vorher links unten fest - dort verdeckte das Fenster 20 s lang den RUECKGELD-Knopf.
  // Jetzt mittig ueber dem (nach dem Verkauf ohnehin leeren) Warenkorb. Liegt der Warenkorb nicht
  // sichtbar auf dem Schirm, bleibt die Ecke aus styles.css als Rueckfall.
  const korb=el("cartList"),r=korb&&korb.getBoundingClientRect();
  if(r&&r.width>=180&&r.height>=120){
    const b=box.getBoundingClientRect();
    box.style.left=Math.round(r.left+Math.max(0,(r.width-b.width)/2))+"px";
    box.style.top=Math.round(r.top+Math.max(0,Math.min(r.height-b.height,(r.height-b.height)/2)))+"px";
    box.style.bottom="auto";
  }
  // Sobald der naechste Artikel im Warenkorb landet, geht das Fenster von selbst zu - niemand muss
  // es wegtippen, und der neue Bon ist sofort sichtbar.
  const beobachter=korb&&window.MutationObserver?new MutationObserver(()=>{if(state.cart.length)weg()}):null;
  if(beobachter)beobachter.observe(korb,{childList:true,subtree:true});
  const weg=()=>{clearTimeout(uhr);if(beobachter)beobachter.disconnect();box.remove()};
  box.querySelector("[data-schliessen]").onclick=weg;
  const uhr=setTimeout(weg,20000);
}
// 09.10.2026 (Betreiber: "Meldungen nach der Buchung sollen von alleine weggehen" - "Bau ein in beide"):
// Erfolgsinformationen stehen im Statusbereich. Wichtige Fehler und Auszahlungen bleiben ausdrücklich sichtbar.
// Erfolgreiche Buchungen unterbrechen keine weitere Bedienung. Fehler bleiben als Dialog sichtbar.
function showMessageAuto(t,v,txt){setSystemHint(`${t}${v&&v!=="✓"?` · ${v}`:""} · ${txt}`,"ok");}

function showMessage(t,v,txt,art){{const d=el("messageDialog");if(d){d._kcAuto=null;d.querySelectorAll(".kc-auto-zu").forEach(x=>x.remove());d.classList.toggle("kc-auszahlung",art==="auszahlung"||art==="fehler")}}el("messageTitle").textContent=t;el("messageValue").textContent=v;el("messageText").textContent=txt;el("messageDialog").showModal()} // KC-KASSE-AUSZAHLUNG-ROT (26.11.2026, Betreiber: „Auszahlungen sollen immer in Rot sein“): art "auszahlung" färbt das Fenster rot
// Betreiber: bei "Freie Zahlung" mitten in der Eingabe (Betrag getippt, aber OK noch nicht
// gedrueckt) zeigte ein Tipp auf BAR/PERSONAL/etc. das allgemeine "Bitte zuerst Artikel
// wählen" - fachlich richtig (der Warenkorb ist ja noch leer), aber irrefuehrend in genau
// diesem Moment: man hat ja gerade einen Artikel "gemacht", nur eben den letzten Schritt
// (OK) noch nicht abgeschlossen. Eigene, treffendere Meldung fuer diesen Sonderfall.
// KC-KASSE-DOPPELTIPP-RUHE (19.12.2026, zweite Prüfung): Der zweite Tipp eines Doppeltipps auf BAR landete nach dem Verkauf auf
// dem leeren Bon und öffnete "Kein Bon · 0,00 €". Kurz nach einem abgeschlossenen Verkauf bleibt diese Meldung aus.
let kcLetzterVerkaufMs=0;
function keinBonMeldung(){
  if(Date.now()-kcLetzterVerkaufMs<1500)return;
  if(state.keypadMode==="freibetrag")return showMessage("Betrag noch nicht bestätigt","0,00 €","Zuerst den Betrag eingeben und mit OK bestätigen - erst danach steht „Divers“ im Bon.");
  return showMessage("Kein Bon","0,00 €","Bitte zuerst Artikel wählen.");
}
function renderMoney(){const notes=[5,10,20,50,100,200];/* 22.09.2026: 200 EUR mit echtem EZB-Specimen-Bild ergaenzt */el("banknotes").innerHTML=notes.map(v=>`<button class="banknote-button" data-value="${v}" data-cash-label="${v} €"><span class="banknote-visual banknote-foto n${v}" style="background-image:url('assets/schein_${v}.jpg')"><small>${v} €</small></span></button>`).join("");el("banknotes").querySelectorAll("button").forEach(button=>button.onclick=()=>addCashSelection(Number(button.dataset.value),button.dataset.cashLabel));const MUENZ_FOTOS={2:"assets/muenze_2.webp",1:"assets/muenze_1.webp",.5:"assets/muenze_0.5.webp",.2:"assets/muenze_0.2.webp",.1:"assets/muenze_0.1.webp",.05:"assets/muenze_0.05.webp",.02:"assets/muenze_0.02.webp",.01:"assets/muenze_0.01.webp"};const coins=[{v:2,l:"2 €",c:"gold"},{v:1,l:"1 €",c:""},{v:.5,l:"50 ct",c:"gold"},{v:.2,l:"20 ct",c:"gold"},{v:.1,l:"10 ct",c:"gold"},{v:.05,l:"5 ct",c:"gold"},{v:.02,l:"2 ct",c:""},{v:.01,l:"1 ct",c:""}];el("coins").innerHTML=coins.map(c=>`<button class="coin-button" data-value="${c.v}" data-cash-label="${c.l}">${MUENZ_FOTOS[c.v]?`<span class="coin coin-foto" style="background-image:url('${MUENZ_FOTOS[c.v]}')"></span>`:`<span class="coin ${c.c}">${c.l.split(" ")[0]}</span>`}${c.l}</button>`).join("");el("coins").querySelectorAll("button").forEach(button=>button.onclick=()=>addCashSelection(Number(button.dataset.value),button.dataset.cashLabel))}
function voidBon(){if(!state.cart.length){resetDiscount();renderCart();return;}askConfirm("Offenen Bon verwerfen",`Den noch nicht gebuchten Bon ${bonText()} mit allen Positionen verwerfen?`,()=>{const entry={voidId:crypto.randomUUID(),bon:bonText(),time:new Date().toISOString(),registerId:state.master.registerId,operator:state.master.operatorName,training:!!state.master.trainingMode,reason:"unbooked-cart-discarded",items:cloneData(state.cart)};
  // Sicherheitsebene 4: hash-verkettetes Protokoll, falls verfügbar - läuft im Hintergrund,
  // blockiert die eigentliche (sofortige) Bon-Löschung für den Bediener nicht.
  kcKettenProtokoll("kc_voids_v040",entry,"voidId",`Protokoll zum verworfenen Bon ${entry.bon}`)
  resetDiscount();state.cart=[];state.cartStartedAt=null;state.lastAdded=null;state.selectedCartKey=null;state.given=0;state.cashSelections=[];state.keypadBuffer="";quantityUndoStack.length=0;updateQuantityUndoButton();renderCart();
  // KC-KASSE-BON-GELOESCHT (17.12.2026, Wunsch Betreiber): oben in der Meldungszeile steht, dass der Bon geloescht wurde.
  bonGeloeschtMelden()})}
function bonGeloeschtMelden(){setSystemHint("Bon wurde gelöscht","warn")}
function openDisplaySettings(){
  normalizeDisplayProfile();
  const groupList=el("displayGroupList");
  const articleList=el("displayArticleList");
  groupList.innerHTML=GROUPS.filter(isActiveRecord).sort((a,b)=>a.sortOrder-b.sortOrder).map(g=>`<label><input type="checkbox" data-display-group="${escapeHtml(g.id)}" ${displayProfile.groupIds.includes(g.id)?"checked":""}><span><b>${escapeHtml(g.name)}</b><small>${escapeHtml(g.shortName||"Warengruppe")}</small></span></label>`).join("");
  articleList.innerHTML=PRODUCTS.filter(isActiveRecord).map(p=>`<label data-article-category="${escapeHtml(p.category)}"><input type="checkbox" data-display-product="${escapeHtml(p.id)}" ${displayProfile.productIds.includes(p.id)?"checked":""}><img src="${escapeHtml(p.image)}" alt=""><span><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.category)}</small></span></label>`).join("");
  const syncArticleVisibility=()=>{
    const selected=new Set([...groupList.querySelectorAll("[data-display-group]:checked")].map(x=>GROUPS.find(g=>g.id===x.dataset.displayGroup)?.name));
    articleList.querySelectorAll("[data-article-category]").forEach(row=>row.hidden=!selected.has(row.dataset.articleCategory));
  };
  groupList.querySelectorAll("input").forEach(x=>x.addEventListener("change",syncArticleVisibility));
  syncArticleVisibility();
  el("displaySettingsDialog").showModal();
}
function applyDisplaySettings(){
  const before=cloneData(displayProfile);
  const groupIds=[...el("displayGroupList").querySelectorAll("[data-display-group]:checked")].map(x=>x.dataset.displayGroup);
  if(!groupIds.length){setSystemHint("Mindestens eine Warengruppe muss sichtbar bleiben","warn");return}
  const allowedNames=new Set(GROUPS.filter(g=>groupIds.includes(g.id)).map(g=>g.name));
  const productIds=[...el("displayArticleList").querySelectorAll("[data-display-product]:checked")].map(x=>x.dataset.displayProduct).filter(id=>allowedNames.has(PRODUCTS.find(p=>p.id===id)?.category));
  if(!productIds.length){setSystemHint("Mindestens ein Artikel muss sichtbar bleiben","warn");return}
  displayProfile={groupIds,productIds};saveDisplayProfile();
  const cats=categories();if(!cats.includes(state.activeCategory))state.activeCategory=cats[0]||"Getränke";
  state.productPage=0;renderCategories();renderProducts();el("displaySettingsDialog").close();recordAdminChange("display-profile","update",state.master.registerId,before,displayProfile);setSystemHint("Kassenansicht übernommen");
}

function initializeSettingsPanel(panel){
  try{
    if(panel==="layout"){
      updateLayoutPreview();
      workspaceDraft=workspaceConfig();
      renderWorkspaceEditor();
    }else if(panel==="groups"){
      fillCategorySelect();
      loadGroup(state.groupIndex);
    }else if(panel==="articles"){
      fillCategorySelect();
      loadArticle(state.articleIndex);
    }else if(panel==="packages"){
      fillPackageSelectors();
      renderPackageTable();
      analyzePackagePairs();
    }else if(panel==="offers"){
      fillOfferProducts();
      renderOfferTable();
      renderOfferRuntime();
    }else if(panel==="transfer"){
      populateTransferFilters();
      // Umsatzberichte können bei vielen Buchungen aufwendig sein. Erst im
      // tatsächlich geöffneten Register und außerhalb des Klick-Handlers aufbauen.
      setTimeout(()=>{try{renderReportPreview()}catch(err){console.error("Report preview failed",err);setSystemHint("Berichtsvorschau konnte nicht geladen werden","warn")}},0);
    }else if(panel==="system"){
      renderFiscalInternalStatus();
      const hs=window.KCHealthCore?.getSettings?.()||state.master.healthMonitor||{};
      if(el("healthEnabledSetting"))el("healthEnabledSetting").checked=hs.enabled!==false;
      if(el("healthLevelSetting"))el("healthLevelSetting").value=hs.level||"normal";
      if(el("healthRushProtectionSetting"))el("healthRushProtectionSetting").checked=hs.autoRushProtection!==false;
      renderHealthAdminStatus();
    }
  }catch(err){
    console.error(`Settings panel ${panel} failed`,err);
    window.KCHealthCore?.record?.("settings-panel-error",{panel,message:String(err?.message||err)});
    setSystemHint(`Bereich ${panel} konnte nicht vollständig geladen werden`,"warn");
  }
}

function openSettings(){
  try{
    el("depositRuleSelect").value=state.master.depositRule;
    el("registerIdSetting").value=state.master.registerId||"KASSE-01";
    el("registerNameSetting").value=state.master.registerName||"Kasse 1";
    el("showInfoToggle").checked=state.master.showProductInfo;
    el("highlightAllergensToggle").checked=state.master.highlightAllergens;
    el("requireOperatorToggle").checked=state.master.requireOperatorConfirmation===true;
    el("showStaffToggle").checked=state.master.showStaff!==false;
    if(el("neuesLayoutToggle"))el("neuesLayoutToggle").checked=state.master.neuesLayout===true;
    el("showTipToggle").checked=state.master.showTip!==false;
    el("showDepositToggle").checked=state.master.showDeposit!==false;
    el("digitalBonToggle").checked=state.master.digitalBonEnabled===true;
    el("showPrintToggle").checked=state.master.showPrint!==false;
  if(el("bonDruckModus"))el("bonDruckModus").value=kcBonDruckModus();
  if(el("bonMwstModus"))el("bonMwstModus").value=kcBonMwstModus();if(el("bonDiversSatz"))el("bonDiversSatz").value=kcDiversSatz()===null?"":String(kcDiversSatz());
    el("buttonSizeSelect").value=state.master.buttonSize;
    el("articleColumnsSelect").value=["3","4","auto"].includes(String(state.master.articleColumns))?String(state.master.articleColumns):"3";
    if(el("showVariantPlusToggle"))el("showVariantPlusToggle").checked=state.master.showVariantPlus!==false;
    el("buttonModeSelect").value=state.master.buttonMode;
    el("showPriceSelect").value=state.master.showPrice?"yes":"no";
    el("fiscalModeSelect").value=state.master.fiscalMode||"off";
    el("tseProviderSetting").value=state.master.tseProvider||"";
    el("tseSerialSetting").value=state.master.tseSerial||"";
    // 18.12.2026 KC-PCM-DSFINVK: Steuernummer in den verdeckten Stammdaten (kommt sonst mit den Einstellungen vom PC-Manager).
    if(el("taxNumberSetting"))el("taxNumberSetting").value=state.master.taxNumber||"";
    [["clubStreetSetting","clubStreet"],["clubZipSetting","clubZip"],["clubCitySetting","clubCity"]].forEach(([id,k])=>{if(el(id))el(id).value=state.master[k]||""});if(el("bonAnschriftStatus"))el("bonAnschriftStatus").textContent=kcBonAnschrift().length===2?"Name und Anschrift stehen auf jedem Bon.":"⚠ Anschrift unvollständig – sie ist auf dem Bon vorgeschrieben. Bitte im PC-Manager oder hier eintragen.";
    // TSE-Relay (Entwicklung/experimentell) - siehe kc-tse-relay.js.
    if(el("tseEntwicklungAktivToggle"))el("tseEntwicklungAktivToggle").checked=state.master.tseEntwicklungAktiv===true;
    if(el("tseRelayAdresseSetting"))el("tseRelayAdresseSetting").value=state.master.tseRelayAdresse||"";
    if(el("tseRelayTokenSetting"))el("tseRelayTokenSetting").value="";
    // Dialog zuerst öffnen. Umfangreiche Tabellen werden danach nur bei Bedarf geladen.
    el("settingsDialog").showModal();
    initializeSettingsPanel("general");
  }catch(err){
    console.error("Settings open failed",err);
    window.KCHealthCore?.record?.("settings-open-error",{message:String(err?.message||err)});
    setSystemHint("Stammdaten konnten nicht geöffnet werden","warn");
    try{if(!el("settingsDialog").open)el("settingsDialog").showModal()}catch{}
  }
}

function openService(){
  const dialog=el("serviceDialog");
  if(!dialog||dialog.open)return;
  el("servicePin").value="";
  el("serviceQrCode").value="";
  el("serviceError").textContent="";
  dialog.showModal();
  setTimeout(()=>el("servicePin").focus(),50);
}
function developerAdminLogin(){
  if(!DEV_ADMIN_ACCESS){
    el("serviceError").textContent="Entwicklerzugang ist in dieser Version deaktiviert.";
    return;
  }
  adminSperreZurueck();
  beginAdminSession("candidate-developer","Entwicklerzugang",`DEV-${VERSION}`);
  appendAdminAudit("developer-access","warning",{message:"Temporärer Candidate-Entwicklerzugang verwendet. Vor Leading/Release entfernen."});
  setSystemHint("Temporärer Entwicklerzugang aktiv – nicht produktiv einsetzen","warn");
}
async function serviceLogin(e){
  e?.preventDefault();
  if(adminAccessLocked())return;
  const pin=el("servicePin").value.trim();
  if(!/^\d{4}$/.test(pin)){
    registerAdminFailure("pin","Bitte eine vierstellige PIN eingeben.");
    el("servicePin").select();
    return;
  }
  const access=state.master.superAdminAccess;
  if(!access?.active||(!access.pinKdf?.hash&&!access.pinHash)){
    registerAdminFailure("pin","Keine aktive Hauptverwalter-PIN eingerichtet. Bitte das aktuelle Freigabepaket importieren.");
    return;
  }
  if(access.expiresAt&&Date.now()>new Date(access.expiresAt).getTime()){
    registerAdminFailure("pin","Der Hauptverwalter-Zugang ist abgelaufen.",access.credentialId);
    return;
  }
  let valid=false;
  if(access.pinKdf?.algorithm==="PBKDF2-SHA-256"){
    // KC-ADMIN-PIN-HTTP (r173, Prüfung 7): über http am Tablet fehlt crypto.subtle – die Anmeldung brach ohne Meldung ab.
    // KCKrypto rechnet PBKDF2 dort selbst (gleiches Ergebnis). Ein Fehler wird sichtbar gemeldet, nie verschluckt.
    try{
      el("serviceError").textContent="PIN wird geprüft …";
      const bits=await window.KCKrypto.pbkdf2Sha256(pin,unb64(access.pinKdf.salt),Number(access.pinKdf.iterations||250000),32);
      valid=b64(bits)===access.pinKdf.hash;
      el("serviceError").textContent="";
    }catch(error){
      el("serviceError").textContent="Die PIN konnte auf diesem Gerät nicht geprüft werden. Bitte mit dem QR-Code anmelden.";
      appendAdminAudit("login","error",{loginMethod:"pin",message:String(error?.message||error)});
      return;
    }
  }else valid=await sha256Hex(`KCPIN1:${pin}`)===access.pinHash;
  if(!valid){
    registerAdminFailure("pin","PIN nicht richtig.",access.credentialId);
    el("servicePin").select();
    return;
  }
  adminSperreZurueck();
  beginAdminSession("pin",access.owner||"Superadmin",access.credentialId||null);
}

document.querySelectorAll("[data-settings-tab]").forEach(btn=>btn.onclick=()=>{
  const panel=btn.dataset.settingsTab;
  document.querySelectorAll("[data-settings-tab]").forEach(x=>x.classList.toggle("active",x===btn));
  document.querySelectorAll("[data-settings-panel]").forEach(x=>x.classList.toggle("active",x.dataset.settingsPanel===panel));
  // Das gewählte Register erst nach dem sichtbaren Umschalten initialisieren.
  setTimeout(()=>initializeSettingsPanel(panel),0);
});

function updateLayoutPreview(){
  const preview=el("layoutPreview");if(!preview)return;
  const mode=el("buttonModeSelect").value;
  preview.className=`preview-tile mode-${mode}`;
  preview.style.width=el("buttonSizeSelect").value==="compact"?"175px":el("buttonSizeSelect").value==="large"?"250px":"210px";
  preview.querySelector("b").style.display=el("showPriceSelect").value==="yes"?"block":"none";
  preview.querySelector("i").style.display=el("showInfoToggle").checked?"flex":"none";
}
["buttonSizeSelect","buttonModeSelect","showPriceSelect","showInfoToggle"].forEach(id=>el(id).addEventListener("change",updateLayoutPreview));

const groupFields={
  id:"groupId",name:"groupName",shortName:"groupShortName",sortOrder:"groupSortOrder",
  color:"groupColor",active:"groupActive",notes:"groupNotes"
};
const articleFieldMap={
  id:"articleId",name:"articleName",category:"articleCategory",shortName:"articleShortName",
  receiptText:"articleReceiptText",barcode:"articleBarcode",unit:"articleUnit",quantity:"articleQuantity",
  sortOrder:"articleSortOrder",active:"articleActive",favorite:"articleFavorite",
  stockManaged:"articleStockManaged",price:"articlePrice",purchasePrice:"articlePurchasePrice",
  taxRate:"articleTaxRate",minStock:"articleMinStock",stock:"articleStock",priceGroup:"articlePriceGroup",
  allowPriceChange:"articleAllowPriceChange",allowQuantityChange:"articleAllowQuantityChange",
  allowStaff:"articleAllowStaff",receiptNote:"articleReceiptNote",depositRule:"articleDepositRule",
  optionGroup:"articleOptionGroup",partialDepositReturn:"articlePartialDepositReturn",
  staffDeposit:"articleStaffDeposit",color:"articleColor",image:"articleImage",
  displayMode:"articleDisplayMode",buttonSize:"articleButtonSize",showInfo:"articleShowInfo",
  showPrice:"articleShowPrice"
};

function fillCategorySelect(){
  const s=el("articleCategory");if(!s)return;
  const current=s.value;
  s.innerHTML=GROUPS.filter(isActiveRecord).sort((a,b)=>a.sortOrder-b.sortOrder).map(g=>`<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join("");
  if([...s.options].some(o=>o.value===current))s.value=current;
}
function setFormDisabled(map,disabled){
  Object.values(map).forEach(id=>{const node=el(id);if(node)node.disabled=disabled});
}
function loadGroup(index){
  if(!GROUPS.length)return clearGroupForm();
  state.groupIndex=Math.max(0,Math.min(index,GROUPS.length-1));
  const g=GROUPS[state.groupIndex];
  Object.entries(groupFields).forEach(([key,id])=>{
    const node=el(id);if(node.type==="checkbox")node.checked=!!g[key];else node.value=g[key]??"";
  });
  el("groupRecordStatus").textContent=`Datensatz ${state.groupIndex+1} von ${GROUPS.length}`;
  renderGroupTable();
}
function clearGroupForm(){
  Object.values(groupFields).forEach(id=>{const n=el(id);if(n.type==="checkbox")n.checked=true;else n.value=""});
  el("groupColor").value="#315d8d";el("groupSortOrder").value=(GROUPS.length+1)*10;
}
function readGroupForm(){
  return sanitizeGroup({
    id:el("groupId").value.trim(),name:el("groupName").value.trim(),
    shortName:el("groupShortName").value.trim(),sortOrder:Number(el("groupSortOrder").value||0),
    color:el("groupColor").value,active:el("groupActive").checked,notes:el("groupNotes").value.trim()
  },state.groupIndex);
}
function renderGroupTable(){
  el("groupTableBody").innerHTML=GROUPS.map((g,i)=>`<tr data-index="${i}" class="${i===state.groupIndex?"selected":""}">
    <td>${escapeHtml(g.id)}</td><td>${escapeHtml(g.name)}</td><td>${escapeHtml(g.shortName||"")}</td><td>${escapeHtml(g.sortOrder)}</td>
    <td><span class="color-swatch" style="background:${kcFarbeSicher(g.color)}"></span> ${escapeHtml(g.color)}</td>
    <td class="${isActiveRecord(g)?"status-active":"status-inactive"}">${isActiveRecord(g)?"Aktiv":"Inaktiv"}</td></tr>`).join("");
  el("groupTableBody").querySelectorAll("tr").forEach(r=>r.onclick=()=>loadGroup(+r.dataset.index));
}
function saveGroupRecord(){
  const g=readGroupForm();
  if(!g.id||!g.name)return showMessage("Pflichtfelder","!","Warengruppen-Nr. und Bezeichnung müssen ausgefüllt sein.");
  const duplicate=GROUPS.findIndex((x,i)=>x.id===g.id&&i!==state.groupIndex);
  if(duplicate>=0)return showMessage("Doppelte Nummer","!","Diese Warengruppen-Nr. existiert bereits.");
  const before=state.groupEditMode&&GROUPS[state.groupIndex]?cloneData(GROUPS[state.groupIndex]):null;
  const affectedBefore=before&&before.name!==g.name?PRODUCTS.filter(p=>p.category===before.name).map(cloneData):[];
  if(before){
    const oldName=GROUPS[state.groupIndex].name;GROUPS[state.groupIndex]=g;
    PRODUCTS.forEach(p=>{if(p.category===oldName)p.category=g.name});
  }else{GROUPS.push(g);state.groupIndex=GROUPS.length-1}
  saveGroups();saveProducts();state.groupEditMode=false;fillCategorySelect();loadGroup(state.groupIndex);renderCategories();renderProducts();
  recordAdminChange("group",before?"update":"create",g.id,before,g);
  affectedBefore.forEach(old=>recordAdminChange("article","update",old.id,old,PRODUCTS.find(p=>p.id===old.id)));
}
function groupCommand(cmd){
  if(cmd==="new"){state.groupEditMode=false;clearGroupForm();setFormDisabled(groupFields,false);return}
  if(cmd==="edit"){state.groupEditMode=true;setFormDisabled(groupFields,false);return}
  if(cmd==="save"){saveGroupRecord();return}
  if(cmd==="update"){loadGroup(state.groupIndex);return}
  if(cmd==="first")return loadGroup(0);
  if(cmd==="prev")return loadGroup(state.groupIndex-1);
  if(cmd==="next")return loadGroup(state.groupIndex+1);
  if(cmd==="last")return loadGroup(GROUPS.length-1);
  if(cmd==="export")return exportJson("KC_Bildrechner_Warengruppen.json",GROUPS);
  if(cmd==="import")return el("groupImportFile").click();
  if(cmd==="print")return printMasterPanel("groups");
}

function productToForm(p){
  const d=p.depositComponents||[];
  return {
    ...p,shortName:p.shortName||"",receiptText:p.receiptText||p.name,barcode:p.barcode||"",
    unit:p.unit||"Stück",quantity:p.quantity??1,sortOrder:p.sortOrder??0,active:p.active!==false,
    favorite:!!p.favorite,stockManaged:!!p.stockManaged,purchasePrice:p.purchasePrice??0,
    taxRate:p.taxRate??"",   // KC-KEIN-STILLES-19 (r137): fehlt der Satz, bleibt das Feld leer (vorher still 19 %)
    minStock:p.minStock??0,stock:p.stock??0,priceGroup:p.priceGroup||"",
    allowPriceChange:!!p.allowPriceChange,allowQuantityChange:p.allowQuantityChange!==false,
    allowStaff:p.allowStaff!==false,receiptNote:p.receiptNote||"",depositRule:p.depositRule||"global",
    partialDepositReturn:!!p.partialDepositReturn,staffDeposit:!!p.staffDeposit,
    displayMode:p.displayMode||"global",buttonSize:p.buttonSize||"global",
    showInfo:p.showInfo!==false,showPrice:p.showPrice!==false,
    deposit1Name:d[0]?.name||"",deposit1Price:d[0]?.price??0,
    deposit2Name:d[1]?.name||"",deposit2Price:d[1]?.price??0
  };
}
function loadArticle(index){
  if(!PRODUCTS.length)return clearArticleForm();
  state.articleIndex=Math.max(0,Math.min(index,PRODUCTS.length-1));
  fillCategorySelect();
  const p=productToForm(PRODUCTS[state.articleIndex]);
  Object.entries(articleFieldMap).forEach(([key,id])=>{
    const n=el(id);if(!n)return;if(n.type==="checkbox")n.checked=!!p[key];else n.value=p[key]??"";
  });
  el("articleDeposit1Name").value=p.deposit1Name;el("articleDeposit1Price").value=p.deposit1Price;
  el("articleDeposit2Name").value=p.deposit2Name;el("articleDeposit2Price").value=p.deposit2Price;
  el("articleIngredients").value=p.info?.ingredients||"";el("articleAllergens").value=(window.KCAllergene?window.KCAllergene.alsText(p.info?.allergens):(p.info?.allergens||""));
  el("articleContents").value=p.info?.contents||"";el("articleImportant").value=p.info?.important||"";
  el("articleNotes").value=p.info?.notes||"";
  el("articleRecordStatus").textContent=`Datensatz ${state.articleIndex+1} von ${PRODUCTS.length}`;
  renderArticleTable();
}
function clearArticleForm(){
  Object.values(articleFieldMap).forEach(id=>{const n=el(id);if(!n)return;if(n.type==="checkbox")n.checked=false;else n.value=""});
  fillCategorySelect();el("articleQuantity").value=1;el("articlePrice").value="0.00";el("articleTaxRate").value="";
  el("articleActive").checked=true;el("articleAllowQuantityChange").checked=true;el("articleAllowStaff").checked=true;
  el("articleShowInfo").checked=true;el("articleShowPrice").checked=true;el("articleColor").value="#315d8d";
  ["articleDeposit1Name","articleDeposit1Price","articleDeposit2Name","articleDeposit2Price","articleIngredients","articleAllergens","articleContents","articleImportant","articleNotes"].forEach(id=>el(id).value="");
}
function readArticleForm(){
  const data={};
  Object.entries(articleFieldMap).forEach(([key,id])=>{const n=el(id);if(!n)return;data[key]=n.type==="checkbox"?n.checked:n.value});
  ["quantity","sortOrder","price","purchasePrice","minStock","stock"].forEach(k=>data[k]=Number(data[k]||0));
  // KC-KEIN-STILLES-19 (r137): leer blieb nicht leer, sondern wurde 0 % (Number("")). Leer = kein Satz (Speichern verlangt eine Wahl).
  data.taxRate=data.taxRate===""||data.taxRate===undefined||data.taxRate===null?undefined:Number(data.taxRate);if(data.taxRate===undefined)delete data.taxRate;
  const deposits=[];
  const n1=el("articleDeposit1Name").value.trim(),p1=Number(el("articleDeposit1Price").value||0);
  const n2=el("articleDeposit2Name").value.trim(),p2=Number(el("articleDeposit2Price").value||0);
  if(n1&&p1>=0)deposits.push({id:"deposit1",name:n1,price:p1});
  if(n2&&p2>=0)deposits.push({id:"deposit2",name:n2,price:p2});
  data.depositComponents=deposits;
  data.info={
    ingredients:el("articleIngredients").value.trim(),allergens:el("articleAllergens").value.trim(),
    contents:el("articleContents").value.trim(),important:el("articleImportant").value.trim(),
    notes:el("articleNotes").value.trim()
  };
  if(!Object.values(data.info).some(Boolean))delete data.info;
  if(!data.optionGroup)delete data.optionGroup;
  return sanitizeProduct(data,state.articleIndex);
}
function renderArticleTable(){
  el("articleTableBody").innerHTML=PRODUCTS.map((p,i)=>`<tr data-index="${i}" class="${i===state.articleIndex?"selected":""}">
    <td>${escapeHtml(p.id)}</td><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.category)}</td><td>${escapeHtml(p.receiptText||p.name)}</td>
    <td>${money(Number(p.price||0))}</td><td class="${p.active===false?"status-inactive":"status-active"}">${p.active===false?"Inaktiv":"Aktiv"}</td></tr>`).join("");
  el("articleTableBody").querySelectorAll("tr").forEach(r=>r.onclick=()=>loadArticle(+r.dataset.index));
}
function saveArticleRecord(){
  const p=readArticleForm();
  if(!p.id||!p.name||!p.category)return showMessage("Pflichtfelder","!","Artikel-Nr., Artikelbezeichnung und Warengruppe müssen ausgefüllt sein.");
  if(!Number.isFinite(p.taxRate))return showMessage("Steuersatz fehlt","!","Bitte den Steuersatz des Artikels wählen (19 %, 7 % oder 0 %). Es wird kein Satz angenommen.");
  const duplicate=PRODUCTS.findIndex((x,i)=>x.id===p.id&&i!==state.articleIndex);
  if(duplicate>=0)return showMessage("Doppelte Artikelnummer","!","Diese Artikelnummer existiert bereits.");
  const before=state.articleEditMode&&PRODUCTS[state.articleIndex]?cloneData(PRODUCTS[state.articleIndex]):null;
  if(before)PRODUCTS[state.articleIndex]={...PRODUCTS[state.articleIndex],...p};
  else{PRODUCTS.push(p);state.articleIndex=PRODUCTS.length-1}
  saveProducts();state.articleEditMode=false;loadArticle(state.articleIndex);renderCategories();renderProducts();
  recordAdminChange("article",before?"update":"create",p.id,before,PRODUCTS[state.articleIndex]);
}
function articleCommand(cmd){
  if(cmd==="new"){state.articleEditMode=false;clearArticleForm();setFormDisabled(articleFieldMap,false);return}
  if(cmd==="edit"){state.articleEditMode=true;setFormDisabled(articleFieldMap,false);return}
  if(cmd==="save"){saveArticleRecord();return}
  if(cmd==="update"){loadArticle(state.articleIndex);return}
  if(cmd==="first")return loadArticle(0);
  if(cmd==="prev")return loadArticle(state.articleIndex-1);
  if(cmd==="next")return loadArticle(state.articleIndex+1);
  if(cmd==="last")return loadArticle(PRODUCTS.length-1);
  if(cmd==="export")return exportJson("KC_Bildrechner_Artikel.json",PRODUCTS);
  if(cmd==="import")return el("articleImportFile").click();
  if(cmd==="print")return printMasterPanel("articles");
}
function exportJson(name,data){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href);
}
function importJsonFile(file,type){
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(reader.result);
      if(!Array.isArray(data))throw new Error("Array erwartet");
      if(type==="groups"){const before=cloneData(GROUPS);GROUPS=data.map(sanitizeGroup);saveGroups();fillCategorySelect();loadGroup(0);renderCategories();recordCollectionDiff("group",before,GROUPS)}
      else{const before=cloneData(PRODUCTS);PRODUCTS=data.map(sanitizeProduct);saveProducts();loadArticle(0);renderProducts();recordCollectionDiff("article",before,PRODUCTS)}
      showMessage("Import erfolgreich","✓",`${data.length} Datensätze wurden übernommen.`);
    }catch(err){showMessage("Import fehlgeschlagen","!",`Datei konnte nicht gelesen werden: ${err.message}`)}
  };
  reader.readAsText(file);
}
function printMasterPanel(panel){
  document.body.classList.add("print-masterdata");
  document.querySelectorAll("[data-settings-panel]").forEach(x=>x.classList.toggle("active",x.dataset.settingsPanel===panel));
  setTimeout(()=>{window.print();document.body.classList.remove("print-masterdata")},50);
}
document.querySelectorAll("#groupToolbar button[data-command]").forEach(b=>b.onclick=()=>groupCommand(b.dataset.command));
document.querySelectorAll("#articleToolbar button[data-command]").forEach(b=>b.onclick=()=>articleCommand(b.dataset.command));
el("groupImportFile").addEventListener("change",e=>{if(e.target.files[0])importJsonFile(e.target.files[0],"groups");e.target.value=""});
el("articleImportFile").addEventListener("change",e=>{if(e.target.files[0])importJsonFile(e.target.files[0],"articles");e.target.value=""});
document.querySelectorAll("[data-article-tab]").forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll("[data-article-tab]").forEach(x=>x.classList.toggle("active",x===btn));
  document.querySelectorAll("[data-article-panel]").forEach(x=>x.classList.toggle("active",x.dataset.articlePanel===btn.dataset.articleTab));
});
el("saveTestSettings").onclick=e=>{
  e.preventDefault();
  const before=cloneData(state.master);
  Object.assign(state.master,{
    depositRule:el("depositRuleSelect").value,
    registerId:el("registerIdSetting").value.trim()||state.master.registerId,
    registerName:el("registerNameSetting").value.trim()||state.master.registerName,
    showProductInfo:el("showInfoToggle").checked,
    highlightAllergens:el("highlightAllergensToggle").checked,
    requireOperatorConfirmation:el("requireOperatorToggle").checked,
    showStaff:el("showStaffToggle").checked,
    neuesLayout:el("neuesLayoutToggle")?el("neuesLayoutToggle").checked:state.master.neuesLayout,
    // KC-MWST-PAKET (19.12.2026): Hier stand "...}===true" - ein Objekt ist nie gleich true, also wurde die GANZE Bonvorlage
    // beim Speichern der Kasseneinstellungen auf false gesetzt (Kopfzeilen, MwSt-Ausweis, "Bon drucken: immer/nie" gingen verloren).
    receipt:{...(state.master.receipt||{}),printMode:el("bonDruckModus")?el("bonDruckModus").value:kcBonDruckModus(),vat:el("bonMwstModus")?el("bonMwstModus").value:kcBonMwstModus(),diversSatz:el("bonDiversSatz")?el("bonDiversSatz").value:((state.master.receipt||{}).diversSatz??"")},
    showTip:el("showTipToggle").checked,
    showDeposit:el("showDepositToggle").checked,
    digitalBonEnabled:el("digitalBonToggle").checked,
    showPrint:el("showPrintToggle").checked,
    buttonSize:el("buttonSizeSelect").value,
    articleColumns:el("articleColumnsSelect").value,
    showVariantPlus:el("showVariantPlusToggle")?el("showVariantPlusToggle").checked:state.master.showVariantPlus!==false,
    buttonMode:el("buttonModeSelect").value,
    showPrice:el("showPriceSelect").value==="yes",
    fiscalMode:el("fiscalModeSelect").value,
    tseProvider:el("tseProviderSetting").value.trim(),
    tseSerial:el("tseSerialSetting").value.trim(),
    clubStreet:el("clubStreetSetting")?safeText(el("clubStreetSetting").value,60):(state.master.clubStreet||""),clubZip:el("clubZipSetting")?safeText(el("clubZipSetting").value,10):(state.master.clubZip||""),clubCity:el("clubCitySetting")?safeText(el("clubCitySetting").value,62):(state.master.clubCity||""),
    taxNumber:el("taxNumberSetting")?safeText(el("taxNumberSetting").value,20):(state.master.taxNumber||""),
    tseEntwicklungAktiv:el("tseEntwicklungAktivToggle")?el("tseEntwicklungAktivToggle").checked:state.master.tseEntwicklungAktiv===true,
    tseRelayAdresse:el("tseRelayAdresseSetting")?el("tseRelayAdresseSetting").value.trim():(state.master.tseRelayAdresse||""),
    healthMonitor:{enabled:el("healthEnabledSetting")?.checked!==false,level:el("healthLevelSetting")?.value||"normal",autoRushProtection:el("healthRushProtectionSetting")?.checked!==false},
    workspaceButtons:cloneData(workspaceDraft||workspaceConfig())
  });
  kcKassennameAbgleichen(); // KC-KASSE-NAME-AUS-KENNUNG: „Kasse 1“ auf KASSE-02 wird beim Speichern zu „Kasse 2“
  state.operatorConfirmedForSale=state.master.requireOperatorConfirmation!==true;
  saveMaster();window.KCHealthCore?.saveSettings?.(state.master.healthMonitor||{});renderHeader();renderCategories();renderProducts();renderCart();
  // TSE-Relay (Entwicklung): Passwort nur bei Neueingabe ersetzen (Feld bleibt leer = unverändert), Takt an/aus.
  try{const t=el("tseRelayTokenSetting")?.value.trim();if(t)window.KCTseRelay?.setzeToken(t);window.KCTseRelay?.einstellungenGeaendert()}catch(err){console.warn("TSE-Relay-Einstellung",err)}
  if(JSON.stringify(before)!==JSON.stringify(state.master))recordAdminChange("settings","update","pos-settings",before,state.master);
  el("settingsDialog").close();
};

function renderFiscalInternalStatus(){
  const mode=el("fiscalModeSelect")?.value||state.master.fiscalMode||"off",node=el("fiscalModeInternalStatus");
  if(!node)return;
  node.textContent=mode==="tse"?"TSE-Modus ist ausgewählt. Erst mit verbundenem, geprüftem Adapter darf er als betriebsbereit gelten.":"Lokaler Betriebsmodus ohne TSE-Anbindung.";
}
el("fiscalModeSelect")?.addEventListener("change",renderFiscalInternalStatus);



function securityContext(){return{role:state.role,session:adminSession?{...adminSession,valid:true}:null,policy:state.master.securityPolicy||{}}}
function hasPermission(permission){return !!window.KCSecurityCore?.has(permission,securityContext())}
function secureAuthOk(){return hasPermission("protected.open")||hasPermission("settings.manage")||hasPermission("*")}

function requirePermission(permission,action){
  const decision=window.KCSecurityCore?.decision(permission,securityContext())||{allowed:false,code:"SECURITY_CORE_UNAVAILABLE"};
  if(!decision.allowed){appendAdminAudit(permission,"rejected",{message:decision.code});return false}
  return typeof action==="function"?action(decision):true;
}
// In Stücken: String.fromCharCode(...bytes) wirft bei großen Dateien (Sicherung mit Bildern) „Maximum call stack size exceeded“.
function b64(bytes){let s="";for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s)}
function unb64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
// KC-KASSE-SICHERUNG-OHNE-HTTPS (15.12.2026, am Tablet nach dem Weihnachtsmarkt gefunden): Über die WLAN-Adresse (http, kein https)
// gibt der Browser crypto.subtle nicht frei (siehe shared/kc-krypto.js). Alle passwortgeschützten Exporte brachen dort nach der
// Passwort-Frage OHNE JEDE MELDUNG ab. Jetzt: vorher prüfen und klar sagen, was geht. Die vollständige Sicherung gibt es dort
// nach Rückfrage ohne Passwort - die Daten müssen vom Tablet herunterkommen können.
function verschluesselungVerfuegbar(){return !!(globalThis.crypto&&globalThis.crypto.subtle&&typeof globalThis.crypto.subtle.importKey==="function")}
function meldeKeineVerschluesselung(){showMessage("Hier nicht möglich","!","Dieses Gerät ruft die Kasse über die WLAN-Adresse auf (ohne https). Dort kann der Browser keine Datei mit Passwort schützen. Bitte diesen Export am PC machen – oder unter „Sicherungsdatei“ die vollständige Sicherung ohne Passwort speichern.")}
async function encryptObject(obj,password){if(!verschluesselungVerfuegbar())throw new Error("Verschlüsselung auf diesem Gerät nicht verfügbar (kein https)");const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:250000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt"]);const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(JSON.stringify(obj)));return{format:"KC_ENCRYPTED_V1",salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(cipher))}}
async function decryptObject(wrapper,password){
  if(wrapper?.format!=="KC_ENCRYPTED_V1")return wrapper;
  const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
  const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:unb64(wrapper.salt),iterations:250000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["decrypt"]);
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(wrapper.iv)},key,unb64(wrapper.data));
  return JSON.parse(new TextDecoder().decode(plain));
}

let pendingConfigImport=null,pendingBackupImport=null;

function populateTransferFilters(){
  const opts=GROUPS.filter(isActiveRecord).sort((a,b)=>a.sortOrder-b.sortOrder).map(g=>`<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join("");
  el("exportArticlesGroup").innerHTML=opts;
  el("salesGroupFilter").innerHTML='<option value="">Alle Warengruppen</option>'+opts;
}
function csvEscape(v){
  const s=String(v??"");
  return /[;"\n\r]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;
}
function downloadText(name,text,type="text/plain;charset=utf-8"){
  const blob=new Blob(["\ufeff"+text],{type});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),500);
}
function rowsToCsv(headers,rows){
  return [headers.map(csvEscape).join(";"),...rows.map(r=>r.map(csvEscape).join(";"))].join("\r\n");
}
function rowsToExcelHtml(title,headers,rows){
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
  <style>body{font-family:Arial}h1{font-size:18pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #888;padding:6px}th{background:#173765;color:#fff}</style>
  </head><body><h1>${escapeHtml(title)}</h1><table><thead><tr>${headers.map(h=>`<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${escapeHtml(v??"")}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
}
function getArticleExportRows(){
  let items=[...PRODUCTS];
  const scope=el("exportArticlesScope").value;
  if(scope==="active")items=items.filter(p=>p.active!==false);
  if(scope==="group")items=items.filter(p=>p.category===el("exportArticlesGroup").value);
  const headers=["Artikel-Nr.","Artikelbezeichnung","Kurzbezeichnung","Bontext","Warengruppe","Verkaufseinheit","Menge je Verkauf","Verkaufspreis","Einkaufspreis","Steuersatz","Barcode","Pfandregel","Optionsgruppe","Aktiv","Bildpfad","Zutaten","Allergene","Inhaltsstoffe","Wichtiger Hinweis","Freitext"];
  const rows=items.map(p=>[
    p.id,p.name,p.shortName||"",p.receiptText||p.name,p.category,p.unit||"Stück",p.quantity??1,
    Number(p.price||0).toFixed(2),Number(p.purchasePrice||0).toFixed(2),p.taxRate??"",p.barcode||"",
    p.depositRule||"global",p.optionGroup||"",p.active===false?"Nein":"Ja",p.image||"",
    p.info?.ingredients||"",(window.KCAllergene?window.KCAllergene.alsText(p.info?.allergens):(p.info?.allergens||"")),p.info?.contents||"",p.info?.important||"",p.info?.notes||""
  ]);
  return {title:"Artikelliste",headers,rows};
}
function getGroupExportRows(){
  let items=[...GROUPS];
  if(el("exportGroupsScope").value==="active")items=items.filter(isActiveRecord);
  return {
    title:"Warengruppen",
    headers:["Nr.","Bezeichnung","Kurzbezeichnung","Sortierung","Farbe","Aktiv","Beschreibung"],
    rows:items.map(g=>[g.id,g.name,g.shortName||"",g.sortOrder,g.color,isActiveRecord(g)?"Ja":"Nein",g.notes||""])
  };
}
function helferZeile(s){const kopf=`${money(s.helperTotal)} (${s.helperCount} ${s.helperCount===1?"Vorgang":"Vorgänge"})`;return s.helperBreakdown.length?`${kopf}<small class="helfer-aufteilung">${s.helperBreakdown.map(g=>`${escapeHtml(g.name)}: ${money(g.amount)}`).join(" · ")}</small>`:kopf}
// KC-KASSE-TAGESGRENZE (r137, dritte Prüfung Paket B): Bonzeiten sind UTC („…Z“). Der Tag daraus war zwischen 0 und 1 Uhr
// (Sommer 2 Uhr) der Vortag: Umsatzliste und Export filterten falsch, die Datumsspalte passte nicht zur Uhrzeit daneben.
// Jetzt der Kalendertag des Geräts (wie localBusinessDate). Reine Tagesangaben (JJJJ-MM-TT) bleiben, wie sie sind.
function kcLokalerTag(v){const t=String(v||"");if(/^\d{4}-\d{2}-\d{2}$/.test(t))return t;const d=new Date(t);return t&&Number.isFinite(d.getTime())?localBusinessDate(d):t.slice(0,10)}
function dateOnly(iso){return kcLokalerTag(iso)}
// KC-KASSE-VERKAUFSBERICHT-WIE-MANAGER (r140, E2): Der Bericht rechnete Preis x Menge - Zusätze (Schuss Rum) fehlten,
// Gutschein-Zahlzeilen standen als Minus-Umsatz, und der Storno eines Personal-/Helferbons zählte mit. Jetzt wie der
// PC-Manager: Zeilenbetrag laut Kasse ohne Pfand, Gutscheinzeilen sind Bezahlung, interne Bons samt Storno bleiben draußen.
function kcBerichtIntern(t){return ["personal","helfer"].includes(t?.type)||["personal","helfer"].includes(t?.originalType)}
function kcBerichtZeilen(t){return (t.items||[]).filter(i=>!i.voucherCredit&&!i.gutschein)}
function kcBerichtBetrag(t,i){
  const qty=Number(i.qty||0),lt=i.lineTotal;
  if(lt===null||lt===undefined||lt===""||!Number.isFinite(Number(lt)))return fromCents(toCents(Number(i.price||0)*qty));
  const pfand=t.depositRule==="manual"||!Array.isArray(i.deposits)?0:i.deposits.reduce((s,d)=>s+Number(d?.price||0),0);
  return fromCents(toCents(Number(lt))-toCents(pfand*qty));
}
function filterTransactions(){
  let tx=readTransactions().filter(t=>!kcBerichtIntern(t));
  const mode=el("salesDateMode").value;
  if(mode==="day"){
    const d=el("salesDateSingle").value; if(d)tx=tx.filter(t=>dateOnly(t.time)===d);
  }else if(mode==="range"){
    const from=el("salesDateFrom").value,to=el("salesDateTo").value;
    if(from)tx=tx.filter(t=>dateOnly(t.time)>=from);
    if(to)tx=tx.filter(t=>dateOnly(t.time)<=to);
  }
  const group=el("salesGroupFilter").value;
  if(group){
    tx=tx.map(t=>({...t,items:(t.items||[]).filter(i=>{
      // KC-F-N5 (22.12.2026, Prüfung fünf): Zeilen gelöschter Artikel (kein Stammsatz mehr) fielen still heraus – jetzt gilt
      // die Warengruppe am Bon, wie im Manager seit r139 (D7).
      const p=PRODUCTS.find(p=>p.id===i.id||p.name===i.name);
      return (p?.category||i.category)===group;
    })})).filter(t=>t.items.length);
  }
  return tx;
}
function buildSalesReport(){
  const tx=filterTransactions(),type=el("salesReportType").value;
  if(type==="transactions"){
    const headers=["Bon","Datum","Uhrzeit","Zahlungsart","Artikel","Menge","Einzelpreis","Gesamt"];
    const rows=[];
    tx.forEach(t=>kcBerichtZeilen(t).forEach(i=>{const b=kcBerichtBetrag(t,i),q=Number(i.qty||0);rows.push([
      t.bon||t.bonNumber||"",dateOnly(t.time),new Date(t.time).toLocaleTimeString("de-DE"),
      t.method||t.payment||"",i.name,i.qty,(q?b/q:Number(i.price||0)).toFixed(2),b.toFixed(2)
    ])}));
    return {title:"Einzelumsätze",headers,rows};
  }
  if(type==="articles"){
    const map=new Map();
    tx.forEach(t=>kcBerichtZeilen(t).forEach(i=>{
      const key=i.id||i.name,prev=map.get(key)||{name:i.name,qty:0,full:0,half:0,equivalent:0,total:0};
      /* Ganze und halbe Portionen getrennt zaehlen. "Portionsaequivalent" ist die Menge in
         ganzen Portionen (zwei Halbe = eine Ganze) - das ist die Zahl fuer den Einkauf. */
      const qty=Number(i.qty||0),factor=Number(i.portionFactor||1)===0.5?0.5:1;
      prev.qty+=qty;if(factor===0.5)prev.half+=qty;else prev.full+=qty;
      prev.equivalent+=qty*factor;prev.total+=kcBerichtBetrag(t,i);map.set(key,prev);
    }));
    return {title:"Artikelumsätze",headers:["Artikel","Ganze","½","Portionsäquivalent","Umsatz"],rows:[...map.values()].map(x=>[x.name,x.full,x.half,x.equivalent.toLocaleString("de-DE",{maximumFractionDigits:1}),x.total.toFixed(2)])};
  }
  const map=new Map();
  tx.forEach(t=>kcBerichtZeilen(t).forEach(i=>{
    const p=PRODUCTS.find(p=>p.id===i.id||p.name===i.name);
    // Buchungen von vor der Umbenennung tragen noch "Packages". Ohne diese Zeile stuenden in
    // der Auswertung ZWEI Warengruppen fuer dieselbe Sache - genau die Art Zahl, die hinterher
    // niemand mehr zusammenbringt.
    let group=p?.category||i.category||"Ohne Warengruppe";
    if(group==="Packages")group=KOMBI_GRUPPE;
    const prev=map.get(group)||{qty:0,total:0};prev.qty+=Number(i.qty||0);prev.total+=kcBerichtBetrag(t,i);map.set(group,prev);
  }));
  return {title:"Warengruppenauswertung",headers:["Warengruppe","Menge","Umsatz"],rows:[...map.entries()].map(([g,x])=>[g,x.qty,x.total.toFixed(2)])};
}
function renderReportPreview(){
  const r=buildSalesReport();
  el("reportPreviewHead").innerHTML=`<tr>${r.headers.map(h=>`<th>${h}</th>`).join("")}</tr>`;
  el("reportPreviewBody").innerHTML=r.rows.slice(0,250).map(row=>`<tr>${row.map(v=>`<td>${escapeHtml(v)}</td>`).join("")}</tr>`).join("");
}
function printReport(report){
  const logo=el("clubLogo").src;
  const win=window.open("","_blank");
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(report.title)}</title>
  <style>@page{margin:14mm}body{font-family:Arial;color:#172033}header{display:flex;align-items:center;border-bottom:2px solid #173765;padding-bottom:10px;margin-bottom:16px}header img{width:70px;height:70px;object-fit:contain;margin-right:15px}h1{margin:0;font-size:20pt}header p{margin:4px 0 0;color:#555}table{width:100%;border-collapse:collapse;font-size:9pt}th,td{border:1px solid #aaa;padding:5px}th{background:#173765;color:white}footer{position:fixed;bottom:0;left:0;right:0;border-top:1px solid #888;padding-top:5px;font-size:8pt;display:flex;justify-content:space-between}</style>
  </head><body><header><img src="${escapeHtml(logo)}"><div><h1>${escapeHtml(state.master.clubName)}</h1><p>${escapeHtml(report.title)} · ${escapeHtml(state.master.eventName)}</p></div></header>
  <table><thead><tr>${report.headers.map(h=>`<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${report.rows.map(r=>`<tr>${r.map(v=>`<td>${escapeHtml(v??"")}</td>`).join("")}</tr>`).join("")}</tbody></table>
  <footer><span>KC MarktKasse ${VERSION}</span><span>Erstellt: ${new Date().toLocaleString("de-DE")}</span></footer>
  <script>window.onload=()=>window.print()<\/script></body></html>`);
  win.document.close();
}
async function fileToDataUrl(path){
  try{
    const res=await fetch(path);const blob=await res.blob();
    return await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob)});
  }catch{return null}
}
async function buildConfigPackage(includeImages=false){
  const products=JSON.parse(JSON.stringify(PRODUCTS));
  if(includeImages){
    for(const p of products){
      if(p.image)p.embeddedImage=await fileToDataUrl(p.image);
    }
  }
  return {
    format:"KC_MARKTKASSE_CONFIG",
    formatVersion:1,
    appVersion:VERSION,
    createdAt:new Date().toISOString(),
    master:state.master,
    groups:GROUPS,
    products,
    packages:PACKAGES,
    offers:OFFERS,
    meta:{includeImages,clubName:state.master.clubName,eventName:state.master.eventName}
  };
}
function validateConfig(pkg){
  const errors=[];
  if(pkg?.format!=="KC_MARKTKASSE_CONFIG")errors.push("Ungültiges Konfigurationsformat");
  if(!Array.isArray(pkg.groups))errors.push("Warengruppen fehlen");
  if(!Array.isArray(pkg.products))errors.push("Artikel fehlen");
  if(pkg.packages!==undefined&&!Array.isArray(pkg.packages))errors.push("Packages ungültig");
  if(pkg.offers!==undefined&&!Array.isArray(pkg.offers))errors.push("Angebote ungültig");
  if(!pkg.master)errors.push("Grundeinstellungen fehlen");
  return errors;
}
function normalizeIncomingConfig(raw){
  if(raw?.format==="KC_MARKTKASSE_CONFIG")return raw;
  if(raw?.format!=="KC_POS_CONFIG")throw new Error("Ungültiges Konfigurationsformat");
  const sourceSettings=raw.settings||{},register=raw.register||{};
  // KC-DIVERS-SATZ-KCPOS (r140): Divers-Satz und MwSt-Darstellung kamen bisher nur über „Stammdaten senden“ an. Die .kcpos-Datei
  // bringt jetzt dieselbe bonVorgabe mit; übernommen nach derselben Regel wie beim Stammdaten-Abgleich (kc-sync-master-data.js).
  const bon={receipt:state.master.receipt,bonVorgabe:state.master.bonVorgabe};
  if(sourceSettings.bonVorgabe&&typeof sourceSettings.bonVorgabe==="object"&&window.KCMasterDataSync?.bonVorgabeAnwenden){window.KCMasterDataSync.bonVorgabeAnwenden(bon,sourceSettings.bonVorgabe);bon.bonVorgabe=sourceSettings.bonVorgabe}
  return {
    format:"KC_MARKTKASSE_CONFIG",formatVersion:raw.version||1,appVersion:raw.sourceVersion||"externen Zielsystem",
    createdAt:raw.createdAt||new Date().toISOString(),
    master:{
      ...state.master,
      clubName:sourceSettings.clubName??state.master.clubName,
      clubLogo:sourceSettings.clubLogo??state.master.clubLogo,
      eventName:sourceSettings.eventName??state.master.eventName,
      registerId:register.id??state.master.registerId,
      registerName:register.name??state.master.registerName,
      operatorName:register.operator??state.master.operatorName,
      buttonSize:sourceSettings.buttonSize??state.master.buttonSize,
      buttonMode:sourceSettings.buttonMode??state.master.buttonMode,
      showProductInfo:sourceSettings.showInfo??state.master.showProductInfo,
      showPrice:sourceSettings.showPrice??state.master.showPrice,
      showStaff:sourceSettings.showStaff??state.master.showStaff,
      neuesLayout:sourceSettings.neuesLayout??state.master.neuesLayout,
      showTip:sourceSettings.showTip??state.master.showTip,
      showDeposit:sourceSettings.showDeposit??state.master.showDeposit,
      showPrint:sourceSettings.showPrint??state.master.showPrint,
      showMore:sourceSettings.showMore??state.master.showMore,
      showChange:sourceSettings.showChange??state.master.showChange,
      showCard:sourceSettings.showCard??state.master.showCard,
      showAccount:sourceSettings.showAccount??state.master.showAccount,
      showDiscount:sourceSettings.showDiscount??state.master.showDiscount,
      showHappyHour:sourceSettings.showHappyHour??state.master.showHappyHour,
      showRushMode:sourceSettings.showRushMode??state.master.showRushMode,
      allowTraining:sourceSettings.allowTraining??state.master.allowTraining,
      requireChangeFlow:sourceSettings.requireChangeFlow??state.master.requireChangeFlow,abschlussErinnerungSek:sourceSettings.abschlussErinnerungSek??state.master.abschlussErinnerungSek,
      requireOperatorConfirmation:sourceSettings.requireOperatorConfirmation??state.master.requireOperatorConfirmation,
      operators:sourceSettings.operators??state.master.operators,
      operatorProfiles:sourceSettings.operatorProfiles??state.master.operatorProfiles,
      categoryOrder:Array.isArray(sourceSettings.categoryOrder)?sourceSettings.categoryOrder:state.master.categoryOrder,
      fiscalMode:sourceSettings.fiscalMode??(sourceSettings.tse?"tse":state.master.fiscalMode),
      tseProvider:sourceSettings.tseProvider??state.master.tseProvider,
      tseSerial:sourceSettings.tseSerial??state.master.tseSerial,
      taxNumber:safeText(sourceSettings.taxNumber??state.master.taxNumber??"",20),
      // r170: Anschrift für den Bon. Leer im PC-Manager überschreibt eine an der Kasse eingetragene nicht.
      clubStreet:safeText(sourceSettings.clubStreet||state.master.clubStreet||"",60),clubZip:safeText(sourceSettings.clubZip||state.master.clubZip||"",10),clubCity:safeText(sourceSettings.clubCity||state.master.clubCity||"",62),
      superAdminAccess:sourceSettings.superAdminAccess??state.master.superAdminAccess,
      receipt:bon.receipt,bonVorgabe:bon.bonVorgabe,
      artikelNummernwechsel:sourceSettings.artikelNummernwechsel??state.master.artikelNummernwechsel
    },
    groups:Array.isArray(raw.groups)?raw.groups:[],
    products:Array.isArray(raw.articles)?raw.articles:[],
    // KC-KCPOS-KOMBIS-BLEIBEN (r197, zwanzigste Prüfung): Der PC-Manager schreibt keine Kombis und Angebote in die .kcpos-Datei. Das
    // Fehlen galt als „leere Liste“ – das Einlesen löschte alle Kombis und Angebote der Kasse. Wie beim Stammdaten-Abgleich zählt nur eine gefüllte Liste.
    packages:Array.isArray(raw.packages)&&raw.packages.length?raw.packages:undefined,
    offers:Array.isArray(raw.offers)&&raw.offers.length?raw.offers:undefined,
    accounts:Array.isArray(raw.accounts)?raw.accounts:undefined,   // KC-KCPOS-KONTEN: standen in der Datei, kamen aber nie an
    displayProfile:sourceSettings.posDisplayProfiles?.[register.id]||null,
    meta:{source:"KC_POS_CONFIG",clubName:sourceSettings.clubName,eventName:sourceSettings.eventName}
  };
}
function applyConfig(pkg){
  const incomingMaster=pkg.master||{},incomingReceipt=incomingMaster.receipt||{};
  const kcEigeneFreigabe=state.master.superAdminAccess;   // KC-F-N9: Sicherungen tragen keine Verwalter-Freigabe mehr
  // r144 (PRUEFUNG_FUENF H8/H4): die Bonnummer dieser Kasse wird nie kleiner - eine aeltere Sicherung oder Konfiguration
  // haette sonst schon gemeldete Nummern ein zweites Mal vergeben.
  const kcModusVorher=state.master.trainingMode===true;   // KC-TRAINING-ENDE-NUR-OHNE-BON
  const kcAlteKasse=state.master.registerId,kcAlteBonNr=Number(state.master.nextBon)||0;
  state.master={...DEFAULTS,...incomingMaster,clubName:safeText(incomingMaster.clubName||DEFAULTS.clubName,100),clubLogo:safeImage(incomingMaster.clubLogo||"assets/kochmuetze-weiss.png"),eventName:safeText(incomingMaster.eventName||DEFAULTS.eventName,100),registerId:safeId(incomingMaster.registerId,DEFAULTS.registerId),registerName:safeText(incomingMaster.registerName||DEFAULTS.registerName,80),operatorName:safeText(incomingMaster.operatorName||DEFAULTS.operatorName,80),receipt:{...DEFAULTS.receipt,...incomingReceipt,head1:safeText(incomingReceipt.head1||DEFAULTS.receipt.head1,120),head2:safeText(incomingReceipt.head2||DEFAULTS.receipt.head2,120),foot1:safeText(incomingReceipt.foot1||DEFAULTS.receipt.foot1,200)}};
  {const ausBons=_txCache.reduce((m,r)=>{const nr=String(r.bonNumber??r.bon??"");return r.registerId===state.master.registerId&&/^\d+$/.test(nr)?Math.max(m,Number(nr)):m},0);
   state.master.nextBon=Math.max(Number(state.master.nextBon)||1,state.master.registerId===kcAlteKasse?kcAlteBonNr:0,ausBons+1)}
  if(state.cart.length)state.master.trainingMode=kcModusVorher;
  if(incomingMaster.superAdminAccess==null&&kcEigeneFreigabe)state.master.superAdminAccess=kcEigeneFreigabe;
  normalizeOperatorProfiles();state.operatorConfirmedForSale=state.master.requireOperatorConfirmation!==true;GROUPS=pkg.groups.map(sanitizeGroup);
  PRODUCTS=pkg.products.map(sanitizeProduct);
  [pkg.packages,pkg.offers,PACKAGES,OFFERS].forEach(l=>kcNummernNachziehen(l,state.master.artikelNummernwechsel));
  PACKAGES=(Array.isArray(pkg.packages)?pkg.packages:PACKAGES).map(sanitizePackage);
  OFFERS=Array.isArray(pkg.offers)?pkg.offers.map(sanitizeOffer):OFFERS;
  window.KCMasterDataSync?.kontenUebernehmen?.(pkg.accounts);
  if(pkg.displayProfile){displayProfile=cloneData(pkg.displayProfile);saveDisplayProfile()}
  kcFuerBeide=true;try{saveMaster();saveGroups();saveProducts();savePackages();saveOffers()}finally{kcFuerBeide=false}   // KC-SCHULUNG-AENDERT-NICHT-ECHT
  renderHeader();renderCategories();renderProducts();fillCategorySelect();populateTransferFilters();
}

function sanitizePackage(raw,index=0){
  const ids=Array.isArray(raw?.componentIds)?raw.componentIds.map(id=>safeId(id,"")).filter(Boolean).slice(0,6):[];
  return {id:safeId(raw?.id,`PKG-${Date.now()}-${index}`),name:safeText(raw?.name||"Neues Package",80),componentIds:ids,
    price:ids.length?packageSum(ids):Math.max(0,Number(raw?.price||0)),category:KOMBI_GRUPPE,active:raw?.active!==false,autoManaged:!!raw?.autoManaged,
    source:raw?.source==="ai"?"ai":"manual",score:Number(raw?.score||0),imageProductId:safeId(raw?.imageProductId||ids[0]||"",""),
    // VORGABE DES VEREINS (01.09.2026): eine Kombination ist KEIN Rabatt, sondern ein Knopf.
    // Der Preis ist immer die Summe der Bestandteile - nie weniger. Vorher standen in der
    // Warengruppe Kacheln mit unterschiedlichen Preisen fuer dasselbe (11,50 und 11,40), und
    // die feste Kombination war 50 Cent guenstiger als beide Artikel einzeln. Deshalb wird der
    // Preis hier GERECHNET statt gespeichert: er stimmt damit auch dann noch, wenn im Manager
    // spaeter ein Artikelpreis geaendert wird.
    // Artikelnummer: feste Packages stehen in der gemeinsamen Tabelle, taeglich erzeugte
    // bekommen eine Nummer aus dem reservierten Tagesbereich 059xx. Ohne Nummer waere ein
    // Package das einzige, was sich am Zahlenblock nicht aufrufen laesst.
    barcode:safeText(raw?.barcode||window.KCArtikelnummern?.fuerArtikel(raw?.id)
      ||window.KCArtikelnummern?.tagespackageNummer(index+1)||"",20),
    // 07.10.2026: welches Teil einer Dreier-Kombi rund vorne im Bild steht (siehe packageProductView).
    vorneProductId:safeId(raw?.vorneProductId||"",""),
    note:safeText(raw?.note||"",220),updatedAt:raw?.updatedAt||new Date().toISOString()};
}
function packageOptions(selected=""){
  return PRODUCTS.filter(p=>p.active!==false&&p.category!=="Pfand").map(p=>`<option value="${escapeHtml(p.id)}" ${p.id===selected?"selected":""}>${escapeHtml(p.name)} · ${money(p.price)}</option>`).join("");
}
function fillPackageSelectors(){
  ["packageProduct1","packageProduct2","packageImageProduct"].forEach(id=>{const node=el(id);if(node)node.innerHTML='<option value="">Bitte wählen</option>'+packageOptions(node.value)});
}
function packageSum(ids){return ids.map(id=>PRODUCTS.find(p=>p.id===id)).filter(Boolean).reduce((s,p)=>s+Number(p.price||0),0)}
function updatePackagePriceHint(){
  const ids=[el("packageProduct1")?.value,el("packageProduct2")?.value].filter(Boolean),sum=packageSum(ids),price=Number(el("packagePrice")?.value||0);
  // Der Preis wird nicht mehr eingegeben, sondern aus den Bestandteilen gerechnet.
  if(el("packagePrice")&&ids.length===2){el("packagePrice").value=sum.toFixed(2);el("packagePrice").readOnly=true}
  if(el("packagePriceHint"))el("packagePriceHint").textContent=ids.length<2?"Bitte zwei Artikel auswählen."
    :`Einzelpreise ${money(sum)} · Kombipreis ${money(sum)} — eine Kombination ist ein Knopf, kein Rabatt.`;
}
function clearPackageForm(){
  el("packageId").value="";el("packageName").value="";fillPackageSelectors();el("packageProduct1").value="";el("packageProduct2").value="";
  el("packageImageProduct").value="";el("packagePrice").value="0.00";el("packageActive").checked=true;el("packageAutoManaged").checked=false;el("packageNote").value="";updatePackagePriceHint();
}
function loadPackage(id){
  const pkg=PACKAGES.find(p=>p.id===id);if(!pkg)return;fillPackageSelectors();
  el("packageId").value=pkg.id;el("packageName").value=pkg.name;el("packageProduct1").value=pkg.componentIds?.[0]||"";
  el("packageProduct2").value=pkg.componentIds?.[1]||"";el("packageImageProduct").value=pkg.imageProductId||pkg.componentIds?.[0]||"";
  el("packagePrice").value=Number(pkg.price||0).toFixed(2);el("packageActive").checked=pkg.active!==false;el("packageAutoManaged").checked=!!pkg.autoManaged;el("packageNote").value=pkg.note||"";updatePackagePriceHint();
}
function renderPackageTable(){
  const body=el("packageTableBody");if(!body)return;
  body.innerHTML=PACKAGES.map(pkg=>{const comps=(pkg.componentIds||[]).map(id=>PRODUCTS.find(p=>p.id===id)?.name||id);const sum=packageSum(pkg.componentIds||[]);
    return `<tr data-package-id="${escapeHtml(pkg.id)}"><td><strong>${escapeHtml(pkg.name)}</strong></td><td>${escapeHtml(comps.join(" + "))}</td><td>${money(sum)}</td><td>${money(pkg.price)}</td><td class="${pkg.source==="ai"?"package-source-ai":"package-source-manual"}">${pkg.source==="ai"?"KI / Verkaufsdaten":"Zentrale Vorgabe"}</td><td>${pkg.active!==false?"Aktiv":"Inaktiv"}</td></tr>`}).join("");
  body.querySelectorAll("tr").forEach(row=>row.onclick=()=>loadPackage(row.dataset.packageId));
}
function savePackageFromForm(){
  const ids=[el("packageProduct1").value,el("packageProduct2").value].filter(Boolean);
  if(ids.length!==2||ids[0]===ids[1])return showMessage("Package unvollständig","!","Bitte zwei unterschiedliche Artikel auswählen.");
  const price=Number(el("packagePrice").value||0),name=safeText(el("packageName").value,80);
  if(!name)return showMessage("Pflichtfelder","!","Die Kombination braucht einen Namen.");
  if(price<=0)return showMessage("Preis fehlt","!","Beide Bestandteile müssen einen Preis haben - der Kombipreis wird daraus gerechnet.");
  const id=el("packageId").value||`PKG-${Date.now()}`,existing=PACKAGES.findIndex(p=>p.id===id);
  const before=existing>=0?cloneData(PACKAGES[existing]):null;
  // 07.10.2026: Das Formular hat nur zwei Felder. Bei einer Dreier-Kombi (z. B. Punsch + Gruenkohl + Mettwurst)
  // bleiben die weiteren Teile erhalten, solange die ersten beiden unveraendert sind.
  const weitere=before&&Array.isArray(before.componentIds)&&before.componentIds.length>2&&before.componentIds[0]===ids[0]&&before.componentIds[1]===ids[1]?before.componentIds.slice(2):[];
  const pkg=sanitizePackage({id,name,componentIds:[...ids,...weitere],vorneProductId:weitere.length?before.vorneProductId:"",price,active:el("packageActive").checked,autoManaged:el("packageAutoManaged").checked,
    source:before?.source||"manual",imageProductId:el("packageImageProduct").value||ids[0],note:el("packageNote").value,updatedAt:new Date().toISOString()});
  if(existing>=0)PACKAGES[existing]=pkg;else PACKAGES.push(pkg);
  savePackages();renderPackageTable();renderCategories();renderProducts();loadPackage(pkg.id);recordAdminChange("package",before?"update":"create",pkg.id,before,pkg);setSystemHint("Kombination gespeichert");
}
function transactionItemsForPackageAnalysis(transaction){
  return [...new Set((transaction.items||[]).flatMap(item=>item.isPackage?(item.components||[]).map(c=>c.id):[item.id]).filter(id=>PRODUCTS.some(p=>p.id===id&&p.category!=="Pfand")))];
}
function analyzePackagePairs(){
  const days=Number(el("packageAnalysisDays")?.value||30),since=Date.now()-days*86400000,weekday=new Date().getDay(),transactions=readTransactions().filter(t=>{
    const time=new Date(t.time||t.endTime||0).getTime();return time>=since&&new Date(time).getDay()===weekday&&t.type!=="refund";
  });
  const itemCounts=new Map(),pairCounts=new Map();
  transactions.forEach(t=>{const ids=transactionItemsForPackageAnalysis(t);ids.forEach(id=>itemCounts.set(id,(itemCounts.get(id)||0)+1));
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const pair=[ids[i],ids[j]].sort(),key=pair.join("|");pairCounts.set(key,(pairCounts.get(key)||0)+1)}});
  PACKAGE_SUGGESTIONS=[...pairCounts].map(([key,count])=>{const ids=key.split("|"),support=transactions.length?count/transactions.length:0,
    confidence=Math.max(count/(itemCounts.get(ids[0])||1),count/(itemCounts.get(ids[1])||1)),sum=packageSum(ids),
    score=count*4+support*30+confidence*25;
    return {ids,count,support,confidence,score,price:Math.max(.1,Math.round(sum*.95*10)/10)};
  }).filter(x=>x.count>=2).sort((a,b)=>b.score-a.score).slice(0,12);
  if(!PACKAGE_SUGGESTIONS.length){
    PACKAGE_SUGGESTIONS=[
      {ids:["gruenkohl","grot"],count:0,support:0,confidence:0,score:10,price:Math.round(packageSum(["gruenkohl","grot"])*.95*10)/10,fallback:true},
      {ids:["gruenkohl","eier"],count:0,support:0,confidence:0,score:9,price:Math.round(packageSum(["gruenkohl","eier"])*.95*10)/10,fallback:true}
    ];
  }
  renderPackageSuggestions(transactions.length,days);return PACKAGE_SUGGESTIONS;
}
function renderPackageSuggestions(transactionCount=0,days=30){
  const list=el("packageSuggestionList");if(!list)return;
  list.innerHTML=PACKAGE_SUGGESTIONS.map((s,i)=>{const ps=s.ids.map(id=>PRODUCTS.find(p=>p.id===id)).filter(Boolean),name=ps.map(p=>p.name).join(" + ");
    return `<article class="package-suggestion"><strong>${escapeHtml(name)}</strong><small>${s.fallback?"Startvorschlag – noch zu wenig Verkaufsdaten":`${s.count} gemeinsame Bons · Trefferquote ${Math.round(s.confidence*100)} % · Score ${s.score.toFixed(1)}`}</small><div>Vorschlagspreis: <b>${money(s.price)}</b></div><div class="package-suggestion-actions"><button type="button" data-package-adopt="${i}">In Editor übernehmen</button><button type="button" data-package-activate="${i}" class="primary-action">Direkt freigeben</button></div></article>`}).join("");
  list.querySelectorAll("[data-package-adopt]").forEach(b=>b.onclick=()=>adoptPackageSuggestion(+b.dataset.packageAdopt,false));
  list.querySelectorAll("[data-package-activate]").forEach(b=>b.onclick=()=>adoptPackageSuggestion(+b.dataset.packageActivate,true));
  el("packageAiStatus").textContent=`${transactionCount} Bons · ${days} Tage · ${PACKAGE_SUGGESTIONS.length} Vorschläge`;
}
function adoptPackageSuggestion(index,activate){
  const s=PACKAGE_SUGGESTIONS[index];if(!s)return;const products=s.ids.map(id=>PRODUCTS.find(p=>p.id===id)).filter(Boolean);
  clearPackageForm();el("packageName").value=products.map(p=>p.name).join(" + ");el("packageProduct1").value=s.ids[0];el("packageProduct2").value=s.ids[1];
  el("packageImageProduct").value=s.ids[0];el("packagePrice").value=s.price.toFixed(2);el("packageActive").checked=activate;el("packageAutoManaged").checked=true;
  el("packageNote").value=`KI-Vorschlag für ${new Date().toLocaleDateString("de-DE",{weekday:"long"})}: ${s.count||0} gemeinsame Verkäufe, Score ${s.score.toFixed(1)}.`;updatePackagePriceHint();
  if(activate)savePackageFromForm();
}
function rebuildDailyPackages(){
  analyzePackagePairs();const max=Number(el("packageMaxDaily")?.value||4),today=new Date().toISOString().slice(0,10);
  PACKAGES=PACKAGES.filter(p=>!(p.source==="ai"&&p.autoManaged));
  // BEFUND: die Tagesvorschlaege schlugen auch Kombinationen vor, die schon FEST angelegt
  // sind. In der Warengruppe standen dann vier Kacheln statt zwei - "Gruenkohl + Gluehwein rot"
  // doppelt und "Gruenkohl + Eierlikoerpunsch" einmal zu 11,50 und einmal zu 11,40 Euro.
  // Derselbe Name mit zwei Preisen sieht vor Publikum nach einem Fehler aus, und am Stand
  // greift der Bediener zur falschen Kachel. Der Vergleich laeuft ueber die Bestandteile,
  // nicht ueber den Namen - die Reihenfolge der beiden Artikel darf keine Rolle spielen.
  const schluessel=ids=>[...ids].sort().join("+");
  const schonVorhanden=new Set(PACKAGES.filter(x=>Array.isArray(x.componentIds)).map(x=>schluessel(x.componentIds)));
  const vorschlaege=PACKAGE_SUGGESTIONS.filter(s=>!schonVorhanden.has(schluessel(s.ids)));
  vorschlaege.slice(0,max).forEach((s,index)=>{const ps=s.ids.map(id=>PRODUCTS.find(p=>p.id===id)).filter(Boolean);if(ps.length!==2)return;
    PACKAGES.push(sanitizePackage({id:`AI-${today}-${index+1}`,name:ps.map(p=>p.name).join(" + "),componentIds:s.ids,price:s.price,active:true,autoManaged:true,source:"ai",score:s.score,imageProductId:s.ids[0],note:`Automatisch für ${new Date().toLocaleDateString("de-DE",{weekday:"long"})} aus Verkaufsdaten zusammengestellt.`},index));
  });
  savePackages();localStorage.setItem(PACKAGE_AI_STATE_KEY,JSON.stringify({lastDailyBuild:today,count:max}));
  renderPackageTable();renderCategories();renderProducts();setSystemHint(`${Math.min(max,vorschlaege.length)} Tages-Kombinationen neu erstellt`+(PACKAGE_SUGGESTIONS.length>vorschlaege.length?` \u00b7 ${PACKAGE_SUGGESTIONS.length-vorschlaege.length} bereits fest angelegt und deshalb \u00fcbersprungen`:""));
}
function initializeSmartPackages(){
  PACKAGES=PACKAGES.map(sanitizePackage);savePackages();fillPackageSelectors();renderPackageTable();
  const ai=kcRead(PACKAGE_AI_STATE_KEY,{}),today=new Date().toISOString().slice(0,10);
  if(ai.lastDailyBuild!==today)rebuildDailyPackages();else analyzePackagePairs();
}
el("packageNewBtn")?.addEventListener("click",clearPackageForm);
el("packageSaveBtn")?.addEventListener("click",savePackageFromForm);
el("packageDeleteBtn")?.addEventListener("click",()=>{const id=el("packageId").value;if(!id)return;const before=PACKAGES.find(p=>p.id===id);PACKAGES=PACKAGES.filter(p=>p.id!==id);savePackages();renderPackageTable();renderCategories();renderProducts();clearPackageForm();recordAdminChange("package","delete",id,before,null)});
el("packageAnalyzeBtn")?.addEventListener("click",analyzePackagePairs);
el("packageDailyRefreshBtn")?.addEventListener("click",rebuildDailyPackages);
["packageProduct1","packageProduct2","packagePrice"].forEach(id=>el(id)?.addEventListener("change",()=>{if(id!=="packagePrice"){const ids=[el("packageProduct1").value,el("packageProduct2").value].filter(Boolean);if(ids.length===2&&!Number(el("packagePrice").value))el("packagePrice").value=(Math.round(packageSum(ids)*.95*10)/10).toFixed(2)}updatePackagePriceHint()}));


function sanitizeOffer(raw,index=0){
  const weekdays=Array.isArray(raw?.weekdays)?raw.weekdays.map(Number).filter(n=>n>=0&&n<=6):[1,2,3,4,5,6,0];
  return {id:safeId(raw?.id,`OFFER-${Date.now()}-${index}`),name:safeText(raw?.name||"Neue Aktion",80),
    type:raw?.type==="happyhour"?"happyhour":"offer",productIds:Array.isArray(raw?.productIds)?raw.productIds.map(id=>safeId(id,"")).filter(Boolean):[],
    priceMode:raw?.priceMode==="fixed"?"fixed":"percent",priceValue:Math.max(0,Number(raw?.priceValue||0)),
    startDate:/^\d{4}-\d{2}-\d{2}$/.test(raw?.startDate||"")?raw.startDate:"",endDate:/^\d{4}-\d{2}-\d{2}$/.test(raw?.endDate||"")?raw.endDate:"",
    startTime:/^\d{2}:\d{2}$/.test(raw?.startTime||"")?raw.startTime:"17:00",endTime:/^\d{2}:\d{2}$/.test(raw?.endTime||"")?raw.endTime:"18:00",
    weekdays,active:raw?.active!==false,manualStart:raw?.manualStart!==false,note:safeText(raw?.note||"",220),updatedAt:raw?.updatedAt||new Date().toISOString()};
}
function fillOfferProducts(){
  const node=el("offerProducts");if(!node)return;const selected=[...node.selectedOptions].map(o=>o.value);
  node.innerHTML=PRODUCTS.filter(p=>p.active!==false&&p.category!=="Pfand").map(p=>`<option value="${escapeHtml(p.id)}" ${selected.includes(p.id)?"selected":""}>${escapeHtml(p.name)} · ${money(p.price)}</option>`).join("");
}
function selectedOfferProductIds(){return [...(el("offerProducts")?.selectedOptions||[])].map(o=>o.value)}
function offerWeekdaysFromForm(){return [...document.querySelectorAll("[data-offer-weekday]:checked")].map(x=>Number(x.dataset.offerWeekday))}
function setOfferWeekdays(days){document.querySelectorAll("[data-offer-weekday]").forEach(x=>x.checked=(days||[]).includes(Number(x.dataset.offerWeekday)))}
function clearOfferForm(){
  el("offerId").value="";el("offerName").value="";el("offerType").value="offer";fillOfferProducts();[...el("offerProducts").options].forEach(o=>o.selected=false);
  el("offerPriceMode").value="percent";el("offerPriceValue").value="10";el("offerStartDate").value="";el("offerEndDate").value="";
  el("offerStartTime").value="17:00";el("offerEndTime").value="18:00";setOfferWeekdays([1,2,3,4,5,6,0]);el("offerActive").checked=true;
  el("offerManualStart").checked=true;el("offerNote").value="";updateOfferPreview();
}
function loadOffer(id){
  const offer=OFFERS.find(o=>o.id===id);if(!offer)return;fillOfferProducts();el("offerId").value=offer.id;el("offerName").value=offer.name;
  el("offerType").value=offer.type;[...el("offerProducts").options].forEach(o=>o.selected=(offer.productIds||[]).includes(o.value));
  el("offerPriceMode").value=offer.priceMode;el("offerPriceValue").value=offer.priceValue;el("offerStartDate").value=offer.startDate||"";
  el("offerEndDate").value=offer.endDate||"";el("offerStartTime").value=offer.startTime;el("offerEndTime").value=offer.endTime;
  setOfferWeekdays(offer.weekdays);el("offerActive").checked=offer.active!==false;el("offerManualStart").checked=offer.manualStart!==false;el("offerNote").value=offer.note||"";updateOfferPreview();
}
function updateOfferPreview(){
  const ids=selectedOfferProductIds(),mode=el("offerPriceMode")?.value,value=Number(el("offerPriceValue")?.value||0),type=el("offerType")?.value;
  const sample=PRODUCTS.find(p=>ids.includes(p.id)),price=sample?(mode==="fixed"?Math.min(sample.price,value):offerPrice(sample.price,{priceMode:mode,priceValue:value})):0;
  if(el("offerPreview"))el("offerPreview").textContent=sample?`${type==="happyhour"?"Happy Hour":"Angebot"}: ${sample.name} · ${money(sample.price)} → ${money(price)} · ${el("offerStartTime").value}–${el("offerEndTime").value}`:"Bitte mindestens einen Artikel auswählen.";
}
function saveOfferFromForm(){
  const ids=selectedOfferProductIds(),name=safeText(el("offerName").value,80),value=Number(el("offerPriceValue").value||0);
  if(!name||!ids.length)return showMessage("Aktion unvollständig","!","Bitte Name und mindestens einen Artikel auswählen.");
  if(value<=0)return showMessage("Preisregel unvollständig","!","Der Aktionswert muss größer als 0 sein.");
  if(minuteOfDay(el("offerStartTime").value)===minuteOfDay(el("offerEndTime").value))return showMessage("Zeit nicht gültig","!","Beginn und Ende dürfen nicht identisch sein.");
  const id=el("offerId").value||`OFFER-${Date.now()}`,existing=OFFERS.findIndex(o=>o.id===id),before=existing>=0?cloneData(OFFERS[existing]):null;
  const offer=sanitizeOffer({id,name,type:el("offerType").value,productIds:ids,priceMode:el("offerPriceMode").value,priceValue:value,
    startDate:el("offerStartDate").value,endDate:el("offerEndDate").value,startTime:el("offerStartTime").value,endTime:el("offerEndTime").value,
    weekdays:offerWeekdaysFromForm(),active:el("offerActive").checked,manualStart:el("offerManualStart").checked,note:el("offerNote").value,updatedAt:new Date().toISOString()});
  if(existing>=0)OFFERS[existing]=offer;else OFFERS.push(offer);saveOffers();renderOfferTable();renderOfferRuntime();renderCategories();renderProducts();loadOffer(offer.id);
  recordAdminChange("offer",before?"update":"create",offer.id,before,offer);setSystemHint("Preisaktion gespeichert");
}
function offerRuleText(o){return o.priceMode==="fixed"?`${money(o.priceValue)} Aktionspreis`:`${Number(o.priceValue).toLocaleString("de-DE")} % günstiger`}
function renderOfferTable(){
  const body=el("offerTableBody");if(!body)return;body.innerHTML=OFFERS.map(o=>`<tr data-offer-id="${escapeHtml(o.id)}"><td><strong>${escapeHtml(o.name)}</strong></td>
    <td>${o.type==="happyhour"?"⏰ Happy Hour":"🏷 Angebot"}</td><td>${(o.productIds||[]).length}</td><td>${offerRuleText(o)}</td>
    <td>${o.startTime}–${o.endTime}</td><td>${activeOffers().some(a=>a.id===o.id)?"Aktiv":o.active!==false?"Geplant":"Inaktiv"}</td></tr>`).join("");
  body.querySelectorAll("tr").forEach(row=>row.onclick=()=>loadOffer(row.dataset.offerId));
}
function nextOfferCandidate(now=new Date()){
  return OFFERS.filter(o=>o.active!==false&&offerDateAllowed(o,now)).sort((a,b)=>minuteOfDay(a.startTime)-minuteOfDay(b.startTime))[0]||null;
}
function manualOfferEndDate(offer,now=new Date()){
  const end=new Date(now);const endMinute=minuteOfDay(offer.endTime),current=now.getHours()*60+now.getMinutes();
  end.setHours(Math.floor(endMinute/60),endMinute%60,0,0);if(endMinute<=current)end.setDate(end.getDate()+1);return end;
}
function startOfferNow(id,source="central"){
  const offer=OFFERS.find(o=>o.id===id);if(!offer||offer.active===false)return false;
  OFFER_OVERRIDES[id]={activeUntil:manualOfferEndDate(offer).toISOString(),startedAt:new Date().toISOString(),source};saveOfferOverrides();
  recordAdminChange("offer","manual-start",id,null,{activeUntil:OFFER_OVERRIDES[id].activeUntil,source});refreshOfferRuntime(true);return true;
}
function stopOfferNow(id,source="central"){
  if(!OFFER_OVERRIDES[id]&&!scheduledOfferActive(OFFERS.find(o=>o.id===id)||{}))return false;
  OFFER_OVERRIDES[id]={activeUntil:new Date(0).toISOString(),stoppedAt:new Date().toISOString(),source};saveOfferOverrides();
  const offer=OFFERS.find(o=>o.id===id);if(offer){offer.active=false;saveOffers()}
  recordAdminChange("offer","manual-stop",id,null,{source});refreshOfferRuntime(true);return true;
}
function renderOfferRuntime(){
  const active=activeOffers(),next=nextOfferCandidate(),status=el("offerRuntimeStatus"),schedule=el("offerNextSchedule");
  if(status)status.textContent=active.length?`${active.length} Aktion(en) aktiv`:"Keine aktive Aktion";
  if(schedule)schedule.innerHTML=active.length?active.map(o=>`<b>${escapeHtml(o.name)}</b> · ${o.startTime}–${o.endTime}`).join("<br>"):
    next?`Nächste freigegebene Aktion: <b>${escapeHtml(next.name)}</b><br>${next.startTime}–${next.endTime}`:"Noch keine Aktion geplant.";
  renderOfferTable();
}
function refreshOfferRuntime(force=false){
  const active=activeOffers(),signature=active.map(o=>o.id).sort().join("|");
  if(force||signature!==lastOfferRuntimeSignature){
    lastOfferRuntimeSignature=signature;ensureActiveCategory();renderCategories();renderProducts();renderOfferRuntime();if(state.cart.length)renderCart();   // r164 (N1): ½-Sperre im Warenkorb nachziehen
    if(active.length)setSystemHint(`${active.map(o=>o.name).join(", ")} aktiv`);else setSystemHint("Normalpreise aktiv");
  }
  const quick=el("happyHourQuickBtn"),candidate=active.find(o=>o.type==="happyhour")||OFFERS.find(o=>o.type==="happyhour"&&o.active!==false&&o.manualStart!==false&&offerDateAllowed(o));
  if(quick){
    quick.hidden=!candidate;quick.classList.toggle("active",!!active.find(o=>o.id===candidate?.id));
    if(candidate)el("happyHourQuickText").textContent=active.find(o=>o.id===candidate.id)?`Happy Hour aktiv bis ${candidate.endTime}`:`Happy Hour heute ${candidate.startTime}–${candidate.endTime}`;
    quick.dataset.offerId=candidate?.id||"";
  }
}
function initializeOfferCore(){OFFERS=OFFERS.map(sanitizeOffer);saveOffers();fillOfferProducts();renderOfferTable();refreshOfferRuntime(true)}
el("offerNewBtn")?.addEventListener("click",clearOfferForm);
el("offerSaveBtn")?.addEventListener("click",saveOfferFromForm);
el("offerDeleteBtn")?.addEventListener("click",()=>{const id=el("offerId").value;if(!id)return;const before=OFFERS.find(o=>o.id===id);OFFERS=OFFERS.filter(o=>o.id!==id);delete OFFER_OVERRIDES[id];saveOffers();saveOfferOverrides();clearOfferForm();refreshOfferRuntime(true);recordAdminChange("offer","delete",id,before,null)});
el("offerStartNowBtn")?.addEventListener("click",()=>{const id=el("offerId").value;if(!id)return showMessage("Keine Aktion gewählt","!","Bitte zuerst eine Aktion aus der Liste wählen.");startOfferNow(id,"central")});
el("offerStopNowBtn")?.addEventListener("click",()=>{const id=el("offerId").value;if(!id)return showMessage("Keine Aktion gewählt","!","Bitte zuerst eine Aktion aus der Liste wählen.");stopOfferNow(id,"central")});
el("happyHourQuickBtn")?.addEventListener("click",()=>{const id=el("happyHourQuickBtn").dataset.offerId,offer=OFFERS.find(o=>o.id===id);if(!offer)return;
  if(activeOffers().some(o=>o.id===id))return showMessage("Happy Hour läuft","⏰",`${offer.name} ist bereits bis ${offer.endTime} aktiv.`);
  if(!offer.manualStart)return showMessage("Start gesperrt","🔒","Diese Aktion darf nur automatisch oder über eine berechtigte Freigabe gestartet werden.");
  startOfferNow(id,"cashier-button");notify("success",`${offer.name} bis ${offer.endTime} gestartet`,"happy-hour-start",2600);
});
["offerType","offerProducts","offerPriceMode","offerPriceValue","offerStartTime","offerEndTime"].forEach(id=>el(id)?.addEventListener("change",updateOfferPreview));

document.querySelectorAll("[data-transfer-tab]").forEach(btn=>btn.onclick=()=>{
  document.querySelectorAll("[data-transfer-tab]").forEach(x=>x.classList.toggle("active",x===btn));
  document.querySelectorAll("[data-transfer-panel]").forEach(x=>x.classList.toggle("active",x.dataset.transferPanel===btn.dataset.transferTab));
});
document.querySelectorAll("[data-export]").forEach(btn=>btn.onclick=()=>{
  const cmd=btn.dataset.export;
  let report=cmd.startsWith("articles")?getArticleExportRows():cmd.startsWith("groups")?getGroupExportRows():buildSalesReport();
  if(cmd.endsWith("-csv"))downloadText(`${report.title}.csv`,rowsToCsv(report.headers,report.rows),"text/csv;charset=utf-8");
  if(cmd.endsWith("-xls"))downloadText(`${report.title}.xls`,rowsToExcelHtml(report.title,report.headers,report.rows),"application/vnd.ms-excel");
  if(cmd.endsWith("-print"))printReport(report);
});
el("previewSalesReport").onclick=renderReportPreview;
["salesDateMode","salesDateSingle","salesDateFrom","salesDateTo","salesGroupFilter","salesReportType"].forEach(id=>el(id).addEventListener("change",renderReportPreview));
el("exportConfigPackage").onclick=async()=>{
  if(!secureAuthOk())return showMessage("Nicht erlaubt","!","Bitte zuerst als Hauptverwalter anmelden.");
  if(!verschluesselungVerfuegbar())return meldeKeineVerschluesselung();
  const password=prompt("Passwort für verschlüsselte Konfigurationsdatei:");
  if(!password)return;
  const pkg=await buildConfigPackage(el("configIncludeImages").checked);
  const encrypted=await encryptObject(pkg,password);
  downloadText(`${state.master.registerId}_${state.master.eventName.replace(/\s+/g,"_")}.kcpos`,JSON.stringify(encrypted),"application/octet-stream");
};

el("exportEncryptedSales").onclick=async()=>{
  if(!secureAuthOk())return showMessage("Nicht erlaubt","!","Bitte zuerst als Hauptverwalter anmelden.");
  if(!verschluesselungVerfuegbar())return meldeKeineVerschluesselung();
  const password=el("salesExportPassword").value;if(!password)return showMessage("Passwort fehlt","!","Bitte Dateipasswort eingeben.");
  const payload={format:"KC_SALES_EXPORT",version:5,createdAt:new Date().toISOString(),registerId:state.master.registerId||"KASSE-01",registerName:state.master.registerName||"Kasse 1",transactions:readTransactions(),tips:tipRecords(),donations:donationRecords(),withdrawals:await kcEntnahmenMitFotos(safeArray(WITHDRAWAL_KEY)),discountAudit:safeArray("kc_discount_audit_v020"),cashMovements:safeArray("kc_cash_movements"),cashImportAudit:safeArray("kc_cash_import_audit")};
  const encrypted=await encryptObject(payload,password);
  downloadText(`${payload.registerId}_Umsaetze_${new Date().toISOString().slice(0,10)}.kcsales`,JSON.stringify(encrypted),"application/octet-stream");
};


const POS_EXCHANGE_USED_KEY="kc_pos_exchange_used";
function posExchangeChecksumPayload(pkg){const c=JSON.parse(JSON.stringify(pkg));if(c.integrity)c.integrity={...c.integrity,value:""};delete c.checksum;delete c.signature;return JSON.stringify(c)}
function posExchangeChecksum(text){let h1=0x811c9dc5,h2=0x9e3779b9;for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);h1^=c;h1=Math.imul(h1,0x01000193);h2^=(c+i);h2=Math.imul(h2,0x85ebca6b)}return `${(h1>>>0).toString(16).padStart(8,"0")}${(h2>>>0).toString(16).padStart(8,"0")}`}
function sealExchangePackage(pkg){pkg.integrity={algorithm:"KCB-CHECK-1",value:""};pkg.integrity.value=posExchangeChecksum(posExchangeChecksumPayload(pkg));return pkg}
function buildPosExchangeSales(){
  const source={transactions:readTransactions(),trainingTransactions:readTrainingTransactions(),tips:tipRecords(),donations:donationRecords(),withdrawals:safeArray(WITHDRAWAL_KEY),discountAudit:safeArray("kc_discount_audit_v020"),cashMovements:JSON.parse(localStorage.getItem("kc_cash_movements")||"[]"),closings:JSON.parse(localStorage.getItem("kc_closings")||"[]")};
  return sealExchangePackage({schema:"KCB-EVENT-1",packageId:crypto.randomUUID(),sourceId:state.master.registerId||"KASSE-01",createdAt:new Date().toISOString(),events:KCBExchange.buildEventPayload(source)});
}
function buildPosAdminChangeSet(){
  const changes=adminChanges(),changedGroupIds=new Set(),changedArticleIds=new Set(),settingsChanged=changes.some(change=>change.entity==="settings"),displayProfileChanged=changes.some(change=>change.entity==="display-profile");
  changes.forEach(change=>{if(change.entity==="group")changedGroupIds.add(change.entityId);if(change.entity==="article")changedArticleIds.add(change.entityId)});
  const payload=KCBExchange.cleanConfigPayload({groups:GROUPS.filter(group=>changedGroupIds.has(group.id)),articles:PRODUCTS.filter(article=>changedArticleIds.has(article.id)),settings:settingsChanged?state.master:undefined});
  if(displayProfileChanged)payload.settings={...(payload.settings||{}),displayProfile:{buttonSize:displayProfile.buttonSize,buttonMode:displayProfile.buttonMode,showPrice:displayProfile.showPrice}};
  return sealExchangePackage({schema:"KCB-CONFIG-1",packageId:crypto.randomUUID(),createdAt:new Date().toISOString(),validUntil:new Date(Date.now()+30*86400000).toISOString(),targetId:"EXTERNAL-CONFIG",payload});
}
function validatePosExchange(pkg){
  if(pkg?.format==="KC_EXCHANGE_PACKAGE"){
    const errors=[];if(pkg?.schemaVersion!=="1.0")errors.push("Altes Schema nicht unterstützt");if(posExchangeChecksum(posExchangeChecksumPayload(pkg))!==pkg?.checksum)errors.push("Prüfsumme falsch");const used=safeArray(POS_EXCHANGE_USED_KEY);if(used.includes(pkg?.packageId))errors.push("Paket bereits importiert");return errors;
  }
  const errors=KCBExchange.validateEnvelope(pkg,["KCB-CONFIG-1","KCB-EVENT-1"]);
  if(pkg?.integrity?.algorithm!=="KCB-CHECK-1")errors.push("Integritätsverfahren nicht unterstützt");
  if(posExchangeChecksum(posExchangeChecksumPayload(pkg))!==pkg?.integrity?.value)errors.push("Prüfsumme falsch");
  const used=safeArray(POS_EXCHANGE_USED_KEY);if(used.includes(pkg?.packageId))errors.push("Paket bereits importiert");
  return errors;
}
el("exportKCExchangeSales").onclick=async()=>{
  if(!verschluesselungVerfuegbar())return meldeKeineVerschluesselung();
  const password=prompt("Übertragungscode für die geschützte Austauschdatei:");
  if(!password||password.length<8)return showMessage("Übertragung abgebrochen","!","Der Übertragungscode muss mindestens 8 Zeichen haben.");
  const pkg=buildPosExchangeSales();
  const encrypted=await encryptObject(pkg,password);
  downloadText(`${state.master.registerId}_Vorgaenge_${pkg.packageId.slice(0,8)}.kce`,JSON.stringify(encrypted),"application/octet-stream");
  el("kcExchangePosStatus").textContent=`Geschützt exportiert: ${pkg.packageId}`;
};
el("exportAdminChanges").onclick=async()=>{
  if(!adminChanges().length)return showMessage("Keine Änderungen","✓","Es liegen keine Vor-Ort-Änderungen für das externe Zielsystem vor.");
  if(!verschluesselungVerfuegbar())return meldeKeineVerschluesselung();
  const password=prompt("Übertragungscode für die geschützte Austauschdatei:");
  if(!password||password.length<8)return showMessage("Übertragung abgebrochen","!","Der Übertragungscode muss mindestens 8 Zeichen haben.");
  appendAdminAudit("changeset-export","success",{message:`${adminChanges().length} Änderung(en)`});
  const pkg=buildPosAdminChangeSet();
  const encrypted=await encryptObject(pkg,password);
  downloadText(`${state.master.registerId}_Konfiguration_${new Date().toISOString().slice(0,10)}_${pkg.packageId.slice(0,8)}.kcc`,JSON.stringify(encrypted),"application/octet-stream");
  el("adminChangeCount").textContent=`${adminChanges().length} Änderung(en) geschützt exportiert · Paket ${pkg.packageId.slice(0,8)}`;
};
el("selectKCExchangeImport").onclick=()=>el("importKCExchangeFile").click();
el("importKCExchangeFile").onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    let pkg=JSON.parse(await f.text());
    if(pkg?.format==="KC_ENCRYPTED_V1"){
      const password=prompt("Übertragungscode der geschützten Austauschdatei:");
      if(!password)throw new Error("Übertragungscode fehlt");
      try{pkg=await decryptObject(pkg,password)}catch{throw new Error("Übertragungscode falsch oder Datei beschädigt")}
    }
    const errors=validatePosExchange(pkg);if(errors.length)throw new Error(errors.join(" · "));
    let c;
    if(pkg.schema==="KCB-CONFIG-1")c=KCBExchange.cleanConfigPayload(pkg.payload||{});
    else if(pkg?.format==="KC_EXCHANGE_PACKAGE"&&["config","bundle"].includes(pkg.packageType))c=KCBExchange.cleanConfigPayload(pkg.packageType==="bundle"?(pkg.data.config||{}):pkg.data);
    else throw new Error("Nur Konfigurationspakete erlaubt");
    if(c.groups)GROUPS=c.groups.map(sanitizeGroup);if(c.articles)PRODUCTS=c.articles.map(sanitizeProduct);if(c.packages)PACKAGES=c.packages.map(sanitizePackage);if(c.offers)OFFERS=c.offers.map(sanitizeOffer);
    if(c.settings)state.master={...state.master,...c.settings};if(c.receipt)state.master.receipt={...state.master.receipt,...c.receipt};
    kcFuerBeide=true;try{saveGroups();saveProducts();savePackages();saveOffers();saveMaster()}finally{kcFuerBeide=false}   // KC-SCHULUNG-AENDERT-NICHT-ECHT
    const used=safeArray(POS_EXCHANGE_USED_KEY);used.push(pkg.packageId);localStorage.setItem(POS_EXCHANGE_USED_KEY,JSON.stringify(used.slice(-500)));
    renderHeader();renderCategories();renderProducts();renderCart();el("kcExchangePosStatus").textContent=`Importiert: ${pkg.packageId}`;
  }catch(err){el("kcExchangePosStatus").textContent=`Abgelehnt: ${err.message}`}
  e.target.value="";
};

// KC-KASSE-SICHERUNG-RUNDLAUF Teil 2 (18.12.2026): Geld, das NICHT in den Bons steht, fehlte in der Sicherung - nach dem
// Zurueckspielen stimmte das Bargeld-Soll nicht mehr, Gutscheine und Kontobuchungen waren weg. Diese Ablagen gehen jetzt
// unveraendert (als Text, so wie sie im Speicher liegen) mit. Ablagen, die es auf dem Geraet nicht gibt, stehen nicht drin.
const SICHERUNG_GELD_ABLAGEN=["kc_abschluss_abdeckung_v1","kc_cash_movements","kc_cash_import_audit","kc_cash_used_transfers","kc_bargeld_uebergaben_v1","kc_tip_records","kc_donation_records","kc_vouchers_v1","kc_voucher_zaehler_v1","kc_account_events_v029","kc_account_invoices_v029","kc_closings_gemeldet_v1","kc_pos_exchange_used"];
function leseGeldAblagen(){
  const ablagen={};
  SICHERUNG_GELD_ABLAGEN.forEach(schluessel=>{const wert=localStorage.getItem(schluessel);if(wert!==null)ablagen[schluessel]=wert});
  return ablagen;
}
// Zurueckspielen: nur wenn die Sicherung den Block hat (Format 6). Aeltere Sicherungen lassen die Geld-Ablagen des Geraets
// unberuehrt. Der Gutschein-Zaehler geht nie zurueck - sonst gaebe es dieselbe Gutscheinnummer zweimal.
function schreibeGeldAblagen(ablagen){
  if(!ablagen||typeof ablagen!=="object"||Array.isArray(ablagen))return;
  SICHERUNG_GELD_ABLAGEN.forEach(schluessel=>{
    const wert=ablagen[schluessel];
    if(schluessel==="kc_voucher_zaehler_v1"){const neu=Math.max(Number(localStorage.getItem(schluessel))||0,Number(wert)||0);if(neu>0)localStorage.setItem(schluessel,String(neu));return}
    if(typeof wert==="string")localStorage.setItem(schluessel,wert);else localStorage.removeItem(schluessel);
  });
}
// KC-F-N9 (22.12.2026, Prüfung fünf): Die Sicherung enthielt den Hash der Hauptverwalter-PIN (superAdminAccess). Bei einer
// vierstelligen PIN ist der in Sekunden zurückzurechnen – und die Sicherung liegt unverschlüsselt in den Downloads bzw. geht per
// HTTP an den Mini-PC. Sie trägt ihn jetzt nicht mehr. Beim Zurückspielen behält das Gerät seine eigene Freigabe (applyConfig);
// ein neues Gerät bekommt sie wie immer über das Freigabepaket des PC-Managers.
// KC-SICHERUNG-BEIDE-ABSCHLUSSLISTEN (r183, dreizehnte Prüfung): Die Schulungskasse führt seit r182 eigene Übungs-Abschlüsse. Ihre
// Sicherung enthielt aber die echten Bons mit den ÜBUNGS-Abschlüssen - in der echten Kasse eingespielt galten abgeschlossene Bons
// wieder als offen, und die Kasse lief im Übungsmodus. Jede Sicherung trägt jetzt beide Listen getrennt (closings = echt,
// trainingClosings = Übung) und die Kennung/den Modus der echten Kasse - egal, in welcher der beiden Kassen sie entstanden ist.
const KC_ABSCHLUESSE_ECHT="kc_closings",KC_ABSCHLUESSE_UEBUNG="kc_closings_schulung";
function kcMasterOhneSchulung(master){
  if(!KC_NUR_HIER.length)return master;
  const echt=kcLagerLesen("kc_master_v040","objekt")||{},neu={...master};   // die echte Kasse steht unverändert im gemeinsamen Speicher (r186)
  KC_NUR_HIER.forEach(k=>{if(echt[k]===undefined||echt[k]===null)delete neu[k];else neu[k]=echt[k]});
  return neu;
}
// Sicherungen der Schulungskasse aus r182: dort stehen Übungs-Abschlüsse im Feld der echten. Erkennbar daran, dass die Sicherung
// Abschlüsse als erledigt kennt (Abdeckung), die in ihrer Abschlussliste fehlen. Ergebnis = Kennungen der fehlenden.
function kcFehlendeAbschluesse(b){
  if(Array.isArray(b?.trainingClosings)||b?.config?.master?.trainingMode!==true||!/ r182$/.test(String(b?.config?.appVersion||"")))return [];
  let abd={};try{abd=JSON.parse(b.geldAblagen?.kc_abschluss_abdeckung_v1||"{}")||{}}catch(e){abd={}}
  const da=new Set((b.closings||[]).map(c=>c&&c.closingId));
  return Object.keys(abd).filter(id=>!da.has(id));
}
async function baueVollsicherung(){
  const pkg=await buildConfigPackage(true);
  pkg.master=kcMasterOhneSchulung({...pkg.master});delete pkg.master.superAdminAccess;pkg.ohneVerwalterFreigabe=true;
  const backup={format:"KCB_BACKUP_1",formatVersion:6,createdAt:new Date().toISOString(),geldAblagen:leseGeldAblagen(),config:pkg,transactions:readTransactions(),trainingTransactions:readTrainingTransactions(),voids:safeArray("kc_voids_v040"),withdrawals:await kcEntnahmenMitFotos(safeArray(WITHDRAWAL_KEY)),discountAudit:safeArray("kc_discount_audit_v020"),closings:safeArray(KC_ABSCHLUESSE_ECHT),trainingClosings:safeArray(KC_ABSCHLUESSE_UEBUNG)};
  // M19 (r197): das ganze Protokoll liegt der Sicherung bei. Beim Zurückspielen bleibt das Protokoll des Geräts, wie es ist.
  try{backup.protokoll=await window.KCAuditCore.exportJson()}catch(err){backup.protokoll={fehlt:String(err?.message||err)}}
  backup.checksum=await sha256Hex(JSON.stringify(backup));
  return backup;
}
async function speichereVollsicherung(password){
  try{
  const backup=await baueVollsicherung();
  const inhalt=password?await encryptObject(backup,password):backup;
  const name=`KC_Bildrechner_Sicherung_${state.master.registerId||"KASSE"}_${new Date().toISOString().slice(0,10)}${password?"":"_ohne_Passwort"}.kcbak`;
  downloadText(name,JSON.stringify(inhalt),"application/octet-stream");
  showMessage("Sicherung gespeichert","✓",`${name} · Verkäufe: ${backup.transactions.length}, Abschlüsse: ${backup.closings.length}${password?"":" · OHNE Passwort – bitte sicher aufbewahren"}. Die Datei liegt bei den Downloads dieses Geräts.${kcBelegfotoLesefehler?` ACHTUNG: ${kcBelegfotoLesefehler} Belegfoto${kcBelegfotoLesefehler===1?"":"s"} der Entnahmen nicht lesbar – fehlt in der Datei.`:""}`);
  }catch(err){showMessage("Sicherung fehlgeschlagen","!",`Es wurde keine Datei gespeichert: ${err&&err.message?err.message:err}`)}
}
// KC-KASSE-SICHERUNG-AN-PC (15.12.2026, Wunsch Hansi: „Knopf Sicherung an Mini-PC senden mit ID und Kassenname zur Unterscheidung“).
// Dieselbe vollständige Sicherung wie die Datei oben, nur geht sie über den vorhandenen Kassen-Dienst an den Mini-PC und liegt
// dort als <Kassen-ID>_<Kassenname>_<Datum>_<Uhrzeit>.kcbak. Der PC meldet die Prüfsumme der gespeicherten Datei zurück;
// erst wenn sie mit der hier berechneten übereinstimmt, heißt es „liegt auf dem Mini-PC“.
// KC-KASSE-SICHERUNG-ZEITBALKEN (15.12.2026, Wunsch Hansi): Balken, während die Datei hinübergeht. Er zeigt nur, was wirklich
// gemessen ist: beim Senden die übertragenen Bytes (Upload-Fortschritt des Browsers). Beim Zusammenstellen und während der
// Mini-PC speichert und prüft, gibt es keinen Messwert - dann läuft der Balken ohne Prozentzahl.
function sendeAnPcMitFortschritt(url,text,beiFortschritt){
  return new Promise((ok,nein)=>{
    const x=new XMLHttpRequest();
    x.open("POST",url);x.setRequestHeader("Content-Type","application/json");x.timeout=180000;
    x.upload.onprogress=e=>{if(e.lengthComputable)beiFortschritt(e.loaded,e.total)};
    x.upload.onload=()=>beiFortschritt(null,null);
    x.onload=()=>{let d={};try{d=JSON.parse(x.responseText)}catch(e){}ok({status:x.status,ok:x.status>=200&&x.status<300,d})};
    x.onerror=x.ontimeout=x.onabort=()=>nein(new Error("Der Mini-PC ist nicht erreichbar. Läuft das schwarze Fenster, und ist das Tablet im WLAN vom Stand?"));
    x.send(text);
  });
}
// r144 (PRUEFUNG_FUENF H8): der Sendeweg als eigene Funktion - derselbe fuer den Knopf „An den Mini-PC senden“ und fuer den
// Fernbefehl „Datenbank leeren“ (der loescht erst, wenn diese Sicherung geprueft auf dem Mini-PC liegt: Wiederherstellungspunkt).
// Wirft bei jedem Fehler; Ergebnis = Antwort des Mini-PCs ({ok, datei, ordner, verkaeufe, abschluesse, sha256}) plus kasseId.
async function kcVollsicherungAnPc(schritt=()=>{},mb=n=>(n/1048576).toFixed(1)){
  schritt("Schritt 1 von 3: Sicherung wird zusammengestellt …",null);
  if(!window.KCSyncConnection||typeof window.KCSyncConnection.buildUrl!=="function")throw new Error("Diese Kasse ist nicht mit dem Mini-PC verbunden.");
  const kasseId=window.KCSyncConnection.kasseId?.()||state.master.registerId||"KASSE",kasseName=state.master.registerName||"";
  const backup=await baueVollsicherung(),text=JSON.stringify(backup);
  const url=new URL(window.KCSyncConnection.buildUrl("/kc-sync-sicherung"));
  url.searchParams.set("registerId",kasseId);url.searchParams.set("registerName",kasseName);
  schritt("Schritt 2 von 3: Sicherung wird gesendet … 0 %",0);
  const antwort=await sendeAnPcMitFortschritt(url.toString(),text,(da,gesamt)=>{
    if(da==null)schritt("Schritt 3 von 3: Der Mini-PC speichert und prüft …",null);
    else schritt(`Schritt 2 von 3: Sicherung wird gesendet … ${Math.floor(da/gesamt*100)} % (${mb(da)} von ${mb(gesamt)} MB)`,da/gesamt);
  });
  const d=antwort.d;
  if(!antwort.ok||!d.ok)throw new Error(d.text||(antwort.status===404?"Der Mini-PC kennt diese Funktion noch nicht – bitte das schwarze Fenster schließen und neu starten (Update).":`Der Mini-PC hat abgelehnt (Fehler ${antwort.status}).`));
  if(d.sha256!==await sha256Hex(text))throw new Error("Die Datei auf dem Mini-PC stimmt nicht mit der Sicherung überein. Bitte noch einmal senden.");
  return {...d,kasseId};
}
window.kcVollsicherungAnPc=kcVollsicherungAnPc;
async function sendeVollsicherungAnPc(){
  const knopf=el("sendBackupToPc"),status=el("sendBackupToPcStatus"),balken=el("sendBackupToPcBalken");
  if(knopf.disabled)return;
  const mb=n=>(n/1048576).toLocaleString("de-DE",{minimumFractionDigits:1,maximumFractionDigits:1});
  const schritt=(text,anteil)=>{status.textContent=text;balken.hidden=false;if(anteil==null)balken.removeAttribute("value");else balken.value=Math.round(anteil*100)};
  knopf.disabled=true;
  try{
    const kasseName=state.master.registerName||"";
    const d=await kcVollsicherungAnPc((text,anteil)=>schritt(text,anteil),mb),kasseId=d.kasseId;
    status.textContent=`Zuletzt gesendet: ${new Date().toLocaleString("de-DE")} · ${d.datei}`;
    showMessage("Sicherung liegt auf dem Mini-PC","✓",`${kasseId}${kasseName?` · ${kasseName}`:""} · Verkäufe: ${d.verkaeufe}, Abschlüsse: ${d.abschluesse} · Datei ${d.datei} im Ordner ${d.ordner} · geprüft.`);
  }catch(err){
    status.textContent="Nicht gesendet.";
    showMessage("Sicherung nicht gesendet","!",`Auf dem Mini-PC liegt keine neue Sicherung: ${err&&err.message?err.message:err}`);
  }finally{knopf.disabled=false;balken.hidden=true;balken.value=0}
}
el("sendBackupToPc").onclick=sendeVollsicherungAnPc;
el("exportFullBackup").onclick=()=>{
  if(!verschluesselungVerfuegbar())return askConfirm("Sicherung ohne Passwort speichern?","Dieses Gerät ruft die Kasse über die WLAN-Adresse auf (ohne https) und kann die Datei nicht mit Passwort schützen. Die Sicherung enthält Verkäufe, Abschlüsse und Einstellungen – bitte sicher aufbewahren.",()=>speichereVollsicherung(null));
  const password=prompt("Passwort für die geschützte Sicherungsdatei:");
  if(!password||password.length<10)return showMessage("Sicherung abgebrochen","!","Das Sicherungspasswort muss mindestens 10 Zeichen haben.");
  return speichereVollsicherung(password);
};
el("selectConfigImport").onclick=()=>el("configImportFile").click();
el("configImportFile").addEventListener("change",async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    let raw=JSON.parse((await f.text()).replace(/^\uFEFF/,""));
    if(raw?.format==="KC_ENCRYPTED_V1"){
      const password=el("configImportPassword").value;
      if(!password)throw new Error("Dateipasswort fehlt");
      try{raw=await decryptObject(raw,password)}catch{throw new Error("Dateipasswort falsch oder Datei beschädigt")}
    }
    const pkg=normalizeIncomingConfig(raw),errors=validateConfig(pkg);
    if(errors.length)throw new Error(errors.join(", "));
    pendingConfigImport=pkg;
    el("configImportSummary").innerHTML=`<strong>${escapeHtml(f.name)}</strong><br>${pkg.groups.length} Warengruppen · ${pkg.products.length} Artikel · Version ${pkg.appVersion||"unbekannt"}`;
    el("applyConfigImport").disabled=false;
    appendAdminAudit("config-check","success",{message:f.name});
  }catch(err){
    pendingConfigImport=null;el("configImportSummary").textContent=`Fehler: ${err.message}`;el("applyConfigImport").disabled=true;
    appendAdminAudit("config-check","rejected",{message:`${f.name}: ${err.message}`});
  }
  e.target.value="";
});
el("applyConfigImport").onclick=()=>{
  if(!pendingConfigImport)return;
  askConfirm("Konfiguration übernehmen","Aktuelle Artikel, Preise, Warengruppen und Einstellungen werden ersetzt.",()=>{
    applyConfig(pendingConfigImport);appendAdminAudit("config-import","success");pendingConfigImport=null;el("applyConfigImport").disabled=true;
    el("configImportSummary").textContent="Konfiguration erfolgreich übernommen.";
  });
};
el("selectBackupImport").onclick=()=>el("backupImportFile").click();
el("backupImportFile").addEventListener("change",e=>{
  const f=e.target.files[0];if(!f)return;
  const r=new FileReader();r.onload=async()=>{
    try{
      let b=JSON.parse(r.result);
      if(b&&b.format==="KC_ENCRYPTED_V1"){
        if(!verschluesselungVerfuegbar())throw new Error("Diese Sicherung ist mit Passwort geschützt. Dieses Gerät kann sie nicht öffnen (kein https) – bitte am PC wiederherstellen.");
        const pw=prompt("Passwort der Sicherungsdatei:");if(!pw)throw new Error("Kein Passwort eingegeben");
        try{b=await decryptObject(b,pw)}catch(e){throw new Error("Passwort falsch oder Datei beschädigt")}
      }
      if(!b||(b.format!=="KC_MARKTKASSE_BACKUP"&&b.format!=="KCB_BACKUP_1"))throw new Error("Ungültiges Backup");
      if(b.formatVersion>=3){const copy=cloneData(b),supplied=copy.checksum;delete copy.checksum;if(!supplied||await sha256Hex(JSON.stringify(copy))!==supplied)throw new Error("Backup-Prüfsumme stimmt nicht")}
      const configErrors=validateConfig(b.config);if(configErrors.length)throw new Error(configErrors.join(" · "));
      if(!Array.isArray(b.transactions)||!Array.isArray(b.trainingTransactions||[]))throw new Error("Transaktionsdaten fehlen");
      pendingBackupImport=b;el("applyBackupImport").disabled=false;
    }catch(err){pendingBackupImport=null;showMessage("Backup ungültig","!",err.message)}
  };r.readAsText(f);
});
// Artikel aus einer Sicherung: das eingebettete Bild (embeddedImage) ist nur eine Kopie fuer den Transport. Hat der Artikel
// seinen Bildverweis (Programmdatei assets/... oder eigenes Bild), bleibt dieser; die Kopie kommt nicht in den Speicher.
function configOhneEingebetteteBilder(config){
  if(!config||!Array.isArray(config.products))return config;
  return {...config,products:config.products.map(p=>{const q={...p};if(!q.image&&q.embeddedImage)q.image=q.embeddedImage;delete q.embeddedImage;return q})};
}
el("applyBackupImport").onclick=()=>{
  if(!pendingBackupImport||state.role!=="superadmin")return showMessage("Nicht erlaubt","!","Backup-Wiederherstellung benötigt Hauptverwalter-Rechte.");
  // r144 (PRUEFUNG_FUENF H8, Regel 10): vor dem Ersetzen sichtbar machen, was verloren ginge (aeltere Sicherung).
  const kcJetzt=readTransactions(),kcNeu=pendingBackupImport.transactions||[],kcLetzte=l=>l.reduce((m,r)=>{const t=String(r.endTime||r.time||"");return t>m?t:m},"");
  const kcFehlen=kcJetzt.filter(r=>!kcNeu.some(x=>x.transactionId===r.transactionId)).length,kcLetzteJetzt=kcLetzte(kcJetzt),kcLetzteNeu=kcLetzte(kcNeu);
  const kcFrage=`Alle aktuellen lokalen Daten werden ersetzt. Jetzt: ${kcJetzt.length} Verkäufe${kcLetzteJetzt?` (letzter ${new Date(kcLetzteJetzt).toLocaleString("de-DE")})`:""} · Sicherung: ${kcNeu.length} Verkäufe${kcLetzteNeu?` (letzter ${new Date(kcLetzteNeu).toLocaleString("de-DE")})`:""}.`
    +(kcFehlen?` ACHTUNG: ${kcFehlen} Verkauf/Verkäufe auf diesem Gerät fehlen in der Sicherung und wären danach hier weg. Vorher „Sicherung an den Mini-PC senden“.`:"");
  askConfirm(kcFehlen?"Ältere Sicherung wiederherstellen?":"Backup wiederherstellen",kcFrage,async()=>{
    // KC-KASSE-SICHERUNG-RUNDLAUF (18.12.2026): Die Sicherung traegt alle Artikelbilder eingebettet (rund 40 MB). Beim
    // Zurueckspielen liefen sie in den kleinen Browser-Speicher, der Vorgang brach OHNE Meldung ab - und zwar bevor die
    // Verkaeufe geschrieben waren (0 Bons, 0 Abschluesse). Jetzt: 1. Verkaeufe und Geldbelege ZUERST, 2. Artikelbilder
    // zeigen wieder auf die Programmdateien statt doppelt im Speicher zu liegen, 3. jeder Teil einzeln, Fehler sichtbar.
    const b=pendingBackupImport,fehler=[];
    const schritt=(name,fn)=>{try{fn()}catch(err){fehler.push(`${name} (${err&&err.message?err.message:err})`);console.error("Wiederherstellung",name,err)}};
    // r144 (H8): auf das dauerhafte Speichern WARTEN - „vollständig ersetzt“ kam bisher, bevor die Verkäufe geschrieben waren.
    const kcSpeichern=async(name,rows,training)=>{try{const T=window.KCTransactionStore;if(!T)throw new Error("Umsatzspeicher fehlt");
      await T.replaceAll(training?T.STORE_TRAINING:T.STORE_SALES,rows,{loeschen:true,verbindlich:true});if(training)_trainingTxCache=rows;else _txCache=rows}
      catch(err){fehler.push(`${name} (${err&&err.message?err.message:err})`);console.error("Wiederherstellung",name,err)}};
    await kcSpeichern("Verkäufe",b.transactions||[],false);
    await kcSpeichern("Trainingsverkäufe",b.trainingTransactions||[],true);
    schritt("Stornos",()=>localStorage.setItem("kc_voids_v040",JSON.stringify(b.voids||[])));
    // KC-KASSE-BELEGFOTO-WIEDERHERSTELLEN (r140, E6): Die Fotos wurden nicht abgewartet - „vollständig ersetzt“ kam auch,
    // wenn ein Foto nicht gespeichert werden konnte. Jetzt wird gewartet und jedes fehlende Foto gemeldet.
    let fotoAblage=[];
    schritt("Entnahmen",()=>{const{ohne,fotos}=kcEntnahmenOhneFotos(b.withdrawals||[]);localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(ohne));fotoAblage=fotos.map(f=>kcBelegfotoAblegen(f.id,f))});   // KC-KASSE-BELEGFOTO-INDEXEDDB
    schritt("Rabattprotokoll",()=>localStorage.setItem("kc_discount_audit_v020",JSON.stringify(b.discountAudit||[])));
    schritt("Abschlüsse",()=>{   // KC-SICHERUNG-BEIDE-ABSCHLUSSLISTEN
      const kcFehlt=kcFehlendeAbschluesse(b);
      if(kcFehlt.length){   // Schulungs-Sicherung aus r182: die echten Abschlüsse dieses Geräts bleiben, Kennung und Modus auch
        localStorage.setItem(KC_ABSCHLUESSE_UEBUNG,JSON.stringify(b.closings||[]));
        b.config={...b.config,master:{...b.config.master,trainingMode:state.master.trainingMode===true,registerId:state.master.registerId,registerName:state.master.registerName}};
        const hier=new Set(safeArray(KC_ABSCHLUESSE_ECHT).map(c=>c&&c.closingId)),weg=kcFehlt.filter(id=>!hier.has(id)).length;
        if(weg)throw new Error(`${weg} Tagesabschlüsse fehlen in dieser Sicherung aus der Schulungskasse`);
        return;
      }
      localStorage.setItem(KC_ABSCHLUESSE_ECHT,JSON.stringify(b.closings||[]));
      if(Array.isArray(b.trainingClosings))localStorage.setItem(KC_ABSCHLUESSE_UEBUNG,JSON.stringify(b.trainingClosings));
    });
    schritt("Wechselgeld, Trinkgeld, Gutscheine, Kontobuchungen",()=>schreibeGeldAblagen(b.geldAblagen));
    schritt("Einstellungen und Artikel",()=>applyConfig(configOhneEingebetteteBilder(b.config)));
    if(!fehler.length)kcSchadenErledigt(b.geldAblagen?Object.keys(KC_GELD_ABLAGEN).filter(k=>k!=="kc_closings_schulung"||Array.isArray(b.trainingClosings)):["kc_closings",WITHDRAWAL_KEY]);
    pendingBackupImport=null;el("applyBackupImport").disabled=true;
    const fotoFehler=(await Promise.allSettled(fotoAblage)).filter(x=>x.status==="rejected");
    if(fotoFehler.length){console.error("Belegfoto wiederherstellen",fotoFehler.map(x=>x.reason));fehler.push(`${fotoFehler.length} Belegfoto${fotoFehler.length===1?"":"s"} der Entnahmen (${fotoFehler[0].reason&&fotoFehler[0].reason.message?fotoFehler[0].reason.message:fotoFehler[0].reason})`)}
    if(fehler.length)showMessage("Wiederherstellung unvollständig","!",`Nicht übernommen: ${fehler.join(" · ")}. Alles andere aus der Sicherung ist zurück. Bitte die Sicherungsdatei aufbewahren und den Verwalter informieren.`);
    else showMessage("Backup wiederhergestellt","✓","Die lokalen Daten wurden vollständig ersetzt.");
  });
};


// 28.11.2026 (Betreiber: „In der Trainingsversion habe ich keine Bons – Mehr, Letzter Bon bekomme ich keine“): Im Trainingsmodus
// landen alle Bons in der getrennten Trainingsliste; Bon-Anzeige, -Suche und -Druck lasen nur die echten Bons. Jetzt im
// Trainingsmodus die Trainingsbons (nie gemischt – echte Bons bleiben in der echten Liste, Abschluss/Berichte unberührt).
function allTransactions(){return state.master.trainingMode?readTrainingTransactions():readTransactions()}
function renderRecentBons(){
  const tx=allTransactions().slice(-5).reverse();
  el("recentBons").innerHTML=tx.map(t=>`<div class="recent-bon"><span class="recent-bon-view" data-view-bon="${escapeHtml(t.bon||t.bonNumber)}" role="button" tabindex="0" title="Bon ansehen">Bon ${escapeHtml(String(t.bon||t.bonNumber||"").padStart(6,"0"))} · ${money(t.due||t.total||0)}</span><button type="button" data-print-bon="${escapeHtml(t.bon||t.bonNumber)}">Drucken</button>${t.type!=="reversal"?`<button type="button" class="superadmin-only" data-reverse-bon="${escapeHtml(t.bon||t.bonNumber)}">Stornieren</button>`:""}</div>`).join("")||"<p>Keine Bons vorhanden.</p>";
  // Betreiber: "Letzten Bon anklicken muss ihn oeffnen" - die Bonzeile selbst oeffnet jetzt die
  // Ansicht (kein Druck), der Drucken-Knopf daneben bleibt fuer den tatsaechlichen Ausdruck.
  el("recentBons").querySelectorAll("[data-view-bon]").forEach(s=>{
    const oeffnen=()=>openBonView(s.dataset.viewBon);
    s.onclick=oeffnen;
    s.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();oeffnen()}};
  });
  el("recentBons").querySelectorAll("[data-print-bon]").forEach(b=>b.onclick=()=>printBonByNumber(b.dataset.printBon));
  el("recentBons").querySelectorAll("[data-reverse-bon]").forEach(b=>b.onclick=()=>requestCompletedReversal(b.dataset.reverseBon));
}
// Betreiber (22.09.2026): "Englische Begriffe im Bon" - die Zeile "Zahlart" zeigte bisher
// einfach den internen technischen Code in Grossbuchstaben (z.B. "COMPLAINT-REFUND",
// "CASH-BUTTON-DIRECT", "ACCOUNT-CHARGE") - nie fuer Kunden gedacht. Feste deutsche
// Bezeichnungen dafuer; unbekannte/neue Codes fallen auf "BAR" zurueck statt roh durchzureichen.
// KC-KASSE-GUTSCHEIN-BON (r139, D1): ganz mit Gutschein bezahlt stand „Zahlart VOUCHER“ auf dem Bon.
const ZAHLART_LABELS={"voucher":"GUTSCHEIN","complaint-refund":"ERSTATTUNG","ersatz-reklamation":"ERSATZ (REKLAMATION)","account-charge":"KONTO","pfand-trinkgeld":"TRINKGELD","pfand-spende":"SPENDE","internal-personal":"PERSONAL","internal-helfer":"HELFER"};
function zahlartLabel(method){
  const m=String(method||"").toLowerCase();
  if(ZAHLART_LABELS[m])return ZAHLART_LABELS[m];
  if(m.startsWith("cash")||m==="bar")return"BAR";
  if(!m)return"DIREKT";
  return m.toUpperCase();
}
// Betreiber: "Letzten Bon anklicken muss ihn oeffnen, damit man bei Kundenfragen nachsehen
// kann, was drauf steht" - vorher gab es nur den Drucken-Knopf, der sofort den echten
// Druckdialog aufriss. Jetzt erzeugt eine gemeinsame Funktion die Bon-Seite; das Ansehen
// (openBonView) oeffnet sie OHNE automatischen Druck, mit einem eigenen Drucken-Knopf darin
// fuer den Fall, dass doch ein Ausdruck gebraucht wird. printBonByNumber (bestehende
// Drucken-Knoepfe) verhaelt sich unveraendert wie vorher - sofortiger Druck.
// KC-F-N3 (22.12.2026, Prüfung fünf): Ein Storno-Bon trug keine Aufschrift, zu welchem Bon er gehört, und ein Nachdruck sah aus
// wie das Original. Jetzt: „STORNO zu Bon X“ (aus originalBon des Gegenbons) und „KOPIE – Nachdruck“, sobald der Bon schon einmal
// gedruckt wurde. Gezählt wird je Gerät (kc_bon_gedruckt_v1). Ist der Zähler nicht lesbar, steht sicherheitshalber KOPIE darauf.
const KC_BON_GEDRUCKT_KEY="kc_bon_gedruckt_v1";
function kcBonDruckZaehler(){try{const o=JSON.parse(localStorage.getItem(KC_BON_GEDRUCKT_KEY)||"{}");return o&&typeof o==="object"?o:null}catch(e){return null}}
function kcBonDruckSchluessel(t){return `${t.registerId||""}|${t.bon||t.bonNumber||""}`}
function kcBonSchonGedruckt(t){const z=kcBonDruckZaehler();return z===null?true:Number(z[kcBonDruckSchluessel(t)]||0)>0}
function kcBonGedruckt(no){const t=allTransactions().find(x=>String(x.bon||x.bonNumber)===String(no));if(!t)return;
  const z=kcBonDruckZaehler()||{},k=kcBonDruckSchluessel(t);z[k]=Number(z[k]||0)+1;
  const keys=Object.keys(z);if(keys.length>3000)keys.slice(0,keys.length-3000).forEach(x=>delete z[x]);
  try{localStorage.setItem(KC_BON_GEDRUCKT_KEY,JSON.stringify(z))}catch(e){/* Zähler nicht gespeichert: nächster Druck zeigt dann ggf. kein KOPIE – sichtbar im Systemhinweis */setSystemHint("Druckzähler konnte nicht gespeichert werden (Speicher voll?) – ein Nachdruck ist evtl. nicht als KOPIE gekennzeichnet","warn")}}
window.kcBonGedruckt=kcBonGedruckt;
function bonSeite(t,autoPrint,kopie=kcBonSchonGedruckt(t)){
  const r=state.master.receipt||{};
  const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const items=(t.items||[]).filter(item=>!item.discountLine&&item.id!=="DISCOUNT");
  // KC-MWST-PAKET (19.12.2026): MwSt-Ausweis nach Einstellung. Gerechnet vom gemeinsamen MwSt-Kern (cores/mwst-core) -
  // dieselbe Rechnung wie X-/Z-Bericht, PC-Manager und Finanzamt-Export. Personal/Helfer (kein Entgelt) ohne Ausweis.
  const mwstModus=kcBonMwstModus(),mwstKern=window.KCMwstCore,mwstAn=mwstModus!=="none"&&!!mwstKern&&!(mwstKern.istIntern?mwstKern.istIntern(t):(t.type==="personal"||t.type==="helfer"));  // KC-MWST-STORNO-INTERN (r137): auch der Storno eines Personal-/Helferbons hat keine MwSt
  const mwst=mwstAn?mwstKern.bon(t):null;
  // Bon-Umbau (Betreiber 19.12.2026: „kurz wie bei Penny“): an jeder Zeile nur ein Kennbuchstabe (A = 19 %, B = 7 %, C = 0 %) in einer
  // schmalen Spalte hinter dem Betrag; unten ein kurzer Block „Steuer % / Netto / Steuer / Brutto“. Der Buchstabe einer Zeile kommt
  // aus derselben Rechnung wie der Block (Kombi mit zwei Sätzen: „A/B“, Rabatt über zwei Sätze ebenso).
  const jeZeile=mwstAn&&mwstModus==="peritem";
  const alleSaetze=mwst?mwst.saetze.map(x=>x.satz):[];
  const bst=satz=>mwstKern.buchstabe(satz,alleSaetze);
  // Buchstaben der WARE einer Zeile (ohne ihr Pfand - das hat eine eigene Zeile mit eigenem Buchstaben)
  const zeileBst=item=>{const z=mwst?.zeilen?.find(x=>x.index===(t.items||[]).indexOf(item));if(!z)return"?";
    const k=[...z.anteile.entries()].filter(([x,v])=>x!==null&&v-(z.pfand?.get(x)||0)!==0).map(([x])=>x);return k.length?[...new Set(k)].sort((a,b)=>b-a).map(bst).join("/"):"?"};
  const satzText=item=>jeZeile?`<td class="ust">${item?.voucherCredit?"":esc(zeileBst(item))}</td>`:"";   // KC-KASSE-GUTSCHEIN-BON: eine Gutscheinzeile ist Bezahlung, kein Umsatz - kein Steuerbuchstabe (vorher „?“)
  const pfandSatzText=d=>jeZeile?`<td class="ust">${Number.isFinite(d?.taxRate)?esc(bst(d.taxRate)):"?"}</td>`:"";
  const normalRows=items.map(item=>{
    const qty=Number(item.qty||0);
    const line=Number(item.lineTotal??Number(item.price||0)*qty);
    return `<tr><td class="qty">${esc(qty)}×</td><td class="name">${esc(item.name||"Artikel")}</td><td class="sum">${money(line)}</td>${satzText(item)}</tr>`;
  }).join("");
  // 26.11.2026 (Betreiber: „auf dem Kundenbon Artikelpreis und Pfandpreis extra ausweisen … mit Zwischensummen“, KC-KASSE-BON-PFAND):
  // Jede Zeile zeigt den reinen Artikelpreis, darunter eingerückt das Pfand (aus item.deposits, so wie gebucht). Unten „Waren“, „Pfand“
  // (inkl. Pfand-Artikel und Rückgaben) und die SUMME. Gerechnet wird NUR aus den gespeicherten Beträgen; geht die Aufteilung nicht
  // genau auf (alter Bon, unbekannte Daten), druckt der Bon wie bisher – die SUMME ist immer der gebuchte Betrag.
  const cent=v=>Math.round(Number(v||0)*100);
  const pfandTeile=item=>{const m=new Map();for(const d of (Array.isArray(item.deposits)?item.deposits:[])){const p=cent(d?.price);if(!p)continue;const k=`${d?.name||"Pfand"}|${p}|${d?.taxRate??""}`;m.set(k,{name:d?.name||"Pfand",cent:p,satz:pfandSatzText(d),anzahl:(m.get(k)?.anzahl||0)+1});}return [...m.values()];};
  let warenCent=0,pfandCent=0;
  const geteilteRows=items.map(item=>{
    const qty=Number(item.qty||0),lineCent=cent(item.lineTotal??Number(item.price||0)*qty);
    const teile=pfandTeile(item),pfandJe=teile.reduce((s,t)=>s+t.cent*t.anzahl,0),pfandZeile=pfandJe*qty;
    if(String(item.category||"")==="Pfand"&&!teile.length){pfandCent+=lineCent;return `<tr><td class="qty">${esc(qty)}×</td><td class="name">${esc(item.name||"Pfand")}</td><td class="sum">${money(lineCent/100)}</td>${satzText(item)}</tr>`;}
    warenCent+=lineCent-pfandZeile;pfandCent+=pfandZeile;
    return `<tr><td class="qty">${esc(qty)}×</td><td class="name">${esc(item.name||"Artikel")}</td><td class="sum">${money((lineCent-pfandZeile)/100)}</td>${satzText(item)}</tr>`
      +teile.map(t=>{const n=t.anzahl*qty;return `<tr class="pfand"><td></td><td class="name">+ ${esc(t.name)}${n>1?` <small>${esc(n)} × ${money(t.cent/100)}</small>`:""}</td><td class="sum">${money(t.cent*n/100)}</td>${t.satz}</tr>`;}).join("");
  }).join("");
  const discountRows=(t.items||[]).filter(item=>item.discountLine).map(item=>
    `<tr class="discount"><td></td><td>${esc(item.name||"Rabatt")}</td><td class="sum">${money(Number(item.lineTotal??item.price??0))}</td>${satzText(item)}</tr>`
  ).join("");

  const gross=Number(t.grossDue??t.total??t.due??0);
  const discount=Number(t.discount?.amount||0);
  const due=Number(t.due??t.total??0);
  const given=Number(t.given||0);
  const change=Number(t.change||0);
  const date=new Date(t.time||t.endTime||Date.now());
  // nur wenn Waren + Pfand genau den gebuchten Betrag vor Rabatt ergeben, wird geteilt gedruckt
  const geteilt=pfandCent!==0&&Math.abs(warenCent+pfandCent-cent(discount)-cent(due))<=1;

  const page=`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Bon ${esc(t.bon||t.bonNumber)}</title>
  <style>
    @page{size:80mm auto;margin:3mm 4mm 4mm}
    *{box-sizing:border-box}
    /* Betreiber (22.09.2026): "Bon laeuft links aus dem Rahmen" - html/body/.bon waren
       unabhaengig vom Anzeigekontext fest auf 72mm Bondrucker-Breite gesetzt. Am Bildschirm
       (Druckvorschau UND die reine Ansehen-Funktion) ist das nicht noetig und lief bei einem
       schmaleren Popup-Fenster als vorgesehen aus dem sichtbaren Rahmen. Jetzt am Bildschirm
       eine bequeme, sich anpassende Breite, exakt 72mm nur noch beim tatsaechlichen Druck. */
    html,body{width:min(92vw,380px);margin:0;padding:0;background:#fff;color:#000;overflow-x:hidden}
    body{font-family:"Courier New",monospace;font-size:10pt;line-height:1.22}
    .bon{width:100%}
    header{text-align:center;margin-bottom:2.5mm}
    h1{font-size:14pt;margin:0} h2{font-size:11pt;margin:1mm 0 0}
    .meta{font-size:8.8pt;margin:2mm 0}
    .rule{border-top:1px dashed #000;margin:2mm 0}
    table{width:100%;border-collapse:collapse;table-layout:fixed}
    td{padding:.7mm 0;vertical-align:top}
    .qty{width:10mm}.name{padding-right:2mm;overflow-wrap:anywhere}.sum{width:22mm;text-align:right;white-space:nowrap}
    .discount td{font-size:8.8pt}
    .pfand td{font-size:8.8pt;padding-top:0}.pfand .name{padding-left:3mm}.pfand small{display:block;white-space:nowrap;font-size:8pt;margin-left:1.6em}
    .line{display:flex;justify-content:space-between;gap:3mm;margin:.7mm 0}
    .total strong{font-size:13pt}
    td.ust{width:6mm;text-align:right;font-size:8.4pt;padding-left:1mm}
    table.mwst{font-size:8.4pt;margin-top:1mm}table.mwst th{font-weight:400;text-align:right;padding:.3mm 0}table.mwst th:first-child,table.mwst td:first-child{text-align:left}table.mwst td{text-align:right;padding:.2mm 0}table.mwst tr.gesamt td{border-top:1px solid #000}
    .kc-bon-details{display:block;width:100%;margin:2mm 0;padding:8px;border:1px solid #334155;border-radius:8px;background:#f1f5f9;font:700 13px Arial,sans-serif;cursor:pointer}
    .details.zu{display:none}
    .anschrift{font-size:8.8pt;margin-top:1mm}.tse{font-size:7.6pt;overflow-wrap:anywhere;margin:1mm 0}.tse-qr{display:block;width:48mm;max-width:100%;margin:2mm auto 0;image-rendering:pixelated}
    footer{text-align:center;margin-top:4mm;font-size:9pt}
    @media screen{body{margin:64px auto 8px;border:1px solid #ccc;padding:4mm;box-shadow:0 2px 12px #0002}}
    @media print{html,body{width:72mm!important;max-width:72mm!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important}.bon{width:72mm!important}.kc-bon-druckknopf,.kc-bon-zurueck,.kc-bon-hinweis,.kc-bon-details{display:none!important}.details.zu{display:block!important}}
    /* Betreiber (02.10.2026): "oben rechts ist ein Druckbutton, aber dort muss es auch einen Zurueck-Button
       geben, sonst komme ich aus dem Bild nicht mehr raus" - auf dem Tablet (Vollbild) hat das Bon-Fenster
       keine Browserleiste. Zurueck schliesst das Fenster; klappt das nicht, Hinweis statt Sackgasse. */
    .kc-bon-zurueck{position:fixed;top:8px;left:8px;padding:10px 16px;font-size:14px;font-weight:800;border:2px solid #334155;border-radius:8px;background:#fff;color:#111;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);font-family:Arial,sans-serif}
    .kc-bon-hinweis{position:fixed;top:58px;left:8px;right:8px;padding:8px 12px;border-radius:8px;background:#fef3c7;color:#78350f;font:700 13px Arial,sans-serif}
    .kc-bon-druckknopf{position:fixed;top:8px;right:8px;padding:10px 16px;font-size:14px;font-weight:800;border:0;border-radius:8px;background:#166534;color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3)}
  </style></head><body><button type="button" class="kc-bon-zurueck" onclick="kcBonZurueck()">← Zurück zur Kasse</button><div class="kc-bon-hinweis" id="kcBonHinweis" hidden>Bitte dieses Fenster schließen (oben ✕), dann ist die Kasse wieder da.</div><script>function kcBonZurueck(){try{if(window.opener&&!window.opener.closed)window.opener.focus()}catch(e){}try{window.close()}catch(e){}setTimeout(function(){if(!window.closed){if(history.length>1)history.back();else document.getElementById("kcBonHinweis").hidden=false}},300)}<\/script>${autoPrint?"":`<button type="button" class="kc-bon-druckknopf" onclick="try{window.opener&&window.opener.kcBonGedruckt&&window.opener.kcBonGedruckt(${esc(JSON.stringify(String(t.bon||t.bonNumber)))})}catch(e){};window.print()">🖨 Drucken</button>`}<main class="bon">
    <header>${r.header!==false?`<h1>${esc(r.head1||state.master.clubName)}</h1><h2>${esc(r.head2||state.master.eventName)}</h2>`:""}${kcBonAnschrift().length?`<div class="anschrift">${r.header===false||(r.head1&&r.head1!==state.master.clubName)?`${esc(state.master.clubName)}<br>`:""}${kcBonAnschrift().map(esc).join("<br>")}</div>`:""}</header>
    ${kopie?`<div class="kc-bon-kopie" style="text-align:center;font-weight:800;border:2px solid #000;margin:4px 0;padding:2px;">KOPIE – Nachdruck</div>`:""}
    ${t.type==="reversal"?`<div class="kc-bon-storno" style="text-align:center;font-weight:800;margin:4px 0;">STORNO zu Bon ${esc(t.originalBon||"?")}</div>`:""}
    <section class="meta">
      <div>${esc(state.master.registerName)} · Bon ${esc(t.bon||t.bonNumber)}</div>
      <div>${date.toLocaleDateString("de-DE")} · ${date.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})}</div>
    </section>
    <div class="rule"></div>
    <table><tbody>${geteilt?geteilteRows:normalRows}${discountRows}</tbody></table>
    <div class="rule"></div>
    ${geteilt?`<div class="line"><span>Waren</span><span>${money(warenCent/100)}</span></div>${discount>0?`<div class="line"><span>Rabatt</span><span>− ${money(discount)}</span></div>`:""}<div class="line"><span>Pfand</span><span>${money(pfandCent/100)}</span></div>`
      :discount>0?`<div class="line"><span>Zwischensumme</span><span>${money(gross)}</span></div><div class="line"><span>Rabatt</span><span>− ${money(discount)}</span></div>`:""}
    <div class="line total"><strong>SUMME</strong><strong>${money(due)}</strong></div>
    <div class="line"><span>Zahlart</span><span>${esc(zahlartLabel(t.method||t.payment))}</span></div>
    ${given>0?`<div class="line"><span>Gegeben</span><span>${money(given)}</span></div>`:""}
    ${change>0?`<div class="line"><span>Rückgeld</span><span>${money(change)}</span></div>`:""}
    ${!autoPrint?`<button type="button" class="kc-bon-details" onclick="var d=document.getElementById('kcBonDetails');d.classList.toggle('zu');this.textContent=d.classList.contains('zu')?'Details ▾ (MwSt, Bediener)':'Details ▴ ausblenden'">Details ▾ (MwSt, Bediener)</button>`:""}
    <section class="details${autoPrint?"":" zu"}" id="kcBonDetails">
    ${mwst&&(mwst.saetze.length||mwst.ohneSteuersatz)?`<div class="rule"></div><table class="mwst"><thead><tr><th>Steuer %</th><th>Netto</th><th>Steuer</th><th>Brutto</th></tr></thead><tbody>${mwst.saetze.map(x=>`<tr><td>${esc(bst(x.satz))}= ${esc(mwstKern.prozent(x.satz))}</td><td>${money(x.netto)}</td><td>${money(x.steuer)}</td><td>${money(x.brutto)}</td></tr>`).join("")}${mwst.ohneSteuersatz?`<tr><td colspan="3">ohne Steuersatz-Angabe</td><td>${money(mwst.ohneSteuersatz)}</td></tr>`:""}${mwst.saetze.length>1||mwst.ohneSteuersatz?`<tr class="gesamt"><td>Gesamt</td><td>${money(mwst.netto)}</td><td>${money(mwst.steuer)}</td><td>${money(mwst.brutto)}</td></tr>`:""}</tbody></table>`:""}
    <div class="rule"></div><div class="meta">${esc(state.master.registerName)} · Bon ${esc(t.bon||t.bonNumber)} · Bediener: ${esc(belegBediener(t))}</div>
    <div class="meta">Kassen-ID: ${esc(t.registerId||state.master.registerId||"?")}${kcBonBeginn(t)?`<br>Beginn ${esc(kcBonBeginn(t))} · Ende ${esc(kcUhrzeit(t.endTime||t.time))}`:""}</div>
    ${kcBonTse(t,esc)}
    </section>
    ${t.type==="refund"?`<div class="rule"></div><strong>REKLAMATION: ${esc(t.complaint?.reason||t.reason||"")}</strong>`:""}
    <footer>${esc(r.foot1||"Vielen Dank!")}</footer>
  </main>${autoPrint?'<script>window.onload=()=>setTimeout(()=>window.print(),120)<\/script>':""}</body></html>`;
  return page;
}
function oeffneBonFenster(no,autoPrint){
  const t=allTransactions().find(x=>String(x.bon||x.bonNumber)===String(no));
  if(!t)return showMessage("Bon nicht gefunden","!",`Bon ${no} wurde nicht gefunden.`);
  const page=bonSeite(t,autoPrint);
  if(autoPrint)kcBonGedruckt(no);   // KC-F-N3: ab jetzt ist jeder weitere Druck eine KOPIE
  const w=window.open("","_blank","width=420,height=760");
  if(!w)return setSystemHint("Bon konnte nicht geöffnet werden - Popup wurde vom Browser blockiert","warn");
  w.document.open();w.document.write(page);w.document.close();
}
function printBonByNumber(no){oeffneBonFenster(no,true)}
function openBonView(no){oeffneBonFenster(no,false)}
el("productInfoDetailsBtn").onclick=openFullProductInfo;

el("printBonBtn").onclick=()=>{renderRecentBons();el("bonSearchResult").innerHTML="";el("bonPrintDialog").showModal()};
el("bonSearchBtn").onclick=()=>{const n=el("bonSearchInput").value.trim(),t=allTransactions().find(x=>String(x.bon||x.bonNumber).padStart(6,"0")===n.padStart(6,"0"));el("bonSearchResult").innerHTML=t?`<div class="recent-bon"><span class="recent-bon-view" id="foundBonView" role="button" tabindex="0" title="Bon ansehen">Bon ${n.padStart(6,"0")} · ${money(t.due||t.total||0)}</span><button type="button" id="printFoundBon">Drucken</button>${t.type!=="reversal"?'<button type="button" id="reverseFoundBon" class="superadmin-only">Stornieren</button>':""}</div>`:"<p>Bon nicht gefunden.</p>";if(t){const oeffnen=()=>openBonView(t.bon||t.bonNumber);el("foundBonView").onclick=oeffnen;el("foundBonView").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();oeffnen()}};el("printFoundBon").onclick=()=>printBonByNumber(t.bon||t.bonNumber);if(el("reverseFoundBon"))el("reverseFoundBon").onclick=()=>requestCompletedReversal(t.bon||t.bonNumber)}};
// 26.11.2026 KC-MANAGER-VERKAEUFE-ABHOLEN: Storno- und Reklamations-Bons gehen wie jeder Verkauf ueber den sicheren Weg
// (Mini-PC -> Manager-Dienst), damit die Auswertung im PC-Manager sie automatisch mitzaehlt. Erst NACH dem Speichern, Fehler
// werden nur protokolliert - die Buchung selbst ist davon nie betroffen.
// 26.11.2026 KC-BON-SCHLANK: Der Manager-Dienst nimmt je Meldung höchstens 8 KB an, sonst lehnt er sie DAUERHAFT ab. Ein Bon mit mehr als
// etwa 16 Artikelzeilen ist größer und fehlte dann im PC-Manager. Nur dann wird eine schlanke Fassung geschickt - genau die Felder,
// die der PC-Manager übernimmt (KCSalesImportCore.transaction/item); auf dem Tablet bleibt der vollständige Bon.
// KC-KASSE-STEUERSATZ-AM-BON: Der Steuersatz des Artikels wird beim Verkauf in die Bonzeile geschrieben (Feld taxRate, in Prozent),
// damit der Finanzamt-Export ihn nicht nachtraeglich aus dem Artikelstamm nehmen muss. Ist am Artikel kein Steuersatz hinterlegt
// (z. B. "Divers"), bleibt das Feld weg - es wird nichts geraten. Rabatt- und Gutscheinzeilen bekommen keinen Steuersatz.
// Das automatische Pfand einer Zeile bekommt den Steuersatz der Ware (bei Paketen: des Bestandteils).
// KC-RECHEN-TUEV (r131): "Divers" (Freie Zahlung) bekommt den Steuersatz, der am Artikel "Freie Zahlung" oder in den Bon-Einstellungen
// ("Steuersatz für Divers", Kasse und PC-Manager) eingestellt ist. Ohne Einstellung bleibt es wie bisher: kein Satz, nichts geraten,
// auf dem Bon sichtbar als "ohne Steuersatz-Angabe".
function kcDiversSatz(){const v=(state.master.receipt||{}).diversSatz;if(v===undefined||v===null||v==="")return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100?n:null}
function kcSteuersatz(id){const k=String(id||"").replace(/^REFUND-/,""),a=PRODUCTS.find(p=>p.id===(k==="divers"?"freie-zahlung":k));if(k==="divers"&&(!a||a.taxRate===undefined||a.taxRate===null||a.taxRate===""))return kcDiversSatz();if(!a||a.taxRate===undefined||a.taxRate===null||a.taxRate==="")return null;const n=Number(a.taxRate);return Number.isFinite(n)&&n>=0&&n<=100?n:null}
// KC-REKLAMATION-STEUERSATZ-VOM-BON (r178, Prüfung 9, K5): Eine Erstattungszeile mit Bon-Bezug behält den Steuersatz des Original-Bons
// (taxRate bzw. satzGewichte, gesetzt beim Vormerken). Vorher wurde er hier mit dem HEUTIGEN Satz des Artikels überschrieben.
function kcMitSteuersatz(item){try{if(!item||item.discountLine||item.voucherCredit)return item;
  if(item.refund&&item.complaint?.bonTransactionId)return item;
  if(Array.isArray(item.components)&&item.components.length){item.components=item.components.map(c=>{const t=kcSteuersatz(c.id),{satzBeimErfassen:s,...ohne}=c;/* KC-KOMBI-STEUERSATZ-BEIM-ERFASSEN (r182): liefert der Stamm keinen Satz mehr (Bestandteil gelöscht/umnummeriert), gilt der vom Erfassen; das Hilfsfeld bleibt nie im Bon */return t!==null?{...ohne,taxRate:t}:Number.isFinite(s)?{...ohne,taxRate:s}:ohne});const s=new Set(item.components.map(c=>Number.isFinite(c.taxRate)?c.taxRate:"?"));if(s.size===1&&!s.has("?"))item.taxRate=[...s][0];
    if(Array.isArray(item.deposits))item.deposits=item.deposits.map(d=>{const c=item.components.find(x=>x.id===d?.componentId);return c&&Number.isFinite(c.taxRate)?{...d,taxRate:c.taxRate}:d});return item}
  const t=kcSteuersatz(item.id);if(t!==null){item.taxRate=t;
    // Pfand folgt dem Steuersatz der Ware, zu der es gehoert (Glühwein 19 % -> Glaspfand 19 %, Speise 7 % -> Geschirrpfand 7 %).
    if(Array.isArray(item.deposits))item.deposits=item.deposits.map(d=>({...d,taxRate:t}))}
  // KC-STEUERSATZ-BEIM-ERFASSEN (r180, elfte Prüfung): Wird der Artikel aus dem Stamm gelöscht, während er im offenen Bon liegt, stand die
  // Zeile ohne Steuersatz im Bon. Jetzt gilt dann der Satz vom Zeitpunkt des Erfassens (nur wenn der Stamm keinen mehr liefert).
  else if(Number.isFinite(item.satzBeimErfassen)){const s=item.satzBeimErfassen;item.taxRate=s;if(Array.isArray(item.deposits))item.deposits=item.deposits.map(d=>({...d,taxRate:s}))}
  delete item.satzBeimErfassen}catch(e){console.warn("Steuersatz am Bon",e)}return item}
// KC-REKLAMATION-BEZUG-AM-BON (r178, Prüfung 9): Ein Bon mit Erstattungen über den Bon merkt sich, zu welchen Bons sie gehören
// (höchstens 6). Der Bezug stand bisher nur an der Zeile und ging auf dem Weg in den PC-Manager und in den Finanzamt-Export verloren.
function kcReklamationBezugAmBon(items){const ids=[],bons=[];(items||[]).forEach(i=>{const c=i?.complaint;if(c?.bonTransactionId&&!ids.includes(String(c.bonTransactionId))&&ids.length<6){ids.push(String(c.bonTransactionId));if(c.reference)bons.push(String(c.reference)+(c.bonRegisterId?` (${c.bonRegisterId})`:""))}});return ids.length?{complaintOfIds:ids.join(","),complaintOfBons:bons.join(", ")}:{}}
function kcSchlankerBon(rec){const o={kcSchlank:2};for(const k of ["transactionId","bon","bonNumber","time","endTime","startTime","registerId","registerName","operator","kasseBuild","type","training","method","payment","helperGroup","voucherCode","due","total","grossDue","originalTransactionId","originalBon","originalType","complaintOfIds","complaintOfBons"])if(rec[k]!==undefined&&rec[k]!==null)o[k]=rec[k];
  o.items=(Array.isArray(rec.items)?rec.items:[]).map(i=>{const x={id:i.id,name:i.name,qty:i.qty,price:i.price};if(i.category)x.category=i.category;const leih=Array.isArray(i.leihPfand)?i.leihPfand.length:Number(i.leih||0);if(leih)x.leih=leih;if(i.discountLine)x.discountLine=true;if(Number.isFinite(i.taxRate))x.taxRate=i.taxRate;
    // KC-STEUERSATZ-PFAND-KOMBI (19.12.2026, zweite Prüfung Paket 4): Zeilenbetrag, Pfand mit Steuersatz und das Kennzeichen
    // "Kombi mit verschiedenen Sätzen" fielen im schlanken Bon weg - der Finanzamt-Export nahm dann den heutigen Artikelstamm.
    if(Number.isFinite(Number(i.lineTotal))&&i.lineTotal!==null&&i.lineTotal!=="")x.lineTotal=Number(i.lineTotal);
    // KC-SCHLANK-GUTSCHEIN-PFAND (r142, G6): Gutschein-Kennzeichen, Reklamation und die Kennung/den Namen des Pfandteils mitgeben.
    // Ohne sie zählte der PC-Manager eine Gutschein-Zeile als Ware (Umsatz 0, Export −6,00 Schlüssel 7) und Pfand unter „Sonstiges“.
    if(i.voucherCredit)x.voucherCredit={code:String(i.voucherCredit.code||"").slice(0,40)};if(i.gutschein)x.gutschein=true;if(i.refund)x.refund=true;
    // KC-REKLAMATION-ANDERE-KASSE (r197): Bezug der Erstattung mitgeben, sonst weiß der Kassen-PC nicht, welche Bon-Zeile verbraucht ist.
    if(i.refund&&i.complaint?.bonTransactionId)x.complaint={bonTransactionId:i.complaint.bonTransactionId,bonZeile:i.complaint.bonZeile,...(i.complaint.anspruchId?{anspruchId:i.complaint.anspruchId}:{})};
    if(Array.isArray(i.deposits)){const d=i.deposits.filter(e=>Number(e?.price)).map(e=>{const y={price:Number(e.price)};if(Number.isFinite(e.taxRate))y.taxRate=e.taxRate;if(e.id)y.id=String(e.id).slice(0,30);if(e.name)y.name=String(e.name).slice(0,30);return y});if(d.length)x.deposits=d}
    if(!Number.isFinite(i.taxRate)&&Array.isArray(i.components)&&i.components.length&&i.components.every(c=>Number.isFinite(c?.taxRate))&&new Set(i.components.map(c=>c.taxRate)).size>1)x.mischsatz=true;
    if(i.portionFactor===0.5)x.portionFactor=0.5;
    // KC-MWST-PAKET: Kombi mit verschiedenen Sätzen wird nach den Einzelpreisen aufgeteilt - die Gewichte reisen mit;
    // Rabatt-Bezug (key/sourceItemKey), damit ein Positionsrabatt die richtige Ware mindert.
    const gw=globalThis.KCMwstCore?.satzGewichte?.(i);if(!Number.isFinite(i.taxRate)&&gw&&gw.length>1)x.satzGewichte=gw;
    if(i.key)x.key=String(i.key).slice(0,60);if(i.sourceItemKey)x.sourceItemKey=String(i.sourceItemKey).slice(0,60);if(Array.isArray(i.sourceItemKeys)&&i.sourceItemKeys.length)x.sourceItemKeys=i.sourceItemKeys.slice(0,60).map(k=>String(k).slice(0,60));return x});
  if(Array.isArray(rec.voucherPayments)&&rec.voucherPayments.length)o.voucherPayments=rec.voucherPayments.map(v=>({code:String(v?.code||"").slice(0,40),amount:Number(v?.amount||0)}));
  // Grenze der Meldung (8 KB): wird es zu groß, zuerst die Pfand-Namen weglassen (die Kennung reicht zur Zuordnung).
  if(JSON.stringify(o).length>7800)o.items.forEach(x=>(x.deposits||[]).forEach(y=>{if(y.id)delete y.name}));
  // r142 (Nachprüfung G): harte Grenze. Reicht das nicht, werden die Artikeltexte gekürzt (die Kennung bleibt). Ist es dann
  // immer noch zu groß, sendet kcSicherMelden den Bon nicht (der Kassen-PC lehnt über 8 KB ab) und meldet es sichtbar.
  if(JSON.stringify(o).length>7800)o.items.forEach(x=>{if(x.name!==undefined)x.name=String(x.name??"").slice(0,24)});
  // kcSchlank 2 = gekürzt ab r142, mit Pfand-Kennung und ½-Angabe (alte gekürzte Bons: true, ohne diese Angaben).
  return o}
function kcSicherMelden(rec){try{if(rec&&!rec.training&&window.KCSyncLiveEvent?.recordReliable){const p=!rec.kcArt&&JSON.stringify(rec).length>7500?kcSchlankerBon(rec):rec;
  if(p.kcSchlank&&JSON.stringify(p).length>7800){console.error("Nachreichen: Bon zu groß",rec.bon);try{setSystemHint(`Bon ${rec.bon} ist zu groß für die Meldung an den Kassen-PC (über 8 KB). Er ist in der Kasse gespeichert und kommt nur mit der Sicherung an den Kassen-PC.`,"warn")}catch(err){}return}
  Promise.resolve(window.KCSyncLiveEvent.recordReliable("sale",p)).catch(err=>console.error("Nachreichen",err))}}catch(err){console.error("Nachreichen",err)}}
// 26.11.2026 KC-MANAGER-TRINKGELD-ENTNAHME (Betreiber: „Ja aber vorsichtig“): Trinkgeld und Entnahmen ebenfalls über den sicheren Weg.
// Bewusst als bekannte Meldungsart "sale" mit Kennzeichen kcArt - jeder Manager-Dienst nimmt sie an (unbekannte Arten lehnt er
// dauerhaft ab), der Mini-PC braucht kein Update. Ältere PC-Manager übergehen sie (keine Bon-Positionen). Belegfoto nie mitsenden
// (Grenze 8 KB je Meldung); "id" = eigene Kennung, damit die Warteschlange des Tablets sie nie mit einem Bon verwechselt.
function kcSicherMeldenBeleg(art,record){try{if(!record||record.training)return;const p={...cloneData(record),kcArt:art};delete p.receiptAttachment;
  if(art==="entnahme")p.id=record.withdrawalId;if(!p.id)return;
  if(JSON.stringify(p).length>7000){p.note=String(p.note||"").slice(0,80);if(p.complaint)p.complaint={...p.complaint,articles:(p.complaint.articles||[]).slice(0,10),...((p.complaint.articles||[]).length>10?{artikelGekuerzt:true}:{})};}
  if(JSON.stringify(p).length>7800)return console.error("Nachreichen: Beleg zu groß",art,p.id);
  kcSicherMelden(p)}catch(err){console.error("Nachreichen",err)}finally{kcTseSignieren(record,art)}}
// KC-KASSE-TSE-ALLE-VORGAENGE (r170): Storno, Reklamation, Trinkgeld und Entnahme bekommen wie der Verkauf eine TSE-Signatur. Ohne
// eingeschaltete TSE passiert nichts. Ein Fehler hier berührt die Buchung nie.
function kcTseSignieren(record,art){if(!record||record.training||state.master.tseEntwicklungAktiv!==true)return;try{window.KCTseRelay?.signiereVorgang(record,art)}catch(err){console.warn("TSE-Relay",err)}}
// r142 (G8): seit der Gegenbon verbindlich (mit await) gespeichert wird, schuetzt eine Sperre je Bon vor einem zweiten Storno
// desselben Bons waehrend des Speicherns (Doppeltipp) - die Pruefung "bereits storniert" saehe den Gegenbon sonst noch nicht.
const kcStornoLaeuft=new Set();
async function reverseCompletedTransaction(original,reason){
  const sperre=String(original?.transactionId||original?.bon||"");
  // r142 (Nachpruefung G): wie completeSale - in einem zweiten Fenster derselben Kasse wird nicht storniert (die Sperre je Bon
  // gilt nur innerhalb eines Fensters; zwei Fenster haetten denselben Bon zweimal storniert).
  if(window.KCKasseFenster?.gesperrt?.())throw new Error("Diese Kasse ist in einem anderen Fenster geöffnet. Bitte dort weiterarbeiten oder hier „Hier weiterarbeiten“ wählen.");
  if(kcStornoLaeuft.has(sperre))throw new Error("Dieser Bon wird gerade storniert.");
  kcStornoLaeuft.add(sperre);
  try{return await kcStornoBuchen(original,reason)}finally{kcStornoLaeuft.delete(sperre)}
}
async function kcStornoBuchen(original,reason){
  await _txHydrated;
  // KC-REKLAMATION-ANDERE-KASSE (r197): Wurde über diesen Bon an einer anderen Kasse reklamiert? Kassen-PC weg = Storno geht, aber mit Hinweis.
  const reklamationGeprueft=original?.training||original?.type!=="sale"||!window.KCReklamationFremd?true:await window.KCReklamationFremd.auffrischen([String(original.transactionId||"")]);
  // KC-KASSE-STORNO-TRAINING (18.12.2026): Ein Trainingsbon (T-Nummer) darf nie einen echten Gegenbon erzeugen - der stand sonst
  // mit echter Bonnummer als Minus-Umsatz im Abschluss. Trainingsbons zaehlen ohnehin nicht; sie werden nicht storniert.
  if(original?.training||/^T-/.test(String(original?.bon||original?.bonNumber||"")))throw new Error("Das ist ein Trainingsbon. Trainingsbons zählen nicht zum Umsatz und werden nicht storniert.");
  // r142 (G8): Kopie - readTransactions() ist der Zwischenspeicher selbst; ohne Kopie stand der Gegenbon schon vor dem verbindlichen Speichern darin.
  const start=readTransactions(),rows=[...start];if(rows.some(row=>row.type==="reversal"&&row.originalTransactionId===original.transactionId))throw new Error("Dieser Bon wurde bereits vollständig storniert.");
  // KC-STORNO-NACH-REKLAMATION (r178, Prüfung 9, K1): nach einer Reklamation über diesen Bon kein Storno – das Geld ginge zweimal raus.
  {const rekSperre=kcStornoReklamationSperre(original,rows);if(rekSperre)throw new Error(rekSperre)}
  // r142 (Nachpruefung G, Punkt 1): erst die offenen Schritte dieses Bons nachtragen (Gutschein-Abzug, Kontobelastung).
  if(kcNachtragFuerBon(original.transactionId))throw new Error("Zu diesem Bon ist noch nicht alles gespeichert (Speicher voll: Gutschein-Abzug oder Kontobuchung). Erst Platz schaffen, dann noch einmal stornieren – es wurde nichts storniert.");
  const originalMethod=String(original.method||original.payment||"");
  let linkedAccountEvent=null;
  if(originalMethod==="account-charge"){
    const accountEvents=kcEvents();
    linkedAccountEvent=accountEvents.find(e=>e.transactionId===original.transactionId)||null;
    if(linkedAccountEvent&&["invoiced","paid"].includes(linkedAccountEvent.status)){
      throw new Error(linkedAccountEvent.status==="paid"
        ?"Diese Kontobuchung ist bereits bezahlt. Dafür ist eine Gutschrift erforderlich; ein Vollstorno ist gesperrt."
        :"Diese Kontobuchung ist bereits in Rechnung gestellt. Dafür ist eine Gutschrift erforderlich; ein Vollstorno ist gesperrt.");
    }
  }
  const current=bonText(),endTime=new Date().toISOString(),previousHash=rows[rows.length-1]?.recordHash||null,due=-Number(original.due??original.total??0);
  const rec={transactionId:crypto.randomUUID(),formatVersion:4,bon:current,bonNumber:current,startTime:endTime,time:endTime,endTime,registerId:state.master.registerId,registerName:state.master.registerName,operator:state.master.operatorName,kasseBuild:KC_BON_BUILD,type:"reversal",training:false,...(original.voucherCode?{voucherCode:original.voucherCode}:{}),method:original.method||original.payment||"reversal",payment:original.payment||original.method||"reversal",due,total:due,dueCents:toCents(due),given:0,givenCents:0,change:0,changeCents:0,depositRule:original.depositRule,items:(original.items||[]).map(item=>{const originalQty=Number(item.qty||0),originalLine=Number(item.lineTotal??Number(item.price||0)*originalQty);return {...cloneData(item),qty:-originalQty,lineTotal:-originalLine}}),originalTransactionId:original.transactionId,originalBon:original.bon||original.bonNumber,reason:safeText(reason,300),previousHash};
  // 08.10.2026 Gutschein: Anteil im Gegenbon negativ fuehren (Umsatz geht auf 0) und das Guthaben
  // wieder auf den Gutschein buchen - bei Teilzahlung (voucherPayments) und bei Vollzahlung (method voucher).
  if(Array.isArray(original.voucherPayments)&&original.voucherPayments.length)rec.voucherPayments=original.voucherPayments.map(v=>({code:v.code,amount:-Math.abs(Number(v.amount||0))}));
  if(original.type)rec.originalType=original.type;
  rec.recordHash=await sha256Hex(canonicalTransaction(rec));rows.push(rec);
  // KC-KASSE-STORNO-VERBINDLICH (r142, G8): der Gegenbon wurde nur im Hintergrund gespeichert, die Gegenbuchungen liefen sofort.
  // Schlug das Speichern fehl, fehlte nach dem Neuladen der Gegenbon, die Gegenbuchungen blieben - das Soll war zu niedrig.
  // Jetzt wie bei Verkauf und Reklamation: erst verbindlich speichern, dann alles Weitere. Wirft es, ist nichts gebucht.
  if(!window.KCTransactionStore)throw new Error("Dauerhafter Umsatzspeicher fehlt");
  await window.KCTransactionStore.replaceAll(window.KCTransactionStore.STORE_SALES,rows,{verbindlich:true});
  // r142 (Nachpruefung G): kam waehrend des Wartens etwas dazu (Nachladen nach der PIN), wird es zusammengefuehrt statt
  // ueberschrieben - wie beim Nachladen selbst - und der zusammengefuehrte Stand nachgespeichert.
  if(_txCache===start)_txCache=rows;else{const T=window.KCTransactionStore;saveTransactions(T.inBuchungsreihenfolge(T.mergeRows(rows,_txCache)))}
  // KC-KASSE-STORNO-SPEICHER-VOLL (r140, E3): Bisher kam die Bonnummer erst ganz am Ende, davor ungeschützte Schreibzugriffe.
  // Bei vollem Speicher brach der Storno nach dem Gegenbon ab: Trinkgeld-Gegenbuchung fehlte (Überschuss im Abschluss),
  // die Reklamationsauszahlung blieb stehen, das Mitglied blieb belastet und der nächste Bon bekam die Nummer des Gegenbons.
  // Jetzt: Bonnummer sofort weiterzählen, jeder Folgeschritt einzeln geschützt und bei Fehlschlag vorgemerkt und sichtbar gemeldet.
  state.master.nextBon++;
  const probleme=[],schritt=(was,f)=>{if(!kcNachtragSchritt(`Storno ${rec.bon}: ${was}`,f))probleme.push(was)},still=(was,f)=>{try{f()}catch(err){console.error(`Storno ${rec.bon}: ${was}`,err)}};
  schritt("Bonnummer",()=>saveMaster());
  // KC-GUTSCHEIN-STORNO (r142, G1+G4): Gutschriften tragen jetzt eine feste id (Gegenbon + Code bzw. Einloesung) und sind damit
  // wiederholbar wie die anderen Schritte - bei vollem Speicher wird nachgetragen statt nur gemeldet. Teilzahlungen, die schon
  // ueber voucherPayments gutgeschrieben sind, nimmt gutschreibenFuerBon aus (vorher doppelte Gutschrift).
  if(!original.training&&window.KCGutschein?.gutschreiben){
    const ob=String(original.bon||original.bonNumber||""),G=window.KCGutschein,fehler=r=>{if(r&&r.nichtGespeichert)throw new Error(r.grund)};
    (original.voucherPayments||[]).forEach(v=>schritt(`Gutschein-Gutschrift ${v.code}`,()=>fehler(G.gutschreiben(v.code,Number(v.amount||0),{bon:rec.bon,originalBon:ob,id:`${rec.transactionId}:${v.code}`}))));
    if(originalMethod==="voucher")schritt("Gutschein-Gutschrift",()=>(G.gutschreibenFuerBon(ob,{bon:rec.bon,id:rec.transactionId,registerId:original.registerId||"",ohne:original.voucherPayments||[]})||[]).forEach(fehler));
  }
  // Zu einem vollstaendig stornierten Bon gehoerende Trinkgeld-/Spendendatensaetze werden
  // nicht geloescht, sondern mit einer negativen Gegenbuchung neutralisiert. So bleibt die
  // Historie pruefbar und Tages-/Bargeldsummen werden exakt zurueckgedreht.
  const originalBon=String(original.bon||original.bonNumber||"");
  if(originalBon){
    const linkedTips=tipRecords().filter(t=>String(t.bonNumber||"")===originalBon&&Number(t.amount||0)>0&&!t.reversalOf);
    for(const t of linkedTips){const g={...cloneData(t),id:crypto.randomUUID(),time:endTime,amount:-Math.abs(Number(t.amount||0)),source:`${t.source}-storno`,bonNumber:rec.bon,reversalOf:t.id,originalBon,note:`Storno zu ${originalBon}: ${reason}`};
      if(!kcListeSpeichern("kc_tip_records",g))probleme.push(`Trinkgeld-Gegenbuchung ${money(g.amount)}`);still("Trinkgeld melden",()=>kcSicherMeldenBeleg("trinkgeld",g))}
    const linkedDonations=donationRecords().filter(d=>String(d.bonNumber||"")===originalBon&&Number(d.amount||0)>0&&!d.reversalOf);
    for(const d of linkedDonations){const g={...cloneData(d),id:crypto.randomUUID(),time:endTime,amount:-Math.abs(Number(d.amount||0)),source:`${d.source}-storno`,bonNumber:rec.bon,reversalOf:d.id,originalBon,note:`Storno zu ${originalBon}: ${reason}`};
      if(!kcListeSpeichern("kc_donation_records",g))probleme.push(`Spenden-Gegenbuchung ${money(g.amount)}`)}
    // Separate Reklamationsauszahlungen liegen zusaetzlich im Entnahme-Protokoll. Wird der
    // zugehoerige Refund-Bon voll storniert, muss auch genau diese Bargeldbewegung neutralisiert
    // werden. Nicht loeschen: negative Gegenbuchung fuer eine pruefbare Historie.
    const linkedWithdrawals=safeArray(WITHDRAWAL_KEY).filter(w=>w.reason==="Reklamation"
      &&w.complaint?.refundTransactionId===original.transactionId
      &&Number(w.amount||0)>0&&!w.reversalOf);
    const gegen=linkedWithdrawals.map(w=>({
      ...cloneData(w),
      withdrawalId:crypto.randomUUID(),
      time:endTime,
      amount:-Math.abs(Number(w.amount||0)),
      amountCents:-Math.abs(toCents(Number(w.amount||0))),
      receiptAvailable:false,
      receiptAttachment:null,
      reversalOf:w.withdrawalId,
      originalBon,
      note:`Storno zu Reklamationsbon ${originalBon}: ${reason}`
    }));
    if(gegen.length){
      // wiederholbar: nur hinzufügen, was noch nicht in der Liste steht
      schritt("Gegenbuchung der Reklamationsauszahlung",()=>{const liste=safeArray(WITHDRAWAL_KEY);gegen.forEach(g=>{if(!liste.some(w=>w.withdrawalId===g.withdrawalId))liste.push(g)});localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(liste))});
      gegen.forEach(w=>still("Entnahme melden",()=>kcSicherMeldenBeleg("entnahme",w)));
    }
    if(linkedAccountEvent){
      schritt("Kontobuchung stornieren",()=>{
        const accountEvents=kcEvents();
        const accountIndex=accountEvents.findIndex(e=>e.eventId===linkedAccountEvent.eventId);
        if(accountIndex>=0&&accountEvents[accountIndex].status!=="void"){
          accountEvents[accountIndex]={...accountEvents[accountIndex],status:"void",voidedAt:endTime,voidReason:safeText(reason,300),voidReversalTransactionId:rec.transactionId};
          kcWrite(KC_ACCOUNT_EVENTS_KEY,accountEvents);
        }
      });
    }
  }
  // KC-KASSE-STORNO-LIVE (16.12.2026, Wunsch Hansi): Storno sofort im Live-Verlauf melden (PC-Manager am Stand und zu Hause),
  // wie jeder Verkauf - nur zur Anzeige, nicht awaited, Fehler nur protokolliert. Gezaehlt/abgerechnet wird weiter ueber kcSicherMelden.
  try{if(!original.training&&window.KCSyncLiveEvent)window.KCSyncLiveEvent.send("sale",{registerId:rec.registerId,registerName:rec.registerName,operator:rec.operator,bon:rec.bon,type:"reversal",method:rec.method,due:rec.due,originalBon:rec.originalBon,itemCount:rec.items.filter(i=>!i.discountLine).length,time:rec.time})}catch(err){console.error("Live-Monitor Storno",err)}
  still("Änderungsprotokoll",()=>recordAdminChange("transaction","reversal",rec.transactionId,original,rec));still("Anzeige",()=>renderHeader());if(!original.training)still("Nachreichen",()=>kcSicherMelden(rec));
  kcTseSignieren(rec,"bon");
  kcStornoProbleme=probleme;kcStornoHinweis=reklamationGeprueft?"":" Kassen-PC nicht erreichbar: Ob über diesen Bon an einer anderen Kasse reklamiert wurde, ist nicht geprüft.";
  if(probleme.length)kcSpeicherVollMelden(`Storno ${rec.bon} ist gebucht. ${probleme.join(", ")}:`);
  return rec;
}
let kcStornoProbleme=[],kcStornoHinweis="";
function requestCompletedReversal(no){
  if(state.role!=="superadmin"||!adminSession)return showMessage("Nicht erlaubt","!","Gebuchte Bons dürfen nur im Hauptverwalter-Bereich storniert werden.");
  const original=allTransactions().find(row=>String(row.bon||row.bonNumber)===String(no));if(!original)return showMessage("Bon nicht gefunden","!",String(no));
  if(original.type==="reversal")return showMessage("Storno nicht möglich","!","Ein Gegenbon kann nicht nochmals vollständig storniert werden.");
  // KC-STORNO-NACH-REKLAMATION (r178, Prüfung 9, K1): gleich sagen, warum es nicht geht – nicht erst nach Grund und Rückfrage.
  {const rekSperre=kcStornoReklamationSperre(original);if(rekSperre)return showMessage("Storno nicht möglich","!",rekSperre)}
  const reason=prompt("Grund für die vollständige Stornierung:","Fehlbuchung");if(!reason)return;
  const gegenbetrag=-Number(original.due??original.total??0);
  askConfirm("Gebuchten Bon stornieren",`Für Bon ${no} wird ein protokollierter Gegenbon über ${money(gegenbetrag)} erzeugt.`,async()=>{try{const rec=await reverseCompletedTransaction(original,reason);el("bonPrintDialog").close();if(!kcStornoProbleme.length)showMessage("Storno gebucht",money(rec.due),`Gegenbon ${rec.bon} wurde gespeichert.${kcStornoHinweis}`)}catch(err){showMessage("Storno abgelehnt","!",err.message)}});
}
function decodeCashPayload(text){if(!text.startsWith("KCASH1:"))throw new Error("Ungültiger Bargeld-QR-Code");return JSON.parse(decodeURIComponent(escape(atob(text.slice(7)))))}
function localBusinessDate(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`}
function isBusinessDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||""))return false;const [y,m,d]=value.split("-").map(Number),date=new Date(y,m-1,d);return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d}
function displayBusinessDate(value){const [y,m,d]=String(value).split("-");return `${d}.${m}.${y}`}
function cashBreakdownTotal(breakdown){
  if(!breakdown||typeof breakdown!=="object"||Array.isArray(breakdown))throw new Error("Stückelungsdaten fehlen");
  let total=0;
  for(const [rawValue,rawCount] of Object.entries(breakdown)){
    const value=Number(rawValue),count=Number(rawCount);
    if(!Number.isFinite(value)||value<=0||!Number.isInteger(count)||count<0)throw new Error("Stückelungsdaten sind ungültig");
    total+=value*count;
  }
  return +total.toFixed(2);
}
function cashMovementDate(row){
  if(isBusinessDate(row?.effectiveDate))return row.effectiveDate;
  const fallback=new Date(row?.importedAt||row?.time||"");
  return Number.isNaN(fallback.getTime())?null:localBusinessDate(fallback);
}
function legacyTransferFingerprint(p){
  const stable=JSON.stringify({
    registerId:p.registerId,
    type:p.type,
    time:p.time,
    breakdown:p.breakdown,
    total:p.total,
    note:p.note||""
  });
  let h=2166136261;
  for(let i=0;i<stable.length;i++){h^=stable.charCodeAt(i);h=Math.imul(h,16777619)}
  return "LEGACY-"+(h>>>0).toString(16).padStart(8,"0");
}
function cashTransferKey(p){
  return p.transferId||legacyTransferFingerprint(p);
}
// KC-WECHSELGELD-UEBUNG-GETRENNT (r185, fünfzehnte Prüfung): Geübtes Wechselgeld stand ohne Kennzeichen in der echten Liste und erhöhte
// den Soll-Bestand der echten Kasse. In der Übung (Schulungskasse, Schulungstablet, Trainingsknopf) geht es jetzt in eine eigene
// Liste - ohne Eintrag im echten Protokoll und ohne den Code zu verbrauchen. Die echte Kasse liest nur die echte Liste.
const KC_WECHSELGELD_UEBUNG="kc_cash_movements_uebung_v1";
function kcNurUebungsGeraet(){return KC_UEBUNG_FEST||window.KCSchulung?.stand?.()?.aktiv===true}
function kcUebungJetzt(){return kcNurUebungsGeraet()||state.master.trainingMode===true}
window.kcNurUebungsGeraet=kcNurUebungsGeraet;window.kcUebungJetzt=kcUebungJetzt;
function kcWechselgeldListe(uebung=kcNurUebungsGeraet()){return uebung?[...safeArray("kc_cash_movements"),...safeArray(KC_WECHSELGELD_UEBUNG)]:safeArray("kc_cash_movements")}
function wechselgeldMeldung(p){return `${p.training?"Übung (kein echtes Geld): ":""}${p.type==="opening"?"Anfangsbestand":"Nachfüllung"} über ${money(p.total)} wurde für ${p.registerId} am ${displayBusinessDate(p.effectiveDate)} gespeichert.${kcUebergabeNr(p.transferId)?` Übergabe-Nr. ${kcUebergabeNr(p.transferId)}.`:""}${gemeinsamHinweis(p)}`}
// KC-SPEICHER-VOLL-KLARTEXT (r192, neunzehnte Prüfung): eine Stelle, die „Speicher voll“ erkennt - statt der englischen Browsermeldung.
function kcIstSpeicherVoll(err){return !!err&&(err.name==="QuotaExceededError"||err.name==="NS_ERROR_DOM_QUOTA_REACHED"||err.code===22||err.code===1014)}
// KC-WECHSELGELD-GLEICHES-GELD (r192, neunzehnte Prüfung): Der Kurzcode trägt die Kennung der Übergabe nicht. Wurde dieselbe Nachfüllung
// erst per Kurzcode und dann per QR-Code/Direktübergabe eingelesen (oder umgekehrt), zählte sie zweimal. Gleiche Kasse, gleicher Tag,
// gleicher Betrag, einmal Kurzcode und einmal nicht: Die Kasse fragt nach. „Dasselbe Geld“ merkt sich die Kennung an der vorhandenen
// Buchung (gleichesGeld), „weiteres Geld“ bucht. Ohne Antwort wird nichts gebucht. Ein zweiter Anfangsbestand war schon gesperrt.
// KC-WECHSELGELD-UEBERGABE-NR (r193): Neue Kurzcodes tragen die Übergabe-Nummer. Gleiche Nummer = dieselbe Übergabe (ohne Frage, wird wie
// „schon eingelesen“ behandelt), andere Nummer = anderes Geld (ohne Frage gebucht). Gefragt wird nur noch bei alten Kurzcodes ohne Nummer.
const kcIstKurzcode=id=>KCWechselgeldNr.istKurzcode(id);
const kcUebergabeNr=id=>KCWechselgeldNr.nummer(id);
const kcGleicheUebergabe=(m,p,key)=>!!m&&m.type===p?.type&&m.registerId===p.registerId&&cashMovementDate(m)===p.effectiveDate&&toCents(Number(m.total))===toCents(Number(p.total))&&kcIstKurzcode(m.transferId)!==kcIstKurzcode(key);
function kcSicherGleich(p,key,movements=safeArray("kc_cash_movements")){
  const nr=kcUebergabeNr(key);return nr?movements.find(m=>kcGleicheUebergabe(m,p,key)&&kcUebergabeNr(m.transferId)===nr)||null:null;
}
function kcGleichesGeld(p,key,movements=safeArray("kc_cash_movements")){
  if(p?.type!=="topup")return null;
  return movements.find(m=>kcGleicheUebergabe(m,p,key)&&(!kcUebergabeNr(key)||!kcUebergabeNr(m.transferId)))||null;
}
const kcSchonAlsGleich=(row,key)=>Array.isArray(row?.gleichesGeld)&&row.gleichesGeld.includes(key);
function kcGleichesGeldMerken(vorhandenId,key){
  for(const speicher of ["kc_cash_movements",KC_WECHSELGELD_UEBUNG]){
    const liste=safeArray(speicher),row=liste.find(m=>m&&m.transferId===vorhandenId);if(!row)continue;
    if(!kcSchonAlsGleich(row,key)){row.gleichesGeld=[...(Array.isArray(row.gleichesGeld)?row.gleichesGeld:[]),key];
      try{localStorage.setItem(speicher,JSON.stringify(liste))}catch(err){throw new Error(kcIstSpeicherVoll(err)?KC_WECHSELGELD_SPEICHER_VOLL:err.message)}
      recordCashImportAttempt({time:new Date().toISOString(),result:"same-money-not-booked",transferId:key,registerId:row.registerId,total:row.total,vorhanden:vorhandenId})}
    return true;
  }
  return false;
}
const KC_WECHSELGELD_SPEICHER_VOLL="Der Speicher dieses Tablets ist voll. Das Wechselgeld wurde NICHT gebucht – bitte den Kassenwart holen (Speicher freigeben) und dann noch einmal einlesen.";
// Antwort: "dasselbe" | "weiteres" | "spaeter"
function kcGleichesGeldFragen(vorhanden,neu){
  return new Promise(fertig=>{
    document.getElementById("kcGleichesGeld")?.remove();
    const uhr=new Date(vorhanden.importedAt||vorhanden.time||""),um=Number.isNaN(uhr.getTime())?"":` um ${uhr.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"})} Uhr`;
    const d=document.createElement("dialog");d.id="kcGleichesGeld";d.setAttribute("aria-labelledby","kcGleichesGeldTitel");
    d.style.cssText="max-width:520px;width:calc(100% - 32px);border:0;border-radius:16px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif;text-align:center;";
    const knopf="min-height:60px;border-radius:12px;font-weight:800;font-size:1.05rem;width:100%;";
    d.innerHTML=`<div style="font-size:2.4rem">💶</div><h2 id="kcGleichesGeldTitel" style="margin:6px 0 8px;font-size:1.35rem">Ist das dasselbe Geld?</h2>
      <p style="margin:0 0 16px;line-height:1.45">Heute${um} wurden schon <strong>${money(Number(vorhanden.total))}</strong> Nachfüllung eingebucht. Jetzt kommen noch einmal <strong>${money(Number(neu.total))}</strong>.</p>
      <div style="display:flex;flex-direction:column;gap:10px">
        <button type="button" data-wahl="dasselbe" style="${knopf}border:0;background:#0b6b3a;color:#fff">Ja, dasselbe Geld – nicht noch einmal buchen</button>
        <button type="button" data-wahl="weiteres" style="${knopf}border:2px solid #0b315d;background:#fff;color:#0b315d">Nein, es ist weiteres Geld – buchen</button>
        <button type="button" data-wahl="spaeter" style="min-height:48px;border:0;background:transparent;color:#475467;font-size:1rem">Später entscheiden</button>
      </div>`;
    document.body.appendChild(d);let wahl="spaeter";
    d.addEventListener("click",e=>{const b=e.target.closest?.("button[data-wahl]");if(!b)return;wahl=b.dataset.wahl;d.close()});
    d.addEventListener("close",()=>{d.remove();fertig(wahl)});
    try{d.showModal()}catch(err){d.setAttribute("open","")}
  });
}
// Gemeinsamer Ablauf für Einlesen von Hand, Kurzcode und Scanner: buche(weiteresGeld) -> gebucht(p) oder nichtGebucht(Text, istHinweis)
async function kcWechselgeldEinlesen(buche,gebucht,nichtGebucht){
  try{return gebucht(buche(false))}
  catch(err){
    if(err.code!=="KC_CASH_GLEICH")return nichtGebucht(err.message,false);
    const wahl=await kcGleichesGeldFragen(err.vorhanden,err.neu);
    try{
      if(wahl==="weiteres")return gebucht(buche(true));
      if(wahl==="dasselbe"){kcGleichesGeldMerken(err.vorhanden.transferId,err.key);return nichtGebucht(`Dasselbe Geld – ${money(Number(err.neu.total))} wurden nicht noch einmal gebucht.`,true)}
      return nichtGebucht("Noch nicht entschieden – es wurde nichts gebucht.",true);
    }catch(e){return nichtGebucht(e.message,false)}
  }
}
function recordCashImportAttempt(entry){
  if(kcUebungJetzt())return;
  // r192: Das Protokoll darf weder eine Buchung noch die richtige Meldung verhindern - bei vollem Speicher wird es nachgetragen.
  kcNachtragSchritt(`Wechselgeld-Protokoll ${entry.time} ${entry.result} ${entry.transferId||""}`,()=>{
    const audit=safeArray("kc_cash_import_audit");
    audit.push(entry);
    localStorage.setItem("kc_cash_import_audit",JSON.stringify(audit));
  });
}
// Geldkassette (scope "split"): der Kassenwart bringt EINE Kassette, ihr Inhalt wurde im Money
// Butler einmal erfasst und auf die beiden Geldladen aufgeteilt. Der Code traegt beide Anteile;
// jede Kasse bucht ausschliesslich ihren eigenen. Dadurch bleibt alles Nachgelagerte
// (Doppelbuchungsschutz, Abschlussuebersicht, Abendzaehlung) unveraendert kassenbezogen.
// Im Code steht aus Platzgruenden NUR der Anteil der ersten Kasse (sonst sprengt die volle
// Stueckelung beider Kassen den QR-Code). Der Anteil der zweiten Kasse ist immer der Rest aus
// der ohnehin mitgelieferten Kassetten-Stueckelung.
function splitAnteilFuer(p,registerId){
  if(!p||p.scope!=="split")return null;
  const teilung=p.split;
  if(!teilung||typeof teilung!=="object")return null;
  if(!Array.isArray(p.registerIds)||!p.registerIds.includes(registerId))return null;
  const erste=registerId===teilung.ersteKasse;
  const anteil={looseBreakdown:{},breakdown:{},coinRolls:{},looseTotal:0,rollTotal:0};
  const loseGesamt=p.looseBreakdown||{},rollenGesamt=p.coinRolls||{};
  for(const schluessel of Object.keys(loseGesamt)){
    const wert=Number(schluessel),gesamt=Math.max(0,Number(loseGesamt[schluessel])||0);
    const beiErster=Math.min(Math.max(0,Number(teilung.lose?.[schluessel])||0),gesamt);
    const anzahl=erste?beiErster:gesamt-beiErster;
    anteil.looseBreakdown[wert]=anzahl;
    anteil.breakdown[wert]=(anteil.breakdown[wert]||0)+anzahl;
    anteil.looseTotal+=anzahl*wert;
  }
  for(const schluessel of Object.keys(rollenGesamt)){
    const wert=Number(schluessel),rolle=rollenGesamt[schluessel]||{};
    const gesamt=Math.max(0,Number(rolle.rolls)||0),muenzenJeRolle=Math.max(0,Number(rolle.coinsPerRoll)||0);
    const beiErster=Math.min(Math.max(0,Number(teilung.rollen?.[schluessel])||0),gesamt);
    const anzahl=erste?beiErster:gesamt-beiErster;
    const wertJeRolle=wert*muenzenJeRolle;
    anteil.coinRolls[wert]={rolls:anzahl,coinsPerRoll:muenzenJeRolle,coinCount:anzahl*muenzenJeRolle,valuePerRoll:+wertJeRolle.toFixed(2),total:+(anzahl*wertJeRolle).toFixed(2)};
    anteil.breakdown[wert]=(anteil.breakdown[wert]||0)+anzahl*muenzenJeRolle;
    anteil.rollTotal+=anzahl*wertJeRolle;
  }
  anteil.looseTotal=+anteil.looseTotal.toFixed(2);
  anteil.rollTotal=+anteil.rollTotal.toFixed(2);
  anteil.total=+(anteil.looseTotal+anteil.rollTotal).toFixed(2);
  return anteil;
}
function splitAnteilAuspacken(p,registerId){
  const anteil=splitAnteilFuer(p,registerId);
  if(!anteil)return null;
  const eigen={
    ...p,
    registerId,
    transferId:`${p.transferId}#${registerId}`,
    kassetteTransferId:p.transferId,
    kassetteTotal:p.total,
    kassetteBreakdown:p.breakdown,
    breakdown:anteil.breakdown,
    looseBreakdown:anteil.looseBreakdown,
    coinRolls:anteil.coinRolls,
    looseTotal:anteil.looseTotal,
    rollTotal:anteil.rollTotal,
    total:anteil.total
  };
  delete eigen.split;
  delete eigen.checksum;
  return eigen;
}
// KC-KASSE-WECHSELGELD-GEMEINSAM (r163, PRUEFUNG_FUENF M3): Ein gemeinsamer Bestand (scope "shared") wurde OHNE Kasse gespeichert und
// zählte deshalb in keinem Abschluss: Überschuss in Höhe des Bestands und „kein Anfangsbestand“. Entscheidung Betreiber
// (22.12.2026): halbe-halbe je Kasse, wie die Geldkassette des Kassenwarts. Jede Kasse bucht nur ihren Teil unter ihrer Kennung.
// Geteilt wird in Cent; geht es nicht auf, bekommen die zuerst genannten Kassen je einen Cent mehr - die Summe stimmt immer.
// Diese Regel gibt es nur hier; kc-finance-transfer-kasse.js benutzt dieselbe Funktion.
function gemeinsamKassen(p){return [...new Set((Array.isArray(p?.registerIds)?p.registerIds:[]).map(k=>String(k).trim()).filter(Boolean))]}
function gemeinsamAnteilFuer(p,registerId){
  const kassen=gemeinsamKassen(p),platz=kassen.indexOf(registerId);
  if(platz<0)return 0;
  const cent=toCents(Number(p.total??p.amount??0)),basis=Math.floor(cent/kassen.length);
  return fromCents(basis+(platz<cent-basis*kassen.length?1:0));
}
function gemeinsamAnteilAuspacken(p,registerId){
  const anteil=gemeinsamAnteilFuer(p,registerId);
  if(!(anteil>0))throw new Error(`Der gemeinsame Bestand über ${money(Number(p.total))} lässt sich nicht auf die Kassen aufteilen`);
  const eigen={...p,registerId,transferId:`${p.transferId}#${registerId}`,kassetteTransferId:p.transferId,kassetteTotal:p.total,kassetteBreakdown:p.breakdown,
    breakdown:{[anteil]:1},looseBreakdown:{[anteil]:1},coinRolls:{},looseTotal:anteil,rollTotal:0,total:anteil};   // Stückelung des Anteils ist nicht bekannt: ein Betrag
  delete eigen.checksum;
  return eigen;
}
function gemeinsamHinweis(p){return p?.scope==="shared"&&p.kassetteTotal?` Das ist der Anteil dieser Kasse an ${money(p.kassetteTotal)} gemeinsam für ${gemeinsamKassen(p).join(" und ")}. Jede Kasse liest denselben Code selbst ein.`:""}
function applyCashPayload(text,source="unknown",{weiteresGeld=false}={}){
  // Vom Büro geschicktes Geld ist immer echt: in der Übung weder buchen noch quittieren - es wartet auf die echte Kasse.
  if(kcUebungJetzt()&&["manager-direct","finance-bridge"].includes(source)){const f=new Error("Übung: Eine echte Geldübergabe wird erst in der echten Kasse übernommen.");f.code="KC_CASH_UEBUNG";throw f}
  let p=decodeCashPayload(text);
  if(p?.format!=="KC_CASH_TRANSFER")throw new Error("Der Code ist keine Bargeldübergabe");
  if(!p.checksum||checksumObject(p)!==p.checksum)throw new Error("Prüfsumme falsch – Code beschädigt oder verändert");
  if(p.scope==="split"){
    const eigenerAnteil=splitAnteilFuer(p,state.master.registerId);
    if(!Array.isArray(p.registerIds)||!p.registerIds.includes(state.master.registerId)||!eigenerAnteil){
      recordCashImportAttempt({time:new Date().toISOString(),result:"rejected-wrong-register",source,transferId:p.transferId||null,expectedRegister:state.master.registerId,suppliedRegister:p.registerIds||null});
      throw new Error(`Diese Geldkassette enthält keinen Anteil für ${state.master.registerId}`);
    }
    const anteilsSumme=+p.registerIds.reduce((summe,kasse)=>summe+Number(splitAnteilFuer(p,kasse)?.total||0),0).toFixed(2);
    if(Math.abs(anteilsSumme-Number(p.total))>.009){
      recordCashImportAttempt({time:new Date().toISOString(),result:"rejected-split-mismatch",source,transferId:p.transferId||null,registerId:state.master.registerId,total:p.total});
      throw new Error(`Die Anteile ergeben zusammen ${money(anteilsSumme)}, die Kassette enthält aber ${money(Number(p.total))} – Code nicht übernehmen`);
    }
    p=splitAnteilAuspacken(p,state.master.registerId);
  }
  if(!["opening","topup"].includes(p.type))throw new Error("Ungültige Vorgangsart für eine Bargeldübergabe");
  if(!p.transferId)throw new Error("Übergabe-ID fehlt – Code nicht übernehmen");
  if(!Number.isFinite(Number(p.total))||Number(p.total)<=0)throw new Error("Ungültiger Bargeldbetrag");
  let breakdownTotal;
  try{breakdownTotal=cashBreakdownTotal(p.breakdown)}catch(err){throw new Error(`${err.message} – Code nicht übernehmen`)}
  if(Math.abs(breakdownTotal-Number(p.total))>.009)throw new Error(`Stückelung ${money(breakdownTotal)} und Gesamtbetrag ${money(Number(p.total))} stimmen nicht überein`);
  if(Number.isFinite(Number(p.looseTotal))&&Number.isFinite(Number(p.rollTotal))&&Math.abs((Number(p.looseTotal)+Number(p.rollTotal))-Number(p.total))>.009)throw new Error("Lose Stückelung, Rollengeld und Gesamtbetrag stimmen nicht überein");
  if(!isBusinessDate(p.effectiveDate)){
    recordCashImportAttempt({time:new Date().toISOString(),result:"rejected-missing-effective-date",source,transferId:p.transferId||null,registerId:p.registerId||null});
    throw new Error("Einsatzdatum fehlt oder ist ungültig – bitte einen neuen Übergabecode erzeugen");
  }
  const today=localBusinessDate();
  if(p.effectiveDate!==today){
    recordCashImportAttempt({time:new Date().toISOString(),result:"rejected-wrong-effective-date",source,transferId:p.transferId,registerId:p.registerId,effectiveDate:p.effectiveDate,expectedDate:today});
    throw new Error(`Dieser Code ist für den ${displayBusinessDate(p.effectiveDate)} vorgesehen. Heute ist der ${displayBusinessDate(today)}.`);
  }
  const sharedScope=p.scope==="shared"&&Array.isArray(p.registerIds);
  const registerAllowed=sharedScope?p.registerIds.includes(state.master.registerId):p.registerId===state.master.registerId;
  if(!registerAllowed){
    recordCashImportAttempt({
      time:new Date().toISOString(),
      result:"rejected-wrong-register",
      source,
      transferId:p.transferId||null,
      expectedRegister:state.master.registerId,
      suppliedRegister:sharedScope?p.registerIds:p.registerId
    });
    throw new Error(sharedScope?`Gemeinsamer Bestand ist nicht für ${state.master.registerId} freigegeben`:`QR-Code ist für ${p.registerId}, diese Kasse ist ${state.master.registerId}`);
  }

  if(sharedScope)p=gemeinsamAnteilAuspacken(p,state.master.registerId);   // r163 (M3)
  const key=cashTransferKey(p);
  const uebung=kcUebungJetzt();
  const used=safeArray("kc_cash_used_transfers");
  let movements=kcWechselgeldListe(uebung);
  if(!movements.some(row=>row.transferId===key||kcSchonAlsGleich(row,key))){
    const dieselbe=kcSicherGleich(p,key,movements);
    if(dieselbe){kcGleichesGeldMerken(dieselbe.transferId,key);movements=kcWechselgeldListe(uebung)}   // ab hier: schon eingelesen
  }
  // r163 (M3): auch ein gemeinsamer Bestand, der vor r163 unter der ungeteilten Kennung übernommen wurde, gilt als eingelesen
  if(used.includes(key)||movements.some(row=>row.transferId===key||kcSchonAlsGleich(row,key))||(sharedScope&&used.includes(p.kassetteTransferId))){
    recordCashImportAttempt({
      time:new Date().toISOString(),
      result:"rejected-duplicate",
      source,
      transferId:key,
      registerId:p.registerId,
      total:p.total
    });
    const fehler=new Error("Diese Bargeldübergabe wurde bereits eingelesen. Eine doppelte Buchung wurde verhindert.");fehler.code="KC_CASH_DUPLICATE";throw fehler;
  }

  if(p.type==="opening"&&movements.some(row=>row.type==="opening"&&row.registerId===p.registerId&&cashMovementDate(row)===p.effectiveDate)){
    recordCashImportAttempt({time:new Date().toISOString(),result:"rejected-second-opening",source,transferId:key,registerId:p.registerId,effectiveDate:p.effectiveDate,total:p.total});
    throw new Error(`Für ${displayBusinessDate(p.effectiveDate)} wurde bereits ein Anfangsbestand übernommen. Weiteres Wechselgeld bitte als Nachfüllung erzeugen.`);
  }
  if(!weiteresGeld){
    const vorhanden=kcGleichesGeld(p,key,movements);
    if(vorhanden){
      const f=new Error(`Heute wurden schon ${money(Number(vorhanden.total))} Nachfüllung eingebucht. Ist das dasselbe Geld? Es wurde nichts gebucht.`);
      f.code="KC_CASH_GLEICH";f.vorhanden=vorhanden;f.neu=p;f.key=key;throw f;
    }
  }
  // KC-WECHSELGELD-SPEICHER-VOLL (r192): gebucht ist, was in der Liste steht. Geht das nicht, Klartext; danach wird nur noch nachgetragen.
  const speichern=(schluessel,liste)=>{try{localStorage.setItem(schluessel,JSON.stringify(liste))}catch(err){throw new Error(kcIstSpeicherVoll(err)?KC_WECHSELGELD_SPEICHER_VOLL:err.message)}};
  if(uebung){
    const eintrag={...p,transferId:key,importSource:source,importedAt:new Date().toISOString(),training:true};
    speichern(KC_WECHSELGELD_UEBUNG,[...safeArray(KC_WECHSELGELD_UEBUNG),eintrag]);
    return eintrag;
  }
  movements.push({
    ...p,
    transferId:key,
    importSource:source,
    importedAt:new Date().toISOString()
  });
  speichern("kc_cash_movements",movements);
  setTimeout(()=>window.KCEinzelbuchung?.pruefen?.(),100);   // KC-KASSE-EINZELBUCHUNG (H7, r205)

  kcNachtragSchritt(`Wechselgeld-Kennung ${key}`,()=>{const jetzt=safeArray("kc_cash_used_transfers");if(!jetzt.includes(key)){jetzt.push(key);localStorage.setItem("kc_cash_used_transfers",JSON.stringify(jetzt))}});

  recordCashImportAttempt({
    time:new Date().toISOString(),
    result:"accepted",
    source,
    transferId:key,
    registerId:p.registerId,
    total:p.total
  });
  return {...p,transferId:key};
}
el("applyCashDeposit").onclick=()=>{const code=el("cashDepositPayload").value.trim();return kcWechselgeldEinlesen(weiteresGeld=>applyCashPayload(code,"manual-paste",{weiteresGeld}),p=>{el("cashDepositResult").textContent=wechselgeldMeldung(p)},(text,hinweis)=>{el("cashDepositResult").textContent=(hinweis?"":"Fehler: ")+text})};
// Kurzer, von Hand eintippbarer Rückfall-Code (Format Vorgangsart-Kasse-Betrag-Prüfziffer, z.B. "2-1-060000-4").
// Baut daraus einen vollständigen, gültigen Bargeld-Übergabevorgang und leitet ihn durch dieselbe
// geprüfte Übernahmefunktion (applyCashPayload) wie der normale QR-Weg - keine zweite, separate
// Speicherlogik, dieselbe Duplikat-Erkennung und Prüfsummen-Sicherheit.
function applyCashShortCode(eingabe,opts){
  const protokolliereFehler=grund=>recordCashImportAttempt({time:new Date().toISOString(),result:grund,source:"manual-shortcode",registerId:state.master.registerId});
  // Aufbau, Prüfziffer und Übergabe-Nummer stehen in shared/kc-wechselgeld-nummer.js (r193) - dort auch der alte Kurzcode ohne Nummer.
  let k;
  try{k=KCWechselgeldNr.lies(eingabe)}
  catch(err){protokolliereFehler(err.grund==="pruefziffer"?"rejected-shortcode-checksum":"rejected-shortcode-format");throw err}
  const {total,ziffern,kasseZiffer,art:type}=k;
  const heute=localBusinessDate();
  const shortCodeId="KURZCODE-"+ziffern+"-"+heute;
  const payload={
    format:"KC_CASH_TRANSFER",version:4,transferId:shortCodeId,
    time:new Date().toISOString(),effectiveDate:heute,
    breakdown:{[total]:1},looseTotal:total,rollTotal:0,total,
    note:"Per Kurzcode ohne Aufschlüsselung eingegeben"
  };
  if(kasseZiffer==="9"){payload.scope="shared";payload.registerIds=["KASSE-01","KASSE-02"]}
  else{payload.registerId="KASSE-0"+kasseZiffer}
  payload.type=type;
  const raw=JSON.stringify(payload);
  payload.checksum=payloadChecksum(raw);
  const text="KCASH1:"+btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  return applyCashPayload(text,"manual-shortcode",opts);
}
el("applyCashShortCode").onclick=()=>{const code=el("cashShortCodeInput").value;return kcWechselgeldEinlesen(weiteresGeld=>applyCashShortCode(code,{weiteresGeld}),p=>{el("cashShortCodeResult").textContent=wechselgeldMeldung(p)},(text,hinweis)=>{el("cashShortCodeResult").textContent=(hinweis?"":"Fehler: ")+text})};

function payloadChecksum(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,"0")}
function checksumObject(value){const copy=cloneData(value);delete copy.checksum;return payloadChecksum(JSON.stringify(copy))}
function encodePayload(prefix,value){return prefix+btoa(unescape(encodeURIComponent(JSON.stringify(value))))}
// Die frueheren Hilfsfunktionen drawFinder/drawQrFallback sind entfallen: sie malten bei
// fehlender QR-Bibliothek ein ZUFAELLIGES Muster, das wie ein QR-Code aussah, aber keiner
// war. Am Stand haette man das erst gemerkt, wenn das Einlesen fehlschlaegt. Das gemeinsame
// Modul shared/kc-qr.js zeigt stattdessen ein klar beschriftetes Hinweisbild.
function drawRealQr(canvas,text){
  // Zeichnet ueber das gemeinsame Modul shared/kc-qr.js - siehe dort die Begruendung.
  // Faellt die QR-Bibliothek aus, malt das Modul ein deutlich erkennbares Hinweisbild
  // statt eines huebschen, aber unlesbaren Codes.
  if(!canvas)return;
  const ergebnis=window.KCQrCode?window.KCQrCode.zeichne(canvas,text,260):{ok:false,grund:"QR-Modul fehlt"};
  if(!ergebnis.ok)console.warn("QR-Code konnte nicht erzeugt werden:",ergebnis.grund);
  return ergebnis;
}
// KC-ABSCHLUSS-UHRZEIT (r146, PRUEFUNG_FUENF M7): Die Abschlussgrenze war allein die Uhrzeit des letzten Abschlusses.
// Ging die Geräteuhr vor und wurde danach zurückgestellt, lag der letzte Abschluss "in der Zukunft": alle späteren Verkäufe
// hatten eine frühere Uhrzeit und fielen aus JEDEM Abschluss heraus. Jetzt merkt sich jeder Abschluss uhrunabhängig, was er
// enthält (Bonnummern-Bereiche und die Kennungen von Wechselgeld, Entnahmen, Trinkgeld) in kc_abschluss_abdeckung_v1.
// Normalfall unverändert (Uhrzeit). Nur wenn die Uhrzeiten nicht mehr passen (letzter Abschluss liegt in der Zukunft oder ein
// älterer Abschluss endet später als der letzte), wird nach dieser Abdeckung zugeordnet - nichts fällt heraus, nichts doppelt.
function kcAbschlussGrenze(c){return (c?.periodEnd&&String(c.periodEnd)<=String(c.createdAt)?c.periodEnd:c?.createdAt)||null}
function kcAbdeckungLesen(){try{const o=JSON.parse(localStorage.getItem("kc_abschluss_abdeckung_v1")||"{}");return o&&typeof o==="object"&&!Array.isArray(o)?o:{}}catch(e){return {}}}
function kcBonVon(t){const n=Number(t?.bonNumber??t?.bon);return Number.isInteger(n)&&n>0?n:null}
function kcAbdeckungAus(s,grenze=null){
  const bons=[...new Set((s.tx||[]).map(kcBonVon).filter(n=>n!==null))].sort((a,b)=>a-b),bereiche=[];
  bons.forEach(n=>{const l=bereiche[bereiche.length-1];if(l&&n===l[1]+1)l[1]=n;else bereiche.push([n,n])});
  const ids=(liste,feld)=>(liste||[]).map(x=>x&&x[feld]).filter(Boolean);
  // KC-ABSCHLUSS-UHR-GUTSCHEIN (r180, elfte Prüfung): auch Gutscheinverkäufe (gs), Gutschein-Stornos (gx) und Spenden (sp) merken -
  // sie hatten keine Abdeckung und zählten nach dem Zurückstellen der Uhr im nächsten Abschluss noch einmal.
  return {v:1,bons:bereiche,tx:(s.tx||[]).filter(t=>kcBonVon(t)===null).map(t=>t.transactionId).filter(Boolean),wg:ids(s.movements,"transferId"),en:ids(s.withdrawals,"withdrawalId"),tg:ids(s.tips,"id"),gs:(s.voucherIssuedIds||[]).map(String),gx:(s.voucherCancelledIds||[]).map(String),sp:ids(s.donations,"id"),nach:grenze?kcNachGrenze(s,grenze):{}};
}
// KC-ABSCHLUSS-UHR-VORGEGANGEN (r191, achtzehnte Prüfung): Ging die Geräteuhr vor und wurde sie zwischen zwei Verkäufen zurückgestellt,
// enthält der Abschluss Vorgänge mit einer Uhrzeit NACH seiner eigenen Grenze. Im nächsten Abschluss lagen sie wieder "nach dem letzten
// Abschluss" und zählten ein zweites Mal. Der Abschluss merkt sich deshalb genau diese Vorgänge über ihre eindeutige Kennung (nie über
// die Bonnummer - die kann nach einem Zurücksetzen neu beginnen). Bei richtig gehender Uhr ist die Liste leer und alles wie bisher.
const KC_NACH_FELD={tx:"transactionId",wg:"transferId",en:"withdrawalId",tg:"id",gs:"code",gx:"code",sp:"id"};
function kcNachGrenze(s,grenze){
  const spaeter=(liste,art,zeit)=>(liste||[]).filter(x=>x&&x[KC_NACH_FELD[art]]&&String(zeit(x)||"")>grenze).map(x=>String(x[KC_NACH_FELD[art]])),o={};
  const gut=ids=>{const m=new Set((ids||[]).map(String));return m.size?(window.KCGutschein?.alle?.()||[]).filter(g=>g&&m.has(String(g.code))):[]};
  const alle={tx:spaeter(s.tx,"tx",t=>t.time),wg:spaeter(s.movements,"wg",m=>m.importedAt||m.time),en:spaeter(s.withdrawals,"en",w=>w.time),tg:spaeter(s.tips,"tg",t=>t.time),
    gs:spaeter(gut(s.voucherIssuedIds),"gs",g=>g.issuedAt),gx:spaeter(gut(s.voucherCancelledIds),"gx",g=>g.cancelledAt),sp:spaeter(s.donations,"sp",d=>d.time)};
  Object.keys(alle).forEach(k=>{if(alle[k].length)o[k]=alle[k]});return o;
}
// Liefert null (Normalfall) oder die Prüfung "steckt dieser Vorgang schon in einem früheren Abschluss?"
function kcSchonAbgeschlossen(alle){
  const abd=kcAbdeckungLesen(),mengen={};let n=0;
  alle.forEach(c=>{const nach=abd[c.closingId]?.nach;if(nach&&typeof nach==="object")Object.keys(KC_NACH_FELD).forEach(k=>(Array.isArray(nach[k])?nach[k]:[]).forEach(id=>{(mengen[k]=mengen[k]||new Set()).add(String(id));n++}))});
  return n?(art,rec)=>!!mengen[art]?.has(String(rec?.[KC_NACH_FELD[art]]??"")):null;
}
function kcAbdeckungSpeichern(closingId,abdeckung){
  try{const o=kcAbdeckungLesen();o[closingId]=abdeckung;localStorage.setItem("kc_abschluss_abdeckung_v1",JSON.stringify(o));return true}
  catch(err){console.error("Abschluss-Abdeckung nicht gespeichert",err);return false}
}
// KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN (r182, zwölfte Prüfung): Abschlüsse aus der Zeit vor r180 kennen für Gutscheinverkäufe (gs),
// Gutschein-Stornos (gx) und Spenden (sp) keine Liste, nur ihre Uhrzeit-Grenze. Wurde danach die Uhr zurückgestellt, lag ein NEUER
// Gutschein/eine NEUE Spende vor dieser Grenze und zählte in keinem Abschluss mehr. Deshalb wird die Liste einmalig nachgetragen,
// solange die Uhr stimmt: genau das, was die Uhrzeit-Grenze heute als abgeschlossen ansieht. Danach entscheidet die Kennung.
// Steht die Uhr beim Nachtragen schon vor der Grenze, wird für diesen Abschluss nichts nachgetragen (dort bleibt die alte Regel).
let kcAbdeckungNachgezogen=false;
function kcAbdeckungNachziehen(){
  if(kcAbdeckungNachgezogen)return;
  try{
    if(!window.KCGutschein?.alle)return;
    const abd=kcAbdeckungLesen(),jetzt=new Date().toISOString();let anders=false,offen=false;
    safeArray(CLOSING_KEY).forEach(c=>{const a=c&&abd[c.closingId];if(!a||a.v!==1)return;if(Array.isArray(a.gs)&&Array.isArray(a.gx)&&Array.isArray(a.sp))return;
      const g=kcAbschlussGrenze(c);if(!g)return;if(String(g)>jetzt){offen=true;return}
      const gut=(window.KCGutschein.alle()||[]).filter(x=>x&&!x.training&&x.code&&(!x.registerId||x.registerId===c.registerId));
      if(!Array.isArray(a.gs))a.gs=gut.filter(x=>x.issuedAt&&!(String(x.issuedAt)>g)).map(x=>String(x.code));
      if(!Array.isArray(a.gx))a.gx=gut.filter(x=>x.cancelledAt&&!(String(x.cancelledAt)>g)).map(x=>String(x.code));
      if(!Array.isArray(a.sp))a.sp=donationRecords().filter(d=>d&&d.id&&d.registerId===c.registerId&&!d.training&&!(String(d.time||"")>g)).map(d=>String(d.id));
      anders=true});
    if(anders)localStorage.setItem("kc_abschluss_abdeckung_v1",JSON.stringify(abd));
    if(!offen)kcAbdeckungNachgezogen=true;
  }catch(err){console.warn("Abschluss-Abdeckung nicht nachgetragen",err)}
}
try{window.addEventListener("load",()=>setTimeout(kcAbdeckungNachziehen,1500))}catch(e){}
// Liefert null (Normalfall) oder {neueGrenze, abgedeckt(art,rec), info} für den Uhrzeit-Konflikt.
function kcUhrKonflikt(alle,prior,startAt,jetzt){
  if(!startAt)return null;
  const spaeter=alle.some(c=>c!==prior&&String(kcAbschlussGrenze(c)||"")>startAt);
  if(!(startAt>jetzt)&&!spaeter)return null;
  const abd=kcAbdeckungLesen(),mit=alle.filter(c=>abd[c.closingId]&&abd[c.closingId].v===1),ohne=alle.filter(c=>!(abd[c.closingId]&&abd[c.closingId].v===1));
  // Abschlüsse ohne Abdeckung (vor r146) bleiben bei der Uhrzeit: alles bis zu ihrer spätesten Grenze gilt als abgeschlossen.
  const altGrenze=ohne.map(kcAbschlussGrenze).filter(Boolean).sort().pop()||null;
  const bereiche=[],mengen={tx:new Set(),wg:new Set(),en:new Set(),tg:new Set(),gs:new Set(),gx:new Set(),sp:new Set()};
  // r180: Abschlüsse vor r180 kennen gs/gx/sp nicht - für sie gilt bei diesen drei Arten weiter ihre Uhrzeit-Grenze.
  const grenzeOhne=k=>mit.filter(c=>!Array.isArray(abd[c.closingId][k])).map(kcAbschlussGrenze).filter(Boolean).sort().pop()||null;
  const ohneFeld={gs:grenzeOhne("gs"),gx:grenzeOhne("gx"),sp:grenzeOhne("sp")};
  mit.forEach(c=>{const a=abd[c.closingId];(a.bons||[]).forEach(b=>{if(Array.isArray(b))bereiche.push([Number(b[0]),Number(b[1])])});Object.keys(mengen).forEach(k=>(a[k]||[]).forEach(id=>mengen[k].add(String(id))))});
  const bonDrin=n=>bereiche.some(([a,b])=>n>=a&&n<=b);
  const feld={tx:"transactionId",wg:"transferId",en:"withdrawalId",tg:"id",gs:"code",gx:"code",sp:"id"};
  // abgedeckt: true = steckt schon in einem Abschluss. Ohne Bonnummer/Kennung bleibt es bei der alten Uhrzeit-Regel.
  const abgedeckt=(art,rec,zeit)=>{
    if(art==="tx"){const n=kcBonVon(rec);if(n!==null)return bonDrin(n)}
    const id=rec&&rec[feld[art]];
    if(id&&art in ohneFeld)return mengen[art].has(String(id))||(!!ohneFeld[art]&&!(String(zeit)>ohneFeld[art]));
    if(id)return mengen[art].has(String(id));
    return !(String(zeit)>startAt);
  };
  return {neueGrenze:altGrenze,abgedeckt,info:{letzterAbschluss:startAt,jetzt,altGrenze,altInZukunft:!!altGrenze&&altGrenze>jetzt,ohneAbdeckung:mit.length===0}};
}
function closingSnapshot(endAt=null){
  kcAbdeckungNachziehen(); // KC-ABSCHLUSS-ABDECKUNG-NACHZIEHEN (r182)
  const prior=safeArray(CLOSING_KEY).filter(c=>c.registerId===state.master.registerId).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  // KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026): Ein Abschluss „nur bis zum Markttagwechsel“ endet VOR seinem Erstellzeitpunkt
  // (periodEnd < createdAt). Der nächste Abschluss beginnt deshalb bei periodEnd. Bei allen bisherigen Abschlüssen ist
  // periodEnd = createdAt – für sie bleibt alles wie bisher. endAt (optional) begrenzt den Stand nach oben.
  const startAt=(prior?.periodEnd&&String(prior.periodEnd)<=String(prior.createdAt)?prior.periodEnd:prior?.createdAt)||null;
  // KC-ABSCHLUSS-UHRZEIT (r146, M7): siehe kcUhrKonflikt - im Normalfall null, dann alles wie bisher (ab = startAt)
  let konflikt=null;try{konflikt=kcUhrKonflikt(safeArray(CLOSING_KEY).filter(c=>c.registerId===state.master.registerId),prior,startAt,new Date().toISOString())}catch(e){konflikt=null}
  // KC-ABSCHLUSS-UHR-VORGEGANGEN (r191): im Normalfall null
  let schonZu=null;try{schonZu=kcSchonAbgeschlossen(safeArray(CLOSING_KEY).filter(c=>c.registerId===state.master.registerId))}catch(e){schonZu=null}
  const ab=konflikt?konflikt.neueGrenze:startAt;
  const inRange=time=>(!ab||String(time)>ab)&&(!endAt||String(time)<=endAt);
  const drin=(art,rec,time)=>inRange(time)&&!(konflikt&&konflikt.abgedeckt(art,rec,time))&&!(schonZu&&schonZu(art,rec));
  const tx=readTransactions().filter(t=>(!t.registerId||t.registerId===state.master.registerId)&&drin("tx",t,t.time));
  const movements=kcWechselgeldListe().filter(m=>m.registerId===state.master.registerId&&drin("wg",m,m.importedAt||m.time));
  const withdrawals=safeArray(WITHDRAWAL_KEY).filter(m=>m.registerId===state.master.registerId&&!m.training&&drin("en",m,m.time));
  const tips=tipRecords().filter(t=>t.registerId===state.master.registerId&&!t.training&&drin("tg",t,t.time));
  // Personalverbrauch: Ware geht raus, aber KEIN Geld in die Kasse. Wird deshalb bewusst
  // aus allen Bargeld-Summen herausgehalten (siehe cashSales unten) und stattdessen als
  // eigenes Konto ausgewiesen - vorher tauchte er in keiner einzigen Auswertung auf.
  // KC-SONDER-STORNO (r142, G7): der Storno eines Personal-/Helferbons (type reversal, originalType personal/helfer) zählte hier
  // nicht mit - Summe und Anzahl sanken nicht. Jetzt gehört er dazu: Betrag mit Vorzeichen (Gegenbon negativ), Anzahl = Bons − Stornos.
  const alleTx=readTransactions(),originalVon=t=>t.type==="reversal"?alleTx.find(o=>o.transactionId===t.originalTransactionId)||null:null;
  const sonderArt=t=>t.type==="reversal"?t.originalType:t.type,stornoZahl=t=>t.type==="reversal"?-1:1;
  const staffTx=tx.filter(t=>sonderArt(t)==="personal");
  const staffTotal=staffTx.reduce((sum,t)=>sum+Number(t.due??t.total??0),0);
  const helperTx=tx.filter(t=>sonderArt(t)==="helfer");
  const helperTotal=helperTx.reduce((sum,t)=>sum+Number(t.due??t.total??0),0);
  const helperBreakdown=(()=>{const je={};helperTx.forEach(t=>{const k=t.helperGroup||originalVon(t)?.helperGroup||"Helfer";je[k]=(je[k]||0)+Number(t.due??t.total??0)});return Object.entries(je).map(([name,amount])=>({name,amount:+amount.toFixed(2)}))})();
  const cashIn=movements.reduce((sum,m)=>sum+Number(m.total||0),0);
  const cashSales=tx.filter(t=>t.type!=="personal"&&t.type!=="helfer"&&String(t.method||t.payment).startsWith("cash")).reduce((sum,t)=>sum+Number(t.due??t.total??0),0);
  const cashTips=tips.reduce((sum,t)=>sum+Number(t.amount||0),0);
  // Pfandrückgabe als Trinkgeld bewegt kein Bargeld: die geschuldete Auszahlung wird nur
  // in Trinkgeld umgewidmet. Sie darf den erwarteten Kassenbestand daher nicht erhöhen.
  const cashTipsDrawer=tips.filter(t=>!String(t.source||"").startsWith("pfand-behalten")).reduce((sum,t)=>sum+Number(t.amount||0),0);
  const cashOut=withdrawals.reduce((sum,m)=>sum+Number(m.amount||0),0);
  // Kontobuchungen sind Umsatz, aber kein Bargeld. Trainingsdaten und andere Kassen
  // bleiben aus dieser lokalen Abschlussperiode heraus.
  const accountTx=tx.filter(t=>t.type!=="personal"&&t.type!=="helfer"&&String(t.method||t.payment)==="account-charge");
  const accountSales=accountTx.reduce((sum,t)=>sum+Number(t.due??t.total??0),0);
  // KC-KONTO-AUFTEILUNG-WIE-SUMME (r186, sechzehnte Prüfung): Die Aufteilung je Konto ging nach der Uhrzeit der Kontobuchung, die Summe
  // darüber nach den Bons. Nach zurückgestellter Uhr oder dem Storno eines Kontobons aus einem früheren Abschluss passte beides nicht.
  const accountBreakdown=(()=>{const je={},ereignisse=kcEvents();accountTx.forEach(t=>{const e=ereignisse.find(x=>x.transactionId&&x.transactionId===(t.originalTransactionId||t.transactionId)),k=e?.accountName||e?.accountId||"Konto unbekannt";je[k]=(je[k]||0)+Number(t.due??t.total??0)});return Object.entries(je).map(([name,amount])=>({name,amount:+amount.toFixed(2)}))})();
  // 08.10.2026 (Gesamtpruefung): Gutschein-VERKAUF bringt Bargeld, aber keinen Umsatz - fehlte bisher im
  // erwarteten Kassenbestand (Ueberschuss beim Zaehlen). Gutschein-EINLOESEN ist Umsatz ohne Bargeld.
  // KC-GUTSCHEIN-STORNO: stornierte Gutscheine mindern das Soll in dem Zeitraum, in dem das Geld zurückgegeben wurde.
  const voucherIssuedIds=[],voucherCancelledIds=[];
  const voucherSalesCash=(window.KCGutschein?.alle?.()||[]).filter(g=>!g.training&&(!g.registerId||g.registerId===state.master.registerId)).reduce((sum,g)=>{const aus=drin("gs",g,g.issuedAt),zur=!!g.cancelledAt&&drin("gx",g,g.cancelledAt);if(aus&&g.code)voucherIssuedIds.push(g.code);if(zur&&g.code)voucherCancelledIds.push(g.code);return sum+(aus?Number(g.amount||0):0)-(zur?Number(g.cancelledAmount??g.amount??0):0)},0);
  // KC-ABSCHLUSS-UHR-GUTSCHEIN (r180): Spenden mit derselben Zuordnung wie Trinkgeld (im Normalfall unverändert die Uhrzeit-Grenze)
  const donations=(()=>{try{return donationRecords().filter(d=>d.registerId===state.master.registerId&&!d.training&&drin("sp",d,String(d.time||"")))}catch(e){return []}})();
  const voucherRedeemed=tx.filter(t=>t.type!=="personal"&&t.type!=="helfer").reduce((sum,t)=>sum+(String(t.method||t.payment)==="voucher"?Number(t.due??t.total??0):0)+(t.voucherPayments||[]).reduce((s2,v)=>s2+Number(v.amount||0),0),0);
  const totalSales=tx.filter(t=>t.type!=="personal"&&t.type!=="helfer"&&t.originalType!=="personal"&&t.originalType!=="helfer").reduce((sum,t)=>sum+Number(t.due??t.total??0)+(t.voucherPayments||[]).reduce((s,v)=>s+Number(v.amount||0),0),0);
  const receiptExpected=withdrawals.filter(w=>w.receiptAvailable===true).length;
  return {startAt:ab,endAt,...(konflikt?{uhrKonflikt:konflikt.info}:{}),tx,movements,withdrawals,tips,donations,voucherIssuedIds,voucherCancelledIds,staffCount:staffTx.reduce((n,t)=>n+stornoZahl(t),0),staffTotal:+staffTotal.toFixed(2),helperCount:helperTx.reduce((n,t)=>n+stornoZahl(t),0),helperTotal:+helperTotal.toFixed(2),helperBreakdown,cashIn:+cashIn.toFixed(2),cashSales:+cashSales.toFixed(2),accountSales:+accountSales.toFixed(2),accountBreakdown,totalSales:+totalSales.toFixed(2),cashTips:+cashTipsDrawer.toFixed(2),tipTotal:+cashTips.toFixed(2),cashOut:+cashOut.toFixed(2),expectedCash:+(cashIn+cashSales+cashTipsDrawer-cashOut+voucherSalesCash).toFixed(2),voucherSalesCash:+voucherSalesCash.toFixed(2),voucherRedeemed:+voucherRedeemed.toFixed(2),receiptExpected};
}
// Ruhiger Hinweis im Abschluss, wenn fuer heute kein Anfangsbestand eingelesen wurde. Der
// Uebergabecode gilt den ganzen Tag - er kann an dieser Stelle also noch nachgeholt werden,
// deshalb ist der Text ein Hinweis mit Weg, keine Fehlermeldung.
function pflegeAnfangsbestandHinweis(){
  const feld=el("closingOpeningHint");
  if(!feld)return;
  const heute=localBusinessDate();
  const eroeffnungen=kcWechselgeldListe().filter(m=>m.type==="opening"&&m.registerId===state.master.registerId&&cashMovementDate(m)===heute);
  if(!eroeffnungen.length){
    feld.textContent=`Für heute ist an ${state.master.registerName||state.master.registerId} kein Anfangsbestand hinterlegt. Der erwartete Bestand unten ist dadurch zu niedrig. Der Übergabecode des Kassenwarts kann heute noch eingelesen werden.`;
    feld.className="closing-hinweis closing-hinweis-offen";
    feld.hidden=false;
    return;
  }
  const kassette=eroeffnungen.find(m=>m.scope==="split");
  if(kassette){
    feld.textContent=`Anfangsbestand aus der Geldkassette übernommen: ${money(kassette.total)} von ${money(kassette.kassetteTotal||kassette.total)} gesamt. Die andere Kasse muss denselben Code ebenfalls einlesen.`;
    feld.className="closing-hinweis closing-hinweis-info";
    feld.hidden=false;
    return;
  }
  const gemeinsam=eroeffnungen.find(m=>m.scope==="shared");   // r163 (M3)
  if(gemeinsam){
    feld.textContent=`Anteil am gemeinsamen Anfangsbestand übernommen: ${money(gemeinsam.total)} von ${money(gemeinsam.kassetteTotal||gemeinsam.total)} gesamt. Die andere Kasse muss denselben Code ebenfalls einlesen.`;
    feld.className="closing-hinweis closing-hinweis-info";
    feld.hidden=false;
    return;
  }
  feld.hidden=true;
}
// X-Bericht: derselbe Zwischenstand wie im Tagesabschluss (closingSnapshot ist rein lesend -
// nichts wird hier gespeichert oder zurueckgesetzt), nur zum Nachschauen und Ausdrucken.
// Bewusst OHNE Abschlusscode/QR/Notiz - das bleibt dem echten Tagesabschluss vorbehalten,
// damit ein X-Bericht nie mit einem fertigen Abschluss verwechselt werden kann.
// 23.09.2026 (Betreiber: "Im X-Bericht fehlen Trinkgeld, Helferkosten, auf Konto gebucht usw."):
// Vieles wurde schon gerechnet, aber nicht gezeigt. Der Bericht besteht jetzt aus Bloecken, die
// Anzeige, Druck und Tagesabschluss gemeinsam benutzen - so koennen die drei nie auseinanderlaufen.
function xBerichtAbschnitte(s){
  const anz=n=>`${n} ${n===1?"Vorgang":"Vorgänge"}`;
  const verkauf=s.tx.filter(t=>t.type!=="personal"&&t.type!=="helfer");
  // Trinkgeld nach Herkunft
  const tipSumme=f=>s.tips.filter(f).reduce((sum,t)=>sum+Number(t.amount||0),0);
  const tipAusPfand=tipSumme(t=>String(t.source||"").startsWith("pfand-behalten"));
  const tipBar=tipSumme(t=>!String(t.source||"").startsWith("pfand-behalten"));
  const spenden=Array.isArray(s.donations)?s.donations:(()=>{try{return donationRecords().filter(d=>d.registerId===state.master.registerId&&!d.training&&(!s.startAt||String(d.time||"")>s.startAt)&&(!s.endAt||String(d.time||"")<=s.endAt))}catch(e){return []}})();   // KC-XBERICHT-SPENDEN-ZEITRAUM (r139, D4): Grenzen wie Trinkgeld/Verkäufe
  const spendenSumme=spenden.reduce((sum,d)=>sum+Number(d.amount||0),0);
  // Pfand: ausgegeben = Pfand an Artikeln + eigene Pfand-Artikel mit Plus-Preis;
  // zurueck = Pfand-Artikel mit Minus-Preis; Leihglaeser = bei Personal/Helfer weggelassenes Pfand
  let pfandAusStk=0,pfandAusBetrag=0,pfandZurueckStk=0,pfandZurueckBetrag=0,leihglaeser=0;
  s.tx.forEach(t=>(t.items||[]).forEach(i=>{
    const qty=Number(i.qty||0);
    // KC-XBERICHT-PFANDREGEL-AM-BON (r180, elfte Prüfung): Bei Pfandregel "manuell" am Bon wurde das Pfand der Zeile nicht berechnet -
    // dann darf es hier auch nicht als ausgegeben zählen (die Regel kann wechseln, während ein Bon offen ist).
    if(t.depositRule!=="manual"&&Array.isArray(i.deposits)&&i.deposits.length&&!i.refund){pfandAusStk+=qty*i.deposits.length;pfandAusBetrag+=qty*i.deposits.reduce((a,d)=>a+Number(d.price||0),0)}
    if(Array.isArray(i.leihPfand))leihglaeser+=qty*i.leihPfand.length;
    if(i.category==="Pfand"&&Number(i.price)>0){pfandAusStk+=qty;pfandAusBetrag+=Number(i.price)*qty}
    // KC-PFAND-STORNO (r137): Der Storno einer Rückgabe hat Menge -1 bei Preis -2,00 - er zählte als WEITERE Rückgabe
    // (Math.abs). Jetzt mit Vorzeichen: der Storno nimmt die Rückgabe wieder heraus.
    if(i.category==="Pfand"&&Number(i.price)<0){pfandZurueckStk+=qty;pfandZurueckBetrag+=-Number(i.price)*qty}
  }));
  // r142 (G7): der Gegenbon trägt keinen Rabatt - beim Storno wird der Rabatt des Originals wieder abgezogen.
  const alleBons=s.tx.some(t=>t.type==="reversal")?readTransactions():[];
  const rabatt=verkauf.reduce((sum,t)=>{if(t.type!=="reversal")return sum+Number(t.discount?.amount||0);
    const o=alleBons.find(x=>x.transactionId===t.originalTransactionId);return sum-(o&&o.type!=="personal"&&o.type!=="helfer"?Number(o.discount?.amount||0):0)},0);
  // KC-XBERICHT-REKLAMATION (r137, dritte Prüfung Paket B): gezählt wurden nur die Zahlarten „complaint-refund“ und
  // „ersatz-reklamation“. Der heutige Weg (Reklamation als Minus-Zeile im Warenkorb, normal bar abgerechnet) fehlte ganz,
  // und der Storno einer Reklamation zählte als weitere Reklamation (Betrag ohne Vorzeichen). Jetzt: Erstattung = Summe der
  // Reklamationszeilen (refund) mit Vorzeichen, Storno zieht ab; Ersatz-Bons und Reklamationen ohne Auszahlung werden gezählt.
  const istRekl=t=>t.method==="complaint-refund"||t.method==="ersatz-reklamation"||(t.items||[]).some(i=>i&&i.refund);
  const reklamation=s.tx.filter(istRekl),stornoRekl=t=>t.type==="reversal"?-1:1;
  const reklamationSumme=s.tx.reduce((sum,t)=>sum+(t.items||[]).filter(i=>i&&i.refund).reduce((a,i)=>a-Number(i.lineTotal??Number(i.price||0)*Number(i.qty||0)),0),0);
  const reklamationAnzahl=reklamation.reduce((n,t)=>n+stornoRekl(t),0);
  const reklErsatz=reklamation.filter(t=>t.method==="ersatz-reklamation").reduce((n,t)=>n+stornoRekl(t),0);
  const reklOhne=(s.withdrawals||[]).filter(w=>w.reason==="Reklamation"&&w.complaint&&!["auszahlung","ersatz"].includes(w.complaint.outcome)&&!w.complaint.refundTransactionId).length;
  const kcSchaden=kcSchadenNamen();
  return [
    ...(kcSchaden.length?[{titel:"⚠ Zahlen unvollständig",zeilen:[["Gespeicherte Daten waren beschädigt",kcSchaden.join(", ")]]}]:[]),
    {titel:"💶 Bargeld",zeilen:[
      ["Anfangsbestand + Nachfüllungen",money(s.cashIn)],
      ["Barverkäufe",money(s.cashSales)],
      ["Bar-Trinkgeld / Aufrundung",money(s.cashTips)],
      ["Entnahmen / Auszahlungen",money(s.cashOut)],
      ["Gutscheine verkauft (Anzahlung, kein Umsatz)",money(s.voucherSalesCash||0)],
      ["Erwarteter Bargeldbestand",money(s.expectedCash),"summe"]]},
    {titel:"🧾 Ohne Bargeld",zeilen:[
      ["Auf Konto gebucht",money(s.accountSales)],
      ["Mit Gutschein bezahlt",money(s.voucherRedeemed||0)],
      ...s.accountBreakdown.map(k=>["· "+k.name,money(k.amount),"klein"]),
      ["Personalverbrauch",`${money(s.staffTotal)} (${anz(s.staffCount)})`],
      ["Helfer-Verpflegung",`${money(s.helperTotal)} (${anz(s.helperCount)})`],
      ...s.helperBreakdown.map(g=>["· "+g.name,money(g.amount),"klein"])]},
    {titel:"💝 Trinkgeld & Spenden",zeilen:[
      ["Trinkgeld gesamt",money(tipBar+tipAusPfand),"summe"],
      ["· bar / Aufrundung / stimmt so",money(tipBar),"klein"],
      ["· aus Pfand behalten",money(tipAusPfand),"klein"],
      /* r173 (Prüfung 7): ein Storno hebt die Spende auf und zählt nicht als weiterer Vorgang */["Spenden (Pfand als Spende)",`${money(spendenSumme)} (${anz(Math.max(0,spenden.filter(d=>Number(d.amount||0)>0).length-spenden.filter(d=>Number(d.amount||0)<0).length))})`]]},
    {titel:"♻ Pfand",zeilen:[
      ["Pfand ausgegeben",`${money(pfandAusBetrag)} (${pfandAusStk} Stk.)`],
      ["Pfand zurückgenommen",`${money(pfandZurueckBetrag)} (${pfandZurueckStk} Stk.)`],
      ["Leihgläser Personal/Helfer (ohne Pfand)",`${leihglaeser} Stk.`]]},
    {titel:"📊 Sonstiges",zeilen:[
      ["Umsatz gesamt (ohne Personal und Helfer)",money(s.totalSales),"summe"],
      ["Rabatte gewährt",money(rabatt)],
      ["Reklamationen erstattet",`${money(reklamationSumme)} (${anz(reklamationAnzahl-reklErsatz)})`],
      ...(reklErsatz?[["· Ersatz ausgegeben (ohne Geld)",anz(reklErsatz),"klein"]]:[]),
      ...(reklOhne?[["· Reklamation ohne Erstattung/Ersatz",anz(reklOhne),"klein"]]:[]),
      ["Bonanzahl im Zeitraum",String(s.tx.length)]]},
    // KC-MWST-PAKET (19.12.2026): Umsatz je Steuersatz, gerechnet vom gemeinsamen MwSt-Kern (wie Bon, PC-Manager, Finanzamt-Export).
    // Ohne Personal/Helfer (kein Entgelt) und ohne Übung; Stornos mindern. Nicht zuordenbares wird offen benannt, nie als 0 % gezählt.
    ...(()=>{const k=window.KCMwstCore;if(!k)return [{titel:"🧮 Umsatz nach Steuersatz",zeilen:[["MwSt-Rechenkern nicht geladen – bitte Kasse neu laden","?","warn"]]}];
      const m=k.bons(s.tx);return [{titel:"🧮 Umsatz nach Steuersatz",zeilen:[
        ...m.saetze.flatMap(x=>[[`${k.prozent(x.satz)} – Brutto`,money(x.brutto)],[`· Netto`,money(x.netto),"klein"],[`· MwSt`,money(x.steuer),"klein"]]),
        ...(m.ohneSteuersatz?[["Ohne Steuersatz-Angabe (alte Bons/Artikel ohne Satz)",money(m.ohneSteuersatz),"warn"]]:[]),
        ["MwSt gesamt",money(m.steuer),"summe"]]}]})()
  ];
}
function xBerichtHtml(abschnitte){
  return abschnitte.map(a=>`<section class="xbericht-block"><h3>${a.titel}</h3>${a.zeilen.map(([text,wert,art])=>`<div class="xbericht-zeile${art?" "+art:""}"><span>${escapeHtml(text)}</span><b>${escapeHtml(wert)}</b></div>`).join("")}</section>`).join("");
}
function xBerichtDruckHtml(abschnitte){
  return abschnitte.map(a=>`<div class="rule"></div><div class="block-titel">${escapeHtml(a.titel.replace(/^[^A-Za-zÄÖÜäöü]+/,""))}</div>${a.zeilen.map(([t,w,art])=>`<div class="line${art==="summe"?" total":""}"><span>${escapeHtml(t)}</span><b>${escapeHtml(w)}</b></div>`).join("")}`).join("");
}
// KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN (r181, elfte Prüfung): Wurde im selben Browser auch echt kassiert, lief die Schulungskasse unter der
// Kennung der echten Kasse - ihr X-Bericht zeigte deren Zahlen, ein Übungs-Abschluss hätte den echten Zeitraum abgeschlossen.
// Liegen echte Bons dieser Kennung auf dem Gerät, gibt es X-Bericht und Abschluss nur in der echten Kasse. Die Schulungskasse bucht
// selbst nie echte Bons - auf einem reinen Schulungsgerät bleibt deshalb alles wie bisher (auch nach Übungs-Abschlüssen).
const KC_SCHULUNG_ECHT_TEXT="Auf diesem Gerät liegen echte Bons dieser Kasse. X-Bericht und Tagesabschluss gibt es dafür nur in der echten Kasse – die Schulungskasse zeigt und schließt sie nicht.";
function kcSchulungEchteDaten(){
  if(!KC_UEBUNG_FEST)return false;
  try{const id=state.master.registerId;return readTransactions().some(t=>t&&(!t.registerId||t.registerId===id))}catch(e){return false}
}
function openXBerichtDialog(){
  if(kcSchulungEchteDaten()){setSystemHint(KC_SCHULUNG_ECHT_TEXT,"warn");return showMessage("Nur in der echten Kasse","",KC_SCHULUNG_ECHT_TEXT)}
  const s=closingSnapshot();
  el("xBerichtInhalt").innerHTML=xBerichtHtml(xBerichtAbschnitte(s));
  el("xBerichtDialog").showModal();
}
// Druck im selben 72mm-Bonformat wie ein normaler Kassenbon (siehe printBonByNumber) - passt
// damit direkt auf denselben Bondrucker, statt eine eigene, abweichende Papierbreite zu
// erzwingen. Ohne Drucker zeigt der Browser stattdessen den normalen "Als PDF speichern"-Weg.
el("printXBericht").onclick=()=>{
  if(kcSchulungEchteDaten())return setSystemHint(KC_SCHULUNG_ECHT_TEXT,"warn");
  const s=closingSnapshot(),jetzt=new Date();
  const w=window.open("","_blank");if(!w)return setSystemHint("Popup wurde vom Browser blockiert - bitte erlauben","warn");
  w.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>X-Bericht</title>
  <style>
    @page{size:80mm auto;margin:3mm 4mm 4mm}
    *{box-sizing:border-box}
    html,body{width:72mm;max-width:72mm;margin:0;padding:0;background:#fff;color:#000}
    body{font-family:"Courier New",monospace;font-size:10pt;line-height:1.3}
    header{text-align:center;margin-bottom:2.5mm}
    h1{font-size:13pt;margin:0}h2{font-size:10pt;margin:1mm 0 0;font-weight:normal}
    .rule{border-top:1px dashed #000;margin:2mm 0}
    .line{display:flex;justify-content:space-between;gap:3mm;margin:.9mm 0}
    .total{font-weight:bold;font-size:11pt}
    .block-titel{font-weight:bold;text-transform:uppercase;margin:1mm 0}
    footer{text-align:center;margin-top:4mm;font-size:8.5pt}
    @media print{html,body{width:72mm!important;max-width:72mm!important;margin:0!important;padding:0!important}}
  </style></head><body>
    <header><h1>X-Bericht</h1><h2>${escapeHtml(state.master.registerName||state.master.registerId)}</h2><h2>${jetzt.toLocaleString("de-DE")}</h2></header>
    ${xBerichtDruckHtml(xBerichtAbschnitte(s))}
    <footer>Zwischenstand - kein Tagesabschluss</footer>
    <script>window.onload=()=>window.print()<\/script>
  </body></html>`);
  w.document.close();
};
function openClosingDialog(){
  if(kcSchulungEchteDaten()){setSystemHint(KC_SCHULUNG_ECHT_TEXT,"warn");return showMessage("Nur in der echten Kasse","",KC_SCHULUNG_ECHT_TEXT)}
  pflegeAnfangsbestandHinweis();
  try{if(el("closingDetails"))el("closingDetails").innerHTML=xBerichtHtml(xBerichtAbschnitte(closingSnapshot()).slice(1))}catch(e){/* Details sind Zusatz - der Abschluss darf daran nie scheitern */}
  window.KCClosingCountUI?.setMode?.("defer");
  const s=closingSnapshot();
  // KC-KASSE-ABSCHLUSS-MARKTTAG: liegen die Verkaeufe vor heute (Abschluss nachgeholt), fragt der Dialog nach dem Markttag
  try{window.KCAbschlussMarkttag?.vorbereiten?.(s)}catch(e){/* Zusatz - der Abschluss darf daran nie scheitern */}
  el("closingCashIn").textContent=money(s.cashIn);el("closingCashSales").textContent=money(s.cashSales);el("closingCashTips").textContent=money(s.cashTips);el("closingCashOut").textContent=money(s.cashOut);el("closingExpected").textContent=money(s.expectedCash);if(el("closingAccountSales"))el("closingAccountSales").innerHTML=`${money(s.accountSales)}${s.accountBreakdown.length?`<small class="closing-konten">${s.accountBreakdown.map(k=>`${escapeHtml(k.name)}: ${money(k.amount)}`).join(" · ")}</small>`:""}`;if(el("closingTotalSales"))el("closingTotalSales").textContent=money(s.totalSales);if(el("closingStaffTotal"))el("closingStaffTotal").textContent=`${money(s.staffTotal)} (${s.staffCount} ${s.staffCount===1?"Vorgang":"Vorgänge"})`;if(el("closingHelperTotal"))el("closingHelperTotal").innerHTML=helferZeile(s);if(el("closingReceiptExpected"))el("closingReceiptExpected").textContent=`${s.receiptExpected} ${s.receiptExpected===1?"Beleg":"Belege"}`;el("closingPayload").value="";el("closingQrCanvas").classList.remove("ready");el("closingDialog").showModal();
}
let letzterAbschlussFehler="";
function createClosing(opts={}){
  letzterAbschlussFehler="";
  // KC-KASSE-EIN-FENSTER (r146, PRUEFUNG_FUENF M6): ein gesperrtes Zweitfenster hat einen veralteten Stand - es schließt nie ab
  if(window.KCKasseFenster?.gesperrt?.()){letzterAbschlussFehler="Diese Kasse ist in einem anderen Fenster geöffnet – der Abschluss wird dort gemacht.";setSystemHint(letzterAbschlussFehler,"warn");return null}
  if(kcSchulungEchteDaten()){letzterAbschlussFehler=KC_SCHULUNG_ECHT_TEXT;setSystemHint(letzterAbschlussFehler,"warn");return null} // KC-SCHULUNG-KEINE-ECHTEN-ZAHLEN
  // KC-KASSE-ABSCHLUSS-PRUEFUNG: opts.bisZeit = nur bis zum Markttagwechsel abschließen (Rest bleibt für den nächsten Abschluss)
  const bisZeit=opts&&typeof opts.bisZeit==="string"&&!Number.isNaN(Date.parse(opts.bisZeit))&&opts.bisZeit<new Date().toISOString()?opts.bisZeit:null;
  // KC-KASSE-ABSCHLUSS-MARKTTAG (06.12.2026): nachgeholter Abschluss -> gewaehlter Markttag (Tag der Verkaeufe), sonst heute wie bisher
  const heute=localBusinessDate();let businessDate=heute;
  try{const tag=window.KCAbschlussMarkttag?.gewaehlterTag?.();if(isBusinessDate(tag)&&tag<=heute)businessDate=tag}catch(e){businessDate=heute}
  const s=closingSnapshot(bisZeit),createdAt=new Date().toISOString(),closingId=crypto.randomUUID();
  let cashCount=null;
  try{cashCount=window.KCClosingCountUI?.buildPayload?.({registerId:state.master.registerId,businessDate,closingId})||null}
  catch(err){letzterAbschlussFehler=err.message||String(err);setSystemHint(letzterAbschlussFehler,"warn");return null}
  if(cashCount)cashCount.checksum=checksumObject(cashCount);
  const payload={format:"KC_CASH_CLOSING",version:4,closingId,registerId:state.master.registerId,registerName:state.master.registerName,operator:state.master.operatorName,businessDate,createdAt,periodStart:s.startAt,periodEnd:bisZeit||createdAt,cashIn:s.cashIn,cashSales:s.cashSales,cashTips:s.cashTips,cashOut:s.cashOut,expectedCash:s.expectedCash,voucherSalesCash:s.voucherSalesCash,voucherRedeemed:s.voucherRedeemed,...(window.KCEinzelbuchung?.fuerAbschluss?.(s)||{}),...(window.KCMwstCore?{mwst:(({saetze,ohneSteuersatz,brutto,netto,steuer})=>({saetze,ohneSteuersatz,brutto,netto,steuer}))(window.KCMwstCore.bons(s.tx))}:{}),staffTotal:s.staffTotal,staffCount:s.staffCount,helperTotal:s.helperTotal,helperCount:s.helperCount,helperBreakdown:s.helperBreakdown,accountSales:s.accountSales,accountBreakdown:s.accountBreakdown,totalSales:s.totalSales,transactionCount:s.tx.length,receiptExpected:s.receiptExpected,firstTransactionId:s.tx[0]?.transactionId||null,lastTransactionId:s.tx[s.tx.length-1]?.transactionId||null,note:el("closingNote").value.trim(),cashCount};
  if(businessDate!==heute){payload.closedOn=heute;payload.businessDateSource="markttag-wahl"}
  // KC-KASSE-ABSCHLUSS-PRUEFUNG: nur bei Auffälligkeiten zusätzlich vermerkt (sonst Feld für Feld wie bisher)
  if(bisZeit)payload.bisMarkttagwechsel=true;
  const kcSchaden=kcSchadenListe();if(kcSchaden.length)payload.datenSchaden=kcSchadenNamen();   // KC-GELDABLAGE-SCHADEN-BLEIBT-SICHTBAR
  if(s.uhrKonflikt)payload.uhrKonflikt=true;   // KC-ABSCHLUSS-UHRZEIT (r146, M7): nach Abdeckung statt Uhrzeit zugeordnet
  if(Array.isArray(opts?.warnungen)&&opts.warnungen.length)payload.pruefungTrotzdem=opts.warnungen.map(w=>String(w.code||w)).slice(0,10);
  // KC-KASSE-ABSCHLUSS-FERN (08.12.2026): von zu Hause ausgelöst -> ausgeloest:"fern". Ohne Feld = am Gerät (wie bisher, Feld für Feld unverändert)
  try{if(window.KCAbschlussFern?.ausloeser?.()==="fern")payload.ausgeloest="fern"}catch(e){}
  if(kcUebungsAbschluss(payload))payload.training=true;   // KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER: auch im Abschluss-Code erkennbar
  payload.checksum=checksumObject(payload);const code=encodePayload("KCLOSE1:",payload);
  // KC-ABSCHLUSS-SPEICHER-VOLL (r181, elfte Prüfung): Ist der Speicher des Tablets voll, stand im Abschluss-Fenster nur die englische
  // Browsermeldung. Jetzt Klartext mit dem nächsten Schritt; es wird nichts halb gespeichert, die Bons zählen beim nächsten Versuch mit.
  // Jeder andere Fehler läuft wie bisher in die vorhandene Meldung "NICHT gespeichert: <Grund>".
  const closings=safeArray(CLOSING_KEY);closings.push(payload);
  try{localStorage.setItem(CLOSING_KEY,JSON.stringify(closings))}
  catch(err){if(!kcIstSpeicherVoll(err))throw err;throw new Error("Der Speicher dieses Tablets ist voll. Es ist nichts verloren – bitte den Kassenwart holen (Speicher freigeben) und den Abschluss dann noch einmal machen.")}
  // KC-ABSCHLUSS-UHRZEIT (r146, M7): uhrunabhängig merken, was dieser Abschluss enthält (Zusatz - der Abschluss scheitert nie daran)
  try{kcAbdeckungSpeichern(closingId,kcAbdeckungAus(s,kcAbschlussGrenze(payload)))}catch(err){console.error("Abschluss-Abdeckung",err)}
  if(kcSchaden.length)kcSchadenErledigt(kcSchaden);   // steht jetzt dauerhaft im Abschluss; die Kopie der Daten bleibt aufgehoben
  el("closingPayload").value=code;
  try{drawRealQr(el("closingQrCanvas"),code);el("closingQrCanvas").classList.add("ready")}catch(err){setSystemHint(`Abschluss gespeichert, QR nicht darstellbar: ${err.message}`,"warn")}
  // Fertigen Abschluss unsichtbar sichern.
  //
  // GENAU HIER und nirgends sonst: erst in diesem Augenblick ist der Abschluss abgeschlossen -
  // der Stand ist eingefroren, die Kennung vergeben, der Code erzeugt. Ein frueher gemeldeter
  // Zwischenstand waere schlimmer als gar keiner, weil er wie eine fertige Tageszahl aussieht
  // und nach dem naechsten Verkauf still falsch wird. Deshalb traegt die Meldung ausdruecklich
  // status:"fertig"; alles ohne diese Kennzeichnung wird auf der Gegenseite verworfen.
  //
  // Nach aussen ist davon nichts zu sehen: kein Fenster, kein Knopf, und die Statuszeile sagt
  // nur "Sicherung" - kein Hinweis darauf, wohin das geht.
  const meldung=meldeAbschluss(payload);
  setSystemHint(`Tagesabschluss ${payload.closingId.slice(0,8)} gespeichert${businessDate!==heute?` für Markttag ${displayBusinessDate(businessDate)}`:""}`);return {payload,code,meldung};
}
// Abschluss sichern - still, ueber denselben zuverlaessigen Weg wie jeder Verkauf.
// Klappt es gerade nicht (kein Netz, Companion aus), bleibt der Abschluss auf dem Geraet und
// wird beim naechsten Versuch erneut gesichert. Verloren geht nichts: QR-Code, Datei und
// Ausdruck gibt es unveraendert weiter.
const ABSCHLUSS_GEMELDET_KEY="kc_closings_gemeldet_v1";
// KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER (r183, dreizehnte Prüfung): Der Abschluss der Schulungskasse ging ohne Kennzeichen an den
// Kassen-PC und stand im PC-Manager wie ein echter. Jetzt: Übung = Schulungskasse oder Schulungstablet (Kennung SCHULUNG-nn);
// er trägt training:true und wird nicht gemeldet. Dienst und PC-Manager nehmen ihn zusätzlich nicht an.
// Ein Abschluss der ECHTEN Kasse bei eingeschaltetem Testmodus enthält echte Bons und wird weiter gemeldet.
function kcUebungsAbschluss(p){return KC_UEBUNG_FEST||p?.training===true||/^SCHULUNG-/i.test(String(p?.registerId||""))}
window.kcUebungsAbschluss=kcUebungsAbschluss;
async function meldeAbschluss(payload){
  if(!payload?.closingId||kcUebungsAbschluss(payload))return false;
  const ok=await window.KCMeldeweg?.ueberCompanion?.("closing",{...payload,status:"fertig"});
  if(ok){
    const liste=safeArray(ABSCHLUSS_GEMELDET_KEY);
    if(!liste.includes(payload.closingId)){liste.push(payload.closingId);
      localStorage.setItem(ABSCHLUSS_GEMELDET_KEY,JSON.stringify(liste))}
    setSystemHint("Sicherung übertragen");
  }
  return !!ok;
}
// Offene Abschluesse in Ruhe nachsichern - alle zwei Minuten, ohne jede Anzeige.
async function sichereOffeneAbschluesse(){
  const gemeldet=new Set(safeArray(ABSCHLUSS_GEMELDET_KEY));
  const offen=safeArray(CLOSING_KEY).filter(c=>c?.closingId&&!gemeldet.has(c.closingId)&&!kcUebungsAbschluss(c));
  for(const abschluss of offen.slice(-5))await meldeAbschluss(abschluss);
}
setInterval(sichereOffeneAbschluesse,120000);
setTimeout(sichereOffeneAbschluesse,12000);
window.KCAbschlussSicherung={meldeAbschluss,sichereOffeneAbschluesse,
  // Fuer den Fernbefehl "Abschluss anfordern": gibt es fuer heute schon einen FERTIGEN?
  // Wenn nicht, wird auch keiner gebaut - das bleibt eine bewusste Handlung am Stand.
  letzterAbschlussHeute:()=>{
    const heute=localBusinessDate();   // KC-KASSE-TAGESGRENZE (r137): vorher UTC - zwischen 0 und 1 Uhr galt der Abschluss von gestern als „heute“
    return safeArray(CLOSING_KEY).filter(c=>c?.registerId===state.master.registerId
      &&kcLokalerTag(c.createdAt)===heute).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0]||null;
  }};
window.KCClosingCountUI?.init?.();
// KC-KASSE-ABSCHLUSS-RUECKMELDUNG (09.12.2026, Wunsch Hansi: „nach Tagesabschluss eine Erfolgsmeldung oder Fehlermeldung“):
// Nach dem Tippen auf „Abschließen“ kommt immer ein Fenster: ❌ NICHT gespeichert (mit Grund) oder ✅ gespeichert, danach der
// Stand der Übergabe an den PC-Manager (Regel 11: „übergeben“ erst nach Bestätigung, sonst „wartet“). Die schlichte Ansicht
// (kc-abschluss-schnell.js) zeigt den Erfolg selbst im Abschluss-Fenster – dort hier nur die Fehlermeldung.
// Der Fern-Abschluss (kc-abschluss-fern.js) ruft createClosing direkt auf und bleibt unverändert.
// KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026): vor dem Abschluss prüfen. Bei Auffälligkeiten klare Meldung mit „Trotzdem
// abschließen“ / „Abbrechen“ (ggf. „Nur bis zum Markttagwechsel“). Ohne Auffälligkeit bleibt alles wie bisher.
function abschliessenMitRueckmeldung(opts={}){
  if(!opts.geprueft&&window.KCAbschlussPruefung?.pruefe){
    let s=null,warnungen=[];
    try{s=closingSnapshot();warnungen=window.KCAbschlussPruefung.pruefe(s)||[]}catch(e){warnungen=[]}
    if(warnungen.length){
      window.KCAbschlussPruefung.frage(warnungen,s).then(wahl=>{
        if(wahl==="trotzdem")abschliessenMitRueckmeldung({geprueft:true,warnungen});
        else if(wahl==="bis_markttag")abschliessenMitRueckmeldung({geprueft:true,warnungen,bisZeit:warnungen.find(w=>w.bisZeit)?.bisZeit});
        else setSystemHint("Tagesabschluss abgebrochen – es wurde nichts abgeschlossen.","warn");
      });
      return null;
    }
  }
  let erg=null,grund="";
  try{erg=createClosing({bisZeit:opts.bisZeit||null,warnungen:opts.warnungen||null})}catch(err){erg=null;grund=err?.message||String(err)}
  if(!erg?.payload){
    grund=grund||letzterAbschlussFehler||"unbekannter Fehler";
    showMessage("Tagesabschluss","❌",`NICHT gespeichert: ${grund} Bitte korrigieren und noch einmal „Abschließen“ tippen. Die Verkäufe bleiben sicher auf dieser Kasse.`,"fehler");
    return null;
  }
  if(el("closingDialog")?.classList.contains("kc-schnell")){if(opts.geprueft)try{window.KCAbschlussSchnell?.fertigMelden?.()}catch(e){}return erg}
  const p=erg.payload,tag=p.businessDate!==localBusinessDate()?` für Markttag ${displayBusinessDate(p.businessDate)}`:"";
  const kopf=`Tagesabschluss gespeichert${tag}. Soll in der Kasse: ${money(p.expectedCash)} · ${p.transactionCount} ${p.transactionCount===1?"Vorgang":"Vorgänge"}`;
  if(kcUebungsAbschluss(p)){showMessage("Tagesabschluss","✅",`${kopf} 🎓 Übung – geht nicht an den PC-Manager.`);return erg}
  showMessage("Tagesabschluss","✅",`${kopf} ⏳ Wird an den PC-Manager (Mini-PC) übergeben …`);
  const nochOffen=()=>el("messageDialog")?.open&&el("messageTitle")?.textContent==="Tagesabschluss"&&el("messageValue")?.textContent==="✅";
  Promise.resolve(erg.meldung).catch(()=>false).then(ok=>{
    if(!nochOffen())return;
    el("messageText").textContent=ok
      ?`${kopf} ✅ An den PC-Manager übergeben.`
      :`${kopf} ⏳ Gerade keine Verbindung zum PC-Manager. Der Abschluss bleibt sicher auf dieser Kasse und geht von selbst raus, sobald die Verbindung wieder da ist. Notweg: Abschluss-Code / Zettel.`;
  });
  return erg;
}
el("createClosingCode").onclick=()=>abschliessenMitRueckmeldung();
el("copyClosingCode").onclick=async()=>{const code=el("closingPayload").value;if(!code)return setSystemHint("Zuerst Abschlusscode erzeugen","warn");try{await navigator.clipboard.writeText(code);setSystemHint("Abschlusscode kopiert")}catch{setSystemHint("Kopieren nicht möglich – bitte Datei speichern","warn")}};
el("saveClosingFile").onclick=()=>{const code=el("closingPayload").value;if(!code)return setSystemHint("Zuerst Abschlusscode erzeugen","warn");downloadText(`${state.master.registerId}_Abschluss_${new Date().toISOString().slice(0,10)}.kcclosing`,code)};
// KC-KASSE-ABSCHLUSS-DRUCK (18.12.2026): Der Ausdruck nahm closingSnapshot() - das ist nach dem Speichern schon der NEUE,
// leere Zeitraum; auf dem Papier stand ueberall 0,00 EUR, obwohl der gespeicherte Abschluss stimmte. Gedruckt werden jetzt
// die Zahlen des gespeicherten Abschlusses, zu dem der angezeigte Abschlusscode gehoert.
function abschlussFuerDruck(code){
  const liste=safeArray(CLOSING_KEY);
  let treffer=null;
  for(let i=liste.length-1;i>=0&&!treffer;i--){try{if(encodePayload("KCLOSE1:",liste[i])===code)treffer=liste[i]}catch(e){}}
  return treffer||liste[liste.length-1]||closingSnapshot();
}
el("printClosingCode").onclick=()=>{const code=el("closingPayload").value;if(!code)return setSystemHint("Zuerst Abschlusscode erzeugen","warn");const image=el("closingQrCanvas").toDataURL("image/png"),s=abschlussFuerDruck(code),w=window.open("","_blank");w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Tagesabschluss</title><style>body{font-family:Arial;max-width:720px;margin:30px auto}img{width:280px;image-rendering:pixelated}dl{display:grid;grid-template-columns:1fr auto;gap:8px}dt,dd{border-bottom:1px solid #ddd;padding:6px}dd{font-weight:bold}</style></head><body><h1>Tagesabschluss ${escapeHtml(s.registerName||state.master.registerName)}</h1><p>${new Date(s.createdAt||Date.now()).toLocaleString("de-DE")}</p><dl><dt>Anfangsbestand + Nachfüllungen</dt><dd>${money(s.cashIn)}</dd><dt>Barverkäufe</dt><dd>${money(s.cashSales)}</dd><dt>Bar-Trinkgeld / Aufrundung</dt><dd>${money(s.cashTips)}</dd><dt>Entnahmen</dt><dd>${money(s.cashOut)}</dd><dt>Erwarteter Bestand</dt><dd>${money(s.expectedCash)}</dd></dl><img src="${image}" alt="Abschluss-QR"><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close()};

let kcReklamationNachtrag=null;   // KC-KASSE-REKLAMATION-NICHT-DOPPELT
let withdrawalReason="",withdrawalReceiptAvailable=false,withdrawalReceiptAttachment=null,complaintReason="",complaintArticles=new Map(),complaintCategory="Alle";
function complaintProducts(){return PRODUCTS.filter(product=>isActiveRecord(product)&&product.category!=="Pfand"&&!product.manualDeposit&&Number(product.price||0)>0).sort((a,b)=>String(a.category).localeCompare(String(b.category),"de")||String(a.name).localeCompare(String(b.name),"de"))}
function complaintArticleTotal(){return fromCents([...complaintArticles.entries()].reduce((sum,[id,qty])=>{const product=PRODUCTS.find(item=>item.id===id);return sum+(product?toCents(Number(product.price||0)*qty):0)},0))}
function renderComplaintArticles(){
  const search=(el("complaintArticleSearch")?.value||"").trim().toLowerCase(),all=complaintProducts(),categories=["Alle",...new Set(all.map(product=>product.category))],filters=el("complaintCategoryFilters");
  if(filters){filters.innerHTML=categories.map(category=>`<button type="button" data-complaint-category="${escapeHtml(category)}" class="${category===complaintCategory?"active":""}">${escapeHtml(category)}</button>`).join("");filters.querySelectorAll("button").forEach(button=>button.onclick=()=>{complaintCategory=button.dataset.complaintCategory;renderComplaintArticles()})}
  const visible=all.filter(product=>(complaintCategory==="Alle"||product.category===complaintCategory)&&(!search||product.name.toLowerCase().includes(search)));
  el("complaintArticleList").innerHTML=visible.map(product=>{const qty=complaintArticles.get(product.id)||0;return `<div class="complaint-article-row ${qty?"selected":""}" data-complaint-article="${escapeHtml(product.id)}"><span><b>${escapeHtml(product.name)}</b><small>${escapeHtml(product.category)} · ${money(product.price)}</small></span><div class="complaint-qty"><button type="button" data-complaint-minus="${escapeHtml(product.id)}" aria-label="${escapeHtml(product.name)} Menge verringern">−</button><b>${qty}</b><button type="button" data-complaint-plus="${escapeHtml(product.id)}" aria-label="${escapeHtml(product.name)} Menge erhöhen">+</button></div></div>`}).join("")||'<p class="complaint-no-results">Keine passenden Artikel gefunden.</p>';
  el("complaintArticleList").querySelectorAll("[data-complaint-minus]").forEach(button=>button.onclick=()=>changeComplaintQuantity(button.dataset.complaintMinus,-1));
  el("complaintArticleList").querySelectorAll("[data-complaint-plus]").forEach(button=>button.onclick=()=>changeComplaintQuantity(button.dataset.complaintPlus,1));
  const amount=complaintArticleTotal();el("complaintArticleTotal").textContent=money(amount);if(withdrawalReason==="Reklamation")el("withdrawAmount").value=amount?amount.toFixed(2):""
}
function changeComplaintQuantity(id,delta){const next=Math.max(0,Math.min(99,(complaintArticles.get(id)||0)+delta));if(next)complaintArticles.set(id,next);else complaintArticles.delete(id);renderComplaintArticles()}
// Beschriftung an den tatsaechlichen Vorgang anpassen. Dasselbe Fenster dient zwei Zwecken -
// Bargeldentnahme und Reklamation -, und bisher stand immer "Entnahme speichern" darauf.
function beschrifteWithdrawKnopf(){
  const knopf=el("saveWithdrawal");if(!knopf)return;
  const reklamation=withdrawalReason==="Reklamation";
  knopf.textContent=reklamation?"Reklamation auszahlen":"Entnahme speichern";
  const titel=el("withdrawDialog")?.querySelector("h2");
  if(titel)titel.textContent=reklamation?"Reklamation":"Bargeldentnahme";
}
function resetComplaint(){complaintReason="";complaintArticles=new Map();complaintCategory="Alle";el("complaintPanel").hidden=true;el("complaintBonReference").value="";if(el("complaintArticleSearch"))el("complaintArticleSearch").value="";el("complaintArticleTotal").textContent=money(0);document.querySelectorAll("[data-complaint-reason]").forEach(button=>button.classList.remove("active"));renderComplaintArticles()}
function resetWithdrawalReceipt(){withdrawalReceiptAvailable=false;withdrawalReceiptAttachment=null;el("withdrawReceiptToggle").classList.remove("active");el("withdrawReceiptToggle").setAttribute("aria-pressed","false");el("withdrawReceiptToggle").textContent="☐ BON / QUITTUNG VORHANDEN";el("withdrawReceiptActions").hidden=true;el("withdrawReceiptFile").value="";el("withdrawReceiptStatus").textContent="Noch kein Beleg erfasst."}
function openWithdrawal(){el("withdrawAmount").value="";el("withdrawNote").value="";withdrawalReason="";aushilfeZuruecksetzen();document.querySelectorAll("[data-withdraw-reason]").forEach(button=>button.classList.remove("active"));resetComplaint();resetWithdrawalReceipt();el("withdrawDialog").showModal();setTimeout(()=>el("withdrawAmount").focus(),50)}
// 09.12.2026 (Betreiber): "Direktbezahlung Aushilfe" - Aushilfe bekommt ihr Geld direkt aus der Kasse.
// Nach dem Antippen des Grundes fragt ein eigenes Fenster, welche Aushilfe es ist. An der Kasse stehen
// nur Pseudonyme (Klarnamen nie). Weitere Aushilfen: Mitgliedsnummer hier ergaenzen.
const KC_AUSHILFEN_IDS=["kc-0016","kc-0018"];   // Maus, Simba
const KC_AUSHILFE_GRUND="Direktbezahlung Aushilfe";
let withdrawalAushilfe=null;
function kcAushilfen(){return KC_AUSHILFEN_IDS.map(id=>KC_BEDIENERSTAMM.find(p=>p.id===id)).filter(Boolean)}
function aushilfeKnopf(){return document.querySelector(`[data-withdraw-reason="${KC_AUSHILFE_GRUND}"]`)}
function aushilfeBeschriften(){const k=aushilfeKnopf();if(!k)return;k.innerHTML=withdrawalAushilfe?`👛 DIREKTBEZAHLUNG<br>AUSHILFE · ${escapeHtml(String(withdrawalAushilfe.name).toUpperCase())}`:"👛 DIREKTBEZAHLUNG<br>AUSHILFE"}
function aushilfeZuruecksetzen(){withdrawalAushilfe=null;aushilfeBeschriften()}
function aushilfeWaehlen(button){
  const dlg=el("aushilfeDialog"),liste=el("aushilfeAuswahl");
  if(!dlg||!liste){withdrawalAushilfe=null;return}
  liste.innerHTML=kcAushilfen().map(p=>`<button type="button" data-aushilfe-id="${escapeHtml(p.id)}" class="${withdrawalAushilfe?.id===p.id?"active":""}">${escapeHtml(p.name)}</button>`).join("");
  liste.querySelectorAll("[data-aushilfe-id]").forEach(b=>b.onclick=()=>{const p=KC_BEDIENERSTAMM.find(x=>x.id===b.dataset.aushilfeId);withdrawalAushilfe=p?{id:p.id,name:p.name,memberNo:p.memberNo||null}:null;dlg.close("ok")});
  dlg.onclose=()=>{
    if(!withdrawalAushilfe){   // abgebrochen: Grund wieder abwaehlen
      withdrawalReason="";button.classList.remove("active");
    }
    aushilfeBeschriften();
    el("withdrawAmount").dispatchEvent(new Event("input"));   // Schritt-Anzeige im Entnahmefenster nachziehen
  };
  dlg.showModal();
}
document.querySelectorAll("[data-withdraw-reason]").forEach(button=>button.onclick=()=>{withdrawalReason=button.dataset.withdrawReason;if(withdrawalReason!==KC_AUSHILFE_GRUND)aushilfeZuruecksetzen();else setTimeout(()=>aushilfeWaehlen(button),0);document.querySelectorAll("[data-withdraw-reason]").forEach(x=>x.classList.toggle("active",x===button));el("complaintPanel").hidden=withdrawalReason!=="Reklamation";beschrifteWithdrawKnopf();if(withdrawalReason==="Reklamation"){renderComplaintArticles();el("withdrawAmount").value=complaintArticleTotal()?complaintArticleTotal().toFixed(2):""}});
document.querySelectorAll("[data-complaint-reason]").forEach(button=>button.onclick=()=>{complaintReason=complaintReason===button.dataset.complaintReason?"":button.dataset.complaintReason;document.querySelectorAll("[data-complaint-reason]").forEach(item=>item.classList.toggle("active",item.dataset.complaintReason===complaintReason))});
el("complaintArticleSearch").oninput=renderComplaintArticles;
el("complaintClearSelection").onclick=()=>{
  complaintArticles.clear();
  complaintReason="";
  document.querySelectorAll("[data-complaint-reason]").forEach(button=>button.classList.remove("active"));
  el("complaintArticleTotal").textContent=money(0);
  el("withdrawAmount").value="";
  renderComplaintArticles();
  setSystemHint("Reklamationsauswahl wurde geleert","ok");
};
el("withdrawReceiptToggle").onclick=()=>{withdrawalReceiptAvailable=!withdrawalReceiptAvailable;el("withdrawReceiptToggle").classList.toggle("active",withdrawalReceiptAvailable);el("withdrawReceiptToggle").setAttribute("aria-pressed",String(withdrawalReceiptAvailable));el("withdrawReceiptToggle").textContent=withdrawalReceiptAvailable?"☑ BON / QUITTUNG VORHANDEN":"☐ BON / QUITTUNG VORHANDEN";el("withdrawReceiptActions").hidden=!withdrawalReceiptAvailable;if(!withdrawalReceiptAvailable){withdrawalReceiptAttachment=null;el("withdrawReceiptFile").value="";el("withdrawReceiptStatus").textContent="Noch kein Beleg erfasst."}};
el("scanWithdrawalReceipt").onclick=()=>el("withdrawReceiptFile").click();
function fileAsDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("Beleg konnte nicht gelesen werden"));reader.readAsDataURL(file)})}
async function prepareWithdrawalReceipt(file){
  if(!file)return null;
  if(!/^image\//.test(file.type)&&file.type!=="application/pdf")throw new Error("Bitte Bild oder PDF auswählen");
  if(file.type==="application/pdf"){
    if(file.size>1200000)throw new Error("PDF ist zu groß; bitte unter 1,2 MB speichern");
    return{name:safeText(file.name,120),type:file.type,size:file.size,data:await fileAsDataUrl(file)};
  }
  const source=await fileAsDataUrl(file),image=new Image();
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error("Belegbild ist beschädigt"));image.src=source});
  const scale=Math.min(1,1280/Math.max(image.width,image.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL("image/jpeg",.78);if(data.length>1800000)throw new Error("Belegbild ist trotz Verkleinerung zu groß");
  return{name:safeText(file.name,120),type:"image/jpeg",size:Math.round(data.length*.75),data};
}
el("withdrawReceiptFile").onchange=async event=>{const file=event.target.files[0];if(!file)return;el("withdrawReceiptStatus").textContent="Beleg wird verarbeitet …";try{withdrawalReceiptAttachment=await prepareWithdrawalReceipt(file);withdrawalReceiptAvailable=true;el("withdrawReceiptStatus").textContent=`Erfasst: ${withdrawalReceiptAttachment.name}`;}catch(err){withdrawalReceiptAttachment=null;event.target.value="";el("withdrawReceiptStatus").textContent=`Fehler: ${err.message}`}};
/* KC-REKLAMATIONSAUSGLEICH-STEUER (r173, Prüfung 7): Der Ausgleich (Auszahlung weicht vom Artikelpreis ab) stand „ohne Steuersatz“
   im Bon – 3,50 € Ware, 3,00 € ausgezahlt ergab 19 % = −3,50 und ohne Satz = +0,50 statt 19 % = −3,00. Er bekommt jetzt den Satz
   der reklamierten Ware; bei verschiedenen Sätzen anteilig nach deren Beträgen (satzGewichte, gemeinsamer MwSt-Kern). */
function kcAusgleichSteuer(zeilen){const m=new Map();for(const z of zeilen||[]){if(!Number.isFinite(z?.taxRate))return {};const c=Math.abs(toCents(Number(z.price||0)*Number(z.qty||0)));if(c)m.set(z.taxRate,(m.get(z.taxRate)||0)+c)}
  if(!m.size)return {};if(m.size===1)return {taxRate:[...m.keys()][0]};return {satzGewichte:[...m.entries()]}}
async function recordComplaintRefund(amount){
  await _txHydrated;
  const embeddedTraining=new URLSearchParams(location.search).get("embeddedTraining")==="1";
  if(state.master.trainingMode&&!embeddedTraining)throw new Error("Reale Reklamationsauszahlungen sind im Testmodus gesperrt.");
  // r143 (PRUEFUNG_FUENF H3): wie Verkauf und Storno - in einem zweiten Fenster derselben Kasse wird nicht ausgezahlt.
  if(window.KCKasseFenster?.gesperrt?.())throw new Error("Diese Kasse ist in einem anderen Fenster geöffnet. Bitte dort weiterarbeiten oder hier „Hier weiterarbeiten“ wählen.");
  const selected=[...complaintArticles.entries()].filter(([,qty])=>qty>0).map(([id,qty])=>({product:PRODUCTS.find(item=>item.id===id),qty})).filter(item=>item.product);
  if(!selected.length)throw new Error("Bitte mindestens einen zurückgegebenen Artikel auswählen.");
  if(!complaintReason)throw new Error("Bitte einen Reklamationsgrund über die großen Tasten auswählen.");
  const articleTotal=fromCents(selected.reduce((sum,item)=>sum+toCents(Number(item.product.price||0)*item.qty),0)),adjustment=fromCents(toCents(amount)-toCents(articleTotal));
  const items=selected.map(({product,qty})=>kcMitSteuersatz({id:product.id,name:product.name,category:product.category,price:Number(product.price||0),qty:-qty,unitTotal:Number(product.price||0),lineTotal:fromCents(-toCents(Number(product.price||0)*qty)),refund:true}));
  if(toCents(adjustment)!==0)items.push({id:"REFUND-ADJUSTMENT",name:"Reklamationsausgleich",category:"Reklamation",price:adjustment,qty:-1,unitTotal:adjustment,lineTotal:-adjustment,refund:true,...kcAusgleichSteuer(items)});
  // r143 (PRUEFUNG_FUENF H3, wie G8 beim Storno): Arbeitskopie. readTransactions() ist der Zwischenspeicher selbst - ohne Kopie
  // stand der Reklamationsbon schon VOR dem verbindlichen Speichern darin: scheiterte das Speichern (Speicher voll), zaehlte
  // die Auszahlung trotzdem in X-Bericht und Abschluss, die Bonnummer blieb stehen (doppelt) und der naechste Verkauf
  // schrieb den Phantom-Bon dauerhaft mit.
  const training=!!state.master.trainingMode,start=training?readTrainingTransactions():readTransactions(),rows=[...start],current=training?`T-REK-${String(rows.length+1).padStart(5,"0")}`:bonText(),endTime=new Date().toISOString(),previousHash=rows[rows.length-1]?.recordHash||null,reference=safeText(el("complaintBonReference").value,40),original=reference?rows.find(row=>String(row.bon||row.bonNumber)===reference||row.transactionId===reference):null,due=-Math.abs(Number(amount));
  const rec={transactionId:crypto.randomUUID(),formatVersion:5,bon:current,bonNumber:current,startTime:endTime,time:endTime,endTime,registerId:state.master.registerId,registerName:state.master.registerName,operator:state.master.operatorName,kasseBuild:KC_BON_BUILD,type:"refund",training,method:"complaint-refund",payment:"complaint-refund",grossDue:due,grossDueCents:toCents(due),discount:{percent:0,amount:0,amountCents:0,base:0,reason:null,note:null},due,total:due,dueCents:toCents(due),given:0,givenCents:0,change:0,changeCents:0,depositRule:state.master.depositRule,items,reason:`Reklamation: ${complaintReason}`,complaint:{reason:complaintReason,reference:reference||null,articleTotal,adjustment,note:safeText(el("withdrawNote").value,300)},originalTransactionId:original?.transactionId||null,originalBon:original?.bon||original?.bonNumber||reference||null,previousHash};
  rec.recordHash=await sha256Hex(canonicalTransaction(rec));rows.push(rec);
    // Erst die lokale, dauerhafte Speicherung bestätigen. Kein Warten auf Netz/Manager.
    if(!window.KCTransactionStore)throw new Error("Dauerhafter Umsatzspeicher fehlt");
    await window.KCTransactionStore.replaceAll(training?window.KCTransactionStore.STORE_TRAINING:window.KCTransactionStore.STORE_SALES,rows,{verbindlich:true});
    // r143 (H3): kam waehrend des Wartens etwas dazu (Nachladen nach der PIN), zusammenfuehren statt ueberschreiben - wie beim Storno.
    {const aktuell=training?_trainingTxCache:_txCache,T=window.KCTransactionStore;
     if(aktuell===start){if(training)_trainingTxCache=rows;else _txCache=rows}
     else saveTransactions(T.inBuchungsreihenfolge(T.mergeRows(rows,aktuell)),training)}
    // KC-KASSE-REKLAMATION-BONNUMMER (r140): Scheiterte saveMaster() (Speicher voll), warf das NACH dem gebuchten Bon - die
    // Kasse meldete „nicht gebucht“, obwohl Bon und Auszahlung gebucht waren (Gefahr: zweite Auszahlung). Jetzt wie beim Storno:
    // Bonnummer weiterzählen, Speichern vorgemerkt und nachgetragen, sichtbare Meldung über kcReklamationBonNrOffen.
    kcReklamationBonNrOffen=null;
    kcTseSignieren(rec,"bon");
    if(!training){state.master.nextBon++;if(!kcNachtragSchritt("Bonnummer",()=>saveMaster()))kcReklamationBonNrOffen=rec.bon;try{kcSicherMelden(rec)}catch(err){console.error("Reklamation nachreichen",err)}}
    return rec;
}
let kcReklamationBonNrOffen=null;
// 09.10.2026 (Betreiber: "unter Reklamation die Warengruppen wie auf der Kassenseite, darunter die Bilder
// der Artikel mit einer Anzahl - z. B. 3 kalte Glühwein, die zusammen bestellt wurden; Schuss Rum und
// Amaretto muss berücksichtigt werden"): mehrere Posten in EINEM Vorgang. posten=[{id,optionId,qty}].
// Gleiche Buchungsart wie bisher (Auszahlung = feste Minus-Zeile im Warenkorb, Ersatz = eigener 0-€-Bon,
// Nichts = nur Protokoll), nur je Posten mit Menge und ggf. Schuss.
// KC-REKLAMATION-BON-PREIS (r176, Entscheidung Betreiber 23.12.2026): „Reklamation erstattet genau den bezahlten Preis vom
// Original-Bon (auch bei Happy Hour oder Aktion)“. Vorher galt immer der heutige Normalpreis (oder der halbe Preis) – wer in der
// Happy Hour gekauft hatte, bekam mehr zurück, als er bezahlt hatte. Jetzt wird im Reklamationsfenster der Bon des Kunden gewählt;
// erstattet wird je Zeile, was dort bezahlt wurde: Preis der Zeile (Aktion, Happy Hour, halbe Portion, Schuss) abzüglich
// Positionsrabatt und Anteil am Bon-Rabatt. Pfand gehört nicht dazu (läuft über die Pfandrückgabe). Je Bon-Zeile höchstens die
// gekaufte Menge; was schon reklamiert wurde (Auszahlung oder Ersatz), zählt mit. Ohne Bon bleibt der bisherige Weg (Normalpreis).
function kcReklamationBonWare(i){const unit=Number(i?.price||0)+Number(i?.option?.price||0);
  return !!i&&!i.discountLine&&!i.refund&&!i.voucherCredit&&!i.gutschein&&!i.manualDeposit&&!i.isFreieZahlung&&i.id!=="divers"&&i.category!=="Pfand"&&i.category!=="Gutschein"&&!/pfand|wertmarke/i.test(`${i.id} ${i.name}`)&&Number(i.qty)>0&&unit>0}
function kcReklamationBonId(t){return String(t?.transactionId||"")}
// r178 (Prüfung 9): alle Reklamationen mit Bon-Bezug in EINEM Durchgang: Bon-Kennung -> (Bon-Zeile -> Stück). Gebucht und nicht
// storniert (Auszahlung im Bon, Ersatz im Protokoll); mitKorb = auch, was im offenen Bon vorgemerkt ist.
function kcReklamationReklamiertAlle(alle=allTransactions(),mitKorb=true){
  const g=new Map(),dazu=(id,k,n)=>{if(!id||!k||!(n>0))return;let m=g.get(String(id));if(!m)g.set(String(id),m=new Map());m.set(String(k),(m.get(String(k))||0)+n)};
  const storniert=new Set(alle.filter(r=>r.type==="reversal").map(r=>r.originalTransactionId));
  const centsMap=new Map(),centDazu=(id,k,c)=>{if(!id||!k||!(c>0))return;const s=`${id}\u0000${k}`;centsMap.set(s,(centsMap.get(s)||0)+c)};
  const ausZeilen=zeilen=>(zeilen||[]).forEach(i=>{const c=i?.complaint;if(i?.refund&&c&&c.bonTransactionId){dazu(c.bonTransactionId,c.bonZeile,Number(i.qty||0));centDazu(String(c.bonTransactionId),String(c.bonZeile),toCents(Math.abs(Number(i.price||0)))*Number(i.qty||0))}});
  alle.forEach(r=>{if(r.type!=="reversal"&&!storniert.has(r.transactionId))ausZeilen(r.items)});
  if(mitKorb)ausZeilen(state.cart);   // schon im offenen Bon vorgemerkt
  // KC-REKLAMATION-ANDERE-KASSE (r197): was andere Kassen über diese Bons gebucht oder vorgemerkt haben (Stand des Kassen-PCs).
  (window.KCReklamationFremd?.ansprueche()||[]).forEach(a=>{dazu(a.bonId,a.zeile,a.stueck);centDazu(a.bonId,a.zeile,a.cents)});
  // r179 (Prüfung 10): zusätzlich die schon bar erstatteten (oder vorgemerkten) Cent je Bon-Zeile, unter g.cents – siehe betragFuer.
  g.cents=centsMap;
  safeArray(WITHDRAWAL_KEY).forEach(w=>{const c=w?.complaint;if(c&&c.outcome==="ersatz"&&c.bonTransactionId&&!storniert.has(c.refundTransactionId))(c.articles||[]).forEach(a=>dazu(c.bonTransactionId,a.bonZeile,Number(a.qty||0)))});
  return g;
}
function kcReklamationSchonReklamiert(t,alle){const id=kcReklamationBonId(t);return (id&&kcReklamationReklamiertAlle(alle).get(id))||new Map()}
// KC-REKLAMATION-BON-GESPERRT (r178, Prüfung 9, K1): EINE Stelle sagt, ob über einen Bon reklamiert werden darf – für die Auswahlliste,
// für das Buchen der Reklamation und für die Prüfung direkt vor dem Abrechnen. "" = erlaubt, sonst der Grund im Klartext.
// Vorher prüfte nur die Auswahlliste; die Buchung selbst nahm auch stornierte Bons und Personal-/Helfer-Bons an.
function kcReklamationBonSperre(t,storniert){
  if(!t||!t.transactionId)return "Der Bon wurde nicht gefunden";
  const nr=String(t.bon||t.bonNumber||"");
  if(t.type==="reversal")return `Bon ${nr} ist ein Storno-Bon – darüber kann nicht reklamiert werden`;
  if(t.type==="personal"||t.type==="helfer")return `Bon ${nr} ist ein Personal-/Helfer-Bon (nichts bezahlt) – darüber kann nicht reklamiert werden`;
  if(t.type!=="sale")return `Bon ${nr} ist kein Verkaufs-Bon – darüber kann nicht reklamiert werden`;
  if(storniert.has(t.transactionId))return `Bon ${nr} ist storniert – darüber kann nicht mehr reklamiert werden`;
  if(t.method==="ersatz-reklamation")return `Bon ${nr} ist ein Ersatz-Bon (nichts bezahlt) – darüber kann nicht reklamiert werden`;
  if(t.method==="account-charge")return `Bon ${nr} lief auf Konto (nichts bar bezahlt) – darüber kann nicht reklamiert werden`;
  return window.KCReklamationFremd?.sperre(t)||"";
}
// Bon dieser Kasse oder – vom Kassen-PC geholt – der anderen Kasse (nur zum Lesen, zählt nie zu den Umsätzen hier).
const kcReklamationOriginal=(id,alle)=>alle.find(r=>kcReklamationBonId(r)===String(id||""))||window.KCReklamationFremd?.bon(id)||null;
const kcStornierteBons=alle=>new Set(alle.filter(r=>r.type==="reversal").map(r=>r.originalTransactionId));
// KC-STORNO-NACH-REKLAMATION (r178, Prüfung 9, K1): Ein Bon, von dem über den Bon reklamiert wurde (Auszahlung oder Ersatz, nicht
// storniert) oder für den eine Erstattung im offenen Bon vorgemerkt ist, wird nicht storniert – sonst ginge das Geld zweimal raus
// (Reklamation + Storno). "" = Storno erlaubt, sonst der Grund im Klartext.
function kcStornoReklamationSperre(original,alle=readTransactions()){
  const id=kcReklamationBonId(original);if(!id)return "";
  const nr=String(original.bon||original.bonNumber||"");
  if((kcReklamationReklamiertAlle(alle,false).get(id)||new Map()).size){
    const storniert=kcStornierteBons(alle),bons=new Set();
    alle.forEach(r=>{if(r.type!=="reversal"&&!storniert.has(r.transactionId)&&(r.items||[]).some(i=>i?.refund&&i.complaint?.bonTransactionId===id))bons.add(String(r.bon||r.bonNumber||""))});
    safeArray(WITHDRAWAL_KEY).forEach(w=>{const c=w?.complaint;if(c&&c.outcome==="ersatz"&&c.bonTransactionId===id&&!storniert.has(c.refundTransactionId)&&c.refundBon)bons.add(String(c.refundBon))});
    const fremd=(window.KCReklamationFremd?.ansprueche()||[]).filter(a=>a.bonId===id);
    fremd.forEach(a=>{if(a.bon)bons.add(`${a.bon} an ${window.KCReklamationFremd.name(a)}`)});
    if(!bons.size&&fremd.length)return `Über Bon ${nr} wird gerade an ${window.KCReklamationFremd.name(fremd[0])} reklamiert (noch nicht abgerechnet). Erst dort abschließen oder die Zeile löschen, dann den Bon stornieren.`;
    const liste=[...bons].filter(Boolean);
    return `Von Bon ${nr} wurde schon reklamiert. Erst die Reklamation${liste.length?` (Bon ${liste.join(", ")})`:""} stornieren, dann den Bon.`;
  }
  if(state.cart.some(i=>i?.refund&&i.complaint?.bonTransactionId===id))return `Für Bon ${nr} ist eine Erstattung im offenen Bon vorgemerkt. Erst diese Zeile löschen oder den offenen Bon abrechnen und stornieren, dann den Bon.`;
  return "";
}
// KC-REKLAMATION-VOR-DEM-BUCHEN (r178, Prüfung 9, K1): direkt vor dem Abrechnen noch einmal prüfen, ob die vorgemerkten Erstattungen
// mit Bon-Bezug noch gelten (Original nicht storniert, Menge noch offen). "" = in Ordnung, sonst Klartext – dann wird nichts gebucht.
function kcReklamationImBonPruefen(){
  const zeilen=state.cart.filter(z=>z?.refund&&z.complaint?.bonTransactionId);if(!zeilen.length)return "";
  const alle=allTransactions(),storniert=kcStornierteBons(alle),schonAlle=kcReklamationReklamiertAlle(alle),ende=" Bitte die Reklamations-Zeile aus dem Bon löschen – es wurde nichts gebucht.";
  for(const z of zeilen){
    const c=z.complaint,t=kcReklamationOriginal(c.bonTransactionId,alle);
    if(!t)return c.bonRegisterId?`Der Original-Bon ${c.reference||""} von ${c.bonRegisterId} ist gerade nicht abrufbar (Kassen-PC nicht erreichbar). Bitte gleich noch einmal versuchen oder die Reklamations-Zeile löschen – es wurde nichts gebucht.`:`Der Original-Bon ${c.reference||""} wurde an dieser Kasse nicht gefunden.${ende}`;
    const sperre=kcReklamationBonSperre(t,storniert);if(sperre)return `${sperre}.${ende}`;
    const o=(t.items||[]).find(i=>String(i?.key)===String(c.bonZeile)),gekauft=o&&kcReklamationBonWare(o)?Math.floor(Number(o.qty)||0):0,schon=(schonAlle.get(String(c.bonTransactionId))||new Map()).get(String(c.bonZeile))||0;
    if(schon>gekauft)return `Von „${String(z.name||"").replace(/^Reklamation · /,"")}“ auf Bon ${String(t.bon||t.bonNumber||"")} ist mehr reklamiert als gekauft (${schon} von ${gekauft}).${ende}`;
  }
  return "";
}
// KC-REKLAMATION-GUTSCHEIN-NICHT-BAR (r178, Prüfung 9, K3; Entscheidung Betreiber 23.12.2026: „Gutschein-Anteil nicht bar erstatten“):
// Was auf dem Bon mit Gutschein bezahlt wurde (Gutschein-Zeilen bei Teilzahlung; der ganze Bonbetrag bei Zahlart Gutschein), in Cent.
function kcReklamationGutscheinCents(t){
  const zeilen=(Array.isArray(t?.items)?t.items:[]).reduce((s,i)=>{if(!i?.voucherCredit)return s;const c=toCents(i.lineTotal??Number(i.price||0)*Number(i.qty||1));return c<0?s-c:s},0);
  const ganz=String(t?.method||t?.payment||"")==="voucher"?Math.max(0,toCents(Number(t.due??t.total??0))):0;
  return zeilen+ganz;
}
// Zeilen eines Bons, die sich reklamieren lassen, mit dem bar erstattbaren Betrag.
// r178 (Prüfung 9), gerechnet in ganzen Cent mit dem gemeinsamen MwSt-Kern (verteilen, wareAnteile) – genau wie der Verkaufs-Bon:
//  K4 KC-REKLAMATION-RABATT-CENTGENAU: Der Bon-Rabatt wird wie auf dem Bon erst je Steuersatz, dann je Zeile mit Restcent verteilt.
//     Vorher wurde je Zeile einzeln gerundet – bei drei Zeilen 1 Cent zu viel oder zu wenig. Jetzt gilt: Summe der Zeilen = bezahlter
//     Warenbetrag, und nach voller Reklamation bleibt je Steuersatz kein Cent stehen.
//  K2 KC-REKLAMATION-KOMBI-STEUERSATZ: Jede Zeile kennt ihre Beträge je Steuersatz (Kombi: mehrere) – die Erstattung bucht sie genau gegen.
//  K3 KC-REKLAMATION-GUTSCHEIN-NICHT-BAR: Der Gutscheinbetrag des Bons gilt ZUERST als Bezahlung der reklamierbaren Ware (nicht des
//     Pfands: Pfand wird bei der Rückgabe ohnehin voll bar ausgezahlt – sonst käme der Gutschein über Pfand UND Reklamation zweimal bar
//     heraus). Er wird nach bezahltem Warenwert cent-genau auf die Zeilen verteilt; bar erstattbar ist nur der Rest.
function kcReklamationBonZeilen(t,schonAlle){
  const M=window.KCMwstCore;if(!M?.verteilen||!M?.wareAnteile)return [];   // ohne Rechenkern keine Reklamation über den Bon (nichts schätzen)
  const items=Array.isArray(t?.items)?t.items:[],basis=i=>toCents((Number(i.price||0)+Number(i.option?.price||0))*Number(i.qty||0));
  const mitPositionsrabatt=new Set(items.filter(d=>d?.discountLine&&d.sourceItemKey).map(d=>String(d.sourceItemKey)));
  const rabattfaehig=i=>!!i&&!i.discountLine&&i.category!=="Pfand"&&!i.refund&&!i.manualDeposit&&(Number(i.price||0)+Number(i.option?.price||0))>0&&!mitPositionsrabatt.has(String(i.key));
  const schonQuelle=schonAlle||kcReklamationReklamiertAlle(),schon=schonQuelle.get(kcReklamationBonId(t))||new Map();
  const schonCents=k=>schonQuelle.cents?.get(`${kcReklamationBonId(t)}\u0000${k}`)||0;
  // 1) Ware je Zeile und Steuersatz (Schlüssel null = ohne Steuersatz), 2) Rabatte abziehen.
  const ware=new Map(),abzug=new Map(),summe=m=>[...m.values()].reduce((s,v)=>s+v,0);
  items.forEach(i=>{if(!i||i.discountLine)return;const b=basis(i);if(b>0){ware.set(i,M.wareAnteile(i,b));abzug.set(i,new Map())}});
  const nimm=(i,satz,c)=>{const a=abzug.get(i);a.set(satz,(a.get(satz)||0)+c)};
  items.forEach(d=>{if(!d?.discountLine)return;const wert=Math.abs(toCents(d.lineTotal??d.price));if(!wert)return;
    let ziel;
    if(d.sourceItemKey)ziel=items.filter(x=>ware.has(x)&&String(x.key)===String(d.sourceItemKey));
    else{if(d.id!=="DISCOUNT")return;
      // Bezug des Bon-Rabatts: ab r173 an der Rabattzeile (sourceItemKeys), davor die im Bon vermerkte Auswahl (discount.keys), sonst alle rabattfähigen Zeilen.
      const keys=Array.isArray(d.sourceItemKeys)&&d.sourceItemKeys.length?d.sourceItemKeys.map(String):(Array.isArray(t.discount?.keys)&&t.discount.keys.length?t.discount.keys.map(String):null);
      ziel=items.filter(x=>ware.has(x)&&rabattfaehig(x)&&(!keys||keys.includes(String(x.key))))}
    if(!ziel.length)return;
    const g=new Map();let ohneSatz=false;ziel.forEach(x=>ware.get(x).forEach((v,k)=>{if(k===null)ohneSatz=true;else g.set(k,(g.get(k)||0)+v)}));
    if(!ohneSatz&&g.size)M.verteilen(wert,[...g.entries()]).forEach((c,satz)=>{const teil=M.verteilen(c,ziel.map((x,n)=>[n,ware.get(x).get(satz)||0]));if(teil)teil.forEach((v,n)=>nimm(ziel[n],satz,v))});
    else{const teil=M.verteilen(wert,ziel.map((x,n)=>[n,basis(x)]));if(teil)teil.forEach((v,n)=>{const innen=M.verteilen(v,[...ware.get(ziel[n]).entries()]);if(innen)innen.forEach((c,satz)=>nimm(ziel[n],satz,c))})}});
  const reklamierbar=items.filter(i=>kcReklamationBonWare(i)&&ware.has(i));
  const bez=reklamierbar.map(i=>{const m=new Map();ware.get(i).forEach((v,k)=>{const c=Math.max(0,v-(abzug.get(i).get(k)||0));if(c)m.set(k,c)});return m}),sum=bez.map(summe);
  // 3) Gutschein: zuerst gegen die reklamierbare Ware, anteilig nach bezahltem Wert.
  const gutscheinBon=Math.min(kcReklamationGutscheinCents(t),sum.reduce((s,v)=>s+v,0)),gTeil=gutscheinBon>0?M.verteilen(gutscheinBon,sum.map((v,n)=>[n,v])):null;
  return reklamierbar.map((i,n)=>{
    const bezahlt=sum[n],gutschein=Math.min(bezahlt,gTeil?(gTeil.get(n)||0):0),bar=new Map(bez[n]);
    if(gutschein>0){const ab=M.verteilen(gutschein,[...bez[n].entries()]);if(ab)ab.forEach((c,satz)=>bar.set(satz,Math.max(0,(bar.get(satz)||0)-c)))}
    const erstattbar=bezahlt-gutschein,gewichte=[...bar.entries()].filter(x=>x[1]>0);
    const gekauft=Math.floor(Number(i.qty)||0),weg=Math.min(gekauft,schon.get(String(i.key))||0),halb=Number(i.portionFactor||1)===0.5;
    const zusatz=i.option&&Number(i.option.price||0)>0?i.option:null,grund=zusatz?`${i.name} + ${zusatz.name}`:String(i.name||i.id);
    // Betrag für n Stück: fortlaufend gerechnet, damit Teil-Reklamationen zusammen nie mehr ergeben als (bar) bezahlt wurde.
    // KC-REKLAMATION-NIE-MEHR-ALS-BEZAHLT (r179, Prüfung 10): Wurde von einer cent-geteilten Vormerkung eine Teilzeile gelöscht
    // (z. B. 1 × 1,06 von 1 × 1,06 + 2 × 1,07), ergab die fortlaufende Rechnung für das letzte Stück 1 Cent zu viel (3,21 € bei 3,20 €
    // bezahlt). Deshalb ist der Betrag zusätzlich auf das begrenzt, was nach den schon erstatteten Cent noch offen ist.
    const kum=k=>Math.round(erstattbar*k/gekauft),restCents=Math.max(0,erstattbar-schonCents(String(i.key))),betragFuer=n=>Math.max(0,Math.min(kum(weg+n)-kum(weg),restCents));
    // Dasselbe je Steuersatz: [[satz, cent], …] für n Stück; die Summe ist genau betragFuer(n).
    const kumSatz=k=>{const c=kum(k);return (c>0&&gewichte.length&&M.verteilen(c,gewichte))||new Map()};
    const saetzeFuer=n=>{const a=kumSatz(weg+n),b=kumSatz(weg),roh=[...a.entries()].map(([s,c])=>[s,c-(b.get(s)||0)]).filter(x=>x[1]>0),soll=betragFuer(n);
      if(roh.reduce((s,x)=>s+x[1],0)===soll)return roh;const neu=soll>0&&roh.length&&M.verteilen(soll,roh);return neu?[...neu.entries()].filter(x=>x[1]>0):[]};
    return {key:String(i.key),id:i.id,name:halb&&!/^½/.test(grund)?`½ ${grund}`:grund,option:zusatz?{id:zusatz.id,name:zusatz.name}:null,gekauft,offen:gekauft-weg,halb,bezahltCents:bezahlt,gutscheinCents:gutschein,erstattbarCents:erstattbar,betragFuer,saetzeFuer,
      aktion:i.offerId?(i.offerName||"Aktion"):"",image:i.image||"",category:i.category||"",taxRate:Number.isFinite(i.taxRate)?i.taxRate:null};
  }).filter(z=>z.key&&z.key!=="undefined"&&z.gekauft>0);
}
// Bons, die sich reklamieren lassen: echte Verkäufe dieser Kasse (im Übungsmodus die Übungsbons), nicht storniert, kein Ersatz-Bon,
// nicht „auf Konto“ (dort wurde kein Geld bezahlt). Neueste zuerst. gutscheinCents = mit Gutschein bezahlter Anteil der reklamierbaren
// Ware (wird nicht bar erstattet), erstattbarCents = was höchstens bar zurückgeht.
// r197 KC-REKLAMATION-ANDERE-KASSE: dahinter die vom Kassen-PC geholten Bons der anderen Kassen (kasse = Name der Kasse).
function kcReklamationBons(){
  const fremd=window.KCReklamationFremd?.liste()||[],alle=allTransactions(),storniert=kcStornierteBons(alle),schonAlle=kcReklamationReklamiertAlle(alle);
  const aufbereiten=liste=>liste.filter(t=>t&&!kcReklamationBonSperre(t,storniert))
    .map(t=>{const zeilen=kcReklamationBonZeilen(t,schonAlle);return {id:kcReklamationBonId(t),bon:String(t.bon||t.bonNumber||""),time:t.time,due:Number(t.due??t.total??0),zeilen,gutscheinCents:zeilen.reduce((s,z)=>s+z.gutscheinCents,0),erstattbarCents:zeilen.reduce((s,z)=>s+z.erstattbarCents,0)}}).filter(b=>b.zeilen.length);
  return [...aufbereiten(alle).reverse(),...aufbereiten(fremd).map(b=>({...b,kasse:window.KCReklamationFremd.name(window.KCReklamationFremd.bon(b.id))}))];
}
// Steuerangabe einer Erstattungszeile aus [[satz, cent], …]: ein Satz -> taxRate, mehrere -> satzGewichte (Cent je Satz, wie beim
// Reklamationsausgleich seit r173). Ist ein Anteil ohne Satz dabei (alter Bon), bleibt die Angabe weg – es wird nichts geraten.
function kcReklamationZeilenSteuer(saetze){const g=(saetze||[]).filter(x=>x[1]>0);if(!g.length||g.some(x=>x[0]===null||!Number.isFinite(Number(x[0]))))return {};return g.length===1?{taxRate:Number(g[0][0])}:{satzGewichte:g.map(x=>[Number(x[0]),x[1]])}}
// Cent-genau auf Stückzeilen verteilen (z. B. 8,92 € für 3 Stück = 2 × 2,97 € + 1 × 2,98 €).
function kcReklamationStuecke(cents,qty){const unten=Math.floor(cents/qty),rest=cents-unten*qty,aus=[];
  if(qty-rest>0)aus.push({qty:qty-rest,preis:fromCents(unten)});if(rest>0)aus.push({qty:rest,preis:fromCents(unten+1)});return aus}
function kcReklamationPostenAufloesen(posten){
  return (Array.isArray(posten)?posten:[]).map(x=>{
    if(x.bonZeile){
      const alle=allTransactions(),t=kcReklamationOriginal(x.bonId,alle);if(!t)throw new Error("Der Bon wurde nicht gefunden");
      // KC-REKLAMATION-BON-GESPERRT (r178, Prüfung 9, K1): auch die Buchung lehnt stornierte Bons, Personal-/Helfer-, Ersatz- und Konto-Bons ab.
      {const sperre=kcReklamationBonSperre(t,kcStornierteBons(alle));if(sperre)throw new Error(sperre)}
      const bonText=String(t.bon||t.bonNumber||""),z=kcReklamationBonZeilen(t).find(y=>y.key===String(x.bonZeile));if(!z)throw new Error(`Der Artikel steht nicht auf Bon ${bonText}`);
      const qty=Math.max(1,Math.floor(Number(x.qty)||1));
      if(qty>z.offen)throw new Error(z.offen>0?`Von „${z.name}“ sind auf Bon ${bonText} nur noch ${z.offen} Stück reklamierbar`:`„${z.name}“ von Bon ${bonText} ist schon reklamiert`);
      const cents=z.betragFuer(qty),stamm=PRODUCTS.find(p=>p.id===z.id);
      return {produkt:stamm||{id:z.id,name:z.name,image:z.image,category:z.category},opt:z.option,qty,preis:+(cents/100/qty).toFixed(2),cents,halb:z.halb,name:z.name,taxRate:z.taxRate,saetze:z.saetzeFuer(qty),gutscheinCents:z.gutscheinCents,bon:{transactionId:kcReklamationBonId(t),bon:bonText,zeile:z.key,...(alle.includes(t)?{}:{kasse:String(t.registerId||"").slice(0,40)})}};
    }
    const produkt=PRODUCTS.find(p=>p.id===x.id);if(!produkt)throw new Error("Artikel nicht gefunden");
    const qty=Math.max(1,Math.floor(Number(x.qty)||1));
    const opt=x.optionId&&produkt.optionGroup?(OPTIONS[produkt.optionGroup]?.choices||[]).find(c=>c.id===x.optionId&&Number(c.price||0)>0)||null:null;
    // KC-REKLAMATION-HALBE-PORTION (r173, Prüfung 7): halbe Portion wird zum ½-Preis erstattet, nicht zum vollen Preis.
    const halb=!!x.halb&&!!produkt.halfAllowed&&Number(produkt.halfPrice||0)>0&&Number(produkt.halfPrice)<Number(produkt.price||0);
    const preis=+(Number(halb?produkt.halfPrice:produkt.price||0)+Number(opt?.price||0)).toFixed(2),name=opt?`${produkt.name} + ${opt.name}`:produkt.name;
    return {produkt,opt,qty,preis,cents:toCents(preis)*qty,halb,name:halb?`½ ${name}`:name};
  });
}
async function kcReklamationBuchenPosten(posten,grund,ergebnis,bonReferenz){
  // KC-REKLAMATION-ANDERE-KASSE (r197): erst den Stand am Kassen-PC holen, dann rechnen, dann dort vormerken. Lehnt er ab, wird nichts gebucht.
  const fremdModul=window.KCReklamationFremd,mitBon=(Array.isArray(posten)?posten:[]).filter(x=>x.bonZeile&&x.bonId);
  if(mitBon.length)await fremdModul?.auffrischen(mitBon.map(x=>x.bonId));
  const liste=kcReklamationPostenAufloesen(posten);
  if(!liste.length)throw new Error("Bitte mindestens einen Artikel antippen");
  if(!grund)throw new Error("Bitte einen Grund auswählen");
  let betrag=0,transactionId=null,bon=null;
  const anspruchId=fremdModul&&!state.master.trainingMode&&ergebnis!=="nichts"&&liste.some(x=>x.bon)?crypto.randomUUID():null;
  const bonAngaben=b=>({...(b.kasse?{bonRegisterId:b.kasse}:{}),...(anspruchId?{anspruchId}:{})});
  const vormerken=async()=>{if(!anspruchId)return;const f=await fremdModul.vormerken(anspruchId,liste.filter(x=>x.bon).map(x=>({bonId:x.bon.transactionId,zeile:x.bon.zeile,stueck:x.qty,cents:ergebnis==="auszahlung"?x.cents:0})));if(f)throw new Error(f)};
  if(ergebnis==="auszahlung"){
    // r179 (Prüfung 10): Der Bon merkt sich höchstens 6 Original-Bons (KC-REKLAMATION-BEZUG-AM-BON). Ein siebter fehlte im Bezug
    // des Finanzamt-Exports. Deshalb: höchstens 6 verschiedene Bons je Erstattungs-Bon, sonst Klartext.
    {const ids=new Set(state.cart.filter(i=>i?.refund&&i.complaint?.bonTransactionId).map(i=>String(i.complaint.bonTransactionId)));liste.forEach(x=>{if(x.bon)ids.add(String(x.bon.transactionId))});
      if(ids.size>6)throw new Error("In einem Bon lassen sich Erstattungen zu höchstens 6 verschiedenen Bons sammeln. Bitte zuerst abrechnen, dann die nächste Reklamation.")}
    // KC-REKLAMATION-BON-PREIS: mit Bon cent-genau zum bezahlten Preis (bei ungeradem Rabattanteil zwei Zeilen), mit Bezug auf Bon und Bon-Zeile.
    // KC-REKLAMATION-GUTSCHEIN-NICHT-BAR (r178, K3): ist nichts bar bezahlt (alles Gutschein), gibt es keine Auszahlung – Ersatz bleibt möglich.
    if(liste.some(x=>x.bon)&&liste.reduce((s,x)=>s+x.cents,0)<=0)throw new Error(liste.some(x=>x.gutscheinCents>0)?`Bon ${liste.find(x=>x.bon).bon.bon} wurde mit Gutschein bezahlt – keine Barerstattung. Ersatz ist möglich.`:"Für diese Artikel wurde nichts bezahlt – keine Auszahlung möglich.");
    await vormerken();
    // KC-REKLAMATION-KOMBI-STEUERSATZ (r178, Prüfung 9, K2): Jede Erstattungszeile mit Bon-Bezug trägt die Steuersätze des Original-Bons –
    // ein Satz als taxRate, Kombi mit verschiedenen Sätzen als satzGewichte in Cent (Summe = Zeilenbetrag). Vorher hatte die Kombi-Zeile
    // gar keine Angabe und landete „ohne Steuersatz“.
    liste.forEach(({produkt,opt,qty,cents,name,bon,saetze})=>{const rest=new Map(saetze||[]),teile=kcReklamationStuecke(cents,qty);teile.forEach((teil,nr)=>{
      let mein;if(nr===teile.length-1)mein=[...rest.entries()];else{const m=(bon&&rest.size&&window.KCMwstCore?.verteilen?.(toCents(teil.preis)*teil.qty,[...rest.entries()]))||new Map();mein=[...m.entries()];m.forEach((v,satz)=>rest.set(satz,Math.max(0,(rest.get(satz)||0)-v)))}
      state.cart.push({key:`reklamation:${produkt.id}:${opt?.id||"base"}:${crypto.randomUUID()}`,id:`REFUND-${produkt.id}`,name:`Reklamation · ${name}`,price:-Math.abs(teil.preis),category:"Reklamation",image:produkt.image,manualDeposit:false,qty:teil.qty,option:null,deposits:[],refund:true,lockedQuantity:true,...(bon?kcReklamationZeilenSteuer(mein):{}),complaint:{reason:grund,reference:bon?bon.bon:(bonReferenz||null),sourceProductId:produkt.id,optionId:opt?.id||null,...(bon?{bonTransactionId:bon.transactionId,bonZeile:bon.zeile,bezahlterPreis:true,...bonAngaben(bon)}:{})}})})});
    if(!state.cartStartedAt)state.cartStartedAt=new Date().toISOString();
    state.selectedCartKey=state.cart.at(-1)?.key||null;renderCart();
    betrag=fromCents(liste.reduce((s,x)=>s+x.cents,0));
  }else if(ergebnis==="ersatz"){
    await vormerken();
    const gesichert={cart:state.cart,cartStartedAt:state.cartStartedAt,given:state.given,discount:state.discount,selectedCartKey:state.selectedCartKey,cashSelections:state.cashSelections};
    state.cart=liste.map(({produkt,opt,qty,name,halb})=>({key:`ersatz:${produkt.id}:${opt?.id||"base"}:${crypto.randomUUID()}`,id:produkt.id,name:`Ersatz – ${name}`,price:0,category:produkt.category,image:produkt.image,manualDeposit:false,qty,option:opt?{id:opt.id,name:opt.name,price:0}:null,deposits:[],halfAllowed:false,halfPrice:0,portionFactor:halb?0.5:1,offerId:null,offerName:"",offerType:""}));
    state.cartStartedAt=new Date().toISOString();state.given=0;state.discount={percent:0,reason:"",note:"",keys:[]};state.selectedCartKey=null;state.cashSelections=[];
    let rec=null;
    try{rec=await completeSale("ersatz-reklamation",{silent:true})}
    finally{state.cart=gesichert.cart;state.cartStartedAt=gesichert.cartStartedAt;state.given=gesichert.given;state.discount=gesichert.discount;state.selectedCartKey=gesichert.selectedCartKey;state.cashSelections=gesichert.cashSelections;renderCart()}
    // KC-REKLAMATION-ERSATZ-OHNE-BON (r142, G2): lieferte completeSale keinen Bon (z. B. Kasse gesperrt, Fenster doppelt), stand
    // trotzdem „als Ersatz gebucht“ mit grünem Haken da und ein Protokoll ohne Bon wurde geschrieben. Jetzt: abbrechen, nichts protokollieren.
    if(!rec)throw new Error("Ersatz-Bon konnte nicht gebucht werden – es wurde nichts gebucht und nichts protokolliert. Bitte noch einmal versuchen.");
    transactionId=rec.transactionId;bon=rec.bon;
  }
  // Protokoll fuer alle drei Ergebnisse; Bargeldbetrag 0 - das Geld laeuft ueber die Minus-Zeilen im Bon.
  const articles=liste.map(({produkt,opt,qty,preis,cents,name,halb,bon})=>({id:produkt.id,name,optionId:opt?.id||null,qty,unitPrice:preis,total:fromCents(cents),...(halb?{halb:true}:{}),...(bon?{bonZeile:bon.zeile}:{})}));
  const bonBezug=liste.find(x=>x.bon)?.bon||null;
  const articleTotal=+articles.reduce((s,a)=>s+a.total,0).toFixed(2);
  const rows=safeArray(WITHDRAWAL_KEY);
  const eintrag={withdrawalId:crypto.randomUUID(),time:new Date().toISOString(),registerId:state.master.registerId,registerName:state.master.registerName,operator:state.master.operatorName,amount:0,amountCents:0,erstattungImBon:+betrag.toFixed(2),reason:"Reklamation",note:"",receiptAvailable:false,receiptAttachment:null,training:!!state.master.trainingMode,complaint:{reason:grund,outcome:ergebnis,reference:bonBezug?bonBezug.bon:(bonReferenz||null),...(bonBezug?{bonTransactionId:bonBezug.transactionId,bezahlterPreis:true,...bonAngaben(bonBezug)}:{}),articles,articleTotal,adjustment:0,refundTransactionId:transactionId,refundBon:bon}};
  // KC-REKLAMATION-PROTOKOLL-MIT-BON (19.12.2026, zweite Prüfung Paket 3):
  // Auszahlung: das Protokoll entsteht erst, wenn der Bon mit den Minus-Zeilen wirklich abgerechnet ist (completeSale).
  // Wird der Bon vorher verworfen, gab es keine Auszahlung – dann auch keinen Protokolleintrag.
  if(ergebnis==="auszahlung"){
    const zeile=state.cart.find(z=>z.refund&&z.complaint&&String(z.key).startsWith("reklamation:")&&!z.complaint.protokoll&&liste.some(x=>z.id===`REFUND-${x.produkt.id}`));
    if(zeile){zeile.complaint.protokoll=eintrag;return eintrag}
  }
  // Ersatz: der Ersatz-Bon ist hier schon gespeichert. Scheitert nur das Protokoll (Speicher voll), darf das nicht wie ein
  // Fehlschlag aussehen – sonst wird derselbe Ersatz ein zweites Mal gebucht.
  // r142 (G9): und es geht nicht mehr verloren - wiederholbarer Nachtrag (über withdrawalId) mit sichtbarer Meldung.
  if(ergebnis==="ersatz"&&transactionId)kcReklamationProtokollSichern([eintrag],`Ersatz-Bon ${bon}`);
  else{rows.push(eintrag);localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(rows))}
  kcSicherMeldenBeleg("entnahme",eintrag);
  return eintrag;
}
// KC-REKLAMATION-PROTOKOLL-SPEICHER-VOLL (r142, G9): Protokolleinträge, deren Bon schon gebucht ist, werden über kcNachtragSchritt
// geschrieben - wiederholbar (jeder Eintrag nur einmal, über withdrawalId) und bei vollem Speicher sichtbar gemeldet und nachgetragen.
function kcReklamationProtokollSichern(eintraege,wofuer){
  const ids=eintraege.map(e=>e.withdrawalId).join(",");
  const ok=kcNachtragSchritt(`Reklamationsprotokoll ${ids}`,()=>{const rows=safeArray(WITHDRAWAL_KEY);let neu=false;
    eintraege.forEach(e=>{if(!rows.some(w=>w&&w.withdrawalId===e.withdrawalId)){rows.push(e);neu=true}});
    if(neu)localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(rows))});
  if(!ok)kcSpeicherVollMelden(`${wofuer} ist gebucht. Reklamationsprotokoll`);
  return ok;
}
function kcReklamationProtokollSchreiben(liste,rec){
  if(!liste||!liste.length)return;
  const eintraege=liste.map(e=>({...e,time:rec.time,training:!!rec.training,complaint:{...e.complaint,refundTransactionId:rec.transactionId,refundBon:rec.bon}}));
  kcReklamationProtokollSichern(eintraege,`Bon ${rec.bon}`);   // r142 (G9): vorher ungeschützt, bei vollem Speicher still verloren
  eintraege.forEach(e=>kcSicherMeldenBeleg("entnahme",e));
}
async function kcReklamationBuchen(produktId,grund,ergebnis,bonReferenz){
  const produkt=PRODUCTS.find(p=>p.id===produktId);
  if(!produkt)throw new Error("Artikel nicht gefunden");
  if(!grund)throw new Error("Bitte einen Grund auswählen");
  const preis=Number(produkt.price||0);
  let betrag=0,transactionId=null,bon=null;
  if(ergebnis==="auszahlung"){
    // ECHTER FUND (Betreiber: "klappt irgendwie noch nicht"): hier stand vorher ein Aufruf von
    // recordComplaintRefund() - der schliesst SOFORT einen eigenen, fertigen Rückerstattungs-Bon
    // ab, komplett am laufenden Warenkorb vorbei, und liest dabei noch dazu die Eingabefelder
    // des ALTEN, unsichtbaren Reklamations-Panels aus (#complaintBonReference/#withdrawNote) -
    // nie die, die man im neuen 3-Schritt-Weg tatsächlich sieht. Der Betreiber wollte aber
    // ausdruecklich: der Vorfall landet im WARENKORB, der Betrag steht dort schon als
    // Auszahlungsbetrag - genau wie es addComplaintToCurrentCart() fuer den alten Weg bereits
    // richtig macht. Jetzt genau dieselbe, bereits bewaehrte Buchungsart, nur direkt aus den
    // eigenen Werten dieses Ablaufs (produkt/grund/bonReferenz), ohne Umweg über die alten
    // Modul-Variablen oder DOM-Felder.
    state.cart.push({key:`reklamation:${produkt.id}:${crypto.randomUUID()}`,id:`REFUND-${produkt.id}`,name:`Reklamation · ${produkt.name}`,price:-Math.abs(preis),category:"Reklamation",image:produkt.image,manualDeposit:false,qty:1,option:null,deposits:[],refund:true,lockedQuantity:true,complaint:{reason:grund,reference:bonReferenz||null,note:"",sourceProductId:produkt.id}});
    state.selectedCartKey=state.cart.at(-1)?.key||null;renderCart();
    betrag=preis;
  }else if(ergebnis==="ersatz"){
    // Eigener, winziger Bon nur mit dem Ersatzartikel zu 0 € - Bestand/Statistik bleiben korrekt
    // (ein ausgeschenktes Getränk zählt weiter), der laufende Warenkorb wird gesichert und danach
    // unverändert wiederhergestellt.
    const gesichert={cart:state.cart,cartStartedAt:state.cartStartedAt,given:state.given,discount:state.discount,selectedCartKey:state.selectedCartKey,cashSelections:state.cashSelections};
    state.cart=[{key:`ersatz:${produkt.id}:${crypto.randomUUID()}`,id:produkt.id,name:`Ersatz – ${produkt.name}`,price:0,category:produkt.category,image:produkt.image,manualDeposit:false,qty:1,option:null,deposits:[],halfAllowed:false,halfPrice:0,portionFactor:1,offerId:null,offerName:"",offerType:""}];
    state.cartStartedAt=new Date().toISOString();state.given=0;state.discount={percent:0,reason:"",note:"",keys:[]};state.selectedCartKey=null;state.cashSelections=[];
    let rec=null;
    try{rec=await completeSale("ersatz-reklamation",{silent:true})}
    finally{state.cart=gesichert.cart;state.cartStartedAt=gesichert.cartStartedAt;state.given=gesichert.given;state.discount=gesichert.discount;state.selectedCartKey=gesichert.selectedCartKey;state.cashSelections=gesichert.cashSelections;renderCart()}
    // KC-REKLAMATION-ERSATZ-OHNE-BON (r142, G2): lieferte completeSale keinen Bon (z. B. Kasse gesperrt, Fenster doppelt), stand
    // trotzdem „als Ersatz gebucht“ mit grünem Haken da und ein Protokoll ohne Bon wurde geschrieben. Jetzt: abbrechen, nichts protokollieren.
    if(!rec)throw new Error("Ersatz-Bon konnte nicht gebucht werden – es wurde nichts gebucht und nichts protokolliert. Bitte noch einmal versuchen.");
    transactionId=rec.transactionId;bon=rec.bon;
  }
  // Protokoll fuer ALLE drei Ergebnisse (auch "Nichts") - im vorhandenen Entnahme-Speicher, damit
  // es dieselbe Auswertung findet wie die bisherigen Reklamationsauszahlungen.
  const rows=safeArray(WITHDRAWAL_KEY);
  const eintrag={withdrawalId:crypto.randomUUID(),time:new Date().toISOString(),registerId:state.master.registerId,registerName:state.master.registerName,operator:state.master.operatorName,amount:0,amountCents:0,erstattungImBon:+betrag.toFixed(2),reason:"Reklamation",note:"",receiptAvailable:false,receiptAttachment:null,training:!!state.master.trainingMode,complaint:{reason:grund,outcome:ergebnis,reference:bonReferenz||null,articles:[{id:produkt.id,name:produkt.name,qty:1,unitPrice:preis,total:preis}],articleTotal:preis,adjustment:0,refundTransactionId:transactionId,refundBon:bon}};
  if(ergebnis==="ersatz"&&transactionId)kcReklamationProtokollSichern([eintrag],`Ersatz-Bon ${bon}`);   // r142 (G9)
  else{rows.push(eintrag);localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(rows))}
  kcSicherMeldenBeleg("entnahme",eintrag);
  return eintrag;
}
function addComplaintToCurrentCart(amount){
  const selected=[...complaintArticles.entries()].filter(([,qty])=>qty>0).map(([id,qty])=>({product:PRODUCTS.find(item=>item.id===id),qty})).filter(item=>item.product);
  if(!selected.length)throw new Error("Bitte mindestens einen Rückgabeartikel auswählen.");
  const reference=safeText(el("complaintBonReference").value,40)||null,note=safeText(el("withdrawNote").value,300),articleTotal=complaintArticleTotal(),currentDue=total();
  if(toCents(amount)>toCents(currentDue))throw new Error(`Die Reklamation (${money(amount)}) ist höher als der aktuelle Zahlbetrag (${money(currentDue)}). Bitte als separate Reklamationsauszahlung buchen.`);
  selected.forEach(({product,qty})=>state.cart.push({key:`complaint:${product.id}:${crypto.randomUUID()}`,id:`REFUND-${product.id}`,name:`Reklamation · ${product.name}`,price:-Math.abs(Number(product.price||0)),category:"Reklamation",image:product.image,manualDeposit:false,qty,option:null,deposits:[],refund:true,lockedQuantity:true,complaint:{reason:complaintReason,reference,note,sourceProductId:product.id}}));
  const adjustment=fromCents(toCents(amount)-toCents(articleTotal));
  if(toCents(adjustment)!==0)state.cart.push({key:`complaint-adjustment:${crypto.randomUUID()}`,id:"REFUND-ADJUSTMENT",name:"Reklamationsausgleich",price:-adjustment,category:"Reklamation",image:"",manualDeposit:false,qty:1,option:null,deposits:[],refund:true,lockedQuantity:true,complaint:{reason:complaintReason,reference,note,adjustment:true},...kcAusgleichSteuer(selected.map(({product,qty})=>kcMitSteuersatz({id:product.id,price:Number(product.price||0),qty})))});
  state.selectedCartKey=state.cart.at(-1)?.key||null;renderCart();notify("success",`Reklamation − ${money(amount)} wurde vom Zahlbetrag abgezogen`,"complaint-in-cart",6000)
}
el("saveWithdrawal").onclick=async()=>{
  const saveButton=el("saveWithdrawal");
  if(saveButton.disabled)return;
  if(!withdrawalReason)return setSystemHint("Bitte einen Entnahmegrund auswählen","warn");
  if(withdrawalReason===KC_AUSHILFE_GRUND&&!withdrawalAushilfe)return setSystemHint("Bitte die Aushilfe auswählen","warn");
  if(withdrawalReason==="Reklamation"){
    const selected=[...complaintArticles.entries()].filter(([,qty])=>qty>0);
    if(!selected.length)return setSystemHint("Bitte mindestens einen Rückgabeartikel und dessen Menge auswählen","warn");
    if(!complaintReason)return setSystemHint("Bitte einen Reklamationsgrund auswählen","warn");
  }
  const amount=Number(el("withdrawAmount").value);
  if(!Number.isFinite(amount)||amount<=0)return setSystemHint("Bitte einen gültigen Betrag eingeben","warn");
  saveButton.disabled=true;
  saveButton.textContent="WIRD GESPEICHERT …";
  try{
    if(withdrawalReason==="Reklamation"&&state.cart.some(item=>lineUnit(item)>0)){
      addComplaintToCurrentCart(+amount.toFixed(2));
      el("withdrawDialog").close();
      resetComplaint();
      return;
    }
    // KC-KASSE-REKLAMATION-NICHT-DOPPELT (r138, Paket C): Bisher wurde der Rueckerstattungs-Bon zuerst
    // gebucht und erst DANACH das Protokoll in localStorage geschrieben. War der Speicher voll, stand der Bon
    // schon in der Ablage, die Kasse meldete aber einen Fehler - erneutes Tippen buchte die Erstattung
    // ein zweites Mal. Jetzt: 1. vorher pruefen, ob das Protokoll Platz hat (sonst wird NICHTS gebucht),
    // 2. scheitert das Protokoll trotzdem, merkt sich die Kasse den gebuchten Vorgang; erneutes Tippen
    // traegt nur das Protokoll nach und bucht kein zweites Mal.
    if(kcReklamationNachtrag){
      const offen=kcReklamationNachtrag,vorher=safeArray(WITHDRAWAL_KEY);
      if(!vorher.some(w=>w.withdrawalId===offen.withdrawalId)){
        try{localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify([...vorher,offen]))}
        catch(err){throw new Error(`Speicher voll – die Reklamationsauszahlung (Bon ${offen.complaint?.refundBon||"?"}) ist bereits gebucht, nur das Protokoll fehlt. NICHT nochmal auszahlen; Speicher freigeben und erneut tippen.`)}
        kcSicherMeldenBeleg("entnahme",offen);
      }
      kcReklamationNachtrag=null;
      if(withdrawalReason==="Reklamation"){
        el("withdrawDialog").close();resetComplaint();
        setSystemHint(`Reklamationsprotokoll zu Bon ${offen.complaint?.refundBon||"?"} nachgetragen – keine zweite Auszahlung`,"ok");
        return;
      }
    }
    // KC-KASSE-BELEGFOTO-INDEXEDDB: das Foto zuerst in die eigene Ablage, im Eintrag nur der Verweis.
    const withdrawalId=crypto.randomUUID();
    let fotoVerweis=null,fotoFehler=false;
    if(withdrawalReceiptAttachment?.data){try{fotoVerweis=await kcBelegfotoAblegen(withdrawalId,withdrawalReceiptAttachment)}catch(err){console.error("Belegfoto",err);fotoFehler=true}}
    const rows=safeArray(WITHDRAWAL_KEY);
    const articleTotal=withdrawalReason==="Reklamation"?complaintArticleTotal():0;
    let complaintTransaction=null;
    const record={
      withdrawalId,time:new Date().toISOString(),
      registerId:state.master.registerId,registerName:state.master.registerName,
      operator:state.master.operatorName,amount:+amount.toFixed(2),amountCents:toCents(amount),
      reason:withdrawalReason,note:safeText(el("withdrawNote").value,500),
      receiptAvailable:withdrawalReceiptAvailable,receiptAttachment:fotoVerweis,
      training:!!state.master.trainingMode,
      aushilfe:withdrawalReason===KC_AUSHILFE_GRUND&&withdrawalAushilfe?{...withdrawalAushilfe}:null,
      complaint:withdrawalReason==="Reklamation"?{
        reason:complaintReason,reference:safeText(el("complaintBonReference").value,40)||null,
        articles:[...complaintArticles.entries()].map(([id,qty])=>{const product=PRODUCTS.find(item=>item.id===id);return{id,name:product?.name||id,qty,unitPrice:Number(product?.price||0),total:fromCents(toCents(Number(product?.price||0)*qty))}}),
        articleTotal,adjustment:fromCents(toCents(amount)-toCents(articleTotal)),
        refundTransactionId:null,refundBon:null
      }:null
    };
    if(withdrawalReason==="Reklamation"){
      const probe={...record,complaint:{...record.complaint,refundTransactionId:crypto.randomUUID(),refundBon:"X".repeat(Math.max(16,String(bonText()).length))}};
      try{localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify([...rows,probe]))}
      catch(err){throw new Error("Speicher voll – Reklamation NICHT gebucht, es wurde nichts ausgezahlt. Bitte Speicher freigeben.")}
      try{localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(rows))}catch(err){console.error(err)}
      complaintTransaction=await recordComplaintRefund(+amount.toFixed(2));
      record.complaint.refundTransactionId=complaintTransaction?.transactionId||null;
      record.complaint.refundBon=complaintTransaction?.bon||null;
    }
    rows.push(record);
    try{localStorage.setItem(WITHDRAWAL_KEY,JSON.stringify(rows))}
    catch(err){
      if(complaintTransaction){kcReklamationNachtrag=record;throw new Error(`Auszahlung ist gebucht (Bon ${complaintTransaction.bon}), das Protokoll konnte nicht gespeichert werden (Speicher voll). NICHT nochmal auszahlen – nach dem Freigeben erneut tippen, dann wird nur das Protokoll nachgetragen.`)}
      throw new Error("Speicher voll – Entnahme NICHT gespeichert. Bitte Speicher freigeben.");
    }
    kcSicherMeldenBeleg("entnahme",record);
    el("withdrawDialog").close();
    if(withdrawalReason==="Reklamation")resetComplaint();
    setSystemHint(`${money(record.amount)} ${record.reason==="Reklamation"?`Reklamationsauszahlung · ${record.complaint.reason}`:`Entnahme · ${record.reason}${record.aushilfe?` · ${record.aushilfe.name}`:""}`} gespeichert`,record.reason==="Reklamation"?"error":"ok"); // KC-KASSE-AUSZAHLUNG-ROT
    kcGruenerHakenZeigen(record.reason==="Reklamation"?"Reklamationsauszahlung":"Entnahme");
    if(complaintTransaction&&kcReklamationBonNrOffen===complaintTransaction.bon)kcSpeicherVollMelden(`Reklamationsbon ${complaintTransaction.bon} und Auszahlung sind gebucht (NICHT nochmal auszahlen), die nächste Bonnummer ist aber`);
    if(fotoFehler)setSystemHint(`${money(record.amount)} gespeichert – das Belegfoto konnte NICHT gespeichert werden`,"warn");
  }catch(err){
    console.error(err);
    setSystemHint(err?.message||"Entnahme konnte nicht gespeichert werden","error");
  }finally{
    saveButton.disabled=false;
    saveButton.textContent="ENTNAHME SPEICHERN";
  }
};


// BEFUND 01.09.2026, gemessen ueber die WLAN-Adresse: hier stand crypto.subtle.digest.
// Das gibt es nur im "sicheren Kontext" - https oder localhost. Das TABLET ruft die Kasse
// aber ueber http://192.168.178.79:8090 auf, und dort ist crypto.subtle undefined.
//
// Diese Funktion sitzt in completeSale: der Bon bekommt hier seine Pruefsumme, DANACH wird
// gespeichert und die Bonnummer hochgezaehlt. Warf sie, brach der ganze Abschluss ab -
// auf dem Tablet liess sich damit KEIN EINZIGER VERKAUF buchen. Gemessen: Warenkorb voll,
// Bezahlen ausgeloest, Bonnummer blieb auf 123 stehen, null Buchungen gespeichert.
// Am PC lief alles, weil 127.0.0.1 als sicher gilt - deshalb ist es nie aufgefallen.
//
// Jetzt ueber shared/kc-krypto.js: crypto.subtle wenn vorhanden, sonst dieselbe Rechnung in
// JavaScript mit identischem Ergebnis. Betrifft ueber diese eine Funktion auch Bonpruefsummen,
// Stornos, Backup-Pruefsummen und die Ledger-Kontrolle.
async function sha256Hex(text){
  if(window.KCKrypto)return window.KCKrypto.sha256Hex(text);
  const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function inspectLedger(rows,label){
  let previousHash=null,legacy=0;
  for(const row of rows){
    if(!row.recordHash){legacy++;continue}
    const expected=await sha256Hex(canonicalTransaction(row));
    if(expected!==row.recordHash)return {status:"fail",message:`${label}: Datensatz-Prüfsumme stimmt nicht.`};
    if(row.previousHash!==previousHash)return {status:"fail",message:`${label}: Prüfkette ist unterbrochen.`};
    previousHash=row.recordHash;
  }
  return legacy?{status:"warn",message:`${label}: ${legacy} übernommene Alt-Datensätze ohne Prüfkette.`}:{status:"pass",message:`${label}: ${rows.length} Datensätze geprüft.`};
}
let latestTuvReport=null;
async function runTuvSelfTest({show=false}={}){
  const tests=[],add=(id,name,status,message)=>tests.push({id,name,status,message});
  add("version","Versionsstand",/ Stand r\d+$/.test(VERSION)?"pass":"fail",`Geladene Version: ${VERSION}`);
  add("dev-admin-access","Entwicklerzugang deaktiviert",DEV_ADMIN_ACCESS?"warn":"pass",DEV_ADMIN_ACCESS?"Temporärer Candidate-Zugang ist aktiv. Keine Leading-/Release-Freigabe.":"Kein Entwicklerzugang aktiv.");
  try{const key="kc_tuv_storage_probe";localStorage.setItem(key,"ok");const ok=localStorage.getItem(key)==="ok";localStorage.removeItem(key);add("storage","Lokaler Datenspeicher",ok?"pass":"fail",ok?"Lesen und Schreiben erfolgreich.":"Schreib-/Lesetest fehlgeschlagen.")}catch(err){add("storage","Lokaler Datenspeicher","fail",err.message)}
  const activeGroups=GROUPS.filter(isActiveRecord),activeProducts=PRODUCTS.filter(isActiveRecord);
  const groupIds=new Set(GROUPS.map(x=>x.id)),productIds=new Set(PRODUCTS.map(x=>x.id));
  add("catalog","Artikelstamm",activeGroups.length&&activeProducts.length&&groupIds.size===GROUPS.length&&productIds.size===PRODUCTS.length?"pass":"fail",`${activeGroups.length} aktive Gruppen · ${activeProducts.length} aktive Artikel · IDs ${groupIds.size===GROUPS.length&&productIds.size===PRODUCTS.length?"eindeutig":"nicht eindeutig"}.`);
  const profileOk=Array.isArray(displayProfile.groupIds)&&Array.isArray(displayProfile.productIds)&&displayProfile.groupIds.some(id=>groupIds.has(id))&&displayProfile.productIds.some(id=>productIds.has(id));
  add("display","Kassenansicht",profileOk?"pass":"fail",profileOk?"Mindestens eine gültige Gruppe und ein gültiger Artikel sichtbar.":"Sichtbarkeitsprofil ist ungültig.");
  const real=readTransactions(),training=readTrainingTransactions();
  add("separation","Trainingstrennung",real.some(x=>x.training)?"fail":"pass",real.some(x=>x.training)?"Trainingsbuchung im Produktivspeicher gefunden.":`${real.length} Produktiv- und ${training.length} Trainingsvorgänge sauber getrennt.`);
  try{const realLedger=await inspectLedger(real,"Produktivspeicher"),trainingLedger=await inspectLedger(training,"Trainingsspeicher");add("ledger","Datensatz-Prüfkette",realLedger.status==="fail"||trainingLedger.status==="fail"?"fail":realLedger.status==="warn"||trainingLedger.status==="warn"?"warn":"pass",`${realLedger.message} ${trainingLedger.message}`)}catch(err){add("ledger","Datensatz-Prüfkette","fail",err.message)}
  add("crypto","Kryptografie",crypto?.subtle&&typeof crypto.randomUUID==="function"?"pass":"fail",crypto?.subtle?"Web-Crypto verfügbar.":"Web-Crypto nicht verfügbar.");
  add("qr","QR-Erzeugung",typeof qrcode==="function"?"pass":"fail",typeof qrcode==="function"?"Echtes QR-Modul geladen.":"QR-Modul fehlt.");
  const access=state.master.superAdminAccess,accessStatus=!access?.active?"warn":access.expiresAt&&Date.now()>new Date(access.expiresAt).getTime()?"fail":"pass";
  add("admin","Hauptverwalter-Zugang",accessStatus,!access?.active?"Kein Hauptverwalter-QR konfiguriert.":accessStatus==="fail"?"Hauptverwalter-QR ist abgelaufen.":"Aktive Hauptverwalter-Freigabe vorhanden.");
  const fiscal=state.master.fiscalMode||"off",tseComplete=fiscal==="tse"&&state.master.tseProvider&&state.master.tseSerial;
  add("fiscal","Interner Fiskalmodus",fiscal==="off"?"warn":tseComplete?"pass":"fail",fiscal==="off"?"Lokaler Modus ohne Fiskaladapter ist eingestellt.":tseComplete?"Adapterdaten sind hinterlegt; Verbindung ist im Echtbetrieb zusätzlich zu prüfen.":"Fiskaladapter ist aktiviert, aber nicht vollständig konfiguriert.");
  const counts={pass:tests.filter(x=>x.status==="pass").length,warn:tests.filter(x=>x.status==="warn").length,fail:tests.filter(x=>x.status==="fail").length};
  const overall=counts.fail?"fail":counts.warn?"warn":"pass";
  latestTuvReport={format:"KC_INTERNAL_SELF_TEST",formatVersion:1,officialCertification:false,testId:crypto.randomUUID(),generatedAt:new Date().toISOString(),app:"KC_MARKTKASSE_POS",appVersion:VERSION,registerId:state.master.registerId,registerName:state.master.registerName,fiscalMode:fiscal,summary:{overall,...counts},tests,diagnostics:{productCount:PRODUCTS.length,groupCount:GROUPS.length,transactionCount:real.length,trainingTransactionCount:training.length,closingCount:safeArray(CLOSING_KEY).length,withdrawalCount:safeArray(WITHDRAWAL_KEY).length,viewport:{width:window.innerWidth,height:window.innerHeight},browser:{userAgent:navigator.userAgent,language:navigator.language,online:navigator.onLine},healthCore:window.KCHealthCore?.status?.()||null}};
  localStorage.setItem(TUV_REPORT_KEY,JSON.stringify(latestTuvReport));
  const button=el("tuvButton");button.classList.remove("warn","fail");if(overall!=="pass")button.classList.add(overall);button.title=`Letzter Selbsttest: ${counts.pass} OK, ${counts.warn} Hinweise, ${counts.fail} Fehler`;
  if(show){
    const summary=el("tuvSummary");summary.className=`tuv-summary ${overall}`;summary.textContent=counts.fail?`${counts.fail} Fehler · ${counts.warn} Hinweise · ${counts.pass} bestanden`:counts.warn?`${counts.pass} bestanden · ${counts.warn} Hinweise`:`Alle ${counts.pass} Prüfungen bestanden`;
    el("tuvResults").innerHTML=tests.map(test=>`<div class="tuv-result"><span class="${test.status}">${test.status==="pass"?"✓":test.status==="warn"?"!":"×"}</span><div><b>${escapeHtml(test.name)}</b><small>${escapeHtml(test.message)}</small></div></div>`).join("");
  }
  return latestTuvReport;
}
el("tuvButton").onclick=async()=>{el("tuvDialog").showModal();await runTuvSelfTest({show:true})};
el("runTuvAgain").onclick=()=>runTuvSelfTest({show:true});
el("downloadTuvReport").onclick=async()=>{
  if(state.role!=="superadmin")return showMessage("Geschützter Export","!","Der Diagnoseexport ist nur im geschützten Bereich verfügbar.");
  await exportEncryptedHealthDiagnostic();
};

function renderHealthAdminStatus(){
  const node=el("healthAdminStatus");if(!node)return;
  const st=window.KCHealthCore?.status?.();
  if(!st){node.textContent="HealthCore nicht geladen.";return}
  node.textContent=`${st.settings.enabled?"Aktiv":"Aus"} · ${st.settings.level} · ${st.eventCount} technische Ereignisse · zuletzt ${st.lastCycle?`${st.lastCycle.elapsedMs} ms`:"noch kein Leerlaufzyklus"}`;
}
function generatedExportCode(){
  const bytes=crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map(b=>"ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"[b%57]).join("");
}
async function exportEncryptedHealthDiagnostic(){
  if(state.role!=="superadmin")return showMessage("Nicht erlaubt","!","Diagnoseexport benötigt den geschützten Bereich.");
  const code=el("healthExportCode")?.value||"";
  if(code.length<8)return showMessage("Exportcode fehlt","!","Bitte mindestens 8 Zeichen eingeben oder einen sicheren Code erzeugen.");
  const report=latestTuvReport||await runTuvSelfTest({show:false});
  const payload=window.KCHealthCore.buildDiagnostic({app:"KC_MARKTKASSE_POS",version:VERSION,registerId:state.master.registerId,display:{width:innerWidth,height:innerHeight}},report);
  const encrypted=await window.KCHealthCore.encryptDiagnostic(payload,code);
  downloadText(`${state.master.registerId}_Diagnose_${new Date().toISOString().replace(/[:.]/g,"-")}.kcdiag`,JSON.stringify(encrypted),"application/octet-stream");
  window.KCHealthCore.append("diagnostic-export","info",{format:encrypted.format});appendAdminAudit("diagnostic-export","success",{message:"Verschlüsselte Programmdiagnose"});renderHealthAdminStatus();
  showMessage("Diagnose exportiert","✓","Die Datei ist AES-256-GCM-verschlüsselt. Exportcode getrennt aufbewahren.");
}
el("healthDeepTestBtn")?.addEventListener("click",async()=>{el("tuvDialog").showModal();await runTuvSelfTest({show:true});renderHealthAdminStatus()});
el("healthGenerateCodeBtn")?.addEventListener("click",()=>{const code=generatedExportCode();el("healthExportCode").type="text";el("healthExportCode").value=code;showMessage("Exportcode erzeugt","✓","Code getrennt von der Diagnosedatei sicher aufbewahren.")});
el("healthExportBtn")?.addEventListener("click",()=>exportEncryptedHealthDiagnostic().catch(err=>showMessage("Export fehlgeschlagen","!",err.message)));
el("healthClearLogBtn")?.addEventListener("click",()=>askConfirm("Diagnosehistorie löschen","Nur technische HealthCore-Ereignisse werden gelöscht.",()=>{window.KCHealthCore?.clear?.();renderHealthAdminStatus();appendAdminAudit("diagnostics-clear","success")}));
["healthEnabledSetting","healthLevelSetting","healthRushProtectionSetting"].forEach(id=>el(id)?.addEventListener("change",()=>{window.KCHealthCore?.saveSettings?.({enabled:el("healthEnabledSetting").checked,level:el("healthLevelSetting").value,autoRushProtection:el("healthRushProtectionSetting").checked});renderHealthAdminStatus()}));

async function trySuperAdminQr(code){
  const raw=String(code||"").trim();
  if(!raw.startsWith("KCSUPER1:"))return false;
  if(adminAccessLocked())return true;
  const parts=raw.split(":"),credentialId=parts[1]||null,expiresUnix=Number(parts[2]||0),access=state.master.superAdminAccess;
  if(parts.length!==4||!credentialId||!Number.isFinite(expiresUnix)){
    registerAdminFailure("qr","QR-Code hat ein ungültiges Format.",credentialId);return true;
  }
  if(!access?.active||!access.hash){
    registerAdminFailure("qr","Kein aktiver Hauptverwalter-QR eingerichtet. Bitte das aktuelle Freigabepaket importieren.",credentialId);return true;
  }
  if(access.credentialId!==credentialId){
    registerAdminFailure("qr","Dieser QR-Code gehört nicht zur aktuellen Freigabe.",credentialId);return true;
  }
  if(Date.now()>expiresUnix*1000||(access.expiresAt&&Date.now()>new Date(access.expiresAt).getTime())){
    registerAdminFailure("qr","Der Hauptverwalter-QR ist abgelaufen.",credentialId);return true;
  }
  if(await sha256Hex(raw)!==access.hash){
    registerAdminFailure("qr","Hauptverwalter-QR ist ungültig.",credentialId);return true;
  }
  adminSperreZurueck();
  beginAdminSession("qr",access.owner||"Superadmin",credentialId);
  return true;
}
// V0.31.3.5: Dialogwechsel im Adminbereich immer erst nach vollständigem
// Schließen des Ausgangsdialogs. Ein unmittelbares showModal() im selben
// Ereigniszyklus konnte insbesondere auf Chromium-Tablets den Backdrop
// festhalten und die Oberfläche scheinbar einfrieren.
function runAfterDialogClosed(dialog,action){
  adminNavigationInProgress=true;
  const finish=()=>{
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      try{action()}
      catch(err){
        console.error("Admin navigation failed",err);
        window.KCHealthCore?.record?.("admin-navigation-error",{message:String(err?.message||err)});
        setSystemHint("Adminbereich konnte nicht geöffnet werden","warn");
        try{if(adminSession&&!el("adminHomeDialog").open)el("adminHomeDialog").showModal()}catch{}
      }finally{setTimeout(()=>{adminNavigationInProgress=false},80)}
    }));
  };
  if(dialog?.open){
    dialog.addEventListener("close",finish,{once:true});
    dialog.close();
  }else finish();
}
function openAdminTarget(target){
  runAfterDialogClosed(el("adminHomeDialog"),()=>{
    if(target==="reversal"){
      renderRecentBons();
      el("bonSearchResult").innerHTML="";
      el("bonPrintDialog").showModal();
      return;
    }
    openSettings();
    const requested=target==="devices"||target==="settings"?"general":target==="security"?"system":target;
    const tab=document.querySelector(`[data-settings-tab="${requested}"]`);
    if(tab&&requested!=="general")tab.click();
  });
}
document.querySelectorAll("[data-admin-target]").forEach(btn=>btn.onclick=()=>openAdminTarget(btn.dataset.adminTarget));
el("adminHomeDialog").addEventListener("close",()=>{if(!adminNavigationInProgress)endAdminSession("admin-home-closed")});
el("settingsDialog")?.addEventListener("close",()=>{if(!adminNavigationInProgress)endAdminSession("settings-closed")});
el("bonPrintDialog").addEventListener("close",()=>{if(adminSession&&!adminNavigationInProgress)endAdminSession("bon-dialog-closed")});




document.querySelectorAll("#groupToolbar button[data-command]").forEach(btn=>btn.onclick=()=>groupCommand(btn.dataset.command));
document.querySelectorAll("#articleToolbar button[data-command]").forEach(btn=>btn.onclick=()=>articleCommand(btn.dataset.command));


// V0.29.3: stabiler geheimer Zugang auf Maus, Touch und Stift
let secretHoldTimer=null;
let secretHoldStart=0;
let secretProgress=null;

function clearSecretHold(){
  clearTimeout(secretHoldTimer);
  secretHoldTimer=null;
  secretHoldStart=0;
  el("secretTrigger").classList.remove("admin-hold-active");
  if(secretProgress){secretProgress.remove();secretProgress=null}
}
function beginSecretHold(event){
  clearSecretHold();
  event.preventDefault();
  secretHoldStart=Date.now();
  el("secretTrigger").classList.add("admin-hold-active");
  secretProgress=null;
  if(event.pointerId!==undefined && el("secretTrigger").setPointerCapture){
    try{el("secretTrigger").setPointerCapture(event.pointerId)}catch{}
  }
  secretHoldTimer=setTimeout(()=>{
    openService();
    clearSecretHold();
  },5000);
}
function endSecretHold(event){
  if(secretHoldStart && Date.now()-secretHoldStart>=4900){
    openService();
  }
  clearSecretHold();
}
const secret=el("secretTrigger");
const PUBLIC_BETA = window.KC_RUNTIME_FLAGS?.publicBeta === true;
if(PUBLIC_BETA){
  secret.classList.remove("secret-trigger");
  secret.style.touchAction="manipulation";
  secret.setAttribute("aria-label", state.master.clubName || "Köcheclub Werne");
}else{
  secret.style.touchAction="none";
  secret.addEventListener("pointerdown",beginSecretHold);
  secret.addEventListener("pointerup",endSecretHold);
  secret.addEventListener("pointercancel",clearSecretHold);
  secret.addEventListener("contextmenu",e=>e.preventDefault());

  // Interner Ausweichzugang bleibt ausschließlich im internen Release aktiv.
  let secretTapCount=0,secretTapReset=null;
  secret.addEventListener("click",()=>{
    secretTapCount++;
    clearTimeout(secretTapReset);
    if(secretTapCount>=7){secretTapCount=0;openService()}
    secretTapReset=setTimeout(()=>secretTapCount=0,4000);
  });
}

el("serviceLogin").onclick=serviceLogin;
el("servicePin").addEventListener("keydown",e=>{
  if(e.key==="Enter"){e.preventDefault();serviceLogin(e)}
});
async function serviceQrLogin(e){
  e?.preventDefault();
  const code=el("serviceQrCode").value.trim();
  if(!code)return registerAdminFailure("qr","Bitte den Hauptverwalter-QR scannen oder einfügen.");
  if(!await trySuperAdminQr(code))registerAdminFailure("qr","Kein gültiger Hauptverwalter-QR-Code.");
}
el("serviceQrLogin").onclick=serviceQrLogin;
el("developerAdminLogin")?.addEventListener("click",developerAdminLogin);
if(!DEV_ADMIN_ACCESS)document.querySelector(".developer-access-box")?.remove();   // r173: Knopf gar nicht erst zeigen
el("serviceQrCode").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();serviceQrLogin(e)}});
let serviceScanBuffer="",serviceScanTimer=null;
el("serviceDialog").addEventListener("keydown",e=>{
  if(!el("serviceDialog").open||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==="Enter"&&serviceScanBuffer){
    e.preventDefault();e.stopPropagation();el("serviceQrCode").value=serviceScanBuffer;serviceScanBuffer="";clearTimeout(serviceScanTimer);serviceQrLogin(e);return;
  }
  if(e.key.length===1&&(serviceScanBuffer||e.key==="K")&&document.activeElement!==el("servicePin")){
    e.preventDefault();e.stopPropagation();serviceScanBuffer+=e.key;el("serviceQrCode").value=serviceScanBuffer;
    clearTimeout(serviceScanTimer);serviceScanTimer=setTimeout(()=>serviceScanBuffer="",250);
  }
},true);

el("productPagePrev").onclick=()=>{
  setProductPage(state.productPage-1);
};
el("productPageNext").onclick=()=>{
  setProductPage(state.productPage+1);
};


const OPENING_STEPS=[
  {id:"cash",label:"Anfangsbestand oder Nachfüllung einlesen"},
  {id:"scanner",label:"Scanner testen"},
  {id:"printer",label:"Bondrucker testen"},
  {id:"articles",label:"Artikel und Preise prüfen"},
  {id:"operator",label:"Bediener und Kassen-ID prüfen"}
];
const CLOSING_STEPS=[
  {id:"stop",label:"Verkauf beenden"},
  {id:"closing",label:"Kassenabschlusscode erzeugen"},
  {id:"count",label:"Bargeld mit dem Zählsystem erfassen"},
  {id:"compare",label:"Soll-/Ist-Vergleich im Abgleichsystem durchführen"},
  {id:"backup",label:"Datenexport beziehungsweise Synchronisation prüfen"}
];
let workflowDone=new Set();
function openWorkflow(mode){
  state.workflowMode=mode;workflowDone=new Set();
  el("workflowTitle").textContent=mode==="opening"?"Öffnungsassistent":"Abschlussassistent";
  renderWorkflow();el("workflowDialog").showModal();
}
function workflowList(){return state.workflowMode==="opening"?OPENING_STEPS:CLOSING_STEPS}
function renderWorkflow(){
  const steps=workflowList();
  el("workflowSteps").innerHTML=steps.map((s,i)=>`<div class="workflow-step ${workflowDone.has(s.id)?"done":""}">
    <strong>${i+1}</strong><span>${s.label}</span><button type="button" data-step="${s.id}">${workflowDone.has(s.id)?"Erledigt ✓":"Erledigen"}</button>
  </div>`).join("");
  el("workflowSteps").querySelectorAll("button").forEach(b=>b.onclick=()=>{workflowDone.add(b.dataset.step);renderWorkflow()});
  el("workflowProgressText").textContent=`${workflowDone.size} von ${steps.length} erledigt`;
}
el("finishWorkflow").onclick=()=>{
  const steps=workflowList();
  if(workflowDone.size<steps.length)return setSystemHint("Bitte alle Schritte abschließen","warn");
  el("workflowDialog").close();
  setSystemHint(state.workflowMode==="opening"?"Kasse einsatzbereit":"Tagesabschluss vollständig");
  el("shiftStatus").textContent=state.workflowMode==="opening"?"Schicht aktiv":"Schicht beendet";
  if(state.workflowMode==="opening")enterKioskFullscreen();
};
el("openingAssistantBtn").onclick=()=>{enterKioskFullscreen();openWorkflow("opening")};

const SCREEN_SAVER_IDLE_MS=5*60*1000;
let screenSaverTimer=null;
let screenSaverCountdownTimer=null;
let screenSaverDeadline=Date.now()+SCREEN_SAVER_IDLE_MS;
let screenSaverActive=false;

function updateScreenSaverClock(){
  const node=el("screenSaverTime");
  if(!node)return;
  const now=new Date();
  const weekday=now.toLocaleDateString("de-DE",{weekday:"long"});
  const date=now.toLocaleDateString("de-DE",{day:"2-digit",month:"2-digit",year:"2-digit"});
  const time=now.toLocaleTimeString("de-DE",{hour:"2-digit",minute:"2-digit"});
  node.textContent=`Heute ist ${weekday}, der ${date}. Es ist ${time} Uhr.`;
}
function updateScreenSaverCountdown(){
  const node=el("screenSaverCountdown");
  if(!node)return;
  if(screenSaverActive){
    node.textContent="Zum Aufwecken Bildschirm berühren – keine PIN nötig";
    return;
  }
  if(state.master.rushMode){
    node.textContent="Automatische Abdunklung in Stoßzeiten pausiert";
    return;
  }
  const remaining=Math.max(0,screenSaverDeadline-Date.now());
  const min=Math.floor(remaining/60000);
  const sec=Math.floor((remaining%60000)/1000);
  node.textContent=`Automatische Abdunklung in ${String(min).padStart(2,"0")}:${String(sec).padStart(2,"0")}`;
}
function showScreenSaver(reason="manual"){
  if(KC_EMBEDDED_TRAINING||state.master.rushMode)return;
  if(reason==="idle"&&(state.cart.length||state.saleInProgress||state.discount.haendlerausweis||document.querySelector('dialog[open],#kcPinLockOverlay,#kcStartkarteOverlay'))){resetScreenSaverTimer();return;}
  const saver=el("screenSaver");
  if(!saver)return;
  screenSaverActive=true;
  saver.hidden=false;
  saver.dataset.reason=reason;
  updateScreenSaverClock();
  updateScreenSaverCountdown();
  clearInterval(screenSaverCountdownTimer);
  screenSaverCountdownTimer=setInterval(()=>{updateScreenSaverClock();updateScreenSaverCountdown();},1000);
  document.body.classList.add("screen-saver-active");
}
function hideScreenSaver(){
  const saver=el("screenSaver");
  if(!saver||!screenSaverActive)return;
  saver.hidden=true;
  screenSaverActive=false;
  clearInterval(screenSaverCountdownTimer);
  document.body.classList.remove("screen-saver-active");
  resetScreenSaverTimer();
}
function resetScreenSaverTimer(){
  clearTimeout(screenSaverTimer);
  if(KC_EMBEDDED_TRAINING){
    clearInterval(screenSaverCountdownTimer);
    screenSaverActive=false;
    el("screenSaver")?.setAttribute("hidden","");
    document.body.classList.remove("screen-saver-active");
    return;
  }
  screenSaverDeadline=Date.now()+SCREEN_SAVER_IDLE_MS;
  updateScreenSaverCountdown();
  if(screenSaverActive||state.master.rushMode)return;
  screenSaverTimer=setTimeout(()=>showScreenSaver("idle"),SCREEN_SAVER_IDLE_MS);
}
let wakeTouch=false,wakeTouchTimer=null;
function registerScreenActivity(event){
  if(wakeTouch&&['pointerup','touchend','click'].includes(event.type)){
    event.preventDefault();event.stopImmediatePropagation();
    if(event.type==='click'){wakeTouch=false;clearTimeout(wakeTouchTimer);}return;
  }
  if(screenSaverActive){
    const pointer=['pointerdown','touchstart'].includes(event.type);
    if(pointer){wakeTouch=true;clearTimeout(wakeTouchTimer);wakeTouchTimer=setTimeout(()=>{wakeTouch=false},700);}
    event.preventDefault();hideScreenSaver();
    // Ein Scan weckt auf UND wird vollständig verarbeitet. Enter/Touch weckt nur auf.
    if(pointer||event.key==='Enter'||event.key===' '||event.key==='Escape'){event.stopImmediatePropagation();return;}
  }
  resetScreenSaverTimer();
}
['pointerdown','pointerup','touchstart','touchend','click','keydown'].forEach(type=>{
  document.addEventListener(type,registerScreenActivity,{capture:true,passive:false});
});
el("screenSaver")?.addEventListener("click",hideScreenSaver);
el("screenSaver")?.addEventListener("keydown",event=>{
  if(event.key==="Enter"||event.key===" "||event.key==="Escape")hideScreenSaver();
});
if(el("screenLockBtn")){
  el("screenLockBtn").hidden=KC_EMBEDDED_TRAINING;
  el("screenLockBtn").onclick=()=>showScreenSaver("manual");
}
resetScreenSaverTimer();
setInterval(updateScreenSaverCountdown,1000);
// Unterstützte Browser können in Stoßzeiten auch die Geräte-Abschaltung verhindern.
let rushWakeLock=null,rushWakePending=false;
async function updateRushWakeLock(){
  if(!state.master.rushMode||document.visibilityState!=="visible"){
    const old=rushWakeLock;rushWakeLock=null;try{await old?.release?.()}catch{}return;
  }
  if(rushWakeLock||rushWakePending||!navigator.wakeLock?.request)return;
  rushWakePending=true;
  try{const lock=await navigator.wakeLock.request('screen');
    if(!state.master.rushMode||document.visibilityState!=="visible"){await lock.release();return;}
    rushWakeLock=lock;lock.addEventListener('release',()=>{if(rushWakeLock===lock)rushWakeLock=null;});
  }catch{}finally{rushWakePending=false;}
}
document.addEventListener('visibilitychange',updateRushWakeLock);
document.addEventListener('pointerdown',()=>{if(state.master.rushMode)updateRushWakeLock()},{passive:true});
updateRushWakeLock();

el("rushModeBtn").onclick=()=>{
  const activating=!state.master.rushMode;
  if(activating&&state.master.trainingMode&&!KC_TRAINING_FEST&&state.cart.length){setSystemHint(TRAINING_BON_OFFEN,"warn");notify("warning",TRAINING_BON_OFFEN,"training-bon-offen",6000);return}
  state.master.rushMode=activating;
  if(activating&&state.master.trainingMode&&!KC_TRAINING_FEST){state.master.trainingMode=false;notify("warning","Trainingsmodus wurde beendet, weil Stoßzeiten aktiviert wurden","training-rush-exclusive",5000)}
  if(state.master.rushMode){clearTimeout(screenSaverTimer);if(screenSaverActive)hideScreenSaver()}else resetScreenSaverTimer();
  updateRushWakeLock();
  saveMaster();applyModes();renderCategories();renderProducts();
  setSystemHint(state.master.rushMode?(KC_TRAINING_FEST?"Stoßzeiten aktiv – Übung läuft weiter, automatische Displayabdunklung ist pausiert":"Stoßzeiten aktiv – Trainingsmodus und automatische Displayabdunklung sind pausiert"):"Normalbetrieb aktiv");
};

el("resetWorkspaceBtn")?.addEventListener("click",()=>{workspaceDraft=defaultWorkspace();renderWorkspaceEditor()});
el("compactWorkspaceBtn")?.addEventListener("click",()=>workspacePreset("compact"));
el("touchWorkspaceBtn")?.addEventListener("click",()=>workspacePreset("touch"));
el("professionalWorkspaceBtn")?.addEventListener("click",()=>workspacePreset("professional"));

// KC-KASSE-TRAINING-LEERER-BON (19.12.2026): Mit offenem Bon wird nicht zwischen Übung und echtem Verkauf gewechselt -
// sonst würde ein echter Bon als Übungsbon gebucht (Geld in der Kasse, kein Umsatz) oder umgekehrt.
const TRAINING_BON_OFFEN="Erst den offenen Bon abschließen oder verwerfen – dann lässt sich der Trainingsmodus umschalten.";
function setTrainingMode(active){if(KC_TRAINING_FEST){if(!active)setSystemHint("Schulung: Übungsmodus bleibt an");return !!active}if(active&&state.master.rushMode){setSystemHint("Trainingsmodus ist während Stoßzeiten nicht verfügbar","warn");return false}if(!!active!==!!state.master.trainingMode&&state.cart.length){setSystemHint(TRAINING_BON_OFFEN,"warn");notify("warning",TRAINING_BON_OFFEN,"training-bon-offen",6000);return false}if(!!active!==!!state.master.trainingMode){resetDiscount();renderCart();}state.master.trainingMode=!!active;saveMaster();applyModes();setSystemHint(state.master.trainingMode?"Testmodus aktiv – keine echten Umsätze":"Testmodus beendet – Produktivmodus aktiv",state.master.trainingMode?"warn":"ok");return true}
el("trainingModeBtn").onclick=()=>setTrainingMode(!state.master.trainingMode);
el("trainingModeTopBtn").onclick=()=>setTrainingMode(!state.master.trainingMode);
el("exitTrainingModeBtn")?.addEventListener("click",()=>setTrainingMode(false));
function openSelectedQuantity(){const item=selectedCartItem();if(!item)return setSystemHint("Zuerst eine Einkaufswagenzeile antippen","warn");if(istHalbeZeile(item))return setSystemHint(HALB_GESPERRT,"warn");if(gutscheinZeile(item))return setSystemHint("Gutschein-Betrag steht fest","warn");el("quantityArticleName").textContent=item.name;el("customQuantity").value=item.qty;el("quantityDialog").showModal()}
el("moreQuantityBtn").onclick=openSelectedQuantity;
el("undoQuantityBtn").onclick=undoQuantityChange;
let quickQuantityKey=null;
let quickQuantityLastAt=0;
// KC-KASSE-MENGE-GESPERRT (18.12.2026): Zeilen mit fester Menge (Reklamation, Gutschein) liessen sich ueber die Mengentasten,
// "Menge eingeben" und den Zahlenblock doch vervielfachen - aus 3,50 EUR Auszahlung wurden 17,50 EUR, im Reklamations-
// protokoll standen weiter 3,50 EUR. Die Sperre (lockedQuantity) gilt jetzt auf ALLEN Mengenwegen, nicht nur bei + und -.
const MENGE_GESPERRT="Reklamationspositionen werden im Reklamationsdialog geändert";
let kcMengeBestaetigt=null; // KC-KASSE-MENGE-RUECKFRAGE: {k,m} nur während der bestätigten Übernahme
function applyQuantity(q){
  const item=selectedCartItem();
  if(!item)return;
  if(istHalbeZeile(item))return setSystemHint(HALB_GESPERRT,"warn");
  if(gutscheinZeile(item))return setSystemHint("Gutschein-Betrag steht fest","warn");
  if(item.lockedQuantity)return setSystemHint(MENGE_GESPERRT,"warn");
  // KC-KASSE-MENGE-GANZ (19.12.2026): "Andere Menge" nahm 2,5 und 1000 an - jetzt wie der Zahlenblock nur ganze Zahlen 1 bis 999.
  const menge=Number(String(q).replace(",","."));
  if(!Number.isInteger(menge)||menge<1||menge>999)return setSystemHint("Menge muss eine ganze Zahl zwischen 1 und 999 sein","warn");
  // KC-KASSE-MENGE-RUECKFRAGE (r181, elfte Prüfung): eine dreistellige Menge ist fast immer ein Tippfehler (999 x 5,50 = 5.494,50) -
  // ab 100 fragt die Kasse einmal nach, bevor sie die Menge übernimmt.
  // KC-KASSE-MENGE-LUECKEN (r182): ein Schritt um 1 oberhalb von 100 (Mengenfenster + / −) fragt nicht jedes Mal erneut
  if(menge>=100&&!(Number(item.qty)>=100&&Math.abs(menge-Number(item.qty))<=1)&&!(kcMengeBestaetigt&&kcMengeBestaetigt.k===item.key&&kcMengeBestaetigt.m===menge)){const k=item.key;return askConfirm("Große Menge",`${item.name}: Menge ${menge} – das sind ${money(fromCents(toCents(lineUnit(item)*menge)))}. Stimmt das?`,()=>{kcMengeBestaetigt={k,m:menge};state.selectedCartKey=k;try{applyQuantity(menge)}finally{kcMengeBestaetigt=null}})}
  rememberQuantityChange(item);
  item.qty=menge;
  quickQuantityKey=null;
  renderCart();
  if(el("quantityDialog").open)el("quantityDialog").close();
  // KC-KASSE-MENGE-MELDUNG (16.12.2026, Betreiber: "beim Artikel antippen kommt Meldung, aber wenn ich im Zusatzfenster
  // z. B. Menge ändere, kommt keine Meldung"): Mengenfenster (1-6, + / −), Mengenreihe und "Menge eingeben" melden jetzt oben.
  notify("info",`${item.name} – Menge jetzt ${String(item.qty).replace(".",",")}`,`qty:${item.key}`);
}
function applyQuickQuantity(q){
  const item=selectedCartItem();
  if(!item)return;
  if(istHalbeZeile(item))return setSystemHint(HALB_GESPERRT,"warn");
  if(gutscheinZeile(item))return setSystemHint("Gutschein-Betrag steht fest","warn");
  if(item.lockedQuantity)return setSystemHint(MENGE_GESPERRT,"warn");
  const value=Math.max(1,Number(q)||1);
  const now=Date.now();
  // KC-KASSE-MENGE-GANZ (r180, elfte Prüfung): dieselbe Grenze wie bei "Andere Menge" - die Schnellmenge hatte keine Obergrenze.
  // KC-KASSE-MENGE-LUECKEN (r182): beim Überschreiten von 99 fragt auch die Mengenreihe einmal nach.
  let kcNeu=quickQuantityKey===item.key&&now-quickQuantityLastAt<4000?Number(item.qty||0)+value:value;
  if(!Number.isInteger(kcNeu)||kcNeu>999){kcNeu=Math.min(999,Math.max(1,Math.round(kcNeu)||1));setSystemHint("Menge höchstens 999","warn")}
  const kcFertig=()=>{quickQuantityKey=item.key;quickQuantityLastAt=Date.now();renderCart();notify("info",`${item.name} – Menge ${item.qty}`,`quickqty:${item.key}`,1200)};
  if(!kcMengeSetzenGeprueft(item,kcNeu,()=>rememberQuantityChange(item),kcFertig))return;
  quickQuantityKey=item.key;
  quickQuantityLastAt=now;
  renderCart();
  notify("info",`${item.name} – Menge ${item.qty}`,`quickqty:${item.key}`,1200);
}
document.querySelectorAll("[data-qty]").forEach(b=>b.onclick=()=>applyQuantity(b.dataset.qty));
document.querySelectorAll("[data-cart-qty]").forEach(button=>button.onclick=()=>applyQuickQuantity(button.dataset.cartQty));
el("applyCustomQuantity").onclick=()=>applyQuantity(el("customQuantity").value);


function saveManualTip(amount){
  const record=saveTipRecord(amount,"manual",el("tipBonNumber").value.trim()||null,el("tipNote").value.trim());
  if(!record)return setSystemHint("Bitte gültigen Trinkgeldbetrag eingeben","warn");
  setGiven(0);state.keypadBuffer="";
  el("tipDialog").close();
  if(kcNachtragOffen())return;   // KC-KASSE-TRINKGELD-SPEICHER-VOLL (r140, E5): Fehlermeldung stehen lassen, kein „gespeichert“
  setSystemHint(`${money(record.amount)} Trinkgeld gespeichert`);
  kcGruenerHakenZeigen("Trinkgeld");
}
el("tipBtn").onclick=()=>{
  // Im Bargeldmodus darf TRINKGELD direkt auf den gerade eingetippten Ziffernblockwert reagieren.
  // Der Bediener muss dafuer NICHT erst OK druecken: 2,00 eintippen -> TRINKGELD = 2,00 Trinkgeld.
  if((state.keypadMode||"cash")==="cash"&&state.keypadBuffer){
    const direkt=keypadNumber();
    if(Number.isFinite(direkt)&&toCents(direkt)>0)setGiven(direkt);
  }
  const due=total();
  // KC-F-M4 (22.12.2026, Prüfung fünf): Pfand-Bon (Auszahlung) + TRINKGELD nur nach Rückfrage – wie bei SONDER (08.10.2026).
  // TRINKGELD liegt neben PFAND; ein Fehltipp behielt sonst das Pfand des Kunden still als Trinkgeld.
  if(state.cart.length&&toCents(due)<0)return askConfirm("Pfand als Trinkgeld buchen?",`${money(Math.abs(due))} Pfand NICHT auszahlen, sondern als Trinkgeld für das Team buchen? (Zum Auszahlen: Abbrechen und BAR antippen.)`,()=>pfandAlsTrinkgeldVerbuchen());
  // Offener positiver Bon + mehr Geld als Zahlbetrag: TRINKGELD bedeutet hier nicht den
  // kompletten erfassten Betrag als separaten Tipp, sondern genau das vorhandene Wechselgeld.
  // Beispiel 6,00 EUR Bon + 10,00 EUR erfasst -> Verkauf abschliessen, 4,00 EUR Trinkgeld,
  // kein Rueckgeld. STIMMT SO bleibt als eigener Bedienweg fuer denselben wirtschaftlichen
  // Abschluss erhalten; diese Abzweigung verhindert vor allem die gefaehrliche 10-EUR-Tippbuchung.
  if(state.cart.length&&toCents(due)>0&&toCents(state.given)>toCents(due))return wechselgeldAlsTrinkgeldVerbuchen();
  // Bedienregel am Stand: Sobald ueber Muenz-/Scheintaste ODER Ziffernblock ein Betrag
  // erfasst wurde, bedeutet der anschliessende TRINKGELD-Knopf eindeutig: GENAU DIESEN
  // Betrag sofort als Trinkgeld buchen. Kein Dialog und keine Interpretation als Zahlbetrag.
  if(toCents(state.given)>0){
    const betrag=+state.given.toFixed(2);
    const bon=null;   // KC-KASSE-TRINKGELD-OHNE-OFFENEN-BON (r139, D3): der offene Bon ist noch nicht gebucht - seine Nummer kann verworfen und neu vergeben werden (Storno buchte dann das Trinkgeld ab)
    const record=saveTipRecord(betrag,"manual-direct",bon,state.cart.length?"Direkt erfasster Trinkgeldbetrag bei offenem Bon":"Trinkgeld ohne offenen Verkaufsbon");
    if(!record)return setSystemHint("Trinkgeld konnte nicht gespeichert werden","warn");
    setGiven(0);state.keypadBuffer="";renderKeypadDisplay();
    if(kcNachtragOffen())return;   // KC-KASSE-TRINKGELD-SPEICHER-VOLL (r140, E5)
    kcGruenerHakenZeigen("Trinkgeld");
    return setSystemHint(`${money(betrag)} Trinkgeld sofort verbucht`,"success","ein");
  }
  // Bei offenem Bon darf ein bereits erfasster Zahlbetrag nicht versehentlich komplett als
  // Trinkgeld vorbelegt werden. Ein Mehrbetrag wurde oben bereits eindeutig behandelt.
  const staged=!state.cart.length&&state.given>0?state.given:0;
  el("tipCustomAmount").value=staged?staged.toFixed(2).replace(".",","):"";
  el("tipBonNumber").value="";   // KC-KASSE-TRINKGELD-OHNE-OFFENEN-BON (r139, D3): keine Nummer eines noch nicht gebuchten Bons vorbelegen
  el("tipNote").value="";
  el("tipStagedAmount").hidden=!staged;
  el("tipStagedAmount").textContent=staged?`${money(staged)} aus den Geldtasten übernommen. Mehrere Münzen und Scheine können vorher nacheinander angeklickt werden.`:"";
  el("tipDialog").showModal();
};
document.querySelectorAll("[data-tip]").forEach(b=>b.onclick=()=>saveManualTip(b.dataset.tip));
el("saveCustomTip").onclick=()=>saveManualTip(String(el("tipCustomAmount").value).replace(",","."));
// 23.09.2026 (Betreiber: "Bei freiem Trinkgeld-Betrag sollte sich ein Zahlenfeld oeffnen zur
// Eingabe ueber Ziffern"): Betrags-Ziffernblock als eigenes Fenster - Euro mit Komma, genau wie
// beim Rueckgeld ("5" = 5,00 EUR, "2,5" = 2,50 EUR), hoechstens 4 Stellen vor und 2 nach dem Komma.
let zahlenfeldPuffer="",zahlenfeldFertig=null;
function zahlenfeldZeigen(){el("zahlenfeldAnzeige").textContent=zahlenfeldPuffer?`${zahlenfeldPuffer} €`:"0,00 €"}
function openZahlenfeld(titel,startwert,fertig){
  zahlenfeldPuffer=startwert?String(startwert).replace(".",",").replace(/,00$/,""):"";zahlenfeldFertig=fertig;
  el("zahlenfeldTitel").textContent=titel;zahlenfeldZeigen();el("zahlenfeldDialog").showModal();
}
document.querySelectorAll("#zahlenfeldDialog [data-zf]").forEach(b=>b.onclick=()=>{
  const k=b.dataset.zf,[v,n]=zahlenfeldPuffer.split(",");
  if(k==="back")zahlenfeldPuffer=zahlenfeldPuffer.slice(0,-1);
  else if(k===","){if(n===undefined)zahlenfeldPuffer=(v||"0")+","}
  else if(n!==undefined){if(n.length<2)zahlenfeldPuffer+=k}
  else if(v.replace(/^0+/,"").length<4)zahlenfeldPuffer=(v+k).replace(/^0+(?=\d)/,"");
  zahlenfeldZeigen();
});
el("zahlenfeldOk").onclick=()=>{
  const wert=Number(String(zahlenfeldPuffer||"0").replace(",","."));
  el("zahlenfeldDialog").close();
  if(zahlenfeldFertig)zahlenfeldFertig(wert);
};
el("tipCustomAmount").addEventListener("click",()=>openZahlenfeld("Trinkgeld – freier Betrag",el("tipCustomAmount").value,wert=>{
  el("tipCustomAmount").value=wert>0?wert.toFixed(2).replace(".",","):"";
}));


// Der Aufrunden-Dialog ist vorbereitet, der sichtbare Button aber optional.
// Ein fehlender Zusatzbutton darf den Start der Verkaufsoberfläche nie abbrechen.
el("roundUpBtn")?.addEventListener("click",openRoundUp);
el("applyRoundUpCustom").onclick=()=>applyRoundUp(Number(el("roundUpCustom").value));
function confirmOperator(profile,source="button"){
  if(!profile)return false;state.master.operatorName=profile.name;state.operatorConfirmedForSale=true;saveMaster();renderHeader();
  // BEFUND: wurde der Ausweis bei GEOEFFNETER Bedienerliste gescannt - also genau so, wie man
  // es tut, wenn man vorher oben links auf die Bedienertaste gedrueckt hat -, wechselte der
  // Bediener im Hintergrund, das Fenster blieb offen und zeigte weiter den ALTEN Namen mit
  // Haken. Wer dann noch einmal tippte, meldete den Vorgaenger wieder an.
  const liste=document.getElementById("operatorDialog");
  if(liste?.open){try{liste.close()}catch{}}
  document.getElementById("operatorBtn")?.classList.remove("needs-confirmation");
  setSystemHint(`Bediener ${profile.name} per ${source==="qr"?"QR":"Taste"} bestätigt`);
  // KC-KASSE-PERSOENLICH: persoenliche Einstellungen der Bedienung anbieten (Taste) bzw. laden (Ausweis/Stechuhr).
  try{window.KCPersoenlich?.bedienerGewechselt(profile,source)}catch(e){console.warn("Persönliche Einstellungen übersprungen",e)}
  return true;
}
// BEFUND: der Bediener wurde mit saveMaster dauerhaft gespeichert. Nach einem Neustart der
// Kasse - auch nach einem versehentlichen Neuladen oder am naechsten Markttag - stand oben
// links noch der Bediener vom Vorabend, und jeder Verkauf lief unter SEINEM Namen, bis
// jemand es bemerkte. Vorgabe des Vereins: nach dem Start immer "Team", bis sich jemand
// ausdruecklich anmeldet. Der Ausweis selbst gilt danach unbegrenzt weiter, bis sich ein
// anderer anmeldet - nur ueber den Neustart wird er nicht mitgenommen.
function setzeBedienerAufTeam(){
  const profile=normalizeOperatorProfiles();
  const team=profile.find(x=>x.name==="Team")||profile[0];
  if(!team)return;
  if(state.master.operatorName!==team.name){state.master.operatorName=team.name;saveMaster()}
  state.operatorConfirmedForSale=state.master.requireOperatorConfirmation!==true;
}
// Erkennung der beiden Ausweisarten - bewusst ohne Ruecksicht auf Gross-/Kleinschreibung
// und ohne Abhaengigkeit von einem einzelnen Sonderzeichen (siehe Begruendung am Scanner-
// Empfang weiter unten).
// BEFUND 02.09.2026 (Betreiber): gescannt wurde "KCOPE1::team" - mit ZWEI Doppelpunkten, und
// die Kasse sagte "Ausweis nicht bekannt". Erlaubt war genau EIN Trennzeichen. Woher das zweite
// kommt (Scanner-Vorsatz, doppeltes Etikett, Layout), ist fuer die Kasse unerheblich: an einem
// Trennzeichen mehr oder weniger darf eine Anmeldung am Stand nicht scheitern. Jetzt sind
// beliebig viele Trennzeichen und Leerraeume erlaubt - der Teil DAHINTER entscheidet.
const BEDIENER_VORSATZ=/^KCOPE1[\s:\-_.,;]*/i;
function istBedienerausweis(code){return BEDIENER_VORSATZ.test(String(code||""))}
function istMitgliedsausweis(code){const s=String(code||"");return /^KNG\b/i.test(s)||/(^|[^A-Z0-9])KC-\d{3,5}([^0-9]|$)/i.test(s)}
function mitgliedsnummerAus(code){const t=String(code||"").match(/KC-\d{3,5}/i);return t?t[0].toUpperCase():""}
function operatorFromCode(code){
  const rein=String(code||"").trim().replace(BEDIENER_VORSATZ,"").toLowerCase();
  if(!rein)return null;
  return normalizeOperatorProfiles().find(profile=>String(profile.id||"").toLowerCase()===rein
    ||String(profile.code||"").toLowerCase()===String(code||"").trim().toLowerCase())||null;
}
function operatorFromKngQr(raw){
  // Die Mitgliedsnummer wird aus dem ganzen Code gezogen. Frueher war es das dritte Feld
  // hinter einem "|" - genau das Zeichen, das ein falsch eingestelltes Tastaturlayout zerstoert.
  const memberNo=mitgliedsnummerAus(raw)||String(raw||"").split("|")[2]?.trim()||"";
  if(!memberNo)return null;
  return normalizeOperatorProfiles().find(profile=>String(profile.memberNo||"").toUpperCase()===memberNo.toUpperCase())||null;
}
el("operatorBtn").onclick=()=>{
  const profiles=normalizeOperatorProfiles();
  // Anwesenheits-LED vor jedem Pseudonym (nicht vor "Team", das ist kein echter Mensch mit
  // eigenem Stempelstatus). Farbe kommt aus kc-team-praesenz.js - zentral vom Manager, wenn
  // erreichbar, sonst aus den rein lokalen Stempel-Daten dieser Kasse.
  el("operatorList").innerHTML=profiles.map(profile=>`<button type="button" data-operator-id="${escapeHtml(profile.id)}" class="${profile.name===state.master.operatorName?"active":""}">${profile.id==="team"?"":`<span class="operator-led operator-led-${window.KCTeamPraesenz?window.KCTeamPraesenz.farbe(profile.id):"rot"}"></span>`}${escapeHtml(profile.name)}${profile.name===state.master.operatorName?" ✓":""}</button>`).join("");
  el("operatorList").querySelectorAll("button").forEach(button=>button.onclick=()=>{confirmOperator(profiles.find(profile=>profile.id===button.dataset.operatorId));el("operatorDialog").close()});
  el("operatorDialog").showModal();
  window.KCTeamPraesenz?.aktualisieren();
};
// LEDs in der GEOEFFNETEN Bedienerliste live nachfuehren, ohne die Liste (und damit Fokus/
// Klick-Handler) komplett neu aufzubauen - es wechselt nur die Farbe je Punkt. Ueber ein
// Custom-Event statt eines direkten window.KCTeamPraesenz.onUpdate(...)-Aufrufs, weil
// kc-team-praesenz.js ERST NACH app.js laedt (siehe index.html) - ein direkter Aufruf hier
// wuerde ins Leere laufen, addEventListener funktioniert unabhaengig von der Ladereihenfolge.
window.addEventListener("kc-team-praesenz-update",()=>{
  aktualisiereOperatorBtnLed();
  if(!el("operatorDialog")?.open)return;
  el("operatorList").querySelectorAll("button[data-operator-id]").forEach(button=>{
    const led=button.querySelector(".operator-led");
    if(led&&window.KCTeamPraesenz)led.className=`operator-led operator-led-${window.KCTeamPraesenz.farbe(button.dataset.operatorId)}`;
  });
});
el("productSearchInput").addEventListener("input",()=>{state.productPage=0;renderProducts()});
el("panicHotspot").onclick=()=>el("panicDialog").showModal();
el("panicReturnBtn").onclick=()=>{
  document.querySelectorAll("dialog[open]").forEach(d=>{try{d.close()}catch{}});
  endAdminSession("panic-return");
};
document.body.classList.toggle("group-color-mode",state.master.groupColorMode!==false);

const KEYPAD_MODES={
  cash:{label:"BARGELD EINGEBEN",help:"Betrag eingeben. OK übernimmt ihn in die Rückgeldfunktion – der Bon bleibt offen."},
  quantity:{label:"MENGE ÄNDERN",help:"Position im Bon markieren, ganze Menge eingeben und OK drücken."},
  discount:{label:"POSITIONSRABATT",help:"Position markieren, Rabatt in Prozent eingeben und OK drücken."},
  article:{label:"ARTIKELNUMMER / BARCODE",help:"Artikelnummer oder Barcode eingeben und mit OK in den Bon übernehmen."},
  bon:{label:"BONNUMMER SUCHEN",help:"Bonnummer eingeben und mit OK suchen."},
  price:{label:"PREIS ÄNDERN",help:"Nur mit Serviceberechtigung: Position markieren, neuen Einzelpreis eingeben und OK drücken."},
  freibetrag:{label:"FREIE ZAHLUNG",help:"Betrag eingeben und OK legt „Divers“ zu diesem Preis in den Warenkorb."}
};
function setKeypadMode(mode){
  if(!KEYPAD_MODES[mode])mode="cash";
  if(mode==="price"&&state.role!=="superadmin"){
    setSystemHint("Preisänderung ist nur mit Serviceberechtigung möglich","warn");mode="cash";
  }
  state.keypadMode=mode;state.keypadBuffer="";
  document.querySelectorAll("[data-keypad-mode]").forEach(button=>button.classList.toggle("active",button.dataset.keypadMode===mode));
  el("keypadModeLabel").textContent=KEYPAD_MODES[mode].label;
  el("keypadHelp").textContent=KEYPAD_MODES[mode].help;
  document.querySelector(".keypad")?.classList.toggle("keypad-no-decimal",["quantity","article","bon"].includes(mode));document.querySelector(".keypad")?.classList.toggle("keypad-euro",keypadIstGeldEingabe(mode));
  renderKeypadDisplay();
  // Betreiber: "bei Freier Zahlung im Ziffernblock gelandet, aber dann steht nichts im Bon,
  // kann nichts kassieren" - #keypadModeLabel/#keypadHelp (oben gesetzt) stecken in
  // .keypad-display, die auf der Baukasten-Zahlen-Seite ausgeblendet ist (die eigene
  // RÜCKGELD-Karte ersetzt sie). Ohne sichtbaren Hinweis wusste niemand, dass hier erst OK
  // gedrueckt werden muss, bevor "Divers" in den Warenkorb kommt. updateChange() zeigt den
  // Hinweis deshalb zusaetzlich in der IMMER sichtbaren RÜCKGELD-Karte an.
  updateChange();
}
// Bargeld und Preis sind Geldbetraege: Ziffern ruecken von rechts nach, die letzten zwei
// Stellen sind immer die Cent - wie an jeder echten Kasse/jedem Taschenrechner. Vorher wurde
// der getippte Text woertlich als Zahl gelesen ("5","0" ergab 50,00 EUR statt 0,50 EUR) - schon
// zwei Tastendruecke reichten fuer versehentlich sehr hohe Betraege. Menge/Rabatt/Artikel/Bon
// sind keine Centbetraege und bleiben bei der woertlichen Eingabe.
// 23.09.2026 (Betreiber: "Ziffern nehmen die Betraege nicht gut an" -> "Ziffern in Euro mit
// Komma"): die Cent-Eingabe ("20" = 0,20 EUR, Komma wurde ignoriert) passte nicht zum Denken an
// der Kasse ("der Kunde gibt 20"). Jetzt: Ziffern sind Euro, Komma leitet die Cent ein
// ("20" = 20,00 EUR, "12,5" = 12,50 EUR). Gegen Fehlgriffe: hoechstens 4 Stellen vor dem Komma
// (bis 9.999,99 EUR), 2 danach - und die getippte Zahl steht gross oben in der Zahlecke.
function keypadIstGeldEingabe(mode){return mode==="cash"||mode==="price"||mode==="freibetrag"}
function keypadNumber(){
  return Number(String(state.keypadBuffer||"0").replace(",","."));
}
function renderKeypadDisplay(){
  const value=keypadNumber(),display=el("keypadDisplay");
  if(display){
    // 23.09.2026: Euro-Eingabe - genau das Getippte zeigen (z. B. "12,5 €")
    if(state.keypadMode==="cash"||state.keypadMode==="price")display.textContent=state.keypadBuffer?`${state.keypadBuffer} €`:money(0);
    else if(state.keypadMode==="discount")display.textContent=`${Number.isFinite(value)?value:0} %`;
    else display.textContent=state.keypadBuffer||"0";
  }
  // Betreiber: "kann keinen Betrag eingeben" bei Freier Zahlung - #keypadDisplay steckt
  // (wie #keypadModeLabel/#keypadHelp) in .keypad-display, die auf der Baukasten-Zahlen-
  // Seite ausgeblendet ist (die eigene RÜCKGELD-Karte ersetzt sie). Ohne sichtbare
  // Rueckmeldung beim Tippen wirkte es, als würde nichts passieren - weitergetippte Ziffern
  // haeuften sich unsichtbar im Speicher an, bis beim Bestaetigen ein voellig falscher, viel
  // zu hoher Betrag im Bon auftauchte. Waehrend der Eingabe zeigt die IMMER sichtbare grosse
  // Zahl (sonst RÜCKGELD/AUSZAHLUNG) den bereits eingegebenen Betrag deshalb live mit an.
  if(state.keypadMode==="freibetrag"){
    const cd=el("changeDisplay");
    if(cd)cd.textContent=money(Number.isFinite(value)?value:0);
  }
}
function applyKeypadValue(){
  const mode=state.keypadMode||"cash",value=keypadNumber();
  if(!state.keypadBuffer)return setSystemHint("Bitte zuerst eine Zahl eingeben","warn");
  if(mode==="cash"){
    if(!Number.isFinite(value)||value<=0)return setSystemHint("Ungültigen Bargeldbetrag korrigieren","warn");
    setGiven(value);setSystemHint(`Gegeben ${money(state.given)} · Rückgeld ${money(Math.max(0,state.given-total()))} · BAR-Taste zum Abschließen`);
  }else if(mode==="freibetrag"){
    if(!Number.isFinite(value)||value<=0)return setSystemHint("Ungültigen Betrag korrigieren","warn");
    addDiversItem(value);setKeypadMode("cash");return;
  }else if(mode==="quantity"){
    const item=selectedCartItem(),qty=Math.trunc(value);
    if(!item)return setSystemHint("Bitte zuerst eine Bonposition markieren","warn");
    if(item.lockedQuantity)return setSystemHint(gutscheinZeile(item)?"Gutschein-Betrag steht fest":MENGE_GESPERRT,"warn");
    if(istHalbeZeile(item))return setSystemHint(HALB_GESPERRT,"warn");
    if(!Number.isInteger(qty)||qty<1||qty>999)return setSystemHint("Menge muss eine ganze Zahl zwischen 1 und 999 sein","warn");
    const kcSetzen=()=>{rememberQuantityChange(item);item.qty=qty;renderCart();setSystemHint(`${item.name}: Menge auf ${qty} gesetzt`)};
    // KC-KASSE-MENGE-RUECKFRAGE (r181): ab 100 einmal nachfragen (wie bei "Andere Menge")
    if(qty>=100)askConfirm("Große Menge",`${item.name}: Menge ${qty} – das sind ${money(fromCents(toCents(lineUnit(item)*qty)))}. Stimmt das?`,kcSetzen);else kcSetzen();
  }else if(mode==="discount"){
    const item=selectedCartItem(),percent=Math.max(0,Math.min(100,value));
    if(!item)return setSystemHint("Bitte zuerst eine Bonposition markieren","warn");
    if(item.category==="Pfand"||item.manualDeposit)return setSystemHint("Auf Pfand ist kein Rabatt möglich","warn");
    if(percent>0){const setzen=()=>positionsrabattSetzen(item,percent,"Zahlenblock","");if(rabattArtFrei("position",setzen))setzen()}   // KC-KASSE-EINE-RABATTART
    else{item.positionDiscount=null;renderCart();setSystemHint(`${item.name}: 0 % Positionsrabatt`)}
  }else if(mode==="article"){
    const query=String(state.keypadBuffer).replace(/[,.]/g,"");
    // Zahlenblock und Scanner benutzen bewusst dieselbe Suchfunktion, damit eine Nummer nicht
    // auf dem einen Weg gefunden wird und auf dem anderen nicht.
    const product=window.KCArtikelnummern?.findeArtikel(productsForSale(),query)
      ||productsForSale().find(p=>String(p.barcode||"").replace(/\D/g,"")===query||(String(p.id||"").replace(/\D/g,"")!==""&&String(p.id||"").replace(/\D/g,"")===query));
    if(!product)return showMessage("Artikel nicht gefunden","!",`Keine Artikelnummer oder kein Barcode ${query} vorhanden.`);
    selectProduct(product.id);setSystemHint(`${product.name} über Zahlenblock gewählt`);
  }else if(mode==="bon"){
    const query=String(state.keypadBuffer).replace(/[,.]/g,""),row=allTransactions().find(t=>String(t.bon||t.bonNumber||"").replace(/\D/g,"")===query);
    if(!row)return showMessage("Bon nicht gefunden","!",`Bonnummer ${query} wurde nicht gefunden.`);
    showMessage(`Bon ${row.bon||row.bonNumber}`,money(Number(row.due??row.total??0)),`${new Date(row.time||row.endTime).toLocaleString("de-DE")} · ${row.operator||"ohne Bediener"} · ${(row.items||[]).length} Positionen`);
  }else if(mode==="price"){
    const item=selectedCartItem();
    if(state.role!=="superadmin")return setSystemHint("Preisänderung ist nur mit Serviceberechtigung möglich","warn");
    if(!item)return setSystemHint("Bitte zuerst eine Bonposition markieren","warn");
    if(!Number.isFinite(value)||value<0||value>9999)return setSystemHint("Preis muss zwischen 0 und 9.999 Euro liegen","warn");
    const before=item.price;item.price=fromCents(toCents(value));recordAdminChange("cart-item","price-override",item.key,{price:before},{price:item.price});renderCart();setSystemHint(`${item.name}: Preis auf ${money(item.price)} geändert`);
  }
  state.keypadBuffer="";renderKeypadDisplay();
}
function handleKeypad(key){
  if(key==="clear"){state.keypadBuffer="";if(state.keypadMode==="cash")setGiven(0);renderKeypadDisplay();return}
  if(key==="back"){state.keypadBuffer=state.keypadBuffer.slice(0,-1);renderKeypadDisplay();return}
  if(key==="ok"){applyKeypadValue();return}
  if(!/^\d$|^00$|^[,.]$/.test(key))return;
  if(keypadIstGeldEingabe(state.keypadMode||"cash")){
    const [vorKomma,nachKomma]=state.keypadBuffer.split(",");
    if(key===","||key==="."){if(nachKomma===undefined)state.keypadBuffer=(vorKomma||"0")+",";renderKeypadDisplay();return}
    for(const ziffer of key){
      const [v,n]=state.keypadBuffer.split(",");
      if(n!==undefined){if(n.length>=2)break;state.keypadBuffer+=ziffer}
      else{if(v.replace(/^0+/,"").length>=4)break;state.keypadBuffer=(v+ziffer).replace(/^0+(?=\d)/,"")}
    }
    renderKeypadDisplay();return;
  }
  const part=(key==="."||key===",")?",":key;
  if(part===","&&(state.keypadBuffer.includes(",")||["quantity","article","bon"].includes(state.keypadMode)))return;
  if(state.keypadBuffer.replace(/\D/g,"").length>=12)return;
  if(state.keypadBuffer==="0"&&part!==",")state.keypadBuffer="";
  state.keypadBuffer+=part;renderKeypadDisplay();
}
document.querySelectorAll(".keypad button").forEach(button=>button.onclick=()=>handleKeypad(button.dataset.key||button.textContent.trim()));
// BEFUND: die sechs Umschaltknoepfe des Zahlenblocks (Bargeld, Menge, Rabatt, Artikel, Bon,
// Preis) hatten NIE einen Klick-Handler. Die Funktion setKeypadMode gibt es, sie wurde aber
// nur beim Start einmal aufgerufen - ein Antippen bewirkte nichts. Aufgefallen ist das nie,
// weil die Knoepfe im bisherigen Layout auf Hoehe 0 gedrueckt und damit unsichtbar waren.
// Damit waren Menge und Rabatt ueber den Zahlenblock faktisch nicht benutzbar, obwohl beides
// vollstaendig eingebaut ist.
document.querySelectorAll("[data-keypad-mode]").forEach(button=>button.onclick=()=>setKeypadMode(button.dataset.keypadMode));
el("undoCashBtn").onclick=undoCashSelection;
el("voidBonBtn").onclick=voidBon;

// Neu, rein additiv (User-Wunsch, eingeschränkt): Warenkorb+Rückgeld vergrößert anzeigen, nur
// wenn man das Warenkorb-Symbol antippt ODER die STIMMT-SO-Funktion nutzt. Dazu ein deutlicher
// Schließen-Knopf, um das Fenster schnell wieder zu verlassen. Rührt keine bestehende Logik an.
(function(){
  const overlay=document.createElement("div");
  overlay.id="kcCartExpandOverlay";
  overlay.setAttribute("aria-hidden","true");
  document.body.appendChild(overlay);
  function schliessen(){document.body.classList.remove("kc-cart-expanded");produktSpalte.style.top=""}
  // Kompakte Artikel-Spalte ganz links: nur die aktive Warengruppe, gestapelt, Bild+Preis.
  const produktSpalte=document.createElement("div");
  produktSpalte.id="kcCartExpandProducts";
  document.body.appendChild(produktSpalte);
  // Favoritenleiste unten: die wichtigsten Artikel als kleine Knoepfe fuer schnelles Kassieren.
  const favoritenLeiste=document.createElement("div");
  favoritenLeiste.id="kcCartExpandFavorites";
  document.body.appendChild(favoritenLeiste);

  // BEFUND (echter Fehler, war der Grund fuer die leere Artikelspalte): oeffnen() hat die
  // Spalte gefuellt, BEVOR die Klasse kc-cart-expanded gesetzt war - und genau darauf prueft
  // diese Funktion in ihrer ersten Zeile. Sie ist beim Oeffnen also immer sofort wieder
  // ausgestiegen, die Spalte blieb leer. Deshalb setzt oeffnen() jetzt erst die Klasse.
  function renderKompakteArtikel(){
    if(!document.body.classList.contains("kc-cart-expanded"))return;
    // Dieselbe Auswahl wie im normalen Kassenbild, inklusive Favoriten/Angebote/Happy Hour -
    // vorher filterte diese Spalte nur nach p.category und haette bei diesen drei Reitern
    // grundsaetzlich nichts angezeigt.
    const liste=allProductsForCategory();
    produktSpalte.innerHTML=`<div class="kc-cep-head">${escapeHtml(state.activeCategory)}</div>`+
      `<div class="kc-cep-grid">`+liste.map(p=>
      `<button type="button" class="kc-cep-item" data-id="${escapeHtml(p.id)}" title="${escapeHtml(p.name)}">
         <img src="${safeImage(p.image)}" alt="">
         <span>${escapeHtml(p.shortName||p.name)}</span>
         <b>${money(p.price)}</b>
       </button>`
    ).join("")+`</div>`;
    produktSpalte.querySelectorAll(".kc-cep-item").forEach(btn=>btn.addEventListener("click",()=>selectProduct(btn.dataset.id)));
    renderFavoritenleiste();
    setzeSpaltenAnfang();
  }
  // Favoriten unabhaengig vom gewaehlten Reiter - sie sollen immer erreichbar sein.
  function favoritenArtikel(){
    return productsForSale().filter(p=>istFavorit(p));
  }
  function renderFavoritenleiste(){
    const liste=favoritenArtikel();
    favoritenLeiste.innerHTML=`<span class="kc-cef-titel">★</span>`+liste.map(p=>
      `<button type="button" class="kc-cef-item" data-id="${escapeHtml(p.id)}" title="${escapeHtml(p.name)}">
         <span>${escapeHtml(p.shortName||p.name)}</span><b>${money(p.price)}</b>
       </button>`).join("");
    favoritenLeiste.querySelectorAll(".kc-cef-item").forEach(btn=>btn.addEventListener("click",()=>selectProduct(btn.dataset.id)));
  }
  // Die Artikelspalte beginnt genau unter der Warengruppen-Zeile.
  //
  // BEFUND: mit einer festen Zahl ging das schief, sobald eine Warengruppe dazukam. Bei
  // Happy Hour sind es zeitweise sieben statt sechs Reiter - die brauchen eine dritte Reihe,
  // und der siebte war dann nur noch durch Scrollen erreichbar. Deshalb wird die tatsaechliche
  // Hoehe gemessen, statt sie zu raten: so passt es auch, wenn spaeter Gruppen dazukommen.
  function setzeSpaltenAnfang(){
    if(!document.body.classList.contains("kc-cart-expanded"))return;
    const reiter=el("categories");
    if(!reiter)return;
    produktSpalte.style.top=`${Math.round(reiter.getBoundingClientRect().bottom)+8}px`;
  }
  window.addEventListener("resize",setzeSpaltenAnfang);
  function oeffnen(){
    document.body.classList.add("kc-cart-expanded");
    renderKompakteArtikel();
    requestAnimationFrame(setzeSpaltenAnfang);
  }
  window.__kcRenderExpandedProducts=renderKompakteArtikel;
  document.querySelector(".cart-heading-icon")?.addEventListener("click",()=>{
    document.body.classList.contains("kc-cart-expanded")?schliessen():oeffnen();
  });
  // FRUEHER stand hier: el("exactCashBtn")?.addEventListener("click",oeffnen,{capture:true});
  // Damit baute sich beim Abschliessen die ganze Ansicht um - gemeint war nur ein Vergroessern
  // des Zahlbereichs. Das macht jetzt kc-zahl-zoom.js, ohne die Anordnung zu wechseln.
  overlay.addEventListener("click",schliessen);
  // Deutlicher Schließen-Knopf oben im vergrößerten Warenkorb-Fenster.
  const closeBtn=document.createElement("button");
  closeBtn.type="button";
  closeBtn.id="kcCartExpandClose";
  closeBtn.setAttribute("aria-label","Vergrößerte Ansicht schließen");
  closeBtn.title="Schließen";
  closeBtn.textContent="✕ SCHLIESSEN";
  closeBtn.addEventListener("click",schliessen);
  document.querySelector(".cart-area")?.appendChild(closeBtn);
})();
el("undoLastBtn").onclick=()=>{const i=state.cart.findIndex(x=>x.key===state.lastAdded);if(i>=0){state.cart[i].qty--;if(state.cart[i].qty<=0){const removed=state.cart.splice(i,1)[0];if(state.selectedCartKey===removed.key)state.selectedCartKey=state.cart.at(-1)?.key||null}if(!state.cart.length)state.cartStartedAt=null;renderCart()}};
async function checkoutSale(source="button"){
  if(state.saleInProgress)return false;
  if(!state.cart.length)return keinBonMeldung();
  const due=total(),isPayout=toCents(due)<0;
  let result;
  if(isPayout){
    result=await completeSale(source==="qr"?"cash-qr-payout":"cash-button-payout",{silent:false,directSettlement:false});
    if(new URLSearchParams(location.search).get("embeddedTraining")==="1")parent.postMessage({type:"KC_TRAINING_SALE_COMPLETED",source,due},"*");
    return result;
  }
  const cashEntered=toCents(state.given)>0;
  if(!cashEntered){
    setGiven(total());state.keypadBuffer="";renderKeypadDisplay();
    result=await completeSale(source==="qr"?"cash-qr-direct":"cash-button-direct",{silent:true,directSettlement:true});
    if(new URLSearchParams(location.search).get("embeddedTraining")==="1")parent.postMessage({type:"KC_TRAINING_SALE_COMPLETED",source,due},"*");
    return result;
  }
  if(toCents(state.given)<toCents(total())){
    return showMessage("Betrag nicht ausreichend","!",`Es fehlen noch ${money(total()-state.given)}. Bitte weiteren Schein, weitere Münzen oder einen höheren Betrag eingeben.`);
  }
  result=await completeSale(source==="qr"?"cash-qr-change":"cash-button-change",{silent:false,directSettlement:false});
  if(new URLSearchParams(location.search).get("embeddedTraining")==="1")parent.postMessage({type:"KC_TRAINING_SALE_COMPLETED",source,due},"*");
  return result;
}
el("cashSoundBtn").onclick=toggleCashSound;
el("payBtn").onclick=()=>checkoutSale("button");
// Derselbe Vorgang wie der grosse BAR-Knopf - nur eben dort erreichbar, wo beim Rueckgeld
// ohnehin hingeschaut wird. Bewusst dieselbe Funktion, keine zweite Abrechnungslogik.
el("cashChangeBtn")?.addEventListener("click",()=>checkoutSale("button"));
el("keepAsTipBtn")?.addEventListener("click",pfandAlsTrinkgeldVerbuchen);
el("cardBtn").onclick=()=>setSystemHint("EC-Kartenzahlung ist noch nicht verfügbar","warn");
el("staffBtn").onclick=()=>{
  if(!state.cart.length)return keinBonMeldung();
  // 08.10.2026 (Gesamtpruefung): Bei einem Minus-Bon (Pfandrueckgabe) bucht dieser Knopf eine SPENDE statt
  // auszuzahlen - ein Fehltipp kostete den Kunden sein Pfand. Jetzt erst nachfragen.
  if(toCents(total())<0)return askConfirm("Pfand als Spende buchen?",`${money(Math.abs(total()))} Pfand NICHT auszahlen, sondern als Spende für den Verein buchen? (Zum Auszahlen: Abbrechen und BAR antippen.)`,()=>pfandAlsSpendeVerbuchen());
  // KC-KASSE-SONDER (15.12.2026): der Knopf heisst jetzt SONDER und oeffnet das Sonder-Fenster
  // (Personal, Helfer, Rabatt) - gebucht wird erst dort.
  openSonder();
};
function personalBuchen(){
  if(!state.cart.length)return keinBonMeldung();
  const gesperrt=staffBlockedCartItems();if(gesperrt.length)return showMessage("Personalverbrauch nicht möglich",money(total()),`Nicht auf Personal buchbar: ${gesperrt.join(", ")}. Bitte diese Position${gesperrt.length>1?"en":""} entfernen oder normal abrechnen.`);const betragOhnePfand=internOhnePfand(()=>total());askConfirm("Personalverbrauch speichern",`${money(betragOhnePfand)} als Personalverbrauch protokollieren? (Pfand wird nicht berechnet - das Glas ist nur geliehen.)`,()=>{internPfandEntfernen();completeSale("internal-personal",{type:"personal"}).then(r=>{if(!r)internPfandZurueck()})})
};
// 23.09.2026 (Betreiber): "Personal bucht evtl. einen Gluehwein am Stand trinken, dann wird Pfand
// verbucht, aber es findet kein Ruecklauf statt." Bei Personal und Helfern ist das Glas nur
// geliehen - Pfand wird deshalb gar nicht erst berechnet (sonst steht ausgegebenes Pfand in der
// Auswertung, dem nie eine Rueckgabe gegenuebersteht). Nur wer im Artikel ausdruecklich
// "Pfand bei Personalverbrauch" angehakt hat, behaelt das Pfand. Das weggelassene Pfand bleibt
// als leihPfand an der Bonzeile stehen - nachvollziehbar, aber ohne Betrag.
function internPfandBleibt(item){const p=PRODUCTS.find(x=>x.id===item.id);return !!(p&&p.staffDeposit===true)}
function internOhnePfand(fn){const alt=state.cart.map(i=>i.deposits);state.cart.forEach(i=>{if(!internPfandBleibt(i)&&Array.isArray(i.deposits)&&i.deposits.length)i.deposits=[]});try{return fn()}finally{state.cart.forEach((i,k)=>{i.deposits=alt[k]})}}
// 08.10.2026: Gegenstueck - wurde der Personal-/Helfer-Bon NICHT gespeichert, kommt das Pfand zurueck.
function internPfandZurueck(){state.cart.forEach(i=>{if(Array.isArray(i.leihPfand)&&i.leihPfand.length&&!(i.deposits||[]).length){i.deposits=i.leihPfand;delete i.leihPfand}});renderCart()}
function internPfandEntfernen(){state.cart.forEach(i=>{if(!internPfandBleibt(i)&&Array.isArray(i.deposits)&&i.deposits.length){i.leihPfand=i.deposits;i.deposits=[]}})}
// 23.09.2026 (Betreiber): Helfer bekommen Essen und Getraenke gratis. Erst den Warenkorb buchen,
// dann SONDER -> Gruppe antippen (bis 15.12.2026: MEHR -> HELFER). Eigene Buchungsart "helfer" (kein Geld in der Kasse,
// nicht im Umsatz), eigene Zeile im X-Bericht und im Tagesabschluss, je Gruppe aufgeteilt.
const HELFER_GRUPPEN_STANDARD=["Bauhof","Stadtmarketing","Feuerwehr","Wachpersonal","Bühnenpersonal","Künstler","Artisten","Küche DO"];
function helferGruppen(){const eigene=state.master.helperGroups;return Array.isArray(eigene)&&eigene.length?eigene:HELFER_GRUPPEN_STANDARD}
// KC-KASSE-SONDER (15.12.2026, Betreiber: "Personal umbenennen in Sonder ... alle Sondersachen
// auflisten: Helfer, Personal und die Sachen unter Prozente"): ein Fenster, zwei Bloecke.
//   GRATIS  - Personal oder Helfergruppe antippen, kurze Rueckfrage, gebucht (wie bisher:
//             "internal-personal" bzw. "internal-helfer" mit Gruppe; kein Geld, kein Pfand).
//   RABATT  - Empfaenger mit festem Prozentsatz antippen: der Rabatt steht sofort auf dem ganzen
//             Warenkorb, danach wird normal kassiert. "ANDERER RABATT" oeffnet das bisherige
//             Rabattfenster (freier Prozentsatz, Sonstiges, Ergaenzung zum Grund).
// Liegt eine fuer Personal gesperrte Position im Bon, ist nur der GRATIS-Block grau (mit Grund);
// Rabatt bleibt moeglich. Der Weg MEHR -> Helfer entfaellt, es gibt nur noch diesen einen Weg.
function sonderRabattTasten(){
  prepareDiscountDialog();
  const tasten=[...document.querySelectorAll("#discountReasonButtons [data-discount-reason][data-discount-preset]")].map(b=>{
    const grund=b.dataset.discountReason,prozent=Number(b.dataset.discountPreset);
    const aktiv=globalDiscountAmount()>0&&state.discount.reason===grund&&Number(state.discount.percent)===prozent;
    return `<button type="button" class="${aktiv?"active":""}" data-sonder-rabatt="${escapeHtml(grund)}" data-sonder-prozent="${prozent}"><span>${escapeHtml(grund.toUpperCase())}</span><b>${prozent.toLocaleString("de-DE")} %</b></button>`;
  });
  tasten.push('<button type="button" id="sonderAndererRabatt" class="sonder-anderer"><span>ANDERER RABATT</span><b>…</b></button>');
  return tasten.join("");
}
function openSonder(){
  if(!state.cart.length)return keinBonMeldung();
  if(toCents(total())<0)return showMessage("Sonderbuchung nicht möglich",money(total()),"Im Bon steht eine Auszahlung (z. B. Pfandrückgabe). Bitte zuerst normal abrechnen.");
  positionDiscountTargetKey=null;
  el("sonderBetrag").textContent=money(total());
  const gesperrt=staffBlockedCartItems();
  el("sonderGratis").disabled=gesperrt.length>0;
  el("sonderGratisHinweis").hidden=!gesperrt.length;
  el("sonderGratisHinweis").textContent=gesperrt.length?`Nicht gratis buchbar: ${gesperrt.join(", ")}. Bitte diese Position${gesperrt.length>1?"en":""} entfernen oder normal abrechnen.`:"";
  el("helferGruppen").innerHTML=helferGruppen().map(g=>`<button type="button" data-helfer-gruppe="${escapeHtml(g)}">${escapeHtml(g)}</button>`).join(""); // r141 (F5): Gruppenname kommt aus den Stammdaten
  const rabattMoeglich=eligibleDiscountItems().length>0,rabattAktiv=globalDiscountAmount()>0,andereArt=rabattArt()==="position";   // KC-KASSE-EINE-RABATTART
  el("sonderRabatt").disabled=!rabattMoeglich;
  el("sonderRabattHinweis").hidden=rabattMoeglich&&!rabattAktiv&&!andereArt;
  el("sonderRabatt").classList.toggle("andere-rabattart",andereArt);
  el("sonderRabattHinweis").textContent=!rabattMoeglich?"Für diesen Einkaufswagen ist kein Rabatt möglich.":andereArt?rabattArtGrund():rabattAktiv?`Aktuell: ${Number(state.discount.percent).toLocaleString("de-DE")} % Rabatt${state.discount.reason?` · ${state.discount.reason}`:""} · − ${money(globalDiscountAmount())}`:"";
  el("sonderRabattKnoepfe").innerHTML=sonderRabattTasten();
  if(andereArt)el("sonderRabattKnoepfe").querySelectorAll("button").forEach(taste=>taste.setAttribute("aria-disabled","true"));
  el("sonderRabattEntfernen").hidden=!rabattAktiv;
  el("sonderDialog").showModal();
}
// Alter Name bleibt als Einstieg erhalten (Schulung, Fernbedienung): fuehrt in dasselbe Fenster.
function openHelfer(){return openSonder()}
function leaveSonder(action){el("sonderDialog").close();setTimeout(action,20)}
el("sonderPersonalBtn")?.addEventListener("click",()=>leaveSonder(personalBuchen));
el("helferGruppen")?.addEventListener("click",ev=>{
  const b=ev.target.closest("button[data-helfer-gruppe]");if(!b)return;
  const gruppe=b.dataset.helferGruppe;
  leaveSonder(()=>{
    if(!state.cart.length||staffBlockedCartItems().length)return;
    askConfirm("Helfer-Verpflegung speichern",`${money(internOhnePfand(()=>total()))} für ${gruppe} als Helfer-Verpflegung protokollieren? (Kein Geld, kein Pfand - das Glas ist nur geliehen.)`,()=>{
      internPfandEntfernen();
      completeSale("internal-helfer",{type:"helfer",helperGroup:gruppe}).then(r=>{if(!r)internPfandZurueck()});
    });
  });
});
el("sonderRabattKnoepfe")?.addEventListener("click",ev=>{
  if(ev.target.closest("#sonderAndererRabatt"))return leaveSonder(openDiscountDialog);
  const b=ev.target.closest("button[data-sonder-rabatt]");if(!b)return;
  el("sonderDialog").close();
  // Derselbe Weg wie "Rabatt übernehmen" im Rabattfenster - keine zweite Rabattlogik.
  positionDiscountTargetKey=null;
  discountDraftKeys=eligibleDiscountItems().map(item=>item.key);
  discountDraftPercent=Number(b.dataset.sonderProzent);
  discountDraftReason=b.dataset.sonderRabatt;
  el("discountReasonNote").value="";
  el("applyDiscountBtn").onclick();
});
el("sonderRabattEntfernen")?.addEventListener("click",()=>{el("sonderDialog").close();positionDiscountTargetKey=null;el("clearDiscountBtn").onclick()});
el("sonderDialogCloseX")?.addEventListener("click",()=>el("sonderDialog")?.close());
el("depositBtn").onclick=()=>{state.activeCategory="Pfand";renderCategories();renderProducts()};
el("complaintBtn").onclick=()=>{window.KCReklamation?window.KCReklamation.oeffnen():openWithdrawal()};   /* schneller 3-Schritt-Reklamationsweg, Rückfall auf alten Dialog falls Modul fehlt */
el("moreBtn").onclick=()=>el("moreDialog").showModal();el("menuBtn").onclick=()=>el("moreDialog").showModal();
el("moreDialogCloseX")?.addEventListener("click",()=>el("moreDialog")?.close());
el("withdrawDialogCloseX")?.addEventListener("click",()=>el("withdrawDialog")?.close());

el("applyDisplaySettings").onclick=applyDisplaySettings;
function leaveMore(action){el("moreDialog").close();setTimeout(action,20)}
kcHakenKnopfBeschriften();
document.querySelectorAll('.more-grid button[data-action]').forEach(button=>button.onclick=()=>{
  const action=button.dataset.action;
  // Wertmarke: der Knopf ist bewusst schon vorhanden, damit der Platz im Bedienablauf steht -
  // gebucht wird aber noch NICHT. Solange nicht entschieden ist, ob eine Teilzahlung moeglich
  // sein soll und ob die Wertmarken selbst ueber die Kasse verkauft werden, ist unklar, wie der
  // Betrag zu verbuchen ist. Ein Knopf, der schon bucht und dabei vielleicht falsch bucht,
  // faellt erst beim Kassensturz auf - deshalb hier ausdruecklich nur ein Hinweis.
  // Das Kontogeruest dafuer liegt bereits (siehe Personalverbrauch: Ware raus, kein Geld in die
  // Kasse, eigene Zeile im Abschluss); es muss spaeter nur noch angeschlossen werden.
  if(action==="wertmarke")return leaveMore(()=>showMessage("Wertmarke noch nicht freigeschaltet",money(total()),
    "Die Bezahlung per Wertmarke ist vorbereitet, aber noch nicht in Betrieb. Bitte den Bon vorerst wie gewohnt abrechnen."));
  // Reklamation aus dem Mehr-Fenster nimmt denselben Weg wie die Sondertaste.
  if(action==="reklamation")return leaveMore(()=>el("complaintBtn").click());
  if(action==="staff")return leaveMore(()=>el("staffBtn").click());
  if(action==="tip")return leaveMore(()=>el("tipBtn").click());
  if(action==="deposit")return leaveMore(()=>el("depositBtn").click());
  if(action==="lastbon")return leaveMore(()=>el("printBonBtn").click());
  if(action==="operator")return leaveMore(()=>el("operatorBtn").click());
  if(action==="rush")return leaveMore(()=>el("rushModeBtn").click());
  if(action==="training")return leaveMore(()=>el("trainingModeBtn").click());
  if(action==="currency")return leaveMore(openCurrencyConverter);
  if(action==="central")return leaveMore(()=>openService());
  if(action==="opening")return leaveMore(()=>el("openingAssistantBtn").click());
  if(action==="xbericht")return leaveMore(openXBerichtDialog);
  if(action==="haken")return leaveMore(kcGruenerHakenEinstellungenOeffnen);
  if(action==="closing")return leaveMore(openClosingDialog);
  if(action==="cashdeposit")return leaveMore(()=>el("cashDepositDialog").showModal());
  if(action==="withdraw")return leaveMore(openWithdrawal);
});
document.addEventListener("keydown",async e=>{if(["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName))return;clearTimeout(state.scanTimer);if(e.key==="Enter"){const code=state.scanBuffer.trim();state.scanBuffer="";
    // BEFUND: JEDE Meldung, die aus einem Scan entstand, war unsichtbar. Der Scanner schickt
    // hinter dem Code ein Enter; dieselbe Enter-Taste hat den Hinweis, den sie gerade
    // ausgeloest hat, im selben Moment wieder weggeklickt (die Fenster tragen
    // <form method="dialog"> mit einem Standardknopf, den Enter ausloest). Ein unbekannter
    // Ausweis, eine unbekannte Artikelnummer, ein abgelehnter Geld-QR - alles blieb stumm,
    // und am Stand sah es aus, als sei der Scan gar nicht angekommen.
    if(code)e.preventDefault();
    // TASTATURLAYOUT (Beleg 01.09.2026: "Gelesen wurde: ß??"). Ein Scanner ist eine Tastatur;
    // steht er amerikanisch und das Tablet deutsch, wird aus "-" ein "ß" und aus "_" ein "?".
    // Ziffern sind davon nie betroffen - deshalb gingen Artikelnummern und Ausweise nicht.
    // Die Vertauschung ist eine feste Tabelle, also rechenbar: passt der gelesene Code nirgends,
    // wird die zurueckgerechnete Schreibweise probiert. Entschieden wird weiterhin allein an den
    // Listen DIESER Kasse - geraten wird nichts.
    const schreibweisen=window.KCTastaturlayout?window.KCTastaturlayout.schreibweisen(code):[code];
    let layoutRepariert=false;
    // Nimmt die erste Schreibweise, mit der `pruefe` etwas findet. Unveraendert schlaegt immer.
    const ersterTreffer=pruefe=>{
      for(let i=0;i<schreibweisen.length;i+=1){
        let wert=null;
        try{wert=pruefe(schreibweisen[i])}catch(err){wert=null}
        if(wert){if(i>0)layoutRepariert=true;return{wert,code:schreibweisen[i]}}
      }
      return null;
    };
    // Die Kasse arbeitet normal weiter und sagt EINMAL dazu, was am Scanner zu tun ist.
    const layoutHinweis=()=>{if(layoutRepariert)setSystemHint("Scanner steht auf amerikanischer Tastatur - Seite 12 im Heft, Code \u201eGerman Keyboard\u201c scannen. Die Kasse rechnet es bis dahin selbst zurueck.")};
    // 23.11.2026: Bindestrich darf fehlen oder ein anderes Zeichen sein (Scanner-Tastatur) - „CMDCHECKOUT“, „CMD_CHECKOUT“ …
    if(ersterTreffer(c=>/^CMD[^A-Z0-9]?CHECKOUT$/i.test(c.trim()))){layoutHinweis();return checkoutSale("qr")}
    // KC-KASSE-ABSCHLUSS-QR (29.11.2026, Wunsch Hansi "ein QR-Code, der genau nur den Tagesabschluss aufmacht" - "eine Karte fuer
    // alle"): Die Abschluss-Karte CMD-TAGESABSCHLUSS oeffnet direkt den Tagesabschluss in der schlichten Ansicht (kc-abschluss-schnell.js).
    // Ohne PIN (Antwort Hansi F2: wer die Karte aus der Kassette hat und angemeldet ist). Der Kassenfunktionen-QR mit PIN bleibt.
    if(ersterTreffer(c=>/^CMD[^A-Z0-9]?TAGESABSCHLUSS$/i.test(c.trim()))){
      layoutHinweis();
      if(!window.KCAbschlussSchnell?.oeffnen?.())showMessage("Tagesabschluss","!","Die Abschluss-Ansicht ist auf dieser Kasse nicht verfügbar. Tagesabschluss bitte über die Kassenfunktionen öffnen.");
      return}
    // KC-KASSE-KASSENFUNKTIONEN-QR (29.11.2026, Betreiber: "Bau den QR-Code, aber mit PIN-Abfrage"): Der QR-Code
    // CMD-KASSENFUNKTIONEN oeffnet NUR die vorhandene PIN-Abfrage des Geheimwegs (kc-oberflaechen-anwenden.js) - erst mit
    // richtiger PIN erscheint die Seite "Kassenfunktionen" mit dem Tagesabschluss. Der Code allein gibt nichts frei.
    if(ersterTreffer(c=>/^CMD[^A-Z0-9]?KASSENFUNKTIONEN$/i.test(c.trim()))){
      layoutHinweis();
      if(!window.KCAufbau?.pinSeite){showMessage("Kassenfunktionen","!","Die PIN-Abfrage ist auf dieser Kasse nicht verfügbar. Tagesabschluss bitte über MEHR öffnen.");return}
      document.querySelectorAll("dialog[open]").forEach(d=>{try{d.close()}catch{}});
      window.KCAufbau.pinSeite(true);return}
    // Ein Handscanner ist eine TASTATUR. Steht sein Tastaturlayout auf einer anderen Sprache
    // als das Tablet, kommen Ziffern zwar richtig an, Sonderzeichen aber nicht: aus "|" wird
    // je nach Layout ein anderes Zeichen, aus ":" ebenso. Manche Scanner koennen ausserdem
    // alles in GROSSBUCHSTABEN senden, und ein eingeschaltetes Caps Lock am Tablet tut
    // dasselbe. Deshalb wird ein Ausweis nicht mehr buchstabengetreu verglichen: erkannt wird
    // er an seinem Anfang ohne Ruecksicht auf Gross- und Kleinschreibung, und die
    // Mitgliedsnummer wird aus dem GANZEN Code gezogen statt aus einem Feld hinter einem "|".
    // Damit funktioniert der Ausweis auch dann, wenn genau dieses Zeichen unterwegs kaputtgeht.
    const bediener=ersterTreffer(c=>istBedienerausweis(c)?operatorFromCode(c):null);
    if(bediener){confirmOperator(bediener.wert,"qr");layoutHinweis();return}
    if(schreibweisen.some(istBedienerausweis)){showMessage("Ausweis nicht bekannt","!",`Dieser Bedienerausweis steht nicht in der Bedienerliste dieser Kasse. Der PC-Manager muss die Bediener einmal an die Kassen senden.\n\nGelesen wurde: ${code}`);return}
    const mitglied=ersterTreffer(c=>istMitgliedsausweis(c)?operatorFromKngQr(c):null);
    if(mitglied){confirmOperator(mitglied.wert,"qr");layoutHinweis();return}
    if(schreibweisen.some(istMitgliedsausweis)){showMessage("Ausweis nicht bekannt","!",`Dieses Mitglied ist an dieser Kasse nicht als Bediener hinterlegt. Im PC-Manager unter Bediener eintragen und an die Kassen senden.\n\nGelesen wurde: ${code}`);return}
    if(code.startsWith("KCASH1:")){kcWechselgeldEinlesen(weiteresGeld=>applyCashPayload(code,"hid-scanner",{weiteresGeld}),p=>showMessage(p.training?"Übung: Bargeldeinzahlung":"Bargeldeinzahlung",money(p.total),`${p.type==="opening"?"Anfangsbestand":"Nachfüllung"} für ${displayBusinessDate(p.effectiveDate)} übernommen. Übergabe-Nr. ${kcUebergabeNr(p.transferId)}.`),(text,hinweis)=>showMessage(hinweis?"Nicht gebucht":"QR-Code abgelehnt",hinweis?"i":"!",text));return;}    // BEFUND: hier stand nur eine fest verdrahtete Liste aus fuenf Demo-Codes. Ein echtes
    // Etikett mit der Artikelnummer wurde vom Scanner zwar gelesen, aber von der Kasse
    // ignoriert - ohne jede Meldung. Jetzt wird zuerst der Artikelstamm ueber die
    // Artikelnummer durchsucht (shared/kc-artikelnummern-core.js), die alten Demo-Codes
    // bleiben als Rueckfall erhalten, und ein unbekannter Code sagt das auch.
    const map={ART0001:"mettwurst",ART1001:"grot",ART1002:"gweiss",ART1003:"feuer",DEP0001:"glasplus"};
    const alt=ersterTreffer(c=>map[c]||null);
    if(alt){selectProduct(alt.wert);layoutHinweis();return}
    const treffer=ersterTreffer(c=>window.KCArtikelnummern?.findeArtikel(productsForSale(),c)||null);
    if(treffer){const g=treffer.wert;selectProduct(g.id);
      setSystemHint(`${g.name} gescannt (${g.barcode||g.id})`);layoutHinweis();return}
    // Ein unbekannter Code sagt jetzt IMMER etwas - und nennt dabei, was tatsaechlich
    // angekommen ist. Das ist die schnellste Selbstauskunft bei einem falsch eingestellten
    // Scanner: steht dort Buchstabensalat statt der Nummer, stimmt sein Tastaturlayout nicht.
    // KC-KASSE-ANMELDECODE-HINWEIS (08.12.2026, Hansi: „Am Stand wollten sie damit den Tagesabschluss machen. Bau die Meldung um.“):
    // Der Anmeldecode der Kasse (Start-Adresse mit kcPort/kcToken vom Kassen-PC) ist hier kein Befehl. Statt „Code nicht erkannt“
    // sagt die Kasse, was gemeint war. Der gelesene Code wird NICHT angezeigt - er enthält den Zugangsschlüssel (Regel 15).
    // Buchstaben bleiben auch bei falschem Scanner-Layout gleich (kein y/z), Sonderzeichen nicht - daher nur auf die Namen prüfen.
    if(/kc\W?(token|port|registerid)|pos.index\.html/i.test(code)){
      showMessage("Das ist der Anmeldecode","\u{1F9FE}","Dieser Code meldet die Kasse an \u2013 damit wird kein Tagesabschluss gemacht.\n\n"
        +"F\u00fcr den Tagesabschluss bitte die R\u00dcCKSEITE der Kassenkarte scannen.");
      return}
    if(code.length>=3){
      // Sieht der gelesene Text nach vertauschtem Layout aus, wird das GESAGT statt angedeutet -
      // samt der Seite im Heft. Sonst bleibt es beim allgemeinen Hinweis.
      const nachLayout=window.KCTastaturlayout?.riechtNachLayout(code);
      showMessage("Code nicht erkannt","?",`Zu diesem Code gibt es hier nichts.\n\nGelesen wurde: ${code}\n\n`
        +(nachLayout
          ?"Die gelesenen Zeichen deuten auf ein falsches Tastaturlayout am Scanner: er sendet amerikanisch, das Ger\u00e4t ist deutsch. Zu tun: im Scanner-Heft auf Seite 12 den Code \u201eGerman Keyboard\u201c scannen."
          :"Steht dort etwas anderes als auf dem Etikett, ist am Scanner das falsche Tastaturlayout eingestellt."));
    }
    return}if(e.key.length===1)state.scanBuffer+=(e.key);
  // Der Sammelspeicher wartet 300 ms auf das naechste Zeichen (vorher 130 ms). Grund: der
  // HW0010 kennt vier Uebertragungsgeschwindigkeiten (High/Medium/Low/Super Low). Wer wegen
  // fehlender Zeichen auf eine langsamere Stufe geht - genau das empfiehlt sein Handbuch -,
  // haette sonst mitten im Code einen Abbruch gehabt: die Kasse haette den Rest als neuen
  // Code gelesen. 300 ms decken auch die langsamste Stufe ab und sind fuer eine Handeingabe
  // immer noch zu kurz, um versehentlich als Scan zu gelten.
  state.scanTimer=setTimeout(()=>state.scanBuffer="",300)});
GROUPS=GROUPS.map(sanitizeGroup);PRODUCTS=PRODUCTS.map(sanitizeProduct);saveGroups();saveProducts();
try{migrateTransactions()}catch(err){console.error("Transaktionsmigration fehlgeschlagen",err)}
el("cashTransferTestHint").hidden=!window.KC_RUNTIME_FLAGS?.testPhaseToolGuidance;

/* TrainingCore bridge: only active inside the bundled training package. */
const KC_TRAINING_ACTION_LOG=[];
if(new URLSearchParams(location.search).get("embeddedTraining")==="1"){state.master.trainingMode=true;state.master.rushMode=false;saveMaster();applyModes()}
if(new URLSearchParams(location.search).get("embeddedTraining")==="1")document.addEventListener("click",event=>{
  const node=event.target?.closest?.("button,[data-cat],[data-cart-qty],[data-a],[data-action],[data-withdraw-reason],[data-complaint-reason]");if(!node)return;
  KC_TRAINING_ACTION_LOG.push({time:Date.now(),id:node.id||"",action:node.dataset.action||node.dataset.a||"",cartQty:node.dataset.cartQty||"",category:node.dataset.cat||"",withdrawReason:node.dataset.withdrawReason||"",complaintReason:node.dataset.complaintReason||"",text:String(node.textContent||"").trim().replace(/\s+/g," ").slice(0,80),classes:node.className||""});
  if(KC_TRAINING_ACTION_LOG.length>160)KC_TRAINING_ACTION_LOG.splice(0,KC_TRAINING_ACTION_LOG.length-160);
},true);
window.KCTrainingAPI={
  addStandardProduct(name){
    const wanted=String(name||'').toLowerCase();
    const product=PRODUCTS.find(item=>String(item.name||'').toLowerCase()===wanted)||PRODUCTS.find(item=>String(item.name||'').toLowerCase().includes(wanted));
    if(!product)return false;
    if(state.master.requireOperatorConfirmation===true)state.operatorConfirmedForSale=true;
    state.activeCategory=product.category;renderCategories();renderProducts();
    const tile=[...document.querySelectorAll(".product-tile")].find(node=>String(node.getAttribute("aria-label")||node.textContent||"").toLowerCase().includes(wanted));
    if(tile){tile.classList.add("training-live-click");tile.scrollIntoView({block:"center",inline:"center",behavior:"smooth"});setTimeout(()=>{const main=tile.querySelector(".product-main, [data-product-main], button:not(.product-plus):not(.product-info-button)")||tile;main.dispatchEvent(new MouseEvent("pointerdown",{bubbles:true}));setTimeout(()=>{main.click();main.dispatchEvent(new MouseEvent("pointerup",{bubbles:true}));tile.classList.remove("training-live-click");document.querySelector(".cart-area")?.classList.add("training-cart-arrival");setTimeout(()=>document.querySelector(".cart-area")?.classList.remove("training-cart-arrival"),1100)},360)},650);return true}
    addConfiguredProduct(product,null);return true;
  },
  clearCart(){
    resetDiscount();state.cart=[];state.cartStartedAt=null;state.lastAdded=null;state.selectedCartKey=null;renderCart();return true;
  },
  getCartSnapshot(){return {items:cloneData(state.cart),total:total()}},
  getTrainingState(){
    const transactions=readTrainingTransactions(),withdrawals=safeArray(WITHDRAWAL_KEY),voids=safeArray("kc_voids_v040"),tips=tipRecords();
    return {items:cloneData(state.cart),total:total(),given:Number(state.given||0),activeCategory:state.activeCategory,trainingMode:!!state.master.trainingMode,rushMode:!!state.master.rushMode,selectedCartKey:state.selectedCartKey,openDialogs:[...document.querySelectorAll("dialog[open]")].map(x=>x.id),actions:cloneData(KC_TRAINING_ACTION_LOG),transactionCount:transactions.length,lastTransaction:cloneData(transactions.at(-1)||null),withdrawalCount:withdrawals.length,lastWithdrawal:cloneData(withdrawals.at(-1)||null),voidCount:voids.length,lastVoid:cloneData(voids.at(-1)||null),tipCount:tips.length,lastTip:cloneData(tips.at(-1)||null)};
  },
  resetTrainingTask(){resetDiscount();state.cart=[];state.cartStartedAt=null;state.lastAdded=null;state.selectedCartKey=null;state.given=0;state.cashSelections=[];state.keypadBuffer="";KC_TRAINING_ACTION_LOG.length=0;document.querySelectorAll("dialog[open]").forEach(d=>{try{d.close()}catch{}});renderMoney();renderCart();return true},
  closeAllDialogs(){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    return true;
  },
  openDeposit(){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    state.activeCategory='Pfand';renderCategories();renderProducts();
    return true;
  },
  addDepositReturn(name='Glasrückgabe'){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    state.activeCategory='Pfand';renderCategories();renderProducts();
    const product=PRODUCTS.find(p=>String(p.name||'').toLowerCase()===String(name).toLowerCase())||PRODUCTS.find(p=>p.id==='glasminus');
    if(!product)return false;
    addConfiguredProduct(product,null);return true;
  },
  openComplaint(stage='reason-mode'){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    if(stage==='menu'){
      el('moreDialog').showModal();
      return true;
    }
    openWithdrawal();
    const complaintButton=document.querySelector('[data-withdraw-reason="Reklamation"]');
    complaintButton?.click();
    if(stage==='article'){
      setTimeout(()=>{
        const firstPlus=document.querySelector('#complaintArticleList button:last-child');
        firstPlus?.click();
      },80);
    }
    if(stage==='specific-reason'){
      setTimeout(()=>document.querySelector('[data-complaint-reason="Kalt ausgegeben"]')?.click(),80);
    }
    if(stage==='review'){
      setTimeout(()=>{
        const firstPlus=document.querySelector('#complaintArticleList button:last-child');firstPlus?.click();
        document.querySelector('[data-complaint-reason="Kalt ausgegeben"]')?.click();
        el('complaintBonReference').value='BEISPIEL-1042';
        el('withdrawNote').value='Beispiel: Getränk wurde kalt ausgegeben.';
      },100);
    }
    return true;
  },
  openRushMode(){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    el('moreDialog').showModal();
    setTimeout(()=>document.querySelector('[data-action="rush"]')?.classList.add('training-focus-ring'),80);
    return true;
  },
  openProductInfo(name='Glühwein rot'){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    const product=PRODUCTS.find(p=>String(p.name||'').toLowerCase()===String(name).toLowerCase())||PRODUCTS[0];
    if(!product)return false;
    const tile=[...document.querySelectorAll('.product-tile')].find(x=>String(x.getAttribute('aria-label')||x.textContent).toLowerCase().includes(String(product.name).toLowerCase()));
    const infoButton=tile?.querySelector('[data-product-info], .product-info, .info-button, button[title*="Info"]');
    if(infoButton){infoButton.click();return true}
    if(typeof openProductInfo==='function'){openProductInfo(product);return true}
    return false;
  },
  activateStaffMode(){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    el('staffBtn')?.click();return true;
  },
  openClosing(){
    document.querySelectorAll('dialog[open]').forEach(d=>{try{d.close()}catch{}});
    el('moreDialog').showModal();
    setTimeout(()=>document.querySelector('[data-action="closing"]')?.click(),120);
    return true;
  }
};


/* CurrencyCore V0.29.3 – ECB reference rates, local cache and history. */
const KC_CURRENCY_NAMES={EUR:"Euro",USD:"US-Dollar",GBP:"Britisches Pfund",CHF:"Schweizer Franken",JPY:"Japanischer Yen",CAD:"Kanadischer Dollar",AUD:"Australischer Dollar",NZD:"Neuseeland-Dollar",SEK:"Schwedische Krone",NOK:"Norwegische Krone",DKK:"Dänische Krone",PLN:"Polnischer Złoty",CZK:"Tschechische Krone",HUF:"Ungarischer Forint",RON:"Rumänischer Leu",BGN:"Bulgarischer Lew",TRY:"Türkische Lira",CNY:"Chinesischer Renminbi",HKD:"Hongkong-Dollar",SGD:"Singapur-Dollar",INR:"Indische Rupie",BRL:"Brasilianischer Real",MXN:"Mexikanischer Peso",ZAR:"Südafrikanischer Rand",IDR:"Indonesische Rupiah",ILS:"Israelischer Schekel",KRW:"Südkoreanischer Won",MYR:"Malaysischer Ringgit",PHP:"Philippinischer Peso",THB:"Thailändischer Baht",ISK:"Isländische Krone"};
const KC_CURRENCY_CACHE_KEY="kc_currency_ecb_cache_v1",KC_CURRENCY_HISTORY_KEY="kc_currency_ecb_history_v1";
const KC_ECB_URL="https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const KC_FALLBACK_RATES={EUR:1,USD:1.08,GBP:.84,CHF:.95,JPY:165,CAD:1.47,AUD:1.65,NZD:1.80,SEK:11.2,NOK:11.7,DKK:7.46,PLN:4.3,CZK:25.1,HUF:395,RON:4.97,BGN:1.9558,TRY:35,CNY:7.8,HKD:8.45,SGD:1.46,INR:90,BRL:5.9,MXN:18.5,ZAR:20,IDR:17500,ILS:4,KRW:1480,MYR:5.1,PHP:62,THB:39,ISK:150};
let kcCurrencyState={rates:KC_FALLBACK_RATES,date:"lokaler Startbestand",fetchedAt:null,source:"ECB-Fallback",status:"offline"};
function loadCurrencyCache(){try{const c=JSON.parse(localStorage.getItem(KC_CURRENCY_CACHE_KEY)||"null");if(c?.rates?.EUR===1)kcCurrencyState=c}catch{}}
function saveCurrencyCache(){localStorage.setItem(KC_CURRENCY_CACHE_KEY,JSON.stringify(kcCurrencyState))}
function currencyHistory(){try{return JSON.parse(localStorage.getItem(KC_CURRENCY_HISTORY_KEY)||"[]")}catch{return []}}
function addCurrencyHistory(entry){const h=[entry,...currencyHistory()].slice(0,100);localStorage.setItem(KC_CURRENCY_HISTORY_KEY,JSON.stringify(h));renderCurrencyHistory()}
function currencyFmt(v,code){try{return new Intl.NumberFormat("de-DE",{style:"currency",currency:code,maximumFractionDigits:code==="JPY"?0:2}).format(v)}catch{return `${Number(v).toFixed(2)} ${code}`}}
function currencyRate(from,to){const r=kcCurrencyState.rates;if(!r[from]||!r[to])return null;return r[to]/r[from]}
function renderCurrencyConverter(){const from=el("currencyFrom")?.value||"EUR",to=el("currencyTo")?.value||"USD",amount=Math.max(0,Number(el("currencyAmount")?.value||0)),rate=currencyRate(from,to),result=rate==null?null:amount*rate;el("currencyEquation").textContent=`${currencyFmt(amount,from)} (${from})`;el("currencyConverted").textContent=result==null?"Kurs nicht verfügbar":currencyFmt(result,to);el("currencyRateText").textContent=rate==null?"Kein Kurs vorhanden":`1 ${from} = ${rate.toLocaleString("de-DE",{minimumFractionDigits:4,maximumFractionDigits:6})} ${to}`;el("currencyRateDate").textContent=kcCurrencyState.date||"–";el("currencyFetchedAt").textContent=kcCurrencyState.fetchedAt?new Date(kcCurrencyState.fetchedAt).toLocaleString("de-DE"):"noch kein Internetabruf";const s=el("currencyOnlineState");s.textContent=kcCurrencyState.status==="online"?"ECB-Kurse geladen":"Offline-/Cache-Kurse";s.classList.toggle("online",kcCurrencyState.status==="online")}
function fillCurrencySelects(){const codes=Object.keys(kcCurrencyState.rates).sort((a,b)=>(KC_CURRENCY_NAMES[a]||a).localeCompare(KC_CURRENCY_NAMES[b]||b,"de"));[el("currencyFrom"),el("currencyTo")].forEach((select,i)=>{const old=select.value||(i?"USD":"EUR");select.innerHTML=codes.map(c=>`<option value="${c}">${c} – ${KC_CURRENCY_NAMES[c]||c}</option>`).join("");select.value=codes.includes(old)?old:(i?"USD":"EUR")})}
function renderCurrencyHistory(){const body=el("currencyHistoryBody");if(!body)return;const h=currencyHistory();body.innerHTML=h.length?h.map(x=>`<tr><td>${escapeHtml(new Date(x.fetchedAt).toLocaleString("de-DE"))}</td><td>${escapeHtml(x.date||"–")}</td><td>ECB</td><td>${x.count||0}</td><td>${escapeHtml(x.status||"OK")}</td></tr>`).join(""):'<tr><td colspan="5">Noch keine Kursabrufe gespeichert.</td></tr>'}
async function refreshEcbRates(){const btn=el("currencyRefresh"),stateText=el("currencyOnlineState");btn.disabled=true;btn.textContent="Kurse werden abgerufen …";stateText.textContent="Internetabgleich läuft";try{const response=await fetch(KC_ECB_URL,{cache:"no-store"});if(!response.ok)throw new Error(`HTTP ${response.status}`);const xml=new DOMParser().parseFromString(await response.text(),"application/xml");if(xml.querySelector("parsererror"))throw new Error("Ungültige XML-Antwort");const day=xml.querySelector('Cube[time]');if(!day)throw new Error("Kein Kursdatum enthalten");const rates={EUR:1};day.querySelectorAll('Cube[currency][rate]').forEach(n=>{const code=n.getAttribute("currency"),rate=Number(n.getAttribute("rate"));if(code&&Number.isFinite(rate))rates[code]=rate});if(Object.keys(rates).length<10)throw new Error("Zu wenige Kurse empfangen");kcCurrencyState={rates,date:day.getAttribute("time"),fetchedAt:new Date().toISOString(),source:"European Central Bank",status:"online"};saveCurrencyCache();addCurrencyHistory({fetchedAt:kcCurrencyState.fetchedAt,date:kcCurrencyState.date,count:Object.keys(rates).length,status:"Internetabgleich erfolgreich"});fillCurrencySelects();renderCurrencyConverter();setSystemHint(`ECB-Wechselkurse aktualisiert · Kursstand ${kcCurrencyState.date}`)}catch(err){kcCurrencyState.status="offline";renderCurrencyConverter();showMessage("Kursabruf nicht möglich","!",`Die zuletzt lokal gespeicherten Kurse bleiben erhalten. ${err instanceof TypeError?"Keine Verbindung zum Internet":err.message}. Alle Werte dienen ausschließlich der Orientierung und sind ohne Gewähr.`)}finally{btn.disabled=false;btn.textContent="↻ Kurse mit Internet abgleichen"}}
function openCurrencyConverter(){loadCurrencyCache();fillCurrencySelects();renderCurrencyHistory();renderCurrencyConverter();el("currencyDialog").showModal()}
el("currencyDialogCloseX")?.addEventListener("click",()=>el("currencyDialog").close());
el("currencyAmount")?.addEventListener("input",renderCurrencyConverter);el("currencyFrom")?.addEventListener("change",renderCurrencyConverter);el("currencyTo")?.addEventListener("change",renderCurrencyConverter);
el("currencySwap")?.addEventListener("click",()=>{const a=el("currencyFrom").value;el("currencyFrom").value=el("currencyTo").value;el("currencyTo").value=a;renderCurrencyConverter()});
el("currencyRefresh")?.addEventListener("click",refreshEcbRates);el("currencyHistoryToggle")?.addEventListener("click",()=>{const p=el("currencyHistoryPanel");p.hidden=!p.hidden;el("currencyHistoryToggle").textContent=p.hidden?"Historie anzeigen":"Historie ausblenden"});el("currencyHistoryClear")?.addEventListener("click",()=>{localStorage.removeItem(KC_CURRENCY_HISTORY_KEY);renderCurrencyHistory()});
loadCurrencyCache();


// 25.09.2026 (Betreiber: "altes Samsung-Tablet, alter Browser, Größe passt sich nicht
// automatisch an"): zwei echte Ursachen gefunden und behoben.
// 1) AdaptiveLayoutCore.init() wurde nirgends aufgerufen - dadurch wurden dessen eigene
//    resize/orientationchange-Listener nie angehängt, die Kachel-Anpassung reagierte nur auf
//    Zufall (wenn app.js selbst zufällig ein resize feuerte).
// 2) Die urspruengliche Absicherung setzte bei fehlendem AdaptiveLayoutCore direkt auf
//    optional chaining (?.) und verliess sich in der CSS auf die "dvh"-Einheit als
//    Rueckfallwert (styles.css: var(--app-height,100dvh)) - beides ist auf sehr alten
//    Browsern (aelterer Samsung-Internet-Stand) nicht sicher unterstuetzt. Jetzt IMMER,
//    unabhaengig von AdaptiveLayoutCore, zusaetzlich eine einfache, maximal kompatible
//    Berechnung mit reinem window.innerHeight (kein optional chaining, keine dvh-Abhaengigkeit)
//    als letzte Absicherung - die kann auch ein sehr altes Geraet nicht falsch verstehen.
// 25.09.2026, dritter Anlauf: die beiden vorherigen Versuche haben die bestehende Regression
// gezeigt, aber falsch behoben (einmal zu viel geaendert, einmal die urspruengliche Logik
// komplett ersetzt). Jetzt bewusst additiv: die urspruengliche Zeile bleibt UNVERAENDERT
// (AdaptiveLayoutCore.recalculate() wie zuvor, inkl. seiner Klassen-Umschaltung - das war nie
// das gemeldete Problem und aendert es jetzt auch nicht). Zusaetzlich, unabhaengig vom
// Ergebnis, wird --app-height/--app-width IMMER auch mit einer einfachen, maximal
// kompatiblen Berechnung gesetzt (kein optional chaining im kritischen Pfad, kein dvh) - das
// ist die eigentliche Reparatur fuer alte Browser, die vorher nur unter der Bedingung
// "AdaptiveLayoutCore fehlt komplett" griff, obwohl AdaptiveLayoutCore ja geladen war, nur
// seine eigenen fortlaufenden Listener nie angehaengt wurden.
function syncViewportHeight(){
  if(window.AdaptiveLayoutCore&&window.AdaptiveLayoutCore.recalculate){window.AdaptiveLayoutCore.recalculate()}
  var height=window.innerHeight;
  if(window.visualViewport&&window.visualViewport.height){height=window.visualViewport.height}
  var width=window.innerWidth;
  if(window.visualViewport&&window.visualViewport.width){width=window.visualViewport.width}
  document.documentElement.style.setProperty("--app-height",Math.round(height)+"px");
  document.documentElement.style.setProperty("--app-width",Math.round(width)+"px");
}
let kioskFullscreenActive=false;
function runsAsInstalledApp(){return window.matchMedia?.("(display-mode: standalone)")?.matches||window.navigator.standalone===true}
// 30.09.2026: auf alten Browsern (html.kc-ohne-seitenverhaeltnis, z.B. Samsung-Tablet) darf das
// Startfenster die Kasse nie blockieren - auch wenn der Vollbildmodus dort nicht startet. Andere Geraete: wie bisher.
let kcAltbrowserStartfensterWeg=false;
function syncFullscreenGate(){const gate=el("fullscreenGate"),ended=document.body.classList.contains("application-ended");if(gate)gate.hidden=KC_EMBEDDED_TRAINING||ended||runsAsInstalledApp()||kioskFullscreenActive||kcAltbrowserStartfensterWeg||!!document.fullscreenElement}
async function enterKioskFullscreen(){
  if(document.documentElement.classList.contains("kc-ohne-seitenverhaeltnis")){kcAltbrowserStartfensterWeg=true;syncFullscreenGate()}
  if(KC_EMBEDDED_TRAINING){
    if(document.fullscreenElement&&document.exitFullscreen)await document.exitFullscreen().catch(()=>{});
    kioskFullscreenActive=false;syncViewportHeight();syncFullscreenGate();return;
  }
  try{const target=document.documentElement;if(!document.fullscreenElement&&target.requestFullscreen)await target.requestFullscreen({navigationUI:"hide"});kioskFullscreenActive=!!document.fullscreenElement||document.body.classList.contains("fullscreen-active");syncViewportHeight();syncFullscreenGate();setSystemHint(kioskFullscreenActive||runsAsInstalledApp()?"Vollbildmodus aktiv":"Vollbild konnte vom Browser nicht gestartet werden",kioskFullscreenActive||runsAsInstalledApp()?"ok":"warn")}catch(error){kioskFullscreenActive=false;syncFullscreenGate();setSystemHint("Vollbild ist auf diesem Gerät nur über die installierte App/PWA verfügbar","warn")}
}
async function leaveKioskFullscreen(){try{if(document.fullscreenElement&&document.exitFullscreen)await document.exitFullscreen();syncViewportHeight();setSystemHint("Vollbildmodus beendet")}catch(error){setSystemHint("Vollbild konnte nicht beendet werden","warn")}}
function openExitMenu(){const dialog=el("exitDialog");if(!dialog)return;el("exitOpenBonWarning").hidden=!state.cart.length;dialog.showModal()}
function finishApplicationSession(){const finish=()=>{try{sessionStorage.clear()}catch{};if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});document.body.classList.add("application-ended");el("exitDialog")?.close();el("endedScreen")?.removeAttribute("hidden")};if(state.cart.length)return askConfirm("Kasse mit offenem Bon beenden","Der offene Bon bleibt unverändert erhalten. Kasse wirklich verlassen?",finish);finish()}
function confirmHeaderExit(){
  const warning=state.cart.length?" Ein offener Bon bleibt gespeichert und wird nicht abgerechnet.":"";
  askConfirm("Programm verlassen",`Wollen Sie das Programm wirklich verlassen?${warning}`,()=>{
    try{sessionStorage.clear()}catch{}
    if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});
    document.body.classList.add("application-ended");
    el("endedScreen")?.removeAttribute("hidden");
  });
}
// 28.09.2026 (Zusammenführung): init() wird seit 05.09.2026 hier aufgerufen und bleibt erhalten -
// die Fassung vom 26.09. hatte diese Zeile entfernt, obwohl der Kommentar unten das Gegenteil annahm.
window.AdaptiveLayoutCore?.init?.();
window.addEventListener("resize",syncViewportHeight);window.visualViewport?.addEventListener("resize",syncViewportHeight);document.addEventListener("fullscreenchange",()=>{kioskFullscreenActive=!!document.fullscreenElement;document.body.classList.toggle("fullscreen-active",kioskFullscreenActive);syncViewportHeight();syncFullscreenGate()});
// 25.09.2026: orientationchange loeste bisher gar keine Neuberechnung aus (weder hier noch in
// AdaptiveLayoutCore, dessen eigener orientationchange-Listener nur via init() angehaengt
// wird - init() wird oben aufgerufen). Rein additiv ergaenzt, aendert an der Zeile darueber
// nichts.
window.addEventListener("orientationchange",syncViewportHeight);
el("headerExitBtn")?.addEventListener("click",confirmHeaderExit);
if(el("startStand"))el("startStand").textContent=kcStandKurz();
el("fullscreenGateBtn")?.addEventListener("click",enterKioskFullscreen);
el("exitButton")?.addEventListener("click",openExitMenu);el("enterFullscreenBtn")?.addEventListener("click",()=>{el("exitDialog")?.close();enterKioskFullscreen()});el("leaveFullscreenBtn")?.addEventListener("click",()=>{el("exitDialog")?.close();leaveKioskFullscreen()});el("goStartBtn")?.addEventListener("click",()=>{if(state.cart.length)return askConfirm("Zur Startseite","Der offene Bon bleibt gespeichert, wird aber nicht abgerechnet. Zur Startseite wechseln?",()=>location.href="../index.html");location.href="../index.html"});el("finishAppBtn")?.addEventListener("click",finishApplicationSession);el("resumeAppBtn")?.addEventListener("click",()=>{document.body.classList.remove("application-ended");el("endedScreen")?.setAttribute("hidden","");enterKioskFullscreen()});
if(KC_EMBEDDED_TRAINING){
  document.body.classList.add("embedded-training");
  ["fullscreenGate","enterFullscreenBtn","leaveFullscreenBtn"].forEach(id=>{const node=el(id);if(node){node.hidden=true;node.setAttribute("aria-hidden","true")}});
}
syncViewportHeight();syncFullscreenGate();
const renderCartWithDensity=renderCart;renderCart=function(){const list=el("cartList");if(list){list.classList.toggle("cart-density-medium",state.cart.length>=5);list.classList.toggle("cart-density-compact",state.cart.length>=8)}return renderCartWithDensity()};
window.KCMessageCore?.init?.();normalizeOperatorProfiles();ensureBedienerstamm();setzeBedienerAufTeam();normalizeDisplayProfile();initializeSmartPackages();initializeOfferCore();renderHeader();renderCashSoundButton();setKeypadMode("cash");renderCategories();renderProducts();renderMoney();renderCart();renderAdminChangeStatus();drawRealQr(el("checkoutQrMini"),"CMD-CHECKOUT");setTimeout(()=>drawRealQr(el("checkoutQrMini"),"CMD-CHECKOUT"),120);window.addEventListener("load",()=>drawRealQr(el("checkoutQrMini"),"CMD-CHECKOUT"));tick();setInterval(tick,1000);setInterval(()=>refreshOfferRuntime(false),30000);
setTimeout(()=>runTuvSelfTest().catch(err=>console.error("Selbsttest fehlgeschlagen",err)),900);
window.KCHealthCore?.start?.({probes:{
  isSaleActive:()=>state.cart.length>0,
  isPaymentOpen:()=>["cashDialog","cardDialog","accountChargeDialog"].some(id=>el(id)?.open),
  checkCore:async()=>({status:(PRODUCTS.length&&GROUPS.length)?"pass":"fail",message:`${PRODUCTS.length} Artikel · ${GROUPS.length} Gruppen geladen`})
}});
if("serviceWorker" in navigator&&location.protocol!=="file:"){
  // 30.09.2026 (Betreiber: altes Tablet holte die neue Version nicht): bei jedem Start ausdruecklich
  // am Server nachfragen, ob es eine neue Programmversion gibt - am Browser-Zwischenspeicher vorbei
  // (updateViaCache:"none"; aeltere Browser ignorieren die Angabe, update() fragt trotzdem nach).
  // Haengt ein Geraet trotzdem fest: ../kasse-aktualisieren.html (bzw. ../../ in der Schulung).
  // KC-KASSE-OFFLINE-ANMELDUNG (18.12.2026): app.js wird erst nach dem Stammdaten-Abgleich geladen. Dauert der laenger
  // als das Laden der Seite, ist das "load"-Ereignis schon vorbei - die Anmeldung fand dann bei diesem Start gar
  // nicht statt (kein Offline-Speicher, kein Update-Abruf). Deshalb: ist die Seite schon fertig, sofort anmelden.
  const kcOfflineAnmelden=()=>navigator.serviceWorker.register("service-worker.js",{updateViaCache:"none"}).then(reg=>{try{reg.update()}catch(e){}}).catch(()=>{});
  if(document.readyState==="complete")kcOfflineAnmelden();else window.addEventListener("load",kcOfflineAnmelden);
  // Betreiber: wiederholt Verwirrung nach einem Update ("alter Stand trotz Neuladen") - ein
  // neuer Service-Worker uebernimmt zwar sofort (skipWaiting/clients.claim), die bereits
  // GELADENE Seite fragt ihre Skripte/Styles deshalb aber trotzdem erst beim NAECHSTEN
  // Neuladen erneut ab - daher die bisherige Anweisung "einmal laden, dann nochmal neu laden".
  // Automatischer, einmaliger Reload sobald ein neuer Service-Worker die Kontrolle uebernimmt,
  // macht das manuelle zweite Neuladen ueberfluessig. Beim ALLERERSTEN Laden (noch kein
  // Controller vorhanden) wird NICHT automatisch neu geladen - da war ja nichts Altes im Weg.
  const hatteBereitsController=!!navigator.serviceWorker.controller;
  let kcSwReloadDone=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(kcSwReloadDone||!hatteBereitsController)return;
    kcSwReloadDone=true;
    // r143 (PRUEFUNG_FUENF M8, Regel 16): NICHT mehr sofort neu laden - das warf einen offenen Bon weg und umging die
    // Ruhepausen-Logik. Neu geladen wird ueber KCProgrammVersion erst in der Ruhepause (Bon leer, kein Fenster offen,
    // Kassen-PC erreichbar bzw. offline-faehig). Ohne dieses Modul (Schulung) wird gewartet, bis der Warenkorb leer ist.
    if(window.KCProgrammVersion?.neuLadenAnfordern){window.KCProgrammVersion.neuLadenAnfordern();return}
    const kcSwNeuWennLeer=()=>{if(!state.cart.length&&!document.querySelector("dialog[open]"))window.location.reload();else setTimeout(kcSwNeuWennLeer,5000)};
    kcSwNeuWennLeer();
  });
}


// V0.29.3 – KassenCoachCore: interaktive Schulung ohne Produktivbuchungen
(function initKassenCoach(){
  const params=new URLSearchParams(location.search); if(params.get("embeddedTraining")==="1")return; if(params.get("coach")!=="1")return;
  const steps=[
    {title:"Willkommen zur Bildrechner-Schulung",text:"Sie üben jetzt einen vollständigen Verkauf. Alle Buchungen bleiben im Trainingsspeicher und zählen nicht als echter Umsatz.",target:"#trainingBanner"},
    {title:"Warengruppen",text:"Oben wählen Sie die passende Warengruppe. Die aktive Gruppe ist deutlich hervorgehoben.",target:"#categories"},
    {title:"Artikel auswählen",text:"Tippen Sie auf einen Artikel. Er wird sofort in den Einkaufswagen übernommen. Ein kleines i öffnet Produkt- und Allergeninformationen. Bei Artikeln mit Varianten verkauft ein Tipp den Standardartikel; das Pluszeichen öffnet die Variantenauswahl.",target:"#productGrid"},
    {title:"Einkaufswagen und Menge",text:"Im Einkaufswagen können Sie die Menge mit Plus und Minus ändern. Der Mülleimer entfernt eine falsche Position.",target:"#cartList"},
    {title:"Rabatt",text:"Rabatte werden über den Rabattknopf geöffnet. Grund und Höhe werden nachvollziehbar protokolliert.",target:"#discountBtn"},
    {title:"Bezahlen",text:"Mit BEZAHLEN öffnen Sie die Zahlungsansicht. Bei Barzahlung zeigt die Kasse das Rückgeld rot, bis genügend Geld eingegeben wurde.",target:"#payBtn"},
    {title:"Weitere Funktionen",text:"Unter MEHR finden Sie selten benötigte Vorgänge. Die normale Verkaufsoberfläche bleibt dadurch übersichtlich.",target:"#moreBtn"},
    {title:"Schulung beendet",text:"Sie kennen jetzt den grundlegenden Verkaufsvorgang. Wiederholen Sie den Ablauf beliebig oft im Testmodus.",target:null}
  ];
  let index=0; const overlay=el("coachOverlay"), title=el("coachTitle"), text=el("coachText"), label=el("coachStepLabel");
  state.master.trainingMode=true; saveMaster(); applyModes(); overlay.hidden=false;
  function render(){document.querySelectorAll(".coach-highlight").forEach(x=>x.classList.remove("coach-highlight"));const step=steps[index];title.textContent=step.title;text.textContent=step.text;label.textContent=`Schritt ${index+1} von ${steps.length}`;el("coachBack").disabled=index===0;el("coachNext").textContent=index===steps.length-1?"Schulung beenden":"Weiter";if(step.target){const node=document.querySelector(step.target);node?.classList.add("coach-highlight");node?.scrollIntoView({block:"center",behavior:"smooth"})}}
  el("coachBack").onclick=()=>{if(index>0){index--;render()}};
  el("coachNext").onclick=()=>{if(index<steps.length-1){index++;render()}else{overlay.hidden=true;document.querySelectorAll(".coach-highlight").forEach(x=>x.classList.remove("coach-highlight"));notify("success","Schulung erfolgreich abgeschlossen","coach-complete")}};
  el("coachClose").onclick=()=>{overlay.hidden=true;document.querySelectorAll(".coach-highlight").forEach(x=>x.classList.remove("coach-highlight"))};
  setTimeout(render,300);
})();


// AccountChargeCore + SharedCash extension V0.29.3
const KC_ACCOUNT_KEY="kc_account_master_v029";
const KC_ACCOUNT_EVENTS_KEY="kc_account_events_v029";
const KC_ACCOUNT_INVOICES_KEY="kc_account_invoices_v029";
const KC_ACCOUNT_SYNC_KEY="kc_account_sync_snapshot_v029";
let kcSelectedAccountId=null;
// KC-NEBENDATEN-BESCHAEDIGT (r184): auch "lesbar, aber falsche Art" (null, Liste statt Einstellungen) gilt als beschädigt
function kcRead(key,fallback=[]){
  try{const v=JSON.parse(localStorage.getItem(key)||JSON.stringify(fallback));
    if(Array.isArray(fallback))return Array.isArray(v)?v.filter(x=>x!==null&&x!==undefined):cloneData(fallback);
    return v&&typeof v==="object"&&!Array.isArray(v)?v:cloneData(fallback)}catch{return cloneData(fallback)}
}
function kcWrite(key,value){localStorage.setItem(key,JSON.stringify(value))}
function kcSeedAccounts(){
  if(localStorage.getItem(KC_ACCOUNT_KEY))return;
  kcWrite(KC_ACCOUNT_KEY,[{id:"ACC-STADTMARKETING",name:"Stadtmarketing Werne",status:"active",validFrom:"2026-09-01",validUntil:"2027-01-31",limit:500,allowedGroups:["Speisen","Getränke"],allowProducts:[],blockProducts:[],version:2,approvedAt:new Date().toISOString()}]);
}
// KC-UEBUNGSKONTO-NUR-UEBUNG (r186, sechzehnte Prüfung): Die Übungskonten der Schulungskasse („Testfirma“, „Bauhof“) standen in der
// gemeinsamen Kontenliste und waren danach in der echten Kasse buchbar. Jetzt eigene Liste, auch für dort geübte Kontopflege.
// Reste bis r185 blendet die Kasse aus – außer es steht schon eine echte Buchung darauf.
const KC_ACCOUNT_UEBUNG_KEY="kc_account_master_schulung_v1";
const kcUebungskonto=a=>["ACC-TESTFIRMA","ACC-BAUHOF"].includes(a.id)&&!kcEvents().some(e=>e.accountId===a.id&&!e.training);
function kcAccounts(){
  kcSeedAccounts();const echt=kcRead(KC_ACCOUNT_KEY).filter(a=>!kcUebungskonto(a));if(!KC_UEBUNG_FEST)return echt;
  const uebung=kcRead(KC_ACCOUNT_UEBUNG_KEY);return [...echt.map(a=>uebung.find(u=>u.id===a.id)||a),...uebung.filter(u=>!echt.some(a=>a.id===u.id))];
}
function kcEvents(){return kcRead(KC_ACCOUNT_EVENTS_KEY)}
function kcInvoices(){return kcRead(KC_ACCOUNT_INVOICES_KEY)}
function kcAccountEvents(id){return kcEvents().filter(x=>x.accountId===id&&x.status!=="void")}
// r143 (PRUEFUNG_FUENF H5): Uebungsbuchungen (training:true) sind kein offener Betrag - wie X-Bericht und PC-Manager.
function kcAccountOpenAmount(id){
  return +kcAccountEvents(id).filter(x=>!x.training&&["open","invoiced"].includes(x.status)).reduce((s,x)=>s+Number(x.amount||0),0).toFixed(2)
}
function kcLocalUnsynced(id){return +kcAccountEvents(id).filter(x=>x.syncStatus!=="confirmed"&&!x.training&&["open","invoiced"].includes(x.status)).reduce((s,x)=>s+Number(x.amount||0),0).toFixed(2)}
function kcBalanceView(id){
  const a=kcAccounts().find(x=>x.id===id),snap=kcRead(KC_ACCOUNT_SYNC_KEY,{accounts:{},fetchedAt:null});
  const central=Number(snap.accounts?.[id]?.openAmount||0),unsynced=kcLocalUnsynced(id);
  const exact=!!snap.fetchedAt;
  return {account:a,central,unsynced,total:+(central+unsynced).toFixed(2),asOf:snap.fetchedAt,quality:exact?"Zentralstand plus lokale, noch nicht bestätigte Buchungen":"Nur lokaler Kassenstand; zentraler Abgleich fehlt"};
}
function kcAccountValid(a){
  const today=localBusinessDate();
  return a.status==="active"&&(!a.validFrom||today>=a.validFrom)&&(!a.validUntil||today<=a.validUntil);
}
function kcRuleCheck(a,item){
  if((a.blockProducts||[]).includes(item.id))return {ok:false,reason:`${item.name}: Artikel gesperrt`};
  if(Number(item.price||0)<0)return {ok:true};
  if((a.allowProducts||[]).includes(item.id))return {ok:true};
  if(!(a.allowedGroups||[]).includes(item.category))return {ok:false,reason:`${item.name}: Warengruppe ${item.category} nicht freigegeben`};
  return {ok:true};
}
function kcValidateAccountCart(a){
  const results=state.cart.map(item=>({...kcRuleCheck(a,item),item}));
  const denied=results.filter(x=>!x.ok),allowed=results.filter(x=>x.ok);
  const bal=kcBalanceView(a.id),newAmount=+(bal.total+total()).toFixed(2),limitOk=!Number(a.limit)||newAmount<=Number(a.limit);
  return {denied,allowed,bal,limitOk,newAmount,allOk:!denied.length&&limitOk&&kcAccountValid(a)};
}
function kcRenderAccountList(){
  const q=(el("accountSearch")?.value||"").toLowerCase();
  const rows=kcAccounts().filter(a=>kcAccountValid(a)&&a.name.toLowerCase().includes(q));
  el("accountList").innerHTML=rows.map(a=>{const b=kcBalanceView(a.id);return `<button type="button" data-account="${escapeHtml(a.id)}"><b>${escapeHtml(a.name)}</b><small>Offen ${money(b.total)} · Limit ${a.limit?money(a.limit):"unbegrenzt"}</small></button>`}).join("")||"<p>Kein freigegebenes Konto gefunden.</p>";
  el("accountList").querySelectorAll("[data-account]").forEach(b=>b.onclick=()=>kcSelectAccount(b.dataset.account));
}
function kcSelectAccount(id){
  kcSelectedAccountId=id;const a=kcAccounts().find(x=>x.id===id),v=kcValidateAccountCart(a),p=el("accountSelectedPanel");p.hidden=false;
  el("accountSelectedName").textContent=a.name;
  el("accountBalanceInfo").innerHTML=`<p><b>Bisher offen: ${money(v.bal.total)}</b><br><small>${escapeHtml(v.bal.quality)}${v.bal.asOf?` · Zentralstand ${new Date(v.bal.asOf).toLocaleString("de-DE")}`:""}</small></p>`;
  el("accountRuleInfo").innerHTML=`<p>Erlaubt: ${(a.allowedGroups||[]).map(escapeHtml).join(", ")||"nur Einzelartikel"} · Höchstbetrag: ${a.limit?money(a.limit):"unbegrenzt"}</p>`; // r141 (F5): maskiert
  el("accountCartValidation").innerHTML=v.denied.length?`<div class="validation-error">${v.denied.map(x=>escapeHtml(x.reason)).join("<br>")}</div>`:`<div class="validation-ok">Alle Positionen freigegeben · neuer Stand ${money(v.newAmount)}</div>`;
  el("postToAccountBtn").disabled=!v.allOk;
}
function kcOpenAccountCharge(){
  if(!state.cart.length)return keinBonMeldung();
  kcSelectedAccountId=null;el("accountSelectedPanel").hidden=true;el("accountSearch").value="";kcRenderAccountList();el("accountChargeDialog").showModal();
}
async function kcPostAccount(){
  const a=kcAccounts().find(x=>x.id===kcSelectedAccountId);if(!a)return;
  const v=kcValidateAccountCart(a);if(!v.allOk)return showMessage("Kontobuchung abgelehnt","!",v.denied[0]?.reason||"Limit oder Gültigkeit verletzt.");
  const cartCopy=cloneData(state.cart),amount=+total().toFixed(2);
  const rec=await completeSale("account-charge",{silent:true});
  if(!rec)return;
  // KC-KONTO-SPEICHER-VOLL (r142, G3): die Kontobuchung wurde nach dem gebuchten Bon ungeschützt geschrieben und ging bei vollem
  // Speicher still verloren (Bon gebucht, Mitglied nicht belastet). Jetzt wiederholbarer Nachtrag (über eventId) mit Meldung.
  const ereignis={eventId:crypto.randomUUID(),accountId:a.id,accountName:a.name,transactionId:rec.transactionId,bon:rec.bon,amount,date:rec.endTime,registerId:rec.registerId,operator:rec.operator,items:cartCopy.map(i=>({id:i.id,name:i.name,category:i.category,qty:i.qty,price:i.price})),status:"open",syncStatus:"pending",configVersion:a.version||1,training:!!state.master.trainingMode};
  if(!kcNachtragSchritt(`Kontobuchung ${ereignis.eventId}`,()=>{const events=kcEvents();if(!events.some(e=>e&&e.eventId===ereignis.eventId)){events.push(ereignis);kcWrite(KC_ACCOUNT_EVENTS_KEY,events)}},rec.transactionId)){
    el("accountChargeDialog").close();kcSpeicherVollMelden(`Bon ${rec.bon} ist gebucht. Kontobuchung ${money(amount)} für ${a.name}`);return;
  }
  el("accountChargeDialog").close();showMessageAuto("Auf Konto gebucht",money(amount),`${a.name} · neuer lokaler Gesamtstand ${money(kcBalanceView(a.id).total)}`);
}
function kcRenderBalanceOverview(){
  const accounts=kcAccounts().filter(kcAccountValid);
  el("balanceDialogTitle").textContent="Kontostände";
  el("balanceDialogBody").innerHTML=accounts.map(a=>{const b=kcBalanceView(a.id);return `<button type="button" class="balance-row" data-balance-account="${escapeHtml(a.id)}"><span><b>${escapeHtml(a.name)}</b><small>${escapeHtml(b.quality)}</small></span><strong>${money(b.total)}</strong></button>`}).join("")||'<p class="balance-empty">Keine aktiven Konten vorhanden.</p>';
  el("balanceDialogBody").querySelectorAll("[data-balance-account]").forEach(btn=>btn.onclick=()=>kcRenderBalanceDetail(btn.dataset.balanceAccount));
}
function kcRenderBalanceDetail(id){
  const a=kcAccounts().find(x=>x.id===id);if(!a)return kcRenderBalanceOverview();
  const b=kcBalanceView(id);
  const rows=kcAccountEvents(id).filter(e=>!e.training).sort((x,y)=>String(y.date||"").localeCompare(String(x.date||""))).slice(0,12);
  el("balanceDialogTitle").textContent=a.name;
  const items=rows.map(e=>{
    const d=e.date?new Date(e.date):null;
    const when=d&&!Number.isNaN(d.getTime())?d.toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
    const bon=e.bon?"Bon "+escapeHtml(String(e.bon)):"";
    const state=e.status==="invoiced"?"berechnet":e.status==="paid"?"bezahlt":"offen";
    return `<div class="balance-detail-row"><span><b>${money(Number(e.amount||0))}</b><small>${escapeHtml(when)}${when&&bon?" · ":""}${bon}</small></span><small class="balance-detail-state">${escapeHtml(state)}</small></div>`;
  }).join("");
  el("balanceDialogBody").innerHTML=`<div class="balance-detail-head"><button type="button" class="balance-back" id="balanceBackBtn">← Zurück</button><div><small>Aktueller Stand</small><strong>${money(b.total)}</strong></div></div><div class="balance-detail-list">${items||'<p class="balance-empty">Noch keine Buchungen vorhanden.</p>'}</div><small class="balance-detail-note">${escapeHtml(b.quality)}${rows.length===12?" · letzte 12 Buchungen":""}</small>`;
  el("balanceBackBtn").onclick=kcRenderBalanceOverview;
}
function kcOpenBalance(){
  kcRenderBalanceOverview();
  el("accountBalanceDialog").showModal();
}
function kcRenderAccountControl(){
  const groups=[...new Set(PRODUCTS.map(p=>p.category))];el("amGroups").innerHTML=groups.map(g=>`<label><input type="checkbox" value="${escapeHtml(g)}">${escapeHtml(g)}</label>`).join("");
  const rows=kcAccounts();el("amAccounts").innerHTML=rows.map(a=>`<button type="button" data-edit-account="${escapeHtml(a.id)}"><b>${escapeHtml(a.name)}</b><small>${a.status} · ${a.validFrom||"offen"} bis ${a.validUntil||"offen"} · Limit ${a.limit?money(a.limit):"∞"}</small></button>`).join("");
  el("amAccounts").querySelectorAll("[data-edit-account]").forEach(b=>b.onclick=()=>kcLoadAccountControl(b.dataset.editAccount));
  const opts=rows.map(a=>`<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join("");el("invoiceAccount").innerHTML=opts;
  const inv=kcInvoices();el("invoiceSelect").innerHTML=inv.filter(x=>x.status==="issued").map(x=>`<option value="${x.invoiceId}">${x.invoiceNo} · ${escapeHtml(x.accountName)} · ${money(x.total)}</option>`).join("");
}
function kcLoadAccountControl(id){
  const a=kcAccounts().find(x=>x.id===id);if(!a)return;el("amId").value=a.id;el("amName").value=a.name;el("amValidFrom").value=a.validFrom||"";el("amValidUntil").value=a.validUntil||"";el("amLimit").value=a.limit||"";el("amStatus").value=a.status;el("amAllowProducts").value=(a.allowProducts||[]).join(",");el("amBlockProducts").value=(a.blockProducts||[]).join(",");
  el("amGroups").querySelectorAll("input").forEach(x=>x.checked=(a.allowedGroups||[]).includes(x.value));
}
function kcSaveAccountControl(){
  const rows=kcAccounts(),id=el("amId").value||`ACC-${crypto.randomUUID()}`,old=rows.find(x=>x.id===id);
  const a={id,name:el("amName").value.trim(),validFrom:el("amValidFrom").value,validUntil:el("amValidUntil").value,limit:Number(el("amLimit").value||0),status:el("amStatus").value,allowedGroups:[...el("amGroups").querySelectorAll("input:checked")].map(x=>x.value),allowProducts:el("amAllowProducts").value.split(",").map(x=>x.trim()).filter(Boolean),blockProducts:el("amBlockProducts").value.split(",").map(x=>x.trim()).filter(Boolean),version:Number(old?.version||0)+1,approvedAt:new Date().toISOString()};
  if(!a.name)return setSystemHint("Kontoname ist Pflicht","warn");
  if(KC_UEBUNG_FEST)kcWrite(KC_ACCOUNT_UEBUNG_KEY,[...kcRead(KC_ACCOUNT_UEBUNG_KEY).filter(x=>x.id!==id),a]);else{if(old)rows[rows.findIndex(x=>x.id===id)]=a;else rows.push(a);kcWrite(KC_ACCOUNT_KEY,rows)}recordAdminChange("account",old?"update":"create",id,old||null,a);kcRenderAccountControl();setSystemHint("Konto freigegeben und für Synchronisation vorgemerkt");
}
// KC-KASSE-RECHNUNGSNUMMER (r165, PRUEFUNG_FUENF N2): Jede Kasse zählte für sich „RG-Jahr-n“ - zwei Kassen vergaben dieselbe Nummer.
// Entscheidung Betreiber (22.12.2026): RG-Jahr-K1-n mit der Kassennummer. n läuft je Kasse und Jahr; alte Nummern desselben Jahres
// (RG-Jahr-n) werden weitergezählt und nicht geändert. Gezählt wird nach der höchsten vergebenen Nummer, nicht nach der Anzahl.
function kcKassenKuerzel(registerId){const id=String(registerId||"").trim(),z=(id.match(/^KASSE-0*(\d+)$/i)||[])[1];return `K${z||id.replace(/[^A-Za-z0-9]+/g,"")||"UNBEKANNT"}`}
function kcNaechsteRechnungsnummer(rechnungen,registerId,jahr=new Date().getFullYear()){
  const k=kcKassenKuerzel(registerId),alt=`RG-${jahr}-`,neu=`${alt}${k}-`;
  const hoechste=(rechnungen||[]).reduce((max,r)=>{const nr=String(r?.invoiceNo||""),rest=nr.startsWith(neu)?nr.slice(neu.length):nr.startsWith(alt)?nr.slice(alt.length):"";return /^\d+$/.test(rest)?Math.max(max,Number(rest)):max},0);
  return `${neu}${String(hoechste+1).padStart(4,"0")}`;
}
// KC-SCHULUNG-AENDERT-NICHT-ECHT (r186): In der Übung wurde aus echten Buchungen eine echte Sammelrechnung, „bezahlt“ inklusive.
const KC_RECHNUNG_UEBUNG="Übung: Sammelrechnungen gibt es nur in der echten Kasse. Es wurde nichts geändert.";
function kcCreateInvoice(){
  if(kcUebungJetzt())return el("invoiceResult").textContent=KC_RECHNUNG_UEBUNG;
  // r143 (PRUEFUNG_FUENF H5): Uebungsbuchungen „Auf Konto“ kommen nie in eine echte Sammelrechnung (nicht stornierbar).
  const accountId=el("invoiceAccount").value,from=el("invoiceFrom").value,until=el("invoiceUntil").value,a=kcAccounts().find(x=>x.id===accountId);
  const events=kcEvents(),selected=events.filter(e=>e.accountId===accountId&&!e.training&&e.status==="open"&&(!from||kcLokalerTag(e.date)>=from)&&(!until||kcLokalerTag(e.date)<=until));   // r165 (N2): deutscher Tag (KC-KASSE-TAGESGRENZE), nicht UTC
  if(!selected.length)return el("invoiceResult").textContent="Keine offenen Buchungen im Zeitraum.";
  const inv=kcInvoices(),invoiceNo=kcNaechsteRechnungsnummer(inv,state.master.registerId),invoiceId=crypto.randomUUID(),sum=+selected.reduce((s,e)=>s+e.amount,0).toFixed(2);
  selected.forEach(e=>{e.status="invoiced";e.invoiceId=invoiceId});kcWrite(KC_ACCOUNT_EVENTS_KEY,events);
  inv.push({invoiceId,invoiceNo,registerId:state.master.registerId,accountId,accountName:a.name,from,until,total:sum,status:"issued",createdAt:new Date().toISOString(),eventIds:selected.map(e=>e.eventId)});kcWrite(KC_ACCOUNT_INVOICES_KEY,inv);kcRenderAccountControl();el("invoiceResult").textContent=`${invoiceNo} über ${money(sum)} erzeugt. ${selected.length} Buchungen gemeinsam in Rechnung gestellt.`;
}
function kcMarkInvoicePaid(){
  if(kcUebungJetzt())return el("invoiceResult").textContent=KC_RECHNUNG_UEBUNG;
  const id=el("invoiceSelect").value,inv=kcInvoices(),invoice=inv.find(x=>x.invoiceId===id);if(!invoice)return;
  invoice.status="paid";invoice.paidAt=new Date().toISOString();const events=kcEvents();events.filter(e=>e.invoiceId===id).forEach(e=>e.status="paid");kcWrite(KC_ACCOUNT_EVENTS_KEY,events);kcWrite(KC_ACCOUNT_INVOICES_KEY,inv);kcRenderAccountControl();el("invoiceResult").textContent=`${invoice.invoiceNo}: Zahlungseingang ${money(invoice.total)} verbucht; alle enthaltenen Artikelbuchungen sind bezahlt.`;
}
function kcCreateSharedCash(){
  const shared=el("sharedCashEnabled").checked,amount=Number(el("sharedCashAmount").value),regs=gemeinsamKassen({registerIds:el("sharedCashRegisters").value.split(",")}),date=el("sharedCashDate").value||localBusinessDate();
  if(!amount||shared&&!regs.length)return;
  const p={format:"KC_CASH_TRANSFER",transferId:crypto.randomUUID(),type:"opening",scope:shared?"shared":"register",poolId:shared?`POOL-${date}-${payloadChecksum(regs.join("|"))}`:null,poolName:el("sharedCashName").value.trim(),registerId:shared?null:state.master.registerId,registerIds:shared?regs:undefined,effectiveDate:date,total:amount,breakdown:{[amount]:1},looseTotal:amount,rollTotal:0,note:shared?"Gemeinsamer Wechselgeldbestand für mehrere Kassen":"Kassenbezogener Anfangsbestand",createdAt:new Date().toISOString()};p.checksum=checksumObject(p);
  el("sharedCashPayloadOut").value=encodePayload("KCASH1:",p);el("sharedCashStatus").textContent=shared?`${money(amount)} werden gleichmäßig aufgeteilt: ${regs.map(k=>`${k} ${money(gemeinsamAnteilFuer(p,k))}`).join(", ")}. Jede Kasse liest denselben Code einmal ein und bucht nur ihren Anteil.`:`${money(amount)} für ${state.master.registerId}.`;
}

// Repair 11: „Stimmt so“ setzt zwingend einen zuvor erfassten Zahlbetrag voraus.
// Ein Mehrbetrag wird als Trinkgeld verbucht; es wird kein Rückgeld ausgegeben.
el("exactCashBtn")?.addEventListener("click",async()=>{
  const due=total(),received=state.given;
  if(!state.cart.length)return setSystemHint("Bitte zuerst Artikel wählen","warn");
  if(toCents(due)<=0)return setSystemHint("Kein positiver Zahlbetrag vorhanden","warn");
  if(toCents(received)<=0)return setSystemHint("Bitte zuerst einen Zahlbetrag erfassen","warn");
  if(toCents(received)<toCents(due))return setSystemHint(`Zahlbetrag reicht nicht aus · noch ${money(due-received)} fehlen`,"warn");
  const tip=fromCents(Math.max(0,toCents(received)-toCents(due)));
  state.keypadBuffer="";renderKeypadDisplay();
  const bonNumber=bonText();
  const record=await completeSale("cash-exact-tip",{silent:true,changeTarget:received});
  if(!record)return;
  if(toCents(tip)>0)saveTipRecord(tip,"stimmt-so",record.bon||bonNumber,`${money(received)} erhalten · ${money(due)} zu zahlen · kein Rückgeld`);
  if(kcNachtragOffen())return;   // KC-KASSE-SPEICHER-VOLL-SICHTBAR: Fehlermeldung stehen lassen
  showExactCashSettlementNotice({due,received,tip});
  setSystemHint(tip>0?`${money(due)} zahlen · ${money(received)} erhalten · kein Rückgeld · ${money(tip)} Trinkgeld verbucht`:`${money(due)} zahlen · ${money(received)} erhalten · passend bezahlt`);
});

el("accountChargeBtn")?.addEventListener("click",kcOpenAccountCharge);
el("accountSearch")?.addEventListener("input",kcRenderAccountList);
el("postToAccountBtn")?.addEventListener("click",kcPostAccount);
el("accountBalanceOpen")?.addEventListener("click",()=>{el("moreDialog")?.close();kcOpenBalance()});
el("accountControlOpen")?.addEventListener("click",()=>runAfterDialogClosed(el("adminHomeDialog"),()=>{kcRenderAccountControl();el("accountControlDialog").showModal()}));
el("sharedCashControlOpen")?.addEventListener("click",()=>runAfterDialogClosed(el("adminHomeDialog"),()=>{el("sharedCashDate").value=localBusinessDate();el("sharedCashControlDialog").showModal()}));
el("amSave")?.addEventListener("click",kcSaveAccountControl);
el("createInvoiceBtn")?.addEventListener("click",kcCreateInvoice);
el("markInvoicePaidBtn")?.addEventListener("click",kcMarkInvoicePaid);
el("createSharedCashTransfer")?.addEventListener("click",kcCreateSharedCash);
kcSeedAccounts();

// SoundCore darf erst nach einer Benutzerinteraktion einen AudioContext aktivieren.
document.addEventListener("pointerdown",()=>window.KCSoundCore?.unlock?.(),{once:true,passive:true});
document.addEventListener("keydown",()=>window.KCSoundCore?.unlock?.(),{once:true});

// Händlerstatus gehört ausschließlich zu diesem Bon und bleibt auch vor dem ersten Artikel erhalten.
function haendlerBeleg(){const h=state.discount.haendlerausweis;return h?{jahr:h.jahr,nr:h.nr,muster:h.muster}:null;}
function haendlerArtikel(item){return ['Getränke','Speisen','Kombi','Packages'].includes(item.category)&&!item.refund&&!item.voucherCredit;}
function haendlerMaster(){
  try{return {...state.master,...JSON.parse(localStorage.getItem('kc_master_v040')||'{}')};}catch{return state.master;}
}
function haendlerNochGueltig(){
  const h=state.discount.haendlerausweis;if(!h)return true;
  const r=window.KCHaendlerausweis.pruefen(`Koecheclub Werne Haendler-Ausweis ${h.jahr} Nr ${h.nr} Code ${h.code}`,haendlerMaster(),!!state.master.trainingMode);
  if(r.ok)return true;
  resetDiscount();renderCart();showMessage('Händler-Ausweis','!',r.grund+' – Rabatt entfernt. Bitte Zahlbetrag erneut prüfen.');return false;
}
function haendlerHinweis(){
  const d=state.discount,ausweis=d?.haendlerausweis;
  document.body.classList.toggle('haendler-rabatt-aktiv',!!ausweis);
  let feld=el('haendlerAusweisStatus');
  if(!feld){feld=document.createElement('small');feld.id='haendlerAusweisStatus';feld.setAttribute('role','status');const summary=el('discountDisplay')?.closest('.cart-summary');summary?.insertBefore(feld,summary.querySelector('.grand-total'));}
  if(feld){feld.hidden=!ausweis;feld.textContent=ausweis?`Händler-Ausweis Nr. ${ausweis.nr}${ausweis.muster?' · MUSTER':''} · ${Number(d.percent).toLocaleString('de-DE')} % Gesamtrabatt`:'';}
}
function haendlerWagenOeffnen(){
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  window.KCAufbau?.funktionenSeite?.(false);window.KCAufbau?.sammelSeite?.(false);window.KCAufbau?.zahlenSeite?.(false);
}
function haendlerScan(code){
  if(state.saleInProgress)return false;
  // Die Liste wird direkt aus dem letzten Stammdaten-Abgleich gelesen, auch ohne Neustart.
  const master=haendlerMaster();
  const r=window.KCHaendlerausweis.pruefen(code,master,!!state.master.trainingMode);
  if(!r.ok){showMessage('Händler-Ausweis','!',r.grund);return false;}
  if(!rabattArtFrei('gesamt',()=>haendlerScan(code),'Händlerrabatt'))return true;   // KC-KASSE-EINE-RABATTART
  if(state.discount.haendlerausweis?.jahr===r.jahr&&state.discount.haendlerausweis?.nr===r.nr){
    haendlerWagenOeffnen();renderCart();
    setSystemHint('Händler-Ausweis bereits übernommen – eingestellter Rabatt bleibt erhalten','ok');return true;
  }
  const anwenden=()=>{
    state.discount={percent:r.percent,reason:'Marktbeschicker',note:`Händler-Ausweis Nr. ${r.nr}`,keys:[],haendlerausweis:{jahr:r.jahr,nr:r.nr,code:r.code,muster:r.muster}};
    recordDiscountAudit('haendler-scan');
    haendlerWagenOeffnen();
    renderCart();
    el('cartList')?.scrollIntoView?.({block:'nearest'});
    setSystemHint(`Händler-Ausweis Nr. ${r.nr} · 10 % Gesamtrabatt übernommen`,'ok');
  };
  if(Number(state.discount.percent)>0)askConfirm('Händlerrabatt übernehmen','Den bisherigen Gesamtrabatt durch 10 % Händlerrabatt ersetzen?',anwenden);
  else anwenden();
  return true;
}
// Eigenständiger Scanner-Weg, auch wenn der Cursor z. B. im Artikelsuchfeld steht.
// Andere Scanner-Wege behalten ihre vorhandene Verarbeitung. Erst Enter entscheidet.
(function(){
  let buffer='',timer=null,feld=null,vorher='';
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    const sperre=el('kcPinLockOverlay');if(sperre&&sperre.getBoundingClientRect().width>0){buffer='';return;}
    if(e.key==='Enter'){
      const raw=buffer.trim();buffer='';clearTimeout(timer);
      const varianten=window.KCTastaturlayout?.schreibweisen(raw)||[raw];
      const kandidaten=varianten.filter(c=>/^Koecheclub Werne Haendler-Ausweis\b/i.test(c));
      const code=kandidaten.find(c=>window.KCHaendlerausweis.pruefen(c,haendlerMaster(),!!state.master.trainingMode).ok)||kandidaten[0];
      if(!code)return;
      e.preventDefault();e.stopImmediatePropagation();state.scanBuffer='';clearTimeout(state.scanTimer);
      if(feld&&typeof feld.value==='string'){feld.value=vorher;feld.dispatchEvent(new Event('input',{bubbles:true}));feld.blur();}
      haendlerScan(code);return;
    }
    if(e.key.length!==1)return;
    if(!buffer){feld=e.target;vorher=typeof feld.value==='string'?feld.value:'';}
    // Leerzeichen des Ausweistexts dürfen einen fokussierten BAR-/Rabattknopf nicht anklicken.
    if(e.key===' '&&/^Koecheclub(?: |$)/i.test(buffer)&&!['INPUT','TEXTAREA'].includes(e.target.tagName))e.preventDefault();
    buffer+=e.key;clearTimeout(timer);
    timer=setTimeout(()=>{buffer='';feld=null;},300);
  },true);
})();
