// Purpose: data rules for the injection diary. No browser calls, so Node can test it.
// Run: imported by the screens in js/; tests run with `npm test`.
// Every function returns new data and leaves its input unchanged.

export const SITES = ['thigh', 'abdomen', 'buttock', 'arm'].flatMap((s) => [`${s}-left`, `${s}-right`])
export const PROBLEMS = ['leak', 'incomplete', 'bruise', 'other']
export const UNITS = ['mg', 'IU']
const LATE_UNTIL = '04:00' // before this time an injection may belong to yesterday
const NIGHT_FROM = '18:00' // night runs from here to LATE_UNTIL
const ALLOWED = 60 // minutes before or after the usual time
const DAY = 1440

// ---------- dates and numbers ----------

const two = (n) => String(n).padStart(2, '0')
export const localDate = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
export const localTime = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`

export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y, m - 1, d + n))
}

// Adding zero days turns an impossible date such as 30 February into another one.
export const isDate = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && addDays(v, 0) === v
export const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
export const isPositive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0

export function parseDecimal(text) {
  const t = String(text).trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

// ---------- shape ----------

export const emptyData = () => ({
  app: 'catatan-suntik',
  version: 1,
  exportedAt: null,
  settings: { childName: '', birthDate: null, startDate: null, doses: [], times: [], pauses: [], lastBackupAt: null },
  records: [],
  measurements: [],
})

const withSettings = (data, changes) => ({ ...data, settings: { ...data.settings, ...changes } })
const byFrom = (a, b) => a.from.localeCompare(b.from)
const without = (list, from) => list.filter((x) => x.from !== from)

// Adds an item, or replaces the one with the same id.
export function upsert(list, item) {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
}

// ---------- doses and pauses ----------

export const setDose = (data, entry) =>
  withSettings(data, { doses: [...without(data.settings.doses, entry.from), entry].sort(byFrom) })
export const removeDose = (data, from) => withSettings(data, { doses: without(data.settings.doses, from) })

export function doseOn(data, date) {
  const entry = data.settings.doses.filter((d) => d.from <= date).at(-1)
  return entry ? { dose: entry.dose, unit: entry.unit } : null
}

const FOREVER = '9999-12-31'
export function setPause(data, entry) {
  const end = entry.to ?? FOREVER
  const others = without(data.settings.pauses, entry.from)
  if (end < entry.from) throw new RangeError('pause ends before it starts')
  if (others.some((p) => p.from <= end && entry.from <= (p.to ?? FOREVER))) throw new RangeError('pauses overlap')
  return withSettings(data, { pauses: [...others, entry].sort(byFrom) })
}
export const removePause = (data, from) => withSettings(data, { pauses: without(data.settings.pauses, from) })
export const pauseOn = (data, date) =>
  data.settings.pauses.find((p) => p.from <= date && date <= (p.to ?? FOREVER)) ?? null

// Ends the open pause as of yesterday, so today counts again. One that began today never happened.
export function endPause(data, today) {
  const open = data.settings.pauses.find((p) => p.to === null && p.from <= today)
  if (!open) return data
  return open.from === today ? removePause(data, today) : setPause(data, { ...open, to: addDays(today, -1) })
}

// ---------- injections ----------

export const injectionsOn = (data, date) => data.records.filter((r) => r.status === 'given' && r.forDate === date)

// A skipped mark no longer counts once an injection for that day is recorded.
export const currentRecords = (data) =>
  data.records.filter((r) => r.status === 'given' || !injectionsOn(data, r.forDate).length)

export function startOf(data) {
  if (data.settings.startDate) return data.settings.startDate
  return data.records.filter((r) => r.status === 'given').map((r) => r.forDate).sort()[0] ?? null
}

export function dayStatus(data, date, today) {
  if (injectionsOn(data, date).length) return 'given'
  if (data.records.some((r) => r.forDate === date)) return 'skipped'
  const start = startOf(data)
  if (date > today || (start ? date < start : date !== today)) return 'none'
  if (pauseOn(data, date)) return 'paused'
  return date === today ? 'due' : 'missing'
}

export function mustAskDay(data, date, time) {
  const yesterday = addDays(date, -1)
  const start = startOf(data)
  return time < LATE_UNTIL && (start === null || yesterday >= start) && !injectionsOn(data, yesterday).length
}

export function validateInjection(input, now) {
  const today = localDate(now)
  if (input.status === 'skipped') {
    if (!isDate(input.forDate)) return ['forDate']
    return input.forDate > today ? ['future'] : []
  }
  const errors = []
  if (!isDate(input.date) || !isTime(input.time)) errors.push('date')
  else {
    if (`${input.date} ${input.time}` > `${today} ${localTime(now)}`) errors.push('future')
    if (![input.date, addDays(input.date, -1)].includes(input.forDate)) errors.push('forDate')
  }
  if (!isPositive(input.dose) || !UNITS.includes(input.unit)) errors.push('dose')
  if (input.site !== 'unknown' && !SITES.includes(input.site)) errors.push('site')
  if (!Array.isArray(input.problems) || !input.problems.every((p) => PROBLEMS.includes(p))) errors.push('problems')
  return errors
}

export function saveInjection(data, input, now) {
  const given = input.status === 'given'
  const record = {
    id: input.id ?? crypto.randomUUID(),
    forDate: input.forDate,
    date: given ? input.date : null,
    time: given ? input.time : null,
    status: input.status,
    dose: given ? input.dose : null,
    unit: given ? input.unit : null,
    site: given ? input.site : null,
    problems: given ? [...input.problems] : [],
    note: input.note ?? '',
    updatedAt: now.toISOString(),
  }
  return { ...data, records: upsert(data.records, record) }
}

export const deleteInjection = (data, id) => ({ ...data, records: data.records.filter((r) => r.id !== id) })

export function lastUsedBySite(data) {
  const last = Object.fromEntries(SITES.map((s) => [s, null]))
  for (const r of data.records) {
    if (r.status === 'given' && r.site in last && (last[r.site] ?? '') < r.date) last[r.site] = r.date
  }
  return last
}

// ---------- time of the injection ----------

export const setTime = (data, entry) =>
  withSettings(data, { times: [...without(data.settings.times, entry.from), entry].sort(byFrom) })
export const removeTime = (data, from) => withSettings(data, { times: without(data.settings.times, from) })

const moment = (r) => `${r.forDate} ${r.date} ${r.time}`
export const firstInjection = (data) =>
  data.records.filter((r) => r.status === 'given').sort((a, b) => moment(a).localeCompare(moment(b)))[0] ?? null

// The usual times by date. The first injection sets the first one, unless a time was set for that day or earlier.
export function timesOf(data) {
  const { times } = data.settings
  const first = firstInjection(data)
  if (!first || (times[0] && times[0].from <= first.forDate)) return times
  return [{ from: first.forDate, time: first.time, reason: '', first: true }, ...times]
}

export const timeOn = (data, date) => timesOf(data).filter((x) => x.from <= date).at(-1)?.time ?? null

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const fromMinutes = (n) => `${two(Math.floor(((n + DAY) % DAY) / 60))}:${two((n + DAY) % 60)}`
export const windowOf = (time) => ({ from: fromMinutes(minutes(time) - ALLOWED), to: fromMinutes(minutes(time) + ALLOWED) })
export const isNight = (time) => time >= NIGHT_FROM || time <= LATE_UNTIL

// Compared in minutes from the start of the day the injection is for, so a window can cross midnight.
export function outsideWindow(data, record) {
  const usual = record.status === 'given' ? timeOn(data, record.forDate) : null
  if (!usual) return false
  const given = minutes(record.time) + (record.date === record.forDate ? 0 : DAY)
  // A usual time after midnight may be filed under either day.
  const allowed = usual < LATE_UNTIL ? [minutes(usual), minutes(usual) + DAY] : [minutes(usual)]
  return !allowed.some((time) => Math.abs(given - time) <= ALLOWED)
}

// ---------- height and weight ----------

export function validateMeasurement(input, now) {
  const errors = []
  if (!isDate(input.date)) errors.push('date')
  else if (input.date > localDate(now)) errors.push('future')
  if (input.heightCm === null && input.weightKg === null) errors.push('empty')
  if (input.heightCm !== null && !isPositive(input.heightCm)) errors.push('height')
  if (input.weightKg !== null && !isPositive(input.weightKg)) errors.push('weight')
  return errors
}

export function saveMeasurement(data, input, now) {
  const item = {
    id: input.id ?? crypto.randomUUID(),
    date: input.date,
    heightCm: input.heightCm,
    weightKg: input.weightKg,
    note: input.note ?? '',
    updatedAt: now.toISOString(),
  }
  return { ...data, measurements: upsert(data.measurements, item) }
}

export const deleteMeasurement = (data, id) =>
  ({ ...data, measurements: data.measurements.filter((m) => m.id !== id) })

const byDate = (a, b) => a.date.localeCompare(b.date)
export const sortedMeasurements = (data) => [...data.measurements].sort(byDate)

export function growthChange(data) {
  const change = (key) => {
    const values = sortedMeasurements(data).map((m) => m[key]).filter((v) => v !== null)
    return values.length < 2 ? null : Math.round((values.at(-1) - values[0]) * 10) / 10
  }
  return { heightCm: change('heightCm'), weightKg: change('weightKg') }
}

export function ageAt(birthDate, date) {
  if (!birthDate || date < birthDate) return null
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  const months = (y - by) * 12 + (m - bm) - (d < bd ? 1 : 0)
  return { years: Math.floor(months / 12), months: months % 12 }
}

// ---------- doctor's summary ----------

export function summary(data, from, to, today) {
  const inside = (date) => from <= date && date <= to
  const count = { given: 0, skipped: 0, paused: 0, missing: 0 }
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const status = dayStatus(data, day, today)
    if (status in count) count[status] += 1
  }
  const records = currentRecords(data)
    .filter((r) => inside(r.forDate))
    .sort((a, b) => `${a.forDate}${a.time ?? ''}`.localeCompare(`${b.forDate}${b.time ?? ''}`))
  // The entry in force on the first day, and the changes after it.
  const inPeriod = (list) => [...list.filter((x) => x.from <= from).slice(-1), ...list.filter((x) => from < x.from && x.from <= to)]
  return {
    ...count,
    withProblems: records.filter((r) => r.problems.length).length,
    outside: records.filter((r) => outsideWindow(data, r)).length,
    doses: inPeriod(data.settings.doses),
    times: inPeriod(timesOf(data)),
    records,
    measurements: sortedMeasurements(data).filter((m) => inside(m.date)),
  }
}

// ---------- JSON file ----------

export function exportJson(data, now) {
  const stamp = now.toISOString()
  const out = { ...withSettings(data, { lastBackupAt: stamp }), exportedAt: stamp }
  return { fileName: `catatan-suntik-${localDate(now)}.json`, text: JSON.stringify(out, null, 2), data: out }
}

const isText = (v) => typeof v === 'string'
const isStamp = (v) => isText(v) && !Number.isNaN(Date.parse(v))
const orNull = (check) => (v) => v === null || check(v)
const ANY_TIME = new Date(9999, 0, 1) // imported dates are checked for shape, not against this phone's clock

function hasGoodContent(d) {
  const s = d.settings
  const uniqueIds = (list) => list.every((x) => isText(x.id) && x.id) && new Set(list.map((x) => x.id)).size === list.length
  const entries = [...d.records, ...d.measurements]
  // Rebuilding the pauses one by one makes setPause report any overlap or repeated start.
  const pauses = s.pauses.reduce((acc, p) => setPause(acc, p), emptyData()).settings.pauses
  return isText(s.childName) && orNull(isDate)(s.birthDate) && orNull(isDate)(s.startDate) && orNull(isStamp)(s.lastBackupAt)
    && s.doses.every((x) => isDate(x.from) && isPositive(x.dose) && UNITS.includes(x.unit) && isText(x.reason))
    && new Set(s.doses.map((x) => x.from)).size === s.doses.length
    && s.times.every((x) => isDate(x.from) && isTime(x.time) && isText(x.reason))
    && new Set(s.times.map((x) => x.from)).size === s.times.length
    && s.pauses.every((p) => isDate(p.from) && orNull(isDate)(p.to) && isText(p.reason)) && pauses.length === s.pauses.length
    && uniqueIds(d.records) && uniqueIds(d.measurements)
    && entries.every((x) => isText(x.note) && isStamp(x.updatedAt))
    && d.records.every((r) => ['given', 'skipped'].includes(r.status) && Array.isArray(r.problems) && !validateInjection(r, ANY_TIME).length)
    && d.measurements.every((m) => !validateMeasurement(m, ANY_TIME).length)
}

export function parseImport(text) {
  const fail = (error) => ({ ok: false, error })
  let data
  try { data = JSON.parse(text) } catch { return fail('json') }
  if (data?.app !== 'catatan-suntik') return fail('app')
  if (data.version !== 1) return fail('version')
  // A missing list or a wrong type makes the checks throw, which also means bad content.
  // Files from before usual times existed have no times.
  try {
    if (data.settings.times === undefined) data.settings.times = []
    return hasGoodContent(data) ? { ok: true, data } : fail('content')
  } catch { return fail('content') }
}

const BACKUP_DAYS = 14
export function needsBackup(data, now) {
  const stamps = [...data.records, ...data.measurements].map((x) => x.updatedAt).sort()
  const last = data.settings.lastBackupAt
  if (!stamps.length || (last && stamps.at(-1) <= last)) return false
  return now - new Date(last ?? stamps[0]) >= BACKUP_DAYS * 86400000
}
