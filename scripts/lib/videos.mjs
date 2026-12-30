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
