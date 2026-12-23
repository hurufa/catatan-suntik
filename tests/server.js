// Purpose: small static server for development and browser tests. It serves the app under
// /catatan-suntik/, the same path as GitHub Pages.
// Run: npm start, then open http://localhost:4173/catatan-suntik/
// Another folder or port: node tests/server.js FOLDER PORT
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url))
const port = Number(process.argv[3] ?? 4173)
const base = '/catatan-suntik/'
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  try {
    if (!path.startsWith(base)) throw new Error('outside the app')
    const file = normalize(path.slice(base.length) || 'index.html')
    if (file.startsWith('..')) throw new Error('outside the folder')
    const body = await readFile(join(root, file))
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
    res.end(body)
  } catch {
    res.writeHead(404).end('Not found')
  }
}).listen(port, () => console.log(`http://localhost:${port}${base}`))
