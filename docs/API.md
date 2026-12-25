# API Jadwal SMKN Bansari

## Cukup satu link (disarankan)

```
https://jadwal.smknbansari.sch.id/api/pekan-ini.json
```

Seluruh data publik **pekan ini** dalam satu berkas, baca-saja, tanpa kunci.

| Field | Isi |
| --- | --- |
| `api`, `versiApi` | `"jadwal-smknbansari/pekan-ini"`, `"1.0"` |
| `idTerbit`, `diterapkan`, `dibuat` | Sidik data terbit, waktu Terapkan, waktu berkas dibangun |
| `sekolah`, `zonaWaktu` | Nama sekolah, `Asia/Jakarta` |
| `pekan` | `{ senin, sampai }`. Sabtu dan Minggu sudah pekan berikutnya |
| `kalender[]` | Per hari kerja: `tanggal`, `hari`, `status`, `keterangan`, `semester` (nama), `kegiatan`, `agenda[]`, `skema` (nama), `jam[]` |
| `kelas[]` | `kode`, `tingkat`, `jurusan`, `nomor`, `waliKelas` (`{ kode, nama }` atau `null`), `guruWali[]`, `totalJp`, `hari[]` |
| `guru[]` | `kode`, `nama`, `mapel[]`, `waliKelas[]` dan `guruWali[]` (kode kelas), `totalJp`, `hari[]` |
| `ruang[]` | `kode`, `nama`, `jenis`, `totalJp`, `hari[]` |

`hari[]` berisi `tanggal`, `hari`, `status`, `sesi[]` (objek Sesi di bawah), serta `keterangan`, `alasan`, `ruang`, atau `kelas`
bila statusnya bukan `normal` (artinya sama dengan di v1). Di luar semester dan saat libur, `sesi` kosong.

Berkas dibangun ulang tiap Terapkan dan tiap hari lewat tengah malam WIB (jadwal GitHub Actions, bisa terlambat). Pemakai
yang harus pasti dapat mencocokkan `pekan.senin`. Kode pembangun: `src/api/pekanIni.ts`; tes: `test/pekanIni.test.ts`.

```js
const data = await (await fetch('https://jadwal.smknbansari.sch.id/api/pekan-ini.json')).json();
const guru = data.guru.find((g) => g.kode === 'NUR');
```

# Versi lanjutan: `/api/v1`

API baca-saja berupa berkas JSON statis. Dibangun otomatis setiap admin menekan **Terapkan** (build GitHub Actions membaca
`data/terbit/jadwal.json` lalu menulis `api/v1/`). Jadwal per tanggal dihitung dengan fungsi yang sama dengan halaman publik
(`jadwalHariP()` di `src/publik/tampil.ts`), jadi isi API selalu sama dengan yang tampil di halaman publik.

Kode pembangun: `src/api/bangun.ts`. Tes: `test/api.test.ts`. Halaman dokumentasi interaktif: `api/` (sumber `public/api/index.html`).

## Alamat

| Situs | Akar API |
| --- | --- |
| Utama (sejak 10 Des 2026) | `https://jadwal.smknbansari.sch.id/api/v1/` |
| Lama | `https://butocakil.github.io/app-jadwal-sekolah/api/v1/` (dialihkan otomatis oleh GitHub, 302, ke alamat utama) |

Semua permintaan `GET`, isi `application/json` UTF-8. Tidak perlu kunci API. GitHub Pages mengizinkan pengambilan lintas
domain (CORS), jadi `fetch()` dari aplikasi web di domain lain bisa langsung dipakai.

## Daftar berkas

