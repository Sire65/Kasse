/* KC PC-Manager · Nummernänderung eines Artikels überall nachziehen                                   Build 1.0.0
 * KC-NUMMERNWECHSEL-UEBERALL (r197, 28.12.2026). Der PC-Manager selbst zieht beim Speichern um (kcmArtikelnummerUmziehen, app.js)
 * und merkt sich alt -> neu (kcm_artikelnummer_alias_v1). Dieses Modul erledigt den Rest, sobald es geht, und merkt sich Offenes
 * (kcm_nummernwechsel_offen_v1) – auch über Neustart und fehlende Verbindung hinweg:
 *   lieferant, ausgabe: Zeilen in der Vereinsdatenbank wechseln auf die neue Nummer (braucht die Supabase-Anmeldung).
 *   ausverkauft:        Eine Sperre „Ausverkauft“ gilt sofort auch unter der neuen Nummer; die alte Sperre fällt erst weg, wenn die
 *                       Kassen die neuen Stammdaten haben – sonst wäre der Artikel dazwischen verkäuflich.
 * Kombis, Angebote und Favoriten der Kassen ziehen dort um: Die Zuordnung reist mit den Stammdaten (fuerKassen).
 * Preisetiketten der Club-App werden bei jedem Senden als Ganzes ersetzt, da bleibt nichts zurück.
 * Alte Verkäufe und der Finanzamt-Export werden nie geändert. */
