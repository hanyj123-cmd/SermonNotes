// 그날의 설교 찾기
//   ① 토론토영락교회 새벽기도 재생목록(관리 화면에서 바꿀 수 있음)과 그 채널의 업로드에서 날짜가 맞는 새벽설교
//   ② 새벽설교가 없는 날(주일, 특별 집회 등)은 정해 둔 채널들 안에서만 그날 본문 설교를 찾습니다
//   관리 화면에서 직접 넣은 영상(manual)은 건드리지 않습니다. 결과는 Daily 탭의 dawn_json 열에 둡니다.
import { torontoDate, TIME_ZONE } from './daily.mjs';

export const DAWN_DEFAULT_PLAYLIST = 'https://youtube.com/playlist?list=PLexqr1dnrjPzF_IXx_pR1YRKUx13rX7CT&si=sZADQZD6sK25peYz';
const API = 'https://www.googleapis.com/youtube/v3';

export function extractPlaylistId(input) {
  const s = String(input || '').trim();
  if (/^(PL|UU|OL|FL|LL)[\w-]{10,}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const list = u.searchParams.get('list');
    if (list) return list;
  } catch {
    /* not a URL */
  }
  return null;
}

export function classifyVideo(item) {
  if (!item) return { ready: false, reason: '영상을 찾을 수 없음 (삭제 또는 비공개)' };
  const live = item.snippet?.liveBroadcastContent;
  if (live === 'upcoming') return { ready: false, reason: '예정된 라이브/프리미어 (아직 영상이 없음)' };
  if (live === 'live') return { ready: false, reason: '지금 라이브 중 (방송이 끝난 뒤 처리)' };
  const privacy = item.status?.privacyStatus;
  if (privacy === 'private') return { ready: false, reason: '비공개 영상' };
  const upload = item.status?.uploadStatus;
  if (upload === 'uploaded') return { ready: false, reason: '업로드 처리 중' };
  if (upload === 'failed' || upload === 'rejected' || upload === 'deleted') return { ready: false, reason: `사용할 수 없는 영상 (${upload})` };
  if (item.contentDetails?.duration === 'P0D') return { ready: false, reason: '아직 재생 시간이 없는 영상 (방송 직후 처리 중)' };
  return { ready: true, reason: '' };
}

/** Settings 의 dawn_playlist → 재생목록 ID (잘못됐으면 기본값) */
export function dawnPlaylistId(setting) {
  return extractPlaylistId(setting) || extractPlaylistId(DAWN_DEFAULT_PLAYLIST);
}

/** ISO 시각 → 토론토 날짜 */
export function torontoDayOf(iso) {
  const t = new Date(iso);
  if (isNaN(t)) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
}

/**
 * 영상이 어느 날의 새벽기도인지: 제목의 날짜("[2026.10.09]", "2026-10-09", "26.10.09", "10월 9일")가 있으면 그것,
 * 없으면 유튜브에 올라간(방송된) 시각의 토론토 날짜.
 */
