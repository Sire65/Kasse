// Erfundene Beispieldaten für die Bildschirmfotos des Handbuchs.
//
// Nichts hiervon stammt von einem echten Markttag oder einem echten Mitglied.
// Die Verkäufe kommen aus den Vorführdaten des Programms (pc-manager/vorfuehrung/),
// die Bediener dort sind Pseudonyme. Alle Personen unten sind erfunden.
'use strict';
const fs = require('fs');
const path = require('path');

const WURZEL = path.join(__dirname, '..', '..');
const JETZT = new Date('2026-12-18T17:30:00+01:00');       // fester Zeitpunkt aller Bilder
const jetztMs = JETZT.getTime();
const iso = (minus) => new Date(jetztMs - minus).toISOString();
const MIN = 60000;

// ---------- Verkäufe: Vorführdaten des Programms, nur bis zum festen Zeitpunkt ----------
function vorfuehrdaten() {
  const lies = (n) => JSON.parse(fs.readFileSync(path.join(WURZEL, 'pc-manager', 'vorfuehrung', n), 'utf8'));
  const bis = JETZT.toISOString();
  const ab = '2026-12-04';
  const passt = (zeit) => String(zeit || '') >= ab && String(zeit || '') <= bis;
  const zusatz = lies('zusatz.json');
  return {
    verkaeufe: lies('daten.json').filter((b) => passt(b.time)),
    trinkgelder: (zusatz.trinkgelder || []).filter((t) => passt(t.time)),
    abschluesse: (zusatz.abschluesse || []).filter((a) => passt(a.createdAt)),
    bewegungen: (zusatz.bewegungen || []).filter((b) => passt(b.time)),
  };
}

// ---------- Erfundene Personen (ersetzen im Browser die Ausweis-Liste des Programms) ----------
const VORNAMEN = ['Anna', 'Bernd', 'Clara', 'Dieter', 'Eva', 'Fritz', 'Greta', 'Hugo', 'Ida', 'Jonas', 'Karla', 'Lutz', 'Mona', 'Nils', 'Olga', 'Paul', 'Rita', 'Sven'];
const NACHNAMEN = ['Beispiel', 'Muster', 'Probe', 'Vorlage', 'Entwurf', 'Platzhalter'];
function beispielPersonen() {
  const liste = {};
  VORNAMEN.forEach((vorname, i) => {
    const nr = 'KC-' + String(i + 1).padStart(4, '0');
    liste[nr] = { name: `${vorname} ${NACHNAMEN[i % NACHNAMEN.length]}`, strasse: `Musterweg ${i + 1}`, plz: '00000', ort: 'Musterstadt',
      telefon: '00000 000000', funktion: 'Mitglied', status: 'Aktiv' };
  });
  return liste;
}

// ---------- Antworten des Dienstes am Stand-PC (im Browser abgefangen, nie ein echter Dienst) ----------
const KASSEN = [{ kasse: 'KASSE-01', gekoppelt: true }, { kasse: 'KASSE-02', gekoppelt: true }];

function standGeraete(stand) {
  return { managerLaeuft: true, abgefragtUm: iso(0), programmVersion: stand, kassenGesperrt: [],
    fernseher: { eingerichtet: true, laeuft: true, laeuftSeitSek: 5400, wartetAufFernseher: false, vomNutzerGeschlossen: false,
      zuletztAbruf: iso(6000), zuletztAbrufVorSek: 6, bildschirm: 'Fernseher (1920×1080)', bildschirme: 2 },
    miniPc: { gestartetUm: iso(150 * MIN), system: { cpuProzent: 9, speicher: { freiMB: 3000, gesamtMB: 8000, belegtProzent: 63 }, platte: { freiGB: 55, gesamtGB: 230, freiProzent: 24 } },
      standBruecke: { eingerichtet: true, verbunden: true, haengt: false, letzterErfolg: iso(8000), rueckstand: 0 },
      router: { gesamtBytes: 12 * 1073741824, volumenGB: 100, zeit: iso(20 * MIN) }, feierabend: { uhrzeit: '22:30', sicherheitsnetz: true } } };
}

function kassenVerbindungen(version) {
  return { managerLaeuft: true, kassen: KASSEN,
    lebenszeichen: KASSEN.map((k, i) => ({ registerId: k.kasse, zuletztGehoert: iso(3000 + i * 2000), zuletztGehoertVorSek: 3 + i * 2, standby: false, version })) };
}

