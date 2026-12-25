// Purpose: a new release is noticed when the app comes back to the front, and starts only when the person taps.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { given, KEY, sample } from './helpers.js'

test.use({ serviceWorkers: 'allow' })
let folder, server, url
const notice = (page) => page.getByText('Versi baru sudah siap.')
const released = (page) => page.getByRole('heading', { name: 'Hari ini versi baru' })

test.beforeEach(async ({}, info) => {
  folder = await mkdtemp(join(tmpdir(), 'app-'))
  for (const part of ['index.html', 'sw.js', 'manifest.webmanifest', 'js', 'css', 'fonts', 'icons']) await cp(part, join(folder, part), { recursive: true })
  const port = 4400 + info.workerIndex
  server = spawn('node', ['tests/server.js', folder, String(port)])
  await new Promise((done) => server.stdout.once('data', done))
  url = `http://localhost:${port}/catatan-suntik/`
})
test.afterEach(async () => {
  server.kill()
  await rm(folder, { recursive: true })
})

async function openApp(page, data) {
  await page.goto(url)
  if (data) await page.evaluate(([key, text]) => localStorage.setItem(key, text), [KEY, JSON.stringify(data)])
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
  await page.reload()
}
async function release() {
  const edit = async (file, from, to) => writeFile(join(folder, file), (await readFile(join(folder, file), 'utf8')).replace(from, to))
  await edit('js/view-today.js', "t('Hari ini')", "'Hari ini versi baru'")
  await edit('sw.js', /const VERSION = '.*'/, "const VERSION = 'next'")
}
// The phone puts the app in the background and brings it back, without loading the page again.
const comeBack = (page) => page.evaluate(() => {
  for (const hidden of [true, false]) {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }
})

test('coming back from the background offers the new version, and one tap starts it with the records kept', async ({ page }) => {
  const data = given(sample(), '2026-12-22')
  await openApp(page, data)
  await expect(notice(page)).toHaveCount(0) // not after a first install
  await release()
  await comeBack(page)
  await expect(notice(page)).toBeVisible()
  await expect(released(page)).toHaveCount(0) // never by itself
  await comeBack(page)
  await expect(notice(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Muat ulang' }).click()
  await expect(released(page)).toBeVisible()
  await expect(notice(page)).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(JSON.stringify(data))
})

test('a half-filled form stays as it is, and the notice waits until it is closed', async ({ page }) => {
  await openApp(page, sample('2026-01-01'))
  await page.getByRole('button', { name: 'Catat suntikan', exact: true }).click()
  await page.getByRole('radio', { name: 'Paha kiri' }).check()
  await page.getByLabel('Catatan', { exact: true }).fill('uji')
  await page.getByLabel('Jam', { exact: true }).fill('20:00')
  await release()
  await comeBack(page)
  await expect(notice(page)).toHaveCount(1)
  await expect(page.getByLabel('Catatan', { exact: true })).toHaveValue('uji')
  await page.getByRole('button', { name: 'Batal' }).click()
  await page.getByRole('button', { name: 'Buang isian' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Muat ulang' }).click()
  await expect(released(page)).toBeVisible()
})

test('another message does not remove the notice', async ({ page }) => {
  await openApp(page, sample())
  await release()
  await comeBack(page)
  await expect(notice(page)).toBeVisible()
  await page.evaluate(async () => (await import('./js/popups.js')).toast('Pesan lain'))
  await expect(page.getByText('Pesan lain')).toBeVisible()
  await expect(notice(page)).toBeVisible()
})

test('the first setup is not interrupted', async ({ page }) => {
  await openApp(page)
  await page.getByLabel('Nama anak').fill('Contoh')
  await release()
  await comeBack(page)
  await expect.poll(() => page.evaluate(() => caches.has('catatan-suntik-next'))).toBe(true)
  await page.waitForTimeout(500)
  await expect(notice(page)).toHaveCount(0)
  await expect(page.getByLabel('Nama anak')).toHaveValue('Contoh')
})

test('coming back without a connection is quiet', async ({ page, context }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openApp(page, sample())
  await context.setOffline(true)
  server.kill()
  await comeBack(page)
  await page.waitForTimeout(500)
  expect(errors).toEqual([])
  await expect(notice(page)).toHaveCount(0)
})
