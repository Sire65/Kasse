/* KC TSE-Relay (Cloud): Ablage der Anbieter-Einstellungen.
 * Liegt verschluesselt (AES-GCM) im Cloudflare-KV. Der Schluessel dazu steht nur als Geheimnis am
 * Worker (KONFIG_SCHLUESSEL), nie im KV und nie im Repository. Ohne KV gilt ersatzweise genau EIN
 * Anbieter aus den Umgebungsvariablen (FISKALY_*), wie in Version 0.1.0. */
import { ANBIETERARTEN } from './anbieter/register.js';

const ORT = 'anbieter-konfig-v1', ORT_VORHER = 'anbieter-konfig-v1-vorher', ORT_PROTOKOLL = 'protokoll-v1';
const MAX_ANBIETER = 5, MAX_PROTOKOLL = 50;
const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function schluessel(geheimnis) {
  const roh = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kc-tse-relay-konfig:' + geheimnis));
  return crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function verschluessle(geheimnis, wert) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const daten = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(geheimnis), new TextEncoder().encode(JSON.stringify(wert)));
  return JSON.stringify({ v: 1, iv: b64(iv), daten: b64(new Uint8Array(daten)) });
}
async function entschluessle(geheimnis, text) {
  const p = JSON.parse(text);
  const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(p.iv) }, await schluessel(geheimnis), bytes(p.daten));
  return JSON.parse(new TextDecoder().decode(klar));
}

// Prueft und ordnet eine eingereichte Liste. Leere Geheimfelder uebernehmen den bisherigen Wert.
export function pruefeListe(eingabe, bisher = []) {
  if (!Array.isArray(eingabe)) return { fehler: 'liste_fehlt' };
  if (eingabe.length > MAX_ANBIETER) return { fehler: 'zu_viele_anbieter' };
  const liste = [], kennungen = new Set();
  for (const roh of eingabe) {
    if (!roh || typeof roh !== 'object') return { fehler: 'eintrag_unlesbar' };
    const id = String(roh.id || '');
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || kennungen.has(id)) return { fehler: 'kennung_ungueltig', anbieter: id };
    kennungen.add(id);
    const art = Object.hasOwn(ANBIETERARTEN, String(roh.art)) ? ANBIETERARTEN[roh.art] : null;   // T8: "constructor" ist keine Art
    if (!art) return { fehler: 'art_unbekannt', anbieter: id };
    const umgebung = String(roh.umgebung || '').toUpperCase();
    if (umgebung !== 'TEST' && umgebung !== 'LIVE') return { fehler: 'umgebung_fehlt', anbieter: id };
    const alt = bisher.find((b) => b.id === id && b.art === roh.art) || {};
    const e = { id, art: roh.art, name: String(roh.name || id).slice(0, 60), aktiv: roh.aktiv === true, umgebung, einstellung: {}, geheim: {} };
    // T7: Ein hinterlegtes Geheimnis gehoert zu der Adresse, fuer die es eingegeben wurde. Neue Adresse = neu eingeben.
    const neueAdresse = art.felder.some((f) => f.bindetGeheimnis && String((roh.einstellung || {})[f.name] || '').trim() !== String((alt.einstellung || {})[f.name] || ''));
    for (const f of art.felder) {
      const ziel = f.geheim ? e.geheim : e.einstellung, quelle = (f.geheim ? roh.geheim : roh.einstellung) || {};
      let w = typeof quelle[f.name] === 'string' ? quelle[f.name].trim() : '';
      if (!w && f.geheim && (alt.geheim || {})[f.name]) { if (neueAdresse) return { fehler: 'geheimnis_neu_eingeben', anbieter: id, feld: f.name }; w = alt.geheim[f.name]; }
      if (w.length > 500) return { fehler: 'feld_zu_lang', anbieter: id, feld: f.name };
      if (w) ziel[f.name] = w;
      else if (f.pflicht && e.aktiv) return { fehler: 'pflichtfeld_fehlt', anbieter: id, feld: f.name };
    }
    liste.push(e);
  }
  // Test und Echtbetrieb duerfen sich nie gegenseitig vertreten.
  if (new Set(liste.filter((e) => e.aktiv).map((e) => e.umgebung)).size > 1) return { fehler: 'test_und_live_gemischt' };
  return { liste };
}

