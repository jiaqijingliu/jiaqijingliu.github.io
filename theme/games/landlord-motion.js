import { specialEffect } from "./landlord-special.js";

// 动画不接管出牌逻辑，用户可直接叫分、选牌或中途重发。
export function tableMotion(root, signal) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const hand = root.querySelector("[data-hand]");
  const reserve = root.querySelector("[data-reserve]");
  const trick = root.querySelector("[data-trick]");
  const center = root.querySelector(".dd-center");
  const active = new Set();
  let effect, removal;

  function clear() {
    clearTimeout(removal);
    effect?.remove();
    for (const animation of active) animation.cancel();
    active.clear();
  }
  function run(el, frames, duration, delay = 0) {
    const animation = el.animate(frames, {
      duration, delay, easing: "cubic-bezier(.18,.78,.25,1)", fill: "backwards",
    });
    active.add(animation);
    animation.onfinish = animation.oncancel = () => active.delete(animation);
  }
  const enabled = () => !reduced.matches && !document.hidden && !signal.aborted && !!root.animate;
  reduced.addEventListener("change", clear, { signal });
  signal.addEventListener("abort", clear, { once: true });

  function deal() {
    clear();
    if (!enabled()) return;
    const deck = reserve.getBoundingClientRect();
    const fromX = deck.left + deck.width / 2;
    const fromY = deck.top + deck.height / 2;
    const cards = Array.from(hand.querySelectorAll(".dd-card"));
    const positions = cards.map(card => card.getBoundingClientRect());
    cards.forEach((card, i) => {
      const pos = positions[i];
      const dx = Math.round(fromX - pos.left - pos.width / 2);
      const dy = Math.round(fromY - pos.top - pos.height / 2);
      run(card, [
        { pointerEvents: "none", opacity: 0, transform: `translate(${dx}px,${dy}px) rotate(-25deg) scale(.38)` },
        { opacity: 1, offset: .23 },
        { transform: "translateY(3px) rotate(1deg)", offset: .82 },
        { pointerEvents: "none", opacity: 1, transform: "none" },
      ], 310, i * 25);
    });
    reserve.querySelectorAll(".dd-card").forEach((card, i) =>
      run(card, [{ transform: `translateX(${(1-i)*100}%) rotate(-8deg)` }, { transform: "none" }], 270));
  }

  function reveal(cards) {
    if (!enabled()) return;
    clear();
    reserve.querySelectorAll(".dd-card").forEach((card, i) => run(card, [
      { transform: "perspective(320px) rotateY(-90deg)" },
      { transform: "perspective(320px) rotateY(12deg)" },
      { transform: "none" },
    ], 330, i * 55));
    for (const id of cards) {
      const card = hand.querySelector('[data-card="' + id + '"]');
      if (card) run(card, [
        { opacity: 0, transform: "translateY(-55%) scale(.65)" },
        { opacity: 1, transform: "translateY(-10%)", offset: .72 },
        { transform: "none" },
      ], 380);
    }
  }

  function move(seat, special, node, played) {
    if (!enabled()) return;
    run(node, [{ opacity: 0, transform: "translateY(4px) scale(.82)" }, { opacity: 1, transform: "none" }], 210);
    if (!played) return;
    const dx = seat === 0 ? 0 : (seat === 1 ? 1 : -1) * Math.min(innerWidth * .23, 230);
    const dy = seat ? -60 : 74;
    trick.querySelectorAll(".dd-card").forEach((card, i) => {
      run(card, [
        { opacity: 0, transform: `translate(${dx}px,${dy}px) scale(.72) rotate(${dx/18}deg)` },
        { opacity: 1, transform: "none" },
      ], 240, i * 9);
    });
    if (special) {
      clearTimeout(removal);
      effect?.remove();
      effect = specialEffect(special);
      center.append(effect);
      removal = setTimeout(() => effect.remove(), 900);
      if (special !== "plane") {
        run(root.querySelector("[data-multiplier]"),
          [{ transform: "scale(1)" }, { transform: "scale(1.8)" }, { transform: "scale(1)" }], 380, 245);
      }
    }
  }

  return { deal, reveal, move };
}
