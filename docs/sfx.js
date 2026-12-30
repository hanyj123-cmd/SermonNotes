// 퀴즈 효과음. 소리 파일 없이 기기에서 바로 만들어 냅니다 (Web Audio). 켜고 끈 것은 이 기기에 기억합니다.
//   sfx('right' | 'wrong' | 'done' | 'perfect', 연속으로 맞힌 수)

const SFX_KEY = 'sn-sound';
const soundOn = () => store.get(SFX_KEY, true) !== false;
let sfxCtx = null;

/** [높이(Hz), 시작(초), 길이(초), 크기, 물결 모양] */
const SFX = {
  // 쿵 하고 내려앉은 뒤 반짝이며 올라갑니다. 연속으로 맞힐수록 음이 높아져요
  right: [[659, 0.13, 0.16, 0.17], [831, 0.21, 0.16, 0.17], [988, 0.29, 0.18, 0.18], [1319, 0.37, 0.7, 0.2], [2637, 0.4, 0.6, 0.05], [3951, 0.46, 0.5, 0.025]],
  wrong: [[330, 0, 0.18, 0.16, 'triangle'], [247, 0.15, 0.34, 0.16, 'triangle']],
  done: [[659, 0, 0.2, 0.16], [784, 0.14, 0.2, 0.16], [988, 0.28, 0.5, 0.18]],
  perfect: [[523, 0, 0.18, 0.16], [659, 0.12, 0.18, 0.16], [784, 0.24, 0.18, 0.18], [1047, 0.36, 0.75, 0.22], [1319, 0.36, 0.75, 0.1], [2093, 0.5, 0.5, 0.05]],
};
/** 바닥을 치는 낮은 소리 */
function thump(at) {
  const o = sfxCtx.createOscillator();
  const g = sfxCtx.createGain();
  o.frequency.setValueAtTime(190, at);
  o.frequency.exponentialRampToValueAtTime(46, at + 0.2);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.5, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
  o.connect(g).connect(sfxCtx.destination);
  o.start(at);
  o.stop(at + 0.3);
}
/** 가루가 날리는 듯한 소리 (len 초) */
function shimmer(at, len, vol) {
  const n = Math.floor(sfxCtx.sampleRate * len);
  const buf = sfxCtx.createBuffer(1, n, sfxCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = sfxCtx.createBufferSource();
  const f = sfxCtx.createBiquadFilter();
  const g = sfxCtx.createGain();
  src.buffer = buf;
  f.type = 'highpass';
  f.frequency.value = 5200;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(sfxCtx.destination);
  src.start(at);
}
function sfx(name, n = 1) {
  if (!soundOn() || !SFX[name]) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    sfxCtx ||= new AC();
    if (sfxCtx.state !== 'running') sfxCtx.resume(); // 누른 순간에 불러야 소리가 납니다 (아이패드)
    const t0 = sfxCtx.currentTime + 0.01;
    const up = name === 'right' ? 2 ** (Math.min(9, Math.max(0, n - 1)) / 12) : 1;
    if (name === 'right' || name === 'perfect') {
      thump(t0 + 0.1);
      shimmer(t0 + 0.12, name === 'perfect' ? 1.6 : 0.7, 0.1);
    }
    if (name === 'perfect') for (let i = 0; i < 9; i++) shimmer(t0 + 0.7 + i * 0.3, 0.5, 0.06); // 불꽃놀이
    for (const [hz, at, len, vol, wave = 'sine'] of SFX[name]) {
      const o = sfxCtx.createOscillator();
      const g = sfxCtx.createGain();
      o.type = wave;
      o.frequency.value = hz * up;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.connect(g).connect(sfxCtx.destination);
      o.start(t0 + at);
      o.stop(t0 + at + len + 0.02);
    }
  } catch {
    /* 소리를 못 내는 기기: 조용히 넘어갑니다 */
  }
}
/** 효과음 켜고 끄는 단추 */
function soundButton() {
  const b = h('button', { type: 'button', class: 'icon-btn qz-sound' });
  const paint = () => {
    b.replaceChildren(icon(soundOn() ? 'volume' : 'mute'));
    b.setAttribute('aria-label', soundOn() ? '효과음 끄기' : '효과음 켜기');
    b.title = b.getAttribute('aria-label');
  };
  b.addEventListener('click', () => {
    store.set(SFX_KEY, !soundOn());
    paint();
    sfx('right');
  });
  paint();
  return b;
}
