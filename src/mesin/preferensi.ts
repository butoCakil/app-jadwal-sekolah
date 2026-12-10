/**
 * Preferensi lunak penyusunan jadwal: bobot biaya untuk hal yang diusahakan tetapi boleh dilanggar bila terpaksa.
 * Aturan wajib (guru/ruang/rombel tidak ganda, guru tidak tersedia, ruang terlarang, kapasitas hari) tidak pernah dilonggarkan
 * oleh preferensi. Bobot 0 = tidak dipedulikan. Tersimpan di proyek (`Proyek.preferensiSusun`), hanya nilai yang diubah admin.
 */
export interface PreferensiSusun {
  /** biaya tiap jam kosong guru di antara dua pelajarannya pada hari yang sama */
  lubangGuru: number;
  /** biaya tiap jam kosong rombel di antara dua pelajarannya pada hari yang sama */
  lubangRombel: number;
  /** biaya tiap kali sebuah kelas harus pindah ruang antara dua jam pelajaran berurutan pada hari yang sama */
  gantiRuang: number;
  /** biaya untuk tiap ruang tambahan yang dipakai satu kelas dalam sehari di luar mapel yang memang terikat ruang tertentu (ruang prioritas); 0 = tidak dipedulikan */
  ruangTetap: number;
  /** biaya bila mapel yang sama (satu rombel) muncul di dua pertemuan pada hari yang sama */
  mapelSamaSehari: number;
  /** biaya tiap JP mapel pagi yang berlangsung melewati batas pagi; 0 = tidak dipedulikan */
  mapelPagi: number;
  /** kode mapel yang diusahakan pagi (induk atau elemennya), mis. ['PJO'] untuk PJOK */
  kodeMapelPagi: string[];
  /** batas pagi (HH:MM): pelajaran mapel pagi diusahakan sudah selesai pada jam ini */
  batasPagi: string;
  /** biaya tiap jam kosong di awal hari sebuah kelas (kelas diusahakan mulai dari jam pertama); juga sedikit mendorong pelajaran ke jam awal */
  kelasMulaiAwal: number;
  /** biaya bila satu pertemuan berurutan terpotong jam istirahat */
  potongIstirahat: number;
  /** biaya tiap JP guru di atas batas JP per hari */
  guruPenuh: number;
  /** batas JP mengajar seorang guru dalam sehari sebelum dihitung kurang rapi */
  batasJpGuru: number;
  /**
   * Hari kejuruan utuh: biaya tiap JP "minoritas" pada hari sebuah kelas mencampur mapel kejuruan dan non-kejuruan, sehingga hari
   * kelas cenderung seluruhnya kejuruan (di lab/bengkel) atau seluruhnya teori (di ruang teori). Mapel teori baru boleh menumpang
   * ruang kejuruan kelasnya pada hari yang sebagian besar kejuruan. 0 = tidak dipedulikan.
   */
  hariKejuruan: number;
  /** awalan kategori mapel (Master Data › Mapel) yang dianggap kejuruan, mis. 'Produktif' mencakup Produktif TE/AT/DKV; 'Jurusan' = kategori yang diturunkan dari kode (Jurusan TE, ...) */
  kategoriKejuruan: string[];
}

/** Bobot lama solver (sebelum preferensi bisa diatur): guru 3, rombel 10, mapel sama 20, tanpa mapel pagi. */
export const PREFERENSI_LAMA: PreferensiSusun = { lubangGuru: 3, lubangRombel: 10, gantiRuang: 0, ruangTetap: 0, mapelSamaSehari: 20, mapelPagi: 0, kodeMapelPagi: [], batasPagi: '11:00', kelasMulaiAwal: 1.5, potongIstirahat: 4, guruPenuh: 6, batasJpGuru: 8, hariKejuruan: 0, kategoriKejuruan: ['Produktif', 'Jurusan'] };

/** Bawaan: jam kosong guru diutamakan, mapel sama tidak dua kali sehari, PJOK (PJO) selesai sebelum 11.00. */
export const PREFERENSI_BAWAAN: PreferensiSusun = { lubangGuru: 8, lubangRombel: 10, gantiRuang: 6, ruangTetap: 120, mapelSamaSehari: 40, mapelPagi: 20, kodeMapelPagi: ['PJO'], batasPagi: '11:00', kelasMulaiAwal: 1.5, potongIstirahat: 4, guruPenuh: 6, batasJpGuru: 8, hariKejuruan: 0, kategoriKejuruan: ['Produktif', 'Jurusan'] };

const angka = (v: unknown, bawaan: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, 1000) : bawaan);

