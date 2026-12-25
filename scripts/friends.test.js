const test = require("node:test");
const assert = require("node:assert/strict");
const {
  baseCard, beats, classify, describeFriendChoice, estimateHand, hints, rank,
  recommendFriendCard, sameFace, shortCardName, shouldBidDealer, suggest,
} = require("../theme/games/friends-rules.js");
const { FriendsRound } = require("../theme/games/friends-round.js");

// T=10, x=小王, y=大王。支持两副牌（同点数最多 8 张，大小王各 2 张）。
function makeCards(text) {
  const used = Array(15).fill(0);
  return [...text].map(ch => {
    const i = "3456789TJQKA2xy".indexOf(ch);
    const max = i >= 13 ? 2 : 8;
    assert.ok(i >= 0 && used[i] < max, "非法测试牌 " + ch);
    const n = used[i]++;
    if (i >= 13) return (i === 13 ? 52 : 53) + n * 54;
    const deck = Math.floor(n / 4);
    const suit = n % 4;
    return deck * 54 + i * 4 + suit;
  });
}
const shape = text => classify(makeCards(text));

test("找朋友正确识别两副牌所有牌型并拒绝非法组合", () => {
  assert.ok(sameFace(47, 47 + 54));
  assert.equal(rank(47), 14);
  assert.equal(shortCardName(47), "♥A");

  for (const [text, type, key] of [
    ["x", "single", 16],
    ["xx", "rocket", 17],
    ["xy", "rocket", 17],
    ["yy", "rocket", 17],
    ["xxy", "rocket", 17],
    ["xyy", "rocket", 17],
    ["22", "pair", 15],
    ["AAA", "triple", 14],
    ["555y", "tripleSingle", 5],
    ["JJJ22", "triplePair", 11],
    ["JJJxx", "triplePair", 11],
    ["JJJyy", "triplePair", 11],
    ["3456789", "straight", 9],
    ["89TJQKA", "straight", 14],
    ["3344", "pairStraight", 4],
    ["KKAA", "pairStraight", 14],
    ["QQKKAA", "pairStraight", 14],
    ["333444", "plane", 4],
    ["33344456", "planeSingle", 4],
    ["3334445x", "planeSingle", 4],
    ["333444xy", "planeSingle", 4],
    ["33344466xx", "planePair", 4],
    ["3334446677", "planePair", 4],
    ["4444", "bomb", 4],
    ["33333", "bomb", 3],
    ["888888", "bomb", 8],
    ["22222222", "bomb", 15],
    ["xxyy", "kingBomb", 17],
  ]) {
    const res = shape(text);
    assert.equal(res?.type, type, text);
    assert.equal(res.key, key, text);
    assert.equal(res.length, text.length, text);
  }

  for (const text of [
    "34", "3456", "TJQKA", "345678", "9TJQKA2", "3355", "AA22", "AAA222", "33334", "333344",
    "JJJxy",
  ]) {
    assert.equal(shape(text), null, text);
  }
  for (const bad of [null, [], [-1], [108], [5, 5], [1.5]]) {
    assert.equal(classify(bad), null);
  }
});

test("两副牌炸弹按张数优先、同张数比点数，四王天王炸最大", () => {
  for (const [a, b, win] of [
    ["33333", "2222", true],
    ["4444", "3333", true],
    ["333333", "22222", true],
    ["xxyy", "22222222", true],
    ["22222222", "xxyy", false],
    ["yy", "xx", false],
    ["xx", "22", true],
    ["4445", "333y", true],
    ["56789TJ", "3456789", true],
    ["456789TJ", "3456789", false],
    ["4455", "3344", true],
    ["445566", "3344", false],
  ]) {
    assert.equal(beats(shape(a), shape(b)), win, a + " vs " + b);
  }
});

function estimate(text) {
  const counts = Array(18).fill(0);
  for (const id of makeCards(text)) counts[rank(id)]++;
  return estimateHand(counts);
}

test("顺子至少七张，连对至少两对，提示、电脑及手数估算采用相同下限", () => {
  assert.equal(estimate("345678").turns, 6);
  assert.equal(hints(makeCards("345678")).some(cards => classify(cards).type === "straight"), false);
  for (const [text, lower] of [["89TJQKA", "789TJQK"], ["KKAA", "QQKK"], ["4455", "3344"]]) {
    const hand = makeCards(text);
    assert.equal(estimate(text).turns, 1);
    assert.deepEqual(hints(hand, shape(lower)), [hand]);
    assert.deepEqual(suggest(hand, shape(lower)), hand);
  }
});

