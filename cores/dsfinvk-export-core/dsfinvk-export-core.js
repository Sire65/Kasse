/* KC-PCM-DSFINVK (18.12.2026): Export nach DSFinV-K 2.4 (Digitale Schnittstelle der Finanzverwaltung für Kassensysteme).
   Reiner Rechen-Kern ohne Browser, ohne Netz, ohne Speicher. Eingabe: Bons, Trinkgeld, Entnahmen, Tagesabschlüsse,
   Artikelstamm, Unternehmensangaben. Ausgabe: die 20 CSV-Dateien, index.xml, DTD und ein Prüfbericht.

   GRUNDSÄTZE
   1. Es wird nichts erfunden. Was in den Daten fehlt (Steuersatz am Bon, TSE-Signatur, Steuernummer …), steht als
      Befund im Prüfbericht - der Bericht reist als KC_Pruefbericht.txt im Export mit.
   2. Unbekannt ist nie „in Ordnung“: nicht bestimmbarer Steuersatz -> Umsatzsteuerschlüssel 7
      („UmsatzsteuerNichtErmittelbar“) und KEINE_UST_ZUORDNUNG = 1, wie es die DSFinV-K dafür vorsieht.
   3. Spalten, Reihenfolge und Datentypen kommen ausschließlich aus der amtlichen index.xml (dsfinvk-vorgabe-2-4.js).
   4. Jeder Bon gehört zu genau einem Tagesabschluss derselben Kasse. Bons ohne Abschluss werden NICHT exportiert,
      sondern gezählt und gemeldet. */
