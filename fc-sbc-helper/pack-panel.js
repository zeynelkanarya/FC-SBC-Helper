(()=>{
 const pane=document.getElementById('fc-sbc-helper-panel')?.shadowRoot?.querySelector('#helperMainPane');
 if(!pane)return;
 const box=document.createElement('details');
 box.innerHTML='<summary><b>Otomatik paket aç</b></summary><p>Mağaza → Paketlerim ekranını aç. Sadece mevcut paketlerin açılır. Satın alma veya hızlı satış yapılmaz.</p><button>Listeyi yenile</button><label>Paket türü<select disabled></select></label><label>Adet<input type="number" min="1" value="1" step="1"></label><label><input type="checkbox" checked>EA paket açılışını göster</label><label><input type="checkbox" id="transferPlayers">Tüm satılabilir oyuncuları transfer listesine gönder</label><p>Satışa çıkarılmaz. Seçenek kapalıyken oyuncular ve taşınabilir diğer öğeler kulübe, uygun takas edilemeyen oyuncu kopyaları KKG deposuna, takas edilebilen kopyalar transfer listesine gider. Açılan paket geri alınamaz.</p><button disabled>Aç ve yerleştir</button><button disabled>Durdur</button><button id="packAll" style="display:block;width:98%;border:1px solid #54ebcb;background:#153b46">Tüm paketlerimi aç</button><p role="status"></p><ol style="max-height:145px;overflow:auto;padding-left:24px"></ol>';
 box.id='packPanel';pane.append(box);
 const [refresh,start,stop,all]=box.querySelectorAll('button'),select=box.querySelector('select'),animate=box.querySelector('[type=checkbox]'),count=box.querySelector('input'),status=box.querySelector('p[role]'),log=box.querySelector('ol');
 const transfer=box.querySelector('#transferPlayers');let running=false,halt=false;
 const reopen=document.createElement('button');
 reopen.textContent='Son paket özetini göster';reopen.hidden=true;box.append(reopen);
 function summary(cards,title,note){
  const root=pane.getRootNode(),dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','Paket özeti');
  dialog.innerHTML=`<style>
  dialog.packReport{box-sizing:border-box;width:min(760px,94vw);max-height:86vh;margin:auto;padding:22px;background:#112131;color:#eef6ff;border:1px solid #426175;border-radius:16px;font:14px/1.45 system-ui;box-shadow:0 22px 80px #0008}
  .packReport::backdrop{background:#05101bd1}
  .packReport header,.packReport nav{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
  .packReport h2{margin:0 auto 0 0;font:700 23px system-ui}
  .packReport p{margin:7px 0;color:#b8cddd;overflow-wrap:anywhere}
  .packReport button{margin:0;border:1px solid #395569;background:#1b3347;font:600 13px system-ui;color:#e1eff7;padding:8px 11px;border-radius:8px;cursor:pointer}
  .packReport button[aria-pressed=true]{background:#55e6c7;color:#082833;border-color:transparent}
  .packReport nav{margin:17px 0}
  .packReport div.rows{width:auto;max-height:48vh;overflow:auto;scrollbar-color:#426175 #112131;border:0;padding:0;border-radius:8px}
  .packReport table{border-spacing:0;width:100%;text-align:left;font:14px system-ui;color:#eef6ff}
  .packReport th,.packReport td{padding:11px 10px;border-bottom:1px solid #263e51}
  .packReport th{position:sticky;top:0;background:#20394b;font-size:13px;color:#cde0ee}
  .packReport td:nth-child(2){font-weight:650;overflow-wrap:anywhere}
  .packReport td:nth-child(3){font-weight:700;color:#ffdb87}
  .packReport td:last-child{color:#63e3c5}
  .packReport tr[data-to=STORAGE] td:last-child{color:#bfaeff}
  .packReport tr[data-to=TRANSFER] td:last-child{color:#88caff}
  .packReport tr[data-to=UNKNOWN] td:last-child{color:#ffb68e}
  </style><header><h2>Paket özeti</h2><button autofocus>Kapat</button></header><p></p><p></p><nav aria-label="Öğeleri filtrele"></nav><div class="rows"><table><thead><tr><th>Paket</th><th>Oyuncu / öğe</th><th>Reyting</th><th>Aktarım</th></tr></thead><tbody></tbody></table></div>`;
  dialog.className='packReport';
  const [info,message]=dialog.querySelectorAll('p');
  info.textContent=title;message.textContent=note;
  dialog.querySelector('button').onclick=()=>dialog.close();
  const nav=dialog.querySelector('nav'),body=dialog.querySelector('tbody');
  const labels={ALL:'Tümü',CLUB:'Kulüp',STORAGE:'KKG deposu',TRANSFER:'Transfer listesi',PENDING:'Atanmamış',UNKNOWN:'Doğrulanamadı',OTHER:'Diğer öğeler'};
  const ordered=[...cards].sort((a,b)=>(b.rating||0)-(a.rating||0)||a.order-b.order);
  for(const [key,label] of Object.entries(labels)){
   const rows=ordered.filter(c=>key==='ALL'||c.destination===key||(key==='OTHER'&&c.other));
   if(!rows.length)continue;
   const button=document.createElement('button');button.textContent=label+' · '+rows.length;
   button.onclick=()=>{
    for(const b of nav.children)b.setAttribute('aria-pressed',String(b===button));
    body.replaceChildren();
    for(const c of rows){
     const row=body.insertRow();row.dataset.to=c.destination;
     for(const value of [c.pack,c.other&&c.kind&&!c.name.startsWith(c.kind)?c.name+' · '+c.kind:c.name,c.rating??'—',labels[c.destination]])row.insertCell().textContent=value;
    }
    dialog.querySelector('.rows').scrollTop=0;
   };
   nav.append(button);
  }
  if(cards.length)nav.firstChild.click();
  else{dialog.querySelector('.rows').hidden=true;nav.textContent='Bu seride öğe kaydı yok.';}
  dialog.onclose=()=>dialog.remove();root.append(dialog);dialog.showModal();
 }
 const messages={animation:'EA açılışı gösterilemedi. Paketlerini ve atanmamış öğeleri kontrol et.',hidden:'Paketleri izlemek için EA sekmesini açık tut.',full:'Yeterli boş yer yok.',partial:'Aktarım tamamlanamadı. Atanmamış öğeleri kontrol et.',screen:'Mağaza → Paketlerim ekranını açıp yüklenmesini bekle.',pending:'Atanmamış öğeleri veya oyuncu seçimlerini kontrol et.',missing:'Seçilen paket artık bulunamadı.',rejected:'EA işlemi reddetti. Paketlerini ve atanmamış öğeleri kontrol et.',unknown:'Sonuç doğrulanamadı. Yeniden denemeden önce paketlerini ve atanmamış öğeleri kontrol et.',stopped:'Durduruldu. Atanmamış öğeleri kontrol et.','execution-busy':'Başka bir işlem devam ediyor.'};
 async function send(action,id,update=false){
  try{return await chrome.runtime.sendMessage({type:'fc-sbc-ea-pack-'+action,request:{id,animate:animate.checked,refresh:update,transferPlayers:transfer.checked}})||{status:'unknown'};}catch{return {status:'unknown'};}
 }
 function lock(value){
  running=value;all.disabled=refresh.disabled=transfer.disabled=animate.disabled=count.disabled=value;select.disabled=start.disabled=value||!select.options.length;
 }
 select.onchange=()=>{count.max=select.selectedOptions[0]?.dataset.count||1;count.value=1;};
 refresh.onclick=async()=>{
  if(running)return;
  lock(true);select.replaceChildren();status.textContent='Paketler okunuyor…';
  const result=await send('list');
  populate(result);lock(false);
  status.textContent=result.status==='ready'?select.options.length?'Açılacak paket türünü ve adedi seç.':'Açılabilir paket bulunamadı.':messages[result.status]||messages.unknown;
 };
 function populate(result){
  select.replaceChildren();
  for(const p of result.packs||[]){
   const trade=p.trade===true?' · Takaslı':p.trade===false?' · Takassız':'';
   const option=new Option(p.name+trade+' × '+p.count,p.id);
   option.dataset.count=p.count;select.add(option);
  }
  select.onchange();
 };
 stop.onclick=()=>{halt=true;stop.disabled=true;status.textContent='Durduruluyor…';send('stop');};
 start.onclick=async()=>{
  if(running||!select.value)return;
  if(!count.checkValidity()||!Number.isSafeInteger(count.valueAsNumber)){count.reportValidity();return;}
  await runPacks([{id:select.value,count:count.valueAsNumber,name:select.selectedOptions[0].text.replace(/ × \d+$/,'')}],false);
 };
 all.onclick=async()=>{
  if(running)return;
  lock(true);status.textContent='Tüm paketler sayılıyor…';
  const snapshot=await send('list');
  populate(snapshot);lock(false);
  if(snapshot.status!=='ready'||!snapshot.packs?.length){
   status.textContent=messages[snapshot.status]||(snapshot.status==='ready'?'Açılabilir paket bulunamadı.':messages.unknown);
   return;
  }
  await runPacks(snapshot.packs,true);
 };
 async function runPacks(groups,bulk){
  const total=groups.reduce((sum,g)=>sum+g.count,0);
  const cards=[],packName=bulk?'Tüm paketlerim':groups[0].name;
  const prompt=bulk?'Tüm paketlerim · '+groups.length+' tür. Seçim paketleri hariç.':packName;
  if(!confirm(prompt+'\nAçılacak adet '+total+(transfer.checked?' · Tüm satılabilir oyuncular transfer listesine gider.':'')+'. Kopyalar takas durumuna göre taşınacak. Paket açma geri alınamaz. Devam edilsin mi?')){
   status.textContent='İptal edildi. Paket açılmadı.';return;
  }
  let index=0,remaining=groups[0].count;
  halt=false;lock(true);stop.disabled=false;reopen.disabled=true;log.replaceChildren();log.hidden=animate.checked;
  let opened=0,reason='';
  const totals={CLUB:0,STORAGE:0,TRANSFER:0};
  const progress=()=>opened+' / '+total+' açıldı · Kulüp '+totals.CLUB+' · KKG deposu '+totals.STORAGE+' · Transfer listesi '+totals.TRANSFER+'. ';
  try{
   while(opened<total&&!halt){
    const {id,name}=groups[index];
    status.textContent=(opened+1)+' / '+total+' · '+name+' açılıyor…';
    const result=await send('open',id);
    if(result.opened){
     opened++;if(--remaining===0&&opened<total)remaining=groups[++index].count;
     for(const k of Object.keys(totals))totals[k]+=result.moved?.[k]||0;
     for(const other of result.others||[])cards.push({...other,other:true,pack:bulk?opened+' · '+name:opened,order:opened});
     for(const player of result.players||[])cards.push({...player,pack:bulk?opened+' · '+name:opened,order:opened});
     if(!animate.checked){const row=document.createElement('li');
     row.textContent=result.names?.filter(Boolean).join(' · ')||'Paket açıldı';
     log.append(row);log.scrollTop=log.scrollHeight;}
    }
    if(result.status!=='done'||!result.opened){reason=({STORAGE:'KKG deposu · ',TRANSFER:'Transfer listesi · ',CLUB:'Kulüp · '}[result.stage]||'')+(messages[result.status]||messages.unknown);break;}
    status.textContent=progress();
    if(opened<total&&!halt)await new Promise(resolve=>setTimeout(resolve,2500));
   }
  }finally{
   stop.disabled=true;
   if(opened){
    status.textContent=progress()+'Paketler yenileniyor…';
    const fresh=await send('list',null,true);
    populate(fresh);
    if(!fresh.refreshed)reason+=(reason?' ':'')+'Mağaza görünümü doğrulanamadı.';
   }else select.replaceChildren();
   lock(false);
   status.textContent=progress()+(reason||(halt?'Durduruldu.':'Tamamlandı.'));
   reopen.disabled=false;
   if(opened){
    const otherCount=cards.filter(c=>c.other).length;
    const title=packName+' · '+opened+' / '+total+' paket açıldı · '+(cards.length-otherCount)+' oyuncu · '+otherCount+' diğer öğe';
    const note=reason||(halt?'Durduruldu.':'Tüm paketler açıldı.');
    reopen.onclick=()=>summary(cards,title,note);
    reopen.hidden=false;reopen.click();
   }
  }
 };
})();
