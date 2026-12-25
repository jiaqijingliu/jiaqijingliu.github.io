const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const server = require("./serve").createServer();
const { readPosts } = require("./posts");
const { site, projects, games } = require("../site.config");
const { checkReading } = require("./reading.browser");
const { checkBoards } = require("./boards.browser");
const { checkLandlord } = require("./landlord.browser");
const { checkLandlordEffects } = require("./landlord-effects.browser");
const { checkFriends } = require("./friends.browser");
const { checkHearts } = require("./hearts.browser");
const { checkFullscreen } = require("./fullscreen.browser");
const posts = readPosts();

// 用响应正文的实际字节数检查首屏，避免把网络时延或测试机性能计入预算。
async function checkHome(page, limit) {
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".home-banner img").evaluate(image => image.decode());
  const entries = await page.evaluate(() => [
    ...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource"),
  ].map(entry => ({ url: new URL(entry.name).pathname, bytes: entry.encodedBodySize })));
  const total = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  const fonts = entries.filter(entry => entry.url.endsWith(".woff2"));
  console.log("首页", page.viewportSize().width, total, "B", fonts.length, "个字库");
  assert.equal(fonts.length, 3, JSON.stringify(fonts));
  assert(total > 0 && total <= limit, JSON.stringify(entries));
  assert(!entries.some(({ url }) => /player[.-]|runtime-dom|lightbox|search\.json|particles[.-]|stars[.-]/.test(url)));
}

async function checkSettings(page) {
  const button = page.locator("#theme-toggle-btn");
  const appearance = () => button.evaluate(el => {
    const { backgroundColor, color, borderColor } = getComputedStyle(el);
    return { backgroundColor, color, borderColor };
  });
  const original = await appearance();
  assert.match(original.backgroundColor, /^rgba\(.+, 0\./);
  const box = await button.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 4, y + 2);
  await page.mouse.up();
  await page.locator("#theme-panel").waitFor();
  assert.deepEqual(await appearance(), original);
  assert.deepEqual(await button.boundingBox(), box);
  assert.equal(await page.evaluate(() => localStorage.getItem("toggle-y")), null);
  await button.click();
  assert.deepEqual(await appearance(), original);

  // 真正拖动后也保留封面样式，刷新后读取保存的停靠位置。
  await page.mouse.down();
  await page.mouse.move(80, 300);
  assert.deepEqual(await appearance(), original);
  await page.mouse.up();
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("data-dock"), "left");
  await button.click();
  await page.locator("#theme-panel").waitFor();
  assert.deepEqual(await appearance(), original);

  // 已停靠的按钮在首页下方、其他栏目、文章页和亮暗切换时都不能退回纯色底。
  await page.keyboard.press("Escape");
  await page.locator(".home-down").click();
  await page.waitForFunction(() => !document.body.classList.contains("at-cover"));
  const inner = await appearance();
  assert.match(inner.backgroundColor, /^rgba\(.+, 0\./);
  for (const route of ["projects", "game", "about", "blog"]) {
    await page.locator(`#nav [data-route="${route}"]`).click();
    await page.locator(`#view[data-route="${route}"]:not([aria-busy])`).waitFor();
    assert.deepEqual(await appearance(), inner);
  }
  await page.locator(".blog-row__title a").first().click();
  await page.locator(".post__content").waitFor();
  await page.reload();
  await button.click();
  await page.locator("#theme-panel").waitFor();
  assert.deepEqual(await appearance(), inner);
  await page.locator("#dark-toggle").click();
  assert.match((await appearance()).backgroundColor, /^rgba\(.+, 0\./);
  await page.locator("#dark-toggle").click();
  await page.locator("#theme-color-picker").evaluate(input => {
    input.value = "#101011";
    input.dispatchEvent(new Event("input"));
  });
  assert.deepEqual(await appearance(), inner);
  assert.equal(await page.evaluate(() => localStorage.getItem("theme-color")), "#101011");
  assert.notEqual(await page.evaluate(() => document.documentElement.style.getPropertyValue("--primary")), "#101011");

  const left = await button.boundingBox();
  await page.mouse.move(left.x + left.width / 2, left.y + left.height / 2);
  await page.mouse.down();
  await page.mouse.move(page.viewportSize().width - 60, 260);
  assert.deepEqual(await appearance(), inner);
  await page.mouse.up();
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("data-dock"), "right");
  await button.click();
  await page.locator("#theme-panel").waitFor();
  assert.deepEqual(await appearance(), inner);
}

