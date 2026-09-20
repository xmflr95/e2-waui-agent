# 패널 위치·드래그·시각 피드백 계약 (2026-09-10)

목표: 아래 중앙 패널, 헤더 드래그, 은은한 시작 그라데이션과 빠른 fade, 현재 대상 강조와 자연스러운 가상 커서. 모든 CSS/SVG/JS는 독립형 북마클릿에 번들한다.

## UI

src/ui/createAgentSurface.js 및 waui-agent.css 소유자는 interface 담당.
북마클릿 기본 아래 중앙(하단 여백24px 내외), 헤더의 비버튼 영역에서 pointer capture 드래그, viewport 바깥 이탈 방지, resize/reflow clamp. 확장 popup의 전체 너비 레이아웃은 유지한다.
패널 in180ms/out140ms; 은은한 청회색·라벤더 gradient halo는 진입에만 짧게. 전체 화면 dim/flash/무한 pulse 없음. prefers-reduced-motion이면 이동 효과 없이 즉시 또는 매우 짧게 표시.
`surface.dispose({animate=false}={})` 지원. 사용자 닫기는 animate true, 버전 교체는 기본 false. 앱은 dispose 즉시 abort하고 UI만 fade 후 제거한다. 다시 열기/재주입 시 이전 fade cleanup이 새 UI를 삭제하지 않도록 한다.
기존 메서드 유지. 공통 feedback 모듈을 생성해 아래 beforeAction/afterAction/clearActionFeedback를 surface에서 위임한다. 확장 popup에서는 페이지 overlay 생성 불필요(mode extension).

## 동작 시각화

runtime 담당 소유: src/ui/createActionFeedback.js(+ CSS optional), src/runtime/executePlannedPageAction.js, tests/action-feedback*.test.mjs.
`createActionFeedback({document = globalThis.document}={})` →
`beforeAction(target,{actionType,signal})` Promise: 타깃으로 가상커서 이동 완료 후 resolve.
`afterAction(target,{actionType,success})`: 저강도 클릭/입력 피드백, 잠시 유지 후 fade.
`clear()` 즉시 모든 animation/timer/강조 중단, `dispose()` host/listeners 정리.
표시용 포인터이며 실제 OS 마우스 이동 아님. inline SVG pointer, pointer-events none, aria-hidden, data-waui-observation-ignore. 외부 asset/download/eval 없음. 민감 이름/값 또는 actionType label을 overlay에 쓰지 않는다.
중지 시 beforeAction을 AbortError로 취소해서 실제 클릭/입력이 실행되지 않도록 한다. beforeAction 후 target 재검증. feedback 불가능한 특수 DOM은 기능 실행을 방해하지 않고 skip할 수 있다. 다른 오류를 임의 성공으로 숨기지 않는다.
커서 160~380ms 거리 기반, 대상을 넘어가는 bounce 없음. 지난 커서 위치에서 다음 위치로 이동. 낮은 불투명도 ring과 짧은 halo. prefers-reduced-motion에서 이동 애니메이션 생략. target rect는 동일 출처 iframe 좌표를 최상위 overlay 좌표로 변환하며 scroll/resize 뒤 강조가 엉뚱한 위치에 남지 않게 한다.
executor는 await beforeAction → checkAbort → 실제 행동 → afterAction, 예외시 실패 cleanup. 이전 showActionFeedbackForElement optional fallback 유지.

## 사용자용 문구 및 확장

providers 담당 소유: src/ui/actionLabels.js, extension/content-bridge.js, extension/tab-adapter.js, tests/extension-adapter.test.mjs 및 labels tests.
`describeActionResult(actionType)` → 한국어 자연스러운 완료문구. 예: type_text → 입력란에 내용을 입력했습니다. 내부 ID, selector, 기술적 필드 이름 표시 안함. executor가 import해 사용.
확장 content bridge도 공통 createActionFeedback 생성/실행자에 전달. cancel/clear-feedback/pagehide에서 효과 중지. adapter `clearFeedback()` message 지원. root 앱은 stop/finally/dispose에서 호출(callback)한다.

## 테스트와 책임

extension_build 담당 소유: tests/motion-browser-smoke.mjs 및 package script test:motion (build 후 실행), 기존 browser/offline harness 필요 최소 타이밍 조정만.
실제 Chrome 독립형 native javascript URL로 중앙 위치, 실제 pointer drag, viewport clamp, fade 중간→제거, cursor 경로 중간→목표→실제click 순서, abort 동안 click0, reduced-motion 즉시/짧은 효과, overlay 관찰제외, 읽기쉬운 결과문구, offline asset요청0 확인. extension content 피드백도 fixture 가능하면 검증. screenshots build/qa/motion-*.png, JSON proof. 실제 LLM 호출 불필요.
root 담당: app/launcher 통합, prompt 사용자 문구 지침, 설계 검토·최종 문서·시각 확인. review 담당은 독립 검수 및 docs/motion-feedback-review.md만 소유.