(function(global){
  "use strict";
  const VERSION="1.6.0",TAXONOMIE="2.4",WAEHRUNG="EUR";
  // 1.5.0 (KC-KASSE-BON-PFLICHTANGABEN, r170): Entnahme „Bank / Tresor“ = GV_TYP Geldtransit, Schlüssel 5 (DSFinV-K 2.4: „hat aus
  //   umsatzsteuerlicher Sicht keine Relevanz“). Alle anderen Gründe bleiben Auszahlung (Steuer je Sachverhalt, Steuerberater).
  //   Neu: vorgangsdaten() = processData nach Anhang I aus derselben Aufbereitung - Signatur und Export nennen dieselben Beträge.
  // 1.4.6 (KC-KASSE-BON-BUILD, r166, PRUEFUNG_FUENF N14): KASSE_SW_VERSION war immer der Programmstand des PC-Managers beim Export.
  //   Jetzt der Stand, mit dem die Bons des Abschlusses gebucht wurden (kasseBuild am Bon). Bons ohne Angabe (vor r166): „unbekannt“.
  //   Mehrere Stände in einem Abschluss (Update am Markttag): alle genannt, gekürzt auf die amtlichen 50 Zeichen.
  function kassenStand(belege){
    const s=[...new Set(belege.filter(b=>b.bonText).map(b=>b.build))];
    if(!s.length)return "unbekannt";
    const lang=s.join(", ");if(lang.length<=50)return lang;
    const kurz=s.map(x=>(/^(\d[\d.]*-r\d+)-/.exec(x)||[])[1]||x),k=kurz.join(", ");
    return k.length<=50?k:`${kurz[0].slice(0,22)} … ${kurz[kurz.length-1].slice(0,22)}`;
  }
  // 1.4.2 (r142, G11f): Prüfbericht „Beleg ohne Abschluss“ nahm den UTC-Tag - ein Beleg zwischen 0 und 1 Uhr (Winter) bzw. 0 und 2 Uhr
  //   (Sommer) fiel in den Vortag und damit aus dem gewählten Zeitraum. Jetzt deutscher Kalendertag wie überall.
  // 1.4.1 (20.12.2026, dritte Prüfung Paket B):
  // - KC-DSFINVK-TRINKGELD: Trinkgeld (TrinkgeldAN, Schlüssel 5 seit 1.3.2) zählte weiter als „Steuersatz unbekannt“ und machte
  //   jeden Export mit Trinkgeld „unvollständig“. Schlüssel 5 ist bekannt - kein Befund mehr.
  // - KC-DSFINVK-PFAND-STORNO: Der Storno einer Pfandrückgabe (+2,00) stand als „Pfand“ (neues Pfand), der Storno eines
  //   Pfand-Verkaufs (−2,00) als „PfandRueckzahlung“. Bei Storno-Bons entscheidet jetzt das Vorzeichen der Originalzeile.
  // 1.4.0 (KC-DSFINVK-WEITERE-SAETZE, 19.12.2026): weitere Sätze der DSFinV-K (Durchschnittssätze 10,7/5,5 %, historisch 16/5 %).
  // Vorher wurde jeder Satz außer 19/7/0 still als „nicht ermittelbar“ (ohne Steuer) geführt.
  const UST={1:[19,"Allgemeiner Steuersatz (§ 12 Abs. 1 UStG)"],2:[7,"Ermäßigter Steuersatz (§ 12 Abs. 2 UStG)"],3:[10.7,"Durchschnittsatz (§ 24 Abs. 1 Nr. 3 UStG)"],4:[5.5,"Durchschnittsatz (§ 24 Abs. 1 Nr. 1 UStG)"],5:[0,"Nicht Steuerbar"],6:[0,"Umsatzsteuerfrei"],7:[0,"UmsatzsteuerNichtErmittelbar"],11:[16,"Historischer allgemeiner Steuersatz (§ 12 Abs. 1 UStG)"],12:[5,"Historischer ermäßigter Steuersatz (§ 12 Abs. 2 UStG)"]};
  const r2=v=>Math.round((Number(v)||0)*100)/100,num=v=>Number(v)||0;
  // 1.3.0 (KC-MWST-PAKET): gemeinsamer MwSt-Kern - Kombi mit verschiedenen Sätzen, gemischtes Pfand und Rabatte auf Ware mit
  // verschiedenen Sätzen werden aufgeteilt wie auf dem Bon (statt „nicht ermittelbar“). Fehlt der Kern, bleibt alles wie in 1.2.
  const MW=()=>global.KCMwstCore||(typeof require==="function"?(()=>{try{return require("../mwst-core/mwst-core.js")}catch(e){return null}})():null);
  const istZahl=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v));
  const zeit=v=>{const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toISOString().replace(/\.\d{3}Z$/,"Z"):""};
  const ms=v=>{const t=Date.parse(v);return Number.isFinite(t)?t:NaN};
  const tagDe=iso=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso||""));return m?`${m[3]}.${m[2]}.${m[1]}`:String(iso||"")};
  const geld=v=>r2(v).toFixed(2).replace(".",",")+" EUR";

  // ---- Amtliche Tabellenbeschreibung lesen ------------------------------------------------------------------------
  function tabellen(indexXml){
    const out=[];
    for(const t of String(indexXml||"").match(/<Table>[\s\S]*?<\/Table>/g)||[]){
      const datei=(/<URL>(.*?)<\/URL>/.exec(t)||[])[1],name=(/<Name>(.*?)<\/Name>/.exec(t)||[])[1],spalten=[];
      for(const c of t.match(/<Variable(?:Column|PrimaryKey)>[\s\S]*?<\/Variable(?:Column|PrimaryKey)>/g)||[]){
        const n=(/<Name>(.*?)<\/Name>/.exec(c)||[])[1];
        if(/<Numeric/.test(c))spalten.push({name:n,typ:"N",stellen:Number((/<Accuracy>(\d+)<\/Accuracy>/.exec(c)||[])[1]||0)});
        else spalten.push({name:n,typ:"A",laenge:Number((/<MaxLength>(\d+)<\/MaxLength>/.exec(c)||[])[1]||0)});
      }
      if(datei&&spalten.length)out.push({datei,name,spalten});
    }
    return out;
  }
  function feld(sp,wert){
    if(sp.typ==="N"){if(!istZahl(wert))return "";return Number(wert).toFixed(sp.stellen).replace(".",",")}
    let s=String(wert??"").replace(/[\r\n\t]+/g," ").trim();if(sp.laenge&&s.length>sp.laenge)s=s.slice(0,sp.laenge);
    return `"${s.replace(/"/g,'""')}"`;
  }
  function csv(tabelle,zeilen){
    const kopf=tabelle.spalten.map(s=>s.name).join(";");
    return [kopf,...zeilen.map(z=>tabelle.spalten.map(s=>feld(s,z[s.name])).join(";"))].join("\r\n")+"\r\n";
  }

  // ---- Steuerschlüssel ------------------------------------------------------------------------------------------------
  // Ein Satz, den die DSFinV-K nicht kennt (z. B. 8 %), bleibt „nicht ermittelbar“ – aber nicht mehr still: er wird gemerkt
  // und erscheint als Fehler in der Prüfung.
  let fremdeSaetze=new Map();
  const SATZ_SCHLUESSEL=new Map([[19,1],[7,2],[10.7,3],[5.5,4],[0,5],[16,11],[5,12]]);
  const schluesselAusSatz=satz=>{const s=Math.round(Number(satz)*100)/100;if(SATZ_SCHLUESSEL.has(s))return SATZ_SCHLUESSEL.get(s);fremdeSaetze.set(s,(fremdeSaetze.get(s)||0)+1);return 7};
  function steuer(brutto,schluessel){
    const satz=(UST[schluessel]||[0])[0],netto=satz?brutto/(1+satz/100):brutto;
    return {brutto,netto,ust:brutto-netto};
  }
  // 1.3.1 (KC-PFAND-KENNZEICHEN): Warengruppe "Pfand" entscheidet; der Name nur bei alten Zeilen ohne Warengruppe
  // (gleiche Regel wie Sales-Import-Core 0.5.4).
  const istPfandName=it=>it?.category?it.category==="Pfand":/pfand|r[üu]ckgabe/i.test(String(it?.name||""));

  // ---- Ein Bon -> Kopf, Positionen, Zahlung ---------------------------------------------------------------------------
  function bonAufbereiten(bon,artikelMap){
    const typ=bon.type||"sale",methode=String(bon.method||bon.payment||"");
    const gekuerzt=!!bon.kcSchlank||!bon.recordHash;
    const pfandImBetrag=bon.depositRule?bon.depositRule!=="manual":true;   /* r173: wie mwst-core – auch „included“ trägt das Pfand im Zeilenbetrag */
    const pos=[],hinweise={stammdaten:0,unbekannt:0,rest:false,gekuerzt};
    const schluesselFuer=it=>{
      const id=String(it.id||"").replace(/^REFUND-/,"");
      // 1.2.0: Steht der Steuersatz am Bon (Kasse ab r122), gilt er - der heutige Artikelstamm wird dann nicht gefragt.
      if(istZahl(it.taxRate))return schluesselAusSatz(Number(it.taxRate));
      // 1.2.2 (KC-STEUERSATZ-PFAND-KOMBI): Kombi mit verschiedenen Sätzen, aus schlankem Bon oder PC-Manager-Speicher - wie beim
      // vollständigen Bon nicht bestimmbar (7), NICHT im heutigen Artikelstamm nachschlagen.
      if(it.mischsatz===true)return 7;
      if(Array.isArray(it.components)&&it.components.length){
        if(it.components.every(c=>istZahl(c.taxRate))){const s=new Set(it.components.map(c=>schluesselAusSatz(Number(c.taxRate))));return s.size===1?[...s][0]:7}
        const s=new Set(it.components.map(c=>{const a=artikelMap.get(String(c.id));return a&&istZahl(a.taxRate)?schluesselAusSatz(Number(a.taxRate)):7}));
        hinweise.stammdaten++;return s.size===1?[...s][0]:7;
      }
      const a=artikelMap.get(id);
      if(!a||!istZahl(a.taxRate))return 7;
      hinweise.stammdaten++;return schluesselAusSatz(Number(a.taxRate));
    };
    // 1.2.0: Pfand folgt dem Steuersatz der Ware. Die Kasse (ab r122) schreibt ihn an jedes Pfandteil der Zeile.
    // 1.2.2: schlanker Bon / PC-Manager-Speicher tragen den Pfandsatz als pfandSatz (bzw. pfandMisch bei verschiedenen Sätzen).
    const pfandAmBon=it=>{if(istZahl(it.pfandSatz))return schluesselAusSatz(Number(it.pfandSatz));if(it.pfandMisch===true)return 7;const t=(Array.isArray(it.deposits)?it.deposits:[]).filter(d=>num(d?.price));if(!t.length||!t.every(d=>istZahl(d.taxRate)))return null;const s=new Set(t.map(d=>schluesselAusSatz(Number(d.taxRate))));return s.size===1?[...s][0]:7};
    const pfandSchluessel=()=>{const a=[...artikelMap.values()].find(x=>x.category==="Pfand"&&istZahl(x.taxRate));if(!a)return 7;hinweise.stammdaten++;return schluesselAusSatz(Number(a.taxRate))};
    const dazu=(o)=>{if(o.schluessel===7&&!o.ohneSteuerbezug)hinweise.unbekannt++;pos.push(o)};
    const waren=[];
    const M=MW(),bonItems=Array.isArray(bon.items)?bon.items:[];
    for(let zeile=0;zeile<bonItems.length;zeile++){const it=bonItems[zeile];
      const qty=num(it.qty),voll=istZahl(it.lineTotal)?Number(it.lineTotal):istZahl(it.betrag)?Number(it.betrag):num(it.price)*qty;
      const basis={artNr:String(it.id||""),text:it.name||"",gruppe:it.category||"",menge:qty};
      if(it.voucherCredit||it.gutschein){dazu({...basis,gv:"MehrzweckgutscheinEinloesung",schluessel:5,brutto:r2(voll),gutscheinNr:it.voucherCredit?.code||it.gutscheinNr||"",menge:1});continue}
      if(it.discountLine||it.category==="Rabatt"||it.category==="Positionsrabatt"){pos.push({...basis,gv:"Rabatt",brutto:r2(voll),menge:1,rabatt:true,zeile,quelle:it.sourceItemKey||null,auf:Number.isInteger(it.rabattAuf)?it.rabattAuf:null,quellen:Array.isArray(it.sourceItemKeys)&&it.sourceItemKeys.length?it.sourceItemKeys.map(String):null,aufListe:Array.isArray(it.rabattAufListe)&&it.rabattAufListe.length?it.rabattAufListe:null});continue}
      const jeStueck=Array.isArray(it.deposits)?it.deposits.reduce((s,d)=>s+num(d?.price),0):num(it.pfand);
      const pfand=pfandImBetrag&&jeStueck&&(istZahl(it.lineTotal)||istZahl(it.betrag))?r2(jeStueck*qty):0,ware=r2(voll-pfand);
      if(istPfandName(it)&&!pfand){const original=typ==="reversal"?-ware:ware;dazu({...basis,gv:original<0?"PfandRueckzahlung":"Pfand",schluessel:schluesselFuer(it),brutto:ware});continue}
      const wt=M&&!istZahl(it.taxRate)?M.wareAnteile(it,Math.round(ware*100)):null;
      if(wt&&wt.size>1&&!wt.has(null)){[...wt.entries()].sort((a,b)=>b[0]-a[0]).forEach(([satz,c])=>{const w={...basis,text:`${it.name||""} (Anteil ${String(satz).replace(".",",")} %)`.trim(),gv:"Umsatz",schluessel:schluesselAusSatz(satz),brutto:r2(c/100),key:it.key||null,zeile};dazu(w);waren.push(w)})}
      else{const w={...basis,gv:"Umsatz",schluessel:schluesselFuer(it),brutto:ware,key:it.key||null,zeile};dazu(w);waren.push(w)}
      if(pfand){
        const pt=M?M.pfandAnteile(it,qty,Math.round(jeStueck*100)):null,pz={artNr:"PFAND",text:`Pfand zu ${it.name||""}`.trim(),gruppe:"Pfand",menge:qty,gv:"Pfand"};
        if(pt&&pt.size>1&&!pt.has(null)&&[...pt.values()].reduce((a,b)=>a+b,0)===Math.round(pfand*100))[...pt.entries()].sort((a,b)=>b[0]-a[0]).forEach(([satz,c])=>dazu({...pz,text:`${pz.text} (${String(satz).replace(".",",")} %)`,schluessel:schluesselAusSatz(satz),brutto:r2(c/100)}));
        else dazu({...pz,schluessel:pfandAmBon(it)??pfandSchluessel(),brutto:pfand});
      }
    }
    // Rabatt: Steuerschlüssel der rabattierten Ware. Betrifft er Ware mit verschiedenen Sätzen, ist er nicht bestimmbar (7).
    // 1.3.0: Betrifft er Ware mit verschiedenen (bekannten) Sätzen, wird er anteilig aufgeteilt - wie auf dem Bon.
    let kernZeilen;
    for(const p of pos.filter(x=>x.rabatt)){
      let ziel=p.auf!==null&&p.auf!==undefined?waren.filter(w=>w.zeile===p.auf):p.quelle?waren.filter(w=>w.key===p.quelle):p.aufListe?waren.filter(w=>p.aufListe.includes(w.zeile)):p.quellen?waren.filter(w=>w.key!==null&&p.quellen.includes(String(w.key))):waren;if(!ziel.length)ziel=waren;   /* r173: Bon-Rabatt nur auf seine Zeilen */
      const s=new Set(ziel.map(w=>w.schluessel));
      // 1.5.3 (r180, elfte Prüfung): die Aufteilung des Rabatts vom MwSt-Kern übernehmen (dieselbe, die Kasse und PC-Manager zeigen).
      // Die eigene Neuverteilung unten konnte bei gleichen Rundungsresten einen Cent anders zwischen 19 % und 7 % legen.
      if(s.size>1&&!s.has(7)&&M&&typeof M.bonCent==="function"){let kern=null;try{if(kernZeilen===undefined)kernZeilen=M.bonCent(bon).zeilen||null;const z=(kernZeilen||[]).find(x=>x.rabatt&&x.index===p.zeile);if(z&&!z.anteile.has(null)){const e=[...z.anteile.entries()].filter(([,c])=>c).map(([satz,c])=>[schluesselAusSatz(satz),c]);if(e.length&&e.every(([k])=>s.has(k))&&e.reduce((a,[,c])=>a+c,0)===Math.round(p.brutto*100))kern=e}}catch(err){kern=null}
        if(kern){const je=new Map();kern.forEach(([k,c])=>je.set(k,(je.get(k)||0)+c));const teile=[...je.entries()].map(([k,c])=>({...p,text:`${p.text} (Anteil ${UST[k]?String(UST[k][0]).replace(".",","):""} %)`,schluessel:k,brutto:r2(c/100)}));pos.splice(pos.indexOf(p),1,...teile);continue}}
      if(s.size>1&&!s.has(7)&&M){const g=new Map();ziel.forEach(w=>g.set(w.schluessel,(g.get(w.schluessel)||0)+Math.abs(Math.round(w.brutto*100))));
        const m=M.verteilen(Math.round(p.brutto*100),[...g.entries()]);
        if(m){const teile=[...m.entries()].filter(([,c])=>c).map(([k,c])=>({...p,text:`${p.text} (Anteil ${UST[k]?String(UST[k][0]).replace(".",","):""} %)`,schluessel:k,brutto:r2(c/100)}));pos.splice(pos.indexOf(p),1,...teile);continue}}
      p.schluessel=s.size===1?[...s][0]:7;if(p.schluessel===7)hinweise.unbekannt++;
    }
    const soll=istZahl(bon.due)?Number(bon.due):num(bon.total);
    let summe=r2(pos.reduce((s,p)=>s+p.brutto,0));
    if(Math.abs(r2(soll-summe))>=0.01){hinweise.rest=true;dazu({artNr:"NICHT-AUFGESCHLUESSELT",text:"Bon ohne Einzelbetrag (Pfand/Zusätze)",gruppe:"Nicht aufgeschlüsselt",menge:1,gv:"Umsatz",schluessel:7,brutto:r2(soll-summe)});summe=r2(soll)}
    // Zahlung
    let bonTyp="Beleg",zahlTyp="Bar",zahlName="Bargeld",zahlBetrag=summe,unbekannteZahlart=null;
    if(typ==="personal"||typ==="helfer"||/^internal-/.test(methode)){bonTyp="AVSachbezug";zahlTyp="Keine";zahlName="";zahlBetrag=0}
    else if(methode==="account-charge"){dazu({artNr:"",text:"Auf Kundenkonto",gruppe:"",menge:1,gv:"Forderungsentstehung",schluessel:5,brutto:r2(-summe),ohneSteuerbezug:true});zahlTyp="Keine";zahlName="";zahlBetrag=0}
    else if(methode==="pfand-spende"){dazu({artNr:"",text:"Pfandspende",gruppe:"",menge:1,gv:"Einzahlung",schluessel:7,brutto:r2(-summe),ohneSteuerbezug:true});zahlTyp="Keine";zahlName="";zahlBetrag=0}
    else if(/^cash|^pfand-trinkgeld$|^bar$|^complaint-refund$/.test(methode)){/* Bar */}
    else if(Math.abs(summe)<0.005){zahlTyp="Keine";zahlName="";zahlBetrag=0}
    // 1.4.5 (r148, PRUEFUNG_FUENF M11): ganz mit Gutschein bezahlt (method voucher) - wie die Teilzahlung eine Zeile
    // MehrzweckgutscheinEinloesung (Schlüssel 5, Gutscheinnummer aus voucherCode), keine Zahlung. Vorher „Unbar“ + ZAHLART-UNBEKANNT.
    else if(methode==="voucher"){dazu({artNr:"",text:"Gutschein-Einlösung",gruppe:"",menge:1,gv:"MehrzweckgutscheinEinloesung",schluessel:5,brutto:r2(-summe),gutscheinNr:String(bon.voucherCode||"")});zahlTyp="Keine";zahlName="";zahlBetrag=0}
    else if(typ==="reversal"&&!methode){/* Storno ohne Angabe: wie Original bar */}
    else {zahlTyp="Unbar";zahlName=methode||"unbekannt";unbekannteZahlart=methode||"(leer)"}
    if(zahlTyp==="Bar"&&Math.abs(zahlBetrag)<0.005){zahlTyp="Keine";zahlName="";zahlBetrag=0}
    const nr=(/(\d+)\D*$/.exec(String(bon.bon||bon.bonNumber||""))||[])[1];
    return {
      id:String(bon.transactionId),nr:nr?Number(nr):null,bonText:String(bon.bon||bon.bonNumber||""),bonTyp,name:typ==="reversal"?"Storno":typ==="refund"?"Reklamation":typ==="personal"?"Personalverbrauch":typ==="helfer"?`Helfer-Verpflegung${bon.helperGroup?" "+bon.helperGroup:""}`:"",
      start:zeit(bon.startTime||bon.time||bon.endTime),ende:zeit(bon.endTime||bon.time),t:ms(bon.endTime||bon.time||bon.startTime),
      registerId:String(bon.registerId||""),build:String(bon.kasseBuild||"").trim()||"unbekannt",bediener:bon.operator||"",kunde:bon.accountName||"",kundeId:bon.accountId||"",
      pos,brutto:r2(pos.reduce((s,p)=>s+p.brutto,0)),zahlTyp,zahlName,zahlBetrag:r2(zahlBetrag),unbekannteZahlart,hinweise,
      // 1.5.2 (KC-REKLAMATION-BEZUG-AM-BON, r178): Bon mit Erstattungen über den Bon verweist in references.csv auf die Original-Bons.
      referenz:bon.originalTransactionId||null,reklamationZu:bon.originalTransactionId?[]:String(bon.complaintOfIds||"").split(",").map(x=>x.trim()).filter(Boolean),notiz:bon.reason||(bon.complaintOfBons?`Reklamation zu Bon ${bon.complaintOfBons}`:"")
    };
  }
  // 1.3.2 (19.12.2026, Betreiber: „Trinkgeld bekommen die Mitglieder“, KC-TRINKGELD-AN): Trinkgeld gehört den Mitgliedern,
  // nicht dem Club – also TrinkgeldAN, Schlüssel 5 „Nicht Steuerbar“ (vorher TrinkgeldAG, Schlüssel 7).
  function belegAusTrinkgeld(t){
    const b=r2(t.amount);
    return {id:String(t.id),nr:null,bonText:"",bonTyp:"Beleg",name:"Trinkgeld",start:zeit(t.time),ende:zeit(t.time),t:ms(t.time),registerId:String(t.registerId||""),bediener:t.operator||"",kunde:"",kundeId:"",
      pos:[{artNr:"",text:"Trinkgeld",gruppe:"",menge:1,gv:"TrinkgeldAN",schluessel:5,brutto:b}],brutto:b,zahlTyp:"Bar",zahlName:"Bargeld",zahlBetrag:b,unbekannteZahlart:null,
      hinweise:{stammdaten:0,unbekannt:0,rest:false,gekuerzt:false},referenz:null,notiz:t.bonNumber?`zu Bon ${t.bonNumber}`:""};
  }
  const GELDTRANSIT_GRUENDE=new Set(["Bank / Tresor"]);
  function belegAusEntnahme(w){
    const transit=GELDTRANSIT_GRUENDE.has(String(w.reason||""));
    const b=r2(-num(w.amount)); // Entnahme = Geld aus der Kasse (negativ); ihr Storno traegt schon das umgekehrte Vorzeichen
    return {id:String(w.withdrawalId),nr:null,bonText:"",bonTyp:"Beleg",name:"Entnahme",start:zeit(w.time),ende:zeit(w.time),t:ms(w.time),registerId:String(w.registerId||""),bediener:w.operator||"",kunde:"",kundeId:"",
      pos:[{artNr:"",text:`Entnahme${w.reason?": "+w.reason:""}`,gruppe:"",menge:1,gv:transit?"Geldtransit":"Auszahlung",schluessel:transit?5:7,brutto:b,ohneSteuerbezug:true}],brutto:b,zahlTyp:"Bar",zahlName:"Bargeld",zahlBetrag:b,unbekannteZahlart:null,
      hinweise:{stammdaten:0,unbekannt:0,rest:false,gekuerzt:false},referenz:null,notiz:w.note||""};
  }

  // 1.6.0 (KC-KASSE-EINZELBUCHUNG, H7, r205): Gutscheinverkauf (Storno negativ) und Wechselgeld-Einlage als eigene Vorgänge. Kein Umsatz.
  // Die steuerliche Einordnung ist nicht bestätigt (Befund EINORDNUNG-OFFEN); die Einlage steht deshalb wie die Entnahme auf Schlüssel 7.
  // BON_ID fasst 40 Zeichen: Längere Kennungen werden gekürzt und mit einer Prüfzahl eindeutig gehalten, nie nur abgeschnitten.
  function kurzeId(v){
    const s=String(v);if(s.length<=40)return s;
    let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
    return s.slice(0,31)+"-"+(h>>>0).toString(16).padStart(8,"0");
  }
  function belegAusEinzel(x,pos,name,notiz){
    const b=r2(x.amount);
    return {id:String(x.id),bonId:kurzeId(x.id),einzel:x.kcArt==="einlage"?"einlage":"gutschein",nr:null,bonText:"",bonTyp:"Beleg",name,start:zeit(x.time),ende:zeit(x.time),t:ms(x.time),registerId:String(x.registerId||""),bediener:"",kunde:"",kundeId:"",
      pos:[{artNr:"",text:name,gruppe:"",menge:b<0?-1:1,brutto:b,...pos}],brutto:b,zahlTyp:"Bar",zahlName:"Bargeld",zahlBetrag:b,unbekannteZahlart:null,
      hinweise:{stammdaten:0,unbekannt:0,rest:false,gekuerzt:false},referenz:null,notiz};
  }
  const belegAusGutschein=g=>belegAusEinzel(g,{gv:"MehrzweckgutscheinKauf",schluessel:5,gutscheinNr:String(g.code||"")},num(g.amount)<0?"Gutschein-Storno":"Gutscheinverkauf",g.code?`Gutschein ${g.code}`:"");
  const belegAusEinlage=w=>belegAusEinzel(w,{gv:w.vorgang==="anfangsbestand"?"Anfangsbestand":"Einzahlung",schluessel:7,ohneSteuerbezug:true},w.vorgang==="anfangsbestand"?"Wechselgeld Anfangsbestand":"Wechselgeld Nachfüllung","");

  // ---- processData der TSE (Anhang I): <Vorgangstyp>^<Brutto 19 %>_<7 %>_<10,7 %>_<5,5 %>_<0 %>^<Zahlungen> ------------
  // null = Zuordnung nicht bestimmbar (Schlüssel 7). Dann wird nichts geraten, der Vorgang geht ohne Vorgangsdaten an den Dienst.
  const STEUER_PLATZ={1:0,11:0,2:1,12:1,3:2,4:3,5:4,6:4};
  function vorgangsdaten(art,satz){
    const vorher=fremdeSaetze;fremdeSaetze=new Map();
    try{
      const b=art==="trinkgeld"?belegAusTrinkgeld(satz):art==="entnahme"?belegAusEntnahme(satz):art==="gutschein"?belegAusGutschein(satz):art==="einlage"?belegAusEinlage(satz):bonAufbereiten(satz,new Map());
      const c=[0,0,0,0,0];
      for(const p of b.pos){const i=STEUER_PLATZ[p.schluessel];if(i===undefined)return null;c[i]+=Math.round(p.brutto*100)}
      const zahl=v=>(v/100).toFixed(2),z=Math.round(b.zahlBetrag*100);
      return `${b.bonTyp}^${c.map(zahl).join("_")}^${z?`${zahl(z)}:${b.zahlTyp}`:""}`;
    }finally{fremdeSaetze=vorher}
  }

  // ---- Gesamter Export ------------------------------------------------------------------------------------------------
  function baue(e={}){
    fremdeSaetze=new Map();
    const vorgabe=e.vorgabe||global.KCDsfinvkVorgabe;if(!vorgabe?.indexXml)throw new Error("Amtliche Vorgabe (index.xml) fehlt");
    const T=new Map(tabellen(vorgabe.indexXml).map(t=>[t.datei,t]));if(T.size!==20)throw new Error("Amtliche Vorgabe unvollständig: "+T.size+" Tabellen");
    const u=e.unternehmen||{},von=e.von||"",bis=e.bis||"",befunde=[];
    const befund=(stufe,code,text,anzahl)=>befunde.push({stufe,code,text,...(anzahl===undefined?{}:{anzahl})});
    const artikelMap=new Map((e.artikel||[]).map(a=>[String(a.id),a]));
    // TSE (1.1.0): Signaturen je Vorgang und Stammdaten je TSE-Seriennummer, wie sie die Kasse meldet (kc-tse-relay.js ab 0.2.0).
    // PRUEFUNG_ACHT T4 (r196): Signaturen aus der Testumgebung gelten nicht als Signatur - der Vorgang bleibt unsigniert, mit eigenem Befund.
    const tseSig=new Map(),tseStamm=new Map();let tseTest=0;
    for(const x of e.tse?.signaturen||[])if(x&&x.transactionId&&x.signatur&&x.tseSeriennummer){if(x.umgebung==="TEST")tseTest++;else tseSig.set(String(x.transactionId),x)}
    for(const x of e.tse?.stamm||[])if(x&&x.tseSeriennummer)tseStamm.set(String(x.tseSeriennummer),x);
    const STAMM_PFLICHT=[["signaturAlgorithmus","Signaturalgorithmus"],["zeitformat","Zeitformat"],["vorgangsdatenKodierung","Kodierung der Vorgangsdaten"],["publicKey","öffentlicher Schlüssel"],["zertifikat","Zertifikat"]];
    const stammLuecken=new Map();let signiert=0,unsigniert=0;
    const kassenFilter=Array.isArray(e.kassen)&&e.kassen.length?new Set(e.kassen.map(String)):null;

    // Abschlüsse je Kasse in zeitlicher Reihenfolge -> Z_NR (fortlaufend je Kasse, vom Export vergeben)
    const alleAbschluesse=(e.abschluesse||[]).filter(c=>c&&c.closingId&&c.registerId&&zeit(c.createdAt));
    const jeKasse=new Map();
    for(const c of [...alleAbschluesse].sort((a,b)=>ms(a.createdAt)-ms(b.createdAt))){
      const liste=jeKasse.get(String(c.registerId))||[];jeKasse.set(String(c.registerId),liste);
      const vorher=liste[liste.length-1];
      // 1.4.3 (r142, Nachprüfung G): ohne Geschäftstag zählt der deutsche Kalendertag der Erstellung, nicht der UTC-Tag.
      liste.push({c,zNr:liste.length+1,kasse:String(c.registerId),erstellt:zeit(c.createdAt),tag:String(c.businessDate||"").slice(0,10)||new Date(ms(c.createdAt)).toLocaleDateString("sv-SE",{timeZone:"Europe/Berlin"}),
        ab:Number.isFinite(ms(c.periodStart))?ms(c.periodStart):vorher?vorher.bisMs:-Infinity,bisMs:Number.isFinite(ms(c.periodEnd))?ms(c.periodEnd):ms(c.createdAt),belege:[]});
    }
    const imZeitraum=tag=>(!von||tag>=von)&&(!bis||tag<=bis);
    const gewaehlt=[];for(const [kasse,liste] of jeKasse)if(!kassenFilter||kassenFilter.has(kasse))for(const a of liste)if(imZeitraum(a.tag))gewaehlt.push(a);
    gewaehlt.sort((a,b)=>a.erstellt<b.erstellt?-1:a.erstellt>b.erstellt?1:a.kasse.localeCompare(b.kasse));

    // Belege aufbereiten und zuordnen
    const gesehen=new Set(),belege=[];let training=0;
    for(const b of e.bons||[]){if(!b||typeof b.transactionId!=="string"||!b.transactionId||!Array.isArray(b.items))continue;if(b.training){training++;continue}if(gesehen.has(b.transactionId))continue;gesehen.add(b.transactionId);belege.push(bonAufbereiten(b,artikelMap))}
    // 19.12.2026 (zweite Prüfung): Auch das zurückgebuchte Trinkgeld eines stornierten Bons (Minus-Betrag) gehört in den Export -
    // vorher fehlte es, und die Barzahlungen des Abschlusses lagen um das Trinkgeld zu hoch.
    for(const t of e.trinkgeld||[]){if(!t||!t.id||t.training||gesehen.has(t.id)||Math.abs(num(t.amount))<0.005)continue;gesehen.add(t.id);belege.push(belegAusTrinkgeld(t))}
    // 1.5.0: Eine Reklamationsauszahlung mit eigenem Rückerstattungs-Bon steht schon als Bon im Export - das Protokoll dazu nicht noch einmal zählen.
    for(const w of e.entnahmen||[]){if(!w||!w.withdrawalId||w.training||gesehen.has(w.withdrawalId)||Math.abs(num(w.amount))<0.005||(w.complaint?.refundTransactionId&&gesehen.has(w.complaint.refundTransactionId)))continue;gesehen.add(w.withdrawalId);belege.push(belegAusEntnahme(w))}
    for(const [liste,machen] of [[e.gutscheine,belegAusGutschein],[e.einlagen,belegAusEinlage]])
      for(const x of liste||[]){if(!x||typeof x.id!=="string"||!x.id||x.training||gesehen.has(x.id)||Math.abs(num(x.amount))<0.005)continue;gesehen.add(x.id);belege.push(machen(x))}
    const ort=new Map();const ohneAbschluss=[];
    for(const b of belege){
      const liste=jeKasse.get(b.registerId)||[],a=liste.find(x=>b.t>x.ab&&b.t<=x.bisMs);
      // 1.6.0: Abschlüsse ohne die Angabe einzelBuchungen (Kasse vor r205) bleiben, wie sie sind: nur als Summe, mit dem Befund dazu.
      if(a&&b.einzel&&!a.c.einzelBuchungen)continue;
      if(a){a.belege.push(b);ort.set(b.id,a)}
      else if(Number.isFinite(b.t)){const tag=new Date(b.t).toLocaleDateString("sv-SE",{timeZone:"Europe/Berlin"});if((!kassenFilter||kassenFilter.has(b.registerId))&&imZeitraum(tag))ohneAbschluss.push(b)}
      else ohneAbschluss.push(b);
    }

    // Zeilen der Dateien
    const Z={};for(const d of T.keys())Z[d]=[];
    const zaehler={belege:0,positionen:0,stammdaten:0,unbekannt:0,rest:0,gekuerzt:0,ohneNr:0,umsatz:0,bar:0},unbekannteZahlarten=new Map(),abschlussInfo=[];
    let nurSummen=0,einzelBelege=0;const einzelAbweichung=[];
    for(const a of gewaehlt){
      const k={Z_KASSE_ID:a.kasse,Z_ERSTELLUNG:a.erstellt,Z_NR:a.zNr};
      a.belege.sort((x,y)=>x.t-y.t||x.id.localeCompare(y.id));
      const tseIds=new Map();
      const gv=new Map(),zahl=new Map(),schluesselBenutzt=new Set([1,2,5,7]);let ohneZuordnung=false,zahlSumme=0,barSumme=0;
      for(const b of a.belege){
        zaehler.belege++;if(b.hinweise.gekuerzt)zaehler.gekuerzt++;if(b.hinweise.rest)zaehler.rest++;zaehler.stammdaten+=b.hinweise.stammdaten;zaehler.unbekannt+=b.hinweise.unbekannt;if(b.nr===null&&b.bonText)zaehler.ohneNr++;
        if(b.unbekannteZahlart)unbekannteZahlarten.set(b.unbekannteZahlart,(unbekannteZahlarten.get(b.unbekannteZahlart)||0)+1);
        const kb={...k,BON_ID:b.bonId||b.id};
        Z["transactions.csv"].push({...kb,BON_NR:b.nr,BON_TYP:b.bonTyp,BON_NAME:b.name,TERMINAL_ID:"",BON_STORNO:"0",BON_START:b.start,BON_ENDE:b.ende,BEDIENER_ID:b.bediener,BEDIENER_NAME:b.bediener,UMS_BRUTTO:b.brutto,KUNDE_NAME:b.kunde,KUNDE_ID:b.kundeId,KUNDE_TYP:b.kunde?"Kunde":"",BON_NOTIZ:b.notiz});
        const jeSchluessel=new Map();
        b.pos.forEach((p,i)=>{
          zaehler.positionen++;schluesselBenutzt.add(p.schluessel);if(p.schluessel===7)ohneZuordnung=true;
          const s=steuer(p.brutto,p.schluessel),zeile=i+1;
          Z["lines.csv"].push({...kb,POS_ZEILE:String(zeile),GUTSCHEIN_NR:p.gutscheinNr||"",ARTIKELTEXT:p.text,POS_TERMINAL_ID:"",GV_TYP:p.gv,GV_NAME:"",INHAUS:"0",P_STORNO:"0",AGENTUR_ID:0,ART_NR:p.artNr,GTIN:"",WARENGR_ID:"",WARENGR:p.gruppe,MENGE:p.menge,FAKTOR:1,EINHEIT:"",STK_BR:p.menge?p.brutto/p.menge:p.brutto});
          Z["lines_vat.csv"].push({...kb,POS_ZEILE:String(zeile),UST_SCHLUESSEL:p.schluessel,POS_BRUTTO:s.brutto,POS_NETTO:s.netto,POS_UST:s.ust});
          const j=jeSchluessel.get(p.schluessel)||{brutto:0,netto:0,ust:0};j.brutto+=s.brutto;j.netto+=s.netto;j.ust+=s.ust;jeSchluessel.set(p.schluessel,j);
          if(b.bonTyp==="Beleg"){const key=`${p.gv}\u0000${p.schluessel}`,g=gv.get(key)||{gv:p.gv,schluessel:p.schluessel,brutto:0,netto:0,ust:0};g.brutto+=s.brutto;g.netto+=s.netto;g.ust+=s.ust;gv.set(key,g)}
        });
        for(const [schluessel,j] of [...jeSchluessel].sort((x,y)=>x[0]-y[0]))Z["transactions_vat.csv"].push({...kb,UST_SCHLUESSEL:schluessel,BON_BRUTTO:j.brutto,BON_NETTO:j.netto,BON_UST:j.ust});
        Z["datapayment.csv"].push({...kb,ZAHLART_TYP:b.zahlTyp,ZAHLART_NAME:b.zahlName,ZAHLWAEH_CODE:WAEHRUNG,ZAHLWAEH_BETRAG:b.zahlBetrag,BASISWAEH_BETRAG:b.zahlBetrag});
        if(b.bonTyp==="Beleg"){const key=`${b.zahlTyp}\u0000${b.zahlName}`;zahl.set(key,{typ:b.zahlTyp,name:b.zahlName,betrag:(zahl.get(key)?.betrag||0)+b.zahlBetrag});zahlSumme+=b.zahlBetrag;if(b.zahlTyp==="Bar")barSumme+=b.zahlBetrag}
        if(b.referenz){const o=ort.get(b.referenz);Z["references.csv"].push({...kb,POS_ZEILE:"",REF_TYP:"Transaktion",REF_NAME:"",REF_DATUM:o?o.erstellt:"",REF_Z_KASSE_ID:o?o.kasse:"",REF_Z_NR:o?o.zNr:null,REF_BON_ID:b.referenz})}
        for(const ref of b.reklamationZu||[]){const o=ort.get(ref);Z["references.csv"].push({...kb,POS_ZEILE:"",REF_TYP:"Transaktion",REF_NAME:"Reklamation",REF_DATUM:o?o.erstellt:"",REF_Z_KASSE_ID:o?o.kasse:"",REF_Z_NR:o?o.zNr:null,REF_BON_ID:ref})}
        const sig=tseSig.get(b.id);
        if(sig){
          signiert++;const serie=String(sig.tseSeriennummer);if(!tseIds.has(serie))tseIds.set(serie,tseIds.size+1);
          Z["transactions_tse.csv"].push({...kb,TSE_ID:tseIds.get(serie),TSE_TANR:sig.transaktionsnummer,TSE_TA_START:sig.startzeit||"",TSE_TA_ENDE:sig.endzeit||"",TSE_TA_VORGANGSART:sig.vorgangsart||"",TSE_TA_SIGZ:sig.signaturzaehler,TSE_TA_SIG:sig.signatur,TSE_TA_FEHLER:"",TSE_VORGANGSDATEN:sig.vorgangsdaten||""});
        }else{
          unsigniert++;
          Z["transactions_tse.csv"].push({...kb,TSE_ID:null,TSE_TANR:null,TSE_TA_START:"",TSE_TA_ENDE:"",TSE_TA_VORGANGSART:"",TSE_TA_SIGZ:null,TSE_TA_SIG:"",TSE_TA_FEHLER:"Keine TSE-Signatur vorhanden",TSE_VORGANGSDATEN:""});
        }
      }
      Z["cashpointclosing.csv"].push({...k,Z_BUCHUNGSTAG:a.tag,TAXONOMIE_VERSION:TAXONOMIE,Z_START_ID:a.belege[0]?.bonId||a.belege[0]?.id||"",Z_ENDE_ID:a.belege[a.belege.length-1]?.bonId||a.belege[a.belege.length-1]?.id||"",NAME:u.name||"",STRASSE:u.strasse||"",PLZ:u.plz||"",ORT:u.ort||"",LAND:u.land||"DEU",STNR:u.steuernummer||"",USTID:u.ustId||"",Z_SE_ZAHLUNGEN:zahlSumme,Z_SE_BARZAHLUNGEN:barSumme});
      Z["location.csv"].push({...k,LOC_NAME:u.standort||u.name||"",LOC_STRASSE:u.strasse||"",LOC_PLZ:u.plz||"",LOC_ORT:u.ort||"",LOC_LAND:u.land||"DEU",LOC_USTID:u.ustId||""});
      Z["cashregister.csv"].push({...k,KASSE_BRAND:e.software?.marke||"KC MarktKasse",KASSE_MODELL:a.c.registerName||a.kasse,KASSE_SERIENNR:a.kasse,KASSE_SW_BRAND:e.software?.marke||"KC MarktKasse",KASSE_SW_VERSION:kassenStand(a.belege),KASSE_BASISWAEH_CODE:WAEHRUNG,KEINE_UST_ZUORDNUNG:ohneZuordnung?"1":"0"});
      for(const [serie,id] of tseIds){
        const st=tseStamm.get(serie)||{},fehlt=STAMM_PFLICHT.filter(([f])=>!st[f]).map(x=>x[1]);if(fehlt.length)stammLuecken.set(serie,fehlt);
        Z["tse.csv"].push({...k,TSE_ID:id,TSE_SERIAL:serie,TSE_SIG_ALGO:st.signaturAlgorithmus||"",TSE_ZEITFORMAT:st.zeitformat||"",TSE_PD_ENCODING:st.vorgangsdatenKodierung||"",TSE_PUBLIC_KEY:st.publicKey||"",TSE_ZERTIFIKAT_I:st.zertifikat||"",TSE_ZERTIFIKAT_II:st.zertifikat2||""});
      }
      for(const s of [...schluesselBenutzt].sort((x,y)=>x-y))Z["vat.csv"].push({...k,UST_SCHLUESSEL:s,UST_SATZ:(UST[s]||[0])[0],UST_BESCHR:(UST[s]||[0,""])[1]});
      for(const g of [...gv.values()].sort((x,y)=>x.gv.localeCompare(y.gv)||x.schluessel-y.schluessel))Z["businesscases.csv"].push({...k,GV_TYP:g.gv,GV_NAME:"",AGENTUR_ID:0,UST_SCHLUESSEL:g.schluessel,Z_UMS_BRUTTO:g.brutto,Z_UMS_NETTO:g.netto,Z_UST:g.ust});
      for(const p of [...zahl.values()].sort((x,y)=>x.typ.localeCompare(y.typ)||x.name.localeCompare(y.name)))Z["payment.csv"].push({...k,ZAHLART_TYP:p.typ,ZAHLART_NAME:p.name,Z_ZAHLART_BETRAG:p.betrag});
      Z["cash_per_currency.csv"].push({...k,ZAHLART_WAEH:WAEHRUNG,ZAHLART_BETRAG_WAEH:barSumme});
      const umsatz=r2([...gv.values()].filter(g=>g.gv==="Umsatz"||g.gv==="Rabatt").reduce((s,g)=>s+g.brutto,0));
      zaehler.umsatz=r2(zaehler.umsatz+umsatz);zaehler.bar=r2(zaehler.bar+barSumme);
      const bons=a.belege.filter(b=>b.bonText).length,gemeldet=istZahl(a.c.transactionCount)?Number(a.c.transactionCount):null;
      const nurSumme=!a.c.einzelBuchungen&&(r2(num(a.c.cashIn))||r2(num(a.c.voucherSalesCash)));if(nurSumme)nurSummen++;
      if(a.c.einzelBuchungen)for(const [art,titel,summe,anzahl] of [["einlage","Wechselgeld-Einlagen",a.c.cashIn,a.c.einzelBuchungen.einlagen],["gutschein","Gutschein-Verkäufe",a.c.voucherSalesCash,a.c.einzelBuchungen.gutscheine]]){
        const l=a.belege.filter(b=>b.einzel===art),da=r2(l.reduce((s,b)=>s+b.brutto,0));einzelBelege+=l.length;
        if(da!==r2(num(summe))||l.length!==num(anzahl))einzelAbweichung.push(`${a.c.registerName||a.kasse} ${tagDe(a.tag)} ${titel} (Abschluss ${num(anzahl)}× / ${geld(summe)}, Export ${l.length}× / ${geld(da)})`);
      }
      abschlussInfo.push({kasse:a.kasse,name:a.c.registerName||a.kasse,zNr:a.zNr,tag:a.tag,erstellt:a.erstellt,belege:a.belege.length,bons,gemeldet,zahlungen:r2(zahlSumme),bar:r2(barSumme),umsatz,einlage:r2(num(a.c.cashIn)),gutscheinVerkauf:r2(num(a.c.voucherSalesCash)),stimmt:gemeldet===null?null:gemeldet===bons});
    }

    // Befunde (Reihenfolge: Fehler zuerst)
    const fehlt=[["name","Name"],["strasse","Straße"],["plz","PLZ"],["ort","Ort"],["steuernummer","Steuernummer"]].filter(([k])=>!String(u[k]||"").trim()).map(x=>x[1]);
    if(!gewaehlt.length)befund("fehler","KEIN-ABSCHLUSS","Im gewählten Zeitraum gibt es keinen Tagesabschluss. Ohne Abschluss kann nichts exportiert werden.");
    if(fehlt.length)befund("fehler","UNTERNEHMEN-UNVOLLSTAENDIG",`Angaben zum Unternehmen fehlen: ${fehlt.join(", ")}. Bitte in den Einstellungen des PC-Managers eintragen.`);
    if(tseTest)befund("fehler","TSE-TEST","Signaturen aus der Testumgebung der TSE. Sie sind nicht gültig und stehen nicht im Export.",tseTest);
    if(unsigniert&&!signiert)befund("fehler","TSE-FEHLT",`Kein Vorgang trägt eine TSE-Signatur (die Kasse wurde ohne TSE betrieben). Die Datei transactions_tse.csv nennt das je Vorgang, tse.csv ist leer.`,unsigniert);
    else if(unsigniert)befund("fehler","TSE-FEHLT",`Vorgänge ohne TSE-Signatur (${signiert} sind signiert). Mögliche Ursachen: TSE war nicht erreichbar, die Signatur ist noch nicht beim PC-Manager angekommen, oder der Vorgang stammt aus der Zeit vor Kassenstand r170 (Storno, Reklamation, Trinkgeld und Entnahme wurden vorher nicht signiert).`,unsigniert);
    for(const [serie,fehlt] of stammLuecken)befund("fehler","TSE-STAMMDATEN-FEHLEN",`TSE ${serie}: in tse.csv fehlen ${fehlt.join(", ")}. Der TSE-Dienst am Mini-PC muss diese Angaben mitliefern.`);
    if(ohneAbschluss.length)befund("fehler","BELEG-OHNE-ABSCHLUSS",`Vorgänge im Zeitraum gehören zu keinem Tagesabschluss und fehlen deshalb im Export (Summe ${geld(ohneAbschluss.reduce((s,b)=>s+b.brutto,0))}). Erst den Tagesabschluss der Kasse machen, dann neu exportieren.`,ohneAbschluss.length);
    if(zaehler.unbekannt)befund("fehler","STEUERSATZ-UNBEKANNT","Positionen ohne bestimmbaren Steuersatz (Artikel nicht im Artikelstamm, Paket oder Rabatt über verschiedene Steuersätze, Bon ohne Einzelbeträge). Sie stehen mit Umsatzsteuerschlüssel 7 „UmsatzsteuerNichtErmittelbar“ im Export.",zaehler.unbekannt);
    for(const [s,n] of fremdeSaetze)befund("fehler","STEUERSATZ-NICHT-IN-DSFINVK",`Steuersatz ${String(s).replace(".",",")} % gibt es in der DSFinV-K nicht. Diese Positionen stehen als „Umsatzsteuer nicht ermittelbar“ in der Datei – Satz im Artikelstamm prüfen.`,n);
    for(const [m,n] of unbekannteZahlarten)befund("fehler","ZAHLART-UNBEKANNT",`Zahlart „${m}“ ist dem Export nicht bekannt und steht als „Unbar“ in der Datei.`,n);
    // 1.4.4 (r144, PRUEFUNG_FUENF H4): dieselbe Bonnummer zweimal bei derselben Kasse (z. B. Ersatz-Tablet vor r144, alte Sicherung
    // zurueckgespielt). Der Export aendert nichts daran - er meldet es, damit es vor der Abgabe geklaert wird.
    {const je=new Map();for(const a of gewaehlt)for(const b of a.belege)if(b.nr!==null&&b.nr!==undefined&&b.nr!==""){const k=a.kasse+"\u0000"+b.nr;const l=je.get(k)||[];l.push(b);je.set(k,l)}
     const doppelt=[...je.values()].filter(l=>l.length>1);
     if(doppelt.length)befund("fehler","BON-NR-DOPPELT",`Bonnummern kommen bei derselben Kasse mehrfach vor: ${doppelt.slice(0,10).map(l=>`${l[0].registerId||"?"} Bon ${l[0].nr} (${l.length}×)`).join("; ")}${doppelt.length>10?" …":""}. Ursache meist ein Ersatz-Tablet oder eine zurückgespielte Sicherung. Vor der Abgabe klären und in der Verfahrensdokumentation erläutern.`,doppelt.length);}
    const abweichend=abschlussInfo.filter(a=>a.stimmt===false);
    if(abweichend.length)befund("fehler","ABSCHLUSS-ANZAHL",`Die Zahl der Bons weicht vom Tagesabschluss ab: ${abweichend.map(a=>`${a.name} ${tagDe(a.tag)} (Abschluss ${a.gemeldet}, Export ${a.bons})`).join("; ")}. Dem PC-Manager fehlen Bons oder er hat zu viele.`,abweichend.length);
    const ungeprueft=abschlussInfo.filter(a=>a.stimmt===null);
    if(ungeprueft.length)befund("warnung","ABSCHLUSS-UNGEPRUEFT","Tagesabschlüsse ohne Angabe der Bon-Anzahl – die Vollständigkeit ist nicht prüfbar.",ungeprueft.length);
    if(zaehler.stammdaten)befund("warnung","STEUERSATZ-AUS-STAMMDATEN","Der Steuersatz steht nicht am Bon. Er wurde aus dem HEUTIGEN Artikelstamm genommen. Wurde ein Steuersatz seit dem Verkauf geändert, ist die Angabe falsch.",zaehler.stammdaten);
    if(zaehler.gekuerzt)befund("warnung","BON-GEKUERZT","Bons liegen nur in gekürzter Fassung vor (ohne eigene Startzeit, gegeben/Rückgeld).",zaehler.gekuerzt);
    if(zaehler.rest)befund("warnung","BON-OHNE-EINZELBETRAG","Bons, deren Positionen nicht die Bonsumme ergeben (Pfand/Zusätze nicht aufgeschlüsselt). Der Rest steht als eigene Position mit Schlüssel 7.",zaehler.rest);
    {const ohne=gewaehlt.reduce((n,a)=>n+a.belege.filter(b=>b.bonText&&b.build==="unbekannt").length,0),mehrere=gewaehlt.filter(a=>new Set(a.belege.filter(b=>b.bonText).map(b=>b.build)).size>1).length;
     if(ohne)befund("warnung","KASSENSTAND-UNBEKANNT","Bons ohne Angabe des Programmstands der Kasse (gebucht vor Stand r166). In cashregister.csv steht dafür „unbekannt“.",ohne);
     if(mehrere)befund("hinweis","KASSENSTAND-MEHRERE","Tagesabschlüsse mit Bons aus mehreren Programmständen (Update während des Markttags). KASSE_SW_VERSION nennt alle.",mehrere);}
    if(einzelAbweichung.length)befund("fehler","EINZELBUCHUNG-ABWEICHUNG",`Einzelne Vorgänge passen nicht zum Tagesabschluss: ${einzelAbweichung.join("; ")}. Die einzelnen Vorgänge liegen nur am Stand-PC – bitte dort exportieren.`,einzelAbweichung.length);
    if(einzelBelege)befund("warnung","EINORDNUNG-OFFEN","Gutschein-Verkäufe (als MehrzweckgutscheinKauf, Schlüssel 5) und Wechselgeld-Einlagen (als Anfangsbestand bzw. Einzahlung, Schlüssel 7) stehen als eigene Vorgänge im Export. Die steuerliche Einordnung ist noch nicht vom Steuerberater bestätigt.",einzelBelege);
    if(nurSummen)befund("warnung","NUR-ALS-SUMME","Wechselgeld-Einlagen und Gutschein-Verkäufe stehen nur als Summe im Tagesabschluss der Kasse, nicht als einzelner Vorgang. Sie fehlen im Export.",nurSummen);
    if(zaehler.ohneNr)befund("warnung","BON-NR","Bons ohne Zahl in der Bon-Nummer (BON_NR bleibt leer).",zaehler.ohneNr);
    if(gewaehlt.length){
      befund("hinweis","Z-NR","Die Nummer des Kassenabschlusses (Z_NR) vergibt der Export: fortlaufend je Kasse in der Reihenfolge der Abschlüsse, die der PC-Manager kennt. Die Kasse selbst führt keine solche Nummer.");
      befund("hinweis","ANNAHMEN","Zuordnung: Personal/Helfer = AVSachbezug · Trinkgeld = TrinkgeldAN (an die Mitglieder, Schlüssel 5) · Entnahme = Auszahlung, „Bank / Tresor“ = Geldtransit · Verkauf auf Kundenkonto = Forderungsentstehung · Gutschein-Einlösung = MehrzweckgutscheinEinloesung · Steuersatz 0 % = Schlüssel 5 „Nicht Steuerbar“. Bitte steuerlich prüfen lassen.");
      befund("hinweis","TRAINING",training?`${training} Übungsbon(s) lagen vor und wurden nicht exportiert.`:"Übungsbons bleiben auf der Kasse und sind nicht im Export (die DSFinV-K sieht dafür AVTraining vor).");
    }
    const fehler=befunde.filter(b=>b.stufe==="fehler").length,warnungen=befunde.filter(b=>b.stufe==="warnung").length;
    const bericht={status:!gewaehlt.length?"leer":fehler?"unvollstaendig":warnungen?"mit-warnungen":"vollstaendig",fehler,warnungen,befunde,abschluesse:abschlussInfo,zahlen:{abschluesse:gewaehlt.length,belege:zaehler.belege,signiert,positionen:zaehler.positionen,umsatz:zaehler.umsatz,bar:zaehler.bar,ohneAbschluss:ohneAbschluss.length},von,bis,quelle:e.quelle||"",exportStand:e.software?.version||"",erstellt:zeit(e.jetzt||new Date().toISOString()),unternehmen:{name:u.name||"",steuernummer:u.steuernummer||""},dsfinvk:TAXONOMIE,kern:VERSION};
    const dateien=[];
    if(gewaehlt.length){
      const lieferant=s=>String(s||"").replace(/[<>&]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]));
      dateien.push({name:"index.xml",text:vorgabe.indexXml.replace("<Name />",`<Name>${lieferant(u.name)}</Name>`).replace("<Location />",`<Location>${lieferant([u.plz,u.ort].filter(Boolean).join(" "))}</Location>`)});
      dateien.push({name:"gdpdu-01-09-2004.dtd",text:vorgabe.dtd});
      for(const [datei,t] of T)dateien.push({name:datei,text:csv(t,Z[datei])});
      dateien.push({name:"KC_Pruefbericht.txt",text:berichtText(bericht)});
    }
    return {dateien,bericht};
  }

  function berichtText(b){
    const L=[],titel={fehler:"FEHLT / FALSCH",warnung:"WARNUNG",hinweis:"HINWEIS"};
    L.push("KC MarktKasse – Prüfbericht zum DSFinV-K-Export","===============================================","");
    L.push(`Erstellt: ${b.erstellt}`,`Zeitraum (Buchungstag): ${tagDe(b.von)||"Anfang"} bis ${tagDe(b.bis)||"Ende"}`,`Unternehmen: ${b.unternehmen.name||"(fehlt)"} · Steuernummer: ${b.unternehmen.steuernummer||"(fehlt)"}`,`Datenquelle: ${b.quelle||"(nicht angegeben)"}`,`Format: DSFinV-K ${b.dsfinvk} · Export-Kern ${b.kern}${b.exportStand?` · PC-Manager beim Export: ${b.exportStand}`:""}`,"");
    L.push(`ERGEBNIS: ${({leer:"KEIN EXPORT – kein Tagesabschluss im Zeitraum",unvollstaendig:"UNVOLLSTÄNDIG – der Export erfüllt die DSFinV-K nicht vollständig (siehe unten)","mit-warnungen":"MIT WARNUNGEN",vollstaendig:"ohne Befund"})[b.status]}`,`${b.fehler} Fehler · ${b.warnungen} Warnung(en)`,"");
    L.push(`Inhalt: ${b.zahlen.abschluesse} Tagesabschlüsse · ${b.zahlen.belege} Vorgänge (${b.zahlen.signiert} mit TSE-Signatur) · ${b.zahlen.positionen} Positionen · Umsatz ${geld(b.zahlen.umsatz)} · Bar ${geld(b.zahlen.bar)}`,"");
    for(const stufe of ["fehler","warnung","hinweis"]){const liste=b.befunde.filter(x=>x.stufe===stufe);if(!liste.length)continue;L.push(titel[stufe],"-".repeat(titel[stufe].length));for(const x of liste)L.push(`[${x.code}]${x.anzahl===undefined?"":" ("+x.anzahl+")"} ${x.text}`);L.push("")}
    L.push("Tagesabschlüsse im Export","-------------------------");
    for(const a of b.abschluesse)L.push(`${a.name} · Z_NR ${a.zNr} · ${tagDe(a.tag)} · ${a.belege} Vorgänge (${a.bons} Bons, Abschluss nennt ${a.gemeldet===null?"keine Zahl":a.gemeldet}${a.stimmt===false?" – ABWEICHUNG":a.stimmt===null?" – nicht prüfbar":""}) · Umsatz ${geld(a.umsatz)} · Zahlungen ${geld(a.zahlungen)} · Bar ${geld(a.bar)}`);
    return L.join("\r\n")+"\r\n";
  }

  // ---- ZIP (ohne Kompression, ohne Fremdbibliothek) -------------------------------------------------------------------
  let crcTabelle=null;
  function crc32(bytes){
    if(!crcTabelle){crcTabelle=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;crcTabelle[n]=c>>>0}}
    let c=0xFFFFFFFF;for(let i=0;i<bytes.length;i++)c=crcTabelle[(c^bytes[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;
  }
  function zip(dateien,jetzt=new Date()){
    const enc=new TextEncoder(),teile=[],zentral=[];let offset=0;
    const zeitWert=((jetzt.getHours()<<11)|(jetzt.getMinutes()<<5)|(jetzt.getSeconds()>>1))&0xFFFF,datumWert=(((jetzt.getFullYear()-1980)<<9)|((jetzt.getMonth()+1)<<5)|jetzt.getDate())&0xFFFF;
    for(const d of dateien){
      const name=enc.encode(d.name),daten=d.bytes||enc.encode(d.text),crc=crc32(daten);
      const kopf=new DataView(new ArrayBuffer(30));kopf.setUint32(0,0x04034b50,true);kopf.setUint16(4,20,true);kopf.setUint16(6,0x0800,true);kopf.setUint16(8,0,true);kopf.setUint16(10,zeitWert,true);kopf.setUint16(12,datumWert,true);kopf.setUint32(14,crc,true);kopf.setUint32(18,daten.length,true);kopf.setUint32(22,daten.length,true);kopf.setUint16(26,name.length,true);kopf.setUint16(28,0,true);
      teile.push(new Uint8Array(kopf.buffer),name,daten);
      const z=new DataView(new ArrayBuffer(46));z.setUint32(0,0x02014b50,true);z.setUint16(4,20,true);z.setUint16(6,20,true);z.setUint16(8,0x0800,true);z.setUint16(10,0,true);z.setUint16(12,zeitWert,true);z.setUint16(14,datumWert,true);z.setUint32(16,crc,true);z.setUint32(20,daten.length,true);z.setUint32(24,daten.length,true);z.setUint16(28,name.length,true);z.setUint32(42,offset,true);
      zentral.push(new Uint8Array(z.buffer),name);offset+=30+name.length+daten.length;
    }
    const zLaenge=zentral.reduce((s,t)=>s+t.length,0),ende=new DataView(new ArrayBuffer(22));ende.setUint32(0,0x06054b50,true);ende.setUint16(8,dateien.length,true);ende.setUint16(10,dateien.length,true);ende.setUint32(12,zLaenge,true);ende.setUint32(16,offset,true);
    const alle=[...teile,...zentral,new Uint8Array(ende.buffer)],out=new Uint8Array(alle.reduce((s,t)=>s+t.length,0));let p=0;for(const t of alle){out.set(t,p);p+=t.length}
    return out;
  }

  const api={VERSION,TAXONOMIE,tabellen,baue,vorgangsdaten,berichtText,zip,crc32};
  global.KCDsfinvkExportCore=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
