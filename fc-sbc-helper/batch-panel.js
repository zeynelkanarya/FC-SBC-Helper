(()=>{
const root=document.getElementById('fc-sbc-helper-panel')?.shadowRoot;if(!root||!globalThis.FCSBCBatchPlanner)return;
const box=document.createElement('details');box.id='batchPanel';box.innerHTML='<summary><b>Toplu KKG planı</b></summary><p>Açık gruptaki kalan görevleri hesapla. Üstteki toplam alış bütçesi grubun tamamı için kullanılır. Coin harcanmaz.</p><button id="batchPick">Açık gruptan görev seç</button><div id="batchChoices"></div><details><summary>KKG kuyruğu</summary><div id="batchQueue"></div><button id="batchQueueStart">Kuyruğun maliyetini hesapla</button></details><button id="batchStart">Grubun planını çıkar</button><button id="batchStop" disabled>Durdur</button><p id="batchStatus" role="status">Bir KKG grubunu veya grubun bir görevini aç.</p><div id="batchRows"></div><button id="batchView" disabled>Planı ve oyuncuları gör</button><button id="batchReport" disabled>Toplu raporu indir</button>';
root.querySelector('section').append(box);const $=s=>box.querySelector(s);let report=null,dialogStatus=null,dialogRows=new Map();
const messages={'market-rejected':'EA pazar isteğini reddetti. Art arda tekrar deneme; ret ayrıntıları işlem raporunda.','filled':'Kadro dolduruldu','filling':'Kadro dolduruluyor','batch-fill-complete':'Tüm kadrolar kaydedildi','batch-fill-partial':'Hazır kadrolar kaydedildi; çözülemeyen görevler atlandı','approved-price-changed':'Fiyat yükseldi; yeni plan gerekli','batch-approval-expired':'Plan eskidi; yeniden hesapla','batch-plan-not-ready':'Önce en az bir görev için hazır plan hesapla','source-challenge-title-mismatch':'Kaynak görev başlığı uyuşmuyor','ea-challenge-expired':'EA’da süresi dolmuş','completed':'Tamamlandı','waiting':'Bekliyor','finding-solutions':'Çözüm aranıyor','resolving-identities':'Kartlar doğrulanıyor','quoting':'Maliyet hesaplanıyor','ready':'Hazır','unresolved-identities':'Oyuncu kimlikleri doğrulanamadı','source-solutions-exhausted':'Kaynakta denenmemiş başka çözüm bulunamadı','source-challenge-not-found':'Görev FUTBIN’de bulunamadı','source-solutions-not-found':'Kaynakta çözüm bulunamadı','source-source-timeout':'Kaynak okuma süresi doldu','source-reader-unavailable':'Kaynak kadrosu okunamadı','market-search-limit':'Kulüp ve pazar adayları için arama sınırına ulaşıldı; bu, çözüm olmadığı anlamına gelmez. Coin harcanmadı.','market-completion-not-found':'Kulüp + pazar denendi; geçerli kadro bulunamadı','search-limit':'Kulüp arama süresi doldu','no-native-candidate':'EA koşullarına uyan kulüp planı bulunamadı','club-solution-unavailable':'Kulüp planı bulunamadı','no-executable-solution':'Uygun çözüm bulunamadı','over-budget':'Grup bütçesini aşıyor','cancelled':'Durduruldu','not-planned':'Hesaplanmadı','batch-set-unavailable':'Önce bir KKG grubunu aç.','batch-set-changed':'Açık KKG grubu değişti; plan durduruldu.','batch-session-expired':'Plan oturumu sona erdi; yeniden başlat.','source-access-check':'FUTBIN doğrulaması gerekiyor; plan durduruldu.','club-squads-unavailable':'Kadro koruması için Kadrolarım ekranını bir kez aç.','batch-challenges-incomplete':'Grubun tüm görevleri okunamadı. Yeniden dene.','budget-required':'Önce toplam grup bütçesi ve kart başına fiyat sınırını gir.','batch-plan-ready':'Toplu plan hazır. Alış yapılmadı.','batch-plan-partial':'Bazı görevler için plan tamamlanamadı. Alış yapılmadı.'};
function render(value){report=structuredClone(value);const rows=$('#batchRows');rows.replaceChildren();for(const row of report.rows){const p=document.createElement('p');p.textContent=row.title+' · '+(messages[row.status]||'Hesaplanamadı; ayrıntı raporda')+(row.status==='ready'?' · '+row.cost.toLocaleString('tr-TR')+' coin · '+row.owned+' kulüpte / '+row.missing+' alış':'');const missing=[...new Set((row.quote?.plans||[]).filter(p=>p.reason==='market-player-unavailable').map(p=>p.failure?.name).filter(Boolean))];if(row.status!=='ready'&&missing.length)p.textContent+=' · '+missing.join(', ')+' için uygun ilan bulunamadı.';rows.append(p);}const done=report.rows.filter(r=>['ready','completed','filled'].includes(r.status)).length;$('#batchStatus').textContent=(report.title?report.title+' · ':'')+(messages[report.status]||(report.status==='planning'?'Plan hesaplanıyor…':'Plan durdu; ayrıntılar raporda.'))+' '+done+'/'+report.rows.length+' görev · '+(['batch-plan-ready','batch-fill-complete'].includes(report.status)?'Toplam':'Hesaplanan kısmın toplamı')+': '+report.knownCost.toLocaleString('tr-TR')+' coin.';$('#batchReport').disabled=false;$('#batchView').disabled=false;for(const row of report.rows){const heading=dialogRows.get((row.setId||report.setId)+':'+row.challengeId);if(heading)heading.textContent=row.title+' · '+(messages[row.status]||row.status)+(row.cost!=null?' · '+row.cost+' coin':'');}if(dialogStatus)dialogStatus.textContent=$('#batchStatus').textContent+(report.type==='batch-fill'?' Harcanan '+report.spent+' coin.':'');}
const send=(action,request)=>chrome.runtime.sendMessage({type:'fc-sbc-ea-'+action,request});
const planner=globalThis.FCSBCBatchPlanner.create({send,onProgress:render,source:task=>globalThis.FCSBCProviderService.automatic(task),resolveCandidates:async task=>{const s=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['providerBindingsV1','providerSolutionsV1','catalogV1']),ids=new Set((s.providerBindingsV1||[]).filter(b=>b.contextKey===task.key).map(b=>b.solutionId)),catalog=globalThis.FCSBCCatalog.validate(s.catalogV1||[]);return (s.providerSolutionsV1||[]).filter(p=>ids.has(p.solutionId)).slice(0,3).map(p=>globalThis.FCSBCProvider.resolve(p,catalog));},cancelSource:task=>chrome.runtime.sendMessage({type:'fc-sbc-auto-cancel',contextKey:task.key})});
const queue=new Map();
function renderQueue(){
 const list=$('#batchQueue');list.replaceChildren();
 for(const [key,task] of queue){
  const row=document.createElement('p'),remove=document.createElement('button');
  remove.textContent='Çıkar';remove.onclick=()=>{queue.delete(key);renderQueue();};
  row.append(task.title+' ',remove);list.append(row);
 }
}
$('#batchPick').onclick=async()=>{
 if(planner.running)return;
 const button=$('#batchPick');button.disabled=true;
 try{
  const result=await send('batch-list');
  if(result.status!=='batch-list-ready'){$('#batchStatus').textContent=messages[result.status]||result.status;return;}
  await send('batch-finish',{batchToken:result.batchToken});
  const choices=$('#batchChoices');choices.replaceChildren();
  for(const task of result.challenges.filter(task=>!task.completed)){
   const button=document.createElement('button'),key=result.setId+':'+task.challengeId;
   button.textContent='+ '+task.title;
   button.onclick=()=>{queue.set(key,{...task,setId:result.setId});renderQueue();};
   choices.append(button);
  }
  if(!choices.childNodes.length)$('#batchStatus').textContent='Bu grupta kalan görev yok.';
 }catch{$('#batchStatus').textContent='Görevler okunamadı.';}finally{button.disabled=false;}
};
$('#batchStart').onclick=()=>start();
$('#batchQueueStart').onclick=()=>{if(queue.size)start([...queue.values()]);};
async function start(selected){if(planner.running)return;const sourceMode=root.querySelector('#eaSourceMode')?.value||'auto',clubOnly=sourceMode==='club';const budget=clubOnly?1:Number(root.querySelector('#eaBudget')?.value),cap=clubOnly?1:Number(root.querySelector('#eaCap')?.value);const controls=['#eaRun','#eaQuote','#eaInspect'].map(s=>root.querySelector(s)).filter(Boolean),before=controls.map(p=>p.disabled);if(controls.some(p=>p.disabled)){ $('#batchStatus').textContent='Önce devam eden işlemin bitmesini bekle.';return;}report=null;$('#batchRows').replaceChildren();$('#batchReport').disabled=true;controls.forEach(p=>p.disabled=true);$('#batchStart').disabled=true;$('#batchStop').disabled=false;try{const s=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('inventoryV7'),excludedItemIds=(s.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId));const result=await planner.plan({budget,cap,excludedItemIds,queue:selected,sourceMode});if(result.rows){render(result);if(['batch-plan-ready','batch-plan-partial'].includes(result.status)&&result.rows.some(row=>row.status==='ready'))showPlan();}else $('#batchStatus').textContent=messages[result.status]||result.status;}catch{$('#batchStatus').textContent='Toplu plan okunamadı. Yeniden dene.';}finally{controls.forEach((p,i)=>p.disabled=globalThis.FCSBCRuntime?.alive?.()===false||before[i]);$('#batchStart').disabled=globalThis.FCSBCRuntime?.alive?.()===false;$('#batchStop').disabled=true;}};
function showPlan(){
 if(!report||planner.running)return;
 dialogRows=new Map();
 const approved=structuredClone(report),dialog=document.createElement('dialog');
 dialog.style.cssText='width:min(780px,92vw);max-height:85vh;overflow:auto;background:#142333;color:#eef6ff;border:1px solid #527088;border-radius:14px;padding:20px;font:14px system-ui';
 const heading=document.createElement('h2'),summary=document.createElement('p'),close=document.createElement('button'),approve=document.createElement('button'),stop=document.createElement('button'),progress=document.createElement('p');
 heading.textContent=approved.title||'Toplu KKG planı';
 summary.textContent=approved.rows.filter(row=>row.status==='ready').length+' hazır görev · '+approved.knownCost.toLocaleString('tr-TR')+' coin alış. Yalnız hazır kadrolar kaydedilir; çözülemeyen görevler atlanır. Gönderme adımı EA ekranında.';
 close.textContent='Kapat';close.onclick=()=>dialog.close();
 approve.textContent='Onayla · Çöz ve doldur';
 approve.disabled=!approved.rows.some(row=>row.status==='ready');
 stop.textContent='Durdur';stop.hidden=true;stop.onclick=()=>planner.cancel();
 dialog.append(heading,summary,close,approve,stop,progress);
 for(const row of approved.rows){
  const title=document.createElement('h3');
  title.textContent=row.title+' · '+(messages[row.status]||row.status)+(row.cost!=null?' · '+row.cost+' coin':'');
  dialog.append(title);dialogRows.set((row.setId||approved.setId)+':'+row.challengeId,title);
  const plan=row.quote?.plans?.find(plan=>plan.solutionId===row.quote.selectedSolutionId);
  if(!plan?.cards?.length)continue;
  const table=document.createElement('table');table.style.cssText='width:100%;text-align:left;margin-bottom:16px';
  const header=table.createTHead().insertRow();
  for(const text of ['Oyuncu','Reyting','Kaynak','Coin']){const cell=document.createElement('th');cell.textContent=text;header.append(cell);}
  const body=table.createTBody();
  for(const card of plan.cards){
   const line=body.insertRow();
   for(const text of [card.name,card.rating??'—',card.owned?'Kulüp':'Pazar',card.owned?(card.eaAverage==null?'Bilinmiyor':card.eaAverage+' değer'):card.price+' alış']){
    const cell=line.insertCell();cell.textContent=String(text);cell.style.padding='5px';
   }
  }
  dialog.append(table);
 }
 approve.onclick=async()=>{
  if(planner.running)return;
  approve.disabled=true;close.disabled=true;stop.hidden=false;dialogStatus=progress;
  const controls=['#eaRun','#eaQuote','#eaInspect','#batchStart','#batchQueueStart','#batchPick'].map(id=>root.querySelector(id)).filter(Boolean);
  const states=controls.map(control=>control.disabled);controls.forEach(control=>control.disabled=true);
  $('#batchStop').disabled=false;
  try{await planner.fill(approved);}
  catch{progress.textContent='İşlem sonucu alınamadı. EA kadrolarını kontrol et.';}
  finally{
   controls.forEach((control,index)=>control.disabled=globalThis.FCSBCRuntime?.alive?.()===false||states[index]);
   $('#batchStop').disabled=true;close.disabled=false;stop.hidden=true;dialogStatus=null;
  }
 };
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 root.append(dialog);dialog.showModal();
}
$('#batchView').onclick=showPlan;
$('#batchStop').onclick=()=>planner.cancel();
$('#batchReport').onclick=()=>{if(!report)return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({...report,version:chrome.runtime.getManifest().version},null,2)],{type:'application/json'}));a.href=url;a.download='fc-toplu-kkg-plani.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
const native=document.createElement('button');native.id='fc-sbc-batch-entry';native.type='button';native.textContent='FC Helper · Grubu planla';native.style.cssText='margin:10px;padding:12px 20px;background:#197c75;border:1px solid #4bd3c7;border-radius:8px;color:white;cursor:pointer;font:inherit';native.onclick=()=>{const shell=root.querySelector('#helperShell');if(shell)shell.open=true;root.querySelector('#helperMainTab')?.click();box.open=true;box.scrollIntoView({block:'nearest'});};
function mount(){const target=document.querySelector('.ut-sbc-challenges-view');if(target&&native.parentElement!==target)target.prepend(native);else if(!target)native.remove();}let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;mount();});}).observe(document.body,{childList:true,subtree:true});mount();
globalThis.FCSBCRuntime?.watch(document,()=>{planner.cancel();$('#batchStart').disabled=true;});
})();
