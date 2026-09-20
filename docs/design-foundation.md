> 초기 버전 기록: 이 문서는 2026-04 구현을 설명합니다. 2026-09-10의 현재 설치·실행·검증은 [README](../README.md)와 [새 설계 보고서](simple-agent-design-and-verification.md)를 기준으로 합니다.

# WAUI Agent 디자인 기초 문서

## 한국어 버전

## 범위

이 문서는 `waui-agent`의 클린룸 UI 방향을 정의합니다.
대상은 북마클릿으로 현재 페이지에 주입되고, 페이지 하단에 나타나는 인페이지 어시스턴트 패널입니다.

- 구현 대상: 바닐라 JavaScript와 일반 CSS
- 런타임 대상: 북마클릿 주입형, 페이지 내부 UI
- 모델 대상: 로컬 전용 Ollama 연동
- 의존성 규칙: 외부 UI 라이브러리, 외부 폰트, 중국 연계 자산/엔드포인트 금지
- 팀 규칙: 초중급 개발자도 읽고 구현할 수 있는 수준 유지

이 방향은 색조 표면, 형태 계층, 상태 레이어, 모션 명료성과 같은 Material 3 원칙에서 영감을 받았습니다.
하지만 Material 원본 에셋, 컴포넌트, 코드를 그대로 복사하는 방식은 아닙니다.

## 제품 의도

`waui-agent`는 어떤 웹사이트 위에서도 차분하고 신뢰 가능한 유틸리티 레이어처럼 느껴져야 합니다.
과장된 챗봇 위젯처럼 보여서는 안 되고, 화면 전체를 빼앗는 앱처럼 보여서도 안 됩니다.

주요 목표:

1. 사용자는 2초 안에 작업 입력 영역, 현재 상태, 다음 행동 방향을 읽을 수 있어야 한다.
2. 패널이 페이지를 과하게 가리지 않아야 한다.
3. 데스크톱과 모바일 모두에서 질문 -> 행동 -> 후속 입력 흐름이 빨라야 한다.
4. 하나의 주입 루트와 CSS 변수만으로 구현 가능할 정도로 구조가 단순해야 한다.

## 왜 바텀 시트 채팅 UI인가

사이드 패널이나 플로팅 버블 대신 바텀 시트를 택하는 이유는 다음과 같습니다.

- 사용자는 채팅형 인터페이스를 자연스럽게 받아들이기 쉽다.
- 페이지의 좌우 영역을 보존해 내비게이션, 폼, 테이블을 덜 가린다.
- 모바일에서는 엄지 손가락 접근성이 좋고 가상 키보드와도 잘 어울린다.
- 데스크톱에서는 상단 내비게이션이나 우측 고정 패널과 덜 경쟁한다.
- 주입형 어시스턴트 특성상 상단의 주요 CTA를 가릴 위험을 줄일 수 있다.

트레이드오프:

- 바텀 시트는 사이드 패널보다 동시에 보여 줄 수 있는 히스토리가 적다.
- 따라서 깊은 대화 이력보다 현재 작업, 최신 메시지, 정지 제어를 우선해야 한다.

## 디자인 원칙

1. 화려함보다 차분함을 우선한다.
2. 어떤 배경 위에서도 읽을 수 있을 정도의 불투명도와 대비를 확보한다.
3. 한 시점에 가장 중요한 행동 하나가 분명해야 한다.
4. 고급 설정은 기본 흐름 밖으로 밀어낸다.
5. 현재 세션이 로컬 Ollama와 연결되어 있다는 신뢰 신호를 UI에 드러낸다.

## 기초 토큰

토큰은 주입 루트에 CSS 변수로 선언합니다.
예시 루트: `#waui-agent-root`

### 타이포그래피

플랫폼 기본 글꼴 스택만 사용합니다.

```css
--waui-font-sans:
  system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
--waui-font-mono:
  ui-monospace, "SFMono-Regular", "SF Mono", Consolas, monospace;
```

타입 스케일:

- `--waui-type-label-s`: 12px / 16px / 600
- `--waui-type-body-s`: 13px / 18px / 400
- `--waui-type-body-m`: 14px / 20px / 400
- `--waui-type-title-s`: 15px / 22px / 600
- `--waui-type-title-m`: 18px / 24px / 600

규칙:

- 기본 본문 크기는 `14px`
- 화면에 보이는 텍스트는 `12px` 아래로 내리지 않는다

### 색상 토큰

주입형 브라우저 UI는 예측 가능한 대비가 중요하므로 기본은 절제된 라이트 테마를 사용합니다.
다크 모드 오버라이드는 필요가 확인될 때만 추가합니다.

