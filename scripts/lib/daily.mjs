// 날짜 계산과 그날 성경 본문 가져오기 (토론토영락교회 성경 서버. 화면이 쓰는 것과 같은 요청)
// 본문은 AI 에게 설명과 퀴즈를 만들게 할 때만 쓰고, 어디에도 저장하지 않습니다.
export const YN_BIBLE_API = 'https://ynchurch.com/ync/web/getBibleVerses/';
export const TIME_ZONE = 'America/Toronto';

/** 2027-01-06 → bible-20270106 (게임 · 노트에서 쓰는 ID) */
export const dailyId = (date) => `bible-${String(date).replace(/-/g, '')}`;
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

/** 토론토 기준 날짜 (YYYY-MM-DD), offsetDays 만큼 더하거나 빼서 */
export function torontoDate(offsetDays = 0, now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)) - 1, Number(p.slice(8, 10))) + offsetDays * 86400000).toISOString().slice(0, 10);
}
export const torontoHour = (now = new Date()) => Number(new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now));
export const isSunday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay() === 0;

/** 교회 서버 응답 → [{ k: '45.10', book, chapter, verses: [{ n, text }] }] */
export function parseReading(data) {
  const out = [];
  for (const b of data?.bibleVerses || [])
    for (const c of b.chapters || []) {
      const verses = (c.verses || []).map((v) => ({ n: Number(v.verseNo), text: String(v.verse || '').replace(/\s+/g, ' ').trim() })).filter((v) => v.n > 0 && v.text);
      if (verses.length) out.push({ k: `${Number(b.bookID)}.${Number(c.chapterNo)}`, book: String(b.bookName || '').trim(), chapter: Number(c.chapterNo), verses });
    }
  return out;
}

export const fetchReading = (date, opts = {}) => request({ readingDate: date.replace(/-/g, ''), queryList: [{}] }, opts);
async function request(query, { fetchImpl = fetch, timeoutMs = 25_000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(YN_BIBLE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accessLevel: 'PUBLIC', forTodayVerses: false, ...query, languageCode: 'KR', version: 'KNKRV' }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`교회 성경 서버 응답 오류 (${res.status})`);
    return parseReading(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

/** 고른 구절만 { k: '42.1', a: 8, b: 25 } → parseReading 과 같은 모양 하나 (없으면 null) */
export async function fetchPassage({ k, a = 1, b = 999 }, opts = {}) {
  const [book, ch] = k.split('.');
  const whole = a <= 1 && b >= 999;
  const q = { bookID: book.padStart(2, '0'), chapterNo: Number(ch), wholeChapter: whole, ...(whole ? {} : { startVerseNo: a, endVerseNo: b }) };
  return (await request({ queryList: [q] }, opts)).find((p) => p.k === k) || null;
}
