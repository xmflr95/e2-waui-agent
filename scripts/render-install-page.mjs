const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
const dataUrl = (type, value) => `data:${type};charset=utf-8,${encodeURIComponent(String(value ?? ''))}`

/** Render a self-contained install snapshot; user-provided strings never enter executable script. */
export function renderInstallPage({ bookmarklet, bookmarksHtml, metadata = {}, loaderBookmarklet } = {}) {
    if (typeof bookmarklet !== 'string' || !bookmarklet.startsWith('javascript:')) throw new TypeError('A javascript: bookmarklet is required')
    if (loaderBookmarklet && !loaderBookmarklet.startsWith('javascript:')) throw new TypeError('Invalid loader bookmarklet')
    const size = Number(metadata.bookmarkletBytes)
    const kilobytes = Number.isFinite(size) && size >= 0 ? (size / 1024).toFixed(1) : (Buffer.byteLength(bookmarklet) / 1024).toFixed(1)
    return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WAUI Agent · 북마클릿 설치</title>
<style>
:root{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#203047;background:#edf2f8;font-size:16px;line-height:1.65;color-scheme:light}*{box-sizing:border-box}body{max-width:820px;margin:0 auto;padding:52px 24px 70px}header{margin-bottom:30px}.eyebrow{font-size:12px;letter-spacing:.14em;font-weight:750;color:#426296}h1{font-size:clamp(30px,6vw,44px);line-height:1.2;letter-spacing:-.04em;margin:10px 0 18px}h2{font-size:20px;margin:0 0 12px}h3{font-size:16px;margin:20px 0 6px}p{margin:8px 0 16px}.lead{font-size:18px;max-width:640px;color:#516079}.card{padding:26px;border:1px solid #d4ddeb;border-radius:18px;background:white;margin:18px 0;box-shadow:0 5px 20px #20304705}.badge{display:inline-block;background:#e6f4ed;color:#24674a;font-size:12px;padding:3px 9px;border-radius:20px;margin-bottom:10px}.actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:20px 0 12px}a{color:#235bbb;text-underline-offset:3px}button,.button{font:inherit;font-weight:650;display:inline-block;border-radius:10px;padding:11px 17px;border:1px solid #b6c8e3;background:#f4f7fc;color:#234a84;cursor:pointer;text-decoration:none}.primary{background:#254fb5;color:white;border-color:#254fb5;box-shadow:0 4px 10px #254fb522}button:hover,.button:hover{filter:brightness(.96)}:focus-visible{outline:3px solid #749fea;outline-offset:4px}ol{padding-left:24px;margin:12px 0}li{padding-left:3px;margin:8px 0}.muted,small{color:#64738b;font-size:13px}.metadata{display:flex;flex-wrap:wrap;gap:6px 18px;padding-top:16px;border-top:1px solid #e5eaf2;overflow-wrap:anywhere}details{margin-top:16px}summary{cursor:pointer;color:#365882;font-weight:600}textarea{width:100%;min-height:140px;max-height:260px;resize:vertical;font:12px/1.5 ui-monospace,monospace;word-break:break-all;border:1px solid #b9c8dd;border-radius:8px;padding:12px;margin-top:12px;color:#283b55;background:#f8faff}#copy-status{min-height:1.7em;font-size:14px;color:#315d4a}.note{border-left:3px solid #8ba8d5;padding-left:14px}code{font:13px ui-monospace,monospace;background:#edf2f8;padding:2px 5px;border-radius:4px}footer{padding-top:12px;font-size:13px;color:#64738b}@media(max-width:500px){body{padding:28px 16px 40px}.card{padding:20px}.actions>*{width:100%;text-align:center}}
</style></head><body>
<header><div class="eyebrow">WAUI AGENT</div><h1>페이지에서 바로 시작하세요.</h1><p class="lead">북마크 하나로 여는 웹 자동화 도우미. 이 설치 파일에는 실행 코드와 스타일이 모두 들어 있습니다.</p></header>
<main><section class="card" aria-labelledby="install-title"><span class="badge">독립형 북마클릿</span><h2 id="install-title">북마크바에 추가</h2><ol><li>브라우저의 북마크바를 표시하세요.</li><li>아래 <strong>WAUI Agent 열기</strong> 버튼을 북마크바로 끌어 놓으세요.</li><li>작업할 웹페이지를 연 다음, 저장한 북마크를 누르세요.</li></ol>
<div class="actions"><a id="bookmarklet" class="button primary" draggable="true" href="${escapeHtml(bookmarklet)}">WAUI Agent 열기</a><button id="copy-bookmarklet" type="button">북마클릿 복사</button></div><p id="copy-status" role="status" aria-live="polite">끌어 놓기가 어려우면 복사하거나 북마크 파일을 가져오세요.</p>
<div class="actions"><a id="download-bookmarks" download="waui-agent-bookmarks.html" href="${escapeHtml(dataUrl('text/html', bookmarksHtml))}">북마크 가져오기 파일 다운로드</a><a download="waui-agent-bookmarklet.txt" href="${escapeHtml(dataUrl('text/plain', bookmarklet))}">URL 텍스트 다운로드</a></div><p class="muted">북마크 관리자에서 다운로드한 HTML 파일을 가져오세요. 모바일에서는 북마크를 만든 뒤 URL을 복사한 내용으로 교체할 수 있습니다. 브라우저에 따라 긴 북마크 URL 저장이 제한될 수 있습니다.</p>
<details id="source-details"><summary>전체 북마클릿 URL 보기</summary><label class="muted" for="bookmarklet-source">복사용 URL (전체 내용)</label><textarea id="bookmarklet-source" readonly spellcheck="false" autocomplete="off">${escapeHtml(bookmarklet)}</textarea></details>
<p class="metadata muted"><span>버전 ${escapeHtml(metadata.version || '개발 버전')}</span><span>빌드 ${escapeHtml(metadata.buildId || '알 수 없음')}</span><span>${escapeHtml(metadata.builtAt || '')}</span><span>${kilobytes} KB</span></p></section>
<section class="card"><h2>실행 전에 알아둘 점</h2><h3>에이전트 코드에는 서버가 필요 없습니다</h3><p>이 HTML 파일은 인터넷 연결 없이 열어 설치·복사·다운로드할 수 있습니다. 저장한 북마클릿도 별도 설치 서버에서 코드나 스타일을 가져오지 않습니다.</p><h3>모델 연결은 따로 준비하세요</h3><p>패널 설정에서 Ollama, 사용자 지정 API 또는 CLI 중계 서버를 선택하세요. Ollama는 로컬 모델 서버, API는 해당 API 서버, CLI는 중계 서버가 실행 중이어야 합니다. API 이용료와 네트워크 연결은 선택한 제공자에 따릅니다.</p><p class="note">사이트의 보안 정책(CSP)이나 연결 정책(CORS)으로 실행이 제한될 수 있습니다. 북마클릿은 페이지를 이동하면 사라집니다. 여러 페이지에서 이어서 실행하려면 확장 프로그램을 사용하세요.</p></section>
<section class="card"><h2>새 버전으로 갱신하기</h2><p>이 파일과 저장한 북마크는 생성 시점의 스냅샷입니다. <code>npm run build</code> 또는 <code>npm start</code>로 설치 페이지를 최신화한 뒤, 새 파일을 다시 여세요.</p><p><strong>기존 북마크는 자동으로 바뀌지 않습니다.</strong> 버튼을 다시 끌어 등록하거나 기존 북마크의 URL을 새 내용으로 교체하세요.</p>
${loaderBookmarklet ? `<details><summary>개발용 서버 로더 (선택)</summary><p>이 방식은 실행할 때 서버에서 최신 코드를 불러옵니다. 로더가 가리키는 서버가 계속 실행 중이어야 하며 오프라인 독립형 방식이 아닙니다.</p><a class="button" draggable="true" href="${escapeHtml(loaderBookmarklet)}">WAUI 개발용 로더</a></details>` : ''}
</section></main><footer>설치 파일에 API 키나 토큰을 넣지 마세요. 연결 정보는 에이전트 패널의 설정에서 입력합니다.</footer>
<script>
(() => {
 const button = document.getElementById('copy-bookmarklet');
 const source = document.getElementById('bookmarklet-source');
 const details = document.getElementById('source-details');
 const status = document.getElementById('copy-status');
 button.addEventListener('click', async () => {
  const value = document.getElementById('bookmarklet').getAttribute('href');
  button.disabled = true;
  try {
   if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('fallback');
   await navigator.clipboard.writeText(value);
   status.textContent = '전체 북마클릿 URL을 복사했습니다. 북마크의 URL에 붙여 넣으세요.';
  } catch {
   const wasOpen = details.open;
   details.open = true;
   source.value = value;
   source.focus(); source.select(); source.setSelectionRange(0, value.length);
   let copied = false;
   try { copied = document.execCommand('copy'); } catch {}
   if (copied) {
    status.textContent = '전체 북마클릿 URL을 복사했습니다. 북마크의 URL에 붙여 넣으세요.';
    details.open = wasOpen; button.focus();
   } else status.textContent = '자동 복사를 사용할 수 없습니다. 선택된 전체 URL을 Ctrl+C 또는 ⌘C로 복사하세요.';
  } finally { button.disabled = false; }
 });
})();
</script></body></html>`
}
