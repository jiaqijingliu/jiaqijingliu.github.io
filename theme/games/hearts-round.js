import {
  CLUB_2, PASS_DIRECTIONS, SPADE_Q,
  choosePass, choosePlay, isHeart, legalPlays, sortHand, trickWinner,
} from "./hearts-rules.js";

// 座位按顺时针排列：0 你（南）、1 青禾（西/左）、2 阿岚（北/对家）、3 小舟（东/右）。
export class HeartsMatch {
  constructor({ random = Math.random, targetScore = 100 } = {}) {
    this.random = random;
    this.targetScore = targetScore;
    this.totals = [0, 0, 0, 0];
    this.handNumber = 0;
    this.startHand();
  }

  startHand() {
    this.handNumber++;
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    this.hands = [0, 1, 2, 3].map(i => deck.slice(13 * i, 13 * (i + 1)).sort(sortHand));
    this.passDir = PASS_DIRECTIONS[(this.handNumber - 1) % 4];
    this.phase = this.passDir === "hold" ? "play" : "pass";
    this.handPoints = [0, 0, 0, 0];
    this.handDelta = [0, 0, 0, 0];
    this.heartsBroken = false;
    this.trickIndex = 0;
    this.trick = [];
    this.lastTrick = null;
    this.pendingWinner = null;
    this.receivedCards = [];
    this.played = [];
    this.moonShooter = -1;
    this.turn = this.findClub2Holder();
    this.lastEvent = { type: "deal", passDir: this.passDir };
    this.standings = null;
  }

  findClub2Holder() {
    const idx = this.hands.findIndex(h => h.includes(CLUB_2));
    return idx >= 0 ? idx : 0;
  }

  passOffset() {
    if (this.passDir === "left") return 1;
    if (this.passDir === "right") return 3;
    if (this.passDir === "across") return 2;
    return 0;
  }

  submitPass(playerCards) {
    if (this.phase !== "pass") return false;
    if (!Array.isArray(playerCards) || playerCards.length !== 3 || new Set(playerCards).size !== 3) return false;
    if (playerCards.some(c => !this.hands[0].includes(c))) return false;

    const offset = this.passOffset();
    const outgoing = [
      playerCards.slice().sort(sortHand),
      choosePass(this.hands[1]),
      choosePass(this.hands[2]),
      choosePass(this.hands[3]),
    ];
    for (let s = 0; s < 4; s++) {
      this.hands[s] = this.hands[s].filter(c => !outgoing[s].includes(c));
    }
    for (let s = 0; s < 4; s++) {
      const dest = (s + offset) % 4;
      this.hands[dest].push(...outgoing[s]);
      this.hands[dest].sort(sortHand);
      if (dest === 0) this.receivedCards = outgoing[s].slice();
    }
    this.phase = "play";
    this.turn = this.findClub2Holder();
    this.lastEvent = { type: "pass", received: this.receivedCards.slice(), passDir: this.passDir };
    return true;
  }

  stateFor(seat = this.turn) {
    return {
      seat,
      trick: this.trick,
      trickIndex: this.trickIndex,
      heartsBroken: this.heartsBroken,
      played: this.played,
      handPoints: this.handPoints,
    };
  }

  legalFor(seat = this.turn) {
    if (this.phase !== "play" || seat !== this.turn) return [];
    return legalPlays(this.hands[seat], this.stateFor(seat));
  }

  play(card) {
    if (this.phase !== "play") return false;
    const seat = this.turn;
    const legal = this.legalFor(seat);
    if (!legal.includes(card)) return false;

    this.hands[seat] = this.hands[seat].filter(c => c !== card);
    if (seat === 0 && this.receivedCards.length) this.receivedCards = [];
    this.trick.push({ seat, card });
    this.played.push(card);

    let justBroke = false;
    if (!this.heartsBroken && isHeart(card)) {
      this.heartsBroken = true;
      justBroke = true;
    }
    this.lastEvent = {
      type: "play",
      seat,
      card,
      justBroke,
      droppedQueen: card === SPADE_Q,
    };

    if (this.trick.length === 4) {
      this.pendingWinner = trickWinner(this.trick);
      this.phase = "trickEnd";
    } else {
      this.turn = (seat + 1) % 4;
    }
    return true;
  }

  resolveTrick() {
    if (this.phase !== "trickEnd" || !this.pendingWinner) return false;
    const { seat: winner, points } = this.pendingWinner;
    this.handPoints[winner] += points;
    this.lastTrick = { entries: this.trick.slice(), winner, points };
    this.trick = [];
    this.pendingWinner = null;
    this.trickIndex++;
    this.lastEvent = { type: "collect", winner, points };

    if (this.trickIndex >= 13) {
      const moon = this.handPoints.findIndex(p => p === 26);
      this.moonShooter = moon;
      this.handDelta = moon >= 0
        ? [0, 1, 2, 3].map(s => (s === moon ? 0 : 26))
        : this.handPoints.slice();
      for (let s = 0; s < 4; s++) this.totals[s] += this.handDelta[s];
      const matchOver = this.totals.some(t => t >= this.targetScore);
      this.phase = matchOver ? "matchOver" : "handOver";
      this.standings = [0, 1, 2, 3]
        .map(s => ({ seat: s, total: this.totals[s], delta: this.handDelta[s] }))
        .sort((a, b) => a.total - b.total || a.seat - b.seat);
      for (const row of this.standings) {
        row.place = 1 + this.standings.filter(other => other.total < row.total).length;
      }
      this.lastEvent = { type: "handEnd", moon, matchOver, standings: this.standings };
    } else {
      this.phase = "play";
      this.turn = winner;
    }
    return true;
  }

  recommendPass() {
    return choosePass(this.hands[0]);
  }

  recommendPlay() {
    if (this.phase !== "play" || this.turn !== 0) return null;
    return choosePlay(this.hands[0], this.stateFor(0));
  }

  auto() {
    if (this.phase === "trickEnd") return this.resolveTrick();
    if (this.phase === "play") {
      const pick = choosePlay(this.hands[this.turn], this.stateFor(this.turn));
      return pick != null && this.play(pick);
    }
    return false;
  }
}
