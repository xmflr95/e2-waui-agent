import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

async function launcher(buildId) {
    const result = await build({
        entryPoints: [fileURLToPath(new URL('../src/launcher.js', import.meta.url))],
        bundle: true, write: false, format: 'iife', loader: { '.css': 'text' },
        define: { __WAUI_BUILD_ID__: JSON.stringify(buildId), __WAUI_VERSION__: '"test-version"' },
        plugins: [{ name: 'application-test-double', setup(builder) {
            builder.onResolve({ filter: /createWauiAgentApplication\.js$/ }, () => ({ path: 'app', namespace: 'test' }))
            builder.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const createWauiAgentApplication = (config, callbacks) => globalThis.createTestApp(config, callbacks)' }))
        } }],
    })
    return result.outputFiles[0].text
}

function environment(scriptUrl) {
    const events = [], configs = []
    const context = vm.createContext({
        URL,
        window: { location: { href: 'https://page.example/?model=untrusted&ollamaBaseUrl=https://wrong.example' } },
        document: { currentScript: scriptUrl ? { src: scriptUrl } : null },
        createTestApp(config, callbacks) {
            configs.push(config); events.push('create')
            return { callbacks, dispose() { events.push('dispose') }, focusTaskComposer() { events.push('focus') } }
        },
    })
    return { context, events, configs }
}

test('same embedded build focuses once; new build disposes before replacement', async () => {
    const first = await launcher('first'), second = await launcher('second')
    const { context, events } = environment()
    vm.runInContext(first, context)
    const previous = context.window.__wauiAgentApplication
    vm.runInContext(first, context)
    assert.equal(context.window.__wauiAgentApplication, previous)
    vm.runInContext(second, context)
    assert.deepEqual(events, ['create', 'focus', 'dispose', 'create'])
    assert.equal(context.window.__wauiAgentApplication.buildId, 'second')
    assert.equal(context.window.__wauiAgentApplication.version, 'test-version')
    // 이전 닫기 콜백은 새 앱의 전역 참조를 지우지 않는다.
    previous.callbacks.onDisposeRequested()
    assert.equal(context.window.__wauiAgentApplication.buildId, 'second')
})

test('standalone ignores target URL settings while explicit loader parameters remain compatible', async () => {
    const source = await launcher('first')
    const standalone = environment()
    vm.runInContext(source, standalone.context)
    assert.equal(standalone.configs[0].endpoint, undefined)
    assert.equal(standalone.configs[0].model, undefined)
    const loaded = environment('http://127.0.0.1:4173/build/waui-agent.js?model=chosen&ollamaBaseUrl=http://localhost:11434')
    vm.runInContext(source, loaded.context)
    assert.equal(loaded.configs[0].model, 'chosen')
    assert.equal(loaded.configs[0].endpoint, 'http://localhost:11434')
})
