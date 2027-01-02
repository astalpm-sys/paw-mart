// Service worker de Paw Mart (pawmart.cl).
// Regla: todo se pide a internet, así nunca se muestra una página o un dato viejo.
// Lo único guardado es el aviso «Sin conexión», que aparece solo si no hay internet.
// No toca nada de otros dominios (Supabase: datos, sesión, fotos) ni nada que no sea GET.
const CACHE_PREFIX = 'pawmart-';
const CACHE_NAME = CACHE_PREFIX + 'v62';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const url of PRECACHE) { try { await cache.add(new Request(url, {cache: 'reload'})); } catch (e) {} }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase y otros: directo a internet
  const isPageOrCode = req.mode === 'navigate' || url.pathname.endsWith('/') ||
    /\.(html|js|css|webmanifest)$/.test(url.pathname);
  if (!isPageOrCode) return; // fotos e imágenes: como siempre
  event.respondWith((async () => {
    try {
      // no-cache: el navegador confirma con el servidor que es la última versión.
      if (req.mode === 'navigate') {
        return await fetch(new Request(url.href, {cache: 'no-cache', credentials: 'include', redirect: 'manual'}));
      }
      return await fetch(req, {cache: 'no-cache'});
    } catch (err) {
      if (req.mode === 'navigate') {
        const offline = await caches.match(OFFLINE_URL);
        if (offline) return offline;
      }
      return Response.error();
    }
  })());
});

// Avisos de la campanita con la app cerrada (js/notices.js). Solo llegan si la persona los activó.
const LINK_OK = /^#(hora\/(cliente|veterinario|clinica)\/[0-9a-f-]{36}|panel\/(veterinario|clinica))$/;
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil((async () => {
    const n = Number(d.unread) || 0;
    if (n && self.navigator.setAppBadge) { try { await self.navigator.setAppBadge(n); } catch (e) {} }
    await self.registration.showNotification(d.title || 'Tienes un aviso en Paw Mart', {
      body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/aviso-96.png', tag: d.tag || 'pawmart', lang: 'es-CL',
      data: {link: LINK_OK.test(d.link || '') ? d.link : ''}
    });
    for (const c of await self.clients.matchAll({type: 'window'})) c.postMessage({pm: 'aviso'});
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const link = (event.notification.data || {}).link || '';
  event.waitUntil((async () => {
    const all = (await self.clients.matchAll({type: 'window', includeUncontrolled: true})).filter(c => !new URL(c.url).pathname.startsWith('/admin'));
    if (all[0]) { try { await all[0].focus(); } catch (e) {} if (link) all[0].postMessage({pm: 'abrir', link}); return; }
    await self.clients.openWindow('/' + link);
  })());
});
