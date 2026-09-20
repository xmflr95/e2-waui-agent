import test from 'node:test'
import assert from 'node:assert/strict'
import {describeActionResult,readableActionText} from '../src/ui/actionLabels.js'

test('every action has a natural Korean result without identifiers or user values',()=>{
    for(const actionType of ['click_element','type_text','select_option','set_checked','scroll','press_key','wait','navigate','complete','report_error']) {
        const result=describeActionResult(actionType)
        assert.match(result,/[가-힣]/)
        assert.ok(!result.includes(actionType))
        assert.ok(!/targetIndex|selector|inputText|[0-9]/.test(result))
    }
    assert.equal(describeActionResult('private_user_value'),'페이지 작업을 실행했습니다.')
    assert.equal(describeActionResult('__proto__'),'페이지 작업을 실행했습니다.')
})
test('known action labels are readable without deleting arbitrary underscore names',()=>{
    assert.equal(readableActionText('다음 작업: type_text, 이후 click_element.'),'다음 작업: 내용 입력, 이후 항목 누르기.')
    assert.equal(readableActionText('name_text user_input click_element_extra'),'name_text user_input click_element_extra')
    assert.equal(readableActionText(null),'')
})

test('English prose and ordinary single-word summaries remain unchanged',()=>{
    for(const text of ['The task is complete. Please wait while I navigate and scroll.','complete','wait','scroll','navigate']) {
        assert.equal(readableActionText(text),text)
    }
})
