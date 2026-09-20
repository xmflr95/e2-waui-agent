import test from 'node:test'
import assert from 'node:assert/strict'
import {runAgentTask} from '../src/runtime/runAgentTask.js'
import {generalMessages,buildGeneralObservation} from '../src/llm/generalObservation.js'
import {GENERAL_SYSTEM,parseGeneral} from '../src/llm/generalProtocol.js'
import {parsePlannedAction} from '../src/llm/createLlmClient.js'
const req=(id,source,op='click_element',kind='action')=>({id,source,goal:source,kind,operation:op})
const obs=(value='')=>({pageObservationText:'Search welcome',fingerprint:'static',evidenceState:{url:'https://test',headings:['Welcome'],mainText:'A generic article with useful facts.',bodyText:'Search'},elements:[{index:1,identity:'field',scopeId:'f',tag:'input',type:'text',label:'Query',value,supportedActions:['type_text']},{index:2,identity:'button',scopeId:'f',tag:'button',label:'検索',supportedActions:['click_element']}]})
const final=s=>s.requirements?.every(r=>r.done)?{requirements:null,focus:'done',fulfills:false,action:{actionType:'complete',statusSummary:'done',evidence:s.receipts.map(r=>r.id)}}:null
const reply=(requirements,focus,action,fulfills=true)=>({requirements,focus,action,fulfills})
test('same generic loop executes multilingual input and click requirements without phrase parsing',async()=>{
 for(const task of ['검색 창에 Stoke를 넣고 検索을 눌러줘','Type Stoke then activate the adjacent control','Stokeを入力して検索してください']){
 let value='',count=0
 const result=await runAgentTask(task,{settleMs:0,observe:()=>obs(value),plan:(_t,_o,{generalState:s})=>final(s) || reply(s.requirements?null:[req('r1',task,'type_text'),req('r2',task)],s.requirements?'r2':'r1',s.requirements?{actionType:'click_element',targetIndex:2}:{actionType:'type_text',targetIndex:1,inputText:'Stoke'}),execute:a=>{count++;if(a.inputText)value=a.inputText;return{success:true}}})
 assert.equal(result.status,'complete');assert.equal(count,2)
 }
})
test('action completion cannot cite the presence of a button label instead of an execution receipt',async()=>{
 let executions=0
 const result=await runAgentTask('Click Search',{observe:()=>obs(),plan:()=>reply([req('r1','Click Search')],'r1',{actionType:'complete',statusSummary:'done',evidence:['Search']},false),execute:()=>{executions++;return{success:true}}})
 assert.equal(result.status,'failed');assert.equal(executions,0)
})
test('flat legacy complete is rejected instead of silently bypassing the new protocol',async()=>{
 assert.throws(()=>parseGeneral('{"actionType":"complete","statusSummary":"done","evidence":["検索"]}',parsePlannedAction))
})
test('inspect is read-only, exposes new content, and does not count as a failed mutation',async()=>{
 let calls=0
 const result=await runAgentTask('Summarize this article',{observe:()=>obs(),plan:(_t,_o,{generalState:s})=>{calls++;return reply(s.requirements?null:[req('r1','Summarize this article','none','answer')],'r1',calls===1?{actionType:'inspect',scope:'text',query:'',cursor:0}:{actionType:'complete',statusSummary:'An article about useful facts.',evidence:['t0']},false)},execute:()=>{throw Error('must not mutate')}})
 assert.equal(result.status,'complete');assert.equal(result.metrics.inspections,1);assert.equal(calls,2)
})
test('unobserved IDs, invented sources and unsupported operations fail closed',async()=>{
 for(const requirements of [[req('r1','invented')],[req('r1','task')]]){
 const result=await runAgentTask('task',{observe:()=>obs(),plan:()=>reply(requirements,'r1',{actionType:'click_element',targetIndex:99}),execute:()=>{throw Error('must not execute')}})
 assert.equal(result.status,'failed');assert.equal(result.executedActions,0)
 }
})
test('uncertain execution and failed post-observation never replay mutations',async()=>{
 for(const uncertainty of [true,false]){
 let executions=0
 const result=await runAgentTask('Click',{settleMs:0,observe:()=>{if(executions && !uncertainty)throw Error('lost');return obs()},plan:()=>reply([req('r1','Click')],'r1',{actionType:'click_element',targetIndex:2}),execute:()=>{executions++;return{success:true,uncertain:uncertainty}}})
 assert.equal(result.status,'failed');assert.equal(executions,1)
 }
})
test('same intermediate click cannot loop on changing advertisement fingerprints',async()=>{
 let executions=0
 const result=await runAgentTask('Reach destination',{settleMs:0,observe:()=>({...obs(),fingerprint:String(Math.random())}),plan:(_t,_o,{generalState:s})=>final(s) || reply(s.requirements?null:[req('r1','Reach destination','none','state')],'r1',{actionType:'click_element',targetIndex:2},false),execute:()=>{executions++;return{success:true}}})
 assert.equal(result.status,'failed');assert.equal(executions,1)
})
test('explicit separate occurrences permit two clicks without using task regexes',async()=>{
 let calls=0
 const task='Press twice'
 const result=await runAgentTask(task,{settleMs:0,observe:()=>obs(),plan:(_t,_o,{generalState:s})=>final(s) || reply(s.requirements?null:[req('r1',task),req('r2',task)],s.requirements?'r2':'r1',{actionType:'click_element',targetIndex:2}),execute:()=>{calls++;return{success:true}}})
 assert.equal(result.status,'complete');assert.equal(calls,2)
})
test('input budgets preserve task, candidates require explicit inspect pagination',()=>{
 const o=obs();o.elements=Array.from({length:100},(_,i)=>({index:i+1,tag:'button',label:'A'.repeat(200),context:'Section',supportedActions:['click_element']}))
 const state={requirements:null,receipts:[],view:{scope:'overview',cursor:0}}
 const a=generalMessages('Unknown task',o,state,GENERAL_SYSTEM)
 assert.ok(a.messages[1].content.length<=4000);assert.equal(a.payload.ORIGINAL_TASK,'Unknown task')
 const b=buildGeneralObservation(o,{scope:'elements',cursor:12});assert.equal(b.elements[0].id,13)
})

