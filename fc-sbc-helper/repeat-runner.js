(()=>{
function create({send,pause=ms=>new Promise(r=>setTimeout(r,ms)),onProgress=()=>{}}){
 let running=false,stopped=false;
 async function run(input){
  if(running)return {status:'execution-busy'};
  if(!Number.isSafeInteger(input.count)||input.count<1||input.count>100)return {status:'repeat-count-invalid'};
  running=true;stopped=false;
  const report={type:'repeat-execution',status:'starting',requested:input.count,completed:0,spent:0,iterations:[]};
  try{
   onProgress(report);
   report.initialScreen=input.initialScreen;
   const started=await send('repeat-start',input);report.start=started;
   if(started.status==='repeat-screen-unavailable'&&input.challengeId){
    for(let i=0;i<5;i++){
     await pause(500);
     if(stopped)throw Error('cancelled');
     const screen=await send('status');
     if(!screen.challengeId)continue;
     if(String(screen.challengeId)!==String(input.challengeId))throw Error('challenge-changed');
     report.start=await send('repeat-start',input);
     break;
    }
    Object.assign(started,report.start);
   }
   if(started.status!=='repeat-ready')throw Error(started.status);
   report.title=started.title;report.challengeId=started.challengeId;
   for(let i=0;i<input.count;i++){
    if(stopped)throw Error('cancelled');
    report.status='repeat-working';onProgress(report);
    const result=await send('repeat-step',{repeatToken:started.repeatToken});
    report.iterations.push(result);report.completed=result.completed??report.completed;report.spent=result.spent??report.spent;
    report.status=result.status;onProgress(report);
    if(!['repeat-submitted','repeat-complete'].includes(result.status))throw Error(result.status);
    if(result.status==='repeat-complete')break;
    if(i+1<input.count)await pause(2000);
   }
   if(stopped)throw Error('cancelled');
   if(report.completed!==input.count)throw Error('repeat-count-mismatch');
   report.status='repeat-complete';
  }catch(error){report.status=error.message||'repeat-response-unknown';}
  finally{
   if(report.start?.status==='repeat-ready')try{await send('cancel');}catch{}
   running=false;onProgress(report);
  }
  return report;
 }
 async function cancel(){stopped=true;await send('cancel');}
 return {run,cancel,get running(){return running;}};
}
const api={create};if(typeof module!=='undefined')module.exports=api;else globalThis.FCSBCRepeatRunner=api;
})();
