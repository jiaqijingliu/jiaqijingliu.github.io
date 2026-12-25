// 两副牌（108 张）找朋友规则引擎。牌编号 0–107，card % 54 与单副牌编码一致。
// 0–51：rank 3–15（3..A, 2），suit = base % 4（0 梅花, 1 方块, 2 黑桃, 3 红桃）；52 小王，53 大王。

const RANKS = Array.from({ length: 15 }, (_, i) => i + 3);
const MIN_STRAIGHT = 7;
const MIN_PAIR_STRAIGHT = 2;
const SUIT_NAMES = ["梅花", "方块", "黑桃", "红桃"];
const SUIT_SYMBOLS = ["♣", "♦", "♠", "♥"];
const FACE_NAMES = ["J", "Q", "K", "A", "2", "小王", "大王"];

export function baseCard(card) {
  return card % 54;
}

export function rank(card) {
  const b = card % 54;
  return b < 52 ? Math.floor(b / 4) + 3 : b - 36;
}

export function suit(card) {
  const b = card % 54;
  return b < 52 ? b % 4 : (b === 53 ? 1 : 0);
}

export function isJoker(card) {
  return (card % 54) >= 52;
}

export function sameFace(a, b) {
  return (a % 54) === (b % 54);
}

export function rankLabel(r) {
  return r < 11 ? String(r) : FACE_NAMES[r - 11];
}

export function cardName(card) {
  const b = card % 54;
  if (b === 52) return "小王";
  if (b === 53) return "大王";
  return SUIT_NAMES[b % 4] + rankLabel(Math.floor(b / 4) + 3);
}

export function shortCardName(card) {
  const b = card % 54;
  if (b === 52) return "小王";
  if (b === 53) return "大王";
  return SUIT_SYMBOLS[b % 4] + rankLabel(Math.floor(b / 4) + 3);
}

export function highFirst(a, b) {
  return rank(b) - rank(a) || suit(b) - suit(a) || a - b;
}

function countCards(cards) {
  if (!Array.isArray(cards) || !cards.length || cards.length > 27 || new Set(cards).size !== cards.length) return null;
  const counts = Array(18).fill(0);
  for (const card of cards) {
    if (!Number.isInteger(card) || card < 0 || card > 107) return null;
    counts[rank(card)]++;
  }
  return counts;
}

function identify(counts, length) {
  const values = RANKS.filter(r => counts[r]);
  const high = values.at(-1);

  const jokers = counts[16] + counts[17];
  if (jokers === length && length >= 2) {
    if (length === 4) return { type: "kingBomb", key: 17, length, power: 200, name: "天王炸" };
    if (length === 3) return { type: "rocket", key: 17, length, power: 190, name: "三王炸" };
    return { type: "rocket", key: 17, length, power: 180, name: "王炸" };
  }
  if (values.length === 1) {
    const r = values[0];
    if (length === 1) return { type: "single", key: r, length: 1, name: "单张" };
    if (length === 2) return { type: "pair", key: r, length: 2, name: "对子" };
    if (length === 3) return { type: "triple", key: r, length: 3, name: "三张" };
    if (length >= 4 && length <= 8) {
      return { type: "bomb", key: r, length, power: length * 20 + r, name: length + "张炸弹" };
    }
    return null;
  }

  const triple = values.find(r => counts[r] === 3);
  const pairs = values.filter(r => counts[r] === 2).length;
  if (triple && values.length === 2 && length === 4) {
    return { type: "tripleSingle", key: triple, length: 4, name: "三带一" };
  }
  if (triple && values.length === 2 && length === 5 && pairs === 1) {
    return { type: "triplePair", key: triple, length: 5, name: "三带一对" };
  }

  if (high <= 14 && high - values[0] + 1 === values.length) {
    if (values.length === length && length >= MIN_STRAIGHT) return { type: "straight", key: high, length, name: "顺子" };
    if (pairs === values.length && pairs >= MIN_PAIR_STRAIGHT) return { type: "pairStraight", key: high, length, name: "连对" };
    if (values.every(r => counts[r] === 3) && values.length >= 2) {
      return { type: "plane", key: high, length, name: "飞机" };
    }
  }

  if (!triple) return null;
  for (const unit of [4, 5]) {
    const span = length / unit;
    if (!Number.isInteger(span) || span < 2) continue;
    let run = 0;
    for (let r = 14; r >= 3; r--) {
      run = counts[r] === 3 ? run + 1 : 0;
      if (run === span) {
        const start = r;
        const end = r + span - 1;
        if (unit === 5) {
          const outside = values.filter(v => v < start || v > end);
          if (outside.length !== span || !outside.every(v => counts[v] === 2)) continue;
        }
        return { type: unit === 4 ? "planeSingle" : "planePair", key: end, length, name: unit === 4 ? "飞机带单" : "飞机带对" };
      }
    }
  }
  return null;
}

