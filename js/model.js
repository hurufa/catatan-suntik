// Purpose: data rules for the injection diary. No browser calls, so Node can test it.
// Run: imported by the screens in js/; tests run with `npm test`.
// Every function returns new data and leaves its input unchanged.

export const SITES = ['thigh', 'abdomen', 'buttock', 'arm'].flatMap((s) => [`${s}-left`, `${s}-right`])
export const PROBLEMS = ['leak', 'incomplete', 'bruise', 'other']
export const UNITS = ['mg', 'IU']
const LATE_UNTIL = '04:00' // before this time an injection may belong to yesterday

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
  settings: { childName: '', birthDate: null, startDate: null, doses: [], pauses: [], lastBackupAt: null },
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

// ---------- injections ----------

export const injectionsOn = (data, date) => data.records.filter((r) => r.status === 'given' && r.forDate === date)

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
  return time < LATE_UNTIL && start !== null && yesterday >= start && !injectionsOn(data, yesterday).length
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
