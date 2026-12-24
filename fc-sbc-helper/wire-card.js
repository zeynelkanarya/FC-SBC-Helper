/* Validate the transport schema directly; never reinterpret it as a raw EA response. */
(()=>{
const id=value=>typeof value==='string'&&/^[1-9]\d*$/.test(value)?value:Number.isSafeInteger(value)&&value>0?String(value):null;
function read(input,{source,game,capturedAt}){
 if(!input||typeof input!=='object'||(input.itemType!=null&&input.itemType!=='player')||!id(input.itemId)||!id(input.resourceId)||!Number.isInteger(input.rating)||input.rating<1||input.rating>99)return null;
 const card={itemType:input.itemType==='player'?'player':'unknown',itemId:id(input.itemId),resourceId:id(input.resourceId),rating:input.rating,identitySource:source,game,observedAt:capturedAt,protection:input.protection==='protected'?'protected':'unknown'};
 if(typeof input.name==='string')card.name=input.name.slice(0,120);
 for(const key of ['assetId','nationId','clubId','leagueId','rarityId'])if(Number.isSafeInteger(input[key])&&input[key]>=0)card[key]=input[key];
 if(Number.isSafeInteger(input.loans)&&input.loans>=-1)card.loans=input.loans;
 card.loanStatus=card.loans===-1?'none':card.loans>=0?'limited':'unknown';
 if(typeof input.concept==='boolean')card.concept=input.concept;
 if(typeof input.untradeable==='boolean')card.untradeable=input.untradeable;
 if(typeof input.position==='string')card.position=input.position.slice(0,8);
 return card;
}
const api={read};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCWire=api;
})();
