// KASSE-ZAEHLFELDER-LEER (Wunsch Hansi 03.12.2026, wie Money Butler 30.11.): Zählfelder im Tagesabschluss starten leer statt mit „0“,
// damit „5“ eingeben nicht „50“ ergibt. Leer zählt als 0 (Rechnung mit n.value||0).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const lies = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
for (const p of ["shared/kc-closing-count-ui.js", "schulung/shared/kc-closing-count-ui.js"]) {
  const s = lies(p);
  assert.ok(!/value="0"/.test(s), p + ": Zählfeld noch mit 0 vorbelegt");
  assert.strictEqual((s.match(/" value="" placeholder="0"><\/label>/g) || []).length, 3, p + ": Scheine, Münzen und Rollen leer mit grauer 0");
  assert.ok(/raw=Number\(String\(n\.value\|\|0\)\.replace\(',','\.'\)\)\|\|0/.test(s), p + ": leeres Feld zählt als 0");
}
for (const p of ["pos/index.html", "schulung/pos/index.html", "pos/service-worker.js", "schulung/pos/service-worker.js"])
  assert.ok(lies(p).includes("kc-closing-count-ui.js?build=1.2.0"), p + ": neue Buildkennung (sonst bleibt die alte Datei im Zwischenspeicher)");
console.log("abschluss-zaehlfelder-leer: ok");
