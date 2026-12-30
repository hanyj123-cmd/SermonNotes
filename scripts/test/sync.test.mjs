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

/* ---------- 생명의 삶 · 주석 ---------- */
import { lifeSegs, parsePlanCsv, checkLife } from '../lib/life.mjs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { span, seal } from '../comm-pack.mjs';
import { runLife } from '../sync.mjs';
import { createGemini, otherFlash } from '../lib/gemini.mjs';
const books = new Map(JSON.parse(fs.readFileSync(path.join(DATA, 'books.json'), 'utf8')).map((b) => [b.b, b]));
const names = new Map([...books.values()].map((b) => [b.name, b.b]));

test('묵상 본문표의 모든 구절을 읽을 수 있다', () => {
  const plan = JSON.parse(fs.readFileSync(path.join(DATA, '../life/schedule.json'), 'utf8'));
  for (const [d, r] of Object.entries(plan.days)) assert.ok(lifeSegs(r, names), `${d} ${r}`);
  assert.deepEqual(lifeSegs('미가 4:6-5:1', names), [{ k: '33.4', a: 6, b: 999 }, { k: '33.5', a: 1, b: 1 }]);
  assert.deepEqual(parsePlanCsv('날짜,구절표기\n2027-02-01,누가복음 9:1-6,\n2027-02-02,<b>x</b>\n', names), { '2027-02-01': '누가복음 9:1-6' });
});

test('주석: 구절 범위를 읽고, 잠근 파일은 브라우저 방식으로 열린다', async () => {
  assert.deepEqual([span('1:1-2', 1), span('2:3하-6', 2), span('9:23,24', 9), span('11:1;삼하5:1', 11), span('1:9~18', 1), span('13:1-14:45', 13), span('13:1-14:45', 14)], [[1, 2], [3, 6], [23, 24], [1, 1], [9, 18], [1, 999], [1, 45]]);
  const key = crypto.randomBytes(32);
  const f = seal({ v: [{ a: 1, b: 1, p: ['뜻'] }] }, key);
  const k = await crypto.webcrypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']);
  const zip = await crypto.webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: f.subarray(0, 12) }, k, f.subarray(12));
  assert.equal(JSON.parse(zlib.gunzipSync(Buffer.from(zip)).toString()).v[0].p[0], '뜻');
});

test('공개 저장소에 열쇠나 잠그지 않은 주석이 없다', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  assert.match(fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8'), /const COMM_KEY_ONCE = '';/);
  const files = fs.readdirSync(path.join(root, 'docs/data/comm'));
  assert.equal(files.length, 1189);
  assert.ok(files.every((x) => /^\d+\.\d+\.bin$/.test(x)));
});

test('묵상을 만들고, 다시 돌리면 있는 것은 건너뛴다', async () => {
  const lifeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'life-'));
  fs.writeFileSync(path.join(lifeDir, 'schedule.json'), JSON.stringify({ days: { '2026-12-29': '누가복음 1:67-80', '2026-12-30': '누가복음 2:1-7' } }));
  let calls = 0;
  let n = 0;
  const ai = { model: 'm', async ask(sys, user) {
    calls++;
    if (/검토자/.test(sys)) return { a: user.split('--- 끝 ---')[1].trim().split(/\n\n/).map((b) => Number(/(\d)\) 맞음/.exec(b)[1])) };
    return { t: '제목', p: '줄거리', g: ['하나', '둘'], w: [['말', '뜻']], th: ['가?', '나?'], ap: ['하기 하나', '하기 둘', '하기 셋'], pr: ['하나님 아버지,', '예수님의 이름으로 기도합니다. 아멘.'], q: Array.from({ length: 8 }, () => ({ k: '42.1', q: `물음 ${++n}?`, o: [`맞음${n}`, `다름${n}`, `아님${n}`, `틀림${n}`], a: 0, y: '1절이에요.' })) };
  } };
  const o = { ai, dates: [], force: false, now, log: () => {}, fetchImpl: async () => ({ ok: false }), fetchPart: async ({ k }) => ({ k, book: '누가복음', chapter: 1, verses: [1, 2, 3, 4, 5, 6, 7].map((v) => ({ n: v, text: `절 ${v}` })) }), late: () => false, workers: 2, lifeDir, books };
  await runLife(o);
  const idx = JSON.parse(fs.readFileSync(path.join(lifeDir, 'index.json'), 'utf8'));
  assert.deepEqual(idx, { days: ['2026-12-29', '2026-12-30'], left: 0, made: 2, error: '' });
  assert.equal(checkLife(JSON.parse(fs.readFileSync(path.join(lifeDir, 'g/2026-12-29.json'), 'utf8'))).q.length, 5);
  const before = calls;
  await runLife(o);
  assert.equal(calls, before);
});

