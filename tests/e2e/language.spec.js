// Purpose: the ID/EN button: on every page, remembered, complete, and separate from the records.
// Run: npm run e2e
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { saveInjection, saveMeasurement, setPause } from '../../js/model.js'
import { given, KEY, NOW, open, sample, stored } from './helpers.js'

const TABS = ['hari-ini', 'riwayat', 'ringkasan', 'pertumbuhan', 'pengaturan']
const button = (page) => page.locator('#language')
const go = (page, tab) => page.evaluate((hash) => { location.hash = hash }, tab)

// Common words from every Indonesian text in the app. "Catatan Suntik" and "Suntik" are the app's name.
const INDONESIAN = /\b(yang|dan|atau|di|ke|dari|untuk|ini|itu|tidak|belum|sudah|akan|bisa|lalu|jika|isi|isian|pilih|ketik|ketuk|hari|kemarin|bulan|tanggal|jam|mulai|sampai|sejak|terakhir|dosis|satuan|lokasi|masalah|suntikan|disuntik|dilewati|dijeda|dicatat|catat|catatan|jeda|alasan|simpan|ubah|hapus|tambah|batal|tutup|nanti|unduh|impor|pasang|nama|anak|lahir|tinggi|berat|umur|awal|perubahan|pengukuran|riwayat|ringkasan|pertumbuhan|pengaturan|profil|cetak|kembali|senin|selasa|rabu|kamis|jumat|sabtu|minggu|desember|bocor|memar|keluhan|kiri|kanan|paha|perut|bokong|lengan|sen|sel|rab|kam|jum|sab|min|th|bln|ganti|semua)\b/i
async function noIndonesian(page, where) {
  const texts = await page.evaluate(() => {
    const out = [document.body.innerText]
    for (const el of document.querySelectorAll('[aria-label]')) if (el.id !== 'language') out.push(el.getAttribute('aria-label'))
    return out.join('\n').replace(/catatan[ -]suntik|anak contoh/gi, '').split('\n')
  })
  expect(texts.filter((text) => INDONESIAN.test(text)), where).toEqual([])
}

const full = () => {
  const now = new Date(NOW)
  let d = given(sample('2026-12-10'), '2026-12-18', { problems: ['leak', 'incomplete', 'bruise', 'other'] })
  d = given(d, '2026-12-19', { site: 'unknown' })
  d = saveInjection(d, { forDate: '2026-12-20', status: 'skipped', note: '' }, now)
  d = setPause(d, { from: '2026-12-15', to: '2026-12-16', reason: '' })
  d.settings.birthDate = '2020-03-05'
  return saveMeasurement(d, { date: '2026-12-01', heightCm: 110.5, weightKg: 18.2 }, now)
}

