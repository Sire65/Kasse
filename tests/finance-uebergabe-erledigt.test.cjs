'use strict';
// KC-FINANCE-UEBERGABE-ERLEDIGT (05.12.2026): Offene Geldübergaben von Vortagen im PC-Manager als erledigt abhaken.
// Anlass: Übergaben, die per QR an der Kasse gebucht wurden oder nie ankamen, standen für immer als „wartet“ in der Liste.
// Geprüft wird:
//  1. der Knopf „Erledigt“ erscheint nur bei offenen Übergaben von VORTAGEN - nie bei heutigen, künftigen oder bestätigten,
//  2. ohne Ja in der Sicherheitsabfrage passiert nichts; mit Ja wird der Status 'manager_closed' gesetzt (kein Löschen),
//  3. die Server-Funktion setzt den Status nur für offene Einträge vor heute, mit Zeitpunkt und Person, und löscht nie,
//  4. die Datenbank-Änderung fügt nur Spalten hinzu,
//  5. abgehakte Einträge werden weder angezeigt noch erneut an die Kassen geschickt; die Tagesstatistik behält sie,
//  6. Schulung gleich, neue Fassung wird geladen.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
let rot = 0;
const p = (name, ok, info) => { if (!ok) rot++; console.log(`${ok ? 'OK    ' : 'FEHLER'}  ${name}${info ? ' - ' + info : ''}`); };

