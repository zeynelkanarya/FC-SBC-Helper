/* FUTBIN public prices, keyed by exact EA definitionId. Never substitutes an EA estimate. */
(()=>{
const id=v=>((typeof v==='string'&&/^[1-9]\d*$/.test(v))||(Number.isSafeInteger(v)&&v>0))&&Number.isSafeInteger(Number(v))?String(v):null;
function amount(value){if(Number.isSafeInteger(value)&&value>0)return value;if(typeof value!=='string')return null;const text=value.trim(),short=text.match(/^(\d+(?:[.,]\d+)?)\s*([km])$/i);let number;if(short)number=Number(short[1].replace(',','.'))*(short[2].toLowerCase()==='k'?1000:1000000);else if(/^\d+$/.test(text)||/^\d{1,3}(?:,\d{3})+$/.test(text)||/^\d{1,3}(?:\.\d{3})+$/.test(text))number=Number(text.replace(/[,.]/g,''));return Number.isSafeInteger(number)&&number>0?number:null;}
function updated(value,now){if(typeof value!=='string')return null;const relative=value.match(/^(\d+)\s*(sec(?:ond)?s?|min(?:ute)?s?|hours?|days?)\s+ago$/i);if(relative){const unit=relative[2].toLowerCase(),factor=unit.startsWith('sec')?1000:unit.startsWith('min')?60000:unit.startsWith('hour')?3600000:86400000;return new Date(now-Number(relative[1])*factor).toISOString();}if(/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value)))return new Date(value).toISOString();return null;}
function parse(payload,ids,platform,now=Date.now()){
 const root=payload?.data&&typeof payload.data==='object'?payload.data:payload;
 return ids.map(resourceId=>{const entry=root?.[resourceId],priceObject=platform==='pc'?entry?.prices?.pc:entry?.prices?.ps||entry?.prices?.console,price=amount(priceObject?.LCPrice??priceObject?.buyNow),sourceUpdatedAt=updated(priceObject?.updated,now);return {resourceId,platform,provider:'futbin',price,status:price?(sourceUpdatedAt&&now-Date.parse(sourceUpdatedAt)>15*60000?'stale':'priced'):'price-unavailable',fetchedAt:new Date(now).toISOString(),sourceUpdatedAt,providerUpdatedText:typeof priceObject?.updated==='string'?priceObject.updated.slice(0,80):null};});
}
function create({fetcher=globalThis.fetch,now=()=>Date.now(),pause=ms=>new Promise(r=>setTimeout(r,ms)),storage=null,ttl=60000}={}){
 const cache=new Map();let blockedUntil=0,blockReason=null,lastRequest=0,queue=Promise.resolve(),ready=null;
 async function initialize(){if(!ready)ready=(async()=>{if(!storage)return;try{const data=await storage.get(['futbinPriceCacheV1','futbinPriceBlockV1']);for(const quote of data.futbinPriceCacheV1||[])if(id(quote.resourceId)&&['pc','console'].includes(quote.platform)&&amount(quote.price)&&Number.isFinite(Date.parse(quote.fetchedAt))&&now()-Date.parse(quote.fetchedAt)<3600000&&Date.parse(quote.fetchedAt)<=now()+60000)cache.set(quote.platform+':'+quote.resourceId,quote);const block=data.futbinPriceBlockV1;if(Number.isFinite(block?.until)&&block.until>now()&&block.until<=now()+3600000){blockedUntil=block.until;blockReason=block.reason;}}catch{}})();return ready;}
 async function save(){if(!storage)return;try{await storage.set({futbinPriceCacheV1:[...cache.values()].slice(-500),futbinPriceBlockV1:{until:blockedUntil,reason:blockReason}});}catch{}}
 function get(ids,platform){
  if(!Array.isArray(ids)||!ids.length||ids.length>30||ids.some(v=>!id(v))||!['pc','console'].includes(platform))return Promise.resolve({status:'invalid-price-request',quotes:[]});ids=[...new Set(ids.map(String))];
  const task=queue.then(async()=>{await initialize();const time=now(),missing=ids.filter(resourceId=>{const q=cache.get(platform+':'+resourceId);return !q||time-Date.parse(q.fetchedAt)>=ttl;});let status='prices-ready';
   if(missing.length&&blockedUntil>time)status=blockReason||'access-check';
   else if(missing.length){
    const wait=1200-(time-lastRequest);if(wait>0)await pause(wait);const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
     lastRequest=now();const url='https://www.futbin.com/27/playerPrices?player=&rids='+missing.join(','),response=await fetcher(url,{credentials:'include',signal:controller.signal});
     if(response.status===403||response.status===429){status=response.status===429?'rate-limited':'access-check';blockReason=status;blockedUntil=now()+5*60000;}
     else if(!response.ok)status='price-http-error';
     else {const text=await response.text();if(text.length>2000000)status='price-response-too-large';else if(/^\s*</.test(text))status=/just a moment|verify you are human|enable javascript and cookies/i.test(text)?'access-check':'price-response-invalid';else {let payload;try{payload=JSON.parse(text);}catch{status='price-response-invalid';}if(payload&&typeof payload==='object'&&!Array.isArray(payload)){for(const quote of parse(payload,missing,platform,now()))cache.set(platform+':'+quote.resourceId,quote);}else if(status==='prices-ready')status='price-response-invalid';}if(status==='access-check'){blockReason=status;blockedUntil=now()+5*60000;}}
    }catch(error){status=error.name==='AbortError'?'price-timeout':'price-network-error';}finally{clearTimeout(timer);}await save();
   }
   const quotes=ids.map(resourceId=>{const q=cache.get(platform+':'+resourceId);if(q)return {...q,status:q.price&&now()-Date.parse(q.fetchedAt)>=ttl?'stale':q.status};return {resourceId,platform,provider:'futbin',price:null,status:status==='prices-ready'?'price-unavailable':status};});
   return {status,quotes,retryAfter:blockedUntil>now()?blockedUntil:null};
  });queue=task.catch(()=>{});return task;
 }
 return {get,status:async()=>{await initialize();return {cachedQuotes:cache.size,blockedUntil:blockedUntil>now()?blockedUntil:null,blockReason:blockedUntil>now()?blockReason:null};}};
}
const api={amount,parse,create};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCFutbinPrices=api;
})();
