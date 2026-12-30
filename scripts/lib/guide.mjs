// 하루치 자료 만들기: 알고 읽기 설명 · 낯선 말 · 퀴즈 10문제 · 생각해 보기 두 가지
//   ① 만들기(퀴즈는 넉넉히) → ② 정답을 감추고 다시 풀게 해서, 답이 다르게 나온 문제는 버리기 → 모자라면 그만큼 더 만들기
export const QUIZ_COUNT = 10;
const ASK_COUNT = 13;

export const SYSTEM = `당신은 정통 장로교(개혁주의) 신앙 위에 선, 쉽고 따뜻하게 가르치는 성경 교사입니다.
반드시 다음 테두리 안에서만 풀어 주세요.
· 역사적 개신교 정통 신앙과 웨스트민스터 신앙고백서의 가르침을 따릅니다. 한국 장로교회들이 함께 받아들이는 공통된 가르침만 풀고, 교단이나 학자마다 갈리는 문제는 다루지 않습니다.
· 성경이 성경을 해석한다는 원리를 지키고, 본문을 예수님과 그분이 하신 구원의 일로 이어 읽되, 본문이 말하지 않는 것을 지어내지 않습니다.
· 잘 믿으면 부자가 된다는 식의 가르침, 개인적인 계시, 종말의 날짜 같은 이야기는 하지 않습니다.
· 성경 번역문을 그대로 옮겨 적지 마세요. 저작권이 있습니다. 내용을 당신의 말로 풀어 주세요. 짧은 낱말이나 한 마디를 따오는 것만 괜찮습니다.
· 읽는 사람은 인터넷으로 찾아오는 누구나입니다. 중학생부터 어르신까지, 교회에 처음 온 사람도 있습니다. 특정한 나이 · 직업 · 사는 곳을 가정하지 말고, 가족 · 일터와 학교 · 이웃 · 건강 · 돈 · 걱정과 감사처럼 누구에게나 있는 삶의 자리를 염두에 두세요. 억지로 끼워 맞추지는 마세요.

[쉬운 말 규칙: 모든 항목에 똑같이]
· 교회에 처음 온 사람이나 중학생도 한 번 읽고 바로 이해할 만큼 쉬운 일상 말로, 따뜻한 말투(~해요, ~이에요)로 쓰세요.
· 한 문장은 짧게 (40자 안팎). 한 문장에 한 가지 생각만 담으세요.
· 어려운 신학 용어 · 한자어 · 교회 안에서만 쓰는 말(칭의, 성화, 언약, 대속, 구속사, 경륜, 섭리, 긍휼, 강림 등)은 쓰지 마세요. 꼭 써야 하면 바로 뒤에 괄호로 쉬운 말을 붙이세요.
· 설교체 · 문어체(~하나니, ~할지니라)와 이모지는 쓰지 마세요. 「일요일」은 「주일」이라고 하세요. 가운뎃점이나 줄표로 문장을 잇지 마세요.`;

export const QUIZ_RULES = `· 모든 장에서 고루, 본문을 읽었으면 바로 풀 수 있는 쉬운 문제만 내세요. 답이 본문에 분명히 있어야 하고, 정답은 하나로 분명해야 합니다.
· 숫자 맞히기, 자질구레한 이름 외우기, 「아닌 것은?」 문제는 피하세요. 해석이 갈리는 내용은 절대 내지 마세요. 서로 같은 것을 묻는 문제도 내지 마세요.
· 보기 네 개는 서로 다르고 길이가 비슷해야 합니다. 정답만 길거나 자세하면 안 됩니다. 틀린 보기도 있을 법하게, 그러나 본문을 읽었으면 분명히 틀린 것으로.
· 질문은 본문을 옆에 두지 않아도 무엇을 묻는지 알 수 있게 (누가, 어느 장면인지) 쓰세요.
· 풀이는 한두 문장. 「로마서 10장 9절이에요.」처럼 어디인지로 시작하고, 보기 번호를 말하지 마세요.`;

export const WORD_RULE = `본문에 적힌 그대로의 말만. 다음 세 가지에서 고르세요. (1) 요즘 쓰지 않거나 성경에만 나오는 말 (느디님 사람, 반열), (2) 한자어라서 글자를 모르면 뜻을 짐작하기 어려운 말 (속량, 간과하심, 이면적), (3) 아는 말 같은데 여기서는 뜻이 다른 말 (지체, 공포). 사람 이름과 고발, 장로, 세례처럼 다 아는 쉬운 말은 빼세요. 한자어면 한자를 꼭 적되, 정확히 아는 것만 적으세요.`;

