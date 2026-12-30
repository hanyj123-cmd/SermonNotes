// 주석 한 장: 매튜 헨리(쉬운 우리말로 간추려 옮김) + 절별 주석
//   원문은 scripts/mhenry/NN.json.gz — Matthew Henry's Commentary on the Whole Bible (1706-1721, 저작권이 끝난 글.
//   https://github.com/lyteword/mhenry-complete, CC0). 시중의 한글 번역본은 저작권이 있어서 쓰지 않고, 영어 원문에서 새로 옮깁니다.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SYSTEM, passage, text } from './guide.mjs';

const books = new Map();
/** 그 장의 영어 원문 단락 [{ a, b, over, t, en }] */
export function henry(dir, k) {
  const [b, c] = k.split('.').map(Number);
  if (!books.has(b)) books.set(b, JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, `${String(b).padStart(2, '0')}.json.gz`))).toString('utf8')));
  return ((books.get(b).chs || {})[String(c)] || []).map((s) => {
    if (s.o) return { over: true, a: 0, b: 0, t: '', en: s.p.join('\n\n') };
    const m = /^(\d+):(\d+)(?:\s*[-–]\s*(?:(\d+):)?(\d+))?/.exec(String(s.r).replace(/\s+/g, ''));
    const [c1, v1, c2, v2] = m ? [Number(m[1]), Number(m[2]), Number(m[3] || m[1]), Number(m[4] || m[2])] : [c, 1, c, 999];
    return { over: false, a: c1 === c ? v1 : 1, b: c2 === c ? v2 : 999, t: s.t, en: s.p.join('\n\n') };
  });
}

export const henryPrompt = (ref, secs) => `다음은 매튜 헨리가 영어로 쓴 ${ref} 주석입니다. 오늘의 한국 사람이 편하게 읽을 수 있게, 쉬운 우리말로 간추려 옮겨 주세요.

${secs.map((s, i) => `=== 단락 ${i} (${s.over ? '이 장 전체를 여는 글' : `${s.a}절부터 ${s.b >= 999 ? '끝' : `${s.b}절`}까지`}) ===\n${s.en}`).join('\n\n')}

아래 모양으로 답하세요.
{ "s": [ { "i": 단락 번호(0부터, 빠짐없이 차례대로), "t": "이 단락의 제목 (20자 안팎)", "p": ["문단", "문단"] } ] }

· 매튜 헨리가 실제로 한 말만 옮기세요. 당신의 생각이나 다른 주석을 섞지 마세요.
· 여는 글은 1~2문단. 나머지 단락은 다루는 절이 적으면 4~6문단, 많으면 7~12문단. 한 문단은 150~300자. 절마다 헨리가 짚은 중요한 가르침과 생생한 비유는 살리고, 곁가지와 되풀이되는 말만 줄이세요.
· 어느 절 이야기인지 알 수 있게 필요한 곳에 (3절), (9-10절)처럼 붙이세요. 「I. 1. (1)」 같은 번호 매김은 빼고 자연스럽게 이어 쓰세요.
· 다른 민족이나 종교, 유대인을 깎아내리는 옛 표현은 옮기지 말고 본문의 뜻만 남기세요.
· 성경 번역문을 길게 그대로 옮겨 적지 마세요.`;

