#!/usr/bin/env node
// 성경일독 · 생명의 삶 묵상 · 주석 자료를 날마다 준비해서 사이트(docs/data)로 내보냅니다.
//   CATEGORIES=daily       빠진 것을 Gemini 로 만들기: ① 일독 여드레치 ② 묵상 여드레치 ③ 그 본문들의 주석 ④ 지난 묵상 (DATES 로 날짜 지정, FORCE=true 면 다시 만들기)
//   CATEGORIES=life        생명의 삶 묵상만 (DATES · FORCE 같음)
//   CATEGORIES=dawn_video  그날의 새벽설교 연결 (없는 날은 정해 둔 채널에서)
//   CATEGORIES=none        새로 만들지 않고 시트 내용을 사이트에 반영만
// 원본은 Google Sheet 의 Year 탭(내용) · Daily 탭(채점용 퀴즈, 설교) · Settings 탭(설정)입니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { torontoDate, torontoHour, isDate, isSunday, fetchReading, fetchPassage } from './lib/daily.mjs';
import { lifeSegs, parsePlanCsv, buildLife } from './lib/life.mjs';
import { henry, buildComm } from './lib/comm.mjs';
import { createGemini, isGeminiModel, GEMINI_DEFAULT_MODEL } from './lib/gemini.mjs';
import { buildGuide, checkGuide } from './lib/guide.mjs';
import { dawnPlaylistId, findDawnUpdates, findOtherSermon } from './lib/dawn.mjs';
import { createSheetsClient, ensureTab, readSettings, readDaily, writeDailyRow, readTabRows, writeTabRow, DAILY_TAB, DAILY_HEADERS, YEAR_TAB, YEAR_HEADERS } from './lib/sheets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p, d) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return d;
  }
};
export const AHEAD_DAYS = 8; // 며칠 앞까지 미리 만들어 둘지
export const OPEN_DEFAULT = '2027-01-01';
const LIFE_SHEET = 'https://docs.google.com/spreadsheets/d/1rAPRyhfAmGnX_esQ-nB2RVoozf2dCXe-t13-ILJb92I/export?format=csv&gid=0';
const LIFE_FROM = '2026-12-01';

const parse = (t, d) => {
  try {
    return JSON.parse(t || '');
  } catch {
    return d;
  }
};
export const quizJson = (g) => JSON.stringify({ multiple_choice: g.q.map((x) => ({ question: x.q, options: x.o, answer_index: x.a, explanation: x.y })) });

/** 시트 읽고 쓰기를 한데 모은 것 (테스트에서는 가짜로 바꿔 끼웁니다) */
export function sheetStore(sheets, id) {
  return {
    async open() {
      await ensureTab(sheets, id, DAILY_TAB, DAILY_HEADERS);
      await ensureTab(sheets, id, YEAR_TAB, YEAR_HEADERS);
    },
    settings: () => readSettings(sheets, id),
    daily: () => readDaily(sheets, id),
    year: () => readTabRows(sheets, id, YEAR_TAB, YEAR_HEADERS),
    saveDaily: (row) => writeDailyRow(sheets, id, row.rowNumber || 0, row),
    saveYear: (row) => writeTabRow(sheets, id, YEAR_TAB, YEAR_HEADERS, row.rowNumber || 0, row),
  };
}

