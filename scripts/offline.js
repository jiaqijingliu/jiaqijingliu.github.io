const fs = require("node:fs");
const path = require("node:path");

// 只从已经生成的公开文章收集阅读资源。优先保存响应式配图，不重复下载大幅原图。
function articleFiles(html) {
  const files = new Set();
  const ui = html.match(/<style data-ui-font>[^<]*?url\("([/]assets[/]font[/]wenkai-[a-f0-9]+\.woff2)"\)/);
  if (ui) files.add(ui[1]);
  const layout = /^\/assets\/(?:css\/site-[\w-]+\.css|font\/[\w.-]+\.woff2|pic\/(?:avatar-\d+\.webp|favicon-32\.png))$/;
  const image = /^\/(?:assets\/images\/[\w.-]+\.(?:avif|webp)|posts\/.+\.(?:png|jpe?g|gif|webp|avif|svg))$/i;
  const markup = html.replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi, (picture) =>
    picture.includes('srcset="/assets/images/') ? picture.replace(/<img\b[^>]*>/i, "") : picture);
  for (const [tag] of markup.matchAll(/<(?:link|source|img)\b[^>]*>/gi)) {
    for (const [, attr] of tag.matchAll(/\s(?:src|srcset|href)="([^"]+)"/gi)) {
      for (const candidate of attr.split(",")) {
        const file = candidate.trim().split(/\s/)[0];
        if (/[?#]/.test(file) || !(layout.test(file) || image.test(file))) continue;
        if (new URL(file, "https://example.org").pathname === file) files.add(file);
      }
    }
  }
  return [...files];
}

// 这个函数的源码直接写入 sw.js，不引用 Node 或外层变量。
function reader(pages, chunks) {
  const prefix = "stayin-reading-v1:";
  const publicPaths = new Set([...Object.keys(pages), ...Object.values(pages).flat(), ...chunks]);
  const archived = new Set();
  // 新版清单不含旧文件名。仅在实际读到已保存的文章时，从同一副本恢复其资源白名单。
  async function restoreAssets(name) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const url = new URL(request.url);
      if (url.origin !== self.location.origin || url.search) continue;
      if (/^\/_astro\/[\w.-]+\.[\w-]{6,}\.(?:js|css)$/.test(url.pathname) ||
          /^\/assets\/(?:css\/site-[a-f0-9]+\.css|font\/(?:brand|wenkai)-[a-f0-9]+\.woff2|images\/[a-f0-9]+\.(?:avif|webp))$/.test(url.pathname)) {
        archived.add(url.pathname);
      }
    }
  }
  self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
  self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

  // 每篇单独保存，删除时不会误删其他文章共用的样式或字库。
  self.addEventListener("message", (event) => {
    const { type, path } = event.data || {};
    const [port] = event.ports;
    if (type !== "save-article" || !port || !Object.hasOwn(pages, path)) return;
    event.waitUntil((async () => {
      try {
        const cache = await caches.open(prefix + path);
        const files = [path, ...pages[path], ...chunks];
        await cache.addAll(files.map((file) => new Request(file, {
          mode: "same-origin", credentials: "omit", redirect: "error",
          cache: file === path ? "no-cache" : "default",
        })));
        port.postMessage(true);
      } catch {
        port.postMessage(false);
      }
    })());
  });

  // 直接打开和站内 fetch 共用同一份文档。只在网络失败时读取本站的离线副本。
  self.addEventListener("fetch", (event) => {
    const req = event.request;
    const url = new URL(req.url);
    if (req.method !== "GET" || url.origin !== self.location.origin || url.search ||
        (!publicPaths.has(url.pathname) && !archived.has(url.pathname)) || req.headers.has("range")) return;
    event.respondWith(fetch(req).catch(async (error) => {
      for (const name of await caches.keys()) {
        if (!name.startsWith(prefix)) continue;
        const hit = await caches.match(req, { cacheName: name, ignoreVary: true });
        if (!hit) continue;
        if (name === prefix + url.pathname && Object.hasOwn(pages, url.pathname)) await restoreAssets(name);
        return hit;
      }
      throw error;
    }));
  });
}

function buildOffline(out) {
  const pages = {};
  const blog = path.join(out, "blog");
  for (const name of fs.readdirSync(blog)) {
    if (name === "index.html" || !/^[a-z0-9-]+\.html$/.test(name)) continue;
    const html = fs.readFileSync(path.join(blog, name), "utf8");
    if (html.includes('data-route="post"')) pages["/blog/" + name] = articleFiles(html);
  }
  const chunks = fs.readdirSync(path.join(out, "_astro"))
    .filter((name) => /\.(js|css)$/.test(name) && !/^player[.-]/i.test(name))
    .map((name) => "/_astro/" + name);
  fs.writeFileSync(path.join(out, "sw.js"),
    `(${reader})(${JSON.stringify(pages)},${JSON.stringify(chunks)});\n`);
}

module.exports = { buildOffline };
