import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const currentDirectoryPath = fileURLToPath(new URL('.', import.meta.url))
const projectRootPath = normalize(join(currentDirectoryPath, '..'))
const serverPort = Number.parseInt(process.env.WAUI_AGENT_PORT || '4173', 10)
const DEVELOPMENT_EVENTS_PATHNAME = '/__waui_dev_events__'
const DEVELOPMENT_POLLING_INTERVAL_IN_MILLISECONDS = 700
const developmentEventResponses = new Set()
let reloadBroadcastTimeoutId = null
let previousDevelopmentFingerprint = ''

const contentTypesByExtension = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
}

/**
 * 이 요청 핸들러는 북마클릿이 읽어 갈 정적 파일을 로컬에서 안전하게 제공하기 위해 사용된다.
 * 경로 이탈을 막고, CORS 와 no-store 헤더를 공통 적용해 개발 중 문제를 줄인다.
 */
const developmentServer = createServer((request, response) => {
    const requestUrl = new URL(request.url || '/', `http://127.0.0.1:${serverPort}`)

    if (requestUrl.pathname === DEVELOPMENT_EVENTS_PATHNAME) {
        handleDevelopmentEventsRequest(request, response)
        return
    }

    const requestedPathname = requestUrl.pathname === '/' ? '/README.md' : requestUrl.pathname
    const resolvedFilePath = normalize(join(projectRootPath, requestedPathname))

    if (!resolvedFilePath.startsWith(projectRootPath)) {
        respondWithPlainText(response, 403, 'Forbidden path.')
        return
    }

    if (!existsSync(resolvedFilePath) || statSync(resolvedFilePath).isDirectory()) {
        respondWithPlainText(response, 404, `File not found: ${requestedPathname}`)
        return
    }

    response.writeHead(200, {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
        'Content-Type': contentTypesByExtension[extname(resolvedFilePath)] || 'text/plain; charset=utf-8',
    })

    createReadStream(resolvedFilePath).pipe(response)
})

/**
 * 이 리스너는 서버 시작 후 바로 확인해야 할 개발용 주소를 출력하기 위해 사용된다.
 * 북마클릿 개발은 진입 URL 확인이 중요하므로 시작 정보를 명시적으로 보여 준다.
 */
developmentServer.listen(serverPort, '127.0.0.1', () => {
    console.log(`Waui Agent dev server is running at http://127.0.0.1:${serverPort}`)
    console.log(`Launcher URL: http://127.0.0.1:${serverPort}/src/launcher.js`)
    console.log(`Example page: http://127.0.0.1:${serverPort}/examples/demo-page.html`)
    console.log(`Development events: http://127.0.0.1:${serverPort}${DEVELOPMENT_EVENTS_PATHNAME}`)
})

const developmentWatcher = createDevelopmentWatcher()

process.on('exit', () => {
    developmentWatcher?.close?.()
    for (const developmentEventResponse of developmentEventResponses) {
        developmentEventResponse.end()
    }
})

/**
 * 이 함수는 오류 응답과 간단한 텍스트 응답을 한 방식으로 보내기 위해 사용된다.
 * 헤더 설정이 중복되지 않도록 공통 응답 형식을 묶어 둔다.
 */
function respondWithPlainText(response, statusCode, messageText) {
    response.writeHead(statusCode, {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
        'Content-Type': 'text/plain; charset=utf-8',
    })
    response.end(messageText)
}

/**
 * 이 함수는 브라우저가 개발용 자동 반영 이벤트를 구독할 때 SSE 연결을 열어 주기 위해 사용된다.
 * 페이지 전체 새로고침 없이 북마클릿 UI만 다시 주입할 수 있게 하는 채널이다.
 */
function handleDevelopmentEventsRequest(request, response) {
    response.writeHead(200, {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'Content-Type': 'text/event-stream; charset=utf-8',
    })

    response.write(': connected\n\n')
    developmentEventResponses.add(response)

    request.on('close', () => {
        developmentEventResponses.delete(response)
    })
}

/**
 * 이 함수는 개발 중 저장된 파일을 감지해 브라우저로 reload 이벤트를 보내기 위해 사용된다.
 * nodemon 같은 별도 도구 없이도 정적 자산 변경을 즉시 페이지에 반영할 수 있게 한다.
 */
