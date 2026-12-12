export const THEME_SCRIPT = `
(function() {
  try {
    var match = document.cookie.match(/(?:^|;\\s*)theme=([^;]+)/);
    var cookieTheme = match ? decodeURIComponent(match[1]) : null;
    var savedTheme = cookieTheme || localStorage.getItem('theme') || 'auto';
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = savedTheme === 'auto'
      ? (prefersDark ? 'dark' : 'light')
      : (['light', 'light-colorblind', 'dark', 'dark-colorblind'].indexOf(savedTheme) !== -1
          ? savedTheme
          : (prefersDark ? 'dark' : 'light'));
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = (resolved === 'light' || resolved === 'light-colorblind') ? 'light' : 'dark';
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  }
})();
`;

export default function ThemeInit() {
  return null;
}
