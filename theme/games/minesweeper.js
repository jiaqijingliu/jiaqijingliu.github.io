const levels = {
  easy: { size: 9, mines: 10 },
  medium: { size: 12, mines: 24 },
  hard: { size: 16, mines: 48 },
};

// 棋盘逻辑独立于 DOM。首次翻开后才布雷，排除落点和周围八格。
export function createField(size, mines, random = Math.random) {
  const cells = Array.from({ length: size * size }, (_, i) => {
    const nearby = [];
    const row = Math.floor(i / size);
    const col = i % size;
    for (let y = Math.max(0, row - 1); y <= Math.min(size - 1, row + 1); y++) {
      for (let x = Math.max(0, col - 1); x <= Math.min(size - 1, col + 1); x++) {
        if (y !== row || x !== col) nearby.push(y * size + x);
      }
    }
    return { nearby, mine: false, count: 0, open: false, flagged: false };
  });
  const game = { size, mines, cells, state: "ready", flags: 0, opened: 0, hit: -1, reveal, flag };

  function plant(first) {
    const safe = new Set([first, ...cells[first].nearby]);
    const pool = cells.map((_, i) => i).filter(i => !safe.has(i));
    for (let i = 0; i < mines; i++) {
      const j = i + Math.floor(random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
      const cell = cells[pool[i]];
      cell.mine = true;
      for (const n of cell.nearby) cells[n].count++;
    }
    game.state = "playing";
  }

  function locked() {
    return game.state === "won" || game.state === "lost";
  }

  function flag(i) {
    const cell = cells[i];
    if (locked() || cell.open) return;
    if (!cell.flagged && game.flags === mines) return "旗子已用完，先拔掉一面旗。";
    cell.flagged = !cell.flagged;
    game.flags += cell.flagged ? 1 : -1;
  }

  function reveal(i) {
    const cell = cells[i];
    if (locked()) return;
    if (cell.flagged) return "这格已插旗，请先拔旗。";
    if (game.state === "ready") plant(i);

    // 点击已翻开的数字时，仅检查旗子数量。标错位置仍然会触雷。
    if (cell.open) {
      const missing = cell.count - cell.nearby.filter(n => cells[n].flagged).length;
      if (missing > 0) return `周围还缺 ${missing} 面旗。`;
      if (missing < 0) return "周围插旗过多，请核对。";
    }
    const queue = cell.open ? [...cell.nearby] : [i];
    while (queue.length) {
      const next = queue.pop();
      const target = cells[next];
      if (target.open || target.flagged) continue;
      if (target.mine) {
        game.hit = next;
        game.state = "lost";
        return;
      }
      target.open = true;
      game.opened++;
      if (!target.count) queue.push(...target.nearby);
    }
    if (game.opened === cells.length - mines) {
      game.state = "won";
      for (const c of cells) c.flagged = c.mine;
      game.flags = mines;
    }
  }

  return game;
}

const clock = seconds => [Math.floor(seconds / 60), seconds % 60]
  .map(n => String(n).padStart(2, "0")).join(":");

function displayCell(game, i) {
  const cell = game.cells[i];
  if (game.state === "lost") {
    if (i === game.hit) return "hit";
    if (cell.flagged && !cell.mine) return "wrong";
    if (cell.mine && !cell.flagged) return "mine";
  }
  if (cell.flagged) return "flagged";
  return cell.open ? "open" : "closed";
}

const symbols = { hit: "mine", mine: "mine", wrong: "wrong", flagged: "flag" };
const labels = { hit: "触雷", mine: "地雷", wrong: "插旗错误", flagged: "已插旗", closed: "未翻开" };

export function mount(root, signal) {
  if (signal.aborted) return;
  const find = selector => root.querySelector(selector);
  const board = find(".ms-board");
  const elapsed = find("[data-elapsed]");
  const best = find("[data-best]");
  const status = find(".ms-status");
  const options = { signal };
  let game, level, mode, buttons, focus, started, timer, press, suppress;
  const records = new Map();

  function draw() {
    root.dataset.state = game.state;
    find("[data-remaining]").textContent = game.mines - game.flags;
    game.cells.forEach((cell, i) => {
      const button = buttons[i];
      const state = displayCell(game, i);
      if (button.dataset.state === state) return;
      button.dataset.state = state;
      const number = state === "open" && cell.count ? cell.count : "";
      button.dataset.number = number;
      const label = labels[state] || (number ? `周围有 ${number} 颗雷` : "空格");
      button.setAttribute("aria-label", `第 ${Math.floor(i / game.size) + 1} 行第 ${i % game.size + 1} 列，${label}`);
      if (symbols[state]) {
        button.innerHTML = `<svg class="ms-icon" aria-hidden="true"><use href="#ms-${symbols[state]}"/></svg>`;
      } else {
        button.textContent = number;
      }
    });
  }

  function setMode(value) {
    mode = value;
    for (const button of root.querySelectorAll("[data-mode]")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    }
  }

  function hint() {
    if (mode === "flag") return "点击插旗，再点一次拔旗。";
    return game.state === "ready" ? "点击任意格开始，第一步一定安全。" : "右击或长按插旗，旗数够时点数字展开。";
  }

  function start(name) {
    clearInterval(timer);
    cancelPress();
    suppress = null;
    level = name;
    const { size, mines } = levels[name];
    game = createField(size, mines);
    focus = Math.floor(size / 2) * (size + 1);
    buttons = game.cells.map((_, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ms-cell";
      button.dataset.index = i;
      button.tabIndex = i === focus ? 0 : -1;
      return button;
    });
    board.style.setProperty("--ms-size", size);
    board.replaceChildren(...buttons);
    find("[data-size]").textContent = `${size} × ${size} · ${mines} 雷`;
    for (const button of root.querySelectorAll("[data-level]")) {
      button.setAttribute("aria-pressed", String(button.dataset.level === level));
    }
    setMode("open");
    elapsed.textContent = clock(0);
    try {
      const score = Number(localStorage.getItem("stayin:minesweeper:" + level));
      if (Number.isSafeInteger(score) && score > 0) records.set(level, score);
    } catch { /* 存储受限时仍能记录本次访问的成绩。 */ }
    best.textContent = records.has(level) ? clock(records.get(level)) : "--:--";
    status.textContent = hint();
    draw();
  }

  function updateClock(done = false) {
    const seconds = Math.max(done ? 1 : 0, Math.floor((performance.now() - started) / 1000));
    const value = clock(seconds);
    if (elapsed.textContent !== value) elapsed.textContent = value;
    return seconds;
  }

  function act(i, flag) {
    if (game.state === "lost" || game.state === "won") return;
    const ready = game.state === "ready";
    const message = flag ? game.flag(i) : game.reveal(i);
    if (ready && game.state !== "ready") {
      started = performance.now();
      timer = setInterval(updateClock, 250);
    }
    draw();
    if (game.state === "playing" || game.state === "ready") {
      status.textContent = message || hint();
      return;
    }
    clearInterval(timer);
    const seconds = updateClock(true);
    if (game.state === "lost") {
      status.textContent = `踩到雷了。已翻开 ${game.opened} 个安全格。`;
      return;
    }
    const record = seconds < (records.get(level) || Infinity);
    if (record) {
      records.set(level, seconds);
      best.textContent = clock(seconds);
      try { localStorage.setItem("stayin:minesweeper:" + level, String(seconds)); } catch {}
    }
    status.textContent = `排雷成功！用时 ${clock(seconds)}` + (record ? "，刷新最佳成绩！" : "。");
  }

  function select(i) {
    buttons[focus].tabIndex = -1;
    buttons[i].tabIndex = 0;
    focus = i;
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const data = button.dataset;
    if (data.level) {
      if (data.level !== level) start(data.level);
    } else if ("restart" in data) {
      start(level);
    } else if (data.mode) {
      setMode(data.mode);
      if (["playing", "ready"].includes(game.state)) status.textContent = hint();
    } else if ("index" in data) {
      if (suppress === button && event.detail) return;
      const i = Number(data.index);
      select(i);
      act(i, mode === "flag" && !game.cells[i].open);
    }
  }, options);

  board.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const i = Number(event.target.dataset.index);
    if (!Number.isInteger(i)) return;
    const n = game.size;
    const moves = {
      ArrowUp: i >= n ? i - n : i,
      ArrowDown: i + n < buttons.length ? i + n : i,
      ArrowLeft: i % n ? i - 1 : i,
      ArrowRight: (i + 1) % n ? i + 1 : i,
      Home: i - i % n,
      End: i - i % n + n - 1,
    };
    if (Object.hasOwn(moves, event.key)) {
      event.preventDefault();
      select(moves[event.key]);
      buttons[focus].focus();
    } else if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      if (!event.repeat) act(i, true);
    }
  }, options);

  function cancelPress() {
    clearTimeout(press?.timer);
    press = null;
  }
  board.addEventListener("pointerdown", event => {
    cancelPress();
    suppress = null;
    const cell = event.target.closest(".ms-cell");
    if (!cell || event.button !== 0 || !event.isPrimary) return;
    const i = Number(cell.dataset.index);
    select(i);
    if (event.pointerType === "mouse" || game.cells[i].open) return;
    press = { x: event.clientX, y: event.clientY, timer: setTimeout(() => {
      suppress = cell;
      act(i, true);
    }, 450) };
  }, options);
  board.addEventListener("pointermove", event => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelPress();
  }, options);
  for (const event of ["pointerup", "pointercancel", "pointerleave"]) {
    board.addEventListener(event, cancelPress, options);
  }
  board.addEventListener("contextmenu", event => {
    event.preventDefault();
    const cell = event.target.closest(".ms-cell");
    if (!cell || press || suppress === cell || event.pointerType === "touch") return;
    act(Number(cell.dataset.index), true);
  }, options);

  signal.addEventListener("abort", () => {
    clearInterval(timer);
    cancelPress();
  }, { once: true });
  start("easy");
}