function liveEreignisse() {
  const e = [];
  const verkauf = (vorMin, kasse, bediener, betrag, pos) => e.push({ type: 'sale', receivedAt: iso(vorMin * MIN), payload: { registerId: kasse, operator: bediener, due: betrag, total: betrag, method: 'bar', itemCount: pos } });
  verkauf(0.4, 'KASSE-01', 'Maja', 11, 2);
  verkauf(1.1, 'KASSE-02', 'Balu', 5.5, 1);
  e.push({ type: 'sold_out_changed', receivedAt: iso(2.2 * MIN), payload: { registerId: 'KASSE-01', articleId: 'hering', soldOut: true } });
  verkauf(2.8, 'KASSE-01', 'Maja', 18, 4);
  verkauf(3.5, 'KASSE-02', 'Balu', 7, 1);
  e.push({ type: 'staff', receivedAt: iso(4.6 * MIN), payload: { registerId: 'KASSE-02', personName: 'Tigger', kind: 'in' } });
  verkauf(5.2, 'KASSE-01', 'Maja', 9, 2);
  e.push({ type: 'screen_on', receivedAt: iso(6.4 * MIN), payload: { registerId: 'KASSE-02' } });
  verkauf(7.3, 'KASSE-01', 'Maja', 22, 4);
  e.push({ type: 'staff', receivedAt: iso(9 * MIN), payload: { registerId: 'KASSE-01', personName: 'Willi', kind: 'out', shiftReason: 'Schicht zu Ende' } });
  verkauf(10.5, 'KASSE-02', 'Balu', 13, 3);
  verkauf(12, 'KASSE-01', 'Maja', 5.5, 1);
  return { events: e };
}

function gutscheine() {
  const g = (code, vorTagen, betrag, rest, einl) => ({ code, issuedAt: iso(vorTagen * 1440 * MIN), registerId: 'KASSE-01', amount: betrag, balance: rest,
    expiresAt: new Date(jetztMs + 400 * 1440 * MIN).toISOString(), redemptions: einl || [] });
  return { gutscheine: [
    g('GS-2026-0001', 14, 20, 20),
    g('GS-2026-0002', 13, 10, 4.5, [{ at: iso(6 * 1440 * MIN), amount: 5.5 }]),
    g('GS-2026-0003', 12, 25, 0, [{ at: iso(7 * 1440 * MIN), amount: 14 }, { at: iso(5 * 1440 * MIN), amount: 11 }]),
    g('GS-2026-0004', 7, 15, 15),
    g('GS-2026-0005', 6, 10, 3, [{ at: iso(1440 * MIN), amount: 7 }]),
    g('GS-2026-0006', 1, 20, 20),
  ] };
}

// Zeile: [Kennung, Zeit in ms, Kasse, Bediener, Art, Ereignis, Text, Anzahl]
function kassenprotokoll() {
  const z = (nr, vorMin, kasse, bediener, art, kat, text, n = 1) => [nr, jetztMs - vorMin * MIN, kasse, bediener, art, kat, text, n];
  const zeilen = [
    z(12, 4, 'Kasse 1', 'Maja', 'I', 'geld', 'Wechselgeld vom Kassenwart übernommen: 50,00 €'),
    z(11, 16, 'Kasse 2', 'Balu', 'W', 'verbindung', 'Keine Verbindung zum Stand-PC – es wird weiter kassiert', 2),
    z(10, 17, 'Kasse 2', 'Balu', 'E', 'verbindung', 'Verbindung zum Stand-PC wieder da'),
    z(9, 41, 'Kasse 1', 'Maja', 'I', 'bon', 'Bon 000412 storniert'),
    z(8, 58, 'Kasse 1', 'Maja', 'I', 'rabatt', 'Rabatt 10 % auf den ganzen Bon'),
    z(7, 95, 'Kasse 2', 'Balu', 'I', 'bediener', 'Bediener gewechselt: Tigger → Balu'),
    z(6, 120, 'Kasse 1', 'Willi', 'E', 'geld', 'Anfangsbestand übernommen: 200,00 €'),
    z(5, 122, 'Kasse 2', 'Tigger', 'E', 'geld', 'Anfangsbestand übernommen: 200,00 €'),
  ];
  return { ok: true, zeilen, kassen: ['Kasse 1', 'Kasse 2'], bediener: ['Balu', 'Maja', 'Tigger', 'Willi'], gesamt: zeilen.length, abgeschnitten: false,
    bestand: { anzahl: 96, aeltesteMs: jetztMs - 14 * 1440 * MIN }, alt: { anzahl: 0, tage: 30 } };
}

function kassenStatistik() {
  return { abgefragtUm: iso(0), vollstaendig: true, bis: iso(10 * MIN), tage: [], fenster: [] };
}

module.exports = { WURZEL, JETZT, vorfuehrdaten, beispielPersonen, standGeraete, kassenVerbindungen, liveEreignisse, gutscheine, kassenprotokoll, kassenStatistik };
