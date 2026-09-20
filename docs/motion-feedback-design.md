# 패널 위치·드래그·시각 피드백 설계

작성: 2026-09-10. 독립형 북마클릿과 Chrome 확장에 동일한 행동 시각화를 포함한다.

## 기존 원인과 변경

직접 읽은 기존 `src/ui/createAgentSurface.js`와 CSS는 right/bottom 고정 배치였고, 드래그 및 닫기 fade가 없었다. 실행기가 `actionType`을 그대로 강조 상자의 텍스트와 실행 결과에 넣어 기술적 이름이 보였다. 확장 content bridge에는 빈 feedback 함수만 연결돼 있어 대상 페이지에 효과가 없었다.

이를 위치/패널 전환, 공통 행동 시각화, 사람용 결과 문구로 나누어 수정했다. 사용자 요청에서 말한 마우스는 **화면 위의 표시용 가상 커서**로 구현했다. 실제 운영체제 마우스를 이동하거나 페이지에 가짜 포인터 이벤트를 보내는 기능은 아니다. 실제 클릭/입력은 기존 DOM 실행 경로가 수행한다.

## 배치와 이동

- 기본 패널은 뷰포트 아래 중앙에 나타나며 하단 여백은24px이다.
- 제목 영역을 드래그한다. 설정·접기·닫기 버튼에서는 드래그를 시작하지 않는다.
- pointer capture를 사용해 포인터가 헤더 밖으로 나가도 드래그가 이어지고, pointerup/cancel/lostpointercapture에서 해제한다.
- 가장자리12px을 남기고 위치를 제한한다. 화면 크기 또는 로그·입력창으로 패널 크기가 변하면 현재 크기로 다시 보정한다.
- 헤더를 키보드로 선택한 후 Alt+방향키로도 옮길 수 있다.
- Chrome 확장의 별도 제어 창은 전체 너비 레이아웃을 유지한다. 해당 창 이동은 운영체제 창 이동을 사용한다.

표준 동작은 [Pointer capture 문서](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture)를 대조했다.

## 색과 시간

| 효과 | 설정 | 선택 이유 |
| --- | --- | --- |
| 패널 나타남 | opacity180ms, ease-out | 빠르게 보이되 갑자기 튀지 않도록 함 |
| 패널 사라짐 | opacity140ms, ease-in | 닫기 반응을 길게 지연하지 않음 |
| 처음의 gradient halo | 청회색·라벤더, blur12px, 650ms1회, 최대 opacity0.45와 색 자체 투명도 중첩 | 패널 주변에만 시선을 모으고 전체 화면을 어둡게 하거나 번쩍이지 않음 |
| 가상 커서 이동 | 거리 기반160~380ms, cubic easing | 지난 위치에서 다음 대상으로 이동하며 overshoot/bounce 없음 |
| 대상 강조 | 낮은 불투명도 배경과2px 테두리 | 요소의 글자·색을 크게 가리지 않음 |
| 행동 후 강조 | 500ms 유지 후180ms fade | 실행한 위치를 확인할 짧은 시간 제공 |

무한 깜빡임·지속 맥동은 넣지 않았다. 편안함은 개인마다 다르므로 절대적인 눈의 피로 감소를 보장하지 않는다. 시스템의 [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)이 켜져 있으면 패널 진입 halo와 이동 애니메이션을 생략한다. 가상 커서는 목표 위치에 즉시 표시된다.

## 실제 행동과 연결

실행 순서는 **대상 관찰 → 필요한 스크롤 → 가상 커서 이동 완료 → 취소/대상 재검사 → 실제 DOM 행동 → 짧은 후속 강조**다. 모델에게는 애니메이션이 실행 성공이라고 전달하지 않는다. 기존 DOM 재관찰과3/4회 실패 상한을 유지한다.

중지·닫기는 AbortController를 즉시 취소한다. 시각적으로140ms 동안 사라지는 중이어도 새로운 행동은 실행하지 않는다. 화면에서 사라지거나 비활성화된 요소는 이동 후 다시 검사한다. 행동 뒤 AJAX로 위치가 변하면 짧은 유지 기간에 위치를 따라가고, 요소가 제거되면 강조를 정리한다.

같은 출처 iframe은 frame offset·border·scale을 부모 좌표로 변환하고 viewport에 맞춘다. 임의의 회전·복잡한3D transform 또는 다른 출처 iframe을 정확히 시각화한다고 보장하지 않는다.

overlay는 `pointer-events:none`, `aria-hidden`, `data-waui-observation-ignore`를 사용한다. 포커스를 빼앗거나 모델 관찰/fingerprint에 자기 자신을 넣지 않는다. 사용하지 않을 때 RAF를 계속 돌리지 않으며 clear/dispose에서 timer·listener를 해제한다.

