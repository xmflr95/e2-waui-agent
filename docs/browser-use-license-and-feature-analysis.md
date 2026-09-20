# `waui-agent`와 `browser-use`의 관계, 라이선스, 배포 리스크, 기능 확장 제안

작성일: 2026-04-22  
범위:

- 현재 작업공간의 `waui-agent` 소스와 설계 문서
- `browser-use` 공식 저장소와 공식 문서
- 작업공간의 기존 내부 분석 문서

주의:

- 이 문서는 엔지니어링/오픈소스 운영 관점의 분석이다.
- 법률 자문은 아니다.
- 실제 공개 배포, 상용 계약, 투자/인수 실사 대응 전에는 법무 검토가 필요하다.

---

## 1. 핵심 결론

### 1.1 지금의 `waui-agent`는 `browser-use`를 "쓰고 있다"고 보기는 어렵다

현재 코드 기준 `waui-agent`는 `browser-use` 라이브러리 코드를 임포트하거나 포팅해서 사용하고 있지 않다.

지금 구조는 오히려 다음에 가깝다.

- 제품 아이디어 영역에서는 `browser-use` / `page-agent`와 같은 계열에 속한다
- 하지만 현재 구현은 `waui-agent` 쪽에서 따로 작성한 cleanroom형 최소 구현이다

즉:

- **제품 방향은 유사**
- **코드 계보는 현재 시점에서는 별개**

그래서 "page-agent를 포크한 느낌의 제품"이라는 설명은 제품 전략 관점에서는 맞을 수 있지만,
"그래서 현재 `browser-use` 코드를 사용 중이다"라는 결론은 **지금 코드만 보면 성립하지 않는다**.

### 1.2 `browser-use`의 현재 공식 오픈소스 라이선스는 MIT다

`browser-use` 현재 공식 저장소의 `LICENSE`는 MIT이고, 패키지 메타데이터도 MIT로 분류한다.

MIT의 실무적 의미:

- 사용 가능
- 수정 가능
- 재배포 가능
- 상용 사용 가능
- 판매/서브라이선스 가능

핵심 의무:

- **저작권 고지와 라이선스 고지를 유지해야 한다**

즉, `browser-use` 코드를 실제로 가져다 수정해서 배포해도 **원칙적으로 가능**하다.  
다만 그 경우는 "문제 없음"이 아니라 "MIT 의무를 지키면 가능"이 정확한 표현이다.

### 1.3 현재 `waui-agent`의 배포 리스크는 라이선스보다 "실제 복사 여부 입증"에 더 달려 있다

현재 `waui-agent` 문서와 소스는 cleanroom 성격을 꽤 분명하게 주장한다.

그래서 리스크는 크게 두 갈래다.

1. 정말 cleanroom이면:
   - `browser-use`나 `page-agent` 라이선스 의무가 직접 붙지 않을 가능성이 높다
2. 나중에 DOM 포트, 프롬프트, 설명 문구, 툴 정의를 직접 가져오면:
   - MIT notice 유지가 필요해진다
   - `page-agent`를 통해 가져온 경우 `browser-use` lineage까지 보수적으로 고지하는 편이 안전하다

### 1.4 `waui-agent`에 가장 좋은 다음 단계는 `browser-use`의 "폭"을 그대로 따라가는 게 아니라, 맞는 부분만 선별적으로 흡수하는 것이다

`browser-use`는 지금 이미 범위가 넓다.

- 브라우저 제어
- 멀티탭
- 파일 시스템
- 추출
- 스크린샷
- MCP
- CLI
- 원격/클라우드 브라우저
- 프로필/인증
- 관측/텔레메트리
- 다양한 watchdog

하지만 현재 `waui-agent`의 원칙은 다음이다.

- 바닐라 JS
- 로컬 Ollama만
- 북마클릿 주입형
- 외부 런타임 의존성 최소화
- cleanroom 유지

그래서 좋은 전략은:

- **브라우저 내장형 bookmarklet에 맞는 기능만 먼저 추가**
- **브라우저 밖 인프라 기능은 나중에 확장 레이어로 분리**

