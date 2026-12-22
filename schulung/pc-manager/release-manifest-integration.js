(function (global) {
  'use strict';
  function registerRuntime() {
    const release = global.KCReleaseManifest; if (!release) return null;
    const components = {
      manager:global.KCManagerAppVersion, tvPresentation:global.KCTVPresentationVersion,
      unifiedEditor:global.KCUnifiedEditor?.version, editorWorkflow:global.KCTVEditorWorkflow?.version,
      displayMatrix:global.FrameworkDisplayMatrixModule?.version, displayMatrixAdapter:global.KCTVDisplayMatrixAdapter?.version,
      tvRepair60Consolidation:global.KCTVRepair60Consolidation?.version,
      mobileJobActivationFix:global.KCMobileJobActivationFix?.version,
      editorShell:global.KCTVEditorShell?.version, selectionCore:global.KCSelectionCore?.version,
      propertyCore:global.KCPropertyCore?.version, smartLayoutCore:global.KCSmartLayoutCore?.version,
      autoContrast:global.KCAutoContrast?.version, presentationTuv:global.KCPresentationTUV?.VERSION,
      runtimeStability:global.KCRuntimeStability?.version, professionalGuard:global.KCPresentationProfessional?.VERSION,
      posUIProfileCore:global.KCPOSUIProfileCore?.version, posUIProfileManager:global.KCPOSUIProfileManager?.version,
      tvSlideNumbers:global.KCTVSlideNumbers?.version, tvObjectLibrary:global.KCTVObjectLibrary?.version,
      tvDrawTextbox:global.KCTVDrawTextbox?.version, tvDrawTicker:global.KCTVDrawTicker?.version,
      tvCustomTextEditor:global.KCTVCustomTextEditor?.version, posCatalogRegistry:global.KCPOSCatalogRegistry?.version,
      managerSelectHealth:global.KCManagerSelectHealth?.version, managerMasterdataHealth:global.KCManagerMasterdataHealth?.version,
      tvSharedRenderer:global.KCTVSharedRenderer?.version, eventProgramExchange:global.KCEventProgramExchangeCore?.version,
      eventProgramStudioCatalog:global.KCEventProgramExchangeCore?'1.0.0':null, eventProgramTuvRules:global.KCEventProgramExchangeCore?'1.0.0':null,
      tvManagerStability:global.KCTVManagerStability?.version, tvTextInputPerformance:global.KCTVTextInputPerformance?.version,
      tvObjectContextMenu:global.KCTVObjectContextMenu?.version, contextInspectorCore:global.KCContextInspectorCore?.version, kcObjectStudio:global.KCObjectStudio?.version,
      tvContentObjectCore:global.KCTVContentObjectCore?.version,
      werneProgramArchive:global.KCWerneProgramArchive?.version, programImportCore:global.KCProgramImportCore?.version,
      navigationCore:global.NavigationCore?.version, managerNavigationAdapter:global.KCManagerNavigationAdapter?.version,
      managerNavigationExtras:global.KCManagerNavigationExtras?.version,
      christmasPresentationTemplate:global.KC_WEIHNACHTSMARKT_PRESENTATION?.VERSION,
      timeClockCore:global.KCTimeClockCore?.version,
      timeClockManager:global.KCTimeClockManager?.version,
      timeClockDutyRosterAdapter:global.KCTimeClockDutyRosterAdapter?.version,
      recipeCalculationCore:global.KCRecipeCalculationCore?.VERSION,
      recipeManager:global.KCRecipeManager?.version,
      recipeStudioCatalog:global.KCRecipeCalculationCore?'1.0.0':null,
      recipeTuvRules:global.KCRecipeCalculationCore?'1.0.0':null,
      tableCore:global.TableCore?.version,
      managerTableCore:global.KCManagerTableCore?.version,
      tvEditorRuntimeRepair:global.KCTVEditorRuntimeRepair?.version,
      managerMessageCore:global.KCManagerMessages?.version,
      tvRenderConsolidation:global.KCTVRenderConsolidation?.version,
      salesInventoryAnalysisCore:global.KCSalesInventoryAnalysisCore?.VERSION,
      managerSalesInventoryDashboard:global.KCManagerSalesInventoryDashboard?.version,
      salesImportCore:global.KCSalesImportCore?.VERSION,
      managerImportProgress:global.KCManagerImportProgress?.VERSION
    };
    Object.entries(components).forEach(([id,version])=>release.register(id,version));
    return release.validate();
  }
  function standNummer(build){const m=String(build||'').match(/-r(\d+)-/);return m?Number(m[1]):null}
  function standAngabe(manifest){
    const s=manifest?.stand;if(!s||!Number.isFinite(Number(s.nummer))||!/^\d{4}-\d{2}-\d{2}$/.test(String(s.datum||'')))return null;
    const basis=(String(s.kasseBuild||'').match(/^(\d[\d.]*)-r/)||[])[1],[j,m,t]=String(s.datum).split('-'),datumText=`${t}.${m}.${j}`;
    return{nummer:Number(s.nummer),kasseBuild:String(s.kasseBuild||''),datum:s.datum,datumText,text:`${basis?'V'+basis+' · ':''}Stand r${Number(s.nummer)} · ${datumText}`};
  }
  // Kassen, die in den letzten 2 Minuten einen ANDEREN Stand gemeldet haben. Meldet eine Kasse keinen Stand, ist er unbekannt (kein Alarm, aber auch kein „gleich“).
  function kassenAbweichend(manifest,jetzt=Date.now()){
    const st=standAngabe(manifest),per=global.KCLiveMonitor?.zustand?.().perRegister;if(!st||!per||typeof per.forEach!=='function')return[];
    const out=[];per.forEach((e,registerId)=>{const n=standNummer(e?.version);if(n===null||n===st.nummer||e.training)return;if(!e.lebenszeichenUm||jetzt-e.lebenszeichenUm>120000)return;out.push({registerId,nummer:n,name:String(registerId).replace(/^KASSE-0*/i,'Kasse ')})});
    return out.sort((a,b)=>a.name.localeCompare(b.name));
  }
  function render() {
    const report=registerRuntime(),manifest=global.KCReleaseManifest?.state?.manifest,line=document.getElementById('managerVersionLine');if(!line||!report)return;
    if(!manifest){line.textContent='Versionsangabe wird geladen …';line.dataset.releaseStatus='BLOCKED';line.title='Das zentrale Release-Manifest ist nicht verfügbar. Für den Betrieb unerheblich, für die Entwicklung ein Hinweis.';return}
    const inOrdnung=report.status==='PASS';
    const kurz=String(manifest.displayVersion||'').split('·')[0].trim()||manifest.displayVersion;
    // KC-VERSIONSSTAND (17.12.2026): dieselbe Stand-Nummer wie an den Kassen + Datum; Kassen mit anderem Stand werden genannt.
    const st=standAngabe(manifest),abw=kassenAbweichend(manifest);
    line.textContent=(st?`KC MarktKasse · ${st.text}`:`KC MarktKasse · ${kurz}`)+(abw.length?` · ⚠ ${abw.map(a=>a.name).join(', ')}: anderer Stand`:'')+(inOrdnung?'':' · Prüfhinweise');
    line.dataset.stand=st?String(st.nummer):'';line.dataset.kassenAbweichend=abw.map(a=>a.registerId).join(',');
    line.dataset.releaseStatus=report.status;
    line.dataset.releaseVoll=`${manifest.displayVersion} · ${manifest.priority?.label||'TV-Präsentation'} · ${report.status}`;
    line.title=(st?`Programmstand r${st.nummer} vom ${st.datumText} (${st.kasseBuild}) – dieselbe Nummer steht an jeder Kasse unter „Version“.\n`:'')+(abw.length?abw.map(a=>`${a.name} läuft mit Stand r${a.nummer} – bitte dort neu laden (oder den PC-Manager aktualisieren).`).join('\n')+'\n':'')+'\n'+(line.dataset.releaseVoll||'')+'\n\n'+(report.issues.length?report.issues.map(x=>`${x.code}: ${x.detail}`).join('\n'):'Zentrales Release-Manifest und geladene Manager-Komponenten stimmen überein.');
    document.title=`${global.KCSchulungSchreibsperre?'SCHULUNG · ':''}KC MarktKasse · PC-Manager · ${st?'Stand r'+st.nummer:kurz}`;/* KC-F-M18: Schulung bleibt im Titel sichtbar */global.KCPresentationTUVRun?.();
  }
  global.addEventListener('kc-release-manifest-ready',render);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{render();setTimeout(render,900)});else{render();setTimeout(render,900)}
  setInterval(()=>{try{render()}catch(e){}},30000);
  global.KCManagerReleaseGate={refresh:render,report:registerRuntime,stand:()=>standAngabe(global.KCReleaseManifest?.state?.manifest||global.KC_CENTRAL_RELEASE_MANIFEST),standNummer,kassenAbweichend:(j)=>kassenAbweichend(global.KCReleaseManifest?.state?.manifest||global.KC_CENTRAL_RELEASE_MANIFEST,j)};
})(window);

