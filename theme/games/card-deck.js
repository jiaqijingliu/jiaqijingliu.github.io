import { courtArt } from "./landlord-court.js";
import { jokerArt } from "./landlord-joker.js";

export const SUIT_NAMES = ["梅花", "方块", "黑桃", "红桃"];
export const SUIT_SYMBOLS = ["♣", "♦", "♠", "♥"];

const suitPaths = [
  "M25 3a12 12 0 0 1 8 21 11 11 0 1 1-5 13l5 10H17l5-10a11 11 0 1 1-5-13A12 12 0 0 1 25 3",
  "M25 1 44 25 25 49 6 25Z",
  "M25 1C20 11 3 17 3 29a12 12 0 0 0 19 9l-5 9h16l-5-9a12 12 0 0 0 19-9C47 17 30 11 25 1",
  "M25 47C19 38 2 28 2 16 2 2 19-1 25 12 31-1 48 2 48 16 48 28 31 38 25 47",
];
const star = '<path d="M0-5Q0 0 4 0 0 0 0 5 0 0-4 0 0 0 0-5" fill="#e8b35b"/>';

// 牌面矢量符号按 prefix 隔离，避免站内切换纸牌游戏时出现重复 symbol id。
export function createDeckArt(prefix, {
  outer = "#1f3c69",
  inner = "#2e5a94",
  center = "#183058",
  gold = "#f2c67d",
  emblem = "crown",
} = {}) {
  const holder = document.createElement("div");
  holder.className = "cg-deck";
  holder.setAttribute("aria-hidden", "true");
  const crest = emblem === "heart"
    ? `<path fill="#ffd995" d="M50 86C44 77 32 69 32 60c0-8 11-11 18-2 7-9 18-6 18 2 0 9-12 17-18 26Z"/>`
    : `<path fill="#ffdc94" d="m35 63 8 5 7-10 7 10 8-5-4 14H39Zm5 17h20v3H40Z"/>`;
  holder.innerHTML = `<svg width="0" height="0" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${suitPaths.map((d, i) => `<symbol id="${prefix}-suit-${i}" viewBox="0 0 50 50"><path d="${d}" fill="currentColor"/></symbol>`).join("")}
      <symbol id="${prefix}-back" viewBox="0 0 100 142">
        <rect x="6" y="6" width="88" height="130" rx="6" fill="${outer}"/>
        <path d="M50 7 92 71 50 135 8 71Z" fill="${inner}" stroke="${gold}" stroke-width="1.5"/>
        <g fill="none" stroke="${gold}" stroke-width="1.2">
          ${[0, 180].map(deg => `<g transform="rotate(${deg} 50 71)">
            <path d="M12 50V22q10 0 10-10h56q0 10 10 10v28M16 43V25q9 0 9-9h50q0 9 9 9v18"/>
            <path d="M15 71 50 17 85 71M20 71 50 26 80 71M25 71 50 35 75 71"/>
            <circle cx="29" cy="24" r="3"/><circle cx="71" cy="24" r="3"/>
            <g transform="translate(50 35)">${star}</g>
          </g>`).join("")}
          <circle cx="50" cy="71" r="25" fill="${center}" stroke-width="2"/>
          <circle cx="50" cy="71" r="21" stroke-dasharray="2 2"/>
        </g>
        ${crest}
      </symbol>
      ${["J", "Q", "K"].map(f => courtArt(f).replaceAll("dd-court-", prefix + "-court-")).join("")}
    </defs>
  </svg>`;
  return holder;
}

function icon(prefix, name) {
  return `<svg aria-hidden="true"><use href="#${prefix}-${name}"/></svg>`;
}

function pips(prefix, n, suit) {
  const pip = (x, y, size = 19) => `<use href="#${prefix}-suit-${suit}" width="${size}" height="${size}"
    transform="translate(${x} ${y}) rotate(${y > 71 ? 180 : 0}) translate(${-size / 2} ${-size / 2})"/>`;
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

function portrait(prefix, face, suit) {
  return `<svg viewBox="0 0 100 142">
    <use href="#${prefix}-court-${face}" x="21" y="18.8" width="58" height="104.4"/>
    <use href="#${prefix}-suit-${suit}" x="22" y="20" width="13" height="13"/>
    <use href="#${prefix}-suit-${suit}" x="22" y="20" width="13" height="13" transform="rotate(180 50 71)"/>
  </svg>`;
}

function faceLabel(rankValue) {
  if (rankValue === 11) return "J";
  if (rankValue === 12) return "Q";
  if (rankValue === 13) return "K";
  if (rankValue === 14) return "A";
  if (rankValue === 15) return "2";
  if (rankValue === 16) return "小";
  if (rankValue === 17) return "大";
  return String(rankValue);
}

// 统一渲染一张纸牌。rankValue 支持 2..14（A=14）或 3..17（2=15, 小王=16, 大王=17）。
export function createCardView({
  id,
  prefix,
  suit = 0,
  rankValue = 0,
  interactive = false,
  badge = "",
  ariaExtra = "",
  back = false,
}) {
  const card = document.createElement(interactive ? "button" : "span");
  card.className = "cg-card";
  if (back || id == null) {
    card.classList.add("cg-back");
    card.innerHTML = `<span class="cg-paper">${icon(prefix, "back")}</span>`;
    card.setAttribute("aria-label", "未揭开");
    return card;
  }
  const joker = rankValue >= 16;
  const red = joker ? rankValue === 17 : suit % 2 === 1;
  const face = faceLabel(rankValue);
  const pip = joker ? "王" : icon(prefix, "suit-" + suit);
  let art;
  if (joker) {
    art = jokerArt(red);
  } else if (rankValue >= 11 && rankValue <= 13) {
    art = portrait(prefix, face, suit);
  } else {
    const pipCount = rankValue === 14 ? 1 : rankValue === 15 ? 2 : rankValue;
    art = pips(prefix, pipCount, suit);
  }
  card.dataset.rank = String(rankValue);
  card.dataset.suit = String(suit);
  card.classList.toggle("cg-red", red);
  card.classList.toggle("cg-joker", joker);
  const label = (joker ? face + "王" : SUIT_NAMES[suit] + face) + (ariaExtra ? " " + ariaExtra : "");
  card.setAttribute("aria-label", label);
  const badgeHtml = badge ? `<span class="cg-badge">${badge}</span>` : "";
  card.innerHTML = `<span class="cg-paper" aria-hidden="true">
    <span class="cg-index"><b>${face}</b>${pip}</span>
    <span class="cg-picture">${art}</span>
    <span class="cg-index cg-inverse"><b>${face}</b>${pip}</span>
    ${badgeHtml}
  </span>`;
  if (interactive) {
    card.type = "button";
    card.dataset.card = String(id);
    card.setAttribute("aria-pressed", "false");
  } else {
    card.setAttribute("role", "img");
  }
  return card;
}
