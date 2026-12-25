// 独立矢量图层。图案不依赖字体，出牌者与牌型仍由牌桌上的文字说明。
const art = {
  bomb: `
    <svg class="dd-fx-bomb" viewBox="0 0 108 112">
      <path d="M56 35Q58 5 71 16T89 14" fill="none" stroke="#442636" stroke-width="7"/>
      <path d="M56 35Q58 5 71 16T89 14" fill="none" stroke="#ffba3e" stroke-width="4"/>
      <path d="m42 30 5-12 22 7-4 14Z" fill="#e98427" stroke="#352438" stroke-width="3" stroke-linejoin="round"/>
      <path d="m49 22 13 4-2 5-13-4Z" fill="#ffe997"/>
      <circle cx="45" cy="67" r="39" fill="#191e39" stroke="#ffe6a7" stroke-width="2.8"/>
      <circle cx="40" cy="61" r="32" fill="#353a61"/>
      <ellipse cx="34" cy="49" rx="22" ry="16" transform="rotate(-28 34 49)" fill="#50577e"/>
      <path d="M17 56Q21 43 36 39" fill="none" stroke="#b6dfff" stroke-width="6" stroke-linecap="round"/>
      <circle cx="44" cy="38" r="2.7" fill="#d7f7ff"/>
      <path d="M73 48Q90 80 55 99Q80 78 73 48" fill="#a26367"/>
      <path d="M28 62 45 68Q34 83 28 62M71 57 55 66Q68 78 71 57" fill="#ffd25b"/>
      <path d="M37 81Q51 88 65 77" fill="none" stroke="#fff5c2" stroke-width="3.5" stroke-linecap="round"/>
      <g class="dd-fx-wick">
        <path d="m89 0 3 10 10-4-6 9 10 6-12-1 1 11-6-9-9 6 4-11-11-3 11-2-3-10 7 8Z" fill="#ff931d"/>
        <circle cx="89" cy="16" r="6" fill="#fff88c"/><circle cx="89" cy="16" r="3" fill="white"/>
      </g>
    </svg>
    <svg class="dd-fx-blast" viewBox="0 0 244 140" stroke-linejoin="round">
      <path d="M13 79 56 66 18 35 90 46 88 8 112 29 128 3 144 42 204 9 180 47 234 39 195 71 238 104 170 95 184 128 137 106 105 137 96 111 37 128 65 93Z"
        fill="#ff7331" stroke="#af3926" stroke-width="4"/>
      <path d="M40 77 76 65 51 46 101 55 96 27 117 44 127 20 138 55 180 34 164 60 206 52 174 73 208 93 152 84 165 109 132 98 111 120 103 96 63 111 83 86Z"
        fill="#ffd545" stroke="#ffb326" stroke-width="5"/>
      <path d="m72 76 27-7-14-11 26 5 12-23 8 25 25-12-9 17 28 7-42 6-9 18-11-18-32 10 16-13Z" fill="#fff9b4"/>
      <ellipse cx="123" cy="73" rx="15" ry="10" fill="#fff"/>
    </svg>
    <svg class="dd-fx-ring" viewBox="0 0 300 134" fill="none" stroke="#ffe888" stroke-linecap="round">
      <ellipse cx="150" cy="67" rx="137" ry="51" stroke-width="2.5"/>
      <path d="M11 90C-1 63 8 42 53 23M287 40C310 70 279 102 245 109M105 123q38 10 77 2" stroke-width="4"/>
    </svg>`,

  rocket: `
    <svg class="dd-fx-rocket" viewBox="0 0 104 184" stroke-linejoin="round" stroke-linecap="round">
      <g class="dd-fx-flame">
        <path d="M36 108Q31 130 42 152L45 142 53 182 62 138 66 151Q73 124 66 108Z" fill="#ff642b"/>
        <path d="M40 109 43 137 47 132 53 162 60 131 64 135 65 108Z" fill="#ffca2e"/>
        <path d="M45 111Q45 125 53 139L61 111Z" fill="#fffbd3"/>
      </g>
      <g stroke="#fff8c8" stroke-width="2" fill="none">
        <path d="M14 126v28m6-39v18m68-7v34m7-54v23M31 146v13m43-34v15"/>
      </g>
      <path d="M29 68Q5 78 7 116L33 100H71L97 116Q99 78 75 68Z" fill="#ef5036" stroke="#742639" stroke-width="3"/>
      <path d="M12 98Q15 76 30 74L29 81Q20 83 12 98M86 82Q94 93 93 108L80 99Z" fill="#ff8c42"/>
      <path d="M37 98 32 114H72L67 98Z" fill="#243959" stroke="#19243d" stroke-width="3"/>
      <path d="M29 101Q8 41 52 3Q96 41 75 101Z" fill="#fff3d9" stroke="#70253a" stroke-width="3"/>
      <path d="M54 9Q74 48 60 100H75Q94 47 54 9Z" fill="#e4b791"/>
      <path d="M52 4Q37 18 30 36Q53 30 74 36Q66 17 52 4" fill="#fc5033"/>
      <path d="M52 4Q65 18 65 34L74 36Q66 17 52 4" fill="#c73132"/>
      <path d="m46 17-7 11" stroke="#ffeebb" stroke-width="4"/>
      <path d="M25 83H79L76 96H28Z" fill="#ee4d36"/>
      <path d="m54 78 6 32-8 13-7-13 6-32Z" fill="#fa6431" stroke="#ad3524" stroke-width="2"/>
      <circle cx="52" cy="58" r="18" fill="#e59021" stroke="#90502b" stroke-width="2"/>
      <circle cx="52" cy="57" r="14.5" fill="#15436a" stroke="#ffdb70" stroke-width="3"/>
      <circle cx="50" cy="55" r="10.5" fill="#28bfea"/>
      <path d="M44 56Q44 50 51 49" fill="none" stroke="#c5ffff" stroke-width="3.6"/>
      <path d="M37 111H67" stroke="#baecff" stroke-width="3"/>
    </svg>`,

  plane: `
    <svg class="dd-fx-wake" viewBox="0 0 360 120" preserveAspectRatio="none" fill="none" stroke-linecap="round">
      <path pathLength="100" d="M0 91Q75 82 162 64T360 38" stroke="#fcf5ce" stroke-width="5"/>
      <path pathLength="100" d="M0 98Q75 90 162 75T360 42" stroke="#91e8fa" stroke-width="2"/>
      <path pathLength="100" d="M0 76Q75 71 162 60T360 28" stroke="#b2ecff" stroke-width="1.5"/>
    </svg>
    <div class="dd-fx-pass">
      <svg class="dd-fx-plane" viewBox="0 0 202 112" stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 40h27M1 49h29m-16 8h40M21 70h30" stroke="#dcfbff" stroke-width="3" fill="none"/>
        <path d="M101 41 69 10Q68 4 86 6L136 40Z" fill="#ffb432" stroke="#773f30" stroke-width="2.4"/>
        <path d="M83 12 128 41H118L76 12Z" fill="#fff2ad"/>
        <path d="M159 50Q136 11 106 32L92 45" fill="#7fe8fd" stroke="#163d5b" stroke-width="3"/>
        <path d="M110 34q8-5 16-3" stroke="white" stroke-width="4" fill="none"/>
        <path d="M132 31 139 44" stroke="#1e567d" stroke-width="3"/>
        <path d="M48 53 33 25Q46 19 54 26L72 45Q135 33 166 44L171 67Q149 85 101 75L40 58Z"
          fill="#1591c9" stroke="#193354" stroke-width="3"/>
        <path d="M45 56Q117 59 166 48L166 54Q104 66 54 60Z" fill="#f8feec"/>
        <path d="M75 65Q141 77 165 57L166 67Q136 87 75 65" fill="#146195"/>
        <path d="M47 54 26 63Q30 69 45 66L69 55Z" fill="#ffb329" stroke="#87412c" stroke-width="2"/>
        <path d="M80 48 82 43 86 47 91 47 88 52 89 57 83 54 78 57 79 52 75 48Z" fill="#ffe570"/>
        <path d="M111 63 63 100Q65 109 88 106L144 66Q145 62 137 61Z" fill="#ffb634" stroke="#723431" stroke-width="2.7"/>
        <path d="M111 65 72 96 81 96 124 65ZM94 92 108 93 100 99 86 99Z" fill="#ffea95"/>
        <path d="M157 42Q175 41 178 52L177 61Q174 70 157 72Z" fill="#ff6a42" stroke="#7c2d30" stroke-width="2.4"/>
        <path d="M163 47h7" stroke="#ffd67d" stroke-width="3"/>
        <ellipse cx="180" cy="56" rx="12" ry="44" fill="#d2fbff" opacity=".32"/>
        <g transform="translate(180 56) scale(.28 1)">
          <g class="dd-fx-prop">
            <path d="M0 0C-16-36-3-49 3-41Q10-33 0 0C16 36 3 49-3 41Q-10 33 0 0" fill="#fff9bd"/>
            <path d="M0 0C36-16 49-3 41 3Q33 10 0 0C-36 16-49 3-41-3Q-33-10 0 0" fill="#fff"/>
          </g>
        </g>
        <circle cx="180" cy="56" r="6.5" fill="#ffd449" stroke="#9a4d21" stroke-width="2"/>
      </svg>
    </div>`,
};