이다.

---

## 2. 지금 `waui-agent`는 왜 아직 cleanroom 쪽에 가깝다고 보는가

근거는 현재 소스에 있다.

### 2.1 DOM 관찰 구현이 `page-agent`/`browser-use` 포트 구조와 다르다

현재 `waui-agent`는 단순 CSS selector 기반 후보 수집 후 한 줄 요약을 만든다.

근거:

- [waui-agent/src/runtime/createPageObservation.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/runtime/createPageObservation.js:1)

관찰 특징:

- `querySelectorAll`로 인터랙티브 후보를 수집
- 가시성 필터를 거친다
- `[index] tag role inputType text placeholder label` 수준의 텍스트로 요약한다

이건 `page-agent`가 가진 DOM tree port, selector map, flatten serializer 계층과 구조적으로 다르다.

### 2.2 프롬프트도 `browser-use` 스타일 에이전트 루프가 아니라 1-step planner다

근거:

- [waui-agent/src/llm/createOllamaChatClient.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/llm/createOllamaChatClient.js:111)

현재 시스템 메시지는 매우 단순하다.

- local web automation planner
- 정확히 한 단계 액션만 선택
- actionType은 `click_element`, `type_text`, `complete`만 허용

즉 `browser-use`/`page-agent`의 긴 system prompt, history reasoning schema, tool registry 표현을 직접 들고 온 구조가 아니다.

### 2.3 액션 실행기 역시 현재는 최소 구현이다

근거:

- [waui-agent/src/runtime/executePlannedPageAction.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/runtime/executePlannedPageAction.js:1)

현재는:

- 클릭
- 텍스트 입력
- 완료

만 있다.

`browser-use` 현재 내장 툴 세트와 비교하면 범위가 매우 좁다.

### 2.4 문서상으로도 cleanroom 의도가 반복해서 명시돼 있다

근거:

- [waui-agent/README.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/README.md:15)
- [waui-agent/docs/architecture.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/docs/architecture.md:7)
- [waui-agent/docs/dependency-and-endpoint-policy.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/docs/dependency-and-endpoint-policy.md:7)

핵심 문구:

- `page-agent`, `web-ui-agent` 소스를 재사용하지 않는다
- cleanroom baseline
- third-party runtime library 금지

즉 현재는 "page-agent를 포크해서 이름만 바꾼 프로젝트"라기보다,  
"page-agent와 browser-use를 분석 참고한 cleanroom bookmarklet agent"가 더 정확하다.

---

## 3. `browser-use`의 현재 라이선스는 무엇인가

### 3.1 공식 라이선스

공식 저장소 `LICENSE` 기준 `browser-use`는 MIT License다.

근거:

- `LICENSE` 첫 줄: MIT License
- copyright holder: Gregor Zunic

핵심 조항:

- use, copy, modify, merge, publish, distribute, sublicense, sell 허용
- 단, copyright notice + permission notice 포함 의무

### 3.2 패키지 메타데이터도 MIT로 일치한다

근거:

- `pyproject.toml` classifiers에 `License :: OSI Approved :: MIT License`

### 3.3 서비스와 라이브러리는 구분해야 한다

공식 README는 open-source library는 MIT라고 밝히면서도,
Browser Use services에는 Terms of Service / Privacy Policy가 따로 있다고 적는다.

이 차이는 중요하다.

- **오픈소스 코드 사용**: MIT
- **Browser Use Cloud / 서비스 사용**: 별도 ToS / Privacy 적용

즉, 코드만 가져다 쓰는 것과 Cloud/서비스를 쓰는 것은 같은 문제가 아니다.

---

## 4. 네가 수정해서 배포하면 문제가 될까

결론부터 쓰면:

- **현재 `waui-agent`처럼 cleanroom이면 대체로 낮은 리스크**
- **`browser-use` 또는 `page-agent` 코드를 실제 복사했다면 MIT 고지만 지키면 배포 가능**
- **다만 hosted service, telemetry, 브랜딩 혼동, 모델 라이선스는 별도 체크**

