// 관리 화면 (관리 비밀번호). #/admin · /edit[/<날짜>] · /media · /open
const ADMIN_TABS = [['', '오늘 상태'], ['edit', '내용 고치기'], ['media', '설교와 음악'], ['open', '공개 설정']];
const OLD_SERVER = '저장하려면 새 서버 코드가 필요해요. 구글 시트의 Apps Script 에 새 Code.gs 를 붙여 넣고 새 버전으로 배포해 주세요.';
let admInfo = null; // 서버의 설정과 마지막 실행

const admPost = async (action, payload = {}) => {
  const r = await adminPost({ action, password: storedPassword(), ...payload });
  if (!r.ok) throw new Error(/알 수 없는/.test(r.error || '') ? OLD_SERVER : r.error || '하지 못했어요.');
  return r;
};
/** 누르는 동안 잠그고, 안 되면 까닭을 알려 주는 단추 */
function admButton(label, fn, cls = 'btn') {
  const b = h('button', { type: 'button', class: cls }, label);
  b.addEventListener('click', async () => {
    b.disabled = true;
    const old = b.textContent;
    b.textContent = '잠시만요…';
    try {
      await fn();
    } catch (e) {
      toast(String(e.message || e), 6000);
    }
    b.textContent = old;
    b.disabled = false;
  });
  return b;
}
/** 유튜브 주소 또는 영상 ID → 영상 ID */
const videoIdOf = (v) => {
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})(?![\w-])/.exec(String(v || ''));
  return m ? m[1] : ytId(String(v || '').trim());
};
const SAVED = '저장했어요. 2~3분 뒤 사이트에 나타나요.';

async function renderAdmin(tab = '', arg = '') {
  document.title = '관리 · 말씀결';
  if (!storedPassword()) return admLogin();
  const at = location.hash;
  app.replaceChildren(h('p', { class: 'loading', text: '불러오는 중…' }));
  try {
    await loadYear();
    Y.index = await yearFetch('index.json', true);
  } catch (e) {
    app.replaceChildren(errorBox('자료를 불러오지 못했어요.', e, () => renderAdmin(tab, arg)));
    return;
  }
  admInfo = await admPost('year_get').catch((e) => ({ old: e.message === OLD_SERVER, error: String(e.message || e) }));
  if (location.hash !== at) return;
  const body = tab === 'edit' ? admEdit(arg) : tab === 'media' ? admMedia() : tab === 'open' ? admOpen() : admToday();
  app.replaceChildren(
    h(
      'div',
      { class: 'adm' },
      h('div', { class: 'row-line' }, h('h1', { text: '관리' }), h('button', { type: 'button', class: 'link', onclick: () => (forgetPassword(), store.set(YEAR_PREVIEW_KEY, false), (location.hash = '#/')) }, '관리 화면 나가기')),
      h('nav', { class: 'adm-tabs', 'aria-label': '관리 메뉴' }, ADMIN_TABS.map(([k, t]) => h('a', { href: `#/admin${k ? `/${k}` : ''}`, 'aria-current': k === (tab || '') ? 'page' : false }, t))),
      admInfo.old ? h('p', { class: 'notice alert', text: OLD_SERVER }) : admInfo.error ? h('p', { class: 'notice alert', text: `서버 정보를 받지 못했어요. ${admInfo.error}` }) : null,
      await body,
    ),
  );
}
function admLogin() {
  const input = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': '관리 비밀번호', required: true });
  const msg = h('p', { class: 'meta', role: 'status' });
  const form = h('form', { class: 'panel' }, h('h1', { text: '관리' }), h('label', { class: 'field' }, h('span', { text: '관리 비밀번호' }), input), h('button', { class: 'btn primary big' }, '들어가기'), msg);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '확인하는 중…';
    const r = await adminPost({ action: 'check', password: input.value }).catch((x) => ({ ok: false, error: String(x.message || x) }));
    if (!r.ok) return (msg.textContent = r.error || '비밀번호가 맞지 않아요.');
    rememberPassword(input.value);
    store.set(YEAR_PREVIEW_KEY, true); // 여는 날 전이라도 이 기기에서는 미리 볼 수 있게
    renderAdmin(...location.hash.split('/').slice(2));
  });
  app.replaceChildren(h('div', { class: 'narrow' }, form));
}

