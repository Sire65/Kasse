/* KC TSE-Relay (Cloud): Anbieter "anderer Dienst mit KC-Schnittstelle".
 * Reicht die Anfrage an einen Dienst weiter, der selbst /health und /signieren anbietet - zum Beispiel
 * ein Dienst mit TSE-Stick oder das Relay eines anderen Betreibers. Der Dienst muss aus dem Internet
 * ueber https erreichbar sein; eine Adresse im WLAN des Standes erreicht ein Cloud-Dienst nicht. */
export const FELDER = [
  { name: 'adresse', bezeichnung: 'Adresse des Dienstes (https://…)', geheim: false, pflicht: true, bindetGeheimnis: true },
  { name: 'token', bezeichnung: 'Passwort des Dienstes', geheim: true, pflicht: true }
];
const ZEITLIMIT_MS = 8000;

export function erzeugeRelayAnbieter(e, { fetchFn = fetch } = {}) {
  const umgebung = String(e.umgebung || 'TEST').toUpperCase();
  const basis = String(e.adresse || '').trim().replace(/\/+$/, '');
  const eingerichtet = /^https:\/\/[^/]+/i.test(basis) && !!e.token;

  async function rufe(methode, pfad, body, mitToken) {
    const r = await fetchFn(basis + pfad, {
      method: methode,
      headers: { 'Accept': 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(mitToken ? { Authorization: 'Bearer ' + e.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(ZEITLIMIT_MS)
    });
    return { http: r.status, daten: await r.json().catch(() => ({})) || {} };
  }
  async function zustand() {
    if (!eingerichtet) return { verfuegbar: false, grund: 'nicht_eingerichtet', umgebung };
    try {
      const r = await rufe('GET', '/health', null, false);
      const da = r.http === 200 && r.daten.ok === true && r.daten.tseVerfuegbar === true;
      return { verfuegbar: da, grund: da ? '' : 'tse_nicht_erreichbar', umgebung };
    } catch (x) { return { verfuegbar: false, grund: 'tse_nicht_erreichbar', umgebung }; }
  }
  async function signiere(daten) {
    const aus = (unklar) => ({ http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false }, unklar });
    if (!eingerichtet) return { http: 503, body: { ok: false, grund: 'tse_nicht_eingerichtet', inWarteschlangeGestellt: false } };
    let r;
    try { r = await rufe('POST', '/signieren', daten, true); } catch (x) { return aus(true); }
    // T10: Nennt der Dienst zur Kennung andere Vorgangsdaten, gehoert die Signatur zu einem anderen Inhalt.
    if (r.http === 200 && r.daten.signatur && typeof r.daten.vorgangsdaten === 'string' && r.daten.vorgangsdaten && r.daten.vorgangsdaten !== daten.vorgangsdaten) return { http: 422, body: { ok: false, grund: 'vorgang_mit_anderen_daten_signiert' } };
    if (r.http === 200 && r.daten.ok === true && r.daten.signatur) return { http: 200, body: { ...r.daten, umgebung } };
    if (r.http === 409 || r.http === 422) return { http: r.http, body: { ok: false, grund: String(r.daten.grund || 'abgelehnt').slice(0, 60) } };
    if (r.http === 401 || r.http === 403 || r.http === 429 || r.http >= 500) return aus(false);
    return { http: 502, body: { ok: false, grund: 'tse_lehnt_ab', anbieterCode: 'HTTP_' + r.http } };
  }
  return { name: 'relay', umgebung, eingerichtet, zustand, signiere };
}
