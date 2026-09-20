import test from 'node:test'
import assert from 'node:assert/strict'
import { renderInstallPage } from '../scripts/render-install-page.mjs'
const metadata = { version: '1.0', buildId: 'abc123', builtAt: '2026-09-10', bookmarkletBytes: 2048 }
test('standalone installation has stable controls and no external assets or network calls', () => {
 const html = renderInstallPage({ bookmarklet: 'javascript:void(0)', bookmarksHtml: '<html>bookmarks</html>', metadata })
 for (const id of ['bookmarklet', 'copy-bookmarklet', 'bookmarklet-source', 'download-bookmarks', 'copy-status']) assert.ok(html.includes(`id="${id}"`))
 assert.match(html, /2\.0 KB/); assert.match(html, /기존 북마크는 자동으로 바뀌지 않습니다/)
 assert.doesNotMatch(html, /\bfetch\s*\(|XMLHttpRequest|<script[^>]+src=|<link[^>]+href=|@import|url\(/i)
 assert.match(html, /readonly/); assert.match(html, /getAttribute\('href'\)/)
})
test('untrusted text cannot close attributes, textarea or inline script', () => {
 const attack = '\"\'><script>alert(1)</script></textarea>&'
 const html = renderInstallPage({ bookmarklet: 'javascript:' + attack, bookmarksHtml: attack, metadata: { version: attack, buildId: attack, builtAt: attack }, loaderBookmarklet:'javascript:' + attack })
 assert.equal((html.match(/<script>/g) || []).length, 1)
 assert.equal((html.match(/<\/textarea>/g) || []).length, 1)
 assert.doesNotMatch(html, /<script>alert/)
 assert.match(html, /&quot;&#39;&gt;&lt;script&gt;/)
 const download = html.match(/id="download-bookmarks"[^>]+href="([^"]+)"/)[1]
 assert.equal(decodeURIComponent(download.split(',')[1]).replaceAll('&#39;', "'"), attack)
})
test('large bookmarklets remain complete for selection and downloads', () => {
 const bookmarklet = 'javascript:' + 'x'.repeat(200000)
 const html = renderInstallPage({ bookmarklet, bookmarksHtml: 'bookmarks', metadata })
 assert.ok(html.includes('>' + bookmarklet + '</textarea>'))
 assert.ok(html.includes('href="' + bookmarklet + '"'))
 assert.match(html, /setSelectionRange\(0, value\.length\)/)
 assert.match(html, /document\.execCommand\('copy'\)/)
})
test('reject unintended href schemes and omit optional loader', () => {
 assert.throws(() => renderInstallPage({ bookmarklet:'https://example.test' }))
 assert.throws(() => renderInstallPage({ bookmarklet:'javascript:void(0)', loaderBookmarklet:'data:text/html,bad' }))
 assert.doesNotMatch(renderInstallPage({bookmarklet:'javascript:void(0)'}), /WAUI 개발용 로더/)
})

test('clipboard fallback selects every character and preserves manual selection when copy fails', async () => {
 const { runInNewContext } = await import('node:vm')
 const bookmarklet = 'javascript:' + 'a'.repeat(180000)
 const html = renderInstallPage({ bookmarklet })
 const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
 let handler, selectedRange, copyCalls = 0
 const nodes = {
  'copy-bookmarklet': { disabled:false, addEventListener(type, callback) { handler = callback }, focus() {} },
  'bookmarklet-source': { value:'', focus() {}, select() {}, setSelectionRange(start,end) { selectedRange = [start,end] } },
  'source-details': {open:false}, 'copy-status':{textContent:''},
  bookmarklet: { getAttribute() { return bookmarklet } },
 }
 runInNewContext(script, { navigator:{clipboard:{async writeText(){throw new Error('denied')}}}, document:{getElementById(id){return nodes[id]}, execCommand(){copyCalls++;return false}} })
 await handler()
 assert.equal(copyCalls,1)
 assert.deepEqual(selectedRange,[0,bookmarklet.length])
 assert.equal(nodes['bookmarklet-source'].value,bookmarklet)
 assert.equal(nodes['source-details'].open,true)
 assert.equal(nodes['copy-bookmarklet'].disabled,false)
 assert.match(nodes['copy-status'].textContent,/Ctrl\+C/)
})
