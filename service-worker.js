/* =========================================================
   SERVICE WORKER — CAC GWA Bible College PWA
   Cache-first for app shell, network-first for data, offline
   fallback page, and Web Push handling.
   ========================================================= */
const CACHE_VERSION = "gwa-v1.0.0";
const APP_SHELL = [
  "/", "/index.html", "/offline.html", "/manifest.json",
  "/style.css",
  "/firebase-config.js", "/datastore.js", "/auth.js", "/seed.js", "/ui.js",
  "/admin.html", "/teacher.html", "/student.html", "/reader.html",
  "/icon-192.png", "/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  // Network-first for Firestore/Storage API calls so data stays fresh when online
  if (request.url.includes("firestore.googleapis.com") || request.url.includes("firebasestorage.googleapis.com")) {
    event.respondWith(
      fetch(request).catch(() => caches.match(request))
    );
    return;
  }

  // Cache-first for app shell / static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === "navigate") return caches.match("/offline.html");
        });
    })
  );
});

// Web Push (Firebase Cloud Messaging delivers push events here)
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || "GWA Bible College";
  const options = {
    body: data.body || "You have a new update.",
    icon: "/icon-192.png",
    badge: "/icon-72.png",
    data: data.url || "/",
    vibrate: [80, 40, 80]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data || "/"));
});

// Background sync for offline attendance / question queues
self.addEventListener("sync", (event) => {
  if (event.tag === "gwa-sync-queue") {
    event.waitUntil(self.clients.matchAll().then((all) =>
      all.forEach((c) => c.postMessage({ type: "SYNC_QUEUE" }))
    ));
  }
});
