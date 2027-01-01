/* Bounded club-only search. A draft never authorizes placement or spending. */
(()=>{
const dimensions={leagues:'leagueId',nations:'nationId',clubs:'clubId',sameLeague:'leagueId',sameNation:'nationId',sameClub:'clubId'};
const supported=new Set([...Object.keys(dimensions),'players','totw','gold','silver','bronze','quality']);
const id=v=>(typeof v==='string'&&/^[1-9]\d*$/.test(v))||(Number.isSafeInteger(v)&&v>0);
const quality=value=>({bronz:0,bronze:0,'gümüş':1,silver:1,'altın':2,gold:2})[String(value).toLocaleLowerCase('tr')];
const level=rating=>rating>=75?2:rating>=65?1:0;
const compare=(actual,operator,value)=>operator==='min'?actual>=value:operator==='max'?actual<=value:actual===value;
function prepare(requirements){
 const rules=[],unsupported=[];
 for(const rule of requirements||[]){
  if(!rule||!supported.has(rule.key)||!['min','max','exact'].includes(rule.operator)){unsupported.push({...rule,reason:'unsupported-rule-or-operator'});continue;}
  const value=rule.key==='quality'?quality(rule.value):rule.value;
  if(!Number.isInteger(value)||value<0){unsupported.push({...rule,reason:'invalid-value'});continue;}
  rules.push({...rule,value});
 }
 return {rules,unsupported};
}
function actual(cards,key){
 if(key==='players')return cards.length;
 if(key==='totw')return cards.filter(c=>c.totw===true).length;
 if(['gold','silver','bronze'].includes(key))return cards.filter(c=>level(c.rating)===({gold:2,silver:1,bronze:0})[key]).length;
 const counts=new Map();for(const card of cards){const value=String(card[dimensions[key]]);counts.set(value,(counts.get(value)||0)+1);}
 return key.startsWith('same')?Math.max(0,...counts.values()):counts.size;
}
function checks(cards,rules){return rules.map(rule=>{
 const value=rule.key==='quality'?cards.map(c=>level(c.rating)):actual(cards,rule.key);
 return {...rule,actual:value,passed:rule.key==='quality'?value.every(v=>compare(v,rule.operator,rule.value)):compare(value,rule.operator,rule.value)};
});}
async function solve({requirements,records,unknownLines=[],unparsedRequirements=[],now=Date.now(),maxNodes=100000,maxMs=1500,signal,acceptCandidate,evaluateCandidate,slotPositions=[],preferredClubIds=[],requiredGroups=[],minimizeCost=false}){
 const cost=cards=>cards.reduce((sum,card)=>sum+(card.acquisitionCost||0),0);
 let foundAt=null,cheapest=null,cheapestCost=Infinity;
 const preferredClubs=new Set(preferredClubIds.map(String));
 const costPenalty=card=>minimizeCost&&cheapest?(card.acquisitionCost||0)/25:0;
 const ratingTarget=Math.max(0,...requirements.filter(r=>r.key==='rating'&&r.operator!=='max').map(r=>r.value));
 const ratingBonus=card=>ratingTarget&&!cheapest?Math.min(card.rating,ratingTarget+4)*0.4:0;
 const {rules,unsupported}=prepare(requirements);
 const base={mode:'club-counts-draft',purchaseReady:false,placementReady:false,chemistryStatus:'not-evaluated',positionStatus:'not-evaluated',unsupported,unparsedLines:unknownLines,unparsedRequirements,candidates:[]};
 if(unparsedRequirements.length||unsupported.some(r=>supported.has(r.key)))return {...base,status:'unparsed-requirements'};
 const playerRules=rules.filter(r=>r.key==='players'&&r.operator==='exact');
 if(!playerRules.length||playerRules.some(r=>r.value!==playerRules[0].value)||playerRules[0].value<1||playerRules[0].value>11)return {...base,status:'player-count-required'};
 const target=playerRules[0].value,fields=[...new Set(rules.map(r=>dimensions[r.key]).filter(Boolean))],unique=new Set();let excluded=0;
 const pool=(records||[]).filter(c=>{
  const time=Date.parse(c.observedAt),key=String(c.game)+':'+String(c.itemId);
  const eligible=c.game===27&&c.itemType==='player'&&c.concept===false&&c.loans===-1&&c.protection!=='protected'&&['ea-club-model','ea-club-response'].includes(c.identitySource)&&id(c.itemId)&&id(c.resourceId)&&id(c.assetId)&&Number.isInteger(c.rating)&&c.rating>=1&&c.rating<=99&&Number.isFinite(time)&&time<=now+60000&&now-time<=30*60*1000&&fields.every(f=>id(c[f]))&&!unique.has(key)&&rules.filter(r=>r.key==='quality').every(r=>compare(level(c.rating),r.operator,r.value));
  if(!eligible){excluded++;return false;}unique.add(key);return true;
 }).sort((a,b)=>(a.preferenceRank||0)-(b.preferenceRank||0)||a.rating-b.rating||String(a.itemId).localeCompare(String(b.itemId)));
 // Try well-populated groups first; this changes order, never removes candidates.
 const groupRules=rules.filter(r=>dimensions[r.key]&&!r.key.startsWith('same')&&r.operator!=='min').sort((a,b)=>a.value-b.value);
 const frequencies=new Map();for(const rule of groupRules){const field=dimensions[rule.key],counts=new Map();for(const card of pool)counts.set(String(card[field]),(counts.get(String(card[field]))||0)+1);frequencies.set(field,counts);}
 pool.sort((a,b)=>{for(const rule of groupRules){const field=dimensions[rule.key],counts=frequencies.get(field),delta=counts.get(String(b[field]))-counts.get(String(a[field]));if(delta)return delta;}return (a.preferenceRank||0)-(b.preferenceRank||0)||a.rating-b.rating||String(a.itemId).localeCompare(String(b.itemId));});
 // Native ID rules can list several alternative clubs for a single quota.
 const match=(card,g)=>g.values.includes(String(card[g.field]));
 const mandatory=requiredGroups.filter(g=>g.strict);
 const quotasMet=cards=>mandatory.every(g=>cards.filter(c=>match(c,g)).length>=g.count);
 const priority=(card,others)=>requiredGroups.reduce((score,g)=>
  score+(match(card,g)&&others.filter(c=>match(c,g)).length<g.count?500:0),0);
 if(requiredGroups.length){
  const ranks=new Map(pool.map(c=>[c,priority(c,[])]));
  pool.sort((a,b)=>ranks.get(b)-ranks.get(a));
 }
 const summary={...base,poolSize:pool.length,excluded,target};
 for(const g of mandatory){
  const available=new Set(pool.filter(c=>match(c,g)).map(c=>String(c.assetId))).size;
  if(available<g.count)return {...summary,status:'no-counts-candidate',nodes:0,requiredShortage:{field:g.field,ids:g.ids,required:g.count,available,missing:g.count-available}};
 }
 const totw=rules.find(r=>r.key==='totw'&&r.operator==='exact')?.value||0;
 if(totw){
  const available=new Set(pool.filter(card=>card.totw===true).map(card=>String(card.assetId))).size;
  if(available<totw)return {...summary,status:'totw-missing',shortage:{quality:'totw',required:totw,available,missing:totw-available}};
 }
 const distinct=new Set(pool.map(card=>String(card.assetId))).size;
 if(distinct<target){
  const tiers=['bronze','silver','gold'].filter((key,i)=>rules.filter(r=>r.key==='quality').every(r=>compare(i,r.operator,r.value)));
  const forced=rules.find(r=>tiers.includes(r.key)&&r.operator!=='max'&&r.value===target);
  const quality=forced?.key||(tiers.length===1?tiers[0]:null);
  const available=forced?new Set(pool.filter(c=>actual([c],quality)===1).map(c=>String(c.assetId))).size:distinct;
  return {...summary,status:pool.length<target?'insufficient-eligible-cards':'no-counts-candidate',shortage:{quality,required:target,available,missing:target-available},nodes:0};
 }
 for(const rule of rules){
  if(!['bronze','silver','gold'].includes(rule.key)||rule.operator==='max')continue;
  const available=new Set(pool.filter(card=>actual([card],rule.key)===1).map(card=>String(card.assetId))).size;
  if(available<rule.value)return {...summary,status:'no-counts-candidate',shortage:{quality:rule.key,required:rule.value,available,missing:rule.value-available},nodes:0};
 }
 if(pool.length>500&&!evaluateCandidate)return {...summary,status:'candidate-limit'};
 for(const rule of rules){if(dimensions[rule.key]&&!rule.key.startsWith('same')&&rule.operator!=='max'&&actual(pool,rule.key)<rule.value)return {...summary,status:'no-counts-candidate'};}
 let nodes=0,halt=null,answer=null,evaluations=0;const feedback=[],evaluated=new Map(),searchInfo={method:evaluateCandidate?'native-feedback':'bounded-counts',evaluations:0,improvementRounds:0,...(evaluateCandidate?{bestCandidate:null,rejectedBeforeMeasurement:{},targets:requirements.filter(r=>['rating','chemistry'].includes(r.key)).map(({key,operator,value})=>({key,operator,value}))}:{})};const selected=[],assets=new Set(),started=Date.now();
 const outOfTime=()=>Date.now()-started>maxMs||(foundAt!==null&&Date.now()-foundAt>12000);
 let lastYield=started;
 async function breathe(){
  if(Date.now()-lastYield>=60){await new Promise(resolve=>setTimeout(resolve,0));lastYield=Date.now();}
 }
 function fitness(cards,result){let penalty=(result.failedRequirements?.length||0)*10000;for(const [key,actual,weight]of [['rating',result.rating,100],['chemistry',result.chemistry,10]])for(const r of requirements.filter(r=>r.key===key&&Number.isFinite(r.value))){const v=Number.isFinite(actual)?actual:0;penalty+=weight*(r.operator==='max'?Math.max(0,v-r.value):r.operator==='exact'?Math.abs(v-r.value):Math.max(0,r.value-v));}return -penalty+(Number.isFinite(result.chemistry)?result.chemistry*.01:0)-cards.reduce((sum,c)=>sum+(c.preferenceRank||0)*.01+c.rating*.00001,0);}
 async function accept(cards){if(!quotasMet(cards))return false;if(totw&&actual(cards,'totw')!==totw)return false;if(!evaluateCandidate)return !acceptCandidate||await acceptCandidate(cards);const key=cards.map(c=>String(c.itemId)).sort().join(',');if(evaluated.has(key))return minimizeCost?false:evaluated.get(key).passed;const result=await evaluateCandidate(cards);evaluations++;searchInfo.evaluations=evaluations;const value={cards:cards.slice(),passed:result?.passed===true,score:minimizeCost&&result?.passed?1e12-cost(cards):fitness(cards,result||{})};evaluated.set(key,value);feedback.push(value);
  if(minimizeCost&&value.passed&&cost(cards)<cheapestCost){foundAt??=Date.now();cheapest=cards.slice();cheapestCost=cost(cards);searchInfo.bestCost=cheapestCost;}
  if(result?.rejection){
   const counts=searchInfo.rejectedBeforeMeasurement;
   counts[result.rejection]=(counts[result.rejection]||0)+1;
  }else if(Number.isFinite(result?.rating)||Number.isFinite(result?.chemistry)){
   const best=searchInfo.bestCandidate;
   if(!best||value.passed||value.score>best.score)searchInfo.bestCandidate={
    score:value.score,passed:value.passed,failedRequirements:result.failedRequirements||[],
    rating:Number.isFinite(result.rating)?result.rating:null,
    chemistry:Number.isFinite(result.chemistry)?result.chemistry:null
   };
  }
  return value.passed&&(!minimizeCost||cheapestCost===0);}
 function feasible(index){const slots=target-selected.length;
  if(mandatory.some(g=>selected.filter(c=>match(c,g)).length+slots<g.count))return false;
  for(const rule of rules){
   if(rule.key==='quality')continue;const value=actual(selected,rule.key);
   if(rule.operator!=='min'&&value>rule.value)return false;
   if(rule.operator!=='max'&&value+slots<rule.value)return false;
  }
  const fixed=groupRules.filter(r=>actual(selected,r.key)===r.value).map(r=>({field:dimensions[r.key],values:new Set(selected.map(c=>String(c[dimensions[r.key]])))}));
  if(fixed.length&&slots){let available=0;for(let i=index;i<pool.length;i++)if(!assets.has(String(pool[i].assetId))&&fixed.every(f=>f.values.has(String(pool[i][f.field]))))available++;if(available<slots)return false;}
  return true;
 }
 async function search(index){
  if(halt||answer)return;
  if(signal?.aborted){halt='stopped';return;}
  if(++nodes>maxNodes||outOfTime()){halt='search-limit';return;}
  if(nodes%64===0)await breathe();
  if(!feasible(index)||pool.length-index<target-selected.length)return;
  if(minimizeCost&&cost(selected)>=cheapestCost)return;
  if(selected.length===target){if(checks(selected,rules).every(c=>c.passed)&&(await accept(selected.slice())))answer=selected.slice();return;}
  for(let i=index;i<pool.length&&!halt&&!answer;i++){
   const card=pool[i],asset=String(card.assetId);if(assets.has(asset))continue;
   selected.push(card);assets.add(asset);await search(i+1);assets.delete(asset);selected.pop();
  }
 }
 // Test rating-balanced squads before chemistry-based groups. Keep native validation.
 if(ratingTarget&&evaluateCandidate&&target>=4){
  for(const cap of new Set([ratingTarget,ratingTarget+1,99])){
   await breathe();
   if(signal?.aborted){halt='stopped';break;}
   if(++nodes>maxNodes||outOfTime()){halt='search-limit';break;}
   const draft=[],used=new Set();
   const ranked=pool.filter(c=>c.rating<=cap||c.totw).sort((a,b)=>
    priority(b,[])-priority(a,[])||Number(!!b.totw)-Number(!!a.totw)||
    (cap===99?0:(a.acquisitionCost||0)-(b.acquisitionCost||0))||
    (a.totw&&cap!==99?a.rating-b.rating:b.rating-a.rating)||(a.preferenceRank||0)-(b.preferenceRank||0));
   for(const card of ranked){
    const asset=String(card.assetId);
    if(used.has(asset)||(card.totw&&actual(draft,'totw')>=totw))continue;
    used.add(asset);draft.push(card);
    if(draft.length===target)break;
   }
   if(draft.length===target&&checks(draft,rules).every(r=>r.passed)&&await accept(draft)){answer=draft;break;}
  }
 }
 // Try coherent club/league/nation groups before enumerating arbitrary combinations.
 if(!halt&&!answer&&(acceptCandidate||evaluateCandidate)&&target>=4){const tried=new Set();
 const clubMinimum=Math.max(0,...rules.filter(r=>r.key==='sameClub'&&r.operator!=='max').map(r=>r.value));
 const clubs=new Map();
 if(evaluateCandidate&&clubMinimum>1)for(const card of pool){
  const key=String(card.clubId);
  if(!clubs.has(key))clubs.set(key,new Set());
  clubs.get(key).add(String(card.assetId));
 }
 const anchors=[],seenClubs=new Set();
 for(const card of pool){
  const key=String(card.clubId);
  if(!clubs.has(key)||clubs.get(key).size<clubMinimum||seenClubs.has(key))continue;
  seenClubs.add(key);
  anchors.push({anchor:card,core:clubMinimum});
 }
 const diverse=[];
 // Cover each league and nation instead of seeding only the first low-rated cards.
 for(const field of ['leagueId','nationId']){
  const groups=new Map();
  for(const card of pool){const key=String(card[field]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(card);}
  for(const group of [...groups.values()].sort((a,b)=>b.length-a.length).slice(0,16)){
   const anchor=group.slice().sort((a,b)=>b.rating-a.rating)[0];
   diverse.push({anchor,core:0});
  }
 }
 const seeds=[...diverse,...anchors.slice(0,32),...pool.slice(0,32).map(anchor=>({anchor,core:0}))];
 for(const {anchor,core} of [...pool.filter(card=>preferredClubs.has(String(card.clubId))).slice(0,12).map(anchor=>({anchor,core:0})),...seeds]){
  if(signal?.aborted){halt='stopped';break;}if(outOfTime()){halt='search-limit';break;}
  const draft=[],taken=new Set(),open=slotPositions.slice();
  while(draft.length<target){await breathe();if(signal?.aborted){halt="stopped";break;}if(++nodes>maxNodes||outOfTime()){halt='search-limit';break;}const slots=target-draft.length,goldNeed=Math.max(0,...rules.filter(r=>r.key==='gold'&&r.operator!=='max').map(r=>r.value-actual(draft,'gold')));
   const qualityNeed=rules.filter(r=>['gold','silver','bronze'].includes(r.key)&&r.operator!=='max').map(rule=>({rule,missing:Math.max(0,rule.value-actual(draft,rule.key))}));
   const needTotw=totw-actual(draft,'totw');
   const ranked=pool.filter(c=>(needTotw>0||!c.totw)&&!taken.has(String(c.assetId))&&(draft.length>=core||String(c.clubId)===String(anchor.clubId))).map(card=>({card,score:priority(card,draft)+(needTotw>0&&card.totw?1000:0)+ratingBonus(card)+qualityNeed.reduce((score,{rule,missing})=>score+(missing>0&&level(card.rating)===({gold:2,silver:1,bronze:0})[rule.key]?100:0),0)+(preferredClubs.has(String(card.clubId))&&!draft.some(member=>preferredClubs.has(String(member.clubId)))?150:0)+(card.itemId===anchor.itemId?20:0)+(String(card.clubId)===String(anchor.clubId)?12:0)+(String(card.leagueId)===String(anchor.leagueId)?8:0)+(String(card.nationId)===String(anchor.nationId)?4:0)+(core?draft.reduce((score,member)=>score+(String(member.leagueId)===String(card.leagueId)?3:0)+(String(member.nationId)===String(card.nationId)?4:0),0):0)+(goldNeed>=slots&&card.rating>=75?100:0)+(open.some(p=>(card.positions||[]).includes(p))?16:0)-(card.preferenceRank||0)-costPenalty(card)})).sort((a,b)=>b.score-a.score);
   const next=ranked.find(({card})=>{const cards=[...draft,card],remaining=target-cards.length;return rules.every(r=>{if(r.key==='quality')return true;const v=actual(cards,r.key);return (r.operator==='min'||v<=r.value)&&(r.operator==='max'||v+remaining>=r.value);});})?.card;
   if(!next)break;draft.push(next);taken.add(String(next.assetId));const index=open.findIndex(p=>(next.positions||[]).includes(p));if(index>=0)open.splice(index,1);
  }
  if(halt)break;if(draft.length!==target||!checks(draft,rules).every(r=>r.passed))continue;const key=draft.map(c=>c.itemId).sort().join(',');if(tried.has(key))continue;tried.add(key);if(await accept(draft)){answer=draft;break;}
 }}
 if(!answer&&!halt&&evaluateCandidate&&feedback.length){let beam=feedback.slice().sort((a,b)=>b.score-a.score).slice(0,6);for(let round=0;round<12&&!answer&&!halt;round++){searchInfo.improvementRounds++;
  const next=[];
  const proposals=[];
  for(const state of beam){
   for(let index=0;index<target;index++){
    const rest=state.cards.filter((_,i)=>i!==index);
    const taken=new Set(rest.map(c=>String(c.assetId)));
    const replaced=state.cards[index];
    const choices=pool.filter(card=>!taken.has(String(card.assetId))&&card.itemId!==replaced.itemId).map(card=>{
     const affinity=rest.reduce((score,member)=>score+
      (member.clubId===card.clubId?3:0)+(member.leagueId===card.leagueId?2:0)+(member.nationId===card.nationId?2:0),0);
     const fits=(replaced.positions||[]).some(p=>(card.positions||[]).includes(p));
     return {card,score:priority(card,rest)+affinity+(fits?8:0)+ratingBonus(card)-(card.preferenceRank||0)-costPenalty(card)};
    }).sort((a,b)=>b.score-a.score);
    const queue=[];
    for(const {card} of choices){
     const cards=state.cards.slice();cards[index]=card;
     if(!quotasMet(cards)||!checks(cards,rules).every(r=>r.passed))continue;
     const key=cards.map(c=>String(c.itemId)).sort().join(',');
     if(evaluated.has(key))continue;
     queue.push({cards,key});
     if(queue.length===4)break;
    }
    if(queue.length)proposals.push(queue);
   }
  }
  if(requirements.some(rule=>rule.key==='chemistry')){
   const best=beam[0].cards;
   const pairs=[];
   for(let first=0;first<target;first++){
    for(let second=first+1;second<target;second++){
     const rest=best.filter((_,index)=>index!==first&&index!==second);
     const taken=new Set(best.map(card=>String(card.assetId)));
     const choices=pool.filter(card=>!taken.has(String(card.assetId))).map(card=>({
      card,score:priority(card,rest)+rest.reduce((score,member)=>score+
       (member.clubId===card.clubId?3:0)+(member.leagueId===card.leagueId?2:0)+
       (member.nationId===card.nationId?2:0),0)-(card.preferenceRank||0)-costPenalty(card)
     })).sort((a,b)=>b.score-a.score).slice(0,16);
     let proposal=null;
     for(let left=0;left<choices.length;left++){
      for(let right=left+1;right<choices.length;right++){
       const a=choices[left],b=choices[right];
       if(String(a.card.assetId)===String(b.card.assetId))continue;
       const score=a.score+b.score+(a.card.clubId===b.card.clubId?3:0)+
        (a.card.leagueId===b.card.leagueId?2:0)+(a.card.nationId===b.card.nationId?2:0);
       if(proposal&&score<=proposal.score)continue;
       const cards=[...rest,a.card,b.card];
       if(!checks(cards,rules).every(rule=>rule.passed))continue;
       const key=cards.map(card=>String(card.itemId)).sort().join(',');
       if(!evaluated.has(key))proposal={cards,key,score};
      }
     }
     if(proposal)pairs.push(proposal);
    }
   }
   proposals.unshift(...pairs.sort((a,b)=>b.score-a.score).slice(0,12).map(pair=>[pair]));
  }
  // Give each slot a turn before spending another native check on the same slot.
  for(let rank=0;rank<4&&!answer&&!halt;rank++){
   for(const queue of proposals){
    if(signal?.aborted){halt='stopped';break;}
    if(++nodes>maxNodes||outOfTime()){halt='search-limit';break;}
    if(nodes%16===0)await new Promise(resolve=>setTimeout(resolve,0));
    const candidate=queue[rank];
    if(!candidate||evaluated.has(candidate.key))continue;
    if(!quotasMet(candidate.cards))continue;if(await accept(candidate.cards)){answer=candidate.cards;break;}
    next.push(evaluated.get(candidate.key));
   }
  }
  if(!next.length)break;
  beam=[...beam,...next].sort((a,b)=>b.score-a.score).slice(0,6);
 }}
 await search(0);
 if(minimizeCost&&cheapest){answer=cheapest;searchInfo.optimizationStop=halt||'complete';}
 return {...summary,status:answer?'draft-found':halt||(evaluateCandidate?'no-native-candidate':'no-counts-candidate'),search:searchInfo,nodes,elapsedMs:Date.now()-started,candidates:answer||[],closest:feedback.find(entry=>entry.score===searchInfo.bestCandidate?.score)?.cards||[],checks:answer?checks(answer,rules):[],unknownProtection:answer?.filter(c=>c.protection!=='unprotected').length||0,note:'Yalnızca desteklenen sayısal koşullar için kulüp adayıdır. En ucuz çözüm garantisi yoktur. Kimya, yerleşim, desteklenmeyen koşullar ve koruma durumu doğrulanmadı.'};
}
function shortageText(gap){
 if(!gap||!(gap.required>gap.available))return '';
 const quality=({bronze:'bronz ',silver:'gümüş ',gold:'altın ',totw:'TOTW '})[gap.quality]||'';
 return (gap.required-gap.available)+' uygun '+quality+'oyuncu eksik. Gereken '+gap.required+', kullanılabilir '+gap.available+'.';
}
function incompleteText(solver){
 const read=solver?.clubRead;
 if(read?.uniquePlayers==null)return '';
 const gap=solver.shortage;
 const status=gap?.missing>0?'Okunan kartlara göre '+shortageText(gap)+' ':'';
 const initial=read.initialGap>0?' İlk taramadaki fark '+read.initialGap+' kart.':'';
 const used=read.confirmedClubSubmissions?' Doğrulanan gönderimlerde '+read.confirmedClubSubmissions+' kulüp kartı kullanıldı.':'';
 if(read.rejection)return status+'EA ek taramayı reddetti. '+read.uniquePlayers+' oyuncu okundu. Pazar alışı kapatıldı.'+initial+used;
 return status+'Tarama eksik. '+read.uniquePlayers+' oyuncu okundu.'+initial+used;
}
const api={solve,prepare,checks,shortageText,incompleteText};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCSolver=api;
})();
