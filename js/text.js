// Purpose: Indonesian labels, and dates and numbers written the Indonesian way.
// Run: imported by the screens in js/.

export const SITE_TEXT = {
  'thigh-left': 'paha kiri', 'thigh-right': 'paha kanan',
  'abdomen-left': 'perut kiri', 'abdomen-right': 'perut kanan',
  'buttock-left': 'bokong kiri', 'buttock-right': 'bokong kanan',
  'arm-left': 'lengan atas kiri', 'arm-right': 'lengan atas kanan',
  unknown: 'tidak ingat',
}
export const PROBLEM_TEXT = {
  leak: 'Bocor', incomplete: 'Dosis tidak lengkap', bruise: 'Memar', other: 'Keluhan lain',
}
export const STATUS_TEXT = {
  given: 'sudah disuntik', problem: 'disuntik, ada masalah', skipped: 'dilewati',
  paused: 'dijeda', missing: 'belum dicatat', due: 'belum disuntik', none: 'tidak ada jadwal',
}

const toDate = (date) => new Date(`${date}T12:00:00`)
const formatter = (options) => {
  const f = new Intl.DateTimeFormat('id-ID', options)
  return (date) => f.format(toDate(date))
}
export const longDate = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dayMonth = formatter({ weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = formatter({ day: 'numeric', month: 'short', year: 'numeric' })
export const plainDate = formatter({ day: 'numeric', month: 'long', year: 'numeric' })
export const monthName = formatter({ month: 'long', year: 'numeric' })

export const clock = (time) => time.replace(':', '.')
export const number = (n) => String(n).replace('.', ',')
export const doseText = ({ dose, unit }) => `${number(dose)} ${unit}`
export const capital = (text) => text[0].toUpperCase() + text.slice(1)
export const injectionText = (r) => `${clock(r.time)}, ${doseText(r)}, ${r.site === 'unknown' ? 'lokasi tidak ingat' : SITE_TEXT[r.site]}`
export const problemText = (r) => r.problems.map((p) => PROBLEM_TEXT[p]).join(', ')
export const measureText = (m) => [m.heightCm && `${number(m.heightCm)} cm`, m.weightKg && `${number(m.weightKg)} kg`].filter(Boolean).join(', ')
export const ageText = (age) => (age ? `${age.years} th ${age.months} bln` : '')

export const DOSE_ERROR = 'Isi dosis dengan angka lebih dari 0, misalnya 0,8.'
export const HEIGHT_ERROR = 'Isi tinggi dengan angka lebih dari 0, misalnya 110,5.'
export const WEIGHT_ERROR = 'Isi berat dengan angka lebih dari 0, misalnya 18,2.'
export const DATE_ERROR = 'Tanggal ini tidak benar. Periksa tahunnya.'
export const CONTENT_ERROR = 'Belum tersimpan. Ada isian yang tidak benar. Periksa lagi tanggal dan angkanya.'
export const SAVE_ERROR = 'Belum tersimpan. Penyimpanan HP mungkin penuh. Kosongkan sedikit ruang, lalu coba lagi.'