확장에서는 같은 공통 모듈을 대상 페이지의 ISOLATED world에 주입한다. 취소·정리 메시지와 pagehide를 연결했다. 이전에 설치했던 구버전 확장을 갱신한다면 확장을 다시 로드하고 대상 페이지도 새로고침한다. 예전 익명 content listener를 안전하게 제거할 참조가 없기 때문이다.

## 사용자용 문구

대상 강조와 가상 커서에는 selector나 `type_text` 같은 label을 표시하지 않는다. 실행 로그는 “입력란에 내용을 입력했습니다”, “선택한 항목을 눌렀습니다”처럼 표시한다. 사용자 자신이 쓴 텍스트는 바꾸지 않는다. 모델의 일반 영어 단어까지 한국어로 바뀌지 않도록, 내부 이름 치환은 밑줄이 있는 행동 식별자만 대상으로 한다.

## 배포

CSS, gradient, inline SVG, 커서·드래그 코드는 모두 esbuild 번들에 들어간다. 별도 이미지·폰트·JS/CDN 요청은 없다. `npm run build` 또는 `npm start` 후 생성되는 독립형 설치 페이지에서 새 북마크를 등록하거나 URL을 교체한다. 기존에 저장한 북마크의 내용은 자동으로 바뀌지 않는다.

- 진입 파일: `src/ui/createAgentSurface.js`, `src/ui/waui-agent.css`
- 행동 시각화: `src/ui/createActionFeedback.js`
- 실행 순서: `src/runtime/executePlannedPageAction.js`
- 사람용 문구: `src/ui/actionLabels.js`
- 확장 연결: `extension/content-bridge.js`, `extension/tab-adapter.js`
- 취소·fade 조립: `src/app/createWauiAgentApplication.js`, `src/launcher.js`, `extension/runner.js`

## 검증 기록

실제 Chrome 검사는 모의 모델로 동작 순서와 픽셀 좌표를 확인했다. 실제 LLM 호출은 하지 않았다. 별도 [독립 검수](motion-feedback-review.md)도 수행했다.

- 문법 검사와 전체 단위 테스트 **72/72 통과**.
- 1280×1000 화면에서 초기 패널 x420/width440/bottom976: 아래 중앙, 하단24px 확인.
- 실제 Pointer 입력으로 드래그, 가장자리12px clamp, 420px 화면으로 resize한 뒤 width396 확인.
- 닫기 중간 opacity가0과1 사이이고140ms 후 제거되는 경로 확인.
- 두 대상 사이 가상 커서의 프레임별 좌표를 기록하고 목표 도착 뒤 실제 클릭되는 순서 확인.
- 이동 중 중지 또는 닫기 시 추가 클릭 **0회**.
- 닫는 도중 즉시 다시 실행해도 새 앱과 패널1개가 유지되고 이전 실행은 cancelled로 종료.
- reduced-motion에서 중간 이동 좌표 없이 목표 표시. 전체 테스트 시간을 이동 시간으로 잘못 기록하지 않도록 측정도 분리.
- 실제 컴파일된 확장 content script에서도 대상 페이지의 커서·강조와 클릭 연결 확인.
- 독립형 URL을 Chrome 북마크 저장소에 저장/읽은 뒤 native javascript: URL로 오프라인 실행. 새 효과를 포함해 초기 HTTP 요청 **0건**.
- 기존 연속 행동·실패 상한·확장 페이지 이동 통합 검사도 통과.

검수 중 수정한 문제: 이전 실행의 catch cleanup이 새 실행의 커서를 취소하던 경쟁은 실행별 소유권으로 해결했다. 애니메이션 중 display:none 또는 visibility:hidden이 된 대상은 실행 직전에 차단한다. AJAX 위치 변경 후 오래된 강조가 남지 않도록680ms 이내에서만 좌표를 추적한다. 일반 영어 단어를 무조건 치환하던 문구 처리를 내부 행동 ID에만 한정했다.

검증 산출물:

- `build/qa/motion-browser-smoke.json`
- `build/qa/motion-center.png`, `motion-drag.png`, `motion-cursor-mid.png`, `motion-extension-cursor.png`
- `build/qa/offline-browser-smoke.json`, `browser-smoke.json`

재현 명령: `npm test`, `npm run test:motion`, `npm run test:offline`, `npm run test:browser`. Chrome 임시 프로필만 사용했고 사용자 북마크·프로필은 변경하지 않았다. 브라우저 권한 대화상자, Safari/모바일, 모든 사이트 및 복잡한3D 변형의 정확한 위치까지 검증한 것은 아니다.

최종 빌드: `d6c94402a0b95aaf7914`, 독립형 북마클릿 `80,296` bytes. 모션·오프라인 검증 파일의 buildId와 크기가 모두 일치한다.
