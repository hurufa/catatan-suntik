// Purpose: tests for the data rules in js/model.js. All data is made up.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SITES, addDays, dayStatus, deleteInjection, doseOn, emptyData, injectionsOn, lastUsedBySite,
  localDate, localTime, mustAskDay, parseDecimal, removeDose, removePause, saveInjection,
  setDose, setPause, startOf, validateInjection,
} from '../js/model.js'

const now = new Date(2026, 11, 23, 19, 30)
const TODAY = '2026-12-23'
const ok = {
  forDate: TODAY, date: TODAY, time: '19:30', status: 'given', dose: 0.8, unit: 'mg',
  site: 'thigh-left', problems: [], note: '',
}
const withStart = (startDate) => {
  const data = emptyData()
  data.settings.startDate = startDate
  return setDose(data, { from: '2026-12-21', dose: 0.8, unit: 'mg', reason: '' })
}
const base = withStart('2026-12-21')

test('dates use the local day', () => {
  assert.equal(localDate(new Date(2026, 11, 23, 0, 30)), '2026-12-23')
  assert.equal(localTime(new Date(2026, 11, 23, 0, 5)), '00:05')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
})

test('decimals accept a comma or a point', () => {
  assert.equal(parseDecimal('0,8'), 0.8)
  assert.equal(parseDecimal(' 0.8 '), 0.8)
  for (const bad of ['1,2,3', '', 'abc', '-1', '1e3']) assert.equal(parseDecimal(bad), null)
})

test('there are eight sites', () => {
  assert.equal(SITES.length, 8)
  assert.ok(!SITES.includes('unknown'))
})

test('day status follows the start date', () => {
  assert.equal(dayStatus(base, '2026-12-20', TODAY), 'none')
  assert.equal(dayStatus(base, '2026-12-22', TODAY), 'missing')
  assert.equal(dayStatus(base, TODAY, TODAY), 'due')
  assert.equal(dayStatus(base, '2026-12-24', TODAY), 'none')
  assert.equal(dayStatus(withStart('2027-01-04'), TODAY, TODAY), 'none')
})

test('with no start date, today is due and the first injection starts the count', () => {
  const data = withStart(null)
  assert.equal(startOf(data), null)
  assert.equal(dayStatus(data, TODAY, TODAY), 'due')
  assert.equal(dayStatus(data, '2026-12-22', TODAY), 'none')
  const started = saveInjection(data, { ...ok, date: '2026-12-20', forDate: '2026-12-20' }, now)
  assert.equal(startOf(started), '2026-12-20')
  assert.equal(dayStatus(started, '2026-12-21', TODAY), 'missing')
})

test('an injection after midnight counts for the day it was for', () => {
  const late = saveInjection(base, { ...ok, time: '00:30', forDate: '2026-12-22' }, now)
  assert.equal(dayStatus(late, '2026-12-22', TODAY), 'given')
  assert.equal(dayStatus(late, TODAY, TODAY), 'due')
  assert.equal(injectionsOn(late, '2026-12-22').length, 1)
  assert.equal(injectionsOn(late, TODAY).length, 0)
  assert.equal(lastUsedBySite(late)['thigh-left'], TODAY)
  assert.equal(mustAskDay(late, TODAY, '00:45'), false)
})

test('the day question is asked only before 04:00 when yesterday is empty', () => {
  assert.equal(mustAskDay(base, TODAY, '00:30'), true)
  assert.equal(mustAskDay(base, TODAY, '04:00'), false)
  assert.equal(mustAskDay(base, '2026-12-21', '00:30'), false)
  assert.equal(mustAskDay(withStart(null), TODAY, '00:30'), false)
})

