// Purpose: erasing everything on this phone: only on purpose, completely, and in every open copy.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { given, open, sample, stored } from './helpers.js'

const complete = () => given(sample(), '2026-12-22')
const ask = (page) => page.getByRole('alertdialog')
async function start(page) {
  await page.getByRole('link', { name: 'Pengaturan' }).click()
  await page.getByRole('button', { name: 'Hapus semua data' }).click()
}

test('nothing is erased without typing HAPUS', async ({ page }) => {
  await open(page, complete())
  await start(page)
  await expect(ask(page)).toContainText('1 catatan suntikan, 0 pengukuran.')
  await expect(ask(page).getByRole('button', { name: 'Batal' })).toBeFocused()
  await ask(page).getByRole('button', { name: 'Hapus semua data' }).click()
  await expect(page.getByText('Ketik HAPUS untuk melanjutkan.')).toBeVisible()
  await ask(page).getByLabel('Ketik HAPUS').fill('hapu')
  await ask(page).getByRole('button', { name: 'Hapus semua data' }).click()
  await expect(ask(page)).toBeVisible()
  await ask(page).getByRole('button', { name: 'Batal' }).click()
  await expect(ask(page)).toHaveCount(0)
  expect((await stored(page)).records).toHaveLength(1)
})

test('a backup can be downloaded first, then everything goes and setup starts again', async ({ page }) => {
  await open(page, complete())
  await start(page)
  const wait = page.waitForEvent('download')
  await ask(page).getByRole('button', { name: 'Unduh JSON' }).click()
  expect((await wait).suggestedFilename()).toBe('catatan-suntik-2026-12-23.json')
  await expect(ask(page).getByText('JSON diunduh')).toBeVisible()
  await ask(page).getByLabel('Ketik HAPUS').fill(' hapus ')
  await ask(page).getByRole('button', { name: 'Hapus semua data' }).click()
  await expect(page.getByRole('status')).toContainText('Semua data dihapus')
  await expect(page.getByLabel('Nama anak')).toHaveValue('')
  expect(await stored(page)).toBe(null)
  await page.reload()
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('1')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByRole('heading', { name: 'Hari ini' })).toBeVisible()
  expect((await stored(page)).records).toEqual([])
})

test('another open copy does not bring the erased records back', async ({ page, context }) => {
  await open(page, complete())
  const other = await context.newPage()
  await open(other, complete())
  await start(other)
  await ask(other).getByLabel('Ketik HAPUS').fill('HAPUS')
  await ask(other).getByRole('button', { name: 'Hapus semua data' }).click()
  await expect(other.getByLabel('Nama anak')).toBeVisible()
  await page.bringToFront()
  await expect(page.getByLabel('Nama anak')).toBeVisible()
  expect(await stored(page)).toBe(null)
})
