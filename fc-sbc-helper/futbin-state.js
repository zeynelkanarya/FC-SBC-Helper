/* Exports only explicit card identities for player links already on the solution page. */
(()=>{
const id=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)?v:Number.isSafeInteger(v)&&v>0?String(v):null;
function read(roots,allowedIds){
 const allowed=new Set(allowedIds.map(String)),records=new Map(),seen=new Set(),queue=roots.map(value=>({value,depth:0}));let visited=0;
 while(visited<queue.length&&visited<25000){const {value,depth}=queue[visited++];if(!value||typeof value!=='object'||depth>8||seen.has(value))continue;seen.add(value);
  const providerId=[value.providerId,value.futbinId,value.playerId,value.id].map(id).find(v=>v&&allowed.has(v));
  const resourceId=id(value.eaResourceId)||id(value.resourceId)||id(value.resource_id)||id(value.definitionId);
  if(providerId&&resourceId){const rating=value.rating??value.overallRating??value.overall;const record={providerId,resourceId,rating:Number.isInteger(rating)&&rating>=1&&rating<=99?rating:null,name:typeof value.name==='string'?value.name.slice(0,120):null};const key=providerId+':'+resourceId;records.set(key,record);}
  if(Array.isArray(value)){for(const item of value.slice(0,2000))if(queue.length<30000)queue.push({value:item,depth:depth+1});}else for(const key of ['players','squadPlayers','squad','squadData','data','cards','items','slots','player','props','pageProps'])if(value[key]&&typeof value[key]==='object'&&queue.length<30000)queue.push({value:value[key],depth:depth+1});
 }
 return [...records.values()];
}
function typedSquad(root,sourceUrl,expectedPlayers){
 if(root.chemistryStyleStatCalculator!=='FUT27'||!Array.isArray(root.squadData?.squad))return null;
 try{const linked=new URL(root.squadControlInformation?.share?.copyLinkUrl);if(linked.href!==sourceUrl||linked.username||linked.password||linked.port)return null;}catch{return null;}
 const entries=root.squadData.squad;if(entries.length!==expectedPlayers*2||entries.length>22)return null;
 const hints=globalThis.FCSBCIdentityHint||(typeof require==='function'?require('./identity-hint.js'):null);if(!hints)return null;
 const slots=[];
 for(let n=0;n<entries.length;n+=2){
  const label=entries[n]?.value,p=entries[n+1],match=typeof label==='string'?label.match(/^cardlid([1-9]|10|11)$/):null;
  if(!match||p?.id?.type!=='futbin.frontenddata.types.SquadPlayerId.PlayerCardId'||p.isEvolution===true)return null;
  const providerId=id(p.id.playerCardId?.value);let linkedId;try{const u=new URL(p.playerLocation?.url,'https://www.futbin.com');if(u.origin!=='https://www.futbin.com'||u.username||u.password)return null;linkedId=u.pathname.match(/^\/27\/player\/(\d+)(?:\/|$)/)?.[1];}catch{return null;}
  if(!providerId||linkedId!==providerId)return null;
  const imageURLs=p.playerImage?.fixed?.url,numbers=new Set();for(const url of [imageURLs?.image1x,imageURLs?.image2x]){const candidate=hints.image(url);if(candidate?.kind==='playerNumber'&&candidate.id)numbers.add(candidate.id);}
  const identityHint=hints.normalize({source:'futbin-card-images',playerNumber:numbers.size===1?[...numbers][0]:null,clubId:id(p.clubId?.value),nationId:id(p.nationId?.value),leagueId:id(p.leagueId?.value),rating:p.playerRating});
  if(!identityHint)return null;
  slots.push({slot:Number(match[1])-1,providerId,resourceId:null,name:typeof p.playerName==='string'?p.playerName.slice(0,120):null,rating:p.playerRating,position:typeof p.position?.value==='string'?p.position.value.slice(0,8):null,identityHint});
 }
 if(new Set(slots.map(s=>s.slot)).size!==slots.length||new Set(slots.map(s=>s.providerId)).size!==slots.length)return null;
 return {provider:'futbin',game:27,sourceUrl,name:root.squadControlInformation?.squadName,slots,layoutStatus:'source-slot-indexes'};
}
function squad(roots,sourceUrl,expectedPlayers){
 let solutionId;try{const u=new URL(sourceUrl);solutionId=u.pathname.match(/^\/27\/squad\/(\d+)\/sbc\/?$/)?.[1];if(u.protocol!=='https:'||!['www.futbin.com','futbin.com'].includes(u.hostname)||!solutionId)return null;}catch{return null;}
 const queue=roots.map(value=>({value,depth:0})),seen=new Set();let visited=0;
 while(visited<queue.length&&visited<40000){const {value,depth,wrongYear}=queue[visited++];if(!value||typeof value!=='object'||seen.has(value)||depth>20)continue;seen.add(value);
  const declared=id(value.solutionId)||id(value.squadId)||id(value.squad_id)||((Array.isArray(value.players)||Array.isArray(value.slots)||Array.isArray(value.squadPlayers))?id(value.id):null),year=value.game??value.year;
  const invalidYear=wrongYear||(year!=null&&!['27','2027'].includes(String(year)));
  if(!invalidYear){const typed=typedSquad(value,sourceUrl,expectedPlayers);if(typed)return typed;}
  if(declared===solutionId&&!invalidYear){
   const players=value.slots||value.players||value.squadPlayers;
   if(Array.isArray(players)&&players.length===expectedPlayers&&players.every(p=>p&&typeof p==='object')){
    const slots=players.map((p,index)=>({slot:p.slot??p.positionIndex??p.index??index,providerId:id(p.providerId)||id(p.futbinId),resourceId:id(p.eaResourceId)||id(p.resourceId)||id(p.definitionId),rating:p.rating,name:typeof p.name==='string'?p.name.slice(0,120):null,position:typeof p.position==='string'?p.position.slice(0,8):null}));
    if(slots.every(s=>(s.providerId||s.resourceId)&&Number.isInteger(s.slot)&&s.slot>=0&&s.slot<11)&&new Set(slots.map(s=>s.slot)).size===slots.length)return {provider:'futbin',game:27,sourceUrl,name:typeof value.name==='string'?value.name.slice(0,120):null,slots,layoutStatus:players.every(p=>p.slot!=null||p.positionIndex!=null||p.index!=null)?'source-slot-indexes':'not-evaluated'};
   }
  }
  for(const child of (Array.isArray(value)?value.slice(0,3000):Object.values(value).slice(0,160)))if(child&&typeof child==='object'&&queue.length<45000)queue.push({value:child,depth:depth+1,wrongYear:invalidYear});
 }return null;
}
const api={read,squad};if(typeof module!=='undefined')module.exports=api;globalThis.FCSBCFutbinState=api;
})();
