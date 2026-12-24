/* Only sanitized player fields cross from the page into the extension. */
(()=>{
const id=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)?v:Number.isSafeInteger(v)&&v>0?String(v):null;
function requestInfo(value){try{const u=new URL(value);if(u.protocol!=='https:'||!(u.hostname==='ea.com'||u.hostname.endsWith('.ea.com'))||!/^\/ut\/game\/fc27\/club\/?$/i.test(u.pathname))return null;return {start:/^\d+$/.test(u.searchParams.get('start')||'')?Number(u.searchParams.get('start')):null,count:/^\d+$/.test(u.searchParams.get('count')||'')?Number(u.searchParams.get('count')):null,playerQuery:u.searchParams.get('type')==='player'};}catch{return null;}}
function withBody(info,body){
 if(!info||typeof body!=='string'||body.length>100000)return info;
 try{const data=JSON.parse(body);return {...info,playerQuery:info.playerQuery||data?.type==='player'||data?.searchCriteria?.type==='player'};}catch{return info;}
}
function sanitize(item){
 if(!item||typeof item!=='object'||!id(item.id)||!id(item.resourceId)||!Number.isInteger(item.rating)||item.rating<1||item.rating>99)return null;
 if((item.itemType??item.type)!=null&&(item.itemType??item.type)!=='player')return null;
 const card={itemType:(item.itemType??item.type)==='player'?'player':'unknown',itemId:id(item.id),resourceId:id(item.resourceId),rating:item.rating,identitySource:'ea-club-response',protection:'unknown'};
 const name=item.commonName||item.name||[item.firstName,item.lastName].filter(v=>typeof v==='string').join(' ');if(typeof name==='string'&&name.trim())card.name=name.trim().slice(0,120);
 for(const [target,keys] of Object.entries({assetId:['assetId'],nationId:['nationId','nationality'],clubId:['clubId','teamid'],leagueId:['leagueId','leagueId'],rarityId:['rareflag','rarityId']}))for(const k of keys)if(Number.isSafeInteger(item[k])&&item[k]>=0){card[target]=item[k];break;}
 if(typeof item.untradeable==='boolean')card.untradeable=item.untradeable;
 if(Number.isSafeInteger(item.loans)&&item.loans>=-1)card.loans=item.loans;
 card.loanStatus=card.loans===-1?'none':card.loans>=0?'limited':'unknown';
 if(typeof item.concept==='boolean')card.concept=item.concept;
 if(typeof item.preferredPosition==='string')card.position=item.preferredPosition.slice(0,8);
 return card;
}
function parsePage(payload,info,now=new Date().toISOString()){
 if(!info||!Array.isArray(payload?.itemData)||payload.itemData.length>500)return null;
 const records=payload.itemData.map(item=>(item?.itemType==='player'||item?.type==='player'||info.playerQuery)?sanitize({...item,itemType:item.itemType??item.type??'player'}):null).filter(Boolean);
 return {records,start:info.start,count:info.count,playerQuery:info.playerQuery,rows:payload.itemData.length,rejected:payload.itemData.length-records.length,capturedAt:now};
}
const api={id,requestInfo,withBody,sanitize,parsePage};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCBridgeCore=api;
})();
