const assert = require("node:assert/strict");

const tofu = "/blog/tofu-types.html";

async function checkCode(p, origin) {
  await p.goto(origin + "/blog/js-date-utc-trap.html");
  const block = p.locator(".post-code").first();
  const code = block.locator("code.hljs");
  await code.locator(".hljs-keyword").first().waitFor();
  const source = await code.textContent();
  assert.match(source, /function todayStr/);

  // 用页面内的替身验证复制内容和权限被拒两种情况，避免读写系统剪贴板。
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { async writeText(value) { window.copiedText = value; } },
    });
  });
  await block.getByRole("button").click();
  await block.getByText("已复制").waitFor();
  assert.equal(await p.evaluate(() => window.copiedText), source);
  await p.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new DOMException("拒绝访问", "NotAllowedError"); };
  });
  await block.getByRole("button").click();
  await block.getByText("请手动复制").waitFor();
  assert.equal(await p.evaluate(() => getSelection().toString().trim()), source.trim());
}

async function checkFilters(p, origin) {
  const results = p.locator(".blog-row:visible .blog-row__title a");
  const archive = p.locator("#blog-archive");
  let requests = 0;
  p.on("request", request => { if (request.url() === origin + "/search.json") requests++; });
  await p.goto(origin + "/blog/");
  assert.equal(requests, 0);
  await p.locator(".blog-search__input").fill("北方豆腐");
  await p.locator(".blog-row__excerpt mark", { hasText: "北方豆腐" }).waitFor();
  assert.deepEqual(await results.allTextContents(), ["豆制类食物分类"]);
  await p.locator('.blog-cat-chip[data-category="知识"]').click();
  await p.locator("#blog-tag").selectOption("生活常识");
  await archive.selectOption("2026-02");
  await p.locator(".blog-no-match").waitFor();
  assert.equal(await results.count(), 0);
  await archive.selectOption("2026-05");
  assert.deepEqual(Object.fromEntries(new URL(p.url()).searchParams), {
    q: "北方豆腐", category: "知识", tag: "生活常识", archive: "2026-05",
  });
  assert.equal(requests, 1);
  assert.equal(await results.getAttribute("href"), tofu);
  await results.click();
  await p.locator(".post__title", { hasText: "豆制类食物分类" }).waitFor();
}

async function checkGallery(p) {
  const links = p.locator(".post-figure a");
  const sources = await links.evaluateAll(nodes => nodes.map(node => node.href));
  const dialog = p.locator("dialog.lightbox[open]");
  const ready = src => p.waitForFunction(url => {
    const img = document.querySelector("dialog[open] .lightbox__stage img");
    return img?.src === url && img.naturalWidth > 0;
  }, src);
  await links.first().click();
  await ready(sources[0]);
  await dialog.getByRole("button", { name: "放大" }).click();
  await dialog.getByText("150%").waitFor();
  await dialog.getByRole("button", { name: "下一张" }).click();
  await ready(sources[1]);
  await dialog.getByText("100%").waitFor();
  await p.keyboard.press("ArrowLeft");
  await ready(sources[0]);
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await p.locator(".post-figure a:focus").waitFor();
}

async function checkPosition(p, origin) {
  const waitPost = path => p.waitForFunction(expected =>
    location.pathname === expected && document.querySelector('#view[data-route="post"]:not([aria-busy])') !== null, path);
  const y = await p.evaluate(async () => {
    await document.fonts.ready;
    const end = document.querySelector(".post__content").getBoundingClientRect().bottom + scrollY;
    scrollTo(0, (end - innerHeight) * 0.45);
    return scrollY;
  });
  const restored = () => p.waitForFunction(target => Math.abs(scrollY - target) < 16, y);
  await p.locator('.reading-progress[aria-valuenow="45"]').waitFor();
  await p.reload();
  await restored();

  // 直接触发上一篇链接，防止 Playwright 自动滚到页脚改变要验证的坐标。
  const previous = p.locator('.article-nav a[rel="prev"]');
  const path = await previous.getAttribute("href");
  await previous.evaluate(link => link.click());
  await waitPost(path);
  const next = p.locator('.article-nav a[rel="next"]');
  assert.equal(await next.getAttribute("href"), tofu);
  await p.goBack();
  await waitPost(tofu);
  await restored();
  await p.goForward();
  await waitPost(path);
  await next.click();
  await waitPost(tofu);
  await restored();

  await p.goto(origin + "/blog/");
  await p.goto(origin + tofu + "#h-嫩豆腐");
  await p.waitForFunction(() => {
    const top = document.getElementById("h-嫩豆腐").getBoundingClientRect().top;
    return top >= 0 && top < innerHeight / 2;
  });
}

async function checkReading(open, origin) {
  const p = await open(390, 844);
  try {
    await checkCode(p, origin);
    await checkFilters(p, origin);
    await checkGallery(p);
    await checkPosition(p, origin);
  } finally {
    await p.close();
  }
}

module.exports = { checkReading };
