// Gemini 에 물어보고 JSON 으로 답을 받습니다
export const GEMINI_DEFAULT_MODEL = 'gemini-3.8-flash';
export const isGeminiModel = (m) => /^gemini-[\w.-]{2,60}$/.test(String(m || '').trim());
const URL_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const RETRY = new Set([408, 429, 500, 502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function readAnswer(data) {
  const block = data?.promptFeedback?.blockReason;
  if (block) throw new Error(`요청이 거절되었습니다 (${block})`);
  const cand = data?.candidates?.[0];
  const text = (cand?.content?.parts || []).filter((p) => p && !p.thought).map((p) => p.text || '').join('');
  if (cand?.finishReason === 'MAX_TOKENS') throw new Error('응답이 길이 제한으로 잘렸습니다');
  if (!text.trim()) throw new Error(`빈 응답입니다 (${cand?.finishReason || '이유 모름'})`);
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  return JSON.parse(text.slice(a, b + 1));
}

/** 이 키로 쓸 수 있는 다른 flash 모델 (새 것부터). 고른 모델이 붐비거나 없어졌을 때 대신 씁니다 */
export function otherFlash(list, current) {
  const ver = (n) => Number((/^gemini-(\d+(?:\.\d+)?)-/.exec(n) || [])[1] || 0);
  return (list || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''))
    .filter((n) => n !== current && /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n))
    .sort((a, b) => /lite/.test(a) - /lite/.test(b) || ver(b) - ver(a))
    .slice(0, 3);
}

/** ask(system, user) → JSON. 붐비면 다른 flash 모델로 바꿔 가며 기다렸다 다시, 키 문제는 바로 알립니다 */
export function createGemini(apiKey, model = GEMINI_DEFAULT_MODEL, { fetchImpl = fetch, wait = sleep, tries = 7 } = {}) {
  const plain = new Set(); // 생각 깊이를 모르는 모델
  let others = null;
  const spent = new Set(); // 오늘 쓸 수 있는 횟수를 다 쓴 모델
  async function fallback() {
    if (!others) {
      const r = await fetchImpl(`${URL_BASE}?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } }).then((x) => x.json()).catch(() => ({}));
      others = otherFlash(r.models, model);
      console.log(`   바꿔 쓸 수 있는 모델: ${others.join(', ') || '없음'}`);
    }
    return others;
  }
  async function once(system, user, use = model) {
    const thinking = !plain.has(use);
    const generationConfig = { maxOutputTokens: 65_536, responseMimeType: 'application/json' };
    if (thinking) generationConfig.thinkingConfig = { thinkingLevel: 'medium' };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8 * 60_000);
    let res;
    try {
      res = await fetchImpl(`${URL_BASE}/${encodeURIComponent(use)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig }),
        signal: ctrl.signal,
      });
    } catch (e) {
      throw Object.assign(new Error(e?.name === 'AbortError' ? '응답이 너무 오래 걸립니다' : `연결 오류 ${String(e?.message || e).slice(0, 100)}`), { status: 503 });
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return readAnswer(data);
    const msg = String(data?.error?.message || '').slice(0, 200);
    if (res.status === 400 && thinking && /thinking/i.test(msg)) {
      plain.add(use);
      return once(system, user, use);
    }
    const details = JSON.stringify(data?.error?.details || []);
    const wait429 = Number((/"retryDelay":"(\d+)/.exec(details) || [])[1] || 0) * 1000;
    throw Object.assign(new Error(`Gemini 응답 오류 (${res.status}) ${msg}`.trim()), { spent: res.status === 429 && /PerDay/i.test(details), wait: wait429, status: res.status, gone: res.status === 404, fatal: [401, 403].includes(res.status) || /api[ _]key/i.test(msg) });
  }
  return {
    model,
    async ask(system, user) {
      let last;
      let use = [model, ...(others || [])].find((m) => !spent.has(m)) || model;
      for (let i = 1; i <= tries; i++) {
        try {
          return await once(system, user, use);
        } catch (e) {
          last = e;
          console.warn(`   ↻ ${use} ${i}/${tries}: ${String(e.message).slice(0, 160)}`);
          if (e.spent && !spent.has(use)) {
            spent.add(use);
            console.warn(`   ⏸ ${use}: 오늘 무료 횟수를 다 썼습니다`);
          }
          if (e.fatal || i === tries) break;
          if (e.gone || RETRY.has(e.status)) {
            // 원래 모델 → 다른 모델 → 원래 모델 … 차례로 돌려 봅니다
            const ring = [model, ...(await fallback())].filter((m) => !spent.has(m));
            if (!ring.length) throw Object.assign(new Error('Gemini 를 오늘 쓸 수 있는 무료 횟수를 다 썼어요. 내일 이어서 만들어요.'), { fatal: true });
            const next = ring[(ring.indexOf(use) + 1) % ring.length];
            await wait(e.spent || next !== use ? 3000 : Math.max(e.wait || 0, 20_000));
            if (i >= ring.length && !e.spent) await wait(Math.min(60_000, Math.max(e.wait || 0, 15_000)));
            use = next;
          } else await wait(1000);
        }
      }
      throw last;
    },
  };
}