| Berkas | Isi |
| --- | --- |
| `meta.json` | Versi API, `idTerbit`, waktu Terapkan, sekolah, zona waktu, hari kerja, rentang tanggal, `pekan[]` (semua Senin), jumlah entitas, daftar berkas |
| `kelas.json` | `kelas[]`: `kode`, `slug`, `tingkat`, `jurusan`, `nomor` |
| `guru.json` | `guru[]`: `kode`, `slug`, `nama` (guru yang punya jam tatap muka) |
| `ruang.json` | `ruang[]`: `kode`, `slug`, `nama`, `jenis` (ruang yang ikut dijadwalkan) |
| `mapel.json` | `mapel[]`: `kode`, `nama`, `induk` (kode mapel induk atau `null`) |
| `skema.json` | `skema[]`: `nama`, `warna`, `jam[]` (lihat objek Jam) |
| `kalender.json` | `semester[]`, `kegiatan[]` (TKA, ASAS, UKK, PKL, …), `agenda[]` (kalender akademik, `libur` = tanggal merah) |
| `hari/{YYYY-MM-DD}.json` | Satu tanggal: keadaan hari, jam, kelas tidak aktif, seluruh sesi semua kelas |
| `kelas/{slug}.json` | Jadwal satu kelas, semua hari kerja dalam rentang |
| `guru/{slug}.json` | Jadwal mengajar satu guru, semua hari kerja dalam rentang |
| `ruang/{slug}.json` | Pemakaian satu ruang, semua hari kerja dalam rentang |
| `pekan/{senin}.json` | Semua kelas satu pekan: `senin`, `sampai`, `tanggal[]`, `hari[]` (tiap hari = isi berkas `hari/` tanpa amplop) |
| `pekan/{senin}/kelas/{slug}.json` | Satu kelas satu pekan: objek `kelas` + `hari[]` (bentuk sama dengan berkas `kelas/`) |
| `pekan/{senin}/guru/{slug}.json` | Satu guru satu pekan |
| `pekan/{senin}/ruang/{slug}.json` | Satu ruang satu pekan |

`hari/` tersedia untuk **setiap** tanggal dalam `meta.rentang`, termasuk libur dan akhir pekan. Di luar rentang: 404.
Berkas per kelas/guru/ruang tidak memuat hari akhir pekan.

`{senin}` = tanggal Senin pekan itu (`YYYY-MM-DD`). Daftar semua Senin yang tersedia ada di `meta.pekan`. Berkas pekan hanya
memuat hari kerja (Senin sampai Jumat bila `hariKerja` = 5) yang masuk rentang.

**Slug** = kode huruf kecil, karakter selain huruf/angka menjadi `-`: `X AT 1` → `x-at-1`, `RK.P1` → `rk-p1`, `NUR` → `nur`.
Ambil slug dari `kelas.json`/`guru.json`/`ruang.json`, jangan menebak. Build gagal bila dua kode menghasilkan slug sama.

## Amplop (ada di akar setiap berkas)

| Field | Arti |
| --- | --- |
| `api` | `"jadwal-smknbansari/v1"` |
| `versiApi` | Versi kecil, mis. `"1.0"` |
| `idTerbit` | 12 karakter awal SHA-256 isi `data/terbit/jadwal.json`. Berubah = ada Terapkan baru |
| `diterapkan` | Waktu admin menekan Terapkan (ISO 8601, UTC) |

## Berkas `hari/{tanggal}.json`

| Field | Arti |
| --- | --- |
| `tanggal`, `hari` | `"2026-12-07"`, `"Senin"` |
| `status` | `normal`, `libur`, `akhirPekan`, `diluarSemester`. Selain `normal`, `jam` dan `sesi` kosong |
| `keterangan` | Alasan status (nama libur, dsb.); kosong bila `normal` |
| `semester` | `{ id, nama }` atau `null` |
| `kegiatan` | Kegiatan yang mengatur hari itu `{ nama, jenis, keteranganPublik? }` atau `null` |
| `agenda[]` | Agenda kalender akademik hari itu `{ nama, jenis, untuk? }` (keterangan saja, tidak mengubah jadwal) |
| `skema` | `{ nama, warna }` skema jam hari itu, atau `null` |
| `jam[]` | Urutan jam hari itu (objek Jam) |
| `kelasTidakAktif[]` | `{ kelas, alasan: { kode, nama } }`, mis. PKL. Alasan bisa berbeda per kelas dalam satu angkatan (mis. PKL dan PJJ, sejak 1.3) |
| `kelasDiSekolah[]` | Hanya pada hari kegiatan di sekolah tanpa pelajaran (classmeet, rapor): `{ kelas, ruang: { kode, nama } \| null }` (sejak 1.2). Sejak 1.3 status ini per kelas: kelas lain pada hari yang sama bisa tetap belajar, jadi `sesi` hanya kosong bila semua kelas tidak belajar |
| `sesi[]` | Semua sesi semua kelas (objek Sesi) |

