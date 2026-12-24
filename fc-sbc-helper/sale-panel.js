
(()=>{
 const host=document.createElement('div');
 const root=host.attachShadow({mode:'open'});
 const style=document.createElement('style');
 style.textContent=':host{position:fixed;right:24px;bottom:24px;z-index:20;width:min(320px,calc(100vw - 32px));color:#eef6ff;font:14px system-ui}details{padding:14px;background:#142333;border:1px solid #527088;border-radius:14px;box-shadow:0 8px 28px #0006}summary{cursor:pointer;font-weight:700}button{margin:4px 0;padding:9px 12px;cursor:pointer;border:0;border-radius:8px}#salePreview,#saleApply{width:100%;background:#8ee4dc;color:#102434;font-weight:700}button:disabled{opacity:.45;cursor:default}ol{max-height:160px;overflow:auto;padding-left:22px}[hidden]{display:none!important}@media(max-width:720px){:host{right:12px;bottom:12px}}';
 root.append(style);
 const sale=document.createElement('details');
 sale.innerHTML='<summary><b>Toplu satış</b></summary><p>EA ortalamasına göre 1 saatlik ilan önerisi.</p><button id="salePreview">Fiyatları önizle</button> <button id="saleApply" disabled>Listedekileri satışa koy</button> <button id="saleStop" disabled>Durdur</button><p id="saleStatus"></p><details id="saleBreakdown" hidden><summary>Tüm oyuncuları ve fiyatları gör</summary><ol id="saleRows"></ol></details>';
 root.append(sale);
 function mount(){
  const view=document.querySelector('.ut-transfer-list-view');
  if(view&&host.parentElement!==view)view.prepend(host);
 }
 mount();
 new MutationObserver(mount).observe(document.documentElement,{subtree:true,childList:true});
 const preview=sale.querySelector('#salePreview'),apply=sale.querySelector('#saleApply'),stop=sale.querySelector('#saleStop'),status=sale.querySelector('#saleStatus'),rows=sale.querySelector('#saleRows');
 const breakdown=sale.querySelector("#saleBreakdown");
 let token;
 const send=(action,request)=>chrome.runtime.sendMessage({type:'fc-sbc-ea-'+action,request});
 stop.onclick=()=>send('cancel');
 preview.onclick=async()=>{
  token=null;preview.disabled=apply.disabled=true;rows.replaceChildren();breakdown.hidden=true;breakdown.open=false;status.textContent='Transfer listesi okunuyor…';
  try{
   const result=await send('sale-preview');
   if(result.status!=='sale-preview-ready'){status.textContent='Önizleme alınamadı ('+result.status+').';return;}
   for(const card of result.rows){const li=document.createElement('li');li.textContent=card.name+' · Başlangıç '+card.bid+' · Hemen Al '+card.buy;rows.append(li);}
   status.textContent=result.rows.length+' oyuncu hazır. '+result.skipped.length+' oyuncunun fiyatı veya fiyat aralığı okunamadı.';
   if(result.rows.length){token=result.token;apply.textContent=result.rows.length+" oyuncuyu listele";apply.disabled=false;breakdown.hidden=false;}
  }catch{status.textContent='Transfer listesi okunamadı.';}finally{preview.disabled=false;}
 };
 apply.onclick=async()=>{
  if(!token)return;
  const approved=token;token=null;preview.disabled=apply.disabled=true;stop.disabled=false;status.textContent='İlanlar sırayla açılıyor…';
  try{
   const result=await send('sale-list',{token:approved});
   status.textContent=(result.listed?.length||0)+' ilan açıldı. '+(result.status==='sale-complete'?'İşlem tamamlandı.':'İşlem durdu ('+result.status+'). '+(result.failed?result.failed+'. ':'')+(result.details?.status!=null?'EA durum kodu '+result.details.status+'. ':'')+(result.details?.errorCode!=null||result.details?.code!=null?'EA hata kodu '+(result.details.errorCode??result.details.code)+'. ':'')+' EA transfer listesini kontrol edip yeni önizleme al.');
  }catch{status.textContent='İşlem sonucu alınamadı. EA transfer listesini kontrol et.';}
  finally{preview.disabled=false;stop.disabled=true;}
 };
})();
