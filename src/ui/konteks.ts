import type { IsianKet } from './keterangan';
import type { KantongItem, Beban, JenisKegiatan, Kegiatan, Proyek, Semester, Slot, VersiJadwal } from '../model/tipe';
import type { Kategori, Masalah } from '../mesin/validator';
import type { SkemaHari } from '../model/kalender';
import type { Fokus, JadwalPekan } from '../model/simpul';
import type { AturanPekan } from '../model/aturanKegiatan';

export type SubMaster = 'guru' | 'mapel' | 'rombel' | 'wali' | 'ruang' | 'akses' | 'penugasan' | 'aturan' | 'identitas' | 'data';
export type Tab = 'langsung' | 'grid' | 'info' | 'kelas' | 'ruang' | 'inspektur' | 'beban' | 'master' | 'skema' | 'impor' | 'susun' | 'terapkan' | 'feedback' | 'panduan';
/** Sub-tab halaman Periode & Jadwal. */
export const TAB_HUB: Tab[] = ['info', 'kelas', 'ruang', 'beban', 'grid'];
export type Tata = 'hari' | 'semua';
export type ModeLihat = 'rombel' | 'guru' | 'ruang';

/** Modal daftar centang untuk memilih banyak ruang/mapel sekaligus. */
export interface Pemilih {
  /** Siapa yang diatur: tabel master + id barisnya, atau aturan (a) / beban (b) */
  sasaran: 'mapelRuang' | 'rombelRuang' | 'guruMapel' | 'aturanRuang' | 'bebanPrio' | 'bebanLarang' | 'bebanTim' | 'kegiatanRombel' | 'aturanRombel' | 'kegiatanKunci' | 'kegiatanTanpaRuang' | 'aksesKelas' | 'aksesRuang' | 'aksesGuru' | 'aksesMapel' | 'prefMapelPagi' | 'prefKategori';
  id: string;
  /** pilihan sementara selama modal terbuka */
  pilih: Set<string>;
  cari: string;
}

/** Isian sementara pada modal kegiatan; baru masuk ke data setelah Simpan. */
export interface DlgKegiatan {
  id: string;
  baru: boolean;
  nama: string;
  jenis: JenisKegiatan;
  mulai: string;
  selesai: string;
  /** rombel tidak aktif (mis. PKL) */
  tdk: Set<string>;
  /** '' = pola default */
  polaId: string;
  /** hari berlaku (0 = Senin); kosong = setiap hari kerja */
  hari: Set<number>;
  /** agenda referensi (tidak mengubah jadwal) */
  agenda: boolean;
  untuk: string;
  catatan: string;
  /** keterangan untuk halaman publik */
  publik: string;
  /** alasan kelas tidak belajar di sekolah per tingkat */
  ket: IsianKet;
  aktifkan: boolean;
  galat: string;
}

export type Modal = { jenis: 'sel'; hari: number; jam: number } | { jenis: 'slot'; slotId: string };

export interface StatusUI {
  tab: Tab;
  /** sasaran yang dikerjakan di halaman Periode & Jadwal */
  fokus: Fokus;
  /** sasaran terakhir di halaman Periode & Jadwal (dipulihkan setelah melihat Jadwal Berlangsung) */
  fokusHub: Fokus;
  /** semester yang diciutkan secara eksplisit di pohon */
  tutup: Set<string>;
  /** semester yang dibentangkan di pohon (bawaan semua terlipat setelah muat ulang) */
  buka: Set<string>;
  /** pohon periode disembunyikan (grid selebar layar) */
  pohonTutup: boolean;
  tanggal: string;
  mode: ModeLihat;
  /** 'hari' = satu entitas, kolom per hari; 'semua' = semua baris sekaligus dalam satu matriks. */
  tata: Tata;
  entitasId: string;
  modal: Modal | null;
  /** dialog slot: pindah ruang hanya untuk jam yang dipilih, bukan seluruh pertemuan berurutan */
  ruangSatuJam?: boolean;
  /** Pindah ruang dari dialog slot tetap dijalankan walau bentrok/melanggar aturan (bentroknya muncul di Inspector). */
  ruangPaksa?: boolean;
  /** tempel paksa: sel merah (bentrok) tetap menerima kartu yang diseret; bentroknya tampil di Inspector */
  tempelPaksa?: boolean;
  /** seret kartu jadwal per 1 JP (jam yang dipegang saja), bukan seluruh blok */
  geserPerJp?: boolean;
  /** dialog slot: pemilih ruang (kartu) sedang terbuka */
  pilihRuangBuka?: boolean;
  masterTab: SubMaster;
  bebanRombel: string;
  /** tab kalender: bulan yang ditampilkan (YYYY-MM) dan tanggal terpilih */
  kalBulan: string;
  /** sub-tab pada tab Skema & Kalender */
  skemaSub: 'kalender' | 'pola' | 'skema';
  kalTanggal: string;
  /** modal pemilih centang (ruang/mapel) */
  pemilih: Pemilih | null;
  /** modal ubah/tambah kegiatan kalender */
  dlg: DlgKegiatan | null;
  /** modal ubah satu pola mingguan atau satu skema jam (tab Skema & Kalender) */
  dlgSkema: { jenis: 'pola' | 'skema'; id: string } | null;
  /** tab Beban: popover yang terbuka di satu baris (pola pertemuan atau menu ⋯) */
  bebanPop?: { jenis: 'pola' | 'menu'; id: string };
  /** tab Beban: beban yang detailnya tampil di panel samping */
  bebanDetail?: string;
  /** tab Beban: dialog konfirmasi hapus beban */
  bebanHapus?: string;
  /** tab Beban: dialog salin beban ke kelas lain (kelas tujuan yang dicentang) */
  bebanSalin?: { id: string; pilih: Set<string> };
  saring: Kategori | 'semua';
}

