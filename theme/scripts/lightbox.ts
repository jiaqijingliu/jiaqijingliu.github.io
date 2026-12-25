import { createApp } from "vue";
import styles from "../styles/_lightbox.scss?inline";
import Lightbox from "../components/Lightbox.vue";

// 只在用户点开图片时加载 Vue。关闭或切页后销毁弹窗并释放原图。
export function showLightbox(links: HTMLAnchorElement[], index: number, signal: AbortSignal) {
  const images = links.map(link => {
    const img = link.querySelector("img");
    return { src: link.href, preview: img?.currentSrc, alt: img?.alt || "" };
  });
  const host = document.createElement("div");
  const app = createApp(Lightbox, { images, index, onClose: close });
  function close() {
    if (!host.isConnected) return;
    signal.removeEventListener("abort", close);
    app.unmount();
    host.remove();
    if (!signal.aborted) links[index]?.focus({ preventScroll: true });
  }
  document.body.append(host);
  app.mount(host);
  const style = document.createElement("style");
  style.textContent = styles;
  host.append(style);
  signal.addEventListener("abort", close, { once: true });
}
