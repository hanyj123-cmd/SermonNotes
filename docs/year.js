// 성경일독 — 하루 순서: 알고 읽기 → 말씀 읽기 · 듣기 → 퀴즈 → 생각해 보기 → 도장
//   #/y                    오늘의 일독 메뉴          #/y/<날짜>            그날의 일독 메뉴
//   #/y/<날짜>/guide       알고 읽기                  #/y/<날짜>/read[/<장>] 말씀 읽기
//   #/y/<날짜>/quiz        퀴즈                       #/y/<날짜>/think      생각해 보기
//   #/y/<날짜>/stamp       도장                       #/y/cal[/<YYYY-MM>]   도장 달력 · #/y/alarm 알림
//
// 자료: data/year/schedule.json(본문표) · books.json · videos.json(장별 공동체성경읽기) · index.json(공개일 · 설교 · 음악) · g/<날짜>.json(설명 · 퀴즈 · 질문)
// 성경 본문은 저장해 두지 않고 교회 성경 서버에서 바로 가져옵니다.
// 기록: 로그인한 사람은 서버(게임 기록의 readDays · 노트)에, 이 기기에도 함께. 로그인하지 않으면 이 탭에서만.

const YEAR_DIR = 'data/year/';
const YEAR_STEPS = [['guide', '알고 읽기'], ['read', '말씀 읽기'], ['quiz', '퀴즈'], ['think', '생각해 보기']];
const YEAR_ERAS = ['창조', '출애굽', '왕국', '포로', '귀환', '예수님', '교회'];
const YN_BIBLE_API = 'https://ynchurch.com/ync/web/getBibleVerses/';
const READ_VERSIONS = [['KNKRV', '개역개정'], ['KSTNR', '표준새번역'], ['NIV', 'NIV']];
const READ_VER_KEY = 'sn-read-ver';
const YEAR_PREVIEW_KEY = 'sn-year-preview';
const NOTE_MAX = 1500;

const Y = { schedule: null, books: null, videos: null, index: null, loading: null, guides: new Map(), texts: new Map(), notes: new Map() };

/* ---------- 자료 ---------- */
const yearFetch = async (path, fresh = false) => {
  const r = await fetch(`${YEAR_DIR}${path}${fresh ? `?t=${Math.floor(Date.now() / 60000)}` : ''}`);
  if (!r.ok) throw new Error(`자료를 불러오지 못했어요 (${r.status})`);
  return r.json();
};
/** 본문표 · 책 소개 · 영상 · 설정을 한 번만 불러옵니다 */
function loadYear() {
  if (!Y.loading) {
    Y.loading = Promise.all([yearFetch('schedule.json'), yearFetch('books.json'), yearFetch('videos.json'), yearFetch('index.json', true)])
      .then(([s, b, v, i]) => {
        Y.schedule = s;
        Y.books = new Map(b.map((x) => [x.b, x]));
        Y.videos = v;
        Y.index = i;
      })
      .catch((e) => {
        Y.loading = null;
        throw e;
      });
  }
  return Y.loading;
}
async function loadGuide(date) {
  if (Y.guides.has(date)) return Y.guides.get(date);
  if (!yearHasGuide(date)) return null;
  const g = await yearFetch(`g/${date}.json`, true).catch(() => null);
  if (g) Y.guides.set(date, g);
  return g;
}
const yearKeys = (date) => (Y.schedule && Y.schedule.days[date] ? Y.schedule.days[date].split(',') : null);
const yearHasGuide = (date) => !!(Y.index && Y.index.guides && Y.index.guides.includes(date));
const yearDefaultDay = () => {
  const t = localToday();
  return t < Y.schedule.first ? Y.schedule.first : t > Y.schedule.last ? Y.schedule.last : t;
};
const chapterOf = (k) => {
  const [b, c] = k.split('.').map(Number);
  const book = Y.books.get(b);
  return { k, b, c, name: book.name, short: book.short, ref: `${book.name} ${c}${b === 19 ? '편' : '장'}` };
};
/** ['15.3','19.70','19.71','45.7'] → 「에스라 3장」 「시편 70-71편」 「로마서 7장」 */
function yearRefs(date) {
  const g = [];
  (yearKeys(date) || []).map(chapterOf).forEach((x) => {
    const l = g[g.length - 1];
    if (l && l.b === x.b && l.to + 1 === x.c) l.to = x.c;
    else g.push({ b: x.b, name: x.name, from: x.c, to: x.c });
  });
  return g.map((x) => `${x.name} ${x.from === x.to ? x.from : `${x.from}-${x.to}`}${x.b === 19 ? '편' : '장'}`);
}
const yearRef = (date) => yearRefs(date).join(', ');
/** 책 → 성경 이야기에서 어디쯤 */
function eraOf(b) {
  if (b >= 44) return 6;
  if (b >= 40) return 5;
  if (b === 1 || b === 18) return 0;
  if (b <= 7) return 1;
  if (b === 15 || b === 16 || b === 17 || b >= 37) return 4;
  if (b === 25 || b === 26 || b === 27 || b === 31) return 3;
  return 2;
}
/** 받침에 맞는 조사 「을 · 를」 */
const withEul = (w) => {
  const c = String(w).charCodeAt(String(w).length - 1) - 0xac00;
  return `${w}${c >= 0 && c < 11172 && c % 28 === 0 ? '를' : '을'}`;
};
const numEul = (n) => `${n}${/[2459]$/.test(String(n)) ? '를' : '을'}`;
/** 게임 퀘스트가 쓰는 모양으로 */
const yearQuizForGame = (g) => ({ multiple_choice: (g.q || []).map((x) => ({ question: x.q, options: x.o, answer_index: x.a, explanation: x.y })) });

/* ---------- 공개 ---------- */
const yearOpenAt = () => (Y.index && Y.index.openAt) || '2027-01-01';
const yearPreview = () => store.get(YEAR_PREVIEW_KEY, false) === true;
const yearIsOpen = () => localToday() >= yearOpenAt() || yearPreview();

/* ---------- 읽음 · 도장 기록 ---------- */
// 이 기기의 기록: { done: { 날짜: ['15.1'] }, stamp: { 날짜: 읽은날 }, wait: { 날짜: 1 } , quiz: { 날짜: [맞은수, 문제수] }, seen: { 날짜: 1 } }
const recKey = () => (auth.user ? `sn-year:${auth.user.email}` : 'sn-year:guest');
const recArea = () => (auth.user ? localStorage : sessionStorage);
const emptyRec = () => ({ done: {}, stamp: {}, wait: {}, quiz: {}, seen: {} });
let recMemo = { key: '', data: null }; // 한 해치를 훑을 때마다 다시 읽지 않게 담아 둡니다
const rec = () => {
  const key = recKey();
  if (recMemo.key !== key || !recMemo.data) recMemo = { key, data: { ...emptyRec(), ...store.get(key, {}, recArea()) } };
  return recMemo.data;
};
const saveRec = (r) => {
  recMemo = { key: recKey(), data: r };
  store.set(recKey(), r, recArea());
};
window.addEventListener('storage', () => (recMemo = { key: '', data: null }));
function patchRec(fn) {
  const r = rec();
  fn(r);
  saveRec(r);
  return r;
}
/** 도장 받은 날 (읽은 날짜). 없으면 '' */
const stampOf = (date) => (auth.user && ((gameState && gameState.readDays && gameState.readDays[date]) || rec().stamp[date])) || '';
const isLate = (date) => stampOf(date) > date;
function doneOf(date) {
  const keys = yearKeys(date) || [];
  if (stampOf(date)) return keys;
  const mine = rec().done[date] || [];
  return keys.filter((k) => mine.includes(k));
}
const allRead = (date) => doneOf(date).length === (yearKeys(date) || []).length;
function quizOf(date) {
  const a = rec().quiz[date];
  const s = gameState && auth.user && gameState.quizzes && gameState.quizzes[dailyIdOf(date)];
  if (a && s) return a[0] >= s.s ? a : [s.s, s.t];
  return a || (s ? [s.s, s.t] : null);
}
/** 처음 도장을 받은 날부터 어제까지 비어 있는 날 (최근 것부터) */
function missedDays() {
  if (!auth.user) return [];
  const t = localToday();
  const days = Object.keys(Y.schedule.days);
  const first = days.find((d) => stampOf(d));
  return first ? days.filter((d) => d > first && d < t && !stampOf(d)).reverse() : [];
}
/** 책마다 읽을 장 · 읽은 장 (2027년 본문 기준) */
function bookProgress() {
  const all = new Map();
  for (const [d, line] of Object.entries(Y.schedule.days)) {
    if (d < '2027') continue;
    const got = new Set(doneOf(d));
    line.split(',').forEach((k) => {
      const [b, c] = k.split('.').map(Number);
      if (!all.has(b)) all.set(b, { b, need: new Set(), got: new Set() });
      all.get(b).need.add(c);
      if (got.has(k)) all.get(b).got.add(c);
    });
  }
  return [...all.values()].sort((x, y) => x.b - y.b).map((x) => ({ b: x.b, name: Y.books.get(x.b).name, short: Y.books.get(x.b).short, n: x.need.size, k: x.got.size, full: x.got.size >= x.need.size }));
}

