// Purpose: cases that could lose or lock records: odd values, two open copies, failed saves, damaged data.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { parseImport, saveInjection, saveMeasurement, setDose } from '../../js/model.js'
import { given, KEY, NOW, open, sample, stored } from './helpers.js'

const complete = () => given(sample(), '2026-12-22')
const readable = async (page) => parseImport(JSON.stringify(await stored(page))).ok
const failSaves = (page) => page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full') } })
const go = (page, name) => page.getByRole('link', { name }).click()

test('setup refuses impossible dates and numbers', async ({ page }) => {
  await open(page)
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('9'.repeat(400))
  await page.getByLabel('Tanggal mulai').fill('0026-12-23')
  await page.getByLabel('Tanggal lahir').fill('0018-01-05')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByText('Tanggal ini tidak benar. Periksa tahunnya.')).toHaveCount(2)
  await expect(page.getByText('Isi dosis dengan angka lebih dari 0')).toBeVisible()
  expect(await stored(page)).toBe(null)
})

test('profile and pause refuse impossible dates', async ({ page }) => {
  await open(page, complete())
  await go(page, 'Pengaturan')
  await page.getByRole('button', { name: 'Ubah profil' }).click()
  await page.getByLabel('Tanggal lahir').fill('0018-01-05')
  await page.getByLabel('Tanggal mulai').fill('0026-12-23')
  await page.getByRole('button', { name: 'Simpan profil' }).click()
  await expect(page.getByText('Tanggal ini tidak benar. Periksa tahunnya.')).toHaveCount(2)
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click()
  await page.getByRole('button', { name: 'Buang isian' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Tambah jeda' }).click()
  await page.getByLabel('Sampai tanggal').fill('20266-01-01')
  await page.getByRole('button', { name: 'Simpan jeda' }).click()
  await expect(page.getByText('Tanggal ini tidak benar. Periksa tahunnya.')).toBeVisible()
  expect(await readable(page)).toBe(true)
})

test('a form in one copy keeps what another copy saved', async ({ page, context }) => {
  await open(page, complete())
  const other = await context.newPage()
  await open(other, complete())
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  await other.evaluate(([key, text]) => localStorage.setItem(key, text),
    [KEY, JSON.stringify(saveMeasurement(given(complete(), '2026-12-23', { time: '18:00' }), { date: '2026-12-22', heightCm: 110, weightKg: null }, new Date(NOW)))])
  await page.bringToFront() // a tab in the background draws too slowly to be tapped
  await page.getByRole('radio', { name: 'Perut kiri' }).check()
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('18.00') // the other copy's injection is seen
  await page.getByRole('button', { name: 'Tetap simpan' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const data = await stored(page)
  expect(data.measurements).toHaveLength(1)
  expect(data.records).toHaveLength(3)
})

test('first setup never replaces data made in another copy', async ({ page, context }) => {
  await open(page)
  const other = await context.newPage()
  await open(other)
  await page.getByLabel('Nama anak').fill('Lain')
  await page.getByLabel('Dosis per hari').fill('0,5')
  await other.evaluate(([key, text]) => localStorage.setItem(key, text), [KEY, JSON.stringify(complete())])
  await page.waitForTimeout(100)
  if (await page.getByRole('button', { name: 'Mulai mencatat' }).isVisible()) await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByTestId('status')).toBeVisible()
  expect((await stored(page)).records).toMatchObject([{ forDate: '2026-12-22' }])
})

test('importing over unreadable data asks first', async ({ page }) => {
  await open(page, '{"rusak')
  const file = { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(complete())) }
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('alertdialog').getByRole('button', { name: 'Batal' }).click()
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe('{"rusak')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: 'Ganti semua data' }).click()
  await expect(page.getByTestId('status')).toBeVisible()
})

const newDose = (unit = 'mg') => setDose(sample('2026-12-22'), { from: '2026-12-23', dose: 1, unit, reason: '' })
const dose = (page) => page.getByLabel('Dosis', { exact: true })

test('the dose follows the chosen day until it is edited', async ({ page }) => {
  await open(page, newDose(), '2026-12-23T00:30:00+08:00')
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  await page.getByRole('radio', { name: 'Kemarin' }).check()
  await expect(dose(page)).toHaveValue('0,8')
  await page.getByRole('radio', { name: 'Hari ini' }).check()
  await expect(dose(page)).toHaveValue('1')
  await dose(page).fill('0,7')
  await page.getByRole('radio', { name: 'Kemarin' }).check()
  await expect(dose(page)).toHaveValue('0,7')
})

