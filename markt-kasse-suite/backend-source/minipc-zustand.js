// KC MarktKasse – Zustand des Mini-PCs für das Infofenster im PC-Manager (KC-PCM-LED-DETAILS, Stufe 1) · 12.12.2026
//
// Wunsch Hansi: „Ein Klick auf eine LED öffnet ein Infofenster: oben der Zustand in Klartext und seit wann, in der Mitte die
// Messwerte.“ Für den Mini-PC: Version und läuft seit wann, Verbindung nach Hause, Router (4G-Verbrauch), Prozessor,
// Arbeitsspeicher, freier Festplattenplatz, Feierabend-Uhrzeit.
//
// Diese Werte stehen in GET /stand-geraete (Feld miniPc) des Manager-Dienstes. Die Stand-Brücke spiegelt /stand-geraete schon
// (KC-PCM-LIVE-LEDS Stufe 4), deshalb sieht der PC-Manager zu Hause dieselben Werte mit ihrem Alter, ohne zusätzliche
// Supabase-Anfrage. KEIN Parallel-Core: die Werte kommen aus den vorhandenen Bausteinen (Stand-Brücke, Router-Zähler,
// Feierabend). Neu ist nur das Messen von Prozessor, Speicher und Platte (Node-Bordmittel, keine Bibliothek, keine Kosten).
//
// Nur Technik (Regel 15/19): keine Zugangsdaten, keine Stand-ID, keine Supabase-Adresse, keine Beträge, keine Inhalte.
// Unbekannt bleibt null (Regel 11): Ein Wert, der sich nicht messen lässt, wird nie zu 0 oder „OK“.
'use strict';
const os = require('os');
const fs = require('fs');

const MB = 1024 * 1024;
const GB = 1024 * MB;
const runde = (x, n = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : null);

// Prozessor-Auslastung: Unterschied der Rechenzeiten aller Kerne seit der letzten Messung (os.loadavg ist unter Windows
// immer 0). Der PC-Manager fragt alle 5 s – das ergibt die Auslastung der letzten 5 s. Die erste Messung hat keinen
// Vergleich: dann null (unbekannt), nicht 0 %.
function cpuMesser(lesen = () => os.cpus()) {
  let vorher = null;
  const summe = () => {
    let leer = 0, gesamt = 0;
    for (const k of lesen() || []) {
      const t = (k && k.times) || {};
      const g = (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.idle || 0) + (t.irq || 0);
      leer += t.idle || 0; gesamt += g;
    }
    return { leer, gesamt };
  };
  return function messen() {
    let jetzt;
    try { jetzt = summe(); } catch (e) { return null; }
    const alt = vorher; vorher = jetzt;
    if (!alt || jetzt.gesamt <= alt.gesamt) return null;
    const anteil = 1 - (jetzt.leer - alt.leer) / (jetzt.gesamt - alt.gesamt);
    return Math.max(0, Math.min(100, Math.round(anteil * 100)));
  };
}

function speicher({ frei = os.freemem, gesamt = os.totalmem } = {}) {
  try {
    const f = Number(frei()), g = Number(gesamt());
    if (!(g > 0) || !(f >= 0)) return null;
    return { freiMB: Math.round(f / MB), gesamtMB: Math.round(g / MB), belegtProzent: Math.round((1 - f / g) * 100) };
  } catch (e) { return null; }
}

// Freier Platz auf dem Laufwerk des Datenordners (dort liegen Datenbank, Protokolle und Merkstellen).
function platte(ordner, statfs = fs.statfsSync) {
  try {
    if (typeof statfs !== 'function' || !ordner) return null;
    const s = statfs(ordner);
    const frei = Number(s.bavail) * Number(s.bsize), gesamt = Number(s.blocks) * Number(s.bsize);
    if (!(gesamt > 0) || !(frei >= 0)) return null;
    return { freiGB: runde(frei / GB), gesamtGB: runde(gesamt / GB), freiProzent: Math.round(frei / gesamt * 100) };
  } catch (e) { return null; }
}

// Verbindung nach Hause: nur die Zustandswerte von standBruecke.status(), keine Zugangs- oder Adressangaben.
function standBrueckeKurz(sb) {
  if (!sb || typeof sb.status !== 'function') return null;
  const s = sb.status() || {};
  return { eingerichtet: !!s.eingerichtet, verbunden: s.verbunden === true ? true : s.verbunden === false ? false : null, haengt: !!s.haengt,
    letzterErfolg: s.letzterErfolg || null, letzterVersuch: s.letzterVersuch || null, rueckstand: Number.isFinite(Number(s.rueckstand)) ? Number(s.rueckstand) : null,
    leitung: !!s.leitung, meldung: s.meldung && s.meldung.titel ? String(s.meldung.titel).slice(0, 200) : null };
}

function feierabendKurz(fa) {
  if (!fa || typeof fa.status !== 'function') return null;
  const s = fa.status() || {};
  return { uhrzeit: (s.einstellungen && s.einstellungen.uhrzeit) || null, sicherheitsnetz: !!(s.einstellungen && s.einstellungen.sicherheitsnetz),
    naechsteAbschaltung: (s.sicherheitsnetz && s.sicherheitsnetz.naechsteAbschaltung) || null,
    verschobenBis: (s.sicherheitsnetz && s.sicherheitsnetz.verschoben) || null, laeuft: !!s.plan };
}

// Baut das Feld miniPc. Jede Quelle für sich abgesichert: Fehlt eine (noch nicht gestartet, ältere Fassung), ist nur sie null.
function erstelleMiniPcZustand({ gestartetUm, datenOrdner, cpu = cpuMesser(), quellen = () => ({}) } = {}) {
  const sicher = (f) => { try { return f(); } catch (e) { return null; } };
  return function miniPcZustand(jetzt = Date.now()) {
    const q = sicher(quellen) || {};
    return {
      gestartetUm: gestartetUm ? new Date(gestartetUm).toISOString() : null,
      laeuftSeitSek: gestartetUm ? Math.max(0, Math.round((jetzt - gestartetUm) / 1000)) : null,
      system: { cpuProzent: sicher(cpu), speicher: sicher(() => speicher()), platte: sicher(() => platte(datenOrdner)) },
      standBruecke: sicher(() => standBrueckeKurz(q.standBruecke)),
      router: sicher(() => (q.routerZaehler && typeof q.routerZaehler.kurz === 'function' ? q.routerZaehler.kurz() : null)),
      feierabend: sicher(() => feierabendKurz(q.feierabend)),
    };
  };
}

module.exports = { erstelleMiniPcZustand, cpuMesser, speicher, platte, standBrueckeKurz, feierabendKurz };
