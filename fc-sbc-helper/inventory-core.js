(()=>{
function merge(state,records){
 const next=structuredClone(state),key=c=>String(c.game??'unknown')+':'+String(c.itemId),map=new Map(next.records.map(c=>[key(c),c]));
 for(const card of records){if(!card.itemId||!card.resourceId)continue;const old=map.get(key(card));const merged={...old,...card};merged.loanStatus=merged.loans===-1?'none':Number.isSafeInteger(merged.loans)&&merged.loans>=0?'limited':'unknown';map.set(key(card),merged);}
 next.records=[...map.values()];return next;
}
function enrich(records,observations){return records.map(card=>{
 // Identity always comes from EA. Never pair cards using row order or rating alone.
 const candidates=observations.filter(o=>(o.resourceId&&o.resourceId===card.resourceId)||(card.name&&o.name===card.name&&o.rating===card.rating));
 if(candidates.length!==1)return card;
 const dom=candidates[0],out={...card};for(const key of ['name','position','nationId','leagueId','clubId','images'])if(out[key]==null&&dom[key]!=null)out[key]=dom[key];return out;
});}
const api={merge,enrich};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCInventoryCore=api;
})();