test('operation mismatch is rejected before mutation, ambiguous thrown execution is not replayed',async()=>{
 let count=0
 let result=await runAgentTask('Fill',{observe:()=>obs(),plan:()=>reply([req('r1','Fill','type_text')],'r1',{actionType:'click_element',targetIndex:2}),execute:()=>{count++;return{success:true}}})
 assert.equal(result.status,'failed');assert.equal(count,0)
 result=await runAgentTask('Click',{observe:()=>obs(),plan:()=>reply([req('r1','Click')],'r1',{actionType:'click_element',targetIndex:2}),execute:()=>{count++;throw Error('lost after dispatch')}})
 assert.equal(result.status,'failed');assert.equal(count,1)
})
test('payload paging does not skip budget-trimmed elements or text ranges',()=>{
 const o=obs();o.elements=Array.from({length:60},(_,i)=>({index:i+1,tag:'button',label:'Name '+i,context:'C'.repeat(180),supportedActions:['click_element']}));o.evidenceState.mainText='A'.repeat(5000)
 const state={requirements:null,receipts:[],view:{scope:'elements',cursor:0}}
 const request=generalMessages('task',o,state,GENERAL_SYSTEM)
 assert.equal(request.payload.coverage.nextCursor,request.allowedIds.length)
 const text=generalMessages('task',o,{...state,view:{scope:'text',cursor:0}},GENERAL_SYSTEM)
 assert.equal(text.payload.coverage.nextCursor,1200);assert.ok(text.proofs.some(p=>p.kind==='text'));assert.equal(text.allowedIds.length,0)
})

test('cancellation during model response prevents any browser mutation',async()=>{
 const controller=new AbortController();let executions=0
 const result=await runAgentTask('Click',{signal:controller.signal,observe:()=>obs(),plan:()=>{controller.abort();return reply([req('r1','Click')],'r1',{actionType:'click_element',targetIndex:2})},execute:()=>{executions++;return{success:true}}})
 assert.equal(result.status,'cancelled');assert.equal(executions,0)
})

test('model timeout and output limit stop once without browser mutations or planner retries',async()=>{
 for(const code of ['MODEL_TIMEOUT','MODEL_REQUEST_FAILED','MODEL_OUTPUT_LIMIT']){
 let calls=0,executions=0
 const result=await runAgentTask('task',{observe:()=>obs(),plan:()=>{calls++;throw Object.assign(Error('model stopped'),{code})},execute:()=>{executions++;return{success:true}}})
 assert.equal(result.status,'failed');assert.equal(calls,1);assert.equal(executions,0)
 }
})
