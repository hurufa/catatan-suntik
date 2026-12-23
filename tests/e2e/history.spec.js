// Purpose: the Riwayat calendar, editing, deleting and the doctor's summary.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { saveInjection, saveMeasurement, setDose, setPause } from '../../js/model.js'
import { given, NOW, open, sample, stored } from './helpers.js'

// 17 given, 18 given with a leak, 19 skipped, 20 paused, 21 missing, 22 given
function week() {
  let data = given(sample('2026-12-17'), '2026-12-17')
  data = given(data, '2026-12-18', { problems: ['leak'], note: 'pena <b>macet</b>' })
  data = saveInjection(data, { forDate: '2026-12-19', status: 'skipped', note: 'demam' }, new Date(NOW))
  data = setPause(data, { from: '2026-12-20', to: '2026-12-20', reason: '' })
  return given(data, '2026-12-22')
}
const openHistory = async (page, data = week()) => {
  await open(page, data)
  await page.getByRole('link', { name: 'Riwayat' }).click()
}
const day = (page, name) => page.getByRole('button', { name })

test('the calendar names and marks every kind of day', async ({ page }) => {
  await openHistory(page)
  await expect(page.getByRole('heading', { name: 'Desember 2026' })).toBeVisible()
  const kinds = {
    'Kamis, 17 Desember, sudah disuntik': 'given', 'Jumat, 18 Desember, disuntik, ada masalah': 'problem',
    'Sabtu, 19 Desember, dilewati': 'skipped', 'Minggu, 20 Desember, dijeda': 'paused',
    'Senin, 21 Desember, belum dicatat': 'missing', 'Rabu, 23 Desember, belum disuntik': 'due',
  }
  const drawings = new Set()
  for (const [name, kind] of Object.entries(kinds)) {
    await expect(day(page, name)).toHaveClass(new RegExp(`\\b${kind}\\b`))
    drawings.add(await day(page, name).locator('path').getAttribute('d'))
  }
  expect(drawings.size).toBe(6)
  await expect(day(page, 'Kamis, 24 Desember')).toBeDisabled()
})

test('other months can be opened', async ({ page }) => {
  await openHistory(page)
  await page.getByRole('button', { name: 'Bulan sebelumnya' }).click()
  await expect(page.getByRole('heading', { name: 'November 2026' })).toBeVisible()
  await expect(page.getByText('Belum ada catatan di bulan ini.')).toBeVisible()
})

test('a missing day opens the form for that day', async ({ page }) => {
  await openHistory(page)
  await day(page, 'Senin, 21 Desember, belum dicatat').click()
  await expect(page.getByLabel('Tanggal')).toHaveValue('2026-12-21')
  await page.getByLabel('Jam').fill('19:45')
  await page.getByRole('radio', { name: 'Perut kiri' }).check()
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await expect(day(page, 'Senin, 21 Desember, sudah disuntik')).toBeVisible()
})

test('a record can be edited and deleted', async ({ page }) => {
  await openHistory(page)
  await day(page, 'Kamis, 17 Desember, sudah disuntik').click()
  await page.getByLabel('Dosis', { exact: true }).fill('0,9')
  await page.getByRole('button', { name: 'Simpan suntikan' }).click()
  await expect(page.getByRole('list', { name: 'Catatan bulan ini' })).toContainText('0,9 mg')
  expect((await stored(page)).records).toHaveLength(4)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await day(page, 'Kamis, 17 Desember, sudah disuntik').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus catatan' }).click()
  const ask = page.getByRole('alertdialog')
  await ask.getByRole('button', { name: 'Batal' }).click()
  await expect(ask).toHaveCount(0)
  expect((await stored(page)).records).toHaveLength(4)
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus catatan' }).click()
  await ask.getByRole('button', { name: 'Hapus catatan' }).click()
  await expect(day(page, 'Kamis, 17 Desember, belum dicatat')).toBeVisible()
  expect((await stored(page)).records).toHaveLength(3)
})

test('a day with two injections lets you choose one', async ({ page }) => {
  await openHistory(page, given(week(), '2026-12-22', { time: '21:00', site: 'arm-left' }))
  await day(page, 'Selasa, 22 Desember, sudah disuntik').click()
  await page.getByRole('dialog').getByRole('button', { name: /21\.00/ }).click()
  await expect(page.getByLabel('Jam')).toHaveValue('21:00')
})

test('notes appear exactly as typed', async ({ page }) => {
  await openHistory(page)
  await expect(page.getByText('pena <b>macet</b>')).toBeVisible()
})

test('the summary shows counts, dose changes, problems and measurements', async ({ page }) => {
  let data = setDose(week(), { from: '2026-12-22', dose: 1, unit: 'mg', reason: 'kontrol' })
  data.settings.birthDate = '2019-12-24'
  data = saveMeasurement(data, { date: '2026-12-17', heightCm: 110, weightKg: 18.2, note: '' }, new Date(NOW))
  await openHistory(page, data)
  await page.getByRole('link', { name: 'Ringkasan untuk dokter' }).click()
  await expect(page.getByLabel('Dari')).toHaveValue('2026-09-23')
  await expect(page.getByLabel('Sampai')).toHaveValue('2026-12-23')
  const report = page.getByTestId('report')
  await expect(report).toContainText('Anak Contoh')
  for (const [label, count] of [['Disuntik', 3], ['Dilewati', 1], ['Dijeda', 1], ['Belum dicatat', 1], ['Ada masalah', 1]]) {
    await expect(report.getByRole('group', { name: label })).toContainText(String(count))
  }
  await expect(report.getByRole('row', { name: /22 Des 2026 1 mg kontrol/ })).toBeVisible()
  await expect(report.getByRole('row', { name: /18 Des 2026 19\.00 0,8 mg paha kiri Bocor/ })).toBeVisible()
  await expect(report.getByRole('row', { name: /17 Des 2026 6 th 11 bln 110 18,2/ })).toBeVisible()
  await page.getByLabel('Dari').fill('2026-12-22')
  await expect(report.getByRole('group', { name: 'Disuntik' })).toContainText('1')
  await page.getByLabel('Sampai').fill('2026-12-01')
  await expect(page.getByText('Tanggal akhir harus setelah tanggal awal.')).toBeVisible()
})

test('printing shows only the report', async ({ page }) => {
  await openHistory(page)
  await page.getByRole('link', { name: 'Ringkasan untuk dokter' }).click()
  await page.evaluate(() => { window.print = () => { window.printed = true } })
  await page.getByRole('button', { name: 'Cetak atau simpan PDF' }).click()
  expect(await page.evaluate(() => window.printed)).toBe(true)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByTestId('report')).toBeVisible()
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(page.getByLabel('Dari')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Cetak atau simpan PDF' })).toBeHidden()
})
