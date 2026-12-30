// Apps Script 서버 코드(Code.gs)를 가짜 구글 서비스 위에서 그대로 돌려 봅니다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import crypto from 'node:crypto';

const CODE = fs.readFileSync(path.resolve(import.meta.dirname, '../../apps-script/Code.gs'), 'utf8');
const seeds = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../seed-guides.json'), 'utf8'));
const signed = (buf) => [...buf].map((b) => (b > 127 ? b - 256 : b));
const buf = (x) => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map((b) => b & 255)));

class Sheet {
  constructor() { this.v = []; }
  getLastRow() { return this.v.length; }
  getLastColumn() { return Math.max(0, ...this.v.map((r) => r.length)); }
  getMaxRows() { return 1000; }
  appendRow(r) { this.v.push(r.map(String)); }
  getRange(r, c, n = 1, m = 1) {
    const s = this;
    const read = () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => s.v[r - 1 + i]?.[c - 1 + j] ?? ''));
    return {
      getValues: read, getDisplayValues: read,
      setNumberFormat() { return this; },
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { while (s.v.length < r + i) s.v.push([]); s.v[r - 1 + i][c - 1 + j] = String(x); })); return this; },
    };
  }
}
function server(at = '2027-01-04T12:30:00Z', props = {}) {
  const S = { sheets: {}, props: { ADMIN_PASSWORD: 'pw', SESSION_SECRET: 'sec', GITHUB_TOKEN: 't', GITHUB_REPO: 'a/b', ...props }, triggers: [], fetched: [], now: Date.parse(at), pushCode: 201 };
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(S.now); } static now() { return S.now; } }
  const fmt = (d, tz, f) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
    if (f === 'Z') { const o = (RealDate.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d / 1000) * 1000) / 60000; return `${o < 0 ? '-' : '+'}${String(Math.floor(Math.abs(o) / 60)).padStart(2, '0')}${String(Math.abs(o) % 60).padStart(2, '0')}`; }
    return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
  };
  const ctx = {
    console, Date: FakeDate,
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => S.props[k] ?? null, setProperty: (k, v) => (S.props[k] = v), setProperties: (o) => Object.assign(S.props, o) }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => S.sheets[n] || null, insertSheet: (n) => (S.sheets[n] = new Sheet()) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ setMimeType: () => t }) },
    Logger: { log() {} },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, sleep() {}, getUuid: () => crypto.randomUUID(), formatDate: fmt,
      computeDigest: (_, t) => signed(crypto.createHash('sha256').update(t, 'utf8').digest()),
      computeHmacSha256Signature: (t, k) => signed(crypto.createHmac('sha256', k).update(t).digest()),
      base64EncodeWebSafe: (x) => { const b = buf(x).toString('base64url'); return b + '='.repeat((4 - (b.length % 4)) % 4); },
      base64DecodeWebSafe: (t) => signed(Buffer.from(t, 'base64url')),
      newBlob: (b) => ({ getDataAsString: () => buf(b).toString('utf8') }),
    },
    ScriptApp: {
      getProjectTriggers: () => S.triggers.map((t) => ({ getHandlerFunction: () => t.fn, t })), deleteTrigger: (x) => (S.triggers = S.triggers.filter((t) => t !== x.t)),
      newTrigger: (fn) => ({ timeBased: () => ({ at: (d) => ({ create: () => S.triggers.push({ fn, at: d.getTime() }) }), everyDays: () => ({ atHour: () => ({ inTimezone: () => ({ create: () => S.triggers.push({ fn }) }) }) }) }) }),
    },
    UrlFetchApp: { fetch: (url, o = {}) => { S.fetched.push({ url, ...o }); const push = /push/.test(url); return { getResponseCode: () => (push ? S.pushCode : 200), getContentText: () => (/runs\?/.test(url) ? '{"workflow_runs":[]}' : '{}') }; } },
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
  S.ctx = ctx;
  S.post = (action, body = {}) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, ...body }) } }));
  S.login = (sub, name = '홍길동') => ctx.issueSession({ sub, email: `${sub}@x.com`, name }).token;
  return S;
}
const withQuiz = (S, date) => {
  const g = seeds[date];
  S.sheets.Daily = new Sheet();
  S.sheets.Daily.appendRow(['date', 'refs', 'status', 'passages_json', 'qt_json', 'study_json', 'group_json', 'quiz_json', 'videos_json', 'updated_at', 'note', 'commentary_json', 'dawn_json']);
  S.sheets.Daily.appendRow([date, '', 'done', '', '', '', '', JSON.stringify({ multiple_choice: g.q.map((x) => ({ question: x.q, options: x.o, answer_index: x.a, explanation: x.y })) }), '', '', '', '', '']);
  return g;
};

