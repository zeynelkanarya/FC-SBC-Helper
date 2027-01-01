(()=>{
 if(document.getElementById('fc-sbc-futbin-panel'))return;
 const host=document.createElement('aside');host.id='fc-sbc-futbin-panel';host.style.cssText='position:fixed;right:18px;bottom:20px;z-index:2147483647';const root=host.attachShadow({mode:'open'});
 root.innerHTML='<style>section{width:310px;padding:14px;background:#102331;color:white;border:1px solid turquoise;border-radius:12px;font:13px system-ui}button{padding:9px;margin:4px;background:#197c75;color:white;border:0;border-radius:5px;cursor:pointer}button:disabled{opacity:.5}p{line-height:1.5}small{color:#bed1db}</style><section><b>FC SBC Helper · FUTBIN · 0.27.17</b><p id="task">Seçilen KKG yükleniyor…</p><button id="capture">Çözümü bu KKG’ye aktar</button><button id="download" disabled>Tanı raporunu indir</button><p id="status">Çözüm saha alanı yüklenince aktarabilirsin.</p><small>Okuyucu deneysel. Kimlik belirsizse eşleşme sayılmaz; satın alma veya kadro doldurma yapılmaz.</small></section>';
 document.documentElement.append(host);const $=s=>root.querySelector(s);let report;
 const error=e=>{ $('#status').textContent=globalThis.FCSBCRuntime?.message(e)||e.message;if(globalThis.FCSBCRuntime?.invalidated(e))globalThis.FCSBCRuntime.notice(document);};
 async function task(){try{const saved=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('activeChallengeV1');$('#task').textContent=saved.activeChallengeV1?'Seçilen KKG: '+saved.activeChallengeV1.title:'Önce EA panelinde Bu KKG için FUTBIN çözümü seç düğmesini kullan.';}catch(e){error(e);}}
 $('#capture').onclick=async()=>{ $('#capture').disabled=true;try{
  const captured=globalThis.FCSBCFutbinReader.collect(document,location.href),result=await globalThis.FCSBCProviderService.capture(captured);report=result.report;$('#download').disabled=false;
  if(result.status!=='saved'){$('#status').textContent='Çözüm alanı okunamadı. Tanı raporunu indirip paylaşabilirsin.';return;}
  const p=result.preview;$('#status').textContent='Kaydedildi. Kulüpte '+p.owned+' · Eksik '+p.missing+' · Kimliği belirsiz '+p.unresolved+(p.conflicts?' · Çelişki '+p.conflicts:'')+(p.stale?' · Eski kulüp verisi '+p.stale:'')+'. EA sekmesine dönebilirsin.';
 }catch(e){error(e);}finally{$('#capture').disabled=false;}};
 $('#download').onclick=()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='fc-futbin-inceleme.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 globalThis.FCSBCRuntime?.watch(document,()=>{$('#capture').disabled=true;$('#status').textContent=globalThis.FCSBCRuntime.reloadText;});chrome.storage.onChanged?.addListener((changes,area)=>{changes=globalThis.FCSBCAccountStorage?.changes(changes)||changes;if(area==='local'&&changes.activeChallengeV1)task();});task();
})();
