// Purpose: height and weight on the Pertumbuhan screen.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { saveMeasurement } from '../../js/model.js'
import { NOW, open, sample, stored } from './helpers.js'

const add = (data, date, heightCm, weightKg) => saveMeasurement(data, { date, heightCm, weightKg, note: '' }, new Date(NOW))
const two = () => add(add(sample(), '2026-06-01', 110, 18), '2026-12-01', 114.5, null)
const openGrowth = async (page, data) => {
  await open(page, data)
  await page.getByRole('link', { name: 'Pertumbuhan' }).click()
}
const item = (page, name) => page.getByRole('listitem').filter({ hasText: name })

test('the first measurement is Awal and the change is shown', async ({ page }) => {
  await openGrowth(page, two())
  await expect(item(page, '1 Juni 2026')).toContainText('Awal')
  await expect(item(page, '1 Desember 2026')).not.toContainText('Awal')
  await expect(page.getByTestId('change')).toContainText('+4,5 cm')
  await expect(page.getByTestId('change')).not.toContainText('kg')
})

test('an earlier measurement becomes the new Awal', async ({ page }) => {
  await openGrowth(page, two())
  await page.getByRole('button', { name: 'Tambah pengukuran' }).click()
  await page.getByLabel('Tanggal').fill('2026-05-01')
  await page.getByLabel('Tinggi (cm)').fill('109,5')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(item(page, '1 Mei 2026')).toContainText('Awal')
  await expect(item(page, '1 Juni 2026')).not.toContainText('Awal')
  await expect(page.getByTestId('change')).toContainText('+5 cm')
})

test('an empty measurement is refused', async ({ page }) => {
  await openGrowth(page, sample())
  await expect(page.getByText('Belum ada pengukuran.')).toBeVisible()
  await page.getByRole('button', { name: 'Tambah pengukuran' }).click()
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(page.getByText('Isi tinggi, berat, atau keduanya.')).toBeVisible()
  expect((await stored(page)).measurements).toHaveLength(0)
})

test('a measurement can be edited and deleted', async ({ page }) => {
  await openGrowth(page, two())
  await item(page, '1 Juni 2026').getByRole('button').click()
  await page.getByLabel('Berat (kg)').fill('18,4')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(item(page, '1 Juni 2026')).toContainText('18,4 kg')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await item(page, '1 Juni 2026').getByRole('button').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus pengukuran' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus pengukuran' }).click()
  await expect(item(page, '1 Juni 2026')).toHaveCount(0)
  await expect(item(page, '1 Desember 2026')).toContainText('Awal')
})