아래처럼 시나리오를 나누는 게 정확하다.

## 4.1 시나리오 A: 지금처럼 cleanroom 구현을 계속 유지

이 경우 가장 유리하다.

조건:

- `browser-use` 코드 파일을 복사하지 않음
- `page-agent` 포트 파일을 복사하지 않음
- system prompt 문구를 베끼지 않음
- 툴 설명, README 문장, 예제 코드, 주석을 그대로 가져오지 않음

이 경우 기대 효과:

- 저작권/라이선스 의무가 직접 붙지 않을 가능성이 크다
- "아이디어 차용"과 "표현 복사"를 구분할 수 있다

실무 리스크:

- 누가 봤을 때 너무 유사하면 cleanroom 주장 신뢰도가 떨어질 수 있다
- 그래서 문서, 커밋 이력, 설계 메모를 남겨 두는 게 중요하다

현재 `waui-agent`는 이 시나리오에 비교적 가깝다.

## 4.2 시나리오 B: `browser-use` 코드를 일부 직접 가져온다

예:

- built-in tools 일부 차용
- prompt 일부 복사
- docs 예제 일부 복사
- extraction/file/tool 관련 코드 포팅

이 경우:

- MIT라서 **가능**
- 하지만 **license notice 유지가 필수**

실무적으로 해야 할 것:

1. `browser-use`의 LICENSE 포함
2. 복사/포팅한 파일에 출처 주석 유지
3. NOTICE 또는 attribution 문서 추가
4. 문서에서 일부 기능이 `browser-use` 기반임을 명시

## 4.3 시나리오 C: `page-agent`를 통해 간접적으로 가져온다

이 경우가 미묘하다.

`page-agent`는 이미 `browser-use` 기반 DOM/prompt 포트를 포함한다.

즉:

- `page-agent`의 포트 파일을 복사하면
- 사실상 `page-agent`와 `browser-use` 양쪽 lineage가 걸린다

실무적으로는 다음이 가장 안전하다.

1. `page-agent` MIT notice 유지
2. `page-agent`가 고지한 `browser-use` acknowledgment도 함께 유지
3. 문서에 lineage를 숨기지 않기

법률적으로 언제나 두 notice가 반드시 강제된다고 단정하기보다는,
**운영 리스크를 줄이는 보수적 OSS hygiene**로 보는 편이 맞다.

## 4.4 시나리오 D: Browser Use Cloud / 서비스까지 사용한다

이 경우는 MIT만 보면 안 된다.

추가 체크:

- Browser Use Cloud Terms of Service
- Privacy Policy
- 서비스 과금/데이터 처리

현재 `waui-agent` 정책은 로컬 Ollama만 허용하고 있으므로,
이 경로는 지금 설계 원칙과도 맞지 않는다.

## 4.5 시나리오 E: `browser-use` 예제/문서 문구를 많이 가져온다

코드보다 오히려 이쪽이 실수하기 쉽다.

예:

- README 문장
- prompt 문장
- examples 코드
- docs 설명 블록

MIT 저장소라 해도 이런 표현을 많이 베껴 오면

- 사실상 포크/변형 배포처럼 보이고
- cleanroom 주장과 충돌한다

그래서 cleanroom을 계속 유지할 거면  
**문장, 예시, 설명 텍스트도 새로 쓰는 편이 낫다**.

## 4.6 현재 `waui-agent` 쪽에서 오히려 먼저 정리할 것

현재 [waui-agent/package.json](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/package.json:1)은:

- `"license": "UNLICENSED"`

상태다.

이 뜻:

- 지금은 기본적으로 "all rights reserved" 성격에 가깝다
- 네가 외부에 공개 배포하려면 **네 프로젝트 라이선스도 정해야 한다**

즉 사용자 질문에 대한 중요한 역포인트는:

- `browser-use`는 MIT라서 비교적 자유롭다
- 하지만 **현재 `waui-agent`는 아직 공개 사용 조건을 선언하지 않았다**

