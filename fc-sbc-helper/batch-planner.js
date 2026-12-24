/* Sequential read-only planning, with a shared budget and one reservation per club item. */
(()=>{
function create({send,source,resolveCandidates,onProgress=()=>{},cancelSource=async()=>{}}){let running=false,stopped=false,token=null,currentTask=null;
 const check=()=>{if(stopped)throw Error('cancelled');};
 async function plan({budget,cap,excludedItemIds=[],queue,sourceMode='auto'}){if(running)return {status:'execution-busy'};if(!Number.isSafeInteger(budget)||budget<=0||!Number.isSafeInteger(cap)||cap<=0)return {status:'budget-required'};running=true;stopped=false;let report={type:'batch-plan',status:'planning',rows:[],budget,cap,sourceMode,knownCost:0,spent:0,readOnly:true},reserved=new Set(excludedItemIds.map(String));
 try{const list=await send('batch-list',queue?.length?{queue}:undefined);report.setRead={status:list.status,diagnostics:list.diagnostics||null};if(list.status!=='batch-list-ready')throw Error(list.status);token=list.batchToken;report={...report,setId:list.setId,title:list.title,rows:list.challenges.map(c=>({...c,status:c.completed?'completed':'waiting',cost:null}))};onProgress(report);
  for(const row of report.rows){check();if(row.completed)continue;row.status='finding-solutions';onProgress(report);const req={setId:row.setId||list.setId,challengeId:row.challengeId,batchToken:token};
   const context=await send('batch-context',req);check();if(context.status==='batch-already-completed'){row.status='completed';row.completed=true;onProgress(report);continue;}if(context.status!=='batch-context-ready'){row.status=context.status;if(['batch-set-changed','batch-session-expired','cancelled'].includes(context.status))throw Error(context.status);onProgress(report);continue;}
   currentTask={...context.context,batchToken:token};
   if(sourceMode==='club'||sourceMode==='market'){
    row.status='quoting';onProgress(report);
    const remaining=budget-report.knownCost;
    const solved=await send('batch-solve',{...req,clubOnly:sourceMode==='club',requirements:currentTask.requirements.requirements,nativeRules:true,marketCompletion:sourceMode==='market',budget:Math.max(1,remaining),cap,excludedItemIds:[...reserved]});
    check();row.clubSolver=solved;
    if(solved.status!=='club-solution-ready'){
     row.status=solved.status;onProgress(report);
     if(['cancelled','batch-set-changed','batch-session-expired'].includes(solved.status))throw Error(solved.status);
     continue;
    }
    const quote=await send('batch-prepare',{...req,solutions:[solved.solution],clubOnly:sourceMode==='club',budget:Math.max(1,remaining),cap,excludedItemIds:[...reserved]});
    check();row.quote=quote;
    const best=quote.plans?.find(plan=>plan.solutionId===quote.selectedSolutionId);
    if(quote.status==='execution-ready'&&best&&best.cost<=remaining){
     Object.assign(row,{status:'ready',cost:best.cost,owned:best.owned,missing:best.missing,solutionId:best.solutionId});
     report.knownCost+=best.cost;
     for(const id of quote.ownedItemIds||[])reserved.add(String(id));
    }else row.status=quote.status==='execution-ready'?'over-budget':quote.status;
    onProgress(report);continue;
   }
   const result=await source(currentTask);row.sourceDiagnostics=result.report?.diagnostics||[];check();if(result.status!=='saved'){row.status='source-'+result.status;onProgress(report);if(result.status==='access-check')throw Error('source-access-check');continue;}
   const candidates=await resolveCandidates(currentTask);check();if(!candidates.length){row.status='no-solutions';onProgress(report);continue;}
   row.status='resolving-identities';onProgress(report);const identities=await send('batch-resolve',{...req,solutions:candidates});check();row.identityStatus=identities.status;row.identityDiagnostics=identities.diagnostics||[];if(!['identities-resolved','identities-partial'].includes(identities.status)){row.status=identities.status;onProgress(report);if(['batch-set-changed','batch-session-expired','cancelled'].includes(identities.status))throw Error(identities.status);continue;}
   const solutions=(identities.solutions||[]).filter(s=>s.resolved);if(!solutions.length){row.status='unresolved-identities';onProgress(report);continue;}
   row.status='quoting';onProgress(report);const remaining=budget-report.knownCost;let quote=await send('batch-prepare',{...req,budget:Math.max(1,remaining),cap,solutions,excludedItemIds:[...reserved]});check();row.quote=quote;row.quoteAttempts=[quote];const attempted=new Set(candidates.map(s=>s.solutionId));
   for(let round=0;round<2&&quote.status==='no-executable-solution'&&(quote.plans||[]).some(p=>p.reason==='market-player-unavailable');round++){
    row.status='finding-solutions';onProgress(report);const next=await source({...currentTask,excludedSolutionIds:[...attempted]});check();row.alternativeSourceStatus=next.status;if(next.status==='access-check')throw Error('source-access-check');if(next.status!=='saved')break;
    const candidates=(await resolveCandidates(currentTask)).filter(s=>!attempted.has(s.solutionId)).slice(0,3);check();if(!candidates.length)break;for(const s of candidates)attempted.add(s.solutionId);const ids=await send('batch-resolve',{...req,solutions:candidates});check();row.alternativeIdentityStatus=ids.status;if(['batch-set-changed','batch-session-expired','cancelled'].includes(ids.status))throw Error(ids.status);const resolved=(ids.solutions||[]).filter(s=>s.resolved);if(!['identities-resolved','identities-partial'].includes(ids.status)||!resolved.length)break;
    quote=await send('batch-prepare',{...req,budget:Math.max(1,remaining),cap,solutions:resolved,excludedItemIds:[...reserved]});check();row.quote=quote;row.quoteAttempts.push(quote);
   }
   if(['batch-set-changed','batch-session-expired','cancelled'].includes(quote.status))throw Error(quote.status);
   if(quote.status==='execution-ready'){const best=quote.plans.find(p=>p.solutionId===quote.selectedSolutionId);if(!best||best.cost>remaining){row.status='over-budget';}else{row.status='ready';row.cost=best.cost;row.owned=best.owned;row.missing=best.missing;row.solutionId=best.solutionId;report.knownCost+=best.cost;for(const id of quote.ownedItemIds||[])reserved.add(String(id));}}
   else row.status=quote.status;onProgress(report);
  }
  report.status=report.rows.every(r=>['completed','ready'].includes(r.status))?'batch-plan-ready':'batch-plan-partial';
 }catch(e){report.status=e.message;}finally{if(token){try{await send('batch-finish',{batchToken:token});}catch{}}token=null;currentTask=null;running=false;}
 for(const row of report.rows)if(['waiting','finding-solutions','resolving-identities','quoting'].includes(row.status))row.status=report.status==='cancelled'?'cancelled':'not-planned';report.reservedItemIds=[...reserved];onProgress(report);return report;
 }
 async function fill(approved){
  if(running)return {status:'execution-busy'};
  if(!approved?.rows?.some(row=>row.status==='ready'))return {status:'batch-plan-not-ready'};
  running=true;stopped=false;
  const report=structuredClone(approved),filledItems=new Set(report.rows.filter(row=>row.status==='filled').flatMap(row=>row.result?.usedItemIds||[]));report.type='batch-fill';report.status='filling';report.readOnly=false;report.spent=report.rows.filter(row=>row.status==='filled').reduce((sum,row)=>sum+(row.result?.spent||0),0);
  try{
   const list=await send('batch-list',{queue:report.rows.filter(row=>row.status==='ready').map(row=>({setId:row.setId||report.setId,challengeId:row.challengeId}))});
   if(list.status!=='batch-list-ready')throw Error(list.status);
   token=list.batchToken;
   for(const row of report.rows){
    check();if(row.status!=='ready')continue;
    if(!row.quote?.approvalToken)throw Error('batch-approval-expired');
    row.status='filling';onProgress(report);
    const own=new Set((row.quote.ownedItemIds||[]).map(String));
    const result=await send('batch-fill',{
     batchToken:token,setId:row.setId||report.setId,challengeId:row.challengeId,approvalToken:row.quote.approvalToken,
     excludedItemIds:[...new Set([...(report.reservedItemIds||[]).filter(id=>!own.has(String(id))),...filledItems])] 
    });
    row.result=result;report.spent+=Number.isSafeInteger(result.spent)?result.spent:0;
    if(result.status==='batch-already-completed')row.status='completed';
    else if(result.status==='squad-saved'){row.status='filled';for(const id of result.usedItemIds||[])filledItems.add(String(id));}
    else {row.status=result.status;throw Error(result.status);}
    onProgress(report);
   }
   report.status=report.rows.every(row=>['completed','filled'].includes(row.status))?'batch-fill-complete':'batch-fill-partial';
  }catch(error){report.status=error.message;}
  finally{
   if(token)try{await send('batch-finish',{batchToken:token});}catch{}
   token=null;running=false;
  }
  onProgress(report);return report;
 }
 async function cancel(){stopped=true;await Promise.allSettled([token?send('batch-cancel',{batchToken:token}):Promise.resolve(),currentTask?cancelSource(currentTask):Promise.resolve()]);}
 return {plan,fill,cancel,get running(){return running;}};
}
const api={create};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCBatchPlanner=api;
})();
