# 결정 전용 모드 구현·검증 보고서

완료일: 2026-09-20. 프로젝트: `new-waui-agent` 0.3.0.

## 결과

기존 프로젝트 전체를 백업하고 새 폴더에서 구현했다. 일반 모드와 결정 전용 모드, 일반 속도와 빠른 속도를 독립적으로 선택할 수 있다. 요청한 ‘다음 → 상품관리 → 상품 수정’ 작업을 실제 Chrome과 설치된 로컬 `hermes3:8b`로 검증했다.

최종 결정 모드는 실제 모델 4회 호출로 약23.8초에 완료했다. 같은 최종 빌드의 일반 모드는 목적지에는 도착했지만 완료 판단 없이 실행을 이어가 6회 실행 상한으로 실패했다. 이 한 쌍의 결과로 범용 성공률이나 고정된 속도 개선율을 주장하지 않는다.

## 백업·복사

| 항목 | 위치/결과 |
|---|---|
| 원본 | `/Users/hanchanghui/Documents/ai/page-agent/waui-agent` |
| 전체 백업 | `/Users/hanchanghui/Documents/ai/page-agent/waui-agent.bak-20260920-002045` |
| 새 프로젝트 | `/Users/hanchanghui/Documents/ai/page-agent/new-waui-agent` |
| 검증된 manifest 항목 | 536개, 디렉터리·파일·symlink 포함 |
| 원본 최종 무변경 확인 | 통과 |
| 백업 최종 무변경 확인 | 통과 |

`node_modules`, 기존 배포물, 설정 파일과 문서를 포함해 복사했다. 파일 내용은 SHA256, symlink는 link target으로 비교했다. `.DS_Store`는 복사했지만 Finder가 바꾸는 메타데이터이므로 비교에서 제외했다. 원본 파일의 credential을 출력하거나 새 원격 키를 만들지 않았다.

복구가 필요하면 백업 폴더를 별도의 빈 폴더로 복사해 사용할 수 있다. 기존 프로젝트는 그대로 남아 있다. 전체 식별 정보는 `backup-manifest.json`에 있다.

## 구현 내용

### 설정과 제공자

- `executionMode`: `normal` / `decision`.
- `speedMode`: `normal` / `fast`. 모델 선택 정책과 별도 설정이다.
- `apiOutputMode`: `prompt` / `json` / `schema`. 서버가 지원하는 형식을 명시적으로 선택한다.
- `reasoningMode`: `default` / `off` / `low`. 기본값은 모델 호환성을 위해 그대로 둔다.
- `decisionMaxTokens`: 256~4096, 기본1200.
- Ollama 결정 모드는 동적인 JSON Schema를 전달한다. API와 CLI는 기존 transport를 유지한다.
- 외부 API 서버의 schema/추론 옵션은 실제 원격 호출로 검증하지 않았다. 옵션을 지원하지 않는 서버에서는 기본값 또는 적합한 제공자 설정을 사용해야 한다.

수정: `src/app/settings.js`, `createWauiAgentApplication.js`, `src/ui/createAgentSurface.js`, `src/llm/createLlmClient.js`.

### 첫 응답과 단계 상태

첫 응답은 `taskSteps`와 첫 `action`을 함께 반환한다. 별도의 계획 전용 호출은 없다. 이후 `taskSteps`는 null이며 계획을 임의로 교체할 수 없다. 원문 요청은 계속 전달한다.

각 단계는 관측 가능한 완료 조건을 가진다. `navigation`, `heading`, `text`, `url`, `value`, `checked`를 지원한다. 서로 다른 화면의 조건은 서로 다른 단계로 둔다. 완료된 단계와 현재 단계는 모델 설명이 아니라 런타임 상태로 보존한다.

한국어 따옴표형 상위/하위 메뉴 관계 등 명시적인 경로는 원문에서 추출해 보존한다. 예를 들어 `"회원관리"의 "주소 변경"`에도 같은 코드가 적용된다. ‘상품관리’나 ‘상품 수정’이라는 사이트별 이름, selector, 좌표를 실행 코드에 고정하지 않았다. 이 구문을 벗어난 일반 자연어의 계획은 모델 판단에 의존한다.

추가: `src/runtime/decisionPolicy.js`, `src/llm/decisionMode.js`.

### 관찰과 행동 후보

- 이름·role·상위 메뉴 문맥·펼침 상태·지원 행동을 구조화한다.
- 상위 메뉴 문맥은 조상 label/heading과 `aria-controls` 관계를 참고한다.
- 현재 단계의 메뉴 범위로 모델 후보와 실제 실행 허용 대상을 함께 좁힌다.
- 하위 목적지가 보이고 상위 메뉴가 이미 열려 있으면 상위 메뉴를 반복해서 누르는 후보를 제외한다.
- SELECT 값은 관찰된 활성 옵션에서만 선택하며 중복 값을 제거한다.
- 결정 모드 키 입력은 반드시 관찰한 대상 index를 지정해야 한다.
- 관찰의 요소 정보는 모델 입력에 중복으로 나열하지 않고, 본문과 최근 이력의 예산을 줄인다.