/** Menggabungkan preferensi tersimpan (sebagian) dengan bawaan; nilai yang tidak sah diabaikan. */
export function preferensiEfektif(simpan?: Partial<PreferensiSusun> | null): PreferensiSusun {
  const s = simpan ?? {};
  const kode = Array.isArray(s.kodeMapelPagi) ? s.kodeMapelPagi.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : PREFERENSI_BAWAAN.kodeMapelPagi;
  return {
    lubangGuru: angka(s.lubangGuru, PREFERENSI_BAWAAN.lubangGuru),
    lubangRombel: angka(s.lubangRombel, PREFERENSI_BAWAAN.lubangRombel),
    gantiRuang: angka(s.gantiRuang, PREFERENSI_BAWAAN.gantiRuang),
    ruangTetap: angka(s.ruangTetap, PREFERENSI_BAWAAN.ruangTetap),
    mapelSamaSehari: angka(s.mapelSamaSehari, PREFERENSI_BAWAAN.mapelSamaSehari),
    mapelPagi: angka(s.mapelPagi, PREFERENSI_BAWAAN.mapelPagi),
    kodeMapelPagi: kode,
    batasPagi: typeof s.batasPagi === 'string' && /^\d{1,2}:\d{2}$/.test(s.batasPagi) ? s.batasPagi : PREFERENSI_BAWAAN.batasPagi,
    kelasMulaiAwal: angka(s.kelasMulaiAwal, PREFERENSI_BAWAAN.kelasMulaiAwal),
    potongIstirahat: angka(s.potongIstirahat, PREFERENSI_BAWAAN.potongIstirahat),
    guruPenuh: angka(s.guruPenuh, PREFERENSI_BAWAAN.guruPenuh),
    hariKejuruan: angka(s.hariKejuruan, PREFERENSI_BAWAAN.hariKejuruan),
    kategoriKejuruan: Array.isArray(s.kategoriKejuruan) ? s.kategoriKejuruan.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : PREFERENSI_BAWAAN.kategoriKejuruan,
    batasJpGuru: typeof s.batasJpGuru === 'number' && Number.isInteger(s.batasJpGuru) && s.batasJpGuru >= 1 && s.batasJpGuru <= 14 ? s.batasJpGuru : PREFERENSI_BAWAAN.batasJpGuru,
  };
}

export type KunciBobot = 'lubangGuru' | 'lubangRombel' | 'gantiRuang' | 'ruangTetap' | 'mapelSamaSehari' | 'mapelPagi' | 'kelasMulaiAwal' | 'potongIstirahat' | 'guruPenuh' | 'hariKejuruan';
export const KUNCI_BOBOT: KunciBobot[] = ['lubangGuru', 'lubangRombel', 'gantiRuang', 'ruangTetap', 'mapelSamaSehari', 'mapelPagi', 'kelasMulaiAwal', 'potongIstirahat', 'guruPenuh', 'hariKejuruan'];
export const NAMA_TINGKAT = ['Abaikan', 'Rendah', 'Sedang', 'Tinggi'] as const;
/** Nilai bobot untuk tiap tingkat pilihan di layar (Abaikan, Rendah, Sedang, Tinggi); bawaan aplikasi ada pada tingkat Sedang atau Tinggi. */
export const TINGKAT_BOBOT: Record<KunciBobot, readonly [number, number, number, number]> = {
  lubangGuru: [0, 3, 8, 16],
  lubangRombel: [0, 5, 10, 20],
  gantiRuang: [0, 3, 6, 12],
  ruangTetap: [0, 30, 60, 120],
  mapelSamaSehari: [0, 10, 20, 40],
  mapelPagi: [0, 8, 20, 40],
  kelasMulaiAwal: [0, 0.75, 1.5, 3],
  potongIstirahat: [0, 2, 4, 8],
  guruPenuh: [0, 3, 6, 12],
  hariKejuruan: [0, 10, 25, 50],
};

/** Indeks tingkat (0..3) yang paling dekat dengan nilai bobot. */
export function tingkatDari(kunci: KunciBobot, nilai: number): number {
  const t = TINGKAT_BOBOT[kunci];
  let terbaik = 0;
  for (let i = 1; i < t.length; i++) if (Math.abs((t[i] as number) - nilai) < Math.abs((t[terbaik] as number) - nilai)) terbaik = i;
  return terbaik;
}

