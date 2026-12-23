// Purpose: tests for the data rules in js/model.js. All data is made up.
// Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ageAt, deleteMeasurement, exportJson, growthChange, needsBackup, parseImport, saveMeasurement, summary, validateMeasurement,
  SITES, addDays, dayStatus, deleteInjection, doseOn, emptyData, endPause, injectionsOn, lastUsedBySite,
  localDate, localTime, mustAskDay, parseDecimal, removeDose, removePause, saveInjection,
  setDose, setPause, startOf, validateInjection,
  isNight, outsideWindow, removeTime, setTime, timeOn, timesOf, windowOf,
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
  assert.equal(mustAskDay(withStart(null), TODAY, '00:30'), true) // the first injection may be yesterday's
  assert.equal(mustAskDay(withStart('2027-01-04'), TODAY, '00:30'), false)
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

// ---------- measurements, summary, export and import ----------

const measure = (data, date, heightCm, weightKg) => saveMeasurement(data, { date, heightCm, weightKg, note: '' }, now)
const measured = measure(measure(base, '2026-12-01', 114.5, null), '2026-06-01', 110, 18)

test('growth change compares the earliest and latest values', () => {
  assert.deepEqual(growthChange(measured), { heightCm: 4.5, weightKg: null })
  assert.deepEqual(growthChange(base), { heightCm: null, weightKg: null })
})

test('measurements are checked, edited and deleted', () => {
  const m = { date: '2026-12-01', heightCm: 110, weightKg: 18 }
  assert.deepEqual(validateMeasurement(m, now), [])
  assert.deepEqual(validateMeasurement({ ...m, heightCm: null, weightKg: null }, now), ['empty'])
  assert.deepEqual(validateMeasurement({ ...m, heightCm: 0 }, now), ['height'])
  assert.deepEqual(validateMeasurement({ ...m, weightKg: -1 }, now), ['weight'])
  assert.deepEqual(validateMeasurement({ ...m, date: '2026-12-24' }, now), ['future'])
  assert.deepEqual(validateMeasurement({ ...m, date: '' }, now), ['date'])
  const edited = saveMeasurement(measured, { ...measured.measurements[0], heightCm: 115 }, now)
  assert.equal(edited.measurements.length, 2)
  assert.equal(edited.measurements[0].heightCm, 115)
  assert.equal(deleteMeasurement(edited, edited.measurements[0].id).measurements.length, 1)
})

test('age counts full years and months', () => {
  assert.deepEqual(ageAt('2019-12-24', '2026-12-23'), { years: 6, months: 11 })
  assert.deepEqual(ageAt('2019-12-23', '2026-12-23'), { years: 7, months: 0 })
  assert.equal(ageAt(null, '2026-12-23'), null)
  assert.equal(ageAt('2027-01-01', '2026-12-23'), null)
})

test('the summary counts days and lists what happened', () => {
  // start 14 Dec: 14 given with a leak, 15 skipped, 16 paused, 17 missing
  let data = withStart('2026-12-14')
  data = setDose(data, { from: '2026-12-01', dose: 0.7, unit: 'mg', reason: '' })
  data = saveInjection(data, { ...ok, date: '2026-12-14', forDate: '2026-12-14', problems: ['leak'] }, now)
  data = saveInjection(data, { forDate: '2026-12-15', status: 'skipped' }, now)
  data = setPause(data, { from: '2026-12-16', to: '2026-12-16', reason: '' })
  data = measure(data, '2026-12-15', 110, 18)
  const s = summary(data, '2026-12-13', '2026-12-17', TODAY)
  assert.deepEqual([s.given, s.skipped, s.paused, s.missing, s.withProblems], [1, 1, 1, 1, 1])
  assert.deepEqual(s.records.map((r) => r.forDate), ['2026-12-14', '2026-12-15'])
  assert.equal(s.measurements.length, 1)
  assert.deepEqual(s.doses.map((d) => d.from), ['2026-12-01'])
  assert.deepEqual(summary(data, '2026-12-13', TODAY, TODAY).doses.map((d) => d.from), ['2026-12-01', '2026-12-21'])
})

