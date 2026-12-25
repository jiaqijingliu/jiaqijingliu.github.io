const test = require("node:test");
const assert = require("node:assert/strict");
const { head, sitemap, feed, robots } = require("./seo");

const site = {
  name: "StayInTop", url: "https://example.org", language: "zh-CN",
  image: "/assets/pic/og-image.jpg", description: "学习笔记 & 项目",
};
const post = {
  path: "/blog/demo.html", title: 'CSS & "</script><em>"',
  summary: '含有 < 和 " 的摘要', date: "2026-01-03", updated: "2026-02-14",
  tags: ["CSS"],
};
const page = { route: "post", path: post.path, title: post.title, post };
const notFound = { route: "error", title: "页面不存在", path: "/404.html" };

test("HTML 页面和 JSON-LD 中的标题能分别安全还原", () => {
  const html = head(site, page);
  assert.equal(html.match(/<\/script>/gi).length, 1);
  assert.match(html, /<title data-seo>CSS &amp; &quot;&lt;\/script&gt;&lt;em&gt;&quot; \| StayInTop<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/example.org\/blog\/demo.html"/);
  const data = JSON.parse(html.match(/<script[^>]*>(.*?)<\/script>/)[1]);
  assert.equal(data["@type"], "BlogPosting");
  assert.equal(data.headline, post.title);
  assert.equal(data.description, post.summary);
  assert.equal(data.dateModified, post.updated);
  assert.equal(data.url, site.url + post.path);
});

test("站点地图与 404 的索引指令一致，域名和内容信号保留", () => {
  const missing = head(site, notFound);
  assert.match(missing, /name="robots" content="noindex"/);
  assert.doesNotMatch(missing, /canonical/);
  const xml = sitemap(site, [{ route: "home", path: "/" }, page, notFound]);
  assert.equal(xml.match(/<loc>/g).length, 2);
  assert.doesNotMatch(xml, /404\.html/);
  assert.match(xml, /<lastmod>2026-02-14<\/lastmod>/);
  assert.match(robots(site), /ai-train=no, search=yes, ai-input=yes/);
  assert.ok(robots(site).includes("Sitemap: https://example.org/sitemap.xml"));
});

test("RSS 文章有永久链接，按 UTC 日历日期序列化，缺失日期时省略", () => {
  const xml = feed(site, [post, { ...post, path: "/blog/other.html", date: "" }]);
  assert.match(xml, /<guid isPermaLink="true">https:\/\/example.org\/blog\/demo.html<\/guid>/);
  assert.match(xml, /<pubDate>Sat, 03 Jan 2026 00:00:00 GMT<\/pubDate>/);
  assert.equal(xml.match(/<pubDate>/g).length, 1);
  assert.match(xml, /CSS &amp; &quot;&lt;\/script&gt;/);
});
