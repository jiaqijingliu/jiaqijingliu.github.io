const test = require("node:test");
const assert = require("node:assert/strict");
const { rank, classify, beats, suggest, hints, bid } = require("../theme/games/landlord-rules.js");
const { Round } = require("../theme/games/landlord-round.js");

// T 表示 10，x、y 表示小王和大王。
function cards(text) {
  const count = Array(15).fill(0);
  return [...text].map(char => {
    const i = "3456789TJQKA2xy".indexOf(char);
    assert.ok(i >= 0 && count[i] < (i >= 13 ? 1 : 4));
    return (i >= 13 ? i + 39 : i * 4) + count[i]++;
  });
}
const shape = text => classify(cards(text));
const signature = list => list.map(rank).sort((a, b) => a - b).join(",");

test("斗地主按主体点数判定所有常用牌型，支持乱序选牌", () => {
  assert.deepEqual([0, 3, 4, 44, 47, 48, 51, 52, 53].map(rank), [3, 3, 4, 14, 14, 15, 15, 16, 17]);
  for (const [text, type, key] of [
    ["x", "single", 16], ["22", "pair", 15], ["AAA", "triple", 14],
    ["555y", "tripleSingle", 5], ["22JJJ", "triplePair", 11],
    ["TJQKA", "straight", 14], ["QQKKAA", "pairStraight", 14],
    ["333444555666", "plane", 6], ["33344477", "planeSingle", 4],
    ["QQQKKKAAA23x", "planeSingle", 14], ["3334446622", "planePair", 4],
    ["444455", "fourTwo", 4], ["4444A2", "fourTwo", 4],
    ["33334455", "fourPairs", 3], ["2222", "bomb", 15], ["xy", "rocket", 17],
  ]) {
    const actual = classify(cards(text).reverse());
    assert.equal(actual?.type, type, text);
    assert.equal(actual.key, key, text);
    assert.equal(actual.length, text.length, text);
    assert.match(actual.name, /\p{Script=Han}/u);
  }
});

test("斗地主拒绝伪造、重复、断连、带 2 或王的顺子及错误翅膀", () => {
  for (const list of [null, [], [54], [-1], [0, 0], [0.5], ["1"]]) assert.equal(classify(list), null);
  for (const text of ["34", "3456", "34579", "JQKA2", "3344", "KKAA22", "AAA222",
    "3334444", "33334444", "33334445", "3334445567", "3334445555", "3334445556677889"]) {
    assert.equal(shape(text), null, text);
  }
});

test("斗地主跟牌同型同长度，附件不比较，火箭大于所有炸弹", () => {
  for (const [a, b, wins] of [
    ["5553", "444y", true], ["345678", "34567", false], ["56789", "34567", true],
    ["33344489", "33344456", false], ["44455578", "33344489", true],
    ["3334445566", "44445566", false], ["333344", "22", false],
    ["3333", "222", true], ["3333", "4444", false], ["xy", "2222", true],
    ["xy", "xy", false], ["2222", "xy", false],
  ]) assert.equal(beats(shape(a), shape(b)), wins, a + " / " + b);
  assert.equal(beats(null, null), false);
  assert.equal(beats(shape("3"), null), true);
});

test("斗地主提示与小手牌穷举结果一致，按点数去重，不改动原手牌", () => {
  for (const text of ["33334445566", "3456789TJxy", "33344455566", "QQKKAA222xy"]) {
    const hand = Object.freeze(cards(text).reverse());
    const all = [];
    for (let mask = 1; mask < 2 ** hand.length; mask++) {
      const subset = hand.filter((_, i) => (mask >> i) & 1);
      const play = classify(subset);
      if (play) all.push({ play, key: signature(subset) });
    }
    for (const previous of [null, shape("3"), shape("33344478"), shape("333344"), shape("xy")]) {
      const expected = new Set(all.filter(({ play }) => beats(play, previous)).map(entry => entry.key));
      const options = hints(hand, previous);
      assert.equal(options.length, expected.size);
      assert.deepEqual(new Set(options.map(signature)), expected);
      assert.deepEqual(suggest(hand, previous), options[0] || []);
    }
  }
});

