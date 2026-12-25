// 直达页面时脚本在 DOM 就绪后运行。站内跳转时先加载脚本，再替换 #view。
export function register(id, mount) {
  let active, controller;
  function sync() {
    const root = document.getElementById("game-" + id);
    if (root === active) return;
    controller?.abort();
    active = root;
    controller = null;
    if (!root) return;
    controller = new AbortController();
    mount(root, controller.signal);
    root.dataset.mounted = "true";
  }
  document.addEventListener("view:rendered", sync);
  sync();
}
