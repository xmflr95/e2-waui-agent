> 초기 버전 기록: 이 문서는 2026-04 구현을 설명합니다. 2026-09-10의 현재 설치·실행·검증은 [README](../README.md)와 [새 설계 보고서](simple-agent-design-and-verification.md)를 기준으로 합니다.

# WAUI Agent 호출 흐름과 작동 원리

## 1. 문서 목적

이 문서는 현재 `waui-agent` 코드가 실제로 어디서 시작해서 어떤 순서로 호출되고,
어떤 이벤트에 의해 다음 함수가 실행되며,
각 기능이 내부적으로 어떤 원리로 동작하는지 상세하게 설명하기 위해 작성되었습니다.

이 문서의 기준은 현재 사용 중인 실제 코드 경로입니다.

- [scripts/dev-server.mjs](../scripts/dev-server.mjs)
- [scripts/generate-bookmarklet.mjs](../scripts/generate-bookmarklet.mjs)
- [src/launcher.js](../src/launcher.js)
- [src/app/runtimeConfiguration.js](../src/app/runtimeConfiguration.js)
- [src/app/createWauiAgentApplication.js](../src/app/createWauiAgentApplication.js)
- [src/ui/createAgentSurface.js](../src/ui/createAgentSurface.js)
- [src/llm/createOllamaChatClient.js](../src/llm/createOllamaChatClient.js)
- [src/runtime/createAutomationPlanner.js](../src/runtime/createAutomationPlanner.js)
- [src/runtime/createPageObservation.js](../src/runtime/createPageObservation.js)
- [src/runtime/executePlannedPageAction.js](../src/runtime/executePlannedPageAction.js)

## 2. 전체 구조를 한 문장으로 요약하면

현재 구조는 다음 순서로 작동합니다.

1. 개발자가 로컬 서버를 띄운다.
2. 개발자가 북마클릿 문자열을 생성한다.
3. 사용자가 북마클릿을 클릭한다.
4. 브라우저가 `launcher.js`를 현재 페이지에 주입한다.
5. `launcher.js`가 앱 인스턴스를 만들거나 기존 인스턴스를 재사용한다.
6. 앱이 UI, 페이지 관찰기, 로컬 모델 클라이언트, 액션 실행기를 연결한다.
7. 사용자가 작업을 입력하고 전송한다.
8. 페이지 관찰 결과가 만들어진다.
9. 로컬 Ollama가 "다음 한 단계 액션"을 JSON으로 반환한다.
10. 브라우저가 클릭 또는 입력을 실행한다.
11. UI가 결과 메시지와 시각 피드백을 표시한다.

## 3. 시작점은 어디인가

현재 코드의 시작점은 하나가 아니라 다음 세 가지입니다.

### 3.1 개발 서버 시작점

파일:

- [scripts/dev-server.mjs](../scripts/dev-server.mjs)

역할:

- `waui-agent` 디렉터리의 파일을 로컬에서 정적으로 서빙한다.
- 북마클릿이 가져갈 `src/launcher.js`와 CSS 파일을 제공한다.
- 예제 페이지인 `examples/demo-page.html`도 함께 제공한다.

실행 예:

```bash
npm run dev
```

이 명령이 열어 주는 핵심 URL:

- `http://127.0.0.1:4173/src/launcher.js`
- `http://127.0.0.1:4173/src/ui/waui-agent.css`
- `http://127.0.0.1:4173/examples/demo-page.html`

### 3.2 북마클릿 생성 시작점

파일:

- [scripts/generate-bookmarklet.mjs](../scripts/generate-bookmarklet.mjs)

역할:

- 로컬 `launcher.js`를 가리키는 북마클릿 문자열을 만든다.
- `ollamaBaseUrl`, `model`, `requestTimeoutMilliseconds` 같은 값을
  `launcher.js` URL의 쿼리 문자열에 붙인다.

실행 예:

