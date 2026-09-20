# 간단 버전 독립 검수

검수 기준: `simple-agent-contract.md` (2026-09-10). 독립 검수자는 소스와 모의 응답으로 직접 검증했다. 메인 구현자가 수행한 실제 브라우저·로컬 모델 검증은 저장된 결과 산출물과 대조했고 아래 추가 기록에 구별해 적었다.

## 설계 확인

- 단계별 실패 상한 3/4는 **첫 실패를 포함한 총 횟수**다. 계획 오류, 실행 오류, 변화 없음이 같은 상한을 공유해야 한다. 실제 DOM 변화가 확인됐을 때만 해당 실패 카운터를 초기화한다.
- 업스트림 `packages/llms/src/index.ts`의 `withRetry`는 `attempt <= maxRetries`이므로 최초 호출에 추가 재시도를 더한다. 새 계약의 총 실패 횟수와 의미가 다르다. 업스트림 내부 재시도 구조를 그대로 옮기지 않는다.
- `complete`는 완료, `report_error`는 실패다. 안전한 다음 행동이 없다는 이유만으로 완료를 반환하면 안 된다.
- 확장 UI에서 루프와 자격증명을 유지하고, isolated world에는 관찰/행동만 전달한다. 전체 페이지 이동 시 DOM map을 폐기하고 새 문서에서 다시 관찰해야 한다.
- 북마클릿은 실행 페이지의 JavaScript와 강한 보안 경계를 제공하지 않는다. 설정 UI를 Shadow DOM에 넣는 것만으로 키가 안전하게 격리됐다고 설명하면 안 된다. CSP/혼합 콘텐츠/CORS에 따른 실행 제한도 배포 방식의 실제 한계다.

## 기존 문서와 코드

- 상위 `waui-agent-vs-waui-agent-main-analysis.md`의 AgentTools/ElementActionExecutor 인자 순서 결함은 현재 코드에서 메인 검수자가 재확인하여 오래된 진단으로 판정했다. 과거 문서의 결함 목록을 현재 미해결 목록으로 재사용하지 않는다.
- 이전 `dependency-and-endpoint-policy.md`, `implementation-status-report.md`, `design-foundation.md`의 Ollama 전용·단일 행동·번들러/중계/확장 미승인 설명은 이번 계약과 맞지 않는다. 이번 구현에 맞게 현행 문서 또는 역사적 문서임을 구별해야 한다.
- 초기 소스의 `collectFormControlValue`는 비밀번호를 가리지만 `collectVisibleTextForElement`는 같은 값을 `text=`에 노출했다. 현재 관찰 구현은 이 경로를 제거했다.

## 발견 및 수정 확인

| 발견 | 근거와 영향 | 처리 |
| --- | --- | --- |
| 중첩 스크롤의 변화 누락 | 기존 fingerprint가 최상위 scroll offset만 포함해 컨테이너/iframe 스크롤 후에도 무변화 실패 | scrollable 요소 인덱싱과 중첩 scroll offset 반영. DOM 모의 테스트로 offset만 바꿔 fingerprint 변화 확인 |
| JSON 이스케이프된 비밀번호 누락 | 비밀번호 `p"ass`를 aria-label에 복제하면 stringify 후 raw 문자열 치환으로 가릴 수 없음 | stringify replacer에서 문자열 값을 먼저 가림. 따옴표/역슬래시 비밀번호와 JSON.parse된 label 회귀 검증 |
| 대기 시간 계약 불일치 | planner가 허용한 0ms를 500ms, 30000ms를 10000ms로 실행 | executor를 0~30000ms로 정렬 |
| API 자동 리다이렉트 | 기본 fetch follow는 307/308 응답으로 관찰/task body를 다른 목적지에 보낼 수 있음 | 세 provider 공통 `redirect: 'error'`; 요청 옵션 테스트 확인. cross-origin Authorization 유출로 단정하지 않음 |
| 연결 테스트 취소 불가 | pending 동안 취소 버튼과 Escape까지 막혀 최대 timeout 동안 UI에서 중단 불가 | UI 취소 콜백, Escape, 이전 요청 결과 무시 구현. 앱의 connectionController.abort 연결도 소스 확인 |
| 확장 오류의 URL 노출 | 주입 실패 시 tab.url과 브라우저 원문 오류를 그대로 출력해 query/fragment 자격증명이 기록에 남을 수 있음 | 오류에는 protocol/hostname만 표시; 독립 모의 API 재현에서 user/password/query/hash 미노출 확인 |
| 확장 연결 실패를 성공 취급 | receiving-end 없음과 탭 종료까지 탐색 성공 문구로 처리 | 이 경우 오류 반환. 탐색에 따른 port 소멸은 결과 불확실로 표시하고 다음 관찰에서 확인 |
| 코딩 CLI 예제의 권한 오해 | read-only sandbox를 planner 전용 제한으로 해석하면 파일 읽기 도구 권한이 남음 | 기본 배포 프로필 예제는 Ollama CLI만 유지. 다른 CLI의 도구/파일 접근은 별도 격리 설계 필요 |

