#!/usr/bin/env node
// 성경일독 자료를 날마다 준비해서 사이트(docs/data/year)로 내보냅니다.
//   CATEGORIES=daily       오늘부터 열흘치 가운데 빠진 날의 설명 · 퀴즈 · 질문을 Gemini 로 만들기 (DATES 로 날짜 지정, FORCE=true 면 다시 만들기)
//   CATEGORIES=dawn_video  그날의 새벽설교 연결 (없는 날은 정해 둔 채널에서)
//   CATEGORIES=none        새로 만들지 않고 시트 내용을 사이트에 반영만
// 원본은 Google Sheet 의 Year 탭(내용) · Daily 탭(채점용 퀴즈, 설교) · Settings 탭(설정)입니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { torontoDate, torontoHour, isDate, isSunday, fetchReading } from './lib/daily.mjs';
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
export const AHEAD_DAYS = 10; // 며칠 앞까지 미리 만들어 둘지
export const OPEN_DEFAULT = '2027-01-01';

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

export async function run({ store, ai, youtubeKey = '', categories = ['daily'], dates = [], force = false, outDir, now = new Date(), log = console.log, fetchDay = fetchReading, fetchImpl = fetch, seeds = {}, defaults = { channels: [], music: [] }, aiProblem = '' }) {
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
        if (e.fatal) break; // 키 · 모델 문제면 다음 날도 마찬가지
      }
    }
    aiState = { model: ai?.model || '', at: now.toISOString().slice(0, 16) + 'Z', made, ok: !failed.length, error: failed.length ? `${failed[0][0]}: ${failed[0][1]}`.slice(0, 240) : '' };
    if (failed.length) log(`::warning::설명과 퀴즈를 만들지 못한 날이 있습니다 (${failed.map((f) => f[0]).join(', ')})`);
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
    seeds: readJson(path.join(ROOT, 'scripts/seed-guides.json'), {}),
    defaults: readJson(path.join(ROOT, 'scripts/year-defaults.json'), { channels: [], music: [] }),
  });
}