test('읽음 도장, 늦게 채움, 내일까지 미리, 그 뒤는 거절', () => {
  const S = server();
  const session = S.login('u1');
  let r = S.post('game_read', { session, date: '2027-01-04', chapters: ['15:4', '45:8'] });
  assert.ok(r.ok && !r.result.already);
  r = S.post('game_read', { session, date: '2027-01-02', chapters: ['15:2', '45:6'] });
  assert.equal(r.state.readDays['2027-01-02'], '2027-01-04');
  assert.equal(S.post('game_read', { session, date: '2027-01-06', chapters: [] }).ok, false);
  r = S.post('game_read', { session, date: '2027-01-05', chapters: ['15:5'] }); // 내일 것은 미리
  assert.equal(r.state.readDays['2027-01-05'], '2027-01-04');
  assert.equal(r.state.streak, 2);
  assert.equal(r.state.stampedToday, true);
  assert.ok(r.state.stamps.includes('2027-01-05'));
  assert.ok(r.state.weekXp > 0);
  assert.equal(S.post('game_read', { session: 'x.y', date: '2027-01-04' }).code, 'auth');
});

test('그날 퀴즈 채점과 노트', () => {
  const S = server();
  const session = S.login('u1');
  const g = withQuiz(S, '2027-01-04');
  const r = S.post('game_quiz', { session, video_id: 'bible-20270104', mc: g.q.map((x) => x.a), fb: [], wa: [], ms: g.q.map(() => 4000), order: g.q.map((_, i) => i) });
  assert.ok(r.ok, r.error);
  assert.equal(r.state.quizzes['bible-20270104'].s, 10);
  assert.ok(S.post('notes_save', { session, video_id: 'bible-20270104', fields: { 'qt.q.0': '가'.repeat(31), 'y.done': '15.4' } }).ok);
  assert.equal(S.post('notes_get', { session, video_id: 'bible-20270104' }).note.fields['y.done'], '15.4');
  assert.equal(S.post('notes_get', { session: S.login('u2'), video_id: 'bible-20270104' }).note, null, '남의 노트는 보이지 않는다');
  assert.ok(S.post('game_reflect', { session, video_id: 'bible-20270104' }).ok);
  const mark = { id: 'm1-0', g: 'm1', k: 'abc12', s: 2, e: 3, q: '가', st: 'ul', c: 'green', n: '메모' };
  assert.ok(S.post('notes_marks_save', { session, video_id: 'life-20270104', marks: [mark, { ...mark, c: 'url(x)' }] }).ok);
  assert.equal(S.post('notes_get', { session, video_id: 'life-20270104' }).note.marks.length, 1);
  assert.deepEqual(S.post('notes_list', { session }).items.map((x) => x.video_id), ['bible-20270104', 'life-20270104']);
});

test('순위에는 별명만 보인다', () => {
  const S = server();
  const session = S.login('u1', '김실명');
  withQuiz(S, '2027-01-04');
  S.post('game_get', { session });
  S.post('game_quiz', { session, video_id: 'bible-20270104', mc: Array(10).fill(0), fb: [], wa: [], ms: [], order: null });
  const seen = JSON.stringify([S.post('game_board', { session }), S.post('game_quest_board', { session, video_id: 'bible-20270104' })]);
  assert.ok(!/김실명|u1@|"u1"/.test(seen), seen);
  assert.match(seen, /이름 없는 순례자/);
});

