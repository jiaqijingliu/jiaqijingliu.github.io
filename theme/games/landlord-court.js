// 宫廷人像用半幅木刻图案旋转拼接，统一使用红、蓝、黄、黑四色。
const blue = "#193e79", red = "#c82935", gold = "#f5c14a";
const ivory = "#fff7de", ink = "#171823";
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");

function headdress(jack, queen) {
  if (jack) return `<path fill="${red}" d="M24 25Q23 14 40 10 54 2 67 7q15-4 19 10l-5 11-41 2Z"/>
    <path fill="${blue}" d="M28 17q22 4 56-4l-3 10-50 3Z"/>
    <path fill="${ivory}" d="M70 20Q81 1 95 4L86 8l8-1-9 6 6-1Z"/>
    <path fill="${gold}" d="M24 25 74 18 77 24 27 31Z"/>
    <path stroke="${red}" stroke-dasharray="3 3" stroke-width="2" d="M29 27 74 21"/>
    <circle cx="71" cy="21" r="4" fill="${gold}"/>`;
  return `<g fill="${gold}">
    <path d="M34 26 29 5 40 14 42 4 52 14 59 1 65 14 76 4 76 14 87 6 79 26Z"/>
    <path d="M34 18Q56 14 81 18L80 26Q57 22 34 26Z"/>
    ${repeat(5, i => `<path d="M${38 + i*9} 21l3-3 3 3-3 3Z" fill="${i%2 ? blue : red}"/>`)}
    ${queen ? '<circle cx="59" cy="9" r="3.5" fill="#fff8de"/>' : '<path d="M49 1h18M58 1v10"/>'}
  </g>`;
}

function portrait(face) {
  const king = face === "K", queen = face === "Q";
  const hair = queen ? gold : king ? ivory : "#f5b842";
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <path fill="${hair}" d="M35 19Q30 25 36 36L28 55 41 66 66 70 85 58Q78 39 82 21Z"/>
    ${repeat(6, i=>`<path d="M${63+i*3} 25q-7 10-1 20t-3 17" fill="none"/>`)}
    <path fill="${ivory}" d="M37 24 65 23 67 38Q74 30 73 40 72 47 65 47L67 57 51 68 42 56Q32 55 34 48L32 44 35 42 29 40 36 32Z"/>
    <path d="M36 32q4-5 10-1M38 35q4-3 8 0h-8m13-3q6-5 11-1M50 35q5-4 10 0h-10M45 33l-5 9h5M37 47q5-3 12 0M39 50h6M56 40l4-2M68 40l2-2" fill="none"/>
    <circle cx="41" cy="34" r="1.1"/><circle cx="54" cy="34" r="1.1"/>
    ${king ? `<path fill="${ivory}" d="M34 47Q39 57 51 48L61 40 66 36 65 55 54 72 39 63 31 56Z"/>
      <path fill="${ink}" d="M43 44Q37 41 29 49q7 2 14-3 14 7 16-3-6 6-16 1Z"/>
      ${repeat(5,i=>`<path fill="none" d="M${35+i*4} 53q2 5 11 9l-3-6"/>`)}` : ""}
    ${queen ? `<path stroke="${red}" stroke-width="2.2" d="M38 47h8"/>
      <path d="M63 24Q57 42 75 51T65 76L84 71Q96 58 84 47L79 25Z" fill="${gold}"/>
      ${repeat(4,i=>`<path d="M${66+i*3} 25Q${61+i*4} 41 ${76+i*3} 49t-4 20" fill="none"/>`)}
      <circle cx="70" cy="46" r="3.6" fill="${red}"/>` : ""}
    ${headdress(face === "J", queen)}
  </g>`;
}

function staff(face) {
  if (face === "Q") return `
    <path d="M15 82Q25 73 16 47M16 66Q4 64 5 53 14 54 16 66M19 61Q20 52 28 51 29 58 19 61" fill="${blue}" stroke-width="2"/>
    <g fill="${red}">${repeat(6,i=>`<circle cx="16" cy="36" r="5.2" transform="rotate(${i*60} 16 43)"/>`)}</g>
    <circle cx="16" cy="43" r="5" fill="${gold}"/>`;
  if (face === "K") return `
    <path fill="${ivory}" d="M11 66 12 33 17 24 22 33 21 66Z"/><path d="M17 28v37"/>
    <path fill="${gold}" d="M13 85V69H4v-5h25v5h-9v16Z"/>`;
  return `
    <path fill="${gold}" d="M13 86V36l4-11 4 11v50Z"/>
    <path fill="${blue}" d="M16 39 3 32q-4 16 1 24l13-8 14 8q5-8 1-24Z"/>
    <path stroke="${gold}" d="M7 37v13l6-7Zm20 0v13l-6-7Z"/>`;
}

export function courtArt(face) {
  const half = `<g stroke="${ink}" stroke-width="1.35" stroke-linejoin="round">
    <path fill="${blue}" d="M0 90V74L34 55 61 61 100 47V90Z"/>
    <path fill="${red}" d="M4 90 25 64 57 77 95 53 100 90Z"/>
    <path fill="${gold}" d="m27 62 6-8 30 18 28-21 7 7-32 25Z"/>
    <path fill="none" stroke-width="3" d="M30 58 64 78 94 54" stroke-dasharray="2.6 3"/>
    <path fill="${blue}" d="M72 90 95 67 100 71V90Z"/>
    <path fill="${gold}" d="m85 89 6-11 5 11Z"/>
    <path fill="${ivory}" d="M20 81 54 92H12Z"/>
    ${portrait(face)}
    ${staff(face)}
    <path fill="${ivory}" d="M6 85Q4 73 10 72l12-2 1 4 7 1-2 10Z"/>
    <path fill="none" d="m10 76 12-2m-12 6 13-2m-12 5 11-1"/>
    <path d="M0 84h100v6H0Z" fill="${gold}"/>
    ${repeat(6,i=>`<path fill="${i%2 ? red : blue}" d="M${4+i*16} 87l6-3 6 3-6 3Z"/>`)}
  </g>`;
  return `<symbol id="dd-court-${face}" viewBox="0 0 100 180">
    <rect width="100" height="180" fill="#fffdf6"/>${half}
    <g transform="rotate(180 50 90)">${half}</g>
    <rect x="1" y="1" width="98" height="178" stroke="${ink}" fill="none" stroke-width="2"/>
  </symbol>`;
}