```css
--waui-color-primary: #3f5aa9;
--waui-color-on-primary: #ffffff;
--waui-color-primary-container: #dbe2ff;
--waui-color-on-primary-container: #10204f;

--waui-color-surface: #f7f8fc;
--waui-color-surface-container: #eef1f7;
--waui-color-surface-container-high: #e6eaf2;
--waui-color-surface-container-highest: #dde3ee;
--waui-color-surface-inverse: #1d2026;
--waui-color-on-surface: #171c24;
--waui-color-on-surface-muted: #566070;
--waui-color-on-surface-inverse: #f3f5fa;

--waui-color-outline: #778296;
--waui-color-outline-variant: #c3cad7;
--waui-color-scrim: rgba(13, 18, 28, 0.18);

--waui-color-error: #b3261e;
--waui-color-on-error: #ffffff;
--waui-color-error-container: #f9dedc;

--waui-color-success: #2f6b3b;
--waui-color-success-container: #d7f0d8;
--waui-color-warning: #8a5b00;
--waui-color-warning-container: #ffe7b8;
--waui-color-info: #275ea7;
--waui-color-info-container: #d8e6ff;

--waui-color-state-hover: rgba(23, 28, 36, 0.06);
--waui-color-state-pressed: rgba(23, 28, 36, 0.10);
--waui-color-state-focus: rgba(63, 90, 169, 0.18);
```

사용 의도:

- `primary`: 전송, 재시도, 선택 상태, 로컬 연결 강조
- `surface*`: 시트 배경, 메시지 배경
- `outline-variant`: 구분선, 기본 입력 필드 경계
- `success/warning/error/info`: 상태 칩, 시스템 메시지 강조

### 입체감

그림자만 쓰지 말고 테두리와 그림자를 함께 사용합니다.

```css
--waui-elevation-0: none;
--waui-elevation-1: 0 1px 2px rgba(16, 24, 40, 0.10), 0 1px 3px rgba(16, 24, 40, 0.08);
--waui-elevation-2: 0 6px 16px rgba(16, 24, 40, 0.12), 0 2px 6px rgba(16, 24, 40, 0.08);
--waui-elevation-3: 0 14px 32px rgba(16, 24, 40, 0.16), 0 4px 12px rgba(16, 24, 40, 0.10);
```

적용 예:

- 접힌 레일: elevation 2
- 펼쳐진 시트: elevation 3
- 버튼과 칩: 기본적으로 elevation 0
- 미래의 설정 팝오버: elevation 2

### 형태

너무 많은 코너 값을 쓰지 말고 작은 형태 체계를 유지합니다.

- `--waui-radius-xs`: 8px
- `--waui-radius-s`: 12px
- `--waui-radius-m`: 16px
- `--waui-radius-l`: 20px
- `--waui-radius-pill`: 999px

적용 예:

- 시트 외곽: 모바일은 상단 20px, 데스크톱은 16px
- 버튼과 입력 필드: 12px
- 메시지 버블과 칩: 12px
- 드래그 핸들, 상태 필: pill

### 간격

4px 기반 그리드를 사용합니다.

- `--waui-space-1`: 4px
- `--waui-space-2`: 8px
- `--waui-space-3`: 12px
- `--waui-space-4`: 16px
- `--waui-space-5`: 20px
- `--waui-space-6`: 24px

기본 레이아웃:

- 시트 내부 패딩: 16px
- 메시지 행 간격: 12px
- 섹션 간격: 12px
- 헤더와 대화 로그 간격: 8px
- 대화 로그와 입력창 간격: 12px

## 레이아웃 모델

UI는 두 개의 주요 모드와 하나의 선택적 하위 상태를 가집니다.

1. 접힌 레일
2. 펼쳐진 바텀 시트
3. 키보드가 열린 상태의 펼쳐진 시트

### 데스크톱

- 컴포넌트는 화면 하단 중앙 기준으로 배치
- 너비: `min(720px, calc(100vw - 32px))`
- 접힌 레일 높이: 56px
- 펼쳐진 높이: `min(68vh, 640px)` 안에서 clamp
- 화면 아래 여백: 16px

### 모바일

- `left: 0; right: 0; bottom: 0` 기반의 전체 너비
- `padding-bottom: env(safe-area-inset-bottom)` 반영
- 접힌 레일 높이: 56px
- 펼쳐진 높이: `min(78vh, 100dvh - 12px)`
- 하단은 뷰포트에 붙이고 상단 코너만 사용

### 셸 구조

위에서 아래 순서:

1. 드래그 핸들 또는 시각적 단서
2. 헤더 행
3. 연결 상태 및 작업 요약 줄
4. 대화 기록 영역
5. 입력 영역

설정 진입점은 헤더에 둘 수 있지만,
v1에서는 설정 내용이 메인 시트 안으로 크게 들어오지 않게 합니다.

## 화면과 컴포넌트 권장안

### 1. 접힌 레일

목적:

- 사용자가 에이전트 존재를 잊지 않게 함
- 현재 상태를 짧게 보여 줌
- 한 번 탭으로 다시 열 수 있게 함
- 실행 중이면 즉시 정지할 수 있게 함

구성:

- 왼쪽: 상태 점
- 중앙: 한 줄 요약
- 오른쪽: 문맥 기반 행동 하나

행동 규칙:

- 유휴 상태면 `Ask WAUI Agent`
- Ollama 연결 상태면 `Local Ollama` 같은 작은 칩 표시
- 실행 중이면 최신 작업 상태를 보여 주고 오른쪽 액션은 `Stop`
- 오류 시 재시도 가능한 경우에만 `Retry`, 아니면 `Dismiss`

상호작용:

- 문맥 액션 버튼을 제외한 레일 전체가 확장 동작 수행
- hover 시 상태 레이어만 추가하고 크기 애니메이션은 하지 않음
- 키보드 포커스 시 2px 가시적 포커스 링 제공

### 2. 펼쳐진 헤더

목적:

- 공간을 많이 쓰지 않으면서도 방향성과 제어를 제공

구성:

- 좌측: `WAUI Agent` 제목
- 보조 텍스트: `Local session · qwen3:8b` 같은 현재 모드/모델
- 우측 액션: `Collapse`, `Stop` 또는 `Close`, 선택적 `Settings`

규칙:

- 헤더 높이는 52px ~ 60px
- 데스크톱은 가능하면 중요한 버튼에 텍스트 라벨 사용
- 모바일은 접근성 라벨이 있다면 아이콘 버튼 허용

하지 말 것:

- 큰 로고를 헤더에 넣지 않는다
- 액션을 3개 이상 두지 않는다

### 3. 연결 및 작업 요약 줄

이 영역은 두 번째 툴바가 아니라 헤더 아래의 얇은 상태 줄입니다.

표시 예:

- `Connected to localhost:11434`
- `Waiting for first prompt`
- `Running step 3`
- `Needs your answer`
- `Stopped`

시각 처리:

- `surface-container` 배경
- 12px 둥근 모서리
- 왼쪽 점 또는 아이콘, 짧은 텍스트, 필요 시 우측 latency 뱃지

목적:

- 전송 상태를 채팅 본문과 분리
- 로컬 전용 연결임을 강화

### 4. 대화 기록 영역

구조:

- 스크롤 가능한 메시지 그룹 목록
- 최신 내용은 아래쪽에 정착
- 내부 패딩은 위아래 4px

메시지 유형:

- 사용자 작업
- 에이전트 설명/상태
- 도구/행동 결과
- 사용자 입력을 요구하는 시스템 질문
- 오류/재시도 메시지

권장 시각 언어:

- 사용자 버블: primary-container
- 에이전트 버블: surface-container-high
- 도구/결과 행: 상태별 얇은 왼쪽 강조선을 가진 surface 배경
- 오류 버블: error-container
- 질문 버블: warning-container

메시지는 압축해서 보여 줍니다.

- 한 줄 길이는 가독성 범위 안에 유지
- 도구 결과는 쉬운 문장을 먼저, 기술 상세는 나중에
- 긴 원문 출력은 추후 `Show more`로 접고, v1에서는 최대 6줄 정도로 제한 가능

### 5. 입력 영역

한 줄 입력이 아니라 textarea를 사용합니다.

이유:

- 작업 설명은 대개 한 줄보다 길다
- 별도의 고급 프롬프트 필드 없이도 충분한 입력이 가능하다

구조:

- 선행 슬롯: v1에서는 미구현
- 중앙: 1줄에서 4줄까지 자동 확장되는 textarea
- 후행: 주요 `Send` 버튼

상태:

- 기본 placeholder: `Ask WAUI Agent to inspect or act on this page`
- 사용자 답변이 필요한 상태면 질문 문장을 placeholder로 교체
- 실행 중이면 textarea 비활성화, `Send`는 `Stop`과 대체 또는 병행
- 오류 시 마지막 초안을 지우지 않고 유지

키보드 규칙:

- `Enter`: 전송
- `Shift+Enter`: 줄바꿈
- `Esc`: textarea 가 비어 있고 필수 입력 대기 상태가 아닐 때만 시트 축소

### 6. 버튼

하나의 재사용 가능한 버튼 원시형을 변형해서 씁니다.

- `filled`: `Send`, `Retry`
- `tonal`: `Stop`
- `text`: `Collapse`
- `icon`: 헤더의 작은 제어 버튼

상태 처리:

- Hover: 상태 레이어
- Active: 조금 더 진한 상태 레이어, 필요 시 약한 inset shadow
- Disabled: 보이지 않을 정도로 흐리게 하지 말고, 낮은 대비라도 읽히게 유지
- Focus-visible: `state-focus` 기반 2px 링

