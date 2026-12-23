// Purpose: keeps the app files on the phone, so the app opens without a connection.
// It never touches the diary, which is in localStorage, or caches of other sites on the same address.
// Run: registered by js/app.js. After changing any app file, run `npm run stamp`.
const VERSION = '01e7978493'
const FILES = [
  './',
  'css/style.css',
  'fonts/jetbrains-mono-400.woff2',
  'fonts/jetbrains-mono-500.woff2',
  'fonts/jetbrains-mono-700.woff2',
  'fonts/pixelify-sans-400.woff2',
  'fonts/pixelify-sans-700.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/app.js',
  'js/backup.js',
  'js/dom.js',
  'js/en.js',
  'js/form-injection.js',
  'js/install.js',
  'js/lang.js',
  'js/model.js',
  'js/popups.js',
  'js/storage.js',
  'js/text.js',
  'js/theme.js',
  'js/view-growth.js',
  'js/view-history.js',
  'js/view-settings.js',
  'js/view-setup.js',
  'js/view-summary.js',
  'js/view-today.js',
  'manifest.webmanifest',
]
const PREFIX = 'catatan-suntik-'
const CACHE = PREFIX + VERSION

self.addEventListener('install', (event) => {
  // "reload" skips the browser's own cache, so a new version never mixes in old files.
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(event.request, { ignoreSearch: true }))
    .then((hit) => hit ?? fetch(event.request)))
})
