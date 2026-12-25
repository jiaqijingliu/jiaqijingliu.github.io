import { hints } from "./landlord-rules.js";

const labels = {
  triple: "三张",
  tripleSingle: "三带一",
  triplePair: "三带一对",
  straight: "顺子",
  pairStraight: "连对",
  plane: "飞机",
  fourTwo: "四带二",
  bomb: "炸弹",
  rocket: "王炸",
  pass: "过",
  skip: "要不起",
  cantBeat: "管不上",
  dont: "不要",
  passEn: "Pass",
  beat: "大你",
  press: "管上",
  crush: "压死",
  b0: "不叫",
  b1: "一分",
  b2: "两分",
  b3: "三分",
  no: "不出",
  fourPairs: "四带两对",
  warn1: "就剩一张",
  warn2: "就剩两张",
};
const ranks = ["J", "Q", "K", "A", "2", "小王", "大王"];
const voluntaryPass = ["dont", "passEn", "pass", "no"];
const forcedPass = ["cantBeat", "dont", "skip", "passEn"];
const followCalls = ["press", "beat", "crush"];

export function callFor(previous, game) {
  const { seat, last } = previous;
  const step = (game.moves?.[seat] || 0) + (game.played?.length || 0);
  const left = game.phase === "play" ? game.hands?.[seat]?.length : null;
  const warn = left === 1 ? "warn1" : left === 2 ? "warn2" : null;
  let line;
  if (previous.phase === "bid") {
    line = "b" + (game.base > previous.base ? game.base : 0);
    return { seat, line, text: labels[line] };
  }
  if (game.last === last || !game.last) {
    // 过牌可能是让队友先走，也可能是真的管不上，按轮次切换不同口语表达。
    if (!hints(game.hands[seat], last.play).length) line = forcedPass[step % forcedPass.length];
    else line = voluntaryPass[step % voluntaryPass.length];
    return { seat, line, text: labels[line] };
  }
  const { type, key } = game.last.play;
  const rank = key < 11 ? key : ranks[key - 11];
  if (type === "pair") {
    if (last && key < 15 && step % 3 === 1) line = key >= 13 ? "crush" : "press";
    else return { seat, line: "p" + key, text: "对" + rank, warn };
  } else if (type === "single") {
    if (last && game.moves[seat] % 2 === 0 && key < 16) {
      const idx = (Math.floor(game.moves[seat] / 2) + (game.played?.length || 0)) % followCalls.length;
      line = followCalls[idx];
    } else return { seat, line: "s" + key, text: String(rank), warn };
  } else if (last && ["triple", "tripleSingle", "triplePair", "straight", "pairStraight"].includes(type) &&
      step % 4 === 0) {
    line = key >= 13 ? "crush" : "press";
  } else {
    line = type.startsWith("plane") ? "plane" : type;
  }
  return { seat, line, text: labels[line], warn };
}