### 7. 상태 표시자

상태 표현은 단순하게 유지합니다.

- 전체 상태: 점 + 텍스트
- 강조가 필요할 때만 작은 칩 사용

추천 매핑:

- Idle: muted outline
- Thinking/streaming: primary
- Awaiting user answer: warning
- Success/completed: success
- Error: error

항상 깜빡이는 애니메이션을 넣지 않습니다.
지속적 펄스는 짧은 전이 상태나 스트리밍 피드백에만 제한합니다.

## 상호작용 상태

### Loading

첫 오픈 후 모델 응답 전 상태:

- 헤더와 입력 영역은 즉시 표시
- 요약 줄은 `Connecting to local Ollama`
- 대화 영역에는 "요청은 로컬에서 처리된다"는 중립 시스템 행
- 연결이 800ms 이상 지연되면 인라인 스피너와
  `This can take a moment when Ollama starts a model` 같은 안내 추가

### Empty

메시지가 없을 때:

- 짧은 온보딩 카드 하나만 표시
- 페이지 보조 설명 한 문장
- 로컬 전용 동작 설명 한 문장
- 예시 프롬프트 칩은 최대 2개

마케팅 문구로 빈 상태를 채우지 않습니다.

### Running / Streaming

- 스트리밍이 가능하면 assistant/tool 행을 점진적으로 추가
- 사용자가 위로 수동 스크롤하지 않는 한 최신 행이 계속 보이게 유지
- 사용자가 멀어졌다면 입력창 위에 작은 `Jump to latest` 제공

### Requires User Input

- 질문 행이 대화 기록에 추가
- 요약 줄은 warning 톤의 `Needs your answer`
- 입력창은 활성화되고 포커스 이동
- 이 상태에서는 실수로 바깥 클릭으로 접히지 않게 한다

### Error

오류 처리는 다음 세 질문에 답해야 합니다.

1. 무엇이 실패했는가
2. 페이지는 여전히 안전한가
3. 사용자는 다음에 무엇을 할 수 있는가

오류 행 패턴:

- 짧은 제목
- 가능하면 한 줄 원인
- `Retry`, `Edit prompt`, `Dismiss` 같은 다음 행동

연결 오류라면 `localhost` 또는 실제 loopback 주소를 명시합니다.

## 모션 가이드

모션은 장식이 아니라 상태 변화를 설명해야 합니다.

타이밍:

- 시트 펼침/접힘: 220ms
- 상태 변화 fade: 140ms
- 새 메시지 등장: 160ms
- 에러 shake: 사용하지 않음

이징:

- 기본: `cubic-bezier(0.2, 0, 0, 1)`
- 종료: `cubic-bezier(0.4, 0, 1, 1)`

패턴:

- 시트 확장: 아래 12px에서 올라오며 페이드
- 새 메시지: fade + 4px upward settle
- 스트리밍 커서: 아주 약한 opacity blink

접근성:

- `prefers-reduced-motion: reduce` 존중
- reduced motion에서는 이동/깜빡임 제거 또는 100ms 이하의 최소 opacity 변화만 허용

## 접근성과 가독성

### 대비

- 본문 텍스트: 최소 4.5:1
- 큰 텍스트와 활성 제어: 최소 3:1
- 오류/성공 상태는 색만 쓰지 말고 아이콘이나 라벨을 함께 사용

### 포커스 순서

펼쳐진 시트의 기본 탭 순서:

1. Collapse 버튼
2. Stop/Close 버튼
3. Settings 버튼
4. Jump to latest
5. Composer textarea
6. Send 버튼
7. 최신 메시지 안의 Retry/Dismiss 액션

규칙:

- 일반 사용 중에는 시트가 포커스를 가두지 않는다
- 미래에 설정 모달이 생기면 그 모달만 포커스 트랩 사용

### 시맨틱 구조

- 시트 루트: `role="region"` 또는 제품 결정에 맞는 명시적 라벨
- 상태 줄: `aria-live="polite"`
- 대화 기록: 개별 메시지 기준 list 성격 유지 가능
- 오류 메시지: 기본은 `role="status"`, 작업을 막는 치명적 오류면 `role="alert"`

### 터치 대상 크기

- 최소 클릭 대상: 40x40px
- 모바일 권장 대상: 44x44px

## 구현 가이드와 제약

### DOM 격리

- `document.body` 아래 하나의 고정 루트에 마운트
- 모든 클래스와 CSS 변수는 `waui-` 접두사 사용
- 전역 reset 대신 루트 내부 reset 사용
- 루트 안에서 `font`, `color`, `box-sizing`을 명시적으로 설정

### CSS 전략

권장 구조:

1. 루트의 토큰 블록
2. Button, IconButton, Chip, Sheet, Field 같은 원시형
3. Rail, Sheet, Transcript, Composer 같은 레이아웃 규칙
4. `is-expanded`, `is-running`, `is-error`, `is-waiting` 같은 상태 클래스

