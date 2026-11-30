import type { Slot } from '../model/tipe';

/** Perbedaan dua jadwal untuk himpunan beban yang sama (kunci: beban + hari + jam). */
export interface Selisih {
  /** JP yang posisinya sama persis (hari, jam, ruang) */
  tetap: number;
  /** JP yang lama ada di posisi (hari, jam) yang kini kosong bagi beban itu (bergeser atau hilang) */
  pindahJam: number;
  /** JP di posisi baru yang tadinya tidak ada */
  baru: number;
  /** JP yang tetap di jam yang sama tetapi berganti ruang */
  gantiRuang: number;
  /** jumlah JP bergeser/berganti ruang per beban, untuk rincian */
  perBeban: Map<string, { pindahJam: number; gantiRuang: number }>;
}

const kunci = (s: Slot) => `${s.bebanId}|${s.hari}|${s.jam}`;

/** Membandingkan jadwal `lama` dan `baru`, hanya untuk beban di `bebanIds` (bila diberikan). */
export function selisihJadwal(lama: Slot[], baru: Slot[], bebanIds?: Set<string>): Selisih {
  const pakai = (s: Slot) => !bebanIds || bebanIds.has(s.bebanId);
  const peta = new Map(baru.filter(pakai).map((s) => [kunci(s), s]));
  const hasil: Selisih = { tetap: 0, pindahJam: 0, baru: 0, gantiRuang: 0, perBeban: new Map() };
  const catat = (id: string, f: 'pindahJam' | 'gantiRuang') => {
    const x = hasil.perBeban.get(id) ?? { pindahJam: 0, gantiRuang: 0 };
    x[f] += 1;
    hasil.perBeban.set(id, x);
  };
  const lamaPeta = new Set<string>();
  for (const s of lama.filter(pakai)) {
    const k = kunci(s);
    lamaPeta.add(k);
    const b = peta.get(k);
    if (!b) {
      hasil.pindahJam += 1;
      catat(s.bebanId, 'pindahJam');
    } else if (b.ruangId !== s.ruangId) {
      hasil.gantiRuang += 1;
      catat(s.bebanId, 'gantiRuang');
    } else hasil.tetap += 1;
  }
  for (const k of peta.keys()) if (!lamaPeta.has(k)) hasil.baru += 1;
  return hasil;
}

/** Kalimat ringkas untuk admin dan AI. */
export function teksSelisih(s: Selisih, adaLama: boolean): string {
  if (!adaLama) return 'Tidak ada jadwal sebelumnya untuk dibandingkan (semuanya baru).';
  if (s.pindahJam === 0 && s.gantiRuang === 0 && s.baru === 0) return 'Tidak ada perubahan dari jadwal sebelumnya.';
  return `Dibanding jadwal sebelumnya: ${s.tetap} JP tetap, ${s.pindahJam} JP bergeser jam/hari, ${s.gantiRuang} JP hanya berganti ruang, ${s.baru} JP baru ditempatkan.`;
}
