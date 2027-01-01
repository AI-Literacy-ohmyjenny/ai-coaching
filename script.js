/**
 * AI 문해력 논술 코칭 - 학생 화면 로직
 *
 * - 책 목록(제목+질문)은 서버(/api/books)에서 받아옵니다.
 * - 질문은 아이의 글 단계에 맞춰 서버가 골라 줍니다. 단계 번호는 아이 화면에 보여 주지 않습니다.
 * - PoC: 테스트 회원 번호(학생1~학생9)를 골라 글을 냅니다. 이 번호로 서버에서 내 결과를 다시 받아 옵니다.
 * - 제출 직후에는 AI의 잘한 점·고칠 점·질문만 보여 주고, 점수와 AI 수정본은 보여 주지 않습니다.
 * - 글을 내면 AI 선생님의 피드백과 다듬은 글이 바로 나옵니다.
 * - 선생님이 나중에 고쳐 보내면 그 글로 바뀌고, 앱 안 알림이 뜹니다.
 * - 별명, 연속 일수, 쓴 글 수, 번호는 이 기기(localStorage)에만 저장합니다.
 * - API_BASE는 index.html의 인라인 스크립트에서 window.API_BASE로 주입됩니다.
 */

// ---------------------------------------------------------------
// 저장소 도우미 (사생활 보호 모드 등에서 저장이 막혀도 앱이 멈추지 않게)
// ---------------------------------------------------------------
function lsGet(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
function lsSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 무시 */ } }
function lsDel(key) { try { localStorage.removeItem(key); } catch (e) { /* 무시 */ } }
function ssGet(key) { try { return JSON.parse(sessionStorage.getItem(key)); } catch (e) { return null; } }
function ssSet(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 무시 */ } }

const KEY_NICK = 'lc_nick';
const KEY_STATS = 'lc_stats';
const KEY_RESULTS = 'myEssayResults'; // 예전 버전에서 쓰던 탭 저장소 (지우기만 함)
const KEY_CODE = 'lc_student_code';
const KEY_SEEN = 'lc_seen_feedback';         // 학생이 열어 본 피드백
const KEY_NOTIFIED = 'lc_notified_feedback';  // 이미 알림을 띄운 피드백 (같은 알림을 되풀이하지 않기)
const STUDENT_CODES = ['학생1', '학생2', '학생3', '학생4', '학생5', '학생6', '학생7', '학생8', '학생9'];
const POLL_MS = 15000;
const KEY_DRAFT = 'lc_draft'; // 책을 읽으러 간 사이 쓰던 글 (이 탭에서만 잠깐 보관)
// 화면에서 읽을 수 있는 책 (책 번호: 읽기 페이지). 여기 있는 책에만 '책 읽으러 가기' 버튼과 '여기서 읽을 수 있어요' 표시가 보입니다.
const READING_PAGES = { 23: '/heungbu.html' };

// ---------------------------------------------------------------
// 화면 구성 데이터
// ---------------------------------------------------------------
const ADJECTIVES = ['용감한', '호기심 많은', '차분한', '씩씩한', '따뜻한', '반짝이는'];
const ANIMALS = ['호랑이', '여우', '고래', '부엉이', '거북이', '다람쥐'];
const ANIMAL_COLORS = { '호랑이': '#F6C877', '여우': '#FFB596', '고래': '#B9BCF8', '부엉이': '#A5E0C5', '거북이': '#8FD3B6', '다람쥐': '#F3D9A4' };
const DEFAULT_NAME = '글쓰기 친구';

const CHAPTERS = {
    1: { name: '세상의 시작', icon: 'i-sunrise', cls: 'k1', color: '#FF8B5E' },
    2: { name: '영웅 이야기', icon: 'i-bolt', cls: 'k2', color: '#8E92F2' },
    3: { name: '사랑과 가족', icon: 'i-heart', cls: 'k3', color: '#67C9A0' },
    4: { name: '웃음 속 풍자', icon: 'i-smile', cls: 'k4', color: '#0C5846' },
    5: { name: '동물과 사물', icon: 'i-leaf', cls: 'k5', color: '#E0A93F' },
};

