// Purpose: the light and dark button: on every page, remembered, and separate from the records.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { given, KEY, open, sample } from './helpers.js'

const toggle = (page) => page.getByRole('button', { name: 'Mode gelap' })
const ground = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const LIGHT = 'rgb(240, 237, 232)'
const DARK = 'rgb(17, 17, 16)'

test('the phone setting is followed until the button is tapped, then the choice stays', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page)
  expect(await ground(page)).toBe(LIGHT)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => ground(page)).toBe(DARK)
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await toggle(page).click()
  expect(await ground(page)).toBe(LIGHT)
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#f0ede8')
  await page.reload()
  expect(await ground(page)).toBe(LIGHT)
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
})

test('choosing the same as the phone follows the phone again', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page)
  await toggle(page).click()
  expect(await ground(page)).toBe(DARK)
  await toggle(page).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => ground(page)).toBe(DARK)
})

test('the button is on every page, never over the title, and leaves the records alone', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const text = JSON.stringify(given(sample(), '2026-12-22'))
  await open(page, text)
  await toggle(page).click()
  for (const width of [320, 360, 412]) {
    await page.setViewportSize({ width, height: 700 })
    for (const tab of ['hari-ini', 'riwayat', 'ringkasan', 'pertumbuhan', 'pengaturan']) {
      await page.evaluate((hash) => { location.hash = hash }, tab)
      await expect(toggle(page)).toBeInViewport()
      const [right, left] = await page.evaluate(() => {
        const range = document.createRange()
        range.selectNodeContents(document.querySelector('main h1'))
        return [range.getBoundingClientRect().right, document.querySelector('#language').getBoundingClientRect().left]
      })
      expect(right, `${tab} at ${width}`).toBeLessThan(left)
      const [under, buttons] = await page.evaluate(() => ['main .lead', '#theme'].map((q, i) => document.querySelector(q).getBoundingClientRect()[i ? 'bottom' : 'top']))
      expect(under, `text under the title, ${tab} at ${width}`).toBeGreaterThanOrEqual(buttons)
      expect(await page.evaluate(() => document.querySelector('main h1').getClientRects()[0].height), `${tab} at ${width}`).toBeLessThan(50)
    }
  }
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(text)
})

test('paper stays white when dark is chosen', async ({ page }) => {
  await open(page, given(sample(), '2026-12-22'))
  await toggle(page).click()
  await page.emulateMedia({ media: 'print' })
  expect(await ground(page)).toBe('rgb(255, 255, 255)')
  await expect(page.locator('#theme')).toBeHidden()
})
