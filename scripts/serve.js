const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs");
const zlib = require("node:zlib");
const { createHash } = require("node:crypto");
const { spawn } = require("node:child_process");
const { promisify } = require("node:util");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const types = new Map(Object.entries({
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".xml": "application/xml", ".svg": "image/svg+xml",
  ".txt": "text/plain", ".md": "text/plain", ".woff2": "font/woff2",
  ".avif": "image/avif", ".webp": "image/webp", ".gif": "image/gif",
  ".mp3": "audio/mpeg", ".jpeg": "image/jpeg", ".jpg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon",
}));
const fingerprint = /^\/(?:_astro\/[\w.-]+\.[\w-]{6,}\.(?:js|css)|assets\/(?:(?:css|js)\/[\w-]+-[a-f0-9]{12}\.(?:css|js)|audio\/[\w-]+-[A-Z0-9]{8}\.mp3|font\/[\w-]+-[a-f0-9]{16}\.woff2|images\/[a-f0-9]{20}\.(?:avif|webp)))$/;
const compress = { br: promisify(zlib.brotliCompress), gzip: promisify(zlib.gzip) };
const reload = '<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>';

function encoding(header = "", text) {
  const weights = new Map();
  for (const item of header.toLowerCase().split(",")) {
    const [name, q = "1"] = item.trim().split(/\s*;\s*q\s*=\s*/);
    weights.set(name, Number(q) >= 0 && Number(q) <= 1 ? Number(q) : 0);
  }
  const candidates = text ? ["br", "gzip"] : [];
  if (weights.has("identity")) candidates.push("identity");
  const weight = name => weights.get(name) ?? weights.get("*") ?? 0;
  return candidates.filter(name => weight(name) > 0).sort((a, b) => weight(b) - weight(a))[0]
    ?? ((weights.get("identity") ?? weights.get("*")) === 0 ? null : "identity");
}

// 在 URL 归一化前检查每一段。拒绝隐藏文件、Windows 数据流、设备名和路径别名。
function requestPath(url) {
  let name;
  try { name = decodeURIComponent(url.split("?")[0]); } catch { return; }
  if (!name.startsWith("/") || /[\\:\x00-\x1f]|\/\/|\/\.|[. ](?:\/|$)/.test(name)) return;
  if (/\/(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:[./]|$)/i.test(name)) return;
  return name.endsWith("/") ? name + "index.html" : name;
}

async function readPublic(name) {
  let file = dist;
  try {
    // 检查根目录和中间目录，防止符号链接或目录联接指向 dist 之外。
    let stat = await fs.promises.lstat(file);
    for (const part of name.slice(1).split("/")) {
      if (!stat.isDirectory()) return;
      file = path.join(file, part);
      stat = await fs.promises.lstat(file);
    }
    if (stat.isDirectory()) return { directory: true };
    const type = types.get(path.extname(name).toLowerCase());
    if (stat.isFile() && type) return { type, body: await fs.promises.readFile(file) };
  } catch (error) {
    if (!["ENOENT", "ENOTDIR", "ENAMETOOLONG"].includes(error.code)) throw error;
  }
}

function createServer({ watch = false } = {}) {
  const clients = new Set();
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        return res.writeHead(405, { Allow: "GET, HEAD" }).end();
      }
      if (watch && req.url === "/__reload" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
        res.write(": connected\n\n");
        clients.add(res);
        res.once("close", () => clients.delete(res));
        return;
      }

      const name = requestPath(req.url);
      if (!name) return res.writeHead(400).end();
      let file = await readPublic(name);
      if (file?.directory) {
        const url = new URL(req.url, "http://localhost");
        return res.writeHead(301, { Location: url.pathname + "/" + url.search }).end();
      }
      if (!file) {
        res.statusCode = 404;
        file = await readPublic("/404.html");
        if (!file?.body) return res.end("Not found");
      }

      let { type, body } = file;
      const text = /^(?:text\/|application\/|image\/svg)/.test(type);
      if (watch && type === "text/html") {
        body = Buffer.from(body.toString().replace(/<\/body>/i, reload + "</body>"));
      }
      const coding = encoding(req.headers["accept-encoding"], text);
      res.setHeader("Vary", "Accept-Encoding");
      if (!coding) return res.writeHead(406).end();
      const immutable = res.statusCode === 200 && fingerprint.test(name);
      res.setHeader("Cache-Control", immutable ? "public, max-age=31536000, immutable" : "no-cache");
      res.setHeader("Content-Type", type + (text ? "; charset=utf-8" : ""));
      res.setHeader("X-Content-Type-Options", "nosniff");

      const tag = '"' + createHash("sha256").update(body).digest("base64url") + "-" + coding + '"';
      res.setHeader("ETag", tag);
      const match = req.headers["if-none-match"]?.split(",").some(item =>
        item.trim() === "*" || item.trim().replace(/^W\//, "") === tag);
      if (match && res.statusCode === 200) return res.writeHead(304).end();
      if (coding !== "identity") {
        res.setHeader("Content-Encoding", coding);
        body = await compress[coding](body, coding === "br"
          ? { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } } : {});
      }
      res.setHeader("Content-Length", body.length);
      res.end(req.method === "HEAD" ? undefined : body);
    } catch (error) {
      console.error(error);
      res.writeHead(500).end();
    }
  });
  server.on("rebuilt", () => {
    for (const client of clients) client.write("data: reload\n\n");
  });
  return server;
}

function watchSources(onSuccess) {
  let timer;
  let building = false;
  let queued = false;
  function rebuild() {
    if (building) { queued = true; return; }
    building = true;
    const job = spawn(process.execPath, ["scripts/build.js"], { cwd: root, stdio: "inherit" });
    job.on("error", console.error);
    job.on("close", code => {
      building = false;
      if (code === 0) onSuccess();
      else console.error("构建失败，保留原页面。保存文件后将自动重试。");
      if (queued) { queued = false; rebuild(); }
    });
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 200);
  }
  for (const dir of ["posts", "theme", "public", "scripts", "vibe-projects"]) {
    fs.watch(path.join(root, dir), { recursive: true }, schedule);
  }
  fs.watch(root, (_, name) => {
    if (["astro.config.mjs", "site.config.js", "tsconfig.json", "package.json", "CNAME"].includes(name)) schedule();
  });
  rebuild();
}

if (require.main === module) {
  const watch = process.argv.includes("--watch");
  const server = createServer({ watch });
  const start = () => server.listen(8080, "127.0.0.1", () => console.log("本机预览 http://127.0.0.1:8080/"));
  if (watch) watchSources(() => server.listening ? server.emit("rebuilt") : start());
  else start();
}

module.exports = { createServer };
