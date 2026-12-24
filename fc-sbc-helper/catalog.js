/* Provider card IDs, EA resource IDs and owned item IDs are separate namespaces. */
(()=>{
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('en').trim();
const id=v=>(typeof v==='string'&&/^[1-9]\d*$/.test(v))||(Number.isSafeInteger(v)&&v>0);
function validate(cards){
 if(!Array.isArray(cards))throw Error('Kart listesi gerekli');
 const seen=new Set();
 return cards.map(c=>{
  if(!c||!['futbin','futgg'].includes(c.provider)||!id(c.providerId)||typeof c.name!=='string'||!c.name.trim()||!Number.isInteger(c.rating)||c.rating<1||c.rating>99||c.game!==27)throw Error('Geçersiz kart kaydı');
  for(const k of ['eaResourceId','nationId','clubId','leagueId'])if(c[k]!=null&&!id(c[k]))throw Error('Geçersiz kimlik: '+k);
  if(c.positions!=null&&(!Array.isArray(c.positions)||!c.positions.every(p=>typeof p==='string')))throw Error('Geçersiz pozisyon listesi');
  if(c.prices!=null){
   if(typeof c.prices!=='object'||Array.isArray(c.prices))throw Error('Geçersiz fiyat tablosu');
   for(const [platform,quote] of Object.entries(c.prices))if(!['pc','console'].includes(platform)||!quote||!Number.isSafeInteger(quote.buyNow)||quote.buyNow<=0||typeof quote.updatedAt!=='string'||!Number.isFinite(Date.parse(quote.updatedAt)))throw Error('Fiyat için pc/console, pozitif buyNow ve updatedAt gerekli');
  }
  const key=c.provider+':'+c.providerId;if(seen.has(key))throw Error('Tekrarlanan kaynak kart kimliği');seen.add(key);
  return {...c,positions:c.positions||[],kind:c.kind||'unknown'};
 });
}
function match(owned,cards){
 if(owned.identitySource==='ea-club-model'&&owned.game==null)return {status:'needs-game-verification',candidates:[]};
 if(owned.game!=null)cards=cards.filter(c=>c.game===owned.game);
 if(owned.resourceId!=null){
  const exact=cards.filter(c=>c.eaResourceId!=null&&String(c.eaResourceId)===String(owned.resourceId));
  if(exact.length){
   const conflict=exact.some(c=>(owned.rating!=null&&c.rating!==owned.rating)||['nationId','clubId','leagueId'].some(k=>owned[k]!=null&&c[k]!=null&&String(owned[k])!==String(c[k])));
   return {status:conflict?'conflict':exact.length===1?'verified':'ambiguous',candidates:exact};
  }
 }
 const candidates=cards.filter(c=>normalize(c.name)===normalize(owned.name)&&c.rating===owned.rating&&['nationId','clubId','leagueId'].every(k=>owned[k]==null||c[k]==null||String(owned[k])===String(c[k])));
 return {status:candidates.length?'needs-verification':'unmatched',candidates};
}
const api={validate,match};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCCatalog=api;
})();