const LEVELS = [
    { min: 0, title: '이야기 새싹', lv: 1 },
    { min: 3, title: '이야기 탐험가', lv: 2 },
    { min: 10, title: '생각 모험가', lv: 3 },
    { min: 25, title: '글쓰기 달인', lv: 4 },
];

const state = {
    books: [],
    byId: {},
    chapterNo: null,
    currentBook: null,
    help: null,        // 이번 글 도움말 { id, text }
    currentHelp: null, // 지금 글쓰기 화면에 보여 준 도움말
    prevView: 'v-home',
    results: [],
    resultsLoaded: false,
    pollTimer: null,
    noticeTimer: null,
    afterCodePick: null,
    openId: null,
    nickDraft: { adj: ADJECTIVES[0], ani: ANIMALS[0] },
    nickCancelable: false,
};

// ---------------------------------------------------------------
// 공통 유틸
// ---------------------------------------------------------------
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
}

function icon(id, cls) {
    return `<svg class="${cls || 'ico'}" viewBox="0 0 24 24"><use href="#${id}"/></svg>`;
}

function chapterNo(book) {
    const n = parseInt(book.chapter, 10);
    return CHAPTERS[n] ? n : 1;
}

function mascot(size, face) {
    const eye = '#0C5846';
    return `<svg width="${size}" height="${size}" viewBox="0 0 30 30" aria-hidden="true">
        <circle cx="15" cy="15" r="11" fill="#fff"/>
        <circle cx="11.2" cy="13.5" r="1.6" fill="${eye}"/><circle cx="18.8" cy="13.5" r="1.6" fill="${eye}"/>
        <path d="M10.5 18c1.3 2 2.6 2.8 4.5 2.8s3.2-.8 4.5-2.8" fill="none" stroke="${eye}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M15 3.5c1.6 1.6 2.2 3 2 4.4-1.7-.4-2.7-1.4-2-4.4z" fill="#67C9A0"/>
    </svg>`;
}

function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function dayDiff(a, b) {
    return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}

// ---------------------------------------------------------------
// 별명 / 기록 (이 기기에만 저장)
// ---------------------------------------------------------------
function getNick() {
    const n = lsGet(KEY_NICK);
    if (!n || typeof n !== 'object') return null;
    if (n.skip) return { name: DEFAULT_NAME, adj: null, animal: null, skip: true };
    if (ADJECTIVES.includes(n.adj) && ANIMALS.includes(n.ani)) return { name: n.adj + ' ' + n.ani, adj: n.adj, animal: n.ani, skip: false };
    return null;
}

function getStats() {
    const s = lsGet(KEY_STATS) || {};
    const count = Number.isFinite(s.count) ? s.count : 0;
    const last = typeof s.last === 'string' ? s.last : '';
    let streak = Number.isFinite(s.streak) ? s.streak : 0;
    // 어제 또는 오늘 쓴 경우에만 연속으로 인정
    if (!last || dayDiff(last, todayStr()) > 1) streak = 0;
    return { count, last, streak };
}

function levelOf(count) {
    let cur = LEVELS[0];
    LEVELS.forEach(l => { if (count >= l.min) cur = l; });
    return cur;
}

function recordWritten() {
    const raw = lsGet(KEY_STATS) || {};
    const today = todayStr();
    const count = (Number.isFinite(raw.count) ? raw.count : 0) + 1;
    let streak = Number.isFinite(raw.streak) ? raw.streak : 0;
    if (raw.last === today) {
        streak = Math.max(streak, 1);
    } else if (raw.last && dayDiff(raw.last, today) === 1) {
        streak += 1;
    } else {
        streak = 1;
    }
    lsSet(KEY_STATS, { count, last: today, streak });
    return { count, streak };
}

