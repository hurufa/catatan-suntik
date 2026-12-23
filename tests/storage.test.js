// Purpose: tests for loading and saving in js/storage.js.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { emptyData } from '../js/model.js'
import { KEY, load, save } from '../js/storage.js'

const fake = (text = null) => {
  const items = new Map(text === null ? [] : [[KEY, text]])
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) }
}

test('nothing saved is empty', () => {
  assert.equal(load(fake()).state, 'empty')
})

test('saved data comes back', () => {
  const storage = fake()
  assert.equal(save(storage, emptyData()), true)
  assert.deepEqual(load(storage), { state: 'ok', data: emptyData(), raw: storage.getItem(KEY) })
})

test('unreadable data is reported with its text', () => {
  assert.deepEqual(load(fake('{')), { state: 'corrupt', data: null, raw: '{' })
  assert.equal(load(fake('{"app":"other"}')).state, 'corrupt')
})

test('a refused save returns false', () => {
  assert.equal(save({ setItem() { throw new Error('full') } }, emptyData()), false)
})
