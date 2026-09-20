// 격리 Chromium에서 실제 javascript: 링크를 실행한다. 외부 서버/LLM은 사용하지 않는다.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, mkdtemp, rm, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
const root = resolve(import.meta.dirname, '..')
const bookmarklet = (await readFile(join(root, 'build/bookmarklet.txt'), 'utf8')).trim()
const metadata = JSON.parse(await readFile(join(root, 'build/release.json'), 'utf8'))
assert.ok(bookmarklet.startsWith('javascript:'))
const profile = await mkdtemp(join(tmpdir(), 'waui-offline-chrome-'))
const installer = join(profile, 'standalone-install.html')
await copyFile(join(root, 'build/install.html'), installer)
const fixture = join(profile, 'fixture.html')
await writeFile(fixture, '<!doctype html><meta charset="utf-8"><title>Offline fixture</title><h1>Offline target page</h1><p>No server is running for this fixture.</p>')
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
let socket, sessionId, nextId = 0
const pending = new Map(), requests = []
try {
    const wsUrl = await new Promise((resolve, reject) => {
        let output = ''; const timer = setTimeout(() => reject(Error('Chrome startup timeout')), 15000)
        chrome.stderr.on('data', chunk => { output += chunk; const match = output.match(/DevTools listening on (ws:\/\/\S+)/); if (match) { clearTimeout(timer); resolve(match[1]) } })
        chrome.on('error', reject)
    })
    socket = new WebSocket(wsUrl)
    await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }))
    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data)
        if (message.method === 'Network.requestWillBeSent') requests.push({ url: message.params.request.url, type: message.params.type, sessionId: message.sessionId })
        if (message.id) { const entry = pending.get(message.id); pending.delete(message.id); if (message.error) entry.reject(Error(JSON.stringify(message.error))); else entry.resolve(message.result) }
    })
    const call = (method, params = {}, session = sessionId) => new Promise((resolve, reject) => {
        const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }))
    })
    const evaluate = async expression => {
        const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
        if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails))
        return result.result.value
    }
    const wait = async expression => { for (let i = 0; i < 200; i++) { if (await evaluate(expression)) return; await new Promise(resolve => setTimeout(resolve, 50)) } throw Error(`Timeout: ${expression}`) }
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' }, null)
    sessionId = (await call('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId
    await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1100, deviceScaleFactor: 1, mobile: false })
    await call('Network.enable')
    await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
    await call('Page.navigate', { url: pathToFileURL(installer).href })
    await wait('document.readyState === "complete" && !!document.querySelector("#bookmarklet")')
    const installerProof = await evaluate(`(()=>{const a=document.querySelector('#bookmarklet');const source=document.querySelector('#bookmarklet-source');const download=document.querySelector('#download-bookmarks');return {href:a.getAttribute('href'),source:source.value,readOnly:source.readOnly,download:download.href}})()`)
    assert.equal(installerProof.href, bookmarklet, 'Installer preserves entire URL')
    assert.equal(installerProof.source, bookmarklet, 'Source fallback preserves entire URL')
    assert.equal(installerProof.readOnly, true)
    const downloadDirectory = join(profile, 'downloads')
    await mkdir(downloadDirectory)
    await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDirectory }, null)
    await evaluate(`document.querySelector('#download-bookmarks').click()`)
    let downloadedHtml
    for (let i=0;i<100;i++) { try { downloadedHtml=await readFile(join(downloadDirectory,'waui-agent-bookmarks.html'),'utf8');break } catch { await new Promise(resolve=>setTimeout(resolve,50)) } }
    assert.ok(downloadedHtml, 'Native offline bookmark HTML download completed')
    const importHtml = await evaluate(`fetch(document.querySelector('#download-bookmarks').href).then(r=>r.text())`)
    assert.equal(downloadedHtml, importHtml)
    assert.ok(importHtml.includes('NETSCAPE-Bookmark-file-1'))
    const importedUrl = await evaluate(`new DOMParser().parseFromString(${JSON.stringify(importHtml)},'text/html').querySelector('a').getAttribute('href')`)
    assert.equal(importedUrl, bookmarklet, 'Netscape import URL preserves entire string')
    const previousCopyStatus = await evaluate(`document.querySelector('#copy-status').textContent`)
    await evaluate(`Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('test denied')}}});document.execCommand=()=>false;document.querySelector('#copy-bookmarklet').click()`)
    await wait(`document.querySelector('#copy-status').textContent !== ${JSON.stringify(previousCopyStatus)}`)
    assert.equal(await evaluate(`document.querySelector('#source-details').open`), true)
    assert.equal(await evaluate(`document.querySelector('#bookmarklet-source').selectionEnd`), bookmarklet.length)
    const copyStatus = await evaluate(`document.querySelector('#copy-status').textContent`)
    await evaluate(`document.querySelectorAll('details').forEach(d=>d.open=true);window.scrollTo(0,0)`)
    await mkdir(join(root, 'build/qa'), { recursive: true })
    await writeFile(join(root, 'build/qa/offline-installer.png'), Buffer.from((await call('Page.captureScreenshot')).data, 'base64'))
    // 임시 테스트 확장만 bookmarks 권한을 가진다. 제품 manifest는 수정하지 않는다.
    const extensionPath = join(profile, 'bookmark-storage-check')
    await mkdir(extensionPath)
    await writeFile(join(extensionPath, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Offline bookmark storage test', version: '1.0', permissions: ['bookmarks'] }))
    await writeFile(join(extensionPath, 'check.html'), '<!doctype html><title>Bookmark storage check</title>')
    const extension = await call('Extensions.loadUnpacked', { path: extensionPath }, null)
    assert.equal(requests.filter(r=>/^https?:/.test(r.url)).length, 0, 'Installer needs no HTTP assets')
    const pageSession = sessionId
    const extensionTarget = await call('Target.createTarget', { url: `chrome-extension://${extension.id}/check.html` }, null)
    sessionId = (await call('Target.attachToTarget', { targetId: extensionTarget.targetId, flatten: true }, null)).sessionId
    await wait('typeof chrome.bookmarks !== "undefined"')
    const storageProof = await evaluate(`(async()=>{const created=await chrome.bookmarks.create({title:'Offline Waui test',url:${JSON.stringify(bookmarklet)}});const [stored]=await chrome.bookmarks.get(created.id);return {url:stored.url,id:stored.id}})()`)
    assert.equal(storageProof.url, bookmarklet, 'Chrome bookmark storage preserves entire URL')
    sessionId = pageSession
    await call('Page.navigate', { url: pathToFileURL(fixture).href })
    await wait('document.readyState === "complete" && document.title === "Offline fixture"')
    const startupIndex = requests.length
    // 네이티브 javascript: navigation 경로를 호출하며 decode/eval로 대체하지 않는다.
    await call('Page.navigate', { url: storageProof.url })
    await wait('!!window.__wauiAgentApplication')
    await evaluate('window.__wauiAgentApplication.ready')
    const shadow = `document.querySelector('[data-waui-agent-host]').shadowRoot`
    await evaluate(`${shadow}.querySelector('[data-role="settings-toggle"]').click()`)
    await wait(`${shadow}.querySelector('dialog').open`)
    const buildProof = await evaluate(`({buildId:window.__wauiAgentApplication.buildId,keys:Object.keys(window).filter(k=>k.toLowerCase().includes('waui')),settings:!!${shadow}.querySelector('[name="model"]'),text:${shadow}.textContent})`)
    await writeFile(join(root, 'build/qa/offline-bookmarklet.png'), Buffer.from((await call('Page.captureScreenshot')).data, 'base64'))
    await call('Page.navigate', { url: storageProof.url })
    await new Promise(resolve => setTimeout(resolve, 200))
    assert.equal(await evaluate(`document.querySelectorAll('[data-waui-agent-host]').length`), 1)
    const startupRequests = requests.slice(startupIndex).filter(r => /^https?:/.test(r.url))
    assert.equal(startupRequests.length, 0, 'No HTTP startup requests while offline')
    assert.equal(buildProof.settings, true)
    const actualBuildId = buildProof.buildId || await evaluate(`window.__wauiAgentBuildId || window.__wauiAgentVersion?.buildId || null`)
    assert.equal(actualBuildId, metadata.buildId, 'Running build ID matches release')
    const proof = { browser: 'Chromium headless', offline: true, copiedInstallerAlone: true, javascriptExecution: 'CDP Page.navigate with exact stored javascript: URL', bookmarkletCharacters: bookmarklet.length, bookmarkletBytes: Buffer.byteLength(bookmarklet), installerUrlExact: true, sourceFallbackExact: true, netscapeImportUrlExact: true, chromeBookmarkStoredUrlExact: true, copyStatus, startupHttpRequests: startupRequests, buildId: actualBuildId, settingsAccessible: true, duplicatePanelCount: 1, safariTested: false }
    await writeFile(join(root, 'build/qa/offline-browser-smoke.json'), JSON.stringify(proof, null, 2))
    console.log('PASS offline standalone installer and native javascript: bookmarklet', JSON.stringify(proof))
} finally {
    socket?.close(); chrome.kill('SIGTERM'); chrome.stderr.destroy(); chrome.unref()
    await new Promise(resolve => setTimeout(resolve, 300)); await rm(profile, { recursive: true, force: true }).catch(() => {})
}
