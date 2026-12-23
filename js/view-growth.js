// Purpose: the Pertumbuhan screen: dated height and weight, and the change since the first one.
// Run: imported by js/app.js.
import { t } from './lang.js'
import { ageAt, deleteMeasurement, growthChange, localDate, parseDecimal, saveMeasurement, sortedMeasurements, validateMeasurement } from './model.js'
import { button, dateProblem, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { ageText, heightError, measureText, number, plainDate, weightError } from './text.js'

function openForm(ctx, item = {}) {
  const today = localDate(ctx.now())
  const date = field(t('Tanggal'), { required: true, type: 'date', max: today, value: item.date ?? today })
  const height = decimalField(t('Tinggi (cm)'), item.heightCm ?? '')
  const weight = decimalField(t('Berat (kg)'), item.weightKg ?? '')
  const note = field(t('Catatan'), { tag: 'textarea', rows: '2', value: item.note ?? '' })
  const failed = h('p', { class: 'error', role: 'alert' })
  // An unreadable number becomes NaN, which the rules reject. Empty means not measured.
  const read = (f) => (f.input.value.trim() ? parseDecimal(f.input.value) ?? NaN : null)

  function onSubmit() {
    const input = { date: date.input.value, heightCm: read(height), weightKg: read(weight), note: note.input.value.trim() }
    const wrong = validateMeasurement(input, ctx.now())
    const valid = showErrors([
      [date, dateProblem(date, { required: true, max: today, maxText: t('Tanggal tidak bisa di masa depan.') })],
      [height, wrong.includes('empty') ? t('Isi tinggi, berat, atau keduanya.') : wrong.includes('height') ? heightError() : null],
      [weight, wrong.includes('weight') ? weightError() : null],
    ])
    if (!valid || wrong.length) return false
    const id = item.id ?? crypto.randomUUID()
    if (!ctx.update((data) => saveMeasurement(data, { ...input, id }, ctx.now()), failed)) return false
    if (item.id) toast(t('Perubahan tersimpan'))
    else toast(t('Pengukuran tercatat'), () => ctx.update((data) => deleteMeasurement(data, id)))
    return true
  }

  openSheet(item.id ? t('Ubah pengukuran') : t('Tambah pengukuran'), [date, h('p', { class: 'help' }, t('Isi tinggi atau berat, boleh keduanya.')),
    h('div', { class: 'pair' }, height, weight), note, failed], {
    onSubmit,
    remove: item.id && {
      label: t('Hapus pengukuran'),
      run: async () => await confirmDialog({
        title: t('Hapus pengukuran ini?'), text: t('Pengukuran yang dihapus tidak bisa dikembalikan.'), confirm: t('Hapus pengukuran'), danger: true,
      }) && ctx.update((data) => deleteMeasurement(data, item.id), failed),
    },
  })
}

export function render(root, ctx) {
  const items = sortedMeasurements(ctx.data)
  const change = growthChange(ctx.data)
  const signed = (n, unit) => n !== null && `${n > 0 ? '+' : ''}${number(n)} ${unit}`.replace('-', '−')
  const changes = [signed(change.heightCm, 'cm'), signed(change.weightKg, 'kg')].filter(Boolean)
  root.append(...[
    h('h1', { tabindex: '-1' }, t('Pertumbuhan')),
    h('p', { class: 'lead' }, t('Tinggi dan berat dari waktu ke waktu.')),
    changes.length > 0 && h('section', { class: 'card', 'data-testid': 'change' },
      h('h2', {}, t('Perubahan sejak awal')), h('p', { class: 'big' }, changes.join(' · '))),
    h('div', { class: 'actions gap' }, button(t('Tambah pengukuran'), () => openForm(ctx), 'primary')),
    items.length === 0 ? h('p', {}, t('Belum ada pengukuran.')) : h('ul', { class: 'rows' }, items.map((m, i) => h('li', {},
      h('button', { type: 'button', class: 'row', onclick: () => openForm(ctx, m) },
        h('strong', {}, plainDate(m.date), i === 0 && h('span', { class: 'tag' }, t('Awal'))),
        h('span', {}, [measureText(m), ageText(ageAt(ctx.data.settings.birthDate, m.date))].filter(Boolean).join(' · ')),
        m.note && h('span', { class: 'muted' }, m.note)))).reverse()),
  ].filter(Boolean))
}
