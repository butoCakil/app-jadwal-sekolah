# Blueprint: app jadwal untuk sekolah lain

Status: **rencana, belum dikerjakan.** Keputusan Benny (11 Des 2026): aplikasi dipakai dan diluncurkan dulu di SMK Negeri Bansari. Pekerjaan multi-sekolah baru dimulai bila ada sekolah lain yang berminat. Dokumen ini mencatat hasil audit (commit `b9cdd54`) dan urutan kerjanya.

## 1. Kesimpulan audit

Mesin aplikasi (solver, grid, kalender, aturan ruang, halaman publik, API) tidak bergantung pada SMK Negeri Bansari. Yang mengikat adalah **alamat repo tujuan**, **data awal**, dan **teks/kode khusus Bansari** yang masih tertulis di kode. Repo ini sekarang **belum bisa** langsung di-fork lalu dipakai sekolah lain.

## 2. Temuan

### 2a. Penghalang utama (wajib dibereskan)

| Temuan | Lokasi | Akibat di repo sekolah lain |
|---|---|---|
| Repo tujuan dikunci `butoCakil/app-jadwal-sekolah` | `src/terbit/github.ts` (`TARGET_BAWAAN`, `TARGET_ADMIN`), `src/ai/sinkronAi.ts` (`TARGET_AI`), teks di `src/ui/terapkan.ts`, `src/ui/sinkron.ts` | Terapkan, Sinkron, dan sinkron riwayat AI menulis ke repo Benny, sehingga gagal |
| Data awal = data Bansari | `src/ui/app.ts` (`proyekSekolah()` bila draf kosong), `src/model/sekolahData.ts`, `src/ui/bawaan.ts` (Kembalikan ke bawaan), `src/ui/dataset.ts` (`DAFTAR_DATA`) | Admin baru langsung melihat 62 guru dan 30 rombel Bansari |
| Data Bansari tersimpan di repo (±5 MB) | `data/sekolah/*`, `data/admin/proyek.json`, `data/admin/ai.json` (riwayat chat asisten), `data/terbit/jadwal.json`, `public/denah/siteplan-2026.jpg`, `test/fixtures/*` | Ikut tersalin; fork juga membawa seluruh riwayat commit |
| Tes bergantung pada data Bansari | ±58 dari 79 berkas di `test/` membaca `data/sekolah`, `data/admin`, `data/terbit`, atau fixture | Bila data dihapus, `npm test` di workflow gagal dan situs tidak terbit |
| Tidak ada berkas LICENSE | akar repo | Secara hukum orang lain belum boleh memakai kodenya |

### 2b. Teks "SMK Negeri Bansari" yang belum mengikuti Identitas

Identitas (nama sekolah, nama aplikasi, logo, favicon) sudah bisa diatur di Master Data, tetapi tempat-tempat ini masih menulis nama sekolah langsung:

- `index.html` (`<title>`), `public/manifest.webmanifest`, `package.json` (description)
- `src/model/identitas.ts` (`SEKOLAH_BAWAAN`)
- `src/publik/halaman.ts` (kaki halaman: "TIM Kurikulum SMK Negeri Bansari")
- `src/publik/pdf/penulis.ts` (identitas bawaan dan `/Producer` PDF)
- `src/ui/denahHtml.ts` (teks alt gambar denah)
- `src/ai/prompt.ts` (`INSTRUKSI_SISTEM`: "asisten penyusun jadwal pelajaran SMK Negeri Bansari")
- `public/api/index.html` (judul, contoh kode, domain `jadwal.smknbansari.sch.id`, tautan docs ke repo Benny), `src/api/bangun.ts` (`NAMA_API`, tautan `dokumentasi`)
- Penanda format berkas: `jadwal-smkn-bansari` (`src/terbit/format.ts`), `-admin` (`src/sinkron/format.ts`), `-cadangan` (`src/io/cadangan.ts`), `-ai` (`src/ai/percakapan.ts`). Ini aman dibiarkan sebagai nama format, tetapi bila diganti harus tetap membaca format lama.
- Nama proyek di pembangun data: `src/model/bangunData.ts`, `src/model/bangunTahun.ts`

### 2c. Kode dan data khusus Bansari di dalam kode

- `src/model/sekolah.ts`: `KODE_GURU` (kode 3 huruf guru Bansari, dipakai Impor Excel), daftar ruang per jurusan TE/DKV/AT.
- `src/model/ruangSekolah.ts`: 42 ruang site plan 2026, dipanggil tombol "Ruang menurut site plan 2026" di Master Data (`src/ui/master.ts`, `src/ui/dataset.ts`).
- `src/model/kategoriMapel.ts`: kode mapel yang dikenali sebagai Normatif/Adaptif/jurusan AT, DKV, TE.
- `src/ui/master.ts`: rombel baru berjurusan bawaan `'TE'`.
- `src/io/imporAsc.ts`: pemetaan `kk.AT`, `kk.DKV` ke nama jurusan.
- `src/model/skema.ts`: skema 11/10/9 dari poster Bansari (hanya contoh awal, bisa diubah di UI).
- `src/model/denah.ts`: gambar denah tetap `denah/siteplan-2026.jpg` dan rasionya; belum bisa diunggah lewat UI.
- `src/panduan/isi.ts`: contoh di Panduan/Q&A memakai kelas, guru, dan ruang Bansari (wajar, tetapi perlu versi umum).
- Zona waktu `Asia/Jakarta` / "WIB" di `src/api/bangun.ts`, `src/ui/terapkan.ts`, `src/ui/sinkron.ts`, `src/publik/halaman.ts` (cocok untuk sekolah WIB saja).

### 2d. Batasan model data

