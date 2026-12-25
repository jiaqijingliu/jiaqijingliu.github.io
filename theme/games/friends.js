import { bindFullscreen } from "../scripts/fullscreen.js";
import { createCardView, createDeckArt } from "./card-deck.js";
import { createTableSound } from "./card-sound.js";
import { friendCalls, voiceUrls } from "./friends-call.js";
import { specialEffect } from "./landlord-special.js";
import {
  baseCard, beats, cardName, classify, describeFriendChoice,
  hints, isJoker, rank, rankLabel, recommendFriendCard, shortCardName, suit,
} from "./friends-rules.js";
import { FriendsRound } from "./friends-round.js";

const NAMES = ["你", "小舟", "阿岚", "青禾"];
const COUNTER_RANKS = [
  [17, "大", "大王", 2], [16, "小", "小王", 2], [15, "2", "2", 8], [14, "A", "A", 8],
  [13, "K", "K", 8], [12, "Q", "Q", 8], [11, "J", "J", 8], [10, "10", "10", 8],
  [9, "9", "9", 8], [8, "8", "8", 8], [7, "7", "7", 8], [6, "6", "6", 8],
  [5, "5", "5", 8], [4, "4", "4", 8], [3, "3", "3", 8],
];
const COUNTER_KEY = "stayin:friends:counter";
const STATS_KEY = "stayin:friends:stats";

function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
    if (raw && Number.isFinite(raw.wins) && Number.isFinite(raw.losses) &&
        Number.isFinite(raw.draws) && Number.isFinite(raw.score)) return raw;
  } catch {}
  return { wins: 0, losses: 0, draws: 0, score: 0 };
}

function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
}

function formatLeftover(cards) {
  return "剩 " + cards.slice(0, 8).map(c => rankLabel(rank(c))).join(" ") + (cards.length > 8 ? "…" : "");
}

