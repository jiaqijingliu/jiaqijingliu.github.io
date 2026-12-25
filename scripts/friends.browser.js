const assert = require("node:assert/strict");
const { checkCardLayout } = require("./fullscreen.browser");

async function checkAnnouncements(open, origin) {
  const page = await open(1366, 768, { reducedMotion: "no-preference" });
  try {
    await page.addInitScript(() => {
      window.calls = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
        const result = start.call(this, when, offset, duration);
        if (this.context.state === "running") {
          window.calls.push({ offset, duration, length: this.buffer.duration });
        }
        return result;
      };
    });
    await page.goto(origin + "/game/friends/");
    const root = page.locator("#game-friends[data-mounted]");
    const action = key => root.locator('[data-action="' + key + '"]');
    await action("sound").click();
    await action("voice").click();
    await page.reload();
    assert.equal(await action("voice").getAttribute("aria-pressed"), "false");
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
      .some(entry => entry.name.includes("/assets/audio/"))), false);
    await action("voice").click();
    assert.equal(await action("sound").getAttribute("aria-pressed"), "false");
    await root.locator('[data-bid="1"]').click();
    await page.waitForFunction(() => window.calls.length > 0);
    await action("recommend").click();
    await action("confirm-call").click();
    await page.waitForFunction(() => window.calls.some(c => c.length > 30));

    // 种子 113 同时给玩家四张王、两连对和七张顺子。实际点击出牌后检查倍数和特效。
    for (const [ids, name, factor] of [
      [[52, 106], "王炸", 2], [[53, 107], "王炸", 2], [[52, 53], "王炸", 2],
      [[52, 53, 106], "三王炸", 4], [[52, 53, 106, 107], "天王炸", 4],
      [[9, 10, 68, 69], "连对", 1], [[21, 24, 82, 32, 37, 43, 98], "顺子", 1],
    ]) {
      const info = await root.evaluate((game, ids) => {
        const click = selector => game.querySelector(selector).click();
        const random = Math.random;
        let seed = 113;
        try {
          Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
          click('[data-action="restart"]');
        } finally {
          Math.random = random;
        }
        click('[data-bid="1"]');
        click('[data-action="recommend"]');
        click('[data-action="confirm-call"]');
        for (const id of ids) click('[data-card="' + id + '"]');
        window.calls = [];
        click('[data-action="play"]');
        return [
          game.querySelector("[data-self-call]").textContent,
          game.querySelector("[data-multiplier]").textContent,
          game.querySelector("[data-effect]")?.dataset.effect ?? null,
        ];
      }, ids);
      assert.deepEqual(info, [name, "×" + factor, factor > 1 ? "rocket" : null]);
      await page.waitForFunction(() => window.calls.length > 0);
      const [call] = await page.evaluate(() => window.calls);
      assert(call.length > 5 && call.offset + call.duration <= call.length);
      if (name === "三王炸" || name === "天王炸") assert(call.length < 30, "应播放专用王炸报牌录音");
    }
  } finally {
    await page.close();
  }
}

async function checkFriends(open, origin) {
  await checkAnnouncements(open, origin);
  const page = await open();
  try {
    await page.addInitScript(() => {
      const schedule = window.setTimeout;
      window.setTimeout = (run, ms, ...args) =>
        schedule(run, ms >= 700 && ms <= 2000 ? 12 : ms, ...args);
    });
    await page.goto(origin + "/game/friends/");
    const root = page.locator("#game-friends[data-mounted]");
    await root.waitFor();

    const cards = root.locator("[data-hand] [data-card]");
    const chosen = root.locator('[data-hand] [data-card][aria-pressed="true"]');
    const action = name => root.locator('[data-action="' + name + '"]');
    assert.equal(await cards.count(), 27);

    // 校验两副牌记牌器初始外部总张数为 108 - 27 = 81
    const counter = root.locator("[data-counter]");
    const counterSum = () => counter.locator(".fp-cnt-cell b")
      .evaluateAll(nodes => nodes.reduce((sum, el) => sum + Number(el.textContent), 0));
    assert.equal(await counter.locator(".fp-cnt-cell").count(), 15);
    assert.equal(await counterSum(), 81);

    await action("counter").click();
    assert.equal(await counter.isVisible(), false);
    await action("counter").click();
    assert.equal(await counter.isVisible(), true);

    await action("rules").click();
    await root.locator("dialog[open]").waitFor();
    await page.keyboard.press("Escape");
    await root.locator("dialog").waitFor({ state: "hidden" });

    // 抢庄并叫推荐朋友牌
    await root.locator('[data-bid="1"]').click();
    assert.equal(await root.getAttribute("data-phase"), "call");
    const instruction = await root.locator(".fp-status").innerText();
    await action("recommend").click();
    assert.equal(await chosen.count(), 1);
    await chosen.click();
    assert.equal(await chosen.count(), 0);
    assert(await action("confirm-call").isDisabled());
    assert.equal(await root.locator(".fp-status").innerText(), instruction);
    await action("recommend").click();
    await action("confirm-call").click();
    assert.equal(await root.getAttribute("data-phase"), "play");
    assert.notEqual(await root.locator("[data-friend-card]").innerText(), "待指定");

    // 拖拽划选 3 张牌测试
    const c0 = await cards.nth(0).boundingBox();
    const c2 = await cards.nth(2).boundingBox();
    await page.mouse.move(c0.x + 5, c0.y + 12);
    await page.mouse.down();
    await page.mouse.move(c2.x + 5, c2.y + 12);
    await page.mouse.up();
    assert.equal(await chosen.count(), 3);
    await action("clear").click();
    assert.equal(await chosen.count(), 0);

    // 完整跑完一局直到结束
    for (let n = 0; n < 90; n++) {
      await page.waitForSelector('#game-friends:is([data-phase="over"],[data-turn="0"])');
      if (await root.getAttribute("data-phase") === "over") break;
      await action("hint").click();
      if (await chosen.count()) await action("play").click();
      else await action("pass").click();
    }
    assert.equal(await root.getAttribute("data-phase"), "over");
    assert.match(await root.locator(".fp-status").innerText(), /累计/);
    await action("again").click();
    assert.equal(await cards.count(), 27);
    assert.ok(["bid", "call", "play"].includes(await root.getAttribute("data-phase")));
  } finally {
    await page.close();
  }

  // 移动端小屏触控与窗口全屏验证
  const mobile = await open(320, 640);
  try {
    await mobile.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
    });
    await mobile.goto(origin + "/game/friends/");
    const root = mobile.locator("#game-friends[data-mounted]");
    await root.waitFor();
    assert.equal(await root.locator("[data-hand] .cg-row").count(), 2);
    await root.locator('[data-action="fullscreen"]').tap();
    await mobile.locator("#game-friends[data-expanded]").waitFor();
    await root.locator('[data-bid="1"]').tap();
    await root.locator('[data-action="recommend"]').tap();
    await checkCardLayout(root);
    await root.locator('[data-action="confirm-call"]').tap();
    const card = root.locator("[data-card]").last();
    await card.tap();
    await mobile.setViewportSize({ width: 640, height: 360 });
    await root.locator("[data-hand] .cg-row:only-child").waitFor();
    assert.equal(await card.getAttribute("aria-pressed"), "true");
    await root.locator('[data-action="play"]').tap();
    await root.locator("[data-trick] .cg-card").first().waitFor();
    await checkCardLayout(root);
    await root.locator('[data-action="fullscreen"]').tap();
    await mobile.locator("#game-friends:not([data-expanded])").waitFor();
  } finally {
    await mobile.close();
  }
}

module.exports = { checkFriends };
