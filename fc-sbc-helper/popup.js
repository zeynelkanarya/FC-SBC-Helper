const $=id=>document.getElementById(id);let report;
function limits(){const budget=Number($('budget').value),cap=Number($('cap').value);if(!$('budget').value.trim()||!$('cap').value.trim()||!Number.isSafeInteger(budget)||!Number.isSafeInteger(cap)||budget<0||cap<0)throw Error('Bütçe ve oyuncu sınırı sıfır veya pozitif tam sayı olmalı.');return {budget,cap};}
(async()=>{const s=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['platform','budget','cap']);for(const k of ['platform','budget','cap'])if(s[k]!==undefined)$(k).value=s[k]})().catch(e=>$('result').textContent=e.message);
$('save').onclick=async()=>{try{const {budget,cap}=limits();await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({platform:$('platform').value,budget,cap});$('result').textContent='Ayarlar kaydedildi.'}catch(e){$('result').textContent=e.message}};
$('scan').onclick=async()=>{try{report=null;$('export').disabled=true;limits();const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const u=new URL(tab.url||"about:blank");if(u.hostname!=='www.ea.com'||!u.pathname.startsWith('/ea-sports-fc/ultimate-team/web-app'))throw Error('EA Web App görev ekranını açıp yeniden dene.');const results=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['rules.js','scan.js']});const r=results[0];if(!r?.result)throw Error('Koşul okuma sonucu alınamadı.');report={version:'0.27.11',platform:$('platform').value,market:$('platform').value==='pc'?'pc':'console',budget:Number($('budget').value),playerCap:Number($('cap').value),...r.result};$('result').textContent=JSON.stringify(report,null,2);$('export').disabled=false}catch(e){$('result').textContent=e.message}};
$('export').onclick=()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='fc-sbc-inceleme.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

$('catalog').onchange=async()=>{try{
 const file=$('catalog').files[0];if(!file)return;
 if(file.size>10*1024*1024)throw Error('Katalog en fazla 10 MB olabilir.');
 const cards=FCSBCCatalog.validate(JSON.parse(await file.text()));
 await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({catalogV1:cards});
 $('result').textContent=cards.length+' kaynak kartı kaydedildi. Envanter raporunda eşleşmeler gösterilir.';
}catch(e){$('result').textContent='Katalog yüklenemedi: '+e.message;}finally{$('catalog').value='';}};

let solutions=[];
$('solutions').onchange=async()=>{try{
 const file=$('solutions').files[0];if(!file)return;if(file.size>1024*1024)throw Error('Çözüm dosyası en fazla 1 MB olabilir.');
 solutions=FCSBCPlanner.validateSolutions(JSON.parse(await file.text()));await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({solutionsV1:solutions});$('result').textContent=solutions.length+' çözüm yüklendi.';
}catch(e){$('result').textContent=e.message;}finally{$('solutions').value='';}};
$('compare').onclick=async()=>{try{
 const {budget,cap}=limits(),saved=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['catalogV1','inventoryV7','solutionsV1']);
 const plans=FCSBCPlanner.validateSolutions({solutions:saved.solutionsV1||[]});
 const catalog=FCSBCCatalog.validate(saved.catalogV1||[]);
 const results=FCSBCPlanner.compare(plans,saved.inventoryV7?.records||[],catalog,{platform:$('platform').value==='pc'?'pc':'console',budget,cap});
 report={version:'0.27.11',type:'purchase-cost-estimates',budget,playerCap:cap,results,note:'Satın alma maliyeti tahminidir. Kulüp kartlarının piyasa değeri dahil değildir. Görev koşulları, kimya ve kart korumaları doğrulanmadı. Satın alma yapılmaz.'};
 renderPlans(results);$('result').textContent=JSON.stringify(report,null,2);$('export').disabled=false;
}catch(e){$('result').textContent=e.message;}};

function renderPlans(results){
 const target=$('plans');target.replaceChildren();
 for(const result of results){
  const box=document.createElement('article'),title=document.createElement('h3'),summary=document.createElement('p'),note=document.createElement('p');
  title.textContent=result.name;summary.textContent=result.purchaseCost==null?'Fiyat eksik: '+result.unpriced+' kart':result.purchaseCost.toLocaleString('tr-TR')+' coin alış maliyeti';
  const warnings=[];if(result.withinBudget===false)warnings.push('Bütçe aşılıyor');if(result.withinPlayerCap===false)warnings.push('Oyuncu başına sınır aşılıyor');if(result.uncertainProtection)warnings.push(result.uncertainProtection+' kulüp kartının koruması bilinmiyor');warnings.push('Koşullar ve kimya doğrulanmadı');note.textContent=warnings.join(' · ');
  box.append(title,summary,note);for(const line of result.lines){const p=document.createElement('p');p.textContent='#'+line.resourceId+' · '+line.owned+' kulüpte / '+line.missing+' eksik'+(line.quote?' · '+line.quote.buyNow.toLocaleString('tr-TR')+' coin ('+line.quote.provider+')':'');box.append(p);}target.append(box);
 }
}

$('selectChallenge').onclick=async()=>{try{
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const url=new URL(tab.url||"about:blank");if(url.origin!=='https://www.ea.com'||!/^\/ea-sports-fc\/ultimate-team\/web-app(?:\/|$)/.test(url.pathname))throw Error('Önce EA Web App içinde ilgili KKG’yi aç.');
 const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['rules.js','challenge-context.js','challenge-scan.js']});
 const context=result?.result;if(context?.status!=='preview-context')throw Error('Görev başlığı veya oyuncu sayısı okunamadı.');
 await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({activeChallengeV1:{...context,selectedAt:new Date().toISOString()}});$('result').textContent='Seçilen görev: '+context.title+'. FUTBIN’de bu görevin çözümünü açıp aktar.';
}catch(e){$('result').textContent=e.message;}};
$('openFutbin').onclick=async()=>{try{
 const value=$('futbinUrl').value.trim(),url=value?FCSBCProvider.solutionURL(value).url:'https://www.futbin.com/27/squad-building-challenges/squads';await chrome.tabs.create({url});
}catch(e){$('result').textContent=e.message;}};
$('captureFutbin').onclick=async()=>{try{
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});FCSBCProvider.solutionURL(tab.url);
 const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['provider-core.js','futbin-reader.js','futbin-scan.js']});
 const captured=await FCSBCProviderService.capture(result?.result);report=captured.report;$('export').disabled=false;
 if(captured.status!=='saved'){$('result').textContent='FUTBIN çözümü okunamadı. '+JSON.stringify(result?.result?.diagnostics||result?.result);return;}
 const p=captured.preview;$('result').textContent='Çözüm kaydedildi · Kulüpte '+p.owned+' / Eksik '+p.missing+' / Kimliği belirsiz '+p.unresolved+(p.conflicts?' / Kimlik çelişkisi '+p.conflicts:'')+(p.stale?' / Eski kulüp verisi '+p.stale:'')+'. Görev bağlantısı, kimya ve yerleşim doğrulanmadı.';
}catch(e){$('result').textContent=globalThis.FCSBCRuntime?.message(e)||e.message;}};
