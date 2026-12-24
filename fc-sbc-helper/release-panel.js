(()=>{
const panel=document.getElementById('fc-sbc-helper-panel')?.shadowRoot;
const popup=location.protocol==='chrome-extension:';
if(!popup&&!panel)return;
const box=document.createElement('div'),message=document.createElement('span'),link=document.createElement('a'),button=document.createElement('button');
box.style.cssText='box-sizing:border-box;width:100%;max-width:300px;font:13px/1.45 system-ui;color:#eef6ff;border-radius:10px;background:#102333;border:1px solid #48dfbc;padding:11px;margin:0 0 8px';

link.target='_blank';link.rel='noopener noreferrer';link.textContent='Yeni sürümü indir ↓';
link.style.cssText='display:block;text-align:center;background:#51e4c3;color:#092333;border-radius:7px;margin-top:8px;padding:8px;font-weight:700;text-decoration:none';
box.append(message);
if(popup){
 document.querySelector('h2').after(box);
 button.textContent='Güncellemeleri kontrol et';
 button.onclick=()=>check(true);box.append(button);
}else{box.hidden=true;panel.prepend(box);}
let busy=false;
async function check(force=false){
 if(busy)return;
 busy=true;button.disabled=true;
 if(popup)message.textContent='Güncelleme kontrol ediliyor…';
 try{
  const result=await chrome.runtime.sendMessage({type:'fc-sbc-release',force});
  if(!result||result.failed&&!result.available)throw Error();
  link.remove();
  box.hidden=!popup&&!result.available;
  if(result.available){
   if(new URL(result.download).origin!=='https://github.com')throw Error();
   link.href=result.download;
   message.textContent='Yeni sürüm var · '+result.latest+' (yüklü '+result.current+'). ZIP’i aynı klasöre çıkarıp Chrome’da uzantıyı yeniden yükle.';
   if(result.managed)message.textContent='Yeni sürüm var · '+result.latest+'. Chrome açıkken EA Web App sekmelerini kapat. Windows güncelleyicisi otomatik yükleyecek.';
   else box.append(link);
  }else message.textContent='Sürümün güncel · '+result.current;
 }catch{link.remove();box.hidden=!popup;if(popup)message.textContent='GitHub kontrol edilemedi. Biraz sonra tekrar dene.';}
 finally{button.disabled=false;busy=false;}
}
check();
if(!popup){
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check();});
 setInterval(()=>{if(!document.hidden)check();},1800000);
}
})();
