(function () {
  try {
    var d = document.documentElement;
    function read(key) {
      try { return window.localStorage.getItem(key); }
      catch (err) { return null; }
    }
    var t = read("theme") || "dark";
    d.setAttribute("data-theme", t);

    function lum(c) {
      if (!/^#[0-9a-f]{6}$/i.test(String(c))) return 0;
      var n = parseInt(c.slice(1), 16);
      return (
        (0.2126 * ((n >> 16) & 255) +
          0.7152 * ((n >> 8) & 255) +
          0.0722 * (n & 255)) /
        255
      );
    }
    // 保留选择器里的原始色值，只调整当前主题中实际显示的强调色。
    function themeAccent(c, theme) {
      if (!/^#[0-9a-f]{6}$/i.test(c)) c = "#ffffff";
      var L = lum(c);
      var dark = theme === "dark";
      if (dark ? L >= 0.68 : L <= 0.6) return c;
      var n = parseInt(c.slice(1), 16);
      var k = dark ? (0.68 - L) / (1 - L) : 0.38 / L;
      var f = function (v) {
        return Math.round(dark ? v + (255 - v) * k : v * k);
      };
      return (
        "#" +
        (
          (1 << 24) +
          (f((n >> 16) & 255) << 16) +
          (f((n >> 8) & 255) << 8) +
          f(n & 255)
        )
          .toString(16)
          .slice(1)
      );
    }
    function onPrimary(c) {
      return lum(c) > 0.6 ? "#1a1a1a" : "#ffffff";
    }
    window.__fpColor = { themeAccent: themeAccent, onPrimary: onPrimary };

    var c = themeAccent(read("theme-color") || "#ffffff", t);
    d.style.setProperty("--primary", c);
    d.style.setProperty("--on-primary", onPrimary(c));

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && t === "light") meta.setAttribute("content", "#f5f8fc");

    d.setAttribute(
      "data-width",
      read("content-width") ||
        (matchMedia(
          "(max-width: 700px), (pointer: coarse) and (orientation: landscape) and (max-width: 999px) and (max-height: 700px)"
        ).matches
          ? "lg"
          : "md")
    );
    d.setAttribute("data-select", read("text-select") || "off");
    d.setAttribute("data-dock", read("toggle-dock") || "right");
    d.setAttribute("data-bg", read("background") || "particles");
    var dy = parseFloat(read("toggle-y"));
    if (dy) {
      d.style.setProperty("--dock-y", dy + "%");
      d.setAttribute("data-dock-custom", "");
    }
    var fs = parseFloat(read("font-size"));
    if (fs) d.style.fontSize = fs + "px";
  } catch (e) {}
})();
