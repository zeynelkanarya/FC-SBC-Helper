const automaticProvider=globalThis.FCSBCAutomaticProvider?.create(chrome);
const eaMutations=new Set(),eaBatchJobs=new Map(),eaBatchPolicies=new Map();let batchSequence=0;
const eaRepeatJobs=new Map();
let watchJob=null;
chrome.tabs?.onUpdated?.addListener((tabId,change)=>{if(change.status==='loading'){if(watchJob?.tabId===tabId)watchJob=null;eaBatchJobs.delete(tabId);eaBatchPolicies.delete(tabId);eaRepeatJobs.delete(tabId);}});
chrome.tabs?.onRemoved?.addListener(tabId=>{if(watchJob?.tabId===tabId)watchJob=null;eaBatchJobs.delete(tabId);eaBatchPolicies.delete(tabId);eaRepeatJobs.delete(tabId);});
const futbinPrices=globalThis.FCSBCFutbinPrices?.create({storage:chrome.storage?.local});
/* Extension-owned path for retrieving a sanitized MAIN-world snapshot. */
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
 if(!['fc-sbc-ea-club-scan','fc-sbc-ea-club-scan-stop','fc-sbc-ea-watch-names','fc-sbc-ea-watch-versions','fc-sbc-ea-watch-start','fc-sbc-ea-watch-tick','fc-sbc-ea-watch-stop','fc-sbc-ea-pack-list','fc-sbc-ea-pack-open','fc-sbc-ea-pack-stop','fc-sbc-read-club','fc-sbc-open-futbin','fc-sbc-auto-futbin','fc-sbc-auto-status','fc-sbc-auto-cancel','fc-sbc-ea-batch-list','fc-sbc-ea-batch-context','fc-sbc-ea-batch-resolve','fc-sbc-ea-batch-prepare','fc-sbc-ea-batch-fill','fc-sbc-ea-batch-solve','fc-sbc-ea-batch-cancel','fc-sbc-ea-batch-finish','fc-sbc-ea-sale-preview','fc-sbc-ea-sale-list','fc-sbc-ea-score-preview','fc-sbc-ea-score-select','fc-sbc-ea-favorites','fc-sbc-ea-repeat-start','fc-sbc-ea-repeat-step','fc-sbc-ea-status','fc-sbc-ea-prepare','fc-sbc-ea-execute','fc-sbc-ea-cancel','fc-sbc-ea-inspect','fc-sbc-ea-resolve','fc-sbc-ea-club-solve','fc-sbc-futbin-prices','fc-sbc-price-status'].includes(message?.type))return false;
 let valid=false;try{const url=new URL(sender.tab?.url||'');valid=url.protocol==='https:'&&url.hostname==='www.ea.com'&&/^\/ea-sports-fc\/ultimate-team\/web-app(?:\/|$)/.test(url.pathname)&&Number.isInteger(sender.tab.id)&&(sender.frameId??0)===0;}catch{}
 if(!valid){sendResponse({available:false,reason:'invalid-tab'});return false;}
 if(message.type==='fc-sbc-futbin-prices'){if(!futbinPrices){sendResponse({status:'price-service-unavailable',quotes:[]});return false;}futbinPrices.get(message.resourceIds,message.platform).then(sendResponse).catch(()=>sendResponse({status:'price-service-error',quotes:[]}));return true;}
 if(message.type==='fc-sbc-price-status'){(async()=>{const [hooks]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id,frameIds:[0]},world:'MAIN',func:()=>typeof globalThis.__FCSBCPriceRows==='function'?globalThis.__FCSBCPriceRows():{status:'hook-unavailable'}});return {hooks:hooks?.result||null,provider:await futbinPrices?.status()};})().then(sendResponse).catch(()=>sendResponse({status:'price-status-unavailable'}));return true;}
 if(message.type.startsWith('fc-sbc-ea-')){
  const action=message.type.slice('fc-sbc-ea-'.length),tabId=sender.tab.id;
  if(eaRepeatJobs.has(tabId)&&!['repeat-step','status','cancel'].includes(action)){sendResponse({status:'execution-busy'});return false;}
  if(action==='repeat-step'&&message.request?.repeatToken!==eaRepeatJobs.get(tabId)){sendResponse({status:'repeat-session-expired'});return false;}
  if(eaBatchJobs.has(tabId)&&!action.startsWith('batch-')&&!['status','cancel'].includes(action)){sendResponse({status:'execution-busy'});return false;}
  if(watchJob&&watchJob.tabId===tabId&&!['watch-stop','watch-tick','status'].includes(action)){sendResponse({status:'execution-busy'});return false;}
  const mutates=['club-scan','watch-names','watch-versions','watch-start','watch-tick','favorites','pack-list','pack-open','repeat-start','repeat-step','score-select','score-preview','sale-preview','sale-list','batch-list','batch-context','batch-resolve','batch-fill','batch-prepare','batch-solve','prepare','execute','inspect','resolve','club-solve'].includes(action);if(mutates&&eaMutations.has(tabId)){sendResponse({status:'execution-busy'});return false;}if(mutates)eaMutations.add(tabId);
  (async()=>{
   const scope=globalThis.fcAccountScope?await globalThis.fcAccountScope(sender):'';
   if(scope===null)return {status:'account-unavailable'};
   const readPolicy=async()=>({clubPolicyV1:(await chrome.storage.local.get(scope+'clubPolicyV1'))[scope+'clubPolicyV1']});
   if(action.startsWith('watch-')){
    const req=message.request||{},key=req.key,target={tabId,frameIds:[0]};
    const owner=()=>watchJob?.tabId===tabId&&watchJob.key===key;
    if(action==='watch-start'){
     if(watchJob||typeof key!=='string'||!key)return {status:'execution-busy'};
     watchJob={tabId,key};
    }
    if(action==='watch-tick'&&!owner())return {status:'stopped'};
    const journal='marketWatchPending';
    let pending=false,result;
    try{
     if(action==='watch-start'&&(await chrome.storage.local.get(journal))[journal]&&!req.reviewed)return result={status:'review-required'};
     if(action==='watch-start'&&req.reviewed)await chrome.storage.local.remove(journal);
     if(action==='watch-tick'){
      await chrome.storage.local.set({[journal]:{version:req.version,startedAt:Date.now()}});
      pending=true;
     }
     if(action==='watch-names')await chrome.scripting.executeScript({target,world:'MAIN',files:['ea-actions.js']});
     const [reply]=await chrome.scripting.executeScript({target,world:'MAIN',func:(a,r)=>{
      if(!globalThis.FCSBCEAActionFactory)return {status:'reload'};
      globalThis.FCSBCMarketWatch??=globalThis.FCSBCEAActionFactory(globalThis);
      return globalThis.FCSBCMarketWatch.monitor(a,r);
     },args:[action,req]});
     result=reply?.result||{status:pending?'purchase-outcome-unknown':'reload'};
     if(pending&&result.status!=='purchase-outcome-unknown')await chrome.storage.local.remove(journal);
     return result;
    }catch{return result={status:pending?'purchase-outcome-unknown':'reload'};}
    finally{if(owner()&&result?.status!=='watching')watchJob=null;}
   }
   if(action.startsWith('pack-')){
    try{
     const target={tabId,frameIds:[0]};
     await chrome.scripting.executeScript({target,world:'MAIN',files:['ea-packs.js']});
     const [response]=await chrome.scripting.executeScript({target,world:'MAIN',func:(a,id,animate,refresh,transferPlayers)=>globalThis.FCSBCPacks(a,{id,animate,refresh,transferPlayers}),args:[action,message.request?.id??null,message.request?.animate===true,message.request?.refresh===true,message.request?.transferPlayers===true]});
     return response?.result||{status:'unknown'};
    }catch{return {status:'unknown'};}
   }
   if(action.startsWith('batch-')){
    if(action==='batch-list'){if(eaBatchJobs.has(tabId))return {status:'execution-busy'};eaBatchJobs.set(tabId,String(++batchSequence)+'-'+Date.now());}
    else if(!eaBatchJobs.has(tabId)||message.request?.batchToken!==eaBatchJobs.get(tabId))return {status:'batch-session-expired'};
    try{
     if(action==='batch-list'){const saved=await readPolicy();eaBatchPolicies.set(tabId,saved.clubPolicyV1||{});}
     await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},world:'MAIN',files:['rules.js','identity-hint.js','solver.js','club-policy.js','ea-actions.js','ea-batch.js']});
     let request=message.request||{};if(['batch-prepare','batch-solve','batch-fill'].includes(action))request={...request,clubPolicy:eaBatchPolicies.get(tabId)||{}};
     const batchJournal='eaExecutionJournalV1:'+tabId;
     if(action==='batch-fill'){
      const existing=await chrome.storage.local.get(batchJournal);
      if(existing[batchJournal]?.state==='pending')return {status:'execution-reconciliation-required'};
      const policy=await readPolicy();
      request={...request,clubPolicy:policy.clubPolicyV1||{}};
      await chrome.storage.local.set({[batchJournal]:{state:'pending',startedAt:new Date().toISOString()}});
     }
     const [response]=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},world:'MAIN',func:(action,request)=>{const engine=globalThis.FCSBCEABatch;if(!engine)return {status:'batch-engine-unavailable'};if(action==='batch-list')return engine.list(request);if(action==='batch-context')return engine.context(request);if(action==='batch-fill')return engine.fill(request);if(['batch-cancel','batch-finish'].includes(action))return engine.cancel();return engine.run(action.slice(6),request);},args:[action,request]});
     const result=response?.result||{status:'ea-empty-result'};
     if(action==='batch-fill'&&response?.result&&!['purchase-outcome-unknown','purchase-timeout','ea-empty-result'].includes(result.status))await chrome.storage.local.set({[batchJournal]:{state:'finished',status:result.status}});
     if(action==='batch-list'){if(result.status==='batch-list-ready')result.batchToken=eaBatchJobs.get(tabId);else {eaBatchJobs.delete(tabId);eaBatchPolicies.delete(tabId);}}return result;
    }catch{if(action==='batch-list'){eaBatchJobs.delete(tabId);eaBatchPolicies.delete(tabId);}return {status:'ea-script-failed'};}
    finally{if(['batch-cancel','batch-finish'].includes(action)){eaBatchJobs.delete(tabId);eaBatchPolicies.delete(tabId);}}
   }
   if(action==='prepare'){

    const input=message.request;
    if(!input||!Number.isSafeInteger(input.budget)||input.budget<=0||!Number.isSafeInteger(input.cap)||input.cap<=0||!/^\d+$/.test(String(input.challengeId||''))||!Array.isArray(input.solutions)||input.solutions.length<1||input.solutions.length>3)return {status:'invalid-execution-request'};
   }
   const journalKey='eaExecutionJournalV1:'+tabId;
   if(action==='execute'||action==='repeat-step'){
    if(typeof (action==='repeat-step'?message.request?.repeatToken:message.request?.token)!=='string'||String(action==='repeat-step'?message.request.repeatToken:message.request.token).length>100)return {status:'invalid-execution-request'};
    const stored=await chrome.storage.local.get(journalKey);
    if(stored[journalKey]?.state==='pending')return {status:'execution-reconciliation-required'};
    await chrome.storage.local.set({[journalKey]:{state:'pending',startedAt:new Date().toISOString()}});
   }
   try{
    await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},world:'MAIN',files:['rules.js','identity-hint.js','solver.js','club-policy.js','ea-actions.js','ea-repeat.js']});
    let request=message.request||null;if(['repeat-start','repeat-step','prepare','club-solve','score-preview','score-select'].includes(action)){const savedPolicy=await readPolicy();request={...request,clubPolicy:savedPolicy.clubPolicyV1||{}};}
    const [response]=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},world:'MAIN',func:(action,request)=>{
     const engine=globalThis.FCSBCEAAction;if(!engine)return {status:'ea-capability-unavailable'};
     if(action==='club-scan')return engine.scanClub();
     if(action==='club-scan-stop')return engine.stopClubScan();
     if(action==='favorites')return engine.repeat('favorites',request);if(action==='repeat-start')return engine.repeat('start',request);if(action==='repeat-step')return engine.repeat('step',request);if(['sale-preview','sale-list'].includes(action))return engine.sale(action,request);if(action==='score-preview')return engine.scorePreview(request);if(action==='score-select')return engine.scoreSelect(request);if(action==='status')return engine.snapshot({includeClubPolicyPlayers:request?.includeClubPolicyPlayers===true});if(action==='cancel')return engine.cancel();if(action==='prepare')return engine.prepare(request);if(action==='execute')return engine.execute(request);if(action==='inspect')return engine.inspect(request);if(action==='resolve')return engine.resolveIdentities(request);if(action==='club-solve')return engine.solveClub(request);return {status:'invalid-execution-request'};
    },args:[action,request]});
    const result=response?.result||{status:'ea-empty-result'};
    if(action==='repeat-start'&&result.status==='repeat-ready')eaRepeatJobs.set(tabId,result.repeatToken);
    if(action==='cancel'||(action==='repeat-step'&&result.status!=='repeat-submitted'))eaRepeatJobs.delete(tabId);
    if(action==='execute'||action==='repeat-step'){
     await chrome.storage.local.set({[journalKey]:{state:result.reconciliationRequired||result.status==='submit-outcome-unknown'||result.status==='ea-empty-result'||result.status==='purchase-outcome-unknown'||result.purchases?.some(p=>!p.moved)?'pending':'finished',finishedAt:new Date().toISOString(),result}});
    }return result;
   }catch{return {status:['execute','repeat-step'].includes(action)?'execution-reconciliation-required':'ea-script-failed'};}
  })().then(sendResponse).catch(()=>sendResponse({status:'ea-storage-failed'})).finally(()=>{if(mutates)eaMutations.delete(tabId);});return true;
 }
 if(message.type==='fc-sbc-auto-status'){sendResponse(automaticProvider?.status(sender.tab.id)||{status:'idle'});return false;}
 if(message.type==='fc-sbc-auto-cancel'){sendResponse({cancelled:automaticProvider?.cancel(sender.tab.id,message.contextKey)||false});return false;}
 if(message.type==='fc-sbc-auto-futbin'){
  if(eaBatchJobs.has(sender.tab.id)&&message.context?.batchToken!==eaBatchJobs.get(sender.tab.id)){sendResponse({status:'execution-busy',solutions:[]});return false;}
  const input=message.context,counts=input?.requirements?.requirements?.filter(r=>r.key==='players'&&r.operator==='exact')||[];
  if(!automaticProvider||input?.game!==27||typeof input.key!=='string'||input.key.length>20000||typeof input.title!=='string'||!input.title.trim()||input.title.length>120||!counts.length||counts.some(r=>r.value!==counts[0].value)||!Number.isInteger(counts[0].value)||counts[0].value<1||counts[0].value>11){sendResponse({status:'invalid-context',solutions:[]});return false;}
  (async()=>{const saved=await chrome.storage?.local?.get('providerChallengeLinksV1')||{};const groupURL=globalThis.FCSBCChallengeLinks?.resolve({title:input.title,expectedPlayers:counts[0].value},saved.providerChallengeLinksV1||[]);return automaticProvider.start(sender.tab.id,{key:input.key,title:input.title,game:27,expectedPlayers:counts[0].value,platform:['pc','console'].includes(input.platform)?input.platform:null,excludedSolutionIds:(Array.isArray(input.excludedSolutionIds)?input.excludedSolutionIds:[]).filter(v=>/^[1-9]\d*$/.test(String(v))).map(String).slice(0,30),groupURL}).then(async result=>{if(result.verifiedGroupLink&&chrome.storage?.local){const records=(saved.providerChallengeLinksV1||[]).filter(r=>r.url!==result.verifiedGroupLink.url);records.push(result.verifiedGroupLink);await chrome.storage.local.set({providerChallengeLinksV1:records.slice(-200)});}return result;});})().then(sendResponse).catch(()=>sendResponse({status:'source-error',solutions:[]}));return true;
 }
 if(message.type==='fc-sbc-open-futbin'){chrome.tabs.create({url:'https://www.futbin.com/27/squad-building-challenges/squads'}).then(()=>sendResponse({opened:true})).catch(()=>sendResponse({opened:false}));return true;}
 chrome.scripting.executeScript({target:{tabId:sender.tab.id,frameIds:[0]},world:'MAIN',func:()=>{
  try{if(typeof globalThis.__FCSBCGetClubSnapshot!=='function')return {available:false,reason:'bridge-unavailable'};return globalThis.__FCSBCGetClubSnapshot();}catch{return {available:false,reason:'snapshot-failed'};}
 }}).then(results=>sendResponse(results[0]?.result||{available:false,reason:'empty-result'})).catch(()=>sendResponse({available:false,reason:'script-failed'}));return true;
});
