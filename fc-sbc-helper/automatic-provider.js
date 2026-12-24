/* Owns one inactive source tab per EA request; never changes the user's active tab. */
(()=>{
const indexURL='https://www.futbin.com/27/squad-building-challenges/squads';
function create(chrome,{pause=ms=>new Promise(r=>setTimeout(r,ms)),now=()=>Date.now(),timeout=120000}={}){
 const jobs=new Map();
 function status(tabId){const job=jobs.get(tabId);return job?{status:job.stage,contextKey:job.context.key}:null;}
 function cancel(tabId,key){const job=jobs.get(tabId);if(job&&(!key||job.context.key===key)){job.cancelled=true;return true;}return false;}
 async function start(tabId,context){
  const previous=jobs.get(tabId);if(previous&&!previous.done&&previous.context.key===context.key)return previous.promise;
  if(previous&&!previous.done)previous.cancelled=true;
  const job={context,stage:'finding-challenge',cancelled:false,startedAt:now(),sourceTab:null,done:false,metadata:new Map()};jobs.set(tabId,job);
  const check=()=>{if(job.cancelled)throw Error('cancelled');if(now()-job.startedAt>timeout)throw Error('source-timeout');};
  async function navigate(url){check();if(job.sourceTab==null&&previous?.done&&previous.needsVerification&&previous.sourceTab!=null){try{const retained=await chrome.tabs.get(previous.sourceTab);if(['https://www.futbin.com','https://futbin.com'].includes(new URL(retained.url).origin))job.sourceTab=previous.sourceTab;}catch{}}if(job.sourceTab==null){const tab=await chrome.tabs.create({url,active:false});job.sourceTab=tab.id;}else await chrome.tabs.update(job.sourceTab,{url,active:false});for(let n=0;n<60;n++){check();const tab=await chrome.tabs.get(job.sourceTab);if(tab.status==='complete'&&tab.url&&new URL(tab.url).pathname===new URL(url).pathname&&new URL(tab.url).search===new URL(url).search){await pause(500);return;}await pause(250);}throw Error('source-timeout');}
  async function read(stage){
   check();await chrome.scripting.executeScript({target:{tabId:job.sourceTab},files:['identity-hint.js','provider-core.js','futbin-data.js','futbin-state.js','futbin-card.js','futbin-reader.js','futbin-discovery.js']});
   let stateCards=[],stateSolution=null,stateDiagnostics=null;
   if(stage==='capture'){
    const [links]=await chrome.scripting.executeScript({target:{tabId:job.sourceTab},func:()=>[...new Set([...document.querySelectorAll('a[href]')].map(a=>globalThis.FCSBCProvider.cardURL(a.href||a.getAttribute('href'))).filter(Boolean))]});
    await chrome.scripting.executeScript({target:{tabId:job.sourceTab},world:'MAIN',files:['futbin-state.js']});
    const [state]=await chrome.scripting.executeScript({target:{tabId:job.sourceTab},world:'MAIN',func:(ids,expected)=>{
     const roots=[globalThis.players,globalThis.squadPlayers,globalThis.squadData,globalThis.squad];
     return {cards:globalThis.FCSBCFutbinState.read(roots,ids),solution:globalThis.FCSBCFutbinState.squad(roots,location.href,expected),diagnostics:roots.map((r,index)=>({source:['players','squadPlayers','squadData','squad'][index],present:r!=null,type:Array.isArray(r)?'array':typeof r,keys:r&&typeof r==='object'?Object.keys(r).slice(0,15):[]}))};
    },args:[links?.result||[],context.expectedPlayers]});stateCards=state?.result?.cards||[];stateSolution=state?.result?.solution||null;stateDiagnostics=state?.result?.diagnostics||null;
   }
   const result=await chrome.scripting.executeScript({target:{tabId:job.sourceTab},func:(phase,task,cards,stateSolution)=>{
    if(phase==='directory')return globalThis.FCSBCDiscovery.directory(document,task,location.href);
    if(phase==='group'){if(globalThis.FCSBCDiscovery.access(document))return {status:'access-check'};if(!globalThis.FCSBCDiscovery.names(task).includes(globalThis.FCSBCDiscovery.normalize(document.querySelector('h1')?.textContent)))return {status:'challenge-title-mismatch'};return globalThis.FCSBCDiscovery.challenge(document,task);}
    if(phase==='challenge')return globalThis.FCSBCDiscovery.challenge(document,task);
    if(phase==='solutions')return globalThis.FCSBCDiscovery.solutions(document,task);
    if(globalThis.FCSBCDiscovery.access(document))return {status:'access-check'};
    return globalThis.FCSBCFutbinReader.collect(document,location.href,{expectedPlayers:task.expectedPlayers,stateCards:cards,stateSolution});
   },args:[stage,{title:context.title,expectedPlayers:context.expectedPlayers,platform:context.platform,excludedSolutionIds:context.excludedSolutionIds||[]},stateCards,stateSolution]});const page=result[0]?.result||{status:'source-empty'};
   if(stage==='capture'&&stateDiagnostics)page.diagnostics={...page.diagnostics,publicState:stateDiagnostics};
   if(stage==='capture'&&page.status==='captured'){
    const requests=[...new Map(page.solution.slots.filter(s=>!s.resourceId&&!s.identityHint&&/^\d+$/.test(s.providerId||'')&&!job.metadata.has(s.providerId)).map(s=>[s.providerId,{providerId:s.providerId}])).values()];
    if(job.metadataBlocked)for(const request of requests)job.metadata.set(request.providerId,{providerId:request.providerId,status:'skipped-access-check'});
    if(requests.length&&!job.metadataBlocked){job.stage='resolving-card-identities';const [enrichment]=await chrome.scripting.executeScript({target:{tabId:job.sourceTab},func:requests=>globalThis.FCSBCFutbinCard.resolve(requests),args:[requests]});for(const item of Array.isArray(enrichment?.result)?enrichment.result:[]){job.metadata.set(item.providerId,item);if(['access-check','rate-limited'].includes(item.status))job.metadataBlocked=true;}check();}
    page.solution.slots=page.solution.slots.map(slot=>{const result=job.metadata.get(slot.providerId);if(result?.status==='identity-hint-found'){const card=result.card;if(slot.rating!=null&&card.rating!==slot.rating)return {...slot,identityConflict:true};return {...slot,rating:card.rating,identityHint:card.identityHint};}if(result?.status!=='identity-found')return slot;const card=result.card,conflict=slot.rating!=null&&card.rating!=null&&slot.rating!==card.rating;return {...slot,resourceId:card.resourceId,name:card.name||slot.name,rating:card.rating??slot.rating,identityConflict:slot.identityConflict||conflict};});
    page.solution.resolved=page.solution.slots.every(s=>s.resourceId&&!s.identityConflict);page.diagnostics={...page.diagnostics,metadata:page.solution.slots.map(s=>({providerId:s.providerId,status:job.metadata.get(s.providerId)?.status||(s.identityHint&&!s.resourceId?'ea-database-check-pending':'source-field'),diagnostics:job.metadata.get(s.providerId)?.diagnostics})),resolvedIdentityCount:page.solution.slots.filter(s=>s.resourceId&&!s.identityConflict).length};
   }
   if(page.status==='access-check'){job.needsVerification=true;page.diagnostics={...page.diagnostics,stage,verificationRequired:true};}return page;
  }
  async function waitRead(phase){let result;const attempts=phase==='capture'?40:16;for(let i=0;i<attempts;i++){check();result=await read(phase);if(['access-check','solutions-exhausted'].includes(result.status)||['challenge-title-mismatch','group-page-found','directory-next-page','challenge-found','ambiguous-challenge','solutions-found','solutions-page-found','captured'].includes(result.status))return result;await pause(500);}return result;}
  job.promise=(async()=>{const captured=[],diagnostics=[];try{
   let groupURL=null;await navigate(indexURL);let found=await waitRead('challenge');
   if(found.status==='challenge-not-found'&&context.groupURL){await navigate(context.groupURL);found=await waitRead('group');diagnostics.push({stage:'verified-group',status:found.status,url:context.groupURL});if(found.status==='challenge-found')groupURL=context.groupURL;}
   if(found.status==='challenge-not-found'){
    let url='https://www.futbin.com/27/squad-building-challenges';const visited=new Set();
    while(url&&!visited.has(url)){visited.add(url);job.stage='finding-challenge-directory';await navigate(url);const entry=await waitRead('directory');diagnostics.push({stage:'directory',status:entry.status,url});if(entry.status==='access-check')return {status:'access-check',diagnostics,solutions:[]};if(entry.status==='ambiguous-challenge')return {status:entry.status,diagnostics,solutions:[]};if(entry.status==='group-page-found'){await navigate(entry.url);found=await waitRead('group');if(found.status==='challenge-found')groupURL=entry.url;break;}url=entry.status==='directory-next-page'?entry.url:null;}
   }
   if(found.status!=='challenge-found')return {status:found.status,diagnostics:[...diagnostics,found],solutions:[]};job.providerChallengeId=found.providerChallengeId;job.stage='finding-solutions';
   await navigate(found.url);let listed=await waitRead('solutions');if(listed.status==='solutions-page-found'){await navigate(listed.url);listed=await waitRead('solutions');}if(listed.sortURL){await navigate(listed.sortURL);listed=await waitRead('solutions');}if(listed.status!=='solutions-found')return {status:listed.status,diagnostics:[listed],solutions:[]};
   for(const [index,link]of [...new Map(listed.solutions.map(s=>[s.solutionId,s])).values()].slice(0,3).entries()){
    check();job.stage='reading-solution-'+(index+1);await navigate(link.url);const result=await waitRead('capture');diagnostics.push({solutionId:link.solutionId,status:result.status,listedPrice:link.price??null,platform:listed.platform||link.platform||context.platform||null,selection:'lowest-listed-three',diagnostics:result.diagnostics});
    if(result.status==='access-check')return {status:'access-check',diagnostics,solutions:captured};
    if(result.status==='captured'&&result.solution.slots.length===context.expectedPlayers)captured.push(result.solution);
    if(job.metadataBlocked)break;
   }
   check();return {status:captured.length?'solutions-captured':'reader-unavailable',providerChallengeId:job.providerChallengeId,verifiedGroupLink:groupURL&&captured.length?{game:27,title:context.title,expectedPlayers:context.expectedPlayers,url:groupURL}:null,solutions:captured,diagnostics};
  }catch(error){return {status:captured.length&&error.message!=='cancelled'?'solutions-captured':['cancelled','source-timeout'].includes(error.message)?error.message:'source-error',providerChallengeId:job.providerChallengeId,partial:captured.length>0,solutions:error.message==='cancelled'?[]:captured,diagnostics:[...diagnostics,{stage:job.stage,errorName:error.name,reason:error.message==='source-timeout'?'source-timeout':'source-error'}]};}
  finally{job.done=true;job.stage=job.cancelled?'cancelled':'finished';if(job.sourceTab!=null&&!job.needsVerification)try{await chrome.tabs.remove(job.sourceTab);}catch{}}})().then(result=>({...result,contextKey:context.key}));return job.promise;
 }
 chrome.tabs.onRemoved?.addListener(tabId=>{if(jobs.has(tabId)){cancel(tabId);jobs.delete(tabId);}});
 return {start,status,cancel};
}
const api={create};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCAutomaticProvider=api;
})();
