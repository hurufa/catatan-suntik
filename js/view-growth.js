// Purpose: the Pertumbuhan screen: dated height and weight, and the change since the first one.
// Run: imported by js/app.js.
import { ageAt, deleteMeasurement, growthChange, localDate, parseDecimal, saveMeasurement, sortedMeasurements, validateMeasurement } from './model.js'
import { button, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { ageText, HEIGHT_ERROR, measureText, number, plainDate, SAVE_ERROR, WEIGHT_ERROR } from './text.js'

function openForm(ctx, item = {}) {
  const today = localDate(ctx.now())
  const date = field('Tanggal', { type: 'date', max: today, value: item.date ?? today })
  const height = decimalField('Tinggi (cm)', item.heightCm ?? '')
  const weight = decimalField('Berat (kg)', item.weightKg ?? '')
  const note = field('Catatan', { tag: 'textarea', rows: '2', value: item.note ?? '' })
  const failed = h('p', { class: 'error', role: 'alert' })
  // An unreadable number becomes NaN, which the rules reject. Empty means not measured.
  const read = (f) => (f.input.value.trim() ? parseDecimal(f.input.value) ?? NaN : null)

  function onSubmit() {
    const input = { id: item.id, date: date.input.value, heightCm: read(height), weightKg: read(weight), note: note.input.value.trim() }
    const wrong = validateMeasurement(input, ctx.now())
    const valid = showErrors([
      [date, wrong.includes('date') ? 'Isi tanggal.' : wrong.includes('future') ? 'Tanggal tidak bisa di masa depan.' : null],
      [height, wrong.includes('empty') ? 'Isi tinggi, berat, atau keduanya.' : wrong.includes('height') ? HEIGHT_ERROR : null],
      [weight, wrong.includes('weight') ? WEIGHT_ERROR : null],
    ])
    if (!valid) return false
    const before = ctx.data.measurements
    if (!ctx.update(saveMeasurement(ctx.data, input, ctx.now()))) {
      failed.textContent = SAVE_ERROR
      return false
    }
    const added = ctx.data.measurements.find((m) => !before.some((b) => b.id === m.id))
    if (added) toast('Pengukuran tercatat', () => ctx.update(deleteMeasurement(ctx.data, added.id)))
    else toast('Perubahan tersimpan')
    return true
  }

  openSheet(item.id ? 'Ubah pengukuran' : 'Tambah pengukuran', [date, h('div', { class: 'pair' }, height, weight), note, failed], {
    onSubmit,
    remove: item.id && {
      label: 'Hapus pengukuran',
      run: async () => await confirmDialog({
        title: 'Hapus pengukuran ini?', text: 'Pengukuran yang dihapus tidak bisa dikembalikan.', confirm: 'Hapus pengukuran', danger: true,
      }) && ctx.update(deleteMeasurement(ctx.data, item.id)),
    },
  })
}

export function render(root, ctx) {
  const items = sortedMeasurements(ctx.data)
  const change = growthChange(ctx.data)
  const signed = (n, unit) => n !== null && `${n > 0 ? '+' : ''}${number(n)} ${unit}`.replace('-', '−')
  const changes = [signed(change.heightCm, 'cm'), signed(change.weightKg, 'kg')].filter(Boolean)
  root.append(...[
    h('h1', { tabindex: '-1' }, 'Pertumbuhan'),
    h('p', { class: 'lead' }, 'Tinggi dan berat dari waktu ke waktu.'),
    changes.length > 0 && h('section', { class: 'card', 'data-testid': 'change' },
      h('h2', {}, 'Perubahan sejak awal'), h('p', { class: 'big' }, changes.join(' · '))),
    h('div', { class: 'actions gap' }, button('Tambah pengukuran', () => openForm(ctx), 'primary')),
    items.length === 0 ? h('p', {}, 'Belum ada pengukuran.') : h('ul', { class: 'rows' }, items.map((m, i) => h('li', {},
      h('button', { type: 'button', class: 'row', onclick: () => openForm(ctx, m) },
        h('strong', {}, plainDate(m.date), i === 0 && h('span', { class: 'tag' }, 'Awal')),
        h('span', {}, [measureText(m), ageText(ageAt(ctx.data.settings.birthDate, m.date))].filter(Boolean).join(' · ')),
        m.note && h('span', { class: 'muted' }, m.note)))).reverse()),
  ].filter(Boolean))
}
