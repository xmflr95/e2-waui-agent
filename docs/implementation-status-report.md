> 초기 버전 기록: 이 문서는 2026-04 구현을 설명합니다. 2026-09-10의 현재 설치·실행·검증은 [README](../README.md)와 [새 설계 보고서](simple-agent-design-and-verification.md)를 기준으로 합니다.

# WAUI Agent 구현 현황 리포트

작성일: 2026-04-20

## 1. 요약

현재 `waui-agent`는 "북마클릿으로 페이지에 주입되는 로컬 전용 1단계 웹 자동화 MVP"까지 구현되어 있습니다.

핵심 방향:

- 클린룸 재구현
- 바닐라 JavaScript 중심
- 북마클릿 기반 주입
- 로컬 Ollama 직접 호출
- 페이지 하단 바텀 시트 UI
- 클릭/입력 중심의 단일 액션 자동화

아직은 범용 완성품이 아니라, 구조와 실행 흐름을 검증하기 위한 첫 번째 작동 버전입니다.

## 2. 구현 완료 범위

### 2.1 프로젝트 구조와 문서화

완료된 문서:

- [README.md](../README.md)
- [architecture.md](./architecture.md)
- [file-structure.md](./file-structure.md)
- [dependency-and-endpoint-policy.md](./dependency-and-endpoint-policy.md)
- [design-foundation.md](./design-foundation.md)
- [local-development.md](./local-development.md)

의미:

- 왜 파일을 나눴는지 설명이 있다.
- 현재 단계에서 허용되지 않은 의존성과 엔드포인트가 문서화되어 있다.
- Material 3 영감을 받은 디자인 기준이 정리되어 있다.

### 2.2 북마클릿 실행 경로

구현 파일:

- [src/launcher.js](../src/launcher.js)
- [scripts/generate-bookmarklet.mjs](../scripts/generate-bookmarklet.mjs)
- [scripts/dev-server.mjs](../scripts/dev-server.mjs)

현재 가능한 것:

- 로컬 개발 서버에서 `launcher.js`를 서빙한다.
- CLI 명령으로 북마클릿 문자열을 생성한다.
- 생성된 북마클릿이 `launcher.js`를 `type="module"`로 주입한다.
- 이미 실행 중인 패널이 있으면 새 패널을 겹쳐 만들지 않고 기존 패널을 재사용한다.

### 2.3 인페이지 UI

구현 파일:

- [src/ui/createAgentSurface.js](../src/ui/createAgentSurface.js)
- [src/ui/waui-agent.css](../src/ui/waui-agent.css)

현재 가능한 것:

- 페이지 하단에 떠 있는 바텀 시트 UI 생성
- 런처 버튼 표시
- 열기 / 닫기 / 토글
- 메시지 로그 표시
- 상태 문구 표시
- 입력창 자동 높이 조절
- 전송 버튼
- `Escape` 키 닫기
- 닫힐 때 포커스 복원
- Shadow DOM 기반 스타일 격리
- 클릭 리플 및 타깃 박스 표시

현재 성격:

- Material 3 원칙을 참고한 가벼운 자체 구현
- 외부 UI 라이브러리 없음
- 런타임 전역 훅 `window.__wauiAgentUi` 제공

### 2.4 페이지 관찰

구현 파일:

- [src/runtime/createPageObservation.js](../src/runtime/createPageObservation.js)

현재 가능한 것:

- 버튼, 링크, 입력창, 텍스트 영역, 셀렉트, `contenteditable`, `role=button/link` 등 단순 인터랙티브 요소 수집
- 숨김 요소, 비활성 요소, 우리 UI 내부 요소 제외
- 화면 제목, URL, 스크롤 위치, 헤딩 요약 수집
- 요소별 인덱스와 설명 텍스트 생성

현재 한계:

- Shadow DOM 깊은 탐색 없음
- iframe 내부 탐색 없음
- 고급 selector map 없음
- viewport 외 복잡한 컨테이너 스크롤 분석 없음

### 2.5 로컬 Ollama 호출

구현 파일:

- [src/llm/createOllamaChatClient.js](../src/llm/createOllamaChatClient.js)
- [src/runtime/createAutomationPlanner.js](../src/runtime/createAutomationPlanner.js)

현재 가능한 것:

- `POST /api/chat` 로 로컬 Ollama 호출
- JSON 형식 응답 요구
- 타임아웃 제어
- 응답이 조금 어긋나도 첫 JSON 객체 복구 시도
- `click_element`, `type_text`, `complete` 세 가지 행동만 허용

현재 한계:

- 다단계 agent loop 없음
- tool calling 없음
- 모델별 세부 보정 최소화
- 민감정보 마스킹 없음

### 2.6 브라우저 액션 실행

구현 파일:

- [src/runtime/executePlannedPageAction.js](../src/runtime/executePlannedPageAction.js)

현재 가능한 것:

