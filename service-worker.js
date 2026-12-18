const CACHE_NAME = "nutscore-shell-v6";
const APP_FILES = ["", "index.html", "app.js", "product-store.js", "styles.css?v=5", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "dist/nutri-score.js", "dist/types.js"]
  .map(path => new URL(path, self.registration.scope).href);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then(cached => cached ?? fetch(event.request)));
});
