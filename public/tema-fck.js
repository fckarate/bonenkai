(() => {
  const key = 'fck-theme';
  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const lightColor = themeColor?.content;
  const toggleSelector = '[data-fck-theme-toggle]';
  let preference;

  function applyTheme(theme) {
    preference = theme === 'dark' ? 'dark' : 'light';
    const dark = preference === 'dark';
    root.dataset.fckTheme = preference;
    root.style.colorScheme = preference;
    document.body?.classList.toggle('dark', dark);
    if (themeColor) themeColor.content = dark ? '#13181e' : lightColor;
    document.querySelector(toggleSelector)?.setAttribute('aria-pressed', String(dark));
  }

  function restoreTheme() {
    try {
      applyTheme(localStorage.getItem(key));
    } catch {
      applyTheme(preference);
    }
  }

  restoreTheme();

  if (!document.body) {
    const observer = new MutationObserver(() => {
      if (document.body) {
        observer.disconnect();
        applyTheme(preference);
      }
    });
    observer.observe(root, { childList: true });
  }

  document.addEventListener('DOMContentLoaded', () => applyTheme(preference));
  document.addEventListener('click', (event) => {
    if (!event.target.closest(toggleSelector)) return;
    applyTheme(preference === 'dark' ? 'light' : 'dark');
    try {
      localStorage.setItem(key, preference);
    } catch {
      // A preferência ainda vale para a página atual.
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) restoreTheme();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) restoreTheme();
  });
})();
