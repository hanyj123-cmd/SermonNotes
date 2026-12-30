// 유튜브 영상 연결
//   ① 장마다 공동체성경읽기 영상: 공동체성경읽기 채널의 「역대하 34장」처럼 제목이 책과 장뿐인 것 (그림이 움직이는 개역개정 영상)
//   ② 날마다 생명의 삶 영상: CGN 생명의 삶 채널(@cgn8459)의 「[생명의 삶 큐티] 제목 | 미가 7:1~6 | 목사 | 261229」
import { fetchDawnVideos, readyOnly } from './dawn.mjs';
import { lifeSegs } from './life.mjs';

const API = 'https://www.googleapis.com/youtube/v3';
export const PRS_UPLOADS = 'UUISl2wEDnzYeg-k_kElfN4Q';
export const CGN_LIFE_UPLOADS = 'UUbaI7e7lhkfLSdMUfd5Fy0Q';
const ALIAS = { 요한1서: '요한일서', 요한2서: '요한이서', 요한3서: '요한삼서', 빌립소서: '빌립보서' }; // 채널이 쓴 이름 → 우리 이름

/** 「역대하 34장」 → '14.34' (다른 말이 붙은 제목은 null) */
export function chapterOfTitle(title, byName) {
  const m = /^(\S+?)\s*(\d+)\s*[장편]$/.exec(String(title).replace(/\s+/g, ' ').trim());
  const b = m && byName.get(ALIAS[m[1]] || m[1]);
  return b ? `${b}.${Number(m[2])}` : null;
}
/** now = 지금 연결표. 찾은 장만 바꾸고 나머지는 그대로 둡니다 */
export async function chapterVideos(now, byName, apiKey, { fetchImpl = fetch, log = () => {} } = {}) {
  const all = await fetchDawnVideos(PRS_UPLOADS, apiKey, { fetchImpl, maxPages: 250 });
  const cand = new Map();
  for (const v of all) {
    const k = chapterOfTitle(v.title, byName);
    if (k && now[k]) cand.set(k, v.video_id);
  }
  // 다른 사이트에서 틀 수 있는 영상인지 확인
  const ids = [...cand.values()];
  const bad = new Set(ids);
  for (let i = 0; i < ids.length; i += 50) {
    const r = await fetchImpl(`${API}/videos?${new URLSearchParams({ part: 'status,contentDetails', id: ids.slice(i, i + 50).join(','), key: apiKey })}`);
    if (!r.ok) throw new Error(`YouTube API 오류 (${r.status})`);
    for (const it of (await r.json()).items || []) {
      const reg = it.contentDetails?.regionRestriction;
      if (it.status?.embeddable && it.status?.privacyStatus !== 'private' && !reg?.blocked?.includes('CA') && !(reg?.allowed && !reg.allowed.includes('CA'))) bad.delete(it.id);
    }
  }
  const out = { ...now };
  let n = 0;
  for (const [k, id] of cand) if (!bad.has(id)) (out[k] = id), n++;
  log(`🎬 장별 영상: 채널 ${all.length}편 가운데 ${cand.size}장을 찾아 ${n}장을 연결했습니다${bad.size ? ` (밖에서 틀 수 없는 영상 ${bad.size})` : ''}. 그대로 둔 장: ${Object.keys(now).filter((k) => !cand.has(k)).join(', ') || '없음'}`);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => { const [x, y] = a.split('.').map(Number), [z, w] = b.split('.').map(Number); return x - z || y - w; }));
}

