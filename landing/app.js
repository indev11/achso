// Where the app lives relative to this page. The Pages workflow builds the app into app/ next to this page.
const APP_URL = 'app/';
const GITHUB_USER = 'indev11';
document.querySelectorAll('[data-app]').forEach(a => { a.href = APP_URL; });
document.querySelectorAll('[data-release]').forEach(a => { a.href = `https://github.com/${GITHUB_USER}/achso/releases/latest`; });
document.querySelectorAll('[data-repo]').forEach(a => { a.href = `https://github.com/${GITHUB_USER}/achso`; });

// Tabs: the first panel is visible without script; the script hides the rest and wires the buttons.
document.querySelectorAll('[data-switch]').forEach(box => {
  const tabs = [...box.querySelectorAll('[role=tab]')];
  const show = (tab, focus) => {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus({ preventScroll: true });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t));
    t.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); show(tabs[(i + step + tabs.length) % tabs.length], true); }
      if (e.key === 'Home') { e.preventDefault(); show(tabs[0], true); }
      if (e.key === 'End') { e.preventDefault(); show(tabs[tabs.length - 1], true); }
    });
  });
  show(tabs.find(t => t.getAttribute('aria-selected') === 'true') ?? tabs[0]);
});
