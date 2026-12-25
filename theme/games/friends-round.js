import {
  baseCard, beats, classify, highFirst, isJoker,
  recommendFriendCard, shortCardName, shouldBidDealer, suggest,
} from "./friends-rules.js";

// 四人两副牌找朋友：座位 0 玩家（南）、1 小舟（东）、2 阿岚（北）、3 青禾（西），逆时针轮转。
export class FriendsRound {
  constructor({ random = Math.random, starter = 0 } = {}) {
    const deck = Array.from({ length: 108 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    this.hands = [0, 1, 2, 3].map(i => deck.slice(27 * i, 27 * (i + 1)).sort(highFirst));
    this.phase = "bid";
    this.starter = ((starter % 4) + 4) % 4;
    this.turn = this.starter;
    this.bidPasses = 0;
    this.dealer = -1;
    this.forcedDealer = false;
    this.friendBase = -1;
    this.partner = -1;
    this.isSolo = false;
    this.revealed = "hidden";
    this.dealerFriendPlayed = 0;
    this.multiplier = 1;
    this.last = null;
    this.passesSinceLast = 0;
    this.played = [];
    this.actions = ["", "", "", ""];
    this.finished = [];
    this.revealEvent = null;
    this.lastEvent = null;
    this.result = null;
  }

  bidDealer(want) {
    if (this.phase !== "bid") return false;
    const seat = this.turn;
    this.revealEvent = null;
    if (want) {
      this.dealer = seat;
      this.actions[seat] = "抢庄";
      this.phase = "call";
      this.turn = seat;
      this.lastEvent = { type: "bid", seat, want: true };
      return true;
    }
    this.actions[seat] = "不抢";
    this.bidPasses++;
    this.lastEvent = { type: "bid", seat, want: false };
    if (this.bidPasses >= 4) {
      this.dealer = this.starter;
      this.forcedDealer = true;
      this.phase = "call";
      this.turn = this.dealer;
      this.actions[this.dealer] = "默认坐庄";
    } else {
      this.turn = (seat + 1) % 4;
    }
    return true;
  }

  callFriend(cardId) {
    if (this.phase !== "call") return false;
    const dealerHand = this.hands[this.dealer];
    if (!Number.isInteger(cardId) || isJoker(cardId) || !dealerHand.includes(cardId)) return false;
    const b = baseCard(cardId);
    this.friendBase = b;
    const copies = dealerHand.filter(c => baseCard(c) === b).length;
    if (copies >= 2) {
      this.isSolo = true;
      this.partner = -1;
    } else {
      this.isSolo = false;
      this.partner = [0, 1, 2, 3].find(s => s !== this.dealer && this.hands[s].some(c => baseCard(c) === b));
    }
    this.phase = "play";
    this.turn = this.dealer;
    this.actions = ["", "", "", ""];
    this.actions[this.dealer] = "叫 " + shortCardName(b);
    this.lastEvent = { type: "call", seat: this.dealer, friendBase: b };
    return true;
  }

  nextActive(from) {
    for (let step = 1; step <= 4; step++) {
      const s = (from + step) % 4;
      if (this.hands[s].length > 0) return s;
    }
    return -1;
  }

  play(cards) {
    if (this.phase !== "play") return false;
    const seat = this.turn;
    if (!this.hands[seat].length) return false;
    this.revealEvent = null;

    if (cards.length) {
      const play = classify(cards);
      if (!beats(play, this.last?.play) || cards.some(c => !this.hands[seat].includes(c))) return false;
      const sorted = [...cards].sort(highFirst);
      this.hands[seat] = this.hands[seat].filter(c => !cards.includes(c));
      this.last = { seat, play, cards: sorted };
      this.passesSinceLast = 0;
      this.played.push(...sorted);
      this.actions[seat] = play.name;

      const isRocket = play.type === "rocket" || play.type === "kingBomb";
      if (isRocket) this.multiplier *= play.length >= 3 ? 4 : 2;
      else if (play.type === "bomb") this.multiplier *= play.length >= 6 ? 4 : 2;

      const friendHits = sorted.filter(c => baseCard(c) === this.friendBase).length;
      if (friendHits > 0 && this.revealed === "hidden") {
        if (seat === this.dealer) {
          this.dealerFriendPlayed += friendHits;
          if (this.dealerFriendPlayed >= 2) {
            this.revealed = "solo";
            this.revealEvent = { type: "solo", seat: this.dealer };
          }
        } else if (seat === this.partner) {
          this.revealed = "partner";
          this.revealEvent = { type: "partner", seat };
        }
      }

      this.lastEvent = {
        type: "play",
        seat,
        play,
        special: isRocket ? "rocket" : play.type === "bomb" ? "bomb"
          : play.type.startsWith("plane") ? "plane" : null,
      };

      if (!this.hands[seat].length) {
        this.finished.push(seat);
        this.actions[seat] = ["头游", "二游", "三游"][this.finished.length - 1] || "已出完";
        if (this.shouldEnd()) {
          this.finish();
          return true;
        }
      }
      this.turn = this.nextActive(seat);
      return true;
    }

    if (!this.last) return false;
    this.actions[seat] = "不出";
    this.passesSinceLast++;
    this.lastEvent = { type: "pass", seat };

    const activeOthers = [0, 1, 2, 3].filter(s => s !== this.last.seat && this.hands[s].length > 0).length;
    if (this.passesSinceLast >= activeOthers) {
      const winner = this.last.seat;
      this.last = null;
      this.passesSinceLast = 0;
      for (let s = 0; s < 4; s++) {
        if (this.hands[s].length > 0) this.actions[s] = "";
      }
      this.turn = this.hands[winner].length > 0 ? winner : this.nextActive(winner);
    } else {
      this.turn = this.nextActive(seat);
    }
    return true;
  }

  shouldEnd() {
    if (this.isSolo) return this.finished.length >= 1;
    const isDealerSide = s => s === this.dealer || s === this.partner;
    const dealerDone = this.finished.filter(isDealerSide).length;
    const otherDone = this.finished.length - dealerDone;
    return dealerDone >= 2 || otherDone >= 2;
  }

  finish() {
    this.phase = "over";
    this.revealed = this.isSolo ? "solo" : "partner";
    const deltas = [0, 0, 0, 0];
    let tag, summary;

    if (this.isSolo) {
      const unit = 3 * this.multiplier;
      const dealerWon = this.finished[0] === this.dealer;
      for (let s = 0; s < 4; s++) {
        deltas[s] = s === this.dealer ? (dealerWon ? unit * 3 : -unit * 3) : (dealerWon ? -unit : unit);
      }
      tag = dealerWon ? "独打大胜" : "围剿成功";
      summary = dealerWon ? "庄家 1 打 3 抢先出完" : "闲家联手阻击庄家独打";
    } else {
      const isDealerSide = s => s === this.dealer || s === this.partner;
      const firstSide = isDealerSide(this.finished[0]);
      if (this.finished.length === 2) {
        const unit = 4 * this.multiplier;
        for (let s = 0; s < 4; s++) deltas[s] = isDealerSide(s) === firstSide ? unit : -unit;
        tag = "双扣大胜";
        summary = (firstSide ? "庄家与朋友" : "两名闲家") + "包揽头游和二游";
      } else {
        const thirdSide = isDealerSide(this.finished[2]);
        if (thirdSide === firstSide) {
          const unit = 2 * this.multiplier;
          for (let s = 0; s < 4; s++) deltas[s] = isDealerSide(s) === firstSide ? unit : -unit;
          tag = "单扣获胜";
          summary = (firstSide ? "庄家与朋友" : "两名闲家") + "拿下头游与三游";
        } else {
          tag = "平扣和局";
          summary = "头游与末游同队，双方平分秋色";
        }
      }
    }

    const playerDelta = deltas[0];
    const playerOutcome = playerDelta > 0 ? "win" : playerDelta < 0 ? "lose" : "draw";
    this.result = { tag, summary, deltas, playerDelta, playerOutcome };
  }

  // 返回某个座位视角下的公开/自知角色（玩家自己如果是暗队友会知道自己身份，但桌面他人不可见）。
  knownRoleFor(seat, viewer = 0) {
    if (seat === this.dealer) return "庄家";
    if (this.revealed === "solo") return "闲家";
    if (this.revealed === "partner") return seat === this.partner ? "队友" : "闲家";
    if (seat === viewer && seat === this.partner) return "暗队友";
    return "";
  }

  auto() {
    const seat = this.turn;
    if (this.phase === "bid") {
      return this.bidDealer(shouldBidDealer(this.hands[seat]));
    }
    if (this.phase === "call") {
      const pick = recommendFriendCard(this.hands[seat], { allowSolo: true });
      return this.callFriend(pick);
    }
    if (this.phase === "play") {
      const move = suggest(this.hands[seat], this.last?.play || null, {
        seat,
        dealer: this.dealer,
        friendBase: this.friendBase,
        revealed: this.revealed,
        partner: this.revealed === "partner" ? this.partner : -1,
        lastSeat: this.last?.seat ?? null,
        counts: this.hands.map(h => h.length),
        played: this.played,
      });
      return this.play(move);
    }
    return false;
  }
}
