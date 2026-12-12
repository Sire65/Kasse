// Festgehaltene Kopie aus kc-clubapp teile/kassenlive.js (Club-App 4.51.0, KICC-F-118 KC-CLUB-KASSEN-AUSLASTUNG):
// esc aus app.js, Hilfen Zeilen 23, 24, 29, 122 und der Zeichenblock KST/kst* Zeilen 555-747. Nur fuer den Gleichheitstest
// tests/kasse-statistik.test.cjs (KASSE-STATISTIK Stufe 4). Aendert die Club-App den Block, hier neu
// uebernehmen und shared/kc-kassen-statistik.js gleich ziehen - der Test zeigt jede Abweichung.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const klMin = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 60000 : Infinity);
const klUhr = (iso) => (iso ? new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "–");
const klKasseName = (k) => { const m = /^KASSE-0*(\d+)$/i.exec(String(k || "")); return m ? `Kasse ${Number(m[1])}` : k ? `Gerät „${k}“` : "Gerät ?"; };
const klDatum = (tag) => (tag ? tag.split("-").reverse().join(".") : "");
const KST_TAKT_MS = 5 * 60000, KST_FENSTER_MS = 5 * 60000;
const KST_FARBE = { verbunden: "#0aac23", standby: "#9a9a9a", weg: "#dc3c3d", gelb: "#b86e00", gut: "#0a8a20" };
const KST_UHR_FMT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const kstUhr = (ms) => KST_UHR_FMT.format(new Date(ms));
const kstDauer = (sek) => { const m = Math.round((sek || 0) / 60); return m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std. ${String(m % 60).padStart(2, "0")} Min.`; };
const kstMs = (ms) => (typeof ms !== "number" ? "–" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} s`);
// Antwortzeit bewerten: ok / warn (gelb ab 1 s) / fehlt (rot ab 3 s) / null (unbekannt – nie grün)
function kstAntwortStufe(ms, sw = { gelbMs: 1000, rotMs: 3000 }) { return typeof ms !== "number" ? null : ms >= sw.rotMs ? "fehlt" : ms >= sw.gelbMs ? "warn" : "ok"; }
// Verfügbarkeit: verbunden + Standby zählen als erreichbar (Bildschirm aus ist kein Ausfall), weg nicht; ohne Messzeit unbekannt (null), nie 100 %
function kstVerfuegbar(s) { const n = (s?.sek_verbunden || 0) + (s?.sek_standby || 0), g = n + (s?.sek_weg || 0); return g > 0 ? Math.round((n / g) * 1000) / 10 : null; }
// Fenster je Kasse summieren (wie die Tagessumme des Mini-PCs) – für die Tabelle und die Balken
function kstSumme(fenster) {
  const s = {};
  for (const f of fenster || []) {
    const k = f.kasse || "?", x = s[k] || (s[k] = { kasse: k, fenster: 0, lebenszeichen: 0, sek_verbunden: 0, sek_standby: 0, sek_weg: 0, abbrueche: 0, standby_wechsel: 0, antwort_ms_max: null, akku_min: null, typisch: [] });
    x.fenster++; x.lebenszeichen += f.lebenszeichen || 0; x.sek_verbunden += f.sek_verbunden || 0; x.sek_standby += f.sek_standby || 0; x.sek_weg += f.sek_weg || 0;
    x.abbrueche += f.abbrueche || 0; x.standby_wechsel += f.standby_wechsel || 0;
    if (typeof f.antwort_ms_max === "number") x.antwort_ms_max = x.antwort_ms_max === null ? f.antwort_ms_max : Math.max(x.antwort_ms_max, f.antwort_ms_max);
    if (typeof f.antwort_ms_typisch === "number") x.typisch.push(f.antwort_ms_typisch);
    if (typeof f.akku_min === "number") x.akku_min = x.akku_min === null ? f.akku_min : Math.min(x.akku_min, f.akku_min);
  }
  for (const x of Object.values(s)) { const t = x.typisch.sort((a, b) => a - b), m = t.length >> 1; x.antwort_ms_typisch = t.length ? (t.length % 2 ? t[m] : Math.round((t[m - 1] + t[m]) / 2)) : null; delete x.typisch; }
  return s;
}
// Zeitachse des Tages: von der ersten bis zur letzten gemessenen Stunde (Buchungen eingeschlossen)
function kstAchse(fenster, buchungen) {
  const z = [...(fenster || []).map((f) => Date.parse(f.fenster_start)), ...(fenster || []).map((f) => Date.parse(f.fenster_start) + KST_FENSTER_MS),
    ...Object.values(buchungen || {}).flat().map((t) => Date.parse(t))].filter((x) => Number.isFinite(x));
  if (!z.length) return null;
  const h = 3600000; return { von: Math.floor(Math.min(...z) / h) * h, bis: Math.ceil(Math.max(...z) / h) * h };
}
const KST_B = 400, KST_L = 36, KST_R = 6; // Zeichenbreite (viewBox), Rand links für die Skala
const kstX = (ms, a) => KST_L + ((ms - a.von) / Math.max(1, a.bis - a.von)) * (KST_B - KST_L - KST_R);
function kstStundenAchse(a, y, hoehe) { // Stundenlinien und -zahlen (zurückhaltend)
  let t = ""; const schritt = a.bis - a.von > 10 * 3600000 ? 2 : 1;
  for (let ms = a.von, i = 0; ms <= a.bis; ms += 3600000, i++) {
    const x = kstX(ms, a).toFixed(1);
    t += `<line x1="${x}" x2="${x}" y1="${y}" y2="${y + hoehe}" stroke="currentColor" stroke-opacity=".12"/>`;
    if (i % schritt === 0) t += `<text x="${x}" y="${y + hoehe + 12}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".8">${kstUhr(ms).slice(0, 2)}</text>`;
  }
  return t;
}
// 1) Tagesleiste je Kasse: jedes Fenster anteilig grün/grau/rot, Rest „keine Daten“; darüber je Buchung ein Strich
function kstLeisteSvg(fenster, buchungen, a) {
  const H = 34; let t = `<svg viewBox="0 0 ${KST_B} ${H + 16}" class="ks-svg" role="img" aria-label="Tagesleiste: verbunden, Standby, weg und Buchungen">`;
  t += kstStundenAchse(a, 0, H);
  t += `<rect x="${KST_L}" y="12" width="${KST_B - KST_L - KST_R}" height="${H - 14}" rx="4" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="3 3"/>`;
  for (const f of fenster) {
    const s0 = Date.parse(f.fenster_start), x0 = kstX(s0, a), w = kstX(s0 + KST_FENSTER_MS, a) - x0; let x = x0;
    const tip = `${kstUhr(s0)}–${kstUhr(s0 + KST_FENSTER_MS)} · verbunden ${kstDauer(f.sek_verbunden)} · Standby ${kstDauer(f.sek_standby)} · weg ${kstDauer(f.sek_weg)}${f.abbrueche ? ` · ${f.abbrueche}× Abbruch` : ""}`;
    for (const art of ["verbunden", "standby", "weg"]) {
      const b = (w * (f["sek_" + art] || 0)) / 300; if (b <= 0) continue;
      t += `<rect x="${x.toFixed(2)}" y="12" width="${b.toFixed(2)}" height="${H - 14}" fill="${KST_FARBE[art]}"><title>${esc(tip)}</title></rect>`; x += b;
    }
  }
  for (const b of buchungen || []) { const x = kstX(Date.parse(b), a).toFixed(1); t += `<line x1="${x}" x2="${x}" y1="2" y2="10" stroke="currentColor" stroke-opacity=".7"/>`; }
  return t + "</svg>";
}
// 2) Antwortzeit je Kasse (logarithmisch 20 ms–10 s): Linie = typisch, Punkte = langsamste; Hilfslinien 200 ms / 1 s / 3 s
const KST_LOG = { min: 20, max: 10000 };
const kstY = (ms, oben, h) => { const v = Math.min(KST_LOG.max, Math.max(KST_LOG.min, ms)); return oben + h - ((Math.log10(v) - Math.log10(KST_LOG.min)) / (Math.log10(KST_LOG.max) - Math.log10(KST_LOG.min))) * h; };
function kstAntwortSvg(fenster, a, sw, bMax) {
  const O = 4, H = 80; let t = `<svg viewBox="0 0 ${KST_B} ${O + H + 16}" class="ks-svg" role="img" aria-label="Antwortzeit typisch und langsamste, Balken Buchungen je 5 Minuten">`;
  t += kstStundenAchse(a, O, H);
  t += kstBuchungsBalken(fenster, a, O, H, bMax);
  for (const [ms, farbe, text] of [[sw.gutMs, KST_FARBE.gut, "200 ms"], [sw.gelbMs, KST_FARBE.gelb, "1 s"], [sw.rotMs, KST_FARBE.weg, "3 s"]]) {
    const y = kstY(ms, O, H).toFixed(1);
    t += `<line x1="${KST_L}" x2="${KST_B - KST_R}" y1="${y}" y2="${y}" stroke="${farbe}" stroke-dasharray="4 3" stroke-opacity=".9"/><text x="${KST_L - 4}" y="${Number(y) + 3}" text-anchor="end" font-size="10" fill="currentColor">${text}</text>`;
  }
  let pfad = "", vorher = null;
  for (const f of fenster) {
    const s0 = Date.parse(f.fenster_start), x = kstX(s0 + KST_FENSTER_MS / 2, a);
    if (typeof f.antwort_ms_typisch !== "number") { vorher = null; continue; } // Lücke bleibt Lücke – nichts dazuerfinden
    const y = kstY(f.antwort_ms_typisch, O, H); pfad += `${vorher !== null && s0 - vorher <= KST_FENSTER_MS ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; vorher = s0;
    if (typeof f.antwort_ms_max === "number") {
      const st = kstAntwortStufe(f.antwort_ms_max, sw);
      t += `<circle cx="${x.toFixed(1)}" cy="${kstY(f.antwort_ms_max, O, H).toFixed(1)}" r="4" fill="${st === "fehlt" ? KST_FARBE.weg : st === "warn" ? KST_FARBE.gelb : "currentColor"}" fill-opacity="${st === "ok" ? ".35" : ".9"}" stroke="var(--karte2,#efe5d6)" stroke-width="1"><title>${esc(`${kstUhr(s0)}–${kstUhr(s0 + KST_FENSTER_MS)} · typisch ${kstMs(f.antwort_ms_typisch)} · langsamste ${kstMs(f.antwort_ms_max)} · ${f.antwort_anzahl || 0} Messungen${kstBuchZahl(f) === null ? "" : ` · ${kstBuchZahl(f)} Buchungen`}`)}</title></circle>`;
    }
  }
  if (pfad) t += `<path d="${pfad}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
  else t += `<text x="${(KST_B + KST_L) / 2}" y="${O + H / 2}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".8">keine Antwortzeit gemessen</text>`;
  return t + "</svg>";
}
// 6) Akku je Kasse (0–100 %, Hilfslinien 30 % / 15 % wie in der Ampel). Nur gemeldete Werte – fehlt der Akku, steht das da.
function kstAkkuSvg(fenster, a) {
  const O = 4, H = 50, y = (p) => O + H - (p / 100) * H; let t = `<svg viewBox="0 0 ${KST_B} ${O + H + 16}" class="ks-svg" role="img" aria-label="Akku niedrigster Stand je 5 Minuten">`;
  t += kstStundenAchse(a, O, H);
  for (const [p, f] of [[30, KST_FARBE.gelb], [15, KST_FARBE.weg]]) t += `<line x1="${KST_L}" x2="${KST_B - KST_R}" y1="${y(p)}" y2="${y(p)}" stroke="${f}" stroke-dasharray="4 3"/><text x="${KST_L - 4}" y="${y(p) + 3}" text-anchor="end" font-size="10" fill="currentColor">${p} %</text>`;
  t += `<text x="${KST_L - 4}" y="${y(100) + 8}" text-anchor="end" font-size="10" fill="currentColor">100 %</text>`;
  let pfad = "", vorher = null;
  for (const f of fenster) {
    const s0 = Date.parse(f.fenster_start); if (typeof f.akku_min !== "number") { vorher = null; continue; }
    const x = kstX(s0 + KST_FENSTER_MS / 2, a); pfad += `${vorher !== null && s0 - vorher <= KST_FENSTER_MS ? "L" : "M"}${x.toFixed(1)} ${y(f.akku_min).toFixed(1)}`; vorher = s0;
    t += `<circle cx="${x.toFixed(1)}" cy="${y(f.akku_min).toFixed(1)}" r="6" fill="transparent"><title>${esc(`${kstUhr(s0)}: Akku ${f.akku_min} %`)}</title></circle>`;
  }
  t += pfad ? `<path d="${pfad}" fill="none" stroke="currentColor" stroke-width="2"/>` : `<text x="${(KST_B + KST_L) / 2}" y="${O + H / 2 + 4}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".75">Akku unbekannt – das Tablet meldet ihn nicht</text>`;
  return t + "</svg>";
}
// 3) „Verbindung weg“ gegen „Bildschirm dunkel“ je Kasse: Dauer als Balken, Anzahl als Text (eine Achse: Minuten)
function kstBalkenHtml(summen) {
  const l = Object.values(summen), max = Math.max(1, ...l.map((s) => Math.max(s.sek_weg, s.sek_standby)));
  const balken = (sek, farbe) => `<span class="ks-bk"><span style="width:${Math.max(sek > 0 ? 2 : 0, (sek / max) * 100).toFixed(1)}%;background:${farbe}"></span></span>`;
  return `<div class="ks-balken">${l.map((s) => `<div><b>${esc(klKasseName(s.kasse))}</b>
    <span class="ks-bz">🔴 weg ${balken(s.sek_weg, KST_FARBE.weg)}<small>${s.abbrueche}× · ${kstDauer(s.sek_weg)}</small></span>
    <span class="ks-bz">🌙 dunkel ${balken(s.sek_standby, KST_FARBE.standby)}<small>${s.standby_wechsel}× · ${kstDauer(s.sek_standby)}</small></span></div>`).join("")}</div>`;
}
// 4) + Tabelle: Kennzahlen je Kasse (zugleich die Tabellenansicht aller Grafiken)
function kstTabelleHtml(summen, sw) {
  const sym = { ok: "✅", warn: "⚠️", fehlt: "❌" };
  return `<div class="ks-tab"><table><thead><tr><th>Kasse</th><th>Verfügbar</th><th>verbunden</th><th>Standby</th><th>weg</th><th>Antwort typisch / langsamste</th><th>Akku min.</th></tr></thead><tbody>
    ${Object.values(summen).map((s) => { const v = kstVerfuegbar(s), st = kstAntwortStufe(s.antwort_ms_typisch, sw), stm = kstAntwortStufe(s.antwort_ms_max, sw);
      return `<tr><td><b>${esc(klKasseName(s.kasse))}</b></td><td>${v === null ? "– (keine Daten)" : `${v >= 99 ? "✅" : v >= 95 ? "⚠️" : "❌"} ${v.toLocaleString("de-DE")} %`}</td>
        <td>${kstDauer(s.sek_verbunden)}</td><td>${kstDauer(s.sek_standby)} (${s.standby_wechsel}×)</td><td>${kstDauer(s.sek_weg)} (${s.abbrueche}×)</td>
        <td>${st ? sym[st] : "❔"} ${kstMs(s.antwort_ms_typisch)} / ${stm ? sym[stm] : ""} ${kstMs(s.antwort_ms_max)}</td><td>${typeof s.akku_min === "number" ? `${s.akku_min < 15 ? "❌" : s.akku_min < 30 ? "⚠️" : "🔋"} ${s.akku_min} %` : "unbekannt"}</td></tr>`; }).join("")}
  </tbody></table></div>`;
}
// 5) Markttage im Vergleich (Tagessummen der ganzen Saison): je Tag und Kasse Verfügbarkeit als kleiner Balken, Abbrüche, Antwortzeit
function kstTageHtml(tage, sw) {
  const nachTag = {}; for (const t of tage || []) (nachTag[t.tag] || (nachTag[t.tag] = [])).push(t);
  const liste = Object.keys(nachTag).sort().reverse().slice(0, 30);
  if (!liste.length) return '<p class="hinweis">Noch keine Markttage gespeichert.</p>';
  return `<div class="ks-tab"><table><thead><tr><th>Tag</th><th>Kasse</th><th>Verfügbar</th><th>Abbrüche</th><th>Standby</th><th>Antwort typ. / max.</th><th>Akku min.</th></tr></thead><tbody>
    ${liste.map((tag) => nachTag[tag].sort((a, b) => String(a.kasse).localeCompare(String(b.kasse))).map((s, i) => { const v = kstVerfuegbar(s);
      return `<tr${i ? "" : ' class="ks-neu"'}><td>${i ? "" : esc(klDatum(tag))}</td><td>${esc(klKasseName(s.kasse))}</td>
        <td>${v === null ? "–" : `<span class="ks-mini"><span style="width:${v}%;background:${v >= 99 ? KST_FARBE.verbunden : v >= 95 ? KST_FARBE.gelb : KST_FARBE.weg}"></span></span> ${v.toLocaleString("de-DE")} %`}</td>
        <td>${s.abbrueche || 0}× · ${kstDauer(s.sek_weg)}</td><td>${s.standby_wechsel || 0}× · ${kstDauer(s.sek_standby)}</td>
        <td>${kstMs(s.antwort_ms_typisch)} / ${kstMs(s.antwort_ms_max)}${kstAntwortStufe(s.antwort_ms_max, sw) === "fehlt" ? " ❌" : kstAntwortStufe(s.antwort_ms_max, sw) === "warn" ? " ⚠️" : ""}</td>
        <td>${typeof s.akku_min === "number" ? `${s.akku_min} %` : "unbekannt"}</td></tr>`; }).join("")).join("")}
  </tbody></table></div>`;
}
// ==== KICC-F-118 KC-CLUB-KASSEN-AUSLASTUNG (12.12.2026, Wunsch Hansi nach dem 11.12.: Spitzen 90 s um 12 Uhr und 105 s um 17 Uhr, im Hauptbetrieb 18–19 Uhr unter 2,2 s) ====
// Auslastung neben der Antwortzeit: Buchungen je 5-Minuten-Fenster (nur die Anzahl, vom Mini-PC gezählt, Spalte buchungen), langsame Momente, Tages-Fazit.
// null = Buchungszahl unbekannt (Mini-PC noch ohne Zählung) – nie 0, nie grün (Regel 11).
const kstBuchZahl = (f) => (typeof f?.buchungen === "number" && Number.isFinite(f.buchungen) ? f.buchungen : null);
const kstBuchMax = (fenster) => { const l = (fenster || []).map(kstBuchZahl).filter((x) => x !== null); return l.length ? Math.max(...l) : null; };
// „Viel Betrieb“ misst sich am eigenen Tag: mindestens halb so viele Buchungen wie das stärkste Fenster (alle Kassen), mindestens 3 je 5 Min.
const KST_VIEL = { anteil: 0.5, mindestens: 3 };
function kstVielGrenze(fenster) { const m = kstBuchMax(fenster); return m === null ? null : Math.max(KST_VIEL.mindestens, Math.ceil(m * KST_VIEL.anteil)); }
// Langsamer Moment: Spitzen-Antwortzeit ab Rot (3 s) oder Zeit „weg“ im Fenster
const kstLangsam = (f, sw) => kstAntwortStufe(f.antwort_ms_max, sw) === "fehlt" || (f.sek_weg || 0) > 0;
// Balken im Antwortzeit-Diagramm: Höhe = Buchungen im Verhältnis zum stärksten Fenster des Tages (bMax, alle Kassen gleich skaliert)
function kstBuchungsBalken(fenster, a, O, H, bMax) {
  const max = typeof bMax === "number" && bMax > 0 ? bMax : kstBuchMax(fenster) || 0; let t = "", bekannt = 0;
  for (const f of fenster) {
    const n = kstBuchZahl(f); if (n === null) continue; bekannt++; if (!n || !max) continue;
    const s0 = Date.parse(f.fenster_start), x0 = kstX(s0, a), w = kstX(s0 + KST_FENSTER_MS, a) - x0, h = (n / max) * H * 0.9;
    t += `<rect x="${(x0 + w * 0.1).toFixed(2)}" y="${(O + H - h).toFixed(1)}" width="${(w * 0.8).toFixed(2)}" height="${h.toFixed(1)}" fill="currentColor" fill-opacity=".16"><title>${esc(`${kstUhr(s0)}–${kstUhr(s0 + KST_FENSTER_MS)} · ${n} Buchungen`)}</title></rect>`;
  }
  if (!fenster.length) return t;
  const text = !bekannt ? "Buchungszahl unbekannt" : max ? `▮ Buchungen je 5 Min. (höchstens ${max})` : "▮ keine Buchungen";
  return t + `<text x="${KST_L + 3}" y="${O + 9}" font-size="9" fill="currentColor" fill-opacity=".7">${text}</text>`;
}
// Liste „Langsame Momente“: jedes Fenster mit Spitze ab 3 s oder Zeit „weg“ – Uhrzeit, Kasse, Spitze, weg, Buchungen, Betrieb
function kstLangsamHtml(fenster, sw) {
  const grenze = kstVielGrenze(fenster);
  const l = (fenster || []).filter((f) => kstLangsam(f, sw)).sort((x, y) => String(x.fenster_start).localeCompare(String(y.fenster_start)) || String(x.kasse).localeCompare(String(y.kasse)));
  if (!l.length) return `<p class="hinweis ks-hinweis">Keine langsamen Momente gemessen (keine Spitze ab ${kstMs(sw.rotMs)}, keine Zeit „weg“).</p>`;
  return `<div class="ks-tab"><table data-kslangsam="${l.length}"><thead><tr><th>Uhrzeit</th><th>Kasse</th><th>Spitze</th><th>weg</th><th>Buchungen</th><th>Betrieb</th></tr></thead><tbody>
    ${l.map((f) => { const s0 = Date.parse(f.fenster_start), n = kstBuchZahl(f), st = kstAntwortStufe(f.antwort_ms_max, sw);
      return `<tr><td>${kstUhr(s0)}–${kstUhr(s0 + KST_FENSTER_MS)}</td><td>${esc(klKasseName(f.kasse))}</td><td>${st === "fehlt" ? "❌" : st === "warn" ? "⚠️" : ""} ${kstMs(f.antwort_ms_max)}</td>
        <td>${f.sek_weg ? `🔴 ${kstDauer(f.sek_weg)}${f.abbrueche ? ` (${f.abbrueche}×)` : ""}` : "–"}</td><td>${n === null ? "unbekannt" : n}</td>
        <td>${n === null || grenze === null ? "❔ unbekannt" : n >= grenze ? "viel" : "wenig"}</td></tr>`; }).join("")}
  </tbody></table></div>`;
}
// Tages-Fazit als Ampel. gut (grün) = schnell; last (gelb) = langsam nur bei viel Betrieb → Auslastung;
// technik (rot) = langsam auch ohne viel Betrieb → WLAN oder Mini-PC prüfen; unbekannt (grau) – nie grün ohne Messung und Buchungszahl.
const KST_FAZIT = { gut: ["🟢", "#0aac23"], last: ["🟡", "#b86e00"], technik: ["🔴", "#dc3c3d"], unbekannt: ["⚪", "#9a9a9a"] };
function kstFazit(fenster, sw) {
  const fz = (stufe, text, detail = "") => ({ stufe, text, detail });
  const l = fenster || [];
  if (!l.length) return fz("unbekannt", "keine Werte – keine Aussage");
  const grenze = kstVielGrenze(l), langsam = l.filter((f) => kstLangsam(f, sw));
  if (grenze === null) return fz("unbekannt", "Buchungszahl unbekannt – keine Aussage", "Der Mini-PC hat für diesen Tag keine Buchungen je 5 Min. gezählt (Update fehlt oder Tag vor dem Update).");
  const zahl = (n, e, m) => `${n} ${n === 1 ? e : m}`;
  if (!langsam.length) {
    const gemessen = l.filter((f) => typeof f.antwort_ms_max === "number");
    if (!gemessen.length) return fz("unbekannt", "keine Antwortzeit gemessen – keine Aussage");
    const spitze = Math.max(...gemessen.map((f) => f.antwort_ms_max)), viel = gemessen.filter((f) => (kstBuchZahl(f) ?? -1) >= grenze);
    return viel.length ? fz("gut", "schnell auch bei Stoßbetrieb", `Spitze höchstens ${kstMs(spitze)}, auch bei bis zu ${Math.max(...viel.map(kstBuchZahl))} Buchungen je 5 Min. und Kasse.`)
      : fz("gut", "schnell – an diesem Tag ohne Stoßbetrieb", `Spitze höchstens ${kstMs(spitze)}; kein Fenster mit ${grenze} oder mehr Buchungen.`);
  }
  const ruhig = langsam.filter((f) => kstBuchZahl(f) !== null && kstBuchZahl(f) < grenze), voll = langsam.filter((f) => (kstBuchZahl(f) ?? -1) >= grenze), offen = langsam.length - ruhig.length - voll.length;
  const teile = [ruhig.length ? `${zahl(ruhig.length, "langsamer Moment", "langsame Momente")} bei wenig Betrieb` : "", voll.length ? `${voll.length} bei viel Betrieb` : "", offen ? `${offen} ohne Buchungszahl` : ""].filter(Boolean);
  const detail = `${teile.join(", ")} (viel Betrieb = ab ${grenze} Buchungen je 5 Min.).`;
  if (ruhig.length) return fz("technik", "langsam ohne viel Betrieb → WLAN oder Mini-PC prüfen", detail);
  if (voll.length) return fz("last", "langsam bei viel Betrieb → Auslastung", detail);
  return fz("unbekannt", "langsam, Buchungszahl unbekannt – keine Aussage zur Ursache", detail);
}
function kstFazitHtml(fz) {
  const [sym, farbe] = KST_FAZIT[fz.stufe] || KST_FAZIT.unbekannt;
  return `<p class="ks-fazit" data-ksfazit="${fz.stufe}" style="margin:0 0 8px;padding:6px 10px;border-left:6px solid ${farbe};border-radius:8px;background:var(--karte2,#efe5d6)">${sym} <b>Tages-Fazit: ${esc(fz.text)}</b>${fz.detail ? `<br><small>${esc(fz.detail)}</small>` : ""}</p>`;
}
// ==== Ende KC-CLUB-KASSEN-AUSLASTUNG-Block (geteilt mit dem PC-Manager) ====
