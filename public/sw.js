/* علفة رابح | Alfet Rabeh — Service Worker خفيف وآمن
 *
 * قواعد صارمة يلتزم بها هذا الملف:
 *  1) لا يعترض أي طلب غير GET (POST/PUT/PATCH/DELETE تذهب للشبكة كما هي).
 *  2) لا يخزّن أي طلب خارج النطاق (supabase.co، wa.me، واتساب، الخطوط، أي API خارجي).
 *  3) التنقل (index.html) شبكة أولاً، فتصل تحديثات النشر تلقائياً بدون مسح كاش.
 *  4) الأصول الثابتة فقط (سكربتات/أنماط/صور/أيقونات) من الكاش مع تحديث في الخلفية.
 *  5) لا كاش للطلبات المصدّرة من التطبيق إلى Supabase أو إلى أي رابط مشاركة.
 */

const VERSION = 'v1';
const STATIC_CACHE = `alfet-static-${VERSION}`;
const SHELL = '/index.html';

const PRECACHE = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/favicon-32.png',
  '/favicon-48.png',
  '/favicon-192.png',
  '/logo.png',
];

// مضيفات وأنماط ممنوع لمسها أو تخزينها مطلقاً
const BLOCKED_HOSTS = [
  'supabase.co',
  'supabase.in',
  'supabase.com',
  'wa.me',
  'api.whatsapp.com',
  'web.whatsapp.com',
];
const BLOCKED_PATTERN = /supabase|whatsapp|wa\.me|googleapis|gstatic|vercel\.app\/api/i;

function isHandled(request) {
  if (request.method !== 'GET') return false;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }
  if (url.origin !== self.location.origin) return false;
  if (BLOCKED_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))) return false;
  if (BLOCKED_PATTERN.test(url.href)) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      // هيكل الصفحة: يُحفظ بمفتاحين حتى يعمل الرجوع للكاش في وضع التنقل
      try {
        const shell = await fetch(SHELL, { cache: 'reload' });
        if (shell && shell.ok) {
          await cache.put(SHELL, shell.clone());
          await cache.put('/', shell.clone());
        }
      } catch {
        /* أول تثبيت بدون شبكة: نتجاهل بهدوء */
      }
      await Promise.all(
        PRECACHE.map(async (path) => {
          try {
            const res = await fetch(path, { cache: 'reload' });
            if (res && res.ok) await cache.put(path, res);
          } catch {
            /* تجاهل الملف الذي لم يُجلب */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('alfet-') && k !== STATIC_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!isHandled(request)) return; // يمرّ للشبكة بلا أي تدخل

  // 1) التنقل: الشبكة أولاً ثم الكاش (حتى لا تظهر شاشة بيضاء عند انقطاع لحظي)
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put(SHELL, fresh.clone());
            cache.put('/', fresh.clone());
          }
          return fresh;
        } catch {
          const cache = await caches.open(STATIC_CACHE);
          const cached = (await cache.match(SHELL)) || (await cache.match('/'));
          return cached || Response.error();
        }
      })(),
    );
    return;
  }

  // 2) الأصول الثابتة: من الكاش فوراً مع تحديث في الخلفية
  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const cached = await cache.match(request);
      if (cached) {
        fetch(request)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') cache.put(request, res.clone());
          })
          .catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(request);
        if (res && res.ok && res.type === 'basic') cache.put(request, res.clone());
        return res;
      } catch {
        return cached || Response.error();
      }
    })(),
  );
});