/** 장 하나를 읽음으로. 그날 본문을 모두 읽었으면 도장. → { stamped, books, events, error } */
async function markRead(date, key) {
  if (date > localToday()) throw new Error(`${dateLabel(date)}부터 읽음 표시를 할 수 있어요.`);
  if (stampOf(date)) return { stamped: false, already: true };
  const before = auth.user ? bookProgress().filter((b) => b.full).map((b) => b.b) : [];
  patchRec((r) => {
    const s = new Set(r.done[date] || []);
    s.add(key);
    r.done[date] = [...s];
  });
  if (!auth.user) return { stamped: false, guestDone: allRead(date) };
  if (!allRead(date)) {
    saveNoteField(date, 'y.done', doneOf(date).join(','));
    return { stamped: false };
  }
  patchRec((r) => {
    r.stamp[date] = localToday();
    r.wait[date] = 1;
  });
  const books = bookProgress().filter((b) => b.full && !before.includes(b.b)).map((b) => b.name);
  const sent = await sendStamp(date);
  return { stamped: true, books, ...sent };
}
/** 도장을 서버에 남깁니다 (안 되면 기기에 두었다가 다음에 다시) */
async function sendStamp(date) {
  const r = await gameCall('game_read', { date, chapters: (yearKeys(date) || []).map((k) => k.replace('.', ':')) });
  if (!r.ok) return { error: r.error };
  patchRec((x) => delete x.wait[date]);
  return { gain: r.result && !r.result.already ? r.result : null, events: r.events || [] };
}
let sendingWait = false;
async function sendWaiting() {
  if (!auth.user || sendingWait) return;
  sendingWait = true;
  try {
    for (const d of Object.keys(rec().wait)) if ((await sendStamp(d)).error) break;
  } finally {
    sendingWait = false;
  }
}

/* ---------- 노트 (본인만 · 저절로 저장) ---------- */
// 서버의 개인 노트에 날짜마다 한 줄: qt.q.0 · qt.q.1 = 생각해 보기 두 칸, y.done = 읽은 장
function noteBox(date) {
  const id = `${recKey()}|${date}`;
  if (!Y.notes.has(id)) Y.notes.set(id, { fields: {}, ready: false, dirty: {}, timer: null, saving: null, status: '' });
  return Y.notes.get(id);
}
async function loadNote(date) {
  const n = noteBox(date);
  if (!auth.user || n.ready) return n;
  const r = await notesCall('notes_get', { video_id: dailyIdOf(date) });
  if (!r.ok) throw new Error(r.error || '노트를 불러오지 못했어요.');
  n.fields = { ...((r.note && r.note.fields) || {}), ...n.dirty };
  n.ready = true;
  const done = String(n.fields['y.done'] || '').split(',').filter(Boolean);
  if (done.length && !stampOf(date)) patchRec((x) => (x.done[date] = [...new Set([...(x.done[date] || []), ...done])]));
  return n;
}
function saveNoteField(date, key, value, onStatus = () => {}) {
  if (!auth.user) return;
  const n = noteBox(date);
  n.fields[key] = value;
  n.dirty[key] = value;
  n.onStatus = onStatus;
  clearTimeout(n.timer);
  n.timer = setTimeout(() => flushNote(date), key === 'y.done' ? 100 : 1000);
}
async function flushNote(date) {
  const n = noteBox(date);
  clearTimeout(n.timer);
  if (n.saving) await n.saving;
  if (!Object.keys(n.dirty).length || !auth.user) return;
  n.saving = (async () => {
    const sent = { ...n.dirty };
    try {
      await loadNote(date); // 다른 기기에서 적은 것을 덮어쓰지 않게 먼저 받아 합칩니다
      n.onStatus && n.onStatus('저장하는 중…');
      const r = await notesCall('notes_save', { video_id: dailyIdOf(date), fields: n.fields });
      if (!r.ok) throw new Error(r.error || '저장하지 못했어요.');
      Object.keys(sent).forEach((k) => n.dirty[k] === sent[k] && delete n.dirty[k]);
      n.onStatus && n.onStatus('저장했어요');
    } catch (e) {
      n.onStatus && n.onStatus(`저장하지 못했어요. 잠시 뒤 다시 할게요. (${e.message || e})`);
      n.timer = setTimeout(() => flushNote(date), 15000);
    }
  })();
  await n.saving;
  n.saving = null;
}
async function yearFlush() {
  await Promise.all([...Y.notes.keys()].filter((k) => k.startsWith(`${recKey()}|`)).map((k) => flushNote(k.split('|')[1])));
}
window.addEventListener('pagehide', () => yearFlush());
document.addEventListener('visibilitychange', () => document.hidden && yearFlush());

/* ---------- 성경 본문 ---------- */
const savedVersion = () => (READ_VERSIONS.some(([v]) => v === store.get(READ_VER_KEY, '')) ? store.get(READ_VER_KEY, '') : 'KNKRV');
/** 그날 본문 → Map('15.1' → [{ n, head, text }]). 번역마다 따로 */
async function loadText(date, version) {
  const id = `${date}|${version}`;
  if (Y.texts.has(id)) return Y.texts.get(id);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(YN_BIBLE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accessLevel: 'PUBLIC', forTodayVerses: false, readingDate: date.replace(/-/g, ''), queryList: [{}], languageCode: 'KR', version }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error(String(r.status));
    const out = parseText(await r.json());
    if (!out.size) throw new Error('비어 있음');
    Y.texts.set(id, out);
    return out;
  } finally {
    clearTimeout(timer);
  }
}
function parseText(j) {
  const out = new Map();
  for (const b of (j && j.bibleVerses) || [])
    for (const c of b.chapters || []) {
      const verses = [];
      for (const v of c.verses || []) {
        let text = String(v.verse || '').replace(/\s+/g, ' ').trim();
        const n = Number(v.verseNo);
        if (!(n > 0) || !text) continue;
        const joined = /^\((\d+)절에 포함됨\)$/.exec(text); // 앞 절과 한 문장으로 옮긴 절
        if (joined && verses.length) {
          verses[verses.length - 1].to = n;
          continue;
        }
        let head = '';
        const m = /^(?:<([^>]{1,60})>|\[([^\]]{1,80})\])\s*/.exec(text);
        if (m) {
          head = m[1] || m[2];
          text = text.slice(m[0].length);
        }
        verses.push({ n, to: n, head, text });
      }
      if (verses.length) out.set(`${Number(b.bookID)}.${Number(c.chapterNo)}`, verses);
    }
  return out;
}

