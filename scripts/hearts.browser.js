const assert = require("node:assert/strict");
const { checkCardLayout } = require("./fullscreen.browser");

async function checkHearts(open, origin) {
  const page = await open();
  try {
    await page.addInitScript(() => {
      const schedule = window.setTimeout;
      window.setTimeout = (run, ms, ...args) =>
        schedule(run, ms >= 500 && ms <= 1100 ? 12 : ms, ...args);
    });
    await page.goto(origin + "/game/hearts/");
    const root = page.locator("#game-hearts[data-mounted]");
    await root.waitFor();

    const cards = root.locator("[data-hand] [data-card]");
    const chosen = root.locator('[data-hand] [data-card][aria-pressed="true"]');
    const action = name => root.locator('[data-action="' + name + '"]');
    assert.equal(await cards.count(), 13);
    assert.equal(await root.getAttribute("data-phase"), "pass");

    await action("rules").click();
    await root.locator('[data-dialog="rules"][open]').waitFor();
    await page.keyboard.press("Escape");
    await root.locator('[data-dialog="rules"]').waitFor({ state: "hidden" });

    // 固定发牌，让本局按提示打完后触发全收月亮。
    await action("restart").evaluate(button => {
      const original = Math.random;
      let seed = 6;
      try {
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        button.click();
      } finally {
        Math.random = original;
      }
    });
    await action("fullscreen").click();
    await page.locator("#game-hearts[data-expanded]").waitFor();
    await checkCardLayout(root);

    // 反向划选超过三张时，保留最先划过的三张。
    const start = await cards.nth(5).boundingBox();
    const end = await cards.nth(0).boundingBox();
    await page.mouse.move(start.x + 5, start.y + 12);
    await page.mouse.down();
    await page.mouse.move(end.x + 5, end.y + 12);
    await page.mouse.up();
    assert.deepEqual(await cards.evaluateAll(nodes => nodes.flatMap((el, i) =>
      el.getAttribute("aria-pressed") === "true" ? [i] : [])), [3, 4, 5]);
    await action("clear").click();

    // 推荐传牌并确认传出
    await action("hint-pass").click();
    assert.equal(await chosen.count(), 3);
    await action("confirm-pass").click();
    assert.equal(await root.getAttribute("data-phase"), "play");
    assert.equal(await cards.count(), 13);
    assert.equal(await root.locator(".cg-badge").count(), 3);

    // 完成整局 13 墩，并中途校验「上一墩」回看弹窗
    let checkedLastTrick = false;
    let changedHint = false;
    for (let step = 0; step < 20; step++) {
      await page.waitForSelector('#game-hearts:is([data-phase="handOver"],[data-phase="matchOver"],[data-phase="play"][data-turn="0"])');
      const phase = await root.getAttribute("data-phase");
      if (phase === "handOver" || phase === "matchOver") break;
      if (!checkedLastTrick && !(await action("last-trick").isDisabled())) {
        await action("last-trick").click();
        await root.locator('[data-dialog="last-trick"][open]').waitFor();
        assert.equal(await root.locator(".ht-last-item").count(), 4);
        const card = await root.locator(".ht-last-item .cg-card").first().boundingBox();
        assert(card.height > card.width * 1.35, "回看弹窗中的牌应保持纵向比例");
        await page.keyboard.press("Escape");
        await root.locator('[data-dialog="last-trick"]').waitFor({ state: "hidden" });
        checkedLastTrick = true;
      }
      await action("hint-play").click();
      assert.equal(await chosen.count(), 1);
      const alternative = root.locator('[data-card]:enabled[aria-pressed="false"]').first();
      if (!changedHint && await alternative.count()) {
        await alternative.click();
        assert.doesNotMatch(await root.locator(".ht-status").innerText(), /建议打出/);
        await page.keyboard.press("h");
        changedHint = true;
      }
      await action("play").click();
    }
    assert(checkedLastTrick, "应可回看上一墩四张牌");
    assert(changedHint);
    const endPhase = await root.getAttribute("data-phase");
    assert(endPhase === "handOver" || endPhase === "matchOver");
    assert.equal(await root.locator(".ht-sb-row").count(), 4);
    assert.equal(await root.locator(".ht-sb-row.is-moon").count(), 1);
    assert.equal(await root.locator("[data-my-hand-pts]").innerText(), "本局 26 分");
    assert.deepEqual(await root.locator("[data-hand-pts]").allTextContents(), ["+26", "+26", "0"]);

    if (endPhase === "handOver") {
      await action("next-hand").click();
      assert.equal(await root.getAttribute("data-phase"), "pass");
      assert.match(await root.locator("[data-hand-label]").innerText(), /第 2 局 · 向右传牌/);
    }
  } finally {
    await page.close();
  }

  // 移动端小屏触控与全屏校验
  const mobile = await open(320, 640);
  try {
    await mobile.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
    });
    await mobile.goto(origin + "/game/hearts/");
    const root = mobile.locator("#game-hearts[data-mounted]");
    await root.waitFor();
    assert.equal(await root.locator("[data-hand] .cg-row").count(), 2);
    await root.locator('[data-action="fullscreen"]').tap();
    await mobile.locator("#game-hearts[data-expanded]").waitFor();
    await checkCardLayout(root);
    await root.locator("[data-card]").first().tap();
    await mobile.setViewportSize({ width: 640, height: 360 });
    await root.locator("[data-hand] .cg-row:only-child").waitFor();
    assert.equal(await root.locator('[data-card][aria-pressed="true"]').count(), 1);
    await checkCardLayout(root);
    await root.locator('[data-action="fullscreen"]').tap();
    await mobile.locator("#game-hearts:not([data-expanded])").waitFor();
  } finally {
    await mobile.close();
  }
}

module.exports = { checkHearts };
