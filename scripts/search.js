// 仅处理已经发布的正文，跳过模板、注释、图片路径和代码高亮标记。
// 行内标签不插入空格，确保被高亮分隔开的代码或中文可连续搜索。
function articleText(html) {
  return html
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(?:p|br|li|div|h[1-6]|td|th|pre|blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'").replaceAll("&#x27;", "'").replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replace(/\u200b/g, "").replace(/\s+/g, " ").trim();
}

function searchIndex(posts) {
  return Object.fromEntries(posts.map(post => [post.path, articleText(post.html)]));
}

module.exports = { searchIndex };