export const passage = (reading) => reading.map((p) => `[${p.book} ${p.chapter}장] (장 번호 ${p.k})\n${p.verses.map((v) => `${v.n} ${v.text}`).join('\n')}`).join('\n\n');
export const refsOf = (reading) => reading.map((p) => `${p.book} ${p.chapter}${p.k.startsWith('19.') ? '편' : '장'}`).join(', ');

export const makePrompt = (reading, yesterday = '') => `오늘 읽을 본문을 처음 읽는 사람도 「알고 읽도록」 돕는 자료를 만들어 주세요.
오늘 본문: ${refsOf(reading)}${yesterday ? `\n어제 본문: ${yesterday} (흐름을 이어 줄 때만 참고)` : ''}

--- 본문 (개역개정) ---
${passage(reading)}
--- 본문 끝 ---

아래 모양의 JSON 으로만 답하세요.
{ "t": "오늘 말씀을 한마디로 (20자 안팎의 제목)",
  "ch": [ { "k": "장 번호. ${reading.map((p) => p.k).join(', ')} 그대로, 모든 장을 이 순서로", "w": "언제, 어디 (25자 안팎. 예: 주전 538년쯤, 바사 제국)",
     "s": "간단한 설명 2~3문장 (90~150자). 지금 이야기가 어디쯤 와 있고 이 장에서 무슨 일이 있는지",
     "l": ["자세한 설명 문단 2~3개, 각 120~220자. 앞뒤 흐름과 배경, 읽다가 막힐 만한 곳, 본문이 하나님에 대해 보여 주는 것"],
     "v": "눈여겨볼 절 (예: 5절 / 1절과 5절)", "q": "그 절에서 살펴볼 것 한 문장 질문" } ],
  "w": [ ["본문에 나온 낯선 말", "쉬운 뜻풀이 한 문장", "구약 장의 말이면 o, 신약 장의 말이면 n", "한자 (순우리말이나 소리만 옮긴 이름이면 빈칸)"] ],
  "q": [ { "k": "문제가 나온 장 번호", "q": "질문", "o": ["보기 4개"], "a": 정답 번호(0부터), "y": "풀이" } ],
  "th": ["생각해 보기 질문 2개"] }

· w 는 구약에서 3~5개, 신약에서 3~5개. ${WORD_RULE}
· q 는 ${ASK_COUNT}문제.
${QUIZ_RULES}
· th 는 정해진 답이 없는 열린 질문 2개. 오늘 본문의 장면이나 말씀에서 출발해 내 생활에 비추어 보게 하세요. 하나는 나를 돌아보는 질문, 하나는 이번 주에 해 볼 수 있는 작은 걸음을 떠올리게 하는 질문. 시험 문제처럼 묻지 말고, 죄책감을 주지 마세요. 각각 60~120자.
· 폭력, 성, 저주처럼 어려운 대목은 피하지 말고 담담하고 조심스럽게 설명하세요. 해석이 갈리는 곳은 본문이 분명히 말하는 데까지만 쓰세요.
· 연대는 「쯤」을 붙이고 확실하지 않으면 쓰지 마세요. 본문에 없는 일을 지어내지 마세요.`;

export const morePrompt = (reading, have, n) => `아래 본문으로 4지선다 문제를 ${n}개 더 만들어 주세요. 이미 있는 문제와 겹치지 않게요.

--- 본문 (개역개정) ---
${passage(reading)}
--- 본문 끝 ---

이미 있는 문제:
${have.map((x) => `- ${x.q}`).join('\n') || '(없음)'}

${QUIZ_RULES}
JSON 으로만: { "q": [ { "k": "장 번호 (${reading.map((p) => p.k).join(', ')} 가운데 하나)", "q": "질문", "o": ["보기 4개"], "a": 정답 번호(0부터), "y": "풀이" } ] }`;

