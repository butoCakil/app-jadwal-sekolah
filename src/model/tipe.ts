// Tipe data inti. Hari memakai indeks 0..5 (Senin..Sabtu); jumlah hari kerja = panjang pola reguler (5 atau 6). Tanggal memakai string ISO "YYYY-MM-DD".

export const NAMA_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'] as const;
/** Jumlah hari kerja yang boleh dipilih. */
export const PILIHAN_HARI_KERJA = [5, 6] as const;

export type JenisBaris = 'nonKbm' | 'kbm' | 'istirahat';

export interface BarisSkema {
  id: string;
  tipe: JenisBaris;
  kegiatan: string;
  /** menit */
  durasi: number;
}

export interface Skema {
  id: string;
  nama: string;
  /** "HH:MM" */
  jamMulai: string;
  warna: string;
  baris: BarisSkema[];
}

/** Id skema per hari kerja (Senin dst); panjangnya = jumlah hari kerja (5 atau 6). */
export type PolaMinggu = string[];

/** Pola mingguan selain pola reguler (default). */
export interface PolaBernama {
  id: string;
  nama: string;
  pola: PolaMinggu;
}

export type JenisKegiatan = 'TKA' | 'PKL' | 'ASAS' | 'ASAJ' | 'UKK' | 'ujian' | 'upacara' | 'rapor' | 'libur' | 'lain';

/** Alasan kelas tidak belajar di sekolah (mis. PKL, UKK): singkatan untuk tabel dan nama lengkap untuk keterangan. */
export interface KeteranganKelas {
  kode: string;
  nama: string;
}
export type KeteranganTingkat = Partial<Record<'X' | 'XI' | 'XII', KeteranganKelas>>;

