(()=>{
 const wire=globalThis.FCSBCWire;
 const pages=new Map(),listeners=new Set(),diagnosticListeners=new Set(),requests=new Map();let diagnostics={loaded:false},sequence=0;
 const transport={receivedPages:0,rejectedPages:0,rejectedRecords:0,directRequests:0,directSuccesses:0,lastDirectFailure:null,lastPageFailure:null,lastPageError:null,lastDirectError:null};
 function receive(e){
  if(e.source!==window||e.origin!==location.origin||e.data?.channel!=='fc-sbc-club-v1')return;
  if(e.data.type==='model-result'){const request=requests.get(e.data.requestId);if(request){clearTimeout(request.timer);requests.delete(e.data.requestId);request.resolve();}return;}
  if(e.data.type==='diagnostics'){
   const input=e.data.diagnostics;if(!input||input.loaded!==true)return;
   diagnostics={loaded:true,version:typeof input.version==='string'?input.version.slice(0,20):null};
   for(const key of ['requests','clubRequests','parsedPages','parseFailures','publishedPages','publishFailures'])diagnostics[key]=Number.isSafeInteger(input[key])&&input[key]>=0?input[key]:0;
   diagnostics.detectedGames=Array.isArray(input.detectedGames)?input.detectedGames.filter(Number.isSafeInteger).slice(0,10):[];
   diagnostics.paths=Array.isArray(input.paths)?input.paths.filter(v=>typeof v==='string'&&/^\/ut\/game\/fc\d+\/[a-z-]+$/i.test(v)).slice(0,15):[];
   diagnostics.clubMethods=Array.isArray(input.clubMethods)?input.clubMethods.filter(v=>['GET','POST','PUT','DELETE','OPTIONS'].includes(v)).slice(0,5):[];
   diagnostics.modelSources=Array.isArray(input.modelSources)?input.modelSources.slice(0,5).map(s=>({source:String(s.source||'').slice(0,80),present:s.present===true,containerType:String(s.containerType||'').slice(0,30),keys:Array.isArray(s.keys)?s.keys.map(k=>String(k).slice(0,60)).slice(0,15):[],items:Number.isSafeInteger(s.items)?s.items:0,accepted:Number.isSafeInteger(s.accepted)?s.accepted:0,error:s.error?'read-failed':null,collectionShape:s.collectionShape?{type:String(s.collectionShape.type||'').slice(0,20),keys:Array.isArray(s.collectionShape.keys)?s.collectionShape.keys.map(k=>String(k).slice(0,60)).slice(0,15):[]}:null,itemShapes:Array.isArray(s.itemShapes)?s.itemShapes.slice(0,2).map(i=>({keys:Array.isArray(i.keys)?i.keys.map(k=>String(k).slice(0,60)).slice(0,35):[],staticKeys:Array.isArray(i.staticKeys)?i.staticKeys.map(k=>String(k).slice(0,60)).slice(0,25):[],idType:String(i.idType).slice(0,15),resourceIdType:String(i.resourceIdType).slice(0,15),definitionIdType:String(i.definitionIdType).slice(0,15),ratingType:String(i.ratingType).slice(0,15),itemType:typeof i.itemType==='string'?i.itemType.slice(0,30):null,loanType:String(i.loanType||'').slice(0,15),loanValue:Number.isSafeInteger(i.loanValue)?i.loanValue:null})):[]})):[];
   for(const fn of diagnosticListeners)fn(diagnostics);return;
  }
  if(e.data.type!=='page')return;
  transport.receivedPages++;
  const input=e.data.page;if(!input||typeof input.id!=='string'||!Array.isArray(input.records)||input.records.length>500||typeof input.capturedAt!=='string'||!Number.isFinite(Date.parse(input.capturedAt))){transport.rejectedPages++;transport.lastPageFailure='invalid-page-shape';return;}
  const source=input.source==='ea-club-model'?'ea-club-model':'ea-club-response',game=Number.isInteger(input.game)?input.game:null;
  const records=input.records.map(c=>{const clean=wire.read(c,{source,game,capturedAt:input.capturedAt});if(!clean)transport.rejectedRecords++;return clean;}).filter(Boolean);
  const page={id:input.id,source,game,records,capturedAt:input.capturedAt,start:Number.isSafeInteger(input.start)?input.start:null,count:Number.isSafeInteger(input.count)?input.count:null,rows:Number.isSafeInteger(input.rows)?input.rows:records.length,rejected:Number.isSafeInteger(input.rejected)?input.rejected:0};
  pages.set(page.id,page);while(pages.size>100)pages.delete(pages.keys().next().value);for(const fn of listeners)try{fn(page);}catch{transport.lastPageFailure='subscriber-failed';}
 }
 window.addEventListener('message',e=>{try{receive(e);}catch(error){transport.rejectedPages++;transport.lastPageFailure='page-handler-failed';transport.lastPageError={name:String(error.name||'Error').slice(0,50),message:String(error.message||'').slice(0,200)};}});
 globalThis.FCSBCBridge={pages:()=>[...pages.values()],diagnostics:()=>structuredClone({...diagnostics,transport}),subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);},subscribeDiagnostics:fn=>{diagnosticListeners.add(fn);return ()=>diagnosticListeners.delete(fn);},replay:()=>window.postMessage({channel:'fc-sbc-club-v1',type:'replay'},location.origin),readModel:async()=>{
  let stage='runtime-request';
  try{
   if(typeof chrome!=='undefined'&&chrome.runtime?.sendMessage){
    transport.directRequests++;const result=await chrome.runtime.sendMessage({type:'fc-sbc-read-club'});
    stage='direct-validation';
    if(result?.available===true&&Array.isArray(result.pages)&&result.pages.length<=100){
     if(result.diagnostics)receive({source:window,origin:location.origin,data:{channel:'fc-sbc-club-v1',type:'diagnostics',diagnostics:result.diagnostics}});
     for(const page of result.pages)receive({source:window,origin:location.origin,data:{channel:'fc-sbc-club-v1',type:'page',page}});
     transport.directSuccesses++;transport.lastDirectFailure=null;return;
    }
    transport.lastDirectFailure=['invalid-tab','bridge-unavailable','snapshot-failed','empty-result','script-failed'].includes(result?.reason)?result.reason:'invalid-result';
   }
  }catch(error){transport.lastDirectFailure=stage==='runtime-request'?'runtime-message-failed':'direct-validation-failed';transport.lastDirectError={name:String(error.name||'Error').slice(0,50),message:String(error.message||'').slice(0,200)};}
  return new Promise(resolve=>{
  const requestId='model-request-'+(++sequence),timer=setTimeout(()=>{requests.delete(requestId);resolve();},2000);requests.set(requestId,{resolve,timer});window.postMessage({channel:'fc-sbc-club-v1',type:'read-model',requestId},location.origin);
 });}};globalThis.FCSBCBridge.replay();
})();
