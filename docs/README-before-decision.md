# Waui Agent · 간단 브라우저 제어

자연어 요청을 받아 **관찰 → 한 행동 계획 → DOM 실행 → 결과 재관찰**을 반복하는 북마클릿과 Chrome Manifest V3 확장입니다. `page-agent`와 `browser-use`의 코드·프롬프트를 직접 대조하여 기존 `waui-agent`의 단일 행동 실행부를 교체했습니다. 런타임 외부 라이브러리는 없고 빌드에 esbuild를 사용합니다.

## 바로 사용

이미 생성된 `build/extension`은 Chrome의 **확장 프로그램 관리 → 개발자 모드 → 압축해제된 확장 프로그램을 로드합니다**에서 선택하면 됩니다. 압축 배포본은 `build/waui-agent-extension.zip`입니다. 작업할 탭에서 WAUI 아이콘을 누르면 별도 제어 창이 열립니다. 이 창을 열어 두세요.

1. 제어 창의 **설정**에서 Ollama / 사용자 지정 API / CLI를 선택합니다.
2. 주소와 모델 또는 CLI 프로필을 설정하고 저장합니다.
3. 여러 사이트를 넘나드는 작업은 **사이트 접근 범위 → 모든 웹사이트**를 선택하고 Chrome 권한 요청을 허용합니다. 기본값은 현재 사이트입니다.
4. **연결 테스트** 후 자연어로 작업을 입력하고 실행합니다. 테스트는 API/Ollama 모델을 실제 한 번 호출하며, CLI는 중계 연결·프로필 존재만 확인합니다.

예: “배송 방법을 빠른 배송으로 바꾸고 알림에 체크해 줘”, “Search for Seoul weather and tell me the forecast”, “ページに表示されている価格を教えてください。”

**기본 북마클릿은 실행 코드가 내장된 독립형입니다. 배포용 로컬 서버가 필요하지 않습니다.**

1. `build/install.html`을 Chrome에서 파일로 열거나 `build/static/index.html`을 엽니다.
2. **WAUI Agent 열기**를 북마크바로 끌어 놓습니다. 복사·북마크 HTML 가져오기 방식도 제공합니다.
3. 작업할 페이지에서 북마크를 누릅니다. `npm start`가 꺼져 있어도 패널이 열립니다.

설치 HTML 하나만 다른 폴더에 복사해도 인터넷 없이 설치·복사·북마크 다운로드를 할 수 있습니다. 정적 호스팅에는 `build/static/` 폴더 전체를 올리면 됩니다. 이 폴더의 `demo-page.html`은 파일로도 열 수 있는 연습 페이지입니다.

개발자가 최신 배포 파일을 만들 때는:

```sh
cd /Users/hanchanghui/Documents/ai/page-agent/waui-agent
npm run build
```