- 인덱스로 대상 요소 찾기
- 클릭 전 스크롤 및 시각 피드백
- 클릭 이벤트 흐름 재현
- 텍스트 입력 및 `input` / `change` 이벤트 발생
- `contenteditable` 입력 처리

현재 한계:

- `select` 전용 처리 없음
- 체크박스, 라디오, 드래그 등 특수 상호작용 없음
- 문서/컨테이너 스크롤 액션 없음
- 액션 실패 복구 루프 없음

### 2.7 예제 페이지

구현 파일:

- [examples/demo-page.html](../examples/demo-page.html)

현재 가능한 것:

- 검색 버튼/입력창
- 로그인 버튼/입력창
- 링크 이동 대상

의미:

- 실제 브라우저 수동 검증에 사용할 로컬 테스트 페이지가 준비되어 있다.

## 3. 구현되지 않았거나 의도적으로 미룬 범위

현재 미구현:

- 다단계 계획-실행 반복 루프
- `scroll`, `select`, `hover`, `ask_user` 같은 추가 액션
- 페이지별 규칙 시스템
- 민감정보 마스킹
- 고급 DOM 인덱싱 안정화
- iframe / Shadow DOM 지원 강화
- 북마클릿이 막히는 사이트 대응용 대체 경로
- 테스트 하네스와 자동화 회귀 테스트
- 확장 프로그램 버전
- Node.js 중계 백엔드

의도적으로 미룬 이유:

- 첫 단계에서는 이해하기 쉬운 소스코드와 단순 실행 흐름을 우선하기로 했기 때문
- 사용자 승인 없이 새 라이브러리나 새 엔드포인트를 추가하지 않기로 했기 때문

## 4. 검증 완료 항목

직접 확인한 항목:

- `npm run check` 통과
- `npm run bookmarklet -- --model qwen3:8b` 실행 확인
- 로컬 정적 서버 실행 확인
- 아래 경로가 `200 OK` 로 열리는 것 확인
  - `/src/launcher.js`
  - `/src/ui/waui-agent.css`
  - `/examples/demo-page.html`

이 검증이 의미하는 것:

- 현재 소스는 문법적으로 깨지지 않는다.
- 북마클릿 문자열 생성 경로는 동작한다.
- 로컬 개발 서버는 런처/CSS/예제 페이지를 제공할 수 있다.

## 5. 아직 검증되지 않은 항목

아직 직접 검증하지 못한 항목:

- 실제 브라우저에서 북마클릿 클릭 후 시트가 뜨는지
- 실제 Ollama 모델이 JSON 계획을 안정적으로 반환하는지
- 타깃 사이트 CSP 가 스크립트 주입을 막는지
- React / Vue / 복잡한 SPA 입력 필드에서 동작이 충분히 안정적인지
- Shadow DOM / iframe / 무한 스크롤 페이지 대응력

현재 가장 큰 실전 리스크:

1. 대상 사이트의 CSP 때문에 북마클릿 주입이 막힐 수 있다.
2. 로컬 모델이 일관된 JSON 을 주지 않을 수 있다.
3. 복잡한 프런트엔드 프레임워크 입력 필드가 예상대로 반응하지 않을 수 있다.

## 6. 주석 정책

이번 수정으로 함수 주석은 한글 기준으로 정리했습니다.

앞으로의 기본 규칙:

- 함수 주석은 한글 우선으로 작성
- "무엇을 한다"보다 "왜 이 함수가 필요한지"를 먼저 설명
- 짧아도 좋지만, 호출 이유와 책임 경계는 드러나게 작성
- 영어는 외부 API 이름이나 고유 용어가 꼭 필요한 경우에만 보조적으로 사용

## 7. 다음 우선순위 제안

다음 작업 우선순위는 아래 순서가 적절합니다.

1. 실제 브라우저에서 북마클릿 주입과 Ollama 연동을 수동 검증
2. 클릭/입력 실패 사례를 기준으로 DOM 관찰 규칙 보정
3. `scroll` 액션 추가 여부 결정
4. 민감정보 마스킹 설계 시작
5. CSP 차단 사이트 대응 전략 문서화

## 8. 현재 결론

지금 상태의 `waui-agent`는 "처음부터 다시 만든, 읽기 쉬운 로컬 전용 웹 자동화 MVP"로 볼 수 있습니다.

즉, 지금은 다음이 가능한 단계입니다.

- 북마클릿으로 페이지에 패널을 띄울 준비가 되어 있음
- 로컬 모델에게 한 번의 다음 행동을 요청할 준비가 되어 있음
- 버튼 클릭과 텍스트 입력을 실행할 코드가 있음
- 시각 피드백으로 자동화 결과를 사용자에게 보여 줄 수 있음

반대로 아직 다음 단계는 아닙니다.

- 범용 웹사이트에서 안정적으로 돌리는 완성형 agent
- 다단계 복구 루프를 가진 고급 자동화 엔진
- 확장 프로그램이나 배포 제품 수준의 완성도
