// Purpose: the usual injection time: shown, checked before saving, marked afterwards, and changed in Pengaturan.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { given, KEY, open, sample, stored } from './helpers.js'

const NIGHT = '2026-12-23T20:30:00+08:00'
const usual = () => given(sample('2026-12-22'), '2026-12-22', { time: '20:00' })
const ask = (page) => page.getByRole('alertdialog')
async function record(page, time, day = null) {
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  await page.getByLabel('Jam', { exact: true }).fill(time)
  if (day) await page.getByRole('radio', { name: day }).check()
  await page.getByRole('radio', { name: 'Paha kanan' }).check()
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
}

test('Hari ini and the form show the time and its hour either side', async ({ page }) => {
  await open(page, usual(), NIGHT)
  await expect(page.getByTestId('status')).toContainText('Jam suntik 20.00, boleh 19.00 sampai 21.00')
  await record(page, '20:30')
  await expect(ask(page)).toHaveCount(0)
  await expect.poll(async () => (await stored(page)).records.length).toBe(2)
  await expect(page.getByTestId('status')).not.toContainText('Di luar jam suntik')
})

test('a time outside asks first, can still be saved as it was, and is marked', async ({ page }) => {
  await open(page, usual(), '2026-12-23T22:30:00+08:00')
  await record(page, '22:15')
  await expect(ask(page)).toContainText('Di luar jam suntik')
  await expect(ask(page)).toContainText('19.00 sampai 21.00')
  await ask(page).getByRole('button', { name: 'Batal' }).click()
  expect((await stored(page)).records).toHaveLength(1)
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await ask(page).getByRole('button', { name: 'Tetap simpan' }).click()
  await expect.poll(async () => (await stored(page)).records.at(-1)?.time).toBe('22:15')
  await expect(page.getByTestId('status')).toContainText('Di luar jam suntik (19.00 sampai 21.00)')

  await page.getByRole('link', { name: 'Riwayat' }).click()
  const row = page.getByRole('button', { name: /Rabu, 23 Desember 2026/ })
  await expect(row).toContainText('Di luar jam suntik (19.00 sampai 21.00)')
  await expect(page.getByRole('button', { name: /Selasa, 22 Desember 2026/ })).not.toContainText('Di luar jam')
  await row.click() // a note can be added without being asked about the time again
  await expect(page.locator('dialog')).toHaveCount(1) // the sheet before it has left
  await page.getByLabel('Catatan', { exact: true }).fill('terlambat')
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await expect.poll(async () => (await stored(page)).records.at(-1).note).toBe('terlambat')

  await page.getByRole('link', { name: 'Ringkasan untuk dokter' }).click()
  const report = page.getByTestId('report')
  await expect(report.getByRole('group', { name: 'Di luar jam' })).toContainText('1')
  await expect(report.getByRole('row', { name: /22\.15 di luar jam/ })).toBeVisible()
  await expect(report.getByRole('row', { name: /22 Des 2026 20\.00 19\.00 sampai 21\.00/ })).toBeVisible()
})

test('the first injection sets the time, and asks when it is not at night', async ({ page }) => {
  await open(page, sample('2026-12-23'), NIGHT)
  await expect(page.getByTestId('status')).not.toContainText('Jam suntik')
  await record(page, '10:00')
  await expect(ask(page)).toContainText('Bukan malam hari')
  await ask(page).getByRole('button', { name: 'Batal' }).click()
  await page.getByLabel('Jam', { exact: true }).fill('20:00')
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await expect.poll(async () => (await stored(page)).records.length).toBe(1)
  await page.getByRole('link', { name: 'Pengaturan' }).click()
  const list = page.getByRole('list', { name: 'Riwayat jam suntik' })
  await expect(list).toContainText('20.00 mulai 23 Des 2026')
  await expect(list).toContainText('19.00 sampai 21.00, dari suntikan pertama')
})

test('just after midnight counts for the evening before when the window crosses midnight', async ({ page }) => {
  await open(page, given(sample('2026-12-21'), '2026-12-21', { time: '23:30' }), '2026-12-23T00:20:00+08:00')
  await record(page, '00:15', 'Kemarin')
  await expect.poll(async () => (await stored(page)).records.at(-1)).toMatchObject({ forDate: '2026-12-22', date: '2026-12-23', time: '00:15' })
  await expect(ask(page)).toHaveCount(0)
})

test('a new time from a date leaves earlier records unmarked, and can be corrected and deleted', async ({ page }) => {
  await open(page, usual(), NIGHT)
  await page.getByRole('link', { name: 'Pengaturan' }).click()
  await page.getByRole('button', { name: 'Ubah jam suntik' }).click()
  await page.getByLabel('Mulai tanggal').fill('2026-12-23')
  await page.getByLabel('Jam suntik', { exact: true }).fill('12:00')
  await page.getByRole('button', { name: 'Simpan jam' }).click()
  await expect(ask(page)).toContainText('Bukan malam hari')
  await ask(page).getByRole('button', { name: 'Batal' }).click()
  await page.getByLabel('Jam suntik', { exact: true }).fill('22:00')
  await page.getByRole('button', { name: 'Simpan jam' }).click()
  await expect.poll(async () => (await stored(page)).settings.times).toEqual([{ from: '2026-12-23', time: '22:00', reason: '' }])
  await page.getByRole('link', { name: 'Riwayat' }).click()
  await expect(page.getByRole('main')).not.toContainText('Di luar jam')
  await page.getByRole('link', { name: 'Hari ini' }).click()
  await expect(page.getByTestId('status')).toContainText('Jam suntik 22.00, boleh 21.00 sampai 23.00')
  await page.getByRole('link', { name: 'Pengaturan' }).click()
  await page.getByRole('button', { name: /22\.00 mulai/ }).click()
  await page.getByRole('button', { name: 'Hapus jam' }).click()
  await ask(page).getByRole('button', { name: 'Hapus jam' }).click()
  await expect.poll(async () => (await stored(page)).settings.times).toEqual([])
  await expect(page.getByRole('list', { name: 'Riwayat jam suntik' })).toContainText('20.00 mulai 22 Des 2026')
})

test('records from before this change open untouched and give the time at once', async ({ page }) => {
  const old = usual()
  delete old.settings.times
  const text = JSON.stringify(old)
  await open(page, text, NIGHT)
  await expect(page.getByTestId('status')).toContainText('Jam suntik 20.00')
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(text)
  await record(page, '20:30')
  await expect.poll(async () => (await stored(page)).records.length).toBe(2)
  expect((await stored(page)).records[0]).toEqual(old.records[0])
  expect((await stored(page)).settings).toEqual({ ...old.settings, times: [] })
})
