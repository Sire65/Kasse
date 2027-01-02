// ERZEUGT von tools/rechner-bauen.cjs aus pos/service-worker.js – NICHT von Hand aendern. Feature RECHNER-001
// Build V0.31.3.6 Repair 16 / Content- und Objektkern
// BEFUND: diese Liste war stehengeblieben. Sie enthielt index.html, app.js, styles.css und
// eine Handvoll Kerne - es fehlten Startpruefung, Layout, Gutscheine, Stechuhr, Meldeweg,
// Ausverkauft und saemtliche Produktbilder. Nachgeladenes landete zwar beim ersten Aufruf
// nachtraeglich im Speicher, aber GARANTIERT offline verfuegbar ist nur, was hier steht.
// Ein frisch eingerichtetes Tablet oder eines nach einem Update konnte am Marktmorgen
// unvollstaendig starten - und das faellt genau dann auf, wenn es zu spaet ist.
//
// Die Liste wird aus dem Programm selbst erzeugt (siehe werkzeuge/offline-liste.py), damit
// sie beim naechsten Update nicht wieder veraltet.
const ASSETS=["../avatar-core/assets/chef/chef_female_neutral_armless_v0257.webp","../avatar-core/assets/chef/chef_male_neutral_armless_v0257.webp","../cores/audio-presentation-core/audio-presentation-core.js","../cores/audit-core/audit-core.js?build=0.3.0","../cores/design-core/design-core-presentation.css","../cores/design-core/design-core-presentation.js","../cores/display-matrix-module/display-matrix-module.js","../cores/event-simulation-core/event-simulation-core.js","../cores/health-core/health-core.js","../cores/message-core/message-core.js","../cores/mwst-core/mwst-core.js?build=1.0.2","../cores/mobile-presentation-exchange-core/mobile-presentation-exchange-core.js","../cores/navigation-core/navigation-core.js","../cores/notification-core/notification-core.js","../cores/pos-ui-profile-core/pos-ui-profile-core.js","../cores/presentation-tuv-core/presentation-tuv-core.css","../cores/presentation-tuv-core/presentation-tuv-core.js","../cores/product-info-core/product-info-core.js","../cores/property-core/property-core.js","../cores/recipe-calculation-core/recipe-calculation-core.js","../cores/runtime-stability-core/runtime-stability-core.js","../cores/sales-import-core/sales-import-core.js","../cores/sales-inventory-analysis-core/sales-inventory-analysis-core.js","../cores/security-core/crypto-secure-sync.js","../cores/security-core/security-core.js","../cores/selection-core/selection-core.js","../cores/smart-layout-core/smart-layout-core.js","../cores/sound-core/sound-core.js","../cores/table-core/table-core.js","../cores/time-clock-core/time-clock-core.js","../cores/time-clock-core/time-clock-core.js?build=0.2.0","../cores/weather-core/weather-core.js","../exchange-core-v31/exchange-filter.js","../pc-manager/vendor/qrcode-generator.js","../shared/event-program-exchange-core-v010.js","../shared/kc-allergene.js?build=0.1.0","../shared/kc-artikelnummern-core.js?build=1.0.2","../shared/kc-bargeld-statistik.css","../shared/kc-bargeld-statistik.js","../shared/kc-cash-measure-settings.js?build=1.0.0","../shared/kc-closing-count-ui.css?build=1.1.0","../shared/kc-closing-count-ui.js?build=1.2.0","../shared/kc-haendlerausweis.js?build=1.0.0","../shared/kc-krypto.js?build=1.1.0","../shared/kc-qr.js?build=0.1.0","../shared/kc-wechselgeld-nummer.js?build=1.0.0","../shared/kc-tastaturlayout.js?build=1.0.0","../shared/kc-wm2026-programm.js?build=2026-11-25-flyer","../shared/runtime-flags.js","../shared/time-clock-duty-roster-adapter-v010.js","./","../pos/../shared/kc-happyhour.js?build=0.1.0","../pos/../shared/kc-oberflaechen-format.js?build=0.1.0","../pos/../shared/kc-security-card.js?build=0.1.0","../pos/kc-abschluss-schnell.js?build=1.0.2","../pos/kc-abschluss-markttag.js?build=1.0.0","../pos/assets/amaretto_auth.webp","../pos/assets/amaretto_flasche_11-09.webp","../pos/assets/apfelpunsch_apfel_oben_11-09.webp","../pos/assets/apfelpunsch_auth.webp","../pos/assets/becher_auth.jpg","../pos/assets/bratwurst.webp","../pos/assets/brezel.webp","../pos/assets/cappuccino.webp","../pos/assets/cola.webp","../pos/assets/currywurst.webp","../pos/assets/divers.svg","../pos/assets/eierlikoerpunsch_auth.webp","../pos/assets/erbsensuppe.webp","../pos/assets/fanta.webp","../pos/assets/feuerzange_placeholder.svg","../pos/assets/feuerzange_version_3.webp","../pos/assets/feuerzangenbowle_auth.webp","../pos/assets/feuerzangenbowle_gewuerze_11-09.webp","../pos/assets/feuerzangenpfand_version_3.webp","../pos/assets/feuerzangerueckgabe_version_3.webp","../pos/assets/glas_feuerzangerueckgabe_version_3.webp","../pos/assets/gluehwein_rot.webp","../pos/assets/gluehwein_rot_11-09.webp","../pos/assets/gluehwein_rot_auth.webp","../pos/assets/gluehwein_weiss.webp","../pos/assets/gluehwein_weiss_auth.webp","../pos/assets/gruenkohl_auth.webp","../pos/assets/gruenkohl_mettwurst_auth.webp","../pos/assets/hering_kartoffeln_auth.webp","../pos/assets/kaffee.webp","../pos/assets/kakao.webp","../pos/assets/kartoffelcreme_auth.webp","../pos/assets/kc-emoji-ersatz.woff2","../pos/assets/kc-kochmuetze-schwarz.webp","../pos/assets/kinderpunsch.webp","../pos/assets/klein/amaretto_version_3.webp","../pos/assets/klein/apfelpunsch_version_3.webp","../pos/assets/klein/creme_kartoffeln_version_3.webp","../pos/assets/klein/eierpunsch_version_3.webp","../pos/assets/klein/feuerzangenbowle_version_3.webp","../pos/assets/klein/gluehwein_version_3.webp","../pos/assets/klein/gluehwein_weiss_version_3.webp","../pos/assets/klein/gruenkohl_version_3.webp","../pos/assets/klein/gruenkohl_wurst_version_3.webp","../pos/assets/klein/hering_kartoffeln_version_3.webp","../pos/assets/klein/mettwurst_version_3.webp","../pos/assets/klein/pfand_aufschlag_version_3.webp","../pos/assets/klein/pfandrueckgabe_version_3.webp","../pos/assets/klein/roter_feger_version_3.webp","../pos/assets/klein/rum_version_3.webp","../pos/assets/klein/sauerkraut_version_3.webp","../pos/assets/klein/sauerkraut_wurst_version_3.webp","../pos/assets/kochmuetze-weiss.png","../pos/assets/logo.webp","../pos/assets/mettwurst_auth.webp","../pos/assets/muenze_0.01.webp","../pos/assets/muenze_0.02.webp","../pos/assets/muenze_0.05.webp","../pos/assets/muenze_0.1.webp","../pos/assets/muenze_0.2.webp","../pos/assets/muenze_0.5.webp","../pos/assets/muenze_1.webp","../pos/assets/muenze_2.webp","../pos/assets/pfand_bundle_placeholder.svg","../pos/assets/pfand_glas_feuerzange_version_3.webp","../pos/assets/pfandglas_auth.webp","../pos/assets/pommes.webp","../pos/assets/roter_feger.webp","../pos/assets/roter_feger_kirschen_11-09.webp","../pos/assets/rum_flasche_11-09.webp","../pos/assets/sauerkraut_auth.webp","../pos/assets/sauerkraut_mettwurst_auth.webp","../pos/assets/schein_10.jpg","../pos/assets/schein_100.jpg","../pos/assets/schein_20.jpg","../pos/assets/schein_200.jpg","../pos/assets/schein_5.jpg","../pos/assets/schein_50.jpg","../pos/assets/schokolade.webp","../pos/assets/wasser.webp","../pos/assets/wertmarke.svg","../pos/cores/adaptive-layout-core/adaptive-layout-core.js","../pos/event-program-display.css","../pos/event-program-display.css?build=0.4.0","../pos/event-program-display.js?build=0.4.0","../pos/icons/kasse-192.png","../pos/icons/kasse-512.png","../pos/images-v3.css","../pos/images-v3.css?build=7","../pos/images-v3.js?build=4-alt","./index.html","../pos/kc-altbrowser.js?build=1.1.0","../pos/kc-ameisenrahmen.css","../pos/kc-ameisenrahmen.css?build=1.1.1","../pos/kc-ameisenrahmen.js?build=1.1.0","../pos/kc-ausverkauft.js?build=1.0.8","../pos/kc-bedienung-farbig.js?build=0.2.1","../pos/kc-persoenlich.js?build=1.0.0","../pos/kc-kassenprotokoll.js?build=1.0.0","../pos/kc-dienstplan-kasse.css","../pos/kc-dienstplan-kasse.css?build=0.3.0","../pos/kc-dienstplan-kasse.js?build=0.5.0","../pos/kc-wer-ist-da.js?build=0.1.0","../pos/kc-wer-ist-da.css?build=0.1.0","../pos/kc-bildschirm-reinigen.js?build=1.1.0","../pos/kc-mengenfenster.js?build=1.8.1","../pos/kc-kopf-klein.js?build=1.0.1","../pos/kc-akku-warnung.js?build=1.0.0","../pos/kc-dialog-schliessen.js?build=1.0.0","../pos/kc-abschluss-pruefung.js?build=1.1.1","../pos/kc-happyhour-pos.js?build=0.1.0","../pos/kc-hash-chain.js?build=0.2.0","../pos/kc-kopfzeile.js?build=0.3.1","../pos/kc-layout-neu.js?build=0.1.5","../pos/kc-legacy-fallback.css","../pos/kc-legacy-fallback.css?build=1.0.1","../pos/kc-meldeweg.js?build=0.1.1","../pos/kc-oberflaechen-anwenden.css","../pos/kc-oberflaechen-anwenden.js?build=0.9.30","../pos/kc-oberflaechen-pos.js?build=0.1.0","../pos/kc-pin-lock.js?build=0.2.3","../pos/kc-programm-version.js?build=1.3.0","../pos/kc-update-atomar.js?build=1.2.0","../pos/kc-scanner-status.js?build=1.3.0","../pos/kc-schulung.js?build=0.1.5","../pos/kc-schulungsvideos.js?build=0.3.1","../pos/kc-security-card-pos.js?build=0.1.1","../pos/kc-spiegel-modus.js?build=1.0.0","../pos/kc-stand-meldungen.js?build=1.1.1","../pos/kc-startup-check.js?build=0.2.0","../pos/kc-sync-connection.js?build=0.3.2","../pos/kc-sync-live-event.js?build=0.9.7","../pos/kc-haenger-messung.js?build=1.2.0","../pos/kc-sync-master-data.js?build=1.2.4","../pos/kc-sync-remote-command.js?build=1.8.6","../pos/kc-sync-status-leds.css","../pos/kc-sync-status-leds.js?build=0.2.2","../pos/kc-team-praesenz.css","../pos/kc-team-praesenz.js?build=0.1.3","../pos/kc-zahl-zoom.js?build=0.2.0","../pos/kc-korb-zoom.js?build=1.1.0","../pos/kc-artikel-suche.js?build=1.1.0","../pos/kc-fertigmachen.js?build=1.3.0","./manifest.webmanifest","../pos/pos-ui-profile-consumer.css","../pos/pos-ui-profile-consumer.js?build=0.1.0","../pos/sounds/kassenton.mp3","../pos/styles.css","../pos/time-clock-pos.css","../pos/time-clock-pos.css?build=5","../pos/time-clock-pos.js?build=stempel-v11","../pos/training-demo-bridge.js?build=0.30.1","./version-manifest.json","../pos/kc-ansicht-umschalter.js?build=0.1.2","../pos/kc-schulungsvideos-inhalt.js?build=0.4.1","../pos/app.js?build=0.31.3.6-r209-standanzeige","../pos/kc-abschluss-erinnerung.js?build=1.5.0","../pos/kc-abschluss-erinnerung.css?build=1.4.0","../pos/kc-korb-zoom.css?build=1.1.0","../pos/kc-oberflaechen-anwenden.css?build=0.9.30","../pos/styles.css?build=0.31.3.6-r209-standanzeige","./rechner-speichersperre.js?build=ecd7c0dd46","./rechner-umsatzspeicher.js?build=e5c078420d","./rechner-modus.js?build=88f74e8bf5","./rechner.css?build=4fa4a3bb93"];
// 22.09.2026 (Betreiber-Wunsch): der Speichername wurde bisher von Hand als Datum/Kuerzel
// eingetragen - ein leicht vergessbarer Schritt, und genau das Vergessen war schon einmal der
// Grund, warum ein Tablet den alten Stand zeigte. Jetzt wird er automatisch aus dem Inhalt der
// ASSETS-Liste berechnet: AENDERT sich hier (neue Datei, geloeschte Datei, geaenderte
// ?build=-Kennung), aendert sich automatisch auch der Speichername - ohne dass irgendwer daran
// denken muss. Reine, einfache Pruefsumme (kein Sicherheitszweck), genuegt fuer diesen Zweck.
function kcAssetsPruefsumme(liste){let h=5381;const s=liste.join("|");for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(36);}
const CACHE="kc-rechner-"+kcAssetsPruefsumme(ASSETS);
// Einzeln ablegen statt addAll: addAll bricht beim ersten Fehlschlag komplett ab - eine
// einzige umbenannte Datei haette sonst zur Folge, dass GAR NICHTS offline verfuegbar ist.
self.addEventListener("install",e=>e.waitUntil((async()=>{
  // KC-UPDATE-DOPPELT (r195): Welche Speicher gab es schon, bevor dieser Stand lud? Nur die räumt "activate" später weg. Ein noch neuerer
  // Stand, der inzwischen lädt, steht nicht auf der Liste und behält seinen Speicher (UPDATE_UMSCHALTEN_URSACHE.md).
  const aeltere=(await caches.keys()).filter(k=>k.startsWith(CACHE.slice(0,CACHE.lastIndexOf("-")+1))&&k!==CACHE);
  const c=await caches.open(CACHE);
  // Der Merkzettel darf das Update nie verhindern: Ohne ihn räumt "activate" wie früher auf.
  try{await c.put(KC_AELTERE,new Response(JSON.stringify(aeltere)))}catch(err){console.warn("Merkzettel der alten Speicher",err)}
  const fehlend=[];
  await Promise.all(ASSETS.map(async(pfad)=>{try{await c.add(new Request(pfad,{cache:"reload"}))}catch(err){fehlend.push(pfad)}}));
  if(fehlend.length){
    console.warn("Offline-Speicher: "+fehlend.length+" Datei(en) nicht ablegbar",fehlend.slice(0,10));
    // KC-KASSE-UPDATE-GANZ (19.12.2026): Ein UPDATE gilt nur, wenn ALLE Dateien angekommen sind. Fehlt etwas
    // (wackliges Stand-WLAN), bleibt der bisherige, vollstaendige Stand aktiv und der halbe neue Speicher wird
    // verworfen - sonst loescht "activate" den alten Speicher und die Kasse startet ohne Netz unvollstaendig.
    // Beim naechsten Oeffnen der Kasse wird das Update von selbst erneut versucht.
    // Nur bei der ERSTEN Einrichtung (kein frueherer Speicher) wird wie bisher mit dem gearbeitet, was da ist.
    const vorsatz=CACHE.slice(0,CACHE.lastIndexOf("-")+1);
    const frueher=(await caches.keys()).filter(k=>k.startsWith(vorsatz)&&k!==CACHE);
    if(frueher.length){await caches.delete(CACHE);throw new Error("Update unvollstaendig: "+fehlend.length+" Datei(en) fehlen - bisheriger Stand bleibt aktiv");}
  }
  // KC-KASSE-UPDATE-ATOMAR (r176, 23.12.2026, Regel 16): erst alles laden, dann in EINEM Schritt umschalten. Bis hier ist alles
  // geladen. Läuft noch eine Kasse mit dem alten Stand, wird NICHT sofort übernommen: der alte Speicher bleibt, bis die Kasse in
  // der Ruhepause um das Umschalten bittet (Nachricht KC_UMSCHALTEN, siehe kc-update-atomar.js) und gleich danach neu lädt.
  if(await kcSofortUmschalten())await self.skipWaiting();
})()));
const KC_AELTERE="./__kc-aeltere-speicher";
async function kcAeltereLoeschen(){
  const vorsatz=CACHE.slice(0,CACHE.lastIndexOf("-")+1),c=await caches.open(CACHE);let liste=null;
  try{const r=await c.match(KC_AELTERE);if(r)liste=await r.json()}catch(err){}
  // Ohne Liste wie früher alle anderen weg. Lädt oder wartet kein neuerer Stand, ebenso (auch Reste abgebrochener Updates).
  const da=await caches.keys();   // erst die Namen, dann nachsehen: ein Speicher eines neueren Standes heißt auch, dass dieser Stand gemeldet ist
  const neuererDa=!!(self.registration.installing||self.registration.waiting);
  await Promise.all(da.filter(k=>k.startsWith(vorsatz)&&k!==CACHE&&(!Array.isArray(liste)||!neuererDa||liste.includes(k))).map(k=>caches.delete(k)));
  try{await c.delete(KC_AELTERE)}catch(err){}
}
const KC_ATOMAR_MARKE="kc-update-atomar.js";
// KC-KASSE-FENSTER-PARKEN (r201): Auf kasse-offen.html läuft keine Kasse – so ein Fenster zählt nicht mit und hält kein Update auf.
async function kcFenster(){return (await self.clients.matchAll({type:"window",includeUncontrolled:true})).filter(c=>c.url.startsWith(self.registration.scope)&&!/\/kasse-offen\.html(\?|#|$)/.test(c.url));}
// Sofort übernehmen nur, wenn dabei kein Mischstand entstehen kann: erste Einrichtung oder keine Kasse offen. Dritter Fall, einmalig:
// der laufende Stand ist älter als r176 und kennt das Umschalten nicht (Kennzeichen fehlt im alten Speicher) – dann wie früher.
async function kcSofortUmschalten(){
  if(!self.registration.active)return true;
  if(!(await kcFenster()).length)return true;
  const vorsatz=CACHE.slice(0,CACHE.lastIndexOf("-")+1);
  for(const k of (await caches.keys()).filter(n=>n.startsWith(vorsatz)&&n!==CACHE)){
    if((await (await caches.open(k)).keys()).some(r=>r.url.includes(KC_ATOMAR_MARKE)))return false;
  }
  return true;
}
// Umschalten auf Bitte der Kasse. Bei mehreren offenen Fenstern derselben Kasse erst, wenn jedes in der letzten Minute gebeten hat.
const kcBereit=new Map();
// KC-UPDATE-ALLE-FENSTER (r200): Eine Anfrage aus irgendeinem Fenster startet den alten Service-Worker neu, während der Browser ihn beendet –
// dann kommt der Wechsel erst nach fünf Minuten. Deshalb hält vor dem Umschalten jedes andere Fenster seine Anfragen kurz an und bestätigt.
// Antwortet eines nicht (alter Stand, eingeschlafen), wird nach KC_ANHALTEN_MS trotzdem umgeschaltet.
const KC_ANHALTEN_MS=1000;
async function kcAlleAnhalten(ausser){
  await Promise.all((await kcFenster()).filter(c=>c.id!==ausser).map(c=>new Promise(fertig=>{
    const t=setTimeout(fertig,KC_ANHALTEN_MS);
    try{const k=new MessageChannel();k.port1.onmessage=()=>{clearTimeout(t);fertig()};c.postMessage({type:"KC_ANHALTEN"},[k.port2])}catch(err){clearTimeout(t);fertig()}
  })));
}
self.addEventListener("message",e=>{
  const d=e.data||{};if(d.type!=="KC_UMSCHALTEN")return;
  e.waitUntil((async()=>{
    const antwort=o=>{try{((e.ports&&e.ports[0])||e.source).postMessage({type:"KC_UMSCHALTEN_ANTWORT",...o})}catch(err){}};
    if(self.registration.waiting==null||self.registration.installing){antwort({ok:false,grund:"kein-wartendes-update"});return}
    const jetzt=Date.now();if(e.source&&e.source.id)kcBereit.set(e.source.id,jetzt);
    const offen=(await kcFenster()).filter(c=>!(jetzt-(kcBereit.get(c.id)||0)<60000)).length;
    if(offen){antwort({ok:false,grund:"anderes-fenster",offen});return}
    antwort({ok:true});
    await kcAlleAnhalten(e.source&&e.source.id);
    await self.skipWaiting();
  })());
});
// A1: Altlasten im aktuellen Speicher entfernen (gespeicherte Datenantworten, gestapelte Vorlagen-Kopien) - nie Programmdateien.
function kcAltlastenEntfernen(){return caches.open(CACHE).then(c=>c.keys().then(reqs=>Promise.all(reqs.filter(r=>{const u=new URL(r.url);return kcNurNetz(u)||(kcVorlagen(u)&&u.search);}).map(r=>c.delete(r))))).catch(()=>{});}
self.addEventListener("activate",e=>e.waitUntil(kcAeltereLoeschen().then(kcAltlastenEntfernen).then(()=>self.clients.claim())));
// KC-SW-DATEN-FRISCH (13.12.2026, Prüfbericht Kassenverkehr A1): Datenantworten gehören nicht in den Programmspeicher.
//  - /kc-kassen-start/* (Programmversion, Stand-Meldungen) geht immer direkt ans Netz und wird nie abgelegt. Vorher kam nach
//    dem ersten Abruf immer dieselbe gespeicherte Antwort - ein Update am Kassen-PC wurde so nicht bemerkt, eine erledigte
//    Meldung blieb stehen. Ohne Netz scheitert die Abfrage wie jede andere; die Kasse fängt das ab (kein Neuladen, nichts angezeigt).
//  - kc-oberflaechen-vorlagen.json wird mit ?build=<Zeit> geholt und lag deshalb bei JEDEM Start als neue Kopie im Speicher
//    (je ~108 KB, ohne Ende). Jetzt: zuerst aus dem Netz, EINE Kopie unter festem Namen; ohne Netz diese Kopie.
function kcNurNetz(url){return url.pathname.startsWith("/kc-kassen-start/");}
function kcVorlagen(url){return url.pathname.endsWith("/kc-oberflaechen-vorlagen.json");}
function kcVorlagenSchluessel(url){return new Request(url.origin+url.pathname);}
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;
  const url=new URL(e.request.url);
  if(kcNurNetz(url))return;
  if(kcVorlagen(url)){
    e.respondWith(fetch(e.request).then(resp=>{
      if(resp&&resp.status===200&&resp.type==="basic"){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(kcVorlagenSchluessel(url),copy));}
      return resp;
    }).catch(()=>caches.match(kcVorlagenSchluessel(url)).then(alt=>alt||Response.error())));
    return;
  }
  // ignoreSearch als Rueckfall NUR OHNE NETZ: nach einem Update aendert sich nur die Versionsangabe
  // hinter dem Dateinamen (?build=...). Offline wird dann die vorhandene Fassung genommen, statt
  // die Datei als "unbekannt" zu melden.
  // 02.10.2026 (iPad-Befund: Muenzen der Entnahme untereinander): Vorher griff dieser Rueckfall auch MIT
  // Netz - fehlte die neue Fassung im Speicher, kam stillschweigend die ALTE Datei, waehrend andere
  // Dateien schon neu waren (Mischstand aus alter Stildatei und neuem Programm). Jetzt wird bei
  // fehlender genauer Fassung zuerst aus dem Netz geladen; die alte Fassung nur, wenn das scheitert.
  e.respondWith(caches.match(e.request).then(cached=>cached||fetch(e.request).then(resp=>{
    if(!resp||resp.status!==200||resp.type!=="basic")return resp;
    const copy=resp.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return resp;
  }).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(alt=>alt||(e.request.mode==="navigate"?caches.match("./index.html"):Response.error())))));
});