### Objek Jam

| Field | Arti |
| --- | --- |
| `ke` | Label seperti di poster: `"1"`, `"2"`, …; istirahat `"B1"`, `"B2"` |
| `tipe` | `nonKbm` (pembiasaan/upacara), `kbm`, `istirahat` |
| `nama` | Nama baris, mis. `"Pembiasaan/UB"`, `"Istirahat 1"` |
| `kode` | Singkatan non-KBM, mis. `"P1"` (hanya `nonKbm`) |
| `kbm` | Nomor jam pelajaran: 1 = pelajaran pertama; `0` = non-KBM; `null` = istirahat |
| `mulai`, `selesai` | `"HH:MM"` WIB |

### Objek Sesi

Satu sesi = satu blok jam berurutan dengan mapel, guru, dan ruang yang sama.

| Field | Arti |
| --- | --- |
| `kelas` | Kode kelas, mis. `"X AT 2"` |
| `mapel` | `{ kode, nama }` |
| `guru[]` | `{ kode, nama }`; lebih dari satu bila team teaching |
| `ruang` | `{ kode, nama }` atau `null` bila belum ada ruang |
| `jamKe` | `{ dari, sampai }` nomor jam poster (pembiasaan ikut dihitung pada skema yang memilikinya) |
| `kbm` | `{ dari, sampai }` nomor jam pelajaran (pembiasaan/upacara tidak dihitung), cocok untuk sistem yang menomori JP dari pelajaran pertama |
| `jp` | Jumlah JP |
| `mulai`, `selesai` | `"HH:MM"` WIB. Sesi bisa melewati istirahat; `selesai` = akhir JP terakhir |

Contoh nyata (7 Des 2026, dipotong):

```json
{
  "api": "jadwal-smknbansari/v1", "versiApi": "1.1", "idTerbit": "f93c0ccb139b", "diterapkan": "2026-12-07T13:01:42.357Z",
  "tanggal": "2026-12-07", "hari": "Senin", "status": "normal", "keterangan": "",
  "semester": { "id": "gasal", "nama": "Gasal 2026/2027" },
  "kegiatan": { "nama": "Remidial", "jenis": "lain" },
  "skema": { "nama": "Skema 11 Jam/Hari", "warna": "#2347b8" },
  "jam": [
    { "ke": "1", "tipe": "nonKbm", "nama": "Pembiasaan/UB", "kode": "P1", "kbm": 0, "mulai": "07:00", "selesai": "07:40" },
    { "ke": "2", "tipe": "kbm", "nama": "Pelajaran", "kbm": 1, "mulai": "07:40", "selesai": "08:20" }
  ],
  "kelasTidakAktif": [{ "kelas": "XI TE 1", "alasan": { "kode": "PKL", "nama": "Praktik Kerja Lapangan" } }],
  "sesi": [
    {
      "kelas": "X AT 2", "mapel": { "kode": "BI", "nama": "Bahasa Indonesia" },
      "guru": [{ "kode": "APR", "nama": "Aprisia Khairunnisa, S.Pd" }],
      "ruang": { "kode": "RK.P1", "nama": "Ruang Kelas P1" },
      "jamKe": { "dari": 2, "sampai": 3 }, "kbm": { "dari": 1, "sampai": 2 }, "jp": 2, "mulai": "07:40", "selesai": "09:00"
    }
  ]
}
```

## Berkas `kelas/`, `guru/`, `ruang/{slug}.json`

