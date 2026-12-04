/* KC-GELD-WARTESCHLANGE (Fund erster Markttag 04.12.2026): Probe-Übergaben vom 20.11.–01.12. standen auf dem
   Mini-PC noch offen (in der Cloud zurückgezogen, das Zurückziehen erreicht den Mini-PC nicht). Der Manager-Dienst
   gab der Kasse immer nur die ÄLTESTE offene Übergabe; die Kasse lehnt fremde Geschäftstage still ab – die
   Übergabe von heute (Anfangsbestand 970 €, Geldkassette) kam nie an die Reihe.
   Geprüft mit dem echten Manager-Dienst und einer echt gekoppelten Kasse über den gesicherten Kanal:
   - beide Wege (Finance Bridge mit Bestätigung und direkter WLAN-Weg) liefern trotz alter Einträge die von heute,
   - eine Übergabe für morgen bleibt liegen und kommt morgen dran,
   - nichts wird gelöscht oder als zugestellt markiert, Quittieren funktioniert wie bisher. */
const path = require('path'), fs = require('fs'), os = require('os'), https = require('https');
const BACKEND = path.join(__dirname, '..', 'markt-kasse-suite', 'backend-source');
for (const m of ['ws', 'selfsigned', 'bonjour-service']) {
  try { require.resolve(m, { paths: [BACKEND] }); } catch (e) { console.log(`  ueberspringen: ${m} fehlt - einmal "npm install" in markt-kasse-suite/backend-source`); process.exit(0); }
}
const { ManagerCompanion } = require(path.join(BACKEND, 'manager-companion'));
let fehler = 0;
const pruefe = (n, b, z = '') => { console.log(`${b ? '  OK  ' : 'FEHLER'}  ${n}${z ? '  [' + z + ']' : ''}`); if (!b) fehler++; };
function anfrage(port, methode, pfad, body, credential) {
  return new Promise((r) => {
    const q = https.request({ hostname: '127.0.0.1', port, path: pfad, method: methode, rejectUnauthorized: false,
      headers: { 'Content-Type': 'application/json', ...(credential ? { 'x-kc-credential': credential } : {}) } }, (res) => {
      let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (e) { /* leer */ } r({ status: res.statusCode, body: j }); });
    });
    q.on('error', (e) => r({ status: 0, fehler: e.message }));
    q.end(body ? JSON.stringify(body) : undefined);
  });
}
const tag = (versatz) => { const d = new Date(); d.setDate(d.getDate() + versatz); return ManagerCompanion._heute(d); };
const kassette = (id, datum) => ({ format: 'KC_CASH_TRANSFER', transferId: id, scope: 'split', registerIds: ['KASSE-01', 'KASSE-02'], type: 'opening',
  total: 970, effectiveDate: datum, looseBreakdown: { 10: 10 }, coinRolls: {}, split: { ersteKasse: 'KASSE-01', lose: { 10: 5 }, rollen: {} } });

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-geldstau-'));
  const mgr = new ManagerCompanion({ dbPath: path.join(dir, 'manager.sqlite') });
  mgr._setupLiveMonitor = () => {};
  const PORT = 8563; await mgr.start(PORT);
  try {
    pruefe('Heute wird wie an der Kasse gebildet (Ortszeit, JJJJ-MM-TT)', ManagerCompanion._heute(new Date(2026, 11, 4, 23, 59)) === '2026-12-04');
    const paar = await anfrage(PORT, 'POST', '/api/v1/pair', { apiVersion: '1.0', pairingToken: mgr.issuePairingToken(), deviceInstanceId: 'stau-1', registerLabel: 'KASSE-01' });
    pruefe('Kasse koppelt sich', paar.status === 200 && !!paar.body?.credentialId, String(paar.status));
    const cred = paar.body?.credentialId;

    // Warteschlangen wie am Mini-PC am 04.12.: zuerst alte Probe-Übergaben, dahinter die von heute.
    const ablegen = (tabelle, id, payload, minutenAlt) => mgr.db.prepare(
      `INSERT INTO ${tabelle} (transfer_id, register_label, payload, created_at, delivered) VALUES (?, ?, ?, ?, 0)`
    ).run(id, 'kasse-01', JSON.stringify(payload), new Date(Date.now() - minutenAlt * 60000).toISOString());
    for (const t of ['finance_bridge_transfers', 'cash_transfer_queue']) {
      ablegen(t, `${t}-probe-2011#KASSE-01`, kassette('probe-2011', '2026-11-20'), 30000);
      ablegen(t, `${t}-probe-3011`, { ...kassette('probe-3011', '2026-11-30'), scope: undefined, registerId: 'KASSE-01' }, 9000);
      ablegen(t, `${t}-kaputt`, null, 8000);
      mgr.db.prepare(`UPDATE ${t} SET payload = ? WHERE transfer_id = ?`).run('{kein json', `${t}-kaputt`);
      ablegen(t, `${t}-gestern#KASSE-01`, kassette('gestern', tag(-1)), 1500);
      ablegen(t, `${t}-heute#KASSE-01`, kassette('heute', tag(0)), 60);
      ablegen(t, `${t}-morgen#KASSE-01`, kassette('morgen', tag(1)), 30);
    }

    const fin = await anfrage(PORT, 'GET', '/api/v1/finance-transfer/pending', null, cred);
    pruefe('Finance Bridge: Kasse bekommt die Übergabe von HEUTE (vorher: die vom 20.11.)',
      fin.body?.pending?.transferId === 'finance_bridge_transfers-heute#KASSE-01', fin.body?.pending?.transferId || JSON.stringify(fin.body));
    const bar = await anfrage(PORT, 'GET', '/api/v1/cash-transfer/pending', null, cred);
    pruefe('WLAN-Weg: Kasse bekommt ebenfalls die von heute',
      bar.body?.pending?.transferId === 'cash_transfer_queue-heute#KASSE-01', bar.body?.pending?.transferId || JSON.stringify(bar.body));
    pruefe('Übersprungene alte/kaputte Einträge werden mitgezählt', fin.body?.uebersprungen === 4, String(fin.body?.uebersprungen));

    const offen = (t) => mgr.db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE delivered = 0`).get().n;
    pruefe('Nichts gelöscht oder als zugestellt markiert', offen('finance_bridge_transfers') === 6 && offen('cash_transfer_queue') === 6);

    // Quittieren wie bisher -> danach ist für heute nichts mehr offen, morgen bleibt liegen.
    const ack = await anfrage(PORT, 'POST', '/api/v1/finance-transfer/ack', { apiVersion: '1.0', transferId: 'finance_bridge_transfers-heute#KASSE-01' }, cred);
    pruefe('Kasse quittiert wie bisher', ack.status === 200 && ack.body?.acknowledged === true, ack.status + ' ' + JSON.stringify(ack.body));
    const danach = await anfrage(PORT, 'GET', '/api/v1/finance-transfer/pending', null, cred);
    pruefe('Nach dem Quittieren: für heute nichts mehr (die für morgen wartet)', danach.status === 200 && danach.body?.pending === null, JSON.stringify(danach.body));
    const morgen = mgr._naechsteUebergabe('finance_bridge_transfers', 'kasse-01', new Date(Date.now() + 86400000));
    pruefe('Morgen kommt die für morgen vorbereitete Übergabe dran', morgen.pending?.transferId === 'finance_bridge_transfers-morgen#KASSE-01', morgen.pending?.transferId);

    // Ältere Pakete ohne Datum gehen wie bisher raus (keine Verhaltensänderung).
    ablegen('finance_bridge_transfers', 'alt-ohne-datum', { transferId: 'x', registerId: 'KASSE-01', amount: 50 }, 1);
    const ohne = mgr._naechsteUebergabe('finance_bridge_transfers', 'kasse-01');
    pruefe('Paket ohne Datum wird weiter ausgeliefert', ohne.pending?.transferId === 'alt-ohne-datum', ohne.pending?.transferId);
    let gesperrt = false; try { mgr._naechsteUebergabe('received_events; --', 'kasse-01'); } catch (e) { gesperrt = true; }
    pruefe('Nur die beiden Geld-Warteschlangen sind abfragbar', gesperrt);
  } catch (err) { console.log('ABBRUCH:', err && err.stack || err); fehler++; }
  try { await mgr.stop?.(); } catch (e) { /* egal */ }
  console.log(fehler ? `\n${fehler} FEHLER` : '\nAlles OK'); process.exit(fehler ? 1 : 0);
})();
