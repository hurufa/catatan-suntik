// Purpose: the guide for putting the app on the home screen of an Android phone or iPhone.
// Run: imported by the first-open and Pengaturan screens.
import { t } from './lang.js'
import { button, h } from './dom.js'
import { openInfo, toast } from './popups.js'

const LATER = 'catatan-suntik:pasang' // its own key, so it is never part of the records or the JSON file
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
// An iPad calls itself a Mac, but only the iPad has a touch screen.
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

// Chrome offers its own install window through this event. The offer can come late and works once.
let offer = null
const showOffer = () => document.querySelectorAll('.install-now').forEach((b) => { b.hidden = !offer })
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  offer = event
  showOffer()
})
addEventListener('appinstalled', () => {
  offer = null
  document.querySelectorAll('.install').forEach((card) => card.remove())
  toast(t('Aplikasi terpasang. Buka Suntik dari layar utama.'))
})

const steps = (...items) => h('ol', {}, items.map((item) => h('li', {}, item)))
const android = (open) => h('details', { open }, h('summary', {}, 'Android'), steps(
  t('Buka halaman ini di Chrome.'),
  t('Ketuk menu tiga titik di kanan atas.'),
  t('Pilih "Instal dan buat pintasan", lalu "Instal". Di Chrome versi lama, pilih "Instal aplikasi" atau "Tambahkan ke layar utama".'),
  t('Buka Suntik dari layar utama.')))
const apple = (open) => h('details', { open }, h('summary', {}, 'iPhone'), steps(
  t('Buka halaman ini di Safari.'),
  t('Ketuk tombol Bagikan, kotak dengan panah ke atas. Jika tidak terlihat, ketuk dulu tombol menu di samping alamat.'),
  t('Gulir ke bawah, lalu ketuk "Tambah ke Layar Utama".'),
  t('Nyalakan "Buka sebagai App Web", lalu ketuk "Tambah".'),
  t('Buka Suntik dari layar utama, baru isi data.')),
h('p', { class: 'help' }, t('Data di Safari tidak ikut pindah ke aplikasi. Jika sudah mengisi data di Safari, unduh JSON di Pengaturan, lalu impor di aplikasi.')))

const openGuide = () => openInfo(t('Pasang di HP'), isApple ? [apple(true), android(false)] : [android(true), apple(false)])

// The card with the guide, or null inside the installed app. On first open it can be put away with "Nanti".
export function installCard({ first = false } = {}) {
  if (installed || (first && localStorage.getItem(LATER))) return null
  const now = button(t('Pasang'), async () => {
    const current = offer
    offer = null
    showOffer()
    await current?.prompt()
  })
  now.classList.add('install-now')
  now.hidden = !offer
  const later = first && button(t('Nanti'), () => {
    try { localStorage.setItem(LATER, 'nanti') } catch { /* it is only shown again next time */ }
    card.remove()
    document.querySelector('main h1')?.focus({ preventScroll: true })
  })
  const card = h('section', { class: 'card install', 'aria-label': t('Pasang di HP') },
    h('h2', {}, t('Pasang di HP')),
    h('p', {}, isApple ? t('Pasang dulu sebelum mengisi data. Data di Safari tidak ikut pindah ke aplikasi.') : t('Buka langsung dari layar utama, juga tanpa internet.')),
    h('div', { class: 'actions' }, now, button(t('Cara memasang'), openGuide), later))
  return card
}
