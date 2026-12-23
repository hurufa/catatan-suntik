// Purpose: the Pengaturan screen: profile, dose log, pauses, and the JSON file.
// Run: imported by js/app.js.
import { t } from './lang.js'
import { addDays, injectionsOn, isNight, isPositive, isTime, localDate, parseDecimal, removeDose, removePause, removeTime, setDose, setPause, setTime, timeOn, timesOf, UNITS } from './model.js'
import { counts, downloadBackup, importControl } from './backup.js'
import { installCard } from './install.js'
import { button, dateProblem, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { clock, doseError, doseText, nightText, plainDate, shortDate, windowText } from './text.js'

const alertLine = () => h('p', { class: 'error', role: 'alert' })

// Saves, then reports. Returns true when the sheet may close.
function store(ctx, change, failed, text) {
  if (!ctx.update(change, failed)) return false
  toast(text)
  return true
}

const removal = (label, title, run) => ({
  label,
  run: async () => await confirmDialog({ title, text: t('Suntikan yang sudah tercatat tidak berubah.'), confirm: label, danger: true }) && run(),
})

function openDose(ctx, entry = null) {
  const from = field(t('Mulai tanggal'), { required: true, type: 'date', value: entry?.from ?? localDate(ctx.now()) }, t('Boleh tanggal yang akan datang.'))
  const dose = decimalField(t('Dosis'), entry?.dose ?? '', null, { required: true })
  const unit = field(t('Satuan'), { tag: 'select', options: UNITS.map((u) => [u, u]), value: entry?.unit ?? ctx.data.settings.doses.at(-1)?.unit ?? 'mg' })
  const reason = field(t('Alasan'), { value: entry?.reason ?? '', autocomplete: 'off' }, t('Misalnya hasil kontrol.'))
  const failed = alertLine()
  openSheet(entry ? t('Perbaiki dosis') : t('Ubah dosis'), [from, h('div', { class: 'pair wide-first' }, dose, unit), reason, failed], {
    submitLabel: t('Simpan dosis'),
    onSubmit() {
      ctx.sync()
      const amount = parseDecimal(dose.input.value)
      const taken = ctx.data.settings.doses.some((d) => d.from === from.input.value && d.from !== entry?.from)
      if (!showErrors([
        [from, dateProblem(from, { required: true }) ?? (taken ? t('Sudah ada dosis mulai tanggal ini. Ketuk dosis itu di daftar untuk memperbaikinya.') : null)],
        [dose, isPositive(amount) ? null : doseError()],
      ])) return false
      return store(ctx, (data) => setDose(entry ? removeDose(data, entry.from) : data, {
        from: from.input.value, dose: amount, unit: unit.input.value, reason: reason.input.value.trim(),
      }), failed, t('Dosis tersimpan'))
    },
    remove: entry && ctx.data.settings.doses.length > 1 ? removal(t('Hapus dosis'), t('Hapus dosis ini?'),
      () => ctx.update((data) => removeDose(data, entry.from), failed)) : null,
  })
}

function openTime(ctx, entry = null) {
  const today = localDate(ctx.now())
  // Once today is recorded, a new time normally starts tomorrow.
  const day = injectionsOn(ctx.data, today).length ? addDays(today, 1) : today
  const from = field(t('Mulai tanggal'), { required: true, type: 'date', value: entry?.from ?? day }, t('Boleh tanggal yang akan datang.'))
  const time = field(t('Jam suntik'), { required: true, type: 'time', value: entry?.time ?? timeOn(ctx.data, day) ?? '' }, t('Boleh 1 jam sebelum atau sesudahnya.'))
  const reason = field(t('Alasan'), { value: entry?.reason ?? '', autocomplete: 'off' })
  const failed = alertLine()
  openSheet(entry ? t('Perbaiki jam suntik') : t('Ubah jam suntik'), [h('div', { class: 'pair' }, from, time), reason, failed], {
    submitLabel: t('Simpan jam'),
    async onSubmit() {
      ctx.sync()
      const taken = ctx.data.settings.times.some((x) => x.from === from.input.value && x.from !== entry?.from)
      if (!showErrors([
        [from, dateProblem(from, { required: true }) ?? (taken ? t('Sudah ada jam mulai tanggal ini. Ketuk jam itu di daftar untuk memperbaikinya.') : null)],
        [time, isTime(time.input.value) ? null : t('Isi jam.')],
      ])) return false
      const value = { from: from.input.value, time: time.input.value, reason: reason.input.value.trim() }
      if (!isNight(value.time) && !await confirmDialog({ title: t('Bukan malam hari'), text: nightText(value.time), confirm: t('Tetap simpan') })) return false
      return store(ctx, (data) => setTime(entry ? removeTime(data, entry.from) : data, value), failed, t('Jam suntik tersimpan'))
    },
    remove: entry && removal(t('Hapus jam'), t('Hapus jam suntik ini?'), () => ctx.update((data) => removeTime(data, entry.from), failed)),
  })
}

function openPause(ctx, entry = null) {
  const from = field(t('Dari tanggal'), { required: true, type: 'date', value: entry?.from ?? localDate(ctx.now()) })
  const to = field(t('Sampai tanggal'), { type: 'date', value: entry?.to ?? '' }, t('Kosongkan jika belum tahu.'))
  const reason = field(t('Alasan'), { value: entry?.reason ?? '', autocomplete: 'off' })
  const failed = alertLine()
  openSheet(entry ? t('Ubah jeda') : t('Tambah jeda'), [from, to, reason, failed], {
    submitLabel: t('Simpan jeda'),
    onSubmit() {
      ctx.sync()
      const [start, end] = [from.input.value, to.input.value || null]
      const base = entry ? removePause(ctx.data, entry.from) : ctx.data
      const clash = t('Jeda ini bertabrakan dengan jeda lain.')
      if (!showErrors([
        [from, dateProblem(from, { required: true }) ?? (base.settings.pauses.some((p) => p.from === start) ? clash : null)],
        [to, dateProblem(to) ?? (end && end < start ? t('Tanggal akhir harus setelah tanggal awal.') : null)],
      ])) return false
      let data
      try {
        data = setPause(base, { from: start, to: end, reason: reason.input.value.trim() })
      } catch {
        return showErrors([[from, clash]])
      }
      return store(ctx, () => data, failed, t('Jeda tersimpan'))
    },
    remove: entry && removal(t('Hapus jeda'), t('Hapus jeda ini?'), () => ctx.update((data) => removePause(data, entry.from), failed)),
  })
}

function openProfile(ctx) {
  const today = localDate(ctx.now())
  const s = ctx.data.settings
  const name = field(t('Nama anak'), { required: true, value: s.childName, autocomplete: 'off' })
  const start = field(t('Tanggal mulai'), { type: 'date', value: s.startDate }, t('Kosongkan jika belum pasti.'))
  const birth = field(t('Tanggal lahir'), { type: 'date', max: today, value: s.birthDate })
  const failed = alertLine()
  openSheet(t('Ubah profil'), [name, start, birth, failed], {
    submitLabel: t('Simpan profil'),
    onSubmit() {
      if (!showErrors([
        [name, name.input.value.trim() ? null : t('Isi nama anak.')],
        [start, dateProblem(start)],
        [birth, dateProblem(birth, { max: today, maxText: t('Tanggal lahir tidak bisa di masa depan.') })],
      ])) return false
      const changes = { childName: name.input.value.trim(), startDate: start.input.value || null, birthDate: birth.input.value || null }
      return store(ctx, (data) => ({ ...data, settings: { ...data.settings, ...changes } }), failed, t('Profil tersimpan'))
    },
  })
}

async function eraseAll(ctx) {
  ctx.sync()
  const word = field(t('Ketik HAPUS'), { autocomplete: 'off', autocapitalize: 'characters' })
  const done = h('p', { role: 'status' })
  const yes = await confirmDialog({
    title: t('Hapus semua data?'),
    text: t('Di HP ini: {counts} Profil, dosis, dan jeda ikut terhapus. Data yang dihapus tidak bisa dikembalikan tanpa file JSON.', { counts: counts(ctx.data) }),
    extra: [h('div', { class: 'actions gap' }, button(t('Unduh JSON'), () => { done.textContent = `${downloadBackup(ctx).replace(/\.$/, '')}.` })), done, word],
    check: () => showErrors([[word, word.input.value.trim().toUpperCase() === t('HAPUS') ? null : t('Ketik HAPUS untuk melanjutkan.')]]),
    confirm: t('Hapus semua data'), danger: true,
  })
  if (!yes) return
  ctx.erase()
  toast(t('Semua data dihapus'))
}

const rows = (label, items) => h('ul', { class: 'rows', 'aria-label': label }, items.map(([title, detail, open]) =>
  h('li', {}, h('button', { type: 'button', class: 'row', onclick: open }, h('strong', {}, title), detail && h('span', {}, detail)))))

export function render(root, ctx) {
  const { childName, startDate, birthDate, doses, pauses, lastBackupAt } = ctx.data.settings
  const times = timesOf(ctx.data)
  root.append(
    h('h1', { tabindex: '-1' }, t('Pengaturan')),
    h('p', { class: 'lead' }, t('Data hanya disimpan di HP ini.')),
    h('section', { class: 'card' },
      h('h2', {}, t('Dosis')),
      rows(t('Riwayat dosis'), [...doses].reverse().map((d) => [t('{value} mulai {date}', { value: doseText(d), date: shortDate(d.from) }), d.reason, () => openDose(ctx, d)])),
      button(t('Ubah dosis'), () => openDose(ctx))),
    h('section', { class: 'card' },
      h('h2', {}, t('Jam suntik')),
      times.length ? rows(t('Riwayat jam suntik'), [...times].reverse().map((x) => [
        t('{value} mulai {date}', { value: clock(x.time), date: shortDate(x.from) }),
        [windowText(x.time), x.first ? t('dari suntikan pertama') : x.reason].filter(Boolean).join(', '),
        () => openTime(ctx, x.first ? null : x)]))
        : h('p', {}, t('Belum ada. Jam suntikan pertama akan dipakai.')),
      button(t('Ubah jam suntik'), () => openTime(ctx))),
    h('section', { class: 'card' },
      h('h2', {}, t('Jeda dari dokter')),
      pauses.length ? rows(t('Daftar jeda'), [...pauses].reverse().map((p) => [
        p.to ? t('{from} sampai {to}', { from: shortDate(p.from), to: shortDate(p.to) }) : t('Sejak {date}', { date: shortDate(p.from) }), p.reason, () => openPause(ctx, p)]))
        : h('p', {}, t('Belum ada jeda.')),
      button(t('Tambah jeda'), () => openPause(ctx))),
    h('section', { class: 'card' },
      h('h2', {}, t('File JSON')),
      h('p', {}, lastBackupAt ? t('Terakhir diunduh {date}.', { date: shortDate(localDate(new Date(lastBackupAt))) }) : t('Belum pernah diunduh.')),
      h('p', {}, t('File tidak dikunci dengan sandi. Simpan dan kirim dengan hati-hati.')),
      button(t('Unduh JSON'), () => downloadBackup(ctx), 'primary'),
      h('h2', { class: 'apart' }, t('Impor')),
      h('p', {}, t('Impor mengganti semua data di HP ini.')),
      importControl(ctx)),
    h('section', { class: 'card' },
      h('h2', {}, t('Profil')),
      h('dl', { class: 'facts' },
        h('dt', {}, t('Nama anak')), h('dd', {}, childName),
        h('dt', {}, t('Tanggal mulai')), h('dd', {}, startDate ? plainDate(startDate) : t('Belum diisi')),
        h('dt', {}, t('Tanggal lahir')), h('dd', {}, birthDate ? plainDate(birthDate) : t('Belum diisi'))),
      button(t('Ubah profil'), () => openProfile(ctx))),
    ...[installCard()].filter(Boolean),
    h('section', { class: 'card apart' },
      h('h2', {}, t('Hapus data')),
      h('p', {}, t('Mengosongkan aplikasi di HP ini. File JSON yang sudah diunduh tidak ikut terhapus.')),
      button(t('Hapus semua data'), () => eraseAll(ctx))),
  )
}
