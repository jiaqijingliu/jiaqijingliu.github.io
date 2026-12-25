const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { site, pages, games } = require("../site.config");
const { readPosts } = require("./posts");

const dist = path.resolve(__dirname, "../dist");
const posts = readPosts();
const routes = [
  ...pages,
  ...games.map(({ id }) => ({ route: "game", path: `/game/${id}/`, game: id })),
  ...posts.map((post) => ({ route: "post", path: post.path, post })),
];
const absolute = (url) => new URL(url, site.url).href;
const output = (url) => url.endsWith("/") ? url + "index.html" : url;
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const files = new Set(fs.readdirSync(dist, { recursive: true })
  .filter((f) => fs.statSync(path.join(dist, f)).isFile())
  .map((f) => "/" + f.split(path.sep).join("/")));
const html = new Map([...files].filter((f) => f.endsWith(".html")).map((f) => [f, read(f)]));

function decode(text) {
  return text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'").replaceAll("&amp;", "&");
}

test("所有页面、独立小应用、样式与异步脚本引用的本地文件可达", () => {
  // 逐个比对实际文件名的大小写，避免 Windows 上正常但部署后返回 404。
  const links = new Map();
  function check(file, ref) {
    const url = new URL(decode(ref), absolute(file));
    if (url.origin !== new URL(site.url).origin) return;
    const target = output(decodeURIComponent(url.pathname));
    assert.ok(files.has(target), `${file} 指向不存在的 ${ref}`);
    if (url.hash && html.has(target)) {
      const id = decodeURIComponent(url.hash.slice(1));
      const ids = [...html.get(target).matchAll(/\sid=["']([^"']+)["']/gi)].map((m) => m[1]);
      assert.ok(ids.includes(id), `${file} 指向不存在的锚点 ${ref}`);
    }
    return target;
  }
  function checkStyles(file, css) {
    for (const [, url] of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) check(file, url.trim());
  }
  for (const [file, content] of html) {
    const outgoing = new Set();
    links.set(file, outgoing);
    for (const [tag] of content.matchAll(/<(?:a|link|img|source|script|video|audio|form|iframe)\b[^>]*>/gi)) {
      for (const [, , ref] of tag.matchAll(/\s(?:href|src|poster|action)\s*=\s*(["'])(.*?)\1/gis)) {
        const target = check(file, ref);
        if (/^<a\b/i.test(tag) && html.has(target)) outgoing.add(target);
      }
      for (const [, , srcset] of tag.matchAll(/\ssrcset\s*=\s*(["'])(.*?)\1/gis)) {
        for (const src of srcset.split(",")) check(file, src.trim().split(/\s+/)[0]);
      }
    }
    for (const [, css] of content.matchAll(/<style\b[^>]*>(.*?)<\/style>/gis)) checkStyles(file, css);
  }
  for (const file of files) {
    if (file.endsWith(".css")) checkStyles(file, read(file));
    if (file.endsWith(".js")) {
      for (const [, url] of read(file).matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) check(file, url);
    }
  }
  // 从首页只沿普通超链接遍历，确保关闭 JS 也能发现所有公开页面。
  const visited = new Set([output("/")]);
  for (const file of visited) for (const target of links.get(file)) visited.add(target);
  for (const page of routes.filter((p) => p.route !== "error")) {
    assert.ok(visited.has(output(page.path)), `缺少通往 ${page.path} 的普通链接`);
  }
});

test("主站复用同一份霞鹜文楷，页面增量无重叠，每页 WOFF2 覆盖正文汉字", async () => {
  const { Blob, Face } = await import("harfbuzzjs");
  const { convert } = require("fontverter");
  assert.ok(![...files].some((file) => file.endsWith(".ttf")), "不发布原始字库");
  const original = fs.readFileSync(path.join(__dirname, "../theme/font/LXGWWenKaiMonoLite-Medium.ttf"));
  const available = new Set(new Face(new Blob(original)).collectUnicodes());
  const shared = html.get("/index.html").match(/<style data-common-font>.+?<\/style>/)?.[0];
  assert.ok(shared, "首页缺少公共字体");
  const glyphs = new Map();
  for (const [file, content] of html) {
    const isSite = routes.some((route) => output(route.path) === file);
    assert.equal(content.includes(shared), isSite, file + " 公共字库不一致");
    assert.ok(content.includes("<style data-page-font>"), file + " 缺失切页字体节点");
    const included = new Set();
    const faces = /<style data-(?:common|page)-font>@font-face\{font-family:"LXGW WenKai Mono Lite";src:url\("([^"]+)"[^}]*unicode-range:([^}]+)\}/g;
    for (const [, url, ranges] of content.matchAll(faces)) {
      if (!glyphs.has(url)) {
        const bytes = fs.readFileSync(path.join(dist, url));
        glyphs.set(url, new Set(new Face(new Blob(await convert(bytes, "sfnt"))).collectUnicodes()));
      }
      // 裁剪器可能连带保留镜像符号（如 ≥ 与 ≤）。按浏览器实际使用的范围检查。
      for (const range of ranges.split(",")) {
        const [start, end = start] = range.slice(2).split("-").map((n) => parseInt(n, 16));
        for (let code = start; code <= end; code++) {
          assert.ok(glyphs.get(url).has(code), file + " 字库缺少声明的 " + String.fromCodePoint(code));
          assert.ok(!included.has(code), file + " 字体重复收录 " + String.fromCodePoint(code));
          included.add(code);
        }
      }
    }
    assert.ok(included.size, file + " 缺少霞鹜文楷");
    const body = content.slice(content.indexOf("<body")).replace(/<[^>]+>/g, "");
    for (const ch of new Set(body.match(/\p{Unified_Ideograph}/gu))) {
      if (available.has(ch.codePointAt(0))) {
        assert.ok(included.has(ch.codePointAt(0)), file + " 字库缺少 " + ch);
      }
    }
  }
});

test("每个站点页面均有静态标题、摘要、永久地址与有效的结构化数据", () => {
  for (const page of routes) {
    const body = html.get(output(page.path));
    assert.ok(body, page.path);
    assert.equal(body.match(/<h1\b/gi)?.length, 1, page.path);
    assert.match(body, /<title\b[^>]*>[^<]+<\/title>/);
    assert.match(body, /name="description" content="[^"]+"/);
    assert.match(body, /type="application\/rss\+xml"[^>]*href="\/feed\.xml"/);
    assert.equal(body.includes("data-game-script"), Boolean(page.game), page.path);
    if (page.route === "error") {
      assert.match(body, /name="robots" content="noindex"/);
      assert.doesNotMatch(body, /rel="canonical"/);
      continue;
    }
    const url = absolute(page.path);
    const canonical = [...body.matchAll(/rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(canonical, [url]);
    assert.ok(body.includes(`property="og:url" content="${url}"`));
    const data = JSON.parse(body.match(/<script\b[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)[1]);
    assert.equal(data.url, url);
    assert.equal(data.image, absolute(site.image));
    assert.ok(files.has(site.image), data.image);
    if (page.post) {
      assert.equal(data["@type"], "BlogPosting");
      assert.equal(data.headline, page.post.title);
      assert.equal(data.description, page.post.summary);
    }
  }
});

test("站点地图恰好收录所有公开页面，RSS 按文章顺序逐项对应", () => {
  const expected = routes.filter((p) => p.route !== "error").map((p) => absolute(p.path));
  const urls = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => decode(m[1]));
  assert.deepEqual(urls.sort(), expected.sort());
  assert.ok(read("robots.txt").includes("Sitemap: " + absolute("/sitemap.xml")));
  const items = [...read("feed.xml").matchAll(/<item>(.*?)<\/item>/gs)].map((m) => m[1]);
  assert.equal(items.length, posts.length);
  items.forEach((item, i) => {
    const post = posts[i];
    assert.equal(decode(item.match(/<title>(.*?)<\/title>/s)[1]), post.title);
    assert.equal(decode(item.match(/<description>(.*?)<\/description>/s)[1]), post.summary);
    assert.equal(item.match(/<link>(.*?)<\/link>/)[1], absolute(post.path));
    assert.equal(item.match(/<guid\b[^>]*>(.*?)<\/guid>/)[1], absolute(post.path));
  });
});

test("草稿与模板不占用永久地址，重复、保留和非法 slug 阻止构建", (t) => {
  // 在内存里替换文件列表与文本，不往实际文章目录加入测试文件。
  const documents = {
    "post.md": "---\nslug: demo\n---\n# 重名\n\n## 重名\n",
    "draft.md": "---\nslug: demo\ndraft: true\n---\n![草稿](missing.png)",
    "_template.md": "---\nslug: demo\n---\n",
  };
  t.mock.method(fs, "readdirSync", () => Object.keys(documents).map((name) =>
    ({ name, isFile: () => true, isDirectory: () => false })));
  t.mock.method(fs, "readFileSync", (file) => documents[path.basename(file)]);
  const published = readPosts();
  assert.deepEqual(published.map((p) => p.file), ["post.md"]);
  assert.match(published[0].html, /<h2 id="h-重名">/);
  assert.match(published[0].toc, /href="#h-重名-2"/);
  documents["another.md"] = "---\nslug: demo\n---\n";
  assert.throws(() => readPosts(), /slug 重复/);
  for (const slug of ["index", "../outside", "has spaces"]) {
    documents["another.md"] = `---\nslug: ${slug}\n---\n`;
    assert.throws(() => readPosts(), /slug 无效/);
  }
});

test("错误的文件头会在发布前报出文章名与字段，未知代码语言保持安全转义", t => {
  let field;
  t.mock.method(fs, "readdirSync", () => [{name: "example.md", isFile: () => true, isDirectory: () => false}]);
  t.mock.method(fs, "readFileSync", () => "---\n" + field + "\n---\n\n~~~not-a-language\n<x>\n~~~\n");
  for (const value of ['draft: "false"', "tags: [true]", "category: [分类]", "date: 2026-13-10"]) {
    field = value;
    assert.throws(() => readPosts(), new RegExp("example.md.*" + field.split(":")[0]));
  }
  field = "title: 示例\r\nimageWidth: 288\r";
  const [post] = readPosts();
  assert.equal(post.imageWidth, 288);
  assert.match(post.html, /&lt;x&gt;/);
});

test("全文索引只覆盖已发布文章，首页没有内嵌正文，浏览器按需加载播放器和图片查看器", () => {
  const search = JSON.parse(read("search.json"));
  assert.deepEqual(Object.keys(search), posts.map(post => post.path));
  assert.match(search["/blog/tofu-types.html"], /北方豆腐/);
  assert.doesNotMatch(search["/blog/tofu-types.html"], /<picture>|\.avif|\.png/);
  const home = read("index.html");
  assert.doesNotMatch(home, /北方豆腐|search\.json|lightbox\.|runtime-dom|player\.[^.]+\.js/);
  const entry = home.match(/<script type="module" src="([^"]+)"/)[1];
  const { brotliCompressSync, constants } = require("node:zlib");
  const compressed = (file) => brotliCompressSync(read(file), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
  }).length;
  assert.ok(compressed(entry) <= 13500, "首页 JS 压缩后超过 13.5 KB");
  assert.ok(compressed(home.match(/href="(\/assets\/css\/site-[^"]+)"/)[1]) <= 16000, "公共 CSS 压缩后超过 16 KB");
});

test("站名字体仅保留需要的字符，保留作者信息、粗体字形和连写宽度", async () => {
  const { Blob, Face, Font, Buffer: TextBuffer, shape } = await import("harfbuzzjs");
  const { convert } = require("fontverter");
  const url = read("index.html").match(/href="([^"]*brand-[^"]+\.woff2)"/)[1];
  const brand = fs.readFileSync(path.join(dist, url));
  const source = fs.readFileSync(path.join(__dirname, "../theme/font/dancing-script-700.woff2"));
  assert.ok(brand.length < 4096);
  const load = async bytes => new Face(new Blob(await convert(bytes, "sfnt")));
  const [original, subset] = await Promise.all([load(source), load(brand)]);
  assert.equal(subset.getName(1, "en"), "StayInTop Logo");
  assert.equal(original.getName(0, "en"), subset.getName(0, "en"));
  function advances(face) {
    const font = new Font(face);
    const text = new TextBuffer();
    text.addText(site.name);
    text.guessSegmentProperties();
    shape(font, text);
    const result = text.getGlyphInfosAndPositions();
    assert(result.length > 0 && result.every(g => g.codepoint > 0 && Number.isFinite(g.xAdvance)));
    return result.map(g => [g.xAdvance, g.yAdvance, g.xOffset, g.yOffset]);
  }
  assert.deepEqual(advances(original), advances(subset));
});
