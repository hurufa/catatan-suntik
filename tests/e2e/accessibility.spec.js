// Purpose: automatic WCAG A and AA checks on every screen in light and dark, and layout on a narrow phone.
// Run: npm run e2e
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { saveMeasurement, setPause } from '../../js/model.js'
import { given, NOW, open, sample } from './helpers.js'

const data = () => {
  let d = given(sample('2026-12-18'), '2026-12-18')
  d = given(d, '2026-12-19', { problems: ['leak', 'bruise'], note: 'x'.repeat(120) })
  d = setPause(d, { from: '2026-12-20', to: '2026-12-20', reason: 'demam' })
  return saveMeasurement(saveMeasurement(d, { date: '2026-12-01', heightCm: 110, weightKg: 18 }, new Date(NOW)),
    { date: '2026-12-20', heightCm: 111, weightKg: 18.5 }, new Date(NOW))
}
const check = async (page) => {
  await page.waitForTimeout(500) // colors are read after the opening motion
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
}

test.use({ viewport: { width: 320, height: 640 } })
for (const colorScheme of ['light', 'dark']) {
  test(`every screen passes in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page, data())
    for (const tab of ['hari-ini', 'riwayat', 'ringkasan', 'pertumbuhan', 'pengaturan']) {
      await page.evaluate((hash) => { location.hash = hash }, tab)
      await check(page)
    }
    await page.getByRole('link', { name: 'Hari ini' }).click()
    await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
    await page.getByRole('button', { name: 'Simpan suntikan' }).click() // with an error on screen
    await check(page)
  })

  test(`first setup passes in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    await page.getByRole('button', { name: 'Mulai mencatat' }).click()
    await check(page)
  })
}
