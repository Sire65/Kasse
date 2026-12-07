// KC-KASSE-AUSGABE-TABLET (Wunsch Hansi 07.12.2026): Ein zweites Tablet im Stand-WLAN zeigt die Bons zum Fertigmachen.
//
// Diese Sammelstelle läuft im Manager-Dienst auf dem Stand-PC und kennt NUR das, was zum Fertigmachen nötig ist:
// Kasse, Bonnummer, Uhrzeit und die Teile (Name, Menge, Spalte Getränke/Speisen/Sonstiges). Keine Preise, keine Zahlart,
// keine Personen. Alles nur im Arbeitsspeicher: nach einem Neustart des Stand-PCs melden die Kassen ihre noch offenen
// Bons beim nächsten Abgleich von selbst nach (Antwort "fehlend").
//
// Entscheidungen (07.12.2026):
//   - Zuordnung frei wählbar: ein Ausgabe-Tablet zeigt eine bestimmte Kasse oder alle ("ALLE").
//   - Ein Ausgabe-Tablet gilt als verbunden, solange es sich regelmäßig meldet (TABLET_FRISCH_MS). Fällt es aus,
//     sieht die Kasse beim nächsten Abgleich "nicht verbunden" und zeigt wieder ihr eigenes großes Fenster.
//   - "Ausgegeben" an einer Stelle gilt auch an der anderen (erledigt-Liste, MAX_ALTER_MS lang gemerkt).
//   - Kassieren hängt nie hiervon ab: die Kasse fragt nur, sie wartet nie auf diese Stelle.
'use strict';

const MAX_ALTER_MS = 12 * 3600 * 1000;   // wie die offenen Bons an der Kasse (kc-fertigmachen.js)
const MAX_JE_KASSE = 30;                  // mehr offene Bons je Kasse sind am Stand nicht realistisch - älteste fallen raus
const MAX_TEILE = 60;
const MAX_TABLETS = 20;
const TABLET_FRISCH_MS = 15000;           // Ausgabe-Tablet fragt alle 2 s; 15 s Ruhe = nicht mehr verbunden
const ALLE = 'ALLE';
const SPALTEN = new Set(['g', 's', 'o']);