(function (global) {
  'use strict';
  const ALIAS = 'kcm_artikelnummer_alias_v1', OFFEN = 'kcm_nummernwechsel_offen_v1', ORG = 'KC_WERNE', DIENST = 'http://127.0.0.1:47392';
  const NACH_SENDEN_MS = 3 * 60000;   // Kassen holen die Stammdaten jede Minute
  const SCHULUNG = /\/schulung\//.test(global.location?.pathname || '');
  const TABELLEN = { lieferant: ['kc_manager_article_supplier_links', 'article_code', 'Lieferanten-Zuordnung'], ausgabe: ['kc_manager_recipe_serving_materials', 'product_code', 'Ausgabegefäße'] };
  const lies = (k, leer) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? leer; } catch (e) { return leer; } };
  const offen = () => { const l = lies(OFFEN, []); return Array.isArray(l) ? l : []; };
  const speichern = (l) => { if (l.length) localStorage.setItem(OFFEN, JSON.stringify(l)); else localStorage.removeItem(OFFEN); };
  const vergeben = (id) => (Array.isArray(global.articles) ? global.articles : []).some((a) => a && String(a.id) === String(id));
  const meldung = (text, art) => { try { global.kcmMeldung?.(text, art); } catch (e) { /* nur Anzeige */ } };

  // Heutige Nummer zu einer früheren. Trägt inzwischen ein anderer Artikel die alte Nummer, bleibt sie, wie sie ist.
  function heutigeNummer(id) { const m = lies(ALIAS, {}), neu = m && Object.prototype.hasOwnProperty.call(m, id) ? m[id] : null; return neu && !vergeben(id) ? String(neu) : id; }
  function fuerKassen() { const m = lies(ALIAS, {}); return Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([alt, neu]) => !vergeben(alt) && vergeben(neu)).slice(-200)); }

  function gemeldet(alt, neu) {
    if (SCHULUNG) return;
    // Noch nicht erledigt und erneut geändert (A -> B -> C): alles, was auf B zielt, zielt jetzt auf C.
    const l = offen().map((x) => (x.neu === alt ? { ...x, neu } : x)).filter((x) => x.alt !== x.neu);
    ['lieferant', 'ausgabe', 'ausverkauft'].forEach((was) => { if (!l.some((x) => x.was === was && x.alt === alt)) l.push({ was, alt, neu, seit: new Date().toISOString() }); });
    speichern(l); setTimeout(abarbeiten, 5000);   // erst speichern die Module ihren eigenen Stand
  }

  async function datenbank(x) {
    const [tabelle, feld, name] = TABELLEN[x.was], sb = global.KCSupabase;
    if (!sb?.istAngemeldet?.() || !navigator.onLine) return false;
    if (vergeben(x.alt)) { meldung(`Nummernänderung ${x.alt} → ${x.neu}: Die alte Nummer gehört inzwischen einem anderen Artikel. ${name} in der Vereinsdatenbank wurden nicht umgezogen – bitte beide Artikel prüfen.`, 'warning'); return true; }
    const pfad = (nr) => `${tabelle}?org_id=eq.${ORG}&${feld}=eq.${encodeURIComponent(nr)}`, zeilen = async (nr) => { const r = await sb.rufeTabelleAuf(`${pfad(nr)}&select=${feld}`); if (!Array.isArray(r)) throw new Error('keine Antwort'); return r.length; };
    if (!await zeilen(x.alt)) return true;
    // Unter der neuen Nummer steht schon der heutige Stand: dann ist die alte Zeile überholt. Sonst wandert sie.
    if (await zeilen(x.neu)) await sb.rufeTabelleAuf(pfad(x.alt), 'DELETE'); else await sb.rufeTabelleAuf(pfad(x.alt), 'PATCH', { [feld]: x.neu });
    if (await zeilen(x.alt)) meldung(`Nummernänderung ${x.alt} → ${x.neu}: ${name} sind in der Vereinsdatenbank unter der alten Nummer fest eingetragen und blieben dort stehen.`, 'warning');
    return true;
  }
  async function setzen(articleId, soldOut) {
    const r = await fetch(`${DIENST}/sold-out-status/setzen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ articleId, soldOut }), signal: AbortSignal.timeout(4000) });
    return r.ok;
  }
  async function ausverkauft(x) {
    if (x.ab) return Date.now() >= x.ab ? (vergeben(x.alt) ? true : setzen(x.alt, false)) : false;
    if (x.uebernommen) return false;   // wartet auf „Stammdaten gesendet“
    const r = await fetch(`${DIENST}/sold-out-status-alle`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return false;
    const d = await r.json(), liste = (Array.isArray(d) ? d : d.artikel || d.ausverkauft || []).map((z) => String(z?.article_id ?? z?.articleId ?? z));
    if (!liste.includes(x.alt)) return true;
    if (await setzen(x.neu, true)) aendern(x, { uebernommen: true });
    return false;
  }
  const gleich = (a, b) => a.was === b.was && a.alt === b.alt && a.neu === b.neu;
  const aendern = (x, mehr) => speichern(offen().map((y) => (gleich(x, y) ? { ...y, ...mehr } : y)));
  let laeuft = false;
  async function abarbeiten() {
    if (laeuft || SCHULUNG || !offen().length) return;
    laeuft = true;
    try {
      for (const x of offen()) {
        let fertig = false;
        try { fertig = await (x.was === 'ausverkauft' ? ausverkauft(x) : datenbank(x)); } catch (e) { console.warn('Nummernwechsel', x.was, e.message); }
        if (fertig) speichern(offen().filter((y) => !gleich(x, y)));
      }
    } finally { laeuft = false; }
  }
  // Die Kassen bekommen die neue Nummer mit den Stammdaten: danach darf die alte Sperre weg.
  function gesendet() { speichern(offen().map((x) => (x.was === 'ausverkauft' && x.uebernommen && !x.ab ? { ...x, ab: Date.now() + NACH_SENDEN_MS } : x))); }
  document.addEventListener('kc:stammdaten-gesendet', gesendet);
  global.addEventListener('online', abarbeiten);
  if (!SCHULUNG) setInterval(abarbeiten, 60000);

  global.KCNummernwechsel = Object.freeze({ version: '1.0.0', heutigeNummer, fuerKassen, gemeldet, abarbeiten, offen, OFFEN });
})(window);
