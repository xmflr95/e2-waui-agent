import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, cp, copyFile, readFile, appendFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import { createHash } from 'node:crypto'
import { createStandaloneBookmarklet, createBookmarksHtml, createLoaderBookmarklet } from '../scripts/bookmarklet-format.mjs'
import { buildDistribution } from '../scripts/build.mjs'

test('standalone URL preserves Unicode and has void completion without a code loader', () => {
    const url = createStandaloneBookmarklet('globalThis.result="한글 東京";"replace document";')
    const context = {}
    assert.equal(runInNewContext(decodeURIComponent(url.slice('javascript:'.length)), context), undefined)
    assert.equal(context.result, '한글 東京')
    assert.ok(!/createElement|eval\(|Function\(/.test(decodeURIComponent(url)))
    assert.match(decodeURIComponent(createLoaderBookmarklet()), /createElement/)
})
test('Netscape export escapes quotes and retains the entire URL', () => {
    const url = 'javascript:void("<&x")' + 'a'.repeat(200000)
    const html = createBookmarksHtml(url)
    assert.ok(html.includes('NETSCAPE-Bookmark-file-1'))
    assert.ok(html.includes('&quot;&lt;&amp;x&quot;'))
    const href = html.match(/HREF="([^"]+)"/)[1].replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&amp;', '&')
    assert.equal(href, url)
})
test('fresh builds fingerprint sources and produce portable integrity-checked snapshots', async () => {
    const projectRoot = await mkdtemp(join(tmpdir(), 'waui-distribution-'))
    const sourceRoot = resolve(import.meta.dirname, '..')
    try {
        for (const directory of ['src', 'extension', 'scripts', 'examples']) await cp(join(sourceRoot, directory), join(projectRoot, directory), { recursive: true })
        for (const file of ['package.json', 'package-lock.json']) await copyFile(join(sourceRoot, file), join(projectRoot, file))
        const first = await buildDistribution({ projectRoot, quiet: true })
        const bundle = await readFile(join(projectRoot, 'build/waui-agent.js'), 'utf8')
        assert.equal(first.metadata.bundleSha256, createHash('sha256').update(bundle).digest('hex'))
        assert.equal(first.metadata.bookmarkletBytes, Buffer.byteLength(first.bookmarklet))
        assert.equal(first.metadata.bundleBytes, Buffer.byteLength(bundle))
        assert.ok(bundle.includes(first.metadata.buildId))
        assert.ok(!/import\s*\(|import\s+[^;]+from\s+/.test(bundle))
        assert.ok(!bundle.includes('/src/ui/waui-agent.css'))
        assert.ok(!first.bookmarklet.includes('127.0.0.1:4173/build/'))
        assert.equal(await readFile(join(projectRoot, 'build/static/bookmarklet.txt'), 'utf8'), first.bookmarklet)
        const html = await readFile(join(projectRoot, 'build/static/index.html'), 'utf8')
        assert.ok(!/<script[^>]+src=|<link[^>]+href=/i.test(html))
        assert.ok(html.includes(first.metadata.buildId))
        assert.ok(!html.includes(projectRoot))
        assert.equal(await readFile(join(projectRoot, 'build/install.html'), 'utf8'), html)
        assert.equal(await readFile(join(projectRoot, 'build/static/bookmarks.html'), 'utf8'), createBookmarksHtml(first.bookmarklet))
        assert.ok((await readFile(join(projectRoot, 'build/static/extension.zip'))).length > 0)
        await appendFile(join(projectRoot, 'src/launcher.js'), '\n// source freshness probe\n')
        const second = await buildDistribution({ projectRoot, quiet: true })
        assert.notEqual(first.metadata.buildId, second.metadata.buildId)
        assert.notEqual(first.bookmarklet, second.bookmarklet)
    } finally { await rm(projectRoot, { recursive: true, force: true }) }
})

test('actual bookmarklet CLI exits successfully and writes a freshly built standalone URL', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'waui-cli-'))
    try {
        const output = join(directory, 'bookmarklet.txt')
        execFileSync(process.execPath, ['scripts/generate-bookmarklet.mjs', '--out', output], { cwd: resolve(import.meta.dirname, '..'), timeout: 30000 })
        const source = await readFile(output, 'utf8')
        assert.ok(source.startsWith('javascript:void'))
        assert.equal(source, await readFile(resolve(import.meta.dirname, '../build/bookmarklet.txt'), 'utf8'))
    } finally { await rm(directory, {recursive: true, force: true}) }
})
