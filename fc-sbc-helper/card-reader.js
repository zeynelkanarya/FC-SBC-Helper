(()=>{
const position=/^(MO|MOO|MDO|STP|SNT|KL|SLO|SĞO|SLB|SĞB|SLK|SĞK|GK|CB|CM|CDM|CAM|ST|CF|LW|RW|LB|RB|LM|RM|LWB|RWB)$/i;
function read(el){
 const lines=(el.innerText||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const names=[...el.querySelectorAll('.name,.playerName,.player-name,.playerNameValue,.item-name')].map(e=>e.textContent.trim()).filter(n=>n&&!position.test(n)&&!/^\d+$/.test(n));
 const ratings=[...el.querySelectorAll('.rating,.player-rating,.ovr,.overall,.ratingValue')].map(e=>e.textContent.trim()).filter(s=>/^[1-9]\d?$/.test(s));
 // Text fallback is intentionally conservative: multiple possible values remain unresolved.
 const textRatings=lines.filter(s=>/^[1-9]\d$/.test(s));
 const textNames=lines.filter(s=>/[\p{L}]/u.test(s)&&!position.test(s)&&!/^((HIZ|ŞUT|PAS|DRİ|DEF|FİZ|PAC|SHO|DRI|PHY|OVR|FUTBIN)\b|\d)/i.test(s));
 const unique=a=>[...new Set(a)];
 const ns=unique(names.length?names:textNames),rs=unique(ratings.length?ratings:textRatings);
 if(ns.length!==1||rs.length!==1)return {card:null,reason:ns.length!==1?'name-missing-or-ambiguous':'rating-missing-or-ambiguous'};
 const attr=name=>el.getAttribute(name)||el.querySelector('['+name+']')?.getAttribute(name)||null;
 const id=v=>/^[1-9]\d*$/.test(v||'')?v:null;
 const card={itemId:id(attr('data-item-id')),resourceId:id(attr('data-resource-id')),name:ns[0],rating:Number(rs[0]),position:el.querySelector('.position')?.textContent.trim()||lines.find(s=>position.test(s))||null,protection:'unknown',observedAt:new Date().toISOString(),readMethod:names.length&&ratings.length?'selectors':'text-fallback',images:[...el.querySelectorAll('img')].map(i=>({label:i.alt||null,source:i.getAttribute('src')}))};
 for(const image of card.images){const m=(image.source||'').match(/\/(flags|leagues|clubs)\/(?:(?:dark|light)\/)?(\d+)\.png(?:[?#]|$)/);if(m)card[{flags:'nationId',leagues:'leagueId',clubs:'clubId'}[m[1]]]=Number(m[2]);}
 return {card,reason:null};
}
function diagnose(el,index,reason){return {index,reason,text:(el.innerText||'').slice(0,1200),classes:String(el.className||''),structure:[...el.querySelectorAll('*')].slice(0,65).map(c=>({tag:c.tagName,classes:String(c.className||'')}))};}
function pageSignature(rows){
 if(!rows.length)return '';
 const cards=rows.map(el=>read(el).card);if(cards.some(c=>!c))return '';
 return JSON.stringify(cards.map(c=>[c.itemId,c.resourceId,c.name,c.rating,c.position,c.nationId,c.leagueId,c.clubId]));
}
const api={read,diagnose,pageSignature};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCCardReader=api;
})();