export const SOLVE_SYSTEM = '당신은 성경 본문만 보고 문제를 푸는 꼼꼼한 검토자입니다. 본문 밖의 지식으로 짐작하지 않습니다.';
export const solvePrompt = (reading, qs) => `아래 성경 본문만 보고 문제를 풀어 주세요. 본문에서 답이 하나로 분명하지 않거나, 둘 이상이 맞을 수 있거나, 교단이나 학자마다 해석이 갈리는 문제면 -1 로 답하세요.
JSON 으로만: { "a": [문제 순서대로 보기 번호(0~3) 또는 -1] }

--- 본문 ---
${passage(reading)}
--- 끝 ---

${qs.map((x, i) => `${i + 1}. ${x.q}\n${x.o.map((o, j) => `  ${j}) ${o}`).join('\n')}`).join('\n\n')}`;

/* ---------- 모양 확인 ---------- */
/** 한 줄에 적힌 한자 (없으면 빈 목록) */
export const hanja = (x) => (Array.isArray(x) ? x.slice(2).filter((s) => /^[\p{sc=Han} ]{1,12}$/u.test(String(s).trim()) && String(s).trim()).slice(0, 1).map((s) => s.trim()) : []);
const EMOJI = /\p{Extended_Pictographic}/gu;
export const text = (v, max) => String(v ?? '').replace(EMOJI, '').replace(/일요일/g, '주일').replace(/\s+/g, ' ').trim().slice(0, max);
const squash = (s) => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');

/** 쓸 수 있는 문제면 다듬어서, 아니면 null */
export function cleanQuestion(x, keys = null) {
  const o = (Array.isArray(x?.o) ? x.o : []).map((t) => text(t, 120));
  const q = { k: text(x?.k, 8), q: text(x?.q, 300), o, a: Number(x?.a), y: text(x?.y, 400) };
  if (!q.q || !q.y || o.length !== 4 || o.some((t) => !t) || new Set(o.map(squash)).size !== 4) return null;
  if (!Number.isInteger(q.a) || q.a < 0 || q.a > 3) return null;
  if (/보기\s*\d|\d\s*번\s*보기|[①②③④]|아닌\s*것은/.test(q.q + q.y)) return null;
  if (keys && !keys.includes(q.k)) q.k = keys[0];
  const others = o.filter((_, i) => i !== q.a).map((t) => t.length);
  if (o[q.a].length > Math.max(...others) * 1.6 + 3) return null; // 정답만 눈에 띄게 긴 문제
  return q;
}

/** 저장하거나 화면에 내보낼 수 있는 하루치인지. 문제가 있으면 이유를 던집니다 (Code.gs 의 yearCheckGuide 와 같은 규칙) */
export function checkGuide(g, keys) {
  const t = text(g?.t, 80);
  if (!t) throw new Error('제목이 없습니다');
  const ch = (Array.isArray(g.ch) ? g.ch : []).map((x) => ({ k: text(x.k, 8), w: text(x.w, 120), s: text(x.s, 700), l: (Array.isArray(x.l) ? x.l : []).map((p) => text(p, 1500)).filter(Boolean).slice(0, 4), v: text(x.v, 40), q: text(x.q, 400) }));
  if (ch.map((x) => x.k).join() !== keys.join()) throw new Error(`장 설명이 본문과 다릅니다 (${ch.map((x) => x.k).join()} / ${keys.join()})`);
  if (ch.some((x) => !x.s || !x.l.length)) throw new Error('비어 있는 설명이 있습니다');
  const q = (Array.isArray(g.q) ? g.q : []).map((x) => cleanQuestion(x));
  if (q.length !== QUIZ_COUNT || q.some((x) => !x)) throw new Error(`퀴즈가 올바르지 않습니다 (${q.filter(Boolean).length}문제)`);
  const th = (Array.isArray(g.th) ? g.th : []).map((x) => text(x, 300)).filter(Boolean);
  if (th.length !== 2) throw new Error('생각해 보기 질문이 두 개가 아닙니다');
  const w = (Array.isArray(g.w) ? g.w : []).map((x) => [text(x?.[0], 40), text(x?.[1], 300), ...(x?.[2] === 'o' || x?.[2] === 'n' ? [x[2]] : []), ...hanja(x)]).filter((x) => x[0] && x[1]).slice(0, 12);
  return { t, ch, w, q: q.map(({ q: qq, o, a, y }) => ({ q: qq, o, a, y })), th };
}

