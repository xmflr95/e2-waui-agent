import {mkdtemp, readFile, rm, mkdir, writeFile, symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createBridgeServer} from '../scripts/bridge-server.mjs'
async function setup(t,args,inputFormat){
    const {server,token}=createBridgeServer({profiles:{default:{command:process.execPath,args:['-e',args],inputFormat}}})
    await new Promise(r=>server.listen(0,'127.0.0.1',r))
    t.after(()=>new Promise(r=>{server.closeAllConnections();server.close(r)}))
    return {url:`http://127.0.0.1:${server.address().port}`,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'}}
}
const body={profile:'default',messages:[{role:'user',content:'test'}]}
test('bridge authenticates; only configured commands, stdin JSON roundtrip',async t=>{
    const {url,headers}=await setup(t,"let s='';process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>console.log(JSON.stringify(JSON.parse(s))))")
    assert.equal((await fetch(url+'/health')).status,401)
    assert.equal((await fetch(url+'/chat',{method:'POST',body:JSON.stringify(body)})).status,401)
    assert.deepEqual((await (await fetch(url+'/health',{headers})).json()).profiles,['default'])
    assert.equal((await fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify({...body,command:'sh'})})).status,400)
    const result=await (await fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify(body)})).json()
    assert.deepEqual(JSON.parse(result.message.content),{messages:body.messages})
    assert.equal((await fetch(url+'/config/cli-profiles.example.json')).status,404)
    assert.equal((await fetch(url+'/.env')).status,404)
    assert.equal((await fetch(url+'/src/llm/createLlmClient.js')).status,200)
})
test('bridge bounds child execution and output',async t=>{
    const {url,headers}=await setup(t,'setInterval(()=>{},1000)')
    const result=await fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify({...body,timeoutMs:15})})
    assert.equal(result.status,502)
    assert.equal((await result.json()).error,'CLI timeout')
})
test('bridge rejects excessive output without reflecting it',async t=>{
    const {url,headers}=await setup(t,"process.stdout.write('x'.repeat(1100000))")
    const result=await fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify(body)})
    assert.equal(result.status,502)
    assert.equal((await result.json()).error,'CLI output limit exceeded')
})

test('server-side prompt profile flattens role messages for direct CLI stdin',async t=>{
    const {url,headers}=await setup(t,"let s='';process.stdin.setEncoding('utf8');process.stdin.on('data',c=>s+=c);process.stdin.on('end',()=>process.stdout.write(s))",'prompt')
    const messages=[{role:'system',content:'시스템 규칙'},{role:'user',content:'页面観察 한국어'}]
    const result=await (await fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify({...body,messages})})).json()
    assert.equal(result.message.content,'### SYSTEM\n시스템 규칙\n\n### USER\n页面観察 한국어\n')
    assert.equal((await fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify({...body,inputFormat:'prompt'})})).status,400)
})
test('only supported server-side input formats accepted',()=>{
    assert.throws(()=>createBridgeServer({profiles:{default:{command:'node',inputFormat:'shell'}}}),/Invalid server CLI profile/)
})

test('disconnect terminates the running CLI child',async t=>{
    const directory=await mkdtemp(join(tmpdir(),'waui-cli-test-'))
    t.after(()=>rm(directory,{recursive:true,force:true}))
    const pidFile=join(directory,'child.pid')
    const script=`require('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(process.pid));setInterval(()=>{},1000)`
    const {url,headers}=await setup(t,script)
    const controller=new AbortController()
    const request=fetch(url+'/chat',{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal})
    // Attach immediately so abort rejection is never unhandled.
    const rejection=assert.rejects(request,{name:'AbortError'})
    let pid
    for(let i=0;i<100 && !pid;i++){
        try{pid=Number(await readFile(pidFile,'utf8'))}catch{}
        if(!pid)await new Promise(r=>setTimeout(r,10))
    }
    assert.ok(pid,'fixture child started')
    controller.abort()
    await rejection
    let running=true
    for(let i=0;i<100 && running;i++){
        try{process.kill(pid,0)}catch(error){if(error.code==='ESRCH')running=false;else throw error}
        if(running)await new Promise(r=>setTimeout(r,10))
    }
    assert.equal(running,false,'disconnected request killed child')
})

async function staticServer(t, projectRoot) {
    const {server}=createBridgeServer({projectRoot})
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
    return `http://127.0.0.1:${server.address().port}`
}
test('generated root, static index and extension ZIP serve current build bytes',async t=>{
    const directory=await mkdtemp(join(tmpdir(),'waui-static-test-'))
    t.after(()=>rm(directory,{recursive:true,force:true}))
    await mkdir(join(directory,'build/static'),{recursive:true})
    await writeFile(join(directory,'build/install.html'),'<html>fresh build one</html>')
    await writeFile(join(directory,'build/static/index.html'),'<html>standalone static page</html>')
    const zip=Buffer.from([0x50,0x4b,0x03,0x04,0,255])
    await writeFile(join(directory,'build/static/extension.zip'),zip)
    const url=await staticServer(t,directory)
    const first=await fetch(url+'/')
    assert.equal(first.headers.get('content-type'),'text/html')
    assert.equal(first.headers.get('cache-control'),'no-store')
    assert.equal(await first.text(),'<html>fresh build one</html>')
    await writeFile(join(directory,'build/install.html'),'<html>fresh build two</html>')
    assert.equal(await (await fetch(url+'/')).text(),'<html>fresh build two</html>')
    for(const path of ['/build/static','/build/static/','/build/static/index.html']) {
        assert.equal(await (await fetch(url+path)).text(),'<html>standalone static page</html>')
    }
    const download=await fetch(url+'/build/static/extension.zip')
    assert.equal(download.headers.get('content-type'),'application/zip')
    assert.deepEqual(Buffer.from(await download.arrayBuffer()),zip)
    const head=await fetch(url+'/build/static/extension.zip',{method:'HEAD'})
    assert.equal(head.status,200)
    assert.equal(await head.text(),'')
})
test('missing generated root explains build and static routes cannot expose configuration',async t=>{
    const directory=await mkdtemp(join(tmpdir(),'waui-static-security-'))
    t.after(()=>rm(directory,{recursive:true,force:true}))
    await mkdir(join(directory,'build/static'),{recursive:true})
    await mkdir(join(directory,'config'))
    await writeFile(join(directory,'config/secret.txt'),'private-test-value')
    await writeFile(join(directory,'.env'),'private-test-value')
    await symlink(join(directory,'config/secret.txt'),join(directory,'build/static/leak.txt'))
    const url=await staticServer(t,directory)
    const missing=await fetch(url+'/')
    assert.equal(missing.status,404)
    assert.match((await missing.json()).error,/npm run build/)
    for(const path of ['/config/secret.txt','/.env','/build/static/leak.txt','/build/static/%2e%2e%2f%2e%2e%2fconfig/secret.txt','/build/static/.env']) {
        const response=await fetch(url+path)
        assert.equal(response.status,404,path)
        assert.ok(!(await response.text()).includes('private-test-value'),path)
    }
})
