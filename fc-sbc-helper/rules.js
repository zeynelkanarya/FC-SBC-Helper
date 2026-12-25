/* Shared conservative Turkish/English reader. Repeated UI copies are deduplicated. */
(()=>{
const specs=[['totw','(?:Haftanın Takımı|Team of the Week)(?:\\s*\\(TOTW\\))?|TOTW(?: Players)?'],['leagues','Kadrodaki Lig Sayısı|Leagues'],['nations','Kadrodaki Uyruk Sayısı|Nationalities'],['clubs','Kadrodaki Kulüp Sayısı|Clubs'],['sameLeague','Aynı Lig oyuncusu|Same League Count'],['sameNation','Aynı Ülkeler/Bölgeler oyuncusu|Same Nation Count'],['sameClub','Aynı Kulüp oyuncusu|Same Club Count'],['rating','Takım Reytingi|Squad Rating'],['chemistry','Toplam Kimya|Team Chemistry|Total Chemistry'],['players','Kadrodaki Oyuncu Sayısı|# of players in (?:the )?squad|Number of players in (?:the )?squad|Squad Size'],['rare','Nadir Oyuncular|Rare Players'],['silver','Gümüş|Silver'],['bronze','Bronz|Bronze'],['gold','Altın|Gold']];
const operators='Tam(?: Olarak)?|Mutlak|Exactly|Exact|Min\\.?|Maks\\.?|Max\\.?';
const qualityLabels='Oyuncu Kalitesi|Player Quality|Player Level';
const op=value=>/^min/i.test(value)?'min':/^(max|maks)/i.test(value)?'max':'exact';
const qualityKey=value=>({'altın':'gold',altin:'gold',gold:'gold',gumus:'silver',silver:'silver',bronz:'bronze',bronze:'bronze'})[String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()]||value;
const knownLabel=new RegExp('^(?:'+specs.map(s=>s[1]).join('|')+'|'+qualityLabels+')\\s*:','i');
function isRequirementLine(line){return knownLabel.test(line)||/:\s*(?:Mutlak|Tam|Exactly|Exact|Min\.?|Maks\.?|Max\.?)\b/i.test(line);}
function parse(text){
 const requirements=[],unknownLines=[],seen=new Set();
 const lines=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const add=rule=>{const key=JSON.stringify([rule.key,rule.operator,rule.key==='quality'?qualityKey(rule.value):rule.value]);if(!seen.has(key)){seen.add(key);requirements.push(rule);}};
 for(let i=0;i<lines.length;i++){
  const line=lines[i];let matched=false;
  for(const [key,label] of specs){
   const re=new RegExp('^(?:'+label+')\\s*:\\s*(?:('+operators+')\\s*)?(\\d+)(?:\\s*(?:Oyuncu|Players?))?\\s*$','i');
   let source=line,m=source.match(re);
   if(!m&&/:\s*$/.test(line)&&lines[i+1]){source=line+' '+lines[i+1];m=source.match(re);}
   if(!m)continue;
   add({key,operator:m[1]?op(m[1]):key==='players'?'exact':'unknown',value:Number(m[2]),source});matched=true;if(source!==line)i++;break;
  }
  if(!matched){
   const re=new RegExp('^(?:'+qualityLabels+')\\s*:\\s*(?:('+operators+')\\s*)?(Bronz|Gümüş|Altın|Bronze|Silver|Gold)\\s*$','i');
   let source=line,q=source.match(re);if(!q&&/:\s*$/.test(line)&&lines[i+1]){source=line+' '+lines[i+1];q=source.match(re);}
   if(q){add({key:'quality',operator:q[1]?op(q[1]):'unknown',value:q[2],source});if(source!==line)i++;}
   else if(line.includes(':')&&!/^(?:Bitmesine Kalan Süre|Time Remaining|Expires in)\s*:/i.test(line))unknownLines.push(line);
  }
 }
 const unknown=[...new Set(unknownLines)],unparsedRequirements=unknown.filter(isRequirementLine);
 return {requirements,unknownLines:unknown,unparsedRequirements,matchedCount:requirements.length,status:unparsedRequirements.length?'unparsed-requirements':requirements.length?'requires-review':'unavailable',note:'Metinden okundu; desteklenmeyen koşullar olabilir. Görevin tamamı doğrulanmış değildir.'};
}
const api={parse,isRequirementLine};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCRules=api;
})();
