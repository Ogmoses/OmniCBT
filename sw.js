/* OmniCBT service worker — makes the app work offline after the first visit.
   - App files: network-first, falling back to the cached copy (so updates
     show up when you're online, and the app still opens when you're not).
   - Libraries and fonts from the CDNs: cache-first (they never change,
     versions are pinned).
   - AI provider calls (OpenAI / Gemini / Anthropic) are never touched. */
const CACHE = "omnicbt-v13";
const APP_FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
const CDN_HOSTS = [
  "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "cdn.tailwindcss.com",
  "fonts.googleapis.com", "fonts.gstatic.com"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheable(res){ return res && (res.ok || res.type === "opaque"); }

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if(req.method !== "GET") return;
  const url = new URL(req.url);

  if(url.origin === self.location.origin){
    event.respondWith(
      fetch(req)
        .then((res) => {
          if(cacheable(res)){ const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  if(CDN_HOSTS.includes(url.hostname)){
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if(cacheable(res)){ const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
