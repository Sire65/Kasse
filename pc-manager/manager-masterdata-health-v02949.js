(function (global) {
  'use strict';
  const VERSION = '0.29.49';
  const $ = id => document.getElementById(id);
  function fillLabels() {
    const select = $('labelArticle'), list = global.articles || [];
    if (!select) return;
    const selected = select.value;
    select.innerHTML = list.map((article,index) => `<option value="${index}">${String(article.name||article.id||`Artikel ${index+1}`).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</option>`).join('');
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
    select.disabled = !list.length; global.renderLabelPreview?.();
  }
  function colorPreview() {
    const input = $('gColor'), form = $('groupForm'); if (!input || !form) return;
    let card = form.querySelector('.kc-group-color-preview');
    if (!card) { card=document.createElement('div');card.className='kc-group-color-preview wide';card.innerHTML='<span></span><strong>Warengruppenfarbe</strong><button type="button">Farbe übernehmen</button>';input.closest('label')?.after(card);card.querySelector('button').onclick=()=>$('groupToolbar')?.querySelector('[data-cmd="save"]')?.click(); }
    const paint = () => { const color=input.value||'#173765',name=$('gName')?.value||'Warengruppe';card.style.setProperty('--group-live-color',color);card.querySelector('strong').textContent=name;const id=$('gId')?.value;document.querySelectorAll('#groupBody tr').forEach(row=>{if(row.cells[0]?.textContent===id)row.querySelector('td:nth-child(4) span')?.style.setProperty('background',color)}); };
    input.addEventListener('input',paint); $('gName')?.addEventListener('input',paint); paint();
  }
  // KC-MANAGER-IMPORT-SICHER (18.12.2026): Der Import ersetzte die ganze Liste ohne Pruefung und ohne Rueckfrage - eine leere
  // oder falsche Datei loeschte alle Artikel. Jetzt: 1. Datei pruefen (nichts wird angefasst, solange etwas nicht stimmt),
  // 2. Rueckfrage mit Zahlen und den Eintraegen, die wegfallen, 3. bisherige Liste vorher als Datei sichern, 4. ersetzen.
  function pruefeImport(kind, data) {
    const artikel = kind !== 'group', was = artikel ? 'Artikel' : 'Warengruppen';
    if (!Array.isArray(data)) throw Error('Erwartet wird eine JSON-Liste.');
    if (!data.length) throw Error(`Die Datei enthält keine ${was}. Die vorhandenen ${was} bleiben unverändert.`);
    const nummern = new Set();
    data.forEach((eintrag, index) => {
      if (!eintrag || typeof eintrag !== 'object' || Array.isArray(eintrag)) throw Error(`Eintrag ${index + 1} ist kein gültiger Datensatz.`);
      const nummer = String(eintrag.id ?? '').trim(), name = String(eintrag.name ?? '').trim();
      if (!nummer || !name) throw Error(`Eintrag ${index + 1}: Nummer oder Bezeichnung fehlt.`);
      if (nummern.has(nummer)) throw Error(`Die Nummer „${nummer}“ kommt doppelt vor.`);
      nummern.add(nummer);
      const hatPreis = eintrag.price !== undefined && eintrag.price !== null && eintrag.price !== '' && Number.isFinite(Number(eintrag.price));
      if (artikel && !hatPreis) throw Error(`„${name}“: Preis fehlt oder ist keine Zahl. Ist das eine Artikel-Datei?`);
      if (!artikel && (hatPreis || 'category' in eintrag)) throw Error(`„${name}“ sieht nach einem Artikel aus. Bitte die Warengruppen-Datei wählen.`);
    });
    const saeubern = artikel ? global.cleanArticle : global.cleanGroup;
    return typeof saeubern === 'function' ? data.map((eintrag, index) => saeubern(eintrag, index)) : data;
  }
  function importFile(kind) {
    const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;document.body.append(input);
    input.onchange=async()=>{try{
      const artikel=kind!=='group',was=artikel?'Artikel':'Warengruppen',target=artikel?global.articles:global.groups;
      const data=pruefeImport(kind,JSON.parse(await input.files[0].text()));
      const neu=new Set(data.map(eintrag=>String(eintrag.id))),weg=target.filter(eintrag=>!neu.has(String(eintrag.id)));
      const wegText=weg.length?`\n\n${weg.length} bisherige ${was} stehen NICHT in der Datei und fallen weg:\n${weg.slice(0,10).map(eintrag=>`· ${eintrag.name||eintrag.id}`).join('\n')}${weg.length>10?`\n… und ${weg.length-10} weitere`:''}`:'\n\nAlle bisherigen Nummern stehen auch in der Datei.';
      const sicherung=`${artikel?'Artikel':'Warengruppen'}_vor_Import_${new Date().toISOString().slice(0,19).replace(/[T:]/g,'-')}.json`;
      if(!global.confirm(`${data.length} ${was} aus der Datei ersetzen die bisherigen ${target.length} ${was}.${wegText}\n\nDie bisherige Liste wird vorher als Datei „${sicherung}“ gespeichert.\n\nJetzt ersetzen?`)){alert('Import abgebrochen – nichts wurde geändert.');return}
      if(target.length&&typeof global.download==='function')global.download(sicherung,JSON.stringify(target,null,2));
      target.splice(0,target.length,...data);
      // r178 (Prüfung 9): „fallen weg“ galt nur bis zum Neuladen – der Abgleich mit dem Katalog brachte sie zurück.
      global.kcmGeloeschtAbgleichen?.(artikel?'article':'group',data,weg);global.saveAll?.();
      if(artikel){global.renderArticles?.();fillLabels()}else{global.renderGroups?.();global.fillCategories?.();colorPreview()}
      alert(`${data.length} ${was} übernommen.`)}catch(error){alert(`Import nicht möglich: ${error.message}`)}finally{input.remove()}};input.click();
  }
  function bindToolbar() {
    document.addEventListener('click',event=>{const command=event.target.closest('#groupToolbar [data-cmd="import"],#articleToolbar [data-cmd="import"]');if(command){event.preventDefault();event.stopImmediatePropagation();importFile(command.closest('#groupToolbar')?'group':'article');return}if(event.target.closest('#groupToolbar [data-cmd="new"]'))setTimeout(()=>{$('gColor').value='#173765';$('gSort').value=10;colorPreview()},0);if(event.target.closest('#groupToolbar [data-cmd="save"],#articleToolbar [data-cmd="save"],#articleToolbar [data-cmd="delete"]'))setTimeout(fillLabels,0)},true);
  }
  function audit() {
    const expected={groupToolbar:['new','save','delete','import','export','print'],articleToolbar:['new','save','delete','image','import','export','print']};
    const missing=[];Object.entries(expected).forEach(([id,commands])=>commands.forEach(command=>{if(!document.querySelector(`#${id} [data-cmd="${command}"]`))missing.push(`${id}:${command}`)}));
    global.KCMasterdataButtonAudit={version:VERSION,status:missing.length?'BLOCKED':'PASS',missing};return global.KCMasterdataButtonAudit;
  }
  function init() { colorPreview(); fillLabels(); bindToolbar(); audit(); document.querySelector('[data-view="labels"]')?.addEventListener('click',()=>setTimeout(fillLabels,0)); }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',()=>setTimeout(init,250)):setTimeout(init,50);
  global.KCManagerMasterdataHealth=Object.freeze({version:VERSION,fillLabels,audit});global.KCReleaseManifest?.register?.('managerMasterdataHealth',VERSION);
})(window);