function heuteLokal() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function tagVersatz(n) { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const HEUTE = heuteLokal(), GESTERN = tagVersatz(-1), MORGEN = tagVersatz(1);

// ---------- PC-Manager im nachgebauten Browser ----------
function managerLaden({ antworten = true, markAntwort } = {}) {
  const elemente = new Map(), aufrufe = [], abfragen = [];
  const element = (id) => {
    if (!elemente.has(id)) {
      const e = { id, innerHTML: '', textContent: '', className: '', _knoepfe: [],
        addEventListener() {},
        querySelectorAll(sel) {
          const m = /^\[data-([a-z-]+)\]$/.exec(sel); if (!m) return [];
          const attr = m[1], key = attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          const re = new RegExp(`data-${attr}="([^"]+)"`, 'g'); const out = []; let t;
          while ((t = re.exec(this.innerHTML))) {
            const k = { dataset: { [key]: t[1] }, _klick: null, addEventListener(_typ, fn) { this._klick = fn; } };
            out.push(k); this._knoepfe.push({ attr, id: t[1], k });
          }
          return out;
        } };
      elemente.set(id, e);
    }
    return elemente.get(id);
  };
  const g = {
    localStorage: { getItem: () => null, setItem() {} },
    document: { getElementById: element, querySelectorAll: () => [] },
    setInterval() {}, setTimeout() {},
    fetch: async () => ({ ok: false }),
    confirm: (text) => { abfragen.push(text); return antworten; },
    KCCommunicationClient: function () {},
    createKCFinanceBridge: () => ({
      listCashTransfers: async () => ({ ok: true, items: [] }),
      markCashTransfer: async (id, status) => { aufrufe.push({ id, status }); if (markAntwort) return markAntwort(); return { ok: true }; }
    })
  };
  g.window = g;
  vm.runInNewContext(lies('pc-manager/kc-finance-uebergaben.js'), g);
  return { api: g.KCFinanceUebergaben, element, aufrufe, abfragen };
}

const zeile = (id, business_date, status) => ({ id, business_date, status, register_id: 'KASSETTE', amount: 540, correlation_id: 'c-' + id });

// 1. Wer bekommt den Knopf?
{
  const { api } = managerLaden();
  p('offen (manager_received) von gestern: Knopf', api.istErledigbar(zeile('a', GESTERN, 'manager_received')) === true);
  p('offen (pending_manager) von gestern: Knopf', api.istErledigbar(zeile('a', GESTERN, 'pending_manager')) === true);
  p('heute: kein Knopf', api.istErledigbar(zeile('a', HEUTE, 'manager_received')) === false);
  p('morgen: kein Knopf', api.istErledigbar(zeile('a', MORGEN, 'manager_received')) === false);
  p('von der Kasse bestätigt: kein Knopf', api.istErledigbar(zeile('a', GESTERN, 'handed_to_register')) === false);
  p('ohne Datum: kein Knopf', api.istErledigbar(zeile('a', null, 'manager_received')) === false);
}
// 1./2. Liste zeichnen, abfragen, abhaken
(async () => {
  {
    const { api, element } = managerLaden();
    api.zeichneListe([zeile('alt', GESTERN, 'manager_received'), zeile('neu', HEUTE, 'manager_received'), zeile('ok', GESTERN, 'handed_to_register')]);
    const html = element('ftListe').innerHTML;
    p('Liste: genau ein Knopf „Erledigt“, beim alten offenen Eintrag', (html.match(/data-ft-erledigt=/g) || []).length === 1 && html.includes('data-ft-erledigt="alt"'));
  }
  {
    const { api, element, aufrufe, abfragen } = managerLaden({ antworten: false });
    api.zeichneListe([zeile('alt', GESTERN, 'manager_received')]);
    await element('ftListe')._knoepfe.find((k) => k.attr === 'ft-erledigt').k._klick();
    p('Sicherheitsabfrage erscheint, mit Betrag und Hinweis „nichts gelöscht“', abfragen.length === 1 && /540,00/.test(abfragen[0]) && /nichts gelöscht/.test(abfragen[0]));
    p('ohne Ja passiert nichts', aufrufe.length === 0);
  }
  {
    const { api, element, aufrufe } = managerLaden({ antworten: true });
    api.zeichneListe([zeile('alt', GESTERN, 'manager_received')]);
    await element('ftListe')._knoepfe.find((k) => k.attr === 'ft-erledigt').k._klick();
    p('mit Ja: Status manager_closed für genau diesen Eintrag', aufrufe.length === 1 && aufrufe[0].id === 'alt' && aufrufe[0].status === 'manager_closed');
    p('Meldung bestätigt das Abhaken', /als erledigt abgehakt/.test(element('ftMeldung').textContent));
  }
  {
    const fehler = new Error('INVALID_STATUS');
    const { api, element } = managerLaden({ antworten: true, markAntwort: () => { throw fehler; } });
    api.zeichneListe([zeile('alt', GESTERN, 'manager_received')]);
    await element('ftListe')._knoepfe.find((k) => k.attr === 'ft-erledigt').k._klick();
    p('Server noch alt: verständliche Meldung statt Absturz', /noch nicht freigeschaltet/.test(element('ftMeldung').textContent));
  }

  // 3. Server-Funktion
  const fn = lies('supabase/functions/kc-finance-bridge/index.ts');
  const k = fn.replace(/\s+/g, '');
  p('Server: manager_closed nur für offene Einträge', k.includes(".in('status',['pending_manager','manager_received'])"));
  p('Server: nur Einträge VOR heute (deutsche Zeit)', k.includes(".lt('business_date',heute)") && k.includes("toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'})"));
  p('Server: Zeitpunkt und Person werden vermerkt', k.includes('manager_closed_at:newDate().toISOString(),manager_closed_by:String(a.user.id)'));
  p('Server: Rechte wie bisher (nur Admin)', /if\(action==='cash_transfer_mark'\)\{if\(!adminRole\(link\)\)returnjson\(\{error:'FORBIDDEN'\},403\);/.test(k));
  p('Server: bisherige Status unverändert erlaubt', k.includes("['manager_received','handed_to_register'].includes(status)"));
  p('Server: es wird nie gelöscht', !/kc_finance_cash_transfers'\)\.delete\(/.test(k));
  p('Server: nicht abhakbar ergibt klaren Fehler', k.includes("json({error:'TRANSFER_NOT_CLOSABLE'},409)"));

  // 4. Datenbank
  const mig = lies('supabase/migrations/20261205_kc_finance_transfer_erledigt.sql');
  const befehle = mig.split('\n').filter((z) => !z.trim().startsWith('--')).join('\n');
  p('Datenbank: nur zwei neue Spalten', /add column if not exists manager_closed_at timestamptz/.test(befehle) && /add column if not exists manager_closed_by text/.test(befehle));
  p('Datenbank: kein drop/delete/update', !/\b(drop|delete|update|truncate)\b/i.test(befehle));

  // 5. Folgen im Ablauf
  const intake = lies('pc-manager/kc-money-butler-cloud-intake.js').replace(/\s+/g, '');
  p('Weitergabe an Kassen fragt nur offene Status ab (abgehakte werden nicht erneut geschickt)', intake.includes("statuses:['pending_manager','manager_received']"));
  const liste = lies('pc-manager/kc-finance-uebergaben.js').replace(/\s+/g, '');
  p('Liste zeigt abgehakte nicht mehr', liste.includes("statuses:['pending_manager','manager_received','handed_to_register']"));
  p('Tagesstatistik zählt Übergaben unabhängig vom Status (Betrag bleibt)', /t\.summeAusgabe \+= Number\(e\.amount \|\| 0\);/.test(lies('money-butler/kc-tagesstatistik.js')));
  p('Kasse: Soll kommt aus der Kasse, nicht aus diesem Status', !/manager_closed/.test(lies('pos/app.js')));

  // 6. Gleichstand und Laden
  p('Schulungs-PC-Manager ist gleich', lies('pc-manager/kc-finance-uebergaben.js') === lies('schulung/pc-manager/kc-finance-uebergaben.js'));
  p('PC-Manager lädt die neue Fassung', lies('pc-manager/dev-quick-access.js').includes("kc-finance-uebergaben.js?build=1.3.0") && lies('pc-manager/index.html').includes('dev-quick-access.js?build=0.29.22'));
  p('Schulungs-PC-Manager lädt die neue Fassung', lies('schulung/pc-manager/dev-quick-access.js').includes("kc-finance-uebergaben.js?build=1.3.0"));

  console.log(rot ? `\n${rot} FEHLER` : '\nKC-FINANCE-UEBERGABE-ERLEDIGT: alle Pruefungen OK');
  process.exit(rot ? 1 : 0);
})();
