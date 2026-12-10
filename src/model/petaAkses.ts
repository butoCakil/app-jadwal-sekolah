// Peta kelas × ruang: cara menyunting Akses ruang sel demi sel tanpa menulis aturan satu per satu.
// Sel yang diubah di peta disimpan sebagai aturan "per kelas" sederhana (kelas tertentu, tanpa mapel/guru/ruang lainnya) pada
// lapisan yang sedang dibuka. Aturan sederhana itu selalu dipadatkan (satu aturan per status + kumpulan ruang, banyak kelas)
// dan ditaruh di akhir lapisan, sehingga menang atas aturan kelas lain di lapisan yang sama. Aturan lain tidak disentuh.

import type { AturanAkses, Kegiatan, KunciRuang, Proyek, Semester, StatusAkses } from './tipe';
import { aturanGuru, aturanMapel, idAkses } from './akses';

/** Aturan yang mewakili sel peta: kelas tertentu saja, tanpa mapel, guru, atau "ruang lainnya". */
export const aturanSel = (a: AturanAkses): boolean =>
  !!a.subjek.rombelIds?.length && !aturanMapel(a) && !aturanGuru(a) && !a.subjek.guruIds?.length && !a.lainnya && !a.subjek.tingkat?.length && !a.subjek.jurusan?.length;

export type PetaSel = Map<string, Map<string, StatusAkses>>;

/** Isi sel yang diatur aturan sederhana pada satu lapisan (urutan aturan dihormati; Utama hanya satu per kelas). */
export function petaLapis(daftar: AturanAkses[] | undefined): PetaSel {
  const peta: PetaSel = new Map();
  for (const a of daftar ?? []) {
    if (!aturanSel(a)) continue;
    for (const rb of a.subjek.rombelIds ?? []) {
      const m = peta.get(rb) ?? new Map<string, StatusAkses>();
      if (a.status === 'utama') for (const [u, st] of m) if (st === 'utama' && !a.ruangIds.includes(u)) m.delete(u);
      for (const u of a.ruangIds) m.set(u, a.status);
      peta.set(rb, m);
    }
  }
  return peta;
}

export interface UbahanSel {
  rombelId: string;
  ruangId: string;
  /** null = hapus pengaturan sel ini di lapisan ini (ikut lapisan di atasnya) */
  status: StatusAkses | null;
}

/** Menyusun ulang aturan sederhana dari isi peta: satu aturan per (status, kumpulan ruang), kelas digabung. */
export function aturanDariPeta(peta: PetaSel, lama: AturanAkses[] = []): AturanAkses[] {
  const per = new Map<string, { status: StatusAkses; ruang: string[]; kelas: string[] }>();
  for (const [rb, m] of [...peta].sort(([a], [b]) => a.localeCompare(b))) {
    const perStatus = new Map<StatusAkses, string[]>();
    for (const [u, st] of m) perStatus.set(st, [...(perStatus.get(st) ?? []), u]);
    for (const [st, ruang] of perStatus) {
      ruang.sort();
      const kunci = `${st}|${ruang.join(',')}`;
      const e = per.get(kunci) ?? { status: st, ruang, kelas: [] };
      e.kelas.push(rb);
      per.set(kunci, e);
    }
  }
  // id lama dipakai lagi bila isinya sama, supaya Sinkron tidak melihat perubahan semu
  const idLama = new Map(lama.filter(aturanSel).map((a) => [`${a.status}|${[...a.ruangIds].sort().join(',')}|${[...(a.subjek.rombelIds ?? [])].sort().join(',')}`, a.id]));
  const urut: StatusAkses[] = ['tidak', 'cadangan', 'boleh', 'utama'];
  return [...per.values()]
    .sort((a, b) => urut.indexOf(a.status) - urut.indexOf(b.status) || a.kelas[0]!.localeCompare(b.kelas[0]!))
    .map((e) => ({ id: idLama.get(`${e.status}|${e.ruang.join(',')}|${[...e.kelas].sort().join(',')}`) ?? idAkses(), subjek: { rombelIds: e.kelas }, ruangIds: e.ruang, status: e.status }));
}

