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
const YN_BIBLE_API = 'https://ynchurch.com/ync/web/getBibleVerses/';
const READ_VERSIONS = [['KNKRV', '개역개정'], ['KSTNR', '표준새번역'], ['NIV', 'NIV']];
const READ_VER_KEY = 'sn-read-ver';
const YEAR_PREVIEW_KEY = 'sn-year-preview';

const Y = { schedule: null, lectures: {}, books: null, videos: null, index: null, loading: null, guides: new Map(), texts: new Map() };

/* ---------- 자료 ---------- */
const yearFetch = async (path, fresh = false) => {
  const r = await fetch(`${YEAR_DIR}${path}${fresh ? `?t=${Math.floor(Date.now() / 60000)}` : ''}`);
  if (!r.ok) throw new Error(`자료를 불러오지 못했어요 (${r.status})`);
  return r.json();
};
/** 본문표 · 책 소개 · 영상 · 설정을 한 번만 불러옵니다 */
function loadYear() {
  if (!Y.loading) {
    Y.loading = Promise.all([yearFetch('schedule.json'), yearFetch('books.json'), yearFetch('videos.json'), yearFetch('index.json', true), yearFetch('lectures.json', true).catch(() => ({}))])
      .then(([s, b, v, i, lec]) => {
        Y.lectures = lec;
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
/** 받침에 맞는 조사 「을 · 를」 */
const withEul = (w) => {
  const c = String(w).charCodeAt(String(w).length - 1) - 0xac00;
  return `${w}${c >= 0 && c < 11172 && c % 28 === 0 ? '를' : '을'}`;
};
const numEul = (n) => `${n}${/[2459]$/.test(String(n)) ? '를' : '을'}`;
/** 게임 퀘스트가 쓰는 모양으로 */
const yearQuizForGame = (g) => ({ multiple_choice: (g.q || []).map((x) => ({ question: x.q, options: x.o, answer_index: x.a, explanation: x.y })) });

/* ---------- 공개 ---------- */
const yearOpenAt = () => (Y.index && Y.index.openAt) || '2026-12-29';
const yearPreview = () => store.get(YEAR_PREVIEW_KEY, false) === true;
const yearIsOpen = () => localToday() >= yearOpenAt() || yearPreview();

/* ---------- 읽음 · 도장 기록 ---------- */
// 이 기기의 기록: { done: { 날짜: ['15.1'] }, stamp: { 날짜: 읽은날 }, wait: { 날짜: 1 } , quiz: { 날짜: [맞은수, 문제수] }, seen: { 날짜: 1 } }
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

/** 읽음 표시와 도장을 받을 수 있는 마지막 날: 내일까지 미리 */
const lastReadable = () => addDays(localToday(), 1);
const isAhead = (date) => date > localToday();
/** 장 하나를 읽음으로. 그날 본문을 모두 읽었으면 도장. → { stamped, books, events, error } */
async function markRead(date, key) {
  if (date > lastReadable()) throw new Error('읽음 표시는 내일 말씀까지 미리 할 수 있어요.');
  if (stampOf(date)) return { stamped: false, already: true };
  const before = auth.user ? bookProgress().filter((b) => b.full).map((b) => b.b) : [];
  patchRec((r) => {
    const s = new Set(r.done[date] || []);
    s.add(key);
    r.done[date] = [...s];
  });
  if (!auth.user) return { stamped: false, guestDone: allRead(date) };
  if (!allRead(date)) {
    saveNoteField(dailyIdOf(date), 'y.done', doneOf(date).join(','));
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
  if (!r.ok) return isAhead(date) ? { early: true } : { error: r.error }; // 미리 받은 도장은 서버가 아직 안 받아도 기기에 두었다가 그날 보냅니다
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

/* ---------- 성경 본문 ---------- */
const savedVersion = () => (READ_VERSIONS.some(([v]) => v === store.get(READ_VER_KEY, '')) ? store.get(READ_VER_KEY, '') : 'KNKRV');
/** 그날 본문 → Map('15.1' → [{ n, head, text }]). 번역마다 따로 */
async function loadText(date, version) {
  return fetchVerses(`${date}|${version}`, { readingDate: date.replace(/-/g, ''), queryList: [{}] }, version);
}
/** 고른 구절 하나 { k: '42.1', a: 8, b: 25 } */
async function loadPassage({ k, a, b }, version) {
  const [bookID, chapterNo] = k.split('.');
  const map = await fetchVerses(`${k}:${a}-${b}|${version}`, { queryList: [{ bookID: bookID.padStart(2, '0'), chapterNo: Number(chapterNo), wholeChapter: false, startVerseNo: a, endVerseNo: b }] }, version);
  return map.get(k) || [];
}
async function fetchVerses(id, query, version) {
  if (Y.texts.has(id)) return Y.texts.get(id);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(YN_BIBLE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accessLevel: 'PUBLIC', forTodayVerses: false, ...query, languageCode: 'KR', version }),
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
/** 곧 누를 만한 영상으로 재생기를 미리 준비 (사파리만. float.js) */
async function warmVideos(kind, arg) {
  try {
    await loadYear();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(arg || '') ? arg : localToday();
    if (kind === 'l') await loadLife().catch(() => {});
    const life = kind === 'l' && lifeVideo(date);
    const keys = yearKeys(date);
    warmFloat(life ? life.id : keys ? Y.videos[firstUnread(date)] || Y.videos[keys[0]] : '');
  } catch {
    /* 미리 준비하지 못하면 누를 때 만듭니다 */
  }
}
/** 그날 본문을 from 장부터 이어서. 한 장이 끝나면 읽음 표시 */
function playChapters(date, from) {
  const keys = yearKeys(date);
  const list = keys.map((k) => ({ id: Y.videos[k], k, title: `${chapterOf(k).ref} · 음원: 공동체성경읽기` })).filter((x) => ytId(x.id));
  if (!list.length) return toast('이 본문의 영상을 찾지 못했어요.');
  const at = Math.max(0, list.findIndex((x) => x.k === from));
  const [first, ...rest] = list.slice(at);
  startPlayback(first.id, first.title, {
    queue: rest,
    playlist: list,
    onEnd: async (vid) => {
      const hit = list.find((x) => x.id === vid);
      if (!hit || date > lastReadable() || doneOf(date).includes(hit.k)) return;
      const before = cardsNow();
      const r = await markRead(date, hit.k);
      const here = /^#\/y(\/|$)/.test(location.hash) && !/\/(quiz|think)/.test(location.hash);
      const scene = (r.stamped || r.guestDone) && here ? stampScene(date, r, '좋아요') : announce(date, r);
      if (here) renderYear(...yearArgs());
      await scene;
      if (here) showNewCards(before);
    },
  });
}
const firstUnread = (date) => yearKeys(date).find((k) => !doneOf(date).includes(k)) || yearKeys(date)[0];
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
/** 그날 장마다의 설교와 강의 (정해 둔 일곱 채널). 누르면 목록이 열려요 */
const lecturesOf = (date) => yearKeys(date).map((k) => ({ k, v: ((Y.lectures[k] && Y.lectures[k].v) || []).filter((x) => ytId(x.id)) })).filter((x) => x.v.length);
function lectureRow(date) {
  const all = lecturesOf(date);
  const n = all.reduce((s, x) => s + x.v.length, 0);
  if (!n) return null;
  const chs = [...new Set(all.flatMap((x) => x.v.map((v) => v.ch)))];
  return mediaRow('play', '본문 설교와 강의', `${n}편, ${chs.slice(0, 2).join(', ')}${chs.length > 2 ? ` 외 ${chs.length - 2}곳` : ''}`, () => openLectures(date), all.flatMap((x) => x.v.map((v) => v.id)));
}
/** 앞에 붙은 날짜와 빗금을 덜어 읽기 쉽게 */
const lecTitle = (t) => t.replace(/^\s*\d{4}[년.-]\s*\d{1,2}[월.-]\s*\d{1,2}일?\s*(?:\([^)]{1,3}\))?\s*[/|]?\s*/, '').replace(/\s*\/\s*/g, ', ').replace(/\s*\|\s*분당우리교회 새벽기도회$/, '');
function openLectures(date) {
  const close = openSheet(
    '본문 설교와 강의',
    h('ul', { class: 'lec' }, lecturesOf(date).map(({ k, v }) => {
      const list = v.map((x) => ({ id: x.id, title: `${x.t} · ${x.ch}` }));
      return h('li', {}, h('h3', { text: chapterOf(k).ref }), v.map((x, i) => mediaRow('play', lecTitle(x.t), `${x.ch}, ${x.m}분`, () => (close(), startPlayback(x.id, list[i].title, { queue: list.slice(i + 1), playlist: list })), x.id)));
    })),
  );
}
const musicRow = (m) => (m ? mediaRow('music', '기도하며 머물기', m.title, () => startPlayback(m.id, m.title), m.id) : null);
function mediaRows(date) {
  const s = sermonFor(date);
  const m = musicFor(date);
  const wait = !s && date === localToday() && dowOf(date) !== 0;
  return h(
    'div',
    { class: 'media-rows' },
    s ? mediaRow('play', s.label, s.sub, () => startPlayback(s.id, `${s.label} · ${yearRef(date)}`), s.id) : wait ? h('div', { class: 'media-row is-wait' }, h('span', { class: 'media-ic' }, icon('clock')), h('span', { class: 'media-text' }, h('strong', { text: '새벽설교' }), h('span', { text: '올라오면 여기에 나타나요' }))) : null,
    lectureRow(date),
    musicRow(m),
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
/** 다 읽었을 때: 도장이 내려와 쾅 찍힙니다. 단추를 누르면 끝나요 */
function stampScene(date, r, label) {
  return new Promise((done) => {
    document.querySelector('.stamp-scene')?.remove();
    const last = document.activeElement;
    const end = () => {
      if (!wrap.isConnected) return;
      wrap.remove();
      window.removeEventListener('hashchange', end);
      if (last && last.isConnected) last.focus({ preventScroll: true });
      done();
    };
    const books = r.books && r.books.length ? `${withEul(r.books.join(', '))} 끝까지 읽었어요.` : '';
    const msg = r.stamped ? (r.error ? '도장은 이 기기에 두었어요. 연결되면 저장할게요.' : books || `${yearRef(date)}, 끝까지 읽으셨네요.`) : '로그인하면 이 도장이 달력에 남아요.';
    const go = h('button', { type: 'button', class: 'btn primary big', onclick: end }, label);
    const wrap = h('div', { class: 'stamp-scene', role: 'dialog', 'aria-modal': 'true', 'aria-label': '도장을 받았어요' },
      h('div', { class: 'ss-card' },
        h('div', { class: 'ss-page' }, svgNode('<svg xmlns="http://www.w3.org/2000/svg" class="ss-burst" viewBox="0 0 400 400" aria-hidden="true"><g stroke-width="7" stroke-linecap="round">' + Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8 + 0.2; const [x, y] = [Math.cos(a), Math.sin(a)]; const [p, q] = i % 2 ? [150, 178] : [152, 194]; return `<path d="M${(200 + x * p).toFixed(1)} ${(200 + y * p).toFixed(1)}L${(200 + x * q).toFixed(1)} ${(200 + y * q).toFixed(1)}"/>`; }).join('') + '</g></svg>'), stampArt(date), h('strong', { class: 'ss-bang', 'aria-hidden': 'true', text: '쾅!' }), svgNode('<svg xmlns="http://www.w3.org/2000/svg" class="ss-tool" viewBox="0 0 240 300" aria-hidden="true"><path class="t1" d="M120 8c30 0 50 21 50 47 0 27-24 38-24 67v44H94v-44c0-29-24-40-24-67C70 29 90 8 120 8z"/><path class="t2" d="M98 40c4-10 12-16 22-17"/><path class="t3" d="M42 166h156a18 18 0 0 1 18 18v44H24v-44a18 18 0 0 1 18-18z"/><path class="t4" d="M24 228h192v24a10 10 0 0 1-10 10H34a10 10 0 0 1-10-10z"/></svg>')),
        h('div', { class: 'ss-text' }, h('h2', { text: r.stamped ? (date === localToday() ? '오늘 도장을 받았어요' : isAhead(date) ? '내일 도장을 미리 받았어요' : `${dateLabel(date, false)} 도장을 받았어요`) : isAhead(date) ? '내일 말씀까지 다 읽었어요' : '오늘 말씀을 다 읽었어요' }), h('p', { text: msg }), h('div', { class: 'row-center' }, go, r.stamped ? null : h('button', { type: 'button', class: 'btn big', onclick: () => (end(), openAccountSheet()) }, '로그인하기')))));
    document.body.append(wrap);
    window.addEventListener('hashchange', end);
    wrap.addEventListener('keydown', (e) => e.key === 'Escape' && end());
    setTimeout(() => navigator.vibrate && navigator.vibrate(60), 620); // 찍히는 순간 (되는 기기에서만)
    go.focus({ preventScroll: true });
  });
}
const weekRow = (date) => weekStrip(date, 'y', (d) => !!yearKeys(d), (d) => (stampOf(d) ? (isLate(d) ? 'late' : 'ok') : ''));
function weekStrip(date, base, has, state) {
  const start = addDays(date, -dowOf(date));
  const t = localToday();
  return h(
    'div',
    { class: 'week' },
    Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      const on = has(d);
      const st = state(d);
      const cls = ['wk', st, d === date ? 'cur' : '', d === t ? 'today' : ''].filter(Boolean).join(' ');
      const inner = [h('span', { class: 'wk-d', text: DOW_SHORT[i] }), h('span', { class: 'wk-n' }, st ? icon('tick') : String(Number(d.slice(8))))];
      const label = `${dateLabel(d)}${st ? ', 읽음' : ''}`;
      return on ? h('a', { class: cls, href: `#/${base}/${d}`, 'aria-label': label, 'aria-current': d === date ? 'date' : false }, inner) : h('span', { class: `${cls} off` }, inner);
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
  const guide = await loadGuide(date);
  if (location.hash !== at) return;
  if (auth.user) loadNote(dailyIdOf(date)).then((n) => {
    const done = String(n.fields['y.done'] || '').split(',').filter(Boolean);
    if (done.length && !stampOf(date)) patchRec((x) => (x.done[date] = [...new Set([...(x.done[date] || []), ...done])]));
    location.hash === at && (!b || b === 'read') && !stampOf(date) && doneOf(date).length && refreshProgress(date);
  }, () => {});
  if (b === 'guide' || b === 'read') {
    const deep = await loadDeep(date);
    if (location.hash !== at) return;
    return b === 'guide' ? renderGuide(date, guide, deep) : renderRead(date, guide, c, deep);
  }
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
  const n = noteBox(dailyIdOf(date));
  const q = quizOf(date);
  const wrote = !!(String(n.fields['qt.q.0'] || '').trim() || String(n.fields['qt.q.1'] || '').trim());
  const keys = yearKeys(date);
  const done = doneOf(date).length;
  return [
    { key: 'guide', on: !!rec().seen[date], title: '알고 읽기', sub: guide ? '무슨 이야기인지 1분만 먼저' : '설명을 준비하고 있어요', off: !guide },
    { key: 'read', on: allRead(date), title: '말씀 읽기', sub: allRead(date) ? '모두 읽었어요' : done ? `${keys.length}장 가운데 ${done}장 읽음` : `${['', '한', '두', '세', '네', '다섯', '여섯'][keys.length] || keys.length} 장, 읽거나 영상으로 보아요` },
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
      h('p', { class: 'hero-date', text: `${dateLabel(date)}${date === localToday() ? '' : date === lastReadable() ? ', 내일 말씀' : isAhead(date) ? ', 미리 보기' : ', 지난 말씀'}` }),
      h('h1', { class: 'hero-ref' }, yearRefs(date).map((r) => h('span', { text: r }))),
      guide ? h('p', { class: 'hero-title', text: guide.t }) : null,
      h('div', { class: 'hero-plays' }, h('button', { type: 'button', class: 'btn big hero-play', onclick: () => playChapters(date, firstUnread(date)) }, icon('play'), '말씀 영상 보기'), ytLink(yearKeys(date).map((k) => Y.videos[k]), 'hero-yt')),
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
        allRead(date) && date === localToday() && yearKeys(lastReadable()) && !allRead(lastReadable()) ? h('a', { class: 'btn wide', href: `#/y/${lastReadable()}` }, `내일 말씀 미리 읽기, ${yearRef(lastReadable())}`) : null,
        auth.user ? null : h('p', { class: 'meta hint' }, '읽고 듣고 퀴즈를 푸는 건 바로 할 수 있어요. 도장과 노트는 ', h('button', { type: 'button', class: 'link', onclick: openAccountSheet }, '로그인'), '하면 남아요.'),
        newBooks.map(bookIntro),
        mediaRows(date),
      ),
    ),
  );
}
function bookIntro(x) {
  const i = Y.books.get(x.b).intro;
  return h('section', { class: 'book-intro' }, h('h2', { text: `${x.name} 시작` }), h('p', { class: 'bi-sub', text: i.subtitle }), h('p', { text: i.text }), i.youtube ? h('button', { type: 'button', class: 'btn', onclick: () => startPlayback(i.youtube, `${x.name} 소개`) }, icon('play'), '짧은 소개 영상') : null, i.youtube ? ytLink(i.youtube) : null);
}

/* ---------- 단계 화면의 머리 ---------- */
const stepHead = (date, cur) => flowHead(YEAR_STEPS, cur, '일독 메뉴', `#/y/${date}`);
/** 단계 화면의 머리 (생명의 삶도 함께 씀): 메뉴로 · 단계들 · 보기 설정 */
function flowHead(steps, cur, menuName, base) {
  const at = steps.findIndex(([k]) => k === cur);
  return h(
    'header',
    { class: 'step-head' },
    h('a', { class: 'back-menu', href: base, onclick: (e) => (e.preventDefault(), leaveFlow(base)) }, icon('prev'), h('span', { text: menuName })),
    h('nav', { class: 'step-nav', 'aria-label': '순서' }, steps.map(([k, t], i) => h('a', { href: `${base}/${k}`, 'aria-label': t, 'aria-current': k === cur ? 'step' : false, class: i < at ? 'past' : '', onclick: (e) => (e.preventDefault(), replaceTo(`${base}/${k}`)) }, h('span', { text: t })))),
    h('div', { class: 'tools' }, themeButton(), lookButton()),
  );
}
/** 단계에서 단계로는 기록을 쌓지 않고 바꿔서, 휴대폰 뒤로 가기를 누르면 언제나 메뉴로 갑니다 */
const stepTo = (date, step) => replaceTo(`#/y/${date}/${step}`);
const backToMenu = (date) => leaveFlow(`#/y/${date}`);
function leaveFlow(base) {
  const prev = navTrail[navTrail.length - 2] || '';
  if (prev === base || prev === base.replace(/\/[^/]*$/, '')) history.back();
  else replaceTo(base);
}

/* ---------- 1. 알고 읽기 ---------- */
const HALVES = ['o', 'n']; // 구약 · 신약
const halfOf = (k) => (Number(k.split('.')[0]) < 40 ? 'o' : 'n');
/** 처음 보이는 짧은 이야기 두 문단. 새벽에 만든 글이 있으면 그것, 없으면 장마다의 짧은 설명을 이어서 */
function storyOf(guide, deep, t) {
  const own = deep && deep.story && deep.story[t];
  if (own && own.length) return own;
  const ch = guide.ch.filter((x) => halfOf(x.k) === t);
  if (ch.length === 1) return [ch[0].s, (ch[0].l || [])[0]].filter(Boolean);
  const half = Math.ceil(ch.length / 2);
  return [ch.slice(0, half), ch.slice(half)].map((c) => c.map((x) => x.s).join(' ')).filter(Boolean);
}
/** 낯선 말 { o, n }. 나누어 적지 않은 옛 자료는 { all } */
function wordsOf(guide, deep) {
  if (deep && deep.words) return deep.words;
  const w = guide.w || [];
  return w.length && w.every((x) => x[2] === 'o' || x[2] === 'n') ? { o: w.filter((x) => x[2] === 'o'), n: w.filter((x) => x[2] === 'n') } : { all: w };
}
/** 낯선 말 목록. 한 줄 = [말, 뜻, 한자?] (한자는 뒤쪽 어느 칸에 있어도 됨) */
const hanOf = (x) => x.slice(2).find((s) => /\p{sc=Han}/u.test(s)) || '';
const wordList = (w) => (w && w.length ? h('section', { class: 'gd-words' }, h('h3', { text: '낯선 말' }), h('dl', {}, w.map((x) => h('div', {}, h('dt', {}, x[0], hanOf(x) ? h('span', { lang: 'ko-Hani', text: hanOf(x) }) : null), h('dd', { text: x[1] }))))) : null);
/** 장 하나의 자세한 설명. where: 'page' 알고 읽기 화면 · 'side' 읽는 화면 옆 칸 */
function guideChapter(x, deep, where = 'page') {
  const d = (deep && deep.ch && deep.ch[x.k]) || null;
  const set = SETTINGS[Number(x.k.split('.')[0])];
  const text = h('div', { class: 'gd-text' }, where === 'page' ? h('h2', { text: chapterOf(x.k).ref }) : null, h('p', { class: 'gd-when' }, h('strong', { text: (d && d.when) || x.w || set[0] })), h('p', { class: 'gd-s', text: x.s }), x.v && x.q ? h('div', { class: 'gd-look' }, h('strong', { text: `${x.v}을 눈여겨보세요` }), h('p', { text: x.q })) : null);
  const place = h('div', { class: 'gd-place' }, mapFigure(x.k, d), h('p', { class: 'meta gd-where', text: set[1] }));
  return h('section', { class: `gd-ch gd-${where}`, 'data-gd': x.k }, text, place, h('div', { class: `gd-more${d ? ' deep' : ''}` }, deepNodes(d, x.l || [])));
}
/** 「자세히 보기」 단추와, 누르면 열리는 칸. 안의 내용은 처음 열 때 만듭니다 */
function moreBlock(make) {
  const box = h('div', { class: 'gd-all', hidden: true });
  const btn = h('button', { type: 'button', class: 'btn gd-open', 'aria-expanded': 'false' }, icon('book'), h('span', { text: '자세히 보기' }));
  const set = (on) => {
    if (on && !box.firstChild) box.append(...[...make(), h('button', { type: 'button', class: 'btn gd-open', onclick: () => (set(false), btn.scrollIntoView({ block: 'center' })) }, icon('book'), h('span', { text: '간단히 보기' }))].filter(Boolean));
    box.hidden = !on;
    btn.lastChild.textContent = on ? '간단히 보기' : '자세히 보기';
    btn.setAttribute('aria-expanded', String(on));
  };
  btn.addEventListener('click', () => set(box.hidden));
  return [btn, box];
}
function renderGuide(date, guide, deep) {
  if (!guide) return stepTo(date, 'read');
  patchRec((r) => (r.seen[date] = 1));
  const keys = yearKeys(date);
  const words = wordsOf(guide, deep);
  const mine = (t) => keys.filter((k) => halfOf(k) === t);
  const refOf = (k) => chapterOf(k).ref;
  const halves = HALVES.filter((t) => mine(t).length);
  const story = halves.map((t) => h('section', { class: 'gd-half' }, h('h2', { text: mine(t).map(refOf).join(', ') }), storyOf(guide, deep, t).map((p) => h('p', { text: p })), wordList(words[t])));
  const all = moreBlock(() => {
    const at = new Map(guide.ch.map((x) => [x.k, guideChapter(x, deep)]));
    const groups = halves.map((t) => h('div', { class: 'gd-list' }, eraLine(mine(t), refOf), mine(t).map(chapterOf).filter((x) => x.c === 1 && Y.books.get(x.b).intro).map(bookIntro), mine(t).map((k) => at.get(k))));
    const go = (el) => el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // 단추를 누르면 그쪽 시대 줄부터 (한쪽에 장이 여럿이면 둘째 장부터는 그 장으로)
    const nav = h('nav', { class: 'gd-jump', 'aria-label': '바로 가기' }, halves.map((t, n) => mine(t).map((k, i) => h('button', { type: 'button', class: 'btn', onclick: () => go(i ? at.get(k) : groups[n]) }, refOf(k)))));
    return [keys.length > 1 ? nav : null, ...groups];
  });
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page' },
      stepHead(date, 'guide'),
      h('div', { class: 'gd gd-wide' }, h('h1', { text: guide.t }), h('div', { class: 'gd-halves' }, story), wordList(words.all), all),
      h('footer', { class: 'step-foot' }, quizStrip(dailyIdOf(date), guide.q, () => stepTo(date, 'quiz')), h('button', { type: 'button', class: 'btn big', onclick: () => (playChapters(date, firstUnread(date)), stepTo(date, 'read')) }, icon('play'), '영상 보기'), h('button', { type: 'button', class: 'btn primary big grow', onclick: () => stepTo(date, 'read') }, '말씀 읽기')),
    ),
  );
}
/** 읽는 화면 옆 칸: 그 장의 짧은 이야기, 누르면 나머지 모두 */
function guideAside(date, guide, deep, k) {
  const g = guide.ch.find((x) => x.k === k);
  const t = halfOf(k);
  const alone = yearKeys(date).filter((x) => halfOf(x) === t).length === 1;
  const story = alone || !g ? storyOf(guide, deep, t) : [g.s, (g.l || [])[0]].filter(Boolean);
  const words = wordsOf(guide, deep);
  return [h('p', { class: 'rd-side-t', text: guide.t }), h('section', { class: 'gd-ch gd-half' }, h('h2', { text: chapterOf(k).ref }), story.map((p) => h('p', { text: p })), wordList(words[t] || words.all)), ...moreBlock(() => [eraLine([k], (x) => chapterOf(x).ref), g ? guideChapter(g, deep, 'side') : null])];
}

/* ---------- 2. 말씀 읽기 ---------- */
function renderRead(date, guide, key, deep) {
  if (gameCanSave() && !gameState) ensureGameState(false).catch(() => {});
  const keys = yearKeys(date);
  let cur = keys.includes(key) ? key : keys.find((k) => !doneOf(date).includes(k)) || keys[0];
  let ver = savedVersion();
  const future = date > lastReadable();
  const tabs = h('div', { class: 'ch-tabs', role: 'group', 'aria-label': '오늘 읽을 장' });
  const vers = h('div', { class: 'vers', role: 'group', 'aria-label': '번역' });
  const view = scriptureView(dailyIdOf(date), { onVerse: (k, n) => side.openVerse(k, n) });
  const text = view.el;
  const side = sidePanel('알고 읽기', () => guideSide());
  const foot = h('footer', { class: 'step-foot' });
  let token = 0;

  const drawTabs = () => {
    tabs.replaceChildren(...keys.map((k) => h('button', { type: 'button', 'data-ch': k, class: doneOf(date).includes(k) ? 'is-done' : '', 'aria-pressed': String(k === cur), onclick: () => show(k) }, chapterOf(k).ref, icon('tick'))));
    vers.replaceChildren(...READ_VERSIONS.map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String(v === ver), onclick: () => ((ver = v), store.set(READ_VER_KEY, v), drawTabs(), drawText()) }, label)));
  };
  const drawText = async () => {
    const my = ++token;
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
    view.show([{ k: cur, verses: vs }], ver);
  };
  const guideSide = () => {
    if (!guide) return [h('p', { class: 'meta', text: '이 날의 설명은 아직 준비하고 있어요.' })];
    return guideAside(date, guide, deep, cur);
  };
  const drawSide = () => side.set([{ k: cur, a: 1, b: 999 }]);
  const drawFoot = () => {
    const done = doneOf(date);
    const rest = keys.filter((k) => !done.includes(k) && k !== cur);
    const nextKey = rest.find((k) => keys.indexOf(k) > keys.indexOf(cur)) || rest[0];
    const go = h('button', { type: 'button', class: 'btn primary big grow' });
    if (future) {
      go.disabled = true;
      go.textContent = `${dateLabel(addDays(date, -1), false)}부터 읽음 표시를 할 수 있어요`;
    } else if (done.length === keys.length) {
      go.textContent = guide ? '퀴즈 풀기' : '일독 메뉴로';
      go.addEventListener('click', () => (guide ? stepTo(date, 'quiz') : backToMenu(date)));
    } else {
      const already = done.includes(cur);
      go.textContent = nextKey ? `${already ? '' : '다 읽었어요, '}${chapterOf(nextKey).ref}으로` : '다 읽었어요';
      go.addEventListener('click', async () => {
        go.disabled = true;
        const before = cardsNow();
        const saving = already ? Promise.resolve({}) : markRead(date, cur);
        if (nextKey) {
          show(nextKey);
          showNewCards(before, '이어서 읽기');
          return;
        }
        go.textContent = auth.user ? '도장을 찍는 중…' : '다 읽었어요';
        const r = await saving;
        yearJustStamped = r.stamped ? { date, ...r } : null;
        if (r.stamped || r.guestDone) await stampScene(date, r, guide ? '퀴즈 풀러 가기' : '일독 메뉴로');
        if (location.hash.startsWith(`#/y/${date}/read`)) await showNewCards(before, '카드첩에 넣고 계속');
        if (location.hash.startsWith(`#/y/${date}/read`)) guide ? stepTo(date, 'quiz') : backToMenu(date);
      });
    }
    const strip = guide ? quizStrip(dailyIdOf(date), guide.q, () => stepTo(date, 'quiz')) : null;
    foot.replaceChildren(...[strip, h('button', { type: 'button', class: 'btn big', onclick: () => playChapters(date, cur) }, icon('play'), '영상 보기'), go].filter(Boolean));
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
  app.replaceChildren(h('div', { class: 'step-page rd' }, stepHead(date, 'read'), h('div', { class: 'rd-grid' }, h('div', { class: 'rd-main' }, h('div', { class: 'rd-bar' }, tabs, sizer()), h('div', { class: 'rd-sub' }, vers, side.shower, side.opener, view.listButton), text, foot), side.el)));
  show(cur);
}
let yearJustStamped = null; // 방금 도장을 받았으면 퀴즈 화면에서 알려 줍니다

