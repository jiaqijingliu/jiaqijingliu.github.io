const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CLUB_2, PASS_DIRECTIONS, SPADE_Q, cardName, cardPoints,
  choosePass, choosePlay, isHeart, legalPlays, rank, suit, trickWinner,
} = require("../theme/games/hearts-rules.js");
const { HeartsMatch } = require("../theme/games/hearts-round.js");

test("红心大战牌面编码、罚分与合法出牌规则严密无误", () => {
  assert.equal(suit(CLUB_2), 0);
  assert.equal(rank(CLUB_2), 2);
  assert.equal(cardName(CLUB_2), "梅花2");
  assert.equal(suit(SPADE_Q), 2);
  assert.equal(rank(SPADE_Q), 12);
  assert.equal(cardName(SPADE_Q), "黑桃Q");
  assert.equal(cardPoints(SPADE_Q), 13);
  assert.equal(cardPoints(39), 1);
  assert.equal(cardPoints(CLUB_2), 0);

  // 首墩必须领出梅花 2
  assert.deepEqual(legalPlays([CLUB_2, 14, 36, 45], { trick: [], trickIndex: 0, heartsBroken: false }), [CLUB_2]);

  // 有同花色必须跟同花色
  assert.deepEqual(
    legalPlays([2, 10, 36, 40], { trick: [{ seat: 0, card: CLUB_2 }], trickIndex: 0, heartsBroken: false }),
    [2, 10],
  );

  // 第 1 墩缺门时不能垫红桃或黑桃 Q
  assert.deepEqual(
    legalPlays([14, 20, SPADE_Q, 40], { trick: [{ seat: 0, card: CLUB_2 }], trickIndex: 0, heartsBroken: false }),
    [14, 20],
  );

  // 红桃未破不能主动领红桃，但手里只剩红桃时允许破冰
  assert.deepEqual(
    legalPlays([14, 40, 51], { trick: [], trickIndex: 2, heartsBroken: false }),
    [14],
  );
  assert.deepEqual(
    legalPlays([40, 51], { trick: [], trickIndex: 2, heartsBroken: false }),
    [40, 51],
  );
  assert.deepEqual(
    legalPlays([14, 40, 51], { trick: [], trickIndex: 2, heartsBroken: true }),
    [14, 40, 51],
  );
});

test("吃墩判定只看领出花色，缺门出黑桃 Q 或红桃 A 不改变归属", () => {
  const win = trickWinner([
    { seat: 0, card: 5 },       // ♣7
    { seat: 1, card: SPADE_Q }, // ♠Q 垫牌
    { seat: 2, card: 12 },      // ♣A 领出花色最大
    { seat: 3, card: 51 },      // ♥A 垫牌
  ]);
  assert.equal(win.seat, 2);
  assert.equal(win.points, 14);
});

test("电脑策略缺门优先甩黑桃 Q，被 K/A 压住时及时塞黑桃 Q", () => {
  const dumpQ = choosePlay([14, 20, SPADE_Q, 51], {
    seat: 1, trick: [{ seat: 0, card: 5 }], trickIndex: 3, heartsBroken: true, played: [], handPoints: [0, 0, 0, 0],
  });
  assert.equal(dumpQ, SPADE_Q);

  const feedQ = choosePlay([28, SPADE_Q], {
    seat: 1, trick: [{ seat: 0, card: 38 }], trickIndex: 4, heartsBroken: true, played: [], handPoints: [0, 0, 0, 0],
  });
  assert.equal(feedQ, SPADE_Q);
});

test("黑桃 Q 会赢墩时，提示优先用其他牌领出或跟牌", () => {
  const state = { trickIndex: 4, heartsBroken: true, played: [38], handPoints: [0, 0, 2, 0] };
  assert.equal(choosePlay([SPADE_Q, 37, 51], state), 37);
  // ♠A 已出，♠8 和 ♥9 在桌上，跟 ♠K 可暂时避开 ♠Q 的 13 分。
  const trick = [{ seat: 2, card: 32 }, { seat: 3, card: 46 }];
  assert.equal(choosePlay([SPADE_Q, 37, 51], { ...state, trick }), 37);
  assert.equal(choosePlay([SPADE_Q, 51], { ...state, trick }), SPADE_Q);
});