## 독립 실행 검증

- `node --test tests/runtime.test.mjs tests/provider.test.mjs tests/extension-adapter.test.mjs tests/settings.test.mjs`: 완료 evidence/설정 검증 추가 후 24/24 통과.
- 추가 실행 검증: 실패 상한 4에서 scroll/wait 행동을 교대로 반환해도 같은 무변화 실패 예산으로 정확히 4회 만에 종료.
- 추가 실행 검증: 계획 반환 직전 signal을 중지하면 execute 호출 0회, 결과 cancelled.
- 추가 실행 검증: 확장 주입 실패 오류에서 URL의 user/password/query/hash가 제거되고, receiving-end 없음 오류는 성공으로 반환하지 않음.
- 위 독립 실행 검증은 모의 DOM, 모의 fetch 또는 모의 Chrome API다. 독립 검수자가 실제 모델/API/CLI 계정을 호출하지는 않았다.

## 구현 후 검증 체크

| 영역 | 필수 시나리오 | 통과 기준 |
| --- | --- | --- |
| 실패 상한 | 계획 오류 → 실행 실패 → 변화 없음, 상한 3/4 | 종류가 달라도 동일 단계에 합산되고 추가 호출 없이 실패 종료 |
| 변화 감지 | 같은 행동 반복, 행동 종류만 변경, 비상호작용 결과 텍스트 변화 | 무변화는 상한 적용, 결과 텍스트 변화는 진행으로 인식 |
| 종료 | maxSteps 도달, complete, report_error | 완료와 실패/상한 종료 구별 |
| 중지 | 관찰/계획 대기, 피드백 대기, wait, DOM 실행 대기 | 중지 후 새로운 행동 없음; cancelled 반환 |
| 관찰 | 비밀번호, 에이전트 설정 UI, URL의 자격증명 | 비밀번호와 에이전트 키가 관찰에 포함되지 않음 |
| API/Ollama | 정상 JSON, 잘못된 JSON, HTTP 실패, timeout/abort | 단일 요청; 검증된 행동만 반환; 키/원문 오류 body를 로그에 노출하지 않음 |
| CLI 브리지 | 잘못된 토큰/프로필, shell 메타문자 포함 task | 인증 전 실행 없음; 서버 프로필 고정; shell 없이 stdin 전달. 임의 Origin 허용은 북마클릿 지원 목적이며 bearer가 인증 경계 |
| CLI 수명 | 요청 중지/연결 종료/timeout/과대 출력 | 자식 프로세스 종료; 응답/출력 크기 제한 |
| 확장 | same-origin/full navigation, cross-origin, 제한 페이지, 대상 탭 종료 | 재주입/권한 오류/탭 종료가 구체적으로 처리됨 |
| 확장 중지 | DOM 대기 중 popup의 Stop | content 쪽 대기/행동도 취소됨 |
| UI | 설정 저장/연결 테스트/오류 복구/키보드 | 실행 중 설정 경쟁 없음; 비밀 필드 마스킹; 정지/종료 접근 가능 |
| 빌드 | clean build, JS 문법, 로컬 fixture 연동 | 정식 번들 생성 및 문서의 경로/명령 일치 |

## 검증 범위의 한계

단위 테스트의 통과는 실제 Chrome 권한/탐색 수명, 임의 사이트 CSP, 실제 모델의 계획 품질을 증명하지 않는다. 해당 환경에서 확인하지 못한 항목은 별도로 기록한다.

