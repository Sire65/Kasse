/* KC TSE-Relay (Cloud): Register der Anbieterarten.
 * Ein neuer Anbieter (andere Cloud-TSE, anderes System) kommt als eigene Datei dazu und wird hier
 * eingetragen - sonst aendert sich nichts: Verwaltung, Verbund und die Kasse arbeiten nur mit dem,
 * was hier steht. Jede Art nennt ihre Eingabefelder (die Verwaltungsseite baut daraus das Formular)
 * und einen Bauer. Ein gebauter Anbieter liefert:
 *   zustand()        -> { verfuegbar, grund, umgebung }
 *   signiere(daten)  -> { http, body, unklar? }   body nach der Schnittstelle der Kasse;
 *                       unklar = es ist offen, ob der Anbieter den Vorgang schon signiert hat */
import { erzeugeFiskaly, FELDER as FISKALY_FELDER } from './fiskaly.js';
import { erzeugeRelayAnbieter, FELDER as RELAY_FELDER } from './relay.js';

export const ANBIETERARTEN = {
  fiskaly: { bezeichnung: 'fiskaly SIGN DE (Cloud-TSE)', felder: FISKALY_FELDER, bauer: erzeugeFiskaly, geprueft: 'nur mit Nachbau' },
  relay: { bezeichnung: 'Anderer Dienst mit KC-Schnittstelle (z. B. TSE-Stick)', felder: RELAY_FELDER, bauer: erzeugeRelayAnbieter, geprueft: 'nur mit Nachbau' }
};

export function artenListe() {
  return Object.entries(ANBIETERARTEN).map(([art, a]) => ({ art, bezeichnung: a.bezeichnung, geprueft: a.geprueft, felder: a.felder }));
}

export function baueAnbieter(eintrag, werkzeug) {
  const art = Object.hasOwn(ANBIETERARTEN, String(eintrag.art)) ? ANBIETERARTEN[eintrag.art] : null;
  if (!art) return null;
  return art.bauer({ umgebung: eintrag.umgebung, ...(eintrag.einstellung || {}), ...(eintrag.geheim || {}) }, werkzeug);
}