function renderProfile() {
    const nick = getNick();
    const stats = getStats();
    const lv = levelOf(stats.count);
    const name = nick ? nick.name : DEFAULT_NAME;
    const bg = nick && nick.animal ? ANIMAL_COLORS[nick.animal] : '#F6C877';

    const avatarSet = (id, size) => {
        const el = document.getElementById(id);
        if (el) { el.style.background = bg; el.innerHTML = mascot(size); }
    };
    avatarSet('heroAvatar', 30);
    avatarSet('meAvatar', 52);

    document.getElementById('heroName').textContent = name;
    document.getElementById('heroTitle').textContent = lv.title + ' · Lv.' + lv.lv;
    document.getElementById('meName').textContent = name;
    document.getElementById('meTitle').textContent = lv.title + ' · Lv.' + lv.lv;
    document.getElementById('meStreak').textContent = stats.streak;
    document.getElementById('meCount').textContent = stats.count;

    const badges = [];
    if (stats.streak >= 1) badges.push(`<span class="badge">${icon('i-flame', '')}${stats.streak}일 연속</span>`);
    if (stats.count >= 1) badges.push(`<span class="badge">${icon('i-medal', '')}글 ${stats.count}편</span>`);
    if (!badges.length) badges.push(`<span class="badge">${icon('i-sparkle', '')}첫 글을 기다려요</span>`);
    const code = getCode();
    if (code) badges.unshift(`<span class="badge code">${icon('i-user', '')}${escapeHtml(code)}</span>`);
    document.getElementById('heroBadges').innerHTML = badges.join('');
    const meCode = document.getElementById('meCode');
    if (meCode) meCode.textContent = code ? `테스트 회원 ${code}` : '테스트 회원 번호를 아직 고르지 않았어요';
    const writeAs = document.getElementById('writeAs');
    if (writeAs) writeAs.innerHTML = code
        ? `<b>${escapeHtml(code)}</b>(으)로 제출해요 · <button class="inline" onclick="openCode(true)">바꾸기</button>`
        : `<button class="inline" onclick="openCode(true)">테스트 회원 번호 고르기</button>`;
}

// ---------------------------------------------------------------
// 테스트 회원 번호 (PoC)
// ---------------------------------------------------------------
function getCode() {
    const c = lsGet(KEY_CODE);
    return STUDENT_CODES.includes(c) ? c : null;
}

function openCode(cancelable, after) {
    state.afterCodePick = after || null;
    const cur = getCode();
    document.getElementById('codeOpts').innerHTML = STUDENT_CODES.map(c =>
        `<button class="codebtn${c === cur ? ' on' : ''}" onclick="pickCode('${c}')">${escapeHtml(c)}</button>`).join('');
    document.getElementById('codeSkip').style.display = cancelable ? 'block' : 'none';
    document.getElementById('codeOverlay').classList.add('show');
}

function closeCode() { document.getElementById('codeOverlay').classList.remove('show'); }

function pickCode(code) {
    const changed = getCode() !== code;
    lsSet(KEY_CODE, code);
    if (changed) { ssSet(KEY_DRAFT, null); lsDel(KEY_SEEN); lsDel(KEY_NOTIFIED); state.results = []; state.resultsLoaded = false; }
    closeCode();
    renderProfile();
    if (changed) loadBooks().then(refreshQuestion);
    startPolling();
    const after = state.afterCodePick;
    state.afterCodePick = null;
    if (after) after();
}

// ----- 별명 정하기 화면 -----
function renderNickPicker() {
    const mk = (list, key) => list.map(v =>
        `<button class="opt${state.nickDraft[key] === v ? ' on' : ''}" data-key="${key}" data-val="${escapeHtml(v)}">${escapeHtml(v)}</button>`
    ).join('');
    document.getElementById('adjOpts').innerHTML = mk(ADJECTIVES, 'adj');
    document.getElementById('aniOpts').innerHTML = mk(ANIMALS, 'ani');
    document.getElementById('nickPreview').textContent = state.nickDraft.adj + ' ' + state.nickDraft.ani;
    const av = document.getElementById('nickAvatar');
    av.style.background = ANIMAL_COLORS[state.nickDraft.ani];
    av.innerHTML = mascot(52);
    document.querySelectorAll('#nickOverlay .opt').forEach(btn => {
        btn.onclick = () => {
            state.nickDraft[btn.dataset.key] = btn.dataset.val;
            renderNickPicker();
        };
    });
}

function openNick(cancelable) {
    state.nickCancelable = !!cancelable;
    const cur = getNick();
    if (cur && !cur.skip) state.nickDraft = { adj: cur.adj, ani: cur.animal };
    document.getElementById('skipBtn').textContent = cancelable ? '닫기' : '나중에 할게요';
    renderNickPicker();
    document.getElementById('nickOverlay').classList.add('show');
}

function closeNick() { document.getElementById('nickOverlay').classList.remove('show'); }

