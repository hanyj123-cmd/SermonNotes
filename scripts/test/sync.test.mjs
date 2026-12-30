import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from '../sync.mjs';
import { cleanQuestion, checkGuide, placeAnswers, pickQuestions, buildGuide, copiesVerse } from '../lib/guide.mjs';
import { titleHasChapter, dawnDateOf } from '../lib/dawn.mjs';
import { torontoDate } from '../lib/daily.mjs';

const DATA = path.resolve(import.meta.dirname, '../../docs/data/year');
const seeds = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../seed-guides.json'), 'utf8'));
const schedule = JSON.parse(fs.readFileSync(path.join(DATA, 'schedule.json'), 'utf8'));
const now = new Date('2026-12-30T11:00:00Z');

function fakeStore({ settings = {}, year = [], daily = [] } = {}) {
  const s = { yearRows: [...year], dailyRows: [...daily], saves: 0 };
  const save = (list) => async (row) => {
    s.saves++;
    const i = list.findIndex((r) => r.date === row.date);
    if (i >= 0) list[i] = { ...row, rowNumber: i + 2 };
    else list.push({ ...row, rowNumber: list.length + 2 });
    return i >= 0 ? i + 2 : list.length + 1;
  };
  return Object.assign(s, { open: async () => {}, settings: async () => settings, daily: async () => s.dailyRows, year: async () => s.yearRows, saveDaily: save(s.dailyRows), saveYear: save(s.yearRows) });
}
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'year-'));
  for (const f of ['schedule.json', 'books.json']) fs.copyFileSync(path.join(DATA, f), path.join(d, f));
  return d;
}
const reading = (date) => schedule.days[date].split(',').map((k) => ({ k, book: `책${k.split('.')[0]}`, chapter: Number(k.split('.')[1]), verses: [{ n: 1, text: '처음에 일이 있었다' }] }));
/** 늘 정답을 「맞음」으로 만드는 가짜 AI. bad 개만큼은 다시 풀 때 틀립니다 */
function fakeAi(date, { bad = 2, perCall = 13 } = {}) {
  let n = 0;
  const keys = schedule.days[date].split(',');
  const q = () => ({ k: keys[n % keys.length], q: `질문 ${++n}은 무엇인가요?`, o: [`맞음${n}`, `다름${n}`, `아님${n}`, `틀림${n}`], a: 0, y: '1절이에요.' });
  let left = bad;
  return {
    model: 'gemini-test',
    async ask(sys, user) {
      if (/검토자/.test(sys)) {
        const blocks = user.split('--- 끝 ---')[1].trim().split(/\n\n/);
        return { a: blocks.map((b) => (left-- > 0 ? -1 : Number(/(\d)\) 맞음/.exec(b)[1]))) };
      }
      const qs = Array.from({ length: /더 만들어/.test(user) ? 5 : perCall }, q);
      if (/더 만들어/.test(user)) return { q: qs };
      return { t: '새 하루', ch: keys.map((k) => ({ k, w: '언제쯤', s: '짧은 설명이에요.', l: ['긴 설명이에요.'], v: '1절', q: '무엇인가요?' })), w: [['낯선 말', '뜻이에요']], q: qs, th: ['하나 물어요?', '둘 물어요?'] };
    },
  };
}

test('본문표와 미리 만든 자료', () => {
  assert.equal(Object.keys(schedule.days).length, 368);
  for (const [d, g] of Object.entries(seeds)) assert.equal(checkGuide(g, schedule.days[d].split(',')).q.length, 10, d);
});

test('미리 만든 자료를 넣고 내보내고, 채점용 퀴즈도 같게 둔다', async () => {
  const store = fakeStore({ settings: { year_open: '2027-01-02' } });
  const outDir = tmp();
  const idx = await run({ store, ai: null, categories: ['none'], outDir, now, seeds, defaults: { channels: ['가'], music: [['yyZK94kA1R0', '곡']] }, log: () => {} });
  assert.equal(idx.openAt, '2027-01-02');
  assert.equal(idx.guides.length, 8);
  const g = JSON.parse(fs.readFileSync(path.join(outDir, 'g/2027-01-01.json'), 'utf8'));
  const row = store.dailyRows.find((r) => r.date === '2027-01-01');
  assert.deepEqual(JSON.parse(row.quiz_json).multiple_choice.map((x) => x.answer_index), g.q.map((x) => x.a));
  const saves = store.saves;
  await run({ store, ai: null, categories: ['none'], outDir, now, seeds, log: () => {} });
  assert.equal(store.saves, saves, '바뀐 것이 없으면 다시 쓰지 않는다');
});

