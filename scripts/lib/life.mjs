// 생명의 삶 본문으로 하루 묵상 자료 만들기 (글은 모두 새로 씁니다)
import { SYSTEM, WORD_RULE, hanja, QUIZ_RULES, passage, text, cleanQuestion, copiesVerse, sureQuestions, pickQuestions, placeAnswers } from './guide.mjs';

export const LIFE_QUIZ = 5;

/** '미가 4:6-5:1' → [{ k: '33.4', a: 6, b: 999 }, { k: '33.5', a: 1, b: 1 }]. books = Map(이름 → 번호) */
export function lifeSegs(ref, books) {
  const m = /^(.+?)\s*(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(String(ref || '').trim().replace(/[~–—]/g, '-'));
  const book = m && books.get(m[1].trim());
  if (!book) return null;
  const [c1, a, c2, b] = [Number(m[2]), Number(m[3]), Number(m[4] || m[2]), Number(m[5] || m[3])];
  if (c2 < c1 || (c1 === c2 && b < a) || c2 - c1 > 5) return null;
  return Array.from({ length: c2 - c1 + 1 }, (_, i) => ({ k: `${book}.${c1 + i}`, a: i ? 1 : a, b: c1 + i === c2 ? b : 999 }));
}

/** 시트를 CSV 로 받은 글 → { 날짜: '누가복음 1:8-25' } (모양이 맞는 줄만) */
export function parsePlanCsv(csv, books) {
  const days = {};
  for (const line of String(csv || '').split(/\r?\n/)) {
    const m = /^"?(\d{4}-\d{2}-\d{2})"?\s*,\s*"?([^",]+)"?/.exec(line);
    if (m && lifeSegs(m[2], books)) days[m[1]] = m[2].trim();
  }
  return days;
}

export const lifePrompt = (ref, reading, before, after) => `오늘 하루 묵상할 짧은 본문으로 묵상을 돕는 자료를 만들어 주세요.
오늘 본문: ${ref}${before ? `\n어제 본문: ${before}` : ''}${after ? `\n내일 본문: ${after}` : ''} (흐름을 이어 줄 때만 참고)

--- 본문 (개역개정) ---
${passage(reading)}
--- 본문 끝 ---

아래 모양의 JSON 으로만 답하세요.
{ "t": "오늘 묵상의 제목 (20자 안팎)",
  "p": "줄거리. 이 본문에서 누가 무엇을 하고 무슨 일이 있는지 차례대로 3~5문장 (150~260자)",
  "g": ["묵상 길잡이 첫 문단 (200~320자): 이 본문이 놓인 큰 이야기와 배경. 언제 어디서 누구에게 한 말인지, 앞에서 무슨 일이 있었는지", "묵상 길잡이 둘째 문단 (200~320자): 이 본문이 하나님에 대해, 예수님에 대해 무엇을 보여 주는지. 어디에 마음을 두고 천천히 읽으면 좋을지"],
  "w": [ ["본문에 나온 어려운 말", "쉬운 뜻풀이 한 문장", "한자 (순우리말이면 빈칸)"] ],
  "th": ["묵상 질문 2개"],
  "ap": ["오늘 바로 해 볼 일 3가지"],
  "pr": ["따라 하는 기도. 3~4문단"],
  "q": [ { "k": "문제가 나온 장 번호 (${reading.map((p) => p.k).join(', ')})", "q": "질문", "o": ["보기 4개"], "a": 정답 번호(0부터), "y": "풀이" } ] }

· w 는 2~6개. ${WORD_RULE}
· th 는 정해진 답이 없는 열린 질문. 본문의 장면이나 말씀에서 출발해 내 마음과 생활을 비추어 보게 하세요. 시험 문제처럼 묻지 말고, 죄책감을 주지 마세요. 각각 50~120자.
· ap 는 오늘 안에 정말 할 수 있는 작고 구체적인 행동 3가지. 본문 내용에서 나온 것이어야 해요. 「사랑하기」 「기도하기」처럼 막연하면 안 되고, 언제 누구에게 무엇을 할지 떠올릴 수 있게. 돈이 들거나 위험하거나 남에게 부담이 되는 일은 빼세요. 서로 다른 일로. 각각 25~60자, 「~하기」로 끝내세요.
· pr 은 하루를 시작하며 소리 내어 따라 하는 기도. 「하나님 아버지,」로 시작해 오늘 본문 내용으로 감사하고, 나를 돌아보고, 오늘 하루를 맡기고, 「예수님의 이름으로 기도합니다. 아멘.」으로 끝내세요. 모두 합쳐 220~380자. 「저」의 말로, 쉬운 높임말로.
· q 는 8문제. 본문을 읽고 이해했는지 가볍게 확인하는 수준으로.
${QUIZ_RULES}
· 해석이 갈리는 곳은 본문이 분명히 말하는 데까지만 쓰세요. 본문에 없는 일을 지어내지 마세요. 연대는 「쯤」을 붙이고 확실하지 않으면 쓰지 마세요.`;

