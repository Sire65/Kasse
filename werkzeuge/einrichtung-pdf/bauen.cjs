// KC_Einrichtung_Schritt_fuer_Schritt.pdf aus EINRICHTUNG_SCHRITT_FUER_SCHRITT.md erzeugen (KC-EINRICHTUNG-PDF-BAU).
// Aufruf im Repo-Ordner:  NODE_PATH=<Ordner mit playwright> node werkzeuge/einrichtung-pdf/bauen.cjs
// Die Textvorlage ist die einzige Quelle – Text dort ändern, dann hier neu bauen. Keine weiteren Abhängigkeiten.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const WURZEL = path.join(__dirname, "..", "..");
const QUELLE = path.join(WURZEL, "EINRICHTUNG_SCHRITT_FUER_SCHRITT.md");
const ZIEL = path.join(WURZEL, "KC_Einrichtung_Schritt_fuer_Schritt.pdf");

const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Fett, Code, Kästchen – mehr braucht die Vorlage nicht
const zeile = (t) => esc(t)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
  .replace(/☐/g, '<span class="kasten"></span>');

function umwandeln(md) {
  const z = md.split("\n");
  const aus = [];
  let titel = "", i = 0, offen = false;
  const abschnittZu = () => { if (offen) { aus.push("</section>"); offen = false; } };
  while (i < z.length) {
    const l = z[i];
    if (!l.trim() || /^---+$/.test(l.trim())) { i++; continue; }
    if (l.startsWith("# ")) { titel = l.slice(2).trim(); i++; continue; }
    if (l.startsWith("## ")) {
      abschnittZu();
      const m = l.slice(3).match(/^(.*?)(?:\s*\((ca\. [^)]*)\))?$/);
      aus.push(`<section><h2><span>${zeile(m[1])}</span>${m[2] ? `<i>${esc(m[2])}</i>` : ""}</h2>`); offen = true; i++; continue;
    }
    if (l.startsWith("### ")) { aus.push(`<h3>${zeile(l.slice(4))}</h3>`); i++; continue; }
    if (l.startsWith("```")) {
      const b = []; i++;
      while (i < z.length && !z[i].startsWith("```")) b.push(z[i++]);
      i++; aus.push(`<pre>${esc(b.join("\n"))}</pre>`); continue;
    }
    if (l.startsWith("|")) {
      const r = [];
      while (i < z.length && z[i].startsWith("|")) r.push(z[i++].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
      const kopf = r[0], rest = r.slice(2);
      const haken = kopf[0] === "✔";
      aus.push(`<table class="${haken ? "haken" : ""}"><thead><tr>${kopf.map((c) => `<th>${zeile(c)}</th>`).join("")}</tr></thead><tbody>` +
        rest.map((c) => `<tr>${c.map((x) => `<td>${zeile(x)}</td>`).join("")}</tr>`).join("") + "</tbody></table>");
      continue;
    }
    if (/^\s*(\d+\.|-)\s/.test(l)) {
      // Liste mit Einrückung: tiefere Zeilen werden Unterlisten, Fortsetzungszeilen hängen am Punkt
      const wurzel = { kinder: [] };
      const stapel = [{ tiefe: -1, knoten: wurzel }];
      let letzter = null;
      while (i < z.length && z[i].trim() && !/^(#|\||```|---)/.test(z[i])) {
        const m = z[i].match(/^(\s*)(\d+\.|-)\s+(.*)$/);
        if (m) {
          const tiefe = m[1].length;
          while (stapel.length > 1 && stapel[stapel.length - 1].tiefe >= tiefe) stapel.pop();
          letzter = { art: m[2] === "-" ? "ul" : "ol", text: m[3], kinder: [] };
          stapel[stapel.length - 1].knoten.kinder.push(letzter);
          stapel.push({ tiefe, knoten: letzter });
        } else if (letzter) letzter.text += " " + z[i].trim();
        i++;
      }
      const bauen = (k) => {
        if (!k.kinder.length) return "";
        const art = k.kinder[0].art;
        return `<${art}>` + k.kinder.map((x) => `<li>${zeile(x.text)}${bauen(x)}</li>`).join("") + `</${art}>`;
      };
      aus.push(bauen(wurzel)); continue;
    }
    const p = [];
    while (i < z.length && z[i].trim() && !/^(#|\||```|---|\s*(\d+\.|-)\s)/.test(z[i])) p.push(z[i++].trim());
    aus.push(`<p>${zeile(p.join(" "))}</p>`);
  }
  abschnittZu();
  return { titel, html: aus.join("\n") };
}

const CSS = `
@page { size: A4; margin: 14mm 13mm 16mm; }
* { box-sizing: border-box; }
body { font: 10pt/1.42 "DejaVu Sans", Arial, sans-serif; color: #1d2a24; margin: 0; }
h1 { font-size: 19pt; color: #123c2e; margin: 0 0 3mm; }
h2 { display: flex; justify-content: space-between; align-items: baseline; background: #123c2e; color: #fff; font-size: 12pt;
     padding: 2.2mm 4mm; border-radius: 1.5mm; margin: 6mm 0 2.5mm; break-after: avoid; }
h2 i { font-style: normal; font-weight: normal; font-size: 8.5pt; opacity: .9; white-space: nowrap; }
h3 { font-size: 10.5pt; color: #123c2e; margin: 4mm 0 1mm; padding-left: 2.5mm; border-left: 1.2mm solid #c8a13a; break-after: avoid; }
p { margin: 1.2mm 0; }
ol, ul { margin: 1mm 0 1.5mm; padding-left: 6mm; }
li { margin: .6mm 0; }
li > ul, li > ol { margin: .5mm 0; }
code { font: 8.6pt "DejaVu Sans Mono", monospace; background: #eef3f0; padding: 0 1mm; border-radius: 1mm; overflow-wrap: anywhere; }
pre { font: 7.6pt/1.35 "DejaVu Sans Mono", monospace; background: #f6f8f7; border: .3mm solid #d5ded9; border-radius: 1.5mm; padding: 3mm; overflow: hidden; break-inside: avoid; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0; }
th { text-align: left; font-size: 8.6pt; background: #e6eeea; padding: 1.6mm 2.5mm; }
td { padding: 1.8mm 2.5mm; border-bottom: .25mm solid #d5ded9; vertical-align: top; }
tr { break-inside: avoid; }
table.haken th:first-child, table.haken td:first-child { width: 9mm; text-align: center; }
table:not(.haken) td:first-child { width: 36%; font-weight: bold; }
.kasten { display: inline-block; width: 3.6mm; height: 3.6mm; border: .35mm solid #5d6f66; border-radius: .6mm; vertical-align: -0.6mm; }
`;

(async () => {
  const { titel, html } = umwandeln(fs.readFileSync(QUELLE, "utf8"));
  const seite = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(titel)}</title><style>${CSS}</style></head><body><h1>${esc(titel)}</h1>${html}</body></html>`;
  const b = await chromium.launch();
  const s = await b.newPage();
  await s.setContent(seite);
  await s.pdf({ path: ZIEL, format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate: `<div style="width:100%;text-align:center;font:7pt sans-serif;color:#667">KC MarktKasse · Einrichtung · Seite <span class="pageNumber"></span>/<span class="totalPages"></span></div>` });
  await b.close();
  console.log("fertig:", path.relative(WURZEL, ZIEL));
})();