수정: `src/runtime/createPageObservation.js`.

### 실행 전 검증

실행 직전 실제 DOM ref와 관찰 당시 이름·문맥·값·옵션·활성 상태를 비교한다. 현재 좌표로 hit-test해 사이트 overlay가 가리는 target을 거부한다. 같은 출처 iframe은 실제 내부 대상 좌표를 상위 문서로 투영해 검사한다.

자체 WAUI 패널은 가림 검사 순간에만 동기적으로 제외하고 곧바로 복원한다. 초기 실브라우저 테스트에서 자체 패널 때문에 모든 클릭을 거부하는 현상이 확인되어 수정했다. 사이트의 overlay는 그대로 차단한다.

추가/수정: `targetGuard.js`, `executePlannedPageAction.js`.

### 결과·완료·중복 실행

- 실행이 반환되면 결과 관찰 전에 receipt를 남긴다.
- 실행 후 관찰이 실패하면 같은 mutation을 재실행하지 않고 결과 불확실 상태로 중지한다.
- 장식용 사후 피드백의 예외가 실제 클릭 재실행으로 이어지지 않게 한다.
- 직후 snapshot에 아직 나타나지 않은 이동도 다음 관찰에서 판정할 수 있도록 pending navigation을 보관한다.
- 원하는 값이 이미 설정된 정상적인 no-op은 postcondition으로 인정한다.
- 마지막 실행 단계 뒤에도 완료 확인을 허용하지만 추가 mutation은 허용하지 않는다.
- 최종 제목과 실행 target의 상위 메뉴 문맥을 함께 검사한다. 사이드바의 같은 글자만으로 목적지 도착을 인정하지 않는다.
- 모든 완료 조건이 확인되면 추가 변경을 차단하고 출력 schema를 완료 응답으로 좁힌다.
- 완료 evidence도 현재 관찰에서 추출한 문자열 선택지로 제한한다.

모델이 계획에 원래 요구를 누락하면 조건 검사만으로 모든 의미를 복원할 수는 없다. 특히 일반 자연어 업무 전체의 의미적 완료를 증명하는 시스템이라고 보지 않아야 한다.

수정: `src/runtime/runAgentTask.js`.

### 속도와 계측

일반 속도는 기존 커서 이동과 200ms 대기를 유지한다. 빠른 속도는 커서 이동 완료 대기를 생략하고 강조를 유지하며, 실행 후 상태를 35ms 간격으로 최대350ms 확인한다. 이 시간 안에 페이지가 반드시 준비된다는 보장은 없으며, 다음 cycle의 관찰도 결과 판정에 사용한다.

`result.metrics`에 observation/model/execution/feedback/input/settle/verification/total 시간과 관찰·모델 호출 수가 기록된다. `executionMs`에는 feedback/input 구간이 포함되므로 이 필드들을 모두 더해 전체 시간으로 해석하면 안 된다. 모델 시간은 전송·큐·로드·추론을 포함하며 TTFT 계측은 아니다.

### 확장 연결

관찰 요소·검증 정보, 관찰 ID, 실행 검증 옵션, 속도 옵션을 app → tab adapter → isolated content bridge → executor까지 연결했다. 실제 다른 문서로 이동한 뒤 재주입하고 작업을 이어가는 Chrome 검사를 통과했다. 새 확장 이름은 `WAUI Agent · Decision`이다.

## 검증 결과

| 검사 | 결과 |
|---|---|
| 문법/프로젝트 검사 | 통과 |
| 전체 단위 테스트 | 93/93 통과 |
| 새 결정 모드 단위 검사 | 20개, 전체 수에 포함 |
| 실제 Chrome + 모의 모델 | 14/14 완료·독립 검증 통과 |
| 기존 Chrome 북마클릿·확장 smoke | 통과 |
| 독립 설치 HTML·실제 javascript 북마클릿 | 통과 |
| 패널·커서·중지 motion smoke | 통과 |
| 실제 로컬 Hermes 최종 비교 | 일반 상한 실패, 결정 전용 완료 |

모의 모델 Chrome 14회는 기본 작업3회×3설정과 열린 메뉴·지연·대상 변경·가림·확장 문서 이동 각1회다. 모든 경우 독립 DOM oracle이 올바른 목적지, 제목, 잘못된 메뉴 미클릭, 상품명 미변경을 확인한다. 이미 열린 메뉴에서는 상위 메뉴 클릭을 생략했다. stale와 overlay에서는 실제 실행 전에 거부한 후 새 관찰로 회복했다.

단위 검사는 동적 action-target/option 제약, 첫 계획과 이후 응답 계약, 메뉴 범위, 마지막 완료 기회, 늦은 이동, 키 입력, iframe 좌표, literal `$&` 보존, 완료 evidence, API 설정, 실행 이력 등을 포함한다.

