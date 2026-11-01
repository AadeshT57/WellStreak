// Runs before first paint so the page never flashes the wrong theme. Kept in sync with src/lib/theme.js.
// Every new tab opens in dark; a choice made in a tab is kept (in sessionStorage) only for that tab.
(function () {
  var theme = 'dark';
  try {
    var choice = sessionStorage.getItem('fs_theme');
    if (choice === 'light') theme = 'light';
    else if (choice === 'system') theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    localStorage.removeItem('fs_theme');
  } catch (e) {}
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  root.style.backgroundColor = theme === 'light' ? '#f8f9fa' : '#0b0f19';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f8f9fa' : '#0b0f19');
})();