/** Menyimpan perubahan: hanya nilai yang berbeda dari bawaan yang disimpan; bila tidak ada yang beda, undefined. */
export function ringkasPreferensi(pref: PreferensiSusun): Partial<PreferensiSusun> | undefined {
  const hasil: Partial<PreferensiSusun> = {};
  for (const k of KUNCI_BOBOT) if (pref[k] !== PREFERENSI_BAWAAN[k]) hasil[k] = pref[k];
  if (pref.batasJpGuru !== PREFERENSI_BAWAAN.batasJpGuru) hasil.batasJpGuru = pref.batasJpGuru;
  if (pref.batasPagi !== PREFERENSI_BAWAAN.batasPagi) hasil.batasPagi = pref.batasPagi;
  if (pref.kodeMapelPagi.join(',') !== PREFERENSI_BAWAAN.kodeMapelPagi.join(',')) hasil.kodeMapelPagi = pref.kodeMapelPagi;
  if (pref.kategoriKejuruan.join(',') !== PREFERENSI_BAWAAN.kategoriKejuruan.join(',')) hasil.kategoriKejuruan = pref.kategoriKejuruan;
  return Object.keys(hasil).length ? hasil : undefined;
}

/**
 * Perilaku tetap penyusun otomatis (bukan data, tidak ada tombolnya), ditampilkan apa adanya di layar Susun Otomatis dan Panduan
 * supaya tidak ada ketentuan yang tersembunyi di kode. Bila salah satu perlu diubah, jadikan pengaturan dulu.
 */
export const PERILAKU_TETAP_PENYUSUN: string[] = [
  'Aturan wajib tidak pernah dilanggar: guru, kelas, dan ruang tidak ganda pada jam yang sama (kecuali ruang "dipakai bersama" dan kelompok paralel), guru tidak tersedia, ruang terkunci, tugas mengawas, akses ruang "Tidak boleh", dan jumlah jam pelajaran per hari menurut skema jam.',
  'JP yang tidak muat tidak dipaksakan: dilaporkan sebagai sisa beserta alasannya.',
  'Urutan penempatan: pertemuan yang paling sulit dulu (pertemuan panjang, kelas yang punya ruang Utama, guru dengan beban terbanyak, beban dengan pilihan ruang paling sedikit).',
  'Ruang Cadangan (aturan kelas, mapel, atau guru) dan ruang di luar daftar prioritas dipakai hanya bila ruang pilihan utama penuh, dan dihitung kurang rapi (biaya 30 per pertemuan). Sesudah menyusun, pertemuan di ruang Cadangan dipindah ke ruang pilihan utama yang kosong di jam itu bila kelasnya tidak jadi lebih sering pindah ruang. Pada jadwal reguler ini tahap kedua (hanya bila tahap pertama menyisakan JP); pada kegiatan langsung.',
  'Mode waktu Otomatis berhenti bila 15 detik tidak ada perbaikan, paling lama 4 menit; pilihan detik adalah batas keras.',
  'Mode Pertahankan dan Mulai dari jadwal induk menghitung biaya untuk tiap pertemuan yang bergeser dari posisi awal (diatur lewat "Seberapa berani menggeser"); ganti ruang dari posisi awal berbiaya tiga perempat dari itu.',
  'Setelah menyusun, ruang dirapikan tanpa mengubah waktu: kelas dipindah ke ruang yang sudah dipakainya hari itu, dan ruang dua kelas pada pertemuan sejajar ditukar bila keduanya jadi lebih jarang pindah ruang (hanya ruang pilihan utama).',
  'Satu kelas satu ruang seharian ditegakkan lagi di akhir (juga pada mode Pertahankan, hanya ruangnya yang berubah): mapel yang tidak terikat ruang dipindah ke ruang yang paling banyak dipakai kelas itu hari itu; bila ruang itu sedang dipakai kelas lain, kelas lain itu digeser ke ruang pilihan utamanya yang kosong. Diterima hanya bila jumlah pindah ruang semua kelas yang tersentuh berkurang. Pada kelompok paralel (mis. PA), anggota yang memakai ruang kelas hari itu dijadikan ruang kelas. Waktu tidak pernah diubah, jadi tidak menimbulkan bentrok.',
  'Beban yang diberi pola pertemuan (tab Beban, mis. 5+5+7): tiap pertemuan satu blok berurutan, dan dua pertemuannya di hari yang sama sangat dihindari (biaya 400, jauh di atas kerapian lain; tetap boleh bila tidak ada tempat lain). Pola dipakai bila jumlahnya sama dengan JP beban dan beban bukan kelompok paralel.',
  'Pengacakan memakai benih tetap: data dan pengaturan yang sama menghasilkan jadwal yang sama.',
  'Satu hari paling banyak 15 jam pelajaran (batas grid).',
];

/** true bila kategori mapel diawali salah satu awalan kategori kejuruan (tanpa membedakan huruf besar/kecil). */
export function kategoriKejuruan(kategori: string | undefined, awalan: string[]): boolean {
  const k = (kategori ?? '').trim().toLowerCase();
  return !!k && awalan.some((a) => k.startsWith(a.trim().toLowerCase()));
}
