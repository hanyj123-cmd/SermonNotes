// 말씀 읽기 화면의 부품: 본문(형광펜 · 밑줄 · 메모) · 옆 칸(설명 · 매튜 헨리 · 절별 주석) · 퀴즈
// 성경일독(year.js)과 생명의 삶(life.js)이 함께 씁니다.

const isWide = () => matchMedia('(min-width: 1000px)').matches && document.documentElement.dataset.size !== '4';

/* ---------- 본문 ---------- */
/** id = 노트 번호(bible-… · life-…). onVerse(k, 절) = 절 번호를 눌렀을 때 */
function scriptureView(id, { onVerse = null } = {}) {
  const el = h('article', { class: 'scripture', tabindex: '-1' });
  const marks = createMarks(id, el);
  const show = (parts, ver) => {
    el.className = `scripture${ver === 'NIV' ? ' en' : ''}`;
    const many = parts.length > 1;
    el.replaceChildren(
      h('p', { class: 'mk-how' }, icon('highlighter'), '절을 누르면 형광펜, 밑줄, 메모를 남길 수 있어요. 글자를 길게 눌러 고르면 그 부분에만 돼요.'),
      ...parts.flatMap(({ k, verses }) => [
        many ? h('h2', { class: 'sc-ch', text: chapterOf(k).ref }) : h('h1', { class: 'sr-only', text: chapterOf(k).ref }),
        ...verses.flatMap((v) =>
          [
            v.head ? h('h3', { class: 'sc-head', text: v.head }) : null,
            h('p', { class: 'vs', 'data-v': `${k}:${v.n}` }, onVerse ? h('button', { type: 'button', class: 'vs-n', 'aria-label': `${v.n}절 주석`, onclick: () => onVerse(k, v.n) }, v.to > v.n ? `${v.n}-${v.to}` : String(v.n)) : h('sup', { class: 'vs-n', text: String(v.n) }), h('span', { class: 'vs-t', text: v.text })),
          ].filter(Boolean),
        ),
      ]),
      h('p', { class: 'meta sc-credit' }, READ_VERSIONS.find(([v]) => v === ver)[1], onVerse ? '. 절 번호를 누르면 그 절 주석이 열려요.' : ''),
    );
    marks.paint();
  };
  return { el, show, listButton: marks.listButton };
}

/* ---------- 주석 ----------
   허락을 받고 로그인한 사람에게만 보여 주는 글입니다. 파일은 잠겨 있고(scripts/comm-pack.mjs), 여는 열쇠는 로그인한 사람에게만 서버가 줍니다. */