export async function run({ store, ai, youtubeKey = '', categories = ['daily'], dates = [], force = false, outDir, now = new Date(), log = console.log, fetchDay = fetchReading, fetchImpl = fetch, seeds = {}, defaults = { channels: [], music: [] }, aiProblem = '', lifeDir = null, commDir = null, henryDir = null, fetchPart = fetchPassage, minutes = 60, workers = 3 }) {
  const started = Date.now();
  const late = () => Date.now() - started > minutes * 60_000;
  const year = (f) => path.join(outDir, f);
  const schedule = readJson(year('schedule.json'), null);
  const books = new Map(readJson(year('books.json'), []).map((b) => [b.b, b]));
  if (!schedule) throw new Error('schedule.json 이 없습니다');
  const keysOf = (d) => (schedule.days[d] || '').split(',').filter(Boolean);
  const chapters = (d) => keysOf(d).map((k) => ({ k, name: books.get(Number(k.split('.')[0]))?.name, short: books.get(Number(k.split('.')[0]))?.short, c: Number(k.split('.')[1]) }));
  const refs = (d) => chapters(d).map((x) => `${x.name} ${x.c}${x.name === '시편' ? '편' : '장'}`).join(', ');
  const prev = readJson(year('index.json'), {});

  await store.open();
  const settings = await store.settings();
  const channels = parse(settings.year_channels, null) || defaults.channels;
  const music = parse(settings.year_music, null) || defaults.music;
  const daily = new Map((await store.daily()).map((r) => [r.date, r]));
  const guides = new Map();
  for (const r of await store.year()) {
    if (!isDate(r.date) || !schedule.days[r.date]) continue;
    try {
      guides.set(r.date, { row: r, guide: checkGuide(parse(r.guide_json, {}), keysOf(r.date)) });
    } catch (e) {
      log(`⚠️ ${r.date} 내용은 쓸 수 없습니다: ${e.message}`);
      guides.set(r.date, { row: r, guide: null });
    }
  }
  // 미리 만들어 둔 첫 여드레
  for (const [d, g] of Object.entries(seeds)) {
    if (guides.get(d)?.guide || !schedule.days[d]) continue;
    const row = { ...(guides.get(d)?.row || {}), date: d, guide_json: JSON.stringify(checkGuide(g, keysOf(d))), by: 'seed', updated_at: now.toISOString(), note: '처음 넣은 자료' };
    row.rowNumber = await store.saveYear(row);
    guides.set(d, { row, guide: checkGuide(g, keysOf(d)) });
    log(`🌱 ${d} 미리 만든 자료를 넣었습니다`);
  }

  /* ---------- 설명 · 퀴즈 · 질문 만들기 ---------- */
  let aiState = prev.ai || {};
  let streak = 0;
  if (categories.includes('daily')) {
    const want = dates.length ? dates : Array.from({ length: AHEAD_DAYS + 1 }, (_, i) => torontoDate(i, now));
    const todo = want.filter((d) => schedule.days[d] && (!guides.get(d)?.guide || (force && dates.length)));
    const failed = [];
    let made = 0;
    if (todo.length && !ai) failed.push([todo[0], aiProblem || 'Gemini 키가 없습니다']);
    for (const d of ai ? todo : []) {
      log(`📖 ${d} ${refs(d)}`);
      try {
        const reading = await fetchDay(d);
        const keys = keysOf(d);
        const got = keys.map((k) => reading.find((p) => p.k === k));
        if (got.some((x) => !x)) throw new Error(`교회 서버의 본문이 본문표와 다릅니다 (${reading.map((p) => p.k).join()})`);
        const { guide, dropped } = await buildGuide(d, got, { ai, yesterday: refs(torontoDate(-1, new Date(`${d}T17:00:00Z`))), log });
        const row = { ...(guides.get(d)?.row || {}), date: d, guide_json: JSON.stringify(guide), by: ai.model, updated_at: new Date().toISOString(), note: `확인에서 뺀 문제 ${dropped}개` };
        row.rowNumber = await store.saveYear(row);
        guides.set(d, { row, guide });
        made++;
        log(`   ✓ 「${guide.t}」 (뺀 문제 ${dropped}개)`);
      } catch (e) {
        failed.push([d, String(e.message || e)]);
        log(`   ✗ ${e.message || e}`);
        if (e.fatal || ++streak >= 3) break; // 키 문제이거나 잇달아 안 되면 다음 실행에 맡깁니다
      }
    }
    aiState = { model: ai?.model || '', at: now.toISOString().slice(0, 16) + 'Z', made, ok: !failed.length, error: failed.length ? `${failed[0][0]}: ${failed[0][1]}`.slice(0, 240) : '' };
    if (failed.length) log(`::warning::설명과 퀴즈를 만들지 못한 날이 있습니다 (${failed.map((f) => f[0]).join(', ')})`);
  }

  /* ---------- 생명의 삶 묵상 · 주석 ---------- */
  if (lifeDir && (categories.includes('daily') || categories.includes('life'))) {
    await runLife({ ai, categories, dates, force, now, log, fetchImpl, fetchPart, late, workers, lifeDir, commDir, henryDir, books, yearKeys: keysOf });
  }

  /* ---------- 그날 설교 ---------- */
  const today = torontoDate(0, now);
  if (categories.includes('dawn_video') || categories.includes('daily')) {
    if (!youtubeKey) log('⚠️ YOUTUBE_API_KEY 가 없어 설교를 찾지 않습니다');
    else {
      const save = async (d, dawn) => {
        const row = { ...(daily.get(d) || { date: d, refs: refs(d), status: 'done' }), dawn_json: JSON.stringify(dawn) };
        row.rowNumber = await store.saveDaily(row);
        daily.set(d, row);
      };
      try {
        // 다른 채널 설교를 붙여 둔 날은 「아직 없음」으로 보고, 새벽설교가 올라오면 바꿉니다
        const rows = [...daily.values()].map((r) => (parse(r.dawn_json, {})?.kind === 'other' ? { ...r, dawn_json: '' } : r));
        if (categories.includes('dawn_video')) for (const u of await findDawnUpdates({ rows, playlistId: dawnPlaylistId(settings.dawn_playlist), apiKey: youtubeKey, force, now, log, fetchImpl })) await save(u.date, u.dawn);
        const cur = parse(daily.get(today)?.dawn_json, null);
        if (schedule.days[today] && !cur?.video_id && channels.length && (isSunday(today) || torontoHour(now) >= 10)) {
          const other = await findOtherSermon(chapters(today), channels, youtubeKey, { log, fetchImpl });
          if (other) await save(today, { ...other, at: now.toISOString() });
          else log('   정해 둔 채널에서 오늘 본문 설교를 찾지 못했습니다');
        }
      } catch (e) {
        log(`::warning::설교를 찾는 중에 문제가 생겼습니다: ${String(e.message || e).slice(0, 200)}`);
      }
    }
  }

  /* ---------- 내보내기 ---------- */
  fs.mkdirSync(year('g'), { recursive: true });
  const ready = [...guides].filter(([, v]) => v.guide).sort(([a], [b]) => a.localeCompare(b));
  for (const [d, { guide }] of ready) {
    fs.writeFileSync(year(`g/${d}.json`), JSON.stringify(guide));
    const q = quizJson(guide);
    const row = daily.get(d);
    if (row?.quiz_json === q) continue;
    const next = { ...(row || { date: d }), refs: refs(d), status: 'done', quiz_json: q, updated_at: now.toISOString() };
    next.rowNumber = await store.saveDaily(next); // 게임 서버가 이 퀴즈로 채점합니다
    daily.set(d, next);
  }
  const keep = new Set(ready.map(([d]) => `${d}.json`));
  for (const f of fs.readdirSync(year('g'))) if (!keep.has(f)) fs.rmSync(year(`g/${f}`));
  const sermons = {};
  for (const [d, r] of [...daily].sort(([a], [b]) => a.localeCompare(b))) {
    const v = parse(r.dawn_json, null);
    if (d >= schedule.first && v?.video_id) sermons[d] = { id: v.video_id, t: String(v.title || '').slice(0, 120), ...(v.kind === 'other' ? { kind: 'other', ch: String(v.ch || '') } : {}), ...(v.manual ? { manual: true } : {}) };
  }
  const index = { openAt: isDate(settings.year_open) ? settings.year_open : OPEN_DEFAULT, guides: ready.map(([d]) => d), sermons, channels, music, ai: aiState };
  fs.writeFileSync(year('index.json'), JSON.stringify(index));
  log(`📦 내보냈습니다: 설명 ${ready.length}일, 설교 ${Object.keys(sermons).length}일`);
  return index;
}

