// Purpose: keep the diary in this browser's localStorage. The key is shared with nothing else,
// because other sites on the same github.io address use the same storage.
// Run: imported by js/app.js; tests run with `npm test`.
import { parseImport } from './model.js'

export const KEY = 'catatan-suntik:data'

export function load(storage) {
  const raw = storage.getItem(KEY)
  if (raw === null) return { state: 'empty', data: null, raw }
  const result = parseImport(raw)
  return result.ok ? { state: 'ok', data: result.data, raw } : { state: 'corrupt', data: null, raw }
}

export function save(storage, data) {
  try {
    storage.setItem(KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

// Asks the browser not to clear the data when space runs low. The browser may refuse.
export async function askPersistent() {
  try { return await navigator.storage.persisted() || await navigator.storage.persist() } catch { return false }
}
