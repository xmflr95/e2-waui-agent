import {createServer} from 'node:http'
import {readFile,writeFile,mkdir,mkdtemp,rm,cp} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const root=resolve(import.meta.dirname,'..'),live=process.argv.includes('--live'),requests=[],reports=[]
let inputMode='compact',scenario='search',extensionId=null
const server=createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*')
 if(req.method==='OPTIONS'){res.end();return}
 if(req.url==='/build/waui-agent.js'){res.setHeader('Content-Type','text/javascript');res.end(await readFile(join(root,'build/waui-agent.js')));return}
 if(req.url==='/api/chat'){
  try {
   let raw='';for await(const c of req)raw+=c
   const body=JSON.parse(raw);let payload;try{payload=JSON.parse(body.messages.at(-1).content)}catch{payload={ORIGINAL_TASK:body.messages.at(-1).content}};const start=performance.now()
   let data
   if(live){const response=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:raw,signal:AbortSignal.timeout(90000)});data=await response.json()}
   else {
    if(body.format?.properties?.requirements){data={message:{content:JSON.stringify({requirements:scenario==='read'?[{goal:'answer',kind:'answer',operation:'none'}]:[{goal:'fill requested field',kind:'action',operation:'type_text'},{goal:'activate requested control',kind:'action',operation:'click_element'}]})}}}
    else if(body.format?.properties?.remaining){data={message:{content:JSON.stringify({remaining:[],summary:'Requested actions completed.'})}}}
    else {
    const requirements=payload.requirements.length?null:(scenario==='read'?[{id:'r1',source:payload.ORIGINAL_TASK,goal:'answer',kind:'answer',operation:'none'}]:[{id:'r1',source:payload.ORIGINAL_TASK,goal:'fill requested field',kind:'action',operation:'type_text'},{id:'r2',source:payload.ORIGINAL_TASK,goal:'activate requested control',kind:'action',operation:'click_element'}])
    const focus=payload.focus || (payload.requirements.length?'done':'r1')
    let selected
    if(focus==='done')selected={actionType:'complete',statusSummary:'Requested actions completed.',evidence:payload.recent.map(r=>r.id)}
    else if(scenario==='read')selected=payload.proofs.some(p=>p.id==='t0')?{actionType:'complete',statusSummary:'Delivery takes 3 days.',evidence:['t0']}:{actionType:'inspect',scope:'text',query:'',cursor:0}
    else {const target=payload.elements.find(e=>focus==='r1'?e.role==='input':e.role==='button');selected=focus==='r1'?{actionType:'type_text',targetIndex:target.id,inputText:scenario==='search'?'Stoke':'Mira'}:{actionType:'click_element',targetIndex:target.id}}
    const action={requirements,focus,fulfills:scenario!=='read',action:selected}
    data={message:{content:JSON.stringify(action.action)}}
    }
   }
   requests.push({inputMode,inputChars:body.messages.reduce((n,m)=>n+m.content.length,0),bodyBytes:Buffer.byteLength(raw),elapsedMs:performance.now()-start,inputTokens:data.prompt_eval_count,outputTokens:data.eval_count,output:data.message?.content})
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));return
  }catch(e){res.statusCode=500;res.end(JSON.stringify({error:e.message}));return}
 }
 res.setHeader('Content-Type','text/html')
 res.end(`<!doctype html><meta charset="utf-8"><title>Generic fixture</title><main><h1>${scenario==='read'?'Delivery information':'Workspace'}</h1><p>Delivery takes 3 days.</p><form onsubmit="event.preventDefault();window.submissions++;document.querySelector('#result').textContent=document.querySelector('#field').value"><label>${scenario==='search'?'検索語':'Display name'}<input id="field"></label><button id="code" type="submit">${scenario==='search'?'検索':'Apply'}</button></form><p id="result"></p></main><script>window.submissions=0;window.inputs=0;document.querySelector('#field').oninput=()=>window.inputs++</script>`)

})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const origin=`http://127.0.0.1:${server.address().port}`,profile=await mkdtemp(join(tmpdir(),'e2-single-'))
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--enable-unsafe-extension-debugging','--no-first-run','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']})
let socket,id=0;const pending=new Map()
try {
    const ws=await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(new Error('Chrome startup timeout')),15000);chrome.stderr.on('data',chunk=>{text+=chunk;const m=text.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(timer);resolve(m[1])}});chrome.on('error',reject)})
    socket=new WebSocket(ws);await new Promise(r=>socket.addEventListener('open',r,{once:true}))
    socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(!m.id)return;const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result)})
    const call=(method,params={},session)=>new Promise((resolve,reject)=>{const current=++id,timer=setTimeout(()=>{pending.delete(current);reject(new Error(`CDP timeout ${method}`))},360000);pending.set(current,{resolve,reject,timer});socket.send(JSON.stringify({id:current,method,params,...(session?{sessionId:session}:{})}))})
    const evaluate=async(session,expression)=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true},session);if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value}
    const wait=async(session,expression)=>{for(let n=0;n<150;n++){if(await evaluate(session,expression))return;await new Promise(r=>setTimeout(r,40))}throw new Error(`Wait failed ${expression}`)}

 for(const name of ['search','profile','read']) {
  scenario=name;const start=requests.length
  const target=await call('Target.createTarget',{url:origin}),session=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId
  await wait(session,'document.readyState==="complete" && !!document.querySelector("#field")')
  const settings={speedMode:'fast',provider:'ollama',endpoint:origin,model:process.env.WAUI_LIVE_MODEL || 'hermes3:8b',reasoningMode:process.env.WAUI_REASONING_MODE || 'default',maxSteps:6,timeoutMs:90000}
  let runner=session,runnerTarget
  if(process.argv.includes('--extension')){
   if(!extensionId){
    const path=join(profile,'extension');await cp(join(root,'build/extension'),path,{recursive:true})
    const manifest=JSON.parse(await readFile(join(path,'manifest.json'),'utf8'));manifest.host_permissions=['http://127.0.0.1/*'];await writeFile(join(path,'manifest.json'),JSON.stringify(manifest))
    extensionId=(await call('Extensions.loadUnpacked',{path})).id
    await new Promise(r=>setTimeout(r,500))
   }
   const tab=(await call('Target.getTargets',{filter:[{type:'tab',exclude:false}]})).targetInfos.find(t=>t.url===origin+'/')
   await call('Extensions.triggerAction',{id:extensionId,targetId:tab.targetId})
   for(let i=0;i<100;i++){runnerTarget=(await call('Target.getTargets')).targetInfos.find(t=>t.url.includes(extensionId+'/runner.html'));if(runnerTarget)break;await new Promise(r=>setTimeout(r,40))}
   assert.ok(runnerTarget,'side panel opened');runner=(await call('Target.attachToTarget',{targetId:runnerTarget.targetId,flatten:true})).sessionId
   await wait(runner,'!!window.__wauiAgentApplication')
   await evaluate(runner,`chrome.storage.local.set({wauiSettings:${JSON.stringify(settings)}})`)
   await call('Page.reload',{},runner)
  }else{
   await evaluate(session,`localStorage.setItem('waui-agent-settings-v2',JSON.stringify(${JSON.stringify(settings)}));var s=document.createElement('script');s.src='/build/waui-agent.js';document.head.append(s)`)
  }
  await wait(runner,'!!window.__wauiAgentApplication');await evaluate(runner,'window.__wauiAgentApplication.ready')
  const task=scenario==='search'?'검색 창에 "Stoke" 입력 후 "検索"버튼 클릭':scenario==='profile'?'Enter Mira as the display name, then press Apply.':'배송에는 며칠이 걸리는지 알려줘.'
  const result=await evaluate(runner,`window.__wauiAgentApplication.runTask(${JSON.stringify(task)})`)
  const actual=await evaluate(session,'({submissions:window.submissions,inputs:window.inputs,value:document.querySelector("#field").value,result:document.querySelector("#result").textContent})')
  reports.push({scenario,task,actual,result,verified:result.status==='complete' && (scenario==='read'?actual.submissions===0 && /3/.test(result.message):actual.submissions===1 && actual.value===(scenario==='search'?'Stoke':'Mira')),requests:requests.slice(start)})
  console.log(JSON.stringify({scenario,status:result.status,calls:result.metrics.modelCalls,ms:Math.round(result.metrics.totalMs),message:result.message,actual}))
  if(!live){assert.equal(result.status,'complete');assert.equal(actual.submissions,scenario==='read'?0:1);if(scenario!=='read')assert.equal(actual.value,scenario==='search'?'Stoke':'Mira');else assert.match(result.message,/3/)}
  if(runnerTarget)await call('Target.closeTarget',{targetId:runnerTarget.targetId})
  await call('Target.closeTarget',{targetId:target.targetId})
 }
 assert.ok(reports.every(r=>r.verified),'One or more semantic browser outcomes failed; inspect saved report')
}finally{
 await mkdir(join(root,'build/qa'),{recursive:true});await writeFile(join(root,`build/qa/general-${live?'live':process.argv.includes('--extension')?'extension':'browser'}.json`),JSON.stringify({live,reports,requests},null,2))
 for(const p of pending.values())clearTimeout(p.timer)
 socket?.close();chrome.kill('SIGTERM');chrome.stderr.destroy();chrome.unref();server.closeAllConnections();server.close()
 await new Promise(r=>setTimeout(r,300));await rm(profile,{recursive:true,force:true}).catch(()=>{})
}
