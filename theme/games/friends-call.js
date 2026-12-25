import { calls } from "./landlord-audio.js";
import voiceUrl from "./landlord-voice.mp3";
import friendsUrl from "./friends-voice.mp3";
import { rank, suit } from "./friends-rules.js";

export const voiceUrls = [voiceUrl, friendsUrl];

// 找朋友专用报牌，起点和长度均为毫秒。普通牌型沿用原牌桌的分角色录音。
const extra = {
  bid: [50, 680], skip: [810, 600],
  three: [1490, 820], four: [2390, 860],
  suits: [[3330, 770], [4180, 740], [5000, 810], [5890, 770]],
  solo: [6740, 740], partner: [7560, 910],
  singleWin: [8550, 730], doubleWin: [9360, 790], draw: [10230, 760],
  soloWin: [11070, 990], soloLost: [12140, 1020],
};

export function friendCalls(game) {
  const { seat, type, play, want } = game.lastEvent;
  const bank = calls[seat] ?? calls[0];
  const rate = seat === 3 ? .92 : 1;
  const line = key => ({ cue: bank[key], rate });
  const announce = cue => ({ file: 1, cue, rate: 1.08 });
  if (type === "bid") return [announce(want ? extra.bid : extra.skip)];
  if (type === "call") {
    return [announce(extra.suits[suit(game.friendBase)]), line("s" + rank(game.friendBase))];
  }
  if (type === "pass") return [line(["pass", "no", "dont"][(seat + game.played.length) % 3])];
  if (type !== "play") return [];

  let first;
  if (play.type === "kingBomb") first = announce(extra.four);
  else if (play.type === "rocket" && play.length === 3) first = announce(extra.three);
  else if (play.type === "single") first = line("s" + play.key);
  else if (play.type === "pair") first = line("p" + play.key);
  else first = line(play.type.startsWith("plane") ? "plane" : play.type);

  if (game.result) {
    const outcome = game.isSolo
      ? (game.finished[0] === game.dealer ? extra.soloWin : extra.soloLost)
      : game.result.playerOutcome === "draw" ? extra.draw
        : game.finished.length === 2 ? extra.doubleWin : extra.singleWin;
    return [first, announce(outcome)];
  }
  if (game.revealEvent) return [first, announce(extra[game.revealEvent.type])];
  const count = game.hands[seat].length;
  return count === 1 || count === 2 ? [first, line("warn" + count)] : [first];
}
