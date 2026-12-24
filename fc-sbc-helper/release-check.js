(()=>{
const endpoint='https://api.github.com/repositories/1510500276/releases/latest';
const valid=v=>typeof v==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v);
function newer(a,b){
 if(!valid(a)||!valid(b))return false;
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];
 return false;
}
function create(api,request,now=Date.now){
 let active;
 async function check(force){
  const current=api.runtime.getManifest().version;
  const {releaseCheckById={}}=await api.storage.local.get('releaseCheckById');
  const releaseCheck=releaseCheckById;
  const age=now()-releaseCheck.time;
  let download=releaseCheck.download,latest=releaseCheck.latest,failed=releaseCheck.failed;
  if(force||!(age>=0&&age<(failed?300000:1800000))){
   try{
    const r=await request(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error();
    const data=await r.json(),version=data.tag_name?.replace(/^v/,'');
    if(data.draft||data.prerelease||!valid(version)||!data.assets?.some(a=>a.name==='FC-SBC-Helper.zip'&&a.state==='uploaded'&&a.size>0))throw Error();
    const asset=data.assets.find(a=>a.name==='FC-SBC-Helper.zip');
    const url=asset.browser_download_url;
    if(typeof url!=='string'||!/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+\/releases\/download\/v?\d+\.\d+\.\d+\/FC-SBC-Helper\.zip$/.test(url)||!url.endsWith('/download/'+data.tag_name+'/FC-SBC-Helper.zip'))throw Error();
    download=url;latest=version;failed=false;
   }catch{failed=true;}
   await api.storage.local.set({releaseCheckById:{download:download||null,latest:latest||null,time:now(),failed}});
  }
  const available=!failed&&newer(latest,current);
  return {current,latest,download:available?download:null,available,failed:!!failed};
 }
 return force=>active??=check(force).finally(()=>{active=null;});
}
if(typeof module!=='undefined'){module.exports={create,newer};return;}
const check=create(chrome,(...args)=>fetch(...args));
const managed=chrome.runtime.getManifest?.().permissions?.includes('nativeMessaging');
if(managed){
 let updating=false;
 async function update(){
  if(updating)return;
  updating=true;
  try{
   const tabs=await chrome.tabs.query({url:'https://www.ea.com/ea-sports-fc/ultimate-team/web-app/*'});
   if(tabs.length)return;
   const result=await chrome.runtime.sendNativeMessage('com.fcsbchelper.updater','update');
   if(!valid(result?.version))throw Error();
   await chrome.storage.local.set({windowsUpdateError:false});
   if(newer(result.version,chrome.runtime.getManifest().version))chrome.runtime.reload();
  }catch{await chrome.storage.local.set({windowsUpdateError:true});}
  finally{updating=false;}
 }
 function schedule(){chrome.alarms.create('fc-helper-update',{delayInMinutes:1,periodInMinutes:30});}
 chrome.runtime.onInstalled.addListener(schedule);
 chrome.runtime.onStartup.addListener(schedule);
 chrome.alarms.onAlarm.addListener(a=>{if(a.name==='fc-helper-update')update();});
 chrome.tabs.onRemoved.addListener(()=>chrome.alarms.create('fc-helper-idle',{delayInMinutes:1}));
 chrome.alarms.onAlarm.addListener(a=>{if(a.name==='fc-helper-idle')check(false).then(r=>{if(r.available)update();}).catch(()=>{});});
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='fc-sbc-release'||sender.id!==chrome.runtime.id)return false;
 check(msg.force===true).then(async r=>{if(managed){const saved=await chrome.storage.local.get('windowsUpdateError');r.managed=!saved.windowsUpdateError;if(r.available&&msg.force)chrome.alarms.create('fc-helper-idle',{delayInMinutes:1});}reply(r);},()=>reply({failed:true}));
 return true;
});
})();
