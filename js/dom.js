// Purpose: small helpers for building page elements, form fields and file downloads.
// Run: imported by the screens in js/.
import { t } from './lang.js'
import { isDate } from './model.js'
import { dateError, number } from './text.js'

// h('button', { type: 'button', onclick }, t('Simpan')). Text always goes in as text, never as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value)
    else el.setAttribute(name, value === true ? '' : value)
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false))
  return el
}

// Drawn on an 8 by 8 grid, one group per row, as the Petak design system asks.
const ICONS = {
  today: '..####.. ...##... .######. ..#..#.. ..####.. ..####.. ...##... ...##...',
  history: '.#....#. ######## ######## #......# #.##.#.# #......# #.#.##.# ########',
  growth: '......## ......## ...##.## ...##.## ...##.## ##.##.## ##.##.## ##.##.##',
  settings: '..##.... ######## ..##.... ........ ....##.. ######## ....##.. ........',
  given: '........ .......# ......## #....##. ##..##.. .####... ..##.... ........',
  problem: '...##... ...##... ...##... ...##... ...##... ........ ...##... ...##...',
  skipped: '........ ........ ........ .######. .######. ........ ........ ........',
  paused: '........ .##..##. .##..##. .##..##. .##..##. .##..##. .##..##. ........',
  missing: '..####.. .##..##. .....##. ....##.. ...##... ........ ...##... ...##...',
  due: '..####.. .#....#. #..#...# #..#...# #..###.# #......# .#....#. ..####..',
  previous: '........ ....##.. ...##... ..##.... ..##.... ...##... ....##.. ........',
  next: '........ ..##.... ...##... ....##.. ....##.. ...##... ..##.... ........',
}

// Decorative: the text next to an icon carries the meaning.
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 8 8')
  svg.setAttribute('class', 'icon')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', ICONS[name].split(' ').flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join(''))
  svg.append(path)
  return svg
}

export const button = (label, onclick, kind = 'secondary') => h('button', { type: 'button', class: `btn ${kind}`, onclick }, label)

let count = 0

// A labelled input with room for help and an error. Read it with field.input.value.
// required: true marks it with an asterisk and tells screen readers. The screens do the checking.
export function field(label, attrs = {}, help = null) {
  const id = `f${count += 1}`
  const { tag = 'input', value = '', options, ...rest } = attrs
  const input = h(tag, { id, 'aria-describedby': `${id}-help ${id}-error`, ...rest },
    ...(options ?? []).map(([v, text]) => h('option', { value: v }, text)))
  input.value = value ?? ''
  const error = h('p', { id: `${id}-error`, class: 'error' })
  const el = h('div', { class: rest.required ? 'field required' : 'field' }, h('label', { for: id }, label), input,
    h('p', { id: `${id}-help`, class: 'help' }, help ?? ''), error)
  el.input = input
  el.setError = (text) => {
    error.textContent = text ?? ''
    if (text) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
  }
  return el
}

// Explains the asterisk. Screen readers already hear "required" at each field.
export const requiredNote = () => h('p', { class: 'help required-note', 'aria-hidden': 'true' }, t('* Wajib diisi'))

// What is wrong with a date field, or null. The browser hides half-typed dates, so those are checked too.
export function dateProblem({ input }, { required = false, max = null, maxText = null } = {}) {
  if (!input.value) return input.validity.badInput ? dateError() : required ? t('Isi tanggal.') : null
  if (!isDate(input.value)) return dateError()
  return max && input.value > max ? maxText : null
}

export const decimalField = (label, value, help, attrs = {}) =>
  field(label, { ...attrs, inputmode: 'decimal', autocomplete: 'off', value: value === null ? '' : number(value ?? '') }, help)

// Shows each message at its field and moves to the first one. Returns true when there is nothing to fix.
export function showErrors(pairs) {
  for (const [target, text] of pairs) target.setError(text)
  const first = pairs.find(([, text]) => text)
  first?.[0].input.focus()
  return !first
}

export function download(fileName, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = h('a', { href: url, download: fileName })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
