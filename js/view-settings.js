// Purpose: the Pengaturan screen: profile, dose log, pauses, and the JSON file.
// Run: imported by js/app.js.
import { isPositive, localDate, parseDecimal, removeDose, removePause, setDose, setPause, UNITS } from './model.js'
import { counts, downloadBackup, importControl } from './backup.js'
import { installCard } from './install.js'
import { button, dateProblem, decimalField, field, h, showErrors } from './dom.js'
import { confirmDialog, openSheet, toast } from './popups.js'
import { DOSE_ERROR, doseText, plainDate, shortDate } from './text.js'

const alertLine = () => h('p', { class: 'error', role: 'alert' })

// Saves, then reports. Returns true when the sheet may close.
function store(ctx, change, failed, text) {
  if (!ctx.update(change, failed)) return false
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
      ctx.sync()
      const amount = parseDecimal(dose.input.value)
      const taken = ctx.data.settings.doses.some((d) => d.from === from.input.value && d.from !== entry?.from)
      if (!showErrors([
        [from, dateProblem(from, { required: true }) ?? (taken ? 'Sudah ada dosis mulai tanggal ini. Ketuk dosis itu di daftar untuk memperbaikinya.' : null)],
        [dose, isPositive(amount) ? null : DOSE_ERROR],
      ])) return false
      return store(ctx, (data) => setDose(entry ? removeDose(data, entry.from) : data, {
        from: from.input.value, dose: amount, unit: unit.input.value, reason: reason.input.value.trim(),
      }), failed, 'Dosis tersimpan')
    },
    remove: entry && ctx.data.settings.doses.length > 1 ? removal('Hapus dosis', 'Hapus dosis ini?',
      () => ctx.update((data) => removeDose(data, entry.from), failed)) : null,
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
      ctx.sync()
      const [start, end] = [from.input.value, to.input.value || null]
      const base = entry ? removePause(ctx.data, entry.from) : ctx.data
      const clash = 'Jeda ini bertabrakan dengan jeda lain.'
      if (!showErrors([
        [from, dateProblem(from, { required: true }) ?? (base.settings.pauses.some((p) => p.from === start) ? clash : null)],
        [to, dateProblem(to) ?? (end && end < start ? 'Tanggal akhir harus setelah tanggal awal.' : null)],
      ])) return false
      let data
      try {
        data = setPause(base, { from: start, to: end, reason: reason.input.value.trim() })
      } catch {
        return showErrors([[from, clash]])
      }
      return store(ctx, () => data, failed, 'Jeda tersimpan')
    },
    remove: entry && removal('Hapus jeda', 'Hapus jeda ini?', () => ctx.update((data) => removePause(data, entry.from), failed)),
  })
}

function openProfile(ctx) {
  const today = localDate(ctx.now())
  const s = ctx.data.settings
  const name = field('Nama anak', { value: s.childName, autocomplete: 'off' })
  const start = field('Tanggal mulai', { type: 'date', value: s.startDate }, 'Kosongkan jika belum pasti.')
  const birth = field('Tanggal lahir', { type: 'date', max: today, value: s.birthDate })
  const failed = alertLine()
  openSheet('Ubah profil', [name, start, birth, failed], {
    submitLabel: 'Simpan profil',
    onSubmit() {
      if (!showErrors([
        [name, name.input.value.trim() ? null : 'Isi nama anak.'],
        [start, dateProblem(start)],
        [birth, dateProblem(birth, { max: today, maxText: 'Tanggal lahir tidak bisa di masa depan.' })],
      ])) return false
      const changes = { childName: name.input.value.trim(), startDate: start.input.value || null, birthDate: birth.input.value || null }
      return store(ctx, (data) => ({ ...data, settings: { ...data.settings, ...changes } }), failed, 'Profil tersimpan')
    },
  })
}

async function eraseAll(ctx) {
  ctx.sync()
  const word = field('Ketik HAPUS', { autocomplete: 'off', autocapitalize: 'characters' })
  const done = h('p', { role: 'status' })
  const yes = await confirmDialog({
    title: 'Hapus semua data?',
    text: `Di HP ini: ${counts(ctx.data)} Profil, dosis, dan jeda ikut terhapus. Data yang dihapus tidak bisa dikembalikan tanpa file JSON.`,
    extra: [h('div', { class: 'actions gap' }, button('Unduh JSON', () => { done.textContent = `${downloadBackup(ctx).replace(/\.$/, '')}.` })), done, word],
    check: () => showErrors([[word, word.input.value.trim().toUpperCase() === 'HAPUS' ? null : 'Ketik HAPUS untuk melanjutkan.']]),
    confirm: 'Hapus semua data', danger: true,
  })
  if (!yes) return
  ctx.erase()
  toast('Semua data dihapus')
}

const rows = (label, items) => h('ul', { class: 'rows', 'aria-label': label }, items.map(([title, detail, open]) =>
  h('li', {}, h('button', { type: 'button', class: 'row', onclick: open }, h('strong', {}, title), detail && h('span', {}, detail)))))

export function render(root, ctx) {
  const { childName, startDate, birthDate, doses, pauses, lastBackupAt } = ctx.data.settings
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
    h('section', { class: 'card' },
      h('h2', {}, 'Profil'),
      h('dl', { class: 'facts' },
        h('dt', {}, 'Nama anak'), h('dd', {}, childName),
        h('dt', {}, 'Tanggal mulai'), h('dd', {}, startDate ? plainDate(startDate) : 'Belum diisi'),
        h('dt', {}, 'Tanggal lahir'), h('dd', {}, birthDate ? plainDate(birthDate) : 'Belum diisi')),
      button('Ubah profil', () => openProfile(ctx))),
    ...[installCard()].filter(Boolean),
    h('section', { class: 'card apart' },
      h('h2', {}, 'Hapus data'),
      h('p', {}, 'Mengosongkan aplikasi di HP ini. File JSON yang sudah diunduh tidak ikut terhapus.'),
      button('Hapus semua data', () => eraseAll(ctx))),
  )
}
