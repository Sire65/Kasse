// KC-KASSE-ABSCHLUSS-PRUEFUNG (12.12.2026, Anlass Markttag 11./12.12.2026):
//  • Kasse 1 wurde am 12.12. um 09:46 Uhr von zu Hause versehentlich abgeschlossen – nur Wechselgeld (739,50 €), kein Verkauf.
//  • Kasse 2 (Abschluss 11:01 Uhr, Markttag 11.12.): das Wechselgeld vom 12.12. früh landete im Abschluss vom Vortag.
//  • Kasse 1 am 11.12. um 22:31 Uhr: zwei leere Abschlüsse über 0 € (mehrfach gedrückt).
// Wunsch Hansi: „Plausibilitätsprüfung vor jedem Abschluss (am Tablet, im Fern-Abschluss und schon im PC-Manager vor dem
// Absenden). Bei Auffälligkeiten eine klare Meldung mit ‚Trotzdem abschließen‘ oder ‚Abbrechen‘.“
//
// Diese Datei PRÜFT nur und FRAGT nur. Den Abschluss macht weiterhin allein createClosing (app.js, KCLOSE1) – kein Parallel-Core.
// Geprüft wird der Abschluss-Stand (closingSnapshot) und der letzte Abschluss dieser Kasse:
//   kein_verkauf      – seit dem letzten Abschluss kein Verkauf, nur Wechselgeld/Nachfüllung
//   leer              – leerer Abschluss: kein Verkauf, kein Geld (0 €)
//   kurz_danach       – letzter Abschluss dieser Kasse vor weniger als 30 Minuten
//   wechselgeld_neuer_markttag – Wechselgeld/Nachfüllung von einem späteren Markttag als die Verkäufe; dann wird angeboten,
//                       nur bis zum Markttagwechsel abzuschließen (bisZeit). Der Rest bleibt für den nächsten Abschluss offen.
//   mehrere_markttage – Verkäufe aus mehr als einem Markttag in einem Abschluss
//   uhr_zurueck       – (1.1.0, r146, PRUEFUNG_FUENF M7) die Geräteuhr passt nicht zum letzten Abschluss (er liegt in der
//                       Zukunft oder ein älterer Abschluss endet später). Zuordnung dann nach Bonnummer/Kennung (closingSnapshot).
// Markttag = Kalendertag der Buchung (wie „Für welchen Markttag?“, kc-abschluss-markttag.js).
(function (global) {
  'use strict';
  const doc = global.document;
  const KURZ_MIN = 30;
  const geld = (n) => { try { return global.money(n); } catch (e) { return (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',') + ' €'; } };
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
  const tagVon = (zeit) => {
    const d = new Date(zeit); if (!zeit || Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const tagText = (tag) => { try { const [y, m, d] = tag.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }); } catch (e) { return tag; } };
  const uhr = (zeit) => { try { return new Date(zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  function kasse() {
    try { if (typeof state !== 'undefined' && state.master?.registerId) return state.master.registerId; } catch (e) { /* */ }
    return global.KCSyncConnection?.config?.registerId || null;
  }
  function letzterAbschluss() {
    try {
      const k = kasse();
      // r183: die Schulungskasse prüft gegen ihre eigenen Übungs-Abschlüsse, nicht gegen die echten
      return JSON.parse(localStorage.getItem(global.KC_SCHULUNG_FEST === true ? 'kc_closings_schulung' : 'kc_closings') || '[]').filter((c) => c && c.registerId === k)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null;
    } catch (e) { return null; }
  }

  // Alles mit Geldwirkung im Abschluss-Stand, mit Zeit: Verkäufe, Wechselgeld/Nachfüllung, Entnahmen, Trinkgeld.
  function posten(s) {
    const p = [];
    (s?.tx || []).forEach((t) => p.push({ art: 'verkauf', zeit: t.time }));
    (s?.movements || []).forEach((m) => p.push({ art: 'wechselgeld', zeit: m.importedAt || m.time, betrag: Number(m.total || 0) }));
    (s?.withdrawals || []).forEach((w) => p.push({ art: 'entnahme', zeit: w.time }));
    (s?.tips || []).forEach((t) => p.push({ art: 'trinkgeld', zeit: t.time }));
    return p.filter((x) => tagVon(x.zeit));
  }

  // Reine Prüfung, ohne Anzeige. jetzt nur für Tests.
  function pruefe(s, opts) {
    const o = opts || {};
    const jetzt = o.jetzt ? new Date(o.jetzt) : new Date();
    const prior = o.prior !== undefined ? o.prior : letzterAbschluss();
    const w = [];
    if (!s) return w;
    const tx = s.tx || [];
    // KC-GELDABLAGE-SCHADEN-BLEIBT-SICHTBAR (r183): nie ohne Rückfrage mit fehlenden Zahlen abschließen
    const schaden = o.schaden || (() => { try { return global.kcSchadenNamen?.() || []; } catch (e) { return []; } })();
    if (schaden.length) w.push({ code: 'daten_beschaedigt', text: `Gespeicherte Kassendaten waren beschädigt: ${schaden.join(', ')}. Diese Zahlen fehlen im Abschluss ganz oder teilweise, das Soll stimmt nicht. Bitte NICHT abschließen und den Kassenwart holen (Sicherung zurückspielen).` });
    if (!tx.length) {
      if (Number(s.cashIn) > 0) w.push({ code: 'kein_verkauf', text: `Seit dem letzten Abschluss gab es an dieser Kasse keinen Verkauf – nur Wechselgeld/Nachfüllung (${geld(s.cashIn)}). Ist das wirklich der Tagesabschluss?` });
      else if (!(Number(s.expectedCash) > 0) && !(Number(s.expectedCash) < 0)) w.push({ code: 'leer', text: 'Leerer Abschluss: kein Verkauf und kein Geld (0,00 €). Wurde vielleicht doppelt gedrückt?' });
    }
    if (prior?.createdAt) {
      const min = Math.floor((jetzt.getTime() - Date.parse(prior.createdAt)) / 60000);
      if (min >= 0 && min < KURZ_MIN) w.push({ code: 'kurz_danach', text: `Der letzte Abschluss dieser Kasse war erst vor ${min} ${min === 1 ? 'Minute' : 'Minuten'} (${uhr(prior.createdAt)} Uhr, Soll ${geld(prior.expectedCash)}).` });
    }
    // 1.1.0 (r146, M7): Uhrzeit-Konflikt sichtbar machen – nie stillschweigend
    if (s.uhrKonflikt) {
      const k = s.uhrKonflikt;
      const wann = (z) => { try { return new Date(z).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(z || ''); } };
      w.push({ code: 'uhr_zurueck', text: k.altInZukunft
        ? `Die Uhr dieses Geräts passt nicht zu älteren Abschlüssen (${wann(k.altGrenze)} Uhr liegt in der Zukunft). Verkäufe, die danach mit früherer Uhrzeit gebucht wurden, können fehlen – bitte Geräteuhr prüfen und den Betreiber informieren.`
        : `Die Uhr dieses Geräts passt nicht zum letzten Abschluss (${wann(k.letzterAbschluss)} Uhr, jetzt ${wann(k.jetzt)} Uhr) – sie war wohl verstellt. Die Verkäufe werden nach Bonnummer zugeordnet, keiner fällt heraus. Bitte Datum und Uhrzeit des Geräts prüfen.` });
    }
    const verkaufsTage = [...new Set(tx.map((t) => tagVon(t.time)).filter(Boolean))].sort();
    if (verkaufsTage.length > 1) w.push({ code: 'mehrere_markttage', text: `Die Verkäufe in diesem Abschluss stammen aus ${verkaufsTage.length} Markttagen (${verkaufsTage.map(tagText).join(', ')}).` });
    let bisZeit = null;
    if (verkaufsTage.length) {
      const verkaufsTag = verkaufsTage[verkaufsTage.length - 1];
      const spaeter = posten(s).filter((x) => x.art !== 'verkauf' && tagVon(x.zeit) > verkaufsTag).sort((a, b) => String(a.zeit).localeCompare(String(b.zeit)));
      const wg = spaeter.filter((x) => x.art === 'wechselgeld');
      if (wg.length) {
        const summe = wg.reduce((a, x) => a + x.betrag, 0), neuTag = tagVon(wg[0].zeit);
        // Nur bis zum Markttagwechsel: alles VOR dem ersten Posten des neuen Markttags. Möglich, solange danach kein Verkauf liegt.
        const erster = Date.parse(spaeter[0].zeit);
        const letzterVerkauf = Math.max(...tx.map((t) => Date.parse(t.time)).filter(Number.isFinite));
        if (Number.isFinite(erster) && erster > letzterVerkauf) bisZeit = new Date(erster - 1).toISOString();
        w.push({ code: 'wechselgeld_neuer_markttag', text: `Wechselgeld/Nachfüllung vom ${tagText(neuTag)} (${geld(summe)}) würde in den Abschluss für den Markttag ${tagText(verkaufsTag)} fallen. Dieses Geld gehört zum neuen Markttag.`, betrag: +summe.toFixed(2), bisZeit });
      }
    }
    return w;
  }

  // Fenster mit „Trotzdem abschließen“ / „Abbrechen“ (und ggf. „Nur bis zum Markttagwechsel“). Als <dialog> mit showModal,
  // damit es auch ÜBER dem offenen Tagesabschluss-Dialog liegt. Ergebnis: 'trotzdem' | 'bis_markttag' | 'abbrechen'.
  function frage(warnungen, s) {
    return new Promise((fertig) => {
      doc.getElementById('kcAbschlussPruefung')?.remove();
      const d = doc.createElement('dialog');
      d.id = 'kcAbschlussPruefung';
      d.setAttribute('aria-labelledby', 'kcAbschlussPruefungTitel');
      d.style.cssText = 'max-width:560px;width:calc(100% - 32px);border:0;border-radius:16px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif;';
      const bis = warnungen.find((x) => x.bisZeit);
      const name = (() => { try { return state.master.registerName || kasse(); } catch (e) { return kasse(); } })();
      d.innerHTML = `
        <div style="font-size:2.4rem;text-align:center;">⚠️</div>
        <h2 id="kcAbschlussPruefungTitel" style="margin:6px 0 4px;text-align:center;font-size:1.3rem;">Bitte prüfen, bevor abgeschlossen wird</h2>
        <p style="text-align:center;margin:0 0 12px;font-size:1.15rem;font-weight:800;color:#0b315d;">${esc(name)}</p>
        <ul style="margin:0 0 14px;padding-left:20px;line-height:1.4;">${warnungen.map((x) => `<li data-warnung="${esc(x.code)}" style="margin-bottom:6px;">${esc(x.text)}</li>`).join('')}</ul>
        <p style="margin:0 0 14px;color:#475467;">Soll dieses Abschlusses: <strong>${geld(s?.expectedCash)}</strong> · Bons: <strong>${(s?.tx || []).length}</strong></p>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${bis ? `<button type="button" data-wahl="bis_markttag" style="min-height:56px;border-radius:12px;border:0;background:#0b6b3a;color:#fff;font-weight:700;font-size:1.05rem;">📅 Nur bis zum Markttagwechsel abschließen<br><small style="font-weight:500;">Das Wechselgeld vom neuen Markttag bleibt für den nächsten Abschluss</small></button>` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" data-wahl="abbrechen" style="flex:1;min-height:56px;border-radius:12px;border:2px solid #0b315d;background:#fff;color:#0b315d;font-weight:700;font-size:1.05rem;">Abbrechen</button>
            <button type="button" data-wahl="trotzdem" style="flex:1;min-height:56px;border-radius:12px;border:2px solid #b42318;background:#fff4f2;color:#b42318;font-weight:700;font-size:1.05rem;">Trotzdem abschließen</button>
          </div>
        </div>`;
      doc.body.appendChild(d);
      let wahl = 'abbrechen';
      d.addEventListener('click', (e) => { const b = e.target.closest?.('button[data-wahl]'); if (!b) return; wahl = b.dataset.wahl; d.close(); });
      d.addEventListener('close', () => { d.remove(); fertig(wahl); });
      try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
    });
  }

  global.KCAbschlussPruefung = { pruefe, frage, KURZ_MIN, VERSION: '1.1.1' };
})(typeof window !== 'undefined' ? window : globalThis);
