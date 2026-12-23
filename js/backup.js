// Purpose: downloading the data as JSON, and importing a JSON file in its place.
// Run: imported by the first-open, Hari ini and Pengaturan screens.
import { t } from './lang.js'
import { exportJson, parseImport } from './model.js'
import { download, h } from './dom.js'
import { confirmDialog, toast } from './popups.js'

const errorText = (error) => ({
  json: t('File ini bukan JSON yang utuh. Coba unduh atau kirim ulang.'),
  app: t('File ini bukan dari Catatan Suntik. Pilih file catatan-suntik-….json.'),
  version: t('File ini dari versi aplikasi yang lebih baru. Perbarui aplikasi, lalu coba lagi.'),
  content: t('Isi file ini rusak. Coba file cadangan lain.'),
})[error]

export function downloadBackup(ctx) {
  ctx.sync()
  const out = exportJson(ctx.data, ctx.now())
  download(out.fileName, out.text)
  // The file is already on its way, so a failure here is only about the backup date.
  const saved = ctx.update((data) => ({ ...data, exportedAt: out.data.exportedAt, settings: { ...data.settings, lastBackupAt: out.data.settings.lastBackupAt } }), h('p'))
  const message = saved ? t('JSON diunduh') : t('JSON diunduh, tetapi tanggal cadangan belum tersimpan.')
  toast(message)
  return message
}

export const counts = (data) => t('{injections} catatan suntikan, {measurements} pengukuran.', { injections: data.records.length, measurements: data.measurements.length })

export function importControl(ctx) {
  const error = h('p', { class: 'error', role: 'alert' })
  const input = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': t('Impor JSON') })
  input.addEventListener('change', async () => {
    const [file] = input.files
    if (!file) return
    const result = parseImport(await file.text())
    input.value = '' // choosing the same file again must work
    error.textContent = result.ok ? '' : errorText(result.error)
    if (!result.ok) return
    ctx.sync()
    if ((ctx.data || ctx.damaged) && !await confirmDialog({
      title: t('Ganti semua data di HP ini?'),
      text: ctx.damaged
        ? t('File: {file} Data yang tidak bisa dibaca di HP ini akan hilang. Unduh dulu data mentahnya.', { file: counts(result.data) })
        : t('File: {file} HP ini: {phone} Data di HP ini akan hilang.', { file: counts(result.data), phone: counts(ctx.data) }),
      confirm: t('Ganti semua data'), danger: true,
    })) return
    if (ctx.replace(result.data, error)) toast(t('Data diimpor'))
  })
  return h('div', {}, h('div', { class: 'file' }, h('span', { class: 'btn', 'aria-hidden': 'true' }, t('Impor JSON')), input), error)
}
