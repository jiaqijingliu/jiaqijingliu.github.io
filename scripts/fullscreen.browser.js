const assert = require("node:assert/strict");

async function checkSite(page, origin) {
  await page.goto(origin + "/");
  await page.locator("#theme-toggle-btn").click();
  await page.locator("#theme-panel").waitFor();
  const button = page.locator("#site-fullscreen");
  const supported = await page.evaluate(() =>
    !!(document.fullscreenEnabled && document.documentElement.requestFullscreen));
  assert.equal(await button.isVisible(), supported);
  if (!supported) return;
  await button.click();
  await page.waitForFunction(() =>
    document.fullscreenElement || document.querySelector("#site-fullscreen-note")?.getClientRects().length);
  if (await page.evaluate(() => !!document.fullscreenElement)) {
    assert(await page.evaluate(() => document.fullscreenElement === document.documentElement));
    await button.filter({ hasText: "退出全屏" }).click();
    await page.waitForFunction(() => !document.fullscreenElement);
  }
  await button.filter({ hasText: "进入全屏" }).waitFor();
}

async function checkTable(page, origin, mobile) {
  await page.goto(origin + "/game/landlord/");
  const root = page.locator("#game-landlord[data-mounted]");
  const toggle = root.locator('button[data-action="fullscreen"]');
  const press = button => mobile ? button.tap() : button.click();
  const cards = root.locator("[data-hand] [data-card]");
  const hand = () => cards.evaluateAll(nodes => nodes.map(card => [card.dataset.card, card.getAttribute("aria-pressed")]));
  await press(root.locator('[data-action="sound"]'));
  await press(root.locator('[data-action="voice"]'));
  await press(root.locator('[data-bid="3"]'));
  await press(cards.first());
  const selected = await hand();
  assert.equal(selected.length, 20);
  assert.equal(selected[0][1], "true");

  const canRequest = await root.evaluate(game => {
    document.addEventListener("fullscreenerror", () => { window.tableFullscreenDenied = true; });
    return !!(document.fullscreenEnabled && game.requestFullscreen);
  });
  for (const exitByButton of [true, false]) {
    if (mobile && !exitByButton) await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => { window.tableFullscreenDenied = false; });
    await press(toggle);
    await page.locator("#game-landlord[data-expanded]").waitFor();
    if (!mobile && canRequest) {
      await page.waitForFunction(() => document.fullscreenElement || window.tableFullscreenDenied);
    }
    const native = await page.evaluate(() => !!document.fullscreenElement);
    if (mobile) {
      assert(!native);
      assert(await root.evaluate(game => {
        const rect = game.getBoundingClientRect();
        return Math.abs(rect.left) <= 1 && Math.abs(rect.top) <= 1 &&
          Math.abs(rect.width - innerWidth) <= 1 && Math.abs(rect.height - innerHeight) <= 1;
      }), "浏览器拒绝全屏后，牌桌仍应占满视口");
      assert.equal(await root.locator("[data-hand] .dd-row").count(), exitByButton ? 2 : 1);
    }
    if (native) assert(await root.evaluate(game => document.fullscreenElement === game));
    assert.equal(await toggle.getAttribute("aria-label"), "退出全屏");
    assert.deepEqual(await hand(), selected);
    assert(await cards.evaluateAll(nodes => nodes.every(card => {
      const rect = card.getBoundingClientRect();
      return rect.width > 0 && rect.left >= -1 && rect.right <= innerWidth + 1 &&
        rect.bottom <= innerHeight + 1;
    })), "全屏后手牌应在视口范围内且不被裁切");
    assert(await root.evaluate(game => game.scrollHeight <= innerHeight + 1), "全屏牌桌不应出现纵向溢出滚动条");

    if (exitByButton) await press(toggle);
    else if (native) await page.evaluate(() => document.exitFullscreen());
    else await page.keyboard.press("Escape");
    await page.locator("#game-landlord:not([data-expanded])").waitFor();
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.equal(await toggle.getAttribute("aria-label"), "全屏");
    assert.deepEqual(await hand(), selected);
    assert(await root.locator('[data-action="play"]').isEnabled());
  }
}

async function checkFullscreen(open, origin) {
  const desktop = await open();
  try {
    await checkSite(desktop, origin);
    await checkTable(desktop, origin, false);
  } finally {
    await desktop.close();
  }
  const mobile = await open(390, 844);
  try {
    // 复现浏览器公开了 API，但不允许网页进入原生全屏的情况。
    await mobile.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
    });
    await checkSite(mobile, origin);
    await checkTable(mobile, origin, true);
  } finally {
    await mobile.close();
  }
}

// 仅检查滚动条无法发现牌桌中央的文字被上下两排控件盖住。
async function checkCardLayout(root) {
  const layout = await root.evaluate(async game => {
    await document.fonts.ready;
    const center = game.querySelector("[data-caption]").parentElement;
    const top = center.previousElementSibling.getBoundingClientRect().bottom;
    const bottom = center.nextElementSibling.getBoundingClientRect().top;
    const content = [...center.children].filter(el => el.getClientRects().length);
    return {
      fits: game.scrollWidth <= innerWidth + 1 && game.scrollHeight <= innerHeight + 1,
      clear: content.every(el => {
        const rect = el.getBoundingClientRect();
        return rect.top >= top - 1 && rect.bottom <= bottom + 1;
      }),
      hand: game.querySelector("[data-hand]").getBoundingClientRect().bottom <= innerHeight + 1,
    };
  });
  assert(layout.fits && layout.hand, "全屏后手牌和控件应完整显示");
  assert(layout.clear, "牌桌提示与桌面牌不应遮住状态栏或操作按钮");
}

module.exports = { checkFullscreen, checkCardLayout };
