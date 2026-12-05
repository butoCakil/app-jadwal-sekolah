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
}

/** Bobot lama solver (sebelum preferensi bisa diatur): guru 3, rombel 10, mapel sama 20, tanpa mapel pagi. */
export const PREFERENSI_LAMA: PreferensiSusun = { lubangGuru: 3, lubangRombel: 10, gantiRuang: 0, ruangTetap: 0, mapelSamaSehari: 20, mapelPagi: 0, kodeMapelPagi: [], batasPagi: '11:00' };

/** Bawaan: jam kosong guru diutamakan, mapel sama tidak dua kali sehari, PJOK (PJO) selesai sebelum 11.00. */
export const PREFERENSI_BAWAAN: PreferensiSusun = { lubangGuru: 8, lubangRombel: 10, gantiRuang: 6, ruangTetap: 120, mapelSamaSehari: 40, mapelPagi: 20, kodeMapelPagi: ['PJO'], batasPagi: '11:00' };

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
  };
}

export type KunciBobot = 'lubangGuru' | 'lubangRombel' | 'gantiRuang' | 'ruangTetap' | 'mapelSamaSehari' | 'mapelPagi';
export const NAMA_TINGKAT = ['Abaikan', 'Rendah', 'Sedang', 'Tinggi'] as const;
/** Nilai bobot untuk tiap tingkat pilihan di layar (Abaikan, Rendah, Sedang, Tinggi); bawaan aplikasi ada pada tingkat Sedang atau Tinggi. */
export const TINGKAT_BOBOT: Record<KunciBobot, readonly [number, number, number, number]> = {
  lubangGuru: [0, 3, 8, 16],
  lubangRombel: [0, 5, 10, 20],
  gantiRuang: [0, 3, 6, 12],
  ruangTetap: [0, 30, 60, 120],
  mapelSamaSehari: [0, 10, 20, 40],
  mapelPagi: [0, 8, 20, 40],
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
  for (const k of ['lubangGuru', 'lubangRombel', 'gantiRuang', 'ruangTetap', 'mapelSamaSehari', 'mapelPagi'] as const) if (pref[k] !== PREFERENSI_BAWAAN[k]) hasil[k] = pref[k];
  if (pref.batasPagi !== PREFERENSI_BAWAAN.batasPagi) hasil.batasPagi = pref.batasPagi;
  if (pref.kodeMapelPagi.join(',') !== PREFERENSI_BAWAAN.kodeMapelPagi.join(',')) hasil.kodeMapelPagi = pref.kodeMapelPagi;
  return Object.keys(hasil).length ? hasil : undefined;
}
