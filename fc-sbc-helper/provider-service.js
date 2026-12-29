/* Shared local save/import path for popup and visible in-page controls. */
(()=>{
async function select(context,{now=Date.now()}={}){
 if(context?.status!=='preview-context'||context.game!==27||typeof context.key!=='string'||!context.key||!context.requirements?.requirements?.some(r=>r.key==='players'&&r.operator==='exact'))throw Error('KKG başlığı ve tam oyuncu sayısı okunamadı. Önce bir kadro görevi aç.');
 const selected={...context,selectedAt:new Date(now).toISOString()};await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({activeChallengeV1:selected});return selected;
}
async function capture(captured,{now=Date.now(),context:providedContext}={}){
 if(captured?.status!=='captured')return {status:'reader-diagnostics',report:{version:'0.27.12',type:'futbin-reader-diagnostics',...captured}};
 const saved=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['activeChallengeV1','providerSolutionsV1','providerBindingsV1','inventoryV7','catalogV1']),context=providedContext||saved.activeChallengeV1,time=providedContext?now:Date.parse(context?.selectedAt);
 if(!context?.key||!Number.isFinite(time)||time>now+60000||now-time>7200000)throw Error('Önce EA panelinde Bu KKG için FUTBIN çözümü seç düğmesine bas.');
 const catalog=globalThis.FCSBCCatalog.validate(saved.catalogV1||[]),solution=globalThis.FCSBCProvider.resolve(captured.solution,catalog),expected=context.requirements.requirements.filter(r=>r.key==='players'&&r.operator==='exact');
 if(!expected.length||expected.some(r=>r.value!==solution.slots.length))throw Error('Çözüm oyuncu sayısı seçilen KKG ile uyuşmuyor; bağlantı kaydedilmedi.');
 const solutions=(saved.providerSolutionsV1||[]).filter(s=>s.solutionId!==solution.solutionId);solutions.push(solution);
 const bindings=(saved.providerBindingsV1||[]).filter(b=>!(b.contextKey===context.key&&b.solutionId===solution.solutionId));bindings.push({contextKey:context.key,title:context.title,solutionId:solution.solutionId,bindingStatus:'fingerprint-only'});
 await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({providerSolutionsV1:solutions.slice(-100),providerBindingsV1:bindings.slice(-200)});
 const preview=globalThis.FCSBCProvider.preview(solution,saved.inventoryV7?.records||[],{now});return {status:'saved',context,solution,preview,report:{version:'0.27.12',type:'futbin-club-preview',context,solution,preview}};
}
const automaticJobs=new Map();
function automatic(context,{onStatus=()=>{}}={}){
 const existing=automaticJobs.get(context?.key);if(existing){existing.listeners.add(onStatus);return existing.promise;}
 const job={listeners:new Set([onStatus]),promise:null};
 job.promise=runAutomatic(context,{onStatus:status=>{for(const listener of job.listeners)try{listener(status);}catch{}}}).finally(()=>{if(automaticJobs.get(context?.key)===job)automaticJobs.delete(context?.key);});
 automaticJobs.set(context?.key,job);return job.promise;
}
async function runAutomatic(context,{onStatus}){
 await select(context);let timer;
 try{
  timer=setInterval(()=>{try{chrome.runtime.sendMessage({type:'fc-sbc-auto-status'}).then(value=>onStatus(value.status)).catch(()=>{});}catch{}},1000);
  const settings=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['platform','futbinPricePlatform']),native=globalThis.document?.documentElement?.getAttribute?.('data-fc-sbc-market-platform'),value=['pc','console'].includes(native)?native:['pc','console'].includes(settings.futbinPricePlatform)?settings.futbinPricePlatform:settings.platform,platform=value==='pc'?'pc':['ps','xbox','console'].includes(value)?'console':null;
  const result=await chrome.runtime.sendMessage({type:'fc-sbc-auto-futbin',context:{...context,platform}});
  if(result?.status!=='solutions-captured'||!Array.isArray(result.solutions)||!result.solutions.length||(result.contextKey!=null&&result.contextKey!==context.key))return {...result,report:{version:'0.27.12',type:'automatic-futbin-diagnostics',context,status:result?.status||'source-empty',diagnostics:result?.diagnostics||[]}};
  const imports=[];for(const solution of result.solutions.slice(0,5))imports.push(await capture({status:'captured',solution},{context}));
  const current=await (globalThis.FCSBCAccountStorage||chrome.storage.local).get(['providerBindingsV1']),fresh=new Set(imports.map(i=>i.solution.solutionId));
  await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({providerBindingsV1:(current.providerBindingsV1||[]).filter(b=>b.contextKey!==context.key||fresh.has(b.solutionId))});
  return {status:'saved',imports,report:{version:'0.27.12',type:'automatic-futbin-preview',context,providerChallengeId:result.providerChallengeId,imports:imports.map(i=>i.report),diagnostics:result.diagnostics}};
 }finally{if(timer)clearInterval(timer);}
}
const api={select,capture,automatic,pending:key=>automaticJobs.has(key)};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCProviderService=api;
})();