/* ---------- 3. 퀴즈 ---------- */
function renderYearQuiz(date, guide) {
  if (!guide) return backToMenu(date);
  const before = quizOf(date);
  quizFlow(dailyIdOf(date), guide.q, {
    head: stepHead(date, 'quiz'),
    note: yearJustStamped && yearJustStamped.date === date ? '도장을 받았어요. 퀴즈도 가볍게 풀어 볼까요?' : '',
    allRight: '본문을 꼼꼼히 읽으셨네요. 이제 말씀을 내 생활에 옮겨 볼까요?',
    nextLabel: '생각해 보기',
    onSkip: () => stepTo(date, 'think'),
    onNext: () => stepTo(date, 'think'),
    onFinish: async ({ picks, ms, right, total, say }) => {
      patchRec((r) => {
        const o = r.quiz[date];
        if (!o || right > o[0]) r.quiz[date] = [right, total];
      });
      markQuestDone(dailyIdOf(date), right, total);
      if (!gameCanSave()) return say('로그인하면 이 점수로 게임 달란트도 받을 수 있어요.');
      say('게임에 기록하는 중…');
      const r = await gameCall('game_quiz', { video_id: dailyIdOf(date), mc: picks, fb: [], wa: [], ms, order: picks.map((_, k) => k) });
      if (!r.ok) say('점수는 이 기기에 남겼어요. 게임 달란트는 받지 못했어요.');
      else if (r.result.scored) say(`게임에서 경험치 ${r.result.xp}, 달란트 ${numEul(r.result.talents)} 받았어요.`);
      else say(before || r.result.already ? '게임 달란트는 처음 풀 때 한 번 받아요.' : '오늘 받을 수 있는 게임 점수를 모두 받았어요.');
    },
  });
}