/* Muss vor recipe-calculation-core und recipe-manager ausgeführt sein, damit Ausgabegefäße Bestandteil derselben Rezeptlogik werden. */
(function(){
  if(window.KCServingMaterials || document.querySelector('script[data-kc-serving-materials="1"]')) return;
  if(document.readyState==='loading'){
    document.write('<script src="recipe-serving-materials.js?v=0.5.0" data-kc-serving-materials="1"></'+'script>');
    document.write('<script src="recipe-serving-materials-thermocup.js?v=0.1.0" data-kc-thermocup="1"></'+'script>');
    return;
  }
  const s=document.createElement('script');s.src='recipe-serving-materials.js?v=0.5.0';s.dataset.kcServingMaterials='1';s.addEventListener('load',()=>{if(window.KCThermoCup750||document.querySelector('script[data-kc-thermocup="1"]'))return;const t=document.createElement('script');t.src='recipe-serving-materials-thermocup.js?v=0.1.0';t.dataset.kcThermocup='1';document.head.appendChild(t)});document.head.appendChild(s);
})();

/* Zusätzlicher Einkaufs-/Beschaffungskatalog für Rezeptzutaten. Mengen bleiben offen, bis der Betreiber sie bestätigt. */
(function(){
  if(window.KCRecipeProcurementCatalog || document.querySelector('script[data-kc-recipe-procurement="1"]')) return;
  const load=()=>{const s=document.createElement('script');s.src='recipe-procurement-catalog.js?v=0.3.0';s.dataset.kcRecipeProcurement='1';document.head.appendChild(s);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();