/* ---------- 듣기 ---------- */
/** 그날 본문을 from 장부터 이어서. 한 장이 끝나면 읽음 표시 */
function playChapters(date, from) {
  const keys = yearKeys(date);
  const list = keys.map((k) => ({ id: Y.videos[k], k, title: `${chapterOf(k).ref} · 음원: 공동체성경읽기` })).filter((x) => ytId(x.id));
  if (!list.length) return toast('이 본문의 음원을 찾지 못했어요.');
  const at = Math.max(0, list.findIndex((x) => x.k === from));
  const [first, ...rest] = list.slice(at);
  startPlayback(first.id, first.title, {
    queue: rest,
    playlist: list,
    onEnd: async (vid) => {
      const hit = list.find((x) => x.id === vid);
      if (!hit || date > localToday() || doneOf(date).includes(hit.k)) return;
      const r = await markRead(date, hit.k);
      announce(date, r);
      if (/^#\/y(\/|$)/.test(location.hash) && !/\/(quiz|think)/.test(location.hash)) renderYear(...yearArgs());
    },
  });
}
function announce(date, r) {
  if (r.stamped) {
    toast(`${dateLabel(date, false)} 도장을 받았어요`, 2600);
    if (r.books && r.books.length) setTimeout(() => toast(`${withEul(r.books.join(', '))} 끝까지 읽었어요`, 3200), 2700);
    if (r.error) setTimeout(() => toast('도장은 이 기기에 두었어요. 연결되면 저장할게요.', 3200), 2700);
  }
}

/* ---------- 새벽설교 · 기도 음악 ---------- */
function sermonFor(date) {
  const s = Y.index.sermons && Y.index.sermons[date];
  if (s && s.id) return { id: s.id, kind: s.kind, label: s.kind === 'other' ? '오늘 본문 설교' : '새벽설교', sub: `${s.kind === 'other' ? s.ch || '' : '토론토영락교회'}${s.t ? `, ${s.t.replace(/^\[[^\]]*\]\s*/, '')}` : ''}` };
  return null;
}
function musicFor(date) {
  const m = (Y.index && Y.index.music) || [];
  if (!m.length) return null;
  const n = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${Y.schedule.first}T12:00:00Z`)) / 86400000);
  const [id, title] = m[((n % m.length) + m.length) % m.length];
  return { id, title };
}
function mediaRows(date) {
  const s = sermonFor(date);
  const m = musicFor(date);
  const row = (ic, title, sub, onclick) => h('button', { type: 'button', class: 'media-row', onclick }, h('span', { class: 'media-ic' }, icon(ic)), h('span', { class: 'media-text' }, h('strong', { text: title }), h('span', { text: sub })));
  const wait = !s && date === localToday() && dowOf(date) !== 0;
  return h(
    'div',
    { class: 'media-rows' },
    s ? row('play', s.label, s.sub, () => startPlayback(s.id, `${s.label} · ${yearRef(date)}`)) : wait ? h('div', { class: 'media-row is-wait' }, h('span', { class: 'media-ic' }, icon('clock')), h('span', { class: 'media-text' }, h('strong', { text: '새벽설교' }), h('span', { text: '올라오면 여기에 나타나요' }))) : null,
    m ? row('music', '기도하며 머물기', m.title, () => startPlayback(m.id, m.title)) : null,
  );
}

/* ---------- 작은 화면 부품 ---------- */
/** 펼친 책의 결 (히어로 바탕 무늬) */
function grainArt() {
  const lines = Array.from({ length: 9 }, (_, i) => {
    const y = 60 + i * 20;
    return `<path d="M-20 ${y}C120 ${y - 46} 230 ${y - 42} 300 ${y}C400 ${y - 48} 520 ${y - 50} 640 ${y - 18}"/>`;
  }).join('');
  return svgNode(`<svg xmlns="http://www.w3.org/2000/svg" class="grain" viewBox="0 0 600 220" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><g fill="none" stroke-width="2">${lines}</g></svg>`);
}
const ribbonArt = () => svgNode('<svg xmlns="http://www.w3.org/2000/svg" class="ribbon" viewBox="0 0 52 150" aria-hidden="true"><path class="rb1" d="M0 0H52V150L26 126L0 150Z"/><path class="rb2" d="M40 0H52V150L40 139Z"/></svg>');
const stampArt = (date) => {
  const ks = yearKeys(date).map(chapterOf);
  const books = [...new Set(ks.map((x) => x.b))].map((b) => {
    const cs = ks.filter((x) => x.b === b);
    return `${cs[0].short} ${cs.length > 1 ? `${cs[0].c}-${cs[cs.length - 1].c}` : cs[0].c}`;
  });
  const lines = books.length > 2 ? [books.slice(0, 2).join(', '), books.slice(2).join(', ')] : [books.join(', ')];
  return svgNode(`<svg xmlns="http://www.w3.org/2000/svg" class="big-stamp" viewBox="0 0 250 250" role="img" aria-label="${dateLabel(date, false)} 도장"><g transform="rotate(-8 125 125)"><g fill="none" stroke-linecap="round" class="st-line"><circle cx="125" cy="125" r="112" stroke-width="6"/><circle cx="125" cy="125" r="100" stroke-width="2"/><g stroke-width="5"><path d="M121 62C107 53 90 51 74 55M129 62C143 53 160 51 176 55"/><path d="M121 78C107 69 90 67 74 71M129 78C143 69 160 67 176 71"/><path d="M121 94C107 85 90 83 74 87M129 94C143 85 160 83 176 87"/></g></g><g text-anchor="middle" class="st-text"><text x="125" y="142" font-size="33">${dateLabel(date, false)}</text>${lines.map((t, i) => `<text x="125" y="${168 + i * 22}" font-size="18">${t}</text>`).join('')}<text x="125" y="${lines.length > 1 ? 212 : 198}" font-size="16" class="st-soft">${isLate(date) ? '나중에 채움' : '읽음'}</text></g></g></svg>`);
};
function weekRow(date) {
  const start = addDays(date, -dowOf(date));
  const t = localToday();
  return h(
    'div',
    { class: 'week' },
    Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      const on = !!yearKeys(d);
      const st = stampOf(d);
      const cls = ['wk', st ? (isLate(d) ? 'late' : 'ok') : '', d === date ? 'cur' : '', d === t ? 'today' : ''].filter(Boolean).join(' ');
      const inner = [h('span', { class: 'wk-d', text: DOW_SHORT[i] }), h('span', { class: 'wk-n' }, st ? icon('tick') : String(Number(d.slice(8))))];
      const label = `${dateLabel(d)}${st ? ', 읽음' : ''}`;
      return on ? h('a', { class: cls, href: `#/y/${d}`, 'aria-label': label, 'aria-current': d === date ? 'date' : false }, inner) : h('span', { class: `${cls} off` }, inner);
    }),
  );
}
const pageHead = (...right) => h('div', { class: 'page-tools' }, right);