test('the day is also asked with no start date, and from the calendar', async ({ page }) => {
  await open(page, sample(null), '2026-12-23T00:30:00+08:00')
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  for (const name of ['Hari ini', 'Kemarin']) await expect(page.getByRole('radio', { name })).not.toBeChecked()
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await go(page, 'Riwayat')
  await page.getByRole('button', { name: /^Rabu, 23 Desember/ }).click()
  await expect(page.getByRole('radio', { name: 'Hari ini' })).not.toBeChecked()
})

test('a day before the first dose keeps the unit in use', async ({ page }) => {
  let data = sample('2026-12-10')
  data.settings.doses = [{ from: '2026-12-20', dose: 3, unit: 'IU', reason: '' }]
  await open(page, data)
  await go(page, 'Riwayat')
  await page.getByRole('button', { name: /^Selasa, 15 Desember/ }).click()
  await expect(page.getByLabel('Satuan')).toHaveValue('IU')
  await expect(dose(page)).toHaveValue('')
})

test('a dose never replaces another one silently', async ({ page }) => {
  await open(page, newDose())
  await go(page, 'Pengaturan')
  await page.getByRole('button', { name: 'Ubah dosis' }).click()
  await dose(page).fill('2')
  await page.getByRole('button', { name: 'Simpan dosis' }).click()
  await expect(page.getByText('Sudah ada dosis mulai tanggal ini.')).toBeVisible()
  expect((await stored(page)).settings.doses.map((d) => d.dose)).toEqual([0.8, 1])
})

test('protected storage is asked for again on each start', async ({ page }) => {
  await page.addInitScript(() => {
    window.asked = 0
    navigator.storage.persisted = async () => false
    navigator.storage.persist = async () => { window.asked += 1; return false }
  })
  await open(page, complete())
  await expect.poll(() => page.evaluate(() => window.asked)).toBe(1)
})

test('a failed delete and a failed undo say so', async ({ page }) => {
  await open(page, complete())
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  await page.getByRole('radio', { name: 'Perut kiri' }).check()
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await failSaves(page)
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(page.getByRole('status')).toContainText('Belum tersimpan.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await go(page, 'Riwayat')
  await page.getByRole('button', { name: /^Selasa, 22 Desember/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus catatan' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus catatan' }).click()
  await expect(page.getByRole('dialog', { name: 'Ubah suntikan' }).getByText('Belum tersimpan.')).toBeVisible()
})

test('a download whose date cannot be saved is still reported as downloaded', async ({ page }) => {
  await open(page, complete())
  await go(page, 'Pengaturan')
  await failSaves(page)
  await page.getByRole('button', { name: 'Unduh JSON' }).click()
  await expect(page.getByRole('status')).toContainText('JSON diunduh, tetapi')
})

test('closing a form left open overnight shows the new day at once', async ({ page }) => {
  await open(page, given(complete(), '2026-12-23'))
  await page.getByRole('button', { name: 'Catat suntikan lagi' }).click()
  await page.clock.setFixedTime(new Date('2026-12-24T07:00:00+08:00'))
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click()
  await expect(page.getByText('Kamis, 24 Desember 2026')).toBeVisible({ timeout: 1000 })
  await expect(page.getByTestId('status')).toContainText('Belum disuntik')
})

test('editing one of two injections does not ask about a second one', async ({ page }) => {
  await open(page, given(given(sample(), '2026-12-22'), '2026-12-22', { time: '21:00' }))
  await go(page, 'Riwayat')
  await page.getByRole('list', { name: 'Catatan bulan ini' }).getByRole('button').first().click()
  await page.getByRole('textbox', { name: 'Catatan' }).fill('baru')
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await expect(page.getByRole('status')).toContainText('Perubahan tersimpan')
})

test('a skipped day that was injected later shows only the injection', async ({ page }) => {
  const data = saveInjection(complete(), { forDate: '2026-12-22', status: 'skipped', note: 'tidak jadi' }, new Date(NOW))
  await open(page, data)
  await go(page, 'Riwayat')
  await expect(page.getByRole('list', { name: 'Catatan bulan ini' }).getByRole('listitem')).toHaveCount(1)
  await go(page, 'Ringkasan untuk dokter')
  await expect(page.getByTestId('report').getByText('tidak jadi')).toHaveCount(0)
})
