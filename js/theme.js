// Purpose: light or dark. Follows the phone until the button is tapped, then remembers the choice.
// The choice has its own key, so it is never part of the records or the JSON file.
// Run: loaded in the head of index.html as a plain script, so the right colors are there from the first paint.
{
  const KEY = 'catatan-suntik:tema'
  const phone = matchMedia('(prefers-color-scheme: dark)')
  const inPhone = () => (phone.matches ? 'dark' : 'light')
  const saved = () => { try { return localStorage.getItem(KEY) } catch { return null } }
  const now = () => document.documentElement.dataset.theme

  const show = (theme) => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#111110' : '#f0ede8'
    document.querySelector('#theme')?.setAttribute('aria-pressed', String(theme === 'dark'))
  }
  const refresh = () => show(['light', 'dark'].includes(saved()) ? saved() : inPhone())

  refresh()
  phone.addEventListener('change', refresh)
  addEventListener('storage', refresh)
  addEventListener('DOMContentLoaded', () => {
    refresh()
    document.querySelector('#theme').addEventListener('click', () => {
      const next = now() === 'dark' ? 'light' : 'dark'
      try {
        // The same as the phone means: follow the phone again.
        if (next === inPhone()) localStorage.removeItem(KEY)
        else localStorage.setItem(KEY, next)
      } catch { /* a full phone still gets the colors until the app closes */ }
      show(next)
    })
  })
}