```bash
npm run bookmarklet -- --model qwen3:8b
```

출력 결과:

- `javascript:(()=>{ ... script.src="http://127.0.0.1:4173/src/launcher.js?..."; ... })();`

즉, 북마클릿의 실질적인 목적은
"현재 페이지에 `type=\"module\"` 스크립트로 `launcher.js`를 삽입하는 것"입니다.

### 3.3 브라우저 런타임 시작점

파일:

- [src/launcher.js](../src/launcher.js)

역할:

- 북마클릿이 실제로 불러오는 첫 런타임 파일이다.
- 기존 앱 인스턴스가 있으면 재사용한다.
- 없으면 새 앱을 생성한다.

즉, 실제 자동화 런타임의 첫 번째 코드 실행 지점은 `src/launcher.js`입니다.

## 4. 북마클릿 클릭 후 호출 순서

여기서는 사용자가 북마크를 클릭한 뒤부터 어떤 함수가 어떤 순서로 불리는지 자세히 설명합니다.

### 4.1 북마클릿이 하는 일

북마클릿 문자열은 현재 페이지의 `document.documentElement` 아래에 새 `<script type="module">` 요소를 추가합니다.

핵심 동작:

1. 기존 `waui-agent-launcher-script`가 있으면 제거
2. 새 `<script>` 생성
3. `type="module"` 설정
4. `src`를 `launcher.js?...query`로 지정
5. 문서에 삽입

이 단계에서 아직 UI는 생성되지 않습니다.
단지 `launcher.js`가 현재 페이지에서 실행 가능한 상태가 됩니다.

### 4.2 `src/launcher.js` 실행

파일:

- [src/launcher.js](../src/launcher.js)

호출 순서:

1. `createWauiAgentApplication` import
2. `readRuntimeConfigurationFromScriptUrl` import
3. `window.__wauiAgentApplication` 확인
4. 이미 앱이 있으면 `focusTaskComposer()` 호출
5. 앱이 없으면:
   - `readRuntimeConfigurationFromScriptUrl(import.meta.url)` 호출
   - `createWauiAgentApplication(runtimeConfiguration)` 호출
   - 반환된 앱 인스턴스를 `window.__wauiAgentApplication`에 저장

작동 원리:

- 같은 북마클릿을 여러 번 눌러도 UI가 계속 중복 생성되지 않게 하기 위한 싱글턴 구조입니다.
- 이미 만들어진 앱이 있으면 새로 조립하지 않고 입력창 포커스만 다시 줍니다.

## 5. 런타임 설정은 어떻게 읽는가

파일:

- [src/app/runtimeConfiguration.js](../src/app/runtimeConfiguration.js)

핵심 함수:

- `readRuntimeConfigurationFromScriptUrl`

이 함수가 하는 일:

1. `import.meta.url`을 `URL` 객체로 변환
2. 쿼리 문자열에서 다음 값을 읽음
   - `ollamaBaseUrl`
   - `model`
   - `requestTimeoutMilliseconds`
   - `maximumPageElementsForObservation`
3. 숫자 설정은 `readIntegerWithFallback`으로 정리
4. 끝 슬래시는 `removeTrailingSlash`로 정리
5. CSS 주소도 같은 기준으로 생성

이 구조의 장점:

- 전역 설정 객체가 없어도 된다.
- 북마클릿 하나로 모델/주소/타임아웃을 바꿀 수 있다.
- 앱 코드는 "설정이 이미 정리되어 들어온다"는 전제만 유지하면 된다.

## 6. 앱은 어떻게 조립되는가

파일:

- [src/app/createWauiAgentApplication.js](../src/app/createWauiAgentApplication.js)

핵심 함수:

- `createWauiAgentApplication`

호출 순서:

