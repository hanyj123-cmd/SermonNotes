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

/* ---------- 주석 ---------- */
const COMM = new Map();
async function loadComm(k) {
  if (!COMM.has(k)) {
    const r = await fetch(`data/comm/${k}.json?t=${Math.floor(Date.now() / 600000)}`).catch(() => null);
    if (!r || !r.ok) return null; // 아직 없는 장은 기억하지 않고 다음에 다시 찾습니다
    COMM.set(k, await r.json());
  }
  return COMM.get(k);
}
const refText = (k, a, b) => `${chapterOf(k).c}:${a}${b > a ? `-${b}` : ''}`;
/** segs = [{ k, a, b }] 가운데 kind('mh' 매튜 헨리 | 'v' 절별) 주석 */
async function commNodes(kind, segs) {
  const out = [];
  let missing = 0;
  for (const s of segs) {
    const c = await loadComm(s.k);
    if (!c || !c[kind]) {
      missing++;
      continue;
    }
    for (const x of c[kind]) {
      const over = !x.a; // 장 전체를 여는 글
      if (over ? s.a > 1 : x.b < s.a || x.a > s.b) continue;
      out.push(h('section', { class: `cm cm-${kind}`, 'data-r': `${s.k}:${x.a || 0}:${x.b || 0}` }, h('h3', {}, over ? `${chapterOf(s.k).ref} 전체` : h('span', { class: 'cm-ref', text: kind === 'v' && segs.length === 1 && x.b <= x.a ? `${x.a}절` : refText(s.k, x.a, x.b) }), x.t && !over ? ` ${x.t}` : ''), x.p.map((p) => h('p', { text: p }))));
    }
  }
  if (!out.length) return [h('p', { class: 'meta', text: missing ? '이 본문의 주석은 아직 준비하고 있어요. 날마다 조금씩 채워져요.' : '이 구절의 주석이 없어요.' })];
  out.push(h('p', { class: 'meta cm-credit', text: kind === 'mh' ? '매튜 헨리(1662-1714)의 영어 주석을 AI가 쉬운 우리말로 간추려 옮겼어요.' : 'AI가 성경 본문과 매튜 헨리 주석을 바탕으로 썼어요. 깊이 공부할 때는 목사님과 주석책을 함께 참고하세요.' }));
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
  const el = h('aside', { class: 'rd-side', 'aria-label': firstLabel }, seg, box);
  const drawSeg = (target, list, cur, pick) => target.replaceChildren(...list.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => pick(k) }, t)));
  const scrollTo = (root, scroller, k, n) => {
    const hit = [...root.querySelectorAll('.cm')].find((x) => {
      const [kk, a, b] = x.dataset.r.split(':');
      return kk === k && Number(a) && Number(a) <= n && Number(b) >= n;
    });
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
    set(next) {
      segs = next;
      if (tab !== 'guide') box.replaceChildren();
      el.scrollTop = 0;
      draw();
    },
    openVerse(k, n) {
      if (!isWide()) return openSheetAt('v', [k, n]);
      tab = 'v';
      draw([k, n]);
    },
  };
}

/* ---------- 퀴즈 ---------- */
/** qs = [{ q, o[4], a, y }]. o: { head, note, onSkip, onFinish(result) → 덧붙일 글, onNext, nextLabel } */
function quizFlow(qs, o) {
  let picks = [];
  let ms = [];
  let i = 0;
  const body = h('div', { class: 'qz' });
  const foot = h('footer', { class: 'step-foot' });
  const draw = () => {
    const x = qs[i];
    const t0 = performance.now();
    const why = h('div', { class: 'qz-why', role: 'status' });
    const nextBtn = h('button', { type: 'button', class: 'btn primary big grow', disabled: true, onclick: () => (++i < qs.length ? draw() : finish()) }, i + 1 < qs.length ? '다음 문제' : '결과 보기');
    const opts = h('div', { class: 'qz-opts' }, x.o.map((t, k) =>
      h('button', { type: 'button', class: 'qz-opt', onclick: () => {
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
      } }, h('span', { text: t })),
    ));
    body.replaceChildren(h('div', { class: 'qz-q' }, h('p', { class: 'meta', text: `${qs.length}문제 가운데 ${i + 1}번째` }), i === 0 && o.note ? h('p', { class: 'chip-note', text: o.note }) : null, h('div', { class: 'qz-bar', 'aria-hidden': 'true' }, qs.map((_, k) => h('i', { class: k < i ? 'on' : k === i ? 'cur' : '' }))), h('h1', { text: x.q }), why), opts);
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: o.onSkip }, '건너뛰기'), nextBtn);
    window.scrollTo(0, 0);
  };
  const finish = () => {
    const oks = qs.map((x, k) => picks[k] === x.a);
    const right = oks.filter(Boolean).length;
    const gain = h('p', { class: 'meta', role: 'status' });
    const wrong = qs.filter((_, k) => !oks[k]);
    body.replaceChildren(
      h('div', { class: 'qz-q' }, h('p', { class: 'meta', text: '퀴즈를 마쳤어요' }), h('h1', { text: right === qs.length ? '모두 맞혔어요' : `${qs.length}문제 가운데 ${right}문제 맞았어요` }), gain),
      wrong.length ? h('ul', { class: 'qz-review' }, wrong.map((x) => h('li', {}, h('strong', { text: x.q }), h('span', { text: `정답: ${x.o[x.a]}` }), h('span', { class: 'meta', text: x.y })))) : h('p', { class: 'qz-allok', text: o.allRight || '본문을 꼼꼼히 읽으셨네요.' }),
    );
    const again = () => ((picks = []), (ms = []), (i = 0), draw());
    foot.replaceChildren(h('button', { type: 'button', class: 'btn big', onclick: again }, '다시 풀기'), h('button', { type: 'button', class: 'btn primary big grow', onclick: o.onNext }, o.nextLabel));
    window.scrollTo(0, 0);
    o.onFinish({ picks, ms, right, total: qs.length, say: (t) => gain.isConnected && (gain.textContent = t) });
  };
  app.replaceChildren(h('div', { class: 'step-page' }, o.head, body, foot));
  draw();
}
