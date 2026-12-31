// Isi Panduan dan Tanya-Jawab aplikasi. Teks ini data biasa (bukan HTML): format ringan dibaca oleh `teks.ts`.
//   - paragraf dipisah baris kosong
//   - baris berawalan "- " = butir, "1. " = langkah bernomor
//   - **tebal**, dan [[Menu › Sub]] = penunjuk letak menu
//   - ![keterangan](berkas) sebaris sendiri = gambar dari public/panduan/; baris berurutan berjajar. Perbarui gambar bila tampilan berubah.
// Isi ditulis dari perilaku aplikasi yang sebenarnya; bila fitur berubah, ubah juga teks di sini (dijaga tes panduan).

export type Pembaca = 'umum' | 'admin';

export interface BabPanduan {
  id: string;
  judul: string;
  /** satu kalimat: untuk apa bab ini */
  ringkas: string;
  pembaca: Pembaca;
  isi: string;
}

export interface Tanya {
  t: string;
  j: string;
}

export interface KategoriTanya {
  id: string;
  judul: string;
  pembaca: Pembaca;
  butir: Tanya[];
}

// ---------------------------------------------------------------------------------------------------------------- Panduan

export const BAB: BabPanduan[] = [
  {
    id: 'peran',
    judul: 'Pilih peran Anda',
    ringkas: 'Cukup sekali; jadwal Anda langsung tampil.',
    pembaca: 'umum',
    isi: `![Jendela saat pertama dibuka](pg-peran.jpg)

1. **Siswa**: jurusan, tingkat, lalu kelas.
2. **Guru**: ketik nama atau kode Anda.
3. **Lainnya**: semua kelas, semua guru, semua ruang, satu ruang, atau kalender.`,
  },
  {
    id: 'tombol',
    judul: 'Kenali tombolnya',
    ringkas: 'Di HP ada di bawah layar; pekan dan bintang di atas.',
    pembaca: 'umum',
    isi: `![Bagian atas dan bilah bawah di HP](pg-menu.jpg)

1. **Ikon kalender** di atas: lihat pekan lain. Tombol kuning **Kembali ke pekan ini** muncul selama Anda di pekan lain.
2. **Bintang**: ganti tampilan awal.
3. **Semua**: tabel semua kelas.
4. **Jadwal**: pilih **Kelas**, **Guru**, atau **Ruang**.
5. **Tombol kuning di tengah**: cari atau tanya jadwal, lalu Panduan dan menu lainnya.
6. **Kalender** akademik.
7. **Bagikan**: cetak, bagikan, atau unduh jadwal (PDF).
- Di komputer atau layar lebar, pilihan yang sama ada di bagian atas: tab Semua, Kelas, Guru, Ruang, Kalender, lalu ikon cari, panduan, dan printer.`,
  },
  {
    id: 'kelas',
    judul: 'Jadwal satu kelas',
    ringkas: 'Jadwal, lalu Kelas, lalu pilih.',
    pembaca: 'umum',
    isi: `![Pilihan di tab Kelas](pg-kelas.jpg)
![Tabel sepekan satu kelas](pg-tabel.jpg)

- Di HP: tekan **Jadwal** di bilah bawah, lalu **Kelas** (begitu juga Guru dan Ruang).

1. Sentuh **nama kelas** untuk ganti; panah ‹ › ke kelas sebelah.
2. **Per hari** atau **Per pekan**.
3. Pilih hari, atau **Semua hari**.
- Di bawah tabel: wali kelas dan guru wali.

![Tombol bagikan di bawah tabel](pg-bagikan.jpg)

1. **Bagikan jadwal**: mengirim tautan kelas itu (mis. ke grup WhatsApp). Penerima melihat pekan yang sedang berjalan.`,
  },
  {
    id: 'bintang',
    judul: 'Jadwal Anda di depan',
    ringkas: 'Bintangi satu halaman.',
    pembaca: 'umum',
    isi: `![Halaman kelas yang dibintangi](pg-bintang.jpg)

1. Tekan **bintang**, lalu **Pilih halaman ini**. Halaman itu langsung terbuka setiap kali aplikasi dibuka.
2. Di halaman satu kelas atau satu guru yang dibintangi muncul **Sekarang** dan **Berikutnya** menurut jam HP Anda.
- Tekan bintang yang menyala untuk menghapusnya; aplikasi meminta konfirmasi dulu.`,
  },
  {
    id: 'rincian',
    judul: 'Sentuh kotak untuk rincian',
    ringkas: 'Jam, mapel, guru, dan ruang.',
    pembaca: 'umum',
    isi: `![Rincian satu kotak jadwal](pg-rincian.jpg)

- Muncul **jam mulai dan selesai**, nama **mapel**, **guru**, dan **ruang**.
- Tutup dengan tombol ✕.`,
  },
  {
    id: 'pilih',
    judul: 'Jadwal guru atau ruang',
    ringkas: 'Tab Guru atau Ruang.',
    pembaca: 'umum',
    isi: `![Jendela pilih guru](pg-guru.jpg)

1. Ketik **nama atau kode**, atau saring dengan huruf awal.
2. Sentuh namanya. Jadwalnya langsung tampil.
- Kartu **Semua guru** / **Semua ruang** menampilkan semuanya sekaligus.`,
  },
  {
    id: 'semua',
    judul: 'Semua kelas sekaligus',
    ringkas: 'Tab Semua.',
    pembaca: 'umum',
    isi: `![Tabel semua kelas sepekan](pg-semua.jpg)

1. **Warna di nama kelas** menandai jurusan atau tingkat, berupa garis warna, warna penuh, atau gradasi (diatur sekolah). Warna yang sama ikut di daftar pilihan kelas, wali kelas, dan PDF rekap.
- Isi kotak dari atas: **mapel, guru, ruang**.
- **Geser** ke samping untuk hari lain.
- Hari libur tetap menampilkan jadwal dengan tanda kecil **libur**. PDF cetak atau bagikan memuat jadwal utuh tanpa tanggal.
- Bila sepekan penuh libur, kartunya menampilkan rentang libur menurut Kalender beserta peristiwa di dalamnya.
- Di bawah tabel berurutan: arti kode (mis. PKL, P1), tombol **Mapel**, **Guru**, dan wali kelas, lalu denah dan daftar **Ruang**.`,
  },
  {
    id: 'kalender',
    judul: 'Libur dan kegiatan',
    ringkas: 'Tab Kalender.',
    pembaca: 'umum',
    isi: `![Tab Kalender](pg-kalender.jpg)

- **Titik warna** = ada kegiatan; merah = libur.
- **Sentuh tanggal** untuk rinciannya.

![Jendela bagikan kalender](pg-kaldik.jpg)

- Tombol **Bagikan** (di HP: **Bagikan kalender** di kanan Per bulan / Setahun; di komputer: di samping bintang) membuka jendela ini. Pilih **Aplikasi** (PDF satu lembar, A4 atau F4) atau **Asli** bila sekolah mengunggahnya, lalu **Lihat pratinjau**. **Bagikan** dan **Unduh** ada di pratinjau.

![Kartu pada pekan libur](pg-libur.jpg)

- Sepekan penuh tanpa jadwal tampil sebagai **kartu**: rentang libur dan peristiwanya.
- Untuk jadwal pekan lain, pakai **kalender kecil** di bagian atas jadwal.`,
  },
  {
    id: 'tanya',
    judul: 'Tanya langsung',
    ringkas: 'Tombol tengah, tulis pertanyaan.',
    pembaca: 'umum',
    isi: `![Tanya jadwal](pg-tanya.jpg)

- Di HP: tekan **tombol kuning di tengah** bilah bawah, sentuh kotak cari lalu ketik, atau sentuh contoh pertanyaan. Di komputer: ikon kaca pembesar.

- Contoh: **Jadwal XI TE 2 besok**.
- Contoh: **Guru yang kosong jam ke-3**.
- Contoh: **Kapan UKK?**
- Contoh: **Siapa wali kelas XI TE 2?**
- Jawaban jadwal tampil sebagai kartu per hari. Tanggal tanpa tahun dibaca sebagai yang terdekat.
- Bila pekan ini tidak ada jadwal, jawaban menampilkan pekan berjadwal berikutnya.`,
  },
  {
    id: 'denah',
    judul: 'Cari letak ruang',
    ringkas: 'Denah sekolah ada di bawah jadwal.',
    pembaca: 'umum',
    isi: `![Denah sekolah](pg-denah.jpg)

- **Sentuh denah** atau **Perbesar**, lalu cubit untuk memperbesar.
- Di tab Kelas, Guru, Ruang: buka **Denah dan ruang per gedung**.`,
  },
  {
    id: 'jam-masuk',
    judul: 'Jam masuk dan istirahat',
    ringkas: 'Poster skema jam di atas jadwal.',
    pembaca: 'umum',
    isi: `![Skema jam pekan ini](pg-skema.jpg)

- Sentuh **Perbesar** untuk membaca jam ke- dan waktunya.
- **P1** = pembiasaan pagi.`,
  },
  {
    id: 'cetak',
    judul: 'Cetak dan bagikan jadwal',
    ringkas: 'Tombol Bagikan, pratinjau, lalu Bagikan atau Unduh.',
    pembaca: 'umum',
    isi: `![Jendela Cetak](pg-cetak.jpg)

- Buka lewat **Bagikan** di bilah bawah (HP) atau ikon printer (komputer).

- Pilih **Semua, Kelas, Guru,** atau **Ruang**, lalu tampilan, kertas, dan skema.
- Tekan **Buat pratinjau PDF**. Tidak ada yang langsung terunduh.

![Pratinjau PDF](pg-pratinjau.jpg)

1. **Sentuh halaman** untuk memperbesar dan memeriksa.
2. **Bagikan**: kirim berkas PDF lewat WhatsApp dan aplikasi lain.
3. **Unduh**: simpan PDF di perangkat, lalu cetak dari sana.
- Bila perangkat tidak bisa membagikan berkas, hanya **Unduh** yang tampil.

PDF tidak memuat tanggal pekan. Pilihan **Skema**: **Reguler** = jadwal semester dengan skema mingguan reguler, tanpa libur dan kegiatan (bila semester yang dilihat sudah lewat, dipakai yang berjalan atau berikutnya); **Ikut pekan** = mengikuti pengaturan pekan yang sedang dilihat (kegiatan dan skema khusus). Bila pekan yang dibuka memakai skema khusus, **Ikut pekan** otomatis terpilih; selain itu **Reguler**. Halaman skema jam di PDF menyebut **Skema reguler** atau nama kegiatannya, dan halaman tabel memuat nama periode serta masa berlakunya di kanan atas.

Bila memilih Ikut pekan dan pekan itu tidak punya jadwal, jendela Cetak memberi tahu dan menawarkan ganti ke pekan berjadwal terdekat.`,
  },
  {
    id: 'pasang',
    judul: 'Pasang di HP',
    ringkas: 'Jadi ikon di layar utama, seperti aplikasi.',
    pembaca: 'umum',
    isi: `![Tombol Pasang](pg-pasang.jpg)

- **Android**: ketuk **tombol tengah**, lalu **Pasang** (di komputer: tombol **Pasang** di atas).
- **iPhone/iPad**: buka di Safari, **Bagikan**, lalu **Tambahkan ke Layar Utama**.
- Jadwal yang pernah dibuka tetap tampil **tanpa sinyal**.`,
  },
  {
    id: 'feedback',
    judul: 'Kirim Feedback (Umpan Balik)',
    ringkas: 'Form singkat, boleh dengan screenshot.',
    pembaca: 'umum',
    isi: `![Form Feedback](pg-feedback.jpg)

- Tombol **Feedback** ada di bagian atas halaman Panduan ini.
- Dari jadwal: di **HP** ketuk **tombol tengah**, lalu **Feedback**; di **komputer** tautan **Feedback** di bagian bawah halaman.
- Pilih **Kritik & Saran**, **Komentar**, atau **Laporkan Masalah**, tulis pesan, lalu **Kirim**.
- Screenshot (paling banyak 2) dan nama boleh dikosongkan.
- Paling banyak 5 kiriman sehari dari satu perangkat.
- Bila tombolnya tidak ada, fitur ini belum diaktifkan sekolah.`,
  },
  {
    id: 'mengenal',
    judul: 'Mengenal aplikasi',
    ringkas: 'Dua halaman (publik dan admin), alur data, dan istilah yang dipakai di mana-mana.',
    pembaca: 'admin',
    isi: `![Alur dari draf admin sampai halaman publik](alur.svg)

Aplikasi ini punya dua halaman:

- **Halaman publik** (alamat utama): untuk siswa, guru, dan siapa pun. Hanya menampilkan jadwal yang sudah **diterapkan** admin. Tidak perlu masuk.
- **Halaman admin** (alamat yang sama ditambah \`#/admin\`): tempat menyusun dan mengubah jadwal. Halaman ini terbuka tanpa kata sandi, tetapi tindakan yang menulis ke GitHub (Terapkan, Sinkron, sinkron riwayat Asisten AI) dikunci dengan **token GitHub + PIN**. Asisten AI sendiri cukup dengan kunci API Gemini pribadi, tanpa PIN.

Alur kerjanya:

1. Admin mengubah **draf** di peramban perangkatnya sendiri (tersimpan otomatis).
2. Admin memeriksa bentrok di **Conflict Inspector**.
3. Admin menekan **Terapkan**: versi publik dibuat, disaring dari data pribadi, lalu disimpan ke repo GitHub.
4. Sekitar 1 sampai 2 menit kemudian halaman publik menampilkan versi baru.

Selama admin mengotak-atik draf, pengunjung tetap melihat versi terakhir yang diterapkan.

Istilah penting:

- **Semester (periode induk)**: jadwal reguler satu semester.
- **Kegiatan**: periode di dalam semester (TKA, ASAS, UKK, PKL, Remedial, dst.) yang bisa punya jadwal, skema jam, ruang, dan aturan sendiri. Selesai kegiatan, jadwal kembali ke induk.
- **Agenda**: catatan kalender (rapat, upacara, libur) yang tidak mengubah jadwal, kecuali agenda berjenis libur untuk semua kelas.
- **Beban**: guru + mapel + kelas + jumlah JP per pekan.
- **Template skema jam**: susunan jam satu hari (mis. skema 11, 10, 9).
- **Skema mingguan**: skema jam yang dipakai tiap hari dalam sepekan (mis. 11·10·10·11·9).
- **JP**: jam pelajaran.`,
  },
  {
    id: 'mulai-admin',
    judul: 'Memulai sebagai admin',
    ringkas: 'Membuka admin, menyiapkan brankas PIN, dan memastikan draf Anda sama dengan GitHub.',
    pembaca: 'admin',
    isi: `![Kepala halaman admin dan bilah tab](admin-kepala.jpg)

1. Buka alamat aplikasi lalu tambahkan \`#/admin\` (atau tekan **Admin** di kaki halaman publik; di HP ada di menu tombol tengah bilah bawah).
2. Bila muncul spanduk **Belum ada draf**, pilih **Muat dari GitHub** agar Anda bekerja dari data admin terakhir. **Pakai data bawaan** hanya untuk mulai dari data awal aplikasi.
3. Siapkan **brankas PIN** di [[Terapkan]] (bagian Akses ke repo): masukkan token GitHub dan buat PIN (minimal 6 karakter). PIN hanya untuk token. Kunci Gemini untuk Asisten AI dimasukkan terpisah di jendela Asisten dan tidak memerlukan PIN.
4. Sebelum mulai bekerja di perangkat lain, tekan **⇅ Sinkron** agar draf di perangkat itu sama dengan GitHub.

Draf tersimpan otomatis di peramban ini (IndexedDB) setiap kali ada perubahan. Draf **tidak** otomatis pindah ke perangkat atau peramban lain: gunakan Sinkron atau tombol Ekspor/Impor (pilih JSON).

Kepala halaman admin berisi:

- **Lampu bentrok** di samping judul: titik hijau = 0 bentrok; titik merah berkedip + angka = ada bentrok. Klik untuk membuka Conflict Inspector.
- Tombol ikon: **mata** = Halaman publik, **panah melengkung kiri** = Urungkan (Ctrl+Z), **panah melengkung kanan** = Ulangi (Ctrl+Y). Arahkan tetikus ke tombol untuk melihat namanya.
- **Sinkron** dengan penanda keadaan: **LOKAL** (titik abu-abu, tanpa token GitHub: draf hanya di peramban ini), **TERKUNCI** (titik kuning, token tersimpan tetapi PIN belum dimasukkan), **TERSAMBUNG** (titik hijau, token terbuka, bisa mengirim ke GitHub). Klik tetap membuka jendela Sinkron seperti biasa dalam ketiga keadaan; mengambil data dari GitHub tidak memerlukan token.
- **Impor** (ikon berkas dengan panah masuk; pilih **JSON** untuk cadangan/berkas admin, atau **Excel** untuk Pembagian Tugas) dan **Ekspor** (ikon bagikan; pilih **Excel** untuk jadwal pekan acuan, atau **JSON** untuk cadangan lengkap).
- **Di HP** bilah tab pindah ke bawah layar (pola aplikasi HP): Berlangsung, Periode, Susun, Terapkan, dan **Lainnya** yang membuka lembar berisi Conflict Inspector, Skema & Kalender, Master Data, Feedback, dan Panduan (Help). Di PC bilah tab tetap di atas.
- Bilah tab memakai ikon, urutannya mengikuti alur kerja: Jadwal Berlangsung, Periode & Jadwal, Susun Otomatis, Conflict Inspector, Terapkan, Skema & Kalender, Master Data, Feedback, lalu Panduan; **Panduan** cukup ikon tanda tanya di ujung kanan. Halaman Impor Excel dibuka dari tombol Impor › Excel.

Di HP, label tombol disembunyikan dan hanya ikon yang tampil. Urungkan menyimpan sampai 100 langkah terakhir pada sesi ini.`,
  },
  {
    id: 'semester-baru',
    judul: 'Menyiapkan semester baru',
    ringkas: 'Urutan kerja dari data guru sampai jadwal reguler yang siap diterapkan.',
    pembaca: 'admin',
    isi: `![Periode & Jadwal, tab Info semester](admin-info.jpg)
![Tab Beban: JP tiap mapel per kelas](admin-beban.jpg)

Urutan yang disarankan:

1. **Simpan dulu** keadaan sekarang: [[Master Data › Data]] › Simpan draf ini sebagai dataset, atau Ekspor JSON.
2. **Semester**: di [[Periode & Jadwal]] tambahkan atau ubah semester (nama, tanggal mulai-selesai, skema mingguan, kelas yang tidak aktif sepanjang semester, mis. XII PKL).
3. **Master Data**: periksa Guru, Mapel & elemen, Rombel, dan Ruang. Atau impor dari Excel PEMBAGIAN TUGAS lewat tombol [[Impor › Excel]] di kepala admin.
4. **Beban**: periksa JP per kelas di [[Periode & Jadwal › Beban]] atau matriks [[Master Data › Penugasan guru]]. Bila semester baru belum punya beban, tombol **Salin bebannya** menyalin beban semester lain.
5. **Skema jam**: pastikan template skema jam dan skema mingguan di [[Skema & Kalender]].
6. **Akses ruang**: atur ruang Utama kelas, ruang yang boleh/tidak boleh per angkatan, jurusan, mapel, atau guru di [[Master Data › Akses ruang]].
7. **Kalender**: masukkan kegiatan dan agenda di [[Skema & Kalender › Kalender akademik & periode]].
8. **Susun**: [[Susun Otomatis]] dengan cara "Susun dari nol", lalu rapikan manual di [[Periode & Jadwal › Grid jadwal]].
9. **Periksa** [[Conflict Inspector]] sampai tidak ada bentrok (atau bentrok yang tersisa sudah diterima dengan catatan).
10. **Sinkron** lalu **Terapkan**.

Cara cepat: [[Master Data › Data]] › **Buat semester baru dari draf ini** menyalin master, beban, aturan, skema, dan skema mingguan, lalu mengosongkan jadwal dan kalender.`,
  },
  {
    id: 'kegiatan',
    judul: 'Mengatur kegiatan (TKA, ASAS, UKK, PKL, Remedial, dll.)',
    ringkas: 'Kegiatan punya jadwal, skema jam, ruang, dan aturan sendiri tanpa mengubah induk.',
    pembaca: 'admin',
    isi: `![Daftar kegiatan di bawah semester induk](admin-periode.jpg)
![Skema & Kalender: kalender akademik](admin-kalender.jpg)
![Kartu Kalender pendidikan](admin-kaldik.jpg)

**Kalender pendidikan (kaldik)**: di [[Skema & Kalender › Kalender akademik & periode]] ada kartu untuk mengunggah kaldik asli (PDF, JPG, PNG; maksimal 8 MB; perlu token GitHub) dan mengisi hari/minggu efektif (HEB/MEB) per bulan per tingkat. Sensor NIP dan tanda tangan sebelum mengunggah karena repo publik. **Versi aplikasi** dibuat otomatis dari daftar kegiatan; hari efektif hanya tampil bila diisi. Publik berubah setelah Terapkan. Lewat Asisten: lampirkan berkas lalu minta memasangnya sebagai kaldik asli, atau minta mengisi hari efektif.

Membuat kegiatan:

1. Buka [[Skema & Kalender › Kalender akademik & periode]] lalu tambah kegiatan, atau dari [[Periode & Jadwal]] pada pohon semester.
2. Isi nama, jenis, tanggal mulai-selesai, hari berlaku (kosong = setiap hari kerja), skema mingguan, keterangan untuk publik, dan catatan khusus admin.
3. Matikan centang **agenda** bila kegiatan ini mengubah jadwal. Agenda hanya catatan kalender.

Lalu atur di [[Periode & Jadwal]] dengan kegiatan itu dipilih di pohon:

- **Info**: data kegiatan, aturan khusus kegiatan (mis. guru tidak tersedia), aturan Master yang diabaikan selama kegiatan ini, dan tugas mengawas (centang "Kegiatan ini memakai pengawas").
- **Info (semua periode)** juga memuat kartu **Pengampu**: tabel siapa mengampu mapel apa di kelas mana beserta JP, dengan tampilan Per mapel dan Per guru, pencarian, dan saringan angkatan.
- **Kelas**: tiap kelas punya satu dari empat status: **Jadwal reguler** (ikut induk), **Jadwal sendiri** (jadwal khusus kegiatan), **Kegiatan** (di sekolah mengikuti kegiatan tanpa pelajaran, mis. classmeet atau penerimaan rapor), atau **Tidak di sekolah** (PKL, PJJ, ujian di tempat lain). Satu kegiatan boleh mencampur keempatnya, mis. kelas XI yang PKL = Tidak di sekolah alasan PKL, kelas XI lain = Tidak di sekolah alasan PJJ, kelas X = Jadwal reguler.
- **Alasan per kelas**: kelas Tidak di sekolah memakai pilihan **Bawaan tingkat** (isian "Alasan bawaan kelas X/XI/XII" di bawah tabel) atau alasan sendiri dari daftar, atau **+ Alasan lain…** untuk kode dan nama baru. Alasan tampil di halaman publik dan API.
- **Status Kegiatan**: kelas tampil satu bar "Nama kegiatan · ruang" dengan ruang = **Ruang utama** kelas itu selama kegiatan (bisa dipilih langsung di baris kelas; "tanpa ruang" = hanya nama kegiatan). Di halaman publik tab **Ruang** menunjukkan kelas yang menempati tiap ruang, tab **Guru** menulis "tanpa jam pelajaran" bila guru tidak punya pelajaran hari itu. Statusnya berbeda dari Tidak di sekolah (warna hijau toska, tidak masuk keterangan alasan, dan di API berstatus diSekolah).
- **Ruang**: peta kelas × ruang khusus kegiatan, mapel × ruang, ruang yang tidak dipakai pelajaran (mis. ruang ujian), dan panel "Aturan ruang yang berlaku" di Pemeriksaan. Untuk kegiatan yang berulang (ujian, PKL), pasang profil ruang tersimpan lewat **Pakai profil…** atau **Salin dari…** kegiatan sebelumnya.
- **Beban**: JP khusus kegiatan (mis. pemadatan TKA). Beban yang diubah di sini hanya berlaku untuk kegiatan ini.
- **Grid**: jadwal kegiatan. Bila kegiatan hanya berlaku pada sebagian hari (mis. hanya Kamis), hari lain dalam pekan itu tetap menampilkan jadwal yang benar-benar berlaku (reguler atau kegiatan lain), redup dan bertanda 🔒. Hari itu tidak bisa diubah dari sini; klik label 🔒 untuk membuka kegiatan/semester yang mengaturnya.

Hal yang perlu diingat:

- Mengubah jadwal kelas berstatus Jadwal reguler dari dalam kegiatan otomatis menyalin jadwal induk kelas itu ke kegiatan (menjadi Jadwal sendiri). Induk tidak berubah.
- Susun Otomatis pada kegiatan hanya menyusun kelas berstatus Jadwal sendiri. Bila belum ada, muncul peringatan kuning.
- Selesai tanggal kegiatan, jadwal kembali ke induk dengan sendirinya.

**Menyalin kegiatan ke tanggal lain** (mis. penerimaan rapor Kamis disalin ke Jumat): di tab **Info** kegiatan tekan **Salin ke tanggal lain…**, isi nama salinan dan tanggal mulai (tanggal selesai ikut bergeser, lama kegiatan tetap; bisa diubah), lalu **Salin**. Yang ikut tersalin: kelas yang ikut, status tiap kelas (jadwal sendiri, Kegiatan, tidak di sekolah beserta alasannya), jadwal dan beban khusus, isi kantong sementara, skema mingguan, pengaturan ruang (akses, kunci ruang, ruang tetap), aturan khusus, dan tugas mengawas. Bila nama hari berubah (Kamis → Jumat), hari berlaku, slot jadwal khusus, kunci ruang per hari, dan aturan "guru tidak tersedia" ikut pindah ke hari baru; yang jatuh di luar hari kerja tidak disalin dan dilaporkan. Kegiatan asal tidak berubah, dan salinan langsung terbuka untuk diubah. Bisa diurungkan dengan Urungkan. Asisten AI juga bisa melakukannya: "salin rapor Kamis ke Jumat 18 Desember".`,
  },
  {
    id: 'skema',
    judul: 'Skema jam dan skema mingguan',
    ringkas: 'Mengatur jam masuk, durasi, istirahat, pembiasaan, dan skema tiap hari.',
    pembaca: 'admin',
    isi: `![Daftar template skema jam](admin-skema.jpg)

Semua ada di [[Skema & Kalender]]:

- **Template skema jam**: satu baris = satu skema (mis. 11, 10, 9, 8). Klik untuk membuka: jam mulai, warna, dan daftar baris. Tiap baris bertipe **non-KBM** (pembiasaan, upacara), **pelajaran**, atau **istirahat**, dengan durasi dalam menit.
- **Skema mingguan**: skema jam untuk tiap hari kerja (mis. Senin 11, Selasa 10, ..., Jumat 9). Satu ditandai **Default** dan dipakai semester; yang lain dipasang pada kegiatan lewat Ubah info › Skema mingguan.

Penomoran jam:

- Di admin, jam pelajaran dihitung dari pelajaran pertama (non-KBM = jam ke-0, tidak dihitung JP).
- Di halaman publik dan cetak, nomor mengikuti poster: pada skema berpembiasaan, pembiasaan = jam 1 (P1) dan pelajaran pertama = jam 2.

Jumlah hari kerja (5 atau 6) dipilih lewat "Hari kerja per pekan" di sub-tab Skema mingguan. Kapasitas JP pekan = jumlah jam pelajaran semua hari; selisih dengan beban kelas tampil sebagai lencana.`,
  },
  {
    id: 'akses-ruang',
    judul: 'Mengatur ruang: Akses ruang',
    ringkas: 'Satu tempat untuk semua aturan ruang: kelas, angkatan, jurusan, mapel, dan guru.',
    pembaca: 'admin',
    isi: `![Master Data, tab Akses ruang](admin-akses-ruang.jpg)

Semua aturan ruang dibuat di **Akses ruang**. Tempatnya berlapis:

- [[Master Data › Akses ruang]]: berlaku sepanjang tahun.
- [[Periode & Jadwal › Ruang]] pada semester: menimpa Master untuk semester itu.
- [[Periode & Jadwal › Ruang]] pada kegiatan: menimpa semester untuk kegiatan itu saja.

Kepala halaman selalu menyebut lapisan yang sedang diubah, induk yang diikuti, dan berapa **pengaturan khusus** ada di lapisan ini.

**Peta kelas × ruang** (sub-tab [[Periode & Jadwal › Ruang › Kelas × ruang]]): baris = kelas, kolom = ruang dikelompokkan per kategori. Tiap sel menunjukkan status yang berlaku:

- **U Utama**: ruang induk kelas; kelas diusahakan di ruang itu sepanjang hari. Satu kelas hanya satu Utama, dipilih di kolom **Ruang utama**. Mengganti Ruang utama (juga di kegiatan yang mewarisi Utama dari semester) mengembalikan ruang Utama lama ke keadaannya semula, biasanya kosong (tidak diatur), tanpa meninggalkan centang.
- **✓ Boleh**: boleh dipakai, termasuk di luar jenis ruang mapelnya.
- **C Cadangan**: hanya bila ruang lain penuh.
- **× Tidak**: tidak boleh dipakai.
- Sel abu-abu kosong: tidak diatur, ruang dipilih menurut jenis ruang mapel.
- Sel berbingkai kuning: diatur di lapisan ini (bukan warisan induk). Sel merah: ruang Utama berebut.

Cara mengubah:

1. Pilih **kuas** (Utama, Boleh, Cadangan, Tidak, atau Ikut induk untuk menghapus pengaturan sel di lapisan ini).
2. Klik atau seret di atas sel. Klik nama kelas = satu baris, kode ruang = satu kolom.
3. Baris abu-abu **Semua kelas** (atau **Angkatan X** bila saringan angkatan dipilih) dan **Jurusan …** adalah baris kelompok: satu klik menyimpan SATU aturan untuk seluruh kelompok itu (mis. "jurusan TE tidak memakai lab AT"), kelas baru otomatis ikut. Sel kelas di kelompok itu pada ruang yang sama di lapisan ini dihapus agar aturan kelompok benar-benar berlaku; sesudahnya sel kelas tertentu tetap bisa dicat untuk pengecualian. Utama tidak tersedia di baris kelompok (satu ruang Utama hanya untuk satu kelas).
4. Kuas **Lihat** (bawaan): klik sel: jendela detail (pop-up) menunjukkan dari mana status itu berasal dan tombol untuk mengubahnya. Tutup dengan Esc, Tutup, atau klik di luar jendela.

Saringan angkatan (Semua/X/XI/XII) memperkecil tabel. Kelas yang tidak di sekolah pada kegiatan disembunyikan.

**Mapel × ruang** ([[Periode & Jadwal › Ruang › Mapel × ruang]]): satu baris per mapel, satu kolom per ruang, dengan kuas seperti peta kelas.

- Pilih lingkup di **Berlaku untuk**: angkatan dan jurusan berupa tombol yang bisa dipilih **beberapa sekaligus** (mis. XI + jurusan TE dan DKV), atau **satu kelas**, dan/atau **guru tertentu** (Semua = tidak dibatasi). Yang diubah hanya aturan pada lingkup itu. Bila satu kelas dipilih, sel menampilkan hasil akhir untuk kelas itu (semua aturan yang mengenainya).
- Angka di sel = **ruang prioritas** mapel itu, dicoba berurutan (urutan klik atau seret = urutan prioritas). **C** = **cadangan** (mapel itu memakai ruang ini hanya bila ruang pilihan utamanya penuh). × = **tidak boleh**.
- Klik sel atau nama mapel (kuas Lihat) membuka jendela detail: tambah/ubah status ruang itu, geser urutan prioritas (↑ ↓ Buang), centang **Hanya ruang prioritas ini** (ruang lain tidak boleh), **Lepas prioritas induk di sini**, atau **Mapel ini ikut induk**.
- Tidak ada aturan yang tersembunyi: aturan berlingkup lain (kelas tertentu, guru tertentu, beberapa kelas/jurusan sekaligus) tampil sebagai sel **berbingkai kuning putus-putus**. Klik sel itu: jendela detail mendaftar aturannya dengan tombol **Buka lingkup ini** (pindah ke lingkup itu, termasuk lingkup beberapa angkatan/jurusan, untuk menyunting).
- **Jendela sel** (klik sel dengan kuas Lihat) mendaftar SEMUA aturan mapel itu untuk ruang itu, satu kartu per lingkup (lingkup yang dipilih selalu di atas; lalu mis. "angkatan X jurusan AT, DKV, TE", "kelas X DKV 4", "guru …"). Tiap kartu menyebut statusnya di lapisan yang dibuka dan di Master/induk, dengan tombol langsung 1 Prioritas, ★ Hanya ini, C Cadangan, × Tidak, Hapus/Ikut induk untuk lingkup itu. Bila prioritasnya lebih dari satu ruang, klik kode ruang di baris "Urutan prioritas" untuk menaikkannya.
- **+ Tambah lingkup** di jendela sel: pilih angkatan dan/atau jurusan (bisa beberapa), atau satu kelas, dan opsional guru, lalu klik status. Aturan untuk lingkup itu langsung tersimpan tanpa harus mengganti "Berlaku untuk" atau lewat asisten AI.
- **Hasil akhir per kelas** di bawah jendela sel: status yang benar-benar berlaku untuk tiap kelas yang punya mapel itu, dan lingkup mana yang menang (yang lebih khusus menang: kelas/guru atas jurusan/angkatan, jurusan/angkatan atas semua kelas).

**Guru × ruang** ([[Periode & Jadwal › Ruang › Guru × ruang]]): satu baris per guru, satu kolom per ruang.

- ✓ = guru boleh di ruang itu (ruang itu otomatis tersedia bagi kelas yang diajarnya), **C** = cadangan (beban guru itu memakai ruang ini hanya bila ruang pilihan utamanya penuh), × = beban guru tidak boleh di ruang itu, ★ = **hanya** (guru itu hanya boleh di ruang berbintang, ruang lain tertutup). Kosong = tidak membatasi guru. Tanda ~ = berbeda antarkelas karena ada aturan khusus kelas.
- Kuas **★ Hanya**: mis. "Pak Adin hanya di B3" = kuas Hanya lalu klik B3. Klik nama guru dengan kuas Hanya = menyalakan/melepas tanda hanya tanpa mengubah ruang.
- **Berlaku untuk** (angkatan, jurusan, atau satu kelas) membuat aturan guru khusus lingkup itu, mis. "Pak Adin tidak boleh di lab AT untuk kelas XII TE 1".
- Cari guru dengan kotak pencarian (tekan Enter), atau centang "hanya guru yang punya aturan".
- Peringatan "Perlu diperiksa" muncul di bawah tabel bila aturan guru bertentangan dengan aturan kelas.
- **Jendela sel** mendaftar semua aturan guru itu untuk ruang itu, satu kartu per lingkup (semua kelas, angkatan, jurusan, kelas tertentu), masing-masing dengan tombol ✓ Boleh, ★ Hanya ini, C Cadangan, × Tidak, Hapus/Ikut induk, dan tautan "Lepas tanda ★ hanya". **+ Tambah lingkup** membuat aturan guru untuk lingkup lain langsung dari jendela itu. Semua aturan guru tampil sebagai sel.

**Ruang dipakai** (hanya semester/kegiatan): centang = ruang dipakai pelajaran; hapus centang ruang yang tidak boleh dipakai pelajaran (mis. ruang ujian), sepanjang hari atau pada jam tertentu.

**Membaca matriks yang kecil**: judul kolom (jenis dan kode ruang) menempel di atas saat matriks digulir. Sel yang disorot atau disentuh menyalakan seluruh baris dan kolomnya serta nama baris dan kode ruang di tepi; penunjuk tetap menyala sampai Anda memilih sel lain, jadi di ponsel terlihat jelas sel mana yang aktif.

**Pemeriksaan** (dulu Lanjutan): bukan tempat mengatur, semua pengaturan dibuat di matriks. Isinya hanya aturan yang belum punya tempat di matriks (dengan tombol Ubah dan tombol **Rapikan aturan kelompok**), pemeriksa satu kelas dan satu ruang, inventaris ruang, dan panel **Aturan ruang yang berlaku** yang menguraikan semua pembatas tiap mapel per kelas. Aturan yang lebih khusus menang: kelas tertentu > angkatan + jurusan > angkatan saja atau jurusan saja > semua kelas.

**Membangun ulang untuk kegiatan baru** (kepala halaman):

- **Simpan sebagai profil**: menyimpan seluruh pengaturan ruang lapisan ini (peta, mapel, guru, ruang tidak dipakai, sakelar) dengan nama, mis. "Ujian" atau "PKL XII".
- **Pakai profil…**: memasang profil tersimpan ke semester/kegiatan yang sedang dibuka (menggantikan pengaturan khusus di sini, bisa diurungkan).
- **Salin dari…**: menyalin pengaturan ruang dari semester atau kegiatan lain.
- **Kembalikan ke induk**: menghapus semua pengaturan khusus di lapisan ini.
- Profil tersimpan bisa dihapus dari lipatan "Profil tersimpan" dan ikut Sinkron.

Alat bantu lain: tombol **Isi dari jadwal yang tampil** (Master: **Isi dari semua jadwal**), **Bagi ruang Utama tanpa berebut**, dan sakelar "Ruang Utama mengalahkan ruang prioritas mapel dan aturan guru".`,
  },
  {
    id: 'grid',
    judul: 'Mengubah jadwal secara manual (Grid)',
    ringkas: 'Seret-lepas, dialog slot, kantong sementara, tempel paksa.',
    pembaca: 'admin',
    isi: `![Grid jadwal semua rombel](admin-grid.jpg)

Buka [[Periode & Jadwal › Grid jadwal]] dengan semester atau kegiatan yang dituju dipilih di pohon.

- Pilih tampilan per **kelas/guru/ruang** atau **Semua** (matriks semua baris).
- **Seret** kartu dari daftar "Belum terjadwal" ke sel. Sel hijau = boleh, merah = bentrok (alasannya tampil di bawah layar).
- **Seret kartu jadwal** ke sel lain untuk memindah seluruh blok. Melepas di atas kartu lain = tukar posisi bila sah.
- **Geser per 1 JP**: centang di bilah grid (atau tahan **Alt** saat mulai menyeret) agar yang ikut hanya jam yang dipegang, bukan seluruh blok. Melepas di atas pelajaran lain kelas yang sama = tukar bila sah; dengan **Tempel paksa** boleh menumpuk sementara (ditandai bentrok) untuk menukar mapel di hari dan kelas yang sama.
- **Klik kartu** untuk dialog slot: **Ganti ruang…** membuka kartu ruang per jenis, kategori, dan gedung dengan status pada jam kartu itu (hijau kosong, kuning terisi sebagian jam, merah terisi beserta kelas dan mapelnya, abu terlarang); sentuh kartu ruang untuk memindah (seluruh blok; centang "hanya jam ini" untuk satu jam). Ada juga Paksa pindah ruang walau bentrok, Ke kantong, Lepas 1 JP, **Pecah kartu** (jam ini saja, atau jam ini sampai akhir, ke kantong), atau Terima… (menerima pelanggaran sebagai keputusan lapangan).
- **Kantong sementara**: seret kartu ke panel Kantong untuk memarkir satu blok utuh, lalu seret kembali ke sel kosong. Kantong tidak terbit ke publik.
- **Tempel paksa**: centang kotak "Tempel paksa" (atau tahan Shift saat melepas) untuk menaruh kartu walau bentrok; bentroknya lalu muncul di Inspector untuk dibereskan.
- **Kosongkan jadwal…** (tombol ikon tong sampah merah, di samping Geser per 1 JP; arahkan kursor untuk melihat namanya): menghapus semua kartu jadwal sasaran yang dipilih di pohon (seluruh semester induk, atau seluruh kegiatan) untuk mulai menyusun dari awal. Pada kegiatan, kelas yang ikut induk tidak berubah. Beban, aturan, kantong, dan periode lain tetap. Konfirmasi menyebut sasaran dan jumlah slot; bisa diurungkan.
- **Kontrol pekan** (kanan bilah grid, satu baris, lebarnya selalu tetap): panah kiri/kanan untuk pekan sebelumnya/berikutnya, dan tombol tengah (ikon kalender + rentang tanggal, mis. 14–18 Des) untuk memilih tanggal lain. Bila yang tampil bukan pekan ini, di sampingnya muncul tombol kuning berikon panah memutar untuk kembali ke pekan ini.
- **Hari libur** (mis. Isra Mi'raj): kolom hari itu tetap berisi kartu jadwal reguler dengan penanda kecil **LIBUR** di kepala kolom, karena jadwal reguler berlaku sepanjang semester. Pada tanggal itu tetap tidak ada KBM: halaman publik menampilkannya libur dan kapasitas pekan menghitung hari itu 0 JP. Panel **Tampungan** hanya untuk kartu yang memang tidak muat pada skema hari itu (mis. pelajaran ke-10 pada hari berskema 9 jam).

Semua perubahan bisa diurungkan (Ctrl+Z).`,
  },
  {
    id: 'susun',
    judul: 'Menyusun otomatis',
    ringkas: 'Empat cara menyusun, waktu, keberanian menggeser, dan kerapian yang diutamakan.',
    pembaca: 'admin',
    isi: `![Halaman Susun Otomatis](admin-susun.jpg)

Buka [[Susun Otomatis]], atau tekan tombol **Susun otomatis** di [[Periode & Jadwal › Info]] semester induk (sasarannya langsung semester itu). Sasaran (semester/kegiatan) tampil di atas; ganti di Periode & Jadwal.

Halamannya terdiri dari tiga kartu bernomor: **1 Mode** (pilih satu kartu), **2 Waktu** (batas waktu dan ruang prioritas), dan **3 Kerapian yang diutamakan** (empat pilihan utama; sisanya di lipatan "Pengaturan kerapian lainnya", penjelasan lengkap di lipatan di bawahnya). Isian yang berpotensi salah ketik (**Mapel pagi** dan **Kategori mapel kejuruan**) dipilih lewat jendela centang dari data master, bukan diketik; batas jam dan batas JP guru berupa daftar pilihan. Tombol **Mulai menyusun** menempel di bagian bawah layar dan merangkum pilihan Anda.

Cara menyusun:

- **Susun dari nol**: membuang jadwal sasaran lalu menyusun semuanya.
- **Lengkapi**: mempertahankan slot yang sudah ada, hanya mengisi sisa JP.
- **Pertahankan jadwal saat ini**: hanya menggeser yang bentrok atau kurang.
- **Mulai dari jadwal induk** (hanya pada kegiatan): jadwal induk menjadi titik awal.

Pilihan lain:

- **Waktu menyusun**: Otomatis (berhenti bila 15 detik tidak membaik, paling lama 4 menit) atau 10/20/40/120 detik.
- **Seberapa berani menggeser** (cara Pertahankan dan Mulai dari induk): Hati-hati, Sedang, Berani.
- **Ruang prioritas boleh diganti**: bila ruang prioritas penuh, boleh ruang lain yang diizinkan.
- **Kerapian yang diutamakan**: tiap butir bisa Abaikan/Rendah/Sedang/Tinggi: jam kosong guru, jam kosong kelas, satu kelas satu ruang seharian, kelas tidak sering pindah ruang, mapel yang sama tidak dua kali sehari, mapel pagi sebelum batas jam (kode mapel dan jam batas bisa diisi), kelas mulai dari jam pertama, pertemuan tidak terpotong istirahat, guru tidak melebihi batas JP sehari (batas bisa diisi, bawaan 8), dan **hari kejuruan utuh** (bawaan Abaikan; lihat di bawah). **Kembalikan ke bawaan** mengembalikan semuanya.
- **Hari kejuruan utuh**: dalam sehari kelas diusahakan mendapat mapel kejuruan seharian (di lab/bengkel) atau mapel teori seharian (di ruang teori). Mapel kejuruan dikenali dari kategorinya di Master Data › Mapel yang diawali isian **Kategori mapel kejuruan** (bawaan "Produktif, Jurusan"; jumlah mapel yang cocok tampil di bawah isian). Bila aktif: mapel kejuruan tanpa pola pertemuan dipecah per hari penuh (mis. 10 JP = satu hari, 17 JP = 10 + 7), pertemuan mapel kejuruan yang sama boleh di hari yang sama, mapel teori menumpang lab/bengkel kelasnya hanya pada hari yang sebagian besar kejuruan (sisa JP kejuruan), dan di hari lain diarahkan ke ruang teori. Ruang terlarang, ruang Utama, dan pola pertemuan yang diisi di tab Beban tetap dihormati. Ini kerapian, bukan aturan wajib: bila guru atau ruang tidak memungkinkan, hari campuran tetap terjadi.
- Lipatan **Perilaku tetap penyusun** mencantumkan ketentuan yang tidak punya tombol.

Setelah selesai, hasil tampil dengan ringkasan (JP tertempatkan, sisa beserta alasan, selisih dengan jadwal sebelumnya). Tekan **Terapkan ke jadwal** untuk memakainya; bisa diurungkan.`,
  },
  {
    id: 'inspektur',
    judul: 'Memeriksa bentrok (Conflict Inspector)',
    ringkas: 'Membaca daftar masalah dan memutuskannya.',
    pembaca: 'admin',
    isi: `![Conflict Inspector saat tidak ada masalah](admin-inspektur.jpg)

Lampu bentrok di samping judul (titik merah + angka) membuka [[Conflict Inspector]]. Isinya dikelompokkan per kategori: bentrok guru/kelas/ruang, pelanggaran aturan (ruang terlarang, guru tidak tersedia, ruang terkunci, tugas mengawas), JP kurang atau lebih, slot tanpa ruang, dan slot yang tidak muat di skema pekan.

- **Lihat di grid** membuka tempat masalahnya.
- **Terima…** menandai masalah sebagai keputusan lapangan dengan catatan (mis. "EDW memberi tugas ke siswa saat mengawas"). Masalah yang diterima tidak dihitung bentrok tetapi tetap terlihat. Bila jadwalnya berubah, penerimaan itu gugur sendiri.

Bentrok yang belum diputuskan menahan tombol Terapkan (kecuali Anda sengaja mencentang "Terapkan meskipun...").`,
  },
  {
    id: 'terapkan',
    judul: 'Menerbitkan ke halaman publik (Terapkan)',
    ringkas: 'Langkah, pemeriksaan, dan cara membuat token GitHub.',
    pembaca: 'admin',
    isi: `![Halaman Terapkan: ringkasan yang akan terbit](admin-terapkan.jpg)

1. Buka [[Terapkan]]. Ringkasan menampilkan jumlah kelas, guru, ruang, semester, kegiatan, dan versi yang sedang tayang.
2. Pemeriksaan memakai validator yang sama dengan Conflict Inspector untuk semua pekan yang belum berakhir (centang untuk ikut memeriksa pekan lampau).
3. Buka brankas dengan PIN (token GitHub harus sudah tersimpan).
4. Isi catatan perubahan (opsional, masuk ke pesan commit), lalu tekan **Terapkan ke halaman publik**.
5. Setelah 1 sampai 2 menit, halaman publik memuat versi baru. Tombol **Lihat commit** menunjukkan catatannya di GitHub.

**Pintasan dari Jadwal Berlangsung.** Selama draf belum sama dengan yang tayang dan sudah ada gubahan sejak sinkron terakhir, bilah [[Jadwal Berlangsung]] menampilkan tombol hijau **Terapkan** di samping lencana "Belum diterapkan". Bila data di perangkat ini sama persis dengan yang tersimpan di GitHub pada sinkron terakhir (belum ada gubahan), lencananya **Terkini** dan tombol Terapkan tidak muncul; lencana berganti "Belum diterapkan" begitu Anda mengubah sesuatu. Tombol ini membuka jendela kecil berisi pemeriksaan bentrok (pekan dari hari ini), kotak PIN bila brankas terkunci, dan catatan perubahan untuk pesan commit. Prosesnya sama persis dengan tab Terapkan. Setelah berhasil, lencana menjadi "Menunggu tayang…" sampai situs selesai diperbarui (tekan ⟳ untuk memeriksa lagi). Token baru tetap disiapkan di tab Terapkan.

Membuat token GitHub (sekali saja):

1. Buka github.com › Settings › Developer settings › Personal access tokens › **Fine-grained tokens** › Generate new token.
2. Repository access: **Only select repositories**, pilih repo aplikasi ini.
3. Permissions › Repository permissions › **Contents: Read and write**. Izin lain tidak perlu.
4. Pilih masa berlaku (mis. 90 hari), buat, salin, lalu tempel di [[Terapkan]] › Akses ke repo.

Yang **tidak** ikut terbit: NIP dan tanggal lahir (tidak pernah disimpan), aturan dan akses ruang, catatan admin kegiatan, pelanggaran yang diterima, ruang terkunci, tugas mengawas, kantong sementara, preferensi penyusun.

**API untuk aplikasi lain.** Cara termudah cukup satu link: alamat situs ditambah \`/api/pekan-ini.json\`, berisi kalender serta semua kelas, guru, dan ruang pekan ini. Versi lanjutan ada di \`/api/v1/\` (pekan lain, satu tanggal, atau sepanjang semester). Isinya dihitung dari data terbit dengan cara yang sama seperti halaman publik, jadi selalu sama dengan yang tampil di sana. API dipakai SIMbioTE, TIM IT, dan aplikasi lain; panduan pengembangnya ada di alamat situs ditambah \`/api/\` (tautan **API** di kaki halaman publik) dan spesifikasinya di docs/API.md di repo. Tidak ada tombol tambahan: API dibangun otomatis saat situs dipasang ulang setelah Terapkan.`,
  },
  {
    id: 'sinkron',
    judul: 'Bekerja di beberapa perangkat (Sinkron, cadangan)',
    ringkas: 'Menyamakan draf dengan GitHub, mengamankan data, dan kembali ke bawaan.',
    pembaca: 'admin',
    isi: `![Tombol Sinkron, Impor, dan Ekspor di kepala halaman](admin-kepala.jpg)

**⇅ Sinkron** membandingkan draf di peramban ini dengan berkas admin di GitHub per bagian (Skema jam, Skema mingguan, Kalender, Semester, Guru, Mapel, Kelas, Ruang, Beban, Aturan, Jadwal, Lainnya). Pilih satu cara lalu tekan **Terapkan pilihan**:

- **Ambil semua dari GitHub**
- **Kirim semua dari sini**
- **Gabung otomatis**: yang hanya berubah di satu sisi diambil; yang berubah di kedua sisi dipilih satu per satu.
- Per bagian: **Pakai GitHub** / **Pakai di sini**.

Bila admin lain menyimpan di antaranya, GitHub menolak dan perbandingan dimuat ulang, jadi tidak ada yang tertimpa diam-diam.

**Gagal terus di data seluler (Chrome).** Sebagian jaringan memberi GitHub alamat yang dianggap Chrome sebagai jaringan lokal, sehingga Sinkron dan Terapkan diblokir walau internet lancar. Ketuk ikon di kiri alamat situs › **Izin** › nyalakan **Jaringan lokal**, muat ulang halaman, lalu coba lagi. Cukup sekali di tiap HP atau peramban; izin ini hanya berlaku untuk situs jadwal.

**Sinyal lemah atau koneksi berpindah (WiFi ↔ data seluler).** Membaca berkas dari GitHub dicoba sampai 3 kali dengan jeda singkat, masing-masing paling lama 45 detik. Mengirim berkas (±1 MB) paling lama 2 menit; bila sambungan putus di tengah, aplikasi memeriksa isi repo dulu: sudah tersimpan berarti selesai, belum berubah berarti dikirim ulang sekali, berubah oleh orang lain berarti dibatalkan tanpa menimpa. Tahap yang sedang berjalan tampil di layar. Bila tetap gagal, pesan menyebut tahapnya (membaca atau mengirim) dan jenisnya (terputus, tidak menjawab, atau luring); buka **Detail teknis**, tekan **Salin detail teknis**, lalu kirimkan ke pengelola aplikasi. Hindari berpindah WiFi/data saat Sinkron atau Terapkan sedang berjalan, karena peramban memutus sambungan yang sedang berlangsung.

Cadangan:

- **Ekspor › JSON** mengunduh paket lengkap: draf, semua dataset tersimpan, pengaturan dan riwayat Asisten AI. Brankas token hanya ikut bila dicentang (tetap terenkripsi PIN). Berkas yang berisi brankas jangan dibagikan, karena PIN pendek bisa ditebak dari berkasnya. Kunci API Gemini tidak ikut: masukkan lagi di perangkat baru.
- **Impor › JSON** memulihkan paket itu (juga menerima berkas admin dari GitHub dan ekspor lama) setelah konfirmasi.
- [[Master Data › Data]]: dataset tersimpan di peramban, buat semester baru, dan **Kembali ke bawaan** (per bagian atau semuanya).

Ingat: repo ini publik. Berkas admin (\`data/admin/proyek.json\`) dan riwayat Asisten AI (\`data/admin/ai.json\`) dapat dibaca siapa pun yang tahu alamatnya.`,
  },
  {
    id: 'ai',
    judul: 'Asisten AI',
    ringkas: 'Bertanya dan mengubah data dengan bahasa sehari-hari; tidak ada yang berubah tanpa persetujuan.',
    pembaca: 'admin',
    isi: `![Jendela Asisten Jadwal saat pertama disiapkan](admin-ai.jpg)

Balon bulat berlogo di pojok kanan bawah halaman admin membuka jendela Asisten. Jendela ditutup dengan tombol ✕, tombol Kembali di HP, atau klik di luar jendela di PC.

Persiapan (sekali per perangkat): buat kunci API Gemini di Google AI Studio, lalu masukkan di jendela Asisten. Cukup itu, tanpa PIN, sehingga guru lain juga bisa memakai Asisten dengan kunci pribadinya. Kunci hanya tersimpan di peramban itu; siapa pun yang memakai peramban yang sama bisa memakainya, jadi di komputer bersama pakai **Hapus semua kunci dari perangkat ini** di Pengaturan Asisten setelah selesai.

Token GitHub (opsional, khusus admin pemegang data asli) diisi di Pengaturan Asisten atau di [[Terapkan]] dan dilindungi PIN. Tanpa token, status sinkron Asisten **Lokal**: riwayat percakapan hanya di perangkat itu, dan perubahan jadwal hanya ada di draf perangkat itu. Ini bukan galat. Data asli di GitHub hanya bisa diubah pemegang token.

Cara memakai:

1. Pilih **Sasaran** percakapan (ikuti tampilan, atau semester/kegiatan tertentu).
2. Tulis pertanyaan atau permintaan, mis. "Berapa JP DAT kelas X di Genap?", "Geser UKK satu pekan", "XII TE 1 ruang utamanya D1", "Susun ulang kegiatan ini, pertahankan jadwal".
3. Asisten menjawab dari data, atau menampilkan **kartu usulan** berisi daftar perubahan. Centang yang ingin dipakai, lalu **Terapkan** atau **Tolak**.
4. Setelah diterapkan, **Urungkan** tersedia selama data belum berubah lagi.

Asisten bisa: mengubah, menambah, menghapus, menyamakan beban (termasuk lintas periode), menyalin kegiatan ke tanggal lain beserta seluruh isinya, mengatur akses ruang (kelas, angkatan, jurusan, mapel, guru), ruang Utama kelas, kunci ruang kegiatan, guru tidak tersedia, menambah/mengubah/menggeser/menghapus kegiatan, memindah slot atau ruang, mengatur preferensi penyusun dan jenis ruang mapel, mengisi wali kelas dan guru wali (satu perintah bisa memuat daftar panjang, guru boleh disebut dengan nama), mengatur mapel yang diampu guru, menambah, mengubah (kode, nama, kategori, induk elemen, data ruang dan kelas), dan menghapus guru, mapel, kelas, serta ruang, mengganti guru beban (juga tim teaching, kelompok paralel, dan pola pertemuan), menghapus aturan guru tidak tersedia, menambah, mengubah (tanggal, kelas tidak aktif, alasan per tingkat), dan menghapus semester serta menyalin bebannya, membuat dan mengubah template skema jam dan skema mingguan (juga skema mingguan default dan jumlah hari kerja), memilih skema mingguan, keterangan publik, dan alasan per tingkat sebuah kegiatan, mengosongkan jadwal periode yang dipilih, mengatur ruang untuk semua mapel satu kategori sekaligus, mengganti nama sekolah dan nama aplikasi, memasang lampiran sebagai denah sekolah atau mengembalikan denah bawaan, memasang lampiran sebagai kaldik asli atau melepasnya, mengisi hari/minggu efektif kaldik, serta menjalankan Susun Otomatis di dalam chat. Penghapusan memakai pemeriksaan yang sama dengan layarnya: guru, mapel, kelas, ruang, skema, atau semester yang masih dipakai tidak dihapus dan alasannya disebut. Yang tetap lewat layar: unggah logo dan favicon (Master Data › Identitas) serta alasan per kelas pada kegiatan (alasan per kelas di periode induk bisa lewat chat).

**Lampiran:** tombol klip di samping kolom pesan melampirkan foto (JPG/PNG), PDF, Excel (.xlsx), CSV, atau teks (maksimal 3 sekali kirim). Alurnya dua langkah: asisten membaca lampiran dulu dan menuliskan isinya sebagai tabel di jawaban untuk Anda periksa, lalu Anda menyebut perubahan yang diinginkan (mis. "jadikan itu wali kelas"). Foto diperkecil di perangkat; Excel/CSV dibaca di perangkat menjadi tabel teks. **Seluruh isi lampiran terkirim ke Google** (nama, NIP, atau data pribadi yang tampak ikut), jadi pastikan aman. Berkas tidak disimpan di riwayat percakapan; hanya nama berkas dan tabel yang ditulis asisten.

Setiap pesan di jendela Asisten (pesan Anda, jawaban asisten, dan pesan gagal kirim) punya tombol **Salin** kecil di bawahnya; jawaban asisten ikut membawa pertanyaan dan catatan "belum bisa" bila ada.

Pengaturan ruang lewat asisten sama dengan yang di matriks: sel kelas, guru, dan mapel × ruang yang ditulis asisten langsung tampil di matriks (dan sebaliknya). Asisten juga bisa menghapus pengaturan satu sel (kembali ke induk), menyimpan/memakai/menyalin profil ruang, dan membagi ruang Utama yang berebut. Permintaan yang belum bisa dipenuhi dicatat otomatis: buka **Riwayat** di jendela Asisten lalu "Catatan: belum bisa" (ikut tersinkron, jadi bisa dibahas bersama).

Pertanyaan tentang jadwal dijawab dari ringkasan yang dihitung kode, bukan tebakan model: jadwal per kelas dan pemakaian ruang untuk sasaran chat, **pindah ruang dalam sehari** per kelas (urutan ruang dan jamnya), serta ruang → kelas pada jadwal induk semester lain. Hal lain tentang periode yang bukan sasaran (jam, hari, jadwal kegiatan) tidak dikirim, jadi ganti Sasaran dulu bila ingin menanyakannya.

Kata sehari-hari yang dipahami asisten untuk ruang: "khusus/dikhususkan untuk TE" = boleh untuk TE dan tidak boleh untuk jurusan lain; "boleh untuk TE" saja = hanya membuka ruang; "kalau terpaksa" atau "seminimal mungkin" = Cadangan; "hanya di ruang A, B" = ruang lain tertutup. "Hapus semua aturan ruang guru X" tidak perlu menyebut ruangnya.

Asisten tidak pernah menulis jadwal langsung: usulannya diperiksa kode dulu, lalu Anda yang memutuskan. Yang dikirim ke Google adalah ringkasan data jadwal (kode guru, kelas, mapel, ruang, aturan), tanpa daftar nama guru, NIP, atau tanggal lahir. Nama guru di jawaban (misalnya daftar guru atau wali kelas) diisi aplikasi di perangkat Anda langsung dari Master Data, dan nama yang Anda ketik diberi kode oleh aplikasi sebelum dikirim. Di kartu usulan wali kelas dan guru wali, nama tampil di samping kode: periksa sebelum menekan **Terapkan**.`,
  },
  {
    id: 'feedback-masuk',
    judul: 'Membaca Feedback (Umpan Balik)',
    ringkas: 'Pasang penerima sekali, lalu baca kiriman di satu halaman.',
    pembaca: 'admin',
    isi: `![Halaman Feedback di admin](admin-feedback.jpg)

Kiriman dari halaman publik disimpan di Google Sheet dan folder Drive milik akun Google yang memasang penerimanya. Berkasnya tidak dibagikan ke publik.

**Pasang sekali** (langkahnya juga tertulis di halaman [[Feedback]]):

1. Di akun Google penerima, buka script.google.com, buat proyek baru, tempel skrip dari tombol **Salin skrip**.
2. Jalankan fungsi **siapkan**, beri izin, salin **kunci admin** dari log.
3. Terapkan sebagai **Aplikasi web** (jalankan sebagai Saya, akses Siapa saja), salin alamat /exec.
4. Isi alamat dan kunci di halaman Feedback, **Simpan setelan**, lalu [[Terapkan]] agar tombolnya muncul di halaman publik.

**Membaca**: kiriman baru bergaris biru dan jumlahnya tampil di tab. Saring menurut jenis, sentuh screenshot untuk memperbesar, tandai **dibaca** atau **Selesai**, atau **Hapus** (screenshot masuk tempat sampah Drive).

Kiriman sebelum versi 1.3.2 berkategori Kritik atau Saran tampil sebagai **Kritik & Saran**, dan Masalah tampilan sebagai **Laporkan Masalah**. Isi Sheet tidak diubah.

Kunci admin hanya tersimpan di peramban itu. Di perangkat lain, isi lagi. Bila kunci bocor, jalankan fungsi **gantiKunci** di skrip.`,
  },
  {
    id: 'master',
    judul: 'Master Data',
    ringkas: 'Guru, mapel, rombel, ruang, akses, penugasan, aturan, identitas, data.',
    pembaca: 'admin',
    isi: `![Master Data, tab Mapel & elemen](admin-master.jpg)

Daftar Guru, Mapel, Penugasan guru, Beban, dan kartu Pengampu dikelompokkan menurut kategori mapel (Normatif, Adaptif, Produktif …). Kategori guru ditentukan hanya dari **Mapel yang diampu**; tanpa isian masuk Belum dikategorikan, dan guru dengan lebih dari satu kategori ditaruh di kategori pertama.

Sub-tab di [[Master Data]] (di HP tampil sebagai tombol berpetak, semuanya terlihat tanpa digeser):

- **Guru**: kode (tampil di jadwal), nama, mapel yang diampu.
- **Mapel & elemen**: kode (≤ 3 huruf disarankan), nama, induk (untuk elemen, mis. DLE di bawah DTE; elemen tampil tepat di bawah induknya dengan tanda ↳, begitu juga di pilihan mapel pada Beban), kategori, dan **jenis ruang (berurutan)**, mis. "teori, praktik". Kosong = teori, praktik, lab. Lapangan hanya dipakai bila disebut.
- **Rombel**: kode, tingkat, jurusan, nomor, JP data sumber (pembanding dari Excel).
- **Wali kelas**: satu baris per rombel. Wali kelas = SATU guru (pilih dari Guru); guru wali = boleh lebih dari satu (tombol + Guru wali, ✕ untuk melepas). Guru wali boleh juga menjadi wali kelas rombel lain atau rombelnya sendiri. Guru yang menjadi wali kelas lebih dari satu rombel diberi peringatan kuning (tetap boleh). Guru yang masih berperan wali tidak bisa dihapus dari Master Data Guru. Tampil di halaman publik setelah Terapkan: tab Semua, Semua kelas, dan Semua guru (bagian "Wali kelas & guru wali", sembunyikan/tampilkan, bawaan tersembunyi), tab Kelas satu kelas (di bawah tabel, beserta peran lain tiap guru), dan tab Guru satu guru (peran guru itu). Tab Ruang dan Kalender tidak menampilkannya.
- **Ruang**: kode, nama, jenis (teori, lab/bengkel, lapangan, bukan ruang belajar; lab dan bengkel dianggap sama), kategori, **ikut dijadwalkan**, dan **boleh dipakai bersama** (mis. lapangan). Denah sekolah tampil di sini.
- **Akses ruang**: aturan ruang lapisan Master (lihat bab Akses ruang).
- **Penugasan guru**: matriks guru × kelas × mapel × JP per semester. Mengganti guru di sini ikut merambat ke kegiatan.
- **Aturan & kondisi**: guru tidak tersedia (hari/jam). Aturan ruang dibuat di Akses ruang.
- **Identitas**: nama sekolah, nama aplikasi, logo, favicon, dan denah sekolah. Ikut terbit setelah Terapkan.
- **Data**: dataset tersimpan, semester baru, kembali ke bawaan, data contoh fiktif, isi ruang dari site plan.

![Master Data di HP](admin-hp-master.jpg)
![Denah sekolah di Identitas](admin-denah.jpg)`,
  },
  {
    id: 'warna-kelas',
    judul: 'Warna kelas',
    ringkas: 'Warna per jurusan atau tingkat: garis (palet), penuh, atau gradasi.',
    pembaca: 'admin',
    isi: `![Kartu warna di Master Data Rombel](admin-warna.jpg)
![Pemilih warna terbuka](admin-warna-pilih.jpg)

Buka [[Master Data › Rombel]], kartu **Warna kolom kelas**.

1. **Warna menurut**: Jurusan, Tingkat, atau Tanpa warna.
2. **Gaya**: **Palet** (garis warna di tepi nama kelas), **Penuh**, atau **Gradasi**.
3. Sentuh kelompoknya (mis. AT), lalu pilih warna cepat atau geser **Rona, Saturasi, Terang**. Contohnya berubah selagi digeser.

- Memilih Tanpa warna hanya mematikan; warnanya tetap diingat.
- Warna ikut di mana pun nama kelas tampil di layar (tabel jadwal, pemilih, wali kelas, pengampu, penugasan, beban, grid admin) dan pada PDF rekap.
- Halaman publik berubah setelah Terapkan. Bisa juga diatur lewat Asisten.`,
  },
  {
    id: 'impor-ekspor',
    judul: 'Impor Excel dan ekspor',
    ringkas: 'Membaca PEMBAGIAN TUGAS, mengekspor Excel jadwal, dan PDF.',
    pembaca: 'admin',
    isi: `![Pilihan pada tombol Impor](admin-impor.jpg)

**Impor Excel** (tombol [[Impor › Excel]] di kepala admin): membaca sheet berformat PEMBAGIAN TUGAS. Baris judul dicari lewat tulisan "MATA PELAJARAN"; sel nama yang kosong = guru di baris atasnya; hanya baris pertama sel nama yang dibaca, jadi NIP dan tanggal lahir tidak ikut. Di pratinjau, kode mapel dan guru bisa diubah; kode kosong atau kembar ditandai merah. Menerapkan impor mengganti guru, mapel, rombel, dan beban, serta mengosongkan jadwal. Ruang, skema, dan kalender dipertahankan.

Aturan impor: PKL = beban non-tatap-muka (masuk beban guru, tidak menempati jam). PABP yang diajar beberapa guru di satu kelas = kelompok paralel "PA".

**Ekspor Excel** (tombol Ekspor › Excel di kepala admin): jadwal pekan acuan dengan lembar Kelas, Guru, Ruang, Daftar, Beban guru, dan Kode.

**PDF** dibuat dari halaman publik (tombol Bagikan di HP, ikon printer di komputer), sehingga yang dicetak selalu versi terbit.`,
  },
];

