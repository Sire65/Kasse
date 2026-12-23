/* Nachbau der fiskaly-API (SIGN DE v2) - NUR fuer Tests des Cloud-Relays. Gebaut nach der
   Dokumentation 2.2.3, nicht nach einer echten Gegenstelle. Wird als fetch-Ersatz eingehaengt. */
'use strict';
const crypto = require('crypto');

function erzeugeNachbau({ apiKey = 'test_key', apiSecret = 'test_secret', tssId, kassen = [] } = {}) {
  const z = { modus: 'ok', aufrufe: [], tokens: new Set(), tx: new Map(), kassen: new Set(kassen), zaehler: 100, nummer: 0, tssZustand: 'INITIALIZED', tokenGueltig: true, verzoegerungMs: 0, doppelt: 'gleich' };
  const zert = 'Q'.repeat(1700);
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fehler = (status, code) => json(status, { status_code: status, error: 'Fehler', code, message: code });
  const sicht = (t) => ({ _id: t.id, _type: 'TRANSACTION', number: t.number, state: t.state, client_id: t.client, revision: t.revision, latest_revision: t.revision, tss_id: tssId, tss_serial_number: 'nachbau-serie-0001', client_serial_number: 'x', time_start: t.start, time_end: t.ende, schema: t.schema, signature: t.signature, qr_code_data: t.signature ? 'V0;nachbau' : undefined });

  // antwort_weg: der Vorgang wird signiert, aber die Antwort kommt nicht an (unklarer Ausgang).
  async function fetchFn(adresse, opt = {}) {
    const r = await bearbeite(adresse, opt);
    if (z.modus === 'antwort_weg' && opt.method === 'PUT' && /FINISHED/.test(opt.body || '')) throw new TypeError('fetch failed');
    return r;
  }
  async function bearbeite(adresse, opt = {}) {
    const u = new URL(adresse), pfad = u.pathname.replace(/^\/api\/v2/, ''), methode = opt.method || 'GET';
    const body = opt.body ? JSON.parse(opt.body) : null;
    const auth = (opt.headers && opt.headers.Authorization) || '';
    z.aufrufe.push({ methode, pfad, query: u.search, body, auth });
    if (z.modus === 'netz_weg') throw new TypeError('fetch failed');
    if (z.verzoegerungMs) await new Promise((r) => setTimeout(r, z.verzoegerungMs));
    if (z.modus === 'stoerung') return fehler(503, 'E_TSS_LOCKED');
    if (pfad === '/auth' && methode === 'POST') {
      if (body.api_key !== apiKey || body.api_secret !== apiSecret) return fehler(401, 'E_UNAUTHORIZED');
      const t = 'tok-' + crypto.randomUUID(); z.tokens.add(t); z.tokenGueltig = true;
      return json(200, { access_token: t, access_token_expires_in: 86400 });
    }
    if (!z.tokenGueltig || !z.tokens.has(auth.replace('Bearer ', ''))) return fehler(401, 'E_UNAUTHORIZED');
    if (pfad === `/tss/${tssId}` && methode === 'GET')
      return json(200, { _id: tssId, state: z.tssZustand, serial_number: 'nachbau-serie-0001', public_key: 'PUBKEYnachbau', certificate: zert, signature_algorithm: 'ecdsa-plain-SHA384', signature_timestamp_format: 'unixTime', transaction_data_encoding: 'UTF-8' });
    const m = pfad.match(new RegExp(`^/tss/${tssId}/tx/([0-9a-f-]{36})$`));
    if (m) {
      const id = m[1], da = z.tx.get(id);
      if (methode === 'GET') return da ? json(200, sicht(da)) : fehler(404, 'E_TX_NOT_FOUND');
      if (methode === 'PUT') {
        if (z.tssZustand !== 'INITIALIZED') return fehler(400, 'E_TSS_NOT_INITIALIZED');
        if (!z.kassen.has(body.client_id)) return fehler(400, 'E_CLIENT_NOT_FOUND');
        const stand = Number(u.searchParams.get('tx_revision'));
        if (!da) {
          if (stand !== 1 || body.state !== 'ACTIVE' || body.schema) return fehler(400, 'E_FAILED_SCHEMA_VALIDATION');
          const neu = { id, number: ++z.nummer, state: 'ACTIVE', client: body.client_id, revision: 1, start: Math.floor(Date.now() / 1000) };
          z.tx.set(id, neu); return json(200, sicht(neu));
        }
        // Schon vorhandener Stand: die Dokumentation nennt die Wiederholung unschaedlich, einen eigenen Fehler
        // nennt sie nicht. Beide Lesarten sind schaltbar, das Relay muss mit beiden zurechtkommen.
        if (stand <= da.revision) return z.doppelt === 'konflikt' ? fehler(409, 'E_PENDING_TX_CONFLICT') : json(200, { ...sicht(da), state: stand === 1 ? 'ACTIVE' : da.state, revision: stand, signature: stand === da.revision ? da.signature : undefined });
        if (stand !== da.revision + 1) return fehler(400, 'E_TX_REVISION_NOT_FOUND');
        if (body.state === 'FINISHED') {
          const roh = body.schema && body.schema.raw;
          if (!roh || !roh.process_type || !/^[A-Za-z0-9+/=]+$/.test(roh.process_data || '')) return fehler(400, 'E_FAILED_SCHEMA_VALIDATION');
          Object.assign(da, { state: 'FINISHED', revision: stand, ende: Math.floor(Date.now() / 1000), schema: body.schema,
            signature: { value: crypto.createHash('sha256').update(id + roh.process_data).digest('base64'), algorithm: 'ecdsa-plain-SHA384', counter: String(++z.zaehler), public_key: 'PUBKEYnachbau' } });
          return json(200, sicht(da));
        }
      }
    }
    return fehler(404, 'E_NOT_FOUND');
  }
  return { fetchFn, zustand: z };
}
module.exports = { erzeugeNachbau };
