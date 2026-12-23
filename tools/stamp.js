// Purpose: writes the list of app files and a version made from their contents into sw.js,
// so phones fetch new files after every release.
// Run: npm run stamp
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)

export async function appFiles() {
  const inside = async (folder) => (await readdir(new URL(folder, root))).map((name) => `${folder}${name}`)
  return ['index.html', 'manifest.webmanifest', ...await inside('css/'), ...(await inside('fonts/')).filter((f) => f.endsWith('.woff2')), ...await inside('icons/'), ...await inside('js/')].sort()
}

export async function versionOf() {
  const hash = createHash('sha256')
  for (const file of await appFiles()) hash.update(file).update(await readFile(new URL(file, root)))
  return hash.digest('hex').slice(0, 10)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('sw.js', root)
  const list = ['./', ...await appFiles()].map((f) => `  '${f}',\n`).join('')
  const text = (await readFile(file, 'utf8'))
    .replace(/const FILES = \[[^\]]*\]/, `const FILES = [\n${list}]`)
    .replace(/const VERSION = '.*'/, `const VERSION = '${await versionOf()}'`)
  await writeFile(file, text)
}