- 현재 관찰에 완료 evidence가 존재하는지 확인해도 모든 사용자 요구가 충족됐다는 의미 검증까지 보장하지는 않는다.
- 다국어 지시는 모델이 해당 언어를 이해하는 범위에서 작동한다. UI와 런타임 오류 문구는 한국어다.
- 실제 CLI 프로필은 로컬 설치/로그인/모델 가용성에 의존한다. 모의 stdin/stdout 테스트가 실제 계정 연동 완료를 뜻하지 않는다.
- 셸을 사용하지 않는 spawn은 인자 주입을 막는 구조다. 실행 대상으로 선택한 CLI 자체의 파일 접근/도구 실행까지 차단한다는 뜻은 아니다. 특히 코딩 CLI의 read-only 설정을 파일 읽기 금지로 해석하면 안 된다.

## 원본 프롬프트와 현재 능력 정렬

원본 page-agent의 언어 선택, 이전 결과 평가, 요구 조건 추적, 근거 기반 완료 패턴과 현재 `src/llm/prompts.js`를 대조했다. 다국어 작업을 보존하고 실행 필드/입력값을 번역하지 않는 규칙, 관찰과 원래 작업의 권한 구별, 없는 도구를 사용하지 않는 규칙을 확인했다.

- 앱은 `browserMode`를 LLM client에 전달한다. 프롬프트는 확장의 탭 내 탐색 지속과 북마클릿의 전체 문서 이동 시 소멸을 구별한다.
- 완료 evidence는 runtime에서 현재 관찰과 비교하고, 일치하지 않으면 공유 실패 예산으로 재계획한다.
- 도구 범위는 DOM 행동에 한정된다. 스크린샷/파일/다중탭/운영체제/CAPTCHA 해결 능력이 있다고 설명하지 않는다.
- 옵션 선택의 label/value 혼동은 프롬프트를 실제 executor의 option value 기준으로 맞췄다.

## 최종 추가 검수 (2026-09-10)

- 최종 소스의 공백 키(`" "`)는 프롬프트·parser·executor 모두 같은 값으로 허용한다. targetIndex는 1 이상, scroll amount는 최대 10000으로 정렬됐다.
- 페이지 이동 뒤 URL을 읽을 권한이 없으면 새 사이트에서 확장을 다시 열거나 전체 사이트 권한을 선택하도록 구체적으로 안내한다. 전체 사이트 권한은 사용자의 명시적 설정 선택과 Chrome 권한 요청을 거친다.
- viewport 안의 요소/본문을 우선 배정하고 잘림·프레임 가시성 근사 한계를 관찰에 표시한다. 스크롤 후 문서 후반 요소가 관찰 상한 안에 들어오는 회귀 검증을 확인했다.
- 변경된 runtime/provider/extension/settings/prompts 테스트를 독립 재실행하여 **35/35 통과**했다. 메인 담당의 전체 suite 결과는 [최종 설계·검증 기록](simple-agent-design-and-verification.md)에 별도로 적었다.
- `build/qa/browser-smoke.json`에서 실제 Chrome 북마클릿의 모의 모델 기반 실행, 실패 예산, 중지, 설정 취소, 중복 주입 통과 기록을 확인했다. 확장의 ISOLATED 탐색과 전체 루프는 로컬 fixture 권한을 미리 부여한 테스트 복사본에서 통과했으며 네이티브 권한 대화상자는 미검증으로 기록되어 있다.
- `build/qa/live-ollama.json`에서 실제 로컬 hermes3:8b의 한국어 입력·영어 선택·일본어 클릭·한국어 가격 답변 **4/4** 결과를 확인했다. INFORMATION/ACTION을 구별하는 프롬프트와 예시가 현재 소스에 반영됐다. 이 작은 합성 사례를 일반 웹 성공률로 해석하지 않는다.
- 실제 CLI와 API 호환 경로의 최종 결과는 메인 담당이 확정하는 [최종 설계·검증 기록](simple-agent-design-and-verification.md)을 따른다. 별도 계정 기반 서비스의 가용성까지 확인됐다고 주장하지 않는다.


## 메인 최종 통합 결과 전달

독립 검수 종료 후 메인에서 최종 전체 단위 테스트44/44, 로컬 Hermes 다국어/조회4/4, 실제 로컬 호환 API·CLI2/2를 확인했다. CLI 메타데이터의 잘못된 중첩을 재현한 뒤 선택 메타데이터 위치만 보정하고 행동 스키마 검증은 유지했다. 이 단락은 메인 최종 검사 기록이며 독립 검수자가 해당 실제 CLI 호출을 따로 실행했다는 의미가 아니다. `code/session/sid/key` URL query masking도 보강했다. 상세 결과는 `simple-agent-design-and-verification.md`와 `build/qa`를 기준으로 한다.
