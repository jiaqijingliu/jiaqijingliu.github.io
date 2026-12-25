const assert = require("node:assert/strict");

async function checkLandlordEffects(open, origin) {
  const page = await open(1366, 800, { reducedMotion: "no-preference" });
  try {
    // 记录真实录音的播放区间，保留浏览器原始解码和播放逻辑。
    await page.addInitScript(() => {
      window.tableSounds = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
        const result = start.call(this, when, offset, duration);
        if (this.context.state === "running") {
          window.tableSounds.push({ offset, duration, length: this.buffer.duration });
        }
        return result;
      };
    });
    await page.goto(origin + "/game/landlord/");
    const root = page.locator("#game-landlord[data-mounted]");
    const sound = root.locator('button[data-action="sound"]');
    assert.equal(await sound.getAttribute("aria-pressed"), "true");
    await sound.click();
    assert.equal(await sound.getAttribute("aria-pressed"), "false");

    const voice = root.locator('button[data-action="voice"]');
    assert.equal(await voice.getAttribute("aria-pressed"), "true");
    await voice.click();
    assert.equal(await voice.getAttribute("aria-pressed"), "false");
    const effects = "[data-effect]";
    const redeal = () => root.evaluate((game, selector) => {
      const animations = () => game.querySelector("[data-hand]").getAnimations({ subtree: true });
      const previous = new Set(animations());
      // 仅在这次洗牌时保留原牌序，玩家拿到四张 3，底牌含双王。
      const random = Math.random;
      try {
        Math.random = () => 0.999999;
        game.querySelector('[data-action="restart"]').click();
      } finally {
        Math.random = random;
      }
      return {
        dealing: animations().some(a => !previous.has(a) && !(a instanceof CSSTransition) && a.playState === "running"),
        cleared: !game.querySelector(selector),
      };
    }, effects);

    for (const reducedMotion of ["no-preference", "reduce"]) {
      if (reducedMotion === "reduce") await page.emulateMedia({ reducedMotion });
      await page.reload();
      assert.equal(await sound.getAttribute("aria-pressed"), "false");
      assert.equal(await voice.getAttribute("aria-pressed"), "false");
      const animated = reducedMotion === "no-preference";
      const freshDeal = { dealing: animated, cleared: true };
      assert.deepEqual(await redeal(), freshDeal);
      for (const [type, ids] of [
        ["bomb", [0, 1, 2, 3]], ["rocket", [52, 53]], ["plane", [0, 1, 2, 4, 5, 6, 8, 9]],
      ]) {
        await root.locator('[data-bid="3"]').click();
        for (const id of ids) await root.locator(`[data-hand] [data-card="${id}"]`).click();
        // 在出牌的同一帧检查短动画，避免电脑接牌或动画自动结束影响结果。
        const result = await root.evaluate((game, selector) => {
          game.querySelector('[data-action="play"]').click();
          return {
            multiplier: game.querySelector("[data-multiplier]").textContent,
            effect: game.querySelector(selector)?.dataset.effect ?? null,
          };
        }, effects);
        assert.deepEqual(result, { multiplier: type === "plane" ? "1" : "2", effect: animated ? type : null });
        assert.deepEqual(await redeal(), freshDeal);
      }
      assert.deepEqual(await page.evaluate(() => window.tableSounds), []);
      assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
        .filter(entry => entry.name.includes("/assets/audio/")).length), 0);
    }
    await sound.click();
    await voice.click();
    await page.waitForFunction(() => window.tableSounds.length > 0);
    await root.locator('[data-bid="3"]').click();
    await page.waitForFunction(() => window.tableSounds.some(item => item.length > 30));
    assert.equal(await root.locator("[data-self-call]").innerText(), "三分");
    for (const id of [0, 1, 2, 4, 5, 6]) await root.locator('[data-card="' + id + '"]').click();
    await root.locator('[data-action="play"]').click();
    assert.equal(await root.locator("[data-self-call]").innerText(), "飞机");
    await page.waitForFunction(() => window.tableSounds.filter(item => item.length > 30).length >= 4);
    const sounds = await page.evaluate(() => window.tableSounds);
    assert(sounds.some(item => item.length < 5 && item.duration > .7), "特殊牌型有独立音效");
    assert(sounds.every(item => item.offset + item.duration <= item.length), "播放区间在录音内");
    const voices = sounds.filter(item => item.length > 30);
    assert.equal(new Set(voices.map(item => item.offset < 28.7 ? 0 : item.offset < 56.3 ? 1 : 2)).size, 3, "三位角色使用各自音色");
  } finally {
    await page.close();
  }
}

module.exports = { checkLandlordEffects };