1. `createAgentSurface` 호출
2. `createOllamaChatClient` 호출
3. `createAutomationPlanner` 호출
4. `createPlannedPageActionExecutor` 호출
5. `agentSurface.setSubmitHandler(...)` 등록
6. `agentSurface.focusTaskComposer()` 호출
7. 앱 제어 객체 반환

즉, 이 파일은 실제로 다음 다섯 가지를 연결합니다.

- UI
- 페이지 관찰
- 모델 호출
- 브라우저 액션 실행
- 사용자 입력 제출 흐름

## 7. UI는 어떻게 만들어지는가

파일:

- [src/ui/createAgentSurface.js](../src/ui/createAgentSurface.js)

핵심 함수:

- `createAgentSurface`

### 7.1 UI 생성 순서

1. 기존 UI가 있으면 `window.__wauiAgentUi?.dispose?.()`로 정리
2. 내부 상태 객체 생성
   - `isOpen`
   - `isBusy`
   - `statusText`
   - `messages`
   - `submitHandler`
3. 호스트 DOM 생성
4. Shadow Root 생성
5. CSS 링크 삽입
6. 런처 버튼 + 시트 + 상태줄 + 메시지 로그 + 입력 폼 HTML 삽입
7. 필요한 요소 참조 저장
8. 이벤트 리스너 연결
9. 전역 디버깅 훅 `window.__wauiAgentUi` 등록
10. 외부에 노출할 메서드 반환

### 7.2 왜 Shadow DOM을 쓰는가

현재 UI는 주입되는 대상 사이트의 CSS 영향을 가능한 한 덜 받기 위해 Shadow DOM 안에서 렌더링됩니다.

이 방식의 목적:

- 기존 사이트의 CSS reset 회피
- 버튼/입력창/레이아웃 스타일 충돌 완화
- 우리 UI 스타일의 예측 가능성 증가

### 7.3 UI가 제공하는 외부 메서드

`createAgentSurface()`가 반환하는 주요 메서드:

- `setSubmitHandler`
- `appendUserMessage`
- `appendAssistantMessage`
- `setStatus`
- `setBusyState`
- `focusTaskComposer`
- `showActionFeedbackForElement`
- `dispose`

즉, 상위 앱은 UI 내부 DOM을 직접 만지지 않고 이 메서드들만 사용합니다.

## 8. UI 이벤트별 호출 흐름

현재 UI는 여러 이벤트에 따라 서로 다른 함수들을 부릅니다.

### 8.1 런처 버튼 클릭

이벤트:

- `launcherButtonElement.addEventListener('click', handleLauncherClick)`

호출 순서:

1. `handleLauncherClick`
2. `toggleSheet`
3. 내부적으로 `openSheet` 또는 `closeSheet`
4. `render`

작동 원리:

- 열린 상태면 닫고
- 닫힌 상태면 연다

### 8.2 닫기 버튼 클릭

이벤트:

- `closeButtonElement.addEventListener('click', handleCloseClick)`

호출 순서:

1. `handleCloseClick`
2. `closeSheet`
3. `render`

### 8.3 배경 클릭

이벤트:

- `backdropElement.addEventListener('click', handleBackdropClick)`

호출 순서:

1. `handleBackdropClick`
2. `closeSheet({ restoreFocus: false })`
3. `render`

특징:

- 포커스 복원은 하지 않는다.

### 8.4 입력창에 글자를 입력할 때

이벤트:

- `taskInputElement.addEventListener('input', handleTaskInput)`

호출 순서:

1. `handleTaskInput`
2. `resizeTaskComposer`

작동 원리:

- 텍스트가 길어질수록 `scrollHeight`에 맞춰 입력창 높이를 늘린다.

### 8.5 Enter 키를 눌렀을 때

이벤트:

- `taskInputElement.addEventListener('keydown', handleTaskInputKeydown)`

호출 규칙:

- `Enter`만 누르면 `composerFormElement.requestSubmit()`
- `Shift+Enter`면 줄바꿈
- `Escape`면 `closeSheet()`

