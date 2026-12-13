(function () {
 'use strict';
 // KC-STAND-STEMPEL-ANZEIGE (09.12.2026): Text aus dem Status des Manager-Dienstes. Zeigt den Übertragungsweg
 // (Stand-Zugang des Mini-PCs oder angemeldetes Fenster), den letzten bestätigten Abgleich und wie lange die älteste
 // Buchung schon offen ist. Fehlt eine Angabe (älterer Manager-Dienst), wird nichts behauptet (Regel 11).
 const TC_OFFEN_WARN_MIN=10;
 function tcUhr(iso){try{return new Date(iso).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'});}catch(_){return '';}}
 function tcStatusText(data,signed,jetzt){
  const teile=[];let warn=!!(data.pending||data.error);
  const offenMin=data.oldestPendingAt?Math.floor((jetzt-Date.parse(data.oldestPendingAt))/60000):null;
  if(!data.pending)teile.push('Alle hier gespeicherten Buchungen sind zentral bestätigt.');
  else if(offenMin!==null&&offenMin>=TC_OFFEN_WARN_MIN)teile.push('⚠️ '+data.pending+' Buchung(en) lokal gesichert, die älteste seit '+offenMin+' Min. noch nicht zentral bestätigt.');
  else teile.push(data.pending+' Buchung(en) lokal gesichert. Zentrale Übertragung steht noch aus.');
  // KC-STEMPEL-WAECHTER (13.12.2026): hängt der Übertrag, steht das zuerst und nie als OK da (Regel 11)
  if(data.haengt){warn=true;teile.unshift('❌ Übertragung ins Stempelbuch hängt'+(data.lastAttemptAt?' – letzter Versuch '+tcUhr(data.lastAttemptAt):' – noch kein Versuch')+'. Wird automatisch neu angestoßen; hilft das nicht nach 5 Minuten: schwarzes Fenster schließen und „KC Kasse starten“ neu öffnen.');}
  else if(data.lastHangAt&&jetzt-Date.parse(data.lastHangAt)<30*60000)teile.push('ℹ️ Um '+tcUhr(data.lastHangAt)+' hing die Übertragung kurz und wurde automatisch neu angestoßen.');
  if(data.error)teile.push(data.error);
  if(data.standWeg==='aktiv')teile.push('Übertragung: Mini-PC mit Stand-Zugang (ohne Anmeldung)'+(data.lastOkWeg==='stand'&&data.lastOkAt?' ✓ zuletzt '+tcUhr(data.lastOkAt):'')+'.');
  else if(data.standWeg==='pausiert')teile.push('Übertragung über den Stand-Zugang pausiert (Datenbank kennt ihn noch nicht) – es gilt die Anmeldung im PC-Manager.');
  else if(data.lastOkAt)teile.push('Zuletzt bestätigt '+tcUhr(data.lastOkAt)+(data.lastOkWeg==='fenster'?' (über die Anmeldung im PC-Manager)':'')+'.');
  // Anmeldung nur verlangen, wenn kein Stand-Zugang da ist – sonst überträgt der Mini-PC selbst
  if(!signed&&data.pending&&data.standWeg!=='aktiv')teile.push('Bitte oben rechts bei Supabase anmelden.');
  return {text:teile.join(' '),warn};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={tcStatusText,TC_OFFEN_WARN_MIN};
 if(typeof document==='undefined')return;
 let busy = false;
 async function refresh() {
  const panel = document.querySelector('[data-view-panel="timeclock"]');
  if (!panel || busy) return;
  let status = document.getElementById('tcCloudStatus');
  if (!status) {
   status = document.createElement('p'); status.id='tcCloudStatus'; status.setAttribute('role','status');
   panel.querySelector('.page-head')?.after(status);
  }
  let retry=document.getElementById('tcCloudRetry');
  if(!retry){retry=document.createElement('button');retry.id='tcCloudRetry';retry.type='button';retry.textContent='Jetzt prüfen';retry.style.minHeight='44px';retry.onclick=refresh;status.after(retry);}
  busy = true;retry.disabled=true;
  status.textContent='Buchungen werden abgeglichen …';
  try {
   const sb=window.KCSupabase;
   const token=sb?.holeZugriffsToken?.();
   const signed=!!token && !!sb?.konfig?.publishableKey;
   const response = await fetch('http://127.0.0.1:47392/zeiterfassung/'+(signed?'cloud-senden':'cloud-status'), signed ? {
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({publishableKey:sb.konfig.publishableKey}),signal:AbortSignal.timeout(60000),cache:'no-store'
   } : {signal:AbortSignal.timeout(5000),cache:'no-store'});
   const data = await response.json();
   if (!response.ok && !Number.isInteger(data.pending))throw Error('Zentraler Abgleich derzeit nicht bestätigt.');
   if (!Number.isInteger(data.pending)) throw Error('Status fehlt');
   const t=tcStatusText(data,signed,Date.now());
   status.textContent = t.text;
   status.className = t.warn ? 'tc-pos-message warn' : 'tc-pos-message';
  } catch (_) {
   status.textContent='Zentrale Übertragung derzeit nicht prüfbar. Bitte Manager-Dienst, Verbindung und Supabase-Anmeldung prüfen.';
   status.className='tc-pos-message warn';
  } finally { busy=false;retry.disabled=false; }
 }
 document.addEventListener('click', e=>{if(e.target.closest('[data-view="timeclock"]'))setTimeout(refresh,100)});
 // KC-KASSE-SPARSAM (18.11.2026): der volle Abgleich (Supabase) nur, wenn die Zeiterfassung offen
 // und das Fenster sichtbar ist oder Buchungen offen sind; sonst höchstens alle 5 Minuten
 // (gemeinsamer Anmeldestand). Die Nachfrage „offen?“ geht nur an den Manager-Dienst auf diesem PC.
 let zuletztVoll=0,zuletztOffen=0;
 function sichtbar(){const p=document.querySelector('[data-view-panel="timeclock"]');return !!p&&!document.hidden&&(p.classList.contains('active')||(!p.hidden&&p.offsetParent!==null));}
 // KC-STAND-LEITUNG (19.11.2026): steht die direkte Leitung, holt nur das Signal „stempel“ den gemeinsamen Anmeldestand
 // (neue Buchung irgendwo im Verein); dann auch bei offener Seite kein 30-s-Abgleich mehr – Sicherheitsabfrage alle 5 Minuten.
 const leitungSteht=()=>{try{return !!window.KCDirekteLeitungManager?.steht?.();}catch(_){return false;}};
 function signal(){if(Date.now()-zuletztVoll<5000)return;zuletztVoll=Date.now();return refresh();}
 async function takt(){
  if((sichtbar()&&!leitungSteht())||Date.now()-zuletztVoll>=300000){zuletztVoll=Date.now();return refresh();}
  try{
   const r=await fetch('http://127.0.0.1:47392/zeiterfassung/cloud-status',{signal:AbortSignal.timeout(5000),cache:'no-store'});
   const d=r.ok?await r.json():null;
   // offene Buchungen: sofort senden, wenn neue dazukamen; bleiben sie hängen (z. B. Mitgliedsnummer fehlt), alle 2 Minuten
   if(d&&Number.isInteger(d.pending)&&d.pending>0&&(d.pending!==zuletztOffen||Date.now()-zuletztVoll>=120000)){zuletztOffen=d.pending;zuletztVoll=Date.now();return refresh();}
   if(d&&Number.isInteger(d.pending))zuletztOffen=d.pending;
  }catch(_){/* Manager-Dienst nicht erreichbar: nächster Takt */}
 }
 setInterval(takt,30000);
 const ersteRunde=()=>{zuletztVoll=Date.now();refresh();};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ersteRunde,{once:true});else ersteRunde();
 window.KCTimeClockCloudStatus={refresh,signal};
})();