export function dawnDateOf(title, publishedIso) {
  const t = String(title || '');
  const pub = torontoDayOf(publishedIso);
  let m = /(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /(?:^|[^\d])(\d{2})\.(\d{1,2})\.(\d{1,2})(?:[^\d]|$)/.exec(t);
  if (m) return `20${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(t);
  if (m && pub) return `${pub.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return pub;
}

async function api(endpoint, params, apiKey, fetchImpl) {
  const res = await fetchImpl(`${API}/${endpoint}?${new URLSearchParams({ ...params, key: apiKey })}`);
  if (!res.ok) throw new Error(`YouTube API 오류 (${res.status}) ${(await res.text().catch(() => '')).slice(0, 200)}`);
  return res.json();
}

/** 재생목록 영상 전부(최대 maxPages×50) → 최근 것부터 [{ video_id, title, published }] */
export async function fetchDawnVideos(playlistId, apiKey, { fetchImpl = fetch, maxPages = 20 } = {}) {
  const out = [];
  let pageToken = '';
  for (let page = 0; page < maxPages; page++) {
    const data = await api('playlistItems', { part: 'snippet,contentDetails,status', playlistId, maxResults: '50', ...(pageToken ? { pageToken } : {}) }, apiKey, fetchImpl);
    for (const it of data.items || []) {
      const id = it.contentDetails?.videoId;
      const title = String(it.snippet?.title || '');
      if (!id || /^(Private|Deleted) video$/.test(title) || it.status?.privacyStatus === 'private') continue;
      out.push({ video_id: id, title, published: it.contentDetails?.videoPublishedAt || it.snippet?.publishedAt || '' });
    }
    pageToken = data.nextPageToken || '';
    if (!pageToken) break;
  }
  return out.sort((a, b) => String(b.published).localeCompare(String(a.published)));
}

/** 재생목록을 만든 채널의 "업로드" 목록 ID (UC… → UU…). 알 수 없으면 '' */
export async function channelUploadsId(playlistId, apiKey, fetchImpl = fetch) {
  const data = await api('playlists', { part: 'snippet', id: playlistId }, apiKey, fetchImpl);
  const ch = String(data.items?.[0]?.snippet?.channelId || '');
  return /^UC[\w-]{10,}$/.test(ch) ? `UU${ch.slice(2)}` : '';
}

/** 아직 볼 수 없는 영상(예정된 라이브, 방송 중, 처리 중)은 뺍니다 */
export async function readyOnly(videos, apiKey, fetchImpl = fetch, log = () => {}) {
  if (!videos.length) return videos;
  const data = await api('videos', { part: 'snippet,status,contentDetails', id: videos.map((v) => v.video_id).join(',') }, apiKey, fetchImpl);
  const byId = new Map((data.items || []).map((it) => [it.id, it]));
  return videos.filter((v) => {
    const it = byId.get(v.video_id);
    let st = classifyVideo(it);
    // 공개된 영상인데 YouTube 가 오래 "업로드 처리 중"(고화질 처리)으로 두는 일이 있습니다. 재생 시간이 있으면 볼 수 있으니 연결합니다.
    const dur = String(it?.contentDetails?.duration || '');
    if (!st.ready && it?.status?.uploadStatus === 'uploaded' && it?.status?.privacyStatus !== 'private' && !['upcoming', 'live'].includes(it?.snippet?.liveBroadcastContent) && dur && dur !== 'P0D') st = { ready: true, reason: '' };
    if (!st.ready) log(`   건너뜀 ${v.video_id} (${dawnDateOf(v.title, v.published)}): ${st.reason}`);
    return st.ready;
  });
}

/**
 * 날짜별 새벽기도 영상 찾기.
 * @param rows   Daily 탭 줄들 (date, dawn_json …)
 * @param dates  연결할 날짜들 (기본: 최근 7일)
 * @returns [{ date, dawn }]  새로 붙이거나 바꿀 것만 (직접 넣은 영상은 건드리지 않음)
 */
export async function findDawnUpdates({ rows, playlistId, apiKey, dates, force = false, fetchImpl = fetch, now = new Date(), log = () => {} }) {
  const want = dates && dates.length ? dates : Array.from({ length: 7 }, (_, i) => torontoDate(-i, now));
  const byDate = new Map((rows || []).map((r) => [r.date, r]));
  const current = (d) => {
    try {
      return JSON.parse(byDate.get(d)?.dawn_json || 'null');
    } catch {
      return null;
    }
  };
  const todo = want.filter((d) => {
    const cur = current(d);
    if (cur && cur.manual) return false; // 관리자가 직접 넣은 영상은 그대로
    return force || !cur || !cur.video_id;
  });
  if (!todo.length) {
    log(`🙏 새벽기도 영상: ${want[0]} 등 확인할 날이 모두 연결되어 있습니다.`);
    return [];
  }
  const all = await fetchDawnVideos(playlistId, apiKey, { fetchImpl });
  const updates = [];
  const done = new Set();
  const match = async (videos) => {
    const left = todo.filter((d) => !done.has(d));
    const cands = videos.filter((v) => left.includes(dawnDateOf(v.title, v.published))).slice(0, 40);
    const ready = await readyOnly(cands, apiKey, fetchImpl, log);
    for (const d of left) {
      const v = ready.find((x) => dawnDateOf(x.title, x.published) === d); // 그 날 가장 나중에 올라온 영상
      if (!v) continue;
      done.add(d);
      const cur = current(d);
      if (cur && cur.video_id === v.video_id) continue;
      updates.push({ date: d, dawn: { video_id: v.video_id, title: v.title, published: v.published, manual: false, at: now.toISOString() } });
    }
  };
  await match(all);
  // 교회가 재생목록에는 하루 늦게 넣는 일이 많아서, 못 찾은 날은 채널의 "업로드"(라이브 포함, 바로 올라옴)에서 새벽기도 영상을 찾습니다
  let fromChannel = 0;
  if (todo.some((d) => !done.has(d))) {
    try {
      const uploads = await channelUploadsId(playlistId, apiKey, fetchImpl);
      if (!uploads) log('   채널 업로드 목록을 알 수 없습니다 (재생목록의 채널 정보 없음)');
      if (uploads) {
        const recent = (await fetchDawnVideos(uploads, apiKey, { fetchImpl, maxPages: 1 })).filter((v) => /새벽/.test(v.title));
        log(`   채널 업로드(${uploads}) 새벽기도 최근: ${recent.slice(0, 3).map((v) => `${dawnDateOf(v.title, v.published)} ${v.title.slice(0, 40)}`).join(' | ') || '없음'}`);
        const before = updates.length;
        await match(recent);
        fromChannel = updates.length - before;
      }
    } catch (e) {
      log(`   채널 업로드 확인 실패: ${String(e.message || e).slice(0, 160)}`);
    }
  }
  log(`🙏 새벽기도 영상: 재생목록 ${all.length}편 확인${fromChannel ? ` + 채널 업로드에서 ${fromChannel}일` : ''} → ${updates.length}일 연결 (${updates.map((u) => u.date).join(', ') || '새로 연결할 영상 없음'})`);
  return updates;
}

/* ---------- 새벽설교가 없는 날: 정해 둔 채널 안에서 그날 본문 설교 ---------- */
const norm = (s) => String(s || '').toLowerCase().replace(/[\s·|.,_-]+/g, '');
const seconds = (iso) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso || ''));
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
};
/** 제목이 그 장의 설교인지: 「로마서 10장」 「롬 10:」 「로마서10:9-13」 (다른 장이면 false) */
export function titleHasChapter(title, name, short, chapter) {
  const t = String(title || '').replace(/\s+/g, '');
  return [name, short].some((b) => new RegExp(`(^|[^가-힣])${b}(제)?${chapter}(장|편|:|강)`).test(t) || (b === name && new RegExp(`${b}(제)?${chapter}(장|편|:|강)`).test(t)));
}
/** chapters: [{ name, short, c }] → { video_id, title, ch, kind:'other' } 또는 null */
export async function findOtherSermon(chapters, channels, apiKey, { fetchImpl = fetch, log = () => {} } = {}) {
  const allow = new Set(channels.map(norm));
  for (const x of [...chapters].reverse().slice(0, 3)) {
    // 뒤의 장(대개 신약)부터 찾습니다
    const q = `${x.name} ${x.c}${x.name === '시편' ? '편' : '장'} 설교`;
    const found = [];
    for (const extra of ['', ` ${channels[Math.abs(x.c) % channels.length]}`]) {
      const data = await api('search', { part: 'snippet', type: 'video', q: q + extra, maxResults: '50', relevanceLanguage: 'ko', videoEmbeddable: 'true' }, apiKey, fetchImpl);
      for (const it of data.items || []) if (allow.has(norm(it.snippet?.channelTitle)) && titleHasChapter(it.snippet?.title, x.name, x.short, x.c)) found.push(it.id?.videoId);
      if (found.length) break;
    }
    if (!found.length) continue;
    const det = await api('videos', { part: 'snippet,status,contentDetails', id: [...new Set(found)].slice(0, 20).join(',') }, apiKey, fetchImpl);
    const v = (det.items || []).find((it) => classifyVideo(it).ready && allow.has(norm(it.snippet?.channelTitle)) && seconds(it.contentDetails?.duration) >= 300 && seconds(it.contentDetails?.duration) <= 5400);
    if (v) {
      log(`   다른 채널 설교: ${v.snippet.channelTitle} 「${v.snippet.title}」`);
      return { video_id: v.id, title: v.snippet.title, ch: v.snippet.channelTitle, kind: 'other', manual: false };
    }
  }
  return null;
}