/** 설명이 성경 번역문을 길게 그대로 옮겼는지 */
export function copiesVerse(g, reading, len = 32) {
  const bible = squash(reading.flatMap((p) => p.verses.map((v) => v.text)).join(''));
  return (g.ch || []).some((c) => [c.s, ...(c.l || [])].some((p) => {
    const s = squash(p);
    for (let i = 0; i + len <= s.length; i += 4) if (bible.includes(s.slice(i, i + len))) return true;
    return false;
  }));
}

/** 정답 자리가 한쪽으로 몰리지 않게 보기를 섞습니다 (날짜와 순서로 정해져서 늘 같은 결과) */
export function placeAnswers(qs, seed) {
  let n = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = (m) => ((n = (n * 1103515245 + 12345) >>> 0), (n >>> 16) % m);
  let bag = [];
  return qs.map((x) => {
    if (!bag.length) bag = [0, 1, 2, 3];
    const to = bag.splice(rnd(bag.length), 1)[0];
    const rest = x.o.filter((_, i) => i !== x.a);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    rest.splice(to, 0, x.o[x.a]);
    return { ...x, o: rest, a: to };
  });
}

/** 장마다 고루 QUIZ_COUNT 개를 골라 본문 순서로 */
export function pickQuestions(qs, keys, count = QUIZ_COUNT) {
  const by = keys.map((k) => qs.filter((x) => x.k === k));
  const out = [];
  for (let i = 0; out.length < count && by.some((l) => l.length > i); i++) for (const l of by) if (l[i] && out.length < count) out.push(l[i]);
  return keys.flatMap((k) => out.filter((x) => x.k === k));
}

/** 정답을 감추고 다시 풀게 해서 분명한 문제만 count 개 이상 모읍니다 */
export async function sureQuestions(date, reading, first, { ai, log = () => {}, rounds = 4, count = QUIZ_COUNT }) {
  const keys = reading.map((p) => p.k);
  const seen = new Set();
  const good = [];
  let dropped = 0;
  const accept = async (raw) => {
    const fresh = (Array.isArray(raw) ? raw : []).map((x) => cleanQuestion(x, keys)).filter((x) => x && !seen.has(squash(x.q)) && seen.add(squash(x.q)));
    if (!fresh.length) return;
    const shuffled = placeAnswers(fresh, `${date}${good.length}`); // 만들 때와 보기 순서를 바꿔서 풀게 합니다
    const r = await ai.ask(SOLVE_SYSTEM, solvePrompt(reading, shuffled));
    const a = Array.isArray(r?.a) ? r.a.map(Number) : [];
    if (a.length !== shuffled.length) throw new Error('다시 풀어 본 답의 수가 맞지 않습니다');
    shuffled.forEach((x, i) => (a[i] === x.a ? good.push(x) : dropped++));
  };
  await accept(first);
  for (let i = 0; good.length < count && i < rounds; i++) {
    log(`   문제가 ${good.length}개라 더 만듭니다`);
    await accept((await ai.ask(SYSTEM, morePrompt(reading, good, count - good.length + 3)))?.q);
  }
  if (good.length < count) throw new Error(`분명한 문제가 ${good.length}개뿐이라 그만두었습니다`);
  return { good, dropped };
}

/** 하루치를 만듭니다. ai = { ask(system, user) → JSON } */
export async function buildGuide(date, reading, { ai, yesterday = '', log = () => {}, rounds = 4 } = {}) {
  const keys = reading.map((p) => p.k);
  let draft = null;
  let why = '';
  for (let i = 0; i < 3 && !draft; i++) {
    const g = await ai.ask(SYSTEM, makePrompt(reading, yesterday) + (why ? `\n\n지난번 답은 이래서 쓸 수 없었습니다: ${why}` : ''));
    try {
      const filler = Array.from({ length: QUIZ_COUNT }, (_, n) => ({ q: `임시 ${n}`, o: ['가', '나', '다', '라'], a: 0, y: '임시' }));
      checkGuide({ ...g, q: filler }, keys);
      if (copiesVerse(g, reading)) throw new Error('설명에 성경 번역문이 길게 그대로 들어 있습니다. 당신의 말로 풀어 주세요');
      draft = g;
    } catch (e) {
      why = e.message;
      log(`   다시 만듭니다: ${why}`);
    }
  }
  if (!draft) throw new Error(why);
  const { good, dropped } = await sureQuestions(date, reading, draft.q, { ai, log, rounds, count: QUIZ_COUNT });
  return { guide: checkGuide({ ...draft, q: placeAnswers(pickQuestions(good, keys), date) }, keys), dropped };
}
