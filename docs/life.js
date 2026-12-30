// 생명의 삶 묵상 — 짧은 본문 하나를 천천히: 말씀 → 묵상 도우미 → 질문과 적용 → 기도 → 퀴즈
//   #/l 오늘의 묵상 메뉴 · #/l/<날짜> · #/l/<날짜>/(read|help|think|pray|quiz) · #/l/cal[/<YYYY-MM>] 묵상 달력
// 자료: data/life/schedule.json(날짜별 본문) · g/<날짜>.json(도우미 · 질문 · 적용 · 기도 · 퀴즈). 여기 글은 모두 이 사이트에서 새로 만든 것입니다.
// 기록: 노트 life-YYYYMMDD — qt.q.0/1(질문) · ap.0~2(오늘 할 일) · lf.pray(기도함) · lf.qz(퀴즈 점수) · lf.done(마침) + 형광펜 · 밑줄 · 메모

const LIFE_STEPS = [['read', '말씀'], ['help', '묵상 도우미'], ['think', '질문과 적용'], ['pray', '기도'], ['quiz', '퀴즈']];
const L = { plan: null, videos: {}, loading: null, guides: new Map(), days: new Set(), daysFor: '' };
const lifeId = (date) => `life-${date.replace(/-/g, '')}`;

function loadLife() {
  if (!L.loading) {
    L.loading = Promise.all([loadYear(), fetch('data/life/schedule.json?t=' + Math.floor(Date.now() / 3600000)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`자료를 불러오지 못했어요 (${r.status})`)))), fetch('data/life/videos.json?t=' + Math.floor(Date.now() / 600000)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))])
      .then(([, plan, videos]) => ((L.videos = videos), (L.plan = plan)))
      .catch((e) => {
        L.loading = null;
        throw e;
      });
  }
  return L.loading;
}
async function loadLifeGuide(date) {
  if (!L.guides.has(date)) {
    const g = await fetch(`data/life/g/${date}.json?t=${Math.floor(Date.now() / 300000)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!g) return null;
    L.guides.set(date, g);
  }
  return L.guides.get(date);
}
/** '미가 4:6-5:1' → [{ k: '33.4', a: 6, b: 999 }, { k: '33.5', a: 1, b: 1 }] */
function lifeSegs(date) {
  const m = /^(.+?)\s*(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec((L.plan && L.plan.days[date]) || '');
  const book = m && [...Y.books.values()].find((b) => b.name === m[1].trim());
  if (!book) return [];
  const [c1, a, c2, b] = [Number(m[2]), Number(m[3]), Number(m[4] || m[2]), Number(m[5] || m[3])];
  return Array.from({ length: c2 - c1 + 1 }, (_, i) => ({ k: `${book.b}.${c1 + i}`, a: i ? 1 : a, b: c1 + i === c2 ? b : 999 }));
}
const lifeRef = (date) => (L.plan && L.plan.days[date]) || '';
/* 영상: 날마다의 생명의 삶 큐티(CGN) · 본문이 든 장 전체(공동체성경읽기) */
const lifeVideo = (date) => (L.videos[date] && ytId(L.videos[date].id) ? L.videos[date] : null);
const playLife = (date) => startPlayback(lifeVideo(date).id, `생명의 삶 ${dateLabel(date, false)} · ${lifeRef(date)} · CGN`);
function playLifeChapters(date) {
  const list = lifeSegs(date).map((s) => ({ id: Y.videos[s.k], title: `${chapterOf(s.k).ref} · 음원: 공동체성경읽기` })).filter((x) => ytId(x.id));
  if (list.length) startPlayback(list[0].id, list[0].title, { queue: list.slice(1), playlist: list });
}
const lifeChapterRefs = (date) => lifeSegs(date).map((s) => chapterOf(s.k).ref).join(', ');
function lifeMedia(date) {
  const v = lifeVideo(date);
  return h(
    'div',
    { class: 'media-rows' },
    v ? null : date >= localToday() ? h('div', { class: 'media-row is-wait' }, h('span', { class: 'media-ic' }, icon('clock')), h('span', { class: 'media-text' }, h('strong', { text: '생명의 삶 영상' }), h('span', { text: 'CGN에 올라오면 여기에 나타나요' }))) : null,
    lifeSegs(date).length ? mediaRow('book', '성경 장 전체 영상', `${lifeChapterRefs(date)}, 공동체성경읽기`, () => playLifeChapters(date), lifeSegs(date).map((s) => Y.videos[s.k])) : null,
    musicRow(musicFor(date)),
  );
}
const lifeToday = () => {
  const t = localToday();
  return t > L.plan.last ? L.plan.last : t < L.plan.first ? L.plan.first : t;
};

/* ---------- 묵상한 날 ---------- */
const lifeCache = () => `sn-life:${auth.user ? auth.user.email : ''}`;
/** 노트 · 표시 · 체크를 하나라도 남긴 날 = 묵상한 날 */
async function loadLifeDays(onNew = null) {
  if (!auth.user) return (L.days = new Set());
  if (L.daysFor === auth.user.email) return L.days;
  L.days = new Set(store.get(lifeCache(), []));
  L.daysFor = auth.user.email;
  notesCall('notes_list').then((r) => {
    if (!r.ok) return;
    const n = L.days.size;
    r.items.forEach((x) => {
      const m = /^life-(\d{4})(\d{2})(\d{2})$/.exec(x.video_id);
      if (m) L.days.add(`${m[1]}-${m[2]}-${m[3]}`);
    });
    store.set(lifeCache(), [...L.days]);
    if (L.days.size !== n && onNew) onNew();
  }, () => {});
  return L.days;
}
function lifeMark(date) {
  if (!auth.user || L.days.has(date)) return;
  L.days.add(date);
  store.set(lifeCache(), [...L.days]);
}
document.addEventListener('sn:noted', (e) => {
  const m = /^life-(\d{4})(\d{2})(\d{2})$/.exec(e.detail);
  if (m) lifeMark(`${m[1]}-${m[2]}-${m[3]}`);
});

/* ---------- 라우트 ---------- */
async function renderLife(a, b) {
  document.title = '생명의 삶 묵상 · 말씀결';
  if (!L.plan) app.replaceChildren(h('p', { class: 'loading', text: '불러오는 중…' }));
  const at = location.hash;
  try {
    await loadLife();
  } catch (e) {
    return app.replaceChildren(errorBox('묵상 본문을 불러오지 못했어요.', e, () => renderLife(a, b)));
  }
  if (location.hash !== at) return;
  await loadLifeDays(() => location.hash === at && (!b || a === 'cal') && renderLife(a, b));
  if (a === 'cal') return renderLifeCalendar(b);
  const date = isDate(a) && L.plan.days[a] ? a : lifeToday();
  const guide = await loadLifeGuide(date);
  if (location.hash !== at) return;
  const need = b && b !== 'read';
  if (need && !guide) return replaceTo(`#/l/${date}`);
  if (b === 'read') return renderLifeRead(date, guide);
  if (b === 'help') return renderLifeHelp(date, guide);
  if (b === 'think') return renderLifeThink(date, guide);
  if (b === 'pray') return renderLifePray(date, guide);
  if (b === 'quiz') return renderLifeQuiz(date, guide);
  return renderLifeDay(date, guide);
}
const lifeHead = (date, cur) => flowHead(LIFE_STEPS, cur, '묵상 메뉴', `#/l/${date}`);
const lifeGo = (date, step) => replaceTo(`#/l/${date}/${step}`);
const bigNext = (label, fn) => h('button', { type: 'button', class: 'btn primary big grow', onclick: fn }, label);

/* ---------- 하루 메뉴 ---------- */
function lifeSteps(date, guide) {
  const f = noteBox(lifeId(date)).fields;
  const n = noteBox(lifeId(date));
  const ap = guide ? guide.ap.filter((_, i) => f[`ap.${i}`] === '1').length : 0;
  const wrote = !!(String(f['qt.q.0'] || '').trim() || String(f['qt.q.1'] || '').trim());
  const seen = store.get('sn-life-seen', {})[date] || {};
  return [
    { key: 'read', title: '말씀', sub: n.marks.length ? `표시 ${new Set(n.marks.map((m) => m.g)).size}개를 남겼어요` : '읽고, 칠하고, 주석도 보아요', on: !!seen.read },
    { key: 'help', title: '묵상 도우미', sub: guide ? '줄거리와 배경, 낯선 말' : '준비하고 있어요', on: !!seen.help, off: !guide },
    { key: 'think', title: '질문과 적용', sub: ap ? `오늘 할 일 ${guide.ap.length}가지 가운데 ${ap}가지 했어요` : wrote ? '노트를 적었어요' : guide ? '정답 없는 질문 두 가지, 오늘 해 볼 일' : '준비하고 있어요', on: wrote || ap > 0, off: !guide },
    { key: 'pray', title: '오늘을 여는 기도', sub: f['lf.pray'] ? '함께 기도했어요' : guide ? '소리 내어 따라 해 보세요' : '준비하고 있어요', on: !!f['lf.pray'] || !!seen.pray, off: !guide },
    { key: 'quiz', title: '말씀 퀴즈', sub: f['lf.qz'] ? `${f['lf.qz'].split('/')[1]}문제 가운데 ${f['lf.qz'].split('/')[0]}문제 맞음` : guide ? `가볍게 ${guide.q.length}문제` : '준비하고 있어요', on: !!f['lf.qz'] || !!seen.quiz, off: !guide },
  ];
}
function lifeSeen(date, step) {
  const all = store.get('sn-life-seen', {});
  all[date] = { ...all[date], [step]: 1 };
  const keep = Object.keys(all).sort().slice(-60);
  store.set('sn-life-seen', Object.fromEntries(keep.map((k) => [k, all[k]])));
}
function renderLifeDay(date, guide) {
  const id = lifeId(date);
  const draw = () => {
    const steps = lifeSteps(date, guide);
    const next = steps.find((s) => !s.on && !s.off);
    const cta = next ? { read: '말씀 읽기', help: '묵상 도우미 보기', think: '질문과 적용', pray: '기도하기', quiz: '퀴즈 풀기' }[next.key] : '말씀 다시 읽기';
    app.replaceChildren(
      h(
        'div',
        { class: 'day life-day' },
        h(
          'section',
          { class: 'hero day-hero' },
          grainArt(),
          h(
            'div',
            { class: 'hero-in' },
            h('div', { class: 'hero-tools' }, h('a', { class: 'pill', href: '#/l/cal' }, icon('cal'), '묵상 달력')),
            h('p', { class: 'hero-date', text: `${dateLabel(date)}${date === localToday() ? '' : date > localToday() ? ', 미리 보기' : ', 지난 묵상'}` }),
            h('h1', { class: 'hero-ref' }, h('span', { text: lifeRef(date).replace(/\s*\d+:.*$/, '') }), h('span', { text: (/\d+:.*$/.exec(lifeRef(date)) || [''])[0] })),
            guide ? h('p', { class: 'hero-title', text: guide.t }) : null,
            lifeVideo(date) ? h('div', { class: 'hero-plays' }, h('button', { type: 'button', class: 'btn big hero-play', onclick: () => playLife(date) }, icon('play'), '생명의 삶 영상 보기'), ytLink(lifeVideo(date).id, 'hero-yt')) : null,
            weekStrip(date, 'l', (d) => !!L.plan.days[d], (d) => (L.days.has(d) ? 'ok' : '')),
          ),
        ),
        h(
          'section',
          { class: 'day-side' },
          h('ol', { class: 'steps' }, steps.map((s, i) => h('li', {}, h(s.off ? 'div' : 'a', { class: `step${s.on ? ' on' : ''}${next === s ? ' next' : ''}${s.off ? ' off' : ''}`, href: s.off ? false : `#/l/${date}/${s.key}` }, h('span', { class: 'step-n' }, s.on ? icon('tick') : String(i + 1)), h('span', { class: 'step-text' }, h('strong', { text: s.title }), h('span', { text: s.sub })), s.off ? null : icon('next'))))),
          h('a', { class: 'btn primary big wide', href: `#/l/${date}/${next ? next.key : 'read'}`, text: cta }),
          lifeMedia(date),
          auth.user ? null : h('p', { class: 'meta hint' }, '형광펜과 밑줄은 이 기기에 바로 남아요. 노트와 체크, 다른 기기에서 이어 보기는 ', h('button', { type: 'button', class: 'link', onclick: openAccountSheet }, '로그인'), '하면 돼요.'),
        ),
      ),
    );
  };
  draw();
  const n = noteBox(id);
  const at = location.hash;
  if (auth.user && !n.ready) loadNote(id).then(() => location.hash === at && draw(), () => {});
}

/* ---------- 1. 말씀 ---------- */
const helpNodes = (date, guide) => (guide ? [h('p', { class: 'rd-side-t', text: guide.t }), h('section', { class: 'gd-ch' }, h('h2', { text: '줄거리' }), h('p', { class: 'md-t', text: guide.p })), h('section', { class: 'gd-ch' }, h('h2', { text: '묵상 길잡이' }), guide.g.map((p) => h('p', { class: 'md-t', text: p }))), wordList(guide.w)] : [h('p', { class: 'meta', text: '이 날의 묵상 도우미는 아직 준비하고 있어요.' })]);
function renderLifeRead(date, guide) {
  lifeSeen(date, 'read');
  const segs = lifeSegs(date);
  let ver = savedVersion();
  let token = 0;
  const vers = h('div', { class: 'vers', role: 'group', 'aria-label': '번역' });
  const view = scriptureView(lifeId(date), { onVerse: (k, n) => side.openVerse(k, n) });
  const side = sidePanel('묵상 도우미', () => helpNodes(date, guide));
  const draw = async () => {
    const my = ++token;
    vers.replaceChildren(...READ_VERSIONS.map(([v, label]) => h('button', { type: 'button', 'aria-pressed': String(v === ver), onclick: () => ((ver = v), store.set(READ_VER_KEY, v), draw()) }, label)));
    if (!view.el.firstChild) view.el.replaceChildren(h('p', { class: 'loading', text: '말씀을 불러오는 중…' }));
    try {
      const parts = await Promise.all(segs.map(async (s) => ({ k: s.k, verses: await loadPassage(s, ver) })));
      if (my !== token) return;
      if (!parts.some((p) => p.verses.length)) throw new Error('비어 있음');
      view.show(parts, ver);
    } catch {
      if (my === token) view.el.replaceChildren(h('div', { class: 'empty' }, h('p', {}, h('strong', { text: '본문을 불러오지 못했어요.' })), h('p', { class: 'meta', text: '인터넷 연결을 확인하고 다시 눌러 주세요.' }), h('button', { class: 'btn', type: 'button', onclick: draw }, '다시 불러오기')));
    }
  };
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page rd' },
      lifeHead(date, 'read'),
      h(
        'div',
        { class: 'rd-grid' },
        h(
          'div',
          { class: 'rd-main' },
          h('div', { class: 'rd-bar' }, h('strong', { class: 'rd-ref', text: lifeRef(date) }), sizer()),
          h('div', { class: 'rd-sub' }, vers, lifeVideo(date) ? h('button', { type: 'button', class: 'mini-btn wide-only', onclick: () => playLifeChapters(date) }, icon('play'), '장 전체') : null, side.shower, side.opener, view.listButton),
          view.el,
          h('footer', { class: 'step-foot' }, guide ? quizStrip(lifeId(date), guide.q, () => lifeGo(date, 'quiz')) : null, h('button', { type: 'button', class: 'btn big', onclick: () => (lifeVideo(date) ? playLife(date) : playLifeChapters(date)) }, icon('play'), lifeVideo(date) ? '영상 보기' : '장 전체 영상'), guide ? bigNext('묵상 도우미', () => lifeGo(date, 'help')) : bigNext('묵상 메뉴로', () => leaveFlow(`#/l/${date}`))),
        ),
        side.el,
      ),
    ),
  );
  side.set(segs);
  draw();
}

