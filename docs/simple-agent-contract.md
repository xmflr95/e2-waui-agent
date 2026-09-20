# 간단 버전 구현 계약 (2026-09-10)

기존 waui-agent를 확장한다. 상위 분석 문서는 참고하되 현재 코드로 재확인한다.
이번 사용자 요청으로 CLI·사용자 지정 API·Ollama 및 확장 프로그램 연결을 구현한다.
실제 키 생성, 유료 API 호출, 임의 CLI 명령 실행은 개발 검증에 필요하지 않다.

## 공통 설정

`src/app/settings.js`: `DEFAULT_SETTINGS`, `normalizeSettings(input)`.
필드: `provider` (ollama/api/cli), `siteAccess` (current/all, 기본 current), `endpoint` (기본 http://127.0.0.1:11434),
`model` (기본 hermes3:8b), `apiKey` (빈 문자열),
`bridgeUrl` (http://127.0.0.1:4173), `bridgeToken` (빈 문자열),
`cliProfile` (default), `failureLimit` (3 또는 4), `maxSteps` (20),
`timeoutMs` (60000), `maximumPageElementsForObservation` (100).

## 계획 및 실행

계획: `{ actionType, statusSummary, targetIndex?, inputText?, optionValue?, checked?, direction?, amount?, key?, url?, waitMs? }`.
허용 행동: click_element, type_text, select_option, set_checked, scroll,
press_key, wait, navigate, complete, report_error.
추가 공통 선택 메타데이터: evaluation({previousAction,evidence}), memory, nextGoal.
complete는 evidence(현재 관찰의 정확한 인용문 1~5개)를 필수로 받는다.

`createPageObservation(maximumElementCount)` →
`{ pageObservationText, interactiveElementsByIndex, observedElementCount, fingerprint }`.
DOM map은 페이지 내부에만 둔다. 관찰에는 비밀번호 값을 포함하지 않는다.
`createPlannedPageActionExecutor(feedback).executePlannedPageAction(action, map, { signal })`
→ `{ success, executionSummary }` (또는 오류 throw).

`runAgentTask(task, { observe, plan, execute, onEvent, signal, failureLimit, maxSteps, settleMs })`
→ `{ status: 'complete'|'failed'|'cancelled', message, history, completedSteps, attempts }`.
`plan(task, observationText, { cancellationSignal, history, stepInfo })`.
`observe({signal})`로 관찰 취소를 전달한다.
`execute(action, observation, { signal })`.
이벤트 `{type, message, step, attempt, action?}`. type은 status/plan/action/retry/complete/failed/cancelled.
단계별 3/4회 실패 상한에 계획 오류, 실행 오류, 변화 없는 반복을 합산한다.
무작위 LLM 내부 재시도를 두지 않는다. 완료와 실패를 구별한다.

## LLM

`createLlmClient(settings)` → `planSinglePageAction(task, observationText, options)` 및
`testConnection({ cancellationSignal } = {})`.
API는 Chat Completions 호환 프로토콜, Ollama는 /api/chat.
CLI는 중계 서버의 서버측 허용 프로필만 선택한다. 클라이언트가 실행파일/인자를 보내지 않는다.
토큰과 API 키를 URL, DOM 관찰, 실행 로그에 넣지 않는다.

## UI 및 앱

`createAgentSurface({styleSheetUrl?, styleText?, settings, onSettingsSave, onTestConnection, mode})`.
기존 setSubmitHandler, setStopHandler, setCloseHandler, setBusyState,
setStopButtonEnabled, appendUserMessage/AssistantMessage/StatusMessage/ErrorMessage,
setStatus, focusTaskComposer, showActionFeedbackForElement, dispose 유지.
추가 `getSettings()`, `updateSettings(settings)`. 연결 테스트 취소는 onCancelConnection 콜백.
설정 팝업/대화상자에서 연결과 실패 상한을 변경한다.

`createWauiAgentApplication(runtimeConfiguration, callbacks = {})`를 메인이 통합한다.
callbacks: `observe`, `execute`, `loadSettings`, `saveSettings`, `beforeRun`, `onDisposeRequested`. observe 콜백은 (maximumElementCount,{signal})을 받는다.
앱 반환: `focusTaskComposer()`, `dispose()`, `ready` (Promise).
bookmarklet은 기본 DOM adapter, extension은 popup window에서 별도 DOM adapter 사용.

## 확장 및 빌드

Manifest V3. 툴바 클릭으로 별도 popup window를 열어 페이지 이동/툴바 팝업 종료 후에도 루프 유지.
LLM 키와 요청은 확장 popup 내부에만 둔다. DOM 코드는 isolated world에 주입한다.
페이지 이동 후 재주입하여 관찰한다. 권한/제한 페이지 실패는 구체적으로 표시한다.
정식 esbuild로 북마클릿 IIFE 및 확장 DOM bundle 생성, 런타임 제3자 의존성 없음.
메인은 앱 통합과 문서, 구현자는 각 소유 모듈과 의미 있는 테스트를 맡는다.


## 독립형 배포 추가 계약

기본 북마클릿은 minified IIFE·CSS·프롬프트 전체를 내장한다. 생성된 단일 설치 HTML은 file://로 열어도 설치 가능하다. npm start는 prestart 빌드 후 선택 서버를 시작한다. 자세한 산출물·버전 갱신·LLM 서버 요구 구분은 [offline-distribution-contract.md](offline-distribution-contract.md)를 따른다.
