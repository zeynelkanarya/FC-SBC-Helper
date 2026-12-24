(()=>{
const pause=(ms,signal)=>new Promise((resolve,reject)=>{if(signal?.aborted)return reject(Error('Tarama durduruldu'));const cancel=()=>{clearTimeout(timer);reject(Error('Tarama durduruldu'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},ms);signal?.addEventListener('abort',cancel,{once:true});});
async function run({capture,signature,nextButton,signal,onProgress=()=>{},maxPages=100,delay=1800,timeout=12000,settleMs=600}){
 const seen=new Set();let pages=0;
 async function stable(differentFrom){
  const start=Date.now();let candidate='',since=0;
  while(Date.now()-start<timeout){
   if(signal?.aborted)throw Error('Tarama durduruldu');
   const current=signature();
   if(current&&current!==differentFrom){if(current!==candidate){candidate=current;since=Date.now();}if(Date.now()-since>=settleMs)return candidate;}else{candidate='';since=0;}
   await pause(100,signal);
  }
  return '';
 }
 while(pages<maxPages){
  if(signal?.aborted)return {pages,reason:'stopped'};
  const before=await stable();if(!before)return {pages,reason:'no-cards'};
  if(seen.has(before))return {pages,reason:'repeated-page'};
  await capture();seen.add(before);pages++;onProgress(pages);
  if(pages>=maxPages)return {pages,reason:'page-limit'};
  await pause(delay,signal);if(signature()!==before)return {pages,reason:'page-changed'};
  let next=nextButton();if(!next){await pause(600,signal);next=nextButton();}if(!next)return {pages,reason:'next-unavailable'};
  if(signature()!==before)return {pages,reason:'page-changed'};
  activate(next);if(!await stable(before))return {pages,reason:'page-timeout'};
 }
 return {pages,reason:'page-limit'};
}
function activate(button){
 const view=button.ownerDocument?.defaultView;
 if(!view?.MouseEvent||typeof button.dispatchEvent!=='function'){button.click();return;}
 const rect=button.getBoundingClientRect(),options={bubbles:true,cancelable:true,view,button:0,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2};
 if(view.PointerEvent)button.dispatchEvent(new view.PointerEvent('pointerdown',{...options,pointerId:1,pointerType:'mouse',isPrimary:true,buttons:1}));
 button.dispatchEvent(new view.MouseEvent('mousedown',{...options,buttons:1}));
 if(view.PointerEvent)button.dispatchEvent(new view.PointerEvent('pointerup',{...options,pointerId:1,pointerType:'mouse',isPrimary:true,buttons:0}));
 button.dispatchEvent(new view.MouseEvent('mouseup',{...options,buttons:0}));
 button.click();
}
function controls(document){
 return [...document.querySelectorAll('button,[role="button"]')].filter(e=>{
  const label=(e.getAttribute('aria-label')||e.title||e.textContent||'').trim(),classes=String(e.className||'');
  return e.getClientRects().length&&(/(?:paging|pagination|(?:^|\s)(?:next|prev)(?:\s|$))/i.test(classes)||/^(?:next|previous|sonraki|önceki|ileri|geri)(?:\s+sayfa)?$/i.test(label));
 });
}
function findNext(document){
 const candidates=controls(document).filter(e=>!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&!e.classList.contains('disabled'));
 const matches=candidates.filter(e=>/^(?:next|sonraki|ileri)(?:\s|$)/i.test((e.getAttribute('aria-label')||e.title||e.textContent||'').trim())||e.classList.contains('next')||e.classList.contains('ut-paging-button-control--next'));
 return matches.length===1?matches[0]:null;
}
const api={run,findNext,controls,activate};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCPagination=api;
})();
