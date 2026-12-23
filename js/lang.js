// Purpose: Indonesian or English. Starts with the phone's language and remembers the button's choice.
// The choice has its own key, so it is never part of the records or the JSON file.
// Run: imported by the screens in js/. Texts are written in Indonesian; js/en.js holds the English ones.
import { EN } from './en.js'

const KEY = 'catatan-suntik:bahasa'

function read() {
  try {
    const saved = localStorage.getItem(KEY)
    if (['id', 'en'].includes(saved)) return saved
  } catch { /* no storage: use the phone's language */ }
  return navigator.language.startsWith('en') ? 'en' : 'id'
}

export let lang = read()

export function setLang(next) {
  lang = next
  try { localStorage.setItem(KEY, next) } catch { /* a full phone keeps the choice until the app closes */ }
}

// Picks up a choice made in another open copy. Returns true when it changed.
export function syncLang() {
  const before = lang
  try { if (localStorage.getItem(KEY)) lang = read() } catch { /* keep the current one */ }
  return lang !== before
}

// t('Mulai {date}', { date }) gives the text in the chosen language with the values filled in.
export const t = (text, values = {}) =>
  (lang === 'en' ? EN[text] ?? text : text).replace(/\{(\w+)\}/g, (_, name) => values[name])
