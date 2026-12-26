(function(global){
  "use strict";
  const VERSION="0.5.10",text=(value,max=120)=>String(value??"").slice(0,max),num=value=>Number(value)||0;
  // 0.3.0 (23.09.2026): Warengruppe und Leihglaeser (bei Personal/Helfer weggelassenes Pfand) und die
  // Helfer-Gruppe bleiben erhalten - vorher warf der Import alles ausser id/name/qty/price weg, eine
  // Helfer-Auswertung im PC-Manager haette keine einzige Gruppe gesehen. Altes Format bleibt lesbar.
  // 0.4.0 (12.12.2026, KC-MANAGER-UMSATZ-WIE-KASSE): Gemessen am Weihnachtsmarkt: PC-Manager 16.263,35 EUR, Club-App
  // ("Umsatz laut Kasse") 22.891,35 EUR - Differenz genau 6.628,00 EUR. Ursache hier: das Glaspfand steht an der Kasse
  // nicht als eigene Zeile, sondern am Getraenk (deposits), und der Bonzeilenbetrag (lineTotal, mit Zusatz wie Schuss Rum)
  // fiel beim Import weg. Uebrig blieb Preis x Menge OHNE Pfand - die Pfandrueckgaben (negative Zeilen) zogen aber ab.
  // Das verletzte SALEIMP-003 (Summen vollstaendig erhalten). Jetzt bleiben zwei Zahlen je Zeile erhalten:
  // betrag = Zeilenbetrag laut Kasse, pfand = Pfand je Stueck. Der uebrige Laufzeitballast faellt weiter weg.
  // 0.5.0 (18.12.2026, KC-MANAGER-STORNO-URSPRUNG): Der Gegenbon eines Personal-/Helferbons traegt an der Kasse "originalType".
  // Das Feld fiel hier weg - der PC-Manager zog den Storno dann vom Umsatz ab, obwohl der Ursprungsbon nie Umsatz war
  // (Kasse 8,00 EUR, PC-Manager -4,00 EUR). Jetzt bleibt originalType erhalten (auch im kompakten Speicher, Stelle 12).
  // 0.5.5 (20.12.2026, KC-MANAGER-PFAND-STORNO, Paket E1): Pfand ausgegeben/zurueckgezahlt wurde nach dem Vorzeichen des
  // Betrags entschieden und die Stueck ohne Vorzeichen gezaehlt. Glühwein mit Pfand + Storno und Pfandrueckgabe + Storno
  // ergab "ausgegeben +2,00 EUR / 3 Stueck, zurueckgezahlt -2,00 EUR / 1 Stueck" statt beide 0. Jetzt: im Storno
  // (type "reversal") zaehlt das Vorzeichen der Originalzeile (wie Finanzamt-Export 1.4.1), Stueck mit Vorzeichen.
  const zahlOderNull=value=>value===null||value===undefined||value===""||!Number.isFinite(Number(value))?null:Number(value);
  const r2=value=>Math.round(value*100)/100;
  function item(row,index=0){const out={id:text(row?.id||`ITEM-${index+1}`,80),name:text(row?.name,100),qty:num(row?.qty),price:num(row?.price)};if(row?.category)out.category=text(row.category,40);const leih=Array.isArray(row?.leihPfand)?row.leihPfand.length:num(row?.leih);if(leih)out.leih=leih;
    const betrag=zahlOderNull(row?.betrag??row?.lineTotal);if(betrag!==null)out.betrag=r2(betrag);
    const pfand=Array.isArray(row?.deposits)?row.deposits.reduce((sum,dep)=>sum+num(dep?.price),0):num(row?.pfand);if(pfand)out.pfand=r2(pfand);
    if(row?.voucherCredit||row?.gutschein)out.gutschein=true;if(row?.discountLine)out.discountLine=true;
    // r173 (Prüfung 7): die Gutscheinnummer fiel beim Import weg – im Finanzamt-Export blieb GUTSCHEIN_NR bei Teilzahlung leer.
    {const nr=text(row?.voucherCredit?.code||row?.gutscheinNr||"",40);if(nr&&out.gutschein)out.gutscheinNr=nr}
    // KC-MANAGER-HALBE-PORTION (19.12.2026, zweite Prüfung): Die Kennzeichnung der halben Portion fiel hier weg - die Kachel
    // "½ Portionen" im Dashboard stand deshalb immer auf 0. Sie bleibt jetzt erhalten (kompakter Speicher: Merker 4).
    if(num(row?.portionFactor)===0.5)out.portionFactor=0.5;
    // KC-STEUERSATZ-PFAND-KOMBI (19.12.2026, zweite Prüfung Paket 4): Der Steuersatz, den die Kasse an die Bonzeile schreibt,
    // fiel hier weg - der Finanzamt-Export musste dann den HEUTIGEN Artikelstamm fragen (falsch, wenn sich der Satz seither
    // geändert hat). Jetzt bleiben erhalten: taxRate der Ware, pfandSatz (Satz des Pfands der Zeile) und die Kennzeichen
    // "gemischt", wenn ein Kombi-Artikel oder sein Pfand Bestandteile mit verschiedenen Sätzen hat (dann nicht bestimmbar).
    const satz=v=>{if(v===undefined||v===null||v==="")return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100?n:null};
    const ts=satz(row?.taxRate);
    if(ts!==null)out.taxRate=ts;
    else if(row?.mischsatz===true)out.mischsatz=true;
    else if(Array.isArray(row?.components)&&row.components.length&&row.components.every(c=>satz(c?.taxRate)!==null)&&new Set(row.components.map(c=>satz(c.taxRate))).size>1)out.mischsatz=true;
    const ps=satz(row?.pfandSatz);
    if(ps!==null)out.pfandSatz=ps;
    else if(row?.pfandMisch===true)out.pfandMisch=true;
    else if(Array.isArray(row?.deposits)){const t=row.deposits.filter(d=>num(d?.price));if(t.length&&t.every(d=>satz(d?.taxRate)!==null)){const m=new Set(t.map(d=>satz(d.taxRate)));if(m.size===1)out.pfandSatz=[...m][0];else out.pfandMisch=true}}
    // 0.5.3 KC-MWST-PAKET: Damit der PC-Manager GENAU wie der Bon rechnet (gemeinsamer MwSt-Kern):
    //  - satzGewichte: Kombi mit verschiedenen Sätzen wird nach den Einzelpreisen der Bestandteile aufgeteilt;
    //  - pfandTeile: gemischtes Pfand je Satz (Cent je Stück);
    //  - Rabatt-Bezug wird in transaction() als Zeilennummer (rabattAuf) gespeichert.
    const gw=Array.isArray(row?.satzGewichte)?row.satzGewichte:Array.isArray(row?.components)&&row.components.length&&row.components.every(c=>satz(c?.taxRate)!==null&&num(c?.price)>0)?(()=>{const m=new Map();row.components.forEach(c=>m.set(satz(c.taxRate),(m.get(satz(c.taxRate))||0)+Math.round(num(c.price)*100)*(num(c.qty)>0?num(c.qty):1)));return[...m.entries()]})():null;
    if(out.taxRate===undefined&&gw&&gw.length>1&&gw.every(x=>Array.isArray(x)&&satz(x[0])!==null&&num(x[1])>0))out.satzGewichte=gw.map(x=>[satz(x[0]),num(x[1])]);
    const pt=Array.isArray(row?.pfandTeile)?row.pfandTeile:out.pfandMisch&&Array.isArray(row?.deposits)?(()=>{const m=new Map();row.deposits.filter(d=>num(d?.price)).forEach(d=>m.set(satz(d.taxRate),(m.get(satz(d.taxRate))||0)+Math.round(num(d.price)*100)));return[...m.entries()]})():null;
    if(pt&&pt.length&&pt.every(x=>Array.isArray(x)&&satz(x[0])!==null&&num(x[1])))out.pfandTeile=pt.map(x=>[satz(x[0]),Math.round(num(x[1]))]);
    if(Number.isInteger(row?.rabattAuf)&&row.rabattAuf>=0)out.rabattAuf=row.rabattAuf;
    // r173 (Prüfung 7): Bon-Rabatt mit Bezug auf mehrere Zeilen (Zeilennummern)
    if(Array.isArray(row?.rabattAufListe)&&row.rabattAufListe.length&&row.rabattAufListe.every(z=>Number.isInteger(z)&&z>=0))out.rabattAufListe=row.rabattAufListe.slice(0,200);
    return out}
  // Rabattzeile -> Zeilennummer der rabattierten Ware (aus key/sourceItemKey des Bons)
  function mitRabattBezug(rows){const items=rows.map(item);rows.forEach((r,i)=>{if(r?.sourceItemKey&&items[i].discountLine&&items[i].rabattAuf===undefined){const z=rows.findIndex(x=>x&&x.key===r.sourceItemKey);if(z>=0)items[i].rabattAuf=z}if(Array.isArray(r?.sourceItemKeys)&&r.sourceItemKeys.length&&items[i].discountLine&&items[i].rabattAuf===undefined&&items[i].rabattAufListe===undefined){const zl=[];rows.forEach((x,z)=>{if(x&&x.key!==undefined&&x.key!==null&&r.sourceItemKeys.map(String).includes(String(x.key)))zl.push(z)});if(zl.length)items[i].rabattAufListe=zl}});return items}
  // 0.5.6 (KC-F-N18, 22.12.2026, Prüfung fünf): Storno-Verweis (originalTransactionId/originalBon), Grund, Kundenkonto und
  // Gutscheinnummer fielen hier weg. Ein Finanzamt-Export aus dem Speicher des PC-Managers hatte dann eine leere references.csv,
  // keinen Grund und keine Gutscheinnummer. Jetzt bleiben sie erhalten – auch im kompakten Speicher (Stelle 13). Nur vorhandene Felder.
  // 0.5.9 (KC-REKLAMATION-BEZUG-AM-BON, r178, Prüfung 9): Bezug einer Reklamation auf die Original-Bons (complaintOfIds/-Bons) bleibt erhalten.
  const BEZUG=[["originalTransactionId",100],["originalBon",40],["reason",200],["accountId",80],["accountName",100],["voucherCode",60],["complaintOfIds",240],["complaintOfBons",80]];
  // 0.5.7 (KC-KASSE-BON-BUILD, r166, PRUEFUNG_FUENF N14): Programmstand der Kasse am Bon bleibt erhalten; im kompakten Speicher als
  // Nummer in der Liste "b" (Stelle 14), damit nicht jeder Bon den langen Text trägt. Bons ohne Angabe bleiben ohne (= unbekannt).
  const buildVon=row=>row?.kasseBuild&&row.kasseBuild!=="unbekannt"?{kasseBuild:text(row.kasseBuild,60)}:{};
  function bezugVon(row){const o={};for(const [k,max] of BEZUG){const v=row?.[k];if(v!==undefined&&v!==null&&v!=="")o[k]=text(v,max)}return o}
  function transaction(row,source={}){
    return{transactionId:text(row?.transactionId||row?.id||`${source.registerId||row?.registerId||"UNKNOWN"}-${row?.bon||row?.bonNumber||row?.time}`,100),bon:text(row?.bon||row?.bonNumber,40),time:row?.time||row?.endTime||row?.startTime,registerId:text(source.registerId||row?.registerId||"UNKNOWN",80),registerName:text(source.registerName||row?.registerName,80),operator:text(row?.operator,80),type:text(row?.type||"sale",30),training:!!row?.training,method:text(row?.method||row?.payment,40),total:num(row?.total??row?.due),items:Array.isArray(row?.items)?mitRabattBezug(row.items):[],...(row?.helperGroup?{helperGroup:text(row.helperGroup,60)}:{}),...(row?.originalType?{originalType:text(row.originalType,30)}:{}),...bezugVon(row),...buildVon(row),...(row?.betraege===true||zahlOderNull(row?.due)!==null&&row?.betraege!==false?{betraege:true}:{})}
  }
  // 0.4.0: ein schon gespeicherter Vorgang OHNE Kassenbetraege (vor 0.4.0 uebernommen) wird durch denselben Vorgang MIT
  // Betraegen ersetzt (gleiche transactionId, nie doppelt) - so rechnet der PC-Manager nach dem naechsten Abholen richtig.
  function merge(existing,incoming,source={}){
    const output=[],index=new Map(),duplicates=[];let updated=0;
    for(const row of [...(existing||[]),...(incoming||[]).map(value=>transaction(value,source))]){
      const clean=row?.items&&row?.transactionId?row:transaction(row,source),key=clean.transactionId||`${clean.registerId}-${clean.bon}-${clean.time}`;
      if(index.has(key)){duplicates.push(key);const at=index.get(key);if((!output[at].betraege&&clean.betraege)||(!output[at].originalType&&clean.originalType&&!(output[at].betraege&&!clean.betraege))){output[at]=clean;updated++}continue}index.set(key,output.length);output.push(clean)
    }
    return{transactions:output,duplicates,added:Math.max(0,output.length-(existing||[]).length),updated}
  }
  // 0.4.0: Bonzeilen fuer die Auswertung. Jede Zeile bekommt "betrag" (zaehlt zum Umsatz) und "anteil"
  // (ware | pfandAus | pfandZurueck | rabatt | gutschein | offen). Das Pfand am Getraenk wird eine eigene Zeile
  // "Pfand ausgegeben", damit es sichtbar ist und Warengruppen/Artikel richtig bleiben. Gutschein-Einloesung ist ein
  // Zahlungsmittel (wie im Tagesabschluss der Kasse: Umsatz = Bonbetrag + Gutschein). Weicht die Summe der Zeilen vom
  // Bonbetrag ab (z. B. schlanker Bon ohne Einzelbetraege), steht der Rest offen als "nicht aufgeschluesselt" da -
  // nie stillschweigend. Vorgaenge ohne Kassenbetraege (alter Speicher) rechnen wie bisher Preis x Menge.
  // 0.5.4 (KC-PFAND-KENNZEICHEN): Pfand erkennt man an der Warengruppe "Pfand", die jede Bonzeile von der Kasse mitbringt.
  // Bisher reichte schon "pfand" oder "Rückgabe" im Namen - ein Artikel "Rückgabe-Becher Kakao" oder ein umbenannter
  // Pfandartikel zählte dann falsch. Der Name gilt nur noch bei sehr alten Zeilen ohne Warengruppe.
  function istPfand(row){
    if(!row)return false;if(row.anteil==="pfandAus"||row.anteil==="pfandZurueck")return true;
    const gruppe=row.category||row.article?.category;
    return gruppe?gruppe==="Pfand":/pfand|r[üu]ckgabe/i.test(String(row.name||""));
  }
  const istPfandZeile=istPfand;
  // 0.5.4 (KC-TAGESGRENZE): Kalendertag eines Vorgangs in deutscher Zeit. Die Kasse speichert die Zeit in UTC
  // ("…T23:30:00.000Z" ist schon 00:30 Uhr am Folgetag). Mit slice(0,10) landeten Verkäufe zwischen 0 und 1 Uhr
  // (Sommer: 2 Uhr) im Vortag.
  let tagFormat=null;
  function tag(value){
    const s=String(value??"");if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
    const d=new Date(s);if(!s||Number.isNaN(d.getTime()))return s.slice(0,10);
    try{tagFormat=tagFormat||new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"});const t=tagFormat.format(d);if(/^\d{4}-\d{2}-\d{2}$/.test(t))return t}catch{}
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }
  // 0.5.10 (KC-GUTSCHEIN-ANGABE-VOLLZAHLUNG, r189, Prüfung 17): Ein ganz mit Gutschein bezahlter Bon (Zahlart "voucher") hat keine
  // Gutscheinzeile - in "davon … mit Gutschein bezahlt" fehlte er. Jetzt trägt dort jede Zeile ihren Betrag als gutscheinBetrag;
  // eine Teilzahlung auf demselben Bon steckt darin schon (Zeilensumme = Bonbetrag + Teilzahlung) und zählt nicht doppelt.
  function bonZeilen(tx){
    const ganz=tx?.method==="voucher"||tx?.payment==="voucher",out=[];let gutschein=0;
    for(const it of Array.isArray(tx?.items)?tx.items:[]){
      const qty=num(it.qty),mitBetrag=zahlOderNull(it.betrag)!==null,voll=mitBetrag?Number(it.betrag):num(it.price)*qty;
      if(it.gutschein){gutschein+=-voll;out.push({...it,betrag:0,gutscheinBetrag:ganz?0:r2(-voll),anteil:"gutschein"});continue}
      const pfand=mitBetrag?r2(num(it.pfand)*qty):0,ware=r2(voll-pfand);
      const original=tx?.type==="reversal"?-ware:ware;
      const anteil=it.discountLine||it.category==="Rabatt"||it.category==="Positionsrabatt"?"rabatt":istPfandZeile(it)?(original<0?"pfandZurueck":"pfandAus"):"ware";
      out.push({...it,betrag:ware,anteil});
      if(pfand)out.push({id:"PFAND-AUSGABE",name:"Pfand ausgegeben",category:"Pfand",qty,price:num(it.pfand),betrag:pfand,anteil:"pfandAus",zuArtikel:it.name,virtuell:true});
    }
    if(tx?.betraege){const ziel=r2(num(tx.total)+gutschein),summe=r2(out.reduce((s,row)=>s+row.betrag,0)),rest=r2(ziel-summe);
      if(Math.abs(rest)>=0.01)out.push({id:"NICHT-AUFGESCHLUESSELT",name:"Bon ohne Einzelbetrag (Pfand/Zusätze)",category:"Nicht aufgeschlüsselt",qty:0,price:0,betrag:rest,anteil:"offen",virtuell:true})}
    if(ganz)for(const row of out)if(row.anteil!=="gutschein")row.gutscheinBetrag=row.betrag;
    return out;
  }
  function zusammensetzung(rows){
    const z={ware:0,pfandAus:0,pfandAusStk:0,pfandZurueck:0,pfandZurueckStk:0,rabatt:0,offen:0,gutschein:0,umsatz:0};
    for(const row of rows||[]){const b=num(row.betrag);
      z.gutschein+=num(row.gutscheinBetrag);if(row.anteil==="gutschein")continue;
      if(row.anteil==="pfandAus"){z.pfandAus+=b;z.pfandAusStk+=num(row.qty)}
      else if(row.anteil==="pfandZurueck"){z.pfandZurueck+=b;z.pfandZurueckStk+=num(row.qty)}
      else if(row.anteil==="rabatt")z.rabatt+=b;else if(row.anteil==="offen")z.offen+=b;else z.ware+=b;
      z.umsatz+=b}
    for(const k of Object.keys(z))z[k]=r2(z[k]);return z;
  }
  function pack(rows){
    const articles=[],articleMap=new Map(),registers=[],registerMap=new Map(),operators=[],operatorMap=new Map(),methods=[],methodMap=new Map(),types=[],typeMap=new Map(),builds=[],buildMap=new Map();
    const dict=(map,list,value)=>{const key=String(value??"");if(!map.has(key)){map.set(key,list.length);list.push(key)}return map.get(key)};
    const articleIndex=row=>{const id=text(row?.id,80),name=text(row?.name,100),key=`${id}\u0000${name}`;if(!articleMap.has(key)){articleMap.set(key,articles.length);articles.push([id,name])}return articleMap.get(key)};
    const packed=(rows||[]).map(raw=>{const row=transaction(raw),bz=Object.keys(bezugVon(row)).length?bezugVon(row):null,kb=row.kasseBuild,registerKey=`${row.registerId}\u0000${row.registerName}`;if(!registerMap.has(registerKey)){registerMap.set(registerKey,registers.length);registers.push([row.registerId,row.registerName])}
      return[row.transactionId,row.bon,row.time,registerMap.get(registerKey),dict(operatorMap,operators,row.operator),dict(typeMap,types,row.type),row.training?1:0,dict(methodMap,methods,row.method),row.total,row.items.map(entry=>{const halb=entry.portionFactor===0.5,steuer=entry.taxRate!==undefined||entry.pfandSatz!==undefined||entry.mischsatz||entry.pfandMisch||entry.satzGewichte||entry.pfandTeile||entry.rabattAuf!==undefined||entry.rabattAufListe!==undefined,extra=entry.betrag!==undefined||entry.pfand||entry.gutschein||entry.discountLine||halb||steuer;const out=entry.category||entry.leih||extra?[articleIndex(entry),entry.qty,entry.price,entry.category||"",entry.leih||0]:[articleIndex(entry),entry.qty,entry.price];if(extra)out.push(entry.betrag??null,entry.pfand||0,(entry.gutschein?1:0)|(entry.discountLine?2:0)|(halb?4:0)|(entry.mischsatz?8:0)|(entry.pfandMisch?16:0));if(steuer)out.push(entry.taxRate??null,entry.pfandSatz??null,entry.satzGewichte||null,entry.pfandTeile||null,entry.rabattAuf??entry.rabattAufListe??null);if(entry.gutscheinNr&&extra){if(!steuer)out.push(null,null,null,null,null);out.push(entry.gutscheinNr)}return out}),...(row.helperGroup||row.betraege||row.originalType||bz||kb?[row.helperGroup||""]:[]),...(row.betraege||row.originalType||bz||kb?[row.betraege?1:0]:[]),...(row.originalType||bz||kb?[row.originalType||""]:[]),...(bz||kb?[bz||0]:[]),...(kb?[dict(buildMap,builds,kb)]:[])];
    });
    return{format:"KC_SALES_COMPACT_V1",a:articles,r:registers,o:operators,m:methods,y:types,...(builds.length?{b:builds}:{}),d:packed};
  }
  function unpack(value){
    if(Array.isArray(value))return value.map(row=>transaction(row));
    if(!value||value.format!=="KC_SALES_COMPACT_V1"||!Array.isArray(value.d))return[];
    return value.d.map(row=>{const register=value.r?.[row[3]]||["",""],items=(row[9]||[]).map(entry=>{const article=value.a?.[entry[0]]||["",""];const out={id:article[0],name:article[1],qty:num(entry[1]),price:num(entry[2])};if(entry[3])out.category=text(entry[3],40);if(entry[4])out.leih=num(entry[4]);if(entry[5]!==undefined&&entry[5]!==null)out.betrag=num(entry[5]);if(entry[6])out.pfand=num(entry[6]);if(entry[7]&1)out.gutschein=true;if(entry[7]&2)out.discountLine=true;if(entry[7]&4)out.portionFactor=0.5;if(entry[7]&8)out.mischsatz=true;if(entry[7]&16)out.pfandMisch=true;if(entry[8]!==undefined&&entry[8]!==null)out.taxRate=num(entry[8]);if(entry[9]!==undefined&&entry[9]!==null)out.pfandSatz=num(entry[9]);if(Array.isArray(entry[10]))out.satzGewichte=entry[10];if(Array.isArray(entry[11]))out.pfandTeile=entry[11];if(Number.isInteger(entry[12]))out.rabattAuf=entry[12];else if(Array.isArray(entry[12])&&entry[12].length)out.rabattAufListe=entry[12];if(typeof entry[13]==="string"&&entry[13])out.gutscheinNr=text(entry[13],40);return out});
      return{transactionId:text(row[0],100),bon:text(row[1],40),time:row[2],registerId:register[0],registerName:register[1],operator:value.o?.[row[4]]||"",type:value.y?.[row[5]]||"sale",training:!!row[6],method:value.m?.[row[7]]||"",total:num(row[8]),items,...(row[10]?{helperGroup:text(row[10],60)}:{}),...(row[12]?{originalType:text(row[12],30)}:{}),...(row[13]&&typeof row[13]==="object"?bezugVon(row[13]):{}),...(Number.isInteger(row[14])?buildVon({kasseBuild:value.b?.[row[14]]}):{}),...(row[11]?{betraege:true}:{})};
    });
  }
  function parseStorage(serialized){if(!serialized)return[];try{return unpack(JSON.parse(serialized))}catch{return[]}}
  function stringifyStorage(rows){return JSON.stringify(pack(rows))}
  const api={VERSION,item,transaction,merge,bonZeilen,zusammensetzung,istPfand,tag,pack,unpack,parseStorage,stringifyStorage};global.KCSalesImportCore=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
  global.KCReleaseManifest?.register?.("salesImportCore",VERSION);
})(typeof window!=="undefined"?window:globalThis);
