// 站内链接在浏览器里使用根路径。给搜索引擎、分享卡片和订阅器的地址使用完整域名。
const absolute = (site, path) => new URL(path, site.url).href;

// 属性值、XML 文本节点都需要转义。控制字符会导致整份 RSS 无法解析。
function escape(value) {
  return String(value)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function dateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().startsWith(value) ? value : undefined;
}

function structuredData(site, page, url, image, description) {
  const person = { "@type": "Person", name: site.name, sameAs: site.github };
  const website = { "@type": "WebSite", name: site.name, url: absolute(site, "/") };
  const data = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.title, url, description, image,
    inLanguage: site.language,
  };
  if (page.route === "home") return { ...data, ...website, publisher: person };
  data.isPartOf = website;
  if (page.post) {
    return {
      ...data,
      "@type": "BlogPosting",
      headline: page.post.title,
      mainEntityOfPage: url,
      author: person,
      datePublished: dateOnly(page.post.date),
      dateModified: dateOnly(page.post.updated),
      articleSection: page.post.category || undefined,
      keywords: page.post.tags?.length ? page.post.tags : undefined,
    };
  }
  if (page.route === "about") return { ...data, "@type": "AboutPage", mainEntity: person };
  if (page.route === "blog" || page.route === "projects") data["@type"] = "CollectionPage";
  return data;
}

function head(site, page) {
  // 导航切换时，客户端从同一份静态页面替换 head > [data-seo]。
  const title = page.route === "home" ? site.name : `${page.title} | ${site.name}`;
  const description = page.description || page.post?.summary || site.description;
  const tags = [`<title data-seo>${escape(title)}</title>`];
  function meta(name, value) {
    const key = /^(og|article):/.test(name) ? "property" : "name";
    tags.push(`<meta data-seo ${key}="${name}" content="${escape(value)}" />`);
  }
  meta("description", description);
  if (page.route === "error") {
    meta("robots", "noindex");
    return tags.join("\n    ");
  }
  const url = absolute(site, page.path);
  const image = absolute(site, site.image);
  tags.push(`<link data-seo rel="canonical" href="${escape(url)}" />`);
  meta("og:type", page.post ? "article" : "website");
  meta("og:site_name", site.name);
  meta("og:locale", site.language.replace("-", "_"));
  meta("og:title", page.title);
  meta("og:description", description);
  meta("og:url", url);
  meta("og:image", image);
  if (dateOnly(page.post?.date)) meta("article:published_time", page.post.date);
  if (dateOnly(page.post?.updated)) meta("article:modified_time", page.post.updated);
  meta("twitter:card", "summary_large_image");
  meta("twitter:title", page.title);
  meta("twitter:description", description);
  meta("twitter:image", image);

  // script 是原始文本，不能套用 HTML 实体。编码所有 < 以防正文含有结束标签。
  const data = structuredData(site, page, url, image, description);
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  tags.push(`<script data-seo type="application/ld+json">${json}</script>`);
  return tags.join("\n    ");
}

function sitemap(site, pages) {
  const items = pages.filter((page) => page.route !== "error").map((page) => {
    // 只写明确提供的更新时间，避免每次构建都让所有文章看似刚刚改过。
    const updated = dateOnly(page.post?.updated || page.updated);
    const modified = updated ? `<lastmod>${updated}</lastmod>` : "";
    return `  <url><loc>${escape(absolute(site, page.path))}</loc>${modified}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items.join("\n")}
</urlset>
`;
}

function feed(site, posts) {
  const items = posts.map((post) => {
    const url = escape(absolute(site, post.path));
    const pub = dateOnly(post.date) ? `<pubDate>${new Date(post.date).toUTCString()}</pubDate>` : "";
    return `    <item>
      <title>${escape(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description>${escape(post.summary)}</description>
      ${pub}
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(site.name)}</title>
    <link>${escape(absolute(site, "/"))}</link>
    <atom:link href="${escape(absolute(site, "/feed.xml"))}" rel="self" type="application/rss+xml" />
    <description>${escape(site.description)}</description>
    <language>${escape(site.language)}</language>
${items.join("\n")}
  </channel>
</rss>
`;
}

function robots(site) {
  return `User-agent: *
Content-Signal: ai-train=no, search=yes, ai-input=yes
Allow: /

Sitemap: ${absolute(site, "/sitemap.xml")}
`;
}

module.exports = { head, sitemap, feed, robots };