피해야 할 것:

- 복잡한 중첩 셀렉터
- 강한 blur를 필수 조건으로 하는 UI
- 그라데이션 테두리, 과한 glow, 일회성 카드 스타일

### 컴포넌트 재사용

v1에서는 아래 원시형만 만듭니다.

- `Sheet`
- `Button`
- `IconButton`
- `Chip`
- `MessageRow`
- `Composer`

명확한 두 번째 사용처가 없으면 새 컴포넌트 계열을 늘리지 않습니다.

### 로컬 전용 신뢰 신호

필수 조건:

- 펼쳐진 시트 어딘가에 이 세션이 로컬이라는 명시 텍스트 존재
- 호스팅 추론으로 숨겨진 fallback 금지
- 중국 연계 인프라에 의존하는 자산, 문서, 텔레메트리 금지

### 우아함과 복잡성의 균형

선호:

- blur-heavy 투명 효과보다 견고한 tonal surface
- 많은 미세 상태보다 명확한 이름의 고정 상태
- 아이콘만 있는 제어보다 분명한 텍스트 라벨

회피:

- v1에서 드래그 리사이즈
- 핵심 이벤트를 떠다니는 토스트로만 알리는 방식
- 다단 컬럼 대화 레이아웃

## 제품 판단이 더 필요한 미결정 항목

1. 로컬 모델 이름을 헤더에 항상 보여 줄 것인가, 설정 안에서만 볼 것인가
2. 사이트별로 접힘/펼침 상태를 기억할 것인가
3. 첫 사용 시 프라이버시 노트를 계속 보여 줄 것인가, 아니면 로컬 연결 줄로 충분한가
4. `Stop`은 현재 추론만 멈출 것인가, 큐에 쌓인 페이지 액션까지 비울 것인가
5. 동일 URL에 대해서 페이지 새로고침 후에도 히스토리를 유지할 것인가, 세션 한정으로 둘 것인가

## 초기 빌드 권장 범위

첫 구현에서는 아래만 만들면 충분합니다.

1. 접힌 레일
2. 펼쳐진 바텀 시트
3. collapse / stop-close 가 있는 헤더
4. 연결 요약 줄
5. 4가지 메시지 타입을 지원하는 대화 기록
6. send / stop 동작을 가진 textarea 입력 영역
7. loading, empty, running, question, error 상태

이 정도면 Material 3 방향을 참고한 깨끗한 기반을 만들면서도,
불필요한 복잡성이나 과한 재설계로 흐르지 않을 수 있습니다.

---

# WAUI Agent Design Foundation

## Scope

This document defines the cleanroom UI direction for `waui-agent`, a bookmarklet-injected in-page assistant panel that appears at the bottom of the page.

- Implementation target: vanilla JavaScript and plain CSS
- Runtime target: bookmarklet-injected, page-local UI
- Model target: local-only Ollama integration
- Dependency rule: no external UI libraries, no external fonts, no China-linked assets or endpoints
- Team rule: readable and teachable for junior and mid-level developers

This direction is **inspired by Material 3 principles** such as tonal surfaces, shape hierarchy, state layers, and motion clarity. It is **not a copy of upstream Material assets, components, or code**.

## Product Intent

`waui-agent` should feel like a calm, trustworthy utility layer sitting above any website, not like a flashy chatbot widget and not like a full app takeover.

Primary goals:

1. Make task input, agent status, and next action legible within 2 seconds.
2. Minimize page occlusion so the user can still inspect the underlying site.
3. Support fast question -> action -> follow-up loops on both desktop and mobile.
4. Keep the UI small enough to implement in one isolated injected root with CSS custom properties.

## Why A Bottom-Sheet Chat UI

Use a bottom-sheet pattern instead of a side panel or floating bubble for these reasons:

- It matches chat mental models without requiring a full-screen takeover.
- It preserves the page's left and right edges, which are often critical for navigation, forms, and tables.
- On mobile, bottom anchoring is thumb-friendly and works naturally with the virtual keyboard.
- On desktop, a bottom sheet keeps the assistant visually separate from site navigation and avoids competing with sticky sidebars.
- For an injected assistant, bottom placement reduces the risk of covering primary site CTAs near the top of the page.

Tradeoff:

- A bottom sheet shows less simultaneous history than a side panel. Accept that tradeoff and prioritize current task context, latest messages, and stop controls over deep history visibility.

## Design Principles

1. Calm over flashy. Prefer soft tonal contrast over neon gradients and glow effects.
2. Opaque enough to read anywhere. The panel must remain readable on top of unknown page backgrounds.
3. One primary action at a time. The user should always know whether they can send, stop, retry, or dismiss.
4. Progressive disclosure. Keep advanced settings out of the default task flow.
5. Local trust cues. The UI should visibly reinforce that requests are going to local Ollama, not a hosted service.

