# Rilis ke subdomain sekolah lewat cPanel

Situs ini **statis** (HTML, JS, JSON, gambar): tidak butuh PHP, database, atau Node di server. Alamat memakai `#/…` sehingga tidak perlu aturan rewrite. Ukuran hasil build ±45 MB (±6.500 berkas, kebanyakan JSON kecil untuk API).

Contoh di bawah memakai `jadwal.smknbansari.sch.id`. Ganti bila alamatnya lain.

## 0. Yang perlu dicek dulu (jangan dilewati)

1. cPanel → **Domains** (atau **Subdomains**): cari baris `jadwal.smknbansari.sch.id` dan catat **Document Root**-nya (mis. `/home/akun/jadwal.smknbansari.sch.id`).
   - Kalau barisnya **sudah ada** (subdomain sekarang dipakai aplikasi jadwal lama): tidak ada perubahan DNS, cukup mengganti isi folder itu.
   - Kalau **belum ada**: klik **Create A New Domain/Subdomain**, isi `jadwal.smknbansari.sch.id`, biarkan Document Root bawaan, lalu cek DNS-nya mengarah ke server cPanel (zona DNS dikelola Pak Hariz; bila DNS di luar cPanel, minta record A atau CNAME ke server cPanel).
2. **Cadangkan aplikasi lama**: File Manager → buka Document Root → pilih semua → **Compress** (Zip) → unduh zip-nya. Simpan sampai rilis baru dipastikan jalan.

## 1. Cara rilis A (disarankan): otomatis lewat GitHub Actions + FTP

Setiap kali Anda menekan **Terapkan** (atau saya mendorong perubahan), GitHub membangun situs lalu mengunggah **hanya berkas yang berubah** ke cPanel. Tanpa ini, tombol Terapkan hanya memperbarui GitHub Pages, **bukan** situs di cPanel.

**Di cPanel**
1. **FTP Accounts** → buat akun, mis. `rilisjadwal@smknbansari.sch.id`, kata sandi kuat. Isi **Directory** dengan Document Root dari langkah 0 (akun jadi terkurung di folder itu saja).
2. Di daftar akun, klik **Configure FTP Client** dan catat **FTP Server** (mis. `ftp.smknbansari.sch.id` atau nama host server) dan username lengkapnya.

**Di GitHub** (repo `butoCakil/app-jadwal-sekolah` → Settings → Secrets and variables → Actions)
3. Tab **Secrets** → New repository secret: `FTP_SERVER` (host dari langkah 2), `FTP_USERNAME` (username lengkap), `FTP_PASSWORD`.
4. Tab **Variables** → New repository variable: `DEPLOY_CPANEL` = `true`. (Opsional `FTP_DIR` = `./`; isi hanya jika akun FTP tidak terkurung di Document Root.)

**Menjalankan**
5. Tab **Actions** → **Rilis ke cPanel (FTP)** → **Run workflow**. Rilis pertama mengunggah semua berkas dan bisa 10 sampai 30 menit; rilis berikutnya hanya yang berubah.
6. Bila gagal login/TLS: cek host dan username, dan pastikan server FTP mendukung FTPS (Explicit TLS). Bila hosting tidak mendukung FTPS, beri tahu saya; itu perlu satu baris diubah dan tidak saya ubah tanpa Anda tahu.

## 2. Cara rilis B (manual, tanpa GitHub Actions)

1. Di komputer yang punya Node 22: `npm ci` lalu `npm run build`.
2. Zip **isi** folder `dist` (bukan folder `dist` itu sendiri; `index.html` harus langsung di dalam zip).
3. cPanel File Manager → Document Root → hapus isi lama (lihat tabel di bawah) → **Upload** zip → klik kanan zip → **Extract**.
4. Ulangi tiap kali jadwal diterapkan. Itu sebabnya cara A lebih baik.

## 3. Apa yang dihapus, dipertahankan, ditambah

| Tindakan | Berkas/folder | Keterangan |
|---|---|---|
| **Hapus** | Semua berkas aplikasi lama di Document Root | Setelah zip cadangan ada di komputer Anda. Terutama `index.html` lama dan `.htaccess` lama (aturan rewrite lama bisa merusak situs baru). |
| **Pertahankan** | `.well-known/` | Dipakai AutoSSL untuk memperbarui sertifikat HTTPS. |
| **Pertahankan** | `cgi-bin/` (bila ada) | Bawaan cPanel. |
| **Tambah** | Seluruh isi `dist/`: `index.html`, `assets/`, `denah/`, `api/`, `terbit/`, `versi.json`, `sw.js`, `manifest.webmanifest`, ikon, dan `.htaccess` | Cara A mengunggahnya otomatis. `.htaccess` baru ikut dalam build. |
| **Jangan unggah** | `node_modules`, `src`, `data/admin`, `.git` | Tidak dibutuhkan dan `data/admin` adalah data kerja admin. |

`.htaccess` yang ikut build berisi tiga hal saja: izin baca JSON dari situs lain (CORS, supaya API bisa dipakai SIMbioTE), pengecualian cache untuk `index.html`, `sw.js`, `versi.json` (agar pengunjung selalu mendapat jadwal terbaru), dan kompresi. Bila server menampilkan error 500 setelah rilis, hapus `.htaccess` itu dulu; situs tetap jalan, hanya CORS API dan cache yang hilang.

## 4. HTTPS

cPanel → **SSL/TLS Status** → centang `jadwal.smknbansari.sch.id` → **Run AutoSSL**. Lalu cPanel → **Domains** → aktifkan **Force HTTPS Redirect** untuk subdomain itu. Aplikasi (PWA dan service worker) butuh HTTPS.

## 5. Pemeriksaan setelah rilis

- `https://jadwal.smknbansari.sch.id/` menampilkan jadwal (muat ulang keras: Ctrl+F5).
- `https://jadwal.smknbansari.sch.id/versi.json` terbuka dan isinya sama dengan versi di GitHub Pages.
- `https://jadwal.smknbansari.sch.id/api/v1/meta.json` terbuka; `/api/` menampilkan dokumentasi.
- `https://jadwal.smknbansari.sch.id/#/admin` terbuka.
- Di ponsel yang pernah membuka alamat lama, bila tampilan masih lama: tutup tab lalu buka lagi, atau hapus data situs.

## 6. Setelah pindah: hal yang ikut berubah

- **Draf admin tersimpan per alamat peramban.** Di alamat baru draf kosong. Tekan **⇅ Sinkron** (menarik dari GitHub) atau gunakan Ekspor/Impor JSON dari alamat lama.
- **Token GitHub** untuk Terapkan/Sinkron dimasukkan lagi di alamat baru.
- **Alamat API** untuk SIMbioTE dan TIM IT: `https://jadwal.smknbansari.sch.id/api/v1/` (sebelumnya `https://butocakil.github.io/app-jadwal-sekolah/api/v1/`). GitHub Pages tetap hidup sebagai cadangan.
- Tautan di dokumentasi lama (docs/API.md) masih menyebut alamat github.io; saya perbarui setelah situs baru terbukti jalan.
