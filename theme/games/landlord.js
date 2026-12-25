import { bindFullscreen } from "../scripts/fullscreen.js";
import { beats, classify, hints, rank } from "./landlord-rules.js";
import { Round } from "./landlord-round.js";
import { cardView, deckArt } from "./landlord-cards.js";
import { tableMotion } from "./landlord-motion.js";
import { tableAudio } from "./landlord-audio.js";
import { callFor } from "./landlord-call.js";

const names = ["你", "小舟", "阿岚"];
const counterRanks = [
  [17, "大", "大王"], [16, "小", "小王"], [15, "2", "2"], [14, "A", "A"],
  [13, "K", "K"], [12, "Q", "Q"], [11, "J", "J"], [10, "10", "10"],
  [9, "9", "9"], [8, "8", "8"], [7, "7", "7"], [6, "6", "6"],
  [5, "5", "5"], [4, "4", "4"], [3, "3", "3"],
];
const rankNames = Object.fromEntries(counterRanks.map(([r, , full]) => [r, full]));
const counterKey = "stayin:landlord:counter";
const statsKey = "stayin:landlord:stats";

function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(statsKey) || "null");
    if (raw && Number.isFinite(raw.wins) && Number.isFinite(raw.losses) && Number.isFinite(raw.score)) return raw;
  } catch {}
  return { wins: 0, losses: 0, score: 0 };
}

function saveStats(stats) {
  try { localStorage.setItem(statsKey, JSON.stringify(stats)); } catch {}
}

function formatLeftover(cards) {
  return "剩牌 " + cards.map(id => rankNames[rank(id)]).join(" ");
}