## Foundation Tokens

Implement tokens as CSS custom properties on the injected root, for example `#waui-agent-root`.

### Typography

Use the host platform stack only:

```css
--waui-font-sans:
  system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
--waui-font-mono:
  ui-monospace, "SFMono-Regular", "SF Mono", Consolas, monospace;
```

Type scale:

- `--waui-type-label-s`: 12px / 16px / 600
- `--waui-type-body-s`: 13px / 18px / 400
- `--waui-type-body-m`: 14px / 20px / 400
- `--waui-type-title-s`: 15px / 22px / 600
- `--waui-type-title-m`: 18px / 24px / 600

Rule:

- Default body text is `14px`.
- Do not go below `12px` for visible UI text.

### Color Tokens

Use a restrained light theme by default because injected browser surfaces need predictable contrast. Add dark-mode overrides later only if required.

```css
--waui-color-primary: #3f5aa9;
--waui-color-on-primary: #ffffff;
--waui-color-primary-container: #dbe2ff;
--waui-color-on-primary-container: #10204f;

--waui-color-surface: #f7f8fc;
--waui-color-surface-container: #eef1f7;
--waui-color-surface-container-high: #e6eaf2;
--waui-color-surface-container-highest: #dde3ee;
--waui-color-surface-inverse: #1d2026;
--waui-color-on-surface: #171c24;
--waui-color-on-surface-muted: #566070;
--waui-color-on-surface-inverse: #f3f5fa;

--waui-color-outline: #778296;
--waui-color-outline-variant: #c3cad7;
--waui-color-scrim: rgba(13, 18, 28, 0.18);

--waui-color-error: #b3261e;
--waui-color-on-error: #ffffff;
--waui-color-error-container: #f9dedc;

--waui-color-success: #2f6b3b;
--waui-color-success-container: #d7f0d8;
--waui-color-warning: #8a5b00;
--waui-color-warning-container: #ffe7b8;
--waui-color-info: #275ea7;
--waui-color-info-container: #d8e6ff;

--waui-color-state-hover: rgba(23, 28, 36, 0.06);
--waui-color-state-pressed: rgba(23, 28, 36, 0.10);
--waui-color-state-focus: rgba(63, 90, 169, 0.18);
```

Usage intent:

- `primary`: send, retry, selected state, trusted local-connection accents
- `surface*`: sheet layers and message backgrounds
- `outline-variant`: dividers and resting field borders
- `success/warning/error/info`: status chips and system messages only

### Elevation

Use border plus shadow, not shadow alone.

```css
--waui-elevation-0: none;
--waui-elevation-1: 0 1px 2px rgba(16, 24, 40, 0.10), 0 1px 3px rgba(16, 24, 40, 0.08);
--waui-elevation-2: 0 6px 16px rgba(16, 24, 40, 0.12), 0 2px 6px rgba(16, 24, 40, 0.08);
--waui-elevation-3: 0 14px 32px rgba(16, 24, 40, 0.16), 0 4px 12px rgba(16, 24, 40, 0.10);
```

Application:

- Collapsed rail: elevation 2
- Expanded sheet: elevation 3
- Buttons and chips: elevation 0 at rest
- Menus or settings popovers if later added: elevation 2

### Shape

Use a small, consistent shape system. Avoid many corner values.

- `--waui-radius-xs`: 8px
- `--waui-radius-s`: 12px
- `--waui-radius-m`: 16px
- `--waui-radius-l`: 20px
- `--waui-radius-pill`: 999px

Application:

- Sheet shell: 20px top corners on mobile, 16px on desktop
- Buttons and input fields: 12px
- Message bubbles and chips: 12px
- Drag handle and status pills: pill

### Spacing

Use a 4px base grid.

- `--waui-space-1`: 4px
- `--waui-space-2`: 8px
- `--waui-space-3`: 12px
- `--waui-space-4`: 16px
- `--waui-space-5`: 20px
- `--waui-space-6`: 24px

Layout defaults:

- Sheet internal padding: 16px
- Message row gap: 12px
- Section gap: 12px
- Header to transcript gap: 8px
- Transcript to composer gap: 12px

## Layout Model

The UI has two primary modes and one optional sub-state:

1. Collapsed rail
2. Expanded bottom sheet
3. Expanded with keyboard open

### Desktop

- Anchor the component to bottom center.
- Width: `min(720px, calc(100vw - 32px))`
- Collapsed rail height: 56px
- Expanded height: clamp to `min(68vh, 640px)`
- Bottom offset: 16px from viewport edge

### Mobile

