// Purpose: downloading the data as JSON, and importing a JSON file in its place.
// Run: imported by the first-open, Hari ini and Pengaturan screens.
import { exportJson, parseImport } from './model.js'
import { download, h } from './dom.js'
import { confirmDialog, toast } from './popups.js'

const ERRORS = {
  json: 'File ini bukan JSON yang utuh. Coba unduh atau kirim ulang.',
  app: 'File ini bukan dari Catatan Suntik. Pilih file catatan-suntik-….json.',
  version: 'File ini dari versi aplikasi yang lebih baru. Perbarui aplikasi, lalu coba lagi.',
  content: 'Isi file ini rusak. Coba file cadangan lain.',
}

export function downloadBackup(ctx) {
  ctx.sync()
  const out = exportJson(ctx.data, ctx.now())
  download(out.fileName, out.text)
  // The file is already on its way, so a failure here is only about the backup date.
  const saved = ctx.update((data) => ({ ...data, exportedAt: out.data.exportedAt, settings: { ...data.settings, lastBackupAt: out.data.settings.lastBackupAt } }), h('p'))
  const message = saved ? 'JSON diunduh' : 'JSON diunduh, tetapi tanggal cadangan belum tersimpan.'
  toast(message)
  return message
}

export const counts = (data) => `${data.records.length} catatan suntikan, ${data.measurements.length} pengukuran.`

export function importControl(ctx) {
  const error = h('p', { class: 'error', role: 'alert' })
  const input = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Impor JSON' })
  input.addEventListener('change', async () => {
    const [file] = input.files
    if (!file) return
    const result = parseImport(await file.text())
    input.value = '' // choosing the same file again must work
    error.textContent = result.ok ? '' : ERRORS[result.error]
    if (!result.ok) return
    ctx.sync()
    if ((ctx.data || ctx.damaged) && !await confirmDialog({
      title: 'Ganti semua data di HP ini?',
      text: ctx.damaged
        ? `File: ${counts(result.data)} Data yang tidak bisa dibaca di HP ini akan hilang. Unduh dulu data mentahnya.`
        : `File: ${counts(result.data)} HP ini: ${counts(ctx.data)} Data di HP ini akan hilang.`,
      confirm: 'Ganti semua data', danger: true,
    })) return
    if (ctx.replace(result.data, error)) toast('Data diimpor')
  })
  return h('div', {}, h('div', { class: 'file' }, h('span', { class: 'btn', 'aria-hidden': 'true' }, 'Impor JSON'), input), error)
}