`npm start`도 먼저 최신 소스를 빌드한 다음 [설치 페이지](http://127.0.0.1:4173/)를 제공하므로 개발 중 편리합니다. 서버는 설치 페이지 미리보기·선택적인 CLI 중계용입니다. 생성된 독립형 북마클릿의 코드 로딩에는 필요하지 않습니다.

**기존에 저장된 북마크는 자동으로 바뀌지 않습니다.** 빌드 후 설치 페이지를 다시 열거나 새로고침하고, 북마크를 새로 등록하거나 기존 URL을 교체하세요. 같은 페이지에서 새 빌드의 북마클릿을 누르면 기존 작업을 중지하고 패널을 교체합니다. API 키/토큰은 새 패널에서 다시 입력해야 할 수 있습니다.

생성물은 `build/bookmarklet.txt`(기본 독립형), `build/bookmarks.html`(가져오기), `build/release.json`(빌드 식별자·크기·해시)입니다. 기존처럼 실행 시 서버의 최신 코드를 받는 개발용 방식은 `build/bookmarklet-loader.txt` 또는 `npm run bookmarklet -- --mode loader --out /tmp/waui-loader.txt`로 별도 제공합니다. **개발용 로더는 서버가 계속 실행 중이어야 합니다.** 빌드·서버 실행에는 Node.js 20.19 이상이 필요하며, 이미 받은 설치 HTML과 독립형 북마클릿 실행에는 Node.js가 필요하지 않습니다.

## 패널과 실행 표시

기본 패널은 화면 아래 중앙에서 은은하게 나타납니다. 제목 영역을 드래그하거나 키보드로 선택한 뒤 Alt+방향키를 사용해 위치를 바꿀 수 있습니다. 화면 크기와 패널 내용이 바뀌면 화면 안으로 위치가 보정됩니다.

실행 중에는 표시용 가상 커서가 다음 요소로 이동한 뒤 실제 DOM 행동이 실행됩니다. 대상은 약한 테두리로 강조하며, 내부 행동명이나 selector를 덧붙이지 않습니다. 닫으면 작업은 즉시 중지되고 패널은 짧게 사라집니다. 시스템의 동작 줄이기 설정을 존중합니다.

모든 효과가 독립형 북마클릿에 포함됩니다. 새 빌드의 설치 페이지에서 **북마크 URL을 교체**해야 적용됩니다. 확장 업데이트는 확장을 다시 로드한 뒤 대상 페이지를 새로고침하세요. [상세 설계·검증](docs/motion-feedback-design.md)

## 연결 설정

| 방식 | 설정 | 별도 서버 |
| --- | --- | --- |
| Ollama | 서버 `http://127.0.0.1:11434`, `ollama list`에 있는 모델 이름 | 실행 중인 Ollama |
| 사용자 지정 API | Chat Completions 호환 base URL (`https://서버/v1`) 또는 전체 `/chat/completions` URL, 모델, 필요 시 키 | 해당 API 서비스 |
| CLI | 중계 URL `http://127.0.0.1:4173`, 시작 터미널의 중계 토큰, 서버에 등록한 프로필명 | 로컬 Node 중계와 설치된 CLI |

**오프라인 배포는 모델을 북마클릿에 내장한다는 뜻이 아닙니다.** 인터넷 없이 이미 열린 페이지와 로컬 Ollama를 조작할 수 있지만, Ollama 서버는 실행 중이어야 합니다. CLI는 Node 중계도 필요하며 원격 API는 네트워크가 필요합니다.

기본 모델 이름은 `hermes3:8b`입니다. 자동 모델 다운로드나 외부 기본 API 호출은 없습니다. API 방식은 Chat Completions 호환 규약이며, 서로 다른 공급자의 고유 API 전체를 자동 변환하지 않습니다.

Ollama가 확장 Origin을 거부하면 설치된 확장 ID의 Origin을 허용하고 Ollama를 재시작하세요. 예시의 `확장ID`를 실제 ID로 바꿉니다:

```sh
OLLAMA_ORIGINS='chrome-extension://확장ID,http://127.0.0.1:4173' ollama serve
```

macOS 앱으로 Ollama를 실행한다면 `launchctl setenv OLLAMA_ORIGINS 'chrome-extension://확장ID,http://127.0.0.1:4173'` 후 앱을 재시작합니다. 북마클릿을 다른 사이트에서 직접 연결하려면 그 사이트 Origin도 필요합니다. 자세한 환경 설정은 [Ollama FAQ](https://docs.ollama.com/faq)를 참고하세요. 이미 서버가 실행 중이면 두 번째 `ollama serve`를 동시에 시작하지 않습니다.

CLI는 실제 Ollama CLI 예제가 제공됩니다:

```sh
WAUI_CLI_PROFILES=./config/cli-profiles.example.json npm run bridge
```

`default` 또는 `ollama` 프로필을 선택합니다. 시작 터미널에 한 번 표시되는 **Bridge token**을 설정 팝업에 입력합니다. 중계 서버를 다시 시작하면 토큰도 바뀝니다. 프로필의 모델명은 로컬 설치에 맞춰 수정하세요. CLI의 긴 문맥에는 Ollama 서버의 `OLLAMA_CONTEXT_LENGTH=16384` 설정을 사용할 수 있습니다. API 방식은 코드가 `num_ctx:16384`, `num_predict:1200`을 요청합니다.

다른 CLI는 서버 측 JSON에 `command`, `args`, 선택 `cwd`, `inputFormat`을 등록합니다. `prompt`는 메시지를 role 구분 텍스트로 stdin에 전달하고, `messages`는 `{"messages":[...]}` JSON을 전달합니다. stdout에는 **한 행동 JSON**만 출력해야 합니다. 셸을 사용하지 않으며 페이지나 모델은 명령/인자를 바꿀 수 없습니다. 실행 CLI 자체의 도구·파일 권한은 해당 CLI의 설정에 따릅니다. 코딩 에이전트의 read-only 모드는 파일 읽기 금지를 의미하지 않습니다.

## 실패와 완료

- 같은 단계에서 계획 오류, DOM 실행 오류, 변화 없음이 합쳐서 **총 3회** 실패하면 중지합니다. 설정에서 **4회**로 바꿀 수 있습니다. 숨은 LLM 재시도는 없습니다.
- 매 행동 후 다시 관찰하여 변화가 확인되면 다음 단계로 넘어갑니다. 최대 단계는 기본 20입니다.
- `complete`의 근거 문구가 현재 관찰에 있는지 검사합니다. 근거가 없으면 같은 실패 예산을 써서 재계획합니다. 문구 존재 검사가 모든 요구의 의미적 완료를 보장하지는 않습니다.
- 중지는 모델 fetch, 대기, 후속 행동, 중계 CLI 프로세스에 전달됩니다. 이미 끝난 클릭을 되돌리지는 않습니다.

## 지원 범위

클릭, 입력, 선택, 체크/해제, 스크롤, 제한적인 키 입력, 대기, HTTP(S) 이동을 지원합니다. 열린 Shadow DOM과 같은 출처 iframe은 관찰합니다. 확장은 같은 탭의 전체 문서 이동 후 재주입합니다. 다른 탭 관리, 닫힌 Shadow DOM, 다른 출처 iframe, 캔버스·화면 인식, 다운로드, CAPTCHA는 지원하지 않습니다.

북마클릿은 현재 문서와 SPA 동작용입니다. 알려진 기본 링크/폼 문서 이동은 안내와 함께 막지만, 사이트 스크립트가 직접 페이지를 바꾸는 모든 경우를 차단하지는 못합니다. 전체 문서 이동 작업은 확장을 사용하세요. CSP·혼합 콘텐츠·CORS·로컬 네트워크 정책으로 북마클릿이 막힐 수 있습니다.

관찰된 페이지 텍스트와 작업은 선택한 모델에 전송됩니다. 비밀번호·민감 필드와 알려진 민감 URL 파라미터를 가리지만 모든 개인정보를 자동 판별하지는 못합니다. 확장의 키/토큰은 확장 session storage, 일반 설정은 local storage에 보관합니다. 북마클릿의 키/토큰은 앱 메모리에만 두며 페이지 JavaScript와 강하게 격리되지는 않습니다.

## 개발과 검증

```sh
npm ci
npm run check
npm test
npm run build
npm run test:browser
npm run test:offline
npm run test:motion
```

빌드 산출물은 이미 포함되어 있습니다. `test:browser`는 임시 Chrome 프로필과 모의 로컬 모델로 브라우저 동작을 확인합니다. 기본 테스트에는 실제 모델 호출이 없습니다. 선택적인 실제 로컬 모델 검사: `npm run test:live` (`WAUI_LIVE_MODEL`로 모델 변경). 로컬 호환 API와 CLI 실제 검사는 `node tests/live-provider-smoke.mjs`로 실행합니다.

현재 검증: 단위 테스트72개, Chrome 패널 드래그·전환·커서·취소 검사, 독립형 Chrome 오프라인 설치·실행, 실제 Chrome+모의 모델 통합 검사, 실제 로컬 Hermes 다국어/조회4건 및 로컬 호환 API·CLI 각1건 통과. 네이티브 Chrome 권한 대화상자와 임의 외부 사이트 전체의 성공률을 보장하는 검사는 아닙니다.

- [독립형 배포 설계·사용·검증](docs/offline-bookmarklet-distribution.md)
- [설계·원인 분석 및 최종 검증](docs/simple-agent-design-and-verification.md)
- [독립 검수 기록](docs/review-findings.md)
- [모듈 계약](docs/simple-agent-contract.md)
- 프롬프트: `src/llm/prompts.js`

현재 배포 방식의 자세한 검토와 제약은 [독립형 배포 보고서](docs/offline-bookmarklet-distribution.md)에 정리했습니다.

기존 2026-04 문서는 초기 버전의 기록입니다. 현재 동작과 설치 방법은 이 README와 새 설계 보고서를 기준으로 합니다.
