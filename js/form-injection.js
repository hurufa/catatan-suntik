// Purpose: the sheets for recording an injection and for skipping a day.
// Run: imported by view-today.js and view-history.js.
import { t } from './lang.js'
import {
  addDays, deleteInjection, doseOn, injectionsOn, isDate, lastUsedBySite, localDate, localTime,
  firstInjection, isNight, mustAskDay, outsideWindow, parseDecimal, PROBLEMS, saveInjection, SITES, timeOn, UNITS, validateInjection,
} from './model.js'
import { dateProblem, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { capital, clock, dayMonth, doseError, injectionText, nightText, number, problemLabel, shortDate, siteText, windowText } from './text.js'

// A group of radio buttons or checkboxes with a title and room for an error. Radio groups always need an answer.
function choices(title, type, name, options, className = '') {
  const error = h('p', { class: 'error', role: 'alert' })
  const list = h('div', { class: `choices ${className}` }, options.map(({ value, label, note }) => {
    const noteId = `${name}-${value}-note`
    return h('label', { class: 'choice' },
      h('input', { type, name, value, 'aria-label': label, 'aria-describedby': note ? noteId : null }),
      h('span', {}, label, note && h('small', { id: noteId }, note)))
  }))
  const el = h('fieldset', type === 'radio' ? { role: 'radiogroup', class: 'required', 'aria-required': 'true' } : {}, h('legend', {}, title), list, error)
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
  if (record.id) toast(t('Perubahan tersimpan'))
  else toast(text, () => ctx.update((data) => deleteInjection(data, id)))
  return true
}

const removeAction = (ctx, record, title, failed) => record.id && {
  label: t('Hapus catatan'),
  run: async () => {
    const yes = await confirmDialog({ title, text: t('Catatan yang dihapus tidak bisa dikembalikan.'), confirm: t('Hapus catatan'), danger: true })
    return yes && ctx.update((data) => deleteInjection(data, record.id), failed)
  },
}

// Asks before saving a time outside the window, or a first injection that is not at night.
// The true time can always be saved. An edit that leaves the time alone does not ask again.
async function timeAccepted(ctx, record, input) {
  if (record.id && ['forDate', 'date', 'time'].every((key) => record[key] === input[key])) return true
  const id = record.id ?? 'new'
  const next = saveInjection(ctx.data, { ...input, id }, ctx.now())
  const confirm = t('Tetap simpan')
  if (outsideWindow(next, { ...input, id })) {
    return confirmDialog({
      title: t('Di luar jam suntik'), confirm,
      text: t('Jam yang diisi {time}. Yang boleh {window}. Simpan jika memang jam itu suntikannya.', { time: clock(input.time), window: windowText(timeOn(next, input.forDate)) }),
    })
  }
  const setsTime = firstInjection(next).id === id && timeOn(next, input.forDate) === input.time
  if (setsTime && !isNight(input.time)) return confirmDialog({ title: t('Bukan malam hari'), text: nightText(input.time), confirm })
  return true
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

  const date = field(t('Tanggal'), { required: true, type: 'date', max: today, value: record.date ?? record.forDate ?? today })
  const time = field(t('Jam'), { required: true, type: 'time', value: record.time ?? (past ? '' : localTime(now)) })
  const amount = decimalField(t('Dosis'), dose.dose ?? '', null, { required: true })
  const unit = field(t('Satuan'), { tag: 'select', options: UNITS.map((u) => [u, u]), value: dose.unit })
  const site = choices(t('Lokasi'), 'radio', 'site', [
    ...SITES.map((s) => ({ value: s, label: capital(siteText(s)), note: last[s] ? t('Terakhir {date}', { date: shortDate(last[s]) }) : t('Belum pernah') })),
    { value: 'unknown', label: capital(siteText('unknown')) },
  ], 'two')
  const problems = choices(t('Masalah, jika ada'), 'checkbox', 'problem', PROBLEMS.map((p) => ({ value: p, label: problemLabel(p) })), 'two')
  const note = field(t('Catatan'), { tag: 'textarea', rows: '2', value: record.note ?? '' })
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
  function showWindow() {
    const usual = timeOn(ctx.data, day ?? date.input.value)
    time.querySelector('.help').textContent = usual ? t('Boleh {window}.', { window: windowText(usual) }) : ''
  }
  function drawDays() {
    const given = date.input.value
    if (!isDate(given)) return
    const options = [given, addDays(given, -1)]
    if (!picked || !options.includes(day)) {
      picked = false
      day = mustAskDay(ctx.data, given, time.input.value || '12:00') ? null : given
    }
    dayGroup = choices(t('Suntikan untuk'), 'radio', 'day', options.map((value) => ({
      value,
      label: value === today ? t('Hari ini') : value === addDays(today, -1) ? t('Kemarin') : capital(dayMonth(value)),
      note: value >= addDays(today, -1) ? dayMonth(value) : null,
    })), 'two')
    dayGroup.choose([day])
    dayGroup.addEventListener('change', () => { [day] = dayGroup.values(); picked = true; followDay(); showWindow() })
    dayBox.replaceChildren(dayGroup)
    followDay()
    showWindow()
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
      [time, wrong.includes('date') && isDate(input.date) ? t('Isi jam.') : wrong.includes('future') ? t('Waktu suntikan tidak bisa di masa depan.') : null],
      ...(dayGroup ? [[dayGroup, wrong.includes('forDate') ? t('Pilih suntikan ini untuk hari apa.') : null]] : []),
      [amount, wrong.includes('dose') ? doseError() : null],
      [site, wrong.includes('site') ? t('Pilih lokasi suntikan.') : null],
    ])
    if (!valid || wrong.length) return false
    ctx.sync() // another open copy may have recorded this day already
    const other = input.forDate !== (record.id && record.forDate) && injectionsOn(ctx.data, input.forDate).find((r) => r.id !== record.id)
    if (other && !await confirmDialog({
      title: t('Sudah ada suntikan untuk {day}', { day: input.forDate === today ? t('hari ini') : dayMonth(input.forDate) }),
      text: t('Tercatat: {injection}. Simpan suntikan kedua?', { injection: injectionText(other) }),
      confirm: t('Tetap simpan'), danger: true,
    })) return false
    if (!await timeAccepted(ctx, record, input)) return false
    return store(ctx, record, input, failed, t('Suntikan tercatat'))
  }

  openSheet(record.id ? t('Ubah suntikan') : t('Catat suntikan'),
    [h('div', { class: 'pair' }, date, time), dayBox, site, h('div', { class: 'pair wide-first' }, amount, unit), problems, note, failed],
    { submitLabel: t('Simpan suntikan'), onSubmit, remove: removeAction(ctx, record, t('Hapus suntikan ini?'), failed) })
}

export function openSkipForm(ctx, record) {
  const reason = field(t('Alasan'), { tag: 'textarea', rows: '2', value: record.note ?? '' }, t('Boleh dikosongkan.'))
  const failed = h('p', { class: 'error', role: 'alert' })
  const onSubmit = () => store(ctx, record,
    { forDate: record.forDate, status: 'skipped', note: reason.input.value.trim() }, failed, t('Hari dilewati'))
  openSheet(t('Lewati {day}', { day: dayMonth(record.forDate) }), [reason, failed],
    { onSubmit, remove: removeAction(ctx, record, t('Hapus tanda dilewati?'), failed) })
}
