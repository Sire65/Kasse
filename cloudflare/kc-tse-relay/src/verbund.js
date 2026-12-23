/* KC TSE-Relay (Cloud): Verbund mehrerer Anbieter mit automatischem Wechsel.
 * Die Anbieter stehen in einer Reihenfolge. Signiert wird beim ersten, der erreichbar ist. Faellt
 * einer aus, uebernimmt der naechste; der ausgefallene wird 30 Sekunden lang nicht gefragt.
 *
 * Schutz vor doppeltem Signieren: Hat nicht der erste Anbieter signiert (oder war bei einem frueheren
 * Anbieter offen, ob er schon signiert hat), wird je Vorgang gemerkt, wer signiert hat. Eine
 * Wiederholung geht dann nur noch an diesen Anbieter. */
const SPERRE_MS = 30000;

export function erzeugeVerbund({ eintraege, merker = null, jetzt = Date.now }) {
  const gesperrtBis = new Map();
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
    const alle = await einzelzustand();
    const erster = alle.find((z) => z.verfuegbar && !z.pausiert) || alle.find((z) => z.verfuegbar);
    return { verfuegbar: !!erster, grund: erster ? '' : (alle[0].grund || 'tse_nicht_erreichbar'), umgebung, aktiv: erster ? erster.id : '', ersatzbetrieb: !!erster && erster.id !== eintraege[0].id };
  }

  async function signiere(daten) {
    if (!eintraege.length) return { http: 503, body: { ok: false, grund: 'tse_nicht_eingerichtet', inWarteschlangeGestellt: false } };
    const mehrere = eintraege.length > 1;
    const m = mehrere && merker ? await merker.lies(daten.transaktionId).catch(() => null) : null;
    let folge = eintraege.filter(frei);
    if (!folge.length) folge = eintraege;                 // alle pausiert: trotzdem versuchen
    if (m && m.signiertBei) {
      const e = eintraege.find((x) => x.id === m.signiertBei);
      // Der Vorgang ist dort schon signiert. Woanders wird er nicht noch einmal signiert.
      if (!e) return { http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false, hinweis: 'signiert_bei_entferntem_anbieter' } };
      folge = [e];
    }
    const unklar = new Set((m && m.unklarBei) || []);
    let letzte = null;
    for (const e of folge) {
      const r = await e.anbieter.signiere(daten).catch(() => ({ http: 503, body: { ok: false, grund: 'tse_nicht_erreichbar', inWarteschlangeGestellt: false }, unklar: true }));
      if (r.http === 200) {
        unklar.delete(e.id);
        if (mehrere && merker && (e.id !== eintraege[0].id || unklar.size)) await merker.schreibe(daten.transaktionId, { signiertBei: e.id, unklarBei: [...unklar] }).catch(() => {});
        return { http: 200, body: { ...r.body, anbieter: e.id, ersatzbetrieb: e.id !== eintraege[0].id || undefined } };
      }
      if (r.http === 503) { gesperrtBis.set(e.id, jetzt() + SPERRE_MS); if (r.unklar) unklar.add(e.id); letzte = letzte && letzte.http === 409 ? letzte : r; continue; }
      if (r.http === 409) { letzte = r; continue; }      // Kasse dort nicht angemeldet: naechster Anbieter
      return { http: r.http, body: r.body };              // inhaltlich abgelehnt: ein anderer Anbieter aendert daran nichts
    }
    // Ohne Merker laesst sich ein unklarer Ausgang nicht festhalten; die naechste Anfrage beginnt wieder vorn.
    return { http: letzte.http, body: letzte.body };
  }

  return { name: 'verbund', zustand, einzelzustand, signiere };
}