즉, 사용자는 채팅 UI처럼 입력할 수 있습니다.

### 8.6 폼 제출

이벤트:

- `composerFormElement.addEventListener('submit', handleSubmit)`

호출 순서:

1. `handleSubmit`
2. `state.submitHandler(nextTaskDescription)` 호출

여기서 `state.submitHandler`는
상위 앱 조립 단계인 `createWauiAgentApplication()` 안에서 등록한 콜백입니다.

즉, UI는 여기서부터 상위 실행 로직으로 제어를 넘깁니다.

### 8.7 문서 전역 Escape 키

이벤트:

- `document.addEventListener('keydown', handleDocumentKeydown)`

호출 순서:

1. `handleDocumentKeydown`
2. `closeSheet`

역할:

- 포커스가 입력창 밖에 있어도 Escape 로 닫을 수 있게 한다.

### 8.8 버튼 포인터 다운

이벤트:

- `pointerdown` on launcher / close / send button

호출 순서:

1. `handleRipplePointerdown`
2. `renderClickRippleAtPoint`

역할:

- 클릭 결과와 무관하게 "눌림" 피드백을 즉시 제공한다.

## 9. 실제 작업 제출 후 호출 순서

이제 사용자가 실제로 작업을 입력하고 전송했을 때의 런타임 흐름을 설명합니다.

### 9.1 상위 제출 콜백 시작

파일:

- [src/app/createWauiAgentApplication.js](../src/app/createWauiAgentApplication.js)

등록된 콜백:

- `agentSurface.setSubmitHandler(async (userTaskDescription) => { ... })`

실행 순서:

1. 중복 실행 여부 확인
2. `isTaskRunning = true`
3. `agentSurface.setBusyState(true)`
4. `agentSurface.appendUserMessage(userTaskDescription)`
5. `agentSurface.setStatus('Reading the current page…')`

이 단계의 목적:

- 사용자가 작업이 접수되었음을 바로 볼 수 있게 한다.
- 동시에 새 입력이 들어오지 않도록 잠시 UI를 잠근다.

### 9.2 페이지 관찰

호출:

- `createPageObservation(maximumPageElementsForObservation)`

이 함수 내부 동작:

1. 미리 정한 selector 로 후보 요소 수집
2. `isRelevantForObservation`으로 필터링
3. 최대 개수 제한
4. 각 요소에 1부터 시작하는 인덱스 부여
5. `describeInteractiveElement`로 한 줄 설명 생성
6. 페이지 제목, URL, 뷰포트, 스크롤 위치, 헤딩 요약 생성
7. 최종 `pageObservationText` 생성

반환값:

- `pageObservationText`
- `interactiveElementsByIndex`
- `observedElementCount`

왜 중요한가:

- 현재 시스템은 스크린샷 기반이 아니라 "텍스트 요약된 DOM 관찰" 기반이기 때문이다.

### 9.3 계획 생성

호출 순서:

1. `automationPlanner.planActionForCurrentPage(...)`
2. 내부에서 `ollamaChatClient.planSinglePageAction(...)`
3. 내부에서 `fetch(`${ollamaBaseUrl}/api/chat`, ...)`

실제 전송 내용:

- 시스템 메시지:
  - 허용되는 행동 타입 설명
  - JSON만 응답하라는 규칙
  - `targetIndex`와 `inputText` 규칙
- 사용자 메시지:
  - 사용자의 작업 문장
  - 현재 페이지 관찰 텍스트

응답 처리 순서:

1. HTTP 상태 검사
2. JSON 파싱
3. `message.content` 추출
4. `extractFirstJsonObject`로 JSON 복구 시도
5. `normalizePlannedAction`으로 행동 타입 검증

현재 허용 행동:

- `click_element`
- `type_text`
- `complete`

## 10. 액션 실행은 어떻게 되는가

파일:

- [src/runtime/executePlannedPageAction.js](../src/runtime/executePlannedPageAction.js)

