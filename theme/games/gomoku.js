const size = 15;
const count = size ** 2;
const center = (count - 1) / 2;
const directions = [[1, 0], [0, 1], [1, 1], [1, -1]];
const inside = (x, y) => x >= 0 && y >= 0 && x < size && y < size;
const column = i => i % size;
const row = i => Math.floor(i / size);
const letter = x => String.fromCharCode(65 + x);
const label = i => letter(column(i)) + (size - row(i));
const colors = ["空位", "黑棋", "白棋"];

// 每个交叉点预先关联经过它的所有五连窗口。落子评估时只读这些线段。
const windows = Array.from({ length: count }, () => []);
for (let i = 0; i < count; i++) {
  for (const [dx, dy] of directions) {
    if (!inside(column(i) + 4 * dx, row(i) + 4 * dy)) continue;
    const segment = Array.from({ length: 5 }, (_, n) => i + n * (dx + dy * size));
    for (const cell of segment) windows[cell].push(segment);
  }
}

// 自由规则允许长连，获胜时整条线都高亮。
export function winningLine(board, i) {
  if (!board[i]) return [];
  for (const [dx, dy] of directions) {
    const line = [i];
    for (const step of [-1, 1]) {
      let x = column(i) + dx * step, y = row(i) + dy * step;
      while (inside(x, y) && board[y * size + x] === board[i]) {
        const index = y * size + x;
        if (step === -1) line.unshift(index);
        else line.push(index);
        x += dx * step;
        y += dy * step;
      }
    }
    if (line.length >= 5) return line;
  }
  return [];
}

const win = 1_000_000;
const weights = [0, 1, 18, 260, 3500];
function potential(board, i, side) {
  let score = 0, threat = -1, fork = false;
  segment: for (const cells of windows[i]) {
    let stones = 1, empty;
    for (const j of cells) {
      if (j === i) continue;
      if (!board[j]) empty = j;
      else if (board[j] === side) stones++;
      else continue segment;
    }
    if (stones === 5) return win;
    // 两个不同的成五点（活四、双冲四等）无法一手同时防住。
    if (stones === 4) {
      if (threat !== -1 && threat !== empty) fork = true;
      threat = empty;
    }
    score += weights[stones];
  }
  return score + (fork ? 80_000 : 0);
}

function rank(board, side) {
  const options = [];
  for (let i = 0; i < count; i++) {
    if (board[i]) continue;
    const attack = potential(board, i, side);
    const block = potential(board, i, 3 - side);
    const distance = Math.abs(column(i) - 7) + Math.abs(row(i) - 7);
    const score = attack === win ? 4 * win : block === win ? 2 * win + attack
      : attack + block * 0.93 - distance / 10;
    options.push({ i, attack, block, score });
  }
  return options.sort((a, b) => b.score - a.score);
}

export function chooseMove(board, side, level) {
  if (!board.some(Boolean)) return center;
  const options = rank(board, side);
  const first = options[0];
  if (!first) return -1;
  if (first.score >= win || level === "normal") return first.i;
  if (level === "easy") return options[Math.floor(Math.random() * Math.min(6, options.length))].i;

  // 高手预演三手，在双方的高价值着法中寻找最坏回应仍然有利的选点。
  let best = -Infinity, chosen = first.i;
  for (const move of options.slice(0, 8)) {
    board[move.i] = side;
    const replies = rank(board, 3 - side);
    let worst = Infinity;
    for (const reply of replies.slice(0, 4)) {
      board[reply.i] = 3 - side;
      const next = rank(board, side)[0];
      const value = next?.attack === win ? win : (next?.attack || 0) * 0.75 - reply.attack;
      board[reply.i] = 0;
      worst = Math.min(worst, value);
    }
    board[move.i] = 0;
    const value = move.attack + move.block * 0.4 + worst * 0.9;
    if (value > best) {
      best = value;
      chosen = move.i;
    }
  }
  return chosen;
}

