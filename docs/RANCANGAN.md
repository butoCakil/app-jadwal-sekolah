# Rancang Bangun — App Jadwal Sekolah (SMK Negeri Bansari)

Status: **disepakati 26 Nov 2026.** Tahap 1, 2, dan 4 (solver versi pertama) selesai; tahap 3 sebagian (impor Excel selesai; cetak belum). Data awal = jadwal reguler Gasal 2026/2027 dari aSc (lihat 11.5 dan 11.6).
Papan rancangan: Whiteboard "Rancang Bangun App Jadwal Sekolah" (claude.ai).

Prinsip utama: **mesin menjaga aturan, AI mengusulkan, admin menerapkan, publik melihat yang sudah diterapkan.**

---

## 1. Asal fitur

| Sumber | Yang diambil |
|---|---|
| `jadwal.smknbansari.sch.id` (HarizkaLab) | UI dan gaya (Tailwind, Inter, palet `#0d1e33` `#2347b8` `#157f6e` `#9b2665`), tab Grid / Conflict Inspector / Master Data, poster skema dengan edit durasi yang waktunya menyesuaikan otomatis, tampilan per guru / kelas / ruang, kartu slot, panel AI (prompt, contoh cepat, pratinjau, undo), modal cetak buku aSc (1 halaman per entitas), export/import JSON, simulasi bentrok |
| `jadwal-te.html` (milik Benny) | Model penugasan (beban → penempatan), tampungan (slot belum/tidak muat), pemeriksaan per sel (`check()`), periode (PKL per rombel), riwayat undo, export xlsx tanpa library |
| SIMBioTE (`superapp-te`) | Pola AI: rantai model utama + cadangan, multi-kunci, pembatasan RPM/RPD/TPM, pemilahan galat, antrean; "AI menafsirkan, kode yang mengeksekusi"; hanya data yang perlu yang dikirim ke AI |

### Perbaikan atas referensi HarizkaLab

1. Baris istirahat ditanam tetap setelah jam 4 dan 7. Pada skema 10, istirahat jatuh setelah jam 3 dan 6, jadi grid salah. → Grid digambar dari skema masing-masing hari.
2. Skema dipaksa tepat 3 dan semua hari dianggap 11 jam. → Jumlah template bebas; pola skema per hari per minggu.
3. Tidak ada model kebutuhan JP, sehingga gap tidak terlihat. → Ada lapisan **Beban** dan laporan sisa JP.
4. Drag & drop tanpa validasi; undo hanya untuk hasil AI. → Validasi sebelum drop, plus undo/redo untuk semua aksi.
5. AI menulis ulang seluruh jadwal dan API key dipanggil langsung dari browser publik. → AI hanya mengusulkan operasi yang divalidasi mesin; kunci tersimpan terenkripsi di perangkat admin.
6. Data disimpan di localStorage (sekitar 5 MB) dan deteksi bentrok O(n²). → IndexedDB dan indeks hunian (guru/rombel/ruang × hari × jam).

---

## 2. Arsitektur

```
Sumber data ─► Data (7 lapis) ─► Mesin (validator · solver · adaptor skema) ◄─ AI (usul operasi)
                                         │
                                         ▼
                     Admin (susun, uji) ──Terapkan──► Publik (versi terbit)
                                         │
                                         └─► Cetak · Export
```

- **Teknologi:** TypeScript + Vite, tanpa framework berat. Tailwind ikut di-build, bukan dari CDN, supaya bisa offline.
- **Dua keluaran build:**
  - situs GitHub Pages (halaman publik + mode admin)
  - **satu file HTML offline** (seperti `jadwal-te.html`) untuk dipakai tanpa internet
- **Penyimpanan kerja admin:** IndexedDB di perangkat admin (draf), plus export/import `.json` sebagai cadangan atau untuk pindah perangkat.
- **Penyimpanan terbit:** `data/terbit/jadwal.json` di repo ini. Halaman publik hanya membaca file ini.
- **Komputasi berat** (solver, validasi massal) berjalan di Web Worker supaya halaman tidak macet.

### Mode Publik dan Admin

| | Publik | Admin |
|---|---|---|
| Akses | Siapa saja, tanpa login | **Token GitHub + PIN** |
| Melihat | Versi terakhir yang **diterapkan** | Draf yang sedang dikerjakan + versi terbit |
| Mengubah | — | Semua |
| AI | — | Ya |

- **Terapkan** = admin menekan tombol, lalu aplikasi:
  1. memvalidasi (tidak boleh ada bentrok wajib yang belum diputuskan)
  2. membuat `jadwal.json` versi publik (tanpa data pribadi)
  3. melakukan commit ke repo lewat GitHub API dengan **token fine-grained** (izin *Contents: write* hanya untuk repo ini)
- Token dan kunci AI disimpan di perangkat admin, **terenkripsi dengan PIN** (WebCrypto AES-GCM). Tanpa PIN, keduanya tidak bisa dibuka.
- Selama admin mengotak-atik draf, publik tetap melihat versi terbit terakhir.

### Kebijakan data (repo publik)

- Yang terbit hanya: nama dan kode guru, rombel, mapel, ruang, skema, kalender, dan jadwal.
- **NIP dan tanggal lahir tidak pernah ikut terbit.** Parser Excel hanya mengambil baris pertama sel nama; sisanya dibuang saat import.
- Data contoh di repo (untuk demo/tes) berupa data fiktif.

---

## 3. Model data (7 lapis)

### 3.1 Master

- **Guru:** `id, nama, kodeTampil (A–Z, lalu AA–ZZ, otomatis, bisa diedit), mapelUtama[], catatan`
- **Mapel:** `id, nama, kode (≤3 huruf, otomatis, bisa diedit; mis. MTK, BI, ENG, PA), kategori (umum/kejuruan), induk?`
  - `induk` dipakai untuk **elemen/sub-mapel**: pada TE, DTE (kelas X) → DLE, DRE, TKB dan TAV (kelas XI-XII) → PRE, PMM, PSRT, PISAV, PISS; P4E adalah mata pelajaran pilihan (MPP). Bisa dipecah, digabung, atau dikurangi kapan saja.
- **Rombel:** `id, tingkat (X/XI/XII), jurusan (AT/DKV/TE), nomor, kode (mis. XI TE 2)`
- **Ruang:** `id, kode (B3, D1, S1, I1, K1, …), nama, jenis (teori/praktik/lab/lapangan), blok, kapasitas?`
- **Kelompok paralel:** sekumpulan beban yang **boleh** berjalan bersamaan untuk rombel yang sama. Contohnya PA Islam / Katolik / Kristen: satu rombel dipecah ke beberapa guru dan ruang. Ini tidak dihitung bentrok rombel, tetapi bentrok guru dan ruang tetap diperiksa.

### 3.2 Beban mengajar

`id, guruId, mapelId, rombelId, jp, pola, timTeaching[], ruang: {prioritas[], terlarang[]}`

- `pola`: cara JP dipecah per pertemuan, mis. `[4]` (blok utuh), `[2,2]`, `[3,2]`. Kosong = solver bebas memilih.
- **Beban non-tatap-muka** (mis. pembimbing PKL): ikut dihitung di beban JP guru, tetapi tidak menempati slot.

### 3.3 Skema jam (template)

`id, nama (mis. "11"), jamMulai, baris[]`, dengan `baris = { tipe: 'nonKbm' | 'kbm' | 'istirahat', kegiatan, durasi }`

