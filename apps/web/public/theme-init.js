// Set the saved palette and mode before the first paint. This file replaces the
// inline script, so the app can use a strict `script-src 'self'` policy.
(function () {
  var KNOWN = ["obsidian", "legacy", "aurum", "tide", "midnight", "ember", "nebula", "rosewood", "aurora"];
  var DARK_ONLY = ["aurum", "tide", "midnight", "ember", "nebula", "rosewood", "aurora"];
  var root = document.documentElement;
  var palette = "obsidian";
  try {
    var storedPalette = window.localStorage.getItem("keyrig.palette");
    if (storedPalette !== null && KNOWN.indexOf(storedPalette) !== -1) {
      palette = storedPalette;
    }
  } catch {
    palette = "obsidian";
  }
  var theme = "dark";
  try {
    var storedMode = window.localStorage.getItem("keyrig.mode");
    if (storedMode === "system") {
      theme =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark";
    } else if (storedMode === "light" || storedMode === "dark") {
      theme = storedMode;
    } else {
      theme = window.localStorage.getItem("keyrig.theme") === "light" ? "light" : "dark";
    }
  } catch {
    theme = "dark";
  }
  if (DARK_ONLY.indexOf(palette) !== -1) {
    theme = "dark";
  }
  root.dataset.palette = palette;
  root.dataset.theme = theme;
})();