오픈소스로 공개할 생각이면:

- MIT
- Apache-2.0
- BSD-2/3

같은 permissive license 중 하나를 명시적으로 선택하는 게 자연스럽다.

---

## 5. 배포 전에 권장하는 실제 체크리스트

## 5.1 cleanroom 유지 전략일 때

배포 전 체크:

1. `browser-use` / `page-agent` 파일 직접 복사본이 없는지 확인
2. system prompt 문구 유사도 점검
3. README/예제 문장 유사도 점검
4. DOM 분석 로직이 특정 포트 파일과 구조적으로 지나치게 닮지 않았는지 점검
5. 설계 문서와 구현 문서를 보관
6. `waui-agent` 자체 라이선스 선택

## 5.2 일부 차용 전략일 때

배포 전 체크:

1. `LICENSE` 포함
2. 제3자 NOTICE 또는 attribution 문서 추가
3. 복사/포트 파일 헤더 유지
4. OSS attribution을 README 또는 docs에 노출
5. telemetry / cloud / remote dependency가 있다면 별도 정책 검토

## 5.3 제품/브랜드 관점의 보수적 권장

라이선스와 별개로 다음은 피하는 편이 좋다.

- 프로젝트 이름을 `browser-use`와 헷갈리게 짓는 것
- README에서 lineage를 의도적으로 숨기는 것
- cleanroom이라고 적어 놓고 실제로는 포트 파일을 그대로 들여오는 것

---

## 6. `browser-use`의 현재 기능 지형도

현재 `browser-use`는 더 이상 "클릭/입력 몇 개 있는 라이브러리" 수준이 아니다.  
기능 층이 여러 개다.

## 6.1 내장 기본 툴 계층

공식 Available Tools 문서 기준 기본 툴 범주는 다음과 같다.

### Navigation & Browser Control

- `search`
- `navigate`
- `go_back`
- `wait`

### Page Interaction

- `click`
- `input`
- `upload_file`
- `scroll`
- `find_text`
- `send_keys`

### JavaScript Execution

- `evaluate`

### Tab Management

- `switch`
- `close`

### Content Extraction

- `extract`

### Visual Analysis

- `screenshot`

### Form Controls

- `dropdown_options`
- `select_dropdown`

### File Operations

- `write_file`
- `read_file`
- `replace_file`

### Task Completion

- `done`

즉 현재 `browser-use`는 이미:

- 브라우저 조작
- 텍스트 추출
- 파일 읽기/쓰기
- 시각 확인
- 탭 관리

까지 통합된 agent surface를 제공한다.

## 6.2 브라우저 구성/인증 계층

공식 문서와 README 기준:

- real browser profile 재사용
- storage state persistence
- 2FA/TOTP 흐름
- remote browser via CDP
- Cloud browser
- proxy / geo 설정

즉 "로그인된 실제 브라우저 상태"를 재사용하는 기능이 강하다.

## 6.3 운영/프로덕션 보강 계층

README와 코드 디렉터리 기준 다음 보강층이 보인다.

- Cloud browser / hosted infrastructure
- CLI
- MCP server
- observability
- telemetry
- benchmark

또 코드상 watchdog 계층이 따로 존재한다.

`browser_use/browser/watchdogs` 디렉터리 예:

- `captcha_watchdog.py`
- `downloads_watchdog.py`
- `permissions_watchdog.py`
- `popups_watchdog.py`
- `screenshot_watchdog.py`
- `security_watchdog.py`
- `storage_state_watchdog.py`
- `crash_watchdog.py`

즉 `browser-use`의 현재 강점은 단순 동작 API보다도  
**운영 환경에서 에이전트를 안정화하는 보조 레이어가 두텁다**는 점이다.

## 6.4 통합 계층

현재 공식 표면:

- MCP server
- Claude Code skill
- CLI
- Gmail integration
- Cloud integrations

즉 `browser-use`는 단독 라이브러리에서 끝나지 않고  
외부 agent ecosystem과 이어지는 연결점이 많다.

---

