import { build } from 'esbuild'
import { mkdir, copyFile, readFile, readdir, writeFile, rm } from 'node:fs/promises'
import { createZip } from './zip.mjs'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { createStandaloneBookmarklet, createLoaderBookmarklet, createBookmarksHtml } from './bookmarklet-format.mjs'

const defaultRoot = fileURLToPath(new URL('..', import.meta.url))
export async function computeBuildId(projectRoot = defaultRoot) {
    const hash = createHash('sha256')
    async function add(relative) {
        const entries = await readdir(join(projectRoot, relative), { withFileTypes: true })
        for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
            const name = `${relative}/${entry.name}`
            if (entry.isDirectory()) await add(name)
            else { hash.update(name); hash.update('\0'); hash.update(await readFile(join(projectRoot, name))); hash.update('\0') }
        }
    }
    for (const directory of ['src', 'extension', 'scripts']) await add(directory)
    for (const name of ['package.json', 'package-lock.json']) { hash.update(name); hash.update(await readFile(join(projectRoot, name))) }
    return hash.digest('hex').slice(0, 20)
}

export async function buildDistribution({ projectRoot = defaultRoot, host, quiet = false } = {}) {
    const out = join(projectRoot, 'build')
    const metadata = { version: JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8')).version, buildId: await computeBuildId(projectRoot), builtAt: new Date().toISOString(), mode: 'standalone' }
    const define = { __WAUI_BUILD_ID__: JSON.stringify(metadata.buildId), __WAUI_VERSION__: JSON.stringify(metadata.version) }
    await rm(join(out, 'extension'), { recursive: true, force: true })
    await rm(join(out, 'static'), { recursive: true, force: true })
    await mkdir(join(out, 'extension'), { recursive: true })
    await mkdir(join(out, 'static'), { recursive: true })
    const common = { absWorkingDir: projectRoot, bundle: true, target: 'chrome120', define, loader: { '.css': 'text' }, legalComments: 'none', logLevel: quiet ? 'silent' : 'warning' }
    const result = await build({ ...common, entryPoints: ['src/launcher.js'], write: false, format: 'iife', minify: true, metafile: true })
    if (Object.values(result.metafile.outputs).some(output => output.imports.length)) throw new Error('Standalone bundle contains external imports.')
    const bundle = result.outputFiles[0].text
    await writeFile(join(out, 'waui-agent.js'), bundle)
    await build({ ...common, entryPoints: ['extension/content-bridge.js'], outfile: join(out, 'extension/content-bridge.js'), format: 'iife' })
    await build({ ...common, entryPoints: ['extension/runner.js'], outfile: join(out, 'extension/runner.js'), format: 'esm' })
    for (const file of ['manifest.json', 'background.js', 'runner.html']) await copyFile(join(projectRoot, 'extension', file), join(out, 'extension', file))
    const bookmarklet = createStandaloneBookmarklet(bundle)
    const loaderBookmarklet = createLoaderBookmarklet(host)
    const bookmarksHtml = createBookmarksHtml(bookmarklet)
    Object.assign(metadata, { bookmarkletBytes: Buffer.byteLength(bookmarklet), bundleBytes: Buffer.byteLength(bundle), bookmarkletSha256: createHash('sha256').update(bookmarklet).digest('hex'), bundleSha256: createHash('sha256').update(bundle).digest('hex') })
    const { renderInstallPage } = await import(pathToFileURL(join(projectRoot, 'scripts/render-install-page.mjs')).href)
    const installPage = renderInstallPage({ bookmarklet, bookmarksHtml, metadata, loaderBookmarklet })
    for (const directory of [out, join(out, 'static')]) {
        await writeFile(join(directory, 'bookmarklet.txt'), bookmarklet)
        await writeFile(join(directory, 'bookmarklet-loader.txt'), loaderBookmarklet)
        await writeFile(join(directory, 'bookmarks.html'), bookmarksHtml)
        await writeFile(join(directory, 'release.json'), `${JSON.stringify(metadata, null, 2)}\n`)
    }
    await writeFile(join(out, 'install.html'), installPage)
    await writeFile(join(out, 'static/index.html'), installPage)
    await writeFile(join(projectRoot, 'examples/install.html'), installPage)
    await copyFile(join(projectRoot, 'examples/demo-page.html'), join(out, 'static/demo-page.html'))
    // Never retain a stale archive after a failed packaging operation.
    await rm(join(out, 'waui-agent-extension.zip'), { force: true })
    await rm(join(out, 'static/extension.zip'), { force: true })
    const archiveEntries = []
    for (const name of (await readdir(join(out, 'extension'))).sort()) archiveEntries.push({ name, data: await readFile(join(out, 'extension', name)) })
    await writeFile(join(out, 'waui-agent-extension.zip'), createZip(archiveEntries))
    await copyFile(join(out, 'waui-agent-extension.zip'), join(out, 'static/extension.zip'))
    if (!quiet) console.log(`Built standalone ${metadata.buildId}: ${metadata.bookmarkletBytes} URL bytes; install.html, static/ and extension ZIP ready.`)
    return { bookmarklet, loaderBookmarklet, metadata }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildDistribution()
