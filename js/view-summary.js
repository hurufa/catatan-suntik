// Purpose: the doctor's summary for a chosen period, made for printing or saving as PDF.
// Run: imported by js/app.js; opened from the Riwayat screen.
import { addDays, ageAt, isDate, localDate, summary } from './model.js'
import { button, field, h } from './dom.js'
import { ageText, clock, doseText, number, plainDate, problemText, shortDate, SITE_TEXT } from './text.js'

function threeMonthsBefore(date) {
  const [y, m, d] = date.split('-').map(Number)
  const lastDay = new Date(y, m - 3, 0).getDate() // 31 May goes back to 28 or 29 February
  return localDate(new Date(y, m - 4, Math.min(d, lastDay)))
}

function table(title, heads, rows, empty) {
  return [h('h2', {}, title), rows.length === 0 ? h('p', {}, empty) : h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': title },
    h('table', {}, h('thead', {}, h('tr', {}, heads.map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((c) => h('td', {}, c)))))))]
}

function report(data, from, to, today) {
  const s = summary(data, from, to, today)
  const { childName, birthDate } = data.settings
  const counts = [['Disuntik', s.given], ['Dilewati', s.skipped], ['Dijeda', s.paused], ['Belum dicatat', s.missing], ['Ada masalah', s.withProblems]]
  return [
    h('h2', { class: 'name' }, childName),
    h('p', {}, birthDate && `Lahir ${plainDate(birthDate)}. `, `Periode ${plainDate(from)} sampai ${plainDate(to)}.`),
    h('div', { class: 'counts' }, counts.map(([label, n]) => h('div', { role: 'group', 'aria-label': label }, h('strong', {}, String(n)), label))),
    h('p', { class: 'help' }, 'Angka dihitung per hari, kecuali "Ada masalah" yang dihitung per suntikan.'),
    table('Dosis', ['Mulai', 'Dosis', 'Alasan'], s.doses.map((d) => [shortDate(d.from), doseText(d), d.reason]), 'Belum ada dosis.'),
    table('Tinggi dan berat', ['Tanggal', ...(birthDate ? ['Umur'] : []), 'Tinggi (cm)', 'Berat (kg)', 'Catatan'],
      s.measurements.map((m) => [shortDate(m.date), ...(birthDate ? [ageText(ageAt(birthDate, m.date))] : []),
        m.heightCm === null ? '' : number(m.heightCm), m.weightKg === null ? '' : number(m.weightKg), m.note]), 'Tidak ada pengukuran di periode ini.'),
    table('Suntikan', ['Untuk hari', 'Jam', 'Dosis', 'Lokasi', 'Masalah', 'Catatan'], s.records.map((r) => (r.status === 'skipped'
      ? [shortDate(r.forDate), 'Dilewati', '', '', '', r.note]
      : [shortDate(r.forDate), clock(r.time) + (r.date === r.forDate ? '' : ` (${shortDate(r.date)})`), doseText(r), SITE_TEXT[r.site], problemText(r), r.note])),
    'Tidak ada suntikan di periode ini.'),
  ].flat()
}

export function render(root, ctx) {
  const today = localDate(ctx.now())
  const from = field('Dari', { type: 'date', max: today, value: threeMonthsBefore(today) })
  const to = field('Sampai', { type: 'date', max: today, value: today })
  const print = button('Cetak atau simpan PDF', () => window.print(), 'primary')
  const paper = h('article', { class: 'card report', 'data-testid': 'report' })
  function draw() {
    const [a, b] = [from.input.value, to.input.value]
    const valid = isDate(a) && isDate(b) && a <= b && a > addDays(b, -3700)
    to.setError(valid ? null : a > b ? 'Tanggal akhir harus setelah tanggal awal.' : 'Isi kedua tanggal, paling lama 10 tahun.')
    print.disabled = !valid
    paper.replaceChildren(...(valid ? report(ctx.data, a, b, today) : []))
  }
  from.input.addEventListener('input', draw)
  to.input.addEventListener('input', draw)
  root.append(
    h('div', { class: 'no-print' },
      h('h1', { tabindex: '-1' }, 'Ringkasan'),
      h('p', { class: 'lead' }, h('a', { href: '#riwayat' }, 'Kembali ke Riwayat')),
      h('div', { class: 'pair' }, from, to),
      h('div', { class: 'actions' }, print)),
    paper,
  )
  draw()
}
