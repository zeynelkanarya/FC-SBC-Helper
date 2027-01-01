/* Uses EA's own entities/observables. No session tokens or raw account data leave MAIN. */
(()=>{
const hintValidator=globalThis.FCSBCIdentityHint||(typeof require==='function'?require('./identity-hint.js'):null);
const id=v=>((typeof v==='string'&&/^[1-9]\d*$/.test(v))||(Number.isSafeInteger(v)&&v>0))&&Number.isSafeInteger(Number(v))?String(v):null;
const money=v=>Number.isSafeInteger(v)&&v>0;
// Share pacing across engines created for different challenges in the same EA page.
const marketRequests=new WeakMap();
function create(runtime,{now=()=>Date.now(),pause=ms=>new Promise(r=>setTimeout(r,ms)),timeout=45000,repeatChild=false,inventory=null}={}){
 const solvedClubs=new WeakMap();
 let busy=false,cancelled=false,prepared=null,sequence=0,stage='idle',spent=0,operationChallenge=null,excluded=new Set(),lastSearch=null,policy=null;
 function challenge(score=false){
  const root=(runtime._appMain||runtime.getAppMain?.())?._rootViewController,queue=[root],seen=new Set(),found=new Map();
  while(queue.length&&seen.size<80){const node=queue.shift();if(!node||typeof node!=='object'||seen.has(node))continue;seen.add(node);
   const model=node.viewModel;
   if(score&&typeof model?.getCurrentPageItems==='function'&&money(model.getChallenge?.()?.scoreRequirement))found.set(model.getChallenge().id,node);
   let c=node._challenge||node.challenge;
   if(!score&&!c&&typeof model?.getChallenge==='function'){
    try{const candidate=model.getChallenge();if(typeof candidate?.squad?.getPlayers==='function'&&typeof candidate.meetsRequirements==='function')c=candidate;}catch{}
   }
   if(!score&&id(c?.id)&&c.squad)found.set(String(c.id),c);
   for(const k of ['currentController','leftController','rightController','_childViewControllers','childViewControllers']){const v=node[k];if(Array.isArray(v))queue.push(...v);else if(v&&typeof v==='object')queue.push(v);}
  }return found.size===1?[...found.values()][0]:null;
 }
 let scorePlan=null;
 async function scorePreview(request){return calculateScore(request);}
 async function calculateScore(request,offscreen=null){
  if(busy&&!offscreen)return {status:'execution-busy'};
  scorePlan=null;
  const controller=offscreen?null:challenge(true),model=offscreen?.model||controller?.viewModel,task=model?.getChallenge();
  const changed=()=>offscreen?(offscreen.check(),false):challenge(true)!==controller;
  if(!task)return {status:'score-unavailable'};
  busy=true;cancelled=false;
  try{
   const selected=model.getSelectedScore(),submitted=task.submittedScore,limit=model._pageSize;
   if(![selected,submitted,limit].every(v=>Number.isSafeInteger(v)&&v>=0))return {status:'score-unavailable'};
   const selectedIds=model._selectedItemIds;
   if(!selectedIds||typeof selectedIds.has!=='function')return {status:'score-unavailable'};
   const api=policyApi();
   if(!api)return {status:'club-policy-unavailable'};
   const protection=api.create(runtime,request.clubPolicy||{});
   const criteria=model._buildCriteria?.();
   if(!criteria||typeof runtime.services?.Club?.search!=='function')return {status:'score-unavailable'};
   const items=new Map();let complete=false;
   for(let offset=0,batch=0;batch<200;batch++){
    if(cancelled||changed())throw Error('score-context-changed');
    criteria.offset=offset;criteria.count=61;
    const response=await observe(runtime.services.Club.search(criteria),'score-club');
    if(cancelled||changed())throw Error('score-context-changed');
    const data=response.response??response.data;
    if(!Array.isArray(data?.items))throw Error('score-club-invalid');
    const before=items.size;
    for(const item of data.items)if(id(item?.id))items.set(String(item.id),item);
    if(data.retrievedAll===true||!data.items.length){complete=true;break;}
    if(items.size===before)break;
    offset+=data.items.length;await pause(500);
   }
   const page=[...items.values()];
   await refreshProtection(protection,[...club(),...page]);
   if(changed())throw Error('score-context-changed');
   const remaining=Math.max(0,task.scoreRequirement-submitted-selected);
   const candidates=page.filter(p=>(!offscreen||(!offscreen.excluded.has(String(p.id))&&p.concept!==true&&p.isConcept?.()!==true))&&id(p.id)&&p.type==='player'&&money(p.sbsScore)&&!selectedIds.has(p.id)&&!selectedIds.has(String(p.id))&&p.loans===-1&&p.isLocked?.()!==true&&protection.allows(p,'club'))
    .sort((a,b)=>b.sbsScore-a.sbsScore||protection.rank(a)-protection.rank(b));
   const slots=Math.max(0,limit-selectedIds.size);
   const value=card=>card.isTradeable?.()===false?0:money(card.getMarketAverage?.())?card.getMarketAverage():Infinity;
   const maxPoints=candidates.slice(0,slots).reduce((sum,card)=>sum+card.sbsScore,0);
   const goal=Math.min(remaining,maxPoints),suggested=[],used=new Set();
   let points=0;
   const cheapest=candidates.slice().sort((a,b)=>value(a)-value(b)||protection.rank(a)-protection.rank(b)||a.sbsScore-b.sbsScore);
   for(const card of cheapest){
    if(points>=goal||suggested.length>=slots)break;
    const availableSlots=slots-suggested.length-1;
    const bestRest=candidates.filter(other=>other!==card&&!used.has(other)).slice(0,availableSlots);
    if(points+card.sbsScore+bestRest.reduce((sum,other)=>sum+other.sbsScore,0)<goal)continue;
    suggested.push(card);used.add(card);points+=card.sbsScore;
   }
   const optimized=optimizeScore(candidates,slots,goal,value,protection);
   if(optimized){
    suggested.splice(0,suggested.length,...optimized);
    points=suggested.reduce((sum,card)=>sum+card.sbsScore,0);
   }
   const clubValue=suggested.reduce((sum,card)=>sum+(Number.isFinite(value(card))?value(card):0),0);
   const unknownClubValue=suggested.filter(card=>!Number.isFinite(value(card))).length;
   const cards=[];
   for(const p of suggested){
    cards.push({name:String(p._staticData?.commonName||p._staticData?.name||p.commonName||p.name||p.definitionId).slice(0,100),rating:p.rating,points:p.sbsScore,eaAverage:Number.isFinite(value(p))?value(p):null});
   }
   if(offscreen){
    if(cancelled||changed())throw Error('score-context-changed');
    if(points<remaining||!suggested.length)return {status:'score-insufficient'};
    return {status:'score-ready',suggested,points,remaining,protection};
   }
   const market=remaining>0?await scoreMarket(candidates,Math.max(0,limit-selectedIds.size),remaining,protection,controller):null;
   if(challenge(true)!==controller||cancelled||model.getSelectedScore()!==selected)throw Error('score-context-changed');
   const token=String(++sequence)+'-'+now();
   scorePlan={token,controller,model,criteria,selectedIds:[...selectedIds],suggested};
   return {status:'score-preview-ready',token,target:task.scoreRequirement,submitted,selected,remaining,points,cards,scanned:page.length,complete,market,clubValue,unknownClubValue,clubOptimization:optimized?'exact':'bounded-fallback'};
   }catch(error){return {status:error.message};}finally{if(!offscreen)busy=false;}
 }
 function optimizeScore(cards,slots,target,value,protection){
  if(!target)return [];
  const states=Array.from({length:slots+1},()=>new Map());
  states[0].set(0,{points:0,cost:0,unknown:0,rank:0});
  const compare=(a,b)=>a.unknown-b.unknown||a.cost-b.cost||a.points-b.points||a.rank-b.rank;
  let best=null,steps=0;
  for(const card of cards){
   const price=value(card),known=Number.isFinite(price),rank=protection.rank(card);
   for(let count=slots-1;count>=0;count--){
    for(const previous of states[count].values()){
     if(++steps>350000)return null;
     const next={points:previous.points+card.sbsScore,cost:previous.cost+(known?price:0),unknown:previous.unknown+Number(!known),rank:previous.rank+rank,previous,card};
     if(next.points>=target){
      if(!best||compare(next,best)<0)best=next;
     }else if(count+1<slots){
      const existing=states[count+1].get(next.points);
      if(!existing||compare(next,existing)<0)states[count+1].set(next.points,next);
     }
    }
   }
  }
  if(!best)return null;
  const selected=[];
  for(let state=best;state.card;state=state.previous)selected.push(state.card);
  return selected.reverse();
 }
 async function scoreMarket(candidates,slots,target,protection,controller){
  const market={status:'sampled',queries:0,offers:0,plan:null};
  if(!slots||typeof runtime.services?.Item?.searchTransferMarket!=='function')return market;
  const versions=new Map();
  for(const card of candidates)if(id(card.definitionId)&&protection.allows(card,'market')&&!versions.has(String(card.definitionId)))versions.set(String(card.definitionId),card);
  const offers=[];
  const guard=()=>{if(cancelled||challenge(true)!==controller)throw Error('score-context-changed');};
  const ranked=[...versions];
  const sampled=new Map(ranked.slice(0,3));
  const pointLevels=new Set([...sampled.values()].map(card=>card.sbsScore));
  for(const [version,card] of ranked){
   if(sampled.size>=8)break;
   if(pointLevels.has(card.sbsScore))continue;
   sampled.set(version,card);pointLevels.add(card.sbsScore);
  }
  for(const [version,card] of ranked){
   if(sampled.size>=8)break;
   sampled.set(version,card);
  }
  for(const [version,card] of sampled){
   market.queries++;
   try{
    const listings=await search(version,null,null,null,guard,protection);
    for(const item of listings.slice(0,2))offers.push({
     name:String(card._staticData?.commonName||card._staticData?.name||card.name||version).slice(0,100),
     version,rating:item.rating,points:money(item.sbsScore)?item.sbsScore:card.sbsScore,
     pointsSource:money(item.sbsScore)?'listing':'same-version',
     price:item.getAuctionData().buyNowPrice
    });
   }catch(error){guard();market.status=error.message;break;}
   await pause(500);
  }
  market.offers=offers.length;
  if(!offers.length)return market;
  const prefix=[0];
  for(const card of candidates.slice(0,slots))prefix.push(prefix.at(-1)+card.sbsScore);
  for(let mask=1;mask<2**offers.length;mask++){
   const purchases=offers.filter((_,index)=>mask&(1<<index));
   if(purchases.length>slots)continue;
   const purchasedPoints=purchases.reduce((sum,card)=>sum+card.points,0);
   let owned=Math.min(slots-purchases.length,prefix.length-1);
   while(owned>0&&prefix[owned-1]+purchasedPoints>=target)owned--;
   const points=prefix[owned]+purchasedPoints,cost=purchases.reduce((sum,card)=>sum+card.price,0);
   const missing=Math.max(0,target-points),best=market.plan;
   if(!best||missing<best.missing||(missing===best.missing&&(cost<best.cost||(cost===best.cost&&(Math.abs(target-points)<Math.abs(target-best.points)||(points===best.points&&owned<best.owned)))))){
    market.plan={points,missing,cost,owned,purchases,clubCards:candidates.slice(0,owned).map(card=>({
     name:String(card._staticData?.commonName||card._staticData?.name||card.name||card.definitionId).slice(0,100),
     rating:card.rating,points:card.sbsScore,tradeable:card.isTradeable?.()===true,eaAverage:card.getMarketAverage?.()||null
    }))};
   }
  }
  return market;
 }
 async function scoreSelect(request){
  if(busy)return {status:'execution-busy'};
  const plan=scorePlan;scorePlan=null;
  if(!plan||request?.token!==plan.token||challenge(true)!==plan.controller)return {status:'score-plan-changed'};
  const {controller,model,suggested}=plan,criteria=model._buildCriteria?.();
  if(!criteria||['sort','untradeables','sbcChallengeId','pileSearchType','isFavorite'].some(key=>criteria[key]!==plan.criteria[key])||
   JSON.stringify(model.getSelectedItemIds?.())!==JSON.stringify(plan.selectedIds))return {status:'score-plan-changed'};
  const view=controller.getView?.();
  if(!view?.setItemSelected||!controller._refreshSelectionControls||!model.selectItem||!model.getActiveTab||
   ![model._itemScoreMap,model._itemEntityMap,model._itemTabMap].every(map=>typeof map?.set==='function'))return {status:'score-selection-unavailable'};
  const protection=globalThis.FCSBCClubPolicy.create(runtime,request.clubPolicy||{});
  await refreshProtection(protection,[...club(),...suggested]);
  if(challenge(true)!==controller||JSON.stringify(model.getSelectedItemIds?.())!==JSON.stringify(plan.selectedIds))return {status:'score-plan-changed'};
  if(suggested.some(item=>!protection.allows(item,'club')||item.isLocked?.()===true))return {status:'score-plan-changed'};
  let count=0;
  for(const item of suggested){
   if(!model.selectItem(item))break;
   model._itemScoreMap.set(item.id,item.sbsScore);
   model._itemEntityMap.set(item.id,item);
   model._itemTabMap.set(item.id,model.getActiveTab());
   count++;
  }
  for(const item of model.getCurrentPageItems())view.setItemSelected(item,model.isItemSelected(item));
  controller._refreshSelectionControls();
  return {status:'score-selected',count,points:model.getSelectedScore()};
 }
 function values(value){if(!value)return [];if(typeof value.values==='function')return Array.from(value.values());if(Array.isArray(value))return value;return value._collection?values(value._collection):typeof value==='object'?Object.values(value):[];}
 function club(){return values(runtime.repositories?.Item?.club?.items).filter(p=>p?.type==='player');}
 function eligibilityReason(p,source='auto',activePolicy=policy){
  try{
   if(p?.type!=='player')return 'Oyuncu değil';
   if(!id(p.id)||!id(p.definitionId))return 'Eksik kart kimliği';
   if(excluded.has(String(p.id)))return 'Korumalı, önceki turda kullanılmış veya hariç tutulmuş';
   const reason=activePolicy?.reason?activePolicy.reason(p,source):activePolicy&&!activePolicy.allows(p,source)?'Kulüp ayarları':null;
   if(reason)return reason;
   if(p.concept===true)return 'Konsept kart';
   if(typeof p.isLimitedUse==='function'&&p.isLimitedUse()===true)return 'Sınırlı kullanım';
   if(p.loans!==-1)return p.loans==null?'Kiralık durumu bilinmiyor':'Kiralık kart';
   if(typeof p.isLocked==='function'?p.isLocked()===true:p.isLocked===true)return 'Kilitli kart';
   if(p.isActiveInAcademy?.()===true||p.isActiveInTimedEvolution?.()===true)return 'Aktif evrim';
   return null;
  }catch{return 'Kart bilgisi okunamadı';}
 }
 function eligible(p,source='auto',activePolicy=policy){return !eligibilityReason(p,source,activePolicy);}
 function cardDiagnostics(players,records,requirements,solver,blocked){
  const rules=solver.prepare?.(requirements)?.rules||[],needed=rules.find(r=>r.key==='players')?.value;
  const byItem=new Map(records.map(r=>[r.itemId,r]));
  const qualities={bronze:'Bronz',silver:'Gümüş',gold:'Altın',totw:'TOTW'};
  const fields={leagues:'leagueId',sameLeague:'leagueId',clubs:'clubId',sameClub:'clubId',nations:'nationId',sameNation:'nationId'};
  function ruleReason(card){
   if(!card||!id(card.assetId))return 'Oyuncu kimliği eksik';
   if(card.rating<1||card.rating>99)return 'Geçersiz reyting';
   for(const rule of rules){
    if(fields[rule.key]&&!id(card[fields[rule.key]]))return 'Eksik bilgi · '+fields[rule.key];
    if(rule.key==='quality'&&!solver.checks([card],[rule])[0].passed)return 'Görevin kalite şartına uymuyor';
    if(!qualities[rule.key])continue;
    const matches=solver.checks([card],[rule])[0].actual===1;
    if(rule.value===needed&&rule.operator!=='max'&&!matches)return qualities[rule.key]+' kart gerekiyor';
    if(rule.value===0&&rule.operator!=='min'&&matches)return qualities[rule.key]+' karta izin yok';
   }
   return null;
  }
  const byQuality={},reasons={},eliminated=[];
  for(const key of ['bronze','silver','gold','unknown'])byQuality[key]={total:0,eligible:0,protected:0};
  for(const p of players){
   const quality=!Number.isInteger(p?.rating)?'unknown':p.rating>=75?'gold':p.rating>=65?'silver':'bronze';
   const bucket=byQuality[quality];bucket.total++;
   const itemId=String(p?.id||''),reason=blocked.get(p)||ruleReason(byItem.get(itemId));
   if(!reason){bucket.eligible++;continue;}
   if(['Elle korundu','Kadroda korunuyor','EA favorisi','Özel kart korunuyor','Kilitli kart'].includes(reason))bucket.protected++;
   reasons[reason]=(reasons[reason]||0)+1;
   const name=String(p?._staticData?.commonName||p?._staticData?.name||p?.commonName||p?.name||[p?._staticData?.firstName,p?._staticData?.lastName].filter(Boolean).join(' ')||p?.definitionId||'?').slice(0,100);
   eliminated.push({itemId,name,rating:p?.rating??null,quality,reason});
  }
  return {total:players.length,eligible:players.length-eliminated.length,byQuality,reasons,eliminated,note:'Her kart için ilk eleme sebebi gösterilir. Takım olarak değerlendirilen şartlar ayrıca kontrol edilir.'};
 }
 function snapshot({includeClubPolicyPlayers=false}={}){const c=challenge(),item=runtime.services?.Item,sbc=runtime.services?.SBC;return {totwRequired:policyApi()?.totwCount?.(c)||0,status:c?'ea-challenge-ready':'ea-challenge-unavailable',challengeId:id(c?.id),requiredPlayers:c?.squad?.getNumOfRequiredPlayers?.()??null,title:typeof c?.name==='string'?c.name.slice(0,120):null,formation:c?.squad?.getFormation?.()?.name||null,clubPlayers:club().length,requirements:(c?.eligibilityRequirements||[]).slice(0,40).map(r=>({scope:Number.isInteger(r.scope)?r.scope:null,count:Number.isInteger(r.count)?r.count:null,values:Object.entries(r.kvPairs?._collection||{}).slice(0,10).map(([key,value])=>({key:String(key).slice(0,40),values:Array.isArray(value)?value.filter(v=>Number.isSafeInteger(v)).slice(0,30):[]}))})),capabilities:{market:typeof item?.searchTransferMarket==='function'&&typeof runtime.UTSearchCriteriaDTO==='function',purchase:typeof item?.bid==='function'&&typeof item?.move==='function'&&runtime.ItemPile?.CLUB!=null,fill:typeof c?.squad?.setPlayers==='function'&&typeof c?.squad?.removeAllItems==='function'&&typeof c?.meetsRequirements==='function'&&typeof sbc?.saveChallenge==='function'},stage,busy,...(includeClubPolicyPlayers?{clubPolicyPlayers:club().filter(p=>id(p.id)&&Number.isInteger(p.rating)).slice(0,5000).map(p=>({itemId:String(p.id),rating:p.rating,name:String(p._staticData?.commonName||p._staticData?.name||p.commonName||p.name||'Oyuncu').slice(0,100)}))}:{})};}
 function observe(observable,label){return new Promise((resolve,reject)=>{const ctx={};let settled=false;const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);try{observable?.unobserve?.(ctx);}catch{}if(error)reject(error);else resolve(result);};const timer=setTimeout(()=>finish(Error(label+'-timeout')),timeout);try{if(typeof observable?.observe!=='function')throw Error(label+'-unavailable');observable.observe(ctx,(_sender,result)=>{if(result?.success!==true){const error=Error(label+'-rejected');error.definitive=result?.success===false;error.diagnostics={success:typeof result?.success==='boolean'?result.success:null};for(const [key,value] of Object.entries({status:result?.status,errorCode:result?.error?.code??result?.errorCode,code:result?.code})){if(Number.isSafeInteger(value)||(typeof value==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(value)))error.diagnostics[key]=value;}if(label==='save'){
 const data=result?.data??result?.response;
 for(const [key,value] of Object.entries({status:result?.status??data?.status,errorCode:result?.error?.code??data?.error?.code??data?.errorCode,code:result?.code??data?.code,reason:result?.error?.reason??data?.reason})){
  if(Number.isSafeInteger(value)||(typeof value==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(value)))error.diagnostics[key]=value;
 }
 const violations=[result?.itemViolations,result?.data?.itemViolations,result?.response?.itemViolations,result?.error?.itemViolations,data?.error?.itemViolations].filter(Array.isArray).flat();
 error.diagnostics.conflictingItemIds=[...new Set(violations.flatMap(v=>Array.isArray(v?.itemIds)?v.itemIds.map(id).filter(Boolean):[id(v?.itemId)].filter(Boolean)))].slice(0,100);
}
if(label==='submit'&&Number(result?.status)===409&&Array.isArray(result?.data?.itemViolations)){
 const violations=result.data.itemViolations;
 error.diagnostics.conflictingItemIds=[...new Set(violations.flatMap(v=>Array.isArray(v?.itemIds)?v.itemIds.map(id).filter(Boolean):[]))].slice(0,100);
}
finish(error);}else finish(null,result);});}catch(error){finish(error);}});}
 let salePlan=null;
 function salePrices(item){
  const band=item.getPriceLimits?.(),average=item.getMarketAverage?.(),currency=runtime.UTCurrencyInputControl;
  if(!money(average)||!money(band?.minimum)||!money(band?.maximum)||!currency?.getIncrementBelowVal||!currency?.getIncrementAboveVal)return null;
  const target=Math.min(band.maximum,Math.max(currency.getIncrementAboveVal(band.minimum),average));
  const below=currency.getIncrementBelowVal(target);
  const buy=currency.getIncrementAboveVal(below)===target?target:below;
  const bid=currency.getIncrementBelowVal(buy);
  return buy<=band.maximum&&bid>=band.minimum&&bid<buy?{average,bid,buy}:null;
 }
 async function sale(action,request){
  if(busy)return {status:'execution-busy'};
  const plan=salePlan;salePlan=null;
  if(action==='sale-list'&&(!plan||request?.token!==plan.token||now()-plan.created>120000))return {status:'sale-expired'};
  const service=runtime.services?.Item;
  if(typeof service?.requestTransferItems!=='function'||typeof service.list!=='function')return {status:'sale-unavailable'};
  busy=true;cancelled=false;const listed=[];
  try{
   const response=await observe(service.requestTransferItems(),'transfer-list');
   const items=response.response?.items??response.data?.items;
   if(!Array.isArray(items))throw Error('transfer-list-invalid');
   const rows=[],skipped=[];
   for(const item of items){
    if(item?.type!=='player'||!id(item.id))continue;
    const auction=item.getAuctionData?.();
    if(!auction||typeof auction.isValid!=='function'||auction.isSelling?.()||auction.isSold?.()||item.isTradeable?.()!==true||item.isLocked?.()===true)continue;
    if(auction.isValid()&&!(auction.tradeOwner&&auction.isExpired?.()===true))continue;
    const name=String(item._staticData?.commonName||item._staticData?.name||item.commonName||item.name||item.definitionId).slice(0,100);
    const prices=salePrices(item);
    if(!prices){skipped.push(name);continue;}
    rows.push({itemId:String(item.id),name,...prices});
   }
   if(action==='sale-preview'){
    const token=String(++sequence)+'-'+now();
    salePlan={token,created:now(),rows};
    return {status:'sale-preview-ready',token,rows,skipped};
   }
   const live=new Map(rows.map(row=>[row.itemId,row])),entities=new Map(items.map(item=>[String(item.id),item]));
   if(plan.rows.some(row=>JSON.stringify(row)!==JSON.stringify(live.get(row.itemId))))return {status:'sale-changed',listed};
   for(const row of plan.rows){
    if(listed.length)await pause(3000);
    if(cancelled)return {status:'cancelled',listed};
    try{await observe(service.list(entities.get(row.itemId),row.bid,row.buy,3600),'sale');}
    catch(error){return {status:error.message,listed,failed:row.name,details:error.diagnostics||null};}
    listed.push(row.name);
   }
   return {status:'sale-complete',listed};
  }catch(error){return {status:error.message,listed};}finally{busy=false;}
 }
 function current(expected){if(cancelled)throw Error('cancelled');const c=challenge();if(!c||String(c.id)!==String(expected)||(operationChallenge&&c!==operationChallenge))throw Error('challenge-changed');if(c.hasExpired?.()===true)throw Error('ea-challenge-expired');return c;}
 function original(c){const slots=c.squad.getPlayers();if(!Array.isArray(slots)||slots.length>30||slots.some(s=>typeof s.getItem!=='function'))throw Error('squad-unavailable');return {slots,items:slots.map(s=>s.getItem())};}
 function signature(c){return original(c).items.map(p=>String(p?.id||0)+':'+String(p?.definitionId||0)).join('|');}
 function playableSlots(slots){
  return slots.map((slot,index)=>({slot,index})).filter(({slot,index})=>index<11&&slot.position&&slot.isBrick?.()!==true&&slot.isCustomBrick?.()!==true&&(!slot.requirement?.playerType||slot.requirement.playerType==='DEFAULT'));
 }
 function layout(c,items){
  const {slots,items:before}=original(c),open=playableSlots(slots);
  if(open.length!==items.length)throw Error('slot-count-mismatch');
  const matches=new Map();
  function assign(index,seen){const p=items[index],positions=p.possiblePositions||p.basePossiblePositions||p.getBasePossiblePositions?.()||[];
   for(const {slot,index:slotIndex} of open){if(seen.has(slotIndex)||!positions.includes(slot.position.typeId))continue;seen.add(slotIndex);if(!matches.has(slotIndex)||assign(matches.get(slotIndex),seen)){matches.set(slotIndex,index);return true;}}return false;
  }
  // Maximize natural positions; SBCs can permit out-of-position cards.
  // Native meetsRequirements remains mandatory before any purchase.
  const chemistryOrder=items.map((player,index)=>{
   const links=[player.teamId??player.clubId,player.leagueId,player.nationId];
   const score=items.reduce((total,other)=>{
    if(other===player)return total;
    const otherLinks=[other.teamId??other.clubId,other.leagueId,other.nationId];
    return total+links.reduce((sum,link,i)=>sum+(id(link)&&String(link)===String(otherLinks[i])?(i===0?3:2):0),0);
   },0);
   return {index,score};
  }).sort((a,b)=>b.score-a.score);
  for(const {index} of chemistryOrder)assign(index,new Set());
  const assigned=new Set(matches.values()),remaining=items.map((_,i)=>i).filter(i=>!assigned.has(i));
  for(const {index}of open)if(!matches.has(index))matches.set(index,remaining.shift());
  const planned=before.slice();for(const [slot,index]of matches)planned[slot]=items[index];return {before,planned};
 }
 function validate(c,items,probe=false){checkTotw(c,items);const versions=new Set(),assets=new Set();for(const item of items){const version=String(item.definitionId),asset=id(item.assetId)||id(item.databaseId);if(versions.has(version)||(asset&&assets.has(asset)))throw Error('duplicate-player');versions.add(version);if(asset)assets.add(asset);}const {before,planned}=layout(c,items);try{c.squad.removeAllItems();c.squad.setPlayers(planned,true);const passed=c.meetsRequirements()===true;if(!passed&&!probe)throw Error('ea-requirements-failed');const actual=original(c).items;if(planned.some((p,i)=>String(actual[i]?.id)!==String(p?.id)))throw Error('placement-mismatch');const failedRequirements=[];
 if(probe&&typeof c.isRequirementMet==='function')for(const rule of c.eligibilityRequirements||[]){
  if(c.isRequirementMet(rule)===false)failedRequirements.push(String(rule.buildString?.()||'EA koşulu').slice(0,240));
 }
 return {passed,planned,failedRequirements,rating:c.squad.getRating?.()??null,chemistry:c.squad.getChemistry?.()??null};}finally{c.squad.removeAllItems();c.squad.setPlayers(before,true);}}
 async function refreshProtection(protection,players){
  if(!protection)return;
  try{protection.refresh(players);}
  catch(error){
   const service=runtime.services?.Squad;
   if(error.message!=='club-squads-unavailable'||typeof service?.requestSquadList!=='function')throw error;
   try{await observe(service.requestSquadList(),'squad-protection');}
   catch{throw error;}
   if(cancelled)throw Error('cancelled');
   protection.refresh(players);
  }
 }
 const policyApi=()=>runtime.FCSBCClubPolicy||globalThis.FCSBCClubPolicy||(typeof require==='function'?require('./club-policy.js'):null);
 const isTotw=p=>policyApi()?.isTotw?.(p)===true;
 function checkTotw(c,items){
  if(!policy?.totw)return;
  if(policyApi().totwCount(c)!==policy.totw||items.filter(isTotw).length!==policy.totw)throw Error('totw-mismatch');
 }
 function setPolicy(request){const api=policyApi();const count=api?.totwCount?.(operationChallenge)||0;
  if(count&&request.requirements?.some(r=>r.key==='totw'&&(r.operator==='max'||r.value!==count)))throw Error('totw-mismatch');
  if(!count&&request.requirements?.some(r=>r.key==='totw'&&r.operator!=='max'&&r.value>0))throw Error('totw-mismatch');
  if(count||request.totwApproval){
   if(!count||request.totwApproval?.count!==count||String(request.totwApproval?.challengeId)!==String(operationChallenge?.id))throw Error('totw-approval-required');
  }
  policy=request?.clubPolicy||count?(api?api.create(runtime,request.clubPolicy||{},count):null):null;if(request?.clubPolicy&&!policy)throw Error('club-policy-unavailable');}
 async function search(resourceId,cap,challengeId,filter,guard=()=>current(challengeId),marketPolicy){
  const service=runtime.services.Item;
  const previous=marketRequests.get(service);
  if(previous!=null){const delay=1200-(now()-previous);if(delay>0)await pause(delay);}
  guard();const criteria=new runtime.UTSearchCriteriaDTO();criteria.type=runtime.SearchType?.PLAYER??'player';criteria.category=runtime.SearchCategory?.ANY??'any';if(filter)Object.assign(criteria,filter);else criteria.defId=[Number(resourceId)];if(money(cap))criteria.maxBuy=cap;criteria.count=21;criteria.offset=0;
  lastSearch={resourceId,status:'requesting',requested:{club:criteria.club,league:criteria.league,nation:criteria.nation,maxBuy:criteria.maxBuy},responsePath:null,returnedItems:null,sample:[]};
  // EA starts a new criteria search by clearing its page cache.
  runtime.services.Item.clearTransferMarketCache?.();
  marketRequests.set(service,now());
  let response;
  try{response=await observe(service.searchTransferMarket(criteria,1),'market');}
  catch(error){lastSearch={...lastSearch,status:error.message,response:error.diagnostics||null,definitiveRejection:error.definitive===true};throw error;}
  guard();
  const items=Array.isArray(response.data?.items)?response.data.items:response.response?.items;lastSearch={resourceId,responsePath:Array.isArray(response.data?.items)?'data.items':Array.isArray(response.response?.items)?'response.items':null,returnedItems:Array.isArray(items)?items.length:null,matchingVersionCount:Array.isArray(items)?items.filter(p=>String(p?.definitionId)===resourceId).length:0,requested:{club:criteria.club,league:criteria.league,nation:criteria.nation,maxBuy:criteria.maxBuy},clubMatches:filter?.club&&Array.isArray(items)?items.filter(p=>linkedClub(p.teamId??p.clubId,filter.club)).length:null,sample:Array.isArray(items)?items.slice(0,3).map(p=>{let a;try{a=p?.getAuctionData?.();}catch{}return {clubId:p?.teamId??p?.clubId??null,rating:p?.rating??null,eligible:eligible(p,'market',marketPolicy),buyNow:a?.buyNowPrice??null,type:typeof p?.type==='string'?p.type.slice(0,20):null,hasDefinitionId:!!id(p?.definitionId),loans:Number.isSafeInteger(p?.loans)?p.loans:null,hasBuyNow:money(a?.buyNowPrice),hasRemaining:typeof a?.getSecondsRemaining==='function',hasCanBuy:typeof a?.canBuy==='function'};}):[]};if(!Array.isArray(items))throw Error('market-response-invalid');
  return items.filter(p=>{const a=p.getAuctionData?.();return eligible(p,'market',marketPolicy)&&(!filter?.rarities||isTotw(p))&&(!filter?.club||linkedClub(p.teamId??p.clubId,filter.club))&&(!filter?.league||String(p.leagueId)===String(filter.league))&&(!filter?.nation||String(p.nationId)===String(filter.nation))&&(!resourceId||String(p.definitionId)===resourceId)&&money(a?.buyNowPrice)&&(!money(cap)||a.buyNowPrice<=cap)&&typeof a.getSecondsRemaining==='function'&&a.getSecondsRemaining()>0;}).sort((a,b)=>a.getAuctionData().buyNowPrice-b.getAuctionData().buyNowPrice);
 }
 function coins(){const currency=runtime.GameCurrency?.COINS;if(currency==null)throw Error('currency-unavailable');const value=runtime.services?.User?.getUser?.()?.getCurrency?.(currency)?.amount;if(!Number.isSafeInteger(value)||value<0)throw Error('currency-unavailable');return value;}
 let activeScan=null;
 function stopClubScan(){
  if(activeScan)activeScan.stop=true;
  return {status:'cancelling'};
 }
 function persona(){
   const p=runtime.services?.User?.getUser?.()?.selectedPersona;
   return id(typeof p==='object'?p?.id??p?.personaId:p);
  }
 async function scanClub(){
  if(busy||activeScan)return {status:'execution-busy'};
  const owner=persona();
  if(!owner)return {status:'account-unavailable'};
  const job={stop:false};activeScan=job;busy=true;
  function guard(){
   if(job.stop)throw Error('cancelled');
   if(persona()!==owner)throw Error('account-unavailable');
  }
  try{
   guard();
   const cards=await loadClub(null,true,null,true,guard);
   guard();
   const counts={bronze:0,silver:0,gold:0,special:0,unknown:0};
   for(const p of cards){
    let special;
    try{special=typeof p.isSpecial==='function'?p.isSpecial():p.isSpecial;}catch{}
    if(special===true)counts.special++;
    else if(special!==false||!Number.isInteger(p.rating)||p.rating<1||p.rating>99)counts.unknown++;
    else if(p.rating<65)counts.bronze++;
    else if(p.rating<75)counts.silver++;
    else counts.gold++;
   }
   const read=cards.scanReport,expected=read.expectedPlayers;
   const verified=!cards.partial&&expected!=null&&expected===cards.length;
   return {status:'club-scan-result',verified,expected,read:cards.length,counts,
    additional:read.recovery?.additionalPlayers||0,rejection:read.rejection,finishedAt:now()};
  }catch(error){return {status:error.message||'club-read-unavailable'};}
  finally{activeScan=null;busy=false;stage='idle';}
 }
 async function loadClub(challengeId,allowPartial=false,requiredIds=null,forSolver=false,check=()=>current(challengeId)){
  const owner=persona();
  function guard(){
   check();
   if(persona()!==owner)throw Error('account-unavailable');
  }
  guard();
  const service=runtime.services?.Club;if(typeof service?.search!=='function')throw Error('club-read-unavailable');stage='reading-live-club';const players=new Map();let offset=0;
  const type=runtime.SearchType?.PLAYER??'player';
  let requests=0,total=null,stall=null;
  async function read(operation,criteria){
   try{return await observe(operation==='stats'?service.getStats():service.search(criteria),'club');}
   catch(error){
    const group=operation==='stats'?(recovery.generalRead!=null&&recovery.refreshRequested?'STATS_REFRESH':'STATS'):scans.at(-1)?.group;
    const filters={};
    if(criteria){
     for(const key of ['type','level','ovrMin','ovrMax','excludeLimitedUse','excludeTimeEvo','isFavorite']){
      const v=criteria[key];
      if(v===null||typeof v==='boolean'||Number.isFinite(v)||(typeof v==='string'&&/^[a-z0-9_-]{1,40}$/i.test(v)))filters[key]=v;
     }
     if(Array.isArray(criteria.defId)&&criteria.defId.length)filters.defId=criteria.defId.slice(0,20).filter(v=>id(v));
    }
    error.clubRead={operation,group,filters,requests,offset:criteria?.offset??null,count:criteria?.count??null,level:criteria?.level??null,uniquePlayers:players.size,response:error.diagnostics||null};
    throw error;
   }
  }
  const scans=[],recovery={},stale=new Set(),conflicts=new Set();
  // Live results are keyed by the club item, never by player or version.
  function merge(p,summary){
   const key=id(p?.id),def=id(p?.definitionId);
   if(p?.type!=='player'||!key||!def||p.concept===true){
    summary.invalid=(summary.invalid||0)+1;return;
   }
   if(inventory?.confirmed?.has(key)){stale.add(key);return;}
   const old=players.get(key);
   if(old&&String(old.definitionId)!==def){conflicts.add(key);players.delete(key);}
   if(conflicts.has(key))return;
   if(!old||Number.isInteger(p.rating)||!Number.isInteger(old.rating))players.set(key,p);
  }
  // A stale count is safe to reconcile only when the entire remaining ID set matches.
  const reconciled=()=>inventory?.remaining&&total===inventory.original&&total>players.size&&
   players.size===inventory.remaining.size&&[...players.keys()].every(key=>inventory.remaining.has(key));
  const requiredFound=()=>requiredIds?.length>0&&requiredIds.every(key=>players.has(String(key)));
  function finish(verified,reason){
   if(conflicts.size){verified=false;reason='conflicting-items';recovery.conflictingItems=conflicts.size;}
   if(stale.size)recovery.ignoredSubmitted=stale.size;
   const details={...stall,requests,expectedPlayers:total,uniquePlayers:players.size,reason,scans,recovery};
   if(inventory&&!requiredIds){
    // The first observed set is a comparison point, never proof of completeness.
    if(!inventory.baseline){
     inventory.baseline={reported:total,ids:new Set(players.keys())};
    }
    const base=inventory.baseline,used=inventory.confirmed||new Set();
    let consumed=0,missing=0,added=0,stillListed=stale.size;
    for(const key of base.ids){
     if(used.has(key))consumed++;
     else if(!players.has(key))missing++;
    }
    for(const key of players.keys()){
     if(used.has(key))stillListed++;
     else if(!base.ids.has(key))added++;
    }
    Object.assign(details,{
     initialReportedPlayers:base.reported,initialReadPlayers:base.ids.size,
     initialGap:base.reported==null?null:base.reported-base.ids.size,
     confirmedClubSubmissions:used.size,consumedFromInitial:consumed,
     remainingFromInitial:base.ids.size-consumed,unexplainedMissing:missing,
     newlyObserved:added,consumedStillListed:stillListed
    });
    if(stillListed&&!reconciled()&&total!==players.size){
     verified=false;
     details.reason='submitted-items-still-listed';
    }
   }
   if(verified&&inventory&&!requiredIds){
    if(total===players.size){
     inventory.original=total;
     inventory.remaining=new Set(players.keys());
    }else if(reconciled()){
     details.reportedPlayers=total;
     details.consumedPlayers=total-players.size;
     details.expectedPlayers=players.size;
     details.reason='confirmed-submissions';
    }
   }
   if(recovery.generalRead!=null){
    recovery.additionalPlayers=players.size-recovery.generalRead;
    recovery.unresolved=details.expectedPlayers==null?null:details.expectedPlayers-players.size;
   }
   const list=Object.assign([...players.values()],{scanReport:details});
   if(verified)return list;
   if(allowPartial&&(players.size||forSolver))return Object.assign(list,{partial:details});
   throw Object.assign(Error('club-incomplete'),{clubRead:details});
  }
  async function scan(count,level,label,filter=null){
   const seen=new Set(),summary={group:label,pages:0,added:0,stop:'request-limit'};
   scans.push(summary);
   offset=filter?.start||0;
   while(requests<200&&summary.pages<(filter?.limit||200)){
    if(requests)await pause(500);
    guard();
    const criteria=new runtime.UTSearchCriteriaDTO();
    criteria.type=type;criteria.count=count;criteria.offset=offset;
    if(level!=null)criteria.level=level;
    if(filter?.order!=null){criteria.sortBy=filter.by;criteria.sort=filter.order;}
    if(filter?.max||'excludeLimitedUse' in criteria)criteria.excludeLimitedUse=false;
    if(filter?.max||'excludeTimeEvo' in criteria)criteria.excludeTimeEvo=false;
    if(filter?.max||'isFavorite' in criteria)criteria.isFavorite=null;
    if(filter?.defs)criteria.defId=filter.defs.map(Number);
    if(filter?.max){if(filter.min)criteria.ovrMin=filter.min;criteria.ovrMax=filter.max;}
    requests++;summary.pages++;
    const result=await read('search',criteria);guard();
    const data=result.response||result.data;
    if(!Array.isArray(data?.items))throw Error('club-response-invalid');
    const before=seen.size,oldSize=players.size;
    const tier={BRONZE:0,SILVER:1,GOLD:2}[label];
    for(const p of data.items)if(p?.type==='player'){
     if(!id(p.id)){summary.invalid=(summary.invalid||0)+1;continue;}
     if(filter?.defs){
      const def=id(p.definitionId);
      if(!filter.defs.includes(def)){summary.filterIgnored=true;continue;}
      if(filter.hints.get(String(p.id))!==def)continue;
     }
     if(filter?.max&&(!Number.isInteger(p.rating)||p.rating<filter.min||p.rating>filter.max)){
      summary.filterIgnored=true;continue;
     }
     if(tier!=null&&Number.isInteger(p.rating)&&tier!==(p.rating<65?0:p.rating<75?1:2))summary.filterIgnored=true;
     seen.add(String(p.id));merge(p,summary);
    }
    summary.added+=players.size-oldSize;
    summary.unique=seen.size;
    if(data.items.length>count)summary.oversized=true;
    if(label!=='ALL'&&total!=null&&players.size===total&&!requiredIds?.length&&oldSize<total){
     summary.stop='count-reached';return true;
    }
    if(requiredFound()){summary.stop='required-found';return true;}
    if(filter?.hints&&[...filter.hints].every(([key,def])=>!filter.defs.includes(def)||players.has(key))){
     summary.stop='ids-verified';return true;
    }
    if(summary.filterIgnored){summary.stop="filter-ignored";return false;}
    if(data.items.length&&seen.size===before){
     stall={page:requests,offset,returned:data.items.length,level:level??null};
     summary.stop='repeated-page';return false;
    }
    if(data.retrievedAll===true||data.endOfList===true||!data.items.length){
     summary.stop=data.items.length?'end-marker':'empty';return true;
    }
    // A cumulative response can contain the entire prefix again.
    const fresh=seen.size-before;
    if(offset>0&&fresh>0&&fresh<data.items.length&&before===offset&&seen.size===data.items.length){
     offset+=fresh;summary.cumulative=true;
    }else offset+=data.items.length;
   }
   if(requests<200)summary.stop='probe-limit';
   return false;
  }
  async function collect(){
  const ended=await scan(100,null,'ALL');
  // A targeted recheck never establishes that other items are absent.
  if(requiredFound())return finish(false,'required-found');
  recovery.generalRead=players.size;
  const playerType=runtime.ClubItemTypeEnum?.PLAYERS??(typeof ClubItemTypeEnum!=='undefined'?ClubItemTypeEnum.PLAYERS:null);
  async function readTotal(){
   await pause(500);guard();
   const stats=await read('stats');guard();
   const rows=(stats.response||stats.data)?.stats;
   const raw=Array.isArray(rows)?rows.find(row=>String(row?.type)===String(playerType))?.count:null;
   if(/^(0|[1-9]\d*)$/.test(String(raw))&&Number.isSafeInteger(Number(raw)))total=Number(raw);
  }
  if(playerType!=null&&typeof service.getStats==='function')await readTotal();
  const levels=runtime.SearchLevel||(typeof SearchLevel!=='undefined'?SearchLevel:null);
  const names=['BRONZE','SILVER','GOLD','SPECIAL'];
  const groups=names.filter(k=>levels?.[k]!=null);
  if(reconciled())return finish(true,'confirmed-submissions');
  const matches=()=>total!==null&&(players.size===total||reconciled());
  const mismatch=total!==null&&!matches();
  // An end marker may only describe the cached subset. Check every tier
  // when the count is missing or inconsistent, including partially missing tiers.
  const roster=[...players.values()];
  const missingTier=groups.length>0&&(!roster.some(p=>p.rating<65)||
   !roster.some(p=>p.rating>=65&&p.rating<75)||!roster.some(p=>p.rating>=75));
  const suspect=ended&&(missingTier||(requiredIds?.length>0&&groups.length>0));
  if(matches()&&!suspect)return finish(true,'count-verified');
  if(ended&&total===null&&!groups.length&&!scans[0].invalid&&!stale.size){
   if(roster.length<100)return finish(true,'end-marker');
   // No independent count or tier service. Keep the inventory provisional.
   return finish(false,'unverified');
  }
  // Re-read the aggregate once. A cached count is not evidence of missing cards.
  if(mismatch&&typeof service.clubDao?.resetStatsCache==='function'&&
     (!inventory?.statsRefreshAt||now()-inventory.statsRefreshAt>=60000)){
   guard();
   const previous=total;
   let reset=false;
   try{service.clubDao.resetStatsCache();reset=true;}catch{recovery.statsRefresh='unsupported';}
   if(reset){
    recovery.refreshRequested=true;
    if(inventory)inventory.statsRefreshAt=now();
    await readTotal();
    recovery.previousTotal=previous;
    recovery.refreshedTotal=total;
    if(matches())return finish(true,'count-refreshed');
   }
  }
  // A cached page may contain hundreds of items despite count=100.
  // Test the requested cursor once, then use independent orderings.
  const short=()=>total!=null?players.size<total:!ended;
  if(short()&&scans[0].oversized&&scans[0].pages===2&&scans[0].stop==='repeated-page'){
   await scan(100,null,'CURSOR',{start:100,limit:1});
   if(requiredFound())return finish(false,'required-found');
   if(matches())return finish(true,'cursor-recovered');
  }
  const sorts=runtime.SearchSortType||(typeof SearchSortType!=='undefined'?SearchSortType:null);
  const orders=runtime.SearchSortOrder||(typeof SearchSortOrder!=='undefined'?SearchSortOrder:null);
  if(short()&&sorts&&orders){
   const before=players.size;
   for(const [label,by,order] of [['LOW_FIRST',sorts.RATING,orders.ASCENDING],['NEW_FIRST',sorts.RECENCY,orders.DESCENDING]]){
    if(by==null||order==null||requests>=200)continue;
    await scan(100,null,label,{by,order,limit:Math.min(30,Math.ceil((total||players.size)/100)+2)});
    recovery.addedBySort=players.size-before;
    if(requiredFound())return finish(false,'required-found');
    if(matches())return finish(true,'order-recovered');
   }
  }
  // The local club is a source of search hints only. Never merge cached objects.
  if(total!==null&&players.size<total){
   const hints=new Map();
   for(const p of club()){
    const key=id(p.id),def=id(p.definitionId);
    if(key&&def&&!players.has(key)&&!inventory?.confirmed?.has(key)&&p.concept!==true)hints.set(key,def);
   }
   recovery.cacheCandidates=hints.size;
   const defs=[...new Set(hints.values())];
   const before=players.size;
   for(let i=0;i<defs.length&&requests<200&&players.size<total;i+=20){
    const batch=defs.slice(i,i+20);
    await scan(100,null,'VERIFY_IDS',{defs:batch,hints});
    if(requiredFound())return finish(false,'required-found');
    if(scans.at(-1).filterIgnored)break;
   }
   recovery.verifiedFromCache=players.size-before;
   if(matches())return finish(true,'verified-club-items');
  }
  let allEnded=groups.length===names.length&&new Set(groups.map(k=>levels[k])).size===names.length;
  for(const key of groups){
   if(!await scan(100,levels[key],key))allEnded=false;
   if(requiredFound())return finish(false,'required-found');
   if(mismatch&&matches())return finish(true,'count-recovered');
  }
  if(!matches()&&(ended||stall)&&requests<200&&((total!==null&&players.size<total)||(total===null&&!allEnded&&suspect))){
   await scan(50,null,'RECHECK');
   if(requiredFound())return finish(false,'required-found');
  }
  // Non-overlapping ranges provide a second path when pagination returns a cached page.
  if(total!==null&&players.size<total&&requests<200){
   const probe=new runtime.UTSearchCriteriaDTO();probe.type=type;
   if('ovrMin' in probe&&'ovrMax' in probe){
    const before=players.size;
    for(const [min,max] of [...(levels?.BRONZE==null?[[0,64]]:[]),[65,74],[75,82],[83,99]]){
     if(requests>=200||players.size>=total)break;
     await scan(100,null,'OVR-'+min+'-'+max,{min,max});
     if(requiredFound())return finish(false,'required-found');
     if(scans.at(-1).filterIgnored)break;
    }
    recovery.addedByRating=players.size-before;
   }
  }
  if(matches())return finish(true,'count-verified');
  if(total===null&&allEnded&&!scans.some(s=>s.invalid)&&!stale.size)return finish(true,'tiers-verified');

  return finish(false,total===null?'unverified':'count-mismatch');
  }
  try{return await collect();}catch(error){
   const failure=error.clubRead;
   // Preserve valid rows on optional query rejection. Never suppress throttling,
   // authentication failures, cancellation or a changed challenge/account.
   if(!allowPartial||!players.size||error.message!=='club-rejected'||!failure||
      [401,403,429].includes(Number(failure.response?.status)))throw error;
   guard();
   if(failure.operation==='search')scans.at(-1).stop='rejected';
   const partial=finish(false,'supplemental-rejected');
   partial.partial.rejection=failure;
   partial.partial.marketBlocked=true;
   partial.partial.canVerifyRequired=!!failure.group?.startsWith('OVR-')&&Number(failure.response?.status)===400&&Number(failure.response?.errorCode)===460;
   return partial;
  }
 }
 // An incomplete inventory is sufficient to use a card, never to infer absence.
 async function confirmMissing(c,players,resources,force=false){
  if(!players.partial&&!force)return;
  const known=new Set(players.map(p=>String(p.definitionId)));
  const seen=new Set(players.map(p=>String(p.id)));
  for(const resource of new Set(resources.map(String))){
   if(known.has(resource))continue;
   const details={...players.partial,operation:'verify-version',resourceId:resource};
   const incomplete=()=>{throw Object.assign(Error('club-incomplete'),{clubRead:details});};
   if(!id(resource))incomplete();
   const criteria=new runtime.UTSearchCriteriaDTO();
   criteria.type=runtime.SearchType?.PLAYER??'player';
   criteria.offset=0;criteria.count=100;criteria.defId=[Number(resource)];
   await pause(500);current(c.id);
   let result;
   try{result=await observe(runtime.services.Club.search(criteria),'club');}
   catch(error){error.clubRead={...details,group:'VERIFY_VERSION',filters:{type:criteria.type,defId:[Number(resource)]},offset:0,count:100,response:error.diagnostics||null};throw error;}
   current(c.id);
   const data=result.response||result.data;
   if(!Array.isArray(data?.items)||data.items.some(p=>p?.type!=='player'||!id(p.id)||String(p.definitionId)!==resource))incomplete();
   if(!data.items.length&&data.retrievedAll!==true&&data.endOfList!==true)incomplete();
   for(const p of data.items)if(!seen.has(String(p.id))){players.push(p);seen.add(String(p.id));}
  }
 }
 async function prepare(request){
  if(busy)return {status:'execution-busy'};busy=true;cancelled=false;prepared=null;spent=0;operationChallenge=null;lastSearch=null;excluded=new Set((Array.isArray(request?.excludedItemIds)?request.excludedItemIds:[]).slice(0,10000).map(id).filter(Boolean));
  try{
   if(!money(request?.budget)||!money(request?.cap))throw Error('budget-required');const c=current(request.challengeId),caps=snapshot().capabilities;operationChallenge=c;
   if((!request.clubOnly&&!caps.market)||!caps.fill)throw Error('ea-capability-unavailable');const initial=signature(c),owner=persona(),plans=[];
   if(!Array.isArray(request.solutions)||!request.solutions.length||request.solutions.length>3)throw Error('invalid-solutions');
   if(request.solutions.some(s=>!Array.isArray(s.slots)||!s.slots.length||s.slots.length>11||s.slots.some(slot=>!id(slot.resourceId)||slot.identityConflict)))throw Error('unresolved-identities');
   setPolicy(request);
   // Reuse only the exact solution in this repeat step. Execute still reads live ownership.
   const solution=request.solutions[0],solvedClub=solvedClubs.get(solution);
   solvedClubs.delete(solution);
   const reuse=solvedClub&&request.solutions.length===1&&solvedClub.challenge===c&&solvedClub.signature===initial&&now()-solvedClub.time<5000;
   const available=reuse?solvedClub.players:await loadClub(c.id,true);
   const verifyOwnership=request.solutions.some(s=>s.verifyOwnership===true);
   if(verifyOwnership&&available.partial?.canVerifyRequired)available.partial.marketBlocked=false;
   if(!request.clubOnly&&!available.partial?.marketBlocked)await confirmMissing(c,available,request.solutions.flatMap(s=>s.slots.map(slot=>slot.resourceId)),verifyOwnership);
   await refreshProtection(policy,available);current(c.id);available.sort((a,b)=>(policy?.rank(a)||0)-(policy?.rank(b)||0));
   for(const solution of request.solutions){
    if(!Array.isArray(solution.slots)||!solution.slots.length||solution.slots.length>11||solution.slots.some(s=>!id(s.resourceId)||s.identityConflict))throw Error('unresolved-identities');
    const used=new Set(),lines=[];let cost=0,reason=null,failure=null;
    stage='quoting-market';
    for(const slot of solution.slots){
     current(c.id);const resourceId=String(slot.resourceId),owned=available.find(p=>eligible(p)&&(!slot.itemId||String(p.id)===String(slot.itemId))&&String(p.definitionId)===resourceId&&!used.has(String(p.id))&&(slot.rating==null||p.rating===slot.rating));
     if(owned){used.add(String(owned.id));lines.push({resourceId,item:owned,owned:true});continue;}
     if(available.partial?.marketBlocked){reason="club-incomplete";failure={resourceId};break;}
     if(request.clubOnly||slot.itemId||((verifyOwnership||available.partial)&&available.some(p=>String(p.definitionId)===resourceId))){reason='club-item-unavailable';failure={resourceId,itemId:slot.itemId||null};break;}
     const listings=await search(resourceId,request.cap,c.id),item=listings.find(p=>!used.has(String(p.id))&&(slot.rating==null||p.rating===slot.rating));
     if(!item){reason='market-player-unavailable';failure={resourceId,name:typeof slot.name==='string'?slot.name.slice(0,100):null,rating:slot.rating??null,cap:request.cap,market:lastSearch};break;}used.add(String(item.id));const price=item.getAuctionData().buyNowPrice;cost+=price;lines.push({resourceId,item,owned:false,price});await pause(500);
    }
    if(!reason&&cost>request.budget)reason='over-budget';
    if(!reason){stage='validating-ea-rules';try{validate(c,lines.map(l=>l.item));}catch(error){reason=error.message;}}
    plans.push({solutionId:solution.solutionId,name:solution.name,replacements:solution.replacements,lines,cost,reason,failure});
   }
   current(c.id);if(signature(c)!==initial)throw Error('squad-changed');const viable=plans.filter(p=>!p.reason).sort((a,b)=>a.cost-b.cost),best=viable[0];
   if(owner!==persona())throw Error('account-unavailable');
   if(best){prepared={...best,owner,verifyOwnership,approvedPolicy:policy,clubOnly:request.clubOnly===true,token:String(++sequence)+'-'+now(),challengeId:String(c.id),createdAt:now(),budget:request.budget,cap:request.cap,signature:initial};}
   return {status:best?'execution-ready':available.partial?.marketBlocked?'club-incomplete':'no-executable-solution',token:prepared?.token||null,challengeId:String(c.id),clubPlayers:available.length,clubComplete:!available.partial,clubRead:available.partial,selectedSlots:best?best.lines.map((line,slot)=>({slot,resourceId:line.resourceId,rating:line.item.rating,...(line.owned?{itemId:String(line.item.id)}:{})})):[],ownedItemIds:best?best.lines.filter(l=>l.owned).map(l=>String(l.item.id)):[],clubPolicy:policy?.settings||null,plans:plans.map(p=>({solutionId:p.solutionId,name:p.name,replacements:p.replacements,cost:p.cost,owned:p.lines.filter(l=>l.owned).length,missing:p.lines.filter(l=>!l.owned).length,reason:p.reason,failure:p.failure,cards:p.reason?[]:p.lines.map(({item,owned,price,resourceId})=>({name:String(item._staticData?.commonName||item._staticData?.name||item.commonName||item.name||resourceId).slice(0,100),rating:item.rating,owned,price:price??null,eaAverage:item.isTradeable?.()===false?0:item.getMarketAverage?.()||null})),purchases:p.lines.filter(l=>!l.owned).map(l=>({resourceId:l.resourceId,name:String(l.item._staticData?.commonName||l.item._staticData?.name||l.item.commonName||l.item.name||l.resourceId).slice(0,100),price:l.price}))})),selectedSolutionId:best?.solutionId||null};
  }catch(error){return {status:error.message,market:lastSearch,...(error.clubRead?{clubRead:error.clubRead}:{})};}finally{if(policy?.totw)policy=null;busy=false;stage='idle';}
 }
 async function recheckSave(c,plan,actual,error){
  const response=error.diagnostics||{};
  const attempted=actual.map(p=>({itemId:String(p.id),resourceId:String(p.definitionId)}));
  const recovery={attempted,invalidItemIds:[],checked:false};
  const codes=[response.status,response.errorCode,response.code].map(Number);
  if(!error.definitive||[response.code,response.errorCode,response.reason].some(v=>/rate.?limit|too.?many|throttl|captcha|unauthori|forbidden|session.?expired/i.test(String(v)))||codes.some(n=>[401,403,429,458,459].includes(n)||n>=500)){
   recovery.blocked=true;return recovery;
  }
  try{
   await pause(1200);
   if(plan.owner!==persona())throw Error('account-unavailable');
   current(c.id);
   if(signature(c)!==plan.signature)throw Error('squad-changed');
   const roster=await loadClub(c.id,true,attempted.map(x=>x.itemId));
   const missing=attempted.filter(a=>!roster.some(p=>String(p.id)===a.itemId));
   const verifiedAbsent=new Set();
   if(roster.partial&&missing.length&&!roster.partial.rejection){
    for(const a of missing){
     const q=new runtime.UTSearchCriteriaDTO();
     q.type=runtime.SearchType?.PLAYER??'player';q.defId=[Number(a.resourceId)];q.offset=0;q.count=100;
     await pause(500);current(c.id);
     if(plan.owner!==persona())throw Error('account-unavailable');
     const reply=await observe(runtime.services.Club.search(q),'club');
     current(c.id);
     const data=reply.response||reply.data;
     if(!Array.isArray(data?.items)||data.items.some(p=>p?.type!=='player'||!id(p.id)||String(p.definitionId)!==a.resourceId))continue;
     const exact=data.items.find(p=>String(p.id)===a.itemId);
     if(exact)roster.push(exact);
     else if(data.retrievedAll===true||data.endOfList===true)verifiedAbsent.add(a.itemId);
    }
   }
   if(plan.owner!==persona())throw Error('account-unavailable');
   await refreshProtection(policy,roster);
   current(c.id);
   if(signature(c)!==plan.signature)throw Error('squad-changed');
   const byId=new Map(roster.map(p=>[String(p.id),p]));
   const conflicts=new Set(response.conflictingItemIds||[]);
   const invalid=[];
   for(const {itemId,resourceId} of attempted){
    const p=byId.get(itemId);
    const reason=conflicts.has(itemId)?'ea-conflict':!p?(roster.partial&&!verifiedAbsent.has(itemId)?null:'missing'):
     String(p.definitionId)!==resourceId?'version-changed':!eligible(p,'club')?'not-eligible':null;
    if(reason)invalid.push({itemId,reason});
   }
   recovery.unverified=missing.filter(a=>!byId.has(a.itemId)&&!invalid.some(v=>v.itemId===a.itemId)).length;
   recovery.canChangeSquad=!invalid.length&&!recovery.unverified&&!conflicts.size&&[400,409].includes(Number(response.status));
   Object.assign(recovery,{checked:!roster.partial?.rejection,scanned:roster.length,partial:!!roster.partial,invalid,invalidItemIds:invalid.map(x=>x.itemId)});
  }catch(e){
   recovery.error=e.message;recovery.response=e.diagnostics||null;
  }
  return recovery;
 }
 async function execute(request){
  if(busy)return {status:'execution-busy'};const plan=prepared;prepared=null;
  if(!plan||request?.token!==plan.token||now()-plan.createdAt>30000)return {status:'quote-expired'};
  busy=true;cancelled=false;policy=plan.approvedPolicy;spent=0;const purchases=[];let uncertain=false,saved=false,failure=null;
  try{
   if(plan.owner!==persona())throw Error('account-unavailable');
   let c=current(plan.challengeId);if(signature(c)!==plan.signature)throw Error('squad-changed');if(!snapshot().capabilities.purchase&&plan.lines.some(l=>!l.owned))throw Error('ea-capability-unavailable');
   if(plan.cost&&coins()<plan.cost)throw Error('insufficient-funds');validate(c,plan.lines.map(l=>l.item));
   // For an owned-only plan, verify each exact live item before saving.
   const requiredIds=plan.lines.every(l=>l.owned)?plan.lines.map(l=>String(l.item.id)):null;
   const actual=[],freshClub=await loadClub(c.id,true,requiredIds);
   if(plan.verifyOwnership&&freshClub.partial?.canVerifyRequired)freshClub.partial.marketBlocked=false;
   if(freshClub.partial?.marketBlocked&&!requiredIds)throw Object.assign(Error("club-incomplete"),{clubRead:freshClub.partial});
   await confirmMissing(c,freshClub,plan.lines.map(l=>l.resourceId),plan.verifyOwnership);
   await refreshProtection(policy,freshClub);current(c.id);freshClub.sort((a,b)=>(policy?.rank(a)||0)-(policy?.rank(b)||0));if(plan.lines.some(l=>!eligible(l.item)))throw Error('club-policy-changed');
   const changed=plan.lines.filter(line=>line.owned&&!freshClub.some(p=>String(p.id)===String(line.item.id)&&String(p.definitionId)===line.resourceId&&eligible(p)));
   if(changed.length){
    if(repeatChild&&!freshClub.partial?.rejection)failure={stage:'verify-club',recheck:{checked:true,invalidItemIds:changed.map(line=>String(line.item.id))}};
    throw Error('club-item-changed');
   }
   for(const line of plan.lines){
    const matches=freshClub.filter(p=>String(p.definitionId)===line.resourceId);
    if((plan.verifyOwnership||freshClub.partial)&&!line.owned&&matches.length&&!matches.some(p=>eligible(p)))throw Error('club-policy-changed');
   }
   for(const line of plan.lines){
    c=current(plan.challengeId);if(signature(c)!==plan.signature)throw Error('squad-changed');
    if(line.owned){const p=freshClub.find(p=>String(p.id)===String(line.item.id)&&String(p.definitionId)===line.resourceId&&eligible(p));if(!p)throw Error('club-item-changed');actual.push(p);continue;}
    const newlyOwned=freshClub.find(p=>eligible(p)&&String(p.definitionId)===line.resourceId&&!actual.some(a=>String(a.id)===String(p.id)));if(newlyOwned){actual.push(newlyOwned);continue;}
    stage='buying-player';const offers=await search(line.resourceId,Math.min(plan.cap,line.price,plan.budget-spent),c.id),item=offers.find(p=>p.rating===line.item.rating&&(!policy?.totw||isTotw(p)===isTotw(line.item)));if(!item)throw Error('quote-unavailable');const auction=item.getAuctionData(),price=auction.buyNowPrice;
    if(price>plan.cap||spent+price>plan.budget||price>coins()||auction.canBuy?.(coins())!==true)throw Error('purchase-limits');
    current(c.id);if(plan.owner!==persona())throw Error('account-unavailable');failure={stage:'buying-player',resourceId:line.resourceId,itemId:String(item.id),rating:item.rating??null,price};uncertain=true;
    try{await observe(runtime.services.Item.bid(item,price),'purchase');}catch(error){if(error.definitive)uncertain=false;failure={...failure,response:error.diagnostics||null,definitiveRejection:error.definitive===true};throw error;}uncertain=false;failure=null;spent+=price;purchases.push({resourceId:line.resourceId,itemId:String(item.id),price,moved:false});
    stage='moving-to-club';await observe(runtime.services.Item.move(item,runtime.ItemPile.CLUB),'move');purchases.at(-1).moved=true;freshClub.push(item);actual.push(item);await pause(700);
   }
   c=current(plan.challengeId);if(signature(c)!==plan.signature)throw Error('squad-changed');stage='filling-squad';if(actual.some(p=>!eligible(p)))throw Error('club-policy-changed');validate(c,actual);const {before,planned}=layout(c,actual);
   try{current(c.id);if(plan.owner!==persona())throw Error('account-unavailable');c.squad.removeAllItems();c.squad.setPlayers(planned,true);if(c.meetsRequirements()!==true)throw Error('ea-requirements-failed');await observe(runtime.services.SBC.saveChallenge(c),'save');saved=true;try{c.onDataChange?.notify?.({squad:c.squad});}catch{}}
   catch(error){
    if(error.message==='save-rejected'||error.message==='save-timeout'){
     failure={stage:'save',challengeId:String(c.id),response:error.diagnostics||null,definitiveRejection:error.definitive===true};
    }
    if(!saved){c.squad.removeAllItems();c.squad.setPlayers(before,true);}
    if(failure?.stage==='save'&&failure.definitiveRejection)failure.recheck=await recheckSave(c,plan,actual,error);
    throw error;
   }
   return {status:'squad-saved',challengeId:String(c.id),spent,purchases,usedItemIds:actual.map(item=>String(item.id)),submitted:false};
  }catch(error){return {status:uncertain?'purchase-outcome-unknown':error.message,spent,purchases,submitted:false,saved,...(error.clubRead?{clubRead:error.clubRead}:{}),...(failure?{failure}: {})};}finally{if(policy?.totw)policy=null;busy=false;stage='idle';}
 }
 async function inspect(request){
  if(busy)return {status:'execution-busy'};busy=true;cancelled=false;prepared=null;operationChallenge=null;excluded=new Set();lastSearch=null;
  const report={status:'ea-inspection-started',readOnly:true,spent:0};
  try{
   const c=current(request?.challengeId);operationChallenge=c;report.challengeId=String(c.id);const players=await loadClub(c.id);report.club={complete:true,players:players.length,clubRead:players.scanReport};
   const sample=players.find(p=>eligible(p));if(!sample){report.market={status:'no-eligible-club-sample'};return {...report,status:'ea-inspection-complete'};}
   stage='quoting-market';const resourceId=String(sample.definitionId),offers=await search(resourceId,null,c.id);report.market={status:'market-response-verified',resourceId,validOffers:offers.length,lowestObservedBuyNow:offers[0]?.getAuctionData().buyNowPrice??null,diagnostics:lastSearch};return {...report,status:'ea-inspection-complete'};
  }catch(error){return {...report,status:error.message,market:lastSearch};}finally{if(policy?.totw)policy=null;busy=false;stage='idle';}
 }
 function requiredGroups(c){
  const keys=runtime.SBCEligibilityKey||(typeof SBCEligibilityKey!=='undefined'?SBCEligibilityKey:null);
  const scopes=runtime.SBCEligibilityScope||(typeof SBCEligibilityScope!=='undefined'?SBCEligibilityScope:null);
  const groups=[];
  for(const rule of c.eligibilityRequirements||[]){
   if(rule.scope!=null&&rule.scope===(scopes?.LOWER??1))continue;
   const choices=[];
   for(const [key,field] of [['CLUB_ID','clubId'],['NATION_ID','nationId'],['LEAGUE_ID','leagueId']]){
    const code=keys?.[key];if(code==null)continue;
    const raw=rule.kvPairs?.get?.(code)??rule.kvPairs?._collection?.[code];
    if(!Array.isArray(raw))continue;
    const ids=[...new Set(raw.map(id).filter(Boolean))];
    if(ids.length)choices.push({field,ids});
   }
   if(!choices.length)continue;
   const count=Number(rule.count);
   for(const choice of choices){
    const values=choice.field==='clubId'?[...new Set(choice.ids.flatMap(clubId=>conceptClubs({clubId})))]:choice.ids;
    groups.push({...choice,values,count:Number.isInteger(count)&&count>0&&count<=11?count:1,
     strict:choices.length===1&&Number.isInteger(count)&&count>0&&count<=11&&
      (rule.scope===(scopes?.GREATER??0)||rule.scope===(scopes?.EXACT??2))});
   }
  }
  return groups;
 }
 async function findRequired(c,players,groups){
  const known=new Set(players.map(p=>String(p.id))),queries=new Set();
  const log=players.partial.requiredChecks=[];
  for(const {field,values} of groups){
   const filter={clubId:'club',nationId:'nation',leagueId:'league'}[field];
   for(const value of values){
    const key=filter+':'+value;
    if(queries.has(key)||queries.size>=12)continue;
    queries.add(key);
    const criteria=new runtime.UTSearchCriteriaDTO();
    criteria.type=runtime.SearchType?.PLAYER??'player';criteria[filter]=Number(value);
    criteria.count=100;criteria.offset=0;
    const check={filter,value,added:0};log.push(check);
    await pause(500);current(c.id);
    let response;
    try{response=await observe(runtime.services.Club.search(criteria),'club');}
    catch(error){
     error.clubRead={...players.partial,operation:'verify-required',filters:{[filter]:value},response:error.diagnostics||null};
     throw error;
    }
    current(c.id);
    const data=response.response||response.data;
    if(!Array.isArray(data?.items)){check.invalid=true;continue;}
    for(const p of data.items){
     if(p?.type!=='player'||!id(p.id)||!id(p.definitionId)||p.concept===true||inventory?.confirmed?.has(String(p.id))||known.has(String(p.id)))continue;
     if(field==='clubId'?!linkedClub(p.teamId??p.clubId,value):String(p[field])!==value)continue;
     players.push(p);known.add(String(p.id));check.added++;
    }
   }
  }
  players.partial.uniquePlayers=players.length;
 }
 async function completeFromMarket(c,draft,request,initial,diagnostics,preferredClubIds=[],requirements=[],clubPlayers=[],groupsNeeded=[],partial=false){
  if(!money(request.budget)||!money(request.cap)||!snapshot().capabilities.market)return null;
  const filters=new Map(),listings=new Map();
  if(!partial)for(const player of draft.length?draft:clubPlayers){
   for(const [key,value] of [['club',player.teamId??player.clubId],['league',player.leagueId],['nation',player.nationId]]){
    if(!id(value))continue;
    const token=key+':'+value,entry=filters.get(token)||{filter:{[key]:Number(value)},weight:0};
    entry.weight+=key==='club'?3:2;filters.set(token,entry);
   }
  }
  const positions=item=>item.possiblePositions||item.basePossiblePositions||item.getBasePossiblePositions?.()||[];
  for(const group of groupsNeeded){
   const field={clubId:'club',nationId:'nation',leagueId:'league'}[group.field];
   const missing=group.strict&&new Set(clubPlayers.filter(p=>group.values.includes(String(field==='club'?p.teamId??p.clubId:p[group.field]))).map(p=>p.assetId||p.databaseId)).size<group.count;
   if(partial&&!missing)continue;
   for(const value of group.values){
    const key=field+':'+value,weight=(missing?200000:0)+(field==='club'?1000:900);
    if((filters.get(key)?.weight||0)<weight)filters.set(key,{filter:{[field]:Number(value)},weight});
   }
  }
  const needsTotw=policy?.totw>clubPlayers.filter(isTotw).length;
  if(needsTotw)filters.set('totw',{filter:{rarities:[3]},weight:100000});
  if(partial&&!filters.size)return null;
  if(!filters.size)filters.set('any',{filter:{},weight:0});
  diagnostics.requiredClubs=preferredClubIds;
  const ranked=[...filters.values()].sort((a,b)=>b.weight-a.weight);
  stage='quoting-market';
  const price=item=>item.getAuctionData().buyNowPrice;
  const ceiling=Math.min(request.cap,request.budget);
  const priceTiers=[...new Set([500,950,ceiling].filter(value=>value<=ceiling))];
  diagnostics.priceTiers=priceTiers;
  for(const {filter} of ranked.slice(0,14)){
   for(const maxBuy of filter.rarities?[ceiling]:priceTiers){
   diagnostics.queries++;
   if(!diagnostics.queryResults)diagnostics.queryResults=[];
   let cards;
   try{cards=await search(null,maxBuy,c.id,filter);}
   catch(error){
    if(error.message!=='market-rejected')throw error;
    diagnostics.rejectedQuery={fields:Object.keys(filter),status:error.message,market:lastSearch,response:error.diagnostics||null};
    break;
   }
   diagnostics.queryResults.push({filter,returned:cards.length,market:lastSearch,requiredClubMatches:cards.filter(item=>preferredClubIds.some(club=>linkedClub(item.teamId??item.clubId,club))).length});
   for(const item of cards){const key=String(item.definitionId),previous=listings.get(key);if(!previous||price(item)<price(previous))listings.set(key,item);}
   }
   if(diagnostics.rejectedQuery)break;
   if(filter.rarities){
    if([...listings.values()].filter(isTotw).length+clubPlayers.filter(isTotw).length<policy.totw){
     diagnostics.searchStatus='totw-missing';return null;
    }
    if(clubPlayers.filter(p=>!isTotw(p)&&p.rating>=(requirements.find(r=>r.key==='rating')?.value||0)).length>=c.squad.getNumOfRequiredPlayers()-policy.totw&&requirements.every(r=>['players','rating','totw'].includes(r.key)))break;
   }
  }
  if(diagnostics.rejectedQuery)return null;
  const pool=[...listings.values()].sort((a,b)=>price(a)-price(b));
  diagnostics.versions=pool.length;
  {
   const solver=globalThis.FCSBCSolver||(typeof require==='function'?require('./solver.js'):null);
   const ownedIds=new Set(clubPlayers.map(item=>String(item.id)));
   const items=new Map(clubPlayers.map(item=>[String(item.id),item]));
   // Synthetic keys keep auction IDs separate from club item IDs inside the search.
   const records=[];
   for(const [index,item] of [...clubPlayers,...pool].entries()){
    const owned=index<clubPlayers.length,key=owned?String(item.id):String(900000000000000+index);
    items.set(key,item);
    records.push({totw:isTotw(item),itemId:key,resourceId:String(item.definitionId),assetId:id(item.assetId)||id(item.databaseId),positions:positions(item),rating:item.rating,clubId:item.teamId??item.clubId,nationId:item.nationId,leagueId:item.leagueId,game:27,itemType:'player',concept:false,loans:-1,protection:'unprotected',identitySource:'ea-club-model',observedAt:new Date(now()).toISOString(),preferenceRank:owned?(policy?.rank(item)||0):1});
   }
   for(const record of records)record.acquisitionCost=ownedIds.has(record.itemId)?0:price(items.get(record.itemId));
   const result=await solver.solve({requirements,records,minimizeCost:true,preferredClubIds,requiredGroups:groupsNeeded,slotPositions:original(c).slots.filter((s,i)=>i<11&&s.isBrick?.()!==true&&s.isCustomBrick?.()!==true&&s.position).map(s=>s.position.typeId),now:now(),maxNodes:350000,maxMs:45000,signal:{get aborted(){return cancelled;}},evaluateCandidate:cards=>{
    current(c.id);if(signature(c)!==initial)throw Error('squad-changed');
    const candidate=cards.map(card=>items.get(card.itemId));
    const cost=candidate.reduce((sum,item)=>sum+(ownedIds.has(String(item.id))?0:price(item)),0);
    if(cost>request.budget)return {passed:false,rejection:'over-budget'};
    diagnostics.checked++;
    try{const probe=validate(c,candidate,true);const measurement={passed:probe.passed,rating:probe.rating,chemistry:probe.chemistry,failedRequirements:probe.failedRequirements};if(!diagnostics.bestCandidate||(measurement.passed&&(!diagnostics.bestCandidate.passed||cost<diagnostics.bestCandidate.cost)))diagnostics.bestCandidate={...measurement,cost};return measurement;}
    catch(error){if(['ea-requirements-failed','duplicate-player','positions-unavailable'].includes(error.message))return {passed:false,rejection:error.message};throw error;}
   }});
   diagnostics.searchStatus=result.status;diagnostics.nodes=result.nodes||0;
   diagnostics.optimization=result.search||null;
   if(result.status!=='draft-found')return null;
   return {solutionId:'ea-hybrid-'+String(c.id),name:'Kulüp + EA pazarı',resolved:true,slots:result.candidates.map((card,slot)=>{const item=items.get(card.itemId);return {slot,resourceId:String(item.definitionId),rating:item.rating,...(ownedIds.has(String(item.id))?{itemId:String(item.id)}:{})};})};
  }
 }
 async function solveClub(request){
  if(busy)return {status:'execution-busy'};busy=true;cancelled=false;prepared=null;operationChallenge=null;excluded=new Set((request?.excludedItemIds||[]).slice(0,10000).map(id).filter(Boolean));
  try{
   const c=current(request?.challengeId);operationChallenge=c;const solver=globalThis.FCSBCSolver||(typeof require==='function'?require('./solver.js'):null);
   if(!solver)throw Error('club-solver-unavailable');if(request.nativeRules&&!snapshot().capabilities.fill)throw Error('ea-capability-unavailable');
   if(!Array.isArray(request.requirements)||request.requirements.length>40||(!request.nativeRules&&request.unparsedRequirements?.length))throw Error('unparsed-requirements');
   const count=request.nativeRules?c.squad.getNumOfRequiredPlayers?.():null;if(request.nativeRules&&(!Number.isInteger(count)||count<1||count>11))throw Error('club-player-count-unavailable');
   const requirements=request.nativeRules?[...request.requirements.filter(r=>r.key!=='players'),{key:'players',operator:'exact',value:count}]:request.requirements.slice();
   setPolicy(request);
   if(policy?.totw){
    const ordinary=requirements.filter(r=>r.key!=='totw');
    requirements.splice(0,requirements.length,...ordinary,{key:'totw',operator:'exact',value:policy.totw});
   }
   const initial=signature(c),players=await loadClub(c.id,true,null,true),groupsNeeded=requiredGroups(c);
   const verifyOwnership=groupsNeeded.some(g=>g.strict);
   if(players.partial&&verifyOwnership&&(!players.partial.marketBlocked||players.partial.canVerifyRequired)){
    try{await findRequired(c,players,groupsNeeded.filter(g=>g.strict));}
    catch(error){
     if(error.message!=='club-rejected'||[401,403,429].includes(Number(error.diagnostics?.status)))throw error;
     players.partial.requiredRejection=error.diagnostics;players.partial.marketBlocked=true;players.partial.canVerifyRequired=false;
    }
   }
   await refreshProtection(policy,players);current(c.id);const blocked=new Map(),byId=new Map(players.filter(p=>{const reason=eligibilityReason(p,'club');if(reason)blocked.set(p,reason);return !reason;}).map(p=>[String(p.id),p])),observedAt=new Date(now()).toISOString();let validated=0;
   stage='solving-live-club';
   const rejected=repeatChild&&request.clubOnly&&Array.isArray(request.rejectedSquad)?new Set(request.rejectedSquad.map(String)):null;
   const records=[...byId.values()].map(p=>({totw:isTotw(p),itemId:String(p.id),resourceId:String(p.definitionId),assetId:id(p.assetId)||id(p.databaseId),positions:p.possiblePositions||p.basePossiblePositions||p.getBasePossiblePositions?.()||[],preferenceRank:policy?.rank(p)||0,rating:p.rating,clubId:p.teamId??p.clubId,nationId:p.nationId,leagueId:p.leagueId,game:27,itemType:'player',concept:false,loans:-1,protection:'unprotected',identitySource:'ea-club-model',observedAt}));
   const preferredClubIds=groupsNeeded.filter(g=>g.field==='clubId').flatMap(g=>g.ids);
   const result=await solver.solve({requirements,records,preferredClubIds,requiredGroups:groupsNeeded,slotPositions:original(c).slots.filter((s,i)=>i<11&&s.isBrick?.()!==true&&s.isCustomBrick?.()!==true&&s.position).map(s=>s.position.typeId),now:now(),maxNodes:350000,maxMs:request.nativeRules?45000:15000,signal:{get aborted(){return cancelled;}},evaluateCandidate:request.nativeRules?cards=>{current(c.id);if(signature(c)!==initial)throw Error('squad-changed');if(rejected&&cards.length===rejected.size&&cards.every(p=>rejected.has(String(p.itemId))))return {passed:false,rejection:'previously-rejected'};validated++;try{const probe=validate(c,cards.map(card=>byId.get(card.itemId)),true);return {passed:probe.passed,rating:probe.rating,chemistry:probe.chemistry,failedRequirements:probe.failedRequirements};}catch(error){if(['positions-unavailable','duplicate-player'].includes(error.message))return {passed:false,rejection:error.message};throw error;}}:null,acceptCandidate:cards=>{
    current(c.id);if(signature(c)!==initial)throw Error('squad-changed');validated++;
    try{validate(c,cards.map(card=>byId.get(card.itemId)));return true;}catch(error){if(['positions-unavailable','ea-requirements-failed','duplicate-player'].includes(error.message))return false;throw error;}
   }});
   current(c.id);if(signature(c)!==initial)throw Error('squad-changed');
   let solution=result.status==='draft-found'?{solutionId:'ea-club-'+String(c.id),name:'Kulübünden EA doğrulanmış kadro',resolved:true,slots:result.candidates.map((card,slot)=>({slot,itemId:card.itemId,resourceId:card.resourceId,rating:card.rating}))}:null;
   let marketCompletion=null;
   if(!solution&&request.nativeRules&&request.marketCompletion===true&&(!players.partial||(verifyOwnership&&(!players.partial.marketBlocked||players.partial.canVerifyRequired)))){
    marketCompletion={queries:0,versions:0,checked:0,bestCandidate:null};
    solution=await completeFromMarket(c,(result.closest||[]).map(card=>byId.get(card.itemId)),request,initial,marketCompletion,preferredClubIds,requirements,[...byId.values()],groupsNeeded,!!players.partial);
    if(solution&&verifyOwnership)solution.verifyOwnership=true;
   }
   if(repeatChild&&solution)solvedClubs.set(solution,{challenge:c,signature:initial,time:now(),players});
   return {status:solution?'club-solution-ready':players.partial?'club-incomplete':marketCompletion?.searchStatus==='totw-missing'||(!marketCompletion&&result.status==='totw-missing')?'totw-missing':marketCompletion?.rejectedQuery?.status||(marketCompletion?.searchStatus==='search-limit'?'market-search-limit':marketCompletion?'market-completion-not-found':result.status),requiredGroups:groupsNeeded,requiredShortage:result.requiredShortage,clubSearchStatus:result.status,shortage:players.partial&&result.shortage?{...result.shortage,scope:"observed"}:result.shortage,clubComplete:!players.partial,clubRead:players.partial||players.scanReport,challengeId:String(c.id),solution,validation:solution?'ea-native':null,clubPolicy:policy?.settings||null,clubPlayers:players.length,eligiblePlayers:byId.size,cardReport:(()=>{try{return cardDiagnostics(players,records,requirements,solver,blocked);}catch{return {status:"report-unavailable"};}})(),validated,nodes:result.nodes||0,elapsedMs:result.elapsedMs||0,search:result.search||null,marketCompletion,nativeRules:request.nativeRules===true,unparsedHints:request.unparsedRequirements||[],readOnly:true,spent:0};
  }catch(error){return {status:error.message,clubRead:error.clubRead,readOnly:true,spent:0};}finally{if(policy?.totw)policy=null;busy=false;stage='idle';}
 }
 function linkedClub(actual,source){
  if(String(actual)===String(source))return true;
  try{const repo=runtime.repositories?.TeamConfig;if(typeof repo?.getLinkedTeam!=='function')return false;const a=id(repo.getLinkedTeam(Number(actual))),b=id(repo.getLinkedTeam(Number(source)));return !!a&&a===b;}catch{return false;}
 }
 function conceptClubs(hint){
  const clubs=new Set([hint.clubId]),repo=runtime.repositories?.TeamConfig;
  try{const links=repo?.getTeamLinks?.();if(links instanceof Map&&links.size<=10000)for(const actual of links.keys())if(id(actual)&&linkedClub(actual,hint.clubId))clubs.add(String(actual));}catch{}
  const result=[...clubs].filter(club=>{try{const team=repo?.getTeam?.(Number(club)),league=id(team?.league);return !hint.leagueId||!league||league===hint.leagueId;}catch{return true;}});
  if(result.length>20)throw Error('concept-club-mapping-ambiguous');return result;
 }
 async function resolveIdentities(request){
  if(busy)return {status:'execution-busy'};busy=true;cancelled=false;prepared=null;operationChallenge=null;const diagnostics=[],solutions=[],cache=new Map();
  try{
   const c=current(request?.challengeId);operationChallenge=c;if(typeof runtime.services?.Item?.searchConceptItems!=='function')throw Error('concept-service-unavailable');
   if(!Array.isArray(request.solutions)||!request.solutions.length||request.solutions.length>3)throw Error('invalid-solutions');
   for(const source of request.solutions){
    if(!Array.isArray(source.slots)||source.slots.length<1||source.slots.length>11)throw Error('invalid-solutions');
    const solution={...source,slots:source.slots.map(s=>({...s}))};solutions.push(solution);
    for(const slot of solution.slots){
     current(c.id);if(slot.resourceId||slot.identityConflict)continue;const hint=hintValidator?.normalize(slot.identityHint);
     if(!hint||hint.rating!==slot.rating){diagnostics.push({providerId:slot.providerId,status:'insufficient-identity-evidence'});continue;}
     const key=JSON.stringify([hint.rating,hint.clubId,hint.nationId,hint.leagueId]);let query=cache.get(key);
     if(!query){
      stage='resolving-ea-identities';const items=new Map(),clubs=conceptClubs(hint);let offset=0,complete=clubs.length>0,pageCount=0,responsePath=null;
      for(const queryClub of clubs){offset=0;let clubComplete=false;const clubVersions=new Set();
      for(let page=0;page<60;page++){
       current(c.id);const criteria=new runtime.UTSearchCriteriaDTO();criteria.type=runtime.SearchType?.PLAYER??'player';criteria.ovrMin=hint.rating;criteria.ovrMax=hint.rating;criteria.club=Number(queryClub);criteria.nation=Number(hint.nationId);if(hint.leagueId)criteria.league=Number(hint.leagueId);criteria.count=21;criteria.offset=offset;
       // No defId filter: enumerate every version in this rating/club/nation bucket.
       const response=await observe(runtime.services.Item.searchConceptItems(criteria),'concept');current(c.id);const data=Array.isArray(response.response?.items)?response.response:Array.isArray(response.data?.items)?response.data:response;responsePath=data===response.response?'response.items':data===response.data?'data.items':'items';
       if(!Array.isArray(data?.items)){diagnostics.push({providerId:slot.providerId,status:'concept-response-invalid',responseKeys:Object.keys(response||{}).slice(0,20),dataKeys:response.data&&typeof response.data==='object'?Object.keys(response.data).slice(0,20):[],payloadKeys:response.response&&typeof response.response==='object'?Object.keys(response.response).slice(0,20):[]});throw Error('concept-response-invalid');}const before=clubVersions.size;pageCount++;
       for(const item of data.items)if(id(item?.definitionId)){items.set(String(item.definitionId),item);clubVersions.add(String(item.definitionId));}
       if(data.endOfList===true||data.retrievedAll===true||data.items.length===0){clubComplete=true;break;}
       if(clubVersions.size===before){diagnostics.push({providerId:slot.providerId,status:'concept-pagination-stalled',pageCount,offset,responsePath,returnedItems:data.items.length,uniqueVersions:items.size,endOfList:typeof data.endOfList==='boolean'?data.endOfList:null,retrievedAll:typeof data.retrievedAll==='boolean'?data.retrievedAll:null,itemShapes:data.items.slice(0,2).map(p=>({type:p.type||null,hasDefinitionId:!!id(p.definitionId),hasId:!!id(p.id),hasAssetId:!!id(p.assetId),hasDatabaseId:!!id(p.databaseId)}))});throw Error('concept-pagination-stalled');}offset+=data.items.length;await pause(500);
      }
      if(!clubComplete)complete=false;
      }
      query={items:[...items.values()],complete,pageCount,responsePath,clubs};cache.set(key,query);
     }
     if(!query.complete){diagnostics.push({providerId:slot.providerId,status:query.clubs?.length?'concept-incomplete':'ea-club-mapping-unavailable',sourceClubId:hint.clubId,queriedClubIds:query.clubs||[],pageCount:query.pageCount});continue;}
     const matches=query.items.filter(item=>item.type==='player'&&item.rating===hint.rating&&linkedClub(item.teamId??item.clubId,hint.clubId)&&String(item.nationId)===hint.nationId&&(!hint.leagueId||String(item.leagueId)===hint.leagueId)&&(String(item.definitionId)===hint.playerNumber||(id(item.assetId)||id(item.databaseId))===hint.playerNumber));
     const ids=[...new Set(matches.map(p=>String(p.definitionId)))];
     if(ids.length===1){slot.resourceId=ids[0];slot.identityStatus='ea-database-verified';}
     diagnostics.push({providerId:slot.providerId,status:ids.length===1?'ea-identity-verified':ids.length?'ambiguous-ea-versions':'ea-player-not-found',matches:ids.length,returnedItems:query.items.length,pageCount:query.pageCount,responsePath:query.responsePath,sourceClubId:hint.clubId,queriedClubIds:query.clubs||[],itemShapes:query.items.slice(0,2).map(p=>({type:p.type||null,rating:Number.isInteger(p.rating)?p.rating:null,hasDefinitionId:!!id(p.definitionId),hasAssetId:!!id(p.assetId),hasDatabaseId:!!id(p.databaseId),hasClubId:!!id(p.teamId??p.clubId),hasNationId:!!id(p.nationId)}))});
    }
    solution.resolved=solution.slots.every(s=>s.resourceId&&!s.identityConflict);
   }
   return {status:solutions.every(s=>s.resolved)?'identities-resolved':'identities-partial',challengeId:String(c.id),solutions,diagnostics,readOnly:true,spent:0};
  }catch(error){return {status:error.message,solutions:[],diagnostics,readOnly:true,spent:0};}finally{if(policy?.totw)policy=null;busy=false;stage='idle';}
 }
 let repeatEngine=null;
 async function repeat(action,request){
  if(busy)return {status:'execution-busy'};
  const api=globalThis.FCSBCRepeat||(typeof require==='function'?require('./ea-repeat.js'):null);
  if(!api)return {status:'repeat-service-unavailable'};
  if(!repeatEngine)repeatEngine=api.create(runtime,{getChallenge:challenge,playableSlots,makeEngine:(scope,inventory)=>create(scope,{now,pause,timeout,repeatChild:true,inventory}),planScore:calculateScore,observe,pause,now,parseRules:text=>(globalThis.FCSBCRules||(typeof require==='function'?require('./rules.js'):null))?.parse(text)});
  busy=true;try{return await repeatEngine[action](request||{});}finally{busy=false;}
 }
 // Standalone, single-card market monitor. Never place a second bid in a session.
 let versions=new Map(),watch=null;
 function foilState(item){
  try{
   const subtype=item.getFoilSubtype?.();
   if(subtype===-1)return false;
   if(Number.isSafeInteger(subtype)&&subtype>=0)return true;
   if(item.getFoilCosmeticLayers?.()?.length>0)return true;
  }catch{}
  return null;
 }
 const normalizeName=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i').trim();
 async function monitor(action,q={}){
  if(action==='watch-stop'){
   if(watch?.key===q.key)watch=null;
   return {status:'stopped'};
  }
  if(busy||watch&&action!=='watch-tick')return {status:'execution-busy'};
  busy=true;
  let bidding=false;
  try{
   if(action==='watch-names'){
    const query=normalizeName(q.name);
    if(query.length<2)return {status:'invalid-name'};
    const data=runtime.repositories.Item.getStaticData(),matches=new Map();
    for(const p of data){
     const name=[p.firstName,p.lastName].filter(Boolean).join(' ')||p.commonName||p.name;
     if(!name||!id(p.id)||!normalizeName([name,p.commonName,p.name].join(' ')).includes(query))continue;
     matches.set(String(p.id),{id:String(p.id),name:String(name).slice(0,100),rating:p.rating});
    }
    return {status:'names',players:[...matches.values()].sort((a,b)=>b.rating-a.rating).slice(0,50)};
   }
   if(action==='watch-versions'){
    versions.clear();
    const player=id(q.player);
    if(!player)return {status:'invalid-name'};
    const criteria=new runtime.UTSearchCriteriaDTO();
    Object.assign(criteria,{type:runtime.SearchType?.PLAYER??'player',defId:[Number(player)],offset:0,count:21});
    for(let page=0;page<5;page++){
     const result=await observe(runtime.services.Item.searchConceptItems(criteria),'concept');
     const data=result.response??result.data??result,items=data.items;
     if(!Array.isArray(items))throw Error('concept-response-invalid');
     const before=versions.size;
     for(const p of items){
      const version=id(p.definitionId),rarity=p.rareflag;
      if(!version||id(p.databaseId??p.assetId)!==player||!money(p.rating)||!Number.isInteger(rarity))continue;
      const key='item.raretype'+rarity;
      const label=runtime.services.Localization?.localize?.(key);
      const foil=foilState(p),choice=version+':'+String(foil);
      versions.set(choice,{player,version,choice,foil,rating:p.rating,rarity,label:label&&label!==key?String(label).slice(0,90):'Kart sürümü'});
     }
     if(data.endOfList||data.retrievedAll||items.length<21||versions.size===before)break;
     criteria.offset+=items.length;await pause(1000);
    }
    return {status:'versions',cards:[...versions.values()].sort((a,b)=>b.rating-a.rating)};
   }
   if(action==='watch-start'){
    const card=versions.get(q.choice);
    if(!card||card.foil===null||card.foil!==q.foil||card.version!==q.version||card.player!==q.player||card.rating!==q.rating||card.rarity!==q.rarity||!money(q.max)||!q.key)return {status:'invalid-card'};
    const user=runtime.services.User.getUser();
    if(!user||!coins())return {status:'insufficient-funds'};
    watch={...card,key:q.key,max:q.max,user};
    return {status:'watching'};
   }
   const w=watch;
   if(action!=='watch-tick'||!w||w.key!==q.key)return {status:'stopped'};
   const guard=()=>{if(watch!==w||runtime.services.User.getUser()!==w.user||runtime.document?.hidden)throw Error('stopped');};
   guard();
   const offers=await search(w.version,w.max,null,null,guard,null);
   guard();
   const balance=coins();
   const matches=p=>id(p.definitionId)===w.version&&id(p.databaseId??p.assetId)===w.player&&p.rating===w.rating&&p.rareflag===w.rarity&&foilState(p)===w.foil;
   const item=offers.find(p=>matches(p)&&p.getAuctionData().canBuy?.(balance)===true);
   if(!item){
    if(offers.some(p=>matches(p)&&p.getAuctionData().buyNowPrice>balance))throw Error('insufficient-funds');
    return {status:'watching'};
   }
   const auction=item.getAuctionData(),price=auction.buyNowPrice;
   if(!money(price)||price>w.max||price>balance||auction.canBuy(balance)!==true||!(auction.getSecondsRemaining()>0)||!matches(item))throw Error('purchase-limits');
   guard();
   watch=null;bidding=true;
   await observe(runtime.services.Item.bid(item,price),'purchase');
   return {status:'purchased',price,version:w.version};
  }catch(error){
   watch=null;
   return {status:bidding?(error.definitive?'purchase-rejected':'purchase-outcome-unknown'):error.message};
  }finally{busy=false;}
 }
 return {scanClub,stopClubScan,monitor,playableSlots,repeat,scorePreview,scoreSelect,snapshot,prepare,execute,inspect,solveClub,resolveIdentities,sale,cancel:()=>{cancelled=true;prepared=null;repeatEngine?.cancel();return {status:'cancelling'};}};
}
const api={create};if(typeof module!=='undefined')module.exports=api;else {globalThis.FCSBCEAActionFactory=create;if(!globalThis.FCSBCEAAction)globalThis.FCSBCEAAction=create(globalThis);}
})();
