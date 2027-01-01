/* Compact entry point, sharing the existing execution controls and cancellation state. */
(()=>{
const host=document.getElementById('fc-sbc-helper-panel'),root=host?.shadowRoot,section=root?.querySelector('section');if(!section)return;
const run=root.querySelector('#eaRun'),quote=root.querySelector('#eaQuote'),status=root.querySelector('#eaStatus');if(!run||!quote)return;
const shell=document.createElement('details');shell.id='helperShell';const summary=document.createElement('summary');summary.textContent='FC SBC Helper · Aç';shell.append(summary);section.querySelector('h3')?.remove();for(const node of [...section.childNodes])shell.append(node);section.append(shell);
const tabs=document.createElement('div'),mainTab=document.createElement('button'),devTab=document.createElement('button'),mainPane=document.createElement('div'),devPane=document.createElement('div');mainTab.id='helperMainTab';mainTab.textContent='KKG';devTab.textContent='Ayrıntılar';tabs.setAttribute('role','tablist');for(const b of [mainTab,devTab]){b.type='button';b.setAttribute('role','tab');tabs.append(b);}mainPane.id='helperMainPane';devPane.id='helperDevPane';mainPane.setAttribute('role','tabpanel');devPane.setAttribute('role','tabpanel');
for(const node of [...shell.childNodes])if(node!==summary)mainPane.append(node);shell.append(tabs,mainPane,devPane);
const settingsTab=document.createElement('button'),settingsPane=document.createElement('div');
settingsTab.textContent='Ayarlar';settingsTab.type='button';settingsTab.setAttribute('role','tab');
tabs.insertBefore(settingsTab,devTab);settingsPane.id='helperSettingsPane';settingsPane.setAttribute('role','tabpanel');shell.append(settingsPane);
function selectTab(active){
 for(const [name,tab,pane] of [['main',mainTab,mainPane],['settings',settingsTab,settingsPane],['details',devTab,devPane]]){
  pane.hidden=name!==active;tab.setAttribute('aria-selected',String(name===active));
 }
}
mainTab.onclick=()=>selectTab('main');settingsTab.onclick=()=>selectTab('settings');devTab.onclick=()=>selectTab('details');selectTab('main');
const preferences=root.querySelector('#cpRating')?.closest('details');
if(preferences){preferences.open=false;settingsPane.append(preferences);}
for(const selector of ['#scan','#providerOpen']){const control=root.querySelector(selector),details=control?.closest('details');if(details){details.open=false;devPane.append(details);}}
const technical=root.querySelector('#eaInspect')?.closest('details');if(technical){const row=run.parentElement;for(const id of ['#eaQuote']){const button=root.querySelector(id);if(button)row.append(button);}technical.open=false;devPane.append(technical);}
const execution=run.closest('details'),scorePanel=root.querySelector('#eaScorePreview')?.closest('details');if(execution){const intro=[...execution.children].find(n=>n.tagName==='P');if(intro&&intro.textContent.includes('Görevi aç'))intro.remove();const sourceLink=execution.querySelector('a[href*="futbin"]');if(sourceLink)devPane.append(sourceLink.closest('p'));}

const style=document.createElement('style');style.textContent='[hidden]{display:none!important}section{width:310px}#helperShell>summary{font-weight:700;list-style:none;padding:4px 0;cursor:pointer}#helperShell[open]>summary{margin-bottom:12px}input[type=checkbox]{width:auto;margin-right:7px}details:not(#helperShell)>summary{color:#b9dad8}';root.append(style);
// Keep the panel attached to the closest edges as its contents grow or collapse.
{
 const storage=globalThis.FCSBCAccountStorage,key='helperPositionV1';
 let anchor=null,drag=null,suppressClick=false;
 summary.title='Taşımak için sürükle, açıp kapatmak için tıkla';
 style.textContent+='#helperShell>summary{cursor:grab;touch-action:none;user-select:none;position:sticky;top:-14px;background:#101b29;z-index:2}#helperShell>summary::before{content:"";display:inline-block;width:10px;height:14px;margin-right:8px;vertical-align:-2px;background:radial-gradient(circle,#77c7c1 1.2px,transparent 1.5px) 0 0/5px 5px}#helperShell>summary[data-moving]{cursor:grabbing}';
 section.style.maxWidth='calc(100vw - 16px)';
 function bounds(){
  return {x:Math.max(0,document.documentElement.clientWidth-host.offsetWidth),y:Math.max(0,document.documentElement.clientHeight-host.offsetHeight)};
 }
 const clamp=(n,max)=>Math.max(0,Math.min(max,n));
 function place(x,y){
  host.style.bottom='auto';host.style.left=x+'px';host.style.top=y+'px';
 }
 function restore(){
  if(drag)return;
  const area=bounds();
  const pos=anchor||{right:false,bottom:true,x:18,y:20};
  place(clamp(pos.right?area.x-pos.x:pos.x,area.x),clamp(pos.bottom?area.y-pos.y:pos.y,area.y));
 }
 summary.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||drag)return;
  suppressClick=false;
  const rect=host.getBoundingClientRect();
  summary.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,moved:false};
 });
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<5)return;
  drag.moved=true;summary.dataset.moving='';
  const area=bounds();
  place(clamp(drag.left+dx,area.x),clamp(drag.top+dy,area.y));
 }
 summary.addEventListener('pointermove',move);
 function finish(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(e.type==='pointerup')move(e);
  const dropped=drag.moved&&e.type==='pointerup';
  drag=null;delete summary.dataset.moving;
  if(dropped){
   suppressClick=true;
   const area=bounds(),rect=host.getBoundingClientRect();
   const right=rect.left>area.x/2,bottom=rect.top>area.y/2;
   anchor={right,bottom,x:Math.max(0,right?area.x-rect.left:rect.left),y:Math.max(0,bottom?area.y-rect.top:rect.top)};
   storage?.set({[key]:anchor}).catch(()=>{});
  }
  restore();
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])summary.addEventListener(event,finish);
 summary.addEventListener('click',e=>{
  if(suppressClick&&e.detail>0){e.preventDefault();e.stopPropagation();}
  suppressClick=false;
 },true);
 window.addEventListener('resize',restore);
 new ResizeObserver(restore).observe(host);
 storage?.get(key).then(saved=>{
  const p=saved[key];
  if(!anchor&&p&&typeof p.right==='boolean'&&typeof p.bottom==='boolean'&&Number.isFinite(p.x)&&Number.isFinite(p.y)){
   anchor=p;restore();
  }
 }).catch(()=>{});
}
const inventory=document.getElementById('fc-sbc-inventory');if(inventory){inventory.style.display='none';const details=document.createElement('details'),title=document.createElement('summary'),toggle=document.createElement('button');title.textContent='Kulüp aktarımı';toggle.textContent='Kulüp aktarım panelini aç';toggle.onclick=()=>{inventory.style.display=inventory.style.display==='none'?'block':'none';const d=inventory.shadowRoot?.querySelector('details');if(d)d.open=true;};details.append(title,toggle);devPane.append(details);}
const controls=document.createElement('div');controls.id='fc-sbc-native-actions';controls.style.cssText='margin:8px 0;display:grid;gap:6px';
const solve=document.createElement('button'),preview=document.createElement('button'),settings=document.createElement('button'),note=document.createElement('p');
solve.textContent='FC Helper · Çöz ve doldur';preview.textContent='Almadan maliyeti hesapla';settings.textContent='Ayarlar ▾';
for(const button of [solve,preview,settings]){button.type='button';button.style.cssText='width:100%;padding:10px;border:1px solid #4bd3c7;border-radius:7px;background:#14373d;color:#efffff;cursor:pointer;font:inherit';}
solve.style.background='#197c75';note.style.cssText='font:12px system-ui;line-height:1.4;color:#d6f4f1;margin:3px 0';note.setAttribute('role','status');
function open(tab='main'){selectTab(tab);shell.open=true;summary.textContent='FC SBC Helper · Kapat';}
solve.onclick=()=>{open();if(!run.disabled)run.click();};preview.onclick=()=>{open();if(!quote.disabled)quote.click();};settings.onclick=()=>open('settings');
controls.append(solve,preview,settings,note);
const repeat=root.querySelector('#repeatPanel'),repeatButton=document.createElement('button');
const dock=document.createElement('section');
dock.hidden=true;dock.style.cssText='position:fixed;right:20px;top:50%;transform:translateY(-50%);width:min(345px,93vw);max-height:88vh;box-shadow:0 12px 45px #0009';
const closeDock=document.createElement('button');
closeDock.textContent='Kapat ×';closeDock.style.float='right';
dock.append(closeDock);root.append(dock);
function showRepeat(show){
 dock.hidden=!show;
 repeatButton.setAttribute('aria-expanded',String(show));
 if(show){dock.append(repeat);repeat.open=true;root.querySelector('#repeatCount')?.focus();}
 else if(repeat?.parentElement===dock){repeat.open=false;mainPane.append(repeat);}
}
closeDock.onclick=()=>showRepeat(false);
dock.onkeydown=e=>{if(e.key==='Escape')showRepeat(false);};
if(repeat){
 repeatButton.type='button';repeatButton.style.cssText=settings.style.cssText;
 repeatButton.textContent='↻  Tekrarlı KKG · çöz ve gönder';
 repeatButton.onclick=()=>showRepeat(dock.hidden);
 settings.before(repeatButton);
}
const packs=document.createElement('button');
packs.type='button';packs.title='Otomatik paket açma panelini göster';
packs.textContent='🎁  Otomatik paket aç';
packs.style.cssText='position:fixed;right:22px;bottom:24px;padding:12px 17px;background:#116e69;color:white;border:1px solid #62ecd6;border-radius:12px;font:600 14px system-ui;cursor:pointer;box-shadow:0 5px 18px #0006';
packs.hidden=true;root.append(packs);
packs.onclick=()=>{
 const panel=root.querySelector('#packPanel');if(!panel)return;
 open();panel.open=true;
 panel.scrollIntoView({block:'nearest'});
 const refresh=panel.querySelector('button');
 if(!refresh.disabled&&!panel.querySelector('select').options.length)refresh.click();
};
function updateStore(){
 const visible=[...document.querySelectorAll('.ut-store-hub-view .ut-store-pack-details-view .primary')].some(b=>b.getClientRects().length);
 packs.hidden=!visible||!root.querySelector('#packPanel');
}
new MutationObserver(updateStore).observe(mainPane,{childList:true});
updateStore();
function sync(){solve.disabled=run.disabled;preview.disabled=quote.disabled;solve.style.opacity=solve.disabled?'.5':'1';preview.style.opacity=preview.disabled?'.5':'1';const message=status?.textContent||'';if(note.textContent!==message)note.textContent=message;}
function mount(){
 updateStore();
 if(!dock.hidden&&!document.querySelector('.SBCSquadPanel .sbc-button-container'))showRepeat(false);
 const scoreView=document.querySelector('.ut-one-click-sbc-work-area-view');
 const scoreActive=!!scoreView?.getClientRects().length;
 if(scorePanel&&scorePanel.hidden===scoreActive){scorePanel.hidden=!scoreActive;if(scoreActive)scorePanel.open=true;}
 if(execution)execution.hidden=scoreActive;
 const target=document.querySelector('.SBCSquadPanel .sbc-button-container');if(target){if(controls.parentElement!==target){const builder=target.querySelector('button.primary');if(builder)builder.after(controls);else target.append(controls);}}else controls.remove();sync();}
