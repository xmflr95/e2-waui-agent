import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createTabAdapter, originPermission } from '../extension/tab-adapter.js'
function mock() {
    const calls = []
    const api = {
        tabs: { get: async () => ({ url: 'https://example.org/path' }), sendMessage: async (_, message) => {
            calls.push(message)
            return { ok: true, value: message.kind === 'observe' ? { observationId: 'fresh' } : { success: true } }
        } },
        scripting: { executeScript: async value => calls.push(value) },
        permissions: { contains: async () => false, request: async value => { calls.push(value); return true } },
        storage: { local: { set: async value => calls.push({ local: value }), get: async () => ({}) }, session: { setAccessLevel: async value => calls.push(value), set: async value => calls.push({ session: value }), get: async () => ({}) } },
    }
    return { api, calls }
}
test('fresh observation reinjects isolated script and keeps maps out of adapter', async () => {
    const { api, calls } = mock(); const adapter = createTabAdapter(api, 12)
    await adapter.observe(20); await adapter.observe(20)
    assert.equal(calls.filter(c => c.world === 'ISOLATED').length, 2)
    assert.equal(calls[0].target.tabId, 12)
})
test('saved keys live only in trusted session storage', async () => {
    const { api, calls } = mock()
    await createTabAdapter(api, 1).saveSettings({ provider: 'api', endpoint: 'https://api.example.com/v1', apiKey: 'secret', bridgeToken: 'token' })
    assert.deepEqual(calls.find(c => c.origins).origins, ['https://api.example.com/*'])
    assert.ok(!JSON.stringify(calls.find(c => c.local)).includes('secret'))
    assert.equal(calls.find(c => c.session).session.wauiSecrets.apiKey, 'secret')
    assert.ok(calls.some(c => c.accessLevel === 'TRUSTED_CONTEXTS'))
})
test('lost action response is never replayed after navigation', async () => {
    const { api } = mock(); let count = 0
    api.tabs.sendMessage = async () => { count++; throw new Error('The message port closed before a response was received.') }
    assert.equal((await createTabAdapter(api, 1).execute({ actionType: 'click_element' }, { observationId: 'x' })).success, true)
    assert.equal(count, 1)
})
test('abort reaches content bridge action controller', async () => {
    const { api, calls } = mock(); let resolve
    api.tabs.sendMessage = (_, message) => { calls.push(message); return message.kind === 'execute' ? new Promise(r => { resolve = r }) : Promise.resolve({ ok: true }) }
    const controller = new AbortController()
    const pending = createTabAdapter(api, 1).execute({}, {}, { signal: controller.signal })
    controller.abort(); resolve({ ok: false, error: '중지됨' })
    await assert.rejects(pending, { name: 'AbortError' })
    assert.ok(calls.some(c => c.kind === 'cancel'))
})
test('restricted pages and permission refusal have actionable errors', async () => {
    assert.throws(() => originPermission('chrome://extensions'), /http\/https/)
    assert.equal(originPermission('http://127.0.0.1:11434/api/chat'), 'http://127.0.0.1/*')
    const { api } = mock(); api.permissions.request = async () => false
    await assert.rejects(createTabAdapter(api, 1).saveSettings({ endpoint: 'http://localhost:1234' }), /권한이 거부/)
})
test('navigation loading is awaited and observation cancellation stops injection', async () => {
    const { api, calls } = mock(); let reads = 0
    api.tabs.get = async () => ({ url: 'https://example.org', status: reads++ === 0 ? 'loading' : 'complete' })
    await createTabAdapter(api, 1).observe(10)
    assert.equal(reads, 2)
    const controller = new AbortController(); controller.abort()
    await assert.rejects(createTabAdapter(api, 1).observe(10, {signal:controller.signal}), {name:'AbortError'})
    assert.equal(calls.filter(c=>c.world==='ISOLATED').length,1)
})
test('missing receiver is an error and permission diagnostics omit URL secrets', async () => {
    const { api } = mock()
    api.tabs.sendMessage = async () => {throw new Error('Could not establish connection. Receiving end does not exist.')}
    await assert.rejects(createTabAdapter(api,1).execute({},{}),/Receiving end/)
    api.tabs.get = async () => ({url:'https://user:pass@example.org/path?token=secret#hash'})
    api.scripting.executeScript = async () => {throw new Error('browser raw secret')}
    await assert.rejects(createTabAdapter(api,1).observe(), error => !/secret|pass|token|hash|path/.test(error.message) && /example.org/.test(error.message))
})
test('all-site access requires one explicit broad permission request', async () => {
    const {api,calls}=mock();const adapter=createTabAdapter(api,1)
    await adapter.beforeRun({endpoint:'http://localhost:11434',siteAccess:'all'})
    assert.deepEqual(calls.filter(c=>c.origins),[{origins:['http://*/*','https://*/*']}])
    await adapter.saveSettings({endpoint:'http://localhost:11434',siteAccess:'all'})
    assert.deepEqual(calls.filter(c=>c.origins).at(-1),{origins:['http://*/*','https://*/*']})
})