const full = setPause(saveInjection(measured, ok, now), { from: '2026-12-22', to: '2026-12-22', reason: 'x' })
const changedJson = (change) => {
  const copy = JSON.parse(exportJson(full, now).text)
  change(copy)
  return JSON.stringify(copy)
}

test('export and import give back the same data', () => {
  const out = exportJson(full, now)
  assert.equal(out.fileName, 'catatan-suntik-2026-12-23.json')
  assert.equal(out.data.settings.lastBackupAt, now.toISOString())
  assert.deepEqual(parseImport(out.text), { ok: true, data: out.data })
})

test('import refuses other files and newer versions', () => {
  assert.equal(parseImport('{').error, 'json')
  assert.equal(parseImport('null').error, 'app')
  assert.equal(parseImport('{"app":"other"}').error, 'app')
  assert.equal(parseImport(changedJson((d) => { d.version = 2 })).error, 'version')
})

test('import refuses a file with any bad value', () => {
  const bad = {
    date: (d) => { d.records[0].date = '2026-13-40' },
    time: (d) => { d.records[0].time = '25:00' },
    site: (d) => { d.records[0].site = 'nose' },
    status: (d) => { d.records[0].status = 'maybe' },
    dose: (d) => { d.records[0].dose = '0.8' },
    problems: (d) => { d.records[0].problems = null },
    note: (d) => { d.records[0].note = 5 },
    recordId: (d) => { delete d.records[0].id },
    sameId: (d) => { d.records.push(d.records[0]) },
    updatedAt: (d) => { d.records[0].updatedAt = 'yesterday' },
    height: (d) => { d.measurements[0].heightCm = 'tall' },
    noMeasurements: (d) => { delete d.measurements },
    noSettings: (d) => { delete d.settings },
    startDate: (d) => { d.settings.startDate = 'soon' },
    name: (d) => { d.settings.childName = null },
    doseLog: (d) => { d.settings.doses[0].dose = 0 },
    overlap: (d) => { d.settings.pauses.push({ from: '2026-12-20', to: null, reason: '' }) },
  }
  for (const [name, change] of Object.entries(bad)) {
    assert.deepEqual(parseImport(changedJson(change)), { ok: false, error: 'content' }, name)
  }
})

test('a backup is suggested after 14 days with new entries', () => {
  const at = (day) => new Date(2026, 11, day, 12, 0)
  const backedUp = exportJson(saveInjection(base, ok, at(1)), at(1)).data
  assert.equal(needsBackup(backedUp, at(16)), false) // nothing new
  const newer = saveInjection(backedUp, ok, at(2))
  assert.equal(needsBackup(newer, at(14)), false)
  assert.equal(needsBackup(newer, at(15)), true)
  const never = saveInjection(base, ok, at(1))
  assert.equal(needsBackup(never, at(14)), false)
  assert.equal(needsBackup(never, at(15)), true)
  assert.equal(needsBackup(base, at(15)), false)
})

test('ending a pause closes it as of yesterday, or removes it if it began today', () => {
  const longer = setPause(base, { from: '2026-12-21', to: null, reason: 'x' })
  assert.deepEqual(endPause(longer, TODAY).settings.pauses, [{ from: '2026-12-21', to: '2026-12-22', reason: 'x' }])
  assert.deepEqual(endPause(setPause(base, { from: TODAY, to: null, reason: '' }), TODAY).settings.pauses, [])
  assert.deepEqual(endPause(base, TODAY).settings.pauses, [])
})

// ---------- time of the injection ----------

const at = (data, forDate, time, date = forDate) => saveInjection(data, { ...ok, forDate, date, time }, now)
const last = (data) => data.records.at(-1)

test('the usual time comes from the first injection, whatever the order of entry', () => {
  assert.equal(timeOn(base, TODAY), null)
  let data = at(at(base, '2026-12-22', '20:50'), '2026-12-21', '20:00')
  assert.equal(timeOn(data, TODAY), '20:00')
  assert.equal(timeOn(data, '2026-12-20'), null)
  data = saveInjection(data, { forDate: '2026-12-20', status: 'skipped' }, now)
  assert.deepEqual(timesOf(data), [{ from: '2026-12-21', time: '20:00', reason: '', first: true }])
})

