// KC-MB-TAGESSTATISTIK (30.11.2026): Tagesstatistik aus der Datenbank - alle Geräte zusammen.
//
// ZWECK (Wunsch Kassenwart): Pro Geschäftstag auf einen Blick sehen
//   - was ausgegeben wurde (Anfangsbestand und Nachfüllung, mit Stückelung),
//   - was gezählt wurde (Abend- und Nachzählung, mit Stückelung),
//   - den Tagesabschluss mit Soll, Ist und Differenz.
// Die vorhandene Statistik (Abschnitt 5) kennt nur den Verlauf DIESES Geräts bzw. den Manager-
// Dienst am selben PC. Diese Ansicht holt die Daten aus Supabase und zeigt damit alle Geräte.
//
// DATENQUELLE: vorhandene Edge Function kc-finance-bridge, Aktion market_protocol_list (liest die
// Tabellen kc_finance_cash_transfers, kc_finance_cash_counts und kc_finance_closing_reports für
// einen Datumsbereich). Es wird nichts geschrieben. Kein neuer Server-Weg, kein Parallel-Core.
//
// SICHTBAR nur für die Rollen Admin und Kassenwart (Money-Butler-Rolle admin/manager). Die
// Vertretung (operator) sieht den Abschnitt nicht. Der Server prüft die Rolle zusätzlich selbst.
//
// REGEL 11: Fehlt der Tagesabschluss oder antwortet der Server nicht, steht das ausdrücklich da -
// nie eine leere Zeile, die wie "alles in Ordnung" aussieht.
(function (global) {
  'use strict';

  const ROLLEN_MIT_ZUGRIFF = ['admin', 'manager'];
  const TAGE_STANDARD = 14;

  const geld = (v) => Number(v || 0).toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const tagText = (tag) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tag || ''))) return 'ohne Datum';
    const [j, m, t] = tag.split('-').map(Number);
    return new Date(j, m - 1, t).toLocaleDateString('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric'});
  };
  const zeitText = (iso) => {
    const d = new Date(iso || '');
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('de-DE', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
  };
  function isoTag(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function hatZugriff(current) {
    return !!current && ROLLEN_MIT_ZUGRIFF.includes(String(current.role || ''));
  }

  // --- Stückelung lesbar machen ---------------------------------------------------------
  function wertName(wert) {
    const w = Number(wert);
    return w >= 1 ? `${w.toLocaleString('de-DE')} €` : `${Math.round(w * 100)} ct`;
  }
  // Liefert [{wert, stueck, rollen}] absteigend nach Wert. Lose Stücke und Rollen getrennt,
  // wie in der bestehenden Statistik - gekauft wird in Rollen.
  function stueckelung(p) {
    if (!p || typeof p !== 'object') return [];
    const zeilen = new Map();
    const lose = p.looseBreakdown && Object.keys(p.looseBreakdown).length ? p.looseBreakdown : (p.coinRolls ? {} : (p.breakdown || {}));
    for (const [wert, eintrag] of Object.entries(lose || {})) {
      const anzahl = Number(eintrag?.count ?? eintrag ?? 0);
      if (anzahl > 0) zeilen.set(Number(wert), {wert: Number(wert), stueck: anzahl, rollen: 0});
    }
    for (const [wert, eintrag] of Object.entries(p.coinRolls || {})) {
      const rollen = Number(eintrag?.rolls ?? 0);
      if (rollen > 0) {
        const z = zeilen.get(Number(wert)) || {wert: Number(wert), stueck: 0, rollen: 0};
        z.rollen += rollen;
        zeilen.set(Number(wert), z);
      }
    }
    return [...zeilen.values()].sort((a, b) => b.wert - a.wert);
  }
  function stueckelungText(p) {
    const z = stueckelung(p);
    if (!z.length) return '';
    return z.map((x) => [
      x.stueck ? `${x.stueck}× ${wertName(x.wert)}` : '',
      x.rollen ? `${x.rollen} ${x.rollen === 1 ? 'Rolle' : 'Rollen'} ${wertName(x.wert)}` : '',
    ].filter(Boolean).join(' + ')).join(' · ');
  }

  // --- Auswertung: Ereignisse aus market_protocol_list nach Geschäftstag ordnen ----------------
  // Reine Funktion (ohne DOM, ohne Netz) - damit sie im Test direkt geprüft werden kann.
  function kasseName(registerId, p) {
    if (p && p.scope === 'combined') return `Geldkassette (${(p.registers || []).join(' + ') || 'beide Kassen'})`;
    if (p && (p.scope === 'split' || p.scope === 'shared')) return 'Geldkassette (aufgeteilt)';
    if (registerId === 'KASSETTE') return 'Geldkassette';
    return String(registerId || 'unbekannte Kasse');
  }

  function auswerten(events) {
    const tage = new Map();
    const tag = (datum) => {
      const key = /^\d{4}-\d{2}-\d{2}/.test(String(datum || '')) ? String(datum).slice(0, 10) : '';
      if (!tage.has(key)) tage.set(key, {tag: key, ausgaben: [], zaehlungen: [], abschluesse: [], summeAusgabe: 0});
      return tage.get(key);
    };
    for (const e of Array.isArray(events) ? events : []) {
      if (!e || typeof e !== 'object') continue;
      if (e.kind === 'transfer') {
        const p = e.payload?.cashPayload || {};
        const art = p.type || e.payload?.transferType || '';
        const t = tag(e.businessDate || p.effectiveDate || e.payload?.effectiveDate);
        t.ausgaben.push({
          id: e.id, art, artText: art === 'opening' ? 'Anfangsbestand' : art === 'topup' ? 'Nachfüllung' : 'Übergabe',
          kasse: kasseName(e.registerId, p), betrag: Number(e.amount || 0), zeit: e.time,
          stueckelung: stueckelung(p), stueckelungText: stueckelungText(p), status: e.status || '',
        });
        t.summeAusgabe += Number(e.amount || 0);
      } else if (e.kind === 'count') {
        const p = e.payload || {};
        const spaet = (e.countKind || p.countKind) === 'late';
        tag(e.businessDate || p.effectiveDate).zaehlungen.push({
          id: e.id, artText: spaet ? 'Nachzählung' : 'Abendzählung', spaet,
          kasse: kasseName(e.registerId, p), betrag: Number(e.amount || 0), zeit: e.time,
          stueckelung: stueckelung(p), stueckelungText: stueckelungText(p), status: e.status || '',
        });
      } else if (e.kind === 'closing') {
        const p = e.payload || {};
        tag(e.businessDate).abschluesse.push({
          id: e.id, registerId: String(e.registerId || ''), kasse: kasseName(e.registerId, p), zeit: e.time,
          soll: Number(e.expectedCash), ist: Number(e.actualCash), differenz: Number(e.difference),
          importiert: !!e.importedAt,
          // KC-KASSE-ABSCHLUSS-IRRTUM (12.12.2026): vom PC-Manager mitgeliefert – Übertrag aus Irrtum-Abschluss bzw. Irrtum-Kennzeichnung
          uebertrag: Number(p.uebertragAusIrrtum) > 0 ? Number(p.uebertragAusIrrtum) : 0,
          sollKasse: Number.isFinite(Number(p.sollKasse)) ? Number(p.sollKasse) : null,
          irrtum: p.irrtum && typeof p.irrtum === 'object' ? { umfang: String(p.irrtum.umfang || ''), betrag: Number(p.irrtum.betrag || 0), name: String(p.irrtum.name || ''), grund: String(p.irrtum.grund || '') } : null,
        });
      }
    }
    // Je Kasse und Tag zählt der NEUESTE Abschluss (eine spätere Nachzählung ersetzt die frühere,
    // genau wie im PC-Manager). Ältere bleiben gezählt, damit sichtbar ist, dass neu gezählt wurde.
    for (const t of tage.values()) {
      const neueste = new Map();
      for (const a of t.abschluesse) {
        const alt = neueste.get(a.registerId);
        if (!alt || String(a.zeit || '') > String(alt.zeit || '')) neueste.set(a.registerId, a);
      }
      const ersetzt = t.abschluesse.length - neueste.size;
      t.abschluesse = [...neueste.values()].sort((a, b) => a.kasse.localeCompare(b.kasse));
      t.abschluesseErsetzt = ersetzt;
      const gueltig = t.abschluesse.filter((a) => Number.isFinite(a.soll) && Number.isFinite(a.ist) && Number.isFinite(a.differenz));
      t.summe = gueltig.length ? {
        soll: gueltig.reduce((s, a) => s + a.soll, 0),
        ist: gueltig.reduce((s, a) => s + a.ist, 0),
        differenz: gueltig.reduce((s, a) => s + a.differenz, 0),
      } : null;
      t.ausgaben.sort((a, b) => String(a.zeit || '').localeCompare(String(b.zeit || '')));
      t.zaehlungen.sort((a, b) => String(a.zeit || '').localeCompare(String(b.zeit || '')));
      // Tagesstatus: nur "abgeschlossen", wenn ein Abschluss mit Soll/Ist da ist. Sonst offen bzw.
      // unvollständig - nie stillschweigend OK (Regel 11).
      t.status = t.summe ? 'abgeschlossen' : (t.zaehlungen.length ? 'gezaehlt-ohne-abschluss' : 'offen');
    }
    // Neueste Tage oben.
    return [...tage.values()].sort((a, b) => String(b.tag).localeCompare(String(a.tag)));
  }

  // --- Darstellung ----------------------------------------------------------------------
  function diffKlasse(d) {
    if (!Number.isFinite(d)) return 'mbts-unbekannt';
    if (Math.abs(d) < 0.005) return 'mbts-ok';
    return d < 0 ? 'mbts-minus' : 'mbts-plus';
  }
  function diffText(d) {
    if (!Number.isFinite(d)) return 'unbekannt';
    if (Math.abs(d) < 0.005) return '± 0,00 € (stimmt)';
    return (d > 0 ? '+' : '') + geld(d);
  }
  function vorgangListe(liste, leerText) {
    if (!liste.length) return `<p class="mbts-leer">${esc(leerText)}</p>`;
    return `<ul class="mbts-liste">${liste.map((x) => `
      <li><div class="mbts-zeile"><span><b>${esc(x.artText)}</b> · ${esc(x.kasse)}</span><strong>${esc(geld(x.betrag))}</strong></div>
        <div class="mbts-detail">${x.stueckelungText ? esc(x.stueckelungText) : '<i>Stückelung nicht übermittelt</i>'}${x.zeit ? ` · ${esc(zeitText(x.zeit))}` : ''}</div></li>`).join('')}</ul>`;
  }
  function abschlussTabelle(t) {
    if (!t.abschluesse.length) {
      return `<p class="mbts-warnung">${t.zaehlungen.length
        ? 'Gezählt, aber noch kein Tagesabschluss mit Soll/Ist in der Datenbank. Der PC-Manager meldet ihn, sobald Kassenabschluss und Zählung zusammenpassen.'
        : 'Kein Tagesabschluss in der Datenbank.'}</p>`;
    }
    return `<table class="mbts-tabelle"><thead><tr><th>Kasse</th><th>Soll</th><th>Ist</th><th>Differenz</th></tr></thead><tbody>
      ${t.abschluesse.map((a) => `<tr${a.irrtum ? ' class="mbts-irrtum" style="background:#fff4f2;"' : ''}><td>${esc(a.kasse)}${a.irrtum ? `<br><small style="color:#b42318;font-weight:700;">⚠ Irrtum gekennzeichnet${a.irrtum.umfang === 'teil' ? ` (Teil ${esc(geld(a.irrtum.betrag))} → nächster Abschluss)` : ''} · ${esc(a.irrtum.name)}: ${esc(a.irrtum.grund)}</small>` : ''}</td><td>${esc(geld(a.soll))}${a.uebertrag ? `<br><small class="mbts-uebertrag" style="color:#0b6b3a;font-weight:700;">inkl. Übertrag +${esc(geld(a.uebertrag))} aus Irrtum-Abschluss</small>` : ''}</td><td>${esc(geld(a.ist))}</td>
        <td class="${diffKlasse(a.differenz)}">${esc(diffText(a.differenz))}</td></tr>`).join('')}
      ${t.summe && t.abschluesse.length > 1 ? `<tr class="mbts-summe"><td>Gesamt</td><td>${esc(geld(t.summe.soll))}</td><td>${esc(geld(t.summe.ist))}</td>
        <td class="${diffKlasse(t.summe.differenz)}">${esc(diffText(t.summe.differenz))}</td></tr>` : ''}
      </tbody></table>${t.abschluesseErsetzt ? `<p class="mbts-hinweis">${t.abschluesseErsetzt} ältere${t.abschluesseErsetzt === 1 ? 'r Abschluss wurde' : ' Abschlüsse wurden'} durch eine spätere Zählung ersetzt.</p>` : ''}`;
  }
  function kopfStatus(t) {
    if (t.status === 'abgeschlossen') {
      return `<span class="mbts-badge ${diffKlasse(t.summe.differenz)}">Differenz ${esc(diffText(t.summe.differenz))}</span>`;
    }
    if (t.status === 'gezaehlt-ohne-abschluss') return '<span class="mbts-badge mbts-unbekannt">gezählt, Abschluss fehlt</span>';
    return '<span class="mbts-badge mbts-unbekannt">kein Abschluss</span>';
  }
  function zeichne(ziel, tage, info) {
    if (!ziel) return;
    if (!tage.length) {
      ziel.innerHTML = `<p class="mbts-leer">Für diesen Zeitraum liegen in der Datenbank keine Ausgaben, Zählungen oder Abschlüsse vor.</p>${quelleText(info)}`;
      return;
    }
    ziel.innerHTML = tage.map((t, i) => `
      <details class="mbts-tag"${i === 0 ? ' open' : ''}>
        <summary><span class="mbts-datum">${esc(tagText(t.tag))}</span>
          <span class="mbts-kurz">Ausgegeben ${esc(geld(t.summeAusgabe))} · ${t.zaehlungen.length} ${t.zaehlungen.length === 1 ? 'Zählung' : 'Zählungen'}</span>
          ${kopfStatus(t)}</summary>
        <div class="mbts-inhalt">
          <h4>Ausgegeben</h4>${vorgangListe(t.ausgaben, 'Keine Ausgabe an diesem Tag.')}
          <h4>Gezählt</h4>${vorgangListe(t.zaehlungen, 'Keine Zählung an diesem Tag.')}
          <h4>Tagesabschluss</h4>${abschlussTabelle(t)}
        </div>
      </details>`).join('') + quelleText(info);
  }
  function quelleText(info) {
    return `<p class="mbts-quelle">Stand aus der Datenbank – alle Geräte zusammen${info?.geladenUm ? `, geladen ${esc(zeitText(info.geladenUm))}` : ''}.</p>`;
  }
  function fehlerText(err) {
    const code = String(err?.message || err || '');
    if (/FORBIDDEN|\b403\b/.test(code)) return 'Der Server hat den Abruf abgelehnt: Ihr Konto ist für das Lesen der Tagesdaten noch nicht freigeschaltet.';
    if (/UNAUTHORIZED|\b401\b/.test(code)) return 'Die Anmeldung ist abgelaufen. Bitte neu anmelden.';
    return 'Die Datenbank ist gerade nicht erreichbar. Es werden keine Zahlen angezeigt, damit nichts Veraltetes als aktuell erscheint.';
  }

  // --- Laden ---------------------------------------------------------------------------------
  async function laden(von, bis) {
    const auth = global.KCMoneyButlerAuth;
    if (typeof global.KCCommunicationClient !== 'function' || !auth?.getAccessToken) throw new Error('KC Communication Client fehlt');
    const client = new global.KCCommunicationClient({
      sourceProgram: 'kc-money-butler', getAccessToken: () => auth.getAccessToken(), defaultTestOnly: false,
    });
    const orgId = auth.getCurrent?.()?.link?.org_id || null;
    const daten = await client._request('kc-finance-bridge', {action: 'market_protocol_list', from: von || null, to: bis || null, limit: 3000, orgId});
    if (!daten || daten.ok !== true || !Array.isArray(daten.events)) throw new Error(daten?.error || 'Antwort ohne Daten');
    return daten.events.filter((e) => e && e.kind !== 'flow');
  }

  // --- Einbau in die Seite -------------------------------------------------------------------
  let laeuft = false;
  async function aktualisieren() {
    const ziel = document.getElementById('mbTagesStatistik');
    const status = document.getElementById('mbTsStatus');
    if (!ziel || laeuft) return;
    if (!hatZugriff(global.KCMoneyButlerAuth?.getCurrent?.())) {
      ziel.innerHTML = '<p class="mbts-warnung">Nur für Kassenwart und Admin.</p>';
      return;
    }
    laeuft = true;
    if (status) status.textContent = 'Wird aus der Datenbank geladen …';
    try {
      const events = await laden(document.getElementById('mbTsVon')?.value, document.getElementById('mbTsBis')?.value);
      zeichne(ziel, auswerten(events), {geladenUm: new Date().toISOString()});
      if (status) status.textContent = '';
    } catch (err) {
      // Alte Zahlen ausdrücklich entfernen: lieber nichts als veraltete Zahlen ohne Markierung.
      ziel.innerHTML = `<p class="mbts-warnung">${esc(fehlerText(err))}</p>`;
      if (status) status.textContent = '';
    } finally {
      laeuft = false;
    }
  }
  function sichtbarkeit(current) {
    const abschnitt = document.querySelector('[data-money-section="tagesstatistik"]');
    if (!abschnitt) return;
    const darf = hatZugriff(current);
    abschnitt.hidden = !darf;
    const ziel = document.getElementById('mbTagesStatistik');
    if (!darf) {
      if (ziel) ziel.innerHTML = '';
      return;
    }
    // War der Abschnitt vom letzten Mal noch aufgeklappt, gleich frisch laden.
    const offen = abschnitt.querySelector('.section-lock')?.getAttribute('aria-expanded') === 'true';
    if (offen) aktualisieren();
  }
  function init() {
    const von = document.getElementById('mbTsVon'), bis = document.getElementById('mbTsBis');
    if (!von || !bis) return;
    const heute = new Date(), start = new Date();
    start.setDate(start.getDate() - (TAGE_STANDARD - 1));
    if (!von.value) von.value = isoTag(start);
    if (!bis.value) bis.value = isoTag(heute);
    document.getElementById('mbTsAktualisieren')?.addEventListener('click', aktualisieren);
    [von, bis].forEach((n) => n.addEventListener('change', aktualisieren));
    // Erst beim Aufklappen laden - vorher wäre es unnötiger Datenverkehr.
    document.querySelector('[data-money-section="tagesstatistik"] .section-lock')
      ?.addEventListener('click', () => setTimeout(() => {
        const offen = document.querySelector('[data-money-section="tagesstatistik"] .section-lock')?.getAttribute('aria-expanded') === 'true';
        if (offen) aktualisieren();
      }, 120));
    sichtbarkeit(global.KCMoneyButlerAuth?.getCurrent?.());
    global.addEventListener('kc-money-butler-auth-changed', (e) => sichtbarkeit(e.detail));
    global.KCMoneyButlerAuth?.ready?.then?.((access) => sichtbarkeit(access));
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
    else init();
  }

  global.KCMoneyButlerTagesstatistik = {auswerten, laden, stueckelung, stueckelungText, hatZugriff, fehlerText, zeichne, aktualisieren, ROLLEN_MIT_ZUGRIFF};
})(typeof window !== 'undefined' ? window : globalThis);
