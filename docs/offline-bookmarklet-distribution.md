# 독립형 북마클릿: 정적·오프라인 배포

작성: 2026-09-10

> 이후 모션 기능도 독립형 코드에 추가되었다. 현재 크기·검증 결과는 [패널·모션 보고서](motion-feedback-design.md)를 참고한다. 아래 수치는 최초 독립형 배포를 검증했을 당시의 기록이다.

## 결론과 기존 서버 요구 원인

북마클릿의 실행 코드를 배포하기 위해 항상 로컬 서버를 켜 둘 필요는 없다. 기존 생성기는 `script.src`로 `http://127.0.0.1:4173/build/waui-agent.js`를 내려받는 작은 로더만 북마크에 넣었다. 앱 번들 자체는 외부 의존성이 없어도, 로더가 매번 다운로드하므로 배포 서버가 필요했다.

기본 방식을 **실행 코드·CSS·프롬프트 전체가 들어 있는 독립형 `javascript:` URL**로 변경했다. 사이트에서 북마크를 누르면 저장된 코드가 바로 실행된다. 코드 다운로드용 HTTP 요청은 없다. 실행 결과 문자열이 문서를 덮어쓰지 않도록 `void` 완료값을 사용한다. [JavaScript URL 동작과 CSP 제한](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/javascript)을 기준으로 처리했다.

## 오프라인의 정확한 범위

| 구성 | 별도 실행 서버 | 인터넷 |
| --- | --- | --- |
| 설치 HTML의 열기·복사·북마크 다운로드 | 없음 | 불필요 |
| 독립형 북마클릿의 앱·설정 패널 표시 | 없음 | 불필요 |
| 이미 열린 페이지 + 로컬 Ollama로 자연어 제어 | Ollama 모델 서버는 필요 | 로컬 모델 설치 후 인터넷은 불필요하나 사이트 자체 기능은 다를 수 있음 |
| CLI 방식 | 로컬 Node 중계와 선택 CLI 필요 | CLI 제공자에 따라 다름 |
| 원격 API 방식 | 설정한 API 서비스 필요 | 일반적으로 필요 |
| 개발용 로더 북마클릿 | 로더 URL의 배포 서버 필요 | 해당 서버에 접근 가능해야 함 |

모델 가중치나 추론 엔진을 북마클릿에 넣은 것은 아니다. 이번 변경은 **배포 서버 의존성 제거**이며, CSP·CORS·로컬 네트워크 정책과 전체 문서 이동 시 소멸하는 북마클릿의 제약은 남는다. 키나 토큰을 배포 파일에 포함하지 않는다.

## 사용과 배포

1. `build/install.html`을 Chrome에서 파일로 연다. 이 파일 하나만 다른 폴더나 컴퓨터로 복사해도 설치 화면이 동작한다.
2. **WAUI Agent 열기** 링크를 북마크바로 끌거나, 전체 URL을 복사해 북마크의 URL에 넣는다.
3. 드래그가 어렵다면 설치 화면의 북마크 가져오기 파일 다운로드를 이용한다. URL 텍스트 다운로드도 제공한다.
4. 대상 페이지에서 저장된 북마크를 실행하고 연결 설정을 입력한다.

정적 호스팅에는 `build/static/` 폴더를 그대로 배포한다. index.html은 외부 script/CSS/fetch 없이 설치 기능을 제공한다. 포함된 `demo-page.html`도 정적 파일이며 모델 연결 전 입력·선택·체크의 연습 대상으로 사용할 수 있다.

```sh
npm run build
```

최신 앱과 독립형 북마클릿, 설치 페이지, 정적 폴더, 압축해제 확장/ZIP을 만든다. 외부 zip 명령 없이 Node 내장 모듈로 압축한다.

```sh
npm start
```

`prestart`에서 빌드를 먼저 끝낸 후 선택적인 로컬 미리보기·CLI 서버를 시작한다. 루트 `/`는 방금 생성한 설치 페이지를 제공한다. 이미 받아 둔 독립형 북마크의 코드 실행을 위해 이 서버를 계속 유지할 필요는 없다. CLI만 실행할 때는 `npm run bridge`를 사용한다.

```sh
npm run bookmarklet -- --out /tmp/waui-bookmarklet.txt
npm run bookmarklet -- --mode loader --out /tmp/waui-loader.txt
```

첫 명령도 최신 소스로 빌드하여 독립형 URL을 생성한다. 두 번째는 기존 서버 로더를 명시적으로 선택한다. 로더의 `--host` 옵션은 기존 `/build/waui-agent.js` 배포 경로를 가진 서버용이다.

## 최신 버전 반영 방식

