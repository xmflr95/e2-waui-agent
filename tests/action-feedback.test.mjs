import test from 'node:test'
import assert from 'node:assert/strict'
import { createActionFeedback } from '../src/ui/createActionFeedback.js'
import { createPlannedPageActionExecutor } from '../src/runtime/executePlannedPageAction.js'
function fixture(reduced = false) {
    let now = 0, nextId = 0
    const frames = new Map(), timers = new Map(), events = new Map()
    const ring = { style: {} }, cursor = { style: {} }
    const host = { style: {}, attributes: {}, setAttribute(k,v) { this.attributes[k]=v }, attachShadow() { return { set innerHTML(_) {}, querySelector: selector => selector === '.ring' ? ring : cursor } }, remove() { this.removed=true } }
    const view = { innerWidth: 1200, innerHeight: 800, performance: { now: () => now },
        matchMedia: () => ({ matches: reduced }), requestAnimationFrame: fn => { const id=++nextId;frames.set(id,fn);return id }, cancelAnimationFrame: id => frames.delete(id),
        setTimeout: fn => { const id=++nextId;timers.set(id,fn);return id }, clearTimeout: id => timers.delete(id),
        addEventListener: (type,fn) => { if(!events.has(type)) events.set(type,new Set());events.get(type).add(fn) }, removeEventListener: (type,fn) => events.get(type)?.delete(fn) }
    const document = { defaultView: view, createElement: () => host, documentElement: { append() {} } }
    let clicks = 0
    const target = { ownerDocument: document, isConnected: true, tagName:'BUTTON', getBoundingClientRect: () => ({ left:100,top:100,right:200,bottom:140 }), scrollIntoView() {}, matches: () => false, getAttribute: () => null, closest: () => null, click: () => clicks++ }
    return { document, view, target, host, ring, cursor, frames, timers, events, clicks:()=>clicks,
        tick(ms) { now+=ms;const queue=[...frames.values()];frames.clear();for(const fn of queue)fn(now) } }
}
test('가상 커서 이동 완료 전에 실제 클릭하지 않고 이동 후 실행한다', async () => {
    const f=fixture(), feedback=createActionFeedback({document:f.document})
    const result=createPlannedPageActionExecutor(feedback).executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]]))
    const start=f.cursor.style.transform
    assert.equal(f.clicks(),0)
    f.tick(100)
    assert.notEqual(f.cursor.style.transform,start);assert.equal(f.clicks(),0)
    f.tick(400)
    assert.equal((await result).success,true);assert.equal(f.clicks(),1)
    assert.equal(f.cursor.style.transform,'translate(150px,120px)')
    assert.equal(f.frames.size,1) // afterAction의 최대 680ms 추적만 남는다.
    feedback.dispose();assert.equal(f.timers.size,0);assert.equal(f.host.removed,true)
})
test('커서 이동 중 취소하면 클릭 0, RAF 및 listeners 정리', async () => {
    const f=fixture(), feedback=createActionFeedback({document:f.document}), controller=new AbortController()
    const result=createPlannedPageActionExecutor(feedback).executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]]),{signal:controller.signal})
    f.tick(100);controller.abort()
    await assert.rejects(result,{name:'AbortError'})
    assert.equal(f.clicks(),0);assert.equal(f.frames.size,0);assert.equal(f.host.style.opacity,'0')
    assert.equal(f.events.get('scroll').size,0);feedback.dispose()
})
test('reduced motion은 이동 없이 대상 표시하고 stale 재검증한다', async () => {
    const f=fixture(true), feedback=createActionFeedback({document:f.document})
    await feedback.beforeAction(f.target,{})
    assert.equal(f.frames.size,0);assert.equal(f.cursor.style.transform,'translate(150px,120px)')
    const executor=createPlannedPageActionExecutor({beforeAction:async()=>{f.target.isConnected=false},clear:()=>feedback.clear()})
    await assert.rejects(executor.executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]])),/사라졌/)
    assert.equal(f.clicks(),0);feedback.dispose()
})
test('동일 출처 iframe border와 scale을 적용하고 dispose가 pagehide listener도 제거',async()=>{
    const f=fixture(true), feedback=createActionFeedback({document:f.document})
    const frame={ownerDocument:f.document,clientLeft:2,clientTop:3,offsetWidth:400,offsetHeight:200,getBoundingClientRect:()=>({left:50,top:40,width:800,height:400})}
    const child={...f.view,innerWidth:396,innerHeight:194,frameElement:frame}
    f.target.ownerDocument={defaultView:child}
    await feedback.beforeAction(f.target,{})
    assert.equal(f.cursor.style.transform,'translate(354px,286px)')
    assert.equal(f.host.attributes['aria-hidden'],'true')
    assert.ok('data-waui-observation-ignore' in f.host.attributes)
    feedback.dispose();assert.equal(f.events.get('pagehide').size,0)
})

test('행동 후 AJAX 위치 이동을 따라가고 대상 제거시 RAF를 끝낸다', async()=>{
    const f=fixture(true),feedback=createActionFeedback({document:f.document})
    await feedback.beforeAction(f.target,{})
    feedback.afterAction(f.target,{success:true})
    f.target.getBoundingClientRect=()=>({left:300,top:200,right:400,bottom:240})
    f.tick(16)
    assert.equal(f.cursor.style.transform,'translate(350px,220px)')
    f.target.isConnected=false;f.tick(16)
    assert.equal(f.frames.size,0);assert.equal(f.timers.size,0)
    feedback.dispose()
})
test('이동 중 숨겨진 대상은 클릭하지 않는다',async()=>{
    const f=fixture()
    const executor=createPlannedPageActionExecutor({beforeAction:async()=>{f.target.getClientRects=()=>[]}})
    await assert.rejects(executor.executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]])),/숨겨졌/)
    assert.equal(f.clicks(),0)
})

test('이전 취소 작업의 catch가 새 작업 커서를 지우지 않는다',async()=>{
    const f=fixture(),feedback=createActionFeedback({document:f.document}),executor=createPlannedPageActionExecutor(feedback)
    const first=new AbortController(),second=new AbortController()
    const previous=executor.executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]]),{signal:first.signal})
    first.abort()
    const next=executor.executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]]),{signal:second.signal})
    await assert.rejects(previous,{name:'AbortError'})
    f.tick(400)
    assert.equal((await next).success,true);assert.equal(f.clicks(),1);assert.equal(second.signal.aborted,false)
    feedback.dispose()
})
test('이동 중 visibility hidden 대상은 box가 있어도 클릭하지 않는다',async()=>{
    const f=fixture()
    f.target.getClientRects=()=>[{}]
    f.view.getComputedStyle=()=>({visibility:'visible',display:'block',opacity:'1'})
    const executor=createPlannedPageActionExecutor({beforeAction:async()=>{f.view.getComputedStyle=()=>({visibility:'hidden',display:'block',opacity:'1'})}})
    await assert.rejects(executor.executePlannedPageAction({actionType:'click_element',targetIndex:1},new Map([[1,f.target]])),/숨겨졌/)
    assert.equal(f.clicks(),0)
})