test('빠진 날을 만들고, 다시 풀어 틀린 문제는 뺀다', async () => {
  const store = fakeStore();
  const outDir = tmp();
  const idx = await run({ store, ai: fakeAi('2027-01-06', { bad: 5 }), categories: ['daily'], dates: ['2027-01-06'], outDir, now, seeds, log: () => {}, fetchDay: async (d) => reading(d) });
  assert.equal(idx.ai.error, '');
  assert.ok(idx.guides.includes('2027-01-06'));
  const g = JSON.parse(fs.readFileSync(path.join(outDir, 'g/2027-01-06.json'), 'utf8'));
  assert.equal(g.q.length, 10);
  assert.ok(g.q.every((x) => /^맞음/.test(x.o[x.a])));
  assert.ok(new Set(g.q.map((x) => x.a)).size === 4, '정답 자리가 고루 섞인다');
  assert.ok(!('k' in g.q[0]));
});

test('AI 가 멈추면 이유를 남기고 있던 자료는 그대로 내보낸다', async () => {
  const store = fakeStore();
  const ai = { model: 'x', ask: async () => { throw Object.assign(new Error('키 문제'), { fatal: true }); } };
  const idx = await run({ store, ai, categories: ['daily'], outDir: tmp(), now, seeds, log: () => {}, fetchDay: async (d) => reading(d) });
  assert.match(idx.ai.error, /2027-01-06: 키 문제/);
  assert.equal(idx.guides.length, 8);
});

test('본문이 본문표와 다르면 만들지 않는다', async () => {
  const idx = await run({ store: fakeStore(), ai: fakeAi('2027-01-06'), categories: ['daily'], dates: ['2027-01-06'], outDir: tmp(), now, seeds, log: () => {}, fetchDay: async () => reading('2027-01-07') });
  assert.match(idx.ai.error, /본문표와 다릅니다/);
});

test('관리자가 고친 내용은 자동 만들기가 덮어쓰지 않는다', async () => {
  const mine = { ...seeds['2027-01-01'], t: '내가 고친 제목' };
  const store = fakeStore({ year: [{ rowNumber: 2, date: '2027-01-01', guide_json: JSON.stringify(mine), by: 'admin' }] });
  const outDir = tmp();
  await run({ store, ai: null, categories: ['daily'], outDir, now, seeds, log: () => {} });
  assert.equal(JSON.parse(fs.readFileSync(path.join(outDir, 'g/2027-01-01.json'), 'utf8')).t, '내가 고친 제목');
});

test('문제 다듬기', () => {
  const ok = { k: '45.10', q: '누가 말했나요?', o: ['바울', '베드로', '요한', '누가'], a: 0, y: '1절이에요.' };
  assert.ok(cleanQuestion(ok));
  assert.equal(cleanQuestion({ ...ok, o: ['바울', '바울', '요한', '누가'] }), null);
  assert.equal(cleanQuestion({ ...ok, a: 4 }), null);
  assert.equal(cleanQuestion({ ...ok, q: '맞는 것이 아닌 것은?' }), null);
  assert.equal(cleanQuestion({ ...ok, y: '2번 보기가 맞아요' }), null);
  assert.equal(cleanQuestion({ ...ok, o: ['아주 길고 자세하게 쓰인 단 하나의 정답이에요', '가', '나', '다'] }), null);
  const qs = Array.from({ length: 12 }, (_, i) => ({ ...ok, k: i < 9 ? '15.6' : '45.10', q: `q${i}` }));
  assert.equal(pickQuestions(qs, ['15.6', '45.10']).filter((x) => x.k === '45.10').length, 3);
  for (const x of placeAnswers(qs, 's')) assert.equal(x.o[x.a], '바울');
  assert.ok(copiesVerse({ ch: [{ s: '가나다라마바사아자차카타파하'.repeat(4), l: [] }] }, [{ verses: [{ text: '가나다라마바사아자차카타파하'.repeat(4) }] }]));
});

test('문제가 모자라면 만들지 않고 알린다', async () => {
  await assert.rejects(buildGuide('2027-01-06', reading('2027-01-06'), { ai: fakeAi('2027-01-06', { bad: 999 }) }), /분명한 문제/);
});

test('설교 제목', () => {
  assert.ok(titleHasChapter('[새벽] 로마서 10장 1-13절', '로마서', '롬', 10));
  assert.ok(titleHasChapter('믿음의 말씀 (롬 10:9)', '로마서', '롬', 10));
  assert.ok(!titleHasChapter('로마서 1장', '로마서', '롬', 10));
  assert.ok(!titleHasChapter('로마서 10장', '로마서', '롬', 1));
  assert.equal(dawnDateOf('[2027.01.06] 새벽기도', '2027-01-06T12:00:00Z'), '2027-01-06');
  assert.equal(torontoDate(0, new Date('2027-01-01T03:00:00Z')), '2026-12-31');
});