/** Hasil turunan dari data + tanggal acuan; dihitung ulang tiap gambar. */
export interface Turunan {
  senin: string;
  hari: { tgl: string; info: SkemaHari }[];
  skemaPerHari: (string | null)[];
  /** Skema yang dipakai grid admin: sama dengan skemaPerHari, kecuali hari libur memakai skema seandainya tidak libur. */
  skemaGrid: (string | null)[];
  slots: Slot[];
  /** beban yang berlaku pada versi jadwal tanggal acuan */
  beban: Beban[];
  masalah: Masalah[];
  peta: Map<string, Masalah[]>;
  /** pelanggaran yang diterima admin, per slot (tampil sebagai info, tidak dihitung bentrok) */
  diterimaPeta: Map<string, Masalah[]>;
  jumlahPelanggaran: number;
  /** versi jadwal yang berlaku pada tanggal acuan */
  versi: VersiJadwal | undefined;
  periode: Kegiatan | undefined;
  /** semester induk pekan ini (atau kegiatan yang difokuskan) */
  semester: Semester | undefined;
  /** kelas tanpa pelajaran pada periode ini: tidak di sekolah + berstatus Kegiatan (di sekolah tanpa pelajaran) */
  rombelTidakAktif: ReadonlySet<string>;
  /** kelas berstatus Kegiatan (subset rombelTidakAktif): tetap tampil di pengaturan ruang karena ruang Utamanya dipakai */
  rombelDiSekolah: ReadonlySet<string>;
  /**
   * Saat satu kegiatan dibuka: hari pekan ini yang di luar kegiatan itu, beserta yang sebenarnya berlaku di sana (kegiatan lain
   * atau jadwal reguler). Hanya untuk ditampilkan (redup, terkunci); validator tetap memakai `slots`.
   */
  luar?: { hari: Set<number>; slots: Slot[]; kegiatan: (Kegiatan | undefined)[]; skema: (string | null)[] };
  /** slot tampil per hari beserta asal versinya (untuk mengalihkan perubahan) */
  pekan: JadwalPekan;
  fokus: Fokus;
  /** aturan kegiatan pekan ini: ruang terkunci, tugas mengawas, rombel tanpa ruang */
  aturan: AturanPekan;
}

export interface Konteks {
  readonly p: Proyek;
  readonly turunan: Turunan;
  ui: StatusUI;
  /** Mengubah proyek (dicatat untuk undo, disimpan, digambar ulang). */
  ubah(fn: (p: Proyek) => void): void;
  /** Mengubah daftar slot versi aktif. */
  ubahSlots(fn: (slots: Slot[]) => Slot[]): void;
  /** Mengubah kantong sementara versi aktif; `fnSlots` (opsional) mengubah slot jadwal dalam satu langkah Undo yang sama. */
  ubahKantong(fn: (items: KantongItem[]) => KantongItem[], fnSlots?: (slots: Slot[]) => Slot[]): boolean;
  gambar(): void;
  lapor(pesan: string): void;
  /** Mengganti seluruh draf dengan proyek lain (data bawaan, dataset tersimpan, semester baru). */
  ganti(baru: Proyek, pesan?: string): void;
  ke(tab: Tab): void;
  /** Membatalkan perubahan terakhir (sama dengan tombol Undo). */
  urungkan(): void;
  /** Mengganti jadwal pada sasaran tertentu (fokus + tanggal acuan) tanpa memindahkan tampilan; dicatat untuk Undo. */
  terapkanSlotsDi(fokus: Fokus, tanggal: string, slots: Slot[]): { ok: true; baruTerdampak: string[] } | { ok: false; pesan: string };
}
