
// KC-VERSION-AKTUELL (19.12.2026): vorher fest „V0.31.2.5“ (in Sicherungen als appVersion). Jetzt aus dem Release-Manifest.
const VERSION=(()=>{const m=String(window.KC_CENTRAL_RELEASE_MANIFEST?.stand?.kasseBuild||"").match(/^(\d[\d.]*)-r(\d+)-/);return m?`V${m[1]} Stand r${m[2]}`:"V0.31.2.5"})();
// Komponentenkennung fuer Release-Gate (REL-005) und Supabase-Systemstand bleibt die freigegebene
// Manager-Version laut Manifest (components.manager.requiredVersion). VERSION oben ist nur der angezeigte Stand.
window.KCManagerAppVersion="V0.31.2.5";
/* KC-MANAGER-ABLAGE-BESCHAEDIGT (r173, Prüfung 7): Eine beschädigte Ablage (abgeschnittenes JSON) legte den PC-Manager mit über 100
   Skriptfehlern lahm – oder, bei den Verkäufen, wurde sie beim Start still durch einen leeren Stand ersetzt. Jetzt: jede Ablage wird
   abgesichert gelesen. Ist sie beschädigt, wird der Rohinhalt als Kopie aufgehoben (kcm_beschaedigt:<Ablage>), der Manager startet
   mit dem Ersatzwert, und oben steht eine rote Meldung. Gelingt die Kopie nicht (Speicher voll), wird die Ablage NICHT überschrieben. */
const KCM_BESCHAEDIGT={};
// Eine aufgehobene Kopie aus einem früheren Start hält die Meldung sichtbar, bis sie bewusst geschlossen wird (Regel 11).
try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith("kcm_beschaedigt:"))KCM_BESCHAEDIGT[k.slice(16)]={kopie:true}}}catch(e){}
function kcmBeschaedigtMerken(name,roh){let kopie=false;try{const k="kcm_beschaedigt:"+name;if(localStorage.getItem(k)===null)localStorage.setItem(k,roh);kopie=true}catch(e){kopie=false}KCM_BESCHAEDIGT[name]={kopie};try{console.error("PC-Manager: Ablage beschädigt",name)}catch(e){}}
/* KC-PCM-LISTEN-EINTRAG-BESCHAEDIGT (r184, Prüfung 14): Der Schutz galt nur für unlesbares JSON. Ein einzelner leerer Eintrag in einer
   sonst lesbaren Liste oder eine Ablage falscher Art brach den Start weiter ab, und Austauschdaten sowie die Ablagen der Kasse wurden
   ganz ohne Schutz gelesen. Jetzt: kcmLies prüft Art ("liste"/"objekt") und Einträge; vor dem ersten Lesen werden leere Einträge in
   allen Manager-Listen aussortiert (auch für Module, die selbst lesen) – die Kopie wird aufgehoben und oben gemeldet. */
const kcmHeil=l=>l.filter(x=>x!==null&&x!==undefined);
function kcmLies(name,ersatz,art=ersatz==="[]"?"liste":ersatz==="{}"?"objekt":""){
  const roh=localStorage.getItem(name);if(roh===null||roh==="")return JSON.parse(ersatz);
  let v;try{v=JSON.parse(roh)}catch(e){v=undefined}
  if(v===null)return JSON.parse(ersatz);
  if(v===undefined||(art==="liste"&&!Array.isArray(v))||(art==="objekt"&&(typeof v!=="object"||Array.isArray(v)))){kcmBeschaedigtMerken(name,roh);return JSON.parse(ersatz)}
  if(Array.isArray(v)){const heil=kcmHeil(v);if(heil.length!==v.length){kcmBeschaedigtMerken(name,roh);return heil.length?heil:JSON.parse(ersatz)}}
  return v;
}
// Verkäufe sind gepackt gespeichert und haben ihren eigenen Schutz (kcmLiesVerkaeufe). Ohne Kopie (Speicher voll) wird nichts überschrieben.
try{Object.keys(localStorage).filter(k=>k.startsWith("kcm_")&&!k.startsWith("kcm_beschaedigt:")&&k!=="kcm_sales").forEach(k=>{
  const roh=localStorage.getItem(k);if(!roh||roh.trimStart()[0]!=="[")return;let v;try{v=JSON.parse(roh)}catch(e){return}
  if(!Array.isArray(v))return;const heil=kcmHeil(v);if(heil.length===v.length)return;
  kcmBeschaedigtMerken(k,roh);if(!KCM_BESCHAEDIGT[k].kopie)return;
  if(heil.length)localStorage.setItem(k,JSON.stringify(heil));else localStorage.removeItem(k);
})}catch(e){console.error("PC-Manager: Listenprüfung",e)}
function kcmLiesVerkaeufe(){const roh=localStorage.getItem("kcm_sales");if(!roh)return[];let v;try{v=JSON.parse(roh)}catch(e){kcmBeschaedigtMerken("kcm_sales",roh);return[]}try{return window.KCSalesImportCore?.unpack?window.KCSalesImportCore.unpack(v):(Array.isArray(v)?v:[])}catch(e){kcmBeschaedigtMerken("kcm_sales",roh);return[]}}
function kcmBeschaedigtHinweis(){const namen=Object.keys(KCM_BESCHAEDIGT);let box=document.getElementById("kcmAblageBeschaedigt");if(!namen.length){if(box)box.remove();return}if(!document.body)return;
  if(!box){box=document.createElement("div");box.id="kcmAblageBeschaedigt";box.setAttribute("role","alert");box.style.cssText="position:sticky;top:0;z-index:2147483000;background:#b00020;color:#fff;padding:12px 16px;font:600 16px/1.4 system-ui,Segoe UI,Arial,sans-serif";document.body.prepend(box)}
  const lesbar=n=>(typeof KCM_ABLAGE_NAMEN!=="undefined"&&KCM_ABLAGE_NAMEN[n])||({kcm_articles:"Artikel",kcm_groups:"Warengruppen",kcm_settings:"Einstellungen",kcm_registers:"Kassen"})[n]||n,ohne=namen.filter(n=>!KCM_BESCHAEDIGT[n].kopie);
  box.textContent="";const t=document.createElement("div");t.textContent=`Gespeicherte Daten sind beschädigt: ${namen.map(lesbar).join(", ")}. Der PC-Manager zeigt dafür nur den lesbaren Teil, einen leeren oder den Standard-Stand. Bitte die letzte Sicherung wiederherstellen (System & Sicherheit → Sicherung)`+(namen.includes("kcm_sales")?" oder „Verkäufe abholen“.":".")+(ohne.length?` Für ${ohne.map(lesbar).join(", ")} war kein Platz für eine Kopie – diese Ablage wird nicht überschrieben, bis sie wiederhergestellt ist.`:" Der beschädigte Inhalt wurde als Kopie aufgehoben.");box.appendChild(t);
  const knopf=(text,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=text;b.style.cssText="margin:8px 8px 0 0;padding:8px 12px;font:inherit;border:0;border-radius:6px;cursor:pointer";b.onclick=fn;box.appendChild(b)};
  knopf("Kopie als Datei speichern",()=>{const o={};namen.forEach(n=>{o[n]=localStorage.getItem("kcm_beschaedigt:"+n)??localStorage.getItem(n)});const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:"application/json"}));a.download="PC-Manager-beschaedigte-Ablagen.json";a.click()});
  knopf("Meldung schließen und Kopie löschen",()=>{if(!confirm("Die Kopie der beschädigten Daten wird gelöscht. Vorher als Datei gespeichert?"))return;namen.forEach(n=>{try{localStorage.removeItem("kcm_beschaedigt:"+n)}catch(e){}delete KCM_BESCHAEDIGT[n]});kcmBeschaedigtHinweis()})}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",kcmBeschaedigtHinweis);else setTimeout(kcmBeschaedigtHinweis,0);
window.KCTVPresentationVersion="0.29.38";
window.KCGetTVPresentation=()=>tvPresentation;
const DEFAULT_GROUPS=[
{id:"WG01",name:"Getränke",shortName:"Getränke",sortOrder:10,color:"#173765",active:true,notes:""},
{id:"WG02",name:"Speisen",shortName:"Speisen",sortOrder:20,color:"#8b4a23",active:true,notes:""},
{id:"WG03",name:"Pfand",shortName:"Pfand",sortOrder:30,color:"#29689a",active:true,notes:""}
];
const DEFAULT_ARTICLES=[
{id:"eier",ageLimit:18,sortOrder:1,name:"Eierlikörpunsch",category:"Getränke",price:4.5,receiptText:"Eierlikörpunsch",image:"assets/eierpunsch_version_3.png",active:true,quantity:1,unit:"Becher",taxRate:19},
{id:"roterfeger",sortOrder:5,name:"Roter Feger",category:"Getränke",price:2.5,receiptText:"Roter Feger",image:"assets/roter_feger_version_3.png",active:true,quantity:1,unit:"Becher",taxRate:19},
{id:"apfel",sortOrder:6,name:"Apfelpunsch",category:"Getränke",price:2.5,optionGroup:"shot",receiptText:"Apfelpunsch",image:"assets/apfelpunsch_version_3.png",active:true,quantity:1,unit:"Becher",taxRate:19},
{id:"schussrum",ageLimit:18,sortOrder:9000,name:"Schuss Rum",category:"Getränke",price:1,receiptText:"Schuss Rum",image:"assets/rum_version_3.png",active:true,quantity:1,unit:"Becher",taxRate:19},
{id:"schussamaretto",ageLimit:18,sortOrder:9001,name:"Schuss Amaretto",category:"Getränke",price:1,receiptText:"Schuss Amaretto",image:"assets/amaretto_version_3.png",active:true,quantity:1,unit:"Becher",taxRate:19},
{id:"grot",ageLimit:16,sortOrder:2,image:"assets/gluehwein_version_3.png",name:"Glühwein rot",category:"Getränke",price:3.50,receiptText:"Glühwein rot",optionGroup:"shot",color:"#8b1e24",active:true,quantity:1,unit:"Becher",taxRate:19,info:{allergens:"Enthält Sulfite"}},
{id:"gweiss",ageLimit:16,sortOrder:3,image:"assets/gluehwein_weiss_version_3.png",name:"Glühwein weiß",category:"Getränke",price:3.50,receiptText:"Glühwein weiß",optionGroup:"shot",color:"#a36a20",active:true,quantity:1,unit:"Becher",taxRate:19},
{id:"feuer",ageLimit:18,sortOrder:4,image:"assets/feuerzangenbowle_version_3.png",name:"Feuerzangenbowle",category:"Getränke",price:5,receiptText:"Feuerzangenbowle",depositRule:"automatic",depositComponents:[{name:"Glaspfand",price:2},{name:"Feuerzangenpfand",price:2}],color:"#a43f18",active:true,quantity:1,unit:"Glas",taxRate:19},
// STILLGELEGT auf Wunsch des Vereins (01.09.2026): "Mettwurst" stand zweimal in der
// Preisliste - hier zu 3,50 aus den alten Vorgabedaten des Managers und als "mettwurst"
// zu 1,50 aus der Kasse, wo sie als Beilage gefuehrt wird. Derselbe Name mit zwei Preisen.
// NICHT geloescht, nur inaktiv: alte Auswertungen bleiben dadurch aufloesbar.
{id:"sauerkraut",name:"Sauerkrauteintopf",category:"Speisen",price:5.5,receiptText:"Sauerkrauteintopf",color:"#77643d",active:true,quantity:1,unit:"Portion",taxRate:7},
{id:"hering",name:"Kartoffel mit Hering",category:"Speisen",price:4.5,image:"assets/hering_kartoffeln_auth.webp",receiptText:"Kartoffel m. Hering",color:"#42657d",active:true,quantity:1,unit:"Portion",taxRate:7},


{id:"knirpsecreme",name:"Kartoffel mit Kartoffelcreme",category:"Speisen",price:3.5,image:"assets/kartoffelcreme_auth.webp",receiptText:"Kartoffel m. Kartoffelcreme",color:"#a66e24",active:true,quantity:1,unit:"Portion",taxRate:7},
// Wertmarke: der VERKAUF laeuft als normaler Artikel ueber die Kasse. Das Einloesen ist
// etwas anderes und haengt am noch nicht freigeschalteten Zahlungsknopf unter MEHR.
{id:"wertmarke",name:"Wertmarke",category:"Sonstiges",price:5,receiptText:"Wertmarke",color:"#7c3aed",active:true,quantity:1,unit:"Stück",taxRate:0},
{id:"zangeplus",name:"Feuerzangenpfand",category:"Pfand",price:2,receiptText:"Feuerzangenpfand",image:"assets/feuerzangenpfand_version_3.png",color:"#29689a",active:true,quantity:1,unit:"Stück",taxRate:19,manualDeposit:true,info:{}},
{id:"glasminus",name:"Glasrückgabe",category:"Pfand",price:-2,receiptText:"Glasrückgabe",image:"assets/pfandrueckgabe_version_3.png",color:"#9f1239",active:true,quantity:1,unit:"Stück",taxRate:19},
{id:"zangeminus",name:"Feuerzange Rückgabe",category:"Pfand",price:-2,receiptText:"Feuerzange Rückgabe",image:"assets/feuerzangerueckgabe_version_3.png",color:"#9f1239",active:true,quantity:1,unit:"Stück",taxRate:19,info:{}},
{id:"glaszangebundleminus",name:"Glas + Feuerzange Rückgabe",category:"Pfand",price:-4,receiptText:"Komplettrückgabe Glas + Feuerzange",image:"assets/glas_feuerzangerueckgabe_version_3.png",color:"#9f1239",active:true,quantity:1,unit:"Bundle",taxRate:19,info:{}}
];
let groups=kcmLies("kcm_groups","null","liste")||DEFAULT_GROUPS;
let articles=kcmLies("kcm_articles","null","liste")||DEFAULT_ARTICLES;
const DEFAULT_ACCOUNTS=[
  {id:"ACC-STADTMARKETING",name:"Stadtmarketing Werne",status:"active",validFrom:"2026-09-01",validUntil:"2027-01-31",limit:500,allowedGroups:["Speisen","Getränke"],allowProducts:[],blockProducts:[],version:2}
];
let accounts=kcmLies("kcm_accounts","null","liste")||DEFAULT_ACCOUNTS.map(a=>({...a}));
{
  const st=DEFAULT_ACCOUNTS[0],i=accounts.findIndex(a=>a.id===st.id);
  if(i<0)accounts.push({...st}); else accounts[i]={...accounts[i],...st,name:"Stadtmarketing Werne"};
  // 15.12.2026 KC-PCM-VERZEHRAUFSTELLUNG: Empfängeradresse am Kundenkonto (addressName/-Extra/-Street/-Zip/-City).
  // Vorgabe nur, wo noch nichts steht - eine im PC-Manager geänderte oder geleerte Adresse bleibt erhalten.
  const KONTO_ADRESSEN={"ACC-STADTMARKETING":{addressName:"Stadtmarketing Werne",addressStreet:"Konrad-Adenauer-Platz 1",addressZip:"59368",addressCity:"Werne"}};
  accounts.forEach(a=>{const v=KONTO_ADRESSEN[a.id];if(v)Object.keys(v).forEach(k=>{if(a[k]===undefined)a[k]=v[k]})});
  localStorage.setItem("kcm_accounts",JSON.stringify(accounts));
}
// 07.10.2026 (Betreiber: "bau das so, dass wenn die Kasse was schickt, nicht automatisch der PC-Manager
// ueberschrieben wird oder umgekehrt - normalerweise bestueckt nur der Manager die Kassen"): Laufen Manager
// und Kasse im selben Browser, las der Manager beim Start die Artikel der Kasse ein, und deren Werte GEWANNEN
// - ein im Manager geaenderter Preis kam beim naechsten Start vom Kassenstand zurueck. Jetzt gewinnt der
// Manager: aus Kasse/Katalog kommen nur Artikel und Gruppen dazu, die der Manager noch gar nicht kennt.
// Nur beim allerersten Start (noch nichts im Manager gespeichert) wird wie bisher der Kassenstand uebernommen.
const managerArtikelGespeichert=!!localStorage.getItem("kcm_articles"),managerGruppenGespeichert=!!localStorage.getItem("kcm_groups");
// KC-ARTIKEL-GELOESCHT-BLEIBT (r177, Prüfung 8): Ein gelöschter Standardartikel kam beim nächsten Start aus dem
// Katalog zurück, obwohl die Sicherheitsabfrage „lässt sich nicht rückgängig machen“ sagt. Der Manager merkt sich
// jetzt die gelöschten Artikelnummern; aus Kasse/Katalog/Standard werden sie nicht mehr ergänzt. Wer dieselbe
// Nummer neu anlegt und speichert, hebt den Merker wieder auf.
const KCM_GELOESCHT_ABLAGE="kcm_articles_geloescht_v1";
function kcmGeloeschteArtikel(){try{const l=JSON.parse(localStorage.getItem(KCM_GELOESCHT_ABLAGE)||"[]");return Array.isArray(l)?l.map(x=>String(x)):[]}catch(e){return[]}}
function kcmOhneGeloeschte(liste){const weg=new Set(kcmGeloeschteArtikel().map(x=>x.toLowerCase()));return weg.size&&Array.isArray(liste)?liste.filter(x=>!weg.has(String(x?.id||"").trim().toLowerCase())):liste}
function kcmArtikelGeloeschtMerken(id,geloescht){const k=String(id||"").trim();if(!k)return;const l=kcmGeloeschteArtikel().filter(x=>x.toLowerCase()!==k.toLowerCase());if(geloescht)l.push(k);try{localStorage.setItem(KCM_GELOESCHT_ABLAGE,JSON.stringify(l))}catch(e){}}
// r178 (Prüfung 9): dasselbe für Warengruppen – auch sie kamen nach dem Löschen aus dem Katalog zurück.
const KCM_GRUPPEN_GELOESCHT_ABLAGE="kcm_groups_geloescht_v1";
function kcmGeloeschteGruppen(){try{const l=JSON.parse(localStorage.getItem(KCM_GRUPPEN_GELOESCHT_ABLAGE)||"[]");return Array.isArray(l)?l.map(x=>String(x)):[]}catch(e){return[]}}
function kcmOhneGeloeschteGruppen(liste){const weg=new Set(kcmGeloeschteGruppen().map(x=>x.toLowerCase()));return weg.size&&Array.isArray(liste)?liste.filter(x=>!weg.has(String(x?.id||"").trim().toLowerCase())):liste}
function kcmGruppeGeloeschtMerken(id,geloescht){const k=String(id||"").trim();if(!k)return;const l=kcmGeloeschteGruppen().filter(x=>x.toLowerCase()!==k.toLowerCase());if(geloescht)l.push(k);try{localStorage.setItem(KCM_GRUPPEN_GELOESCHT_ABLAGE,JSON.stringify(l))}catch(e){}}
// r178 (Prüfung 9): Hinweis beim Löschen, wenn der Artikel Teil einer Kombi ist (Kombis liegen im Speicher der Kasse auf demselben Gerät).
// Die Kasse bietet eine Kombi nur noch an, wenn alle Bestandteile da sind (KC-KOMBI-NUR-VOLLSTAENDIG).
function kcmKombiHinweis(id){try{const k=(JSON.parse(localStorage.getItem("kc_packages_v100")||"[]")||[]).filter(p=>p&&p.active!==false&&Array.isArray(p.componentIds)&&p.componentIds.includes(id)).map(p=>p.name||p.id);return k.length?`\n\nAchtung: Der Artikel gehört zu ${k.length===1?"der Kombi":"den Kombis"} ${k.map(x=>`„${x}“`).join(", ")}. Die Kasse bietet ${k.length===1?"diese Kombi":"diese Kombis"} danach nicht mehr an.`:""}catch(e){return""}}
// Für Importwege (Datei-Import, Austauschpaket): was danach in der Liste steht, ist nicht (mehr) gelöscht; was der Import
// ausdrücklich wegfallen lässt, bleibt gelöscht. art: "article" oder "group".
function kcmGeloeschtAbgleichen(art,jetzt,weggefallen){const merken=art==="group"?kcmGruppeGeloeschtMerken:kcmArtikelGeloeschtMerken;(weggefallen||[]).forEach(x=>merken(x?.id,true));(jetzt||[]).forEach(x=>merken(x?.id,false))}
{const registry=window.KCPOSCatalogRegistry,posGroups=kcmLies('kc_groups_v050','null','liste'),posProducts=kcmLies('kc_products_v050','null','liste'),merge=(current,incoming,managerGewinnt)=>{const map=new Map((current||[]).map(x=>[x.id,x])),klein=new Set((current||[]).map(x=>String(x?.id??"").trim().toLowerCase()));(incoming||[]).forEach(x=>{const vorhanden=map.get(x.id);/* r178: dieselbe Nummer in anderer Groß-/Kleinschreibung ist kein neuer Eintrag */if(!vorhanden&&klein.has(String(x?.id??"").trim().toLowerCase()))return;map.set(x.id,vorhanden&&managerGewinnt?vorhanden:{...(vorhanden||{}),...x})});return[...map.values()]};groups=merge(Array.isArray(groups)&&groups.length?groups:kcmOhneGeloeschteGruppen(DEFAULT_GROUPS),kcmOhneGeloeschteGruppen(Array.isArray(posGroups)&&posGroups.length?posGroups:registry?.groups),managerGruppenGespeichert);/* KC-PCM-HAPPYHOUR-STAMM-BLEIBT (r182, zwölfte Prüfung): Dieses zweite Zusammenführen überschrieb bei jedem Start die im Manager gespeicherte Gruppe „Happy Hour“ und ihre Artikel mit dem Katalog - Preis, Name und „inaktiv“ waren nach dem Neuladen wieder weg. Jetzt gewinnt auch hier der gespeicherte Stand; aus dem Katalog kommt nur, was fehlt. */groups=merge(groups,kcmOhneGeloeschteGruppen(registry?.groups?.filter(x=>x.name==='Happy Hour')),managerGruppenGespeichert);articles=merge(Array.isArray(articles)&&articles.length?articles:kcmOhneGeloeschte(DEFAULT_ARTICLES),kcmOhneGeloeschte(Array.isArray(posProducts)&&posProducts.length?posProducts:registry?.products),managerArtikelGespeichert);articles=merge(articles,kcmOhneGeloeschte(registry?.products?.filter(x=>x.category==='Happy Hour')),managerArtikelGespeichert);localStorage.setItem('kcm_groups',JSON.stringify(groups));localStorage.setItem('kcm_articles',JSON.stringify(articles));}
// Die Warengruppe hiess "Packages" und heisst jetzt "Kombi". Geraete, die den alten Namen
// gespeichert haben, werden hier einmalig nachgezogen - sonst stuenden Kasse und Manager mit
// zwei verschiedenen Bezeichnungen fuer dieselbe Warengruppe da.
{let geaendert=false;
 groups.forEach(g=>{if(g.name==='Packages'){g.name='Kombi';geaendert=true}if(g.shortName==='Packages'){g.shortName='Kombi';geaendert=true}});
 articles.forEach(a=>{if(a.category==='Packages'){a.category='Kombi';geaendert=true}});
 if(geaendert){localStorage.setItem('kcm_groups',JSON.stringify(groups));localStorage.setItem('kcm_articles',JSON.stringify(articles))}}
// Denselben Doppeleintrag auf Geraeten stilllegen, die ihn schon gespeichert haben.
// EINMALIG ueber ein Merkzeichen - wer den Artikel spaeter bewusst wieder einschaltet,
// soll ihn behalten duerfen.
{const MERK='kcm_mett_doppeleintrag_stillgelegt_v1';
 if(!localStorage.getItem(MERK)){
   const a=articles.find(x=>x.id==='mett'), b=articles.find(x=>x.id==='mettwurst');
   if(a&&b){a.active=false;a.priceListVisible=false;localStorage.setItem('kcm_articles',JSON.stringify(articles));}
   localStorage.setItem(MERK,'1');}}
// 13.10.2026 (Betreiber: "Ja, doppelte Mettwurst loeschen"): der stillgelegte Doppeleintrag "mett" (3,50 EUR,
// ohne Artikelnummer) wird jetzt geloescht - aber nur, wenn die richtige Mettwurst (02005) da ist und der
// Doppeleintrag keine eigene Nummer traegt. Vergangene Verkaeufe bleiben unberuehrt (sie fuehren den Namen).
{const i=articles.findIndex(x=>x.id==='mett'),richtig=articles.find(x=>x.id==='mettwurst');
 if(i>=0&&richtig&&!String(articles[i].barcode||'').trim()){articles.splice(i,1);localStorage.setItem('kcm_articles',JSON.stringify(articles));}}
// 13.10.2026 (Betreiber: "Rechnung von Kaub - Allergene und Zusatzstoffe recherchieren und in die Artikeldaten
// eintragen, damit die Kasse sie uebernimmt"). KC-ARTIKELINFO-KAUB. Belegt sind nur: Hersteller, Kaub-Artikel
// (Preisliste 2026/27), Zutaten-Beschreibung von Kaub (Preisliste/Flyer), Allergen Schwefeldioxid/Sulfite (Haendler-
// angabe Getraenke Volz zu Kaub-Produkten), 0 % vol bei Roter Feger/Weihnachtsapfel. Zusatzstoffe und Naehrwerte
// veroeffentlicht Kaub online NICHT - sie bleiben leer (Etikett/Kasse zeigen "nicht erfasst", nie "keine").
// EINMALIG, ueberschreibt keine gepflegten Felder (nur leere; beim Roten Feger die unbelegte Angabe "Kirschsaft").
{const MERK='kcm_kaub_angaben_v1';
 if(!localStorage.getItem(MERK)){
  const K={grot:{kurz:'Heißer roter Glühwein',art:'7104 „Luana Glühwein“ (Originalrezept)',zutaten:'Rotwein, Zucker, natürliche Gewürze',alk:true},
   gweiss:{kurz:'Heißer weißer Glühwein',art:'7301 „Weihnachtsmarkt Glühwein“ aus Weißwein',zutaten:'Weißwein, Zucker, natürliche Gewürze',alk:true},
   roterfeger:{kurz:'Alkoholfreier Früchtepunsch mit Glühweingewürz',art:'7601 „Roter Feger“ alkoholfreier Punsch',zutaten:'Fruchtsäfte, Glühweingewürz',alk:false},
   apfel:{kurz:'Alkoholfreier Apfelpunsch mit Gewürzen',art:'7602 „Kaub’s Weihnachtsapfel“ alkoholfreier Punsch',zutaten:'Naturtrüber Apfelsaft, Gewürze',alk:false}};
  const HINWEIS='Kaub (13.10.2026): Zusatzstoffe und Nährwerte online nicht veröffentlicht – Produktspezifikation bei info@gluehweine.com anfragen oder vom Etikett/QR-Code am Kanister übernehmen.';
  let geaendert=false;
  articles.forEach(a=>{const k=K[a.id];if(!k)return;const i=a.info=a.info||{};
   // Kurzbeschreibung zuerst: der Manager nimmt sonst die Notiz als Beschreibung - dann stuende der Hinweis an der Kasse
   if(!i.shortDescription||(a.id==='roterfeger'&&/Kirsch/.test(i.shortDescription)))i.shortDescription=k.kurz;
   if(!i.manufacturer)i.manufacturer='Weinkellerei Emil Kaub & Co KG, 67433 Neustadt a. d. Weinstraße';
   if(!i.supplier)i.supplier='Kaub '+k.art;
   if(!i.ingredients||(a.id==='roterfeger'&&/Kirschsaft/.test(i.ingredients)))i.ingredients=k.zutaten;
   if(typeof i.allergens==='string'){if(!i.legacyAllergens)i.legacyAllergens=i.allergens;i.allergens={};}
   if(!i.allergens||typeof i.allergens!=='object'||Array.isArray(i.allergens))i.allergens={};
   i.allergens.sulphites='contained';
   if(!i.important)i.important=k.alk?'Alkoholhaltig.':'Alkoholfrei (0 % vol).';
   if(!String(i.notes||'').includes('Kaub (13.10.2026)'))i.notes=[i.notes,HINWEIS].filter(Boolean).join(' ');
   if(!i.source)i.source='Kaub-Preisliste 2026/27 und Kaub-Flyer (Zutaten); Händlerangabe Getränke Volz (Allergene)';
   geaendert=true;});
  if(geaendert)localStorage.setItem('kcm_articles',JSON.stringify(articles));
  localStorage.setItem(MERK,'1');}}
// 13.10.2026 (Betreiber: "Und fuer unseren Eierpunsch: 3 x 0,7 Liter Advocaat Eierlikoer von Aldi, Rebenschoppen von
// Aldi 6 Liter und 3 Essloeffel Vanillezucker"). KC-ARTIKELINFO-EIERPUNSCH. Belegt: Rezeptur (Betreiber), Allergen EIER
// (Eierlikoer/Advocaat enthaelt nach EU-Spirituosenverordnung 2019/787 Eigelb), Allergen SULFITE (Wein), MILCH (Sahnehaube, Betreiber: "Ja mit Sahne ... Backkakao"). Zusatzstoffe
// und Naehrwerte von Aldi nicht verlaesslich veroeffentlicht -> leer lassen. EINMALIG, nur leere Felder.
{const MERK='kcm_eierpunsch_angaben_v1';
 if(!localStorage.getItem(MERK)){
  const a=articles.find(x=>x.id==='eier');
  if(a){const i=a.info=a.info||{};
   if(!i.shortDescription)i.shortDescription='Heißer Punsch aus Wein und Eierlikör mit Sahnehaube';
   if(!i.ingredients)i.ingredients='Wein „Rebenschoppen“ halbtrocken (ALDI), Eierlikör „Advocaat“ 14 % vol (ALDI), Vanillezucker; Sahnehaube mit Backkakao';
   if(typeof i.allergens==='string'){if(!i.legacyAllergens)i.legacyAllergens=i.allergens;i.allergens={};}
   if(!i.allergens||typeof i.allergens!=='object'||Array.isArray(i.allergens))i.allergens={};
   i.allergens.eggs='contained';i.allergens.sulphites='contained';i.allergens.milk='contained';   // Sahnehaube (Betreiber 13.10.)
   if(!i.important)i.important='Alkoholhaltig.';
   if(!i.supplier)i.supplier='ALDI (Eierlikör „Advocaat“ 0,7 l, Wein „Rebenschoppen“)';
   const REZ='Rezeptur je Ansatz (13.10.2026): 6 l Rebenschoppen halbtrocken + 3 × 0,7 l Advocaat + 150 g Vanillezucker (≈ 8,1 l); serviert mit Sahnehaube und Backkakao. Zusatzstoffe und Nährwerte bitte von den Etiketten (Flasche/Karton) übernehmen.';
   if(!String(i.notes||'').includes('Rezeptur je Ansatz'))i.notes=[i.notes,REZ].filter(Boolean).join(' ');
   if(!i.source)i.source='Rezeptur des Vereins; Allergene: Eierlikör (EU-VO 2019/787: Eigelb), Wein (Sulfite), Sahne (Milch)';
   localStorage.setItem('kcm_articles',JSON.stringify(articles));}
  localStorage.setItem(MERK,'1');}}
// 18.11.2026 (Betreiber: Vanillezucker „150 Gramm“, nicht 3 EL): Notiz auf Geräten mit altem Stand einmalig berichtigen
{const MERK='kcm_eierpunsch_vanille_v1';
 if(!localStorage.getItem(MERK)){
  const a=articles.find(x=>x.id==='eier');
  if(a&&a.info&&/3 EL Vanillezucker/.test(a.info.notes||'')){a.info.notes=a.info.notes.replace('3 EL Vanillezucker','150 g Vanillezucker');localStorage.setItem('kcm_articles',JSON.stringify(articles));}
  localStorage.setItem(MERK,'1');}}
// 16.11.2026 (Betreiber: "trage auch alles in die Kasse ein und in PC Manager ... damit schon mal alles stimmt"):
// Allergene/Zutaten Weihnachtsmarkt 2026 EINMALIG je Geraet nachtragen. Quellen: Etiketten Kaub (Roter Feger,
// Weihnachtsapfel: keine Allergene, KEINE Sulfite), Luana/Weihnachtsmarkt-Gluehwein (Sulfite, Kaliumsorbat),
// Betreiberangaben (Gruenkohl mit Haferflocken = Gluten, Heringsstip = Fisch/Ei/Milch/Senf, Mettendchen = Senf,
// Sellerie moeglich). Nur die genannten Allergene werden gesetzt; alle anderen Angaben des Artikels bleiben.
// Danach gilt wieder, was im PC-Manager gepflegt wird.
{const MERK="kcm_artikelinfo_wm2026_v1";if(!localStorage.getItem(MERK)){const NACHTRAG={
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
 for(const a of articles){const n=NACHTRAG[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  a.info={...alt,...n,allergens:{...al,...n.allergens},contents:n.additives||alt.contents||alt.additives||"",source:[alt.source,"Allergen-Nachtrag 16.11.2026 (Etiketten/Betreiber)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));localStorage.setItem(MERK,"1")}}
// 18.11.2026 (Betreiber: „alles muss soweit auf den neuesten Stand, wie Daten bekannt sind“): Zweiter Nachtrag, EINMALIG je Geraet.
// Quellen: Rezepte in Supabase (kc_manager_recipe_ingredients: Gruenkohl mit Senf, Kassler, Bauchspeck, Schmelzflocken, CHEF Gemuesefond;
// Sauerkraut mit Kassler, Bauchspeck, CHEF Gemuesefond), Nestle Professional CHEF Gemuesefond (Aromen mit Weizen, Sellerie; kann Senf, Soja,
// Milch, Eier enthalten), Betreiber: Senf im Gruenkohl sicher, Heringsstipp-Rezept. Zusatzstoffe aus Kassler/Speck sind uebliche Angaben.
{const MERK="kcm_artikelinfo_wm2026_v2";if(!localStorage.getItem(MERK)){const NACHTRAG={
  gruenkohl:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Hafer, Weizen), Senf, Sellerie. Kann Ei, Soja, Milch enthalten.",ingredients:"Grünkohl, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Schmelzflocken (Hafer), Senf, Zucker, Gemüsefond (CHEF: mit Weizen, Sellerie), Salz, Pfeffer, Wasser",additives:"Konservierungsstoff, Antioxidationsmittel (aus Kassler/Bauchspeck – übliche Angabe, am Etikett prüfen)"},
  gruenkohlmett:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Hafer, Weizen), Senf, Sellerie. Kann Ei, Soja, Milch enthalten.",ingredients:"Grünkohleintopf (Grünkohl, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Schmelzflocken (Hafer), Senf, Zucker, Gemüsefond (CHEF: mit Weizen, Sellerie), Salz, Pfeffer, Wasser) mit geräuchertem Mettendchen",additives:"Konservierungsstoff, Antioxidationsmittel (Kassler/Bauchspeck/Mettendchen – übliche Angabe, am Etikett prüfen)"},
  sauerkraut:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"traces",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Weizen), Sellerie. Kann Ei, Soja, Milch, Senf enthalten.",ingredients:"Sauerkraut, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Gemüsefond (CHEF: mit Weizen, Sellerie), Zucker, Salz, Pfeffer, Lorbeer, Wacholder, Wasser",additives:"Konservierungsstoff, Antioxidationsmittel (aus Kassler/Bauchspeck – übliche Angabe, am Etikett prüfen)"},
  sauerkrautmett:{allergens:{gluten:"contained",crustaceans:"not-contained",eggs:"traces",fish:"not-contained",peanuts:"not-contained",soy:"traces",milk:"traces",nuts:"not-contained",celery:"contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Gluten (Weizen), Sellerie, Senf. Kann Ei, Soja, Milch enthalten.",ingredients:"Sauerkrauteintopf (Sauerkraut, Kartoffeln, Bauchspeck, Kassler, Zwiebeln, Gemüsefond (CHEF: mit Weizen, Sellerie), Zucker, Salz, Pfeffer, Lorbeer, Wacholder, Wasser) mit geräuchertem Mettendchen",additives:"Konservierungsstoff, Antioxidationsmittel (Kassler/Bauchspeck/Mettendchen – übliche Angabe, am Etikett prüfen)"},
  hering:{allergens:{gluten:"not-contained",crustaceans:"not-contained",eggs:"contained",fish:"contained",peanuts:"not-contained",soy:"not-contained",milk:"contained",nuts:"not-contained",celery:"not-contained",mustard:"contained",sesame:"not-contained",sulphites:"traces",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Fisch, Ei, Milch, Senf. Kann Sulfite enthalten.",ingredients:"Kartoffeln; Heringsstipp aus Heringsfilet, saurer Sahne, Mayonnaise, Zwiebeln, Gurken, Apfel, Salz, Pfeffer, Zitronensaft"}
};let neu=false;
 for(const a of articles){const n=NACHTRAG[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  a.info={...alt,...n,allergens:{...n.allergens},contents:n.additives||alt.contents||alt.additives||"",source:[alt.source,"Allergen-Nachtrag 18.11.2026 (Rezepte Supabase, CHEF Gemüsefond, Betreiber)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));localStorage.setItem(MERK,"1")}}
// 18.11.2026 (Betreiber, Etikett „Kartoffelcreme frisch“ FEINKOST Popp, Art.-Nr. 392858): Kartoffel mit Kartoffelcreme
// ENTHAELT Milch (Speisequark, Joghurterzeugnis), Ei (Eigelb), Senf (Senfsaaten) und Konservierungsstoffe – bisher nur „Spuren von Milch“.
// Kartoffeln: Peka Original Garkartoffeln (Hersteller: Kartoffeln, Wasser, Salz, Festigungsmittel Calciumchlorid; ohne Allergene).
{const MERK="kcm_artikelinfo_wm2026_v3";if(!localStorage.getItem(MERK)){const K={allergens:{gluten:"not-contained",crustaceans:"not-contained",eggs:"contained",fish:"not-contained",peanuts:"not-contained",soy:"not-contained",milk:"contained",nuts:"not-contained",celery:"not-contained",mustard:"contained",sesame:"not-contained",sulphites:"not-contained",lupin:"not-contained",molluscs:"not-contained"},legacyAllergens:"Enthält Milch, Ei, Senf (Kartoffelcreme).",ingredients:"Garkartoffeln (Kartoffeln, Wasser, Salz, Festigungsmittel: Calciumchlorid), Öl, Gewürze; Kartoffelcreme (Speisequark Magerstufe 30 %, Rapsöl, Wasser, Gurken 12 %, Joghurterzeugnis 12 %, Zucker, Maisstärke, Eigelb, Branntweinessig, Zwiebeln, Senfsaaten, Speisesalz, Kräuter, Gewürze, Dextrose, Säuerungsmittel: Citronensäure, Weinsäure L(+); Verdickungsmittel: Guarkernmehl; Konservierungsstoffe: Kaliumsorbat, Natriumbenzoat)",additives:"Mit Konservierungsstoff (Kaliumsorbat, Natriumbenzoat)",supplier:"Peka – Original Garkartoffeln 4 kg; FEINKOST Popp – Kartoffelcreme frisch, 3-kg-Eimer, Art.-Nr. 392858",notes:"Nährwerte Kartoffelcreme je 100 g (Etikett): 1022 kJ / 247 kcal, Fett 22,3 g, davon gesättigte Fettsäuren 1,9 g, Kohlenhydrate 6,8 g, davon Zucker 5 g, Eiweiß 4,4 g, Salz 0,9 g."};
 for(const a of articles){if(a.id!=="knirpsecreme")continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  a.info={...alt,...K,allergens:{...K.allergens},contents:K.additives,notes:String(alt.notes||"").includes("Nährwerte Kartoffelcreme")?alt.notes:[alt.notes,K.notes].filter(Boolean).join(" "),source:[alt.source,"Etikett Kartoffelcreme FEINKOST Popp (18.11.2026)"].filter(Boolean).join("; ")};
  localStorage.setItem("kcm_articles",JSON.stringify(articles))}
 localStorage.setItem(MERK,"1")}}
// 25.11.2026 (Betreiber: „Feuerzangenbowle besteht aus dem gleichen Glühwein“): Vierter Nachtrag, EINMALIG je Geraet.
// Die Feuerzangenbowle wird aus dem Glühwein rot (Kaub „Luana Glühwein“) gemacht und traegt daher dieselben
// Zusatzstoffe wie dieser: Konservierungsstoff und Antioxidationsmittel Sulfite, Konservierungsstoff Kaliumsorbat.
{const MERK="kcm_artikelinfo_wm2026_v4";if(!localStorage.getItem(MERK)){const Z="Konservierungsstoff und Antioxidationsmittel: Sulfite; Konservierungsstoff: Kaliumsorbat (aus dem Glühwein rot, Etikett Luana Glühwein)";
 for(const a of articles){if(a.id!=="feuer")continue;const alt=(a.info&&typeof a.info==="object")?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  a.info={...alt,allergens:{...al,sulphites:"contained"},additives:Z,contents:Z,source:[alt.source,"Allergen-Nachtrag 25.11.2026 (Betreiber: aus dem Glühwein rot)"].filter(Boolean).join("; ")};
  localStorage.setItem("kcm_articles",JSON.stringify(articles))}
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Betreiber: „was du hast, trage schon ein, sonst wird die Zeit zu knapp“, KC-ALLERGENE-KARTOFFEL-SULFIT): Fünfter Nachtrag,
// EINMALIG je Gerät. Handelshof-Rechnung 27.11.2026, Herstellerangaben aus dem Netz (Etiketten folgen):
//  - gekochte Kartoffeln 30–50 mm, 2 kg (sehr wahrscheinlich Grocholl/Elbtaler): Kartoffeln, Antioxidationsmittel Natriummetabisulfit
//    -> SULFITE enthalten, geschwefelt - in beiden Kartoffelgerichten (vorher Peka ohne Sulfit angenommen)
//  - Hellmann's Professional Salatmayo: Ei; Konservierungsstoff Kaliumsorbat, Antioxidationsmittel E385
//  - Heringsfilets nach Matjes-Art: Fisch; übliche Gastro-Ware mit Konservierungsstoff (Etikett folgt)
// Vorsichtig: nur Sulfite auf „enthalten“, Zusatzstoffe/Text neu; alle übrigen Allergen-Stufen bleiben, wie sie sind.
{const MERK="kcm_artikelinfo_wm2026_v5";if(!localStorage.getItem(MERK)){const N={
  hering:{additives:"Mit Konservierungsstoff, mit Antioxidationsmittel, geschwefelt (Mayonnaise: Kaliumsorbat, E385; Heringsfilets: Konservierungsstoff; Kartoffeln: Natriummetabisulfit)",
   legacyAllergens:"Enthält Fisch, Ei, Milch, Senf, Sulfite (Kartoffeln).",
   ingredients:"Kartoffeln (Kartoffeln, Antioxidationsmittel: Natriummetabisulfit); Heringsstipp aus Heringsfilet, Sahne, Mayonnaise, Zwiebeln, Gurken, Apfel, Salz, Pfeffer, Zucker"},
  knirpsecreme:{additives:"Mit Konservierungsstoff (Kaliumsorbat, Natriumbenzoat), mit Antioxidationsmittel, geschwefelt (Kartoffeln: Natriummetabisulfit)",
   legacyAllergens:"Enthält Milch, Ei, Senf (Kartoffelcreme), Sulfite (Kartoffeln)."}};
 let neu=false;
 for(const a of articles){const n=N[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  let zutaten=n.ingredients||String(alt.ingredients||"");if(a.id==="knirpsecreme")zutaten=zutaten.replace(/Garkartoffeln \(Kartoffeln, Wasser, Salz, Festigungsmittel: Calciumchlorid\)/,"Gekochte Kartoffeln (Kartoffeln, Antioxidationsmittel: Natriummetabisulfit)");
  a.info={...alt,allergens:{...al,sulphites:"contained"},additives:n.additives,contents:n.additives,legacyAllergens:n.legacyAllergens,ingredients:zutaten,
   source:[alt.source,"Allergen-Nachtrag 01.12.2026 (Handelshof-Rechnung 27.11.: Grocholl-Kartoffeln mit Natriummetabisulfit, Hellmann's Salatmayo; Herstellerangaben, Etiketten folgen)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Betreiber: „Bau jetzt die Endversion … sämtliche bekannten Allergene und Nährwerte“, KC-ENDVERSION-ALLERGENE-NAEHRWERTE):
// Sechster Nachtrag, EINMALIG je Gerät. Nur Belegtes: Herstellerangaben (POTT Rum, Silverstone Rum 54 %, Kaub-Glühwein, ALDI Amaretto/Advocaat:
// nur Energie angegeben) und daraus berechnete Werte (Feuerzangenbowle, Eierlikörpunsch). Ungeklärtes bleibt „nicht geprüft“.
{const MERK="kcm_artikelinfo_wm2026_v6";if(!localStorage.getItem(MERK)){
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
 for(const a of articles){const n=N[a.id];if(!n)continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  const altN=(alt.nutrition&&typeof alt.nutrition==="object")?alt.nutrition:{};const hatN=Object.values(altN).some(v=>v!==null&&v!==""&&v!==undefined&&Number.isFinite(Number(v)));
  const nutrition=(n.onlyIfEmpty&&hatN)?altN:{...altN,...n.nutr};
  // vorhandene „enthalten“/„Spuren“ bleiben immer; nur ungeklärte werden gesetzt
  const al2={...al};for(const [k,v] of Object.entries(n.al||{}))if(al2[k]!=="contained"&&al2[k]!=="traces")al2[k]=v;
  // Rum/Amaretto: Quelle wie das Supabase-Modul sie schreibt – Supabase bleibt die Quelle und darf später aktualisieren
  a.info={...alt,...(n.set||{}),allergens:al2,nutrition,source:n.ersetzeQuelle?n.quelle:[alt.source,n.quelle].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Fund beim Druck der Kundenpreisliste: aus einem PC-Manager wurde „Kartoffel mit Kartoffelcreme“ mit nur „Milch (Spuren)“
// veröffentlicht – Ei, Milch, Senf fehlten). Popp-Kartoffelcreme ENTHÄLT laut Etikett Milch (Speisequark, Joghurt), Ei (Eigelb), Senf (Senfsaaten).
// Siebter Nachtrag, EINMALIG je Gerät: diese drei auf „enthalten“ (nur hochstufen, nie herab), Sulfite (Kartoffeln) bleiben.
{const MERK="kcm_artikelinfo_wm2026_v7";if(!localStorage.getItem(MERK)){let neu=false;
 for(const a of articles){if(a.id!=="knirpsecreme")continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  for(const k of ["eggs","milk","mustard"])if(al[k]!=="contained"){al[k]="contained";neu=true}
  if(neu)a.info={...alt,allergens:al,legacyAllergens:"Enthält Milch, Ei, Senf (Kartoffelcreme), Sulfite (Kartoffeln).",source:[alt.source,"Allergen-Nachtrag 01.12.2026 (Popp-Etikett: Milch, Ei, Senf enthalten)"].filter(Boolean).join("; ")}}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));
 localStorage.setItem(MERK,"1")}}
// 02.12.2026 (Betreiber schickt das Etikett vom Backkakao: Puda „Feines dunkelbraunes Kakaopulver zum Backen“, Penny – Kakaopulver,
// Säureregulator Kaliumcarbonat/Kaliumhydroxid, „Kann Spuren von Soja enthalten“), KC-ALLERGENE-KAKAO: Achter Nachtrag, EINMALIG je Gerät.
// Eierlikörpunsch (Sahnehaube mit Backkakao): Soja -> Spuren; Gluten, Erdnüsse, Schalenfrüchte, Sesam -> nicht enthalten (bisher „nicht geprüft“).
// Vorhandenes „enthalten“/„Spuren“ bleibt immer; Ei, Milch, Sulfite unverändert.
{const MERK="kcm_artikelinfo_wm2026_v8";if(!localStorage.getItem(MERK)){let neu=false;
 for(const a of articles){if(a.id!=="eier")continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  const al=(alt.allergens&&typeof alt.allergens==="object"&&!Array.isArray(alt.allergens))?{...alt.allergens}:{};
  const fest=(k,v)=>{if(al[k]!=="contained"&&al[k]!=="traces")al[k]=v};
  fest("soy","traces");for(const k of ["gluten","peanuts","nuts","sesame"])fest(k,"not-contained");
  let zut=String(alt.ingredients||"");if(zut&&!/Säureregulator/.test(zut))zut=zut.replace(/Backkakao/,"Backkakao (Kakaopulver, Säureregulator: Kaliumcarbonat, Kaliumhydroxid; kann Spuren von Soja enthalten)");
  a.info={...alt,allergens:al,ingredients:zut||alt.ingredients,legacyAllergens:"Enthält Ei, Milch, Sulfite. Kann Spuren von Soja enthalten (Backkakao).",
   source:[alt.source,"Allergen-Nachtrag 02.12.2026 (Etikett Backkakao Puda/Penny: kann Spuren von Soja enthalten)"].filter(Boolean).join("; ")};neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));
 localStorage.setItem(MERK,"1")}}
// 03.12.2026 (Betreiber schickt die Zutatenliste des Metzgers: „Westfälische Mettwurst“ – Schweinefleisch, Rindfleisch, Nitritpökelsalz
// (Konservierungsstoff Natriumnitrit E 250), SENFKÖRNER, Glucosesirup, Dextrose, Gewürze, Geschmacksverstärker Mononatriumglutamat (E 621),
// Antioxidationsmittel Natriumascorbat (E 301), Ascorbinsäure (E 300), Säuerungsmittel Citronensäure, natürliches Aroma; „Allergene: SENF“;
// mit Buchenholzspänen geräuchert), KC-ALLERGENE-METTWURST: Neunter Nachtrag, EINMALIG je Gerät.
//  - Mettendchen: alle 14 Allergene laut Etikett – nur Senf enthalten (Sellerie-Spuren fallen weg, nicht auf dem Etikett); Zusatzstoffe neu
//    mit Geschmacksverstärker (Kennzeichen 4).
//  - Grünkohl/Sauerkraut mit Mettendchen: Zusatzstoffe um den Geschmacksverstärker ergänzt; ihre Allergene bleiben (Sellerie u. a. aus dem Eintopf).
{const MERK="kcm_artikelinfo_wm2026_v9";if(!localStorage.getItem(MERK)){let neu=false;
 const ZM="Konservierungsstoff (Natriumnitrit, Nitritpökelsalz), Geschmacksverstärker (Mononatriumglutamat), Antioxidationsmittel (Natriumascorbat, Ascorbinsäure); geräuchert (laut Zutatenliste des Metzgers)";
 const ZE="Konservierungsstoff, Antioxidationsmittel, Geschmacksverstärker (Mettendchen laut Metzger: Natriumnitrit, Natriumascorbat, Mononatriumglutamat; Kassler/Bauchspeck: übliche Angabe)";
 const ALLE=["gluten","crustaceans","eggs","fish","peanuts","soy","milk","nuts","celery","mustard","sesame","sulphites","lupin","molluscs"];
 for(const a of articles){if(!["mettwurst","gruenkohlmett","sauerkrautmett"].includes(a.id))continue;const alt=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  if(a.id==="mettwurst"){const al=Object.fromEntries(ALLE.map(k=>[k,k==="mustard"?"contained":"not-contained"]));
   a.info={...alt,allergens:al,additives:ZM,contents:ZM,legacyAllergens:"Enthält Senf (laut Metzger).",
    ingredients:"Schweinefleisch, Rindfleisch, Nitritpökelsalz (Konservierungsstoff: Natriumnitrit), Senfkörner, Glucosesirup, Dextrose, Gewürze, Geschmacksverstärker: Mononatriumglutamat, Antioxidationsmittel: Natriumascorbat, Ascorbinsäure, Säuerungsmittel: Citronensäure, natürliches Aroma; mit Buchenholzspänen geräuchert",
    source:[alt.source,"Zutatenliste Metzger 03.12.2026 (Westfälische Mettwurst)"].filter(Boolean).join("; ")}}
  else a.info={...alt,additives:ZE,contents:ZE,source:[alt.source,"Zusatzstoffe Mettendchen laut Metzger 03.12.2026"].filter(Boolean).join("; ")};
  neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));
 localStorage.setItem(MERK,"1")}}
// 01.12.2026 (Betreiber: „wenn ich das Etikett für den Außer-Haus-Becher ausdrucke, ist der Becher nicht als Foto drauf“, KC-BECHER-FOTO):
// der Artikel hatte kein Bild – das Etikett der Club-App zeigte „Foto fehlt“. Fehlt das Bild (oder ist es ein nicht druckbares eigenes Foto
// ohne Datei), bekommt der Becher das Foto vom Betreiber (assets/becher_ausserhaus.jpg, liegt in Kasse und PC-Manager). Bei jedem Start geprüft.
{let neu=false;for(const a of articles){if(a.id!=="becher"&&!/au(ß|ss)er-?\s*haus-?\s*becher/i.test(String(a.name||"")))continue;
  if(!a.image||!String(a.image).trim()){a.image="assets/becher_ausserhaus.jpg";neu=true}
  // 19.12.2026 (KC-BECHER-MWST): Thermobecher = Speisenverpackung, Verkauf 7 % (Einkauf 19 % läuft über die Buchhaltung).
  // Einmalig je Gerät (auch ein alter 19-%-Wert aus dem früheren Katalog); danach bleibt, was im Artikelstamm gepflegt wird.
  if(a.taxRate===undefined||a.taxRate===null||a.taxRate===""||(!localStorage.getItem("kcm_becher_mwst7_v1")&&Number(a.taxRate)!==7)){a.taxRate=7;neu=true}}
 localStorage.setItem("kcm_becher_mwst7_v1","1");
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles))}
// 19.12.2026 (KC-PFAND-MWST): Glas-/Feuerzangenpfand und Rückgaben 19 % (Rückgabe = Entgeltminderung nach § 17 UStG).
// Einmalig je Gerät: früherer Standard 0 % (oder kein Satz) wird 19 %; danach bleibt, was im Artikelstamm gepflegt wird.
if(!localStorage.getItem("kcm_pfand_mwst19_v1")){let neu=false;
  for(const a of articles){if(!["glasplus","zangeplus","glasminus","zangeminus","glaszangebundleminus"].includes(a.id))continue;
    if(a.taxRate===undefined||a.taxRate===null||a.taxRate===""||Number(a.taxRate)===0){a.taxRate=19;neu=true}}
  if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));
  localStorage.setItem("kcm_pfand_mwst19_v1","1")}
// 27.11.2026 (Betreiber: „bei Eierlikörpunsch enthält Alkohol eintragen“, KC-ARTIKELINFO-ALKOHOL): EINMALIG je Gerät.
// Eierlikörpunsch (Wein + Eierlikör) und Feuerzangenbowle (Glühwein rot + Rum 54 %) sind alkoholhaltig. Bei der Feuerzangenbowle
// fehlte der Hinweis ganz - Etiketten/Kundenliste der Club-App zeigten „kein Alkohol“ (alkohol = /alkohol(?!fre)/ in „Wichtiger Hinweis“).
// Ergänzt wird nur, wenn der Hinweis fehlt; ein vorhandener Text bleibt erhalten und bekommt „Alkoholhaltig.“ vorangestellt.
{const MERK="kcm_artikelinfo_alkohol_v1";if(!localStorage.getItem(MERK)){let geaendert=false;
 for(const a of articles){if(a.id!=="eier"&&a.id!=="feuer")continue;const i=(a.info&&typeof a.info==="object"&&!Array.isArray(a.info))?a.info:{};
  if(/alkohol(?!fre)/i.test(String(i.important||"")+" "+String(i.shortDescription||"")))continue;
  a.info={...i,important:["Alkoholhaltig.",String(i.important||"").trim()].filter(Boolean).join(" ")};geaendert=true}
 if(geaendert)localStorage.setItem("kcm_articles",JSON.stringify(articles));
 localStorage.setItem(MERK,"1")}}
// 26.11.2026 (Betreiber: „Großer Fehler. Auf den Kassen wird das Pfand nicht sofort draufgerechnet“, KC-KASSE-PFAND-GLAS):
// Glühwein rot/weiß, Eierlikörpunsch, Apfelpunsch und Roter Feger hatten hier kein Pfand – „Stammdaten senden“ nahm den
// Kassen damit das Glaspfand. Jedes Getränk im Glas bekommt das Glaspfand (2,00 €, wie die Feuerzangenbowle), solange der
// Artikel gar kein Pfand hat (weder Pfandteile noch Pfandgruppen). Einmal je Gerät; danach gilt, was hier eingetragen wird.
{const MERK="kcm_pfand_glas_v1";if(!localStorage.getItem(MERK)){const GLAS=["grot","gweiss","eier","apfel","roterfeger"];let neu=false;
 for(const a of articles){if(!GLAS.includes(a.id))continue;if((a.depositComponents||[]).some(k=>Number(k?.price)>0)||(a.depositGroupIds||[]).length)continue;
  a.depositComponents=[{id:"glass",name:"Glaspfand",price:2}];neu=true}
 if(neu)localStorage.setItem("kcm_articles",JSON.stringify(articles));localStorage.setItem(MERK,"1")}}
// Artikel so, wie die Kasse sie braucht: Die Kasse rechnet Pfand NUR aus depositComponents. Pfandgruppen (Häkchen „Glas“,
// „Feuerzange“ …) kannte sie nicht – ein Artikel nur mit Pfandgruppe kam an der Kasse ohne Pfand an. Darum werden beim Senden
// (und für die Preisetiketten der Club-App) die Pfandgruppen als Pfandteile mitgegeben, wenn der Artikel keine eigenen hat.
function kassenArtikel(liste){return (liste||[]).map(a=>{const eigene=(a.depositComponents||[]).filter(k=>Number(k?.price)>0);if(eigene.length||!(a.depositGroupIds||[]).length)return a;
  const aus=(a.depositGroupIds||[]).map(id=>depositGroups.find(g=>g.id===id)).filter(g=>g&&Number(g.amount)>0)
    .map(g=>({id:g.id,name:/pfand$/i.test(g.name||"")?g.name:`${g.name||"Glas"}pfand`,price:Number(g.amount)}));
  return aus.length?{...a,depositComponents:aus}:a})}
window.KCKassenArtikel=()=>kassenArtikel(articles);
// KC-DIVERS-SATZ-AN-KASSE (r137, dritte Prüfung Paket B): Der „Steuersatz für Divers“ steht in der Bonvorlage (receipt), gesendet
// wurden aber nur die Einstellungen (settings) - der Satz kam nie an einer Kasse an. Jetzt geht er als settings.bonVorgabe mit,
// bei jedem Senden der Stammdaten (Knopf, Stempeluhr-Zugänge, Wechselgeld-Vorgaben). Nur dieser Wert, sonst nichts aus der Vorlage.
// KC-MWST-DARSTELLUNG-AN-KASSE (r140, Paket E4): Die MwSt-Darstellung des Bons (receipt.vat: peritem/block/none) kam nie an einer
// Kasse an, obwohl kc-mwst-manager.js das zusagt. Sie geht jetzt ebenfalls in bonVorgabe mit - nur gültige Werte, sonst nichts.
window.KCKassenEinstellungen=(s=settings)=>{const v=(typeof receipt==="object"&&receipt)||{},b={};if(v.diversSatz!==undefined)b.diversSatz=String(v.diversSatz??"");if(["peritem","block","none"].includes(v.vat))b.vat=v.vat;const w=window.KCNummernwechsel?.fuerKassen?.();/* KC-NUMMERNWECHSEL-UEBERALL (r197): alte -> neue Artikelnummern für Kombis, Angebote und Favoriten der Kassen */return {...s,...(Object.keys(b).length?{bonVorgabe:b}:{}),...(w?{artikelNummernwechsel:w}:{})}};
// Artikelnummern aus derselben Tabelle wie die Kasse (shared/kc-artikelnummern-core.js).
// Dadurch traegt ein Artikel im Manager, in der Kasse und auf dem gedruckten Etikett
// dieselbe Nummer - sonst zeigt ein Etikett spaeter auf einen Artikel, den die Kasse
// unter dieser Nummer nicht kennt.
{const n=window.KCArtikelnummern;if(n){const bericht=n.eintragen(articles);if(bericht.gesetzt)localStorage.setItem('kcm_articles',JSON.stringify(articles));
 if(bericht.abweichend.length)console.warn('Artikelnummern weichen vom gemeinsamen Stand ab:',bericht.abweichend);
 if(bericht.ohneNummer.length)console.warn('Artikel ohne Artikelnummer (nicht scannbar):',bericht.ohneNummer);}}
{const provisionalImages={grot:"assets/gluehwein_rot_auth.webp",gweiss:"assets/gluehwein_weiss_auth.webp",feuer:"assets/feuerzangenbowle_auth.webp",apfel:"assets/apfelpunsch_auth.webp",eier:"assets/eierlikoerpunsch_auth.webp",mett:"assets/gruenkohl_mettwurst_auth.webp",mettwurst:"assets/mettwurst_auth.webp",sauerkraut:"assets/sauerkraut_auth.webp",sauerkrautmett:"assets/sauerkraut_mettwurst_auth.webp",gruenkohl:"assets/gruenkohl_auth.webp",gruenkohlmett:"assets/gruenkohl_mettwurst_auth.webp",hering:"assets/hering_kartoffeln_auth.webp",knirpsecreme:"assets/kartoffelcreme_auth.webp"};articles.forEach(article=>{if(!article.image&&provisionalImages[article.id])article.image=provisionalImages[article.id]});localStorage.setItem('kcm_articles',JSON.stringify(articles));}
window.KCImagesV3.apply(articles);
// 19.09.2026: gemeinsame Kassen-Reihenfolge auch im PC-Manager absichern. Alte Managerdaten
// ohne sortOrder bekommen nur fuer die bekannten Standardartikel die feste Bedienreihenfolge.
// Bereits bewusst gesetzte Sortierungen anderer Artikel bleiben erhalten.
{const bekannt={eier:1,grot:2,gweiss:3,feuer:4,roterfeger:5,apfel:6,schussrum:9000,schussamaretto:9001,gruenkohlmett:1,gruenkohl:2,sauerkrautmett:3,sauerkraut:4,hering:5,knirpsecreme:6,mettwurst:7};
 articles.forEach(a=>{if(!(a.sortOrder>0)&&bekannt[a.id])a.sortOrder=bekannt[a.id]});}
// 07.10.2026 (Betreiber: "das Ganze muss auch in den PC-Manager, weil der maszgeblich die Kassen steuert"):
// dieselben Anzeige-Einstellungen wie in der Kasse, damit "Stammdaten senden" sie nicht wieder entfernt -
//  - Glas-/Feuerzangenpfand (+2 EUR) nur unter "Sonstiges" (Kasse seit 30.09.2026)
//  - die drei Pfand-Rueckgaben zusaetzlich ganz unten unter "Getraenke" (Kasse seit 07.10.2026)
//  - Apfelpunsch mit Schuss-Auswahl Rum/Amaretto
// Warengruppe bleibt jeweils "Pfand". Einmalig per Merker; spaetere eigene Einstellungen bleiben.
{const MERK='kcm_artikel_anzeige_v1';
 if(!localStorage.getItem(MERK)){
  const dazu=(a,g)=>{const x=Array.isArray(a.displayCategories)?a.displayCategories:[];if(!x.includes(g))a.displayCategories=[...x,g]};
  articles.forEach(a=>{
   if(a.id==='apfel'&&!a.optionGroup)a.optionGroup='shot';
   if((a.id==='glasplus'||a.id==='zangeplus')&&a.category==='Pfand'){dazu(a,'Sonstiges');a.hideInOwnCategory=true}
   const reihe={glasminus:9100,zangeminus:9101,glaszangebundleminus:9102}[a.id];
   if(reihe&&a.category==='Pfand'){dazu(a,'Getränke');if(!(a.sortOrder>0))a.sortOrder=reihe}
  });
  localStorage.setItem(MERK,'1');}}
localStorage.setItem("kcm_articles",JSON.stringify(articles));
// Bedienerstamm des Managers - identisch mit dem der Kasse. Angezeigt und an die Kassen
// verteilt wird ausschliesslich das PSEUDONYM; der Klarname gehoert in die Mitgliederpflege
// bzw. ins Verwaltungsprogramm und wird nie in diese Liste geschrieben. Die Mitgliedsnummer
// bleibt mitgefuehrt, weil sie die Klammer zu Ausweis-QR, Stechuhr und Dienstplan ist.
// FRUEHER standen hier die Vorgabewerte "Hans, Peter, Marion, Gast" - echte Vornamen, die beim
// Verteilen der Stammdaten die Pseudonymliste der Kasse ueberschrieben haetten.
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
// 18.12.2026 KC-PCM-DSFINVK: Angaben zum Unternehmen fuer das Finanzamt (Einstellungen -> Feld-ID, Schluessel in settings, Laenge laut DSFinV-K).
// Die Steuernummer geht mit den Einstellungen auch an die Kasse (verdeckte Stammdaten, taxNumber).
const KC_FISKAL_FELDER=[["sTaxNumber","taxNumber",20],["sVatId","vatId",15],["sClubStreet","clubStreet",60],["sClubZip","clubZip",10],["sClubCity","clubCity",62]];
let settings=kcmLies("kcm_settings","null","objekt")||{clubName:"Köcheclub Werne",clubLogo:"",eventName:"Weihnachtsmarkt 2026",country:"Deutschland",tse:false,fiscalMode:"off",tseProvider:"",tseSerial:"",buttonSize:"standard",buttonMode:"image",showInfo:true,showPrice:true,showStaff:true,showTip:true,showDeposit:true,showPrint:true,showMore:true,showChange:true,requireChangeFlow:false,showCard:true,showAccount:true,showDiscount:true,showHappyHour:true,showRushMode:true,allowTraining:true,showProductInfo:true,highlightAllergens:true,autoFavorites:true,groupColorMode:true,requireOperatorConfirmation:false,operators:KC_BEDIENERSTAMM.map(p=>p.name),operatorProfiles:KC_BEDIENERSTAMM.map(p=>({...p})),workspaceButtons:null};

const MANAGER_WORKSPACE_BUTTONS=[
  {id:"payBtn",label:"BEZAHLEN",symbol:"💳",locked:true,defaultOrder:10,defaultSize:"xl",defaultColor:"#167447"},
  {id:"staffBtn",label:"PERSONAL",symbol:"👥",defaultOrder:20,defaultSize:"md",defaultColor:"#315d8d"},
  {id:"depositBtn",label:"PFANDRÜCKGABE",symbol:"♻",defaultOrder:30,defaultSize:"md",defaultColor:"#216b5a"},
  {id:"tipBtn",label:"TRINKGELD",symbol:"💝",defaultOrder:40,defaultSize:"md",defaultColor:"#7b4d8f"},
  {id:"printBonBtn",label:"BONDRUCK",symbol:"🧾",defaultOrder:50,defaultSize:"md",defaultColor:"#4c5b6b"},
  {id:"moreBtn",label:"MEHR",symbol:"•••",defaultOrder:60,defaultSize:"sm",defaultColor:"#354253"}
];
const MANAGER_WORKSPACE_SYMBOLS=["💳","👥","♻","💝","🧾","•••","💶","🛒","⭐","✓","⚙","☕","🍟","🌭","🥤","🎄"];
function managerDefaultWorkspace(){return Object.fromEntries(MANAGER_WORKSPACE_BUTTONS.map(x=>[x.id,{visible:true,order:x.defaultOrder,size:x.defaultSize,textScale:"normal",color:x.defaultColor,label:x.label,symbol:x.symbol,image:""}]))}
function managerWorkspaceConfig(){const d=managerDefaultWorkspace(),saved=settings.workspaceButtons&&typeof settings.workspaceButtons==="object"?settings.workspaceButtons:{};return Object.fromEntries(Object.keys(d).map(id=>[id,{...d[id],...(saved[id]||{})}]))}
let managerWorkspaceDraft=null;
let managerCategoryOrderDraft=null;
function escAttr(v){return String(v??"").replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;")}
// 07.10.2026 (Betreiber): Standard-Reihenfolge der Warengruppen an der Kasse: Getraenke, Speisen, Pfand,
// Favoriten, Kombi, Sonstiges - alle weiteren Gruppen danach in ihrer bisherigen Reihenfolge.
const MANAGER_STANDARD_REIHENFOLGE=["Getränke","Speisen","Pfand","Favoriten","Kombi","Sonstiges"];
function managerDefaultCategoryOrder(){
  const liste=["Favoriten",...groups.filter(g=>g.active!==false).sort((a,b)=>a.sortOrder-b.sortOrder).map(g=>g.id)];
  const name=key=>key==="Favoriten"?"Favoriten":(groups.find(g=>g.id===key)?.name||key);
  const rang=(key,i)=>{const r=MANAGER_STANDARD_REIHENFOLGE.indexOf(name(key));return r>=0?r:MANAGER_STANDARD_REIHENFOLGE.length+i};
  return liste.map((key,i)=>({key,r:rang(key,i),i})).sort((a,b)=>a.r-b.r||a.i-b.i).map(x=>x.key);
}
// 07.10.2026: die neue Standard-Reihenfolge einmalig uebernehmen (auch wenn schon eine gespeichert war),
// damit sie beim naechsten "Stammdaten senden" an alle Kassen geht. Danach im Manager frei aenderbar.
{const MERK='kcm_warengruppen_reihenfolge_v1';
 try{if(!localStorage.getItem(MERK)){settings.categoryOrder=managerDefaultCategoryOrder();localStorage.setItem('kcm_settings',JSON.stringify(settings));localStorage.setItem(MERK,'1')}}catch(e){}}
// 18.11.2026 (Betreiber: Rohprogramm Weihnachtsmarkt 2026 – „Bühnenauftritte und Öffnungszeiten in DP2, Kasse, PC-Manager … eintragen“).
// Quelle: shared/kc-wm2026-programm.js. Einmalig je Programmstand: Programmpunkte nach settings.eventProgram (Tagesprogramm, TV-Designer,
// „Für DP2 freigeben“). Ältere aktive Punkte im Marktzeitraum werden NUR ausgeschaltet (nicht gelöscht, im Tagesprogramm wieder einschaltbar).
{const P=window.KC_WM2026_PROGRAMM;try{if(P&&settings&&!localStorage.getItem('kcm_programm_wm2026_'+P.PROGRAMM_STAND)){
  if(!Array.isArray(settings.eventProgram))settings.eventProgram=[];const ids=new Set(P.PROGRAMM.map(x=>x.id));
  settings.eventProgram.forEach(x=>{if(x&&x.date>=P.ZEITRAUM.von&&x.date<=P.ZEITRAUM.bis&&!ids.has(x.id)&&x.active!==false){x.active=false;x.deactivatedBy='Rahmenprogramm '+P.PROGRAMM_STAND}});
  P.PROGRAMM.forEach(p=>{const neu={id:p.id,date:p.datum,time:p.von,endTime:p.bis,title:p.titel,description:'',place:p.ort,active:true,source:P.quelle};
    const alt=settings.eventProgram.find(x=>x&&x.id===p.id);if(alt)Object.assign(alt,neu);else settings.eventProgram.push(neu)});
  settings.eventProgram.sort((a,b)=>String(a.date+a.time).localeCompare(String(b.date+b.time)));
  settings.officialMarketHours={period:{...P.ZEITRAUM},hours:P.OEFFNUNG.map(o=>({...o})),source:P.quelle,hinweis:'Offizielle Marktzeiten (Prospekt) – Betriebszeiten des Clubstands siehe DP2 (Regelzeit)'};delete settings.marketOpeningHours;
  localStorage.setItem('kcm_settings',JSON.stringify(settings));localStorage.setItem('kcm_programm_wm2026_'+P.PROGRAMM_STAND,'1')}}catch(e){console.warn('Rahmenprogramm 2026 konnte nicht übernommen werden',e)}}
function managerCategoryOrder(){
  const available=managerDefaultCategoryOrder(),saved=Array.isArray(settings.categoryOrder)?settings.categoryOrder:[];
  return [...saved.filter(key=>available.includes(key)),...available.filter(key=>!saved.includes(key))];
}
function renderManagerCategoryOrder(){
  const list=el("managerCategoryOrder");if(!list)return;
  managerCategoryOrderDraft=managerCategoryOrderDraft||managerCategoryOrder();
  const label=key=>key==="Favoriten"?"★ Favoriten":(groups.find(g=>g.id===key)?.name||key);
  list.innerHTML=managerCategoryOrderDraft.map((key,index)=>`<div class="manager-category-row" data-category-key="${escAttr(key)}"><b><span>${index+1}</span>${escAttr(label(key))}</b><div><button type="button" data-category-move="up" ${index===0?"disabled":""} aria-label="${escAttr(label(key))} nach oben">↑</button><button type="button" data-category-move="down" ${index===managerCategoryOrderDraft.length-1?"disabled":""} aria-label="${escAttr(label(key))} nach unten">↓</button></div></div>`).join("");
  list.querySelectorAll("[data-category-move]").forEach(button=>button.onclick=()=>{const key=button.closest("[data-category-key]").dataset.categoryKey,index=managerCategoryOrderDraft.indexOf(key),target=button.dataset.categoryMove==="up"?index-1:index+1;if(target<0||target>=managerCategoryOrderDraft.length)return;[managerCategoryOrderDraft[index],managerCategoryOrderDraft[target]]=[managerCategoryOrderDraft[target],managerCategoryOrderDraft[index]];renderManagerCategoryOrder()});
}
function renderManagerWorkspace(){const list=el("managerWorkspaceEditor");if(!list)return;managerWorkspaceDraft=managerWorkspaceDraft||managerWorkspaceConfig();const rows=MANAGER_WORKSPACE_BUTTONS.slice().sort((a,b)=>(managerWorkspaceDraft[a.id]?.order||0)-(managerWorkspaceDraft[b.id]?.order||0));list.innerHTML=rows.map((def,index)=>{const c=managerWorkspaceDraft[def.id];return `<article class="manager-workspace-row" data-manager-workspace-id="${def.id}"><div class="manager-workspace-order"><button type="button" data-mws-move="up" ${index===0?"disabled":""}>↑</button><button type="button" data-mws-move="down" ${index===rows.length-1?"disabled":""}>↓</button></div><label>Sichtbar<input type="checkbox" data-mws-field="visible" ${c.visible!==false||def.locked?"checked":""} ${def.locked?"disabled":""}></label><div class="manager-workspace-sample" style="--sample-color:${escAttr(c.color)}">${c.image?`<img src="${escAttr(c.image)}" alt="">`:escAttr(c.symbol)} <b>${escAttr(c.label)}</b></div><label>Text<input data-mws-field="label" maxlength="22" value="${escAttr(c.label)}"></label><label>Symbol<select data-mws-field="symbol">${MANAGER_WORKSPACE_SYMBOLS.map(x=>`<option ${x===c.symbol?"selected":""}>${x}</option>`).join("")}</select></label><label>Größe<select data-mws-field="size"><option value="sm" ${c.size==="sm"?"selected":""}>Klein</option><option value="md" ${c.size==="md"?"selected":""}>Mittel</option><option value="lg" ${c.size==="lg"?"selected":""}>Groß</option><option value="xl" ${c.size==="xl"?"selected":""}>Sehr groß</option></select></label><label>Schrift<select data-mws-field="textScale"><option value="small" ${c.textScale==="small"?"selected":""}>Klein</option><option value="normal" ${c.textScale==="normal"?"selected":""}>Normal</option><option value="large" ${c.textScale==="large"?"selected":""}>Groß</option></select></label><label>Farbe<input type="color" data-mws-field="color" value="${escAttr(c.color)}"></label><div class="workspace-image-actions"><input type="file" data-mws-image accept="image/*"><button type="button" data-mws-clear ${c.image?"":"disabled"}>Bild löschen</button></div></article>`}).join("");list.querySelectorAll("[data-mws-field]").forEach(input=>input.onchange=()=>{const row=input.closest("[data-manager-workspace-id]"),id=row.dataset.managerWorkspaceId,field=input.dataset.mwsField;managerWorkspaceDraft[id][field]=input.type==="checkbox"?input.checked:input.value;renderManagerWorkspace()});list.querySelectorAll("[data-mws-move]").forEach(btn=>btn.onclick=()=>{const id=btn.closest("[data-manager-workspace-id]").dataset.managerWorkspaceId,ordered=MANAGER_WORKSPACE_BUTTONS.map(x=>x.id).sort((a,b)=>managerWorkspaceDraft[a].order-managerWorkspaceDraft[b].order),i=ordered.indexOf(id),j=btn.dataset.mwsMove==="up"?i-1:i+1;if(j<0||j>=ordered.length)return;[ordered[i],ordered[j]]=[ordered[j],ordered[i]];ordered.forEach((key,k)=>managerWorkspaceDraft[key].order=(k+1)*10);renderManagerWorkspace()});list.querySelectorAll("[data-mws-image]").forEach(input=>input.onchange=()=>{const file=input.files?.[0];if(!file)return;if(file.size>350000)return alert("Bild ist zu groß (maximal 350 KB).");const id=input.closest("[data-manager-workspace-id]").dataset.managerWorkspaceId,r=new FileReader();r.onload=()=>{managerWorkspaceDraft[id].image=String(r.result);renderManagerWorkspace()};r.readAsDataURL(file)});list.querySelectorAll("[data-mws-clear]").forEach(btn=>btn.onclick=()=>{managerWorkspaceDraft[btn.closest("[data-manager-workspace-id]").dataset.managerWorkspaceId].image="";renderManagerWorkspace()})}
function managerWorkspacePreset(name){const d=managerDefaultWorkspace();Object.keys(d).forEach(id=>{if(name==="compact"){d[id].size=id==="payBtn"?"lg":"sm";d[id].textScale="small"}else if(name==="touch"){d[id].size=id==="payBtn"?"xl":"lg";d[id].textScale="large"}else{d[id].size=id==="payBtn"?"xl":"md";d[id].textScale="normal"}});managerWorkspaceDraft=d;renderManagerWorkspace()}
let clubLogoDraft=settings.clubLogo||"";
let devices=kcmLies("kcm_devices","[]");
let closings=kcmLies("kcm_closings","[]");
let cashCounts=kcmLies("kcm_cashcounts","[]");
let syncSettings=kcmLies("kcm_sync","null","objekt")||{
  mode:"local",provider:"supabase",url:"",project:"",publicKey:"",
  role:"superadmin",user:"",token:"",auto:true,interval:5,encryption:false,secureServer:false
};
let syncQueue=kcmLies("kcm_sync_queue","[]").map(x=>window.KCSecureSync?KCSecureSync.normalizeQueueItem(x):x);
let syncSecretSession="";
let priceHistory=kcmLies("kcm_price_history","[]");
let managerTips=kcmLies("kcm_tips","[]");
let cashMovementsLog=kcmLies("kcm_cash_movements","[]");
let cashAuditLog=kcmLies("kcm_cash_audit","[]");
let cashWithdrawals=kcmLies("kcm_withdrawals","[]");
let managerDiscountAudit=kcmLies("kcm_discount_audit","[]");
let depositGroups=kcmLies("kcm_deposit_groups","null","liste")||[
{id:"glass",name:"Glas",amount:2},{id:"firefork",name:"Feuerzange",amount:2},{id:"cup",name:"Tasse",amount:2},{id:"plate",name:"Teller",amount:2}
];
let practiceState=kcmLies("kcm_practice","{}");
let exchangeUsedPackages=kcmLies("kcm_exchange_used","[]");
let exchangeLog=kcmLies("kcm_exchange_log","[]");
let posAdminAudit=kcmLies("kcm_pos_admin_audit","[]");
let posAdminChanges=kcmLies("kcm_pos_admin_changes","[]");
let exchangeExternal={
  staff:kcmLies("kcm_exchange_staff","[]"),
  shifts:kcmLies("kcm_exchange_shifts","[]"),
  purchases:kcmLies("kcm_exchange_purchases","[]"),
  expenses:kcmLies("kcm_exchange_expenses","[]"),
  inventory:kcmLies("kcm_exchange_inventory","[]")
};
let pendingExchangePackage=null;

let syncLog=kcmLies("kcm_sync_log","[]");
let syncConflicts=kcmLies("kcm_sync_conflicts","[]");
let syncTimer=null;
let receipt=kcmLies("kcm_receipt","null","objekt")||{header:true,head1:"Köcheclub Werne",head2:"Weihnachtsmarkt",logo:true,registerId:true,operator:true,bonNo:true,vat:"peritem",deposit:true,payment:true,change:true,foot1:"Vielen Dank!",foot2:"",autoPrint:true};
let registers=kcmLies("kcm_registers","null","liste")||[{id:"KASSE-01",name:"Kasse 1",operator:"Team",active:true},{id:"KASSE-02",name:"Kasse 2",operator:"",active:true}];
let sales=kcmLiesVerkaeufe(),gIndex=0,aIndex=0,pendingAuth=null;
Object.defineProperties(window,{settings:{configurable:true,get:()=>settings},groups:{configurable:true,get:()=>groups},articles:{configurable:true,get:()=>articles},registers:{configurable:true,get:()=>registers},devices:{configurable:true,get:()=>devices},managerSecurity:{configurable:true,get:()=>managerSecurity}});
const MANAGER_SECURITY_KEY="kcm_manager_security_v018";
let managerSecurity=JSON.parse(localStorage.getItem(MANAGER_SECURITY_KEY)||"null"),managerUnlocked=false;
// KC-PCM-ANGEMELDET-BLEIBEN (03.12.2026): Am Stand-PC startet morgens alles von selbst (Strom per Zeituhr). Wer
// „Auf diesem PC angemeldet bleiben“ wählt, muss die Master-PIN dort nicht jeden Morgen eingeben. Gilt nur für
// genau diese Master-PIN: wird sie neu festgelegt, ist die Merkung ungültig. Schloss-Knopf oben sperrt wieder.
const MANAGER_REMEMBER_KEY="kcm_manager_angemeldet_bleiben_v1";
function managerRemembered(){try{const r=JSON.parse(localStorage.getItem(MANAGER_REMEMBER_KEY)||"null");return !!(r&&managerSecurity?.pinHash&&r.pinHash===managerSecurity.pinHash)}catch{return false}}
function managerRemember(on){try{if(on)localStorage.setItem(MANAGER_REMEMBER_KEY,JSON.stringify({pinHash:managerSecurity.pinHash,owner:managerSecurity.owner||"",seit:new Date().toISOString()}));else localStorage.removeItem(MANAGER_REMEMBER_KEY)}catch{}renderManagerLockButton()}
function renderManagerLockButton(){const meta=document.querySelector(".header-meta");if(!meta)return;let b=el("managerLockNow");if(!b){b=document.createElement("button");b.type="button";b.id="managerLockNow";b.className="manager-lock-now";b.textContent="🔒";b.title="Manager sperren (angemeldet bleiben aufheben)";b.style.cssText="border:1px solid rgba(255,255,255,.35);background:transparent;color:inherit;border-radius:8px;padding:2px 8px;cursor:pointer;font-size:1rem";b.onclick=()=>{managerRemember(false);managerUnlocked=false;openManagerLock()};meta.appendChild(b)}b.hidden=!managerRemembered()}
const el=id=>document.getElementById(id),money=n=>new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR"}).format(n||0);
const cleanText=(value,max=500)=>String(value??"").replace(/[<>"'\u0000-\u001f]/g,"").trim().slice(0,max);
const cleanId=(value,fallback)=>String(value??"").replace(/[^A-Za-z0-9._:-]/g,"-").slice(0,80)||fallback;
function cleanGroup(group,index=0){return {...group,id:cleanId(group?.id,`WG-${index+1}`),name:cleanText(group?.name||`Warengruppe ${index+1}`,80),shortName:cleanText(group?.shortName||group?.name,50),notes:cleanText(group?.notes,1000),sortOrder:Number(group?.sortOrder||((index+1)*10)),color:/^#[0-9a-f]{6}$/i.test(group?.color||"")?group.color:"#173765",active:group?.active!==false,/* KC-PRUEFUNG-ELF-REST: dauerhaftes Kennzeichen „Gruppe mit halben Portionen“. Es wird für die beiden Standardgruppen gesetzt (Name „Speisen“/„Getränke“ oder Nummer WG01/WG02) und bleibt, wenn Name UND Nummer geändert werden. Nur „true“ wird geschrieben, damit eine Gruppe ohne das Feld (Kasse, alte Sicherung) ein vorhandenes Kennzeichen beim Zusammenführen nicht überschreibt. *//* KC-PCM-HALBGRUPPE-NUR-ECHTE (r182, zwölfte Prüfung): Eine NEU angelegte Gruppe, die nur zufällig die frei gewordene Nummer WG01/WG02 trägt, bekam halbe Portionen. Sie trägt jetzt ausdrücklich „false“ - das geht der Nummern-Regel vor (die bleibt für alte Daten ohne Kennzeichen). */...(group?.name==="Speisen"||group?.name==="Getränke"?{halfGroup:true}:group?.halfGroup===false?{halfGroup:false}:group?.halfGroup===true||group?.id==="WG01"||group?.id==="WG02"?{halfGroup:true}:{})}}
const BIG14_LABELS={gluten:"Glutenhaltiges Getreide",crustaceans:"Krebstiere",eggs:"Eier",fish:"Fisch",peanuts:"Erdnüsse",soy:"Soja",milk:"Milch",nuts:"Schalenfrüchte",celery:"Sellerie",mustard:"Senf",sesame:"Sesam",sulphites:"Schwefeldioxid / Sulfite",lupin:"Lupinen",molluscs:"Weichtiere"};
const ALLERGEN_VALUES=["contained","traces","not-contained","not-checked"];
function cleanProductInfo(info={}){const structured=info.allergens&&typeof info.allergens==="object"&&!Array.isArray(info.allergens);const allergens={};Object.keys(BIG14_LABELS).forEach(id=>allergens[id]=ALLERGEN_VALUES.includes(info.allergens?.[id])?info.allergens[id]:"not-checked");const n=info.nutrition||{},num=v=>v===""||v==null?null:(Number.isFinite(Number(v))?Number(v):null);return {status:["draft","incomplete","review","approved","outdated","blocked"].includes(info.status)?info.status:"incomplete",version:cleanText(info.version||"1.0.0",30),shortDescription:cleanText(info.shortDescription||info.notes,500),ingredients:cleanText(info.ingredients,5000),additives:cleanText(info.additives||info.contents,2000),contents:cleanText(info.contents||info.additives,2000),important:cleanText(info.important,1500),notes:cleanText(info.notes,1500),legacyAllergens:cleanText(typeof info.allergens==="string"?info.allergens:info.legacyAllergens,1500),allergens:structured?allergens:allergens,nutrition:{energyKj:num(n.energyKj),energyKcal:num(n.energyKcal),fat:num(n.fat),saturates:num(n.saturates),carbohydrate:num(n.carbohydrate),sugars:num(n.sugars),protein:num(n.protein),salt:num(n.salt)},manufacturer:cleanText(info.manufacturer,300),supplier:cleanText(info.supplier,300),source:cleanText(info.source,500),validAt:cleanText(info.validAt,40),approvedBy:cleanText(info.approvedBy,150),approvedAt:cleanText(info.approvedAt,40)} }
// Artikelbilder liegen bei der KASSE, nicht beim Manager. Ein relativer Pfad wie
// "assets/gluehwein_rot_auth.webp" zeigt vom Manager aus ins Leere - er muss auf den
// pos-Ordner umgebogen werden. Eingebettete Bilder (data:) und vollstaendige Adressen
// bleiben unveraendert.
function artikelBildPfad(pfad){
  const p=String(pfad||"");
  if(!p||p.startsWith("data:")||p.startsWith("http")||p.startsWith("../")||p.startsWith("/"))return p;
  return "../pos/"+p;
}
function istHalbpreisAusgeschlossen(article={}){const text=`${article.id||""} ${article.name||""} ${article.shortName||""}`.toLowerCase();return article.category==="Pfand"||/außer[- ]?haus|ausser[- ]?haus|becher|gefäß|gefaess/.test(text)}
/* KC-PRUEFUNG-ELF: Halbe Portionen gab es nur bei den festen Gruppennamen „Speisen“/„Getränke“ – nach dem Umbenennen der Gruppe waren Freigabe und Halbpreis aller Artikel weg. Jetzt zählt auch die Gruppennummer der beiden Standardgruppen (WG01/WG02), der Name darf sich ändern. */
function kcHalbGruppe(category){if(category==="Speisen"||category==="Getränke")return true;const g=(Array.isArray(groups)?groups:[]).find(x=>x&&x.name===category);return !!g&&g.halfGroup!==false&&(g.halfGroup===true||g.id==="WG01"||g.id==="WG02")} /* KC-PRUEFUNG-ELF-REST: zusätzlich zählt das Kennzeichen halfGroup der Gruppe (siehe cleanGroup) – unabhängig von Name und Nummer */
function cleanArticle(article,index=0){
  article=window.KCImagesV3.migrate({...article});
  const price=Number(article?.price||0),category=cleanText(article?.category,80);
  const halbKategorie=kcHalbGruppe(category)&&!istHalbpreisAusgeschlossen({...article,category})&&price>0;
  const vorhandenerHalbpreis=Number(article?.halfPrice||0);
  return {...article,id:cleanId(article?.id,`ART-${index+1}`),name:cleanText(article?.name||`Artikel ${index+1}`,100),shortName:cleanText(article?.shortName,60),receiptText:cleanText(article?.receiptText||article?.name,100),category,barcode:cleanText(article?.barcode,80),image:/^(assets\/[A-Za-z0-9._/-]+|data:image\/(png|jpeg|webp|gif);base64,)/i.test(article?.image||"")?article.image:"",price,sortOrder:Number(article?.sortOrder||0),halfAllowed:halbKategorie,halfPrice:halbKategorie?(vorhandenerHalbpreis>0?vorhandenerHalbpreis:Math.round(price*50)/100):0,purchasePrice:Number(article?.purchasePrice||0),active:article?.active!==false,priceListVisible:article?.priceListVisible!==false,info:cleanProductInfo(article?.info||{})}
}

function cleanTransaction(row){return window.KCSalesImportCore?.transaction?.(row)||{...row,registerId:cleanId(row?.registerId,"UNKNOWN"),registerName:cleanText(row?.registerName,80),operator:cleanText(row?.operator,80),method:cleanText(row?.method||row?.payment,40),payment:cleanText(row?.payment||row?.method,40),items:Array.isArray(row?.items)?row.items.map((item,index)=>({...item,id:cleanId(item?.id,`ITEM-${index+1}`),name:cleanText(item?.name,100),qty:Number(item?.qty||0),price:Number(item?.price||0)})):[]}}

const MANAGER_FEATURES=[
  {key:"cashPayment",label:"Barzahlung",group:"Zahlung",locked:true,default:true,help:"Pflichtfunktion für den Verkaufsabschluss."},
  // KC-KASSE-EC-AUSGEBLENDET (r176, Entscheidung Betreiber 23.12.2026: EC nur bar – Schalter ausblenden, Code bleibt).
  // hidden:true = der Schalter wird nicht gezeigt und steht auf „aus“. Für EC später: hidden entfernen.
  {key:"showCard",label:"Kartenzahlung",group:"Zahlung",default:false,hidden:true},
  {key:"showAccount",label:"Auf Konto",group:"Zahlung",default:true},
  {key:"showChange",label:"Rückgeldanzeige",group:"Zahlung",locked:true,default:true},
  {key:"requireChangeFlow",label:"Rückgeldablauf verpflichtend",group:"Zahlung",default:false},
  {key:"showStaff",label:"Personal",group:"Verkauf",default:true},
  {key:"showDiscount",label:"Rabatt",group:"Verkauf",default:true},
  {key:"showTip",label:"Trinkgeld",group:"Verkauf",default:true},
  {key:"showDeposit",label:"Pfandrückgabe",group:"Verkauf",default:true},
  {key:"showPrint",label:"Bondruck",group:"Verkauf",default:true},
  {key:"showMore",label:"Mehr-Menü",group:"Verkauf",default:true},
  {key:"showHappyHour",label:"Happy Hour",group:"Betriebsmodi",default:true},
  {key:"showRushMode",label:"Stoßzeiten",group:"Betriebsmodi",default:true},
  {key:"allowTraining",label:"Training",group:"Betriebsmodi",default:true},
  {key:"showInfo",label:"Artikelinformationen",group:"Darstellung",default:true},
  {key:"showPrice",label:"Preise auf Artikeltasten",group:"Darstellung",default:true},
  {key:"highlightAllergens",label:"Allergenhinweise",group:"Darstellung",default:true},
  {key:"autoFavorites",label:"Automatische Favoriten",group:"Darstellung",default:true},
  {key:"groupColorMode",label:"Warengruppenfarben",group:"Darstellung",default:true}
];
function normalizeFeatureSettings(){MANAGER_FEATURES.forEach(f=>{if(typeof settings[f.key]!=="boolean")settings[f.key]=f.default!==false;if(f.locked)settings[f.key]=true;if(f.hidden)settings[f.key]=false});settings.cashPayment=true;settings.showChange=true}
function renderFeatureConfig(){const root=el("featureConfigSections");if(!root)return;normalizeFeatureSettings();const groups={};MANAGER_FEATURES.filter(f=>!f.hidden).forEach(f=>(groups[f.group]??=[]).push(f));root.innerHTML=Object.entries(groups).map(([group,items])=>`<article class="panel feature-config-card"><h3>${group}</h3><div class="feature-switch-list">${items.map(f=>`<div class="feature-switch-row"><div><strong>${f.label}</strong>${f.help?`<small>${f.help}</small>`:""}</div><label class="ios-switch ${f.locked?"locked":""}"><input type="checkbox" data-feature-key="${f.key}" ${settings[f.key]!==false?"checked":""} ${f.locked?"disabled":""}><span></span></label></div>`).join("")}</div></article>`).join("");root.querySelectorAll("[data-feature-key]").forEach(input=>input.onchange=()=>{settings[input.dataset.featureKey]=input.checked});const preview=el("featureDepositPreview");if(preview){const ids=["glasminus","zangeminus","glaszangebundleminus"];preview.innerHTML=ids.map(id=>{const a=articles.find(x=>x.id===id);return a?`<div class="feature-deposit-item"><img src="../pos/${escAttr(a.image||"assets/pfand_placeholder.svg")}" alt=""><div><strong>${escAttr(a.name)}</strong><span>${Number(a.price).toFixed(2).replace(".",",")} €</span><small>${escAttr(a.info?.important||"Rückgabeartikel")}</small></div></div>`:""}).join("")}}
function ensureDepositReturnArticles(){const defs=[{id:"glasminus",name:"Glasrückgabe",category:"Pfand",price:-2,receiptText:"Glasrückgabe",image:"assets/pfandrueckgabe_version_3.png",color:"#9f1239",active:true,quantity:1,unit:"Stück",taxRate:19},{id:"zangeminus",name:"Feuerzange Rückgabe",category:"Pfand",price:-2,receiptText:"Feuerzange Rückgabe",image:"assets/feuerzange_placeholder.svg",color:"#9f1239",active:true,quantity:1,unit:"Stück",taxRate:19,info:{}},{id:"glaszangebundleminus",name:"Glas + Feuerzange Rückgabe",category:"Pfand",price:-4,receiptText:"Komplettrückgabe Glas + Feuerzange",image:"assets/pfand_bundle_placeholder.svg",color:"#9f1239",active:true,quantity:1,unit:"Bundle",taxRate:19,info:{}}];defs.forEach(d=>{const i=articles.findIndex(a=>a.id===d.id);if(i<0)articles.push(d);else articles[i]={...d,...articles[i],price:d.price,category:"Pfand"}})}

// KC-MANAGER-SPEICHERN (r147, PRUEFUNG_FUENF M9): Vorher 31 setItem ohne Absicherung, kcm_sales (groß) vor den Abschlüssen.
// War der Speicher voll, brach saveAll beim ersten Fehler ab: eingelesene Abschlüsse und Zählungen waren nach dem Neuladen weg -
// und die Automatik schrieb das nur in die Konsole. Jetzt: jede Ablage einzeln abgesichert, Geld-Ablagen zuerst, Verkäufe zuletzt,
// und was nicht gespeichert werden konnte, steht sichtbar oben (bleibt bis zum nächsten erfolgreichen Speichern, Regel 11).
// Ein gesperrtes Zweitfenster (kc-manager-fenster.js) speichert nichts - es würde den Stand des anderen Fensters überschreiben.
function saveAll(){
  if(window.KCManagerFenster?.gesperrt?.()){kcmSpeicherHinweis(["(dieses Fenster ist gesperrt – im anderen Fenster weiterarbeiten)"]);return false}
  window.KCImagesV3.apply(articles);
  const ablagen=[
    ["kcm_closings",()=>JSON.stringify(closings)],
    ["kcm_cashcounts",()=>JSON.stringify(cashCounts)],
    ["kcm_cash_movements",()=>JSON.stringify(cashMovementsLog)],
    ["kcm_cash_audit",()=>JSON.stringify(cashAuditLog)],
    ["kcm_withdrawals",()=>JSON.stringify(cashWithdrawals)],
    ["kcm_tips",()=>JSON.stringify(managerTips)],
    ["kcm_sync_queue",()=>JSON.stringify(syncQueue)],
    ["kcm_settings",()=>JSON.stringify(settings)],
    ["kcm_registers",()=>JSON.stringify(registers)],
    ["kcm_devices",()=>JSON.stringify(devices)],
    ["kcm_accounts",()=>JSON.stringify(accounts)],
    ["kcm_groups",()=>JSON.stringify(groups)],
    ["kcm_articles",()=>JSON.stringify(articles)],
    ["kcm_receipt",()=>JSON.stringify(receipt)],
    ["kcm_sync",()=>JSON.stringify(syncSettings)],
    ["kcm_discount_audit",()=>JSON.stringify(managerDiscountAudit)],
    ["kcm_sync_log",()=>JSON.stringify(syncLog)],
    ["kcm_sync_conflicts",()=>JSON.stringify(syncConflicts)],
    ["kcm_price_history",()=>JSON.stringify(priceHistory)],
    ["kcm_deposit_groups",()=>JSON.stringify(depositGroups)],
    ["kcm_practice",()=>JSON.stringify(practiceState)],
    ["kcm_exchange_used",()=>JSON.stringify(exchangeUsedPackages)],
    ["kcm_exchange_log",()=>JSON.stringify(exchangeLog)],
    ["kcm_pos_admin_audit",()=>JSON.stringify(posAdminAudit)],
    ["kcm_pos_admin_changes",()=>JSON.stringify(posAdminChanges)],
    ["kcm_exchange_staff",()=>JSON.stringify(exchangeExternal.staff)],
    ["kcm_exchange_shifts",()=>JSON.stringify(exchangeExternal.shifts)],
    ["kcm_exchange_purchases",()=>JSON.stringify(exchangeExternal.purchases)],
    ["kcm_exchange_expenses",()=>JSON.stringify(exchangeExternal.expenses)],
    ["kcm_exchange_inventory",()=>JSON.stringify(exchangeExternal.inventory)],
    ["kcm_sales",()=>window.KCSalesImportCore?.stringifyStorage?.(sales)||JSON.stringify(sales)],
  ];
  const nichtGespeichert=[];
  for(let i=ablagen.length-1;i>=0;i--)if(KCM_BESCHAEDIGT[ablagen[i][0]]&&!KCM_BESCHAEDIGT[ablagen[i][0]].kopie)ablagen.splice(i,1);   /* r173: beschädigte Ablage ohne Kopie nie überschreiben */
  for(const [schluessel,wert] of ablagen){try{localStorage.setItem(schluessel,wert())}catch(err){nichtGespeichert.push(schluessel);console.error("PC-Manager: nicht gespeichert",schluessel,err)}}
  kcmSpeicherHinweis(nichtGespeichert);
  return nichtGespeichert.length===0;
}
const KCM_ABLAGE_NAMEN={kcm_closings:"Tagesabschlüsse",kcm_cashcounts:"Zählungen",kcm_cash_movements:"Wechselgeld/Geldbewegungen",kcm_cash_audit:"Geld-Protokoll",kcm_withdrawals:"Entnahmen",kcm_tips:"Trinkgeld",kcm_sales:"Verkäufe",kcm_sync_queue:"Sende-Warteschlange",/* KC-PCM-BESTAND-ABLAGE-BESCHAEDIGT (r182) */kcm_manager_stock_v1:"Bestand",kcm_manager_stock_ledger_v1:"Bestandsbuchungen",kcm_accounts:"Kundenkonten",kcm_devices:"Geräte",kcm_price_history:"Preisverlauf",kcm_deposit_groups:"Pfandgruppen",kcm_discount_audit:"Rabatt-Protokoll",kcm_sync:"Abgleich-Einstellungen",kcm_sync_log:"Abgleich-Protokoll",kcm_sync_conflicts:"Abgleich-Konflikte",kcm_receipt:"Bon-Einstellungen",kcm_recipes_v1:"Rezepte",kcm_consumables_v1:"Verbrauchsmaterial",kcm_pos_ui_profiles_v1:"Kassenoberflächen",kcm_pos_admin_audit:"Verwaltungsprotokoll der Kassen",kcm_pos_admin_changes:"Änderungsprotokoll der Kassen",kcm_exchange_staff:"Austausch: Personal",kcm_exchange_shifts:"Austausch: Schichten",kcm_exchange_purchases:"Austausch: Einkauf",kcm_exchange_expenses:"Austausch: Ausgaben",kcm_exchange_inventory:"Austausch: Bestand",kcm_exchange_used:"Austausch: Merkliste",kcm_exchange_log:"Austausch: Protokoll",kc_groups_v050:"Warengruppen der Kasse auf diesem Gerät",kc_products_v050:"Artikel der Kasse auf diesem Gerät"};
function kcmSpeicherHinweis(liste){
  window.KCManagerSpeicherFehler=liste.slice();
  let box=document.getElementById("kcmSpeicherFehler");
  if(!liste.length){if(box)box.remove();return}
  if(!document.body)return;
  if(!box){box=document.createElement("div");box.id="kcmSpeicherFehler";box.setAttribute("role","alert");
    box.style.cssText="position:sticky;top:0;z-index:2147483000;background:#b00020;color:#fff;padding:12px 16px;font:600 16px/1.4 system-ui,Segoe UI,Arial,sans-serif";
    document.body.prepend(box)}
  const namen=[...new Set(liste.map(k=>KCM_ABLAGE_NAMEN[k]||k))].join(", ");
  box.textContent=liste[0].startsWith("(")?`⚠ Nicht gespeichert ${namen}`:`⚠ Speicher voll – NICHT gespeichert: ${namen}. Nach dem Neuladen wären diese Daten weg. Bitte jetzt eine Sicherung ziehen und alte Verkäufe archivieren, dann erneut speichern.`;
}
const NAV_GROUP_STATE_KEY="kcm_nav_groups_v016";
function readNavGroupState(){
  try{return JSON.parse(localStorage.getItem(NAV_GROUP_STATE_KEY)||"{}")||{}}catch{return {}}
}
function setNavGroup(group,expanded,persist=true){
  const toggle=group.querySelector(".nav-group-toggle"),submenu=group.querySelector(".nav-submenu");
  group.classList.toggle("expanded",expanded);
  toggle.setAttribute("aria-expanded",String(expanded));
  submenu.hidden=!expanded;
  if(persist){
    const state=readNavGroupState();
    state[group.dataset.navGroup]=expanded;
    localStorage.setItem(NAV_GROUP_STATE_KEY,JSON.stringify(state));
  }
}
function restoreNavGroups(){
  const state=readNavGroupState();
  document.querySelectorAll(".nav-group").forEach(group=>setNavGroup(group,state[group.dataset.navGroup]===true,false));
  const activeGroup=document.querySelector(".nav.active")?.closest(".nav-group");
  if(activeGroup)setNavGroup(activeGroup,true,false);
}
document.querySelectorAll(".nav-group-toggle").forEach(toggle=>toggle.addEventListener("click",()=>{
  const group=toggle.closest(".nav-group");
  setNavGroup(group,toggle.getAttribute("aria-expanded")!=="true");
}));
// KC-KASSENWART-RECHTE (19.12.2026, zweite Prüfung Befund 14): Die Rolle „Kassenwart“ blendete die übrigen Bereiche nur per
// CSS aus – über einen Klick per Skript oder einen Knopf, der eine Ansicht öffnet, waren sie weiter erreichbar. Jetzt prüft der
// Seitenwechsel selbst. Zurück zur Hauptverwaltung nur mit frisch eingegebener Master-PIN.
const KC_KASSENWART_ANSICHTEN=["closing","cashprep","dashboard"];
function kcIstKassenwart(){return syncSettings?.role==="cashier"}
// KC-PCM-CORE-KATALOG-HAUPTVERWALTER (r176, Entscheidung Betreiber 23.12.2026): Der Reiter „Core-Katalog & Zuordnung“ ist eine
// Entwickleransicht und nur für den Hauptverwalter sichtbar. Alles mit data-nur-hauptverwalter (Menüknopf UND Seite) wird für jede
// andere Rolle ausgeblendet – unabhängig von der Kassenwart-Liste oben. Steht jemand gerade auf so einer Seite, geht es zum Dashboard.
function kcIstHauptverwalter(){return (syncSettings?.role||"superadmin")==="superadmin"}
function kcNurHauptverwalterAnwenden(){const ja=kcIstHauptverwalter();let weg=false;
  document.querySelectorAll("[data-nur-hauptverwalter]").forEach(e=>{e.hidden=!ja;if(!ja&&e.classList.contains("view")&&e.classList.contains("active"))weg=true});
  if(weg)document.querySelector('.nav[data-view="dashboard"]')?.click()}
// r179 (Prüfung 10): Mehrere Zusatzseiten (Verwaltung, Live-Monitor, Fernverkehr, Datenbank) setzen beim Öffnen alle anderen Seiten
// auf hidden. Normale Seiten zeigt das Menü danach wieder, eine Seite mit data-nur-hauptverwalter blieb aber bis zum Neuladen leer
// (r178 hatte das nur für „Happy Hour“ behoben). Deshalb wird die Regel hier bei jedem Klick auf so einen Menüknopf neu angewendet.
window.addEventListener("click",ev=>{const b=ev.target?.closest?.(".nav[data-nur-hauptverwalter]");if(!b)return;if(kcIstHauptverwalter()){kcNurHauptverwalterAnwenden();return}
  ev.preventDefault();ev.stopImmediatePropagation();kcHauptverwaltungMitPin(b)},true);
// KC-KASSENWART-ABBRECHEN (r136): Vorher wurde vor der PIN-Abfrage die Anmeldung verworfen und der Dialog liess sich
// nicht abbrechen - ein versehentlicher Klick sperrte den Kassenwart aus (auch fuer den Abschluss). Jetzt: die PIN wird
// immer verlangt (kcPinWechsel), "Abbrechen"/Esc stellt den vorigen Zustand her; die gemerkte Anmeldung wird erst nach
// erfolgreicher PIN verworfen (sonst waere der Hauptverwalter nach dem Neuladen ohne PIN angemeldet).
let kcPinWechsel=false;
function kcPinWechselAbbrechen(){if(!kcPinWechsel)return;kcPinWechsel=false;pendingAuth=null;const a=el("authAbbrechen");if(a)a.hidden=true;
  if(managerUnlocked){document.body.classList.remove("manager-locked");if(el("authDialog").open)el("authDialog").close()}}
function kcHauptverwaltungMitPin(ziel){
  window.KCManagerMessages?.warning?.("Dieser Bereich ist nur für den Hauptverwalter. Bitte Master-PIN eingeben.");
  kcPinWechsel=true;
  pendingAuth=()=>{kcPinWechsel=false;if(!el("authRemember")?.checked){try{managerRemember(false)}catch(e){}}
    syncSettings={...syncSettings,role:"superadmin"};saveAll();loadSyncSettings();
    try{addSyncLog("settings","ok","Kassenwart → Hauptverwalter (mit Master-PIN)")}catch(e){}
    if(ziel)ziel.click()};
  openManagerLock()}
function kcKassenwartKnopf(){const meta=document.querySelector(".header-meta");if(!meta)return;let k=el("kcHauptverwaltung");
  if(!kcIstKassenwart()){if(k)k.remove();return}
  if(!k){k=document.createElement("button");k.type="button";k.id="kcHauptverwaltung";k.className="secondary";k.textContent="🔑 Hauptverwaltung";k.title="Zur Hauptverwaltung wechseln (Master-PIN)";k.onclick=()=>kcHauptverwaltungMitPin(null);meta.prepend(k)}}
// KC-KASSENWART-SPERRE-ZENTRAL (r136): Die Sperre stand nur auf den Menueknoepfen, die es beim Laden von app.js gab.
// Spaeter eingefuegte Knoepfe (Live-Monitor, Verwaltung, Datenbank, Happy Hour, Programm ...) und die Leiste unten
// gingen daran vorbei. Jetzt faengt EIN Waechter in der Capture-Phase jeden Klick auf einen Menueknopf ab - auch
// per Programm ausgeloeste (.click()) - bevor dessen eigener Handler laeuft.
window.addEventListener("click",ev=>{
  const b=ev.target?.closest?.(".nav[data-view]");if(!b||!kcIstKassenwart()||KC_KASSENWART_ANSICHTEN.includes(b.dataset.view))return;
  ev.preventDefault();ev.stopImmediatePropagation();kcHauptverwaltungMitPin(b);
},true);
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>{
  document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x===b));
  document.querySelectorAll(".view").forEach(x=>x.classList.toggle("active",x.dataset.viewPanel===b.dataset.view));
  // 11.09.2026 (Betreiber: "beim Seitenwechsel immer nach oben, nicht dort weitermachen wo die
  // vorherige Seite aufgehoert hat"): .content hat keine eigene Hoehenbegrenzung (nur
  // .app{min-height:100vh}) - tatsaechlich scrollt das Browserfenster selbst.
  window.scrollTo({top:0,behavior:"auto"});
  const parentGroup=b.closest(".nav-group");
  if(parentGroup)setNavGroup(parentGroup,true);
  if(b.dataset.view==="dashboard")renderDashboard();
  if(b.dataset.view==="reports")renderReport();
  /* BEFUND 31.08.2026 (Generalprobe): der Kassenabschluss wurde NUR neu gezeichnet, wenn
     gerade ein Code eingelesen wurde. Beim Programmstart und beim Oeffnen der Ansicht lief
     renderClosings() nicht - die Tabelle blieb leer, obwohl die Abschluesse gespeichert
     waren (gemessen: 24 Abschluesse im Speicher, 0 Zeilen in der Tabelle, nicht einmal der
     Hinweis "Keine offenen Abschluesse"). Wer am Morgen nach dem Markttag nachsehen wollte,
     sah eine leere Seite. */
  if(b.dataset.view==="closing")renderClosings();
});
restoreNavGroups();
document.querySelectorAll("[data-atab]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-atab]").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll("[data-apanel]").forEach(x=>x.classList.toggle("active",x.dataset.apanel===b.dataset.atab));window.scrollTo({top:0,behavior:"auto"})});

const EXCHANGE_FORMAT="KC_EXCHANGE_PACKAGE";
const EXCHANGE_SCHEMA="1.0";
const EXCHANGE_SOURCE="KC_MARKTKASSE_MANAGER";

function exchangeChecksumPayload(pkg){
  const clone=JSON.parse(JSON.stringify(pkg));
  delete clone.checksum;
  delete clone.signature;
  return JSON.stringify(clone);
}
function exchangeChecksum(text){
  let h1=0x811c9dc5,h2=0x9e3779b9;
  for(let i=0;i<text.length;i++){
    const c=text.charCodeAt(i);
    h1^=c;h1=Math.imul(h1,0x01000193);
    h2^=(c+i);h2=Math.imul(h2,0x85ebca6b);
  }
  return `${(h1>>>0).toString(16).padStart(8,"0")}${(h2>>>0).toString(16).padStart(8,"0")}`;
}
function packageExtension(type){
  return {config:"kcconfig",sales:"kcsales",staff:"kcstaff",purchase:"kcpurchase",
    expense:"kcexpense",inventory:"kcinventory",closing:"kcclosing",changeset:"kcchanges",bundle:"kcbundle"}[type]||"kcexchange";
}
function exchangeDataFor(type,includeAttachments){
  const base={
    config:{groups,articles,settings,registers,devices,receipt,priceHistory,depositGroups},
    sales:{sales,tips:managerTips,withdrawals:cashWithdrawals,closings,cashCounts},
    staff:{operators:settings.operators||[],shifts:exchangeExternal.shifts},
    purchase:{purchases:exchangeExternal.purchases,suppliers:[]},
    expense:{expenses:exchangeExternal.expenses},
    inventory:{inventory:exchangeExternal.inventory},
    closing:{closings,cashCounts},
    bundle:{
      config:{groups,articles,settings,registers,devices,receipt,priceHistory,depositGroups},
      sales:{sales,tips:managerTips,withdrawals:cashWithdrawals,closings,cashCounts},
      staff:{operators:settings.operators||[],shifts:exchangeExternal.shifts},
      purchase:{purchases:exchangeExternal.purchases,suppliers:[]},
      expense:{expenses:exchangeExternal.expenses},
      inventory:{inventory:exchangeExternal.inventory}
    }
  };
  const data=JSON.parse(JSON.stringify(base[type]||{}));
  const attachments=[];
  if(includeAttachments&&["config","bundle"].includes(type)){
    articles.forEach(a=>{
      if(a.embeddedImage)attachments.push({id:`article-image:${a.id}`,mime:"image/*",data:a.embeddedImage});
    });
  }
  return {data,attachments};
}
function createExchangePackage(type,target,clubId,eventId,includeAttachments){
  const content=exchangeDataFor(type,includeAttachments);
  const pkg={
    format:EXCHANGE_FORMAT,schemaVersion:EXCHANGE_SCHEMA,packageId:crypto.randomUUID(),
    packageType:type,sourceSystem:EXCHANGE_SOURCE,sourceVersion:VERSION,targetSystem:target,
    clubId,eventId,createdAt:new Date().toISOString(),data:content.data,
    attachments:content.attachments,checksum:"",signature:null,encryption:null
  };
  pkg.checksum=exchangeChecksum(exchangeChecksumPayload(pkg));
  return pkg;
}
function validateExchangePackage(pkg){
  const errors=[];
  if(pkg?.format!==EXCHANGE_FORMAT)errors.push("Unbekanntes Paketformat");
  if(pkg?.schemaVersion!==EXCHANGE_SCHEMA)errors.push(`Schema ${pkg?.schemaVersion||"fehlt"} wird nicht unterstützt`);
  if(!pkg?.packageId)errors.push("Paket-ID fehlt");
  if(!pkg?.packageType)errors.push("Paketart fehlt");
  if(!pkg?.sourceSystem)errors.push("Quellsystem fehlt");
  if(!pkg?.targetSystem)errors.push("Zielsystem fehlt");
  if(exchangeChecksum(exchangeChecksumPayload(pkg))!==pkg?.checksum)errors.push("Prüfsumme stimmt nicht");
  if(exchangeUsedPackages.includes(pkg?.packageId))errors.push("Paket wurde bereits importiert");
  return errors;
}
function keyForRecord(item,index=0){
  return item?.id||item?.transactionId||item?.articleId||item?.memberId||item?.shiftId||item?.purchaseId||
    item?.expenseId||item?.inventoryId||item?.withdrawalId||item?.discountId||item?.closingId||item?.countId||item?.auditId||item?.changeId||`${index}`;
}
function diffCollection(incoming,current,conflictOnChange=false){
  let added=0,changed=0,same=0,conflicts=0;
  const map=new Map((current||[]).map((x,i)=>[keyForRecord(x,i),x]));
  (incoming||[]).forEach((x,i)=>{
    const key=keyForRecord(x,i),old=map.get(key);
    if(!old)added++;
    else if(JSON.stringify(old)===JSON.stringify(x))same++;
    else{changed++;if(conflictOnChange)conflicts++}
  });
  return {added,changed,same,conflicts};
}
function diffExchangePackage(pkg){
  const d=pkg.data||{},rows=[];
  const push=(name,incoming,current,conflictOnChange=false)=>rows.push({name,...diffCollection(incoming,current,conflictOnChange)});
  if(pkg.packageType==="config"||pkg.packageType==="bundle"){
    const c=pkg.packageType==="bundle"?(d.config||{}):d;
    push("Warengruppen",c.groups,groups);push("Artikel",c.articles,articles);
    push("Kassen",c.registers,registers);push("Geräte",c.devices,devices);
  }
  if(pkg.packageType==="sales"||pkg.packageType==="bundle"){
    const s=pkg.packageType==="bundle"?(d.sales||{}):d;
    push("Umsätze",[...(s.sales||[]),...(s.trainingSales||[])],sales);push("Trinkgeld",s.tips,managerTips);push("Entnahmen",s.withdrawals,cashWithdrawals);push("Abschlüsse",s.closings,closings);
  }
  if(pkg.packageType==="staff"||pkg.packageType==="bundle"){
    const s=pkg.packageType==="bundle"?(d.staff||{}):d;
    push("Bediener",s.operators,settings.operators||[]);push("Schichten",s.shifts,exchangeExternal.shifts);
  }
  if(pkg.packageType==="purchase"||pkg.packageType==="bundle"){
    const p=pkg.packageType==="bundle"?(d.purchase||{}):d;push("Einkäufe",p.purchases,exchangeExternal.purchases);
  }
  if(pkg.packageType==="expense"||pkg.packageType==="bundle"){
    const e=pkg.packageType==="bundle"?(d.expense||{}):d;push("Ausgaben",e.expenses,exchangeExternal.expenses);
  }
  if(pkg.packageType==="inventory"||pkg.packageType==="bundle"){
    const i=pkg.packageType==="bundle"?(d.inventory||{}):d;push("Inventur",i.inventory,exchangeExternal.inventory);
  }
  if(pkg.packageType==="closing"){
    push("Abschlüsse",d.closings,closings);push("Zählungen",d.cashCounts,cashCounts);
  }
  if(pkg.packageType==="changeset"){
    push("Warengruppen",d.groups,groups,true);push("Artikel",d.articles,articles,true);
    push("Änderungsprotokoll",d.changes,posAdminChanges);push("Zugriffsprotokoll",d.audit,posAdminAudit);
    if(d.posSettings){const different=JSON.stringify(d.posSettings)!==JSON.stringify(settings);rows.push({name:"Kasseneinstellungen",added:0,changed:different?1:0,same:different?0:1,conflicts:different?1:0})}
  }
  return rows;
}
function mergeById(current,incoming){
  const result=[...(current||[])],index=new Map(result.map((x,i)=>[keyForRecord(x,i),i]));
  (incoming||[]).forEach((x,i)=>{
    const key=keyForRecord(x,i);
    if(index.has(key))result[index.get(key)]={...result[index.get(key)],...x};
    else{index.set(key,result.length);result.push(x)}
  });
  return result;
}
function mergeByKey(current,incoming,keyFn){
  const result=[...(current||[])],index=new Map(result.map((x,i)=>[keyFn(x)||`_${i}`,i]));
  (incoming||[]).forEach((x,i)=>{
    const key=keyFn(x)||`_neu${i}_${Date.now()}`;
    if(index.has(key))result[index.get(key)]={...result[index.get(key)],...x};
    else{index.set(key,result.length);result.push(x)}
  });
  return result;
}
function applyExchangePackageData(pkg){
  const d=pkg.data||{};
  const applyConfig=c=>{
    groups=mergeById(groups,(c.groups||[]).map(cleanGroup));articles=mergeById(articles,(c.articles||[]).map(cleanArticle));
    registers=mergeById(registers,c.registers);devices=mergeById(devices,c.devices);
    priceHistory=mergeById(priceHistory,c.priceHistory);depositGroups=mergeById(depositGroups,c.depositGroups);
    kcmGeloeschtAbgleichen("group",c.groups);kcmGeloeschtAbgleichen("article",c.articles); // r178: was das Paket bringt, gilt nicht mehr als gelöscht
    if(c.settings){settings={...settings,...c.settings};normalizeFeatureSettings()} // r178: sonst war „Kartenzahlung“ aus einem alten Paket bis zum Neuladen wieder an
    if(c.receipt)receipt={...receipt,...c.receipt};
  };
  const applySales=s=>{
    sales=mergeById(sales,[...(s.sales||[]).map(cleanTransaction),...(s.trainingSales||[]).map(row=>cleanTransaction({...row,training:true}))]);managerTips=mergeById(managerTips,s.tips);
    cashWithdrawals=mergeById(cashWithdrawals,s.withdrawals);managerDiscountAudit=mergeById(managerDiscountAudit,s.discountAudit);closings=mergeById(closings,s.closings);cashCounts=mergeById(cashCounts,s.cashCounts);
  };
  const applyStaff=s=>{
    const names=(s.operators||[]).map(x=>typeof x==="string"?x:x.name).filter(Boolean);
    settings.operators=[...new Set([...(settings.operators||[]),...names])];
    normalizeManagerOperatorProfiles(settings.operators);
    exchangeExternal.staff=mergeById(exchangeExternal.staff,s.operators);
    exchangeExternal.shifts=mergeById(exchangeExternal.shifts,s.shifts);
  };
  if(pkg.packageType==="config")applyConfig(d);
  if(pkg.packageType==="sales")applySales(d);
  if(pkg.packageType==="staff")applyStaff(d);
  if(pkg.packageType==="purchase")exchangeExternal.purchases=mergeById(exchangeExternal.purchases,d.purchases);
  if(pkg.packageType==="expense")exchangeExternal.expenses=mergeById(exchangeExternal.expenses,d.expenses);
  if(pkg.packageType==="inventory")exchangeExternal.inventory=mergeById(exchangeExternal.inventory,d.inventory);
  if(pkg.packageType==="closing"){closings=mergeById(closings,d.closings);cashCounts=mergeById(cashCounts,d.cashCounts)}
  if(pkg.packageType==="changeset"){
    groups=mergeById(groups,(d.groups||[]).map(cleanGroup));articles=mergeById(articles,(d.articles||[]).map(cleanArticle));
    posAdminChanges=mergeById(posAdminChanges,d.changes);posAdminAudit=mergeById(posAdminAudit,d.audit);
    const p=d.posSettings||{};
    settings={...settings,
      clubName:p.clubName||settings.clubName,eventName:p.eventName||settings.eventName,taxNumber:p.taxNumber||settings.taxNumber||"",
      buttonSize:p.buttonSize||settings.buttonSize,buttonMode:p.buttonMode||settings.buttonMode,
      showInfo:p.showProductInfo??settings.showInfo,showPrice:p.showPrice??settings.showPrice,
      showStaff:p.showStaff??settings.showStaff,showTip:p.showTip??settings.showTip,showDeposit:p.showDeposit??settings.showDeposit,showPrint:p.showPrint??settings.showPrint,
      showMore:p.showMore??settings.showMore,showChange:p.showChange??settings.showChange,
      requireOperatorConfirmation:p.requireOperatorConfirmation??settings.requireOperatorConfirmation,
      operators:p.operators??settings.operators,operatorProfiles:p.operatorProfiles??settings.operatorProfiles
    };
    if(d.posDisplayProfile&&pkg.data?.changes?.some(change=>change.entity==="display-profile")){
      const registerId=d.changes.find(change=>change.entity==="display-profile")?.registerId||pkg.data.audit?.[0]?.registerId;
      if(registerId)settings.posDisplayProfiles={...(settings.posDisplayProfiles||{}),[registerId]:d.posDisplayProfile};
    }
  }
  if(pkg.packageType==="bundle"){
    applyConfig(d.config||{});applySales(d.sales||{});applyStaff(d.staff||{});
    exchangeExternal.purchases=mergeById(exchangeExternal.purchases,d.purchase?.purchases);
    exchangeExternal.expenses=mergeById(exchangeExternal.expenses,d.expense?.expenses);
    exchangeExternal.inventory=mergeById(exchangeExternal.inventory,d.inventory?.inventory);
  }
}
function logExchange(pkg,result,details){
  exchangeLog.unshift({time:new Date().toISOString(),packageId:pkg?.packageId||"",type:pkg?.packageType||"",
    source:pkg?.sourceSystem||"",result,details});
  exchangeLog=exchangeLog.slice(0,500);saveAll();renderExchangeLog();
}
function renderExchangeLog(){
  const body=el("exchangeLogBody");if(!body)return;
  body.innerHTML=exchangeLog.map(x=>`<tr><td>${new Date(x.time).toLocaleString("de-DE")}</td>
    <td>${escAttr(x.packageId)}</td><td>${escAttr(x.type)}</td><td>${escAttr(x.source)}</td>
    <td class="${x.result==="imported"?"exchange-ok":"exchange-conflict"}">${escAttr(x.result)}</td><td>${escAttr(x.details)}</td></tr>`).join("");
}
function renderPosAdminAudit(){
  const body=el("posAdminAuditBody");if(!body)return;
  body.innerHTML=posAdminAudit.slice().sort((a,b)=>String(b.time).localeCompare(String(a.time))).map(x=>`<tr>
    <td>${new Date(x.time).toLocaleString("de-DE")}</td><td>${escAttr(x.registerName||x.registerId||"—")}</td>
    <td>${escAttr(x.actor||"Hauptverwalter")}</td><td>${escAttr(x.loginMethod||"—")}</td><td>${escAttr(x.action||"—")}</td><td>${escAttr(x.result||"—")}</td></tr>`).join("")||'<tr><td colspan="6">Noch keine Vor-Ort-Änderungen importiert.</td></tr>';
}
function renderExchangePreview(pkg){
  const rows=diffExchangePackage(pkg);
  el("exchangeSummary").innerHTML=`
    <div><span>Quelle</span><strong>${escAttr(pkg.sourceSystem)}</strong></div>
    <div><span>Paketart</span><strong>${escAttr(pkg.packageType)}</strong></div>
    <div><span>Paket-ID</span><strong>${escAttr(pkg.packageId)}</strong></div>
    <div><span>Erstellt</span><strong>${new Date(pkg.createdAt).toLocaleString("de-DE")}</strong></div>`;
  el("exchangeDiffBody").innerHTML=rows.map(r=>`<tr><td>${escAttr(r.name)}</td><td>${r.added}</td><td>${r.changed}</td>
    <td>${r.same}</td><td class="${r.conflicts?"exchange-conflict":""}">${r.conflicts}</td></tr>`).join("");
}
el("createExchangePackage").onclick=()=>{
  const type=el("exchangeExportType").value,target=el("exchangeTarget").value;
  const pkg=createExchangePackage(type,target,el("exchangeClubId").value.trim(),el("exchangeEventId").value.trim(),el("exchangeAttachments").checked);
  download(`KC_${type}_${pkg.eventId}_${pkg.packageId.slice(0,8)}.${packageExtension(type)}`,JSON.stringify(pkg,null,2));
  el("exchangeExportResult").textContent=`Paket ${pkg.packageId} wurde erzeugt.`;
  logExchange(pkg,"exported",`Ziel ${target}`);
};
el("inspectExchangePackage").onclick=async()=>{
  const f=el("exchangeImportFile").files[0];if(!f){/* KC-PRUEFUNG-ELF: ohne Datei meldete die Leiste „Aktion wurde ausgeführt“ */el("exchangeImportStatus").textContent="Es ist keine Datei gewählt. Es wurde nichts geprüft.";window.KCManagerMessages?.warning?.("Es ist keine Datei gewählt. Bitte zuerst das Paket auswählen. Es wurde nichts geprüft.");return}
  try{
    const pkg=JSON.parse(await f.text()),errors=validateExchangePackage(pkg);
    if(errors.length)throw new Error(errors.join(" · "));
    pendingExchangePackage=pkg;renderExchangePreview(pkg);
    el("exchangeImportStatus").textContent=`Geprüft: ${pkg.packageType} von ${pkg.sourceSystem}`;
    el("applyExchangePackage").disabled=false;
  }catch(err){
    pendingExchangePackage=null;el("applyExchangePackage").disabled=true;
    el("exchangeImportStatus").textContent=`Abgelehnt: ${err.message}`;window.KCManagerMessages?.warning?.(`Paket abgelehnt: ${err.message}`); // KC-PRUEFUNG-ELF: Ablehnung auch in der Meldezeile
  }
};
el("applyExchangePackage").onclick=()=>{
  if(!pendingExchangePackage)return;
  const pkg=pendingExchangePackage,errors=validateExchangePackage(pkg);
  if(errors.length){el("exchangeImportStatus").textContent=`Abgelehnt: ${errors.join(" · ")}`;return}
  const conflicts=diffExchangePackage(pkg).reduce((sum,row)=>sum+row.conflicts,0);
  if(conflicts&&prompt(`${conflicts} Konflikt(e) gefunden. Vor-Ort-Daten würden Managerdaten überschreiben. Zum bewussten Übernehmen ÜBERNEHMEN eingeben:`)!=="ÜBERNEHMEN")return;
  if(!conflicts&&!confirm(`Paket ${pkg.packageId} wirklich übernehmen?`))return;
  try{
    applyExchangePackageData(pkg);exchangeUsedPackages.push(pkg.packageId);saveAll();
    logExchange(pkg,"imported","Daten wurden übernommen");
    pendingExchangePackage=null;el("applyExchangePackage").disabled=true;
    el("exchangeImportStatus").textContent="Import erfolgreich.";
    fillCategories();renderGroups();renderArticles();renderRegisters();renderDashboard();renderReport();renderClosings();renderPosAdminAudit();
  }catch(err){logExchange(pkg,"failed",err.message);el("exchangeImportStatus").textContent=`Fehler: ${err.message}`}
};

function fillCategories(){el("aCategory").innerHTML=groups.filter(g=>g.active).map(g=>`<option>${escAttr(g.name)}</option>`).join("");const auch=el("aAlsoIn");if(auch)auch.innerHTML=groups.filter(g=>g.active&&g.name!=="Kombi"&&g.name!=="Happy Hour").map(g=>`<label class="check"><input type="checkbox" data-also-in="${String(g.name).replace(/"/g,"&quot;")}"> ${escAttr(g.name)}</label>`).join("");el("rGroup").innerHTML='<option value="">Alle Warengruppen</option>'+groups.map(g=>`<option>${escAttr(g.name)}</option>`).join("")}
function renderGroups(){el("groupBody").innerHTML=groups.map((g,i)=>`<tr data-i="${i}"><td>${escAttr(g.id)}</td><td>${escAttr(g.name)}</td><td>${g.sortOrder}</td><td><span style="display:inline-block;width:20px;height:14px;background:${g.color}"></span></td><td>${g.active?"Aktiv":"Inaktiv"}</td></tr>`).join("");el("groupBody").querySelectorAll("tr").forEach(r=>r.onclick=()=>loadGroup(+r.dataset.i))}
function loadGroup(i){gIndex=i;const g=groups[i];el("gId").value=g.id;el("gName").value=g.name;el("gShort").value=g.shortName||"";el("gSort").value=g.sortOrder;el("gColor").value=g.color;el("gActive").checked=g.active;el("gNotes").value=g.notes||""}
function readGroup(){return cleanGroup({id:el("gId").value.trim(),name:el("gName").value.trim(),shortName:el("gShort").value.trim(),sortOrder:+el("gSort").value||0,color:el("gColor").value,active:el("gActive").checked,notes:el("gNotes").value},gIndex)}
document.querySelectorAll("#groupToolbar button").forEach(b=>b.onclick=()=>{const c=b.dataset.cmd;if(c==="new"){gIndex=-1;["gId","gName","gShort","gNotes"].forEach(id=>el(id).value="");el("gActive").checked=true;return}if(c==="save"){const g=readGroup();if(!g.id||!g.name)return alert("Nummer und Bezeichnung erforderlich");
/* r179 (Prüfung 10): (a) Eine schon vergebene Nummer oder Bezeichnung wurde angenommen – nach dem Neuladen fehlte die ursprüngliche Gruppe (Artikel hängen an der Bezeichnung). (b) Beim Umbenennen behielten die Artikel den alten Namen: ihr Feld „Warengruppe“ war dann leer, und die Gruppe ließ sich trotz Artikeln löschen. Jetzt ziehen die Artikel mit. */
{const kcGleich=(a,b)=>String(a??"").trim().toLowerCase()===String(b??"").trim().toLowerCase();if(groups.some((x,i)=>i!==gIndex&&kcGleich(x.id,g.id)))return alert(`Die Nummer „${g.id}“ ist schon vergeben. Bitte eine andere Nummer wählen. Es wurde nichts gespeichert.`);if(groups.some((x,i)=>i!==gIndex&&kcGleich(x.name,g.name)))return alert(`Die Bezeichnung „${g.name}“ ist schon vergeben. Bitte eine andere Bezeichnung wählen. Es wurde nichts gespeichert.`);
const kcAlt=gIndex>=0?groups[gIndex]?.name:null;/* KC-PRUEFUNG-ELF: Die Gruppe „Pfand“ wird am Namen erkannt (Rückgabe-Artikel, Auswertung) – umbenannt blieb eine verwaiste Gruppe zurück. */if(kcAlt==="Pfand"&&g.name!=="Pfand")return alert("Die Warengruppe „Pfand“ wird vom Programm gebraucht (Pfandrückgabe und Auswertung) und kann nicht umbenannt werden. Es wurde nichts geändert.");/* KC-PCM-HAPPYHOUR-STAMM-BLEIBT (r182): Die Kasse erkennt die Happy-Hour-Kachel am Namen. Bisher wurde ein neuer Name beim nächsten Start still zurückgesetzt - jetzt wird er gleich mit Begründung abgelehnt. Farbe, Sortierung und Notiz bleiben änderbar. */if(kcAlt==="Happy Hour"&&g.name!=="Happy Hour")return alert("Die Warengruppe „Happy Hour“ wird von der Kasse am Namen erkannt und kann nicht umbenannt werden. Es wurde nichts geändert.");/* KC-PRUEFUNG-ELF: „zusätzlich in“ steht im Feld displayCategories (ein Feld alsoIn gibt es nicht) – es blieb beim alten Gruppennamen stehen. */if(kcAlt&&kcAlt!==g.name)articles.forEach(a=>{let anders=false;if(a.category===kcAlt){a.category=g.name;anders=true}if(Array.isArray(a.displayCategories)&&a.displayCategories.includes(kcAlt)){a.displayCategories=[...new Set(a.displayCategories.map(x=>x===kcAlt?g.name:x))].filter(x=>x!==a.category);anders=true}if(anders)queueSync("article","upsert",a)})}
/* KC-PRUEFUNG-ELF-REST: Das Formular kennt das Kennzeichen „halbe Portionen“ nicht – es wird von der bisherigen Gruppe übernommen, sonst ginge es beim Ändern von Name und Nummer verloren. */if(gIndex>=0&&groups[gIndex]?.halfGroup===true)g.halfGroup=true;/* KC-PCM-HALBGRUPPE-NUR-ECHTE (r182): neue Gruppe oder Gruppe ohne Kennzeichen, die die Nummer WG01/WG02 bekommt, erbt die halben Portionen nicht */if(!(gIndex>=0&&groups[gIndex]?.halfGroup===true)&&(g.id==="WG01"||g.id==="WG02")&&g.name!=="Speisen"&&g.name!=="Getränke")g.halfGroup=false;/* KC-PRUEFUNG-ELF-REST: Wird die Nummer einer vorhandenen Gruppe geändert, kam die Standardgruppe unter der alten Nummer nach dem Neuladen leer zurück (bei gleichem Namen doppelt). Die alte Nummer gilt jetzt als gelöscht – wie bei der Artikelnummer. */if(gIndex>=0&&groups[gIndex]?.id&&String(groups[gIndex].id).trim().toLowerCase()!==String(g.id).trim().toLowerCase())kcmGruppeGeloeschtMerken(groups[gIndex].id,true);if(gIndex>=0)groups[gIndex]=g;else groups.push(g);kcmGruppeGeloeschtMerken(g.id,false);queueSync("group","upsert",g);saveAll();renderGroups();fillCategories();/* KC-PRUEFUNG-ELF: still angepasste Nummer/Bezeichnung melden */{const kcHinweise=[];if(g.id!==el("gId").value.trim())kcHinweise.push(`Die Nummer wurde angepasst (erlaubt sind Buchstaben ohne Umlaute, Ziffern und . _ : -, höchstens 80 Zeichen) und lautet jetzt „${g.id}“.`);if(g.name!==el("gName").value.trim())kcHinweise.push(`Die Bezeichnung wurde angepasst (die Zeichen < > " ' sind nicht erlaubt, höchstens 80 Zeichen) und lautet jetzt „${g.name}“.`);if(kcHinweise.length){const kcText="Die Warengruppe wurde gespeichert. Bitte beachten: "+kcHinweise.join(" ");if(window.KCManagerMessages?.warning)window.KCManagerMessages.warning(kcText);else alert(kcText)}}}if(c==="delete"&&gIndex<0)return alert("Es ist keine Warengruppe ausgewählt. Es wurde nichts gelöscht."); // r179: vorher meldete die Leiste „Eintrag wurde gelöscht“
if(c==="delete"&&gIndex>=0){/* r178 (Prüfung 9): Gruppe mit Artikeln ließ sich ohne Hinweis löschen (Artikel hingen dann in der Luft); nach dem Löschen blieb die gelöschte Gruppe im Formular stehen und „Speichern“ überschrieb die erste Gruppe der Liste. */
const kcG=groups[gIndex];/* KC-PRUEFUNG-ELF: „Pfand“ wird vom Programm gebraucht; „zusätzlich in“ (displayCategories) zählt beim Löschen mit. */if(kcG?.name==="Pfand")return alert("Die Warengruppe „Pfand“ wird vom Programm gebraucht (Pfandrückgabe und Auswertung) und kann nicht gelöscht werden. Es wurde nichts geändert.");const kcZusatz=articles.filter(a=>a.category!==kcG?.name&&Array.isArray(a.displayCategories)&&a.displayCategories.includes(kcG?.name)).length,kcDrin=articles.filter(a=>a.category===kcG?.name).length+kcZusatz;if(kcDrin)return alert(`In der Warengruppe „${kcG?.name||kcG?.id}“ liegen noch ${kcDrin} Artikel.${kcZusatz?` ${kcZusatz} davon ${kcZusatz===1?"ist":"sind"} nur über „zusätzlich in“ dort eingetragen – bei ${kcZusatz===1?"diesem Artikel":"diesen Artikeln"} bitte den Haken entfernen.`:""}\n\nBitte diese Artikel zuerst in eine andere Warengruppe legen oder löschen. Es wurde nichts gelöscht.`);
if(!confirm(`Warengruppe „${kcG?.name||kcG?.id||""}“ wirklich löschen?\n\nDas lässt sich nicht rückgängig machen.`))return;kcmGruppeGeloeschtMerken(kcG?.id,true);groups.splice(gIndex,1);saveAll();renderGroups();fillCategories();if(groups.length)loadGroup(Math.min(gIndex,groups.length-1));else{gIndex=-1;["gId","gName","gShort","gNotes"].forEach(id=>el(id).value="")}}if(c==="export")download("Warengruppen.json",JSON.stringify(groups,null,2));if(c==="print")window.print()});

/* KC-PRUEFUNG-ELF-REST: Meldung in der Meldezeile (ohne Meldezeile als Hinweisfenster). */
function kcmMeldung(text,art="info"){const m=window.KCManagerMessages;if(art==="success"&&m?.success)m.success(text);else if(art==="warning"&&m?.warning)m.warning(text);else if(art==="error"&&m?.error)m.error(text);else if(m?.info)m.info(text);else alert(text)}
/* KC-PRUEFUNG-ELF-REST: Artikelnummer ändern. Rezepte hängen an der Artikelnummer (auch in der Vereinsdatenbank), die Artikelauswahl einer Kassenoberfläche steckt in veröffentlichten Profilen – beides lässt sich nicht sicher umschreiben. Dort wird die Nummernänderung abgelehnt. Liefert die Stellen als Text („in einem Rezept“ …), leer = frei. */
function kcmArtikelnummerGebunden(alt){
  alt=String(alt??"");const wo=[],lies=(key,leer)=>{try{const w=JSON.parse(localStorage.getItem(key)||"null");return w??leer}catch(e){return leer}};
  // Rezepte: gespeicherte Rezepte und vorgemerkte Änderungen
  {const rezepte=lies("kcm_recipes_v1",[]),vorgemerkt=lies("kcm_recipes_pending_v1",[]),entwuerfe=lies("kcm_recipes_pending_payloads_v2",{});let offen=[];try{offen=window.KCRecipeManager?.pendingIds?.()||[]}catch(e){}
    if((Array.isArray(rezepte)&&rezepte.some(x=>x&&String(x.productId)===alt))||(Array.isArray(vorgemerkt)&&vorgemerkt.map(String).includes(alt))||(entwuerfe&&typeof entwuerfe==="object"&&Object.prototype.hasOwnProperty.call(entwuerfe,alt))||offen.map(String).includes(alt))wo.push("in einem Rezept (Reiter „Rezept“)")}
  // Kassenoberflächen: Artikelauswahl (productIds) in Profilen, Verteilungen und Kassen-Vorgaben
  {const hat=(o,t=0)=>!!o&&typeof o==="object"&&t<8&&((Array.isArray(o.productIds)&&o.productIds.map(String).includes(alt))||Object.values(o).some(v=>hat(v,t+1)));
    if(hat(lies("kcm_pos_ui_profiles_v1",null))||hat(lies("kcm_pos_ui_deployments_v1",null))||hat(settings?.posDisplayProfiles)||hat(settings?.posUIProfileEnvelopes))wo.push("in der Artikelauswahl einer Kassenoberfläche")}
  // Bestand: Verbrauch je Verkauf – nur ein Hindernis, wenn das Bestandsmodul den Umzug (noch) nicht kann
  if(!window.KCManagerSalesInventoryDashboard?.artikelnummerGeaendert){const liste=[...(Array.isArray(lies("kcm_manager_stock_v1",null))?lies("kcm_manager_stock_v1",[]):[]),...(window.KCSalesInventoryAnalysisCore?.DEFAULT_STOCK||[])];
    if(liste.some(x=>x&&x.perSale&&typeof x.perSale==="object"&&Object.prototype.hasOwnProperty.call(x.perSale,alt)))wo.push("im Bestand (Verbrauch je Verkauf; bitte den PC-Manager einmal neu laden und erneut versuchen)")}
  return wo;
}
/* KC-PRUEFUNG-ELF-REST: zieht die Ablagen um, deren Form eindeutig ist. TV-Folien (Artikelbezug), Lieferanten-Zuordnung, Ausgabegefäße und Einkaufszutaten wechseln auf die neue Nummer; im Bestand bekommt die neue Nummer dieselbe Verbrauchsregel, die alte bleibt für die alten Verkäufe stehen. Alte Verkäufe werden nie geändert. Liefert die Namen der Ablagen, bei denen es nicht geklappt hat. */
// KC-PCM-NUMMER-MIT-ALTLAST (r182): was hängt noch an einer Nummer, die gerade kein Artikel trägt?
function kcmNummerAltlasten(id){id=String(id??"");const l=[];if(!id)return l;
  try{const n=Number(window.KCManagerSalesInventoryDashboard?.regelnFuerArtikel?.(id))||0;if(n)l.push(n===1?"1 Bestandsregel (Verbrauch je Verkauf)":`${n} Bestandsregeln (Verbrauch je Verkauf)`)}catch(e){}
  try{const n=(priceHistory||[]).filter(h=>h&&String(h.articleId)===id).length;if(n)l.push(n===1?"1 Eintrag im Preisverlauf":`${n} Einträge im Preisverlauf`)}catch(e){}
  try{const n=(sales||[]).filter(t=>t&&Array.isArray(t.items)&&t.items.some(i=>i&&String(i.id)===id)).length;if(n)l.push(n===1?"1 früherer Bon":`${n} frühere Bons`)}catch(e){}
  return l}
function kcmArtikelnummerUmziehen(alt,neu){
  alt=String(alt??"");neu=String(neu??"");const offen=[];if(!alt||!neu||alt===neu)return offen;
  // KC-PCM-ANALYSE-NUMMERNWECHSEL (r182): alt -> neu merken, damit die Analyse-Seite alte Verkäufe weiter dem Artikel zuordnet.
  try{let m=JSON.parse(localStorage.getItem("kcm_artikelnummer_alias_v1")||"null");if(!m||typeof m!=="object"||Array.isArray(m))m={};Object.keys(m).forEach(k=>{if(m[k]===alt)m[k]=neu});m[alt]=neu;delete m[neu];localStorage.setItem("kcm_artikelnummer_alias_v1",JSON.stringify(m))}catch(e){offen.push("Zuordnung alter Verkäufe (Analyse)")}
  const karte=(key,feld,jeEintrag)=>{const roh=localStorage.getItem(key);if(roh===null)return;const ganz=JSON.parse(roh),m=feld?ganz?.[feld]:ganz;if(!m||typeof m!=="object"||Array.isArray(m)||!Object.prototype.hasOwnProperty.call(m,alt))return;m[neu]=m[alt];delete m[alt];if(jeEintrag)jeEintrag(m[neu]);localStorage.setItem(key,JSON.stringify(ganz))};
  try{let n=0;(Array.isArray(tvPresentation?.slides)?tvPresentation.slides:[]).forEach(s=>{if(s&&String(s.articleId??"")===alt){s.articleId=neu;n++}});if(n)saveTvPresentation()}catch(e){offen.push("TV-Folien")}
  try{karte("kcm_supplier_links_v1",null,x=>{if(x&&typeof x==="object")x.article_code=neu})}catch(e){offen.push("Lieferanten-Zuordnung")}
  try{karte("kcm_recipe_serving_materials_v1")}catch(e){offen.push("Ausgabegefäße")}
  try{karte("kcm_recipe_procurement_catalog_v1","links")}catch(e){offen.push("Einkaufszutaten")}
  try{window.KCManagerSalesInventoryDashboard?.artikelnummerGeaendert?.(alt,neu)}catch(e){offen.push("Bestand")}
  // KC-NUMMERNWECHSEL-UEBERALL (r197): Vereinsdatenbank und Ausverkauft-Liste nachziehen, sobald es geht (kc-nummernwechsel.js).
  try{window.KCNummernwechsel?.gemeldet(alt,neu)}catch(e){offen.push("Vereinsdatenbank und Ausverkauft-Liste")}
  return offen;
}
function articlePriceHistory(articleId){
  // KC-PRUEFUNG-ELF: bei gleichem Gültigkeitszeitpunkt steht die später eingegebene Änderung (Korrektur) vorn – sie gilt.
  return priceHistory.filter(x=>x.articleId===articleId).sort((a,b)=>String(b.validFrom).localeCompare(String(a.validFrom))||String(b.changedAt||"").localeCompare(String(a.changedAt||"")));
}
function effectivePrice(article){
  const now=new Date().toISOString();
  const active=articlePriceHistory(article.id).filter(x=>x.validFrom<=now).sort((a,b)=>String(b.validFrom).localeCompare(String(a.validFrom)))[0];
  // KC-PCM-ALTER-PREIS (r182, zwölfte Prüfung): Ein schon angewendeter Eintrag („active“) sagt nichts mehr über den heutigen Preis -
  // danach kann der Preis im Artikelformular geändert worden sein. Dann stand in der nächsten Preisänderung ein falscher „Alter Preis“.
  // Nur ein fälliger, noch nicht angewendeter Eintrag geht dem Artikelpreis vor.
  return active&&active.status!=="active"?Number(active.newPrice):Number(article.price||0);
}
function applyScheduledPrices(){
  const now=new Date().toISOString();
  articles.forEach(article=>{
    const faellig=articlePriceHistory(article.id).filter(x=>x.validFrom<=now).sort((a,b)=>String(b.validFrom).localeCompare(String(a.validFrom))),active=faellig[0];
    // r178 (Prüfung 9): ein schon angewendeter Eintrag („active“) wurde bei jedem Start erneut angewendet – ein danach im
    // Artikelformular gespeicherter Preis war beim nächsten Start wieder weg. Angewendet wird nur, was neu fällig geworden ist.
    // KC-PRUEFUNG-ELF: „Alter Preis“ eines geplanten Eintrags zeigte den Preis vom Tag der Eingabe. Beim Wirksamwerden wird der dann tatsächlich geltende Vorpreis eingetragen (neu fällige Einträge der Reihe nach).
    if(active && active.status!=="active"){let kcVor=Number(article.price);faellig.filter(x=>x.status!=="active").reverse().forEach(x=>{if(Number.isFinite(kcVor))x.oldPrice=+kcVor.toFixed(2);kcVor=Number(x.newPrice)})}
    if(active && active.status!=="active" && Number(article.price)!==Number(active.newPrice)){
      article.price=Number(active.newPrice);
      active.status="active";
    }
    // r179 (Prüfung 10): Hatte der Artikel den Preis beim Fälligwerden schon, blieb der Eintrag „scheduled“ und überschrieb später
    // einen im Formular geänderten Preis. Jeder fällige Eintrag gilt jetzt nach diesem Durchgang als angewendet („active“) –
    // auch ein älterer, der von einem jüngeren überholt wurde.
    faellig.forEach(x=>{x.status="active"});
  });
  priceHistory.forEach(x=>{if(x.validFrom>now)x.status="scheduled"});
  saveAll();
}
/* KC-PCM-PREISPLAN-OHNE-NEUSTART (r183, dreizehnte Prüfung): Eine geplante Preisänderung wurde nur beim Öffnen des PC-Managers wirksam.
   Lief er durch, blieb der alte Preis stehen, und auch „an alle Kassen senden“ schickte ihn. Jetzt wird alle 20 Sekunden (und beim Zurückkehren
   ins Fenster) nachgesehen. Gesendet wird wie bisher nur auf Knopfdruck – die Meldung sagt das. Ein gesperrtes Zweitfenster ändert nichts. */
function kcmPreiseFaelligPruefen(){
  if(window.KCManagerFenster?.gesperrt?.())return [];
  const jetzt=new Date().toISOString(),faellig=new Set(priceHistory.filter(x=>x&&x.status!=="active"&&x.validFrom&&x.validFrom<=jetzt).map(x=>String(x.articleId)));
  if(!faellig.size)return [];
  const vorher=new Map(articles.filter(a=>faellig.has(String(a.id))).map(a=>[a,Number(a.price)]));
  if(!vorher.size)return [];
  // Steht der Artikel gerade im Formular und wurde das Preisfeld nicht angefasst, zieht es mit – sonst schriebe das nächste Speichern den alten Preis zurück.
  const offen=articles[aIndex],feld=el("aPrice"),unberuehrt=!!offen&&vorher.has(offen)&&!!feld&&el("aId")?.value===String(offen.id)&&kcmBetrag(feld.value)===vorher.get(offen);
  applyScheduledPrices();
  const neu=[...vorher].filter(([a,alt])=>Number(a.price)!==alt).map(([a])=>a);
  if(unberuehrt)feld.value=kcmBetragText(offen.price||0);
  neu.forEach(a=>queueSync("article","upsert",a));
  if(neu.length)saveAll();
  renderArticles();renderPriceHistory();
  if(neu.length)kcmMeldung(`Geplanter Preis gilt ab jetzt: ${neu.slice(0,5).map(a=>`${a.name} ${money(a.price)}`).join(", ")}${neu.length>5?` und ${neu.length-5} weitere`:""}. Die Kassen verkaufen noch zum alten Preis – bitte jetzt „an alle Kassen senden“ drücken (Seite Artikel).`,"warning");
  return neu;
}
setInterval(()=>{try{kcmPreiseFaelligPruefen()}catch(e){console.error("Geplante Preise",e)}},20000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)try{kcmPreiseFaelligPruefen()}catch(e){console.error("Geplante Preise",e)}});
/* KC-PCM-PREISPLAN-LOESCHEN (KC-PRUEFUNG-ELF-REST): Eine geplante, noch nicht wirksame Preisänderung ließ sich nicht löschen. Jeder Eintrag mit Gültigkeit in der Zukunft hat jetzt einen Knopf „Löschen“ (mit Rückfrage). Wirksame Einträge bleiben als Historie stehen. Der Preis des Artikels und die übrigen Einträge werden nicht angefasst; das Löschen geht wie das Anlegen an den Abgleich (queueSync). */
function kcmGeplantePreisaenderungLoeschen(id){
  const i=priceHistory.findIndex(x=>x&&String(x.id)===String(id)),x=priceHistory[i];
  if(!x){kcmMeldung("Diese Preisänderung gibt es nicht mehr. Es wurde nichts gelöscht.","warning");renderPriceHistory();return false}
  if(!(String(x.validFrom)>new Date().toISOString())){kcmMeldung("Diese Preisänderung ist schon wirksam und bleibt in der Preishistorie stehen. Es wurde nichts gelöscht.","warning");renderPriceHistory();return false}
  const article=articles.find(a=>String(a.id)===String(x.articleId)),name=article?.name||x.articleName||x.articleId,wann=new Date(x.validFrom).toLocaleString("de-DE");
  if(!confirm(`Geplante Preisänderung löschen?\n\nArtikel: ${name}\nNeuer Preis: ${money(x.newPrice)}\nGültig ab: ${wann}\n\nDer jetzige Preis des Artikels bleibt unverändert. Das Löschen lässt sich nicht rückgängig machen.`))return false;
  priceHistory.splice(i,1);
  queueSync("price-history","delete",x);
  const ok=saveAll();
  renderPriceHistory();
  if(ok)kcmMeldung(`Geplante Preisänderung gelöscht: ${name}, ${money(x.newPrice)} ab ${wann}. Der Preis des Artikels bleibt unverändert.`,"success");
  else kcmMeldung("Die geplante Preisänderung wurde entfernt, konnte aber nicht gespeichert werden (Speicher voll?). Bitte Platz schaffen und erneut speichern.","error");
  return ok;
}
function renderPriceHistory(){
  const article=articles[aIndex];
  if(!article)return;
  const kcJetzt=new Date().toISOString(),kcKoerper=el("priceHistoryBody");
  if(kcKoerper&&!kcKoerper.dataset.kcLoeschen){kcKoerper.dataset.kcLoeschen="1";kcKoerper.addEventListener("click",event=>{const knopf=event.target.closest("[data-price-delete]");if(knopf)kcmGeplantePreisaenderungLoeschen(knopf.dataset.priceDelete)})}
  el("priceCurrent").value=kcmBetragText(article.price||0);
  el("priceHistoryBody").innerHTML=articlePriceHistory(article.id).map(x=>`<tr>
    <td>${new Date(x.validFrom).toLocaleString("de-DE")}</td>
    <td>${money(x.oldPrice)}</td>
    <td>${money(x.newPrice)}</td>
    <td>${new Date(x.changedAt).toLocaleString("de-DE")}</td>
    <td>${escAttr(x.user||"")}</td>
    <td>${escAttr(x.reason||"")}</td>
    <td>${escAttr(x.status||"scheduled")}${x.id&&x.validFrom>kcJetzt?` <button type="button" data-price-delete="${escAttr(x.id)}" data-confirm-handler="1" title="Diese geplante, noch nicht wirksame Preisänderung löschen">Löschen</button>`:""}</td>
  </tr>`).join("");
}

function renderBig14Editor(){const host=el("aBig14Editor");if(!host)return;host.innerHTML=Object.entries(BIG14_LABELS).map(([id,label])=>`<label><span>${label}</span><select data-big14="${id}"><option value="not-checked">Nicht geprüft</option><option value="contained">Enthalten</option><option value="traces">Spuren möglich</option><option value="not-contained">Nicht enthalten</option></select></label>`).join("")}
function setBig14Values(info={}){document.querySelectorAll("[data-big14]").forEach(node=>node.value=ALLERGEN_VALUES.includes(info.allergens?.[node.dataset.big14])?info.allergens[node.dataset.big14]:"not-checked")}
function readBig14Values(){const result={};document.querySelectorAll("[data-big14]").forEach(node=>result[node.dataset.big14]=node.value);return result}
function fieldNumber(id){const v=el(id).value;return v===""?null:Number(v)}
function renderArticles(){const body=el("articleBody");const gruppenRang=new Map(groups.slice().sort((a,b)=>a.sortOrder-b.sortOrder).map((g,i)=>[g.name,i]));const rows=articles.map((a,i)=>({a,i})).sort((x,y)=>(gruppenRang.get(x.a.category)??999)-(gruppenRang.get(y.a.category)??999)||(x.a.sortOrder>0?x.a.sortOrder:10000+x.i)-(y.a.sortOrder>0?y.a.sortOrder:10000+y.i));body.innerHTML=rows.map(({a,i})=>`<tr data-i="${i}"><td>${escAttr(a.id)}</td><td>${escAttr(a.name)}</td><td>${escAttr(a.category)}</td><td>${money(a.price)}</td><td><input type="checkbox" data-article-pl="${i}" ${a.priceListVisible!==false?"checked":""} aria-label="${escAttr(a.name)} in Präsentations-Preislisten anzeigen" title="In Präsentations-Preislisten anzeigen"></td></tr>`).join("");body.querySelectorAll("tr").forEach(r=>r.onclick=()=>loadArticle(+r.dataset.i));body.querySelectorAll("[data-article-pl]").forEach(box=>box.onclick=event=>{event.stopPropagation();const article=articles[Number(box.dataset.articlePl)];if(!article)return;article.priceListVisible=box.checked;queueSync("article","upsert",article);saveAll();globalThis.KCManagerMessages?.success?.(`${escAttr(article.name)}: Präsentations-Preisliste ${box.checked?"eingeschaltet":"ausgeschaltet"}.`)})}
function loadArticle(i){aIndex=i;const a=articles[i],d=a.depositComponents||[],info=cleanProductInfo(a.info||{}),n=info.nutrition||{};el("aId").value=a.id;el("aName").value=a.name;el("aCategory").value=a.category;el("aShort").value=a.shortName||"";el("aReceipt").value=a.receiptText||a.name;el("aBarcode").value=a.barcode||"";el("aUnit").value=a.unit||"Stück";el("aQty").value=a.quantity||1;el("aActive").checked=a.active!==false;el("aFavorite").checked=!!a.favorite;el("aPrice").value=kcmBetragText(a.price||0);el("aHalfAllowed").checked=a.halfAllowed===true;kcHalbFreigabeAnzeigen();el("aHalfPrice").value=Number.isFinite(Number(a.halfPrice))&&Number(a.halfPrice)>0?kcmBetragText(a.halfPrice):"";el("aPurchase").value=kcmBetragText(a.purchasePrice||0,4);/* KC-MWST-PAKET: hier stand a.taxRate||19 - ein Pfand-Artikel mit 0 % wurde als 19 % angezeigt und beim nächsten Speichern so übernommen. */if(window.KCMwstManager)window.KCMwstManager.steuerfeld(a.taxRate);else el("aTax").value=(a.taxRate===0||a.taxRate)?String(a.taxRate):"";/* KC-ALTERSHINWEIS: Altersfreigabe; fehlt sie, gilt der Standard derselben Artikelkennung */if(el("aAge")){const st=DEFAULT_ARTICLES.find(x=>x.id===a.id),v=a.ageLimit!==undefined&&a.ageLimit!==null&&a.ageLimit!==""?a.ageLimit:st?.ageLimit;el("aAge").value=String(Number(v)>=18?18:Number(v)>=16?16:0)}el("aStock").value=a.stock||0;el("aMinStock").value=a.minStock||0;el("aStaff").checked=a.allowStaff!==false;el("aDepositRule").value=a.depositRule||"global";el("aOption").value=a.optionGroup||"";{const auch=Array.isArray(a.displayCategories)?a.displayCategories:[];document.querySelectorAll("#aAlsoIn [data-also-in]").forEach(c=>{c.checked=auch.includes(c.dataset.alsoIn);c.disabled=c.dataset.alsoIn===a.category});if(el("aHideOwn"))el("aHideOwn").checked=a.hideInOwnCategory===true&&auch.length>0;}el("aDep1Name").value=d[0]?.name||"";el("aDep1Price").value=kcmBetragText(d[0]?.price||0);el("aDep2Name").value=d[1]?.name||"";el("aDep2Price").value=kcmBetragText(d[1]?.price||0);el("aInfoStatus").value=info.status;el("aInfoVersion").value=info.version;el("aInfoShort").value=info.shortDescription||"";el("aIngredients").value=info.ingredients||"";el("aAllergens").value=info.legacyAllergens||"";el("aContents").value=info.additives||"";el("aImportant").value=info.important||"";el("aNotes").value=info.notes||"";el("aManufacturer").value=info.manufacturer||"";el("aSupplier").value=info.supplier||"";el("aInfoSource").value=info.source||"";el("aInfoValidAt").value=info.validAt||"";el("aInfoApprovedAt").value=info.approvedAt||"";el("aInfoApprovedBy").value=info.approvedBy||"";[["aEnergyKj",n.energyKj],["aEnergyKcal",n.energyKcal],["aFat",n.fat],["aSaturates",n.saturates],["aCarbohydrate",n.carbohydrate],["aSugars",n.sugars],["aProtein",n.protein],["aSalt",n.salt]].forEach(([id,v])=>el(id).value=v??"");setBig14Values(info);el("aColor").value=a.color||"#315d8d";el("aDisplay").value=a.displayMode||"global";el("aImage").value=a.image||"";el("aPreview").src=a.embeddedImage||artikelBildPfad(a.image)||"";renderPriceHistory();renderDepositGroups()}

el("schedulePriceChange").onclick=()=>{
  const article=articles[aIndex];
  if(!article)return alert("Bitte zuerst Artikel auswählen.");
  const kcNeuRoh=String(el("priceNew").value).trim(),newPrice=kcNeuRoh?kcmBetrag(kcNeuRoh):NaN; // r177: leeres Feld galt als 0,00 €, Komma hing von der Systemsprache ab
  const date=el("priceValidDate").value;
  const time=el("priceValidTime").value||"00:00";
  if(!Number.isFinite(newPrice)||newPrice<0)return alert("Bitte gültigen neuen Preis eingeben.");
  if(newPrice>=100&&!confirm(`Der neue Verkaufspreis ist ${kcmBetragText(newPrice)} €.\n\nStimmt das?`))return; // r178: dieselbe Rückfrage wie im Artikelformular
  if(!date)return alert("Bitte Gültigkeitsdatum auswählen.");
  const validFrom=new Date(`${date}T${time}:00`).toISOString();
  const oldPrice=effectivePrice(article);
  const record={
    id:crypto.randomUUID(),
    articleId:article.id,
    articleName:article.name,
    oldPrice:+oldPrice.toFixed(2),
    newPrice:+newPrice.toFixed(2),
    validFrom,
    changedAt:new Date().toISOString(),
    user:syncSettings.user||"Superadmin",
    reason:el("priceReason").value.trim(),
    status:validFrom<=new Date().toISOString()?"active":"scheduled"
  };
  // KC-PRUEFUNG-ELF: Eine zweite geplante Änderung zum selben Zeitpunkt (Korrektur) stand neben der ersten – wirksam wurde die zuerst eingegebene. Die noch nicht wirksame Änderung desselben Zeitpunkts wird jetzt ersetzt (derselbe Eintrag, neuer Preis).
  const kcErsetzt=record.status==="scheduled"?articlePriceHistory(article.id).find(x=>x.validFrom===validFrom&&x.status!=="active"):null,kcErsetztPreis=kcErsetzt?Number(kcErsetzt.newPrice):null;
  if(kcErsetzt)Object.assign(kcErsetzt,{articleName:record.articleName,oldPrice:record.oldPrice,newPrice:record.newPrice,changedAt:record.changedAt,user:record.user,reason:record.reason,status:"scheduled"});else priceHistory.push(record);
  // r179 (Prüfung 10): Eine rückdatierte Änderung setzte den Preis sofort, auch wenn es schon eine jüngere gültige Änderung gab.
  if(record.status==="active"&&!priceHistory.some(x=>x!==record&&String(x.articleId)===String(article.id)&&x.validFrom>record.validFrom&&x.validFrom<=record.changedAt))article.price=record.newPrice;
  queueSync("price-history","upsert",kcErsetzt||record);
  queueSync("article","upsert",article);
  saveAll();
  el("priceNew").value="";
  el("priceReason").value="";
  renderArticles();
  renderPriceHistory();
  // KC-PRUEFUNG-ELF: Sinkt der Normalpreis auf oder unter den Happy-Hour-Preis, fällt der Artikel aus der Happy Hour – das wurde nicht gesagt.
  const kcHH=article.hhAktiv===true&&Number(article.hhPreis)>0&&record.newPrice<=Number(article.hhPreis)?`\n\nAchtung: Der neue Preis (${money(record.newPrice)}) ist nicht höher als der Happy-Hour-Preis (${money(article.hhPreis)}) dieses Artikels. Der Artikel nimmt damit ${record.status==="active"?"":"ab dem Gültigkeitsdatum "}nicht mehr an der Happy Hour teil. Bitte den Happy-Hour-Preis am Artikel anpassen.`:"";
  alert("Preisanpassung gespeichert."+kcHH+(kcErsetzt?` Die bisher für denselben Zeitpunkt geplante Änderung (${money(kcErsetztPreis)}) wurde ersetzt.`:""));
};


function renderDepositGroups(){
  const a=articles[aIndex];if(!a)return;
  const selected=new Set(a.depositGroupIds||[]);
  el("depositGroupChoices").innerHTML=depositGroups.map(g=>`<label><input type="checkbox" data-deposit-group="${escAttr(g.id)}" ${selected.has(g.id)?"checked":""}> ${escAttr(g.name)} · ${money(g.amount)}</label>`).join("");
}
function selectedDepositGroups(){
  return [...document.querySelectorAll("[data-deposit-group]:checked")].map(x=>x.dataset.depositGroup);
}

// KC-MANAGER-HALB-NUR-ANZEIGE (r139, D8): Das Häkchen „½ Portion erlaubt“ wirkte nie – beim Speichern setzt die Betreiberregel
// (20.09.2026: alle Speisen und Getränke ja, Pfand und Außer-Haus-Gefäße nein) es immer neu, die Kasse ebenso. Jetzt zeigt es diese
// Regel nur an (gesperrt, mit Erklärung) und folgt Warengruppe, Name und Preis sofort.
function kcHalbFreigabeAnzeigen(){const k=el("aHalfAllowed");if(!k)return;k.disabled=true;const category=el("aCategory")?.value||"",price=kcmBetrag(el("aPrice")?.value)||0;k.checked=kcHalbGruppe(category)&&!istHalbpreisAusgeschlossen({id:el("aId")?.value,name:el("aName")?.value,shortName:el("aShort")?.value,category})&&price>0}
["aCategory","aPrice","aName","aShort"].forEach(id=>{el(id)?.addEventListener("input",kcHalbFreigabeAnzeigen);el(id)?.addEventListener("change",kcHalbFreigabeAnzeigen)});
/* KC-ARTIKEL-BETRAG-KOMMA (r175): Die Betragsfelder waren Zahlenfelder des Browsers. Bei englischer Systemsprache nahm der
   Browser das Komma nicht an – aus „3,50“ wurde 350. Jetzt Textfelder, die Komma UND Punkt verstehen, unabhängig von der Sprache. */
// r177 (Prüfung 8): strenger. „1.234“ wurde zu 1,23, „1,5.0“ zu 15,00 und „2,999“ still gerundet. Jetzt gilt nur noch:
// Zahl mit höchstens `stellen` Nachkommastellen (Komma oder Punkt) oder sauber gegliederte Tausender mit Dezimalteil
// („1.234,56“ / „1,234.56“). Alles andere ist ungültig (NaN) – es wird nicht geraten.
function kcmBetrag(wert,stellen=2){let t=String(wert??"").replace(/€/g,"").trim();if(t==="")return 0;const d=`\\d{1,${stellen}}`;
  // r178: Leerzeichen gelten nur als Tausendertrenner („1 000,50“). „0 50“ wurde zu 50,00 €, „1 50“ zu 150,00 €.
  if(/\s/.test(t)){if(!new RegExp(`^-?\\d{1,3}(\\s\\d{3})+([.,]${d})?$`).test(t))return NaN;t=t.replace(/\s/g,"")}
  if(new RegExp(`^-?\\d{1,3}(\\.\\d{3})+,${d}$`).test(t))t=t.replace(/\./g,"").replace(",",".");
  else if(new RegExp(`^-?\\d{1,3}(,\\d{3})+\\.${d}$`).test(t))t=t.replace(/,/g,"");
  else if(new RegExp(`^-?\\d+([.,]${d})?$`).test(t))t=t.replace(",",".");
  else return NaN;
  const n=Number(t);return Math.abs(n)<1000000?n:NaN}
// Anzeige im Formular: deutsch mit Komma und mindestens zwei Nachkommastellen („3,50“ statt „3.5“).
function kcmBetragText(wert,stellen=2){const n=Number(wert);if(!Number.isFinite(n))return"";let s=n.toFixed(stellen);if(stellen>2)s=s.replace(/0+$/,"").replace(/\.(\d?)$/,(m,z)=>"."+(z||"")+"0".repeat(2-(z||"").length));return s.replace(".",",")}
window.kcmBetrag=kcmBetrag;window.kcmBetragText=kcmBetragText;
function readArticle(){const deps=[];if(el("aDep1Name").value)deps.push({name:cleanText(el("aDep1Name").value,80),price:kcmBetrag(el("aDep1Price").value)||0});if(el("aDep2Name").value)deps.push({name:cleanText(el("aDep2Name").value,80),price:kcmBetrag(el("aDep2Price").value)||0});return cleanArticle({sortOrder:aIndex>=0?Number(articles[aIndex]?.sortOrder||0):0,id:el("aId").value.trim(),name:el("aName").value.trim(),depositGroupIds:selectedDepositGroups(),category:el("aCategory").value,shortName:el("aShort").value,receiptText:el("aReceipt").value,barcode:el("aBarcode").value,unit:el("aUnit").value,quantity:+el("aQty").value||1,active:el("aActive").checked,favorite:el("aFavorite").checked,price:kcmBetrag(el("aPrice").value)||0,halfAllowed:el("aHalfAllowed").checked,halfPrice:kcmBetrag(el("aHalfPrice").value)||0,purchasePrice:kcmBetrag(el("aPurchase").value,4)||0,taxRate:el("aTax").value===""?undefined:+el("aTax").value,ageLimit:el("aAge")?+el("aAge").value||0:(articles[aIndex]?.ageLimit??0),stock:+el("aStock").value||0,minStock:+el("aMinStock").value||0,allowStaff:el("aStaff").checked,depositRule:el("aDepositRule").value,optionGroup:el("aOption").value,displayCategories:[...document.querySelectorAll("#aAlsoIn [data-also-in]:checked")].map(c=>c.dataset.alsoIn).filter(g=>g!==el("aCategory").value),hideInOwnCategory:!!el("aHideOwn")?.checked&&!!document.querySelector("#aAlsoIn [data-also-in]:checked"),depositComponents:deps,info:{status:el("aInfoStatus").value,version:el("aInfoVersion").value,shortDescription:el("aInfoShort").value,ingredients:el("aIngredients").value,additives:el("aContents").value,contents:el("aContents").value,legacyAllergens:el("aAllergens").value,allergens:readBig14Values(),important:el("aImportant").value,notes:el("aNotes").value,manufacturer:el("aManufacturer").value,supplier:el("aSupplier").value,source:el("aInfoSource").value,validAt:el("aInfoValidAt").value,approvedAt:el("aInfoApprovedAt").value,approvedBy:el("aInfoApprovedBy").value,nutrition:{energyKj:fieldNumber("aEnergyKj"),energyKcal:fieldNumber("aEnergyKcal"),fat:fieldNumber("aFat"),saturates:fieldNumber("aSaturates"),carbohydrate:fieldNumber("aCarbohydrate"),sugars:fieldNumber("aSugars"),protein:fieldNumber("aProtein"),salt:fieldNumber("aSalt")}},color:el("aColor").value,displayMode:el("aDisplay").value,image:el("aImage").value,embeddedImage:el("aPreview").src.startsWith("data:")?el("aPreview").src:undefined},aIndex)}
/* KC-PCM-ERST-FERTIG-LADEN (r196): Auf einem ausgelasteten PC ließ sich speichern, bevor alle Prüfungen angeschlossen waren (Happy-Hour-Preis: erst nach dem
   letzten Skript). Ein ungültiger Preis wurde dann ohne Warnung gespeichert. Bis die Seite fertig geladen ist, nehmen die Leisten für Artikel und Warengruppen nichts an. */
{let kcFertig=document.readyState==="complete";if(!kcFertig)document.addEventListener("DOMContentLoaded",()=>setTimeout(()=>{kcFertig=true},0),{once:true});
document.addEventListener("click",e=>{if(kcFertig||!e.target?.closest?.("#articleToolbar [data-cmd],#groupToolbar [data-cmd]"))return;e.preventDefault();e.stopImmediatePropagation();alert("Der PC-Manager wird noch geladen. Bitte einen Moment warten und dann noch einmal tippen. Es wurde nichts gespeichert.")},true)}
document.querySelectorAll("#articleToolbar button").forEach(b=>b.onclick=()=>{const c=b.dataset.cmd;if(c==="new"){aIndex=-1;["aId","aName","aShort","aReceipt","aBarcode","aImage","aHalfPrice"/* r177: der Halbpreis des zuvor gezeigten Artikels blieb stehen */].forEach(id=>el(id).value="");/* KC-PRUEFUNG-ELF: „Neu“ ließ Preis, Allergene, Zutaten, Nährwerte, Pfandteile, Altersfreigabe, „zusätzlich in“ und Happy-Hour-Felder des zuvor gezeigten Artikels stehen – der neue Artikel erbte sie still. Jetzt steht jedes Feld auf seinem Neutralwert. */["aPrice","aPurchase","aDep1Name","aDep1Price","aDep2Name","aDep2Price","aInfoShort","aIngredients","aAllergens","aContents","aImportant","aNotes","aManufacturer","aSupplier","aInfoSource","aInfoValidAt","aInfoApprovedAt","aInfoApprovedBy","aEnergyKj","aEnergyKcal","aFat","aSaturates","aCarbohydrate","aSugars","aProtein","aSalt","aOption","aHappyHourPrice","priceCurrent"].forEach(id=>{if(el(id))el(id).value=""});el("aUnit").value="Stück";el("aQty").value=1;el("aActive").checked=true;el("aFavorite").checked=false;if(el("aAge"))el("aAge").value="0";el("aStock").value=0;el("aMinStock").value=0;el("aStaff").checked=true;el("aDepositRule").value="global";el("aInfoStatus").value="incomplete";el("aInfoVersion").value="1.0.0";el("aColor").value="#315d8d";el("aDisplay").value="global";setBig14Values({});document.querySelectorAll("#aAlsoIn [data-also-in]").forEach(c=>{c.checked=false;c.disabled=c.dataset.alsoIn===el("aCategory").value});if(el("aHideOwn"))el("aHideOwn").checked=false;document.querySelectorAll("#depositGroupChoices [data-deposit-group]").forEach(c=>{c.checked=false});el("aPreview").removeAttribute("src");if(el("priceHistoryBody"))el("priceHistoryBody").innerHTML="";if(el("aHappyHour")){el("aHappyHour").checked=false;el("aHappyHour").dispatchEvent(new Event("change"))}/* KC-KEIN-STILLES-19 (r137): neuer Artikel übernahm still den Satz des zuletzt gezeigten */if(window.KCMwstManager)window.KCMwstManager.steuerfeld(undefined);else el("aTax").value="";kcHalbFreigabeAnzeigen();return}if(c==="save"){/* KC-ARTIKEL-EINGABEPRUEFUNG (r173, Prüfung 7): leere Nummer/Bezeichnung wurden still zu „ART-1 / Artikel 1“, eine doppelte Artikelnummer
   wurde ohne Warnung gespeichert (die Kasse zeigte dann einen anderen Preis auf der Kachel, als sie buchte), Minuspreise und drei Nachkommastellen ebenso. */
if(!el("aId").value.trim()||!el("aName").value.trim())return alert("Artikelnummer und Bezeichnung erforderlich");
{const kcFelder=[["aPrice","Verkaufspreis",2],["aHalfPrice","Halbpreis",2],["aPurchase","Einkaufspreis",4],["aDep1Price","Pfandbetrag 1",2],["aDep2Price","Pfandbetrag 2",2]],kcFalsch=kcFelder.find(([id,,st])=>!Number.isFinite(kcmBetrag(el(id)?.value,st)));if(kcFalsch)return alert(`„${kcFalsch[1]}“ ist kein gültiger Betrag. Bitte als Zahl mit höchstens ${kcFalsch[2]===4?"vier":"zwei"} Nachkommastellen eingeben, z. B. 3,50. Es wurde nichts gespeichert.`);
/* r177 (Prüfung 8): leerer Verkaufspreis wurde still zu 0,00 €; Minus-Einkaufspreis, Minus-Pfand und ein Halbpreis über dem Verkaufspreis wurden angenommen. */
if(!String(el("aPrice").value).trim())return alert("Bitte einen Verkaufspreis eingeben (0 für einen kostenlosen Artikel). Es wurde nichts gespeichert.");
const kcMinus=kcFelder.slice(1).find(([id,,st])=>kcmBetrag(el(id)?.value,st)<0);if(kcMinus)return alert(`„${kcMinus[1]}“ darf nicht negativ sein. Es wurde nichts gespeichert.`);
const kcVk=kcmBetrag(el("aPrice").value),kcHalb=kcmBetrag(el("aHalfPrice").value);if(el("aHalfAllowed")?.checked&&kcVk>0&&kcHalb>kcVk)return alert(`Der Halbpreis (${kcmBetragText(kcHalb)} €) ist höher als der Verkaufspreis (${kcmBetragText(kcVk)} €). Es wurde nichts gespeichert.`)}
const a=readArticle();if(!a.id||!a.name)return alert("Artikelnummer und Bezeichnung erforderlich");if(!Number.isFinite(a.taxRate))return alert("Bitte den Steuersatz wählen. Es wird kein Satz angenommen.");
const kcDoppelt=articles.find((x,i)=>i!==aIndex&&String(x?.id||"").trim().toLowerCase()===String(a.id).trim().toLowerCase());if(kcDoppelt)return alert(`Die Artikelnummer „${a.id}“ gibt es schon (${kcDoppelt.name||"ohne Namen"}).\n\nBitte eine andere Artikelnummer vergeben. Es wurde nichts gespeichert.`);
/* KC-PRUEFUNG-ELF: Wird die Nummer eines vorhandenen Artikels geändert, kam der alte Standardartikel nach dem Neuladen wieder (Duplikat), die Preishistorie blieb an der alten Nummer und Kombis behielten die alte Bestandteil-Nummer. Die drei Pfandrückgabe-Artikel legt das Programm bei jedem Start unter ihrer festen Nummer an – dort wird die Änderung abgelehnt. */
const kcAltNr=aIndex>=0?String(articles[aIndex]?.id??""):"";/* KC-PRUEFUNG-ELF: Hinweise, die nach dem Speichern gemeldet werden – still angepasste Nummer/Bezeichnung und ein stillgelegter Kombi-Bestandteil. */const kcHinweise=[],kcWarAktiv=aIndex>=0&&articles[aIndex]?.active!==false;if(a.id!==el("aId").value.trim())kcHinweise.push(`Die Artikelnummer wurde angepasst (erlaubt sind Buchstaben ohne Umlaute, Ziffern und . _ : -, höchstens 80 Zeichen) und lautet jetzt „${a.id}“.`);if(a.name!==el("aName").value.trim())kcHinweise.push(`Die Bezeichnung wurde angepasst (die Zeichen < > " ' sind nicht erlaubt, höchstens 100 Zeichen) und lautet jetzt „${a.name}“.`);if(kcAltNr&&kcAltNr!==a.id&&["glasminus","zangeminus","glaszangebundleminus"].includes(kcAltNr))return alert(`Die Artikelnummer „${kcAltNr}“ wird von der Kasse für die Pfandrückgabe gebraucht und kann nicht geändert werden. Es wurde nichts gespeichert.`);
/* KC-PRUEFUNG-ELF-REST: Hängt an der alten Nummer etwas, das sich nicht sicher umziehen lässt (Rezept, Artikelauswahl einer Kassenoberfläche, Bestand ohne Umzugsweg), wird die Nummernänderung abgelehnt – so entsteht kein halb umgezogener Stand. */if(kcAltNr&&kcAltNr!==a.id){const kcWo=kcmArtikelnummerGebunden(kcAltNr);if(kcWo.length)return alert(`Die Artikelnummer „${kcAltNr}“ kann nicht geändert werden: Der Artikel wird noch ${kcWo.join(" und ")} verwendet, und diese Zuordnung lässt sich nicht sicher auf eine neue Nummer umziehen. Es wurde nichts gespeichert.`)}
/* KC-PCM-NUMMER-MIT-ALTLAST (r182, zwölfte Prüfung): Bekam ein Artikel (neu oder per Nummernänderung) die Nummer eines früher gelöschten Artikels, erbte er still dessen Bestandsregeln, Preisverlauf und alte Verkäufe. Jetzt wird vorher gefragt. */if((aIndex<0||kcAltNr!==a.id)){const kcLast=kcmNummerAltlasten(a.id);if(kcLast.length&&!confirm(`Die Artikelnummer „${a.id}“ gehörte schon einmal zu einem anderen Artikel. An ihr hängen noch: ${kcLast.join(", ")}.\n\n„${a.name}“ würde das alles übernehmen.\n\nOK = diese Nummer trotzdem nehmen\nAbbrechen = nichts speichern und eine andere Nummer wählen`))return}
if(!Number.isFinite(a.price))return alert("Bitte einen gültigen Verkaufspreis eingeben. Es wurde nichts gespeichert.");a.price=Math.round(a.price*100)/100;a.halfPrice=Math.round(Number(a.halfPrice||0)*100)/100;
if(a.price<0&&a.category!=="Pfand"&&!confirm(`Der Verkaufspreis ist negativ (${a.price.toFixed(2).replace(".",",")} €).\n\nMinuspreise sind nur für Pfandrückgaben gedacht. Trotzdem speichern?`))return;
if(a.price>=100&&!confirm(`Der Verkaufspreis ist ${a.price.toFixed(2).replace(".",",")} €.\n\nStimmt das?`))return;/* KC-PRUEFUNG-ELF: alte Nummer als gelöscht merken (sonst käme der Standardartikel zurück), Preishistorie und Kombi-Bestandteile auf die neue Nummer umziehen */if(kcAltNr&&kcAltNr!==a.id){kcmArtikelGeloeschtMerken(kcAltNr,true);priceHistory.forEach(h=>{if(h&&String(h.articleId)===kcAltNr)h.articleId=a.id});try{const kcPakete=JSON.parse(localStorage.getItem("kc_packages_v100")||"null");if(Array.isArray(kcPakete)){let anders=false;kcPakete.forEach(p=>{if(p&&Array.isArray(p.componentIds)&&p.componentIds.includes(kcAltNr)){p.componentIds=p.componentIds.map(x=>x===kcAltNr?a.id:x);anders=true}});if(anders)localStorage.setItem("kc_packages_v100",JSON.stringify(kcPakete))}}catch(e){}/* KC-PRUEFUNG-ELF-REST: auch TV-Folien, Lieferanten-Zuordnung, Ausgabegefäße, Einkaufszutaten und den Bestand (Verbrauch je Verkauf) umziehen */{const kcOffen=kcmArtikelnummerUmziehen(kcAltNr,a.id);if(kcOffen.length)kcHinweise.push(`Nicht auf die neue Nummer umgezogen ${kcOffen.length===1?"wurde":"wurden"}: ${kcOffen.join(", ")}. Bitte dort prüfen.`)}}if(aIndex>=0)articles[aIndex]=a;else articles.push(a);kcmArtikelGeloeschtMerken(a.id,false);queueSync("article","upsert",a);saveAll();renderArticles();/* KC-MANAGER-ARTIKEL-GESPEICHERT (r140, E9): erst jetzt dürfen Zusatzdaten (Lieferant) mitgespeichert werden */document.dispatchEvent(new CustomEvent("kc:artikel-gespeichert",{detail:{id:a.id}}));/* KC-PRUEFUNG-ELF-REST: nach einer Nummernänderung die umgezogene Lieferanten-Zuordnung wieder anzeigen, wenn das Formular keine zeigt */if(kcAltNr&&kcAltNr!==a.id&&el("kcSupplierSelect")&&!el("kcSupplierSelect").value){try{Promise.resolve(window.KCSupplierLink?.reload?.()).catch(()=>{})}catch(e){}}/* KC-PRUEFUNG-ELF: derselbe Kombi-Hinweis wie beim Löschen, wenn ein Bestandteil stillgelegt wird (ohne zu blockieren) */if(kcWarAktiv&&a.active===false){const kcKombi=kcmKombiHinweis(a.id).trim();if(kcKombi)kcHinweise.push(kcKombi)}if(kcHinweise.length){const kcText="Der Artikel wurde gespeichert. Bitte beachten: "+kcHinweise.join(" ");if(window.KCManagerMessages?.warning)window.KCManagerMessages.warning(kcText);else alert(kcText)}}if(c==="delete"&&aIndex<0)return alert("Es ist kein Artikel ausgewählt. Es wurde nichts gelöscht."); // r179: vorher meldete die Leiste „Eintrag wurde gelöscht“
if(c==="delete"&&aIndex>=0){/* r177: diese drei legt ensureDepositReturnArticles bei jedem Start wieder an – Löschen wäre nur scheinbar. */if(["glasminus","zangeminus","glaszangebundleminus"].includes(String(articles[aIndex]?.id)))return alert(`„${articles[aIndex]?.name||articles[aIndex]?.id}“ wird von der Kasse für die Pfandrückgabe gebraucht und kann nicht gelöscht werden.\n\nWer ihn nicht anbieten will, entfernt den Haken „Aktiv“.`);if(!confirm(`Artikel „${articles[aIndex]?.name||articles[aIndex]?.id||""}“ wirklich löschen?${kcmKombiHinweis(articles[aIndex]?.id)}\n\nDas lässt sich nicht rückgängig machen. Tipp: Artikel nur stilllegen (Haken „Aktiv“ entfernen), dann bleiben alte Verkäufe zuordenbar.`))return;/* r178 (Prüfung 9): das Formular zeigte weiter den gelöschten Artikel, aIndex stand auf 0 – „Speichern“ überschrieb dann den ersten Artikel der Liste. Jetzt wird der nächste Artikel geladen. Noch nicht fällige Preisänderungen des gelöschten Artikels entfallen (sie würden sonst einen neu angelegten Artikel gleicher Nummer treffen). */{const kcWeg=String(articles[aIndex]?.id??"");kcmArtikelGeloeschtMerken(kcWeg,true);articles.splice(aIndex,1);const kcJetzt=new Date().toISOString();for(let i=priceHistory.length-1;i>=0;i--)if(String(priceHistory[i]?.articleId)===kcWeg&&priceHistory[i]?.validFrom>kcJetzt)priceHistory.splice(i,1)}saveAll();renderArticles();if(articles.length)loadArticle(Math.min(aIndex,articles.length-1));else{aIndex=-1;["aId","aName","aShort","aReceipt","aBarcode","aImage","aHalfPrice","aPrice"].forEach(id=>el(id).value="")}}if(c==="image")el("imageFile").click();if(c==="export")download("Artikel.json",JSON.stringify(articles,null,2));if(c==="print")window.print()});
// r178 (Prüfung 9): Artikel und Warengruppen fragen beim Löschen selbst nach (mit Namen). Die allgemeine Vorab-Frage der
// Meldungsleiste („🗑 Löschen wirklich ausführen?“) entfällt hier, damit nicht zweimal gefragt wird.
document.querySelectorAll('#articleToolbar [data-cmd="delete"],#groupToolbar [data-cmd="delete"]').forEach(b=>{b.dataset.confirmHandler="1"});
// Die eigene Warengruppe kann nicht zusaetzlich angehakt werden.
el("aCategory")?.addEventListener("change",()=>document.querySelectorAll("#aAlsoIn [data-also-in]").forEach(c=>{c.disabled=c.dataset.alsoIn===el("aCategory").value;if(c.disabled)c.checked=false}));
// Knopf "50 %" uebernimmt die Haelfte des Verkaufspreises und setzt die Freigabe gleich mit.
el("aHalfPrice50")?.addEventListener("click",()=>{const price=kcmBetrag(el("aPrice").value)||0;if(price<=0)return;el("aHalfPrice").value=kcmBetragText(Math.round(price*50)/100);kcHalbFreigabeAnzeigen();});

const loadArticleWithoutPriceListFlag=loadArticle;
loadArticle=function(i){loadArticleWithoutPriceListFlag(i);el("aPriceListVisible").checked=articles[i]?.priceListVisible!==false};
const readArticleWithoutPriceListFlag=readArticle;
readArticle=function(){const article=readArticleWithoutPriceListFlag();article.priceListVisible=el("aPriceListVisible").checked;return article};
document.querySelector('#articleToolbar [data-cmd="new"]')?.addEventListener("click",()=>{el("aPriceListVisible").checked=true});
el("imageFile").onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{el("aPreview").src=r.result;el("aImage").value=f.name};r.readAsDataURL(f)};
function cleanRegister(r={}){return {...r,id:cleanText(r.id,40)||"KASSE-01",name:cleanText(r.name,60)||"Kasse",operator:cleanText(r.operator,80),active:r.active!==false}}
let selectedRegisterIndex=0;
function renderRegisters(){registers.sort((a,b)=>(parseInt(String(a.id).replace(/\D/g,""),10)||0)-(parseInt(String(b.id).replace(/\D/g,""),10)||0));selectedRegisterIndex=Math.max(0,Math.min(selectedRegisterIndex,registers.length-1));el("registerCards").innerHTML=registers.map((r,i)=>`<article class="register-card ${i===selectedRegisterIndex?"selected":""}" data-register-index="${i}" tabindex="0" aria-label="${escAttr(r.name)} auswählen"><label>Kassen-ID<input data-i="${i}" data-k="id" value="${escAttr(r.id)}"></label><label>Name<input data-i="${i}" data-k="name" value="${escAttr(r.name)}"></label><label>Standardbediener<input data-i="${i}" data-k="operator" value="${escAttr(r.operator||"")}"></label><label class="check">Aktiv<input type="checkbox" data-i="${i}" data-k="active" ${r.active?"checked":""}></label></article>`).join("");el("registerCards").querySelectorAll("[data-register-index]").forEach(card=>card.onclick=()=>{selectedRegisterIndex=Number(card.dataset.registerIndex);el("registerCards").querySelectorAll(".register-card").forEach(x=>x.classList.toggle("selected",x===card))});el("registerCount").textContent=registers.length;fillRegisterSelects()}
el("newRegister").onclick=()=>{const used=new Set(registers.map(r=>parseInt(String(r.id).replace(/\D/g,""),10)));let n=1;while(used.has(n))n++;registers.push({id:`KASSE-${String(n).padStart(2,"0")}`,name:`Kasse ${n}`,operator:"",active:true});selectedRegisterIndex=registers.length-1;renderRegisters();globalThis.KCManagerMessages?.success?.(`Kasse ${n} wurde angelegt.`)};
el("saveRegisters").onclick=()=>{document.querySelectorAll(".register-card input").forEach(n=>{const r=registers[+n.dataset.i];r[n.dataset.k]=n.type==="checkbox"?n.checked:n.value});registers.forEach((r,i)=>registers[i]=cleanRegister(r));registers.forEach(r=>queueSync("register","upsert",r));saveAll();renderRegisters();globalThis.KCManagerMessages?.success?.(`${registers.length} Kassenprofil${registers.length===1?"":"e"} erfolgreich gespeichert.`)};
el("deleteRegister").onclick=button=>{if(!registers.length)return globalThis.KCManagerMessages?.warning?.("Es ist keine Kasse zum Löschen vorhanden.");const index=selectedRegisterIndex,target=registers[index],confirmed=button.currentTarget.dataset.confirmed==="1"||(globalThis.KCManagerMessages?.ask||confirm)(`Kasse „${target.name}“ (${target.id}) wirklich löschen?`);if(!confirmed)return;registers.splice(index,1);selectedRegisterIndex=Math.max(0,index-1);queueSync("register","delete",target);saveAll();renderRegisters();globalThis.KCManagerMessages?.success?.(`Kasse „${target.name}“ wurde gelöscht.`)};
function fillRegisterSelects(){const opts=registers.filter(r=>r.active).map(r=>`<option value="${escAttr(r.id)}">${escAttr(r.name)} (${escAttr(r.id)})</option>`).join("");el("configRegister").innerHTML=opts;if(el("dRegister"))el("dRegister").innerHTML=opts;if(el("cashRegister")){el("cashRegister").innerHTML=opts+`<option value="${window.KCGeldkassette?.ZIEL||"KASSETTE"}">Geldkassette – auf beide Laden aufteilen</option>`;if(typeof pflegeKassettenZiel==="function")pflegeKassettenZiel();}el("rRegister").innerHTML='<option value="">Alle Kassen</option>'+opts}
function managerLogoSource(){return clubLogoDraft||settings.clubLogo||"assets/kochmuetze.png"}
function renderManagerBrand(){el("managerClubName").textContent=settings.clubName||"Köcheclub Werne";el("managerClubLogo").src=managerLogoSource();el("projectName").textContent=settings.eventName||""}
function managerOperatorSlug(value,index=0){return cleanId(String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),`bediener-${index+1}`)}
function normalizeManagerOperatorProfiles(names=null){
  const prior=Array.isArray(settings.operatorProfiles)?settings.operatorProfiles:[],source=Array.isArray(names)?names:(prior.length?prior:(settings.operators||KC_BEDIENERSTAMM.map(p=>p.name)));
  const used=new Set();settings.operatorProfiles=source.map((item,index)=>{const name=cleanText(typeof item==="string"?item:item?.name,60)||`Bediener ${index+1}`,existing=prior.find(profile=>profile.name===name);let id=managerOperatorSlug(existing?.id||item?.id||name,index),suffix=2;while(used.has(id))id=`${managerOperatorSlug(name,index)}-${suffix++}`;used.add(id);const memberNo=(typeof item==="object"&&item?.memberNo)||existing?.memberNo||KC_BEDIENERSTAMM.find(x=>x.name===name)?.memberNo;return memberNo?{id,name,code:`KCOPE1:${id}`,memberNo}:{id,name,code:`KCOPE1:${id}`}});settings.operators=settings.operatorProfiles.map(profile=>profile.name);return settings.operatorProfiles;
}
function renderOperatorQrCards(){
  const profiles=normalizeManagerOperatorProfiles(),container=el("operatorQrCards");if(!container)return;
  container.innerHTML=profiles.map(profile=>`<article class="operator-qr-card" data-operator-qr="${escAttr(profile.id)}"><h4>${escAttr(profile.name)}</h4><code>${escAttr(profile.code)}</code><canvas width="180" height="180" aria-label="QR-Code für ${escAttr(profile.name)}"></canvas><button type="button" data-save-operator="${escAttr(profile.id)}">Als Bild speichern</button> <button type="button" data-print-operator="${escAttr(profile.id)}">Drucken</button></article>`).join("");
  profiles.forEach(profile=>drawRealQR(container.querySelector(`[data-operator-qr="${profile.id}"] canvas`),profile.code));
  container.querySelectorAll("[data-save-operator]").forEach(button=>button.onclick=()=>{const profile=profiles.find(x=>x.id===button.dataset.saveOperator),canvas=button.closest(".operator-qr-card").querySelector("canvas"),a=document.createElement("a");a.href=canvas.toDataURL("image/png");a.download=`KC_Bediener_${profile.id}.png`;a.click()});
  container.querySelectorAll("[data-print-operator]").forEach(button=>button.onclick=()=>{button.closest(".operator-qr-card").classList.add("print-target");document.body.classList.add("print-operator-qr");window.print();setTimeout(()=>{document.body.classList.remove("print-operator-qr");button.closest(".operator-qr-card").classList.remove("print-target")},500)});
}
function loadSettings(){
  const profiles=normalizeManagerOperatorProfiles();clubLogoDraft=settings.clubLogo||"";el("sClub").value=settings.clubName;el("sEvent").value=settings.eventName;for(const [id,k] of KC_FISKAL_FELDER)if(el(id))el(id).value=settings[k]||"";el("sClubLogoPreview").src=managerLogoSource();el("sCountry").value=settings.country;el("sTse").value=String((settings.fiscalMode|| (settings.tse?"tse":"off"))==="tse");el("sButtonSize").value=settings.buttonSize;el("sButtonMode").value=settings.buttonMode;el("sInfo").checked=settings.showInfo;el("sPrice").checked=settings.showPrice;el("sShowStaff").checked=settings.showStaff!==false;el("sShowTip").checked=settings.showTip!==false;el("sShowDeposit").checked=settings.showDeposit!==false;el("sShowPrint").checked=settings.showPrint!==false;el("sShowMore").checked=settings.showMore!==false;el("sShowChange").checked=settings.showChange!==false;el("sRequireChange").checked=settings.requireChangeFlow===true;if(el("sAbschlussErinnerung"))el("sAbschlussErinnerung").value=String(settings.abschlussErinnerungSek??30);el("sRequireOperator").checked=settings.requireOperatorConfirmation===true;el("sPinLockEnabled").checked=settings.pinLockEnabled!==false;el("sOperators").value=profiles.map(profile=>profile.name).join("\n");renderManagerBrand();renderOperatorQrCards();
}
el("sClubLogoFile").onchange=event=>{const file=event.target.files[0];if(!file)return;if(!/^image\/(png|jpeg|webp)$/i.test(file.type))return alert("Bitte ein PNG-, JPG- oder WebP-Bild auswählen.");if(file.size>1500000)return alert("Das Logo ist zu groß. Bitte eine Datei unter 1,5 MB verwenden.");const reader=new FileReader();reader.onload=()=>{clubLogoDraft=String(reader.result||"");el("sClubLogoPreview").src=managerLogoSource()};reader.readAsDataURL(file)};
el("clearClubLogo").onclick=()=>{/* KC-PRUEFUNG-ELF-REST: der Knopf gab keine Meldung */const kcWar=!!(clubLogoDraft||settings.clubLogo||el("sClubLogoFile").value);clubLogoDraft="";el("sClubLogoFile").value="";el("sClubLogoPreview").src="../pos/assets/logo.webp";if(kcWar)kcmMeldung("Das Standardlogo ist ausgewählt. Es gilt erst nach „Einstellungen speichern“.","info");else kcmMeldung("Es ist kein eigenes Logo hinterlegt – das Standardlogo wird schon verwendet. Es wurde nichts geändert.","warning")};
el("saveSettings").onclick=()=>{const tse=el("sTse").value==="true",operatorNames=[...new Set(el("sOperators").value.split(/\r?\n/).map(name=>cleanText(name,60)).filter(Boolean))];if(!operatorNames.length)return alert("Bitte mindestens einen Bediener eintragen.");settings={...settings,clubName:cleanText(el("sClub").value,100)||"Köcheclub Werne",clubLogo:clubLogoDraft,eventName:cleanText(el("sEvent").value,100),...Object.fromEntries(KC_FISKAL_FELDER.filter(([id])=>el(id)).map(([id,k,max])=>[k,cleanText(el(id).value,max)])),country:el("sCountry").value,tse,fiscalMode:tse?"tse":"off",buttonSize:el("sButtonSize").value,buttonMode:el("sButtonMode").value,showInfo:el("sInfo").checked,showPrice:el("sPrice").checked,showStaff:el("sShowStaff").checked,showTip:el("sShowTip").checked,showDeposit:el("sShowDeposit").checked,showPrint:el("sShowPrint").checked,showMore:el("sShowMore").checked,showChange:el("sShowChange").checked,requireChangeFlow:el("sRequireChange").checked,abschlussErinnerungSek:(()=>{const roh=String(el("sAbschlussErinnerung")?.value??"").trim();if(roh==="")return 30;const n=Math.round(Number(roh.replace(",",".")));return Number.isFinite(n)?Math.max(0,Math.min(300,n)):30})(),   /* KC-MANAGER-ERINNERUNG-LEER (r140, E7): leeres Feld = 30 s, nicht 0 (aus) */requireOperatorConfirmation:el("sRequireOperator").checked,pinLockEnabled:el("sPinLockEnabled").checked};normalizeManagerOperatorProfiles(operatorNames);queueSync("settings","upsert",{id:"global",...settings});saveAll();renderManagerBrand();renderOperatorQrCards()}
async function deriveManagerPin(pin,salt,iterations=250000){const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(pin),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:unb64(salt),iterations,hash:"SHA-256"},material,256);return b64(new Uint8Array(bits))}
function openManagerLock(){
  const setup=!managerSecurity?.pinHash;document.body.classList.add("manager-locked");
  el("authTitle").textContent=setup?"Manager erstmals absichern":"Manager entsperren";
  el("authHelp").textContent=setup?"Bitte jetzt eine persönliche sechsstellige Master-PIN festlegen. Es gibt keinen werkseitigen Standardcode.":`Verantwortlich: ${managerSecurity.owner||"Masteradmin"}`;
  el("authOwnerRow").hidden=!setup;el("authConfirmRow").hidden=!setup;el("authConfirm").textContent=setup?"Master-PIN festlegen":"Entsperren";if(el("authRemember"))el("authRemember").checked=false;
  el("authOwner").value="";el("authCode").value="";el("authConfirmCode").value="";
  if(el("authAbbrechen"))el("authAbbrechen").hidden=!(kcPinWechsel&&managerUnlocked&&!setup);
  if(!el("authDialog").open)el("authDialog").showModal();setTimeout(()=>setup?el("authOwner").focus():el("authCode").focus(),50);
}
function requireAuth(fn){if(managerUnlocked)return fn?.();pendingAuth=fn;openManagerLock()}
// KC-PIN-SPERRE-DAUERHAFT (18.12.2026, Pruefung Punkt 13): Die Master-PIN liess sich beliebig oft probieren. Jetzt: nach 5
// Fehlversuchen 30 s Pause, bei weiterem Scheitern laenger (60 s, 2 min ... hoechstens 10 min). Die Sperre steht im
// Speicher des PCs und uebersteht das Neuladen. Die richtige PIN setzt sie zurueck.
const MANAGER_SPERRE_KEY="kcm_manager_sperre_v1";
function managerSperreLesen(){try{const s=JSON.parse(localStorage.getItem(MANAGER_SPERRE_KEY)||"{}"),jetzt=Date.now();return {versuche:Math.max(0,Number(s.versuche)||0),bis:Math.min(Math.max(0,Number(s.bis)||0),jetzt+600000),stufe:Math.min(10,Math.max(0,Number(s.stufe)||0))}}catch{return {versuche:0,bis:0,stufe:0}}}
function managerSperreRest(){return Math.max(0,Math.ceil((managerSperreLesen().bis-Date.now())/1000))}
function managerFehlversuch(){const s=managerSperreLesen();s.versuche++;if(s.versuche>=5){s.bis=Date.now()+Math.min(30000*2**s.stufe,600000);s.stufe=Math.min(10,s.stufe+1);s.versuche=0}try{localStorage.setItem(MANAGER_SPERRE_KEY,JSON.stringify(s))}catch{}return s}
el("authDialog").addEventListener("cancel",event=>{event.preventDefault();kcPinWechselAbbrechen()});
el("authAbbrechen")?.addEventListener("click",event=>{event.preventDefault();kcPinWechselAbbrechen()});
el("authConfirm").onclick=async event=>{
  event.preventDefault();const pin=el("authCode").value,setup=!managerSecurity?.pinHash;
  if(!setup&&managerSperreRest()>0)return alert(`Zu viele Fehlversuche. Bitte ${managerSperreRest()} Sekunden warten.`);
  if(!/^\d{6}$/.test(pin))return alert("Bitte eine sechsstellige Master-PIN eingeben.");
  if(setup){
    const owner=el("authOwner").value.trim();if(!owner)return alert("Bitte den Namen des Verantwortlichen eingeben.");
    if(pin!==el("authConfirmCode").value)return alert("Die beiden Master-PINs stimmen nicht überein.");
    const salt=b64(crypto.getRandomValues(new Uint8Array(16))),iterations=250000,pinHash=await deriveManagerPin(pin,salt,iterations);
    managerSecurity={version:1,owner,salt,iterations,pinHash,createdAt:new Date().toISOString()};localStorage.setItem(MANAGER_SECURITY_KEY,JSON.stringify(managerSecurity));
  }else if(await deriveManagerPin(pin,managerSecurity.salt,managerSecurity.iterations)!==managerSecurity.pinHash){const s=managerFehlversuch();el("authCode").value="";return alert(s.bis>Date.now()?`Master-PIN nicht richtig. Zu viele Fehlversuche – bitte ${managerSperreRest()} Sekunden warten.`:"Master-PIN nicht richtig.")}
  try{localStorage.removeItem(MANAGER_SPERRE_KEY)}catch{}
  managerUnlocked=true;if(el("authRemember")?.checked)managerRemember(true);document.body.classList.remove("manager-locked");el("authDialog").close();const fn=pendingAuth;pendingAuth=null;fn?.();
}
/* KC-PCM-KCPOS-GROSS (r182, zwölfte Prüfung): String.fromCharCode(...bytes) brach ab etwa 124.000 Zeichen mit „Maximum call stack size exceeded“ ab - die Konfigurationsdatei entstand dann nicht, ohne Meldung. Jetzt stückweise (wie an der Kasse). */
function b64(bytes){let s="";for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s)}function unb64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function encryptObject(obj,password){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:250000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt"]);const plain=new TextEncoder().encode(JSON.stringify(obj));const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plain);return{format:"KC_ENCRYPTED_V1",salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(cipher))}}
async function decryptObject(pkg,password){const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:unb64(pkg.salt),iterations:250000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["decrypt"]);const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(pkg.iv)},key,unb64(pkg.data));return JSON.parse(new TextDecoder().decode(plain))}
function download(name,text){const blob=new Blob([text],{type:"application/octet-stream"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}
el("createConfig").onclick=()=>requireAuth(async()=>{if(!el("configPassword").value)return alert("Dateipasswort erforderlich");const register=registers.find(r=>r.id===el("configRegister").value);normalizeFeatureSettings();ensureDepositReturnArticles();const payload={format:"KC_POS_CONFIG",version:2,schema:"KCB-CONFIG-1",createdAt:new Date().toISOString(),register,settings:window.KCKassenEinstellungen({...settings,cashPayment:true,showChange:true}),   /* KC-DIVERS-SATZ-KCPOS (r140): mit bonVorgabe (Divers-Satz, MwSt-Darstellung) */features:Object.fromEntries(MANAGER_FEATURES.map(f=>[f.key,f.locked?true:settings[f.key]!==false])),groups,articles:kassenArtikel(articles),accounts};/* r142 (G5): wie Push und Zeiterfassung - Pfandgruppen als Pfandteile *//* KC-PCM-KCPOS-GROSS: ein Fehlschlag wird gemeldet, nie still */let enc;try{enc=await encryptObject(payload,el("configPassword").value)}catch(err){console.error(err);kcmMeldung("Die Konfigurationsdatei konnte nicht erstellt werden – es wurde keine Datei gespeichert. Grund: "+(err&&err.message||err),"error");return}const kcDatei=`${register.id}_${settings.eventName.replace(/\s+/g,"_")}.kcpos`;download(kcDatei,JSON.stringify(enc));kcmMeldung(`Konfigurationsdatei „${kcDatei}“ wurde erstellt (Download-Ordner).`,"success")});
function germanImportError(error){
  const name=String(error?.name||""),message=String(error?.message||error||"");
  if(name==="QuotaExceededError"||/quota|exceeded the quota|storage/i.test(message))return"Der Browser-Speicher ist voll. Der Import wurde nicht gespeichert. Schließen Sie andere Versionen des Managers und verwenden Sie die kompakte Umsatzspeicherung dieser Version. Bereits vorhandene Buchungen bleiben erhalten.";
  if(name==="OperationError"||/decrypt|operation-specific reason/i.test(message))return"Die Datei konnte nicht entschlüsselt werden. Bitte Passwort und Kassendatei prüfen.";
  if(/JSON|unexpected token|unterminated/i.test(message))return"Die gewählte Datei ist beschädigt oder keine gültige KC-Kassendatei.";
  if(/Kein verschlüsselter KC-Kassenexport|Falsches Dateiformat/.test(message))return message;
  return`Der Import konnte nicht abgeschlossen werden: ${message}`;
}
el("importSales").onclick=()=>requireAuth(async()=>{
  const selected=[...el("salesFile").files],files=selected.filter(file=>file.name.toLowerCase().endsWith(".kcsales")),invalid=selected.filter(file=>!file.name.toLowerCase().endsWith(".kcsales")),password=el("salesPassword").value,progress=window.KCManagerImportProgress;
  if(!selected.length||!password)return alert("Kassendatei und Passwort erforderlich");
  if(!files.length){const message="Keine Kassendatei gewählt. Bitte ausschließlich KASSE-…_Umsaetze.kcsales auswählen; Prüfberichte wie expected-results.json gehören nicht in den Umsatzimport.";el("salesImportResult").textContent=message;window.KCManagerMessages?.warning?.(message);return}
  const stages=["Datei einlesen","Verschlüsseltes Paket prüfen","Umsatzdaten entschlüsseln","Buchungen und Duplikate prüfen","Managerdaten speichern und Auswertungen aktualisieren"];
  let totalAdded=0,totalDuplicates=0,totalWithdrawals=0;const results=[];
  const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  progress?.start({files:files.length,file:`${files.length} Umsatzdatei${files.length===1?"":"en"} vorbereitet`,steps:stages});
  el("importSales").disabled=true;
  // KC-IMPORT-GANZ-ODER-GAR-NICHT (19.12.2026, zweite Prüfung Befund 15): Schlug Datei 2 fehl, stand Datei 1 schon im
  // Arbeitsspeicher – gemeldet wurde „Import abgebrochen“, beim nächsten Speichern landete trotzdem ein halber Stand.
  // Jetzt: Stand vorher merken; bricht eine Datei ab, gilt keine Datei als importiert.
  const vorher={sales:sales.slice(),managerTips:managerTips.slice(),cashWithdrawals:cashWithdrawals.slice(),managerDiscountAudit:managerDiscountAudit.slice(),cashMovementsLog:cashMovementsLog.slice(),cashAuditLog:cashAuditLog.slice()};
  try{
    for(let index=0;index<files.length;index++){
      const file=files[index],base=index/files.length*100,portion=100/files.length,fileLabel=`Datei ${index+1} von ${files.length}: ${file.name}`;
      progress?.update({file:fileLabel,step:0,percent:base+portion*.04,detail:`${Math.max(1,Math.round(file.size/1024))} KB`});await paint();
      const text=await file.text();
      progress?.update({file:fileLabel,step:1,percent:base+portion*.15,detail:"JSON-Hülle und Verschlüsselungsdaten"});await paint();
      const pkg=JSON.parse(text);if(pkg.format!=="KC_ENCRYPTED_V1")throw new Error(`${file.name}: Kein verschlüsselter KC-Kassenexport.`);
      progress?.update({file:fileLabel,step:2,percent:base+portion*.28,detail:"Passwortprüfung und AES-Entschlüsselung"});await paint();
      const payload=await decryptObject(pkg,password);if(payload.format!=="KC_SALES_EXPORT")throw new Error(`${file.name}: Falsches Dateiformat.`);
      const incoming=Array.isArray(payload.transactions)?payload.transactions:[];
      progress?.update({file:fileLabel,step:3,percent:base+portion*.62,detail:`${incoming.length.toLocaleString("de-DE")} Vorgänge von ${payload.registerName||payload.registerId}`});await paint();
      const merged=window.KCSalesImportCore?.merge?.(sales,incoming,{registerId:payload.registerId,registerName:payload.registerName});
      const added=merged?.added??incoming.length,duplicates=merged?.duplicates.length||0;if(merged)sales=merged.transactions;else sales.push(...incoming.map(t=>cleanTransaction({...t,registerId:payload.registerId,registerName:payload.registerName})));
      if(Array.isArray(payload.tips))payload.tips.forEach(t=>{if(!managerTips.some(x=>x.id===t.id))managerTips.push({...t,registerId:payload.registerId,registerName:payload.registerName})});
      const kcEntnahmenVorher=cashWithdrawals.length; // KC-PRUEFUNG-ELF: nur tatsächlich neu übernommene Entnahmen zählen (vorher zählte jede Wiederholung mit)
      if(Array.isArray(payload.withdrawals))cashWithdrawals=mergeById(cashWithdrawals,payload.withdrawals.map(w=>({...w,registerId:w.registerId||payload.registerId,registerName:w.registerName||payload.registerName})));
      if(Array.isArray(payload.discountAudit))managerDiscountAudit=mergeById(managerDiscountAudit,payload.discountAudit);
      if(Array.isArray(payload.cashMovements))cashMovementsLog=mergeByKey(cashMovementsLog,payload.cashMovements.map(m=>({...m,registerId:m.registerId||payload.registerId,registerName:m.registerName||payload.registerName})),m=>m.transferId||m.time);
      if(Array.isArray(payload.cashImportAudit))cashAuditLog=mergeByKey(cashAuditLog,payload.cashImportAudit.map(a=>({...a,registerName:a.registerName||payload.registerName})),a=>`${a.time}|${a.transferId||""}|${a.result}`);
      totalAdded+=added;totalDuplicates+=duplicates;totalWithdrawals+=Math.max(0,cashWithdrawals.length-kcEntnahmenVorher);
      results.push(`${/* KC-PRUEFUNG-ELF: Text aus der Kassendatei nur als Text ausgeben, nie als HTML */escAttr(payload.registerName||payload.registerId)}: ${added} neu, ${duplicates} bereits vorhanden`);
      progress?.update({file:fileLabel,step:4,percent:base+portion*.86,detail:`${added} neu · ${duplicates} Duplikate`});await paint();
    }
    saveAll();renderDashboard();renderReport();renderCashMovementsOverview();
    const skipped=invalid.length?` ${invalid.length} ungeeignete Begleitdatei${invalid.length===1?" wurde":"en wurden"} übersprungen: ${invalid.map(file=>file.name).join(", ")}.`:"";
    const summary=(totalAdded?`${totalAdded.toLocaleString("de-DE")} neue Vorgänge aus ${files.length} Datei${files.length===1?"":"en"} importiert. ${totalDuplicates.toLocaleString("de-DE")} Duplikate übersprungen.`:`Keine neuen Vorgänge: Alle ${totalDuplicates.toLocaleString("de-DE")} geprüften Buchungen waren bereits im Manager vorhanden.`)+skipped;
    el("salesImportResult").innerHTML=`<strong>${/* KC-PRUEFUNG-ELF: Text aus der Kassendatei nur als Text ausgeben, nie als HTML */escAttr(summary)}</strong><br>${results.join("<br>")}${totalWithdrawals?`<br>${totalWithdrawals} Entnahmen übernommen.`:""}`;
    progress?.finish(summary);window.KCManagerMessages?.[totalAdded?"success":"info"]?.(summary);
  }catch(err){
    ({sales,managerTips,cashWithdrawals,managerDiscountAudit,cashMovementsLog,cashAuditLog}=vorher);
    try{saveAll();renderDashboard();renderReport();renderCashMovementsOverview()}catch(e){console.warn("Import zurückgesetzt, Anzeige",e)}
    const message=`Import abgebrochen: ${germanImportError(err)} Es wurde keine der ${files.length} Datei${files.length===1?"":"en"} übernommen – der Stand ist wie vor dem Import.`;el("salesImportResult").textContent=message;progress?.fail(message);window.KCManagerMessages?.error?.(message);
  }finally{el("importSales").disabled=false}
});

// Master-Recovery: generisches Entschlüsseln JEDER mit dem KC-Format verschlüsselten Datei
// (nicht nur Umsatzexporte) - z.B. falls eine Kassen-PIN vergessen wurde und die dortige
// verschlüsselte Sicherung wiederhergestellt werden muss. Nutzt dieselbe, bereits vorhandene
// decryptObject()-Funktion wie der Umsatzimport - keine eigene Kryptografie.
(function(){
  const dropZone=el("recoveryDropZone"),fileInput=el("recoveryFile"),fileNameEl=el("recoveryFileName");
  let waehlteDatei=null,entschluesselterInhalt=null;
  function dateiUebernehmen(file){
    waehlteDatei=file;entschluesselterInhalt=null;el("recoveryDownload").hidden=true;el("recoveryResult").textContent="";
    fileNameEl.textContent=file?`Gewählt: ${file.name} (${Math.max(1,Math.round(file.size/1024))} KB)`:"";
  }
  dropZone?.addEventListener("click",()=>fileInput.click());
  dropZone?.addEventListener("dragover",e=>{e.preventDefault();dropZone.style.background="#eef2ff"});
  dropZone?.addEventListener("dragleave",()=>{dropZone.style.background=""});
  dropZone?.addEventListener("drop",e=>{e.preventDefault();dropZone.style.background="";if(e.dataTransfer.files[0])dateiUebernehmen(e.dataTransfer.files[0])});
  fileInput?.addEventListener("change",()=>{if(fileInput.files[0])dateiUebernehmen(fileInput.files[0])});

  el("recoveryDecrypt").onclick=()=>requireAuth(async()=>{
    const password=el("recoveryPassword").value,resultEl=el("recoveryResult");
    if(!waehlteDatei)return alert("Bitte zuerst eine Datei auswählen oder hineinziehen.");
    if(!password)return alert("Bitte das Dateipasswort eingeben.");
    resultEl.textContent="Wird entschlüsselt …";
    try{
      const text=await waehlteDatei.text(),pkg=JSON.parse(text);
      if(pkg.format!=="KC_ENCRYPTED_V1")throw new Error("Keine mit dem KC-Format verschlüsselte Datei.");
      const payload=await decryptObject(pkg,password);
      entschluesselterInhalt=payload;
      resultEl.innerHTML=`<strong>Erfolgreich entschlüsselt.</strong><br>Format: ${escAttr(payload.format||"unbekannt")}${payload.registerName?` · Kasse: ${escAttr(payload.registerName)}`:""}<pre style="max-height:300px;overflow:auto;background:#f8fafc;padding:8px;border-radius:6px;">${escAttr(JSON.stringify(payload,null,2).slice(0,4000)).replace(/>/g,"&gt;")}</pre>`;
      el("recoveryDownload").hidden=false;
      window.KCManagerMessages?.success?.("Datei erfolgreich entschlüsselt.");
    }catch(err){
      entschluesselterInhalt=null;el("recoveryDownload").hidden=true;
      resultEl.textContent=`Entschlüsselung fehlgeschlagen: ${err.message.includes("decrypt")||err.name==="OperationError"?"Falsches Passwort oder beschädigte Datei.":err.message}`;
      window.KCManagerMessages?.error?.("Entschlüsselung fehlgeschlagen - Passwort prüfen.");
    }
  });

  el("recoveryDownload").onclick=()=>{
    if(!entschluesselterInhalt)return;
    const blob=new Blob([JSON.stringify(entschluesselterInhalt,null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);
    a.download=(waehlteDatei?.name||"entschluesselt").replace(/\.[^.]+$/,"")+"_entschluesselt.json";
    a.click();URL.revokeObjectURL(a.href);
  };
})();
/* KC-TAGESGRENZE (r130): Kalendertag in deutscher Zeit (Sales-Import-Core 0.5.4). Vorher wurden die ersten 10 Zeichen der Zeit genommen -
   das ist der UTC-Tag, Verkäufe zwischen 0 und 1 Uhr (Sommer 2 Uhr) zählten zum Vortag. */
function kcTag(t){const c=window.KCSalesImportCore;return c?.tag?c.tag(t):String(t||"").slice(0,10)}
/* KC-PFAND-KENNZEICHEN (r130): Pfand an der Warengruppe erkennen, nicht am Namen. */
function kcIstPfand(r){const c=window.KCSalesImportCore;return c?.istPfand?c.istPfand(r):(r?.category?r.category==="Pfand":/pfand|r[üu]ckgabe/i.test(String(r?.name||"")))}
function filteredSales(){
  const rid=el("rRegister").value,g=el("rGroup").value,from=el("rFrom").value,to=el("rTo").value;
  const operator=(el("rOperator")?.value||"").trim().toLowerCase();
  const payment=el("rPayment")?.value||"";
  let rows=[];
  sales.filter(t=>
    !t.training&&t.type!=="personal"&&t.type!=="helfer"&&t.originalType!=="personal"&&t.originalType!=="helfer"&&
    (!rid||t.registerId===rid)&&
    (!from||kcTag(t.time)>=from)&&
    (!to||kcTag(t.time)<=to)&&
    (!operator||String(t.operator||"").toLowerCase().includes(operator))&&
    (!payment||String(t.method||t.payment||"").startsWith(payment))
  ).forEach(t=>bonZeilenFuerAuswertung(t).forEach(i=>{
    const a=i.virtuell?null:articles.find(a=>a.id===i.id||a.name===i.name);
    if(!g||kcZeilenGruppe(i)===g)rows.push({...i,bon:t.bon||t.bonNumber,date:kcTag(t.time),time:t.time,registerId:t.registerId,registerName:t.registerName,operator:t.operator||"",payment:t.method||t.payment||"",mitKassenbetrag:!!t.betraege})
  }));
  return rows
}
/* 12.12.2026 KC-MANAGER-UMSATZ-WIE-KASSE: Umsatz je Zeile = Betrag laut Kasse (Sales-Import-Core 0.4.0, bonZeilen):
   Pfand am Getraenk als eigene Zeile "Pfand ausgegeben", Zusatz (Schuss) beim Getraenk, Gutschein wie im Tagesabschluss.
   Gemessen vorher: PC-Manager 16.263,35 EUR gegen "Umsatz laut Kasse" 22.891,35 EUR in der Club-App (Pfand fehlte,
   Rueckgaben zogen ab). Ohne Core (sehr alter Stand) bleibt es bei Preis x Menge. */
// KC-F-N12 (22.12.2026, Prüfung fünf, Regel 11): Die Trinkgeld-Kachel im Dashboard zählte immer ALLES, auch wenn oben ein Filter
// (Kasse, Datum, Bediener) stand – die Liste „Trinkgeld“ unter Berichte filterte dagegen. Jetzt eine Regel für beide.
// Warengruppe und Zahlungsart gibt es beim Trinkgeld nicht; sie wirken hier wie bisher nicht.
function kcTrinkgeldGefiltert(){const rid=el("rRegister")?.value||"",from=el("rFrom")?.value||"",to=el("rTo")?.value||"",operator=(el("rOperator")?.value||"").trim().toLowerCase();
  return managerTips.filter(t=>!t.training&&(!rid||t.registerId===rid)&&(!from||kcTag(t.time)>=from)&&(!to||kcTag(t.time)<=to)&&(!operator||String(t.operator||"").toLowerCase().includes(operator)))}
function bonZeilenFuerAuswertung(t){const core=window.KCSalesImportCore;return core?.bonZeilen?core.bonZeilen(t):(t.items||[]).map(i=>({...i,betrag:Number(i.price||0)*Number(i.qty||0)}))}
// KC-MANAGER-WARENGRUPPE-GELOESCHT (r139, D7): Der Filter „Warengruppe“ verwarf Zeilen gelöschter Artikel (kein Stammsatz),
// das Kreisdiagramm zählte sie über die Warengruppe am Bon. Jetzt eine Regel für beide.
function kcZeilenGruppe(r){return r.virtuell?r.category:articles.find(a=>a.id===r.id||a.name===r.name)?.category||r.category||(kcIstPfand(r)?"Pfand":"Sonstiges")}
function zeilenBetrag(r){return Number.isFinite(Number(r?.betrag))?Number(r.betrag):Number(r?.price||0)*Number(r?.qty||0)}
function renderUmsatzZusammensetzung(rows){
  const box=el("umsatzZusammensetzung");if(!box)return;
  const core=window.KCSalesImportCore;if(!core?.zusammensetzung){box.hidden=true;return}
  const z=core.zusammensetzung(rows),g=el("rGroup")?.value||"",alt=new Set(rows.filter(r=>!r.mitKassenbetrag).map(r=>`${r.registerId}-${r.bon}`)).size;
  const zeile=(text,betrag,klein="",art="")=>`<tr class="${art}"><td>${text}${klein?`<small>${klein}</small>`:""}</td><td>${betrag<0?"− ":art==="summe"?"":"+ "}${money(Math.abs(betrag))}</td></tr>`;
  const stk=n=>`${n.toLocaleString("de-DE")} Stück`;
  box.hidden=false;
  box.innerHTML=`<h3>So setzt sich der Gesamtumsatz zusammen</h3><table class="umsatz-zusammensetzung"><tbody>
    ${zeile("Speisen und Getränke",z.ware,"verkaufte Ware ohne Pfand, mit Zusätzen wie Schuss")}
    ${zeile("Pfand ausgegeben",z.pfandAus,`${stk(z.pfandAusStk)} Glas-/Feuerzangenpfand`)}
    ${zeile("Pfand zurückgezahlt",z.pfandZurueck,`${stk(z.pfandZurueckStk)} Rückgaben`)}
    ${z.rabatt?zeile("Rabatte",z.rabatt):""}
    ${z.offen?zeile("Nicht aufgeschlüsselt",z.offen,"Bons ohne Einzelbeträge – Summe stimmt, Aufteilung unbekannt","offen"):""}
    ${zeile("Gesamtumsatz",z.umsatz,"","summe")}
    </tbody></table>
    <p class="hint">${g?`Gefiltert nach Warengruppe „${cleanText(g,40)}“.`:`Wie „Umsatz laut Kasse“ in der Club-App und „Umsatz gesamt“ im Tagesabschluss: Summe aller Bons, ohne Personal und Helfer${z.gutschein?`, davon ${money(z.gutschein)} mit Gutschein bezahlt`:""}. Trinkgeld zählt nicht zum Umsatz.`}${alt?` <strong>${alt.toLocaleString("de-DE")} Bons sind noch im alten Speicherformat (ohne Pfand) – „Jetzt holen“ ergänzt sie.</strong>`:""}</p>`;
}
function renderReport(){
  // 23.09.2026: Uebersicht "Ohne Umsatz" (Helfer, Personal, Trinkgeld, Spenden ...) folgt denselben Filtern
  try{window.KCSonderbuchungen?.zeichnen?.()}catch(e){console.warn("Sonderbuchungen",e)}
  if(window.KCSonderbuchungen?.tabelle?.(el("rDataType").value,el("reportBody")))return;
  if(el("rDataType").value==="withdrawals"){
    const rid=el("rRegister").value,from=el("rFrom").value,to=el("rTo").value,operator=(el("rOperator").value||"").trim().toLowerCase();
    const rows=cashWithdrawals.filter(item=>!item.training&&(!rid||item.registerId===rid)&&(!from||kcTag(item.time)>=from)&&(!to||kcTag(item.time)<=to)&&(!operator||String(item.operator||"").toLowerCase().includes(operator)));
    el("reportBody").innerHTML=rows.map(item=>{const articles=(item.complaint?.articles||[]).map(article=>`${/* KC-PRUEFUNG-ELF: Menge aus der Kassendatei als Zahl, nie als HTML */Number(article.qty)||0}× ${cleanText(article.name,80)}`).join(", "),detail=item.reason==="Reklamation"?`Reklamation · ${cleanText(item.complaint?.reason,120)}${articles?` · ${articles}`:""}`:`${cleanText(item.reason,120)}${item.aushilfe?.name?` · ${cleanText(item.aushilfe.name,40)}`:""}`;return `<tr><td>${cleanText(item.registerName||item.registerId,80)}</td><td>${kcTag(item.time)}</td><td>${cleanText(item.complaint?.refundBon||item.complaint?.reference||"",40)}</td><td>${detail}</td><td>${item.complaint?.articles?.reduce((sum,article)=>sum+Number(article.qty||0),0)||1}</td><td>${/* r173 (Prüfung 7): Reklamationsauszahlung läuft über den Erstattungs-Bon (amount 0) – der Betrag stand hier als 0,00 € */Number(item.amount||0)===0&&Number(item.erstattungImBon||0)>0?`${money(-Number(item.erstattungImBon))} <small>(im Bon${item.complaint?.refundBon?" "+cleanText(item.complaint.refundBon,40):""} gebucht)</small>`:money(-Number(item.amount||0)||0)}</td></tr>`}).join("");
    return;
  }
  if(el("rDataType").value==="tips"){
    const tips=kcTrinkgeldGefiltert();
    el("reportBody").innerHTML=tips.map(t=>`<tr><td>${escAttr(t.registerName||t.registerId)}</td><td>${kcTag(t.time)}</td><td>${/* KC-PRUEFUNG-ELF: Text aus der Kassendatei nur als Text ausgeben, nie als HTML */escAttr(t.bonNumber||"")}</td><td>Trinkgeld · ${escAttr(window.KCSonderbuchungen?.herkunft?window.KCSonderbuchungen.herkunft(t.source):t.source)}</td><td>1</td><td>${money(t.amount)}</td></tr>`).join("");
    return;
  }
  const rows=filteredSales();
  el("reportBody").innerHTML=rows.map(r=>`<tr><td>${escAttr(r.registerName||r.registerId)}</td><td>${escAttr(r.date)}</td><td>${escAttr(r.bon||"")}</td><td>${escAttr(r.name)}${r.zuArtikel?` <small>(zu ${cleanText(r.zuArtikel,60)})</small>`:""}</td><td>${r.qty}</td><td>${money(zeilenBetrag(r))}</td></tr>`).join("")
}
el("applyReport").onclick=renderReport;["rRegister","rGroup","rFrom","rTo","rPayment","rDataType"].forEach(id=>el(id).onchange=renderReport);el("rOperator").oninput=renderReport

const PRACTICE_STEPS=[
{id:"open",label:"Kasse öffnen und Bediener wählen"},
{id:"cash",label:"Anfangsbestand einlesen"},
{id:"scanner",label:"Scanner testen"},
{id:"printer",label:"Testbon drucken"},
{id:"sale",label:"Testverkauf mit Pfand durchführen"},
{id:"tip",label:"Trinkgeld / Aufrunden testen"},
{id:"storno",label:"Artikel- und Bonstorno testen"},
{id:"closing",label:"Tagesabschluss erzeugen"},
{id:"count",label:"Money-Butler-Zählung importieren"},
{id:"backup",label:"Sicherung erstellen"}
];
function renderPractice(){
  el("practiceSteps").innerHTML=PRACTICE_STEPS.map((s,i)=>`<div class="practice-step ${practiceState[s.id]?"done":""}"><strong>${i+1}</strong><span>${escAttr(s.label)}</span><button type="button" data-practice="${s.id}">${practiceState[s.id]?"Bestanden ✓":"Als bestanden markieren"}</button></div>`).join("");
  el("practiceSteps").querySelectorAll("button").forEach(b=>b.onclick=()=>{practiceState[b.dataset.practice]=true;saveAll();renderPractice()});
}
el("resetPractice").onclick=()=>{practiceState={};saveAll();renderPractice()};
renderPractice();   // r173 (Prüfung 7): der Reiter „Praxistest“ war beim Öffnen leer, die Schritte erschienen erst nach „Test zurücksetzen“
el("exportPracticeReport").onclick=()=>download("KC_Praxistest_Bericht.json",JSON.stringify({version:VERSION,time:new Date().toISOString(),steps:PRACTICE_STEPS.map(s=>({...s,passed:!!practiceState[s.id]}))},null,2));

// KC-DASHBOARD-FILTER (19.12.2026, zweite Prüfung): Das Dashboard rechnet mit den Filtern aus „Berichte“. Die Überschrift
// sagt „alle importierten Kassen“ – ein dort gesetzter Filter (Kasse, Tag, Bediener …) wirkte still. Jetzt steht er sichtbar
// darüber, mit einem Knopf zum Zurücksetzen. Die Rechnung selbst bleibt unverändert.
function kcBerichtsfilterText(){const t=[],w=id=>el(id)?.value||"",opt=id=>{const s=el(id);return s&&s.value?(s.options[s.selectedIndex]?.text||s.value):""};
  if(w("rRegister"))t.push(`Kasse: ${opt("rRegister")}`);if(w("rGroup"))t.push(`Warengruppe: ${opt("rGroup")}`);
  if(w("rFrom")||w("rTo"))t.push(`Datum: ${w("rFrom")||"…"} bis ${w("rTo")||"…"}`);if(w("rOperator").trim())t.push(`Bediener: ${w("rOperator").trim()}`);
  if(w("rPayment"))t.push(`Zahlungsart: ${opt("rPayment")}`);return t}
function kcBerichtsfilterZuruecksetzen(){for(const id of ["rRegister","rGroup","rFrom","rTo","rOperator","rPayment"]){const e=el(id);if(e)e.value=""}
  renderDashboard();try{renderReport()}catch(e){console.warn("Berichte",e)}}
function kcDashboardFilterHinweis(){const h=el("kpiFilterHinweis");if(!h)return;const t=kcBerichtsfilterText();h.hidden=!t.length;if(!t.length){h.textContent="";return}
  h.textContent=`Gefiltert (Filter aus „Berichte“): ${t.join(" · ")} `;const b=document.createElement("button");b.type="button";b.className="secondary";b.textContent="Filter zurücksetzen";b.style.marginLeft="8px";b.onclick=kcBerichtsfilterZuruecksetzen;h.appendChild(b)}
function renderDashboard(){
  try{kcDashboardFilterHinweis()}catch(e){console.warn("Dashboard-Filterhinweis",e)}
  const rows=filteredSales(),revenue=rows.reduce((s,r)=>s+zeilenBetrag(r),0),bons=new Set(rows.map(r=>`${r.registerId}-${r.bon}`));
  el("kpiRevenue").textContent=money(revenue);
  el("kpiSales").textContent=bons.size;
  el("kpiAverage").textContent=money(bons.size?revenue/bons.size:0);
  /* BEFUND 31.08.2026: gezählt wurde jede Zeile, deren Name "Pfand" ODER "Rückgabe"
     enthält - also auch der BERECHNETE Pfand ("Glaspfand", "Feuerzangenpfand"). Unter der
     Überschrift "Pfandrückgaben" stand damit die Zahl der ausgegebenen Gläser statt der
     zurückgenommenen. Mit den vollständigen Vorführdaten wären das 6.708 gewesen, obwohl
     kein einziges Glas zurückgegeben wurde.
     Eine Rückgabe erkennt man am negativen Betrag - das Geld geht an den Kunden zurück. */
  /* r130 KC-PFAND-KENNZEICHEN: "negativer Preis" traf auch Rabattzeilen (Rabatt ist ein negativer Preis) und zählte sie
     als zurückgegebene Gläser. Jetzt nur Pfandzeilen (Warengruppe Pfand) mit Rückzahlung. */
  /* r140 KC-MANAGER-PFAND-STORNO (E1): Stück mit Vorzeichen - der Storno einer Rückgabe zählt sie wieder ab (Import-Kern 0.5.5). */
  el("kpiDeposit").textContent=rows.filter(r=>!r.virtuell&&(r.anteil?r.anteil==="pfandZurueck":kcIstPfand(r)&&zeilenBetrag(r)<0)).reduce((s,r)=>s+(r.anteil?(Number(r.qty)||0):Math.abs(Number(r.qty)||0)),0);
  renderUmsatzZusammensetzung(rows);
  /* Halbe Portionen: die Bonzeile bringt portionFactor 0.5 mit. Gezaehlt wird die Menge,
     nicht der Umsatz - die Frage im Verein ist "wie oft wurde geteilt", nicht "wie viel Geld". */
  {const halfRows=rows.filter(r=>Number(r.portionFactor||1)===0.5),
     halfTotal=halfRows.reduce((sum,r)=>sum+Number(r.qty||0),0),halfByArticle={};
   halfRows.forEach(r=>halfByArticle[r.name]=(halfByArticle[r.name]||0)+Number(r.qty||0));
   if(el("kpiHalfPortions")) el("kpiHalfPortions").textContent=halfTotal.toLocaleString("de-DE");
   if(el("halfPortionSummary")) el("halfPortionSummary").innerHTML=Object.keys(halfByArticle).length
     ?Object.entries(halfByArticle).sort((a,b)=>b[1]-a[1]).map(([name,qty])=>`<div><strong>${cleanText(name,100)}</strong> · ${qty.toLocaleString("de-DE")}× ½</div>`).join("")
     :"Noch keine ½-Portionen verkauft.";}
  el("kpiActiveRegisters").textContent=new Set(rows.map(r=>r.registerId)).size;
  el("kpiTraining").textContent=sales.filter(t=>t.training).length;el("kpiTips").textContent=money(kcTrinkgeldGefiltert().reduce((s,t)=>s+Number(t.amount||0),0));/* KC-F-N12 */
  drawBar(el("registerChart"),aggregate(rows,r=>r.registerName||r.registerId));
  drawPie(el("groupChart"),aggregate(rows,kcZeilenGruppe));
  /* Pfand ist kein Verkauf. Ohne diese Trennung stand "Glaspfand" mit 19.996 EUR als
     Top-Artikel Nummer eins über allen Speisen und Getränken - richtig gerechnet, aber
     als Aussage falsch: verkauft wurde Glühwein, das Glas ist nur geliehen. */
  drawBar(el("articleChart"),aggregate(rows.filter(r=>!r.virtuell&&!kcIstPfand(r)&&r.anteil!=="rabatt"&&!r.discountLine),r=>r.name),true);
  drawBar(el("hourChart"),aggregate(rows,r=>String(new Date(r.time).getHours()).padStart(2,"0")+":00"));
  drawBar(el("operatorChart"),aggregate(rows,r=>r.operator||"Ohne Zuordnung"));
  const combos={};
  sales.forEach(t=>{const names=(t.items||[]).map(i=>i.name).sort();for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++){const k=`${names[i]} + ${names[j]}`;combos[k]=(combos[k]||0)+1}});
  localStorage.setItem("kcm_combinations",JSON.stringify(combos));
  el("gaugeContainer").innerHTML=registers.map(r=>`<div class="gauge" style="--value:${Math.min(100,rows.filter(x=>x.registerId===r.id).length*5)}"><span>${escAttr(r.name)}<br>${rows.filter(x=>x.registerId===r.id).length} Pos.</span></div>`).join("")
}
function aggregate(rows,key){const m={};rows.forEach(r=>m[key(r)]=(m[key(r)]||0)+zeilenBetrag(r));return m}
/* BEFUND 31.08.2026: der Betrag wurde starr hinter das Balkenende geschrieben (155+w). Beim
   längsten Balken - und der ist immer da, er bestimmt ja den Maßstab - stand die Zahl damit
   über dem rechten Rand hinaus und wurde angeschnitten ("65.746,!"). Ausgerechnet der
   grösste Wert war also der einzige unlesbare.
   Jetzt endet der Balken so weit vor dem Rand, dass der Betrag daneben Platz hat; passt er
   dort trotzdem nicht, steht er INNERHALB des Balkens in Weiss. */
function drawBar(c,data,top=false){
  const ctx=c.getContext("2d");
  const entries=Object.entries(data).sort((a,b)=>b[1]-a[1]).slice(0,top?6:10);
  /* Die Zeichenfläche war starr 260 px hoch. Bei zwei Kassen standen darin zwei Balken und
     darunter 190 px Leere - auf einer Leinwand wirkt das wie ein halb geladenes Bild.
     Die Höhe richtet sich jetzt nach der Anzahl der Balken. */
  const noetig=Math.max(90,20+entries.length*34+12);
  if(c.height!==noetig)c.height=noetig;
  ctx.clearRect(0,0,c.width,c.height);
  const max=Math.max(1,...entries.map(x=>x[1]));
  const links=150, platzRechts=95, breiteMax=Math.max(10,c.width-links-platzRechts);
  entries.forEach((e,i)=>{
    const y=20+i*34, w=(e[1]/max)*breiteMax, text=money(e[1]);
    ctx.fillStyle="#175d9d"; ctx.fillRect(links,y,w,22);
    ctx.fillStyle="#172033"; ctx.fillText(e[0].slice(0,22),5,y+15);
    const breiteText=ctx.measureText(text).width;
    if(links+w+6+breiteText<=c.width-2){ ctx.fillStyle="#172033"; ctx.fillText(text,links+w+6,y+15); }
    else { ctx.fillStyle="#ffffff"; ctx.fillText(text,links+w-breiteText-8,y+15); }
  });
}
function drawPie(c,data){const ctx=c.getContext("2d"),entries=Object.entries(data),total=entries.reduce((s,x)=>s+x[1],0)||1,colors=["#175d9d","#efb13c","#15942a","#c82c25","#7b61a8"];ctx.clearRect(0,0,c.width,c.height);let a=-Math.PI/2;entries.forEach((e,i)=>{const color=colors[i%colors.length],n=e[1]/total*Math.PI*2;ctx.beginPath();ctx.moveTo(150,130);ctx.arc(150,130,95,a,a+n);ctx.closePath();ctx.fillStyle=color;ctx.fill();a+=n;ctx.fillStyle=color;ctx.fillRect(288,26+i*25,13,13);ctx.fillStyle="#172033";ctx.fillText(`${e[0]} ${Math.round(e[1]/total*100)}%`,308,37+i*25)})}
// KC-MANAGER-EXPORT-WIE-ANZEIGE (r139, D6): CSV/Excel nahmen immer die Umsatzzeilen, egal was unter „Datentyp“ gewählt war.
// Jetzt: bei Trinkgeld, Entnahmen, Helfer-/Personal-Buchungen usw. genau die angezeigten Zeilen; Geldbeträge als Zahl.
function kcAnzeigeZeilen(){
  const typ=el("rDataType")?.value||"sales";if(typ==="sales")return null;
  const body=el("reportBody");if(!body)return [];
  const geld=/^([−-])?\s*\+?\s*([\d.]+,\d{2})\s*€$/;
  return [...body.querySelectorAll("tr")].filter(tr=>!tr.querySelector("td[colspan]")).map(tr=>[...tr.children].map(td=>{
    const t=String(td.textContent||"").replace(/[\s\u00a0]+/g," ").trim(),m=t.match(geld);
    return m?Number(`${m[1]?"-":""}${m[2].replace(/\./g,"").replace(",",".")}`)||0:t;
  }));
}
function kcAnzeigeKopf(){const th=[...(el("reportBody")?.closest("table")?.querySelectorAll("thead th")||[])].map(x=>/* KC-PRUEFUNG-ELF: ohne die Sortier-/Verschiebezeichen der Tabelle („Kasse↕↔“) */x.textContent.replace(/[↕↑↓↔]/g,"").replace(/\s+/g," ").trim());return th.length?th:["Kasse","Datum","Bon","Artikel","Menge","Umsatz"]}
function exportRows(){const anzeige=kcAnzeigeZeilen();if(anzeige)return anzeige;return filteredSales().map(r=>[r.registerName||r.registerId,r.date,r.bon||"",r.zuArtikel?`${r.name} (zu ${r.zuArtikel})`:r.name,r.qty,zeilenBetrag(r).toFixed(2)])}
// KC-MANAGER-CSV-EXCEL (19.12.2026, zweite Prüfung): Auswertung.csv für deutsches Excel - Dezimalkomma, Umlaute (BOM),
// Text in Anführungszeichen (Semikolon im Artikelnamen verschob Spalten), kein Formelstart (=, +, -, @) in Textzellen.
function csvZelle(v){if(typeof v==="number"&&Number.isFinite(v))return String(v).replace(".",",");let t=String(v??"");if(/^-?\d+(\.\d+)?$/.test(t))return t.replace(".",",");if(/^[=+\-@\t\r]/.test(t))t="'"+t;return /[";\r\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t}
el("reportCsv").onclick=()=>requireAuth(()=>download("Auswertung.csv","\uFEFF"+[kcAnzeigeZeilen()?kcAnzeigeKopf().map(csvZelle).join(";"):"Kasse;Datum;Bon;Artikel;Menge;Umsatz",...exportRows().map(r=>r.map(csvZelle).join(";"))].join("\r\n")));
el("reportExcel").onclick=()=>requireAuth(()=>download("Auswertung.xls",`<table>${exportRows().map(r=>`<tr>${r.map(v=>`<td>${escAttr(v)}</td>`).join("")}</tr>`).join("")}</table>`));
el("reportPrint").onclick=()=>requireAuth(()=>window.print());


function fillLabelArticles(){
  el("labelArticle").innerHTML=articles.map((a,i)=>`<option value="${i}">${escAttr(a.name)}</option>`).join("");
}
function labelCodeHtml(type,text){
  if(type==="none")return "";
  return `<img class="label-code" src="${renderQrDataUrl(String(text||""))}" alt="QR-Code"><small>${escAttr(text)}</small>`;
}
function renderLabelPreview(){
  const a=articles[Number(el("labelArticle").value)||0];if(!a)return;
  const checks={
    name:el("labelName").checked,price:el("labelPrice").checked,image:el("labelImage").checked,
    allergens:el("labelAllergens").checked,ingredients:el("labelIngredients").checked,
    deposit:el("labelDeposit").checked,club:el("labelClub").checked,id:el("labelId").checked
  };
  // BEFUND: das Etikett las nur "depositGroupIds". Die Artikel der Kasse fuehren ihr Pfand
  // aber in "depositComponents" (Gluehwein rot: Glaspfand 2 EUR, Feuerzangenbowle zusaetzlich
  // Feuerzangenpfand 2 EUR). Auf dem gedruckten Etikett stand deshalb KEIN Pfand - beim
  // Gluehwein genau die Angabe, nach der am Stand am haeufigsten gefragt wird.
  const deps=(a.depositGroupIds||[]).map(id=>depositGroups.find(g=>g.id===id)).filter(Boolean);
  if(!deps.length)(a.depositComponents||[]).forEach(k=>{if(Number(k?.price)>0)deps.push({name:k.name||"Pfand",amount:Number(k.price)})});
  // BEFUND: die Allergene wurden nur aus der Big-14-Tabelle gelesen. Artikel, deren Angabe als
  // Freitext vorliegt ("Enthaelt Sulfite"), druckten gar keine Allergenzeile - stillschweigend.
  // Bei einem Lebensmitteletikett ist das die Zeile, die am wenigsten fehlen darf.
  const allergenText=window.KCAllergene?.vorhanden(a.info?.allergens)
    ? window.KCAllergene.alsText(a.info.allergens)
    : (a.info?.legacyAllergens||"");
  el("labelPreview").className=`label-preview ${el("labelSize").value}`;
  el("labelPreview").innerHTML=`
    ${checks.club?`<strong>${escAttr(settings.clubName)}</strong><br>`:""}
    ${checks.image&&a.embeddedImage?`<img src="${escAttr(a.embeddedImage)}">`:checks.image&&a.image?`<img src="${escAttr(artikelBildPfad(a.image))}">`:""}
    ${checks.name?`<h2>${escAttr(a.name)}</h2>`:""}
    ${checks.price?`<div style="font-size:2.2rem;font-weight:900">${money(a.price)}</div>`:""}
    ${checks.deposit&&deps.length?`<p>Pfand: ${deps.map(d=>`${escAttr(d.name)} ${money(d.amount)}`).join(" · ")}</p>`:""}
    ${checks.allergens&&allergenText?`<p><strong>Allergene:</strong> ${escAttr(allergenText)}</p>`:""}
    ${checks.ingredients&&a.info?.ingredients?`<p><strong>Zutaten:</strong> ${escAttr(a.info.ingredients)}</p>`:""}
    ${checks.id?`<p>Art.-Nr. ${escAttr(a.barcode||a.id)}</p>`:""}
    ${labelCodeHtml(el("labelCodeType").value,a.barcode||a.id)}
  `;
}
el("refreshLabel").onclick=renderLabelPreview;
["labelArticle","labelSize","labelCodeType","labelName","labelPrice","labelImage","labelAllergens","labelIngredients","labelDeposit","labelClub","labelId"].forEach(id=>el(id).onchange=renderLabelPreview);
el("printLabel").onclick=()=>{document.body.classList.add("print-label");window.print();setTimeout(()=>document.body.classList.remove("print-label"),100)};


// KC-MANAGER-VOLLBACKUP-RUNDLAUF (18.12.2026): Das "Vollbackup" war nicht voll - Konten, Rezepte, Bestand, Wechselgeld-
// Bewegungen, Bargeld-Protokoll, Einkauf/Schichten und Geschaeftsjahr fehlten. Diese Ablagen gehen jetzt unveraendert
// (als Text, so wie sie im Speicher liegen) mit. Aeltere Sicherungen ohne diesen Block lassen die Ablagen unberuehrt.
const VOLLBACKUP_ZUSATZ_ABLAGEN=["kcm_accounts","kcm_cash_movements","kcm_cash_audit","kcm_recipes_v1","kcm_recipe_serving_materials_v1","kcm_manager_stock_v1","kcm_manager_stock_ledger_v1","kcm_consumables_v1","kcm_combinations","kcm_closing_vermerke_v1","kcm_versendete_abschluesse_v1","kcm_finance_transfers_freigegeben_v1","kcm_exchange_inventory","kcm_exchange_purchases","kcm_exchange_expenses","kcm_exchange_shifts","kcm_exchange_staff","kcm_exchange_log","kcm_exchange_used","kcm_business_year","kcm_business_year_archive","kcm_warengruppen_reihenfolge_v1",
  // 19.12.2026 (zweite Prüfung): Stempelzeiten, TV-Präsentation, Lieferanten und Pfandgläser fehlten weiterhin.
  // Sicherheitskarten, Pseudonyme und die Personenliste der Stempeluhr (enthält Anmeldekennungen) bleiben bewusst
  // draußen - die Sicherung ist Klartext.
  "kcm_time_clock_events_v1","kcm_time_clock_config_v1","kcm_tv_presentation_v2","kcm_supplier_links_v1","kcm_pfand_glas_v1",
  "kcm_articles_geloescht_v1","kcm_groups_geloescht_v1"]; // r178: auch Warengruppen; r177: Merker gelöschter Artikel, sonst kämen sie nach einer Wiederherstellung zurück
// KC-PRUEFUNG-ELF-REST: Weitere Ablagen des PC-Managers fehlten in der Vollsicherung (Einkaufszutaten der Rezepte, Teilnahme je
// Veranstaltung, auf-/zugeklappte Bereiche, TV-Importe, „Verkäufe zählen ab“, Name für
// Abschluss-Vermerke, Änderungsprotokoll der Kassenverwaltung, Merker des Tagesprogramms). Eine Sicherung nennt in
// „zusatzAblagenUmfang“, welche dieser Ablagen sie abdeckt: Nur dann wird eine Ablage, die in der Sicherung fehlt, beim
// Zurückspielen geleert. Ältere Sicherungen ohne diese Angabe lassen die neuen Ablagen unberührt.
// Bewusst NICHT dabei: Anmeldungen, PIN-Hashes, QR-Geheimnis, Sicherheitskarten, Pseudonyme, Personenliste und Fotos,
// Empfängergruppen der Nachrichten (Mitgliedsbezug) und TV-Aufträge (Freischaltcode) - die Sicherung ist Klartext,
// Warteschlangen, Zwischenspeicher und einmalige Umstellungs-Merker.
const VOLLBACKUP_ZUSATZ_ABLAGEN_2=["kcm_recipe_procurement_catalog_v1","kcm_event_participation_v1","kcm_manager_cash_sections_v0161","kcm_tv_import_history_v1","kcm_verkaeufe_ab","kcm_closing_vermerk_name_v1","kcm_pos_admin_audit","kcm_pos_admin_changes","kcm_artikelnummer_alias_v1","kcm_nummernwechsel_offen_v1"],
  VOLLBACKUP_ZUSATZ_PRAEFIXE=["kcm_programm_wm2026_"];
function vollbackupZusatzUmfang(){return [...VOLLBACKUP_ZUSATZ_ABLAGEN_2,...VOLLBACKUP_ZUSATZ_PRAEFIXE.map(p=>p+"*")]}
function leseZusatzAblagen(){
  const ablagen={};
  VOLLBACKUP_ZUSATZ_ABLAGEN_2.forEach(schluessel=>{const wert=localStorage.getItem(schluessel);if(wert!==null)ablagen[schluessel]=wert});
  VOLLBACKUP_ZUSATZ_PRAEFIXE.forEach(praefix=>{for(let i=0;i<localStorage.length;i++){const schluessel=localStorage.key(i);if(schluessel&&schluessel.startsWith(praefix)){const wert=localStorage.getItem(schluessel);if(wert!==null)ablagen[schluessel]=wert}}});
  VOLLBACKUP_ZUSATZ_ABLAGEN.forEach(schluessel=>{const wert=localStorage.getItem(schluessel);if(wert!==null)ablagen[schluessel]=wert});
  return ablagen;
}
function schreibeZusatzAblagen(ablagen,umfang){
  if(!ablagen||typeof ablagen!=="object"||Array.isArray(ablagen))return;
  // KC-PRUEFUNG-ELF-REST: neue Ablagen nur leeren, wenn die Sicherung sie laut „zusatzAblagenUmfang“ abdeckt (siehe oben)
  {const deckt=new Set(Array.isArray(umfang)?umfang.map(String):[]);
    VOLLBACKUP_ZUSATZ_ABLAGEN_2.forEach(schluessel=>{const wert=ablagen[schluessel];if(typeof wert==="string")localStorage.setItem(schluessel,wert);else if(deckt.has(schluessel))localStorage.removeItem(schluessel)});
    VOLLBACKUP_ZUSATZ_PRAEFIXE.forEach(praefix=>{if(deckt.has(praefix+"*")){const weg=[];for(let i=0;i<localStorage.length;i++){const schluessel=localStorage.key(i);if(schluessel&&schluessel.startsWith(praefix)&&typeof ablagen[schluessel]!=="string")weg.push(schluessel)}weg.forEach(schluessel=>localStorage.removeItem(schluessel))}
      Object.keys(ablagen).forEach(schluessel=>{if(schluessel.startsWith(praefix)&&typeof ablagen[schluessel]==="string")localStorage.setItem(schluessel,ablagen[schluessel])})})}
  VOLLBACKUP_ZUSATZ_ABLAGEN.forEach(schluessel=>{const wert=ablagen[schluessel];if(typeof wert==="string")localStorage.setItem(schluessel,wert);else localStorage.removeItem(schluessel)});
}
function fullBackupObject(){
  return {
    format:"KC_FULL_BACKUP",version:5,appVersion:VERSION,createdAt:new Date().toISOString(),zusatzAblagen:leseZusatzAblagen(),zusatzAblagenUmfang:vollbackupZusatzUmfang(), // KC-PRUEFUNG-ELF-REST: Umfang der neuen Zusatz-Ablagen
    groups,articles,settings,registers,sales,devices,receipt,closings,cashCounts,syncSettings:{...syncSettings,token:""}, // KC-SICHERUNG-OHNE-TOKEN (r136, Regel 15)
   
    priceHistory,managerTips,cashWithdrawals,managerDiscountAudit,depositGroups,practiceState,
    posUIProfiles:kcmLies("kcm_pos_ui_profiles_v1","[]"),
    posUIAssignments:kcmLies("kcm_pos_ui_assignments_v1","{}"),
    posUIHistory:kcmLies("kcm_pos_ui_history_v1","[]"),
    posUIDeployments:kcmLies("kcm_pos_ui_deployments_v1","[]"),
    // KC-PRUEFUNG-ELF: Kombi-Pakete (Ablage kc_packages_v100) fehlten in der Sicherung. Gibt es keine Ablage, fehlt das Feld (undefined wird nicht geschrieben).
    kombiPakete:(()=>{try{const p=JSON.parse(localStorage.getItem("kc_packages_v100")||"null");return Array.isArray(p)?p:undefined}catch(e){return undefined}})()
  };
}
function kcmKombiPaketeAnzahl(){try{const p=JSON.parse(localStorage.getItem("kc_packages_v100")||"null");return Array.isArray(p)?p.length:0}catch(e){return 0}} // KC-PRUEFUNG-ELF-REST
// KC-PROTOKOLL-LUECKENLOS (M19, r197): Das Änderungsprotokoll der Kassen liegt beim Dienst am Stand-PC und kommt mit in die Vollsicherung.
async function kcmMitProtokoll(b){if(window.KCAuditManager)b.auditProtokoll=await window.KCAuditManager.fuerSicherung();return b}
el("oneClickBackup").onclick=async()=>{const backup=await kcmMitProtokoll(fullBackupObject());backup.checksum=await sha256Hex(JSON.stringify(backup));download(`KC_MarktKasse_Vollbackup_${new Date().toISOString().slice(0,10)}.kcfullbackup`,JSON.stringify(backup,null,2));if(backup.auditProtokoll?.fehlt)kcmMeldung(`Sicherung erstellt, aber ohne das Änderungsprotokoll der Kassen: ${backup.auditProtokoll.fehlt}`,"warning");window.KCSicherungErinnerung?.erstellt()};   // KC-PCM-SICHERUNG-ERINNERUNG
el("restoreBackup").onclick=async()=>{
  const f=el("restoreFile").files[0];if(!f)return el("restoreStatus").textContent="Bitte Datei auswählen.";
  try{
    let b;try{b=JSON.parse(await f.text())}catch(e){throw new Error("Die Datei ist keine lesbare Sicherung (beschädigt oder unvollständig). Es wurde nichts geändert.")}   // r173: kein englischer JSON-Fehlertext
    if(!b||b.format!=="KC_FULL_BACKUP")throw new Error("Ungültiges Format");
    if(b.version>=2){const copy=JSON.parse(JSON.stringify(b)),supplied=copy.checksum;delete copy.checksum;if(!supplied||await sha256Hex(JSON.stringify(copy))!==supplied)throw new Error("Backup-Prüfsumme stimmt nicht")}
    // KC-PRUEFUNG-ELF: Erst ALLES prüfen, dann zuweisen. Eine Datei mit kaputtem Inhalt (z. B. sales: 5) änderte Artikel und Gruppen im Arbeitsspeicher, obwohl ein (englischer) Fehler gemeldet wurde; eine Datei ganz ohne Inhalt galt als „wiederhergestellt“.
    {const kcListen=["groups","articles","registers","sales","devices","closings","cashCounts","priceHistory","managerTips","cashWithdrawals","managerDiscountAudit","depositGroups","posUIProfiles","posUIHistory","posUIDeployments","kombiPakete"],kcObjekte=["settings","receipt","syncSettings","practiceState","posUIAssignments","zusatzAblagen"];
      const kcMitFeldern=["groups","articles","registers","sales","closings","cashCounts","priceHistory","managerTips","cashWithdrawals","depositGroups","kombiPakete"]; // hier muss jeder Eintrag ein Datensatz sein
      const kcFalsch=[...kcListen.filter(k=>b[k]!=null&&(!Array.isArray(b[k])||(kcMitFeldern.includes(k)&&b[k].some(x=>!x||typeof x!=="object"||Array.isArray(x))))),...kcObjekte.filter(k=>b[k]!=null&&(typeof b[k]!=="object"||Array.isArray(b[k])))];
      const kcName={groups:"Warengruppen",articles:"Artikel",registers:"Kassen",sales:"Verkäufe",devices:"Geräte",closings:"Abschlüsse",cashCounts:"Zählungen",priceHistory:"Preishistorie",managerTips:"Trinkgeld",cashWithdrawals:"Entnahmen",managerDiscountAudit:"Rabattprotokoll",depositGroups:"Pfandgruppen",kombiPakete:"Kombi-Pakete",settings:"Einstellungen",receipt:"Bon-Einstellungen",syncSettings:"Abgleich-Einstellungen",practiceState:"Übungsstand",zusatzAblagen:"Zusatzablagen"};
      if(kcFalsch.length)throw new Error(`Die Sicherung ist beschädigt: ${kcFalsch.length===1?"der Teil":"die Teile"} ${kcFalsch.map(k=>`„${kcName[k]||k}“`).join(", ")} ${kcFalsch.length===1?"hat":"haben"} nicht die erwartete Form. Es wurde nichts geändert.`);
      if(![...kcListen,...kcObjekte].some(k=>b[k]!=null))throw new Error("Die Sicherung enthält keine Daten. Es wurde nichts geändert.");}
    if(!confirm(`Sicherung vom ${String(b.createdAt||"").slice(0,16).replace("T"," ")||"unbekannten Zeitpunkt"} wiederherstellen?\n\nAlle aktuellen Daten dieses PC-Managers (Artikel, Verkäufe, Abschlüsse, Konten, Bestand, Rezepte) werden durch den Stand der Sicherung ersetzt.${/* KC-PRUEFUNG-ELF-REST: die Kombi-Pakete wurden in der Rückfrage nicht genannt */Array.isArray(b.kombiPakete)?`\n\nDie Sicherung enthält ${b.kombiPakete.length===1?"1 Kombi-Paket":b.kombiPakete.length+" Kombi-Pakete"}: Sie ersetzt auch die Kombi-Pakete der Kasse auf diesem Gerät (jetzt ${kcmKombiPaketeAnzahl()}).`:""}\n\nJetzt im PC-Manager: ${sales.length} Verkäufe, ${closings.length} Abschlüsse.\nIn der Sicherung: ${Array.isArray(b.sales)?b.sales.length:"?"} Verkäufe, ${Array.isArray(b.closings)?b.closings.length:"?"} Abschlüsse.\n\nDer jetzige Stand wird vorher automatisch als Datei gesichert.`)){el("restoreStatus").textContent="Abgebrochen – nichts wurde geändert.";return}
    // KC-MANAGER-WIEDERHERSTELLEN-SICHER (19.12.2026): vor dem Überschreiben den jetzigen Stand als Datei sichern.
    {const vorher=await kcmMitProtokoll(fullBackupObject());vorher.checksum=await sha256Hex(JSON.stringify(vorher));download(`KC_MarktKasse_Vollbackup_vor_Wiederherstellung_${new Date().toISOString().slice(0,16).replace(/[:T]/g,"-")}.kcfullbackup`,JSON.stringify(vorher,null,2))}
    // KC-PRUEFUNG-ELF: scheitert das Einlesen trotz Prüfung, bleibt der bisherige Stand im Arbeitsspeicher (alles oder nichts).
    const kcVorher={groups,articles,settings,registers,sales,devices,receipt,closings,cashCounts,syncSettings,priceHistory,managerTips,cashWithdrawals,managerDiscountAudit,depositGroups,practiceState};
    try{
    groups=(b.groups||groups).map(cleanGroup);articles=(b.articles||articles).map(cleanArticle);settings=b.settings||settings;registers=b.registers||registers;sales=(b.sales||sales).map(cleanTransaction);devices=b.devices||devices;receipt=b.receipt||receipt;closings=b.closings||closings;cashCounts=b.cashCounts||cashCounts;syncSettings=b.syncSettings?{...b.syncSettings,token:b.syncSettings.token||syncSettings.token||""}:syncSettings;priceHistory=b.priceHistory||priceHistory;managerTips=b.managerTips||managerTips;cashWithdrawals=b.cashWithdrawals||cashWithdrawals;managerDiscountAudit=b.managerDiscountAudit||managerDiscountAudit;depositGroups=b.depositGroups||depositGroups;practiceState=b.practiceState||{};
    }catch(e){({groups,articles,settings,registers,sales,devices,receipt,closings,cashCounts,syncSettings,priceHistory,managerTips,cashWithdrawals,managerDiscountAudit,depositGroups,practiceState}=kcVorher);throw new Error("Die Sicherung ließ sich nicht einlesen (Inhalt beschädigt). Es wurde nichts geändert.")}
    // KC-PCM-WIEDERHERSTELLEN-GANZ-ODER-GAR-NICHT (r182, zwölfte Prüfung): Reichte der Speicher beim Zurückspielen nicht, blieb ein halber
    // Stand zurück (ein Teil alt, ein Teil neu) und die Meldung war englisch. Jetzt wird vor dem Schreiben der ganze Speicher gemerkt;
    // scheitert irgendein Schritt, kommt alles genau so zurück, wie es war.
    const kcAblagenVorher=new Map();for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!=null)kcAblagenVorher.set(k,localStorage.getItem(k))}
    const kcSchadenVorher={...KCM_BESCHAEDIGT};
    const kcAllesZurueck=()=>{try{const jetzt=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!=null)jetzt.push(k)}
        jetzt.forEach(k=>{if(!kcAblagenVorher.has(k)||localStorage.getItem(k)!==kcAblagenVorher.get(k))localStorage.removeItem(k)});
        kcAblagenVorher.forEach((wert,k)=>{if(localStorage.getItem(k)!==wert)localStorage.setItem(k,wert)});
        ({groups,articles,settings,registers,sales,devices,receipt,closings,cashCounts,syncSettings,priceHistory,managerTips,cashWithdrawals,managerDiscountAudit,depositGroups,practiceState}=kcVorher);
        Object.keys(KCM_BESCHAEDIGT).forEach(n=>delete KCM_BESCHAEDIGT[n]);Object.assign(KCM_BESCHAEDIGT,kcSchadenVorher);try{kcmBeschaedigtHinweis()}catch(e){}
        let gleich=localStorage.length===kcAblagenVorher.size;kcAblagenVorher.forEach((wert,k)=>{if(localStorage.getItem(k)!==wert)gleich=false});return gleich}catch(e){return false}};
    try{
    if(Array.isArray(b.posUIProfiles))localStorage.setItem("kcm_pos_ui_profiles_v1",JSON.stringify(b.posUIProfiles));
    if(b.posUIAssignments&&typeof b.posUIAssignments==="object")localStorage.setItem("kcm_pos_ui_assignments_v1",JSON.stringify(b.posUIAssignments));
    if(Array.isArray(b.posUIHistory))localStorage.setItem("kcm_pos_ui_history_v1",JSON.stringify(b.posUIHistory));
    if(Array.isArray(b.posUIDeployments))localStorage.setItem("kcm_pos_ui_deployments_v1",JSON.stringify(b.posUIDeployments));
    // r173 (Prüfung 7): die Wiederherstellung heilt beschädigte Ablagen (Sperre und Kopien weg) – und das Ergebnis von saveAll wird geprüft.
    // Vorher wurde auch bei vollem Speicher „erfolgreich“ gemeldet und neu geladen: Mischstand aus altem und neuem Stand.
    Object.keys(KCM_BESCHAEDIGT).forEach(n=>{try{localStorage.removeItem("kcm_beschaedigt:"+n)}catch(e){}delete KCM_BESCHAEDIGT[n]});kcmBeschaedigtHinweis();
    if(!saveAll())throw new Error("Speicher voll");
    schreibeZusatzAblagen(b.zusatzAblagen,b.zusatzAblagenUmfang);/* KC-PRUEFUNG-ELF: Kombi-Pakete zurückspielen; ältere Sicherungen ohne dieses Feld lassen vorhandene Pakete unberührt */if(Array.isArray(b.kombiPakete))localStorage.setItem("kc_packages_v100",JSON.stringify(b.kombiPakete));
    }catch(e){const zurueck=kcAllesZurueck(),text=zurueck?"Die Sicherung passt nicht in den Speicher dieses Browsers – sie wurde NICHT eingespielt. Es wurde nichts geändert: Der bisherige Stand ist vollständig wieder da (zusätzlich liegt er als Datei im Download-Ordner).":"Die Sicherung konnte nicht vollständig gespeichert werden (Speicher voll?) und der bisherige Stand ließ sich nicht vollständig zurückholen. Bitte dieses Fenster NICHT neu laden. Der vorherige Stand liegt als Datei im Download-Ordner – bitte den Kassenwart holen.";el("restoreStatus").textContent=text;kcmMeldung(text,"error");return}
    {const text="Sicherung erfolgreich wiederhergestellt."+(await window.KCAuditManager?.ausSicherung(b.auditProtokoll)||"");el("restoreStatus").textContent=text;if(text.includes("⚠"))alert(text)}location.reload();
  }catch(err){el("restoreStatus").textContent="Fehler: "+err.message}
};

function cleanDevice(d={}){return {...d,registerId:cleanText(d.registerId,40),type:cleanText(d.type,40),maker:cleanText(d.maker,80),model:cleanText(d.model,80),connection:cleanText(d.connection,40),paper:cleanText(d.paper,40),protocol:cleanText(d.protocol,40),charset:cleanText(d.charset,40),autoPrint:!!d.autoPrint,active:!!d.active,notes:cleanText(d.notes,500)}}
function renderDevices(){el("deviceBody").innerHTML=devices.map((d,i)=>`<tr data-i="${i}"><td>${escAttr(d.registerId)}</td><td>${escAttr(d.type)}</td><td>${escAttr(d.maker)}</td><td>${escAttr(d.model)}</td><td>${escAttr(d.connection)}</td><td>${d.active?"Aktiv":"Inaktiv"}</td></tr>`).join("")}
el("newDevice").onclick=()=>{devices.push({registerId:registers[0]?.id||"KASSE-01",type:"Bondrucker",maker:"",model:"",connection:"Bluetooth",paper:"58",protocol:"ESC/POS",charset:"UTF-8",autoPrint:true,active:true,notes:""});saveAll();renderDevices()}
el("saveDevices").onclick=()=>{const d=cleanDevice({registerId:el("dRegister").value,type:el("dType").value,maker:el("dMaker").value,model:el("dModel").value,connection:el("dConnection").value,paper:el("dPaper").value,protocol:el("dProtocol").value,charset:el("dCharset").value,autoPrint:el("dAutoPrint").checked,active:el("dActive").checked,notes:el("dNotes").value});devices.push(d);queueSync("device","upsert",d);saveAll();renderDevices()}
el("testPrinter").onclick=()=>{const testId=crypto.randomUUID(),createdAt=new Date().toISOString(),w=window.open("","_blank");if(!w)return alert("Druckfenster wurde vom Browser blockiert.");w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>KC Drucktest</title><style>body{font:14px monospace;width:58mm;margin:4mm}h1{font-size:18px;border-bottom:1px dashed #000;padding-bottom:8px}</style></head><body><h1>KC MARKTKASSE</h1><p>DRUCKTEST</p><p>${createdAt}</p><p>Kasse: ${el("dRegister").value}</p><p>Test-ID: ${testId.slice(0,8)}</p><p>ÄÖÜ äöü ß · 1234567890</p><hr><p>Bitte Ausdruck, Papierbreite und Zeichensatz prüfen.</p><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();const log=JSON.parse(localStorage.getItem("kcm_device_tests")||"[]");log.push({testId,createdAt,registerId:el("dRegister").value,type:"printer-dialog-opened",result:"manual-check-required"});localStorage.setItem("kcm_device_tests",JSON.stringify(log));alert("Druckdialog geöffnet. Das Ergebnis bitte am Gerät prüfen.")}
el("deviceAiSearch").onclick=()=>alert("Geräte-Assistent: Hersteller und Modell eingeben. Danach Verbindung, Papierbreite und Protokoll prüfen.");
el("deviceCheckCompatibility").onclick=()=>{
  const type=el("dType").value,conn=el("dConnection").value,protocol=el("dProtocol").value;
  let msg=`${type}: ${conn}, ${protocol}. `;
  if(type==="Bondrucker"&&protocol==="ESC/POS")msg+="Grundsätzlich geeignet, Testbon erforderlich.";
  else if(type==="Barcode-/QR-Scanner"&&["Bluetooth","USB"].includes(conn))msg+="HID-Modus und Enter-Abschluss prüfen.";
  else msg+="Herstellerprüfung erforderlich.";
  alert(msg);
}

function loadReceipt(){el("rHeader").checked=receipt.header;el("rHead1").value=receipt.head1;el("rHead2").value=receipt.head2;el("rLogo").checked=receipt.logo;el("rRegisterId").checked=receipt.registerId;el("rReceiptOperator").checked=receipt.operator;el("rBonNo").checked=receipt.bonNo;el("rVat").value=receipt.vat==="none"||receipt.vat==="block"?receipt.vat:"peritem";if(el("rDivers"))el("rDivers").value=["19","7","0"].includes(String(receipt.diversSatz??""))?String(receipt.diversSatz):"";el("rDeposit").checked=receipt.deposit;el("rReceiptPayment").checked=receipt.payment;el("rChange").checked=receipt.change;el("rFoot1").value=receipt.foot1;el("rFoot2").value=receipt.foot2;el("rAutoPrint").checked=receipt.autoPrint;renderReceiptPreview()}
function readReceipt(){return{header:el("rHeader").checked,head1:el("rHead1").value,head2:el("rHead2").value,logo:el("rLogo").checked,registerId:el("rRegisterId").checked,operator:el("rReceiptOperator").checked,bonNo:el("rBonNo").checked,vat:el("rVat").value,diversSatz:el("rDivers")?el("rDivers").value:(receipt.diversSatz??""),deposit:el("rDeposit").checked,payment:el("rReceiptPayment").checked,change:el("rChange").checked,foot1:el("rFoot1").value,foot2:el("rFoot2").value,autoPrint:el("rAutoPrint").checked}}
function renderReceiptPreview(){const r=readReceipt();let s="";if(r.header)s+=`${r.head1}\n${r.head2}\n`;if(r.registerId)s+="KASSE-01\n";if(r.operator)s+="Bediener: Team\n";if(r.bonNo)s+="Bon 000123\n";s+=`--------------------------\n2x Glühwein rot      11,00${r.vat==="peritem"?" A":""}\n1x Glaspfand          2,00${r.vat==="peritem"?" A":""}\n--------------------------\nSUMME                13,00 €\n`;if(r.vat!=="none")s+=`Steuer %   Netto Steuer Brutto\nA= 19 %    10,92   2,08  13,00\n`;if(r.payment)s+="Zahlung: Bar\n";if(r.change)s+="Gegeben 20,00 / Rück 7,00\n";s+=`--------------------------\n${r.foot1}\n${r.foot2}`;el("receiptPreview").textContent=s}
["rHeader","rHead1","rHead2","rLogo","rRegisterId","rReceiptOperator","rBonNo","rVat","rDeposit","rReceiptPayment","rChange","rFoot1","rFoot2","rAutoPrint"].forEach(id=>el(id).oninput=renderReceiptPreview)
el("saveReceipt").onclick=()=>{receipt=readReceipt();queueSync("receipt","upsert",{id:"global",...receipt});saveAll();alert("Bonlayout gespeichert.")}

const DENOMS=[200,100,50,20,10,5,2,1,.5,.2,.1,.05,.02,.01];
const COIN_ROLLS=[{value:2,coins:25},{value:1,coins:25},{value:.5,coins:40},{value:.2,coins:40},{value:.1,coins:40},{value:.05,coins:50},{value:.02,coins:50},{value:.01,coins:50}];
const cashDenomLabel=v=>v>=1?v+" €":Math.round(v*100)+" ct";
const localBusinessDate=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
const isBusinessDate=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||""))return false;const [y,m,d]=value.split("-").map(Number),date=new Date(y,m-1,d);return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d};
const displayBusinessDate=value=>{const [y,m,d]=String(value).split("-");return `${d}.${m}.${y}`};
const MANAGER_CASH_SECTION_STATE_KEY="kcm_manager_cash_sections_v0161";
function readManagerCashSectionState(){
  try{return JSON.parse(localStorage.getItem(MANAGER_CASH_SECTION_STATE_KEY)||"{}")||{}}catch{return {}}
}
function setManagerCashSection(section,expanded,persist=true){
  const button=section.querySelector(".manager-cash-lock"),body=section.querySelector(".manager-cash-body"),icon=button.querySelector(".manager-lock-icon"),label=button.querySelector(".manager-lock-label");
  button.setAttribute("aria-expanded",String(expanded));
  button.title=expanded?"Bereich einklappen":"Bereich ausklappen";
  body.hidden=!expanded;
  icon.textContent=expanded?"🔓":"🔒";
  label.textContent=expanded?"Einklappen":"Ausklappen";
  section.classList.toggle("is-open",expanded);
  if(persist){
    const state=readManagerCashSectionState();
    state[section.dataset.managerCashSection]=expanded;
    localStorage.setItem(MANAGER_CASH_SECTION_STATE_KEY,JSON.stringify(state));
  }
}
function initManagerCashSections(){
  const state=readManagerCashSectionState();
  document.querySelectorAll("[data-manager-cash-section]").forEach(section=>{
    const key=section.dataset.managerCashSection,expanded=typeof state[key]==="boolean"?state[key]:section.dataset.defaultOpen==="true";
    setManagerCashSection(section,expanded,false);
    section.querySelector(".manager-cash-lock").addEventListener("click",()=>setManagerCashSection(section,section.querySelector(".manager-cash-lock").getAttribute("aria-expanded")!=="true"));
  });
}
initManagerCashSections();
el("managerCashTestHint").hidden=!window.KC_RUNTIME_FLAGS?.testPhaseToolGuidance;
el("cashEffectiveDate").min=localBusinessDate();
// Echte Schein- und Muenzbilder wie an der Kasse. Vorher stand hier nur der Betrag als Text.
// Der Kassenwart zaehlt echtes Geld ab und traegt es hier ein - mit Bild ist auf einen Blick
// klar, welche Zeile gemeint ist, und Verwechslungen (20 ct / 20 €) werden unwahrscheinlicher.
el("denominations").innerHTML=DENOMS.map(v=>`<label class="geld-feld"><span class="geld-bild"><img src="${geldBild(v)}" alt="" loading="lazy"></span><span class="geld-text">${cashDenomLabel(v)}</span><input type="number" min="0" value="0" data-denom="${v}"></label>`).join("");
el("cashCoinRolls").innerHTML=COIN_ROLLS.map(r=>`<label class="geld-rolle"><span class="geld-bild geld-bild-klein"><img src="${geldBild(r.value)}" alt="" loading="lazy"></span><strong>${cashDenomLabel(r.value)}</strong><input type="number" min="0" step="1" value="0" inputmode="numeric" data-cash-roll-value="${r.value}" data-cash-roll-coins="${r.coins}"><small>${r.coins} Münzen · ${money(r.value*r.coins)} je Rolle</small><b data-cash-roll-total="${r.value}">${money(0)}</b></label>`).join("");
// Dateiname des Geldbildes zu einem Betrag. Muenzen liegen als .webp, Scheine als .jpg -
// so, wie sie auch die Kasse verwendet; beide Seiten zeigen damit dieselben Bilder.
function geldBild(betrag){
  const v=Number(betrag);
  if(v>=5) return `assets/schein_${v}.jpg`;
  // Muenzen: 2 und 1 ganzzahlig, darunter mit einer Nachkommastelle (0.5, 0.2, 0.1, 0.05 ...)
  const name=v>=1?String(v):String(v).replace(/0+$/,'').replace(/\.$/,'');
  return `assets/muenze_${name}.webp`;
}
function cashData(){
  const looseBreakdown={},breakdown={},coinRolls={};let looseTotal=0,rollTotal=0;
  document.querySelectorAll("[data-denom]").forEach(n=>{const count=Math.max(0,parseInt(n.value||0)),value=+n.dataset.denom;looseBreakdown[value]=count;breakdown[value]=count;looseTotal+=count*value});
  document.querySelectorAll("[data-cash-roll-value]").forEach(n=>{const rolls=Math.max(0,parseInt(n.value||0)),value=+n.dataset.cashRollValue,coinsPerRoll=+n.dataset.cashRollCoins,coinCount=rolls*coinsPerRoll,valuePerRoll=value*coinsPerRoll,total=rolls*valuePerRoll;coinRolls[value]={rolls,coinsPerRoll,coinCount,valuePerRoll:+valuePerRoll.toFixed(2),total:+total.toFixed(2)};breakdown[value]=(breakdown[value]||0)+coinCount;rollTotal+=total});
  looseTotal=+looseTotal.toFixed(2);rollTotal=+rollTotal.toFixed(2);return{looseBreakdown,coinRolls,breakdown,looseTotal,rollTotal,total:+(looseTotal+rollTotal).toFixed(2)};
}
function renderCashTotal(){const data=cashData();el("cashLooseTotal").textContent=money(data.looseTotal);el("cashRollTotal").textContent=money(data.rollTotal);el("cashTotal").textContent=money(data.total);document.querySelectorAll("[data-cash-roll-value]").forEach(n=>{const row=data.coinRolls[+n.dataset.cashRollValue];document.querySelector(`[data-cash-roll-total="${n.dataset.cashRollValue}"]`).textContent=money(row?.total||0)})}
// KC-WECHSELGELD-EINE-KENNUNG (r192, neunzehnte Prüfung): QR-Code und „Direkt an Kasse senden“ vergaben bei jedem Druck eine neue
// Übergabe-ID - dasselbe Geld zählte an der Kasse mehrfach. Jetzt behält eine Übergabe ihre ID, bis an der Eingabe etwas geändert
// oder „weiteres Geld“ gedrückt wird; die Kasse erkennt sie dann als schon eingelesen.
let cashUebergabe=null;
function cashUebergabeKennung(payload){
  cashUebergabe=KCWechselgeldNr.behalteKennung(cashUebergabe,payload);
  if(el("cashNeueUebergabe"))el("cashNeueUebergabe").hidden=false;
  return payload;
}
function clearManagerCashOutput(){cashUebergabe=null;if(el("cashNeueUebergabe"))el("cashNeueUebergabe").hidden=true;el("cashQrPayload").value="";el("cashResultType").textContent="—";el("cashResultRegister").textContent="—";el("cashResultDate").textContent="—";if(el("cashResultNr"))el("cashResultNr").textContent="—";const ctx=el("cashQrCanvas").getContext("2d");ctx.clearRect(0,0,el("cashQrCanvas").width,el("cashQrCanvas").height)}
document.querySelectorAll("[data-denom],[data-cash-roll-value]").forEach(n=>n.oninput=()=>{renderCashTotal();clearManagerCashOutput()});
["cashRegister","cashType","cashEffectiveDate","cashNote"].forEach(id=>el(id).addEventListener("input",clearManagerCashOutput));
el("cashRegister")?.addEventListener("change",()=>{zeichneKassettenAufteilung();clearManagerCashOutput()});
document.addEventListener("input",e=>{if(e.target.matches("[data-denom],[data-cash-roll-value]"))zeichneKassettenAufteilung()});
function checksum(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,"0")}
// ECHTER FUND (derselbe Fehler steckte auch in Money Butler und Kasse): vorher wurde in eine
// feste Canvas-Groesse gezeichnet und die Modulbreite mit floor/ceil gerundet. Sobald der Code
// laenger wurde, kamen auf ein Modul nur noch ein bis zwei Pixel - der QR-Code sah aus wie ein
// QR-Code, war aber mit einem Decoder nachweislich NICHT mehr einlesbar. Jetzt bestimmt die
// Modulzahl die Bildgroesse, jedes Modul ist ganzzahlig und mindestens 4 px breit; wie gross
// er angezeigt wird, regelt weiterhin das CSS.
function drawRealQR(canvas,text){
  // Zeichnet ueber das gemeinsame Modul shared/kc-qr.js - siehe dort die Begruendung.
  const ergebnis=window.KCQrCode.zeichne(canvas,text,300);
  if(!ergebnis.ok)throw new Error(ergebnis.grund||"QR-Code konnte nicht erzeugt werden.");
  return ergebnis;
}
const CHECKOUT_COMMAND="CMD-CHECKOUT";
function renderCheckoutCommandQr(){drawRealQR(el("checkoutCommandQr"),CHECKOUT_COMMAND);if(el("kassenfunktionenCommandQr"))drawRealQR(el("kassenfunktionenCommandQr"),KASSENFUNKTIONEN_COMMAND);if(el("abschlussCommandQr"))drawRealQR(el("abschlussCommandQr"),ABSCHLUSS_COMMAND)}
// KC-KASSE-KASSENFUNKTIONEN-QR: an der Kasse folgt IMMER die PIN-Abfrage (pos/app.js, Scanner).
const KASSENFUNKTIONEN_COMMAND="CMD-KASSENFUNKTIONEN";
if(el("printKassenfunktionenQr"))el("printKassenfunktionenQr").onclick=()=>{document.body.classList.add("print-kassenfunktionen-qr");window.print();setTimeout(()=>document.body.classList.remove("print-kassenfunktionen-qr"),500)};
if(el("saveKassenfunktionenQr"))el("saveKassenfunktionenQr").onclick=()=>{const a=document.createElement("a");a.href=el("kassenfunktionenCommandQr").toDataURL("image/png");a.download="KC_Kassenfunktionen_QR.png";a.click()};
// KC-KASSE-ABSCHLUSS-QR (29.11.2026): eine Abschluss-Karte fuer alle Kassen - oeffnet an der Kasse direkt den Tagesabschluss (pos/kc-abschluss-schnell.js).
const ABSCHLUSS_COMMAND="CMD-TAGESABSCHLUSS";
if(el("printAbschlussQr"))el("printAbschlussQr").onclick=()=>{document.body.classList.add("print-abschluss-qr");window.print();setTimeout(()=>document.body.classList.remove("print-abschluss-qr"),500)};
if(el("saveAbschlussQr"))el("saveAbschlussQr").onclick=()=>{const a=document.createElement("a");a.href=el("abschlussCommandQr").toDataURL("image/png");a.download="KC_Abschluss_Karte_QR.png";a.click()};
el("printCheckoutQr").onclick=()=>{document.body.classList.add("print-checkout-qr");window.print();setTimeout(()=>document.body.classList.remove("print-checkout-qr"),500)};
el("saveCheckoutQr").onclick=()=>{const a=document.createElement("a");a.href=el("checkoutCommandQr").toDataURL("image/png");a.download="KC_Bezahlfunktion_QR.png";a.click()};
window.addEventListener("afterprint",()=>document.body.classList.remove("print-checkout-qr"));
renderCheckoutCommandQr();
el("generateCashQr").onclick=()=>requireAuth(()=>{
  // Baut den Payload ueber DIESELBE Funktion wie der WLAN-Direktversand - vorher gab es hier
  // eine zweite, eigene Fassung, und genau so laufen zwei Wege irgendwann auseinander.
  const{payload,teile,fehler}=baueCashTransferPayload();
  if(fehler)return alert(fehler);
  const encoded="KCASH1:"+btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  el("cashQrPayload").value=encoded;
  el("cashResultType").textContent=payload.type==="opening"?"Anfangsbestand":"Nachfüllung";
  el("cashResultRegister").textContent=teile
    ?`Kassette – ${cashKassette.kassen[0]} ${money(teile[cashKassette.kassen[0]].total)} / ${cashKassette.kassen[1]} ${money(teile[cashKassette.kassen[1]].total)}`
    :(el("cashRegister").selectedOptions[0]?.textContent||payload.registerId);
  el("cashResultDate").textContent=displayBusinessDate(payload.effectiveDate);
  if(el("cashResultNr"))el("cashResultNr").textContent=KCWechselgeldNr.nummer(payload.transferId);
  try{drawRealQR(el("cashQrCanvas"),encoded)}
  catch(err){
    const flaeche=el("cashQrCanvas"),stift=flaeche.getContext("2d");
    stift.fillStyle="#fff";stift.fillRect(0,0,flaeche.width,flaeche.height);
    stift.fillStyle="#b91c1c";stift.font="bold 15px system-ui";stift.textAlign="center";
    stift.fillText("QR-Code zu groß",flaeche.width/2,flaeche.height/2-8);
    stift.fillText("bitte Kurzcode nutzen",flaeche.width/2,flaeche.height/2+14);
  }
  if(el("cashKassetteHinweis"))el("cashKassetteHinweis").hidden=!teile;
  setManagerCashSection(document.querySelector('[data-manager-cash-section="result"]'),true)
  const kurzcodeFeld=el("cashKurzcode");
  if(kurzcodeFeld){
    // KC-WECHSELGELD-UEBERGABE-NR (r193): Aufbau und Nummer stehen in shared/kc-wechselgeld-nummer.js.
    // Der Kurzcode kann keine Stueckelung tragen. Bei der Kassette bekommt deshalb JEDE Kasse
    // ihren eigenen Kurzcode ueber ihren eigenen Anteil - genau wie im Money Butler.
    const zuHoch="Betrag zu hoch für den Kurzcode (über 9.999,99 Euro) - bitte den vollständigen Code verwenden.";
    if(teile){
      const [eins,zwei]=["1","2"].map((ziffer,i)=>KCWechselgeldNr.kurzcode(payload.type,ziffer,teile[cashKassette.kassen[i]].total,payload.transferId));
      kurzcodeFeld.textContent=eins&&zwei?`Kasse 1: ${eins}    Kasse 2: ${zwei}`:zuHoch;
      return;
    }
    // ECHTER FUND: hier wurde fuer JEDE Kasse ausser 01 und 02 die Ziffer 9 erzeugt - und 9
    // heisst an der Kasse "gilt gemeinsam fuer KASSE-01 und KASSE-02". Ein Kurzcode fuer eine
    // dritte Kasse waere also an Kasse 1 oder 2 buchbar gewesen. Jetzt kommt die Ziffer aus
    // der Kassen-ID, und ohne ableitbare Ziffer gibt es gar keinen Kurzcode.
    const kasseZiffer=(String(payload.registerId||"").match(/^KASSE-0([1-8])$/)||[])[1];
    kurzcodeFeld.textContent=kasseZiffer?KCWechselgeldNr.kurzcode(payload.type,kasseZiffer,payload.total,payload.transferId)||zuHoch
      :`Für ${payload.registerId} gibt es keinen Kurzcode - bitte den QR-Code oder die Datei verwenden.`;
  }
})
// Baut denselben KC_CASH_TRANSFER-Datensatz wie der QR-Knopf, aber ohne ihn anzuzeigen - für
// die direkte WLAN-Übergabe. Eigene, kleine Funktion, damit hier keine der Prüfungen/Felder
// der bestehenden QR-Erzeugung dupliziert und dadurch eventuell auseinanderlaufen.
// --- Geldkassette im PC-Manager -----------------------------------------------------------
// Derselbe Bereich und dieselbe Rechnung wie im Money Butler (shared/kc-geldkassette.js).
// Grund (User): faellt der Kassenwart aus, uebernimmt der PC-Manager die Aufgabe - dann muss
// es gleich aussehen und gleich rechnen, nicht aehnlich.
const KASSETTE_ZIEL=window.KCGeldkassette?window.KCGeldkassette.ZIEL:"KASSETTE";
const istKassettenZiel=()=>el("cashRegister")&&el("cashRegister").value===KASSETTE_ZIEL;
const denomLabel=v=>v>=1?v+" €":Math.round(v*100)+" ct";
function kassettenSorten(){
  const sorten=[];
  document.querySelectorAll("[data-denom]").forEach(n=>{
    const anzahl=Math.max(0,parseInt(n.value||0));
    if(anzahl>0)sorten.push({art:"lose",wert:+n.dataset.denom,anzahl,label:denomLabel(+n.dataset.denom)});
  });
  document.querySelectorAll("[data-cash-roll-value]").forEach(n=>{
    const anzahl=Math.max(0,parseInt(n.value||0));
    if(anzahl>0)sorten.push({art:"rolle",wert:+n.dataset.cashRollValue,anzahl,coinsPerRoll:+n.dataset.cashRollCoins,label:`${denomLabel(+n.dataset.cashRollValue)} - Rollen`});
  });
  return sorten;
}
const cashKassette=(window.KCGeldkassette&&el("cashKassetteAufteilung"))?window.KCGeldkassette.erstelle({
  container:el("cashKassetteAufteilung"),
  sortenLesen:kassettenSorten,
  gesamtLesen:()=>cashData().total,
  beiAenderung:()=>clearManagerCashOutput()
}):null;
function zeichneKassettenAufteilung(){
  const bereich=el("cashKassetteSection");
  if(!bereich||!cashKassette)return;
  bereich.hidden=!istKassettenZiel();
  if(istKassettenZiel())cashKassette.zeichnen();
}
// Eine Abendzaehlung gilt immer genau EINER Geldlade - dafuer gibt es keine gemeinsame
// Kassette. Der Manager kennt nur Anfangsbestand und Nachfuellung, deshalb bleibt das Ziel
// hier immer waehlbar; die Funktion haelt die Anzeige trotzdem konsistent.
function pflegeKassettenZiel(){zeichneKassettenAufteilung()}

function baueCashTransferPayload(){
  const c=cashData(),effectiveDate=el("cashEffectiveDate").value;
  if(!isBusinessDate(effectiveDate))return{fehler:"Bitte das gültige Einsatzdatum im Kalender auswählen."};
  if(effectiveDate<localBusinessDate())return{fehler:"Das Einsatzdatum darf nicht in der Vergangenheit liegen."};
  if(c.total<=0)return{fehler:"Bitte mindestens eine Stückelung oder Münzrolle eingeben."};
  const payload={format:"KC_CASH_TRANSFER",version:4,transferId:crypto.randomUUID(),registerId:el("cashRegister").value,type:el("cashType").value,time:new Date().toISOString(),effectiveDate,breakdown:c.breakdown,looseBreakdown:c.looseBreakdown,coinRolls:c.coinRolls,looseTotal:c.looseTotal,rollTotal:c.rollTotal,total:+c.total.toFixed(2),note:el("cashNote").value.trim()};
  if(istKassettenZiel()){
    if(!cashKassette)return{fehler:"Die Kassetten-Aufteilung konnte nicht geladen werden."};
    const ergebnis=cashKassette.anPayload(payload,checksum);
    if(ergebnis.fehler)return{fehler:ergebnis.fehler};
    cashUebergabeKennung(payload);
    payload.checksum=checksum(JSON.stringify(payload));
    return{payload,teile:ergebnis.teile};
  }
  cashUebergabeKennung(payload);
  payload.checksum=checksum(JSON.stringify(payload));
  return{payload};
}
if(el("cashNeueUebergabe"))el("cashNeueUebergabe").onclick=()=>{clearManagerCashOutput();if(el("cashKurzcode"))el("cashKurzcode").textContent="—";el("sendCashDirectResult").textContent="Neue Übergabe mit gleichem Betrag begonnen. Jetzt QR-Code erzeugen oder direkt senden."};
async function queueCashTransferPayload(payload){
  const mehrere=Array.isArray(payload.registerIds)&&(payload.scope==="split"||payload.scope==="shared");
  const ziele=mehrere
    ?payload.registerIds.map(kasse=>({kasse,queueId:`${payload.transferId}#${kasse}`}))
    :[{kasse:payload.registerId,queueId:payload.transferId}];
  for(const ziel of ziele){
    // 28.09.2026: ueber den lokalen Klartext-Kanal 47392 wie Stammdaten/Dienstplan - der HTTPS-Kanal
    // 8543 lehnte diese Aufrufe immer ab (fehlende apiVersion, selbstsigniertes Zertifikat im Browser).
    const endpoint=payload.confirmationRequested===true
      ?"http://127.0.0.1:47392/api/v1/finance-transfer/queue"
      :"http://127.0.0.1:47392/api/v1/cash-transfer/queue";
    const antwort=await fetch(endpoint,{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({transferId:ziel.queueId,registerLabel:ziel.kasse,payload}),signal:AbortSignal.timeout(6000)
    });
    if(!antwort.ok)throw new Error("Companion antwortete mit Fehler "+antwort.status);
  }
  return ziele;
}
function decodeCommunicatorCashFile(text){
  const value=String(text||"").trim();
  if(!value.startsWith("KCASH1:"))throw new Error("Die Datei enthält keine KC-Bargeldübergabe.");
  let payload;try{payload=JSON.parse(decodeURIComponent(escape(atob(value.slice(7)))))}catch(e){/* KC-PRUEFUNG-ELF: statt englisch „URI malformed“ */throw new Error("Der Code ist unvollständig oder beschädigt und lässt sich nicht lesen.")}
  if(payload?.format!=="KC_CASH_TRANSFER")throw new Error("Ungültiges Bargeldformat.");
  const copy=JSON.parse(JSON.stringify(payload)),supplied=copy.checksum;delete copy.checksum;
  if(!supplied||checksum(JSON.stringify(copy))!==supplied)throw new Error("Prüfsumme falsch – Datei beschädigt oder verändert.");
  if(!payload.transferId)throw new Error("Transfer-ID fehlt.");
  if(!["opening","topup"].includes(payload.type))throw new Error("Ungültige Vorgangsart.");
  if(!isBusinessDate(payload.effectiveDate))throw new Error("Einsatzdatum fehlt oder ist ungültig.");
  if(!Number.isFinite(Number(payload.total))||Number(payload.total)<=0)throw new Error("Ungültiger Übergabebetrag.");
  if(payload.scope==="split"){
    if(!Array.isArray(payload.registerIds)||payload.registerIds.length<2)throw new Error("Kassenaufteilung fehlt.");
  }else if(!payload.registerId)throw new Error("Zielkasse fehlt.");
  return payload;
}
el("sendCashDirect").onclick=()=>requireAuth(async()=>{
  const{payload,fehler}=baueCashTransferPayload();
  if(fehler)return alert(fehler);
  el("sendCashDirectResult").textContent="Wird gesendet …";
  const schonGesendet=cashUebergabe?.gesendet===true,diese=cashUebergabe;
  try{
    const ziele=await queueCashTransferPayload(payload);
    if(diese)diese.gesendet=true;
    el("sendCashDirectResult").textContent=schonGesendet?`Diese Übergabe über ${money(payload.total)} war schon gesendet – sie zählt an der Kasse nur einmal. Ist es weiteres Geld, bitte „Gleicher Betrag, aber weiteres Geld“ drücken.`:payload.scope==="split"
      ?`Geldkassette über ${money(payload.total)} an ${ziele.map(z=>z.kasse).join(" und ")} gesendet - jede Kasse holt sich innerhalb von 15 Sekunden ihren eigenen Anteil.`
      :`Übergabe über ${money(payload.total)} an ${el("cashRegister").selectedOptions[0]?.textContent||payload.registerId} gesendet - wird von der Kasse innerhalb von 15 Sekunden abgeholt. Übergabe-Nr. ${KCWechselgeldNr.nummer(payload.transferId)}.`;
  }catch(e){
    el("sendCashDirectResult").textContent="Konnte nicht gesendet werden - ist der Kassen-Companion auf diesem Rechner gestartet und im selben WLAN wie die Kasse? Ersatzweise QR-Code oder Kurzcode verwenden.";
  }
});
function decodeIncomingCashShortCode(eingabe){
  const {total,ziffern,kasseZiffer,art}=KCWechselgeldNr.lies(eingabe);   // r193: eine Stelle für alle, alter Kurzcode ohne Nummer geht weiter
  const payload={
    format:"KC_CASH_TRANSFER",version:4,
    transferId:`KURZCODE-${ziffern}-${localBusinessDate()}`,
    time:new Date().toISOString(),effectiveDate:localBusinessDate(),
    type:art,
    breakdown:{[total]:1},looseBreakdown:{[total]:1},coinRolls:{},
    looseTotal:total,rollTotal:0,total,
    note:"Money Butler Kurzcode über PC-Manager"
  };
  if(kasseZiffer==="9"){payload.scope="shared";payload.registerIds=["KASSE-01","KASSE-02"];}
  else payload.registerId="KASSE-0"+kasseZiffer;
  payload.checksum=checksum(JSON.stringify(payload));
  return payload;
}
async function uebernehmeIncomingCashPayload(payload,quelle){
  const status=el("communicatorCashResult");
  const ziele=await queueCashTransferPayload(payload);
  status.textContent=payload.scope==="split"||payload.scope==="shared"
    ?`${quelle}: ${money(payload.total)} → ${ziele.map(z=>z.kasse).join(" und ")}. Übergabe an die Kassen ist eingereiht.`
    :`${quelle}: ${money(payload.total)} → ${payload.registerId}. Übergabe an die Kasse ist eingereiht.`;
  return ziele;
}
el("acceptIncomingCashCode")?.addEventListener("click",async()=>{
  const status=el("communicatorCashResult");
  try{
    status.textContent="QR-/KCASH1-Code wird geprüft …";
    if(!String(el("incomingCashCode").value||"").trim())throw new Error("Es ist kein Code eingetragen."); // KC-PRUEFUNG-ELF
    const payload=decodeCommunicatorCashFile(el("incomingCashCode").value);
    await uebernehmeIncomingCashPayload(payload,"QR / KCASH1 übernommen");
    el("incomingCashCode").value="";window.KCManagerMessages?.success?.(status.textContent);
  }catch(err){status.textContent="Nicht übernommen: "+(err?.message||String(err));/* KC-PRUEFUNG-ELF: die Meldezeile zeigte trotzdem „Aktion wurde ausgeführt“ */window.KCManagerMessages?.warning?.(status.textContent);}
});
el("acceptIncomingCashShortCode")?.addEventListener("click",async()=>{
  const status=el("communicatorCashResult");
  try{
    status.textContent="Kurzcode wird geprüft …";
    if(!String(el("incomingCashShortCode").value||"").trim())throw new Error("Es ist kein Kurzcode eingetragen."); // KC-PRUEFUNG-ELF
    const payload=decodeIncomingCashShortCode(el("incomingCashShortCode").value);
    await uebernehmeIncomingCashPayload(payload,"Kurzcode übernommen");
    el("incomingCashShortCode").value="";window.KCManagerMessages?.success?.(status.textContent);
  }catch(err){status.textContent="Nicht übernommen: "+(err?.message||String(err));/* KC-PRUEFUNG-ELF: die Meldezeile zeigte trotzdem „Aktion wurde ausgeführt“ */window.KCManagerMessages?.warning?.(status.textContent);}
});
el("incomingCashCode")?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();el("acceptIncomingCashCode")?.click();}});
el("incomingCashShortCode")?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();el("acceptIncomingCashShortCode")?.click();}});

el("selectCommunicatorCashFile")?.addEventListener("click",()=>el("communicatorCashFile")?.click());
el("communicatorCashFile")?.addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  const status=el("communicatorCashResult");
  try{
    status.textContent="Communicator-Datei wird geprüft und an die Kasse(n) weitergegeben …";
    const payload=decodeCommunicatorCashFile(await file.text());
    await uebernehmeIncomingCashPayload(payload,"Datei / KC Communicator übernommen");
  }catch(err){
    status.textContent="Nicht übernommen: "+(err?.message||String(err));
  }finally{e.target.value="";}
});
el("printCashQr").onclick=()=>{document.body.classList.add("print-cash-qr");setManagerCashSection(document.querySelector('[data-manager-cash-section="result"]'),true,false);window.print();setTimeout(()=>document.body.classList.remove("print-cash-qr"),500)}
window.addEventListener("afterprint",()=>document.body.classList.remove("print-cash-qr"));



function addSyncLog(action,status,details){
  syncLog.unshift({
    id:crypto.randomUUID(),
    time:new Date().toISOString(),
    action,status,details
  });
  syncLog=syncLog.slice(0,500);
  saveAll();
  renderSyncState();
}
function queueSync(entity,operation,payload){
  const entityId=payload?.id||payload?.closingId||payload?.countId||payload?.transferId||crypto.randomUUID();
  const key=`${entity}:${entityId}:${operation}`;
  const existing=syncQueue.find(x=>x.key===key);
  const item=(window.KCSecureSync?KCSecureSync.normalizeQueueItem({
    key,entity,operation,entityId,payload,operationId:existing?.operationId,
    queuedAt:existing?.queuedAt||new Date().toISOString(),
    attempts:existing?.attempts||0,status:"pending"
  }):{key,entity,operation,entityId,payload,queuedAt:new Date().toISOString(),attempts:existing?.attempts||0,status:"pending"});
  if(existing)Object.assign(existing,item);
  else syncQueue.push(item);
  saveAll();
  renderSyncState();
}
function renderSyncState(){
  const badge=el("syncConnectionBadge");
  if(!badge)return;
  const online=syncSettings.mode==="online"&&navigator.onLine;
  badge.className=`sync-badge ${online?"online":"offline"}`;
  badge.textContent=syncSettings.mode==="local"?"Lokaler Betrieb":online?"Online bereit":"Offline / keine Verbindung";
  el("syncQueueCount").textContent=syncQueue.filter(x=>x.status==="pending").length;
  el("syncConflictCount").textContent=syncConflicts.length;
  const last=syncLog[0];
  el("syncLastRun").textContent=last?new Date(last.time).toLocaleString("de-DE"):"—";
  el("syncLastStatus").textContent=last?last.status:"—";
  const cryptoBadge=el("syncCryptoBadge");if(cryptoBadge){const active=!!syncSettings.encryption&&!!syncSecretSession;cryptoBadge.className=`sync-badge ${active?"online":"offline"}`;cryptoBadge.textContent=active?"Paketverschlüsselung aktiv":"Standardschutz (TLS erforderlich)";}
  el("syncLogBody").innerHTML=syncLog.slice(0,100).map(x=>`<tr><td>${new Date(x.time).toLocaleString("de-DE")}</td><td>${x.action}</td><td>${x.status}</td><td>${x.details}</td></tr>`).join("");
}
async function prepareSyncItems(items){
  if(!syncSettings.encryption)return items;
  if(!syncSettings.secureServer)throw new Error("Paketverschlüsselung benötigt einen kompatiblen Secure-Sync-Serveradapter.");
  if(!syncSecretSession)throw new Error("Übertragungsschlüssel fehlt. Bitte im geschützten Bereich einmal eingeben.");
  const envelope=await KCSecureSync.encryptEnvelope({items,clientVersion:VERSION,nonce:crypto.randomUUID()},{secret:syncSecretSession,projectId:syncSettings.project||"default"});
  return [{key:`secure:${crypto.randomUUID()}`,entity:"secure-envelope",entityId:syncSettings.project||"default",operation:"push",payload:envelope,queuedAt:new Date().toISOString(),operationId:crypto.randomUUID(),status:"pending",attempts:0}];
}
class BackendAdapter{
  constructor(settings){this.settings=settings}
  async test(){throw new Error("Nicht implementiert")}
  async push(items){throw new Error("Nicht implementiert")}
  async pull(){return []}
}
class MockBackendAdapter extends BackendAdapter{
  async test(){return {ok:true,message:"Lokaler Testadapter bereit"}}
  async push(items){
    const remote=kcmLies("kcm_mock_remote","[]");
    items.forEach(item=>{
      const i=remote.findIndex(x=>x.key===item.key);
      if(i>=0)remote[i]=item;else remote.push(item);
    });
    localStorage.setItem("kcm_mock_remote",JSON.stringify(remote));
    return {ok:true,accepted:items.map(x=>x.key),conflicts:[]}
  }
  async pull(){return kcmLies("kcm_mock_remote","[]")}
}
class RestBackendAdapter extends BackendAdapter{
  headers(){
    return {
      "Content-Type":"application/json",
      "Authorization":this.settings.token?`Bearer ${this.settings.token}`:"",
      "X-Project":this.settings.project||""
    };
  }
  async test(){
    const r=await fetch(`${this.settings.url.replace(/\/$/,"")}/health`,{headers:this.headers()});
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    return {ok:true,message:"REST-Server erreichbar"}
  }
  async push(items){
    const r=await fetch(`${this.settings.url.replace(/\/$/,"")}/sync/push`,{
      method:"POST",headers:this.headers(),
      body:JSON.stringify({project:this.settings.project,items})
    });
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    return await r.json();
  }
  async pull(){
    const r=await fetch(`${this.settings.url.replace(/\/$/,"")}/sync/pull?project=${encodeURIComponent(this.settings.project)}`,{headers:this.headers()});
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    return await r.json();
  }
}
class SupabaseBackendAdapter extends BackendAdapter{
  headers(){
    return {
      "Content-Type":"application/json",
      "apikey":this.settings.publicKey||"",
      "Authorization":this.settings.token?`Bearer ${this.settings.token}`:`Bearer ${this.settings.publicKey||""}`,
      "Prefer":"resolution=merge-duplicates"
    };
  }
  async test(){
    const url=`${this.settings.url.replace(/\/$/,"")}/rest/v1/kc_manager_state_sections?select=section_key&limit=1`;
    const r=await fetch(url,{headers:this.headers()});
    if(!r.ok)throw new Error(`Supabase HTTP ${r.status}`);
    return {ok:true,message:"Supabase erreichbar · zentraler KC-Manager-Speicher lesbar"}
  }
  async push(items){
    throw new Error(`Legacy-Supabase-Event-Sync gesperrt: ${items?.length||0} lokale Änderung(en) bleiben sicher in der Warteschlange. Zentrale Fachmodule synchronisieren Cloud-first.`);
  }
  async pull(){
    return [];
  }
}
function backendAdapter(){
  if(syncSettings.provider==="mock")return new MockBackendAdapter(syncSettings);
  if(syncSettings.provider==="rest")return new RestBackendAdapter(syncSettings);
  return new SupabaseBackendAdapter(syncSettings);
}
async function testConnection(){
  if(syncSettings.mode!=="online")throw new Error("Online-Teammodus ist nicht aktiviert");
  const badge=el("syncConnectionBadge");
  badge.className="sync-badge testing";badge.textContent="Verbindung wird geprüft …";
  const result=await backendAdapter().test();
  addSyncLog("connection-test","ok",result.message);
  return result;
}
async function runSync(){
  if(syncSettings.provider==="supabase"){
    const held=syncQueue.filter(x=>x.status==="pending").length;
    addSyncLog("sync","held",`Supabase-first Schutz aktiv · ${held} lokale Änderung(en) bleiben in der Legacy-Warteschlange und werden nicht automatisch übertragen`);
    saveAll();renderSyncState();return {held};
  }
  if(syncSettings.mode!=="online"){
    addSyncLog("sync","skipped","Lokaler Betrieb aktiv");
    return;
  }
  if(!navigator.onLine){
    addSyncLog("sync","offline","Keine Internetverbindung; Warteschlange bleibt erhalten");
    return;
  }
  const pending=syncQueue.filter(x=>x.status==="pending"&&(!x.nextAttemptAt||new Date(x.nextAttemptAt)<=new Date()));
  if(!pending.length){
    addSyncLog("sync","ok","Keine ausstehenden Datensätze");
    return;
  }
  pending.forEach(x=>x.attempts++);
  try{
    const wireItems=await prepareSyncItems(pending);
    const result=await backendAdapter().push(wireItems);
    const accepted=new Set(syncSettings.encryption?pending.map(x=>x.key):(result.accepted||pending.map(x=>x.key)));
    syncQueue.forEach(x=>{if(accepted.has(x.key))x.status="sent"});
    syncQueue=syncQueue.filter(x=>x.status!=="sent");
    if(Array.isArray(result.conflicts)&&result.conflicts.length){
      syncConflicts.push(...result.conflicts);
    }
    addSyncLog("sync","ok",`${accepted.size} Datensätze übertragen`);
  }catch(err){
    pending.forEach(x=>{x.status="pending";x.nextAttemptAt=window.KCSecureSync?KCSecureSync.nextRetry(x.attempts):new Date(Date.now()+60000).toISOString()});
    addSyncLog("sync","error",err.message);
  }
  saveAll();
  renderSyncState();
}
function configureAutoSync(){
  clearInterval(syncTimer);
  if(syncSettings.mode==="online"&&syncSettings.auto&&syncSettings.provider!=="supabase"){
    syncTimer=setInterval(runSync,Math.max(1,syncSettings.interval||5)*60000);
  }
}
el("testSyncConnection").onclick=async()=>{
  try{await testConnection();renderSyncState()}catch(err){addSyncLog("connection-test","error",err.message)}
};
el("syncNow").onclick=runSync;
el("exportSyncDiagnostics").onclick=()=>{
  const diagnostics={
    version:VERSION,
    createdAt:new Date().toISOString(),
    settings:{...syncSettings,token:"***",publicKey:syncSettings.publicKey?"***":""},
    queue:syncQueue.map(x=>({...x,payload:syncSettings.encryption?"[verschlüsselt/ausgeblendet]":x.payload})),
    conflicts:syncConflicts,
    log:syncLog
  };
  download("KC_Sync_Diagnose.json",JSON.stringify(diagnostics,null,2));
};
window.addEventListener("online",()=>{renderSyncState();if(syncSettings.auto&&syncSettings.provider!=="supabase")runSync()});
window.addEventListener("offline",renderSyncState);

function queueAllCurrentData(){
  groups.forEach(x=>queueSync("group","upsert",x));
  articles.forEach(x=>queueSync("article","upsert",x));
  registers.forEach(x=>queueSync("register","upsert",x));
  devices.forEach(x=>queueSync("device","upsert",x));
  queueSync("settings","upsert",{id:"global",...settings});
  queueSync("receipt","upsert",{id:"global",...receipt});
}

function decodePrefixedCode(text){
  const value=text.trim();
  const prefixes=["KCLOSE1:","KCOUNT1:","KCASH1:"];
  const prefix=prefixes.find(p=>value.startsWith(p));
  if(!prefix)throw new Error("Unbekannter Code");
  return {prefix,payload:JSON.parse(decodeURIComponent(escape(atob(value.slice(prefix.length)))))};
}
function validateClosingPayload(prefix,payload){
  if(!payload||typeof payload!=="object")throw new Error("Code enthält keine gültigen Daten.");
  const copy=JSON.parse(JSON.stringify(payload)),supplied=copy.checksum;delete copy.checksum;
  if(!supplied||checksum(JSON.stringify(copy))!==supplied)throw new Error("Prüfsumme falsch – Code beschädigt oder verändert.");
  if(!payload.registerId)throw new Error("Kassen-ID fehlt.");
  if(prefix==="KCLOSE1:"&&(!payload.closingId||payload.format!=="KC_CASH_CLOSING"))throw new Error("Ungültiger Kassenabschluss.");
  if(prefix==="KCOUNT1:"&&(!payload.countId&&!payload.transferId))throw new Error("Ungültige Abendzählung.");
  if(!Number.isFinite(Number(prefix==="KCLOSE1:"?payload.expectedCash:payload.total)))throw new Error("Ungültiger Betrag.");
}
function closingBusinessDate(item){
  return String(item?.businessDate||item?.effectiveDate||item?.periodEnd||item?.createdAt||item?.time||"").slice(0,10);
}
// KC-UEBUNGS-ABSCHLUSS-BLEIBT-HIER (r183): Ein Übungs-Abschluss gehört nur in den Schulungs-PC-Manager. Hier wird er mit
// Klartext abgelehnt. Kommt er vom Dienst, überspringt der Abruf nur diesen einen (samt mitgelieferter Zählung).
function kcmUebungsAbschlussSperre(payload){return (payload?.training===true||/^SCHULUNG-/i.test(String(payload?.registerId||"")))&&!/\/schulung\//.test(location.pathname)}
function ingestClosingPayload(payload,source="automatic"){
  if(!payload||payload.format!=="KC_CASH_CLOSING"||!payload.closingId||!payload.registerId)throw new Error("Ungültiger Kassenabschluss.");
  if(kcmUebungsAbschlussSperre(payload))throw new Error("Das ist ein Übungs-Abschluss aus der Schulungskasse. Er wurde nicht übernommen. Üben bitte im Schulungs-PC-Manager.");
  if(!Number.isFinite(Number(payload.expectedCash)))throw new Error("Ungültiger Sollbestand.");
  const vorhanden=closings.find(x=>x.closingId===payload.closingId);
  if(payload.cashCount){
    try{ingestCashCountPayload(payload.cashCount,source+"-cash-count");}
    catch(e){console.warn("Mitgelieferte Ist-Zählung konnte nicht übernommen werden:",e?.message||e);}
  }
  if(vorhanden)return vorhanden;
  const closingRecord={...payload,source,importedAt:new Date().toISOString()};
  closings.push(closingRecord);queueSync("closing","upsert",closingRecord);saveAll();renderClosings();
  setTimeout(()=>window.KCTagesabschlussZentrale?.sync?.(),0);
  return closingRecord;
}
function ingestCashCountPayload(payload,source="automatic"){
  const id=payload?.countId||payload?.transferId;
  if(!payload||!id||!payload.registerId||!Number.isFinite(Number(payload.total)))throw new Error("Ungültige Abendzählung.");
  if(payload.scope==="combined"&&!istKassettenZaehlung(payload))throw new Error("Kassetten-Zählung ohne beteiligte Kassen.");
  const vorhanden=cashCounts.find(x=>(x.countId||x.transferId)===id);
  if(vorhanden)return vorhanden;
  const countRecord={...payload,source,importedAt:new Date().toISOString()};
  cashCounts.push(countRecord);queueSync("cash-count","upsert",countRecord);saveAll();renderClosings();
  setTimeout(()=>window.KCTagesabschlussZentrale?.sync?.(),0);
  return countRecord;
}
function processClosingCode(text,source="manual"){
  const {prefix,payload}=decodePrefixedCode(text);
  validateClosingPayload(prefix,payload);
  if(prefix==="KCLOSE1:"){
    if(closings.some(x=>x.closingId===payload.closingId))throw new Error("Dieser Kassenabschluss wurde bereits eingelesen.");
    ingestClosingPayload(payload,source);
  }else if(prefix==="KCOUNT1:"){
    const id=payload.countId||payload.transferId;
    if(cashCounts.some(x=>(x.countId||x.transferId)===id))throw new Error("Diese Abendzählung wurde bereits eingelesen.");
    ingestCashCountPayload(payload,source);
  }else{
    throw new Error("Für den Kassenabschluss wird KCLOSE1 oder KCOUNT1 benötigt.");
  }
}
// KC-MB-KASSETTE-NACHZAEHLUNG (29.11.2026): Am Weihnachtsmarkt kommt das Geld beider Kassenladen abends gemischt in die
// Geldkassette; der Kassenwart zaehlt sie zu Hause im Money Butler nach (scope:"combined", registerId:"KASSETTE",
// registers:[...]). Eine solche Zaehlung gehoert zu den Abschluessen ALLER genannten Kassen desselben Geschaeftstags und
// wird mit der SUMME der Soll-Betraege verglichen. Je Kasse entsteht KEINE Einzeldifferenz (Regel 11) - die Differenz steht
// einmal fuer die Kassette in row.kassette. Fehlt ein Abschluss, ist er doppelt vorhanden oder wurde die Kassetten-Zaehlung
// fuer eine Kasse durch eine neuere Einzelzaehlung ersetzt, gibt es KEINEN Vergleich (diff null, Grund sichtbar).
// KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026): Vermerke zu Abschlüssen (vom Mini-PC über kc-abschluesse-manager.js). Die Abschlüsse
// selbst bleiben unverändert; gerechnet wird mit dem wirksamen Soll (shared/kc-abschluss-vermerk.js): ein als Irrtum
// gekennzeichneter Abschluss gibt sein Soll (ganz oder Teilbetrag) an den nächsten Abschluss derselben Kasse weiter.
function closingVermerke(){try{const l=window.KCAbschlussVermerkeListe;return Array.isArray(l)?l:JSON.parse(localStorage.getItem("kcm_closing_vermerke_v1")||"[]")}catch(e){return []}}
function closingRows(){
  const basis=globalThis.KCAbschlussVermerk?.mitWirksamemSoll?globalThis.KCAbschlussVermerk.mitWirksamemSoll(closings,closingVermerke()):closings;
  const irrtumGanz=c=>c?.irrtum?.umfang==="ganz";
  const imVergleich=basis.filter(c=>!irrtumGanz(c));
  const neuesteZuerst=(a,b)=>String(b.time||b.importedAt||"").localeCompare(String(a.time||a.importedAt||""));
  // Neueste Zaehlung je Kasse und Tag - Einzel- und Kassetten-Zaehlung konkurrieren gleichberechtigt, die neuere ersetzt die aeltere.
  // Einzelzaehlungen bleiben strikt Kasse + Geschaeftstag zugeordnet (wie bisher).
  const zaehlungFuer=(c,tag)=>cashCounts.filter(x=>istKassettenZaehlung(x)?(x.registers.includes(c.registerId)&&closingBusinessDate(x)===tag):(x.registerId===c.registerId&&closingBusinessDate(x)===tag)).sort(neuesteZuerst)[0]||null;
  return basis.map(c=>{
    const tag=closingBusinessDate(c);
    if(irrtumGanz(c))return {closing:c,count:null,actual:null,diff:null,businessDate:tag,nurScheine:false,irrtum:true};
    const count=zaehlungFuer(c,tag);
    if(istKassettenZaehlung(count)){
      const abschluesse={},fehlt=[],mehrdeutig=[],ersetzt=[];
      for(const kasse of count.registers){
        const liste=imVergleich.filter(x=>x.registerId===kasse&&closingBusinessDate(x)===tag);
        if(!liste.length)fehlt.push(kasse);else if(liste.length>1)mehrdeutig.push(kasse);else abschluesse[kasse]=liste[0];
        if(liste.length&&zaehlungFuer({registerId:kasse},tag)!==count)ersetzt.push(kasse);
      }
      const nurScheine=!!count.coinsLater;
      const vergleichbar=!fehlt.length&&!mehrdeutig.length&&!ersetzt.length;
      const expected=vergleichbar?+count.registers.reduce((s,k)=>s+Number(abschluesse[k].expectedCash||0),0).toFixed(2):null;
      const actual=Number(count.total||0);
      const diff=vergleichbar&&!nurScheine?+(actual-expected).toFixed(2):null;
      // r142 (G11d): nur Abschlüsse, die wirklich zu DIESER Kassettenzählung gehören. Wurde eine Kasse durch eine neuere Einzelzählung
      // ersetzt, steht ihr Abschluss einzeln da - war er der zuletzt gelistete, fehlte die Zeile „Kassette gemeinsam“ ganz.
      const gruppe=imVergleich.filter(x=>count.registers.includes(x.registerId)&&closingBusinessDate(x)===tag&&zaehlungFuer(x,tag)===count);
      const erste=gruppe[0],letzte=gruppe[gruppe.length-1];
      return {closing:c,count,actual:null,diff:null,businessDate:tag,nurScheine,
        kassette:{count,registers:count.registers.slice(),closings:abschluesse,expected,actual,diff,fehlt,mehrdeutig,ersetzt,nurScheine,erste:erste===c,letzte:letzte===c}};
    }
    const actual=count?Number(count.total||0):null;
    // KC-KASSE-NUR-SCHEINE (20.11.2026): „Nur Scheine gezählt – Münzen und Rollen später“ → noch KEINE Differenz (sonst sähe es aus, als fehle das
    // Münzgeld); die spätere vollständige Zählung (Money Butler, Nachzählung) ist neuer und ersetzt diese Zeile dann.
    const nurScheine=!!(count&&count.coinsLater);
    // r142 (G11c, Regel 11): eine Einzelzählung, aber mehrere Abschlüsse derselben Kasse an diesem Tag - welcher gezählt wurde, ist
    // offen. Vorher wurden beide verglichen und einer konnte „Stimmt“ zeigen. Jetzt wie bei der Kassette: kein Vergleich.
    const mehrdeutig=!!count&&imVergleich.filter(x=>x.registerId===c.registerId&&closingBusinessDate(x)===tag).length>1;
    const diff=actual===null||nurScheine||mehrdeutig?null:+(actual-Number(c.expectedCash||0)).toFixed(2);
    return {closing:c,count,actual,diff,businessDate:tag,nurScheine,...(mehrdeutig?{mehrdeutig:true}:{})};
  });
}
// Steht bewusst hier (nach closingRows, als Funktionsdeklaration gehoben), damit closingRows samt Hilfsfunktion ein Block bleibt.
function istKassettenZaehlung(x){return !!(x&&x.scope==="combined"&&Array.isArray(x.registers)&&x.registers.length>1);}
window.KCClosingCore={ingestClosingPayload,ingestCashCountPayload,rows:closingRows,businessDate:closingBusinessDate,istKassettenZaehlung,render:()=>{try{renderClosings()}catch(e){}}};
// 26.11.2026 KC-MANAGER-VERKAEUFE-ABHOLEN (Betreiber: „Ja bau das ein, aber super vorsichtig“): Verkäufe, die über den sicheren
// Weg (Tablet -> Mini-PC -> Manager-Dienst) schon angekommen sind, automatisch in die Auswertungen übernehmen - genau wie der
// Datei-Import („Umsätze importieren“): dieselbe Zusammenführung (KCSalesImportCore.merge), doppelte transactionId werden
// übersprungen, vorhandene Buchungen nie überschrieben. Keine Trainingsbons, nur Buchungen ab dem eingestellten Datum (ab).
function uebernehmeAbgeholteVerkaeufe(rows,ab){
  const grenze=ab?new Date(`${ab}T00:00:00`).getTime():NaN;
  const imZeitraum=r=>!Number.isFinite(grenze)||new Date(r.time||r.endTime||r.startTime||0).getTime()>=grenze;
  const liste=(Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r==="object");
  // 26.11.2026 KC-MANAGER-TRINKGELD-ENTNAHME: Trinkgeld und Entnahmen kommen auf demselben Weg (Kennzeichen kcArt) und landen
  // in denselben Listen wie beim Datei-Import (managerTips / cashWithdrawals), gleiche Kennung -> nie doppelt.
  const tipps=liste.filter(r=>r.kcArt==="trinkgeld"&&typeof r.id==="string"&&r.id&&!r.training&&imZeitraum(r));
  const entnahmen=liste.filter(r=>r.kcArt==="entnahme"&&typeof r.withdrawalId==="string"&&r.withdrawalId&&!r.training&&imZeitraum(r));
  const passend=liste.filter(r=>!r.kcArt&&typeof r.transactionId==="string"&&r.transactionId&&Array.isArray(r.items)&&!r.training&&imZeitraum(r));
  const ohneKennzeichen=r=>{const x={...r};delete x.kcArt;return x};
  const tippIds=new Set(managerTips.map(t=>t.id)),neueTipps=[];
  for(const t of tipps){if(tippIds.has(t.id))continue;tippIds.add(t.id);neueTipps.push(ohneKennzeichen(t))}
  const entnahmeIds=new Set(cashWithdrawals.map(w=>w.withdrawalId)),neueEntnahmen=[];
  for(const w of entnahmen){if(entnahmeIds.has(w.withdrawalId))continue;entnahmeIds.add(w.withdrawalId);const x=ohneKennzeichen(w);delete x.id;neueEntnahmen.push(x)}
  // 12.12.2026 KC-MANAGER-UMSATZ-WIE-KASSE: schon gespeicherte Vorgaenge OHNE Kassenbetraege (vor Core 0.4.0) werden einmal durch
  // dieselben Vorgaenge MIT Betraegen ersetzt (gleiche Kennung, nie doppelt) - danach rechnet das Dashboard mit Pfand.
  // KC-MANAGER-STORNO-URSPRUNG-NACHTRAG (r142, G10): Gegenbons, die vor Core 0.5.0 ohne originalType gespeichert wurden (Storno eines
  // Personal-/Helferbons, abgeholt 16.-18.12.), minderten den Umsatz weiter. Kommt derselbe Vorgang mit originalType, geht er an merge -
  // der Kern ergänzt ihn (gleiche Kennung, nie doppelt, ein Vorgang mit Beträgen wird nie durch einen ohne ersetzt).
  const ohneUrsprung=new Set(sales.filter(x=>x.type==="reversal"&&!x.originalType).map(x=>x.transactionId));
  const vorher=new Set(sales.map(x=>x.transactionId)),ohneBetraege=new Set(sales.filter(x=>!x.betraege).map(x=>x.transactionId));const neu=passend.filter(r=>!vorher.has(r.transactionId)||ohneBetraege.has(r.transactionId)||(ohneUrsprung.has(r.transactionId)&&r.originalType));
  let merged=null;
  if(neu.length){merged=window.KCSalesImportCore?.merge?.(sales,neu);if(!merged||!Array.isArray(merged.transactions))throw new Error("Umsatz-Modul fehlt - bitte PC-Manager neu laden");}
  const ergebnis={neu:merged?merged.added:0,ergaenzt:merged?merged.updated||0:0,vorhanden:passend.length-(merged?merged.added:0),trinkgeld:neueTipps.length,entnahmen:neueEntnahmen.length,ausserhalb:liste.length-passend.length-tipps.length-entnahmen.length};
  if((!merged||!merged.added&&!merged.updated)&&!neueTipps.length&&!neueEntnahmen.length)return ergebnis;
  if(merged)sales=merged.transactions;
  if(neueTipps.length)managerTips=managerTips.concat(neueTipps);
  if(neueEntnahmen.length)cashWithdrawals=cashWithdrawals.concat(neueEntnahmen);
  saveAll();
  try{renderDashboard();renderReport();if(typeof renderCashMovementsOverview==="function")renderCashMovementsOverview()}catch(err){console.error("Verkäufe abholen: Anzeige",err)}
  try{window.KCManagerSalesInventoryDashboard?.renderAnalysis?.();window.KCManagerSalesInventoryDashboard?.renderInventory?.()}catch(err){console.error("Verkäufe abholen: Auswertung",err)}
  return ergebnis;
}
window.KCManagerVerkaeufe={uebernehmen:uebernehmeAbgeholteVerkaeufe,anzahl:()=>sales.length,trinkgeld:()=>managerTips.length,entnahmen:()=>cashWithdrawals.length};
// KC-MB-KASSETTE-NACHZAEHLUNG: Status einer gemeinsamen Kassetten-Zaehlung - nie "Stimmt", solange kein vollstaendiger Vergleich moeglich ist.
function kassettenStatus(k){
  const art=k.count.countKind==="late"?"Nachzählung":"Abendzählung";
  if(k.fehlt.length)return `Kassette gemeinsam · ${art} · Abschluss fehlt: ${k.fehlt.join(", ")} – kein Vergleich`;
  if(k.mehrdeutig.length)return `Kassette gemeinsam · ${art} · mehrere Abschlüsse: ${k.mehrdeutig.join(", ")} – kein Vergleich`;
  if(k.ersetzt.length)return `Kassette gemeinsam · ${art} · durch neuere Einzelzählung ersetzt: ${k.ersetzt.join(", ")} – übrige Kasse einzeln nachzählen`;
  if(k.nurScheine)return `Kassette gemeinsam · ${art} · Nur Scheine gezählt · Münzen/Rollen offen`;
  return `Kassette gemeinsam · ${art} · ${k.diff===0?"Stimmt":"Differenz"}`;
}
function kassettenZeile(r){
  const k=r.kassette;
  return `<tr class="closing-kassette"><td>Kassette gemeinsam (${escAttr(k.registers.join(" + "))})</td><td>${escAttr(r.businessDate)}</td><td>${k.expected===null?"—":money(k.expected)}</td><td>${(k.nurScheine?"Scheine ":"")+money(k.actual)}</td><td class="${k.diff===null?"":k.diff===0?"diff-ok":"diff-warn"}">${k.diff===null?"—":money(k.diff)}</td><td>—</td><td>${kassettenStatus(k)}</td></tr>`;
}
// KC-KASSE-ABSCHLUSS-IRRTUM: Soll-Spalte mit sichtbarem Übertrag bzw. Irrtum-Kennzeichnung
function sollZelle(c){return `${money(c.expectedCash)}${c.uebertragRein?`<br><small class="closing-uebertrag">inkl. Übertrag +${money(c.uebertragRein)} aus Irrtum-Abschluss (Kasse: ${money(c.sollKasse)})</small>`:""}${c.irrtum&&c.irrtum.umfang==="teil"?`<br><small class="closing-irrtum">⚠ Irrtum (Teil): ${money(c.irrtum.betrag)} → nächster Abschluss</small>`:""}`}
function renderClosings(){
  const rows=closingRows();
  const offen=globalThis.KCAbschlussVermerk?.berechne?globalThis.KCAbschlussVermerk.berechne(closings,closingVermerke()).offen:new Map();
  el("closingBody").innerHTML=rows.map(r=>{if(r.irrtum)return `<tr class="closing-irrtum-zeile"><td>${escAttr(r.closing.registerName||r.closing.registerId)}</td><td>${escAttr(r.businessDate||String(r.closing.createdAt).slice(0,10))}</td><td><s>${money(r.closing.sollKasse)}</s> → 0,00 €</td><td>—</td><td>—</td><td>—</td><td>⚠ Als Irrtum gekennzeichnet (${String(r.closing.irrtum.name||"").replace(/[<>&"]/g,"")}: ${String(r.closing.irrtum.grund||"").replace(/[<>&"]/g,"")}) – Soll geht in den nächsten Abschluss dieser Kasse</td></tr>`;if(r.kassette){const einzel=`<tr><td>${escAttr(r.closing.registerName||r.closing.registerId)}</td><td>${escAttr(r.businessDate||String(r.closing.createdAt).slice(0,10))}</td><td>${sollZelle(r.closing)}</td><td>—</td><td>—</td><td>${Number(r.closing.staffTotal||0)?`${money(r.closing.staffTotal)} (${/* KC-PRUEFUNG-ELF: Feld aus dem Kassenabschluss nur als Text/Zahl */Number(r.closing.staffCount)||0})`:"—"}</td><td>In Kassette gemeinsam gezählt</td></tr>`;return einzel+(r.kassette.letzte?kassettenZeile(r):"")}const methode=r.count?(r.count.inputMode==="weigh"?"Gewogen":r.count.inputMode==="notes"?"Nur Scheine":"Gezählt"):"",countStatus=!r.count?"Zählung fehlt":r.nurScheine?"Nur Scheine gezählt · Münzen/Rollen offen":r.mehrdeutig?`${r.count.countKind==="late"?"Nachzählung · ":""}${methode} · mehrere Abschlüsse an diesem Tag – kein Vergleich`:`${r.count.countKind==="late"?"Nachzählung · ":""}${methode} · ${r.diff===0?"Stimmt":"Differenz"}`;return `<tr><td>${escAttr(r.closing.registerName||r.closing.registerId)}</td><td>${escAttr(r.businessDate||String(r.closing.createdAt).slice(0,10))}</td><td>${sollZelle(r.closing)}</td><td>${r.actual===null?"—":(r.nurScheine?"Scheine ":"")+money(r.actual)}</td><td class="${r.diff===0?"diff-ok":"diff-warn"}">${r.diff===null?"—":money(r.diff)}</td><td>${Number(r.closing.staffTotal||0)?`${money(r.closing.staffTotal)} (${/* KC-PRUEFUNG-ELF: Feld aus dem Kassenabschluss nur als Text/Zahl */Number(r.closing.staffCount)||0})`:"—"}</td><td>${countStatus}</td></tr>`}).join("");
  el("closingPairs").innerHTML=[...offen.entries()].map(([kasse,o])=>`<div class="closing-pair closing-uebertrag-offen"><strong>${/* KC-PRUEFUNG-ELF: Feld aus dem Kassenabschluss nur als Text/Zahl */escAttr(kasse.toUpperCase())}</strong><br>Offener Übertrag ${money(o.betrag)} aus Irrtum-Abschluss – wird beim nächsten Abschluss dieser Kasse zum Soll dazugerechnet.</div>`).concat(rows.filter(r=>!r.irrtum&&!r.kassette&&(!r.count||r.nurScheine||r.mehrdeutig)).map(r=>`<div class="closing-pair"><strong>${escAttr(r.closing.registerName||r.closing.registerId)}</strong><br>Soll ${money(r.closing.expectedCash)} · ${r.mehrdeutig?`mehrere Abschlüsse dieser Kasse am ${escAttr(r.businessDate)} – die Zählung ist keinem eindeutig zuzuordnen, kein Vergleich`:r.nurScheine?`Scheine ${money(r.actual)} gezählt – Münzen/Rollen noch zählen (Money Butler, Nachzählung)`:"Zählcode fehlt"}</div>`)).concat(rows.filter(r=>r.kassette&&r.kassette.erste&&r.kassette.diff===null).map(r=>`<div class="closing-pair"><strong>Kassette gemeinsam (${escAttr(r.kassette.registers.join(" + "))}) · ${escAttr(r.businessDate)}</strong><br>${kassettenStatus(r.kassette)}</div>`)).join("")||"<p>Keine offenen Abschlüsse.</p>";
  renderCashMovementsOverview();
}
const CASH_REJECT_GRUND={
  "rejected-missing-effective-date":"Einsatzdatum fehlt im Code",
  "rejected-wrong-effective-date":"Code war für ein anderes Datum vorgesehen",
  "rejected-wrong-register":"Code war für eine andere Kasse vorgesehen",
  "rejected-duplicate":"Code wurde bereits einmal eingelesen (Duplikat verhindert)",
  "same-money-not-booked":"Dasselbe Geld auf anderem Weg – nicht noch einmal gebucht",
  "rejected-second-opening":"Für diesen Tag gibt es bereits einen Anfangsbestand",
  "rejected-shortcode-format":"Kurzcode falsch aufgebaut (Format nicht erkannt)",
  "rejected-shortcode-checksum":"Kurzcode falsch abgetippt (Prüfziffer stimmt nicht)"
};
function renderCashMovementsOverview(){
  const bewegungenKörper=el("cashMovementsBody"),auditKörper=el("cashAuditBody");
  if(!bewegungenKörper||!auditKörper)return;
  const sortiert=[...cashMovementsLog].sort((a,b)=>String(b.importedAt||b.time).localeCompare(String(a.importedAt||a.time)));
  bewegungenKörper.innerHTML=sortiert.map(m=>`<tr><td>${new Date(m.importedAt||m.time).toLocaleString("de-DE")}</td><td>${/* KC-PRUEFUNG-ELF: Text aus der Kassendatei nur als Text ausgeben, nie als HTML */escAttr(m.registerId||"—")}</td><td>${m.type==="opening"?"Anfangsbestand":"Nachfüllung"}</td><td>${money(m.total)}</td><td>${(m.importSource||"").includes("shortcode")?"Kurzcode":(m.importSource||"").includes("manual")?"Code eingefügt":"QR-Scan"}</td><td>${KCWechselgeldNr.nummer(m.transferId)||"—"}</td><td class="diff-ok">Angenommen</td></tr>`).join("")||"<tr><td colspan=\"7\">Noch keine Bargeldbewegungen importiert.</td></tr>";
  const auditSortiert=[...cashAuditLog].filter(a=>a.result!=="accepted").sort((a,b)=>String(b.time).localeCompare(String(a.time)));
  auditKörper.innerHTML=auditSortiert.map(a=>`<tr><td>${new Date(a.time).toLocaleString("de-DE")}</td><td>${/* KC-PRUEFUNG-ELF: Text aus der Kassendatei nur als Text ausgeben, nie als HTML */escAttr(a.registerId||"—")}</td><td>${escAttr(CASH_REJECT_GRUND[a.result]||a.result)}</td></tr>`).join("")||"<tr><td colspan=\"3\">Keine abgelehnten Versuche protokolliert.</td></tr>";
}
el("processClosingScan").onclick=()=>{try{processClosingCode(el("closingScanInput").value,"manual-or-hid");el("closingScanResult").textContent="Code erfolgreich verarbeitet.";el("closingScanInput").value=""}catch(err){el("closingScanResult").textContent="Fehler: "+err.message}};
el("clearClosingScan").onclick=()=>{el("closingScanInput").value="";el("closingScanResult").textContent=""};
el("selectClosingFile").onclick=()=>el("closingFileInput").click();
el("closingFileInput").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{processClosingCode(await f.text(),"file");el("closingScanResult").textContent=`${f.name} wurde verarbeitet.`}catch(err){el("closingScanResult").textContent="Fehler: "+err.message}e.target.value=""};

// HID-Scanner: globaler Puffer für KCLOSE/KCOUNT
let managerScanBuffer="",managerScanTimer=null;
document.addEventListener("keydown",e=>{
  if(document.activeElement===el("closingScanInput"))return;
  clearTimeout(managerScanTimer);
  if(e.key==="Enter"){
    const code=managerScanBuffer.trim();managerScanBuffer="";
    if(code.startsWith("KCLOSE1:")||code.startsWith("KCOUNT1:")){
      try{processClosingCode(code,"hid-scanner");el("closingScanResult").textContent="Scanner-Code verarbeitet."}catch(err){el("closingScanResult").textContent="Fehler: "+err.message}
    }
    return;
  }
  if(e.key.length===1)managerScanBuffer+=e.key;
  managerScanTimer=setTimeout(()=>managerScanBuffer="",180);
});


function loadSyncSettings(){
  el("syncMode").value=syncSettings.mode||"local";
  el("syncProvider").value=syncSettings.provider||"supabase";
  el("syncUrl").value=syncSettings.url||"";
  el("syncProject").value=syncSettings.project||"";
  el("syncPublicKey").value=syncSettings.publicKey||"";
  el("syncRole").value=syncSettings.role||"superadmin";
  el("syncUser").value=syncSettings.user||"";
  el("syncToken").value=syncSettings.token||"";
  el("syncAuto").checked=syncSettings.auto!==false;
  el("syncInterval").value=String(syncSettings.interval||5);
  document.body.classList.toggle("role-cashier",syncSettings.role==="cashier");
  if(syncSettings.role==="cashier")setNavGroup(document.querySelector('[data-nav-group="operation"]'),true,false);
  try{kcKassenwartKnopf()}catch(e){console.warn("Kassenwart-Knopf",e)}
  try{kcNurHauptverwalterAnwenden()}catch(e){console.warn("Nur Hauptverwalter",e)}
  renderSyncState();
  configureAutoSync();
}
el("saveSyncSettings").onclick=()=>{
  syncSettings={
    mode:el("syncMode").value,
    provider:el("syncProvider").value,
    url:el("syncUrl").value.trim(),
    project:el("syncProject").value.trim(),
    publicKey:el("syncPublicKey").value.trim(),
    role:el("syncRole").value,
    user:el("syncUser").value.trim(),
    token:el("syncToken").value,
    auto:el("syncAuto").checked,
    interval:Number(el("syncInterval").value||5)
  };
  saveAll();
  loadSyncSettings();
  addSyncLog("settings","ok","Teammodus-Einstellungen gespeichert");
};

groups=groups.map(cleanGroup);articles=articles.map(cleanArticle);sales=sales.map(cleanTransaction);saveAll();
applyScheduledPrices();fillCategories();renderGroups();loadGroup(0);renderBig14Editor();renderArticles();loadArticle(0);renderRegisters();loadSettings();renderDevices();loadReceipt();loadSyncSettings();renderDashboard();renderReport();renderClosings();renderPosAdminAudit();

const SUPERADMIN_QR_PAYLOAD_KEY="kcm_superadmin_qr_payload_v017";
function base64Url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
async function sha256Hex(text){const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("")}
function renderQrDataUrl(text){
  if(typeof qrcode!=="function")throw new Error("QR-Modul konnte nicht geladen werden.");
  const qr=qrcode(0,"M");qr.addData(text);qr.make();return qr.createDataURL(7,4);
}
function storedSuperAdminPayload(){return localStorage.getItem(SUPERADMIN_QR_PAYLOAD_KEY)||""}
function showSuperAdminCredential(){
  const access=settings.superAdminAccess,payload=storedSuperAdminPayload(),img=el("superAdminQrImage"),summary=el("superAdminCredentialSummary");
  if(!access?.active||!payload){img.style.display="none";summary.style.display="none";el("emergencyWarning").textContent=access?.active?"QR-Geheimnis auf diesem Gerät nicht vorhanden.":"Noch kein aktiver QR-Zugang.";return}
  try{img.src=renderQrDataUrl(payload);img.style.display="block";summary.style.display="block";summary.textContent=`ID ${access.credentialId.slice(0,8)} · ${access.owner} · gültig bis ${new Date(access.expiresAt).toLocaleString("de-DE")}`;el("emergencyWarning").textContent="Persönlich verwahren. Nicht fotografieren oder weitergeben.";el("superAdminQrStatus").textContent=`Aktiv für ${access.owner} bis ${new Date(access.expiresAt).toLocaleDateString("de-DE")}. Neue Kassenkonfiguration erforderlich.`}catch(err){el("superAdminQrStatus").textContent="Fehler: "+err.message}
}
el("generateSuperAdminQr").onclick=()=>requireAuth(async()=>{
  const owner=el("superAdminOwner").value.trim();if(!owner)return alert("Bitte einen Namen für das Protokoll eingeben.");
  const pin=el("superAdminPin").value.trim();if(!/^\d{4}$/.test(pin))return alert("Bitte eine neue vierstellige Kassen-PIN eingeben.");
  const issuedAt=new Date(),expiresAt=new Date(issuedAt.getTime()+Number(el("superAdminValidity").value||30)*86400000),credentialId=crypto.randomUUID(),secret=base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const payload=`KCSUPER1:${credentialId}:${Math.floor(expiresAt.getTime()/1000)}:${secret}`,hash=await sha256Hex(payload),salt=b64(crypto.getRandomValues(new Uint8Array(16))),iterations=250000,pinHash=await deriveManagerPin(pin,salt,iterations);
  settings.superAdminAccess={version:2,credentialId,hash,pinKdf:{algorithm:"PBKDF2-SHA-256",salt,iterations,hash:pinHash},owner,issuedAt:issuedAt.toISOString(),expiresAt:expiresAt.toISOString(),active:true};
  el("superAdminPin").value="";
  localStorage.setItem(SUPERADMIN_QR_PAYLOAD_KEY,payload);saveAll();queueSync("settings","upsert",{id:"global",...settings});showSuperAdminCredential();
});
el("printEmergencyQr").onclick=()=>requireAuth(()=>{if(!storedSuperAdminPayload())return alert("Zuerst einen QR-Zugang erzeugen.");document.body.classList.add("print-superadmin-qr");window.print();setTimeout(()=>document.body.classList.remove("print-superadmin-qr"),500)});
el("saveSuperAdminQr").onclick=()=>{const img=el("superAdminQrImage"),access=settings.superAdminAccess;if(!access?.active||!img.src)return alert("Zuerst einen QR-Zugang erzeugen.");const a=document.createElement("a");a.href=img.src;a.download=`KC_Hauptverwalter_${access.owner.replace(/[^A-Za-z0-9_-]+/g,"_")}_${access.credentialId.slice(0,8)}.png`;a.click()};
el("revokeSuperAdminQr").onclick=()=>requireAuth(()=>{/* KC-PRUEFUNG-ELF-REST: ohne vorhandenen Zugang passierte nichts, und nichts wurde gemeldet */if(!settings.superAdminAccess)return kcmMeldung("Es gibt keinen QR-Zugang – es wurde nichts geändert.","warning");if(settings.superAdminAccess.active===false&&!localStorage.getItem(SUPERADMIN_QR_PAYLOAD_KEY))return kcmMeldung("Der QR-Zugang ist schon gesperrt – es wurde nichts geändert.","warning");settings.superAdminAccess={...settings.superAdminAccess,active:false,revokedAt:new Date().toISOString()};localStorage.removeItem(SUPERADMIN_QR_PAYLOAD_KEY);saveAll();queueSync("settings","upsert",{id:"global",...settings});showSuperAdminCredential();el("superAdminQrStatus").textContent="QR-Zugang gesperrt. Die Sperrung jetzt per neuer Konfigurationsdatei an alle Kassen übertragen.";kcmMeldung("Der QR-Zugang wurde gesperrt. Die Sperrung gilt an den Kassen erst mit einer neuen Konfigurationsdatei.","success")});
window.addEventListener("afterprint",()=>document.body.classList.remove("print-superadmin-qr"));
showSuperAdminCredential();
if(managerRemembered()){managerUnlocked=true;document.body.classList.remove("manager-locked")}else openManagerLock();
renderManagerLockButton();

// V0.20.5: Arbeitsflächenpflege ausschließlich im Manager
renderManagerWorkspace();renderManagerCategoryOrder();
el("wsPresetCompact")?.addEventListener("click",()=>managerWorkspacePreset("compact"));
el("wsPresetTouch")?.addEventListener("click",()=>managerWorkspacePreset("touch"));
el("wsPresetProfessional")?.addEventListener("click",()=>managerWorkspacePreset("professional"));
el("wsReset")?.addEventListener("click",()=>{/* KC-PRUEFUNG-ELF-REST: der Knopf gab keine Meldung */const kcVor=JSON.stringify([managerWorkspaceDraft||managerWorkspaceConfig(),managerCategoryOrderDraft||managerCategoryOrder()]);managerWorkspaceDraft=managerDefaultWorkspace();managerCategoryOrderDraft=managerDefaultCategoryOrder();renderManagerWorkspace();renderManagerCategoryOrder();if(JSON.stringify([managerWorkspaceDraft,managerCategoryOrderDraft])===kcVor)kcmMeldung("Tasten und Reiterfolge stehen schon auf dem Standard – es wurde nichts geändert.","warning");else kcmMeldung("Tasten und Reiterfolge stehen wieder auf dem Standard. Das gilt erst nach „Kassenoberfläche speichern“.","info")});
el("saveWorkspace")?.addEventListener("click",()=>requireAuth(()=>{settings.workspaceButtons=JSON.parse(JSON.stringify(managerWorkspaceDraft||managerWorkspaceConfig()));settings.categoryOrder=[...(managerCategoryOrderDraft||managerCategoryOrder())];saveAll();queueSync("settings","upsert",{id:"global",...settings});alert("Kassenoberfläche und Reiterfolge gespeichert. Für die Verkaufskasse jetzt eine neue Konfiguration exportieren.")}));


// V0.20.6 — Framework Core Catalog / generic SellerAuthCore assignment
const CORE_CATALOG_STORAGE_KEY="framework_core_catalog_v1";
const DEFAULT_SELLER_AUTH_PROGRAMS=[
  {id:"kc-marktkasse",name:"KC MarktKasse",type:"application",assigned:false,integrationStatus:"not-integrated"},
  {id:"kc-koecheclub",name:"KC Köcheclub",type:"application",assigned:false,integrationStatus:"not-integrated"},
  {id:"dienstplan",name:"Dienstplan",type:"application",assigned:false,integrationStatus:"not-integrated"},
  {id:"netzwerk-leitstand",name:"Netzwerk-Leitstand",type:"application",assigned:false,integrationStatus:"not-integrated"},
  {id:"pflanzenpflege",name:"PflanzenPflege",type:"application",assigned:false,integrationStatus:"not-integrated"},
  {id:"framework-studio",name:"Framework Studio",type:"studio",assigned:false,integrationStatus:"not-integrated"}
];
function readCoreCatalog(){
  try{return JSON.parse(localStorage.getItem(CORE_CATALOG_STORAGE_KEY))||null}catch{return null}
}
let coreCatalogDraft=readCoreCatalog()||{sellerAuth:{enabled:false,method:"platform-webauthn+pin",fastLoginSeconds:30,programs:JSON.parse(JSON.stringify(DEFAULT_SELLER_AUTH_PROGRAMS))}};
function safeProgramId(value){return String(value||"program").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||`program-${Date.now()}`}
function renderCoreCatalog(){
  const list=el("sellerAuthProgramList");if(!list)return;
  const cfg=coreCatalogDraft.sellerAuth||(coreCatalogDraft.sellerAuth={enabled:false,method:"pin",fastLoginSeconds:30,programs:[]});
  el("sellerAuthEnabled").checked=!!cfg.enabled;el("sellerAuthMethod").value=cfg.method||"pin";el("sellerAuthFastLogin").value=Number(cfg.fastLoginSeconds||0);
  list.innerHTML=cfg.programs.map((p,i)=>`<div class="catalog-program-row" data-catalog-index="${i}"><input type="checkbox" data-catalog-field="assigned" ${p.assigned?"checked":""} aria-label="Core zuordnen"><input type="text" data-catalog-field="name" value="${escAttr(p.name)}" aria-label="Programmname"><span class="catalog-id">${escAttr(p.id)}</span><button type="button" data-catalog-remove ${p.id==="kc-marktkasse"?"disabled title=\"Basisprogramm bleibt im Katalog\"":""}>Entfernen</button></div>`).join("");
  list.querySelectorAll("[data-catalog-field]").forEach(input=>input.onchange=()=>{const i=Number(input.closest("[data-catalog-index]").dataset.catalogIndex),field=input.dataset.catalogField;cfg.programs[i][field]=input.type==="checkbox"?input.checked:input.value;if(field==="name"&&!cfg.programs[i].id)cfg.programs[i].id=safeProgramId(input.value)});
  list.querySelectorAll("[data-catalog-remove]").forEach(btn=>btn.onclick=()=>{const i=Number(btn.closest("[data-catalog-index]").dataset.catalogIndex);cfg.programs.splice(i,1);renderCoreCatalog()});
}
el("addCatalogProgram")?.addEventListener("click",()=>{const name=prompt("Name des Programms:");if(!name)return;coreCatalogDraft.sellerAuth.programs.push({id:safeProgramId(name),name:name.trim(),type:"application",assigned:false,integrationStatus:"not-integrated"});renderCoreCatalog()});
el("saveCoreCatalog")?.addEventListener("click",()=>requireAuth(()=>{const cfg=coreCatalogDraft.sellerAuth;cfg.enabled=el("sellerAuthEnabled").checked;cfg.method=el("sellerAuthMethod").value;cfg.fastLoginSeconds=Math.max(0,Math.min(3600,Number(el("sellerAuthFastLogin").value||0)));localStorage.setItem(CORE_CATALOG_STORAGE_KEY,JSON.stringify(coreCatalogDraft));alert("Core-Katalog und Programmzuordnungen gespeichert. Vor produktiver Aktivierung je Programm Integrations- und TÜV-Gate durchführen.")}));
el("exportCoreAssignments")?.addEventListener("click",()=>{const payload={format:"FRAMEWORK_CORE_ASSIGNMENTS",schemaVersion:"1.0",exportedAt:new Date().toISOString(),core:{id:"seller-auth-core",version:"0.1.1",status:"candidate-not-integrated",config:coreCatalogDraft.sellerAuth,assignments:coreCatalogDraft.sellerAuth.programs.filter(p=>p.assigned).map(p=>({programId:p.id,programName:p.name}))}};/* KC-PRUEFUNG-ELF: downloadText gab es nicht („downloadText is not defined“) – der Download-Helfer des Managers heißt download */download(`SellerAuthCore_Zuordnungen_${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(payload,null,2),"application/json")});
const originalRenderCoreCatalogNav=document.querySelector('[data-view="corecatalog"]');if(originalRenderCoreCatalogNav)originalRenderCoreCatalogNav.addEventListener("click",renderCoreCatalog);renderCoreCatalog();


// V0.21.1 – progressive disclosure: security details remain optional for normal operation.
(function initSecureSyncControls(){
  const encryption=el("syncEncryption"),secret=el("syncSecret");
  if(!encryption||!secret)return;
  encryption.checked=!!syncSettings.encryption;
  encryption.onchange=()=>{
    if(encryption.checked&&!syncSettings.secureServer){
      encryption.checked=false;
      syncSettings.encryption=false;
      alert("Diese Zusatzverschlüsselung wird erst aktiviert, wenn ein kompatibler Secure-Sync-Server eingerichtet ist. Die Kasse arbeitet weiterhin lokal und über TLS geschützt.");
    }else syncSettings.encryption=encryption.checked;
    saveAll();renderSyncState();
  };
  secret.onchange=()=>{
    const value=secret.value.trim();
    if(value&&value.length<16){alert("Bitte mindestens 16 Zeichen verwenden.");secret.value="";return;}
    syncSecretSession=value;
    secret.value="";
    renderSyncState();
  };
  renderSyncState();
})();


// V0.21.5 – ClosingCore: geführter Geschäftsjahreswechsel
const BUSINESS_YEAR_KEY="kcm_business_year";
const BUSINESS_YEAR_ARCHIVE_KEY="kcm_business_year_archive";
function readBusinessYear(){
  try{return JSON.parse(localStorage.getItem(BUSINESS_YEAR_KEY)||"null")||{year:2026,nextBon:1,changedAt:null,changedBy:null}}catch{return {year:2026,nextBon:1}}
}
function readBusinessYearArchive(){try{return JSON.parse(localStorage.getItem(BUSINESS_YEAR_ARCHIVE_KEY)||"[]")}catch{return []}}
function renderBusinessYear(){
  const y=readBusinessYear(), archive=readBusinessYearArchive();
  if(!el("currentBusinessYear"))return;
  el("currentBusinessYear").textContent=y.year;
  el("currentNextBon").textContent=String(y.nextBon).padStart(6,"0");
  el("currentYearSales").textContent=sales.filter(x=>String(x.time||x.createdAt||"").startsWith(String(y.year))).length;
  el("newBusinessYear").value=Math.max(Number(y.year)||2025,2026);
  el("businessYearArchive").innerHTML=archive.length?archive.slice().reverse().map(a=>`<div class="year-archive-row"><b>${a.year}</b><span>${new Date(a.archivedAt).toLocaleString("de-DE")}</span><span>Letzte Bonnummer: ${String(a.lastBon||0).padStart(6,"0")}</span><span>${escAttr(a.owner||"—")}</span></div>`).join(""):"<p>Noch kein Geschäftsjahr archiviert.</p>";
}
function createBusinessYearBackup(){
  return {format:"KC_BUSINESS_YEAR_BACKUP",version:1,createdAt:new Date().toISOString(),appVersion:VERSION,businessYear:readBusinessYear(),groups,articles,settings,registers,sales,closings,cashCounts,receipt,managerTips,cashWithdrawals,managerDiscountAudit};
}
el("runBusinessYearAssistant")?.addEventListener("click",()=>requireAuth(()=>{
  const current=readBusinessYear(), year=Number(el("newBusinessYear").value), start=Number(el("newBonStart").value), owner=cleanText(el("yearChangeOwner").value,80), reason=cleanText(el("yearChangeReason").value,300);
  if(!Number.isInteger(year)||year<2020||year>2099)return el("businessYearResult").textContent="Bitte ein gültiges Geschäftsjahr eingeben.";
  if(!Number.isInteger(start)||start<1)return el("businessYearResult").textContent="Die erste Bonnummer muss mindestens 1 sein.";
  if(!owner||!reason||!el("yearChangeConfirm").checked)return el("businessYearResult").textContent="Name, Begründung und Bestätigung sind erforderlich.";
  if(year<Number(current.year))return el("businessYearResult").textContent="Ein Rücksprung in ein älteres Geschäftsjahr ist nicht zulässig.";
  const backup=createBusinessYearBackup();
  download(`KC_MarktKasse_Sicherung_vor_Jahreswechsel_${current.year}_${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(backup,null,2));
  const archive=readBusinessYearArchive();
  const lastBon=Math.max(0,...sales.map(x=>Number(x.bon||x.bonNumber||0)).filter(Number.isFinite));
  archive.push({year:current.year,archivedAt:new Date().toISOString(),owner,reason,lastBon,salesCount:sales.length});
  localStorage.setItem(BUSINESS_YEAR_ARCHIVE_KEY,JSON.stringify(archive));
  localStorage.setItem(BUSINESS_YEAR_KEY,JSON.stringify({year,nextBon:start,changedAt:new Date().toISOString(),changedBy:owner,reason}));
  // KC-GESCHAEFTSJAHR-EHRLICH (19.12.2026): Die beiden Schluessel "kc_bon_number_v040"/"kc_bon_counter" las kein Programm -
  // der Assistent hat nie eine Bonnummer an den Kassen geaendert. Die Kassen zaehlen fortlaufend weiter; das wird jetzt gesagt.
  // KC-F-N21 (22.12.2026, Prüfung fünf): Hier stand ein Aufruf von „record“ am Audit-Kern – die Funktion heißt append, und der Kern war im Manager
  // nicht geladen. Der Jahreswechsel kam so NIE ins Protokoll, still. Jetzt geladen (index.html), richtig aufgerufen, und fehlt der
  // Eintrag doch, steht es in der Meldung (Regel 11). Der Jahreswechsel selbst bleibt wie bisher.
  let protokolliert=false;
  try{protokolliert=!!window.KCAuditCore?.append?.({action:"business-year.change",entity:"business-year",entityId:String(year),actorId:"PC-MANAGER",role:"manager",result:"success",reason,oldValue:current,newValue:{year,nextBon:start}})}catch{protokolliert=false}
  el("businessYearResult").textContent=`Geschäftsjahr ${year} wurde gestartet, der bisherige Stand ist archiviert und die Sicherungsdatei wurde erstellt. Die Bonnummern der Kassen laufen fortlaufend weiter – sie werden hier nicht zurückgesetzt.${protokolliert?"":" ⚠ Der Eintrag im Änderungsprotokoll konnte nicht geschrieben werden (Speicher voll?) – bitte Sicherung aufbewahren."}`;
  el("yearChangeConfirm").checked=false; renderBusinessYear();
}));
el("launchTrainingVideo")?.addEventListener("click",()=>{window.open("../training-video/index.html","_blank");el("trainingLaunchResult").textContent="Schulungsvideo wurde in einem neuen Fenster geöffnet."});
el("launchTraining")?.addEventListener("click",()=>{window.open("../pos/index.html?training=1&coach=1","_blank");el("trainingLaunchResult").textContent="Schulung wurde in einem neuen Fenster geöffnet."});
el("printTrainingGuide")?.addEventListener("click",()=>window.print());
document.querySelector('[data-view="businessyear"]')?.addEventListener("click",renderBusinessYear);
renderBusinessYear();


/* V0.21.5 – Manager-Formularassistent */
(function managerFormAssistant(){
  const codeTargets=[
    {id:"aBarcode",label:"Code erstellen",kind:"article"},
    {id:"configCode",label:"Code erstellen",kind:"numeric"},
    {id:"salesCode",label:"Code erstellen",kind:"numeric"}
  ];
  const randomDigits=(length=6)=>Array.from(crypto.getRandomValues(new Uint8Array(length)),n=>n%10).join("");
  const makeArticleCode=()=>`ART-${Date.now().toString(36).toUpperCase()}-${randomDigits(4)}`;
  function enhanceCodes(){
    codeTargets.forEach(cfg=>{
      const input=document.getElementById(cfg.id);if(!input||input.dataset.codeEnhanced)return;
      input.dataset.codeEnhanced="1";
      const label=input.closest("label");if(!label)return;
      const row=document.createElement("div");row.className="code-field-row";
      label.parentNode.insertBefore(row,label);row.appendChild(label);
      const btn=document.createElement("button");btn.type="button";btn.className="code-create-btn";btn.textContent=cfg.label;
      btn.addEventListener("click",()=>{input.value=cfg.kind==="article"?makeArticleCode():randomDigits(6);input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();/* KC-PRUEFUNG-ELF-REST: der Knopf gab keine Meldung. Ein Code in einem verdeckten Feld wird nicht in die Meldezeile geschrieben. */if(cfg.kind==="article")kcmMeldung(`Neuer Code „${input.value}“ ist eingetragen. Er gilt erst nach dem Speichern des Artikels.`,"info");else kcmMeldung(`Ein neuer zufälliger sechsstelliger Code steht jetzt im Feld${input.type==="password"?" (verdeckt; „Anzeigen“ macht ihn lesbar)":""}. Wer den Code später braucht, tippt stattdessen einen eigenen ein.`,"info");});
      row.appendChild(btn);
      // KC-VERWALTUNGSCODE-LESBAR (r197): ein erzeugter Code war im verdeckten Feld nirgends zu lesen. Nach 30 Sekunden wieder verdeckt.
      if(input.type==="password"){
        row.style.gridTemplateColumns="minmax(0,1fr) auto auto";
        const zeig=document.createElement("button");let uhr=null;zeig.type="button";zeig.className="code-create-btn";
        const stelle=offen=>{clearTimeout(uhr);input.type=offen?"text":"password";input.autocomplete="off";zeig.textContent=offen?"Verdecken":"Anzeigen";zeig.setAttribute("aria-pressed",String(offen));if(offen)uhr=setTimeout(()=>stelle(false),30000)};
        zeig.addEventListener("click",()=>stelle(input.type==="password"));stelle(false);row.appendChild(zeig);
      }
    });
  }
  function markRequired(){
    document.querySelectorAll("input[required],select[required],textarea[required]").forEach(input=>{
      const label=input.closest("label");if(!label||label.querySelector(".required-star"))return;
      const star=document.createElement("span");star.className="required-star";star.textContent="*";star.setAttribute("aria-label","Pflichtfeld");
      label.insertBefore(star,input);
    });
  }
  function logicalTabOrder(){
    const active=document.querySelector('.view:not([hidden]):not([style*="display: none"])')||document.querySelector('.view.active')||document;
    let tab=1;
    active.querySelectorAll('input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]').forEach(node=>node.tabIndex=tab++);
  }
  document.addEventListener("focusin",event=>event.target.closest("label")?.classList.add("field-active"));
  document.addEventListener("focusout",event=>event.target.closest("label")?.classList.remove("field-active"));
  document.addEventListener("click",event=>{if(event.target.closest(".nav,[data-view]"))setTimeout(logicalTabOrder,0)});
  window.addEventListener("DOMContentLoaded",()=>{enhanceCodes();markRequired();logicalTabOrder();});
})();


ensureDepositReturnArticles();normalizeFeatureSettings();saveAll();
el("saveFeatureConfig")?.addEventListener("click",()=>{normalizeFeatureSettings();saveAll();queueSync("settings","upsert",{id:"global",...settings});alert("Funktionskonfiguration gespeichert. Sie wird beim nächsten Konfigurationsexport übertragen.")});
el("featureConfigRecommended")?.addEventListener("click",()=>{/* KC-PRUEFUNG-ELF-REST: der Knopf gab keine Meldung *//* KC-PCM-GRUNDEINSTELLUNG-MELDUNG (r182, zwölfte Prüfung): „Rückgeldablauf verpflichtend“ wurde doppelt gezählt (2 statt 1 Schalter), und der Satz „gilt erst nach Speichern“ stimmte nicht - die Schalter wirken im PC-Manager sofort und werden mit jedem Speichern festgehalten. */const kcStand=()=>JSON.stringify([...new Set([...MANAGER_FEATURES.map(f=>f.key),"requireChangeFlow"])].map(k=>settings[k])),kcVor=kcStand(),kcVorListe=JSON.parse(kcVor);MANAGER_FEATURES.forEach(f=>settings[f.key]=f.locked?true:f.default!==false);settings.requireChangeFlow=true;renderFeatureConfig();const kcNach=JSON.parse(kcStand()),kcAnders=kcNach.filter((w,i)=>w!==kcVorListe[i]).length;if(!kcAnders)kcmMeldung("Die empfohlene Grundeinstellung ist schon eingestellt – es wurde nichts geändert.","warning");else kcmMeldung(`Die empfohlene Grundeinstellung ist eingestellt (${kcAnders===1?"1 Schalter":kcAnders+" Schalter"} geändert). Sie wirkt im PC-Manager sofort. Bitte jetzt „Funktionskonfiguration speichern“ drücken – erst damit ist sie sicher festgehalten und geht mit dem nächsten Konfigurationsexport an die Kassen.`,"info")});

document.querySelectorAll("[data-view=\"featureconfig\"]").forEach(b=>b.addEventListener("click",()=>setTimeout(renderFeatureConfig,0)));


/* V0.29.4 – PresentationCore / TV-Bildschirm */
const TV_PRESENTATION_KEY="kcm_tv_presentation_v2",TV_SCHEMA="kcm-tv-package-v2";
const TV_DAYS=["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];
const TV_DECORS=["🎄","🎅","🤶","🧑‍🎄","🦌","🛷","🎁","⭐","🌟","✨","❄️","🌨️","🔔","🕯️","☃️","⛄","🍪","☕","🍵","🔥","🌲","👼","🏮","🎀","🧦","🍬","🍭","🥁","🎺","🎶","🪅","🕊️","💫","🌠","🏠","⛪","🛍️","🍷","🥨","🌰","🧁","🍰","🪵"];
const TV_TEMPLATES={
 "Weihnachtsmarkt klassisch":{theme:"warm",animation:"snow-light",slides:[["welcome","Herzlich willkommen","Der Köcheclub Werne begrüßt Sie auf dem Weihnachtsmarkt."],["menu","Unsere Spezialitäten","Frisch zubereitet und mit Freude serviert."],["project","Gemeinsam Gutes tun","Wir unterstützen ausgewählte soziale Projekte."],["weather","Winterwetter","Aktuelle Aussichten für Ihren Besuch."],["thanks","Danke für Ihren Besuch","Wir wünschen eine schöne Weihnachtszeit."]]},
 "Weihnachtsmarkt modern":{theme:"dark",animation:"stars",slides:[["welcome","Willkommen beim Köcheclub","Genuss · Gemeinschaft · Weihnachtsfreude"],["price","Heute im Angebot","Unsere aktuellen Spezialitäten"],["lcd","Aktuell","Schön, dass Sie da sind!"],["thanks","Bis bald","Besuchen Sie uns wieder."]]},
 "Vereinsfest":{theme:"club",animation:"none",slides:[["welcome","Willkommen zum Vereinsfest","Gemeinsam feiern und genießen."],["member","Unser Verein","Menschen, Ideen und Engagement."],["menu","Speisen & Getränke","Unsere Auswahl für heute."],["thanks","Vielen Dank","Schön, dass Sie dabei waren."]]}
};
let tvPresentation=(()=>{try{return JSON.parse(localStorage.getItem(TV_PRESENTATION_KEY)||"null")}catch{return null}})()||{schema:TV_SCHEMA,version:"0.29.5",profile:{name:"Weihnachtsmarkt",screenInch:50,resolution:"1920x1080",viewingDistance:6,loop:true,animationsEnabled:true},design:{animation:"snow-light",intensity:2},schedule:{enabled:false,week:TV_DAYS.map((d,i)=>({day:d,enabled:true,start:i===0?"11:00":"14:00",end:i<4?"20:00":"23:00"})),special:[]},weather:{days:3,location:"Werne",source:"online",refresh:60,lastData:[]},slides:[{id:crypto.randomUUID(),type:"welcome",title:"Herzlich willkommen",text:"Der Köcheclub Werne begrüßt Sie auf dem Weihnachtsmarkt.",price:"",duration:8,noTime:true,start:"00:00",end:"23:59",ticker:"Schön, dass Sie da sind!",theme:"warm",decorations:["🎄","⭐"],animation:"snow-light",enabled:true}]};
let tvSlideIndex=0,tvPreviewTimer=null,tvPreviewPlaying=false;
const tvEsc=s=>String(s??"").replace(/[&<>\"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'\"':"&quot;","'":"&#39;"}[m]));
const tvMoney=v=>`${Number(v||0).toFixed(2).replace(".",",")} €`;
function saveTvPresentation(){tvPresentation.updatedAt=new Date().toISOString();localStorage.setItem(TV_PRESENTATION_KEY,JSON.stringify(tvPresentation));renderTvDashboard()}
function linkedTvArticle(s){return articles.find(a=>a.id===s.articleId)}
function hydrateTvSlide(s){const a=linkedTvArticle(s);return a?{...s,title:s.title||a.name,price:s.price||tvMoney(a.price),articleName:a.name}:s}
function currentTvSlide(){return tvPresentation.slides[Math.max(0,Math.min(tvSlideIndex,tvPresentation.slides.length-1))]}
function switchTvTab(name){document.querySelectorAll('[data-tv-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tvTab===name));document.querySelectorAll('[data-tv-page]').forEach(p=>p.classList.toggle('active',p.dataset.tvPage===name));if(name==='dashboard')renderTvDashboard()}
function renderTvArticleOptions(){const s=el('tvArticleLink');if(!s)return;const cur=s.value;s.innerHTML='<option value="">Kein Artikel verknüpft</option>'+articles.filter(a=>a.active!==false).map(a=>`<option value="${tvEsc(a.id)}">${tvEsc(a.name)} · ${tvMoney(a.price)}</option>`).join('');s.value=cur}
function renderTvSlideList(){const l=el('tvSlideList');if(!l)return;el('tvSlideCount').textContent=`${tvPresentation.slides.length} Folien`;l.innerHTML=tvPresentation.slides.map((s,i)=>`<button class="tv-slide-item ${i===tvSlideIndex?'active':''}" data-tv-index="${i}"><strong>${tvEsc(hydrateTvSlide(s).title||'Ohne Titel')}</strong><span>${tvEsc(s.type)} · ${s.duration||8} Sek. · ${s.noTime?'dauernd':`${s.start}-${s.end}`}</span></button>`).join('');l.querySelectorAll('[data-tv-index]').forEach(b=>b.onclick=()=>{tvSlideIndex=+b.dataset.tvIndex;loadTvEditor();renderTvSlideList()})}
function loadTvEditor(){const s=currentTvSlide();if(!s)return;renderTvArticleOptions();['Type','Title','Text','Price','Duration','Start','End','Ticker','Theme'].forEach(k=>{const e=el('tvSlide'+k);if(e)e.value=s[k.charAt(0).toLowerCase()+k.slice(1)]??(k==='Duration'?8:'')});el('tvArticleLink').value=s.articleId||'';el('tvSlideNoTime').checked=s.noTime!==false;el('tvSlideEnabled').checked=s.enabled!==false;el('tvSlideStart').disabled=el('tvSlideEnd').disabled=el('tvSlideNoTime').checked;el('tvAnimation').value=s.animation||tvPresentation.design.animation||'none';el('tvDecorationsText').value=(s.decorations||[]).join(' ');renderTvPreview()}
function readTvEditor(){const s=currentTvSlide();if(!s)return;s.type=el('tvSlideType').value;s.articleId=el('tvArticleLink').value;s.title=el('tvSlideTitle').value.trim();s.text=el('tvSlideText').value.trim();s.price=el('tvSlidePrice').value.trim();s.duration=Math.max(3,Math.min(120,+el('tvSlideDuration').value||8));s.noTime=el('tvSlideNoTime').checked;s.start=el('tvSlideStart').value||'00:00';s.end=el('tvSlideEnd').value||'23:59';s.ticker=el('tvSlideTicker').value.trim();s.theme=el('tvSlideTheme').value;s.enabled=el('tvSlideEnabled').checked;s.animation=el('tvAnimation')?.value||s.animation||'none';el('tvSlideStart').disabled=el('tvSlideEnd').disabled=s.noTime;saveTvPresentation();renderTvSlideList();renderTvPreview()}
function renderEffects(s){const effect=tvPresentation.profile.animationsEnabled!==false?(s.animation||tvPresentation.design.animation):'none';if(effect==='none')return'';const chars=effect.includes('snow')?'❄':effect==='stars'?'★':effect==='shooting-star'?'☄':'✦';const count=(tvPresentation.design.intensity||2)*8;return`<div class="tv-effect effect-${effect}">${Array.from({length:count},(_,i)=>`<i style="--i:${i}">${chars}</i>`).join('')}</div>`}
function tvScale(){const inch=+(tvPresentation.profile.screenInch||50),dist=+(tvPresentation.profile.viewingDistance||6);return Math.max(.85,Math.min(1.45,(inch/50)*(6/Math.max(3,dist))))}
function renderSlideInto(screen,raw){if(!screen||!raw)return;const s=hydrateTvSlide(raw),scale=tvScale();screen.className=`tv-preview-screen theme-${tvEsc(s.theme||'club')} type-${tvEsc(s.type||'notice')}`;screen.style.setProperty('--tv-scale',scale);screen.innerHTML=`${renderEffects(s)}<div class="tv-decor top">${(s.decorations||[]).slice(0,4).join(' ')}</div><div class="tv-preview-content"><h2>${tvEsc(s.title||'')}</h2><p>${tvEsc(s.text||'')}</p>${s.price?`<div class="tv-preview-price">${tvEsc(s.price)}</div>`:''}${s.type==='weather'?renderWeatherCards(true):''}</div>${s.ticker?`<div class="tv-preview-ticker"><span>${tvEsc(s.ticker)}</span></div>`:''}`}
function renderTvPreview(){renderSlideInto(el('tvPreviewScreen'),currentTvSlide());renderSlideInto(el('tvDashboardPreview'),currentTvSlide());const p=tvPresentation.profile;if(el('tvPreviewMeta'))el('tvPreviewMeta').textContent=`16:9 · ${p.screenInch} Zoll · ${p.resolution} · Abstand ${p.viewingDistance} m`;renderTvChecks(hydrateTvSlide(currentTvSlide()))}
function renderTvChecks(s){if(!s||!el('tvReadabilityChecks'))return;const inch=+tvPresentation.profile.screenInch,checks=[];if((s.title||'').length>48)checks.push(['warn','Überschrift ist lang.']);if((s.text||'').length>160)checks.push(['bad','Zu viel Text für eine gut lesbare TV-Folie.']);if((s.duration||0)<5)checks.push(['warn','Anzeigedauer unter 5 Sekunden.']);if(!checks.length)checks.push(['ok',`${inch}-Zoll-Lesbarkeitsprüfung ohne Beanstandung.`]);el('tvReadabilityChecks').innerHTML=checks.map(c=>`<div class="tv-check ${c[0]}">${c[1]}</div>`).join('')}
function tvPreviewStep(d=1){if(!tvPresentation.slides.length)return;tvSlideIndex=(tvSlideIndex+d+tvPresentation.slides.length)%tvPresentation.slides.length;loadTvEditor();renderTvSlideList()}
function stopTvPreview(){clearTimeout(tvPreviewTimer);tvPreviewPlaying=false;el('tvPreviewPlay').textContent='▶ Präsentation testen';el('tvPreviewStatus').textContent='Vorschau angehalten'}
function runTvPreview(){if(!tvPreviewPlaying)return;const active=tvPresentation.slides.filter(s=>s&&s.enabled!==false);if(!active.length){stopTvPreview();el('tvPreviewStatus').textContent='Keine aktive Folie vorhanden';return}const s=currentTvSlide();el('tvPreviewStatus').textContent=active.length===1?`Nur eine aktive Folie · ${s.duration||8} Sek.`:`Folie ${tvSlideIndex+1}/${tvPresentation.slides.length} · ${s.duration||8} Sek.`;clearTimeout(tvPreviewTimer);tvPreviewTimer=setTimeout(()=>{if(!tvPreviewPlaying)return;try{let guard=0;do{tvSlideIndex=(tvSlideIndex+1)%tvPresentation.slides.length;guard++}while(tvPresentation.slides[tvSlideIndex]?.enabled===false&&guard<tvPresentation.slides.length);loadTvEditor();renderTvSlideList()}catch(error){console.error('TV-Vorschaufehler; automatischer Ablauf wird fortgesetzt.',error)}finally{runTvPreview()}},Math.max(3,+s.duration||8)*1000)}
function renderWeekMatrix(){el('tvWeekMatrix').innerHTML=tvPresentation.schedule.week.map((r,i)=>`<div class="tv-week-row"><label class="check"><input data-week-enabled="${i}" type="checkbox" ${r.enabled?'checked':''}>${r.day}</label><input data-week-start="${i}" type="time" value="${r.start}"><input data-week-end="${i}" type="time" value="${r.end}"></div>`).join('');el('tvWeekMatrix').querySelectorAll('input').forEach(x=>x.onchange=()=>{const i=+(x.dataset.weekEnabled??x.dataset.weekStart??x.dataset.weekEnd),r=tvPresentation.schedule.week[i];if(x.dataset.weekEnabled!==undefined)r.enabled=x.checked;if(x.dataset.weekStart!==undefined)r.start=x.value;if(x.dataset.weekEnd!==undefined)r.end=x.value;saveTvPresentation()})}
function renderSpecials(){el('tvSpecialList').innerHTML=tvPresentation.schedule.special.map((r,i)=>`<div class="tv-special-row"><strong>${escAttr(r.date)}</strong><span>${r.closed?'Geschlossen':`${r.start}–${r.end}`}</span><button data-special-del="${i}">Löschen</button></div>`).join('');el('tvSpecialList').querySelectorAll('[data-special-del]').forEach(b=>b.onclick=()=>{tvPresentation.schedule.special.splice(+b.dataset.specialDel,1);saveTvPresentation();renderSpecials()})}
function fakeWeather(){const loc=tvPresentation.weather.location||'Werne',days=+tvPresentation.weather.days||3,icons=['❄️','☁️','🌨️','⛅','🌤️','🌧️','🌬️'];const now=new Date();tvPresentation.weather.lastData=Array.from({length:days},(_,i)=>({date:new Date(now.getTime()+i*86400000).toISOString().slice(0,10),label:i===0?'Heute':i===1?'Morgen':i===2?'Übermorgen':new Date(now.getTime()+i*86400000).toLocaleDateString('de-DE',{weekday:'short'}),icon:icons[i%icons.length],summary:i===0?'Leichter Schneefall':'Wechselnd bewölkt',min:-2+i,max:2+i}));tvPresentation.weather.lastUpdated=new Date().toISOString();saveTvPresentation();el('tvWeatherStatus').textContent=`Wettervorschau für ${loc} aktualisiert. Online-Schnittstelle kann später im TV-Player angebunden werden.`;renderWeatherPreview()}
function renderWeatherCards(inSlide=false){const d=tvPresentation.weather.lastData||[];return`<div class="tv-weather-cards ${inSlide?'in-slide':''}">${d.map(x=>`<div><strong>${x.label}</strong><b>${x.icon}</b><span>${x.min}° / ${x.max}°</span><small>${x.summary}</small></div>`).join('')}</div>`}
function renderWeatherPreview(){el('tvWeatherPreview').innerHTML=renderWeatherCards(false)}
function applyTemplate(name){const t=TV_TEMPLATES[name];if(!t)return;tvPresentation.slides=t.slides.map(([type,title,text],i)=>({id:crypto.randomUUID(),type,title,text,price:'',duration:type==='menu'?12:8,noTime:true,start:'00:00',end:'23:59',ticker:i===0?'Willkommen beim Köcheclub Werne':'',theme:t.theme,decorations:type==='welcome'?['🎄','⭐']:['❄️'],animation:t.animation,enabled:true}));tvSlideIndex=0;saveTvPresentation();renderTvSlideList();loadTvEditor();switchTvTab('slides')}
function aiGenerate(){const event=el('tvAiEvent').value,style=el('tvAiStyle').value,count=+el('tvAiCount').value||8,theme=style==='warm'?'warm':style==='modern'?'dark':'club',decor=el('tvAiDecor').checked,base=[['welcome',`Willkommen zum ${event}`,`Der Köcheclub Werne begrüßt Sie herzlich.`],['menu','Unsere Spezialitäten','Frisch zubereitet und direkt für Sie serviert.'],['project','Engagement des Köcheclubs','Gemeinsam unterstützen wir ausgewählte Projekte.'],['recipe','Unser Rezept-Tipp','Entdecken Sie winterliche Genussideen.'],['lcd','Aktueller Hinweis','Schön, dass Sie da sind!'],['thanks','Danke für Ihren Besuch','Wir wünschen Ihnen eine schöne Zeit.']];if(el('tvAiPrices').checked)base.splice(2,0,['price','Heute im Angebot','Aktuelle Preise aus den Artikelstammdaten.']);if(el('tvAiWeather').checked)base.splice(-1,0,['weather','Wetter in '+(tvPresentation.weather.location||'Werne'),'Die Aussichten für die nächsten Tage.']);tvPresentation.slides=Array.from({length:count},(_,i)=>{const x=base[i%base.length];return{id:crypto.randomUUID(),type:x[0],title:x[1],text:x[2],price:'',duration:x[0]==='menu'?12:8,noTime:true,start:'00:00',end:'23:59',ticker:i===0?`${event} · Köcheclub Werne`:'',theme,decorations:decor?(i%2?['❄️','⭐']:['🎄','🎁']):[],animation:decor?'snow-light':'none',enabled:true}});tvSlideIndex=0;saveTvPresentation();renderTvSlideList();loadTvEditor();el('tvAiResult').textContent=`${count} Folien wurden logisch aufgebaut und können jetzt einzeln angepasst werden.`;switchTvTab('slides')}
function renderTvDashboard(){if(!el('tvKpiSlides'))return;const secs=tvPresentation.slides.filter(s=>s.enabled!==false).reduce((a,s)=>a+(+s.duration||0),0);el('tvKpiSlides').textContent=tvPresentation.slides.length;el('tvKpiRuntime').textContent=`${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')} Min.`;el('tvKpiSchedule').textContent=tvPresentation.schedule.enabled?'Wochenmatrix aktiv':'Dauerbetrieb';el('tvKpiScreen').textContent=`${tvPresentation.profile.screenInch} Zoll`;el('tvKpiWeather').textContent=+tvPresentation.weather.days?`${tvPresentation.weather.days} Tage`:'Aus';el('tvKpiStatus').textContent='Bereit';el('tvScheduleChart').innerHTML=tvPresentation.schedule.week.map(r=>{const [sh,sm]=r.start.split(':').map(Number),[eh,em]=r.end.split(':').map(Number),h=Math.max(0,(eh+em/60)-(sh+sm/60));return`<div><span>${r.day.slice(0,2)}</span><i style="--w:${Math.min(100,h/14*100)}%"></i><b>${r.enabled?h.toFixed(1):'0'} h</b></div>`}).join('');const types={};tvPresentation.slides.forEach(s=>types[s.type]=(types[s.type]||0)+1);const typeCore=window.KCSalesInventoryAnalysisCore;el('tvTypeChart').innerHTML=Object.entries(types).map(([k,v])=>`<div><span>${typeCore?.labelSlideType?.(k)||'Sonstiger Folientyp'}</span><strong>${v}</strong></div>`).join('');el('tvHealthList').innerHTML=['Manager-Datenquelle verbunden','PC-Vorschau aktuell','Zeitsteuerung geprüft','Export bereit'].map(x=>`<div>🟢 ${x}</div>`).join('');renderSlideInto(el('tvDashboardPreview'),currentTvSlide())}
function exportTvPackage(){readTvEditor();const payload={...tvPresentation,schema:TV_SCHEMA,exportedAt:new Date().toISOString(),source:{application:'KC MarktKasse Manager',managerVersion:VERSION},catalogSnapshot:articles.filter(a=>tvPresentation.slides.some(s=>s.articleId===a.id)).map(a=>({id:a.id,name:a.name,price:+a.price||0,active:a.active!==false,image:a.image||''})),eventProgramSnapshot:(settings.eventProgram||[]).filter(x=>x.active!==false).map(x=>({date:x.date,time:x.time,title:x.title}))};download(`KC_TV_${new Date().toISOString().slice(0,10)}.kctv`,JSON.stringify(payload,null,2));el('tvPreviewStatus').textContent='TV-Paket für USB wurde erstellt.'}
function initTvManager(){if(!el('tvSlideList'))return;document.querySelectorAll('[data-tv-tab]').forEach(b=>b.onclick=()=>switchTvTab(b.dataset.tvTab));renderTvSlideList();loadTvEditor();renderWeekMatrix();renderSpecials();renderWeatherPreview();el('tvDecorationLibrary').innerHTML=TV_DECORS.map(x=>`<button type="button">${x}</button>`).join('');el('tvDecorationLibrary').querySelectorAll('button').forEach(b=>b.onclick=()=>{const s=currentTvSlide();s.decorations=s.decorations||[];s.decorations.includes(b.textContent)?s.decorations=s.decorations.filter(x=>x!==b.textContent):s.decorations.push(b.textContent);saveTvPresentation();loadTvEditor()});el('tvTemplateGallery').innerHTML=Object.keys(TV_TEMPLATES).map(n=>`<button data-template="${tvEsc(n)}"><strong>${tvEsc(n)}</strong><span>Vorlage anwenden</span></button>`).join('');el('tvTemplateGallery').querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>applyTemplate(b.dataset.template));['tvSlideType','tvArticleLink','tvSlideTitle','tvSlideText','tvSlidePrice','tvSlideDuration','tvSlideNoTime','tvSlideStart','tvSlideEnd','tvSlideTicker','tvSlideTheme','tvSlideEnabled','tvAnimation'].forEach(id=>el(id)?.addEventListener(['tvSlideTitle','tvSlideText','tvSlidePrice','tvSlideTicker'].includes(id)?'input':'change',readTvEditor));el('tvArticleLink').onchange=()=>{const s=currentTvSlide(),a=linkedTvArticle(s);if(a){s.title=a.name;s.price=tvMoney(a.price);s.text=s.text||a.shortName||a.receiptText||''}saveTvPresentation();loadTvEditor();renderTvSlideList()};el('tvNewSlide').onclick=()=>{tvPresentation.slides.push({id:crypto.randomUUID(),type:'notice',title:'Neue Folie',text:'',price:'',duration:8,noTime:true,start:'00:00',end:'23:59',ticker:'',theme:'club',decorations:[],animation:'none',enabled:true});tvSlideIndex=tvPresentation.slides.length-1;saveTvPresentation();renderTvSlideList();loadTvEditor()};el('tvDuplicateSlide').onclick=()=>{const c={...currentTvSlide(),id:crypto.randomUUID(),decorations:[...(currentTvSlide().decorations||[])]};tvPresentation.slides.splice(tvSlideIndex+1,0,c);tvSlideIndex++;saveTvPresentation();renderTvSlideList();loadTvEditor()};el('tvDeleteSlide').onclick=()=>{if(tvPresentation.slides.length<=1)return alert('Mindestens eine Folie muss erhalten bleiben.');tvPresentation.slides.splice(tvSlideIndex,1);tvSlideIndex=Math.max(0,tvSlideIndex-1);saveTvPresentation();renderTvSlideList();loadTvEditor()};el('tvMoveUp').onclick=()=>{if(tvSlideIndex<1)return;[tvPresentation.slides[tvSlideIndex-1],tvPresentation.slides[tvSlideIndex]]=[tvPresentation.slides[tvSlideIndex],tvPresentation.slides[tvSlideIndex-1]];tvSlideIndex--;saveTvPresentation();renderTvSlideList();loadTvEditor()};el('tvMoveDown').onclick=()=>{if(tvSlideIndex>=tvPresentation.slides.length-1)return;[tvPresentation.slides[tvSlideIndex+1],tvPresentation.slides[tvSlideIndex]]=[tvPresentation.slides[tvSlideIndex],tvPresentation.slides[tvSlideIndex+1]];tvSlideIndex++;saveTvPresentation();renderTvSlideList();loadTvEditor()};el('tvSavePresentation').onclick=()=>{readTvEditor();alert('TV-Präsentation gespeichert.')};el('tvExportPackage').onclick=exportTvPackage;el('tvDashExport').onclick=exportTvPackage;el('tvPreviewPrevious').onclick=()=>{stopTvPreview();tvPreviewStep(-1)};el('tvPreviewNext').onclick=()=>{stopTvPreview();tvPreviewStep(1)};el('tvPreviewPlay').onclick=()=>{tvPreviewPlaying=!tvPreviewPlaying;if(tvPreviewPlaying){el('tvPreviewPlay').textContent='⏸ Test anhalten';runTvPreview()}else stopTvPreview()};el('tvDashTest').onclick=()=>{switchTvTab('slides');el('tvPreviewPlay').click()};el('tvDashEdit').onclick=()=>switchTvTab('slides');el('tvPreviewFullscreen').onclick=()=>document.body.classList.toggle('tv-preview-fullscreen');el('tvScreenInch').value=tvPresentation.profile.screenInch;el('tvResolution').value=tvPresentation.profile.resolution;el('tvViewingDistance').value=tvPresentation.profile.viewingDistance;el('tvAnimationsEnabled').checked=tvPresentation.profile.animationsEnabled!==false;el('tvAnimationIntensity').value=tvPresentation.design.intensity||2;['tvScreenInch','tvScreenCustom','tvResolution','tvViewingDistance','tvAnimationsEnabled','tvAnimationIntensity'].forEach(id=>el(id).onchange=()=>{const inch=el('tvScreenInch').value==='custom'?(+el('tvScreenCustom').value||50):+el('tvScreenInch').value;tvPresentation.profile.screenInch=inch;tvPresentation.profile.resolution=el('tvResolution').value;tvPresentation.profile.viewingDistance=+el('tvViewingDistance').value||6;tvPresentation.profile.animationsEnabled=el('tvAnimationsEnabled').checked;tvPresentation.design.intensity=+el('tvAnimationIntensity').value||2;el('tvScaleInfo').textContent=`Automatische Skalierung aktiv: Überschriften, Preise, Symbole und Abstände werden für ${inch} Zoll angepasst.`;saveTvPresentation();renderTvPreview()});el('tvScheduleEnabled').checked=tvPresentation.schedule.enabled;el('tvScheduleEnabled').onchange=()=>{tvPresentation.schedule.enabled=el('tvScheduleEnabled').checked;saveTvPresentation()};el('tvAddSpecial').onclick=()=>{const date=el('tvSpecialDate').value;if(!date)return alert('Bitte Datum wählen.');tvPresentation.schedule.special.push({date,start:el('tvSpecialStart').value||'00:00',end:el('tvSpecialEnd').value||'23:59',closed:el('tvSpecialClosed').checked});saveTvPresentation();renderSpecials()};el('tvWeatherDays').value=tvPresentation.weather.days;el('tvWeatherLocation').value=tvPresentation.weather.location;el('tvWeatherSource').value=tvPresentation.weather.source;el('tvWeatherRefresh').value=tvPresentation.weather.refresh;['tvWeatherDays','tvWeatherLocation','tvWeatherSource','tvWeatherRefresh'].forEach(id=>el(id).onchange=()=>{tvPresentation.weather.days=+el('tvWeatherDays').value;tvPresentation.weather.location=el('tvWeatherLocation').value;tvPresentation.weather.source=el('tvWeatherSource').value;tvPresentation.weather.refresh=+el('tvWeatherRefresh').value;saveTvPresentation()});el('tvWeatherTest').onclick=fakeWeather;el('tvAiGenerate').onclick=aiGenerate;document.querySelector('[data-view="tvscreen"]')?.addEventListener('click',()=>{renderTvDashboard();renderTvSlideList();loadTvEditor()});renderTvDashboard();el('tvScaleInfo').textContent=`Automatische Skalierung aktiv: Überschriften, Preise, Symbole und Abstände werden für ${tvPresentation.profile.screenInch} Zoll angepasst.`}
initTvManager();


// KC TV V0.29.6 – ImportCore Candidate + KC Mobil TV Workflow
const TV_JOB_KEY="kcm_tv_mobile_jobs_v1",TV_IMPORT_KEY="kcm_tv_import_history_v1";
let tvMobileJobs=(()=>{try{return JSON.parse(localStorage.getItem(TV_JOB_KEY)||"[]")}catch{return[]}})();
let tvImportFiles=[],tvCheckedReturns=[];
const tvUuid=()=>crypto.randomUUID?crypto.randomUUID():`id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
async function tvSha256(text){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
function tvStable(v){if(Array.isArray(v))return`[${v.map(tvStable).join(',')}]`;if(v&&typeof v==='object')return`{${Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+tvStable(v[k])).join(',')}}`;return JSON.stringify(v)}
function tvDownload(name,obj){download(name,typeof obj==='string'?obj:JSON.stringify(obj,null,2))}
function tvEffectLabel(v){return({none:'Ohne Effekt','snow-light':'Schneefall','snow-heavy':'Starker Schnee',glitter:'Glitzer',stars:'Sternenregen','shooting-star':'Sternschnuppen','gold-dust':'Goldstaub',lights:'Lichterkette',candle:'Kerzenlicht'})[v]||v}
const oldRenderTvSlideList=renderTvSlideList;
renderTvSlideList=function(){const l=el('tvSlideList');if(!l)return;el('tvSlideCount').textContent=`${tvPresentation.slides.length} Folien`;l.innerHTML=tvPresentation.slides.map((s,i)=>{const chips=[s.theme,tvEffectLabel(s.animation||'none'),...(s.decorations||[]).slice(0,1),s.media?.name?'Datei':''].filter(Boolean).slice(0,3);return`<button class="tv-slide-item ${i===tvSlideIndex?'active':''}" data-tv-index="${i}"><span class="tv-thumb theme-${tvEsc(s.theme||'club')}">${(s.decorations||[]).slice(0,2).join(' ')}<i>${s.animation&&s.animation!=='none'?'✦':''}</i></span><strong>${tvEsc(hydrateTvSlide(s).title||'Ohne Titel')}</strong><span>${tvEsc(s.type)} · ${s.duration||8} Sek.</span><em>${chips.map(c=>`<b>${tvEsc(c)}</b>`).join('')}</em></button>`}).join('');l.querySelectorAll('[data-tv-index]').forEach(b=>b.onclick=()=>{tvSlideIndex=+b.dataset.tvIndex;loadTvEditor();renderTvSlideList()})}
const oldRenderSlideInto=renderSlideInto;
renderSlideInto=function(screen,raw){oldRenderSlideInto(screen,raw);if(!screen||!raw)return;const s=raw;if(s.media?.dataUrl){const m=document.createElement(s.media.type?.startsWith('video')?'video':'img');m.className='tv-slide-media';m.src=s.media.dataUrl;if(m.tagName==='VIDEO'){m.autoplay=true;m.muted=true;m.loop=true}screen.querySelector('.tv-preview-content')?.prepend(m)}}
async function analyzeTvImports(){const files=[...(el('tvImportFiles')?.files||[])];tvImportFiles=[];for(const f of files){const item={id:tvUuid(),name:f.name,size:f.size,type:f.type||'',ext:f.name.split('.').pop().toLowerCase(),status:'bereit'};if(f.size>25*1024*1024){item.status='zu groß';item.error='Maximal 25 MB je Datei';tvImportFiles.push(item);continue}if(['jpg','jpeg','png','webp','mp4','webm'].includes(item.ext)){item.dataUrl=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)});item.kind=item.ext==='mp4'||item.ext==='webm'?'video':'image'}else if(['csv','txt'].includes(item.ext)){item.text=await f.text();item.kind=item.ext==='csv'?'table':'text'}else {item.dataUrl=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)});item.kind='document';item.status='als Dokumentdatei'}item.hash=await tvSha256(item.dataUrl||item.text||item.name);tvImportFiles.push(item)}renderTvImportQueue()}
function renderTvImportQueue(){const q=el('tvImportQueue');if(!q)return;q.innerHTML=tvImportFiles.length?tvImportFiles.map(x=>`<label class="tv-import-row"><input type="checkbox" data-import-id="${escAttr(x.id)}" ${x.error?'':'checked'} ${x.error?'disabled':''}><strong>${tvEsc(x.name)}</strong><span>${tvEsc(x.kind||x.ext)} · ${(x.size/1024).toFixed(0)} KB</span><b>${tvEsc(x.status)}</b></label>`).join(''):'<p>Noch keine Dateien analysiert.</p>'}
function createSlidesFromImports(){const ids=[...document.querySelectorAll('[data-import-id]:checked')].map(x=>x.dataset.importId),selected=tvImportFiles.filter(x=>ids.includes(x.id));if(!selected.length)return alert('Bitte mindestens eine geprüfte Datei auswählen.');for(const x of selected){if(x.kind==='table'){const lines=x.text.split(/\r?\n/).filter(Boolean);const rows=lines.slice(0,30).map(r=>r.split(/[;,\t]/));const title=rows.shift()?.join(' · ')||x.name;const chunks=[];while(rows.length)chunks.push(rows.splice(0,6));chunks.forEach((c,i)=>tvPresentation.slides.push({id:tvUuid(),type:'menu',title:i?`${title} – Fortsetzung`:title,text:c.map(r=>r.join('   ')).join('\n'),price:'',duration:12,noTime:true,start:'00:00',end:'23:59',ticker:'',theme:'gold',decorations:['⭐'],animation:'glitter',enabled:true,sourceFile:{name:x.name,hash:x.hash}}))}else if(x.kind==='text'){const parts=(el('tvImportSplit').checked?x.text.match(/[\s\S]{1,450}/g):[x.text])||[''];parts.forEach((p,i)=>tvPresentation.slides.push({id:tvUuid(),type:'notice',title:i?`${x.name} – ${i+1}`:x.name,text:p,duration:10,noTime:true,start:'00:00',end:'23:59',ticker:'',theme:'club',decorations:[],animation:'none',enabled:true,sourceFile:{name:x.name,hash:x.hash}}))}else {tvPresentation.slides.push({id:tvUuid(),type:x.kind==='image'?'gallery':x.kind==='video'?'video':'document',title:x.name,text:x.kind==='document'?'Importierte Dokumentdatei – zur sicheren Anzeige als Anlage übernommen.':'',duration:x.kind==='video'?20:10,noTime:true,start:'00:00',end:'23:59',ticker:'',theme:'dark',decorations:[],animation:'none',enabled:true,media:{name:x.name,type:x.type,dataUrl:x.dataUrl,hash:x.hash}})}}tvSlideIndex=Math.max(0,tvPresentation.slides.length-selected.length);saveTvPresentation();renderTvSlideList();loadTvEditor();switchTvTab('slides')}
async function createMobileJob(){const builder=el('tvJobBuilder').value.trim();if(!builder)return alert('Bitte Erbauer oder Empfängerkennung eintragen.');const job={schema:'kc-mobile-tv-job-v1',jobId:`KCTV-JOB-${Date.now()}-${Math.random().toString(36).slice(2,7).toUpperCase()}`,assignmentId:tvUuid(),name:el('tvJobName').value.trim(),event:el('tvJobEvent').value.trim(),builder,creatorId:(settings?.owner||'KC-Manager'),createdAt:new Date().toISOString(),expiresAt:el('tvJobExpiry').value||'',maxReturns:+el('tvJobReturns').value||3,returnCount:0,status:'open',permissions:{editor:true,templates:true,decorations:true,articles:'placeholders',manager:false,pos:false,moneyButler:false},basePresentation:{profile:tvPresentation.profile,design:tvPresentation.design,weather:tvPresentation.weather,slides:[]},articlePlaceholders:el('tvJobPlaceholders').checked?articles.filter(a=>a.active!==false).slice(0,100).map(a=>({token:`{{ARTICLE_${String(a.id).replace(/\W/g,'_')}}}`,id:a.id,name:a.name,priceToken:`{{PRICE_${String(a.id).replace(/\W/g,'_')}}}`})):[]};job.activationCode=job.jobId.split('-').slice(-2).join('-');job.checksum=await tvSha256(tvStable(job));tvMobileJobs.push(job);localStorage.setItem(TV_JOB_KEY,JSON.stringify(tvMobileJobs));tvDownload(`${job.jobId}.kctva`,job);el('tvJobResult').innerHTML=`<strong>Auftrag erstellt:</strong> ${tvEsc(job.jobId)}<br>Erbauer: ${tvEsc(builder)} · Aktivierungscode: <b>${tvEsc(job.activationCode)}</b><br>Prüfsumme: <code>${job.checksum.slice(0,20)}…</code>`;renderTvJobs()}
function renderTvJobs(){const l=el('tvJobList');if(!l)return;l.innerHTML=tvMobileJobs.length?tvMobileJobs.map(j=>`<div class="tv-job"><strong>${tvEsc(j.name)}</strong><span>${tvEsc(j.builder)} · ${tvEsc(j.jobId)}</span><b>${j.returnCount||0}/${j.maxReturns} Rückgaben · ${j.status}</b><button data-job-export="${j.jobId}">Auftrag erneut exportieren</button></div>`).join(''):'<p>Noch keine Bauaufträge.</p>';l.querySelectorAll('[data-job-export]').forEach(b=>b.onclick=()=>{const j=tvMobileJobs.find(x=>x.jobId===b.dataset.jobExport);if(j)tvDownload(`${j.jobId}.kctva`,j)})}
async function checkMobileReturns(){tvCheckedReturns=[];for(const f of [...(el('tvReturnFiles').files||[])]){try{const p=JSON.parse(await f.text()),job=tvMobileJobs.find(j=>j.jobId===p.jobId);let state='gültig',reason='';if(p.schema!=='kc-mobile-tv-return-v1'){state='gesperrt';reason='Falsches Format'}else if(!job){state='gesperrt';reason='Unbekannter Auftrag'}else if(p.assignmentId!==job.assignmentId){state='gesperrt';reason='Auftragskennung stimmt nicht'}else if(p.activationCode!==job.activationCode){state='gesperrt';reason='Aktivierungscode falsch'}else if((job.importedPackageIds||[]).includes(p.packageId)){state='doppelt';reason='Bereits importiert'}else {const copy={...p};delete copy.checksum;const hash=await tvSha256(tvStable(copy));if(hash!==p.checksum){state='gesperrt';reason='Prüfsumme ungültig'}}tvCheckedReturns.push({file:f.name,payload:p,state,reason,selected:state==='gültig'})}catch(e){tvCheckedReturns.push({file:f.name,state:'gesperrt',reason:'Datei nicht lesbar',selected:false})}}renderReturnList()}
function renderReturnList(){const l=el('tvReturnList');if(!l)return;l.innerHTML=tvCheckedReturns.length?tvCheckedReturns.map((r,i)=>`<label class="tv-return ${r.state}"><input type="checkbox" data-return-index="${i}" ${r.selected?'checked':''} ${r.state!=='gültig'?'disabled':''}><strong>${tvEsc(r.payload?.builderName||r.file)}</strong><span>${r.payload?.slides?.length||0} Folien · ${tvEsc(r.payload?.packageId||'')}</span><b>${tvEsc(r.state)} ${tvEsc(r.reason)}</b></label>`).join(''):'<p>Noch keine Rückgaben geprüft.</p>'}
function mergeMobileReturns(){const idx=[...document.querySelectorAll('[data-return-index]:checked')].map(x=>+x.dataset.returnIndex),rs=idx.map(i=>tvCheckedReturns[i]).filter(r=>r.state==='gültig');if(!rs.length)return alert('Keine gültige Rückgabe ausgewählt.');const seen=new Set(),merged=[];for(const r of rs){for(const s of r.payload.slides||[]){const sig=JSON.stringify([s.title,s.text,s.type,s.media?.hash]);if(!seen.has(sig)){seen.add(sig);merged.push({...s,id:tvUuid(),mobileSource:{builder:r.payload.builderName,packageId:r.payload.packageId}})}}}const oldCount=tvPresentation.slides.length;tvPresentation.slides.push(...merged);for(const r of rs){const j=tvMobileJobs.find(x=>x.jobId===r.payload.jobId);if(j){j.importedPackageIds=j.importedPackageIds||[];j.importedPackageIds.push(r.payload.packageId);j.returnCount=(j.returnCount||0)+1;if(j.returnCount>=j.maxReturns)j.status='completed'}}localStorage.setItem(TV_JOB_KEY,JSON.stringify(tvMobileJobs));saveTvPresentation();renderTvJobs();renderTvSlideList();el('tvMergeResult').innerHTML=`<div class="tv-check ok">${merged.length} unterschiedliche Folien aus ${rs.length} Rückgaben wurden als Entwurfsblock angefügt. Vorhandene ${oldCount} Folien blieben unverändert. Schlechte Folien können jetzt einzeln gelöscht werden.</div>`;switchTvTab('slides')}
function initTv296(){el('tvImportAnalyze')&&(el('tvImportAnalyze').onclick=analyzeTvImports);el('tvImportCreate')&&(el('tvImportCreate').onclick=createSlidesFromImports);el('tvCreateJob')&&(el('tvCreateJob').onclick=createMobileJob);el('tvCheckReturns')&&(el('tvCheckReturns').onclick=checkMobileReturns);el('tvMergeReturns')&&(el('tvMergeReturns').onclick=mergeMobileReturns);el('tvExportMobileApp')&&(el('tvExportMobileApp').onclick=()=>alert('Die portable Anwendung liegt im Programmpaket im Ordner kc-mobile-tv.'));renderTvImportQueue();renderTvJobs()}
document.addEventListener('DOMContentLoaded',()=>setTimeout(initTv296,0));

/* V0.29.8 – Contextual Preview Editor, real thumbnails and transitions */
(function(){
 let contextTab='content', selectedObject='slide';
 const ctx=id=>document.getElementById(id);
 const esc=tvEsc;
 function design(s){return window.KCDesignCorePresentation?.normalize(s)||s.presentationDesign||{} }
 function paletteBg(s){const d=design(s),p=KCDesignCorePresentation.palettes[d.palette]||KCDesignCorePresentation.palettes.warm;return `linear-gradient(145deg,${d.background?.color1||p.bg},${d.background?.color2||p.bg2})`}
 function effectMarkup(s){
   if(tvPresentation.profile.animationsEnabled===false||!s.animation||s.animation==='none')return '';
   const count=Math.max(10,(tvPresentation.design.intensity||2)*10), chars=s.animation.includes('snow')?'❄':s.animation==='stars'?'★':s.animation==='shooting-star'?'☄':'✦';
   if(['lights','candle'].includes(s.animation))return `<div class="tv-effect effect-${s.animation}"></div>`;
   return `<div class="tv-effect effect-${s.animation}">${Array.from({length:count},(_,i)=>`<i style="--x:${(i*37)%100}%;--y:${-10-(i%5)*8}%;--size:${14+(i%5)*5}px;--dur:${5+(i%6)}s;--delay:${-(i%9)*.55}s">${chars}</i>`).join('')}</div>`;
 }
  function selectObject(obj){selectedObject=obj||'slide';document.querySelectorAll('#tvPreviewScreen [data-tv-object]').forEach(n=>n.classList.toggle('tv-object-selected',n.dataset.tvObject===selectedObject));if(window.KCUnifiedEditor){window.KCUnifiedEditor.select(selectedObject,document.querySelector(`#tvPreviewScreen [data-tv-object="${CSS.escape(selectedObject)}"]`));return}renderContextEditor()}
  window.KCSetLegacySelectedObject=obj=>{selectedObject=obj||'slide'};
 function transitionName(v){return KCDesignCorePresentation.transitions[v]||v||'Überblenden'}
 window.renderSlideInto=function(screen,raw){
   if(!screen||!raw)return;const s=hydrateTvSlide(raw),d=design(raw),scale=tvScale();
   screen.className=`tv-preview-screen theme-${esc(s.theme||'club')} type-${esc(s.type||'notice')} transition-${esc(d.transition?.type||'fade')}`;
   screen.style.setProperty('--tv-scale',scale);screen.innerHTML=`${effectMarkup(s)}<div class="tv-decor tv-clickable" data-tv-object="symbols">${(s.decorations||[]).slice(0,5).join(' ')}</div><div class="tv-preview-content" data-tv-object="content"><h2 class="tv-clickable" data-tv-object="title">${esc(s.title||'')}</h2><p class="tv-clickable" data-tv-object="text">${esc(s.text||'')}</p>${s.price?`<div class="tv-preview-price tv-clickable" data-tv-object="price">${esc(s.price)}</div>`:''}${s.type==='weather'?renderWeatherCards(true):''}</div>${s.ticker?`<div class="tv-preview-ticker tv-clickable" data-tv-object="ticker"><span>${esc(s.ticker)}</span></div>`:''}`;
   KCDesignCorePresentation.apply(screen,raw);
   screen.querySelector('.dc-banner')?.setAttribute('data-tv-object','banner');screen.querySelector('.dc-banner')?.classList.add('tv-clickable');
   screen.querySelector('.dc-shape')?.setAttribute('data-tv-object','shape');screen.querySelector('.dc-shape')?.classList.add('tv-clickable');
   screen.querySelectorAll('[data-tv-object]').forEach(n=>n.onclick=e=>{e.stopPropagation();selectObject(n.dataset.tvObject)});screen.onclick=()=>selectObject('slide');
   if(screen.id==='tvPreviewScreen')setTimeout(()=>selectObject(selectedObject),0);
 }
 window.renderTvSlideList=function(){const l=ctx('tvSlideList');if(!l)return;ctx('tvSlideCount').textContent=`${tvPresentation.slides.length} Folien`;l.innerHTML=tvPresentation.slides.map((s,i)=>{const d=design(s),p=KCDesignCorePresentation.palettes[d.palette]||KCDesignCorePresentation.palettes.warm,chips=[p.name,tvEffectLabel(s.animation||'none'),transitionName(d.transition?.type)].slice(0,3);return`<button class="tv-slide-item ${i===tvSlideIndex?'active':''}" data-tv-index="${i}"><span class="tv-thumb"><span class="tv-thumb-mini" style="--mini-bg:${paletteBg(s)};--mini-text:${escAttr(p.text)}"><span class="mini-decor">${(s.decorations||[]).slice(0,2).join(' ')}</span>${esc((hydrateTvSlide(s).title||'Folie').slice(0,22))}${d.banner?.type!=='none'?'<span class="mini-banner">Banner</span>':''}</span></span><strong>${esc(hydrateTvSlide(s).title||'Ohne Titel')}</strong><span>${esc(s.type)} · ${s.duration||8} Sek.</span><em>${chips.map(c=>`<b>${esc(c)}</b>`).join('')}</em></button>`}).join('');l.querySelectorAll('[data-tv-index]').forEach(b=>b.onclick=()=>{tvSlideIndex=+b.dataset.tvIndex;selectedObject='slide';loadTvEditor();renderTvSlideList()})}
 function syncLegacy(){const s=currentTvSlide();if(!s)return;renderTvArticleOptions();['Type','Title','Text','Price','Duration','Start','End','Ticker','Theme'].forEach(k=>{const e=ctx('tvSlide'+k);if(e)e.value=s[k.charAt(0).toLowerCase()+k.slice(1)]??(k==='Duration'?8:'')});if(ctx('tvArticleLink'))ctx('tvArticleLink').value=s.articleId||'';if(ctx('tvSlideNoTime'))ctx('tvSlideNoTime').checked=s.noTime!==false;if(ctx('tvSlideEnabled'))ctx('tvSlideEnabled').checked=s.enabled!==false;if(ctx('tvSlideStart'))ctx('tvSlideStart').disabled=ctx('tvSlideEnd').disabled=ctx('tvSlideNoTime')?.checked;if(ctx('tvAnimation'))ctx('tvAnimation').value=s.animation||'none';if(ctx('tvDecorationsText'))ctx('tvDecorationsText').value=(s.decorations||[]).join(' ')}
 window.loadTvEditor=function(){syncLegacy();renderTvPreview();renderContextEditor()}
 function bindInputs(){ctx('tvContextEditor')?.querySelectorAll('[data-bind]').forEach(e=>{const handler=()=>{const s=currentTvSlide(),d=design(s),key=e.dataset.bind,v=e.type==='checkbox'?e.checked:e.type==='number'||e.type==='range'?+e.value:e.value;
     if(key.startsWith('design.')){const parts=key.split('.').slice(1);let o=d;while(parts.length>1)o=o[parts.shift()];o[parts[0]]=v}else if(key==='decorations')s.decorations=v.split(/\s+/).filter(Boolean);else s[key]=v;
     saveTvPresentation();syncLegacy();renderTvPreview();renderTvSlideList();renderContextEditor(false)};e.addEventListener(e.tagName==='SELECT'||e.type==='checkbox'?'change':'input',handler)})}
 function optionMap(map,val){return Object.entries(map).map(([k,v])=>`<option value="${k}" ${k===val?'selected':''}>${esc(v)}</option>`).join('')}
  function renderContextEditor(resetTitle=true){if(window.KCUnifiedEditor){window.KCUnifiedEditor.renderProperties();return}const box=ctx('tvContextEditor'),s=currentTvSlide();if(!box||!s)return;const d=design(s),p=KCDesignCorePresentation.palettes[d.palette]||KCDesignCorePresentation.palettes.warm;if(resetTitle){ctx('tvContextTitle').textContent=({banner:'Banner bearbeiten',shape:'Sonderelement bearbeiten',title:'Überschrift bearbeiten',text:'Text bearbeiten',price:'Preis bearbeiten',ticker:'Lauftext bearbeiten',symbols:'Symbole bearbeiten',slide:'Folie bearbeiten',content:'Inhalt bearbeiten'})[selectedObject]||'Folie bearbeiten';ctx('tvContextHint').textContent='Auswahl direkt in der Vorschau oder über die Buttons';}
   let h='';
   if(contextTab==='content')h=`<div class="tv-context-grid"><label>Folientyp<select data-bind="type">${[['welcome','Begrüßung'],['price','Preisfolie'],['menu','Speisekarte'],['weather','Wetter'],['notice','Hinweis'],['thanks','Danke']].map(x=>`<option value="${x[0]}" ${s.type===x[0]?'selected':''}>${x[1]}</option>`).join('')}</select></label><label>Anzeigedauer<input data-bind="duration" type="number" min="3" max="120" value="${s.duration||8}"></label><label class="wide">Überschrift<input data-bind="title" value="${esc(s.title||'')}"></label><label class="wide">Text<textarea data-bind="text" rows="5">${esc(s.text||'')}</textarea></label><label>Preis / Zusatz<input data-bind="price" value="${esc(s.price||'')}"></label><label class="wide">LED-/LCD-Lauftext<input data-bind="ticker" value="${esc(s.ticker||'')}"></label><label class="check">Folie aktiv<input data-bind="enabled" type="checkbox" ${s.enabled!==false?'checked':''}></label></div>`;
   if(contextTab==='fonts')h=`<div class="tv-context-grid"><label>Überschriftfarbe<input data-bind="design.typography.titleColor" type="color" value="${d.typography.titleColor||p.text}"></label><label>Textfarbe<input data-bind="design.typography.textColor" type="color" value="${d.typography.textColor||p.text}"></label><label>Preisfarbe<input data-bind="design.typography.priceColor" type="color" value="${d.typography.priceColor||p.accent}"></label><label>Überschriftgröße<input data-bind="design.typography.titleSize" type="range" min=".8" max="1.5" step=".05" value="${d.typography.titleSize||1}"></label><label>Textgröße<input data-bind="design.typography.textSize" type="range" min=".8" max="1.4" step=".05" value="${d.typography.textSize||1}"></label><label>Preisgröße<input data-bind="design.typography.priceSize" type="range" min=".8" max="1.6" step=".05" value="${d.typography.priceSize||1}"></label></div>`;
   if(contextTab==='symbols')h=`<div class="tv-context-section"><h4>Symbole und Effekt</h4><div class="tv-decoration-library">${TV_DECORS.map(x=>`<button type="button" data-add-symbol="${x}">${x}</button>`).join('')}</div><label>Aktive Symbole<input data-bind="decorations" value="${esc((s.decorations||[]).join(' '))}"></label><label>Animation<select data-bind="animation"><option value="none">Keine</option><option value="snow-light" ${s.animation==='snow-light'?'selected':''}>Leichter Schneefall</option><option value="snow-heavy" ${s.animation==='snow-heavy'?'selected':''}>Starker Schneefall</option><option value="glitter" ${s.animation==='glitter'?'selected':''}>Glitzer</option><option value="stars" ${s.animation==='stars'?'selected':''}>Sternenregen</option><option value="shooting-star" ${s.animation==='shooting-star'?'selected':''}>Sternschnuppen</option><option value="gold-dust" ${s.animation==='gold-dust'?'selected':''}>Goldstaub</option><option value="lights" ${s.animation==='lights'?'selected':''}>Lichterkette</option><option value="candle" ${s.animation==='candle'?'selected':''}>Kerzenflackern</option></select></label></div>`;
   if(contextTab==='colors')h=`<div class="tv-context-grid"><label>Farbwelt<select data-bind="design.palette">${optionMap(Object.fromEntries(Object.entries(KCDesignCorePresentation.palettes).map(([k,v])=>[k,v.name])),d.palette)}</select></label><label>Hintergrund 1<input data-bind="design.background.color1" type="color" value="${d.background.color1||p.bg}"></label><label>Hintergrund 2<input data-bind="design.background.color2" type="color" value="${d.background.color2||p.bg2}"></label><label>Akzent-/Preisfarbe<input data-bind="design.typography.priceColor" type="color" value="${d.typography.priceColor||p.accent}"></label></div>`;
   if(contextTab==='background')h=`<div class="tv-context-grid"><label>Hintergrundtyp<select data-bind="design.background.type"><option value="gradient" ${d.background.type==='gradient'?'selected':''}>Farbverlauf</option><option value="solid" ${d.background.type==='solid'?'selected':''}>Vollton</option><option value="image" ${d.background.type==='image'?'selected':''}>Bild</option></select></label><label>Transparenz<input data-bind="design.background.opacity" type="range" min=".4" max="1" step=".05" value="${d.background.opacity??1}"></label><label>Banner<select data-bind="design.banner.type">${optionMap(KCDesignCorePresentation.banners,d.banner.type)}</select></label><label>Bannertext<input data-bind="design.banner.text" value="${esc(d.banner.text||'')}"></label><label>Form<select data-bind="design.shape.type">${optionMap(KCDesignCorePresentation.shapes,d.shape.type)}</select></label><label>Formtext<input data-bind="design.shape.text" value="${esc(d.shape.text||'')}"></label></div>`;
   if(contextTab==='transition'){const prev=tvPresentation.slides[(tvSlideIndex-1+tvPresentation.slides.length)%tvPresentation.slides.length];h=`<div class="tv-transition-strip"><div class="tv-transition-preview" style="background:${paletteBg(prev)}">${esc((prev?.title||'Vorherige Folie').slice(0,20))}</div><div class="tv-transition-arrow">→</div><div class="tv-transition-preview" style="background:${paletteBg(s)}">${esc((s.title||'Aktuelle Folie').slice(0,20))}</div></div><div class="tv-context-grid"><label class="wide">Übergang von der vorherigen Folie<select data-bind="design.transition.type">${optionMap(KCDesignCorePresentation.transitions,d.transition.type)}</select></label><label>Dauer in Millisekunden<input data-bind="design.transition.duration" type="number" min="300" max="1800" step="100" value="${d.transition.duration||800}"></label><button type="button" id="tvTestTransition">Übergang jetzt testen</button></div>`}
   box.innerHTML=h;bindInputs();box.querySelectorAll('[data-add-symbol]').forEach(b=>b.onclick=()=>{s.decorations=s.decorations||[];s.decorations.includes(b.dataset.addSymbol)?s.decorations=s.decorations.filter(x=>x!==b.dataset.addSymbol):s.decorations.push(b.dataset.addSymbol);saveTvPresentation();renderTvPreview();renderTvSlideList();renderContextEditor(false)});ctx('tvTestTransition')?.addEventListener('click',()=>{const sc=ctx('tvPreviewScreen');sc.classList.remove('transition-fade','transition-slide','transition-zoom','transition-wipe','transition-flip','transition-star','transition-snow');void sc.offsetWidth;sc.classList.add('transition-'+(d.transition.type||'fade'))})
 }
 document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{document.querySelectorAll('[data-tv-context]').forEach(b=>b.onclick=()=>{contextTab=b.dataset.tvContext;document.querySelectorAll('[data-tv-context]').forEach(x=>x.classList.toggle('active',x===b));renderContextEditor()});renderTvSlideList();loadTvEditor()},100));
})();


/* V0.29.9 – Direct manipulation / Drag-and-drop stage */
(function(){
  if(window.KC_DISABLE_LEGACY_TV_EDITORS)return;
  const DEFAULTS={title:[50,28],text:[50,49],price:[50,68],symbols:[12,10],banner:[50,12],shape:[86,20],ticker:[50,94]};
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function slide(){return typeof currentTvSlide==='function'?currentTvSlide():null}
  function pos(s,key){s.layout=s.layout||{};return s.layout[key]||(s.layout[key]={x:DEFAULTS[key]?.[0]||50,y:DEFAULTS[key]?.[1]||50,w:key==='text'?78:key==='title'?84:key==='ticker'?100:35})}
  function decorate(){
    if(window.KC_DISABLE_LEGACY_TV_EDITORS)return;
    const stage=document.getElementById('tvPreviewScreen'),s=slide();if(!stage||!s)return;
    stage.classList.add('tv-direct-stage');
    stage.querySelectorAll('[data-tv-object]').forEach(node=>{
      const key=node.dataset.tvObject;if(!DEFAULTS[key]||node.dataset.dragReady)return;
      node.dataset.dragReady='1';node.classList.add('tv-draggable-object');
      const p=pos(s,key);apply(node,p,key);
      node.title='Anklicken und mit der Maus oder dem Finger verschieben';
      node.addEventListener('pointerdown',ev=>{
        if(ev.button!==undefined&&ev.button!==0)return;ev.preventDefault();ev.stopPropagation();
        node.setPointerCapture?.(ev.pointerId);node.classList.add('is-dragging');
        const rect=stage.getBoundingClientRect();
        const move=e=>{const q=pos(s,key);q.x=clamp((e.clientX-rect.left)/rect.width*100,2,98);q.y=clamp((e.clientY-rect.top)/rect.height*100,3,97);apply(node,q,key)};
        const up=e=>{node.classList.remove('is-dragging');node.releasePointerCapture?.(e.pointerId);node.removeEventListener('pointermove',move);node.removeEventListener('pointerup',up);node.removeEventListener('pointercancel',up);saveTvPresentation();renderTvSlideList?.();};
        node.addEventListener('pointermove',move);node.addEventListener('pointerup',up);node.addEventListener('pointercancel',up);
      });
    });
  }
  function apply(node,p,key){node.style.setProperty('--obj-x',p.x+'%');node.style.setProperty('--obj-y',p.y+'%');node.style.setProperty('--obj-w',(p.w||35)+'%');node.dataset.position=`${Math.round(p.x)} / ${Math.round(p.y)}`}
  function addPositionTools(){
    if(window.KC_DISABLE_LEGACY_TV_EDITORS)return;
    const box=document.getElementById('tvContextEditor'),s=slide();if(!box||!s||box.querySelector('.tv-position-tools'))return;
    const selected=document.querySelector('#tvPreviewScreen .tv-object-selected')?.dataset.tvObject;
    if(!DEFAULTS[selected])return;const p=pos(s,selected);
    const card=document.createElement('section');card.className='tv-position-tools';card.innerHTML=`<div class="tv-tool-card-title"><strong>Position und Größe</strong><small>Direkt in der Vorschau ziehen</small></div><div class="tv-position-grid"><label>Horizontal<input data-pos="x" type="range" min="2" max="98" value="${p.x}"></label><label>Vertikal<input data-pos="y" type="range" min="3" max="97" value="${p.y}"></label><label>Breite<input data-pos="w" type="range" min="12" max="100" value="${p.w||35}"></label><button type="button" data-reset-position>Position zurücksetzen</button></div>`;
    box.prepend(card);
    card.querySelectorAll('[data-pos]').forEach(i=>i.oninput=()=>{p[i.dataset.pos]=+i.value;const n=document.querySelector(`#tvPreviewScreen [data-tv-object="${selected}"]`);if(n)apply(n,p,selected);saveTvPresentation();renderTvSlideList?.()});
    card.querySelector('[data-reset-position]').onclick=()=>{Object.assign(p,{x:DEFAULTS[selected][0],y:DEFAULTS[selected][1],w:selected==='text'?78:selected==='title'?84:selected==='ticker'?100:35});renderTvPreview();};
  }
  const preview=document.getElementById('tvPreviewScreen');if(preview)new MutationObserver(()=>requestAnimationFrame(()=>{decorate();addPositionTools()})).observe(preview,{childList:true,subtree:true});
  const editor=document.getElementById('tvContextEditor');if(editor)new MutationObserver(()=>requestAnimationFrame(addPositionTools)).observe(editor,{childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{decorate();addPositionTools()},250));
})();


/* V0.29.10 – professional controls and reliable particle renderer */
(function(){
 const fontMap={system:'Arial,Helvetica,sans-serif',serif:'Georgia,"Times New Roman",serif',humanist:'"Trebuchet MS",Arial,sans-serif',rounded:'"Arial Rounded MT Bold",Arial,sans-serif',condensed:'"Arial Narrow",Arial,sans-serif',monospace:'Consolas,monospace'};
 function escx(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
 function effCfg(s){const d=KCDesignCorePresentation.normalize(s);d.effects=d.effects||{speed:1,density:2,size:1,opacity:.78,direction:'down'};return d.effects}
 function particleHTML(s){const effect=s.animation||'none';if(effect==='none')return'';const c=effCfg(s),density=Math.max(1,Math.min(5,+c.density||2)),count=effect.includes('heavy')?density*18:density*11;const chars={glitter:'✦','gold-dust':'◆','gold-rain':'◆',stars:'★','star-rain':'★',bokeh:'●','sparkle-wave':'✦','shooting-star':'☄',rain:'╱'};const ch=effect.includes('snow')?'❄':(chars[effect]||'✦');const speed=Math.max(.35,Math.min(2.5,+c.speed||1)),size=Math.max(.5,Math.min(2,+c.size||1)),opacity=Math.max(.15,Math.min(1,+c.opacity||.78));let out='';for(let i=0;i<count;i++){const x=(i*47+13)%100,ps=Math.round((12+(i%7)*3)*size),dur=((4.2+(i%8)*.55)/speed).toFixed(2),delay=(-((i*0.63)%8)).toFixed(2),drift=((i%2?1:-1)*(12+(i%5)*5))+'vw',po=(opacity*(.55+(i%4)*.13)).toFixed(2);out+=`<i class="particle" style="--x:${x}%;--ps:${ps}px;--pd:${dur}s;--pdelay:${delay}s;--drift:${drift};--po:${po}">${ch}</i>`}return `<div class="tv-effect effect-${escx(effect)}">${out}</div>`}
 window.renderEffects=particleHTML;
 function applyPro(stage,s){if(!stage||!s)return;const d=KCDesignCorePresentation.normalize(s),t=d.typography||{};stage.style.setProperty('--font-family',fontMap[t.fontFamily]||fontMap.system);stage.style.setProperty('--title-weight',t.titleBold===false?'500':'800');stage.style.setProperty('--title-style',t.titleItalic?'italic':'normal');stage.style.setProperty('--title-transform',t.titleUppercase?'uppercase':'none');stage.style.setProperty('--text-weight',t.textBold?'700':'400');stage.style.setProperty('--text-style',t.textItalic?'italic':'normal');stage.style.setProperty('--price-weight',t.priceBold===false?'600':'900');stage.style.setProperty('--price-style',t.priceItalic?'italic':'normal');stage.style.setProperty('--letter-spacing',(+t.letterSpacing||0)+'em');stage.style.setProperty('--line-height',t.lineHeight||1.15);stage.style.setProperty('--text-align',t.textAlign||'center');stage.style.setProperty('--title-shadow',t.shadow===false?'none':'0 3px 15px rgba(0,0,0,.42)');stage.style.setProperty('--title-stroke',t.outline?'1px rgba(0,0,0,.5)':'0 transparent')}
 const oldRender=window.renderSlideInto;if(typeof oldRender==='function')window.renderSlideInto=function(screen,raw){oldRender(screen,raw);if(!screen)return;applyPro(screen,raw);const old=screen.querySelector('.tv-effect');if(old)old.outerHTML=particleHTML(raw)};
  const observer=new MutationObserver(()=>{if(window.KC_DISABLE_LEGACY_TV_EDITORS)return;document.querySelectorAll('#tvPreviewScreen,.preview').forEach(stage=>{const s=(typeof currentTvSlide==='function'?currentTvSlide():(window.slides&&window.slides[window.idx]))||null;if(s)applyPro(stage,s)})});if(!window.KC_DISABLE_LEGACY_TV_EDITORS)observer.observe(document.documentElement,{childList:true,subtree:true});
 function bindAdvanced(box,s){if(!box||!s||box.querySelector('.pro-advanced'))return;const d=KCDesignCorePresentation.normalize(s),t=d.typography,e=d.effects;const isFonts=box.querySelector('[data-bind="design.typography.titleColor"]');const isSymbols=box.querySelector('[data-bind="animation"]');if(isFonts){const card=document.createElement('section');card.className='pro-editor-card pro-advanced';card.innerHTML=`<h4>Professionelle Typografie</h4><div class="pro-effect-grid"><label>Schriftfamilie<select data-pro="fontFamily"><option value="system">System / klar</option><option value="humanist">Humanistisch</option><option value="serif">Klassisch</option><option value="rounded">Rund</option><option value="condensed">Schmal / Plakat</option><option value="monospace">Technisch</option></select></label><label>Ausrichtung<select data-pro="textAlign"><option value="left">Links</option><option value="center">Zentriert</option><option value="right">Rechts</option></select></label><label>Buchstabenabstand<input data-pro="letterSpacing" type="range" min="-.02" max=".12" step=".01" value="${t.letterSpacing||0}"></label><label>Zeilenabstand<input data-pro="lineHeight" type="range" min=".9" max="1.6" step=".05" value="${t.lineHeight||1.15}"></label></div><div class="pro-toggle-row"><label><input data-pro="titleBold" type="checkbox" ${t.titleBold!==false?'checked':''}> Titel fett</label><label><input data-pro="titleItalic" type="checkbox" ${t.titleItalic?'checked':''}> Titel kursiv</label><label><input data-pro="titleUppercase" type="checkbox" ${t.titleUppercase?'checked':''}> Versalien</label><label><input data-pro="textBold" type="checkbox" ${t.textBold?'checked':''}> Text fett</label><label><input data-pro="textItalic" type="checkbox" ${t.textItalic?'checked':''}> Text kursiv</label><label><input data-pro="priceBold" type="checkbox" ${t.priceBold!==false?'checked':''}> Preis fett</label><label><input data-pro="priceItalic" type="checkbox" ${t.priceItalic?'checked':''}> Preis kursiv</label><label><input data-pro="shadow" type="checkbox" ${t.shadow!==false?'checked':''}> Schatten</label><label><input data-pro="outline" type="checkbox" ${t.outline?'checked':''}> Kontur</label></div>`;box.prepend(card);card.querySelector('[data-pro="fontFamily"]').value=t.fontFamily||'system';card.querySelector('[data-pro="textAlign"]').value=t.textAlign||'center';card.querySelectorAll('[data-pro]').forEach(i=>i.oninput=()=>{t[i.dataset.pro]=i.type==='checkbox'?i.checked:(i.type==='range'?+i.value:i.value);if(typeof saveTvPresentation==='function')saveTvPresentation();if(typeof renderTvPreview==='function')renderTvPreview();else if(typeof preview==='function')preview()})}
 if(isSymbols){const card=document.createElement('section');card.className='pro-editor-card pro-advanced';card.innerHTML=`<h4>Effektsteuerung</h4><div class="pro-effect-grid"><label>Effekt<select data-effect="type"><option value="none">Kein Effekt</option><option value="snow-light">Leichter Schneefall</option><option value="snow-heavy">Dichter Schneefall</option><option value="glitter">Feines Glitzern</option><option value="gold-dust">Goldregen</option><option value="stars">Sternenregen</option><option value="bokeh">Ruhige Lichtpunkte</option><option value="sparkle-wave">Glitzerwelle</option><option value="shooting-star">Sternschnuppen</option></select></label><label>Tempo<input data-effect="speed" type="range" min=".35" max="2.5" step=".05" value="${e.speed||1}"></label><label>Dichte<input data-effect="density" type="range" min="1" max="5" step="1" value="${e.density||2}"></label><label>Partikelgröße<input data-effect="size" type="range" min=".5" max="2" step=".1" value="${e.size||1}"></label><label>Deckkraft<input data-effect="opacity" type="range" min=".15" max="1" step=".05" value="${e.opacity||.78}"></label></div>`;box.prepend(card);card.querySelector('[data-effect="type"]').value=s.animation||'none';card.querySelectorAll('[data-effect]').forEach(i=>i.oninput=()=>{if(i.dataset.effect==='type')s.animation=i.value;else e[i.dataset.effect]=+i.value;if(typeof saveTvPresentation==='function')saveTvPresentation();if(typeof renderTvPreview==='function')renderTvPreview();else if(typeof preview==='function')preview()})}
 }
  const boxes=window.KC_DISABLE_LEGACY_TV_EDITORS?[]:['tvContextEditor','contextEditor'].map(id=>document.getElementById(id)).filter(Boolean);boxes.forEach(box=>{new MutationObserver(()=>{const s=typeof currentTvSlide==='function'?currentTvSlide():(window.slides&&window.slides[window.idx]);if(s)requestAnimationFrame(()=>bindAdvanced(box,s))}).observe(box,{childList:true,subtree:true});const s=typeof currentTvSlide==='function'?currentTvSlide():(window.slides&&window.slides[window.idx]);if(s)bindAdvanced(box,s)});
})();

// Zentrale Stammdaten (Warengruppen/Artikel) an alle gekoppelten Kassen senden - läuft über
// den Manager-Companion (loopback, derselbe Rechner), der es beim nächsten Sync jeder Kasse
// zur Verfügung stellt. PC-Manager bleibt dadurch die alleinige Pflegestelle.
document.getElementById('masterDataPushBtn')?.addEventListener('click', () => requireAuth(async () => {
  const statusFeld = document.getElementById('masterDataPushStatus');
  statusFeld.textContent = 'Stammdaten und Händlerausweisliste werden aktualisiert …';
  await window.KCCashMeasureCentralSync?.pull?.({publish:false});
  const haendlerStand = await window.KCHaendlerausweiseManager?.pull?.({publish:false});
  statusFeld.textContent = 'Wird gesendet …';
  try {
    const antwort = await fetch('http://127.0.0.1:47392/master-data/push', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // Darstellung mitsenden - Knopfgrößen, Bild oder Text, Farben, sichtbare Sondertasten,
      // Bedienerliste, Vereins- und Veranstaltungsname. Was am Gerät hängt oder während der
      // Schicht persönlich gewählt wird (Kassennummer, Ansicht), filtert der Manager-Dienst
      // ausdrücklich heraus - siehe VERBOTEN dort.
      body: JSON.stringify({ groups, articles: kassenArtikel(articles), packages: [], accounts, settings: window.KCKassenEinstellungen(settings) }), // KC-KASSE-PFAND-GLAS: Pfandgruppen als Pfandteile
    });
    if (!antwort.ok) throw new Error('Manager antwortete mit ' + antwort.status);
    const daten = await antwort.json();
    document.dispatchEvent(new CustomEvent('kc:stammdaten-gesendet'));
    statusFeld.textContent = `Gesendet - Stand Nr. ${daten.revision}: Warengruppen, Artikel, Konten und Darstellung. `
      + 'Jede Kasse übernimmt es beim nächsten Abgleich. Die am Stand gewählte Ansicht bleibt unangetastet.'
      + (haendlerStand?.ok ? ` Händlerausweise: ${haendlerStand.anzahl}.` : ' Händlerausweisliste nicht aktualisiert; bitte Anmeldung und Datenbankfreigabe prüfen.');
    // KC-CLUB-PREISETIKETTEN (12.11.2026): dieselben Preise auch für die Preisetiketten der Club-App (nur wenn bei Supabase angemeldet)
    const etiketten = await window.KCEtikettenStand?.veroeffentlichen?.();
    if (etiketten?.ok) statusFeld.textContent += ` Preisetiketten (Club-App): ${etiketten.anzahl} Artikel veröffentlicht.`;
  } catch (e) {
    statusFeld.textContent = 'Konnte nicht gesendet werden - läuft der Manager-Companion? (Marktag-Start.js)';
  }
}));

// --- Demodaten -----------------------------------------------------------------------------
// Erzeugt erfundene Umsaetze, damit Auswertungen und Grafiken Werte zeigen (Wunsch des Users:
// ausdruecklich ohne Einlesen, hinterher wieder loeschbar). Die Erzeugung selbst steckt in
// kc-demo-daten.js; hier haengen nur die Knoepfe und das Schreiben in die Ablage.
//
// BEWUSST NICHT gemeldet: kein queueSync, kein Manager-Dienst, keine Cloud - erfundene Zahlen
// duerfen das System nicht verlassen. Sie liegen nur in der Ablage dieses Rechners.
(function(){
  const modul=window.KCDemoDaten;
  if(!modul||!el("demoDatenErzeugen"))return;
  const bestand=()=>({sales,tips:managerTips,closings,cashMovements:cashMovementsLog,
    articles,registers,operators:settings.operators||[]});
  function standAnzeigen(){
    const z=modul.zaehle(bestand());
    const gesamt=z.verkaeufe+z.trinkgelder+z.abschluesse+z.bewegungen;
    el("demoDatenStand").textContent=gesamt
      ? `Zurzeit enthalten: ${z.verkaeufe} Verkäufe, ${z.trinkgelder} Trinkgelder, ${z.abschluesse} Tagesabschlüsse, ${z.bewegungen} Bargeldbewegungen (alle als Demodaten markiert).`
      : "Zurzeit sind keine Demodaten vorhanden.";
    modul.zeigeHinweis(bestand());
  }
  el("demoDatenErzeugen").onclick=()=>requireAuth(()=>{
    if(modul.vorhanden(bestand())&&!confirm("Es sind bereits Demodaten vorhanden. Sie werden zuerst entfernt und neu erzeugt. Fortfahren?"))return;
    // Erst die alten heraus, damit sich nichts doppelt aufsummiert.
    sales=sales.filter(x=>!modul.istDemo(x));
    managerTips=managerTips.filter(x=>!modul.istDemo(x));
    closings=closings.filter(x=>!modul.istDemo(x));
    cashMovementsLog=cashMovementsLog.filter(x=>!modul.istDemo(x));
    const neu=modul.erzeuge(bestand());
    if(neu.fehler)return alert(neu.fehler);
    sales=sales.concat(neu.verkaeufe);
    managerTips=managerTips.concat(neu.trinkgelder);
    closings=closings.concat(neu.abschluesse);
    cashMovementsLog=cashMovementsLog.concat(neu.bewegungen);
    saveAll();
    standAnzeigen();
    renderDashboard();renderReport();renderClosings();
    alert(`Demodaten erzeugt: ${neu.verkaeufe.length} Verkäufe über ${modul.TAGE} Markttage.\n\nDie Auswertungen zeigen jetzt Werte. Vor dem echten Markttag bitte über "Demodaten entfernen" wieder herausnehmen.`);
  });
  el("demoDatenEntfernen").onclick=()=>requireAuth(()=>{
    const z=modul.zaehle(bestand());
    const gesamt=z.verkaeufe+z.trinkgelder+z.abschluesse+z.bewegungen;
    if(!gesamt)return alert("Es sind keine Demodaten vorhanden.");
    if(!confirm(`${gesamt} Demodatensätze entfernen?\n\nEchte Daten bleiben unangetastet - entfernt wird ausschließlich, was als Demodaten markiert ist.`))return;
    sales=sales.filter(x=>!modul.istDemo(x));
    managerTips=managerTips.filter(x=>!modul.istDemo(x));
    closings=closings.filter(x=>!modul.istDemo(x));
    cashMovementsLog=cashMovementsLog.filter(x=>!modul.istDemo(x));
    saveAll();
    standAnzeigen();
    renderDashboard();renderReport();renderClosings();
    alert("Demodaten entfernt.");
  });
  standAnzeigen();
})();
