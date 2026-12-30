import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL(`../../docs/${f}`, import.meta.url), 'utf8');
const box = vm.createContext({});
vm.runInContext(`${read('game-art.js')}\n${read('cards.js')}\nglobalThis.T = { CARDS, CARD_SETS, setOf, cardSvg, sceneArt, propArt, headArt };`, box);
const { CARDS, setOf, cardSvg, sceneArt, propArt, headArt } = box.T;

test('66권마다 카드가 한 장씩 있고 그림이 그려집니다', () => {
  const books = JSON.parse(read('data/year/books.json'));
  assert.equal(Object.keys(CARDS).length, 66);
  assert.equal(new Set(Object.values(CARDS).map((c) => c.n)).size, 66);
  const plain = sceneArt('없는 배경');
  for (const { b, name, chapters } of books) {
    const c = CARDS[b];
    assert.ok(c && c.n && c.a && c.d && setOf(b), name);
    const full = /^(.+) (\d+):(\d+)(-\d+)?$/.exec(c.v[0]);
    assert.ok(full && full[1] === (b === 19 ? '시편' : name) && Number(full[2]) <= chapters, `${name}: ${c.v[0]}`);
    const svg = cardSvg(b);
    assert.ok(!/undefined|NaN|null/.test(svg), `${name} 그림`);
    assert.notEqual(sceneArt(c.s), plain, `${name} 배경 ${c.s}`);
    if (c.p) assert.ok(propArt(c.p), `${name} 물건 ${c.p}`);
    if (c.look.head) assert.ok(headArt(c.look.head, c.look.veil), `${name} 머리 ${c.look.head}`);
    assert.ok(!/일요일/.test(JSON.stringify(c)), name);
  }
});
