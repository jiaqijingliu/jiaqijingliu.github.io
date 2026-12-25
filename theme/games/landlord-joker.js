// 同一套线稿分两版套色。轮廓和五官单独着墨，小牌也能辨认。
export function jokerArt(red) {
  const [ruby, blue, gold, cream, skin, blush, shade] = red
    ? ["#cf2033", "#174582", "#ffbf32", "#fff4cf", "#ffd5a1", "#e97655", "#822337"]
    : ["#565656", "#252525", "#c0c0c0", "#fafafa", "#e4e4e4", "#9b9b9b", "#303030"];
  const bell = (x, y) => `
    <g transform="translate(${x} ${y})" stroke-width=".95">
      <circle r="3" fill="${gold}"/>
      <path d="M-2.8.4Q0 2 2.8.4M0 1v2" fill="none"/>
      <path d="M-1.6-.8q.5-1 1.4-1" fill="none" stroke="white"/>
    </g>`;

  return `<svg viewBox="0 0 100 142" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <g stroke="#171717" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
      <!-- 凌空的一腿与翘头鞋 -->
      <path fill="${ruby}" d="M54 78Q64 72 68 79L72 99 64 102Q63 91 59 87L54 88Z"/>
      <path fill="${cream}" stroke-width=".8" d="m60 86 9-4 .7 4-8 4Zm3 8 7-4 .8 4-7 4Z"/>
      <path fill="${blue}" d="M62 99 72 96Q72 103 78 100L81 95Q86 102 78 106L65 111Q62 109 64 104Z"/>
      <path fill="${gold}" d="m61 98 4 1 2-4 3 2 3-4 1 6-10 4Z"/>
      <path fill="none" stroke="${gold}" stroke-width="1.4" d="m66 108 11-4m-10-1 3 2 2-4 3 2"/>
      ${bell(81, 94)}

      <!-- 着地的一腿 -->
      <path fill="${blue}" d="M36 86 47 89Q45 102 39 116L32 115Q35 106 36 86Z"/>
      <path fill="${cream}" stroke-width=".8" d="m36 94 9 5-1 4-9-5Zm-1 8 8 5-1.5 4-7.5-5Z"/>
      <path fill="${ruby}" d="M32 112 40 115Q41 122 51 122L55 118Q57 128 47 128H29Q26 125 30 121Z"/>
      <path fill="${gold}" d="m30 108 4 4 4-3 1 5 5-1-4 6-10-4Z"/>
      <path fill="${shade}" d="M29 123Q50 130 55 121Q54 129 46 129H28Z" stroke-width="1"/>
      <path fill="none" stroke="${gold}" stroke-width="1.5" d="m33 117 2 4 3-2 2 4 3-2 2 3"/>
      ${bell(55, 118)}

      <!-- 绸缎灯笼裤 -->
      <path fill="${blue}" d="M42 74Q50 68 62 72Q64 79 59 88Q51 90 46 86L40 81Z"/>
      <path fill="${gold}" stroke-width="1" d="M58 71Q56 80 59 88L64 87Q61 78 64 72Z"/>
      <path fill="none" stroke="${cream}" stroke-width="1.25" d="M49 77Q53 75 55 76M49 82l6 2"/>
      <path fill="${ruby}" d="M36 72Q25 79 33 91L45 95Q56 88 52 77L47 71Z"/>
      <path fill="${gold}" d="M31 89Q39 94 48 92L46 97Q37 97 31 93Z"/>
      <path fill="none" stroke="${cream}" stroke-width="1.3" d="M35 80q-3 5 1 9m4-8q-3 5 0 10m6-9q2 3-1 8"/>

      <!-- 远侧衣袖 -->
      <path fill="${ruby}" d="M49 51Q57 49 61 58L66 51 72 54Q68 65 63 68Q56 71 48 60Z"/>
      <path fill="${blue}" d="M55 66Q59 63 62 57L66 51 71 54Q67 65 63 68Q59 70 55 66Z"/>
      <path fill="${gold}" stroke-width="1" d="m60 62 1-4 3 3-1 4Z"/>
      <path fill="${cream}" d="m62 55 1-4 4 1 1-4 4 3 2 6-4-1-2 3Z"/>

      <!-- 菱花权杖 -->
      <path fill="${gold}" d="m64 68 11-39 2 1-10 39Z"/>
      <path fill="${ruby}" d="m70 22 4 3 4-8 2 9 5-3-5 9-8-2Z"/>
      <path fill="${gold}" d="m71 28 10 2-2 4-8-2Z"/>
      <path fill="${blue}" d="m76 24 3-2 1 4-3 2Z" stroke-width=".85"/>
      ${bell(79, 16)}
      <path fill="${cream}" d="M66 51Q64 46 68 44L70 42 71 46Q78 45 76 49L75 53Q71 57 66 51Z"/>
      <path fill="none" stroke-width=".85" d="m70 46-1 3m4-1 3 1m-4 2 3 1"/>

      <!-- 交错拼色的短上衣、腰带和垂饰 -->
      <path fill="${blue}" d="M31 49Q43 44 54 50L52 68 59 75 52 74 48 83 41 77 34 82 32 75 27 73 35 66Z"/>
      <path fill="${ruby}" d="M43 51 54 50 52 68 45 70Z"/>
      <path fill="${gold}" stroke-width="1" d="m38 57 4 4-2 5-4-5Zm10-2 4 4-3 6-3-5Z"/>
      <path fill="${gold}" d="M33 68Q44 71 53 65L54 70Q44 76 32 73Z"/>
      <path fill="${shade}" d="m40 69 7-1 1 5-7 1Z" stroke-width="1"/>
      <path fill="${gold}" stroke="none" d="m42 70 4-.6.4 2-4 .6Z"/>
      <path fill="${ruby}" d="m33 73 9 1-8 8Z"/>
      <path fill="${gold}" d="M47 74 52 72 48 81Z" stroke-width=".8"/>
      ${bell(48, 83)}

      <!-- 舒展的手臂与荷叶袖口 -->
      <path fill="${ruby}" d="M34 49Q21 48 23 60L19 70 25 73 33 62Q40 57 34 49Z"/>
      <path fill="${blue}" d="M23 60Q27 64 33 62L25 73 19 70Z"/>
      <path fill="none" stroke="${gold}" stroke-width="1.6" d="M26 58q0-5 5-6m-1 8 4-6m-11 13 2 2 2-3-2-2Z"/>
      <path fill="${cream}" d="M19 71Q15 71 13 76L18 75Q13 80 17 81Q16 85 20 83L26 77 24 73Z"/>
      <path fill="none" stroke-width=".85" d="m17 81 4-4m-1 6 3-5"/>
      <path fill="${cream}" d="m18 67 3 2 3-2 1 4 4 1-3 6-3-3-4 1 1-3-4-1Z"/>

      <!-- 百褶领与蓬松卷发 -->
      <path fill="${cream}" d="m38 42-10 2 3 5-5 3 9 2 1 4 6-3 4 4 4-5 7 2-1-5 5-2-8-6Z"/>
      <path fill="none" stroke-width=".85" d="M41 46 31 51m11-4-5 7m8-6 1 8m3-9 5 6m-3-7 6 3"/>
      <path fill="${shade}" d="M32 27Q27 30 31 35Q25 43 34 43Q35 49 43 43L42 27Z"/>
      <path fill="none" stroke="${gold}" stroke-width="1.15" d="M34 30Q29 35 34 36M32 38q-3 3 2 3m2-1q-1 5 4 3"/>

      <!-- 侧脸、弯眉和笑靥 -->
      <path fill="${skin}" d="M35 27 53 25 54 32Q63 36 54 38Q54 46 48 48Q42 49 37 41Q31 40 34 35L36 36Z"/>
      <path fill="${blush}" stroke="none" d="M39 38Q40 34 44 36Q47 40 41 41Z"/>
      <path fill="${ruby}" d="M53 33q3-2 5 1 1 4-5 3" stroke-width=".9"/>
      <path fill="none" d="m41 32q2-4 6-2m3-1 2-1m-9 6 3-2 2 1"/>
      <ellipse cx="51.5" cy="32" rx=".85" ry="1.65" fill="#171717" stroke="none"/>
      <path fill="${cream}" stroke-width="1" d="M42 39Q48 41 54 38Q49 48 42 39Z"/>
      <path fill="${ruby}" stroke-width=".85" d="M45 42Q49 43 52 41Q49 47 45 42Z"/>

      <!-- 三叉垂铃帽 -->
      <path fill="${ruby}" d="M32 30Q27 16 19 31Q18 10 37 19Q42 10 51 13Q63 15 65 25Q58 18 53 27Z"/>
      <path fill="${blue}" d="M32 30Q28 17 37 13Q47 10 51 18L42 28Z"/>
      <path fill="${gold}" d="M42 28Q43 9 58 13Q49 16 50 27Z" stroke-width="1"/>
      <path fill="none" stroke="${cream}" stroke-width="1.2" d="M23 22q3-5 9 0m3 2q-1-6 5-7m16-1q4 0 6 4"/>
      <path fill="${gold}" d="M31 28Q40 24 54 23L56 28Q43 28 32 33Z"/>
      <path fill="${ruby}" stroke-width=".8" d="m35 29 1-2 3 1-1 2Zm8-2 2-2 2 1-1 2Zm7-1 1-2 3 1-1 2Z"/>
      ${bell(19, 32)}
      ${bell(37, 12)}
      ${bell(65, 26)}
    </g>
  </svg>`;
}
