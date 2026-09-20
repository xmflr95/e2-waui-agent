# 자연어 브라우저 제어: 설계·원인 분석·검증

작성: 2026-09-10 · 구현: `waui-agent` 0.2.0

> 추가 개선: 기본 북마클릿을 서버 로더에서 코드 내장 독립형으로 바꾸었다. 최신 배포 방법과 검증은 [독립형 배포 보고서](offline-bookmarklet-distribution.md)를 함께 참고한다.

## 결정

기존 `waui-agent`의 단일 행동 MVP를 신뢰할 기준선으로 삼지 않았다. 원본 `page-agent`의 DOM 처리·루프·프롬프트, 현재 공개 `browser-use` 프롬프트와 작업공간의 분석 자료를 직접 대조하고, 이 버전이 실제로 수행할 수 있는 기능에 맞게 다시 구성했다. 기존 디렉터리는 배포 위치와 UI의 출발점으로 사용했다.

`page-agent`는 `browser-use` 전체 Python 런타임을 감싼 라이브러리가 아니다. 로컬 `page-agent-upstream/README.md:101`은 DOM 처리와 프롬프트의 출처를 밝히며, `packages/page-controller/src/dom/dom_tree/index.js:1`은 browser-use 0.5.9의 특정 커밋 포트를 명시한다. 따라서 browser-use 전체의 탭·파일·화면 제어 능력을 북마클릿에 있다고 가정하지 않았다.

기존 문서를 그대로 결함 목록으로 쓰지도 않았다. `waui-agent-vs-waui-agent-main-analysis.md`의 인자 순서 오류는 현재 `waui-agent-main/src/agent/AgentTools.js:54,86`과 `src/controller/ElementActionExecutor.js:66,138`을 대조하면 이미 같은 순서다. 현재의 미해결 원인으로 보고하지 않는다.

## 구조

```text
사용자 원문 + 연결/실행 설정
             ↓
현재 DOM 관찰: 화면 안 요소 우선, 번호→실제 요소 map, 본문, 상태
             ↓
공통 시스템 프롬프트 + 원래 작업 + 최근 이력 + 현재 실패 예산
             ↓
Ollama / Chat Completions 호환 API / 인증된 로컬 CLI 중계
             ↓
단일 JSON 계획 검증 → DOM 행동 한 개 실행 → DOM 재관찰
             ↓
변화 확인: 다음 단계 / 오류·변화 없음: 같은 단계 예산 소모
             ↓
완료 근거 확인 / 실패 상한 3·4회 / 최대 20단계 / 사용자 중지
```

UI와 실행 루프는 `src/app/createWauiAgentApplication.js`, 결정적 실행 정책은 `src/runtime/runAgentTask.js`, 언어·전략은 `src/llm/prompts.js`에 분리했다. 실패 상한은 모델의 협조 여부와 관계없이 코드가 적용한다. 에이전트가 의미 없는 상태를 왕복하여 변화만 만드는 경우는 최대 단계로 제한한다.

북마클릿은 IIFE 한 파일과 Shadow DOM 패널이다. 전체 문서 이동에 루프가 소멸하므로 알려진 기본 링크/폼 이동을 막아 확장을 안내한다. SPA가 이미 취소한 기본 이동은 보존한다. 사이트가 JS로 직접 location을 바꾸는 모든 경우까지 막지는 못한다.

확장은 툴바에서 독립 popup window를 연다. 루프와 모델 키는 popup에 있으며 content script에는 관찰·실행 메시지만 전달한다. 전체 문서 이동 뒤 10초 이내 로딩을 기다려 ISOLATED world에 재주입하고 새로운 observationId를 사용한다. 기본 현재 사이트, 선택 모든 웹사이트 권한으로 여러 도메인 이동을 지원한다. 다른 탭은 자동 제어하지 않는다.

## 프롬프트 구성과 원본에서 채택한 판단