/* ---------- 2. 묵상 도우미 ---------- */
function renderLifeHelp(date, guide) {
  lifeSeen(date, 'help');
  app.replaceChildren(
    h('div', { class: 'step-page' }, lifeHead(date, 'help'), h('div', { class: 'gd' }, h('p', { class: 'meta', text: lifeRef(date) }), h('h1', { text: guide.t }), h('div', { class: 'gd-list life-help' }, h('section', { class: 'gd-look' }, h('strong', { text: '줄거리' }), h('p', { text: guide.p })), h('section', { class: 'gd-ch' }, h('h2', { text: '묵상 길잡이' }), guide.g.map((p) => h('p', { class: 'gd-s', text: p })))), wordList(guide.w)), h('footer', { class: 'step-foot' }, quizStrip(lifeId(date), guide.q, () => lifeGo(date, 'quiz')), bigNext('질문과 적용', () => lifeGo(date, 'think')))),
  );
}

/* ---------- 3. 질문과 적용 ---------- */
function renderLifeThink(date, guide) {
  const id = lifeId(date);
  const n = noteBox(id);
  const list = h('ul', { class: 'todo' });
  const draw = () =>
    list.replaceChildren(
      ...guide.ap.map((t, i) => {
        const on = n.fields[`ap.${i}`] === '1';
        return h('li', {}, h('label', { class: on ? 'on' : '' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => {
          if (!auth.user) {
            e.target.checked = false;
            return openAccountSheet();
          }
          saveNoteField(id, `ap.${i}`, e.target.checked ? '1' : '');
          lifeMark(date);
          e.target.closest('label').classList.toggle('on', e.target.checked);
          if (e.target.checked && guide.ap.every((_, j) => n.fields[`ap.${j}`] === '1')) toast('오늘 할 일을 모두 했어요', 2200);
        } }), h('span', { text: t })));
      }),
    );
  draw();
  if (auth.user && !n.ready) loadNote(id).then(draw, () => {});
  const next = bigNext('기도하기', async () => {
    next.disabled = true;
    if ([0, 1].some((i) => String(n.fields[`qt.q.${i}`] || '').trim())) lifeMark(date);
    rewardReflect(id);
    lifeGo(date, 'pray');
  });
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page' },
      lifeHead(date, 'think'),
      h(
        'div',
        { class: 'th-page life-think' },
        h('div', { class: 'th-top' }, h('h1', { text: '묵상 질문' }), h('p', { class: 'meta', text: auth.user ? '정답은 없어요. 노트는 나만 볼 수 있어요.' : '정답은 없어요.' }, auth.user ? null : h('button', { type: 'button', class: 'link', onclick: openAccountSheet }, '로그인하고 노트 쓰기'))),
        questionNotes(id, guide.th),
        h('section', { class: 'todo-box' }, h('h2', { text: '오늘 바로 해 볼 일' }), h('p', { class: 'meta', text: '하나라도 해 보고 표시해 주세요.' }), list),
      ),
      h('footer', { class: 'step-foot' }, next),
    ),
  );
}