export interface Kegiatan {
  id: string;
  nama: string;
  jenis: JenisKegiatan;
  mulai: string;
  selesai: string;
  /** Pola mingguan yang dipakai pada periode ini (id pola; kosong = pola default). */
  polaId?: string;
  /** Format lama (pola tertanam); dipindah ke `polaLain` saat data dimuat. */
  pola?: PolaMinggu;
  rombelTidakAktif: string[];
  /** Alasan rombel tidak aktif per tingkat selama kegiatan ini (mis. kelas XII = UKK); dipakai halaman publik. Tingkat tanpa alasan memakai alasan semester. */
  keteranganTingkat?: KeteranganTingkat;
  /** Keterangan untuk pengunjung halaman publik (ikut terbit, tidak seperti `catatan` yang khusus admin). */
  keteranganPublik?: string;
  /** Versi jadwal yang dipakai pada periode ini (kosong = reguler) */
  versiId?: string;
  /**
   * Rombel yang punya jadwal dan beban khusus pada kegiatan ini; rombel aktif lain mengikuti jadwal induk (reguler) secara langsung.
   * Kosong (undefined) = data lama: semua rombel aktif memakai versi kegiatan ini apa adanya.
   */
  rombelTerdampak?: string[];
  /** Semester induk kegiatan ini. Kosong = semester yang memuat tanggal mulainya. */
  semesterId?: string;
  /**
   * Agenda kalender akademik (referensi): tampil di kalender dan Jadwal Berlangsung, tetapi tidak mengubah jadwal, pola jam,
   * kelas aktif, atau KBM (termasuk agenda berjenis libur).
   */
  agenda?: boolean;
  /** Sasaran agenda menurut kalender akademik, mis. "X, XII" atau "semua". */
  untuk?: string;
  /** Hanya agenda berjenis libur: tanggal merah yang siswanya tetap berangkat, jadi jadwal tetap berjalan (jenis aslinya tidak diubah). */
  tetapMasuk?: boolean;
  /** Hari dalam pekan (0 = Senin) tempat kegiatan berlaku di dalam rentang tanggal. Kosong = setiap hari kerja. */
  hariBerlaku?: number[];
  /**
   * Aturan guru/ruang yang berlaku HANYA selama kegiatan ini, ditambahkan ke aturan global (Master Data > Aturan & kondisi).
   * Bentuknya sama dengan aturan global; id unik di seluruh proyek.
   */
  aturan?: Aturan[];
  /** Id aturan global yang tidak berlaku selama kegiatan ini (mis. guru yang biasanya tidak tersedia hari Jumat, tetapi untuk ujian tersedia). */
  aturanDiabaikan?: string[];
  /** Ruang yang dipesan kegiatan (mis. lab komputer untuk TKA, ruang teori untuk ujian, bengkel untuk UKK): tidak boleh dipakai pelajaran lain selama kegiatan. */
  ruangKunci?: KunciRuang[];
  /** Ruang yang dibuka khusus kegiatan ini meski induk tidak memakainya (menimpa pengaturan ruang induk). */
  ruangBuka?: string[];
  /** Penyesuaian aturan jurusan × ruang untuk kegiatan ini (menimpa penyesuaian induk dan aturan global). */
  jurusanRuang?: JurusanRuang;
  /** Ruang tetap per kelas (rombelId → ruangId): semua mapel kelas itu diusahakan di ruang ini sepanjang hari. Pada kegiatan, "" = tidak diatur (menimpa induk). */
  ruangKelas?: Record<string, string>;
  /** true (bawaan bila ruang tetap diisi) = ruang tetap kelas mengalahkan ruang prioritas mapel; false = mapel terikat ruang prioritas tetap di ruangnya. */
  ruangKelasMutlak?: boolean;
  /** true = ruang prioritas yang menempel di tiap beban (dari jadwal aSc atau diatur manual) diabaikan penyusun pada periode ini; ruang ditentukan jenis ruang mapel, larangan, dan ruang tetap kelas. Tiap kegiatan punya sakelar sendiri (tidak mewarisi induk). */
  abaikanPrioritas?: boolean;
  /** Akses ruang untuk kegiatan ini (menimpa induk dan Master, ruang demi ruang). */
  akses?: AturanAkses[];
  /** Kegiatan ini memakai tugas mengawas (tampilkan bagian pengawas di tab Info). Otomatis aktif bila sudah ada tugas. */
  pakaiPengawas?: boolean;
  /** Tugas mengawas: guru yang bertugas pada tanggal dan jam tertentu tidak boleh mengajar pada jam itu. */
  pengawas?: TugasPengawas[];
  /** Rombel yang belajar tanpa ruang selama kegiatan (mis. PJJ): slotnya tidak dilaporkan "belum punya ruang". */
  rombelTanpaRuang?: string[];
  /**
   * Kelas berstatus "Kegiatan": di sekolah mengikuti kegiatan tanpa pelajaran (classmeet, rapor). Tampil "nama kegiatan · ruang"
   * (ruang = Utama di Akses ruang); tidak punya slot pelajaran selama kegiatan.
   */
  rombelDiSekolah?: string[];
  /** Alasan tidak di sekolah per kelas (rombelId → alasan); menimpa alasan tingkat kegiatan ini dan semester. */
  alasanKelas?: Record<string, KeteranganKelas>;
  /** Data lama (sebelum 17 Des 2026): seluruh kelas aktif berstatus Kegiatan. Dipindah ke `rombelDiSekolah` oleh migrasiPola. */
  diSekolah?: boolean;
  /** Hanya di berkas terbit: ruang utama per kelas (rombelId → ruangId) untuk kelas `rombelDiSekolah`, karena akses ruang tidak ikut terbit. */
  ruangKegiatan?: Record<string, string>;
  catatan?: string;
}

/** Sekelompok ruang yang terkunci selama kegiatan. */
export interface KunciRuang {
  id: string;
  ruangIds: string[];
  /** Hari (0 = Senin) tempat ruang terkunci, di dalam hari kegiatan berlaku. Kosong = semua hari kegiatan. */
  hari?: number[];
  /** Jendela waktu jam dinding "HH:MM"; JP yang beririsan dianggap terkunci. Kosong (keduanya) = sepanjang hari. */
  mulai?: string;
  selesai?: string;
  catatan?: string;
}

/** Satu tugas mengawas. Jam memakai waktu jam dinding "HH:MM"; JP yang beririsan dengan rentang itu dianggap sibuk. */
export interface TugasPengawas {
  id: string;
  guruId: string;
  /** "YYYY-MM-DD" */
  tanggal: string;
  mulai: string;
  selesai: string;
  /** Ruang yang diawasi (keterangan saja). */
  ruangId?: string;
  catatan?: string;
}

