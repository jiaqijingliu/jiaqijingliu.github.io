import "./site.js";
import { initMusic } from "./music.js";
import { initFilters } from "./filters.js";
import { initReading } from "./reading";
import { initOffline } from "./offline";
import { initNavigation } from "./navigation.js";

initFilters();
initMusic();
initReading();
initOffline();
initNavigation();

// 封面已经铺满视口时不绘制被遮住的背景，移动端也无需下载粒子模拟代码。
const root = document.documentElement;
const narrow = matchMedia("(max-width: 700px), (pointer: coarse) and (orientation: landscape) and (max-width: 999px) and (max-height: 700px)");
function loadBackground() {
  if (document.body.classList.contains("at-cover") || document.hidden) return;
  if (root.dataset.bg === "stars") import("./stars.js");
  if (root.dataset.bg === "particles" && !narrow.matches) import("./particles.js");
}
const observer = new MutationObserver(loadBackground);
observer.observe(root, { attributes: true, attributeFilter: ["data-bg"] });
observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
narrow.addEventListener("change", loadBackground);
document.addEventListener("visibilitychange", loadBackground);
loadBackground();
