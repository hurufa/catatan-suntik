// Purpose: the first-open form, and the page shown when saved data cannot be read.
// Run: imported by js/app.js.
import { t } from './lang.js'
import { emptyData, isPositive, localDate, parseDecimal, saveMeasurement, setDose, UNITS } from './model.js'
import { importControl } from './backup.js'
import { installCard } from './install.js'
import { button, dateProblem, decimalField, download, field, h, requiredNote, showErrors } from './dom.js'
import { doseError, heightError, weightError } from './text.js'

export function renderSetup(root, ctx) {
  const today = localDate(ctx.now())
  const name = field(t('Nama anak'), { required: true, autocomplete: 'off' })
  const dose = decimalField(t('Dosis per hari'), '', t('Sesuai resep dokter.'), { required: true })
  const unit = field(t('Satuan'), { tag: 'select', options: UNITS.map((u) => [u, u]), value: 'mg' })
  const start = field(t('Tanggal mulai'), { type: 'date' }, t('Kosongkan jika belum pasti.'))
  const birth = field(t('Tanggal lahir'), { type: 'date', max: today }, t('Untuk menampilkan umur di ringkasan dokter.'))
  const height = decimalField(t('Tinggi (cm)'), '')
  const weight = decimalField(t('Berat (kg)'), '')
  const problem = h('p', { class: 'error', role: 'alert' })

  const optional = (f) => (f.input.value.trim() ? parseDecimal(f.input.value) : null)
  const wrong = (f) => f.input.value.trim() !== '' && !isPositive(parseDecimal(f.input.value))

  function submit(event) {
    event.preventDefault()
    const amount = parseDecimal(dose.input.value)
    const valid = showErrors([
      [name, name.input.value.trim() ? null : t('Isi nama anak.')],
      [dose, isPositive(amount) ? null : doseError()],
      [start, dateProblem(start)],
      [birth, dateProblem(birth, { max: today, maxText: t('Tanggal lahir tidak bisa di masa depan.') })],
      [height, wrong(height) ? heightError() : null],
      [weight, wrong(weight) ? weightError() : null],
    ])
    if (!valid) return
    let data = emptyData()
    Object.assign(data.settings, {
      childName: name.input.value.trim(),
      birthDate: birth.input.value || null,
      startDate: start.input.value || null,
    })
    // The first dose also covers a start date that has already passed.
    const from = start.input.value && start.input.value < today ? start.input.value : today
    data = setDose(data, { from, dose: amount, unit: unit.input.value, reason: '' })
    const measurement = { date: today, heightCm: optional(height), weightKg: optional(weight) }
    if (measurement.heightCm !== null || measurement.weightKg !== null) data = saveMeasurement(data, measurement, ctx.now())
    ctx.create(data, problem)
  }

  root.append(
    h('h1', { tabindex: '-1' }, 'Catatan Suntik'),
    h('p', { class: 'lead' }, t('Catat suntikan harian, tinggi, dan berat. Semua data hanya disimpan di HP ini.')),
    ...[installCard({ first: true })].filter(Boolean),
    h('form', { onsubmit: submit, novalidate: true },
      h('section', { class: 'card' },
        requiredNote(),
        name,
        h('div', { class: 'pair wide-first' }, dose, unit),
        start),
      h('section', { class: 'card' },
        h('h2', {}, t('Data awal')),
        h('p', { class: 'help' }, t('Boleh diisi nanti.')),
        birth,
        h('div', { class: 'pair' }, height, weight)),
      problem,
      h('button', { type: 'submit', class: 'btn primary' }, t('Mulai mencatat'))),
    h('section', { class: 'card apart' },
      h('h2', {}, t('Sudah punya file JSON?')),
      h('p', {}, t('Impor file dari HP lain atau dari cadangan.')),
      importControl(ctx)),
  )
}

export function renderCorrupt(root, ctx, raw) {
  root.append(
    h('h1', { tabindex: '-1' }, t('Data tidak bisa dibaca')),
    h('section', { class: 'card' },
      h('p', {}, t('Data masih tersimpan di HP ini dan belum diubah. Unduh dulu sebagai cadangan.')),
      button(t('Unduh data mentah'), () => download(`catatan-suntik-mentah-${localDate(ctx.now())}.txt`, raw, 'text/plain'), 'primary')),
    h('section', { class: 'card' },
      h('h2', {}, t('Punya cadangan JSON?')),
      h('p', {}, t('Impor akan mengganti data yang rusak di HP ini.')),
      importControl(ctx)),
  )
}