let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;mount();});}).observe(document.body,{childList:true,subtree:true});
new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['disabled'],childList:true,characterData:true,subtree:true});
shell.addEventListener('toggle',()=>{summary.textContent=shell.open?'FC SBC Helper · Kapat':'FC SBC Helper · Aç';});mount();
})();

// Independent transfer monitor. No automatic start or resume.
(()=>{
 const pane=document.getElementById('fc-sbc-helper-panel')?.shadowRoot?.querySelector('#helperMainPane');
 if(!pane||pane.querySelector('#watchMarket'))return;
 const box=document.createElement('details');box.id='watchMarket';
 box.innerHTML='<summary><b>Pazar takibi · 1 kart al</b></summary><label>Oyuncu adı<input id="watchName" value="Stanway" maxlength="80"></label><button id="watchFind">Oyuncu ara</button><label>Oyuncu<select id="watchPlayer" disabled></select></label><label>Kart sürümü<select id="watchVersion" disabled></select></label><label>En yüksek fiyat (coin)<input id="watchMax" type="number" min="1" step="1" required placeholder="Sınır gir"></label><label>Arama aralığı (saniye)<input id="watchSeconds" type="text" inputmode="decimal" value="10" required></label><small id="watchHint"></small><p>EA otomatik alımı yasaklıyor. Hesabın veya pazar erişimin kısıtlanabilir. Bu işlem KKG bütçesinden bağımsızdır. İlk kontrol hemen yapılır. Sonraki bekleme her yanıtın ardından başlar. Kısa süreler sorgu yoğunluğunu artırır. Bir alıştan sonra durur.</p><button id="watchStart" disabled>Takibi başlat ve bir tane al</button><button id="watchStop" disabled>Durdur</button><p role="status"></p>';
 pane.append(box);
 const q=s=>box.querySelector(s),name=q('#watchName'),find=q('#watchFind'),player=q('#watchPlayer'),version=q('#watchVersion'),max=q('#watchMax'),start=q('#watchStart'),stop=q('#watchStop'),status=q('[role=status]');
 const seconds=q('#watchSeconds'),hint=q('#watchHint');
 function readSeconds(){
  const text=seconds.value.trim().replace(',','.');
  const value=Number(text);
  return /^(?:\d+\.?\d*|\.\d+)$/.test(text)&&Number.isFinite(value)&&value>0?value:0;
 }
 function updateInterval(){
  const value=readSeconds();
  hint.textContent=!value?'Sıfırdan büyük bir süre gir. Örnek: 2,5':value<1.2?'Pazar istekleri arasında en az 1,2 saniye kalır.':'Yalnızca pazar takibi için geçerli.';
  hint.style.color=!value||value<1.2?'#ffda8a':'#b9dad8';
 }
 // Split long waits to avoid the browser timer overflowing into an immediate retry.
 async function waitBetweenChecks(job,remaining){
  while(!job.stop&&remaining>0){
   const chunk=Math.min(remaining,86400);
   await new Promise(resolve=>{
    const timer=setTimeout(resolve,Math.ceil(chunk*1000));
    job.wake=()=>{clearTimeout(timer);resolve();};
   });
   job.wake=null;remaining-=chunk;
  }
 }
 let cards=[],active=null;
 const say=t=>status.textContent=t;
 const messages={'review-required':'Önceki alışın sonucunu kontrol et. Takip başlatılmadı.','execution-busy':'Başka bir işlem sürüyor.','market-rejected':'EA pazar aramasını reddetti. Takip durdu.','purchase-rejected':'EA alış isteğini reddetti. Takip durdu.','purchase-outcome-unknown':'Alış sonucu belirsiz. Yeniden başlatmadan önce transfer hedeflerini ve bakiyeni kontrol et.','insufficient-funds':'Coin bakiyesi yetersiz.','stopped':'Takip durduruldu.','reload':'EA sekmesini yenileyip tekrar dene.','invalid-name':'En az iki harf yaz.','market-timeout':'EA pazar aramasına yanıt vermedi. Takip durdu.','concept-rejected':'EA kart sorgusunu reddetti.'};
 const send=async(action,request)=>await chrome.runtime.sendMessage({type:'fc-sbc-ea-watch-'+action,request})||{status:'reload'};
 const explain=r=>say(messages[r.status]||'İşlem durdu · '+r.status);
 function lock(value){
  name.disabled=find.disabled=max.disabled=seconds.disabled=value;
  player.disabled=value||player.options.length<2;
  version.disabled=value||!cards.length;
  start.disabled=value||!readSeconds()||!version.value||!max.checkValidity()||!Number.isSafeInteger(max.valueAsNumber);
  stop.disabled=!active;
 }
 function reset(){cards=[];version.replaceChildren();lock(false);}
 name.oninput=()=>{player.replaceChildren();reset();say('');};
 seconds.oninput=()=>{updateInterval();lock(!!active);};
 updateInterval();
 version.onchange=max.oninput=()=>lock(!!active);
 find.onclick=async()=>{
  if(active)return;
  player.replaceChildren();reset();lock(true);say('Oyuncular aranıyor…');
  try{
   const r=await send('names',{name:name.value.trim()});
   if(!r.players)return explain(r);
   player.add(new Option('Oyuncu seç',''));
   for(const p of r.players)player.add(new Option(p.name+' · '+(p.rating||'–'),p.id));
   say(r.players.length?'Oyuncuyu seç.':'Oyuncu bulunamadı. EA pazarını açıp adı tekrar ara.');
  }catch{say('Oyuncu listesi alınamadı.');}finally{lock(false);}
 };
 player.onchange=async()=>{
  reset();if(!player.value)return;
  lock(true);say('Kart sürümleri okunuyor…');
  try{
   const r=await send('versions',{player:player.value});
   if(!r.cards)return explain(r);
   cards=r.cards;
   version.add(new Option('Sürüm seç',''));
   const labels=cards.map(c=>c.rating+' · '+c.label+' · '+(c.foil===true?'Holografik':c.foil===false?'Holografik olmayan':'Görünüm bilinmiyor'));
   cards.forEach((c,i)=>{
    const ambiguous=labels.indexOf(labels[i])!==labels.lastIndexOf(labels[i]);
    const option=new Option(labels[i]+(ambiguous?' (ayırt edilemiyor)':''),c.choice);
    option.disabled=typeof c.foil!=='boolean'||ambiguous;
    version.add(option);
   });
   if(cards.length&&!Array.from(version.options).some(o=>o.value&&!o.disabled)){
    say('EA kart görünümlerini ayırt edemedi. Yanlış alış yapmamak için seçim kapalı.');return;
   }
   say(cards.length?'Kart sürümünü ve fiyat sınırını kontrol et.':'EA bu oyuncu için kart sürümü döndürmedi.');
  }catch{say('Kartlar okunamadı.');}finally{lock(false);}
 };
 stop.onclick=()=>{
  const job=active;if(!job)return;
  job.stop=true;stop.disabled=true;job.wake?.();
  say('Durduruluyor. Gönderilmiş alış geri alınamaz.');
  send('stop',{key:job.key}).catch(()=>{});
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop.onclick();});
 start.onclick=async()=>{
  const card=cards.find(c=>c.choice===version.value),price=max.valueAsNumber,interval=readSeconds();
  if(active||!interval||!card||version.selectedOptions[0]?.disabled||!max.checkValidity()||!Number.isSafeInteger(price))return;
  const title=player.selectedOptions[0].text+' / '+version.selectedOptions[0].text;
  const duration=String(interval).replace('.',',')+' saniye';
  if(!confirm(title+'\nArama aralığı '+duration+'\nEn fazla '+price.toLocaleString('tr-TR')+' coin karşılığında bir kart otomatik alınacak. EA otomatik alımı yasaklıyor. Hesap kısıtlaması riski var. Başlatılsın mı?'))return;
  const job=active={key:crypto.randomUUID(),stop:false};
  const req={...card,max:price,key:job.key};
  lock(true);say('Takip başlatılıyor…');
  let attempts=0;
  try{
   let result=await send('start',req);
   if(result.status==='review-required'&&!job.stop&&confirm('Önceki alışın sonucu belirsiz. EA transfer hedeflerini ve bakiyeni kontrol ettin mi? Yeni bir satın almaya izin veriyor musun?'))result=await send('start',{...req,reviewed:true});
   if(result.status!=='watching')return explain(result);
   while(!job.stop&&!document.hidden){
    say('Pazar kontrol ediliyor · '+(++attempts));
    result=await send('tick',{key:job.key,version:card.version});
    if(result.status==='purchased'){
     say(title+' · '+result.price.toLocaleString('tr-TR')+' coin ile alındı. Takip bitti. Transfer hedeflerini kontrol et.');return;
    }
    if(result.status!=='watching')return explain(result);
    if(job.stop)break;
    say('Uygun ilan bulunamadı · '+attempts+' kontrol. Sonraki kontrol için bekleme süresi '+duration+'.');
    await waitBetweenChecks(job,interval);
   }
   say('Takip durduruldu.');
  }catch{explain({status:'purchase-outcome-unknown'});}
  finally{try{await send('stop',{key:job.key});}catch{}active=null;lock(false);}
 };
})();

