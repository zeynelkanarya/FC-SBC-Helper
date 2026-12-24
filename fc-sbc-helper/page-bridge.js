/* MAIN world, installed before app startup. Observes existing GET /club responses only. */
(()=>{
 if(globalThis.__FCSBCPageBridge)return;globalThis.__FCSBCPageBridge=true;
 const core=globalThis.FCSBCBridgeCore,pages=[];let sequence=0;
 const diagnostics={version:'0.26.11',loaded:true,requests:0,clubRequests:0,parsedPages:0,parseFailures:0,detectedGames:[],paths:[],clubMethods:[],modelSources:[],publishedPages:0,publishFailures:0};
 const sendDiagnostics=()=>window.postMessage({channel:'fc-sbc-club-v1',type:'diagnostics',diagnostics},location.origin);
 function observeURL(method,value){try{
  const u=new URL(String(value),location.href);if(u.protocol!=='https:'||!(u.hostname==='ea.com'||u.hostname.endsWith('.ea.com')))return;
  const match=u.pathname.match(/^\/ut\/game\/fc(\d+)\/([a-z-]+)\/?$/i);if(!match)return;
  diagnostics.requests++;const game=Number(match[1]);if(!diagnostics.detectedGames.includes(game))diagnostics.detectedGames.push(game);
  const safePath='/ut/game/fc'+game+'/'+match[2];if(!diagnostics.paths.includes(safePath)){diagnostics.paths.push(safePath);diagnostics.paths=diagnostics.paths.slice(-15);}
  if(match[2].toLowerCase()==='club'){diagnostics.clubRequests++;const verb=String(method).toUpperCase();if(['GET','POST','PUT','DELETE','OPTIONS'].includes(verb)&&!diagnostics.clubMethods.includes(verb))diagnostics.clubMethods.push(verb);}
  sendDiagnostics();
 }catch{}}
 function readModel(requestId){const batch=[];try{
  const repoRoot=typeof repositories!=='undefined'?repositories:globalThis.repositories;const serviceRoot=typeof services!=='undefined'?services:globalThis.services;
  const sources=[['repositories.Item.club',repoRoot?.Item?.club?.items||repoRoot?.Item?.club],['services.Club.clubDao.clubRepo',serviceRoot?.Club?.clubDao?.clubRepo?.items],['services.Item.itemDao.itemRepo.club',serviceRoot?.Item?.itemDao?.itemRepo?.club?.items||serviceRoot?.Item?.itemDao?.itemRepo?.club]];
  const game=diagnostics.detectedGames.length===1?diagnostics.detectedGames[0]:null;
  const snapshot=globalThis.FCSBCModelReader.snapshot(sources,core,game);diagnostics.modelSources=snapshot.diagnostics;
  for(let start=0;start<snapshot.records.length;start+=500){const records=snapshot.records.slice(start,start+500);const page={id:'model-'+(++sequence),records,capturedAt:new Date().toISOString(),rows:records.length,rejected:0,source:'ea-club-model',game};pages.push(page);batch.push(page);while(pages.length>100)pages.shift();publish(page);}
  sendDiagnostics();
 }catch{diagnostics.modelReadFailed=true;sendDiagnostics();}finally{if(requestId)window.postMessage({channel:'fc-sbc-club-v1',type:'model-result',requestId},location.origin);}return batch;}

 const publish=page=>{try{window.postMessage({channel:'fc-sbc-club-v1',type:'page',page},location.origin);diagnostics.publishedPages++;}catch{diagnostics.publishFailures++;}};
 globalThis.__FCSBCGetClubSnapshot=()=>{const batch=readModel();return JSON.parse(JSON.stringify({available:true,pages:batch.length?batch:pages.slice(-20),diagnostics}));};
 function capture(payload,info){try{
  const page=core.parsePage(payload,info);if(!page){diagnostics.parseFailures++;sendDiagnostics();return;}diagnostics.parsedPages++;page.source='ea-club-response';page.game=27;for(const card of page.records)card.game=27;sendDiagnostics();
  // Optional cached static lookup; never performs a club/market request.
  for(const card of page.records)try{
   const lookup=globalThis.repositories?.Item?.getStaticDataByDefId;
   const repository=globalThis.repositories?.Item;
   const item=typeof lookup==='function'?(lookup.call(repository,Number(card.resourceId))||lookup.call(repository,Number(card.resourceId)%1048576)):null;
   const name=item?.commonName||item?.name||[item?.firstName,item?.lastName].filter(Boolean).join(' ');
   if(typeof name==='string'&&name.trim())card.name=name.trim().slice(0,120);
  }catch{}
  page.id=String(++sequence);pages.push(page);while(pages.length>100)pages.shift();publish(page);
 }catch{}}
 window.addEventListener('message',e=>{if(e.source!==window||e.origin!==location.origin||e.data?.channel!=='fc-sbc-club-v1')return;if(e.data.type==='replay'){for(const page of pages)publish(page);sendDiagnostics();}if(e.data.type==='read-model'&&typeof e.data.requestId==='string'&&e.data.requestId.length<100)readModel(e.data.requestId);});
 const originalOpen=XMLHttpRequest.prototype.open,originalSend=XMLHttpRequest.prototype.send,requests=new WeakMap();
 XMLHttpRequest.prototype.open=function(method,url,...rest){let info=null;try{observeURL(method,url);if(['GET','POST'].includes(String(method).toUpperCase()))info=core.requestInfo(new URL(String(url),location.href).href);}catch{}requests.set(this,info);return Reflect.apply(originalOpen,this,[method,url,...rest]);};
 XMLHttpRequest.prototype.send=function(...args){const info=core.withBody(requests.get(this),args[0]);if(info)this.addEventListener('load',()=>{try{if(this.status<200||this.status>=300)return;const payload=this.responseType==='json'?this.response:(!this.responseType||this.responseType==='text')?JSON.parse(this.responseText):null;capture(payload,info);}catch{diagnostics.parseFailures++;sendDiagnostics();}},{once:true});return Reflect.apply(originalSend,this,args);};
 if(typeof globalThis.fetch==='function'){
  const originalFetch=globalThis.fetch;
  globalThis.fetch=function(input,init){const result=Reflect.apply(originalFetch,this,[input,init]);let info=null;
   try{const method=init?.method||input?.method||'GET';observeURL(method,typeof input==='string'||input instanceof URL?String(input):input.url);if(['GET','POST'].includes(String(method).toUpperCase()))info=core.requestInfo(new URL(typeof input==='string'||input instanceof URL?String(input):input.url,location.href).href);}catch{}
   info=core.withBody(info,init?.body);
   if(info)result.then(r=>{if(r.ok)r.clone().json().then(payload=>capture(payload,info)).catch(()=>{});}).catch(()=>{});
   return result;
  };
 }
 sendDiagnostics();
})();
