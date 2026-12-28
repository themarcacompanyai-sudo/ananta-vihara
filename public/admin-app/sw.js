// Admin app only (scope /admin). Pages always come from the server, so staff never see old bookings,
// and nothing private is stored on the device. Without a connection it shows a short notice.
const CACHE = "av-admin-1";
const OFFLINE = "/admin-app/offline.html";
const FILES = [OFFLINE, "/admin-app/icon-192.png"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("av-admin-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
);
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
  else if (new URL(e.request.url).pathname === FILES[1]) e.respondWith(caches.match(FILES[1]).then((hit) => hit || fetch(e.request)));
});
