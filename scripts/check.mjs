import { readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
function check(path) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
        const file = `${path}/${entry.name}`
        if (entry.isDirectory()) check(file)
        else if (/\.(mjs|js)$/.test(file)) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' })
    }
}
for (const directory of ['src', 'scripts', 'extension', 'tests']) check(directory)
