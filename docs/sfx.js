// 퀴즈 효과음. 소리 파일 없이 기기에서 바로 만들어 냅니다 (Web Audio). 켜고 끈 것은 이 기기에 기억합니다.
//   sfx('right' | 'wrong' | 'done' | 'perfect')

const SFX_KEY = 'sn-sound';
const soundOn = () => store.get(SFX_KEY, true) !== false;
let sfxCtx = null;

/** [높이(Hz), 시작(초), 길이(초), 크기, 물결 모양] */
const SFX = {
  right: [[784, 0, 0.16, 0.2], [1175, 0.09, 0.42, 0.22], [2349, 0.09, 0.3, 0.05]],
  wrong: [[330, 0, 0.18, 0.16, 'triangle'], [247, 0.15, 0.34, 0.16, 'triangle']],
  done: [[659, 0, 0.2, 0.16], [784, 0.14, 0.2, 0.16], [988, 0.28, 0.5, 0.18]],
  perfect: [[523, 0, 0.18, 0.16], [659, 0.12, 0.18, 0.16], [784, 0.24, 0.18, 0.18], [1047, 0.36, 0.75, 0.22], [1319, 0.36, 0.75, 0.1], [2093, 0.5, 0.5, 0.05]],
};
function sfx(name) {
  if (!soundOn() || !SFX[name]) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    sfxCtx ||= new AC();
    if (sfxCtx.state !== 'running') sfxCtx.resume(); // 누른 순간에 불러야 소리가 납니다 (아이패드)
    const t0 = sfxCtx.currentTime + 0.01;
    for (const [hz, at, len, vol, wave = 'sine'] of SFX[name]) {
      const o = sfxCtx.createOscillator();
      const g = sfxCtx.createGain();
      o.type = wave;
      o.frequency.value = hz;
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