function createDevelopmentWatcher() {
    try {
        previousDevelopmentFingerprint = createDevelopmentFingerprint()

        const pollingIntervalId = setInterval(() => {
            const nextDevelopmentFingerprint = createDevelopmentFingerprint()

            if (nextDevelopmentFingerprint === previousDevelopmentFingerprint) {
                return
            }

            previousDevelopmentFingerprint = nextDevelopmentFingerprint
            scheduleDevelopmentReloadBroadcast('source-change')
        }, DEVELOPMENT_POLLING_INTERVAL_IN_MILLISECONDS)

        return {
            close() {
                clearInterval(pollingIntervalId)
            },
        }
    } catch (error) {
        console.error('개발용 파일 감시를 시작하지 못했습니다.', error)
        return null
    }
}

/**
 * 이 함수는 fs.watch의 파일 핸들 제한을 피하면서 변경 여부를 파악하기 위해 사용된다.
 * Codex 앱 sandbox 환경에서는 recursive watch가 EMFILE을 유발할 수 있어 polling fingerprint를 쓴다.
 */
function createDevelopmentFingerprint() {
    return collectDevelopmentReloadFiles(projectRootPath)
        .sort()
        .map((filePath) => {
            const fileStats = statSync(filePath)
            return `${filePath}:${fileStats.mtimeMs}:${fileStats.size}`
        })
        .join('|')
}

/**
 * 이 함수는 브라우저 자동 반영에 필요한 파일만 재귀적으로 수집한다.
 * node_modules나 build 산출물은 감시하지 않아 불필요한 polling 비용을 줄인다.
 */
function collectDevelopmentReloadFiles(directoryPath) {
    const collectedFilePaths = []

    for (const directoryEntry of readdirSync(directoryPath, { withFileTypes: true })) {
        const entryPath = join(directoryPath, directoryEntry.name)
        const relativeEntryPath = entryPath.slice(projectRootPath.length + 1).replace(/\\/g, '/')

        if (directoryEntry.isDirectory()) {
            if (['node_modules', 'build', '.git'].includes(directoryEntry.name)) {
                continue
            }

            if (
                relativeEntryPath === 'src' ||
                relativeEntryPath.startsWith('src/') ||
                relativeEntryPath === 'examples' ||
                relativeEntryPath.startsWith('examples/')
            ) {
                collectedFilePaths.push(...collectDevelopmentReloadFiles(entryPath))
            }

            continue
        }

        if (directoryEntry.isFile() && isDevelopmentReloadTarget(relativeEntryPath)) {
            collectedFilePaths.push(entryPath)
        }
    }

    return collectedFilePaths
}

/**
 * 이 함수는 브라우저 자동 반영 대상 파일인지 판별하기 위해 사용된다.
 * 현재는 실제 북마클릿 동작과 시각 결과에 영향을 주는 자산만 감시 대상으로 둔다.
 */
function isDevelopmentReloadTarget(changedPath) {
    if (!changedPath) {
        return false
    }

    const normalizedChangedPath = String(changedPath).replace(/\\/g, '/')

    if (
        normalizedChangedPath.startsWith('src/') ||
        normalizedChangedPath.startsWith('examples/') ||
        normalizedChangedPath === 'README.md'
    ) {
        return true
    }

    return false
}

/**
 * 이 함수는 저장 이벤트가 연속으로 발생할 때 reload 이벤트를 한 번으로 합치기 위해 사용된다.
 * 에디터가 여러 파일 이벤트를 짧은 시간에 발생시켜도 브라우저에는 한 번만 다시 주입하도록 한다.
 */
function scheduleDevelopmentReloadBroadcast(changedPathSummary) {
    if (reloadBroadcastTimeoutId) {
        clearTimeout(reloadBroadcastTimeoutId)
    }

    reloadBroadcastTimeoutId = setTimeout(() => {
        reloadBroadcastTimeoutId = null
        broadcastDevelopmentReload(changedPathSummary)
    }, 120)
}

/**
 * 이 함수는 현재 연결된 브라우저 클라이언트 모두에게 reload 이벤트를 전송하기 위해 사용된다.
 * launcher 쪽은 이 이벤트를 받으면 최신 스크립트를 다시 주입한다.
 */
function broadcastDevelopmentReload(changedPathSummary) {
    for (const developmentEventResponse of developmentEventResponses) {
        developmentEventResponse.write(`event: reload\n`)
        developmentEventResponse.write(`data: ${JSON.stringify({ changedPathSummary })}\n\n`)
    }
}
