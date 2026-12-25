(()=>{
 const root=document.getElementById('fc-sbc-helper-panel')?.shadowRoot;
 if(!root||!globalThis.FCSBCRepeatRunner)return;
 const box=document.createElement('details');box.id='repeatPanel';
 box.innerHTML='<summary><b>Tekrarlı KKG · çöz ve gönder</b></summary><p>Tekrarlanabilir görevin kadro ekranını aç. Her turda kadro yeniden çözülür ve otomatik gönderilir. Gönderilen kartlar tüketilir; işlem geri alınamaz.</p><label>Tekrar sayısı <input id="repeatCount" type="number" min="1" max="100" step="1" value="30"></label><p>KKG panelindeki kaynak ve kart koruma tercihleri kullanılır. Alış açıksa bütçe bütün tekrarların toplam sınırıdır. Çözüm kulüpten ve gerekirse EA pazarından aranır.</p><button id="repeatStart">30 kez çöz ve gönder</button><button id="repeatStop" disabled>Durdur</button><p id="repeatStatus" role="status">Gönderimden sonra bir sonraki tur başlar. Hata gelirse durur.</p><button id="repeatReport" disabled>Tekrar raporunu indir</button>';
 root.querySelector('section').append(box);
 const $=s=>box.querySelector(s);let report=null;
 const messages={'totw-approval-required':'Bu görev için TOTW izni gerekiyor. İşlem durdu.','totw-mismatch':'TOTW adedi doğrulanamadı.','totw-missing':'Uygun TOTW bulunamadı. Reyting ve fiyat sınırlarını kontrol et.','club-rejected':'EA kulüp okuma isteğini reddetti. Ayrıntılar tekrar raporunda','club-incomplete':'Kulüp taraması tamamlanamadı. Eksik listeyle çözüm bulunamadı','insufficient-eligible-cards':'Mevcut koruma ayarlarıyla yeterli uygun kart kalmadı','repeat-submit-conflict':'EA gönderimi reddetti (409). Başka kadrolarda kullanılan oyuncuları kontrol et. Ayrıntılar tekrar raporunda','submit-rejected':'EA kadroyu kabul etmedi. Ret kodu tekrar raporunda','repeat-set-unavailable':'EA görev listesini yeniledi ancak aynı KKG grubu bulunamadı. Tekrar durdu','repeat-sets-rejected':'EA görev listesi yenilemesini reddetti. Tekrar durdu','repeat-sets-timeout':'EA görev listesini zamanında yenileyemedi. Tekrar durdu','repeat-screen-unavailable':'Görev kadrosu görünmüyor. Açık bir ödül penceresi varsa kapat ve aynı görevin kadro ekranını aç','starting':'Görev ekranı kontrol ediliyor…','repeat-squad-mismatch':'Kaydedilen kartlarla açık yuvalar eşleşmedi. Gönderim yapılmadı. Ayrıntılar tekrar raporunda','club-policy-changed':'Kart koruma kontrolü gönderimi durdurdu. Ayrıntılar tekrar raporunda','repeat-complete':'Tekrarlar tamamlandı.','repeat-submitted':'Gönderim doğrulandı.','repeat-working':'Kadro çözülüyor, dolduruluyor ve gönderiliyor…','repeat-not-supported':'Tekrarlanabilir tek bir KKG’nin kadro ekranını aç.','repeat-service-unavailable':'EA tekrar/gönderim servisi bu ekranda kullanılamıyor.','repeat-count-invalid':'1–100 arasında tam sayı gir.','submit-outcome-unknown':'Gönderimin sonucu belirsiz. Tekrar başlatmadan EA görevini kontrol et.','execution-reconciliation-required':'Önceki işlemin sonucu belirsiz; EA görevini ve kulübünü kontrol et.','repeat-limit-reached':'EA görevin tamamlandığını veya tekrar sınırına ulaşıldığını bildiriyor.','challenge-changed':'Açık görev değişti; işlem durdu.','budget-required':'Üstte toplam alış bütçesini ve kart sınırını gir.','over-budget':'Toplam tekrar bütçesi doldu.','cancelled':'Durduruldu. Doğrulanmış gönderimler geri alınmaz.','market-rejected':'EA pazar isteğini reddetti; işlem durdu.','execution-busy':'Önce devam eden işlemin bitmesini bekle.'};
 const send=async(action,request)=>{const result=await chrome.runtime.sendMessage({type:'fc-sbc-ea-'+action,request});if(!result)throw Error('repeat-response-unknown');return result;};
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
