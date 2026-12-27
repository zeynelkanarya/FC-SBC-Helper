/* Shared preferences for live club selection. Unknown rarity is never treated as ordinary. */
(()=>{
const defaults={maxClubRating:84,maxMarketRating:84,allowSpecial:false,preferUntradeable:true,preferDuplicates:true,protectSquads:true,protectedItemIds:[]};
function normalize(raw={}){const p={...defaults};for(const key of ['maxClubRating','maxMarketRating']){const value=raw[key]??raw.maxRating??84;if(!Number.isInteger(value)||value<1||value>99)throw Error('invalid-club-policy');p[key]=value;}for(const k of ['allowSpecial','preferUntradeable','preferDuplicates','protectSquads']){if(raw[k]!=null&&typeof raw[k]!=='boolean')throw Error('invalid-club-policy');if(raw[k]!=null)p[k]=raw[k];}p.protectedItemIds=[...new Set((Array.isArray(raw.protectedItemIds)?raw.protectedItemIds:[]).filter(v=>/^[1-9]\d*$/.test(String(v))).map(String))].slice(0,10000);return p;}
function flag(item,key){try{const v=typeof item[key]==='function'?item[key]():item[key];return typeof v==='boolean'?v:null;}catch{return null;}}
function totwCount(challenge){
 const rules=(challenge?.eligibilityRequirements||[]).filter(rule=>{
  const values=rule.kvPairs?.get?.(18)??rule.kvPairs?._collection?.[18];
  return rule.scope===0&&Array.isArray(values)&&values.length===1&&values[0]===3;
 });
 return rules.length===1&&Number.isInteger(rules[0].count)&&rules[0].count>0&&rules[0].count<=11?rules[0].count:0;
}
function isTotw(p){return p?.type==='player'&&p.rareflag===3&&flag(p,'isSpecial')===true;}
function create(runtime,raw,totw=0){const settings=normalize(raw),protectedIds=new Set(settings.protectedItemIds);let duplicates=new Set(),clubIds=new Set();
 function refresh(players){
  clubIds=new Set(players.map(p=>String(p.id)));
  const counts=new Map();for(const p of players)counts.set(String(p.definitionId),(counts.get(String(p.definitionId))||0)+1);duplicates=new Set([...counts].filter(([,n])=>n>1).map(([id])=>id));
  if(settings.protectSquads){try{const persona=runtime.services.User.getUser().selectedPersona,group=runtime.repositories.Squad.squads.get(persona),active=runtime.services.Squad.activeSquad;if(!group||typeof group.values!=='function'||!group.get(active))throw Error();for(const squad of group.values()){if(typeof squad?.getPlayers!=='function')throw Error();const slots=squad.getPlayers();if(!Array.isArray(slots))throw Error();for(const slot of slots){const item=slot.getItem?.()||slot.item;if(item?.id)protectedIds.add(String(item.id));}}}catch{throw Error('club-squads-unavailable');}}
 }
 function reason(p,source='club'){
  if(source==='auto')source=clubIds.has(String(p.id))?'club':'market';
  if(protectedIds.has(String(p.id)))return settings.protectedItemIds.includes(String(p.id))?'Elle korundu':'Kadroda korunuyor';
  if(flag(p,'isFavorite')===true||flag(p,'isFavourite')===true)return 'EA favorisi';
  if(!Number.isInteger(p.rating))return 'Reyting okunamadı';
  if(p.rating>(source==='market'?settings.maxMarketRating:settings.maxClubRating))return 'Reyting sınırı aşıldı';
  if(totw)return isTotw(p)||(flag(p,'isSpecial')===false&&[0,1].includes(p.rareflag))?null:'TOTW veya standart kart değil';
  if(!settings.allowSpecial&&flag(p,'isSpecial')!==false)return flag(p,'isSpecial')===true?'Özel kart korunuyor':'Kart türü doğrulanamadı';
  return null;
 }
 function allows(p,source='club'){return !reason(p,source);}
 function rank(p){return (settings.preferDuplicates&&(flag(p,'isDuplicate')===true||duplicates.has(String(p.definitionId)))?0:2)+(settings.preferUntradeable&&(p.tradable===false||p.untradeable===true)?0:1);}
 return {settings,refresh,allows,reason,rank,totw};
}
const api={isTotw,totwCount,defaults,normalize,create};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCClubPolicy=api;
})();