function saveNick() {
    lsSet(KEY_NICK, { adj: state.nickDraft.adj, ani: state.nickDraft.ani });
    closeNick();
    renderProfile();
    if (!getCode()) openCode(false);
}

function skipNick() {
    if (!state.nickCancelable) lsSet(KEY_NICK, { skip: true });
    closeNick();
    renderProfile();
    if (!getCode()) openCode(false);
}

function resetNick() {
    if (!confirm('이 기기에 저장된 별명과 기록을 지우고 새로 시작할까요?')) return;
    lsDel(KEY_NICK);
    lsDel(KEY_STATS);
    lsDel(KEY_CODE);
    lsDel(KEY_SEEN);
    lsDel(KEY_NOTIFIED);
    ssSet(KEY_DRAFT, null);
    try { sessionStorage.removeItem(KEY_RESULTS); } catch (e) { /* 무시 */ }
    state.results = [];
    state.resultsLoaded = false;
    renderProfile();
    loadReports();
    show('v-home');
    openNick(false);
}

// ---------------------------------------------------------------
// 화면 전환
// ---------------------------------------------------------------
function show(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === viewId));
    const tabbar = document.getElementById('tabbar');
    const hideTab = ['v-books', 'v-write', 'v-result'].includes(viewId);
    tabbar.classList.toggle('hidden', hideTab);
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.view === viewId));
    if (viewId === 'v-reports') loadReports();
    if (viewId === 'v-me' || viewId === 'v-home') renderProfile();
    if (viewId === 'v-home') loadBooks(); // 글을 낸 뒤에는 다음 질문이 달라질 수 있어요
    window.scrollTo(0, 0);
}

