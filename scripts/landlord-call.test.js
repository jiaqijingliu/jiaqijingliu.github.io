const { test } = require("node:test");
const assert = require("node:assert/strict");
const { callFor } = require("../theme/games/landlord-call.js");
const { classify } = require("../theme/games/landlord-rules.js");

test("三家都能报叫分、单牌、对子和特殊牌型，跟牌时才说大你", () => {
  for (let seat = 0; seat < 3; seat++) {
    const previous = { seat, phase: "play", last: null };
    const game = { moves: [2, 2, 2] };
    assert.equal(callFor({ seat, phase: "bid", base: 0 }, { base: 2 }).line, "b2");
    assert.equal(callFor({ seat, phase: "bid", base: 2 }, { base: 2 }).line, "b0");
    for (const [cards, line] of [
      [[40], "s13"], [[40, 43], "p13"], [[0, 1, 2, 3], "bomb"], [[52, 53], "rocket"],
      [[0, 1, 2, 4, 5, 6], "plane"], [[0, 1, 2, 4, 5, 6, 8, 12], "plane"],
      [[0, 1, 2, 4, 5, 6, 8, 9, 12, 13], "plane"],
    ]) {
      game.last = { play: classify(cards) };
      const call = callFor(previous, game);
      assert.equal(call.seat, seat);
      assert.equal(call.line, line);
      if (line === "p13") assert.equal(call.text, "对K");
    }
    previous.last = { play: classify([4]) };
    game.last = { play: classify([8]) };
    assert.equal(callFor(previous, game).text, "大你");
  }
});

test("有牌不出与无牌可跟分开报，第二家过牌清空桌面后仍能判断", () => {
  const last = { play: classify([40, 41]) };
  const previous = { seat: 1, phase: "play", last };
  const game = { last, hands: [[], [0, 4], []], moves: [1, 2, 3] };
  assert.equal(callFor(previous, game).text, "要不起");
  game.hands[1] = [44, 45];
  assert.equal(callFor(previous, game).text, "过");
  game.last = null;
  game.moves[1]++;
  assert.equal(callFor(previous, game).text, "不出");
});

test("过牌、跟牌支持多种口语轮换，且剩一两张时附带报单报双提醒", () => {
  const last = { play: classify([40, 41]) };
  const previous = { seat: 2, phase: "play", last };
  const voluntary = new Set();
  const forced = new Set();
  for (let p = 0; p < 8; p++) {
    voluntary.add(callFor(previous, { last, hands: [[], [], [44, 45]], moves: [0, 0, 0], played: Array(p) }).text);
    forced.add(callFor(previous, { last, hands: [[], [], [0, 4]], moves: [0, 0, 0], played: Array(p) }).text);
  }
  for (const text of ["不要", "Pass", "过", "不出"]) assert(voluntary.has(text), "缺少主动过牌读法 " + text);
  for (const text of ["要不起", "管不上", "不要", "Pass"]) assert(forced.has(text), "缺少管不上读法 " + text);

  const followPrev = { seat: 0, phase: "play", last: { play: classify([4]) } };
  const follows = new Set();
  for (let p = 0; p < 6; p++) {
    follows.add(callFor(followPrev, {
      phase: "play",
      last: { play: classify([8]) },
      hands: [[12, 16, 20], [], []],
      moves: [2, 0, 0],
      played: Array(p),
    }).text);
  }
  for (const text of ["管上", "大你", "压死"]) assert(follows.has(text), "缺少跟牌读法 " + text);

  const w1 = callFor({ seat: 1, phase: "play", last: null }, {
    phase: "play", last: { play: classify([40]) }, hands: [[], [44], []], moves: [0, 3, 0], played: [40],
  });
  assert.equal(w1.warn, "warn1");
  const w2 = callFor({ seat: 1, phase: "play", last: null }, {
    phase: "play", last: { play: classify([40]) }, hands: [[], [44, 45], []], moves: [0, 3, 0], played: [40],
  });
  assert.equal(w2.warn, "warn2");
});
