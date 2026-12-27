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
 *   node einrichten.mjs tse-anlegen             TSE anlegen, Geheimzahl setzen, in Betrieb nehmen (nach Abbruch: noch einmal)
 *   node einrichten.mjs kasse-anmelden KASSE-01 eine Kasse an der TSE anmelden (Kennung wie an der Kasse)
 *   node einrichten.mjs status                  Zustand der TSE zeigen
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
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

// T3 (r196): Die PUK gibt fiskaly nur EINMAL heraus. Jeder Schritt wird deshalb sofort in einer Datei auf diesem PC festgehalten
// (nur fuer den eigenen Benutzer lesbar, ausserhalb des Repositorys). Ein Abbruch laesst sich mit demselben Befehl fortsetzen.
const ORDNER = process.env.KC_TSE_ORDNER || join(homedir(), 'kc-tse-einrichtung');
const DATEI = join(ORDNER, `tse-${umgebung.toLowerCase()}.json`);
function merke(stand) {
  mkdirSync(ORDNER, { recursive: true, mode: 0o700 });
  const neu = DATEI + '.neu';
  writeFileSync(neu, JSON.stringify(stand, null, 2), { mode: 0o600 });
  renameSync(neu, DATEI);
}
function gemerkt() {
  if (!existsSync(DATEI)) return null;
  try { return JSON.parse(readFileSync(DATEI, 'utf8')); } catch (e) { return ende(`${DATEI} ist nicht lesbar. Bitte nicht loeschen, darin kann die PUK stehen.`); }
}

if (befehl === 'tse-anlegen') {
  const pin = noetig('TSE_ADMIN_PIN');
  if (pin.length < 6) ende('TSE_ADMIN_PIN braucht mindestens 6 Zeichen.');
  let stand = gemerkt();
  if (stand && stand.schritt === 'fertig' && wert !== '--weitere') ende(`Es gibt schon eine TSE (${stand.tss}). Eine weitere kostet beim Anbieter extra. Nur wenn das gewollt ist: node einrichten.mjs tse-anlegen --weitere`);
  if (stand && stand.schritt === 'fertig') { renameSync(DATEI, DATEI.replace(/\.json$/, `-${stand.tss}.json`)); stand = null; }
  await anmelden();
  if (!stand) { stand = { umgebung, tss: randomUUID(), schritt: 'begonnen', begonnen: new Date().toISOString() }; merke(stand); }
  else console.log(`Angefangene Einrichtung wird fortgesetzt (TSE ${stand.tss}, Schritt „${stand.schritt}“).`);
  const tss = stand.tss, weiter = (schritt, mehr = {}) => { stand = { ...stand, ...mehr, schritt }; merke(stand); };
  if (stand.schritt === 'begonnen') {
    const neu = await rufe('PUT', `/tss/${tss}`, { metadata: {} });
    if (!neu.admin_puk) ende(`Die TSE ${tss} gibt es schon, fiskaly nennt die PUK aber kein zweites Mal. Bitte im fiskaly HUB oder beim Support klaeren. Es wurde keine weitere TSE angelegt.`);
    weiter('angelegt', { puk: neu.admin_puk });
    console.log(`PUK gesichert in ${DATEI}`);
  }
  if (stand.schritt === 'angelegt') { if ((await rufe('GET', `/tss/${tss}`)).state === 'CREATED') await rufe('PATCH', `/tss/${tss}`, { state: 'UNINITIALIZED' }); weiter('vorbereitet'); }
  if (stand.schritt === 'vorbereitet') { await rufe('PATCH', `/tss/${tss}/admin`, { admin_puk: stand.puk, new_admin_pin: pin }); weiter('geheimzahl'); }
  await alsVerwalter(tss);
  let fertig = await rufe('GET', `/tss/${tss}`);
  if (fertig.state !== 'INITIALIZED') fertig = await rufe('PATCH', `/tss/${tss}`, { state: 'INITIALIZED' });
  weiter('fertig');
  await rufe('POST', `/tss/${tss}/admin/logout`);
  console.log(`TSE in Betrieb: Zustand ${fertig.state}, Seriennummer ${fertig.serial_number || '?'}`);
  console.log(`FISKALY_TSS_ID = ${tss}`);
  console.log('Diese Kennung im PC-Manager unter „TSE-Anbieter“ eintragen.');
  console.log(`Die PUK steht in ${DATEI}. Datei und Geheimzahl (TSE_ADMIN_PIN) sicher aufbewahren, nie ins Repository legen.`);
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