test("任意两王、三王和四王分别成炸，同张数互不压，提示与电脑优先保留完整王炸", () => {
  for (const [text, name] of [
    ["xx", "王炸"], ["xy", "王炸"], ["yy", "王炸"],
    ["xxy", "三王炸"], ["xyy", "三王炸"], ["xxyy", "天王炸"],
  ]) {
    const hand = makeCards(text);
    const play = classify(hand);
    assert.equal(play.name, name);
    assert.equal(estimate(text).turns, 1);
    assert.ok(beats(play, shape("22222222")));
    assert.equal(beats(shape("22222222"), play), false);
    for (const other of ["xx", "xy", "yy", "xxy", "xyy", "xxyy"]) {
      assert.equal(beats(play, shape(other)), text.length > other.length, text + " vs " + other);
    }
    assert.deepEqual(hints(hand, shape("22222222"))[0], hand);
    assert.deepEqual(suggest(hand, shape("22222222")), hand);
    assert.deepEqual(suggest([...hand, 0]), [0]);
    assert.deepEqual(hints(hand, play), []);
  }
  const all = makeCards("xxyy");
  const options = hints(all, shape("3333")).map(cards => cards.map(rank).join(","));
  assert.deepEqual(options.sort(), ["16,16", "16,17", "17,17", "16,16,17", "16,17,17", "16,16,17,17"].sort());
});

test("王炸触发专属特效，按张数翻倍并在最后一手计入结算", () => {
  for (const [text, factor] of [["xx", 2], ["xy", 2], ["yy", 2], ["xxy", 4], ["xyy", 4], ["xxyy", 4]]) {
    const g = new FriendsRound();
    const jokers = makeCards(text);
    g.hands = [[47, 101, ...jokers], [4, 8], [12, 16], [20, 24]];
    assert(g.bidDealer(true));
    assert.equal(g.callFriend(jokers[0]), false);
    assert(g.callFriend(47));
    assert(g.play([47, 101]));
    for (let i = 0; i < 3; i++) assert(g.play([]));
    assert(g.auto());
    assert.equal(g.lastEvent.special, "rocket");
    assert.equal(g.multiplier, factor);
    assert.deepEqual(g.result.deltas, [9, -3, -3, -3].map(n => n * factor));
    assert.deepEqual(g.played.filter(c => rank(c) >= 16).sort(), jokers.sort());
  }
});

test("单翅恰好连成纯飞机时，提示和电脑仍能找到可压的飞机带单", () => {
  const previous = shape("333444555678");
  const hand = makeCards("44455566677722");
  assert.equal(shape("444555666777").type, "plane");
  assert.ok(beats(shape("444555666772"), previous));
  const options = hints(hand, previous);
  assert.ok(options.length);
  for (const cards of [...options, suggest(hand, previous)]) {
    assert.ok(cards.every(c => hand.includes(c)));
    assert.ok(beats(classify(cards), previous));
  }
});

test("暗独打庄家打出第一张朋友牌后仍按独打应对，第二张打出前不公开身份", () => {
  const g = new FriendsRound();
  g.hands = [
    [4, 5, 6, 7, 47, 101], [0, 1, 2, 3, 20, 21, 22, 23],
    [8, 9, 10, 11, 12], [13, 14, 15, 16, 17],
  ];
  assert(g.bidDealer(true));
  assert(g.callFriend(47));
  assert(g.play([47]));
  assert(g.play([0, 1, 2, 3]));
  assert(g.play([]));
  assert(g.play([]));
  // 对方仅剩四张，庄家应以 4444 压过 3333，保留最后一张红桃 A。
  assert(g.auto());
  assert.deepEqual(g.hands[0], [101]);
  assert.equal(g.revealed, "hidden");
  assert.equal(g.multiplier, 4);
  for (let i = 0; i < 3; i++) assert(g.play([]));
  assert(g.auto());
  assert.equal(g.revealed, "solo");
  assert.deepEqual(g.result.deltas, [36, -12, -12, -12]);
});

