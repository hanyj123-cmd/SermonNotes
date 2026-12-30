// 말씀결 — 공통 부품 (화면 만들기 · 그림 · 로그인 · 글자 크기 · 밝기 · 유튜브)
// 빌드 도구 없이 그대로 쓰는 정적 웹앱입니다. 다른 파일들이 여기 있는 함수를 함께 씁니다.
const app = document.getElementById('app');

/* ---------- 작은 DOM 헬퍼 (innerHTML 미사용 → 내용이 코드로 해석되지 않음) ---------- */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

/* ---------- 날짜 (모두 토론토 기준) ---------- */
const TZ = 'America/Toronto';
/** 사이트 버전. index.html 의 ?v= 와 같게 올립니다 */
const VERSION = '12.7';
/** 맨 밑 줄: 버전과 마지막으로 새로 올라온 때 (GitHub 이 사이트를 올릴 때마다 바뀝니다. 새 묵상이나 설명이 올라와도 바뀌어요) */
function versionLine() {
  const at = new Date(document.lastModified);
  const when = isNaN(at) ? '' : `, ${new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(at)} 업데이트`;
  return `말씀결 버전 ${VERSION}${when}`;
}
const DOW = ['주일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const DOW_SHORT = ['주일', '월', '화', '수', '목', '금', '토'];
function localToday() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p.slice(0, 10);
}
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(`${s}T12:00:00Z`));
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const dowOf = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const dateLabel = (date, withDow = true) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일${withDow ? ` ${DOW[dowOf(date)]}` : ''}`;
const dailyIdOf = (date) => `bible-${date.replace(/-/g, '')}`;
const dateOfDailyId = (id) => {
  const m = /^bible-(\d{4})(\d{2})(\d{2})$/.exec(id);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};

// "2026년 10월 8일 오전 1:30" (보는 사람의 시간대 기준)
function formatDateTime(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
}

function toast(message, ms = 1800) {
  const t = h('div', { class: 'toast', role: 'status', text: message });
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('복사했습니다');
}

/** 이 기기에 저장 (저장할 수 없는 환경이면 조용히 넘어갑니다) */
const store = {
  get(key, fallback = null, area = localStorage) {
    try {
      const v = area.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value, area = localStorage) {
    try {
      area.setItem(key, JSON.stringify(value));
    } catch {
      /* 저장하지 못해도 이번 화면에서는 그대로 씁니다 */
    }
  },
};

/* ---------- 선 그림 ---------- */
const ICON_PATHS = {
  play: [['path', { d: 'M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.2 5.1A.8.8 0 0 0 8 5.8z', fill: 'currentColor' }]],
  headphones: [['path', { d: 'M4 15.5V12a8 8 0 0 1 16 0v3.5' }], ['path', { d: 'M4 15a2 2 0 0 1 2-2h1.5v7H6a2 2 0 0 1-2-2zM20 15a2 2 0 0 0-2-2h-1.5v7H18a2 2 0 0 0 2-2z' }]],
  highlighter: [['path', { d: 'M14.6 4.4l5 5-8.3 8.3H6.3v-5z' }], ['path', { d: 'M12.1 6.9l5 5' }], ['path', { d: 'M3.5 20.5h9', 'stroke-width': '2.4' }]],
  pencil: [['path', { d: 'M4.5 19.5l1-4.2L16 4.8a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.7 18.5z' }], ['path', { d: 'M14.2 6.6l3.2 3.2' }]],
  close: [['path', { d: 'M6.5 6.5l11 11M17.5 6.5l-11 11' }]],
  grip: [6, 12, 18].flatMap((y) => [9, 15].map((x) => ['circle', { cx: String(x), cy: String(y), r: '1.4', fill: 'currentColor', stroke: 'none' }])),
  back: [['path', { d: 'M19 12H5.5' }], ['path', { d: 'M11 6l-6 6 6 6' }]],
  external: [['path', { d: 'M14 4h6v6' }], ['path', { d: 'M20 4l-8.5 8.5' }], ['path', { d: 'M18 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.5' }]],
  file: [['path', { d: 'M13.5 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z' }], ['path', { d: 'M13.5 3v5.5H19' }], ['path', { d: 'M8.8 13h6.4M8.8 16.5h4.2' }]],
  clock: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M12 7.5V12l3 2' }]],
  check: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M8.2 12.3l2.6 2.6 5-5.3' }]],
  alert: [['path', { d: 'M10.3 4.6L3.2 17a2 2 0 0 0 1.7 3h14.2a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z' }], ['path', { d: 'M12 9.5v4' }], ['circle', { cx: '12', cy: '16.8', r: '1', fill: 'currentColor', stroke: 'none' }]],
  plus: [['path', { d: 'M12 5v14M5 12h14' }]],
  pause: [['rect', { x: '7', y: '5.5', width: '3.2', height: '13', rx: '1', fill: 'currentColor', stroke: 'none' }], ['rect', { x: '13.8', y: '5.5', width: '3.2', height: '13', rx: '1', fill: 'currentColor', stroke: 'none' }]],
  back15: [['path', { d: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3' }], ['path', { d: 'M4.3 3.8v3.4h3.4' }], ['text', { x: '12.2', y: '15', 'text-anchor': 'middle', 'font-size': '7.2', 'font-weight': '700', fill: 'currentColor', stroke: 'none', 'font-family': 'system-ui, sans-serif' }, '15']],
  fwd15: [['path', { d: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3' }], ['path', { d: 'M19.7 3.8v3.4h-3.4' }], ['text', { x: '11.8', y: '15', 'text-anchor': 'middle', 'font-size': '7.2', 'font-weight': '700', fill: 'currentColor', stroke: 'none', 'font-family': 'system-ui, sans-serif' }, '15']],
  volume: [['path', { d: 'M4 9.5h3.2L12 5.5v13l-4.8-4H4z' }], ['path', { d: 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11' }]],
  mute: [['path', { d: 'M4 9.5h3.2L12 5.5v13l-4.8-4H4z' }], ['path', { d: 'M16 9.5l5 5M21 9.5l-5 5' }]],
  compass: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M15.2 8.8l-1.8 4.6-4.6 1.8 1.8-4.6z' }]],
  game: [['path', { d: 'M7 8.5h10a4 4 0 0 1 3.9 4.9l-.8 3.4a2 2 0 0 1-3.4.9L14.6 15H9.4l-2.1 2.7a2 2 0 0 1-3.4-.9l-.8-3.4A4 4 0 0 1 7 8.5z' }], ['path', { d: 'M8.5 11v3M7 12.5h3' }], ['circle', { cx: '15.5', cy: '11.6', r: '.9', fill: 'currentColor', stroke: 'none' }], ['circle', { cx: '17.2', cy: '13.4', r: '.9', fill: 'currentColor', stroke: 'none' }]],
  coin: [['circle', { cx: '12', cy: '12', r: '8.5' }], ['circle', { cx: '12', cy: '12', r: '5.2' }], ['path', { d: 'M12 9.6v4.8' }]],
  flame: [['path', { d: 'M12 3.5c.6 3-2.2 4.6-3.6 6.8A6 6 0 0 0 12 20.5a6 6 0 0 0 5.6-8.2c-.6-1.5-1.6-2.5-2.3-3.6-.4 1.6-1.2 2.4-2.1 2.6.4-2.6-.1-5.6-1.2-7.8z' }]],
  cards: [['rect', { x: 9, y: 4.5, width: 10.5, height: 14.5, rx: 2 }], ['path', { d: 'M9 6.8L5.6 7.7a1.6 1.6 0 0 0-1.1 2l2.4 8.9' }], ['path', { d: 'M14.25 9l1 2 2 .4-1.5 1.5.3 2.1-1.8-1-1.8 1 .3-2.1-1.5-1.5 2-.4z' }]],
  trophy: [['path', { d: 'M8 4.5h8v5a4 4 0 0 1-8 0z' }], ['path', { d: 'M8 6H5.5a2.5 2.5 0 0 0 2.6 3.6M16 6h2.5a2.5 2.5 0 0 1-2.6 3.6' }], ['path', { d: 'M12 13.5v3M9 20h6M10 16.5h4v3.5h-4z' }]],
  shop: [['path', { d: 'M4.5 9.5l1.4-4.5h12.2l1.4 4.5' }], ['path', { d: 'M4.5 9.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0' }], ['path', { d: 'M5.8 11.5V19h12.4v-7.5M10 19v-4h4v4' }]],
  shirt: [['path', { d: 'M8.5 4.5L4 7l1.8 3.6 2.2-1V19.5h8V9.6l2.2 1L20 7l-4.5-2.5a3.5 3.5 0 0 1-7 0z' }]],
  map: [['path', { d: 'M9 5L4 7v12l5-2 6 2 5-2V5l-5 2z' }], ['path', { d: 'M9 5v12M15 7v12' }]],
  stamp: [['path', { d: 'M9.5 10.5a2.5 2.5 0 1 1 5 0c0 1.6-1.2 2.2-1.2 3.5h-2.6c0-1.3-1.2-1.9-1.2-3.5z' }], ['path', { d: 'M5 16.5h14v3H5zM7.5 14h9' }]],
  book: [['path', { d: 'M4.5 5.5c2.6-1 5.2-1 7.5.6v13c-2.3-1.6-4.9-1.6-7.5-.6z' }], ['path', { d: 'M19.5 5.5c-2.6-1-5.2-1-7.5.6v13c2.3-1.6 4.9-1.6 7.5-.6z' }]],
  star: [['path', { d: 'M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z' }]],
  gift: [['path', { d: 'M4.5 10h15v3.5h-15zM6 13.5h12V20H6zM12 10v10' }], ['path', { d: 'M12 10c-1.5-3.5-5.5-4-5.5-1.5S10 10 12 10zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 10 12 10z' }]],
  sprout: [['path', { d: 'M12 20v-8' }], ['path', { d: 'M12 12c0-3.5-2.5-6-6.5-6 0 3.8 2.6 6 6.5 6zM12 14c0-3.2 2.3-5.5 6-5.5 0 3.5-2.4 5.5-6 5.5z' }]],
  shield: [['path', { d: 'M12 3.8l7 2.7v5c0 4.3-3 7.6-7 8.7-4-1.1-7-4.4-7-8.7v-5z' }], ['path', { d: 'M12 8v8M8.5 11.5h7' }]],
  lock: [['rect', { x: '5.5', y: '10.5', width: '13', height: '9.5', rx: '2' }], ['path', { d: 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5' }]],
  sun: [['circle', { cx: '12', cy: '12', r: '4' }], ['path', { d: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.400 1.400M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400' }]],
  moon: [['path', { d: 'M20 14.500A8.200 8.200 0 0 1 9.500 4a8.200 8.200 0 1 0 10.500 10.500z' }]],
  home: [['path', { d: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z' }]],
  user: [['circle', { cx: '12', cy: '8', r: '4' }], ['path', { d: 'M4.5 20.5c1-4 4-6 7.500-6s6.500 2 7.500 6' }]],
  bell: [['path', { d: 'M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15z' }], ['path', { d: 'M10 21h4' }]],
  cal: [['path', { d: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' }]],
  prev: [['path', { d: 'M15 5l-7 7 7 7' }]],
  next: [['path', { d: 'M9 5l7 7-7 7' }]],
  tick: [['path', { d: 'M5 12.500l4.500 4.500L19 7.500' }]],
  music: [['path', { d: 'M9 18V6l10-2v12' }], ['circle', { cx: '6.500', cy: '18', r: '2.500' }], ['circle', { cx: '16.500', cy: '16', r: '2.500' }]],
  refresh: [['path', { d: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3' }], ['path', { d: 'M19.7 3.8v3.4h-3.4' }]],
};
const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(name, { label = '' } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `ic ic-${name}`);
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs, text] of ICON_PATHS[name] || []) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text) el.textContent = text;
    svg.append(el);
  }
  return svg;
}

/* ---------- 빈칸 문제: 정답 글자 수 표시 (띄어쓰기·문장부호는 세지 않음 — 채점 규칙과 같게) ---------- */
function blankLength(answer) {
  return Array.from(String(answer || '').normalize('NFC').replace(/[\s.,!?·~'"“”‘’()[\]{}<>「」『』:;\-_/]/g, '')).length;
}
function blankHint(answer) {
  const n = blankLength(answer);
  return n ? `(${n}글자)` : '';
}
/** 문제 문장의 빈칸(____) 바로 뒤에 (N글자)를 붙입니다. 빈칸 표시가 없으면 문장 끝에 붙입니다. */
function blankQuestionText(it) {
  const q = String((it && it.question) || '');
  const hint = blankHint(it && it.answer);
  if (!hint) return q;
  return /_{2,}/.test(q) ? q.replace(/_{2,}/, (m) => `${m}${hint}`) : `${q} ${hint}`;
}

/* ---------- 간단한 마크다운 (굵게 · 인용 · 목록) ---------- */
function inlineMd(text) {
  const out = [];
  String(text || '')
    .split(/\*\*(.+?)\*\*/g)
    .forEach((part, i) => {
      if (!part) return;
      out.push(i % 2 ? h('strong', { text: part }) : part.replace(/\*(?!\s)([^*]+?)\*/g, '$1'));
    });
  return out;
}

/* ---------- 유튜브 ---------- */
const ytId = (v) => (/^[A-Za-z0-9_-]{11}$/.test(String(v || '')) ? String(v) : '');
/** 재생기 API 를 못 쓸 때만 쓰는 기본 퍼가기 화면 */
const embedPlayer = (id, title) => h('iframe', { class: 'yt-frame', src: `https://www.youtube.com/embed/${id}?playsinline=1&rel=0&modestbranding=1&autoplay=1`, title: title || '유튜브 영상', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
/** 유튜브에서 열기 주소. 여러 편이면 차례로 이어지는 재생목록으로 열립니다 */
function ytUrl(ids, at = 0) {
  const list = (Array.isArray(ids) ? ids : [ids]).filter(ytId).slice(0, 50);
  if (!list.length) return '';
  return list.length > 1 ? `https://www.youtube.com/watch_videos?video_ids=${list.join(',')}` : `https://www.youtube.com/watch?v=${list[0]}${at > 5 ? `&t=${Math.floor(at)}s` : ''}`;
}
/** 「유튜브에서 열기」 단추. 사이트 안에서 나오던 영상은 멈춥니다 */
const ytLink = (ids, cls = 'yt-link', text = '유튜브에서 열기') => (ytUrl(ids) ? h('a', { class: cls, href: ytUrl(ids), target: '_blank', rel: 'noopener', 'aria-label': '유튜브에서 열기', onclick: pauseFloat }, icon('external'), text ? h('span', { text }) : null) : null);
/** 영상 · 음악 한 줄: 누르면 사이트 안에서, 오른쪽 단추는 유튜브에서 */
const mediaRow = (ic, title, sub, onclick, ids) => h('div', { class: 'media-line' }, h('button', { type: 'button', class: 'media-row', onclick }, h('span', { class: 'media-ic' }, icon(ic)), h('span', { class: 'media-text' }, h('strong', { text: title }), h('span', { text: sub }))), ytLink(ids, 'yt-link', '유튜브'));
/** 재생 시작: 언제나 이 사이트 안의 떠 있는 창(float.js)에서 */
const startPlayback = (id, title, opts) => openFloatPlayer(id, title, opts);

