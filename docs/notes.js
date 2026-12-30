// 개인 노트 (본인만 · 저절로 저장)
// 서버의 노트에 날짜마다 한 줄: 성경일독은 bible-YYYYMMDD, 생명의 삶 묵상은 life-YYYYMMDD
//   fields: qt.q.0 · qt.q.1 = 질문에 적은 글, y.done = 읽은 장, ap.0~2 = 오늘 할 일 체크, lf.* = 묵상 진행 / marks = 형광펜 · 밑줄 · 메모
const NOTES = new Map();
const recKey = () => (auth.user ? `sn-year:${auth.user.email}` : 'sn-year:guest');
const recArea = () => (auth.user ? localStorage : sessionStorage);

function noteBox(id) {
  const key = `${recKey()}|${id}`;
  if (!NOTES.has(key)) NOTES.set(key, { fields: {}, marks: [], ready: false, dirty: {}, timer: null, saving: null });
  return NOTES.get(key);
}
async function loadNote(id) {
  const n = noteBox(id);
  if (!auth.user || n.ready) return n;
  if (!n.loading) {
    n.loading = (async () => {
      const r = await notesCall('notes_get', { video_id: id });
      if (!r.ok) throw new Error(r.error || '노트를 불러오지 못했어요.');
      n.fields = { ...((r.note && r.note.fields) || {}), ...n.dirty };
      n.marks = (r.note && Array.isArray(r.note.marks) && r.note.marks) || [];
      n.ready = true;
    })().finally(() => (n.loading = null));
  }
  await n.loading;
  return n;
}
function saveNoteField(id, key, value, onStatus = null) {
  if (!auth.user) return;
  const n = noteBox(id);
  n.fields[key] = value;
  n.dirty[key] = value;
  if (onStatus) n.onStatus = onStatus;
  clearTimeout(n.timer);
  n.timer = setTimeout(() => flushNote(id), /^qt/.test(key) ? 1000 : 150);
}
async function flushNote(id) {
  const n = noteBox(id);
  clearTimeout(n.timer);
  if (n.saving) await n.saving;
  if (!Object.keys(n.dirty).length || !auth.user) return;
  const say = (t) => n.onStatus && n.onStatus(t);
  n.saving = (async () => {
    const sent = { ...n.dirty };
    try {
      await loadNote(id); // 다른 기기에서 적은 것을 덮어쓰지 않게 먼저 받아 합칩니다
      say('저장하는 중…');
      const r = await notesCall('notes_save', { video_id: id, fields: n.fields });
      if (!r.ok) throw new Error(r.error || '저장하지 못했어요.');
      Object.keys(sent).forEach((k) => n.dirty[k] === sent[k] && delete n.dirty[k]);
      say('저장했어요');
    } catch (e) {
      say(`저장하지 못했어요. 잠시 뒤 다시 할게요. (${e.message || e})`);
      n.timer = setTimeout(() => flushNote(id), 15000);
    }
  })();
  await n.saving;
  n.saving = null;
}
async function yearFlush() {
  const pre = `${recKey()}|`;
  await Promise.all([...NOTES.keys()].filter((k) => k.startsWith(pre)).map((k) => flushNote(k.slice(pre.length))));
}
window.addEventListener('pagehide', () => yearFlush());
document.addEventListener('visibilitychange', () => document.hidden && yearFlush());

/** 질문마다 적는 칸 두 개 (성경일독 · 생명의 삶 함께 씀) */
function questionNotes(id, questions) {
  const n = noteBox(id);
  const areas = questions.map((q, i) => {
    const status = h('span', { class: 'th-status', role: 'status' });
    const ta = h('textarea', { id: `th-${i}`, maxlength: '1500', placeholder: auth.user ? '여기에 적어 보세요' : '로그인하면 노트를 적고 저장할 수 있어요', disabled: !auth.user || !n.ready });
    ta.value = n.fields[`qt.q.${i}`] || '';
    ta.addEventListener('input', () => saveNoteField(id, `qt.q.${i}`, ta.value, (t) => (status.textContent = t)));
    ta.addEventListener('blur', () => flushNote(id));
    return { ta, status, el: h('section', { class: 'th' }, h('label', { for: `th-${i}`, text: q }), ta, status) };
  });
  if (auth.user && !n.ready) {
    areas[0].status.textContent = '노트를 불러오는 중…';
    loadNote(id).then(
      () => {
        areas.forEach((a, i) => ((a.ta.value = n.fields[`qt.q.${i}`] || ''), (a.ta.disabled = false)));
        areas[0].status.textContent = '';
      },
      () => (areas[0].status.textContent = '노트를 불러오지 못했어요. 화면을 다시 열어 주세요.'),
    );
  }
  return h('div', { class: 'th-grid' }, areas.map((a) => a.el));
}
/** 30자 넘게 적었으면 게임 달란트도 (날마다 한 번) */
async function rewardReflect(id) {
  await flushNote(id);
  const f = noteBox(id).fields;
  const len = [0, 1].reduce((s, i) => s + String(f[`qt.q.${i}`] || '').trim().length, 0);
  if (!auth.user || len < 30 || (gameState && gameState.reflects && gameState.reflects[id])) return;
  gameCall('game_reflect', { video_id: id }).then((r) => r.ok && r.result && !r.result.already && toast(`묵상 노트로 경험치 ${r.result.xp}, 달란트 ${numEul(r.result.talents)} 받았어요`, 2800));
}
