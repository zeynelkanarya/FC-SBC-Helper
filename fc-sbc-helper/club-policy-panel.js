(()=>{
const root=document.getElementById('fc-sbc-helper-panel')?.shadowRoot;if(!root||!globalThis.FCSBCClubPolicy)return;
const box=document.createElement('details');box.innerHTML='<summary><b>Kulübümü kullan</b></summary><p><label>Kulübümden kullanım reyting sınırı <input id="cpRating" type="number" min="1" max="99" value="84"></label></p><p><label>Pazardan alış reyting sınırı <input id="cpMarketRating" type="number" min="1" max="99" value="84"></label></p><p><label><input id="cpUntradeable" type="checkbox" checked> Takas edilemezleri önce kullan</label></p><p><label><input id="cpDuplicates" type="checkbox" checked> Kulüpteki yinelenenleri önce kullan</label></p><p><label><input id="cpSquads" type="checkbox" checked> Aktif ve bellekteki kadrolarımı koru</label></p><p><label><input id="cpSpecial" type="checkbox"> Özel kartlara izin ver</label></p><p>Favorilerini korumak için aşağıdaki listeden seç. EA favorileri ve kilitli kartlar her zaman korunur.</p><label>Oyuncu ara <input id="cpSearch" type="search" placeholder="Oyuncu adı"></label><div id="cpPlayers" style="max-height:160px;overflow:auto"></div><button id="cpLoad">Kulüp listesini göster</button><button id="cpSave">Tercihleri kaydet</button><p id="cpStatus" role="status">Tercihler yükleniyor…</p><small>Atanmamışlar ve KKG deposundaki kopyalar bu sürümde kullanılmaz. Kadro bilgisi okunamazsa koruma açıkken işlem durur.</small>';
root.querySelector('section').append(box);const $=id=>box.querySelector('#'+id);let selected=new Set(),players=[],ready=false;
const fields={preferUntradeable:'cpUntradeable',preferDuplicates:'cpDuplicates',protectSquads:'cpSquads',allowSpecial:'cpSpecial'};
function render(){const target=$('cpPlayers');target.replaceChildren();const search=$('cpSearch').value.toLocaleLowerCase('tr');for(const p of players.filter(p=>p.name.toLocaleLowerCase('tr').includes(search)).slice(0,100)){const label=document.createElement('label'),check=document.createElement('input');label.style.display='block';check.type='checkbox';check.checked=selected.has(p.itemId);check.onchange=()=>{if(check.checked)selected.add(p.itemId);else selected.delete(p.itemId);};label.append(check,document.createTextNode(' '+p.name+' · '+p.rating));target.append(label);}}

const accountStore=globalThis.FCSBCAccountStorage;
if(accountStore)accountStore.available().then(show=>{
 if(!show)return;
 const button=document.createElement('button');
 awaitSettings();
 async function awaitSettings(){
  const state=await accountStore.get('clubPolicyV1');
  if(state.clubPolicyV1)return;
  const warning=document.createElement('p');
  warning.style.color='#ffdf87';
  warning.textContent='Önceki ortak korumalar etkin değil. Ayarlar → Kulübümü kullan bölümünden eski kayıtları aktar veya yeni tercihlerini kaydet.';
  root.querySelector('h3')?.after(warning);
  box.addEventListener('fc-policy-saved',()=>warning.remove(),{once:true});
 }
 button.textContent='Eski ayarları ve korumaları bu hesaba aktar';
 button.onclick=async()=>{
  if(!confirm('Eski ortak kayıtlar bu kulübe mi ait? Bu hesabın ayarları ve kayıtlı kartları değişebilir. Aktarım bir kez yapılır ve sayfa yenilenir.'))return;
  try{await accountStore.migrate();}catch{$('cpStatus').textContent='Aktarım tamamlanamadı. Hesabı ve depolama alanını kontrol et.';}
 };
 $('cpStatus').after(button);
});
$('cpSave').disabled=true;
(globalThis.FCSBCAccountStorage||chrome.storage.local).get('clubPolicyV1').then(saved=>{const p=globalThis.FCSBCClubPolicy.normalize(saved.clubPolicyV1||{});$('cpRating').value=p.maxClubRating;$('cpMarketRating').value=p.maxMarketRating;for(const [key,id]of Object.entries(fields))$(id).checked=p[key];selected=new Set(p.protectedItemIds);ready=true;$('cpSave').disabled=false;$('cpStatus').textContent='Tercihler hazır · '+selected.size+' favori korunuyor.';}).catch(()=>{$('cpStatus').textContent='Tercihler okunamadı. Kaydetmeden önce uzantıyı yenile.';});
$('cpSearch').oninput=render;
$('cpLoad').onclick=async()=>{try{const result=await chrome.runtime.sendMessage({type:'fc-sbc-ea-status',request:{includeClubPolicyPlayers:true}});players=result.clubPolicyPlayers||[];render();$('cpStatus').textContent=players.length+' kart bellekte. Tam liste için önce Alış yapmadan maliyeti hesapla işlemini çalıştır.';}catch{$('cpStatus').textContent='Kulüp listesi okunamadı.';}};
$('cpSave').onclick=async()=>{if(!ready)return;try{const raw={maxClubRating:Number($('cpRating').value),maxMarketRating:Number($('cpMarketRating').value),protectedItemIds:[...selected]};for(const [key,id]of Object.entries(fields))raw[key]=$(id).checked;const p=globalThis.FCSBCClubPolicy.normalize(raw);await (globalThis.FCSBCAccountStorage||chrome.storage.local).set({clubPolicyV1:p});if(accountStore)box.dispatchEvent(new Event('fc-policy-saved'));$('cpStatus').textContent='Kaydedildi · sonraki çözümde uygulanacak. '+selected.size+' favori korunuyor.';}catch{$('cpStatus').textContent='Kaydedilemedi. Reyting 1–99 arasında olmalı.';}};
})();
