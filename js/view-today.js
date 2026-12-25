// Purpose: the Hari ini screen: today's status, the button to record an injection, and reminders to act on.
// Run: imported by js/app.js.
import { t } from './lang.js'
import { addDays, dayStatus, doseOn, endPause, injectionsOn, localDate, needsBackup, pauseOn, timeOn } from './model.js'
import { downloadBackup } from './backup.js'
import { button, h, icon } from './dom.js'
import { openInjectionForm, openSkipForm } from './form-injection.js'
import { banner, toast } from './popups.js'
import { capital, clock, dayMonth, doseText, injectionText, longDate, outsideText, plainDate, problemText, shortDate, windowText } from './text.js'

let backupLater = false // "Nanti" hides the suggestion until the app is opened again

function statusCard(ctx, today) {
  const { data } = ctx
  const status = dayStatus(data, today, today)
  const record = button(t('Catat suntikan'), () => openInjectionForm(ctx), 'primary')
  const skip = button(t('Lewati hari ini'), () => openSkipForm(ctx, { forDate: today }))
  const pause = pauseOn(data, today)
  const time = timeOn(data, today)
  const view = {
    due: () => [t('Belum disuntik'), [time && t('Jam suntik {time}, boleh {window}', { time: clock(time), window: windowText(time) })], [record, skip]],
    none: () => [t('Mulai {date}', { date: longDate(data.settings.startDate) }), [], [button(t('Catat suntikan'), () => openInjectionForm(ctx))]],
    given: () => [t('Sudah disuntik'), injectionsOn(data, today).flatMap((r) => [
      injectionText(r), outsideText(data, r), r.problems.length > 0 && t('Masalah: {list}', { list: problemText(r) }), r.note]),
    [button(t('Catat suntikan lagi'), () => openInjectionForm(ctx))]],
    skipped: () => [t('Dilewati'), [data.records.find((r) => r.forDate === today).note], [button(t('Catat suntikan'), () => openInjectionForm(ctx))]],
    paused: () => [t('Dijeda'), [pause.reason, pause.to
      ? t('Sejak {from} sampai {to}', { from: plainDate(pause.from), to: plainDate(pause.to) })
      : t('Sejak {date}', { date: plainDate(pause.from) })],
      [button(t('Catat suntikan'), () => openInjectionForm(ctx)), pause.to === null && button(t('Akhiri jeda'), () => {
        if (ctx.update((d) => endPause(d, today))) toast(t('Jeda berakhir'))
      })]],
  }[status]
  const [title, lines, actions] = view()
  return h('section', { class: `card status ${status}`, 'data-testid': 'status' },
    h('div', {}, h('h2', {}, title), lines.filter(Boolean).map((line) => h('p', {}, line))),
    h('span', { class: 'shape', 'aria-hidden': 'true' }, icon({ none: 'due', due: 'today-on' }[status] ?? status)),
    h('div', { class: 'actions' }, actions))
}

export function render(root, ctx) {
  const today = localDate(ctx.now())
  const yesterday = addDays(today, -1)
  const last = ctx.data.records.filter((r) => r.status === 'given' && r.forDate !== today)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).at(-1)
  const dose = doseOn(ctx.data, today)
  root.append(...[
    h('h1', { tabindex: '-1' }, t('Hari ini')),
    h('p', { class: 'lead' }, longDate(today)),
    dayStatus(ctx.data, yesterday, today) === 'missing' && banner(t('{day} belum dicatat.', { day: capital(dayMonth(yesterday)) }),
      button(t('Catat kemarin'), () => openInjectionForm(ctx, { forDate: yesterday })),
      button(t('Lewati kemarin'), () => openSkipForm(ctx, { forDate: yesterday }))),
    statusCard(ctx, today),
    needsBackup(ctx.data, ctx.now()) && !backupLater && banner(t('Sudah waktunya mencadangkan data.'),
      button(t('Unduh JSON'), () => downloadBackup(ctx)),
      button(t('Nanti'), () => { backupLater = true; ctx.redraw() })),
    h('dl', { class: 'card facts' },
      h('dt', {}, t('Sebelumnya')), h('dd', {}, last ? `${shortDate(last.date)}, ${injectionText(last)}` : t('Belum ada')),
      dose && [h('dt', {}, t('Dosis sekarang')), h('dd', {}, doseText(dose))]),
  ].filter(Boolean))
}
