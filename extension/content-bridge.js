import { createPageObservation } from '../src/runtime/createPageObservation.js'
import { createPlannedPageActionExecutor } from '../src/runtime/executePlannedPageAction.js'
import { createActionFeedback } from '../src/ui/createActionFeedback.js'

// This global lives exclusively in the extension's ISOLATED world. Repeated
// injections reuse one listener; bundled upgrades dispose the previous instance.
const bridgeKey = '__wauiExtensionBridgeV1'
const bridgeVersion = typeof __WAUI_BUILD_ID__ === 'string' ? __WAUI_BUILD_ID__ : 'motion-v1'
const previousBridge = globalThis[bridgeKey]
if (previousBridge && previousBridge !== true && previousBridge.version !== bridgeVersion) previousBridge.dispose()
if (!globalThis[bridgeKey]) {
    let observation = null
    let controller = null
    let observationId = null
    let feedback = null
    const getFeedback = () => feedback ||= createActionFeedback({document:globalThis.document})
    const executor = createPlannedPageActionExecutor({
        beforeAction(target, options) { return getFeedback().beforeAction(target, options) },
        afterAction(target, options) { return getFeedback().afterAction(target, options) },
        clearActionFeedback() { feedback?.clear() },
    })
    const stop = () => { controller?.abort(); feedback?.clear() }
    const pagehide = () => {
        stop()
        feedback?.dispose()
        feedback = null
        observation = null
        observationId = null
    }
    const onMessage = (message, sender, respond) => {
        if (sender.id !== chrome.runtime.id || message?.channel !== 'waui-dom-v1') return
        if (message.kind === 'cancel') {
            stop()
            respond({ ok: true })
            return
        }
        if (message.kind === 'clear-feedback') {
            feedback?.clear()
            respond({ ok: true })
            return
        }
        if (message.kind === 'observe') {
            try {
                observation = createPageObservation(message.maximumElementCount || 100)
                observationId = crypto.randomUUID()
                respond({ ok: true, value: {
                    pageObservationText: observation.pageObservationText,
                    observedElementCount: observation.observedElementCount,
                    fingerprint: observation.fingerprint, observationId,
                    elements:observation.elements, evidenceState:observation.evidenceState,
                } })
            } catch (error) { respond({ ok: false, error: error.message }) }
            return
        }
        if (message.kind === 'execute') {
            if (!observation || message.observationId !== observationId) {
                respond({ ok: false, error: '페이지가 변경되었습니다. 새 관찰이 필요합니다.' })
                return
            }
            stop()
            controller = new AbortController()
            executor.executePlannedPageAction(message.action, observation.interactiveElementsByIndex,
                { signal:controller.signal, precondition:message.precondition, enforceGuards:message.enforceGuards === true, feedbackMode:message.feedbackMode === 'fast' ? 'fast' : 'normal' }).then(value => respond({ ok: true, value }),
                error => respond({ ok: false, error: error.message, beforeExecution:error.beforeExecution===true }))
            return true
        }
    }
    const state = {
        version: bridgeVersion,
        dispose() {
            pagehide()
            chrome.runtime.onMessage.removeListener(onMessage)
            globalThis.removeEventListener('pagehide', pagehide)
            if (globalThis[bridgeKey] === state) delete globalThis[bridgeKey]
        },
    }
    globalThis[bridgeKey] = state
    chrome.runtime.onMessage.addListener(onMessage)
    globalThis.addEventListener('pagehide', pagehide)
}
