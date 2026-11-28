// DDO Clinic service worker — Phase 1: only makes the app installable.
// No caching yet; offline support is added in Phase 5.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Let the browser handle every request normally.
});
