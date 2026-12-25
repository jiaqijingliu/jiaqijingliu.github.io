// 首次明确选择保存时才注册。离线时直接通过 Cache Storage 移除，不依赖网络。
const prefix = "stayin-reading-v1:";

async function saveArticle(path: string) {
  const workers = navigator.serviceWorker;
  const script = new URL("/sw.js", location.origin).href;
  const previous = await workers.getRegistration("/");
  if (previous?.active && previous.active.scriptURL !== script) throw new Error("已有其他离线服务");
  await workers.register(script, { scope: "/" });
  const { active } = await workers.ready;
  if (active?.scriptURL !== script) throw new Error("离线服务未就绪");

  await new Promise<void>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = window.setTimeout(() => finish(false), 45_000);
    function finish(success: boolean) {
      window.clearTimeout(timeout);
      port1.close();
      if (success) resolve();
      else reject(new Error("未能保存完整文章"));
    }
    port1.onmessage = ({ data }) => finish(data === true);
    active.postMessage({ type: "save-article", path }, [port2]);
  });
}

function mount() {
  const license = document.querySelector('#view[data-route="post"] .post__license');
  const path = location.pathname;
  if (!license || !/^\/blog\/[a-z0-9-]+\.html$/.test(path) || document.querySelector(".post-offline")) return;
  const row = document.createElement("div");
  row.className = "post-offline";
  const button = document.createElement("button");
  button.type = "button";
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  row.append(button, status);
  license.before(row);

  let saved = false;
  function update() {
    button.textContent = saved ? "移除离线副本" : "保存到本机";
    button.disabled = false;
    status.textContent = saved ? "已保存，断网时可打开原文链接" : "保存后可离线阅读";
  }
  update();
  button.disabled = true;
  caches.match(path, { cacheName: prefix + path }).then((hit) => {
    saved = !!hit;
    update();
  }).catch(() => row.remove());

  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = saved ? "正在移除…" : "正在保存…";
    try {
      if (saved) await caches.delete(prefix + path);
      else await saveArticle(path);
      saved = !saved;
      update();
    } catch {
      button.disabled = false;
      status.textContent = saved ? "移除失败，请重试" : "保存失败，请检查网络和浏览器存储权限后重试";
    }
  });
}

export function initOffline() {
  if (!window.isSecureContext || !("serviceWorker" in navigator) || !("caches" in window)) return;
  document.addEventListener("view:rendered", mount);
}
