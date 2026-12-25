// Purpose: the install guide: the right phone first, a real button where the browser offers it, and out of the way when not needed.
// Run: npm run e2e
import { devices, expect, test } from '@playwright/test'
import { open, stored } from './helpers.js'

const card = (page) => page.getByRole('region', { name: 'Pasang di HP' })
const sheet = (page) => page.getByRole('dialog', { name: 'Pasang di HP' })
const offer = (page) => page.evaluate(() => {
  const event = new Event('beforeinstallprompt', { cancelable: true })
  event.prompt = async () => { window.prompted = (window.prompted ?? 0) + 1 }
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  window.dispatchEvent(event)
})

test('first visit on Android shows the Android steps first', async ({ page }) => {
  await open(page)
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByRole('button', { name: 'Pasang', exact: true })).toBeHidden()
  await card(page).getByRole('button', { name: 'Cara memasang' }).click()
  await expect(sheet(page).getByText('Instal dan buat pintasan')).toBeVisible()
  await expect(sheet(page).getByText('Tambah ke Layar Utama')).toBeHidden()
  await expect(sheet(page).locator('summary').first()).toHaveText('Android')
  await sheet(page).getByText('iPhone', { exact: true }).click()
  await expect(sheet(page).getByText('Tambah ke Layar Utama')).toBeVisible()
  await sheet(page).getByRole('button', { name: 'Tutup' }).click()
  await expect(sheet(page)).toHaveCount(0)
})

test.describe('on an iPhone', () => {
  test.use({ userAgent: devices['iPhone 15'].userAgent })
  test('the iPhone steps come first and say to install before entering data', async ({ page }) => {
    await open(page)
    await expect(card(page)).toContainText('Pasang dulu sebelum mengisi data.')
    await card(page).getByRole('button', { name: 'Cara memasang' }).click()
    await expect(sheet(page).locator('summary').first()).toHaveText('iPhone')
    await expect(sheet(page).getByText('Tambah ke Layar Utama')).toBeVisible()
    await expect(sheet(page).getByText('Instal dan buat pintasan')).toBeHidden()
  })
})

test('the Pasang button appears when Chrome offers it, and typed values stay', async ({ page }) => {
  await open(page)
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await offer(page)
  await card(page).getByRole('button', { name: 'Pasang', exact: true }).click()
  expect(await page.evaluate(() => window.prompted)).toBe(1)
  await expect(card(page).getByRole('button', { name: 'Pasang', exact: true })).toBeHidden() // an offer works once
  await expect(page.getByLabel('Nama anak')).toHaveValue('Anak Contoh')
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(card(page)).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Aplikasi terpasang')
  await expect(page.getByLabel('Nama anak')).toHaveValue('Anak Contoh')
})

test('Nanti hides it for good, and Pengaturan still has it', async ({ page }) => {
  await open(page)
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('0,8')
  await card(page).getByRole('button', { name: 'Nanti' }).click()
  await expect(card(page)).toHaveCount(0)
  await expect(page.getByLabel('Nama anak')).toHaveValue('Anak Contoh')
  await page.reload()
  await expect(page.getByLabel('Nama anak')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
  await page.getByLabel('Nama anak').fill('Anak Contoh')
  await page.getByLabel('Dosis per hari').fill('0,8')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await page.getByRole('link', { name: 'Pengaturan' }).click()
  await card(page).getByRole('button', { name: 'Cara memasang' }).click()
  await expect(sheet(page)).toBeVisible()
  expect(JSON.stringify(await stored(page))).not.toContain('pasang')
})

test('inside the installed app there is no guide', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    window.matchMedia = (q) => (q.includes('display-mode') ? { matches: true, addEventListener() {} } : real(q))
  })
  await open(page)
  await expect(page.getByLabel('Nama anak')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

for (const colorScheme of ['light', 'dark']) {
  test(`the guide card has its own color in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    const fill = (selector) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(await fill('.install')).toBe(colorScheme === 'light' ? 'rgb(157, 190, 184)' : 'rgb(60, 94, 107)')
    expect(await fill('form .card')).toBe(colorScheme === 'light' ? 'rgb(230, 236, 234)' : 'rgb(34, 48, 54)')
  })
}