빌드할 때 설치 HTML의 링크·복사 원문·다운로드 내용과 release metadata를 함께 갱신한다. 이미 파일을 열어 두었다면 다시 열거나 새로고침해야 한다.

**이미 브라우저에 저장한 북마크는 정적 페이지가 자동으로 수정하지 않는다.** 새 설치 페이지에서 다시 등록하거나 기존 북마크 URL을 교체한다. 서버를 쓰지 않는 북마크는 생성 시점의 코드 스냅샷이다. 실행할 때마다 자동으로 최신 코드를 받고 싶다면 개발용 로더를 선택해야 하며 이때는 서버가 필요하다.

동일 페이지에서 같은 buildId를 다시 실행하면 패널을 재사용한다. 다른 buildId의 북마크를 실행하면 이전 실행을 중지·정리하고 새 앱으로 교체한다. 이전 닫기 콜백이 새 전역 앱을 지우지 않도록 검증했다. 기본 페이지의 URL query를 연결 설정으로 오해하던 경로도 제거했다. 로더 script URL의 명시적 legacy 설정만 읽는다.

## 산출물

| 경로 | 용도 |
| --- | --- |
| build/install.html | 한 파일로 전달 가능한 독립 설치 페이지 |
| build/static/index.html | 정적 사이트 진입 페이지 |
| build/bookmarklet.txt | 기본 코드 내장형 북마클릿 |
| build/bookmarks.html | Netscape 형식 북마크 가져오기 |
| build/bookmarklet-loader.txt | 선택 서버 로더 |
| build/static/demo-page.html | 정적 연습 페이지 |
| build/static/extension.zip | 확장 배포 파일 |
| build/release.json | 버전·source 기반 buildId·크기·SHA-256 |

## 직접 발견한 문제와 검증

- 기존 서버 요구는 로더 생성 코드에서 확인했다. 번들을 더 압축하는 것만으로는 해결되지 않아 URL에 번들을 내장하도록 바꿨다.
- `npm run bookmarklet`을 실제 프로세스로 실행해 종료 코드13을 발견했다. generator의 top-level await와 build의 역방향 import가 서로 기다리는 순환이었다. 공통 포맷 함수를 별도 모듈로 분리하고 실제 CLI 실행 회귀 테스트를 추가했다.
- 긴 URL의 URI encoding, HTML attribute escaping, 다운로드 data URL encoding은 소비 단계가 다르다. Node 문자열 검사뿐 아니라 실제 Chrome에서 원문 일치를 검사했다.
- 외부 ZIP 유틸리티의 유무가 독립형 생성 성공을 좌우하지 않도록 Node 내장 압축 구현으로 바꿨다. ZIP 무결성도 확인했다.

최종 결과:

- 문법 검사 통과, 전체 단위 테스트 **57/57 통과**.
- 실제 `npm run bookmarklet -- --out ...` 정상 종료, 출력이 최신 build/bookmarklet.txt와 일치.
- 실제 `npm start`가 빌드 후 임시 포트에서 최신 설치 페이지를 HTTP200으로 제공하는 것을 확인하고 서버 종료. 토큰은 검증 출력에 기록하지 않음.
- 실제 Chrome의 임시 프로필에서 **설치 HTML 하나만 복사 → 네트워크 offline → 파일 열기 → 다운로드 → 북마크 저장/읽기 → 저장된 javascript URL 실행** 성공.
- URL **65,956자/바이트**가 설치 링크·textarea·다운로드 HTML·Chrome 북마크 저장소에서 모두 보존됨.
- 에이전트 시작 HTTP 요청 **0건**, 설정 팝업 표시, 중복 패널1개 확인.
- 기존 브라우저 통합 검사(모의 모델의 연속 행동/실패 상한/확장 이동)도 통과. 이번 변경에서 실제 모델을 다시 호출할 필요는 없었음.

실제 Chrome 검사는 CDP Page.navigate로 저장된 javascript URL을 실행했다. 사용자의 프로필과 북마크는 바꾸지 않았다. 임시 테스트 확장의 bookmarks API로 저장을 확인했으며, 사람의 북마크바 드래그나 Chrome 가져오기 메뉴 전체를 자동화했다고 주장하지 않는다. OS 클립보드 성공 대신 접근 거부 시 전체 URL 선택·수동 복사 안내를 검증했다. Safari/모바일은 미검증이다.

검증 파일: `build/qa/offline-browser-smoke.json`, `offline-installer.png`, `offline-bookmarklet.png`, `start-smoke.json`. 재현 명령은 `npm test`, `npm run test:offline`, `npm run test:browser`다. [독립 검수 기록](offline-distribution-review.md)도 제공한다.

확인한 최종 source buildId: `a9b8584afe5bfd665a40`. 오프라인 실행 증거의 buildId와 일치한다.