/* ---------- 4. 기도 ---------- */
function renderLifePray(date, guide) {
  lifeSeen(date, 'pray');
  const id = lifeId(date);
  app.replaceChildren(
    h(
      'div',
      { class: 'step-page' },
      lifeHead(date, 'pray'),
      h('div', { class: 'pray' }, h('p', { class: 'meta', text: `${lifeRef(date)}, 오늘을 여는 기도` }), h('div', { class: 'media-rows pray-music' }, musicRow(musicFor(date))), h('div', { class: 'pray-text' }, guide.pr.map((t) => h('p', { text: t })))),
      h('footer', { class: 'step-foot' }, bigNext('아멘', () => {
        if (auth.user) saveNoteField(id, 'lf.pray', '1'), lifeMark(date);
        lifeGo(date, 'quiz');
      })),
    ),
  );
}

/* ---------- 5. 퀴즈 ---------- */
function renderLifeQuiz(date, guide) {
  const id = lifeId(date);
  const out = () => leaveFlow(`#/l/${date}`);
  quizFlow(id, guide.q, {
    head: lifeHead(date, 'quiz'),
    allRight: '오늘 말씀이 마음에 잘 담겼네요.',
    nextLabel: '묵상 마치기',
    onSkip: out,
    onNext: out,
    onFinish: ({ right, total, say }) => {
      lifeSeen(date, 'quiz');
      if (!auth.user) return say('로그인하면 묵상 기록이 달력에 남아요.');
      const old = Number((noteBox(id).fields['lf.qz'] || '0/1').split('/')[0]);
      if (right >= old) saveNoteField(id, 'lf.qz', `${right}/${total}`);
      lifeMark(date);
      say('묵상 달력에 남겼어요.');
    },
  });
}

