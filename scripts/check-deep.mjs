// 「자세히 보기」 글(docs/data/year/deep/<날짜>.json)이 모양에 맞는지 확인합니다.  node scripts/check-deep.mjs [--todo]
//   --todo: 오늘부터 닷새 뒤까지 빠진 날과 그날 본문을 보여 줍니다. 쓰는 법은 scripts/DEEP.md
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { torontoDate } from './lib/daily.mjs';

const ROOT = path.resolve(import.meta.dirname, '../docs');
const DIR = path.join(ROOT, 'data/year/deep');
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const schedule = json(path.join(ROOT, 'data/year/schedule.json'));
const books = new Map(json(path.join(ROOT, 'data/year/books.json')).map((b) => [b.b, b]));
const box = vm.createContext({});
vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'world.js'), 'utf8')}\nglobalThis.P = PLACES;`, box);

const isText = (s, a, b) => typeof s === 'string' && s.trim().length >= a && s.length <= b && !/[<>]/.test(s);
export function checkDeep(d, keys) {
  const bad = [];
  const say = (ok, m) => ok || bad.push(m);
  say(d && d.v === 1 && d.ch, 'v 는 1, ch 가 있어야 합니다');
  if (!d || !d.ch) return bad;
  say(Object.keys(d.ch).sort().join() === [...keys].sort().join(), `장이 본문표와 다릅니다 (있어야 할 것 ${keys.join(', ')})`);
  if (/일요일/.test(JSON.stringify(d))) bad.push('「일요일」 대신 「주일」');
  for (const [t, name] of [['o', '구약'], ['n', '신약']]) {
    if (!keys.some((k) => (Number(k.split('.')[0]) < 40) === (t === 'o'))) continue;
    const st = d.story && d.story[t];
    say(Array.isArray(st) && st.length === 2 && st.every((p) => isText(p, 80, 240)), `story.${t}: ${name} 이야기 두 문단, 한 문단 80~240자`);
    const w = d.words && d.words[t];
    say(Array.isArray(w) && w.length >= 3 && w.length <= 6 && w.every((x) => isText(x[0], 1, 20) && isText(x[1], 5, 90) && (x[2] === undefined || /^[\p{sc=Han} ]{1,12}$/u.test(x[2]))) && w.filter((x) => x[2]).length >= 2, `words.${t}: ${name} 낯선 말 3~6개, 뜻 5~90자, 한자어는 셋째 칸에 한자만 (둘 이상)`);
  }
  for (const [k, x] of Object.entries(d.ch)) {
    const at = (m) => `${k}: ${m}`;
    say(isText(x.when, 3, 60), at('when 3~60자'));
    if (x.line) {
      say(isText(x.line.t, 2, 30) && Array.isArray(x.line.i) && x.line.i.length >= 3 && x.line.i.length <= 8 && x.line.i.every((i) => isText(i[0], 1, 24) && (i[1] === undefined || i[1] === '' || isText(i[1], 1, 30))), at('line 은 3~8칸, 이름 24자 · 설명 30자까지'));
      say(Number.isInteger(x.line.now) && x.line.now >= 0 && x.line.now < (x.line.i || []).length, at('line.now'));
    }
    const m = x.map || {};
    const known = (id) => Object.hasOwn(box.P, id) || (m.x && Object.hasOwn(m.x, id));
    say(Array.isArray(m.p) && m.p.length >= 1 && m.p.length <= 7, at('map.p 1~7곳'));
    for (const [id, note] of m.p || []) say(known(id) && isText(note, 4, 70), at(`지도: ${id} (PLACES 에 있는 이름, 설명 4~70자)`));
    for (const v of Object.values(m.x || {})) say(isText(v[0], 1, 20) && v[1] > 8 && v[1] < 54 && v[2] > 22 && v[2] < 46.5, at('map.x 는 [이름, 경도, 위도]'));
    for (const r of m.r || []) say(Array.isArray(r) && r.length > 1 && r.every(known), at('map.r 에 없는 곳'));
    say(Array.isArray(x.who) && x.who.length >= 1 && x.who.length <= 6 && x.who.every((w) => isText(w[0], 1, 30) && isText(w[1], 20, 260)), at('who 1~6명, 설명 20~260자'));
    say(Array.isArray(x.s) && x.s.length >= 4 && x.s.length <= 8 && x.s.every((s) => isText(s.h, 2, 40) && Array.isArray(s.p) && s.p.length && s.p.every((p) => isText(p, 20, 900))), at('s 4~8부분, 문단 20~900자'));
    const n = (x.s || []).flatMap((s) => s.p || []).join('').length;
    say(n >= 1300 && n <= 5200, at(`글 길이 ${n}자 (1,300~5,200자)`));
  }
  return bad;
}
export function checkAll() {
  const out = [];
  for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) {
    const m = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(f);
    if (!m || !schedule.days[m[1]]) {
      out.push(`${f}: 이름이 본문표의 날짜가 아닙니다`);
      continue;
    }
    try {
      out.push(...checkDeep(json(path.join(DIR, f)), schedule.days[m[1]].split(',')).map((e) => `${f} ${e}`));
    } catch (e) {
      out.push(`${f}: ${e.message}`);
    }
  }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--todo')) {
    const days = Array.from({ length: 6 }, (_, i) => torontoDate(i)).filter((d) => schedule.days[d] && !fs.existsSync(path.join(DIR, `${d}.json`)));
    console.log(days.length ? days.map((d) => `${d}  ${schedule.days[d].split(',').map((k) => `${k} ${books.get(Number(k.split('.')[0])).name} ${k.split('.')[1]}`).join(', ')}`).join('\n') : '빠진 날이 없습니다');
  } else {
    const bad = checkAll();
    console.log(bad.length ? bad.join('\n') : `모두 맞습니다 (${fs.readdirSync(DIR).length}일)`);
    process.exitCode = bad.length ? 1 : 0;
  }
}
