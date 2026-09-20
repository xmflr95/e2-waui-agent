import { createWauiAgentApplication } from '../src/app/createWauiAgentApplication.js'
import styleText from '../src/ui/waui-agent.css'
import { createTabAdapter } from './tab-adapter.js'
const requestedTabId = new URL(location.href).searchParams.get('tabId')
// Chrome's side-panel menu can open the default path without an action click.
const tabId = requestedTabId === null
    ? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id
    : Number(requestedTabId)
if (requestedTabId === null && Number.isInteger(tabId)) {
    await chrome.sidePanel.setOptions({ tabId, path: `runner.html?tabId=${tabId}`, enabled: true })
    history.replaceState(null, '', chrome.runtime.getURL(`runner.html?tabId=${tabId}`))
}

if (!Number.isInteger(tabId) || tabId < 0) throw new Error('대상 탭 ID가 없습니다.')
const app = createWauiAgentApplication({ mode: 'extension', styleText }, {
    ...createTabAdapter(chrome, tabId),
    onDisposeRequested: options => Promise.resolve(app.dispose(options)).finally(() => window.close()),
})
window.__wauiAgentApplication = app
app.ready.catch(error => { document.getElementById('error').textContent = error.message })
window.addEventListener('pagehide', () => app.dispose())
