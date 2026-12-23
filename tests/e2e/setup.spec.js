// Purpose: first open, reload and unreadable data.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { KEY, open, stored } from './helpers.js'

test('first setup saves and survives a reload', async ({ page }) => {
  await open(page)
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('0,8')
  await page.getByLabel('Tinggi (cm)').fill('110,5')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByRole('heading', { name: 'Hari ini' })).toBeVisible()
  await expect(page.getByText('Belum disuntik')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Belum disuntik')).toBeVisible()
  const data = await stored(page)
  expect(data.settings.childName).toBe('Anak Contoh')
  expect(data.settings.startDate).toBe(null)
  expect(data.settings.doses).toEqual([{ from: '2026-12-23', dose: 0.8, unit: 'mg', reason: '' }])
  expect(data.measurements).toMatchObject([{ date: '2026-12-23', heightCm: 110.5, weightKg: null }])
})

test('setup points at missing or wrong values', async ({ page }) => {
  await open(page)
  await page.getByLabel('Dosis per hari').fill('nol')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByText('Isi nama anak.')).toBeVisible()
  await expect(page.getByText('Isi dosis dengan angka lebih dari 0')).toBeVisible()
  await expect(page.getByLabel('Nama anak')).toBeFocused()
  expect(await stored(page)).toBe(null)
})

test('a future start date is shown', async ({ page }) => {
  await open(page)
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('0.8')
  await page.getByLabel('Tanggal mulai').fill('2027-01-04')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByText('Mulai Senin, 4 Januari 2027')).toBeVisible()
})

test('unreadable data is offered as a download and left alone', async ({ page }) => {
  await open(page, '{"rusak')
  await expect(page.getByRole('heading', { name: 'Data tidak bisa dibaca' })).toBeVisible()
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh data mentah' }).click()
  expect(await readFile(await (await wait).path(), 'utf8')).toBe('{"rusak')
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe('{"rusak')
})