test('모델이 붐비면 다른 flash 모델로 바꾼다', async () => {
  const list = [{ name: 'models/gemini-3.8-flash' }, { name: 'models/gemini-3.5-flash' }, { name: 'models/gemini-3.8-pro' }, { name: 'models/gemini-3.6-flash-lite' }].map((m) => ({ ...m, supportedGenerationMethods: ['generateContent'] }));
  assert.deepEqual(otherFlash(list, 'gemini-3.8-flash'), ['gemini-3.5-flash', 'gemini-3.6-flash-lite']);
  const used = [];
  const fetchImpl = async (url) => {
    if (/pageSize/.test(url)) return { json: async () => ({ models: list }) };
    used.push(/models\/([^:]+)/.exec(url)[1]);
    return /3\.8-flash/.test(url) ? { ok: false, status: 503, json: async () => ({ error: { message: 'busy' } }) } : { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }) };
  };
  assert.deepEqual(await createGemini('k', 'gemini-3.8-flash', { fetchImpl, wait: async () => {} }).ask('s', 'u'), { a: 1 });
  assert.deepEqual(used, ['gemini-3.8-flash', 'gemini-3.5-flash']);
});

test('하루 무료 횟수를 다 쓰면 곧바로 멈춘다', async () => {
  let n = 0;
  const fetchImpl = async (url) => (/pageSize/.test(url) ? { json: async () => ({ models: [{ name: 'models/gemini-3.5-flash', supportedGenerationMethods: ['generateContent'] }] }) } : (n++, { ok: false, status: 429, json: async () => ({ error: { message: 'quota', details: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] } }) }));
  await assert.rejects(createGemini('k', 'gemini-3.8-flash', { fetchImpl, wait: async () => {} }).ask('s', 'u'), (e) => e.fatal && /무료 횟수/.test(e.message));
  assert.equal(n, 2);
});

/* ---------- 영상 연결 ---------- */
import { chapterOfTitle, parseLifeTitle, lifeVideos } from '../lib/videos.mjs';
test('영상 제목에서 장과 날짜를 읽는다', async () => {
  assert.equal(chapterOfTitle('역대하 34장', names), '14.34');
  assert.equal(chapterOfTitle('시편 1편', names), '19.1');
  assert.equal(chapterOfTitle('요한1서 2장', names), '62.2');
  for (const t of ['역대하 34장 (개역개정)', '[드라마바이블] 역대하 34장', '역대하 33-34장']) assert.equal(chapterOfTitle(t, names), null);
  const t = '[생명의 삶 큐티] 정의가 사라진 시대의 참상 | 미가 7:1~6 |신동식 목사 | 261229';
  assert.deepEqual(parseLifeTitle(t, names), { d: '2026-12-29', t: '정의가 사라진 시대의 참상', r: '미가 7:1~6', s: '신동식 목사' });
  assert.equal(parseLifeTitle('소망이 없다고 느껴질 때', names), null);
  const items = [['aaaaaaaaaaa', t], ['bbbbbbbbbbb', '[생명의 삶 큐티] 다른 본문 | 요나 1:1~6 | 김 목사 | 261230'], ['ccccccccccc', '짧은 영상']];
  const fetchImpl = async (u) => ({ ok: true, json: async () => (/playlistItems/.test(u) ? { items: items.map(([id, title]) => ({ snippet: { title }, contentDetails: { videoId: id, videoPublishedAt: '2026-12-28T15:00:00Z' }, status: { privacyStatus: 'public' } })) } : { items: items.map(([id]) => ({ id, snippet: { liveBroadcastContent: 'none' }, status: { privacyStatus: 'public', uploadStatus: 'processed' }, contentDetails: { duration: 'PT9M' } })) }) });
  const got = await lifeVideos({ '2026-12-28': { id: 'ddddddddddd', t: '', s: '' } }, { '2026-12-28': '미가 6:9-16', '2026-12-29': '미가 7:1-6', '2026-12-30': '미가 7:7-13' }, names, 'k', { fetchImpl });
  assert.deepEqual(got, { '2026-12-28': { id: 'ddddddddddd', t: '', s: '' }, '2026-12-29': { id: 'aaaaaaaaaaa', t: '정의가 사라진 시대의 참상', s: '신동식 목사' } });
});

import { lectureSpan } from '../lib/videos.mjs';
import { checkAll } from '../check-deep.mjs';
test('설교와 강의 제목이 그 장인지 가린다', () => {
  const is = (t, c, n = '로마서', s = '롬') => lectureSpan(t, n, s, c);
  assert.equal(is('복음의 능력 (로마서 2:1-16) | 온누리교회', 2), 1);
  assert.equal(is('롬 2장 강해', 2), 1);
  assert.equal(is('2026년12월28일/월새벽/이사야 63:15-64:12/', 64, '이사야', '사'), 2);
  assert.equal(is('[새벽기도회] 스가랴 9-14장, 누가복음 23장', 12, '스가랴', '슥'), 6);
  assert.equal(is('로마서 2장 1-16절', 2), 1);
  for (const [t, c] of [['김흥규 목사 로마서 2강 "복음"', 2], ['로마서 2:1-16', 16], ['로마서 12:1-2', 2], ['로마서 12장', 2], ['공동체성경읽기 로마서 2장', 2]]) assert.equal(is(t, c), 0, t);
});
test('자세히 보기 글이 모양에 맞는다', () => assert.deepEqual(checkAll(), []));