test('one hour either side is allowed, both ends included', () => {
  const data = at(base, '2026-12-21', '20:00')
  assert.deepEqual(windowOf('20:00'), { from: '19:00', to: '21:00' })
  for (const [time, outside] of [['18:59', true], ['19:00', false], ['20:00', false], ['21:00', false], ['21:01', true], ['08:00', true]]) {
    assert.equal(outsideWindow(data, last(at(data, '2026-12-22', time))), outside, time)
  }
  // The window does not move along with the day before.
  assert.equal(outsideWindow(data, last(at(at(data, '2026-12-22', '21:00'), TODAY, '21:30'))), true)
  assert.equal(outsideWindow(data, { status: 'skipped', forDate: TODAY }), false)
})

test('a window can cross midnight, and a day late is still outside', () => {
  assert.deepEqual(windowOf('23:30'), { from: '22:30', to: '00:30' })
  const late = at(base, '2026-12-21', '23:30')
  assert.equal(outsideWindow(late, last(at(late, '2026-12-22', '00:30', TODAY))), false)
  assert.equal(outsideWindow(late, last(at(late, '2026-12-22', '00:31', TODAY))), true)
  assert.equal(outsideWindow(late, last(at(late, '2026-12-22', '00:15'))), true)
  assert.equal(outsideWindow(late, last(at(late, '2026-12-22', '23:30', TODAY))), true)
  const early = at(base, '2026-12-21', '00:20', '2026-12-22')
  assert.equal(outsideWindow(early, last(at(early, '2026-12-22', '23:20'))), false)
  assert.equal(outsideWindow(early, last(at(early, '2026-12-22', '01:20', TODAY))), false)
  assert.equal(outsideWindow(early, last(at(early, '2026-12-22', '22:00'))), true)
})

test('a new usual time applies from its date and leaves earlier days alone', () => {
  let data = setTime(at(base, '2026-12-21', '20:00'), { from: TODAY, time: '22:00', reason: 'dokter' })
  assert.equal(timeOn(data, '2026-12-22'), '20:00')
  assert.equal(timeOn(data, TODAY), '22:00')
  assert.equal(outsideWindow(data, last(at(data, '2026-12-22', '20:30'))), false)
  assert.equal(outsideWindow(data, last(at(data, TODAY, '20:30'))), true)
  data = setTime(data, { from: '2026-12-21', time: '19:00', reason: '' })
  assert.deepEqual(timesOf(data).map((x) => x.time), ['19:00', '22:00']) // the set time replaces the first injection's
  assert.equal(timeOn(removeTime(removeTime(data, TODAY), '2026-12-21'), TODAY), '20:00')
})

test('night runs from 18:00 to 04:00', () => {
  assert.deepEqual(['17:59', '18:00', '23:59', '00:00', '04:00', '04:01', '12:00'].map(isNight), [false, true, true, true, true, false, false])
})

test('data from before usual times opens unchanged, and bad usual times are refused', () => {
  const old = at(base, '2026-12-21', '20:00')
  const { times, ...settings } = old.settings
  assert.deepEqual(times, [])
  const result = parseImport(JSON.stringify({ ...old, settings }))
  assert.equal(result.ok, true)
  assert.deepEqual(result.data, old)
  const entry = { from: TODAY, time: '20:00', reason: '' }
  for (const wrong of [{ time: '25:00' }, { from: 'x' }, { reason: null }]) {
    assert.equal(parseImport(JSON.stringify({ ...old, settings: { ...settings, times: [{ ...entry, ...wrong }] } })).ok, false)
  }
  for (const list of [[entry, entry], null, 'x']) assert.equal(parseImport(JSON.stringify({ ...old, settings: { ...settings, times: list } })).ok, false)
})

test('the summary lists usual times and counts injections outside them', () => {
  let data = at(at(at(base, '2026-12-21', '20:00'), '2026-12-22', '21:30'), TODAY, '19:10')
  data = setTime(data, { from: TODAY, time: '19:00', reason: '' })
  const s = summary(data, '2026-12-22', TODAY, TODAY)
  assert.equal(s.outside, 1)
  assert.deepEqual(s.times.map((x) => x.time), ['20:00', '19:00'])
})
