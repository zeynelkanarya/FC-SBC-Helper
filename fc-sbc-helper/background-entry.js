
// Keep the binding across service worker restarts, but never reuse it for a new document.
const accountURL='https://www.ea.com/ea-sports-fc/ultimate-team/web-app/';
const accountLocks=new Map();
async function accountScope(sender,bind=false){
 const own=sender.tab?.url?.startsWith(accountURL);
 let tab=sender.tab;
 if(!own){
  if(sender.url!==chrome.runtime.getURL('popup.html')&&!/^https:\/\/(?:www\.)?futbin\.com\//.test(sender.url||''))return null;
  const [active]=await chrome.tabs.query({active:true,currentWindow:true});
  if(active?.url?.startsWith(accountURL))tab=active;
  else{
   const tabs=await chrome.tabs.query({url:accountURL+'*'});
   if(tabs.length!==1)return null;
   tab=tabs[0];
  }
 }
 if(!tab||sender.frameId>0)return null;
 const key='profile:'+tab.id;
 const previous=accountLocks.get(key)||Promise.resolve();
 const current=previous.catch(()=>{}).then(async()=>{
  const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:()=>{
   const p=(typeof services!=="undefined"?services:globalThis.services)?.User?.getUser?.()?.selectedPersona;
   const id=typeof p==='object'?p?.id??p?.personaId:p;
   return /^[1-9]\d*$/.test(String(id))?String(id):null;
  }});
  if(!frame?.result||!frame.documentId||own&&frame.documentId!==sender.documentId)return null;
  const scope='ea27:'+frame.result+':';
  const saved=(await chrome.storage.session.get(key))[key];
  if(saved?.documentId===frame.documentId)return saved.scope===scope?scope:bind&&own?'changed':null;
  if(!own||!bind)return null;
  await chrome.storage.session.set({[key]:{scope,documentId:frame.documentId}});
  return scope;
 });
 accountLocks.set(key,current);
 try{return await current;}finally{if(accountLocks.get(key)===current)accountLocks.delete(key);}
}
globalThis.fcAccountScope=accountScope;
chrome.tabs.onRemoved?.addListener(id=>chrome.storage.session.remove('profile:'+id));
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message?.type!=='fc-sbc-account')return false;
 accountScope(sender,true).then(reply,()=>reply(null));return true;
});
importScripts('release-check.js');
importScripts('provider-challenge-links.js','automatic-provider.js','futbin-prices.js','background.js');
