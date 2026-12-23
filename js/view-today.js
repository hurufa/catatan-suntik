// Purpose: the Hari ini screen: today's status and the button to record an injection.
// Run: imported by js/app.js.
import { dayStatus, localDate } from './model.js'
import { h } from './dom.js'
import { longDate } from './text.js'

export function render(root, ctx) {
  const today = localDate(ctx.now())
  const { startDate } = ctx.data.settings
  const status = dayStatus(ctx.data, today, today)
  root.append(
    h('h1', { tabindex: '-1' }, 'Hari ini'),
    h('p', { class: 'lead' }, longDate(today)),
    h('section', { class: 'card' }, status === 'none' ? `Mulai ${longDate(startDate)}` : 'Belum disuntik'),
  )
}