## 7. `waui-agent`에 추가하면 좋은 기능: 적합도 기준 분석

여기서는 "`browser-use`에 있다"가 아니라 "`waui-agent` 제약 안에서 유효한가"를 기준으로 본다.

현재 `waui-agent` 제약:

- 바닐라 JS
- bookmarklet
- in-page
- local Ollama only
- 외부 엔드포인트 금지
- third-party runtime 의존성 금지

근거:

- [waui-agent/docs/dependency-and-endpoint-policy.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/docs/dependency-and-endpoint-policy.md:27)

## 7.1 가장 추천하는 추가 기능

### A. 다단계 실행 루프

현재는 1-step planner다.

근거:

- [waui-agent/src/llm/createOllamaChatClient.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/llm/createOllamaChatClient.js:11)

추천 이유:

- 실사용 가치가 가장 큼
- `browser-use`와 `page-agent`의 본질적 차별점도 여기에 있음
- 현재 구조를 깨지 않고 단계적으로 올릴 수 있음

권장 범위:

- 최대 step 수 제한
- step history 유지
- 각 step 후 DOM 다시 관찰
- stuck detection
- user stop이 planning뿐 아니라 다음 step 진입도 막게 만들기

적합도: 매우 높음

### B. `wait`, `scroll`, `select_dropdown`, `send_keys`

현재 `waui-agent`는 click/type/complete만 있다.

이건 너무 좁다.  
실제 웹 자동화 실패의 많은 부분은 "더 기다려야 함", "스크롤해야 함", "드롭다운을 골라야 함", "Enter/Escape가 필요함"에서 나온다.

추천 이유:

- 북마클릿 구조에서도 구현 가능
- 런타임 복잡도 대비 효용이 큼
- `browser-use` 내장 툴 중에서도 가장 범용적

적합도: 매우 높음

### C. `search_page` / `find_elements` 같은 zero-cost 탐색 유틸리티

`browser-use` 현재 강점 중 하나는 LLM 토큰을 안 쓰는 보조 탐색 툴이다.

`waui-agent`에서도 매우 유용하다.

예:

- 페이지에서 특정 텍스트 존재 확인
- CSS selector로 항목 수 파악
- href/src/aria-* 추출

장점:

- DOM 읽기 비용이 작다
- local Ollama 토큰 낭비를 줄인다
- 디버깅에도 좋다

북마클릿 환경에서도 브라우저 기본 API로 구현 가능하다.

적합도: 매우 높음

### D. structured extraction

`browser-use`의 `extract`는 현재 매우 강력한 기능이다.

`waui-agent`에도 다음처럼 축소 적용하면 좋다.

- 페이지 본문 텍스트/표/리스트를 모아
- 사용자 질의에 맞춰 structured JSON을 뽑는 로컬 추출 모드

현재 Ollama direct 구조와도 잘 맞는다.

단, 현재 endpoint policy 안에서는:

- 외부 OCR/vision에 기대지 않고
- DOM/text 기반으로 해야 한다

적합도: 높음

### E. 민감정보 마스킹

현재 `waui-agent`는 로컬 Ollama만 쓰지만,  
그렇다고 무조건 안전하다고 가정하면 안 된다.

추가하면 좋은 것:

- 이메일/전화번호/주민번호/카드패턴 마스킹
- password field 기본 제외
- `data-waui-agent-ignore` / `data-waui-agent-mask` 속성
- 전송 전 preview

이건 `browser-use`의 production-grade 방향에서 배워올 수 있는 가장 실용적인 기능 중 하나다.

적합도: 매우 높음

### F. action verification / autocomplete handling

`browser-use`는 현재 입력 후 실제 값이 달라졌는지, autocomplete 필드인지 같은 세부 처리를 한다.

`waui-agent`도 필요하다.

추천 포인트:

- 입력 후 실제 value 재검사
- autocomplete/combobox 탐지
- input 후 suggestion 등장 시 다음 행동 유도
- click 후 target disappear / navigation / modal open 여부 확인

적합도: 높음

### G. popup / overlay detector

