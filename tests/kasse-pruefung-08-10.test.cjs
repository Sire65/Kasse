// 08.10.2026 Gesamtpruefung der Kasse (Betreiber: "Check nochmals die komplette Kasse"): behobene Geldfehler.
// Jeder Fall wurde vorher im Browser nachgestellt und nach der Korrektur erneut durchgespielt (Kasse und Schulung).
const fs = require('fs'), assert = require('assert');
for (const pfad of ['pos/app.js', 'schulung/pos/app.js']) {
  const s = fs.readFileSync(pfad, 'utf8');
  // Reklamation "Auszahlung": Geld geht ueber die Minus-Zeile im Bon raus, das Protokoll darf es nicht nochmal abziehen (vorher 7,00 statt 3,50 €)
  assert(s.includes('amount:0,amountCents:0,erstattungImBon:+betrag.toFixed(2),reason:"Reklamation"'), pfad + ': Reklamation zieht Bargeld doppelt ab');
  // Personal/Helfer: Bon mit Gutschein-Zeile vorher sperren; bricht der Abschluss ab, kommt das Pfand zurueck
  assert(s.includes('if(gutscheinZeile(item)){if(!namen.includes(item.name))namen.push(item.name);return}'), pfad + ': Personal mit Gutschein nicht gesperrt');
  assert(s.includes('function internPfandZurueck(){') && (s.match(/\.then\(r=>\{if\(!r\)internPfandZurueck\(\)\}\)/g) || []).length === 2, pfad + ': Pfand wird bei Abbruch nicht zurueckgegeben');
  // Konto: Doppeltipp darf nicht abstuerzen
  assert(/const rec=await completeSale\("account-charge",\{silent:true\}\);\r?\n  if\(!rec\)return;/.test(s), pfad + ': Konto-Doppeltipp ungeschuetzt');
  // Storno: Gutschein-Anteil gegenbuchen und Guthaben zurueck; Storno von Personal/Helfer senkt den Umsatz nicht
  assert(s.includes('rec.voucherPayments=original.voucherPayments.map(v=>({code:v.code,amount:-Math.abs(Number(v.amount||0))}))'), pfad + ': Storno ohne Gutschein-Gegenbuchung');
  // r142 (G1/G4): Gutschrift wiederholbar (id) und ohne die schon gutgeschriebenen Teilzahlungen; Nachprüfung: mit der Kasse des Originals
  assert(s.includes('G.gutschreibenFuerBon(ob,{bon:rec.bon,id:rec.transactionId,registerId:original.registerId||"",ohne:original.voucherPayments||[]})'), pfad + ': Storno einer Gutschein-Vollzahlung gibt Guthaben nicht zurueck');
  assert(s.includes('&&t.originalType!=="personal"&&t.originalType!=="helfer"'), pfad + ': Storno Personal/Helfer verfaelscht Umsatz');
}
for (const pfad of ['pos/kc-gutschein.js', 'schulung/pos/kc-gutschein.js']) {
  const s = fs.readFileSync(pfad, 'utf8');
  assert(s.includes("if (!beleg) { if (knopf) knopf.disabled = false; return; }"), pfad + ': Abbuchung ohne gespeicherten Bon');
  assert(s.includes('if (beleg.training)'), pfad + ': Training verbraucht Guthaben');
  assert(s.includes('function gutschreiben(code, betrag, angaben)') && s.includes('function gutschreibenFuerBon(bon, angaben)'), pfad + ': Gutschrift fehlt');
}
console.log('kasse-pruefung-08-10: ok');
// Speicherschicht (nachgestellt: verschluesselte Bons + Neustart -> naechster Verkauf loeschte den ganzen Bestand)
for (const pfad of ['pos/kc-transaction-store.js', 'schulung/pos/kc-transaction-store.js']) {
  const s = fs.readFileSync(pfad, 'utf8');
  const f = s.slice(s.indexOf('async function performReplaceAll'), s.indexOf('const writeQueues'));
  assert(!f.includes('store.clear()'), pfad + ': Speichern loescht wieder den ganzen Bestand');
  assert(f.includes('if (loeschen)') && f.includes('!zu.has(k)'), pfad + ': Loeschen nur ausdruecklich und nie gesperrte Zeilen');
  assert(s.includes('if (roh?.transactionId) zu.add(roh.transactionId);'), pfad + ': unlesbare Zeile bricht das Laden ab');
  assert(s.includes('if (neuesterAuftrag.get(storeName) !== nummer && optionen?.verbindlich !== true) return undefined;'), pfad + ': Rueckstau wird nicht zusammengefasst');
}
for (const pfad of ['pos/kc-security-card-pos.js', 'schulung/pos/kc-security-card-pos.js']) {
  const s = fs.readFileSync(pfad, 'utf8');
  assert(s.includes("aktuelleAusgabe = Number(localStorage.getItem(AUSGABE_KEY) || 0) || null;"), pfad + ': Ausgabenummer nach Neuladen fehlt');
  assert((s.match(/nachladen\(\);/g) || []).length === 2, pfad + ': gesperrte Bons werden nach Freigabe nicht nachgeladen');
}
for (const pfad of ['pos/app.js', 'schulung/pos/app.js']) {
  const s = fs.readFileSync(pfad, 'utf8');
  // r144 (PRUEFUNG_FUENF H8): ersetzt weiterhin mit Löschen, jetzt verbindlich und abgewartet (kcSpeichern statt saveTransactions)
  assert(s.includes('await T.replaceAll(training?T.STORE_TRAINING:T.STORE_SALES,rows,{loeschen:true,verbindlich:true})') && s.includes('await kcSpeichern("Verkäufe",b.transactions||[],false);'), pfad + ': Backup ersetzt nicht mehr');
  assert(s.includes('let _autoFavMerker='), pfad + ': Auto-Favoriten werden wieder bei jedem Tipp neu gezaehlt');
  for (const d of ['pos/index.html', 'pos/service-worker.js']) assert(fs.readFileSync(pfad.replace('app.js', d.split('/')[1]), 'utf8').includes('kc-transaction-store.js?build=0.3.1'), pfad + ': Build Speicher fehlt');
}
console.log('kasse-pruefung-08-10 (Speicher): ok');
// Zweite Runde (Betreiber: "nur Abstuerze, falsche Berechnungen, Fehlbedienung") - jeweils im Browser durchgespielt
for (const pfad of ['pos/app.js', 'schulung/pos/app.js']) {
  const s = fs.readFileSync(pfad, 'utf8');
  assert(s.includes('unbar=method==="account-charge"||method==="voucher",given=(type==="personal"||type==="helfer"||unbar)?0:'), pfad + ': Konto-/Gutscheinbon zeigt Gegeben/Rueckgeld');
  assert(s.includes('const sicher=(f,was)=>{try{f()}catch(err)') && s.includes('bonNummerNachtrag=!kcNachtragSchritt("Bonnummer",()=>saveMaster())'), pfad + ': Schritte nach dem Speichern ungesichert');   // r140 E3: Bonnummer weiter gesichert, jetzt mit sichtbarer Meldung und Nachtrag
  assert(s.includes('return askConfirm("Pfand als Spende buchen?"'), pfad + ': PERSONAL bucht Spende ohne Rueckfrage');
  assert(s.includes('expectedCash:+(cashIn+cashSales+cashTipsDrawer-cashOut+voucherSalesCash).toFixed(2)'), pfad + ': Gutscheinverkauf fehlt im Kassenbestand');
  assert(s.includes('["Mit Gutschein bezahlt",money(s.voucherRedeemed||0)]'), pfad + ': X-Bericht ohne Gutschein');
}
for (const pfad of ['pos/kc-gutschein.js', 'schulung/pos/kc-gutschein.js']) assert(fs.readFileSync(pfad, 'utf8').includes('new Date(jetzt.getFullYear() + GUELTIG_JAHRE, 11, 31, 23, 59, 59)'), pfad + ': Gueltigkeit nicht bis Jahresende');
for (const pfad of ['pos/time-clock-pos.js', 'schulung/pos/time-clock-pos.js']) assert(fs.readFileSync(pfad, 'utf8').includes('Math.round(new Date(vorschlag).getTime() / (MINUTENSCHRITT * 60000))'), pfad + ': Minutenrad ohne Stundenuebertrag');
for (const pfad of ['pos/kc-oberflaechen-anwenden.js', 'schulung/pos/kc-oberflaechen-anwenden.js']) assert(fs.readFileSync(pfad, 'utf8').includes('else if (proz(geparkt) > 0) st.discount = Object.assign({}, geparkt, {keys: schluessel(geparkt, e.cart)});'), pfad + ': Rabatt geht beim Anhaengen verloren');
for (const pfad of ['pos/kc-sync-live-event.js', 'schulung/pos/kc-sync-live-event.js']) assert(fs.readFileSync(pfad, 'utf8').includes('function meldeLuecke(text)'), pfad + ': Nachmelde-Luecke still');
console.log('kasse-pruefung-08-10 (Runde 2): ok');