const bad = [],
  exceptions = [];
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://127.0.0.1:" + server.address().port;
  const b = await chromium.launch({
    channel: process.platform === "win32" ? "msedge" : undefined,
    headless: true,
    chromiumSandbox: !process.env.CI,
  });
  try {
    async function open(width = 1366, height = 800, options = {}) {
      const p = await b.newPage({
        viewport: { width, height },
        reducedMotion: "reduce",
        isMobile: width <= 700,
        hasTouch: width <= 700,
        ...options,
      });
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => {
        exceptions.push(e.message);
        console.log("pageerror", p.url(), e.message);
      });
      p.on("response", (r) => {
        if (r.status() >= 400 && !r.url().includes("missing-xyz")) bad.push([r.status(), r.url()]);
      });
      await p.route("**/*", async (r) => {
        const u = r.request().url();
        if (u.startsWith(origin + "/")) return r.continue();
        if (site.music.endpoints.some(endpoint => u.startsWith(endpoint)))
          return r.fulfill({
            json: [{ title: "Test music", author: "Local", url: origin + "/audio-test.wav" }],
          });
        return r.abort();
      });
      await p.route("**/audio-test.wav", (r) => {
        // 本地全静音的 WAV 测试夹具。所有外部请求均在页面内拦截。
        const buff = Buffer.alloc(44 + 8000 * 20);
        buff.write("RIFF");
        buff.writeUInt32LE(buff.length - 8, 4);
        buff.write("WAVEfmt ", 8);
        buff.writeUInt32LE(16, 16);
        buff.writeUInt16LE(1, 20);
        buff.writeUInt16LE(1, 22);
        buff.writeUInt32LE(8000, 24);
        buff.writeUInt32LE(8000, 28);
        buff.writeUInt16LE(1, 32);
        buff.writeUInt16LE(8, 34);
        buff.write("data", 36);
        buff.writeUInt32LE(buff.length - 44, 40);
        buff.fill(128, 44);
        return r.fulfill({ body: buff, contentType: "audio/wav" });
      });
      return p;
    }
    const p = await open();
    let req = [];
    p.on("request", (r) => req.push(r.url().replace(origin, "")));
    await p.goto(origin + "/");
    await checkHome(p, 260000);
    assert(
      !req.some((t) =>
        /lxgw|game-|stars[.-]|particles[.-]|partials|minesweeper|landlord|friends|hearts|gomoku|player[.-]|runtime-dom|lightbox|search.json|api.qijieya/.test(
          t,
        ),
      ),
    );
    const click = async (selector, loc, route) => {
      await p.locator(selector).first().click();
      await p.waitForURL(origin + loc);
      if (route) await p.waitForSelector('main[data-route="' + route + '"]:not([aria-busy])');
    };
    await p.evaluate(() => {
      window._audio = document.querySelector("audio");
    });
    await p.locator(".music-bar__play").click();
    await p.waitForFunction(() => window._audio.currentTime > 0);
    await p.keyboard.press("Escape");
    await p.waitForSelector(".music-panel", { state: "hidden" });
    assert(req.some(url => /\/player\..+\.js$/.test(url)), "播放时加载面板");
    await click(".home-down", "/#notes-item", "home");
    assert(await p.evaluate(() => scrollY > 300));
    await click(".note-card__title a", posts[0].path, "post");
    assert.equal(
      await p.locator("link[rel=canonical]").getAttribute("href"),
      site.url + posts[0].path,
    );
    assert.equal(await p.locator("head title").count(), 1);
    assert.equal(await p.locator("#nav [aria-current]").innerText(), "博客");
    assert(
      await p.evaluate(() => window._audio === document.querySelector("audio") && !window._audio.paused),
    );
    await p.goBack();
    await p.waitForSelector(".home-banner");
    await p.waitForFunction(() => scrollY > 300);
    await p.locator(".tag-cloud__item").filter({ hasText: "JavaScript" }).first().click();
    await p.waitForSelector(".blog-list");
    assert.equal(await p.locator("#blog-tag").inputValue(), "JavaScript");
    assert.equal(
      await p.locator(".blog-row:visible").count(),
      posts.filter((post) => post.tags.includes("JavaScript")).length,
    );
    const n = req.length;
    await click("#nav [data-route=blog]", "/blog/", "blog");
    assert.equal(await p.locator(".blog-row:visible").count(), posts.length);
    assert(!req.slice(n).some((t) => t === "/blog/"));
    const chip = p.locator(".blog-cat-chip").nth(1);
    await chip.click();
    const selected = await chip.getAttribute("data-category");
    assert.equal(
      await p.locator(".blog-row:visible").count(),
      posts.filter((post) => post.category === selected).length,
    );
    await p.fill(".blog-search__input", "not-a-post");
    await p.locator(".blog-no-match").waitFor();
    await p.locator(".blog-filter__reset").click();
    await p.selectOption("#blog-archive", "range");
    await p.fill("#blog-date-from", "2026-09-01");
    assert.equal(
      await p.locator(".blog-row:visible").count(),
      posts.filter((post) => post.date >= "2026-09-01").length,
    );
    await p.reload();
    assert.equal(
      await p.locator(".blog-row:visible").count(),
      posts.filter((post) => post.date >= "2026-09-01").length,
    );
    await p.locator(".blog-filter__reset").click();
    await click('[href="/blog/audio-basics-eq.html"]', "/blog/audio-basics-eq.html", "post");
    await p.locator(".post-toc a").nth(4).click();
    assert(await p.evaluate(() => scrollY > 300));
    await click("#nav [data-route=projects]", "/projects/", "projects");
    const projectChip = p.locator(".proj-filter__chip").last();
    await projectChip.click();
    const category = await projectChip.getAttribute("data-filter");
    assert.equal(
      await p.locator(".proj-card:visible").count(),
      projects.filter(item => item.category === category).length,
    );
    await click("#nav [data-route=game]", "/game/", "game");
    await p.waitForSelector("link[data-game-style]", { state: "attached" });
    assert.equal(await p.locator(".game-grid").evaluate((el) => getComputedStyle(el).display), "grid");
    assert.equal(await p.locator("[data-game-script]").count(), 0);
    assert.equal(await p.locator(".game-card").count(), games.length);
    for (const { id } of [...games, games[0]]) {
      await click('.game-card[href="/game/' + id + '/"]', "/game/" + id + "/", "game");
      await p.waitForSelector("#game-" + id + "[data-mounted]");
      if (id === "minesweeper") {
        // 保留原节点的引用，验证切页后旧棋盘已停止响应。
        const old = await p.locator(".ms-cell").first().elementHandle();
        await click(".arcade-back", "/game/", "game");
        assert.equal(await old.evaluate(cell => { cell.click(); return cell.dataset.state; }), "closed");
        await old.dispose();
      } else await click(".arcade-back", "/game/", "game");
    }
    assert.equal(await p.locator("[data-game-script]").count(), games.length);
    await click("#nav [data-route=about]", "/about/", "about");
    await click(".about-license a", "/copyright.html", "copyright");
    await click(".footer__brand", "/", "home");
    await p.locator(".home-action").first().focus();
    await p.keyboard.press("Enter");
    await p.waitForSelector(".blog-list");
    assert.equal(await p.evaluate(() => document.activeElement.tagName), "H1");
    console.log("navigation, playback, anchors, filters, history, games, keyboard OK");
    for (const [old, selector, newPath] of [
      ["#/blog/JavaScript", ".blog-row", "/blog/?q=JavaScript"],
      ["#/post/tofu-types", ".post", "/blog/tofu-types.html"],
      ["#/game/minesweeper", ".ms-cell", "/game/minesweeper/"],
      ["#/game/retired", ".game-grid", "/game/"],
      ["#/about", "#me", "/about/"],
      ["#/copyright", ".post", "/copyright.html"],
      ["#/home/notes", ".home-banner", "/#notes-item"],
      ["#/post/missing-xyz", "main[data-route=error]", "/blog/missing-xyz.html"],
    ]) {
      await p.goto(origin + "/" + old);
      await p.waitForURL(origin + newPath);
      await p.waitForSelector(selector);
    }
    console.log("legacy addresses, missing post OK");
    await p.close();
    const settings = await open();
    await settings.goto(origin + "/");
    await checkSettings(settings);
    console.log("settings in both themes, on both sides and across routes OK");
    await settings.close();
    const m = await open(390, 844, { deviceScaleFactor: 2 });
    await m.goto(origin + "/");
    await checkHome(m, 205000);
    await m.locator(".music-bar__play").tap();
    await m.waitForFunction(() => document.querySelector("audio").currentTime > 0);
    await m.keyboard.press("Escape");
    await m.locator(".nav-toggle-label").click();
    await m.keyboard.press("Escape");
    assert(!(await m.locator("#nav-toggle").isChecked()));
    await m.locator(".nav-toggle-label").click();
    await m.locator("#nav [data-route=home]").click();
    assert(!(await m.locator("#nav-toggle").isChecked()));
    await m.locator("#theme-toggle-btn").click();
    await m.locator("#dark-toggle").click();
    assert.equal(await m.locator("html").getAttribute("data-theme"), "light");
    await m.locator("#bg-opts [data-key=stars]").click();
    assert.equal(await m.locator("html").getAttribute("data-theme"), "dark");
    assert(await m.locator("#dark-toggle").isDisabled());
    await m.keyboard.press("Escape");
    await m.locator(".home-action").first().click();
    await m.waitForSelector(".blog-list");
    await m.waitForFunction(() => document.querySelector(".star-field").width >= 390);
    await m.locator("#theme-toggle-btn").click();
    await m.waitForSelector("#theme-panel");
    assert(
      await m.evaluate(
        () =>
          document.querySelector("#theme-panel").getBoundingClientRect().top >
          document.querySelector("#theme-toggle-btn").getBoundingClientRect().bottom,
      ),
    );
    await m.keyboard.press("Escape");
    await m.waitForSelector("#theme-panel", { state: "hidden" });
    await m.locator(".music-bar__open").click();
    await m.waitForSelector(".music-panel");
    await m.keyboard.press("Escape");
    await m.waitForSelector(".music-panel", { state: "hidden" });
    await m.close();
    await checkReading(open, origin);
    console.log("reading, search, gallery, restore OK");
    const weak = await open(390, 844);
    await weak.route("**/player.*.js", route => route.abort(), { times: 1 });
    await weak.goto(origin + "/");
    await weak.locator(".music-bar__open").tap();
    await weak.getByText("播放器加载失败，点这里重试").tap();
    await weak.getByText("Test music", { exact: true }).first().waitFor();
    await weak.route("**/search.json", route => route.abort(), { times: 1 });
    await weak.goto(origin + "/blog/");
    await weak.fill(".blog-search__input", "JavaScript");
    await weak.getByText("正文搜索暂不可用", { exact: false }).waitFor();
    assert((await weak.locator(".blog-row:visible").count()) > 0);
    await weak.fill(".blog-search__input", "北方豆腐");
    await weak.locator(".blog-row__excerpt mark").waitFor();
    await weak.close();
    console.log("weak network player and search retry OK");
    const offline = await open(390, 844);
    await offline.goto(origin + "/blog/tofu-types.html");
    assert.equal(
      await offline.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
      0,
    );
    const save = offline.locator(".post-offline button");
    await save.click();
    await offline.getByText("移除离线副本").waitFor({ timeout: 15000 });
    await offline.waitForFunction(() => !!navigator.serviceWorker.controller);
    await offline.context().setOffline(true);
    await offline.reload();
    await offline.locator(".post__content").waitFor();
    await offline.waitForFunction(() => document.querySelector(".post-figure img").naturalWidth > 0);
    assert(
      await offline.evaluate(async () => {
        await document.fonts.ready;
        return Array.from(document.fonts).some((f) => f.family.includes("WenKai") && f.status === "loaded");
      }),
    );
    await offline.getByText("移除离线副本").click();
    await offline.getByText("保存到本机").waitFor();
    assert(
      !(await offline.evaluate(async () =>
        (await caches.keys()).some((k) => k.startsWith("stayin-reading-v1:")),
      )),
    );
    await offline.close();
    console.log("explicit offline save, reload, remove OK");
    const plain = await open(1024, 780, { javaScriptEnabled: false });
    for (const route of ["/", "/projects/", "/blog/", "/blog/tofu-types.html", "/game/", "/about/"]) {
      await plain.goto(origin + route);
      assert.equal(await plain.locator("main h1:visible").count(), 1);
    }
    await plain.close();
    const privacy = await open();
    await privacy.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw Error("no access");
        },
      }),
    );
    await privacy.goto(origin + "/");
    await privacy.locator("#theme-toggle-btn").click();
    await privacy.waitForSelector("#theme-panel");
    await privacy.close();
    console.log("mobile menu, settings, no JS, storage denied OK");
    await checkFullscreen(open, origin);
    console.log("网站与斗地主全屏检查通过");
    await checkBoards(open, origin);
    await checkLandlord(open, origin);
    await checkLandlordEffects(open, origin);
    await checkFriends(open, origin);
    await checkHearts(open, origin);
    console.log("扫雷、五子棋、斗地主、找朋友、红心大战交互检查通过");
    const routes = [
      "/",
      "/blog/",
      "/projects/",
      "/about/",
      "/game/",
      ...games.map(({ id }) => "/game/" + id + "/"),
      "/blog/audio-basics-eq.html",
      "/blog/tofu-types.html",
      "/blog/js-date-utc-trap.html",
      "/copyright.html",
      "/404.html",
    ];
    for (const [w, h, size] of [
      [320, 640, 20],
      [390, 844, 16],
      [768, 980, 20],
      [1366, 768, 16],
    ]) {
      const q = await open(w, h);
      await q.addInitScript((size) => localStorage.setItem("font-size", size), String(size));
      for (const route of routes) {
        await q.goto(origin + route);
        await q.evaluate(() => document.fonts.ready);
        const issues = await q.evaluate(() => {
          const rect = (s) => document.querySelector(s).getBoundingClientRect();
          if (innerWidth <= 768 && !document.body.classList.contains("at-cover")) {
            const names = [".nav-brand", ".music-bar", "#theme-toggle-btn", ".nav-toggle-label"];
            const boxes = names.map(rect);
            if (boxes.some((b, i) => i && boxes[i - 1].right > b.left + 1)) return ["header overlap", boxes];
          }
          let sw = document.documentElement.scrollWidth;
          return sw > window.innerWidth + 1
            ? [
                sw,
                Array.from(document.querySelectorAll("main *"))
                  .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
                  .slice(0, 5)
                  .map((el) => el.tagName + "." + el.className),
              ]
            : null;
        });
        if (issues) bad.push([route, w, size, issues]);
      }
      await q.close();
      console.log(w, "layout checks done");
    }
    console.log("issues", JSON.stringify(bad), "exceptions", JSON.stringify(exceptions));
    assert.equal(exceptions.length + bad.length, 0);
  } finally {
    await b.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