/** Menerapkan perubahan sel pada daftar aturan satu lapisan; aturan yang bukan aturan sel tetap di tempatnya. */
export function ubahSel(daftar: AturanAkses[] | undefined, ubahan: UbahanSel[]): AturanAkses[] {
  const semua = daftar ?? [];
  const peta = petaLapis(semua);
  for (const u of ubahan) {
    const m = peta.get(u.rombelId) ?? new Map<string, StatusAkses>();
    if (u.status === 'utama') for (const [r, st] of m) if (st === 'utama' && r !== u.ruangId) m.delete(r);
    if (u.status) m.set(u.ruangId, u.status);
    else m.delete(u.ruangId);
    if (m.size) peta.set(u.rombelId, m);
    else peta.delete(u.rombelId);
  }
  return [...semua.filter((a) => !aturanSel(a)), ...aturanDariPeta(peta, semua)];
}

// ------------------------------------------------------------------ baris kelompok (semua kelas / angkatan / jurusan)

/** Lingkup baris kelompok di peta kelas: kosong = semua kelas; satu angkatan dan/atau satu jurusan. */
export interface LingkupKelompok {
  tingkat?: string;
  jurusan?: string;
}

const samaSatu = (xs: string[] | undefined, v?: string): boolean => (v ? xs?.length === 1 && xs[0] === v : !xs?.length);

/** Aturan kelas tanpa kelas tertentu yang tepat berlingkup baris kelompok ini (tanpa mapel, guru, atau "ruang lainnya"). */
export const aturanKelompokKelas = (a: AturanAkses, l: LingkupKelompok): boolean =>
  !aturanMapel(a) && !aturanGuru(a) && !a.subjek.guruIds?.length && !a.subjek.rombelIds?.length && !a.lainnya && samaSatu(a.subjek.tingkat, l.tingkat) && samaSatu(a.subjek.jurusan, l.jurusan);

/** Isi baris kelompok menurut beberapa lapisan berurutan (yang belakangan menimpa). */
export function petaKelompok(lapis: (AturanAkses[] | undefined)[], l: LingkupKelompok): Map<string, StatusAkses> {
  const m = new Map<string, StatusAkses>();
  for (const daftar of lapis) for (const a of daftar ?? []) if (aturanKelompokKelas(a, l)) for (const u of a.ruangIds) m.set(u, a.status);
  return m;
}

/**
 * Mengubah sel baris kelompok pada satu lapisan: aturan kelompok lingkup itu ditulis ulang (satu aturan per status) di tempat aturan
 * lamanya. Sel kelas-kelas `kelas` pada ruang yang diubah di lapisan ini dihapus, supaya hasilnya benar-benar berlaku untuk semua kelas itu.
 */
export function ubahSelKelompok(daftar: AturanAkses[] | undefined, l: LingkupKelompok, ubahan: { ruangId: string; status: StatusAkses | null }[], kelas: string[] = []): AturanAkses[] {
  const semua = daftar ?? [];
  const m = petaKelompok([semua], l);
  for (const u of ubahan) {
    if (u.status) m.set(u.ruangId, u.status);
    else m.delete(u.ruangId);
  }
  const subjek = { ...(l.tingkat ? { tingkat: [l.tingkat] } : {}), ...(l.jurusan ? { jurusan: [l.jurusan] } : {}) };
  const lama = semua.filter((a) => aturanKelompokKelas(a, l));
  const perStatus = new Map<StatusAkses, string[]>();
  for (const [u, st] of m) perStatus.set(st, [...(perStatus.get(st) ?? []), u]);
  const urut: StatusAkses[] = ['tidak', 'cadangan', 'boleh', 'utama'];
  const baru: AturanAkses[] = [...perStatus].sort(([a], [b]) => urut.indexOf(a) - urut.indexOf(b)).map(([status, ruang]) => {
    const x = lama.find((a) => a.status === status);
    return { id: x?.id ?? idAkses(), subjek: structuredClone(subjek), ruangIds: ruang.sort(), status, ...(x?.catatan ? { catatan: x.catatan } : {}) };
  });
  const i = semua.findIndex((a) => aturanKelompokKelas(a, l));
  const sisa = semua.filter((a) => !aturanKelompokKelas(a, l));
  const j = i < 0 ? sisa.length : semua.slice(0, i).filter((a) => !aturanKelompokKelas(a, l)).length;
  const hasil = [...sisa.slice(0, j), ...baru, ...sisa.slice(j)];
  const hapusKelas = kelas.flatMap((rombelId) => ubahan.map((u) => ({ rombelId, ruangId: u.ruangId, status: null })));
  return hapusKelas.length ? ubahSel(hasil, hapusKelas) : hasil;
}

