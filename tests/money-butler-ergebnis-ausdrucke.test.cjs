// KC-MB-ERGEBNISFENSTER + KC-MB-AUSDRUCKE (01.12.2026): großes Erfolgs-/Fehlerfenster, Fehlerbericht an Hansi
// ohne Zugangsdaten, vier Ausdrucke im Club-CD.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

const ctx = {console, navigator: {userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/120.0", onLine: true}, crypto: {randomUUID: () => "id-1"}};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(read("money-butler/kc-ergebnisfenster.js"), ctx);
vm.runInContext(read("money-butler/kc-ausdrucke.js"), ctx);
const E = ctx.KCMoneyButlerErgebnis, A = ctx.KCMoneyButlerAusdrucke;

// Erfolgstext Geldkassette mit beiden Anteilen
const split = {format: "KC_CASH_TRANSFER", scope: "split", total: 2000, registerIds: ["KASSE-01", "KASSE-02"]};
const t = E.erfolgsText(split, {"KASSE-01": {total: 1000}, "KASSE-02": {total: 1000}}).replace(/\s/g, " ");
assert.ok(t.startsWith("✓ 2.000,00"), t);
assert.ok(t.includes("an die Geldkassette gesendet (Kasse 1 1.000,00 € / Kasse 2 1.000,00 €)"), t);
assert.ok(E.erfolgsText({format: "KC_CASH_TRANSFER", total: 50, registerId: "KASSE-02"}).includes("an Kasse 2"));
assert.ok(E.erfolgsText({format: "KC_CASH_COUNT", countKind: "late", total: 10, registerId: "KASSE-01"}).includes("Nachzählung"));

// Fehler in Klartext
assert.strictEqual(E.fehlerDeuten({code: "NETWORK_ERROR", message: "KC Communication nicht erreichbar"}).code, "MB-NETZ");
assert.strictEqual(E.fehlerDeuten(new Error("x"), false).code, "MB-NETZ");
assert.strictEqual(E.fehlerDeuten({status: 401, message: "HTTP 401"}).code, "MB-ANMELDUNG");
assert.strictEqual(E.fehlerDeuten({status: 403, message: "FORBIDDEN"}).code, "MB-RECHTE");
assert.strictEqual(E.fehlerDeuten({code: "ATTACHMENT_TYPE_NOT_ALLOWED"}).code, "MB-ANHANG");
assert.strictEqual(E.fehlerDeuten(new Error("komisch")).code, "MB-UNBEKANNT");

// Fehlerbericht: Uhrzeit, Gerät, Version, Fehlercode, Betrag - aber keine Zugangsdaten
const fehler = Object.assign(new Error("KC Communication nicht erreichbar"), {code: "NETWORK_ERROR", status: 0});
const b = E.berichtBauen(fehler, {...split, note: "geheim", checksum: "abc"}, new Date(2026, 11, 1, 18, 5));
const msg = b.variables.message.replace(/[  ]/g, " ");
for (const teil of ["Uhrzeit: 01.12.2026", "Gerät: Android · Chrome", "Version:", "Fehlercode: MB-NETZ", "Betrag: 2.000,00"]) assert.ok(msg.includes(teil), "Bericht ohne " + teil + "\n" + msg);
assert.ok(!/token|passwort|password|Bearer|KCASH1|@/i.test(JSON.stringify(b)), "Bericht darf keine Zugangsdaten/Codes enthalten");
assert.strictEqual(b.variables.programName, "KC Money Butler");

// Markt-Abschluss: Summen und Einkaufsliste
const tage = [
  {tag: "2026-11-28", summeAusgabe: 300, ausgaben: [
    {art: "opening", betrag: 200, stueckelung: [{wert: 2, stueck: 0, rollen: 2}, {wert: 10, stueck: 10, rollen: 0}]},
    {art: "topup", betrag: 100, stueckelung: [{wert: 2, stueck: 0, rollen: 2}]}],
    zaehlungen: [], abschluesse: [], summe: {soll: 500, ist: 498, differenz: -2}},
  {tag: "2026-11-29", summeAusgabe: 100, ausgaben: [{art: "topup", betrag: 100, stueckelung: [{wert: 1, stueck: 0, rollen: 4}]}],
    zaehlungen: [], abschluesse: [], summe: null},
];
const m = A.marktAbschluss(tage);
assert.strictEqual(m.ausgegeben, 400);
assert.strictEqual(m.nachAnzahl, 2);
assert.strictEqual(m.differenz, -2);
assert.deepStrictEqual([...m.tageOhneAbschluss], ["2026-11-29"]);
const zwei = m.stueckelung.find((s) => s.wert === 2);
assert.strictEqual(zwei.anfang.rollen + zwei.nach.rollen, 4);
assert.strictEqual(zwei.mal, 2);
const seite = A.marktAbschlussSeite("2026-11-28", "2026-11-29", tage);
assert.ok(seite.includes("Einkaufsliste") && seite.includes("Ohne Tagesabschluss"));

// Zählliste: alle Sorten
const z = A.zaehllisteSeite();
for (const s of ["200 €", "5 €", "2 €", "50 ct", "1 ct", "Gezählt von"]) assert.ok(z.includes(s), "Zählliste ohne " + s);

// Einbau
const html = read("money-butler/index.html");
for (const id of ["mbDruckTagesprotokoll", "mbDruckMarktabschluss", "mbDruckZaehlliste"]) assert.ok(html.includes(`id="${id}"`), id + " fehlt");
assert.ok(html.includes('<script src="kc-ergebnisfenster.js') && html.includes('<script src="kc-ausdrucke.js'));
assert.ok(fs.existsSync(path.join(__dirname, "..", "money-butler/assets/kochmuetze-weiss.png")), "Kochmütze fehlt");
assert.ok(/KCMoneyButlerErgebnis/.test(read("money-butler/app.js")), "app.js nutzt das Ergebnisfenster nicht");
assert.ok(/letzterFehler/.test(read("money-butler/kc-communicator-bridge.js")));
// Schulung bleibt unberührt (keine echte Datenbank, kein echter Fehlerbericht)
assert.ok(!read("schulung/money-butler/index.html").includes("kc-ergebnisfenster.js"));
console.log("money-butler-ergebnis-ausdrucke: ok");
