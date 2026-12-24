/* Read-only discovery in the source tab. No access-check evasion or ad clicking. */
(()=>{
const origin='https://www.futbin.com';
// EA uses a dash for matchups; FUTBIN uses v (and sometimes vs).
// Only remove standalone separators, preserving every team-name token.
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ı/g,'i').replace(/\s+(?:v\.?|vs\.?|[-–—])\s+/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
function names(context){const title=String(context.title||''),values=[normalize(title)],m=title.match(/^(\d+)\s+Lig\s+ve\s+(\d+)\s+Uyruk$/i);if(m)values.push(normalize(m[1]+' Leagues & '+m[2]+' Nations'));const aliases={'altin yukseltme':'Gold Upgrade','gumus yukseltme':'Silver Upgrade','bronz yukseltme':'Bronze Upgrade'};if(aliases[normalize(title)])values.push(normalize(aliases[normalize(title)]));return [...new Set(values)];}
function access(document){const title=String(document.title||''),text=String(document.body?.innerText||document.body?.textContent||'').slice(0,1200);return /just a moment|checking your browser|verify you are human|enable javascript and cookies|attention required.*cloudflare|güvenlik doğrulaması/i.test(title+' '+text)?'access-check':null;}
function challenge(document,context){
 if(access(document))return {status:'access-check'};
 const wanted=names(context),matches=new Map(),all=new Map();
 for(const a of document.querySelectorAll('a[href]'))try{const u=new URL(a.href||a.getAttribute('href'),origin);if(!['https://www.futbin.com','https://futbin.com'].includes(u.origin)||!(u.pathname==='/27/squad-building-challenges/squads'&&/^\d+$/.test(u.searchParams.get('challenge')||'')||/^\/27\/squad-building-challenges\/[^/]+\/\d+\/[^/]+\/?$/.test(u.pathname)))continue;const id=u.searchParams.get('challenge')||u.pathname.split('/')[4];const entry={providerChallengeId:id,url:u.pathname==='/27/squad-building-challenges/squads'?origin+u.pathname+'?challenge='+id:origin+u.pathname,title:a.textContent.trim()};all.set(id,entry);if(wanted.includes(normalize(a.textContent)))matches.set(id,entry);}catch{}
 if(!matches.size&&wanted.includes(normalize(document.querySelector?.('h1')?.textContent))&&all.size===1)matches.set(...all.entries().next().value);
 return matches.size===1?{status:'challenge-found',...matches.values().next().value}:matches.size?{status:'ambiguous-challenge'}:{status:'challenge-not-found',linkCount:document.querySelectorAll('a[href]').length};
}
function directory(document,context,currentURL){
 if(access(document))return {status:'access-check'};const wanted=names(context),groups=new Set(),pages=new Map();let page=1;try{page=Number(new URL(currentURL).searchParams.get('page')||1);}catch{}
 for(const a of document.querySelectorAll('a[href]'))try{const u=new URL(a.href||a.getAttribute('href'),origin);if(u.origin!==origin||u.username||u.password)continue;
  const titles=[a.textContent,a.querySelector?.('h2,h3,[data-sbc-title]')?.textContent,...String(a.textContent||'').split(/\r?\n/)];if(/^\/27\/squad-building-challenge\/\d+\/?$/.test(u.pathname)&&titles.some(t=>wanted.includes(normalize(t))))groups.add(u.href);
  const n=Number(u.searchParams.get('page'));if(u.pathname==='/27/squad-building-challenges'&&Number.isInteger(n)&&n>page&&[...u.searchParams.keys()].every(k=>k==='page'))pages.set(n,u.href);
 }catch{}
 if(groups.size===1)return {status:'group-page-found',url:[...groups][0]};if(groups.size>1)return {status:'ambiguous-challenge'};const next=[...pages.keys()].sort((a,b)=>a-b)[0];return next?{status:'directory-next-page',url:pages.get(next)}:{status:'challenge-not-found'};
}
function price(value){
 const text=String(value??'').trim().replace(/(?:coins?|coin|₵)/gi,'').replace(/\s/g,'');
 if(!text||text==='-'||text==='0')return null;
 const short=text.match(/^(\d+(?:[.,]\d+)?)([km])$/i);let amount;
 if(short)amount=Number(short[1].replace(',','.'))*(short[2].toLowerCase()==='k'?1000:1000000);
 else if(/^\d+$/.test(text))amount=Number(text);
 else if(/^\d{1,3}(?:[,.]\d{3})+$/.test(text))amount=Number(text.replace(/[,.]/g,''));
 return Number.isSafeInteger(amount)&&amount>0?amount:null;
}
function rowPrice(row){
 const prices=new Set();
 for(const node of row.querySelectorAll('[data-price],[data-squad-price],.price,.squad-price,[class*="price"]')){
  if(node.getClientRects&&node.getClientRects().length===0)continue;
  const amount=price(node.getAttribute?.('data-price')??node.getAttribute?.('data-squad-price')??node.textContent);if(amount!=null)prices.add(amount);
 }
 return prices.size===1?[...prices][0]:null;
}
function alternatives(values,context){const excluded=new Set(context.excludedSolutionIds||[]);return values.filter(s=>!excluded.has(s.solutionId)).slice(0,3);}
function dedicated(document,context){
 const table=document.querySelector?.('table.squad-building-challenge-solutions-table');if(!table)return null;
 const wanted=names(context),heading=document.querySelector('h1')?.textContent;
 if(!wanted.includes(normalize(heading)))return {status:'challenge-title-mismatch',solutions:[]};
 const platform=['pc','console'].includes(context.platform)?context.platform:document.documentElement?.classList.contains('platform-pc-never-use-this-in-css')?'pc':'console',key=platform==='pc'?'pc':'ps';
 const body=table.querySelector('tbody.platform-'+key+'-only');if(!body)return {status:'solution-price-unavailable',platform,solutions:[]};
 const rows=[...body.querySelectorAll('tr.sbc-solution-row')],matches=[];
 for(const row of rows)try{
  const anchor=row.querySelector('a.sbc-solution-link'),link=globalThis.FCSBCProvider.solutionURL(anchor?.href||anchor?.getAttribute('href')),amount=price(row.querySelector('.sbc-solution-'+key+'-price .sbc-solution-price-value')?.textContent);
  if(amount!=null)matches.push({url:link.url,solutionId:link.solutionId,name:row.querySelector('.sbc-solution-title')?.textContent.trim()||anchor.textContent.trim(),price:amount,platform});
 }catch{}
 matches.sort((a,b)=>a.price-b.price||a.solutionId.localeCompare(b.solutionId));let sortURL=null;
 for(const anchor of table.querySelectorAll('a.sbc-solutions-sort'))try{const u=new URL(anchor.href||anchor.getAttribute('href'),origin);if(u.origin===origin&&/^\/27\/squad-building-challenges\/[^/]+\/\d+\/[^/]+\/?$/.test(u.pathname)&&u.searchParams.get('sort')===key+'_price'&&u.searchParams.get('order')==='asc'&&!u.username&&!u.password){sortURL=u.href;break;}}catch{}
 return {status:matches.length?'solutions-found':'solution-price-unavailable',selection:'lowest-listed-three',method:'challenge-platform-table',platform,sortURL,solutions:alternatives([...new Map(matches.map(s=>[s.solutionId,s])).values()],context),listedCount:rows.length,pricedCount:matches.length};
}
function solutions(document,context){
 if(access(document))return {status:'access-check'};
 const scoped=dedicated(document,context);if(scoped){if(scoped.status==='solutions-found'&&!scoped.solutions.length)scoped.status='solutions-exhausted';return scoped;}
 const pages=new Set();for(const a of document.querySelectorAll('a[href]'))try{const u=new URL(a.href||a.getAttribute('href'),origin);if(u.origin===origin&&/^\/27\/squad-building-challenges\/[^/]+\/\d+\/[^/]+\/?$/.test(u.pathname)&&names(context).includes(normalize(a.textContent)))pages.add(origin+u.pathname);}catch{}
 if(pages.size===1)return {status:'solutions-page-found',url:[...pages][0],solutions:[]};
 const wanted=names(context),matches=new Map();
 for(const a of document.querySelectorAll('a[href]'))try{
  const link=globalThis.FCSBCProvider.solutionURL(a.href||a.getAttribute('href')),row=a.closest('tr,[data-sbc-squad-row]');if(!row)continue;
  const sameChallenge=[...row.querySelectorAll('a[href]')].some(link=>wanted.includes(normalize(link.textContent)));if(!sameChallenge)continue;
  matches.set(link.solutionId,{url:link.url,solutionId:link.solutionId,name:a.textContent.trim(),price:rowPrice(row)});
 }catch{}
 const priced=[...matches.values()].filter(s=>s.price!=null).sort((a,b)=>a.price-b.price||a.solutionId.localeCompare(b.solutionId));
 return {status:priced.length?(alternatives(priced,context).length?'solutions-found':'solutions-exhausted'):matches.size?'solution-price-unavailable':'solutions-not-found',selection:'lowest-listed-three',solutions:alternatives(priced,context),listedCount:matches.size,pricedCount:priced.length};
}
const api={normalize,names,access,challenge,directory,solutions,price};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCDiscovery=api;
})();