test("斗地主策略保留炸弹与对子，报单时封顶，队友领先时可让牌或直接走完", () => {
  assert.deepEqual(suggest(cards("4444566"), shape("3")), cards("5"));
  assert.deepEqual(suggest(cards("4456xy"), shape("3")), cards("5"));
  assert.deepEqual(suggest(cards("456A"), shape("3"), { nextIsEnemy: true, nextCount: 1 }), cards("A"));
  assert.deepEqual(suggest(cards("456A"), shape("3"), { ally: true, lastCount: 1 }), []);
  assert.deepEqual(suggest(cards("AA"), shape("KK"), { ally: true }), cards("AA"));
  assert.equal(classify(suggest(cards("33334444555566667777")))?.type, "bomb");
  assert.equal(bid(cards("3456789")), 0);
  assert.equal(bid(cards("3333AA2xy")), 3);
});

test("小舟剩 6 张出单 3，阿岚剩 17 张在地主前垫单 4，但不拆完整顺子", () => {
  for (const [partner, hand, follow] of [
    ["337KAA", "4556688TTJJQQKA2x", true],
    ["33568K", "45678TTJJQQKAAA2x", false],
  ]) {
    // 同一段公开牌局，分别构造有散 4 和只能拆顺子才能跟小牌的两种手牌。
    const deck = cards("222AKKQQJJT987534567" + "6789T4499y3" + partner + hand);
    const g = new Round();
    g.call(3);
    g.hands = [deck.slice(0, 20), deck.slice(20, 37), deck.slice(37)];
    assert(g.play(g.hands[0].slice(-5)));
    for (const size of [5, 2, 2, 1]) {
      assert(g.play(g.hands[1].slice(0, size)));
      assert(g.play([]));
      assert(g.play([]));
    }
    assert(g.play(g.hands[1].slice(0, 1)));
    assert.deepEqual(g.hands.map(h => h.length), [15, 6, 17]);
    assert.equal(g.played.length, 16);
    assert(g.auto());
    assert.equal(g.turn, 0);
    assert.equal(g.last.seat, follow ? 2 : 1);
    assert.equal(g.last.play.key, follow ? 4 : 3);
  }
});

test("农民跟队友的小对子，地主已过或队友快走时让牌，领牌时能送队友", () => {
  const ctx = { ally: true, lastCount: 6, nextIsEnemy: true, nextCount: 15 };
  assert.deepEqual(suggest(cards("44779JKA"), shape("33"), ctx), cards("44"));
  assert.deepEqual(suggest(cards("458K"), shape("3"), { ...ctx, nextIsEnemy: false }), []);
  assert.deepEqual(suggest(cards("458K"), shape("3"), { ...ctx, lastCount: 1 }), []);
  assert.deepEqual(suggest(cards("456QQA2"), shape("J"), ctx), []);
  const partner = { nextIsEnemy: false, nextCount: 1, otherIsEnemy: true, otherCount: 8 };
  assert.deepEqual(suggest(cards("34445556KK"), null, partner), cards("3"));
  assert.deepEqual(suggest(cards("33568K"), null, { ...partner, nextCount: 2 }), cards("33"));
});

test("残局防报单报双，能先封顶再走整手，普通跟牌不随便交王炸", () => {
  const ctx = { nextIsEnemy: true, nextCount: 1, ally: true, lastCount: 1 };
  assert.deepEqual(suggest(cards("34567y"), shape("K"), ctx), cards("y"));
  assert.deepEqual(suggest(cards("34567xy"), shape("KK"), { ...ctx, nextCount: 2 }), cards("xy"));
  assert.deepEqual(suggest(cards("34567xy"), null, { nextIsEnemy: true, nextCount: 5 }), cards("xy"));
  assert.deepEqual(suggest(cards("344789Txy"), shape("AA"), { otherIsEnemy: true, otherCount: 10 }), []);
  const threat = { nextIsEnemy: true, nextCount: 15, otherIsEnemy: true, otherCount: 1 };
  assert.equal(classify(suggest(cards("35589K"), null, threat)).type, "pair");
});

