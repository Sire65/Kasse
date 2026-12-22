/* KC Sonderbuchungen - Auswertung "ohne Umsatz" im PC-Manager (23.09.2026)
   Betreiber: "Im PC-Manager muss eine Anzeige sein, was alles auf Helfer gebucht wurde - also
   Auswertung wie Spenden, Trinkgeld, Personal usw."
   Zeigt unter "Auswertungen" alles, was bewusst NICHT als Umsatz zaehlt: Helfer-Verpflegung je
   Gruppe, Personalverbrauch je Bediener (Pseudonym), Trinkgeld nach Herkunft, Spenden, auf Konto
   Gebuchtes und die Leihglaeser (Pfand, das bei Personal/Helfer nicht berechnet wurde).
   Folgt denselben Filtern wie die Auswertung (Kasse, Datum von/bis, Bediener). Liest nur - aendert
   keine Daten. */
(function (global) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const geld = (n) => { try { return money(n); } catch (e) { return (Number(n) || 0).toFixed(2) + ' €'; } };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TIP_HERKUNFT = {
    'manual': 'Trinkgeld-Taste', 'manual-direct': 'Direkt eingetippt', 'aufrunden': 'Aufrunden',
    'stimmt-so': 'Stimmt so', 'wechselgeld-behalten': 'Wechselgeld behalten', 'pfand-behalten': 'Pfand behalten'
  };

  /* KC-MANAGER-TRINKGELD-STORNO-TEXT (r139, D10): stornierte Trinkgelder kommen als „aufrunden-storno“ usw.; übersetzt wurde nur
     „pfand-behalten…“. Jetzt jede Herkunft mit dem Zusatz „(Storno)“. Nur Anzeige. */
  function herkunft(source) {
    const q = String(source || 'manual'), storno = /-storno$/.test(q), basis = storno ? q.replace(/-storno$/, '') : q;
    const text = TIP_HERKUNFT[basis] || (basis.startsWith('pfand-behalten') ? TIP_HERKUNFT['pfand-behalten'] : basis);
    return storno ? `${text} (Storno)` : text;
  }

  function filter() {
    return {
      rid: ($('rRegister') || {}).value || '',
      von: ($('rFrom') || {}).value || '',
      bis: ($('rTo') || {}).value || '',
      bediener: (($('rOperator') || {}).value || '').trim().toLowerCase()
    };
  }
  // 1.0.2 (KC-TAGESGRENZE): deutscher Kalendertag statt UTC-Tag (Sales-Import-Core 0.5.4).
  const tagVon = (t) => (window.KCSalesImportCore && window.KCSalesImportCore.tag) ? window.KCSalesImportCore.tag(t) : String(t || '').slice(0, 10);
  function passt(f, x) {
    const tag = tagVon(x.time);
    return !x.training && (!f.rid || x.registerId === f.rid) && (!f.von || tag >= f.von) && (!f.bis || tag <= f.bis)
      && (!f.bediener || String(x.operator || '').toLowerCase().includes(f.bediener));
  }
  const alleVorgaenge = () => { try { return Array.isArray(sales) ? sales : []; } catch (e) { return []; } };
  const alleTipps = () => { try { return Array.isArray(managerTips) ? managerTips : []; } catch (e) { return []; } };
  const alleEntnahmen = () => { try { return Array.isArray(cashWithdrawals) ? cashWithdrawals : []; } catch (e) { return []; } };
  /* KC-MANAGER-STORNO-URSPRUNG (18.12.2026): Ein Gegenbon (Storno) zaehlt bei seinem Ursprung mit Minus - vorher stand ein
     stornierter Kontobon doppelt da (40 statt 0 EUR) und ein stornierter Personalbon blieb stehen. */
  const istStorno = (t) => t.type === 'reversal';
  const artVon = (t) => (istStorno(t) ? t.originalType : t.type);
  const wert = (t) => (istStorno(t) ? -1 : 1) * Math.abs(Number(t.total ?? t.due ?? 0));
  /* 1.0.5 (r142, G7): Stück, Leihgläser und Vorgänge mit Vorzeichen - der Gegenbon hat Menge −n, vorher zählte er 0 (Math.max) und
     ein stornierter Personal-/Helferbon blieb mit Stück, Leihglas und Vorgang stehen. Der Storno trägt die Gruppe des Originals. */
  const stueck = (t) => (t.items || []).reduce((n, i) => n + Number(i.qty || 0), 0);
  const leih = (t) => (t.items || []).reduce((n, i) => n + Number(i.qty || 0) * Number(i.leih || 0), 0);
  const anzahl = (l) => l.reduce((n, t) => n + (istStorno(t) ? -1 : 1), 0);
  const originalVon = (t) => (istStorno(t) ? alleVorgaenge().find((o) => o.transactionId === t.originalTransactionId) || {} : {});
  const gruppeVon = (t) => t.helperGroup || originalVon(t).helperGroup || 'ohne Gruppe';
  /* 1.0.6 (r142, Nachprüfung G): ein Personal-Storno zählt bei der Person des Originals - sonst stand der Verzehr bei Anna (+1)
     und der Storno bei Ben, der storniert hat (−1), statt beides bei Anna. */
  const personVon = (t) => (istStorno(t) ? originalVon(t).operator : '') || t.operator || 'Team';

  function gruppiere(liste, schluessel) {
    const m = new Map();
    liste.forEach((t) => {
      const k = schluessel(t);
      const g = m.get(k) || { name: k, vorgaenge: 0, stueck: 0, wert: 0, leih: 0, artikel: {} };
      g.vorgaenge += istStorno(t) ? -1 : 1; g.stueck += stueck(t); g.wert += wert(t); g.leih += leih(t);
      (t.items || []).forEach((i) => { g.artikel[i.name] = (g.artikel[i.name] || 0) + Number(i.qty || 0); });
      m.set(k, g);
    });
    return [...m.values()].sort((a, b) => b.wert - a.wert);
  }
  const top = (artikel) => Object.entries(artikel).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, q]) => `${q}× ${esc(n)}`).join(', ');

  function daten() {
    const f = filter();
    const tx = alleVorgaenge().filter((t) => passt(f, t));
    const helfer = tx.filter((t) => artVon(t) === 'helfer');
    const personal = tx.filter((t) => artVon(t) === 'personal');
    const spenden = tx.filter((t) => String(t.method || '') === 'pfand-spende');
    const konto = tx.filter((t) => artVon(t) !== 'personal' && artVon(t) !== 'helfer' && String(t.method || '') === 'account-charge');
    const tipps = alleTipps().filter((t) => passt(f, t));
    const entnahmenPersonal = alleEntnahmen().filter((w) => passt(f, w) && /personal/i.test(String(w.reason || '')));
    const summe = (l, fn) => l.reduce((s, x) => s + fn(x), 0);
    return {
      helfer, personal, spenden, konto, tipps, entnahmenPersonal,
      helferWert: summe(helfer, wert), personalWert: summe(personal, wert),
      spendenWert: summe(spenden, wert), kontoWert: summe(konto, wert),
      tippWert: summe(tipps, (t) => Number(t.amount || 0)),
      entnahmenWert: summe(entnahmenPersonal, (w) => Number(w.amount || 0)),
      leihglaeser: summe(helfer, leih) + summe(personal, leih)
    };
  }

  function zeichnen() {
    const ziel = $('kcSonderbuchungen'); if (!ziel) return;
    const d = daten();
    const kachel = (titel, betrag, zusatz, art) => `<article class="kc-sonder-kachel ${art}"><span>${titel}</span><strong>${betrag}</strong><small>${zusatz}</small></article>`;
    const vorg = (n) => `${n} ${n === 1 ? 'Vorgang' : 'Vorgänge'}`;
    const helferZeilen = gruppiere(d.helfer, gruppeVon);
    const personalZeilen = gruppiere(d.personal, personVon);
    const tippZeilen = (() => {
      const m = {};
      d.tipps.forEach((t) => {
        const k = herkunft(t.source);
        m[k] = m[k] || { anzahl: 0, betrag: 0 }; m[k].anzahl++; m[k].betrag += Number(t.amount || 0);
      });
      return Object.entries(m).sort((a, b) => b[1].betrag - a[1].betrag);
    })();
    const tabelle = (kopf, zeilen, leer) => `<table class="kc-sonder-tabelle"><thead><tr>${kopf.map((k) => `<th>${k}</th>`).join('')}</tr></thead><tbody>${zeilen.length ? zeilen.join('') : `<tr><td colspan="${kopf.length}" class="kc-sonder-leer">${leer}</td></tr>`}</tbody></table>`;

    ziel.innerHTML = `
      <div class="kc-sonder-kopf"><h2>Ohne Umsatz gebucht</h2><p>Helfer, Personal, Trinkgeld, Spenden und Konto – zählt nicht als Verkauf. Folgt den Filtern oben.</p></div>
      <div class="kc-sonder-kacheln">
        ${kachel('🤝 Helfer-Verpflegung', geld(d.helferWert), vorg(anzahl(d.helfer)), 'helfer')}
        ${kachel('👥 Personalverbrauch', geld(d.personalWert), vorg(anzahl(d.personal)), 'personal')}
        ${kachel('💝 Trinkgeld', geld(d.tippWert), vorg(d.tipps.length), 'trinkgeld')}
        ${kachel('♥ Spenden', geld(d.spendenWert), vorg(d.spenden.length), 'spende')}
        ${kachel('📄 Auf Konto', geld(d.kontoWert), vorg(anzahl(d.konto)), 'konto')}
        ${kachel('🍷 Leihgläser', `${d.leihglaeser} Stk.`, 'Personal + Helfer, ohne Pfand', 'leih')}
      </div>
      <div class="kc-sonder-raster">
        <section class="kc-sonder-block"><h3>🤝 Helfer je Gruppe</h3>
          ${tabelle(['Gruppe', 'Vorgänge', 'Artikel', 'Wert', 'Meist gebucht'], helferZeilen.map((g) => `<tr><td><b>${esc(g.name)}</b></td><td>${g.vorgaenge}</td><td>${g.stueck}</td><td class="betrag">${geld(g.wert)}</td><td class="klein">${top(g.artikel)}</td></tr>`), 'Noch nichts auf Helfer gebucht.')}
        </section>
        <section class="kc-sonder-block"><h3>👥 Personal je Bediener</h3>
          ${tabelle(['Bediener', 'Vorgänge', 'Artikel', 'Wert', 'Meist gebucht'], personalZeilen.map((g) => `<tr><td><b>${esc(g.name)}</b></td><td>${g.vorgaenge}</td><td>${g.stueck}</td><td class="betrag">${geld(g.wert)}</td><td class="klein">${top(g.artikel)}</td></tr>`), 'Noch kein Personalverbrauch.')}
          ${d.entnahmenPersonal.length ? `<p class="kc-sonder-hinweis">Dazu bar aus der Kasse entnommen für Essen/Getränke Personal: <b>${geld(d.entnahmenWert)}</b> (${vorg(d.entnahmenPersonal.length)})</p>` : ''}
        </section>
        <section class="kc-sonder-block"><h3>💝 Trinkgeld nach Herkunft</h3>
          ${tabelle(['Herkunft', 'Anzahl', 'Betrag'], tippZeilen.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.anzahl}</td><td class="betrag">${geld(v.betrag)}</td></tr>`), 'Noch kein Trinkgeld.')}
          ${d.spenden.length ? `<p class="kc-sonder-hinweis">Spenden (Pfand als Spende): <b>${geld(d.spendenWert)}</b> (${vorg(d.spenden.length)})</p>` : ''}
        </section>
      </div>`;
  }

  /* Einzelliste in der Auswertungstabelle (Datentyp "Helfer-Buchungen einzeln" / "Personal-Buchungen einzeln").
     Gibt true zurueck, wenn der Datentyp hier behandelt wurde. */
  function tabelle(typ, body) {
    if (typ !== 'helfer' && typ !== 'personal') return false;
    const f = filter();
    const rows = alleVorgaenge().filter((t) => passt(f, t) && artVon(t) === typ);
    const zeilen = [];
    /* 1.0.7 (KC-F-N13, 22.12.2026, Prüfung fünf): Die Einzelliste ordnete einen Storno der Gruppe/Person zu, die storniert hat (nicht der
       des Originals wie die Übersicht seit 1.0.5/1.0.6), und rechnete Preis × Menge statt des gebuchten Betrags (Rabatt, Pfand-Anteil).
       Jetzt dieselben Regeln wie die Übersicht: gruppeVon/personVon und die Bonzeilen des Import-Kerns (Betrag je Zeile, Summe = Bon). */
    const zeilenVon = (t) => {
      const core = window.KCSalesImportCore;
      if (core && core.bonZeilen) return core.bonZeilen(t).filter((r) => !r.virtuell);
      return (t.items || []).map((i) => ({ ...i, betrag: Number.isFinite(Number(i.lineTotal)) ? Number(i.lineTotal) : Number(i.price || 0) * Number(i.qty || 0) }));
    };
    rows.forEach((t) => zeilenVon(t).forEach((i) => {
      const wer = typ === 'helfer' ? gruppeVon(t) : personVon(t);
      zeilen.push(`<tr><td>${esc(t.registerName || t.registerId)}</td><td>${esc(tagVon(t.time))}</td><td>${esc(t.bon || '')}</td><td>${istStorno(t) ? 'Storno · ' : ''}${esc(wer)} · ${esc(i.name)}${i.leih ? ' · Leihglas' : ''}</td><td>${Number(i.qty || 0)}</td><td>${geld(Number(i.betrag ?? (Number(i.price || 0) * Number(i.qty || 0))))}</td></tr>`);
    }));
    body.innerHTML = zeilen.join('') || `<tr><td colspan="6">Keine ${typ === 'helfer' ? 'Helfer' : 'Personal'}-Buchungen im gewählten Zeitraum.</td></tr>`;
    return true;
  }

  // 1.0.4 (r140, E8): herkunft() auch für die Trinkgeld-Einzelliste und den CSV-/Excel-Export (statt „aufrunden-storno“).
  global.KCSonderbuchungen = { VERSION: '1.0.7', zeichnen, tabelle, daten, herkunft, gruppiere, gruppeVon, personVon, anzahl };
  document.addEventListener('DOMContentLoaded', () => { try { zeichnen(); } catch (e) { /* app.js noch nicht bereit */ } });
})(window);