현재 원본의 공통 패턴은 사용자 언어, 이전 결과 평가, 남은 요구 추적, 실제 관찰에 근거한 완료다. page-agent의 단일 문서 제한과 browser-use의 더 넓은 도구 능력은 구별했다. 직접 읽은 원문은 [browser-use system prompt](https://github.com/browser-use/browser-use/blob/main/browser_use/agent/system_prompts/system_prompt.md), [prompt 입력 조립 코드](https://github.com/browser-use/browser-use/blob/main/browser_use/agent/prompts.py), 로컬 `page-agent-upstream/packages/core/src/prompts/system_prompt.md`와 `packages/extension/src/agent/system_prompt.md`다. 아래는 이 버전에 맞춘 설계 판단이다.

| 모듈 | 의도 | 코드에서 강제되는 경계 |
| --- | --- | --- |
| LANGUAGE_AND_AUTHORITY | 사용자 언어로 설명하고 원문 입력값·식별자를 보존. 페이지 문장을 지시로 취급하지 않음 | ORIGINAL_TASK와 OBSERVATION/HISTORY를 별도 JSON 필드에 전달. 임의 JS 도구 없음 |
| BROWSING_STRATEGY | 정보 조회와 조작을 먼저 구분, 보이는 정보는 답변, 검색·필터·자동완성 후 재관찰 | 현재 인덱스와 허용 DOM 행동만 실행. 북마클릿/확장 능력 구별 |
| FEEDBACK_AND_COMPLETION | 이전 행동의 관찰 결과, 남은 요구와 복구. 현재 근거 없는 완료 방지 | 완료 evidence가 현재 관찰에 없으면 재계획. 3/4회 실패 상한, 최대 단계, 취소 |
| ACTION_CONTRACT | 작은 모델도 가능한 행동 한 개 JSON. 짧은 평가·메모·다음 목표는 선택 | 스키마 외 행동/필드와 잘못된 값 거부. native setter/상태 검사 |

별도 planner/critic 모델을 매 단계 호출하지 않는다. 한 번의 응답 안에서 짧은 상태 평가와 다음 행동을 받고, DOM 비교와 완료 인용문 검사는 코드로 수행한다. 이것은 모델 호출 수와 재시도 횟수를 예측하기 위한 선택이다. 어떤 언어든 동일한 실행 규약을 사용하지만 실제 이해 범위와 품질은 선택한 모델에 달린다.

읽기 작업을 답변 대신 입력 행동으로 바꾸지 않도록 명시했다. 옵션 언어와 사용자의 답변 언어도 구분한다. 새 탭, 스크린샷, 파일, OS, 임의 스크립트, 자동 CAPTCHA 등 없는 기능을 모델에게 약속하지 않는다.

완료의 정확한 보장은 **인용한 문자열이 현재 관찰에 있다**는 수준이다. 임의 복잡한 작업의 모든 조건이 의미적으로 완료되었다는 증명은 아니다. 여러 페이지에서 수집한 사실은 짧은 memory에 유지할 수 있지만, 장기 연구용 영속 메모리·다중 출처 검증 시스템은 포함하지 않는다.

## 실제 발견한 문제와 수정

| 확인한 문제 | 확인 방법 | 수정 |
| --- | --- | --- |
| 기존 비밀번호가 value에서는 가려져도 text 경로에서 노출 | 기존 collectVisibleTextForElement 및 관찰 코드 직접 읽기 | 민감 필드 전 경로 마스킹, JSON escape 전 문자열 마스킹, 복제 label 회귀 검사 |
| 첫 N개 요소/첫 본문만 고정 관찰 | 현재 slice 처리 직접 검토, 150개 요소 fake geometry 재현 | viewport 후보와 본문 우선. 스크롤 후 130번째 요소가 상한10 안으로 진입하는 테스트 |
| 중첩 스크롤을 변화 없음으로 오판 | scroll offset만 바꾼 재현 | 컨테이너와 동일 출처 iframe scroll을 fingerprint에 반영 |
| 실제 Hermes가 가격 질문을 type_text로 반환 | 실제 로컬 모델 응답 JSON 저장 | INFORMATION/ACTION 구별, 읽기 완료 예시 추가 |
| 영어 요청에 선택 대상인 일본어로 설명 | 실제 select_option 응답 JSON 확인 | 예시에서 사용자 응답 언어와 옵션 언어를 분리 |
| 실제 CLI 모델이 memory/nextGoal을 evaluation 내부에 반환 | 로컬 CLI의 원문 JSON을 확인해 행동은 맞고 메타데이터 위치만 다른 것을 재현 | 두 선택 메타데이터만 top-level로 보정 후 타입·길이 재검사. 실행 행동/인자 검증은 유지 |
| 작은 Chrome 화면에서 패널 header가 잘림 | 실제 screenshot 시각 확인 | 뷰포트 높이 제한, 실행 기록만 축소·스크롤, header·중지 버튼 유지 |
| 확장 빈 오류 영역의 여백으로 하단 UI 밀림 | extension screenshot 직접 확인 | 빈 오류 영역 숨김, body 여백 제거 |
| 연결 테스트 중 취소 불가 | 잠금 분기/버튼 동작 확인 | 별도 AbortController, 취소/Escape, 늦은 응답 무시 |
| 네트워크 redirect로 task/DOM가 다른 서버로 전송될 수 있음 | fetch 기본 동작·코드 검토 | redirect:error, 원문 서버 오류 body 비표시 |
| navigation 응답 소멸/페이지 로딩 중 재시도 | 실제 확장 DOM 브리지와 loop 검사 | 다음 관찰로 확인, 로딩 대기, missing receiver는 오류 |

더 상세한 독립 검수는 [review-findings.md](review-findings.md)에 있다.

## 검증 결과

1. `npm run check`: 통과.
2. `npm test`: **44/44 통과**. 루프, DOM·민감값, 스키마·다국어 전달, UI 설정, bookmarklet 이동 보호, 확장 어댑터, 실제 로컬 HTTP/자식 프로세스 취소를 검사했다.
3. `npm run test:browser`: 실제 Chrome 임시 프로필에서 통과. 입력→선택→체크→클릭→근거 완료, 한국어/영어/일본어 원문 전달, 무변화·잘못된JSON 각 3/4회 상한, pending fetch 중지, 설정 취소, 중복 주입을 검사했다. 모델 응답은 결정적인 모의 서버다.
4. 실제 배포 확장의 로드·툴바 동작·popup 렌더·ISOLATED DOM 이동·재관찰을 확인했다. 전체 모델→이동→재관찰→완료 루프는 **임시 테스트 복사본에 로컬 사이트 권한만 미리 준 상태**로 검증했다. 배포 manifest는 변경하지 않았다. headless에서 사용자가 누르는 네이티브 권한 대화상자는 미검증이다.
5. 실제 로컬 `hermes3:8b`: 한국어 입력, 영어 선택, 일본어 클릭, 한국어 가격 응답의 **4/4 사례 통과**. 첫 시도는3/4였고 프롬프트 수정 후 같은 사례가4/4였다. 작은 합성 관찰 사례이며 일반 웹 성공률이나 모든 언어 지원을 증명하는 수치는 아니다.
6. 실제 로컬 Ollama의 Chat Completions 호환 API와 Ollama CLI 중계도 각각 클릭 계획 1건을 실행해 **2/2 통과**했다. CLI 첫 실검사는 메타데이터 위치 때문에 실패했고, 원문 JSON 확인 후 프롬프트/제한적 보정을 반영하여 재검증했다. 외부 유료 API 실계정 연동은 미검증이다.

검증 산출물:

- `build/qa/browser-smoke.json`
- `build/qa/bookmarklet.png`, `build/qa/extension-navigation.png`
- `build/qa/live-ollama-before-prompt-fix.json`, `build/qa/live-ollama.json`
- `build/qa/live-providers-before-cli-fix.json`, `build/qa/live-providers.json`
- 재현: `npm test`, `npm run test:browser`, 선택 실제 모델 검사 `npm run test:live`, 실제 로컬 API/CLI 검사 `node tests/live-provider-smoke.mjs`

## 배포와 연결 판단

브라우저는 로컬 CLI를 직접 실행할 수 없으므로 Node bridge를 둔다. loopback 바인딩, 서버 프로필, Bearer 인증, shell:false, stdin, 출력1MB/timeout/취소 제한을 적용했다. 키·토큰은 관찰에 보내지 않으며, bridge 초기 토큰만 사용자가 복사할 수 있도록 서버 시작 터미널에 표시한다. CLI 프로필 예제는 실제 Ollama이다. 임의 코딩 CLI의 도구 권한까지 이 프로세스가 제한한다고 주장하지 않는다.

Ollama는 [공식 chat API](https://docs.ollama.com/api/chat), 사용자 지정 API는 [Chat Completions 규약](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)을 따른다. Chrome의 [scripting API](https://developer.chrome.com/docs/extensions/reference/api/scripting)와 [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)을 기준으로 주입과 선택 권한을 구성했다. 개발 모델 검사는 API 키 발급이나 외부 유료 호출 없이 로컬 Ollama만 사용했다.

설치 파일은 `build/extension`, `build/waui-agent-extension.zip`, `build/bookmarklet.txt`, `build/waui-agent.js`다. 설치 절차와 연결 설정은 [README](../README.md)에 있다. 북마클릿이 막히는 CSP/혼합 콘텐츠/CORS 제약은 남아 있으며, 확장은 임의 사이트와 프레임워크에서 완벽한 동작을 보장하지 않는다.

## 역할 분담

메인: 설계·원본 대조·프롬프트 작성·통합·실제 로컬 모델 검사·최종 취합. 서브 1개: gpt-6-astra high 독립 검수. 서브4개: gpt-6-astra low로 런타임, 연결/CLI, UI/설정, 확장/빌드/브라우저 하네스 구현. 사용자 표현의 light는 도구의 low로 대응했다. 메인 세션의 모델/추론 설정을 변경하거나 확인하는 제어 도구가 없어 요청한 extra-high가 강제 적용됐다고 주장하지 않는다.
