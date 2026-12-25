// 红心大战规则与电脑策略。52 张牌按花色编码 0–51：
// 0–12 梅花(♣), 13–25 方块(♦), 26–38 黑桃(♠), 39–51 红桃(♥)；同花色内按 2..A（点数 2..14）升序。

export const CLUB_2 = 0;
export const SPADE_Q = 36;
export const PASS_DIRECTIONS = ["left", "right", "across", "hold"];

const SUIT_NAMES = ["梅花", "方块", "黑桃", "红桃"];
const SUIT_SYMBOLS = ["♣", "♦", "♠", "♥"];
const FACES = { 11: "J", 12: "Q", 13: "K", 14: "A" };

export function suit(card) {
  return Math.floor(card / 13);
}

export function rank(card) {
  return (card % 13) + 2;
}

export function isHeart(card) {
  return card >= 39;
}

export function cardPoints(card) {
  if (card === SPADE_Q) return 13;
  return card >= 39 ? 1 : 0;
}

export function trickPoints(trick) {
  return trick.reduce((sum, entry) => sum + cardPoints(entry.card), 0);
}

export function rankLabel(r) {
  return FACES[r] || String(r);
}

export function cardName(card) {
  return SUIT_NAMES[suit(card)] + rankLabel(rank(card));
}

export function shortCardName(card) {
  return SUIT_SYMBOLS[suit(card)] + rankLabel(rank(card));
}

export function sortHand(a, b) {
  return a - b;
}

export function legalPlays(hand, { trick = [], trickIndex = 0, heartsBroken = false } = {}) {
  if (!hand?.length) return [];
  if (!trick.length) {
    if (trickIndex === 0 && hand.includes(CLUB_2)) return [CLUB_2];
    if (heartsBroken) return hand.slice();
    const nonHearts = hand.filter(c => !isHeart(c));
    return nonHearts.length ? nonHearts : hand.slice();
  }
  const leadSuit = suit(trick[0].card);
  const sameSuit = hand.filter(c => suit(c) === leadSuit);
  if (sameSuit.length) return sameSuit;
  if (trickIndex === 0) {
    const safe = hand.filter(c => cardPoints(c) === 0);
    return safe.length ? safe : hand.slice();
  }
  return hand.slice();
}

export function trickWinner(trick) {
  if (!trick?.length) return null;
  const leadSuit = suit(trick[0].card);
  let best = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const entry = trick[i];
    if (suit(entry.card) === leadSuit && rank(entry.card) > rank(best.card)) {
      best = entry;
    }
  }
  return { seat: best.seat, card: best.card, points: trickPoints(trick) };
}

function isMoonCandidate(hand) {
  const high = hand.filter(c => rank(c) >= 12).length;
  const hearts = hand.filter(isHeart);
  const highHearts = hearts.filter(c => rank(c) >= 11).length;
  return high >= 6 && hearts.length >= 5 && highHearts >= 3 && (hand.includes(SPADE_Q) || hand.includes(38));
}

// 传牌策略：普通手牌优先甩出高黑桃（A/K/Q）、大红桃与容易造缺门的短门大牌；极强手牌则保留大牌冲月亮。
export function choosePass(hand) {
  const cards = hand.slice();
  if (cards.length <= 3) return cards;
  if (isMoonCandidate(cards)) {
    return cards
      .slice()
      .sort((a, b) => (isHeart(a) ? 1 : 0) - (isHeart(b) ? 1 : 0) || rank(a) - rank(b))
      .slice(0, 3)
      .sort(sortHand);
  }
  const suitCounts = [0, 0, 0, 0];
  for (const c of cards) suitCounts[suit(c)]++;
  const lowSpades = cards.filter(c => suit(c) === 2 && rank(c) < 12).length;

  function danger(c) {
    const s = suit(c);
    const r = rank(c);
    if (c === SPADE_Q) return lowSpades >= 4 ? 36 : 96;
    if (s === 2 && r === 14) return lowSpades >= 4 ? 54 : 100;
    if (s === 2 && r === 13) return lowSpades >= 4 ? 46 : 92;
    if (s === 3) return r * 5.2 + (r >= 11 ? 10 : 0);
    // 梅花与方块若张数少，适当加权以便造缺门尽早垫牌
    const voidBonus = suitCounts[s] === 1 ? 24 : suitCounts[s] === 2 ? 15 : suitCounts[s] === 3 ? 6 : 0;
    return r * 2.9 + voidBonus - (c === CLUB_2 ? 18 : 0);
  }

  return cards.slice().sort((a, b) => danger(b) - danger(a) || b - a).slice(0, 3).sort(sortHand);
}