// ---------------------------------------------------------------
// 책 고르기
// ---------------------------------------------------------------
async function loadBooks() {
    const grid = document.getElementById('chapterGrid');
    try {
        const code = getCode();
        const response = await fetch(`${window.API_BASE}/api/books${code ? '?code=' + encodeURIComponent(code) : ''}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('책 목록을 불러오지 못했습니다.');
        const data = await response.json();
        if (code !== getCode()) return; // 기다리는 사이 번호를 바꾼 경우 (새 번호로 다시 불러와요)
        state.books = data.books || [];
        state.help = data.help || null;
        state.byId = {};
        state.books.forEach(b => { state.byId[b.id] = b; });

        const counts = {};
        state.books.forEach(b => { const n = chapterNo(b); counts[n] = (counts[n] || 0) + 1; });
        const html = Object.keys(CHAPTERS).filter(n => counts[n]).map(n => {
            const ch = CHAPTERS[n];
            return `<button class="chip ${ch.cls}" onclick="openChapter(${n})">
                <svg class="i" viewBox="0 0 24 24"><use href="#${ch.icon}"/></svg>${escapeHtml(ch.name)}<small>${counts[n]}권</small></button>`;
        }).join('');
        grid.innerHTML = html + '<div class="chip k6">더 많은 이야기가<br>곧 열려요</div>';
    } catch (e) {
        if (state.books.length) return; // 이미 불러온 목록이 있으면 그대로 써요
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1;padding:30px 0;">책 목록을 불러오지 못했어요.<br>새로고침 해 주세요.</div>';
    }
}

function openChapter(n) {
    state.chapterNo = n;
    const ch = CHAPTERS[n];
    document.getElementById('chapterTitle').textContent = ch.name;
    document.getElementById('bookList').innerHTML = state.books.filter(b => chapterNo(b) === n).map(b =>
        `<button class="bookrow" onclick="openBook(${b.id})">
            <div class="no" style="background:${ch.color}">${b.id}</div>
            <div><b>${escapeHtml(b.title)}</b><span>${escapeHtml(b.question)}</span>${READING_PAGES[b.id] ? '<small class="readable">여기서 읽을 수 있어요</small>' : ''}</div>
        </button>`).join('');
    show('v-books');
}

function openBook(id) {
    const book = state.byId[id];
    if (!book) return;
    state.currentBook = book;
    document.getElementById('writeTitle').textContent = book.title;
    document.getElementById('questionText').textContent = book.question;
    state.currentHelp = state.help;
    document.getElementById('helpBox').hidden = !state.currentHelp;
    document.getElementById('helpText').textContent = state.currentHelp ? state.currentHelp.text : '';
    const draft = ssGet(KEY_DRAFT);
    document.getElementById('textInput').value = draft && draft.id === book.id ? draft.text : '';
    document.getElementById('readBtn').hidden = !READING_PAGES[book.id];
    document.getElementById('result').textContent = '';
    updateCount();
    show('v-write');
}

// 글쓰기 화면에서 번호를 고르면, 아직 쓴 글이 없을 때만 그 번호에 맞는 질문으로 바꿉니다.
function refreshQuestion() {
    const writing = document.getElementById('v-write').classList.contains('active');
    if (writing && state.currentBook && !document.getElementById('textInput').value.trim()) openBook(state.currentBook.id);
}

// 책 읽기 페이지로 이동 (쓰던 글은 돌아왔을 때 다시 보여 줍니다)
function goRead() {
    const book = state.currentBook;
    if (!book || !READING_PAGES[book.id]) return;
    ssSet(KEY_DRAFT, { id: book.id, text: document.getElementById('textInput').value });
    location.href = READING_PAGES[book.id];
}

// 읽기 페이지의 '글 쓰러 가기'(/?book=번호)로 들어오면 그 책의 글쓰기 화면을 엽니다.
function openBookFromUrl() {
    const book = state.byId[new URLSearchParams(location.search).get('book')];
    if (!book) return;
    history.replaceState(null, '', location.pathname);
    openChapter(chapterNo(book));
    openBook(book.id);
}

function backFromWrite() { show(state.chapterNo ? 'v-books' : 'v-home'); }

function updateCount() {
    const len = document.getElementById('textInput').value.length;
    document.getElementById('countText').textContent = len + ' / 1500';
}

// ---------------------------------------------------------------
// 제출
// ---------------------------------------------------------------
async function submitEssay(event) {
    const textInput = document.getElementById('textInput');
    const resultDiv = document.getElementById('result');
    const button = document.getElementById('submitBtn');
    const text = textInput.value.trim();
    const book = state.currentBook;

    resultDiv.style.color = '#D4502B';
    if (!book) { resultDiv.textContent = '읽은 책을 먼저 골라 주세요.'; return; }
    if (text.length < 10) { resultDiv.textContent = '글이 너무 짧아요. 10자 이상 써 주세요.'; return; }
    const code = getCode();
    if (!code) { openCode(true, () => submitEssay(event)); return; }

    button.disabled = true;
    button.textContent = 'AI 선생님이 읽고 있어요...';
    resultDiv.style.color = '#5D6B64';
    resultDiv.textContent = '잠시만 기다려 주세요. 보통 10초쯤 걸려요.';

    try {
        const response = await fetch(`${window.API_BASE}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                text, book_id: Number(book.id), student_code: code,
                question_level: book.question_level, help_id: state.currentHelp ? state.currentHelp.id : null
            })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || '제출 중 오류가 발생했습니다.');

        const result = payload.result;
        if (result) {
            state.results = [result].concat(state.results.filter(r => r.process_id !== result.process_id));
        }
        const progress = recordWritten();
        textInput.value = '';
        ssSet(KEY_DRAFT, null);
        resultDiv.textContent = '';
        renderProfile();
        state.prevView = 'v-home';
        renderResult(result, progress);
        show('v-result');
    } catch (error) {
        resultDiv.style.color = '#D4502B';
        resultDiv.textContent = error.message;
    } finally {
        button.disabled = false;
        button.textContent = '제출하기';
    }
}

// ---------------------------------------------------------------
// 결과 / 리포트
// ---------------------------------------------------------------
function fbCard(cls, iconId, title, text) {
    if (!text) return '';
    return `<div class="fb ${cls}"><h4>${icon(iconId, '')}${escapeHtml(title)}</h4>${escapeHtml(text)}</div>`;
}

/** 다듬은 글 카드: 아이가 쓴 글과 달라진 곳에 색을 칠해요 */
function revisedCard(title, revised, answer) {
    if (!revised) return '';
    const m = markChanges(answer, revised);
    return `<div class="fb p"><h4>${icon('i-sparkle', '')}${escapeHtml(title)}</h4>${m.html}<small>${m.note}</small></div>`;
}

