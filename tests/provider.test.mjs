import test from 'node:test'
import assert from 'node:assert/strict'
import {createLlmClient,parsePlannedAction} from '../src/llm/createLlmClient.js'
const settings = {endpoint:'http://localhost:11434',model:'demo',bridgeUrl:'http://127.0.0.1:4173',bridgeToken:'secret',apiKey:'secret',cliProfile:'default',timeoutMs:100}
const envelope = {requirements:[{id:'r1',source:'task',goal:'answer',kind:'answer',operation:'none'}],focus:'r1',fulfills:false,action:{actionType:'complete',statusSummary:'done',evidence:['t0']}}
const plan = {actionType:'complete',statusSummary:'done',evidence:['task finished']}
test('strict fenced JSON validation', () => {
    assert.deepEqual(parsePlannedAction('```json\n'+JSON.stringify(plan)+'\n```'),plan)
    for(const bad of [{...plan,actionType:'unknown'},{actionType:'type_text',statusSummary:'x',targetIndex:0},{...plan,command:'oops'},{actionType:'navigate',statusSummary:'x',url:'javascript:alert(1)'}]) assert.throws(()=>parsePlannedAction(JSON.stringify(bad)))
})
for(const provider of ['ollama','api','cli']) test(`${provider} plans and checks connection with proper protocol`,async t=>{
    const calls=[]
    t.mock.method(globalThis,'fetch',async(url,init)=>{calls.push({url,init});return {ok:true,json:async()=>url.endsWith('/health')?{ok:true,profiles:['default']}:provider==='api'?{choices:[{message:{content:JSON.stringify(envelope)}}]}:{message:{content:JSON.stringify(envelope)}}}})
    const client=createLlmClient({...settings,provider})
    assert.equal((await client.planSinglePageAction('task','page')).action.actionType,'inspect')
    assert.equal((await client.testConnection()).ok,true)
    assert.equal(calls.length,2)
    assert.equal(calls[0].init.redirect,'error')
    assert.ok(calls[0].url.endsWith(provider==='api'?'/chat/completions':provider==='cli'?'/chat':'/api/chat'))
    if(provider!=='ollama')assert.equal(calls[0].init.headers.Authorization,'Bearer secret')
})
test('no retry; upstream errors cannot leak credentials',async t=>{
    let calls=0
    t.mock.method(globalThis,'fetch',async()=>{calls++;throw new Error('secret')})
    await assert.rejects(createLlmClient({...settings,provider:'api'}).planSinglePageAction('x','y'),error=>!error.message.includes('secret'))
    assert.equal(calls,1)
})
test('file-origin Ollama failure explains the browser origin without claiming the server is down',async t=>{
    const original=Object.getOwnPropertyDescriptor(globalThis,'location')
    Object.defineProperty(globalThis,'location',{configurable:true,value:{protocol:'file:',origin:'null'}})
    t.after(()=>{if(original)Object.defineProperty(globalThis,'location',original);else delete globalThis.location})
    t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('Failed to fetch secret')})
    await assert.rejects(createLlmClient({...settings,provider:'ollama'}).testConnection(),error=>error.message.includes('파일 출처(null)')&&!error.message.includes('secret'))
})
test('timeout and cancellation abort fetch',async t=>{
    t.mock.method(globalThis,'fetch',async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted')))))
    await assert.rejects(createLlmClient({...settings,timeoutMs:5}).testConnection(),/초과/)
    const controller=new AbortController();controller.abort('stop')
    await assert.rejects(createLlmClient(settings).testConnection({cancellationSignal:controller.signal}),{name:'AbortError'})
})

test('bounded metadata and completion evidence are validated', () => {
    const action = {...plan, evaluation:{previousAction:'success',evidence:'task finished'}, memory:'remember',nextGoal:'done'}
    assert.deepEqual(parsePlannedAction(JSON.stringify(action)),action)
    for (const bad of [
        {...plan,evidence:[]}, {...plan,evidence:['']}, {...plan,evidence:['x'.repeat(301)]},
        {actionType:'complete',statusSummary:'done'}, {...plan,memory:'x'.repeat(2001)},
        {...plan,nextGoal:'x'.repeat(501)}, {...plan,evaluation:{previousAction:'madeup',evidence:'x'}},
        {...plan,evaluation:{previousAction:'success'}}, {...plan,evaluation:[]},
    ]) assert.throws(() => parsePlannedAction(JSON.stringify(bad)))
})

test('CLI known error details are helpful and arbitrary upstream errors stay private',async t=>{
    let error='CLI executable could not start'
    t.mock.method(globalThis,'fetch',async()=>({ok:false,status:502,json:async()=>({error})}))
    const client=createLlmClient({...settings,provider:'cli'})
    await assert.rejects(client.planSinglePageAction('x','y'),/설치 여부/)
    error='secret payload from untrusted server'
    await assert.rejects(client.planSinglePageAction('x','y'),failure=>!failure.message.includes('secret'))
})

test('target indices are strictly one-based',()=>{
    for(const targetIndex of [-1,0,1.5,'1']) assert.throws(()=>parsePlannedAction(JSON.stringify({actionType:'click_element',statusSummary:'click',targetIndex})))
    assert.equal(parsePlannedAction(JSON.stringify({actionType:'click_element',statusSummary:'click',targetIndex:1})).targetIndex,1)
})
test('Ollama budgets context/output while API omits model-specific options',async t=>{
    const requests=[]
    t.mock.method(globalThis,'fetch',async(url,init)=>{
        requests.push(JSON.parse(init.body))
        return {ok:true,json:async()=>url.includes('/api/chat')?{message:{content:JSON.stringify(envelope)}}:{choices:[{message:{content:JSON.stringify(envelope)}}]}}
    })
    await createLlmClient({...settings,provider:'ollama'}).planSinglePageAction('x','y')
    await createLlmClient({...settings,provider:'api'}).planSinglePageAction('x','y')
    assert.deepEqual(requests[0].options,{temperature:0,num_ctx:16384,num_predict:800})
    assert.equal('temperature' in requests[1],false)
    assert.equal('options' in requests[1],false)
})

test('connection probe honors explicit thinking-off and uses a small output budget',async t=>{
 let body
 t.mock.method(globalThis,'fetch',async(_url,init)=>{body=JSON.parse(init.body);return{ok:true,json:async()=>({message:{content:'{"ok":true}'}})}})
 await createLlmClient({...settings,provider:'ollama',reasoningMode:'off'}).testConnection()
 assert.equal(body.think,false);assert.equal(body.options.num_predict,32)
})
