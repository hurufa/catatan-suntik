// Purpose: the sheets for recording an injection and for skipping a day.
// Run: imported by view-today.js and view-history.js.
import {
  addDays, deleteInjection, doseOn, injectionsOn, isDate, lastUsedBySite, localDate, localTime,
  mustAskDay, parseDecimal, PROBLEMS, saveInjection, SITES, UNITS, validateInjection,
} from './model.js'
import { dateProblem, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { capital, dayMonth, DOSE_ERROR, injectionText, number, PROBLEM_TEXT, shortDate, SITE_TEXT } from './text.js'

// A group of radio buttons or checkboxes with a title and room for an error.
function choices(title, type, name, options, className = '') {
  const error = h('p', { class: 'error', role: 'alert' })
  const list = h('div', { class: `choices ${className}` }, options.map(({ value, label, note }) => {
    const noteId = `${name}-${value}-note`
    return h('label', { class: 'choice' },
      h('input', { type, name, value, 'aria-label': label, 'aria-describedby': note ? noteId : null }),
      h('span', {}, label, note && h('small', { id: noteId }, note)))
  }))
  const el = h('fieldset', {}, h('legend', {}, title), list, error)
  const inputs = [...list.querySelectorAll('input')]
  el.input = inputs[0]
  el.values = () => inputs.filter((i) => i.checked).map((i) => i.value)
  el.choose = (values) => inputs.forEach((i) => { i.checked = values.includes(i.value) })
  el.setError = (text) => { error.textContent = text ?? '' }
  return el
}

// Saves a new or edited record. A new one can be undone from the toast.
function store(ctx, record, input, failed, text) {
  const id = record.id ?? crypto.randomUUID()
  if (!ctx.update((data) => saveInjection(data, { ...input, id }, ctx.now()), failed)) return false
  if (record.id) toast('Perubahan tersimpan')
  else toast(text, () => ctx.update((data) => deleteInjection(data, id)))
  return true
}

const removeAction = (ctx, record, title, failed) => record.id && {
  label: 'Hapus catatan',
  run: async () => {
    const yes = await confirmDialog({ title, text: 'Catatan yang dihapus tidak bisa dikembalikan.', confirm: 'Hapus catatan', danger: true })
    return yes && ctx.update((data) => deleteInjection(data, record.id), failed)
  },
}

// record: a saved record to edit, { forDate } to fill in a past day, or nothing for a new one now.
export function openInjectionForm(ctx, record = {}) {
  const now = ctx.now()
  const today = localDate(now)
  const last = lastUsedBySite(ctx.data)
  const past = !record.id && record.forDate && record.forDate !== today
  const { doses } = ctx.data.settings
  const usualDose = (date) => doseOn(ctx.data, date) ?? { dose: null, unit: doses[0]?.unit ?? 'mg' }
  const dose = record.dose ? record : usualDose(record.forDate ?? today)

  const date = field('Tanggal', { type: 'date', max: today, value: record.date ?? record.forDate ?? today })
  const time = field('Jam', { type: 'time', value: record.time ?? (past ? '' : localTime(now)) })
  const amount = decimalField('Dosis', dose.dose ?? '')
  const unit = field('Satuan', { tag: 'select', options: UNITS.map((u) => [u, u]), value: dose.unit })
  const site = choices('Lokasi', 'radio', 'site', [
    ...SITES.map((s) => ({ value: s, label: capital(SITE_TEXT[s]), note: last[s] ? `Terakhir ${shortDate(last[s])}` : 'Belum pernah' })),
    { value: 'unknown', label: 'Tidak ingat' },
  ], 'two')
  const problems = choices('Masalah, jika ada', 'checkbox', 'problem', PROBLEMS.map((p) => ({ value: p, label: PROBLEM_TEXT[p] })), 'two')
  const note = field('Catatan', { tag: 'textarea', rows: '2', value: record.note ?? '' })
  const failed = h('p', { class: 'error', role: 'alert' })
  site.choose([record.site])
  problems.choose(record.problems ?? [])

  // Which day the injection is for: the date given, or the day before.
  const dayBox = h('div')
  let day = record.forDate ?? null
  let dayGroup
  let picked = Boolean(record.id || past) // a day chosen by the person is kept while it is still possible
  let ownDose = Boolean(record.dose) // a dose typed by the person stays when the day changes
  for (const { input } of [amount, unit]) input.addEventListener('input', () => { ownDose = true })
  function followDay() {
    if (ownDose || !day) return
    const usual = usualDose(day)
    amount.input.value = usual.dose === null ? '' : number(usual.dose)
    unit.input.value = usual.unit
  }
  function drawDays() {
    const given = date.input.value
    if (!isDate(given)) return
    const options = [given, addDays(given, -1)]
    if (!picked || !options.includes(day)) {
      picked = false
      day = mustAskDay(ctx.data, given, time.input.value || '12:00') ? null : given
    }
    dayGroup = choices('Suntikan untuk', 'radio', 'day', options.map((value) => ({
      value,
      label: value === today ? 'Hari ini' : value === addDays(today, -1) ? 'Kemarin' : capital(dayMonth(value)),
      note: value >= addDays(today, -1) ? dayMonth(value) : null,
    })), 'two')
    dayGroup.choose([day])
    dayGroup.addEventListener('change', () => { [day] = dayGroup.values(); picked = true; followDay() })
    dayBox.replaceChildren(dayGroup)
    followDay()
  }
  date.input.addEventListener('change', drawDays)
  time.input.addEventListener('change', drawDays)
  drawDays()

  async function onSubmit() {
    const input = {
      forDate: day, date: date.input.value, time: time.input.value, status: 'given',
      dose: parseDecimal(amount.input.value), unit: unit.input.value, site: site.values()[0] ?? '',
      problems: problems.values(), note: note.input.value.trim(),
    }
    const wrong = validateInjection(input, ctx.now())
    const valid = showErrors([
      [date, dateProblem(date, { required: true })],
      [time, wrong.includes('date') && isDate(input.date) ? 'Isi jam.' : wrong.includes('future') ? 'Waktu suntikan tidak bisa di masa depan.' : null],
      ...(dayGroup ? [[dayGroup, wrong.includes('forDate') ? 'Pilih suntikan ini untuk hari apa.' : null]] : []),
      [amount, wrong.includes('dose') ? DOSE_ERROR : null],
      [site, wrong.includes('site') ? 'Pilih lokasi suntikan.' : null],
    ])
    if (!valid || wrong.length) return false
    ctx.sync() // another open copy may have recorded this day already
    const other = input.forDate !== (record.id && record.forDate) && injectionsOn(ctx.data, input.forDate).find((r) => r.id !== record.id)
    if (other && !await confirmDialog({
      title: 'Sudah ada suntikan untuk hari ini'.replace('hari ini', input.forDate === today ? 'hari ini' : dayMonth(input.forDate)),
      text: `Tercatat: ${injectionText(other)}. Simpan suntikan kedua?`,
      confirm: 'Tetap simpan', danger: true,
    })) return false
    return store(ctx, record, input, failed, 'Suntikan tercatat')
  }

  openSheet(record.id ? 'Ubah suntikan' : 'Catat suntikan',
    [h('div', { class: 'pair' }, date, time), dayBox, site, h('div', { class: 'pair wide-first' }, amount, unit), problems, note, failed],
    { submitLabel: 'Simpan suntikan', onSubmit, remove: removeAction(ctx, record, 'Hapus suntikan ini?', failed) })
}

export function openSkipForm(ctx, record) {
  const reason = field('Alasan', { tag: 'textarea', rows: '2', value: record.note ?? '' }, 'Boleh dikosongkan.')
  const failed = h('p', { class: 'error', role: 'alert' })
  const onSubmit = () => store(ctx, record,
    { forDate: record.forDate, status: 'skipped', note: reason.input.value.trim() }, failed, 'Hari dilewati')
  openSheet(`Lewati ${dayMonth(record.forDate)}`, [reason, failed],
    { onSubmit, remove: removeAction(ctx, record, 'Hapus tanda dilewati?', failed) })
}