// Sicht ohne Geheimnisse - nur ob sie hinterlegt sind.
export function ohneGeheimnisse(liste) {
  return liste.map((e, i) => ({ id: e.id, art: e.art, name: e.name, aktiv: e.aktiv, umgebung: e.umgebung, rang: i + 1, einstellung: { ...e.einstellung },
    geheimHinterlegt: Object.fromEntries(((ANBIETERARTEN[e.art] || {}).felder || []).filter((f) => f.geheim).map((f) => [f.name, !!(e.geheim || {})[f.name]])) }));
}

export function erzeugeKonfigSpeicher(env, { jetzt = Date.now } = {}) {
  const kv = env.TSE_KONFIG || null, geheimnis = env.KONFIG_SCHLUESSEL || '';
  const bereit = !!(kv && geheimnis);

  function ausUmgebung() {
    if (!env.FISKALY_API_KEY && !env.FISKALY_TSS_ID) return [];
    return [{ id: 'umgebung', art: String(env.TSE_ANBIETER || 'fiskaly').toLowerCase(), name: 'aus Umgebungsvariablen', aktiv: true, umgebung: String(env.FISKALY_UMGEBUNG || 'TEST').toUpperCase(),
      einstellung: { tssId: env.FISKALY_TSS_ID || '', ...(env.FISKALY_BASIS_ADRESSE ? { basisAdresse: env.FISKALY_BASIS_ADRESSE } : {}) }, geheim: { apiKey: env.FISKALY_API_KEY || '', apiSecret: env.FISKALY_API_SECRET || '' } }];
  }
  async function lies(ort = ORT) {
    if (!bereit) return null;
    const text = await kv.get(ort);
    return text ? entschluessle(geheimnis, text) : null;
  }
  async function lade() {
    const k = await lies();
    return k ? { quelle: 'verwaltung', geaendert: k.geaendert, liste: k.liste || [] } : { quelle: 'umgebung', geaendert: null, liste: ausUmgebung() };
  }
  // T6: fuer die Verwaltung - eine unlesbare Ablage (anderer Schluessel, beschaedigt) sperrt niemanden aus.
  async function ladeFuerVerwaltung() {
    try { return await lade(); } catch (e) { return { quelle: 'unlesbar', geaendert: null, liste: [] }; }
  }
  async function protokolliere(eintrag) {
    let alt; try { alt = JSON.parse((await kv.get(ORT_PROTOKOLL)) || '[]'); } catch (e) { alt = []; }
    if (!Array.isArray(alt)) alt = [];
    alt.push({ zeit: new Date(jetzt()).toISOString(), ...eintrag });
    await kv.put(ORT_PROTOKOLL, JSON.stringify(alt.slice(-MAX_PROTOKOLL)));
  }
  const kurz = (liste) => liste.map((e) => `${e.id}:${e.art}:${e.umgebung}:${e.aktiv ? 'aktiv' : 'aus'}`);
  async function speichere(liste) {
    const vorher = await kv.get(ORT);
    if (vorher) await kv.put(ORT_VORHER, vorher);               // Wiederherstellungspunkt
    await kv.put(ORT, await verschluessle(geheimnis, { geaendert: new Date(jetzt()).toISOString(), liste }));
    await protokolliere({ aktion: 'anbieter_gespeichert', stand: kurz(liste) });
  }
  async function stelleVorherigenHer() {
    const vorher = await kv.get(ORT_VORHER);
    if (!vorher) return false;
    try { await entschluessle(geheimnis, vorher); } catch (e) { return false; }   // ein unlesbarer Stand hilft nicht weiter
    const jetztStand = await kv.get(ORT);
    await kv.put(ORT, vorher);
    if (jetztStand) await kv.put(ORT_VORHER, jetztStand);
    await protokolliere({ aktion: 'vorheriger_stand_wiederhergestellt', stand: kurz((await lies()).liste || []) });
    return true;
  }
  const protokoll = async () => { if (!bereit) return []; try { const p = JSON.parse((await kv.get(ORT_PROTOKOLL)) || '[]'); return Array.isArray(p) ? p : []; } catch (e) { return []; } };

  // Merker je Vorgang: wo wurde signiert, wenn es nicht der erste Anbieter war. Verhindert doppeltes Signieren nach einem Wechsel.
  const merker = kv ? {
    // Ein Lesefehler wird gemeldet, nicht als "kein Merker" ausgegeben (T2).
    lies: async (txId) => JSON.parse((await kv.get('tx:' + txId)) || 'null'),
    schreibe: (txId, wert) => kv.put('tx:' + txId, JSON.stringify(wert), { expirationTtl: 60 * 60 * 24 * 400 })
  } : null;

  return { bereit, lade, ladeFuerVerwaltung, speichere, stelleVorherigenHer, protokoll, merker };
}
