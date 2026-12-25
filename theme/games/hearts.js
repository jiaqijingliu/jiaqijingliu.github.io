import { bindFullscreen } from "../scripts/fullscreen.js";
import { createCardView, createDeckArt } from "./card-deck.js";
import { createTableSound } from "./card-sound.js";
import {
  SPADE_Q, cardName, isHeart, rank, shortCardName, suit,
} from "./hearts-rules.js";
import { HeartsMatch } from "./hearts-round.js";

const NAMES = ["你", "青禾", "阿岚", "小舟"];
const PASS_TEXT = {
  left: "向左传 3 张 → 青禾",
  right: "向右传 3 张 → 小舟",
  across: "向对面传 3 张 → 阿岚",
  hold: "本局不传牌",
};
const PASS_SHORT = {
  left: "向左传牌",
  right: "向右传牌",
  across: "对家传牌",
  hold: "不传牌",
};
const STATS_KEY = "stayin:hearts:stats";

function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
    if (raw && Number.isFinite(raw.wins) && Number.isFinite(raw.matches) && Number.isFinite(raw.moons)) return raw;
  } catch {}
  return { wins: 0, matches: 0, moons: 0 };
}

function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
}

export function mount(root, signal) {
  root.prepend(createDeckArt("ht", {
    outer: "#691933",
    inner: "#942b4c",
    center: "#521228",
    gold: "#f6c98e",
    emblem: "heart",
  }));

  const audio = createTableSound(root, signal, "hearts");
  const compact = matchMedia("(max-width: 560px) and (min-height: 581px), (max-width: 499px)");
  const find = selector => root.querySelector(selector);
  const action = key => find('[data-action="' + key + '"]');

  const hand = find("[data-hand]");
  const compass = find("[data-compass]");
  const scoreboard = find("[data-scoreboard]");
  const caption = find("[data-caption]");
  const status = find(".ht-status");
  const rulesDialog = find('[data-dialog="rules"]');
  const lastDialog = find('[data-dialog="last-trick"]');

  bindFullscreen(root, action("fullscreen"), { signal, fitWindow: true });

  const stats = loadStats();
  const passSelected = new Set();
  let playSelected = null;
  let game, timer, dragging, recordedMatch = false;

  const isDialogOpen = () => rulesDialog.open || lastDialog.open;
  const canPass = () => game.phase === "pass";
  const canPlay = () => game.phase === "play" && game.turn === 0;

  function makeCard(id, interactive, { isNew = false } = {}) {
    const badge = isNew ? "新" : "";
    const el = createCardView({
      id,
      prefix: "ht",
      suit: suit(id),
      rankValue: rank(id),
      interactive,
      badge,
      ariaExtra: isNew ? "刚收到" : (id === SPADE_Q ? "罚 13 分" : ""),
    });
    if (isNew) el.classList.add("is-marked");
    return el;
  }

  function renderHand() {
    const cards = game.hands[0];
    const split = compact.matches && cards.length > 8;
    const perRow = split ? Math.ceil(cards.length / 2) : cards.length;
    const newSet = new Set(game.receivedCards);
    const key = [split, ...game.receivedCards, ...cards].join(",");
    if (hand.dataset.layout !== key) {
      hand.dataset.layout = key;
      hand.replaceChildren();
      for (let start = 0; start < cards.length; start += perRow) {
        const row = document.createElement("div");
        row.className = "cg-row";
        row.append(...cards.slice(start, start + perRow).map(id => makeCard(id, true, { isNew: newSet.has(id) })));
        hand.append(row);
      }
    }

    const legal = canPlay() ? new Set(game.legalFor(0)) : null;
    for (const card of hand.querySelectorAll("button")) {
      const id = +card.dataset.card;
      if (canPass()) {
        card.disabled = false;
        card.classList.remove("is-dimmed");
      } else if (canPlay()) {
        const ok = legal.has(id);
        card.disabled = !ok;
        card.classList.toggle("is-dimmed", !ok);
      } else {
        card.disabled = true;
        card.classList.remove("is-dimmed");
      }
    }
    showSelection();
  }

  function showSelection() {
    const selEl = find("[data-selection]");
    if (canPass()) {
      for (const card of hand.querySelectorAll("button")) {
        card.setAttribute("aria-pressed", String(passSelected.has(+card.dataset.card)));
      }
      selEl.textContent = `已选 ${passSelected.size} / 3 张传牌`;
      action("clear").disabled = passSelected.size === 0;
      action("confirm-pass").disabled = passSelected.size !== 3;
      return;
    }
    for (const card of hand.querySelectorAll("button")) {
      card.setAttribute("aria-pressed", String(+card.dataset.card === playSelected));
    }
    if (canPlay() && playSelected != null) {
      selEl.textContent = `已选 ${shortCardName(playSelected)}`;
    } else {
      selEl.textContent = "";
    }
    action("play").disabled = !canPlay() || playSelected == null;
  }

  function renderCompass() {
    const showBoard = game.phase === "handOver" || game.phase === "matchOver";
    compass.hidden = showBoard;
    scoreboard.hidden = !showBoard;

    if (showBoard) {
      renderScoreboard();
      return;
    }

    const bySeat = new Map(game.trick.map(entry => [entry.seat, entry.card]));
    const winSeat = game.phase === "trickEnd" ? game.pendingWinner?.seat : -1;
    const winHasPts = game.phase === "trickEnd" && (game.pendingWinner?.points || 0) > 0;

    for (const slot of compass.querySelectorAll("[data-slot]")) {
      const seat = +slot.dataset.slot;
      const box = slot.querySelector(".ht-slot-card");
      const card = bySeat.get(seat);
      slot.classList.toggle("is-filled", card != null);
      slot.classList.toggle("is-winner", seat === winSeat);
      slot.classList.toggle("is-penalty", seat === winSeat && winHasPts);
      const layoutKey = card == null ? "" : String(card);
      if (box.dataset.cardKey !== layoutKey) {
        box.dataset.cardKey = layoutKey;
        box.replaceChildren();
        if (card != null) box.append(makeCard(card, false));
      }
    }
  }

  function renderScoreboard() {
    const rows = game.standings || [];
    const moon = game.moonShooter;
    scoreboard.innerHTML = `
      <div class="ht-sb-head">
        <span>名次</span><span>玩家</span><span>本局</span><span>总分</span>
      </div>
      ${rows.map(row => `
        <div class="ht-sb-row${row.seat === 0 ? " is-me" : ""}${moon === row.seat ? " is-moon" : ""}">
          <span>#${row.place}</span>
          <strong>${NAMES[row.seat]}${moon === row.seat ? " · 全收月亮" : ""}</strong>
          <span>${row.delta ? "+" + row.delta : "0"}</span>
          <b>${row.total}</b>
        </div>
      `).join("")}
    `;
  }

  function renderLastTrickModal() {
    if (!game.lastTrick) return;
    const { entries, winner, points } = game.lastTrick;
    find("[data-last-summary]").textContent =
      `${NAMES[winner]}收下上一墩${points ? `（罚 ${points} 分）` : "（无罚分）"}`;
    const grid = find("[data-last-grid]");
    grid.replaceChildren();
    for (const entry of entries) {
      const item = document.createElement("div");
      item.className = "ht-last-item" + (entry.seat === winner ? " is-winner" : "");
      const tag = document.createElement("span");
      tag.textContent = NAMES[entry.seat] + (entry.seat === winner ? " · 收墩" : "");
      item.append(tag, makeCard(entry.card, false));
      grid.append(item);
    }
  }

  function describe() {
    const { phase, turn, passDir, trick, trickIndex, pendingWinner, moonShooter, standings } = game;
    if (phase === "pass") {
      return [
        PASS_TEXT[passDir],
        "选出 3 张牌传出，避开黑桃 Q 和高红桃，或尝试造缺门",
      ];
    }
    if (phase === "trickEnd" && pendingWinner) {
      const who = NAMES[pendingWinner.seat];
      const pts = pendingWinner.points;
      return [
        `${who}收下第 ${trickIndex + 1} 墩` + (pts ? ` · +${pts} 分` : " · 安全"),
        pts >= 13 ? "黑桃 Q 落袋，吃下重罚！" : pts > 0 ? `本墩包含 ${pts} 分红桃` : "本墩没有罚分",
      ];
    }
    if (phase === "handOver") {
      const myDelta = game.handDelta[0];
      if (moonShooter >= 0) {
        return [
          moonShooter === 0 ? "你全收月亮！本局 0 分" : `${NAMES[moonShooter]}全收月亮！`,
          moonShooter === 0 ? "三名对手各罚 26 分，气势如虹" : "其余三家各罚 26 分，点击继续下一局",
        ];
      }
      return [
        `第 ${game.handNumber} 局结束 · 你本局 ${myDelta} 分`,
        `当前总分 ${game.totals[0]} 分（满 ${game.targetScore} 分结束整场）`,
      ];
    }
    if (phase === "matchOver") {
      const myRank = standings.find(r => r.seat === 0).place;
      const winners = standings.filter(r => r.place === 1).map(r => NAMES[r.seat]);
      const rec = ` · 累计 ${stats.wins}/${stats.matches} 场夺冠` + (stats.moons ? ` · 全收 ${stats.moons} 次` : "");
      return [
        myRank === 1 ? `恭喜夺冠！总分 ${game.totals[0]} 分` : `本场结束 · 你获得第 ${myRank} 名`,
        `${winners.join("、")}${winners.length > 1 ? "并列" : "获得"}冠军（${standings[0].total} 分）${rec}`,
      ];
    }
    if (turn === 0) {
      if (!trick.length) {
        if (trickIndex === 0) return ["轮到你领出", "你持有梅花 2（♣2），首墩必须先出梅花 2"];
        if (!game.heartsBroken && game.hands[0].every(isHeart)) {
          return ["轮到你领出", "手里只剩红桃，可以直接领出红桃"];
        }
        return ["轮到你领出", game.heartsBroken ? "红桃已破冰，可领出任意花色" : "红桃尚未破冰，请领出非红桃花色"];
      }
      const lead = shortCardName(trick[0].card);
      if (!game.hands[0].some(c => suit(c) === suit(trick[0].card))) {
        const safeOnly = trickIndex === 0 && game.legalFor(0).length < game.hands[0].length;
        return ["轮到你垫牌", `没有 ${lead} 的同花色牌，` + (safeOnly ? "首墩请垫无罚分的牌" : "可以垫任意牌")];
      }
      return ["轮到你跟牌", `本墩首家领出 ${lead}，有同花色必须跟牌`];
    }
    return [
      `${NAMES[turn]}正在出牌`,
      game.lastEvent?.justBroke ? "红桃刚刚破冰！" : `第 ${trickIndex + 1} / 13 墩进行中…`,
    ];
  }

  function schedule(delay = 650) {
    clearTimeout(timer);
    if (signal.aborted || isDialogOpen()) return;
    if (game.phase === "trickEnd") {
      timer = setTimeout(() => {
        if (game.resolveTrick()) refresh(true);
      }, 950);
      return;
    }
    if (game.phase === "play" && game.turn !== 0) {
      timer = setTimeout(() => {
        if (game.auto()) refresh(true);
      }, delay);
    }
  }

  function refresh(fromMove = false) {
    playSelected = null;
    dragging = null;
    if (!canPass()) passSelected.clear();

    const { phase, turn, handNumber, passDir, trickIndex, heartsBroken, totals, hands } = game;
    // 全收月亮后按结算分显示，和中央的排名表一致。
    const handPoints = game.standings ? game.handDelta : game.handPoints;

    if (phase === "matchOver" && !recordedMatch) {
      recordedMatch = true;
      stats.matches++;
      if (game.totals[0] === game.standings[0].total) stats.wins++;
      saveStats(stats);
    }
    if ((phase === "handOver" || phase === "matchOver") && game.moonShooter === 0 && fromMove) {
      stats.moons++;
      saveStats(stats);
    }

    root.dataset.phase = phase;
    root.dataset.turn = String(turn);
    find("[data-hand-label]").textContent = `第 ${handNumber} 局 · ${PASS_SHORT[passDir]}`;
    find("[data-trick-label]").textContent = phase === "pass"
      ? "等待传牌"
      : `第 ${Math.min(13, trickIndex + 1)} / 13 墩`;
    const brokenPill = find("[data-broken-pill]");
    brokenPill.textContent = heartsBroken ? "红桃已破 ♥" : "红桃未破";
    brokenPill.dataset.broken = String(heartsBroken);

    const myHandPts = find("[data-my-hand-pts]");
    myHandPts.textContent = `本局 ${handPoints[0]} 分`;
    myHandPts.dataset.hot = String(handPoints[0] > 0);
    find("[data-my-total]").textContent = `总 ${totals[0]} 分`;
    find("[data-size]").textContent = hands[0].length + " 张";

    for (const seatEl of root.querySelectorAll("[data-seat]")) {
      const id = +seatEl.dataset.seat;
      const ptsEl = seatEl.querySelector("[data-hand-pts]");
      ptsEl.textContent = handPoints[id] ? "+" + handPoints[id] : "0";
      ptsEl.dataset.hot = String(handPoints[id] > 0);
      seatEl.querySelector("[data-total]").textContent = `总 ${totals[id]} 分`;
      seatEl.querySelector("[data-count]").textContent = `${hands[id].length} 张`;
      seatEl.classList.toggle("is-current", phase === "play" && turn === id);
      seatEl.classList.toggle("is-winner", phase === "trickEnd" && game.pendingWinner?.seat === id);
    }

    [caption.textContent, status.textContent] = describe();

    find("[data-pass-bar]").hidden = phase !== "pass";
    find("[data-play-bar]").hidden = phase !== "play" && phase !== "trickEnd";
    action("hint-play").disabled = !canPlay();
    action("next-hand").hidden = phase !== "handOver";
    action("again").hidden = phase !== "matchOver";
    action("last-trick").disabled = !game.lastTrick;

    renderCompass();
    renderHand();

    if (!fromMove) {
      audio.silence();
      audio.sound("deal");
    } else if (game.lastEvent) {
      const ev = game.lastEvent;
      if (ev.type === "pass") audio.sound("deal");
      else if (ev.type === "play") {
        audio.sound("play");
        if (ev.droppedQueen) audio.chime("queen");
        else if (ev.justBroke) audio.chime("break");
      } else if (ev.type === "handEnd") {
        if (ev.moon >= 0) audio.chime("moon");
        else if (ev.matchOver) audio.chime(game.totals[0] === ev.standings[0].total ? "win" : "lose");
      }
    }

    schedule(620);
  }

  function startMatch() {
    recordedMatch = false;
    passSelected.clear();
    playSelected = null;
    game = new HeartsMatch();
    refresh(false);
  }

  function confirmPass() {
    if (passSelected.size !== 3) return;
    if (game.submitPass([...passSelected])) refresh(true);
  }

  function playCard(id) {
    if (!canPlay() || id == null) return;
    if (game.play(id)) refresh(true);
  }

  function selectPlay(id, hint = false) {
    if (!hint && playSelected === id) return playCard(id);
    audio.sound("tap");
    playSelected = id;
    status.textContent = hint ? `建议打出 ${cardName(id)}，再按「出牌」即可` : describe()[1];
    showSelection();
  }

  function selectPassRange(to) {
    const cards = game.hands[0];
    if (to === dragging.to || to < 0) return;
    dragging.to = to;
    const { from, initial, remove } = dragging;
    const next = new Set(initial);
    const step = to >= from ? 1 : -1;
    for (let i = from; i !== to + step; i += step) {
      const id = cards[i];
      if (remove) next.delete(id);
      else if (next.size < 3) next.add(id);
    }
    passSelected.clear();
    for (const id of next) passSelected.add(id);
    audio.sound("tap");
    showSelection();
  }

  hand.addEventListener("pointerdown", event => {
    const card = event.target.closest("[data-card]");
    if (!card || card.disabled || !event.isPrimary || event.button !== 0) return;
    const id = +card.dataset.card;
    if (canPass()) {
      dragging = {
        pointer: event.pointerId,
        initial: new Set(passSelected),
        from: game.hands[0].indexOf(id),
        remove: passSelected.has(id),
      };
      hand.setPointerCapture(event.pointerId);
      selectPassRange(dragging.from);
      return;
    }
    if (canPlay()) selectPlay(id);
  }, { signal });

  hand.addEventListener("pointermove", event => {
    if (dragging?.pointer !== event.pointerId) return;
    const card = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-card]");
    if (card && hand.contains(card)) selectPassRange(game.hands[0].indexOf(+card.dataset.card));
  }, { signal });

  hand.addEventListener("pointercancel", () => {
    if (!dragging) return;
    passSelected.clear();
    for (const id of dragging.initial) passSelected.add(id);
    showSelection();
    dragging = null;
  }, { signal });
  hand.addEventListener("lostpointercapture", () => { dragging = null; }, { signal });

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const { action: act, card } = button.dataset;
    if (act === "rules") {
      clearTimeout(timer);
      rulesDialog.showModal();
    } else if (act === "last-trick" && game.lastTrick) {
      clearTimeout(timer);
      renderLastTrickModal();
      lastDialog.showModal();
    } else if (act === "restart" || act === "again") {
      startMatch();
    } else if (act === "next-hand" && game.phase === "handOver") {
      game.startHand();
      refresh(false);
    } else if (canPass()) {
      if (act === "hint-pass") {
        audio.sound("tap");
        passSelected.clear();
        for (const id of game.recommendPass()) passSelected.add(id);
        showSelection();
      } else if (act === "clear") {
        audio.sound("tap");
        passSelected.clear();
        showSelection();
      } else if (act === "confirm-pass") {
        confirmPass();
      } else if (card != null && event.detail === 0) {
        audio.sound("tap");
        const id = +card;
        if (!passSelected.delete(id) && passSelected.size < 3) passSelected.add(id);
        showSelection();
      }
    } else if (canPlay()) {
      if (act === "hint-play") {
        selectPlay(game.recommendPlay(), true);
      } else if (act === "play") {
        playCard(playSelected);
      } else if (card != null && event.detail === 0) {
        selectPlay(+card);
      }
    }
  }, { signal });

  document.addEventListener("keydown", event => {
    if (isDialogOpen() || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (canPass()) {
      if (event.code === "KeyH") {
        event.preventDefault();
        audio.sound("tap");
        passSelected.clear();
        for (const id of game.recommendPass()) passSelected.add(id);
        showSelection();
      } else if (event.code === "KeyP" && passSelected.size === 3) {
        event.preventDefault();
        confirmPass();
      } else if (event.code === "KeyC" && passSelected.size) {
        event.preventDefault();
        audio.sound("tap");
        passSelected.clear();
        showSelection();
      }
    } else if (canPlay()) {
      if (event.code === "KeyH") {
        event.preventDefault();
        selectPlay(game.recommendPlay(), true);
      } else if (event.code === "KeyP" && playSelected != null) {
        event.preventDefault();
        playCard(playSelected);
      }
    }
  }, { signal, capture: true });

  rulesDialog.addEventListener("close", () => schedule(), { signal });
  lastDialog.addEventListener("close", () => schedule(), { signal });
  compact.addEventListener("change", renderHand, { signal });
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });

  startMatch();
}
