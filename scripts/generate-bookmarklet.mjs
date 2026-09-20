import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export { createStandaloneBookmarklet, createLoaderBookmarklet, createBookmarksHtml } from './bookmarklet-format.mjs'

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const args = process.argv.slice(2)
    const option = key => { const i = args.indexOf(`--${key}`); return i < 0 ? undefined : args[i + 1] }
    const { buildDistribution } = await import('./build.mjs')
    const result = await buildDistribution({ host: option('host') || process.env.WAUI_AGENT_HOST, quiet: true })
    const source = option('mode') === 'loader' ? result.loaderBookmarklet : result.bookmarklet
    if (option('out')) {
        const path = resolve(option('out')); await mkdir(dirname(path), { recursive: true }); await writeFile(path, source)
        console.log(`Bookmarklet written to ${path}`)
    } else console.log(source)
}