test("抢庄、流局默认坐庄、2v2 暗队友现身与 1v3 暗独打均准确无误", () => {
  // 全不抢时默认先手坐庄
  const g1 = new FriendsRound({ starter: 2 });
  assert.deepEqual(g1.hands.map(h => h.length), [27, 27, 27, 27]);
  assert.equal(new Set(g1.hands.flat()).size, 108);
  for (let i = 0; i < 4; i++) assert(g1.bidDealer(false));
  assert.equal(g1.phase, "call");
  assert.equal(g1.dealer, 2);
  assert.equal(g1.forcedDealer, true);

  // 2v2 暗队友：庄家打出自己的朋友牌不亮明，队友打出另一张同花色同点数牌才亮明！
  const g2 = new FriendsRound({ starter: 0 });
  assert(g2.bidDealer(true));
  // 构造确定手牌：庄家 0 持红桃 A (47)，队友 2 持另一张红桃 A (47+54=101)
  g2.hands = [
    [47, 0], // 0: ♥A, ♣3
    [4, 8],  // 1: ♣4, ♣5
    [101, 12], // 2: ♥A(deck2), ♣6
    [16, 20],  // 3: ♣7, ♣8
  ];
  assert.equal(describeFriendChoice(g2.hands[0], 47).isSolo, false);
  assert(g2.callFriend(47));
  assert.equal(g2.isSolo, false);
  assert.equal(g2.partner, 2);
  assert.equal(g2.revealed, "hidden");
  assert.equal(g2.knownRoleFor(2, 0), "");
  assert.equal(g2.knownRoleFor(2, 2), "暗队友");
  // 庄家先出自己的 ♥A，暗队友仍未现身
  assert(g2.play([47]));
  assert.equal(g2.revealed, "hidden");
  assert(g2.play([]));
  assert(g2.play([]));
  assert(g2.play([]));
  assert.equal(g2.last, null);
  // 庄家再出 ♣3 成为头游；随后队友 2 打出 101(♥A) 立即亮明身份！
  assert(g2.play([0]));
  assert.deepEqual(g2.finished, [0]);
  assert.equal(g2.phase, "play");
  assert(g2.play([4]));
  assert(g2.play([101]));
  assert.equal(g2.revealed, "partner");
  assert.equal(g2.revealEvent?.type, "partner");
  assert.equal(g2.revealEvent?.seat, 2);
  // 无人压 101，2 自由领出 12 成为二游 -> 庄家与朋友包揽头游+二游（双扣大胜！）
  assert(g2.play([]));
  assert(g2.play([]));
  assert.equal(g2.last, null);
  assert.equal(g2.turn, 2);
  assert(g2.play([12]));
  assert.equal(g2.phase, "over");
  assert.equal(g2.result.tag, "双扣大胜");
  assert.equal(g2.result.deltas[0], 4);
  assert.equal(g2.result.deltas[2], 4);
  assert.equal(g2.result.deltas[1], -4);

  // 1v3 暗独打：庄家持两张 ♥A，打出两张才亮明独打，任意一家先走即结算
  const g3 = new FriendsRound({ starter: 0 });
  assert(g3.bidDealer(true));
  g3.hands = [
    [47, 101, 0], // 两张 ♥A + ♣3
    [4, 8],
    [12, 16],
    [20, 24],
  ];
  assert.equal(describeFriendChoice(g3.hands[0], 47).isSolo, true);
  assert(g3.callFriend(47));
  assert.equal(g3.isSolo, true);
  assert.equal(g3.partner, -1);
  assert.equal(g3.revealed, "hidden");
  assert(g3.play([47, 101])); // 打出一对 ♥A，亮明独打！
  assert.equal(g3.revealed, "solo");
  assert.equal(g3.revealEvent?.type, "solo");
  assert(g3.play([]));
  assert(g3.play([]));
  assert(g3.play([]));
  assert(g3.play([0])); // 庄家出完 -> 独打大胜
  assert.equal(g3.phase, "over");
  assert.equal(g3.result.tag, "独打大胜");
  assert.equal(g3.result.deltas[0], 9);
  assert.equal(g3.result.deltas[1], -3);
});

test("头游出完后无人接牌可顺利接风，且单扣与平扣结算正确", () => {
  // 平扣：0(庄家) 头游，1(闲家) 二游，3(闲家) 三游 -> 闲家全走完，0+2 拿头游+末游 -> 平扣 0 分
  const g = new FriendsRound({ starter: 0 });
  g.bidDealer(true);
  g.hands = [[47], [4], [101, 28, 32], [8]];
  g.callFriend(47);
  assert(g.play([47])); // 0 头游，且牌桌上仍保留 47
  assert.deepEqual(g.finished, [0]);
  // 1, 2, 3 都过 -> 接风给下家 1 自由领出
  assert(g.play([]));
  assert(g.play([]));
  assert(g.play([]));
  assert.equal(g.last, null);
  assert.equal(g.turn, 1);
  assert(g.play([4])); // 1 二游
  assert(g.play([]));
  assert(g.play([8])); // 3 三游 -> 闲家 1 和 3 均出完，游戏结束（平扣和局）
  assert.equal(g.phase, "over");
  assert.equal(g.result.tag, "平扣和局");
  assert.deepEqual(g.result.deltas, [0, 0, 0, 0]);
});

test("找朋友 48 局随机四人自动对局全部合法并在有限步内结束", () => {
  let seed = 2026;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 48; i++) {
    const g = new FriendsRound({ random, starter: i % 4 });
    assert.equal(typeof shouldBidDealer(g.hands[0]), "boolean");
    while (g.phase === "bid") assert(g.auto());
    assert.equal(g.phase, "call");
    assert.ok(recommendFriendCard(g.hands[g.dealer]) != null);
    assert(g.auto());
    assert.equal(g.phase, "play");
    assert.ok(g.friendBase >= 0 && g.friendBase < 52);
    for (let step = 0; step < 360 && g.phase === "play"; step++) {
      const seat = g.turn;
      const before = g.hands[seat].length;
      if (step === 0) assert.ok(hints(g.hands[seat], null).length > 0);
      assert(g.auto(), `第 ${i} 局第 ${step} 步失败`);
      assert.ok(g.hands[seat].length <= before);
    }
    assert.equal(g.phase, "over", `第 ${i} 局未在限定步数内结束`);
    assert.equal(g.result.deltas.reduce((a, b) => a + b, 0), 0, "四人得分之和必须为零和");
    assert.ok(baseCard(g.friendBase) < 52);
    assert.ok(Array.isArray(suggest([0, 4, 8], null)));
  }
});
