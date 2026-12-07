// „🧑‍🍳 Wer ist da?“ – Anwesenheits-Tafel im Dienstplan-Fenster der Kasse (07.12.2026, Betreiber: „könnte diese Anzeige auch auf der Kasse
// angezeigt werden unter Dienstplan, evtl. als eigener Button … für alle, nach Marktschluss einspielen“). Gleiche Tafel wie in der Club-App
// (KC-CLUB-DIENST-TAFEL, Konzept KICC docs/KONZEPT-CLUB-DIENST-TAFEL.md), aber mit den Daten, die an der Kasse schon liegen:
//   - Dienstplan: KCDienstplanKasse (Companion → PC-Manager, Kürzel wie in der Bedienerliste)
//   - Stempel:    KCTeamPraesenz (alle Kassen über den PC-Manager; ohne Verbindung nur die Stempel DIESER Kasse – dann steht das deutlich da)
// Kein eigener Abruf, kein Internet, keine Club-App: neu gezeichnet wird alle 30 s und wenn die Ampel neue Stempel meldet.
// Lämpchen: grün > 50 % Dienst übrig, gelb bis 20 %, rot darunter; komplett rot + blinkend über der geplanten Zeit; grau = nicht gestempelt.
// „Nur Plan“ (nicht gestempelt) ist nie grün. Offenes Kommen von gestern oder älter als 12 Std. = „Gehen fehlt“ (nicht „da“).
// Nur ES2019 und keine flex-gap/inset – alte Kassen-Tablets (siehe tests/altbrowser-regeln.test.cjs).
(function (global) {
  'use strict';
  const C = { gelb: 0.5, rot: 0.2, fehltMin: 15, kommtStd: 2, abloeseMin: 30, puenktlichMin: 5, fruehMin: 120, gehenMaxStd: 12, zeichnenMs: 30000, kommtZeigen: 3 };
  const H = 3600000, M = 60000;
  let uhr = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  const zwei = (n) => String(n).padStart(2, '0');
  const uhrzeit = (ms) => { const d = new Date(ms); return zwei(d.getHours()) + ':' + zwei(d.getMinutes()); };
  const tagIso = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()); };
  const gleicherTag = (a, b) => tagIso(a) === tagIso(b);
  const zeitpunkt = (ms, t) => (gleicherTag(ms, t) ? uhrzeit(ms) : new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' ' + uhrzeit(ms));
  function dauer(min) { min = Math.max(0, Math.round(min)); const h = Math.floor(min / 60), m = min % 60; return (h ? h + ' Std.' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' Min.' : ''); }
  const name = (s) => String(s || '').trim().toLowerCase();

  // ---------- Daten zusammenführen (rein, tests/kasse-wer-ist-da.test.cjs) ----------
  // schichten: [{date, start, end, pseudonym, area}] · ereignisse: Stempel (KC_TIME_CLOCK_V1) · personen: Bedienerliste [{id, name}]
  function schichtMs(s) {
    const a = Date.parse(s.date + 'T' + s.start + ':00'); let e = Date.parse(s.date + 'T' + s.end + ':00');
    if (!isFinite(a) || !isFinite(e)) return null;
    if (e <= a) e += 24 * H; // über Mitternacht
    return { s: a, e, bereich: String(s.area || '').trim() || null };
  }
  function zeilenBauen(schichten, ereignisse, personen, t) {
    const tagBeginn = new Date(t); tagBeginn.setHours(0, 0, 0, 0);
    const nachName = new Map(), nachId = new Map();
    (personen || []).forEach((p) => { if (p && p.id && p.id !== 'team') { nachName.set(name(p.name), p); nachId.set(p.id, p); } });
    const zeilen = new Map();
    const zeile = (schluessel, anzeige, id) => { if (!zeilen.has(schluessel)) zeilen.set(schluessel, { id: id || null, name: anzeige, dienste: [], ev: [] }); return zeilen.get(schluessel); };
    (schichten || []).forEach((s) => {
      if (!s || !s.pseudonym || name(s.area) === 'bereitschaft') return; // Bereitschaft ist kein Dienst am Stand
      const d = schichtMs(s); if (!d || d.e <= tagBeginn.getTime() || d.s > t + 24 * H) return;
      const p = nachName.get(name(s.pseudonym));
      zeile(p ? p.id : 'n:' + name(s.pseudonym), p ? p.name : s.pseudonym, p && p.id).dienste.push(d);
    });
    (ereignisse || []).forEach((e) => {
      if (!e || !e.personId || e.voidedAt || (e.kind !== 'in' && e.kind !== 'out')) return;
      const ms = Date.parse(e.effectiveAt); if (!isFinite(ms) || ms < t - 36 * H) return;
      const p = nachId.get(e.personId);
      zeile(e.personId, p ? p.name : e.personId, e.personId).ev.push({ art: e.kind, ms, quelle: e.source === 'manager' ? 'manager' : 'kasse' });
    });
    return [...zeilen.values()].map((z) => {
      z.ev.sort((a, b) => a.ms - b.ms); z.dienste.sort((a, b) => a.s - b.s);
      const letzte = z.ev[z.ev.length - 1];
      const paare = []; let offen = null;
      z.ev.forEach((e) => { if (e.art === 'in') { if (offen) paare.push({ kommen: offen, gehen: null }); offen = e; } else { paare.push({ kommen: offen, gehen: e }); offen = null; } });
      if (offen) paare.push({ kommen: offen, gehen: null });
      return { id: z.id, name: z.name, dienste: z.dienste,
        stand: letzte && letzte.art === 'in' ? { an: true, seit: letzte.ms, quelle: letzte.quelle } : { an: false },
        paare: paare.filter((p) => ((p.gehen || p.kommen) || {}).ms >= tagBeginn.getTime()) };
    }).filter((z) => z.dienste.length || z.stand.an || z.paare.length);
  }

  // ---------- Einordnen (wie die Club-App) ----------
  const farbe = (rest) => (rest > C.gelb ? 'gruen' : rest > C.rot ? 'gelb' : 'rot');
  function farbton(rest) {
    const r = Math.min(1, Math.max(0, rest));
    return r > C.gelb ? Math.round(50 + ((r - C.gelb) / (1 - C.gelb)) * 70) : r > C.rot ? Math.round(32 + ((r - C.rot) / (C.gelb - C.rot)) * 18) : Math.round((r / C.rot) * 15);
  }
  function einordnen(z, t) {
    const l = z.dienste || [], st = z.stand || {};
    if (st.an) {
      const seit = st.seit;
      const d = l.find((x) => seit >= x.s - C.fruehMin * M && seit < x.e) || l.find((x) => t >= x.s && t < x.e) || null;
      if (!(t - seit <= C.gehenMaxStd * H) || (!d && !gleicherTag(seit, t))) return { art: 'gehen_fehlt', d: null, led: 'grau', seit };
      if (!d) return { art: 'ohne_plan', d: null, led: 'gruen' };
      if (t >= d.e) return { art: 'ueberzeit', d, rest: 0, led: 'rot', ueberMin: Math.floor((t - d.e) / M) };
      if (t < d.s) return { art: 'frueh', d, rest: 1, led: 'gruen' };
      const rest = (d.e - t) / (d.e - d.s);
      return { art: 'anwesend', d, rest, led: farbe(rest), restMin: Math.ceil((d.e - t) / M) };
    }
    const lauf = l.find((x) => t >= x.s && t < x.e);
    if (lauf) {
      const weg = (z.paare || []).some((p) => p.kommen && p.gehen && p.gehen.ms > lauf.s - C.fruehMin * M && p.gehen.ms <= t);
      if (weg) return { art: 'gegangen', d: lauf, led: 'grau', frueher: true };
      const spaetMin = Math.floor((t - lauf.s) / M);
      return { art: 'nur_plan', d: lauf, rest: (lauf.e - t) / (lauf.e - lauf.s), led: 'grau', warn: spaetMin >= C.fehltMin, spaetMin, restMin: Math.ceil((lauf.e - t) / M) };
    }
    const naechst = l.find((x) => x.s > t);
    if (naechst) { const vor = naechst.s - t; return { art: 'kommt', d: naechst, led: 'grau', ankunft: vor <= C.kommtStd * H ? 1 - vor / (C.kommtStd * H) : null, inMin: Math.ceil(vor / M) }; }
    return { art: 'gegangen', d: l[l.length - 1] || null, led: 'grau' };
  }
  function abloeser(zeilen) {
    const alle = []; (zeilen || []).forEach((z) => (z.dienste || []).forEach((d) => alle.push({ s: d.s, e: d.e, bereich: d.bereich, name: z.name, key: z.id || z.name })));
    const tagEnde = alle.length ? Math.max.apply(null, alle.map((d) => d.e)) : 0, gleich = (a, b) => (a.bereich || '') === (b.bereich || ''), f = C.abloeseMin * M;
    return (z, d) => {
      if (!d) return null; const k = z.id || z.name;
      const nach = alle.filter((x) => x.key !== k && gleich(x, d) && x.s >= d.e - f && x.s <= d.e + f).sort((a, b) => a.s - b.s)[0];
      if (nach) return { name: nach.name, s: nach.s };
      if (d.e >= tagEnde || alle.some((x) => x.key !== k && gleich(x, d) && x.s <= d.e && x.e > d.e)) return null;
      return { luecke: true, ab: d.e, bereich: d.bereich || null };
    };
  }
  function abweichung(seit, d) {
    if (!d) return ''; const m = Math.round((seit - d.s) / M);
    return Math.abs(m) <= C.puenktlichMin ? 'pünktlich' : m > 0 ? '+' + dauer(m) + ' später' : dauer(-m) + ' früher';
  }

  // ---------- Anzeige ----------
  function led(o) { return '<span class="wid-led wid-led-' + o.led + (o.art === 'ueberzeit' ? ' wid-blink' : '') + (o.art === 'nur_plan' || o.art === 'kommt' ? ' wid-hohl' : '') + '" aria-hidden="true"></span>'; }
  function balken(breite, stil, klasse) { return '<div class="wid-balken' + (klasse ? ' ' + klasse : '') + '"><i style="width:' + (breite * 100).toFixed(1) + '%' + (stil ? ';' + stil : '') + '"></i></div>'; }
  function zeileHtml(z, o, abl, t) {
    const st = z.stand || {};
    const her = st.an ? (st.quelle === 'manager' ? '✍️ nachgetragen' : '⏱️ Stechuhr') : o.art === 'nur_plan' ? '🗓️ nur Plan – nicht gestempelt' : '';
    const plan = o.d ? 'Plan ' + uhrzeit(o.d.s) + '–' + uhrzeit(o.d.e) + (o.d.bereich ? ' · ' + esc(o.d.bereich) : '') : 'ohne Plan';
    const seit = st.an ? 'seit ' + zeitpunkt(st.seit, t) + (o.d ? ' (' + abweichung(st.seit, o.d) + ')' : '') : '';
    let b = '', text = '';
    if (o.art === 'ueberzeit') { b = balken(1, 'background:hsl(0,78%,45%)'); text = '<b class="wid-rot">+' + dauer(o.ueberMin) + ' über der Zeit</b>'; }
    else if (o.art === 'anwesend') { b = balken(o.rest, 'background:hsl(' + farbton(o.rest) + ',78%,42%)'); text = 'noch ' + dauer(o.restMin); }
    else if (o.art === 'frueh') { b = balken(1, 'background:hsl(120,60%,38%)'); text = 'früh da – Dienst ab ' + uhrzeit(o.d.s); }
    else if (o.art === 'nur_plan') { b = balken(o.rest, '', 'wid-plan'); text = o.warn ? '❗ seit ' + uhrzeit(o.d.s) + ' erwartet (' + dauer(o.spaetMin) + ')' : 'noch ' + dauer(o.restMin) + ' laut Plan'; }
    else if (o.art === 'ohne_plan') text = 'ohne Plan';
    else if (o.art === 'gehen_fehlt') text = '<b class="wid-rot">Gehen fehlt</b>';
    const a = abl ? abl(z, o.d) : null;
    const ab = a && a.name ? '<div class="wid-klein">↪ Ablöse: <b>' + esc(a.name) + '</b> ' + (a.s > t ? 'in ' + dauer((a.s - t) / M) : 'seit ' + uhrzeit(a.s)) + '</div>' : '';
    return '<div class="wid-z wid-' + o.art + '">' + led(o) + '<div class="wid-mitte"><div><b>' + esc(z.name) + '</b> <small>' + her + '</small></div><small class="wid-grau">' + [seit, plan].filter(Boolean).join(' · ') + '</small>' + b + ab + '</div><div class="wid-rest">' + text + '</div></div>';
  }
  function kommtHtml(z, o, t, zeilen) {
    const vor = zeilen.find((y) => y !== z && (y.dienste || []).some((d) => (d.bereich || '') === (o.d.bereich || '') && Math.abs(d.e - o.d.s) <= C.abloeseMin * M && d.e > t));
    return '<div class="wid-z wid-kommt">' + led(o) + '<div class="wid-mitte"><div><b>' + esc(z.name) + '</b> <small>Plan ' + uhrzeit(o.d.s) + '–' + uhrzeit(o.d.e) + (o.d.bereich ? ' · ' + esc(o.d.bereich) : '') + '</small></div>' +
      (o.ankunft != null ? balken(o.ankunft, '', 'wid-ankunft') : '') + (vor ? '<div class="wid-klein">löst <b>' + esc(vor.name) + '</b> ab</div>' : '') + '</div><div class="wid-rest">noch ' + dauer(o.inMin) + '</div></div>';
  }
  function gegangenHtml(z, o) {
    const p = (z.paare || []).map((x) => (x.kommen ? uhrzeit(x.kommen.ms) : '?') + '–' + (x.gehen ? uhrzeit(x.gehen.ms) : '…')).join(', ');
    return '<div class="wid-z wid-gegangen">' + led(o) + '<div class="wid-mitte"><div><b>' + esc(z.name) + '</b>' + (o.frueher ? ' <small>vor Dienstende gegangen</small>' : '') + '</div><small class="wid-grau">' + (p || (o.d ? 'Plan ' + uhrzeit(o.d.s) + '–' + uhrzeit(o.d.e) + ' · nicht gestempelt' : '')) + '</small></div></div>';
  }
  function html(zeilen, t, info) {
    const abl = abloeser(zeilen), liste = zeilen.map((z) => ({ z, o: einordnen(z, t) }));
    const RANG = { ueberzeit: 0, anwesend: 1, frueh: 2, ohne_plan: 3 };
    const da = liste.filter((x) => x.o.art in RANG).sort((a, b) => RANG[a.o.art] - RANG[b.o.art] || (a.o.rest == null ? 2 : a.o.rest) - (b.o.rest == null ? 2 : b.o.rest) || a.z.name.localeCompare(b.z.name, 'de'));
    const plan = liste.filter((x) => x.o.art === 'nur_plan').sort((a, b) => Number(b.o.warn) - Number(a.o.warn) || a.o.d.s - b.o.d.s);
    const fehlt = liste.filter((x) => x.o.art === 'gehen_fehlt');
    const kommt = liste.filter((x) => x.o.art === 'kommt').sort((a, b) => a.o.d.s - b.o.d.s);
    const weg = liste.filter((x) => x.o.art === 'gegangen').sort((a, b) => a.z.name.localeCompare(b.z.name, 'de'));
    const luecken = new Map();
    da.concat(plan).forEach((x) => { const a = abl(x.z, x.o.d); if (a && a.luecke && a.ab > t) luecken.set((a.bereich || '') + '|' + a.ab, a); });
    const z = (x) => zeileHtml(x.z, x.o, abl, t);
    return '<div class="wid-stand' + (info.lokal ? ' wid-warn' : '') + '">' + (info.lokal ? '⚠️ Keine Verbindung zum PC-Manager – nur Stempel dieser Kasse.' : 'Stempel aller Kassen' + (info.stempelStand ? ' · Stand ' + uhrzeit(info.stempelStand) : '')) +
      (info.planStand ? ' · Plan ' + esc(info.planStand) : '') + '</div>' +
      '<div class="wid-zahl">🟢 ' + da.length + ' da' + (plan.length ? ' · ◌ ' + plan.length + ' nur laut Plan' : '') + (kommt.length ? ' · ⏳ ' + kommt.length + ' kommen noch' : '') + '</div>' +
      [...luecken.values()].sort((a, b) => a.ab - b.ab).map((a) => '<div class="wid-hinweis">⚠️ ab ' + uhrzeit(a.ab) + ' ' + (a.bereich ? 'im Bereich ' + esc(a.bereich) + ' ' : '') + 'niemand eingeplant</div>').join('') +
      (fehlt.length ? '<div class="wid-hinweis">⚠️ Gehen nicht gestempelt – zählt nicht als „da“:</div>' + fehlt.map(z).join('') : '') +
      (da.length || plan.length ? da.concat(plan).map(z).join('') : '<p class="wid-grau">Gerade ist niemand gestempelt oder eingeplant.</p>') +
      (kommt.length ? '<h3 class="wid-h">⏳ Als Nächstes kommt</h3>' + kommt.slice(0, C.kommtZeigen).map((x) => kommtHtml(x.z, x.o, t, zeilen)).join('') +
        (kommt.length > C.kommtZeigen ? '<details><summary>später heute (' + (kommt.length - C.kommtZeigen) + ')</summary>' + kommt.slice(C.kommtZeigen).map((x) => kommtHtml(x.z, x.o, t, zeilen)).join('') + '</details>' : '') : '') +
      (weg.length ? '<details class="wid-weg"><summary>Schon gegangen (' + weg.length + ')</summary>' + weg.map((x) => gegangenHtml(x.z, x.o)).join('') + '</details>' : '') +
      '<details class="wid-weg"><summary>Was bedeuten die Farben?</summary><p class="wid-grau">Lämpchen <b>grün</b>: mehr als die Hälfte des Dienstes übrig, <b>gelb</b>: bis ein Fünftel, <b>rot</b>: weniger. ' +
      '<b>Komplett rot und blinkend</b>: die geplante Zeit ist um, die Person ist noch da. <b>Grau</b>: nicht gestempelt bzw. nicht da. ⏱️ an einer Kasse gestempelt · ✍️ im PC-Manager nachgetragen · 🗓️ nur Plan = steht im Dienstplan, hat aber nicht gestempelt. ' +
      'Der blaue Balken füllt sich in den 2 Stunden vor Dienstbeginn. In der App gestempelte Zeiten sieht die Kasse nicht.</p></details>';
  }

  function daten() {
    const dp = global.KCDienstplanKasse, tp = global.KCTeamPraesenz;
    let personen = []; try { personen = typeof global.normalizeOperatorProfiles === 'function' ? global.normalizeOperatorProfiles() : []; } catch (e) { personen = []; }
    return { schichten: dp && dp.schichten ? dp.schichten() : [], ereignisse: tp && tp.ereignisse ? tp.ereignisse() : [], personen,
      info: { lokal: !tp || !tp.quelle || tp.quelle() !== 'zentral', stempelStand: tp && tp.stand ? tp.stand() : null, planStand: dp && dp.standText ? dp.standText() : '' } };
  }
  function zeichnen() {
    const el = document.getElementById('werIstDaInhalt'); if (!el) return;
    const t = Date.now(), d = daten();
    el.innerHTML = html(zeilenBauen(d.schichten, d.ereignisse, d.personen, t), t, d.info);
  }
  function oeffnen() {
    const dlg = document.getElementById('werIstDaDialog'); if (!dlg) return;
    zeichnen();
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    clearInterval(uhr); uhr = setInterval(() => { if (!dlg.open) { clearInterval(uhr); uhr = null; return; } zeichnen(); }, C.zeichnenMs);
  }
  function verdrahte() {
    const b = document.getElementById('werIstDaBtn'); if (b) b.onclick = oeffnen;
    const g = document.getElementById('werIstDaGrossBtn');
    if (g) g.onclick = () => { const dlg = document.getElementById('werIstDaDialog'); if (!dlg) return; dlg.classList.toggle('wid-gross'); g.textContent = dlg.classList.contains('wid-gross') ? '✕ Klein' : '⛶ Groß'; };
    // neue Stempel → sofort neu zeichnen (nur wenn offen; kein eigener Abruf)
    global.addEventListener('kc-team-praesenz-update', () => { const dlg = document.getElementById('werIstDaDialog'); if (dlg && dlg.open) zeichnen(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', verdrahte); else verdrahte();

  global.KCWerIstDa = { oeffnen, zeichnen, _intern: { zeilenBauen, einordnen, abloeser, farbe, farbton, abweichung, html, C } };
})(window);