test("按公开打出的牌判断封顶，不需要读对手手牌", () => {
  const ctx = { nextIsEnemy: true, nextCount: 1, otherIsEnemy: true, otherCount: 1 };
  assert.deepEqual(suggest(cards("4AK"), shape("3"), ctx), cards("A"));
  const played = cards("4AK3AAA2222xy").slice(3);
  assert.deepEqual(suggest(cards("4AK"), shape("3"), { ...ctx, played }), cards("K"));
});

test("AI 保护大牌与整手牌型：三带一不乱带大牌、中盘不拆顺子与大对、能执行多手必胜链与残局果断出炸", () => {
  // 三带一优先带小单 4，而不是把 2 或大王当翅膀扔掉。
  const tripleLead = suggest(cards("33342y"), null, {
    isLandlord: true, nextIsEnemy: true, nextCount: 12, otherIsEnemy: true, otherCount: 12,
  });
  assert.equal(classify(tripleLead).type, "tripleSingle");
  assert(tripleLead.map(rank).includes(4) && !tripleLead.map(rank).includes(15) && !tripleLead.map(rank).includes(17));

  // 对手还有 14 张牌时，不拆 789TJ 顺子硬接单 6，也不拆 22 大对硬接单 10。
  assert.deepEqual(suggest(cards("3344789TJ"), shape("6"), {
    isLandlord: false, nextIsEnemy: true, nextCount: 14, otherIsEnemy: false, otherCount: 12, lastCount: 14,
  }), []);
  assert.deepEqual(suggest(cards("34567889922"), shape("T"), {
    isLandlord: false, nextIsEnemy: true, nextCount: 14, otherIsEnemy: false, otherCount: 12, lastCount: 14,
  }), []);

  // 三手必胜链：面对对手三带一，手握 王炸 + 封顶对2 + 顺子（外部无未知炸弹），果断王炸抢权锁胜。
  const sweep = suggest(cards("5678922xy"), shape("3334"), {
    isLandlord: true, nextIsEnemy: true, nextCount: 6, otherIsEnemy: true, otherCount: 6,
    played: cards("33344TJJQQKKAA22"),
  });
  assert.equal(classify(sweep).type, "rocket");

  // 对手只剩 3 张且打出对 A，普通牌接不住时果断交炸弹拦截。
  const stopEnemy = suggest(cards("345678888"), shape("AA"), {
    isLandlord: false, nextIsEnemy: true, nextCount: 3, otherIsEnemy: false, otherCount: 10, lastCount: 3,
  });
  assert.equal(classify(stopEnemy).type, "bomb");

  // 地主上家（守门员）领出时优先走顺子或中大单顶牌，不给地主白送小单 3。
  const guardLead = suggest(cards("356789JKA"), null, {
    isLandlord: false, nextIsEnemy: true, nextCount: 10, otherIsEnemy: false, otherCount: 8,
  });
  assert.notEqual(classify(guardLead).key, 3);
});

test("斗地主 64 局可重复的三人自动对局，合法跟牌、两过重开、有限步结束", () => {
  let seed = 973;
  for (let game = 0; game < 64; game++) {
    const deck = Array.from({ length: 54 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = seed % (i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = [deck.slice(0, 20), deck.slice(20, 37), deck.slice(37)];
    for (const hand of hands) assert.ok([0, 1, 2, 3].includes(bid(hand)));
    let previous = null;
    let last = 0;
    for (let turn = 0; turn < 162; turn++) {
      const i = turn % 3;
      const next = (i + 1) % 3;
      if (last === i) previous = null;
      const play = suggest(hands[i], previous, {
        ally: i !== 0 && last !== 0,
        nextIsEnemy: i === 0 || next === 0,
        nextCount: hands[next].length,
        lastCount: hands[last].length,
      });
      if (!play.length) {
        assert.ok(previous, "自由出牌时不能过牌");
        continue;
      }
      assert.ok(play.every(id => hands[i].includes(id)));
      const result = classify(play);
      assert.ok(beats(result, previous));
      previous = result;
      last = i;
      hands[i] = hands[i].filter(id => !play.includes(id));
      if (!hands[i].length) break;
    }
    assert.ok(hands.some(h => h.length === 0), "未能结束第 " + game + " 局");
  }
});