- Full width with `left: 0; right: 0; bottom: 0`
- Respect safe area: `padding-bottom: env(safe-area-inset-bottom)`
- Collapsed rail height: 56px
- Expanded height: `min(78vh, 100dvh - 12px)`
- Use top corners only; bottom edge sits flush with viewport

### Shell Structure

Top to bottom:

1. Drag handle / visual affordance
2. Header row
3. Connection and task summary strip
4. Transcript area
5. Composer row

Keep the settings entry in the header, but keep the settings content out of the main sheet for v1.

## Screen And Component Recommendations

### 1. Collapsed Rail

Purpose:

- Remind the user the assistant is available
- Show current agent state
- Provide one-tap reopen
- Provide immediate stop when running

Content:

- Left: status dot
- Center: one-line summary
- Right: one contextual action

Behavior:

- If idle, summary says `Ask WAUI Agent`
- If connected to Ollama, include a small local chip such as `Local Ollama`
- If running, summary shows latest agent activity and the right action becomes `Stop`
- If an error occurred, the right action becomes `Retry` only if the last task is retryable; otherwise `Dismiss`

Interaction:

- Entire rail opens the expanded sheet except the contextual action button
- Hover adds state layer only; do not animate size
- On keyboard focus, show a 2px visible focus ring around the rail

### 2. Expanded Header

Purpose:

- Provide orientation and control without consuming vertical space

Content:

- Leading: title `WAUI Agent`
- Supporting text: current mode or model, e.g. `Local session · qwen3:8b`
- Trailing actions: `Collapse`, `Stop` or `Close`, optional `Settings`

Rules:

- Keep header height between 52px and 60px
- Use text labels for critical actions on desktop if space allows
- On mobile, icon-only buttons are acceptable if they have accessible labels

Do not:

- Put a large logo in the header
- Show more than 3 actions

### 3. Connection And Task Summary Strip

This is a thin row below the header, not a second toolbar.

Content options:

- `Connected to localhost:11434`
- `Waiting for first prompt`
- `Running step 3`
- `Needs your answer`
- `Stopped`

Visual treatment:

- Tonal container background using `surface-container`
- Rounded 12px
- Left-aligned icon or dot, short text, optional latency badge on the right

Purpose:

- Separate transport state from chat content
- Reinforce local-only trust

### 4. Transcript Area

Structure:

- Scrollable list with message groups
- Latest content anchored to bottom
- Transcript padding: 4px top, 4px bottom inside container

Message types:

- User task
- Assistant narrative/status
- Tool/action result
- System question requiring user input
- Error/retry message

Recommended visual language:

- User task bubble: primary-container
- Assistant bubble: surface-container-high
- Tool/result rows: surface background with left accent border by state
- Error bubble: error-container
- Question bubble: warning-container

Keep messages compact:

- Max line length inside bubble should stay readable at full width
- Tool results should be plain language first, technical detail second
- Long raw outputs should truncate behind a disclosure control in later iterations; for v1, clamp to 6 lines with `Show more`

### 5. Composer

Use a textarea, not a single-line input.

Reason:

- Tasks are often multi-step and easier to edit in 2 to 4 lines.
- This removes the need for a separate “advanced prompt” field.

Structure:

- Leading optional attach/insert slot: not implemented in v1
- Center textarea with auto-grow from 1 to 4 lines
- Trailing primary `Send` button

States:

- Idle placeholder: `Ask WAUI Agent to inspect or act on this page`
- During user-answer request: placeholder changes to the explicit question prompt
- While running: textarea disabled, `Send` replaced or paired with `Stop`
- On error: retain the last draft until user edits or retries

Keyboard:

- `Enter`: send
- `Shift+Enter`: new line
- `Esc`: collapse sheet only when textarea is empty and the agent is not waiting for mandatory input

### 6. Buttons

Use one reusable button primitive with variants:

- `filled`: primary actions like `Send`, `Retry`
- `tonal`: secondary actions like `Stop`
- `text`: low-emphasis actions like `Collapse`
- `icon`: compact controls only in header

State treatment:

- Hover: state layer
- Active: darker state layer and slight inset shadow if needed
- Disabled: lower contrast but still readable, not translucent to invisibility
- Focus-visible: 2px ring using `state-focus`

### 7. Status Indicators

Keep status expression simple:

- Dot + text for global state
- Small chips only when the state needs emphasis

Suggested mappings:

- Idle: muted outline
- Thinking/streaming: primary
- Awaiting user answer: warning
- Success/completed: success
- Error: error

Do not use continuous pulse animations for all active states. Reserve motion for short-lived transitions or streaming feedback.

## Interaction States

### Loading

First open before local model response:

- Show header and composer immediately
- Summary strip says `Connecting to local Ollama`
- Transcript shows one neutral system row explaining that requests stay local
- If connection takes longer than 800ms, show an inline spinner and `This can take a moment when Ollama starts a model`

