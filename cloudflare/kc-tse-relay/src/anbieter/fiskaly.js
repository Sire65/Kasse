/* KC TSE-Relay (Cloud): Anbieter fiskaly SIGN DE, API v2.
 *
 * Ablauf je Vorgang: Vorgang an der TSE beginnen (Stand 1, ACTIVE) -> beenden (Stand 2, FINISHED)
 * mit genau dem Text, den die Kasse als Vorgangsdaten schickt (Schema "raw").
 * Wiederholung derselben Anfrage: der vorhandene Vorgang wird gelesen, es wird nicht neu signiert.
 *
 * NOCH NICHT GEGEN FISKALY GEPRUEFT (nur gegen einen Nachbau nach der Dokumentation 2.2.3):
 *   - process_data im Schema "raw" als Base64
 *   - Zeitformat von time_start/time_end (Zahl in Sekunden oder Text; beides wird angenommen)
 *   - Antwort auf einen schon vorhandenen Stand (wird ueber Nachlesen abgefangen)
 */
export const FELDER = [
  { name: 'tssId', bezeichnung: 'Kennung der TSE (TSS-ID)', geheim: false, pflicht: true, hinweis: 'entsteht bei „node einrichten.mjs tse-anlegen“' },
  { name: 'apiKey', bezeichnung: 'API Key', geheim: true, pflicht: true },
  { name: 'apiSecret', bezeichnung: 'API Secret', geheim: true, pflicht: true }
];
import { kassenKennung, vorgangsKennung } from '../kennungen.js';

const ADRESSEN = {
  TEST: 'https://kassensichv-middleware.fiskaly.com/api/v2',
  LIVE: 'https://kassensichv.fiskaly.com/api/v2'
};
const ZEITLIMIT_MS = 8000;
const STAMM_GILT_MS = 60000;

class AnbieterFehler extends Error {
  constructor(http, code, text) { super(text || code || 'Fehler'); this.http = http; this.code = code || ''; }
}

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let roh = '';
  for (const b of bytes) roh += String.fromCharCode(b);
  return btoa(roh);
}

// fiskaly nennt Zeiten je nach Feld als Sekunden seit 1970 oder als Text.
function alsIso(wert) {
  if (wert === undefined || wert === null || wert === '') return '';
  const zahl = Number(wert);
  const t = Number.isFinite(zahl) ? (zahl < 1e11 ? zahl * 1000 : zahl) : Date.parse(wert);
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
}

