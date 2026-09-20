import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const MAX_BYTES = 1024 * 1024
function runProfile(profile, messages, timeoutMs, signal) {
    return new Promise((resolveResult, reject) => {
        const child = spawn(profile.command, profile.args || [], {shell:false, stdio:['pipe','pipe','pipe'], ...(profile.cwd ? {cwd:profile.cwd} : {})})
        let output = '', bytes = 0, settled = false
        const finish = (error, content) => {
            if (settled) return
            settled = true; clearTimeout(timer); signal.removeEventListener('abort', abort)
            if (error) { child.kill('SIGKILL'); reject(error) } else resolveResult(content)
        }
        const abort = () => finish(new Error('CLI request cancelled'))
        const timer = setTimeout(() => finish(new Error('CLI timeout')), timeoutMs)
        signal.addEventListener('abort', abort, {once:true})
        if (signal.aborted) abort()
        child.stdout.setEncoding('utf8')
        child.stdout.on('data', chunk => { bytes += Buffer.byteLength(chunk); if (bytes > MAX_BYTES) finish(new Error('CLI output limit exceeded')); else output += chunk.toString() })
        child.stderr.on('data', chunk => { bytes += chunk.length; if (bytes > MAX_BYTES) finish(new Error('CLI output limit exceeded')) })
        child.on('error', () => finish(new Error('CLI executable could not start')))
        child.on('close', code => finish(code === 0 && output.trim() ? null : new Error('CLI failed or returned empty output'), output))
        child.stdin.on('error', () => finish(new Error('CLI input failed')))
        const input = profile.inputFormat === 'prompt'
            ? messages.map(message => `### ${message.role.toUpperCase()}\n${message.content}`).join('\n\n')
            : JSON.stringify({messages})
        child.stdin.end(input + '\n')
    })
}
export function createBridgeServer({profiles = {}, token = randomBytes(32).toString('hex'), projectRoot = root} = {}) {
    for (const profile of Object.values(profiles)) {
        if (!profile || typeof profile.command !== 'string' || !profile.command ||
            (profile.args !== undefined && (!Array.isArray(profile.args) || profile.args.some(arg => typeof arg !== 'string'))) ||
            (profile.inputFormat !== undefined && !['messages', 'prompt'].includes(profile.inputFormat)) ||
            (profile.cwd !== undefined && typeof profile.cwd !== 'string')) throw new Error('Invalid server CLI profile')
    }
    const server = createServer(async (req, res) => {
        const host = req.headers.host || ''
        if (!/^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host)) {res.writeHead(403);res.end();return}
        const origin = req.headers.origin
        if (origin) {res.setHeader('Access-Control-Allow-Origin', origin);res.setHeader('Vary','Origin')}
        res.setHeader('Cache-Control','no-store')
        res.setHeader('X-Content-Type-Options','nosniff')
        const reply = (status, value) => {res.writeHead(status, {'Content-Type':'application/json'});res.end(JSON.stringify(value))}
        let pathname
        try {pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)} catch {reply(400,{error:'Invalid path'});return}
        if (req.method === 'OPTIONS') {
            res.writeHead(204, {'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Private-Network':'true'});res.end();return
        }
        if (['/health','/chat'].includes(pathname)) {
            const expected = Buffer.from(`Bearer ${token}`), actual = Buffer.from(req.headers.authorization || '')
            if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {reply(401,{error:'Bridge authentication required'});return}
            if (pathname === '/health' && req.method === 'GET') {reply(200,{ok:true,profiles:Object.keys(profiles)});return}
            if (pathname !== '/chat' || req.method !== 'POST') {reply(405,{error:'Method not allowed'});return}
            if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {reply(415,{error:'JSON required'});return}
            const controller = new AbortController()
            res.on('close', () => {if (!res.writableEnded) controller.abort()})
            try {
                const chunks = []; let bytes = 0
                for await (const chunk of req) {bytes += chunk.length;if (bytes > MAX_BYTES) {reply(413,{error:'Request too large'});return}chunks.push(chunk)}
                let body
                try {body = JSON.parse(Buffer.concat(chunks).toString())} catch {reply(400,{error:'Invalid JSON'});return}
                if (!body || Object.keys(body).some(k => !['profile','messages','timeoutMs'].includes(k)) ||
                    typeof body.profile !== 'string' || !Object.hasOwn(profiles,body.profile) ||
                    !Array.isArray(body.messages) || !body.messages.length || body.messages.length > 100 ||
                    body.messages.some(m => !m || !['system','user','assistant'].includes(m.role) || typeof m.content !== 'string') ||
                    (body.timeoutMs !== undefined && (!Number.isInteger(body.timeoutMs) || body.timeoutMs <= 0))) {reply(400,{error:'Invalid profile or messages'});return}
                const content = await runProfile(profiles[body.profile],body.messages,Math.min(body.timeoutMs || 60000,300000),controller.signal)
                if (!res.destroyed) reply(200,{message:{content}})
            } catch(error) {if (!res.destroyed) reply(502,{error:['CLI timeout','CLI output limit exceeded','CLI executable could not start','CLI failed or returned empty output','CLI input failed'].includes(error.message) ? error.message : 'CLI request failed'})}
            return
        }
        if (!['GET','HEAD'].includes(req.method)) {reply(405,{error:'Method not allowed'});return}
        const isInstallPage = pathname === '/'
        if (isInstallPage) pathname = '/build/install.html'
        if (pathname === '/build/static/' || pathname === '/build/static') pathname = '/build/static/index.html'
        if (!/^\/(build|src|examples)\//.test(pathname) || pathname.split('/').some(part => part.startsWith('.') || part.includes('\\')) || !['.html','.js','.css','.txt','.json','.svg','.png','.map','.zip'].includes(extname(pathname))) {reply(404,{error:'Not found'});return}
        try {
            const file = await realpath(resolve(projectRoot, '.' + pathname))
            const allowedRoot = await realpath(resolve(projectRoot,pathname.split('/')[1]))
            if (!file.startsWith(allowedRoot + sep)) {reply(404,{error:'Not found'});return}
            const data = await readFile(file)
            const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.zip':'application/zip'}
            res.writeHead(200,{'Content-Type':types[extname(file)] || 'text/plain','Access-Control-Allow-Origin':'*'})
            res.end(req.method === 'HEAD' ? undefined : data)
        } catch {reply(404,{error:isInstallPage ? 'Install page is not built. Run npm run build first.' : 'Not found'})}
    })
    server.requestTimeout = 15000
    return {server, token}
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const configPath = process.env.WAUI_CLI_PROFILES
    const profiles = configPath ? JSON.parse(await readFile(resolve(configPath),'utf8')) : {}
    const {server,token} = createBridgeServer({profiles})
    server.listen(Number(process.env.WAUI_AGENT_PORT || 4173),'127.0.0.1', () => {
        console.log(`Waui bridge: http://127.0.0.1:${server.address().port}`)
        console.log(`Bridge token: ${token}`)
        console.log(`CLI profiles: ${Object.keys(profiles).join(', ') || '(none; set WAUI_CLI_PROFILES)'}`)
    })
}