export const versePrompt = (ref, reading, secs, withEn = true) => `${ref}의 절별 주석을 써 주세요. 읽다가 「이게 무슨 뜻이지?」 싶을 때 바로 펴 보는 글입니다.

--- 본문 (개역개정) ---
${passage([reading])}
--- 본문 끝 ---
${withEn && secs.length ? `
참고할 옛 주석 (매튜 헨리, 영어):
${secs.map((s) => s.en).join('\n\n').slice(0, 60_000)}
--- 참고 끝 ---
` : ''}
아래 모양으로 답하세요.
{ "v": [ { "a": 시작 절, "b": 끝 절(한 절이면 같은 수), "p": ["설명"] } ] }

· 1절부터 마지막 절까지 빠짐없이, 차례대로. 반드시 한 절에 하나씩 쓰세요 (a 와 b 가 같은 수). 이름이나 숫자가 죽 나열된 명단만 묶을 수 있습니다.
· 절마다 1~3문장 (60~200자): 그 절의 뜻, 낱말 풀이(꼭 필요할 때만 원어의 뜻), 그때의 풍습이나 장소, 앞뒤와 이어지는 점. 본문을 그대로 되풀이하지 마세요.
· 확실한 것만 쓰세요. 학자마다 갈리는 곳은 「여러 생각이 있어요」라고만 하고 본문이 분명히 말하는 데까지만.`;

const paras = (v, max) => (Array.isArray(v) ? v : [v]).map((x) => text(x, max)).filter(Boolean);

export function checkHenry(r, secs) {
  const by = new Map((Array.isArray(r?.s) ? r.s : []).map((x) => [Number(x.i), x]));
  return secs.map((s, i) => {
    const p = paras(by.get(i)?.p, 1200).slice(0, 10);
    if (!p.length) throw new Error(`매튜 헨리 ${i}번째 단락이 빠졌습니다`);
    return { ...(s.over ? {} : { a: s.a, b: s.b }), t: text(by.get(i)?.t, 60), p };
  });
}
export function checkVerses(r, reading) {
  const nums = reading.verses.map((v) => v.n);
  const last = Math.max(...nums);
  const v = (Array.isArray(r?.v) ? r.v : [])
    .map((x) => ({ a: Number(x.a), b: Number(x.b || x.a), p: paras(x.p, 700).slice(0, 4) }))
    .filter((x) => x.p.length && Number.isInteger(x.a) && Number.isInteger(x.b) && x.a >= 1 && x.b >= x.a && x.b <= last)
    .sort((x, y) => x.a - y.a);
  const miss = nums.filter((n) => !v.some((x) => x.a <= n && x.b >= n));
  if (miss.length > Math.max(1, nums.length * 0.05)) throw new Error(`절별 주석에 빠진 절이 있습니다 (${miss.slice(0, 8).join(', ')}절)`);
  return v;
}

/** 한 장의 주석. reading = 그 장 전체 본문 */
export async function buildComm(k, ref, reading, secs, { ai, log = () => {} }) {
  const tryTwice = async (prompt, check) => {
    let why = '';
    for (let i = 0; i < 3; i++) {
      const r = await ai.ask(SYSTEM, prompt + (why ? `\n\n지난번 답은 이래서 쓸 수 없었습니다: ${why}` : ''));
      try {
        return check(r);
      } catch (e) {
        why = e.message;
        log(`   ${ref} 다시: ${why}`);
      }
    }
    throw new Error(why);
  };
  // 무료 횟수를 아끼려고 두 가지를 한 번에 부탁하고, 잘못된 쪽만 다시 합니다
  const soft = (fn) => {
    try {
      return fn();
    } catch (e) {
      log(`   ${ref}: ${e.message}`);
      return null;
    }
  };
  if (!secs.length) return { mh: [], v: await tryTwice(versePrompt(ref, reading, secs), (r) => checkVerses(r, reading)) };
  const both = await ai.ask(SYSTEM, `두 가지를 한 번에 써 주세요. 답은 두 가지를 합친 JSON 하나로만: { "s": [...], "v": [...] }

##### 첫째 (s) #####
${henryPrompt(ref, secs)}

##### 둘째 (v) #####
${versePrompt(ref, reading, secs, false)}`);
  return {
    mh: soft(() => checkHenry(both, secs)) || (await tryTwice(henryPrompt(ref, secs), (r) => checkHenry(r, secs))),
    v: soft(() => checkVerses(both, reading)) || (await tryTwice(versePrompt(ref, reading, secs), (r) => checkVerses(r, reading))),
  };
}