/* ---------- 오늘 상태 ---------- */
async function admToday() {
  await loadLife().catch(() => null);
  const life = await fetch(`data/life/index.json?t=${Date.now()}`).then((r) => r.json()).catch(() => ({ days: [], left: 0, error: '' }));
  const t = localToday();
  const ai = Y.index.ai || {};
  const days = Array.from({ length: 9 }, (_, i) => addDays(t, i)).filter((d) => yearKeys(d));
  const missing = days.filter((d) => !yearHasGuide(d));
  const s = sermonFor(t);
  const run = admInfo.run || {};
  const make = (dates, force) => async () => {
    await admPost('sync_run', { daily: true, dates, force, daily_force: force });
    toast('만들기 시작했어요. 하루에 2~3분쯤 걸려요.', 3500);
  };
  return h(
    'div',
    {},
    h(
      'section',
      {},
      ai.error ? h('div', { class: 'notice alert' }, h('strong', { text: missing.length ? `AI가 멈췄어요. ${days.findIndex((d) => missing.includes(d))}일 뒤 내용부터 없어요.` : 'AI가 지난번에 만들지 못한 날이 있었어요.' }), h('span', { text: ai.error })) : null,
      h(
        'ul',
        { class: 'adm-list' },
        h('li', {}, h('div', {}, h('strong', { text: '오늘 내용' }), h('span', { class: 'meta', text: yearKeys(t) ? yearRef(t) : '본문표에 없는 날' })), h('span', { class: `adm-state${yearHasGuide(t) ? '' : ' no'}`, text: yearHasGuide(t) ? '준비됨' : '없음' })),
        h('li', {}, h('div', {}, h('strong', { text: s ? s.label : '오늘 설교' }), h('span', { class: 'meta', text: s ? s.sub : '아침 7시 15분, 8시, 10시 30분에 찾아요' })), h('span', { class: `adm-state${s ? '' : ' wait'}`, text: s ? '연결됨' : '아직' })),
        h('li', {}, h('div', {}, h('strong', { text: '마지막 AI 만들기' }), h('span', { class: 'meta', text: ai.at ? `${new Date(ai.at).toLocaleString('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}, ${ai.model || 'AI 없음'}` : '아직 기록이 없어요' })), h('span', { class: `adm-state${ai.error ? ' no' : ''}`, text: ai.error ? '문제 있음' : '정상' })),
        run.state && run.state !== 'unknown' ? h('li', {}, h('div', {}, h('strong', { text: '자동 실행' }), h('span', { class: 'meta', text: run.state === 'running' ? '지금 돌고 있어요' : run.updated_at ? new Date(run.updated_at).toLocaleString('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '' })), h('span', { class: `adm-state${run.state === 'failed' ? ' no' : run.state === 'running' ? ' wait' : ''}`, text: { running: '만드는 중', success: '정상', failed: '실패', none: '기록 없음' }[run.state] || run.state })) : null,
      ),
      missing.length ? admButton(`빠진 ${missing.length}일 만들기`, make(missing, false), 'btn primary big') : null,
    ),
    L.plan
      ? h('section', {}, h('h2', { text: '생명의 삶 묵상' }), life.error ? h('p', { class: 'notice alert', text: `지난번에 만들지 못한 것이 있어요. ${life.error}` }) : null, h('p', { class: 'meta', text: `묵상 ${life.days.length}일이 준비됐어요. 본문표는 ${dateLabel(L.plan.last)}까지 있어요.${life.left ? ` 묵상 ${life.left}개는 다음 실행 때 이어서 만들어요.` : ''}` }), h('ul', { class: 'adm-list' }, days.filter((d) => L.plan.days[d]).map((d) => {
          const on = life.days.includes(d);
          const go = (force) => async () => {
            if (force && !confirm(`${dateLabel(d)} 묵상을 지우고 새로 만들까요?`)) return;
            await admPost('sync_run', { life: true, daily: true, dates: [d], force, daily_force: force });
            toast('만들기 시작했어요. 2~3분쯤 걸려요.', 3500);
          };
          return h('li', {}, h('div', {}, h('strong', { text: dateLabel(d) }), h('span', { class: 'meta', text: lifeRef(d) })), h('span', { class: `adm-state${on ? '' : ' no'}`, text: on ? '준비됨' : '없음' }), on ? (admInfo.old ? null : admButton('다시 만들기', go(true))) : admButton('만들기', go(false)));
        })))
      : null,
    h('section', {}, h('h2', { text: '성경일독, 다가오는 날' }), h('ul', { class: 'adm-list' }, days.map((d) => h('li', {}, h('div', {}, h('strong', { text: dateLabel(d) }), h('span', { class: 'meta', text: yearRef(d) })), h('span', { class: `adm-state${yearHasGuide(d) ? '' : ' no'}`, text: yearHasGuide(d) ? '준비됨' : '없음' }), yearHasGuide(d) ? h('a', { class: 'btn', href: `#/admin/edit/${d}` }, '고치기') : admButton('만들기', make([d], false)))))),
  );
}

/* ---------- 내용 고치기 ---------- */
async function admEdit(arg) {
  const date = isDate(arg) && yearKeys(arg) ? arg : yearDefaultDay();
  const pick = h('input', { type: 'date', value: date, min: Y.schedule.first, max: Y.schedule.last, 'aria-label': '날짜', onchange: (e) => e.target.value && (location.hash = `#/admin/edit/${e.target.value}`) });
  Y.guides.delete(date);
  const g = await loadGuide(date);
  const remake = admButton('AI로 다시 만들기', async () => {
    if (g && !confirm(`${dateLabel(date)} 내용을 지우고 새로 만들까요?`)) return;
    await admPost('sync_run', { daily: true, dates: [date], force: true, daily_force: true });
    toast('만들기 시작했어요. 2~3분 뒤 이 화면을 다시 열어 보세요.', 4500);
  });
  const top = h('section', {}, h('div', { class: 'adm-row' }, pick, h('strong', { text: yearRef(date) })), h('div', { class: 'adm-row' }, remake, h('a', { class: 'btn', href: `#/y/${date}` }, '화면으로 보기')));
  if (!g) return h('div', {}, top, h('p', { class: 'notice', text: '이 날의 내용이 아직 없어요.' }));

  const field = (label, value, rows = 0) => {
    const el = rows ? h('textarea', { rows: String(rows) }) : h('input', { type: 'text' });
    el.value = value;
    return { el, node: h('label', { class: 'field' }, h('span', { text: label }), el), get: () => el.value.trim() };
  };
  const title = field('제목', g.t);
  const chs = g.ch.map((c) => ({ c, w: field('언제, 어디', c.w), s: field('짧은 설명', c.s, 3), l: field('자세한 설명 (문단 사이는 한 줄 비우기)', c.l.join('\n\n'), 8), v: field('눈여겨볼 절', c.v), q: field('살펴볼 것', c.q, 2) }));
  const words = field('낯선 말 (한 줄에 하나, 「말: 뜻」)', g.w.map((x) => `${x[0]}: ${x[1]}`).join('\n'), 6);
  const qs = g.q.map((x, i) => {
    const q = field(`${i + 1}번 문제`, x.q, 2);
    const opts = x.o.map((o, j) => {
      const t = h('input', { type: 'text', 'aria-label': `${i + 1}번 보기 ${j + 1}` });
      t.value = o;
      const r = h('input', { type: 'radio', name: `ans-${i}`, checked: j === x.a, 'aria-label': `보기 ${j + 1}이 정답` });
      return { t, r, node: h('div', { class: 'adm-opt field' }, r, t) };
    });
    const y = field('풀이', x.y, 2);
    return { node: h('div', { class: 'adm-q' }, q.node, opts.map((o) => o.node), y.node), get: () => ({ q: q.get(), o: opts.map((o) => o.t.value.trim()), a: opts.findIndex((o) => o.r.checked), y: y.get() }) };
  });
  const th = g.th.map((t, i) => field(`생각해 보기 ${i + 1}`, t, 3));
  const save = admButton('저장하기', async () => {
    const guide = {
      t: title.get(),
      ch: chs.map((x) => ({ k: x.c.k, w: x.w.get(), s: x.s.get(), l: x.l.get().split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean), v: x.v.get(), q: x.q.get() })),
      w: words.get().split('\n').map((l) => l.split(/:(.*)/s).map((p) => (p || '').trim())).filter((p) => p[0] && p[1]).map((p) => [p[0], p[1], ...((g.w.find((x) => x[0] === p[0]) || []).slice(2))]),
      q: qs.map((x) => x.get()),
      th: th.map((x) => x.get()),
    };
    await admPost('year_guide_save', { date, guide });
    Y.guides.set(date, guide);
    toast(SAVED, 3500);
  }, 'btn primary big');
  const sec = (name, open, ...kids) => h('details', { open }, h('summary', { text: name }), h('div', {}, kids));
  return h('div', {}, top, h('section', {}, title.node, chs.map((x) => sec(chapterOf(x.c.k).ref, false, x.w.node, x.s.node, x.l.node, x.v.node, x.q.node)), sec('낯선 말', false, words.node), sec(`퀴즈 ${qs.length}문제 (동그라미가 정답)`, true, qs.map((x) => x.node)), sec('생각해 보기', true, th.map((x) => x.node))), save);
}

/* ---------- 설교와 음악 ---------- */
function admMedia() {
  const set = admInfo.settings || {};
  const date = h('input', { type: 'date', value: localToday() < Y.schedule.first ? Y.schedule.first : localToday(), min: Y.schedule.first, max: Y.schedule.last, 'aria-label': '날짜' });
  const url = h('input', { type: 'url', placeholder: '유튜브 주소', 'aria-label': '유튜브 주소' });
  const now = h('p', { class: 'meta' });
  const showNow = () => {
    const s = sermonFor(date.value);
    now.textContent = s ? `지금: ${s.label}, ${s.sub}` : '이 날은 아직 연결된 설교가 없어요.';
  };
  date.addEventListener('change', showNow);
  showNow();
  const dawn = h('input', { type: 'url', placeholder: '비워 두면 토론토영락교회 새벽기도 재생목록', 'aria-label': '새벽기도 재생목록 주소' });
  dawn.value = set.dawn_playlist || '';
  const channels = h('textarea', { rows: '8', 'aria-label': '채널 이름' });
  channels.value = Y.index.channels.join('\n');
  const music = h('textarea', { rows: '12', 'aria-label': '음악 목록' });
  music.value = Y.index.music.map((m) => `https://youtu.be/${m[0]} ${m[1]}`).join('\n');
  return h(
    'div',
    {},
    h('section', {}, h('h2', { text: '그날 설교 직접 넣기' }), h('div', { class: 'adm-row' }, date, url), now, h('div', { class: 'adm-row' }, admButton('이 날에 넣기', async () => {
      if (!videoIdOf(url.value)) throw new Error('유튜브 주소를 넣어 주세요.');
      await admPost('daily_dawn_set', { date: date.value, url: url.value.trim() });
      url.value = '';
      toast(SAVED, 3500);
    }, 'btn primary'), admButton('지우고 다시 찾게 하기', async () => {
      await admPost('daily_dawn_set', { date: date.value, url: '' });
      toast('지웠어요. 다음 자동 찾기 때 다시 찾아요.', 3500);
    }), admButton('지금 새벽설교 찾기', async () => {
      await admPost('sync_run', { dawn: true });
      toast('찾기 시작했어요. 2분쯤 걸려요.', 3500);
    }))),
    h('section', {}, h('h2', { text: '새벽기도 재생목록' }), dawn, h('div', {}, admButton('저장하기', async () => {
      await admPost('year_set', { dawn_playlist: dawn.value.trim() });
      toast(SAVED, 3500);
    }))),
    h('section', {}, h('h2', { text: '새벽설교가 없는 날 찾을 채널' }), h('p', { class: 'meta', text: '유튜브 채널 이름을 한 줄에 하나씩 적어요. 이 채널들 안에서만 그날 본문 설교를 찾아요.' }), h('div', { class: 'field' }, channels), h('div', {}, admButton('저장하기', async () => {
      const list = channels.value.split('\n').map((x) => x.trim()).filter(Boolean);
      await admPost('year_set', { channels: list });
      Y.index.channels = list;
      toast(SAVED, 3500);
    }))),
    h('section', {}, h('h2', { text: `기도 음악 ${Y.index.music.length}곡` }), h('p', { class: 'meta', text: '한 줄에 하나씩, 주소 뒤에 한 칸 띄고 제목을 적어요. 날마다 차례로 나와요.' }), h('div', { class: 'field' }, music), h('div', {}, admButton('저장하기', async () => {
      const list = music.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const [u, ...t] = l.split(/\s+/);
        if (!videoIdOf(u)) throw new Error(`주소를 확인해 주세요: ${l.slice(0, 60)}`);
        return [videoIdOf(u), t.join(' ')];
      });
      if (!list.length) throw new Error('적어도 한 곡은 있어야 해요.');
      await admPost('year_set', { music: list });
      Y.index.music = list;
      toast(SAVED, 3500);
    }))),
  );
}

/* ---------- 공개 설정 ---------- */
function admOpen() {
  const set = admInfo.settings || {};
  const openAt = set.open_at || yearOpenAt();
  const isOpen = localToday() >= openAt;
  const date = h('input', { type: 'date', value: openAt, 'aria-label': '여는 날' });
  const model = h('input', { type: 'text', placeholder: 'gemini-3.8-flash', 'aria-label': 'AI 모델' });
  model.value = set.ai_model || '';
  const save = async (d) => {
    await admPost('year_set', { open_at: d });
    Y.index.openAt = d;
    toast(d <= localToday() ? '열었어요. 2~3분 뒤 모두에게 보여요.' : `${dateLabel(d)}에 열려요.`, 3500);
    renderAdmin('open');
  };
  return h(
    'div',
    {},
    h('section', {}, h('h2', { text: '성경일독 여는 날' }), h('p', { text: isOpen ? '지금 모두에게 열려 있어요.' : `${dateLabel(openAt)}에 저절로 열려요. 그 전에는 관리자만 볼 수 있어요.` }), h('div', { class: 'adm-row' }, date, admButton('이 날로 바꾸기', () => save(date.value)), isOpen ? null : admButton('지금 열기', async () => confirm('지금 모두에게 열까요?') && save(localToday()), 'btn primary'))),
    h('section', {}, h('h2', { text: '미리 보기' }), h('p', { class: 'meta', text: '이 기기에서는 여는 날 전에도 성경일독을 볼 수 있어요.' }), h('div', {}, h('a', { class: 'btn', href: '#/y' }, '성경일독 미리 보기'))),
    h('section', {}, h('h2', { text: 'AI 모델' }), h('p', { class: 'meta', text: '비워 두면 기본 모델을 써요. 지금 모델이 없어지거나 바뀌었을 때만 적어요.' }), h('div', { class: 'adm-row' }, model, admButton('저장하기', async () => {
      await admPost('year_set', { ai_model: model.value.trim() });
      toast('저장했어요. 다음에 만들 때부터 써요.', 3000);
    }))),
  );
}