/* ---------- 라우트 ---------- */
const yearArgs = () => location.hash.split('/').slice(2).map(decodeURIComponent);
async function renderYear(a, b, c) {
  document.title = '성경일독 · 말씀결';
  if (!Y.schedule) app.replaceChildren(h('p', { class: 'loading', text: '불러오는 중…' }));
  const at = location.hash;
  try {
    await loadYear();
  } catch (e) {
    app.replaceChildren(errorBox('성경일독을 불러오지 못했어요.', e, () => renderYear(a, b, c)));
    return;
  }
  if (location.hash !== at) return;
  if (!yearIsOpen()) return app.replaceChildren(renderClosed());
  if (a === 'cal') return renderCalendar(b);
  if (a === 'alarm') return renderAlarm();
  const date = isDate(a) && yearKeys(a) ? a : yearDefaultDay();
  if (!auth.user && date > localToday() && date !== yearDefaultDay()) return app.replaceChildren(h('div', { class: 'narrow' }, h('div', { class: 'empty' }, h('p', {}, h('strong', { text: '오늘 말씀까지 볼 수 있어요.' })), h('p', { text: '로그인하면 앞날 본문도 미리 볼 수 있어요.' }), h('div', { class: 'row-center' }, h('a', { class: 'btn', href: '#/y' }, '오늘 말씀으로'), h('button', { class: 'btn primary', type: 'button', onclick: openAccountSheet }, '로그인')))));
  const guide = await loadGuide(date);
  if (location.hash !== at) return;
  if (auth.user) loadNote(date).then(() => location.hash === at && (!b || b === 'read') && !stampOf(date) && doneOf(date).length && refreshProgress(date), () => {});
  if (b === 'guide') return renderGuide(date, guide);
  if (b === 'read') return renderRead(date, guide, c);
  if (b === 'quiz') return renderYearQuiz(date, guide);
  if (b === 'think') return renderThink(date, guide);
  if (b === 'stamp') return renderStamp(date, guide);
  return renderDay(date, guide);
}
/** 다른 기기에서 읽은 장이 늦게 도착했을 때 표시만 새로 */
function refreshProgress(date) {
  document.querySelectorAll('[data-ch]').forEach((el) => el.classList.toggle('is-done', doneOf(date).includes(el.dataset.ch)));
}
const errorBox = (title, e, retry) => h('div', { class: 'narrow' }, h('div', { class: 'empty' }, h('p', {}, h('strong', { text: title })), h('p', { class: 'meta', text: String((e && e.message) || e || '') }), h('button', { class: 'btn', type: 'button', onclick: retry }, '다시 불러오기')));
function renderClosed() {
  return h('div', { class: 'narrow closed' }, h('section', { class: 'hero' }, grainArt(), h('div', { class: 'hero-in' }, h('p', { class: 'hero-date', text: '2027 성경일독' }), h('h1', { class: 'hero-ref', text: `${dateLabel(yearOpenAt())}에 시작해요` }), h('p', { class: 'hero-title', text: `첫날 본문은 ${yearRef(yearOpenAt())}이에요.` }))), h('p', { class: 'meta closed-foot' }, '관리자는 ', h('a', { href: '#/admin/open', text: '관리 화면' }), '에서 미리 볼 수 있어요.'));
}

/* ---------- 일독 메뉴 (하루) ---------- */
function stepState(date, guide) {
  const n = noteBox(date);
  const q = quizOf(date);
  const wrote = !!(String(n.fields['qt.q.0'] || '').trim() || String(n.fields['qt.q.1'] || '').trim());
  const keys = yearKeys(date);
  const done = doneOf(date).length;
  return [
    { key: 'guide', on: !!rec().seen[date], title: '알고 읽기', sub: guide ? '무슨 이야기인지 1분만 먼저' : '설명을 준비하고 있어요', off: !guide },
    { key: 'read', on: allRead(date), title: '말씀 읽기', sub: allRead(date) ? '모두 읽었어요' : done ? `${keys.length}장 가운데 ${done}장 읽음` : `${['', '한', '두', '세', '네', '다섯', '여섯'][keys.length] || keys.length} 장, 읽거나 들어요` },
    { key: 'quiz', on: !!q, title: '가볍게 퀴즈', sub: q ? `${q[1]}문제 가운데 ${q[0]}문제 맞음` : guide ? `읽었으면 풀 수 있는 ${guide.q.length}문제` : '퀴즈를 준비하고 있어요', off: !guide },
    { key: 'think', on: wrote, title: '생각해 보기', sub: wrote ? '노트를 적었어요' : guide ? '정답 없는 질문 두 개와 노트' : '질문을 준비하고 있어요', off: !guide },
  ];
}
function renderDay(date, guide) {
  const steps = stepState(date, guide);
  const next = steps.find((s) => !s.on && !s.off && s.key !== 'think') || null;
  const stamped = stampOf(date);
  const missed = date === localToday() ? missedDays() : [];
  const cta = stamped && !next ? ['도장 보기', 'stamp'] : next ? [{ guide: '알고 읽기부터 시작', read: doneOf(date).length ? '이어서 읽기' : '말씀 읽기', quiz: '퀴즈 풀기' }[next.key], next.key] : ['생각해 보기', 'think'];
  const newBooks = yearKeys(date).map(chapterOf).filter((x) => x.c === 1 && Y.books.get(x.b).intro);
  const hero = h(
    'section',
    { class: 'hero day-hero' },
    grainArt(),
    h(
      'div',
      { class: 'hero-in' },
      h('div', { class: 'hero-tools' }, h('a', { class: 'pill', href: '#/y/cal' }, icon('cal'), '도장 달력'), h('a', { class: 'pill', href: '#/y/alarm' }, icon('bell'), '알림')),
      h('p', { class: 'hero-date', text: `${dateLabel(date)}${date === localToday() ? '' : date > localToday() ? ', 미리 보기' : ', 지난 말씀'}` }),
      h('h1', { class: 'hero-ref' }, yearRefs(date).map((r) => h('span', { text: r }))),
      guide ? h('p', { class: 'hero-title', text: guide.t }) : null,
      weekRow(date),
    ),
  );
  const list = h(
    'ol',
    { class: 'steps' },
    steps.map((s, i) =>
      h('li', {}, h(s.off ? 'div' : 'a', { class: `step${s.on ? ' on' : ''}${next && next.key === s.key ? ' next' : ''}${s.off ? ' off' : ''}`, href: s.off ? false : `#/y/${date}/${s.key}` }, h('span', { class: 'step-n' }, s.on ? icon('tick') : String(i + 1)), h('span', { class: 'step-text' }, h('strong', { text: s.title }), h('span', { text: s.sub })), s.off ? null : icon('next'))),
    ),
  );
  app.replaceChildren(
    h(
      'div',
      { class: 'day' },
      hero,
      h(
        'section',
        { class: 'day-side' },
        !yearPreview() || localToday() >= yearOpenAt() ? null : h('p', { class: 'notice', text: `관리자 미리 보기예요. 다른 분들께는 ${dateLabel(yearOpenAt())}에 열려요.` }),
        missed.length ? h('a', { class: 'notice soft', href: '#/y/cal' }, h('strong', { text: '밀려도 괜찮아요' }), h('span', { text: `오늘 것부터 읽고, 지난 ${missed.length}일은 천천히 채워요` })) : null,
        list,
        h('a', { class: 'btn primary big wide', href: `#/y/${date}/${cta[1]}`, text: cta[0] }),
        auth.user ? null : h('p', { class: 'meta hint' }, '읽고 듣고 퀴즈를 푸는 건 바로 할 수 있어요. 도장과 노트는 ', h('button', { type: 'button', class: 'link', onclick: openAccountSheet }, '로그인'), '하면 남아요.'),
        newBooks.map(bookIntro),
        mediaRows(date),
      ),
    ),
  );
}
function bookIntro(x) {
  const i = Y.books.get(x.b).intro;
  return h('section', { class: 'book-intro' }, h('h2', { text: `${x.name} 시작` }), h('p', { class: 'bi-sub', text: i.subtitle }), h('p', { text: i.text }), i.youtube ? h('button', { type: 'button', class: 'btn', onclick: () => startPlayback(i.youtube, `${x.name} 소개`) }, icon('play'), '짧은 소개 영상') : null);
}

