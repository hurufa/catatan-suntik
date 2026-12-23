// Purpose: starts the app, holds the data, and shows the screen for the chosen tab.
// Run: npm start, then open http://localhost:4173/catatan-suntik/
import { localDate } from './model.js'
import { askPersistent, KEY, load, save } from './storage.js'
import { h, icon } from './dom.js'
import { renderCorrupt, renderSetup } from './view-setup.js'
import { render as renderToday } from './view-today.js'
import { render as renderHistory } from './view-history.js'
import { render as renderSummary } from './view-summary.js'
import { render as renderGrowth } from './view-growth.js'
import { render as renderSettings } from './view-settings.js'

const TABS = [
  ['hari-ini', 'Hari ini', 'today', renderToday],
  ['riwayat', 'Riwayat', 'history', renderHistory],
  ['pertumbuhan', 'Pertumbuhan', 'growth', renderGrowth],
  ['pengaturan', 'Pengaturan', 'settings', renderSettings],
]
const SUMMARY = ['ringkasan', '', '', renderSummary] // opened from Riwayat, so it has no tab of its own

const main = document.querySelector('main')
const nav = document.querySelector('nav')
let saved = load(localStorage)
let shownDay = null

const ctx = {
  get data() { return saved.data },
  now: () => new Date(),
  // Saves first and redraws only when saving worked, so nothing on screen is unsaved.
  update(data) {
    if (!save(localStorage, data)) return false
    const first = saved.state !== 'ok'
    saved = { state: 'ok', data, raw: null }
    if (first) askPersistent()
    draw()
    return true
  },
  redraw: () => draw(),
}

function draw() {
  const ready = saved.state === 'ok'
  const [id, , , render] = [...TABS, SUMMARY].find(([tab]) => `#${tab}` === location.hash) ?? TABS[0]
  shownDay = localDate(ctx.now())
  nav.hidden = !ready
  nav.replaceChildren(...TABS.map(([tab, label, image]) =>
    h('a', { href: `#${tab}`, 'aria-current': tab === id ? 'page' : tab === 'riwayat' && id === 'ringkasan' ? 'true' : null }, icon(image), label)))
  main.replaceChildren()
  if (saved.state === 'corrupt') renderCorrupt(main, ctx, saved.raw)
  else if (saved.state === 'empty') renderSetup(main, ctx)
  else render(main, ctx)
}

// Another open copy of the app may have saved, or the day may have changed. An open form is never redrawn.
function refresh() {
  if (document.querySelector('dialog[open]')) return
  const raw = localStorage.getItem(KEY)
  const changed = saved.state === 'ok' && raw !== JSON.stringify(saved.data)
  if (changed) saved = load(localStorage)
  if (changed || (saved.state === 'ok' && shownDay !== localDate(ctx.now()))) draw()
}

addEventListener('hashchange', () => {
  draw()
  scrollTo(0, 0)
  main.querySelector('h1')?.focus()
})
addEventListener('storage', refresh)
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
setInterval(refresh, 60000)
draw()
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js')
