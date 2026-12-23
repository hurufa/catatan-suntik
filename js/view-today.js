// Purpose: the Hari ini screen: today's status, the button to record an injection, and reminders to act on.
// Run: imported by js/app.js.
import { addDays, dayStatus, doseOn, endPause, injectionsOn, localDate, needsBackup, pauseOn } from './model.js'
import { downloadBackup } from './backup.js'
import { button, h, icon } from './dom.js'
import { openInjectionForm, openSkipForm } from './form-injection.js'
import { banner, toast } from './popups.js'
import { capital, dayMonth, doseText, injectionText, longDate, plainDate, problemText, shortDate } from './text.js'

let backupLater = false // "Nanti" hides the suggestion until the app is opened again

function statusCard(ctx, today) {
  const { data } = ctx
  const status = dayStatus(data, today, today)
  const record = button('Catat suntikan', () => openInjectionForm(ctx), 'primary')
  const skip = button('Lewati hari ini', () => openSkipForm(ctx, { forDate: today }))
  const pause = pauseOn(data, today)
  const view = {
    due: () => ['Belum disuntik', [], [record, skip]],
    none: () => [`Mulai ${longDate(data.settings.startDate)}`, [], [button('Catat suntikan', () => openInjectionForm(ctx))]],
    given: () => ['Sudah disuntik', injectionsOn(data, today).flatMap((r) => [
      injectionText(r), r.problems.length > 0 && `Masalah: ${problemText(r)}`, r.note]),
    [button('Catat suntikan lagi', () => openInjectionForm(ctx))]],
    skipped: () => ['Dilewati', [data.records.find((r) => r.forDate === today).note], [button('Catat suntikan', () => openInjectionForm(ctx))]],
    paused: () => ['Dijeda', [pause.reason, `Sejak ${plainDate(pause.from)}${pause.to ? ` sampai ${plainDate(pause.to)}` : ''}`],
      [button('Catat suntikan', () => openInjectionForm(ctx)), pause.to === null && button('Akhiri jeda', () => {
        if (ctx.update((d) => endPause(d, today))) toast('Jeda berakhir')
      })]],
  }[status]
  const [title, lines, actions] = view()
  return h('section', { class: `card status ${status}`, 'data-testid': 'status' },
    h('div', {}, h('h2', {}, icon(status === 'none' ? 'due' : status), title), lines.filter(Boolean).map((line) => h('p', {}, line))),
    h('span', { class: 'halftone', 'aria-hidden': 'true' }),
    h('div', { class: 'actions' }, actions))
}

export function render(root, ctx) {
  const today = localDate(ctx.now())
  const yesterday = addDays(today, -1)
  const last = ctx.data.records.filter((r) => r.status === 'given' && r.forDate !== today)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).at(-1)
  const dose = doseOn(ctx.data, today)
  root.append(...[
    h('h1', { tabindex: '-1' }, 'Hari ini'),
    h('p', { class: 'lead' }, longDate(today)),
    dayStatus(ctx.data, yesterday, today) === 'missing' && banner(`${capital(dayMonth(yesterday))} belum dicatat.`,
      button('Catat kemarin', () => openInjectionForm(ctx, { forDate: yesterday })),
      button('Lewati kemarin', () => openSkipForm(ctx, { forDate: yesterday }))),
    statusCard(ctx, today),
    needsBackup(ctx.data, ctx.now()) && !backupLater && banner('Sudah waktunya mencadangkan data.',
      button('Unduh JSON', () => downloadBackup(ctx)),
      button('Nanti', () => { backupLater = true; ctx.redraw() })),
    h('dl', { class: 'card facts' },
      h('dt', {}, 'Sebelumnya'), h('dd', {}, last ? `${shortDate(last.date)}, ${injectionText(last)}` : 'Belum ada'),
      dose && [h('dt', {}, 'Dosis sekarang'), h('dd', {}, doseText(dose))]),
  ].filter(Boolean))
}