test('pauses cover their days and can stay open', () => {
  const paused = setPause(base, { from: '2026-12-22', to: null, reason: '' })
  assert.equal(dayStatus(paused, '2026-12-21', TODAY), 'missing')
  assert.equal(dayStatus(paused, '2026-12-22', TODAY), 'paused')
  assert.equal(dayStatus(paused, TODAY, TODAY), 'paused')
  assert.equal(dayStatus(saveInjection(paused, ok, now), TODAY, TODAY), 'given')
  const ended = setPause(paused, { from: '2026-12-22', to: '2026-12-22', reason: '' })
  assert.equal(ended.settings.pauses.length, 1)
  assert.equal(dayStatus(ended, TODAY, TODAY), 'due')
  assert.throws(() => setPause(paused, { from: '2026-12-25', to: null, reason: '' }), RangeError)
  assert.throws(() => setPause(base, { from: '2026-12-25', to: '2026-12-24', reason: '' }), RangeError)
  assert.equal(removePause(paused, '2026-12-22').settings.pauses.length, 0)
})

test('a dose change applies from its date', () => {
  const changed = setDose(base, { from: '2027-01-04', dose: 1, unit: 'mg', reason: 'kontrol' })
  assert.equal(doseOn(changed, '2027-01-03').dose, 0.8)
  assert.equal(doseOn(changed, '2027-01-04').dose, 1)
  assert.equal(doseOn(changed, '2026-12-20'), null)
  assert.equal(setDose(changed, { from: '2027-01-04', dose: 1.2, unit: 'mg', reason: '' }).settings.doses.length, 2)
  assert.equal(removeDose(changed, '2027-01-04').settings.doses.length, 1)
  assert.equal(base.settings.doses.length, 1)
})

test('injections are checked before saving', () => {
  assert.deepEqual(validateInjection(ok, now), [])
  assert.deepEqual(validateInjection({ ...ok, time: '19:31' }, now), ['future'])
  assert.deepEqual(validateInjection({ ...ok, date: '2026-02-30' }, now), ['date'])
  assert.deepEqual(validateInjection({ ...ok, dose: 0 }, now), ['dose'])
  assert.deepEqual(validateInjection({ ...ok, dose: null }, now), ['dose'])
  assert.deepEqual(validateInjection({ ...ok, forDate: '2026-12-21' }, now), ['forDate'])
  assert.deepEqual(validateInjection({ ...ok, site: '' }, now), ['site'])
  assert.deepEqual(validateInjection({ ...ok, site: 'unknown' }, now), [])
  assert.deepEqual(validateInjection({ ...ok, problems: ['x'] }, now), ['problems'])
  assert.deepEqual(validateInjection({ forDate: TODAY, status: 'skipped' }, now), [])
  assert.deepEqual(validateInjection({ forDate: '2026-12-24', status: 'skipped' }, now), ['future'])
})

test('saving adds, saving with an id replaces, deleting removes', () => {
  const one = saveInjection(base, ok, now)
  assert.equal(base.records.length, 0)
  const id = one.records[0].id
  assert.ok(id)
  const edited = saveInjection(one, { ...one.records[0], dose: 0.9 }, now)
  assert.equal(edited.records.length, 1)
  assert.equal(edited.records[0].dose, 0.9)
  assert.equal(deleteInjection(edited, id).records.length, 0)
})

test('a skipped record keeps only its day and note', () => {
  const data = saveInjection(base, { ...ok, status: 'skipped', note: 'demam', problems: ['leak'] }, now)
  const { id, updatedAt, ...rest } = data.records[0]
  assert.deepEqual(rest, {
    forDate: TODAY, date: null, time: null, status: 'skipped', dose: null, unit: null,
    site: null, problems: [], note: 'demam',
  })
  assert.equal(dayStatus(data, TODAY, TODAY), 'skipped')
  assert.equal(dayStatus(saveInjection(data, ok, now), TODAY, TODAY), 'given')
})

test('last use per site takes the latest given date', () => {
  let data = saveInjection(base, { ...ok, date: '2026-12-22', forDate: '2026-12-22' }, now)
  data = saveInjection(data, { ...ok, date: '2026-12-21', forDate: '2026-12-21' }, now)
  assert.equal(lastUsedBySite(data)['thigh-left'], '2026-12-22')
  assert.equal(lastUsedBySite(data)['arm-right'], null)
})
