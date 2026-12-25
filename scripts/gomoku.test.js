const test = require("node:test");
const assert = require("node:assert/strict");
const { chooseMove, winningLine } = require("../theme/games/gomoku.js");

function setup(black = [], white = []) {
  const board = new Uint8Array(225);
  for (const i of black) board[i] = 1;
  for (const i of white) board[i] = 2;
  return board;
}

test("五子棋识别横竖斜连线与长连，行末不会绕到下一行", () => {
  for (const line of [
    [0, 1, 2, 3, 4],
    [164, 179, 194, 209, 224],
    [0, 16, 32, 48, 64, 80],
    [210, 196, 182, 168, 154],
  ]) {
    assert.deepEqual(winningLine(setup([], line), line[2]), line);
  }
  assert.deepEqual(winningLine(setup([12, 13, 14, 15, 16]), 14), []);
  assert.deepEqual(winningLine(setup([0, 1, 3, 4], [2]), 2), []);
});

test("各难度都能取胜、堵断跳四，双方同时冲四时优先落子取胜", () => {
  for (const level of ["easy", "normal", "hard"]) {
    assert.equal(chooseMove(setup(), 1, level), 112);
    const attack = [0, 1, 3, 4];
    const defense = [15, 16, 17, 18];
    assert.equal(chooseMove(setup(attack), 2, level), 2);
    assert.equal(chooseMove(setup(attack, defense), 1, level), 2);
    assert.equal(chooseMove(setup(attack, defense), 2, level), 19);
  }
});

test("高手构造活四，预演不污染棋盘，满盘没有可选点", () => {
  const board = setup([110, 111, 113], [126, 127]);
  const before = board.slice();
  assert.equal(chooseMove(board, 1, "hard"), 112);
  assert.deepEqual(board, before);
  assert.equal(chooseMove(board.fill(1), 2, "hard"), -1);
});
