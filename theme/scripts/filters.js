const view = document.getElementById("view");

function filterProjects(e) {
  const chip = e.target.closest(".proj-filter__chip");
  if (!chip || !view.contains(chip)) return;

  const want = chip.dataset.filter;

  for (const c of view.querySelectorAll(".proj-filter__chip")) {
    const active = c === chip;
    c.classList.toggle("is-active", active);
    c.setAttribute("aria-pressed", String(active));
  }

  for (const note of view.querySelectorAll(".proj-cat-note__item")) {
    note.hidden = note.dataset.noteFor !== want;
  }

  let shown = 0;
  for (const card of view.querySelectorAll(".proj-card")) {
    const match = want === "all" || card.dataset.category === want;
    card.hidden = !match;
    if (match) shown++;
  }

  const empty = view.querySelector(".proj-empty");
  if (empty) empty.hidden = shown > 0;
}

// 索引仅在有关键词时加载，交互和切页期间共享同一请求。失败后下一次输入可重试。
let index;
let pending = false;
async function loadIndex() {
  if (pending) return;
  pending = true;
  try {
    const response = await fetch("/search.json");
    if (!response.ok) throw new Error("无法读取正文索引");
    const data = await response.json();
    index = new Map(Object.entries(data).map(([path, body]) =>
      [path, { body, text: body.toLowerCase() }]));
  } catch {
    applyBlogFilter(false, true);
    return;
  } finally {
    pending = false;
  }
  applyBlogFilter(false);
}

// 同一列表反复调整筛选条件时复用文章元数据，切页后允许浏览器回收旧节点。
const metadata = new WeakMap();
function readRow(row) {
  if (!metadata.has(row)) {
    const title = row.querySelector(".blog-row__title a");
    const summary = row.querySelector(".blog-row__summary");
    const tags = [...row.querySelectorAll(".tag")].map(el => el.textContent);
    metadata.set(row, {
      path: title.getAttribute("href"),
      tags,
      meta: [title.textContent, summary.textContent, ...tags, row.dataset.category].join(" ").toLowerCase(),
      summary,
      excerpt: row.querySelector(".blog-row__excerpt"),
      year: row.querySelector(".blog-row__year"),
    });
  }
  return metadata.get(row);
}

function showExcerpt(node, body, start, length) {
  const left = Math.max(0, start - 10);
  const right = start + length;
  const mark = document.createElement("mark");
  mark.textContent = body.slice(start, right);
  node.replaceChildren(
    (left ? "…" : "") + body.slice(left, start),
    mark,
    body.slice(right, right + 56) + (body.length > right + 56 ? "…" : "")
  );
}

function applyBlogFilter(syncAddress = true, failed = false) {
  const bar = view.querySelector(".blog-filter");
  if (!bar) return;
  const q = bar.querySelector(".blog-search__input").value.trim();
  const tag = bar.querySelector("#blog-tag").value;
  const category = view.querySelector(".blog-cat-chip.is-active")?.dataset.category || "";
  const period = bar.querySelector("#blog-archive").value;
  const range = period === "range";
  bar.querySelector(".blog-date").hidden = !range;
  const archive = range ? "" : period;
  const from = range ? bar.querySelector("#blog-date-from").value : "";
  const to = range ? bar.querySelector("#blog-date-to").value : "";
  const active = !!(q || tag || category || period);
  bar.querySelector(".blog-filter__reset").hidden = !active;

  if (syncAddress && location.pathname === "/blog/") {
    const url = new URL(location.href);
    for (const [name, value] of Object.entries({ q, from, to, category, tag, archive })) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    if (location.href !== url.href) history.replaceState(history.state, "", url);
  }

  const loading = q && !index && !failed;
  if (loading) loadIndex();
  const terms = q ? q.toLowerCase().split(/\s+/) : [];
  let shown = 0;
  let lastYear = "";
  for (const row of view.querySelectorAll(".blog-row")) {
    const date = row.dataset.date;
    const { path, tags, meta, summary, excerpt, year } = readRow(row);
    const missing = terms.filter(term => !meta.includes(term));
    const article = index?.get(path);
    row.hidden = (from && date < from) || (to && date > to)
      || !date.startsWith(archive) || (category && row.dataset.category !== category)
      || (tag && !tags.includes(tag)) || missing.some(term => !article?.text.includes(term));
    if (row.hidden) continue;
    shown++;

    summary.hidden = missing.length > 0;
    excerpt.hidden = !summary.hidden;
    if (summary.hidden) showExcerpt(excerpt, article.body, article.text.indexOf(missing[0]), missing[0].length);

    year.classList.toggle("is-repeat", year.textContent === lastYear);
    lastYear = year.textContent;
  }

  const count = view.querySelector(".blog-count");
  const status = loading ? " · 正在搜索正文…" : failed && q ? " · 正文搜索暂不可用" : "";
  count.textContent = (active ? `找到 ${shown} 篇` : `共 ${count.dataset.total} 篇`) + status;
  view.querySelector(".blog-no-match").hidden = !active || shown > 0 || loading;
}

function setCategory(value) {
  const chips = [...view.querySelectorAll(".blog-cat-chip")];
  const selected = chips.find(chip => chip.dataset.category === value) || chips[0];
  for (const chip of chips) {
    chip.classList.toggle("is-active", chip === selected);
    chip.setAttribute("aria-pressed", String(chip === selected));
  }
}

function readFilters(query) {
  const bar = view.querySelector(".blog-filter");
  if (!bar) return;
  bar.querySelector(".blog-search__input").value = query.get("q") || "";
  const from = bar.querySelector("#blog-date-from");
  const to = bar.querySelector("#blog-date-to");
  from.value = query.get("from") || "";
  to.value = query.get("to") || "";
  const archive = bar.querySelector("#blog-archive");
  const tag = bar.querySelector("#blog-tag");
  archive.value = from.value || to.value ? "range" : query.get("archive") || "";
  tag.value = query.get("tag") || "";
  if (archive.selectedIndex === -1) archive.selectedIndex = 0;
  if (tag.selectedIndex === -1) tag.selectedIndex = 0;
  setCategory(query.get("category"));
}

let cardObserver = null;

function initCardReveal() {
  cardObserver?.disconnect();
  const cards = view.querySelectorAll(".note-card, .proj-card, .blog-row");
  if (!cards.length) return;

  if (!("IntersectionObserver" in window)) {
    for (const c of cards) c.classList.add("is-revealed");
    return;
  }

  if (!cardObserver) {
    cardObserver = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        en.target.classList.add("is-revealed");
        cardObserver.unobserve(en.target);
      }
    });
  }

  for (const c of cards) cardObserver.observe(c);
}

export function initFilters() {
  view.addEventListener("click", filterProjects);
  view.addEventListener("click", (event) => {
    const chip = event.target.closest(".blog-cat-chip");
    if (chip) setCategory(chip.dataset.category);
    else if (event.target.closest(".blog-filter__reset")) readFilters(new URLSearchParams());
    else return;
    applyBlogFilter();
  });
  view.addEventListener("input", (event) => {
    if (event.target.closest(".blog-filter") && !event.isComposing) applyBlogFilter();
  });
  view.addEventListener("compositionend", (event) => {
    if (event.target.closest(".blog-search__input")) applyBlogFilter();
  });
  document.addEventListener("view:rendered", ({ detail }) => {
    if (!detail.initial && !detail.changed) return;
    readFilters(new URLSearchParams(location.search));
    applyBlogFilter(false);
    initCardReveal();
  });
}