/* ---------- 4. 생각해 보기 ---------- */
function renderThink(date, guide) {
  if (!guide) return backToMenu(date);
  const id = dailyIdOf(date);
  const end = h('button', { type: 'button', class: 'btn primary big grow' }, '마치기');
  end.addEventListener('click', async () => {
    end.disabled = true;
    await rewardReflect(id);
    stampOf(date) ? stepTo(date, 'stamp') : backToMenu(date);
  });
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page' },
      stepHead(date, 'think'),
      h('div', { class: 'th-page' }, h('div', { class: 'th-top' }, h('h1', { text: '생각해 보기' }), h('p', { class: 'meta', text: '정답은 없어요. 떠오르는 대로 적어 보세요.' })), questionNotes(id, guide.th), h('p', { class: 'meta', text: auth.user ? '노트는 나만 볼 수 있고, 적는 대로 저장돼요.' : '' }, auth.user ? null : h('button', { type: 'button', class: 'link', onclick: openAccountSheet }, '로그인하고 노트 쓰기'))),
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
  const near = nearCard(yearKeys(date));
  app.replaceChildren(
    h(
      'div',
      { class: 'stamp-page' },
      h('section', { class: 'hero stamp-hero' }, grainArt(), h('div', { class: 'hero-in' }, h('a', { class: 'icon-btn stamp-x', href: `#/y/${date}`, 'aria-label': '일독 메뉴로', onclick: (e) => (e.preventDefault(), backToMenu(date)) }, icon('close')), stampArt(date), h('h1', { text: count === 1 ? '첫 도장을 받았어요' : date === localToday() ? '오늘 도장을 받았어요' : isAhead(date) ? '내일 도장을 미리 받았어요' : `${dateLabel(date, false)} 도장이에요` }), h('p', { text: q ? `퀴즈 ${q[1]}문제 가운데 ${q[0]}문제 맞음` : guide ? guide.t : '' }))),
      h(
        'section',
        { class: 'stamp-side' },
        just && just.books && just.books.length ? h('p', { class: 'notice' }, h('strong', { text: `${withEul(just.books.join(', '))} 끝까지 읽었어요` }), h('span', { text: '책 도장과 인물 카드가 생겼어요.' }), h('a', { class: 'btn', href: '#/g/cards' }, '카드첩 보기')) : near ? h('div', { class: 'row-line' }, h('p', {}, h('strong', { text: nearText(near) }), h('br'), h('span', { class: 'meta', text: '한 권을 다 읽으면 인물 카드를 받아요' })), h('a', { class: 'btn', href: '#/g/cards' }, '카드첩')) : null,
        just && just.gain ? h('div', { class: 'stamp-game' }, h('span', { class: 'arch small' }, avatarNode(gameLook(), { size: 84, frame: false, mood: 'cheer' })), h('p', {}, h('strong', { text: '게임 도장도 함께 찍혔어요' }), h('br'), h('span', { class: 'meta', text: `경험치 ${just.gain.xp}, 달란트 ${numEul(just.gain.talents)} 받았어요.` }))) : null,
        h('div', { class: 'row-line' }, h('p', {}, h('strong', { text: '내일도 알려 드릴까요?' }), h('br'), h('span', { class: 'meta', text: '원하는 시각에 보내요' })), h('a', { class: 'btn', href: '#/y/alarm' }, '시각 고르기')),
        mediaRows(date),
        h('button', { type: 'button', class: 'btn wide', onclick: share }, '오늘 말씀 나누기'),
        h('a', { class: 'btn primary big wide', href: '#/y/cal' }, '도장 달력 보기'),
        yearKeys(next) && next <= lastReadable() && !stampOf(next) ? h('a', { class: isAhead(next) ? 'btn wide' : 'meta next-day', href: `#/y/${next}` }, isAhead(next) ? `내일 말씀 미리 읽기, ${yearRef(next)}` : `다음 날 ${yearRef(next)}`) : null,
      ),
    ),
  );
  if (just) confetti(app.querySelector('.stamp-hero'), 24);
  yearJustStamped = null;
}

