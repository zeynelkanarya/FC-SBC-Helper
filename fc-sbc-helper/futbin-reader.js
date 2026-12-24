/* Reads only a recognized squad pitch in an already-open public FUTBIN page. */
(()=>{
function collect(document,url,options={}){
 const provider=globalThis.FCSBCProvider,link=provider.solutionURL(url);
 const hydration=globalThis.FCSBCFutbinData?.parse(document);if(hydration)options={...options,embeddedRoots:hydration.roots,hydrationDiagnostics:hydration.diagnostics};
 if(options.expectedPlayers){
  const roots=[...options.embeddedRoots||[]];if(!hydration)for(const script of [...document.querySelectorAll('script[type="application/json"],script#__NEXT_DATA__')].slice(0,8)){const text=script.textContent||'';if(text.length<2000000)try{roots.push(JSON.parse(text));}catch{}}
  const state=options.stateSolution||globalThis.FCSBCFutbinState?.squad?.(roots,link.url,options.expectedPlayers);
  if(state&&state.sourceUrl===link.url&&state.slots?.length===options.expectedPlayers)try{return {status:'captured',solution:provider.normalize(state),diagnostics:{method:'explicit-squad-state',layoutStatus:state.layoutStatus||'not-evaluated',explicitIdentityCount:state.slots.filter(s=>s.resourceId).length,identityHintCount:state.slots.filter(s=>s.identityHint).length,structured:hydration?.diagnostics||null}};}catch{}
 }
 const roots=[...document.querySelectorAll('[data-squad-pitch],#squad_container,#squadContainer,.squad-builder-pitch,.squad-pitch,#pitch')].filter(e=>e.getClientRects().length);
 const root=roots.find(e=>roots.every(other=>other===e||e.contains(other)))||null;
 if(!root&&options.expectedPlayers)return structural(document,url,options);
 if(!root)return {status:'pitch-not-found',sourceUrl:link.url,diagnostics:{rootCount:roots.length,playerLinks:document.querySelectorAll('a[href*="/27/player/"]').length,note:'Çözüm alanı tanınmadı; sayfa bütünü oyuncu listesi olarak kullanılmadı.'}};
 const nodes=[...root.querySelectorAll('[data-slot],[data-position-index],.squad-player,.squadPlayer')].filter(e=>e.getClientRects().length);
 const candidates=nodes.filter(e=>!nodes.some(other=>other!==e&&other.contains(e)));
 const slots=[],issues=[];
 for(const node of candidates){
  const anchors=[...node.querySelectorAll('a[href*="/27/player/"]')].map(a=>provider.cardURL(a.href||a.getAttribute('href'))).filter(Boolean),ids=[...new Set(anchors)];
  const slotText=node.getAttribute('data-slot')??node.getAttribute('data-position-index');
  if(!/^\d+$/.test(slotText||'')||Number(slotText)>10||ids.length!==1){issues.push('slot-or-provider-id-unavailable');continue;}
  const resource=node.getAttribute('data-ea-resource-id')||node.getAttribute('data-resource-id')||node.querySelector('[data-ea-resource-id]')?.getAttribute('data-ea-resource-id')||null;
  const rating=node.querySelector('.rating,.player-rating')?.textContent.trim();
  slots.push({slot:Number(slotText),providerId:ids[0],resourceId:resource,name:node.querySelector('.name,.player-name')?.textContent.trim()||null,rating:/^\d{1,2}$/.test(rating||'')?Number(rating):null,position:node.querySelector('.position')?.textContent.trim()||null});
 }
 if(issues.length||!slots.length){if(options.expectedPlayers)return structural(document,url,options);return {status:'partial-slots',sourceUrl:link.url,diagnostics:{rootCount:roots.length,slotNodes:candidates.length,readSlots:slots.length,issues,sampleNodes:candidates.slice(0,3).map(n=>({tag:n.tagName,classes:String(n.className||''),attributes:[...n.attributes||[]].map(a=>a.name).filter(name=>/^data-|^class$|^id$/.test(name)).slice(0,20)})),note:'Kısmi çözüm kaydedilmedi.'}};}
 try{return {status:'captured',solution:provider.normalize({provider:'futbin',game:27,sourceUrl:link.url,name:document.querySelector('h1')?.textContent.trim(),slots,capturedAt:new Date().toISOString()}),diagnostics:{rootCount:roots.length,slotNodes:candidates.length}};}catch(e){return {status:'invalid-solution',sourceUrl:link.url,diagnostics:{message:e.message}};}
}
function structural(document,url,{expectedPlayers,stateCards=[],embeddedRoots=[],hydrationDiagnostics=null}){
 const provider=globalThis.FCSBCProvider,link=provider.solutionURL(url),groups=new Map();
 for(const anchor of document.querySelectorAll('a[href]')){const id=provider.cardURL(anchor.href||anchor.getAttribute('href'));if(id){if(!groups.has(id))groups.set(id,[]);groups.get(id).push(anchor);}}
 if(!Number.isInteger(expectedPlayers)||groups.size!==expectedPlayers){
  const text=String(document.body?.textContent||'').slice(0,6000),fields=[...document.querySelectorAll('.field,[class*="field-structure"],[data-squad-pitch],#pitch')];
  return {status:'player-count-mismatch',sourceUrl:link.url,diagnostics:{expectedPlayers,uniquePlayerLinks:groups.size,structured:hydrationDiagnostics,page:{title:String(document.title||'').slice(0,160),readyState:document.readyState||null,anchorCount:document.querySelectorAll('a[href]').length,playerPathLinks:document.querySelectorAll('a[href*="/player/"]').length,fieldCount:fields.length,fieldClasses:fields.slice(0,3).map(f=>String(f.className||'').slice(0,160)),jsonScriptCount:document.querySelectorAll('script[type="application/json"],script#__NEXT_DATA__').length,bodyLength:document.body?.textContent?.length||0,notFound:/page not found|squad not found|404 not found/i.test(text),consentVisible:!!document.querySelector('#onetrust-banner-sdk,#qc-cmp2-container'),accessFrame:!!document.querySelector('iframe[src*="challenges.cloudflare.com"]')},note:groups.size?'Beklenen oyuncu adedi uyuşmadı.':'Çözüm kartları sayfada bulunamadı; yükleme, erişim ve sayfa tanısı page alanında.'}};
 }
 const anchors=[...groups.values()].map(list=>list[0]);let common=anchors[0]?.parentElement;
 while(common&&!anchors.every(a=>common.contains(a)))common=common.parentElement;
 if(!common||['BODY','HTML'].includes(common.tagName))return {status:'unscoped-player-links',sourceUrl:link.url,diagnostics:{uniquePlayerLinks:groups.size}};
 const jsonRoots=[...embeddedRoots];if(!hydrationDiagnostics)for(const script of [...document.querySelectorAll('script[type="application/json"],script#__NEXT_DATA__')].slice(0,8)){const text=script.textContent||'';if(text.length<2000000)try{jsonRoots.push(JSON.parse(text));}catch{}}
 const structured=globalThis.FCSBCFutbinData?.read(jsonRoots,[...groups.keys()]),embedded=structured?.records||globalThis.FCSBCFutbinState?.read(jsonRoots,[...groups.keys()])||[],metadata=[...stateCards,...embedded],slots=[];
 for(const [providerId,list]of groups){
  const anchor=list[0];let node=anchor.parentElement,best=node;
  while(node&&node!==common){const ids=new Set([...node.querySelectorAll('a[href]')].map(a=>provider.cardURL(a.href||a.getAttribute('href'))).filter(Boolean));if(ids.size>1)break;best=node;node=node.parentElement;}
  const explicit=anchor.getAttribute('data-player-resource')||anchor.getAttribute('data-ea-resource-id')||anchor.getAttribute('data-resource-id')||best?.getAttribute('data-player-resource')||best?.getAttribute('data-ea-resource-id')||best?.getAttribute('data-resource-id')||best?.querySelector('[data-ea-resource-id]')?.getAttribute('data-ea-resource-id')||best?.querySelector('[data-resource-id]')?.getAttribute('data-resource-id')||null;
  const matches=metadata.filter(c=>c.providerId===providerId),resources=[...new Set([explicit,...matches.map(c=>c.resourceId)].filter(Boolean))];
  const ratingNodes=[...anchor.querySelectorAll?.('.playercard-rating,.card-rating,.rating,[data-rating],[class*="rating"]')||[]],rawRating=ratingNodes.map(n=>n.getAttribute?.('data-rating')||n.textContent.trim()).find(t=>/^\d{1,2}$/.test(t||''));
  const prefix=anchor.textContent.trim().match(/^(\d{2})(?=(?:GK|CB|LB|RB|LWB|RWB|CDM|CM|CAM|CF|ST|LW|RW|LM|RM))/),rating=rawRating?Number(rawRating):matches[0]?.rating??(prefix?Number(prefix[1]):null);
  let slugName=null;try{const slug=new URL(anchor.href||anchor.getAttribute('href'),'https://www.futbin.com').pathname.split('/').slice(4).join('/');if(slug&&slug!=='player')slugName=decodeURIComponent(slug).replace(/-/g,' ').slice(0,120);}catch{}
  const cleanName=anchor.querySelector('.playercard-name,.player-name,.name')?.textContent.trim()||best?.querySelector('.playercard-name,.player-name,.name')?.textContent.trim()||matches[0]?.name||slugName;
  const identityHint=globalThis.FCSBCIdentityHint?.fromNode(anchor,rating)?.hint||globalThis.FCSBCIdentityHint?.fromNode(best,rating)?.hint||null;
  slots.push({slot:slots.length,providerId,resourceId:resources.length===1?resources[0]:null,identityConflict:resources.length>1,rating,name:cleanName||null,position:null,identityHint});
 }
 try{return {status:'captured',solution:provider.normalize({provider:'futbin',game:27,sourceUrl:link.url,name:document.querySelector('h1')?.textContent.trim(),slots,capturedAt:new Date().toISOString()}),diagnostics:{method:'structural-player-list',layoutStatus:'unverified-dom-order',commonTag:common.tagName,commonClasses:String(common.className||''),uniquePlayerLinks:groups.size,explicitIdentityCount:slots.filter(s=>s.resourceId).length,identityHintCount:slots.filter(s=>s.identityHint).length,structured:hydrationDiagnostics?{...hydrationDiagnostics,...structured?.diagnostics}:null}};}catch(e){return {status:'invalid-solution',diagnostics:{message:e.message}};}
}
 globalThis.FCSBCFutbinReader={collect};
})();
