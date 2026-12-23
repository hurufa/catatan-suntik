// Purpose: fields that must be filled in are marked on screen and for screen readers, and only those.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { given, open, sample } from './helpers.js'

// The marked fields inside a form: by their name, with the visible asterisk checked as well.
async function marked(scope) {
  return scope.evaluate((form) => [...form.querySelectorAll('.field, fieldset')].flatMap((el) => {
    const title = el.querySelector('label, legend')
    const star = getComputedStyle(title, '::after').content.includes('*')
    const told = el.matches('[role=radiogroup][aria-required=true]') || Boolean(el.querySelector(':scope > [required]'))
    if (star !== told) throw new Error(`${title.textContent}: asterisk ${star}, screen reader ${told}`)
    return star ? [title.textContent] : []
  }))
}
const sheet = (page) => page.getByRole('dialog').last()

test('first setup marks the name and the dose, and explains the asterisk', async ({ page }) => {
  await open(page)
  expect(await marked(page.locator('form'))).toEqual(['Nama anak', 'Dosis per hari'])
  await expect(page.getByText('* Wajib diisi')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Nama anak', exact: true })).toHaveAttribute('required')
  await page.getByRole('button', { name: 'Mulai mencatat' }).click()
  await expect(page.getByText('Isi nama anak.')).toBeVisible()
  await page.locator('#language').click()
  await expect(page.getByText('* Required')).toBeVisible()
})

test('every form marks what it needs', async ({ page }) => {
  await open(page, given(sample('2026-12-10'), '2026-12-21'), '2026-12-23T00:30:00+08:00')
  const forms = [
    ['hari-ini', 'Catat suntikan', ['Tanggal', 'Jam', 'Suntikan untuk', 'Lokasi', 'Dosis']],
    ['pertumbuhan', 'Tambah pengukuran', ['Tanggal']],
    ['pengaturan', 'Ubah dosis', ['Mulai tanggal', 'Dosis']],
    ['pengaturan', 'Tambah jeda', ['Dari tanggal']],
    ['pengaturan', 'Ubah profil', ['Nama anak']],
  ]
  for (const [tab, name, expected] of forms) {
    await page.evaluate((hash) => { location.hash = hash }, tab)
    await page.getByRole('main').getByRole('button', { name, exact: true }).click()
    expect(await marked(sheet(page)), name).toEqual(expected)
    await expect(sheet(page).getByText('* Wajib diisi'), name).toBeVisible()
    if (tab === 'pertumbuhan') await expect(sheet(page).getByText('Isi tinggi atau berat, boleh keduanya.')).toBeVisible()
    await page.reload()
  }
  await page.evaluate(() => { location.hash = 'hari-ini' })
  await page.getByRole('button', { name: 'Lewati hari ini' }).click()
  await expect(sheet(page).getByText('* Wajib diisi')).toHaveCount(0)
})
