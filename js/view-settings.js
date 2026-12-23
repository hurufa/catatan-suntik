// Purpose: the Pengaturan screen: profile, dose log, pauses, and the JSON file.
// Run: imported by js/app.js.
import { isDate, localDate, parseDecimal, removeDose, removePause, setDose, setPause, UNITS } from './model.js'
import { downloadBackup, importControl } from './backup.js'
import { button, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { DOSE_ERROR, doseText, SAVE_ERROR, shortDate } from './text.js'

const alertLine = () => h('p', { class: 'error', role: 'alert' })

// Saves, then reports. Returns true when the sheet may close.
function store(ctx, data, failed, text) {
  if (!ctx.update(data)) {
    failed.textContent = SAVE_ERROR
    return false
  }
  toast(text)
  return true
}

const removal = (label, title, run) => ({
  label,
  run: async () => await confirmDialog({ title, text: 'Suntikan yang sudah tercatat tidak berubah.', confirm: label, danger: true }) && run(),
})

function openDose(ctx, entry = null) {
  const from = field('Mulai tanggal', { type: 'date', value: entry?.from ?? localDate(ctx.now()) }, 'Boleh tanggal yang akan datang.')
  const dose = decimalField('Dosis', entry?.dose ?? '')
  const unit = field('Satuan', { tag: 'select', options: UNITS.map((u) => [u, u]), value: entry?.unit ?? ctx.data.settings.doses.at(-1)?.unit ?? 'mg' })
  const reason = field('Alasan', { value: entry?.reason ?? '', autocomplete: 'off' }, 'Misalnya hasil kontrol.')
  const failed = alertLine()
  openSheet(entry ? 'Perbaiki dosis' : 'Ubah dosis', [from, h('div', { class: 'pair wide-first' }, dose, unit), reason, failed], {
    submitLabel: 'Simpan dosis',
    onSubmit() {
      const amount = parseDecimal(dose.input.value)
      if (!showErrors([
        [from, isDate(from.input.value) ? null : 'Isi tanggal.'],
        [dose, amount > 0 ? null : DOSE_ERROR],
      ])) return false
      const base = entry ? removeDose(ctx.data, entry.from) : ctx.data
      return store(ctx, setDose(base, {
        from: from.input.value, dose: amount, unit: unit.input.value, reason: reason.input.value.trim(),
      }), failed, 'Dosis tersimpan')
    },
    remove: entry && ctx.data.settings.doses.length > 1 ? removal('Hapus dosis', 'Hapus dosis ini?',
      () => ctx.update(removeDose(ctx.data, entry.from))) : null,
  })
}

function openPause(ctx, entry = null) {
  const from = field('Dari tanggal', { type: 'date', value: entry?.from ?? localDate(ctx.now()) })
  const to = field('Sampai tanggal', { type: 'date', value: entry?.to ?? '' }, 'Kosongkan jika belum tahu.')
  const reason = field('Alasan', { value: entry?.reason ?? '', autocomplete: 'off' })
  const failed = alertLine()
  openSheet(entry ? 'Ubah jeda' : 'Tambah jeda', [from, to, reason, failed], {
    submitLabel: 'Simpan jeda',
    onSubmit() {
      const [start, end] = [from.input.value, to.input.value || null]
      const base = entry ? removePause(ctx.data, entry.from) : ctx.data
      const clash = 'Jeda ini bertabrakan dengan jeda lain.'
      if (!showErrors([
        [from, !isDate(start) ? 'Isi tanggal.' : base.settings.pauses.some((p) => p.from === start) ? clash : null],
        [to, end && end < start ? 'Tanggal akhir harus setelah tanggal awal.' : null],
      ])) return false
      let data
      try {
        data = setPause(base, { from: start, to: end, reason: reason.input.value.trim() })
      } catch {
        return showErrors([[from, clash]])
      }
      return store(ctx, data, failed, 'Jeda tersimpan')
    },
    remove: entry && removal('Hapus jeda', 'Hapus jeda ini?', () => ctx.update(removePause(ctx.data, entry.from))),
  })
}

function profile(ctx) {
  const today = localDate(ctx.now())
  const s = ctx.data.settings
  const name = field('Nama anak', { value: s.childName, autocomplete: 'off' })
  const start = field('Tanggal mulai', { type: 'date', value: s.startDate }, 'Kosongkan jika belum pasti.')
  const birth = field('Tanggal lahir', { type: 'date', max: today, value: s.birthDate })
  const failed = alertLine()
  return h('form', {
    class: 'card', novalidate: true,
    onsubmit(event) {
      event.preventDefault()
      if (!showErrors([
        [name, name.input.value.trim() ? null : 'Isi nama anak.'],
        [birth, birth.input.value > today ? 'Tanggal lahir tidak bisa di masa depan.' : null],
      ])) return
      const settings = { ...ctx.data.settings, childName: name.input.value.trim(), startDate: start.input.value || null, birthDate: birth.input.value || null }
      store(ctx, { ...ctx.data, settings }, failed, 'Profil tersimpan')
    },
  }, h('h2', {}, 'Profil'), name, start, birth, failed, h('button', { type: 'submit', class: 'btn' }, 'Simpan profil'))
}

const rows = (label, items) => h('ul', { class: 'rows', 'aria-label': label }, items.map(([title, detail, open]) =>
  h('li', {}, h('button', { type: 'button', class: 'row', onclick: open }, h('strong', {}, title), detail && h('span', {}, detail)))))

export function render(root, ctx) {
  const { doses, pauses, lastBackupAt } = ctx.data.settings
  root.append(
    h('h1', { tabindex: '-1' }, 'Pengaturan'),
    h('p', { class: 'lead' }, 'Data hanya disimpan di HP ini.'),
    h('section', { class: 'card' },
      h('h2', {}, 'Dosis'),
      rows('Riwayat dosis', [...doses].reverse().map((d) => [`${doseText(d)} mulai ${shortDate(d.from)}`, d.reason, () => openDose(ctx, d)])),
      button('Ubah dosis', () => openDose(ctx))),
    h('section', { class: 'card' },
      h('h2', {}, 'Jeda dari dokter'),
      pauses.length ? rows('Daftar jeda', [...pauses].reverse().map((p) => [
        p.to ? `${shortDate(p.from)} sampai ${shortDate(p.to)}` : `Sejak ${shortDate(p.from)}`, p.reason, () => openPause(ctx, p)]))
        : h('p', {}, 'Belum ada jeda.'),
      button('Tambah jeda', () => openPause(ctx))),
    h('section', { class: 'card' },
      h('h2', {}, 'File JSON'),
      h('p', {}, lastBackupAt ? `Terakhir diunduh ${shortDate(localDate(new Date(lastBackupAt)))}.` : 'Belum pernah diunduh.'),
      h('p', {}, 'File tidak dikunci dengan sandi. Simpan dan kirim dengan hati-hati.'),
      button('Unduh JSON', () => downloadBackup(ctx), 'primary'),
      h('h2', { class: 'apart' }, 'Impor'),
      h('p', {}, 'Impor mengganti semua data di HP ini.'),
      importControl(ctx)),
    profile(ctx),
  )
}
