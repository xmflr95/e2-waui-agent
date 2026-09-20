> 초기 버전 기록: 이 문서는 2026-04 구현을 설명합니다. 2026-09-10의 현재 설치·실행·검증은 [README](../README.md)와 [새 설계 보고서](simple-agent-design-and-verification.md)를 기준으로 합니다.

# 로컬 개발 가이드

## 한국어 버전

### 1. Ollama 실행

첫 번째 마일스톤은 페이지에서 Ollama를 직접 호출합니다.
따라서 로컬 서버가 브라우저 요청을 받아들일 수 있어야 합니다.

예시:

```bash
OLLAMA_HOST=0.0.0.0:11434 OLLAMA_ORIGINS=* ollama serve
```

브라우저가 루프백 주소에서 더 안정적으로 동작한다면 아래 주소로 연결해도 됩니다.

- `http://127.0.0.1:11434`
- `http://localhost:11434`

### 2. 로컬 모델 준비

예시:

```bash
ollama pull qwen3:8b
```

이미 다른 로컬 모델을 사용 중이라면 북마클릿 생성 시 그 모델명을 넘기면 됩니다.

### 3. 로컬 파일 서버 실행

```bash
cd /Users/hanchanghui/Documents/ai/page-agent/waui-agent
npm run dev
```

기본 로컬 주소:

```text
http://127.0.0.1:4173
```

### 4. 북마클릿 생성

기본 모델:

```bash
npm run bookmarklet
```

모델 지정:

```bash
npm run bookmarklet -- --model llama3.1:8b
```

Ollama 주소 지정:

```bash
npm run bookmarklet -- --ollamaBaseUrl http://127.0.0.1:11434
```

### 5. 출력된 문자열을 북마크로 저장

대상 페이지를 연 뒤 북마크를 클릭하면 페이지 하단에 채팅 시트가 나타나야 합니다.

### 6. 로컬 예제 페이지로 테스트

프로젝트에는 명확한 클릭/입력 대상이 있는 로컬 테스트 페이지가 들어 있습니다.

```text
http://127.0.0.1:4173/examples/demo-page.html
```

예시 프롬프트:

- `Click the search button.`
- `Type banana into the search field.`
- `Click the sign in button.`

### 브라우저 동작 관련 메모

런처와 스타일시트는 루프백 주소에서 제공됩니다.
현대 브라우저는 보통 localhost와 loopback origin을 로컬 개발에 충분히 신뢰할 수 있는 대상으로 취급하기 때문에,
현재 설계는 별도 HTTPS 개발 서버 없이 시작합니다.

만약 특정 브라우저나 대상 사이트에서 이 흐름이 실제로 막힌다면,
정확한 실패 원인을 문서화한 뒤 로컬 HTTPS 서버나 프록시 브리지 도입 승인을 요청하는 방식으로 진행합니다.

---

# Local Development

## 1. Start Ollama

The first milestone talks directly from the page to Ollama, so the local server must accept browser requests.

Example:

```bash
OLLAMA_HOST=0.0.0.0:11434 OLLAMA_ORIGINS=* ollama serve
```

If your browser behaves better with loopback addressing, you can still connect through:

- `http://127.0.0.1:11434`
- `http://localhost:11434`

## 2. Pull or choose a local model

Example:

```bash
ollama pull qwen3:8b
```

If you already use a different local model, pass its name when generating the bookmarklet.

## 3. Start the local file server

```bash
cd /Users/hanchanghui/Documents/ai/page-agent/waui-agent
npm run dev
```

The default local origin is:

```text
http://127.0.0.1:4173
```

## 4. Generate the bookmarklet

Default model:

```bash
npm run bookmarklet
```

Custom model:

```bash
npm run bookmarklet -- --model llama3.1:8b
```

Custom Ollama base URL:

```bash
npm run bookmarklet -- --ollamaBaseUrl http://127.0.0.1:11434
```

## 5. Save the printed text as a bookmark

Open a page, click the bookmark, and the bottom chat sheet should appear.

## 6. Test against the local fixture page

The project includes a local page with obvious targets:

```text
http://127.0.0.1:4173/examples/demo-page.html
```

Try prompts such as:

- `Click the search button.`
- `Type banana into the search field.`
- `Click the sign in button.`

## Notes about browser behavior

The launcher and stylesheet are served from loopback. Modern browsers usually treat localhost and loopback origins as trustworthy enough for local development, which is why this design starts without a custom HTTPS server.

If a target browser blocks this flow in practice, we will document the exact failure and request approval before adding a local HTTPS server or proxy bridge.