/* ---------- 달력 틀 (생명의 삶도 함께 씀) ---------- */
/** day(날짜) → { href, cls, label } 또는 null(본문 없는 날) */
function monthGrid(ym, min, max, go, menu, menuLabel, day) {
  const move = (n) => {
    const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
    return d < min || d > max ? '' : d;
  };
  const arrow = (n, ic, label) => h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, disabled: !move(n), onclick: () => go(move(n)) }, icon(ic));
  const len = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).getUTCDate();
  const cells = [...Array(dowOf(`${ym}-01`)).fill(null), ...Array.from({ length: len }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)];
  return [
    h('div', { class: 'cal-head' }, h('a', { class: 'icon-btn', href: menu, 'aria-label': menuLabel }, icon('prev')), h('h1', { text: `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월` }), h('div', {}, arrow(-1, 'prev', '지난달'), arrow(1, 'next', '다음 달'))),
    h('div', { class: 'cal-grid' }, DOW_SHORT.map((x) => h('span', { class: 'cal-dow', text: x })), cells.map((d) => {
      if (!d) return h('span');
      const x = day(d);
      const n = String(Number(d.slice(8)));
      return x ? h('a', { class: `cd ${x.cls}`, href: x.href, 'aria-label': `${dateLabel(d)}, ${x.label}`, text: n }) : h('span', { class: 'cd off', text: n });
    })),
  ];
}