/* ---------- 단계 화면의 머리 ---------- */
function stepHead(date, cur) {
  const at = YEAR_STEPS.findIndex(([k]) => k === cur);
  return h(
    'header',
    { class: 'step-head' },
    h('a', { class: 'back-menu', href: `#/y/${date}`, onclick: (e) => (e.preventDefault(), backToMenu(date)) }, icon('prev'), h('span', { text: '일독 메뉴' })),
    h('nav', { class: 'step-nav', 'aria-label': '오늘 순서' }, YEAR_STEPS.map(([k, t], i) => h('a', { href: `#/y/${date}/${k}`, 'aria-current': k === cur ? 'step' : false, class: i < at ? 'past' : '', onclick: (e) => (e.preventDefault(), stepTo(date, k)) }, h('span', { text: t })))),
    lookButton(),
  );
}
/** 단계에서 단계로는 기록을 쌓지 않고 바꿔서, 휴대폰 뒤로 가기를 누르면 언제나 일독 메뉴로 갑니다 */
function stepTo(date, step) {
  replaceTo(`#/y/${date}/${step}`);
}
function backToMenu(date) {
  if (navTrail.length > 1 && /^#\/y(\/\d{4}-\d{2}-\d{2})?$/.test(navTrail[navTrail.length - 2])) history.back();
  else replaceTo(`#/y/${date}`);
}

/* ---------- 1. 알고 읽기 ---------- */
function eraLine(keys) {
  const on = new Set(keys.map((k) => eraOf(Number(k.split('.')[0]))));
  return h('ol', { class: 'eras', 'aria-label': '성경 이야기에서 지금 어디쯤' }, YEAR_ERAS.map((t, i) => h('li', { class: on.has(i) ? 'on' : '', 'aria-current': on.has(i) ? 'true' : false }, h('i', { 'aria-hidden': 'true' }), t)));
}
function guideChapter(x, headTag = 'h2') {
  const more = h('div', { class: 'gd-more', hidden: true }, (x.l || []).map((p) => h('p', { text: p })));
  const btn = h('button', { type: 'button', class: 'link', 'aria-expanded': 'false' }, '자세한 설명 보기');
  btn.addEventListener('click', () => {
    more.hidden = !more.hidden;
    btn.textContent = more.hidden ? '자세한 설명 보기' : '간단히 보기';
    btn.setAttribute('aria-expanded', String(!more.hidden));
  });
  return h('section', { class: 'gd-ch' }, h(headTag, { text: chapterOf(x.k).ref }), x.w ? h('p', { class: 'meta', text: x.w }) : null, h('p', { class: 'gd-s', text: x.s }), more, x.l && x.l.length ? btn : null, x.v && x.q ? h('div', { class: 'gd-look' }, h('strong', { text: `${x.v}을 눈여겨보세요` }), h('p', { text: x.q })) : null);
}
const wordList = (w) => (w && w.length ? h('section', { class: 'gd-words' }, h('h2', { text: '낯선 말' }), h('dl', {}, w.map(([a, b]) => h('div', {}, h('dt', { text: a }), h('dd', { text: b }))))) : null);
function renderGuide(date, guide) {
  if (!guide) return stepTo(date, 'read');
  patchRec((r) => (r.seen[date] = 1));
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page' },
      stepHead(date, 'guide'),
      h('div', { class: 'gd' }, h('h1', { text: guide.t }), eraLine(yearKeys(date)), yearKeys(date).map(chapterOf).filter((x) => x.c === 1 && Y.books.get(x.b).intro).map(bookIntro), h('div', { class: 'gd-list' }, guide.ch.map((x) => guideChapter(x))), wordList(guide.w)),
      h('footer', { class: 'step-foot' }, h('button', { type: 'button', class: 'btn big', onclick: () => (playChapters(date, doneOf(date).length ? yearKeys(date).find((k) => !doneOf(date).includes(k)) : yearKeys(date)[0]), stepTo(date, 'read')) }, icon('headphones'), '듣기'), h('button', { type: 'button', class: 'btn primary big grow', onclick: () => stepTo(date, 'read') }, '말씀 읽기')),
    ),
  );
}

/* ---------- 2. 말씀 읽기 ---------- */
function renderRead(date, guide, key) {
  const keys = yearKeys(date);
  let cur = keys.includes(key) ? key : keys.find((k) => !doneOf(date).includes(k)) || keys[0];
  let ver = savedVersion();
  const future = date > localToday();
  const tabs = h('div', { class: 'ch-tabs', role: 'group', 'aria-label': '오늘 읽을 장' });
  const vers = h('div', { class: 'vers', role: 'group', 'aria-label': '번역' });
  const text = h('article', { class: 'scripture', tabindex: '-1' });
  const side = h('aside', { class: 'rd-side', 'aria-label': '알고 읽기' });
  const foot = h('footer', { class: 'step-foot' });
  let token = 0;

  const drawTabs = () => {
    tabs.replaceChildren(...keys.map((k) => h('button', { type: 'button', 'data-ch': k, class: doneOf(date).includes(k) ? 'is-done' : '', 'aria-pressed': String(k === cur), onclick: () => show(k) }, chapterOf(k).ref, icon('tick'))));
    vers.replaceChildren(...READ_VERSIONS.map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String(v === ver), onclick: () => ((ver = v), store.set(READ_VER_KEY, v), drawTabs(), drawText()) }, label)));
  };
  const drawText = async () => {
    const my = ++token;
    text.className = `scripture${ver === 'NIV' ? ' en' : ''}`;
    if (!Y.texts.has(`${date}|${ver}`)) text.replaceChildren(h('p', { class: 'loading', text: '말씀을 불러오는 중…' }));
    let map;
    try {
      map = await loadText(date, ver);
    } catch (e) {
      if (my === token) text.replaceChildren(h('div', { class: 'empty' }, h('p', {}, h('strong', { text: '본문을 불러오지 못했어요.' })), h('p', { class: 'meta', text: '인터넷 연결을 확인하고 다시 눌러 주세요.' }), h('button', { class: 'btn', type: 'button', onclick: drawText }, '다시 불러오기')));
      return;
    }
    if (my !== token) return;
    const vs = map.get(cur);
    if (!vs) return text.replaceChildren(h('div', { class: 'empty' }, h('p', { text: `${chapterOf(cur).ref} 본문이 아직 준비되지 않았어요.` })));
    text.replaceChildren(h('h1', { class: 'sr-only', text: chapterOf(cur).ref }), ...vs.flatMap((v) => [v.head ? h('h2', { class: 'sc-head', text: v.head }) : null, h('p', { class: 'vs' }, h('sup', { text: v.to > v.n ? `${v.n}-${v.to}` : String(v.n) }), h('span', { text: v.text }))].filter(Boolean)), h('p', { class: 'meta sc-credit', text: READ_VERSIONS.find(([v]) => v === ver)[1] }));
  };
  const drawSide = () => {
    if (!guide) return side.replaceChildren(h('p', { class: 'meta', text: '이 날의 설명은 아직 준비하고 있어요.' }));
    const g = guide.ch.find((x) => x.k === cur);
    side.replaceChildren(h('p', { class: 'rd-side-t', text: guide.t }), eraLine([cur]), g ? guideChapter(g) : null, wordList(guide.w));
  };
  const drawFoot = () => {
    const done = doneOf(date);
    const rest = keys.filter((k) => !done.includes(k) && k !== cur);
    const nextKey = rest.find((k) => keys.indexOf(k) > keys.indexOf(cur)) || rest[0];
    const go = h('button', { type: 'button', class: 'btn primary big grow' });
    if (future) {
      go.disabled = true;
      go.textContent = `${dateLabel(date, false)}부터 읽음 표시를 할 수 있어요`;
    } else if (done.length === keys.length) {
      go.textContent = guide ? '퀴즈 풀기' : '일독 메뉴로';
      go.addEventListener('click', () => (guide ? stepTo(date, 'quiz') : backToMenu(date)));
    } else {
      const already = done.includes(cur);
      go.textContent = nextKey ? `${already ? '' : '다 읽었어요, '}${chapterOf(nextKey).ref}으로` : '다 읽었어요';
      go.addEventListener('click', async () => {
        go.disabled = true;
        const saving = already ? Promise.resolve({}) : markRead(date, cur);
        if (nextKey) {
          show(nextKey);
          return;
        }
        go.textContent = auth.user ? '도장을 찍는 중…' : '다 읽었어요';
        const r = await saving;
        announce(date, r);
        yearJustStamped = r.stamped ? { date, ...r } : null;
        if (location.hash.startsWith(`#/y/${date}/read`)) guide ? stepTo(date, 'quiz') : backToMenu(date);
      });
    }
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: () => playChapters(date, cur) }, icon('headphones'), '듣기'), go);
  };
  const show = (k) => {
    cur = k;
    drawTabs();
    drawText();
    drawSide();
    drawFoot();
    window.scrollTo(0, 0);
    text.focus({ preventScroll: true });
  };
  app.replaceChildren(h('div', { class: 'step-page rd' }, stepHead(date, 'read'), h('div', { class: 'rd-grid' }, h('div', { class: 'rd-main' }, h('div', { class: 'rd-bar' }, tabs, sizer()), vers, text, foot), side)));
  show(cur);
}
let yearJustStamped = null; // 방금 도장을 받았으면 퀴즈 화면에서 알려 줍니다

