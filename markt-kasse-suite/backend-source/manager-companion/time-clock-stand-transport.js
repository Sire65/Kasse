'use strict';
// KC-STAND-STEMPEL (08.12.2026): Stechuhr-Buchungen mit dem Stand-Zugang (Stand-ID + Stand-Geheimnis aus
// stand-zugang.json) nach Supabase - ohne geöffnetes PC-Manager-Fenster und ohne Personen-Anmeldung.
// Gleicher Vertrag wie time-clock-auth-relay.js (KC_DP_STEMPEL_KASSE_V1), gleicher Kern in der Datenbank
// (kc_internal.kc_dp_stempel__buchen). Der Fenster-Weg bleibt unverändert bestehen; beide Wege sind idempotent.
function standClockTransport({zugang, fetchImpl = fetch}) {
 if (!zugang || !zugang.url || !zugang.standId || !zugang.geheimnis || !zugang.publishableKey) return null;
 const basis = String(zugang.url).replace(/\/$/, '') + '/rest/v1/rpc/';
 async function rpc(name, body) {
  const response = await fetchImpl(basis + name, {method:'POST', signal:AbortSignal.timeout(15000),
   headers:{apikey:zugang.publishableKey, Authorization:'Bearer ' + zugang.publishableKey, 'Content-Type':'application/json'},
   body:JSON.stringify({p_stand:zugang.standId, p_geheimnis:zugang.geheimnis, ...body})});
  if (!response.ok) {
   const data = await response.json().catch(() => ({}));
   const code = String(data.code || '');
   // Fehlt die Funktion (Migration 20261208_kc_stand_stempel noch nicht eingespielt): kein Buchungsfehler, nachreichen.
   if (response.status === 404 || code === 'PGRST202') throw Object.assign(new Error('Das zentrale Stempelbuch kennt den Stand-Zugang noch nicht. Die Buchungen bleiben gespeichert.'), {fehlt:true});
   if (code === '28000' || response.status === 401) throw new Error('Der Stand-Zugang wird abgelehnt. Die Buchungen bleiben gespeichert.');
   // Gleiche Einordnung wie im Fenster-Weg: nur fachlich abgelehnte Einzelbuchungen blockieren die anderen nicht.
   const rejected = ['P0002','P0003','23505'].includes(code) || code.startsWith('22');
   const error = new Error(rejected ? 'Eine Buchung benötigt eine Prüfung von Mitgliedsnummer und Uhrzeit im PC-Manager.' : 'Das zentrale Stempelbuch ist derzeit nicht erreichbar.');
   error.eventRejected = rejected;
   throw error;
  }
  return response.json();
 }
 return {send:events => rpc('kc_stand_stempel_melden', {p_ereignisse:events}), readState:() => rpc('kc_stand_stempel_stand', {})};
}
module.exports = {standClockTransport};
