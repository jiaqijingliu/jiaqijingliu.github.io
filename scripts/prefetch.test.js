const test = require("node:test");
const assert = require("node:assert/strict");
const { initPrefetch } = require("../theme/scripts/prefetch.js");

const page = '<main id="view" data-route="blog"></main>';
const response = () => new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });

function setup(t, request = async () => response()) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const requests = t.mock.method(globalThis, "fetch", request).mock;
  const events = {};
  globalThis.location = new URL("https://example.org/");
  globalThis.document = { addEventListener: (type, fn) => { events[type] = fn; } };
  navigator.connection = new EventTarget();
  t.after(() => {
    delete globalThis.document;
    delete globalThis.location;
    delete navigator.connection;
  });
  const load = initPrefetch((link) => new URL(link.href, location));
  function send(path, type = "pointerover", pointerType = "mouse") {
    const link = { href: path, isConnected: true, contains: () => false, matches: () => true };
    events[type]({ type, pointerType, target: { closest: () => link } });
  }
  const tick = (ms = 200) => t.mock.timers.tick(ms);
  const click = (path, signal = new AbortController().signal) => load(new URL(path, location), signal);
  return { requests, send, click, tick, events };
}

test("快速划过、触屏、弱网、隐藏页、当前页、外站和游戏均不预取", (t) => {
  const { requests, send, tick, events } = setup(t);
  send("/blog/");
  tick(50);
  send("/blog/", "pointerout");
  tick();
  send("/blog/", "pointerover", "touch");
  tick();
  for (const url of ["/#notes", "https://example.net/blog/", "/game/minesweeper/"]) {
    send(url);
    tick();
  }
  navigator.connection.saveData = true;
  send("/about/");
  tick();
  navigator.connection.saveData = false;
  navigator.connection.effectiveType = "3g";
  send("/about/");
  tick();
  navigator.connection.effectiveType = "4g";
  send("/blog/");
  document.hidden = true;
  events.visibilitychange();
  tick();
  assert.equal(requests.callCount(), 0);
});

test("键盘聚焦与悬停共享一次预取，点击复用进行中的 HTML", async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  const { requests, send, click, tick } = setup(t, () => promise);
  send("/blog/", "focusin");
  tick();
  send("/blog/");
  tick();
  assert.equal(requests.callCount(), 1);
  const going = click("/blog/#section");
  resolve(response());
  assert.deepEqual(await going, { html: page, missing: false });
  assert.equal(requests.callCount(), 1);
});

test("仅缓存一个目的地，复用已完成的响应，超时后正常取页", async (t) => {
  const { requests, send, click, tick } = setup(t);
  send("/blog/");
  tick();
  send("/about/");
  tick();
  assert.equal(requests.calls[0].arguments[1].signal.aborted, true);
  await new Promise(setImmediate);
  await click("/about/");
  assert.equal(requests.callCount(), 2);
  send("/blog/");
  tick();
  tick(20_000);
  await click("/blog/");
  assert.equal(requests.callCount(), 4);
});

test("预取失败时发起普通请求，取消导航则不再重试", async (t) => {
  const { requests, send, click, tick } = setup(t, async (_, options) => {
    if (options.priority === "low") throw new Error("离线");
    return response();
  });
  send("/blog/");
  tick();
  assert.equal((await click("/blog/")).html, page);
  assert.equal(requests.callCount(), 2);
  send("/about/");
  tick();
  const next = new AbortController();
  const pending = click("/about/", next.signal);
  next.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(requests.callCount(), 3);
});