export function mount(root, signal) {
  root.prepend(deckArt());
  const audio = tableAudio(root, signal);
  const motion = tableMotion(root, signal);
  let previous;
  let recorded = false;
  const stats = loadStats();
  const find = selector => root.querySelector(selector);
  const hand = find("[data-hand]");
  const trick = find("[data-trick]");
  const reserve = find("[data-reserve]");
  const counter = find("[data-counter]");
  const status = find(".dd-status");
  const caption = find("[data-caption]");
  const rules = find("dialog");
  const compact = matchMedia("(max-width: 665px) and (min-height: 581px), (max-width: 499px)");
  const action = key => find('[data-action="' + key + '"]');
  bindFullscreen(root, action("fullscreen"), { signal, fitWindow: true });

  // 初始化记牌器节点与开关状态
  let counterEnabled = true;
  try { counterEnabled = localStorage.getItem(counterKey) !== "off"; } catch {}
  const counterBtn = action("counter");
  const counterCells = new Map();
  if (counter) {
    for (const [r, short, full] of counterRanks) {
      const cell = document.createElement("div");
      cell.className = "dd-cnt-cell";
      cell.dataset.rank = String(r);
      if (r >= 14) cell.dataset.high = "true";
      const label = document.createElement("span");
      label.textContent = short;
      const num = document.createElement("b");
      num.textContent = r >= 16 ? "1" : "4";
      cell.append(label, num);
      counter.append(cell);
      counterCells.set(r, { cell, num, full });
    }
  }
  function paintCounterToggle() {
    if (!counterBtn || !counter) return;
    counterBtn.setAttribute("aria-pressed", String(counterEnabled));
    counterBtn.title = (counterEnabled ? "关闭" : "开启") + counterBtn.getAttribute("aria-label");
    counter.hidden = !counterEnabled;
  }
  paintCounterToggle();

  const selected = new Set();
  let game, timer, options, index, dragging, noBeat = false;
  const canPlay = () => game.phase === "play" && game.turn === 0;

  function renderCounter() {
    if (!counterCells.size) return;
    const unseen = Array(18).fill(0);
    for (let r = 3; r <= 15; r++) unseen[r] = 4;
    unseen[16] = unseen[17] = 1;
    for (const id of game.hands[0]) unseen[rank(id)]--;
    for (const id of game.played) unseen[rank(id)]--;
    const rocketOut = unseen[16] > 0 && unseen[17] > 0;
    for (const [r, { cell, num, full }] of counterCells) {
      const n = Math.max(0, unseen[r]);
      num.textContent = String(n);
      cell.dataset.empty = String(n === 0);
      const danger = (r <= 15 && n === 4) || (r >= 16 && rocketOut);
      cell.dataset.full = String(danger);
      cell.title = n === 0 ? full + " 已出完"
        : full + " 外部剩余 " + n + " 张" + (danger ? (r >= 16 ? "（双王在外）" : "（可能有炸弹）") : "");
      cell.setAttribute("aria-label", cell.title);
    }
  }

  function stack(target, cards) {
    const interactive = target === hand;
    const split = compact.matches && cards.length > 10;
    const count = split ? Math.ceil(cards.length / 2) : cards.length;
    const key = [split, ...cards].join(",");
    if (target.dataset.layout === key) return;
    target.dataset.layout = key;
    target.replaceChildren();
    for (let start = 0; start < cards.length; start += count) {
      const row = document.createElement("div");
      row.className = "dd-row";
      row.append(...cards.slice(start, start + count).map(id => cardView(id, interactive)));
      target.append(row);
    }
  }

  function renderCards() {
    stack(hand, game.hands[0]);
    const showing = ["play", "over"].includes(game.phase);
    stack(reserve, showing ? game.reserve : [null, null, null]);
    stack(trick, game.last?.cards || []);
    for (const card of hand.querySelectorAll("button")) card.disabled = !canPlay();
    showSelection();
  }

  function showSelection() {
    for (const card of hand.querySelectorAll("button")) {
      card.setAttribute("aria-pressed", String(selected.has(+card.dataset.card)));
    }
    const play = classify([...selected]);
    find("[data-selection]").textContent = selected.size
      ? "已选 " + selected.size + " 张 · " + (play?.name || "未成牌型") : "";
    action("clear").disabled = action("play").disabled = !canPlay() || !selected.size;
  }

  function describe() {
    const { phase, last, turn, landlord, score, spring } = game;
    const current = names[turn];
    const title = last ? names[last.seat] + " · " + last.play.name : "";
    if (phase === "redeal") return ["无人叫分", "正在重新发牌…"];
    if (phase === "bid") return [
      turn ? current + "正在叫分" : "轮到你叫分",
      game.base ? "当前最高 " + game.base + " 分" : "叫 3 分直接当地主，拿走三张底牌",
    ];
    if (phase === "over") {
      const total = (stats.score >= 0 ? "+" : "−") + Math.abs(stats.score);
      const record = stats.wins + stats.losses
        ? " · 累计 " + stats.wins + "胜" + stats.losses + "负（" + total + "分）" : "";
      return [
        (game.won ? "你赢了" : "你输了") + "  " + (game.won ? "+" : "−") + Math.abs(score) + " 分",
        current + "出完手牌，" + (turn === landlord ? "地主" : "农民") + "获胜" + (spring ? " · " + spring : "") + record,
      ];
    }
    return [
      title || (game.moves[turn] ? "另两家都不出" : names[landlord] + "是地主"),
      turn ? current + "正在出牌…" : last ? (noBeat ? "没有能压过的牌，请点「不出」" : "轮到你跟牌")
        : "轮到你出牌，可选任意牌型",
    ];
  }

  function schedule(delay = 850) {
    clearTimeout(timer);
    if (signal.aborted || rules.open || game.phase === "over" || !game.turn) return;
    timer = setTimeout(() => {
      if (game.phase === "redeal") start();
      else {
        game.auto();
        refresh();
      }
    }, game.phase === "redeal" ? 1250 : delay);
  }

  function refresh() {
    selected.clear();
    dragging = null;
    options = null;
    index = 0;
    const { turn, phase, hands, landlord, base, multiplier, actions } = game;
    if (phase === "over" && !recorded) {
      recorded = true;
      if (game.won) stats.wins++;
      else stats.losses++;
      stats.score += game.score;
      saveStats(stats);
    }
    noBeat = Boolean(canPlay() && game.last && !hints(hands[0], game.last.play).length);
    const call = previous && callFor(previous, game);
    const played = Boolean(previous && game.last && game.last !== previous.last);
    const reveal = previous?.phase === "bid" && phase === "play";
    const bidding = phase === "bid" || phase === "redeal";
    root.dataset.phase = phase;
    root.dataset.turn = turn;
    find("[data-base]").textContent = base || "–";
    find("[data-multiplier]").textContent = multiplier;
    find("[data-me]").textContent = bidding ? "我的手牌" : "我 · " + (landlord === 0 ? "地主" : "农民");
    find("[data-size]").textContent = hands[0].length + " 张";
    const self = find("[data-self-call]");
    self.textContent = call?.seat === 0 ? call.text : "";
    for (const seat of root.querySelectorAll("[data-seat]")) {
      const id = +seat.dataset.seat;
      const count = hands[id].length;
      const warn = phase === "play" && count > 0 && count <= 2 ? String(count) : "";
      seat.dataset.warn = warn;
      seat.querySelector("[data-count]").textContent = warn
        ? count + " 张 · " + (count === 1 ? "报单" : "报双")
        : count + " 张";
      seat.querySelector("[data-role]").textContent = bidding ? "" : id === landlord ? "地主" : "农民";
      seat.classList.toggle("dd-speaking", call?.seat === id && phase !== "over");
      const labelEl = seat.querySelector("[data-action-label]");
      if (phase === "over") {
        labelEl.textContent = count ? formatLeftover(hands[id]) : "已出完";
      } else {
        labelEl.textContent = call?.seat === id ? call.text
          : turn === id ? "思考中" : actions[id];
      }
      seat.classList.toggle("is-current", turn === id && phase !== "over");
      seat.classList.toggle("is-solo", !bidding && id === landlord);
    }
    find(".dd-crown").toggleAttribute("hidden", !bidding);
    [caption.textContent, status.textContent] = describe();
    find("[data-bids]").hidden = !bidding;
    for (const button of root.querySelectorAll("[data-bid]")) button.disabled = !!turn;
    find("[data-plays]").hidden = phase !== "play";
    action("again").hidden = phase !== "over";
    const passBtn = action("pass");
    passBtn.disabled = !canPlay() || !game.last;
    passBtn.classList.toggle("dd-nudge", noBeat);
    action("hint").disabled = !canPlay();
    renderCounter();
    renderCards();
    if (!call) {
      audio.silence();
      motion.deal();
      audio.sound("deal");
    } else {
      const { seat, line, warn } = call;
      const label = seat ? find('[data-seat="' + seat + '"] [data-action-label]') : self;
      const special = ["bomb", "rocket", "plane"].includes(line) ? line : null;
      if (reveal) motion.reveal(game.reserve);
      motion.move(seat, special, label, played);
      audio.speak(line, seat, warn);
      audio.sound(played ? "play" : "tap");
      if (special) audio.sound(special);
    }
    previous = { seat: turn, phase, base, last: game.last };
    schedule((["triplePair", "fourPairs"].includes(call?.line) || call?.warn) ? 1080 : 850);
  }

  function start() {
    previous = null;
    recorded = false;
    game = new Round();
    refresh();
  }

  function hint() {
    audio.sound("tap");
    options ??= hints(game.hands[0], game.last?.play);
    selected.clear();
    if (!options.length) status.textContent = "没有能压过的牌，请点「不出」";
    else {
      for (const id of options[index]) selected.add(id);
      index = (index + 1) % options.length;
      status.textContent = options.length > 1 ? "再点「提示」可换一手" : "这手牌可以出";
    }
    showSelection();
  }

  function playSelected() {
    const cards = [...selected];
    const play = classify(cards);
    if (!play) status.textContent = "牌型不成立，请重新选牌";
    else if (!beats(play, game.last?.play)) status.textContent = "这手牌压不过，请换牌或不出";
    else if (game.play(cards)) refresh();
  }

  // 相邻牌的可点击部分就是自己的列宽。滑动过快时也补齐中间的牌。
  function selectRange(to) {
    const cards = game.hands[0];
    if (to === dragging.to) return;
    dragging.to = to;
    audio.sound("tap");
    const { from, initial, remove } = dragging;
    selected.clear();
    for (const id of initial) selected.add(id);
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
      if (remove) selected.delete(cards[i]);
      else selected.add(cards[i]);
    }
    showSelection();
  }

  hand.addEventListener("pointerdown", event => {
    const card = event.target.closest("[data-card]");
    if (!card || !canPlay() || !event.isPrimary || event.button !== 0) return;
    const id = +card.dataset.card;
    dragging = {
      pointer: event.pointerId, initial: new Set(selected),
      from: game.hands[0].indexOf(id), remove: selected.has(id),
    };
    hand.setPointerCapture(event.pointerId);
    selectRange(dragging.from);
    status.textContent = describe()[1];
  }, { signal });
  hand.addEventListener("pointermove", event => {
    if (dragging?.pointer !== event.pointerId) return;
    const card = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-card]");
    if (card && hand.contains(card)) selectRange(game.hands[0].indexOf(+card.dataset.card));
  }, { signal });
  hand.addEventListener("pointercancel", () => {
    if (!dragging) return;
    selected.clear();
    for (const id of dragging.initial) selected.add(id);
    showSelection();
    dragging = null;
  }, { signal });
  hand.addEventListener("lostpointercapture", () => { dragging = null; }, { signal });

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const { action, bid, card } = button.dataset;
    if (action === "rules") {
      clearTimeout(timer);
      rules.showModal();
    } else if (action === "counter") {
      counterEnabled = !counterEnabled;
      paintCounterToggle();
      try { localStorage.setItem(counterKey, counterEnabled ? "on" : "off"); } catch {}
      audio.sound("tap");
    } else if (action === "restart" || action === "again") start();
    else if (bid != null && !game.turn && game.call(+bid)) refresh();
    else if (canPlay()) {
      if (action === "pass" && game.play([])) refresh();
      else if (action === "play") playSelected();
      else if (action === "hint") hint();
      else if (action === "clear" || (card != null && event.detail === 0)) {
        audio.sound("tap");
        // 键盘和辅助技术的 click 不经过 pointerdown。
        if (action === "clear") selected.clear();
        else if (!selected.delete(+card)) selected.add(+card);
        status.textContent = describe()[1];
        showSelection();
      }
    }
  }, { signal });

  document.addEventListener("keydown", event => {
    if (rules.open || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!canPlay()) return;
    if (event.code === "KeyH") {
      event.preventDefault();
      hint();
    } else if (event.code === "KeyP" && selected.size) {
      event.preventDefault();
      playSelected();
    } else if (event.code === "Backspace" && game.last) {
      event.preventDefault();
      if (game.play([])) refresh();
    } else if ((event.code === "KeyC" || (event.code === "Escape" && !root.hasAttribute("data-expanded"))) && selected.size) {
      event.preventDefault();
      audio.sound("tap");
      selected.clear();
      status.textContent = describe()[1];
      showSelection();
    }
  }, { signal, capture: true });

  rules.addEventListener("close", () => schedule(), { signal });
  compact.addEventListener("change", renderCards, { signal });
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  start();
}