## 속도 측정 해석

모의 모델은 요청마다40ms를 기다린 뒤 정해진 규칙으로 답한다. LLM의 생성 속도나 판단 품질을 모사한 benchmark가 아니다. 아래 값은 UI/실행기 대기 비용을 비교한다.

| 설정 | 3회 중앙값 | 모델 호출 |
|---|---:|---:|
| 일반 판단 / 일반 속도 | 1.330초 | 4회 |
| 결정 판단 / 일반 속도 | 1.321초 | 4회 |
| 결정 판단 / 빠른 속도 | 0.298초 | 4회 |

같은 고정 응답 지연에서는 판단 모드만 바꿔도 엔진 시간이 크게 줄지 않는다. 빠른 속도에서 줄어든 시간은 주로 커서 이동과 고정 대기를 조정한 결과다.

실제 로컬 모델은 최종 동일 빌드, 동일 task/시작 상태, 동일 일반 속도로 각1회 실행했다. 모델은 `hermes3:8b`다.

| 모드 | 최종 상태 | 전체 시간 | 모델 호출 | 입력 token 합 | 출력 token 합 |
|---|---|---:|---:|---:|---:|
| 일반 | failed | 44.868초 | 7회 | 16,457 | 252 |
| 결정 전용 | complete | 23.781초 | 4회 | 5,579 | 244 |

일반 모드도 올바른 화면에는 도착했다. 하지만 완료를 판단하지 못해 추가 행동을 요청했고 실행 예산이 끝났다. 결정 모드는 화면 도착 조건을 검증하고 추가 변경을 막아 완료했다. **성공한 작업끼리의 대규모 속도 비교가 아니므로 시간 비율을 일반적인 성능 향상률로 표현하지 않는다.** 모델 cache·실행 순서도 완전히 통제하지 않았다.

개발 중 실제 모델의 계획 오류, 잘못된 메뉴 선택, 가짜 완료 근거, 불필요한 재판단을 발견했다. 실패를 숨기지 않고 `docs/validation-history/`에 보존했으며 이에 맞춰 범위·조건·출력 제약을 보강했다. 같은 fixture에 맞춰 개발한 소규모 검증이므로 별도의 실사이트 평가가 필요하다.

## 사용 설정

1. `build/extension`을 Chrome에 새 확장으로 로드한다.
2. 설정에서 기존 Ollama/API/CLI 연결을 지정한다.
3. 판단 모드에서 **결정 전용**을 선택한다.
4. 처음에는 **일반 속도**, 이후 **빠르게**를 비교한다.
5. 사용자 예시 요청을 입력한다.

기본값은 일반 판단·일반 속도다. 이전 bookmarklet은 새 코드를 자동으로 받지 않으므로 `build/install.html`에서 다시 등록한다. API키/토큰은 기존 세션 정책을 따른다. 새 프로젝트에서 기존 bridge와 같은 포트를 쓰면 중복 실행하지 않는다.

## 남는 한계

- 실제 모델 검증은 로컬 Hermes와 한 합성 메뉴 task 중심이다. 다른 모델·사이트의 성공률은 확인하지 않았다.
- 완료 조건은 제한된 DOM predicate다. 임의 업무·보이지 않는 서버 저장·구매 결과까지 보장하지 않는다.
- 메뉴 범위 제한으로 범위 밖 팝업 복구가 어려울 수 있다.
- 예상 제목과 실제 제목이 다르면 안전하게 멈출 수 있다. 일반 계획 재작성은 자동으로 허용하지 않는다.
- 닫힌 Shadow DOM, 다른 출처 iframe, canvas, 새 탭 제어 등 기존 지원 범위 밖의 기능은 추가하지 않았다.
- 생성 스키마 지원 수준과 reasoning 옵션은 제공자별로 다르다. 원격 API의 실제 호환성은 별도 검증이 필요하다.

## 산출물과 재현

- `build/extension/`: 로드할 Chrome 확장.
- `build/waui-agent-extension.zip`: 확장 배포본.
- `build/install.html`: 독립 북마클릿 설치 파일.
- `docs/validation/summary.json`: 백업 무변경, 테스트와 측정 요약.
- `docs/validation/decision-browser.json`: 14회 모의 모델 Chrome 결과.
- `docs/validation/decision-live.json`: 최종 실제 로컬 모델 비교와 응답 기록.
- `docs/validation/*.log`: 최종 검사 로그.
- `tests/decision.test.mjs`, `tests/decision-browser.mjs`: 재현 코드.

`npm run test:decision`은 모의 모델 검사를, `npm run test:decision:live`는 설치된 로컬 Ollama를 사용하는 검사를 실행한다. 둘 다 임시 Chrome 프로필을 쓰며 사용 중인 프로필은 조작하지 않는다.
