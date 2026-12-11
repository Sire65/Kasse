// KC-KASSE-WECHSELGELD-MELDUNGEN (10.12.2026, Wunsch Hansi: „in der Auflistung auch das Bestätigen bzw. den Empfang von Wechselgeld sehen –
// in der Club App und im Live-Monitor“). Prüft:
//   1. statisch: Kasse meldet „Fenster erschienen“/„Später“ genau einmal je Übergabe; Live-Monitor zeigt alle vier Meldungen; PC-Manager = Schulung.
//   2. Betrag je Kasse (Geldkassette geteilt) wie an der Kasse; unklar → null.
//   3. ECHTER Manager-Dienst (SQLite im Speicher): neue Übergabe in der Warteschlange → „geschickt“ (einmal), neue Bestätigung → „bestätigt“
//      (Wiederholung nicht), und die Mini-PC-Meldungen zählen nicht als „zuletzt gesehen“ der Kasse.
// Aufruf: node tests/wechselgeld-meldungen.test.cjs
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(W, p), 'utf8');
let fehler = 0; const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z !== '' ? '  [' + z + ']' : ''}`); if (!b) fehler++; };

// ---- 1. statisch ----
const kasse = read('pos/kc-finance-transfer-kasse.js');
pruefe('Kasse: pos = Schulung', kasse === read('schulung/pos/kc-finance-transfer-kasse.js'));
pruefe('Kasse: meldet Fenster erschienen', kasse.includes("meldeEinmal('wechselgeld_angezeigt'"));
pruefe('Kasse: meldet Später', kasse.includes("meldeEinmal('wechselgeld_spaeter'"));
pruefe('Kasse: Fenster pulsiert (und ruhig bei reduzierter Bewegung)', kasse.includes('class="kc-ft-puls"') && kasse.includes('@keyframes kcFtPuls') && kasse.includes('prefers-reduced-motion'));
pruefe('Kasse: nur einmal je Übergabe (gemerkt)', kasse.includes("kc_wechselgeld_gemeldet_v1"));
for (const d of ['pos', 'schulung/pos']) pruefe(`${d}: Kassen-Modul 1.3.0 geladen`, read(d + '/index.html').includes('kc-finance-transfer-kasse.js?build=1.3.0'));
const lm = read('pc-manager/kc-live-monitor.js');
pruefe('Live-Monitor: PC-Manager = Schulung', lm === read('schulung/pc-manager/kc-live-monitor.js'));
for (const t of ['wechselgeld_geschickt', 'wechselgeld_angezeigt', 'wechselgeld_spaeter', 'wechselgeld_bestaetigt']) {
  pruefe(`Live-Monitor: Zeile und Filter für ${t}`, lm.includes(`${t}: [`) && lm.includes(`<option value="${t}">`));
}
pruefe('Live-Monitor: Mini-PC-Meldung frischt Kassen-LED nicht auf', lm.includes("evt.payload?.quelle !== 'mini-pc'"));
for (const d of ['pc-manager', 'schulung/pc-manager']) pruefe(`${d}: Live-Monitor 0.7.5 geladen`, read(d + '/index.html').includes('kc-live-monitor.js?build=0.7.5'));

// ---- 2./3. Manager-Dienst ----
let mod;
try { mod = require(path.join(W, 'markt-kasse-suite/backend-source/manager-companion')); }
catch (e) { console.log('  ueberspringen (Teil 2/3): Pakete des Manager-Dienstes fehlen (npm install in markt-kasse-suite/backend-source)'); process.exit(fehler ? 1 : 0); }
const { ManagerCompanion, wechselgeldBetrag } = mod;
const kassette = { type: 'opening', scope: 'split', registerIds: ['KASSE-01', 'KASSE-02'], total: 1200,
  looseBreakdown: { '50': 10, '20': 10, '10': 10, '5': 4 }, coinRolls: { '2': { rolls: 4, coinsPerRoll: 25 }, '1': { rolls: 4, coinsPerRoll: 25 }, '0.5': { rolls: 4, coinsPerRoll: 40 } },
  split: { ersteKasse: 'KASSE-01', lose: { '50': 5, '20': 5, '10': 5, '5': 2 }, rollen: { '2': 2, '1': 2, '0.5': 2 } }, effectiveDate: '2026-12-10' };
pruefe('Betrag Kasse 1 (Hälfte)', wechselgeldBetrag(kassette, 'KASSE-01') === 600, wechselgeldBetrag(kassette, 'KASSE-01'));
pruefe('Betrag Kasse 2 (Rest)', wechselgeldBetrag(kassette, 'kasse-02') === 600, wechselgeldBetrag(kassette, 'kasse-02'));
pruefe('Betrag fremde Kasse = null', wechselgeldBetrag(kassette, 'KASSE-03') === null);
pruefe('Betrag ohne Teilung = Gesamtbetrag', wechselgeldBetrag({ type: 'topup', amount: 150 }, 'KASSE-01') === 150);
pruefe('Betrag unklar = null', wechselgeldBetrag({ type: 'topup' }, 'KASSE-01') === null && wechselgeldBetrag(null, 'KASSE-01') === null);

const dienst = new ManagerCompanion({ dbPath: ':memory:' });
const gesendet = []; dienst.broadcastLiveEvent = (e) => gesendet.push(e);
const antwort = () => { const r = { status: 0, body: '' }; r.writeHead = (s) => { r.status = s; }; r.setHeader = () => {}; r.end = (d) => { r.body = d || ''; }; return r; };
const loopback = { socket: { remoteAddress: '127.0.0.1' }, headers: {} };
const log = (t) => dienst.db.prepare('SELECT register_id, payload FROM live_event_log WHERE type = ?').all(t);

dienst._financeTransferQueue(loopback, antwort(), { registerLabel: 'kasse-01', transferId: 'abc#KASSE-01', payload: kassette });
dienst._financeTransferQueue(loopback, antwort(), { registerLabel: 'kasse-01', transferId: 'abc#KASSE-01', payload: kassette }); // Doppelklick
dienst._financeTransferQueue(loopback, antwort(), { registerLabel: 'kasse-02', transferId: 'abc#KASSE-02', payload: kassette });
const geschickt = log('wechselgeld_geschickt');
pruefe('geschickt: je Kasse genau einmal', geschickt.length === 2, geschickt.length);
const g1 = JSON.parse(geschickt.find((z) => z.register_id === 'KASSE-01')?.payload || '{}');
pruefe('geschickt: Betrag, Art, Übergabe, Quelle', g1.betrag === 600 && g1.art === 'opening' && g1.transferId === 'abc#KASSE-01' && g1.quelle === 'mini-pc' && g1.businessDate === '2026-12-10', JSON.stringify(g1));
pruefe('geschickt: auch live im Monitor', gesendet.filter((e) => e.type === 'wechselgeld_geschickt').length === 2);

dienst._authenticate = () => ({ ok: true, row: { device_instance_id: 'geraet-k1' } });
const bestaetigung = { eventId: 'ev-1', sequenceNumber: 1, type: 'cash_transfer_confirmed',
  payload: { transferId: 'abc#KASSE-01', registerId: 'KASSE-01', amount: 560, confirmedAt: '2026-12-10T10:01:57.000Z', businessDate: '2026-12-10' } };
dienst._push({ headers: {}, socket: { remoteAddress: '192.168.1.20' } }, antwort(), { deviceInstanceId: 'geraet-k1', events: [bestaetigung] });
dienst._push({ headers: {}, socket: { remoteAddress: '192.168.1.20' } }, antwort(), { deviceInstanceId: 'geraet-k1', events: [bestaetigung] }); // Wiederholung
const best = log('wechselgeld_bestaetigt');
pruefe('bestätigt: genau einmal (Wiederholung meldet nichts)', best.length === 1, best.length);
const b1 = JSON.parse(best[0]?.payload || '{}');
pruefe('bestätigt: Kasse, Betrag, Übergabe, Zeit', best[0]?.register_id === 'KASSE-01' && b1.betrag === 560 && b1.transferId === 'abc#KASSE-01' && b1.bestaetigtUm === '2026-12-10T10:01:57.000Z', JSON.stringify(b1));

const zuletzt = dienst.db.prepare(`SELECT register_id FROM live_event_log WHERE type NOT IN ('wechselgeld_geschickt', 'wechselgeld_bestaetigt', 'nachricht_gesendet') GROUP BY register_id`).all();
pruefe('Mini-PC-Meldungen zählen nicht als „zuletzt gesehen“', zuletzt.length === 0, JSON.stringify(zuletzt));
pruefe('Abfrage „zuletzt gesehen“ im Dienst nimmt sie aus', read('markt-kasse-suite/backend-source/manager-companion/index.js').includes("WHERE type NOT IN ('wechselgeld_geschickt', 'wechselgeld_bestaetigt', 'nachricht_gesendet') GROUP BY register_id"));

console.log(fehler ? `\n${fehler} FEHLER` : '\nWechselgeld-Meldungen: alles OK');
process.exit(fehler ? 1 : 0);