function fmtWhen(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderResult(r, progress) {
    const body = document.getElementById('resultBody');
    if (!r) { body.innerHTML = '<div class="empty">결과를 불러올 수 없어요.</div>'; return; }
    document.getElementById('resultTitle').textContent = r.book_title || '내 글 리포트';
    state.openId = r.process_id;
    body.dataset.status = r.status;
    const ai = r.ai || {};
    const sec = ai.sections || {};
    let html = '';
    if (progress) {
        const lv = levelOf(progress.count);
        html += `<div class="banner">${icon('i-flame', '')}오늘도 글을 썼어요! ${progress.streak}일 연속 · ${escapeHtml(lv.title)} Lv.${lv.lv}</div>`;
    }
    if (r.status === 'completed' && r.teacher) {
        const t = r.teacher;
        html += `<div class="status done">${icon('i-mail', '')}<div><b>선생님 피드백이 도착했어요</b><span>${escapeHtml(fmtWhen(t.approved_at))}</span></div></div>`;
        html += fbCard('g', 'i-pen', '선생님의 첨삭 피드백', t.feedback);
        html += revisedCard('선생님과 함께 다듬은 글', t.revised_text, r.student_answer);
        html += fbCard('o', 'i-star', '수업 시간 한마디', t.lesson_feedback);
    } else {
        html += `<div class="status done">${icon('i-sparkle', '')}<div><b>AI 선생님 피드백이 나왔어요</b><span>먼저 피드백을 읽고, 내 글에서 고칠 곳을 찾아보세요.</span></div></div>`;
        html += fbCard('g', 'i-star', 'AI 선생님: 잘한 점', sec.praise);
        html += fbCard('o', 'i-pen', 'AI 선생님: 이렇게 고쳐 보면 좋아요', sec.improve);
        html += fbCard('p', 'i-bulb', 'AI 선생님: 생각을 넓히는 질문', sec.question);
        if (!sec.praise && !sec.improve && !sec.question) html += fbCard('g', 'i-star', 'AI 선생님의 피드백', ai.feedback);
        html += revisedCard('AI 선생님이 다듬은 글', ai.revised_text, r.student_answer);
    }
    html += fbCard('o', 'i-lock', '개인정보 알림', ai.privacy_note);
    html += fbCard('n', 'i-doc', '내가 쓴 글', r.student_answer);
    html += `<button class="btn" onclick="show('v-home')">다른 책 쓰기</button>`;
    body.innerHTML = html;
}

function backFromResult() { show(state.prevView || 'v-home'); }

// ---------------------------------------------------------------
// 내 결과 받아 오기 · 선생님 피드백 도착 알림
// ---------------------------------------------------------------
function seenList() { const s = lsGet(KEY_SEEN); return Array.isArray(s) ? s : []; }
function markSeen(id) {
    const s = seenList();
    if (!s.includes(id)) { s.push(id); lsSet(KEY_SEEN, s.slice(-200)); }
    updateTabDot();
}
function unseenArrived() {
    const s = seenList();
    return state.results.filter(r => r.status === 'completed' && !s.includes(r.process_id));
}
function updateTabDot() {
    const tab = document.querySelector('.tab[data-view="v-reports"]');
    if (tab) tab.classList.toggle('dot', unseenArrived().length > 0);
}

async function fetchResults() {
    const code = getCode();
    if (!code) return false;
    try {
        const resp = await fetch(`${window.API_BASE}/api/my-results?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
        if (!resp.ok) return false;
        const data = await resp.json();
        if (data.code !== getCode()) return false; // 기다리는 사이 번호를 바꾼 경우
        state.results = data.results || [];
        state.resultsLoaded = true;
        updateTabDot();
        return true;
    } catch (e) {
        return false;
    }
}

async function pollOnce() {
    if (document.hidden) return;
    const ok = await fetchResults();
    if (!ok) return;
    // 아직 알림을 띄우지 않은 새 피드백만 알려요 (한 피드백에 알림은 한 번)
    const notified = lsGet(KEY_NOTIFIED);
    const done = Array.isArray(notified) ? notified : [];
    const fresh = unseenArrived().filter(r => !done.includes(r.process_id));
    if (fresh.length) {
        lsSet(KEY_NOTIFIED, done.concat(fresh.map(r => r.process_id)).slice(-200));
        showNotice(fresh);
    }
    if (document.getElementById('v-reports').classList.contains('active')) renderReports();
    // 지금 보고 있는 글에 피드백이 도착했으면 화면을 바로 바꿔요
    if (state.openId && document.getElementById('v-result').classList.contains('active')) {
        const r = state.results.find(x => x.process_id === state.openId);
        if (r && r.status === 'completed' && document.getElementById('resultBody').dataset.status !== 'completed') {
            markSeen(r.process_id);
            renderResult(r, null);
        }
    }
}

function startPolling() {
    clearInterval(state.pollTimer);
    if (!getCode()) return;
    pollOnce();
    state.pollTimer = setInterval(pollOnce, POLL_MS);
}

function showNotice(items) {
    const box = document.getElementById('notice');
    const first = items[0];
    const text = items.length > 1
        ? `선생님 피드백 ${items.length}개가 도착했어요! 눌러서 확인해 보세요.`
        : `선생님 피드백이 도착했어요! 「${first.book_title || '내 글'}」 글을 확인해 보세요.`;
    if (box.dataset.text === text && box.classList.contains('show')) return;
    box.dataset.text = text;
    box.querySelector('.ntext').textContent = text;
    box.onclick = () => {
        hideNotice();
        if (items.length > 1) { show('v-reports'); return; }
        openResultById(first.process_id);
    };
    box.classList.add('show');
    clearTimeout(state.noticeTimer);
    state.noticeTimer = setTimeout(hideNotice, 9000);
}

function hideNotice() { document.getElementById('notice').classList.remove('show'); }

function openResultById(id) {
    const r = state.results.find(x => x.process_id === id);
    if (!r) return;
    if (r.status === 'completed') markSeen(id);
    state.prevView = 'v-reports';
    renderResult(r, null);
    show('v-result');
}

async function loadReports() {
    const list = document.getElementById('reportsList');
    const code = getCode();
    if (!code) {
        list.innerHTML = `<div class="empty">테스트 회원 번호를 고르면<br>내가 낸 글과 피드백을 볼 수 있어요.
            <button class="btn" style="margin-top:16px" onclick="openCode(true, loadReports)">번호 고르기</button></div>`;
        return;
    }
    if (!state.resultsLoaded) list.innerHTML = '<div class="empty">불러오는 중...</div>';
    await fetchResults();
    renderReports();
}

function renderReports() {
    const list = document.getElementById('reportsList');
    const code = getCode();
    document.getElementById('reportsLead').textContent = code ? `${code}(으)로 낸 글이에요. 어느 기기에서든 같은 번호로 볼 수 있어요.` : '';
    const items = state.results;
    if (!items.length) {
        list.innerHTML = `<div class="empty">${icon('i-mail', 'ico').replace('class="ico"', 'class="ico" style="width:42px;height:42px;stroke:#B7C4BD"')}
            아직 제출한 글이 없어요.<br>글을 쓰고 제출하면 여기에 피드백이 모여요.</div>`;
        return;
    }
    const seen = seenList();
    list.innerHTML = items.map(r => {
        const done = r.status === 'completed';
        const isNew = done && !seen.includes(r.process_id);
        const chip = done
            ? `<span class="st done">${isNew ? '새 피드백 도착' : '선생님 피드백 도착'}</span>`
            : '<span class="st done">AI 선생님 피드백</span>';
        return `<button class="rcard${isNew ? ' new' : ''}" onclick="openResultById('${r.process_id}')">
            <div class="meta"><span>${escapeHtml(fmtWhen(r.submitted_at))}</span>${chip}</div>
            <b>${escapeHtml(r.book_title || '내 글')}</b>
            <div class="pv">${escapeHtml(r.student_answer || '')}</div>
        </button>`;
    }).join('');
}

// ---------------------------------------------------------------
// 시작
// ---------------------------------------------------------------
window.addEventListener('DOMContentLoaded', () => {
    try { sessionStorage.removeItem(KEY_RESULTS); } catch (e) { /* 무시 */ }
    renderProfile();
    loadBooks().then(openBookFromUrl);
    if (!getNick()) openNick(false);
    else if (!getCode()) openCode(false);
    startPolling();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pollOnce(); });
});