export function classify(cards) {
  const counts = countCards(cards);
  return counts && identify(counts, cards.length);
}

export function beats(play, previous) {
  if (!play) return false;
  if (!previous) return true;
  // 仅炸弹有 power，最高的八张 2 为 175，二至四王依次为 180、190、200。
  if (play.power || previous.power) return (play.power ?? 0) > (previous.power ?? 0);
  return play.type === previous.type && play.length === previous.length && play.key > previous.key;
}

// 评估剩余手牌的粗略手数与结构质量，避免 27 张两副牌产生指数搜索延迟。
export function estimateHand(counts) {
  const rem = counts.slice();
  let turns = 0;
  let power = 0;

  const jokers = rem[16] + rem[17];
  if (jokers >= 2) {
    turns++;
    power += jokers * 2.75;
    rem[16] = rem[17] = 0;
  }
  for (let r = 3; r <= 15; r++) {
    if (rem[r] >= 4) {
      turns++;
      power += (rem[r] - 3) * 3.5 + (r >= 14 ? 1.5 : 0);
      rem[r] = 0;
    }
  }
  // 顺子与连对优先按最长连贯抽取
  for (let start = 3; start <= 15 - MIN_STRAIGHT; start++) {
    let end = start;
    while (end <= 14 && rem[end] >= 1) end++;
    if (end - start >= MIN_STRAIGHT) {
      turns++;
      for (let r = start; r < end; r++) rem[r]--;
      start--;
    }
  }
  for (let start = 3; start <= 15 - MIN_PAIR_STRAIGHT; start++) {
    let end = start;
    while (end <= 14 && rem[end] >= 2) end++;
    if (end - start >= MIN_PAIR_STRAIGHT) {
      turns++;
      for (let r = start; r < end; r++) rem[r] -= 2;
      start--;
    }
  }
  let triples = 0, pairs = 0, singles = 0;
  for (let r = 3; r <= 17; r++) {
    const n = rem[r];
    if (!n) continue;
    if (r === 17) power += 2.6 * n;
    else if (r === 16) power += 1.9 * n;
    else if (r === 15) power += 1.15 * n;
    else if (r === 14) power += 0.45 * n;
    if (n === 3) triples++;
    else if (n === 2) pairs++;
    else singles++;
  }
  // 三张可顺带一张单牌或一对小对，合并计入同一手。
  const absorbPairs = Math.min(triples, pairs);
  const absorbSingles = Math.min(triples - absorbPairs, singles);
  turns += triples + (pairs - absorbPairs) + (singles - absorbSingles);
  return { turns, power };
}

function groupByRank(hand, preferBase = -1, avoidBase = -1) {
  const groups = Array.from({ length: 18 }, () => []);
  for (const card of hand) groups[rank(card)].push(card);
  for (const g of groups) {
    g.sort((a, b) => {
      const aPref = preferBase >= 0 && baseCard(a) === preferBase ? -1 : 0;
      const bPref = preferBase >= 0 && baseCard(b) === preferBase ? -1 : 0;
      if (aPref !== bPref) return aPref - bPref;
      const aAvoid = avoidBase >= 0 && baseCard(a) === avoidBase ? 1 : 0;
      const bAvoid = avoidBase >= 0 && baseCard(b) === avoidBase ? 1 : 0;
      if (aAvoid !== bAvoid) return aAvoid - bAvoid;
      return a - b;
    });
  }
  return groups;
}

