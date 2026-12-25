import { beats, bid, classify, suggest } from "./landlord-rules.js";

const highFirst = (a, b) => b - a;

// 座位 0 是玩家，1 是右手边的下家，2 是左手边的上家。
export class Round {
  constructor(random = Math.random) {
    const deck = Array.from({ length: 54 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    this.hands = [0, 1, 2].map(i => deck.slice(17 * i, 17 * (i + 1)).sort(highFirst));
    this.reserve = deck.slice(51);
    this.phase = "bid";
    this.turn = 0;
    this.landlord = -1;
    this.base = 0;
    this.multiplier = 1;
    this.actions = ["", "", ""];
    this.played = [];
    this.moves = [0, 0, 0];
    this.last = null;
  }

  call(points) {
    if (this.phase !== "bid" || ![0, 1, 2, 3].includes(points) || (points && points <= this.base)) return false;
    if (points) {
      this.landlord = this.turn;
      this.base = points;
    }
    this.actions[this.turn] = points ? points + " 分" : "不叫";
    if (points < 3 && this.turn < 2) {
      this.turn++;
    } else if (this.base) {
      this.turn = this.landlord;
      this.hands[this.turn].push(...this.reserve);
      this.hands[this.turn].sort(highFirst);
      this.phase = "play";
      this.actions.fill("");
    } else {
      this.phase = "redeal";
    }
    return true;
  }

  // 上两家都过牌后，出牌权回到领出者，可以换任意牌型。
  play(cards) {
    if (this.phase !== "play") return false;
    const seat = this.turn;
    if (cards.length) {
      const play = classify(cards);
      if (!beats(play, this.last?.play) || cards.some(card => !this.hands[seat].includes(card))) return false;
      this.hands[seat] = this.hands[seat].filter(card => !cards.includes(card));
      this.last = { seat, play, cards: [...cards].sort(highFirst) };
      this.played.push(...cards);
      this.moves[seat]++;
      this.actions[seat] = play.name;
      if (play.type === "rocket" || play.type === "bomb") this.multiplier *= 2;
      if (!this.hands[seat].length) {
        this.finish();
        return true;
      }
    } else {
      if (!this.last) return false;
      this.actions[seat] = "不出";
    }
    this.turn = (seat + 1) % 3;
    if (this.turn === this.last.seat) {
      this.last = null;
      this.actions.fill("");
    }
    return true;
  }

  finish() {
    this.phase = "over";
    const soloWon = this.turn === this.landlord;
    const spring = soloWon
      ? this.moves.every((n, i) => i === this.landlord || n === 0)
      : this.moves[this.landlord] === 1;
    this.spring = spring ? (soloWon ? "春天" : "反春") : "";
    if (spring) this.multiplier *= 2;
    this.won = soloWon === (this.landlord === 0);
    this.score = this.base * this.multiplier * (this.landlord === 0 ? 2 : 1) * (this.won ? 1 : -1);
  }

  auto() {
    const hand = this.hands[this.turn];
    if (this.phase === "bid") {
      const points = bid(hand);
      return this.call(points > this.base ? points : 0);
    }
    if (this.phase !== "play") return false;
    const next = (this.turn + 1) % 3;
    const other = (this.turn + 2) % 3;
    const solo = this.turn === this.landlord;
    return this.play(suggest(hand, this.last?.play, {
      isLandlord: solo,
      played: this.played,
      otherCount: this.hands[other].length,
      otherIsEnemy: solo || other === this.landlord,
      ally: Boolean(this.last && !solo && this.last.seat !== this.landlord),
      lastCount: this.last ? this.hands[this.last.seat].length : 0,
      nextIsEnemy: solo || next === this.landlord,
      nextCount: this.hands[next].length,
    }));
  }
}