/** Periode induk (satu semester): jadwal reguler, beban, dan kelas yang tidak aktif di luar kegiatan. */
export interface Semester {
  id: string;
  nama: string;
  mulai: string;
  selesai: string;
  /** Rombel tidak aktif di luar kegiatan (mis. PKL sepanjang semester). */
  rombelTidakAktif: string[];
  /** Alasan rombel tidak aktif per tingkat di luar kegiatan (mis. kelas XI = PKL). */
  keteranganTingkat?: KeteranganTingkat;
  /** Alasan per kelas di luar kegiatan (rombelId → alasan); menimpa alasan tingkat semester. */
  alasanKelas?: Record<string, KeteranganKelas>;
  /** Versi jadwal reguler semester ini; beban induknya bertanda versiId ini. Kosong = versi reguler pertama. */
  versiId?: string;
  /** Ruang yang tidak dipakai pelajaran pada jadwal induk (tab Ruang): satu entri per jendela waktu. Ruang tanpa entri = dipakai. */
  ruangKunci?: KunciRuang[];
  /** Penyesuaian aturan jurusan × ruang untuk jadwal induk, di atas aturan global Master Data. */
  jurusanRuang?: JurusanRuang;
  /** Ruang tetap per kelas (rombelId → ruangId): semua mapel kelas itu diusahakan di ruang ini sepanjang hari. Pada kegiatan, "" = tidak diatur (menimpa induk). */
  ruangKelas?: Record<string, string>;
  /** true (bawaan bila ruang tetap diisi) = ruang tetap kelas mengalahkan ruang prioritas mapel; false = mapel terikat ruang prioritas tetap di ruangnya. */
  ruangKelasMutlak?: boolean;
  /** true = ruang prioritas yang menempel di tiap beban (dari jadwal aSc atau diatur manual) diabaikan penyusun pada periode ini; ruang ditentukan jenis ruang mapel, larangan, dan ruang tetap kelas. Tiap kegiatan punya sakelar sendiri (tidak mewarisi induk). */
  abaikanPrioritas?: boolean;
  /** Akses ruang untuk periode ini (menimpa lapisan di atasnya, ruang demi ruang). */
  akses?: AturanAkses[];
}

/** Penyesuaian aturan jurusan × ruang: jurusan → ruang → 'boleh' (meski Master melarang) atau 'tidak' (meski Master mengizinkan). Ruang tanpa entri mengikuti lapisan di atasnya. */
export type JurusanRuang = Record<string, Record<string, 'boleh' | 'tidak'>>;

/** Penggantian manual oleh admin. Tanpa rentang tanggal = berlaku untuk semua tanggal. */
export interface PenggantiManual {
  pola: PolaMinggu;
  mulai?: string;
  selesai?: string;
}

export interface Guru {
  id: string;
  nama: string;
  kode: string;
  /** Mapel/elemen yang diampu (kompetensi). Dipakai untuk menyaring pilihan mapel dan memberi peringatan; kosong = tidak dibatasi. */
  mapelIds?: string[];
}
export interface Mapel {
  id: string;
  nama: string;
  kode: string;
  /** id mapel induk untuk elemen/sub-mapel */
  induk?: string;
  /** Jenis ruang yang boleh dipakai, berurutan (yang pertama dicoba dulu). Kosong = teori, praktik, lab. */
  jenisRuang?: Ruang['jenis'][];
  /** Ruang yang boleh dipakai mapel ini (daftar putih). Kosong = tidak dibatasi. */
  ruangIds?: string[];
  /** Pengelompokan di pemilih mapel (Normatif, Adaptif, Jurusan TE, …); kosong = diturunkan dari kode. */
  kategori?: string;
}
export interface Rombel {
  id: string;
  tingkat: 'X' | 'XI' | 'XII';
  jurusan: string;
  nomor: number;
  kode: string;
  /** Kebutuhan JP pelajaran per pekan menurut data sumber (opsional; diisi dari impor Excel) */
  jpButuh?: number;
  /** Ruang yang boleh dipakai rombel ini (daftar putih). Kosong = tidak dibatasi. */
  ruangIds?: string[];
  /** Wali kelas: satu guru per rombel */
  waliKelasId?: string;
  /** Guru wali: bisa lebih dari satu per rombel; boleh juga wali kelas rombel lain atau rombel ini sendiri */
  guruWaliIds?: string[];
}
export interface Ruang {
  id: string;
  kode: string;
  nama: string;
  jenis: 'teori' | 'praktik' | 'lab' | 'lapangan' | 'nonbelajar';
  /** true = boleh dipakai beberapa rombel sekaligus (mis. lapangan); tidak dihitung bentrok ruang */
  bersama?: boolean;
  /** false = tidak dipilih otomatis oleh penyusun, tetapi masih bisa dipilih sendiri (mis. ruang yang dipakai kasus tertentu). Ruang yang sama sekali bukan untuk pembelajaran memakai jenis "nonbelajar". Kosong = true. */
  dijadwalkan?: boolean;
  /** Kelompok ruang untuk pemilihan massal, mis. "Ruang teori", "Lab AT", "Lab DKV", "Lab TE". Kosong = turunan dari jenis. */
  kategori?: string;
}