- **Penomoran ganda** (keputusan #1):
  - **Nomor KBM** (internal, untuk menghitung JP): baris `nonKbm` = jam ke-0; pelajaran mulai dari 1.
  - **Label tampilan** (layar akhir dan cetak): urutan baris non-istirahat, sesuai poster resmi.
  - Skema 11 dan 9: Pembiasaan tampil sebagai **1** dan pelajaran pertama **2**.
  - Skema 10 (tanpa pembiasaan): pelajaran pertama tampil sebagai **1**.
- Jam ke-0 bisa diisi kegiatan pagi: pembiasaan, upacara, perwalian, dll.
- Istirahat dan waktu (jam mulai–selesai) dihitung dari skema hari itu, bukan ditanam tetap.

### 3.4 Pola mingguan

Daftar skema untuk Senin–Jumat, mis. `[11,10,10,11,9]` atau `[10,10,11,11,9]`. Bebas memilih template mana saja untuk hari mana saja.

### 3.5 Kalender akademik

`kegiatan = { nama, jenis (TKA/PKL/ASAS/UKK/libur/lain), mulai, selesai, pola?, rombelTidakAktif[], versiJadwal? }`

- Penggantian skema bisa **terjadwal** (berlaku tanggal sekian sampai sekian) atau **manual** (admin memilih sekarang).
- Untuk tanggal apa pun, aplikasi bisa menjawab: skema per hari, rombel yang aktif, dan versi jadwal yang berlaku.

### 3.6 Versi jadwal

- **Reguler:** dirilis awal semester.
- **Varian:** untuk periode tertentu (pekan ASAS, PKL, TKA, …). Bisa dibuat dari salinan reguler lalu disesuaikan, atau dibangkitkan otomatis oleh adaptor skema.
- Setiap versi bisa **diterapkan** (terbit). Riwayat terbit tersimpan di git.

### 3.7 Kondisi / aturan

Disimpan sebagai data, sehingga validator, solver, dan AI membaca aturan yang sama.

- **Wajib:** guru/rombel/ruang tidak boleh ganda; guru tidak tersedia (hari/jam); ruang terlarang untuk rombel atau jurusan (mis. TE tidak boleh memakai lab AT); blok praktik tidak terpotong istirahat; slot di luar kapasitas hari.
- **Preferensi berbobot:** urutan ruang favorit guru/mapel (R1 > R2 > …); batas JP guru per hari; mapel yang sama tidak dua kali sehari; sebaran mapel merata; mapel umum tidak menumpuk di jam akhir; dll.

---

## 4. Mesin (tidak bergantung pada AI)

- **Validator** real-time per sel (pengembangan `check()`): bentrok guru, rombel (dengan pengecualian kelompok paralel), ruang, dan tim teaching; pelanggaran aturan; sisa JP per beban. Hasilnya ditandai warna di grid dan didaftar di Conflict Inspector.
- **Solver** (Web Worker), tiga mode:
  1. **Dari nol:** menempatkan semua beban.
  2. **Perbaiki:** hanya bagian yang bentrok atau tidak muat yang digeser.
  3. **Saran:** daftar rantai geser/tukar yang tidak menimbulkan bentrok baru, untuk satu slot yang dipilih.
- **Adaptor skema:** saat pola minggu atau kalender berubah, slot yang tidak muat dipindah ke **tampungan**. Solver mencoba menempatkan ulang. Kalau **tidak ada solusi, slot ditandai untuk diputuskan manual** (keputusan #2).
- **Laporan ruang:** kebutuhan vs ketersediaan per jenis ruang per hari/jam, beserta titik sempitnya.
- **Undo/redo** untuk semua aksi.

### Tiga kasus utama

| Kasus | Penanganan |
|---|---|
| Ruang kurang | rantai prioritas ruang; ruang terlarang; laporan titik sempit; usulan alternatif (geser jam, ruang teori untuk kejuruan, ruang yang kosong karena ada rombel PKL) |
| Bentrok | dicegah saat menyusun (drop hanya ke sel valid, sel tidak valid diberi warna); yang sudah ada diselesaikan lewat Conflict Inspector + tombol "saran perbaikan" |
| Skema dinamis | lapis 3.3–3.6 dan adaptor skema; grid dan cetak selalu mengikuti skema hari itu |

---

## 5. Asisten AI (pola SIMBioTE)

- **Penyedia:** Gemini dan Groq; **banyak kunci** dari akun berbeda.
- **Rantai:** model utama dicoba di **semua kunci** dulu, baru pindah ke model cadangan berikutnya. Model bawaan mengikuti SIMBioTE: `gemini-3.5-flash-lite`, lalu `gemini-3.1-flash-lite`. Model lain bisa ditambahkan.
- **Pemilahan galat:**
  - batas per menit → jeda
  - jatah harian habis → tandai habis sampai reset
  - sibuk (5xx) → jeda 30 detik
  - kunci tidak sah → nonaktifkan
  - model tidak tersedia → lewati
- **Antrean** permintaan, supaya jatah akun gratis terpakai maksimal tanpa kena limit.
- **AI tidak pernah menulis jadwal langsung.** AI mengembalikan **operasi** (`tempatkan`, `pindah`, `tukar`, `tambahAturan`). Mesin memvalidasi semuanya, lalu admin melihat **pratinjau beda (diff)** dan memutuskan Terapkan/Batal. Semua bisa di-undo.
- **Tugas AI:**
  - menerjemahkan instruksi bahasa Indonesia menjadi aturan atau operasi
  - mengarahkan solver (mis. "dari nol, utamakan blok praktik pagi")
  - memberi saran pergantian/pergeseran tanpa bentrok
  - menjelaskan alasan usulan
- **Privasi:** yang dikirim ke AI hanya kode dan ID (guru, mapel, ruang, rombel) beserta aturan, tanpa nama lengkap.
- **Tempat AI berjalan:** browser admin dulu (lihat 11.2).

---

## 6. Cetak dan export

- **Buku aSc:** 1 halaman per rombel / guru / ruang, A4 landscape (dari referensi, istirahat mengikuti skema).
- **Poster skema** hari/pola yang berlaku.
- **Rekap 1 halaman (semua jadwal):**
  - baris = semua rombel, kolom = hari × jam (label tampilan)
  - isi sel: **kode guru** (A–Z, AA–ZZ) + **kode mapel** (≤3 huruf) + **kode ruang** (B3, D1, …)
  - legenda Guru, Mapel, dan Ruang dibuat otomatis dari master
  - target **A4**; kalau tidak muat, otomatis menawarkan **F4**
  - sel kosong, slot ditandai manual, dan kelompok paralel (mis. PA) diberi tanda khusus
- **Export** xlsx (tanpa library) dan JSON.

---

## 7. Import Excel

Parser format `PEMBAGIAN TUGAS` (contoh sheet `Genap_Harizka`):

- **Header:** baris 5 = tingkat (KELAS X/XI/XII), baris 6 = jurusan (AT/DKV/TE), baris 7 = nomor rombel; data mulai baris 8.
- **Data:** satu guru bisa punya beberapa baris mapel (sel nama digabung). Isi sel = JP untuk rombel di kolom tersebut.
- **PKL** → beban non-tatap-muka. **PABP** yang sama di satu rombel dengan guru berbeda → kelompok paralel otomatis.
- Kolom `JJM MAPEL`, `JJM TOTAL`, dan `TUGAS TAMBAHAN` dibaca sebagai informasi dan pemeriksa silang.
- **Setelah import:** pratinjau → peta kode (guru A–Z, mapel 3 huruf) → simpan. Data yang tidak ada di template (ruang, elemen, tim teaching, aturan) dilengkapi di aplikasi.

Hasil baca 26 Nov: 30 rombel (X 10, XI 10, XII 10), 62 guru. Kebutuhan per minggu: X = 51 JP, XI = 49 JP. XII semuanya PKL di semester genap.

---

## 8. Tampilan (mengikuti referensi)

Header + status bentrok + tombol AI / Export / Import / Cetak. Tab:

1. **Grid Jadwal:** poster skema di atas; tampilan per guru, kelas, atau ruang; **tampilan semua rombel**; tampungan di samping.
2. **Conflict Inspector:** bentrok, pelanggaran aturan, gap JP, slot yang ditandai manual.
3. **Beban & Rekap JP:** per guru, rombel, dan mapel.
4. **Skema & Kalender:** template skema, pola minggu, kalender akademik, versi.
5. **Master Data:** guru, mapel/elemen, rombel, ruang, kelompok paralel, aturan.
6. **AI:** prompt, pratinjau diff, riwayat.
7. **Pengaturan:** token, PIN, kunci AI, terbit.

Halaman publik: pilih rombel / guru / ruang, tampilan hari ini, unduh cetak.

---

## 9. Struktur repo (rencana)

```
app-jadwal-sekolah/
├─ docs/RANCANGAN.md
├─ src/
│  ├─ model/      tipe data, migrasi versi
│  ├─ mesin/      validator, solver (worker), adaptor skema, laporan ruang
│  ├─ ai/         rantai penyedia, antrean, operasi
│  ├─ io/         import Excel, export xlsx/json, terbit GitHub
│  ├─ cetak/      buku aSc, poster, rekap 1 halaman
│  └─ ui/         tampilan admin & publik
├─ data/terbit/jadwal.json   versi yang diterapkan (dibaca publik)
├─ data/contoh/              data fiktif untuk demo & tes
└─ test/
```

---

## 10. Tahapan kerja (tiap tahap di-push ke repo)

| Tahap | Isi | Selesai bila |
|---|---|---|
| 1. Fondasi | model data, master data, skema dinamis + penomoran ganda, pola minggu, kalender, grid yang benar per skema, IndexedDB, export/import JSON | jadwal contoh tampil benar untuk pola `[11,10,10,11,9]` dan `[10,10,11,11,9]` |
| 2. Validator & beban | beban mengajar, kelompok paralel, aturan wajib, Conflict Inspector, tampungan, gap JP, undo/redo, drag & drop tervalidasi | semua kasus bentrok contoh terdeteksi dan tidak ada salah tanda pada kelompok paralel |
| 3. I/O & cetak | import Excel `Genap_Harizka`, kode otomatis, buku aSc, poster, rekap 1 halaman A4/F4, export xlsx | file Excel asli terbaca lengkap; rekap 30 rombel muat 1 halaman |
| 4. Solver & ruang | solver dari nol / perbaiki / saran, preferensi berbobot, adaptor skema, laporan ruang | jadwal penuh tersusun dari data import tanpa bentrok wajib (atau sisa ditandai) |
| 5. AI & publikasi | rantai AI pola SIMBioTE, operasi + diff, mode Admin (token + PIN), Terapkan ke repo, halaman publik | admin terapkan → publik melihat versi baru di GitHub Pages |

---

## 11. Keputusan

### 11.1 Sudah disepakati (26 Nov 2026)

1. Jam pembiasaan = jam ke-0 (non-KBM, tidak dihitung JP); di tampilan akhir dan cetak ditulis jam ke-1. Pada skema tanpa pembiasaan, pelajaran pertama ditulis 1.
2. Kapasitas kurang dan tidak ada solusi → ditandai, diputuskan manual.
3. Cakupan: seluruh rombel, semua jurusan.
4. Rekap 1 halaman: A4, cadangan F4. Guru A–Z lalu AA–ZZ; ruang dengan kodenya; mapel ≤3 huruf (PABP = PA). Semua bisa diedit di master.
5. Elemen mapel bisa dipecah/digabung (TE: DTE → DLE, DRE, TKB; TAV → PRE, PMM, PSRT, PISAV, PISS; P4E = MPP; lihat 11.5). JP per elemen mengikuti jadwal reguler aSc.
6. AI mengikuti pola SIMBioTE (Gemini + Groq, multi-kunci, antrean, rantai fallback).
7. Ruang bisa berpindah, dengan daftar ruang terlarang per rombel/jurusan.
8. Publik hanya melihat versi yang diterapkan; admin bekerja di draf.
9. Repo berisi data yang diterapkan; NIP dan tanggal lahir tidak pernah ikut terbit.
10. Terapkan memakai token GitHub fine-grained yang hanya ada di perangkat admin.
11. Masuk mode admin: token GitHub + PIN.

### 11.2 Keputusan tambahan

1. **Tempat AI berjalan:** disepakati (26 Nov 2026) versi pertama di browser admin; endpoint di `superapp-te` menjadi pilihan lanjutan.
2. **Selisih kapasitas JP:** pola `[11,10,10,11,9]` dan `[10,10,11,11,9]` sama-sama 10+10+10+10+8 = **48 JP KBM**, sedangkan Excel mencatat X = 51 JP dan XI = 49 JP. Aplikasi menandai selisih ini (sesuai keputusan #2). Terjawab 26 Nov: jadwal reguler aSc menempatkan 48 JP per rombel; selisihnya ada di data Excel (lihat 11.5).

### 11.3 Status tahap

- Tahap 1 selesai: model data, skema dinamis + penomoran ganda, pola mingguan, kalender, grid per skema, IndexedDB, ekspor/impor JSON, 22 tes.
- Skema bawaan diambil dari poster resmi pada berkas jadwal 9–13 Nov 2026.
- Tahap 2 selesai: beban mengajar, kelompok paralel, team teaching, validator (bentrok guru/rombel/ruang, ruang terlarang, guru tidak tersedia, JP, kapasitas), penempatan ruang berurutan prioritas, Conflict Inspector, master data, aturan, undo/redo, drag & drop tervalidasi (termasuk tukar posisi), 54 tes. Format data naik ke versi 2 (slot kini mengacu ke beban); draf lama versi 1 (hanya data contoh) tidak dimuat.

### 11.4 Keputusan teknis tahap 2 (usulan, mohon dikoreksi bila tidak sesuai)

1. **Ruang prioritas:** bila daftar prioritas sebuah beban ada, hanya ruang di daftar itu yang dipakai (berurutan). Bila semuanya terpakai, penempatan ditolak dengan alasan "ruang prioritas terpakai" (inilah kasus ruang kurang). Bila daftar kosong, semua ruang yang tidak terlarang boleh dipakai.
2. **Ruang "dipakai bersama":** ruang bertanda ini (mis. lapangan) tidak dihitung bentrok walau dipakai beberapa rombel sekaligus. Bawaan: tidak ada ruang yang bertanda.
3. **Kelompok paralel:** beban di rombel yang sama dengan nama kelompok paralel yang sama boleh berjalan bersamaan. Bentrok guru dan ruang tetap diperiksa.
4. **Hitungan "bentrok" di lencana atas:** bentrok guru/rombel/ruang ditambah pelanggaran aturan (ruang terlarang, guru tidak tersedia, JP melebihi beban). Kurang JP, slot tanpa ruang, dan slot yang tidak muat di skema pekan dilaporkan terpisah sebagai peringatan.
5. **Nomor pelajaran pada pesan:** pesan memakai nomor pelajaran (jam KBM), bukan label poster, karena label berbeda antar skema (Pembiasaan memakai nomor 1).
6. **Pola pertemuan** (mis. 2,2) tersimpan tetapi belum diperiksa; dipakai solver di tahap 4.
- Grid disusun ulang (26 Nov): tampilan "Satu per satu" (kolom per hari, baris pelajaran sejajar, istirahat sebagai pita di dalam sel, kartu dua baris dengan lencana ruang) dan "Semua sekaligus" (matriks semua rombel/guru/ruang × hari × pelajaran). Seret-lepas aktif di semua mode; di matriks, baris yang bukan milik pelajaran yang diseret ditolak.
- Tahap 3 bagian 1 selesai: **Impor Excel** (tab "Impor Excel"). Pembaca xlsx sendiri (fflate + regex XML, tanpa pustaka spreadsheet), penafsir format PEMBAGIAN TUGAS (baris judul dicari lewat "MATA PELAJARAN"; sel nama kosong = guru di atasnya; hanya baris pertama sel nama dibaca sehingga NIP dan tanggal lahir tidak ikut). Hasil uji pada `PEMBAGIAN TUGAS GASAL 2026-2027.xlsx`, sheet Genap_Harizka: 61 guru, 24 mapel, 30 rombel, 316 beban, JP tatap muka X dan XI cocok dengan baris jumlah (51 dan 49). Kode mapel Excel dipetakan (PABP→PA, INDO→BI, selain itu tiga huruf pertama) dan bisa diubah di Master Data.
- Aturan impor: PKL = non-tatap-muka; PABP dengan guru berbeda pada rombel yang sama = kelompok paralel "PA" (JP dihitung sekali per kelompok); mapel lain dengan beberapa guru di satu rombel hanya dilaporkan, tidak ditebak. Menerapkan impor mengganti guru, mapel, rombel, beban; jadwal dikosongkan; ruang, skema, kalender dipertahankan; aturan per guru atau per rombel lama dibuang.
- Belum (tahap 3 bagian 2): cetak buku aSc, poster skema, rekap 1 halaman A4/F4, ekspor xlsx; peta kode guru/mapel yang bisa diedit sebelum menerapkan.
- Grid (26 Nov, revisi): satu beban pada satu hari dengan JP berurutan = satu kartu; istirahat punya baris/kolom sendiri; kartu yang melewati istirahat tampil terpisah ("bagian 1/2", "2/2") dan utuh lagi saat digeser ke posisi tanpa istirahat. Menyeret kartu memindah seluruh blok. Slot di luar kapasitas hari tidak digambar di grid (ada di Tampungan).
- Ruang: daftar ruang menurut Site plan 2026 (42 ruang, gedung B–S + lapangan) tersedia lewat tombol "Isi ruang dari site plan" di Master Data. Ruang punya penanda "ikut dijadwalkan" (ruang guru/instruktur/teknisi = tidak); penempatan otomatis tidak memilih ruang yang tidak dijadwalkan kecuali disebut di ruang prioritas beban.
- Aturan ruang per mapel (keputusan Benny, 26 Nov): mapel umum memakai ruang teori dan boleh masuk bengkel/lab bila perlu; pengaturannya harus leluasa per mapel. Diterapkan sebagai kolom "Jenis ruang (berurutan)" di tabel Mapel (mis. `teori, praktik`; kosong = teori, praktik, lab; `lapangan` hanya bila disebut). Ruang prioritas per beban tetap mengalahkan pengaturan mapel. Penentuan ruang yang bukan ruang kelas (B2 studio, C2 gudang, D2 server) dan ruang ragu dicentang sendiri di Master Data ("ikut dijadwalkan"). Lab DKV (G3, I1, I3) untuk TE dalam kondisi tertentu diatur lewat ruang prioritas beban atau aturan ruang terlarang per jurusan.

### 11.5 Data sekolah dan solver (26 Nov 2026)

- **Data awal = data sekolah + jadwal reguler Gasal 2026/2027 dari aSc.** `data/sekolah/proyek.json`: 62 guru, 34 mapel, 30 rombel, 406 beban, 42 ruang, 3 aturan jurusan, dan versi Reguler berisi 1200 JP (25 rombel x 48 JP). Master awal dari `tafsirTugas` + `terapkanDataSekolah` (`src/model/sekolah.ts`); jadwal reguler dipasang oleh `terapkanRegulerAsc` (`src/io/imporAsc.ts`) dari `data/sekolah/sumber/reguler-gasal-2026.json`, hasil ekstraksi PDF Jadwal Kelas dan Jadwal Guru oleh `tools/ekstrak-asc-pdf.py` (kedua PDF cocok 1200 JP, tanpa selisih). Dibangun ulang dengan `TULIS_DATA=1 npx vitest run test/bangun-data.test.ts`. Tanpa NIP/tanggal lahir (dijaga tes). Data fiktif tetap ada untuk tes dan demo.
- **Koreksi sumber.** Data awal sebelumnya dibangun dari sheet Excel `Genap_Harizka`, yang ternyata rencana semester genap (kelas XII PKL), bukan Gasal. Kini beban 25 rombel dibangun dari jadwal reguler aSc (kenyataan di semester ini). Lima rombel XI yang tidak ada di PDF (XI AT 1, XI AT 2, XI DKV 3, XI TE 2, XI TE 3) memakai beban dari Excel (ketiga sheet DUK, draft oktober, Genap_Harizka sama untuk rombel ini) dan belum terjadwal. Alasan lima rombel itu tidak ada di PDF belum dikonfirmasi.
- **Kode guru:** 3 huruf. Kode yang sudah dipakai di jadwal-te dipertahankan (48 guru dicocokkan lewat dua kata pertama nama; ejaan Excel dan jadwal-te berbeda pada 11 nama). Sisanya usulan otomatis dari nama. Kode ARF di jadwal-te dipakai dua guru (Arif Indra Nugroho dan Ahmat Arifin): ARF untuk Arif Indra, Ahmat Arifin menjadi AHM. Laila Zuhaida ada di jadwal aSc dan sheet DUK tetapi tidak di Genap_Harizka; ditambahkan (kode LAI). Nama pada aSc dicocokkan dengan ejaan Excel lewat kunci longgar (`kunciLonggar`).
- **Ruang:** ruang kelas berkode `RK.` seperti di aSc dan jadwal-te. B2 (studio) dan D2 (ruang server) tidak ikut dijadwalkan sesuai keterangan Benny; C2 juga tidak dipilih otomatis, tetapi jadwal reguler memakainya untuk elemen TE (PRE, PISS, P4E, KIK), jadi C2 tercantum di ruang prioritas beban-beban itu. Ruang prioritas beban diturunkan dari jadwal reguler: bila sebuah mapel (per tingkat dan jurusan) di jadwal aSc tidak pernah memakai ruang teori, ruang praktik/lab yang dipakainya (urut menurut seringnya) menjadi ruang prioritas; selain itu dibiarkan bebas.
- **Ruang kelas tetap per rombel: tidak ada.** Jadwal reguler memakai banyak ruang RK untuk satu rombel (mis. X TE 1: RK.J1, RK.J2, RK.S2), jadi ruang teori diperlakukan sebagai kolam bersama.
- **Aturan ruang terlarang per jurusan** (bisa diubah di tab Aturan): TE tidak memakai lab AT dan DKV kecuali G3 dan I3; AT tidak memakai ruang praktik TE dan DKV; DKV tidak memakai ruang praktik TE dan AT. Jadwal reguler tidak melanggarnya (0 pelanggaran).
- **Mapel kejuruan (keterangan Benny):** DTE (fase E, kelas X) dan TAV (fase F, kelas XI dan XII) adalah mapel induk kompetensi keahlian (KK). Elemen DTE: DLE, DRE, TKB; elemen TAV: PRE, PMM, PSRT, PISAV, PISS (kolom Induk di Master Data). P4E adalah mata pelajaran pilihan (MPP) TE. Elemen mungkin digabung di masa depan, jadi beban boleh dipasang pada induk (dipakai XI TE 2 dan XI TE 3 yang belum punya pembagian elemen). "DRLE" pada aSc ditulis DRE. Untuk AT dan DKV, aSc memakai `dkk.AT` (DAT), `Teori.AT` (TAT, elemen DAT), `kk.AT`/`kk.DKV` (AT, DKV) dan `mppAT`/`mppDKV` (MPA, MPD; mapel pilihan, belum dipecah). Jenis ruang elemen TE di `JENIS_RUANG_MAPEL`.
- **PKL** tetap menjadi mapel (kode PKL, dihitung sebagai mapel; JP-nya masuk beban guru tetapi tidak menempati slot kelas). Tidak ada beban PKL pada Gasal; dipakai untuk Genap.
- **PJOK** belum memakai lapangan; jenis ruangnya default teori. Memakai lapangan cukup menambah `lapangan` pada kolom jenis ruang mapel PJO (lapangan boleh dipakai beberapa rombel sekaligus); dijaga tes.
- **Selisih 51/49 JP (Excel) dengan 48 JP (jadwal): terjawab.** Jadwal reguler menempatkan tepat 48 JP per rombel. Contoh yang diperiksa: pada X AT 1 dan X TE 1, Excel mencatat IPAS 6 JP (jadwal 5) dan KKA 2 JP yang tidak ada di jadwal; pada XI AT 3 dan XII AT 1, KK 1 JP lebih sedikit di jadwal. Kolom "JP data sumber" tetap menampilkan angka Excel sehingga selisihnya terlihat. Lima rombel XI yang belum terjadwal masih membawa 49 JP (kapasitas 48), jadi 5 JP pasti tidak muat.
- **Pola kalender ASAS/ASAJ:** dibiarkan kosong (= mengikuti pola reguler). Periode ASAS pada jadwal-te memakai skema yang sama (11, 10, 10, 11, 9), jadi tidak ada pola khusus untuk diisi.
- **Solver (tahap 4, versi pertama):** `src/mesin/solver.ts`, dijalankan di Web Worker (`solver.worker.ts`), tab "Susun Otomatis". Satu beban dipecah menjadi pertemuan berurutan satu hari (`pola` bila jumlahnya cocok, selain itu pecahan bawaan: 4 = 2+2, 5 = 3+2, 6 = 3+3, 12 = 4+4+4, dst). Kelompok paralel satu unit. Aturan wajib tidak pernah dilanggar; yang tidak muat dilaporkan dengan alasan. Cara kerja: penempatan serakah dari yang tersulit, geser satu atau dua penghalang bila buntu, pecah pertemuan bila tidak muat, diulang acak, lalu penempatan ulang untuk menekan biaya kerapian.
- **Hasil pada data sekolah:** jadwal reguler aSc lolos validator (0 bentrok guru/rombel/ruang, 0 pelanggaran aturan, 0 slot di luar kapasitas, semua slot beruang). Solver dari nol (3 dtk, ruang prioritas ikut kenyataan): 1440 dari 1448 JP tertempatkan, 0 bentrok. Mode lengkapi dengan 1200 JP reguler dikunci: 1441 dari 1448 JP, 0 bentrok; sisa 7 JP (5 pasti karena kapasitas).
- **Belum:** preferensi berbobot yang bisa diatur, mode "saran" (AI), laporan ruang, adaptor skema khusus (ASAS), cetak, ekspor xlsx, peta kode yang bisa diedit sebelum menerapkan impor.

### 11.5b Tahap 5: master data, aturan ruang, kalender (27 Nov 2026)

- **Koreksi sumber (Benny, 27 Nov):** data guru memakai sheet Genap; Laila Zuhaida sudah pindah. Jadwal Gasal hanya acuan (ruang yang tersedia per kelas dan perilaku lain). Dataset: `genap-2027.json` (bawaan; 61 guru, 24 mapel, 30 rombel, 316 beban, jadwal kosong) dan `gasal-2026.json` (historis, masih memuat Laila). Dibangun oleh `src/model/bangunData.ts`; Genap dari Excel bila `XL_TUGAS` diset (`TULIS_DATA=1 XL_TUGAS=... npx vitest run test/bangun-data.test.ts`). Prioritas ruang dan pola beban Genap disalin dari beban Gasal yang (tingkat, jurusan, mapel)-nya sama.
- **Model:** `Ruang.kategori`, `Guru.mapelIds`, `Mapel.ruangIds` dan `Rombel.ruangIds` (daftar putih), aturan `guruRuang`, `JenisKegiatan` + ASAJ, `Kegiatan.catatan`, `Proyek.periodeAktifId`. `ruangDilarang` = ruang terlarang + komplemen semua daftar putih (rombel, mapel, guruRuang guru utama dan tim).
- **Periode = kegiatan kalender** dengan pola, `versiId`, dan `rombelTidakAktif` (PKL). Genap: k-genap, PKL XII, 3 Jan s.d. 18 Jun 2027 (dari p_genap jadwal-te). Gasal: TKA, ASAJ, TKA lanjutan, ASAS (X dan XII tidak aktif).
- **UI:** modal pemilih generik (`src/ui/pemilih.ts`; urutan klik dipertahankan untuk ruang prioritas), Master bertab, Beban bertab per rombel, kalender kotak + tabel + impor berkas (`src/io/imporKalender.ts`), skema jam bisa ditambah, bilah periode.
- **Format berkas kalender ditebak** (kolom Kegiatan + Tanggal atau Mulai/Selesai; rentang dalam satu sel); perlu contoh berkas asli Benny untuk memastikan.
- **Hasil uji Genap:** Susun Otomatis tanpa XII: 0 pelanggaran; 978 dari 1018 JP tertempatkan, 40 JP sisanya tepat sama dengan kelebihan kapasitas (beban kelas X dan XI di atas 48 JP/pekan).

### 11.5c Revisi 27 Nov 2026 (modal, pola bernama, hari kerja, dataset)

- **Hari kerja** = panjang `polaReguler` (5 atau 6); semua pola ikut. Hari baru memakai skema pertama. Solver, grid, validasi, dan kalender mengikuti. Hari non-kerja: rentang kegiatan tidak digambar; acara satu hari tetap tampil.
- **Pola bernama:** `polaReguler` tetap pola default (isi), dengan `polaRegulerId` dan `polaRegulerNama`; pola lain di `polaLain`. Menjadikan pola default menukar identitas dan isi sehingga rujukan `Kegiatan.polaId` tetap benar. Pola tertanam format lama (`Kegiatan.pola`) dipindah otomatis saat data dimuat (`migrasiPola`). Penggantian manual hanya tampil bila sudah ada (sebaiknya dilepas dan diganti pola pada kegiatan).
- **Modal kegiatan:** isian sementara (`ui.dlg`), validasi saat Simpan; memilih kelas tidak aktif (centang per tingkat/jurusan), pola, versi jadwal (atau buat versi baru), catatan, jadikan periode aktif.
- **Dataset tersimpan:** IndexedDB store `dataset` (basis data versi 2). Master Data > Data: simpan draf sebagai dataset, muat, timpa, ganti nama, hapus, dan buat semester baru (master, beban, aturan, skema, pola dipertahankan; jadwal dan kalender dikosongkan). Data bawaan Genap/Gasal/contoh tetap ada.

### 11.5d Revisi 27 Nov 2026 (grid, beban per periode, kategori mapel)

- **Grid:** tab "Per kelas/guru/ruang" dan "Semua". Pada "Semua" pemilih fokus hilang dan daftar "Belum terjadwal" memuat semua beban aktif yang belum penuh, dikelompokkan per kelas (atau guru); kartu hanya sah dilepas pada baris pemiliknya. Pada tampilan per entitas ada panah ◀ ▶ untuk berpindah kelas/guru/ruang. Kolom jam dirapatkan (34 px, huruf 8 px).
- **Beban per versi jadwal:** `Beban.versiId` opsional. Kosong = berlaku di semua versi (data lama tidak berubah); terisi = hanya untuk versi itu. `Turunan.beban` = beban yang berlaku pada tanggal acuan; grid, tab Beban, Susun Otomatis, dan pemeriksa memakainya (`bebanUntukVersi`, `proyekUntukVersi`). `tambahVersi` menyalin beban khusus versi bersama slotnya.
- **Impor jadwal-te:** `dariJadwalTe` mengubah berkas jadwal-te (v1) menjadi `Proyek`: tiap periode menjadi kegiatan kalender; periode dengan isi identik berbagi satu versi; rombel tanpa tugas pada periode itu atau berstatus PKL dinyatakan tidak aktif. Nomor jam periode yang menghitung baris Pembiasaan sebagai jam ke-1 digeser −1 (dilaporkan). Gasal bawaan dibangun dari `data/sekolah/sumber/jadwal-te-gasal-2026.json`.
- **Kategori mapel:** `Mapel.kategori` opsional; bila kosong diturunkan dari kode (Normatif, Adaptif, Jurusan AT/DKV/TE, selain itu "Belum dikategorikan"); elemen mengikuti induknya. Pemilih "Mapel yang diampu" dikelompokkan menurut kategori dengan sub-kelompok elemen.
- **Kalender:** kotak tanggal memakai titik warna per jenis kegiatan; penanda "grid" = tanggal acuan Grid, dan acuan awal periode maju ke hari kerja pertama.

### 11.5e Induk dan kegiatan (27 Nov 2026, siang)

- **Keputusan Benny:** satu semester = periode induk dengan jadwal reguler; kegiatan (TKA, ASAS, ASAJ, UKK, TOEFL, ...) berada di dalamnya dan berlaku otomatis sesuai tanggal; selesai kegiatan kembali ke induk. Beban kegiatan mewarisi induk lalu diubah khusus (induk tidak terdampak). Kelas yang tidak terdampak mengikuti induk langsung (minim gubahan). Kegiatan bisa satu rentang atau hanya hari tertentu.
- **Model** (`src/model/simpul.ts`): `Proyek.semester` (nama, mulai, selesai, kelas tidak aktif di luar kegiatan); `Kegiatan.rombelTerdampak` (kosong = data lama, semua kelas dari versi kegiatan) dan `Kegiatan.hariBerlaku`; `Beban.asal` (beban induk yang digantikan) dan `Beban.dihapus`.
- **Jadwal per hari:** kelas terdampak dari versi kegiatan hari itu, kelas aktif lain dari induk, kelas tidak aktif disembunyikan. Pemeriksa bentrok memeriksa gabungannya. Kelas tidak aktif mengikuti kegiatan terspesifik (menggantikan, bukan menggabungkan).
- **Salin-saat-ubah:** mengubah jadwal atau beban kelas yang ikut induk dari dalam kegiatan menyalin jadwal induk kelas itu ke kegiatan lalu menerapkan perubahan; induk tidak berubah. "Ikut induk" mengembalikannya. Pada fokus kegiatan, perubahan di hari yang tidak diatur kegiatan ditolak.
- **UI:** tab pertama "Periode & Jadwal" = pohon (Menurut tanggal, Induk, kegiatan) + sub-tab Info, Kelas (ikut induk / khusus / tidak aktif), Beban (tanda induk/diubah/tambahan, tombol kembalikan), Grid. Modal kegiatan: nama, jenis, tanggal, hari berlaku, pola jam, catatan. Bagian PKL di Master Data dihapus. Kalender menautkan ke halaman inti. Inspector dan Susun menampilkan sasaran; Susun pada kegiatan mempertahankan kelas yang ikut induk.
- **Data Gasal** disusun ulang (`strukturGasalJadwalTe`): induk 12 Jul–18 Des 2026 dari periode p_tka/p_tka2; kegiatan ASAJ (9 kelas khusus, 4 tidak aktif) dan ASAS (5 kelas XI khusus, 8 tidak aktif, 240 JP, 0 bentrok). Periode Genap dibuang dari data Gasal. Temuan data sumber: reguler X TE 1 IPAS Selasa jam 6–10 di N2 (ruang terlarang untuk TE); ASAJ XI TE 2 PMM lebih 1 JP.
- **Tahap berikut:** aturan per kegiatan (ruang terkunci: lab untuk TKA/TOEFL, ruang teori untuk ujian, bengkel untuk UKK; guru pengawas tidak boleh mengajar), lalu Susun/AI per kegiatan dengan prompt (mis. menggandakan JP mapel TKA dan mengurangi kejuruan).

### 11.5f Dua semester, Jadwal Berlangsung, kegiatan dari PDF aSc (27 Nov 2026, sore)

- **Keputusan Benny:** induk = semester (Gasal dan Genap masing-masing induk); halaman grid besar tetap ada sebagai **Jadwal Berlangsung** (calon tampilan publik); induk bisa diciutkan dengan keterangan kegiatan yang berlangsung; pohon bisa disembunyikan agar grid selebar layar.
- **Model:** `Proyek.semesters[]` (`id, nama, mulai, selesai, rombelTidakAktif, versiId`); beban induk semester = beban bertanda `versiId` semester itu (beban tanpa tanda milik semester pertama); `Kegiatan.semesterId` (kosong = semester yang memuat tanggal mulainya). Fokus `sem:<id>`. Format lama `Proyek.semester` dipindah otomatis (`migrasiPola`). Jadwal per hari memakai induk semester hari itu.
- **Ekstraksi:** `tools/ekstrak-asc-kelas.py` membaca PDF Jadwal Kelas aSc (ukuran huruf relatif terhadap angka kolom; nomor jam per hari: kolom 1 berisi pelajaran = skema tanpa pembiasaan; kartu PJJ/TKA sehari penuh = tidak belajar di sekolah; rombel bertanda PJJ). Nama guru diambil dari PDF Jadwal Guru bila terbaca, selain itu dari kartu kelas (nama terpotong dicocokkan lewat kata pertama atau guru mapel yang sama). Hasil di `data/sekolah/sumber/asc-2026/`.
- **Data Tahun 2026/2027** (`bangunTahun`, `sumberTahun.ts`, `tahun-2026.json`, bawaan aplikasi): induk Gasal = reguler 9–13 Nov (25 rombel, 1200 JP; XI AT 3, XI AT 4, XI DKV 1, XI DKV 2, XI TE 1 tidak aktif). Kegiatan: Pemadatan TKA 28 Sep–23 Okt (pola 11,11,11,11,9; 22 kelas khusus), TKA Gel. 1 26–30 Okt (pola 10,10,10,10,8 tanpa pembiasaan; 15 kelas PJJ/TKA Sen–Kam), TKA Gel. 2 2–6 Nov (pola 10,10,10,10,9; 10 kelas PJJ tanpa ruang, 5 kelas XII TKA Sen–Kam), ASAJ 16–20 Nov (2 kelas khusus, 13 ikut induk, XII tidak aktif), UKK 23–27 Nov (pola 10,10,11,11,9), ASAS 30 Nov–4 Des (5 kelas XI). Induk Genap 3 Jan–18 Jun 2027: beban sheet Genap, jadwal kosong, XII PKL.
- **Temuan data sumber:** Pemadatan: guru NJT ganda Selasa jam 6 (X AT 1 dan XI AT 2 PA) dan X TE 1 IPAS di N2 (terlarang untuk TE); ASAS XI DKV 3 Rabu jam 4 kosong; UKK XI TE 2/3 kkTE dan mppTE diajar "Guru TE" (ditambahkan sebagai guru GUR). Waktu jam pekan TKA memakai skema yang ada (skema 10 = 45 menit), padahal PDF TKA memakai 40 menit.
- **Lanjutan (27 Nov, 13.30):** PKL kelas XI sampai 12 Des 2026, lalu sekitar 14 Des kelas XII PKL; kegiatan `k-pkl-xii-gasal` (14–18 Des, XII tidak aktif, kelas lain ikut induk). Genap: kegiatan PKL XII 4 Jan–16 Apr 2027; induk Genap tanpa kelas tidak aktif. Rentang semester mengikuti kalender akademik: Gasal 13 Jul–18 Des 2026 (rapor), Genap 4 Jan–18 Jun 2027. Kalender akademik 2026/2027 (56 baris) dimuat sebagai **agenda** (`Kegiatan.agenda`, `untuk`): tampil di kalender dan bilah Agenda pada Jadwal Berlangsung, tidak mengubah jadwal, pola, kelas aktif, atau KBM. Jenis baru: ujian, upacara, rapor.
- **Belum pasti:** tanggal pergantian rombel XI (PKL) antara jadwal reguler Juli (PDF 16 Jul) dan jadwal 9–13 Nov; kini induk Gasal sepanjang semester memakai jadwal 9–13 Nov.

### 11.5g Aturan per kegiatan (27 Nov 2026, siang; langkah 1 menyempurnakan engine)

- **Urutan kerja (disepakati):** engine dulu (aturan per kegiatan, solver per kegiatan, uji dengan data nyata, lalu lapisan AI), baru akses admin dan halaman publik. Rencana hosting akhir: tetap di GitHub Pages, `jadwal.smknbansari.sch.id` diarahkan lewat CNAME (belum diputuskan; cadangan: server-te).
- **Model (`Kegiatan`):** `ruangKunci[]` (`ruangIds`, `hari`, `mulai`/`selesai` jam dinding, `catatan`): ruang yang dipesan kegiatan, tidak boleh dipakai pelajaran lain pada hari/jendela itu; `pengawas[]` (`guruId`, `tanggal`, `mulai`, `selesai`, `ruangId?`): guru yang mengawas tidak boleh mengajar pada JP yang beririsan dengan waktunya (diubah ke nomor JP menurut skema hari itu); `rombelTanpaRuang[]`: rombel PJJ, tidak dilaporkan "belum punya ruang". Peserta kegiatan (mis. XII yang UKK) sudah tidak aktif, jadi tidak perlu pengecualian.
- **Satu sumber aturan:** `aturanPekan()` (`src/model/aturanKegiatan.ts`) menurunkan aturan per hari untuk pekan yang dilihat; dipakai validator (pelanggaran baru `ruang-dikunci`, `pengawas-bentrok`), penempatan/seret jadwal (`tentukanRuang`, `cekPenempatan`, `rencanaPindah`), dan solver (ruang terkunci = ruang terpakai, pengawas = guru tidak tersedia).
- **UI:** kartu "Aturan kegiatan" di Info kegiatan (Periode & Jadwal): kunci ruang lewat pemilih centang per kategori ruang, hari dan jam, catatan; rombel tanpa ruang; tugas mengawas per tanggal.
- **Diterima:** pelanggaran bisa ditandai "diterima" (keputusan lapangan) di Conflict Inspector: tidak dihitung sebagai bentrok, tetap terlihat dengan catatan. Disimpan di `Proyek.diterima[]` dikenali dari pesannya, sehingga bila jadwal berubah keputusan itu gugur sendiri.
- **Data:** jadwal pengawas ASAS (PDF "6. JADWAL PENGAWAS", 286 tugas, 22 ruang ujian, 3 jendela waktu) dimuat dari `data/sekolah/sumber/pengawas-asas-2026.json` (tanpa NIP); rombel PJJ TKA gel. 2 dimuat dari tanda PJJ aSc. **Uji nyata:** pekan ASAS hanya menghasilkan satu bentrok pengawas, yaitu PSRT XI TE 2 (guru EDW, Kamis jam 3–6), persis kasus yang Benny sebut; sudah ditandai diterima.
- **Temuan dan keputusan (27 Nov, 14.20):** PSRT XI TE 2 Kamis jam 3–6 memakai D1, yang di jadwal pengawas juga ruang ujian (D.1): Benny memutuskan pindah ke B3 (kosong jam itu); diterapkan lewat `PENYESUAIAN_2026` pada pembangun data. Bentrok EDW dengan tugas mengawas tetap diterima dengan catatan "EDW memberi tugas ke siswa saat mengawas ASAS". Pekan ASAS kini 0 bentrok, 4 info diterima. Penerimaan juga bisa dilakukan dari dialog slot di grid (tombol Terima…, isian awal catatan "KODE memberi tugas ke siswa"); sel bertanda ℹ biru.
- **Uji solver pada kasus ini:** PSRT XI TE 2 dikosongkan lalu Susun Otomatis (mode lengkapi) dengan aturan kegiatan: tidak menempatkannya dan melapor tidak muat, karena ruang prioritas beban itu hanya D1 (terkunci pada jam ujian) dan EDW mengawas Sen, Sel, Kam jam 1–6. Solver tidak memaksakan pelanggaran.
- **Solver per kegiatan, langkah 2a (27 Nov, 14.40):** alasan sisa kini memeriksa tiap waktu terhadap semua penyebab sekaligus dan melaporkan jumlahnya, mis. untuk PSRT XI TE 2: "jam XI TE 2 sudah terisi pada 44; ruang (D1) terkunci kegiatan pada 39; guru EDW sedang mengawas pada 24; guru EDW sudah mengajar pada 4; ruang (D1) terpakai pada 4. Ruang beban ini dibatasi ke D1; bila boleh ruang lain, ubah ruang prioritasnya di tab Beban." Ruang prioritas per kegiatan ternyata sudah bisa ditimpa: mengubahnya dari tab Beban pada sebuah kegiatan memakai salin-saat-ubah (beban induk tidak berubah).
- **Pola pemakaian ruang di PDF aSc (belum dimuat sebagai kunci; ditunda oleh Benny):** TKA gel. 1: G1, G2, G3, I3, Q hanya terpakai hari Jumat; UKK: B3, C1, D1, G3, I3, Q kosong sepanjang pekan.
- **Ditunda:** target beban (pemadatan) tidak ada aturan khusus: beban per kegiatan sudah bisa diubah di tab Beban, dan permintaan seperti "gandakan jam mapel TKA" masuk lapisan AI (langkah 4).

### 11.5h Tolok ukur solver pada kegiatan nyata (27 Nov 2026, malam; langkah 3)

- **Cara:** `test/benchmark-kegiatan.test.ts` (jalan dengan `BENCH=1 npx vitest run test/benchmark-kegiatan.test.ts`; laporan ke `/tmp/bench.json`). Tiap kegiatan nyata disusun ulang dari nol oleh solver untuk kelas terdampak, dengan aturan kegiatan (ruang terkunci, pengawas, PJJ); kelas yang ikut induk dipertahankan; jadwal aSc menjadi pembanding. Solver kini juga menghormati rombel tanpa ruang (PJJ).
- **Hasil (batas 8 dtk, 0 pelanggaran aturan wajib pada semua kegiatan):**

| Kegiatan | Kelas | Kebutuhan JP | Jadwal aSc | Solver | Sisa solver |
|---|---|---|---|---|---|
| Pemadatan TKA | 22 | 1056 | 1009 (9 pelanggaran) | 1054 | 2 |
| TKA Gel. 1 | 25 | 595 | 595 | 595 | 0 |
| TKA Gel. 2 | 25 | 1000 | 1000 | 999 | 1 |
| ASAJ Praktik XII | 2 | 96 | 96 | 96 | 0 |
| UKK XII | 15 | 720 | 720 | 720 | 0 |
| ASAS | 5 | 239 | 239 (4 JP bentrok pengawas, diterima) | 231 | 8 |

- **Bacaan:** pada Pemadatan solver menempatkan lebih banyak JP daripada aSc dan tanpa pelanggaran (aSc meninggalkan 47 JP tak terjadwal dan 9 pelanggaran). Pada TKA dan UKK hasilnya setara. Satu-satunya yang kalah dari aSc adalah ASAS: solver menyisakan 8 JP, padahal aSc menempatkan semuanya (hanya 4 JP PSRT XI TE 2 yang bentrok dengan pengawas dan sudah diterima). PSRT XI TE 2 sendiri tidak termasuk sisa solver. Sisanya: 3 JP XI TE 2 dan 3 JP XI TE 3 (beban yang dibatasi ke ruang I1, terkunci saat ujian, dan guru AZZ yang banyak mengawas) serta 2 JP XI AT 2 (guru YDH mengawas). Hasil tidak berubah dengan waktu 30 dtk dan tiga benih berbeda, jadi ini macet pada optimum lokal, bukan kekurangan waktu.
- **Belum diukur:** kerapian (jam kosong guru, sebaran mapel), karena belum ada preferensi berbobot.
- **Langkah berikutnya untuk solver:** dikerjakan pada 11.5i (jadwal awal, rantai geser, ruang prioritas lunak).

### 11.5i Solver langkah 2b: jadwal awal, rantai geser, ruang prioritas lunak (27 Nov 2026, malam)

- **Temuan penyebab sisa ASAS:** jadwal aSc ASAS menempatkan P4E, PMM, dan lainnya di B3 padahal ruang prioritas beban itu hanya I1 atau D1 (ruang ujian, terkunci). Jadi di lapangan ruang prioritas adalah pilihan utama, bukan syarat mutlak, sedangkan solver memperlakukannya wajib (aturan 11.4 #1, usulan awal saya). Itu penyebab 8 JP sisa, bukan keterbatasan pencarian.
- **Opsi baru solver (`OpsiSusun`):**
  - `prioritasLunak`: ruang prioritas = pilihan utama; bila penuh atau terkunci, boleh ruang lain yang diizinkan (jenis ruang mapel, tanpa ruang terlarang) dengan biaya 8 per pemakaian. Bawaan solver tetap wajib; di UI Susun Otomatis kotak centang "Ruang prioritas boleh diganti" aktif secara bawaan (mengikuti keputusan Benny soal B3 dan kenyataan jadwal aSc), bisa dimatikan.
  - `awal`: jadwal awal (jadwal induk). Tiap pertemuan ditempatkan di posisi semula bila sah menurut aturan kegiatan; yang tidak sah diganti. Memindahkan pertemuan dari posisi awal berbiaya 40, sehingga yang bergeser hanya yang perlu atau yang jelas lebih rapi. Berbeda dari `tetap` (tidak boleh digeser). UI: cara "Mulai dari jadwal induk" (hanya muncul pada kegiatan).
  - `kedalaman`: rantai geser. Penghalang yang ikut buntu menggeser penghalangnya sendiri sampai kedalaman tertentu (UI memakai 3), dengan pemulihan penuh bila gagal.
- **Hasil tolok ukur ulang (prioritas lunak, kedalaman 3, 0 pelanggaran, semua kegiatan sisa 0):**

| Kegiatan | Kebutuhan JP | Dari nol | Dari jadwal induk | Slot induk bergeser |
|---|---|---|---|---|
| Pemadatan TKA | 1056 | 1056 | 1056 | 151 dari 976 |
| TKA Gel. 1 | 595 | 595 | 595 | 80 dari 670 |
| TKA Gel. 2 | 1000 | 1000 | 1000 | 37 dari 1036 |
| ASAJ Praktik XII | 96 | 96 | 96 | 0 dari 92 |
| UKK XII | 720 | 720 | 720 | 65 dari 591 |
| ASAS | 239 | 239 | 239 | 134 dari 240 |

- **Kontribusi tiap perubahan (tanpa lunak, dari nol):** rantai geser (kedalaman 3) saja menutup sisa Pemadatan dan TKA Gel. 2 (2 dan 1 JP). Sisa ASAS 8 JP hanya tertutup oleh prioritas lunak. ASAS kini lebih baik daripada aSc: 239 JP tanpa bentrok pengawas (aSc 4 JP bentrok).
- **Angka "bergeser"** menghitung slot induk yang tidak muncul pada waktu yang sama; sebagian besar wajar karena beban dan pola jam kegiatan memang berbeda dari induk (ASAS: hanya 5 kelas dengan beban ujian khusus).
- **Belum:** kerapian belum diukur (preferensi berbobot belum ada); ruang cadangan yang dipakai belum ditandai di hasil (perlu agar admin tahu beban mana yang pindah ruang).

### 11.5j Ruang prioritas menurut konteks, penanda ruang pindah (27 Nov 2026, malam)

- **Keputusan Benny:** kelonggaran ruang prioritas bergantung pada situasi. Pada kegiatan (mis. ASAS memperbolehkan PART ke B3 karena ruang lain sudah habis, dan kegiatan itulah prioritasnya) ruang prioritas lunak. Pada jam reguler ruang prioritas lebih ketat; tidak mutlak 100% karena SMK memang kekurangan ruang atau ruang sangat pas, tetapi cadangan bukan pilihan yang diambil sembarangan.
- **Dilaksanakan:** `prioritasLunak` kini boleh bernilai `'bilaPerlu'`. Solver menyusun dulu dengan ruang prioritas wajib (60% waktu); hanya bila ada JP yang tidak muat, menyusun lagi dari hasil pertama dengan ruang cadangan berbiaya 60 (`biayaRuangCadangan`, bawaan 8 untuk kegiatan), lalu memakai hasil yang lebih penuh. UI Susun Otomatis: pada kegiatan = lunak biasa (8), pada jadwal reguler = 'bilaPerlu'; kotak centang tetap bisa dimatikan (wajib mutlak).
- **Pengukuran pada Gasal 2026/2027 reguler (346 beban, 1200 JP, kedalaman 3):** ruang prioritas wajib sudah menempatkan 1200/1200 JP tanpa ruang pindah. Dengan lunak (biaya 8 hingga 120) hasilnya juga 1200/1200 tetapi 71 sampai 82 JP berpindah ke ruang cadangan tanpa keuntungan nyata; karena itu reguler memakai 'bilaPerlu', bukan lunak penuh.
- **Penanda ruang pindah:** `ruangDiluarPrioritas(p, slots)` mendaftar beban yang sebagian pertemuannya berada di luar ruang prioritas. Panel hasil Susun Otomatis menampilkan tabel "N beban memakai ruang di luar prioritas" (kelas, mapel, guru, JP, ruang prioritas → ruang dipakai).
- **Perbaikan terkait:** panel hasil kini mencari beban pada beban yang benar-benar dipakai menyusun (pada kegiatan: beban kegiatan), bukan `p.beban` induk; sebelumnya sisa beban kegiatan bisa tidak tampil.

### 11.5k Langkah 4: lapisan AI (27 Nov 2026, malam)

- **Prinsip (tetap):** AI hanya mengusulkan **instruksi terstruktur**; kode memvalidasi dan menerapkan; admin memutuskan Terapkan atau Tolak. AI tidak pernah menulis slot jadwal. Solver menyusun, validator memeriksa.
- **Modul (`src/ai/`):**
  - `instruksi.ts`: kosakata instruksi (`ubahJp`, `hapusBeban`, `tambahBeban`, `ruangBeban`, `guruTidakTersedia`, `ruangTerlarang`, `kunciRuang`, `susun`), pengurai yang menolak bentuk salah atau bidang asing, pemetaan KODE ke id (kode tidak dikenal = galat, tidak ditebak), dan penerapan **semua-atau-tidak-sama-sekali** dengan fungsi yang sama dengan tab Beban (salin-saat-diubah pada kegiatan; kelas yang bebannya diubah menjadi kelas terdampak dan itu diberi tahu). Pratinjau (`rencanakan`) bekerja pada salinan.
  - `klien.ts`: klien Gemini untuk browser (instruksi sistem, riwayat, keluaran JSON), pemilahan galat (menit, harian, kunci tidak sah, model tidak ada, sibuk) dan pembacaan batas dari balasan 429; dipindahkan dari `superapp-te/apps/api/src/modules/ai/gemini.ts`.
  - `rotasi.ts`: rotasi kunci x model meniru `layanan.ts` superapp-te: model utama dicoba di **semua kunci** dulu, baru model cadangan; batas per menit dan per hari per kunci x model (bawaan model rekomendasi, diganti batas dari Google bila ada), jatah harian direset menurut waktu Pasifik, kunci tidak sah dinonaktifkan, status tersimpan di IndexedDB. Daftar model bawaan sama dengan superapp-te (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, lalu model lain); bisa diubah di Pengaturan.
  - `brankas.ts`: kunci API terenkripsi PIN (PBKDF2-SHA256 250.000 iterasi + AES-GCM) di IndexedDB; PIN tidak disimpan, kunci terbuka hanya di memori tab. Keputusan 11.1 #10 (kunci tidak masuk repo) terpenuhi.
  - `prompt.ts`: instruksi sistem (aturan keras, kosakata, bentuk JSON) dan ringkasan data **hanya berisi kode** (tanpa nama lengkap, NIP, tanggal lahir); potret data untuk mendeteksi perubahan admin.
  - `sesi.ts`: percakapan dengan memori sesi (riwayat teks tanpa data; data terbaru disisipkan di pesan terakhir). Hal di luar percakapan dikirim ke AI sebagai catatan sistem: admin menerapkan atau menolak usulan, mengubah data sendiri, hasil penyusunan. Bila validator menolak usulan, AI diberi satu kesempatan memperbaiki sebelum admin melihatnya.
- **UI:** tab **Asisten AI** (`src/ui/ai.ts`): buat atau buka brankas dengan PIN, ruang chat, kartu usulan (daftar perubahan, peringatan, Terapkan atau Tolak), dan Pengaturan (kunci, model utama dan cadangan, batas per menit dan per hari, pemakaian per kunci x model, galat terakhir, ganti PIN). Menerapkan usulan memeriksa ulang pada data saat ini; bila ada instruksi `susun`, penyusunan dijalankan dengan pilihan itu dan hasilnya tetap harus diterapkan admin di tab Susun Otomatis.
- **Batasan yang disengaja:** (1) `guruTidakTersedia` dan `ruangTerlarang` adalah aturan global (belum ada aturan per kegiatan), jadi hanya diterima pada jadwal induk; `kunciRuang` hanya pada kegiatan. (2) Solver belum mengenal preferensi berbobot (mis. praktik pagi): permintaan itu masuk "belum didukung", tidak diakali. (3) Belum ada instruksi tingkat slot (tempatkan, pindah, tukar); sementara lewat Grid. (4) Penyedia Groq belum dipasang (hanya Gemini); antarmuka `KlienAi` siap untuk itu.
- **Pengujian:** 223 tes, termasuk alur utuh tab Asisten AI dengan DOM minimal dan Gemini palsu (buat brankas, kirim, usulan, terapkan, catatan keputusan ikut pesan berikutnya, kunci ditolak). **Belum diuji dengan Gemini sungguhan** (butuh kunci Benny) dan belum dilihat di peramban.

### 11.5l Halaman publik (28 Nov 2026)

- **Alamat:** halaman publik di alamat utama (`/`), admin di `#/admin` (pindah antar keduanya memuat ulang halaman; kode admin dimuat terpisah sehingga halaman publik ringan di ponsel: sekitar 17 kB, bukan 1 MB). Admin punya tombol "Halaman publik"; halaman publik punya tautan kecil "Admin" di kaki.
- **Data terbit:** `data/terbit/jadwal.json` (`src/terbit/format.ts`), berbentuk `{format, versi, diterapkan, proyek}`. `bangunTerbit()` menyaring data kerja: aturan, pelanggaran yang diterima, ruang terkunci, tugas pengawas, rombel tanpa ruang, daftar putih ruang, prioritas dan larangan ruang, pola pertemuan, dan **catatan kegiatan** tidak ikut. Struktur tetap `Proyek`, jadi fungsi jadwal yang sama dipakai admin dan publik (jadwal publik = jadwal admin, dijaga tes). `periksaPrivasi()` menolak kunci bernama NIP/lahir/token dan angka mirip NIP (16 sampai 18 digit); bila ada, `bangunTerbit` melempar galat.
- **Temuan saat uji tampilan:** catatan kegiatan (sumber PDF, keputusan lapangan) sempat tampil di banner halaman publik. Catatan itu catatan admin, jadi tidak diterbitkan; kegiatan belum punya "keterangan publik" terpisah (bisa ditambah bila perlu).
- **Penyajian berkas:** plugin Vite `terbit` menyajikan berkas itu sebagai `terbit/jadwal.json` (dev dan hasil build), jadi commit ke `data/terbit/` memicu deploy dan halaman publik membacanya dari asal yang sama (aman untuk CNAME nanti). Halaman publik memuat dengan `cache: 'no-cache'`.
- **Tampilan (mobile-first):** pilih Kelas, Guru, atau Ruang; pilihan entitas (daftar bawaan peramban, kelas dikelompokkan per tingkat); tanggal dengan panah sebelumnya/berikutnya (melompati akhir pekan), "Hari ini", dan pemilih tanggal; **Per hari** (kartu per blok pelajaran dengan waktu, guru, ruang, penanda "sedang berlangsung" untuk hari ini, istirahat sebagai pita) dan **Per pekan** (tabel pelajaran ke-n x hari, lima kolom muat di layar 390 px). Banner untuk libur, akhir pekan, kelas yang tidak belajar di sekolah (PKL/PJJ), kegiatan yang berlangsung, dan agenda kalender akademik. Pilihan terakhir disimpan di peramban dan di alamat (`#/?m=..&id=..&t=..&v=..`) sehingga bisa dibagikan.
- **Data awal terbit:** dibangun dari data Tahun 2026/2027 bawaan (`TULIS_TERBIT=1 npx vitest run test/terbit.test.ts`). Nama guru, kode, dan jadwal itu sudah ada di repo publik sebelumnya.
- **Pengujian:** 239 tes (16 baru: privasi, bolak-balik JSON, 48 JP per kelas, konsistensi kelas/guru/ruang, status hari, pelolosan HTML, pemuatan gagal) dan dilihat di Chrome ukuran ponsel (390 px).
- **Belum:** tombol Terapkan (token GitHub + PIN) yang membuat berkas terbit dari admin; cetak dan unduh dari halaman publik; perapian UI ponsel (menunggu review Benny); keterangan publik per kegiatan.

### 11.5m Revisi halaman publik setelah dicoba di ponsel (28 Nov 2026)

Masukan Benny setelah melihat di ponsel dan perubahannya:
- **Tab Semua (tampilan awal):** matriks semua kelas (atau guru, atau ruang) x semua hari, tiap hari memakai kolom skema harinya sendiri (pembiasaan, pelajaran, istirahat sebagai kolom sempit hijau). Jam berurutan dengan mapel dan ruang sama digabung (colspan) dan terpotong istirahat. Kode di kotak = mapel (kelas pada baris guru/ruang); sentuh kotak untuk rincian (lembar bawah: waktu, jam ke-, mapel, guru, ruang). Kelas yang tidak belajar di sekolah diarsir. Pilihan: baris Kelas/Guru/Ruang; **zoom** Peta (muat satu layar, hanya warna), Sedang, Besar; dan **filter hari**: memilih satu hari membuat seluruh kelas muat di layar ponsel tanpa geser, dengan huruf terbaca. Kepala tabel dan kolom nama menempel saat digeser.
- **Panah geser** (kiri/kanan) di samping pilihan kelas, guru, dan ruang.
- **Per pekan kembali ke bentuk grid awal:** baris Pagi (pembiasaan dengan singkatan **PMB**, hanya pada hari bersekema 11 dan 9), baris pelajaran ke-n, dan baris istirahat; jam berurutan dengan guru dan mapel sama menjadi satu kotak (rowspan); istirahat memotong kotak; skema tiap hari tampil di kepala kolom. Pada skema 10 baris Pagi kosong dan pelajaran pertama langsung di baris 1. Per hari: pembiasaan ditampilkan dengan singkatannya.
- Singkatan non-KBM: Pembiasaan = PMB, Upacara = UPC, selain itu tiga huruf pertama; legenda tampil di bawah tabel.
- **Bawaan pertama kali dibuka:** tab Semua, semua hari, zoom Sedang; setelah itu pilihan terakhir diingat di peramban.
- Pengujian: 246 tes, dan dilihat di Chrome ukuran ponsel (390 px).
- **Nomor jam di tabel per pekan (revisi 28 Nov, keputusan Benny):** di tampilan publik nomor jam mengikuti poster skema hari itu: pada skema 11 dan 9 pembiasaan adalah jam 1 dan pelajaran pertama jam 2; pada skema 10 pelajaran pertama jam 1. Karena istirahat tiap skema jatuh pada posisi berbeda terhadap nomor poster, baris tetap diratakan menurut urutan pelajaran (supaya istirahat sejajar dan kotak terpotong benar), dan **tiap hari punya lajur nomor kecil sendiri** di kiri kolomnya (diganti satu lajur tunggal pada 30 Nov, lihat 11.5v). Tampilan admin tetap memakai penomoran internal.
- **Cache versi lama (28 Nov):** GitHub Pages menyimpan index.html di cache peramban beberapa menit, sehingga pengunjung bisa melihat kode lama setelah pembaruan (data terbit tidak terdampak karena `no-cache`). Build menulis `versi.json` (penanda build); halaman membandingkannya dengan penandanya sendiri saat dibuka dan setiap kali kembali terlihat (paling sering tiap 5 menit). Bila berbeda, halaman memuat ulang sekali lewat alamat `?v=<penanda>` (kunci cache baru, hash dipertahankan); bila masih berbeda muncul tombol Muat ulang. Tidak aktif di mode dev. Pilihan tampilan yang tersimpan (kelas, tab, zoom) tidak ikut hilang.
- **Keputusan Benny (28 Nov):** token GitHub untuk Terapkan disimpan di brankas PIN yang sama dengan kunci Gemini (satu PIN). Urutan: Terapkan, lalu perapian UI, lalu hosting.

### 11.5n Terapkan ke repo (28 Nov 2026)

- **Tab Terapkan** di admin: (1) ringkasan yang akan terbit (jumlah kelas, guru, ruang, semester, kegiatan, ukuran) dan waktu versi yang sedang tayang, (2) pemeriksaan, (3) akses ke repo, (4) tombol Terapkan dengan catatan opsional yang masuk ke pesan commit.
- **Gerbang** (`src/terbit/gerbang.ts`): memeriksa semua pekan semua semester dengan validator yang sama dengan Conflict Inspector (termasuk aturan kegiatan; pelanggaran yang sudah "diterima" tidak dihitung). Bawaan hanya pekan yang belum berakhir (pekan lampau tidak perlu memblokir terbit; kotak centang untuk memeriksa semuanya). Bila ada pelanggaran, Terapkan nonaktif kecuali admin menyalakan "Terapkan meskipun masih ada N pelanggaran" (keputusan sadar). 47 pekan diperiksa sekitar 0,2 detik. Pada data sekarang pekan 28 Sep sampai 23 Okt (Pemadatan) memang membawa temuan sumber (NJT ganda, X TE 1 IPA di N2), sehingga hanya terlihat bila pekan lampau ikut diperiksa.
- **Brankas bersama** (`src/ui/brankasSesi.ts`): satu PIN membuka kunci Gemini dan token GitHub (keputusan Benny, 28 Nov). Isi brankas bertambah `token` (opsional; brankas lama tanpa token tetap terbuka). Dibuka atau dikunci di satu tab, berlaku di tab satunya; brankas bisa dibuat dari tab mana pun (dari Terapkan cukup token, kunci Gemini ditambah belakangan di Asisten AI).
- **GitHub** (`src/terbit/github.ts`): GET berkas untuk mengambil sha lalu PUT ke Contents API (cabang main, `data/terbit/jadwal.json`), token fine-grained di header Bearer. Isi dibandingkan dengan yang ada di repo tanpa memperhitungkan waktu penerapan; bila sama tidak dibuat commit (berkas di atas 1 MB tidak dikirim isinya oleh GitHub, jadi perbandingan gagal dan commit tetap dibuat, tidak berbahaya). Galat dipetakan ke pesan jelas: token ditolak (401), izin kurang (403), repo/akses tidak ada (404), berkas berubah saat menyimpan (409/422), batas permintaan, jaringan. Token tidak pernah ikut pesan galat atau tampil utuh (hanya 4 huruf awal dan akhir).
- **Cara membuat token:** github.com/settings/personal-access-tokens/new, Fine-grained token, Only select repositories (app-jadwal-sekolah), Repository permissions: Contents Read and write (tanpa izin lain), masa berlaku (mis. 90 hari).
- **Alur setelah Terapkan:** commit di main memicu GitHub Actions (tes lalu build lalu deploy); situs memperbarui diri setelah 1 sampai 2 menit. Halaman publik membaca data dengan `no-cache` dan pemeriksa versi (11.5m) menangani kode lama.
- **Pengujian:** 258 tes (baru: base64 UTF-8 dan SHA blob git, buat dan perbarui berkas, tanpa perubahan, semua kode galat, brankas dengan token, gerbang, alur lengkap tab Terapkan dengan GitHub palsu). Dicoba di Chrome dengan GitHub palsu (PUT berisi pesan, cabang, dan isi terbit). **Belum diuji dengan token GitHub sungguhan** (hanya Benny yang boleh memasukkannya).

### 11.5o Poles UI: alasan tanpa KBM, kode di kotak, ringkas admin (28 Nov 2026)

- **Alasan tidak ada KBM per kelas.** `Kegiatan.keteranganTingkat` dan `Semester.keteranganTingkat` (peta tingkat → `{kode, nama}`) menyimpan alasan, mis. XII = UKK, X = ASAS, XI = PKL. Urutan: kegiatan lebih dulu, lalu semester; bila tak ada, dipakai jenis kegiatan, lalu "Lain". `migrasiPola` mengisi data sekolah bawaan (k-asaj, k-ukk, k-asas, k-pkl-xii-*, semester Gasal XI = PKL) hanya bila belum ada. Isian ini berasal dari nama kegiatan dan keterangan Benny (kelas XI PKL sampai 12 Des); **belum bisa diubah dari UI admin** (menunggu konfirmasi).
- **Tab Semua (publik).** Kotak "tdk. KBM" diganti kode alasan berwarna (PKL biru, UKK ungu, ASAS jingga, ASAJ merah muda, TKA hijau). Tiap kotak jadwal memuat tiga baris: mode Kelas = mapel/guru/ruang, mode Guru = kelas/mapel/ruang, mode Ruang = kelas/mapel/guru. Tinggi kotak Sedang 31 px, Besar 40 px. Di bawah tabel ada legenda: alasan, mapel, guru, ruang yang tampil pada tabel.
- **Admin, Jadwal Berlangsung.** Lencana per hari diganti satu lencana per kegiatan (dengan rentang hari bila tidak sepekan penuh); agenda dilipat menjadi "Agenda pekan ini (N)".
- **Admin di ponsel.** Header lebih pendek (nama sekolah disembunyikan, tombol satu baris yang bisa digeser); kartu Kunci API memakai baris yang membungkus sehingga tombol tidak terpotong.
- **Revisi setelah dicoba di ponsel (28 Nov, 10.50).** Kode pembiasaan di tampilan publik diganti **P1** (bukan PMB). Header jam di tab Semua kembali berupa nomor (1, 2, 3, ...): pembiasaan = 1 pada skema 11 dan 9; kolom istirahat diberi ikon cangkir kecil. Garis putus-putus tegak menandai sekat P1 dan istirahat dan menembus semua baris (digambar sebagai lapisan di atas tabel, sehingga ikut menembus kotak yang digabung seperti ASAS atau PKL). Legenda mapel, guru, dan ruang berbentuk tabel Kode | Nama (dua bagian berdampingan di layar lebar). Master Data di ponsel: tiap baris menjadi kartu dua kolom dengan label di atas isian dan tombol Hapus di bawah; di layar lebar tetap tabel. Kelas Tailwind untuk lebar kolom harus ditulis utuh (mis. `sm:w-16`), jangan dirangkai dengan kode karena tidak akan ikut dibangun.
- **Tempat mengatur skema dan pola jam:** tab Skema & Kalender. Sub-tab "Template skema jam" berisi skema 11/10/9/8 (baris, durasi, warna, tipe non-KBM/pelajaran/istirahat). Sub-tab "Pola mingguan" menentukan skema tiap hari kerja; pola baru dibuat dengan "+ Pola baru". Pola dipasang pada kegiatan lewat Periode & Jadwal > kegiatan > Ubah info… > Pola jam. Skema 10 dan 8 tidak punya baris pembiasaan.
- **Revisi 28 Nov 11.15 (daftar skema, istilah, garis hari).** Di Skema & Kalender, daftar **Skema mingguan** dan **Template skema jam** kini berupa baris ringkas (nama, ringkasan seperti 11·10·10·11·9 = 48 JP, lencana Default/dipakai); klik satu baris membuka **modal** untuk mengubah isinya (Esc, ×, atau Selesai menutup; posisi gulir modal dipertahankan saat render ulang). Keadaan modal: `ui.dlgSkema`. Selisih kapasitas skema mingguan default tampil sebagai lencana di baris, rincian per kelas dilipat di modal. **Istilah:** kombinasi skema per hari dalam sepekan disebut **Skema mingguan** (dulu "Pola mingguan"); template 11/10/9 tetap "Template skema jam". Nama yang tersimpan di data (mis. "Pola Pemadatan TKA", "Pola ASAS & ASAJ") tidak diubah otomatis; ubah lewat modal. Nama bawaan skema mingguan default kini "Skema reguler". Nama internal kode (`polaReguler`, `daftarPola`, dst.) tetap. Tampilan publik: garis padat gelap di batas antar hari pada tab Semua, dan border kiri tebal pada kolom nomor jam tiap hari di tabel Per pekan.

### 11.5p Kalender akademik publik (28 Nov 2026, siang)

- **Usulan Benny (28 Nov, 13.00):** kalender akademik layak punya versi publik. Dikerjakan sebagai tab kelima **Kalender** di halaman publik (`src/publik/kalender.ts`), hanya membaca data terbit; tidak memuat kode admin.
- **Tampilan:** panah bulan; grid Senin-Minggu dengan titik warna per jenis kegiatan (maksimal empat), hari libur penuh (jenis libur untuk semua kelas) berlatar merah muda, akhir pekan abu-abu, tanggal hari ini bertanda biru; menyentuh tanggal membuka kartu rincian (status hari, skema, semester, agenda hari itu); di bawahnya daftar **Agenda bulan itu** (nama, rentang, jenis, sasaran "Semua kelas" atau "Kelas X, XII"). Kegiatan yang mengubah jadwal (TKA, ASAS, UKK, PKL, ...) berlabel "Mengubah jadwal" dan punya tombol "Lihat jadwal" ke tab Semua pada pekan itu; kartu rincian punya "Lihat jadwal hari ini". Hari akhir pekan hanya menampilkan acara satu hari (sama dengan kalender admin). Alamat: `#/?m=kalender&bl=YYYY-MM&t=tanggal`.
- **Temuan data (diperbarui di 11.5q):** agenda berjenis libur untuk semua kelas semula tidak mengubah jadwal; sekarang meniadakan KBM (lihat 11.5q).
- Warna jenis kegiatan dipindah ke `src/model/warnaJenis.ts` (dipakai admin dan publik).

### 11.5q Libur umum, penggabungan agenda, dan cetak buku jadwal (28 Nov 2026, siang)

- **Jawaban Benny (13.13):** libur seharusnya tidak menampilkan jadwal, tetapi sebagian tanggal merah siswa tetap berangkat (mis. 17 Agustus: upacara). Agenda yang sama dengan kegiatan digabung; pakai data yang paling pasti dan detail. Cetak lebih dulu: buku per kelas/guru/ruang A4; berikutnya rekap satu halaman semua kelas, denah, dan penjelasan kode.
- **Libur umum:** `liburUmum(k)` (model/kalender.ts) = agenda berjenis `libur` untuk semua kelas. `skemaUntukTanggal` memperlakukannya sebagai libur (tanpa KBM) di dalam rentangnya. Agenda berjenis lain (mis. `upacara` 17 Agustus) tidak meniadakan KBM. Libur sebagian (LS1/LS2 untuk X dan XI) tetap hanya informasi. Validator melewati hari tanpa KBM sehingga tidak ada pelanggaran "tidak muat" pada hari libur; hasil gerbang Terapkan tidak berubah.
- **Yang perlu ditinjau Benny:** agenda libur untuk semua kelas yang siswanya sebenarnya berangkat harus diubah jenisnya (kegiatan modal) agar jadwal tetap tampil.
- **Penggabungan agenda (`gabungkanKalender`, publik/kalender.ts):** agenda digabung ke kegiatan pengubah jadwal bila tanggalnya beririsan dan memakai akronim sama (TKA, ASAJ, PKL, ...; UK3 = UKK, PSAS = ASAS). Kegiatan memegang nama dan rentang; agenda tampil sebagai baris "Termasuk: ...". Pada data terbit 7 dari 64 entri tergabung (TKA G1 dan G2, ASAJ Praktik dan Teori, awal dan akhir PKL XII). Agenda tanpa pasangan tetap berdiri sendiri.
- **Cetak buku (HTML, kemudian digantikan PDF di 11.5r):** tombol "Cetak A4: Pekan ini / Semua kelas|guru|ruang" pada tab Kelas, Guru, Ruang. Satu halaman A4 landscape per entitas untuk pekan terpilih: judul, rentang pekan, kegiatan, tabel pekan (baris dipadatkan, warna tercetak), serta penjelasan kode mapel/kegiatan, guru, dan ruang yang muncul di halaman itu (jenis yang sama dengan judul tidak diulang). Memakai `window.print()` dan `@media print` (hanya `#cetak` tampil); "unduh" = Simpan sebagai PDF di dialog cetak. Diperiksa lewat PDF: 30 kelas = 30 halaman, 61 guru = 61, 34 ruang = 34, tidak ada halaman tumpah.
- **Cetak tahap 2a, rekap satu halaman (28 Nov, siang):** tab Semua punya tombol "Cetak rekap pekan ini: A4 | F4". Matriks semua kelas x semua hari (kolom per skema hari, isi kotak 3 baris kode: mapel / guru / ruang, jam berurutan digabung, garis sekat P1 dan istirahat) dicetak satu halaman landscape tanpa gulir: A4 (lebar 1056 px, baris 21 px, huruf 6 px) atau F4 (1180 px, baris 22 px, huruf 6,5 px); ukuran kertas dipasang lewat `@page` yang disisipkan bersama isi cetak. Diperiksa lewat PDF: 30 kelas muat satu halaman pada A4 maupun F4. Mode baris mengikuti pilihan (Kelas/Guru/Ruang); baris yang tidak muat satu halaman (61 guru) dibagi rata ke beberapa halaman dengan kepala tabel diulang dan penanda "Halaman i dari n". Halaman terakhir = **Penjelasan kode** (cara membaca kotak, kelas tidak belajar di sekolah, mapel dan kegiatan, ruang beserta namanya, guru beserta namanya; hanya kode yang tampil pada pekan itu). Fungsi: `rekapCetak`, `halamanKode`, `kodeRekap` (publik/cetak.ts); `tabelSemua` menerima ukuran cetak.
- **Berikutnya (tahap 2b):** halaman denah ruang. Perlu keputusan bentuk: berkas site plan berupa PDF, sedangkan data ruang di aplikasi hanya punya kode, nama, jenis, dan kategori (belum ada letak atau blok).

### 11.5r Cetak PDF landscape, tombol ikon tunggal, tampilan aSc (28 Nov 2026, sore)

- **Masalah:** di Chrome Android milik Benny dialog cetak mengabaikan orientasi `@page`, jadi hasil cetak tetap portrait. Cetak HTML (`window.print()`) dihapus seluruhnya (`src/publik/cetak.ts`, CSS `#cetak`, tombol lama); diganti PDF yang dibuat di peramban dengan ukuran halaman landscape pasti.
- **Penulis PDF sendiri (`src/publik/pdf/penulis.ts`):** tanpa pustaka luar (pemasangan `pdf-lib` ditolak oleh pemeriksa izin, jadi tidak dipaksakan). Font dasar Helvetica dan Helvetica-Bold (kode WinAnsi, tabel lebar dari metrik resmi), persegi, garis, teks tegak, klip. A4 = 841,89 x 595,28 pt, F4 = 935,43 x 609,45 pt.
- **Tombol:** satu tombol ikon printer di kepala halaman (tersembunyi di tab Kalender) membuka dialog: **Isi** (tab Semua: rekap pekan ini atau satu halaman per kelas/guru/ruang; tab per-entitas: yang sedang dibuka atau semua), **Tampilan** (bawaan atau aSc timetable), **Kertas** (A4 atau F4). Tombol "Buat PDF" menghasilkan tautan Buka dan Unduh (`jadwal-kelas-2026-11-23.pdf`, dst.).
- **Tampilan bawaan:** sama dengan tabel Per pekan (hari ke samping, warna per mapel, istirahat sebagai blok hijau muda) plus legenda kode. **Rekap** hanya bawaan, selalu satu halaman untuk kelas (guru dibagi rata ke beberapa halaman) ditambah halaman penjelasan kode.
- **Tampilan aSc (`pdf/asc.ts`):** meniru ukuran dan tata letak PDF aSc Timetable (hari ke bawah, nomor pelajaran ke samping dengan waktu, kolom istirahat abu-abu, kotak bergaris hitam). Kelas: nama guru kiri atas, kode mapel tebal di tengah, ruang kanan bawah. Guru/ruang: kode mapel kiri atas, kelas tebal di tengah, ruang (guru) atau kode guru (ruang) kanan bawah. Tanpa merek aSc. Nomor kolom mengikuti skema 11; hari berskema lain diberi catatan di bawah tabel.
- **Kolom istirahat aSc (revisi 28 Nov, 14.40):** pekan bercampur skema (mis. Senin sampai Kamis istirahat setelah jam 3 dan 6, Jumat skema 8 setelah jam 4 dan 7) semula menghasilkan empat kolom "Ist.". Kini gaya aSc memakai pola istirahat hari yang paling umum (`susunLembar(..., { istirahat: 'acuan' })`), kolom diberi nama "Break 1", "Break 2" seperti aSc, kolom abu-abu hanya pada hari yang memang istirahat di situ, dan istirahat hari yang berbeda digambar sebagai garis tebal dengan catatan di bawah tabel. Gaya bawaan tetap memakai baris istirahat gabungan (sejajar antarhari) tetapi hijau hanya pada hari yang istirahat di baris itu.
- **Susunan bersama (`publik/lembar.ts`):** model netral satu pekan (baris pagi/jam/istirahat, kotak per hari, waktu menurut skema) dipakai kedua gaya; `kotak.ts` memuat `barisKotak` dan `warnaAlasan` yang dipakai juga oleh halaman web.
- **Tanpa garis putus-putus:** sekat P1 dan istirahat di tab Semua memakai blok warna penuh seperti di admin; hanya batas antarhari yang berupa garis padat. Tab "Jadwal Berlangsung" di admin kini dibuka pada "Semua".
- **Gagasan berikutnya (belum dikerjakan):** AI di gelembung chat admin menerima perintah bahasa sehari-hari untuk mengubah kalender dan kegiatan (menambah acara, menggeser UKK satu pekan, membuat kegiatan ASTS) dan menjawab pertanyaan dari data tersimpan. Prinsip tetap: AI mengusulkan instruksi terstruktur, kode memvalidasi, admin menyetujui.

### 11.5s Sinkron GitHub, paket cadangan lengkap, dan kembali ke bawaan (28 Nov 2026, sore)

- **Masalah (Benny, 14.42):** nama skema yang diubah dan diterapkan kembali ke "Pola ..." setelah pembaruan, karena draf admin hanya ada di IndexedDB per peramban (dihapus saat membersihkan cookie dan data situs) dan Terapkan hanya menyimpan berkas terbit tersaring yang tidak pernah dibaca balik oleh admin. Selain itu `muatDraf` mengembalikan null bila draf tidak lolos validasi, lalu simpan otomatis menimpanya dengan data bawaan.
- **Berkas admin di repo publik yang sama:** `data/admin/proyek.json`, format `{format: 'jadwal-smkn-bansari-admin', versi: 1, disimpan, proyek}`. Berisi seluruh data kerja (skema jam, skema mingguan, kalender dan kegiatan beserta catatan, ruang kunci dan pengawas, semester, master, beban, aturan, pelanggaran diterima, semua versi jadwal). Tidak memuat token, kunci AI, maupun pengaturan peramban; `periksaPrivasi` menolak angka mirip NIP. **Perhatian:** repo ini publik, jadi isi berkas ini dapat dibaca siapa pun yang tahu alamatnya (aturan, catatan keputusan, penugasan pengawas ikut). Terpisah dari berkas terbit tersaring. Workflow Pages mengabaikan commit yang hanya menyentuh `data/admin/**` (`paths-ignore`).
- **Tombol Sinkron (terpisah dari Terapkan):** membuka modal yang membandingkan draf lokal dengan berkas GitHub per bagian (Skema jam, Skema mingguan, Kalender dan kegiatan, Semester, Guru, Mapel, Kelas, Ruang, Beban, Aturan, Jadwal, Lainnya). Satuan banding adalah butir bernama (satu guru, satu beban, satu kegiatan, satu versi jadwal utuh), dibandingkan lewat JSON berurutan kunci stabil (`src/sinkron/banding.ts`). Status per butir: hanya di sini, hanya di GitHub, bentrok (berubah di keduanya), atau berbeda (belum ada acuan).
- **Acuan tiga arah:** setelah tiap sinkron, isi berkas dan sha disimpan di IndexedDB (store `sinkron`, DB versi 4) sebagai dasar. Keputusan: dasar disimpan sebagai isi lokal, bukan diambil ulang lewat sha commit. Tanpa dasar (peramban baru) semua perbedaan berstatus "berbeda" dan harus dipilih per bagian atau per butir.
- **Pilihan arah:** Ambil semua dari GitHub; Kirim semua dari sini; Gabung otomatis (yang hanya berubah satu sisi diambil, bentrok dipilih satu per satu lewat Rincian); atau tombol per bagian (Pakai GitHub / Pakai di sini). Hasil gabungan selalu menyamakan lokal dan GitHub (dikirim bila berbeda dengan GitHub). Mengirim memakai token dari brankas yang sama dengan Terapkan; PIN bisa dimasukkan langsung di modal.
- **Pengaman penimpaan:** penulisan memakai sha berkas saat dibandingkan. Bila admin lain menyimpan di antaranya, GitHub menolak (409/422), perbandingan dimuat ulang, tidak ada yang tertimpa. Berkas GitHub yang tidak terbaca ditampilkan galatnya dan hanya bisa ditimpa dengan konfirmasi.
- **Draf lokal kosong atau rusak:** aplikasi tidak lagi diam-diam memakai data bawaan. Draf rusak diamankan lebih dulu ke kunci `proyek-rusak`; spanduk di atas halaman menawarkan "Muat dari GitHub" atau "Pakai data bawaan" dan hilang setelah sinkron.
- **Paket cadangan (Ekspor JSON / Impor JSON):** `src/io/cadangan.ts`, format `jadwal-smkn-bansari-cadangan`. Isi: draf (diambil dari memori, bukan hanya yang sudah tersimpan), semua dataset tersimpan (termasuk yang tidak lolos validasi), pengaturan dan catatan pemakaian AI, penanda sinkron. Brankas (kunci Gemini dan token GitHub) hanya bila dicentang, tetap terenkripsi PIN; tidak pernah polos. Impor mengenali paket lengkap, berkas admin dari GitHub, dan ekspor proyek lama; paket diterapkan setelah konfirmasi yang merinci isinya (draf diganti, dataset ber-id sama ditimpa, pengaturan AI dan brankas diganti bila ada), lalu halaman dimuat ulang. Bagian yang tidak sah dilewati dengan peringatan. Tes bolak-balik memakai IndexedDB palsu: ekspor, kosongkan, impor, ekspor lagi menghasilkan paket yang sama persis.
- **Bawaan baru:** `tahun-2026.json` kini sama dengan keadaan terbit 28 Nov: empat skema mingguan dari aSc berawalan "Skema" (dulu "Pola"), ditambah "Skema Tanpa Pembiasaan" dan "Skema Full Pembiasaan" buatan admin, dan ASAS memakai Skema Tanpa Pembiasaan (`POLA_ADMIN_2026`, `PASANG_POLA_2026`, `terapkanPolaAdmin`; dibangun lewat tes pembangun data). Keputusan: perubahan masuk lewat pembangun, bukan sunting JSON langsung, supaya tes "berkas = hasil pembangunan" tetap berlaku.
- **Kembali ke bawaan:** Master Data > Data > "Kembali ke bawaan": pilih bagian (centang) yang dikembalikan, atau kembalikan semuanya. Bagian yang tidak dipilih dipertahankan persis; hasil yang tidak konsisten (mis. jadwal tanpa beban) ditolak dengan penjelasan. Bisa diurungkan (Ctrl+Z). Versi lama yang pernah disinkron atau diterapkan tetap di riwayat commit GitHub.
- **Diuji:** 20 tes baru (banding, gabungan tiga arah, alur dengan GitHub palsu termasuk dua perangkat dan balapan penulisan, bolak-balik cadangan, bawaan) dan satu uji peramban penuh dengan GitHub palsu (spanduk, repo kosong, brankas, kirim, bentrok, gabung, muat ulang, ekspor, bawaan) tanpa galat halaman.
- **Belum:** tidak ada pemeriksaan otomatis bahwa GitHub berubah saat aplikasi dibuka (sinkron hanya saat tombol ditekan); sinkron tidak mencakup dataset tersimpan (hanya draf, dataset ikut paket cadangan).

### 11.5t Perbaikan kecil dan Asisten AI untuk kalender (28 Nov 2026, sore)

**Kolom istirahat publik.** Pada tab Semua, Per pekan, dan Per hari, istirahat kini kolom kuning penuh (amber-100, ikon cangkir pada kepala) seperti grid admin, bukan lagi garis putus-putus hijau yang nyaris tak terlihat. Lebarnya 0,4 dari bobot kolom JP. Cetak PDF belum diubah.

**Perbaikan PIN modal Sinkron.** PIN dibaca sebelum modal digambar ulang (sebelumnya terbaca kosong sehingga dianggap salah).

**Asisten AI: kalender.** Asisten tetap hanya mengusulkan instruksi terstruktur; kode memvalidasi dan admin menyetujui. Tambahan:

| Operasi | Fungsi |
|---|---|
| `tambahKegiatan` | Kegiatan baru (punya versi jadwal kosong sendiri, kelas ikut induk, kelas tidak aktif semester dipertahankan, `tidakAktif` menambah kelas/tingkat) atau agenda (`agenda:true`, tidak mengubah jadwal). `selesai` kosong = satu hari. |
| `ubahKegiatan` | Mengubah nama, jenis, tanggal, untuk, hari berlaku, catatan, daftar kelas tidak aktif. Tidak menggeser tugas mengawas. Jenis libur tidak boleh ditukar dengan non-libur. |
| `geserKegiatan` | `hari` (7 = diundur satu pekan) atau `mulai` (+ `selesai`). Kode menghitung tanggal; tugas mengawas ikut digeser; jadwal khusus (versi) ikut karena terikat pada kegiatan. Peringatan bila bukan kelipatan 7 hari, pindah semester, atau melewati batas semester. |
| `hapusKegiatan` | Menghapus kegiatan atau agenda; peringatan bila jadwal khusus atau tugas mengawas ikut terbuang. |

Kegiatan dirujuk lewat id (disukai) atau nama persis; nama yang hanya cocok sebagian harus unik, selain itu dilaporkan ambigu beserta id kandidat (tidak ditebak). Semua operasi kalender berlaku di konteks mana pun dan semua-atau-tidak-sama-sekali, sama seperti operasi beban. Implementasi: `src/ai/kalenderAi.ts`.

**Menjawab dari data.** `ringkasData` kini memuat daftar semester dan seluruh kalender (id, tanggal berhari "Sen 2026-11-30", jenis, nama, untuk, hari, kelasTidakAktif bila beda dari dasar semester, jumlah pengawas/ruangKunci/slot jadwal khusus) serta "Hari ini" dari jam perangkat. Nama hari dihitung kode agar AI tidak menebak. Aturan prompt baru: pertanyaan dijawab dari data tanpa instruksi, dan acara yang tidak jelas memengaruhi KBM atau tidak ditanyakan balik. Perubahan kalender yang dibuat admin di luar chat ikut dilaporkan ke AI lewat potret.

**Batas yang disengaja.** Kegiatan yang baru dibuat belum bisa dipakai instruksi beban/kunci ruang pada usulan yang sama (terapkan dulu, lalu atur). Pola jam khusus kegiatan belum bisa dipilih lewat AI (atur dari tab Kalender).

### 11.5u Asisten AI sebagai jendela mengambang dengan riwayat dan sinkron (28 Nov 2026, malam)

Tab "Asisten AI" dihapus. Gantinya **balon bulat berlogo** di pojok kanan bawah semua halaman admin; ditekan, jendela percakapan mengambang muncul (desktop sekitar sepertiga lebar layar, bisa dilebarkan; ponsel hampir penuh dengan tepi, sudut bulat, dan bayangan agar tetap terlihat sebagai jendela). Jendela hidup di akar DOM sendiri (`#aiAkar`), jadi pindah tab, ganti periode, atau render ulang aplikasi tidak menutup atau mengosongkannya; buka/tutup dan lebar diingat (`localStorage aiJendela`). Tinggi di ponsel mengikuti `visualViewport` sehingga papan ketik tidak menutupi kolom pesan.

**PIN tidak diminta berulang.** Pilihan "Ingat di perangkat" 0/1/7/30 hari (bawaan 7). Yang disimpan hanya kunci turunan PBKDF2 sebagai `CryptoKey` tidak-bisa-diekspor di IndexedDB (`ai/ingat`), terikat pada garam brankas dan kedaluwarsa tetap sejak PIN dimasukkan; bukan PIN, bukan isi brankas. Ganti PIN, hapus brankas, atau "Kunci sekarang" menghapusnya. Brankas terbuka otomatis saat aplikasi dimuat.

**Riwayat percakapan.** Banyak percakapan, tiap percakapan punya sasaran sendiri (ikuti tampilan, atau tetap pada semester/kegiatan tertentu lewat pilihan di dalam jendela, jadi ganti periode di belakang tidak membuang konteks). Judul otomatis dari pesan pertama, bisa diganti nama, dicari, dihapus. Tersimpan di IndexedDB (`ai/percakapan`) dengan simpan tertunda 300 ms.

**Sinkron ke GitHub** (`data/admin/ai.json`, termasuk di `paths-ignore` deploy): riwayat dan pengaturan model (bukan kunci API, bukan token). Digabung per percakapan dengan "terakhir diubah menang", penghapusan memakai batu nisan 90 hari, pengaturan digabung menurut cap waktu. PUT dijaga `sha` (409: baca ulang, gabung, ulang sampai 3 kali); berkas asing atau rusak tidak pernah ditimpa. Otomatis 45 detik setelah perubahan dan saat membuka brankas (bisa dimatikan), manual lewat tombol. **Repo publik: isi percakapan terbaca siapa pun; peringatan ditampilkan di Pengaturan.** Token GitHub tetap di brankas dan dipakai bersama tab Terapkan.

**Kartu usulan.** Perubahan dikelompokkan per instruksi dengan penanda jenis (＋ tambah, ✎ ubah, ✕ hapus, ⇄ geser) dan nama operasi; tiap butir bisa dicabut centangnya sehingga yang diterapkan hanya sebagian ("Terapkan 1 dari 2"), divalidasi ulang pada subset itu. Peringatan menonjol, tombol Terapkan hijau dan Tolak selalu terlihat (bilah menempel di bawah), lencana status dengan jam (menunggu / diterapkan / ditolak / diurungkan). **Urungkan** muncul hanya selama data belum berubah sejak penerapan (dibandingkan dengan potret JSON); AI diberi catatan bahwa perubahan diurungkan. Pesan gagal diberi tombol "Coba lagi" tanpa menggandakan pesan.

**Logo "Asisten Jadwal"**: kotak biru-tua dengan tiga batang jadwal (kuning, hijau, biru) dan percikan putih sebagai penanda AI; dipakai di balon, kepala jendela, avatar balasan, dan layar kosong. Layar kosong menampilkan contoh pertanyaan, perubahan kalender, dan perubahan jadwal sekali tekan.

**Cadangan** (Ekspor/Impor paket) kini ikut membawa riwayat percakapan dan cap waktu pengaturan; saat dipulihkan digabung dengan riwayat yang ada, bukan menimpa.

Teknis: `src/ui/ai.ts` (jendela, aksi), `aiKartu.ts` (kartu usulan, murni), `aiLogo.ts`, `src/ai/percakapan.ts` (model, gabung, berkas), `sinkronAi.ts`, `brankasSesi.ts`/`brankas.ts` (ingat di perangkat). Awalan aksi `ai*` tetap. Tes: `brankas-ingat`, `ai-percakapan`, `ai-kartu`, `ai-ui`, `cadangan`; diuji juga di peramban pada viewport 390×844 dan 1440×900 dengan Gemini dan GitHub palsu (buat brankas, kirim, terapkan sebagian, urungkan, sinkron, muat ulang tanpa PIN).

**Perbaikan setelah dicoba di ponsel (28 Nov, 17.35).** (1) Tombol Terapkan pada usulan `susun` membuka Susun Otomatis lewat tampilan di belakang, bukan sasaran yang dipilih di chat (Genap tampil sebagai Gasal); kini fokus dipindah ke sasaran percakapan (`bukaSimpul`) sebelum penyusunan dimulai. (2) Batas waktu solver tidak keras: putaran penempatan awal minimal dua kali dan tahap kedua `bilaPerlu` minimal 500 ms tanpa cek waktu di dalamnya, sehingga di ponsel 20 detik bisa menjadi 60 detik dan progres tampak macet. Kini batas dicek di tiap penempatan (hanya putaran pertama yang wajib selesai), tahap kedua dilewati bila waktu hampir habis, dan progres dilaporkan tiap 0,4 detik. Pada data Genap di komputer: 20,1 detik untuk batas 20 detik. (3) Pilihan waktu baru **Otomatis** (bawaan, `sabarMs`): berhenti sendiri bila 15 detik tanpa perbaikan, paling lama 4 menit; pilihan 10/20/40/120 detik menjadi batas keras. Penyusunan dari AI tidak lagi memaksa 20 detik.

**Penyusunan di dalam chat (28 Nov, 17.55).** Usulan `susun` tidak lagi memindahkan Anda ke tab Susun Otomatis. Setelah Terapkan, solver berjalan di pekerja latar dan seluruh alurnya tampil di balasan: bilah progres (JP tertempatkan, persen, detik), tombol **Hentikan dan pakai hasil terbaik** dan **Batalkan**, lalu kartu hasil (JP tertempatkan, beban yang belum penuh, ruang di luar prioritas, peringatan kapasitas) dengan **Terapkan jadwal ini**, **Buang**, dan setelah diterapkan **Urungkan penerapan** serta **Lihat di Grid**. Jendela boleh ditutup selama berjalan (balon berdenyut, lencana bertambah saat hasil siap). Tampilan di belakang tidak berpindah: jadwal diterapkan pada sasaran percakapan lewat `Konteks.terapkanSlotsDi(fokus, tanggal, slots)`. Penghentian dini dimungkinkan karena solver melaporkan salinan jadwal terbaik sementara tiap 1,5 detik (`sertakanSlot`); pekerja yang sedang sibuk tidak bisa menerima pesan, jadi saat dihentikan pekerja dimatikan dan hasil terbaik terakhir dipakai (sisa dihitung dari beban). Pengaman: hasil hanya bisa diterapkan bila data belum berubah sejak penyusunan dimulai (dibandingkan lewat potret JSON); hanya satu penyusunan sekaligus; ringkasan hasil, keputusan (diterapkan, dibuang, diurungkan) ikut tersimpan di riwayat dan dilaporkan ke AI sebagai catatan sistem. Bila instruksi hanya `susun`, tidak ada langkah Undo kosong. Cara bawaan = Lengkapi, waktu bawaan = Otomatis. Tab Susun Otomatis tetap ada untuk pengaturan lanjut. Dicoba di Chrome ukuran ponsel dan desktop dengan solver sungguhan.

**Jaringan putus (28 Nov, 18.55).** Di ponsel yang berpindah dari WiFi ke 4G, permintaan ke Google gagal di tingkat jaringan (`Failed to fetch`) tetapi pesan yang tampil \"Semua kunci sedang di batas per menit\", karena kegagalan itu digolongkan \"model sibuk\" lalu semua kunci dijeda 60 detik. Kini jaringan putus punya jenis sendiri (`jaringan`): rotasi berhenti seketika dengan pesan \"Tidak bisa menghubungi Google. Periksa koneksi internet Anda, lalu coba lagi.\", tanpa menjeda kunci dan tanpa mencoba pasangan lain, sehingga \"Coba lagi\" langsung bisa dipakai setelah sinyal pulih. Batas waktu 90 detik tetap digolongkan sibuk.

**Data kapasitas untuk AI, instruksi massal, perbaikan (28 Nov, 19.35).** Dari membaca riwayat chat di repo: AI menebak penyebab JP belum tertempatkan karena catatan sistem hanya berbunyi "1000 dari 1040 JP tertempatkan". Sekarang (1) `ringkasData` memuat baris `KAPASITAS` (kapasitas JP per pekan menurut pola jam konteks dan daftar kelas yang kebutuhannya melebihinya, dihitung kode lewat `kebutuhanKapasitas` di `src/ai/instruksi.ts`), dan hasil penyusunan di chat dikirim ke AI dengan rincian per kelas lewat `ringkasSisaSusun` (kartu di layar tetap ringkas); aturan 12 pada instruksi sistem melarang menebak penyebab yang tidak tertulis. (2) Operasi baru `kurangiKelebihan` (sasaran seperti operasi lain): hanya kelas yang kebutuhannya melebihi kapasitas, dikurangi sebesar selisihnya, JP terbesar lebih dulu, tiap beban minimal 1 JP, beban paralel dan non-tatap-muka tidak disentuh; bila tidak cukup, ada peringatan per kelas. Tetap lewat pratinjau, validasi kode, dan persetujuan admin; dapat diurungkan. Pada data Genap 2026 kelas X berlebih 3 JP (51 vs 48) dan kelas XI 1 JP (49 vs 48); selisih 51 JP vs 48 JP di Excel sumber tetap perlu dikonfirmasi ke sumbernya, jadi operasi ini sebaiknya dicoba pada salinan dataset atau dengan Undo. (3) Tab Beban di ponsel: kolom grid memakai `minmax(0,1fr)` sehingga halaman tidak lebih lebar dari layar (diukur 390 px: `scrollWidth` 390). (4) Modal Sinkron: tiga cara kini pilihan sungguhan (bingkai hijau, tanda centang, `aria-checked`) yang baru dijalankan saat "Terapkan pilihan"; sebelumnya dua di antaranya langsung berjalan setelah konfirmasi. Memilih per bagian/butir menjadikan mode "pilihan per bagian". (5) `data/admin/ai.json` membengkak (6,6 MB) karena tiap usulan menyimpan salinan seluruh proyek (±0,7 MB); salinan itu kini tidak disimpan (`buangSalinanProyek`), dan yang sudah tersimpan dibuang saat berkas dibaca/ditulis ulang, sehingga berkas mengecil pada sinkron berikutnya.

**Ringkasan lintas periode dan tampilan Muat dari GitHub (28 Nov, 20.15).** Sasaran chat tetap satu periode (semester atau kegiatan), sehingga AI yang sasarannya Gasal menjawab "semua kelas muat" padahal Genap kelebihan JP. Kini `ringkasData` memuat `RINGKASAN LINTAS PERIODE` (`barisLintas`, hanya baca): kapasitas dan kelas yang kelebihan untuk semua semester dan kegiatan, dengan penanda sasaran chat saat ini. Aturan 13: perubahan hanya pada sasaran chat; untuk periode lain AI menyebut periodenya dan meminta admin mengganti Sasaran. Perubahan lintas periode dalam satu usulan kini ada (paragraf berikutnya). Spanduk "Belum ada draf" kini menumpuk teks dan tombol di ponsel, dan daftar bagian pada modal Sinkron berupa kartu (nama, jumlah perbedaan, tombol) sehingga tombol tidak terpotong di layar sempit.

**Instruksi lintas periode (28 Nov, 22.40).** Keputusan Benny: AI boleh bekerja lintas semua semester dan kegiatan sekaligus. Instruksi beban (`ubahJp`, `hapusBeban`, `kurangiKelebihan`, `tambahBeban`, `ruangBeban`) dan `kunciRuang` punya bidang opsional `periode`: `"semua"` (semua semester dan kegiatan), `"semuaSemester"`, `"semuaKegiatan"`, atau daftar `["semester:genap","kegiatan:k-asas"]`. Tanpa `periode` instruksi berlaku pada sasaran chat seperti sebelumnya. `terapkanInstruksi` menjalankan instruksi itu pada tiap konteks (`perluasPeriode`) di salinan yang sama, tetap semua-atau-tidak-sama-sekali. Aturan agar tidak ganda: beban yang hanya diwarisi kegiatan dari induk yang ikut diubah dilewati (kegiatan melihatnya lewat induk); beban khusus kegiatan diubah sekali; beban dengan id yang sama tidak diubah dua kali; `tambahBeban` tidak dikerjakan pada kegiatan yang induknya ikut; `kunciRuang` pada "semua" hanya untuk kegiatan; kelas tidak aktif atau beban tidak ditemukan di satu periode dilewati (kode yang tidak dikenal tetap kesalahan); `kurangiKelebihan` dihitung per periode dengan kapasitas pola jam periode itu. Baris pratinjau diberi nama periode (`[Genap 2026/2027] X AT 1 · DAT (NUR): 12 → 9 JP`), judul kartu menyebut "semua periode", dan satu instruksi tetap satu butir yang dicentang. Tidak berlaku untuk `susun` (solver satu periode per perintah), aturan guru/ruang (sudah global), dan operasi kalender (sudah lintas tahun); parser menolak `periode` pada op itu. Pada data 2026/2027, "kurangi kelebihan JP kejuruan di semua periode" dari sasaran Gasal mengubah 20 beban di Genap (kelas X 12 → 9 JP, kelas XI 18 → 17 JP) dan tidak menyentuh Gasal maupun kegiatan.

**Perbandingan beban antar semester untuk AI (29 Nov, 03.40).** Dari riwayat chat di repo (`data/admin/ai.json`, kini 50 KB): pertanyaan "mapel semester Genap yang jamnya lebih banyak daripada Gasal" tidak terjawab karena AI hanya punya beban periode sasaran dan ringkasan kapasitas, lalu mengulang tawaran "Anda dapat mengurangi..." dan menyodorkan usulan yang tidak diminta (ditolak admin tiga kali). Kini `ringkasData` memuat `PERBANDINGAN BEBAN` (`barisPerbandingan`): selisih JP tatap muka per mapel per kelas antara semester pertama dan semester lain, dihitung kode, kelas dengan selisih sama dikelompokkan (mis. "X AT 1, X AT 2, X AT 3: total 48→51 JP; lebih banyak di Genap: DAT 10→12, IPA 5→6, KKA 0→2; lebih sedikit: TAT 2→0"), sekitar 2 KB. Aturan 14: pertanyaan atau permintaan daftar dijawab lengkap di "jawaban" tanpa instruksi dan tanpa tawaran kosong. Kegiatan tidak ikut dibandingkan (beban kegiatan mewarisi induk).

**Samakan beban antar periode dan jawaban beban yang teliti (29 Nov, 06.30).** Pertanyaan "bisakah beban Genap disesuaikan seperti Gasal?" sebelumnya dijawab "belum didukung". Operasi baru `samakanBeban` (`dari: "semester:<id>" | "kegiatan:<id>"`, `sasaran` opsional, `periode` opsional): periode yang diubah adalah sasaran chat atau `periode`; tiap pasangan kelas + mapel yang ada di KEDUA periode diberi JP periode acuan (beban yang dipecah per guru di acuan dipasangkan menurut total JP; beban banyak yang tidak bisa dipasangkan pasti dilaporkan, tidak ditebak). Sengaja konservatif: mapel yang hanya ada di satu periode (mis. KKA, DTE di Genap; TAT, DLE/DRE/TKB di Gasal) TIDAK ditambah atau dihapus, melainkan dikelompokkan per kelas di peringatan, beserta daftar kelas yang setelah itu masih melebihi kapasitas, supaya admin memutuskan sendiri lewat instruksi hapus/tambah. Periode acuan yang sama dengan yang diubah ditolak (dilewati diam-diam bila bagian dari `periode` banyak). Tetap lewat pratinjau, persetujuan per instruksi, dan Urungkan. Pada data Tahun 2026, Genap disamakan dengan Gasal: 18 beban berubah (mis. IPA 6→5, DKV XI DKV 3 18→15), X AT menjadi 48 JP, sedangkan X DKV dan X TE tetap 50 JP sampai KKA ditangani. Selain itu data untuk AI diperbaiki karena jawabannya tidak teliti: `PERBANDINGAN BEBAN` kini menjumlahkan elemen ke mapel induknya (DAT 10 + TAT 2 = DAT 12 tidak lagi tampak sebagai "DAT bertambah" dan "TAT hilang"; TAV 18 di XI TE 2/3 tidak lagi "0→18"), menandai struktur elemen yang berganti, dan mengelompokkan kelas dengan selisih identik; `BEBAN RINGKAS` per semester memberi daftar JP per mapel per kelas supaya "list jam periode gasal" terjawab dari data. Aturan prompt 15 (kata "jam" pada soal beban = JP) dan 16 (salin angka per kelompok persis, tanpa rentang seperti "1-18 JP").

**Libur agenda yang mudah diubah, keterangan publik, editor alasan tanpa KBM (29 Nov, 07.10).** Keputusan Benny: semua agenda libur memang libur, tetapi admin harus mudah mengubahnya. Agenda berjenis libur punya penanda `Kegiatan.tetapMasuk` (jenis aslinya tidak berubah): tombol cepat berwarna "Libur, tanpa KBM" / "KBM tetap berjalan" di daftar semua kegiatan dan di kartu tanggal kalender, bisa diurungkan (Ctrl+Z); `liburUmum` mengembalikan false bila bertanda sehingga jadwal tampil lagi dan kotak tanggal tidak lagi merah. AI: `ubahKegiatan` menerima `tetapMasuk` (true/false), hanya untuk agenda berjenis libur. `Kegiatan.keteranganPublik` (teks bebas) ikut terbit dan tampil di banner hari kegiatan dan di daftar kalender publik; `catatan` tetap khusus admin dan tidak diterbitkan (label modal diperjelas). Editor alasan "tidak ada KBM" per tingkat (kode singkat + nama, X/XI/XII) ada di modal kegiatan dan di Info semester (`src/ui/keterangan.ts`); kolom kosong memakai saran (jenis dan nama kegiatan, atau alasan semester); mengosongkan semua menyimpan `{}` agar migrasi data bawaan tidak mengisinya lagi. Dicek di Chrome ukuran ponsel.

**Denah sekolah (29 Nov, 07.15).** Keputusan Benny: tabel ruang per gedung ditambah gambar site plan, dipasang di tiga tempat. Gambar (JPEG 2400 px, ±350 KB, dari PDF "Site plan ruang dan blok gedung 2026") ada di `public/denah/siteplan.jpg`. `model/denah.ts`: `blokRuang` (huruf gedung dari kode: G1, RK.J2, dan Q menjadi G, J, Q; kode tanpa pola seperti LAP menjadi "Lainnya") dan `ruangPerBlok`. `ui/denahHtml.ts` menggambar gambar (ketuk membuka penuh untuk diperbesar) dan kartu tiap gedung berisi kode dan nama ruang. Tempat: (1) tab Ruang di halaman publik, lipatan "Denah sekolah dan ruang per gedung" dengan gedung ruang yang dipilih disorot; (2) lampiran di sisi kanan atas halaman penjelasan kode pada cetak rekap, kedua lajur kanan mulai di bawah gambar; (3) Master Data > Ruang. Penulis PDF kini bisa memasang JPEG tanpa dikodekan ulang (`daftarkanJpeg`, `gambar`; `bacaJpeg` membaca ukuran dari penanda SOF; objek gambar ditulis sesudah objek halaman). Gambar dimuat saat cetak rekap; bila gagal dimuat, PDF tetap jadi tanpa denah.

**Preferensi lunak penyusun otomatis (29 Nov, 07.35).** Keputusan Benny: jam kosong guru seminim mungkin, mapel yang sama tidak dua kali sehari, PJOK diusahakan pagi sebelum jam 11. `mesin/preferensi.ts` memuat bobot (jam kosong guru 8, jam kosong kelas 10, mapel sama sehari 40, mapel pagi 20 per JP yang melewati batas; kode mapel pagi `PJO`, batas 11:00), tersimpan di `Proyek.preferensiSusun` (hanya nilai yang diubah; tidak ikut terbit), dibaca solver langsung dari proyek sehingga berlaku juga untuk penyusunan lewat chat AI. Tab Susun Otomatis punya bagian "Kerapian yang diutamakan" (tingkat Abaikan/Rendah/Sedang/Tinggi, kode mapel pagi, batas jam, Kembalikan ke bawaan). Aturan wajib tidak pernah dilonggarkan. Perbaikan di solver: `biayaTotal` sebelumnya hanya menghitung jam kosong guru dari guru pertemuan pertama tiap kelas; kini semua guru dan semua kelas dihitung per hari, sehingga "minim jam kosong guru" benar-benar terukur. Mapel sama sehari kini dibandingkan menurut kelas + mapel induk (bukan hanya beban yang sama). Diukur pada semester Gasal nyata (1200 JP, 4 benih acak, 25 detik tiap proses, tanpa pelanggaran wajib dan tanpa sisa): jam kosong guru rata-rata 201 turun menjadi 176 (sekitar 12 persen); JP PJOK yang selesai lewat 11.00 dari 22 turun menjadi 18 dari 40 JP, belum maksimal (batas teoretis jauh lebih rendah, ±6; pencarian acak belum menemukannya); pertemuan mapel sama di hari yang sama 5 menjadi 9 pada bobot 20 dan 7 pada bobot 40 (selisih antar benih besar, jadi tidak bisa disimpulkan lebih jauh). Data: mapel PJO belum punya jenis ruang lapangan (default teori), jadi PJOK sekarang memakai ruang kelas.

**Ekspor Excel, peta kode, laporan ruang, balon bisa digeser (29 Nov, 07.50).** (1) Tombol "Ekspor Excel" di kepala admin mengunduh jadwal pekan acuan: lembar Kelas, Guru, Ruang (matriks hari x jam, kotak berwarna per mapel, sel gabungan untuk jam berurutan, istirahat kuning, kelas PKL abu-abu), Daftar (satu baris per pertemuan), Beban guru (JP per hari), dan Kode. `io/tulisXlsx.ts` menulis paket xlsx sendiri dengan fflate tanpa pustaka spreadsheet; `io/ekspor.ts` memakai `matriksP` yang sama dengan halaman publik. Dicek terbuka di LibreOffice dan openpyxl, dan dibaca kembali oleh pembaca xlsx proyek. (2) Impor Excel: kode mapel dan guru di pratinjau bisa diubah sebelum diterapkan; kode kosong atau kembar ditandai merah dan tombol Terapkan nonaktif; suntingan dikunci pada nama sehingga bertahan bila sheet dipilih ulang. (3) Laporan ruang (tab Susun Otomatis, lipatan): per jenis ruang, kebutuhan JP (perkiraan, ke jenis pilihan pertama beban) lawan kapasitas (ruang berbatas x jam pekan, dikurangi ruang terkunci kegiatan), pemakai terbesar, peta pemakaian hari x jam, dan titik penuh dari jadwal sekarang; beban tanpa jenis ruang yang cocok dilaporkan. Pada Gasal reguler: ruang teori 658 dari 720 JP (91 persen, 3 titik penuh), ruang praktik 275 JP lawan 192 (143 persen, sisanya mengalir ke lab menurut urutan jenis mapel), lab 40 persen. (4) Balon asisten bisa digeser (tahan lalu seret; posisi diingat; klik dua kali mengembalikan ke pojok kanan bawah; ketukan singkat tetap membuka jendela).

**Denah di tab Semua dan penampil layar penuh (29 Nov, 09.45).** Atas permintaan Benny, di bawah tabel tab Semua dan keterangan kode (guru, mapel, ruang) kini ada kartu "Denah sekolah dan ruang per gedung": gambar site plan dan tabel ruang per gedung, berlaku untuk semua mode baris dan pilihan hari. Mengetuk gambar membuka penampil layar penuh (`publik/penampilGambar.ts`, hitungan murni di `publik/zoomGeser.ts`): geser ke segala arah (seret satu jari/tetikus), zoom dengan cubit dua jari, roda tetikus, tombol + dan −, atau ketuk dua kali; tombol Pas layar (juga tombol 0), panah papan ketik, Esc/✕ menutup. Perbesaran dari pas layar sampai 8 kali dan gambar tidak bisa digeser keluar bingkai. Penampil dipasang di `<body>` sehingga tidak ikut tergambar ulang. Tab Ruang memakai penampil yang sama. Diuji di Chrome ukuran ponsel dan desktop (tombol, seret, roda, Esc); cubit dua jari sungguhan belum dicoba di perangkat.

**Poles UI tahap akhir: tema navy, responsif PC, poster skema jam (29 Nov, siang).** Atas permintaan Benny (tampilan profesional, tidak berkesan "template AI", warna mengacu mgmpte.org), dipilih kandidat B (navy MGMP). (1) Tema: token warna di `@theme` pada `src/style.css` (`navy-950..500`, `kuning` #ffbf00, `sian`, `kertas`, `garis`, `tinta`, `abu`); huruf Inter variabel yang di-host sendiri (`@fontsource-variable/inter`, subset latin dan latin-ext, tanpa CDN); kelas komponen `.pk-seg`, `.pk-btn`, `.pk-nav`, `.pk-isian`, `.pk-chip`, `.pk-kartu`, `.pk-tab`; fokus keyboard terlihat (`:focus-visible`). Kepala publik dan admin sama: pita navy dengan garis bawah tebal, nama sekolah kuning kecil, tab di pita navy lebih terang dengan garis kuning pada tab aktif. Warna skema (skema 11 biru, 10 hijau, 9 magenta) tetap dari data supaya mudah dibedakan. (2) Responsif PC: semua tab publik memakai lebar isi yang sama (`LEBAR_ISI = max-w-6xl`), sehingga tab selain Semua tidak lagi tampak mengecil; matriks tab Semua untuk satu hari kini mengisi lebar kotak (lebar kolom dihitung dari lebar tersedia, dijepit antara batas bawah dan atas), sedangkan tampilan semua hari tetap bergeser. Ikon tombol "Skema jam" di ponsel hanya ikon. (3) Poster skema jam: tombol "Skema jam" di kepala publik membuka jendela (layar penuh di ponsel, kotak tengah di PC; Esc, tombol tutup, atau klik latar menutup). Isinya dihitung dari data skema (`publik/skemaJam.ts`, bebas DOM sehingga diuji): tiga kartu skema terpanjang ke terpendek dengan hari berlakunya, nomor jam, istirahat berlatar kuning, durasi. Tombol "Pekan yang dilihat" hanya muncul bila pola pekan itu berbeda dari reguler (mis. pekan kegiatan). Tes baru: `test/skema-jam.test.ts`.

**Identitas aplikasi: nama, logo, favicon (29 Nov, siang).** Atas permintaan Benny, nama sekolah, nama aplikasi, logo, dan favicon bisa diganti dan dikembalikan ke bawaan. Tempat: Master Data > sub-tab **Identitas** (pratinjau kepala halaman dan tab peramban; unggah dan kembalikan per bagian; "Kembalikan semua ke bawaan"; semua bisa diurungkan dengan Ctrl+Z). Disimpan di `Proyek.identitas` (`model/identitas.ts`), sehingga ikut **Terapkan** (halaman publik membacanya dari data terbit) dan **Sinkron** (unit "identitas" di bagian Lainnya) serta paket cadangan. Gambar: PNG, JPG, atau SVG. PNG/JPG dikecilkan di peramban (logo sisi terpanjang 256 px; favicon dijadikan 64x64 persegi) dan disimpan sebagai data URL di dalam data (puluhan KB), jadi tidak ada berkas terpisah. SVG disaring (`saringSvg`): skrip, penanganan peristiwa, objek asing, dan rujukan keluar ditolak, lalu dipakai apa adanya. Data URL yang dipakai tampilan harus png/jpeg/svg base64 dan di bawah 600.000 karakter (`dataUrlGambarSah`), sehingga isian aneh tidak masuk ke atribut HTML; `periksaPrivasi` melewati teks `data:image/` agar base64 tidak dikira angka mirip NIP. Dipakai di: kepala halaman publik dan admin, kepala jendela skema jam, judul tab dan favicon (`ui/identitasHtml.ts`; identitas terakhir diingat di localStorage supaya kunjungan berikutnya langsung benar sebelum data dimuat), serta kop PDF (kedua gaya; logo dikonversi ke JPEG persegi berlatar putih oleh `publik/logoPdf.ts`; logo rusak tidak menggagalkan PDF). Bawaan: "SMK Negeri Bansari", "Jadwal Pelajaran", logo tiga batang jadwal, dan favicon bawaan yang baru berupa tiga batang yang sama (sebelumnya kosong). Identitas berlaku untuk seluruh aplikasi: saat dataset tersimpan, data bawaan, atau seluruh data bawaan dimuat, identitas yang sedang dipakai dipertahankan (`pertahankanIdentitas`). Tes baru: `test/identitas.test.ts` (nilai efektif, SVG, terbit, sinkron, PDF) dan diuji di Chrome (unggah PNG/SVG/JPG, penolakan SVG berskrip dan GIF, undo, reset, halaman publik dengan data terbit yang disisipi identitas, PDF dua gaya).

### 11.5v Revisi Jadwal 30 Nov 2026: penyusun, AI, aturan per kegiatan, Penugasan, dan halaman publik

Rangkaian permintaan Benny pada "Revisi Jadwal" (Senin 30 Nov 2026). Semua sudah di `main`; urutannya mengikuti kebutuhan, bukan tanggal commit.

**Penyusun dan model data**
- **Ruang pindah per blok JP.** Mengganti ruang pada satu jam dari blok beberapa jam berurutan (mapel, rombel, dan hari sama; `model/blokSlot.ts`) memindahkan seluruh blok; kotak centang "hanya jam ini" (`StatusUI.ruangSatuJam`) membatalkannya. AI memakai fungsi yang sama.
- **Perubahan induk merambat ke salinan kegiatan.** Beban di kegiatan adalah salinan copy-on-write (`id~versiId` dengan `asal`). `rambatkanBeban` / `ubahBebanWaris` (`model/simpul.ts`) meneruskan perubahan bidang `guruId, mapelId, jp, pola, timGuruIds, paralel, ruangPrioritas, ruangTerlarang, nonTatapMuka` dari induk ke salinan yang bidangnya masih sama dengan nilai lama; bidang yang sudah diubah khusus di kegiatan dipertahankan. Dipasang untuk laporan "Yumi diganti Wiwit untuk ENG XI TE 3 tidak tampil di grid kegiatan". **Jujur: kasus itu tidak berhasil direproduksi**; perbaikannya bersifat umum (dugaan: salinan lama `X~v-asas` tidak ikut berubah) dan perlu dicek Benny pada data aslinya.
- **Mode susun "Pertahankan jadwal".** Selain nol / lengkapi / induk, penyusun bisa mempertahankan jadwal yang ada dan hanya menaruh yang kurang. Solver menerima `awal` `{h,m,r?}` (biaya pindah slot 40, ganti ruang dari awal 30). Hasil memuat panel selisih (`mesin/selisih.ts`: tetap / bergeser / ganti ruang / baru) dan laporan selalu menyebut angkanya, supaya tidak ada klaim "tidak ada yang bergeser" yang keliru. Data nyata: sekitar 24 JP di induk memakai ruang yang tidak sah menurut aturan sekarang, jadi "pertahankan" memang menggesernya.
- **Preferensi `gantiRuang`** (bobot 6): meminimalkan jumlah pindah ruang kelas per hari (`biayaRombelHari` menambah `gantiRuangHari * pref.gantiRuang`); `muat()` lebih suka ruang awal dan ruang tetangga. Dipilih lewat select preferensi di penyusun dan lewat AI (`aturPreferensi`).
- **Aturan guru dan ruang per kegiatan.** `Kegiatan.aturan` (tambahan) dan `Kegiatan.aturanDiabaikan` (aturan global yang diabaikan hanya selama kegiatan itu); `model/aturanKegiatan.ts` (`aturanEfektif`, `denganAturan`, `cariAturan`) dipakai validasi, turunan, grid, penyusun, dan AI. Editor bersama `ui/aturanEditor.ts` dipakai tab Aturan dan kegiatan (`aturanGuruRuangKegiatan`, `aturanAbaikan` di hub).
- **Master Data, tab Penugasan.** Matriks guru x kelas x mapel x JP per semester (`ui/penugasan.ts`, sub-master `penugasan`); mengganti guru merambat ke kegiatan lewat `rambatkanBeban`.

**Asisten AI**
- **Data nyata dan kebebasan lebih luas.** `ringkasData` memuat jadwal sebenarnya dan pengaturan penyusun (`ringkasJadwal`, `ringkasPengaturan`, `ringkasSelisihUntukAi`); aturan "PERUBAHAN KECIL" menyuruh AI memakai operasi tepat sasaran, bukan menyusun ulang. Aturan khusus kegiatan dijelaskan di prompt (ATURAN KHUSUS KEGIATAN).
- **Operasi baru:** `susun` (cara nol/lengkapi/induk/pertahankan), `pindahRuang` dan `pindahSlot` (perubahan tingkat slot, divalidasi `cekPenempatan`, mode ketat atau "sebisanya"), `aturPreferensi`, `jenisRuangMapel`, ditambah `guruTidakTersedia`, `ruangTerlarang`, `kunciRuang` yang sudah ada. Berkas: `ai/slotAi.ts`, `ai/pengaturanAi.ts`, `ai/instruksi.ts`, `ui/aiKartu.ts`. Prinsip tetap: AI mengusulkan instruksi terstruktur, kode memvalidasi, admin menyetujui (pratinjau, centang per instruksi, Urungkan).

**Halaman publik (#88)**
- **Bilah "Skema jam" inline** menggantikan tombol ikon di kepala dan jendela modal: satu baris di atas tabel (di semua tab kecuali Kalender) dengan panah ▾/▴; terbuka menampilkan tiga kartu skema (11/10/9) di tempat, dengan pilihan "Skema reguler" / "Pekan yang dilihat". `skemaBarHtml` dan `skemaJamHtml` di `publik/skemaJam.ts`; keadaan `k.skema`.
- **Tampilan awal.** Tombol "☆ Jadikan tampilan awal" (tab Kelas/Guru/Ruang) menyimpan kelas/guru/ruang yang sedang dilihat, beserta mode hari/pekan dan zoom, di `localStorage` kunci `jadwal-publik-awal`. Dibuka tanpa tautan khusus (tanpa `m=` di hash), tampilan awal didahulukan atas "terakhir dilihat"; tautan dengan `m=` tetap menang. Tombol berubah menjadi "★ Tampilan awal Anda" + "Lepas". Per perangkat, tidak ikut sinkron.
- **Tabel Per pekan: satu lajur nomor jam di kiri** (menggantikan lajur kecil per hari yang tercatat di 11.5m). Nomor di lajur = nomor poster yang dipakai paling banyak hari pada baris itu (skema 11/9: pembiasaan = 1); hari yang penomorannya berbeda (skema 10: pelajaran pertama jam 1) diberi penanda "Skema 10: mulai jam 1" di judul harinya. Baris istirahat tetap tanpa nomor. Kolom tabel lebih sempit sehingga muat nyaman di ponsel.
- **PWA / pasang aplikasi.** `public/manifest.webmanifest`, ikon PNG 192 dan 512, `public/sw.js`, dan `publik/pasang.ts`. Service worker **jaringan dulu**: pengunjung daring selalu mendapat berkas terbaru (halaman utama diperiksa ulang dengan `cache: 'no-cache'`; pemeriksa versi di 11.5m tetap bekerja), cadangan di cache hanya dipakai saat luring sehingga jadwal terakhir bisa dibuka tanpa sinyal. Tombol "Pasang" di kepala halaman hanya tampil bila aplikasi belum terpasang: Chrome/Edge/Android memakai `beforeinstallprompt` (pendengar dipasang di `main.ts` sedini mungkin karena peristiwa bisa datang sebelum halaman digambar), iPhone/iPad (Safari) menampilkan petunjuk "Bagikan > Tambahkan ke Layar Utama" karena tidak ada dialog pasang. Nama dan ikon aplikasi terpasang mengikuti Identitas: bila ada yang diubah dari bawaan, manifest dibuat di tempat (`buatManifest` di `model/identitas.ts`, tautan Blob) dengan ikon bawaan tetap disertakan agar memenuhi syarat pasang. Diuji: Chrome melaporkan manifest dan service worker sah (satu-satunya galat pemasangan di Playwright adalah mode incognito), dan halaman tetap terbuka saat luring. **Belum diuji di perangkat asli** (Android dan iPhone); logo khusus pada ikon terpasang bersifat upaya terbaik.

**Belum:** hosting/CNAME; jenis ruang lapangan untuk PJOK; selisih 51/49 JP di Excel dengan 48 JP di jadwal menunggu pembicaraan dengan kurikulum (11.6 butir 2 dan 3).

### 11.5w Revisi Jadwal 2 Des 2026: PDF baru, poster bulat, gulir grid, kantong sementara, tempel paksa

- **PDF aSc dan bawaan diperbarui** menurut `perbaikan-ui-pdf.patch` dan `rekap-gubahan.md` Benny: tanpa kolom/baris istirahat (mode `istirahat: 'garis'` + `rapat` di `lembar.ts`; blok identik yang bersebelahan digabung), tanpa jam di kepala dan tanpa tanggal di bawah nama hari, rekap tanpa kolom istirahat, poster skema selalu halaman pertama (juga pada rekap), tiap entitas halaman baru. Tampilan publik: tabel Per pekan dan tab Semua tanpa kolom istirahat (`kolomJam(h)`).
- **Poster dibuat bulat** seperti contoh HTML: `PenulisPdf.persegiBulat`, `mulaiKlipBulat` (klip bezier), dan `lingkaran`; poster (`pdf/poster.ts`) memakai banner, kartu hari, label, dan lencana bulat. Palet navy `#0c2854` / emas `#facc15` sama dengan poster HTML (`skemaJam.ts`).
- **Gulir grid dipertahankan** (`data-gulir` pada matriks "Semua" dan tabel per hari; `gambar()` menyimpan dan memulihkan `scrollLeft/Top` serta gulir halaman). Mengubah ruang di sel Jumat tidak lagi melempar tampilan ke Senin.
- **Kantong sementara.** `VersiJadwal.kantong?: KantongItem[]` ({id, bebanId, jp, ruangId?}), per versi, ikut Undo dan Sinkron (unit `jadwal:<id>`), **tidak ikut terbit** (`bangunTerbit` membuangnya). Menampung seluruh blok (semua JP berurutan). Cara memakai: seret kartu jadwal ke panel Kantong, atau tombol "Ke kantong (n JP)" di dialog slot; kartu di kantong dapat diganti ruangnya, JP-nya ditambah/dikurangi (maks sisa beban), atau "Keluarkan"; seret kartu kantong ke sel (hijau) menaruh **seluruh blok** (`rencanaDariKantong`). JP di kantong tidak dihitung ganda di "Belum terjadwal" tetapi tetap dihitung belum terjadwal oleh validator. Tombol lama "Lepas dari jadwal" kini bernama "Lepas 1 JP" (hanya jam itu).
- **Tempel paksa.** `RencanaPindah.ubahanPaksa`: bila penempatan ditolak karena bentrok atau aturan, rencana tetap menyediakan slot hasilnya. Kotak centang "Tempel paksa" di grid (sel merah menjadi kuning) atau tahan Shift saat melepas; kartu ditempel apa adanya, bentroknya muncul di Inspector dan dilaporkan, lalu admin memperbaikinya (mis. ruang). Hanya untuk bentrok; "tidak muat melewati jam terakhir" tetap ditolak.
- Tes baru `test/kantong.test.ts`; diuji di browser (Playwright): gulir tetap, parkir blok 5 JP, seret kembali utuh, tempel paksa ke sel bentrok.

### 11.5x Revisi 2 Des 2026 (siang): logo poster, PDF, bilah skema, tab Kelas/Guru, kalender setahun

- **Logo di banner poster PDF:** logo berlatar putih kini dipasang di lencana putih bersudut bulat (klip bulat), bukan kotak tajam. Latar transparan sengaja tidak dipilih: bagian logo yang biru tua akan hilang di latar navy. Judul poster mengecil otomatis bila menabrak pil keterangan.
- **PDF semua tampilan:** pilihan "Kelas yang tidak belajar di sekolah: Lewati / Sertakan" (bawaan Lewati) pada cetak Kelas, berlaku untuk "semua kelas" dan rekap, gaya bawaan maupun aSc (`OpsiPdf.sertakanTidakAktif`, `rombelTidakAktifPekan`: tiap hari pekan itu berstatus tidak aktif). Cetak satu kelas tetap mencetak kelas itu. Tampilan aSc kelas tidak lagi menulis daftar kode guru (nama guru sudah di kotak); aSc guru/ruang tetap.
- **Bilah skema jam:** satu baris lima hari di layar lebar (`.skema-baris`, `--n`), keterangan "Pembiasaan/UB" dan "Istirahat" disembunyikan di layar lebar; pembiasaan tampil "P1" berlatar teal (`kodeNonKbm`), juga di poster PDF. Di ponsel kartu tetap menyusun ke bawah dengan keterangan.
- **Tab Kelas/Guru/Ruang (Per hari):** chip "Semua hari" menampilkan lima hari sekaligus (`Keadaan.semuaHari`; panah pekan bergeser per pekan). Di bawah isi tampil penjelasan kode mapel/guru/ruang yang tampil (hari terpilih atau seluruh pekan) dan denah sekolah (lipatan) untuk ketiga tab.
- **Kalender publik:** pilihan Per bulan / Setahun; Setahun = 12 kartu mini bulan tahun ajaran (garis berwarna = ada kegiatan, merah = libur), memilih bulan menampilkan agenda bulan itu di bawahnya.
- **Belum:** fitur tanya jawab / pencarian (rekomendasi diajukan ke Benny, menunggu keputusan).

### 11.5y Revisi 2 Des 2026 (sore): tabel Semua hari (hari × JP) dan Tanya jadwal

1. **Tab Kelas, Guru, Ruang: "Semua hari" jadi tampilan awal** dan berupa satu tabel kartu: baris = hari (Sen–Jum, lengkap dengan tanggal, skema, penanda hari ini), kolom = pembiasaan (P1) lalu jam pelajaran 1..n menurut nomor poster. Jam berurutan yang sama digabung (colspan); hari tanpa KBM satu sel berisi keterangan; istirahat tidak diberi kolom. Sentuh kotak membuka rincian. Legenda mapel/guru/ruang dan denah tetap di bawah. Di layar sempit tabel bisa digeser mendatar (lebar minimum 560 px). Tampilan per hari tetap lewat chip Sen–Jum. Fungsi: `tabelHariBaris` di `halaman.ts` (menggantikan daftar bertumpuk `semuaHariHtml`).
2. **Tanya jadwal (tanpa AI, tanpa jaringan).** Ikon kaca pembesar di kepala halaman publik membuka lapisan tanya. `src/publik/tanya.ts` (murni, teruji di `test/tanya.test.ts`) mengenali kelas ("XI TE 2"), ruang, guru (nama atau kode), waktu (hari ini, besok, lusa, nama hari, tanggal, jam ke-n, pukul, sekarang), dan maksud: jadwal satu entitas, ada/kosong pada waktu tertentu (lengkap dengan "berikutnya"), daftar guru atau ruang yang kosong, guru di kelas tertentu, serta kegiatan, libur, dan bulan dari kalender. Jawaban dihitung dari data terbit yang sama dengan tabel (`jadwalHariP`), memuat "Dipahami sebagai" agar bisa diperiksa, dan tombol menuju jadwal terkait. Pertanyaan yang tidak dikenali tidak ditebak. Nama guru yang kembar menampilkan pilihan kandidat.
3. **Batas.** Tanya jadwal memahami pola kalimat yang disebut di atas, bukan bahasa bebas; pertanyaan lepas tetap lewat AI di halaman admin.

### 11.5z Revisi 2 Des 2026 (sore): kotak tanpa putus dan perbaikan Tanya jadwal

1. **Istirahat tidak lagi memutus kotak.** Jam berurutan dengan kelas/mapel/guru/ruang sama menjadi satu kotak walau ada istirahat di tengahnya: di tampilan publik (`jadwalHariP` tidak lagi menutup blok di istirahat; berlaku untuk tabel Per pekan, Semua hari, tab Semua, dan Per hari), di grid admin per entitas (kartu membentang menutup strip istirahat; label "bagian 1/2" hilang) dan di matriks Semua admin (kolom istirahat ikut tertutup). PDF sudah begitu sejak 11.5w. `potongBlok` masih ada (dites) tetapi tidak dipakai grid.
2. **Tanya jadwal, pemulihan.** Membuka kotak selalu mulai bersih (isian kosong, saran tampil). Mengosongkan isian (tombol ×, hapus) atau mengirim isian kosong mengembalikan saran; menutup kotak membuang hasil lama. Saran tetap tampil di bawah hasil ("Coba pertanyaan lain").
3. **Tanya jadwal, bahasa sehari-hari.** "minggu ini/pekan ini/minggu depan/seminggu" = pekan (bukan hari Minggu; hari Minggu hanya bila ditulis "hari minggu"/"ahad"). Tanpa keterangan waktu, pertanyaan tentang kelas/guru/ruang dijawab per pekan: total JP, hari yang ada jadwal ("pak benny mengajar hari apa saja", "jam mengajar pak benny", "berapa JP ..."), lengkap per hari. "kosong kapan saja"/"jam kosong" memberi rentang jam kosong per hari. Salah ketik pada kata perintah dikoreksi (jarak edit ≤ 1–2 terhadap kosakata perintah, mis. "megajar"); nama orang dan ruang tidak dikoreksi. "hari ini", "sekarang", "besok" tetap menjawab satu hari.

### 11.5aa Asisten AI: kelas yang ikut kegiatan (2 Des 2026, sore)

- **Kasus (riwayat chat di `data/admin/ai.json`):** "Senin minggu depan mau ada kokurikuler untuk kelas XI yang tidak PKL, tambahkan ke kalender". Usulan AI hanya bisa mengisi `tidakAktif` (kelas yang tidak berada di sekolah) dan mengisinya dengan kelas PKL, jadi kartu menampilkan "kelas tidak aktif: XI AT 3, ..." dan tidak menyebut kelas mana yang ikut. Setelah ralat Anda, usulan AI identik karena operasinya memang tidak punya cara menyatakan "kelas yang ikut". Bukan salah paham bahasa, melainkan bidang yang hilang.
- **Perbaikan:** `tambahKegiatan` dan `ubahKegiatan` punya bidang `terlibat` ({rombel, tingkat}): kelas yang mengikuti kegiatan, sehingga pelajaran reguler mereka pada tanggal itu diganti kegiatan (jadwal kegiatan kosong, `jadikanTerdampak`); kelas lain tetap mengikuti induk. Kelas yang sedang tidak aktif (PKL) otomatis tidak ikut dan dilaporkan sebagai peringatan bila disebut. `ubahKegiatan.terlibat` mengganti seluruh daftar kelas yang ikut (kelas yang keluar kembali mengikuti induk; peringatan bila jadwal khususnya ikut terhapus). Tidak berlaku untuk agenda/libur.
- **Kartu usulan** kini berbunyi, mis. "kelas yang ikut, pelajarannya diganti kegiatan: XI AT 1, XI AT 2, ...; kelas lain tetap jadwal induk", dan `tidakAktif` ditulis "tidak belajar di sekolah selama kegiatan".
- **Prompt:** definisi `tidakAktif` (tidak berada di sekolah) dan `terlibat` (ikut kegiatan) dibedakan, dengan contoh "kokurikuler Senin depan untuk kelas XI yang tidak PKL" → `terlibat: {tingkat:["XI"]}`; ringkasan kalender memuat `kelasIkut=` per kegiatan dan kelas yang tidak aktif sepanjang tiap semester.
- **Asumsi yang perlu Anda konfirmasi:** kegiatan seperti kokurikuler dianggap menggantikan pelajaran reguler kelas yang ikut (kelas itu tampil tanpa jam pelajaran pada hari itu). Jika pada kenyataannya pelajaran tetap jalan, kegiatan cukup dicatat sebagai agenda.

### 11.5ab Tab Ruang, pewarisan pengaturan ruang, dan perapian tab Kelas/Info (2 Des 2026, sore)

Permintaan Benny: pengaturan ruang per periode (induk maupun kegiatan) yang leluasa, mirip Master Data > Ruang, menggantikan "kunci ruang"; aturan jurusan × ruang tidak lagi kaku global; tab Info/Kelas dirapikan.

- **Tab Ruang** (sejajar Info, Kelas, Beban, Grid) di setiap induk dan kegiatan. Daftar ruang per kategori; **centang = dipakai pelajaran kelas** (bawaan semua tercentang). Hapus centang = tidak dipakai (ruang ujian ASAS, ruang bukan kelas), sepanjang hari atau pada beberapa **jendela hari + jam** per ruang. "Centang semua/Kosongkan" per kategori. Ruang `dijadwalkan: false` tidak ditampilkan.
- **Pewarisan** (`src/model/ruangPeriode.ts`, `kunciEfektif` di `aturanKegiatan.ts`): Master → semester (induk, `Semester.ruangKunci`) → kegiatan (`Kegiatan.ruangKunci` + `Kegiatan.ruangBuka`). Ruang yang diubah kegiatan memakai pengaturan kegiatan saja; ruang lain mengikuti induk, termasuk perubahan induk di kemudian hari. Tanda "diubah dari induk" + tombol Kembalikan. Membuka ruang yang dikunci induk dicatat di `ruangBuka`. Data `ruangKunci` lama tetap berlaku apa adanya (entri multi-ruang, mis. dari AI, dipecah per ruang saat diedit). `aturanPekan` kini juga memberi kunci untuk hari induk (parameter `semesterHari`).
- **Aturan jurusan × ruang** pindah ke tab Ruang: per jurusan, tiap ruang bisa "ikut Master/induk", "boleh", atau "tidak boleh" (`jurusanRuang` di semester dan kegiatan; kegiatan menimpa semester, semester menimpa Master). `aturanEfektif(p, g, sem)` menerapkannya ke aturan "ruang terlarang" per jurusan, jadi validator, seret jadwal, Susun Otomatis, dan AI memegang aturan yang sama (`denganAturan` kini menerima semester). Contoh data riil: pada Pemadatan TKA, N2 "boleh" untuk TE menurunkan bentrok 9 → 4 (lima peringatan N2 hilang). `aturanDiabaikan` lama tetap dihormati dan tampil di "Aturan guru dari Master Data".
- **Tab Info**: kartu Aturan hanya memuat aturan khusus (guru tidak tersedia dst.). "Tugas mengawas" tersembunyi di balik centang "Kegiatan ini memakai pengawas" (`pakaiPengawas`; otomatis aktif dan terkunci bila sudah ada tugas).
- **Tab Kelas**: istilah diganti **Jadwal reguler / Jadwal sendiri / Tidak di sekolah** (sebelumnya ikut induk / khusus / tidak aktif), ringkasan hitungan di atas, "tanpa ruang" menjadi satu centang per kelas, dan **alasan tidak di sekolah** diisi per tingkat tepat di bawah daftar tingkat itu (muncul hanya bila ada kelasnya yang tidak di sekolah). Kelas yang baru dijadikan tidak di sekolah otomatis memakai alasan terdekat sebelumnya (kegiatan lebih awal, lalu semester) supaya tidak mengetik ulang; kolom kosong memakai isian itu. Editor alasan dihapus dari modal "Ubah info".
- **Terbit**: `Semester.ruangKunci/jurusanRuang`, `Kegiatan.ruangBuka/jurusanRuang/pakaiPengawas` ikut dibuang dari data terbit (data admin). Sinkron membawanya karena memakai data proyek penuh.
- Batasan: alasan tidak di sekolah masih per tingkat (belum per kelas), dan "tanpa ruang" hanya untuk kegiatan (induk belum).
- Tes: `test/ruang-periode.test.ts` (pewarisan, jendela ganda, pemecahan entri lama, kunci pada hari induk, lapisan jurusan × ruang, terbit); 461 tes.

### 11.6 Pertanyaan terbuka

Ditinjau 29 Nov 2026 terhadap data dan PDF di proyek.

1. **Terjawab sebagian.** Pada PDF jadwal 9–13 Nov kelas XI yang ada adalah XI AT 1, XI AT 2, XI DKV 3, XI TE 2, dan XI TE 3 (tepat lima kelas yang tidak ada di PDF reguler Juli), sedangkan XI AT 3, XI AT 4, XI DKV 1, XI DKV 2, dan XI TE 1 tidak ada di jadwal itu. Benny membenarkan (29 Nov): PKL kelas XI bergantian dua gelombang, dan data aplikasi sudah demikian (lima rombel tidak aktif pada Gasal). Belum diketahui: tanggal pergantian gelombang (kini induk Gasal sepanjang semester memakai jadwal 9–13 Nov).
2. **Terbuka.** Sheet Excel acuan Gasal (DUK, draft oktober, Genap_Harizka) berbeda pada pembagian guru; jadwal aSc menjadi acuan untuk 25 rombel. Selisih jumlah JP di Excel (51/49) dengan 48 JP di jadwal akan dibicarakan Benny dengan kurikulum.
3. **Terbuka, bagian dari butir 2.** KKA (2 JP kelas X) dan 1 JP IPAS ada di Excel tetapi tidak di jadwal reguler.
4. **Selesai (29 Nov).** Mapel pilihan AT dan DKV (`mppAT`, `mppDKV`; MPA, MPD) tetap memakai nama sekarang, tidak dipecah. Genap TE kemungkinan mengikuti pola yang sama; tidak perlu menunggu.
5. **Terjawab dan dipasang (29 Nov, keputusan Benny; dikoreksi 09.15).** Ujian berbasis komputer (TKA dan sejenisnya) selalu memakai lima lab komputer G1, G2, G3, I3, Q. TKA Gelombang 1 dan 2 mengunci kelima ruang itu Senin–Kamis; Jumat kembali ke jadwal (kelas X PJJ, susulan dianggap tidak ada). I1 sempat terkunci karena salah baca pola PDF aSc (I1 kosong Senin–Kamis hanya karena tidak ada kelas TE yang memakainya); I1 bukan lab komputer. UKK = B3, C1, D1, G3, I3, Q Senin–Jumat; ASAS sudah benar. Dipasang lewat `RUANG_KUNCI_2026` dan `terapkanRuangKunci`, dan ditambahkan ke `data/admin/proyek.json` agar ikut lewat Sinkron. Temuan: TKA Gel. 1 dan UKK 0 pelanggaran; TKA Gel. 2 membawa 20 JP pelanggaran `ruang-dikunci` karena jadwal aSc memakai G3 untuk XI DKV 3 (DKV dan KIK) pada Senin–Selasa. Dibiarkan terlihat (pekan sudah lewat; tidak menghalangi Terapkan).
6. **Baru.** Mapel PJO belum punya jenis ruang lapangan, sehingga PJOK memakai ruang kelas di jadwal dan di laporan ruang.

### 11.5ac Jawaban Benny, 3 Des 2026 (malam)
- **Selesai.** Tanggal mulai Pemadatan TKA di data bawaan disamakan dengan sinkron: **28 September** (`sumberTahun.ts`, `sekolahData.ts`, `tahun-2026.json`). 461 tes lulus.
- **Butir 1 (jadwal reguler sebelum 9 Nov), keterangan Benny:** sebelum 9 November jadwal yang berlaku memakai jadwal Pemadatan TKA karena XI TE 1 dan kelas XI lain sudah PKL; pergantian PKL 1 Oktober. *Belum dipasang; rentang tanggal dan kelas yang berpindah perlu dipastikan.*
- **Butir 2 dan 3:** selisih JP dibahas di semester Genap (tidak mendesak).
- **Butir 4 (PJOK):** rencana belum pasti memakai dua lapangan, Lap 1 dan Lap 2; tempat tas dan ruang ganti belum dibicarakan (rencana loker). PJOK sebelum jam 11 hanya diusahakan, bukan wajib (ada toleransi).
- **Butir 5 (kokurikuler):** secara aslinya mengganti pelajaran reguler dengan jadwal sendiri, tetapi untuk kelas yang baru kembali dari PKL tidak; diadakan Senin setelah ujian. Satu minggu setelah ujian praktis tidak ada pembelajaran (remedial dan classmeeting).
- **Butir 6 (hosting):** belum diputuskan antara GitHub Pages dan server-te; hosting sekolah tidak diakses penuh, CNAME dimungkinkan lewat Pak Hariz (admin cPanel).
- **Butir 7 (Tanya):** usulan pesan masuk ke admin dan dibalas admin, belum dirancang.
- **Uji perangkat:** PWA berhasil; tab Ruang/Kelas belum ada kritik; kunci Gemini dan token GitHub asli sudah dicoba Benny.

### 11.5ad Penjelasan Benny soal giliran PKL, 4 Des 2026 (dini hari)
- **Giliran PKL kelas XI (keterangan Benny):** tanggal **1 Oktober** adalah tukar giliran PKL; 1-2 minggu di sekitarnya adalah masa serah terima (yang pulang dan yang berangkat), sehingga jadwal Pemadatan TKA beberapa kelas sudah berbeda dari jadwal reguler. Kelompok A (XI AT 1, XI AT 2, XI DKV 3, XI TE 2, XI TE 3) ada di jadwal Pemadatan, TKA, 9-13 Nov, dan seterusnya; kelompok B (XI AT 3, XI AT 4, XI DKV 1, XI DKV 2, XI TE 1) tidak ada di semuanya (PKL sampai 12 Des).
- **Sebelum 28 September:** memakai jadwal induk (keputusan Benny). Itu keadaan data sekarang; tidak ada yang diubah.
- **Setelah TKA Gel. 1 dan 2:** hari-hari berikutnya mengikuti induk (9-13 Nov), lalu ASAJ (16-20), UKK (23-27), ASAS (30 Nov-4 Des) seperti yang sudah ada. Kalimat Benny "masuk ke pemadatan UKK" belum dipastikan maknanya terhadap data (lihat pertanyaan ke Benny).
- **Belum dimodelkan:** serah terima PKL 28 Sep-sekitar 14 Okt per kelas (di data sekarang: kelompok A selalu aktif sejak 28 Sep dan kelompok B tidak aktif sejak 28 Sep, mengikuti PDF Pemadatan).
- **Admin:** `#/admin` tanpa password dibiarkan; yang dikunci adalah aksi (Terapkan, Sinkron, AI) lewat token + PIN. Chat ke admin tidak jadi dibuat.

### 11.5ae Perbaikan: agenda dijadikan kegiatan, dan temuan permintaan "satu kelas satu ruang seharian" (5 Des 2026)
- **Penyebab "Hari itu di luar kegiatan ini" pada Terapkan hasil penyusunan Remedial.** Remedial (7–11 Des) semula agenda kalender akademik; Benny mematikan centang agenda di modal. Modal hanya membuat versi jadwal sendiri untuk kegiatan *baru*, jadi kegiatan hasil ubahan tetap tanpa `versiId`; perubahan jadwal pada kegiatan tanpa versi dianggap jatuh ke induk lalu ditolak. Perbaikan di `simpanDlg` (`kalenderTab.ts`): agenda yang disimpan sebagai kegiatan mendapat versi kosong, `rombelTerdampak: []`, dan kelas tidak aktif dari semester bila belum ada. Data Benny yang sudah ada tidak diubah: cukup buka Ubah info Remedial lalu Simpan. Tes `agenda-jadi-kegiatan.test.ts`.
- **Permintaan di chat ("kelas tetap di satu ruang seharian").** Tidak ada aturan keras untuk itu; yang ada hanya preferensi lunak `gantiRuang` (tidak berpindah ruang antar jam berurutan; di data Benny sudah 12 = Tinggi). Asisten tidak memakai `aturPreferensi`; ia hanya menjalankan `susun` cara pertahankan, yang justru menghukum pindah ruang dari jadwal awal. Belum dikerjakan.

### 11.5af Satu kelas satu ruang seharian (5 Des 2026)
- **Keputusan Benny:** satu kelas satu ruang seharian adalah bawaan yang kuat; berpindah ruang hanya bila terpaksa, yaitu mapel yang memang terikat ruang tertentu (contoh: PISAV pak Adin dan PMM pak Dani di B3, PSRT pak Edward di D1).
- **Implementasi:** preferensi baru `ruangTetap` (bawaan **Tinggi = 120**, bagian "Kerapian yang diutamakan" di Susun Otomatis, juga bisa diatur lewat asisten AI `aturPreferensi`). Biaya = 120 untuk tiap ruang tambahan yang dipakai satu kelas dalam sehari di luar ruang mapel terikat. **Terikat** = beban dengan ruang prioritas, atau mapel yang jenis ruangnya tidak memuat teori; ruang mereka dihitung sebagai ruang yang tak terhindarkan, jadi mapel lain pada hari itu diusahakan memakai ruang yang sama. Solver memilih ruang hari itu lebih dulu saat menempatkan, dan di akhir menjalankan `rapikanRuang()` (memindah ruang tanpa mengubah waktu, hanya ke ruang pilihan utama yang kosong). Bukan syarat mutlak: aturan wajib (bentrok, ruang prioritas) tetap lebih kuat, jadi bila tidak ada ruang kosong kelas tetap pindah.
- **Ukuran (Gasal reguler, 125 kelas-hari, 8 detik, 1200/1200 JP tertempatkan):** ruang tambahan 93 (tanpa aturan) → 44 (dengan); jadwal aSc asli 50. Tes `ruang-tetap.test.ts`.
- **Belum:** pertukaran ruang antar kelas pada jam yang sama untuk membuka ruang; tampilan jumlah ruang tambahan di hasil Susun Otomatis.

### 11.5ag Remedial: penyusunan tidak berubah karena semua kelas ikut induk (5 Des 2026, siang)
- **Gejala (Benny, 12.46):** Susun Otomatis "dari nol" pada Remedial selesai 0,1 detik, "Tidak ada perubahan dari jadwal sebelumnya", padahal satu kelas satu ruang seharian sudah Tinggi.
- **Penyebab (direproduksi dengan data admin Benny):** perbaikan 11.5ae membuat kegiatan hasil ubahan agenda berstatus `rombelTerdampak: []`, yaitu semua kelas ikut induk. Pada kegiatan, kelas yang ikut induk dipertahankan (1200 slot tetap), sehingga solver tidak punya apa pun untuk disusun (146 ms, sama persis dengan jadwal sekarang). Dengan semua kelas berjadwal sendiri, penyusunan jalan normal (±6,5 detik, 1200/1200 JP). Bukan kegagalan aturan ruang.
- **Perbaikan:** (1) agenda yang disimpan sebagai kegiatan langsung menjadikan kelas yang disebut di "untuk" (mis. "X, XI"; kosong = semua tingkat), selain kelas tidak aktif, berjadwal sendiri dan kosong; (2) Susun Otomatis pada kegiatan yang belum punya kelas berjadwal sendiri menampilkan peringatan kuning yang menunjuk ke tab Kelas. Untuk Remedial yang sudah terlanjur disimpan: tab Kelas, pilih Jadwal sendiri untuk kelas X dan XI.
- **Beda cara:** *Susun dari nol* membuang jadwal kelas berjadwal-sendiri lalu menyusun semuanya baru; *Lengkapi* mempertahankan slot yang ada dan hanya mengisi JP yang kurang; *Pertahankan* hanya menggeser yang bentrok atau kurang; *Mulai dari jadwal induk* memakai jadwal induk sebagai titik awal. Pada kegiatan semuanya hanya menyentuh kelas berjadwal sendiri.

### 11.5ah Ruang tetap kelas dan mode berani menggeser (5 Des 2026, sore)
- **Permintaan Benny (13.24):** kelas XII berada di bengkel/lab jurusannya sepanjang hari apa pun mapelnya (XII TE 1 di D1, TE 2 di B3, TE 3 di C1, TE 4 di I1; jurusan lain sama), ruang teori untuk X dan XI. Aturan seperti "pak Adin di B3" bukan aturan abadi dan kadang ingin dilepas. Ia tidak menemukan pengaturan ini di UI manual maupun asisten AI. Ia juga bertanya apakah mode selain "dari nol" tidak bisa berani menggeser jadwal lain.
- **Letak aturan Adin/Dani/Edward:** aturan `guruRuang` di Master Data > Aturan (global). Per kegiatan dilepas lewat tab Info > "Aturan guru dari Master Data"; per beban lewat `ruangPrioritas` di tab Beban. Kini cukup dilepas dengan "ruang tetap kelas" (di bawah) tanpa menghapus aturan.
- **Ruang tetap kelas (baru):** `Semester.ruangKelas` / `Kegiatan.ruangKelas` (rombelId → ruangId; pada kegiatan "" = tidak diatur, menimpa induk) dan `ruangKelasMutlak` (bawaan true = mengalahkan ruang prioritas mapel dan aturan guru-ruang). Kartu "Ruang tetap kelas" di tab Ruang (per kelas satu pilihan ruang, tombol "Isi dari jadwal sekarang" = ruang non-teori paling sering dipakai kelas pada jadwal yang tampil, "Kosongkan semua", "Kembali ke induk"). Solver: calon ruang beban kelas itu = ruang tetap saja (mapel lapangan dikecualikan; ruang yang dilarang bagi beban itu diabaikan). Model: `src/model/ruangKelas.ts`. Tidak ikut terbit.
- **Mode berani menggeser:** pada cara "Pertahankan" dan "Mulai dari induk" ada pilihan Hati-hati (biaya geser 40, bawaan), Sedang (12), Berani (3); biaya ganti ruang dari awal mengikuti (3/4-nya). Opsi solver `biayaGeser`.
- **Asisten AI:** op baru `ruangKelas` (kelas → ruang, `mutlak`), op `susun` menerima `berani` 0/1/2. Prompt melarang menebak ruang kelas; bila ruang belum disebut, AI bertanya.
- **Tes:** `ruang-kelas.test.ts` (berlapis, op AI, solver menaati ruang tetap, biayaGeser).
- **Perlu masukan Benny:** ruang tetap XII AT dan XII DKV (dari data reguler terbanyak: AT M1/M2/M3, DKV Q/G3/I3, tetapi ia yang menentukan); apakah PJOK tetap di lapangan.

### 11.5ai Aturan ruang tersembunyi: biang keladi dan panel "Aturan ruang yang berlaku" (5 Des 2026, malam)
- **Keluhan Benny (19.01):** asisten tidak menerjemahkan keinginan (XII selalu di bengkel/lab jurusannya, X dan XI hanya memakai sisa); aturan ruang terlarang harus dimasukkan satu per satu dan logikanya terbalik; PSRT tetap di D1 padahal sudah diset boleh B3/C1/I1.
- **Biang keladi (dari `data/admin/proyek.json` terbaru):** (1) **`Beban.ruangPrioritas` yang menempel di tiap beban**, diturunkan dari jadwal aSc saat data dibangun: PSRT = D1 pada 14 beban di semua versi (reguler, TKA, UKK ...), PISAV dan PMM = B3. Ini bukan aturan di Master Data > Aturan, hanya terlihat di tab Beban per beban, sehingga terasa tersembunyi dan tidak terjangkau pengaturan per kegiatan. Di Remedial daftarnya sudah diubah menjadi D1, B3, I1, tetapi urutan pertama (D1) tetap dipilih lebih dulu. (2) Remedial memuat **10 aturan "ruang terlarang" per kelas** (masing-masing sekitar 35 ruang), kemungkinan dibuat asisten. (3) Aturan guru-ruang (Adin, Dani, Edward) di Master Data memang sudah tidak ada.
- **Panel baru "Aturan ruang yang berlaku" (tab Ruang):** sakelar **Abaikan ruang prioritas semua beban pada periode ini** (`abaikanPrioritas`, berlapis semester dan kegiatan; penyusun mengosongkan `ruangPrioritas`); pemeriksa per kelas yang menguraikan SEMUA pembatas tiap mapel (ruang tetap kelas, prioritas beban, larangan beban, aturan jurusan atau kelas beserta asalnya, daftar putih kelas/mapel/guru, jenis ruang mapel) dengan tombol Lepas ruang prioritas (satu beban atau seluruh kelas), Hapus aturan (khusus kegiatan), Abaikan di kegiatan ini (aturan Master). Tombol Hapus semua aturan ruang terlarang per kelas pada kegiatan. Kode: `src/model/ruangAturan.ts` (`uraiPembatas`).
- **Solver:** ruang tetap kelas lain **dicadangkan** (kelas yang bukan pemiliknya memakainya hanya sebagai pilihan terakhir, berbiaya), chunk berruang tetap ditempatkan lebih dulu, dan anggota kelompok paralel (mis. PA) selain yang pertama tidak dipaksa ke ruang tetap (kalau tidak, paralel tak bisa muat).
- **AI:** op `ruangKelas` menerima `abaikanPrioritas`; `kelas` kini opsional.
- **Uji pada data Benny (Remedial, 10 kelas XII diberi ruang tetap, prioritas diabaikan, aturan per kelas dihapus, 40 detik):** 480 dari 480 slot XII di ruang tetapnya; 1132 dari 1200 JP tertempatkan. **Sisa 68 JP = kapasitas:** XII TE memakai D1, B3, C1, I1 sepanjang pekan, padahal itu satu-satunya ruang praktik yang boleh bagi TE (aturan jurusan), sehingga praktik X TE (8 JP per kelas) dan XI TE (22 JP per kelas) tidak kebagian. Perlu keputusan: izinkan X dan XI TE memakai ruang lain (mis. N2 lewat tab Ruang, atau teori) atau kurangi pemakaian XII TE. Pada waktu 10 detik penyusunan belum selesai (mode Otomatis berjalan lebih lama).
- **Tes:** `ruang-kelas.test.ts` bertambah (abaikanPrioritas, uraiPembatas).

### 11.5aj Aturan ruang terlarang untuk banyak kelas, sakelar tidak diwarisi, tombol kosongkan (5 Des 2026, malam)
- **Satu aturan untuk banyak kelas:** `Aturan.ruangTerlarang` kini punya `rombelIds` (selain `rombelId` lama, tetap terbaca). Editor aturan: pilihan sasaran "Kelas pilihan…" membuka pemilih kelas (tombol "Pilih Kelas XII" per angkatan, tombol per jurusan). Pembantu `rombelAturan`/`aturanPerKelas` dipakai validator, panel ruang, master, impor, dan prompt AI.
- **AI:** op `ruangTerlarang.rombel` boleh berupa satu kode atau daftar kode (satu aturan, bukan satu per kelas).
- **`abaikanPrioritas` tidak diwarisi kegiatan:** induk dan tiap kegiatan punya sakelar sendiri, sehingga kegiatan yang sudah berjalan tidak berubah saat induk diubah.
- **Tombol "Kosongkan ruang prioritas N beban"** (tab Ruang, induk atau kegiatan): mengosongkan langsung pada periode itu saja, tanpa merambat ke kegiatan lain; bisa diurungkan.
- **Tes:** 471 lolos.

### 11.5ak Akses ruang, tahap 1 (5 Des 2026, malam)
- **Latar (Benny, 21.57):** mekanisme ruang tersebar (daftar putih kelas dan mapel, aturan guru-ruang, ruang terlarang, jurusan × ruang, ruang tetap kelas, ruang prioritas per beban) saling menimpa dan sulit dipahami. Diminta satu konsep: dari sisi ruang (untuk tingkat, jurusan, atau kelas mana), dari sisi kelas (ruang apa saja yang tersedia), diatur massal per jurusan dan angkatan, dari sisi guru; data awal dari jadwal aSc; tiap kegiatan bisa mengubahnya; langsung terasa bagi validator, solver, dan AI. Disepakati bertahap (tahap 1 model dan tab Ruang, tahap 2 sisi guru dan AI, tahap 3 hapus tampilan lama dan rapikan UI setting Master Data, Beban, Periode). Status: Utama / Boleh / Cadangan / Tidak boleh.
- **Model:** `AturanAkses {subjek {tingkat[], jurusan[], rombelIds[]}, ruangIds, status, lainnya?}` di `Proyek.akses` (Master), `Semester.akses`, `Kegiatan.akses`. `lainnya` = status bagi semua ruang lain ("hanya ruang ini"). Penyelesaian (`selesaikanAkses`): lapisan Master lalu induk lalu kegiatan; dalam satu lapisan yang lebih khusus (kelas, lalu angkatan + jurusan, lalu salah satunya, lalu semua) menimpa yang umum; satu Utama per kelas (yang lebih baru menggantikan yang lama; ruang Utama lama kembali ke keadaannya sebelum dijadikan Utama, biasanya tidak diatur, sejak 17 Des 2026). Kode: `src/model/akses.ts`.
- **Dikompilasi ke jalur yang sudah ada:** Tidak boleh menjadi aturan `ruangTerlarang` per kelompok kelas (lewat `aturanEfektif`, jadi validator, grid, seret jadwal, penyusun, dan AI membacanya); Boleh dan Utama menjadi **izin** (`Proyek.izinRuang`, turunan yang tidak disimpan) yang mengalahkan larangan dan daftar putih lama di `ruangDilarang`, serta menambah calon ruang penyusun di luar jenis ruang mapel; Utama menjadi ruang tetap kelas (menimpa `ruangKelas` lama); Cadangan menjadi calon terakhir penyusun (biaya ruang cadangan). Tanpa aturan akses, perilaku lama sama persis (dijaga tes: objek proyek yang sama dikembalikan).
- **UI (tab Ruang, kartu pertama "Akses ruang"):** aturan tampil sebagai kalimat ("Kelas XII jurusan TE (4 kelas) → Utama D1"); editor empat langkah (siapa: chip angkatan dan jurusan atau kelas tertentu dengan pemilih, ruang yang mana, status berupa empat kartu dengan penjelasan, ruang lainnya); jumlah kelas terdampak tampil langsung; peringatan bila satu ruang Utama dipakai banyak kelas; tombol **Usulkan dari jadwal** (Utama = ruang non-teori paling sering, Boleh = ruang lain yang pernah dipakai, dari jadwal yang tampil, dengan catatan "Usulan dari jadwal"); **Periksa satu kelas** (hasil akhir per status). Aturan warisan dari Master dan induk tampil hanya-baca.
- **Terbit:** akses ruang adalah data admin, tidak ikut data terbit.
- **Belum (tahap berikutnya):** sisi guru (kelas dan ruang yang tersedia bagi guru), instruksi asisten AI untuk akses, tampilan "per ruang", penyuntingan akses tingkat Master di Master Data (kini hanya pada induk dan kegiatan), usulan dari aSc untuk Master, penggantian tampilan lama (ruang tetap kelas, aturan ruang terlarang, jurusan × ruang) dan perapian UI setting.
- **Tes:** `akses.test.ts` (6): pelapisan dan kekhususan, kompilasi (Boleh mengalahkan larangan jurusan, Utama jadi ruang tetap), tanpa aturan tak berubah, penyusun menaati Utama dan Tidak, usulan dari jadwal, tidak ikut terbit. 477 tes lulus.

### 11.5al Akses ruang, tahap 2 sebagian (6 Des 2026, pagi)
- **Catatan Benny dari layar HP:** (1) ringkasan aturan menampilkan teks HTML mentah ("belum ada ruang"): `ringkasKode` hasilnya di-escape dua kali; kini tanda "belum ada ruang" dibuat terpisah dari kode ruang yang di-escape. (2) Pemilih "kelas tertentu" dibuka kosong padahal aturan berlaku untuk 30 kelas; kini dimulai dari kelas yang sedang terkena aturan (menurut chip angkatan/jurusan), dan di editor kelas terpilih tampil sebagai chip. (3) Kelas tidak aktif (mis. PKL) kini ditandai "tidak aktif", dicoret, dan tidak bisa dicentang (kecuali sudah terpilih, agar bisa dilepas); tombol Pilih semua, kelompok, angkatan, dan jurusan melewatinya. Berlaku juga di pemilih kelas aturan ruang terlarang.
- **Asisten AI:** op `aksesRuang` (satu aturan; siapa = `rombel` atau `tingkat`/`jurusan`, `ruang`, `status`, `lainnya`; `hapusSemua:true` untuk mengosongkan), diterapkan pada semester atau kegiatan sasaran chat. Bagian DATA kini memuat "AKSES RUANG" per lapis (Master, induk, kegiatan). Validasi: utama hanya satu ruang, rombel tidak digabung dengan tingkat/jurusan, kode tak dikenal membatalkan semuanya.
- **Per ruang:** kartu Akses ruang punya "Periksa satu ruang" (kebalikan periksa satu kelas): kelas yang Utama/Boleh/Cadangan/Tidak memakai ruang itu.
- **Belum:** sisi guru (perlu keputusan arti "kelas yang tersedia bagi guru"), akses tingkat Master di Master Data, penggantian UI lama dan perapian layar setting.

### 11.5am Akses ruang: aturan guru yang terhubung dua arah (6 Des 2026, pagi)
- **Permintaan Benny (08.34):** aturan ruang harus saling terhubung: diatur dari satu sisi (ruang, kelas, guru), terlihat di sisi lain, dan tidak boleh bertentangan. Contoh: Pak Adin untuk kelas XI dan XII hanya boleh B3 → B3 otomatis tersedia pada kelas XII TE.
- **Model:** `SubjekAkses.guruIds`. Aturan dengan `guruIds` adalah **aturan guru**: berlaku hanya bagi beban guru itu (utama atau tim) pada kelas yang cocok dan benar-benar diajarnya (kelas kosong = semua kelas yang diajarnya). Statusnya hanya Boleh atau Tidak boleh; "hanya ruang ini" = Boleh + ruang lain Tidak boleh. Tetap satu daftar aturan, tiga lapis (Master, induk, kegiatan).
- **Keterhubungan:** (1) sisi guru: ruang lain dilarang bagi beban guru itu di kelas itu (`Proyek.larangGuru`, turunan, dipasang terakhir di `ruangDilarang` sehingga izin kelas tidak menghapusnya); (2) sisi kelas: ruang yang diizinkan aturan guru otomatis berstatus Boleh bagi kelas yang diajarnya (`selesaikanAkses`), kecuali kelas sudah mengatur ruang itu sendiri; (3) sisi ruang: tampil di "Periksa satu ruang" dan "Periksa satu kelas" sebagai baris "Guru X". Aturan kelas yang eksplisit lebih kuat dari turunan guru.
- **Pertentangan tidak dibiarkan diam:** `konflikAkses` mendeteksi aturan guru yang mengizinkan ruang yang dilarang aturan kelas (beban itu mustahil ditempatkan). Tampil sebagai kotak merah di kartu Akses ruang ("Perlu diperiksa") dan sebagai baris PERTENTANGAN AKSES di DATA untuk AI.
- **UI:** editor langkah 1 punya "hanya untuk guru" (pemilih guru; penghitung beban berapa kelas yang diajar), tombol "+ Aturan untuk guru"; aturan guru hanya menampilkan status Boleh dan Tidak; peringatan bila "ruang lain tidak boleh" tanpa ruang dipilih.
- **AI:** op `aksesRuang` menerima `guru` (kode); status utama atau cadangan ditolak bagi aturan guru.
- **Belum:** aturan guru-ruang lama di Master Data > Aturan (`guruRuang`) belum dipindahkan ke sini; akses tingkat Master di Master Data; penggantian UI lama.
- **Tes:** `akses.test.ts` bertambah 3 (aturan guru dua arah dan pertentangan, op AI guru, penyusun menaati aturan guru): 481 lolos.

### 11.5an Akses ruang tingkat Master dan isian awal dari riwayat aSc (6 Des 2026, sore)
- **Master Data > Akses ruang (baru):** kartu Akses ruang yang sama, tetapi menyunting aturan dasar untuk semua periode (`Proyek.akses`); semester dan kegiatan tetap bisa menimpanya di tab Ruang periode itu. Di mode ini semua kelas ditampilkan (tanpa penyaringan kelas tidak aktif).
- **"Isi dari riwayat aSc":** membaca ruang yang dipakai semua versi jadwal yang ada (12 versi, 6106 slot pada data Benny 6 Des) dan mengisi satu aturan Utama dan satu Boleh per kelas. Aturan usulan diperbaiki: Utama = ruang non-teori paling sering, tetapi satu ruang tidak dijadikan Utama dua kelas dengan tingkat dan jurusan sama bila ada pilihan lain; Boleh hanya memuat ruang non-teori yang tidak dilarang aturan jurusan atau kelas (Boleh mengalahkan larangan, jadi tidak boleh membongkarnya diam-diam). Hasil pada data Benny perlu ditinjau: kelas XI yang PKL (tidak punya jadwal) dilewati; Utama kelas X TE ketiganya C1 karena hanya itu ruang praktik yang mereka pakai.
- **Tes:** `akses.test.ts` (10): Boleh tidak membongkar larangan, tanpa ruang teori, dan Utama tidak kembar. Dicek di Chrome ukuran ponsel tanpa galat halaman.

### 11.5ao Paksa pindah ruang dari dialog slot (6 Des 2026, sore)
- **Permintaan Benny (16.05):** memindahkan ruang harus tetap bisa dipaksa walau bentrok (mis. D1 dipakai ganda).
- **Dikerjakan:** dialog slot di Grid punya kotak centang "Paksa pindah ruang walau bentrok" (`ui.ruangPaksa`). Tanpa centang perilaku lama (ditolak, pesan kini menyebut cara memaksa). Dengan centang, ruang (seluruh blok, atau hanya jam itu bila dipilih) dipindah apa adanya; alasan bentrok tetap dilaporkan dan muncul di Inspector dan di kartu slot. Tempel paksa untuk seret kartu (11.5w) tetap terpisah.

### 11.5ap Terapkan hasil penyusunan pada kegiatan tanpa versi jadwal (6 Des 2026, sore)
- **Gejala (Benny, 16.07):** hasil Susun Otomatis lewat asisten pada kegiatan Remedial tidak bisa diterapkan: "Hari itu di luar kegiatan ini (mengikuti jadwal induk)". Benny menduga jadwal baru bisa dibuat pada hari H.
- **Penyebab (direproduksi):** bukan soal tanggal. Kegiatan yang dibuat dari agenda sebelum perbaikan 11.5ae tidak punya versi jadwal sendiri; solver tetap jalan (972 JP), tetapi penerapan menganggap semua hari jatuh ke induk dan menolaknya. Data Benny di GitHub yang diperiksa (Remidial 7–11 Des) sudah benar; keadaan di layarnya (Remedial) kemungkinan masih versi lama.
- **Perbaikan:** `pastikanKegiatanNyata(p, fokus)` (`model/simpul.ts`): kegiatan yang dikerjakan tetapi belum punya versi diberi versi kosong, kelas pada "untuk" (kosong = semua tingkat) dijadikan berjadwal sendiri, penanda agenda dibuang. Dipanggil otomatis oleh `ubahSlots` dan `terapkanSlotsDi` sebelum perubahan diterapkan, jadi tidak perlu lagi membuka Ubah info lalu Simpan. Tes `kegiatan-tanpa-versi.test.ts`.

### 11.5aq Ruang tetap tanpa kembar (6 Des 2026, petang)
- **Temuan (sinkron 16.39, kegiatan Remidial baru `kmxble6h9cc`, 25 kelas aktif):** "Isi dari riwayat aSc" membuat ruang Utama kembar: M1 (X AT 1 dan X AT 3), G2 (4 kelas X DKV), C1 (3 kelas X TE), O3, D1 (XI TE 3, XII TE 3, XII TE 4), M3, Q, B3. Kelas yang berbagi satu Utama saling berebut ruang, sehingga penyusun hanya menempatkan 529 dari 1200 JP (alasan sisa: "ruang (M1) terpakai"). Utama dari akses juga menimpa ruang tetap kelas lama (`ruangKelas`), jadi D1/B3/C1/I1 yang diminta Benny untuk XII TE tertimpa B3/B3/D1/D1.
- **Diukur:** bila tiap kelas punya ruang Utama sendiri (25 ruang berbeda, XII di bengkel jurusannya, X dan XI di ruang teori), penyusun dari nol menempatkan 1200 dari 1200 JP dan **tidak ada kelas yang pindah ruang** (0 hari berpindah). Jadwal manual pada sinkron 16.39 masih punya 57 dari 125 kelas-hari yang berpindah ruang.
- **Dikerjakan:** kartu Akses ruang menampilkan kotak kuning "Ruang Utama kembar" dengan tombol **Bagi ruang tetap tanpa kembar** (`usulRuangTetap`, `utamaKembar` di `model/akses.ts`; penugasan biaya minimum). Satu kelas per ruang kembar (tingkat XII dulu) tetap memegang ruangnya; kelas lain dibagi dari ruang yang tidak berstatus Tidak boleh baginya; kelas XII lebih suka bengkel/lab, kelas X dan XI ruang teori. Hasilnya aturan Utama per kelas bercatatan "Dibagi tanpa kembar" yang bisa diubah atau dihapus. Tes `akses.test.ts` (11).
- **Tanggal baku modal kegiatan baru:** bila hari ini akhir pekan, mundur ke hari kerja berikutnya (kegiatan baru Benny tadi bermula Minggu 6 Des).

### 11.5ar Jenis ruang "bukan ruang belajar" dan kategori berurut abjad (7 Des 2026, malam)
- **Permintaan Benny (21.10):** ruang yang tidak dipakai pembelajaran (ruang guru/instruktur, studio, dst.) tidak boleh muncul di pilihan ruang mana pun saat mengatur jadwal; kategori di pemilih diurutkan abjad supaya Lab AT dan Lab DKV tidak terhalang Ruang teori.
- **Jenis baru `nonbelajar`** ("bukan ruang belajar") di Master Data > Ruang (`Ruang['jenis']`). Pembantu di `model/ruang.ts`: `ruangBelajar` (bukan nonbelajar), `ruangDijadwalkan` (belajar dan tidak dimatikan lewat "ikut dijadwalkan"), `urutKategoriRuang`. Ruang nonbelajar tidak muncul di pemilih ruang mana pun (akses, aturan, prioritas, daftar putih, kunci), pilihan ruang tetap kelas, Tab Ruang, penyusun, penempatan, laporan ruang, dan halaman publik tab Ruang.
- **"Ikut dijadwalkan" tetap ada, artinya lain:** hanya mengatur apakah penyusun otomatis boleh memilih ruang itu; ruang tersebut masih bisa dipilih sendiri (mis. ruang yang dipakai kasus tertentu). Data yang sudah ada tidak diubah otomatis.
- **Urutan kategori:** pemilih ruang, Tab Ruang, dan `kelompokRuang` mengurutkan kategori menurut abjad (angka sebagai angka). Pemilih kelas dan mapel tidak berubah.
- Data Benny: ruang bertanda "tidak ikut dijadwalkan" saat ini B1, B2, C2, D2, I2, I4, M4, N4, O1, O2; pindah ke jenis baru bila memang bukan ruang belajar (C2 pernah dipakai jadwal reguler untuk elemen TE, jadi perlu keputusan Benny). Tes `ruang-nonbelajar.test.ts`.

### 11.5as Audit aturan ruang tersembunyi (8 Des 2026, dini hari)
- **Permintaan Benny (04.41):** tidak boleh ada aturan, ketentuan, atau setting tersembunyi; tampilkan semua atau hapus, dan tunjukkan cara mengaturnya dari menu.
- **Temuan audit (data admin 7 Des):** pengaruh ruang berasal dari 14 mekanisme. Yang paling tidak terlihat: (1) daftar putih ruang per kelas pada 30 kelas (Master Data > Kelas, kolom "Hanya ruang…"), (2) ruang prioritas pada 227 dari 1091 beban (turunan jadwal aSc; hanya terlihat per beban), (3) 3 aturan ruang terlarang per jurusan, (4) ruang tetap kelas lama (Remedial, 10 kelas) di samping 50 aturan Akses ruang, (5) jenis ruang per mapel pada 19 mapel plus bawaan teori › praktik › lab bagi mapel lain, (6) preferensi penyusun, (7) perilaku tetap di kode. **Pemeriksa "Aturan ruang yang berlaku" tidak menampilkan lapisan Akses ruang**, jadi ruang Utama/Boleh/Tidak dari Akses, yang mengalahkan daftar putih dan larangan lama, tidak tampak di penjelasan per mapel.
- **Dikerjakan:** (a) `uraiPembatas` kini memuat baris Akses ruang (Utama/Boleh/Cadangan/Tidak bagi kelas itu, beserta lapisan asalnya, dan aturan guru). (b) Kartu **Semua pengaturan ruang** (`inventarisAturanRuang`): tiap mekanisme, jumlah terisi pada periode itu, dan menu untuk mengubahnya, ditambah daftar perilaku tetap sistem (`PERILAKU_BAWAAN_RUANG`); tampil di tab Ruang (periode) dan Master Data > Akses ruang (dasar). Tes `inventaris-ruang.test.ts`.
- **Belum (menunggu keputusan Benny):** memindahkan mekanisme lama ke Akses ruang agar tersisa satu konsep (daftar putih kelas, ruang tetap kelas, aturan guru-ruang, ruang terlarang per jurusan); ruang prioritas per beban tidak punya padanan di Akses karena Akses tidak mengenal mapel.

### 11.5at Satu konsep ruang: aturan mapel dan tombol "Pindahkan pengaturan lama" (8 Des 2026, pagi)
- **Keputusan Benny (05.05):** kerjakan pemindahan mekanisme lama ke Akses ruang (poin 1) dan beri Akses padanan untuk ruang prioritas per beban (poin 2).
- **Aturan mapel (poin 2):** `SubjekAkses.mapelIds` (opsional, boleh bersama `guruIds`): ruang prioritas berurutan bagi beban mapel itu di kelas yang cocok. Penimpaan Master, induk, kegiatan; dalam lapisan yang lebih khusus (kelas, guru) menang. Dikompilasi ke `AksesTerkompilasi.prioritas` (bebanId → ruang) dan dipasang pada beban oleh `denganAturan` dan `siapkanSusun`, jadi validator, grid, penyusun, dan AI membacanya; semantik lunak (ruang prioritas boleh diganti, sakelar abaikan) tidak berubah. Beban yang masih membawa ruang prioritas sendiri tetap menang (pengecualian per beban, terlihat di Tab Beban). Aturan mapel tidak mengubah status ruang kelas (Utama/Boleh/Cadangan/Tidak). Editor: baris "hanya untuk mapel" (pemilih berurutan) dan tombol "+ Aturan untuk mapel". Aturan mapel tanpa ruang = mapel itu tanpa ruang prioritas.
- **Pemindahan (poin 1):** `migrasiKeAkses` (`model/migrasiAkses.ts`); tombol di Master Data > Akses ruang (Lihat apa yang akan dipindah, lalu Pindahkan sekarang; bisa Ctrl+Z; kartu hilang bila tak ada yang tersisa). Memindahkan: daftar putih ruang kelas menjadi "tidak boleh" untuk ruang di luar daftar (setara, tidak menambah izin; ruang tidak diperluas ke calon penyusun), aturan ruang terlarang global dan per kegiatan menjadi "tidak boleh", penyesuaian jurusan × ruang menjadi aturan jurusan di periodenya, ruang tetap kelas menjadi Utama (dilewati bila kelas sudah punya Utama), ruang prioritas beban menjadi aturan mapel (satu aturan per mapel + daftar ruang, kelasnya dikumpulkan; guru ikut disebut hanya bila ada beban kembar dengan daftar berbeda; bila semua semester sepakat menjadi aturan Master, selain itu aturan semester; pada kegiatan hanya bila hasil induknya berbeda). Setiap beban diperiksa ulang: yang tidak bisa ditiru persis tetap membawa ruang prioritasnya (dilaporkan sebagai pengecualian). Ruang bukan ruang belajar dilepas dari daftar prioritas dan dilaporkan.
- **Diuji pada salinan data admin 8 Des (30 kelas berdaftar putih, 227 beban berprioritas):** 30 daftar putih, 3 aturan terlarang, 1 penyesuaian jurusan, 227 beban menjadi 58 aturan mapel, 0 pengecualian. Larangan, prioritas, dan ruang tetap efektif tiap beban pada tiap periode sama persis, kecuali satu selisih yang disengaja: N2 yang diizinkan Benny untuk TE pada Pemadatan TKA dulu masih tertahan daftar putih kelas (mekanisme tersembunyi), kini berlaku. C2 (kini bukan ruang belajar) dilepas dari prioritas KIK, P4E, dan TAV kelas XI TE. Fixture: `test/fixtures/proyek-admin-8des.json`; tes `migrasi-akses.test.ts`, `akses.test.ts`.
- **Belum:** aturan guru-ruang lama (`guruRuang`, tidak ada di data) tidak dipindah; asisten AI belum punya operasi aturan mapel (op `ruangTerlarang` dan `ruangKelas` masih menulis ke mekanisme lama); mekanisme lama tetap ada untuk data baru sampai dihapus dari UI.
- **Dituntaskan di 11.5au.**

### 11.5au Satu konsep ruang dituntaskan (8 Des 2026, siang)
- **Konteks:** Benny sudah menjalankan "Pindahkan sekarang" (30 daftar putih kelas, 3 aturan terlarang, 1 penyesuaian jurusan, 227 beban menjadi 58 aturan mapel). Sisa yang diminta: aturan guru-ruang, operasi AI untuk aturan mapel, dan mekanisme lama di kode untuk data baru.
- **Aturan guru-ruang lama:** di data admin memang nol (diperiksa pada sinkron 8 Des 05.01: `aturan` hanya berisi 3 `ruangTerlarang`; mapel ber-daftar putih 0; beban ber-ruang terlarang 0). Pemindahan kini tetap menanganinya untuk data lain: `guruRuang` (global dan kegiatan) menjadi aturan guru "tidak boleh" untuk ruang di luar daftar; daftar putih ruang per mapel menjadi aturan mapel Master "tidak boleh"; ruang terlarang per beban menjadi aturan mapel "tidak boleh" (kelas + mapel, guru bila kembar) pada lapisan beban itu. Diuji pada salinan data admin dengan ketiganya disuntikkan: larangan efektif tiap beban sama. Beda yang disengaja: larangan ini kini tidak dibatalkan status Boleh aturan kelas (dulu bisa); dilaporkan di catatan pemindahan bila ada.
- **Aturan mapel diperluas:** status Boleh = ruang prioritas berurutan (tetap), "ruang lain tidak boleh" = hanya ruang itu, status Tidak boleh = ruang terlarang bagi mapel itu. Dikompilasi ke `larangGuru` dengan `bebanIds` (dipasang setelah izin kelas). Editor Akses: status Prioritas/Tidak boleh dan langkah 4 untuk aturan mapel.
- **Asisten AI:** `aksesRuang` menerima `mapel` (prioritas atau tidak, boleh dengan guru, `lainnya:"tidak"`, ruang kosong = tanpa prioritas). `ruangBeban` kini menulis aturan mapel (kelas + mapel beban yang cocok) di periode sasaran, bukan ke beban. `ruangTerlarang` dihapus dari daftar op; bila masih dikirim, diterjemahkan menjadi `aksesRuang` status tidak. `ruangKelas` menulis aturan Utama per kelas (menggantikan Utama kelas itu di periode yang sama; "" = hapus); `mutlak` dan `abaikanPrioritas` tetap sakelar periode. DATA untuk AI: prio beban = prioritas yang berlaku dari aturan mapel; aturan mapel tertulis "prioritas" / "tidak (mapel)"; perubahan akses ruang oleh admin ikut terdeteksi.
- **UI tanpa jalur lama untuk data baru:** kartu "Ruang tetap kelas" dan "Ruang menurut jurusan" di tab Ruang dihapus (padanannya Akses: Utama dan aturan jurusan); sakelar "Ruang Utama mengalahkan ruang prioritas mapel" pindah ke kartu Akses ruang (tampil bila ada kelas ber-Utama). Master Data: kolom "Hanya ruang…" di Kelas dan Mapel hanya tampil selama masih ada isian lama. Aturan: tombol "+ Guru hanya di ruang tertentu" dan "+ Ruang terlarang" dihapus (yang lama tetap tampil bertanda cara lama). Tab Beban (⚙): Ruang prioritas dan Ruang terlarang menampilkan yang berlaku dan menyimpan sebagai aturan mapel di periode yang dibuka (`aturMapelBeban`); tab Ruang > "Lepas ruang prioritas" menyimpan aturan mapel tanpa ruang bila lapisan lain masih memberi prioritas. Kartu "Semua pengaturan ruang" menandai baris cara lama dan cara memindahnya.
- **Yang sengaja tetap:** mesin (validator, penyusun) masih membaca medan lama agar berkas/cadangan lama dan data bawaan sumber (aSc) tetap bekerja; kartu "Pindahkan pengaturan lama" muncul bila data seperti itu dimuat. Kunci ruang per periode (`ruangKunci`, `ruangBuka`) bukan aturan akses, tidak diubah. Sakelar periode `abaikanPrioritas` dan `ruangKelasMutlak` tetap.
- **Tes:** `migrasi-akses.test.ts` (ketiga sumber baru), `aturan-mapel.test.ts`, `ui-ruang-satu-konsep.test.ts` (tab Ruang dan pemilih tab Beban pada data admin nyata sesudah dipindah), tes AI diperbarui.


### 11.5av Pengaturan tanpa aturan tersembunyi, Panduan dan Tanya-jawab (8 Des 2026, siang)
- **Permintaan Benny (11.45):** semua setelan harus bisa dikontrol, tidak ada aturan atau setelan rahasia di balik kode statis; perlu halaman panduan dan Q&A sebanyak mungkin, berkategori, untuk membimbing siapa pun yang memakai aplikasi.
- **Bobot penyusun yang dulu tertanam kini bisa diatur** (Susun Otomatis > Kerapian yang diutamakan, juga lewat AI `aturPreferensi`): kelas mulai dari jam pertama (`kelasMulaiAwal`), pertemuan tidak terpotong istirahat (`potongIstirahat`), guru tidak melebihi batas JP sehari (`guruPenuh`) dan batasnya (`batasJpGuru`, 1–14, bawaan 8). Nilai bawaan sama dengan angka lama di solver, jadi hasil penyusunan tidak berubah sebelum diubah admin.
- **Ketentuan tetap ditampilkan apa adanya:** `PERILAKU_TETAP_PENYUSUN` (lipatan di Susun Otomatis) dan `PERILAKU_BAWAAN_RUANG` (dipindah ke `src/model/perilakuTetap.ts` agar halaman Panduan publik ringan). Panduan mengambil teks dari konstanta yang sama, bukan salinan.
- **Panduan & Tanya-jawab** (`src/panduan/isi.ts` data, `tampil.ts` perender): 15 bab panduan dan 165 pertanyaan dalam 17 kategori, dengan pencarian (semua kata harus cocok, tanpa beda huruf besar/tanda), saringan Pengunjung/Admin, lompatan kategori, dan sorotan kata. Tempat: tab **Panduan** di admin, halaman publik `#/panduan` (ikon tanda tanya di kepala halaman publik dan tautan di kaki; mendukung `#/panduan?cari=...&tab=tanya&untuk=admin`).
- **Penjaga isi:** `test/panduan.test.ts` memastikan tiap letak menu `[[...]]` di teks memakai label yang benar-benar ada di kode UI (mendeteksi panduan yang usang bila menu diganti nama), format aman (HTML di-escape), dan ketentuan tetap diambil dari kode.
- **Perbaikan kecil:** modal kegiatan masih menyebut "Pola mingguan" (kini "Skema mingguan").
- **Batas yang diketahui:** daftar kode mapel yang dikenali untuk kategori otomatis (Normatif/Adaptif/Jurusan) tetap ketentuan kode; isian Kategori manual di Master Data mengalahkannya. Biaya ruang cadangan (8/60), batas AI (150 percakapan, 20 JP per beban) dan batas grid 15 jam juga tetap dan tercantum di kategori "Ketentuan tetap aplikasi".

### 11.5aw Peta kelas × ruang dan profil ruang (8 Des 2026, siang)
- **Keluhan Benny (12.16):** tab Ruang periode dan Master › Akses ruang memperlihatkan semua aturan tetapi memusingkan, dan repot bila harus membangun ulang di kegiatan baru. Setelah melihat mockup, Benny memilih "bangun peta + profil".
- **Tampilan baru** (`src/ui/petaRuang.ts`, dipakai di Periode & Jadwal › Ruang dan Master Data › Akses ruang): kepala halaman (lapisan yang diubah, induk yang diikuti, jumlah pengaturan khusus, lencana Utama berebut) dan sub-tab **Kelas × ruang**, **Mapel terikat ruang**, **Ruang tidak dipakai** (hanya periode), **Guru**, **Lanjutan** (daftar aturan lama, inventaris, Aturan ruang yang berlaku).
- **Peta:** baris kelas (dikelompokkan jurusan, saringan angkatan), kolom ruang per kategori, kolom Ruang utama per kelas. Kuas Lihat/Utama/Boleh/Cadangan/Tidak/Ikut induk; klik atau seret; klik nama kelas/kode ruang/baris jurusan untuk satu baris/kolom/jurusan. Sel berbingkai kuning = diatur di lapisan ini; mode Lihat membuka panel asal aturan.
- **Model** (`src/model/petaAkses.ts`): peta hanya menulis "aturan sel" (aturan per kelas tanpa mapel/guru/angkatan/jurusan/"lainnya"), dipadatkan per (status, kumpulan ruang) di akhir lapisan sehingga menang atas aturan jurusan/angkatan di lapisan yang sama; aturan lain tidak disentuh; id lama dipakai ulang bila isinya sama (diff Sinkron tetap kecil). Utama baru menghapus Utama lama kelas itu di lapisan yang sama.
- **Profil ruang** (`Proyek.profilRuang`): Simpan sebagai profil (nama sama = menimpa), Pakai profil…, Salin dari… (semester/kegiatan lain), Kembalikan ke induk. Isi profil: akses, ruangKunci, ruangBuka, abaikanPrioritas, ruangKelasMutlak (dari Master hanya akses). Memasang profil mengganti seluruh pengaturan khusus lapisan itu; bisa diurungkan. Profil tidak ikut diterbitkan.
- **Perbaikan Sinkron:** akses ruang tingkat Master dan preferensi penyusun sebelumnya tidak ikut dibandingkan/digabung per bagian; kini masuk (bagian Ruang dan Lainnya), begitu juga profil ruang.
- Panduan bab "Mengatur ruang" dan kategori "Ruang dan Akses ruang" diperbarui (16 pertanyaan baru).
- **Pembaruan (8 Des 2026, 12.50):** detail sel peta kini berupa jendela pop-up (modal; tutup dengan Esc, tombol Tutup, atau klik di luar) menggantikan panel di atas tabel; jendela menutup sendiri setelah status diubah. Usul Benny.
- **Matriks Guru × Ruang dan Mapel × Ruang (8 Des 2026, 13.30; pilihan Benny):** sub-tab Guru dan Mapel terikat ruang kini berupa matriks bergaya peta (`src/ui/matriksRuang.ts`, model `src/model/matriksAkses.ts`, tes `test/matriks-akses.test.ts`); daftar aturannya pindah ke Lanjutan. Pembantu lapisan dipisah ke `src/ui/lapisanRuang.ts`.
  - **Guru × Ruang:** sel = status akhir per guru (✓ Boleh, × Tidak, ~ berbeda antarkelas). Sel disimpan sebagai aturan guru sederhana (semua kelas guru itu, tanpa catatan/"ruang lainnya"), dipadatkan per (status, kumpulan ruang) di akhir lapisan. Aturan rinci tidak disentuh dan ditandai +N. Pencarian guru dan saringan "punya aturan".
  - **Mapel × Ruang:** lingkup dipilih (angkatan dan/atau jurusan; kosong = semua kelas). Tiap (mapel, lingkup) punya paling banyak dua aturan: prioritas berurutan (status Boleh; opsi "hanya ruang prioritas" = ruang lainnya Tidak; atau kosong = lepas dari induk) dan larangan (Tidak). Urutan klik/seret = urutan prioritas; jendela detail untuk menggeser urutan. Aturan khusus kelas/guru (mis. dari tab Beban) tidak disentuh, ditandai +N.
  - Jendela detail kedua matriks berupa modal (Esc/Tutup/klik di luar).
- **Perapian Lanjutan (8 Des 2026, 13.20):** di Lanjutan dihapus yang dobel dengan peta: kotak peringatan "Ruang Utama kembar" (tombolnya sama dengan "Bagi ruang Utama tanpa berebut" di bawah peta; keduanya memanggil aksi yang sama), "Usulkan dari jadwal" (= "Isi dari jadwal yang tampil" di peta), dan "Hapus semua aturan di sini" (= "Kembalikan ke induk"). Sub-tab "Ruang tidak dipakai" diganti nama "Ruang dipakai" (centang = dipakai pelajaran) karena judul lama membingungkan.
- **Ponsel dan asisten AI untuk matriks (8 Des 2026, 14.10):**
  - Kepala halaman Ruang (Salin dari…/Pakai profil…/Simpan profil) dan baris "Berlaku untuk" Mapel × Ruang tidak lagi melebar di layar 360–390 px (diperiksa di semua sub-tab).
  - **Satu jalur tulis:** `aksesRuang` dari AI untuk bentuk sederhana (kelas, guru, atau mapel + angkatan/jurusan tunggal × ruang) kini ditulis lewat model matriks (`tulisAksesSederhana` di `src/ai/ruangAi.ts`), jadi tidak menumpuk aturan kembar, tampil persis seperti disunting di matriks, dan menimpa sel yang sama (bukan lagi menambah aturan; sebelumnya aturan mapel kembar bisa berbeda dari yang digambar matriks). Bentuk rumit tetap menjadi satu aturan baru.
  - **Operasi baru:** `hapusAkses` (satu sel kembali ke induk), `profilRuang` (simpan/pakai/salin/kosongkan), `bagiUtama`. DATA AI memuat "PROFIL RUANG". Aturan keras 2 diperlonggar: coba nyatakan lewat operasi yang ada dulu, `tidakBisa` hanya bila benar-benar tidak ada.
  - **Catatan "belum bisa":** jendela Asisten › Riwayat › "Catatan: belum bisa" mengumpulkan semua `tidakBisa` dari riwayat percakapan beserta permintaannya (ikut tersinkron ke data/admin/ai.json; tombol Salin semua). Tidak ada penyimpanan baru.

## Satu tempat mengatur: matriks (9 Des 2026)
- Atas keluhan "double standar" Benny, semua pengaturan ruang kini dibuat di matriks (Kelas × ruang, Mapel × ruang, Guru × ruang). Sub-tab "Lanjutan" menjadi "Pemeriksaan": tanpa tombol tambah aturan, hanya aturan yang belum punya tempat di matriks (`aturanSisa`), pemeriksa kelas/ruang, dan tombol "Rapikan aturan kelompok" (`pecahAturanKelompok`, hasil jadwal sama, bisa diurungkan).
- Guru × ruang: status baru ★ Hanya (aturan guru Boleh + `lainnya:'tidak'`, satu guru). Kosong = tidak membatasi. Lingkup: angkatan, jurusan, atau satu kelas (`Lingkup`).
- Mapel × ruang: lingkup bertambah satu kelas dan/atau guru tertentu; pada lingkup satu kelas sel = hasil akhir (`mapelPadaKelas`, meniru mesin).
- Aturan tanpa tempat di matriks tetap tidak diubah (Cadangan kelas berlingkup angkatan, beberapa kelas sekaligus, dll.).