watchdog 전체를 다 가져올 필요는 없지만,
페이지 내 자동화에서 가장 흔한 blocker는 popup, cookie banner, modal이다.

현재 bookmarklet 구조에서도 다음 정도는 가능하다.

- fixed overlay 후보 탐지
- "닫기", "허용", "동의", "나중에" 버튼 우선 후보 표시
- 실행 전 blocker 존재 경고

적합도: 높음

## 7.2 중기적으로 좋은 기능

### H. 세션 기록 / 내보내기

현재는 UI 기록만 있다.

추가 추천:

- 세션 히스토리 JSON 내보내기
- 최근 N회 작업 저장
- 마지막 성공 step 재실행

`browser-use`의 filesystem까지 갈 필요는 없지만,  
bookmarklet용 lightweight history는 충분히 가치가 있다.

적합도: 중간 이상

### I. 로컬 companion을 통한 cross-page / multi-tab

현재 `waui-agent` 철학과는 조금 다르지만,
장기적으로는 가장 큰 기능 점프 포인트다.

방법:

- 브라우저 확장 또는 로컬 bridge 별도 도입
- 그 위에서 탭 이동 / 다운로드 / 파일 업로드 / 캡처 제공

이건 사실상 `page-agent` extension 또는 `browser-use`의 browser session 계층에 가까운 확장이다.

bookmarklet 단독 단계에서는 과하고,
**2단계 제품**으로 분리하는 게 맞다.

적합도: 중기

### J. MCP server 또는 local API bridge

현재 `waui-agent`는 end-user 도구지만,
나중에는 다른 agent가 호출할 수 있는 로컬 브라우저 작업 엔진이 될 수 있다.

추천 형태:

- 지금 bookmarklet UI는 유지
- 나중에 local Node bridge나 extension companion 위에
- 간단한 MCP/API surface 추가

하지만 현재 endpoint/dependency policy와는 어긋나므로 다음 단계다.

적합도: 장기

## 7.3 지금 당장은 비추천인 기능

### K. full screenshot / vision-first 설계

이건 `browser-use` 현재 강점 중 하나지만,
bookmarklet 단독 브라우저 JS 안에서는 깔끔하게 구현하기 어렵다.

이유:

- 페이지 스크린샷은 브라우저 권한 문제
- 외부 라이브러리 없이 안정 구현 어려움
- current policy와 충돌 가능

지금은 DOM/text 강화가 더 낫다.

### L. 파일 업로드 자동화

웹 보안 모델 때문에 in-page JS만으로 file input에 임의 파일을 넣는 건 제한이 크다.

즉 `browser-use`처럼 upload까지 가려면:

- 확장
- 로컬 브리지
- 사용자 file picker takeover

중 하나가 필요하다.

지금은 우선순위가 아니다.

### M. Cloud browser / stealth / proxy / CAPTCHA solving

이건 `browser-use` Cloud의 강점이지만,
현재 `waui-agent` 원칙과 정면 충돌한다.

충돌 지점:

- 로컬 Ollama only
- remote endpoint 금지
- bookmarklet 인페이지 툴

따라서 지금 단계에선 비추천이다.

### N. telemetry / observability SaaS

`browser-use`는 telemetry와 observability 문서를 제공한다.

하지만 현재 `waui-agent` 정책은:

- telemetry 금지
- analytics endpoint 금지

다.

그래서 지금은 외부 SaaS 모니터링보다

- 로컬 debug export
- console-friendly trace
- in-page dev inspector

가 더 맞다.

---

## 8. 추천 로드맵

## 8.1 v0.2 추천

가장 먼저 추가:

1. multi-step loop
2. `wait`
3. `scroll`
4. `select_dropdown`
5. `send_keys`
6. autocomplete handling
7. action verification

이 단계만 해도 체감 성능이 크게 오른다.

## 8.2 v0.3 추천

다음으로 추가:

1. `search_page`
2. `find_elements`
3. structured extraction
4. popup/overlay detection
5. sensitive data masking
6. session history export

