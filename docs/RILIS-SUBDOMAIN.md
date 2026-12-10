# Rilis di jadwal.smknbansari.sch.id

Panduan memindahkan aplikasi dari `butocakil.github.io/app-jadwal-sekolah/` ke `jadwal.smknbansari.sch.id`.
Hosting tetap GitHub Pages; yang berubah hanya alamat (DNS) dan satu isian di setelan GitHub.
Cara ini dipilih Benny pada 10 Des 2026 (bukan hosting cPanel lewat FTP).

## Status: SUDAH TAYANG (10 Des 2026, ±12.54 WIB)

Remove Domain `jadwal` di cPanel, filter `jadwal` di Zone Editor kosong, CNAME `jadwal.smknbansari.sch.id.` →
`butocakil.github.io` TTL 300 ditambahkan, Custom domain di GitHub Pages: DNS check successful, Enforce HTTPS aktif.
Alamat lama dialihkan (302) ke `https://jadwal.smknbansari.sch.id/`. Sisa langkah: bagian D (admin impor JSON di alamat baru).
TTL boleh dinaikkan ke 14400 setelah stabil beberapa hari.

## Keadaan sebelum rilis (diperiksa 10 Des 2026)

- `https://jadwal.smknbansari.sch.id/` **sedang dipakai** aplikasi jadwal lama "Dev by HarizkaLab" (di hosting sekolah).
  Begitu DNS diubah, alamat itu menampilkan aplikasi baru dan aplikasi lama tidak bisa dibuka lagi di alamat tersebut.
- Aplikasi baru dan API sudah tayang di `https://butocakil.github.io/app-jadwal-sekolah/` (deploy GitHub Actions).
- Kode tidak perlu diubah: aplikasi memakai alamat relatif (`base: './'`), jadi jalan di akar domain. Karena deploy memakai
  GitHub Actions, berkas `CNAME` di repo **tidak diperlukan** (GitHub mengabaikannya); domain diisi di Settings › Pages.
- Isi DNS `jadwal` di cPanel belum terlihat dari sini. Jangan menghapus apa pun sebelum barisnya dicocokkan dengan bagian B.

## A. Persiapan (wajib, sebelum menyentuh DNS)

Data admin di peramban (draf, brankas token GitHub + PIN, kunci Gemini) tersimpan **per alamat situs**. Setelah domain baru
dipasang, alamat github.io dialihkan otomatis ke domain baru, sehingga data peramban di alamat lama tidak bisa dibuka lagi.

1. Di alamat lama (`butocakil.github.io/app-jadwal-sekolah/#/admin`): tekan **Sinkron** sampai berhasil, lalu **Terapkan**
   bila ada perubahan yang belum terbit.
2. Tekan **Ekspor JSON** dan **centang ikut brankas** (brankas tetap terenkripsi PIN). Simpan berkasnya di komputer.
   Berkas ini memuat draf, dataset tersimpan, pengaturan dan riwayat Asisten AI, serta brankas token GitHub + kunci Gemini.
3. Sebagai jaga-jaga, pastikan token GitHub (fine-grained, Contents: Read and write) dan kunci Gemini juga tersimpan di luar
   aplikasi. Bila tidak, token baru bisa dibuat kapan saja (Panduan › Menerbitkan ke halaman publik).
4. Sepakati dengan Pak Hariz: aplikasi lama HarizkaLab dihentikan, atau dipindah ke subdomain lain (mis. `jadwal-lama`).
   Folder aplikasi lama di hosting sebaiknya dicadangkan dulu.

## B. cPanel (Pak Hariz atau admin hosting)

### B1. Periksa dulu (jangan ubah apa pun)

Sudah diketahui (tangkapan layar Benny, 10 Des 2026): cPanel Niagahoster (srv169), menu **Domains** memuat
`jadwal.smknbansari.sch.id` dengan Document Root `/public_html/jadwal`, Not Redirected, Force HTTPS Off.
Menu Domains tidak menampilkan record DNS; record ada di **Zone Editor** (kotak **Search Tools** di kanan atas, ketik
`Zone Editor`; atau Tools › bagian Domains › Zone Editor).