/** CGN 제목 → { d: '2026-12-29', t: 제목, r: 본문, s: 목사 } */
export function parseLifeTitle(title, byName) {
  if (!/생명의\s*삶/.test(title)) return null;
  const parts = String(title).replace(/^\s*\[[^\]]*\]\s*/, '').split('|').map((x) => x.trim()).filter(Boolean);
  const at = parts.findIndex((x) => /^20?\d{2}[.\-]?\d{2}[.\-]?\d{2}$/.test(x) || /^\d{6}$/.test(x));
  const m = at >= 0 && /(\d{2})[.\-]?(\d{2})[.\-]?(\d{2})$/.exec(parts[at]);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[3]) < 1 || Number(m[3]) > 31) return null;
  const r = parts.find((x, i) => i !== at && lifeSegs(x, byName)) || '';
  return { d: `20${m[1]}-${m[2]}-${m[3]}`, t: parts[0] === r ? '' : parts[0], r, s: parts.find((x) => /(목사|선교사|교수|전도사)$/.test(x)) || '' };
}
/** 묵상 본문표(days)의 날마다 영상. have = 지금까지 연결한 것 */
export async function lifeVideos(have, days, byName, apiKey, { fetchImpl = fetch, log = () => {}, maxPages = 3 } = {}) {
  const found = new Map();
  for (const v of await fetchDawnVideos(CGN_LIFE_UPLOADS, apiKey, { fetchImpl, maxPages })) {
    const x = parseLifeTitle(v.title, byName);
    if (!x || !days[x.d] || found.has(x.d) || have[x.d]?.id === v.video_id) continue;
    const ours = lifeSegs(days[x.d], byName);
    const theirs = x.r && lifeSegs(x.r, byName);
    if (theirs && ours && theirs[0].k !== ours[0].k) {
      log(`   ${x.d} 영상 본문(${x.r})이 본문표(${days[x.d]})와 달라 연결하지 않습니다`);
      continue;
    }
    found.set(x.d, { video_id: v.video_id, title: v.title, published: v.published, x });
  }
  const list = [...found.values()];
  const out = { ...have };
  for (let i = 0; i < list.length; i += 50) for (const v of await readyOnly(list.slice(i, i + 50), apiKey, fetchImpl, log)) out[v.x.d] = { id: v.video_id, t: v.x.t.slice(0, 100), s: v.x.s.slice(0, 40) };
  log(`🎬 생명의 삶 영상: ${Object.keys(out).length}일 연결 (새로 ${Object.keys(out).filter((d) => out[d].id !== have[d]?.id).join(', ') || '없음'})`);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/* ---------- 장마다의 설교와 강의: 정해 둔 채널 안에서만 ---------- */
export const LECTURE_CHANNELS = [
  ['CBS성서학당', 'UCxFohOTbYm0KpjF9krPp9zA'],
  ['삼일교회', 'UCdUkQwI7Ozo5KnTGMPhzuhw'],
  ['분당우리교회', 'UCBh3Qv-rKu6ZDxEcrio70Hw'],
  ['CGN', 'UCB8GtWm-5xKmIeh9ssIDyBA'],
  ['CGN 생명의 삶', 'UCbaI7e7lhkfLSdMUfd5Fy0Q'],
  ['온누리교회', 'UC-JbwIkZI1f3Bings3VO3Sg'],
  ['선한목자교회', 'UCjXMsndMsc538jppd4zqnCg'],
];
/** 제목이 그 장을 다루는지. 「로마서 2:1-16」 「롬 2장」 「스가랴 9-14장」 은 맞고, 「로마서 2강」 은 아닙니다. 다루는 장 수를 돌려줍니다 (아니면 0) */
export function lectureSpan(title, name, short, c) {
  const t = String(title || '').replace(/[\u200b-\u200f\ufeff]/g, '').replace(/[~–—〜]/g, '-');
  if (/통독|성경\s*읽기|낭독|찬양|워십|특송|어린이|유치부|유아|shorts/i.test(t)) return 0;
  let best = 0;
  for (const b of new Set([name, short].filter(Boolean)))
    for (const m of t.matchAll(new RegExp(`(^|[^가-힣])${b}\\s*(?:제\\s*)?(\\d{1,3})\\s*([장편]?)\\s*(?::\\s*\\d+[상하]?)?(?:\\s*-\\s*(\\d{1,3})\\s*(:\\s*\\d+)?\\s*([장편]?))?\\s*([강회번부과]?)`, 'g'))) {
      const from = Number(m[2]);
      const verse = /^[^-]*:/.test(m[0]);
      // 「2:1-16」의 16은 절, 「2-3장」 「2:1-3:4」의 3은 장
      const to = m[4] && (m[5] || (!verse && !m[3]) || m[6]) ? Number(m[4]) : from;
      if (m[7] && !verse && !m[3] && !m[6]) continue; // 「로마서 2강」
      if (!verse && !m[3] && !m[6]) continue; // 「로마서 2」 만으로는 장인지 알 수 없음
      if (c >= from && c <= to) best = best ? Math.min(best, to - from + 1) : to - from + 1;
    }
  return best;
}
const secs = (iso) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso || ''));
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
};
/**
 * have = { _: { d, n }, '45.2': { at, v: [{ id, t, ch, m }] } }. 가까운 날의 장부터 채웁니다.
 * 유튜브 찾기는 한 번에 100점이고 하루 10,000점까지라, 하루 budget 번까지만 찾습니다.
 */