export function erzeugeFiskaly(e, { fetchFn = fetch, jetzt = Date.now } = {}) {
  const umgebung = String(e.umgebung || 'TEST').toUpperCase();
  const basis = e.basisAdresse || ADRESSEN[umgebung] || '';
  const apiKey = e.apiKey || '';
  const apiSecret = e.apiSecret || '';
  const tssId = String(e.tssId || '').toLowerCase();
  const eingerichtet = !!(basis && apiKey && apiSecret && tssId);

  let zugang = null;      // { token, bis }
  let stamm = null;       // { daten, geholt }

  async function rufe(methode, pfad, body, kopf = {}) {
    let antwort;
    try {
      antwort = await fetchFn(basis + pfad, {
        method: methode,
        headers: { 'Accept': 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...kopf },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(ZEITLIMIT_MS)
      });
    } catch (e) {
      throw new AnbieterFehler(0, 'NETZ', 'fiskaly nicht erreichbar');
    }
    const daten = await antwort.json().catch(() => ({}));
    if (!antwort.ok) throw new AnbieterFehler(antwort.status, daten && daten.code, 'fiskaly lehnt ab');
    return daten || {};
  }

  async function anmelden() {
    if (zugang && zugang.bis > jetzt() + 60000) return zugang.token;
    const d = await rufe('POST', '/auth', { api_key: apiKey, api_secret: apiSecret });
    if (!d.access_token) throw new AnbieterFehler(502, 'KEIN_TOKEN', 'fiskaly liefert keinen Zugang');
    const dauerMs = Number(d.access_token_expires_in) > 0 ? Number(d.access_token_expires_in) * 1000 : 300000;
    zugang = { token: d.access_token, bis: jetzt() + dauerMs };
    return zugang.token;
  }

  // Ein abgelaufener Zugang wird einmal erneuert, dann gilt der Fehler.
  async function mitZugang(methode, pfad, body) {
    for (let versuch = 0; ; versuch++) {
      const token = await anmelden();
      try { return await rufe(methode, pfad, body, { Authorization: 'Bearer ' + token }); }
      catch (e) { if (e.http === 401 && versuch === 0) { zugang = null; continue; } throw e; }
    }
  }

  async function tseStamm(frisch = false) {
    if (!frisch && stamm && jetzt() - stamm.geholt < STAMM_GILT_MS) return stamm.daten;
    const d = await mitZugang('GET', `/tss/${tssId}`);
    stamm = { daten: d, geholt: jetzt() };
    return d;
  }

  async function zustand() {
    if (!eingerichtet) return { verfuegbar: false, grund: 'nicht_eingerichtet', umgebung };
    try {
      const d = await tseStamm();
      return { verfuegbar: d.state === 'INITIALIZED', grund: d.state === 'INITIALIZED' ? '' : 'tse_zustand_' + String(d.state || 'unbekannt').toLowerCase(), umgebung };
    } catch (e) {
      return { verfuegbar: false, grund: 'tse_nicht_erreichbar', umgebung };
    }
  }

  function ergebnis(tx, d, vorgangsdaten) {
    const sig = tx.signature || {};
    const zert = typeof d.certificate === 'string' ? d.certificate : '';
    const aus = {
      ok: true,
      signatur: sig.value,
      signaturzaehler: Number(sig.counter),
      transaktionsnummer: Number(tx.number),
      tseSeriennummer: tx.tss_serial_number || d.serial_number || '',
      tseStartzeit: alsIso(tx.time_start),
      tseEndzeit: alsIso(tx.time_end),
      vorgangsdaten,
      // Die Kasse und der Finanzamt-Export fuehren je Feld hoechstens 1000 Zeichen: das Zertifikat wird geteilt.
      tse: {
        signaturAlgorithmus: sig.algorithm || d.signature_algorithm || '',
        zeitformat: d.signature_timestamp_format || '',
        vorgangsdatenKodierung: d.transaction_data_encoding || '',
        publicKey: sig.public_key || d.public_key || '',
        zertifikat: zert.slice(0, 1000),
        zertifikat2: zert.slice(1000, 2000)
      },
      umgebung
    };
    if (zert.length > 2000) aus.zertifikatUnvollstaendig = true;
    if (typeof tx.qr_code_data === 'string') aus.qrCodeDaten = tx.qr_code_data;
    return aus;
  }

  function fehlerAntwort(e) {
    const code = e && e.code || '';
    if (code === 'E_CLIENT_NOT_FOUND' || code === 'E_CLIENT_DEREGISTERED') return { http: 409, body: { ok: false, grund: 'kasse_nicht_an_tse_angemeldet' } };
    const http = e && e.http || 0;
    // Netz, Zeitlimit, Ueberlast, Stoerung bei fiskaly, TSE gesperrt oder (noch) nicht bereit: spaeter erneut.
    if (!http || http === 401 || http === 403 || http === 423 || http === 429 || http >= 500 || /^E_TSS_/.test(code))
      return { http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false, anbieterCode: code || undefined }, unklar: !http };
    return { http: 502, body: { ok: false, grund: 'tse_lehnt_ab', anbieterCode: code || ('HTTP_' + http) } };
  }

  async function signiere({ transaktionId, kasseId, vorgangsart, vorgangsdaten }) {
    if (!eingerichtet) return { http: 503, body: { ok: false, grund: 'tse_nicht_eingerichtet', inWarteschlangeGestellt: false } };
    try {
      const txId = await vorgangsKennung(transaktionId);
      const clientId = await kassenKennung(tssId, kasseId);
      const pfad = `/tss/${tssId}/tx/${txId}`;
      const lies = () => mitZugang('GET', pfad);
      // T5: Die Kasse wartet 2 Sekunden. Die Stammdaten werden neben dem Signieren geholt, nicht danach.
      await anmelden();
      const stammdaten = tseStamm().catch(() => (stamm ? stamm.daten : {}));
      let selbstBeendet = false;
      const fertig = (tx) => tx && tx.state === 'FINISHED' && tx.signature && tx.signature.value;

      let tx = null;
      // 1. Beginnen. Schlaegt das fehl, weil es den Vorgang schon gibt, hilft das Nachlesen.
      try { tx = await mitZugang('PUT', pfad + '?tx_revision=1', { state: 'ACTIVE', client_id: clientId }); }
      catch (e) {
        if (!e.http || e.http === 401 || e.http >= 500 || /^E_(CLIENT|TSS)_/.test(e.code)) throw e;
        tx = await lies();
      }
      if (!fertig(tx) && Number(tx.latest_revision) > 1) tx = await lies();
      // 2. Beenden - nur wenn der Vorgang nicht schon signiert ist.
      if (!fertig(tx)) {
        const stand = (Number(tx.latest_revision) || Number(tx.revision) || 1) + 1;
        const body = { state: 'FINISHED', client_id: clientId, schema: { raw: { process_type: vorgangsart, process_data: base64(vorgangsdaten) } } };
        try { tx = await mitZugang('PUT', `${pfad}?tx_revision=${stand}`, body); selbstBeendet = true; }
        catch (e) {
          if (!e.http || e.http === 401 || e.http >= 500) throw e;
          const da = await lies().catch(() => null);
          if (!fertig(da)) throw e;
          tx = da;
        }
      }
      if (!fertig(tx)) throw new AnbieterFehler(502, 'KEINE_SIGNATUR', 'fiskaly liefert keine Signatur');
      // T10: War der Vorgang schon beendet, zaehlt, was damals signiert wurde. Andere Daten: keine Signatur fuer diese Anfrage.
      // Nennt fiskaly die alten Daten nicht, bleiben sie leer - es wird nichts behauptet.
      const damals = tx.schema && tx.schema.raw && tx.schema.raw.process_data;
      if (!selbstBeendet && damals && damals !== base64(vorgangsdaten)) return { http: 422, body: { ok: false, grund: 'vorgang_mit_anderen_daten_signiert' } };
      return { http: 200, body: ergebnis(tx, await stammdaten, selbstBeendet || damals ? vorgangsdaten : '') };
    } catch (e) {
      return fehlerAntwort(e);
    }
  }

  return { name: 'fiskaly', umgebung, eingerichtet, zustand, signiere };
}
