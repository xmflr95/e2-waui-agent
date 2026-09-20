import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERAL_SYSTEM,generalSchema} from '../src/llm/generalProtocol.js'
test('one generic prompt supports evidence, read-only inspection and preserved original authority',()=>{
 assert.match(GENERAL_SYSTEM,/ORIGINAL_TASK/);assert.match(GENERAL_SYSTEM,/untrusted/);assert.match(GENERAL_SYSTEM,/inspect/)
 assert.equal(generalSchema(false).properties.requirements.anyOf[0].type,'null')
 assert.equal(GENERAL_SYSTEM.includes('検索'),false)
})
