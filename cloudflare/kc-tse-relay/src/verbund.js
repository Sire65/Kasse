/* KC TSE-Relay (Cloud): Verbund mehrerer Anbieter mit automatischem Wechsel.
 * Die Anbieter stehen in einer Reihenfolge. Signiert wird beim ersten, der erreichbar ist. Faellt
 * einer aus, uebernimmt der naechste; der ausgefallene wird 30 Sekunden lang nicht gefragt.
 *
 * Schutz vor doppeltem Signieren: Hat nicht der erste Anbieter signiert (oder war bei einem frueheren
 * Anbieter offen, ob er schon signiert hat), wird je Vorgang gemerkt, wer signiert hat. Eine
 * Wiederholung geht dann nur noch an diesen Anbieter.
 *
 * T2 (r196): Der Merker wird immer gelesen, auch wenn nur noch ein Anbieter eingeschaltet ist, und beim Ersatzanbieter
 * VOR dem Signieren geschrieben. Laesst er sich nicht lesen oder schreiben, wird nicht signiert (503) - die Kasse fragt
 * erneut. Grenze: Das Cloudflare-KV braucht bis zu einer Minute, bis ein Merker an jedem Ort sichtbar ist. */
const SPERRE_MS = 30000;
const AUSFALL_GILT_MS = 10000;   // T9: "nicht verfuegbar" gilt 10 Sekunden, sonst fragt jede /health-Anfrage alle Anbieter

export function erzeugeVerbund({ eintraege, merker = null, jetzt = Date.now }) {
  const gesperrtBis = new Map();
  let ausfall = null;       // { bis, zustand }
  const frei = (e) => (gesperrtBis.get(e.id) || 0) <= jetzt();
  const umgebung = eintraege.length ? eintraege[0].umgebung : '';

  async function einzelzustand() {
    return Promise.all(eintraege.map(async (e, i) => {
      const z = await e.anbieter.zustand().catch(() => ({ verfuegbar: false, grund: 'tse_nicht_erreichbar' }));
      return { id: e.id, art: e.art, name: e.name, rang: i + 1, umgebung: e.umgebung, verfuegbar: z.verfuegbar === true, grund: z.grund || '', pausiert: !frei(e) };
    }));
  }
  async function zustand() {
    if (!eintraege.length) return { verfuegbar: false, grund: 'nicht_eingerichtet', umgebung: '', aktiv: '' };
    if (ausfall && ausfall.bis > jetzt()) return ausfall.zustand;
    const alle = await einzelzustand();
    const erster = alle.find((z) => z.verfuegbar && !z.pausiert) || alle.find((z) => z.verfuegbar);
    const z = { verfuegbar: !!erster, grund: erster ? '' : (alle[0].grund || 'tse_nicht_erreichbar'), umgebung, aktiv: erster ? erster.id : '', ersatzbetrieb: !!erster && erster.id !== eintraege[0].id };
    ausfall = erster ? null : { bis: jetzt() + AUSFALL_GILT_MS, zustand: z };
    return z;
  }

  async function signiere(daten) {
    if (!eintraege.length) return { http: 503, body: { ok: false, grund: 'tse_nicht_eingerichtet', inWarteschlangeGestellt: false } };
    const ohneMerker = { http: 503, body: { ok: false, grund: 'merker_nicht_verfuegbar', inWarteschlangeGestellt: false } };
    let m = null;
    if (merker) { try { m = await merker.lies(daten.transaktionId); } catch (e) { return ohneMerker; } }
    let folge = eintraege.filter(frei);
    if (!folge.length) folge = eintraege;                 // alle pausiert: trotzdem versuchen
    if (m && m.signiertBei) {
      const e = eintraege.find((x) => x.id === m.signiertBei);
      // Der Vorgang ist dort schon signiert. Woanders wird er nicht noch einmal signiert.
      if (!e) return { http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false, hinweis: 'signiert_bei_entferntem_anbieter' } };
      folge = [e];
    }
    const unklar = new Set((m && m.unklarBei) || []);
    let letzte = null, vorgemerkt = '';
    for (const e of folge) {
      // Signiert gleich nicht der erste Anbieter (oder ist bei einem anderen offen, ob er schon signiert hat), steht das
      // VORHER im Merker. Geht die Antwort verloren, fragt die Wiederholung denselben Anbieter.
      const andere = [...unklar].filter((x) => x !== e.id);
      if (merker && (e.id !== eintraege[0].id || andere.length) && !(m && m.signiertBei === e.id)) {
        try { await merker.schreibe(daten.transaktionId, { signiertBei: e.id, unklarBei: andere }); vorgemerkt = e.id; } catch (x) { return ohneMerker; }
      }
      const r = await e.anbieter.signiere(daten).catch(() => ({ http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false }, unklar: true }));
      if (r.http === 200) {
        ausfall = null;
        return { http: 200, body: { ...r.body, anbieter: e.id, ersatzbetrieb: e.id !== eintraege[0].id || undefined } };
      }
      if (r.http === 503) { gesperrtBis.set(e.id, jetzt() + SPERRE_MS); if (r.unklar) { unklar.add(e.id); if (vorgemerkt === e.id) break; } letzte = letzte && letzte.http === 409 ? letzte : r; continue; }
      if (r.http === 409) { letzte = r; continue; }      // Kasse dort nicht angemeldet: naechster Anbieter
      return { http: r.http, body: r.body };              // inhaltlich abgelehnt: ein anderer Anbieter aendert daran nichts
    }
    // Keiner hat signiert. Ein Vormerken ohne unklaren Ausgang wird aufgehoben, damit die naechste Anfrage wieder vorn beginnt.
    if (vorgemerkt && !unklar.has(vorgemerkt)) await merker.schreibe(daten.transaktionId, { signiertBei: '', unklarBei: [...unklar] }).catch(() => {});
    return letzte ? { http: letzte.http, body: letzte.body } : { http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false } };
  }

  return { name: 'verbund', zustand, einzelzustand, signiere };
}
