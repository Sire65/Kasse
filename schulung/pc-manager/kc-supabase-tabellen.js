// KC Datenbank-Ansicht - einfache Tabellen-Uebersicht fuer Supabase. Nutzt ausschliesslich die Rechte der bestehenden Manager-Anmeldung.
(function(global){
'use strict';
const el=id=>document.getElementById(id), esc=t=>String(t??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
let table=null, rows=[];
// KC-F-M16 (21.12.2026, Prüfung fünf, AGENTS Regel 19): Tabellen mit Mitglieder-Nachrichten, Chat-Inhalten oder Anlagen
// werden hier nie angezeigt, geladen, geändert oder gelöscht – auch nicht, wenn der Name von Hand gesetzt wird. Dieselbe
// Sperrliste filtert auch die Server-Funktion kc_pcm_tabellen (Migration 20261221_kc_pcm_tabellen_sperrliste.sql).
// Lieber eine Tabelle zu viel gesperrt als eine Nachricht sichtbar.
const GESPERRT=/(nachricht|message|msg|chat|anlage|attachment|mitteilung|postfach|inbox|conversation|unterhaltung)/i;
const gesperrt=t=>GESPERRT.test(String(t||''));
function api(){return global.KCSupabase}
function msg(text,art='info'){const x=el('dbMeldung');if(x){x.textContent=text;x.className=`db-meldung db-${art}`}}
async function loadTables(){const s=el('dbTabelle');if(!s)return;if(!api()?.istAngemeldet?.()){s.innerHTML='<option value="">Erst bei Supabase anmelden …</option>';return}try{const alle=await api().listeTabellen(),list=(alle||[]).filter(t=>!gesperrt(t)),aus=(alle||[]).length-list.length;if(aus)msg(`${aus} Tabelle(n) mit Nachrichten, Chat oder Anlagen sind hier gesperrt (Datenschutz, Regel 19).`,'info');s.innerHTML='<option value="">– Tabelle wählen –</option>'+list.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('')}catch(e){msg('Tabellenliste konnte nicht geladen werden: '+e.message,'fehler')}}
function filter(row){return Object.entries(row).filter(([,v])=>v!==null&&typeof v!=='object').map(([k,v])=>`${encodeURIComponent(k)}=eq.${encodeURIComponent(v)}`).join('&')}
async function load(){table=el('dbTabelle')?.value;if(!table)return msg('Bitte zuerst eine Tabelle wählen.','warnung');if(gesperrt(table)){table=null;rows=[];draw();return msg('Diese Tabelle enthält Nachrichten, Chat oder Anlagen und ist hier gesperrt (Datenschutz, Regel 19).','fehler')}try{rows=await api().rufeTabelleAuf(`${table}?select=*&limit=100`).catch(()=>[]);draw();msg(`${rows.length} Zeile(n) geladen (max. 100).`,'ok')}catch(e){msg('Konnte nicht geladen werden: '+e.message,'fehler')}}
function draw(){const z=el('dbErgebnis');if(!z)return;if(!rows.length){z.innerHTML='';return}const cols=Object.keys(rows[0]);z.innerHTML=`<div class="table-card db-tabelle-wrap"><table><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r,i)=>`<tr data-db-row="${i}">${cols.map(c=>`<td><input type="text" data-db-col="${esc(c)}" value="${esc(typeof r[c]==='object'&&r[c]!==null?JSON.stringify(r[c]):r[c])}"></td>`).join('')}<td><button data-db-save="${i}">💾</button><button data-db-delete="${i}">🗑</button></td></tr>`).join('')}</tbody></table></div>`;z.querySelectorAll('[data-db-save]').forEach(b=>b.onclick=()=>save(+b.dataset.dbSave));z.querySelectorAll('[data-db-delete]').forEach(b=>b.onclick=()=>del(+b.dataset.dbDelete))}
// KC-PCM-DB-SICHERHEIT (15.12.2026, Hansi: „Löschen etc nur mit Sicherheitsabfrage“): vor Ändern und Löschen
//  1. prüfen, dass der Filter GENAU EINE Zeile trifft (sonst würde PostgREST alle passenden Zeilen ändern/löschen),
//  2. deutliche Rückfrage mit allen Änderungen (alt → neu) bzw. Eintippen von LÖSCHEN,
//  3. Sicherung der alten Zeile im Gerät (localStorage kc_db_rueckweg, letzte 30) als Recovery-Punkt.
async function genauEine(q){if(gesperrt(table))return -1;try{const r=await api().rufeTabelleAuf(`${table}?${q}&select=*&limit=2`);return Array.isArray(r)?r.length:-1}catch(e){return -1}}
function rueckweg(art,zeile){try{const l=JSON.parse(localStorage.getItem('kc_db_rueckweg')||'[]');l.unshift({art,tabelle:table,zeit:new Date().toISOString(),zeile});localStorage.setItem('kc_db_rueckweg',JSON.stringify(l.slice(0,30)))}catch(e){}}
const kurz=v=>{const t=typeof v==='object'&&v!==null?JSON.stringify(v):String(v??'');return t.length>80?t.slice(0,77)+'…':t};
async function save(i){const original=rows[i], tr=el('dbErgebnis').querySelector(`tr[data-db-row="${i}"]`), changes={};tr.querySelectorAll('[data-db-col]').forEach(f=>{const k=f.dataset.dbCol,old=typeof original[k]==='object'&&original[k]!==null?JSON.stringify(original[k]):String(original[k]??'');if(f.value!==old)changes[k]=f.value});if(!Object.keys(changes).length)return msg('Nichts geändert.','warnung');const q=filter(original);if(!q)return msg('Zeile nicht eindeutig identifizierbar.','fehler');
  const n=await genauEine(q);if(n!==1)return msg(n<0?'Prüfung fehlgeschlagen – nichts geändert.':n===0?'Zeile nicht mehr vorhanden – bitte neu laden. Nichts geändert.':'Die Zeile ist nicht eindeutig (mehrere gleiche Zeilen) – aus Sicherheit nichts geändert.','fehler');
  const liste=Object.entries(changes).map(([k,v])=>`• ${k}: „${kurz(original[k])}“ → „${kurz(v)}“`).join('\n');
  if(!confirm(`⚠️ Wirklich in der Datenbank ändern?\n\nTabelle: ${table}\n${liste}\n\nDie Änderung wirkt sofort für alle Programme.`))return msg('Abgebrochen – nichts geändert.','warnung');
  rueckweg('geaendert',original);try{const r=await api().rufeTabelleAuf(`${table}?${q}`,'PATCH',changes);if(Array.isArray(r)&&r[0])rows[i]=r[0];draw();msg('Zeile gespeichert. Der alte Stand ist auf diesem PC gesichert.','ok')}catch(e){msg('Speichern nicht erlaubt/fehlgeschlagen: '+e.message,'fehler')}}
async function del(i){const q=filter(rows[i]);if(!q)return msg('Zeile nicht eindeutig identifizierbar.','fehler');
  const n=await genauEine(q);if(n!==1)return msg(n<0?'Prüfung fehlgeschlagen – nichts gelöscht.':n===0?'Zeile nicht mehr vorhanden – bitte neu laden.':'Die Zeile ist nicht eindeutig (mehrere gleiche Zeilen) – aus Sicherheit nichts gelöscht.','fehler');
  const vorschau=Object.entries(rows[i]).slice(0,4).map(([k,v])=>`• ${k}: ${kurz(v)}`).join('\n');
  const eingabe=prompt(`🗑️ Diese Zeile UNWIDERRUFLICH löschen?\n\nTabelle: ${table}\n${vorschau}\n\nZum Bestätigen bitte LÖSCHEN eintippen:`);
  if(String(eingabe||'').trim().toUpperCase()!=='LÖSCHEN')return msg('Nicht gelöscht (Bestätigung fehlte).','warnung');
  rueckweg('geloescht',rows[i]);try{await api().rufeTabelleAuf(`${table}?${q}`,'DELETE');rows.splice(i,1);draw();msg('Zeile gelöscht. Eine Kopie ist auf diesem PC gesichert.','ok')}catch(e){msg('Löschen nicht erlaubt/fehlgeschlagen: '+e.message,'fehler')}}
function start(){el('dbLaden')?.addEventListener('click',load);el('dbTabelle')?.addEventListener('focus',loadTables,{once:true});document.querySelectorAll('[data-view="datenbank"]').forEach(b=>b.addEventListener('click',()=>setTimeout(loadTables,80)))}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();global.KCSupabaseTabellen={zeilenLaden:load,tabellenListeLaden:loadTables,gesperrt};
})(window);
