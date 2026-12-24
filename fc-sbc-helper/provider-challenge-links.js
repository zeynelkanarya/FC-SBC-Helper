/* Verified source references are data, not guessed EA-to-provider ID mappings. */
(()=>{
const verified=[{game:27,title:'Scary Candy',expectedPlayers:6,url:'https://www.futbin.com/27/squad-building-challenge/73'}];
const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function valid(record){try{const u=new URL(record.url);return record.game===27&&Number.isInteger(record.expectedPlayers)&&record.expectedPlayers>=1&&record.expectedPlayers<=11&&u.origin==='https://www.futbin.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/27\/squad-building-challenge\/\d+$/.test(u.pathname);}catch{return false;}}
function resolve(context,records=[]){const matches=[...verified,...records].filter(r=>valid(r)&&key(r.title)===key(context.title)&&r.expectedPlayers===context.expectedPlayers),urls=new Set(matches.map(r=>r.url));return urls.size===1?[...urls][0]:null;}
const api={resolve,valid};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCChallengeLinks=api;
})();
