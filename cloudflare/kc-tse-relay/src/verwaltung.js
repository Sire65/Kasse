/* KC TSE-Relay (Cloud): Verwaltung der Anbieter (fuer die Seite im PC-Manager).
 * Eigenes Passwort (VERWALTUNG_TOKEN), getrennt vom Passwort der Kassen. Geheimnisse koennen nur
 * geschrieben, nie gelesen werden: jede Antwort nennt nur, OB ein Geheimnis hinterlegt ist.
 *
 *   GET  /verwaltung/anbieterarten            welche Arten es gibt und welche Felder sie brauchen
 *   GET  /verwaltung/anbieter                 eingetragene Anbieter in ihrer Reihenfolge + Zustand
 *   POST /verwaltung/anbieter/pruefen         Liste pruefen, ohne zu speichern (Auswirkung vorab)
 *   PUT  /verwaltung/anbieter                 Liste speichern (vorheriger Stand bleibt als Wiederherstellungspunkt)
 *   POST /verwaltung/anbieter/zuruecksetzen   vorherigen Stand wiederherstellen
 *   GET  /verwaltung/protokoll                letzte Aenderungen (ohne Geheimnisse)
 */
import { artenListe, baueAnbieter } from './anbieter/register.js';
import { pruefeListe, ohneGeheimnisse } from './konfig-speicher.js';

export function erzeugeVerwaltung({ speicher, werkzeug, verbundNeu, ladeVerbund }) {
  async function zustaende(liste) {
    return Promise.all(liste.map(async (e) => {
      if (!e.aktiv) return { id: e.id, verfuegbar: false, grund: 'ausgeschaltet' };
      const a = baueAnbieter(e, werkzeug);
      const z = a ? await a.zustand().catch(() => ({ verfuegbar: false, grund: 'tse_nicht_erreichbar' })) : { verfuegbar: false, grund: 'art_unbekannt' };
      return { id: e.id, verfuegbar: z.verfuegbar === true, grund: z.grund || '' };
    }));
  }
  const lesen = async (request) => { try { return JSON.parse(await request.text()); } catch (e) { return null; } };

  return async function verwalte(pfad, methode, request) {
    if (pfad === '/verwaltung/anbieterarten' && methode === 'GET') return { http: 200, body: { ok: true, arten: artenListe(), umgebungen: ['TEST', 'LIVE'] } };
    if (pfad === '/verwaltung/anbieter' && methode === 'GET') {
      const k = await speicher.ladeFuerVerwaltung();
      if (k.quelle === 'unlesbar') return { http: 200, body: { ok: true, quelle: 'unlesbar', speicherbar: speicher.bereit, geaendert: null, anbieter: [], zustand: [], gesamt: { verfuegbar: false, grund: 'einstellungen_unlesbar', umgebung: '', aktiv: '' } } };
      const verbund = await ladeVerbund();
      return { http: 200, body: { ok: true, quelle: k.quelle, speicherbar: speicher.bereit, geaendert: k.geaendert, anbieter: ohneGeheimnisse(k.liste), zustand: await verbund.einzelzustand(), gesamt: await verbund.zustand() } };
    }
    if (pfad === '/verwaltung/protokoll' && methode === 'GET') return { http: 200, body: { ok: true, eintraege: await speicher.protokoll() } };
    if (!speicher.bereit) return { http: 503, body: { ok: false, grund: 'verwaltung_nicht_eingerichtet' } };

    if (pfad === '/verwaltung/anbieter/zuruecksetzen' && methode === 'POST') {
      if (!(await speicher.stelleVorherigenHer())) return { http: 409, body: { ok: false, grund: 'kein_vorheriger_stand' } };
      verbundNeu();
      const k = await speicher.lade();
      return { http: 200, body: { ok: true, anbieter: ohneGeheimnisse(k.liste), zustand: await zustaende(k.liste) } };
    }
    const pruefen = pfad === '/verwaltung/anbieter/pruefen' && methode === 'POST';
    if (pruefen || (pfad === '/verwaltung/anbieter' && methode === 'PUT')) {
      const eingabe = await lesen(request);
      const geladen = await speicher.ladeFuerVerwaltung(), bisher = geladen.liste;
      const p = pruefeListe(eingabe && eingabe.anbieter, bisher);
      if (p.fehler) return { http: 400, body: { ok: false, grund: p.fehler, anbieter: p.anbieter, feld: p.feld } };
      const z = await zustaende(p.liste);
      const aktive = p.liste.filter((e) => e.aktiv);
      const auswirkung = { aktive: aktive.length, erreichbar: z.filter((x) => x.verfuegbar).length, umgebung: aktive.length ? aktive[0].umgebung : '', ohneTse: !z.some((x) => x.verfuegbar), ablageUnlesbar: geladen.quelle === 'unlesbar' || undefined };
      if (pruefen) return { http: 200, body: { ok: true, gespeichert: false, auswirkung, anbieter: ohneGeheimnisse(p.liste), zustand: z } };
      // Echtbetrieb und "kein Anbieter erreichbar" brauchen eine ausdrueckliche Bestaetigung.
      if (auswirkung.umgebung === 'LIVE' && eingabe.bestaetigeLive !== true) return { http: 409, body: { ok: false, grund: 'live_nicht_bestaetigt', auswirkung } };
      if (auswirkung.ohneTse && eingabe.bestaetigeOhneTse !== true) return { http: 409, body: { ok: false, grund: 'kein_anbieter_erreichbar', auswirkung, zustand: z } };
      if (auswirkung.ablageUnlesbar && eingabe.bestaetigeUnlesbar !== true) return { http: 409, body: { ok: false, grund: 'einstellungen_unlesbar', auswirkung } };
      await speicher.speichere(p.liste);
      verbundNeu();
      return { http: 200, body: { ok: true, gespeichert: true, auswirkung, anbieter: ohneGeheimnisse(p.liste), zustand: z } };
    }
    return { http: 404, body: { ok: false, grund: 'unbekannt' } };
  };
}
