// 알림만 맡습니다 (화면을 저장해 두지 않아서, 새로 고치면 늘 최신 화면이 보입니다)
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function message() {
  try {
    const d = today();
    const [s, books] = await Promise.all(['schedule.json', 'books.json'].map((f) => fetch(`data/year/${f}`).then((r) => r.json())));
    const name = new Map(books.map((b) => [b.b, b.name]));
    const ref = String(s.days[d] || '').split(',').filter(Boolean).map((k) => {
      const [b, c] = k.split('.').map(Number);
      return `${name.get(b)} ${c}${b === 19 ? '편' : '장'}`;
    }).join(', ');
    const g = await fetch(`data/year/g/${d}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (ref) return `${ref}${g && g.t ? `\n${g.t}` : ''}`;
  } catch {
    /* 연결이 안 되면 아래 문장으로 */
  }
  return '오늘 말씀이 기다리고 있어요.';
}
self.addEventListener('push', (e) => {
  e.waitUntil(message().then((body) => self.registration.showNotification('오늘의 성경일독', { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'bible-year' })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('./#/y', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope));
      if (!open) return self.clients.openWindow(url);
      return open.focus().then((c) => (c.navigate ? c.navigate(url).catch(() => self.clients.openWindow(url)) : self.clients.openWindow(url)));
    }),
  );
});
