// 4G-Zähler am Stand: Einrichten (erst testen, dann speichern), Lesen, Weitergabe an die Stand-Brücke, nie das Passwort.
const fs = require('fs'), os = require('os'), path = require('path');
const { RouterZaehler } = require('../markt-kasse-suite/backend-source/router-zaehler.js');
let fehler = 0; const ok = (b, t, z = '') => { console.log(`${b ? 'OK    ' : 'FEHLER'} ${t}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-router-'));
class FakeRouter {
  constructor(o) { this.o = o; FakeRouter.letzte = o; }
  async anmelden() { if (this.o.passwort !== 'richtig') throw new Error('Anmeldung am Router abgelehnt: Passwort falsch'); }
  async datenverbrauch() { return { gesamtBytes: 2144000000, aktuellBytes: 100, limitBytes: null, limitAktiv: false, signal: 3, anbieter: 'o2 - de', roh: 'x' }; }
  async abmelden() { FakeRouter.abgemeldet = true; }
}
(async () => {
  const z = new RouterZaehler({ datenOrdner: ordner, Router: FakeRouter, log: () => {} });
  ok(!z.eingerichtet() && z.kurz() === null, 'Ohne Einrichtung: nichts eingerichtet, nichts an die Brücke');
  let f = null; try { await z.einrichten({ passwort: 'falsch', volumenGB: 100 }); } catch (e) { f = e.message; }
  ok(/Passwort falsch/.test(f || '') && !fs.existsSync(path.join(ordner, 'router-zugang.json')), 'Falsches Passwort: klare Meldung, nichts gespeichert', f);
  const s = await z.einrichten({ passwort: 'richtig', volumenGB: '100' });
  ok(s.eingerichtet && s.letzter.gesamtBytes === 2144000000, 'Richtiges Passwort: getestet, gespeichert, Zähler gelesen');
  ok(FakeRouter.abgemeldet === true, 'Nach dem Lesen am Router abgemeldet');
  ok(!JSON.stringify(z.status()).includes('richtig') && !JSON.stringify(z.kurz()).includes('richtig'), 'Status/Brücke enthalten nie das Passwort');
  const k = z.kurz(); ok(k.volumenGB === 100 && k.gesamtBytes === 2144000000 && k.anbieter === 'o2 - de', 'Kurzfassung für zu Hause vollständig', JSON.stringify(k));
  // Stand-Brücke nimmt den Zähler in "info" mit
  const { StandBruecke } = require('../markt-kasse-suite/backend-source/stand-bruecke.js');
  const sb = Object.create(StandBruecke.prototype); sb.version = 't'; sb.manager = {}; sb.zustand = { rueckstand: 0 }; sb.routerZaehler = z;
  ok(sb._info().router && sb._info().router.gesamtBytes === 2144000000, 'Stand-Brücke meldet den 4G-Verbrauch nach Hause');
  // Vorübergehende Störung (Router antwortet 500): letzter guter Wert bleibt mit Uhrzeit, orange „gestört“, EIN Zusatzversuch
  const { stoerung } = require('../markt-kasse-suite/backend-source/router-mr.js');
  let versuche = 0, stoerungAn = true;
  class GestoerterRouter extends FakeRouter { async anmelden() { versuche++; if (stoerungAn) throw stoerung('Schlüssel', 500); } }
  const zg = new RouterZaehler({ datenOrdner: ordner, Router: GestoerterRouter, log: () => {}, nochmal: 80 });
  zg.letzter = { ...z.status().letzter }; const guteZeit = zg.letzter.zeit;
  await zg.jetztLesen();
  let kg = zg.kurz();
  ok(kg.stoerung === true && /Router gerade gestört/.test(kg.fehler) && kg.fehlerSeit, 'Störung: als vorübergehend gemeldet, mit „seit“', JSON.stringify({ s: kg.stoerung, f: kg.fehler }));
  ok(kg.gesamtBytes === 2144000000 && kg.zeit === guteZeit, 'Störung: letzter guter Wert bleibt mit seiner Uhrzeit');
  const seit1 = kg.fehlerSeit;
  await new Promise((r) => setTimeout(r, 200));
  ok(versuche === 2, 'Störung: genau EIN Zusatzversuch nach kurzer Zeit (nicht öfter)', versuche);
  ok(zg.kurz().fehlerSeit === seit1, 'Anhaltende Störung: „seit“ bleibt die Zeit des ersten Fehlschlags');
  stoerungAn = false; await zg.jetztLesen();
  ok(zg.kurz().fehler === null && zg.kurz().stoerung === false && zg.kurz().zeit !== guteZeit, 'Nach der Störung: neuer Wert, Meldung weg');
  // Dauerhafter Fehler (Passwort falsch) bleibt rot, ohne Zusatzversuch
  class FalschRouter extends FakeRouter { async anmelden() { versuche++; throw new Error('Anmeldung am Router abgelehnt: Passwort falsch'); } }
  const zf = new RouterZaehler({ datenOrdner: ordner, Router: FalschRouter, log: () => {}, nochmal: 80 });
  versuche = 0; await zf.jetztLesen(); await new Promise((r) => setTimeout(r, 200));
  ok(zf.kurz().stoerung === false && /Passwort falsch/.test(zf.kurz().fehler) && versuche === 1, 'Passwort falsch: keine „Störung“, kein Zusatzversuch');
  zg.stop(); zf.stop();
  // 11.12.2026: nur einmal pro Stunde, ohne Zusatzversuch (KC-ROUTER-STUENDLICH)
  const modul = require('../markt-kasse-suite/backend-source/router-zaehler.js');
  ok(modul.TAKT_MS === 3600000 && new RouterZaehler({ datenOrdner: ordner }).takt === 3600000, 'Router wird nur einmal pro Stunde gelesen');
  versuche = 0; stoerungAn = true;
  const zs = new RouterZaehler({ datenOrdner: ordner, Router: GestoerterRouter, log: () => {} });
  await zs.jetztLesen(); await new Promise((r) => setTimeout(r, 200));
  ok(modul.NOCHMAL_MS === 0 && versuche === 1 && zs.kurz().stoerung === true, 'Standard: nach einer Störung KEIN Zusatzversuch (Router nicht bedrängen)', versuche);
  zs.stop();
  z.volumenSetzen(50); ok(z.kurz().volumenGB === 50, 'Datenvolumen änderbar');
  z.entfernen(); ok(!z.eingerichtet() && !fs.existsSync(path.join(ordner, 'router-zugang.json')), 'Entfernen löscht das gespeicherte Passwort');
  z.stop(); fs.rmSync(ordner, { recursive: true, force: true });
  console.log(fehler ? `\n${fehler} FEHLER` : '\nRouter-Zähler: alles bestanden'); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