(()=>{
 const pane=document.getElementById('fc-sbc-helper-panel')?.shadowRoot?.querySelector('#helperMainPane');
 if(!pane||pane.querySelector('#clubScan'))return;
 const box=document.createElement('div');
 box.innerHTML=`<style>
 #clubScan{width:100%;margin:8px 0;font-weight:700}
 #clubNumbers{background:#192f41;border:1px solid #35556b;border-radius:9px;padding:10px;margin-bottom:9px}
 #clubNumbers strong{display:block;font-size:14px;color:#83e8da;margin-bottom:6px}
 #clubNumbers small{display:block;color:#bdd0df;line-height:1.5;margin-top:6px}
 #clubBreakdown{display:grid;grid-template-columns:1fr 1fr;gap:4px}
 #clubBreakdown span{display:flex;justify-content:space-between;background:#102232;padding:6px;border-radius:5px}
 </style><button type="button" id="clubScan">Kulübü tara</button>
 <div aria-live="polite" role="status" id="clubNumbers" hidden></div>`;
 pane.prepend(box);
 const button=box.querySelector('#clubScan'),output=box.querySelector('#clubNumbers');
 const send=action=>chrome.runtime.sendMessage({type:'fc-sbc-ea-'+action});
 let scanning=false;
 function render(result){
  const messages={'execution-busy':'Başka bir işlem sürüyor. Bitince tekrar dene.','account-unavailable':'EA hesabı doğrulanamadı. Sayfayı yenile.','club-rejected':'EA tarama isteğini reddetti. Biraz bekleyip tekrar dene.','club-timeout':'EA yanıt vermedi. Daha sonra tekrar dene.',cancelled:'Tarama durduruldu.'};
  if(result?.status!=='club-scan-result'){
   output.textContent=messages[result?.status]||'Kulüp okunamadı. EA Web App’i yenileyip tekrar dene.';
   return;
  }
  const {read,expected,counts,verified,additional}=result;
  const title=document.createElement('strong'),grid=document.createElement('div'),note=document.createElement('small');
  title.textContent='Okunan '+read+' · EA toplamı '+(expected??'bilinmiyor');
  grid.id='clubBreakdown';
  for(const [key,name] of Object.entries({bronze:'Bronz',silver:'Gümüş',gold:'Altın',special:'Özel',unknown:'Belirsiz'})){
   if(key==='unknown'&&!counts[key])continue;
   const cell=document.createElement('span'),number=document.createElement('b');
   number.textContent=counts[key];cell.append(name,number);grid.append(cell);
  }
  const state=document.createElement('div');
  state.style.color=verified?'#83e8da':'#ffda8a';
  state.style.marginBottom='7px';
  state.textContent=result.rejection?'EA ek taramayı reddetti. Okunan kartlar gösteriliyor.':verified?'Oyuncu sayısı doğrulandı.':expected==null?'EA toplamı doğrulanamadı.':expected>read?'Tarama eksik. EA toplamıyla fark '+(expected-read)+' kart.':'EA toplamı ile okunan sayı uyuşmuyor.';
  note.textContent=(additional?'Ek taramada '+additional+' kart bulundu. ':'')+'Özel kartlar ayrı sayılır. Sadece kulüpteki oyuncular dahildir. · '+new Date(result.finishedAt).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  output.replaceChildren(title,state,grid,note);
 }
 button.onclick=async()=>{
  if(scanning){
   button.disabled=true;output.textContent='Tarama durduruluyor…';
   try{await send('club-scan-stop');}catch{}
   return;
  }
  scanning=true;button.textContent='Taramayı durdur';output.hidden=false;
  output.textContent='Kulüp taranıyor… Kartlar ve EA toplamı kontrol ediliyor.';
  try{render(await send('club-scan'));}
  catch{output.textContent='Bağlantı kesildi. Sayfayı yenileyip tekrar dene.';}
  finally{scanning=false;button.disabled=false;button.textContent='Kulübü tara';}
 };
})();
