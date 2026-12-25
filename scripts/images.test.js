const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { readPosts } = require("./posts");

const root = path.resolve(__dirname, "..");
const read = (url) => fs.readFileSync(path.join(root, "dist", decodeURIComponent(url)));

test("竖屏封面只裁掉左右边缘，桌面原图完整保留", async () => {
  const home = read("index.html").toString();
  const cover = home.match(/<picture class="home-banner__cover"[^>]*>([\s\S]*?)<\/picture>/)[1];
  const original = read("/assets/pic/background.webp");
  assert.ok(original.equals(fs.readFileSync(path.join(root, "theme/pic/background.webp"))));
  assert.match(cover, /<img src="\/assets\/pic\/background.webp"[^>]*fetchpriority="high"/);
  assert.doesNotMatch(home, /<link[^>]+href="\/assets\/pic\/background.webp"/);
  const { width, height } = await sharp(original).metadata();
  let previous = 0;
  for (const [, x, y, url] of cover.matchAll(/max-aspect-ratio: (\d+)\/(\d+)\)" srcset="([^"]+)"/g)) {
    const data = read(url);
    const meta = await sharp(data).metadata();
    assert.ok(data.length < original.length);
    assert.equal(meta.height, height);
    assert.equal(meta.width, Math.ceil(height * x / y));
    assert.ok(previous < meta.width && meta.width < width);
    previous = meta.width;
  }
});

test("独立配图居中并链接到原图，行内图片、已有链接和作者排版不重复包装", (t) => {
  const dir = path.join(root, "theme/pic");
  const name = "figure-demo.md";
  const src = "favicon-32.png";
  const content = [
    "![示意图](" + src + ")",
    '<img src="' + src + '" style="zoom:66%" alt="第二张">',
    '\u200b\t<img src="' + src + '" alt="第三张">',
    "正文里的 ![图标](" + src + ") 保持原样。",
    "[![链接](" + src + ")](/blog/)",
    '<img src="' + src + '" data-original>',
    '<picture><img src="' + src + '"></picture>',
  ].join("\n\n");
  t.mock.method(fs, "readdirSync", () => [{ name, isFile: () => true, isDirectory: () => false }]);
  let width = "288";
  t.mock.method(fs, "readFileSync", () => "---\nimageWidth: " + width + "\n---\n" + content);
  const [post] = readPosts(dir);
  assert.equal(post.imageWidth, 288);
  assert.equal(post.html.match(/<figure class="post-figure">/g)?.length, 3);
  assert.equal(post.html.match(/<a href="\/posts\/favicon-32\.png" target="_blank"/g)?.length, 3);
  assert.match(post.html, /<p>正文里的 <img /);
  assert.match(post.html, /<a href="\/blog\/"><img /);
  assert.match(post.html, /<picture><img /);
  width = "288px";
  assert.throws(() => readPosts(dir), /imageWidth/);
});

test("文章保留原图，衍生图片更小、尺寸标注准确并包含原分辨率版本", async () => {
  for (const post of readPosts()) {
    const html = read(post.path).toString();
    for (const file of post.images) {
      const name = path.join("posts", file);
      assert.ok(fs.readFileSync(path.join(root, name)).equals(fs.readFileSync(path.join(root, "dist", name))), file);
    }
    for (const [, sources, url] of html.matchAll(/<picture>((?:<source [^>]+>)+)<img [^>]*src="(\/posts\/[^"]+)"[^>]*><\/picture>/g)) {
      if (!sources.includes("/assets/images/")) continue;
      const original = read(url.replaceAll("&#39;", "'"));
      const { autoOrient } = await sharp(original).metadata();
      for (const [, set] of sources.matchAll(/srcset="([^"]+)"/g)) {
        let last = 0;
        for (const item of set.split(", ")) {
          const [src, width] = item.split(" ");
          const data = read(src);
          const meta = await sharp(data).metadata();
          assert.ok(data.length < original.length, src);
          assert.equal(width, meta.width + "w", src);
          assert.ok(meta.width > last, src);
          assert.ok(Math.abs(meta.height - autoOrient.height * meta.width / autoOrient.width) <= 1, src);
          last = meta.width;
        }
        assert.equal(last, autoOrient.width, url);
      }
    }
  }
});
