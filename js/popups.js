// Purpose: the app's popups: bottom sheet with a form, confirmation dialog, toast and banner.
// They use the browser's own <dialog>, which keeps focus inside and handles Escape and Android Back.
// Run: imported by the screens in js/.
import { t } from './lang.js'
import { button, h, requiredNote } from './dom.js'

const LEAVE_MS = 250 // long enough for the closing motion in style.css
const TOAST_MS = 8000

function show(dialog) {
  const opener = document.activeElement
  document.body.append(dialog)
  dialog.showModal()
  dialog.addEventListener('close', () => {
    dialog.inert = true // it stays visible while it leaves, but must not take taps
    dispatchEvent(new Event('popupclosed')) // js/app.js then shows a new day or data from another copy
    // The button that opened this may be gone after a redraw. Then the page title takes the focus.
    if (!opener?.isConnected) document.querySelector('main h1')?.focus({ preventScroll: true })
    setTimeout(() => dialog.remove(), LEAVE_MS)
  })
}

let ids = 0
const titled = (title) => {
  const id = `title${ids += 1}`
  return [id, h('h2', { id, tabindex: '-1', autofocus: true }, title)]
}

// Asks a yes/no question. "Batal" has the focus. Resolves to true only for the confirm button.
// extra holds more content; check returns false to keep the dialog open.
export function confirmDialog({ title, text, confirm, cancel = t('Batal'), danger = false, extra = [], check = () => true }) {
  return new Promise((resolve) => {
    const [id, heading] = titled(title)
    heading.removeAttribute('autofocus')
    const no = button(cancel, () => dialog.close())
    no.autofocus = true
    const yes = button(confirm, () => { if (check()) dialog.close('yes') }, danger ? 'danger' : 'primary')
    const dialog = h('dialog', { class: 'ask', role: 'alertdialog', 'aria-labelledby': id, 'aria-describedby': `${id}-text` },
      heading, h('p', { id: `${id}-text` }, text), extra, h('div', { class: 'actions' }, no, yes))
    show(dialog)
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'))
  })
}

// Opens a form from the bottom of the screen. onSubmit returns true when the sheet may close.
// A changed form asks before closing; tapping outside does nothing.
export function openSheet(title, content, { submitLabel = t('Simpan'), onSubmit, remove = null }) {
  const [id, heading] = titled(title)
  let changed = false
  async function leave() {
    const discard = !changed || await confirmDialog({
      title: t('Buang isian ini?'), text: t('Isian yang belum disimpan akan hilang.'),
      confirm: t('Buang isian'), cancel: t('Lanjut mengisi'), danger: true,
    })
    if (discard) dialog.close()
  }
  const form = h('form', {
    novalidate: true,
    oninput: () => { changed = true },
    onsubmit: async (event) => {
      event.preventDefault()
      if (await onSubmit()) dialog.close()
    },
  }, heading, content,
  h('div', { class: 'actions stay' }, button(t('Batal'), leave), h('button', { type: 'submit', class: 'btn primary' }, submitLabel)),
  remove && h('div', { class: 'actions' }, button(remove.label, async () => { if (await remove.run()) dialog.close() }, 'danger')))
  if (form.querySelector('.required')) heading.after(requiredNote())
  const dialog = h('dialog', {
    class: 'sheet', 'aria-labelledby': id,
    oncancel: (event) => { event.preventDefault(); leave() },
  }, form)
  show(dialog)
}

// Shows something to read or pick from, with one button to close it.
export function openInfo(title, content, close = t('Tutup')) {
  const [id, heading] = titled(title)
  const dialog = h('dialog', { class: 'sheet', 'aria-labelledby': id }, heading, content,
    h('div', { class: 'actions stay' }, button(close, () => dialog.close())))
  show(dialog)
  return dialog
}

// Lets the person pick one item from a short list.
export function openList(title, items) {
  const dialog = openInfo(title, h('div', { class: 'stack' },
    items.map(({ label, run }) => button(label, () => { dialog.close(); run() }))), t('Batal'))
}

// A short message with an optional "Urungkan". The screen behind it always shows the result too.
let timer
export function toast(text, undo = null) {
  const box = document.querySelector('#toast')
  const hide = () => { clearTimeout(timer); box.querySelector('.toast:not(.update)')?.remove() }
  hide()
  box.append(h('div', { class: 'toast' }, h('span', {}, text), undo && button(t('Urungkan'), () => { hide(); undo() }, 'quiet')))
  timer = setTimeout(hide, TOAST_MS)
}

// Says that a new version is ready. It stays until the tap, because a reload by itself could lose what is being typed.
export function updateNotice(ready) {
  const box = document.querySelector('#toast')
  box.querySelector('.update')?.remove()
  if (ready) box.append(h('div', { class: 'toast update' }, h('span', {}, t('Versi baru sudah siap.')), button(t('Muat ulang'), () => location.reload(), 'quiet')))
}

export const banner = (text, ...actions) =>
  h('section', { class: 'card banner' }, h('p', {}, text), h('div', { class: 'actions' }, ...actions))
