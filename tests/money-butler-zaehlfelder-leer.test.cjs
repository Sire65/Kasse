// MB-ZAEHLFELDER-LEER (Wunsch Hansi 30.11.2026): Zählfelder (Scheine, Münzen, Rollen) starten leer statt mit „0“,
// damit „5“ eingeben nicht „50“ ergibt. Leer zählt als 0; „Zurücksetzen“ leert die Felder wieder.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
for (const datei of ["money-butler/app.js", "schulung/money-butler/app.js", "markt-kasse-suite/money-butler/app.js"]) {
  const s = fs.readFileSync(path.join(__dirname, "..", datei), "utf8");
  assert.ok(!/value="0"[^>]*data-(roll-)?value=/.test(s), datei + ": Zählfeld noch mit 0 vorbelegt");
  assert.ok(/value="" placeholder="0" inputmode="numeric" data-value=/.test(s), datei + ": Stückzahl-Feld leer mit grauer 0");
  assert.ok(/value="" placeholder="0" inputmode="numeric" data-roll-value=/.test(s), datei + ": Rollen-Feld leer mit grauer 0");
  assert.ok(/querySelectorAll\("\[data-value\],\[data-roll-value\]"\)\.forEach\(n=>n\.value=""\)/.test(s), datei + ": Zurücksetzen leert die Felder");
  assert.ok(/parseInt\(n\.value\|\|0\)/.test(s), datei + ": leeres Feld zählt als 0");
}
for (const [d, build] of [["money-butler", "standardfuellung-20261203"], ["schulung/money-butler", "zaehlfelder-leer-20261130"]]) assert.ok(fs.readFileSync(path.join(__dirname, "..", d, "index.html"), "utf8").includes("app.js?build=" + build), d + ": neue Buildkennung (sonst bleibt die alte Datei im Zwischenspeicher)");
console.log("money-butler-zaehlfelder-leer: ok");
