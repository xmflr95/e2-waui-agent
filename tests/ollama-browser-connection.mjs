// Real file installer anchor click and local Ollama diagnostics; no chat/model invocation.
import { spawn } from 'node:child_process'
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const root=resolve(import.meta.dirname,'..'),profile=await mkdtemp(join(tmpdir(),'waui-connection-'))
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']})
const testModel = process.argv.includes('--test-model')
let socket,sessionId,id=0;const pending=new Map(),logs=[],failures=[]
try{
 const endpoint=await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(Error('Chrome timeout')),15000);chrome.stderr.on('data',data=>{text+=data;const m=text.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(timer);resolve(m[1])}});chrome.on('error',reject)})
 socket=new WebSocket(endpoint);await new Promise(r=>socket.addEventListener('open',r,{once:true}))
 socket.addEventListener('message',({data})=>{const m=JSON.parse(data);if(m.method==='Log.entryAdded')logs.push(m.params.entry);if(m.method==='Network.loadingFailed')failures.push(m.params);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result)}})
 const call=(method,params={},session=sessionId)=>new Promise((resolve,reject)=>{const next=++id;pending.set(next,{resolve,reject});socket.send(JSON.stringify({id:next,method,params,...(session?{sessionId:session}:{})}))})
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value}
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return true;await new Promise(r=>setTimeout(r,50))}return false}
 const target=await call('Target.createTarget',{url:pathToFileURL(join(root,'build/install.html')).href},null);sessionId=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true},null)).sessionId
 await call('Log.enable');await call('Network.enable');await call('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false})
 assert.ok(await wait(`!!document.querySelector('#bookmarklet')`))
 const originalUrl=await evaluate('location.href')
 await evaluate(`document.querySelector('#bookmarklet').click()`)
 const anchorLaunched=await wait(`!!window.__wauiAgentApplication`)
 if(anchorLaunched)await evaluate('window.__wauiAgentApplication.ready')
 const browserRequests=await evaluate(`(async()=>{const out={origin:location.origin};for(const [name,headers] of [['simple',{}],['preflight',{'Content-Type':'application/json'}]]){try{const r=await fetch('http://127.0.0.1:11434/api/version',{headers,signal:AbortSignal.timeout(5000)});out[name]={status:r.status,body:await r.text()}}catch(e){out[name]={error:e.name+': '+e.message}}}return out})()`)
 if(anchorLaunched)await evaluate(`document.querySelector('[data-waui-agent-host]').shadowRoot.querySelector('[data-role="settings-toggle"]').click()`)
 let connectionMessage=null
 if(anchorLaunched&&testModel){
  await evaluate(`(()=>{const r=document.querySelector('[data-waui-agent-host]').shadowRoot;r.querySelector('[name="timeoutMs"]').value='120000';r.querySelector('[data-role="test"]').click()})()`)
  for(let i=0;i<250;i++){connectionMessage=await evaluate(`document.querySelector('[data-waui-agent-host]').shadowRoot.querySelector('[data-role="settings-message"]').textContent`);if(connectionMessage!=='연결 확인 중…')break;await new Promise(r=>setTimeout(r,500))}
 }
 await mkdir(join(root,'build/qa'),{recursive:true});await writeFile(join(root,'build/qa/ollama-file-connection.png'),Buffer.from((await call('Page.captureScreenshot')).data,'base64'))
 const proof={modelCalled:testModel,connectionMessage,installerAnchorClicked:true,anchorLaunched,originalUrl,currentUrl:await evaluate('location.href'),browserRequests,unsafeFileNavigationReproduced:logs.some(l=>/Unsafe attempt|unique.*origins/i.test(l.text)),logs,failures}
 await writeFile(join(root,'build/qa/ollama-file-connection.json'),JSON.stringify(proof,null,2));console.log(JSON.stringify(proof,null,2))
}finally{socket?.close();chrome.kill('SIGTERM');chrome.stderr.destroy();chrome.unref();await new Promise(r=>setTimeout(r,300));await rm(profile,{recursive:true,force:true}).catch(()=>{})}
