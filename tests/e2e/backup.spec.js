// Purpose: Pengaturan: profile, dose log, pauses, download, import and the backup suggestion.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { exportJson, saveMeasurement, setPause } from '../../js/model.js'
import { given, KEY, NOW, open, sample, stored } from './helpers.js'

const full = () => setPause(
  saveMeasurement(given(sample(), '2026-12-22'), { date: '2026-12-21', heightCm: 110, weightKg: 18 }, new Date(NOW)),
  { from: '2026-12-21', to: '2026-12-21', reason: 'demam' },
)
const settings = async (page, data = full()) => {
  await open(page, data)
  await page.getByRole('link', { name: 'Pengaturan' }).click()
}
const file = (text) => ({ name: 'data.json', mimeType: 'application/json', buffer: Buffer.from(text) })
const pick = (page, text) => page.locator('input[type=file]').setInputFiles(file(text))

test('download, clear, then import on first open gives the same data', async ({ page }) => {
  await settings(page)
  await expect(page.getByText('File tidak dikunci dengan sandi.')).toBeVisible()
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh JSON' }).click()
  const got = await wait
  expect(got.suggestedFilename()).toBe('catatan-suntik-2026-12-23.json')
  const text = await readFile(await got.path(), 'utf8')
  const before = await stored(page)
  expect(before.settings.lastBackupAt).toMatch(/^2026-12-23T11:3/)
  await page.evaluate((key) => localStorage.removeItem(key), KEY)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Catatan Suntik' })).toBeVisible()
  await pick(page, text)
  await expect(page.getByTestId('status')).toBeVisible()
  expect(await stored(page)).toEqual(before)
})

test('import over existing data shows both counts and asks first', async ({ page }) => {
  await settings(page)
  const other = exportJson(given(given(sample(), '2026-12-21'), '2026-12-23'), new Date(NOW)).text
  await pick(page, other)
  const ask = page.getByRole('alertdialog')
  await expect(ask).toContainText('File: 2 catatan suntikan, 0 pengukuran.')
  await expect(ask).toContainText('HP ini: 1 catatan suntikan, 1 pengukuran.')
  await ask.getByRole('button', { name: 'Batal' }).click()
  await expect(ask).toHaveCount(0)
  expect((await stored(page)).records).toHaveLength(1)
  await pick(page, other)
  await ask.getByRole('button', { name: 'Ganti semua data' }).click()
  await expect(page.getByRole('status')).toContainText('Data diimpor')
  expect(await stored(page)).toEqual(JSON.parse(other))
})

test('a wrong file changes nothing', async ({ page }) => {
  await settings(page)
  const before = await stored(page)
  for (const [text, message] of [['{', 'File ini bukan JSON yang utuh.'], ['{"app":"x"}', 'File ini bukan dari Catatan Suntik.'],
    ['{"app":"catatan-suntik","version":2}', 'File ini dari versi aplikasi yang lebih baru.'], ['{"app":"catatan-suntik","version":1}', 'Isi file ini rusak.']]) {
    await pick(page, text)
    await expect(page.getByText(message)).toBeVisible()
  }
  expect(await stored(page)).toEqual(before)
})

test('a new dose is logged, fills the form and leaves old records alone', async ({ page }) => {
  await settings(page)
  await page.getByRole('button', { name: 'Ubah dosis' }).click()
  await page.getByLabel('Mulai tanggal').fill('2026-12-23')
  await page.getByLabel('Dosis', { exact: true }).fill('1,1')
  await page.getByLabel('Alasan').fill('kontrol bulanan')
  await page.getByRole('button', { name: 'Simpan dosis' }).click()
  await expect(page.getByRole('list', { name: 'Riwayat dosis' })).toContainText('1,1 mg')
  await expect(page.getByRole('list', { name: 'Riwayat dosis' })).toContainText('kontrol bulanan')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await stored(page)).records[0].dose).toBe(0.8)
  await page.getByRole('link', { name: 'Hari ini' }).click()
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  await expect(page.getByLabel('Dosis', { exact: true })).toHaveValue('1,1')
})

test('the only dose cannot be deleted, a later one can', async ({ page }) => {
  await settings(page)
  const list = page.getByRole('list', { name: 'Riwayat dosis' })
  await list.getByRole('button').click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Hapus dosis' })).toHaveCount(0)
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ubah dosis' }).click()
  await page.getByLabel('Mulai tanggal').fill('2027-01-04')
  await page.getByLabel('Dosis', { exact: true }).fill('1,1')
  await page.getByRole('button', { name: 'Simpan dosis' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await list.getByRole('button', { name: /4 Jan 2027/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus dosis' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus dosis' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(1)
})

test('a pause can be added, an overlap is refused, and Hari ini shows it', async ({ page }) => {
  await settings(page)
  await page.getByRole('button', { name: 'Tambah jeda' }).click()
  await page.getByLabel('Dari tanggal').fill('2026-12-20')
  await page.getByRole('button', { name: 'Simpan jeda' }).click()
  await expect(page.getByText('Jeda ini bertabrakan dengan jeda lain.')).toBeVisible()
  await page.getByLabel('Dari tanggal').fill('2026-12-23')
  await page.getByLabel('Sampai tanggal').fill('2026-12-22')
  await page.getByRole('button', { name: 'Simpan jeda' }).click()
  await expect(page.getByText('Tanggal akhir harus setelah tanggal awal.')).toBeVisible()
  await page.getByLabel('Sampai tanggal').fill('')
  await page.getByRole('button', { name: 'Simpan jeda' }).click()
  await expect(page.getByRole('list', { name: 'Daftar jeda' })).toContainText('Sejak 23 Des 2026')
  await page.getByRole('link', { name: 'Hari ini' }).click()
  await expect(page.getByTestId('status')).toContainText('Dijeda')
})

test('moving a pause to another start date replaces it', async ({ page }) => {
  await settings(page)
  await page.getByRole('list', { name: 'Daftar jeda' }).getByRole('button').click()
  await page.getByLabel('Dari tanggal').fill('2026-12-20')
  await page.getByRole('button', { name: 'Simpan jeda' }).click()
  await expect(page.getByRole('list', { name: 'Daftar jeda' })).toContainText('20 Des 2026')
  expect((await stored(page)).settings.pauses).toEqual([{ from: '2026-12-20', to: '2026-12-21', reason: 'demam' }])
})

test('profile changes are saved', async ({ page }) => {
  await settings(page)
  await page.getByRole('button', { name: 'Ubah profil' }).click()
  await page.getByLabel('Nama anak').fill('Contoh Baru')
  await page.getByLabel('Tanggal mulai').fill('2026-12-22')
  await page.getByRole('button', { name: 'Simpan profil' }).click()
  await expect(page.getByRole('status')).toContainText('Profil tersimpan')
  expect((await stored(page)).settings).toMatchObject({ childName: 'Contoh Baru', startDate: '2026-12-22' })
})

test('a backup is suggested, and goes away after a download or for now', async ({ page }) => {
  await open(page, given(sample('2026-12-01'), '2026-12-02'))
  const text = page.getByText('Sudah waktunya mencadangkan data.')
  await expect(text).toBeVisible()
  await page.getByRole('button', { name: 'Nanti' }).click()
  await expect(text).toHaveCount(0)
  await page.reload()
  await expect(text).toBeVisible()
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh JSON' }).click()
  await wait
  await expect(text).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('status')).toBeVisible()
  await expect(text).toHaveCount(0)
})
