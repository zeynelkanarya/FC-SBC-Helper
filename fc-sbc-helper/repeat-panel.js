(()=>{
 const root=document.getElementById('fc-sbc-helper-panel')?.shadowRoot;
 if(!root||!globalThis.FCSBCRepeatRunner)return;
 const box=document.createElement('details');box.id='repeatPanel';
 box.innerHTML='<summary><b>Tekrarlı KKG ve favoriler · çöz ve gönder</b></summary><p>Tekrarlanabilir görevin kadro ekranını aç. Her turda kadro yeniden çözülür ve otomatik gönderilir. Gönderilen kartlar tüketilir; işlem geri alınamaz.</p><label>Tekrar sayısı <input id="repeatCount" type="number" min="1" max="100" step="1" value="30"></label><p>KKG panelindeki kaynak ve kart koruma tercihleri kullanılır. Alış açıksa bütçe bütün tekrarların toplam sınırıdır. Çözüm kulüpten ve gerekirse EA pazarından aranır.</p><button id="repeatStart">30 kez çöz ve gönder</button><button id="repeatStop" disabled>Durdur</button><p id="repeatStatus" role="status">Gönderimden sonra bir sonraki tur başlar. Hata gelirse durur.</p><button id="repeatReport" disabled>Tekrar raporunu indir</button>';
 root.querySelector('section').append(box);
 const $=s=>box.querySelector(s);let report=null;
 const messages={'score-approval-required':'Puanlı KKG’leri dahil et seçeneğini açıp tekrar dene.','score-unavailable':'EA puanlı KKG servisi hazır değil.','score-insufficient':'Tek gönderimde yeterli puan sağlayan uygun kulüp kartı yok. Bu görev için kart gönderilmedi.','totw-approval-required':'Bu görev için TOTW izni gerekiyor. İşlem durdu.','totw-mismatch':'TOTW adedi doğrulanamadı.','totw-missing':'Uygun TOTW bulunamadı. Reyting ve fiyat sınırlarını kontrol et.','club-rejected':'EA kulüp okuma isteğini reddetti. Ayrıntılar tekrar raporunda','club-incomplete':'Kulüp taraması tamamlanamadı. Eksik listeyle çözüm bulunamadı','insufficient-eligible-cards':'Mevcut koruma ayarlarıyla yeterli uygun kart kalmadı','repeat-submit-conflict':'EA gönderimi reddetti (409). Başka kadrolarda kullanılan oyuncuları kontrol et. Ayrıntılar tekrar raporunda','submit-rejected':'EA kadroyu kabul etmedi. Ret kodu tekrar raporunda','repeat-set-unavailable':'EA görev listesini yeniledi ancak aynı KKG grubu bulunamadı. Tekrar durdu','repeat-sets-rejected':'EA görev listesi yenilemesini reddetti. Tekrar durdu','repeat-sets-timeout':'EA görev listesini zamanında yenileyemedi. Tekrar durdu','repeat-screen-unavailable':'Görev kadrosu görünmüyor. Açık bir ödül penceresi varsa kapat ve aynı görevin kadro ekranını aç','starting':'Görev ekranı kontrol ediliyor…','repeat-squad-mismatch':'Kaydedilen kartlarla açık yuvalar eşleşmedi. Gönderim yapılmadı. Ayrıntılar tekrar raporunda','club-policy-changed':'Kart koruma kontrolü gönderimi durdurdu. Ayrıntılar tekrar raporunda','repeat-complete':'Tekrarlar tamamlandı.','repeat-submitted':'Gönderim doğrulandı.','repeat-working':'Kadro çözülüyor, dolduruluyor ve gönderiliyor…','repeat-not-supported':'Tekrarlanabilir tek bir KKG’nin kadro ekranını aç.','repeat-service-unavailable':'EA tekrar/gönderim servisi bu ekranda kullanılamıyor.','repeat-count-invalid':'1–100 arasında tam sayı gir.','submit-outcome-unknown':'Gönderimin sonucu belirsiz. Tekrar başlatmadan EA görevini kontrol et.','execution-reconciliation-required':'Önceki işlemin sonucu belirsiz; EA görevini ve kulübünü kontrol et.','repeat-limit-reached':'EA görevin tamamlandığını veya tekrar sınırına ulaşıldığını bildiriyor.','challenge-changed':'Açık görev değişti; işlem durdu.','budget-required':'Üstte toplam alış bütçesini ve kart sınırını gir.','over-budget':'Toplam tekrar bütçesi doldu.','cancelled':'Durduruldu. Doğrulanmış gönderimler geri alınmaz.','market-rejected':'EA pazar isteğini reddetti; işlem durdu.','execution-busy':'Önce devam eden işlemin bitmesini bekle.'};
 const send=async(action,request)=>{const result=await chrome.runtime.sendMessage({type:'fc-sbc-ea-'+action,request});if(!result)throw Error('repeat-response-unknown');return result;};
 const fav=document.createElement('details');
 fav.id='favoritesPanel';
 fav.innerHTML='<summary><b>★ Favori KKG’ler</b></summary><p>EA favorilerini getir. Her görev için tur sayısını seç. Bir tur, gruptaki kalan kadroları gönderir. Ödül paketleri açılmaz.</p><label><input type="checkbox" id="favScores"> Puanlı KKG’leri dahil et (yalnız kulüp)</label><button id="favLoad">Favorileri getir</button><label><input type="checkbox" id="favAll" disabled> Tüm uygun görevleri seç</label><div id="favRows" style="max-height:240px;overflow:auto"></div><button id="favRun" disabled>Seçilenleri çöz ve gönder</button><button id="favStop" disabled>Durdur</button><p id="favStatus" role="status"></p>';
 box.querySelector('summary').after(fav);
 const scores=$('#favScores'),rows=$('#favRows'),note=$('#favStatus'),load=$('#favLoad'),all=$('#favAll'),start=$('#favRun'),stop=$('#favStop');
 let entries=[],halt=false;
 const delay=()=>new Promise(resolve=>setTimeout(resolve,1800));
 function showSets(sets){
  rows.replaceChildren();entries=[];
  for(const set of sets){
   const row=document.createElement('div'),label=document.createElement('label'),pick=document.createElement('input'),num=document.createElement('input');
   pick.type='checkbox';pick.disabled=!set.limit;
   label.append(pick,document.createTextNode(' '+set.title+(set.score?' · '+set.score+' puan':'')+' · '+set.size+' kadro · '+(!set.limit?'Tamamlandı / uygun değil':set.unlimited?'Tekrarlanabilir':'Kalan '+set.limit)));
   row.append(label);
   if(set.limit){
    num.type='number';num.min='1';num.max=String(set.limit);num.value='1';num.required=true;
    num.setAttribute('aria-label',set.title+' tur sayısı');
    pick.onchange=()=>{all.checked=entries.every(e=>e.pick.disabled||e.pick.checked);};
    row.append(num);entries.push({set,pick,num});
   }
   rows.append(row);
  }
  scores.onchange();all.checked=false;
 }
 scores.onchange=()=>{
  for(const e of entries){
   e.pick.disabled=e.num.disabled=!!e.set.score&&!scores.checked;
   if(e.pick.disabled)e.pick.checked=false;
  }
  start.disabled=all.disabled=!entries.some(e=>!e.pick.disabled);
  all.checked=false;
 };
 all.onchange=()=>entries.forEach(e=>e.pick.checked=!e.pick.disabled&&all.checked);
 load.onclick=async()=>{
  showSets([]);load.disabled=true;note.textContent='Favoriler okunuyor…';
  try{
   const result=await send('favorites',{});
   if(!result.sets)throw Error(result.status);
   showSets(result.sets);
   note.textContent=result.sets.length?'Görevleri ve tur sayılarını seç.':'Favori bulunamadı. EA’da KKG ekranını açıp tekrar dene.';
  }catch(e){note.textContent='Favoriler okunamadı · '+e.message;}
  finally{load.disabled=false;}
 };
 stop.onclick=async()=>{
  halt=true;stop.disabled=true;note.textContent='Durduruluyor…';
  if(runner.running)try{await runner.cancel();}catch{}
 };
 start.onclick=async()=>{
  if(runner.running||start.disabled)return;
  const selected=entries.filter(e=>!e.pick.disabled&&e.pick.checked);
  if(!selected.length){note.textContent='En az bir görev seç.';return;}
  for(const e of selected)if(!e.num.checkValidity()){e.num.reportValidity();return;}
  const sourceMode=root.querySelector('#eaSourceMode')?.value||'club',club=sourceMode==='club'||selected.every(e=>e.set.score);
  const budget=Number(root.querySelector('#eaBudget')?.value),cap=Number(root.querySelector('#eaCap')?.value);
  if(!club&&(!Number.isSafeInteger(budget)||budget<1||!Number.isSafeInteger(cap)||cap<1)){note.textContent=messages['budget-required'];return;}
  const controls=Array.from(root.querySelectorAll('button,input,select')).map(el=>[el,el.disabled]);
  controls.forEach(([el])=>el.disabled=true);stop.disabled=false;halt=false;
  let spent=0,done=0,total=0,where='',began=false;
  const guard=()=>{if(halt)throw Error('cancelled');};
  try{
   const plan=[];
   for(const {set,num} of selected){
    guard();where=set.title;note.textContent='Kontrol ediliyor · '+where;
    const info=await send('favorites',{setId:set.setId});guard();
    if(!info.tasks)throw Error(info.status);
    if(info.tasks.some(t=>t.score)&&!scores.checked)throw Error('score-approval-required');
    const rounds=num.valueAsNumber;
    if(rounds>info.limit)throw Error('repeat-limit-reached');
    const tasks=info.tasks.filter(t=>!t.completed);
    if(!tasks.length)throw Error('repeat-limit-reached');
    const count=tasks.length+(rounds-1)*info.tasks.length;
    const totw=info.tasks.reduce((n,t)=>n+t.totw*(rounds-Number(t.completed)),0);
    total+=count;plan.push({set,rounds,tasks,full:info.tasks,totw});
    if(plan.length<selected.length)await delay();
   }
   guard();
   const summary=plan.map(x=>x.set.title+' × '+x.rounds+(x.full.some(t=>t.score)?' · puanlı, yalnız kulüp':'')+(x.totw?' · '+x.totw+' TOTW':'')).join('\n');
   if(!confirm(summary+'\n\n'+total+' kadro gönderilecek. '+(club?'Yalnız kulüp, alış yok.':'Tüm görevler için en fazla '+budget+' coin, kart başına '+cap+' coin.')+' Kart koruma ayarların geçerlidir. Kartlar tüketilir. Geri alınamaz. Ödül paketleri açılmaz. Onaylıyor musun?')){note.textContent='İptal edildi.';return;}
   began=true;
   const settings=await chrome.storage.local.get('inventoryV7');
   const excluded=new Set((settings.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId)));
   for(const {set,rounds,tasks,full} of plan){
    for(let round=1;round<=rounds;round++){
     for(const task of round===1?tasks:full){
      if(done){
       await delay();guard();
       const fresh=await send('favorites',{setId:set.setId});guard();
       if(!fresh.tasks)throw Error(fresh.status);
       const next=fresh.tasks.find(t=>t.challengeId===task.challengeId);
       if(!next||next.completed||next.totw!==task.totw||next.score!==task.score)throw Error('challenge-changed');
      }
      guard();
      where=set.title+' · '+round+'/'+rounds+' · '+task.title;
      note.textContent=done+'/'+total+' gönderildi · '+where;
      const {challengeId,totw}=task;
      const result=await runner.run({approvedScore:task.score||undefined,favoriteSetId:set.setId,challengeId,count:1,
       sourceMode:task.score||club||spent>=budget?'club':sourceMode,budget:budget-spent,cap,
       excludedItemIds:[...excluded],totwApproval:totw?{challengeId,count:totw}:undefined});
      spent+=result.spent||0;done+=result.completed||0;
      for(const step of result.iterations||[])for(const id of step.execution?.usedItemIds||[])excluded.add(String(id));
      if(result.status!=='repeat-complete')throw Error(result.status);
      guard();
     }
    }
   }
   note.textContent=done+'/'+total+' kadro gönderildi · '+spent+' coin. Ödüller için Paketlerim’i kontrol et.';
  }catch(e){note.textContent=done+' gönderildi · '+spent+' coin · '+where+' · '+(messages[e.message]||e.message)+'. Listeyi yenilemeden önce EA durumunu kontrol et.';}
  finally{
   controls.forEach(([el,state])=>el.disabled=state);stop.disabled=true;
   if(began){showSets([]);$('#repeatReport').disabled=!report;}
  }
 };
 const runner=globalThis.FCSBCRepeatRunner.create({send,onProgress:value=>{report=structuredClone(value);$('#repeatStatus').textContent=value.completed+'/'+value.requested+' gönderim · '+value.spent+' coin · '+(messages[value.status]||'İşlem durumu: '+value.status)+'.';$('#repeatReport').disabled=false;}});
 $('#repeatCount').oninput=()=>{$('#repeatStart').textContent=$('#repeatCount').value+' kez çöz ve gönder';};
 $('#repeatStart').onclick=async()=>{
  if(runner.running)return;
  if(['#eaRun','#batchStart','#batchQueueStart'].some(s=>root.querySelector(s)?.disabled)){$('#repeatStatus').textContent=messages['execution-busy'];return;}
  const controls=[...root.querySelectorAll('button,input,select')].filter(el=>!box.contains(el));
  const states=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
  $('#repeatStart').disabled=true;$('#repeatCount').disabled=true;$('#repeatStop').disabled=false;
  try{
   const snap=await send('status');
   let totwApproval;
   if(snap.totwRequired){
    const n=snap.totwRequired,rounds=Number($('#repeatCount').value);
    if(!confirm((snap.title||'KKG')+' · '+rounds+' tur için her turda '+n+' TOTW kartı kullanılacak. Toplam '+(n*rounds)+' TOTW kartı tüketilebilir. Alış açıksa mevcut bütçe geçerlidir. Diğer özel kartlar korunur. İzin veriyor musun?')){
     $('#repeatStatus').textContent='TOTW izni verilmedi. İşlem iptal edildi.';return;
    }
    totwApproval={count:n,challengeId:String(snap.challengeId)};
   }
   const settings=await chrome.storage.local.get('inventoryV7');
   const result=await runner.run({totwApproval,initialScreen:{status:snap.status,challengeId:snap.challengeId??null,title:snap.title??null},challengeId:snap.challengeId,count:Number($('#repeatCount').value),sourceMode:root.querySelector('#eaSourceMode')?.value||'auto',budget:Number(root.querySelector('#eaBudget')?.value),cap:Number(root.querySelector('#eaCap')?.value),excludedItemIds:(settings.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId))});
   if(!result.iterations)$('#repeatStatus').textContent=messages[result.status]||result.status;
  }catch(error){$('#repeatStatus').textContent='İşlem sonucu alınamadı: '+(error.message||'bağlantı hatası')+'. EA görevini kontrol et.';}
  finally{controls.forEach((el,i)=>el.disabled=globalThis.FCSBCRuntime?.alive?.()===false||states[i]);$('#repeatStart').disabled=false;$('#repeatCount').disabled=false;$('#repeatStop').disabled=true;}
 };
 $('#repeatStop').onclick=async()=>{try{await runner.cancel();$('#repeatStatus').textContent='Durdurma istendi; devam eden işlemin sonucu bekleniyor.';}catch{$('#repeatStatus').textContent='Durdurma yanıtı alınamadı. EA görevini kontrol et.';}};
 $('#repeatReport').onclick=()=>{if(!report)return;const blob=new Blob([JSON.stringify({...report,version:chrome.runtime.getManifest().version},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='fc-tekrar-kkg.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
})();