const COMM = new Map();
const COMM_KEY = 'sn-comm';
let commKeyAsk = null;
const commFail = (code) => Object.assign(new Error(code), { code });
/** 열쇠: 이 기기에 둔 것 → 서버. fresh = 두었던 열쇠가 맞지 않을 때 다시 받기 */
async function commKey(fresh = false) {
  if (!auth.token) throw commFail('login');
  let raw = '';
  try {
    raw = fresh ? '' : localStorage.getItem(COMM_KEY) || '';
  } catch {
    /* 저장 불가 환경 */
  }
  if (!raw) {
    const r = await (commKeyAsk ||= notesCall('notes_comm_key').catch(() => ({ ok: false, offline: true })).finally(() => (commKeyAsk = null)));
    if (!r.ok || !r.key) throw commFail(r.code === 'auth' ? 'login' : r.code === 'forbidden' ? 'forbidden' : r.offline ? 'offline' : 'server');
    raw = r.key;
    try {
      localStorage.setItem(COMM_KEY, raw);
    } catch {
      /* 저장 불가 환경 */
    }
  }
  return crypto.subtle.importKey('raw', Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
}
async function loadComm(k) {
  if (!auth.token) throw commFail('login'); // 로그아웃한 뒤에는 열어 두었던 것도 보이지 않게
  if (COMM.has(k)) return COMM.get(k);
  if (typeof DecompressionStream === 'undefined') throw commFail('oldios');
  const key = await commKey();
  const r = await fetch(`data/comm/${k}.bin?v=1`).catch(() => null);
  if (!r) throw commFail('offline');
  if (r.status === 404) return null;
  if (!r.ok) throw commFail('offline');
  const buf = await r.arrayBuffer();
  const open = (x) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, x, buf.slice(12));
  const zip = await open(key).catch(async () => open(await commKey(true)).catch(() => Promise.reject(commFail('server'))));
  const c = JSON.parse(await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  COMM.set(k, c);
  return c;
}
const refText = (k, a, b) => `${chapterOf(k).c}:${a}${b > a ? `-${b}` : ''}`;
const COMM_WHY = {
  login: ['주석은 로그인하면 볼 수 있어요', '매튜 헨리 주석과 절별 주석이 본문 옆에 열려요.'],
  forbidden: ['이 계정으로는 주석을 볼 수 없어요', '허용된 구글 계정으로 다시 로그인해 주세요.'],
  server: ['주석을 준비하고 있어요', '곧 볼 수 있어요. 조금 뒤에 다시 열어 주세요.'],
  offline: ['주석을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요.'],
  oldios: ['이 기기에서는 주석을 열 수 없어요', '아이패드나 아이폰을 16.4보다 새 버전으로 업데이트하면 볼 수 있어요.'],
};
/** 문단 하나: 「1. (1) 첫째」 같은 번호와 절별 주석의 「낱말 -」 을 굵게 */
function commPara(kind, raw) {
  const t = raw.replace(/\(\*\s*,\s*/g, '(').replace(/\s?\(\*\s*\)/g, ''); // 원어 글자가 빠진 자리 「(* )」 지우기
  const m = /^([ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]\.?|[IVX]+\.|\d+\.|\(\d+\.?\)|\[\d+\.?\]|첫째|둘째|셋째|넷째|다섯째)\s*/.exec(t);
  if (m) return h('p', { class: /^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]/.test(m[1]) ? 'cm-1' : '' }, h('b', { text: m[1] }), ` ${t.slice(m[0].length)}`);
  const w = kind === 'v' && /^(?:•\s*)?(.{1,44}?)\s*(?:-{1,4}|―)\s+/.exec(t);
  if (w && !/[.?!]\s/.test(w[1])) return h('p', {}, h('b', { text: w[1] }), ` ${t.slice(w[0].length)}`);
  return h('p', { text: t.replace(/^•\s*/, '') });
}
/** segs = [{ k, a, b }] 가운데 kind('mh' 매튜 헨리 | 'v' 절별) 주석 */
async function commNodes(kind, segs) {
  const out = [];
  try {
    for (const s of segs) {
      const c = await loadComm(s.k);
      const intro = c && c[`${kind}0`];
      if (intro && !(s.a > 1)) out.push(h('details', { class: 'cm-intro' }, h('summary', { text: `${chapterOf(s.k).name} 전체 소개` }), intro.map((p) => commPara(kind, p))));
      for (const x of (c && c[kind]) || []) {
        if (x.b < s.a || x.a > s.b) continue;
        const ref = kind === 'v' && segs.length === 1 && x.b <= x.a ? `${x.a}절` : refText(s.k, x.a, Math.min(x.b, 200));
        out.push(h('section', { class: `cm cm-${kind}`, 'data-r': `${s.k}:${x.a}:${x.b}`, 'data-ref': ref }, h('h3', {}, h('span', { class: 'cm-ref', text: ref }), x.t ? ` ${x.t}` : ''), x.p.map((p) => commPara(kind, p))));
      }
    }
  } catch (e) {
    const [t, d] = COMM_WHY[e.code] || COMM_WHY.offline;
    return [h('div', { class: 'cm-none' }, h('strong', { text: t }), h('p', { text: d }), e.code === 'login' ? h('button', { type: 'button', class: 'btn primary', onclick: openAccountSheet }, '로그인하기') : null)];
  }
  const secs = out.filter((x) => x.matches('.cm'));
  if (!secs.length) return [h('p', { class: 'meta', text: '이 구절에는 이 주석이 없어요. 다른 주석을 눌러 보세요.' })];
  // 매튜 헨리는 한 단락이 길어서, 위에서 단락을 골라 바로 갈 수 있게 합니다
  if (kind === 'mh' && secs.length > 1) out.unshift(h('nav', { class: 'cm-jump', 'aria-label': '단락 고르기' }, secs.map((s) => h('button', { type: 'button', onclick: () => {
    const box = s.closest('.rd-side, .sheet');
    box.scrollTo({ top: s.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 70, behavior: 'smooth' });
  } }, s.dataset.ref))));
  out.push(h('p', { class: 'meta cm-credit', text: kind === 'mh' ? '매튜 헨리 주석. 허락을 받고 싣습니다.' : '절별 주석. 허락을 받고 싣습니다.' }));
  return out;
}

/** 넓은 화면에서는 본문 옆, 좁은 화면에서는 「주석」 단추로 여는 창 */
function sidePanel(firstLabel, firstContent) {
  const TABS = [['guide', firstLabel], ['mh', '매튜 헨리'], ['v', '절별 주석']];
  let segs = [];
  let tab = 'guide';
  let sheetTab = 'v';
  const box = h('div', { class: 'rd-side-in' });
  const seg = h('div', { class: 'side-tabs', role: 'group', 'aria-label': '옆 칸에 볼 것' });
  // 가로 화면에서 옆 칸 열고 닫기 (기본은 열림, 이 기기에 기억)
  const setOpen = (on) => {
    store.set('sn-side', on ? 1 : 0);
    el.closest('.rd-grid')?.classList.toggle('side-off', !on);
  };
  const hider = h('button', { type: 'button', class: 'side-hide', onclick: () => (setOpen(false), shower.focus({ preventScroll: true })) }, h('span', { text: '닫기' }), icon('next'));
  const shower = h('button', { type: 'button', class: 'mini-btn side-show', onclick: () => setOpen(true) }, icon('prev'), `${firstLabel} 열기`);
  const el = h('aside', { class: 'rd-side', 'aria-label': firstLabel }, h('div', { class: 'side-head' }, seg, hider), box);
  const drawSeg = (target, list, cur, pick) => target.replaceChildren(...list.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => pick(k) }, t)));
  const scrollTo = (root, scroller, k, n) => {
    // 그 절을 다루는 것 가운데 가장 좁은 것 (여러 절을 묶은 글보다 그 절만 다룬 글 먼저)
    const wide = (x) => { const [, a, b] = x.dataset.r.split(':').map(Number); return b - a; };
    const hit = [...root.querySelectorAll('.cm')].filter((x) => {
      const [kk, a, b] = x.dataset.r.split(':');
      return kk === k && Number(a) <= n && Number(b) >= n;
    }).sort((x, y) => wide(x) - wide(y))[0];
    if (!hit) return;
    scroller.scrollTo({ top: hit.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 70, behavior: 'smooth' });
    hit.classList.add('cm-hit');
    setTimeout(() => hit.classList.remove('cm-hit'), 2200);
  };
  let token = 0;
  const draw = async (at = null) => {
    const my = ++token;
    drawSeg(seg, TABS, tab, (k) => ((tab = k), (el.scrollTop = 0), draw()));
    el.dataset.tab = tab;
    if (tab === 'guide') return box.replaceChildren(...firstContent().filter(Boolean));
    if (!box.querySelector('.cm')) box.replaceChildren(h('p', { class: 'meta', text: '불러오는 중…' }));
    const nodes = await commNodes(tab, segs);
    if (my !== token) return;
    box.replaceChildren(...nodes);
    if (at) scrollTo(box, el, at[0], at[1]);
  };
  const openSheetAt = (kind, at = null) => {
    sheetTab = kind;
    const s = h('div', { class: 'side-tabs', role: 'group', 'aria-label': '주석 고르기' });
    const b = h('div', { class: 'cm-sheet' });
    const paint = async (to) => {
      drawSeg(s, TABS.slice(1), sheetTab, (k) => ((sheetTab = k), paint()));
      const nodes = await commNodes(sheetTab, segs);
      b.replaceChildren(...nodes);
      if (to) scrollTo(b, b.closest('.sheet'), to[0], to[1]);
    };
    openSheet('주석', s, b);
    paint(at);
  };
  const opener = h('button', { type: 'button', class: 'mini-btn only-narrow', onclick: () => openSheetAt(sheetTab) }, icon('book'), '주석');
  return {
    el,
    opener,
    shower,
    set(next) {
      el.closest('.rd-grid')?.classList.toggle('side-off', store.get('sn-side', 1) === 0);
      segs = next;
      if (tab !== 'guide') box.replaceChildren();
      el.scrollTop = 0;
      draw();
    },
    openVerse(k, n) {
      if (!isWide()) return openSheetAt('v', [k, n]);
      setOpen(true);
      tab = 'v';
      draw([k, n]);
    },
  };
}