호출:

- `plannedPageActionExecutor.executePlannedPageAction(plannedAction, interactiveElementsByIndex)`

### 10.1 공통 흐름

1. `targetIndex`로 실제 DOM 요소 찾기
2. 존재하지 않으면 오류
3. `actionType`에 따라 분기

### 10.2 클릭 액션 흐름

호출 순서:

1. `performVisibleClick`
2. `scrollIntoView`
3. `waitForMilliseconds(250)`
4. `actionFeedbackPresenter.showActionFeedbackForElement(...)`
5. 아래 이벤트 순서 실행
   - `mouseenter`
   - `mouseover`
   - `mousedown`
   - `focus`
   - `mouseup`
   - `click()`
6. `waitForMilliseconds(150)`

작동 원리:

- 단순 `click()`만 호출하지 않고 사람이 누르는 흐름에 조금 더 가깝게 흉내 낸다.
- 자동화가 어디에 일어났는지 사용자도 볼 수 있게 한다.

### 10.3 입력 액션 흐름

호출 순서:

1. `performVisibleTextInput`
2. `scrollIntoView`
3. `waitForMilliseconds(250)`
4. `showActionFeedbackForElement`
5. `focus`
6. 요소 타입 분기

분기:

- `HTMLInputElement` / `HTMLTextAreaElement`
  - `setNativeInputValue`
  - `input` 이벤트 발생
  - `change` 이벤트 발생
- `contenteditable`
  - `textContent` 변경
  - `InputEvent('input')`
  - `change` 이벤트 발생

작동 원리:

- React 같은 프런트엔드 프레임워크도 값 변경을 감지할 수 있게 이벤트를 직접 발생시킨다.

### 10.4 완료 액션 흐름

`actionType === 'complete'`인 경우:

- 실제 DOM 액션은 하지 않는다.
- 모델의 `statusSummary`를 실행 결과로 사용한다.

## 11. 시각 피드백은 어떻게 동작하는가

파일:

- [src/ui/createAgentSurface.js](../src/ui/createAgentSurface.js)

관련 함수:

- `showActionFeedbackForElement`
- `showTargetMarker`
- `renderClickRippleAtPoint`
- `clearFeedback`

호출 순서:

1. 런타임이 `showActionFeedbackForElement(targetElement, actionLabel)` 호출
2. UI가 대상 요소의 `getBoundingClientRect()` 계산
3. `showTargetMarker`로 박스와 라벨 표시
4. `renderClickRippleAtPoint`로 중심점 리플 표시
5. 일정 시간 후 `setTimeout`으로 자동 제거

효과:

- 무엇이 눌렸는지 알 수 있다.
- 자동화 결과를 사람 눈으로 추적하기 쉽다.
- 디버깅 때도 어느 요소를 선택했는지 바로 확인 가능하다.

## 12. 작업 완료 후 UI는 어떻게 정리되는가

상위 제출 콜백의 `finally` 블록에서 다음이 실행됩니다.

1. `isTaskRunning = false`
2. `agentSurface.setBusyState(false)`
3. `agentSurface.focusTaskComposer()`

즉:

- 실행 잠금 해제
- 버튼 재활성화
- 입력창으로 다시 돌아감

## 13. 전역 훅은 무엇이며 왜 존재하는가

현재 UI는 다음 전역 훅을 등록합니다.

- `window.__wauiAgentUi`

포함 메서드:

- `open`
- `close`
- `toggle`
- `setStatus`
- `appendUserMessage`
- `appendAssistantMessage`
- `showClickRippleAtPoint`
- `showClickRippleForEvent`
- `showTargetMarker`
- `clearFeedback`
- `focusTaskComposer`
- `dispose`
- `getState`

존재 이유:

- 개발 중 콘솔 디버깅
- 나중에 테스트 훅으로 활용 가능
- UI 상태를 외부에서 읽고 제어할 수 있음

