import type { KeteranganKelas, KeteranganTingkat } from '../model/tipe';

/**
 * Alasan kelas tidak belajar di sekolah per tingkat (dipakai halaman publik), sebagai bidang "alasanTingkat" pada ubahSemester dan
 * ubahKegiatan: {"XII": {"kode": "UKK", "nama": "Uji Kompetensi Keahlian"}, "X": null}. Tingkat yang disebut diganti
 * (null = dihapus), tingkat lain tetap. Kode paling banyak 6 karakter, sama dengan isian di layar.
 */
export type IsiAlasan = Partial<Record<'X' | 'XI' | 'XII', { kode?: string; nama?: string } | null>>;

const TINGKAT = ['X', 'XI', 'XII'] as const;
export const BATAS_KODE_ALASAN = 6;

const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Mengurai bidang "alasan"; bentuk yang salah dilaporkan ke `galat`. */
export function uraiAlasan(v: unknown, t: string, galat: string[]): IsiAlasan | undefined {
  if (v === undefined) return undefined;
  const awal = galat.length;
  if (!adaObjek(v) || Object.keys(v).length === 0) {
    galat.push(`${t}: alasanTingkat harus objek per tingkat, mis. {"XII":{"kode":"UKK","nama":"Uji Kompetensi Keahlian"}} (null = hapus alasan tingkat itu).`);
    return undefined;
  }
  const h: IsiAlasan = {};
  for (const [k, isi] of Object.entries(v)) {
    const T = k.trim().toUpperCase();
    if (!(TINGKAT as readonly string[]).includes(T)) {
      galat.push(`${t}: tingkat alasan tidak dikenal "${k}" (X, XI, atau XII).`);
      continue;
    }
    const tk = T as 'X' | 'XI' | 'XII';
    if (isi === null) {
      h[tk] = null;
      continue;
    }
    if (!adaObjek(isi) || Object.keys(isi).some((x) => x !== 'kode' && x !== 'nama')) {
      galat.push(`${t}: alasan ${T} harus {"kode":"...","nama":"..."} atau null.`);
      continue;
    }
    const kode = typeof isi.kode === 'string' ? isi.kode.trim() : undefined;
    const nama = typeof isi.nama === 'string' ? isi.nama.trim() : undefined;
    if ((isi.kode !== undefined && kode === undefined) || (isi.nama !== undefined && nama === undefined)) galat.push(`${t}: kode dan nama alasan ${T} harus teks.`);
    else if (!kode && !nama) galat.push(`${t}: alasan ${T} kosong; isi kode dan/atau nama, atau null untuk menghapus.`);
    else if (kode && kode.length > BATAS_KODE_ALASAN) galat.push(`${t}: kode alasan ${T} "${kode}" lebih dari ${BATAS_KODE_ALASAN} karakter.`);
    else h[tk] = { ...(kode ? { kode } : {}), ...(nama ? { nama } : {}) };
  }
  return galat.length > awal ? undefined : h;
}

/** Menerapkan isian ke alasan lama: bidang yang tidak diisi memakai alasan lama tingkat itu, lalu `saran`. */
export function gabungAlasan(lama: KeteranganTingkat | undefined, isi: IsiAlasan, saran: KeteranganKelas): KeteranganTingkat {
  const h: KeteranganTingkat = structuredClone(lama ?? {});
  for (const T of TINGKAT) {
    if (!(T in isi)) continue;
    const v = isi[T];
    if (v === null || v === undefined) delete h[T];
    else h[T] = { kode: v.kode ?? h[T]?.kode ?? saran.kode, nama: v.nama ?? h[T]?.nama ?? saran.nama };
  }
  return h;
}

export const teksAlasan = (k: KeteranganTingkat | undefined): string =>
  TINGKAT.filter((T) => k?.[T]).map((T) => `${T} ${k?.[T]?.kode} (${k?.[T]?.nama})`).join(', ') || '—';
