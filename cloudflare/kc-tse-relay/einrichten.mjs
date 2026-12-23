#!/usr/bin/env node
/* KC TSE-Relay (Cloud): einmalige Einrichtung bei fiskaly. Laeuft auf dem eigenen PC, nicht im Worker.
 *
 * Zugang ueber Umgebungsvariablen (nie in eine Datei im Repository schreiben):
 *   FISKALY_API_KEY, FISKALY_API_SECRET   aus dem fiskaly HUB
 *   FISKALY_UMGEBUNG                      TEST (Standard) oder LIVE
 *   FISKALY_TSS_ID                        Kennung der TSE (ab dem zweiten Schritt)
 *   TSE_ADMIN_PIN                         selbst gewaehlte Geheimzahl der TSE (mindestens 6 Zeichen)
 *
 * Befehle:
 *   node einrichten.mjs tse-anlegen             TSE anlegen, Geheimzahl setzen, in Betrieb nehmen
 *   node einrichten.mjs kasse-anmelden KASSE-01 eine Kasse an der TSE anmelden (Kennung wie an der Kasse)
 *   node einrichten.mjs status                  Zustand der TSE zeigen
 */
import { randomUUID } from 'node:crypto';
import { kassenKennung } from './src/kennungen.js';

const ADRESSEN = { TEST: 'https://kassensichv-middleware.fiskaly.com/api/v2', LIVE: 'https://kassensichv.fiskaly.com/api/v2' };
const umgebung = String(process.env.FISKALY_UMGEBUNG || 'TEST').toUpperCase();
const basis = process.env.FISKALY_BASIS_ADRESSE || ADRESSEN[umgebung];
const ende = (text) => { console.error('Abbruch: ' + text); process.exit(1); };
const noetig = (name) => process.env[name] || ende(`Umgebungsvariable ${name} fehlt.`);

let token = '';
async function rufe(methode, pfad, body, mitToken = true) {
  const r = await fetch(basis + pfad, { method: methode, headers: { 'Content-Type': 'application/json', ...(mitToken ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) ende(`${methode} ${pfad.split('?')[0]} -> HTTP ${r.status} ${d.code || ''} ${d.message || ''}`.trim());
  return d;
}
async function anmelden() {
  const d = await rufe('POST', '/auth', { api_key: noetig('FISKALY_API_KEY'), api_secret: noetig('FISKALY_API_SECRET') }, false);
  token = d.access_token;
}
async function alsVerwalter(tss) { await rufe('POST', `/tss/${tss}/admin/auth`, { admin_pin: noetig('TSE_ADMIN_PIN') }); }

const [befehl, wert] = process.argv.slice(2);
if (!basis) ende('FISKALY_UMGEBUNG muss TEST oder LIVE sein.');
console.log(`fiskaly-Umgebung: ${umgebung}`);

if (befehl === 'tse-anlegen') {
  const pin = noetig('TSE_ADMIN_PIN');
  if (pin.length < 6) ende('TSE_ADMIN_PIN braucht mindestens 6 Zeichen.');
  await anmelden();
  const tss = randomUUID();
  console.log('Lege TSE an (kann bis zu 30 Sekunden dauern) …');
  const neu = await rufe('PUT', `/tss/${tss}`, { metadata: {} });
  await rufe('PATCH', `/tss/${tss}`, { state: 'UNINITIALIZED' });
  await rufe('PATCH', `/tss/${tss}/admin`, { admin_puk: neu.admin_puk, new_admin_pin: pin });
  await alsVerwalter(tss);
  const fertig = await rufe('PATCH', `/tss/${tss}`, { state: 'INITIALIZED' });
  await rufe('POST', `/tss/${tss}/admin/logout`);
  console.log(`TSE in Betrieb: Zustand ${fertig.state}, Seriennummer ${fertig.serial_number || '?'}`);
  console.log(`FISKALY_TSS_ID = ${tss}`);
  console.log('Diese Kennung in wrangler.toml eintragen. Die Geheimzahl (TSE_ADMIN_PIN) sicher aufbewahren.');
} else if (befehl === 'kasse-anmelden') {
  if (!wert) ende('Kennung der Kasse fehlt, z. B. KASSE-01.');
  const tss = noetig('FISKALY_TSS_ID').toLowerCase();
  await anmelden(); await alsVerwalter(tss);
  const d = await rufe('PUT', `/tss/${tss}/client/${await kassenKennung(tss, wert)}`, { serial_number: wert });
  await rufe('POST', `/tss/${tss}/admin/logout`);
  console.log(`Kasse ${wert} angemeldet: Zustand ${d.state}`);
} else if (befehl === 'status') {
  const tss = noetig('FISKALY_TSS_ID').toLowerCase();
  await anmelden();
  const d = await rufe('GET', `/tss/${tss}`);
  console.log(`TSE ${tss}: Zustand ${d.state}, Seriennummer ${d.serial_number || '?'}, angemeldete Kassen ${d.number_registered_clients ?? '?'}, Signaturzaehler ${d.signature_counter ?? '?'}`);
} else {
  ende('Befehl fehlt: tse-anlegen | kasse-anmelden <Kennung> | status');
}
