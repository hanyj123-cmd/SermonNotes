// 말씀결 — 화면 길잡이와 시작
//   #/ 첫 화면 · #/y… 성경일독(year.js) · #/l… 생명의 삶 묵상(life.js) · #/g… 말씀 게임 · #/q/… 말씀 퀘스트(game.js) · #/admin… 관리(admin.js)

const navTrail = []; // 지나온 화면 (일독 단계에서 뒤로 가면 메뉴로 가게 하려고 기억합니다)
const NAV = [['', 'home', '홈'], ['y', 'book', '성경일독'], ['l', 'sprout', '생명의 삶'], ['g', 'star', '말씀 게임']];

function drawNav(kind) {
  const cur = kind === 'q' ? 'g' : kind || '';
  document.querySelectorAll('.nav-links').forEach((box) => box.replaceChildren(...NAV.map(([k, ic, label]) => h('a', { href: k ? `#/${k}` : '#/', 'aria-current': k === cur ? 'page' : false }, icon(ic), h('span', { text: label })))));
}

function route() {
  const hash = location.hash || '#/';
  const [, kind = '', arg, arg2, arg3] = hash.split('/');
  // 바꿔치기(replaceTo)면 마지막을 바꾸고, 뒤로 가기면 지나온 길을 되감습니다
  if (replaced && navTrail.length) navTrail[navTrail.length - 1] = hash;
  else if (navTrail[navTrail.length - 2] === hash) navTrail.pop();
  else if (navTrail[navTrail.length - 1] !== hash) navTrail.push(hash);
  if (navTrail.length > 60) navTrail.splice(0, 20);
  replaced = false;

  window.scrollTo(0, 0);
  yearFlush();
  teardownMarks();
  if (kind !== 'q' && questAbort) questAbort();
  document.body.classList.toggle('in-step', /^[yl]$/.test(kind) && /^(guide|read|help|quiz|think|pray)$/.test(arg2 || ''));
  document.body.classList.toggle('in-quest', kind === 'q');
  drawNav(kind);
  if (/^[yl]?$/.test(kind)) setTimeout(() => warmVideos(kind, arg), 700);
  if (!kind) return renderHome();
  if (kind === 'y') return renderYear(...[arg, arg2, arg3].map((x) => (x ? decodeURIComponent(x) : x)));
  if (kind === 'l') return renderLife(...[arg, arg2].map((x) => (x ? decodeURIComponent(x) : x)));
  if (kind === 'g') return renderGame(arg || 'home');
  if (kind === 'q' && arg) return renderQuest(decodeURIComponent(arg));
  if (kind === 'admin') return renderAdmin(arg, arg2);
  replaceTo(kind === 'r' ? '#/y' : '#/'); // 없어진 메뉴의 옛 주소
}
let replaced = false;
/** 기록을 쌓지 않고 화면을 바꿉니다 */
function replaceTo(hash) {
  if (location.hash === hash) return route();
  replaced = true;
  location.replace(hash);
}

function drawHeader() {
  document.getElementById('tools').replaceChildren(...[themeButton(), lookButton(), h('button', { type: 'button', class: 'icon-btn', 'aria-label': auth.user ? '내 계정' : '로그인', onclick: openAccountSheet }, icon('user'))].filter(Boolean));
}
/** 새 기록이 오면, 입력하거나 문제를 푸는 중이 아닐 때만 다시 그립니다 */
function redrawQuietly() {
  if (/^#\/(q\/|admin)/.test(location.hash) || /\/(read|quiz|think|guide|help|pray|stamp)/.test(location.hash)) return;
  if (/^#\/g/.test(location.hash) || document.querySelector('.sheet-back')) return;
  const y = window.scrollY;
  Promise.resolve(/^#\/y/.test(location.hash) ? renderYear(...yearArgs()) : /^#\/l/.test(location.hash) ? renderLife(...yearArgs()) : renderHome()).then(() => window.scrollTo(0, y));
}

(function init() {
  applySize(savedSize());
  applyTheme(savedTheme());
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(savedTheme()));
  restoreSession();
  restoreGameCache();
  drawHeader();
  document.getElementById('site-foot').textContent = versionLine();
  // 알림이나 링크로 단계 화면을 바로 열었을 때도, 뒤로 가면 일독 메뉴가 나오게 한 칸을 깔아 둡니다
  const m = /^#\/([yl])\/(\d{4}-\d{2}-\d{2})\/\w+/.exec(location.hash);
  if (m && history.length <= 2) {
    const to = location.hash;
    history.replaceState(null, '', `#/${m[1]}/${m[2]}`);
    navTrail.push(`#/${m[1]}/${m[2]}`);
    history.pushState(null, '', to);
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('sn:login', () => {
    drawHeader();
    gameCanSave() && sendWaiting();
    route();
  });
  route();
  restoreFloat();
  startGoogle();
  if (auth.user) ensureGameState(true).then(() => sendWaiting().then(redrawQuietly), () => {});
})();