주의:

- 이 훅은 내부 구조 전체를 노출하는 것이 아니라, 최소 메서드만 노출한다.

## 14. 정리와 해제는 어떻게 이루어지는가

관련 함수:

- `disposeSurface`
- `agentSurface.dispose()`
- `window.__wauiAgentApplication`

정리 시 수행되는 것:

- 타임아웃 정리
- 버튼/문서 이벤트 제거
- 전역 훅 제거
- 호스트 DOM 제거

이 구조가 필요한 이유:

- 북마클릿을 여러 번 눌러도 리스너 누적을 막기 위해
- 개발 중 새로 주입할 때 이전 UI를 안전하게 없애기 위해

## 15. 기능별 작동 원리 요약

### 15.1 싱글턴 앱 재사용

원리:

- `window.__wauiAgentApplication` 존재 여부 확인

효과:

- 북마클릿 반복 클릭 시 패널이 중복 생성되지 않음

### 15.2 URL 기반 설정 주입

원리:

- 북마클릿이 `launcher.js` URL의 쿼리 문자열에 설정을 넣음

효과:

- 전역 설정 파일이나 별도 백엔드 없이 모델/주소를 바꿀 수 있음

### 15.3 Shadow DOM UI 격리

원리:

- UI를 Shadow Root 안에 생성

효과:

- 대상 사이트 CSS와 충돌 감소

### 15.4 바쁜 상태 잠금

원리:

- `isTaskRunning`, `state.isBusy`, `setBusyState`

효과:

- 같은 단계가 겹쳐 실행되는 문제 감소

### 15.5 텍스트 기반 페이지 관찰

원리:

- 인터랙티브 요소를 인덱스와 요약 텍스트로 정리

효과:

- 스크린샷 없이도 모델이 대상 요소를 선택 가능

### 15.6 인덱스 기반 행동 선택

원리:

- 관찰 단계에서 만든 `interactiveElementsByIndex`를 실행 단계에서 재사용

효과:

- 모델은 CSS selector 대신 단순한 숫자 인덱스로 행동 대상을 고를 수 있음

### 15.7 로컬 전용 모델 호출

원리:

- `fetch`로 `http://127.0.0.1:11434/api/chat` 호출

효과:

- 현재 단계에서는 외부 모델 서비스 없이 로컬 환경만 사용

### 15.8 시각적 자동화 피드백

원리:

- 타깃 박스 + 리플 이펙트

효과:

- 자동화가 어디서 일어났는지 사람이 바로 확인 가능

## 16. 아직 없는 것

현재 흐름에 아직 포함되지 않은 기능:

- 다단계 반복 실행 루프
- `scroll` 전용 행동
- `select` 전용 행동
- 페이지 간 이동
- iframe / Shadow DOM 깊은 탐색
- 민감정보 마스킹
- 확장 프로그램 버전
- Node 중계 백엔드

즉, 현재 구조는 "한 번 관찰하고, 한 번 행동하는 로컬 MVP"에 맞춰져 있습니다.

## 17. 실제 호출 흐름을 가장 짧게 정리하면

현재 코드의 실제 호출 순서는 아래와 같습니다.

1. `npm run dev`
2. `npm run bookmarklet`
3. 사용자가 북마클릿 클릭
4. `src/launcher.js`
5. `readRuntimeConfigurationFromScriptUrl`
6. `createWauiAgentApplication`
7. `createAgentSurface`
8. 사용자가 입력 후 제출
9. `createPageObservation`
10. `createAutomationPlanner`
11. `createOllamaChatClient.planSinglePageAction`
12. Ollama `/api/chat`
13. `normalizePlannedAction`
14. `executePlannedPageAction`
15. `performVisibleClick` 또는 `performVisibleTextInput`
16. UI에 결과와 피드백 표시

이 순서가 현재 `waui-agent`의 핵심 동작 경로입니다.