// ---------------------------------------------------------------------------------------------------------------- Tanya-jawab

export const KATEGORI: KategoriTanya[] = [
  {
    id: 'umum',
    judul: 'Umum',
    pembaca: 'umum',
    butir: [
      { t: 'Apakah perlu login?', j: 'Tidak. Siapa pun bisa membuka jadwal.' },
      { t: 'Apakah data pribadi guru ikut tampil?', j: 'Tidak. Hanya nama dan kode guru. NIP dan tanggal lahir tidak disimpan.' },
      { t: 'Kenapa jadwal yang tampil masih yang lama?', j: 'Tekan tombol **Muat ulang** bila muncul, atau tarik layar ke bawah. Bila tetap sama, hubungi bagian kurikulum.' },
      { t: 'Jadwal keliru. Hubungi siapa?', j: 'Bagian kurikulum sekolah.' },
      { t: 'Apa itu P1?', j: 'Pembiasaan pagi. Pada hari berpembiasaan, pelajaran pertama adalah jam ke-2.' },
      { t: 'Apa arti JP?', j: 'Jam pelajaran.' },
    ],
  },
  {
    id: 'publik-lihat',
    judul: 'Melihat jadwal',
    pembaca: 'umum',
    butir: [
      { t: 'Bagaimana melihat jadwal kelas saya?', j: 'Tab **Kelas**, lalu pilih kelas Anda.' },
      { t: 'Bagaimana agar kelas saya langsung tampil?', j: 'Sentuh bintang **☆** di bagian atas, lalu pilih peran dan kelas. Sentuh bintang **★** untuk melepasnya (ada konfirmasi). Tab **Kalender** juga bisa dibintangi. Tersimpan di perangkat itu saja.' },
      { t: 'Jendela "Selamat datang" muncul terus.', j: 'Pilih peran Anda. **Nanti saja** hanya menunda sampai besok.' },
      { t: 'Saya bukan siswa atau guru. Pilih apa?', j: '**Lainnya**: semua kelas, semua guru, semua ruang, atau satu ruang.' },
      { t: 'Bagaimana melihat jadwal guru tertentu?', j: 'Tab **Guru**, ketik nama atau kodenya.' },
      { t: 'Ruang mana yang kosong?', j: 'Buka pencarian (tombol tengah di HP, kaca pembesar di komputer) lalu tulis "ruang yang kosong jam ke-3", atau lihat **Ruang**.' },
      { t: 'Bagaimana melihat pekan atau tanggal lain?', j: 'Sentuh **kalender kecil** di bagian atas, lalu pilih tanggal. Tombol kuning **Kembali ke pekan ini** muncul selama Anda di pekan lain.' },
      { t: 'Kenapa kelas saya berlabel PKL, UKK, atau ASAS?', j: 'Pada hari itu kelas tersebut tidak belajar seperti biasa di sekolah.' },
      { t: 'Apa arti kartu libur?', j: '**Hari ini libur** = semua libur. Di halaman kelas juga tampil libur khusus tingkat, misalnya libur semester.' },
      { t: 'Kenapa suatu hari tidak ada jadwal?', j: 'Hari itu libur atau di luar semester. Keterangannya tertulis pada tabel. Bila sepekan penuh tidak ada jadwal, tabel diganti kartu keterangan dengan tombol **Lihat jadwal pekan itu** menuju pekan berjadwal terdekat.' },
      { t: 'Bagaimana membaca isi kotak?', j: 'Di kelas: mapel, guru, ruang. Di guru: kelas, mapel, ruang. Di ruang: kelas, mapel, guru. Sentuh kotak untuk rincian.' },
      { t: 'Di mana arti kode guru, mapel, dan ruang?', j: 'Di bawah tabel. Tekan judul **Mapel** atau **Guru** untuk membukanya.' },
      { t: 'Siapa wali kelas atau guru wali?', j: 'Gulir ke bawah jadwal. Di tab **Semua** serta pilihan Semua kelas dan Semua guru, buka bagian **Wali kelas & guru wali**. Di halaman satu kelas atau satu guru, wali yang bersangkutan langsung tampil. Tab **Ruang** dan **Kalender** tidak menampilkannya.' },
      { t: 'Kenapa nama kelas diberi warna?', j: 'Warna membedakan tingkat atau jurusan agar kelas cepat ditemukan. Warnanya ditentukan sekolah.' },
      { t: 'Bagaimana mapel dan guru dikelompokkan?', j: 'Menurut kategori mapel: Normatif, Adaptif, Produktif, dan seterusnya. Kelompok guru mengikuti mapel yang diampu.' },
      { t: 'Apa arti huruf K, P, L, Lp, U di samping ruang?', j: 'K = ruang kelas, L = lab/bengkel (keduanya sama), Lp = lapangan, U = ruang lain.' },
      { t: 'Di mana letak ruangan?', j: 'Lihat **denah sekolah** di bawah jadwal, lalu sentuh untuk memperbesar.' },
      { t: 'Bagaimana melihat jam masuk dan istirahat?', j: 'Sentuh poster skema jam di atas tabel, atau tombol **Perbesar**.' },
      { t: 'Bagaimana melihat kalender akademik?', j: 'Tab **Kalender**, per bulan atau setahun. Sentuh tanggal untuk rincian.' },
      { t: 'Bisakah mengunduh kalender pendidikan?', j: 'Bisa. Buka tab **Kalender**, sentuh tombol **Bagikan kalender** (komputer: ikon bagikan), pilih versi **Aplikasi** (kertas A4 atau F4) atau **Asli** (bila sekolah sudah mengunggahnya), lalu **Lihat pratinjau**. Dari pratinjau bisa dibagikan atau diunduh.' },
      { t: 'Bisakah tautan jadwal dibagikan?', j: 'Bisa. Salin alamat di peramban; alamatnya mengikuti kelas, guru, atau ruang yang dibuka.' },
    ],
  },
  {
    id: 'publik-tanya',
    judul: 'Tanya jadwal (cari)',
    pembaca: 'umum',
    butir: [
      { t: 'Apa saja yang bisa ditanyakan?', j: 'Jadwal kelas, guru, atau ruang; siapa atau ruang mana yang kosong; kegiatan dan libur. Contoh: "Jadwal XI TE 2 hari ini", "Ruang G3 besok jam 08.00", "Kapan UKK?".' },
      { t: 'Apakah perlu internet?', j: 'Tidak, selama halaman sudah pernah dibuka. Jawaban dihitung di perangkat Anda.' },
      { t: 'Pertanyaan saya tidak dimengerti.', j: 'Sebut nama kelas persis (mis. XI TE 2), nama atau kode guru, atau kode ruang, lalu waktunya.' },
    ],
  },
  {
    id: 'publik-cetak',
    judul: 'Cetak dan pasang',
    pembaca: 'umum',
    butir: [
      { t: 'Bagaimana mengirim jadwal satu kelas ke grup?', j: 'Buka **Kelas** (di HP lewat tombol **Jadwal**), pilih kelasnya, lalu tekan **Bagikan jadwal** di bawah tabel. Penerima tautan langsung melihat jadwal kelas itu pada pekan berjalan.' },
      { t: 'Bagaimana mengganti atau menghapus bintang?', j: 'Tekan bintang yang kosong: ada tombol **Pilih halaman ini**, atau pilih halaman lain di bawahnya. Tekan bintang yang menyala untuk menghapusnya; aplikasi meminta konfirmasi dulu.' },
      { t: 'Apa arti kotak Sekarang dan Berikutnya?', j: 'Kotak itu hanya muncul di halaman yang Anda **bintangi** (satu kelas atau satu guru): pelajaran yang sedang berjalan dan yang sesudahnya, menurut jam HP Anda. Tekan bintang di bagian atas untuk memilihnya.' },
      { t: 'Bagaimana mengirim PDF jadwal ke WhatsApp?', j: 'Tekan **Bagikan** (HP) atau ikon printer (komputer), atur pilihan, **Buat pratinjau PDF**, lalu **Bagikan** di bawah pratinjau dan pilih WhatsApp. Tombol **Bagikan jadwal** di bawah tabel kelas mengirim tautan, bukan PDF.' },
      { t: 'Kenapa tidak langsung terunduh?', j: 'Supaya bisa diperiksa dulu. Dari pratinjau tekan **Bagikan** atau **Unduh**.' },
      { t: 'Bagaimana mencetak jadwal?', j: 'Tekan **Bagikan** (HP) atau ikon printer (komputer), pilih Semua, Kelas, Guru, atau Ruang, pilih tampilan dan kertas, lalu **Buat pratinjau PDF**. Bagikan dan Unduh ada di pratinjau.' },
      { t: 'Apa beda tampilan Bawaan dan Timetable?', j: 'Bawaan seperti di layar (hari ke samping). Timetable: hari ke bawah, kotak bergaris hitam.' },
      { t: 'Kelas yang sedang PKL ikut tercetak?', j: 'Tidak, kecuali **Sertakan kelas yang tidak belajar** dicentang.' },
      { t: 'Ikon printer tidak muncul.', j: 'Di HP ikon printer diganti tombol **Bagikan** di bilah bawah. Di komputer ikon itu tidak ada di tab Kalender; pindah ke tab lain.' },
      { t: 'Bagaimana memasang aplikasi di ponsel?', j: 'Android: **tombol tengah**, lalu **Pasang** (komputer: tombol **Pasang**). iPhone/iPad: buka di Safari, **Bagikan**, lalu **Tambahkan ke Layar Utama**.' },
      { t: 'Bisakah dibuka tanpa sinyal?', j: 'Bisa, untuk jadwal terakhir yang pernah dibuka di perangkat itu.' },
    ],
  },
  {
    id: 'admin-akses',
    judul: 'Masuk admin, brankas, dan PIN',
    pembaca: 'admin',
    butir: [
      { t: 'Bagaimana masuk ke halaman admin?', j: 'Tambahkan `#/admin` di akhir alamat, atau tekan Admin di kaki halaman publik (di HP lewat menu tombol tengah).' },
      { t: 'Halaman admin tanpa kata sandi, apa aman?', j: 'Siapa pun bisa membuka dan mengotak-atik draf di perangkatnya sendiri, tetapi tidak bisa mengubah halaman publik atau data di GitHub tanpa token GitHub yang tersimpan di brankas berkunci PIN. Draf orang lain tidak pernah menyentuh data Anda.' },
      { t: 'Apa itu brankas?', j: 'Tempat penyimpanan terenkripsi PIN di peramban untuk token GitHub. Isinya tidak pernah dikirim ke mana pun dalam bentuk terbuka. Kunci API Gemini tidak di brankas: disimpan terpisah tanpa PIN agar Asisten bisa dipakai siapa pun dengan kunci pribadinya.' },
      { t: 'Di mana membuat brankas?', j: 'Di [[Terapkan]] (bagian Akses ke repo), atau di Pengaturan Asisten AI bagian Token GitHub (opsional). Keduanya brankas yang sama.' },
      { t: 'Berapa panjang PIN?', j: 'PIN baru minimal 6 karakter; huruf dicampur angka jauh lebih aman daripada angka saja. PIN lama yang lebih pendek tetap berlaku sampai Anda menggantinya di Pengaturan Asisten AI.' },
      { t: 'Bagaimana agar PIN tidak diminta terus?', j: 'Pilih lama "PIN diingat perangkat ini": 0, 1, 7, atau 30 hari. Yang diingat hanya kunci turunan yang tidak bisa dibaca keluar, bukan PIN.' },
      { t: 'Saya lupa PIN.', j: 'PIN tidak bisa dipulihkan. Pakai "Lupa PIN: hapus brankas" (atau "Hapus token"), lalu masukkan lagi token GitHub dengan PIN baru. Kunci Gemini dan draf jadwal tidak ikut terhapus.' },
      { t: 'Bagaimana mengunci brankas saat meninggalkan perangkat?', j: 'Tombol "Kunci brankas" di [[Terapkan]] atau "Kunci token sekarang" di pengaturan Asisten. Ingatan perangkat ikut dihapus. Kunci API Gemini tidak ikut terkunci; di komputer bersama hapus kunci itu dengan "Hapus semua kunci dari perangkat ini".' },
      { t: 'Token GitHub kedaluwarsa atau ditolak.', j: 'Buat token baru (lihat bab Terapkan), lalu "Ganti token" di [[Terapkan]]. Pesan galat menyebut sebabnya: token ditolak (401), izin kurang (403), atau repo tidak ditemukan (404).' },
      { t: 'Apakah token tampil di layar?', j: 'Tidak utuh; hanya 4 huruf awal dan akhir. Token juga tidak pernah ikut pesan galat atau berkas sinkron.' },
    ],
  },
  {
    id: 'admin-draf',
    judul: 'Draf, simpan, dan urungkan',
    pembaca: 'admin',
    butir: [
      { t: 'Apakah perubahan saya tersimpan otomatis?', j: 'Ya, di peramban perangkat ini, sesaat setelah tiap perubahan. Tidak ada tombol Simpan.' },
      { t: 'Kenapa perubahan saya tidak ada di laptop lain?', j: 'Draf hanya tersimpan di peramban tempat Anda bekerja. Tekan ⇅ Sinkron dan kirim ke GitHub, lalu di laptop lain Sinkron dan ambil dari GitHub. Atau pakai Ekspor JSON / Impor JSON.' },
      { t: 'Bagaimana membatalkan perubahan?', j: 'Tombol ↶ Urungkan atau Ctrl+Z; ↷ Ulangi atau Ctrl+Y (Ctrl+Shift+Z). Sampai 100 langkah terakhir pada sesi ini. Memuat ulang halaman menghapus riwayat urungkan, tetapi tidak menghapus draf.' },
      { t: 'Bagaimana bila draf saya rusak atau hilang?', j: 'Aplikasi tidak pernah diam-diam memakai data bawaan. Spanduk menawarkan "Muat dari GitHub" atau "Pakai data bawaan". Draf yang rusak diamankan lebih dulu. Paket Ekspor JSON yang pernah Anda unduh juga bisa diimpor.' },
      { t: 'Membersihkan data situs di peramban, apa akibatnya?', j: 'Draf, dataset tersimpan, brankas, dan riwayat Asisten di perangkat itu terhapus. Data di GitHub (yang pernah disinkron atau diterapkan) tetap ada. Biasakan Sinkron atau Ekspor JSON sebelumnya.' },
      { t: 'Apa itu dataset tersimpan?', j: 'Salinan draf bernama di peramban ini ([[Master Data › Data]]), mis. untuk menyimpan semester lama. Bisa dimuat, ditimpa, diganti nama, dan dihapus. Dataset tidak ikut Sinkron, tetapi ikut paket Ekspor JSON.' },
      { t: 'Bagaimana mengembalikan sebagian data ke bawaan?', j: '[[Master Data › Data]] › Kembali ke bawaan › pilih bagian yang dicentang (mis. hanya Skema jam). Bagian lain tidak berubah. Kombinasi yang tidak konsisten (mis. jadwal tanpa beban) ditolak dengan penjelasan. Bisa diurungkan.' },
      { t: 'Bagaimana mencoba fitur tanpa merusak data sekolah?', j: 'Simpan draf sebagai dataset atau Ekspor JSON dulu, lalu [[Master Data › Data]] › Muat data contoh (data rekaan). Kembalikan dengan memuat dataset atau Impor JSON.' },
    ],
  },
  {
    id: 'admin-periode',
    judul: 'Semester, kegiatan, dan kalender',
    pembaca: 'admin',
    butir: [
      { t: 'Classmeet/rapor: bagaimana agar kelas tampil dengan ruangnya tanpa pelajaran?', j: 'Buat kegiatan, buka sub-tab Kelas, pilih status **Kegiatan** untuk kelas yang hadir (tombol kelompok di atas tabel bisa mengubah satu tingkat sekaligus). Kelas yang tidak hadir (mis. PKL) dijadikan Tidak di sekolah. Ruang tiap kelas dipilih di baris kelas itu atau lewat kolom Ruang utama di [[Periode & Jadwal › Ruang › Kelas × ruang]]; pilih "tanpa ruang" bila kelas tidak menempati ruang. Hasilnya langsung terlihat di tab Jadwal Berlangsung, lalu Terapkan.' },
      { t: 'Satu angkatan punya alasan berbeda (sebagian PKL, sebagian PJJ). Bagaimana?', j: 'Di sub-tab Kelas kegiatan itu, jadikan semua kelas tersebut **Tidak di sekolah**. Isi "Alasan bawaan kelas XI" dengan alasan yang paling banyak (mis. PKL). Lalu pada kelas yang berbeda pilih alasan lain di kolom alasannya, atau **+ Alasan lain…** untuk alasan baru (mis. kode PJJ, nama Pembelajaran Jarak Jauh). Halaman publik dan API menampilkan alasan per kelas.' },
      { t: 'Mengapa di Grid kegiatan sebagian hari redup dan bertanda 🔒?', j: 'Kegiatan itu hanya berlaku pada sebagian hari (Hari berlaku) atau mulai/selesai di tengah pekan. Hari lain menampilkan jadwal yang benar-benar berlaku pada tanggal itu (reguler atau kegiatan lain) supaya pekan tampil apa adanya, tetapi hanya untuk dilihat. Untuk mengubahnya klik label 🔒 di kepala kolom hari itu, yang membuka semester/kegiatan yang mengatur hari itu.' },
      { t: 'Apa isi tab Jadwal Berlangsung di admin?', j: 'Pratinjau halaman publik yang dibangun dari draf, dengan cara yang sama persis dengan Terapkan. Jadi perubahan (mis. kegiatan di sekolah, ruang Utama) langsung terlihat seperti nanti di publik tanpa harus Terapkan dulu. Di atasnya hanya ada waktu **Perubahan terakhir** draf di peramban ini dan status **Sudah diterapkan** atau **Belum diterapkan** (dibandingkan dengan isi halaman publik yang tayang, jadi perubahan yang diurungkan kembali dihitung sudah diterapkan). Klik Belum diterapkan untuk membuka tab Terapkan. Pilih PC atau HP untuk melihat lebar layar. Pilihan tampilan di pratinjau disimpan terpisah dari halaman publik.' },
      { t: 'Mengapa daftar kegiatan di samping Periode & Jadwal terlipat setelah halaman dimuat ulang?', j: 'Agar panel samping tidak memanjang bila periode dan kegiatan banyak. Tiap semester induk tampil terlipat (▶) dengan ringkasan jumlah kegiatan dan yang sedang berlangsung. Klik ▶ untuk membentangkan. Saat halaman dibuka, yang langsung terpilih adalah kegiatan yang sedang berlangsung hari ini (bila tidak ada kegiatan, jadwal induk semester yang berlangsung); semesternya tetap terlipat dan kartu kegiatan itu tampil di bawah ringkasan. Semester yang berisi kegiatan lain yang Anda buka sendiri otomatis terbentang. Pilihan bentang/lipat berlaku sampai halaman dimuat ulang.' },
      { t: 'Bagaimana membuat semester baru?', j: 'Cara cepat: [[Master Data › Data]] › Buat semester baru dari draf ini (master, beban, aturan, skema dipertahankan; jadwal dan kalender dikosongkan). Atau tambahkan semester di [[Periode & Jadwal]] lalu "Salin bebannya" dari semester lain.' },
      { t: 'Bagaimana menandai kelas XII PKL sepanjang semester?', j: 'Di Info semester ([[Periode & Jadwal]], pilih semesternya), buka sub-tab **Kelas**, jadikan kelas XII **Tidak di sekolah**, lalu isi **Alasan bawaan kelas XII** di bawah tabel: kode (tulisan di kotak jadwal, mis. PKL) dan nama lengkapnya. Kelas yang alasannya lain bisa dipilih sendiri di barisnya.' },
      { t: 'Bagaimana membuat kegiatan seperti ASAS atau UKK?', j: 'Tambah kegiatan di [[Skema & Kalender › Kalender akademik & periode]], matikan centang agenda, isi tanggal dan skema mingguan. Lalu atur kelas, ruang, beban, dan jadwalnya di [[Periode & Jadwal]] dengan kegiatan itu dipilih.' },
      { t: 'Kegiatan hanya pada hari tertentu (mis. Senin-Kamis)?', j: 'Isi "Hari berlaku" di modal kegiatan. Hari lain dalam rentangnya mengikuti induk.' },
      { t: 'Apa beda Jadwal reguler, Jadwal sendiri, dan Tidak di sekolah?', j: 'Jadwal reguler = kelas mengikuti jadwal induk selama kegiatan. Jadwal sendiri = kelas punya jadwal khusus kegiatan. Tidak di sekolah = kelas tidak belajar di sekolah (PKL, PJJ, ujian di tempat lain). Diatur di tab Kelas kegiatan.' },
      { t: 'Saya mengubah jadwal satu kelas di kegiatan, kenapa statusnya berubah?', j: 'Kelas yang tadinya Jadwal reguler otomatis disalin menjadi Jadwal sendiri agar induk tidak ikut berubah. Pesan di bawah layar memberi tahu. Kembalikan lewat tab Kelas bila tidak sengaja.' },
      { t: 'Apa yang terjadi setelah kegiatan selesai?', j: 'Jadwal kembali ke induk dengan sendirinya mulai hari setelah tanggal selesai.' },
      { t: 'Bagaimana menyalin kegiatan ke hari lain, mis. rapor Kamis dibuat juga hari Jumat?', j: 'Pilih kegiatan di pohon [[Periode & Jadwal]], tab Info › **Salin ke tanggal lain…**, isi tanggal baru (dan nama bila perlu), lalu Salin. Seluruh isi ikut (status kelas, jadwal khusus, ruang, aturan, pengawas) dan karena Kamis → Jumat, jadwal khususnya ikut dipindah ke hari Jumat. Lalu ubah salinannya seperlunya. Atau minta Asisten AI: "salin rapor Kamis ke Jumat 18 Desember".' },
      { t: 'Apa beda Salin kegiatan dengan geser kegiatan?', j: 'Geser memindahkan kegiatan yang sama ke tanggal lain (tanggal lama kosong). Salin membuat kegiatan kedua dengan isi yang sama, kegiatan asal tetap ada.' },
      { t: 'Kenapa sebagian jadwal hilang setelah disalin?', j: 'Yang dibuang hanya yang jatuh di luar hari kerja (mis. Jumat disalin ke Sabtu) dan pesannya tampil setelah menyalin. Bila skema jam hari baru lebih pendek (Jumat 8 JP), jam yang melebihi skema perlu dipindah di grid kegiatan itu.' },
      { t: 'Bagaimana memindah kegiatan satu pekan?', j: 'Ubah tanggal di Ubah info kegiatan, atau minta Asisten AI "geser UKK satu pekan". Asisten ikut menggeser tugas mengawas; jadwal khusus kegiatan ikut karena terikat pada kegiatannya.' },
      { t: 'Agenda libur, tetapi siswa tetap masuk (mis. upacara 17 Agustus).', j: 'Pada agenda berjenis libur ada tombol cepat "Libur, tanpa KBM" / "KBM tetap berjalan" di daftar kegiatan dan kartu tanggal kalender. Pilih KBM tetap berjalan agar jadwal tampil.' },
      { t: 'Apa beda "Keterangan untuk publik" dan "Catatan khusus admin"?', j: 'Keterangan publik tampil di halaman publik (spanduk hari kegiatan dan kalender). Catatan admin tidak pernah diterbitkan.' },
      { t: 'Bagaimana mencatat guru yang mengawas ujian?', j: 'Di Info kegiatan, centang "Kegiatan ini memakai pengawas", lalu tambah tugas (guru, tanggal, jam, ruang). Guru itu tidak dijadwalkan mengajar pada jam yang beririsan.' },
      { t: 'Bagaimana mengabaikan aturan Master selama satu kegiatan?', j: 'Di Info kegiatan, bagian aturan guru dari Master Data: hilangkan centang aturan itu. Hanya berlaku selama kegiatan tersebut.' },
      { t: 'Bisakah memuat kalender dari berkas?', j: 'Bisa: tombol "Baca dari berkas…" di kalender. Format kolomnya ditebak (Kegiatan + Tanggal, atau Mulai/Selesai). Periksa hasilnya sebelum disimpan.' },
      { t: 'Bagaimana membuat agenda menjadi kegiatan yang punya jadwal?', j: 'Buka agenda itu, matikan centang agenda, Simpan. Kelas yang disebut di "untuk" (kosong = semua tingkat) dijadikan Jadwal sendiri yang masih kosong, siap disusun.' },
    ],
  },
  {
    id: 'admin-skema',
    judul: 'Skema jam dan kapasitas',
    pembaca: 'admin',
    butir: [
      { t: 'Bagaimana mengubah jam masuk atau durasi pelajaran?', j: '[[Skema & Kalender › Template skema jam]], klik skemanya, ubah jam mulai dan durasi tiap baris.' },
      { t: 'Bagaimana menambah skema jam baru?', j: 'Di Template skema jam, tekan "+ Skema baru" (ditambahkan di akhir daftar), lalu ubah nama, baris (non-KBM, pelajaran, istirahat), dan durasinya.' },
      { t: 'Bagaimana mengatur skema per hari?', j: '[[Skema & Kalender › Skema mingguan]]. Pilih skema untuk tiap hari. "+ Skema mingguan baru" membuat kombinasi baru, mis. untuk pekan TKA.' },
      { t: 'Bagaimana memakai skema mingguan berbeda untuk satu kegiatan?', j: 'Buka kegiatan › Ubah info… › Skema mingguan.' },
      { t: 'Kenapa ada lencana selisih kapasitas?', j: 'Jumlah JP beban kelas melebihi jumlah jam pelajaran sepekan menurut skema mingguan. JP yang berlebih pasti tidak muat. Kurangi beban atau ubah skema.' },
      { t: 'Bagaimana mengubah warna skema?', j: 'Di modal template skema jam, pilihan Warna.' },
      { t: 'Bisakah 6 hari kerja?', j: 'Bisa. Pilih "Hari kerja per pekan" di [[Skema & Kalender › Skema mingguan]]. Semua skema mingguan, penyusun, grid, dan kalender ikut; hari baru memakai skema pertama.' },
      { t: 'Berapa jam pelajaran maksimal sehari?', j: '15 (batas grid). Ini ketentuan tetap aplikasi.' },
    ],
  },
  {
    id: 'admin-master',
    judul: 'Master data, beban, dan penugasan',
    pembaca: 'admin',
    butir: [
      { t: 'Bagaimana menambah atau mengganti guru?', j: '[[Master Data › Guru]]. Kode guru tampil di jadwal, jadi buat unik dan singkat.' },
      { t: 'Bagaimana mengganti guru pengampu sebuah mapel di satu kelas?', j: '[[Master Data › Penugasan guru]] atau [[Periode & Jadwal › Beban]]. Perubahan di induk merambat ke salinan beban di kegiatan yang belum diubah khusus.' },
      { t: 'Apa itu elemen mapel?', j: 'Sub-mapel di bawah mapel induk (mis. DLE, DRE, TKB di bawah DTE). Isi kolom Induk di [[Master Data › Mapel & elemen]]. Beban boleh dipasang pada induk atau elemennya.' },
      { t: 'Bagaimana kategori guru ditentukan?', j: 'Hanya dari **Mapel yang diampu** di [[Master Data › Guru]]. Tanpa isian masuk Belum dikategorikan. Guru dengan lebih dari satu kategori ditaruh di kategori pertama pada daftar Master Data, Penugasan guru, Beban, dan Pengampu.' },
      { t: 'Kenapa elemen mapel bertanda ↳?', j: 'Tanda itu berarti mapel tersebut elemen dari mapel di atasnya. Elemen selalu tampil tepat di bawah induknya, di Mapel & elemen dan di pilihan mapel pada Beban. Induknya diubah lewat kolom Induk.' },
      { t: 'Bagaimana memberi warna pada nama kelas?', j: '[[Master Data › Rombel]]: pilih menurut tingkat atau jurusan, gaya Penuh, Gradasi, atau Palet, lalu sentuh kelompok untuk memilih warna. Tekan Terapkan agar halaman publik ikut berubah.' },
      { t: 'Apa itu kelompok paralel?', j: 'Beberapa beban di satu kelas yang boleh berjalan bersamaan dengan guru dan ruang berbeda, mis. PA Islam/Kristen/Katolik. Bentrok kelas tidak dihitung, bentrok guru dan ruang tetap dihitung. Isi nama kelompok yang sama di detail beban.' },
      { t: 'Apa itu team teaching?', j: 'Guru tambahan pada satu beban. Isi "Guru tim teaching" di detail beban; jadwal guru-guru itu ikut diperiksa bentroknya.' },
      { t: 'Apa itu pola pertemuan?', j: 'Cara JP dipecah per pertemuan, mis. "5+5+7" untuk 17 JP dalam tiga pertemuan (boleh juga ditulis 5,5,7). Kosong = penyusun memecah sendiri (4 = 2+2, 5 = 3+2, 6 = 3+3, 10 = 4+3+3, dst.). Di bawah isian tampil pemeriksaannya: hijau bila jumlahnya sama dengan JP beban, kuning bila tidak (pola diabaikan) atau bila beban kelompok paralel.' },
      { t: 'Bagaimana memecah mapel panjang (8, 10, 17 JP) agar guru tidak seharian di satu kelas?', j: '[[Periode & Jadwal › Beban]] › klik kolom Pola pertemuan (▾) di baris mapel itu: ketik mis. 5+5+7 atau 4+4+4+5, atau tekan tombol Pecah rata (mis. 4+4+4+5 = paling banyak 5 JP per pertemuan). Baris "Sudah dipakai" menampilkan pola yang sudah Anda pakai di beban lain dengan JP yang sama (paling sering di depan, ×n = berapa beban), jadi cukup diklik. Lalu Susun dari nol. Tiap pertemuan jadi satu blok, dan dua pertemuannya di hari yang sama sangat dihindari. Pola tampil sebagai lencana di baris beban. Untuk satu hari saja, pakai Pecah kartu atau Geser per 1 JP di grid.' },
      { t: 'Pola sudah diisi tetapi hasilnya tidak berubah?', j: 'Pola dipakai saat penyusun membuat pertemuan baru: jalankan Susun dari nol. Cara Lengkapi dan Pertahankan mempertahankan blok yang sudah ada di grid. Pastikan juga jumlah pola sama dengan JP beban (pemeriksaannya hijau) dan beban bukan kelompok paralel.' },
      { t: 'Apa itu beban non-tatap-muka?', j: 'Beban yang dihitung dalam JP guru tetapi tidak menempati jam di jadwal, mis. pembimbing PKL.' },
      { t: 'Bagaimana membaca tab Beban?', j: 'Satu baris per mapel: Mapel, Guru, JP, Pola pertemuan, Terjadwal, Lainnya, dan ⋯. Mapel, guru, dan JP diubah langsung di baris dan tersimpan otomatis. Lencana di kolom Lainnya (👥 tim teaching, ∥ paralel, ★ ruang, NTM non-tatap-muka) membuka detail bila diklik.' },
      { t: 'Di mana pengaturan tim teaching, paralel, dan ruang sebuah beban?', j: 'Menu ⋯ › Detail… di baris beban. Detail tampil di panel samping (menggantikan Rekap JP per guru sementara); tutup dengan ✕ untuk kembali ke rekap.' },
      { t: 'Bagaimana menghapus beban?', j: 'Menu ⋯ › Hapus beban… di baris beban, lalu konfirmasi. Dialog menyebut berapa jam yang sudah terjadwal (slotnya ikut terhapus). Tidak ada lagi tombol hapus langsung di baris, sehingga tidak terhapus karena salah klik. Bila terlanjur, tekan Urungkan (Ctrl+Z).' },
      { t: 'Bagaimana menyalin satu beban ke kelas lain?', j: 'Menu ⋯ › Salin ke kelas lain…, centang kelas tujuan, lalu Salin. Yang disalin: mapel, guru, JP, pola, kelompok paralel, tim teaching. Aturan ruang tidak ikut (atur di tab Ruang). Kelas yang sudah punya mapel itu tampil abu-abu dan dilewati.' },
      { t: 'Bagaimana memakai pola yang sama untuk banyak kelas sekaligus?', j: 'Buka kolom Pola di satu baris dan isi polanya. Di jadwal induk muncul tombol "Terapkan … ke semua <mapel> <JP> JP (n kelas lain)" yang mengisi pola itu ke semua beban mapel dan JP yang sama di semester itu (kecuali kelompok paralel). Di kelas lain, pola yang sudah dipakai juga muncul di baris "Sudah dipakai" dan tinggal diklik.' },
      { t: 'Bagaimana melihat total JP per guru?', j: '[[Periode & Jadwal › Beban]] › Rekap JP per guru, atau Ekspor Excel lembar Beban guru.' },
      { t: 'Di mana mengisi wali kelas dan guru wali?', j: '[[Master Data › Wali kelas]]: satu wali kelas (satu guru) dan satu atau lebih guru wali per rombel. Tampil di halaman publik setelah Terapkan.' },
      { t: 'Apa arti "JP data sumber" di Rombel?', j: 'JP yang tercatat di Excel sumber, hanya sebagai pembanding agar selisih dengan beban di aplikasi terlihat.' },
      { t: 'Bagaimana kategori mapel ditentukan?', j: 'Isian Kategori di Master Data menang. Bila kosong: elemen mengikuti induknya; kode tertentu dikenali sebagai Normatif (PA, PP, BI, PJO, SJR, SEN, JAW, dll.) atau Adaptif (MTK, ENG, IPA, IPAS, KKA, dll.); kode kejuruan yang dikenal (mis. DAT, TAT untuk AT; DKV, DDK untuk DKV; DTE, TAV, P4E dan elemennya untuk TE) menjadi "Jurusan ..." (kategori "Produktif" tanpa nama jurusan berarti kejuruan untuk semua jurusan; "Produktif AT/DKV/TE" per jurusan); selain itu "Belum dikategorikan". Daftar kode yang dikenal ini ketentuan tetap; isi Kategori secara manual untuk mapel lain. Kategori hanya untuk pengelompokan tampilan.' },
      { t: 'Bagaimana memasang kalender pendidikan asli?', j: 'Buka **Skema & Kalender**, kartu **Kalender pendidikan**, lalu **Unggah kaldik asli** (sensor NIP dan tanda tangan dulu), kemudian **Terapkan**. Atau lampirkan berkasnya di Asisten dan minta memasangnya sebagai kaldik asli.' },
      { t: 'Bagaimana mengganti denah sekolah?', j: '[[Master Data › Identitas]], bagian Denah sekolah. Unggah JPG, PNG, atau PDF (halaman pertama); perlu token GitHub. Di sana juga ada tombol Unduh denah ini. Lewat Asisten: lampirkan gambarnya lalu tulis "pasang sebagai denah". Tekan Terapkan agar halaman publik berubah.' },
      { t: 'Bagaimana mengganti logo dan nama sekolah?', j: '[[Master Data › Identitas]]. Unggah PNG, JPG, atau SVG. Tekan Terapkan agar halaman publik ikut berubah.' },
      { t: 'Ruang yang tidak dipakai pelajaran (ruang guru, gudang)?', j: 'Hapus centang "Ikut dijadwalkan" atau beri jenis "bukan ruang belajar" di [[Master Data › Ruang]].' },
      { t: 'Ruang yang boleh dipakai banyak kelas sekaligus (lapangan)?', j: 'Centang "Boleh dipakai bersama" di [[Master Data › Ruang]].' },
    ],
  },
  {
    id: 'admin-ruang',
    judul: 'Ruang dan Akses ruang',
    pembaca: 'admin',
    butir: [
      { t: 'Di mana semua aturan ruang diatur sekarang?', j: 'Di Akses ruang: [[Master Data › Akses ruang]] untuk sepanjang tahun, dan [[Periode & Jadwal › Ruang]] untuk semester atau kegiatan tertentu. Aturan guru-ruang, ruang terlarang, ruang prioritas mapel, dan ruang tetap kelas semuanya dibuat di sini.' },
      { t: 'Bagaimana membuat kelas XII TE 1 selalu di D1?', j: 'Di peta [[Periode & Jadwal › Ruang › Kelas × ruang]] (atau Master), pilih D1 pada kolom Ruang utama baris XII TE 1. Bisa juga dengan kuas Utama lalu klik sel D1. Kelas itu diusahakan di D1 sepanjang hari.' },
      { t: 'Bagaimana melarang jurusan TE memakai lab AT?', j: 'Di peta, pilih kuas Tidak lalu klik tombol tipis di baris "Jurusan TE" pada tiap kolom lab AT (atau seret di atas sel kelas TE).' },
      { t: 'Kosong di matriks berarti apa?', j: 'Guru: kosong = tidak membatasi guru (ia ikut aturan kelas). Kelas: kosong = ikut jenis ruang mapel. Mapel: kosong = tidak ada ruang prioritas. Hanya tanda × (Tidak) dan ★ (Hanya) yang membatasi.' },
      { t: 'Apa itu tombol Rapikan aturan kelompok?', j: 'Data lama sering berbentuk satu aturan untuk banyak kelas atau mapel. Kini aturan seperti itu dirapikan otomatis saat data dibuka (dipecah per kelas/mapel/guru, aturan kosong dibuang; hasil jadwal sama persis), dan asisten AI selalu menulis dalam bentuk sel matriks. Tombol di [[Periode & Jadwal › Ruang › Pemeriksaan]] hanya tampil bila masih ada sisa, mis. dari berkas cadangan lama.' },
      { t: 'Saya membuat aturan lewat asisten AI tetapi tidak bisa menyuntingnya di matriks. Kenapa?', j: 'Sejak 10 Des 2026 hal itu tidak terjadi lagi. Semua bentuk aturan ruang punya tempat di matriks: kelas tertentu di peta kelas, kelompok (semua kelas, angkatan, jurusan) di baris abu-abu peta kelas, guru di matriks Guru, mapel di [[Periode & Jadwal › Ruang › Mapel × ruang]] dengan lingkup beberapa angkatan/jurusan sekaligus (mis. KIK kelas XI jurusan TE + DKV). Aturan yang ditulis untuk beberapa kelas tertentu dipecah per kelas. Permintaan yang tidak punya tempat di matriks (mis. ruang Utama untuk satu jurusan) ditolak asisten dengan penjelasan.' },
      { t: 'Jendela sel matriks Mapel/Guru menulis "tidak diatur", padahal ada aturan. Kenapa?', j: 'Versi lama hanya menampilkan lingkup yang sedang dipilih di Berlaku untuk, sedangkan aturan lingkup lain cuma didaftar di bawahnya. Kini jendela sel mendaftar semua lingkup yang mengatur sel itu sebagai kartu yang bisa diubah langsung, ditambah ringkasan hasil akhir per kelas beserta aturan yang menang. "tidak diatur" pada kartu lingkup yang dipilih berarti lingkup itu sendiri belum diatur; lihat kartu lain dan Hasil akhir per kelas untuk status yang benar-benar berlaku.' },
      { t: 'Bagaimana menambah aturan "KIK di kelas XI TE + DKV memakai I1" secara manual?', j: 'Cara tercepat: di [[Periode & Jadwal › Ruang › Mapel × ruang]] klik sel KIK × I1 (kuas Lihat), klik **+ Tambah lingkup**, pilih angkatan XI lalu jurusan TE dan DKV, kemudian klik **1 Prioritas**. Cara lain: pilih XI, TE, DKV di Berlaku untuk lalu cat sel dengan kuas 1 Prioritas. Keduanya menghasilkan aturan yang sama.' },
      { t: 'Di mana melihat mapel A diampu guru siapa dan di kelas apa saja?', j: 'Di [[Periode & Jadwal › Info]] (induk maupun kegiatan), kartu **Pengampu** di bagian bawah. **Per mapel**: tiap mapel dengan guru pengampunya, kelas-kelasnya, dan total JP. **Per guru**: tiap guru dengan mapel dan kelasnya serta total JP per pekan. Cari memakai nama mapel, guru, atau kode kelas (tekan Enter), dan saring per angkatan. Isinya mengikuti beban periode yang dipilih; kelas yang tidak aktif tidak dihitung. Mengubahnya di sub-tab Beban.' },
      { t: 'Bagaimana membuat aturan mapel untuk beberapa jurusan sekaligus (mis. KIK kelas XI TE dan DKV di I1)?', j: 'Di [[Periode & Jadwal › Ruang › Mapel × ruang]] pada **Berlaku untuk** klik tombol XI, lalu TE dan DKV (tombol bisa dipilih beberapa). Cat sel I1 pada baris KIK. Hasilnya satu aturan "KIK di kelas XI jurusan TE + DKV". Untuk menyunting nanti, pilih lingkup yang sama, atau klik sel berbingkai kuning di lingkup lain lalu **Buka lingkup ini**.' },
      { t: 'Bagaimana membuat aturan untuk satu jurusan di peta kelas (mis. TE tidak memakai lab AT)?', j: 'Di [[Periode & Jadwal › Ruang › Kelas × ruang]] pilih kuas × Tidak, lalu klik sel lab AT pada baris abu-abu **Jurusan TE**. Tersimpan satu aturan jurusan TE (kelas baru ikut). Baris **Semua kelas** di atasnya untuk aturan seluruh sekolah; pilih saringan angkatan untuk aturan satu angkatan (baris menjadi Angkatan X / Jurusan TE angkatan X).' },
      { t: 'Bagaimana membuat kelas X dan XI hanya memakai ruang teori?', j: 'Siapa: angkatan X dan XI › Ruang: semua ruang teori › Status: Boleh › Ruang lainnya: Tidak boleh dipakai.' },
      { t: 'Bagaimana membuat mapel tertentu memakai ruang tertentu lebih dulu?', j: 'Di [[Periode & Jadwal › Ruang › Mapel × ruang]] pilih lingkup (angkatan/jurusan), pilih kuas Prioritas, lalu klik atau seret sel ruang pada baris mapel itu. Urutan klik = urutan prioritas; ubah lewat jendela detail baris.' },
      { t: 'Bagaimana membuat aturan mapel untuk satu kelas saja, atau mapel dengan guru tertentu?', j: 'Di [[Periode & Jadwal › Ruang › Mapel × ruang]] pilih kelas (dan/atau guru) di **Berlaku untuk**, lalu cat seperti biasa. Aturan itu hanya berlaku untuk kelas/guru tersebut dan menimpa aturan angkatan atau jurusan.' },
      { t: 'Bagaimana membuat mapel hanya boleh di satu ruang?', j: 'Di Mapel × ruang, jadikan ruang itu prioritas, lalu buka detail baris dan centang "Hanya ruang prioritas ini". Ruang lain jadi tidak boleh bagi mapel itu.' },
      { t: 'Bagaimana aturan untuk guru tertentu (mis. Pak X hanya boleh di B3)?', j: 'Di [[Periode & Jadwal › Ruang › Guru × ruang]] cari gurunya, pilih kuas ★ Hanya lalu klik sel B3. Ruang lain otomatis tertutup bagi guru itu. Bila hanya ingin menambah ruang yang boleh tanpa menutup yang lain, pakai kuas Boleh. Untuk satu kelas saja, pilih kelasnya di Berlaku untuk.' },
      { t: 'Apa arti C di matriks Mapel × ruang dan Guru × ruang?', j: 'Cadangan: mapel (atau beban guru) itu memakai ruang tersebut hanya bila ruang pilihan utamanya penuh di jam itu. Sesudah menyusun, pertemuan di ruang Cadangan dipindah ke ruang pilihan utama yang kosong bila kelasnya tidak jadi lebih sering pindah ruang.' },
      { t: 'Apa beda Utama, Boleh, Cadangan, dan Tidak boleh?', j: 'Utama = ruang induk kelas sepanjang hari. Boleh = boleh dipakai, termasuk di luar jenis ruang mapel. Cadangan = hanya bila ruang lain penuh. Tidak boleh = dilarang.' },
      { t: 'Aturan mana yang menang bila bertentangan?', j: 'Lapisan kegiatan menimpa semester, semester menimpa Master. Dalam satu lapisan: kelas tertentu > angkatan + jurusan > angkatan saja atau jurusan saja > semua kelas. Bila aturan guru bertentangan dengan aturan kelas, muncul peringatan "Perlu diperiksa".' },
      { t: 'Saya memindah Ruang utama kelas di kegiatan, kenapa ruang lama masih bercentang hijau?', j: 'Ruang Utama lama kembali ke keadaannya sebelum dijadikan Utama (biasanya kosong). Bila sel masih bercentang dan berbingkai kuning, itu aturan Boleh yang memang tersimpan di lapisan ini: hapus dengan kuas Ikut induk. Memilih "—" di kolom Ruang utama sengaja menulis Boleh yang terlihat untuk menahan Utama warisan.' },
      { t: 'Apa arti lencana "ruang Utama dipakai lebih dari satu kelas" dan sel merah?', j: 'Beberapa kelas punya ruang Utama yang sama sehingga berebut; selnya merah dan pilihan Ruang utama kelas itu bergaris merah. Tombol "Bagi ruang Utama tanpa berebut" di bawah peta membantu membaginya.' },
      { t: 'Apa fungsi sakelar "Ruang Utama mengalahkan ruang prioritas mapel dan aturan guru"?', j: 'Bila menyala, kelas tetap di ruang Utamanya walau mapel atau gurunya punya ruang prioritas. Matikan bila mapel praktik harus tetap ke bengkel/lab.' },
      { t: 'Bagaimana mengisi aturan dari jadwal yang sudah ada?', j: 'Tombol "Isi dari jadwal yang tampil" di bawah peta (di Master: "Isi dari semua jadwal"): Utama = ruang non-teori paling sering dipakai kelas, Boleh = ruang lain yang pernah dipakai. Periksa sebelum disimpan.' },
      { t: 'Apa arti angka dan tanda ~ di matriks Mapel × ruang dan Guru × ruang?', j: 'Mapel × ruang: angka = urutan ruang prioritas, × = tidak boleh. Guru × ruang: ✓ = boleh, × = tidak boleh, ~ = berbeda antarkelas karena ada aturan khusus kelas (lihat jendela detail).' },
      { t: 'Apa arti sel berbingkai kuning putus-putus di matriks Mapel?', j: 'Ada aturan untuk mapel dan ruang itu pada lingkup lain dari yang sedang dipilih (satu kelas, guru tertentu, atau beberapa kelas/jurusan sekaligus). Klik sel untuk melihat aturannya; "Buka lingkup ini" memindahkan Anda ke lingkup itu (termasuk beberapa angkatan/jurusan sekaligus) agar bisa disunting. Tidak ada lagi lencana +N.' },
      { t: 'Bagaimana tahu kenapa mapel tertentu selalu di ruang tertentu?', j: '[[Periode & Jadwal › Ruang › Mapel × ruang]]: pilih kelasnya di Berlaku untuk, sel menampilkan hasil akhir kelas itu. Uraian lengkap semua pembatas beserta asalnya ada di [[Periode & Jadwal › Ruang › Pemeriksaan]] › Aturan ruang yang berlaku.' },
      { t: 'Bagaimana menutup ruang untuk ujian selama kegiatan?', j: 'Di [[Periode & Jadwal › Ruang › Ruang dipakai]] kegiatan itu, hapus centang ruang tersebut (sepanjang hari) atau atur jendela hari dan jam. Ruang lain tetap mengikuti induk.' },
      { t: 'Halaman Ruang terasa penuh. Dari mana mulai membaca?', j: 'Mulai dari peta [[Periode & Jadwal › Ruang › Kelas × ruang]]: satu baris per kelas, satu kolom per ruang. Kepala halaman menyebut lapisan yang diubah dan jumlah pengaturan khususnya. Daftar aturan mentah sengaja dipindah ke Pemeriksaan.' },
      { t: 'Apa arti sel berbingkai kuning di peta?', j: 'Sel itu diatur di lapisan yang sedang dibuka (Master, semester, atau kegiatan ini). Sel tanpa bingkai mewarisi induk atau tidak diatur.' },
      { t: 'Apa arti sel abu-abu kosong?', j: 'Tidak ada aturan untuk kelas dan ruang itu. Penyusun memilih ruang menurut jenis ruang mapel (lihat Master Data › Mapel).' },
      { t: 'Bagaimana tahu sel ini diatur dari mana?', j: 'Pilih kuas Lihat lalu klik sel. Jendela detail (pop-up) menyebut status, aturan asalnya (Master, semester, atau kegiatan), dan tombol untuk mengubahnya di lapisan ini.' },
      { t: 'Bagaimana mengubah banyak sel sekaligus?', j: 'Pilih kuas, lalu seret di atas sel. Klik nama kelas untuk satu baris, kode ruang untuk satu kolom, atau sel di baris abu-abu (Semua kelas, Jurusan …) untuk satu aturan seluruh kelompok itu. Bisa diurungkan dengan Urungkan.' },
      { t: 'Kuas "Ikut induk" untuk apa?', j: 'Menghapus pengaturan sel di lapisan ini sehingga sel kembali mengikuti induk (semester atau Master). Aturan di induk tidak tersentuh.' },
      { t: 'Kenapa kuas Utama tidak bisa dipakai untuk satu kolom atau jurusan?', j: 'Satu ruang Utama hanya untuk satu kelas, jadi kuas Utama hanya untuk satu sel. Gunakan kolom Ruang utama per kelas.' },
      { t: 'Apakah mengecat peta menghapus aturan mapel atau guru?', j: 'Tidak. Peta hanya menulis aturan per kelas. Aturan mapel dan guru tetap utuh dan disunting di matriks masing-masing.' },
      { t: 'Bagaimana mengatur ruang untuk kegiatan baru tanpa mengulang dari nol?', j: 'Di kepala [[Periode & Jadwal › Ruang]] kegiatan baru, pilih "Pakai profil…" (profil tersimpan) atau "Salin dari…" (semester/kegiatan lain). Lalu sesuaikan sel yang berbeda saja.' },
      { t: 'Bagaimana membuat profil ruang?', j: 'Setelah pengaturan ruang sebuah semester/kegiatan sesuai, tekan "Simpan sebagai profil", beri nama (mis. Ujian), lalu Simpan. Nama yang sama menimpa profil lama.' },
      { t: 'Apa saja yang ikut dalam profil ruang?', j: 'Semua pengaturan ruang lapisan itu: peta kelas × ruang, aturan mapel dan guru, ruang yang tidak dipakai (tab Ruang dipakai) beserta jendela jamnya, sakelar abaikan prioritas, dan sakelar Ruang Utama mengalahkan. Profil dari Master hanya berisi aturan akses.' },
      { t: 'Apakah "Pakai profil" atau "Salin dari" menghapus pengaturan yang ada?', j: 'Ya, pengaturan khusus di lapisan ini diganti seluruhnya dengan isi profil/sumber. Induk tidak berubah. Bisa diurungkan dengan Urungkan.' },
      { t: 'Bagaimana menghapus profil ruang?', j: 'Buka lipatan "Profil tersimpan" di kepala halaman Ruang, lalu Hapus pada profil itu. Pengaturan yang sudah dipasang di periode tidak ikut terhapus.' },
      { t: 'Apa fungsi "Kembalikan ke induk"?', j: 'Menghapus semua pengaturan ruang khusus di semester/kegiatan yang dibuka sehingga sepenuhnya mengikuti induk. Bisa diurungkan.' },
      { t: 'Apakah profil ruang ikut Sinkron ke GitHub?', j: 'Ya. Profil tampil sebagai butir bagian Ruang di jendela Sinkron, sama seperti Akses ruang Master.' },
      { t: 'Bagaimana melepas ruang prioritas mapel warisan hanya untuk kegiatan ini?', j: '[[Periode & Jadwal › Ruang › Mapel × ruang]] › klik nama mapel › "Lepas prioritas induk di sini". Mapel itu bebas memilih ruang selama kegiatan ini; induk tidak berubah.' },
      { t: 'Muncul kartu "Masih ada pengaturan ruang lama".', j: 'Data (mis. berkas lama atau data bawaan) masih membawa pengaturan ruang cara lama. Tekan "Lihat apa yang akan dipindah", lalu "Pindahkan sekarang". Bisa diurungkan.' },
      { t: 'Apa itu kolom "Hanya ruang… (cara lama)" di Mapel/Rombel?', j: 'Pengaturan lama yang masih terbaca. Kolom itu hanya tampil bila masih ada isinya; pindahkan ke Akses ruang dengan kartu Pindahkan.' },
      { t: 'Ruang prioritas yang menempel di beban?', j: 'Ruang prioritas per beban kini disimpan sebagai aturan mapel di Akses ruang. Di detail beban tampil nilai yang berlaku; mengubahnya menulis aturan mapel pada periode itu. Sakelar "Abaikan ruang prioritas semua beban pada periode ini" ada di panel Aturan ruang yang berlaku.' },
    ],
  },
  {
    id: 'admin-grid',
    judul: 'Mengubah jadwal manual',
    pembaca: 'admin',
    butir: [
      { t: 'Kenapa pada pekan yang ada hari libur, kartu hari itu tetap tampil di grid?', j: 'Jadwal reguler berlaku sepanjang semester, jadi grid admin tetap menampilkan kartu pada hari libur dengan penanda kecil LIBUR di kepala kolom. Mengubah kartu di kolom itu mengubah jadwal reguler hari tersebut untuk semua pekan. Pada tanggal libur sendiri tidak ada KBM: halaman publik menampilkan libur dan kapasitas pekan menghitungnya 0 JP.' },
      { t: 'Bagaimana mengosongkan grid untuk menyusun dari awal?', j: 'Pilih semester atau kegiatan di pohon, buka Grid jadwal, lalu tekan ikon tong sampah merah (Kosongkan jadwal…) dan setujui. Semua kartu sasaran itu terhapus (semua pekan, semua kelas; pada kegiatan hanya kelas berjadwal khusus). Beban, aturan, kantong, dan periode lain tetap. Urungkan (Ctrl+Z) mengembalikannya. Susun dari nol di Susun Otomatis juga mengganti seluruh jadwal sasaran tanpa perlu dikosongkan dulu.' },
      { t: 'Apa itu Tampungan di bawah grid?', j: 'Kartu yang jam pelajarannya tidak muat pada skema hari itu, misalnya pelajaran ke-10 pada hari yang memakai skema 9 jam. Seret ke sel yang tersedia atau ganti skema mingguan. Hari libur tidak memindahkan kartu ke Tampungan.' },
      { t: 'Kenapa sel berwarna merah saat menyeret?', j: 'Menempatkan di sana akan bentrok atau melanggar aturan. Alasannya tampil di kotak bawah layar.' },
      { t: 'Bagaimana menggeser hanya 1 JP dari kartu yang panjang?', j: 'Centang "Geser per 1 JP" di bilah grid (atau tahan Alt saat mulai menyeret), lalu seret dari jam yang ingin dipindah. Hanya jam itu yang ikut; kartunya terbelah. Melepas di atas pelajaran lain kelas yang sama menukar keduanya bila sah.' },
      { t: 'Bagaimana memecah kartu, misalnya OKN 10 JP disisipi BK?', j: 'Klik kartunya di jam yang ingin dikosongkan, lalu di Pecah kartu pilih "Jam ini saja ke kantong" (atau "Jam ini sampai akhir"). Seret BK ke celah itu, lalu seret bagian dari kantong ke tempat lain. Cara cepat: seret BK langsung ke atas jam OKN itu; bila sah keduanya bertukar.' },
      { t: 'Bagaimana melihat ruang yang masih kosong saat mengganti ruang?', j: 'Klik kartu jadwal, tekan Ganti ruang…. Tiap kartu ruang menunjukkan statusnya pada jam kartu itu: kosong, terisi sebagian jam, atau terisi beserta kelas dan mapel pemakainya, serta yang terlarang. Centang "Hanya jam ini" untuk melihat satu jam saja.' },
      { t: 'Bagaimana tetap menaruh walau bentrok?', j: 'Centang "Tempel paksa" (sel merah menjadi kuning) atau tahan Shift saat melepas. Bentroknya muncul di Inspector. "Tidak muat melewati jam terakhir" tetap ditolak.' },
      { t: 'Bagaimana memindah satu blok utuh?', j: 'Seret kartunya: seluruh JP berurutan ikut pindah.' },
      { t: 'Bagaimana menukar dua pelajaran?', j: 'Seret satu kartu ke atas kartu lain; bila sah, keduanya bertukar.' },
      { t: 'Bagaimana mengganti ruang satu pelajaran?', j: 'Klik kartunya, pilih ruang di dialog. Seluruh blok berurutan ikut; centang "hanya jam ini" untuk satu jam saja.' },
      { t: 'Bagaimana memarkir pelajaran sementara?', j: 'Seret ke panel Kantong, atau tombol "Ke kantong" di dialog slot. Di kantong, ruang dan JP bisa diubah; seret kembali ke sel untuk menaruh seluruh blok.' },
      { t: 'Apa beda "Lepas 1 JP" dan "Ke kantong"?', j: 'Lepas 1 JP mengembalikan satu jam ke daftar Belum terjadwal. Ke kantong memarkir seluruh blok agar mudah ditaruh kembali utuh.' },
      { t: 'Kartu di "Belum terjadwal" bertuliskan tidak muat pada skema pekan ini.', j: 'Jumlah jam pekan itu lebih kecil daripada beban. Seret ke sel yang tersedia, atau ganti skema mingguan pekan itu.' },
      { t: 'Posisi gulir melompat setelah mengubah sel?', j: 'Seharusnya tidak: posisi gulir grid dan halaman dipertahankan. Bila masih terjadi, laporkan langkahnya.' },
    ],
  },
  {
    id: 'admin-susun',
    judul: 'Susun Otomatis',
    pembaca: 'admin',
    butir: [
      { t: 'Cara menyusun mana yang saya pilih?', j: 'Awal semester: Susun dari nol. Ada jadwal dan hanya kurang sedikit: Lengkapi. Ada perubahan aturan dan ingin sedikit bergeser: Pertahankan jadwal saat ini. Kegiatan yang mirip induk: Mulai dari jadwal induk.' },
      { t: 'Susun Otomatis selesai sangat cepat dan tidak ada yang berubah.', j: 'Pada kegiatan, hanya kelas berstatus Jadwal sendiri yang disusun. Bila semua kelas Jadwal reguler, tidak ada yang disusun. Ubah status kelas di tab Kelas kegiatan.' },
      { t: 'Kenapa ada JP yang tidak tertempatkan?', j: 'Hasil menyebut alasan per beban: kapasitas pekan, guru sudah mengajar, ruang penuh atau terlarang, guru mengawas, dsb. Penyusun tidak pernah melanggar aturan wajib demi menempatkan JP.' },
      { t: 'Apakah aturan wajib bisa dilanggar penyusun?', j: 'Tidak. Guru, kelas, dan ruang tidak ganda (kecuali ruang dipakai bersama dan kelompok paralel), guru tidak tersedia, ruang terkunci, tugas mengawas, akses Tidak boleh, dan kapasitas hari selalu ditaati.' },
      { t: 'Apa arti tingkat Abaikan/Rendah/Sedang/Tinggi?', j: 'Seberapa kuat penyusun mengusahakan kerapian itu. Abaikan = tidak dipedulikan. Bawaan aplikasi ada pada Sedang atau Tinggi.' },
      { t: 'Bagaimana agar guru tidak punya banyak jam kosong?', j: '"Jam kosong guru seminim mungkin" ke Tinggi.' },
      { t: 'Bagaimana agar kelas mendapat mapel kejuruan seharian di lab/bengkel?', j: 'Di Susun Otomatis › Kerapian yang diutamakan, set "Hari kejuruan utuh" ke Tinggi dan pastikan "Kategori mapel kejuruan" cocok dengan kategori mapel produktif di Master Data (jumlah mapel yang cocok tampil di bawahnya). Lalu Susun dari nol. Hari tanpa kejuruan diarahkan ke ruang teori; mapel teori baru masuk lab/bengkel pada hari yang sebagian besar kejuruan. Untuk memaksa pembagian tertentu, isi pola pertemuan di tab Beban (mis. 10) atau taruh kartunya manual lalu pakai cara Lengkapi.' },
      { t: 'Kenapa masih ada hari campuran kejuruan dan teori?', j: 'Hari kejuruan utuh adalah kerapian, bukan aturan wajib. Hari campuran terjadi bila JP kejuruan tidak pas kelipatan satu hari (mis. 17 JP = 10 + 7, sisanya 3 JP teori), atau guru dan lab yang dibutuhkan sudah terpakai kelas lain pada hari itu. Menambah waktu menyusun atau menaikkan tingkatnya bisa membantu.' },
      { t: 'Kenapa masih ada kelas yang pindah ruang lebih dari sekali sehari?', j: 'Biasanya karena kapasitas: bila pada jam yang sama lebih banyak kelas belajar teori daripada jumlah ruang teori, sebagian kelas harus memakai lab atau ruang lain. Mapel yang terikat lab (mis. IT di lab komputer) di tengah hari juga membuat kelas keluar lalu kembali. Di akhir penyusunan, satu ruang seharian ditegakkan tanpa mengubah jam: mapel yang tidak terikat ruang dipindah ke ruang yang paling banyak dipakai kelas itu hari itu, dan bila ruang itu dipakai kelas lain, kelas lain itu digeser ke ruang kosong yang lain (juga pada cara Pertahankan). Sisa perpindahan biasanya karena mapel terikat ruang (lab, bengkel) atau semua ruang penuh di jam itu. Lihat Laporan ruang di Susun Otomatis untuk jam-jam yang penuh.' },
      { t: 'Kelas pindah ke ruang lain padahal ruang sebelumnya kosong di jam itu. Kenapa?', j: 'Biasanya karena jadwal itu hasil cara Pertahankan dari jadwal lama (ruang lama dipertahankan). Kini perapian ruang di akhir berlaku juga pada Pertahankan: jalankan lagi Susun Otomatis › Pertahankan jadwal saat ini (Hati-hati pun cukup; Sedang/Berani lebih leluasa). Jam tidak berubah, hanya ruangnya. Bila masih pindah, cek apakah ruang itu Cadangan atau Tidak boleh bagi mapel/guru tersebut di matriks ruang.' },
      { t: 'Bagaimana agar satu ruang (mis. lab I1) seminimal mungkin dipakai?', j: 'Tandai ruang itu **C Cadangan**: di Kelas × ruang untuk kelas-kelasnya (berlaku untuk semua mapel kelas itu), di Mapel × ruang untuk mapel tertentu (mis. mapel produktif), atau di Guru untuk beban guru tertentu. Ruang Cadangan baru dipakai bila semua ruang pilihan utama penuh di jam itu. Mapel yang memang harus di sana (mis. KIK) diberi angka prioritas di Mapel × ruang: prioritas mapel mengalahkan Cadangan kelas. Ruang Cadangan juga tidak dipakai menumpang pada hari kejuruan. Setelah mengubah, jalankan Susun dari nol (atau Pertahankan dengan Berani).' },
      { t: 'Bagaimana agar kelas tidak berpindah-pindah ruang?', j: '"Satu kelas satu ruang seharian" dan "Kelas tidak sering pindah ruang" ke Tinggi, ditambah ruang Utama di Akses ruang.' },
      { t: 'Bagaimana agar PJOK pagi?', j: 'Isi "Kode mapel pagi" dengan PJO dan "Batas pagi" (mis. 11:00), lalu atur tingkat "Mapel pagi diselesaikan sebelum batas jam". Ini diusahakan, bukan wajib.' },
      { t: 'Bagaimana membatasi JP guru per hari?', j: 'Isi "Batas JP guru per hari" (bawaan 8) dan atur tingkat "Guru tidak mengajar melebihi batas JP sehari". Batas ini diusahakan, bukan wajib.' },
      { t: 'Apa arti "Seberapa berani menggeser"?', j: 'Untuk cara Pertahankan dan Mulai dari induk: Hati-hati hanya menggeser yang perlu; Sedang dan Berani makin leluasa memindahkan pelajaran lain demi kerapian dan agar sisa JP tertampung.' },
      { t: 'Apa arti "Ruang prioritas boleh diganti"?', j: 'Bila ruang prioritas penuh atau terkunci, penyusun boleh memakai ruang lain yang diizinkan (dihitung kurang rapi). Bila dimatikan, ruang prioritas menjadi syarat.' },
      { t: 'Kenapa hasilnya sama setiap kali?', j: 'Penyusun memakai benih acak tetap: data dan pengaturan yang sama menghasilkan jadwal yang sama. Ubah pengaturan, cara, atau waktu untuk hasil lain.' },
      { t: 'Berapa lama penyusunan?', j: 'Pilihan Otomatis berhenti bila 15 detik tidak ada perbaikan, paling lama 4 menit. Pilihan 10–120 detik adalah batas keras.' },
      { t: 'Apakah hasil langsung mengganti jadwal?', j: 'Tidak. Tekan Terapkan ke jadwal untuk memakainya; bisa diurungkan.' },
      { t: 'Apa itu laporan ruang?', j: 'Lipatan di Susun Otomatis untuk memeriksa apakah ruang cukup. Baris teratas adalah kesimpulannya: cukup, jadwal belum lengkap, atau ada yang perlu dibetulkan. Di bawahnya satu baris per jenis ruang berisi berapa JP terisi dari yang tersedia dalam sepekan penuh. Angka selengkapnya ada di lipatan "Statistik lengkap".' },
      { t: 'Bagaimana membaca "Statistik lengkap" di Laporan ruang?', j: 'Tabel "Hubungan angka": baris = jenis ruang yang diutamakan pelajaran, kolom = jenis ruang yang ditempati di jadwal sekarang. Angka di diagonal (tebal) berarti dapat ruang sesuai pilihan; angka lain berarti pindah ke jenis lain. Untuk tiap jenis: butuh − pindah ke jenis lain + titipan dari jenis lain = terisi; daya tampung − terisi = sisa. Lipatan lain memecah angka per hari, mapel, jurusan, ruang, dan jam.' },
      { t: 'Apa arti angka dan warna di "Per jam (peta hari × jam)"?', j: 'Tiap kotak adalah satu hari (baris) pada satu jam ke- (kolom). Angkanya jumlah ruang jenis itu yang terpakai, mis. 11 pada Ruang teori yang punya 15 ruang berarti 11 terisi dan 4 kosong. Hijau = terpakai kurang dari 70% ruang, kuning = 70% atau lebih tetapi masih ada yang kosong, merah = semua terisi. Rentang angka tiap warna tertulis di atas tiap tabel. Kotak abu-abu tanpa angka berarti tidak ada jam pelajaran.' },
      { t: 'Apa arti "Dibantu ruang lain" di Laporan ruang?', j: 'Pelajaran yang mengutamakan jenis ruang itu lebih banyak daripada daya tampungnya, jadi sebagian memakai jenis ruang lain yang diizinkan. Ini bukan masalah selama kesimpulan di atasnya "Ruang cukup". Urutan jenis ruang diatur di Master Data › Mapel.' },
      { t: 'Bagaimana melihat ruang teori membantu lab/bengkel (atau sebaliknya)?', j: 'Di Laporan ruang, batang tiap jenis ruang menunjukkan bagian yang dipakai pelajarannya sendiri, titipan dari jenis lain (warna pelajaran asalnya), dan yang kosong. Di bawahnya, "Siapa memakai ruang siapa" menyebut berapa JP yang menumpang dan mapel apa saja.' },
    ],
  },
  {
    id: 'admin-inspektur',
    judul: 'Bentrok dan pemeriksaan',
    pembaca: 'admin',
    butir: [
      { t: 'Apa yang dihitung di lencana "Bentrok"?', j: 'Bentrok guru/kelas/ruang dan pelanggaran aturan (ruang terlarang, guru tidak tersedia, ruang terkunci, pengawas, JP melebihi beban). Kurang JP, slot tanpa ruang, dan slot tidak muat dilaporkan sebagai peringatan (angka kuning di tab).' },
      { t: 'Bagaimana menerima bentrok sebagai keputusan lapangan?', j: 'Tombol Terima… di Conflict Inspector atau dialog slot, isi catatan. Masalah itu tidak dihitung bentrok tetapi tetap terlihat. Bila jadwal berubah, penerimaan gugur sendiri.' },
      { t: 'Kenapa Terapkan tidak bisa ditekan?', j: 'Masih ada pelanggaran yang belum diputuskan pada pekan yang belum berakhir. Bereskan atau terima, atau centang "Terapkan meskipun masih ada N pelanggaran" sebagai keputusan sadar.' },
      { t: 'Inspector memeriksa pekan yang mana?', j: 'Sasaran yang sedang dipilih (semester atau kegiatan) pada pekan acuan. Pemeriksaan Terapkan memeriksa semua pekan yang belum berakhir di semua semester.' },
    ],
  },
  {
    id: 'admin-terbit',
    judul: 'Terapkan dan Sinkron',
    pembaca: 'admin',
    butir: [
      { t: 'Kenapa ada mapel di kelompok "Belum dikategorikan" di halaman publik?', j: 'Isi kolom Kategori di [[Master Data › Mapel]], lalu Terapkan. Guru mengikuti kategori mapel pada isian "Mapel yang diampu".' },
      { t: 'Nama ruang sudah diubah, tetapi halaman publik masih nama lama.', j: 'Halaman publik membaca data versi terbit. Tekan Terapkan; Sinkron saja tidak mengubah halaman publik.' },
      { t: 'Internet lancar, tetapi Sinkron atau Terapkan selalu "terputus" di data seluler.', j: 'Di Chrome, ketuk ikon di kiri alamat situs › Izin › nyalakan Jaringan lokal, muat ulang halaman, lalu coba lagi. Sebagian operator memberi GitHub alamat yang dianggap jaringan lokal sehingga diblokir sampai diizinkan.' },
      { t: 'Apa beda Terapkan dan Sinkron?', j: 'Terapkan menerbitkan versi publik yang tersaring (data/terbit/jadwal.json). Sinkron menyimpan seluruh data kerja admin (data/admin/proyek.json) agar bisa dipakai di perangkat lain. Keduanya ke repo GitHub yang sama, tetapi berkas berbeda.' },
      { t: 'Bisakah menerapkan tanpa membuka tab Terapkan?', j: 'Bisa. Di [[Jadwal Berlangsung]], tombol hijau **Terapkan** muncul di samping lencana "Belum diterapkan". Jendela kecilnya berisi pemeriksaan bentrok, PIN bila brankas terkunci, dan catatan perubahan untuk pesan commit. Tombol itu tidak muncul bila draf sudah sama dengan yang tayang.' },
      { t: 'Arti LOKAL, TERKUNCI, dan TERSAMBUNG di tombol Sinkron?', j: 'LOKAL (abu-abu): perangkat ini tidak punya token GitHub; draf hanya di peramban ini, tetapi Sinkron tetap bisa mengambil data dari GitHub. TERKUNCI (kuning): token tersimpan tetapi PIN belum dimasukkan pada sesi ini. TERSAMBUNG (hijau): token terbuka, Sinkron bisa mengirim ke GitHub. Fungsi klik sama dalam ketiga keadaan.' },
      { t: 'Apakah Terapkan juga menyimpan draf saya ke GitHub?', j: 'Tidak. Lakukan Sinkron terpisah agar data kerja tersimpan.' },
      { t: 'Apa saja yang tidak ikut terbit?', j: 'Aturan dan akses ruang, catatan admin kegiatan, pelanggaran yang diterima, ruang terkunci, tugas mengawas, kelas tanpa ruang, kantong sementara, preferensi penyusun, dan pengaturan Asisten.' },
      { t: 'Terapkan berhasil tetapi tidak ada commit baru.', j: 'Isi versi terbit sama dengan yang sudah ada di repo, jadi tidak perlu commit.' },
      { t: 'Muncul "Sambungan ke GitHub terputus" atau "GitHub tidak selesai menjawab".', j: 'Aplikasi sudah mencoba ulang otomatis (baca sampai 3 kali; kirim diperiksa dulu lalu diulang sekali) sebelum pesan ini muncul. Tekan Coba lagi. Bila terus gagal di satu jaringan (mis. data seluler) tetapi berhasil di jaringan lain, buka Detail teknis di bawah pesan, tekan Salin detail teknis, dan kirimkan ke pengelola aplikasi: isinya jejak tiap percobaan (status HTTP atau jenis galat, ukuran, lama), jenis jaringan menurut peramban, dan versi peramban, tanpa token. Saat pengiriman terputus, data di GitHub tidak pernah tertimpa tanpa diperiksa.' },
      { t: 'Muncul "Perangkat sedang tidak tersambung ke internet".', j: 'Peramban melaporkan perangkat luring, jadi aplikasi tidak mencoba sama sekali. Nyalakan data seluler atau WiFi, lalu Coba lagi.' },
      { t: 'Muncul "GitHub sedang gangguan (HTTP 5xx)".', j: 'Masalah di sisi GitHub, bukan di perangkat. Sudah dicoba ulang otomatis; tunggu beberapa menit. Status GitHub bisa dilihat di githubstatus.com.' },
      { t: 'Muncul galat 409 atau 422 saat Terapkan/Sinkron.', j: 'Berkas di GitHub berubah sejak dibaca (mis. admin lain menyimpan). Ulangi; Sinkron memuat ulang perbandingan dan tidak menimpa apa pun.' },
      { t: 'Bagaimana kembali ke versi publik sebelumnya?', j: 'Semua versi yang pernah diterapkan atau disinkron tersimpan di riwayat commit GitHub. Ambil berkas lamanya dari sana dan Impor JSON, lalu Terapkan lagi.' },
      { t: 'Bisakah dua admin bekerja bersamaan?', j: 'Bisa, dengan disiplin: masing-masing Sinkron sebelum dan sesudah bekerja. Gabung otomatis mengambil yang hanya berubah di satu sisi; yang berubah di kedua sisi dipilih manual.' },
      { t: 'Bagaimana aplikasi lain (SIMbioTE, TIM IT) mengambil data jadwal?', j: 'Paling mudah lewat satu link: alamat situs ditambah /api/pekan-ini.json. Berkas itu memuat kalender pekan ini dan semua kelas, guru, serta ruang lengkap dengan info dan jadwalnya. Sabtu dan Minggu sudah berisi pekan berikutnya, dan berkasnya diperbarui tiap Terapkan serta tiap lewat tengah malam. Versi lanjutan, API v1: alamat situs ditambah /api/v1/. Mulai dari meta.json (versi, waktu Terapkan, rentang tanggal, daftar berkas), lalu ambil yang perlu dengan satu permintaan: pekan/SENIN.json untuk semua kelas satu pekan, pekan/SENIN/kelas/SLUG.json (atau guru/, ruang/) untuk satu kelas, guru, atau ruang satu pekan, hari/TANGGAL.json untuk satu tanggal, atau kelas/, guru/, ruang/ untuk satu entitas sepanjang semester. Untuk yang awam, buka alamat situs ditambah /api/ (juga lewat tautan API di kaki halaman publik): pilih Halaman web, Google Sheets, PHP, Python, atau curl, salin kodenya, tempel, jalankan. API lanjutan ada di bagian paling bawah halaman itu. Spesifikasi lengkap ada di docs/API.md di repo.' },
      { t: 'Kapan API ikut berubah setelah Terapkan?', j: 'Otomatis, bersamaan dengan halaman publik: setelah Terapkan, GitHub membangun ulang situs (beberapa menit), lalu cache GitHub Pages bisa menahan berkas lama sampai sekitar 10 menit. Aplikasi lain cukup memeriksa idTerbit di meta.json; bila berubah, data baru sudah tersedia.' },
      { t: 'Apa saja yang ada di API?', j: 'Kode dan nama guru (dengan gelar, sama seperti di halaman publik), kelas, ruang, mapel, skema jam, kalender kegiatan, dan jadwal per tanggal. Yang tidak ada: NIP, tanggal lahir, aturan dan akses ruang, catatan admin, tugas mengawas, dan id internal aplikasi.' },
      { t: 'Apakah data admin di GitHub bisa dibaca orang lain?', j: 'Ya, repo ini publik. Jangan menulis data pribadi di catatan atau di chat Asisten.' },
    ],
  },
  {
    id: 'admin-ai',
    judul: 'Asisten AI',
    pembaca: 'admin',
    butir: [
      { t: 'Apa yang dibutuhkan untuk memakai Asisten?', j: 'Cukup kunci API Gemini (gratis dari Google AI Studio), tanpa PIN. Bisa memakai beberapa kunci dari akun berbeda agar jatah harian lebih longgar. Token GitHub dan PIN hanya perlu bila riwayat ingin disinkron ke GitHub.' },
      { t: 'Status sinkron Asisten tertulis "Lokal". Apakah rusak?', j: 'Tidak. Lokal berarti token GitHub tidak diisi (atau terkunci), sehingga riwayat percakapan hanya tersimpan di perangkat ini. Asisten tetap bekerja penuh. Untuk menyinkronkan, isi token GitHub (dengan PIN) di Pengaturan Asisten. "Lokal · token terkunci" berarti token ada tetapi PIN belum dimasukkan.' },
      { t: 'Guru lain memakai Asisten dengan kuncinya sendiri. Apakah data asli aman?', j: 'Ya. Kunci API orang itu hanya tersimpan di perambannya sendiri dan tidak pernah terkirim ke Anda atau ke repo. Usulan Asisten yang diterapkannya hanya mengubah draf di perangkatnya. Halaman publik dan data di GitHub hanya bisa diubah lewat Terapkan atau Sinkron, yang memerlukan token GitHub ber-PIN.' },
      { t: 'Dulu kunci API saya ada di brankas ber-PIN. Apa yang berubah?', j: 'Saat brankas lama dibuka (dengan PIN, atau otomatis bila PIN masih diingat perangkat), kunci API dipindahkan ke penyimpanan tanpa PIN dan brankas hanya berisi token GitHub. Bila jendela Asisten meminta kunci baru, isi PIN lama di kotak "Sudah pernah menyiapkan asisten dengan PIN?" untuk memindahkannya.' },
      { t: 'Apakah Asisten bisa langsung mengubah jadwal?', j: 'Tidak. Asisten mengusulkan perubahan, kode memeriksanya, lalu Anda memilih dan menekan Terapkan. Setelah itu masih bisa Urungkan.' },
      { t: 'Bagaimana menerapkan sebagian usulan saja?', j: 'Hilangkan centang butir yang tidak diinginkan; tombol berubah menjadi "Terapkan N dari M". Sisa usulan diperiksa ulang sebelum dipakai.' },
      { t: 'Apa itu Sasaran percakapan?', j: 'Periode yang dibicarakan: ikuti tampilan, atau semester/kegiatan tertentu. Perubahan beban berlaku pada sasaran, kecuali Anda menyebut "semua periode", "semua semester", atau periode tertentu.' },
      { t: 'Contoh permintaan yang bisa dikerjakan?', j: '"Kurangi kelebihan JP di Genap", "Samakan beban Genap dengan Gasal", "XII TE 1 ruang utama D1", "Jurusan TE tidak boleh memakai lab AT", "PSRT hanya di D1 dan B3", "Pak X tidak bisa Jumat", "Tambah agenda rapat 12 Januari", "Geser ASAS satu pekan", "Susun ulang kegiatan ini, pertahankan jadwal", "Jam kosong guru seminim mungkin".' },
      { t: 'Bisakah Asisten menyusun jadwal?', j: 'Bisa. Penyusunan berjalan di dalam chat dengan bilah progres; hasilnya dipakai lewat "Terapkan jadwal ini". Jendela boleh ditutup selama berjalan.' },
      { t: 'Muncul "Semua kunci sedang di batas per menit".', j: 'Batas permintaan per menit model gratis tercapai. Tunggu sebentar atau tambah kunci dari akun lain. Model cadangan dicoba berurutan otomatis.' },
      { t: 'Muncul "Tidak bisa menghubungi Google".', j: 'Koneksi internet terputus. Periksa sinyal lalu tekan Coba lagi.' },
      { t: 'Apa yang dikirim ke Google?', j: 'Ringkasan data jadwal (kode guru, kelas, mapel, ruang, beban, aturan, kalender) dan pesan Anda, termasuk nama yang Anda ketik atau yang ada di lampiran. Daftar nama guru tidak dikirim. Tidak ada NIP, tanggal lahir, token, atau PIN.' },
      { t: 'Dari mana nama guru di jawaban Asisten?', j: 'Dari Master Data di perangkat Anda. Model AI hanya menerima kode, jadi aplikasi yang mengisi namanya. Bila muncul peringatan nama tidak ada di Master Data, jangan dipakai.' },
      { t: 'Di mana riwayat percakapan disimpan?', j: 'Di peramban (IndexedDB), dan bila sinkron menyala, di data/admin/ai.json di GitHub (otomatis 45 detik setelah perubahan). Repo publik: isi percakapan dapat dibaca siapa pun yang tahu alamatnya.' },
      { t: 'Bagaimana mengatur model dan batas?', j: 'Pengaturan di jendela Asisten: model utama, model cadangan (satu per baris, berurutan), batas per menit dan per hari, serta catatan pemakaian hari ini.' },
      { t: 'Berapa banyak percakapan yang disimpan?', j: 'Sampai 150 percakapan; yang lebih lama dibuang otomatis.' },
      { t: 'Di mana melihat permintaan yang dijawab asisten dengan "belum bisa"?', j: 'Jendela Asisten › Riwayat › "Catatan: belum bisa". Daftar diambil otomatis dari riwayat percakapan (ikut tersinkron). Tombol Salin semua menyalinnya untuk dibahas.' },
      { t: 'Bisakah asisten mengubah matriks ruang (kelas, guru, mapel × ruang)?', j: 'Bisa. Contoh: "XII TE 1 ruang utamanya D1", "Pak ADN boleh di B3", "mapel PRE kelas XII TE hanya di B3", "hapus pengaturan B3 untuk ADN", "simpan pengaturan ruang ini sebagai profil Ujian", "pakai profil Ujian di kegiatan ini", "bagi ruang Utama yang berebut". Hasilnya langsung terlihat di matriks setelah Terapkan.' },
      { t: 'Bisakah asisten mengecek kelas yang masih pindah ruang (moving) dalam sehari?', j: 'Bisa, untuk sasaran chat yang dipilih. Kode menghitung urutan ruang tiap kelas per hari (mis. "XI TE 2 Rab J3→D1→J3, 2x") dan asisten menjawab dari daftar itu, termasuk bila Anda mengecualikan ruang tertentu ("selain G1"). Sebelum 10 Des 2026 asisten menyimpulkan sendiri dari grid dan pernah keliru menjawab "tidak ada".' },
      { t: 'Bisakah asisten menjawab pemakaian ruang di semester lain?', j: 'Sebagian. Untuk jadwal induk semester lain asisten menerima daftar ruang → kelas yang memakainya sepekan, jadi pertanyaan seperti "di Gasal apakah AT pernah memakai S1?" dijawab dari data. Jam, hari, dan jadwal kegiatan semester lain tidak dikirim: ganti Sasaran ke semester itu bila perlu rinciannya.' },
      { t: 'Apa beda "ruang J khusus TE" dan "ruang J boleh untuk TE"?', j: '"Khusus TE" = TE boleh dan jurusan lain tidak boleh (asisten mengusulkan dua baris: boleh untuk TE, tidak untuk AT dan DKV). "Boleh untuk TE" hanya membuka ruang bagi TE tanpa menutupnya bagi yang lain. Periksa kartu usulan sebelum Terapkan.' },
      { t: 'Asisten berkata "Saya telah menambahkan..." padahal belum saya terapkan?', j: 'Tidak ada yang berubah sebelum Anda menekan Terapkan di kartu usulan. Sejak 10 Des 2026 asisten diminta menulis jawabannya sebagai usulan; bila masih muncul kalimat seperti itu, abaikan dan lihat kartu usulannya.' },
      { t: 'Asisten tidak paham permintaan saya.', j: 'Sebut kode kelas, mapel, guru, dan ruang persis seperti di aplikasi, dan periode yang dimaksud. Bila operasinya belum ada, Asisten menyatakan "Belum didukung".' },
    ],
  },
  {
    id: 'admin-impor',
    judul: 'Impor dan ekspor',
    pembaca: 'admin',
    butir: [
      { t: 'Format Excel apa yang bisa diimpor?', j: 'Sheet PEMBAGIAN TUGAS: baris judul berisi "MATA PELAJARAN", kolom tingkat/jurusan/nomor rombel, isi sel = JP. Satu guru boleh beberapa baris mapel (sel nama digabung).' },
      { t: 'Apa yang diganti saat menerapkan impor Excel?', j: 'Guru, mapel, rombel, dan beban diganti; jadwal dikosongkan. Ruang, skema, dan kalender dipertahankan. Simpan dataset atau Ekspor JSON dulu.' },
      { t: 'Bagaimana mengubah kode guru/mapel hasil impor?', j: 'Di pratinjau impor, sebelum Terapkan. Setelahnya di Master Data.' },
      { t: 'Bagaimana mengekspor jadwal ke Excel?', j: 'Tombol Ekspor di kepala admin, pilih Excel: lembar Kelas, Guru, Ruang, Daftar, Beban guru, Kode untuk pekan acuan.' },
      { t: 'Di mana Impor Excel?', j: 'Lewat tombol [[Impor › Excel]] di kepala admin. Tombol Impor › JSON untuk memulihkan cadangan atau berkas admin dari GitHub.' },
      { t: 'Apa isi Ekspor JSON?', j: 'Paket cadangan lengkap: draf, dataset tersimpan, pengaturan dan riwayat Asisten, penanda sinkron, dan (bila dicentang) brankas terenkripsi.' },
      { t: 'Bagaimana memindah semua data ke perangkat baru?', j: 'Ekspor JSON di perangkat lama (centang brankas bila ingin membawa token GitHub), lalu Impor JSON di perangkat baru. Kunci API Gemini dimasukkan lagi di perangkat baru. Atau cukup Sinkron bila hanya draf.' },
    ],
  },
  {
    id: 'admin-feedback',
    judul: 'Feedback',
    pembaca: 'admin',
    butir: [
      { t: 'Kenapa tombol Feedback tidak muncul di halaman publik?', j: 'Alamat penerima belum disimpan, atau belum di-[[Terapkan]] sesudah disimpan. Cek halaman [[Feedback]].' },
      { t: 'Di mana kiriman Feedback disimpan?', j: 'Di Google Sheet "Feedback Jadwal" dan folder screenshot di Drive akun yang memasang skrip, bukan di repo GitHub.' },
      { t: 'Halaman Feedback bilang "Kunci admin salah".', j: 'Buka **Setelan** di halaman Feedback, isi kunci dari log fungsi **siapkan**. Lupa kuncinya: jalankan **siapkan** lagi, kunci yang sama ditampilkan.' },
      { t: 'Penerima tidak bisa dihubungi.', j: 'Pastikan deployment aksesnya **Siapa saja** dan alamatnya berakhiran /exec. Sesudah mengubah skrip, buat versi baru lewat Kelola deployment agar alamatnya tetap.' },
      { t: 'Apa batas kiriman Feedback?', j: 'Pesan 2000 huruf, 2 gambar (dikecilkan otomatis), 5 kiriman per perangkat per hari. Penerima menolak lebih dari 8 kiriman per menit atau 150 per hari dari semua orang. Halaman admin menampilkan 300 kiriman terbaru.' },
    ],
  },
  {
    id: 'tetap',
    judul: 'Ketentuan tetap aplikasi (tanpa tombol)',
    pembaca: 'admin',
    butir: [
      { t: 'Apakah ada aturan tersembunyi di kode?', j: 'Semua aturan yang bisa berbeda antarsekolah atau antarsemester dapat diatur di layar. Yang tetap (tanpa tombol) dicantumkan di sini, di lipatan "Perilaku tetap penyusun" (Susun Otomatis), dan "Perilaku tetap sistem" (panel Aturan ruang yang berlaku).' },
      { t: 'Ketentuan tetap penyusun apa saja?', j: '@@PENYUSUN@@' },
      { t: 'Ketentuan tetap soal ruang apa saja?', j: '@@RUANG@@' },
      { t: 'Batas lain yang tetap?', j: `- Urungkan menyimpan 100 langkah terakhir per sesi.
- Satu hari paling banyak 15 jam pelajaran.
- Asisten AI: paling banyak 150 percakapan tersimpan; satu beban yang dibuat atau diubah Asisten paling banyak 20 JP.
- Kategori mapel yang tidak diisi manual ditebak dari daftar kode yang dikenal (lihat Tanya-jawab Master data).
- Lama PIN diingat: 0, 1, 7, atau 30 hari.
- Riwayat Asisten disinkron otomatis 45 detik setelah perubahan (bisa dimatikan).
- Penerimaan bentrok (Terima…) dikenali dari pesannya; bila jadwal berubah, penerimaan gugur.
- Logo dikecilkan ke sisi terpanjang 256 px; favicon 64×64 px.` },
    ],
  },
];
