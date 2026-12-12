// KC PC-Manager – Infofenster der Geräte-Leiste (KC-PCM-LED-DETAILS, Stufe 1: nur ansehen) · 12.12.2026
//
// Wunsch Hansi: „Ein Klick auf eine LED öffnet ein Infofenster mit drei Teilen: oben der Zustand in Klartext und seit wann, in
// der Mitte die Messwerte, unten Neustart-Knöpfe, die nur aktiv sind, wenn es klemmt.“
// Stufe 1 (dieser Stand): oben + Mitte. Die Knöpfe kommen in Stufe 2 (am Stand) und Stufe 3 (von zu Hause).
//
// KEIN Parallel-Core: keine eigene Abfrageschleife. Die Daten kommen aus dem Live-Monitor (KCLiveMonitor.zustand(): Kopplung,
// Lebenszeichen, /stand-geraete inkl. Feld miniPc, Werte aus den Lebenszeichen der Kassen), der Geräte-Leiste (Farbe + seit
// wann) und der Kassen-Statistik (KCKassenStatistik: Antwortzeit heute, typisch und Spitze). Zu Hause liefert der Fernmodus
// dieselben Pfade aus dem Spiegel des Stands – die Werte stehen dann mit ihrem Alter da.
//
// Regel 11: Unbekannt ist nie grün und nie „0“. Zu alte Werte tragen „veraltet“. Regel 19 / Datenschutz: nur Technik – keine
// Beträge, keine Bons, keine Nachrichteninhalte. Die vorhandene Kasseninfo (mit Geldübersicht) bleibt über einen Knopf erreichbar
// (Regel 1).
(function (global) {
  'use strict';
  const VERSION = '1.0.0';
  const doc = global.document;
  const STAND_ALT_SEK = 20;          // am Stand fragt der Live-Monitor alle 5 s – älter als 20 s ist veraltet
  const FERN_ALT_SEK = 120;          // zu Hause: wie die Geräte-Leiste (Stand länger als 120 s ohne Meldung)
  const ROUTER_ALT_SEK = 2 * 3600;   // der Router wird einmal pro Stunde gelesen
  const ANTWORT_ALT_SEK = 90;        // Lebenszeichen alle 30 s

  // ---------------------------------------------------------------- Hilfen (rein, getestet)
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const zeit = (v) => { if (v === null || v === undefined || v === '') return null; const t = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) ? t : null; };
  function dauer(sek) {
    const s = Math.max(0, Math.round(Number(sek) || 0));
    if (s < 90) return `${s} s`;
    if (s < 5400) return `${Math.round(s / 60)} Min.`;
    const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return s < 86400 ? `${h} Std.${m ? ` ${m} Min.` : ''}` : `${Math.round(s / 86400)} Tag(en)`;
  }
  function uhr(ms, jetzt = Date.now()) {
    if (ms === null) return null;
    const d = new Date(ms), heute = new Date(jetzt);
    const u = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
    return d.toDateString() === heute.toDateString() ? u : `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}, ${u}`;
  }
  const uhrVor = (ms, jetzt = Date.now()) => (ms === null ? null : `${uhr(ms, jetzt)} (vor ${dauer((jetzt - ms) / 1000)})`);
  const ms = (v) => (zahl(v) === null ? null : v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} s`);
  const gb = (b) => (zahl(Number(b)) === null || b === null ? null : (Number(b) / 1073741824).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' GB');
  // Zeile: { name, wert (Text oder null = unbekannt), ton: ok|warn|rot|null, alt: true wenn veraltet, zusatz }
  const zeile = (name, wert, o = {}) => ({ name, wert: wert === undefined ? null : wert, ton: o.ton || null, alt: !!o.alt, zusatz: o.zusatz || '' });

  // Alter des Spiegels/der letzten Abfrage von /stand-geraete in Sekunden (zu Hause: Spiegelalter + Zeit seit dem Abruf).
  function geraeteAlter(z, jetzt = Date.now()) {
    const g = z.standGeraete;
    if (!g) return null;
    const seitAbruf = zeit(g.geholtUm) !== null ? Math.max(0, (jetzt - g.geholtUm) / 1000) : 0;
    const spiegel = z.fernmodus ? Number(g.fernmodus?.sekundenAlt ?? z.fernmodus.sekundenAlt) || 0 : 0;
    return Math.round(seitAbruf + spiegel);
  }
  const zuAlt = (z, alter) => alter !== null && alter > (z.fernmodus ? FERN_ALT_SEK : STAND_ALT_SEK);

  // Kopf: Zustand in Klartext und seit wann. seit = { seit, erstesMal } aus der Geräte-Leiste; genauer, wenn bekannt (genau).
  function kopf(zustand, seit, genau, jetzt = Date.now()) {
    let seitText = null;
    if (genau && genau.ms !== null) seitText = `${genau.text || 'seit'} ${uhrVor(genau.ms, jetzt)}`;
    else if (seit && zeit(seit.seit) !== null) seitText = seit.erstesMal ? `so seit dem Öffnen des PC-Managers (${uhr(seit.seit, jetzt)}) – vorher unbekannt` : `seit ${uhrVor(seit.seit, jetzt)}`;
    return { farbe: zustand.farbe, wort: zustand.wort, hinweis: zustand.hinweis, seit: seitText };
  }

  // ---------------------------------------------------------------- Mini-PC
  function miniPcInfo({ z, zustand, seit, jetzt = Date.now() }) {
    const g = z.standGeraete || null, m = g?.miniPc || null;
    const alter = geraeteAlter(z, jetzt), alt = zuAlt(z, alter);
    const gruppen = [];
    const anleitung = [];
    if (z.dienstErreichbar === false && !z.fernmodus) {
      anleitung.push('Ist das schwarze Fenster „KC Kasse“ auf dem Mini-PC offen? Wenn nicht: „KC Kasse starten“ doppelklicken.',
        'Ist es offen, aber hier bleibt es rot: das schwarze Fenster schließen und „KC Kasse starten“ neu öffnen. Am Tablet wird in der Zeit weiter kassiert, die Buchungen werden nachgereicht.');
    }
    const programm = [
      zeile('Version', g?.programmVersion || null, { alt }),
      zeile('Läuft seit', m && zeit(m.gestartetUm) !== null ? uhrVor(zeit(m.gestartetUm), jetzt) : null, { alt }),
    ];
    gruppen.push({ titel: 'Programm', zeilen: programm });

    const sb = m?.standBruecke || null;
    const haus = [];
    if (z.fernmodus) {
      const sek = Number(z.fernmodus.sekundenAlt);
      haus.push(zeile('Verbindung nach Hause', Number.isFinite(sek) ? (sek > FERN_ALT_SEK ? 'keine Meldung' : 'verbunden') : null,
        { ton: Number.isFinite(sek) ? (sek > FERN_ALT_SEK ? 'rot' : 'ok') : null, zusatz: Number.isFinite(sek) ? `letzte Meldung vom Stand vor ${dauer(sek)}` : '' }));
    } else if (!sb) haus.push(zeile('Verbindung nach Hause', null));
    else if (!sb.eingerichtet) haus.push(zeile('Verbindung nach Hause', 'nicht eingerichtet', { zusatz: 'Dieser PC sendet nichts nach Hause (Verbindung prüfen → „Diesen PC als Stand anmelden“).' }));
    else {
      const w = sb.haengt ? ['hängt – wird neu angestoßen', 'rot'] : sb.verbunden === true ? ['verbunden', 'ok'] : sb.verbunden === false ? ['gestört – wird nachgereicht', 'rot'] : [null, null];
      haus.push(zeile('Verbindung nach Hause', w[0], { ton: w[1], alt, zusatz: sb.meldung || '' }));
    }
    if (sb && sb.eingerichtet) {
      haus.push(zeile('Zuletzt gesendet', zeit(sb.letzterErfolg) !== null ? uhrVor(zeit(sb.letzterErfolg), jetzt) : 'noch nichts', { alt }));
      haus.push(zeile('Rückstand', zahl(sb.rueckstand) === null ? null : sb.rueckstand === 0 ? 'nichts offen' : `${sb.rueckstand} Ereignis(se) warten`,
        { ton: zahl(sb.rueckstand) === null ? null : sb.rueckstand > 50 ? 'warn' : 'ok', alt }));
    }
    gruppen.push({ titel: 'Verbindung nach Hause', zeilen: haus });

    const r = m?.router || null;
    const router = [];
    if (!m) router.push(zeile('4G-Verbrauch', null));
    else if (!r) router.push(zeile('4G-Verbrauch', 'nicht eingerichtet', { zusatz: 'Verbindung prüfen → Router-Passwort eintragen' }));
    else {
      const vol = Number(r.volumenGB) || 0, anteil = vol && zahl(Number(r.gesamtBytes)) !== null && r.gesamtBytes !== null ? Math.min(100, Math.round(Number(r.gesamtBytes) / 1073741824 / vol * 100)) : null;
      router.push(zeile('4G-Verbrauch', gb(r.gesamtBytes) === null ? null : `${gb(r.gesamtBytes)}${vol ? ` von ${vol.toLocaleString('de-DE')} GB` : ''}${anteil !== null ? ` (${anteil} %)` : ''}`,
        { ton: anteil === null ? null : anteil >= 90 ? 'rot' : anteil >= 80 ? 'warn' : 'ok' }));
      const gelesen = zeit(r.zeit);
      router.push(zeile('Zuletzt gelesen', gelesen === null ? 'noch nicht' : uhrVor(gelesen, jetzt), { alt: gelesen !== null && (jetzt - gelesen) / 1000 > ROUTER_ALT_SEK }));
      if (r.fehler) router.push(zeile('Router', r.stoerung ? 'gerade gestört' : 'nicht lesbar', { ton: r.stoerung ? 'warn' : 'rot', zusatz: String(r.fehler).slice(0, 160) }));
    }
    gruppen.push({ titel: 'Router', zeilen: router });

    const sys = m?.system || {};
    const sp = sys.speicher || null, pl = sys.platte || null;
    gruppen.push({ titel: 'Rechner', zeilen: [
      zeile('Prozessor', zahl(sys.cpuProzent) === null ? null : `${sys.cpuProzent} % ausgelastet`, { ton: zahl(sys.cpuProzent) === null ? null : sys.cpuProzent >= 90 ? 'warn' : 'ok', alt }),
      zeile('Arbeitsspeicher', sp ? `${sp.belegtProzent} % belegt (${(sp.freiMB / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB frei von ${(sp.gesamtMB / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB)` : null,
        { ton: sp ? (sp.belegtProzent >= 92 ? 'warn' : 'ok') : null, alt }),
      zeile('Festplatte frei', pl ? `${pl.freiGB.toLocaleString('de-DE')} GB (${pl.freiProzent} %)` : null,
        { ton: pl ? (pl.freiGB < 2 || pl.freiProzent < 5 ? 'rot' : pl.freiGB < 10 || pl.freiProzent < 10 ? 'warn' : 'ok') : null, alt }),
    ] });

    const fa = m?.feierabend || null;
    gruppen.push({ titel: 'Feierabend', zeilen: [
      zeile('Abschalten um', !fa ? null : fa.sicherheitsnetz ? `${fa.uhrzeit || '?'} Uhr (Sicherheitsnetz an)` : 'Sicherheitsnetz aus – nur per Knopf', { alt }),
      ...(fa && zeit(fa.verschobenBis) !== null ? [zeile('Verschoben bis', uhr(zeit(fa.verschobenBis), jetzt), { alt })] : []),
      ...(fa && fa.laeuft ? [zeile('Feierabend', 'läuft gerade', { ton: 'warn' })] : []),
    ] });

    return { titel: 'Mini-PC', kopf: kopf(zustand, seit, null, jetzt), gruppen, anleitung, quelle: quelleText(z, alter, alt, !!m),
      fehltNeu: !!g && !m };
  }

  // ---------------------------------------------------------------- Kasse
  function kasseInfo({ z, zustand, seit, registerId, name, statistik, letzteBuchungMs, jetzt = Date.now() }) {
    const finde = (karte) => { if (!karte) return null; const s = String(registerId).toLowerCase(); for (const [k, v] of karte) if (String(k).toLowerCase() === s) return v; return null; };
    const e = finde(z.perRegister) || {}, lz = finde(z.lebenszeichen);
    const gehoert = zeit(lz?.zuletztGehoert);
    let genau = null;
    if (zustand.farbe === 'rot' && gehoert !== null) genau = { ms: gehoert, text: 'kein Lebenszeichen seit' };
    else if (zustand.farbe === 'gruen-blink' && zeit(e.standbySeit) !== null) genau = { ms: e.standbySeit, text: 'Bildschirm aus seit' };
    const gruppen = [];
    gruppen.push({ titel: 'Verbindung', zeilen: [
      zeile('Zustand', zustand.wort, { ton: { gruen: 'ok', 'gruen-blink': 'ok', rot: 'rot', blau: 'warn' }[zustand.farbe] || null }),
      zeile('Zuletzt gehört', gehoert === null ? (z.dienstErreichbar === true ? 'seit dem Start des Mini-PCs noch nicht' : null) : uhrVor(gehoert, jetzt)),
    ] });
    const antwortAlt = zeit(e.antwortUm) !== null && (jetzt - e.antwortUm) / 1000 > ANTWORT_ALT_SEK;
    const typ = zahl(statistik?.antwort_ms_typisch), spitze = zahl(statistik?.antwort_ms_max);
    const stufe = (v) => (v === null ? null : v >= 3000 ? 'rot' : v >= 1000 ? 'warn' : 'ok');
    gruppen.push({ titel: 'Antwortzeit', zeilen: [
      zeile('Jetzt', ms(e.antwortMs), { ton: stufe(zahl(e.antwortMs)), alt: antwortAlt, zusatz: zeit(e.antwortUm) !== null ? `gemessen ${uhr(e.antwortUm, jetzt)}` : '' }),
      zeile('Heute typisch', ms(typ), { ton: stufe(typ), alt: !!statistik?.alt }),
      zeile('Heute Spitze', ms(spitze), { ton: stufe(spitze), alt: !!statistik?.alt }),
    ] });
    const a = e.akku || null;
    const akkuWert = !a ? null : a.unbekannt || zahl(a.stand) === null ? 'kann das Tablet nicht melden' : `${a.stand} %${a.laedt === true ? ' · lädt' : a.laedt === false ? ' · lädt nicht' : ''}`;
    const akkuZeit = zeit(a?.gemessenUm);
    gruppen.push({ titel: 'Tablet', zeilen: [
      zeile('Akku', akkuWert, { ton: !a || zahl(a.stand) === null ? null : a.stand <= 15 && a.laedt !== true ? 'rot' : a.stand <= 30 && a.laedt !== true ? 'warn' : 'ok',
        alt: akkuZeit !== null && (jetzt - akkuZeit) / 1000 > 15 * 60, zusatz: akkuZeit !== null ? `gemessen ${uhr(akkuZeit, jetzt)}` : '' }),
      zeile('Version', e.version || null),
    ] });
    gruppen.push({ titel: 'Betrieb', zeilen: [
      zeile('Letzte Buchung', letzteBuchungMs !== null && letzteBuchungMs !== undefined ? uhr(letzteBuchungMs, jetzt) : 'heute noch keine gesehen'),
      zeile('Angemeldet', e.operator || null),
    ] });
    const anleitung = [];
    let warnung = null;
    if (zustand.farbe === 'rot' && z.dienstErreichbar === true) {
      warnung = 'nicht erreichbar – am Tablet prüfen';
      anleitung.push('Ist das Tablet eingeschaltet und der Bildschirm an? Einmal antippen.',
        'Ist die Kasse im Browser offen und vorne (nicht im Hintergrund, kein anderes Programm davor)?',
        'Ist das Tablet im WLAN des Stands? (WLAN-Zeichen oben am Tablet)',
        'Die Kasse am Tablet neu laden (im Browser „Neu laden“) – nur, wenn gerade niemand bezahlt.',
        'Hilft das nicht: das Tablet aus- und wieder einschalten und die Kasse öffnen. Gebuchtes geht nicht verloren, es wird nachgereicht.');
    } else if (zustand.farbe === 'grau' && zustand.wort === 'nicht gekoppelt') {
      anleitung.push('Die Kasse am Tablet öffnen und mit dem QR-Zettel des Mini-PCs koppeln (Verbindung prüfen → Kassen-Zettel).');
    } else if (zustand.farbe === 'rot' && z.dienstErreichbar === false) {
      anleitung.push('Der Mini-PC antwortet nicht – zuerst den Mini-PC prüfen (Klick auf die Mini-PC-LED).');
    }
    return { titel: name || registerId, kopf: kopf(zustand, seit, genau, jetzt), gruppen, anleitung, warnung,
      quelle: z.fernmodus ? 'Werte über das Internet vom Stand – Lebenszeichen-Werte (Akku, Antwortzeit jetzt) gibt es nur am Stand.' : 'Werte vom Mini-PC und aus den Lebenszeichen der Kasse (alle 30 s).',
      kasseninfo: true, registerId };
  }

  // ---------------------------------------------------------------- Fernseher
  function fernseherInfo({ z, zustand, seit, jetzt = Date.now() }) {
    const g = z.standGeraete || null, tv = g?.fernseher || null;
    const alter = geraeteAlter(z, jetzt), alt = zuAlt(z, alter);
    // Bezugszeit der relativen Angaben (laeuftSeitSek): Zeitpunkt der Abfrage am Mini-PC - so stimmt es auch zu Hause.
    const bezug = zeit(g?.abgefragtUm) ?? zeit(g?.geholtUm) ?? jetzt;
    const zeilen = [];
    if (!tv) zeilen.push(zeile('Präsentation', null));
    else if (!tv.eingerichtet && !tv.laeuft) zeilen.push(zeile('Präsentation', 'an diesem Stand nicht eingerichtet', { alt }));
    else {
      const start = zahl(tv.laeuftSeitSek) !== null ? bezug - tv.laeuftSeitSek * 1000 : null;
      zeilen.push(zeile('Präsentation läuft', tv.laeuft ? (start !== null ? `ja, seit ${uhr(start, jetzt)}` : 'ja') : tv.vomNutzerGeschlossen ? 'nein – bewusst geschlossen' : 'nein',
        { ton: tv.laeuft ? 'ok' : tv.vomNutzerGeschlossen ? 'warn' : 'rot', alt }));
      zeilen.push(zeile('Bildschirm', tv.bildschirm === undefined ? 'unbekannt (Mini-PC-Update nötig)' : tv.bildschirm || (tv.laeuft ? null : '–'), { alt }));
    }
    if (tv) {
      const abruf = zeit(tv.zuletztAbruf);
      zeilen.push(zeile('Zuletzt abgefragt', abruf === null ? 'noch nie' : uhrVor(abruf, jetzt), { alt }));
      const erkannt = tv.wartetAufFernseher ? ['nein – kein zweiter Bildschirm (aus oder Kabel lose)', 'rot']
        : zahl(tv.bildschirme) !== null ? (tv.bildschirme >= 2 ? [`ja (${tv.bildschirme} Bildschirme)`, 'ok'] : ['nein – nur ein Bildschirm', 'warn'])
          : tv.laeuft ? ['ja', 'ok'] : [null, null];
      zeilen.push(zeile('Fernseher erkannt', erkannt[0], { ton: erkannt[1], alt }));
    }
    const anleitung = [];
    if (tv && tv.wartetAufFernseher) anleitung.push('Fernseher einschalten und prüfen, ob das HDMI-Kabel am Mini-PC steckt. Die Präsentation startet dann von selbst.');
    return { titel: 'Fernseher', kopf: kopf(zustand, seit, null, jetzt), gruppen: [{ titel: 'Präsentation', zeilen }], anleitung, quelle: quelleText(z, alter, alt, !!tv) };
  }

  function quelleText(z, alter, alt, hatWerte) {
    if (!hatWerte) return z.dienstErreichbar === false ? 'Der Mini-PC antwortet nicht – es liegen keine Werte vor. Das heißt nicht, dass alles in Ordnung ist.'
      : 'Der Mini-PC meldet diese Werte noch nicht (ältere Programmversion oder noch keine Antwort).';
    return `${z.fernmodus ? 'Werte über das Internet vom Stand' : 'Werte vom Mini-PC'}${alter !== null ? ` · Stand vor ${dauer(alter)}` : ''}${alt ? ' · veraltet' : ''}`;
  }

  // ---------------------------------------------------------------- Zeichnen
  function html(info) {
    const k = info.kopf;
    const zeilenHtml = (zs) => zs.map((x) => `<div class="kc-gi-zeile${x.alt ? ' kc-gi-alt' : ''}"><span class="kc-gi-name">${esc(x.name)}</span>`
      + `<span class="kc-gi-wert${x.wert === null ? ' kc-gi-unbekannt' : x.ton ? ' kc-gi-' + x.ton : ''}">${x.wert === null ? 'unbekannt' : esc(x.wert)}`
      + `${x.alt ? ' <b class="kc-gi-veraltet">veraltet</b>' : ''}${x.zusatz ? `<small>${esc(x.zusatz)}</small>` : ''}</span></div>`).join('');
    return `<div class="kc-gi-kopf kc-gi-kopf-${esc(k.farbe)}">
        <span class="kc-gl-led kc-gl-status kc-gl-${esc(k.farbe)}" aria-hidden="true"></span>
        <div><div class="kc-gi-titel" id="kcGeraeteInfoTitel">${esc(info.titel)}</div>
        <div class="kc-gi-zustand"><strong>${esc(k.wort)}</strong>${k.seit ? ` · ${esc(k.seit)}` : ''}</div>
        <div class="kc-gi-hinweis">${esc(k.hinweis)}</div></div></div>
      ${info.warnung ? `<div class="kc-gi-warnung" role="alert">⚠ ${esc(info.warnung)}</div>` : ''}
      ${info.anleitung && info.anleitung.length ? `<ol class="kc-gi-anleitung">${info.anleitung.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      <div class="kc-gi-werte">${info.gruppen.map((gr) => `<section><h3>${esc(gr.titel)}</h3>${zeilenHtml(gr.zeilen)}</section>`).join('')}</div>
      <p class="kc-gi-quelle">${esc(info.quelle || '')}${info.fehltNeu ? ' · Werte zu Prozessor, Speicher, Router und Feierabend kommen mit dem nächsten Mini-PC-Update.' : ''} · nur Technik, keine Beträge</p>
      <div class="kc-gi-knoepfe">${info.kasseninfo ? '<button type="button" data-gi="kasseninfo">Kasseninfo (Geld, Abschluss) ›</button>' : ''}<button type="button" class="kc-gi-zu" data-gi="zu">Schließen</button></div>`;
  }

  // Kassen-Statistik: Summe heute für diese Kasse (typisch/Spitze) – dieselbe Rechnung wie die Überblick-Tabelle (kstSumme).
  let statistikGeladenUm = 0;
  function statistikHeute(registerId) {
    const ks = global.KCKassenStatistik;
    if (!ks || !ks.kst || typeof ks.tagesDaten !== 'function') return null;
    if (Date.now() - statistikGeladenUm > 60000) { statistikGeladenUm = Date.now(); ks.laden().then(() => { if (offen) zeichnen(); }).catch(() => {}); }
    const d = ks.tagesDaten();
    const gesucht = String(registerId).toLowerCase();
    const summe = ks.kst.kstSumme(d.fenster.filter((f) => String(f.kasse || '').toLowerCase() === gesucht));
    const s = Object.values(summe)[0] || null;
    if (!s) return null;
    const z = ks.zustand || {};
    return { ...s, alt: z.erreichbar === false || (z.geholt && Date.now() - z.geholt > 15 * 60000) };
  }

  function infoFuer(schluessel, jetzt = Date.now()) {
    const L = global.KCGeraeteLeiste, M = global.KCLiveMonitor;
    if (!L || !M) return null;
    const g = (L.geraete() || []).find((x) => x.schluessel === schluessel);
    if (!g) return null;
    const z = M.zustand() || {};
    const zustand = L.zustandVon(g);
    const seit = L.merkeSeit(g.schluessel, zustand.farbe);
    if (g.art === 'mini') return miniPcInfo({ z, zustand, seit, jetzt });
    if (g.art === 'tv') return fernseherInfo({ z, zustand, seit, jetzt });
    return kasseInfo({ z, zustand, seit, registerId: g.registerId, name: g.name, statistik: statistikHeute(g.registerId),
      letzteBuchungMs: M.letzteBuchung ? M.letzteBuchung(g.registerId) : null, jetzt });
  }

  let offen = null;          // { schluessel, overlay, takt, vorher }
  function zeichnen() {
    if (!offen) return;
    const info = infoFuer(offen.schluessel);
    const box = offen.overlay.querySelector('.kc-gi-box');
    if (!info) { schliessen(); return; }
    const fokus = doc.activeElement && box.contains(doc.activeElement) ? doc.activeElement.dataset.gi : null;
    const scroll = box.scrollTop;
    box.innerHTML = html(info);
    box.dataset.farbe = info.kopf.farbe;
    box.scrollTop = scroll;
    if (fokus) box.querySelector(`[data-gi="${fokus}"]`)?.focus();
  }
  function schliessen() {
    if (!offen) return;
    clearInterval(offen.takt);
    offen.overlay.remove();
    doc.removeEventListener('keydown', taste, true);
    try { offen.vorher?.focus?.(); } catch (e) { /* */ }
    offen = null;
  }
  function taste(ev) { if (ev.key === 'Escape' && offen) { ev.stopPropagation(); schliessen(); } }
  function oeffne(schluessel) {
    schliessen();
    const overlay = doc.createElement('div');
    overlay.id = 'kcGeraeteInfo';
    overlay.className = 'kc-gi';
    overlay.innerHTML = '<div class="kc-gi-box" role="dialog" aria-modal="true" aria-labelledby="kcGeraeteInfoTitel" tabindex="-1"></div>';
    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) { schliessen(); return; }
      const knopf = ev.target.closest('[data-gi]'); if (!knopf) return;
      if (knopf.dataset.gi === 'zu') schliessen();
      else if (knopf.dataset.gi === 'kasseninfo') { const id = offen?.registerId; schliessen(); if (id) global.KCLiveMonitor?.zeigeKasseninfo?.(id); }
    });
    doc.body.appendChild(overlay);
    const g = (global.KCGeraeteLeiste?.geraete?.() || []).find((x) => x.schluessel === schluessel);
    offen = { schluessel, overlay, vorher: doc.activeElement, registerId: g?.registerId || null, takt: setInterval(zeichnen, 2000) };
    doc.addEventListener('keydown', taste, true);
    zeichnen();
    overlay.querySelector('[data-gi="zu"]')?.focus();
  }

  global.KCGeraeteInfo = { version: VERSION, oeffne, schliessen, miniPcInfo, kasseInfo, fernseherInfo, html, dauer, uhr };
})(typeof window !== 'undefined' ? window : globalThis);