/* ---------- 3. 퀴즈 ---------- */
function renderYearQuiz(date, guide) {
  if (!guide) return backToMenu(date);
  const qs = guide.q;
  const picks = [];
  const ms = [];
  let i = 0;
  const body = h('div', { class: 'qz' });
  const foot = h('footer', { class: 'step-foot' });
  const chip = yearJustStamped && yearJustStamped.date === date ? '도장을 받았어요. 퀴즈도 가볍게 풀어 볼까요?' : '';
  const before = quizOf(date);

  const draw = () => {
    const x = qs[i];
    const t0 = performance.now();
    const why = h('div', { class: 'qz-why', role: 'status' });
    const nextBtn = h('button', { type: 'button', class: 'btn primary big grow', disabled: true, onclick: () => (++i < qs.length ? draw() : finish()) }, i + 1 < qs.length ? '다음 문제' : '결과 보기');
    const opts = h('div', { class: 'qz-opts' }, x.o.map((o, k) =>
      h('button', { type: 'button', class: 'qz-opt', onclick: (e) => {
        ms[i] = Math.round(performance.now() - t0);
        picks[i] = k;
        opts.querySelectorAll('button').forEach((b, j) => {
          b.disabled = true;
          if (j === x.a) b.append(h('b', { text: '정답' })), b.classList.add('right');
          else if (j === k) b.append(h('b', { text: '내 답' })), b.classList.add('mine');
        });
        why.classList.add('show', k === x.a ? 'ok' : 'no');
        why.replaceChildren(h('strong', { text: k === x.a ? '맞아요' : '아쉬워요' }), h('p', { text: x.y }));
        nextBtn.disabled = false;
        nextBtn.focus({ preventScroll: true });
        why.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } }, h('span', { text: o })),
    ));
    body.replaceChildren(h('div', { class: 'qz-q' }, h('p', { class: 'meta', text: `${qs.length}문제 가운데 ${i + 1}번째` }), i === 0 && chip ? h('p', { class: 'chip-note', text: chip }) : null, h('div', { class: 'qz-bar', 'aria-hidden': 'true' }, qs.map((_, k) => h('i', { class: k < i ? 'on' : k === i ? 'cur' : '' }))), h('h1', { text: x.q }), why), opts);
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: () => stepTo(date, 'think') }, '건너뛰기'), nextBtn);
    window.scrollTo(0, 0);
  };

  const finish = async () => {
    const oks = qs.map((x, k) => picks[k] === x.a);
    const right = oks.filter(Boolean).length;
    patchRec((r) => {
      const o = r.quiz[date];
      if (!o || right > o[0]) r.quiz[date] = [right, qs.length];
    });
    markQuestDone(dailyIdOf(date), right, qs.length);
    const gain = h('p', { class: 'meta', role: 'status', text: gameCanSave() ? '게임에 기록하는 중…' : '로그인하면 이 점수로 게임 달란트도 받을 수 있어요.' });
    const wrong = qs.map((x, k) => ({ x, k })).filter(({ k }) => !oks[k]);
    body.replaceChildren(
      h('div', { class: 'qz-q' }, h('p', { class: 'meta', text: '퀴즈를 마쳤어요' }), h('h1', { text: right === qs.length ? '모두 맞혔어요' : `${qs.length}문제 가운데 ${right}문제 맞았어요` }), gain),
      wrong.length ? h('ul', { class: 'qz-review' }, wrong.map(({ x }) => h('li', {}, h('strong', { text: x.q }), h('span', { text: `정답: ${x.o[x.a]}` }), h('span', { class: 'meta', text: x.y })))) : h('p', { class: 'qz-allok', text: '본문을 꼼꼼히 읽으셨네요. 이제 말씀을 내 생활에 옮겨 볼까요?' }),
    );
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: () => renderYearQuiz(date, guide) }, '다시 풀기'), h('button', { type: 'button', class: 'btn primary big grow', onclick: () => stepTo(date, 'think') }, '생각해 보기'));
    window.scrollTo(0, 0);
    if (!gameCanSave()) return;
    const r = await gameCall('game_quiz', { video_id: dailyIdOf(date), mc: picks, fb: [], wa: [], ms, order: qs.map((_, k) => k) });
    if (!gain.isConnected) return;
    if (!r.ok) gain.textContent = '점수는 이 기기에 남겼어요. 게임 달란트는 받지 못했어요.';
    else if (r.result.scored) gain.textContent = `게임에서 경험치 ${r.result.xp}, 달란트 ${numEul(r.result.talents)} 받았어요.`;
    else gain.textContent = before || r.result.already ? '게임 달란트는 처음 풀 때 한 번 받아요.' : '오늘 받을 수 있는 게임 점수를 모두 받았어요.';
  };
  app.replaceChildren(h('div', { class: 'step-page' }, stepHead(date, 'quiz'), body, foot));
  draw();
}

/* ---------- 4. 생각해 보기 ---------- */
function renderThink(date, guide) {
  if (!guide) return backToMenu(date);
  const n = noteBox(date);
  const areas = [0, 1].map((i) => {
    const status = h('span', { class: 'th-status', role: 'status' });
    const ta = h('textarea', { id: `th-${i}`, maxlength: String(NOTE_MAX), placeholder: auth.user ? '여기에 적어 보세요' : '로그인하면 노트를 적고 저장할 수 있어요', disabled: !auth.user || !n.ready });
    ta.value = n.fields[`qt.q.${i}`] || '';
    ta.addEventListener('input', () => saveNoteField(date, `qt.q.${i}`, ta.value, (t) => (status.textContent = t)));
    ta.addEventListener('blur', () => flushNote(date));
    return { ta, status, el: h('section', { class: 'th' }, h('label', { for: `th-${i}`, text: guide.th[i] }), ta, status) };
  });
  const fill = () => areas.forEach((a, i) => {
    a.ta.value = n.fields[`qt.q.${i}`] || '';
    a.ta.disabled = false;
  });
  if (auth.user && !n.ready) {
    areas[0].status.textContent = '노트를 불러오는 중…';
    loadNote(date).then(() => (fill(), (areas[0].status.textContent = '')), () => (areas[0].status.textContent = '노트를 불러오지 못했어요. 화면을 다시 열어 주세요.'));
  }
  const end = h('button', { type: 'button', class: 'btn primary big grow' }, '마치기');
  end.addEventListener('click', async () => {
    end.disabled = true;
    await flushNote(date);
    const len = [0, 1].reduce((s, i) => s + String(n.fields[`qt.q.${i}`] || '').trim().length, 0);
    if (auth.user && len >= 30 && !(gameState && gameState.reflects && gameState.reflects[dailyIdOf(date)])) {
      gameCall('game_reflect', { video_id: dailyIdOf(date) }).then((r) => r.ok && r.result && !r.result.already && toast(`묵상 노트로 경험치 ${r.result.xp}, 달란트 ${numEul(r.result.talents)} 받았어요`, 2800));
    }
    stampOf(date) ? stepTo(date, 'stamp') : backToMenu(date);
  });
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page' },
      stepHead(date, 'think'),
      h('div', { class: 'th-page' }, h('div', { class: 'th-top' }, h('h1', { text: '생각해 보기' }), h('p', { class: 'meta', text: '정답은 없어요. 떠오르는 대로 적어 보세요.' })), h('div', { class: 'th-grid' }, areas.map((a) => a.el)), h('p', { class: 'meta', text: auth.user ? '노트는 나만 볼 수 있고, 적는 대로 저장돼요.' : '' }, auth.user ? null : h('button', { type: 'button', class: 'link', onclick: openAccountSheet }, '로그인하고 노트 쓰기'))),
      h('footer', { class: 'step-foot' }, end),
    ),
  );
}

