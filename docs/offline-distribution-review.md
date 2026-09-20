# 독립형 북마클릿 배포 검수

기준: `offline-distribution-contract.md` (2026-09-10). 검수자는 이 문서만 수정하며 구현 파일은 각 담당자가 수정한다.

## 기존 서버 요구의 원인

기존 `scripts/generate-bookmarklet.mjs`는 북마클릿 안에서 `<script src="http://127.0.0.1:4173/build/waui-agent.js">`를 생성했다. 북마크에는 앱 코드 대신 다운로드 동작만 저장되므로 매 실행 시 배포 서버가 필요했다. 번들 자체의 외부 의존성이 없더라도 이 로더 구조에서는 서버가 필요하다.

## 설계 검수 기준

| 항목 | 확인 기준 |
| --- | --- |
| 기본 배포 | 기본 bookmarklet에 minified IIFE 전체가 포함되고 외부 JS/CSS를 다운로드하지 않음 |
| JavaScript URL | 전체 코드의 URL encoding과 HTML escaping을 분리; 한글/따옴표/%/줄바꿈 보존; 완료값은 void로 undefined |
| 정적 설치 | install.html 한 파일을 별도 경로에 복사하고 file://에서 오프라인 설치·복사·북마크 HTML 다운로드 가능 |
| 모델 요구 | 배포 서버 제거와 모델 실행을 구별. Ollama/CLI/API 연결은 여전히 필요하며 모델 가중치를 북마클릿에 포함했다고 설명하지 않음 |
| 업데이트 | build/start 때 설치 산출물 갱신. 이미 사용자가 저장한 북마크는 자동으로 바뀌지 않아 재등록 필요 |
| 앱 교체 | 같은 buildId는 focus, 다른 buildId는 기존 실행 중지·dispose 뒤 새 앱 생성. 오래된 비동기 응답이 새 UI를 변경하지 않음 |
| 버전 식별 | source/package 기반 buildId, version, builtAt 기록; 실행 설정/인증정보를 배포 파일에 포함하지 않음 |
| 실제 브라우저 | Node VM 파싱과 Chrome의 실제 javascript: URL 실행·북마크 저장/길이 보존 검증을 구별 |
| 제약 | CSP/CORS를 무력화하거나 eval로 우회하지 않음. 북마클릿 URL 길이와 브라우저별 설치 제한은 실제 근거만 보고 |

## 구현 후 결과

- 기본 URL은 minified IIFE 전체를 `encodeURIComponent`로 한 번 인코딩하고 `void`로 감싼다. 설치 페이지의 HTML escaping, 다운로드 data URL의 추가 인코딩은 각 소비 단계에서 복원되므로 북마클릿 자체를 중복 디코딩하지 않는다.
- 설치 페이지의 동적 문자열은 HTML attribute/textarea/data URL에만 들어간다. 실행 script에 동적 문자열을 넣지 않으며 외부 script·CSS·fetch에 의존하지 않는다.
- `npm prestart`가 build 성공 뒤에만 start를 진행한다. 기본 bookmarklet, 설치 페이지, 정적 묶음과 release metadata는 같은 build에서 생성된다. 생성된 examples/install.html과 build 디렉터리는 buildId 입력에서 제외되어 생성물이 다시 자기 fingerprint를 바꾸지 않는다.
- 같은 buildId는 기존 패널을 focus하고 새 buildId는 dispose 후 교체한다. 이전 close 콜백이 새 전역 앱을 삭제하지 않는 회귀 검증을 확인했다. 기본 문서의 query는 모델 설정으로 읽지 않는다.
- 설치 페이지는 저장된 북마크가 자동 갱신되지 않는다고 명시하며, 모델 서버 요구와 배포 코드 서버 제거를 구별한다.

최종 독립 재실행: `node --test tests/distribution.test.mjs tests/install-page.test.mjs tests/launcher.test.mjs` **11/11 통과**. 실제 별도 프로세스 CLI 회귀 검증을 포함한다.

## 실제 진입점에서 발견한 문제

메인 담당이 `npm run bookmarklet -- --out ...`를 실제 별도 프로세스로 실행했을 때 종료 코드 13과 unsettled top-level await를 확인했다. 원인은 generate(main)의 `await import(build)`와 build의 static import(generate)가 평가 완료를 서로 기다리는 순환이다. 검수자의 최초 import 기반 unit 실행에서는 main 분기가 실행되지 않아 이 문제를 놓쳤다. `bookmarklet-format.mjs`로 순수 helper를 분리한 뒤 독립 검수자가 같은 npm 명령을 실제 실행하여 **종료 코드 0**, 출력 파일과 build/bookmarklet.txt의 **전체 내용 일치**를 확인했다.

초기 build는 외부 `zip` 실행 실패를 전체 실패로 만들었다. 최종 구현은 Node 기본 zlib 기반 `zip.mjs`로 교체해 시스템 zip 유틸리티 요구 자체를 제거했다. ZIP 헤더·CRC·UTF-8 표식·offset을 소스로 검토하고, 생성 파일을 별도 `unzip -t`로 읽어 **5개 항목 모두 무결성 통과**를 확인했다. 오래된 ZIP은 새 archive 생성 전에 제거한다.

## 실제 Chrome 검증 산출물 확인

`build/qa/offline-browser-smoke.json`과 테스트 코드를 대조했다.

- 단독 복사한 install.html을 file://에서 네트워크 offline 상태로 열었다.
- **65,956자/바이트** 북마클릿이 설치 링크, 전체 textarea, 다운로드한 Netscape HTML, 임시 Chrome bookmark storage를 통과한 뒤 동일하게 보존됐다.
- 저장된 정확한 javascript: URL을 CDP `Page.navigate`로 실행해 앱/설정 표시, buildId 일치, 패널 하나 유지 및 시작 HTTP 요청 **0건**을 확인했다. 제품 코드를 decode/eval로 대체한 검증이 아니다.
- 복사 API와 fallback 실패 때 전체 URL 선택과 수동 복사 안내를 검증했다. OS 클립보드 쓰기 성공까지 검증했다고 해석하지 않는다.
- Safari 및 모바일 브라우저는 미검증이다. 임시 확장의 bookmarks API를 통한 저장 검증을 사용자의 북마크바 드래그 UI 자동화와 동일하게 설명하지 않는다.
