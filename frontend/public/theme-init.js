// Runs before first paint so the page never flashes the wrong theme. Kept in sync with src/lib/theme.js.
(function () {
  var theme = 'dark';
  try {
    var choice = localStorage.getItem('fs_theme');
    theme = choice === 'light' || choice === 'dark' ? choice : window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch (e) {}
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f8f9fa' : '#0b0f19');
})();
