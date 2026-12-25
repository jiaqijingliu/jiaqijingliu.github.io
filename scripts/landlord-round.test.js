const test = require("node:test");
const assert = require("node:assert/strict");
const { Round } = require("../theme/games/landlord-round.js");

test("发牌、叫分和流局都符合三人局规则", () => {
  const game = new Round();
  assert.deepEqual(game.hands.map(h => h.length), [17, 17, 17]);
  assert.equal(new Set([...game.hands.flat(), ...game.reserve]).size, 54);
  assert.equal(game.play([]), false);
  assert.equal(game.call(4), false);
  assert(game.call(1));
  assert.equal(game.call(1), false);
  assert(game.call(2));
  assert(game.call(0));
  assert.equal(game.turn, 1);
  assert.equal(game.landlord, 1);
  assert.equal(game.base, 2);
  assert.equal(game.phase, "play");
  assert.equal(game.hands[1].length, 20);
  assert(game.reserve.every(card => game.hands[1].includes(card)));
  assert.equal(game.call(3), false);
  const skipped = new Round();
  for (let i = 0; i < 3; i++) assert(skipped.call(0));
  assert.equal(skipped.phase, "redeal");
});

test("非法出牌不改变轮次，两家过牌后可以换牌型，炸弹与春天都翻倍", () => {
  const g = new Round();
  g.call(3);
  g.hands = [[0, 1, 2, 3, 4, 5], [6, 7], [8, 9]];
  assert.equal(g.play([]), false);
  assert.equal(g.play([6]), false);
  assert.equal(g.play([1, 1]), false);
  assert.equal(g.turn, 0);
  assert(g.play([3, 2, 0, 1]));
  assert.equal(g.multiplier, 2);
  assert.equal(g.play([6, 7]), false);
  assert(g.play([]));
  assert(g.play([]));
  assert.equal(g.last, null);
  assert(g.play([4, 5]));
  assert.equal(g.phase, "over");
  assert.equal(g.won, true);
  assert.equal(g.spring, "春天");
  assert.equal(g.score, 24);
  assert.equal(g.play([6, 7]), false);
});

test("队友先出完时玩家也获胜，反春计入得分", () => {
  const g = new Round();
  g.call(0);
  g.call(3);
  g.hands = [[0, 1], [4, 5], [52, 53]];
  assert(g.play([4]));
  assert(g.play([52, 53]));
  assert.equal(g.won, true);
  assert.equal(g.turn, 2);
  assert.equal(g.spring, "反春");
  assert.equal(g.score, 12);
});

test("电脑参与完整轮转，随机牌局能正常结算", () => {
  let seed = 17;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 36; i++) {
    const g = new Round(random);
    while (g.phase === "bid") assert(g.auto());
    if (g.phase === "redeal") continue;
    for (let turn = 0; turn < 162 && g.phase === "play"; turn++) assert(g.auto());
    assert.equal(g.phase, "over");
    assert.equal(g.hands[g.turn].length, 0);
    assert.equal(g.won, g.score > 0);
  }
});