```json
{
  "api": "…", "versiApi": "1.0", "idTerbit": "…", "diterapkan": "…",
  "guru": { "kode": "NUR", "slug": "nur", "nama": "Nurul Hidayati, S.P" },
  "hari": [
    { "tanggal": "2026-12-07", "hari": "Senin", "status": "normal", "kegiatan": "Remidial", "skema": "Skema 11 Jam/Hari", "sesi": [ … ] },
    { "tanggal": "2026-12-25", "hari": "Jum'at", "status": "libur", "keterangan": "Natal", "sesi": [] }
  ]
}
```

Kunci entitasnya `kelas`, `guru`, atau `ruang`. Di berkas kelas, hari ketika kelas tidak belajar di sekolah berstatus
`tidakAktif` dengan `alasan: { kode, nama }`. Hari kegiatan di sekolah tanpa pelajaran berstatus `diSekolah` (sejak 1.2):
berkas kelas membawa `ruang: { kode, nama }` (ruang kelas itu selama kegiatan, bila ada), berkas ruang membawa `kelas: [kode…]`
(kelas yang menempati ruang itu, bisa kosong), berkas guru berstatus `diSekolah` bila guru itu tidak punya pelajaran hari itu. Kelas yang berstatus `diSekolah` tidak punya sesi;
kelas lain pada hari yang sama bisa tetap belajar (sejak 1.3), dan ruang yang dipakai pelajaran tetap menampilkan sesinya.
`kegiatan` dan `skema` di sini berupa nama saja; rinciannya ada di `hari/`.

## Cara pakai yang disarankan

1. Ambil `meta.json`, simpan `idTerbit`.
2. Ambil berkas yang perlu (mis. `guru/{slug}.json` untuk SIMbioTE, `hari/{hari ini}.json` untuk papan jadwal).
3. Periksa `meta.json` berkala (mis. tiap 15 menit). Unduh ulang hanya bila `idTerbit` berubah.

Tanggal "hari ini" dihitung di zona `Asia/Jakarta`.

```js
const AKAR = 'https://jadwal.smknbansari.sch.id/api/v1/';
const hariIni = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()); // YYYY-MM-DD
const hari = await (await fetch(`${AKAR}hari/${hariIni}.json`)).json();
const milikGuru = hari.sesi.filter((s) => s.guru.some((g) => g.kode === 'NUR'));
```

```php
$hari = json_decode(file_get_contents('https://jadwal.smknbansari.sch.id/api/v1/hari/' . (new DateTime('now', new DateTimeZone('Asia/Jakarta')))->format('Y-m-d') . '.json'), true);
```

**Jeda pembaruan:** setelah Terapkan, build dan deploy butuh beberapa menit, dan GitHub Pages menyimpan cache sekitar 10 menit.
Data baru paling lambat terlihat kira-kira 15 menit setelah Terapkan.

## Contoh: jadwal satu pekan dengan satu permintaan

