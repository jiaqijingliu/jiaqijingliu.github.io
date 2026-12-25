const assert = require("node:assert/strict");

async function checkLandlord(open, origin) {
  const page = await open();
  try {
    // 加速本页的电脑思考，在可见控件上完成一整局。
    await page.addInitScript(() => {
      const schedule = window.setTimeout;
      window.setTimeout = (run, ms, ...args) => schedule(run, ms === 850 || ms === 1080 ? 15 : ms, ...args);
    });
    await page.goto(origin + "/game/landlord/");
    const root = page.locator("#game-landlord[data-mounted]");
    await root.waitFor();
    const cards = root.locator("[data-card]");
    const chosen = root.locator('[data-card][aria-pressed="true"]');
    const action = name => root.locator('[data-action="' + name + '"]');
    assert.equal(await cards.count(), 17);
    const counter = root.locator("[data-counter]");
    const counterSum = () => counter.locator(".dd-cnt-cell b")
      .evaluateAll(nodes => nodes.reduce((sum, el) => sum + Number(el.textContent), 0));
    assert.equal(await counter.locator(".dd-cnt-cell").count(), 15);
    assert.equal(await counterSum(), 37);
    await action("counter").click();
    assert.equal(await action("counter").getAttribute("aria-pressed"), "false");
    assert.equal(await counter.isVisible(), false);
    await action("counter").click();
    assert.equal(await action("counter").getAttribute("aria-pressed"), "true");
    assert.equal(await counter.isVisible(), true);
    await action("rules").click();
    await root.locator("dialog[open]").waitFor();
    await page.keyboard.press("Escape");
    await root.locator("dialog").waitFor({ state: "hidden" });
    await root.locator('[data-bid="3"]').click();
    assert.equal(await cards.count(), 20);
    assert.equal(await counterSum(), 34);
    assert.equal(await root.locator(".dd-back").count(), 0);
    assert(await action("pass").isDisabled());
    await cards.first().press("Enter");
    assert.equal(await chosen.count(), 1);
    await action("clear").click();
    const first = await cards.nth(0).boundingBox();
    const fourth = await cards.nth(3).boundingBox();
    await page.mouse.move(first.x + 5, first.y + 15);
    await page.mouse.down();
    await page.mouse.move(fourth.x + 5, fourth.y + 15);
    await page.mouse.up();
    assert.equal(await chosen.count(), 4);
    await action("clear").click();
    await cards.first().click();
    await cards.last().click();
    await action("play").click();
    assert.equal(await cards.count(), 20);
    assert.match(await root.locator(".dd-status").innerText(), /牌型/);
    for (let n = 0; n < 54; n++) {
      await page.waitForSelector('#game-landlord:is([data-phase="over"],[data-turn="0"])');
      if (await root.getAttribute("data-phase") === "over") break;
      await action("hint").click();
      if (await chosen.count()) await action("play").click();
      else await action("pass").click();
    }
    assert.equal(await root.getAttribute("data-phase"), "over");
    assert.match(await root.locator("[data-caption]").innerText(), /你[赢输]了/);
    assert.match(await root.locator(".dd-status").innerText(), /累计/);
    await action("again").click();
    assert.equal(await cards.count(), 17);
    assert.equal(await root.getAttribute("data-phase"), "bid");
  } finally {
    await page.close();
  }

  const mobile = await open(320, 640);
  try {
    await mobile.goto(origin + "/game/landlord/");
    const root = mobile.locator("#game-landlord[data-mounted]");
    await root.locator('[data-bid="3"]').tap();
    assert.equal(await root.locator("[data-hand] .dd-row").count(), 2);
    const card = root.locator("[data-card]").last();
    await card.tap();
    assert.equal(await card.getAttribute("aria-pressed"), "true");
    await card.tap();
    assert.equal(await card.getAttribute("aria-pressed"), "false");
    await root.locator('[data-action="hint"]').tap();
    await root.locator('[data-action="play"]').tap();
    await root.locator('[data-action="restart"]').tap();
    await mobile.waitForTimeout(950);
    assert.equal(await root.getAttribute("data-phase"), "bid");
    assert.equal(await root.getAttribute("data-turn"), "0");
    assert.equal(await root.locator("[data-card]").count(), 17);
  } finally {
    await mobile.close();
  }
}

module.exports = { checkLandlord };
