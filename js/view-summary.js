// Purpose: the doctor's summary for a chosen period, made for printing or saving as PDF.
// Run: imported by js/app.js; opened from the Riwayat screen.
import { t } from './lang.js'
import { addDays, ageAt, isDate, localDate, outsideWindow, summary } from './model.js'
import { button, field, h } from './dom.js'
import { ageText, clock, doseText, number, plainDate, problemText, shortDate, siteText, windowText } from './text.js'

function threeMonthsBefore(date) {
  const [y, m, d] = date.split('-').map(Number)
  const lastDay = new Date(y, m - 3, 0).getDate() // 31 May goes back to 28 or 29 February
  return localDate(new Date(y, m - 4, Math.min(d, lastDay)))
}

function table(title, heads, rows, empty) {
  return [h('h2', {}, title), rows.length === 0 ? h('p', {}, empty) : h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': title },
    h('table', {}, h('thead', {}, h('tr', {}, heads.map((head) => h('th', { scope: 'col' }, head)))),
      h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((c) => h('td', {}, c)))))))]
}

function report(data, from, to, today) {
  const s = summary(data, from, to, today)
  const { childName, birthDate } = data.settings
  const counts = [[t('Disuntik'), s.given], [t('Dilewati'), s.skipped], [t('Dijeda'), s.paused], [t('Belum dicatat'), s.missing], [t('Ada masalah'), s.withProblems], [t('Di luar jam'), s.outside]]
  return [
    h('h2', { class: 'name' }, childName),
    h('p', {}, birthDate && t('Lahir {date}. ', { date: plainDate(birthDate) }), t('Periode {from} sampai {to}.', { from: plainDate(from), to: plainDate(to) })),
    h('div', { class: 'counts' }, counts.map(([label, n]) => h('div', { role: 'group', 'aria-label': label }, h('strong', {}, String(n)), label))),
    h('p', { class: 'help' }, t('Angka dihitung per hari, kecuali "Ada masalah" dan "Di luar jam" yang dihitung per suntikan.')),
    table(t('Dosis'), [t('Mulai'), t('Dosis'), t('Alasan')], s.doses.map((d) => [shortDate(d.from), doseText(d), d.reason]), t('Belum ada dosis.')),
    table(t('Jam suntik'), [t('Mulai'), t('Jam'), t('Boleh'), t('Alasan')], s.times.map((x) => [shortDate(x.from), clock(x.time), windowText(x.time), x.first ? t('Suntikan pertama') : x.reason]), t('Belum ada jam suntik.')),
    table(t('Tinggi dan berat'), [t('Tanggal'), ...(birthDate ? [t('Umur')] : []), t('Tinggi (cm)'), t('Berat (kg)'), t('Catatan')],
      s.measurements.map((m) => [shortDate(m.date), ...(birthDate ? [ageText(ageAt(birthDate, m.date))] : []),
        m.heightCm === null ? '' : number(m.heightCm), m.weightKg === null ? '' : number(m.weightKg), m.note]), t('Tidak ada pengukuran di periode ini.')),
    table(t('Suntikan'), [t('Untuk hari'), t('Jam'), t('Dosis'), t('Lokasi'), t('Masalah'), t('Catatan')], s.records.map((r) => (r.status === 'skipped'
      ? [shortDate(r.forDate), t('Dilewati'), '', '', '', r.note]
      : [shortDate(r.forDate), clock(r.time) + (r.date === r.forDate ? '' : ` (${shortDate(r.date)})`) + (outsideWindow(data, r) ? ` ${t('di luar jam')}` : ''), doseText(r), siteText(r.site), problemText(r), r.note])),
    t('Tidak ada suntikan di periode ini.')),
  ].flat()
}

export function render(root, ctx) {
  const today = localDate(ctx.now())
  const from = field(t('Dari'), { type: 'date', max: today, value: threeMonthsBefore(today) })
  const to = field(t('Sampai'), { type: 'date', max: today, value: today })
  const print = button(t('Cetak atau simpan PDF'), () => window.print(), 'primary')
  const paper = h('article', { class: 'card report', 'data-testid': 'report' })
  function draw() {
    const [a, b] = [from.input.value, to.input.value]
    const valid = isDate(a) && isDate(b) && a <= b && a > addDays(b, -3700)
    to.setError(valid ? null : a > b ? t('Tanggal akhir harus setelah tanggal awal.') : t('Isi kedua tanggal, paling lama 10 tahun.'))
    print.disabled = !valid
    paper.replaceChildren(...(valid ? report(ctx.data, a, b, today) : []))
  }
  from.input.addEventListener('input', draw)
  to.input.addEventListener('input', draw)
  root.append(
    h('div', { class: 'no-print' },
      h('h1', { tabindex: '-1' }, t('Ringkasan')),
      h('p', { class: 'lead' }, h('a', { href: '#riwayat' }, t('Kembali ke Riwayat'))),
      h('div', { class: 'pair' }, from, to),
      h('div', { class: 'actions' }, print)),
    paper,
  )
  draw()
}
