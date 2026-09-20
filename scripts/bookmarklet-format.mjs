export function createStandaloneBookmarklet(bundle) {
    // The URL completion value is always undefined, so execution never replaces the document.
    return `javascript:${encodeURIComponent(`void(()=>{${bundle}\n})()` )}`
}
export function createLoaderBookmarklet(host = 'http://127.0.0.1:4173') {
    const url = new URL('/build/waui-agent.js', host).href
    return `javascript:${encodeURIComponent(`void(()=>{const s=document.createElement('script');s.src=${JSON.stringify(url)}+'?t='+Date.now();s.onerror=()=>alert('Waui Agent 로더 실패: npm start 서버와 사이트 CSP를 확인하세요. 독립형 북마클릿 또는 확장을 사용할 수 있습니다.');document.documentElement.appendChild(s)})()` )}`
}
export function createBookmarksHtml(bookmarklet) {
    const href = bookmarklet.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
    return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Waui Agent bookmarks</TITLE>\n<H1>Waui Agent</H1>\n<DL><p>\n<DT><A HREF="${href}">Waui Agent</A>\n</DL><p>\n`
}

