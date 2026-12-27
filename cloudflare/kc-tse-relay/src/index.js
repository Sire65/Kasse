/* KC TSE-Relay (Cloud): Einstieg fuer Cloudflare Workers. */
import { erzeugeRelay } from './relay-kern.js';
import { baueAnbieter } from './anbieter/register.js';
import { erzeugeKonfigSpeicher } from './konfig-speicher.js';
import { erzeugeVerbund } from './verbund.js';
import { erzeugeVerwaltung } from './verwaltung.js';

const KONFIG_GILT_MS = 30000;

// werkzeug = { fetchFn, jetzt } - in Tests der Nachbau des Anbieters.
export function erzeugeBearbeiter(env, werkzeug = {}) {
  const jetzt = werkzeug.jetzt || Date.now;
  const speicher = erzeugeKonfigSpeicher(env, { jetzt });
  let verbund = null, geladen = 0;
  // Die Einstellungen werden hoechstens alle 30 Sekunden neu gelesen; eine Aenderung in der Verwaltung gilt sofort.
  async function ladeVerbund() {
    if (verbund && jetzt() - geladen < KONFIG_GILT_MS) return verbund;
    const k = await speicher.lade();
    const eintraege = k.liste.filter((e) => e.aktiv).map((e) => ({ id: e.id, art: e.art, name: e.name, umgebung: e.umgebung, anbieter: baueAnbieter(e, werkzeug) })).filter((e) => e.anbieter);
    verbund = erzeugeVerbund({ eintraege, merker: speicher.merker, jetzt }); geladen = jetzt();
    return verbund;
  }
  const verwalte = erzeugeVerwaltung({ speicher, werkzeug, ladeVerbund, verbundNeu: () => { verbund = null; } });
  return erzeugeRelay({ ladeVerbund, relayToken: env.RELAY_TOKEN || '', verwaltungToken: env.VERWALTUNG_TOKEN || '', verwalte, erlaubteHerkunft: env.ERLAUBTE_HERKUNFT || '', jetzt });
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
