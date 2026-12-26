// Kalender pendidikan (kaldik) per tahun ajaran: berkas asli unggahan admin dan angka hari/minggu efektif menurut kaldik itu.
// Disimpan di `Identitas.kaldik`, jadi ikut terbit, Sinkron, dan tetap dipertahankan saat memuat dataset. Tanpa DOM.

export const TINGKAT_KALDIK = ['X', 'XI', 'XII'] as const;
export type TingkatKaldik = (typeof TINGKAT_KALDIK)[number];

/** Hari efektif belajar (HEB) dan minggu efektif belajar (MEB). */
export interface Efektif {
  heb: number;
  meb: number;
}

export type HariBulan = { bulan: string } & Partial<Record<TingkatKaldik, Efektif>>;

export interface BerkasKaldik {
  /** `berkas/kaldik-<sidik>.(pdf|jpg|png)`: di repo berada di `data/terbit/`, di situs di akar aplikasi. */
  berkas: string;
  /** ukuran dalam byte */
  ukuran: number;
}

export interface KaldikTahun {
  /** tahun ajaran, mis. "2026/2027" */
  tahun: string;
  asli?: BerkasKaldik;
  /** kosong = kaldik tidak mencantumkan hari efektif */
  hari?: HariBulan[];
}

const POLA_BERKAS = /^berkas\/kaldik-[0-9a-f]{12}\.(pdf|jpg|png)$/;

export function tahunSah(t: unknown): t is string {
  const m = typeof t === 'string' ? /^(\d{4})\/(\d{4})$/.exec(t) : null;
  return !!m && Number(m[2]) === Number(m[1]) + 1;
}

/** Dua belas bulan (YYYY-MM) tahun ajaran, Juli sampai Juni. */
export function bulanDariTahun(tahun: string): string[] {
  const awal = Number(tahun.slice(0, 4));
  return Array.from({ length: 12 }, (_, i) => `${i < 6 ? awal : awal + 1}-${String(((i + 6) % 12) + 1).padStart(2, '0')}`);
}

/** Tahun ajaran yang memuat suatu bulan (YYYY-MM) atau tanggal. */
export function tahunAjaranDari(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const awal = Number(iso.slice(5, 7)) >= 7 ? y : y - 1;
  return `${awal}/${awal + 1}`;
}

/** Tahun ajaran yang sedang dipakai aplikasi: menurut semester paling awal, atau menurut tanggal acuan. */
export function tahunAjaranProyek(p: { semesters?: { mulai: string }[] }, acuan: string): string {
  const mulai = (p.semesters ?? []).map((s) => s.mulai).filter(Boolean).sort()[0];
  return tahunAjaranDari(mulai ?? acuan);
}

export const berkasKaldikSah = (x: unknown): x is BerkasKaldik => {
  const b = x as BerkasKaldik | null;
  return !!b && typeof b === 'object' && typeof b.berkas === 'string' && POLA_BERKAS.test(b.berkas) && Number.isInteger(b.ukuran) && b.ukuran > 0;
};

export const efektifSah = (x: unknown): x is Efektif => {
  const e = x as Efektif | null;
  const dalam = (n: unknown, maks: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= maks;
  return !!e && typeof e === 'object' && dalam(e.heb, 31) && dalam(e.meb, 6);
};

function bersihkanHari(x: unknown, tahun: string): HariBulan[] {
  if (!Array.isArray(x)) return [];
  const bulan = bulanDariTahun(tahun);
  const peta = new Map<string, HariBulan>();
  for (const b of x as Record<string, unknown>[]) {
    if (!b || typeof b.bulan !== 'string' || !bulan.includes(b.bulan)) continue;
    const h: HariBulan = { bulan: b.bulan };
    for (const t of TINGKAT_KALDIK) {
      const e = b[t];
      if (efektifSah(e)) h[t] = { heb: e.heb, meb: e.meb };
    }
    if (Object.keys(h).length > 1) peta.set(h.bulan, h);
  }
  return bulan.flatMap((b) => peta.get(b) ?? []);
}

/** Menyaring daftar kaldik dari data luar; hanya isian sah yang dipertahankan, satu entri per tahun ajaran; kosong = undefined. */
export function bersihkanKaldik(x: unknown): KaldikTahun[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const peta = new Map<string, KaldikTahun>();
  for (const k of x as Record<string, unknown>[]) {
    if (!k || !tahunSah(k.tahun)) continue;
    const h: KaldikTahun = { tahun: k.tahun };
    if (berkasKaldikSah(k.asli)) h.asli = { berkas: k.asli.berkas, ukuran: k.asli.ukuran };
    const hari = bersihkanHari(k.hari, k.tahun);
    if (hari.length) h.hari = hari;
    if (h.asli || h.hari) peta.set(h.tahun, h);
  }
  return peta.size ? [...peta.values()].sort((a, b) => a.tahun.localeCompare(b.tahun)) : undefined;
}

type Wadah = { identitas?: { kaldik?: KaldikTahun[] } };

export const kaldikTahun = (p: Wadah, tahun: string): KaldikTahun | undefined => p.identitas?.kaldik?.find((k) => k.tahun === tahun);

/** Mengubah entri satu tahun ajaran; entri yang jadi kosong dihapus. */
export function ubahKaldik(p: Wadah, tahun: string, ubah: (k: KaldikTahun) => void): void {
  const lama = kaldikTahun(p, tahun);
  const k: KaldikTahun = lama ? structuredClone(lama) : { tahun };
  ubah(k);
  const daftar = bersihkanKaldik([...(p.identitas?.kaldik ?? []).filter((x) => x.tahun !== tahun), k]);
  if (daftar) (p.identitas ??= {}).kaldik = daftar;
  else if (p.identitas) {
    delete p.identitas.kaldik;
    if (!Object.keys(p.identitas).length) delete p.identitas;
  }
}

/** Jumlah setahun per tingkat; tingkat yang tidak punya isian tidak disertakan. */
export function totalEfektif(k: KaldikTahun | undefined): [TingkatKaldik, Efektif][] {
  return TINGKAT_KALDIK.flatMap((t) => {
    const isi = (k?.hari ?? []).flatMap((b) => b[t] ?? []);
    return isi.length ? [[t, isi.reduce((a, e) => ({ heb: a.heb + e.heb, meb: a.meb + e.meb }), { heb: 0, meb: 0 })] as [TingkatKaldik, Efektif]] : [];
  });
}

/** Alamat cadangan berkas langsung dari repo, dipakai selama situs belum selesai dibangun ulang sesudah unggah. */
export const cadanganKaldik = (berkas: string): string => `https://raw.githubusercontent.com/butoCakil/app-jadwal-sekolah/main/data/terbit/${berkas}`;

export async function ambilKaldik(berkas: string, ambil: typeof fetch = fetch): Promise<Blob | null> {
  for (const alamat of [berkas, cadanganKaldik(berkas)]) {
    try {
      const r = await ambil(alamat);
      if (!r.ok) continue;
      // server yang mengembalikan index.html untuk berkas yang belum ada tidak boleh dianggap berhasil
      if (r.headers.get('content-type')?.includes('text/html')) continue;
      return await r.blob();
    } catch {
      /* coba alamat berikutnya */
    }
  }
  return null;
}
