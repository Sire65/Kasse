/* KC TSE-Relay (Cloud): Register der TSE-Anbieter. Ein weiterer Anbieter (z. B. Stick am Mini-PC,
 * andere Cloud-TSE) kommt als eigene Datei dazu und wird hier eingetragen. Jeder Anbieter liefert:
 *   zustand()        -> { verfuegbar, grund, umgebung }
 *   signiere(daten)  -> { http, body }   (body nach der Schnittstelle der Kasse) */
import { erzeugeFiskaly } from './fiskaly.js';

const ANBIETER = { fiskaly: erzeugeFiskaly };

export function waehleAnbieter(einstellung, werkzeug) {
  const name = String(einstellung.TSE_ANBIETER || '').toLowerCase();
  const bauer = ANBIETER[name];
  if (!bauer) {
    return {
      name: name || 'keiner', umgebung: '', eingerichtet: false,
      zustand: async () => ({ verfuegbar: false, grund: 'anbieter_unbekannt', umgebung: '' }),
      signiere: async () => ({ http: 503, body: { ok: false, grund: 'tse_nicht_eingerichtet', inWarteschlangeGestellt: false } })
    };
  }
  return bauer(einstellung, werkzeug);
}
