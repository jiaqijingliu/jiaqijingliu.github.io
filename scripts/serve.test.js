const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { brotliDecompressSync, gunzipSync } = require("node:zlib");
const { createServer } = require("./serve");

const dist = path.join(__dirname, "..", "dist");

// 直接调用 HTTP 处理器，让常规构建检查在禁止网络和监听端口的环境也能运行。
function preview(watch = false) {
  const server = createServer({ watch });
  return (url, headers = {}, method = "GET") => new Promise(resolve => {
    const request = { url, method, headers: {} };
    for (const [key, value] of Object.entries(headers)) request.headers[key.toLowerCase()] = value;
    const res = new http.ServerResponse(request);
    res.setHeader("Connection", "close");
    res.end = body => resolve({
      status: res.statusCode, headers: res.getHeaders(), body: Buffer.from(body || ""),
    });
    server.emit("request", request, res);
  });
}

test("预览协商 Brotli 与 gzip，按传输格式校验 ETag，支持 HEAD 和 304", async () => {
  const get = preview();
  const plain = await get("/");
  assert.equal(plain.status, 200);
  assert.equal(plain.headers["cache-control"], "no-cache");
  assert.doesNotMatch(plain.body.toString(), /__reload/);
  const br = await get("/", { "Accept-Encoding": "gzip, br" });
  assert.equal(br.headers["content-encoding"], "br");
  assert.equal(br.headers.vary, "Accept-Encoding");
  assert.deepEqual(brotliDecompressSync(br.body), plain.body);
  const gzip = await get("/", { "Accept-Encoding": "br;q=0, gzip" });
  assert.deepEqual(gunzipSync(gzip.body), plain.body);
  assert.notEqual(br.headers.etag, gzip.headers.etag);
  const hit = await get("/", { "Accept-Encoding": "br", "If-None-Match": br.headers.etag });
  assert.equal(hit.status, 304);
  assert.equal(hit.body.length, 0);
  const head = await get("/", {}, "HEAD");
  assert.equal(Number(head.headers["content-length"]), plain.body.length);
  assert.equal(head.body.length, 0);
  assert.equal((await get("/", { "Accept-Encoding": "*;q=0" })).status, 406);
});

test("预览支持中文路径、离线脚本、指纹缓存和独立的自动刷新注入", async () => {
  const get = preview();
  const files = fs.readdirSync(dist, { recursive: true }).map(file => "/" + file.split(path.sep).join("/"));
  for (const [pattern, type] of [
    [/^\/assets\/audio\/.*\.mp3$/, "audio/mpeg"],
    [/^\/assets\/images\/.*\.avif$/, "image/avif"],
    [/^\/assets\/images\/.*\.webp$/, "image/webp"],
    [/^\/_astro\/.*\.js$/, "text/javascript"],
    [/^\/assets\/css\/site-.*\.css$/, "text/css"],
    [/^\/assets\/font\/wenkai-.*\.woff2$/, "font/woff2"],
  ]) {
    const result = await get(files.find(file => pattern.test(file)));
    assert.equal(result.headers["content-type"].split(";")[0], type);
    assert.match(result.headers["cache-control"], /immutable/);
  }
  const image = files.find(file => file.startsWith("/posts/") && /\p{Script=Han}.*\.png$/u.test(file));
  if (image) assert.equal((await get(encodeURI(image))).status, 200);
  const sw = await get("/sw.js");
  assert.equal(sw.headers["cache-control"], "no-cache");
  assert.match(sw.headers["content-type"], /javascript/);
  const live = preview(true);
  assert.match((await live("/blog/")).body.toString(), /EventSource\("\/__reload"\)/);
  assert.doesNotMatch((await get("/blog/")).body.toString(), /__reload/);
});

test("预览拒绝穿越、隐藏文件、链接目录和列表，仅对有效目录补斜杠", async t => {
  const get = preview();
  assert.equal((await get("/blog?q=abc")).headers.location, "/blog/?q=abc");
  for (const url of ["/../package.json", "/%2e%2e%2fpackage.json", "/.stayintop-build", "/..%5Cfoo", "/foo%00", "//host", "/%ZZ"]) {
    assert.equal((await get(url)).status, 400, url);
  }
  assert.equal((await get("/", {}, "POST")).status, 405);
  const missing = await get("/assets/");
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, fs.readFileSync(path.join(dist, "404.html")));
  const lstat = fs.promises.lstat;
  t.mock.method(fs.promises, "lstat", file => file === path.join(dist, "blog")
    ? { isDirectory: () => false, isFile: () => false, isSymbolicLink: () => true }
    : lstat(file));
  assert.equal((await get("/blog/")).status, 404);
});

test("自动刷新仅通知仍连接的页面", () => {
  const server = createServer({ watch: true });
  const req = { method: "GET", url: "/__reload", headers: {} };
  const res = new http.ServerResponse(req);
  const stream = [];
  res.write = chunk => stream.push(chunk);
  server.emit("request", req, res);
  server.emit("rebuilt");
  res.emit("close");
  server.emit("rebuilt");
  assert.deepEqual(stream, [": connected\n\n", "data: reload\n\n"]);
});
