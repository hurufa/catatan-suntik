// Purpose: small helpers for building page elements, form fields and file downloads.
// Run: imported by the screens in js/.
import { isDate } from './model.js'
import { DATE_ERROR } from './text.js'

// h('button', { type: 'button', onclick }, 'Simpan'). Text always goes in as text, never as HTML.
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

const ICONS = {
  today: 'M12 3v4M9 3h6M8 9h8v9l-4 3-4-3zM8 13h4M8 16h4',
  history: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  growth: 'M4 20h16M6 16l4-5 4 3 5-8M15 6h4v4',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  given: 'M5 12.5l4.5 4.5L19 7.5',
  problem: 'M12 5v9M12 18v.5',
  skipped: 'M6 12h12',
  paused: 'M9 6v12M15 6v12',
  missing: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17.5v.5',
  due: 'M12 7v5l3 2M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
}

// Decorative: the text next to an icon carries the meaning.
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'icon')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', ICONS[name])
  svg.append(path)
  return svg
}

export const button = (label, onclick, kind = 'secondary') => h('button', { type: 'button', class: `btn ${kind}`, onclick }, label)

let count = 0

// A labelled input with room for help and an error. Read it with field.input.value.
export function field(label, attrs = {}, help = null) {
  const id = `f${count += 1}`
  const { tag = 'input', value = '', options, ...rest } = attrs
  const input = h(tag, { id, 'aria-describedby': `${id}-help ${id}-error`, ...rest },
    ...(options ?? []).map(([v, text]) => h('option', { value: v }, text)))
  input.value = value ?? ''
  const error = h('p', { id: `${id}-error`, class: 'error' })
  const el = h('div', { class: 'field' }, h('label', { for: id }, label), input,
    h('p', { id: `${id}-help`, class: 'help' }, help ?? ''), error)
  el.input = input
  el.setError = (text) => {
    error.textContent = text ?? ''
    if (text) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
  }
  return el
}

// What is wrong with a date field, or null. The browser hides half-typed dates, so those are checked too.
export function dateProblem({ input }, { required = false, max = null, maxText = null } = {}) {
  if (!input.value) return input.validity.badInput ? DATE_ERROR : required ? 'Isi tanggal.' : null
  if (!isDate(input.value)) return DATE_ERROR
  return max && input.value > max ? maxText : null
}

export const decimalField = (label, value, help) =>
  field(label, { inputmode: 'decimal', autocomplete: 'off', value: value === null ? '' : String(value ?? '').replace('.', ',') }, help)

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