// 木纹和棋盘刻线只绘制一次，棋子使用独立的可聚焦按钮。
function paintBoard(canvas) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width, unit = width / 16;
  const wood = ctx.createLinearGradient(0, 0, width, width * 0.24);
  for (const [stop, color] of [[0, "#d79b52"], [0.28, "#f1c17c"], [0.59, "#e9af64"], [0.8, "#efbd78"], [1, "#ce8e47"]]) {
    wood.addColorStop(stop, color);
  }
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, width, width);
  let seed = 37;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 2400; n++) {
    const x = random() * (width + 80) - 40;
    const bend = Math.sin(x / 61) * 28 + Math.sin(x / 13) * 6;
    ctx.strokeStyle = random() < 0.5 ? "#8b4d20" : "#fff0bf";
    ctx.globalAlpha = 0.025 + random() * 0.085;
    ctx.lineWidth = random() * 2.4 + 0.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + bend, width * 0.4, x - bend, width * 0.7, x + random() * 12, width);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#67411e";
  ctx.fillStyle = "#523015";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "500 31px " + getComputedStyle(canvas).fontFamily;
  for (let n = 1; n <= size; n++) {
    const pos = n * unit;
    ctx.lineWidth = n === 1 || n === size ? 3.5 : 1.9;
    ctx.beginPath();
    ctx.moveTo(unit, pos);
    ctx.lineTo(unit * size, pos);
    ctx.moveTo(pos, unit);
    ctx.lineTo(pos, unit * size);
    ctx.stroke();
    ctx.fillText(letter(n - 1), pos, unit * 0.38);
    ctx.fillText(String(16 - n), unit * 0.38, pos);
  }
  for (const [x, y] of [[4, 4], [4, 12], [8, 8], [12, 4], [12, 12]]) {
    ctx.beginPath();
    ctx.arc(x * unit, y * unit, unit * 0.108, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function mount(root, signal) {
  if (signal.aborted) return;
  const find = selector => root.querySelector(selector);
  const board = new Uint8Array(count);
  const moves = [];
  const grid = find(".gomoku-cells");
  const cells = Array.from({ length: count }, (_, i) => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.dataset.cell = i;
    cell.tabIndex = i === center ? 0 : -1;
    return cell;
  });
  grid.replaceChildren(...cells);
  paintBoard(find("canvas"));

  let mode = "ai", first = "human", level = "normal", timer;
  const computer = () => mode === "local" ? 0 : first === "computer" ? 1 : 2;
  const turn = () => 1 + moves.length % 2;
  const last = () => moves.at(-1);
  const canUndo = () => moves.length > (computer() === 1 ? 1 : 0);
  const sideName = side => computer() ? (side === computer() ? "电脑" : "你") : (side === 1 ? "黑方" : "白方");
  function render() {
    clearTimeout(timer);
    const winning = winningLine(board, last());
    const winner = winning.length ? board[last()] : 0;
    const done = winner || moves.length === count;
    const busy = !done && turn() === computer();
    const color = winner || turn();
    root.dataset.turn = color;
    root.toggleAttribute("data-playing", !done && !busy);
    if (done) root.dataset.winner = winner;
    else delete root.dataset.winner;
    find("[data-color]").dataset.color = color;
    find("[data-status]").textContent = winner ? sideName(winner) + "获胜"
      : done ? "和棋" : busy ? "电脑思考中" : "轮到" + sideName(color);
    find("[data-last]").textContent = moves.length ? label(last()) + " · " + moves.length + " 手" : "黑方先行";
    find('[data-action="undo"]').disabled = !canUndo();
    find(".gomoku-ai").hidden = mode === "local";
    grid.setAttribute("aria-busy", String(busy));
    for (const button of root.querySelectorAll(".gomoku-switch button")) {
      const { dataset } = button;
      button.setAttribute("aria-pressed", String(dataset.mode === mode || dataset.first === first || dataset.level === level));
    }
    for (const [i, cell] of cells.entries()) {
      if (!cell.hasAttribute("aria-label") || Number(cell.dataset.stone || 0) !== board[i]) {
        if (board[i]) cell.dataset.stone = board[i];
        else delete cell.dataset.stone;
        cell.setAttribute("aria-label", label(i) + "，" + colors[board[i]]);
      }
      const disabled = String(Boolean(board[i] || busy || done));
      if (cell.getAttribute("aria-disabled") !== disabled) cell.setAttribute("aria-disabled", disabled);
      cell.toggleAttribute("data-latest", i === last());
      cell.toggleAttribute("data-win", winning.includes(i));
    }
    if (winner) {
      const line = find(".gomoku-win line");
      [winning[0], winning.at(-1)].forEach((i, n) => {
        line.setAttribute("x" + (n + 1), column(i) + 1);
        line.setAttribute("y" + (n + 1), row(i) + 1);
      });
    }
    if (busy) timer = setTimeout(() => play(chooseMove(board, turn(), level)), 340);
  }
  function play(i) {
    if (board[i] !== 0 || root.hasAttribute("data-winner")) return;
    board[i] = turn();
    moves.push(i);
    render();
  }
  function reset() {
    board.fill(0);
    moves.length = 0;
    render();
  }
  function setCursor(i) {
    grid.querySelector('[tabindex="0"]').tabIndex = -1;
    cells[i].tabIndex = 0;
  }
  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const data = button.dataset;
    if (data.cell !== undefined) {
      setCursor(+data.cell);
      if (turn() !== computer()) play(+data.cell);
    } else if (data.action === "undo" && canUndo()) {
      do { board[moves.pop()] = 0; } while (moves.length && turn() === computer());
      render();
    } else if (data.level) {
      level = data.level;
      render();
    } else if (data.action === "restart" || (data.mode && mode !== data.mode) || (data.first && first !== data.first)) {
      mode = data.mode || mode;
      first = data.first || first;
      reset();
    }
  }, { signal });
  grid.addEventListener("keydown", event => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const i = +event.target.dataset.cell;
    const x = column(i) + delta[0], y = row(i) + delta[1];
    if (!inside(x, y)) return;
    setCursor(y * size + x);
    cells[y * size + x].focus({ preventScroll: true });
  }, { signal });
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  render();
}