1. cPanel › **Domains** (atau **Subdomains**): catat apakah `jadwal.smknbansari.sch.id` terdaftar dan foldernya (document root).
2. cPanel › **Zone Editor** › `smknbansari.sch.id` › **Manage** › ketik `jadwal` di kotak pencarian.
   Catat semua baris yang namanya `jadwal.smknbansari.sch.id.` atau berakhiran `.jadwal.smknbansari.sch.id.`
   (jenis A, AAAA, CNAME, TXT), beserta nilainya.
3. Di Zone Editor yang sama, cari baris jenis **CAA** untuk `smknbansari.sch.id.` (bila ada).
4. Kirim tangkapan layar hasil langkah 1 sampai 3 sebelum lanjut, supaya yang dihapus pasti benar.
   (Langkah 1 dan 2 sudah diterima 10 Des 2026; hasilnya dicatat di B2. Langkah 3, CAA, belum diperiksa.)

Bila `smknbansari.sch.id` tidak ada di Zone Editor, DNS-nya dikelola di tempat lain (mis. panel sch.id/registrar).
Langkah B2 dan B3 sama, tetapi dikerjakan di panel itu.

### B2. Hapus yang bentrok

**Isi zona saat ini** (Zone Editor, filter `jadwal`, tangkapan layar Benny 10 Des 2026): 31 baris, semua TTL 14400,
**belum ada CNAME**. Semuanya dibuat otomatis oleh cPanel ketika subdomain `jadwal` dibuat dulu:

| Kelompok | Nama | Jenis | Nilai |
| --- | --- | --- | --- |
| 1. Inti (WAJIB hilang) | `jadwal.smknbansari.sch.id.` | A | `194.163.41.110` |
| | `jadwal.smknbansari.sch.id.` | AAAA | `2a02:4780:3:c169::28` |
| | `jadwal.smknbansari.sch.id.` | TXT | `v=spf1 +a +mx +ip4:194.163.41.101 include:relay.mailchannels.net ~all` |
| 2. www (WAJIB hilang) | `www.jadwal.smknbansari.sch.id.` | A | `194.163.41.110` |
| | `www.jadwal.smknbansari.sch.id.` | AAAA | `2a02:4780:3:c169::28` |
| 3. Layanan cPanel (sisa, boleh hilang) | `whm`, `autoconfig`, `autodiscover`, `webmail`, `cpcontacts`, `webdisk`, `cpcalendars`, `cpanel` + `.jadwal.smknbansari.sch.id.` | A dan AAAA | `194.163.41.110` / `2a02:4780:3:c169::28` (16 baris) |
| 4. Surel/kalender (sisa, boleh hilang) | `default._domainkey.jadwal…` | TXT | DKIM `v=DKIM1; k=rsa; p=…` |
| | `_caldav._tcp.jadwal…`, `_carddav._tcp.jadwal…` | SRV + TXT | `0 0 2079 jadwal.smknbansari.sch.id` / `path=/` |
| | `_caldavs._tcp.jadwal…`, `_carddavs._tcp.jadwal…` | SRV + TXT | `0 0 2080 jadwal.smknbansari.sch.id` / `path=/` |
| | `_autodiscover._tcp.jadwal…` | SRV | `0 0 443 cpanelemaildiscovery.cpanel.net` |

Alasan kelompok 1 wajib hilang: nama yang memakai CNAME tidak boleh punya record lain (A, AAAA, maupun TXT).
AAAA yang tertinggal juga membuat pengunjung IPv6 tetap dibawa ke server lama. Kelompok 2 wajib hilang agar
`www.jadwal` tidak lagi membuka aplikasi lama. Kelompok 3 dan 4 hanya melayani surel/cPanel untuk alamat
`@jadwal.smknbansari.sch.id`; setelah pindah tidak dipakai lagi. Surel domain utama (`@smknbansari.sch.id`) **tidak** terpengaruh.

**Cara yang disarankan (satu langkah membersihkan semuanya):**