/* ---------- 서버(Apps Script)와 주고받기 ---------- */
const ADMIN_URL = (window.APP_CONFIG && window.APP_CONFIG.ADMIN_API_URL) || '';
const PW_KEY = 'sn-admin-pw';

// 비밀번호는 이 브라우저 탭 안에서만 기억합니다 (탭을 닫으면 사라짐). 저장 실패해도 동작은 계속됩니다.
const storedPassword = () => {
  try {
    return sessionStorage.getItem(PW_KEY) || '';
  } catch {
    return '';
  }
};
const rememberPassword = (pw) => {
  try {
    sessionStorage.setItem(PW_KEY, pw);
  } catch {
    /* 저장 불가 환경: 무시 */
  }
};
const forgetPassword = () => {
  try {
    sessionStorage.removeItem(PW_KEY);
  } catch {
    /* 무시 */
  }
};

async function adminGet(params) {
  const res = await fetch(`${ADMIN_URL}?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`서버 응답 오류 (${res.status})`);
  return res.json();
}

// Apps Script는 text/plain 으로 보내야 브라우저가 사전 요청(preflight) 없이 바로 보낼 수 있습니다.
async function adminPost(payload) {
  const res = await fetch(ADMIN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`서버 응답 오류 (${res.status})`);
  return res.json();
}

/* ---------- 구글 로그인 ----------
   구글이 준 토큰을 서버가 확인하고 30일짜리 앱 전용 토큰을 내려줍니다. 기록은 서버가 "그 사람 것"만 읽고 씁니다. */
const CLIENT_ID = (window.APP_CONFIG && window.APP_CONFIG.GOOGLE_CLIENT_ID) || '';
const NOTES_ENABLED = Boolean(CLIENT_ID && ADMIN_URL);
const SESSION_KEY = 'sn-session';
const auth = { token: '', user: null };
let expiredShown = false;
let googleReady = false;

// 로그인 유지: 구글 로그인 직후 서버(Apps Script)가 30일짜리 앱 전용 로그인 토큰을 내려줍니다.
// 이 브라우저에는 그 토큰만 저장하고, 구글 ID 토큰(1시간짜리)은 저장하지 않습니다.
function setSession({ session, name, email, exp }) {
  if (!session || !exp || exp * 1000 <= Date.now()) return false;
  auth.token = session;
  auth.user = { name: name || email || '로그인됨', email: email || '', exp };
  expiredShown = false;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ session, name, email, exp }));
  } catch {
    /* 저장 불가 환경(사생활 보호 모드 등): 이 탭을 닫기 전까지만 유지 */
  }
  return true;
}

function restoreSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (saved && !setSession(saved)) localStorage.removeItem(SESSION_KEY);
  } catch {
    /* 무시 */
  }
}

function clearSession() {
  auth.token = '';
  auth.user = null;
  if (typeof gameState !== 'undefined') gameState = null; // 다른 사람이 로그인하면 그 사람 게임 기록을 새로 받습니다
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('sn-comm'); // 주석을 여는 열쇠
  } catch {
    /* 무시 */
  }
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch {
    /* 무시 */
  }
}

// 로그인 토큰은 약 1시간 뒤 만료됩니다. 서버가 거절하면 다시 로그인하도록 안내합니다.
function handleAuthExpired() {
  if (expiredShown) return;
  expiredShown = true;
  clearSession();
  toast('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  try {
    window.google?.accounts?.id?.prompt();
  } catch {
    /* 무시 */
  }
}

async function notesCall(action, payload = {}) {
  const r = await adminPost({ action, session: auth.token, ...payload });
  if (!r.ok && (r.code === 'auth' || r.code === 'forbidden')) {
    if (r.code === 'auth') handleAuthExpired();
  }
  return r;
}

async function onCredential(resp) {
  // 구글이 준 1시간짜리 토큰을 서버에 보내 확인받고, 30일짜리 로그인 토큰으로 바꿔 받습니다.
  try {
    const r = await adminPost({ action: 'notes_login', id_token: resp && resp.credential });
    if (!r.ok) throw new Error(r.error || '로그인하지 못했습니다.');
    const user = r.user || {};
    if (!setSession({ session: r.session, name: user.name, email: user.email, exp: r.expires_at })) {
      throw new Error('로그인 정보를 받지 못했습니다.');
    }
  } catch (e) {
    toast(String(e.message || e), 6000);
    return;
  }
  await ensureGameState(true).catch(() => null);
  document.dispatchEvent(new CustomEvent('sn:login'));
}

function startGoogle(tries = 0) {
  if (!NOTES_ENABLED) return;
  if (!window.google?.accounts?.id) {
    // 구글 스크립트가 아직 로드되는 중일 수 있습니다 (최대 약 10초 대기).
    if (tries < 50) setTimeout(() => startGoogle(tries + 1), 200);
    return;
  }
  window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: true });
  googleReady = true;
}

/* ---------- 글자 크기 (다섯 단계) · 밝기 ---------- */
const SIZE_KEY = 'sn-size';
const THEME_KEY = 'sn-theme';
const SIZE_NAMES = ['작게', '보통', '크게', '더 크게', '가장 크게'];
const THEMES = [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']];
function savedSize() {
  const n = store.get(SIZE_KEY, null);
  if (Number.isInteger(n) && n >= 0 && n < SIZE_NAMES.length) return n;
  const old = Number(store.get('sn-fs', 0)); // 예전 글자 크기(10~20pt)를 쓰던 기기
  return old >= 19 ? 3 : old >= 17 ? 2 : 1;
}
const DARK_ON = false; // 어두운 화면은 잠시 꺼 두었습니다. 다시 켜려면 true (색은 style.css 에 그대로 있습니다)
const savedTheme = () => (!DARK_ON ? 'light' : THEMES.some(([k]) => k === store.get(THEME_KEY, 'auto')) ? store.get(THEME_KEY, 'auto') : 'auto');
function applySize(n) {
  document.documentElement.dataset.size = String(n);
}
const isDark = () => savedTheme() === 'dark' || (savedTheme() === 'auto' && !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'auto') delete root.dataset.theme;
  else root.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark() ? '#000000' : '#fffdea');
  document.querySelectorAll('.theme-btn').forEach(paintThemeButton);
}
function paintThemeButton(b) {
  b.replaceChildren(icon(isDark() ? 'sun' : 'moon'));
  b.setAttribute('aria-label', isDark() ? '밝은 화면으로' : '어두운 화면으로');
  b.setAttribute('title', b.getAttribute('aria-label'));
}
/** 밝은 화면 ↔ 어두운 화면 한 번에 바꾸기 */
function themeButton() {
  if (!DARK_ON) return null;
  const b = h('button', { type: 'button', class: 'icon-btn theme-btn', onclick: () => {
    const next = isDark() ? 'light' : 'dark';
    store.set(THEME_KEY, next);
    applyTheme(next);
  } });
  paintThemeButton(b);
  return b;
}
function setSize(n) {
  store.set(SIZE_KEY, n);
  applySize(n);
  document.querySelectorAll('.sizer').forEach(paintSizer);
}
function paintSizer(box) {
  const n = savedSize();
  box.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));
}
/** 「가 가 가 가 가」 다섯 단계 단추 */
function sizer() {
  const box = h('div', { class: 'sizer', role: 'group', 'aria-label': '글자 크기' }, SIZE_NAMES.map((name, i) => h('button', { type: 'button', class: `sz sz-${i}`, 'aria-label': name, title: name, onclick: () => setSize(i) }, '가')));
  paintSizer(box);
  return box;
}
/** 아래에서 올라오는 창. content 는 요소 배열 */
function openSheet(title, ...content) {
  const last = document.activeElement;
  const close = () => {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
    if (last && last.isConnected) last.focus({ preventScroll: true });
  };
  const onKey = (e) => e.key === 'Escape' && close();
  const x = h('button', { type: 'button', class: 'icon-btn', 'aria-label': '닫기', onclick: close }, icon('close'));
  const wrap = h('div', { class: 'sheet-back', onclick: (e) => e.target === wrap && close() }, h('section', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'sheet-head' }, h('h2', { text: title }), x), content));
  document.body.append(wrap);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close, { once: true });
  x.focus({ preventScroll: true });
  return close;
}
function openLookSheet() {
  const themes = h('div', { class: 'seg', role: 'group', 'aria-label': '화면 밝기' });
  const draw = () => themes.replaceChildren(...THEMES.map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(savedTheme() === k), onclick: () => (store.set(THEME_KEY, k), applyTheme(k), draw()) }, label)));
  draw();
  openSheet(DARK_ON ? '보기 설정' : '본문 글자', h('h3', { text: '글자 크기' }), sizer(), h('p', { class: 'size-sample', text: '태초에 하나님이 천지를 창조하시니라' }), h('p', { class: 'meta', text: '성경과 설명, 주석, 질문 글자가 커져요. 메뉴와 단추는 그대로예요.' }), DARK_ON ? [h('h3', { text: '화면 밝기' }), themes] : null);
}
const lookButton = () => h('button', { type: 'button', class: 'icon-btn look-btn', 'aria-label': '본문 글자 크기', onclick: openLookSheet }, h('span', { 'aria-hidden': 'true' }, '가', h('small', { text: '가' })));

/* ---------- 로그인 창 ---------- */
function openAccountSheet() {
  if (auth.user) {
    const close = openSheet(
      '내 계정',
      h('p', {}, h('strong', { text: auth.user.name }), h('br'), h('span', { class: 'meta', text: auth.user.email })),
      h('button', { type: 'button', class: 'btn wide', onclick: async () => {
        if (typeof yearFlush === 'function') await yearFlush();
        clearSession();
        close();
        document.dispatchEvent(new CustomEvent('sn:login'));
      } }, '로그아웃'),
      h('p', { class: 'meta sheet-foot' }, h('a', { href: '#/admin', text: '관리' })),
    );
    return;
  }
  const slot = h('div', { class: 'g-slot' }, h('p', { class: 'meta', text: '로그인 단추를 불러오는 중…' }));
  openSheet('로그인', h('p', { text: '구글 계정으로 로그인하면 주석을 볼 수 있고, 도장과 노트, 게임 기록이 저장돼 다른 기기에서도 이어서 볼 수 있어요.' }), slot, h('p', { class: 'meta sheet-foot' }, h('a', { href: '#/admin', text: '관리' })));
  let tries = 0;
  (function draw() {
    if (!slot.isConnected) return;
    if (window.google?.accounts?.id && googleReady) {
      slot.replaceChildren();
      window.google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ko', width: 280 });
    } else if (tries++ < 60) setTimeout(draw, 200);
    else slot.replaceChildren(h('p', { class: 'meta', text: '구글 로그인을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.' }));
  })();
}
document.addEventListener('sn:login', () => document.querySelectorAll('.sheet-back').forEach((x) => x.remove()));
