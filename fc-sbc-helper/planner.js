(()=>{
const validId=v=>(typeof v==='string'&&/^[1-9]\d*$/.test(v))||(Number.isSafeInteger(v)&&v>0);
const money=v=>Number.isSafeInteger(v)&&v>=0;
function validateSolutions(input){
 if(!input||!Array.isArray(input.solutions)||input.solutions.length<1||input.solutions.length>100)throw Error('1–100 çözüm içeren solutions dizisi gerekli.');
 return input.solutions.map((s,index)=>{
  if(!s||!Array.isArray(s.players)||!s.players.length||s.players.length>23)throw Error('Çözüm oyuncuları geçersiz.');
  const players=s.players.map(p=>{if(!p||!validId(p.resourceId)||!Number.isInteger(p.quantity??1)||(p.quantity??1)<1||(p.quantity??1)>11)throw Error('Kaynak kimliği veya adet geçersiz.');return {resourceId:String(p.resourceId),quantity:p.quantity??1};});
  if(players.reduce((n,p)=>n+p.quantity,0)>23)throw Error('Bir çözüm en fazla 23 kart içerebilir.');
  return {name:typeof s.name==='string'?s.name.slice(0,100):'Çözüm '+(index+1),players};
 });
}
function compare(solutions,inventory,catalog,{platform,budget,cap,now=Date.now(),maxAgeMs=30*60*1000}){
 if(!['pc','console'].includes(platform)||!money(budget)||!money(cap)||!Number.isFinite(now)||!Number.isFinite(maxAgeMs)||maxAgeMs<=0)throw Error('Plan ayarları geçersiz.');
 const fresh=time=>{const t=Date.parse(time);return Number.isFinite(t)&&t<=now+60000&&now-t<=maxAgeMs;};
 const results=solutions.map(solution=>{
  const wanted=new Map();for(const p of solution.players)wanted.set(String(p.resourceId),(wanted.get(String(p.resourceId))||0)+p.quantity);
  const used=new Set(),lines=[];let cost=0,unpriced=0,overCap=false,uncertainProtection=0;
  for(const [resourceId,quantity]of wanted){
   const owned=inventory.filter(c=>['ea-club-response','ea-club-model'].includes(c.identitySource)&&c.game===27&&c.itemType==='player'&&c.concept===false&&String(c.resourceId)===resourceId&&validId(c.itemId)&&!used.has(String(c.itemId))&&c.loans===-1&&c.protection!=='protected'&&fresh(c.observedAt));
   const selected=[];for(const card of owned){if(selected.length>=quantity)break;if(used.has(String(card.itemId)))continue;used.add(String(card.itemId));selected.push(card);}
   uncertainProtection+=selected.filter(c=>c.protection!=='unprotected').length;
   const missing=quantity-selected.length;
   const quotes=catalog.filter(c=>String(c.eaResourceId)===resourceId&&money(c.prices?.[platform]?.buyNow)&&c.prices[platform].buyNow>0&&fresh(c.prices[platform].updatedAt)).map(c=>({provider:c.provider,providerId:String(c.providerId),...c.prices[platform]})).sort((a,b)=>a.buyNow-b.buyNow);
   const quote=quotes[0]||null;
   if(missing&&!quote)unpriced+=missing;
   const subtotal=missing?(quote?quote.buyNow*missing:null):0;
   if(subtotal!=null)cost+=subtotal;
   if(missing&&quote&&quote.buyNow>cap)overCap=true;
   lines.push({resourceId,quantity,owned:selected.length,ownedItemIds:selected.map(c=>String(c.itemId)),missing,quote:missing?quote:null,purchaseCost:subtotal});
  }
  const purchaseCost=unpriced?null:cost;
  return {name:solution.name,platform,lines,purchaseCost,unpriced,uncertainProtection,withinBudget:cost>budget?false:purchaseCost==null?null:true,withinPlayerCap:overCap?false:unpriced?null:true,requirementsStatus:'not-evaluated',purchaseReady:false,status:unpriced?'missing-prices':cost>budget?'over-budget':overCap?'over-player-cap':'estimate-within-budget'};
 });
 return results.sort((a,b)=>(a.purchaseCost==null)-(b.purchaseCost==null)||(a.purchaseCost??0)-(b.purchaseCost??0));
}
const api={validateSolutions,compare};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCPlanner=api;
})();