/** 화면에 내보낼 수 있는지 확인하고 다듬습니다 */
export function checkLife(g) {
  const list = (v, n, max) => (Array.isArray(v) ? v : []).map((x) => text(x, max)).filter(Boolean).slice(0, n);
  const out = {
    t: text(g?.t, 60),
    p: text(g?.p, 700),
    g: list(g?.g, 3, 900),
    w: (Array.isArray(g?.w) ? g.w : []).map((x) => [text(x?.[0], 40), text(x?.[1], 300), ...hanja(x)]).filter((x) => x[0] && x[1]).slice(0, 8),
    th: list(g?.th, 2, 300),
    ap: list(g?.ap, 3, 160),
    pr: list(g?.pr, 6, 500),
    q: (Array.isArray(g?.q) ? g.q : []).map((x) => cleanQuestion(x)).filter(Boolean).map(({ q, o, a, y }) => ({ q, o, a, y })),
  };
  if (!out.t || !out.p) throw new Error('제목이나 줄거리가 없습니다');
  if (out.g.length < 2) throw new Error('묵상 길잡이가 두 문단이 아닙니다');
  if (out.th.length !== 2) throw new Error('묵상 질문이 두 개가 아닙니다');
  if (out.ap.length < 2) throw new Error('오늘 해 볼 일이 모자랍니다');
  if (!/아멘/.test(out.pr.at(-1) || '')) throw new Error('기도가 끝까지 쓰이지 않았습니다');
  if (out.q.length !== LIFE_QUIZ) throw new Error(`퀴즈가 ${out.q.length}문제입니다`);
  return out;
}

export async function buildLife(date, ref, reading, { ai, before = '', after = '', log = () => {} }) {
  let draft = null;
  let why = '';
  for (let i = 0; i < 3 && !draft; i++) {
    const g = await ai.ask(SYSTEM, lifePrompt(ref, reading, before, after) + (why ? `\n\n지난번 답은 이래서 쓸 수 없었습니다: ${why}` : ''));
    try {
      const filler = Array.from({ length: LIFE_QUIZ }, (_, n) => ({ q: `임시 ${n}`, o: ['가', '나', '다', '라'], a: 0, y: '임시' }));
      checkLife({ ...g, q: filler });
      if (copiesVerse({ ch: [{ s: g.p, l: g.g }] }, reading)) throw new Error('성경 번역문이 길게 그대로 들어 있습니다. 당신의 말로 풀어 주세요');
      draft = g;
    } catch (e) {
      why = e.message;
      log(`   다시 만듭니다: ${why}`);
    }
  }
  if (!draft) throw new Error(why);
  const keys = [...new Set(reading.map((p) => p.k))];
  const { good, dropped } = await sureQuestions(date, reading, draft.q, { ai, log, count: LIFE_QUIZ });
  return { guide: checkLife({ ...draft, q: placeAnswers(pickQuestions(good, keys, LIFE_QUIZ), `life${date}`) }), dropped };
}
