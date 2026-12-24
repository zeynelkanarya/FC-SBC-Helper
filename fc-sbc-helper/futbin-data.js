/* Parse public hydration data as JSON only. Never evaluate provider JavaScript. */
(()=>{
const id=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)?v:Number.isSafeInteger(v)&&v>0?String(v):null;
const resourceKeys=['eaResourceId','resourceId','resource_id','definitionId'];
function nuxt(values){
 if(!Array.isArray(values)||!values.length||values.length>150000)throw Error('invalid-nuxt-data');const memo=new Map();let visited=0;
 function decode(index,depth=0){
  if([-1,-2,-3,-4,-5].includes(index))return null;if(index===-6)return 0;if(!Number.isInteger(index)||index<0||index>=values.length||depth>80||++visited>300000)throw Error('nuxt-data-limit');if(memo.has(index))return memo.get(index);const value=values[index];
  if(value===null||typeof value!=='object'){memo.set(index,value);return value;}
  if(Array.isArray(value)&&typeof value[0]==='string'){
   if(['Reactive','ShallowReactive','Ref','ShallowRef','EmptyRef','EmptyShallowRef'].includes(value[0])){memo.set(index,null);const result=value.length>1?decode(value[1],depth+1):null;memo.set(index,result);return result;}
   if(value[0]==='Date')return typeof value[1]==='string'?value[1]:null;
   if(value[0]==='Set'){const result=[];memo.set(index,result);for(const ref of value.slice(1))result.push(decode(ref,depth+1));return result;}
   if(value[0]==='Map'){const result=[];memo.set(index,result);for(const ref of value.slice(1))result.push(decode(ref,depth+1));return result;}
   if(value[0]==='null'){const result=Object.create(null);memo.set(index,result);for(let n=1;n<value.length;n+=2)if(typeof value[n]==='string'&&!['__proto__','constructor','prototype'].includes(value[n]))result[value[n]]=decode(value[n+1],depth+1);return result;}
   throw Error('unsupported-nuxt-type');
  }
  const result=Array.isArray(value)?[]:Object.create(null);memo.set(index,result);if(Array.isArray(value))for(const ref of value)result.push(decode(ref,depth+1));else for(const [key,ref]of Object.entries(value))if(!['__proto__','constructor','prototype'].includes(key))result[key]=decode(ref,depth+1);return result;
 }return decode(0);
}
function jsonArgument(text,start){
 let depth=0,quoted=false,escape=false;
 for(let n=start;n<text.length;n++){const c=text[n];if(quoted){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')quoted=false;continue;}if(c==='"'){quoted=true;continue;}if(c==='['||c==='{')depth++;else if(c===']'||c==='}')if(--depth===0)return text.slice(start,n+1);}
 return null;
}
function parse(document){
 const roots=[],chunks=[],formats=[];let bytes=0,scripts=0,jsonScripts=0,flightChunks=0,flightRows=0,nuxtPayloads=0,parseErrors=0,truncated=false;
 for(const script of [...document.querySelectorAll('script')].slice(0,160)){
  const text=String(script.textContent||'');if(!text.trim())continue;if(bytes+text.length>8000000||text.length>4000000){truncated=true;continue;}bytes+=text.length;scripts++;
  const type=script.getAttribute?.('type')||'',name=script.getAttribute?.('id')||script.id||'';
  if(type==='application/json'||name==='__NEXT_DATA__'||name==='__NUXT_DATA__')try{const value=JSON.parse(text),isNuxt=name==='__NUXT_DATA__'||script.hasAttribute?.('data-nuxt-data')===true;if(formats.length<8)formats.push({id:name.slice(0,80),type:type.slice(0,60),array:Array.isArray(value),firstTag:Array.isArray(value)&&Array.isArray(value[0])&&typeof value[0][0]==='string'?value[0][0].slice(0,60):null});roots.push(isNuxt?nuxt(value):value);jsonScripts++;if(isNuxt)nuxtPayloads++;}catch{parseErrors++;}
  const pattern=/(?:self|window|globalThis)\.__next_f\.push\(\s*(\[)/g;let match;
  while((match=pattern.exec(text))&&flightChunks<500){const raw=jsonArgument(text,pattern.lastIndex-1);if(!raw){parseErrors++;break;}pattern.lastIndex=pattern.lastIndex-1+raw.length;
   try{const chunk=JSON.parse(raw);if(chunk[0]===1&&typeof chunk[1]==='string'){chunks.push(chunk[1]);flightChunks++;}}catch{parseErrors++;}
  }
 }
 const stream=chunks.join('');for(const line of stream.split('\n').slice(0,10000)){
  const match=line.match(/^[0-9a-f]+:(?:[A-Z]+)?([\[{].*)$/i);if(!match)continue;try{roots.push(JSON.parse(match[1]));flightRows++;}catch{parseErrors++;}
 }
 return {roots,diagnostics:{scripts,jsonScripts,flightChunks,flightRows,nuxtPayloads,formats,parseErrors,truncated}};
}
function read(roots,allowedIds){
 const allowed=new Set(allowedIds.map(String)),queue=roots.map(value=>({value,depth:0,wrongYear:false})),seen=new Set(),records=new Map(),targetShapes=[],identityFields=new Set();let visited=0,rejectedYear=0;
 while(visited<queue.length&&visited<40000){const {value,depth,wrongYear}=queue[visited++];if(!value||typeof value!=='object'||seen.has(value)||depth>24)continue;seen.add(value);
  const year=value.game??value.year,invalidYear=wrongYear||(year!=null&&/^\d{2,4}$/.test(String(year))&&!['27','2027'].includes(String(year)));
  const providerId=id(value.providerId)||id(value.futbinId)||id(value.futbin_id)||id(value.ID)||id(value.id)||(value.provider==='futbin'?id(value.playerId):null);
  if(providerId&&allowed.has(providerId)){
   const keys=Object.keys(value);if(targetShapes.length<4)targetShapes.push({providerId,keys:keys.slice(0,45),wrongYear:invalidYear});
   for(const key of [...resourceKeys,'eaId','ea_id','assetId','asset_id'])if(value[key]!=null)identityFields.add(key);
   const resources=[...new Set(resourceKeys.map(key=>id(value[key])).filter(Boolean))];
   if(invalidYear)rejectedYear++;
   else for(const resourceId of resources){const rating=value.rating??value.overallRating??value.overall??value.ratingSquare?.rating;records.set(providerId+':'+resourceId,{providerId,resourceId,rating:Number.isInteger(rating)&&rating>0&&rating<100?rating:null,name:typeof value.name==='string'?value.name.slice(0,120):null});}
  }
  const entries=Array.isArray(value)?value.slice(0,3000):Object.values(value).slice(0,160);
  for(const child of entries)if(child&&typeof child==='object'&&queue.length<45000)queue.push({value:child,depth:depth+1,wrongYear:invalidYear});
 }
 return {records:[...records.values()],diagnostics:{visited,rejectedYear,targetShapes,identityFields:[...identityFields],truncated:visited<queue.length}};
}
const api={parse,read,nuxt};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCFutbinData=api;
})();