export function specialEffect(type) {
  const layer = document.createElement("div");
  layer.className = "dd-fx";
  layer.dataset.effect = type;
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = art[type];
  // 爆炸时径向散射，飞行时依次在轨迹后方留下短暂的光点。
  const total = type === "bomb" ? 16 : 10;
  for (let i = 0; i < total; i++) {
    const spark = document.createElement("i");
    const t = i / total, angle = t * Math.PI * 2;
    const sign = i % 2 ? 1 : -1;
    let x = 50, y = 50, dx, dy, delay;
    if (type === "bomb") {
      dx = Math.cos(angle) * (152 + sign * 20);
      dy = Math.sin(angle) * (86 + sign * 12);
      delay = 294 + i % 4 * 18;
    } else if (type === "rocket") {
      x = 40 + 26 * t;
      y = 78 - 55 * t;
      dx = sign * (20 + i * 3);
      dy = 38 + i * 2;
      delay = 204 + i * 28;
    } else {
      x = 8 + 88 * t;
      y = 71 - 44 * t;
      dx = -25 - i * 2;
      dy = sign * (12 + i * 1.5);
      delay = 185 + i * 42;
    }
    spark.style.cssText = `left:${x}%;top:${y}%;--dx:${dx}px;--dy:${dy}px;animation-delay:${delay}ms`;
    layer.append(spark);
  }
  return layer;
}
