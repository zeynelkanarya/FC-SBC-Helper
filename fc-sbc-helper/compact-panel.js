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
