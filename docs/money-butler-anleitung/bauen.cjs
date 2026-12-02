// Baut eine Anleitung als PDF (+ Vorschau je Seite im Scratch). Aufruf: node docs/money-butler-anleitung/bauen.cjs [anleitung|kassenwart-ablauf]
const {chromium}=require('playwright'),path=require('path');
const name=process.argv[2]||'anleitung',ziel={anleitung:'Money-Butler-Kurzanleitung.pdf','kassenwart-ablauf':'Money-Butler-Kassenwart-Ablauf.pdf'}[name];
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:794,height:1123}});
 await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await p.goto('file://'+path.join(__dirname,name+'.html'));await p.waitForTimeout(300);
 const ueber=await p.evaluate(()=>[...document.querySelectorAll('.seite, body')].map(s=>{const m=s.querySelector('main');return m?Math.round(m.getBoundingClientRect().bottom-s.getBoundingClientRect().top):null}));
 console.log('Inhalt endet je Seite bei px',ueber.filter(x=>x!==null).join(', '),'(Fuß ab ~1070)');
 await p.pdf({path:path.join(__dirname,ziel),format:'A4',printBackground:true,preferCSSPageSize:true});
 if(process.env.VORSCHAU)await p.screenshot({path:process.env.VORSCHAU,fullPage:true});
 await b.close();})();
