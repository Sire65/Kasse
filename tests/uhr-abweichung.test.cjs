/* KC-KASSE-UHR-ABWEICHUNG (18.12.2026, Prüfung Punkt 10): Ging die Uhr eines Tablets mehr als 60 Sekunden anders als die des
   Mini-PCs, kam KEIN Verkauf mehr an – der Wiedergabeschutz lehnte jede verschlüsselte Buchung als „zu alt“ ab, ohne Hinweis.
   Jetzt: Der Mini-PC nennt bei dieser Ablehnung seine Uhrzeit – verschlüsselt mit demselben Schlüssel (also nicht fälschbar).
   Die Kasse rechnet den Abstand ein und sendet sofort noch einmal. Der Schutz selbst (60 Sekunden) bleibt unverändert.
   Geprüft mit dem ECHTEN Mini-PC-Dienst (eigene Testdatenbank, nur 127.0.0.1) und der echten Kassen-Datei (Kasse + Schulung). */
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), crypto = require('crypto');
const W = path.join(__dirname, '..');
let DeviceCompanion;
try { ({ DeviceCompanion } = require(path.join(W, 'markt-kasse-suite/backend-source/device-companion/index.js'))); } catch (e) { DeviceCompanion = null; }
if (!DeviceCompanion) { console.log('ÜBERSPRUNGEN: Mini-PC-Dienst lässt sich hier nicht laden (Pakete fehlen).'); process.exit(0); }
let fehler = 0, anzahl = 0; const pruefe = (n, b, z = '') => { anzahl++; console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

function kasse(datei, { port, token, versatzMs = 0, fetchErsatz = null }) {
  const speicher = new Map(); const hinweise = [];
  const localStorage = { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => { speicher.set(k, String(v)); }, removeItem: (k) => { speicher.delete(k); } };
  class SchiefeUhr extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + versatzMs); } static now() { return Date.now() + versatzMs; } }
  const fenster = { setSystemHint: (text, art) => hinweise.push({ text, art }), notify: (art, text) => hinweise.push({ text, art }),
    KCSyncConnection: { config: { token }, buildUrl: (p) => `http://127.0.0.1:${port}${p}` } };
  const gesendet = [];
  const netz = async (url, opt = {}) => { if (String(url).includes('/kc-sync-record-event')) gesendet.push(opt.body); return fetchErsatz ? fetchErsatz(url, opt) : fetch(url, opt); };
  const kontext = { window: fenster, document: { hidden: false, readyState: 'complete', addEventListener() {}, getElementById: () => null }, navigator: { userAgent: 'Test' },
    localStorage, fetch: netz, console, crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, Uint8Array, AbortSignal, JSON, Date: SchiefeUhr, Math, Number, String, Promise,
    setInterval: () => 0, setTimeout: (fn, ms) => { if (ms <= 2000) setImmediate(fn); return 0; } };
  vm.runInNewContext(fs.readFileSync(path.join(W, datei), 'utf8'), kontext, { filename: datei });
  return { hinweise, gesendet, liste: () => JSON.parse(localStorage.getItem('kc_sync_offene_buchungen_v1') || '[]'), melde: (p) => fenster.KCSyncLiveEvent.recordReliable('sale', p), nachreichen: fenster.KCSyncNachreichen };
}
const bon = (id) => ({ transactionId: id, bon: 1, bonNumber: 1, registerId: 'KASSE-01', type: 'sale', total: 4, time: new Date().toISOString() });
function verschluessle(token, inhalt) {
  const key = crypto.createHash('sha256').update(token).digest(), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const daten = Buffer.concat([c.update(JSON.stringify(inhalt), 'utf8'), c.final(), c.getAuthTag()]);
  return { encrypted: true, iv: iv.toString('base64'), data: daten.toString('base64') };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-uhr-'));
  const port = Number(process.env.P || 47461);
  const dev = new DeviceCompanion({ dbPath: path.join(tmp, 'kasse.db') });
  await dev.startLocalStatusServer(port, { bindAddress: '127.0.0.1' });
  const token = dev.kasseAccessToken;
  const gebucht = () => dev.db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n;
  const sende = async (body) => { const a = await fetch(`http://127.0.0.1:${port}/kc-sync-record-event`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return a.json(); };
  try {
    let vorher = gebucht();
    // Der Schutz selbst bleibt: alte und zukünftige Zeitstempel werden abgelehnt
    const alt = await sende(verschluessle(token, { ts: Date.now() - 61000, payload: { type: 'sale', payload: bon('alt') } }));
    const zukunft = await sende(verschluessle(token, { ts: Date.now() + 61000, payload: { type: 'sale', payload: bon('zukunft') } }));
    pruefe('Dienst: Nachricht mit 61 Sekunden altem Zeitstempel wird weiter abgelehnt', alt.recorded === false && gebucht() === vorher, alt.error);
    pruefe('Dienst: Nachricht mit Zeitstempel 61 Sekunden in der Zukunft wird weiter abgelehnt', zukunft.recorded === false && gebucht() === vorher);
    pruefe('Dienst: die Ablehnung nennt die Uhrzeit des Mini-PCs nur verschlüsselt (kein Klartext)', !!alt.uhr && typeof alt.uhr.iv === 'string' && typeof alt.uhr.data === 'string' && !('serverTime' in alt), JSON.stringify(Object.keys(alt)));
    const falsch = await sende(verschluessle('falscher-schluessel', { ts: Date.now(), payload: { type: 'sale', payload: bon('falsch') } }));
    pruefe('Dienst: falscher Schlüssel -> abgelehnt und KEINE Uhrzeit-Auskunft', falsch.recorded === false && !falsch.uhr && gebucht() === vorher, JSON.stringify(Object.keys(falsch)));
    const frisch = await sende(verschluessle(token, { ts: Date.now(), payload: { type: 'sale', payload: bon('frisch') } }));
    pruefe('Dienst: Nachricht mit richtigem Zeitstempel wird gebucht', frisch.recorded === true && gebucht() === vorher + 1);

    for (const datei of ['pos/kc-sync-live-event.js', 'schulung/pos/kc-sync-live-event.js']) {
      const n = datei.split('/kc-')[0];
      for (const [name, versatz] of [['geht 10 Minuten vor', 600000], ['geht 3 Stunden nach', -3 * 3600000], ['geht 90 Sekunden vor', 90000]]) {
        vorher = gebucht(); const k = kasse(datei, { port, token, versatzMs: versatz });
        await k.melde(bon(`${n}-${versatz}-1`));
        pruefe(`${n}: Tablet-Uhr ${name} – der Verkauf kommt trotzdem an`, gebucht() === vorher + 1 && k.liste().length === 0, `gebucht ${gebucht() - vorher} · wartend ${k.liste().length}`);
        pruefe(`${n}: Tablet-Uhr ${name} – die Kasse zeigt einen Hinweis zur Uhrzeit`, k.hinweise.some((h) => /Uhr/.test(h.text)), k.hinweise.map((h) => h.text).join(' | ').slice(0, 160));
        const sendungen = k.gesendet.length; await k.melde(bon(`${n}-${versatz}-2`));
        pruefe(`${n}: Tablet-Uhr ${name} – der nächste Verkauf geht beim ersten Versuch durch`, gebucht() === vorher + 2 && k.gesendet.length === sendungen + 1, `${k.gesendet.length - sendungen} Sendung(en)`);
        pruefe(`${n}: Tablet-Uhr ${name} – der Hinweis kommt nur einmal`, k.hinweise.filter((h) => /Uhr/.test(h.text)).length === 1, String(k.hinweise.filter((h) => /Uhr/.test(h.text)).length));
      }
      vorher = gebucht(); const genau = kasse(datei, { port, token, versatzMs: 0 });
      await genau.melde(bon(`${n}-genau`));
      pruefe(`${n}: Uhr stimmt – wie bisher ein Versuch, kein Hinweis`, gebucht() === vorher + 1 && genau.gesendet.length === 1 && !genau.hinweise.length, `${genau.gesendet.length} · ${genau.hinweise.length}`);
      // gefälschte Uhrzeit-Auskunft (jemand im WLAN antwortet statt des Mini-PCs): wird nicht geglaubt
      const fake = kasse(datei, { port, token, versatzMs: 0, fetchErsatz: async () => ({ ok: false, json: async () => ({ recorded: false, error: 'x', uhr: verschluessle('angreifer', { serverTime: Date.now() + 86400000 }), serverTime: Date.now() + 86400000 }) }) });
      await fake.melde(bon(`${n}-fake`));
      const zeiten = []; for (const body of fake.gesendet) { try { const b = JSON.parse(body), key = crypto.createHash('sha256').update(token).digest(), d = Buffer.from(b.data, 'base64'), dc = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(b.iv, 'base64')); dc.setAuthTag(d.subarray(d.length - 16)); zeiten.push(JSON.parse(Buffer.concat([dc.update(d.subarray(0, d.length - 16)), dc.final()]).toString()).ts); } catch (e) { zeiten.push(null); } }
      pruefe(`${n}: gefälschte Uhrzeit-Auskunft wird nicht übernommen`, zeiten.length > 0 && zeiten.every((t) => typeof t === 'number' && Math.abs(t - Date.now()) < 30000) && fake.liste().length === 1 && !fake.hinweise.some((h) => /Uhr/.test(h.text)), `${zeiten.length} Sendungen`);
      // ohne Schlüssel (Kasse am Mini-PC selbst): unverändert
      vorher = gebucht(); const lokal = kasse(datei, { port, token: undefined, versatzMs: 600000 });
      await lokal.melde(bon(`${n}-lokal`));
      pruefe(`${n}: ohne Schlüssel (Kasse am Mini-PC selbst) unverändert`, gebucht() === vorher + 1 && lokal.gesendet.length === 1);
    }
  } finally { try { dev.stopLocalStatusServer(); } catch (e) {} try { dev.db.close(); } catch (e) {} try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  console.log(fehler ? `\n${fehler} FEHLER von ${anzahl}` : `\nALLES OK (${anzahl} Prüfungen)`); process.exit(fehler ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
