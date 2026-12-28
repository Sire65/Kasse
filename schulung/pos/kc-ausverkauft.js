// KC Sync – Ausverkauft-Funktion. Ein Artikel kann während des laufenden Betriebs als
// ausverkauft markiert werden - blockiert dann JEDEN Verkaufsweg (direkter Klick, Pakete mit
// diesem Artikel als Zutat, Happy Hour, Favoriten, Suche), weil all diese Wege über dieselbe
// zentrale Funktion (addConfiguredProduct) laufen, die hier einmalig "umschlossen" wird - kein
// einziger Verkaufsweg musste dafür einzeln geändert werden.
//
// Verteilung an andere Kassen: über denselben schnellen "sofort senden"-Kanal wie eine Buchung,
// nicht über den langsameren Stammdaten-Weg. Auf der EIGENEN Kasse wirkt es sofort, bei den
// ANDEREN Kassen dauert es bis zu ihrem nächsten regulären Kontakt (ca. 15 Sekunden) - bewusst
// so gewählt, keine dauerhafte Verbindung nötig.
(function (global) {
  'use strict';
  // KC-AUSVERKAUFT-UEBUNG-GETRENNT (r184, vierzehnte Prüfung): „Ausverkauft“ in der Schulungskasse sperrte den Artikel im selben
  // Browser auch in der echten Kasse und ging an den Kassen-PC, also an alle Kassen. Die Schulungskasse führt jetzt eine eigene
  // Liste; in der Übung (auch Schulungstablet über ?schulung=1) wird nichts gemeldet und nichts abgeholt.
  // KC-TRAININGSKNOPF-GETRENNT (r185, fünfzehnte Prüfung): Der Trainingsknopf der echten Kasse war dabei vergessen – geübtes
  // „Ausverkauft“ sperrte echt und ging an alle Kassen. Jetzt gilt bei jeder Übung die Übungsliste. Der Trainingsknopf beginnt mit
  // einer Kopie des echten Standes; beim Ausschalten gilt sofort wieder der echte Stand (Ereignis kc-uebung-geaendert aus app.js).
  const LISTE_ECHT = 'kc_ausverkauft_v1', LISTE_UEBUNG = 'kc_ausverkauft_schulung_v1';
  const nurUebung = () => global.KC_SCHULUNG_FEST === true || global.KCSchulung?.stand?.()?.aktiv === true || global.kcUebungJetzt?.() === true;
  const lese = (schluessel) => { try { return new Set(JSON.parse(localStorage.getItem(schluessel) || '[]')); } catch (e) { return new Set(); } };
  // Vor app.js geladen: ob beim Start schon geübt wird, steht im gespeicherten Kassenstand.
  let uebt = nurUebung(); if (!uebt) { try { uebt = JSON.parse(localStorage.getItem('kc_master_v040') || '{}')?.trainingMode === true; } catch (e) { uebt = false; } }
  const URL_MELDEN = (global.KCSyncConnection?.buildUrl('/kc-sync-sold-out-melden')) || 'http://127.0.0.1:47391/kc-sync-sold-out-melden';
  const URL_ABRUFEN = (global.KCSyncConnection?.buildUrl('/kc-sync-sold-out-status')) || 'http://127.0.0.1:47391/kc-sync-sold-out-status';

  let ausverkauftIds = lese(uebt ? LISTE_UEBUNG : LISTE_ECHT), echteIds = uebt ? null : ausverkauftIds;

  // 24.09.2026 (Betreiber: "Bei Sperre Gluehwein muss noch Feuerzangenbowle hin, da die auch aus
  // Gluehwein besteht"): Artikel, die aus einem anderen Artikel gemacht werden. Ist die Grundlage
  // ausverkauft, ist der Artikel automatisch mit gesperrt - und wieder frei, wenn die Grundlage
  // wieder verfuegbar ist. Kombis laufen weiter ueber ihre componentIds (unten).
  const BESTEHT_AUS = { feuer: ['grot'] };

  function istAusverkauft(p) {
    if (!p) return false;
    if (ausverkauftIds.has(p.id)) return true;
    // r197 (KC-NUMMERNWECHSEL-UEBERALL): auch nach einer Nummernänderung von Artikel oder Grundlage.
    const heute = (id) => global.kcHeutigeNummer?.(id) ?? id;
    if (Object.entries(BESTEHT_AUS).some(([id, aus]) => heute(id) === p.id && aus.some((g) => ausverkauftIds.has(g) || ausverkauftIds.has(heute(g))))) return true;
    // Pakete: ausverkauft, wenn IRGENDEINE Zutat ausverkauft ist - man kann das Paket sonst
    // nicht mehr vollständig zusammenstellen.
    if (Array.isArray(p.componentIds)) return p.componentIds.some((id) => ausverkauftIds.has(id));
    return false;
  }

  // Nach jeder Änderung neu zeichnen: Kacheln, Reiter (Zähler „Favoriten“ zählt Ausverkauftes nicht mit) und die
  // Favoritenleiste der Zwei-Spalten-Ansicht - ausverkaufte Artikel verschwinden dort sofort bzw. kommen zurück.
  function neuZeichnen() {
    if (typeof global.renderCategories === 'function') { try { global.renderCategories(); } catch (e) { /* Reiter noch nicht da */ } }
    if (typeof global.renderProducts === 'function') global.renderProducts();
    if (typeof global.__kcRenderExpandedProducts === 'function') { try { global.__kcRenderExpandedProducts(); } catch (e) { /* Ansicht nicht aufgebaut */ } }
  }

  function speichern() {
    try { localStorage.setItem(uebt ? LISTE_UEBUNG : LISTE_ECHT, JSON.stringify([...ausverkauftIds])); } catch (e) { /* Speicher evtl. voll */ }
  }

  async function meldeAenderung(articleId, soldOut) {
    if (uebt || nurUebung()) return;   // uebt: gilt schon, bevor app.js geladen ist
    try {
      await fetch(URL_MELDEN, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ articleId, soldOut, registerId: global.KCSyncConnection?.config?.registerId || null }),
        signal: AbortSignal.timeout(3000),
      });
    } catch (e) { /* Companion gerade nicht erreichbar (z.B. Kasse läuft komplett autark ohne Netzwerk) - lokal ist es trotzdem schon gesetzt, nächster Sync gleicht ab sobald wieder verbunden */ }
  }

  async function setzeStatus(articleId, soldOut) {
    if (soldOut) ausverkauftIds.add(articleId); else ausverkauftIds.delete(articleId);
    speichern();
    neuZeichnen();
    await meldeAenderung(articleId, soldOut);
  }

  // Regelmäßig beim lokalen Companion nachfragen, was ANDERE Kassen inzwischen gemeldet haben.
  async function gleicheAb() {
    if (uebt || nurUebung()) return;   // uebt: gilt schon, bevor app.js geladen ist
    try {
      const antwort = await fetch(URL_ABRUFEN, { signal: AbortSignal.timeout(2000) });
      if (!antwort.ok) return;
      const daten = await antwort.json();
      if (uebt || nurUebung()) return;   // inzwischen wurde die Übung eingeschaltet
      const neueListe = new Set(daten.ausverkauft || []);
      const neuHinzugekommen = [...neueListe].filter((id) => !ausverkauftIds.has(id));
      const neuEntfernt = [...ausverkauftIds].filter((id) => !neueListe.has(id));
      const geaendert = neuHinzugekommen.length || neuEntfernt.length;
      ausverkauftIds = neueListe;
      speichern();
      if (geaendert) neuZeichnen();
      // Meldung in der Statuszeile - eine ANDERE Kasse (oder der Manager) hat hier etwas
      // geändert, das soll aktiv auffallen, nicht nur still im roten Kreuz sichtbar sein.
      if (typeof global.notify === 'function' && typeof global.productsForSale === 'function') {
        const alleArtikel = global.productsForSale();
        neuHinzugekommen.forEach((id) => {
          const p = alleArtikel.find((x) => x.id === id);
          if (p) global.notify('warning', `🚫 ${p.name} wurde ausverkauft gemeldet.`, 'ausverkauft-empfangen');
        });
        neuEntfernt.forEach((id) => {
          const p = alleArtikel.find((x) => x.id === id);
          if (p) global.notify('info', `✅ ${p.name} ist wieder verfügbar.`, 'ausverkauft-empfangen');
        });
      }
    } catch (e) { /* Companion gerade nicht erreichbar - beim nächsten Versuch erneut */ }
  }
  function wechsleUebung() {
    const jetzt = nurUebung(); if (jetzt === uebt) return;
    if (jetzt) { echteIds = ausverkauftIds; ausverkauftIds = new Set(echteIds); } else ausverkauftIds = echteIds || lese(LISTE_ECHT);
    uebt = jetzt; if (jetzt) speichern();
    neuZeichnen(); if (!jetzt) gleicheAb();
  }
  global.addEventListener('kc-uebung-geaendert', wechsleUebung);
  setInterval(gleicheAb, 15000);
  if (document.readyState !== 'loading') gleicheAb(); else document.addEventListener('DOMContentLoaded', gleicheAb);

  // addConfiguredProduct einmalig "umschließen" - EIN Ort blockiert JEDEN Verkaufsweg.
  function verdrahteSperre() {
    if (typeof global.addConfiguredProduct !== 'function' || global.addConfiguredProduct.__kcAusverkauftUmschlossen) {
      if (!global.addConfiguredProduct) setTimeout(verdrahteSperre, 200);
      return;
    }
    const original = global.addConfiguredProduct;
    const gesperrt = function (p, option) {
      if (istAusverkauft(p)) {
        if (typeof global.notify === 'function') global.notify('error', `${p.name} ist ausverkauft.`, 'ausverkauft');
        return;
      }
      return original(p, option);
    };
    gesperrt.__kcAusverkauftUmschlossen = true;
    global.addConfiguredProduct = gesperrt;
  }
  verdrahteSperre();

  // Rotes Kreuz auf ausverkauften Kacheln - läuft NACH jedem renderProducts() (Kacheln werden
  // dort komplett neu gezeichnet), daher hier ebenfalls "umschlossen" statt einmalig eingefügt.
  function verdrahteAnzeige() {
    if (typeof global.renderProducts !== 'function' || global.renderProducts.__kcAusverkauftUmschlossen) {
      if (!global.renderProducts) setTimeout(verdrahteAnzeige, 200);
      return;
    }
    const original = global.renderProducts;
    const mitMarkierung = function (...args) {
      const ergebnis = original.apply(this, args);
      document.querySelectorAll('.product-tile[data-id]').forEach((tile) => {
        const p = (global.productsForSale ? global.productsForSale() : []).find((x) => x.id === tile.dataset.id);
        const wrap = tile.closest('.product-tile-wrap');
        if (!wrap) return;
        wrap.classList.toggle('kc-ausverkauft-markiert', istAusverkauft(p));
        let marker = wrap.querySelector('.kc-ausverkauft-kreuz');
        if (istAusverkauft(p)) {
          if (!marker) { marker = document.createElement('span'); marker.className = 'kc-ausverkauft-kreuz';
            marker.innerHTML = '<span class="kc-ausverkauft-text">AUSVERKAUFT</span>';
            marker.setAttribute('aria-label', 'ausverkauft'); wrap.appendChild(marker); }
        } else if (marker) marker.remove();
      });
      return ergebnis;
    };
    mitMarkierung.__kcAusverkauftUmschlossen = true;
    global.renderProducts = mitMarkierung;
    // Einmal sofort nachzeichnen: die erste Zeichnung der Kacheln lief bereits, bevor diese
    // Umschliessung ueberhaupt greifen konnte (dieses Modul wird VOR app.js geladen). Ohne
    // diesen Aufruf fehlt das rote Kreuz nach jedem Neuladen/Neustart der Kasse, obwohl der
    // Artikel gesperrt ist - er sieht dann normal aus und laesst sich trotzdem nicht buchen.
    try { mitMarkierung(); } catch (e) { /* Kacheln noch nicht da - naechste Zeichnung holt es nach */ }
  }
  verdrahteAnzeige();

  // openProductInfo umschließen, um uns selbst zu merken, welcher Artikel gerade im Info-
  // Fenster offen ist - global.currentInfoProduct funktioniert NICHT (app.js deklariert es mit
  // "let", das hängt nicht an window, anders als die mit "function" deklarierten Funktionen).
  let geoeffneterArtikel = null;
  function verdrahteInfoOeffnen() {
    if (typeof global.openProductInfo !== 'function' || global.openProductInfo.__kcAusverkauftUmschlossen) {
      if (!global.openProductInfo) setTimeout(verdrahteInfoOeffnen, 200);
      return;
    }
    const original = global.openProductInfo;
    const mitMerken = function (id) {
      geoeffneterArtikel = (global.productsForSale ? global.productsForSale() : []).find((x) => x.id === id) || null;
      const ergebnis = original(id);
      const btn = document.getElementById('productInfoAusverkauftBtn');
      if (btn && geoeffneterArtikel) {
        btn.textContent = ausverkauftIds.has(geoeffneterArtikel.id) ? '✅ Wieder verfügbar machen' : '🚫 Als ausverkauft markieren';
      }
      return ergebnis;
    };
    mitMerken.__kcAusverkauftUmschlossen = true;
    global.openProductInfo = mitMerken;
  }
  verdrahteInfoOeffnen();

  // ---------------------------------------------------------------------------------------
  // Sammel-Sperre: "Mettwurst ist aus" soll nicht heissen, dass man jedes Mettwurst-Gericht
  // einzeln in jeder Warengruppe suchen muss. Beim Markieren wird deshalb ein Fenster gezeigt,
  // das alle passenden Artikel schon angehakt auflistet - bestaetigen genuegt.
  //
  // Bewusst OHNE Zutaten-Stammdaten (Entscheidung des Betreibers): gesucht wird im Artikel-
  // NAMEN. Der Vorgabe-Suchbegriff ist immer der VOLLE Artikelname, damit "Gluehwein rot"
  // eben nur den roten trifft und nicht auch den weissen. Wer breiter sperren will, tippt
  // oben auf ein einzelnes Wort ("Mettwurst", "Kartoffeln") - dann erweitert sich die Liste.
  // Weil vor dem Bestaetigen sichtbar dasteht, was gesperrt wird, muss die Namenssuche nicht
  // perfekt sein: was nicht passt, wird abgehakt.
  // ---------------------------------------------------------------------------------------

  const STOPPWOERTER = new Set(['mit', 'und', 'ohne', 'der', 'die', 'das', 'ein', 'eine', 'vom', 'von', 'zum', 'aus', 'auf', 'fuer', 'für']);

  // 25.09.2026 (Betreiber: "Feuerzangenbowle wird nur aus rotem Glühwein hergestellt - wenn
  // roter Glühwein ausverkauft, dann auch Feuerzangenbowle sperren bzw. fragen oder anklicken"):
  // gezielte, feste Verknüpfung zusätzlich zur normalen Namens-Wortsuche - "Feuerzangenbowle"
  // enthält weder "Glühwein" noch "rot" im Namen und würde sonst nie vorgeschlagen. Bewusst nur
  // diese eine Verknüpfung (Betreiber: "nur Feuerzangenbowle dazu"), nicht allgemein gehalten.
  const ZUSATZ_VERKNUEPFUNGEN = { grot: ['feuer'] };

  function verkaufsartikel() {
    // Pakete bleiben aussen vor: sie sperren sich automatisch ueber ihre Bestandteile.
    return (global.productsForSale ? global.productsForSale() : []).filter((p) => p && !Array.isArray(p.componentIds));
  }

  function suchWoerter(name) {
    const teile = String(name || '').split(/[^0-9A-Za-zÄÖÜäöüß]+/).filter(Boolean);
    const einzeln = [];
    teile.forEach((wort) => {
      if (wort.length < 4) return;
      if (STOPPWOERTER.has(wort.toLowerCase())) return;
      if (!einzeln.some((x) => x.toLowerCase() === wort.toLowerCase())) einzeln.push(wort);
    });
    // Voller Name zuerst (Vorgabe), danach die Einzelwoerter als breitere Alternativen.
    const voll = String(name || '').trim();
    return [voll, ...einzeln.filter((w) => w.toLowerCase() !== voll.toLowerCase())];
  }

  function treffer(begriff, nurBereitsGesperrte) {
    const b = String(begriff || '').trim().toLowerCase();
    if (!b) return [];
    return verkaufsartikel().filter((p) => {
      if (!String(p.name || '').toLowerCase().includes(b)) return false;
      return nurBereitsGesperrte ? ausverkauftIds.has(p.id) : !ausverkauftIds.has(p.id);
    });
  }

  async function setzeStatusMehrere(ids, soldOut) {
    ids.forEach((id) => { if (soldOut) ausverkauftIds.add(id); else ausverkauftIds.delete(id); });
    speichern();
    neuZeichnen();
    // Jede Aenderung einzeln melden - die andere Kasse und der Manager sehen dadurch genau,
    // welcher Artikel betroffen ist (und nicht nur "irgendwas hat sich geaendert").
    for (const id of ids) await meldeAenderung(id, soldOut);
  }

  function sammelFensterAufbauen() {
    let dlg = document.getElementById('kcAusverkauftSammelDialog');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'kcAusverkauftSammelDialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-card kc-sammel-karte">
        <h2 id="kcSammelTitel">Als ausverkauft markieren</h2>
        <p class="kc-sammel-hinweis" id="kcSammelHinweis"></p>
        <div class="kc-sammel-woerter" id="kcSammelWoerter"></div>
        <div class="kc-sammel-liste" id="kcSammelListe"></div>
        <p class="kc-sammel-zaehler" id="kcSammelZaehler"></p>
        <div class="dialog-actions">
          <button type="button" id="kcSammelAbbrechen">Abbrechen</button>
          <button type="button" id="kcSammelBestaetigen" class="primary">Bestätigen</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    return dlg;
  }

  function zeigeSammelFenster(artikel, freigeben) {
    const dlg = sammelFensterAufbauen();
    const woerter = suchWoerter(artikel.name);
    let gewaehltesWort = woerter[0];
    let angehakt = new Set();

    const titel = dlg.querySelector('#kcSammelTitel');
    const hinweis = dlg.querySelector('#kcSammelHinweis');
    const wortLeiste = dlg.querySelector('#kcSammelWoerter');
    const liste = dlg.querySelector('#kcSammelListe');
    const zaehler = dlg.querySelector('#kcSammelZaehler');
    const okBtn = dlg.querySelector('#kcSammelBestaetigen');

    titel.textContent = freigeben ? 'Wieder verfügbar machen' : 'Als ausverkauft markieren';
    hinweis.textContent = freigeben
      ? 'Diese Artikel werden wieder zum Verkauf freigegeben. Was nicht freigegeben werden soll, abhaken.'
      : 'Diese Artikel werden gesperrt und können danach nirgends mehr verkauft werden – auch nicht in Paketen, Favoriten oder zur Happy Hour. Was nicht gesperrt werden soll, abhaken.';

    function zeichneListe() {
      const gefunden = treffer(gewaehltesWort, freigeben);
      // Der ausloesende Artikel ist immer dabei, auch wenn die Namenssuche ihn nicht faende.
      if (!gefunden.some((p) => p.id === artikel.id)) gefunden.unshift(artikel);
      // Feste Zusatz-Verknuepfung (siehe ZUSATZ_VERKNUEPFUNGEN oben) - unabhaengig von der
      // Namenssuche, genau wie beim ausloesenden Artikel selbst.
      // 1.0.8 (zwanzigste Prüfung): auch nach einer Nummernänderung im PC-Manager.
      const heute = (id) => global.kcHeutigeNummer?.(id) ?? id;
      Object.entries(ZUSATZ_VERKNUEPFUNGEN).filter(([id]) => heute(id) === artikel.id).flatMap(([, ids]) => ids.map(heute)).forEach((verknuepfteId) => {
        if (gefunden.some((p) => p.id === verknuepfteId)) return;
        const p = verkaufsartikel().find((x) => x.id === verknuepfteId);
        if (p) gefunden.push(p);
      });
      angehakt = new Set(gefunden.map((p) => p.id));
      liste.innerHTML = gefunden.map((p) => `
        <label class="kc-sammel-zeile">
          <input type="checkbox" data-artikel-id="${(globalThis.escapeHtml||String)(p.id)}" checked>
          <span>${(globalThis.escapeHtml||String)(p.name)}</span>
        </label>`).join('') || '<p class="kc-sammel-leer">Kein passender Artikel gefunden.</p>';
      liste.querySelectorAll('input[data-artikel-id]').forEach((box) => {
        box.addEventListener('change', () => {
          if (box.checked) angehakt.add(box.dataset.artikelId); else angehakt.delete(box.dataset.artikelId);
          aktualisiereZaehler();
        });
      });
      aktualisiereZaehler();
    }

    function aktualisiereZaehler() {
      const n = angehakt.size;
      zaehler.textContent = freigeben
        ? `${n} ${n === 1 ? 'Artikel wird' : 'Artikel werden'} wieder freigegeben.`
        : `${n} ${n === 1 ? 'Artikel wird' : 'Artikel werden'} gesperrt.`;
      okBtn.disabled = n === 0;
      okBtn.textContent = freigeben ? `Alle freigeben (${n})` : `Alle sperren (${n})`;
    }

    wortLeiste.innerHTML = '<span class="kc-sammel-frage">Wonach suchen?</span>' + woerter.map((wort, i) => `
      <button type="button" class="kc-sammel-wort${i === 0 ? ' aktiv' : ''}" data-wort="${wort.replace(/"/g, '&quot;')}">${wort}</button>`).join('');
    wortLeiste.querySelectorAll('.kc-sammel-wort').forEach((btn) => {
      btn.addEventListener('click', () => {
        gewaehltesWort = btn.dataset.wort;
        wortLeiste.querySelectorAll('.kc-sammel-wort').forEach((x) => x.classList.toggle('aktiv', x === btn));
        zeichneListe();
      });
    });

    zeichneListe();

    return new Promise((fertig) => {
      const abbrechen = () => { dlg.close(); fertig(null); };
      const bestaetigen = () => { const ids = [...angehakt]; dlg.close(); fertig(ids); };
      dlg.querySelector('#kcSammelAbbrechen').onclick = abbrechen;
      okBtn.onclick = bestaetigen;
      dlg.oncancel = abbrechen;
      dlg.showModal();
    });
  }
  global.KCAusverkauftSammel = { suchWoerter, treffer, zeigeSammelFenster, setzeStatusMehrere,
                                 istAusverkauft, aktuelleListe: () => [...ausverkauftIds] };

  // Schalter im Info-Fenster verdrahten.
  function verdrahteInfoSchalter() {
    const btn = document.getElementById('productInfoAusverkauftBtn');
    if (!btn) { setTimeout(verdrahteInfoSchalter, 300); return; }
    btn.addEventListener('click', async () => {
      const p = geoeffneterArtikel;
      if (!p) return;
      const bereitsAusverkauft = ausverkauftIds.has(p.id);
      document.getElementById('productInfoDialog')?.close();
      // Sammel-Fenster statt einfacher Rueckfrage: zeigt vor dem Bestaetigen genau, welche
      // Artikel betroffen sind, und laesst breiter suchen (z.B. alles mit "Mettwurst").
      const ids = await zeigeSammelFenster(p, bereitsAusverkauft);
      if (!ids || !ids.length) return;
      await setzeStatusMehrere(ids, !bereitsAusverkauft);
      if (typeof global.notify === 'function') {
        global.notify(bereitsAusverkauft ? 'info' : 'warning',
          bereitsAusverkauft
            ? `✅ ${ids.length} ${ids.length === 1 ? 'Artikel' : 'Artikel'} wieder freigegeben.`
            : `🚫 ${ids.length} ${ids.length === 1 ? 'Artikel' : 'Artikel'} als ausverkauft gesperrt.`,
          'ausverkauft-sammel');
      }
    });
  }
  verdrahteInfoSchalter();
})(window);
