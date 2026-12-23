// Purpose: shared steps and made-up data for the browser tests.
// Run: used by the *.spec.js files through `npm run e2e`.
import { emptyData, saveInjection, setDose } from '../../js/model.js'

export const KEY = 'catatan-suntik:data'
export const NOW = '2026-12-23T19:30:00+08:00' // Wednesday

export function sample(startDate = '2026-12-21') {
  const data = emptyData()
  data.settings.childName = 'Anak Contoh'
  data.settings.startDate = startDate
  return setDose(data, { from: '2026-12-01', dose: 0.8, unit: 'mg', reason: '' })
}

export const given = (data, day, changes = {}) => saveInjection(data, {
  forDate: day, date: day, time: '19:00', status: 'given', dose: 0.8, unit: 'mg',
  site: 'thigh-left', problems: [], note: '', ...changes,
}, new Date(`${day}T19:00:00+08:00`))

// Opens the app at a fixed time, with saved data when given. The data is written once, so a reload keeps changes.
export async function open(page, data = null, now = NOW) {
  await page.clock.install({ time: new Date(now) })
  await page.addInitScript(([key, text]) => {
    if (text !== null && !sessionStorage.seeded) localStorage.setItem(key, text)
    sessionStorage.seeded = '1'
  }, [KEY, typeof data === 'string' || data === null ? data : JSON.stringify(data)])
  await page.goto('./')
}

export const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY)
