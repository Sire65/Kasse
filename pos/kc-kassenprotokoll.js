// KC-KASSENPROTOKOLL (17.12.2026, Betreiber): die Meldungen der Info-Zeile als Kassenprotokoll festhalten.
//
// WAS: Jede Meldung, die oben in der Info-Zeile erscheint, wird mit Uhrzeit, Bediener und Art gemerkt und in
// kleinen Bündeln über den vorhandenen Meldeweg an den Dienst am Stand-PC gegeben. Dort ist das Protokoll im
// PC-Manager zu sehen (Filter nach Kasse, Tag, Bediener, Art, Ereignis).
//
// SPARSAM (ausdrücklicher Wunsch):
//   - Reine Bedien-Routine wird NICHT gespeichert (Artikel in den Warenkorb, Menge geändert, Schein/Münze
//     angetippt, Seite geblättert, „Verkauf abgeschlossen“ – die Verkäufe selbst stehen ohnehin in den Umsatzdaten).
//     Warnungen und Fehler werden IMMER gespeichert.
//   - Dieselbe Meldung mehrmals hintereinander: eine Zeile mit Zähler.
//   - Text höchstens 140 Zeichen, gesendet wird höchstens einmal pro Minute in Bündeln.
//
// NICHT im Protokoll: Schulungskasse und Testmodus. Texte von Nachrichten an Kassen oder Mitglieder laufen
// nicht über die Info-Zeile (eigenes Fenster) und werden hier nicht erfasst.
//
// Gesendet wird erst, wenn der Dienst am Stand-PC das Protokoll kennt (state.master.kassenprotokoll === true,
// kommt mit den Stammdaten). Ein älterer Dienst würde die Meldung endgültig abweisen.
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const KEY = 'kc_kassenprotokoll_v1';
  const MAX_WARTEND = 400;        // mehr merkt sich die Kasse nicht (Speicher des Tablets)
  const MAX_TEXT = 140;
  const BUENDEL_ZEILEN = 25, BUENDEL_BYTES = 6000;   // der Dienst nimmt höchstens 8192 Bytes je Meldung
  const TAKT_MS = 60000;
  const GLEICH_MS = 60000;        // gleiche Meldung innerhalb dieser Zeit: Zähler statt neuer Zeile

  // Reine Bedien-Routine – nur wenn die Meldung KEINE Warnung und KEIN Fehler ist.
  const ROUTINE = [
    /wurde dem Einkaufswagen hinzugefügt$/, /wurde hinzugefügt$/, /vollständig hinzugefügt$/, / – (Package-)?Menge jetzt /,
    /: Menge auf .+ gesetzt$/, /über Zahlenblock gewählt$/, /^Artikelseite \d+ von \d+$/, / hinzugefügt · gegeben /,
    / zurückgenommen · gegeben /, /^Gegeben .+ · Rückgeld /, /^(Verkauf|Training) abgeschlossen · bereit/,
    /^Einkaufswagen (geöffnet|geschlossen)/, / gescannt \(/, /: (ganze|½) Portion gewählt$/
  ];
  const sicher = (fn, sonst) => { try { return fn(); } catch (e) { return sonst; } };
  const kurzTyp = t => (t === 'error' ? 'F' : t === 'warning' || t === 'warn' ? 'W' : t === 'info' ? 'I' : 'E');   // Fehler, Warnung, Info, Erfolg
  const istRoutine = (text, typ) => (typ === 'E' || typ === 'I') && ROUTINE.some(r => r.test(text));

  function lade() {
    const d = sicher(() => JSON.parse(localStorage.getItem(KEY) || '{}'), {}) || {};
    return { z: Array.isArray(d.z) ? d.z : [], verloren: Number(d.verloren) || 0 };
  }
  function sichere(d) { sicher(() => localStorage.setItem(KEY, JSON.stringify(d))); }
  let speicher = lade();
  let schreibTimer = null;
  function spaeterSichern() { if (schreibTimer) return; schreibTimer = setTimeout(() => { schreibTimer = null; sichere(speicher); }, 1500); }

  function aus() {   // nicht protokollieren: Testmodus, Schulungskasse, Rechner (speichert grundsätzlich nichts)
    return sicher(() => state.master.trainingMode === true, false) || /\/(schulung|rechner)\//.test(location.pathname);
  }
  function bediener() { return String(sicher(() => state.master.operatorName, '') || '').slice(0, 40); }

  // Eine Meldung der Info-Zeile aufnehmen. Zeile: [ZeitMs, Art, Bediener, Text, Anzahl]
  function aufnehmen(text, art) {
    if (aus()) return;
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    if (!t) return;
    const typ = kurzTyp(art);
    if (istRoutine(t, typ)) return;
    const jetzt = Date.now(), wer = bediener();
    const letzte = speicher.z[speicher.z.length - 1];
    if (letzte && letzte[1] === typ && letzte[2] === wer && letzte[3] === t && jetzt - letzte[0] < GLEICH_MS) { letzte[4] = (letzte[4] || 1) + 1; return spaeterSichern(); }
    speicher.z.push([jetzt, typ, wer, t, 1]);
    if (speicher.z.length > MAX_WARTEND) { const weg = speicher.z.length - MAX_WARTEND; speicher.z.splice(0, weg); speicher.verloren += weg; }
    spaeterSichern();
  }

  // In die eine Stelle einhängen, durch die jede Meldung der Info-Zeile läuft (KCMessageCore.add).
  function einhaengen() {
    const kern = global.KCMessageCore;
    if (!kern || typeof kern.add !== 'function' || kern.add.kcProtokoll) return !!kern;
    const original = kern.add;
    const neu = function (text, art) { const e = original.apply(this, arguments); sicher(() => aufnehmen(text, e ? e.type : art)); return e; };
    neu.kcProtokoll = true;
    kern.add = neu;
    return true;
  }

  // ---- Senden ----------------------------------------------------------------------------------
  let sendetGerade = false;
  async function senden() {
    if (sendetGerade || aus()) return;
    const melden = global.KCMeldeweg && global.KCMeldeweg.ueberCompanion;
    if (typeof melden !== 'function') return;
    if (sicher(() => state.master.kassenprotokoll, null) !== true) return;   // Dienst kennt das Protokoll (noch) nicht
    sendetGerade = true;
    try {
      // Höchstens 4 Bündel je Takt – Verkäufe gehen über denselben Weg und haben Vorrang.
      for (let runde = 0; runde < 4 && speicher.z.length; runde++) {
        const kasse = String(sicher(() => state.master.registerId, '') || '');
        const teil = []; let bytes = 0;
        for (const z of speicher.z) {
          const b = JSON.stringify(z).length + 1;
          if (teil.length && (teil.length >= BUENDEL_ZEILEN || bytes + b > BUENDEL_BYTES)) break;
          teil.push(z); bytes += b;
        }
        // Die letzte Zeile kann noch hochgezählt werden – erst senden, wenn sie zur Ruhe gekommen ist.
        if (teil.length === speicher.z.length && Date.now() - teil[teil.length - 1][0] < 3000) { if (teil.length === 1) break; teil.pop(); }
        const paket = { registerId: kasse, z: teil };
        if (speicher.verloren) paket.verloren = speicher.verloren;
        if ((await melden('register_log', paket)) !== true) break;
        speicher.z.splice(0, teil.length); speicher.verloren = 0; sichere(speicher);
      }
    } catch (e) { /* beim nächsten Takt erneut */ }
    sendetGerade = false;
  }

  if (!einhaengen()) { let n = 0; const t = setInterval(() => { if (einhaengen() || ++n > 40) clearInterval(t); }, 250); }
  setInterval(senden, TAKT_MS);
  global.addEventListener('online', senden);
  global.addEventListener('pagehide', () => sichere(speicher));

  global.KCKassenprotokoll = { version: VERSION, senden, wartend: () => speicher.z.map(z => z.slice()), verloren: () => speicher.verloren, istRoutine: (t, art) => istRoutine(String(t), kurzTyp(art)) };
})(window);
