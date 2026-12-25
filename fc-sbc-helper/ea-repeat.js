/* One explicitly authorized submission per step. Unknown outcomes are never retried. */
(()=>{
// Draw the refreshed squad without rebinding EA's controllers or firing a second submit.
function preview(runtime,s){
 const doc=runtime.document;
 if(!doc?.body)return null;
 const squad=s.challenge.squad,buttons=[],views=[],controls=[];
 const queue=[(runtime._appMain||runtime.getAppMain?.())?._rootViewController],seen=new Set();
 while(queue.length&&seen.size<80){
  const node=queue.shift();
  if(!node||typeof node!=='object'||seen.has(node))continue;
  seen.add(node);
  for(const key of ['currentController','leftController','rightController','_childViewControllers','childViewControllers'])queue.push(...[node[key]].flat());
  const c=node._challenge||node.challenge;
  if(String(c?.id)!==s.challengeId||String(c?.setId)!==s.setId)continue;
  try{
   const v=node.getView?.();
   if(!v?.getRootElement?.()?.isConnected)continue;
   if(v.setSquad&&v.updateChallenge){
    v.setSquad(squad);v.updateChallenge(s.challenge);views.push(v);
   }
   if(v.getExchangeButton){controls.push(v);v.setRequirements?.(s.challenge,true);}
   const button=(v.getExchangeButton?.()||v.rightTab)?.getRootElement?.();
   if(button?.isConnected)buttons.push(button);
  }catch{}
 }
 const badge=doc.createElement('div'),round=(s.completed+1)+' / '+s.count;
 badge.setAttribute('role','status');
 badge.style.cssText='position:fixed;bottom:8%;left:50%;transform:translateX(-50%);z-index:2147483646;pointer-events:none;background:#0e1b29;color:white;border:2px solid #44efd1;border-radius:14px;padding:12px 22px;font:600 16px/1.5 system-ui;text-align:center;max-width:45vw;box-shadow:0 6px 24px #0006';
 badge.textContent=round+' · Kadro hazır';
 if(!views.length)badge.textContent+=' — '+squad.getPlayers().map(slot=>slot.getItem?.()).filter(p=>p?.id&&p.type==='player').map(p=>p._staticData?.commonName||p._staticData?.name||p.name||p.rating).join(' · ');
 doc.body.appendChild(badge);
 const locked=buttons.filter(b=>!b.inert);
 for(const b of locked)b.inert=true;
 function unlock(){for(const b of locked)b.inert=false;}
 return {
  sending(){
   badge.textContent=round+' · Gönderiliyor…';
   for(const button of buttons)button.animate?.([{transform:'scale(1)'},{transform:'scale(.93)',backgroundColor:'#18bca7',color:'#fff',opacity:1,boxShadow:'0 0 0 4px #52ffdc'},{transform:'scale(1)'}],{duration:720,easing:'ease-out'});
  },
  clear(){unlock();badge.remove();},
  confirmed(){
   unlock();
   badge.textContent='✓ '+round+' · EA gönderimi onayladı';
   runtime.setTimeout(()=>badge.remove(),1900);
   for(const control of controls){
    control.toggleExchangeState?.(false);
    control.toggleClearState?.(false);
   }
   // Empty only display copies. Editing the submitted model can trigger another save.
   for(const v of views){
    if(!v.getRootElement().isConnected||!squad._emptySlot)continue;
    const slots=squad.getFieldPlayers().map(slot=>{
     const copy=Object.create(slot);
     Object.defineProperty(copy,'item',{value:slot.item,writable:true});
     if(slot.isValid())squad._emptySlot(copy);
     return copy;
    });
    const blank=Object.create(squad);
    Object.defineProperties(blank,{getFieldPlayers:{value:()=>slots},getRating:{value:()=>0},getChemistry:{value:()=>0}});
    v.setSquad(blank);
    v.getSummaryPanel?.()?.setChallengeProgress?.(0,(s.challenge.eligibilityRequirements||[]).length+1);
    v.rightTab?.setInteractionState?.(false);
   }
  }
 };
}
function create(runtime,{getChallenge,playableSlots,makeEngine,observe,pause,parseRules,now=()=>Date.now()}){
 let session=null,child=null,stopped=false,sequence=0;
 const fail=status=>{throw Error(status);};
 function repeatable(c,set){
  return c.repeatable===true||((set.isRepeatable===true||set.repeatable===true)&&(set.challengesCount??set.getChallenges?.()?.length)===1);
 }
 function check(s,refreshing=false){
  if(stopped)fail('cancelled');
  const visible=getChallenge();
  if(session!==s||(!visible&&!s.completed)||(visible&&String(visible.id)!==s.challengeId))fail('challenge-changed');
  if(s.completed&&!refreshing&&String(runtime.services.SBC.repository.getSetById(Number(s.setId))?.id)!==s.setId)fail('challenge-changed');
  if(s.challenge.hasExpired?.()===true)fail('ea-challenge-expired');
 }
 function state(s,status,extra={}){return {status,challengeId:s?.challengeId,requested:s?.count,completed:s?.completed||0,spent:s?.spent||0,...extra};}
 function start(request){
  if(session)return {status:'execution-busy'};
  const c=getChallenge(),sbc=runtime.services?.SBC;
  const details={expectedId:request.challengeId??null,visibleId:c?.id??null,stage:'before-solve'};
  if(!request.challengeId||!c)return {status:'repeat-screen-unavailable',details};
  if(String(c.id)!==String(request.challengeId))return {status:'challenge-changed',details};
  const set=sbc?.repository?.getSetById?.(c.setId);
  if(!set||!repeatable(c,set))return {status:'repeat-not-supported'};
  if(typeof sbc.submitChallenge!=='function'||typeof sbc.loadChallenge!=='function'||typeof sbc.requestChallengesForSet!=='function'||typeof set.getChallenge!=='function'||typeof c.canSubmit!=='function'||typeof runtime.services?.Chemistry?.isFeatureEnabled!=='function')return {status:'repeat-service-unavailable'};
  if(!Number.isSafeInteger(request.count)||request.count<1||request.count>100)return {status:'repeat-count-invalid'};
  const clubOnly=request.sourceMode==='club';
  if(!clubOnly&&(!Number.isSafeInteger(request.budget)||request.budget<1||!Number.isSafeInteger(request.cap)||request.cap<1))return {status:'budget-required'};
  stopped=false;
  session={totwApproval:request.totwApproval,setId:String(set.id),token:String(++sequence)+'-'+now(),challengeId:String(c.id),challenge:c,set,count:request.count,completed:0,spent:0,budget:clubOnly?0:request.budget,cap:clubOnly?1:request.cap,clubOnly,policy:JSON.stringify(request.clubPolicy||{}),used:new Set(),excluded:(request.excludedItemIds||[]).map(String)};
  return state(session,'repeat-ready',{repeatToken:session.token,title:String(c.name||'KKG')});
 }
 async function step(request){
  const s=session;
  if(!s||s.token!==request.repeatToken)return {status:'repeat-session-expired'};
  let submissionStarted=false,submitted=false,execution=null,stage='before-refresh',display=null;
  const transition={setId:s.setId,previousSubmissions:s.completed,setsReloaded:false,conflicts:[]};
  try{
   check(s,true);if(s.completed>=s.count)fail('repeat-complete');
   const sbc=runtime.services.SBC;
   const lookup=()=>sbc.repository.getSetById(Number(s.setId));
   if(s.completed){
    // EA can evict all sets and clear the submitted squad on first completion.
    stage='reload-set';
    if(!lookup()||sbc.isCacheExpired?.()===true){
     if(typeof sbc.requestSets!=='function')fail('repeat-set-unavailable');
     transition.setsReloaded=true;
     await observe(sbc.requestSets(),'repeat-sets');
     check(s,true);
    }
    const current=lookup();
    if(!current||String(current.id)!==s.setId)fail('repeat-set-unavailable');
    s.set=current;
    if(current.isComplete?.()===true)fail('repeat-limit-reached');
   }
   if(JSON.stringify(request.clubPolicy||{})!==s.policy)fail('club-policy-changed');
   stage='reload-challenge';
   await observe(sbc.requestChallengesForSet(s.set),'repeat-refresh');check(s);
   if(s.completed)s.set=lookup();
   const refreshed=s.set.getChallenge(Number(s.challengeId));
   if(!refreshed||String(refreshed.id)!==s.challengeId||String(refreshed.setId)!==s.setId)fail('challenge-changed');
   if(s.completed&&!repeatable(refreshed,s.set))fail('repeat-not-supported');
   s.challenge=refreshed;
   stage='load-squad';
   await observe(runtime.services.SBC.loadChallenge(s.challenge),'repeat-load');check(s);
   if(s.challenge.isCompleted?.()===true)fail('repeat-limit-reached');
   stage='solve';
   const scope=Object.create(runtime);
   Object.defineProperty(scope,'_appMain',{get(){check(s);return {_rootViewController:{_challenge:s.challenge}};}});
   child=makeEngine(scope);
   const count=s.challenge.squad?.getNumOfRequiredPlayers?.();
   if(!Number.isInteger(count)||count<1||count>11)fail('club-player-count-unavailable');
   const text=(s.challenge.eligibilityRequirements||[]).map(r=>r.buildString?.()||'').join('\n');
   const parsed=parseRules(text);
   const requirements=[...(parsed?.requirements||[]).filter(r=>r.key!=='players'),{key:'players',operator:'exact',value:count}];
   for(let attempt=0;attempt<3;attempt++){
   check(s);stage='solve';submissionStarted=false;execution=null;
   const remaining=s.budget-s.spent;
   if(!s.clubOnly&&remaining<=0)fail('over-budget');
   const input={totwApproval:s.totwApproval,challengeId:s.challengeId,clubOnly:s.clubOnly,clubPolicy:request.clubPolicy,budget:s.clubOnly?1:remaining,cap:s.cap,excludedItemIds:[...s.excluded,...s.used]};
   const solved=await child.solveClub({...input,requirements,nativeRules:true,marketCompletion:!s.clubOnly});check(s);
   if(solved.status!=='club-solution-ready'||!solved.solution)return stop(s,solved.status,{solver:solved,transition});
   const quote=await child.prepare({...input,solutions:[solved.solution]});check(s);
   if(quote.status!=='execution-ready')return stop(s,quote.status,{quote,transition});
   execution=await child.execute({token:quote.token});
   s.spent+=Number.isSafeInteger(execution.spent)?execution.spent:0;
   if(execution.status!=='squad-saved')return stop(s,execution.status,{execution,reconciliationRequired:execution.status==='purchase-outcome-unknown'||execution.purchases?.some(p=>!p.moved)===true});
   check(s);
   try{display=preview(runtime,s);}catch{}
   if(display){await pause(1500);check(s);}
   if(s.challenge.canSubmit()!==true||s.challenge.meetsRequirements()!==true)fail('ea-requirements-failed');
   // Refresh protection immediately before consuming the saved squad.
   const used=(execution.usedItemIds||[]).map(String);
   const policy=runtime.FCSBCClubPolicy||globalThis.FCSBCClubPolicy||(typeof require==='function'?require('./club-policy.js'):null);
   const protection=policy?.create(runtime,request.clubPolicy||{},s.totwApproval?.count||0);
   const collection=runtime.repositories?.Item?.club?.items;
   const players=collection&&typeof collection.values==='function'?[...collection.values()]:[];
   if(!protection)fail('club-policy-unavailable');protection.refresh(players);
   const slots=s.challenge.squad.getPlayers();
   const open=playableSlots(slots);
   const actual=open.map(({slot})=>slot.getItem?.());
   const ids=actual.map(p=>String(p?.id||0));
   const details={expected:count,totalSlots:slots.length,playable:open.length,actualIds:ids};
   if(open.length!==count||used.length!==count||new Set(ids).size!==count||
      new Set(used).size!==count||actual.some((p,i)=>p?.type!=='player'||!used.includes(ids[i]))){
    return stop(s,'repeat-squad-mismatch',{execution,submitted:false,details});
   }
   if(s.totwApproval&&(policy.totwCount(s.challenge)!==s.totwApproval.count||actual.filter(policy.isTotw).length!==s.totwApproval.count))fail('totw-mismatch');
   const purchased=new Set((execution.purchases||[]).map(p=>String(p.itemId)));
   const blocked=actual.filter(p=>!protection.allows(p,purchased.has(String(p.id))?'market':'club'));
   if(blocked.length)return stop(s,'club-policy-changed',{execution,submitted:false,details:{...details,blocked:blocked.map(p=>({id:String(p.id),rating:p.rating,source:purchased.has(String(p.id))?'market':'club'}))}});
   check(s);stage='submit';submissionStarted=true;
   try{display?.sending();}catch{}
   try{
    await observe(runtime.services.SBC.submitChallenge(s.challenge,s.set,false,runtime.services.Chemistry.isFeatureEnabled()),'submit');
   }catch(error){
    if(!error.definitive||Number(error.diagnostics?.status)!==409)throw error;
    const blockedIds=(error.diagnostics.conflictingItemIds||[]).map(String).filter(id=>used.includes(id)&&!s.excluded.includes(id));
    transition.conflicts.push({attempt:attempt+1,blockedIds,execution});
    if(!blockedIds.length||attempt===2||s.excluded.length+s.used.size+blockedIds.length>10000){
     return stop(s,'repeat-submit-conflict',{stage,transition,execution,submitted:false,response:error.diagnostics});
    }
    s.excluded.push(...blockedIds);
    display?.clear();display=null;
    submissionStarted=false;
    await pause(1200);
    continue;
   }
   submitted=true;s.completed++;for(const id of used)s.used.add(id);
   try{display?.confirmed();}catch{}display=null;
   const result=state(s,s.completed===s.count?'repeat-complete':'repeat-submitted',{submitted:true,execution,transition});
   if(s.completed===s.count)session=null;
   return result;
   }
  }catch(error){
   const unknown=submissionStarted&&!submitted&&error.definitive!==true;
   return stop(s,unknown?'submit-outcome-unknown':error.message,{stage,transition,submitted,reconciliationRequired:unknown,execution,response:error.diagnostics||null});
  }finally{display?.clear();child=null;}
 }
 function stop(s,status,extra){session=null;return state(s,status,extra);}
 function cancel(){stopped=true;child?.cancel();session=null;return {status:'cancelled'};}
 return {start,step,cancel};
}
const api={create};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCRepeat=api;
})();