test.describe('on a phone set to English', () => {
  test.use({ locale: 'en-US' })
  test('starts in English, with English dates and numbers', async ({ page }) => {
    await open(page, given(sample(), '2026-12-23'))
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
    await expect(page.getByTestId('status')).toContainText('19:00, 0.8 mg, left thigh')
    await expect(page.locator('.lead')).toContainText('23 December 2026')
  })

  test('no Indonesian text is left on any screen, form or popup', async ({ page }) => {
    test.slow()
    await open(page, full())
    for (const tab of TABS) {
      await go(page, tab)
      await noIndonesian(page, tab)
    }
    const visit = async (tab, name, submit = null) => {
      await go(page, tab)
      await page.getByRole('main').getByRole('button', { name }).first().click()
      if (submit) await page.getByRole('dialog').last().getByRole('button', { name: submit }).click()
      await noIndonesian(page, `${tab}: ${name}`)
      await page.reload()
    }
    await visit('hari-ini', 'Record injection', 'Save injection')
    await page.getByRole('main').getByRole('button', { name: 'Record injection' }).first().click()
    await page.getByLabel('Time', { exact: true }).fill('10:00')
    await page.getByRole('radio', { name: 'Right thigh' }).check()
    await page.getByRole('button', { name: 'Save injection' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Outside the injection time')
    await noIndonesian(page, 'outside the time')
    await page.reload()
    await visit('hari-ini', 'Skip today')
    await visit('hari-ini', 'Skip yesterday')
    await visit('riwayat', /18 December/, 'Delete record')
    await visit('riwayat', /20 December/, 'Delete record')
    await visit('pertumbuhan', 'Add measurement', 'Save')
    await visit('pertumbuhan', /1 December/, 'Delete measurement')
    await visit('pengaturan', 'Change dose', 'Save dose')
    await visit('pengaturan', /0.8 mg from/)
    await visit('pengaturan', 'Change injection time', 'Save time')
    await visit('pengaturan', 'Add pause')
    await visit('pengaturan', /15 Dec/, 'Delete pause')
    await visit('pengaturan', 'Edit profile')
    await visit('pengaturan', 'How to install')
  })

  test('first setup, its errors and unreadable data are in English', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'Start recording' }).click()
    await noIndonesian(page, 'setup')
    await page.getByLabel('Import JSON').setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from('{') })
    await expect(page.getByRole('alert').filter({ hasText: 'not a complete JSON' })).toBeVisible()
    await page.evaluate((key) => localStorage.setItem(key, 'broken'), KEY)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Data cannot be read' })).toBeVisible()
    await noIndonesian(page, 'unreadable data')
  })

  test('erasing asks for the English word and keeps the language', async ({ page }) => {
    await open(page, full())
    await button(page).click()
    await button(page).click()
    await go(page, 'pengaturan')
    await page.getByRole('button', { name: 'Erase all data' }).click()
    const ask = page.getByRole('alertdialog')
    await noIndonesian(page, 'erase')
    await ask.getByLabel('Type ERASE').fill('erase')
    await ask.getByRole('button', { name: 'Erase all data' }).click()
    await expect(page.getByLabel('Child’s name')).toBeVisible()
    expect(await stored(page)).toBeNull()
  })
})

test('the button changes the language in place, and the choice stays', async ({ page }) => {
  await open(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('0,8')
  await page.getByLabel('Satuan').selectOption('IU')
  await page.getByRole('button', { name: 'ganti ke bahasa Inggris' }).click()
  await expect(page.getByLabel('Child’s name')).toHaveValue('Anak Contoh')
  await expect(page.getByLabel('Dose per day')).toHaveValue('0,8')
  await expect(page.getByLabel('Unit')).toHaveValue('IU')
  await expect(button(page)).toBeFocused()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Start recording' })).toBeVisible()
  await page.getByRole('button', { name: 'switch to Indonesian' }).click()
  await expect(page.getByRole('button', { name: 'Mulai mencatat' })).toBeVisible()
})

test('changing the language leaves the records alone, and both languages save the same', async ({ page }) => {
  const text = JSON.stringify(full())
  await open(page, text)
  await button(page).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(text)
  await page.getByRole('button', { name: 'Record injection' }).first().click()
  await page.getByLabel('Dose', { exact: true }).fill('0.9')
  await page.getByRole('radio', { name: 'Right thigh' }).check()
  await page.getByRole('button', { name: 'Save injection' }).click()
  await expect.poll(async () => (await stored(page)).records.at(-1)).toMatchObject({ dose: 0.9, unit: 'mg', site: 'thigh-right', forDate: '2026-12-23' })
  await button(page).click()
  await expect(page.getByTestId('status')).toContainText('0,9 mg, paha kanan')
})

test('another open copy follows the choice', async ({ page, context }) => {
  await open(page, full())
  const other = await context.newPage()
  await other.goto('./')
  await button(other).click()
  await page.bringToFront()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

for (const colorScheme of ['light', 'dark']) {
  test(`English fits and passes on a narrow phone in ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.emulateMedia({ colorScheme })
    await open(page, full())
    await button(page).click()
    for (const tab of TABS) {
      await go(page, tab)
      await expect(button(page)).toBeInViewport()
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      expect(violations.map((v) => v.id), tab).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
  })
}
