(()=>{
function read(document,parse,native){
 const headings=[...document.querySelectorAll('.ut-sbc-challenge-view h1,.ut-navigation-bar-view .title,h1')].filter(e=>e.getClientRects().length);
 let title=headings[0]?.textContent.trim().slice(0,120)||null;const report=parse(document.body.innerText);
 if(native?.challengeId&&native.title&&Number.isInteger(native.requiredPlayers)&&native.requiredPlayers>=1&&native.requiredPlayers<=11){
  title=native.title.trim().slice(0,120);
  report.requirements=report.requirements.filter(rule=>rule.key!=='players');
  report.requirements.push({key:'players',operator:'exact',value:native.requiredPlayers,source:'ea-native'});
 }
 if(!title||!report.requirements.some(r=>r.key==='players'))return {status:'challenge-unavailable'};
 const rules=report.requirements.map(r=>({key:r.key,operator:r.operator,value:r.value})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const key=JSON.stringify({game:27,title,rules,unparsed:report.unparsedRequirements||[]});
 return {status:'preview-context',game:27,title,key,requirements:report,bindingStatus:'fingerprint-only',purchaseReady:false};
}
const api={read};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCChallenge=api;
})();
