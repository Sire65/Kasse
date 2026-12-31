// Kassen-Statistik im PC-Manager (KASSE-STATISTIK Stufe 4, 05.12.2026).
//
// ZWECK: dieselbe Ansicht wie der Reiter „📈 Statistik“ in „Kassen live“ der Club-App, aber am Stand auf dem
// Mini-PC und OHNE Internet (zu Hause über den Fernmodus aus Supabase). Quelle ist der Manager-Dienst (Loopback 47392, GET /kassen-statistik?seit=).
//
// EINE Darstellung (AGENTS Regel 3): Der Zeichenblock unten ist eine unveränderte Kopie aus kc-clubapp
// teile/kassenlive.js (Club-App 4.14.0, main fc8018d). Festlegung Hansi 05.12.2026: Kopie mit Gleichheitstest
// statt Modul über zwei Repos. tests/kasse-statistik.test.cjs vergleicht den Block Zeichen für Zeichen mit der
// festgehaltenen Kopie tests/fixtures/clubapp-kassenlive-kst.js und zeichnet mit beiden dieselben Daten.
// Innerhalb der Markierungen NICHTS ändern – Änderungen gehören in die Club-App und werden dann übernommen.
//
// Feldnamen: Der Dienst liefert camelCase (sekVerbunden, start …), die Club-App rechnet mit den Spaltennamen
// des Club-Servers (sek_verbunden, fenster_start …). Statt die Zeichenfunktionen umzuschreiben, setzt genau
// EINE Stelle (ausDienst) die Namen um.
//
// Zu Hause (Fernmodus, Build 1.0.1): pc-manager/kc-fernmodus.js lenkt denselben Abruf auf die Lese-RPC kc_stand_statistik um.
// Die Antwort trägt dann fernmodus.{sekundenAlt, sekundenSeitMeldung}: Kopfzeile nennt „vom Stand über Supabase“ und das Alter
// des letzten Hochladens; älter als 15 Min. oder unbekannt -> „veraltet“ (nie still als aktuell).
// Unbekannt ist nie OK (Regel 11): Antwortet der Dienst nicht, steht „Mini-PC-Dienst nicht erreichbar“ da;
// ältere Werte bleiben sichtbar, aber als veraltet markiert. Nur technische Werte – keine Bons, Beträge,
// Artikel oder Namen. Verkaufsmarken (Striche in der Tagesleiste) gibt es lokal bewusst nicht.
//
// Build 1.1.0 (KICC-F-118 KASSE-STATISTIK-AUSLASTUNG, 12.12.2026): wie Club-App 4.51.0 – Buchungen je 5 Min. als Balken im
// Antwortzeit-Diagramm (nur die ANZAHL, vom Mini-PC gezählt, Feld buchungen), Liste „Langsame Momente“ und Tages-Fazit als Ampel.
// Fehlt die Buchungszahl (älterer Mini-PC), bleibt sie null: Ampel grau „keine Aussage“, nie grün.
//
// Build 1.2.0 (KC-PCM-STATISTIK-BEDIENTEMPO, 22.12.2026): Abschnitt „Bedienung am Tablet“ – je Kasse und Tag der Wechsel der
// Warengruppe (KC-KASSE-WECHSEL-MESSUNG), Hänger und Bon-Speicherung (KC-KASSE-HAENGER-MESSUNG). Die Zahlen misst das Tablet,
// der Mini-PC fasst sie je 5 Minuten zusammen; bisher standen sie nur in der Tabelle. Nur im PC-Manager (unterhalb der Kopie).
// Fehlt eine Messung (ältere Kasse, älterer Mini-PC, zu Hause ohne die Lese-Migration), steht „unbekannt“ da – nie 0.
// Build 1.3.0 (r171): zusammengeführt mit KC-KASSE-WECHSEL-ANZEIGE (r169) – dieselbe Tabelle nennt auch die Uhrzeit des längsten
// Wechsels und in wie vielen Zeitfenstern gemessen wurde. Keine zweite Tabelle für dieselben Werte.
(function (global) {
  'use strict';
  // ==== KOPIE-ANFANG kc-clubapp teile/kassenlive.js (4.51.0, KICC-F-118) – nicht hier ändern ====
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
  // ==== KOPIE-ENDE ====

  // ---------- Ab hier nur PC-Manager (Stufe 4) ----------
  const DIENST = `http://${global.KC_SYNC_MANAGER_HOST || '127.0.0.1'}:${global.KC_SYNC_LIVE_MONITOR_PORT || 47392}`;
  const SCHWELLEN = { gutMs: 200, gelbMs: 1000, rotMs: 3000 }; // Festlegung Hansi: gelb ab 1 s, rot ab 3 s (wie KST_SCHWELLEN des Club-Servers)
  const ALT_MIN = 15;          // so alt darf der letzte erfolgreiche Abruf sein, sonst „veraltet“
  const SEITEN_MAX = 40;       // Blättern beim ersten Laden: 40 × 5000 Zeilen reichen für 90 Tage und viele Kassen
  const BERLIN_TAG = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
  const berlinTag = (ms) => BERLIN_TAG.format(new Date(ms));
  const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  // KC-PCM-STATISTIK-BEDIENTEMPO: Feld der Ansicht ← Feld des Dienstes (wie in kassen-statistik.js des Mini-PCs).
  const TEMPO_FELDER = [['wechsel_anzahl', 'wechselAnzahl'], ['wechsel_ms_max', 'wechselMaxMs'], ['haenger_anzahl', 'haengerAnzahl'],
    ['haenger_ms_max', 'haengerMaxMs'], ['speichern_anzahl', 'speichernAnzahl'], ['speichern_ms_max', 'speichernMaxMs']];

  // Die EINE Stelle, an der camelCase (Dienst) zu den Spaltennamen der Club-App wird. Fehlende Werte bleiben
  // null (unbekannt) – nie 0, sonst sähe eine Lücke wie „0 ms“ oder „0 % Akku“ aus.
  function ausDienst(z) {
    const x = {
      kasse: z.kasse, tag: z.tag, lebenszeichen: z.lebenszeichen || 0,
      antwort_ms_typisch: zahl(z.antwortTypischMs), antwort_ms_max: zahl(z.antwortMaxMs), antwort_anzahl: z.antwortAnzahl || 0,
      sek_verbunden: z.sekVerbunden || 0, sek_standby: z.sekStandby || 0, sek_weg: z.sekWeg || 0,
      abbrueche: z.abbrueche || 0, standby_wechsel: z.standbyWechsel || 0, akku_min: zahl(z.akkuMin), geaendert_am: z.geaendertUm || null,
    };
    if (z.start !== undefined) {
      x.fenster_start = z.start; x.abgeschlossen = !!z.abgeschlossen; x.buchungen = zahl(z.buchungen);
      for (const [feld, quelle] of TEMPO_FELDER) x[feld] = zahl(z[quelle]);
    }
    else { x.fenster = z.fenster || 0; x.erstes_fenster = z.erstesFenster || null; x.letztes_fenster = z.letztesFenster || null; }
    return x;
  }

  // Zustand: alles, was der Dienst geliefert hat, nach Schlüssel. Danach nur noch Neues (?seit=<bis>).
  // fern: null am Stand; zu Hause { sekundenAlt, sekundenSeitMeldung, standName } der letzten Antwort (Fernmodus).
  const Z = { fenster: new Map(), tage: new Map(), bis: null, geholt: 0, abgefragtUm: null, erreichbar: null, fehler: '', laedt: false, tag: '', fern: null, quelle: '' };
  // KC-FERNMODUS-QUELLE: Wählt man zu Hause einen anderen Stand, gehören die gesammelten Werte nicht mehr hierher -
  // sonst stünden zwei Stände gemischt da und die älteren Werte des neuen kämen nie (?seit=).
  function quellePruefen() {
    const q = global.KCFernmodus?.quelle?.() || '';
    if (!q || q === Z.quelle) return false;
    const gewechselt = !!Z.quelle;
    Z.quelle = q;
    if (gewechselt) { Z.fenster.clear(); Z.tage.clear(); Object.assign(Z, { bis: null, geholt: 0, abgefragtUm: null, erreichbar: null, fehler: '', fern: null }); }
    return gewechselt;
  }

  // Liest den Dienst; blättert, solange er „nicht vollständig“ meldet. holen ist austauschbar (Test).
  async function laden(holen = global.fetch.bind(global)) {
    if (Z.laedt) return Z;
    Z.laedt = true;
    try {
      for (let seite = 0; seite < SEITEN_MAX; seite++) {
        quellePruefen();
        const antwort = await holen(`${DIENST}/kassen-statistik?limit=5000${Z.bis ? `&seit=${encodeURIComponent(Z.bis)}` : ''}`,
          { cache: 'no-store', signal: global.AbortSignal?.timeout ? AbortSignal.timeout(8000) : undefined });
        if (!antwort.ok) {
          // Der Fernmodus meldet zu Hause einen eigenen Hinweis (z. B. Migration fehlt) - der steht dann statt des Mini-PC-Textes da.
          let hinweis = ''; try { hinweis = String(((await antwort.json()) || {}).hinweis || ''); } catch (e) { hinweis = ''; }
          throw Object.assign(new Error(antwort.status === 503 ? 'Datenbank des Mini-PC-Dienstes nicht bereit' : `Antwort ${antwort.status}`), { hinweis });
        }
        const d = await antwort.json();
        if (quellePruefen()) continue; // Antwort gehört noch zum vorigen Stand
        Z.fern = d.fernmodus && typeof d.fernmodus === 'object' ? { ...d.fernmodus } : null;
        for (const f of d.fenster || []) Z.fenster.set(`${f.kasse}|${f.start}`, ausDienst(f));
        for (const t of d.tage || []) Z.tage.set(`${t.kasse}|${t.tag}`, ausDienst(t));
        Z.abgefragtUm = d.abgefragtUm || new Date().toISOString();
        const weiter = d.vollstaendig === false && d.bis && d.bis !== Z.bis;
        if (d.bis) Z.bis = d.bis;
        if (!weiter) break;
      }
      Z.erreichbar = true; Z.fehler = ''; Z.geholt = Date.now();
    } catch (e) {
      Z.erreichbar = false; Z.fehler = (e && e.hinweis) || 'Mini-PC-Dienst nicht erreichbar';
    } finally { Z.laedt = false; }
    return Z;
  }

  // Zu Hause: wie alt sind die Werte? Alter beim Abruf + Zeit seit dem Abruf. null = unbekannt (nie „aktuell“).
  const alterText = (sek) => (sek < 60 ? `${sek} s` : kstDauer(sek));
  function fernAlter() {
    if (!Z.fern) return null;
    const seitAbruf = Math.max(0, Math.floor((Date.now() - Z.geholt) / 1000));
    const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v + seitAbruf : null);
    return { hochgeladen: n(Z.fern.sekundenAlt), meldung: n(Z.fern.sekundenSeitMeldung) };
  }

  const tagPlus = (tag, n) => { const [y, m, d] = tag.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

  // Die Daten eines Tages in der Form, die die Club-Ansicht vom Server bekommt (ohne Buchungen).
  function tagesDaten(tag) {
    const heute = berlinTag(Date.now());
    const t = tag || heute;
    const fenster = [...Z.fenster.values()].filter((f) => f.tag === t).sort((a, b) => String(a.fenster_start).localeCompare(String(b.fenster_start)));
    const tage = [...Z.tage.values()];
    return { heute, tag: t, schwellen: SCHWELLEN, fenster, tage, buchungen: {} };
  }

  // ---------- KC-PCM-STATISTIK-BEDIENTEMPO: Wechsel der Warengruppe, Hänger, Bon-Speicherung ----------
  // Je Kasse über den Tag: Anzahl = Summe der bekannten Fenster, längster Wert = Höchstwert. null = in keinem Fenster gemessen.
  const TEMPO_ARTEN = [['wechsel', 'Wechsel der Warengruppe'], ['haenger', 'Hänger (Bildschirm über 1 s ohne Reaktion)'], ['speichern', 'Bon speichern']];
  function tempoSumme(fenster) {
    const s = {};
    for (const f of fenster || []) {
      const x = s[f.kasse || '?'] || (s[f.kasse || '?'] = { kasse: f.kasse || '?', fenster: 0, wechsel: null, wechselMax: null, haenger: null, haengerMax: null, speichern: null, speichernMax: null, wechselGemessen: 0, wechselMaxStart: null });
      x.fenster++;
      if (zahl(f.wechsel_anzahl) !== null) x.wechselGemessen++;
      if (zahl(f.wechsel_ms_max) !== null && (x.wechselMax === null || f.wechsel_ms_max > x.wechselMax)) x.wechselMaxStart = f.fenster_start;
      for (const [art] of TEMPO_ARTEN) {
        const n = zahl(f[`${art}_anzahl`]), m = zahl(f[`${art}_ms_max`]);
        if (n !== null) x[art] = (x[art] || 0) + n;
        if (m !== null) x[`${art}Max`] = Math.max(x[`${art}Max`] ?? 0, m);
      }
    }
    return Object.values(s).sort((a, b) => String(a.kasse).localeCompare(String(b.kasse)));
  }
  // Ein Fenster gilt als langsam bedient: Hänger gezählt, oder Wechsel/Bon-Speicherung ab der gelben Schwelle (1 s).
  const tempoLangsam = (f, sw) => (zahl(f.haenger_anzahl) || 0) > 0 || (zahl(f.wechsel_ms_max) ?? -1) >= sw.gelbMs || (zahl(f.speichern_ms_max) ?? -1) >= sw.gelbMs;
  const tempoMarke = (ms, sw) => { const st = kstAntwortStufe(ms, sw); return st === 'fehlt' ? ' ❌' : st === 'warn' ? ' ⚠️' : ''; };
  const TEMPO_LISTE_MAX = 40;
  function tempoHtml(fenster, sw) {
    const summen = tempoSumme(fenster);
    if (!summen.length) return '';
    const zelle = (n, max, mitMarke = true) => (n === null ? '<span data-kstempo-unbekannt="1">unbekannt</span>'
      : n === 0 ? '0×' : `${n}× · längster ${kstMs(max)}${mitMarke ? tempoMarke(max, sw) : ''}`);
    const wann = (start) => { const t0 = start ? Date.parse(start) : NaN; return Number.isFinite(t0) ? `${kstUhr(t0)}–${kstUhr(t0 + KST_FENSTER_MS)}` : '–'; };
    const nichts = summen.every((s) => s.wechsel === null && s.haenger === null && s.speichern === null);
    // Ein Hänger ist schon ab 1 s gezählt – dort sagt die Marke nichts Neues, darum nur ab Rot (3 s).
    const tabelle = `<div class="ks-tab"><table data-kstempo="${summen.length}"><thead><tr><th>Kasse</th><th>Wechsel der Warengruppe</th><th>Hänger (über 1 s ohne Reaktion)</th><th>Bon speichern</th><th>längster Wechsel um</th><th>Wechsel gemessen</th></tr></thead><tbody>
      ${summen.map((s) => `<tr data-kstempo-kasse="${esc(s.kasse)}"><td>${esc(klKasseName(s.kasse))}</td><td>${zelle(s.wechsel, s.wechselMax)}</td>
        <td>${s.haenger === null ? zelle(null) : s.haenger === 0 ? '0×' : `${s.haenger}× · längster ${kstMs(s.haengerMax)}${kstAntwortStufe(s.haengerMax, sw) === 'fehlt' ? ' ❌' : ' ⚠️'}`}</td><td>${zelle(s.speichern, s.speichernMax)}</td>
        <td>${wann(s.wechselMaxStart)}</td><td>${s.wechselGemessen === 0 ? 'nein' : s.wechselGemessen === s.fenster ? 'ganze Zeit' : `${s.wechselGemessen} von ${s.fenster} Zeitfenstern`}</td></tr>`).join('')}
    </tbody></table></div>`;
    const langsam = (fenster || []).filter((f) => tempoLangsam(f, sw)).sort((x, y) => String(x.fenster_start).localeCompare(String(y.fenster_start)) || String(x.kasse).localeCompare(String(y.kasse)));
    const wert = (n, max) => (n === null ? 'unbekannt' : n === 0 ? '–' : `${n}× · ${kstMs(max)}${tempoMarke(max, sw)}`);
    const liste = nichts ? '' : !langsam.length
      ? `<p class="hinweis ks-hinweis" data-kstempo-ruhig="1">Keine langsame Bedienung gemessen (kein Hänger, kein Wechsel und keine Bon-Speicherung ab ${kstMs(sw.gelbMs)}).</p>`
      : `<p class="ks-hinweis" style="margin-top:10px"><b>🐢 Zeiten mit langsamer Bedienung</b> (Hänger, oder Wechsel und Bon-Speicherung ab ${kstMs(sw.gelbMs)})</p><div class="ks-tab"><table data-kstempo-langsam="${langsam.length}"><thead><tr><th>Uhrzeit</th><th>Kasse</th><th>Wechsel</th><th>Hänger</th><th>Bon speichern</th><th>Buchungen</th></tr></thead><tbody>
        ${langsam.slice(0, TEMPO_LISTE_MAX).map((f) => { const s0 = Date.parse(f.fenster_start), n = kstBuchZahl(f);
          return `<tr><td>${kstUhr(s0)}–${kstUhr(s0 + KST_FENSTER_MS)}</td><td>${esc(klKasseName(f.kasse))}</td><td>${wert(zahl(f.wechsel_anzahl), zahl(f.wechsel_ms_max))}</td>
            <td>${wert(zahl(f.haenger_anzahl), zahl(f.haenger_ms_max))}</td><td>${wert(zahl(f.speichern_anzahl), zahl(f.speichern_ms_max))}</td><td>${n === null ? 'unbekannt' : n}</td></tr>`; }).join('')}
      </tbody></table></div>${langsam.length > TEMPO_LISTE_MAX ? `<p class="ks-hinweis"><small>Die ersten ${TEMPO_LISTE_MAX} von ${langsam.length} Zeiten.</small></p>` : ''}`;
    const fuss = nichts
      ? `<p class="ks-hinweis ks-warn" data-kstempo-fehlt="1"><small>⚠️ Für diesen Tag liegt keine Messung vor${Z.fern ? ' (zu Hause kommen diese Werte erst nach der Supabase-Migration zum Lesen an)' : ' (Kasse oder Mini-PC noch ohne die Messung)'}. Das heißt nicht, dass die Bedienung schnell war.</small></p>`
      : `<p class="ks-hinweis"><small>Das Tablet misst selbst: Wechsel = vom Antippen einer Warengruppe bis die Artikel neu gezeichnet sind; Hänger = Bildschirm über 1 s ohne Reaktion; Bon speichern = Dauer der Speicherung. Je 5 Min. sieht man die Anzahl und den längsten Wert. ⚠️ ab ${kstMs(sw.gelbMs)}, ❌ ab ${kstMs(sw.rotMs)}. „unbekannt“ = die Kasse hat diese Zahl nicht geschickt.</small></p>`;
    return `<h4 class="ks-h">👆 Bedienung am Tablet (Wechsel der Warengruppe, Hänger, Bon speichern)</h4>${tabelle}${liste}${fuss}`;
  }

  // Seite wie kstHtml() der Club-App; Unterschiede: Kopfzeile nennt den Mini-PC-Dienst statt Server/Stand,
  // keine Buchungsstriche. Klassen mit Präfix ks- wie in der Club-App, Stil auf .kc-kst begrenzt.
  function html(tag) {
    const d = tagesDaten(tag);
    const tagWahl = `<div class="ks-tagwahl"><button type="button" class="kc-kst-knopf" data-kstag="-1" aria-label="Vortag">‹</button>
      <input type="date" data-ksdatum value="${esc(d.tag)}" max="${esc(d.heute)}" aria-label="Tag">
      <button type="button" class="kc-kst-knopf" data-kstag="1" aria-label="Folgetag" ${d.tag >= d.heute ? 'disabled' : ''}>›</button>
      <button type="button" class="kc-kst-knopf" data-ksneu="1" aria-label="Neu laden">↻</button></div>`;
    if (Z.erreichbar === null && !Z.geholt) return tagWahl + '<p class="ks-hinweis">⏳ Statistik wird vom Mini-PC-Dienst geladen …</p>';
    if (!Z.geholt) return tagWahl + `<p class="ks-hinweis ks-warn" data-ksfehlt="1">⚠️ <b>${esc(Z.fehler || 'Mini-PC-Dienst nicht erreichbar')}</b> – es liegen keine Werte vor. Das heißt nicht, dass die Kassen in Ordnung sind.</p>`;
    const sw = d.schwellen;
    const fa = fernAlter();
    const fernAlt = !!fa && (fa.hochgeladen === null || fa.hochgeladen > ALT_MIN * 60);
    const alt = Z.erreichbar === false || (Date.now() - Z.geholt) / 60000 > ALT_MIN || fernAlt;
    const kassen = [...new Set(d.fenster.map((f) => f.kasse))].filter(Boolean).sort();
    const summen = kstSumme(d.fenster), a = kstAchse(d.fenster, d.buchungen);
    const fehlerTeil = Z.erreichbar === false ? `⚠️ <b>${esc(Z.fehler)}</b> · ` : '';
    const veraltetTeil = alt ? ' · ⚠️ <b data-ksalt="1">veraltet</b>' : '';
    const kopf = !fa
      ? `<p class="ks-hinweis${alt ? ' ks-warn' : ''}"><small>${fehlerTeil}5-Minuten-Werte vom Mini-PC-Dienst · Stand ${esc(klUhr(new Date(Z.geholt).toISOString()).slice(0, 5))}${veraltetTeil} · nur Technik, keine Beträge</small></p>`
      : `<p class="ks-hinweis${alt ? ' ks-warn' : ''}" data-ksfern="1"><small>${fehlerTeil}🏠 Zu Hause: 5-Minuten-Werte vom Stand${Z.fern.standName ? ` „${esc(Z.fern.standName)}“` : ''} über Supabase · `
        + (fa.hochgeladen === null ? '<b>der Stand hat noch keine Statistik hochgeladen</b>' : `zuletzt hochgeladen vor <b data-kshochgeladen="${fa.hochgeladen}">${esc(alterText(fa.hochgeladen))}</b>`)
        + ` · abgerufen ${esc(klUhr(new Date(Z.geholt).toISOString()).slice(0, 5))}${veraltetTeil}`
        + (fa.meldung === null ? ' · Stand hat sich noch nie gemeldet' : fa.meldung > 120 ? ` · Stand meldet sich seit ${esc(alterText(fa.meldung))} nicht` : '')
        + ' · nur Technik, keine Beträge</small></p>';
    const legende = `<p class="ks-leg"><span><i style="background:${KST_FARBE.verbunden}"></i>verbunden</span><span><i style="background:${KST_FARBE.standby}"></i>🌙 Standby (Bildschirm aus)</span><span><i style="background:${KST_FARBE.weg}"></i>🔴 Verbindung weg</span><span><i class="ks-leer"></i>keine Daten</span></p>`;
    // Am breiten PC-Bildschirm stehen die Kassen nebeneinander (ks-raster), sonst würden die für das Handy gezeichneten
    // Diagramme auf volle Breite gestreckt und die Schrift riesig. Die Diagramme selbst bleiben die der Club-App.
    const zeilen = (zeichne) => `<div class="ks-raster">${kassen.map((k) => `<div class="ks-zeile"><b>${esc(klKasseName(k))}</b>${zeichne(k)}</div>`).join('')}</div>`;
    const nur = (k) => d.fenster.filter((f) => f.kasse === k);
    const bMax = kstBuchMax(d.fenster);
    return tagWahl + kopf + (!a ? '<p class="ks-hinweis">Für diesen Tag gibt es keine Werte vom Mini-PC.</p>' : `
      ${kstFazitHtml(kstFazit(d.fenster, sw))}
      <h4 class="ks-h">📊 Überblick ${esc(klDatum(d.tag))}</h4>${kstTabelleHtml(summen, sw)}
      <p class="ks-hinweis"><small>Verfügbar = verbunden + Standby im Verhältnis zur gemessenen Zeit (Standby ist kein Ausfall). Antwortzeit: bis ${kstMs(sw.gutMs)} gut, ⚠️ ab ${kstMs(sw.gelbMs)}, ❌ ab ${kstMs(sw.rotMs)}.</small></p>
      <h4 class="ks-h">🕒 Tagesleiste</h4>${legende}${zeilen((k) => kstLeisteSvg(nur(k), [], a))}
      <h4 class="ks-h">⏱️ Antwortzeit (Linie typisch, Punkte langsamste) und Buchungen (Balken je 5 Min.)</h4>${zeilen((k) => kstAntwortSvg(nur(k), a, sw, bMax))}
      <h4 class="ks-h">🐢 Langsame Momente (Spitze ab ${kstMs(sw.rotMs)} oder Zeit „weg“)</h4>${kstLangsamHtml(d.fenster, sw)}
      ${tempoHtml(d.fenster, sw)}
      <h4 class="ks-h">🔴 Verbindung weg ↔ 🌙 Bildschirm dunkel</h4>${kstBalkenHtml(summen)}
      <h4 class="ks-h">🔋 Akku (niedrigster Stand je 5 Min.)</h4>${zeilen((k) => kstAkkuSvg(nur(k), a))}`) + `
      <h4 class="ks-h">📅 Markttage im Vergleich</h4>${kstTageHtml(d.tage, sw)}
      <p class="ks-hinweis"><small>Die Tablets messen die Antwortzeit des Mini-PCs auf ihr Lebenszeichen (WLAN-Stärke kann ein Browser nicht lesen). Länger als 30 Min. „weg“ oder 4 Std. Standby zählt nicht mehr (Feierabend) – dann steht „keine Daten“. Werte der 5-Min.-Fenster 90 Tage, Tagessummen die ganze Saison.</small></p>`;
  }

  global.KCKassenStatistik = {
    version: '1.3.1', DIENST, SCHWELLEN, ausDienst, laden, html, tagesDaten, tagPlus, berlinTag, tempoSumme, tempoHtml, zustand: Z,
    // für den Gleichheitstest
    kst: { kstSumme, kstAchse, kstLeisteSvg, kstAntwortSvg, kstAkkuSvg, kstBalkenHtml, kstTabelleHtml, kstTageHtml, kstVerfuegbar, kstAntwortStufe, kstMs, kstDauer,
      kstBuchMax, kstVielGrenze, kstLangsamHtml, kstFazit, kstFazitHtml },
  };
})(window);
