// Purpose: stops a release with text that has no English version, or English text nothing uses.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { EN } from '../js/en.js'

const folder = new URL('../js/', import.meta.url)
const names = (await readdir(folder)).filter((name) => name !== 'en.js')
const source = (await Promise.all(names.map((name) => readFile(new URL(name, folder), 'utf8')))).join('\n')
const blanks = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

test('every text given to t() has an English version', () => {
  const used = [...source.matchAll(/\bt\('([^']+)'/g)].map((m) => m[1])
  assert.ok(used.length > 100)
  assert.deepEqual([...new Set(used)].filter((text) => !(text in EN)), [])
})

test('every English text is still used, and fills in the same values', () => {
  assert.deepEqual(Object.keys(EN).filter((text) => !source.includes(`'${text}'`)), [])
  for (const [id, en] of Object.entries(EN)) assert.deepEqual(blanks(en), blanks(id), id)
})