/* ---------- 도장 ---------- */
function renderStamp(date, guide) {
  if (!stampOf(date)) return replaceTo(`#/y/${date}`);
  const q = quizOf(date);
  const just = yearJustStamped && yearJustStamped.date === date ? yearJustStamped : null;
  const count = Object.keys(Y.schedule.days).filter((d) => stampOf(d)).length;
  const share = async () => {
    const text = [`성경일독 · ${dateLabel(date)}`, yearRef(date), guide ? `「${guide.t}」` : '', `${location.origin}${location.pathname.replace(/index\.html$/, '')}#/y/${date}`].filter(Boolean).join('\n');
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else copyText(text);
  };
  const next = addDays(date, 1);
  app.replaceChildren(
    h(
      'div',
      { class: 'stamp-page' },
      h('section', { class: 'hero stamp-hero' }, grainArt(), h('div', { class: 'hero-in' }, h('a', { class: 'icon-btn stamp-x', href: `#/y/${date}`, 'aria-label': '일독 메뉴로', onclick: (e) => (e.preventDefault(), backToMenu(date)) }, icon('close')), stampArt(date), h('h1', { text: count === 1 ? '첫 도장을 받았어요' : date === localToday() ? '오늘 도장을 받았어요' : `${dateLabel(date, false)} 도장이에요` }), h('p', { text: q ? `퀴즈 ${q[1]}문제 가운데 ${q[0]}문제 맞음` : guide ? guide.t : '' }))),
      h(
        'section',
        { class: 'stamp-side' },
        just && just.books && just.books.length ? h('p', { class: 'notice' }, h('strong', { text: `${withEul(just.books.join(', '))} 끝까지 읽었어요` }), h('span', { text: '도장 달력에 책 도장이 생겼어요.' })) : null,
        just && just.gain ? h('div', { class: 'stamp-game' }, h('span', { class: 'arch small' }, avatarNode(gameLook(), { size: 84, frame: false, mood: 'cheer' })), h('p', {}, h('strong', { text: '게임 도장도 함께 찍혔어요' }), h('br'), h('span', { class: 'meta', text: `경험치 ${just.gain.xp}, 달란트 ${numEul(just.gain.talents)} 받았어요.` }))) : null,
        h('div', { class: 'row-line' }, h('p', {}, h('strong', { text: '내일도 알려 드릴까요?' }), h('br'), h('span', { class: 'meta', text: '원하는 시각에 보내요' })), h('a', { class: 'btn', href: '#/y/alarm' }, '시각 고르기')),
        mediaRows(date),
        h('button', { type: 'button', class: 'btn wide', onclick: share }, '오늘 말씀 나누기'),
        h('a', { class: 'btn primary big wide', href: '#/y/cal' }, '도장 달력 보기'),
        yearKeys(next) && date < localToday() ? h('a', { class: 'meta next-day', href: `#/y/${next}` }, `다음 날 ${yearRef(next)}`) : null,
      ),
    ),
  );
  if (just) confetti(app.querySelector('.stamp-hero'), 24);
  yearJustStamped = null;
}

/* ---------- 도장 달력 ---------- */
function renderCalendar(ymArg) {
  const min = Y.schedule.first.slice(0, 7);
  const max = Y.schedule.last.slice(0, 7);
  const t = localToday();
  let ym = /^\d{4}-\d{2}$/.test(ymArg || '') ? ymArg : t.slice(0, 7);
  ym = ym < min ? min : ym > max ? max : ym;
  const move = (n) => {
    const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
    return d < min || d > max ? '' : d;
  };
  const len = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).getUTCDate();
  const cells = [...Array(dowOf(`${ym}-01`)).fill(null), ...Array.from({ length: len }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)];
  const arrow = (n, ic, label) => {
    const to = move(n);
    return h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, disabled: !to, onclick: () => replaceTo(`#/y/cal/${to}`) }, icon(ic));
  };
  const day = (d) => {
    if (!d) return h('span');
    if (!yearKeys(d)) return h('span', { class: 'cd off', text: String(Number(d.slice(8))) });
    const st = stampOf(d);
    const part = !st && doneOf(d).length;
    const cls = st ? (isLate(d) ? 'late' : 'ok') : d < t && auth.user && missed.has(d) ? 'miss' : d === t ? 'now' : '';
    return h('a', { class: `cd ${cls}${part ? ' part' : ''}${d === t ? ' today' : ''}`, href: `#/y/${d}`, 'aria-label': `${dateLabel(d)}, ${yearRef(d)}${st ? (isLate(d) ? ', 나중에 채움' : ', 읽음') : ''}`, text: String(Number(d.slice(8))) });
  };
  const missedList = missedDays();
  const missed = new Set(missedList);
  const books = bookProgress();
  const sum = (nt) => books.filter((b) => b.b >= 40 === nt).reduce((o, b) => ({ k: o.k + b.k, n: o.n + b.n }), { k: 0, n: 0 });
  const bar = (label, o) => h('div', { class: 'prog' }, h('div', {}, h('strong', { text: label }), h('span', { class: 'meta', text: `${o.n}장 가운데 ${o.k}장` })), h('div', { class: 'prog-bar', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(o.n), 'aria-valuenow': String(o.k) }, h('i', { style: `width:${((o.k / o.n) * 100).toFixed(1)}%` })));
  app.replaceChildren(
    h(
      'div',
      { class: 'cal-page' },
      h(
        'section',
        { class: 'cal' },
        h('div', { class: 'cal-head' }, h('a', { class: 'icon-btn', href: '#/y', 'aria-label': '일독 메뉴로', onclick: (e) => (e.preventDefault(), backToMenu(yearDefaultDay())) }, icon('prev')), h('h1', { text: `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월` }), h('div', {}, arrow(-1, 'prev', '지난달'), arrow(1, 'next', '다음 달'))),
        h('div', { class: 'cal-grid' }, DOW_SHORT.map((x) => h('span', { class: 'cal-dow', text: x })), cells.map(day)),
        h('ul', { class: 'cal-key' }, h('li', {}, h('i', { class: 'ok' }), '제때 읽음'), h('li', {}, h('i', { class: 'late' }), '나중에 채움'), h('li', {}, h('i', { class: 'miss' }), '아직')),
      ),
      h(
        'section',
        { class: 'cal-side' },
        auth.user ? null : h('div', { class: 'notice' }, h('strong', { text: '로그인하면 도장이 찍혀요' }), h('button', { type: 'button', class: 'btn', onclick: openAccountSheet }, '로그인')),
        missedList.length ? h('div', { class: 'notice row' }, h('p', {}, h('strong', { text: '밀려도 괜찮아요' }), h('br'), h('span', { text: `지난 ${missedList.length}일은 천천히 채워요` })), h('a', { class: 'btn primary', href: `#/y/${missedList[0]}` }, '채우기')) : null,
        bar('구약', sum(false)),
        bar('신약', sum(true)),
        h('h2', { text: `책 도장 ${books.filter((b) => b.full).length}권` }),
        h('ul', { class: 'books' }, books.map((b) => h('li', { class: b.full ? 'full' : b.k ? 'some' : '', title: b.name }, h('strong', { text: b.short }), h('span', { text: b.full ? '완독' : `${b.k}/${b.n}` })))),
      ),
    ),
  );
}

