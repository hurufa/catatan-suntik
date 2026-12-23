// Purpose: recording, skipping, the after-midnight question and the popups on Hari ini.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { setPause } from '../../js/model.js'
import { given, open, sample, stored } from './helpers.js'

const complete = (startDate) => given(sample(startDate), '2026-12-22') // yesterday is recorded
const record = (page) => page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
const site = (page, name) => page.getByRole('radio', { name }).check()
const saveForm = (page) => page.getByRole('button', { name: 'Simpan suntikan' }).click()
const status = (page) => page.getByTestId('status')

test('recording takes one tap on a site', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await site(page, 'Paha kanan')
  await saveForm(page)
  await expect(status(page)).toContainText('Sudah disuntik')
  await expect(status(page)).toContainText('19.30, 0,8 mg, paha kanan')
  await expect(page.getByRole('status')).toContainText('Suntikan tercatat')
  expect((await stored(page)).records.at(-1)).toMatchObject({
    forDate: '2026-12-23', date: '2026-12-23', time: '19:30', dose: 0.8, unit: 'mg', site: 'thigh-right', problems: [],
  })
})

test('undo in the toast removes the new record', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await site(page, 'Paha kanan')
  await saveForm(page)
  await page.getByRole('button', { name: 'Urungkan' }).click()
  await expect(status(page)).toContainText('Belum disuntik')
  expect((await stored(page)).records).toHaveLength(1)
})

test('the toast leaves after 8 seconds', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await site(page, 'Paha kanan')
  await saveForm(page)
  await page.clock.runFor(7000)
  await expect(page.getByRole('button', { name: 'Urungkan' })).toBeVisible()
  await page.clock.runFor(2000)
  await expect(page.getByRole('button', { name: 'Urungkan' })).toHaveCount(0)
})

test('the save button stays in view in the long form', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await expect(page.getByRole('button', { name: 'Simpan suntikan' })).toBeInViewport({ ratio: 1 })
})

test('a missing site is pointed out and nothing is saved', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await saveForm(page)
  await expect(page.getByText('Pilih lokasi suntikan.')).toBeVisible()
  expect((await stored(page)).records).toHaveLength(1)
})

test('a second injection for the same day asks first', async ({ page }) => {
  await open(page, given(complete(), '2026-12-23', { time: '18:00' }))
  await page.getByRole('button', { name: 'Catat suntikan lagi' }).click()
  await site(page, 'Paha kanan')
  await saveForm(page)
  const ask = page.getByRole('alertdialog')
  await expect(ask).toContainText('18.00, 0,8 mg, paha kiri')
  await expect(ask.getByRole('button', { name: 'Batal' })).toBeFocused()
  await ask.getByRole('button', { name: 'Batal' }).click()
  await expect(ask).toHaveCount(0)
  expect((await stored(page)).records).toHaveLength(2)
  await saveForm(page)
  await ask.getByRole('button', { name: 'Tetap simpan' }).click()
  await expect(ask).toHaveCount(0)
  await expect.poll(async () => (await stored(page)).records.length).toBe(3)
})

test('skipping a day keeps the reason', async ({ page }) => {
  await open(page, complete())
  await page.getByRole('button', { name: 'Lewati hari ini' }).click()
  await page.getByLabel('Alasan').fill('demam')
  await page.getByRole('button', { name: 'Simpan' }).click()
  await expect(status(page)).toContainText('Dilewati')
  await expect(status(page)).toContainText('demam')
})

test('each site shows when it was last used', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await expect(page.getByRole('radio', { name: 'Paha kiri' })).toHaveAccessibleDescription('Terakhir 22 Des 2026')
  await expect(page.getByRole('radio', { name: 'Perut kiri' })).toHaveAccessibleDescription('Belum pernah')
})

test('after midnight the day must be chosen', async ({ page }) => {
  await open(page, sample('2026-12-22'), '2026-12-23T00:30:00+08:00')
  await record(page)
  await site(page, 'Paha kiri')
  await saveForm(page)
  await expect(page.getByText('Pilih suntikan ini untuk hari apa.')).toBeVisible()
  expect((await stored(page)).records).toHaveLength(0)
  await page.getByRole('radio', { name: 'Kemarin' }).check()
  await saveForm(page)
  await expect(status(page)).toContainText('Belum disuntik')
  expect((await stored(page)).records[0]).toMatchObject({ forDate: '2026-12-22', date: '2026-12-23', time: '00:30' })
})