/** Beban mengajar: satu guru mengajar satu mapel di satu rombel sebanyak `jp` JP per pekan. */
export interface Beban {
  id: string;
  guruId: string;
  mapelId: string;
  rombelId: string;
  jp: number;
  /** Cara JP dipecah per pertemuan, mis. [2,2]. Kosong = bebas. Belum dipakai validator (solver tahap 4). */
  pola?: number[];
  /** Guru tambahan yang ikut mengajar pada slot yang sama (team teaching) */
  timGuruIds: string[];
  /** Beban di rombel yang sama dengan nama kelompok paralel yang sama boleh berjalan bersamaan (mis. PA) */
  paralel?: string;
  /** Urutan ruang yang dipakai: ruang pertama dulu, kalau terpakai ruang berikutnya. Kosong = semua ruang yang tidak terlarang. */
  ruangPrioritas: string[];
  ruangTerlarang: string[];
  /** Beban yang tidak menempati slot (mis. pembimbing PKL); dihitung di beban guru saja */
  nonTatapMuka?: boolean;
  /** Bila diisi, beban hanya berlaku pada versi jadwal itu (mis. beban periode ASAS yang berbeda dari reguler). Kosong = berlaku di semua versi. */
  versiId?: string;
  /** Pada beban khusus kegiatan (model warisan): id beban induk yang digantikan. Kosong = beban tambahan kegiatan itu. */
  asal?: string;
  /** Pada beban khusus kegiatan: beban induk `asal` tidak dipakai pada kegiatan itu. */
  dihapus?: boolean;
}

/** Akses kelas ke ruang: Utama = ruang induk kelas (diutamakan), Boleh = boleh dipakai, Cadangan = hanya bila ruang lain penuh, Tidak = dilarang. */
export type StatusAkses = 'utama' | 'boleh' | 'cadangan' | 'tidak';

/** Siapa yang diatur: kosong di satu bidang = semua pada bidang itu (tingkat kosong = semua tingkat). Bidang terisi digabung dengan DAN; `rombelIds` menambah kelas tertentu. */
export interface SubjekAkses {
  tingkat?: string[];
  jurusan?: string[];
  /** Bila terisi, hanya kelas-kelas ini (mengabaikan tingkat dan jurusan). */
  rombelIds?: string[];
  /**
   * Bila terisi, aturan ini adalah aturan guru: hanya berlaku bagi beban guru-guru ini (guru utama atau tim) di kelas yang cocok
   * (kosong = semua kelas yang diajarnya). Ruang yang diizinkan aturan guru otomatis tersedia pula bagi kelas itu.
   */
  guruIds?: string[];
  /**
   * Bila terisi, aturan ini adalah aturan mapel bagi beban mapel-mapel ini di kelas yang cocok (bila `guruIds` juga terisi, hanya
   * beban guru itu). Status Boleh = ruang prioritas berurutan (dengan `lainnya: 'tidak'` = hanya ruang itu); status Tidak boleh =
   * ruang yang dilarang bagi mapel itu. Pengganti ruang prioritas/terlarang per beban dan daftar putih ruang per mapel.
   */
  mapelIds?: string[];
}

/**
 * Satu aturan akses ruang. Tiap lapisan (Master → semester → kegiatan) menyimpan daftar aturan; aturan yang lebih khusus
 * (kelas > tingkat + jurusan > jurusan atau tingkat > semua) dan lapisan yang lebih dalam menimpa yang umum, ruang demi ruang.
 */
export interface AturanAkses {
  id: string;
  subjek: SubjekAkses;
  ruangIds: string[];
  status: StatusAkses;
  /** Status untuk SEMUA ruang lain yang tidak disebut (mis. "hanya ruang ini": status Boleh + sisanya Tidak). Kosong = ruang lain tidak diatur. */
  lainnya?: 'tidak' | 'cadangan';
  catatan?: string;
}

export type Aturan =
  | { id: string; jenis: 'guruTidakTersedia'; guruId: string; hari: number; /** nomor KBM; kosong = sehari penuh */ jam: number[]; catatan?: string }
  | { id: string; jenis: 'guruRuang'; guruId: string; /** guru ini hanya boleh memakai ruang-ruang ini */ ruangIds: string[]; catatan?: string }
  | { id: string; jenis: 'ruangTerlarang'; /** salah satu terisi */ rombelId?: string; /** beberapa kelas sekaligus (bersama `rombelId` lama) */ rombelIds?: string[]; jurusan?: string; ruangIds: string[]; catatan?: string };

/** Ruang yang diizinkan bagi kelas-kelas tertentu; hasil kompilasi Akses ruang untuk mesin (tidak pernah disimpan). Mengalahkan larangan dan daftar putih lama. */
export interface IzinRuang {
  rombelIds: string[];
  ruangIds: string[];
}

