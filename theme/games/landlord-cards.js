import { rank } from "./landlord-rules.js";
import { courtArt } from "./landlord-court.js";
import { jokerArt } from "./landlord-joker.js";

const suits = ["梅花", "方块", "黑桃", "红桃"];
const faces = ["J", "Q", "K", "A", "2", "小", "大"];
const symbols = [
  "M25 3a12 12 0 0 1 8 21 11 11 0 1 1-5 13l5 10H17l5-10a11 11 0 1 1-5-13A12 12 0 0 1 25 3",
  "M25 1 44 25 25 49 6 25Z",
  "M25 1C20 11 3 17 3 29a12 12 0 0 0 19 9l-5 9h16l-5-9a12 12 0 0 0 19-9C47 17 30 11 25 1",
  "M25 47C19 38 2 28 2 16 2 2 19-1 25 12 31-1 48 2 48 16 48 28 31 38 25 47",
];
const star = '<path d="M0-5Q0 0 4 0 0 0 0 5 0 0-4 0 0 0 0-5" fill="#e8b35b"/>';

// 同一张牌的插图在手牌、底牌和桌面共用。图案只注册一次，角标独立于叠牌宽度。
export function deckArt() {
  const holder = document.createElement("div");
  holder.className = "dd-deck";
  holder.setAttribute("aria-hidden", "true");
  holder.innerHTML = `<svg width="0" height="0" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${symbols.map((d, i) => `<symbol id="dd-suit-${i}" viewBox="0 0 50 50"><path d="${d}" fill="currentColor"/></symbol>`).join("")}
      <symbol id="dd-back" viewBox="0 0 100 142">
        <rect x="6" y="6" width="88" height="130" rx="6" fill="#732039"/>
        <path d="M50 7 92 71 50 135 8 71Z" fill="#9e3450" stroke="#f2be79" stroke-width="1.5"/>
        <g fill="none" stroke="#f2be79" stroke-width="1.2">
          ${[0,180].map(deg=>`<g transform="rotate(${deg} 50 71)">
            <path d="M12 50V22q10 0 10-10h56q0 10 10 10v28M16 43V25q9 0 9-9h50q0 9 9 9v18"/>
            <path d="M15 71 50 17 85 71M20 71 50 26 80 71M25 71 50 35 75 71"/>
            <circle cx="29" cy="24" r="3"/><circle cx="71" cy="24" r="3"/>
            <g transform="translate(50 35)">${star}</g>
          </g>`).join("")}
          <circle cx="50" cy="71" r="25" fill="#661a31" stroke-width="2"/>
          <circle cx="50" cy="71" r="21" stroke-dasharray="2 2"/>
        </g>
        <path fill="#ffdc94" d="m35 63 8 5 7-10 7 10 8-5-4 14H39Zm5 17h20v3H40Z"/>
      </symbol>
      ${["J", "Q", "K"].map(courtArt).join("")}
    </defs>
  </svg>`;
  return holder;
}

function icon(name) {
  return `<svg aria-hidden="true"><use href="#dd-${name}"/></svg>`;
}

// 坐标按整张纸牌的 100 × 142 画布计算，叠放只改变可见区域。
function pips(n, suit) {
  const pip = (x, y, size = 19) => `<use href="#dd-suit-${suit}" width="${size}" height="${size}"
    transform="translate(${x} ${y}) rotate(${y > 71 ? 180 : 0}) translate(${-size/2} ${-size/2})"/>`;
  if (n === 1) return `<svg viewBox="0 0 100 142">
    ${suit === 2 ? `<path d="M50 31 81 71 50 111 19 71Z" fill="none" stroke="#bf914c" stroke-width="1.5"/>
      <g transform="translate(50 41)">${star}</g><g transform="translate(50 101)">${star}</g>` : ""}
    ${pip(50, 71, suit === 2 ? 46 : 36)}
  </svg>`;
  const rows = n <= 5 ? [23, 119] : n < 9 ? [23, 71, 119] : [23, 55, 87, 119];
  let marks = "";
  for (const x of n < 4 ? [50] : [31, 69]) {
    for (const y of rows) marks += pip(x, y);
  }
  if (n === 3 || n === 5 || n === 9) marks += pip(50, 71);
  if (n === 7 || n === 8) marks += pip(50, 47);
  if (n === 8) marks += pip(50, 95);
  if (n === 10) marks += pip(50, 39) + pip(50, 103);
  return `<svg viewBox="0 0 100 142">${marks}</svg>`;
}

function portrait(face, suit) {
  return `<svg viewBox="0 0 100 142">
    <use href="#dd-court-${face}" x="21" y="18.8" width="58" height="104.4"/>
    <use href="#dd-suit-${suit}" x="22" y="20" width="13" height="13"/>
    <use href="#dd-suit-${suit}" x="22" y="20" width="13" height="13" transform="rotate(180 50 71)"/>
  </svg>`;
}

export function cardView(id, interactive) {
  const card = document.createElement(interactive ? "button" : "span");
  card.className = "dd-card";
  if (id == null) {
    card.classList.add("dd-back");
    card.innerHTML = `<span class="dd-paper">${icon("back")}</span>`;
    card.setAttribute("aria-label", "未揭开");
    return card;
  }
  const value = rank(id);
  const face = value < 11 ? value : faces[value - 11];
  const joker = value >= 16;
  const suit = id % 4;
  const pip = joker ? "王" : icon("suit-" + suit);
  const art = joker ? jokerArt(suit % 2 === 1)
    : value >= 11 && value <= 13 ? portrait(face, suit) : pips(value > 13 ? value - 13 : value, suit);
  card.dataset.rank = value;
  card.classList.toggle("dd-red", suit % 2 === 1);
  card.classList.toggle("dd-joker", joker);
  card.setAttribute("aria-label", joker ? face + "王" : suits[suit] + face);
  card.innerHTML = `<span class="dd-paper" aria-hidden="true">
    <span class="dd-index"><b>${face}</b>${pip}</span>
    <span class="dd-picture">${art}</span>
    <span class="dd-index dd-inverse"><b>${face}</b>${pip}</span>
  </span>`;
  if (interactive) {
    card.type = "button";
    card.dataset.card = id;
    card.setAttribute("aria-pressed", "false");
  } else card.setAttribute("role", "img");
  return card;
}