Halaman `api/` (mis. https://jadwal.smknbansari.sch.id/api/; `api/demo.html` lama dialihkan ke sana) berisi **Mulai cepat**
tiga langkah (pilih, salin, tempel) dengan kode penuh di `public/api/contoh/` (`jadwal.html`, `jadwal.gs`, `jadwal.php`,
`jadwal.py`, `jadwal.sh`; pratinjau memakai `contoh-pekan.json` dan dua gambar `pratinjau-*.png`; bila bentuk `pekan-ini.json` bertambah, periksa semuanya). Bagian **API lanjutan (v1)** di bawahnya berisi coba
langsung, contoh kode, endpoint, struktur data, aturan dan privasi. Sumbernya `public/api/index.html`.

Langkahnya: hitung tanggal Senin pekan itu (zona WIB; Sabtu dan Minggu dianggap pekan berikutnya), lalu satu permintaan:

| Yang dicari | Alamat (di belakang akar API) |
| --- | --- |
| Semua kelas pekan ini | `pekan/2026-12-07.json` |
| Kelas X AT 1 pekan ini | `pekan/2026-12-07/kelas/x-at-1.json` |
| Guru NUR pekan ini | `pekan/2026-12-07/guru/nur.json` |
| Ruang RK.P1 pekan ini | `pekan/2026-12-07/ruang/rk-p1.json` |

**JavaScript (peramban atau Node 18+)**

```js
const AKAR = 'https://jadwal.smknbansari.sch.id/api/v1/';
const hariKerja = 5; // dari meta.json; cukup dibaca sekali
const hariIni = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const d = new Date(hariIni + 'T00:00:00Z');
const h = (d.getUTCDay() + 6) % 7; // 0 = Senin; Sabtu/Minggu → pekan berikutnya
d.setUTCDate(d.getUTCDate() + (h >= hariKerja ? 7 - h : -h));
const senin = d.toISOString().slice(0, 10);
const pekan = await (await fetch(`${AKAR}pekan/${senin}/guru/nur.json`)).json(); // atau pekan/${senin}.json
for (const hari of pekan.hari) for (const s of hari.sesi) console.log(hari.tanggal, s.mulai, s.selesai, s.kelas, s.mapel.kode);
```

**Python 3 (tanpa pustaka tambahan)**

```python
import json, urllib.request
from datetime import datetime, timedelta, timezone
AKAR = "https://jadwal.smknbansari.sch.id/api/v1/"
hari_kerja = 5
hari_ini = datetime.now(timezone(timedelta(hours=7))).date()
h = hari_ini.weekday()
senin = hari_ini + timedelta(days=(7 - h) if h >= hari_kerja else -h)
pekan = json.load(urllib.request.urlopen(f"{AKAR}pekan/{senin}.json"))  # semua kelas
for hari in pekan["hari"]:
    for s in hari["sesi"]:
        print(hari["tanggal"], s["kelas"], f"{s['mulai']}-{s['selesai']}", s["mapel"]["kode"], "+".join(g["kode"] for g in s["guru"]))
```

**curl**

```sh
curl -s https://jadwal.smknbansari.sch.id/api/v1/pekan/2026-12-07/kelas/x-at-1.json
```

Hasil nyata pekan 7 sampai 11 Desember 2026 (data terbit `f93c0ccb139b`): `pekan/2026-12-07.json` berisi 417 sesi, 1.200 JP,
122 KB mentah (±8 KB terkompresi). `pekan/2026-12-07/guru/nur.json` berisi 6 sesi, 24 JP, 2,5 KB.

## Aturan versi

- `v1` hanya menerima perubahan yang menambah: field atau berkas baru (`versiApi` naik, mis. `1.0` → `1.1`).
  Konsumen wajib mengabaikan field yang tidak dikenalnya.
- Menghapus, mengganti nama, atau mengubah arti field hanya lewat `/api/v2/`. `v1` tetap diterbitkan paling tidak satu
  semester setelah `v2` muncul.
- Kenali entitas dengan `kode` (stabil, tampil di poster). API tidak memuat id internal aplikasi.

## Privasi

Hanya kode dan nama guru (dengan gelar, sama seperti halaman publik). Tidak ada NIP, tanggal lahir, aturan dan akses ruang,
catatan admin kegiatan, tugas mengawas, maupun id internal. `periksaPrivasi()` dijalankan pada setiap berkas; build gagal
bila ada yang lolos.

## Riwayat

| Versi | Perubahan |
| --- | --- |
| 1.3 | Status kegiatan per kelas: pada satu hari sebagian kelas bisa `diSekolah`, sebagian `tidakAktif`, sebagian belajar biasa; `alasan` kelas `tidakAktif` bisa berbeda per kelas. Bentuk berkas tidak berubah |
| 1.2 | Status `diSekolah` (kegiatan di sekolah tanpa pelajaran) di berkas kelas/guru/ruang, `ruang` (kelas) dan `kelas` (ruang) pada hari itu, `kelasDiSekolah[]` di `hari/`. Sebelumnya kelas pada hari itu berstatus `tidakAktif` |
| 1.1 | Berkas per pekan `pekan/{senin}.json` dan `pekan/{senin}/{kelas\|guru\|ruang}/{slug}.json`; `meta.pekan` |
| 1.0 | Rilis pertama |