test('feedback cleanup uses dedicated message and tolerates a closed receiver', async () => {
    const {api,calls}=mock()
    const adapter=createTabAdapter(api,1)
    await adapter.clearFeedback()
    assert.deepEqual(calls.at(-1),{channel:'waui-dom-v1',kind:'clear-feedback'})
    api.tabs.sendMessage=async()=>{throw new Error('message channel closed')}
    await assert.doesNotReject(adapter.clearFeedback())
})

test('content bridge shares feedback, aborts before action, and reuses injection listeners',async()=>{
    const source=(await readFile(new URL('../extension/content-bridge.js',import.meta.url),'utf8')).replace(/^import .*$/gm,'')
    const listeners=new Set(), events=new Map(), records=[]
    const sender={id:'test-extension'}
    const feedback={
        beforeAction(target,{signal}){
            records.push('before')
            return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('stopped','AbortError')),{once:true}))
        },
        afterAction(){records.push('after')},clear(){records.push('clear')},dispose(){records.push('dispose')},
    }
    const context=vm.createContext({
        AbortController,DOMException,document:{},crypto:{randomUUID:()=> 'observation'},
        chrome:{runtime:{id:sender.id,onMessage:{addListener:listener=>listeners.add(listener),removeListener:listener=>listeners.delete(listener)}}},
        addEventListener:(type,listener)=>events.set(type,listener),removeEventListener:type=>events.delete(type),
        createPageObservation:()=>({pageObservationText:'page',observedElementCount:1,fingerprint:'fingerprint',interactiveElementsByIndex:new Map()}),
        createActionFeedback:()=>{records.push('create');return feedback},
        createPlannedPageActionExecutor:delegate=>({async executePlannedPageAction(action,map,{signal}){
            await delegate.beforeAction({}, {actionType:action.actionType,signal})
            if(signal.aborted)throw new DOMException('stopped','AbortError')
            records.push('actual action')
            delegate.afterAction({}, {actionType:action.actionType,success:true})
            return {success:true}
        }}),
    })
    const inject=()=>vm.runInContext(`(()=>{${source}\n})()`,context)
    inject();inject()
    assert.equal(listeners.size,1)
    assert.equal(records.includes('create'),false,'feedback stays lazy until action')
    const dispatch=(message)=>new Promise(resolve=>[...listeners][0]({channel:'waui-dom-v1',...message},sender,resolve))
    await dispatch({kind:'observe'})
    const execution=dispatch({kind:'execute',action:{actionType:'click_element'},observationId:'observation'})
    assert.ok(records.includes('before'))
    await dispatch({kind:'cancel'})
    assert.equal((await execution).ok,false)
    assert.equal(records.includes('actual action'),false)
    await dispatch({kind:'clear-feedback'})
    assert.ok(records.filter(record=>record==='clear').length>=2)
    events.get('pagehide')()
    assert.ok(records.includes('dispose'))
    context.__WAUI_BUILD_ID__='new-build'
    inject()
    assert.equal(listeners.size,1,'upgrade replaces listener instead of duplicating it')
})

test('side panel binds each tab and uses native toolbar behavior without popup windows', async () => {
    const source = await readFile(new URL('../extension/background.js', import.meta.url), 'utf8')
    const options = [], behaviors = [], listeners = {}
    vm.runInNewContext(source, { console, chrome: {
        sidePanel: { setPanelBehavior: async value => behaviors.push(value), setOptions: async value => options.push(value) },
        tabs: { query: async () => [{id:11},{id:22}], onActivated:{addListener:fn=>listeners.active=fn}, onUpdated:{addListener:fn=>listeners.updated=fn} },
    } })
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(behaviors[0].openPanelOnActionClick, true)
    assert.deepEqual(options.map(value=>value.path), ['runner.html?tabId=11','runner.html?tabId=22'])
    listeners.active({tabId:33}); listeners.updated(22,{status:'loading'})
    assert.deepEqual(options.slice(-2).map(value=>value.tabId), [33,22])
})
