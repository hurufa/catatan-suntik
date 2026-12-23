// Purpose: stops a release that would leave phones on old files or miss a file offline.
// Run: npm test (after changing app files, run `npm run stamp` first)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { appFiles, versionOf } from '../tools/stamp.js'

const sw = () => readFile(new URL('../sw.js', import.meta.url), 'utf8')

test('the service worker lists every app file', async () => {
  const listed = [...(await sw()).match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(listed.sort(), ['./', ...await appFiles()].sort())
})

test('the version matches the app files (run: npm run stamp)', async () => {
  assert.equal((await sw()).match(/const VERSION = '(.*)'/)[1], await versionOf())
})