/* ---------- 퀴즈 ---------- */
// 풀던 자리는 이 탭에 적어 둡니다: { sig, i 지금 문제, picks 고른 답, ms, done, off }. 다른 화면에 다녀와도 같은 문제가 그대로 있습니다.
const quizBox = (key) => `sn-quiz:${key}`;
const quizSig = (qs) => `${qs.length}|${qs[0].q}|${qs[qs.length - 1].q}`;
function quizLoad(key, qs) {
  try {
    const s = JSON.parse(sessionStorage.getItem(quizBox(key)) || 'null');
    return s && s.sig === quizSig(qs) && s.i >= 0 && s.i < qs.length && Array.isArray(s.picks) && Array.isArray(s.ms) ? s : null;
  } catch {
    return null;
  }
}
function quizSave(key, s) {
  try {
    sessionStorage.setItem(quizBox(key), JSON.stringify(s));
  } catch {
    /* 저장 불가 환경: 이 화면에서만 */
  }
}
/** 읽는 화면 아래에 풀던 문제를 보여 주는 줄 (누르면 퀴즈로). 풀던 것이 없으면 null */
function quizStrip(key, qs, go) {
  const s = qs && qs.length ? quizLoad(key, qs) : null;
  if (!s || s.done || s.off) return null;
  return h('button', { type: 'button', class: 'qz-strip', onclick: go }, h('span', {}, h('strong', { text: `풀던 퀴즈 ${s.i + 1}번` }), h('span', { text: qs[s.i].q })), h('b', { text: '퀴즈로 돌아가기' }));
}
/** 정답일 때 고른 답에서 꽃잎이 퍼집니다 */
function petals(host) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = h('span', { class: 'qz-petals', 'aria-hidden': 'true' }, Array.from({ length: 14 }, (_, k) => {
    const a = (k / 14) * Math.PI * 2 + 0.2;
    const d = 70 + (k % 3) * 34;
    return h('i', { class: `p${k % 4}`, style: `--x:${Math.round(Math.cos(a) * d * 1.7)}px;--y:${Math.round(Math.sin(a) * d)}px;--r:${k * 47}deg;animation-delay:${(k % 4) * 25}ms` });
  }));
  host.append(box);
  setTimeout(() => box.remove(), 1100);
}
/** key: 풀던 자리를 기억할 이름. qs = [{ q, o[4], a, y }]. o: { head, note, onSkip, onFinish(result) → 덧붙일 글, onNext, nextLabel } */
function quizFlow(key, qs, o) {
  const fresh = () => ({ sig: quizSig(qs), i: 0, picks: [], ms: [], done: false });
  const s = quizLoad(key, qs) || fresh();
  const save = () => quizSave(key, s);
  const body = h('div', { class: 'qz' });
  const foot = h('footer', { class: 'step-foot' });
  const hit = (k) => s.picks[k] === qs[k].a;
  /** k 번까지 이어서 맞힌 수 */
  const run = (k) => {
    let n = 0;
    while (k >= 0 && hit(k)) (n += 1), (k -= 1);
    return n;
  };
  const draw = () => {
    const i = s.i;
    const x = qs[i];
    const t0 = performance.now();
    const why = h('div', { class: 'qz-why', role: 'status' });
    const nextBtn = h('button', { type: 'button', class: 'btn primary big grow', disabled: true, onclick: () => {
      if (i + 1 >= qs.length) return finish(true);
      s.i = i + 1;
      save();
      draw();
    } }, i + 1 < qs.length ? '다음 문제' : '결과 보기');
    const bars = qs.map((_, k) => h('i', { class: k < i ? (hit(k) ? 'on' : 'on no') : k === i ? 'cur' : '' }));
    /** 고른 답 k 를 보여 줍니다. live = 방금 누름 (움직임과 소리) */
    const reveal = (k, live) => {
      const ok = k === x.a;
      [...opts.children].forEach((b, j) => {
        b.disabled = true;
        if (j === x.a) b.append(h('b', { text: '정답' })), b.classList.add('right');
        else if (j === k) b.append(h('b', { text: '내 답' })), b.classList.add('mine');
      });
      const n = ok ? run(i) : 0;
      why.classList.add('show', ok ? 'ok' : 'no');
      why.replaceChildren(h('strong', { text: n >= 3 ? `맞아요, ${n}문제 연속 정답` : ok ? '맞아요' : '아쉬워요' }), h('p', { text: x.y }));
      nextBtn.disabled = false;
      if (!live) return;
      opts.classList.add('live');
      why.classList.add('live');
      bars[i].classList.add(ok ? 'hit' : 'miss');
      sfx(ok ? 'right' : 'wrong');
      if (ok) petals(opts.children[k]);
      nextBtn.focus({ preventScroll: true });
      why.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const opts = h('div', { class: 'qz-opts' }, x.o.map((t, k) =>
      h('button', { type: 'button', class: 'qz-opt', onclick: () => {
        s.ms[i] = Math.round(performance.now() - t0);
        s.picks[i] = k;
        save();
        reveal(k, true);
      } }, h('span', { text: t })),
    ));
    body.replaceChildren(h('div', { class: 'qz-q' }, h('div', { class: 'qz-top' }, h('p', { class: 'meta', text: `${qs.length}문제 가운데 ${i + 1}번째` }), soundButton()), i === 0 && o.note ? h('p', { class: 'chip-note', text: o.note }) : null, h('div', { class: 'qz-bar', 'aria-hidden': 'true' }, bars), h('h1', { text: x.q }), why), opts);
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: () => ((s.off = true), save(), o.onSkip()) }, '건너뛰기'), nextBtn);
    if (Number.isInteger(s.picks[i])) reveal(s.picks[i], false);
    window.scrollTo(0, 0);
  };
  const finish = (first) => {
    const oks = qs.map((_, k) => hit(k));
    const right = oks.filter(Boolean).length;
    const all = right === qs.length;
    const gain = h('p', { class: 'meta', role: 'status' });
    const wrong = qs.filter((_, k) => !oks[k]);
    const top = h('div', { class: `qz-q${first ? ' qz-end' : ''}` }, h('p', { class: 'meta', text: '퀴즈를 마쳤어요' }), h('h1', { text: all ? '모두 맞혔어요' : `${qs.length}문제 가운데 ${right}문제 맞았어요` }), h('div', { class: 'qz-bar', 'aria-hidden': 'true' }, oks.map((ok) => h('i', { class: ok ? 'on' : 'on no' }))), gain);
    body.replaceChildren(
      top,
      wrong.length ? h('ul', { class: 'qz-review' }, wrong.map((x) => h('li', {}, h('strong', { text: x.q }), h('span', { text: `정답: ${x.o[x.a]}` }), h('span', { class: 'meta', text: x.y })))) : h('p', { class: 'qz-allok', text: o.allRight || '본문을 꼼꼼히 읽으셨네요.' }),
    );
    const again = () => (Object.assign(s, fresh()), save(), draw());
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: again }, '다시 풀기'), h('button', { type: 'button', class: 'btn primary big grow', onclick: o.onNext }, o.nextLabel));
    window.scrollTo(0, 0);
    if (!first) return; // 끝낸 결과를 다시 보는 중: 점수는 이미 남겼습니다
    s.done = true;
    save();
    sfx(all ? 'perfect' : 'done');
    if (all) confetti(body, 40);
    o.onFinish({ picks: [...s.picks], ms: [...s.ms], right, total: qs.length, say: (t) => gain.isConnected && (gain.textContent = t) });
  };
  app.replaceChildren(h('div', { class: 'step-page' }, o.head, body, foot));
  if (s.done) return finish(false);
  s.off = false;
  save();
  draw();
}
