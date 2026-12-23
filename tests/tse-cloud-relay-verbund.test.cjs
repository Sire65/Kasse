/* KC-TSE-CLOUD-RELAY 0.2.0: mehrere Anbieter, Verwaltung der Zugangsdaten, automatischer Wechsel.
   Alles gegen Nachbauten - mit einem echten Anbieter ist damit nichts bewiesen. */
const path = require('path');
const { pathToFileURL } = require('url');
const { erzeugeNachbau } = require('./tse-cloud-relay-fiskaly-nachbau.cjs');
const RELAY = path.join(__dirname, '..', 'cloudflare', 'kc-tse-relay', 'src');
const TSS_A = '0a000000-0000-4000-8000-00000000000a', TSS_B = '0b000000-0000-4000-8000-00000000000b';
const KASSE = 'relay-kasse-1', VERW = 'verwaltung-geheim-9';
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

(async () => {
  const { erzeugeBearbeiter } = await import(pathToFileURL(path.join(RELAY, 'index.js')));
  const { kassenKennung } = await import(pathToFileURL(path.join(RELAY, 'kennungen.js')));
  const A = erzeugeNachbau({ apiKey: 'key-a', apiSecret: 'secret-a-GEHEIM', tssId: TSS_A, kassen: [await kassenKennung(TSS_A, 'KASSE-01')] });
  const B = erzeugeNachbau({ apiKey: 'key-b', apiSecret: 'secret-b-GEHEIM', tssId: TSS_B, kassen: [await kassenKennung(TSS_B, 'KASSE-01'), await kassenKennung(TSS_B, 'KASSE-02')] });
  // Dritter Anbieter: ein Dienst mit KC-Schnittstelle (z. B. Stick), hier als kleiner Nachbau.
  const stick = { modus: 'ok', signiert: new Map(), aufrufe: 0 };
  const antwort = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  async function fetchFn(adresse, opt = {}) {
    if (adresse.startsWith('https://stick.test')) {
      stick.aufrufe++;
      if (stick.modus === 'weg') throw new TypeError('fetch failed');
      if (adresse.endsWith('/health')) return antwort(200, { ok: true, tseVerfuegbar: true, warteschlangeLaenge: 0 });
      if (opt.headers.Authorization !== 'Bearer stick-GEHEIM') return antwort(401, { ok: false });
      const d = JSON.parse(opt.body);
      if (!stick.signiert.has(d.transaktionId)) stick.signiert.set(d.transaktionId, { ok: true, signatur: 'STICK-' + d.transaktionId.slice(0, 8), signaturzaehler: stick.signiert.size + 1, transaktionsnummer: stick.signiert.size + 1, tseSeriennummer: 'stick-serie' });
      return antwort(200, stick.signiert.get(d.transaktionId));
    }
    if (adresse.endsWith('/auth')) return (JSON.parse(opt.body).api_key === 'key-a' ? A : B).fetchFn(adresse, opt);
    return (adresse.includes(TSS_A) ? A : B).fetchFn(adresse, opt);
  }
  const kv = new Map();
  const TSE_KONFIG = { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kv.set(k, String(v)); } };
  let uhr = Date.now();
  const env = { RELAY_TOKEN: KASSE, VERWALTUNG_TOKEN: VERW, KONFIG_SCHLUESSEL: 'schluessel-fuer-die-ablage', TSE_KONFIG };
  const neu = (e = env) => erzeugeBearbeiter(e, { fetchFn, jetzt: () => uhr });
  let dienst = neu();
  const ruf = async (pfad, { methode = 'GET', body, token = VERW, d = dienst } = {}) => {
    const r = await d(new Request('https://relay.test' + pfad, { method: methode, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }), null);
    const text = await r.text(); return { http: r.status, text, daten: JSON.parse(text) };
  };
  let lfd = 0;
  const id = () => `${String(++lfd).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const sign = (tx, kasseId = 'KASSE-01') => ruf('/signieren', { methode: 'POST', token: KASSE, body: { transaktionId: tx, kasseId, vorgangsart: 'Kassenbeleg-V1', startzeit: 'x', endzeit: 'x', betragCent: 100, vorgangsdaten: 'Beleg^1.00_0.00_0.00_0.00_0.00^1.00:Bar' } });
  const fa = (aktiv = true, mitGeheim = true) => ({ id: 'fiskaly-a', art: 'fiskaly', name: 'fiskaly Hauptkonto', aktiv, umgebung: 'TEST', einstellung: { tssId: TSS_A }, ...(mitGeheim ? { geheim: { apiKey: 'key-a', apiSecret: 'secret-a-GEHEIM' } } : {}) });
  const fb = (aktiv = true, mitGeheim = true) => ({ id: 'fiskaly-b', art: 'fiskaly', name: 'fiskaly Ersatzkonto', aktiv, umgebung: 'TEST', einstellung: { tssId: TSS_B }, ...(mitGeheim ? { geheim: { apiKey: 'key-b', apiSecret: 'secret-b-GEHEIM' } } : {}) });
  const st = (aktiv = true) => ({ id: 'stick', art: 'relay', name: 'Stick-Dienst', aktiv, umgebung: 'TEST', einstellung: { adresse: 'https://stick.test' }, geheim: { token: 'stick-GEHEIM' } });
  const geheimFrei = (text) => !/GEHEIM|schluessel-fuer|verwaltung-geheim|relay-kasse/.test(text);

  // ---------------- Zugang zur Verwaltung ----------------
  pruefe('Verwaltung ohne Passwort: 401', (await ruf('/verwaltung/anbieter', { token: null })).http === 401);
  pruefe('Passwort der Kassen öffnet die Verwaltung nicht', (await ruf('/verwaltung/anbieter', { token: KASSE })).http === 401);
  pruefe('Verwaltungs-Passwort signiert nicht', (await ruf('/signieren', { methode: 'POST', token: VERW, body: {} })).http === 401);
  pruefe('gleiche Passwörter für Kasse und Verwaltung: Verwaltung bleibt zu', (await ruf('/verwaltung/anbieter', { token: KASSE, d: neu({ ...env, VERWALTUNG_TOKEN: KASSE }) })).http === 401);
  {
    const a = await ruf('/verwaltung/anbieterarten');
    const f = a.daten.arten.find((x) => x.art === 'fiskaly'), r = a.daten.arten.find((x) => x.art === 'relay');
    pruefe('Anbieterarten nennen ihre Felder (Formular entsteht daraus)', a.http === 200 && f.felder.some((x) => x.name === 'apiSecret' && x.geheim) && f.felder.some((x) => x.name === 'tssId' && !x.geheim) && r.felder.some((x) => x.name === 'adresse'), JSON.stringify(a.daten.arten.map((x) => x.art)));
    const leer = await ruf('/verwaltung/anbieter');
    pruefe('Anfangs kein Anbieter: TSE nicht verfügbar', leer.daten.anbieter.length === 0 && leer.daten.gesamt.verfuegbar === false && leer.daten.speicherbar === true);
    pruefe('ohne Anbieter: signieren 503', (await sign(id())).http === 503);
    const ohneKv = neu({ ...env, TSE_KONFIG: undefined, FISKALY_API_KEY: 'key-a', FISKALY_API_SECRET: 'secret-a-GEHEIM', FISKALY_TSS_ID: TSS_A });
    const u = await ruf('/verwaltung/anbieter', { d: ohneKv });
    pruefe('ohne Ablage: Anbieter aus Umgebungsvariablen, Speichern gesperrt', u.daten.quelle === 'umgebung' && u.daten.speicherbar === false && geheimFrei(u.text) && (await ruf('/verwaltung/anbieter', { methode: 'PUT', body: { anbieter: [fa()] }, d: ohneKv })).http === 503);
  }

  // ---------------- Eintragen ----------------
  {
    const p = await ruf('/verwaltung/anbieter/pruefen', { methode: 'POST', body: { anbieter: [fa(), fb()] } });
    pruefe('Prüfen zeigt die Auswirkung und speichert nichts', p.http === 200 && p.daten.gespeichert === false && p.daten.auswirkung.aktive === 2 && p.daten.auswirkung.erreichbar === 2 && kv.size === 0, JSON.stringify(p.daten.auswirkung));
    const s = await ruf('/verwaltung/anbieter', { methode: 'PUT', body: { anbieter: [fa(), fb()] } });
    pruefe('Speichern: zwei Anbieter, beide erreichbar', s.http === 200 && s.daten.gespeichert === true && s.daten.zustand.every((x) => x.verfuegbar), s.text.slice(0, 160));
    pruefe('Antwort nennt keine Geheimnisse, nur „hinterlegt“', geheimFrei(s.text) && s.daten.anbieter[0].geheimHinterlegt.apiSecret === true && !('geheim' in s.daten.anbieter[0]));
    pruefe('Ablage ist verschlüsselt (kein Schlüssel, kein Secret, keine TSS-Kennung lesbar)', geheimFrei([...kv.values()].join('|')) && ![...kv.values()].join('|').includes('key-a') && !kv.get('anbieter-konfig-v1').includes(TSS_A));
    const g = await ruf('/verwaltung/anbieter');
    pruefe('Lesen: Reihenfolge, Zustand, keine Geheimnisse', g.daten.anbieter.map((x) => x.id).join() === 'fiskaly-a,fiskaly-b' && g.daten.anbieter[1].rang === 2 && g.daten.gesamt.aktiv === 'fiskaly-a' && geheimFrei(g.text));
    const h = await ruf('/health', { token: null });
    pruefe('health nennt den aktiven Anbieter, keine Einzelheiten', h.daten.tseVerfuegbar === true && h.daten.anbieter === 'fiskaly-a' && h.daten.umgebung === 'TEST' && geheimFrei(h.text) && !h.text.includes(TSS_A));
    const o = await ruf('/verwaltung/anbieter', { methode: 'PUT', body: { anbieter: [fa(true, false), fb(true, false)] } });
    pruefe('Speichern ohne Geheimfelder behält die hinterlegten Werte', o.http === 200 && o.daten.zustand.every((x) => x.verfuegbar) && o.daten.anbieter[0].geheimHinterlegt.apiKey === true);
    dienst = neu(); // frische Instanz liest aus der Ablage
    pruefe('neue Instanz liest die verschlüsselte Ablage', (await ruf('/health', { token: null })).daten.tseVerfuegbar === true);
    pruefe('falscher Ablage-Schlüssel: kein Zugriff, Dienst meldet Fehler statt „ok“', (await ruf('/health', { token: null, d: neu({ ...env, KONFIG_SCHLUESSEL: 'anderer' }) }).catch(() => ({ http: 500 }))).http !== 200);
  }

  // ---------------- Wechsel bei Ausfall ----------------
  {
    const t1 = id(), r1 = await sign(t1);
    pruefe('Normalbetrieb: erster Anbieter signiert', r1.http === 200 && r1.daten.anbieter === 'fiskaly-a' && !r1.daten.ersatzbetrieb && B.zustand.tx.size === 0 && ![...kv.keys()].some((k) => k.startsWith('tx:')));
    A.zustand.modus = 'netz_weg';
    const t2 = id(), r2 = await sign(t2);
    pruefe('Ausfall: der zweite Anbieter übernimmt sofort', r2.http === 200 && r2.daten.anbieter === 'fiskaly-b' && r2.daten.ersatzbetrieb === true && r2.daten.tseSeriennummer === 'nachbau-serie-0001', JSON.stringify(r2.daten).slice(0, 140));
    const h = await ruf('/health', { token: null });
    pruefe('health zeigt den Ersatzbetrieb', h.daten.tseVerfuegbar === true && h.daten.anbieter === 'fiskaly-b' && h.daten.ersatzbetrieb === true);
    const vorA = A.zustand.aufrufe.length;
    const r3 = await sign(id());
    pruefe('ausgefallener Anbieter wird 30 s nicht mehr gefragt', r3.daten.anbieter === 'fiskaly-b' && A.zustand.aufrufe.length === vorA);
    A.zustand.modus = 'ok'; uhr += 31000;
    const w = await sign(t2);
    pruefe('nach der Rückkehr: Wiederholung bleibt beim Anbieter, der signiert hat (kein Doppel)', w.http === 200 && w.daten.anbieter === 'fiskaly-b' && w.daten.signatur === r2.daten.signatur && !A.zustand.tx.has(t2));
    const r4 = await sign(id());
    pruefe('nach der Rückkehr: neue Vorgänge wieder beim ersten Anbieter', r4.daten.anbieter === 'fiskaly-a');

    A.zustand.modus = 'antwort_weg';
    const t5 = id(), r5 = await sign(t5);
    const m = JSON.parse(kv.get('tx:' + t5) || 'null');
    pruefe('unklarer Ausgang beim ersten: zweiter signiert, der unklare Anbieter wird vermerkt', r5.http === 200 && r5.daten.anbieter === 'fiskaly-b' && m && m.signiertBei === 'fiskaly-b' && m.unklarBei.join() === 'fiskaly-a', JSON.stringify(m));
    A.zustand.modus = 'ok'; uhr += 31000;

    const r6 = await sign(id(), 'KASSE-02');
    pruefe('Kasse nur beim zweiten angemeldet: der zweite signiert', r6.http === 200 && r6.daten.anbieter === 'fiskaly-b');
    const r7 = await sign(id(), 'KASSE-77');
    pruefe('Kasse nirgends angemeldet: 409', r7.http === 409 && r7.daten.grund === 'kasse_nicht_an_tse_angemeldet');

    A.zustand.modus = 'netz_weg'; B.zustand.modus = 'netz_weg';
    const t8 = id(), r8 = await sign(t8);
    pruefe('alle Anbieter weg: 503, nichts signiert', r8.http === 503 && r8.daten.grund === 'tse_nicht_erreichbar');
    pruefe('alle weg: health meldet TSE NICHT verfügbar', (await ruf('/health', { token: null, d: neu() })).daten.tseVerfuegbar === false);
    A.zustand.modus = 'ok'; B.zustand.modus = 'ok';
    const r9 = await sign(t8);
    pruefe('alle pausiert, einer wieder da: Nachtragen gelingt ohne Wartezeit', r9.http === 200 && !!r9.daten.signatur);
    uhr += 31000;
  }

  // ---------------- anderes System als Ersatz, Reihenfolge ändern ----------------
  {
    const s = await ruf('/verwaltung/anbieter', { methode: 'PUT', body: { anbieter: [st(), fa(true, false), fb(false, false)] } });
    pruefe('Reihenfolge ändern und anderes System voranstellen', s.http === 200 && s.daten.anbieter.map((x) => `${x.id}:${x.aktiv}`).join() === 'stick:true,fiskaly-a:true,fiskaly-b:false' && geheimFrei(s.text));
    const r = await sign(id());
    pruefe('Änderung gilt sofort: das andere System signiert', r.http === 200 && r.daten.anbieter === 'stick' && r.daten.tseSeriennummer === 'stick-serie');
    stick.modus = 'weg';
    const r2 = await sign(id());
    pruefe('anderes System fällt aus: fiskaly übernimmt', r2.http === 200 && r2.daten.anbieter === 'fiskaly-a' && r2.daten.ersatzbetrieb === true);
    stick.modus = 'ok'; uhr += 31000;
    const z = await ruf('/verwaltung/anbieter/zuruecksetzen', { methode: 'POST' });
    pruefe('Wiederherstellungspunkt: vorheriger Stand kommt zurück', z.http === 200 && z.daten.anbieter.map((x) => x.id).join() === 'fiskaly-a,fiskaly-b' && (await sign(id())).daten.anbieter === 'fiskaly-a');
    const p = await ruf('/verwaltung/protokoll');
    pruefe('Protokoll führt jede Änderung, ohne Geheimnisse', p.daten.eintraege.length === 4 && p.daten.eintraege[3].aktion === 'vorheriger_stand_wiederhergestellt' && /^\d{4}-/.test(p.daten.eintraege[0].zeit) && geheimFrei(p.text), p.text.slice(0, 200));
  }

  // ---------------- Schranken ----------------
  {
    const put = (anbieter, mehr = {}) => ruf('/verwaltung/anbieter', { methode: 'PUT', body: { anbieter, ...mehr } });
    const stand = kv.get('anbieter-konfig-v1');
    const live = { ...fb(true, false), umgebung: 'LIVE' };
    const m = await put([fa(true, false), live]);
    pruefe('Test und Echtbetrieb gemischt: abgelehnt', m.http === 400 && m.daten.grund === 'test_und_live_gemischt');
    const l = await put([{ ...fa(true, false), umgebung: 'LIVE' }]);
    pruefe('Echtbetrieb ohne ausdrückliche Bestätigung: abgelehnt', l.http === 409 && l.daten.grund === 'live_nicht_bestaetigt');
    A.zustand.modus = 'netz_weg';
    const k = await put([fa(true, false)]);
    pruefe('kein Anbieter erreichbar: nur mit Bestätigung', k.http === 409 && k.daten.grund === 'kein_anbieter_erreichbar');
    A.zustand.modus = 'ok';
    pruefe('unbekannte Art: abgelehnt', (await put([{ id: 'x', art: 'gibtsnicht', umgebung: 'TEST', aktiv: true }])).daten.grund === 'art_unbekannt');
    pruefe('Pflichtfeld fehlt: abgelehnt mit Feldname', (await put([{ id: 'neu', art: 'fiskaly', umgebung: 'TEST', aktiv: true, einstellung: { tssId: TSS_A }, geheim: { apiKey: 'k' } }])).daten.feld === 'apiSecret');
    pruefe('doppelte Kennung: abgelehnt', (await put([fa(true, false), fa(true, false)])).daten.grund === 'kennung_ungueltig');
    pruefe('Stick-Dienst ohne https: gilt als nicht eingerichtet', (await ruf('/verwaltung/anbieter/pruefen', { methode: 'POST', body: { anbieter: [{ ...st(), einstellung: { adresse: 'http://192.168.8.20:8765' } }] } })).daten.zustand[0].grund === 'nicht_eingerichtet');
    pruefe('abgelehnte Änderungen lassen die Ablage unverändert', kv.get('anbieter-konfig-v1') === stand);
  }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlle Prüfpunkte bestanden.');
  process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error('Testlauf abgebrochen:', e); process.exit(1); });
