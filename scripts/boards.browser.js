const assert = require("node:assert/strict");

async function visit(page, origin, game) {
  await page.goto(origin + "/game/" + game + "/");
  const root = page.locator("#game-" + game + "[data-mounted]");
  await root.waitFor();
  return root;
}

async function checkMines(page, origin) {
  const root = await visit(page, origin, "minesweeper");
  const cell = i => root.locator(`.ms-cell[data-index="${i}"]`);
  const restart = root.locator("[data-restart]");
  // 仅在创建本局时传入固定随机源。首点中央时，雷在 0–9，其余格全部连通。
  const fixedBoard = () => restart.evaluate(button => {
    const saved = Math.random;
    try {
      Math.random = () => 0;
      button.click();
    } finally {
      Math.random = saved;
    }
  });
  await root.locator('[data-level="hard"]').click();
  assert.equal(await root.locator(".ms-cell").count(), 256);
  assert.equal(await root.locator("[data-remaining]").textContent(), "48");
  await root.locator('[data-level="easy"]').click();
  await fixedBoard();
  await cell(40).press("ArrowRight");
  assert(await cell(41).evaluate(el => el === document.activeElement));
  await page.keyboard.press("f");
  assert.equal(await cell(41).getAttribute("data-state"), "flagged");
  await cell(41).click({ button: "right" });
  assert.equal(await cell(41).getAttribute("data-state"), "closed");
  await cell(41).click({ button: "right" });
  assert.equal(await root.locator("[data-remaining]").textContent(), "9");
  await cell(40).click();
  assert.equal(await root.getAttribute("data-state"), "playing");
  assert.equal(await root.locator('.ms-cell[data-state="open"]').count(), 70);
  await cell(0).click();
  assert.equal(await root.getAttribute("data-state"), "lost");
  assert.equal(await cell(0).getAttribute("data-state"), "hit");
  assert.equal(await cell(41).getAttribute("data-state"), "wrong");

  await fixedBoard();
  await cell(40).press("Enter");
  assert.equal(await root.getAttribute("data-state"), "won");
  assert.equal(await root.locator('.ms-cell[data-state="flagged"]').count(), 10);
  const record = await root.locator("[data-best]").textContent();
  assert.match(record, /^\d+:\d\d$/);
  await restart.click();
  assert.equal(await root.getAttribute("data-state"), "ready");
  assert.equal(await root.locator('.ms-cell[data-state="closed"]').count(), 81);
  assert.equal(await root.locator("[data-best]").textContent(), record);
}

async function checkGomoku(page, origin) {
  const root = await visit(page, origin, "gomoku");
  const cell = i => root.locator(`[data-cell="${i}"]`);
  const stones = root.locator("[data-stone]");
  const undo = root.locator('[data-action="undo"]');
  assert.equal(await root.locator("[data-cell]").count(), 225);
  await root.locator('[data-mode="local"]').click();
  assert(await root.locator(".gomoku-ai").isHidden());
  await cell(111).press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.equal(await cell(112).getAttribute("data-stone"), "1");
  // 黑棋从 H8 到 L8，白棋隔一行落子。
  for (const i of [142, 113, 143, 114, 144, 115, 145, 116]) await cell(i).click();
  assert.equal(await root.getAttribute("data-winner"), "1");
  assert.equal(await root.locator("[data-win]").count(), 5);
  assert(await root.locator(".gomoku-win").isVisible());
  await undo.click();
  assert.equal(await stones.count(), 8);
  assert.equal(await root.getAttribute("data-winner"), null);
  assert(await root.locator(".gomoku-win").isHidden());
  await root.locator('[data-action="restart"]').click();
  assert.equal(await stones.count(), 0);
  assert(await undo.isDisabled());

  await root.locator('[data-mode="ai"]').click();
  await root.locator('[data-level="hard"]').click();
  await root.locator('[data-first="computer"]').click();
  await root.locator('[data-cell="112"][data-stone="1"]').waitFor();
  assert(await undo.isDisabled());
  await cell(113).click();
  await root.locator('[data-stone="1"][data-latest]:not([data-cell="112"])').waitFor();
  assert.equal(await stones.count(), 3);
  assert.equal(await cell(113).getAttribute("data-stone"), "2");
  await undo.click();
  assert.equal(await stones.count(), 1);
  assert.equal(await cell(112).getAttribute("data-stone"), "1");
}

async function checkTouch(page, origin) {
  const mines = await visit(page, origin, "minesweeper");
  const marked = mines.locator('[data-index="41"]');
  await mines.locator('[data-mode="flag"]').tap();
  await marked.tap();
  assert.equal(await marked.getAttribute("data-state"), "flagged");
  await mines.locator('[data-mode="open"]').tap();
  await marked.tap();
  assert.equal(await mines.getAttribute("data-state"), "ready");
  // 首步周围必安全。预先给相邻格插旗，保证不会意外首步通关。
  await mines.locator('[data-index="40"]').tap();
  assert.equal(await mines.getAttribute("data-state"), "playing");
  assert.equal(await marked.getAttribute("data-state"), "flagged");

  const gomoku = await visit(page, origin, "gomoku");
  await gomoku.locator('[data-cell="112"]').tap();
  await gomoku.locator('[data-stone="2"][data-latest]').waitFor();
  assert.equal(await gomoku.locator("[data-stone]").count(), 2);
  await gomoku.locator('[data-action="undo"]').tap();
  assert.equal(await gomoku.locator("[data-stone]").count(), 0);
}

async function checkBoards(open, origin) {
  const desktop = await open();
  try {
    await checkMines(desktop, origin);
    await checkGomoku(desktop, origin);
  } finally {
    await desktop.close();
  }
  const mobile = await open(390, 844, { deviceScaleFactor: 2 });
  try {
    await checkTouch(mobile, origin);
  } finally {
    await mobile.close();
  }
}

module.exports = { checkBoards };