function kickerCandidates(groups, excludeStart, excludeEnd, unit, need) {
  const pool = [];
  for (let r = 3; r <= 17; r++) {
    if (r >= excludeStart && r <= excludeEnd) continue;
    const len = groups[r].length;
    if (len < unit) continue;
    // 优先带孤立单张/纯对子，尽量不拆炸弹和王。
    const penalty = (len >= 4 ? 100 : len === unit ? 0 : len === 3 ? 18 : 8) + r * 1.4 + (r >= 15 ? 25 : 0);
    pool.push({ r, len, penalty });
  }
  pool.sort((a, b) => a.penalty - b.penalty);
  const results = [];
  if (unit === 2) {
    if (pool.length < need) return results;
    const picked = pool.slice(0, need).flatMap(item => groups[item.r].slice(0, 2));
    results.push(picked);
    if (need === 1 && pool.length > 1) {
      results.push(groups[pool[1].r].slice(0, 2));
    }
    return results;
  }
  // unit === 1：先收集最廉价单牌（可重复取同点数，优先非炸弹）
  const singles = [];
  for (const item of pool) {
    const take = Math.min(need - singles.length, item.len);
    for (let i = 0; i < take; i++) singles.push(groups[item.r][i]);
    if (singles.length === need) break;
  }
  if (singles.length === need) results.push(singles);
  if (need === 1 && pool.length > 1) {
    results.push([groups[pool[1].r][0]]);
  }
  // 整组三张的单翅可能与主体连成纯飞机，换一张别的点数仍能跟飞机带单。
  if (need % 3 === 0) {
    const spare = pool.find(({ r }) => !singles.includes(groups[r][0]));
    if (spare) results.push([...singles.slice(0, -1), groups[spare.r][0]]);
  }
  return results;
}

function enumerate(hand, previous = null, { preferBase = -1, avoidBase = -1 } = {}) {
  const groups = groupByRank(hand, preferBase, avoidBase);
  const counts = groups.map(g => g.length);
  const moves = [];
  const seen = new Set();

  function add(cards) {
    const play = classify(cards);
    if (!play || !beats(play, previous)) return;
    const sig = play.type + ":" + play.key + ":" + cards.map(rank).sort((a, b) => a - b).join(",");
    if (seen.has(sig)) return;
    seen.add(sig);
    moves.push({ play, cards });
  }

  const prevType = previous?.type;
  const needExact = Boolean(previous);

  if (!needExact || prevType === "single") {
    for (const r of RANKS) if (counts[r] >= 1) add([groups[r][0]]);
  }
  if (!needExact || prevType === "pair") {
    for (let r = 3; r <= 15; r++) if (counts[r] >= 2) add(groups[r].slice(0, 2));
  }
  if (!needExact || prevType === "triple") {
    for (let r = 3; r <= 15; r++) if (counts[r] >= 3) add(groups[r].slice(0, 3));
  }
  if (!needExact || prevType === "tripleSingle") {
    for (let r = 3; r <= 15; r++) {
      if (counts[r] < 3) continue;
      for (const wing of kickerCandidates(groups, r, r, 1, 1)) add([...groups[r].slice(0, 3), ...wing]);
    }
  }
  if (!needExact || prevType === "triplePair") {
    for (let r = 3; r <= 15; r++) {
      if (counts[r] < 3) continue;
      for (const wing of kickerCandidates(groups, r, r, 2, 1)) add([...groups[r].slice(0, 3), ...wing]);
    }
  }
  if (!needExact || prevType === "straight") {
    const targetLen = previous ? previous.length : null;
    for (let start = 3; start <= 15 - MIN_STRAIGHT; start++) {
      const body = [];
      for (let end = start; end <= 14 && counts[end] >= 1; end++) {
        body.push(groups[end][0]);
        const len = end - start + 1;
        if (len >= MIN_STRAIGHT && (!targetLen || len === targetLen)) add(body.slice());
      }
    }
  }
  if (!needExact || prevType === "pairStraight") {
    const targetSpan = previous ? previous.length / 2 : null;
    for (let start = 3; start <= 15 - MIN_PAIR_STRAIGHT; start++) {
      const body = [];
      for (let end = start; end <= 14 && counts[end] >= 2; end++) {
        body.push(...groups[end].slice(0, 2));
        const span = end - start + 1;
        if (span >= MIN_PAIR_STRAIGHT && (!targetSpan || span === targetSpan)) add(body.slice());
      }
    }
  }
  if (!needExact || prevType === "plane" || prevType === "planeSingle" || prevType === "planePair") {
    const targetSpan = previous ? previous.length / (prevType === "plane" ? 3 : prevType === "planeSingle" ? 4 : 5) : null;
    for (let start = 3; start <= 13; start++) {
      const body = [];
      for (let end = start; end <= 14 && counts[end] >= 3; end++) {
        body.push(...groups[end].slice(0, 3));
        const span = end - start + 1;
        if (span < 2 || (targetSpan && span !== targetSpan)) continue;
        if (!needExact || prevType === "plane") add(body.slice());
        if (!needExact || prevType === "planeSingle") {
          for (const wing of kickerCandidates(groups, start, end, 1, span)) add([...body, ...wing]);
        }
        if (!needExact || prevType === "planePair") {
          for (const wing of kickerCandidates(groups, start, end, 2, span)) add([...body, ...wing]);
        }
      }
    }
  }
  // 王按小王、大王排列，每段连续切片对应一种不重复的王炸组合。
  if (prevType !== "kingBomb") {
    for (let r = 3; r <= 15; r++) {
      for (let len = 4; len <= counts[r]; len++) add(groups[r].slice(0, len));
    }
    const jokers = [...groups[16], ...groups[17]];
    for (let len = 2; len <= jokers.length; len++) {
      for (let i = 0; i + len <= jokers.length; i++) add(jokers.slice(i, i + len));
    }
  }

  return { moves, counts };
}

