/* KC TSE-Relay (Cloud): Einstieg fuer Cloudflare Workers. */
import { erzeugeRelay } from './relay-kern.js';
import { waehleAnbieter } from './anbieter/register.js';

// Fuer Tests: derselbe Aufbau mit eigenem fetch (Nachbau des Anbieters).
export function erzeugeBearbeiter(env, werkzeug) {
  return erzeugeRelay({ anbieter: waehleAnbieter(env, werkzeug), relayToken: env.RELAY_TOKEN || '', erlaubteHerkunft: env.ERLAUBTE_HERKUNFT || '' });
}

let bearbeiter = null;
export default {
  async fetch(request, env, ctx) {
    try {
      if (!bearbeiter) bearbeiter = erzeugeBearbeiter(env);
      return await bearbeiter(request, ctx);
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, grund: 'dienst_fehler' }), { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
    }
  }
};
