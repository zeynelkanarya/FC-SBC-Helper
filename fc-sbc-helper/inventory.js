(()=>{
 if(document.getElementById('fc-sbc-inventory'))return;
 const host=document.createElement('div');host.id='fc-sbc-inventory';host.style.cssText='position:fixed;bottom:20px;right:20px;z-index:2147483647';document.body.append(host);const root=host.attachShadow({mode:'open'});
 root.innerHTML='<style>section{width:310px;background:#102331;color:white;padding:14px;border:1px solid turquoise;border-radius:12px;font:13px system-ui}button{padding:8px;margin:4px;background:#197c75;border:0;border-radius:5px;color:white;cursor:pointer}button:disabled{opacity:.45}p{line-height:1.5}small{color:#bed1db}</style><section><details><summary><b>Kulüp yardımcısı · 0.27.18</b></summary><p id="status">Yükleniyor…</p><p id="bridge">Kimlik köprüsü bekleniyor</p><button id="collect" disabled>Bu sayfayı kaydet</button><button id="auto" disabled>Sayfaları otomatik tara</button><button id="stop" disabled>Durdur</button><button id="download" disabled>Raporu indir</button><p><small>Otomatik tarama mevcut sayfadan başlar. Bütçeli alış ve kadro işlemi KKG panelindedir; canlı doğrulama bekliyor. Kulüp aktarımı doğrulandı; tam kulüp ve pazar kontrolü KKG panelindedir.</small></p></details></section>';
 const $=s=>root.querySelector(s),status=t=>$('#status').textContent=t;
 let data,queue=Promise.resolve(),controller=null,pending=0;
 const captured=new Set(),bridgeIds=new Set(),importDiagnostics={received:0,saved:0,failures:0,lastFailure:null};
 const ready=(globalThis.FCSBCAccountStorage||chrome.storage.local).get(['inventoryV7','inventoryV6']).then(x=>{
  data=x.inventoryV7||{version:'0.27.18',records:[],observations:[],scans:[],legacyRecords:x.inventoryV6||[]};
  const unverified=data.records.filter(c=>c.itemType!=='player');data.unverifiedRecords=[...(data.unverifiedRecords||[]),...unverified];data.records=data.records.filter(c=>c.itemType==='player');
  data.bridgePages=data.bridgePages||[];data.version='0.27.18';for(const id of ['#collect','#auto','#download'])$(id).disabled=false;status(data.records.length+' kimlikli kart; '+data.observations.length+' kimliksiz gözlem.');
 }).catch(e=>status('Depolama yüklenemedi: '+e.message));
 function transaction(fn){pending++;const task=queue.then(async()=>{await ready;if(!data)throw Error('Envanter hazır değil');const next=await fn(structuredClone(data));await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({inventoryV7:next});data=next;return next;});queue=task.catch(()=>{}).finally(()=>{pending--;});return task;}
 function importPage(page){
  importDiagnostics.received++;
  if(bridgeIds.has(page.id))return Promise.resolve();
  return transaction(next=>{
   if(bridgeIds.has(page.id))return next;
   next=globalThis.FCSBCInventoryCore.merge(next,page.records);
   next.bridgePages.push({source:page.source,game:page.game,start:page.start,count:page.count,rows:page.rows,read:page.records.length,rejected:page.rejected,capturedAt:page.capturedAt});next.bridgePages=next.bridgePages.slice(-100);return next;
  }).then(()=>{importDiagnostics.saved++;importDiagnostics.lastFailure=null;bridgeIds.add(page.id);$('#bridge').textContent='EA kulüp yanıtı: '+data.records.length+' kimlikli kart · son sayfa '+page.records.length;}).catch(e=>{importDiagnostics.failures++;importDiagnostics.lastFailure={name:e.name||'Error',stage:'inventory-save'};$('#bridge').textContent='Kimlik kaydı başarısız: '+e.message;});
 }
 const bridge=globalThis.FCSBCBridge;
 bridge?.subscribeDiagnostics?.(d=>{const games=d.detectedGames||[];$('#bridge').textContent=!d.loaded?'Kimlik bağlantısı yüklenmedi':games.some(g=>g!==27)?'Bağlantı açık · farklı oyun sürümü: '+games.join(', '):d.parsedPages?'Bağlantı açık · '+d.parsedPages+' kulüp yanıtı':d.clubRequests?'Kulüp yanıtı biçimi kontrol ediliyor':'Bağlantı açık · kulüp belleği/yanıtı bekleniyor';});
 bridge?.subscribe(importPage);ready.then(()=>{for(const page of bridge?.pages()||[])importPage(page);bridge?.replay();});
 const rows=()=>[...document.querySelectorAll('.listFUTItem')].filter(e=>e.getClientRects().length);
 const signature=()=>globalThis.FCSBCCardReader.pageSignature(rows());
 const isClub=()=>/Kulüp Oyuncularım|My Club Players/i.test(document.body.innerText);
 async function capture(){
  if(!isClub())throw Error('Kulüp → Oyuncular listesini aç.');
  await bridge?.readModel?.();await queue;
  const elements=rows(),results=elements.map(e=>globalThis.FCSBCCardReader.read(e)),cards=results.map(r=>r.card).filter(Boolean);
  if(!elements.length)throw Error('Görünür kart bulunamadı.');
  const key=signature();if(captured.has(key)){status('Bu oturumda aynı görünen sayfa tekrar eklenmedi.');return;}
  await transaction(next=>{
   for(const card of cards){if(card.itemId&&card.resourceId)next=globalThis.FCSBCInventoryCore.merge(next,[card]);else next.observations.push(card);}
   next.records=globalThis.FCSBCInventoryCore.enrich(next.records,cards);
   // Limit successful row diagnostics; keep all failures so reports remain useful and small.
   const failures=results.map((r,i)=>r.reason?globalThis.FCSBCCardReader.diagnose(elements[i],i,r.reason):null).filter(Boolean);
   next.scans.push({time:new Date().toISOString(),rows:elements.length,read:cards.length,skipped:elements.length-cards.length,diagnostics:[...failures,...elements.slice(0,1).map((e,i)=>globalThis.FCSBCCardReader.diagnose(e,i,results[i].reason))]});next.scans=next.scans.slice(-100);return next;
  });captured.add(key);status(elements.length+' satırdan '+cards.length+' okundu · '+data.records.length+' kimlikli kart.');
 }
 $('#collect').onclick=async()=>{if(controller)return;$('#collect').disabled=true;try{await capture();}catch(e){status(e.message);}finally{$('#collect').disabled=false;}};
 $('#auto').onclick=async()=>{
  if(controller)return;const runLog={startedAt:new Date().toISOString()};controller=new AbortController();$('#auto').disabled=true;$('#collect').disabled=true;$('#stop').disabled=false;
  try{
   const result=await globalThis.FCSBCPagination.run({capture,signature,nextButton:()=>isClub()?globalThis.FCSBCPagination.findNext(document):null,signal:controller.signal,onProgress:n=>status(n+' sayfa tarandı · '+data.records.length+' kimlikli kart.')});
   Object.assign(runLog,result);
   const reasons={'next-unavailable':'Sonraki düğmesi yok veya devre dışı; tamlık doğrulanmadı.','page-limit':'100 sayfa sınırına ulaşıldı.','page-timeout':'Sayfa değişimi doğrulanamadı.','repeated-page':'Tekrarlanan sayfada duruldu.','no-cards':'Kart bulunamadı.','stopped':'Durduruldu.','page-changed':'Sayfa dışarıdan değişti; tarama durduruldu.'};status(result.pages+' sayfa · '+reasons[result.reason]);
  }catch(e){runLog.reason=controller.signal.aborted?'stopped':'error';runLog.error=e.message;status(e.message);}finally{runLog.endedAt=new Date().toISOString();await transaction(next=>{next.automationRuns=[...(next.automationRuns||[]),runLog].slice(-30);return next;}).catch(e=>status('Tarama günlüğü kaydedilemedi: '+e.message));controller=null;$('#auto').disabled=false;$('#collect').disabled=false;$('#stop').disabled=true;}
 };
 $('#stop').onclick=()=>controller?.abort();
 $('#download').onclick=async()=>{
  $('#download').disabled=true;
  try{
   await bridge?.readModel?.();await queue;const saved=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('catalogV1'),cards=globalThis.FCSBCCatalog.validate(saved.catalogV1||[]);
   const report={...data,version:'0.27.18',scope:'observed-club-responses-and-visible-pages',complete:false,quantityVerified:false,catalogCards:cards.length,catalogStatus:cards.length?'loaded':'not-loaded',bridgeStatus:data.bridgePages.length?'club-data-seen':'waiting-for-club-data',bridgeDiagnostics:bridge?.diagnostics?.()||{loaded:false},importDiagnostics,navigationDiagnostics:globalThis.FCSBCPagination.controls(document).slice(0,20).map(e=>({text:(e.textContent||'').slice(0,60),label:e.getAttribute('aria-label'),classes:String(e.className||''),disabled:!!e.disabled,visible:!!e.getClientRects().length})),matches:data.records.map(c=>({itemId:c.itemId,...globalThis.FCSBCCatalog.match(c,cards)}))};
   const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='fc-kulup-envanteri.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);
  }catch(e){status('Rapor oluşturulamadı: '+e.message);}finally{$('#download').disabled=false;}
 };
 globalThis.FCSBCRuntime?.watch(document,()=>{controller?.abort();for(const key of ['#collect','#auto','#stop','#download'])$(key).disabled=true;status(globalThis.FCSBCRuntime.reloadText);});
})();