function scoreMove(move, counts, baseTurns, previous) {
  const { play, cards } = move;
  const after = counts.slice();
  const used = Array(18).fill(0);
  for (const c of cards) {
    const r = rank(c);
    after[r]--;
    used[r]++;
  }
  const remaining = cards.length === counts.reduce((s, n) => s + n, 0) ? 0 : estimateHand(after).turns;
  move.left = remaining;
  if (remaining === 0) return -1000;

  const isBomb = Boolean(play.power);
  let score = 26 * remaining + play.key * 1.15 - play.length * 1.6;
  if (!previous && ["straight", "pairStraight", "plane", "planeSingle", "planePair", "tripleSingle", "triplePair"].includes(play.type)) {
    score -= 6;
  }
  if (play.type === "kingBomb") score += 160;
  else if (play.type === "rocket") score += play.length === 3 ? 140 : 120;
  else if (play.type === "bomb") score += 75 + (play.length - 4) * 28;

  move.breaksBomb = false;
  move.split = false;
  for (let r = 3; r <= 17; r++) {
    if (!used[r]) continue;
    if (counts[r] >= 4 && !isBomb) {
      move.breaksBomb = true;
      score += 110;
    } else if (counts[r] > used[r]) {
      move.split = true;
      score += counts[r] === 3 ? 16 : (r >= 14 ? 14 : 6);
    }
    if (r >= 15 && !isBomb) score += (r - 14) * 6 * used[r];
  }
  const usedJokers = used[16] + used[17];
  const totalJokers = counts[16] + counts[17];
  if (usedJokers && totalJokers >= 2 && (!isBomb || usedJokers < totalJokers)) {
    move.breaksBomb = true;
    score += 135;
  }
  move.delta = remaining - baseTurns;
  return score;
}

export function hints(hand, previous = null) {
  if (!hand?.length) return [];
  const { moves, counts } = enumerate(hand, previous);
  if (!moves.length) return [];
  const baseTurns = estimateHand(counts).turns;
  for (const m of moves) m.score = scoreMove(m, counts, baseTurns, previous);
  moves.sort((a, b) => a.score - b.score || a.play.key - b.play.key || a.play.length - b.play.length);
  return moves.map(m => m.cards);
}

