// Purpose: labels, dates and numbers written the way of the chosen language.
// Run: imported by the screens in js/.

import { lang, t } from './lang.js'
import { outsideWindow, timeOn, windowOf } from './model.js'

export const siteText = (site) => ({
  'thigh-left': t('paha kiri'), 'thigh-right': t('paha kanan'),
  'abdomen-left': t('perut kiri'), 'abdomen-right': t('perut kanan'),
  'buttock-left': t('bokong kiri'), 'buttock-right': t('bokong kanan'),
  'arm-left': t('lengan atas kiri'), 'arm-right': t('lengan atas kanan'),
  unknown: t('tidak ingat'),
})[site]
export const problemLabel = (problem) => ({
  leak: t('Bocor'), incomplete: t('Dosis tidak lengkap'), bruise: t('Memar'), other: t('Keluhan lain'),
})[problem]
export const statusText = (status) => ({
  given: t('sudah disuntik'), problem: t('disuntik, ada masalah'), skipped: t('dilewati'),
  paused: t('dijeda'), missing: t('belum dicatat'), due: t('belum disuntik'), none: t('tidak ada jadwal'),
})[status]

const toDate = (date) => new Date(`${date}T12:00:00`)
const formatter = (options) => {
  const made = {}
  return (date) => (made[lang] ??= new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', options)).format(toDate(date))
}
export const longDate = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dayMonth = formatter({ weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = formatter({ day: 'numeric', month: 'short', year: 'numeric' })
export const plainDate = formatter({ day: 'numeric', month: 'long', year: 'numeric' })
export const monthName = formatter({ month: 'long', year: 'numeric' })

export const clock = (time) => (lang === 'en' ? time : time.replace(':', '.'))
export const number = (n) => (lang === 'en' ? String(n) : String(n).replace('.', ','))
export const doseText = ({ dose, unit }) => `${number(dose)} ${unit}`
export const capital = (text) => text[0].toUpperCase() + text.slice(1)
export const injectionText = (r) => `${clock(r.time)}, ${doseText(r)}, ${r.site === 'unknown' ? t('lokasi tidak ingat') : siteText(r.site)}`
export const problemText = (r) => r.problems.map(problemLabel).join(', ')
export const measureText = (m) => [m.heightCm && `${number(m.heightCm)} cm`, m.weightKg && `${number(m.weightKg)} kg`].filter(Boolean).join(', ')
export const ageText = (age) => (age ? t('{years} th {months} bln', age) : '')

// '20:00' gives '19.00 sampai 21.00', the times that are still allowed.
export const windowText = (time) => {
  const { from, to } = windowOf(time)
  return t('{from} sampai {to}', { from: clock(from), to: clock(to) })
}
export const outsideText = (data, r) => outsideWindow(data, r) && t('Di luar jam suntik ({window})', { window: windowText(timeOn(data, r.forDate)) })
// Night is from 18:00 to 04:00, set in js/model.js.
export const nightText = (time) => t('Suntikan harus malam hari, {from} sampai {to}. Jam yang diisi {time}.', { from: clock('18:00'), to: clock('04:00'), time: clock(time) })

export const doseError = () => t('Isi dosis dengan angka lebih dari 0, misalnya 0,8.')
export const heightError = () => t('Isi tinggi dengan angka lebih dari 0, misalnya 110,5.')
export const weightError = () => t('Isi berat dengan angka lebih dari 0, misalnya 18,2.')
export const dateError = () => t('Tanggal ini tidak benar. Periksa tahunnya.')
export const contentError = () => t('Belum tersimpan. Ada isian yang tidak benar. Periksa lagi tanggal dan angkanya.')
export const saveError = () => t('Belum tersimpan. Penyimpanan HP mungkin penuh. Kosongkan sedikit ruang, lalu coba lagi.')
