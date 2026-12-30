(()=>{
 const root=document.getElementById('fc-sbc-helper-panel')?.shadowRoot;if(!root)return;
 const box=document.createElement('details');box.open=true;
 box.innerHTML='<summary><b>KKG çöz ve doldur</b></summary><p>Görevi aç, sınırlarını gir ve başlat. Çözüm arka planda bulunur; kulübündeki kartlar kullanılır, eksikler alınır.</p><label>Çözüm kaynağı <select id="eaSourceMode"><option value="auto">Kulüp + gerekirse FUTBIN ve pazar</option><option value="market">Kulüp + EA pazarı</option><option value="club">Yalnız kulübüm · alış yok</option></select></label><p id="eaModeNote"></p><label>Toplam alış bütçesi <input id="eaBudget" type="number" min="1" step="50" placeholder="coin"></label><label>Kart başına üst sınır <input id="eaCap" type="number" min="1" step="50" placeholder="coin"></label><p><button id="eaRun" style="font-weight:700;padding:12px 18px">Çöz ve doldur</button><button id="eaStop" disabled>Durdur</button></p><details><summary>Kontrol ve işlem ayrıntıları</summary><p><button id="eaInspect">Bağlantıyı kontrol et</button><button id="eaQuote">Almadan maliyeti hesapla</button><button id="eaReport">İşlem raporu</button></p></details><p></p><p id="eaStatus">EA bağlantısı kontrol ediliyor…</p><p><a href="https://www.futbin.com/27/squad-building-challenges/squads" target="_blank" rel="noopener noreferrer" style="color:#8ee4dc">FUTBIN erişimini aç</a></p><p>Görev gönderilmez. Alınan kartlar kulüpte kalır.</p>';
 const section=root.querySelector('section');section.insertBefore?section.insertBefore(box,section.querySelector('details')):section.append(box);const $=s=>box.querySelector(s)||root.querySelector(s);let running=false,report=null,stopped=false,runningTaskKey=null,preview=null;
 const touched=new Set();for(const selector of ['#eaBudget','#eaCap'])$(selector).oninput=()=>touched.add(selector);
 const settingsReady=(globalThis.FCSBCAccountStorage||chrome.storage.local).get(['budget','cap']).then(saved=>{for(const [selector,key]of [['#eaBudget','budget'],['#eaCap','cap']])if(!touched.has(selector)&&!String($(selector).value||'').trim()&&Number.isSafeInteger(saved[key]))$(selector).value=saved[key];});
 const messages={'totw-approval-required':'Bu görev için TOTW izni gerekiyor. İşlem durdu.','totw-mismatch':'TOTW adedi doğrulanamadı.','totw-missing':'Uygun TOTW bulunamadı. Reyting ve fiyat sınırlarını kontrol et.','market-rejected':'EA pazar isteğini reddetti. Art arda tekrar deneme; ret ayrıntıları işlem raporunda.','market-search-limit':'Kulüp ve pazar adayları için arama sınırına ulaşıldı; bu, çözüm olmadığı anlamına gelmez. Coin harcanmadı.','market-completion-not-found':'Kulüp ve EA pazarı denendi; görev şartlarını karşılayan kadro bulunamadı.','approved-price-changed':'Teklif yükseldi. Yeni maliyeti hesaplayıp tekrar onayla.','approved-plan-changed':'Açık görev veya çözüm kaynağı değişti. Yeni plan hesapla.','club-player-count-unavailable':'EA görevindeki oyuncu sayısı okunamadı; kadro kurulmadı.','club-item-unavailable':'Seçilen kulüp kartı artık kullanılamıyor; pazardan alış yapılmadı.','no-native-candidate':'Taranan kulüp kartlarıyla EA koşullarını karşılayan kadro bulunamadı.','search-limit':'Arama süresi doldu; bu, kulübünde çözüm olmadığı anlamına gelmez. FUTBIN veya pazar kullanılmadı.','insufficient-eligible-cards':'Koruma tercihlerinden sonra uygun kulüp kartı yeterli değil.','club-solution-unavailable':'Kulüpten doğrulanmış çözüm bulunamadı; dış kaynak ve alış kullanılmadı.','provider-challenge-title-mismatch':'Kaynak görev bağlantısının başlığı açık KKG ile uyuşmadı; alış yapılmadı.','ea-challenge-expired':'EA bu görevin süresinin dolduğunu bildiriyor. Alış yapılmadı.','provider-solutions-exhausted':'Kaynakta denenmemiş başka fiyatlı çözüm bulunamadı. Alış yapılmadı.','club-squads-unavailable':'Kadro koruması açık ama EA kadro bilgisi okunamadı. Önce Kadrolarım ekranını açıp geri dön; alış yapılmadı.','invalid-club-policy':'Kulüp tercihleri geçersiz. Tercihlerini kontrol et.','club-policy-changed':'Kartın koruma durumu değişti. İşlem durduruldu.','concept-pagination-stalled':'EA oyuncu araması aynı sayfayı tekrar döndürdü. İşlem raporuna sayfa ayrıntıları eklendi; alış yapılmadı.','provider-solution-price-unavailable':'Çözüm listesindeki fiyat okunamadı; en ucuz belirlenemedi ve başka çözüm açılmadı.','concept-rejected':'EA oyuncu veritabanı isteğini reddetti; işlem durduruldu.','concept-timeout':'EA oyuncu veritabanı yanıt süresi doldu; alış yapılmadı.','concept-service-unavailable':'EA oyuncu veritabanı servisi bulunamadı; kimlik doğrulanamadı.','concept-response-invalid':'EA oyuncu veritabanı yanıtı tanınmadı; alış yapılmadı.','concept-pagination-stalled':'Oyuncu veritabanı sayfaları ilerlemedi; kimlik tahmin edilmedi.','provider-no-solutions':'Bu görev için çözüm kaydedilemedi. Kaynak sonucu işlem raporunda.','provider-reader-unavailable':'Çözüm bulundu fakat kartları okunamadı. Kaynak ayrıntıları işlem raporuna eklendi; alış yapılmadı.','provider-access-check':'FUTBIN doğrulama istiyor. Açık kalan FUTBIN sekmesinde doğrulamayı tamamla; ardından burada Çöz ve doldur düğmesine tekrar bas. Alış yapılmadı.','provider-challenge-not-found':'Bu görev FUTBIN listesinde bulunamadı; alış yapılmadı.','provider-solutions-not-found':'Görevin çözüm listesi bulunamadı; alış yapılmadı.','provider-source-timeout':'Kaynak okuma süresi doldu; alış yapılmadı.','provider-cancelled':'Kaynak araması durduruldu; alış yapılmadı.','club-incomplete':'Kulüp eksik okundu. Kadro veya kart sahipliği doğrulanamadığı için alış başlatılmadı.','club-read-unavailable':'Kulüp okuma servisi bulunamadı; alış başlatılmadı.','ea-challenge-unavailable':'Önce bir KKG kadro ekranı aç.','unresolved-identities':'Çözüm kartlarının EA kimlikleri eksik. Alış başlamadı.','ea-capability-unavailable':'EA servisleri bu sürümde bulunamadı; işlem başlamadı.','execution-ready':'Çözümler EA piyasasında fiyatlandı ve EA koşul kontrolünden geçti.','no-executable-solution':'Bütçe ve EA koşullarını karşılayan, yerleştirilebilir çözüm bulunamadı.','positions-unavailable':'Oyuncular bu dizilişin konumlarına eşlenemedi.','ea-requirements-failed':'EA koşul kontrolü bu kadroyu kabul etmedi.','market-player-unavailable':'EA aramasında alınabilir doğru kart sürümü bulunamadı. Bu tek başına bütçenin düşük olduğu anlamına gelmez; oyuncu ve arama ayrıntıları işlem raporunda.','over-budget':'Çözüm toplam alış bütçesini aşıyor.','squad-saved':'Kadro eklendi ve kaydedildi. Görev gönderilmedi.','challenge-changed':'Açık KKG değiştiği için işlem durdu.','challenge-title-mismatch':'Ekran başlığı ile EA görev modeli uyuşmadı. İşlem başlamadı.','squad-changed':'Kadro işlem sırasında değişti; durduruldu.','budget-required':'Toplam bütçeyi ve kart başına sınırı gir.','quote-expired':'Piyasa teklifi eskidi. Yeniden fiyatlama gerekiyor.','quote-unavailable':'Fiyatlanan teklif artık yok. Üst fiyatla tekrar alınmadı.','purchase-rejected':'EA alış teklifini reddetti. İşlem durduruldu.','save-timeout':'Kadro kaydının yanıtı gelmedi. Sunucu durumu kesinleşmedi; sayfayı yenileyip kontrol et.','purchase-outcome-unknown':'Alış yanıtı kesinleşmedi. Tekrar alış engellendi; kulüp ve atanmamışları kontrol et.','execution-reconciliation-required':'Önceki alışın sonucu kesinleşmedi. Tekrar alış engellendi; kulüp ve atanmamışları kontrol et.','move-rejected':'Kart alındı fakat kulübe taşınamadı. Atanmamışları kontrol et.','save-rejected':'Kadro kaydedilemedi. Alınan kartlar kulüpte kaldı.','insufficient-funds':'Mevcut coin bakiyesi yeterli değil.','cancelled':'İşlem durduruldu. Tamamlanan alışlar geri alınmaz.','execution-busy':'Önceki işlem hâlâ sürüyor.'};
 const text=result=>messages[result.status]||'İşlem durumu: '+result.status;
 async function send(action,request){return chrome.runtime.sendMessage({type:'fc-sbc-ea-'+action,request});}
 let nativeContext=null;
 function context(){return globalThis.FCSBCChallenge.read(document,globalThis.FCSBCRules.parse,nativeContext);}
 async function loadSolutions(task){
  const saved=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['providerBindingsV1','providerSolutionsV1','catalogV1','inventoryV7']),bindings=(saved.providerBindingsV1||[]).filter(b=>b.contextKey===task.key),catalog=globalThis.FCSBCCatalog.validate(saved.catalogV1||[]);
  const candidates=(saved.providerSolutionsV1||[]).filter(s=>bindings.some(b=>b.solutionId===s.solutionId)).map(s=>globalThis.FCSBCProvider.resolve(s,catalog));
  const summary={bindingCount:bindings.length,candidateCount:candidates.length,resolvedCount:candidates.filter(s=>s.resolved).length,solutions:candidates.map(s=>({solutionId:s.solutionId,slots:s.slots.length,resolved:s.slots.filter(p=>p.resourceId&&!p.identityConflict).length,unresolved:s.slots.filter(p=>!p.resourceId).length,identityHints:s.slots.filter(p=>p.identityHint).length,conflicts:s.slots.filter(p=>p.identityConflict).length}))};
  return {saved,summary,candidates,solutions:candidates.filter(s=>s.resolved).slice(0,3)};
 }
 function showPlan(title,groups,action){
  const dialog=document.createElement('dialog');
  if(typeof dialog.showModal!=='function')return;
  dialog.style.cssText='width:min(660px,90vw);max-height:80vh;overflow:auto;background:#142333;color:#eef6ff;border:1px solid #527088;border-radius:14px;padding:20px';
  const heading=document.createElement('h2');heading.textContent=title;
  const close=document.createElement('button');close.textContent='Kapat';close.onclick=()=>dialog.close();
  dialog.style.font='14px system-ui';
  dialog.append(heading,close);
  if(action){
   const approve=document.createElement('button');approve.type='button';approve.textContent=action.label;
   approve.onclick=()=>{dialog.close();action.run();};
   dialog.append(approve);
  }
  for(const group of groups){
   const summary=document.createElement('h3');summary.textContent=group.summary;
   const table=document.createElement('table');table.style.cssText='width:100%;text-align:left';
   const header=table.createTHead().insertRow();
   for(const label of ['Oyuncu','Reyting','Puan','Kaynak','Coin']){const th=document.createElement('th');th.textContent=label;header.append(th);}
   const body=table.createTBody();
   for(const card of group.cards){
    const row=body.insertRow();
    for(const value of [card.name,card.rating??'—',card.points??'—',card.owned?'Kulüp':'Pazar',card.owned?(card.eaAverage==null?'Bilinmiyor':card.eaAverage+' değer'):card.price+' alış']){
     const cell=row.insertCell();cell.textContent=String(value);cell.style.padding='5px 4px';
    }
   }
   dialog.append(summary,table);
  }
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  root.append(dialog);dialog.showModal();
 }
 async function act(buy,readOnly=false,approved=null){
  if(!approved&&document.querySelector?.('.ut-sbc-challenges-view')){const batch=root.querySelector('#batchPanel');if(batch){batch.open=true;batch.scrollIntoView({block:'nearest'});$('#eaStatus').textContent='Grup ekranında Toplu KKG planı bölümünden Grubun planını çıkar düğmesini kullan.';return;}}
  if(running)return;running=true;stopped=false;report={version:chrome.runtime.getManifest?.().version||'unknown',type:'ea-execution',mode:readOnly?'inspect':buy?'buy-and-fill':'quote',startedAt:new Date().toISOString()};$('#eaQuote').disabled=true;$('#eaRun').disabled=true;$('#eaInspect').disabled=true;$('#eaStop').disabled=false;
  let timer;
  try{
   nativeContext=null;
   let snapshot;
   const marketOnly=$('#eaSourceMode')?.value==='market';const clubOnly=$('#eaSourceMode')?.value==='club';let task=context();report.context=task;report.clubOnly=clubOnly;report.marketOnly=marketOnly;runningTaskKey=task.key;await settingsReady.catch(()=>{});
   const budget=clubOnly?1:Number($('#eaBudget').value),cap=clubOnly?1:Number($('#eaCap').value),validBudget=Number.isSafeInteger(budget)&&budget>0,validCap=Number.isSafeInteger(cap)&&cap>0;report.limits={budget:Number.isFinite(budget)?budget:null,cap:Number.isFinite(cap)?cap:null,budgetProvided:!!String($('#eaBudget').value).trim(),capProvided:!!String($('#eaCap').value).trim(),validBudget,validCap};
   if(!readOnly&&(!validBudget||!validCap)){const control=!validBudget?$('#eaBudget'):$('#eaCap');control.focus?.();throw Error('budget-required');}
   if(stopped)throw Error('cancelled');snapshot=snapshot||await send('status');report.snapshot=snapshot;
   if(task.status!=='preview-context'){nativeContext=snapshot;task=context();report.context=task;runningTaskKey=task.key;}
   if(task.status!=='preview-context'||!snapshot.challengeId)throw Error('ea-challenge-unavailable');
   if(snapshot.title&&snapshot.title.normalize('NFC').trim()!==task.title.normalize('NFC').trim())throw Error('challenge-title-mismatch');
   let totwApproval;
   if(snapshot.totwRequired&&!readOnly){
    const n=snapshot.totwRequired;
    const mode=clubOnly?'Yalnız kulübündeki uygun kartlar kullanılacak.':('Alış açıksa kart başına en fazla '+cap+' coin, toplam '+budget+' coin harcanabilir.');
    if(!confirm((snapshot.title||'KKG')+' için yalnızca '+n+' TOTW kartına izin veriyor musun?\n'+mode+'\nDiğer özel kartlar ve koruma ayarların korunur. Bu izin sadece bu işlem için geçerli.')){
     preview=null;report.status='cancelled';$('#eaStatus').textContent='TOTW izni verilmedi. İşlem iptal edildi.';return;
    }
    totwApproval={count:n,challengeId:String(snapshot.challengeId)};
   }
   if(!clubOnly&&validBudget&&validCap)await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({budget,cap});
   if(buy&&preview&&(!approved||preview===approved)&&(!clubOnly||preview.clubOnly)&&marketOnly===Boolean(preview.marketOnly)&&preview.key===task.key&&String(preview.challengeId)===String(snapshot.challengeId)){
    const held=preview;preview=null;const current=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['clubPolicyV1','inventoryV7']),normalizePolicy=value=>globalThis.FCSBCClubPolicy?.normalize(value||{})||value||{},policyKey=JSON.stringify(normalizePolicy(current.clubPolicyV1)),excluded=(current.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId)).sort();
    report={...held.report,...report,previewReuse:{solutionId:held.solution.solutionId,sourceReloaded:false,repriced:false}};
    let quote=held.quote;
    const reprice=async()=>{if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');report.previewReuse.repriced=true;$('#eaStatus').textContent='Aynı çözüm korunuyor; güncel maliyet ve korumalar kontrol ediliyor…';const q=await send('prepare',{totwApproval,challengeId:snapshot.challengeId,budget,cap,solutions:[held.solution],excludedItemIds:excluded,clubOnly:held.clubOnly===true});report.quote=q;return q;};
    if(totwApproval||budget!==held.budget||cap!==held.cap||Date.now()-held.createdAt>25000||policyKey!==held.policyKey||JSON.stringify(excluded)!==held.excludedKey)quote=await reprice();
    if(quote.status!=='execution-ready'){$('#eaStatus').textContent=text(quote);return;}
    const checkApprovedPrice=()=>{if(approved&&!(quote.plans?.find(p=>p.solutionId===quote.selectedSolutionId)?.cost<=approved.quote.plans.find(p=>p.solutionId===approved.quote.selectedSolutionId)?.cost))throw Error('approved-price-changed');};
    checkApprovedPrice();
    if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
    $('#eaStatus').textContent='Hazır çözüm kullanılıyor; alış öncesi teklifler kontrol ediliyor…';let result=await send('execute',{token:quote.token});
    if(result.status==='quote-expired'){quote=await reprice();if(quote.status!=='execution-ready'){$('#eaStatus').textContent=text(quote);return;}checkApprovedPrice();if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');result=await send('execute',{token:quote.token});}
    report.result=result;$('#eaStatus').textContent=text(result)+(Number.isInteger(result.spent)?' Harcanan: '+result.spent+' coin.':'');await globalThis.FCSBCBridge?.readModel?.();return;
   }
   if(approved)throw Error('approved-plan-changed');
   preview=null;
   if(readOnly){$('#eaStatus').textContent='Kulüp ve pazar bağlantısı kontrol ediliyor; coin harcanmaz…';report.eaInspection=await send('inspect',{challengeId:snapshot.challengeId});if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');}
   let loaded=marketOnly?{saved:await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('inventoryV7'),summary:{candidateCount:0},candidates:[],solutions:[]}:await loadSolutions(task);report.providerBefore=loaded.summary;
   if((clubOnly||!loaded.solutions.length||(!readOnly&&validBudget&&validCap))&&Array.isArray(task.requirements?.requirements)){
    $('#eaStatus').textContent='Kulübünden kadro aranıyor; konum, kimya ve görev koşulları EA ile doğrulanıyor…';
    const excludedItemIds=(loaded.saved.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId));
    report.clubSolver=await send('club-solve',{totwApproval,clubOnly,challengeId:snapshot.challengeId,requirements:task.requirements.requirements,unparsedRequirements:task.requirements.unparsedRequirements||[],excludedItemIds,nativeRules:marketOnly||clubOnly||(!readOnly&&validBudget&&validCap),marketCompletion:!clubOnly&&!readOnly&&validBudget&&validCap,budget,cap});
    if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
    if(report.clubSolver?.status==='club-solution-ready'&&String(report.clubSolver.challengeId)===String(snapshot.challengeId))loaded={...loaded,candidates:[report.clubSolver.solution],solutions:[report.clubSolver.solution]};
   }
   if(report.clubSolver?.clubRead?.marketBlocked&&!report.clubSolver.solution){
    report.status='club-incomplete';
    $('#eaStatus').textContent=globalThis.FCSBCSolver?.incompleteText?.(report.clubSolver)||'Ek tarama reddedildi. Alış yapılmadı.';
    return;
   }
   if((clubOnly||marketOnly)&&!report.clubSolver?.solution&&!readOnly){report.status=report.clubSolver?.status||'club-solution-unavailable';$('#eaStatus').textContent=marketOnly&&['search-limit','no-native-candidate'].includes(report.status)?'Kulüp ve EA pazarı aramasında geçerli kadro bulunamadı. Coin harcanmadı.':(report.status==='club-incomplete'&&globalThis.FCSBCSolver?.incompleteText?.(report.clubSolver))||(['insufficient-eligible-cards','no-counts-candidate','totw-missing'].includes(report.status)&&globalThis.FCSBCSolver?.shortageText?.(report.clubSolver?.shortage))||text({status:report.status});return;}
   if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
   if(!marketOnly&&!report.clubSolver?.solution&&!loaded.solutions.length&&globalThis.FCSBCProviderService?.automatic){
    $('#eaStatus').textContent='Görev için alternatif çözümler bulunup okunuyor…';
    const result=await globalThis.FCSBCProviderService.automatic(task,{onStatus:status=>{if(!stopped&&context().key===task.key)$('#eaStatus').textContent=status==='resolving-card-identities'?'Kart kimlikleri tamamlanıyor…':'Görevin çözümü otomatik alınıyor…';}});
    report.provider=result.report||{status:result.status};
    if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
    loaded=await loadSolutions(task);report.providerAfter=loaded.summary;
    if(!loaded.solutions.length&&result.status!=='saved')throw Error('provider-'+result.status);
   }
   if(loaded.candidates.some(s=>s.slots.some(slot=>!slot.resourceId&&!slot.identityConflict&&slot.identityHint))){
    $('#eaStatus').textContent='Kart sürümleri EA oyuncu veritabanında doğrulanıyor…';
    const identities=await send('resolve',{challengeId:snapshot.challengeId,solutions:loaded.candidates.slice(0,3)});report.identityResolution=identities;
    if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
    if(!['identities-resolved','identities-partial'].includes(identities.status))throw Error(identities.status);
    if(String(identities.challengeId)!==snapshot.challengeId)throw Error('challenge-changed');
    for(const solution of identities.solutions||[])await globalThis.FCSBCProviderService.capture({status:'captured',solution},{context:task});
    loaded=await loadSolutions(task);report.providerAfter=loaded.summary;
   }
   let {saved,solutions}=loaded;
   if(readOnly){report.status=solutions.length?'inspection-ready':'inspection-needs-identities';const native=report.eaInspection;$('#eaStatus').textContent=(native.status==='ea-inspection-complete'?'Kulüp okundu: '+native.club.players+' kart. '+(native.market?.status==='market-response-verified'?'Pazar yanıtı alındı. ':'Pazar örneği yok. '):'EA kontrolü: '+text(native)+' ')+(solutions.length?solutions.length+' çözümün kimlikleri hazır.':'Çözüm kartlarının kimlikleri eksik.')+' Coin harcanmadı.';return;}
   if(!solutions.length)throw Error(loaded.summary.candidateCount?'unresolved-identities':'provider-no-solutions');
   if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
   if(!clubOnly)await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({budget,cap});$('#eaStatus').textContent='EA piyasası taranıyor; çözümler bütçe ve görev koşullarıyla karşılaştırılıyor…';
   timer=setInterval(()=>{send('status').then(s=>{const stages={'reading-live-club':'Kulüp kartları EA üzerinden tam olarak okunuyor…','quoting-market':'Eksik oyuncular EA piyasasında aranıyor…','validating-ea-rules':'EA kimya ve görev koşulları kontrol ediliyor…','buying-player':'Bütçe içinde oyuncu alınıyor…','moving-to-club':'Alınan kart kulübe taşınıyor…','filling-squad':'Kadro ekleniyor ve kaydediliyor…'};if(running&&!stopped&&stages[s.stage])$('#eaStatus').textContent=stages[s.stage];}).catch(()=>{});},1000);
   const excludedItemIds=(saved.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId));
   let quote=await send('prepare',{totwApproval,challengeId:snapshot.challengeId,budget,cap,solutions,excludedItemIds,clubOnly});report.quote=quote;
   const attempted=new Set(solutions.map(s=>s.solutionId));report.quoteAttempts=[quote];
   for(let round=0;!clubOnly&&!marketOnly&&round<2&&quote.status==='no-executable-solution'&&(quote.plans||[]).some(p=>p.reason==='market-player-unavailable')&&globalThis.FCSBCProviderService?.automatic;round++){
    if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');$('#eaStatus').textContent='İlk çözümlerin oyuncuları bulunamadı; farklı çözümler aranıyor…';
    const alternatives=await globalThis.FCSBCProviderService.automatic({...task,excludedSolutionIds:[...attempted]});report.alternativeSource=alternatives.report||{status:alternatives.status};if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');if(alternatives.status!=='saved')break;
    loaded=await loadSolutions(task);const candidates=loaded.candidates.filter(s=>!attempted.has(s.solutionId)).slice(0,3);if(!candidates.length)break;for(const s of candidates)attempted.add(s.solutionId);
    const identities=await send('resolve',{challengeId:snapshot.challengeId,solutions:candidates});report.alternativeIdentities=identities;if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');if(identities.status==='challenge-changed'||(identities.challengeId!=null&&String(identities.challengeId)!==String(snapshot.challengeId)))throw Error('challenge-changed');if(!['identities-resolved','identities-partial'].includes(identities.status))break;
    solutions=(identities.solutions||[]).filter(s=>s.resolved);if(!solutions.length)break;quote=await send('prepare',{totwApproval,challengeId:snapshot.challengeId,budget,cap,solutions,excludedItemIds});report.quote=quote;report.quoteAttempts.push(quote);
   }
   if(quote.clubRead?.marketBlocked&&quote.status!=='execution-ready'){
    report.status=quote.status;$('#eaStatus').textContent=globalThis.FCSBCSolver?.incompleteText?.(quote)||'Ek tarama reddedildi. Alış yapılmadı.';return;
   }
   if(quote.status!=='execution-ready'){const reasons=[...new Set((quote.plans||[]).map(p=>p.reason).filter(Boolean))];$('#eaStatus').textContent=text(quote)+(reasons.length?' '+reasons.map(status=>text({status})).join(' '):'');return;}
   if(stopped)throw Error('cancelled');if(context().key!==task.key)throw Error('challenge-changed');
   const best=quote.plans.find(p=>p.solutionId===quote.selectedSolutionId);$('#eaStatus').textContent=text(quote)+' '+quote.plans.length+' çözüm karşılaştırıldı. '+best.owned+' kulüpte, '+best.missing+' alış · '+best.cost+' coin.';
   if(best.replacements?.length)$('#eaStatus').textContent+=' Çıkan: '+best.replacements.join(', ')+'.';
   if(!best.cards?.length&&best.purchases?.length)$('#eaStatus').textContent+=' Alınacak: '+best.purchases.map(p=>p.name+' ('+p.price+')').join(', ')+'.';
   if(!buy){const solution=solutions.find(s=>s.solutionId===quote.selectedSolutionId),settings=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('clubPolicyV1');if(solution)preview={clubOnly,marketOnly,key:task.key,challengeId:snapshot.challengeId,budget,cap,quote,solution:JSON.parse(JSON.stringify(solution)),report:JSON.parse(JSON.stringify(report)),createdAt:Date.now(),policyKey:JSON.stringify(quote.clubPolicy||(globalThis.FCSBCClubPolicy?.normalize(settings.clubPolicyV1||{})||settings.clubPolicyV1||{})),excludedKey:JSON.stringify(excludedItemIds.slice().sort())};const approvedPlan=preview;if(approvedPlan&&best.cards?.length)showPlan(task.title,[{summary:best.owned+' kulüp kartı · '+best.missing+' alış · '+best.cost+' coin',cards:best.cards}],{label:best.cost?'Onayla ve doldur · '+best.cost+' coin':'Kadroyu doldur',run:()=>act(true,false,approvedPlan)});$('#eaStatus').textContent+=' Hazır çözüm saklandı; Çöz ve doldur ile devam edebilirsin.';}
   if(buy){const result=await send('execute',{token:quote.token});report.result=result;$('#eaStatus').textContent=text(result)+(Number.isInteger(result.spent)?' Harcanan: '+result.spent+' coin.':'');await globalThis.FCSBCBridge?.readModel?.();}
  }catch(error){report={...report,error:error.message};const native=report.eaInspection,prefix=readOnly&&native?.status==='ea-inspection-complete'?'Kulüp: '+native.club.players+' kart. '+(native.market?.status==='market-response-verified'?'Pazar yanıtı alındı. ':''):'',message=messages[error.message]||globalThis.FCSBCRuntime?.message(error)||error.message;$('#eaStatus').textContent=prefix+message;}
  finally{clearInterval(timer);running=false;runningTaskKey=null;const invalid=globalThis.FCSBCRuntime?.alive?.()===false;$('#eaQuote').disabled=invalid;$('#eaRun').disabled=invalid;$('#eaInspect').disabled=invalid;$('#eaStop').disabled=true;}
 }
 $('#eaQuote').onclick=()=>act(false);$('#eaRun').onclick=()=>act(true);$('#eaStop').onclick=async()=>{stopped=true;preview=null;$('#eaStatus').textContent='İşlem durduruluyor…';await Promise.allSettled([send('cancel'),chrome.runtime.sendMessage({type:'fc-sbc-auto-cancel',contextKey:runningTaskKey})]);};
 const scorePanel=document.createElement('details');
 scorePanel.innerHTML='<summary><b>Puanlı KKG</b></summary><p><button id="eaScorePreview">Planı hesapla</button> <button id="eaScoreSelect" disabled>Önerilenleri seç</button></p><p id="eaScoreStatus" aria-live="polite"></p><p id="eaScoreMarket"></p><details><summary>Ayrıntılar</summary><button id="eaScoreReport">İşlem raporu</button></details>';
 box.after?.(scorePanel);
 const scoreButton=scorePanel.querySelector?.('#eaScorePreview'),scoreSelect=scorePanel.querySelector?.('#eaScoreSelect');
 let scoreReport=null;
 let scoreToken=null;
 if(scoreSelect)scoreSelect.onclick=async()=>{
  const token=scoreToken;if(!token)return;
  scoreToken=null;scoreSelect.disabled=scoreButton.disabled=true;
  const output=scorePanel.querySelector('#eaScoreStatus');
  try{
   const result=await send('score-select',{token});
   scoreReport={version:chrome.runtime.getManifest?.().version||'unknown',type:'score-selection',status:result.status,result};
   output.textContent=result.status==='score-selected'?result.count+' önerilen kart seçildi. Toplam seçili puan '+result.points+'.': 'Seçim uygulanamadı ('+result.status+'). Yeni önizleme al.';
  }catch{output.textContent='EA seçim ekranını kontrol et.';}finally{scoreButton.disabled=false;}
 }; 
 if(scoreButton)scoreButton.onclick=async()=>{
  const output=scorePanel.querySelector('#eaScoreStatus');
  scorePanel.querySelector('#eaScoreMarket').textContent='';
  scoreToken=null;if(scoreSelect)scoreSelect.disabled=true;scoreButton.disabled=true;output.textContent='EA puanları okunuyor…';
  try{
   const result=await send('score-preview');
   scoreReport={version:chrome.runtime.getManifest?.().version||'unknown',type:'score-preview',status:result.status,result};
   if(result.status!=='score-preview-ready'){
    output.textContent=result.status==='score-unavailable'?'Puanlı KKG’nin oyuncu seçim ekranını aç.':'Puan önizlemesi alınamadı ('+result.status+').';return;
   }
   if(scoreSelect&&result.cards.length){scoreToken=result.token;scoreSelect.disabled=false;}
   output.textContent='Hedef '+result.target+' · Gönderilen '+result.submitted+' · Seçili '+result.selected+' · Eksik '+result.remaining+
    '. Taranan '+result.scanned+' kart'+(result.complete?'':' (kısmi tarama)')+'. Önerilen '+result.points+' puan. Öneri sonrası eksik '+Math.max(0,result.remaining-result.points)+'. Kulüp kartlarının EA ortalama değeri: '+result.clubValue+' coin'+(result.unknownClubValue?' · '+result.unknownClubValue+' kartın fiyatı bilinmiyor':'')+'.'+
    '';
   const groups=[{summary:(result.points>=result.remaining?'Önerilen kulüp planı':'Kulüp planı')+' · '+result.points+' puan · 0 coin alış',cards:result.cards.map(card=>({...card,owned:true}))}];
   const market=result.market?.plan;
   if(market)groups.push({summary:'Kulüp + pazar tahmini · '+market.points+' puan · '+market.missing+' eksik · '+market.cost+' coin alış',
    cards:[...market.clubCards.map(card=>({...card,owned:true})),...market.purchases]});
   const token=result.token;
   showPlan('Puanlı KKG planı',groups,result.cards.length?{label:result.cards.length+' kulüp kartını seç',run:()=>{if(scoreToken===token&&!scoreSelect.disabled)scoreSelect.click();}}:null);
  }catch(error){scoreReport={version:chrome.runtime.getManifest?.().version||'unknown',type:'score-preview',status:'score-preview-error',error:error.message};output.textContent='EA puanları okunamadı.';}finally{scoreButton.disabled=false;}
 };
 $('#eaInspect').onclick=()=>act(false,true);
 function downloadReport(report){if(!report)return;const output={...report,...(globalThis.FCSBCPriceOverlay?{futbinPrices:globalThis.FCSBCPriceOverlay.report()}:{})},url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='fc-ea-islem.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 $('#eaReport').onclick=()=>downloadReport(report);
 const scoreDownload=scorePanel.querySelector?.('#eaScoreReport');if(scoreDownload)scoreDownload.onclick=()=>downloadReport(scoreReport);
 const sourceMode=$('#eaSourceMode');if(sourceMode){let modeTouched=false;const showMode=()=>{const local=sourceMode.value==='club';for(const id of ['#eaBudget','#eaCap']){const label=$(id)?.closest?.('label');if(label)label.hidden=local;}const note=$('#eaModeNote');if(note)note.textContent=local?'FUTBIN ve pazar kullanılmaz. Yalnız uygun kulüp kartlarıyla çalışır.':sourceMode.value==='market'?'Yalnız kulüp ve EA pazarı kullanılır.':'';};(globalThis.FCSBCAccountStorage||chrome.storage.local).get('clubSolveModeV1').then(saved=>{if(!modeTouched)sourceMode.value=['club','market'].includes(saved.clubSolveModeV1)?saved.clubSolveModeV1:'auto';showMode();}).catch(()=>{});sourceMode.onchange=()=>{modeTouched=true;showMode();return (globalThis.FCSBCAccountStorage||chrome.storage.local).set({clubSolveModeV1:sourceMode.value});};}
 settingsReady.catch(()=>{$('#eaStatus').textContent='Kayıtlı bütçe okunamadı; değerleri elle gir. Kontrol düğmesi coin harcamaz.';});
 send('status').then(s=>{if(!running)$('#eaStatus').textContent=s.challengeId?'KKG bağlantısı hazır · '+s.clubPlayers+' kulüp kartı bellekte.':text(s);}).catch(error=>{$('#eaStatus').textContent=error.message;});
 globalThis.FCSBCRuntime?.watch(document,()=>{$('#eaQuote').disabled=true;$('#eaRun').disabled=true;$('#eaInspect').disabled=true;$('#eaStatus').textContent=globalThis.FCSBCRuntime.reloadText;});
})();

