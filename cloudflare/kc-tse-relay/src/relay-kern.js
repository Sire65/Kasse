/* KC TSE-Relay (Cloud) - Feature KC-TSE-CLOUD-RELAY, Version 0.2.0, Status DEV.
 *
 * Spricht nach aussen genau die Schnittstelle, die pos/kc-tse-relay.js erwartet (bisher gedacht
 * fuer den Dienst am Mini-PC), und reicht die Signieranfrage an einen TSE-Anbieter weiter:
 *   GET  /health                             -> {ok, tseVerfuegbar, warteschlangeLaenge}
 *   POST /signieren (Bearer)                 -> 200 {ok:true, signatur, ...} | 503 {ok:false, grund:"tse_nicht_erreichbar"}
 *   GET  /warteschlange (Bearer)             -> {ok:true, offen:[]}
 *   POST /warteschlange/verarbeiten (Bearer) -> {ok:true, verarbeitet:0, weiterhinOffen:0}
 *
 * Dazu /verwaltung/... (eigenes Passwort) zum Eintragen der Anbieter, siehe verwaltung.js.
 *
 * Der Dienst speichert keine Bons und keine Warteschlange. Offene Vorgaenge fuehrt die Kasse
 * selbst und fragt erneut; der Anbieter erkennt die Wiederholung an der Vorgangskennung.
 */
export const VERSION = '0.2.0';
const VORGANGSART = 'Kassenbeleg-V1';
const MAX_BODY = 8000;

async function gleich(a, b) {
  const h = async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t))));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export function erzeugeRelay({ ladeVerbund, relayToken, verwaltungToken = '', verwalte = null, erlaubteHerkunft = '' }) {
  const erlaubt = String(erlaubteHerkunft || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

  function cors(request) {
    const herkunft = request.headers.get('Origin') || '';
    const kopf = {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
      'Access-Control-Max-Age': '600',
      'Vary': 'Origin'
    };
    if (!erlaubt.length) kopf['Access-Control-Allow-Origin'] = '*';
    else if (erlaubt.includes(herkunft)) kopf['Access-Control-Allow-Origin'] = herkunft;
    return kopf;
  }
  const antworte = (request, http, body) => new Response(JSON.stringify(body), {
    status: http,
    headers: { ...cors(request), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

  async function pruefeAnfrage(request) {
    const roh = await request.text();
    if (roh.length > MAX_BODY) return { fehler: 'anfrage_zu_gross' };
    let d; try { d = JSON.parse(roh); } catch (e) { return { fehler: 'anfrage_unlesbar' }; }
    if (!d || typeof d !== 'object') return { fehler: 'anfrage_unlesbar' };
    const text = (w, max) => typeof w === 'string' && w.length > 0 && w.length <= max;
    if (!text(d.transaktionId, 100)) return { fehler: 'transaktionId_fehlt' };
    if (!text(d.kasseId, 64)) return { fehler: 'kasseId_fehlt' };
    if (d.vorgangsart !== VORGANGSART) return { fehler: 'vorgangsart_unbekannt' };
    // Ohne Vorgangsdaten wird nichts signiert und nichts geraten (Steuersatz an der Kasse nicht bestimmbar).
    if (!text(d.vorgangsdaten, 1000)) return { fehler: 'vorgangsdaten_fehlen', http: 422 };
    return { daten: { transaktionId: d.transaktionId, kasseId: d.kasseId, vorgangsart: d.vorgangsart, vorgangsdaten: d.vorgangsdaten } };
  }

  return async function bearbeite(request, ctx) {
    const pfad = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
    const methode = request.method;
    if (methode === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) });

    if (pfad === '/health' && methode === 'GET') {
      const z = await (await ladeVerbund()).zustand();
      return antworte(request, 200, { ok: true, tseVerfuegbar: z.verfuegbar === true, warteschlangeLaenge: 0, dienst: 'kc-tse-relay', version: VERSION, anbieter: z.aktiv || '', ersatzbetrieb: z.ersatzbetrieb || undefined, umgebung: z.umgebung || '', grund: z.grund || undefined });
    }

    const kopf = request.headers.get('Authorization') || '';
    const passt = async (soll) => !!soll && kopf.startsWith('Bearer ') && (await gleich(kopf.slice(7), soll));

    if (pfad.startsWith('/verwaltung/')) {
      // Das Passwort der Kassen oeffnet die Verwaltung nie - auch nicht, wenn beide gleich gesetzt wurden.
      if (!verwalte || !verwaltungToken || verwaltungToken === relayToken || !(await passt(verwaltungToken)))
        return antworte(request, 401, { ok: false, grund: 'nicht_autorisiert' });
      const r = await verwalte(pfad, methode, request);
      return antworte(request, r.http, r.body);
    }
    if (!(await passt(relayToken))) return antworte(request, 401, { ok: false, grund: 'nicht_autorisiert' });

    if (pfad === '/signieren' && methode === 'POST') {
      const p = await pruefeAnfrage(request);
      if (p.fehler) return antworte(request, p.http || 400, { ok: false, grund: p.fehler });
      // Die Kasse bricht nach 2 Sekunden ab. Die Signatur soll trotzdem fertig werden, damit die
      // naechste Anfrage sie sofort bekommt - deshalb laeuft die Arbeit ueber waitUntil weiter.
      const arbeit = (await ladeVerbund()).signiere(p.daten);
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(arbeit.catch(() => {}));
      const r = await arbeit;
      return antworte(request, r.http, r.body);
    }
    if (pfad === '/warteschlange' && methode === 'GET') return antworte(request, 200, { ok: true, offen: [] });
    if (pfad === '/warteschlange/verarbeiten' && methode === 'POST') return antworte(request, 200, { ok: true, verarbeitet: 0, weiterhinOffen: 0 });
    return antworte(request, 404, { ok: false, grund: 'unbekannt' });
  };
}
