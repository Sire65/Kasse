// Baut die A4-Kurzanleitung als PDF und PNG-Vorschau. Aufruf: node docs/money-butler-anleitung/bauen.cjs
const {chromium}=require('playwright'),path=require('path');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:794,height:1123},deviceScaleFactor:2});
 await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await p.goto('file://'+path.join(__dirname,'anleitung.html'));await p.waitForTimeout(300);
 const ueber=await p.evaluate(()=>document.querySelector('main').getBoundingClientRect().bottom);console.log('Inhalt endet bei px',Math.round(ueber),'(Fuß bei ~1088)');
 await p.pdf({path:path.join(__dirname,'Money-Butler-Kurzanleitung.pdf'),format:'A4',printBackground:true,preferCSSPageSize:true});
await b.close();})();