/** Larangan ruang bagi beban guru tertentu di kelas tertentu; hasil kompilasi aturan guru (tidak pernah disimpan). */
export interface LarangGuru {
  guruIds: string[];
  rombelIds: string[];
  ruangIds: string[];
  /** Bila terisi, larangan hanya untuk beban-beban ini (hasil kompilasi aturan mapel berstatus Tidak boleh); guru dan kelas diabaikan. */
  bebanIds?: string[];
}

/** Satu sel jadwal. `jam` = nomor KBM internal (1 = pelajaran pertama; jam 0 = non-KBM tidak dijadwalkan). */
export interface Slot {
  id: string;
  bebanId: string;
  hari: number;
  jam: number;
  /** kosong = belum ada ruang */
  ruangId: string;
}

/** Satu blok (beberapa JP berurutan) yang diparkir di kantong sementara: belum menempati jam, tetapi tetap bisa diedit dan digeser utuh. */
export interface KantongItem {
  id: string;
  bebanId: string;
  /** jumlah JP berurutan dalam blok */
  jp: number;
  /** ruang yang dibawa (kosong = ditentukan saat ditempatkan) */
  ruangId?: string;
}

export interface VersiJadwal {
  id: string;
  nama: string;
  jenis: 'reguler' | 'varian';
  slots: Slot[];
  /** kantong sementara versi ini (pekerjaan admin; tidak ikut terbit) */
  kantong?: KantongItem[];
}

/** Pelanggaran yang diterima admin sebagai keputusan lapangan (tidak dihitung sebagai bentrok). Dikenali dari pesannya, yang memuat guru, rombel, dan waktu. */
export interface PenerimaanMasalah {
  pesan: string;
  catatan?: string;
}

export interface Proyek {
  versiSkemaData: number;
  nama: string;
  skema: Skema[];
  /** Pola default (berlaku bila periode tidak memilih pola lain). Jumlah hari kerja = panjangnya. */
  polaReguler: PolaMinggu;
  /** Id dan nama pola default (bawaan 'reguler' / 'Skema reguler'). */
  polaRegulerId?: string;
  polaRegulerNama?: string;
  /** Pola mingguan lain yang bisa dipasang pada periode di kalender. */
  polaLain?: PolaBernama[];
  penggantiManual: PenggantiManual | null;
  kalender: Kegiatan[];
  /** Turunan untuk mesin (dibuat `denganAturan`, tidak pernah disimpan): izin ruang hasil kompilasi Akses ruang. */
  izinRuang?: IzinRuang[];
  /** Turunan untuk mesin (tidak disimpan): ruang yang dilarang bagi beban guru tertentu di kelas tertentu (aturan guru pada Akses ruang). */
  larangGuru?: LarangGuru[];
  /** Akses ruang tingkat Master (berlaku di semua periode kecuali ditimpa semester atau kegiatan). */
  akses?: AturanAkses[];
  master: { guru: Guru[]; mapel: Mapel[]; rombel: Rombel[]; ruang: Ruang[] };
  beban: Beban[];
  aturan: Aturan[];
  versi: VersiJadwal[];
  /** Periode induk (semester gasal, genap, ...). Kosong = data lama tanpa rentang semester. */
  semesters?: Semester[];
  /** Format lama (satu semester); dipindah ke `semesters` saat data dimuat. */
  semester?: Omit<Semester, 'id'> & { id?: string };
  /** Periode (kegiatan kalender) yang sedang dikerjakan; tanggal acuan awal aplikasi mengikuti periode ini. */
  periodeAktifId?: string;
  /** Pelanggaran yang sudah diputuskan diterima (mis. guru memberi tugas di kelas saat mengawas). */
  diterima?: PenerimaanMasalah[];
  /** Bobot preferensi lunak penyusunan otomatis yang diubah admin (sisanya bawaan); lihat `mesin/preferensi.ts`. */
  preferensiSusun?: Partial<import('../mesin/preferensi').PreferensiSusun>;
  /** Nama sekolah, nama aplikasi, logo, dan favicon yang diubah admin (kosong = bawaan); ikut terbit. Lihat `model/identitas.ts`. */
  identitas?: import('./identitas').Identitas;
  /** Profil pengaturan ruang bernama (akses, ruang tidak dipakai, sakelar) yang bisa dipasang ke periode mana pun; data admin, tidak terbit. */
  profilRuang?: import('./petaAkses').ProfilRuang[];
}

export const VERSI_DATA_SAAT_INI = 2;
