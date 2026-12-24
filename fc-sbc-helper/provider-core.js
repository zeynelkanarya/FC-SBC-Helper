/* Provider IDs never stand in for EA card-version IDs. */
(()=>{
const hints=globalThis.FCSBCIdentityHint||(typeof require==='function'?require('./identity-hint.js'):null);
const id=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)?v:Number.isSafeInteger(v)&&v>0?String(v):null;
function solutionURL(value){const url=new URL(value);const m=url.pathname.match(/^\/27\/squad\/(\d+)\/sbc\/?$/);if(url.protocol!=='https:'||!['www.futbin.com','futbin.com'].includes(url.hostname)||url.port||url.username||url.password||!m||!id(m[1]))throw Error('FC27 FUTBIN çözüm bağlantısı gerekli: /27/squad/…/sbc');return {url:'https://www.futbin.com/27/squad/'+m[1]+'/sbc',solutionId:m[1]};}
function cardURL(value){try{const u=new URL(value,'https://www.futbin.com');const m=u.pathname.match(/^\/27\/player\/(\d+)(?:\/|$)/);return u.protocol==='https:'&&['www.futbin.com','futbin.com'].includes(u.hostname)&&m?id(m[1]):null;}catch{return null;}}
function normalize(input){
 const link=solutionURL(input?.sourceUrl);if(input?.game!==27||input?.provider!=='futbin'||!Array.isArray(input.slots)||!input.slots.length||input.slots.length>11)throw Error('Geçersiz FUTBIN çözüm kaydı.');
 const seen=new Set(),slots=input.slots.map((slot,index)=>{
  if(!slot||!Number.isInteger(slot.slot)||slot.slot<0||slot.slot>10||seen.has(slot.slot)||(!id(slot.providerId)&&!id(slot.resourceId)))throw Error('Geçersiz veya tekrar eden çözüm yuvası.');seen.add(slot.slot);
  const resourceId=id(slot.resourceId);if(slot.resourceId!=null&&!resourceId)throw Error('Geçersiz EA kart sürümü kimliği.');if(slot.providerId!=null&&!id(slot.providerId))throw Error('Geçersiz FUTBIN kart kimliği.');
  return {slot:slot.slot,providerId:id(slot.providerId),resourceId,name:typeof slot.name==='string'?slot.name.trim().slice(0,120):null,rating:Number.isInteger(slot.rating)&&slot.rating>=1&&slot.rating<=99?slot.rating:null,position:typeof slot.position==='string'?slot.position.slice(0,8):null,identityHint:hints?.normalize(slot.identityHint)||null,identityConflict:slot.identityConflict===true,identityStatus:slot.identityConflict?'source-conflict':resourceId?(['catalog-mapped','ea-database-verified'].includes(slot.identityStatus)?slot.identityStatus:'explicit-resource-id'):'unresolved'};
 }).sort((a,b)=>a.slot-b.slot);
 return {provider:'futbin',game:27,solutionId:link.solutionId,sourceUrl:link.url,name:typeof input.name==='string'?input.name.slice(0,120):'FUTBIN '+link.solutionId,slots,layoutStatus:input.layoutStatus==='source-slot-indexes'?'source-slot-indexes':'not-evaluated',capturedAt:typeof input.capturedAt==='string'&&Number.isFinite(Date.parse(input.capturedAt))?input.capturedAt:new Date().toISOString(),resolved:slots.every(s=>s.resourceId!=null&&!s.identityConflict),purchaseReady:false,placementReady:false};
}
function resolve(input,catalog){
 const solution=normalize(input);
 const slots=solution.slots.map(slot=>{
  const mappings=catalog.filter(c=>c.provider==='futbin'&&c.game===27&&String(c.providerId)===slot.providerId&&id(c.eaResourceId));
  const ids=[...new Set(mappings.map(c=>String(c.eaResourceId)))];
  if(ids.length>1||(slot.resourceId&&ids.length===1&&ids[0]!==slot.resourceId)||(mappings.length&&slot.rating!=null&&mappings.some(c=>c.rating!==slot.rating)))return {...slot,identityConflict:true,identityStatus:'source-conflict'};
  if(ids.length===1&&slot.resourceId==null&&mappings.every(c=>slot.rating==null||c.rating===slot.rating))return {...slot,resourceId:ids[0],identityStatus:'catalog-mapped'};
  return slot;
 });
 return {...solution,slots,resolved:slots.every(s=>s.resourceId!=null&&!s.identityConflict)};
}
function asPlan(input){const solution=normalize(input);if(!solution.resolved)throw Error('Kart sürümü kimlikleri tamamlanmadan maliyet planı oluşturulamaz.');return {name:solution.name,players:solution.slots.map(s=>({resourceId:s.resourceId,quantity:1}))};}
function preview(input,inventory,{now=Date.now(),maxAgeMs=1800000}={}){
 const solution=normalize(input),used=new Set(),slots=[];let missing=0,unresolved=0,conflicts=0,stale=0,unknownProtection=0;
 for(const slot of solution.slots){
  if(slot.identityConflict){conflicts++;slots.push({...slot,status:'identity-conflict',itemId:null});continue;}
  if(!slot.resourceId){unresolved++;slots.push({...slot,status:'unresolved-identity',itemId:null});continue;}
  const eligible=inventory.filter(c=>c.game===27&&c.itemType==='player'&&c.concept===false&&c.loans===-1&&c.protection!=='protected'&&['ea-club-model','ea-club-response'].includes(c.identitySource)&&id(c.itemId)&&String(c.resourceId)===slot.resourceId&&!used.has(String(c.itemId)));
  const matches=eligible.filter(c=>Number.isFinite(Date.parse(c.observedAt))&&now-Date.parse(c.observedAt)<=maxAgeMs&&Date.parse(c.observedAt)<=now+60000);
  const compatible=matches.filter(c=>slot.rating==null||slot.rating===c.rating);
  const card=compatible[0];if(!card){if(!matches.length&&eligible.length){stale++;slots.push({...slot,status:'stale-club-data',itemId:null});continue;}if(matches.length){conflicts++;slots.push({...slot,status:'identity-conflict',itemId:null});}else{missing++;slots.push({...slot,status:'missing',itemId:null});}continue;}
  used.add(String(card.itemId));if(card.protection!=='unprotected')unknownProtection++;slots.push({...slot,status:'owned',itemId:String(card.itemId),name:card.name||slot.name,protection:card.protection});
 }
 return {solutionId:solution.solutionId,sourceUrl:solution.sourceUrl,slots,owned:used.size,missing,unresolved,conflicts,stale,unknownProtection,purchaseReady:false,placementReady:false,requirementsStatus:'not-evaluated',status:unresolved?'unresolved-identities':stale?'stale-inventory':conflicts?'identity-conflict':missing?'missing-players':'club-cards-found'};
}
const api={id,solutionURL,cardURL,normalize,resolve,asPlan,preview};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCProvider=api;
})();
