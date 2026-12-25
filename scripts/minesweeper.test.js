const test = require("node:test");
const assert = require("node:assert/strict");
const { createField } = require("../theme/games/minesweeper.js");

function field(size = 9, mines = 10) {
  let seed = 246;
  return createField(size, mines, () => ((seed = seed * 16807 % 2147483647) / 2147483647));
}

test("扫雷所有难度的首点与相邻格安全，边角不跨行，空白区自动展开", () => {
  for (const [size, mines] of [[9, 10], [12, 24], [16, 48]]) {
    for (const first of [0, size - 1, size * size - 1, Math.floor(size / 2) * (size + 1)]) {
      const game = field(size, mines);
      const { cells } = game;
      game.reveal(first);
      assert.deepEqual(cells[0].nearby, [1, size, size + 1]);
      assert.equal(cells.filter(c => c.mine).length, mines);
      assert.equal(cells[first].count, 0);
      assert.ok(cells[first].open);
      assert.equal(game.opened, cells.filter(c => c.open).length);
      for (const c of cells) {
        assert.equal(c.count, c.nearby.filter(n => cells[n].mine).length);
        if (c.open) assert.ok(!c.mine);
        if (c.open && !c.count) assert.ok(c.nearby.every(n => cells[n].open));
      }
    }
  }
});

test("插旗不启动计时或布雷，开空不翻旗，旗数有上限", () => {
  const game = field();
  for (let i = 0; i < 11; i++) game.flag(i);
  assert.equal(game.flags, 10);
  game.reveal(0);
  assert.equal(game.state, "ready");
  assert.ok(game.cells.every(c => !c.mine));
  game.reveal(10);
  assert.ok(!game.cells[0].open && game.cells[0].flagged);
  game.flag(0);
  assert.equal(game.flags, 9);
  game.reveal(0);
  assert.ok(game.cells[0].open);
});

test("点数字快速展开前须插够旗，标错位置仍会触雷，结束后棋盘锁定", () => {
  for (const correct of [true, false]) {
    const game = field();
    game.reveal(40);
    const { cells } = game;
    const i = cells.findIndex(c => c.open && c.count && c.nearby.some(n => !cells[n].open && !cells[n].mine));
    assert.ok(i >= 0);
    const nearby = cells[i].nearby;
    const mines = nearby.filter(n => cells[n].mine);
    const safe = nearby.find(n => !cells[n].mine && !cells[n].open);
    game.reveal(i);
    assert.ok(!cells[safe].open);
    for (const n of mines.slice(1)) game.flag(n);
    game.flag(correct ? mines[0] : safe);
    game.reveal(i);
    if (correct) {
      assert.ok(cells[safe].open);
      assert.equal(game.hit, -1);
    } else {
      assert.equal(game.state, "lost");
      assert.equal(game.hit, mines[0]);
      const snapshot = JSON.stringify(game);
      game.reveal(0);
      game.flag(safe);
      assert.equal(JSON.stringify(game), snapshot);
    }
  }
});

test("翻开全部安全格即胜利，不必预先插满旗", () => {
  const game = field();
  game.reveal(40);
  game.cells.forEach((cell, i) => {
    if (!cell.mine && !cell.open) game.reveal(i);
  });
  assert.equal(game.state, "won");
  assert.equal(game.opened, 71);
  assert.equal(game.flags, game.mines);
  assert.ok(game.cells.every(cell => cell.mine === cell.flagged));
});
