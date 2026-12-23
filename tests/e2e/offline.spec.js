// Purpose: installing, opening without a connection, and updating without losing data.
// Run: npm run e2e
import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { given, KEY, sample } from './helpers.js'

test.use({ serviceWorkers: 'allow' })
const ready = (page) => page.evaluate(async () => {
  const { active } = await navigator.serviceWorker.ready
  if (active.state !== 'activated') await new Promise((done) => active.addEventListener('statechange', done, { once: true }))
})

test('after one visit the app opens offline', async ({ page, context }) => {
  await page.goto('./')
  await ready(page)
  await context.setOffline(true)
  await page.goto('./#hari-ini')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Catatan Suntik' })).toBeVisible()
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''))
  })
  expect(fonts).toEqual(expect.arrayContaining(['Pixelify Sans', 'JetBrains Mono']))
})

test('the manifest and its icons load', async ({ page, request }) => {
  await page.goto('./')
  const url = new URL(await page.locator('link[rel=manifest]').getAttribute('href'), page.url())
  const manifest = await (await request.get(url.href)).json()
  expect(manifest).toMatchObject({ name: 'Catatan Suntik', display: 'standalone', start_url: './', scope: './' })
  expect(manifest.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
  const apple = await page.locator('link[rel=apple-touch-icon]').getAttribute('href')
  for (const src of [...manifest.icons.map((i) => i.src), apple]) expect((await request.get(new URL(src, url).href)).ok()).toBe(true)
})

test('an update brings new files and keeps the data and other caches', async ({ page }) => {
  const folder = await mkdtemp(join(tmpdir(), 'app-'))
  for (const part of ['index.html', 'sw.js', 'manifest.webmanifest', 'js', 'css', 'fonts', 'icons']) await cp(part, join(folder, part), { recursive: true })
  const port = 4300 + test.info().workerIndex
  const server = spawn('node', ['tests/server.js', folder, String(port)])
  try {
    await new Promise((done) => server.stdout.once('data', done))
    const url = `http://localhost:${port}/catatan-suntik/`
    await page.goto(url)
    await ready(page)
    const text = JSON.stringify(given(sample(), '2026-12-22'))
    await page.evaluate(async ([key, value]) => {
      localStorage.setItem(key, value)
      await (await caches.open('other-app')).put('/x', new Response('x'))
    }, [KEY, text])

    const edit = async (file, from, to) => writeFile(join(folder, file), (await readFile(join(folder, file), 'utf8')).replace(from, to))
    await edit('js/view-today.js', "'Hari ini')", "'Hari ini versi baru')")
    await edit('sw.js', /const VERSION = '.*'/, "const VERSION = 'next'")
    await page.evaluate(async () => {
      const changed = new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }))
      await (await navigator.serviceWorker.getRegistration()).update()
      await changed
    })
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Hari ini versi baru' })).toBeVisible()
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(text)
    await expect.poll(() => page.evaluate(() => caches.keys())).toEqual(expect.arrayContaining(['other-app', 'catatan-suntik-next']))
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(2)
  } finally {
    server.kill()
  }
})
