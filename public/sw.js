/**
 * Rednote Studio Service Worker（仅生产环境注册）。
 * 策略：
 *  - /assets/*（带 hash 的静态资源）：cache-first，命中即返回
 *  - 页面导航与图标等其他同源 GET：network-first，失败回退缓存，最终回退应用壳
 *  - /api/* 与 /admin*：完全不走 SW（实时性与内部系统）
 * 版本号变更后 activate 时清理旧缓存。
 */
const VERSION = "rednote-v3"; // v3：全量 UI 现代化升级与主题系统上线，强制清理旧缓存
const ASSET_CACHE = `${VERSION}-assets`;
const PAGE_CACHE = `${VERSION}-pages`;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (!key.startsWith(VERSION)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api")) return;
  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return;

  // 带 hash 的静态资源：cache-first
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }

  // 页面与其他资源：network-only，离线才回缓存（保证改版即时生效）
  event.respondWith(
    (async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(PAGE_CACHE);
        return (await cache.match(req)) || (await cache.match("/")) || Response.error();
      }
    })(),
  );
});
