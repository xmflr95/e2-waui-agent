# 패널 이동과 행동 피드백 독립 검수

검수 기준: `motion-feedback-contract.md` (2026-09-10). 구현 중 파일은 각 소유자가 변경하며 검수자는 이 문서만 수정한다. 실제 모델 호출은 필요하지 않다.

## 기존 상태 확인

기존 패널은 오른쪽 아래에 고정되어 있었고 드래그가 없었다. executor는 `actionType` 원문을 실행 결과와 강조 label에 사용했으며, 확장 content bridge의 피드백 함수는 빈 함수였다. 사용자용 문구와 공통 시각 피드백을 별도로 만드는 변경 범위가 이 원인에 대응한다.

## 검수 기준

| 영역 | 확인 기준 |
| --- | --- |
| 위치와 드래그 | 초기 아래 중앙. 버튼을 제외한 header만 drag. pointer capture 종료/취소 처리. resize와 로그·textarea reflow 뒤 viewport 안으로 clamp |
| 패널 진입/종료 | 짧은 진입 halo와 fade. 무한 pulse/전체 화면 flash 없음. 사용자 close는 즉시 실행 중지하고 UI만 fade |
| 교체 경쟁 | fade 중 다시 열거나 새 버전을 주입해도 이전 timer가 새 host를 삭제하지 않음. 교체 dispose는 즉시 정리 |
| 실행 순서 | beforeAction 완료 → signal/target 재검사 → 실제 행동 → afterAction. 중간 취소 시 실제 클릭·입력 0회 |
| 좌표 | 같은 문서 및 동일 출처 iframe의 offset/border 변환. CSS transform/scale 등 미지원 경우를 실제 검증보다 넓게 주장하지 않음 |
| 효과 수명 | scroll/resize 뒤 강조 위치를 갱신하거나 지움. clear/dispose에서 animation/timer/listener 정리 |
| 비간섭 | overlay는 관찰 제외, aria-hidden, pointer-events:none. 페이지 요소의 포커스/입력을 가로채지 않음 |
| 접근성 | prefers-reduced-motion에서 이동 생략 또는 즉시·짧게 표시. 실제 OS 커서를 움직였다고 표현하지 않음 |
| 배포·문구 | CSS/SVG/JS 내장, 외부 에셋 요청 없음. 사용자 실행 결과에 actionType·selector·필드 ID를 표시하지 않음 |

## 구현 및 검증 결과

- 아래 중앙 배치, pointer capture 드래그, 키보드 Alt+방향키 이동, ResizeObserver와 window resize clamp가 구현됐다. extension popup은 별도 전체 너비 레이아웃을 유지한다.
- 앱 dispose는 즉시 실행/연결을 abort하고, 사용자 닫기에서만 UI의 140ms fade Promise를 기다린다. 교체 dispose는 즉시 제거한다. 이전 timer는 해당 host만 제거하며 전역 UI 참조는 identity가 같은 경우에만 지운다.
- 가상 커서는 inline SVG와 CSS만 사용한다. overlay는 aria-hidden/관찰 제외/pointer-events:none이며 실제 OS 포인터나 페이지 포커스를 변경하지 않는다.
- executor는 애니메이션 완료 뒤 signal과 target을 다시 검사한다. 동일 출처 iframe의 border/scale 변환을 검증했고 post-action 추적은 최대 680ms로 제한됐다. CSS 회전·원근 변환 등 모든 복잡한 geometry가 검증됐다는 뜻은 아니다.
- 자연스러운 한국어 실행 결과를 사용하고, 일반 영어 문장의 complete/wait/scroll/navigate를 훼손하지 않도록 내부 밑줄 action ID만 치환한다.

최종 직접 재실행한 action-feedback/action-labels/panel-position/launcher/extension-adapter 테스트는 **25/25 통과**했다. 아래 독립 재현에 대응한 회귀 테스트도 포함한다.

## 발견 및 보완 사항

1. **오래된 실행의 정리가 새 실행 피드백을 취소하는 경쟁 — 수정 확인**: 같은 executor에서 첫 실행을 abort한 직후 다음 실행을 시작하면, 첫 실행의 catch가 새 beforeAction까지 clear했다. 두 번째 signal은 aborted=false인데 두 번째 실행이 AbortError인 상황을 직접 재현했다. 최종 executor는 generation으로 정리 소유권을 제한한다. 실제 공통 feedback 모듈을 사용하는 모의 RAF 회귀 테스트에서 첫 실행만 취소되고 다음 실행은 클릭 1회로 성공하는 것을 확인했다.
2. **숨김 재검증 범위 — 수정 확인**: getClientRects가 비어 있는 경우에 더해 computedStyle의 display/visibility/opacity를 재검사한다. 이동 도중 visibility:hidden으로 바뀌어 box가 남은 타깃의 클릭 0회 회귀 검증을 확인했다.
3. **기존 확장 업그레이드 한계**: 예전 boolean 표식/익명 listener가 남은 content bridge는 현재 versioned object로 같은 페이지에서 교체할 수 없다. 이 경우 확장을 Reload하고 대상 페이지도 새로고침해야 한다. 현재 object-state 간 버전 교체는 dispose를 지원한다. flag만 지워 중복 listener를 만드는 우회는 하지 않는다.

## 실제 Chrome 증거 대조

`build/qa/motion-browser-smoke.json`과 테스트 코드를 읽고 `motion-center.png`, `motion-cursor-mid.png`를 직접 확인했다.

- 1280px 화면에서 패널 x=420, width=440으로 중앙에 놓이고 bottom=976으로 하단 24px 여백을 유지한다.
- 실제 pointer drag 후 좌표 변화, 왼쪽 위 경계 clamp, 420px 화면 resize 뒤 패널이 화면 안에 남는 결과를 확인했다.
- 두 대상 사이의 커서 중간 위치와 실제 클릭 시각을 기록했고 이동 취소 시 클릭 0회다. reduced-motion 샘플은 중간 이동 없이 목적지에 표시된다. 전체 run 시간은 모델 fixture/settle 시간을 포함하므로 커서 이동 시간으로 해석하지 않는다.
- 확장 content 피드백, 읽기 쉬운 결과 문구, overlay 관찰 제외와 startup HTTP 요청 0건 기록이 있다.
- 실제 Chrome 테스트는 결정적인 모의 모델을 사용한다. 새 실제 LLM 호출이나 실제 OS 커서 이동 검증은 수행하지 않았다.
