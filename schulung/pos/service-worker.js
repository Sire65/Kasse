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
const ASSETS=["../../avatar-core/assets/chef/chef_female_neutral_armless_v0257.webp", "../../avatar-core/assets/chef/chef_male_neutral_armless_v0257.webp", "../cores/audio-presentation-core/audio-presentation-core.js", "../cores/audit-core/audit-core.js?build=0.3.0", "../cores/design-core/design-core-presentation.css", "../cores/design-core/design-core-presentation.js", "../cores/display-matrix-module/display-matrix-module.js", "../cores/event-simulation-core/event-simulation-core.js", "../cores/health-core/health-core.js", "../cores/message-core/message-core.js", "../cores/dsfinvk-export-core/dsfinvk-export-core.js?build=1.6.0", "../cores/mwst-core/mwst-core.js?build=1.0.2", "../cores/mobile-presentation-exchange-core/mobile-presentation-exchange-core.js", "../cores/navigation-core/navigation-core.js", "../cores/notification-core/notification-core.js", "../cores/pos-ui-profile-core/pos-ui-profile-core.js", "../cores/presentation-tuv-core/presentation-tuv-core.css", "../cores/presentation-tuv-core/presentation-tuv-core.js", "../cores/product-info-core/product-info-core.js", "../cores/property-core/property-core.js", "../cores/recipe-calculation-core/recipe-calculation-core.js", "../cores/runtime-stability-core/runtime-stability-core.js", "../cores/sales-import-core/sales-import-core.js", "../cores/sales-inventory-analysis-core/sales-inventory-analysis-core.js", "../cores/security-core/crypto-secure-sync.js", "../cores/security-core/security-core.js", "../cores/selection-core/selection-core.js", "../cores/smart-layout-core/smart-layout-core.js", "../cores/sound-core/sound-core.js", "../cores/table-core/table-core.js", "../cores/time-clock-core/time-clock-core.js", "../cores/time-clock-core/time-clock-core.js?build=0.2.0", "../cores/weather-core/weather-core.js", "../exchange-core-v31/exchange-filter.js", "../pc-manager/vendor/qrcode-generator.js", "../shared/event-program-exchange-core-v010.js", "../shared/kc-allergene.js?build=0.1.0", "../shared/kc-artikelnummern-core.js?build=1.0.2", "../shared/kc-bargeld-statistik.css", "../shared/kc-bargeld-statistik.js", "../shared/kc-cash-measure-settings.js?build=1.0.0", "../shared/kc-closing-count-ui.css?build=1.1.0", "../shared/kc-closing-count-ui.js?build=1.2.0", "../shared/kc-haendlerausweis.js?build=1.0.0", "../shared/kc-krypto.js?build=1.1.0", "../shared/kc-qr.js?build=0.1.0", "../shared/kc-wechselgeld-nummer.js?build=1.0.0", "../shared/kc-tastaturlayout.js?build=1.0.0", "../shared/kc-wm2026-programm.js?build=2026-11-25-flyer", "../shared/runtime-flags.js", "../shared/time-clock-duty-roster-adapter-v010.js", "./", "./../shared/kc-happyhour.js?build=0.1.0", "./../shared/kc-oberflaechen-format.js?build=0.1.0", "./../shared/kc-security-card.js?build=0.1.0", "./kc-abschluss-schnell.js?build=1.0.2", "./kc-abschluss-markttag.js?build=1.0.0", "./assets/amaretto_auth.webp", "./assets/amaretto_flasche_11-09.webp", "./assets/apfelpunsch_apfel_oben_11-09.webp", "./assets/apfelpunsch_auth.webp", "./assets/becher_auth.jpg", "./assets/bratwurst.webp", "./assets/brezel.webp", "./assets/cappuccino.webp", "./assets/cola.webp", "./assets/currywurst.webp", "./assets/divers.svg", "./assets/eierlikoerpunsch_auth.webp", "./assets/erbsensuppe.webp", "./assets/fanta.webp", "./assets/feuerzange_placeholder.svg", "./assets/feuerzange_version_3.webp", "./assets/feuerzangenbowle_auth.webp", "./assets/feuerzangenbowle_gewuerze_11-09.webp", "./assets/feuerzangenpfand_version_3.webp", "./assets/feuerzangerueckgabe_version_3.webp", "./assets/glas_feuerzangerueckgabe_version_3.webp", "./assets/gluehwein_rot.webp", "./assets/gluehwein_rot_11-09.webp", "./assets/gluehwein_rot_auth.webp", "./assets/gluehwein_weiss.webp", "./assets/gluehwein_weiss_auth.webp", "./assets/gruenkohl_auth.webp", "./assets/gruenkohl_mettwurst_auth.webp", "./assets/hering_kartoffeln_auth.webp", "./assets/kaffee.webp", "./assets/kakao.webp", "./assets/kartoffelcreme_auth.webp", "./assets/kc-emoji-ersatz.woff2", "./assets/kc-kochmuetze-schwarz.webp", "./assets/kinderpunsch.webp", "./assets/klein/amaretto_version_3.webp", "./assets/klein/apfelpunsch_version_3.webp", "./assets/klein/creme_kartoffeln_version_3.webp", "./assets/klein/eierpunsch_version_3.webp", "./assets/klein/feuerzangenbowle_version_3.webp", "./assets/klein/gluehwein_version_3.webp", "./assets/klein/gluehwein_weiss_version_3.webp", "./assets/klein/gruenkohl_version_3.webp", "./assets/klein/gruenkohl_wurst_version_3.webp", "./assets/klein/hering_kartoffeln_version_3.webp", "./assets/klein/mettwurst_version_3.webp", "./assets/klein/pfand_aufschlag_version_3.webp", "./assets/klein/pfandrueckgabe_version_3.webp", "./assets/klein/roter_feger_version_3.webp", "./assets/klein/rum_version_3.webp", "./assets/klein/sauerkraut_version_3.webp", "./assets/klein/sauerkraut_wurst_version_3.webp", "./assets/kochmuetze-weiss.png", "./assets/logo.webp", "./assets/mettwurst_auth.webp", "./assets/muenze_0.01.webp", "./assets/muenze_0.02.webp", "./assets/muenze_0.05.webp", "./assets/muenze_0.1.webp", "./assets/muenze_0.2.webp", "./assets/muenze_0.5.webp", "./assets/muenze_1.webp", "./assets/muenze_2.webp", "./assets/pfand_bundle_placeholder.svg", "./assets/pfand_glas_feuerzange_version_3.webp", "./assets/pfandglas_auth.webp", "./assets/pommes.webp", "./assets/roter_feger.webp", "./assets/roter_feger_kirschen_11-09.webp", "./assets/rum_flasche_11-09.webp", "./assets/sauerkraut_auth.webp", "./assets/sauerkraut_mettwurst_auth.webp", "./assets/schein_10.jpg", "./assets/schein_100.jpg", "./assets/schein_20.jpg", "./assets/schein_200.jpg", "./assets/schein_5.jpg", "./assets/schein_50.jpg", "./assets/schokolade.webp", "./assets/wasser.webp", "./assets/wertmarke.svg", "./cores/adaptive-layout-core/adaptive-layout-core.js", "./event-program-display.css", "./event-program-display.css?build=0.4.0", "./event-program-display.js?build=0.4.0", "./icons/kasse-schulung-192.png", "./icons/kasse-schulung-512.png", "./images-v3.css", "./images-v3.css?build=7", "./images-v3.js?build=4-alt", "./index.html", "./kasse-offen.html?build=1.0.0", "./kc-altbrowser.js?build=1.1.0", "./kc-ameisenrahmen.css", "./kc-ameisenrahmen.css?build=1.1.1", "./kc-ameisenrahmen.js?build=1.1.0", "./kc-ausverkauft.js?build=1.0.8", "./kc-bedienung-farbig.js?build=0.2.1", "./kc-persoenlich.js?build=1.0.0", "./kc-kassenprotokoll.js?build=1.0.0", "./kc-audit-senden.js?build=1.0.0", "./kc-dienstplan-kasse.css", "./kc-dienstplan-kasse.css?build=0.3.0", "./kc-dienstplan-kasse.js?build=0.5.0", "./kc-wer-ist-da.js?build=0.1.0", "./kc-wer-ist-da.css?build=0.1.0", "./kc-erfassung-getrennt.js?build=0.5.1", "./kc-bildschirm-reinigen.js?build=1.1.0", "./kc-mengenfenster.js?build=1.8.1", "./kc-kopf-klein.js?build=1.0.1", "./kc-bon-zeile.js?build=1.1.0", "./kc-akku-warnung.js?build=1.0.0", "./kc-dialog-schliessen.js?build=1.0.0", "./kc-finance-transfer-kasse.js?build=1.3.4", "./kc-abschluss-pruefung.js?build=1.1.1", "./kc-abschluss-fern.js?build=1.1.2", "./kc-kassen-nachricht.js?build=1.1.0", "./kc-kamera-scan.js?build=1.1.0", "./kc-kasse-fenster.js?build=1.3.0", "./vendor/jsQR.js?build=1.4.0", "./kc-gutschein.js?build=0.4.0", "./kc-einzelbuchung.js?build=1.0.0", "./kc-happyhour-pos.js?build=0.1.0", "./kc-hash-chain.js?build=0.2.0", "./kc-kopfzeile.js?build=0.3.1", "./kc-layout-neu.js?build=0.1.5", "./kc-legacy-fallback.css", "./kc-legacy-fallback.css?build=1.0.1", "./kc-meldeweg.js?build=0.1.1", "./kc-oberflaechen-anwenden.css", "./kc-oberflaechen-anwenden.js?build=0.9.30", "./kc-oberflaechen-pos.js?build=0.1.0", "./kc-pin-lock.js?build=0.2.2", "./kc-programm-version.js?build=1.3.0", "./kc-update-atomar.js?build=1.2.0", "./kc-reklamation-fremd.js?build=0.1.0", "./kc-reklamation.js?build=0.5.0", "./kc-scanner-status.js?build=1.3.0", "./kc-schulung.js?build=0.1.5", "./kc-schulungsvideos.js?build=0.3.1", "./kc-security-card-pos.js?build=0.1.1", "./kc-spiegel-modus.js?build=1.0.0", "./kc-stand-meldungen.js?build=1.1.1", "./kc-schulung-sperre-config.js?build=1.0.1", "./kc-schulung-sperre.js?build=1.0.0", "./schulung-gesperrt.html", "./kc-startup-check.js?build=0.2.0", "./kc-sync-cash-transfer.js?build=1.1.4", "./kc-sync-connection.js?build=0.3.2", "./kc-sync-live-event.js?build=0.9.7", "./kc-haenger-messung.js?build=1.2.0", "./kc-sync-master-data.js?build=1.2.4", "./kc-sync-remote-command.js?build=1.8.6", "./kc-sync-status-leds.css", "./kc-sync-status-leds.js?build=0.2.2", "./kc-team-praesenz.css", "./kc-team-praesenz.js?build=0.1.3", "./kc-transaction-store.js?build=0.3.2", "./kc-tse-relay.js?build=0.6.0", "./kc-verkaufskurve.css", "./kc-verkaufskurve.css?build=1.1.0", "./kc-verkaufskurve.js?build=1.1.0", "./kc-vorfuehrdaten.js?build=0.1.1", "./kc-zahl-zoom.js?build=0.2.0", "./kc-korb-zoom.js?build=1.1.0", "./kc-artikel-suche.js?build=1.1.0", "./kc-bon-retten.js?build=1.1.0", "./kc-fertigmachen.js?build=1.3.0", "./manifest.webmanifest", "./pos-ui-profile-consumer.css", "./pos-ui-profile-consumer.js?build=0.1.0", "./sounds/kassenton.mp3", "./styles.css", "./time-clock-pos.css", "./time-clock-pos.css?build=5", "./time-clock-pos.js?build=stempel-v11", "./training-demo-bridge.js?build=0.30.1", "./version-manifest.json", "./kc-ansicht-umschalter.js?build=0.1.2", "./kc-schulungsvideos-inhalt.js?build=0.4.1", "./app.js?build=0.31.3.6-r208-suche-direkt", "./kc-abschluss-erinnerung.js?build=1.5.0", "./kc-abschluss-erinnerung.css?build=1.4.0", "./kc-korb-zoom.css?build=1.1.0", "./kc-oberflaechen-anwenden.css?build=0.9.30", "./styles.css?build=0.31.3.6-r208-suche-direkt"];
// 22.09.2026 (Betreiber-Wunsch): der Speichername wurde bisher von Hand als Datum/Kuerzel
// eingetragen - ein leicht vergessbarer Schritt, und genau das Vergessen war schon einmal der
// Grund, warum ein Tablet den alten Stand zeigte. Jetzt wird er automatisch aus dem Inhalt der
// ASSETS-Liste berechnet: AENDERT sich hier (neue Datei, geloeschte Datei, geaenderte
// ?build=-Kennung), aendert sich automatisch auch der Speichername - ohne dass irgendwer daran
// denken muss. Reine, einfache Pruefsumme (kein Sicherheitszweck), genuegt fuer diesen Zweck.
function kcAssetsPruefsumme(liste){let h=5381;const s=liste.join("|");for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(36);}
const CACHE="kc-schulung-"+kcAssetsPruefsumme(ASSETS);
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
