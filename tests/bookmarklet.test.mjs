import test from 'node:test'
import assert from 'node:assert/strict'
import { executeBookmarkletAction } from '../src/app/bookmarkletCapabilities.js'

function fixture({ spa = false, form = false } = {}) {
    const listeners = new Map()
    const view = { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) }
    const target = { ownerDocument: { defaultView: view, location: { href: 'https://example.com/current' } }, href: 'https://example.com/next' }
    target.closest = () => form ? null : target
    if (form) target.form = {}
    const event = { defaultPrevented: spa, target: target.form, composedPath: () => [target], preventDefault() { this.defaultPrevented = true } }
    return {
        listeners, event,
        observation: { interactiveElementsByIndex: new Map([[1, target]]) },
        executor: { async executePlannedPageAction() { listeners.get(form ? 'submit' : 'click')(event); return { success: true } } },
    }
}
test('bookmarklet refuses direct navigation before executing and removes unload listeners', async () => {
    await assert.rejects(executeBookmarkletAction({ actionType: 'navigate' }, {}, { executePlannedPageAction: () => assert.fail() }), /크롬 확장/)
    for (const form of [false, true]) {
        const f = fixture({ form })
        await assert.rejects(executeBookmarkletAction({ actionType: 'click_element', targetIndex: 1 }, f.observation, f.executor), /크롬 확장/)
        assert.equal(f.event.defaultPrevented, true)
        assert.equal(f.listeners.size, 0)
    }
})
test('bookmarklet preserves SPA handlers that cancel default link or form navigation', async () => {
    for (const form of [false, true]) {
        const f = fixture({ spa: true, form })
        assert.equal((await executeBookmarkletAction({ actionType: 'click_element', targetIndex: 1 }, f.observation, f.executor)).success, true)
        assert.equal(f.listeners.size, 0)
    }
})
