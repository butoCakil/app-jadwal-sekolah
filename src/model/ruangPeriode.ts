// Pengaturan ruang per periode (tab Ruang): ruang mana yang dipakai pelajaran, jendela waktu tidak dipakai, dan penyesuaian
// aturan jurusan × ruang. Berlapis: Master Data → semester (induk) → kegiatan. Fungsi di sini mengubah objek langsung
// (dipanggil dari dalam `k.ubah`).

import type { JurusanRuang, Kegiatan, KunciRuang, Proyek, Semester } from './tipe';

export type Periode = { sem: Semester; keg?: undefined } | { sem?: Semester; keg: Kegiatan };

const idBaru = (): string => `kr${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;

/** Memecah entri berisi beberapa ruang menjadi satu entri per ruang (cara kerja tab Ruang), supaya jendela tiap ruang bisa diubah sendiri. */
export function pecahKunci(daftar: KunciRuang[] | undefined): KunciRuang[] {
  const hasil: KunciRuang[] = [];
  for (const k of daftar ?? []) {
    if (k.ruangIds.length <= 1) hasil.push(k);
    else k.ruangIds.forEach((r, i) => hasil.push({ ...k, id: i === 0 ? k.id : `${k.id}.${i}`, ruangIds: [r] }));
  }
  return hasil;
}

/** Jendela milik periode itu sendiri (bukan warisan) untuk satu ruang. */
export const kunciSendiri = (t: Semester | Kegiatan, ruangId: string): KunciRuang[] => (t.ruangKunci ?? []).filter((k) => k.ruangIds.includes(ruangId));

/** Kegiatan memiliki pengaturan sendiri untuk ruang ini (menimpa induk): ada jendela, atau dibuka khusus. */
export const menimpaInduk = (g: Kegiatan, ruangId: string): boolean => (g.ruangBuka ?? []).includes(ruangId) || kunciSendiri(g, ruangId).length > 0;

const simpan = (t: Semester | Kegiatan, daftar: KunciRuang[]): void => {
  if (daftar.length) t.ruangKunci = daftar;
  else delete t.ruangKunci;
};

const salin = (daftar: KunciRuang[]): KunciRuang[] => daftar.map((k) => ({ ...structuredClone(k), id: idBaru() }));

/** Jendela yang berlaku untuk ruang ini pada periode: milik sendiri, atau warisan dari induk bila kegiatan tidak menimpa. */
export function kunciBerlaku(sem: Semester | undefined, g: Kegiatan | undefined, ruangId: string): { entri: KunciRuang[]; warisan: boolean } {
  if (!g) return { entri: sem ? kunciSendiri(sem, ruangId) : [], warisan: false };
  if (menimpaInduk(g, ruangId)) return { entri: kunciSendiri(g, ruangId), warisan: false };
  return { entri: sem ? kunciSendiri(sem, ruangId) : [], warisan: true };
}

/** Centang/hapus centang "dipakai pelajaran". Hapus centang = tidak dipakai sepanjang hari (jendela waktu bisa dipersempit sesudahnya). */
export function setPakai(sem: Semester | undefined, g: Kegiatan | undefined, ruangId: string, pakai: boolean): void {
  const t = g ?? sem;
  if (!t) return;
  const lain = pecahKunci(t.ruangKunci).filter((k) => !k.ruangIds.includes(ruangId));
  if (!g) {
    simpan(t, pakai ? lain : [...lain, { id: idBaru(), ruangIds: [ruangId] }]);
    return;
  }
  const buka = new Set(g.ruangBuka ?? []);
  if (pakai) {
    simpan(g, lain);
    if (sem && kunciSendiri(sem, ruangId).length) buka.add(ruangId);
    else buka.delete(ruangId);
  } else {
    buka.delete(ruangId);
    simpan(g, [...lain, { id: idBaru(), ruangIds: [ruangId] }]);
  }
  if (buka.size) g.ruangBuka = [...buka];
  else delete g.ruangBuka;
}

/** Kegiatan mulai menyesuaikan ruang ini: jendela induk disalin sebagai titik awal. */
export function sesuaikanRuang(sem: Semester | undefined, g: Kegiatan, ruangId: string): void {
  if (menimpaInduk(g, ruangId)) return;
  const dasar = sem ? salin(pecahKunci(sem.ruangKunci).filter((k) => k.ruangIds.includes(ruangId))) : [];
  simpan(g, [...pecahKunci(g.ruangKunci), ...dasar]);
}

/** Menambah satu jendela waktu untuk ruang yang tidak dipakai. */
export function tambahJendela(sem: Semester | undefined, g: Kegiatan | undefined, ruangId: string): void {
  const t = g ?? sem;
  if (!t) return;
  if (g) sesuaikanRuang(sem, g, ruangId);
  simpan(t, [...pecahKunci(t.ruangKunci), { id: idBaru(), ruangIds: [ruangId] }]);
}

/** Menghapus satu jendela. Jendela terakhir yang dihapus = ruang kembali dipakai (pada kegiatan: dibuka khusus bila induk menguncinya). */
export function hapusJendela(sem: Semester | undefined, g: Kegiatan | undefined, kunciId: string): void {
  const t = g ?? sem;
  const k = t?.ruangKunci?.find((x) => x.id === kunciId) ?? pecahKunci(t?.ruangKunci).find((x) => x.id === kunciId);
  if (!t || !k) return;
  const ruangId = k.ruangIds[0] as string;
  const lain = pecahKunci(t.ruangKunci).filter((x) => x.id !== kunciId);
  simpan(t, lain);
  if (g && !lain.some((x) => x.ruangIds.includes(ruangId)) && sem && kunciSendiri(sem, ruangId).length) g.ruangBuka = [...new Set([...(g.ruangBuka ?? []), ruangId])];
}

/** Mengubah bidang satu jendela. */
export function ubahJendela(t: Semester | Kegiatan, kunciId: string, f: 'mulai' | 'selesai' | 'catatan', nilai: string): void {
  const daftar = pecahKunci(t.ruangKunci);
  const k = daftar.find((x) => x.id === kunciId);
  if (!k) return;
  if (nilai.trim()) k[f] = nilai.trim();
  else delete k[f];
  simpan(t, daftar);
}

/** Menyalakan/mematikan satu hari pada jendela; kosong atau semua hari = setiap hari. Mengembalikan false bila ditolak (minimal satu hari). */
export function ubahHariJendela(t: Semester | Kegiatan, kunciId: string, hari: number, jumlahHari: number): boolean {
  const daftar = pecahKunci(t.ruangKunci);
  const k = daftar.find((x) => x.id === kunciId);
  if (!k) return false;
  const kini = k.hari?.length ? new Set(k.hari) : new Set(Array.from({ length: jumlahHari }, (_, i) => i));
  if (kini.has(hari)) kini.delete(hari);
  else kini.add(hari);
  if (kini.size === 0) return false;
  if (kini.size === jumlahHari) delete k.hari;
  else k.hari = [...kini].sort((a, b) => a - b);
  simpan(t, daftar);
  return true;
}

/** Kegiatan kembali mengikuti induk untuk ruang ini. */
export function kembalikanRuang(g: Kegiatan, ruangId: string): void {
  simpan(g, pecahKunci(g.ruangKunci).filter((k) => !k.ruangIds.includes(ruangId)));
  const buka = (g.ruangBuka ?? []).filter((r) => r !== ruangId);
  if (buka.length) g.ruangBuka = buka;
  else delete g.ruangBuka;
}

// ------------------------------------------------------------------ jurusan × ruang

/** Status aturan Master untuk jurusan × ruang: true = dilarang. */
export function dilarangMaster(p: Pick<Proyek, 'aturan'>, jurusan: string, ruangId: string): boolean {
  return p.aturan.some((a) => a.jenis === 'ruangTerlarang' && a.jurusan === jurusan && a.ruangIds.includes(ruangId));
}

/** Mengatur penyesuaian satu jurusan × ruang pada periode; `nilai` kosong = ikut lapisan di atasnya. */
export function setJurusanRuang(t: Semester | Kegiatan, jurusan: string, ruangId: string, nilai: '' | 'boleh' | 'tidak'): void {
  const h: JurusanRuang = { ...(t.jurusanRuang ?? {}) };
  const m = { ...(h[jurusan] ?? {}) };
  if (nilai) m[ruangId] = nilai;
  else delete m[ruangId];
  if (Object.keys(m).length) h[jurusan] = m;
  else delete h[jurusan];
  if (Object.keys(h).length) t.jurusanRuang = h;
  else delete t.jurusanRuang;
}

/** Banyaknya penyesuaian jurusan × ruang milik periode itu. */
export const jumlahPenyesuaian = (t: Semester | Kegiatan | undefined): number => Object.values(t?.jurusanRuang ?? {}).reduce((n, m) => n + Object.keys(m).length, 0);
