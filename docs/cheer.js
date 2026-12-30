// 퀴즈를 맞혔을 때의 축하 장면. 화면을 덮지만 누르는 것은 막지 않고, 1.6초쯤 뒤 저절로 사라집니다.
//   cheer({ word: '정답!', n: 연속으로 맞힌 수, big: 마지막 축하 })
// 연속으로 맞힐수록 커집니다: 1~2 꽃잎이 터짐 → 3~4 양쪽 대포와 「연속」 글자 → 5 이상 무지개빛 햇살과 불꽃 → big 불꽃놀이

let cheerEnd = null;
const CHEER_COLORS = ['#ffb6c1', '#ff8fa5', '#f4c93a', '#ffe27a', '#8fb04a', '#c9dc7c', '#fffdf0'];

function cheer({ word = '정답!', n = 1, big = false } = {}) {
  if (cheerEnd) cheerEnd();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const lv = big ? 4 : n >= 5 ? 3 : n >= 3 ? 2 : 1;
  const life = big ? 4200 : 1500 + lv * 150;
  const canvas = h('canvas', { class: 'ch-dust' });
  const el = h('div', { class: `cheer lv${lv}`, 'aria-hidden': 'true', style: `--life:${life}ms` },
    h('div', { class: 'ch-flash' }),
    h('div', { class: 'ch-rays' }),
    h('i', { class: 'ch-ring' }),
    h('i', { class: 'ch-ring b' }),
    h('div', { class: 'ch-hero' }, avatarNode(gameLook(), { size: 260, frame: false, mood: 'cheer' })),
    canvas,
    h('div', { class: 'ch-word' }, h('b', { text: word }), !big && n >= 3 ? h('span', { text: `${n}문제 연속` }) : null),
  );
  document.body.append(el);
  const stop = dust(canvas, lv, life);
  const timer = setTimeout(() => end(), life);
  const end = () => {
    if (cheerEnd !== end) return;
    cheerEnd = null;
    clearTimeout(timer);
    stop();
    el.remove();
  };
  cheerEnd = end;
}
const stopCheer = () => cheerEnd && cheerEnd();
window.addEventListener('hashchange', stopCheer);

/** 꽃잎 · 잎 · 별 가루를 캔버스에 날립니다. 멈추는 함수를 돌려줍니다 */
function dust(canvas, lv, life) {
  const W = innerWidth;
  const H = innerHeight;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  if (!g) return () => {};
  g.scale(dpr, dpr);
  const unit = Math.min(1.25, Math.max(0.7, Math.min(W, H) / 800));
  const bits = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  /** 한 곳에서 터뜨리기. aim = 쏘는 방향(라디안), spread = 퍼지는 폭 */
  const burst = (x, y, count, speed, aim = 0, spread = Math.PI * 2) => {
    for (let i = 0; i < count; i++) {
      const a = aim + rnd(-spread / 2, spread / 2);
      const v = speed * unit * rnd(0.35, 1);
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: rnd(7, 17) * unit, r: rnd(0, 6), w: rnd(-9, 9), f: rnd(0, 6), c: CHEER_COLORS[Math.floor(rnd(0, CHEER_COLORS.length))], k: Math.random() < 0.55 ? 0 : Math.random() < 0.6 ? 1 : 2, t: 0, max: rnd(1, 1.9) });
    }
  };
  const cx = W / 2;
  const cy = H * 0.4;
  const plan = [[150, () => burst(cx, cy, 70 + lv * 25, 900 + lv * 120)]];
  if (lv >= 2) for (const at of lv >= 3 ? [260, 560] : [300]) plan.push([at, () => (burst(-10, H * 0.8, 34, 1350, -0.95, 0.6), burst(W + 10, H * 0.8, 34, 1350, Math.PI + 0.95, 0.6))]);
  if (lv === 3) for (const [at, x, y] of [[480, 0.2, 0.26], [720, 0.8, 0.22]]) plan.push([at, () => burst(W * x, H * y, 46, 620)]);
  if (lv === 4) for (let i = 0; i < 11; i++) plan.push([400 + i * 260, () => burst(rnd(W * 0.12, W * 0.88), rnd(H * 0.12, H * 0.5), 48, rnd(480, 760))]);
  const star = (s) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const q = i % 2 ? s * 0.42 : s;
      g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    g.fill();
  };
  const petal = (s) => {
    g.beginPath();
    g.moveTo(0, -s);
    g.bezierCurveTo(s * 0.9, -s * 0.5, s * 0.7, s * 0.7, 0, s);
    g.bezierCurveTo(-s * 0.7, s * 0.7, -s * 0.9, -s * 0.5, 0, -s);
    g.fill();
  };
  const t0 = performance.now();
  let last = t0;
  let raf = 0;
  const step = (now) => {
    const age = now - t0;
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    while (plan.length && plan.some((p) => p[0] <= age)) plan.splice(plan.findIndex((p) => p[0] <= age), 1)[0][1]();
    g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.t += dt;
      if (b.t > b.max) continue;
      const drag = Math.exp(-2.1 * dt);
      b.vx *= drag;
      b.vy = b.vy * drag + 620 * unit * dt;
      b.x += b.vx * dt + Math.sin(b.t * 5 + b.f) * 0.7;
      b.y += b.vy * dt;
      b.r += b.w * dt;
      g.save();
      g.globalAlpha = Math.min(1, (b.max - b.t) * 3);
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.fillStyle = b.c;
      if (b.k === 2) star(b.s * 0.8);
      else {
        g.scale(b.k ? 1 : Math.max(0.25, Math.abs(Math.cos(b.t * 6 + b.f))), 1); // 뒤집히며 떨어지는 느낌
        petal(b.s * (b.k ? 0.7 : 1));
      }
      g.restore();
    }
    if (age < life) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
