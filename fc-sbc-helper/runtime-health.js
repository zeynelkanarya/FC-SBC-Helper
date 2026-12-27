(()=>{
const reloadText='Eklenti güncellendi. Devam etmek için bu sayfayı yenile.';
const invalidated=error=>/extension context invalidated|context.*invalidated/i.test(String(error?.message||error||''));
function message(error){return invalidated(error)?reloadText:String(error?.message||error||'İşlem tamamlanamadı.');}
function alive(){try{return typeof chrome!=='undefined'&&typeof chrome.runtime?.id==='string'&&!!chrome.runtime.id;}catch{return false;}}
function notice(document){
 if(document.getElementById('fc-sbc-reload-notice'))return;
 const host=document.createElement('div');host.id='fc-sbc-reload-notice';host.style.cssText='position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647';const root=host.attachShadow({mode:'open'});root.innerHTML='<style>div{background:#182b38;color:white;border:2px solid #4bd3c7;padding:14px;border-radius:10px;font:14px system-ui;max-width:480px}button{margin-left:10px;padding:8px;border:0;border-radius:5px;background:#197c75;color:white;cursor:pointer}</style><div>Eklenti güncellendi. Devam etmek için sayfayı yenile.<button>Sayfayı yenile</button></div>';root.querySelector('button').onclick=()=>globalThis.location.reload();document.documentElement.append(host);
}
function watch(document,onInvalidated=()=>{}){const timer=setInterval(()=>{if(!alive()){clearInterval(timer);onInvalidated();notice(document);}},1500);return ()=>clearInterval(timer);}
const api={invalidated,message,alive,notice,watch,reloadText};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCRuntime=api;
})();

(()=>{
 if(!globalThis.chrome?.runtime?.sendMessage||!globalThis.location)return;
 const ea=location.hostname==='www.ea.com';
 const message='Önce EA Web App’te tek bir hesap açıp sayfayı yenile.';
 const lookup=()=>chrome.runtime.sendMessage({type:'fc-sbc-account'}).catch(()=>null);
 let prefix,resolveReady;
 const ready=new Promise(resolve=>{resolveReady=resolve;});
 let reading=true,notice;
 function showReading(busy){
  if(!ea)return;
  reading=busy;
  const panel=document.getElementById('fc-sbc-helper-panel');
  if(!panel)return;
  panel.inert=busy;
  // Keep the status outside the inert panel so screen readers can announce it.
  if(!busy){notice?.remove();notice=null;return;}
  if(notice?.isConnected)return;
  notice=document.createElement('div');
  notice.id='fc-sbc-account-notice';
  notice.style.cssText='position:fixed;top:16px;left:50%;transform:translateX(-50%);width:max-content;max-width:92vw;z-index:2147483647;pointer-events:none';
  const root=notice.attachShadow({mode:'open'});
  root.innerHTML='<style>div{padding:12px 18px;border:1px solid #4bd3c7;border-radius:10px;background:#101b29;color:#eef6ff;box-shadow:0 4px 16px #0005;font:14px/1.5 system-ui;text-align:center}strong{display:block;color:#65ecdd}</style><div role="status" aria-live="polite" aria-atomic="true"><strong>Hesap bilgileri okunuyor…</strong>FC SBC Helper tuşları hesap doğrulanınca açılacak.</div>';
  document.documentElement.append(notice);
 }
 async function check(){
  const value=await lookup();
  if(value==='changed'||prefix&&value&&prefix!==value){
   if(ea){showReading(true);location.reload();}
   return null;
  }
  if(typeof value!=='string'||!/^ea27:\d+:$/.test(value))return null;
  if(!prefix){prefix=value;resolveReady(prefix);}
  return prefix;
 }
 async function monitor(){
  const current=await check();
  if(!ea&&!current){
   resolveReady(null);
   const output=document.getElementById('result');
   if(output){output.textContent=message;document.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);}
  }
  if(ea){
   showReading(!current);
   if(chrome.runtime?.id)setTimeout(monitor,current?3500:1200);
  }
 }
 const local=chrome.storage.local;
 async function get(keys){
  const scope=await ready;
  if(!scope)return {};
  const names=Array.isArray(keys)?keys:[keys];
  const saved=await local.get(names.map(k=>scope+k));
  return Object.fromEntries(names.filter(k=>scope+k in saved).map(k=>[k,saved[scope+k]]));
 }
 async function set(values){
  const scope=await check();
  if(!scope)throw Error(message);
  await local.set(Object.fromEntries(Object.entries(values).map(([k,v])=>[scope+k,v])));
 }
 function changes(values){
  return Object.fromEntries(Object.entries(values).filter(([k])=>prefix&&k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
 }
 const legacy=['clubPolicyV1','inventoryV7','inventoryV6','platform','budget','cap','clubSolveModeV1','futbinPricesEnabled','futbinPricePlatform','catalogV1','solutionsV1'];
 async function available(){
  if(!await ready)return false;
  const saved=await local.get([...legacy,'legacyOwnerV1']);
  return !saved.legacyOwnerV1&&legacy.some(k=>k in saved);
 }
 async function migrate(){
  await navigator.locks.request('fc-sbc-import',async()=>{
   if(!await available()||!await check())throw Error(message);
   const old=await local.get(legacy);
   await local.set({...Object.fromEntries(Object.entries(old).map(([k,v])=>[prefix+k,v])),legacyOwnerV1:prefix});
  });
  location.reload();
 }
 globalThis.FCSBCAccountStorage={get,set,changes,available,migrate,panelReady:()=>showReading(reading)};
 monitor();
})();