export function mount(root, signal) {
  root.prepend(createDeckArt("fp", {
    outer: "#16355e",
    inner: "#25538c",
    center: "#102847",
    gold: "#f2c67d",
    emblem: "crown",
  }));

  const audio = createTableSound(root, signal, "friends", voiceUrls);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width: 820px) and (min-height: 581px), (max-width: 499px)");
  const find = selector => root.querySelector(selector);
  const action = key => find('[data-action="' + key + '"]');

  const hand = find("[data-hand]");
  const trick = find("[data-trick]");
  const center = find(".fp-center");
  const counter = find("[data-counter]");
  const caption = find("[data-caption]");
  const status = find(".fp-status");
  const rules = find("dialog");

  bindFullscreen(root, action("fullscreen"), { signal, fitWindow: true });

  const stats = loadStats();
  let starter = 0;
  let game, timer, options, hintIndex, dragging, noBeat = false, recorded = false;
  let effectNode, effectTimer;
  const selected = new Set();
  let callPick = null;

  // 记牌器初始化
  let counterEnabled = true;
  try { counterEnabled = localStorage.getItem(COUNTER_KEY) !== "off"; } catch {}
  const counterBtn = action("counter");
  const counterCells = new Map();
  if (counter) {
    for (const [r, short, full, total] of COUNTER_RANKS) {
      const cell = document.createElement("div");
      cell.className = "fp-cnt-cell";
      cell.dataset.rank = String(r);
      if (r >= 14) cell.dataset.high = "true";
      const label = document.createElement("span");
      label.textContent = short;
      const num = document.createElement("b");
      num.textContent = String(total);
      cell.append(label, num);
      counter.append(cell);
      counterCells.set(r, { cell, num, full, total });
    }
  }
  function paintCounterToggle() {
    if (!counterBtn || !counter) return;
    counterBtn.setAttribute("aria-pressed", String(counterEnabled));
    counterBtn.title = (counterEnabled ? "关闭" : "开启") + counterBtn.getAttribute("aria-label");
    counter.hidden = !counterEnabled;
  }
  paintCounterToggle();

  const canPlay = () => game.phase === "play" && game.turn === 0;
  const canCall = () => game.phase === "call" && game.dealer === 0;

  function clearEffect() {
    clearTimeout(effectTimer);
    effectNode?.remove();
    effectNode = null;
  }

  function showEffect(type) {
    if (reduced.matches || document.hidden || signal.aborted) return;
    clearEffect();
    effectNode = specialEffect(type);
    center.append(effectNode);
    effectTimer = setTimeout(() => {
      effectNode?.remove();
      effectNode = null;
    }, 900);
  }

  function renderCounter() {
    if (!counterCells.size) return;
    const unseen = Array(18).fill(0);
    for (let r = 3; r <= 15; r++) unseen[r] = 8;
    unseen[16] = unseen[17] = 2;
    for (const id of game.hands[0]) unseen[rank(id)]--;
    for (const id of game.played) unseen[rank(id)]--;
    const kings = unseen[16] + unseen[17];
    const kingThreat = ["", "", "王炸", "三王炸", "天王炸"][kings];
    for (const [r, { cell, num, full }] of counterCells) {
      const n = Math.max(0, unseen[r]);
      num.textContent = String(n);
      cell.dataset.empty = String(n === 0);
      const danger = r <= 15 ? n >= 4 : n > 0 && kings >= 2;
      cell.dataset.full = String(danger);
      cell.title = n === 0 ? full + " 外部已无剩余"
        : full + " 外部剩余 " + n + " 张" + (danger ? "（可能有" + (r >= 16 ? kingThreat : "炸弹") + "）" : "");
      cell.setAttribute("aria-label", cell.title);
    }
  }

  function makeCard(id, interactive) {
    const r = rank(id);
    const s = suit(id);
    const isFriend = game.friendBase >= 0 && baseCard(id) === game.friendBase;
    const el = createCardView({
      id,
      prefix: "fp",
      suit: s,
      rankValue: r,
      interactive,
      badge: isFriend ? "友" : "",
      ariaExtra: isFriend ? "朋友牌" : "",
    });
    if (isFriend) el.classList.add("is-marked");
    return el;
  }

  function renderStack(target, cards, interactive) {
    const split = interactive
      ? (compact.matches && cards.length > 12)
      : (compact.matches && cards.length > 10);
    const perRow = split ? Math.ceil(cards.length / 2) : cards.length;
    const key = [split, game.friendBase, ...cards].join(",");
    if (target.dataset.layout === key) return;
    target.dataset.layout = key;
    target.replaceChildren();
    for (let start = 0; start < cards.length; start += perRow) {
      const row = document.createElement("div");
      row.className = "cg-row";
      row.append(...cards.slice(start, start + perRow).map(id => makeCard(id, interactive)));
      target.append(row);
    }
  }

  function renderCards() {
    renderStack(hand, game.hands[0], true);
    renderStack(trick, game.last?.cards || [], false);
    const calling = canCall();
    const playing = canPlay();
    for (const card of hand.querySelectorAll("button")) {
      const id = +card.dataset.card;
      if (calling) {
        const blocked = isJoker(id);
        card.disabled = blocked;
        card.classList.toggle("is-dimmed", blocked);
      } else {
        card.disabled = !playing;
        card.classList.remove("is-dimmed");
      }
    }
    showSelection();
  }

  function showSelection() {
    const selEl = find("[data-selection]");
    if (canCall()) {
      for (const card of hand.querySelectorAll("button")) {
        card.setAttribute("aria-pressed", String(+card.dataset.card === callPick));
      }
      const info = callPick != null ? describeFriendChoice(game.hands[0], callPick) : null;
      selEl.textContent = info ? `已选 ${info.label} · ${info.isSolo ? "暗独打 1v3" : "找暗队友 2v2"}` : "点选一张手牌";
      status.textContent = info?.detail ?? describe()[1];
      action("confirm-call").disabled = !info;
      return;
    }
    for (const card of hand.querySelectorAll("button")) {
      card.setAttribute("aria-pressed", String(selected.has(+card.dataset.card)));
    }
    const play = classify([...selected]);
    selEl.textContent = selected.size
      ? "已选 " + selected.size + " 张 · " + (play?.name || "未成牌型") : "";
    action("clear").disabled = action("play").disabled = !canPlay() || !selected.size;
  }

  function describe() {
    const { phase, turn, dealer, last, friendBase, revealed, partner, revealEvent, result } = game;
    const current = NAMES[turn];
    if (phase === "bid") {
      return [
        turn === 0 ? "轮到你抢庄" : current + "正在考虑抢庄",
        turn === 0 ? "先抢庄者坐庄并指定朋友牌，也可不抢观望" : "等待其他牌友表态…",
      ];
    }
    if (phase === "call") {
      if (dealer === 0) {
        return [
          "你是庄家 · 请叫朋友",
          "选一张非王牌。另一张同花色同点数的牌在谁手里，谁就是队友。两张都在手里则独打。",
        ];
      }
      return [NAMES[dealer] + "坐庄，正在指定朋友牌", "庄家选定后会立即领出首手牌…"];
    }
    if (phase === "over") {
      const delta = result.playerDelta;
      const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
      const head = delta > 0 ? `你赢了  ${sign}${Math.abs(delta)} 分`
        : delta < 0 ? `你输了  ${sign}${Math.abs(delta)} 分`
          : "本局平扣  0 分";
      const total = (stats.score >= 0 ? "+" : "−") + Math.abs(stats.score);
      const rec = ` · 累计 ${stats.wins}胜${stats.draws}平${stats.losses}负（${total}分）`;
      return [head, `${result.tag} · ${result.summary}${rec}`];
    }
    const title = last ? `${NAMES[last.seat]} · ${last.play.name}`
      : (game.played.length ? "无人压牌，重新领出" : `${NAMES[dealer]}叫 ${shortCardName(friendBase)} 领出`);
    if (revealEvent) {
      const msg = revealEvent.type === "solo"
        ? `${NAMES[dealer]}打出两张 ${cardName(friendBase)} · 原来是 1 打 3 暗独打！`
        : `${NAMES[revealEvent.seat]}打出 ${cardName(friendBase)} · 亮明庄家队友！`;
      return [title, msg];
    }
    if (turn === 0) {
      if (last) return [title, noBeat ? "没有能压过的牌，请点「不出」" : "轮到你跟牌"];
      return [title, "轮到你自由领出任意合法牌型"];
    }
    const roleHint = revealed === "partner" ? `（庄家 ${NAMES[dealer]} 与 ${NAMES[partner]} 同队）`
      : revealed === "solo" ? `（${NAMES[dealer]} 1 打 3）` : "";
    return [title, `${current}正在思考…${roleHint}`];
  }

  function updateFriendPill() {
    const pill = find("[data-friend-pill]");
    const cardEl = find("[data-friend-card]");
    const stateEl = find("[data-friend-state]");
    if (game.friendBase < 0) {
      cardEl.textContent = "待指定";
      cardEl.classList.remove("is-red");
      stateEl.textContent = game.phase === "bid" ? "抢庄阶段" : "庄家叫牌中";
      pill.dataset.state = "pending";
      return;
    }
    const isRed = suit(game.friendBase) % 2 === 1;
    cardEl.textContent = shortCardName(game.friendBase);
    cardEl.classList.toggle("is-red", isRed);
    if (game.revealed === "partner") {
      stateEl.textContent = `${NAMES[game.partner]}已亮明`;
      pill.dataset.state = "revealed";
    } else if (game.revealed === "solo") {
      stateEl.textContent = "1 打 3 独打";
      pill.dataset.state = "solo";
    } else if (game.dealer === 0 && game.isSolo) {
      stateEl.textContent = "你暗独打 1v3";
      pill.dataset.state = "secret";
    } else if (game.partner === 0) {
      stateEl.textContent = "你是暗队友";
      pill.dataset.state = "secret";
    } else {
      stateEl.textContent = "暗队友未现身";
      pill.dataset.state = "hidden";
    }
  }

  function schedule(delay = 760) {
    clearTimeout(timer);
    if (signal.aborted || rules.open || game.phase === "over") return;
    if (game.phase === "call" && game.dealer === 0) return;
    if ((game.phase === "bid" || game.phase === "play") && game.turn === 0) return;
    timer = setTimeout(() => {
      if (game.auto()) refresh(true);
    }, delay);
  }

  function refresh(fromMove = false) {
    selected.clear();
    dragging = null;
    options = null;
    hintIndex = 0;
    if (!canCall()) callPick = null;

    const { phase, turn, dealer, hands, multiplier, actions, finished } = game;
    if (phase === "over" && !recorded) {
      recorded = true;
      if (game.result.playerOutcome === "win") stats.wins++;
      else if (game.result.playerOutcome === "lose") stats.losses++;
      else stats.draws++;
      stats.score += game.result.playerDelta;
      saveStats(stats);
    }

    noBeat = Boolean(canPlay() && game.last && !hints(hands[0], game.last.play).length);
    root.dataset.phase = phase;
    root.dataset.turn = String(turn);
    find("[data-multiplier]").textContent = "×" + multiplier;
    updateFriendPill();

    const myRole = game.knownRoleFor(0, 0);
    find("[data-me]").textContent = myRole ? "我 · " + myRole : "我的手牌";
    find("[data-size]").textContent = hands[0].length ? hands[0].length + " 张" : "已出完";
    const selfCall = find("[data-self-call]");
    selfCall.textContent = phase === "over"
      ? (game.result.deltas[0] >= 0 ? "+" : "−") + Math.abs(game.result.deltas[0]) + " 分"
      : actions[0];

    for (const seatEl of root.querySelectorAll("[data-seat]")) {
      const id = +seatEl.dataset.seat;
      const count = hands[id].length;
      const rankIdx = finished.indexOf(id);
      const warn = phase === "play" && count > 0 && count <= 2 ? String(count) : "";
      seatEl.dataset.warn = warn;
      seatEl.querySelector("[data-count]").textContent = rankIdx >= 0
        ? ["头游", "二游", "三游"][rankIdx]
        : (warn ? `${count} 张 · ${count === 1 ? "报单" : "报双"}` : `${count} 张`);
      const role = game.knownRoleFor(id, 0);
      // 庄家的朋友也可能是玩家的对手，只高亮自己已知的同队玩家。
      const ally = role === "庄家" ? myRole === "暗队友" || myRole === "队友"
        : role === "队友" ? myRole === "庄家" : role === "闲家" && myRole === "闲家";
      seatEl.querySelector("[data-role]").textContent = role === "队友" && !ally ? "庄家搭档" : role;
      seatEl.classList.toggle("is-dealer", id === dealer);
      seatEl.classList.toggle("is-ally", ally);
      seatEl.classList.toggle("is-current", phase !== "over" && turn === id);
      seatEl.classList.toggle("is-done", rankIdx >= 0);

      const labelEl = seatEl.querySelector("[data-action-label]");
      if (phase === "over") {
        const d = game.result.deltas[id];
        const scoreStr = (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d) + "分";
        labelEl.textContent = scoreStr + " · " + (count ? formatLeftover(hands[id]) : "已出完");
      } else {
        labelEl.textContent = turn === id ? "思考中…" : actions[id];
      }
    }

    [caption.textContent, status.textContent] = describe();

    find("[data-bids]").hidden = phase !== "bid";
    for (const btn of root.querySelectorAll("[data-bid]")) btn.disabled = turn !== 0;
    find("[data-call-bar]").hidden = !canCall();
    find("[data-plays]").hidden = phase !== "play";
    action("again").hidden = phase !== "over";

    const passBtn = action("pass");
    passBtn.disabled = !canPlay() || !game.last;
    passBtn.classList.toggle("fp-nudge", noBeat);
    action("hint").disabled = !canPlay();

    renderCounter();
    renderCards();

    let speechMs = 0;
    if (!fromMove) {
      clearEffect();
      audio.silence();
      audio.sound("deal");
    } else if (game.lastEvent) {
      const ev = game.lastEvent;
      speechMs = audio.speak(friendCalls(game));
      if (ev.type === "play") {
        audio.sound("play");
        if (ev.special) {
          audio.sound(ev.special);
          showEffect(ev.special);
        }
      } else {
        audio.sound("tap");
      }
      if (game.revealEvent) audio.chime("reveal");
      else if (phase === "over" && game.result.playerOutcome !== "draw") audio.chime(game.result.playerOutcome);
    }

    const delay = game.revealEvent ? 1250 : game.lastEvent?.special ? 1020 : 720;
    schedule(Math.max(delay, speechMs));
  }

  function start(rotate = false) {
    if (rotate) starter = (starter + 1) % 4;
    recorded = false;
    callPick = null;
    game = new FriendsRound({ starter });
    refresh(false);
  }

  function doHint() {
    audio.sound("tap");
    options ??= hints(game.hands[0], game.last?.play || null);
    selected.clear();
    if (!options.length) {
      status.textContent = "没有能压过的牌，请点「不出」";
    } else {
      for (const id of options[hintIndex]) selected.add(id);
      hintIndex = (hintIndex + 1) % options.length;
      status.textContent = options.length > 1 ? "再点「提示」可切换方案" : "这手牌可以出";
    }
    showSelection();
  }

  function playSelected() {
    const cards = [...selected];
    const play = classify(cards);
    if (!play) status.textContent = "牌型不成立，请重新选牌";
    else if (!beats(play, game.last?.play)) status.textContent = "这手牌压不过上家，请换牌或不出";
    else if (game.play(cards)) refresh(true);
  }

  function selectRange(to) {
    const cards = game.hands[0];
    if (to === dragging.to || to < 0) return;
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
    if (!card || card.disabled || !event.isPrimary || event.button !== 0) return;
    const id = +card.dataset.card;
    if (canCall()) {
      audio.sound("tap");
      callPick = callPick === id ? null : id;
      showSelection();
      return;
    }
    if (!canPlay()) return;
    dragging = {
      pointer: event.pointerId,
      initial: new Set(selected),
      from: game.hands[0].indexOf(id),
      remove: selected.has(id),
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
    const { action: act, bid, card } = button.dataset;
    if (act === "rules") {
      clearTimeout(timer);
      rules.showModal();
    } else if (act === "counter") {
      counterEnabled = !counterEnabled;
      paintCounterToggle();
      try { localStorage.setItem(COUNTER_KEY, counterEnabled ? "on" : "off"); } catch {}
      audio.sound("tap");
    } else if (act === "restart") {
      start(false);
    } else if (act === "again") {
      start(true);
    } else if (bid != null && game.phase === "bid" && game.turn === 0) {
      if (game.bidDealer(bid === "1")) refresh(true);
    } else if (canCall()) {
      if (act === "recommend") {
        audio.sound("tap");
        callPick = recommendFriendCard(game.hands[0]);
        showSelection();
      } else if (act === "confirm-call" && callPick != null) {
        if (game.callFriend(callPick)) refresh(true);
      } else if (card != null && event.detail === 0) {
        audio.sound("tap");
        const id = +card;
        callPick = callPick === id ? null : id;
        showSelection();
      }
    } else if (canPlay()) {
      if (act === "pass" && game.play([])) refresh(true);
      else if (act === "play") playSelected();
      else if (act === "hint") doHint();
      else if (act === "clear" || (card != null && event.detail === 0)) {
        audio.sound("tap");
        if (act === "clear") selected.clear();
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
      doHint();
    } else if (event.code === "KeyP" && selected.size) {
      event.preventDefault();
      playSelected();
    } else if (event.code === "Backspace" && game.last) {
      event.preventDefault();
      if (game.play([])) refresh(true);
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
  signal.addEventListener("abort", () => {
    clearTimeout(timer);
    clearEffect();
  }, { once: true });

  start(false);
}
