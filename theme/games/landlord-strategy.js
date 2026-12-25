// 只使用自己的可选出法和公开信息。unseen 是牌堆扣除手牌、已打出牌后的各点数总量。
const explosive = play => play.type === "bomb" || play.type === "rocket";
const comboTypes = new Set([
  "straight", "pairStraight", "plane", "planeSingle", "planePair", "triple", "tripleSingle", "triplePair",
]);

function hasHigherRun(unseen, key, span, width) {
  for (let end = key + 1; end <= 14; end++) {
    let ok = true;
    for (let r = end - span + 1; r <= end; r++) {
      if (r < 3 || unseen[r] < width) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

// 把所有未见牌都算作对方可能持有的牌，只有确认对手接不住时才按稳拿出牌权处理。
function canHold(play, unseen, largest) {
  if (play.type === "rocket") return true;
  if (largest >= 2 && unseen[16] && unseen[17]) return false;
  if (largest >= 4 && unseen.includes(4, play.type === "bomb" ? play.key + 1 : 3)) return false;
  if (largest < play.length) return true;
  switch (play.type) {
    case "single": return !unseen.slice(play.key + 1).some(n => n >= 1);
    case "pair": return !unseen.slice(play.key + 1).some(n => n >= 2);
    case "triple":
    case "tripleSingle":
    case "triplePair":
      return !unseen.slice(play.key + 1).some(n => n >= 3);
    case "fourTwo":
    case "fourPairs":
    case "bomb":
      return !unseen.slice(play.key + 1).some(n => n >= 4);
    case "straight":
      return !hasHigherRun(unseen, play.key, play.length, 1);
    case "pairStraight":
      return !hasHigherRun(unseen, play.key, play.length / 2, 2);
    case "plane":
    case "planeSingle":
    case "planePair": {
      const unit = play.type === "plane" ? 3 : play.type === "planeSingle" ? 4 : 5;
      return !hasHigherRun(unseen, play.key, play.length / unit, 3);
    }
    default: return false;
  }
}

// 检查 3 手必胜链：当前出稳赢大牌后，剩余 2 手中仍有一手稳赢大牌可衔接出完。
function findSweep(options, holds, hand) {
  const quick = options.find(m => m.left === 1 && holds(m.play));
  if (quick) return quick;
  if (!hand?.moves || !hand.planTurns) return null;
  for (const m of options) {
    if (m.left !== 2 || !holds(m.play)) continue;
    const remCode = hand.full - m.code;
    const remCounts = hand.counts.map((n, r) => n - m.counts[r]);
    for (const next of hand.moves) {
      if (!holds(next.play)) continue;
      if (!next.values.every(r => next.counts[r] <= remCounts[r])) continue;
      if (hand.planTurns(remCode - next.code) === 1) return m;
    }
  }
  return null;
}

export function chooseMove(options, previous, context, unseen, turns, hand) {
  const { nextIsEnemy, nextCount, otherIsEnemy, otherCount, ally, lastCount, isLandlord } = context;
  const first = options[0];
  const enemies = [nextIsEnemy && nextCount, otherIsEnemy && otherCount].filter(Boolean);
  const largest = enemies.length ? Math.max(...enemies) : 20;
  const enemyMin = enemies.length ? Math.min(...enemies) : 20;
  const holds = play => canHold(play, unseen, largest);
  const urgent = enemies.some(n => n <= 2);
  const clean = options.filter(m => !explosive(m.play) && !m.breaksPower);

  // 1. 必胜链：能稳稳封住并在 1–2 手内走完，果断抢权收尾（包括先扔王炸/炸弹再走整手）。
  const sweep = findSweep(options, holds, hand);
  if (sweep) return sweep;

  // 2. 地主已经过牌，自己也过就能把出牌权稳稳留给队友。
  if (previous && ally && nextIsEnemy === false) return null;

  // 3. 自由领出
  if (!previous) {
    // 下家是队友且只剩 1–2 张，优先递小牌送队友直接走完。
    if (nextIsEnemy === false && nextCount <= 2) {
      const targetType = nextCount === 1 ? "single" : "pair";
      const give = options.find(m => m.play.type === targetType && m.play.key <= 11 && !m.breaksPower) ||
        options.find(m => m.play.type === targetType && m.play.key <= 13 && !m.breaksPower);
      if (give) return give;
    }
    if (urgent) {
      // 对手报单或报双：避开对手恰好能一手接走的张数，或用绝对大牌领出。
      const safe = clean.find(m => !enemies.includes(m.play.length) || holds(m.play)) ||
        options.find(m => !explosive(m.play) && (!enemies.includes(m.play.length) || holds(m.play)));
      if (safe) return safe;
      // 被迫出危险张数时，优先顶出绝对大牌或最大单/对，不给对手送小牌。
      const same = options.filter(m => !explosive(m.play));
      return same.find(m => holds(m.play)) ||
        same.sort((a, b) => b.play.key - a.play.key)[0] || first;
    }
    const baseLead = clean[0] || first;
    // 地主上家（守门员）：尽量先走组合牌或中大张顶牌，少给下家地主白送 3–6 小单牌。
    if (isLandlord === false && nextIsEnemy && !otherIsEnemy && turns >= 3 &&
        baseLead.play.type === "single" && baseLead.play.key <= 7) {
      const combo = clean.find(m => comboTypes.has(m.play.type) && m.left <= baseLead.left && m.kickerPenalty <= 8);
      if (combo) return combo;
      const blocker = clean.find(m => m.play.type === "single" && m.play.key >= 10 && m.play.key <= 13 &&
        !m.split && m.left <= baseLead.left) ||
        clean.find(m => m.play.type === "single" && m.play.key === 9 && !m.split && m.left <= baseLead.left);
      if (blocker) return blocker;
    }
    // 常规领牌：手数还多时优先出低中组合牌，避免白白把王和 2 领出去。
    if (turns >= 3 && baseLead.play.key >= 15 && baseLead.play.type === "single") {
      const gentler = clean.find(m => m.play.key < 15 && m.left <= baseLead.left);
      if (gentler) return gentler;
    }
    return baseLead;
  }

  // 4. 对手报单、报双时的紧急拦截：已经由队友封住的牌不再压。
  if (previous.length <= 2 && enemies.includes(previous.length)) {
    if (ally && holds(previous)) return null;
    const same = options.filter(m => !explosive(m.play));
    const bestBlock = same.find(m => holds(m.play)) ||
      same.sort((a, b) => b.play.key - a.play.key)[0];
    if (bestBlock) return bestBlock;
    // 队友已经出了 K 及以上大牌挡住时不必急交炸弹；否则为了防输必须炸。
    if (ally && previous.key >= 13) return null;
    return first;
  }

  // 5. 队友刚出牌，且下家是地主：判断该让牌还是帮垫/顶牌。
  if (ally) {
    if (lastCount <= 2 || holds(previous) || previous.key > 9 ||
        !["single", "pair"].includes(previous.type)) return null;
    const maxKey = nextCount <= 5 ? 13 : 11;
    return clean.find(m => m.play.type === previous.type && m.play.key <= maxKey &&
      !m.split && m.left < turns) || null;
  }

  // 6. 对手出牌：按局势紧迫程度决定是否出炸弹、拆牌或战略让牌。
  const danger = enemyMin <= 5 || (lastCount <= 6 && previous.length >= 4);
  const nonExplosive = options.filter(m => !explosive(m.play));
  const cand = clean[0] || nonExplosive.find(m => !m.breaksPower);

  if (danger) {
    if (cand && cand.left <= turns) return cand;
    const decent = nonExplosive.find(m => !m.breaksPower && m.left <= turns + 1);
    if (decent) return decent;
    // 对手只剩 3 张以内，或残局打出大牌型即将走完，果断交炸弹/王炸拦截！
    if (enemyMin <= 3 || (lastCount <= 4 && (previous.length >= 3 || previous.key >= 12)) || turns <= 3) {
      return options.find(m => m.play.type === "bomb") ||
        options.find(m => m.play.type === "rocket") || nonExplosive[0] || first;
    }
    return nonExplosive[0] || null;
  }

  // 常规中盘跟牌：没有不动炸弹的跟法就果断过。
  if (!cand) return null;
  // 绝不为中盘普通跟牌打碎顺子/三张导致总手数反而增加。
  if (cand.left > turns) return null;
  // 拆大对（AA / 22）或拆三张且手数没减少时，中盘尽量忍一手保护牌型。
  if (cand.split && cand.left >= turns) {
    const r = cand.play.key;
    const rawCount = hand?.counts?.[r] || 0;
    if (rawCount >= 3 && turns >= 4 && enemyMin >= 7) return null;
    if (rawCount === 2 && r >= 14 && turns >= 4 && enemyMin >= 7 && previous.key <= 12) return null;
  }
  // 农民开局不拿大小王硬砸对手的小单牌。
  if (isLandlord === false && cand.play.type === "single" && cand.play.key >= 16 &&
      previous.key <= 10 && turns >= 5 && enemyMin >= 9) {
    return null;
  }
  return cand;
}
