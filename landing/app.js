// Where the app lives relative to this page. The Pages workflow builds the app into app/ next to this page.
const APP_URL = 'app/';
const GITHUB_USER = 'indev11';
document.querySelectorAll('[data-app]').forEach(a => { a.href = APP_URL; });
document.querySelectorAll('[data-release]').forEach(a => { a.href = `https://github.com/${GITHUB_USER}/achso/releases/latest`; });
document.querySelectorAll('[data-repo]').forEach(a => { a.href = `https://github.com/${GITHUB_USER}/achso`; });
