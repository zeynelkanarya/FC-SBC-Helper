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
 const reasons={
  'save-rejected':'EA kadroyu kaydetmeyi reddetti.',
  'no-native-candidate':'Şartları karşılayan kadro bulunamadı.',
  'no-counts-candidate':'Uygun kadro bulunamadı.',
  'no-executable-solution':'Uygulanabilir çözüm bulunamadı.',
  'insufficient-eligible-cards':'Uygun kart sayısı yetersiz.',
  'market-completion-not-found':'Eksik kartlar pazardan tamamlanamadı.',
  'market-search-limit':'Pazar arama sınırına ulaşıldı.',
  'search-limit':'Kadro arama sınırına ulaşıldı.',
  'candidate-limit':'Aday kart sınırına ulaşıldı.',
  'club-incomplete':'Kulübün tamamı okunamadı.',
  'totw-missing':'Uygun TOTW kartı bulunamadı.',
  'favorites-unavailable':'Görev bilgisi okunamadı.',
  'ea-challenge-expired':'Görevin süresi doldu.',
  'unparsed-requirements':'Görev şartları okunamadı.',
  'club-player-count-unavailable':'Oyuncu sayısı okunamadı.',
  'player-count-required':'Oyuncu sayısı belirlenemedi.',
  'score-insufficient':messages['score-insufficient'],
  'score-unavailable':messages['score-unavailable'],
  'repeat-limit-reached':messages['repeat-limit-reached'],
  'over-budget':'Bütçe bu çözüm için yetersiz.'
 };
 const describe=code=>reasons[code]||messages[code]||code;
 function resultText(result){
  if(result.status==='save-rejected'){
   const step=result.iterations?.at(-1),response=step?.response||step?.execution?.failure?.response||{};
   const codes=[response.status,response.errorCode??response.code].filter(v=>v!=null);
   const suffix=codes.length?' (EA '+codes.join(' / ')+')':'';
   if(codes.some(v=>Number(v)===429))return 'EA işlem sınırına ulaşıldı. Gönderim durdu'+suffix;
   if(codes.some(v=>[401,403,458,459].includes(Number(v))))return 'EA erişimi reddetti. Oturumu kontrol et'+suffix;
   if(step?.transition?.saveRejections?.some(r=>r.retryClubOnly))return 'Kulüp kartlarıyla yeniden denendi. Kadro kaydedilemedi'+suffix;
   return describe(result.status)+suffix;
  }
  const solver=result.iterations?.at(-1)?.solver,read=solver?.clubRead;
  if(result.status==='club-incomplete'&&read?.uniquePlayers!=null){
   return globalThis.FCSBCSolver?.incompleteText?.(solver)||'Kulüp taraması eksik. '+read.uniquePlayers+(read.expectedPlayers!=null?' / '+read.expectedPlayers:'')+' oyuncu okundu. Eksik kartlar doğrulanamadı.';
  }
  const gap=solver?.shortage;
  if(gap&&['no-counts-candidate','insufficient-eligible-cards','totw-missing'].includes(result.status)){
   return globalThis.FCSBCSolver?.shortageText?.(gap)||describe(result.status);
  }
  return describe(result.status);
 }
 const canSkip=code=>Object.hasOwn(reasons,code);
 const reopen=document.createElement('button'),dialog=document.createElement('dialog');
 reopen.textContent='Son favori sonuçlarını göster';reopen.hidden=true;
 fav.append(reopen);root.append(dialog);
 dialog.style.cssText='width:min(540px,90vw);max-height:76vh;overflow:auto;background:#11202d;color:#fff;border:1px solid #54ebcb;border-radius:14px;padding:20px;font:14px/1.5 system-ui';
 reopen.onclick=()=>{if(!dialog.open)dialog.showModal();};
 const repeatAgain=document.createElement('button');
 repeatAgain.id='repeatPlayers';repeatAgain.hidden=true;repeatAgain.textContent='Son tekrarda kullanılan oyuncular';
 $('#repeatReport').before(repeatAgain);
 const repeatDialog=dialog.cloneNode(false);
 root.append(repeatDialog);
 repeatAgain.onclick=()=>{if(!repeatDialog.open)repeatDialog.showModal();};
 function submissions(result,title,round){
  return (result.iterations||[]).flatMap((step,index)=>{
   if(!step.submitted||!['repeat-complete','repeat-submitted'].includes(step.status))return [];
   const cards=step.execution?.usedPlayers||[];
   return [{title,round:round??(index+1),cards}];
  });
 }
 function appendPlayers(container,groups){
  for(const group of groups){
   const detail=document.createElement('details'),heading=document.createElement('summary');
   detail.open=groups.length<=3||group===groups[0];
   detail.style.cssText='margin-top:10px;padding:9px;background:#192f41;border-radius:8px';
   heading.style.cssText='cursor:pointer;color:#bceee7;font-weight:600';
   heading.textContent=group.round+'. tur · '+group.title+' · '+group.cards.length+' oyuncu';
   detail.append(heading);
   for(const card of group.cards){
    const line=document.createElement('div'),rating=document.createElement('strong'),name=document.createElement('span'),source=document.createElement('span');
    line.style.cssText='display:grid;grid-template-columns:32px 1fr auto;gap:7px;padding:7px 0;border-top:1px solid #344b5c;align-items:center';
    rating.style.color='#ffda8a';rating.textContent=card.rating??'–';
    name.textContent=card.name+(card.totw?' · TOTW':'')+(card.points?' · '+card.points+' puan':'');
    source.style.cssText='color:#b9dad8;font-size:12px;text-align:right';
    source.textContent=card.source==='market'?'Pazar'+(card.price?' · '+card.price.toLocaleString('tr-TR')+' coin':''):card.source==='club'?'Kulüp':'';
    line.append(rating,name,source);detail.append(line);
   }
   container.append(detail);
  }
 }
 function repeatSummary(result){
  const groups=submissions(result,result.title||result.initialScreen?.title||'KKG');
  if(!groups.length)return;
  const header=document.createElement('h2'),close=document.createElement('button'),summary=document.createElement('p');
  header.style.fontSize='18px';header.textContent='Tekrarlı KKG · Kullanılan oyuncular';
  close.textContent='Kapat ×';close.style.float='right';close.onclick=()=>repeatDialog.close();
  const count=groups.reduce((sum,g)=>sum+g.cards.length,0);
  summary.textContent=result.completed+'/'+result.requested+' tur · '+count+' kart · '+result.spent.toLocaleString('tr-TR')+' coin';
  repeatDialog.replaceChildren(close,header,summary);
  if(result.status!=='repeat-complete'){
   const warning=document.createElement('p');warning.style.color='#ffda8a';
   warning.textContent=resultText(result)+' Yalnızca doğrulanmış gönderimler listelendi.';
   repeatDialog.append(warning);
  }
  appendPlayers(repeatDialog,groups);
  repeatAgain.hidden=false;repeatAgain.onclick();
 }
 function summarize(items,headline){
  const close=document.createElement('button'),title=document.createElement('h2'),summary=document.createElement('p');
  close.textContent='Kapat ×';close.style.float='right';close.onclick=()=>dialog.close();
  title.textContent='Favori KKG sonuçları';title.style.fontSize='18px';summary.textContent=headline;
  dialog.replaceChildren(close,title,summary);
  for(const item of items){
   const row=document.createElement('div'),name=document.createElement('strong');
   row.style.cssText='border-top:1px solid #395060;padding:10px 0;overflow-wrap:anywhere';
   const complete=item.roundsDone===item.rounds;
   name.style.color=complete?'#54ebcb':item.sent?'#ffda8a':'#ffaaa6';
   const label=complete?'Tamamlandı':item.sent?'Kısmen tamamlandı':item.errors.length?'Tamamlanamadı':'Başlamadı';
   name.textContent=item.set.title+' · '+label;
   row.append(name,document.createElement('br'),document.createTextNode(item.roundsDone+'/'+item.rounds+' tur · '+item.sent+' gönderim · '+item.cost+' coin'));
   for(const error of item.errors){
    const line=document.createElement('div');line.textContent=error;row.append(line);
   }
   appendPlayers(row,item.groups);
   dialog.append(row);
  }
  reopen.hidden=false;reopen.onclick();
 }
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
  const items=selected.map(({set,num})=>({set,rounds:num.valueAsNumber,roundsDone:0,sent:0,cost:0,errors:[],groups:[]}));
  const history=[];
  let active=null,declined=false,stopped='';
  let spent=0,done=0,total=0,where='',began=false;
  const guard=()=>{if(halt)throw Error('cancelled');};
  try{
   const plan=[];
   for(const item of items){
    const {set,rounds}=item;
    if(item!==items[0])await delay();
    active=item;
    where=set.title;guard();note.textContent='Kontrol ediliyor · '+where;
    const info=await send('favorites',{setId:set.setId});guard();
    const tasks=info.tasks?.filter(t=>!t.completed);
    const problem=!info.tasks?(info.status||'repeat-response-unknown'):info.tasks.some(t=>t.score)&&!scores.checked?'score-approval-required':
     rounds>info.limit||!tasks.length?'repeat-limit-reached':null;
    if(problem){
     if(!canSkip(problem)&&problem!=='score-approval-required')throw Error(problem);
     item.errors.push(describe(problem));continue;
    }
    const count=tasks.length+(rounds-1)*info.tasks.length;
    const totw=info.tasks.reduce((n,t)=>n+t.totw*(rounds-Number(t.completed)),0);
    total+=count;Object.assign(item,{tasks,full:info.tasks,totw});plan.push(item);
   }
   active=null;guard();
   if(!plan.length)return;
   const summary=plan.map(x=>x.set.title+' × '+x.rounds+(x.full.some(t=>t.score)?' · puanlı, yalnız kulüp':'')+(x.totw?' · '+x.totw+' TOTW':'')).join('\n');
   if(!confirm(summary+(items.length>plan.length?'\nÖn kontrolde atlanan görev sayısı '+(items.length-plan.length):'')+'\n\n'+total+' kadro planlandı. Çözülemeyen kadrolar atlanır. '+(club?'Yalnız kulüp, alış yok.':'Tüm görevler için en fazla '+budget+' coin, kart başına '+cap+' coin.')+' Kart koruma ayarların geçerlidir. Kartlar tüketilir. Geri alınamaz. Ödül paketleri açılmaz. Onaylıyor musun?')){declined=true;note.textContent='İptal edildi.';return;}
   began=true;
   const settings=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('inventoryV7');
   const excluded=new Set((settings.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId)));
   let attempted=false;
   for(const item of plan){
    const {set,rounds,tasks,full}=item;
    active=item;
    for(let round=1;round<=rounds;round++){
     for(const task of round===1?tasks:full){
      guard();
      where=round+'. tur · '+task.title;
      note.textContent=done+'/'+total+' gönderildi · '+set.title+' · '+where;
      if(attempted)await delay();
      attempted=true;guard();
      const fresh=await send('favorites',{setId:set.setId});guard();
      if(!fresh.tasks){
       if(!canSkip(fresh.status))throw Error(fresh.status);
       item.errors.push(where+' · '+describe(fresh.status));break;
      }
      const next=fresh.tasks.find(t=>t.challengeId===task.challengeId);
      if(!next||next.completed||next.totw!==task.totw||next.score!==task.score){
       item.errors.push(where+' · Görev değişti veya zaten tamamlandı.');continue;
      }
      const {challengeId,totw}=task;
      const result=await runner.run({approvedScore:task.score||undefined,favoriteSetId:set.setId,challengeId,count:1,
       sourceMode:task.score||club||spent>=budget?'club':sourceMode,budget:budget-spent,cap,
       excludedItemIds:[...excluded],totwApproval:totw?{challengeId,count:totw}:undefined});
      history.push({setId:set.setId,title:set.title,task:task.title,round,status:result.status,completed:result.completed,spent:result.spent,iterations:result.iterations});
      for(const step of result.iterations||[]){
       for(const rejection of step.transition?.saveRejections||[]){
        for(const id of rejection.failure?.recheck?.invalidItemIds||[])excluded.add(String(id));
       }
      }
      item.groups.push(...submissions(result,task.title,round));
      spent+=result.spent||0;item.cost+=result.spent||0;
      done+=result.completed||0;item.sent+=result.completed||0;
      for(const step of result.iterations||[])for(const id of step.execution?.usedItemIds||[])excluded.add(String(id));
      if(result.status!=='repeat-complete'){
       if(result.status==='save-rejected'){
        const step=result.iterations?.at(-1);
        if(!step?.canSkipSave||step.reconciliationRequired||step.submitted||result.completed)throw Error(result.status);
        const response=step.response||{};
        const codes=[response.status,response.errorCode??response.code].filter(v=>v!=null).join(' / ');
        item.errors.push(where+' · '+describe(result.status)+(codes?' EA '+codes:''));
        break;
       }
       const unsafe=result.iterations?.some(step=>step.reconciliationRequired||step.execution||step.submitted||
        step.transition?.conflicts?.length||step.quote?.plans?.some(p=>/reject|timeout|unknown/.test(p.reason||'')));
       const repaired=result.iterations?.some(step=>step.transition?.saveRejections?.some(r=>r.retryClubOnly));
       if(unsafe||(result.spent&&!repaired)||result.completed||!canSkip(result.status))throw Error(result.status);
       item.errors.push(where+' · '+resultText(result));
      }
     }
     if(item.errors.length)break;
     item.roundsDone++;
    }
    active=null;
   }
  }catch(e){
   stopped=describe(e.message);
   if(active)active.errors.push(where+' · '+stopped);
  }finally{
   controls.forEach(([el,state])=>el.disabled=state);stop.disabled=true;
   if(began){
    report={type:'favorite-execution',completed:done,requested:total,spent,stopped,history,
     results:items.map(({set,rounds,roundsDone,sent,cost,errors})=>({setId:set.setId,title:set.title,rounds,roundsDone,sent,cost,errors}))};
    showSets([]);$('#repeatReport').disabled=false;
   }
   if(!declined){
    const complete=items.filter(item=>item.roundsDone===item.rounds).length;
    const headline=done+'/'+total+' kadro gönderildi · '+complete+'/'+items.length+' favori tamamlandı · '+spent+' coin.'+
     (stopped?' Sıra durdu. '+stopped:'');
    note.textContent=headline;
    summarize(items,headline);
   }
  }
 };
 const runner=globalThis.FCSBCRepeatRunner.create({send,onProgress:value=>{report=structuredClone(value);$('#repeatStatus').textContent=value.completed+'/'+value.requested+' gönderim · '+value.spent+' coin · '+((value.status==='save-rejected'||reasons[value.status])?resultText(value):messages[value.status]||'İşlem durumu: '+value.status).replace(/\.$/,'')+'.';$('#repeatReport').disabled=false;}});
 $('#repeatCount').oninput=()=>{$('#repeatStart').textContent=$('#repeatCount').value+' kez çöz ve gönder';};
 $('#repeatStart').onclick=async()=>{
  if(runner.running)return;
  if(['#eaRun','#batchStart','#batchQueueStart'].some(s=>root.querySelector(s)?.disabled)){$('#repeatStatus').textContent=messages['execution-busy'];return;}
  const controls=[...root.querySelectorAll('button,input,select')].filter(el=>!box.contains(el)||fav.contains(el)||el===repeatAgain);
  const states=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);
  $('#repeatStart').disabled=true;$('#repeatCount').disabled=true;$('#repeatStop').disabled=false;
  let completedRun;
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
   const settings=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get('inventoryV7');
   const result=await runner.run({totwApproval,initialScreen:{status:snap.status,challengeId:snap.challengeId??null,title:snap.title??null},challengeId:snap.challengeId,count:Number($('#repeatCount').value),sourceMode:root.querySelector('#eaSourceMode')?.value||'auto',budget:Number(root.querySelector('#eaBudget')?.value),cap:Number(root.querySelector('#eaCap')?.value),excludedItemIds:(settings.inventoryV7?.records||[]).filter(p=>p.protection==='protected').map(p=>String(p.itemId))});
   completedRun=result;
   if(!result.iterations)$('#repeatStatus').textContent=messages[result.status]||result.status;
  }catch(error){$('#repeatStatus').textContent='İşlem sonucu alınamadı: '+(error.message||'bağlantı hatası')+'. EA görevini kontrol et.';}
  finally{controls.forEach((el,i)=>el.disabled=globalThis.FCSBCRuntime?.alive?.()===false||states[i]);$('#repeatStart').disabled=false;$('#repeatCount').disabled=false;$('#repeatStop').disabled=true;}
  if(completedRun)repeatSummary(completedRun);
 };
 $('#repeatStop').onclick=async()=>{try{await runner.cancel();$('#repeatStatus').textContent='Durdurma istendi; devam eden işlemin sonucu bekleniyor.';}catch{$('#repeatStatus').textContent='Durdurma yanıtı alınamadı. EA görevini kontrol et.';}};
 $('#repeatReport').onclick=()=>{if(!report)return;const blob=new Blob([JSON.stringify({...report,version:chrome.runtime.getManifest().version},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=report.type==='favorite-execution'?'fc-favori-kkg.json':'fc-tekrar-kkg.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
})();
