/* ============================================================
   星屿 Service Worker
   策略：缓存优先、后台静默更新（stale-while-revalidate）。
   CACHE 版本号与下方 ASSETS 列表由 `npm run build` 自动生成。
   ============================================================ */
const CACHE = "starisle-20260904212327";

// ASSETS:START（由 npm run build 生成，勿手改）
const ASSETS = [
  "./",
  "./404.html",
  "./about.html",
  "./archive.html",
  "./assets/fonts/luoli-cat-title.woff",
  "./coming.html",
  "./constellations.html",
  "./css/style.css",
  "./friend.html",
  "./icon.svg",
  "./images/covers/ai-learning.avif",
  "./images/covers/cloud-gpu.webp",
  "./images/covers/hugo-github.webp",
  "./images/covers/kali-pentest.avif",
  "./images/covers/starlight-train.jpg",
  "./images/music/Duvet-wide.png",
  "./images/music/Duvet.jpg",
  "./images/music/NIGHT-DANCER-wide.png",
  "./images/music/コトダマ紬ぐ未来-wide.png",
  "./images/music/コトダマ紬ぐ未来.jpg",
  "./images/music/鳥の詩-wide.png",
  "./images/noir-avatar.webp",
  "./images/posts/1a.webp",
  "./images/posts/1b.webp",
  "./images/posts/PyTorch2.jpg",
  "./images/posts/a.png",
  "./images/posts/b.png",
  "./images/posts/cc.webp",
  "./images/posts/chenxi.webp",
  "./images/posts/d.webp",
  "./images/posts/e.webp",
  "./images/posts/f.png",
  "./index.html",
  "./js/constellations.js",
  "./js/cover-transition.js",
  "./js/music-config.js",
  "./js/music-player.js",
  "./js/night-cinema.js",
  "./js/posts-data.js",
  "./js/stars.js",
  "./manifest.webmanifest",
  "./posts/ai-learning.html",
  "./posts/cloud-gpu.html",
  "./posts/hugo-github.html",
  "./posts/kali-pentest.html",
  "./posts/starlight-train.html",
];
// ASSETS:END

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  // HTML 始终优先请求网络，确保 GitHub Pages 新版本不会被旧页面缓存遮住；离线时再回退缓存。
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).then(function (res) {
        if (res && res.ok) caches.open(CACHE).then(function (c) { c.put(e.request, res.clone()); });
        return res;
      }).catch(function () { return caches.match(e.request); })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      const fetched = fetch(e.request).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || fetched;
    })
  );
});