/* ---------- 도장 달력 ---------- */
function renderCalendar(ymArg) {
  const min = Y.schedule.first.slice(0, 7);
  const max = Y.schedule.last.slice(0, 7);
  const t = localToday();
  let ym = /^\d{4}-\d{2}$/.test(ymArg || '') ? ymArg : t.slice(0, 7);
  ym = ym < min ? min : ym > max ? max : ym;
  const day = (d) => {
    if (!yearKeys(d)) return null;
    const st = stampOf(d);
    const part = !st && doneOf(d).length;
    const cls = st ? (isLate(d) ? 'late' : 'ok') : d < t && auth.user && missed.has(d) ? 'miss' : d === t ? 'now' : '';
    return { href: `#/y/${d}`, cls: `${cls}${part ? ' part' : ''}${d === t ? ' today' : ''}`, label: `${yearRef(d)}${st ? (isLate(d) ? ', 나중에 채움' : ', 읽음') : ''}` };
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
        monthGrid(ym, min, max, (to) => replaceTo(`#/y/cal/${to}`), '#/y', '일독 메뉴로', day),
        h('ul', { class: 'cal-key' }, h('li', {}, h('i', { class: 'ok' }), '제때 읽음'), h('li', {}, h('i', { class: 'late' }), '나중에 채움'), h('li', {}, h('i', { class: 'miss' }), '아직')),
      ),
      h(
        'section',
        { class: 'cal-side' },
        auth.user ? null : h('div', { class: 'notice' }, h('strong', { text: '로그인하면 도장이 찍혀요' }), h('button', { type: 'button', class: 'btn', onclick: openAccountSheet }, '로그인')),
        missedList.length ? h('div', { class: 'notice row' }, h('p', {}, h('strong', { text: '밀려도 괜찮아요' }), h('br'), h('span', { text: `지난 ${missedList.length}일은 천천히 채워요` })), h('a', { class: 'btn primary', href: `#/y/${missedList[0]}` }, '채우기')) : null,
        bar('구약', sum(false)),
        bar('신약', sum(true)),
        h('div', { class: 'row-line' }, h('h2', { text: `책 도장 ${books.filter((b) => b.full).length}권` }), h('a', { class: 'btn', href: '#/g/cards' }, '카드첩 보기')),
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
  const life = await lifeCard();
  if (location.hash.split('/')[1]) return;
  const game = h(
    'section',
    { class: 'home-game' },
    life,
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
