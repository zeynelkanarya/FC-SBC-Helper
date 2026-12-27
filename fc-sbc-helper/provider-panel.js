(()=>{
 const host=document.getElementById('fc-sbc-helper-panel'),root=host?.shadowRoot;if(!root)return;
 const box=document.createElement('details');box.open=false;box.innerHTML='<summary>Kaynak ve çözüm ayrıntıları</summary><button id="providerOpen">Çözümü otomatik bul</button><p id="providerStatus">Bu görev için kayıtlı çözüm kontrol ediliyor…</p><button id="providerRefresh">Kulüple karşılaştır</button><button id="providerCancel" disabled>Aramayı durdur</button><button id="providerReport" disabled>Otomatik işlem raporu</button><p><a href="https://www.futbin.com/27/squad-building-challenges/squads" target="_blank" rel="noopener noreferrer">FUTBIN erişimini aç</a></p><div id="providerPlans"></div>';
 root.querySelector('section').append(box);const $=s=>box.querySelector(s);let currentKey=null,run=0,lastAttemptKey=null,automaticRunning=false,lastReport=null;
 function cancel(key){try{chrome.runtime.sendMessage({type:'fc-sbc-auto-cancel',contextKey:key}).catch(()=>{});}catch{}}
 async function refresh(force=false){
  const context=globalThis.FCSBCChallenge.read(document,globalThis.FCSBCRules.parse);if(context.status!=='preview-context'){if(currentKey)cancel(currentKey);run++;currentKey=null;$('#providerStatus').textContent='KKG ekranı bekleniyor.';$('#providerPlans').replaceChildren();return;}
  if(!force&&currentKey===context.key)return;if(currentKey&&currentKey!==context.key)cancel(currentKey);currentKey=context.key;const generation=++run;
  try{
   const saved=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['providerBindingsV1','providerSolutionsV1','inventoryV7','catalogV1','platform','budget','cap']);if(generation!==run)return;
   const bindings=(saved.providerBindingsV1||[]).filter(b=>b.contextKey===context.key),catalog=globalThis.FCSBCCatalog.validate(saved.catalogV1||[]);$('#providerPlans').replaceChildren();
   if(!bindings.length){$('#providerStatus').textContent='Kayıtlı kaynak çözümü yok. Çöz ve doldur önce kulübünü dener; gerekirse kaynağı arar.';return;}
   $('#providerStatus').textContent='Görev bağlantısı başlık ve koşullara dayanır; kimya/yerleşim doğrulanmadı.';
   const incomplete=bindings.some(b=>{const s=(saved.providerSolutionsV1||[]).find(s=>s.solutionId===b.solutionId);return s?.slots?.some(slot=>!slot.resourceId||slot.rating==null);});
   const articles=[];
   for(const binding of bindings){
    const stored=(saved.providerSolutionsV1||[]).find(s=>s.solutionId===binding.solutionId);if(!stored)continue;
    const solution=globalThis.FCSBCProvider.resolve(stored,catalog),preview=globalThis.FCSBCProvider.preview(solution,saved.inventoryV7?.records||[]),article=document.createElement('article'),title=document.createElement('p'),summary=document.createElement('p'),link=document.createElement('a');
    title.textContent=solution.name;summary.textContent='Kulüpte '+preview.owned+' · Eksik '+preview.missing+' · Kimliği belirsiz '+preview.unresolved+(preview.conflicts?' · Kimlik çelişkisi '+preview.conflicts:'')+(preview.stale?' · Eski kayıt '+preview.stale:'')+(preview.unknownProtection?' · Koruması belirsiz '+preview.unknownProtection:'');link.textContent='FUTBIN’de aç';link.href=solution.sourceUrl;link.target='_blank';link.rel='noopener noreferrer';article.append(title,summary,link);let cost=null;
    if(!preview.unresolved&&!preview.conflicts&&!preview.stale){
     const plans=globalThis.FCSBCPlanner.validateSolutions({solutions:[globalThis.FCSBCProvider.asPlan(solution)]}),estimates=globalThis.FCSBCPlanner.compare(plans,saved.inventoryV7?.records||[],catalog,{platform:['ps','xbox'].includes(saved.platform)?'console':'pc',budget:saved.budget??10000,cap:saved.cap??2000});const price=document.createElement('p'),estimate=estimates[0];cost=estimate.purchaseCost;price.textContent=estimate.purchaseCost==null?'Eksik kartların güncel fiyatı bilinmiyor.':estimate.purchaseCost+' coin alış tahmini'+(estimate.withinBudget===false?' · Bütçe aşılıyor':'')+(estimate.withinPlayerCap===false?' · Kart sınırı aşılıyor':'');article.append(price);
    }articles.push({node:article,cost,owned:preview.owned});
   }
   articles.sort((a,b)=>(a.cost==null)-(b.cost==null)||(a.cost??0)-(b.cost??0)||b.owned-a.owned).forEach(entry=>$('#providerPlans').append(entry.node));
   if(incomplete)$('#providerStatus').textContent='Kaynak kart kimlikleri eksik. Çöz ve doldur önce doğrudan kulübünden çözüm arar.';
  }catch(e){$('#providerStatus').textContent=globalThis.FCSBCRuntime?.message(e)||e.message;if(globalThis.FCSBCRuntime?.invalidated(e))globalThis.FCSBCRuntime.notice(document);}
 }
 const statuses={'solution-price-unavailable':'Çözüm fiyatı okunamadı; en ucuz belirlenemedi ve başka çözüm açılmadı.','finding-challenge':'FUTBIN’de bu görev aranıyor…','finding-solutions':'Görevin çözümleri bulunuyor…','resolving-card-identities':'Kartların EA kimlikleri oyuncu sayfalarından okunuyor…','access-check':'FUTBIN erişim doğrulaması istiyor. Açık kalan FUTBIN sekmesinde tamamla; ardından Çözümü otomatik bul düğmesine tekrar bas.','challenge-not-found':'Bu görev FUTBIN listesinde bulunamadı.','ambiguous-challenge':'Birden fazla görev eşleşti; rastgele çözüm seçilmedi.','solutions-not-found':'Bu görev için okunabilir çözüm bağlantısı bulunamadı.','reader-unavailable':'Çözüm sayfası açıldı fakat kart verisi okunamadı.','source-timeout':'FUTBIN yanıt süresi doldu.','source-error':'FUTBIN verisi alınamadı.','invalid-context':'Görev adı veya oyuncu sayısı okunamadı.','cancelled':'Arama durduruldu.'};
 async function findAutomatically(context){
  if(automaticRunning)return;automaticRunning=true;lastAttemptKey=context.key;$('#providerOpen').disabled=true;$('#providerCancel').disabled=false;$('#providerStatus').textContent=statuses['finding-challenge'];
  try{
   const result=await globalThis.FCSBCProviderService.automatic(context,{onStatus:stage=>{if(currentKey===context.key)$('#providerStatus').textContent=statuses[stage]||(/^reading-solution-/.test(stage)?'Çözüm kartları okunuyor…':$('#providerStatus').textContent);}});
   if(currentKey!==context.key)return;lastReport=result.report;$('#providerReport').disabled=!lastReport;
   if(result.status==='saved'){ $('#providerStatus').textContent='Çözüm otomatik alındı; kulüple karşılaştırılıyor…';await refresh(true);}
   else $('#providerStatus').textContent=statuses[result.status]||'Otomatik aktarım tamamlanamadı. İşlem raporunda nedeni bulunur.';
  }catch(error){$('#providerStatus').textContent=globalThis.FCSBCRuntime?.message(error)||error.message;}
  finally{automaticRunning=false;$('#providerCancel').disabled=true;$('#providerOpen').disabled=globalThis.FCSBCRuntime?.alive?.()===false;if(currentKey&&currentKey!==context.key)refresh(true);}
 }
 $('#providerOpen').onclick=()=>{const context=globalThis.FCSBCChallenge.read(document,globalThis.FCSBCRules.parse);if(context.status==='preview-context')return findAutomatically(context);$('#providerStatus').textContent='Önce bir KKG aç.';};
 $('#providerCancel').onclick=()=>{if(currentKey)cancel(currentKey);$('#providerStatus').textContent='Arama durduruluyor…';};
 $('#providerReport').onclick=()=>{if(!lastReport)return;const url=URL.createObjectURL(new Blob([JSON.stringify(lastReport,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='fc-otomatik-futbin.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 globalThis.FCSBCRuntime?.watch(document,()=>{run++;$('#providerOpen').disabled=true;$('#providerRefresh').disabled=true;$('#providerCancel').disabled=true;$('#providerStatus').textContent=globalThis.FCSBCRuntime.reloadText;});
 $('#providerRefresh').onclick=()=>refresh(true);let timer;new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(()=>refresh(),300);}).observe(document.body,{subtree:true,childList:true,characterData:true});
 chrome.storage.onChanged?.addListener((changes,area)=>{changes=globalThis.FCSBCAccountStorage?.changes(changes)||changes;if(area==='local'&&['providerBindingsV1','providerSolutionsV1','inventoryV7','catalogV1','budget','cap','platform'].some(k=>k in changes))refresh(true);});refresh();
})();
