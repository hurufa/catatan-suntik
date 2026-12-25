<!-- Purpose: guide for using and developing the app. Run: see "Pengembangan". -->
# Catatan Suntik

Aplikasi web untuk mencatat suntikan harian, tinggi, dan berat anak. Aplikasi bisa dipasang di Android dan iPhone, dan tetap terbuka tanpa internet setelah dibuka sekali. Semua data tersimpan di HP, tidak dikirim ke server.

Aplikasi ini hanya mencatat. Dosis, jeda, dan suntikan yang terlewat tetap mengikuti petunjuk dokter.

## Memasang

Alamat aplikasi: https://hurufa.github.io/catatan-suntik/

**Android (Chrome):** buka alamat aplikasi, ketuk menu tiga titik, pilih "Instal dan buat pintasan", lalu "Instal". Di versi lama namanya "Instal aplikasi" atau "Tambahkan ke layar utama".

**iPhone (Safari):** buka alamat aplikasi, ketuk tombol Bagikan, pilih "Tambah ke Layar Utama", nyalakan "Buka sebagai App Web", lalu ketuk "Tambah". Isi data dari ikon di layar utama, bukan dari Safari, karena penyimpanan keduanya terpisah.

Petunjuk yang sama ada di halaman pertama dan di Pengaturan.

## Jam suntik

Jam suntikan pertama menjadi jam suntik, dan suntikan berikutnya boleh 1 jam sebelum atau sesudahnya. Jika dokter mengubahnya, ketuk "Ubah jam suntik" di Pengaturan. Jam baru berlaku mulai tanggal yang diisi, jadi catatan lama tetap dinilai dengan jam lama.

Aplikasi bertanya dulu jika jamnya di luar rentang itu, atau jika jam suntik bukan malam hari (18.00 sampai 04.00). Catatan tetap bisa disimpan, lalu ditandai di Riwayat dan di ringkasan untuk dokter.

## Mode gelap

Aplikasi mengikuti pengaturan HP. Tombol di kanan atas menggantinya, dan pilihannya diingat di HP itu.

## Bahasa

Aplikasi mulai dalam bahasa HP: Inggris jika HP berbahasa Inggris, selain itu Indonesia. Tombol ID/EN di kanan atas menggantinya, dan pilihannya diingat di HP itu. Catatan dan file JSON sama di kedua bahasa. Teks yang diketik sendiri tidak diterjemahkan.

## Mencadangkan dan memulihkan

1. Buka Pengaturan, lalu ketuk "Unduh JSON". Simpan file itu di luar HP juga.
2. Untuk memulihkan, buka Pengaturan atau halaman awal, lalu ketuk "Impor JSON" dan pilih file tadi.

Impor mengganti semua data di HP tersebut. File JSON tidak dikunci dengan sandi. Data bisa hilang jika data situs di browser dihapus atau aplikasi dicopot, jadi cadangkan secara rutin.

## Menghapus semua data

Buka Pengaturan, ketuk "Hapus semua data" di bagian bawah, lalu ketik HAPUS. Aplikasi kembali kosong seperti baru dipasang.

## Memakai di HP kedua

Kirim alamat aplikasi dan file JSON, lalu impor file itu di HP kedua. Setelah itu kedua HP punya salinan yang terpisah. Mencatatlah di satu HP saja, supaya riwayatnya tidak berbeda.

WhatsApp bisa ikut mencadangkan file kiriman ke Google Drive atau iCloud. Aktifkan cadangan terenkripsi end-to-end di WhatsApp kedua HP sebelum mengirim file.

## Pengembangan

HTML, CSS, dan JavaScript tanpa framework. Node.js 22 hanya diperlukan untuk pengujian.

```
npm install
npx playwright install chromium
npm start        # http://localhost:4173/catatan-suntik/
npm test         # aturan data
npm run e2e      # pengujian di browser
npm run stamp    # wajib setelah mengubah file aplikasi, sebelum rilis
```

| Folder | Isi |
|---|---|
| `js/model.js` | Aturan data, tanpa kode tampilan |
| `js/storage.js`, `js/backup.js` | Penyimpanan di HP dan file JSON |
| `js/lang.js`, `js/en.js`, `js/text.js` | Bahasa. Teks ditulis dalam bahasa Indonesia di dalam `t()`, versi Inggrisnya di `js/en.js` |
| `js/view-*.js`, `js/form-injection.js`, `js/popups.js` | Tampilan |
| `css/style.css`, `fonts/` | Tampilan M3 Expressive (Material 3 Expressive). Font Google Sans Flex, lisensi SIL OFL 1.1. Ikon Material Symbols (di `js/dom.js` dan `css/style.css`), lisensi Apache 2.0 |
| `sw.js`, `manifest.webmanifest`, `icons/` | Pemasangan dan pemakaian tanpa internet |
| `tests/`, `tools/` | Pengujian dan alat rilis |

Jangan menaruh data asli di kode, pengujian, atau commit.
