> 초기 버전 기록: 이 문서는 2026-04 구현을 설명합니다. 2026-09-10의 현재 설치·실행·검증은 [README](../README.md)와 [새 설계 보고서](simple-agent-design-and-verification.md)를 기준으로 합니다.

# 파일 구조와 분리 이유

## 한국어 버전

### 왜 프로젝트를 여러 파일로 나눴는가

이 프로젝트는 유행처럼 파일을 쪼갠 것이 아니라, 책임을 기준으로 분리했습니다.
브라우저 자동화 코드에 아직 익숙하지 않은 개발자도 읽을 수 있어야 하기 때문입니다.

각 분리는 결국 하나의 질문에 답합니다.

- 이 파일은 무엇을 책임지는가

### `src/launcher.js`

존재 이유:

- 북마클릿 로딩에는 일반 UI 코드와 다른 관심사가 있기 때문
- 런처는 자기 자신의 스크립트 URL을 이해하고 중복 주입을 막아야 하기 때문

### `src/app/*`

존재 이유:

- 애플리케이션 조립은 저수준 DOM 자동화 세부사항과 책임이 다르기 때문
- 실행 흐름을 DOM 유틸리티 안에 묻어 두지 않고 읽기 좋게 유지하기 위해서

### `src/runtime/*`

존재 이유:

- 페이지 관찰과 페이지 액션 실행은 자동화의 핵심 책임이기 때문
- 앞으로 휴리스틱을 개선할 때 가장 독립적으로 변화할 가능성이 높은 영역이기 때문

### `src/llm/*`

존재 이유:

- 모델 전송 로직은 UI보다 더 자주 바뀔 가능성이 있기 때문
- 로컬 제공자를 다른 방식으로 바꿔도 애플리케이션 전체를 다시 쓰지 않도록 분리하기 위해서

### `src/ui/*`

존재 이유:

- 채팅 표면은 자체 수명주기, DOM 구조, 접근성, 스타일 토큰을 갖기 때문
- 레이아웃 코드가 런타임 코드와 뒤섞이지 않게 하기 위해서

### `scripts/*`

존재 이유:

- 로컬 개발과 북마클릿 생성은 브라우저 런타임이 아니라 운영용 작업이기 때문
- 이 코드가 Node.js에서 실행된다는 점을 분명히 드러내기 위해서

### `docs/*`

존재 이유:

- 설계 의도, 정책, 파일 책임을 소스코드를 열기 전에 먼저 볼 수 있어야 하기 때문
- 유지보수자가 나중에 판단 근거를 다시 찾기 쉽게 하기 위해서

### 앞으로 파일을 더 추가할 때의 분리 기준

새 파일을 만들려면 최소한 다음 세 가지에 답할 수 있어야 합니다.

1. 새 파일이 어떤 책임을 소유하는가
2. 왜 기존 파일에 넣으면 안 되는가
3. 이 분리 덕분에 앞으로 어떤 변경이 쉬워지는가

이 답이 약하다면, 새 파일은 아직 필요하지 않을 가능성이 높습니다.

---

# File Structure And Separation Rationale

## Why the project is split into multiple files

The code is separated by responsibility, not by arbitrary technical fashion.
This project must stay readable for people who are still building confidence in browser automation code.

Each split answers one question.

## `src/launcher.js`

Why it exists:

- bookmarklet loading has special concerns that should not be mixed with UI or automation logic
- the launcher must understand its own script URL and guard against duplicate injection

## `src/app/*`

Why it exists:

- application wiring is different from low-level automation details
- this layer keeps business flow readable without burying it inside DOM helpers

## `src/runtime/*`

Why it exists:

- page observation and page action execution are the core automation responsibilities
- these files are the most likely area to evolve independently as we improve heuristics

## `src/llm/*`

Why it exists:

- model transport logic changes for different local providers more often than the UI should
- isolating the client makes it easier to add another local adapter later without rewriting the application

## `src/ui/*`

Why it exists:

- the chat surface has its own lifecycle, DOM tree, accessibility concerns, and style tokens
- keeping it separate prevents runtime code from becoming tangled with layout concerns

## `scripts/*`

Why it exists:

- local development and bookmarklet generation are operational tasks, not runtime browser logic
- keeping them in `scripts` makes it obvious that they run in Node.js, not in the target webpage

## `docs/*`

Why it exists:

- design intent, dependency policy, and file responsibilities should be visible without reading source code first
- the team explicitly asked for written explanations that make future maintenance easier

## Separation rule for future work

When adding a file, the author should be able to explain:

1. what responsibility the new file owns
2. why that responsibility does not belong in an existing file
3. what future change becomes easier because of the split

If those answers are weak, the new file probably should not exist.
