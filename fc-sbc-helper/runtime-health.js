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