test('changing the time to after midnight also asks for the day', async ({ page }) => {
  await open(page, sample('2026-12-22'))
  await record(page)
  await site(page, 'Paha kiri')
  await page.getByLabel('Jam').fill('00:30')
  await saveForm(page)
  await expect(page.getByText('Pilih suntikan ini untuk hari apa.')).toBeVisible()
})

test('yesterday without a record can be filled in', async ({ page }) => {
  await open(page, sample('2026-12-22'))
  await expect(page.getByText('Selasa, 22 Desember belum dicatat.')).toBeVisible()
  await page.getByRole('button', { name: 'Catat kemarin' }).click()
  await page.getByLabel('Jam').fill('20:00')
  await page.getByRole('radio', { name: 'Tidak ingat' }).check()
  await saveForm(page)
  await expect(page.getByText('belum dicatat.')).toHaveCount(0)
  await expect(status(page)).toContainText('Belum disuntik')
  expect((await stored(page)).records[0]).toMatchObject({ forDate: '2026-12-22', date: '2026-12-22', time: '20:00', site: 'unknown' })
})

test('a problem is saved and the day still counts as done', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await site(page, 'Paha kiri')
  await page.getByRole('checkbox', { name: 'Bocor' }).check()
  await saveForm(page)
  await expect(status(page)).toContainText('Sudah disuntik')
  await expect(status(page)).toContainText('Bocor')
  expect((await stored(page)).records.at(-1).problems).toEqual(['leak'])
})

test('a paused day says so, allows recording, and the pause can end', async ({ page }) => {
  await open(page, setPause(complete(), { from: '2026-12-20', to: null, reason: 'operasi' }))
  await expect(status(page)).toContainText('Dijeda')
  await expect(status(page)).toContainText('operasi')
  await expect(page.getByRole('button', { name: 'Catat suntikan', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Akhiri jeda' }).click()
  await expect(status(page)).toContainText('Belum disuntik')
  expect((await stored(page)).settings.pauses).toEqual([{ from: '2026-12-20', to: '2026-12-22', reason: 'operasi' }])
})

test('ending a pause that began today removes it', async ({ page }) => {
  await open(page, setPause(complete(), { from: '2026-12-23', to: null, reason: '' }))
  await page.getByRole('button', { name: 'Akhiri jeda' }).click()
  await expect(status(page)).toContainText('Belum disuntik')
  expect((await stored(page)).settings.pauses).toEqual([])
})

test('a failed save keeps the form open', async ({ page }) => {
  await open(page, complete())
  await record(page)
  await site(page, 'Paha kiri')
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full') } })
  await saveForm(page)
  await expect(page.getByText('Belum tersimpan.')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Paha kiri' })).toBeChecked()
})

test('closing a changed form asks first, an unchanged one closes', async ({ page }) => {
  await open(page, complete())
  await record(page)
  const sheet = page.getByRole('dialog', { name: 'Catat suntikan' })
  await page.mouse.click(10, 10)
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Batal' }).click()
  await expect(sheet).toHaveCount(0)
  await record(page)
  await site(page, 'Paha kiri')
  await page.keyboard.press('Escape')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Lanjut mengisi' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Batal' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Buang isian' }).click()
  await expect(sheet).toHaveCount(0)
  expect((await stored(page)).records).toHaveLength(1)
})

test('coming back after midnight shows the new day', async ({ page }) => {
  await open(page, given(complete(), '2026-12-23'))
  await expect(status(page)).toContainText('Sudah disuntik')
  await page.clock.setFixedTime(new Date('2026-12-24T07:00:00+08:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Kamis, 24 Desember 2026')).toBeVisible()
  await expect(status(page)).toContainText('Belum disuntik')
})

test('with reduced motion the sheet fades without sliding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, complete())
  await record(page)
  const property = await page.getByRole('dialog').evaluate((el) => getComputedStyle(el).transitionProperty)
  expect(property).toContain('opacity')
  expect(property).not.toContain('transform')
})
