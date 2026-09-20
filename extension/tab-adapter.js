export function originPermission(url) {
    const parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('http/https 페이지만 지원합니다. chrome://, 확장 페이지, 파일 및 브라우저 설정 페이지에서는 실행할 수 없습니다.')
    // Extension host match patterns grant the host across ports.
    return `${parsed.protocol}//${parsed.hostname}/*`
}

export function createTabAdapter(chromeApi, tabId) {
    async function getTab() {
        try { return await chromeApi.tabs.get(tabId) }
        catch { throw new Error('대상 탭이 닫혔습니다. 원하는 탭에서 Waui Agent를 다시 여세요.') }
    }
    async function requestPermission(url) {
        const origin = originPermission(url)
        if (!await chromeApi.permissions.contains({ origins: [origin] }) &&
            !await chromeApi.permissions.request({ origins: [origin] })) {
            throw new Error(`${origin} 접근 권한이 거부되었습니다. 설정 저장 또는 실행 버튼을 눌러 권한을 허용하세요.`)
        }
    }
    async function beforeRun(settings) {
        const tab = await getTab()
        if (settings.siteAccess !== 'all' && !tab.url) throw new Error('이동한 사이트의 주소를 읽을 권한이 없습니다. 대상 탭에서 확장을 다시 열거나 설정에서 모든 웹사이트 접근을 허용하세요.')
        const origins = settings.siteAccess === 'all' ? ['http://*/*', 'https://*/*'] : [...new Set([
            originPermission(settings.provider === 'cli' ? settings.bridgeUrl : settings.endpoint),
            originPermission(tab.url),
        ])]
        if (!await chromeApi.permissions.contains({ origins }) &&
            !await chromeApi.permissions.request({ origins })) {
            throw new Error(`${origins.join(', ')} 접근 권한이 거부되었습니다. 실행 버튼을 눌러 필요한 사이트 권한을 허용하세요.`)
        }
    }
    async function saveSettings(settings) {
        if (settings.siteAccess === 'all') {
            const origins = ['http://*/*', 'https://*/*']
            if (!await chromeApi.permissions.contains({ origins }) && !await chromeApi.permissions.request({ origins })) throw new Error('전체 사이트 접근 권한이 거부되었습니다. 설정에서 권한을 허용하세요.')
        } else await requestPermission(settings.provider === 'cli' ? settings.bridgeUrl : settings.endpoint)
        const { apiKey, bridgeToken, ...publicSettings } = settings
        await chromeApi.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
        await chromeApi.storage.session.set({ wauiSecrets: { apiKey, bridgeToken } })
        await chromeApi.storage.local.set({ wauiSettings: publicSettings })
    }
    async function send(payload) {
        return chromeApi.tabs.sendMessage(tabId, { channel: 'waui-dom-v1', ...payload })
    }
    return {
        beforeRun, saveSettings,
        async clearFeedback() {
            // A navigated or closed tab may no longer have a content receiver.
            // Clearing decorative feedback must never fail the user's task.
            try { await send({ kind: 'clear-feedback' }) } catch {}
        },
        async loadSettings() {
            const local = await chromeApi.storage.local.get('wauiSettings')
            const session = await chromeApi.storage.session.get('wauiSecrets')
            const { apiKey: ignoredKey, bridgeToken: ignoredToken, ...publicSettings } = local.wauiSettings || {}
            return { ...publicSettings, ...session.wauiSecrets }
        },
        async observe(maximumElementCount = 100, { signal } = {}) {
            let tab = await getTab()
            const deadline = Date.now() + 10000
            while (tab.status === 'loading' && Date.now() < deadline) {
                if (signal?.aborted) throw new DOMException('중지됨', 'AbortError')
                await new Promise(resolve => setTimeout(resolve, 100))
                tab = await getTab()
            }
            if (signal?.aborted) throw new DOMException('중지됨', 'AbortError')
            if (tab.status === 'loading') throw new Error('대상 페이지가 10초 안에 로드되지 않았습니다. 로딩 완료 후 다시 실행하세요.')
            if (tab.url) originPermission(tab.url)
            try {
                await chromeApi.scripting.executeScript({ target: { tabId }, world: 'ISOLATED', files: ['content-bridge.js'] })
            } catch (error) {
                throw new Error(`대상 페이지 접근 권한이 없거나 이동 중입니다 (${tab.url ? originPermission(tab.url) : 'URL 확인 불가'}). 대상 탭의 도구 모음에서 확장을 다시 열거나 실행 버튼으로 사이트 권한을 허용하세요.` )
            }
            const response = await send({ kind: 'observe', maximumElementCount })
            if (!response?.ok) throw new Error(response?.error || '페이지 관찰에 실패했습니다.')
            return response.value
        },
        async execute(action, observation, { signal, precondition, enforceGuards = false, feedbackMode = 'normal' } = {}) {
            if (signal?.aborted) throw new DOMException('중지됨', 'AbortError')
            const cancel = () => { send({ kind: 'cancel' }).catch(() => {}) }
            signal?.addEventListener('abort', cancel, { once: true })
            try {
                const response = await send({ kind:'execute', action, observationId:observation.observationId, precondition, enforceGuards, feedbackMode })
                if (signal?.aborted) throw new DOMException('중지됨', 'AbortError')
                if (!response?.ok) throw Object.assign(new Error(response?.error || '실행 응답이 없습니다.'),{beforeExecution:response?.beforeExecution===true})
                return response.value
            } catch (error) {
                if (signal?.aborted) throw new DOMException('중지됨', 'AbortError')
                // A navigation can destroy the response channel after an action succeeded.
                // Stop this attempt without replaying a potentially committed click.
                if (/port closed|frame.*removed|message channel closed/i.test(error.message)) {
                    return { success:true, uncertain:true, executionSummary:'실행 응답 연결이 종료되어 결과가 불확실합니다. 중복 실행하지 않고 다음 관찰에서 확인합니다.' }
                }
                throw error
            } finally { signal?.removeEventListener('abort', cancel) }
        },
    }
}
