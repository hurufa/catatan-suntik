// Purpose: starts the app, holds the data, and shows the screen for the chosen tab.
// Run: npm start, then open http://localhost:4173/catatan-suntik/
import { localDate, parseImport } from './model.js'
import { askPersistent, KEY, load, save } from './storage.js'
import { h, icon } from './dom.js'
import { lang, setLang, syncLang, t } from './lang.js'
import { toast, updateNotice } from './popups.js'
import { contentError, saveError } from './text.js'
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
const languageButton = document.querySelector('#language')
let saved = load(localStorage)
let shownDay = null
let newVersion = false // downloaded and waiting for a reload

const ctx = {
  get data() { return saved.data },
  get damaged() { return saved.state === 'corrupt' },
  now: () => new Date(),
  redraw: () => draw(),
  sync,
  // Changes the newest saved data: change gets it and returns the new version. On failure the message
  // goes to the given element, or to a toast, and the result is false.
  update(change, failed) {
    sync()
    return store(change(saved.data), failed)
  },
  // Puts imported data in place of everything on this phone.
  replace: (data, failed) => store(data, failed),
  // Removes every record and setting from this phone. The light or dark choice stays.
  erase() {
    localStorage.removeItem(KEY)
    saved = load(localStorage)
    history.replaceState(null, '', '#hari-ini')
    draw()
    scrollTo(0, 0)
  },
  // Saves the first setup, unless another open copy of the app was set up in the meantime.
  create(data, failed) {
    sync()
    if (saved.state === 'empty') return store(data, failed)
    draw()
    toast(t('Data yang sudah ada di HP ini dibuka. Isian tadi tidak disimpan.'))
    return true
  },
}

// Picks up what another open copy of the app saved. Returns true when something changed.
function sync() {
  const raw = localStorage.getItem(KEY)
  if (raw === null || raw === saved.raw) return false
  const newest = load(localStorage)
  if (newest.state !== 'ok') return false // good data in memory is worth more than unreadable data on disk
  saved = newest
  return true
}

// Saves first and redraws only when saving worked, so nothing on screen is unsaved.
function store(data, failed) {
  // Data that could not be opened again must never be saved.
  const problem = !parseImport(JSON.stringify(data)).ok ? contentError() : !save(localStorage, data) ? saveError() : null
  if (problem) {
    if (failed) {
      failed.textContent = problem
      failed.scrollIntoView({ block: 'nearest' })
    } else toast(problem)
    return false
  }
  saved = load(localStorage)
  askPersistent()
  draw()
  return true
}

function draw() {
  const ready = saved.state === 'ok'
  const [id, , , render] = [...TABS, SUMMARY].find(([tab]) => `#${tab}` === location.hash) ?? TABS[0]
  shownDay = localDate(ctx.now())
  nav.hidden = !ready
  document.documentElement.lang = lang
  nav.setAttribute('aria-label', t('Menu utama'))
  document.querySelector('#theme').setAttribute('aria-label', t('Mode gelap'))
  languageButton.setAttribute('aria-label', t('ID EN, ganti ke bahasa Inggris'))
  nav.replaceChildren(...TABS.map(([tab, label, image]) =>
    h('a', { href: `#${tab}`, 'aria-current': tab === id ? 'page' : tab === 'riwayat' && id === 'ringkasan' ? 'true' : null }, icon(tab === id || (tab === 'riwayat' && id === 'ringkasan') ? `${image}-on` : image), t(label))))
  main.replaceChildren()
  if (saved.state === 'corrupt') renderCorrupt(main, ctx, saved.raw)
  else if (saved.state === 'empty') renderSetup(main, ctx)
  else render(main, ctx)
  updateNotice(newVersion && saved.state !== 'empty') // a reload would lose the first setup
}

// Another open copy may have saved, or the day may have changed. An open form is never redrawn.
function refresh() {
  if (document.querySelector('dialog[open]')) return
  const newLang = syncLang()
  if (sync() || newLang || (saved.state === 'ok' && shownDay !== localDate(ctx.now()))) draw()
}

// Redraws in the other language. What was typed on the page itself, such as the first setup, stays.
languageButton.addEventListener('click', () => {
  const typed = () => [...main.querySelectorAll('input:not([type=file]), select')]
  const values = typed().map((input) => input.value)
  setLang(lang === 'en' ? 'id' : 'en')
  draw()
  typed().forEach((input, i) => {
    input.value = values[i]
    input.dispatchEvent(new Event('input')) // the doctor's summary follows its dates
  })
})
addEventListener('hashchange', () => {
  draw()
  scrollTo(0, 0)
  main.querySelector('h1')?.focus()
})
addEventListener('storage', (event) => {
  // Erased in another open copy: start over here too, or this copy would save the old records again.
  if (event.newValue === null && [KEY, null].includes(event.key)) location.reload()
  else refresh()
})
addEventListener('popupclosed', refresh)
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
setInterval(refresh, 60000)
draw()
if (saved.state === 'ok') askPersistent()
if ('serviceWorker' in navigator) startUpdates()

// The browser looks for a new version when the app is opened. A phone mostly brings it back from the background
// instead, so the app looks then too.
function startUpdates() {
  const worker = navigator.serviceWorker
  let installed = Boolean(worker.controller) // the very first version is not an update
  worker.addEventListener('controllerchange', () => {
    newVersion = installed
    installed = true
    updateNotice(newVersion && saved.state !== 'empty')
  })
  worker.register('sw.js').then((registration) => {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => { /* no connection: next time */ })
    })
  })
}
