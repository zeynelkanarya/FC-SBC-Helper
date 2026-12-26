(()=>{
function create(r){
 let busy=false,stop=false;
 function observe(o){
  return new Promise((resolve,reject)=>{
   const ctx={},timer=setTimeout(()=>finish(null),14000);
   function finish(result){
    clearTimeout(timer);try{o.unobserve(ctx);}catch{}
    if(result?.success===true)resolve(result.response||result.data);
    else reject(Error(result?'rejected':'unknown'));
   }
   o.observe(ctx,(_,result)=>finish(result));
  });
 }
 function screen(){
  const q=[(r._appMain||r.getAppMain?.())?._rootViewController],seen=new Set();
  while(q.length&&seen.size<80){
   const v=q.shift();if(!v||seen.has(v))continue;seen.add(v);
   if(v.viewmodel?.myPacks&&typeof v.eOpenPack==='function'&&v.getView?.()?.getRootElement?.()?.isConnected)return v;
   for(const k of ['currentController','leftController','rightController','_childViewControllers','childViewControllers'])q.push(...[v[k]].flat());
  }
 }
 // Present only the result of the existing open call. EA owns the reveal and timing.
 function reveal(view,Controller,pack,items){
  const players=items.filter(p=>p.isPlayer?.()??(p.type==='player'));
  const Utils=r.UTItemUtils||(typeof UTItemUtils!=='undefined'?UTItemUtils:null);
  const sorter=Utils&&new Utils();
  const featured=players.sort((a,b)=>sorter?.sortByType?.(a,b)??(b.rating-a.rating))[0]||
    items.reduce((a,b)=>b.discardValue>a.discardValue?b:a);
  return new Promise((resolve,reject)=>{
   const modal=new Controller();
   let closing=false,finished=false;
   const timer=setTimeout(()=>{finished=true;reject(Error('animation'));},15000);
   function fail(){clearTimeout(timer);finished=true;reject(Error('animation'));}
   try{
    modal.initWithPackData(featured,pack.assetId);
    modal.setAnimationCallback(()=>{
     if(closing)return;
     closing=true;
     try{
      view.dismissViewController(false,()=>{
       clearTimeout(timer);
       try{modal.dealloc?.();}catch{}
       if(!finished){finished=true;resolve();}
      });
     }catch{fail();}
    });
    modal.modalDisplayStyle='fullscreen';
    view.presentViewController(modal,true);
   }catch{fail();}
  });
 }
 const key=p=>JSON.stringify([p.id,p.packName,p.tradable,p.assetId]);
 const owned=p=>p?.isMyPack===true&&p.id!=null&&!p.isPlayerPickPack&&typeof p.open==='function';
 async function run(action,input={}){
  if(action==='pack-stop'){stop=true;return {status:'stopping'};}
  if(busy)return {status:'execution-busy'};
  busy=true;stop=false;
  const moved={CLUB:0,STORAGE:0,TRANSFER:0},players=[],others=[],byId=new Map();
  let opened=false,stage='list',names=[],stored=0;
  try{
   const view=screen(),{Item,Store,User,Localization}=r.services;
   if(!view||view.isOpeningPack||view.packLoadObservable)return {status:'screen'};
   const check=()=>{
    if(stop)throw Error('stopped');
    if(screen()!==view||view.isOpeningPack||view.packLoadObservable)throw Error('screen');
   };
   const all=r.PurchasePackType?.ALL??(typeof PurchasePackType!=='undefined'?PurchasePackType.ALL:null);
   const piles=r.ItemPile||(typeof ItemPile!=='undefined'?ItemPile:null);
   if(all==null||piles?.PURCHASED==null||piles.CLUB==null)throw Error('screen');
   r.repositories.Store.setDirty();
   const {packs}=await observe(Store.getPacks(all,true,true));check();
   const list=packs.filter(owned);
   if(action==='pack-list'){
    let refreshed=false;
    if(input.refresh){
     // Keep the current tab and EA's other store categories intact.
     try{
      const ui=view.getView(),tab=ui.getStoreCategory();
      const mine=r.PurchaseDisplayGroup?.MYPACKS??(typeof PurchaseDisplayGroup!=='undefined'?PurchaseDisplayGroup.MYPACKS:null);
      const Model=r.UTStoreViewModel||(typeof UTStoreViewModel!=='undefined'?UTStoreViewModel:null);
      if(tab!=null&&Model){
       const fresh=new Model(packs,[]);
       view.viewmodel.myPacks=fresh.myPacks;
       view.viewmodel.hasMyPacks=fresh.hasMyPacks;
       if(tab===mine||mine==null)view.setCategory(tab);
       refreshed=true;
      }else if(tab!=null&&view.getStorePacks){
       view.startingCategory=tab;view.getStorePacks(false);
      }
     }catch{}
    }
    const groups=new Map();
    for(const p of list){
     const id=key(p);
     if(!groups.has(id))groups.set(id,{id,name:String(Localization.localize(p.packName)||p.packName),trade:p.tradable,count:0});
     groups.get(id).count++;
    }
    return {status:'ready',packs:[...groups.values()],refreshed};
   }
   const pack=list.find(p=>key(p)===input.id);
   if(action!=='pack-open'||!pack)return {status:'missing'};
   async function pending(){
    r.repositories.Item.setDirty(piles.PURCHASED);
    const data=await observe(Item.requestUnassignedItems());
    if(!Array.isArray(data?.items))throw Error('unknown');
    return data.items;
   }
   stage='pending';
   if((await pending()).length||User.getUser()?.hasPlayerPicksPending)return {status:'pending'};
   check();
   if(!owned(pack)||key(pack)!==input.id)return {status:'missing'};
   const Controller=r.UTPackAnimationViewController||(typeof UTPackAnimationViewController!=='undefined'?UTPackAnimationViewController:null);
   if(input.animate){
    if(r.document?.hidden)throw Error('hidden');
    if(typeof Controller!=='function'||typeof view.presentViewController!=='function'||typeof view.dismissViewController!=='function')throw Error('animation');
   }
   if(input.transferPlayers===true){
    const repo=r.repositories.Item;
    if(piles.TRANSFER==null)throw Error('pending');
    const capacity=repo.getPileSize?.(piles.TRANSFER),used=repo.numItemsInCache?.(piles.TRANSFER);
    if(Number.isInteger(capacity)&&capacity>0&&Number.isInteger(used)&&used>=capacity)throw Error('full');
   }
   stage='open';
   const result=await observe(pack.open());
   if(!Array.isArray(result?.items)||!result.items.length)throw Error('unknown');
   opened=true;
   for(const p of result.items){
    const player=p.type==='player'||p.isPlayer?.()===true;
    const data=p._staticData||{};
    const name=data.commonName||data.name||p.commonName||p.name||[data.firstName,data.lastName].filter(Boolean).join(' ');
    const kind=player?'Oyuncu':p.isConsumable?.()?'Sarf malzemesi':p.isClubItem?.()?'Kulüp öğesi':({manager:'Teknik direktör',staff:'Personel',kit:'Forma',badge:'Arma',ball:'Top',consumable:'Sarf malzemesi'})[p.type]||'Diğer öğe';
    const card={name:String(name||[kind,p.definitionId].filter(Boolean).join(' ')).slice(0,120),rating:player?p.rating??null:null,kind,destination:'UNKNOWN'};
    (player?players:others).push(card);byId.set(String(p.id),card);
   }
   r.repositories.Store.setDirty();
   User.getUser()?.decrementNumUnopenedPacks?.();
   names=result.items.filter(p=>p.type==='player').sort((a,b)=>b.rating-a.rating).slice(0,3).map(p=>[p.rating,p._staticData?.commonName||p._staticData?.name||p.name].filter(Boolean).join(' '));
   if(input.animate&&!stop){
    stage='animation';check();
    await reveal(view,Controller,pack,result.items);
    check();
   }
   stage='items';
   const ids=new Set(result.items.map(p=>String(p.id)));
   function destination(p){
    const trade=p.isTradeableDuplicate?.(),locked=p.isUnTradeableDuplicate?.()??p.isUntradeableDuplicate?.();
    if(trade&&locked)return null;
    if(trade)return 'TRANSFER';
    if(locked)return (p.type==='player'||p.isPlayer?.()===true)&&p.isStorable?.()!==false?'STORAGE':null;
    if(p.isMovable?.()!==true)return null;
    if(input.transferPlayers===true&&(p.type==='player'||p.isPlayer?.()===true)){
     const tradable=typeof p.isTradeable==='function'?p.isTradeable():p.tradable;
     if(tradable===true)return 'TRANSFER';
     if(tradable!==false)return null;
    }
    return 'CLUB';
   }
   let items=await pending();
   if(ids.size!==result.items.length)throw Error('pending');
   while(true){
    check();
    if(items.length!==ids.size||new Set(items.map(p=>String(p.id))).size!==ids.size||
       items.some(p=>!Number.isSafeInteger(Number(p.id))||Number(p.id)<=0||!ids.has(String(p.id))))throw Error('pending');
    if(!ids.size)break;
    const routes=items.map(destination);

    const target=['CLUB','STORAGE','TRANSFER'].find(k=>routes.includes(k));
    if(!target){
     for(const p of items){const entry=byId.get(String(p.id));if(entry)entry.destination='PENDING';}
     throw Error('pending');
    }
    const group=items.filter((p,i)=>routes[i]===target);
    stage=target;
    const pile=piles[target],repo=r.repositories.Item;
    if(pile==null)throw Error('pending');
    if(target!=='CLUB'){
     const capacity=repo.getPileSize?.(pile),used=repo.numItemsInCache?.(pile);
     if(Number.isInteger(capacity)&&capacity>0&&Number.isInteger(used)&&used+group.length>capacity)throw Error('full');
    }
    const sent=group.map(p=>String(p.id));
    const reply=await observe(target==='STORAGE'?Item.move(group,pile,true):Item.move(group,pile));
    if(Array.isArray(reply?.itemIds)){
     const accepted=new Set(reply.itemIds.map(String));
     if(accepted.size!==sent.length||sent.some(id=>!accepted.has(id)))throw Error('partial');
    }
    for(const id of sent)ids.delete(id);
    items=await pending();
    if(items.some(p=>sent.includes(String(p.id))))throw Error('partial');
    for(const id of sent){
     const card=byId.get(id);
     if(card)card.destination=target;
    }
    moved[target]+=sent.length;stored+=sent.length;
   }
   return {status:'done',opened,names,stored,moved,players,others};
  }catch(e){return {status:['animation','hidden','stopped','screen','rejected','pending','full','partial'].includes(e.message)?e.message:'unknown',stage,opened,names,stored,moved,players,others};}
  finally{busy=false;}
 }
 return run;
}
if(typeof module!=='undefined')module.exports=create;
else globalThis.FCSBCPacks??=create(globalThis);
})();