/* ---------- 묵상 달력 ---------- */
function renderLifeCalendar(ymArg) {
  const min = L.plan.first.slice(0, 7);
  const max = L.plan.last.slice(0, 7);
  let ym = /^\d{4}-\d{2}$/.test(ymArg || '') ? ymArg : lifeToday().slice(0, 7);
  ym = ym < min ? min : ym > max ? max : ym;
  const days = Object.keys(L.plan.days).filter((d) => d.startsWith(ym));
  const t = localToday();
  const cal = monthGrid(ym, min, max, (to) => replaceTo(`#/l/cal/${to}`), '#/l', '묵상 메뉴로', (d) =>
    !L.plan.days[d] ? null : { href: `#/l/${d}`, cls: `${L.days.has(d) ? 'ok' : ''}${d === t ? ' today' : ''}`, label: `${lifeRef(d)}${L.days.has(d) ? ', 묵상함' : ''}` });
  app.replaceChildren(
    h(
      'div',
      { class: 'cal-page' },
      h('section', { class: 'cal' }, cal, h('ul', { class: 'cal-key' }, h('li', {}, h('i', { class: 'ok' }), '묵상한 날'))),
      h('section', { class: 'cal-side' }, auth.user ? h('p', { class: 'meta', text: '노트, 표시, 체크, 기도, 퀴즈 가운데 하나라도 남긴 날이 표시돼요.' }) : h('div', { class: 'notice' }, h('strong', { text: '로그인하면 묵상한 날이 표시돼요' }), h('button', { type: 'button', class: 'btn', onclick: openAccountSheet }, '로그인')), h('h2', { text: `${Number(ym.slice(5))}월 본문` }), h('ul', { class: 'life-list' }, days.map((d) => h('li', {}, h('a', { href: `#/l/${d}`, class: d === t ? 'today' : '' }, h('span', { text: `${Number(d.slice(8))}일 ${DOW_SHORT[dowOf(d)]}` }), h('strong', { text: lifeRef(d) }), L.days.has(d) ? icon('tick') : null))))),
    ),
  );
}

/* ---------- 첫 화면의 카드 ---------- */
async function lifeCard() {
  try {
    await loadLife();
  } catch {
    return null;
  }
  const d = lifeToday();
  const g = await loadLifeGuide(d);
  return h('a', { class: 'life-card', href: '#/l' }, h('span', { class: 'media-ic' }, icon('sprout')), h('span', { class: 'media-text' }, h('span', { text: '생명의 삶 묵상' }), h('strong', { text: lifeRef(d) }), g ? h('span', { text: g.t }) : null), icon('next'));
}
