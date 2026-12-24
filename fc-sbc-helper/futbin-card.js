/* Read explicit player-page metadata. Portrait filenames are not identity proof. */
(()=>{
const data=globalThis.FCSBCFutbinData||(typeof require==='function'?require('./futbin-data.js'):null);
const id=v=>typeof v==='string'&&/^[1-9]\d*$/.test(v)?v:Number.isSafeInteger(v)&&v>0?String(v):null;
function pageId(url){try{const u=new URL(url);const m=u.pathname.match(/^\/27\/player\/(\d+)(?:\/|$)/);return u.protocol==='https:'&&['www.futbin.com','futbin.com'].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&m?id(m[1]):null;}catch{return null;}}
function read(document,url,expectedId){
 if(pageId(url)!==String(expectedId))return {status:'wrong-player-page'};
 if(/just a moment|verify you are human|enable javascript and cookies/i.test((document.title||'')+' '+(document.body?.textContent||'').slice(0,1000)))return {status:'access-check'};
 const nodes=[...document.querySelectorAll('#page-info,#player-info,[data-futbin-id][data-player-resource],[data-id][data-player-resource],[data-player-id][data-ea-resource-id]')],resources=new Set();let mismatches=0;
 for(const node of nodes){
  const declared=node.getAttribute('data-id')||node.getAttribute('data-futbin-id')||node.getAttribute('data-player-id'),year=node.getAttribute('data-year');
  if((declared&&declared!==String(expectedId))||(year&&year!=='27')){mismatches++;continue;}
  const resource=id(node.getAttribute('data-player-resource'))||id(node.getAttribute('data-resource-id'))||id(node.getAttribute('data-ea-resource-id'));if(resource)resources.add(resource);
 }
 const parsed=data?.parse(document),structured=parsed?data.read(parsed.roots,[String(expectedId)]):null;
 for(const record of structured?.records||[])resources.add(record.resourceId);
 const diagnostics={resourceNodeCount:document.querySelectorAll('[data-player-resource],[data-resource-id],[data-ea-resource-id],[data-player-resource-id]').length,metadataNodes:nodes.length,mismatches,attributeNames:nodes.slice(0,3).map(node=>[...node.attributes||[]].map(a=>a.name).filter(n=>/^data-/.test(n)).slice(0,20)),structured:parsed?{...parsed.diagnostics,...structured.diagnostics}:null};
 const main=document.querySelector('#Player-card,#player-card,.playercard-wrapper'),ratingNodes=main?[...main.querySelectorAll('.playercard-rating,.card-rating,.rating,[data-rating],[class*="rating"]')]:[],raw=ratingNodes.map(n=>n.getAttribute('data-rating')||n.textContent.trim()).find(t=>/^\d{1,2}$/.test(t||''));
 if(resources.size!==1){
  const hints=globalThis.FCSBCIdentityHint||(typeof require==='function'?require('./identity-hint.js'):null),result=main&&hints?.fromNode(main,raw?Number(raw):null);
  diagnostics.identityHint=result?.diagnostics||null;
  if(!resources.size&&!mismatches&&result?.hint)return {status:'identity-hint-found',card:{providerId:String(expectedId),resourceId:null,rating:Number(raw),identityHint:result.hint},diagnostics};
  return {status:resources.size?'identity-conflict':'identity-unavailable',diagnostics};
 }
 const record=structured?.records.find(r=>r.resourceId===[...resources][0]),name=main?.querySelector('.playercard-name,.player-name,.name')?.textContent.trim()||record?.name||null;
 return {status:'identity-found',card:{providerId:String(expectedId),resourceId:[...resources][0],name,rating:raw?Number(raw):record?.rating??null,sourceUrl:url,identityEvidence:record?'player-page-explicit-json':'player-page-resource-attribute'},diagnostics};
}
async function resolve(requests,{fetcher=globalThis.fetch,parse=text=>new DOMParser().parseFromString(text,'text/html'),timeoutMs=7000,origin=globalThis.location?.origin||'https://www.futbin.com'}={}){
 if(!['https://www.futbin.com','https://futbin.com'].includes(origin))throw Error('Invalid provider origin');
 const results=new Array(requests.length);let cursor=0,blocked=false;
 async function worker(){while(cursor<requests.length){const index=cursor++,request=requests[index],providerId=id(request.providerId);if(!providerId){results[index]={providerId:null,status:'invalid-provider-id'};continue;}if(blocked){results[index]={providerId,status:'skipped-access-check'};continue;}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs),url=origin+'/27/player/'+providerId+'/player';
  try{const response=await fetcher(url,{credentials:'same-origin',signal:controller.signal});if([403,429].includes(response.status)){blocked=true;results[index]={providerId,status:response.status===429?'rate-limited':'access-check'};continue;}if(!response.ok){results[index]={providerId,status:'http-error',httpStatus:response.status};continue;}
   const text=await response.text();if(text.length>4000000){results[index]={providerId,status:'page-too-large'};continue;}
   const result=read(parse(text),response.url||url,providerId);if(result.status==='access-check')blocked=true;results[index]={providerId,...result};
  }catch(error){results[index]={providerId,status:error.name==='AbortError'?'metadata-timeout':'metadata-error'};}finally{clearTimeout(timer);}
 }}
 await Promise.all([worker(),worker()]);return results;
}
const api={pageId,read,resolve};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCFutbinCard=api;
})();
