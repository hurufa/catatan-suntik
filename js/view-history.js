// Purpose: the Riwayat screen: a month calendar and the month's records.
// Run: imported by js/app.js.
import { t } from './lang.js'
import { addDays, currentRecords, dayStatus, injectionsOn, localDate, outsideWindow } from './model.js'
import { h, icon } from './dom.js'
import { openInjectionForm, openSkipForm } from './form-injection.js'
import { openList } from './popups.js'
import { capital, dayMonth, injectionText, longDate, monthName, outsideText, problemText, statusText } from './text.js'

const LEGEND = ['given', 'problem', 'skipped', 'paused', 'missing', 'due']
let month = null // first day of the month on screen; stays put while records are edited

const recordText = (r) => (r.status === 'skipped' ? t('Dilewati') : injectionText(r))
const edit = (ctx, record) => (record.status === 'skipped' ? openSkipForm : openInjectionForm)(ctx, record)

function openDay(ctx, date) {
  const records = currentRecords(ctx.data).filter((r) => r.forDate === date)
  if (records.length > 1) {
    openList(capital(dayMonth(date)), records.map((r) => ({ label: recordText(r), run: () => edit(ctx, r) })))
  } else edit(ctx, records[0] ?? { forDate: date })
}

function dayButton(ctx, date, today) {
  const status = dayStatus(ctx.data, date, today)
  const kind = status === 'given' && injectionsOn(ctx.data, date).some((r) => r.problems.length) ? 'problem' : status
  return h('button', {
    type: 'button', class: `day ${kind}`, disabled: date > today, 'aria-current': date === today ? 'date' : null,
    'aria-label': `${capital(dayMonth(date))}, ${statusText(kind)}`, onclick: () => openDay(ctx, date),
  }, String(Number(date.slice(8))), kind === 'none' ? null : icon(kind))
}

export function render(root, ctx) {
  const today = localDate(ctx.now())
  month ??= `${today.slice(0, 8)}01`
  const next = `${addDays(month, 31).slice(0, 8)}01`
  const days = []
  for (let date = month; date < next; date = addDays(date, 1)) days.push(date)
  const weekday = (new Date(`${month}T12:00:00`).getDay() + 6) % 7 // weeks start on Monday
  const move = (to) => { month = to; ctx.redraw() }
  const records = currentRecords(ctx.data).filter((r) => month <= r.forDate && r.forDate < next)
    .sort((a, b) => `${b.forDate}${b.time ?? ''}`.localeCompare(`${a.forDate}${a.time ?? ''}`))

  root.append(
    h('h1', { tabindex: '-1' }, t('Riwayat')),
    h('p', { class: 'lead' }, h('a', { href: '#ringkasan' }, t('Ringkasan untuk dokter'))),
    h('section', { class: 'card' },
      h('div', { class: 'month' },
        h('button', { type: 'button', class: 'btn', 'aria-label': t('Bulan sebelumnya'), onclick: () => move(`${addDays(month, -1).slice(0, 8)}01`) }, icon('previous')),
        h('h2', { 'aria-live': 'polite' }, monthName(month)),
        h('button', { type: 'button', class: 'btn', 'aria-label': t('Bulan berikutnya'), disabled: next > today, onclick: () => move(next) }, icon('next'))),
      h('div', { class: 'calendar' },
        t('Sen Sel Rab Kam Jum Sab Min').split(' ').map((d) => h('span', { class: 'weekday', 'aria-hidden': 'true' }, d)),
        Array.from({ length: weekday }, () => h('span')),
        days.map((date) => dayButton(ctx, date, today))),
      h('ul', { class: 'legend' }, LEGEND.map((kind) => h('li', { class: kind }, icon(kind), capital(statusText(kind)))))),
    records.length
      ? h('ul', { class: 'rows', 'aria-label': t('Catatan bulan ini') }, records.map((r) => h('li', {},
        h('button', { type: 'button', class: 'row', onclick: () => edit(ctx, r) },
          h('strong', {}, longDate(r.forDate)), h('span', {}, recordText(r)),
          outsideWindow(ctx.data, r) && h('span', { class: 'warn' }, outsideText(ctx.data, r)),
          r.problems.length > 0 && h('span', { class: 'warn' }, t('Masalah: {list}', { list: problemText(r) })), r.note && h('span', { class: 'muted' }, r.note)))))
      : h('p', {}, t('Belum ada catatan di bulan ini.')),
  )
}