function text(wert, max) { return String(wert == null ? '' : wert).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
function kennung(wert) { return text(wert, 40).toUpperCase(); }

// Nur das Nötige übernehmen - alles andere (Preise, Zahlart, Bediener) kommt hier gar nicht erst an.
function teilePruefen(teile) {
  if (!Array.isArray(teile)) return [];
  const aus = [];
  for (const t of teile.slice(0, MAX_TEILE)) {
    const n = text(t && t.n, 60), q = Number(t && t.q);
    if (!n || !(q > 0) || q > 9999) continue;
    aus.push({ n, q: Math.round(q * 1000) / 1000, s: SPALTEN.has(t.s) ? t.s : 'o' });
  }
  return aus;
}

class AusgabeStelle {
  constructor({ uhr = () => Date.now(), kassenListe = () => [] } = {}) {
    this.uhr = uhr;
    this.kassenListe = kassenListe; // () => [{id, name}] - gekoppelte Kassen (für die Auswahl am Ausgabe-Tablet)
    this.bons = new Map();          // "KASSE\u0000BON" -> {kasse, kasseName, bon, zeit, teile, eingang}
    this.erledigt = new Map();      // "KASSE\u0000BON" -> {um, wo}
    this.tablets = new Map();       // tabletId -> {filter, zuletzt}
    this.namen = new Map();         // KASSE -> Anzeigename (aus den Bons)
  }

  _schluessel(kasse, bon) { return `${kennung(kasse)}\u0000${text(bon, 40)}`; }

  _aufraeumen() {
    const jetzt = this.uhr();
    for (const [k, b] of this.bons) if (jetzt - b.eingang > MAX_ALTER_MS) this.bons.delete(k);
    for (const [k, e] of this.erledigt) if (jetzt - e.um > MAX_ALTER_MS) this.erledigt.delete(k);
    for (const [id, t] of this.tablets) if (jetzt - t.zuletzt > MAX_ALTER_MS) this.tablets.delete(id);
  }

  // Bon von einer Kasse (die Kasse kommt aus der Kopplung, nie aus dem Inhalt).
  bonMelden(kasse, daten = {}) {
    this._aufraeumen();
    const k = kennung(kasse), bon = text(daten.bon, 40);
    if (!k || !bon) return { angenommen: false, fehler: 'bon_ungueltig' };
    const sl = this._schluessel(k, bon);
    if (this.erledigt.has(sl)) return { angenommen: false, erledigt: true };
    const teile = teilePruefen(daten.teile);
    if (!teile.length) return { angenommen: false, fehler: 'keine_teile' };
    if (daten.kasseName) this.namen.set(k, text(daten.kasseName, 40));
    if (!this.bons.has(sl)) {
      const zeit = Number.isNaN(Date.parse(daten.zeit)) ? new Date(this.uhr()).toISOString() : new Date(Date.parse(daten.zeit)).toISOString();
      this.bons.set(sl, { kasse: k, bon, zeit, teile, eingang: this.uhr() });
      const eigene = [...this.bons.entries()].filter(([, b]) => b.kasse === k).sort((a, b) => a[1].eingang - b[1].eingang);
      while (eigene.length > MAX_JE_KASSE) this.bons.delete(eigene.shift()[0]);
    }
    return { angenommen: true, verbunden: this.verbunden(k) };
  }

  erledigtMelden(kasse, bon, wo = 'kasse') {
    const k = kennung(kasse), b = text(bon, 40);
    if (!k || !b) return { erledigt: false, fehler: 'bon_ungueltig' };
    const sl = this._schluessel(k, b);
    this.bons.delete(sl);
    if (!this.erledigt.has(sl)) this.erledigt.set(sl, { um: this.uhr(), wo: wo === 'ausgabe' ? 'ausgabe' : 'kasse' });
    return { erledigt: true };
  }

  // Ausgabe-Tablets, die gerade für diese Kasse zuständig sind (Filter "ALLE" oder genau diese Kasse).
  zustaendigeTablets(kasse) {
    const k = kennung(kasse), jetzt = this.uhr();
    return [...this.tablets.values()].filter((t) => jetzt - t.zuletzt <= TABLET_FRISCH_MS && (t.filter === ALLE || t.filter === k)).length;
  }
  verbunden(kasse) { return this.zustaendigeTablets(kasse) > 0; }

  // Abgleich der Kasse: sie nennt ihre offenen Bons; Antwort: welche anderswo ausgegeben wurden, welche hier fehlen
  // (z. B. nach Neustart des Stand-PCs - die Kasse meldet sie dann nach) und ob ein Ausgabe-Tablet zuständig ist.
  abgleich(kasse, offen = []) {
    this._aufraeumen();
    const k = kennung(kasse), erledigt = [], fehlend = [];
    for (const roh of (Array.isArray(offen) ? offen : []).slice(0, 100)) {
      const bon = text(roh, 40); if (!bon) continue;
      const sl = this._schluessel(k, bon);
      if (this.erledigt.has(sl)) erledigt.push(bon);
      else if (!this.bons.has(sl)) fehlend.push(bon);
    }
    const tablets = this.zustaendigeTablets(k);
    return { verbunden: tablets > 0, tablets, erledigt, fehlend };
  }

  // Ausgabe-Tablet fragt (alle 2 s): zählt als Lebenszeichen, Antwort sind die offenen Bons laut Filter, ältester zuerst.
  tabletAbfrage(tabletId, filter) {
    this._aufraeumen();
    const id = text(tabletId, 64) || 'unbekannt';
    const f = kennung(filter) || ALLE;
    if (!this.tablets.has(id) && this.tablets.size >= MAX_TABLETS) {
      const aeltestes = [...this.tablets.entries()].sort((a, b) => a[1].zuletzt - b[1].zuletzt)[0];
      if (aeltestes) this.tablets.delete(aeltestes[0]);
    }
    this.tablets.set(id, { filter: f, zuletzt: this.uhr() });
    const bons = [...this.bons.values()]
      .filter((b) => f === ALLE || b.kasse === f)
      .sort((a, b) => (Date.parse(a.zeit) - Date.parse(b.zeit)) || (a.eingang - b.eingang)) // nach Bonzeit: nachgemeldete Bons reihen sich richtig ein
      .map((b) => ({ kasse: b.kasse, kasseName: this.namen.get(b.kasse) || b.kasse, bon: b.bon, zeit: b.zeit, teile: b.teile }));
    return { filter: f, jetzt: new Date(this.uhr()).toISOString(), kassen: this.kassen(), bons };
  }

  // Auswahl am Ausgabe-Tablet: gekoppelte Kassen plus alle, von denen gerade Bons da sind - mit Zahl offener Bons.
  kassen() {
    const liste = new Map();
    let gekoppelt = [];
    try { gekoppelt = this.kassenListe() || []; } catch (e) { gekoppelt = []; }
    for (const x of gekoppelt) { const id = kennung(x && x.id); if (id) liste.set(id, { id, name: text((x && x.name) || this.namen.get(id) || id, 40), offen: 0 }); }
    for (const b of this.bons.values()) {
      if (!liste.has(b.kasse)) liste.set(b.kasse, { id: b.kasse, name: this.namen.get(b.kasse) || b.kasse, offen: 0 });
      liste.get(b.kasse).offen++;
    }
    return [...liste.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  // Für Diagnose/Tests: nur Zahlen, keine Inhalte.
  uebersicht() {
    const jetzt = this.uhr();
    return { offen: this.bons.size, erledigt: this.erledigt.size, tabletsVerbunden: [...this.tablets.values()].filter((t) => jetzt - t.zuletzt <= TABLET_FRISCH_MS).length };
  }
}

module.exports = { AusgabeStelle, teilePruefen, TABLET_FRISCH_MS, MAX_JE_KASSE, ALLE };
