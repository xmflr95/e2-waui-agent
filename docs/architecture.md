> 초기 버전 기록: 이 문서는 2026-04 구현을 설명합니다. 2026-09-10의 현재 설치·실행·검증은 [README](../README.md)와 [새 설계 보고서](simple-agent-design-and-verification.md)를 기준으로 합니다.

# Waui Agent 아키텍처

## 한국어 버전

### 왜 이 프로젝트는 작게 시작하는가

이 프로젝트의 목표는 처음부터 `page-agent` 전체 기능을 다시 만드는 것이 아닙니다.
우선은 클린룸 방식으로, 사람이 읽기 쉬우면서도 나중에 안전하게 확장할 수 있는 기본 구조를 만드는 것이 목표입니다.

그래서 첫 번째 버전에서는 의도적으로 다음을 제외했습니다.

- 복잡한 tool-calling 오케스트레이션
- 확장 프로그램 백그라운드 스크립트
- 다중 탭 제어
- 호스팅 모델 제공자 연동
- 큰 의존성 트리

### 첫 번째 마일스톤 아키텍처

현재 구조는 다섯 개의 단순한 계층으로 나뉩니다.

### 1. 런처

파일:

- `src/launcher.js`

책임:

- 북마클릿이 주입한 모듈 스크립트에서 실행
- 중복 주입 방지
- 스타일시트 로드
- 스크립트 URL에서 런타임 설정 추출
- 애플리케이션 시작

### 2. 애플리케이션 조립 계층

파일:

- `src/app/createWauiAgentApplication.js`
- `src/app/runtimeConfiguration.js`

책임:

- UI, 런타임, 로컬 모델 클라이언트 연결
- 사용자 입력을 한 단계 계획 요청으로 변환
- 실행 수명주기를 이해하기 쉬운 흐름으로 유지

### 3. 페이지 런타임

파일:

- `src/runtime/createPageObservation.js`
- `src/runtime/createAutomationPlanner.js`
- `src/runtime/executePlannedPageAction.js`

책임:

- 현재 페이지 관찰
- 읽기 쉬운 인터랙티브 요소 목록 수집
- 간결한 계획용 프롬프트 구성
- 모델 응답 검증
- 클릭 또는 텍스트 입력 실행

현재 런타임이 "한 번의 다음 액션"으로 제한된 이유는
클린룸 초기 구현 단계에서 오류 표면을 작게 유지하기 위해서입니다.

### 4. 로컬 모델 클라이언트

파일:

- `src/llm/createOllamaChatClient.js`

책임:

- 로컬 Ollama HTTP API 호출
- JSON 출력 요구
- 응답을 예측 가능한 객체로 파싱

현재는 별도 백엔드를 거치지 않고 Ollama를 직접 호출합니다.
스택을 단순하게 유지하기 위한 선택입니다.

### 5. 인페이지 UI 계층

파일:

- `src/ui/createAgentSurface.js`
- `src/ui/waui-agent.css`

책임:

- 바텀 시트 채팅 UI 렌더링
- 대화 기록과 상태 표시
- 사용자 작업 입력 수집
- 런타임이 사용할 시각 피드백 훅 제공

UI는 Shadow Root 안에서 렌더링되므로
대상 페이지의 스타일이 우리 레이아웃을 쉽게 깨뜨리지 못합니다.

## 이 아키텍처가 현재 제약에 맞는 이유

- 바닐라 JavaScript와 브라우저 기본 API 안에 머문다.
- 비전문가도 코드를 따라갈 수 있을 정도의 가독성을 유지한다.
- 번들러 없이도 북마클릿 기반 로딩이 가능하다.
- 서드파티 UI 프레임워크와 런타임 패키지를 피한다.
- 로컬 Ollama 호출이 눈에 보이고, 나중에 교체하기도 쉽다.

## 첫 번째 마일스톤 이후의 다음 단계

- 더 강한 DOM 관찰 휴리스틱
- 다단계 실행 루프
- 모델 전송 전 민감정보 마스킹 강화
- 브라우저 호환성이 강제할 때만 선택하는 로컬 Node 브리지
- 모델/엔드포인트 변경을 위한 richer settings UI

---

# Waui Agent Architecture

## Why this project starts small

The goal is not to rebuild the full `page-agent` feature set immediately.
The goal is to produce a cleanroom, understandable baseline that can be extended safely.

That means the first version intentionally avoids:

- complex tool-calling orchestration
- extension background scripts
- cross-tab control
- hosted model providers
- large dependency trees

## First milestone architecture

The first milestone is split into five simple layers.

### 1. Launcher

File:

- `src/launcher.js`

Responsibility:

- run from a bookmarklet-injected module script
- avoid duplicate injection
- load the stylesheet
- build runtime configuration from the script URL
- start the application

### 2. Application wiring

Files:

- `src/app/createWauiAgentApplication.js`
- `src/app/runtimeConfiguration.js`

Responsibility:

- connect the UI, runtime, and local model client
- translate user input into a one-step planning request
- keep the execution lifecycle understandable

### 3. Page runtime

Files:

- `src/runtime/createPageObservation.js`
- `src/runtime/createAutomationPlanner.js`
- `src/runtime/executePlannedPageAction.js`

Responsibility:

- inspect the current page
- collect a readable list of interactive elements
- build a compact planning prompt
- validate the model response
- execute a click or text input

The runtime is deliberately limited to a one-step plan because that keeps the error surface small while the cleanroom implementation is new.

### 4. Local model client

File:

- `src/llm/createOllamaChatClient.js`

Responsibility:

- call the local Ollama HTTP API
- request JSON output
- parse the response into a predictable object

The current client talks directly to Ollama instead of going through a custom backend because that keeps the stack simpler.

### 5. In-page UI surface

Files:

- `src/ui/createAgentSurface.js`
- `src/ui/waui-agent.css`

Responsibility:

- render the bottom chat sheet
- show conversation history and status
- capture the user task
- expose visual feedback hooks for runtime actions

The UI is isolated in a shadow root so page styles do not easily break the assistant layout.

## Why this architecture fits the stated constraints

- It stays inside vanilla JavaScript and browser APIs.
- It keeps the code readable enough for non-experts to trace.
- It allows bookmarklet-based loading without a bundler.
- It avoids third-party UI frameworks and runtime packages.
- It keeps the local Ollama call visible and easy to replace later.

## Planned next steps after the first milestone

- stronger DOM heuristics for difficult pages
- multi-step execution loop
- safer masking of sensitive text before model calls
- optional local Node bridge only if browser compatibility forces it
- richer settings surface for model and endpoint changes