export function choosePlay(hand, state) {
  const legal = legalPlays(hand, state);
  if (legal.length <= 1) return legal[0] ?? null;

  const { trick = [], trickIndex = 0, played = [], handPoints = [0, 0, 0, 0], seat = 0 } = state;
  const spadeQOut = !played.includes(SPADE_Q) && !hand.includes(SPADE_Q);

  // 检查是否有人正在冲全收月亮（独自吃进 >= 16 分且其余三家全 0 分）
  let moonThreat = -1;
  for (let s = 0; s < 4; s++) {
    if (s !== seat && handPoints[s] >= 16 && handPoints.every((p, i) => i === s || p === 0)) {
      moonThreat = s;
    }
  }
  const tryingMoon = handPoints[seat] >= 14 && handPoints.every((p, i) => i === seat || p === 0);

  // 1. 领出
  if (!trick.length) {
    if (tryingMoon) {
      return legal.slice().sort((a, b) => rank(b) - rank(a))[0];
    }
    if (moonThreat >= 0) {
      const lowHeart = legal.filter(isHeart).sort((a, b) => rank(a) - rank(b))[0];
      if (lowHeart) return lowHeart;
    }
    // 黑桃 Q 还在外面且自己手里没有 K/A 时，领小黑桃（优先 J/10/9）逼出黑桃 Q。
    if (spadeQOut && !hand.some(c => suit(c) === 2 && rank(c) >= 13)) {
      const safeSpades = legal.filter(c => suit(c) === 2 && rank(c) < 12).sort((a, b) => rank(b) - rank(a));
      if (safeSpades.length) return safeSpades[0];
    }
    const suitCounts = [0, 0, 0, 0];
    for (const c of hand) suitCounts[suit(c)]++;
    function leadCost(c) {
      const s = suit(c);
      const r = rank(c);
      let cost = r * 2.5;
      if (c === SPADE_Q || (s === 2 && spadeQOut && r >= 13)) cost += 60;
      if (s === 3) cost += 12 + r;
      if (suitCounts[s] <= 2 && r <= 7) cost -= 4;
      return cost;
    }
    return legal.slice().sort((a, b) => leadCost(a) - leadCost(b))[0];
  }

  const leadSuit = suit(trick[0].card);
  const following = suit(legal[0]) === leadSuit;

  // 2. 跟同花色
  if (following) {
    const highInSuit = Math.max(...trick.filter(e => suit(e.card) === leadSuit).map(e => rank(e.card)));
    const pts = trickPoints(trick);
    const isLast = trick.length === 3;
    const under = legal.filter(c => rank(c) < highInSuit).sort((a, b) => rank(b) - rank(a));
    const over = legal.filter(c => rank(c) > highInSuit).sort((a, b) => rank(a) - rank(b));

    // 黑桃已经被 K/A 压住时，立刻把黑桃 Q 塞给对方
    if (leadSuit === 2 && legal.includes(SPADE_Q) && highInSuit > 12) return SPADE_Q;

    // 拦截对手全收月亮：如果这墩有分，宁可自己吃下也要断掉对方月亮
    if (moonThreat >= 0 && pts > 0 && over.length) {
      return over.at(-1);
    }
    if (tryingMoon && over.length) {
      return over.at(-1);
    }

    if (isLast) {
      if (pts === 0) {
        const nonQ = legal.filter(c => c !== SPADE_Q).sort((a, b) => rank(b) - rank(a));
        return nonQ[0] ?? legal[0];
      }
      if (under.length) return under[0];
      const highOver = over.filter(c => c !== SPADE_Q);
      return highOver.length ? highOver.at(-1) : over.at(-1);
    }

    // 非末家跟黑桃且 Q 仍在外部：坚决避开 K/A，优先垫最大安全小黑桃
    if (leadSuit === 2 && spadeQOut) {
      const belowQ = legal.filter(c => rank(c) < 12).sort((a, b) => rank(b) - rank(a));
      if (belowQ.length) {
        const safeUnder = belowQ.find(c => rank(c) < highInSuit);
        return safeUnder ?? belowQ.at(-1);
      }
    }

    if (under.length) return under[0];
    // 首墩无罚分，非末家可以顺手甩掉大梅花
    if (trickIndex === 0 && pts === 0) return over.at(-1);
    // 必须压过桌面时，能用黑桃 K/A 收墩就别再给自己加 13 分。
    return over.find(c => c !== SPADE_Q) ?? over[0];
  }

  // 3. 缺门垫牌
  if (tryingMoon) {
    return legal.slice().sort((a, b) => (isHeart(a) ? 1 : 0) - (isHeart(b) ? 1 : 0) || rank(a) - rank(b))[0];
  }
  if (moonThreat >= 0 && trickWinner(trick).seat === moonThreat) {
    // 对手正在全收，先垫无分小牌，留下大牌拦截后续的罚分。
    const safe = legal.filter(c => !cardPoints(c)).sort((a, b) => rank(a) - rank(b));
    if (safe.length) return safe[0];
  }
  if (legal.includes(SPADE_Q)) return SPADE_Q;
  if (spadeQOut) {
    if (legal.includes(38)) return 38; // ♠A
    if (legal.includes(37)) return 37; // ♠K
  }
  const hearts = legal.filter(isHeart).sort((a, b) => rank(b) - rank(a));
  if (hearts.length) return hearts[0];
  const suitCounts = [0, 0, 0, 0];
  for (const c of hand) suitCounts[suit(c)]++;
  return legal.slice().sort((a, b) =>
    (rank(b) * 3 + (suitCounts[suit(b)] <= 2 ? 8 : 0)) -
    (rank(a) * 3 + (suitCounts[suit(a)] <= 2 ? 8 : 0))
  )[0];
}
