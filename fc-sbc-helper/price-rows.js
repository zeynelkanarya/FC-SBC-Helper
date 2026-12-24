/* Native view bindings only; names/ratings never select the card version. */
(()=>{
 if(globalThis.__FCSBCPriceRows)return;
 const patched=new WeakSet(),registry=new Map();let marked=0;
 const id=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?String(v):null;
 function mark(root,item,kind){if(!root?.setAttribute)return;const attr=kind==='row'?'data-fc-sbc-price-row':'data-fc-sbc-price-card';if(item?.type!=='player'||!id(item.definitionId)){root.removeAttribute(attr);root.removeAttribute('data-fc-sbc-ea-average');registry.delete(root);return;}if(root.getAttribute(attr)!==String(item.definitionId))root.setAttribute(attr,String(item.definitionId));let average=NaN;try{average=Number(item.getMarketAverage?.());}catch{}if(Number.isSafeInteger(average)&&average>0){if(root.getAttribute('data-fc-sbc-ea-average')!==String(average))root.setAttribute('data-fc-sbc-ea-average',String(average));}else root.removeAttribute('data-fc-sbc-ea-average');registry.set(root,{resourceId:String(item.definitionId),kind});marked++;}
 function root(view){try{return view?.getRootElement?.()||view?.__root||null;}catch{return null;}}
 function list(view){for(const row of view.listRows||[])mark(root(row),row.getData?.()||row.data,'row');}
 function install(){
  const base=globalThis.UTItemView?.prototype;if(typeof base?.render==='function'&&!patched.has(base)){const original=base.render;base.render=function(item,...rest){const result=Reflect.apply(original,this,[item,...rest]);try{mark(root(this),item,'card');}catch{}return result;};patched.add(base);}
  const card=globalThis.UTPlayerItemView?.prototype;if(typeof card?.renderItem==='function'&&!patched.has(card)){const original=card.renderItem;card.renderItem=function(item,...rest){const result=Reflect.apply(original,this,[item,...rest]);try{mark(root(this),item,'card');}catch{}return result;};patched.add(card);}
  const slot=globalThis.UTSquadSlotView?.prototype;
  if(typeof slot?._renderItem==='function'&&!patched.has(slot)){
   const original=slot._renderItem;
   slot._renderItem=function(data,...rest){
    const result=Reflect.apply(original,this,[data,...rest]);
    try{mark(root(this._itemView),data?.item,'card');}catch{}
    return result;
   };
   patched.add(slot);
  }
  const cell=globalThis.UTItemTableCellView?.prototype;
  if(typeof cell?.render==='function'&&!patched.has(cell)){
   const original=cell.render;
   cell.render=function(...args){
    const result=Reflect.apply(original,this,args);
    try{mark(root(this),this.getData?.()||this.data,'row');}catch{}
    return result;
   };
   patched.add(cell);
  }
  const rows=globalThis.UTPaginatedItemListView?.prototype;if(typeof rows?.renderItems==='function'&&!patched.has(rows)){const original=rows.renderItems;rows.renderItems=function(...args){const result=Reflect.apply(original,this,args);try{list(this);}catch{}return result;};patched.add(rows);}
 }
 function seed(){
  const queue=[(globalThis._appMain||globalThis.getAppMain?.())?._rootViewController],seen=new Set();
  while(queue.length&&seen.size<300){const node=queue.shift();if(!node||typeof node!=='object'||seen.has(node))continue;seen.add(node);if(Array.isArray(node.listRows))list(node);
   for(const key of ['currentController','leftController','rightController','_view','_listView','_itemListView','_list','_itemList','_playerList','_playerListView','_childViewControllers','childViews','_subviews','__subviews',...Object.keys(node).filter(key=>/view|list|controller/i.test(key)).slice(0,40)]){const value=node[key];if(Array.isArray(value))queue.push(...value.slice(0,100));else if(value&&typeof value==='object')queue.push(value);}
  }
  for(const [element]of registry)if(!element.isConnected)registry.delete(element);
  try{const persona=globalThis.services?.User?.getUser?.()?.getSelectedPersona?.(),flag=name=>typeof persona?.[name]==='function'?persona[name]():persona?.[name];const platform=flag('isXbox')===true||flag('isPlaystation')===true?'console':flag('isPC')===true||flag('isPc')===true||['pc','pc64'].includes(persona?.platform)?'pc':null;if(platform)document.documentElement?.setAttribute('data-fc-sbc-market-platform',platform);}catch{}
 }
 function refresh(){try{install();seed();}catch{}}
 globalThis.__FCSBCPriceRows=()=>{refresh();return {marked,connected:registry.size,cardHook:patched.has(globalThis.UTItemView?.prototype)||patched.has(globalThis.UTPlayerItemView?.prototype),rowHook:patched.has(globalThis.UTPaginatedItemListView?.prototype)||patched.has(globalThis.UTItemTableCellView?.prototype)};};refresh();setInterval(refresh,1500);
})();
