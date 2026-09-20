# 독립형 북마클릿 배포 계약 (2026-09-10)

요구: 에이전트 JS/CSS/프롬프트는 서버 없이 실행하고, npm run build 및 npm start 때 정적 설치 페이지에 최신 북마클릿을 생성한다. 모델 실행의 서버 요구는 그대로 유지한다.

- 기본 build/bookmarklet.txt: `javascript:` URL 안에 minified IIFE 전체 코드. encoded body, void completion. 외부 JS/CSS 로드 없음.
- 선택 build/bookmarklet-loader.txt: 기존 서버 로더. loader 모드임을 명시, 기본 설치 링크로 사용하지 않음.
- build/install.html 및 build/static/index.html: 각각 혼자 file://에서 열어도 설치·복사·북마크 가져오기 다운로드 동작. 외부 fetch/assets/import 없음.
- build/static/bookmarklet.txt, bookmarks.html, demo-page.html, extension.zip 제공 가능한 정적 배포 묶음.
- examples/install.html은 기존 URL 호환용 동일 생성 페이지. build/static/에 복사된 demo-page는 경로 독립 확인.
- release.json: {version, buildId, builtAt, bookmarkletBytes, bundleBytes, mode:'standalone'}.
- buildId는 source/package 기반 fingerprint. define `__WAUI_BUILD_ID__`, `__WAUI_VERSION__`를 launcher에 전달. 같은 buildId면 기존 패널 focus, 다른 버전이면 이전 실행을 중지/정리하고 새 앱으로 교체. apiKey/bridgeToken을 산출물에 넣지 않음.
- launcher는 document.currentScript.src가 존재할 때만 legacy model/ollamaBaseUrl 읽음. 일반 페이지 URL query를 설정으로 읽지 않음.
- npm prestart 또는 start wrapper로 build 먼저 완료 후 서버 시작. npm run bridge는 build 강제 없이 CLI 실행만 가능. localhost 서버는 편의 미리보기와 CLI용이며 독립형 실행 코드 로드에 필요하지 않음.
- 기존 북마크의 내용은 웹페이지가 임의 갱신하지 않음. 설치 페이지 새로고침 후 재등록/URL 교체. 오프라인 스냅샷임을 UI에 설명.

## 설치 페이지 렌더러 계약

UI 담당: scripts/render-install-page.mjs exports `renderInstallPage({bookmarklet, bookmarksHtml, metadata, loaderBookmarklet})` → string. escaping와 다운로드 dataURL 모두 렌더러 책임.
`metadata`는 release.json 형식. 링크 #bookmarklet, 복사 #copy-bookmarklet, 읽기전용 textarea #bookmarklet-source, 가져오기 다운로드 #download-bookmarks, 상태 #copy-status. 로컬 demo 링크는 선택 정보만이며 본파일 독립 사용에 필요하지 않음.
build 담당이 위 함수를 호출하여 파일들을 기록. 서버 담당은 root에서 생성 build/install.html 제공, assets는 기존 allowlist 유지. 테스트 담당은 tests/offline-browser-smoke.mjs 별도 생성으로 기존 browser-smoke.mjs와 충돌하지 않음.

## 검증

정적 파일만 복사한 file:// 설치 페이지를 네트워크 offline 상태로 열고 링크/복사/다운로드 확인. 실제 생성된 javascript: URL 실행으로 패널/설정 표시, startup 네트워크 요청0건 확인. HTTP fixture도 offline 전환 후 실행 및 입력/클릭은 model fixture 별도 사용 가능. Node VM 검사만을 브라우저 검증으로 보고하지 않음. 브라우저 긴 URL 저장·보존 검증도 가능하면 포함.
모델 호출은 변경하지 않으므로 신규 실제 유료/로컬 추론은 필요하지 않음. CSP 및 CORS는 제거되지 않음.
