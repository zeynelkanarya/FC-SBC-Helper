/* Bounded read-only adapters for known club cache containers. No API search calls. */
(()=>{
function array(value,depth=0,seen=new Set()){
 if(!value||typeof value!=='object'||depth>4||seen.has(value))return [];seen.add(value);
 if(Array.isArray(value))return value.slice(0,10000);
 if(value instanceof Map)return [...value.values()].slice(0,10000);
 for(const key of ['items','_items','_collection'])if(value[key]&&typeof value[key]==='object'){
  const list=array(value[key],depth+1,seen);if(list.length)return list;
 }
 // EA's _collection can be an ID-keyed dictionary, rather than an array.
 const keys=Object.keys(value);if(keys.length>10000)return [];
 return keys.map(k=>value[k]).filter(item=>item&&typeof item==='object'&&('id' in item)&&('definitionId' in item||'resourceId' in item)).slice(0,10000);
}
function shape(value){return {type:Array.isArray(value)?'array':value instanceof Map?'map':typeof value,keys:value&&typeof value==='object'?Object.keys(value).slice(0,15):[]};}
function read(item,core,game=null){
 if(!item||typeof item!=='object')return null;
 const resourceId=core.id(item.resourceId)||core.id(item.definitionId);
 const stat=item._staticData||{};
 if((item.itemType??item.type??stat.assetType)!=='player')return null;
 const raw={id:item.id,resourceId,rating:item.rating??stat.rating,itemType:'player',concept:item.concept,commonName:stat.commonName||item.commonName,name:stat.name||item.name,firstName:stat.firstName,lastName:stat.lastName,assetId:item.assetId,nationId:item.nationId??item.nationalityId,clubId:item.clubId??item.teamId,leagueId:item.leagueId,rarityId:item.rarityId,untradeable:item.untradeable,loans:item.loans,preferredPosition:item.preferredPosition};
 const card=core.sanitize(raw);if(!card)return null;
 card.identitySource='ea-club-model';card.game=game;
 if(item.isLocked===true)card.protection='protected';
 return card;
}
function snapshot(sources,core,game=null){
 const records=new Map(),diagnostics=[];
 for(const [name,container]of sources){try{
  const list=array(container);let accepted=0;
  for(const item of list){const card=read(item,core,game);if(card){records.set(card.itemId,card);accepted++;}}
  diagnostics.push({source:name,present:container!=null,containerType:Array.isArray(container)?'array':container instanceof Map?'map':typeof container,keys:container&&typeof container==='object'?Object.keys(container).slice(0,15):[],items:list.length,accepted,collectionShape:shape(container?._collection),itemShapes:list.slice(0,2).map(item=>({keys:Object.keys(item).slice(0,35),staticKeys:item._staticData&&typeof item._staticData==='object'?Object.keys(item._staticData).slice(0,25):[],idType:typeof item.id,resourceIdType:typeof item.resourceId,definitionIdType:typeof item.definitionId,ratingType:typeof item.rating,itemType:typeof(item.itemType??item.type)==='string'?String(item.itemType??item.type).slice(0,30):null,loanType:typeof item.loans,loanValue:Number.isSafeInteger(item.loans)?item.loans:null}))});
 }catch{diagnostics.push({source:name,error:'read-failed'});}}
 return {records:[...records.values()],diagnostics};
}
const api={array,read,snapshot};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCModelReader=api;
})();