export function shouldBidDealer(hand) {
  const counts = countCards(hand);
  if (!counts) return false;
  const { turns, power } = estimateHand(counts);
  return power - Math.max(0, turns - 11) * 1.1 >= 9.5;
}

export function describeFriendChoice(hand, cardId) {
  if (cardId == null || isJoker(cardId)) return null;
  const b = baseCard(cardId);
  const copiesInHand = hand.filter(c => baseCard(c) === b).length;
  if (!copiesInHand) return null;
  const isSolo = copiesInHand >= 2;
  const label = shortCardName(b);
  const full = cardName(b);
  return {
    base: b,
    copiesInHand,
    isSolo,
    label,
    full,
    detail: isSolo
      ? `叫 ${full} · 两张都在手中，将暗独打（1 打 3）`
      : `叫 ${full} · 持有另一张${full}的人为暗队友（2 打 2）`,
  };
}

export function recommendFriendCard(hand, { allowSolo = false } = {}) {
  const counts = countCards(hand);
  if (!counts) return null;
  const { turns, power } = estimateHand(counts);
  const byBase = new Map();
  for (const c of hand) {
    if (isJoker(c)) continue;
    const b = baseCard(c);
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(c);
  }
  const singles = [];
  const doubles = [];
  for (const [b, list] of byBase) {
    if (list.length === 1) singles.push({ b, id: list[0], r: rank(b), s: suit(b), rankCount: counts[rank(b)] });
    else doubles.push({ b, id: list[0], r: rank(b), s: suit(b), rankCount: counts[rank(b)] });
  }
  if (allowSolo && doubles.length && power >= 19 && turns <= 8) {
    doubles.sort((a, b) => b.r - a.r || b.s - a.s);
    return doubles[0].id;
  }
  if (singles.length) {
    const score = item => {
      let v = item.r * 3 + item.s * 0.2;
      if (item.r === 14 || item.r === 15) v += 14;
      else if (item.r === 13) v += 7;
      if (item.rankCount >= 4) v -= 12;
      return v;
    };
    singles.sort((a, b) => score(b) - score(a));
    return singles[0].id;
  }
  if (doubles.length) {
    doubles.sort((a, b) => b.r - a.r || b.s - a.s);
    return doubles[0].id;
  }
  return null;
}

// 电脑仅依据自己手牌和公开信息判断已知敌友关系，绝不偷看暗身份。
function perceiveRelation(seat, other, hand, context) {
  if (seat === other) return "self";
  const { dealer, friendBase, revealed, partner } = context;
  if (revealed === "solo") {
    return seat === dealer || other === dealer ? "enemy" : "ally";
  }
  if (revealed === "partner") {
    const same = (seat === dealer || seat === partner) === (other === dealer || other === partner);
    return same ? "ally" : "enemy";
  }
  const myCopies = friendBase >= 0 ? hand.filter(c => baseCard(c) === friendBase).length : 0;
  if (seat === dealer) {
    // 身份仍隐藏时，桌面上已打出的朋友牌只能来自庄家自己。
    const solo = myCopies >= 2 || (myCopies === 1 && context.played?.some(c => baseCard(c) === friendBase));
    return solo ? "enemy" : "unknown";
  }
  if (myCopies >= 1) {
    return other === dealer ? "ally" : "enemy";
  }
  return other === dealer ? "enemy" : "unknown";
}