export async function chapterLectures(have, chapters, apiKey, { today, fetchImpl = fetch, log = () => {}, budget = 63 } = {}) {
  const out = { ...have };
  const used = have._?.d === today ? have._ : { d: today, n: 0 };
  const old = (at) => (Date.parse(today) - Date.parse(at)) / 86400000 > 45; // 못 찾은 장은 한참 뒤에 다시
  const call = async (ep, p) => {
    const r = await fetchImpl(`${API}/${ep}?${new URLSearchParams({ ...p, key: apiKey })}`);
    if (!r.ok) throw new Error(`YouTube API 오류 (${r.status})`);
    return r.json();
  };
  let made = 0;
  try {
    for (const x of chapters) {
      const cur = out[x.k];
      if (cur && (cur.v.length || !old(cur.at))) continue;
      if (used.n + LECTURE_CHANNELS.length > budget) break;
      const ref = `${x.name} ${x.c}${x.name === '시편' ? '편' : '장'}`;
      const picks = [];
      for (const [ch, channelId] of LECTURE_CHANNELS) {
        used.n++;
        const d = await call('search', { part: 'snippet', type: 'video', channelId, q: ref, maxResults: '25', videoEmbeddable: 'true' });
        const hit = (d.items || []).map((it) => ({ id: it.id?.videoId, n: lectureSpan(plain(it.snippet?.title), x.name, x.short, x.c) })).filter((y) => y.id && y.n && y.n <= 4).slice(0, 6);
        if (!hit.length) continue;
        const det = await call('videos', { part: 'snippet,status,contentDetails', id: hit.map((y) => y.id).join(',') });
        const ok = (det.items || []).filter((it) => it.snippet?.channelId === channelId && it.snippet?.liveBroadcastContent === 'none' && it.status?.embeddable && it.status?.privacyStatus !== 'private' && secs(it.contentDetails?.duration) >= 300 && secs(it.contentDetails?.duration) <= 5400);
        ok.sort((a, b) => hit.find((y) => y.id === a.id).n - hit.find((y) => y.id === b.id).n); // 그 장만 다룬 것 먼저
        for (const it of ok.slice(0, 2)) picks.push({ id: it.id, t: plain(it.snippet.title).slice(0, 110), ch, m: Math.round(secs(it.contentDetails.duration) / 60) });
      }
      out[x.k] = { at: today, v: picks };
      made++;
      log(`   🎓 ${ref}: ${picks.length}편 (${[...new Set(picks.map((p) => p.ch))].join(', ') || '없음'})`);
    }
  } catch (e) {
    log(`::warning::설교와 강의를 찾다가 멈췄습니다: ${String(e.message || e).slice(0, 160)}`);
  }
  out._ = used;
  log(`🎓 설교와 강의: 새로 ${made}장, 오늘 찾기 ${used.n}번`);
  return out;
}
const plain = (s) => String(s || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