/* ---------- 알림 ---------- */
const pushReady = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const timeText = (hm) => {
  const [H, M] = hm.split(':').map(Number);
  return `${H < 12 ? '오전' : '오후'} ${H % 12 || 12}:${String(M).padStart(2, '0')}`;
};
async function renderAlarm() {
  const box = h('div', { class: 'narrow alarm' }, h('div', { class: 'cal-head' }, h('a', { class: 'icon-btn', href: '#/y', 'aria-label': '일독 메뉴로', onclick: (e) => (e.preventDefault(), backToMenu(yearDefaultDay())) }, icon('prev')), h('h1', { text: '성경일독 알림' })));
  const body = h('div', {}, h('p', { class: 'loading', text: '불러오는 중…' }));
  box.append(body);
  app.replaceChildren(box);
  const say = (title, sub, ...rest) => body.replaceChildren(h('div', { class: 'empty' }, h('p', {}, h('strong', { text: title })), sub ? h('p', { text: sub }) : null, ...rest));
  if (!auth.user) return say('로그인하면 알림을 받을 수 있어요.', '원하는 시각에 오늘 본문을 보내 드려요.', h('button', { type: 'button', class: 'btn primary', onclick: openAccountSheet }, '로그인'));
  const r = await notesCall('notes_alarm_get').catch((e) => ({ ok: false, error: String(e.message || e) }));
  if (!body.isConnected) return;
  if (!r.ok) return say(/알 수 없는/.test(r.error || '') ? '알림은 준비하고 있어요.' : '알림 설정을 불러오지 못했어요.', /알 수 없는/.test(r.error || '') ? '조금 뒤에 켤 수 있게 돼요.' : r.error);
  let st = r.alarm;
  const draw = async () => {
    const sub = pushReady() ? await navigator.serviceWorker.getRegistration().then((x) => x && x.pushManager.getSubscription()).catch(() => null) : null;
    const set = async (on, time) => {
      const x = await notesCall('notes_alarm_set', { on, time });
      if (!x.ok) return toast(x.error || '저장하지 못했어요.', 3000);
      st = x.alarm;
      toast(on ? `매일 ${timeText(st.time)}에 알려 드릴게요` : '알림을 껐어요', 2400);
      draw();
    };
    const input = h('input', { type: 'time', id: 'al-time', value: st.time, onchange: (e) => e.target.value && set(true, e.target.value) });
    const needApp = isIos() && !isStandalone();
    const device = !pushReady()
      ? h('p', { class: 'notice', text: needApp ? '아이폰과 아이패드는 이 사이트를 홈 화면에 추가한 뒤 그 아이콘으로 열어야 알림을 받을 수 있어요. 사파리의 공유 단추를 누르고 「홈 화면에 추가」를 고르세요.' : '이 브라우저에서는 알림을 받을 수 없어요. 다른 브라우저로 열어 주세요.' })
      : sub && Notification.permission === 'granted'
        ? h('p', { class: 'meta', text: '이 기기에서 알림을 받고 있어요.' })
        : h('div', { class: 'notice' }, h('p', { text: '알림을 받으려면 이 기기를 한 번 등록해 주세요.' }), h('button', { type: 'button', class: 'btn primary wide', onclick: async (e) => {
            e.target.disabled = true;
            try {
              await joinPush(st.key);
              if (!st.on) await set(true, st.time);
              toast('이 기기에서 알림을 받아요', 2400);
            } catch (err) {
              toast(String(err.message || err), 4200);
            }
            draw();
          } }, '이 기기에서 알림 받기'));
    body.replaceChildren(
      h(
        'section',
        { class: 'panel' },
        h('label', { class: 'switch-row' }, h('span', {}, h('strong', { text: '매일 알림' }), h('span', { class: 'meta', text: st.on ? `매일 ${timeText(st.time)}에 오늘 본문을 보내요` : '꺼져 있어요' })), h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: st.on, onchange: (e) => set(e.target.checked, st.time) })),
        h('div', { class: 'times' }, [['06:30', '새벽 6:30'], ['07:00', '아침 7:00'], ['12:00', '점심 12:00'], ['21:00', '밤 9:00']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st.on && st.time === v), onclick: () => set(true, v) }, l))),
        h('div', { class: 'row-line' }, h('label', { for: 'al-time', text: '다른 시각' }), input),
        device,
        h('p', { class: 'meta', text: '토론토 시간이에요. 몇 분 늦게 도착할 수 있고, 그날 도장을 이미 받았으면 보내지 않아요.' }),
      ),
    );
  };
  draw();
}
async function joinPush(key) {
  if (!key) throw new Error('서버가 아직 알림을 준비하지 못했어요.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('알림이 막혀 있어요. 기기 설정에서 이 사이트의 알림을 허용해 주세요.');
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe().catch(() => {});
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const r = await notesCall('notes_alarm_device', { endpoint: sub.endpoint });
  if (!r.ok) throw new Error(r.error || '이 기기를 등록하지 못했어요.');
}

/* ---------- 첫 화면 ---------- */
async function renderHome() {
  document.title = '말씀결';
  if (!Y.schedule) app.replaceChildren(h('p', { class: 'loading', text: '불러오는 중…' }));
  try {
    await loadYear();
  } catch (e) {
    app.replaceChildren(errorBox('자료를 불러오지 못했어요.', e, renderHome));
    return;
  }
  const open = yearIsOpen();
  const date = open ? yearDefaultDay() : yearOpenAt();
  const guide = await loadGuide(date);
  if (location.hash.split('/')[1]) return;
  const stamped = stampOf(date);
  const hero = h(
    'section',
    { class: 'hero home-hero' },
    grainArt(),
    ribbonArt(),
    h('div', { class: 'hero-in' }, h('p', { class: 'hero-date', text: open ? dateLabel(date) : `${dateLabel(date)}에 시작해요` }), h('h1', { class: 'hero-ref' }, yearRefs(date).map((r) => h('span', { text: r }))), guide ? h('p', { class: 'hero-title', text: guide.t }) : null, open ? h('a', { class: 'btn primary big', href: '#/y' }, stamped ? '오늘 도장을 받았어요' : doneOf(date).length ? '이어서 읽기' : '오늘 말씀 읽기') : h('p', { class: 'meta', text: '2027년 한 해, 성경을 함께 읽어요.' })),
  );
  const st = auth.user ? gameState : null;
  const game = h(
    'section',
    { class: 'home-game' },
    h('h2', { text: '말씀 게임' }),
    h(
      'div',
      { class: 'hg-top' },
      h('a', { class: 'arch', href: st ? '#/g/closet' : '#/g', 'aria-label': st ? '옷장에서 갈아입기' : '말씀 게임' }, avatarNode(st ? st.look : { ...DEFAULT_LOOK, robe: 'robe_green', handR: 'staff', pet: 'pet_lamb' }, { size: 190, frame: false, mood: stamped ? 'cheer' : 'smile' })),
      st
        ? h('div', { class: 'hg-info' }, h('p', { class: 'hg-name' }, h('strong', { text: st.nick || '순례자' }), h('span', { text: `레벨 ${st.level}` })), progressBar(st.xp - levelXp(st.level), levelXp(st.level + 1) - levelXp(st.level), 'gm-bar-gold'), h('dl', {}, h('div', {}, h('dt', { text: '달란트' }), h('dd', { text: Number(st.talents).toLocaleString('ko-KR') })), h('div', {}, h('dt', { text: '연속 도장' }), h('dd', { text: `${st.streak}일` }))))
        : h('div', { class: 'hg-info' }, h('p', { text: '말씀을 읽고 퀴즈를 풀면 달란트가 쌓이고, 내 캐릭터를 꾸밀 수 있어요.' })),
    ),
    st ? h('p', { class: 'meta', text: '오늘 말씀을 읽으면 게임 도장도 함께 찍혀요.' }) : null,
    st ? h('a', { class: 'btn wide', href: '#/g' }, '말씀 게임 하러 가기') : h('button', { type: 'button', class: 'btn wide', onclick: openAccountSheet }, '로그인하고 시작하기'),
    open ? mediaRows(date) : null,
  );
  app.replaceChildren(h('div', { class: 'home' }, hero, game));
}