test("对手独收 21 分且正在赢墩时，缺门可垫无分牌就不再送红桃", () => {
  const state = {
    seat: 0, trickIndex: 10, heartsBroken: true, played: [SPADE_Q], handPoints: [0, 21, 0, 0],
    trick: [{ seat: 1, card: 10 }, { seat: 2, card: 41 }, { seat: 3, card: 30 }],
  };
  assert.equal(choosePlay([22, 43, 46], state), 22);
  assert.equal(choosePlay([43, 46], state), 46);
  assert.equal(choosePlay([22, 43, 46], { ...state, handPoints: [0, 20, 1, 0] }), 46);
});

test("四向传牌守恒且全收月亮（Shoot the Moon）计分正确", () => {
  const m = new HeartsMatch();
  assert.equal(m.passDir, PASS_DIRECTIONS[0]);
  assert.equal(m.phase, "pass");
  const pick = choosePass(m.hands[0]);
  assert.equal(pick.length, 3);
  assert(m.submitPass(pick));
  assert.equal(m.phase, "play");
  assert.equal(new Set(m.hands.flat()).size, 52);
  assert.equal(m.receivedCards.length, 3);
  assert(m.hands[m.turn].includes(CLUB_2));

  // 模拟最后一墩结束后座 2 吃满 26 分（全收月亮）
  m.trickIndex = 12;
  m.handPoints = [0, 0, 25, 0];
  m.trick = [
    { seat: 2, card: 51 }, // ♥A
    { seat: 3, card: 10 },
    { seat: 0, card: 11 },
    { seat: 1, card: 12 },
  ];
  m.pendingWinner = trickWinner(m.trick);
  m.phase = "trickEnd";
  assert(m.resolveTrick());
  assert.equal(m.moonShooter, 2);
  assert.deepEqual(m.handDelta, [26, 26, 0, 26]);
  assert.deepEqual(m.totals, [26, 26, 0, 26]);
  assert.deepEqual(m.standings.map(row => row.place), [1, 2, 2, 2]);
  assert.equal(m.phase, "handOver");
});

test("红心大战 20 场完整对局全部合规、每局总分守恒并正常打到 100 分决出名次", () => {
  let seed = 1337;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 20; i++) {
    const m = new HeartsMatch({ random, targetScore: 100 });
    let hands = 0;
    while (m.phase !== "matchOver" && hands < 20) {
      hands++;
      const expectedDir = PASS_DIRECTIONS[(hands - 1) % 4];
      assert.equal(m.passDir, expectedDir);
      if (expectedDir === "hold") {
        assert.equal(m.phase, "play");
      } else {
        assert.equal(m.phase, "pass");
        assert(m.submitPass(m.recommendPass()));
      }
      assert.equal(m.hands[m.turn].includes(CLUB_2), true);
      for (let t = 0; t < 13; t++) {
        for (let k = 0; k < 4; k++) {
          assert.equal(m.phase, "play");
          assert(m.auto());
        }
        assert.equal(m.phase, "trickEnd");
        assert(m.resolveTrick());
      }
      const sumHand = m.handPoints.reduce((a, b) => a + b, 0);
      assert.equal(sumHand, 26, "每局原始罚分之和必为 26");
      assert.ok(m.played.filter(isHeart).length === 13);
      if (m.phase === "handOver") m.startHand();
    }
    assert.equal(m.phase, "matchOver");
    assert.ok(m.totals.some(t => t >= 100));
    assert.equal(m.standings.length, 4);
    assert.ok(m.standings[0].total <= m.standings[3].total);
  }
});
