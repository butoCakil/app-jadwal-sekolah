# Rilis di jadwal.smknbansari.sch.id

Panduan memindahkan aplikasi dari `butocakil.github.io/app-jadwal-sekolah/` ke `jadwal.smknbansari.sch.id`.
Hosting tetap GitHub Pages; yang berubah hanya alamat (DNS) dan satu isian di setelan GitHub.
Cara ini dipilih Benny pada 10 Des 2026 (bukan hosting cPanel lewat FTP).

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

Bila `smknbansari.sch.id` tidak ada di Zone Editor, DNS-nya dikelola di tempat lain (mis. panel sch.id/registrar).
Langkah B2 dan B3 sama, tetapi dikerjakan di panel itu.

### B2. Hapus yang bentrok

Satu nama tidak boleh punya CNAME bersama A/AAAA. Hapus hanya baris untuk nama `jadwal` persis:

| Jenis | Nama | Tindakan |
| --- | --- | --- |
| A | `jadwal.smknbansari.sch.id.` | Hapus |
| AAAA | `jadwal.smknbansari.sch.id.` | Hapus (bila ada) |
| CNAME lama | `jadwal.smknbansari.sch.id.` | Ubah nilainya (lihat B3), jangan buat yang kedua |

Karena `jadwal` terdaftar sebagai subdomain di menu **Domains** (Document Root `/public_html/jadwal`), hapus lewat menu itu
(Domains › Manage › Remove Domain) setelah folder `/public_html/jadwal` dicadangkan (File Manager › Compress › unduh). Hapus lewat Domains (cPanel ikut menghapus A record-nya;
folder berkasnya biasanya tidak ikut terhapus, tetapi cadangkan dulu). Jangan menghapus record lain, terutama yang
untuk `smknbansari.sch.id.` sendiri, `www`, `mail`, MX, dan TXT milik domain utama.

### B3. Tambahkan

| Jenis | Nama | Nilai / Record | TTL |
| --- | --- | --- | --- |
| CNAME | `jadwal` (cPanel melengkapi menjadi `jadwal.smknbansari.sch.id.`) | `butocakil.github.io` | 300 selama peralihan, boleh dinaikkan ke 14400 setelah beres |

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