### Empty

When no messages exist:

- Show one onboarding card in transcript
- Keep it short:
  - one sentence explaining page assistance
  - one sentence confirming local-only behavior
  - 2 example prompt chips max

Do not fill the empty state with marketing copy.

### Running / Streaming

- Append assistant/tool rows progressively if streaming is available
- Keep the latest row pinned into view unless the user manually scrolls up
- If the user scrolls away, show a small `Jump to latest` affordance above the composer

### Requires User Input

- Question row appears in transcript
- Summary strip switches to warning tone and says `Needs your answer`
- Composer is enabled and focused
- Do not allow collapse by accidental outside click in this state

### Error

Error treatment should answer three questions:

1. What failed?
2. Is the page still safe to use?
3. What can the user do next?

Error row content pattern:

- Short title
- One-line cause if known
- Action row with `Retry`, `Edit prompt`, or `Dismiss`

For connection errors, explicitly mention `localhost` or the configured loopback address.

## Motion Guidance

Motion should clarify state changes, not decorate the UI.

Timing:

- Sheet expand/collapse: 220ms
- State change fade: 140ms
- New message reveal: 160ms
- Error shake: avoid

Easing:

- Standard: `cubic-bezier(0.2, 0, 0, 1)`
- Exit: `cubic-bezier(0.4, 0, 1, 1)`

Patterns:

- Expand sheet: translate from 12px below with fade
- New message: fade + 4px upward settle
- Streaming cursor: subtle opacity blink only

Accessibility:

- Respect `prefers-reduced-motion: reduce`
- In reduced motion mode, remove translation and blinking; keep opacity changes under 100ms or remove them entirely

## Accessibility And Readability

### Contrast

- Body text: minimum 4.5:1
- Large text and active controls: minimum 3:1
- Do not rely on color alone for error/success state; pair with icon or label

### Focus Order

Expanded sheet tab order:

1. Collapse button
2. Stop/Close button
3. Settings button, if present
4. Transcript jump control, if present
5. Composer textarea
6. Send button
7. Retry/dismiss actions inside the latest visible message

Rules:

- Do not trap focus in the sheet during standard use
- If a future settings modal is added, only that modal should trap focus

### Semantics

- Sheet root: `role="region"` with `aria-label="WAUI Agent"`
- Status strip: `aria-live="polite"`
- Transcript: use list semantics if rendered as discrete messages
- Error messages: `role="status"` unless they block action, then `role="alert"`

### Hit Targets

- Minimum target size: 40x40px
- Mobile preferred target size: 44x44px

## Implementation Guidance And Constraints

### DOM Isolation

- Mount into one fixed root appended to `document.body`
- Prefix all classes and CSS variables with `waui-`
- Use a local reset on the root, not a global reset
- Explicitly set `font`, `color`, and `box-sizing` within the root to reduce host-page leakage

### CSS Strategy

Recommended structure:

1. Tokens block on root
2. Primitives: button, icon button, chip, sheet, field
3. Layout rules: rail, sheet, transcript, composer
4. State classes: `is-expanded`, `is-running`, `is-error`, `is-waiting`

Avoid:

- Complex nested selectors
- Heavy backdrop blur as a requirement
- Gradient borders, animated glows, or bespoke one-off card styles

### Component Reuse

Create only the following primitives in v1:

- `Sheet`
- `Button`
- `IconButton`
- `Chip`
- `MessageRow`
- `Composer`

Do not introduce new component families unless a clear second use case exists.

### Local-Only Trust Cues

Required:

- Explicit text somewhere in the expanded sheet that the session is local
- No hidden fallback to hosted inference
- No asset, docs, or telemetry references that depend on China-linked infrastructure

### Elegance vs Complexity

Prefer:

- Solid tonal surfaces over blur-heavy translucency
- Fixed, named states over many animated micro-states
- Clear action labels over icon-only controls

Avoid:

- Drag-to-resize in v1
- Detached floating toasts for core assistant events
- Multi-column transcript layouts

## Unresolved Decisions Requiring Product Input

1. Should the local model name be visible in the main header at all times, or only inside settings?
2. Should the sheet remember its last collapsed/expanded state per site?
3. Should first-run usage include a persistent privacy note, or is the local-connection strip sufficient?
4. Should `Stop` immediately cancel the current inference only, or also clear any queued page actions?
5. Should transcript history survive page reloads for the same URL, or remain session-only?

## Initial Build Recommendation

For the first implementation, build only:

1. Collapsed rail
2. Expanded bottom sheet
3. Header with collapse and stop/close
4. Connection summary strip
5. Transcript with 4 message types
6. Textarea composer with send/stop behavior
7. Loading, empty, running, question, and error states

That is enough to establish a clean, Material 3-inspired foundation without drifting into a full redesign or introducing avoidable complexity.
