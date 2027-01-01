/**
 * 다듬은 글에서 원래 글과 달라진 낱말에 색을 칠합니다. (학생 화면과 학부모 리포트가 함께 씀)
 * 돌려주는 값: { html: 안전하게 바꾼 글, note: 아래에 붙일 설명 }
 */
function markChanges(before, after) {
    const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const words = s => String(s || '').trim().split(/\s+/).filter(Boolean);
    const a = words(before), b = words(after);
    // len[i][j]: a[i]부터, b[j]부터 끝까지 순서대로 겹치는 낱말의 수
    const len = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
            len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
    const same = new Set();
    for (let i = 0, j = 0; i < a.length && j < b.length;) {
        if (a[i] === b[j]) { same.add(j); i++; j++; }
        else if (len[i + 1][j] >= len[i][j + 1]) i++;
        else j++;
    }
    let n = -1;
    const html = String(after || '').trim().split(/(\s+)/).map(t => {
        if (!t.trim()) return esc(t);
        n++;
        return same.has(n) ? esc(t) : `<mark>${esc(t)}</mark>`;
    }).join('').replace(/<\/mark>( +)<mark>/g, '$1');
    const note = same.size < b.length ? '색칠한 곳이 내가 쓴 글과 달라진 곳이에요.'
        : a.length > b.length ? '없어도 되는 낱말만 뺐어요.' : '고친 곳이 없어요. 쓴 글 그대로예요.';
    return { html, note };
}