- **Tingkat dikunci X/XI/XII**: 45 kemunculan di 18 berkas `src/` (mis. `src/model/tipe.ts`, `src/ui/beban.ts`, `src/ui/master.ts`, `src/publik/pemilih.ts`, `src/ai/instruksi.ts`, `src/io/imporTugas.ts`). SMA/SMK bisa, SMP/SD belum.
- Impor Excel mengikuti format sheet "PEMBAGIAN TUGAS" Bansari (`src/io/imporTugas.ts`).

### 2e. Yang sudah bisa diatur lewat aplikasi

Nama sekolah dan aplikasi, logo, favicon, guru, mapel dan elemen, kategori mapel, rombel, ruang (jenis, kategori, ikut dijadwalkan), skema jam, skema mingguan, 5 atau 6 hari kerja, kalender dan kegiatan, semua aturan ruang (matriks), serta pengaturan dan kunci asisten AI (disimpan di browser). Domain aman karena tidak ada berkas `CNAME` di repo (domain diatur di Settings > Pages).

## 3. Pendekatan yang disarankan: template repo

- Jadikan repo ini (atau repo turunan yang bersih) **template repo** di GitHub. Dengan "Use this template", sekolah lain mendapat repo baru dengan satu commit, **tanpa riwayat** yang memuat data Bansari, dan tanpa ikatan fork.
- Kode inti tetap satu. Data Bansari tidak dikirim bersama template: pindahkan ke `test/fixtures` (untuk tes) atau ke repo/cabang data terpisah.
- Perbaikan dari repo induk bisa diambil sekolah lain secara manual (salin rilis) atau lewat panduan "tarik pembaruan".

## 4. Paket pekerjaan

### Paket dasar (±1 hari kerja)

Urutan:

1. **Repo tujuan otomatis**: `TARGET_*` dibaca dari alamat situs (`<pemilik>.github.io/<repo>/`) dengan cadangan berkas konfigurasi (mis. `sekolah.config.json`: pemilik, repo, cabang, domain) atau isian di Master Data > Identitas. Teks di Terapkan/Sinkron ikut nilai itu.
2. **Nama dari Identitas**: semua tempat di 2b memakai `identitasEfektif()`; `SEKOLAH_BAWAAN` menjadi netral (mis. "Nama Sekolah"); `index.html`/manifest diisi saat build dari konfigurasi; halaman API membaca nama dari `meta.json`.
3. **Data awal kosong**: `proyekKosong()` (skema contoh, tanpa guru/rombel) sebagai bawaan; data Bansari hanya dimuat bila konfigurasi menyebutnya (mis. `dataAwal: "bansari"`).
4. **Pisahkan data Bansari dari tes**: tes membaca fixture di `test/fixtures/`, bukan `data/sekolah`/`data/admin`/`data/terbit`, sehingga template tanpa data tetap lulus tes.
5. **Kode khusus Bansari** (2c) dipindah ke modul data sekolah yang opsional (mis. `data/sekolah/bansari/`), bukan ke kode inti. Jurusan bawaan rombel baru = jurusan rombel terakhir atau kosong.
6. **LICENSE** (pilihan Benny, mis. MIT atau lisensi yang membatasi pemakaian komersial).
7. **Panduan pasang** `docs/PASANG-SEKOLAH-BARU.md`: Use this template, Settings > Pages (Source: GitHub Actions), aktifkan Actions, buat token fine-grained (Contents: read/write untuk repo itu saja), masuk Admin, isi Identitas, impor Excel atau isi Master Data, Terapkan. Opsional: domain sekolah (CNAME).

### Paket tambahan (±1–2 hari kerja)

8. **Wizard awal** saat data kosong: nama sekolah, logo, jenjang, hari kerja, skema jam, impor Excel/aSc.
9. **Unggah denah** lewat Master Data (disimpan seperti logo atau sebagai berkas di repo saat Terapkan).
10. **Tingkat bisa diatur** (daftar tingkat di Master Data, mis. VII–IX, I–VI); ganti 45 kemunculan `'X' | 'XI' | 'XII'`.
11. **Zona waktu** dari konfigurasi (WIB/WITA/WIT).
12. **Panduan umum**: contoh di `src/panduan/isi.ts` memakai data contoh fiktif, bukan Bansari.
13. Impor Excel yang lebih umum (pemetaan kolom), bila format sekolah lain berbeda.

Perkiraan di atas adalah waktu kerja Claude di thread proyek, belum termasuk uji oleh Benny.

## 5. Aturan pengembangan mulai sekarang (agar hardcode tidak bertambah)

1. Jangan menulis nama sekolah, domain, nama pemilik/repo GitHub, atau zona waktu langsung di kode. Pakai `identitasEfektif()` atau konfigurasi; untuk teks yang dibangun saat build, ambil dari data terbit.
2. Jangan menambah kode guru, mapel, ruang, jurusan, atau gedung Bansari ke kode inti. Bila perlu data bawaan, letakkan di `data/` dan bacanya lewat Master Data.
3. Tes baru memakai fixture di `test/fixtures/` (atau data contoh fiktif), bukan langsung `data/sekolah`, `data/admin`, atau `data/terbit`.
4. Contoh di Panduan, prompt AI, dan halaman API boleh menyebut contoh kelas/guru, tetapi kalimat identitas ("SMK Negeri Bansari") harus dari Identitas.
5. Daftar tingkat baru jangan menambah literal `'X' | 'XI' | 'XII'`; pakai satu konstanta bersama sampai tingkat bisa diatur.
6. Setiap kali menambah hal khusus Bansari yang tak terhindarkan, catat di bagian 2 dokumen ini.
