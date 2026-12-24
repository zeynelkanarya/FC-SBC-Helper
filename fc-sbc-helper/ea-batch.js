/* Reads the open EA SBC set and quotes offscreen challenges; never exposes execution. */
(()=>{
const id=v=>/^[1-9]\d*$/.test(String(v||''))?String(v):null;
function create(runtime,{makeEngine=globalThis.FCSBCEAActionFactory,timeout=15000}={}){
 let session=null,child=null,cancelled=false,discovery=null;
 const approvals=new Map();let approvalSequence=0;
 function openSet(){const root=(runtime._appMain||runtime.getAppMain?.())?._rootViewController,queue=[root],seen=new Set(),sets=new Map();while(queue.length&&seen.size<100){const node=queue.shift();if(!node||typeof node!=='object'||seen.has(node))continue;seen.add(node);for(const set of [node.sbset,node._set,node.sbcViewModel?.sbcSet,node._challenge?.setId?runtime.services?.SBC?.repository?.getSetById?.(node._challenge.setId):null])if(id(set?.id)&&typeof set.getChallenges==='function')sets.set(String(set.id),set);for(const key of ['currentController','leftController','rightController','_childViewControllers','childViewControllers']){const v=node[key];if(Array.isArray(v))queue.push(...v);else if(v&&typeof v==='object')queue.push(v);}}discovery={controllerCount:seen.size,setIds:[...sets.keys()],controllerTypes:[...new Set([...seen].map(n=>String(n.constructor?.name||'unknown').slice(0,80)))].slice(0,20)};return sets.size===1?[...sets.values()][0]:null;}
 function check(setId){if(cancelled)throw Error('cancelled');const set=session?.queue?runtime.services?.SBC?.repository?.getSetById?.(Number(setId)):openSet();if(!set||String(set.id)!==String(setId))throw Error('batch-set-changed');return set;}
 function observe(value){return new Promise((resolve,reject)=>{const ctx={};let done=false;const finish=(e,r)=>{if(done)return;done=true;clearTimeout(timer);try{value?.unobserve?.(ctx);}catch{}e?reject(e):resolve(r);};const timer=setTimeout(()=>finish(Error('batch-read-timeout')),timeout);try{if(typeof value?.observe!=='function')throw Error('batch-read-unavailable');value.observe(ctx,(_s,r)=>r?.success===true?finish(null,r):finish(Error('batch-read-rejected')));}catch(e){finish(e);}});}
 async function list(request){cancelled=false;session=null;child?.cancel();child=null;try{
 if(Array.isArray(request?.queue)&&request.queue.length){
  const selected=new Map();
  for(const entry of request.queue){
   const setId=id(entry?.setId),challengeId=id(entry?.challengeId);
   if(!setId||!challengeId)throw Error('batch-challenges-invalid');
   selected.set(setId+':'+challengeId,{setId,challengeId});
  }
  session={queue:true,groups:new Map()};
  const rows=[];
  for(const entry of selected.values()){
   const set=check(entry.setId);
   if(!session.groups.has(entry.setId)){
    await observe(runtime.services.SBC.requestChallengesForSet(set));check(entry.setId);
    session.groups.set(entry.setId,set.getChallenges());
   }
   const c=session.groups.get(entry.setId)?.find(c=>String(c.id)===entry.challengeId);
   if(!c||typeof c.isCompleted!=='function')throw Error('batch-challenge-unavailable');
   rows.push({...entry,title:String(c.name||'').slice(0,120),completed:c.isCompleted()===true});
  }
  return {status:'batch-list-ready',title:'KKG kuyruğu',challenges:rows,readOnly:true,spent:0};
 }
 const set=openSet();if(!set)throw Error('batch-set-unavailable');await observe(runtime.services.SBC.requestChallengesForSet(set));check(set.id);const challenges=set.getChallenges();if(!Array.isArray(challenges)||!challenges.length||new Set(challenges.map(c=>id(c.id))).size!==challenges.length||challenges.some(c=>!id(c.id)||(c.setId!=null&&String(c.setId)!==String(set.id))||typeof c.isCompleted!=='function'))throw Error('batch-challenges-invalid');if(Number.isInteger(set.challengesCount)&&set.challengesCount!==challenges.length)throw Error('batch-challenges-incomplete');session={setId:String(set.id),challenges};return {status:'batch-list-ready',setId:session.setId,title:String(set.name||'KKG grubu').slice(0,120),challenges:challenges.map(c=>({challengeId:String(c.id),title:String(c.name||'').slice(0,120),completed:c.isCompleted()===true})),readOnly:true,spent:0};}catch(e){return {status:e.message,diagnostics:discovery,readOnly:true,spent:0};}}
 async function context(request){try{const setId=String(request.setId),challenges=session?.queue?session.groups.get(setId):session?.setId===setId?session.challenges:null;if(!challenges)throw Error('batch-session-expired');check(setId);const c=challenges.find(c=>String(c.id)===String(request.challengeId));if(!c)throw Error('batch-challenge-unavailable');if(c.isCompleted())return {status:'batch-already-completed'};if(c.hasExpired?.()===true)return {status:'ea-challenge-expired'};await observe(runtime.services.SBC.loadChallenge(c));check(setId);const count=c.squad?.getNumOfRequiredPlayers?.();if(!Number.isInteger(count)||count<1||count>11)throw Error('batch-player-count-unavailable');if(typeof makeEngine!=='function')throw Error('batch-engine-unavailable');const scope=Object.create(runtime);Object.defineProperty(scope,'_appMain',{get(){check(setId);return {_rootViewController:{_challenge:c}};}});child=makeEngine(scope);const text=(c.eligibilityRequirements||[]).map(rule=>{try{return rule.buildString?.()||'';}catch{return '';}}).join('\n');
 const parsed=globalThis.FCSBCRules?.parse(text);
 const hints=parsed?.requirements?.filter(rule=>rule.key!=='players')||[];
 const task={status:'preview-context',game:27,title:String(c.name||'').slice(0,120),key:'ea-set:'+setId+':challenge:'+c.id,requirements:{requirements:[...hints,{key:'players',operator:'exact',value:count}],unparsedRequirements:[]}};return {status:'batch-context-ready',context:task,challengeId:String(c.id),setId};}catch(e){return {status:e.message};}}
 async function run(action,request){try{check(request.setId);if(!child||child.snapshot().challengeId!==String(request.challengeId))throw Error('batch-context-changed');let result;if(action==='solve')result=await child.solveClub(request);else if(action==='resolve')result=await child.resolveIdentities(request);else if(action==='prepare'){
 result=await child.prepare(request);
 if(result.status==='execution-ready'){
  const best=result.plans?.find(plan=>plan.solutionId===result.selectedSolutionId);
  const solution=request.solutions?.find(solution=>solution.solutionId===result.selectedSolutionId);
  if(best&&solution){
   const approvalToken=String(++approvalSequence)+'-'+Date.now();
   approvals.set(approvalToken,{setId:String(request.setId),challengeId:String(request.challengeId),solution:{...structuredClone(solution),slots:result.selectedSlots?.length?result.selectedSlots:structuredClone(solution.slots)},cost:best.cost,cap:request.cap,clubOnly:request.clubOnly===true,created:Date.now()});
   if(approvals.size>200)approvals.delete(approvals.keys().next().value);
   result.approvalToken=approvalToken;
  }
 }
 child.cancel();delete result.token;
}else throw Error('invalid-batch-action');check(request.setId);return result;}catch(e){return {status:e.message,readOnly:true,spent:0};}}
 async function fill(request){
 const approval=approvals.get(request.approvalToken);
 if(!approval||Date.now()-approval.created>15*60*1000||approval.setId!==String(request.setId)||approval.challengeId!==String(request.challengeId))return {status:'batch-approval-expired',spent:0};
 approvals.delete(request.approvalToken);
 const loaded=await context(request);
 if(loaded.status!=='batch-context-ready')return {status:loaded.status,spent:0};
 const prepared=await child.prepare({...request,solutions:[approval.solution],budget:Math.max(1,approval.cost),cap:approval.cap,clubOnly:approval.clubOnly});
 if(prepared.status!=='execution-ready')return {status:prepared.status,quote:prepared,spent:0};
 const best=prepared.plans.find(plan=>plan.solutionId===prepared.selectedSolutionId);
 if(best.cost>approval.cost){child.cancel();return {status:'approved-price-changed',spent:0};}
 if(cancelled){child.cancel();return {status:'cancelled',spent:0};}
 return child.execute({token:prepared.token});
 }
 return {list,context,run,fill,cancel(){cancelled=true;child?.cancel();return {status:'cancelled'};}};
}
const api={create};if(typeof module!=='undefined')module.exports=api;else if(!globalThis.FCSBCEABatch)globalThis.FCSBCEABatch=create(globalThis);
})();
