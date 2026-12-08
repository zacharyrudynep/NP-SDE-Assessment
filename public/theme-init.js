// Apply the saved theme before first paint so dark mode never flashes light.
try {
  var t = localStorage.getItem('sidequest-theme')
  var dark = t !== 'light' && (t !== 'system' || matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
} catch {
  // Storage blocked: keep the default dark theme.
}