test('관리: 비밀번호, 설정, 내용 고치기', () => {
  const S = server();
  assert.equal(S.post('year_get', { password: 'no' }).ok, false);
  assert.equal(S.post('year_get', { password: 'pw' }).settings.open_at, '2026-12-29');
  const r = S.post('year_set', { password: 'pw', open_at: '2027-02-01', music: [['https://youtu.be/yyZK94kA1R0', '곡 하나'], ['x', 'y']], channels: ['가', ''] });
  assert.deepEqual([r.settings.open_at, r.settings.music, r.settings.channels, r.dispatched], ['2027-02-01', [['yyZK94kA1R0', '곡 하나']], ['가'], true]);
  assert.ok(S.post('year_guide_save', { password: 'pw', date: '2027-01-04', guide: seeds['2027-01-04'] }).ok);
  assert.match(S.post('year_guide_save', { password: 'pw', date: '2027-01-04', guide: { ...seeds['2027-01-04'], q: seeds['2027-01-04'].q.slice(1) } }).error, /10문제/);
  assert.ok(S.post('daily_dawn_set', { password: 'pw', date: '2027-01-04', url: 'https://youtu.be/yyZK94kA1R0' }).ok);
  const run = S.post('sync_run', { password: 'pw', dates: ['2027-01-09'], force: true });
  assert.ok(run.ok);
  assert.deepEqual(JSON.parse(S.fetched.at(-1).payload), { ref: 'main', inputs: { categories: 'daily', daily_dates: '2027-01-09', daily_force: 'true' } });
});

test('알림: 예약하고, 읽은 사람은 빼고, 서명이 맞고, 없어진 기기는 지운다', () => {
  const S = server('2027-01-04T11:00:00Z'); // 토론토 06:00
  const a = S.login('a'), b = S.login('b');
  assert.equal(S.post('notes_alarm_device', { session: a, endpoint: 'https://evil.example.com/x' }).ok, false);
  for (const [s, id] of [[a, 'A'], [b, 'B']]) {
    assert.ok(S.post('notes_alarm_device', { session: s, endpoint: `https://web.push.apple.com/${id}` }).ok);
    assert.equal(S.post('notes_alarm_set', { session: s, on: true, time: '06:37' }).alarm.on, true);
  }
  const key = S.post('notes_alarm_get', { session: a }).alarm.key;
  const tick = S.triggers.filter((t) => t.fn === 'alarmTick');
  assert.equal(tick.length, 1);
  assert.equal(new Date(tick[0].at).toISOString(), '2027-01-04T11:37:00.000Z');
  S.post('game_read', { session: b, date: '2027-01-04', chapters: [] });
  S.now = tick[0].at;
  S.fetched = [];
  S.pushCode = 410;
  S.ctx.alarmTick();
  const sent = S.fetched.filter((f) => /push/.test(f.url));
  assert.deepEqual(sent.map((f) => f.url), ['https://web.push.apple.com/A']);
  const [, jwt, k] = /^vapid t=(.+), k=(.+)$/.exec(sent[0].headers.Authorization);
  assert.equal(k, key);
  const raw = Buffer.from(key, 'base64url');
  assert.equal(raw.length, 65);
  const pub = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
  const [h, p, sig] = jwt.split('.');
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')), '알림 서명');
  assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://web.push.apple.com');
  assert.equal(S.post('notes_alarm_get', { session: a }).alarm.devices, 0, '없어진 기기는 지운다');
  S.fetched = [];
  S.ctx.alarmTick();
  assert.equal(S.fetched.length, 0, '하루에 한 번만');
  assert.ok(S.ctx.planAutoSync().length >= 3);
});

test('주석 열쇠는 로그인한 사람에게만, 한 번 넣으면 계속', () => {
  assert.equal(server().post('notes_comm_key').code, 'auth');
  const S = server();
  assert.equal(S.post('notes_comm_key', { session: S.login('u1') }).code, 'nokey');
  const T = server('2027-01-04T12:30:00Z', { COMM_KEY: 'k1' });
  assert.equal(T.post('notes_comm_key', { session: T.login('u1') }).key, 'k1');
  const code = CODE.replace("const COMM_KEY_ONCE = '';", "const COMM_KEY_ONCE = 'k2';");
  vm.runInContext(code.match(/const COMM_KEY_ONCE[^\n]*/)[0].replace('const COMM_KEY_ONCE', 'var once') + code.match(/function commKey\(\) \{[\s\S]*?\n\}/)[0].replaceAll('COMM_KEY_ONCE', 'once'), T.ctx);
  assert.equal(T.post('notes_comm_key', { session: T.login('u1') }).key, 'k2');
  assert.equal(T.props.COMM_KEY, 'k2');
});