/** 묵상 자료와 주석: 파일(docs/data/life · docs/data/comm)이 곧 원본입니다. 하나 만들 때마다 바로 씁니다 */
export async function runLife({ ai, categories, dates, force, now, log, fetchImpl, fetchPart, late, workers, lifeDir, commDir, henryDir, books, yearKeys }) {
  const life = (f) => path.join(lifeDir, f);
  fs.mkdirSync(life('g'), { recursive: true });
  fs.mkdirSync(commDir, { recursive: true });
  const byName = new Map([...books.values()].map((b) => [b.name, b.b]));
  const refOf = (k) => `${books.get(Number(k.split('.')[0])).name} ${k.split('.')[1]}${k.startsWith('19.') ? '편' : '장'}`;

  // 본문표: 구글 시트가 「링크가 있는 모든 사용자 보기」면 새로 받아 합치고, 아니면 가지고 있는 표를 씁니다
  const plan = readJson(life('schedule.json'), { days: {} });
  try {
    const r = await fetchImpl(LIFE_SHEET, { redirect: 'follow' });
    const got = r.ok ? parsePlanCsv(await r.text(), byName) : {};
    const fresh = Object.entries(got).filter(([d]) => d >= LIFE_FROM);
    if (fresh.length) {
      const days = Object.fromEntries(Object.entries({ ...plan.days, ...Object.fromEntries(fresh) }).sort(([a], [b]) => a.localeCompare(b)));
      const ds = Object.keys(days);
      Object.assign(plan, { first: ds[0], last: ds.at(-1), days });
      fs.writeFileSync(life('schedule.json'), JSON.stringify(plan, null, 0));
      log(`🌿 묵상 본문표: 시트에서 ${fresh.length}일을 읽었습니다`);
    } else log('🌿 묵상 본문표: 시트가 공개되어 있지 않아 저장해 둔 표를 씁니다');
  } catch (e) {
    log(`🌿 묵상 본문표를 새로 받지 못했습니다: ${String(e.message || e).slice(0, 120)}`);
  }

  const today = torontoDate(0, now);
  const ahead = torontoDate(AHEAD_DAYS, now);
  const all = Object.keys(plan.days);
  const has = (d) => readJson(life(`g/${d}.json`), null)?.r === plan.days[d];
  const picked = dates.length ? dates.filter((d) => plan.days[d]) : null;
  const soon = picked || all.filter((d) => d >= today && d <= ahead);
  const past = picked ? [] : all.filter((d) => d < today).reverse();
  const needLife = (list) => list.filter((d) => !has(d) || (force && picked));
  const segsOf = (d) => lifeSegs(plan.days[d], byName) || [];
  const hasComm = (k) => fs.existsSync(path.join(commDir, `${k}.json`));

  const jobs = [];
  const queued = new Set();
  const addLife = (list) => needLife(list).forEach((d) => jobs.push({ name: `${d} ${plan.days[d]}`, run: async () => {
    const i = all.indexOf(d);
    const reading = (await Promise.all(segsOf(d).map((s) => fetchPart(s)))).filter(Boolean);
    if (!reading.length) throw new Error('본문을 받지 못했습니다');
    const { guide, dropped } = await buildLife(d, plan.days[d], reading, { ai, before: plan.days[all[i - 1]], after: plan.days[all[i + 1]], log });
    fs.writeFileSync(life(`g/${d}.json`), JSON.stringify({ r: plan.days[d], ...guide }));
    return `「${guide.t}」 (뺀 문제 ${dropped}개)`;
  } }));
  const addComm = (ks) => ks.forEach((k) => {
    if (hasComm(k) || queued.has(k)) return;
    queued.add(k);
    jobs.push({ name: `주석 ${refOf(k)}`, run: async () => {
      const reading = await fetchPart({ k });
      if (!reading) throw new Error('본문을 받지 못했습니다');
      const c = await buildComm(k, refOf(k), reading, henry(henryDir, k), { ai, log });
      fs.writeFileSync(path.join(commDir, `${k}.json`), JSON.stringify({ ...c, by: ai.model, at: new Date().toISOString().slice(0, 10) }));
      return `매튜 헨리 ${c.mh.length}단락, 절별 ${c.v.length}개`;
    } });
  });
  addLife(soon);
  if (!picked) {
    if (categories.includes('daily')) {
      const days = Array.from({ length: AHEAD_DAYS + 1 }, (_, i) => torontoDate(i, now));
      for (const d of days) addComm([...segsOf(d).map((s) => s.k), ...yearKeys(d)]); // 가까운 날부터
    }
    addLife(past);
    if (categories.includes('daily')) for (const d of past) addComm(segsOf(d).map((s) => s.k));
  }

  let made = 0;
  let error = '';
  let bad = 0;
  if (jobs.length && !ai) error = 'Gemini 키가 없습니다';
  else {
    log(`🌿 묵상 · 주석 만들 것 ${jobs.length}개`);
    await Promise.all(Array.from({ length: workers }, async () => {
      while (jobs.length && !late() && bad < 4) {
        const job = jobs.shift();
        try {
          log(`   ✓ ${job.name}: ${await job.run()}`);
          made++;
          bad = 0;
        } catch (e) {
          error = `${job.name}: ${String(e.message || e)}`.slice(0, 240);
          bad = e.fatal ? 99 : bad + 1; // 잇달아 안 되면 그만두고 다음 실행에 맡깁니다
          log(`   ✗ ${error}`);
        }
      }
    }));
    if (jobs.length) log(`   남은 ${jobs.length}개는 다음에 만듭니다`);
  }
  const days = all.filter(has);
  fs.writeFileSync(life('index.json'), JSON.stringify({ days, left: jobs.length, made, error }));
  log(`🌿 묵상 ${days.length}일, 주석 ${fs.readdirSync(commDir).filter((f) => /^\d/.test(f)).length}장이 준비되어 있습니다`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const env = process.env;
  const { SHEET_ID, GOOGLE_SERVICE_ACCOUNT_JSON } = env;
  if (!SHEET_ID || !GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.error('SHEET_ID 와 GOOGLE_SERVICE_ACCOUNT_JSON 이 필요합니다.');
    process.exit(1);
  }
  const store = sheetStore(createSheetsClient(GOOGLE_SERVICE_ACCOUNT_JSON), SHEET_ID);
  const settings = await store.settings();
  const model = [settings.year_ai_model, env.GEMINI_MODEL, GEMINI_DEFAULT_MODEL].map((m) => String(m || '').trim()).find(isGeminiModel);
  await run({
    store,
    ai: env.GEMINI_API_KEY ? createGemini(env.GEMINI_API_KEY, model) : null,
    aiProblem: 'GitHub 에 GEMINI_API_KEY 가 없습니다',
    youtubeKey: env.YOUTUBE_API_KEY || '',
    categories: String(env.CATEGORIES || 'daily').split(/[\s,]+/).filter(Boolean),
    dates: String(env.DATES || '').split(/[\s,]+/).filter(isDate).slice(0, 14),
    force: env.FORCE === 'true',
    outDir: path.join(ROOT, 'docs/data/year'),
    lifeDir: path.join(ROOT, 'docs/data/life'),
    commDir: path.join(ROOT, 'docs/data/comm'),
    henryDir: path.join(ROOT, 'scripts/mhenry'),
    seeds: readJson(path.join(ROOT, 'scripts/seed-guides.json'), {}),
    defaults: readJson(path.join(ROOT, 'scripts/year-defaults.json'), { channels: [], music: [] }),
  });
}
