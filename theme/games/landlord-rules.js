import { chooseMove } from "./landlord-strategy.js";

// 同一点数的四张牌只在界面上区分花色。A、2、小王、大王依次为 14–17。
const ranks = Array.from({ length: 15 }, (_, i) => i + 3);
const names = {
  single: "单张", pair: "对子", triple: "三张", tripleSingle: "三带一", triplePair: "三带一对",
  straight: "顺子", pairStraight: "连对", plane: "飞机", planeSingle: "飞机带单",
  planePair: "飞机带对", fourTwo: "四带二", fourPairs: "四带两对", bomb: "炸弹", rocket: "火箭",
};

export function rank(card) {
  return card < 52 ? Math.floor(card / 4) + 3 : card - 36;
}

function countCards(cards) {
  if (!Array.isArray(cards) || !cards.length || cards.length > 20 || new Set(cards).size !== cards.length) return null;
  const counts = Array(18).fill(0);
  for (const card of cards) {
    if (!Number.isInteger(card) || card < 0 || card > 53) return null;
    counts[rank(card)]++;
  }
  return counts;
}

function identify(counts, length) {
  const shape = (type, key) => ({ type, key, length, name: names[type] });
  const values = ranks.filter(r => counts[r]);
  const high = values.at(-1);
  if (values.length === 1) return shape(["", "single", "pair", "triple", "bomb"][length], high);
  if (length === 2 && counts[16] && counts[17]) return shape("rocket", 17);

  const pairs = values.filter(r => counts[r] === 2).length;
  const four = values.find(r => counts[r] === 4);
  if (four && length === 6) return shape("fourTwo", four);
  if (four && length === 8 && pairs === 2) return shape("fourPairs", four);
  const triple = values.find(r => counts[r] === 3);
  if (triple && length === 4) return shape("tripleSingle", triple);
  if (triple && length === 5 && pairs === 1) return shape("triplePair", triple);

  // 连续三张优先识别为纯飞机。例如 333444555666 不拆成三组主体和三张单翅。
  if (high <= 14 && high - values[0] + 1 === values.length) {
    if (values.length === length && length >= 5) return shape("straight", high);
    if (pairs === values.length && pairs >= 3) return shape("pairStraight", high);
    if (values.every(r => counts[r] === 3)) return shape("plane", high);
  }
  if (!triple) return null;
  // 单翅按张计，可拆对子。对翅必须互异，主体点数的第四张不能充当翅膀。
  for (const unit of [4, 5]) {
    const span = length / unit;
    if (!Number.isInteger(span) || span < 2 || (unit === 5 && pairs !== span)) continue;
    let run = 0;
    for (let r = 14; r >= 3; r--) {
      run = counts[r] === 3 ? run + 1 : 0;
      if (run === span) return shape(unit === 4 ? "planeSingle" : "planePair", r + span - 1);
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
  if (previous.type === "rocket") return false;
  if (play.type === "rocket" || (play.type === "bomb" && previous.type !== "bomb")) return true;
  return play.type === previous.type && play.length === previous.length && play.key > previous.key;
}

// 各点数最多四张，按五进制记录牌数，便于忽略花色去重和记忆残局。
const weight = Array.from({ length: 18 }, (_, i) => 5 ** (i - 3));
const encode = cards => cards.reduce((code, card) => code + weight[rank(card)], 0);

function enumerate(hand) {
  const groups = Array.from({ length: 18 }, () => []);
  for (const card of hand) groups[rank(card)].push(card);
  const seen = new Set();
  const moves = [];
  function add(cards) {
    const code = encode(cards);
    if (seen.has(code)) return;
    seen.add(code);
    const counts = countCards(cards);
    const play = identify(counts, cards.length);
    if (play) moves.push({ play, code, counts, cards, values: ranks.filter(r => counts[r]) });
  }

  // 只枚举点数组合，不扫描 2^20 个手牌子集。相同点数的单翅一次取够。
  function attach(body, first, last, unit, need) {
    const size = body.length + unit * need;
    if (size > hand.length) return;
    const cards = body.slice();
    function pick(start, left) {
      if (!left) return add(cards.slice());
      for (let r = start; r <= 17; r++) {
        if (r >= first && r <= last) continue;
        const max = unit === 2 ? Math.min(1, Math.floor(groups[r].length / 2)) : Math.min(left, groups[r].length);
        for (let n = 1; n <= max; n++) {
          cards.push(...groups[r].slice(0, unit * n));
          pick(r + 1, left - n);
          cards.length -= unit * n;
        }
      }
    }
    pick(3, need);
  }

  for (const first of ranks) {
    for (let width = 1; width <= groups[first].length; width++) {
      const body = [];
      const limit = width === 4 ? first : Math.max(first, 14);
      for (let last = first; last <= limit && groups[last].length >= width; last++) {
        body.push(...groups[last].slice(0, width));
        const span = last - first + 1;
        if (span > 1 && ((width === 1 && span < 5) || (width === 2 && span < 3))) continue;
        add(body.slice());
        if (width >= 3) {
          const need = width === 4 ? 2 : span;
          attach(body, first, last, 1, need);
          attach(body, first, last, 2, need);
        }
      }
    }
  }
  if (groups[16].length && groups[17].length) add([52, 53]);
  return moves;
}

// 用点数统计计算最少出牌手数。按最小点数组合，避免重复搜索同一拆法的不同出牌顺序。
function planner(moves) {
  const memo = new Map([[0, 0]]);
  const groups = Array.from({ length: 18 }, () => []);
  for (const move of moves) {
    groups[move.values[0]].push(move);
    memo.set(move.code, 1);
  }
  for (const group of groups) group.sort((a, b) => b.cards.length - a.cards.length);
  return function turns(code) {
    const known = memo.get(code);
    if (known !== undefined) return known;
    const count = r => Math.floor(code / weight[r]) % 5;
    const first = ranks.find(count);
    let best = Infinity;
    for (const move of groups[first]) {
      if (!move.values.every(r => move.counts[r] <= count(r))) continue;
      best = Math.min(best, 1 + turns(code - move.code));
      if (best === 2) break;
    }
    memo.set(code, best);
    return best;
  };
}

function kickerCost(move, counts) {
  const { play, values } = move;
  let bodyStart = play.key;
  let bodyEnd = play.key;
  if (play.type === "planeSingle" || play.type === "planePair") {
    const span = play.length / (play.type === "planeSingle" ? 4 : 5);
    bodyStart = play.key - span + 1;
  } else if (!["tripleSingle", "triplePair", "fourTwo", "fourPairs"].includes(play.type)) {
    return 0;
  }
  let penalty = 0;
  for (const r of values) {
    if (r >= bodyStart && r <= bodyEnd) continue;
    const n = move.counts[r];
    if (r === 17) penalty += 55;
    else if (r === 16) penalty += 45;
    else if (r === 15) penalty += 26 * n;
    else if (r === 14) penalty += 12 * n;
    else if (r === 13) penalty += 5 * n;
    else if (r === 12) penalty += 2.5 * n;
    else if (counts[r] === n && r <= 9) penalty -= 1.5;
  }
  return penalty;
}

function planHand(hand, previous) {
  const counts = countCards(hand);
  if (!counts || previous?.type === "rocket") return null;
  const moves = enumerate(hand);
  const valid = previous ? moves.filter(move => beats(move.play, previous)) : moves;
  if (!valid.length) return null;
  const full = encode(hand);
  const turns = planner(moves);
  function cost(move) {
    const { play, values } = move;
    move.left = turns(full - move.code);
    if (!move.left) return -1000;
    let score = 30 * move.left + play.key - play.length * 1.4;
    if (!previous && ["straight", "pairStraight", "plane", "planeSingle", "planePair",
      "tripleSingle", "triplePair"].includes(play.type)) score -= 4;
    if (play.type === "rocket") score += 120;
    if (play.type === "bomb") score += 95;
    if (counts[16] && counts[17] && play.type !== "rocket" && (move.counts[16] || move.counts[17])) {
      move.breaksPower = true;
      score += 145;
    }
    for (const r of values) {
      if (counts[r] > move.counts[r]) move.split = true;
      if (counts[r] === 4 && play.type !== "bomb") {
        move.breaksPower = true;
        score += move.counts[r] < 4 ? 125 : 70;
      } else if (counts[r] > move.counts[r]) {
        if (counts[r] === 3) score += r >= 13 ? 22 : 14;
        else score += r >= 14 ? 18 : 7;
      }
      if (r >= 15) score += (r - 14) * 5 * move.counts[r];
      else if (!previous && r === 14 && play.type === "single") score += 3;
      if (r > play.key) score += (r - play.key) * 0.5;
    }
    move.kickerPenalty = kickerCost(move, counts);
    score += move.kickerPenalty;
    return score;
  }
  for (const move of valid) move.score = cost(move);
  valid.sort((a, b) => a.score - b.score || a.play.key - b.play.key || a.code - b.code);
  return { options: valid, counts, moves, full, planTurns: turns, turns: turns(full) };
}

export function hints(hand, previous = null) {
  return planHand(hand, previous)?.options.map(move => move.cards) || [];
}

export function suggest(hand, previous = null, context) {
  const plan = planHand(hand, previous);
  if (!plan) return [];
  const { options, counts, turns, moves, full, planTurns } = plan;
  if (!context || !options[0].left) return options[0].cards;
  const unseen = counts.map((n, r) => (r < 3 ? 0 : r < 16 ? 4 : 1) - n);
  for (const card of context.played || []) unseen[rank(card)]--;
  return chooseMove(options, previous, context, unseen, turns, { counts, moves, full, planTurns })?.cards || [];
}

export function bid(hand) {
  const counts = countCards(hand);
  if (!counts) return 0;
  let strength = 3 * counts[17] + 2 * counts[16] + 1.5 * counts[15] + 0.5 * counts[14];
  if (counts[16] && counts[17]) strength += 3;
  for (const r of ranks) {
    if (counts[r] === 4) strength += 4;
    if (counts[r] === 3) strength += 0.5;
  }
  if (hand.length === 17) {
    const minTurns = planner(enumerate(hand))(encode(hand));
    if (minTurns <= 6) strength += 1.5;
    else if (minTurns === 7) strength += 0.75;
    else if (minTurns >= 11) strength -= 2.5;
    else if (minTurns >= 10) strength -= 1.5;
  }
  return strength >= 8 ? 3 : strength >= 6 ? 2 : strength >= 4 ? 1 : 0;
}