export function suggest(hand, previous = null, context = null) {
  if (!hand?.length) return [];
  const isSecretPartner = Boolean(
    context && context.revealed === "hidden" && context.seat !== context.dealer &&
    context.friendBase >= 0 && hand.some(c => baseCard(c) === context.friendBase)
  );
  const preferBase = isSecretPartner && previous ? context.friendBase : -1;
  const { moves, counts } = enumerate(hand, previous, { preferBase });
  if (!moves.length) return [];

  const baseTurns = estimateHand(counts).turns;
  for (const m of moves) m.score = scoreMove(m, counts, baseTurns, previous);
  moves.sort((a, b) => a.score - b.score || a.play.key - b.play.key || a.play.length - b.play.length);

  if (!context || moves[0].left === 0) return moves[0].cards;

  const { seat, lastSeat, counts: seatCounts } = context;
  const activeSeats = [0, 1, 2, 3].filter(s => s !== seat && seatCounts[s] > 0);
  const nextActive = [1, 2, 3].map(d => (seat + d) % 4).find(s => seatCounts[s] > 0);
  const rel = s => perceiveRelation(seat, s, hand, context);
  const enemyCounts = activeSeats.filter(s => rel(s) === "enemy").map(s => seatCounts[s]);
  const anyMin = activeSeats.length ? Math.min(...activeSeats.map(s => seatCounts[s])) : 27;
  const enemyMin = enemyCounts.length ? Math.min(...enemyCounts) : anyMin;
  const clean = moves.filter(m => !m.play.power && !m.breaksBomb);

  // 1. 自由领出
  if (!previous) {
    // 已知下家队友只剩 1–2 张时优先递小牌送走
    if (nextActive != null && rel(nextActive) === "ally" && seatCounts[nextActive] <= 2) {
      const target = seatCounts[nextActive] === 1 ? "single" : "pair";
      const feed = clean.find(m => m.play.type === target && m.play.key <= 12);
      if (feed) return feed.cards;
    }
    // 敌人快走完时避开危险张数或直接压大牌
    if (enemyMin <= 2) {
      const safe = clean.find(m => !enemyCounts.includes(m.play.length) || m.play.key >= 15);
      if (safe) return safe.cards;
      const high = clean.slice().sort((a, b) => b.play.key - a.play.key)[0];
      if (high) return high.cards;
    }
    return (clean[0] || moves[0]).cards;
  }

  // 2. 队友刚出牌：一般让牌，必要时只在小牌且敌人紧迫时帮顶
  const lastRel = lastSeat != null ? rel(lastSeat) : "unknown";
  if (lastRel === "ally") {
    if (seatCounts[lastSeat] === 0 || seatCounts[lastSeat] <= 3 || previous.key >= 12 || previous.power) {
      return [];
    }
    if (nextActive != null && rel(nextActive) === "enemy" && seatCounts[nextActive] <= 4 &&
        (previous.type === "single" || previous.type === "pair")) {
      const cover = clean.find(m => m.play.type === previous.type && m.play.key >= 13 && m.left <= baseTurns);
      if (cover) return cover.cards;
    }
    return [];
  }

  // 3. 对手或未知身份出牌
  const urgent = (lastRel === "enemy" && seatCounts[lastSeat] <= 4) || enemyMin <= 3;
  const cand = clean[0];

  if (urgent) {
    if (cand && cand.left <= baseTurns + 1) return cand.cards;
    const bomb = moves.find(m => m.play.power);
    if (bomb && (lastRel === "enemy" || seatCounts[lastSeat] <= 3)) return bomb.cards;
    return (moves.find(m => !m.breaksBomb) || moves[0]).cards;
  }

  // 暗队友抓机会用朋友牌压过对手，早点向庄家亮明身份
  if (isSecretPartner && lastRel === "enemy") {
    const revealMove = clean.find(m =>
      m.cards.some(c => baseCard(c) === context.friendBase) && m.left <= baseTurns
    );
    if (revealMove) return revealMove.cards;
  }

  if (!cand) {
    // 非紧急阶段不交炸弹压小牌，但如果对手出长组合或只剩少数牌可考虑
    if (lastRel === "enemy" && seatCounts[lastSeat] <= 7 && previous.length >= 4 && baseTurns <= 5) {
      return moves[0].cards;
    }
    return [];
  }
  if (cand.delta > 1 && baseTurns >= 4) return [];
  if (cand.split && cand.delta >= 0 && baseTurns >= 5 && previous.key <= 11 && cand.play.key >= 15) return [];
  return cand.cards;
}