1. Cadangkan folder `/public_html/jadwal` (File Manager › klik kanan folder › Compress › unduh .zip).
2. cPanel › **Domains** › baris `jadwal.smknbansari.sch.id` › **Manage** › **Remove Domain** › konfirmasi.
   cPanel menghapus subdomain beserta record DNS yang dulu ia buat. Folder berkas biasanya tidak ikut terhapus.
3. Buka lagi **Zone Editor** › `smknbansari.sch.id` › **Manage** › ketik `jadwal` di pencarian.
   Hasil yang diharapkan: **kosong**. Bila masih ada baris yang tersisa, hapus manual (tombol **Delete** di baris itu),
   dengan urutan prioritas: kelompok 1, lalu kelompok 2, lalu sisanya.

Jangan menghapus baris yang namanya tidak mengandung `jadwal`, terutama `smknbansari.sch.id.`, `www.smknbansari.sch.id.`,
`mail`, MX, dan TXT domain utama.

### B3. Tambahkan

| Jenis | Nama | Nilai / Record | TTL |
| --- | --- | --- | --- |
| CNAME | `jadwal` (cPanel melengkapi menjadi `jadwal.smknbansari.sch.id.`) | `butocakil.github.io` | 300 selama peralihan, boleh dinaikkan ke 14400 setelah beres |

Tambahkan **setelah** pencarian `jadwal` di Zone Editor kosong (B2 langkah 3). Klik **+ Add Record** (panah di sampingnya) ›
pilih **Add "CNAME" Record**, isi Name `jadwal`, CNAME `butocakil.github.io`, lalu Save.

`www.jadwal` sengaja **tidak** dibuat. Bila kelak dibutuhkan, tambahkan CNAME `www.jadwal` → `butocakil.github.io`; GitHub akan
mengalihkannya ke `jadwal.smknbansari.sch.id`.

Catatan: nilai hanya `butocakil.github.io`, **tanpa** `/app-jadwal-sekolah`, tanpa `https://`.

Bila ada CAA (B1 langkah 3) yang membatasi penerbit sertifikat, tambahkan satu baris CAA
`smknbansari.sch.id.` · `0 issue "letsencrypt.org"` agar GitHub bisa membuat sertifikat HTTPS. Bila tidak ada CAA, lewati.

## C. GitHub (Benny)

1. Repo **app-jadwal-sekolah** › **Settings** › **Pages** › **Custom domain**: isi `jadwal.smknbansari.sch.id` › **Save**.
2. Tunggu pemeriksaan DNS hijau (menit sampai beberapa jam, tergantung TTL lama).
3. Centang **Enforce HTTPS** begitu bisa dicentang (sertifikat dibuat otomatis, bisa sampai 1 jam).
4. Disarankan: akun GitHub › **Settings** › **Pages** › **Add a domain** › `smknbansari.sch.id`. GitHub memberi satu record
   **TXT** (nama dan nilai persis tertera di layar) untuk ditambahkan di Zone Editor, lalu tekan **Verify**.
   Ini mencegah orang lain memakai subdomain sekolah di GitHub bila suatu saat setelan Pages terlepas.

## D. Periksa setelah rilis

1. `https://jadwal.smknbansari.sch.id/` menampilkan aplikasi baru (gembok HTTPS aktif).
2. `https://jadwal.smknbansari.sch.id/api/v1/meta.json` tampil, `idTerbit` sama dengan di alamat lama.
3. `https://butocakil.github.io/app-jadwal-sekolah/` otomatis pindah ke domain baru.
4. Admin: buka `https://jadwal.smknbansari.sch.id/#/admin`, **Impor JSON** berkas dari A2 (brankas ikut pulih, buka dengan
   PIN yang sama), lalu **Sinkron** untuk memastikan sama dengan repo. Tanpa berkas itu: isi lagi token GitHub + PIN di
   **Terapkan**, kunci Gemini di Asisten, lalu Sinkron › **Ambil semua dari GitHub**.
5. Pengunjung yang pernah memasang aplikasi (PWA) dari alamat lama perlu memasang ulang dari alamat baru.

## E. Bila perlu kembali

Hapus Custom domain di Settings › Pages (aplikasi kembali ke alamat github.io), lalu kembalikan record `jadwal` lama di
Zone Editor sesuai catatan B1.
