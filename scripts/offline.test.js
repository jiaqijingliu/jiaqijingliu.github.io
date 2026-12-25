const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");
const { buildOffline } = require("./offline");

const origin = "https://example.org";
const article = "/blog/read.html";

function setup(t) {
  const html = `<link href="/assets/css/site-abc.css"><link href="/assets/font/wenkai-abc.woff2">
    <main data-route="post"><picture>
      <source srcset="/assets/images/a.avif 320w, /assets/images/b.avif 720w">
      <img src="/posts/big.png"></picture><img src="/posts/plain.gif">
      <img src="https://other.example.org/a.png"><img src="/posts/other.jpg?utm_campaign=a">
      <img src="/personal/photo.jpg"><audio src="/posts/music.mp3"></audio></main>`;
  let code;
  t.mock.method(fs, "readdirSync", dir => dir.endsWith("blog")
    ? ["index.html", "read.html", "other.html"] : ["main.js", "player.123.js", "shared.css"]);
  t.mock.method(fs, "readFileSync", () => html);
  t.mock.method(fs, "writeFileSync", (_, js) => { code = js; });
  buildOffline("dist");
  t.mock.restoreAll();

  const events = {};
  const saved = new Map();
  let online = true;
  vm.runInNewContext(code, {
    self: { location: { origin }, addEventListener: (name, handler) => { events[name] = handler; } },
    URL,
    Request: class extends Request {
      constructor(file, options) { super(new URL(file, origin), options); }
    },
    fetch: async () => {
      if (!online) throw new Error("离线");
      return "online";
    },
    caches: {
      open: async key => ({
        addAll: requests => saved.set(key, requests.map(req => req.url)),
        keys: () => saved.get(key).map(url => new Request(url)),
      }),
      keys: () => saved.keys(),
      match: (req, { cacheName }) => saved.get(cacheName).includes(req.url) && "cached",
    },
  });
  function send(path) {
    let task;
    events.message({
      data: { type: "save-article", path },
      ports: [{ postMessage: value => assert.equal(value, true) }],
      waitUntil: promise => { task = promise; },
    });
    return task;
  }
  function get(url) {
    let reply;
    events.fetch({ request: new Request(new URL(url, origin)), respondWith: p => { reply = p; } });
    return reply;
  }
  return { saved, send, get, disconnect() { online = false; } };
}

test("离线阅读只保存指定文章和本地阅读资源，取页时优先网络，移除后不再回退", async (t) => {
  const { saved, send, get, disconnect } = setup(t);
  assert.equal(saved.size, 0);
  assert.equal(send("/blog/index.html"), undefined);
  assert.equal(send(article + "?utm_source=a"), undefined);
  await send(article);
  const paths = [...saved.values()].flat().map(url => new URL(url).pathname);
  assert.deepEqual(paths.sort(), [article, "/_astro/main.js", "/_astro/shared.css",
    "/assets/css/site-abc.css", "/assets/font/wenkai-abc.woff2",
    "/assets/images/a.avif", "/assets/images/b.avif", "/posts/plain.gif"].sort());
  for (const url of ["/", "/about/", "/private", article + "?id=1", "/posts/music.mp3",
    "https://other.example.org/blog/read.html"]) assert.equal(get(url), undefined);
  assert.equal(await get(article), "online");
  disconnect();
  for (const path of paths) assert.equal(await get(path), "cached");
  await assert.rejects(get("/blog/other.html"), /离线/);
  saved.clear();
  await assert.rejects(get(article), /离线/);
});

test("重新发布后，旧版离线文章可恢复自己保存过的带哈希资源", async (t) => {
  const { saved, send, get, disconnect } = setup(t);
  await send(article);
  disconnect();
  // 模拟已发布新版本。只有读过同一篇离线副本，才能找回它实际保存过的旧资源。
  const legacy = ["/assets/css/site-ffeedd001122.css", "/assets/font/wenkai-ddbbcc77.woff2",
    "/assets/images/ccaabb1177.avif", "/_astro/Base.astro_type_script.CdeAbZ-7.js"];
  saved.values().next().value.push(...legacy.map(file => origin + file), origin + "/personal/note.txt");
  for (const file of legacy) assert.equal(get(file), undefined);
  assert.equal(await get(article), "cached");
  for (const file of legacy) assert.equal(await get(file), "cached");
  assert.equal(get("/_astro/unknown.Abbccdd1.js"), undefined);
  assert.equal(get("/personal/note.txt"), undefined);
  saved.clear();
  await assert.rejects(get(legacy[0]), /离线/);
});