// ------------------------------------------------------------------ profil dan salin antarperiode

/** Pengaturan ruang satu periode yang bisa disimpan sebagai profil atau disalin ke periode lain. */
export interface IsiRuangPeriode {
  akses?: AturanAkses[];
  ruangKunci?: KunciRuang[];
  ruangBuka?: string[];
  abaikanPrioritas?: boolean;
  ruangKelasMutlak?: boolean;
}

export interface ProfilRuang extends IsiRuangPeriode {
  id: string;
  nama: string;
  /** ISO waktu dibuat/diperbarui */
  diubah: string;
}

type Wadah = (Semester | Kegiatan | Proyek) & IsiRuangPeriode;

/** Mengambil pengaturan ruang sebuah periode (Master: hanya akses). Salinan lepas, id aturan baru. */
export function ambilIsiRuang(w: Wadah, master = false): IsiRuangPeriode {
  const s = structuredClone(w) as IsiRuangPeriode;
  const hasil: IsiRuangPeriode = {};
  if (s.akses?.length) hasil.akses = s.akses.map((a) => ({ ...a, id: idAkses() }));
  if (master) return hasil;
  if (s.ruangKunci?.length) hasil.ruangKunci = s.ruangKunci.map((x, i) => ({ ...x, id: `rk${Date.now().toString(36)}${i}` }));
  if (s.ruangBuka?.length) hasil.ruangBuka = [...s.ruangBuka];
  if (s.abaikanPrioritas !== undefined) hasil.abaikanPrioritas = s.abaikanPrioritas;
  if (s.ruangKelasMutlak !== undefined) hasil.ruangKelasMutlak = s.ruangKelasMutlak;
  return hasil;
}

const KUNCI_ISI: (keyof IsiRuangPeriode)[] = ['akses', 'ruangKunci', 'ruangBuka', 'abaikanPrioritas', 'ruangKelasMutlak'];

/** Mengganti pengaturan ruang periode dengan `isi` (yang tidak ada di `isi` dikosongkan = ikut induk). Master hanya akses. */
export function pasangIsiRuang(w: Wadah, isi: IsiRuangPeriode, master = false): void {
  const o = w as unknown as Record<string, unknown>;
  const salin = structuredClone(isi);
  for (const k of master ? (['akses'] as const) : KUNCI_ISI) {
    const v = salin[k];
    if (v === undefined || (Array.isArray(v) && !v.length)) delete o[k];
    else o[k] = Array.isArray(v) && k === 'akses' ? (v as AturanAkses[]).map((a) => ({ ...a, id: idAkses() })) : v;
  }
}

/** Kosongkan semua pengaturan ruang periode (kembali mengikuti induk). */
export function kosongkanIsiRuang(w: Wadah): void {
  pasangIsiRuang(w, {});
}

/** Jumlah hal yang diatur periode (untuk ringkasan). */
export function hitungIsiRuang(w: IsiRuangPeriode | undefined): number {
  if (!w) return 0;
  return (w.akses?.length ?? 0) + (w.ruangKunci?.length ?? 0) + (w.ruangBuka?.length ?? 0) + (w.abaikanPrioritas !== undefined ? 1 : 0) + (w.ruangKelasMutlak !== undefined ? 1 : 0);
}

/** Simpan (atau timpa, bila nama sama) profil ruang di proyek. */
export function simpanProfil(p: Proyek, nama: string, isi: IsiRuangPeriode): ProfilRuang {
  const daftar = p.profilRuang ?? [];
  const lama = daftar.find((x) => x.nama.trim().toLowerCase() === nama.trim().toLowerCase());
  const profil: ProfilRuang = { ...structuredClone(isi), id: lama?.id ?? `pr${Date.now().toString(36)}`, nama: nama.trim(), diubah: new Date().toISOString() };
  p.profilRuang = lama ? daftar.map((x) => (x.id === lama.id ? profil : x)) : [...daftar, profil];
  return profil;
}

/** Ringkasan isi profil untuk ditampilkan. */
export function ringkasProfil(x: IsiRuangPeriode): string {
  const bag = [x.akses?.length ? `${x.akses.length} aturan akses` : '', x.ruangKunci?.length ? `${x.ruangKunci.length} ruang tidak dipakai` : '', x.abaikanPrioritas ? 'abaikan ruang prioritas' : ''].filter(Boolean);
  return bag.join(', ') || 'kosong (ikut induk)';
}