이 단계부터는 "한 번 클릭해주는 도구"를 넘어서  
"현실적으로 쓸 만한 페이지 작업 어시스턴트"가 된다.

## 8.3 v0.4 이후

별도 확장 트랙:

1. local Node bridge 또는 extension companion
2. cross-page / tabs
3. downloads/uploads
4. screenshot capture
5. MCP/local API

이건 지금 bookmarklet core와 분리해 설계하는 게 맞다.

---

## 9. 최종 판단

### 9.1 네 질문에 대한 짧은 답

> "내가 지금 만드는 `waui-agent`는 어찌보면 `browser-use`의 기능을 쓰는 거네?"

현재 기준으로는:

- **기능 아이디어 계열은 맞다**
- **코드를 직접 쓰는 건 아니다**

즉 "제품군은 유사하지만 현재 구현은 별개"가 정확하다.

> "page-agent를 포크한 느낌으로 만드는 거니까?"

제품 방향은 그렇게 볼 수 있다.  
하지만 현재 코드는 포크라기보다 cleanroom 재구현에 가깝다.

> "`browser-use` 라이선스는 어떻게 되나?"

- 현재 공식 오픈소스 라이선스는 **MIT**

> "이런 식으로 수정해서 배포하면 문제될까?"

- cleanroom 유지: 대체로 낮은 리스크
- 실제 코드/프롬프트/문구 복사: MIT notice 유지하면 배포 가능
- Cloud/서비스 사용: 별도 ToS/Privacy 확인 필요
- 그리고 `waui-agent` 자체도 현재는 `UNLICENSED`이므로 네 프로젝트 라이선스도 정해야 한다

### 9.2 실무적으로 가장 좋은 선택

현재 네 상황에서는 이 전략이 가장 낫다.

1. `waui-agent`는 cleanroom 유지
2. `browser-use` / `page-agent`는 기능 참고 문헌으로만 사용
3. 먼저 북마클릿에 맞는 고효율 기능만 추가
4. 공개 배포 전 `waui-agent` 자체 라이선스 선택
5. 혹시라도 코드 차용이 생기면 즉시 attribution 체계 추가

---

## 10. 공식 소스 링크

### `browser-use` 공식

- Repository: https://github.com/browser-use/browser-use
- License: https://github.com/browser-use/browser-use/blob/main/LICENSE
- README: https://github.com/browser-use/browser-use/blob/main/README.md
- Open-source intro: https://docs.browser-use.com/open-source/introduction
- Available tools: https://docs.browser-use.com/open-source/customize/tools/available
- Add custom tools: https://docs.browser-use.com/open-source/customize/tools/basics
- Remote browser: https://docs.browser-use.com/open-source/customize/browser/remote
- Real browser: https://docs.browser-use.com/open-source/customize/browser/real-browser
- Authentication: https://docs.browser-use.com/customize/browser/authentication
- CLI: https://docs.browser-use.com/open-source/browser-use-cli
- MCP server: https://docs.browser-use.com/open-source/customize/integrations/docs-mcp
- Telemetry: https://docs.browser-use.com/open-source/development/monitoring/telemetry
- Observability: https://docs.browser-use.com/development/monitoring/observability

### 현재 작업공간 로컬 근거

- [waui-agent/README.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/README.md:1)
- [waui-agent/package.json](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/package.json:1)
- [waui-agent/src/runtime/createPageObservation.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/runtime/createPageObservation.js:1)
- [waui-agent/src/llm/createOllamaChatClient.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/llm/createOllamaChatClient.js:1)
- [waui-agent/src/runtime/executePlannedPageAction.js](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/src/runtime/executePlannedPageAction.js:1)
- [waui-agent/docs/architecture.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/docs/architecture.md:1)
- [waui-agent/docs/dependency-and-endpoint-policy.md](/Users/hanchanghui/Documents/ai/page-agent/waui-agent/docs/dependency-and-endpoint-policy.md:1)
- [page-agent-browser-use-research.md](/Users/hanchanghui/Documents/ai/page-agent/page-agent-browser-use-research.md:1)
