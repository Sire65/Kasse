// KC PC-Manager – Infofenster der Geräte-Leiste (KC-PCM-LED-DETAILS, Stufe 1: nur ansehen) · 12.12.2026
//
// Wunsch Hansi: „Ein Klick auf eine LED öffnet ein Infofenster mit drei Teilen: oben der Zustand in Klartext und seit wann, in
// der Mitte die Messwerte, unten Neustart-Knöpfe, die nur aktiv sind, wenn es klemmt.“
// Stufe 1: oben + Mitte. Stufe 2 (dieser Stand): Neustart-Knöpfe am Stand – nur aktiv, wenn es klemmt; Rückfrage mit großem
// Gerätenamen, Ausführen am Mini-PC (POST /geraete/neustart, feste Aktionsliste, Protokoll), Nachkontrolle bis 60 s, ob die LED
// wieder grün wird, sonst „hat nicht geholfen – nächster Schritt“. Stufe 3 (von zu Hause) folgt.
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
  const VERSION = '1.3.1';
  const NACHKONTROLLE_MS = 60000;
  // Zu Hause (Stufe 3) kommt der Zustand über den Spiegel der Stand-Brücke – bis zu einer Minute später. Daher dort 60 s + 60 s.
  const NACHKONTROLLE_FERN_MS = 120000;
  const HARMLOS_PFAD = '/geraete/neustart-harmlos';
  const DIENST = `http://${global.KC_SYNC_MANAGER_HOST || '127.0.0.1'}:${global.KC_SYNC_LIVE_MONITOR_PORT || 47392}`;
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

  // ---------------------------------------------------------------- Knöpfe (Stufe 2)
  // knopf: { aktion, ziel, text, aktiv, grund (warum nicht), was (was passiert), naechster (falls es nicht hilft) }
  const NAECHSTER = {
    'stand-bruecke-anstossen': 'Internet am Stand prüfen (Router an, 4G-Empfang). Hilft das nicht: schwarzes Fenster schließen und „KC Kasse starten“ neu öffnen – am Tablet wird weiter kassiert, alles wird nachgereicht.',
    'router-abfragen': 'Ist jemand auf der Router-Seite (192.168.1.1 oder TP-Link-App) angemeldet? Dort abmelden. Sonst den Router einmal aus- und einschalten.',
    'fernseher-neustart': 'Fernseher an? HDMI-Kabel am Mini-PC fest? Hilft das nicht: schwarzes Fenster schließen und „KC Kasse starten“ neu öffnen.',
    'kassen-dienst-neustart': 'Am Tablet prüfen (Anleitung oben): Kasse offen, WLAN da? Dann „Kasse neu laden“.',
    'kasse-neu-laden': 'Die Kasse lädt erst in einer Ruhepause neu (kein Bon offen, 2 Min. niemand am Bildschirm). Bleibt sie rot: am Tablet prüfen (Anleitung oben), notfalls das Tablet aus- und einschalten.',
  };
  const knopf = (aktion, text, aktiv, grund, was, ziel = null) => ({ aktion, ziel, text, aktiv: !!aktiv, grund: aktiv ? '' : grund, was, naechster: NAECHSTER[aktion] || '' });
  // Gemeinsame Sperre: ohne Mini-PC geht kein Neustart. Zu Hause (Stufe 3) nur die harmlosen Knöpfe (Senden anstoßen,
  // Router abfragen, Präsentation neu starten) – über den Auftragsweg der Stand-Brücke. Kasse-Knöpfe bleiben am Stand.
  function sperre(z, harmlos = false) {
    if (z.fernmodus && !harmlos) return 'nur am Stand';
    if (z.fernmodus && typeof global.KCFernmodus?.auftrag !== 'function') return 'von zu Hause nicht verfügbar';
    if (z.dienstErreichbar !== true) return 'der Mini-PC antwortet nicht';
    return '';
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
        { ton: zahl(sb.rueckstand) === null ? null : sb.rueckstand === 0 ? 'ok' : sb.rueckstand > 50 || sb.haengt || sb.verbunden === false ? 'warn' : null, alt }));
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

    const gesperrt = sperre(z, true) || (!m ? 'der Mini-PC meldet diese Werte noch nicht (Update nötig)' : '');
    const erfolgVor = sb && zeit(sb.letzterErfolg) !== null ? (jetzt - zeit(sb.letzterErfolg)) / 1000 : null;
    const sbKlemmt = !!sb && sb.eingerichtet && (sb.haengt || sb.verbunden === false || (Number(sb.rueckstand) > 0 && (erfolgVor === null || erfolgVor > 120)));
    const rGelesen = r ? zeit(r.zeit) : null;
    const rKlemmt = !!r && (!!r.fehler || rGelesen === null || (jetzt - rGelesen) / 1000 > ROUTER_ALT_SEK);
    const knoepfe = [
      knopf('stand-bruecke-anstossen', 'Senden nach Hause neu anstoßen', !gesperrt && sbKlemmt,
        gesperrt || (!sb || !sb.eingerichtet ? 'Verbindung nach Hause ist nicht eingerichtet' : 'Senden läuft – nichts zu tun'),
        'Nur das Senden nach Hause wird neu angestoßen (nicht das schwarze Fenster). Kassieren läuft weiter, nichts geht verloren.'
          + (z.fernmodus ? ' Von zu Hause kommt der Auftrag nur an, wenn der Mini-PC noch Aufträge abholt.' : '')),
      knopf('router-abfragen', 'Router neu abfragen', !gesperrt && rKlemmt,
        gesperrt || (!r ? 'Router ist nicht eingerichtet' : 'Router-Wert ist aktuell – nichts zu tun'),
        'Der Mini-PC meldet sich einmal am Router an und liest den 4G-Zähler (bis 30 s).'),
    ];
    return { titel: 'Mini-PC', kopf: kopf(zustand, seit, null, jetzt), gruppen, anleitung, quelle: quelleText(z, alter, alt, !!m),
      fehltNeu: !!g && !m, knoepfe };
  }

  // ---------------------------------------------------------------- Kasse
  // KC-VERSIONSSTAND: Stand der Kasse neben dem Stand des PC-Managers. Meldet die Kasse nichts -> unbekannt (nie „gleich“).
  function versionZeile(e) {
    const gate = global.KCManagerReleaseGate, pcm = typeof gate?.stand === 'function' ? gate.stand() : null;
    const n = typeof gate?.standNummer === 'function' ? gate.standNummer(e.version) : null;
    if (!e.version) return zeile('Version', null, { zusatz: 'Die Kasse meldet ihren Stand erst ab Stand r115.' });
    if (n === null || !pcm) return zeile('Version', String(e.version));
    if (e.training) return zeile('Version', `Stand r${n}`, { zusatz: 'Trainingsmodus' });
    return n === pcm.nummer ? zeile('Version', `Stand r${n}`, { ton: 'ok', zusatz: 'wie der PC-Manager' })
      : zeile('Version', `Stand r${n}`, { ton: 'warn', zusatz: `PC-Manager hat Stand r${pcm.nummer} – ${n < pcm.nummer ? 'Kasse neu laden' : 'PC-Manager aktualisieren'}` });
  }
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
    // KC-KASSE-AKKU-WARNUNG: eine Regel für Leiste und Infofenster (Grenzwert der Kasse, sonst 30 %)
    const akkuSt = typeof global.KCGeraeteLeiste?.akkuStufe === 'function' ? global.KCGeraeteLeiste.akkuStufe(a) : null;
    const akkuWert = !a ? null : a.unbekannt || zahl(a.stand) === null ? 'kann das Tablet nicht melden' : `${a.stand} %${a.laedt === true ? ' · lädt' : a.laedt === false ? ' · lädt nicht' : ''}`;
    const akkuZeit = zeit(a?.gemessenUm);
    gruppen.push({ titel: 'Tablet', zeilen: [
      zeile('Akku', akkuWert, { ton: akkuSt ? akkuSt.ton : null,
        alt: akkuZeit !== null && (jetzt - akkuZeit) / 1000 > 15 * 60, zusatz: [akkuZeit !== null ? `gemessen ${uhr(akkuZeit, jetzt)}` : '', akkuSt ? `Warnung ab ${akkuSt.ab} %` : ''].filter(Boolean).join(' · ') }),
      versionZeile(e),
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
    const gesperrt = sperre(z);
    const langsam = zahl(e.antwortMs) !== null && e.antwortMs >= 3000 && !antwortAlt;
    const klemmt = zustand.farbe === 'rot' || langsam;
    const kGrund = gesperrt || (zustand.farbe === 'grau' || zustand.farbe === 'blau' ? `Kasse ist „${zustand.wort}“ – ein Neustart hilft hier nicht` : 'Kasse läuft – nichts zu tun');
    const knoepfe = [
      knopf('kassen-dienst-neustart', 'Kassen-Verbindung am Mini-PC neu starten', !gesperrt && zustand.farbe === 'rot', kGrund,
        'Der Verbindungsdienst dieser Kasse am Mini-PC wird beendet und neu gestartet (wenige Sekunden). Gebuchtes bleibt sicher im Tablet und wird nachgereicht.', registerId),
      knopf('kasse-neu-laden', 'Kasse neu laden', !gesperrt && klemmt, kGrund,
        'Die Kasse lädt in der nächsten Ruhepause neu – nie mitten im Bezahlen (kein Bon offen, kein Fenster offen, 2 Min. niemand am Bildschirm). Ist das Tablet ganz weg, geschieht es, sobald es sich wieder meldet.', registerId),
    ];
    return { titel: name || registerId, kopf: kopf(zustand, seit, genau, jetzt), gruppen, anleitung, warnung, knoepfe,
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
    const gesperrt = sperre(z, true) || (!tv || (!tv.eingerichtet && !tv.laeuft) ? 'am Stand ist kein Fernseher eingerichtet' : '');
    const knoepfe = [
      knopf('fernseher-neustart', 'Präsentation neu starten', !gesperrt && zustand.farbe === 'rot',
        gesperrt || (zustand.farbe === 'blau' ? 'bewusst geschlossen – „An den Fernseher senden“ öffnet sie wieder' : zustand.farbe === 'grau' ? `„${zustand.wort}“ – erst den Fernseher einschalten` : 'Präsentation läuft – nichts zu tun'),
        'Die Präsentation wird geschlossen und auf dem Fernseher neu geöffnet. Ohne Fernseher startet sie, sobald er an ist.'),
      // vorhanden (kc-fernseher-manager.js): öffnet den TV-Designer und sendet die Präsentation – am Stand und zu Hause
      { aktion: 'fernseher-senden', ziel: null, text: '📺 An den Fernseher senden', aktiv: !!global.KCFernseherManager?.ueberDesignerSenden, grund: 'nicht verfügbar', was: '', naechster: '', ohneRueckfrage: true },
    ];
    return { titel: 'Fernseher', kopf: kopf(zustand, seit, null, jetzt), gruppen: [{ titel: 'Präsentation', zeilen }], anleitung, quelle: quelleText(z, alter, alt, !!tv), knoepfe };
  }

  function quelleText(z, alter, alt, hatWerte) {
    if (!hatWerte) return z.dienstErreichbar === false ? 'Der Mini-PC antwortet nicht – es liegen keine Werte vor. Das heißt nicht, dass alles in Ordnung ist.'
      : 'Der Mini-PC meldet diese Werte noch nicht (ältere Programmversion oder noch keine Antwort).';
    return `${z.fernmodus ? 'Werte über das Internet vom Stand' : 'Werte vom Mini-PC'}${alter !== null ? ` · Stand vor ${dauer(alter)}` : ''}${alt ? ' · veraltet' : ''}`;
  }

  // ---------------------------------------------------------------- Zeichnen
  // ui: { frage: knopf | null, lauf: { knopf, start, phase: laeuft|kontrolle|ok|fehlgeschlagen|abgelehnt, meldung } | null, protokoll: [] | null }
  const PHASE = { laeuft: 'wird ausgeführt …', kontrolle: 'Nachkontrolle', ok: 'geholfen', fehlgeschlagen: 'hat nicht geholfen', abgelehnt: 'nicht möglich' };
  function knoepfeHtml(info, ui, jetzt) {
    const kn = info.knoepfe || [];
    if (ui.frage) {
      const k = ui.frage;
      return `<div class="kc-gi-frage" role="alertdialog" aria-labelledby="kcGiFrageName">
          <div class="kc-gi-frage-name" id="kcGiFrageName">${esc(String(info.titel).toUpperCase())}</div>
          <div class="kc-gi-frage-text">Wirklich <strong>${esc(k.text)}</strong>?</div>
          <div class="kc-gi-frage-was">${esc(k.was)}</div>
          <div class="kc-gi-frage-knoepfe"><button type="button" data-gi="nein">Abbrechen</button><button type="button" class="kc-gi-ja" data-gi="ja">Ja, ${esc(k.text)}</button></div></div>`;
    }
    let lauf = '';
    if (ui.lauf) {
      const l = ui.lauf, sek = Math.max(0, Math.round((jetzt - l.start) / 1000));
      const rest = Math.max(0, Math.round(((l.frist || NACHKONTROLLE_MS) - (jetzt - l.start)) / 1000));
      const ton = l.phase === 'ok' ? 'ok' : l.phase === 'fehlgeschlagen' || l.phase === 'abgelehnt' ? 'rot' : 'warn';
      lauf = `<div class="kc-gi-lauf kc-gi-lauf-${ton}" role="status" data-phase="${esc(l.phase)}"><strong>${esc(l.knopf.text)}: ${esc(PHASE[l.phase] || l.phase)}</strong>`
        + (l.phase === 'kontrolle' ? ` – warte, ob die LED wieder grün wird (${sek} s, noch höchstens ${rest} s)` : '')
        + (l.phase === 'ok' ? ` – nach ${sek} s wieder in Ordnung ✓` : '')
        + (l.meldung ? `<div>${esc(l.meldung)}</div>` : '')
        + (l.phase === 'fehlgeschlagen' && l.knopf.naechster ? `<div class="kc-gi-naechster"><b>Nächster Schritt:</b> ${esc(l.knopf.naechster)}</div>` : '')
        + '</div>';
    }
    const beschaeftigt = ui.lauf && (ui.lauf.phase === 'laeuft' || ui.lauf.phase === 'kontrolle');
    const knopfHtml = kn.length ? `<div class="kc-gi-neustart"><h3>Wenn es klemmt</h3><div class="kc-gi-neustart-knoepfe">${kn.map((k, i) =>
      `<button type="button" data-gi="knopf" data-i="${i}" ${k.aktiv && !beschaeftigt ? '' : 'disabled'} title="${esc(k.aktiv ? k.was : k.grund)}">${esc(k.text)}${k.aktiv ? '' : `<small>${esc(k.grund)}</small>`}</button>`).join('')}</div></div>` : '';
    const prot = Array.isArray(ui.protokoll) && ui.protokoll.length ? `<details class="kc-gi-protokoll"><summary>Letzte Neustarts (${ui.protokoll.length})</summary><ul>${ui.protokoll.map((p) =>
      `<li>${esc(uhr(zeit(p.zeit), jetzt) || '')} · ${esc(AKTION_TEXT[p.aktion] || p.aktion)} · ${p.von === 'zuhause' ? 'von zu Hause' : 'am Stand'} · ${p.ok ? 'ausgeführt' : 'nicht möglich' + (p.fehler ? ` (${esc(p.fehler)})` : '')}</li>`).join('')}</ul></details>` : '';
    return lauf + knopfHtml + prot;
  }
  const AKTION_TEXT = { 'stand-bruecke-anstossen': 'Senden nach Hause angestoßen', 'router-abfragen': 'Router abgefragt', 'fernseher-neustart': 'Präsentation neu gestartet',
    'kassen-dienst-neustart': 'Kassen-Verbindung neu gestartet', 'kasse-neu-laden': 'Kasse neu laden angefordert' };

  function html(info, ui = {}, jetzt = Date.now()) {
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
      ${knoepfeHtml(info, ui, jetzt)}
      <div class="kc-gi-knoepfe">${info.kasseninfo ? '<button type="button" data-gi="kasseninfo">Kasseninfo (Geld, Abschluss) ›</button>' : ''}<button type="button" class="kc-gi-zu" data-gi="zu">Schließen</button></div>`;
  }

  // Nachkontrolle: Ist das Gerät nach dem Neustart wieder in Ordnung? Die LED-Farbe allein reicht bei der Stand-Brücke und dem
  // Router nicht (der Mini-PC ist ja grün) – dort zählt der eigene Wert, und er muss NACH dem Knopfdruck entstanden sein.
  function wiederGut(knopfAktion, info, z, start) {
    const gruen = info.kopf.farbe === 'gruen' || info.kopf.farbe === 'gruen-blink';
    const m = z.standGeraete?.miniPc || {};
    if (knopfAktion === 'stand-bruecke-anstossen') {
      const sb = m.standBruecke; return !!sb && sb.verbunden === true && !sb.haengt && (zeit(sb.letzterErfolg) ?? 0) >= start - 1000;
    }
    if (knopfAktion === 'router-abfragen') { const r = m.router; return !!r && !r.fehler && (zeit(r.zeit) ?? 0) >= start - 1000; }
    return gruen;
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
    let info;
    if (g.art === 'mini') info = miniPcInfo({ z, zustand, seit, jetzt });
    else if (g.art === 'tv') info = fernseherInfo({ z, zustand, seit, jetzt });
    else info = kasseInfo({ z, zustand, seit, registerId: g.registerId, name: g.name, statistik: statistikHeute(g.registerId),
      letzteBuchungMs: M.letzteBuchung ? M.letzteBuchung(g.registerId) : null, jetzt });
    return { info, z, geraet: g };
  }

  // ---------------------------------------------------------------- Ausführen (Mini-PC) und Protokoll
  async function sende(knopf, fern) {
    if (fern) {
      // Stufe 3: von zu Hause über den Auftragsweg der Stand-Brücke (nur harmlose Aktionen – prüft auch der Mini-PC)
      let a;
      try { a = await global.KCFernmodus.auftrag(HARMLOS_PFAD, { aktion: knopf.aktion, ziel: knopf.ziel }); }
      catch (e) { return { ok: false, status: 0, daten: { fehler: /pfad_nicht_erlaubt/.test(String(e && e.message)) ? 'fern_nicht_freigeschaltet' : 'fern_nicht_gesendet' } }; }
      const d = await a.json().catch(() => ({}));
      if (a.status === 202) return { ok: true, status: 202, unterwegs: true, daten: d };
      return { ok: a.ok && d.ok !== false, status: a.status, daten: d };
    }
    const a = await fetch(`${DIENST}/geraete/neustart`, { method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-KC-Aktion': '1' }, body: JSON.stringify({ aktion: knopf.aktion, ziel: knopf.ziel }) });
    const d = await a.json().catch(() => ({}));
    return { ok: a.ok && d.ok !== false, status: a.status, daten: d };
  }
  const FEHLER_TEXT = { gerade_erst_ausgefuehrt: 'Gerade erst ausgeführt – bitte kurz warten.', neustart_nicht_bereit: 'Der Mini-PC kennt diese Knöpfe noch nicht (Mini-PC-Update nötig).',
    nur_am_pc_selbst: 'Nur am Mini-PC selbst möglich.', router_nicht_eingerichtet: 'Router ist nicht eingerichtet.', fernseher_nicht_eingerichtet: 'Am Stand ist kein Fernseher eingerichtet.',
    fernseher_nur_unter_windows: 'Der Fernseher wird nur am Windows-Mini-PC gesteuert.', stand_nicht_eingerichtet: 'Verbindung nach Hause ist nicht eingerichtet.',
    kasse_unbekannt: 'Diese Kasse ist am Mini-PC nicht eingerichtet.', neustart_laeuft_schon: 'Der Neustart läuft schon.',
    nur_am_stand: 'Dieser Knopf geht nur direkt am Stand.', pfad_nicht_erlaubt: 'Der Mini-PC am Stand kennt diesen Knopf noch nicht (Mini-PC-Update nötig).',
    fern_nicht_freigeschaltet: 'Von zu Hause noch nicht freigeschaltet (Datenbank-Update nötig) – am Stand geht es.',
    fern_nicht_gesendet: 'Der Auftrag konnte nicht an den Stand geschickt werden (Internet zu Hause? angemeldet?).' };
  async function protokollLaden() {
    if (!offen) return;
    try {
      const a = await fetch(`${DIENST}/geraete/neustart-protokoll?limit=50`, { cache: 'no-store' });
      if (!a.ok) throw new Error(String(a.status));
      const d = await a.json();
      const g = offen.schluessel === 'mini-pc' ? 'mini-pc' : offen.schluessel === 'fernseher' ? 'fernseher' : 'kasse:' + String(offen.registerId || '').toUpperCase();
      if (offen) { offen.ui.protokoll = (d.eintraege || []).filter((p) => p.geraet === g).slice(0, 5); zeichnen(); }
    } catch (e) { if (offen) offen.ui.protokoll = null; }
  }
  async function ausfuehren(knopf) {
    if (!offen) return;
    const ui = offen.ui;
    ui.frage = null;
    const fern = !!global.KCLiveMonitor?.zustand?.().fernmodus;
    const ab = Date.now();
    ui.lauf = { knopf, start: ab, ab, fern, frist: fern ? NACHKONTROLLE_FERN_MS : NACHKONTROLLE_MS, phase: 'laeuft', meldung: fern ? 'Auftrag geht über das Internet an den Stand …' : '' };
    zeichnen();
    let erg;
    try { erg = await sende(knopf, fern); } catch (e) { erg = { ok: false, daten: { fehler: 'mini_pc_antwortet_nicht' } }; }
    if (!offen || offen.ui !== ui) return;
    if (!erg.ok) {
      const f = erg.daten?.fehler || erg.daten?.error || `Antwort ${erg.status}`;
      ui.lauf = { ...ui.lauf, phase: 'abgelehnt', meldung: FEHLER_TEXT[f] || (f === 'mini_pc_antwortet_nicht' ? 'Der Mini-PC antwortet nicht.' : `Nicht möglich: ${f}`) };
    } else {
      ui.lauf = { ...ui.lauf, start: Date.now(), phase: 'kontrolle',
        meldung: erg.unterwegs ? 'An den Stand unterwegs – der Mini-PC meldet sich gerade nicht. Wird ausgeführt, sobald er wieder online ist. Nichts doppelt senden.'
          : fern ? 'Am Stand ausgeführt. Die Werte hier kommen mit etwas Verzögerung (Alter oben).'
          : knopf.aktion === 'kasse-neu-laden' ? 'Die Kasse lädt in der nächsten Ruhepause neu (nie mitten im Bezahlen).' : knopf.aktion === 'stand-bruecke-anstossen' && erg.daten?.ergebnis?.neuGestartet ? 'Das Senden hing und wurde neu gestartet.' : '' };
    }
    zeichnen();
    protokollLaden();
  }

  let offen = null;          // { schluessel, overlay, takt, vorher, registerId, ui }
  function zeichnen() {
    if (!offen) return;
    const jetzt = Date.now();
    const r = infoFuer(offen.schluessel, jetzt);
    const box = offen.overlay.querySelector('.kc-gi-box');
    if (!r) { schliessen(); return; }
    const l = offen.ui.lauf;
    if (l && l.phase === 'kontrolle') {
      // Bezug: Zeitpunkt des Klicks; zu Hause mit 10 s Spielraum für eine abweichende Uhr am Stand
      if (wiederGut(l.knopf.aktion, r.info, r.z, (l.ab || l.start) - (l.fern ? 9000 : 0))) offen.ui.lauf = { ...l, phase: 'ok' };
      else if (jetzt - l.start > (l.frist || NACHKONTROLLE_MS)) offen.ui.lauf = { ...l, phase: 'fehlgeschlagen', meldung: '' };
    }
    offen.info = r.info;
    const fokus = doc.activeElement && box.contains(doc.activeElement) ? doc.activeElement.dataset.gi : null;
    const scroll = box.scrollTop;
    const offeneDetails = !!box.querySelector('details[open]');
    box.innerHTML = html(r.info, offen.ui, jetzt);
    if (offeneDetails) box.querySelector('details')?.setAttribute('open', '');
    box.dataset.farbe = r.info.kopf.farbe;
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
  function taste(ev) {
    if (ev.key !== 'Escape' || !offen) return;
    ev.stopPropagation();
    if (offen.ui.frage) { offen.ui.frage = null; zeichnen(); offen.overlay.querySelector('[data-gi="zu"]')?.focus(); } else schliessen();
  }
  function oeffne(schluessel) {
    schliessen();
    const overlay = doc.createElement('div');
    overlay.id = 'kcGeraeteInfo';
    overlay.className = 'kc-gi';
    overlay.innerHTML = '<div class="kc-gi-box" role="dialog" aria-modal="true" aria-labelledby="kcGeraeteInfoTitel" tabindex="-1"></div>';
    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) { if (!offen?.ui.frage) schliessen(); return; }
      const k = ev.target.closest('[data-gi]'); if (!k || !offen) return;
      const was = k.dataset.gi;
      if (was === 'zu') schliessen();
      else if (was === 'kasseninfo') { const id = offen.registerId; schliessen(); if (id) global.KCLiveMonitor?.zeigeKasseninfo?.(id); }
      else if (was === 'knopf') {
        const kn = (offen.info?.knoepfe || [])[Number(k.dataset.i)];
        if (!kn || !kn.aktiv) return;
        if (kn.aktion === 'fernseher-senden') { global.KCFernseherManager?.ueberDesignerSenden?.(); return; }
        offen.ui.frage = kn; zeichnen(); offen.overlay.querySelector('[data-gi="nein"]')?.focus();
      } else if (was === 'nein') { offen.ui.frage = null; zeichnen(); }
      else if (was === 'ja' && offen.ui.frage) ausfuehren(offen.ui.frage);
    });
    doc.body.appendChild(overlay);
    const g = (global.KCGeraeteLeiste?.geraete?.() || []).find((x) => x.schluessel === schluessel);
    offen = { schluessel, overlay, vorher: doc.activeElement, registerId: g?.registerId || null, ui: { frage: null, lauf: null, protokoll: null }, takt: setInterval(zeichnen, 2000) };
    doc.addEventListener('keydown', taste, true);
    zeichnen();
    overlay.querySelector('[data-gi="zu"]')?.focus();
    if (!global.KCLiveMonitor?.zustand?.().fernmodus) protokollLaden();
  }

  global.KCGeraeteInfo = { version: VERSION, oeffne, schliessen, miniPcInfo, kasseInfo, fernseherInfo, html, wiederGut, dauer, uhr };
})(typeof window !== 'undefined' ? window : globalThis);
