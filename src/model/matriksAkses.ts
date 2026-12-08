// Matriks Guru × Ruang dan Mapel × Ruang: cara menyunting aturan guru dan aturan mapel sel demi sel.
// Sama dengan peta kelas × ruang: sel disimpan sebagai aturan sederhana pada lapisan yang sedang dibuka; aturan yang lebih rumit
// (khusus kelas, ada catatan, "hanya ruang ini" pada guru) tidak disentuh dan tetap tampil di Lanjutan.

import type { AturanAkses, Proyek, StatusAkses } from './tipe';
import { aturanGuru, aturanMapel, idAkses, pasanganGuruKelas, selesaikanAksesGuru } from './akses';

type Dasar = Pick<Proyek, 'master'> & { akses?: AturanAkses[]; beban?: Proyek['beban'] };
type Lapis = { akses?: AturanAkses[] } | undefined;

// ------------------------------------------------------------------ Guru × Ruang

export type StatusGuru = 'boleh' | 'tidak';

/** Aturan yang mewakili sel matriks guru: berlaku di semua kelas guru itu, tanpa "ruang lainnya" dan tanpa catatan. */
export const aturanSelGuru = (a: AturanAkses): boolean =>
  aturanGuru(a) && (a.status === 'boleh' || a.status === 'tidak') && !a.lainnya && !a.catatan && !a.subjek.rombelIds?.length && !a.subjek.tingkat?.length && !a.subjek.jurusan?.length;

export type PetaGuru = Map<string, Map<string, StatusGuru>>;

export function petaGuruLapis(daftar: AturanAkses[] | undefined): PetaGuru {
  const peta: PetaGuru = new Map();
  for (const a of daftar ?? []) {
    if (!aturanSelGuru(a)) continue;
    for (const gid of a.subjek.guruIds ?? []) {
      const m = peta.get(gid) ?? new Map<string, StatusGuru>();
      for (const u of a.ruangIds) m.set(u, a.status as StatusGuru);
      peta.set(gid, m);
    }
  }
  return peta;
}

export interface UbahanGuru {
  guruId: string;
  ruangId: string;
  /** null = hapus pengaturan sel di lapisan ini */
  status: StatusGuru | null;
}

function aturanDariPetaGuru(peta: PetaGuru, lama: AturanAkses[]): AturanAkses[] {
  const per = new Map<string, { status: StatusGuru; ruang: string[]; guru: string[] }>();
  for (const [gid, m] of [...peta].sort(([a], [b]) => a.localeCompare(b))) {
    for (const status of ['tidak', 'boleh'] as StatusGuru[]) {
      const ruang = [...m].filter(([, s]) => s === status).map(([u]) => u).sort();
      if (!ruang.length) continue;
      const kunci = `${status}|${ruang.join(',')}`;
      const e = per.get(kunci) ?? { status, ruang, guru: [] };
      e.guru.push(gid);
      per.set(kunci, e);
    }
  }
  const idLama = new Map(lama.filter(aturanSelGuru).map((a) => [`${a.status}|${[...a.ruangIds].sort().join(',')}|${[...(a.subjek.guruIds ?? [])].sort().join(',')}`, a.id]));
  return [...per.values()].map((e) => ({ id: idLama.get(`${e.status}|${e.ruang.join(',')}|${[...e.guru].sort().join(',')}`) ?? idAkses(), subjek: { guruIds: e.guru }, ruangIds: e.ruang, status: e.status }));
}

/** Menerapkan perubahan sel pada daftar aturan satu lapisan; aturan lain tetap di tempatnya. */
export function ubahSelGuru(daftar: AturanAkses[] | undefined, ubahan: UbahanGuru[]): AturanAkses[] {
  const semua = daftar ?? [];
  const peta = petaGuruLapis(semua);
  for (const u of ubahan) {
    const m = peta.get(u.guruId) ?? new Map<string, StatusGuru>();
    if (u.status) m.set(u.ruangId, u.status);
    else m.delete(u.ruangId);
    if (m.size) peta.set(u.guruId, m);
    else peta.delete(u.guruId);
  }
  return [...semua.filter((a) => !aturanSelGuru(a)), ...aturanDariPetaGuru(peta, semua)];
}

export interface SelGuruEfektif {
  status: StatusAkses;
  /** kelas-kelas guru itu tidak seragam (ada aturan khusus kelas) */
  campur: boolean;
}

/** Status ruang bagi tiap guru menurut seluruh lapisan: guruId → ruangId → status (campur bila antarkelas berbeda). */
export function efektifGuru(p: Dasar, sem?: Lapis, g?: Lapis): Map<string, Map<string, SelGuruEfektif>> {
  const hasil = new Map<string, Map<string, SelGuruEfektif>>();
  const ajar = pasanganGuruKelas(p);
  const per = selesaikanAksesGuru(p, sem, g);
  for (const [gid, kelas] of ajar) {
    const peta = [...kelas].map((r) => per.get(`${gid}|${r}`));
    const ruang = new Set(peta.flatMap((m) => (m ? [...m.keys()] : [])));
    if (!ruang.size) continue;
    const m = new Map<string, SelGuruEfektif>();
    for (const u of ruang) {
      const s = peta.map((x) => x?.get(u));
      const pertama = s.find((x) => x);
      if (!pertama) continue;
      m.set(u, { status: pertama, campur: s.some((x) => x !== pertama) });
    }
    hasil.set(gid, m);
  }
  return hasil;
}

// ------------------------------------------------------------------ Mapel × Ruang

/** Lingkup kelas yang diatur sekaligus: kosong = semua kelas. */
export interface LingkupMapel {
  tingkat?: string;
  jurusan?: string;
}

const sama1 = (x: string[] | undefined, v: string | undefined): boolean => (x?.length ? x.length === 1 && x[0] === v : !v);

export const cocokLingkup = (a: AturanAkses, mapelId: string, l: LingkupMapel): boolean =>
  aturanMapel(a) && a.subjek.mapelIds?.length === 1 && a.subjek.mapelIds[0] === mapelId && !a.subjek.guruIds?.length && !a.subjek.rombelIds?.length && sama1(a.subjek.tingkat, l.tingkat) && sama1(a.subjek.jurusan, l.jurusan);

export interface KeadaanMapel {
  /** ruang prioritas berurutan */
  prio: string[];
  tidak: string[];
  /** ruang lain tidak boleh (hanya ruang prioritas) */
  hanya: boolean;
  /** aturan "tanpa ruang prioritas" (melepas prioritas dari induk) */
  lepas: boolean;
  ada: boolean;
}

export function keadaanMapel(daftar: AturanAkses[] | undefined, mapelId: string, l: LingkupMapel): KeadaanMapel {
  const cocok = (daftar ?? []).filter((a) => cocokLingkup(a, mapelId, l));
  const pr = cocok.find((a) => a.status !== 'tidak');
  const tk = cocok.find((a) => a.status === 'tidak');
  return { prio: [...(pr?.ruangIds ?? [])], tidak: [...(tk?.ruangIds ?? [])], hanya: pr?.lainnya === 'tidak', lepas: !!pr && !pr.ruangIds.length, ada: !!(pr || tk) };
}

/** Menulis ulang dua aturan (prioritas dan larangan) milik satu mapel pada satu lingkup; id dan catatan lama dipertahankan. */
export function tulisMapel(daftar: AturanAkses[] | undefined, mapelId: string, l: LingkupMapel, n: Partial<Pick<KeadaanMapel, 'prio' | 'tidak' | 'hanya' | 'lepas'>>): AturanAkses[] {
  const semua = daftar ?? [];
  const cur = keadaanMapel(semua, mapelId, l);
  const prio = n.prio ?? cur.prio;
  const tidak = n.tidak ?? cur.tidak;
  const hanya = n.hanya ?? cur.hanya;
  const lepas = n.lepas ?? cur.lepas;
  const subjek = { mapelIds: [mapelId], ...(l.tingkat ? { tingkat: [l.tingkat] } : {}), ...(l.jurusan ? { jurusan: [l.jurusan] } : {}) };
  const iP = semua.findIndex((a) => cocokLingkup(a, mapelId, l) && a.status !== 'tidak');
  const iT = semua.findIndex((a) => cocokLingkup(a, mapelId, l) && a.status === 'tidak');
  const lamaP = semua[iP];
  const lamaT = semua[iT];
  const baruP: AturanAkses | undefined = prio.length || lepas
    ? { id: lamaP?.id ?? idAkses(), subjek, ruangIds: [...prio], status: 'boleh', ...(hanya && prio.length ? { lainnya: 'tidak' as const } : {}), ...(lamaP?.catatan ? { catatan: lamaP.catatan } : {}) }
    : undefined;
  const baruT: AturanAkses | undefined = tidak.length
    ? { id: lamaT?.id ?? idAkses(), subjek, ruangIds: [...tidak], status: 'tidak', ...(lamaT?.catatan ? { catatan: lamaT.catatan } : {}) }
    : undefined;
  const hasil: AturanAkses[] = [];
  semua.forEach((a, i) => {
    if (i === iP) { if (baruP) hasil.push(baruP); }
    else if (i === iT) { if (baruT) hasil.push(baruT); }
    else hasil.push(a);
  });
  if (iP < 0 && baruP) hasil.push(baruP);
  if (iT < 0 && baruT) hasil.push(baruT);
  return hasil;
}

export type AksiMapel = 'prioritas' | 'tidak' | 'hapus';
export interface UbahanMapel {
  mapelId: string;
  ruangId: string;
  aksi: AksiMapel;
}

/** Menerapkan beberapa perubahan sel Mapel × Ruang (berurutan: urutan prioritas mengikuti urutan perubahan). */
export function ubahSelMapel(daftar: AturanAkses[] | undefined, l: LingkupMapel, ubahan: UbahanMapel[]): AturanAkses[] {
  let d = daftar ?? [];
  for (const u of ubahan) {
    const c = keadaanMapel(d, u.mapelId, l);
    if (u.aksi === 'prioritas') d = tulisMapel(d, u.mapelId, l, { prio: c.prio.includes(u.ruangId) ? c.prio : [...c.prio, u.ruangId], tidak: c.tidak.filter((x) => x !== u.ruangId), lepas: false });
    else if (u.aksi === 'tidak') d = tulisMapel(d, u.mapelId, l, { tidak: c.tidak.includes(u.ruangId) ? c.tidak : [...c.tidak, u.ruangId], prio: c.prio.filter((x) => x !== u.ruangId) });
    else d = tulisMapel(d, u.mapelId, l, { prio: c.prio.filter((x) => x !== u.ruangId), tidak: c.tidak.filter((x) => x !== u.ruangId) });
  }
  return d;
}

/** Menggeser satu ruang dalam urutan prioritas (-1 naik, +1 turun). */
export function geserPrioritas(daftar: AturanAkses[] | undefined, mapelId: string, l: LingkupMapel, ruangId: string, arah: -1 | 1): AturanAkses[] {
  const prio = keadaanMapel(daftar, mapelId, l).prio;
  const i = prio.indexOf(ruangId);
  const j = i + arah;
  if (i < 0 || j < 0 || j >= prio.length) return daftar ?? [];
  [prio[i], prio[j]] = [prio[j]!, prio[i]!];
  return tulisMapel(daftar, mapelId, l, { prio });
}

/** Hapus semua pengaturan baris ini di lapisan ini (ikut induk). */
export const kosongkanMapel = (daftar: AturanAkses[] | undefined, mapelId: string, l: LingkupMapel): AturanAkses[] =>
  tulisMapel(daftar, mapelId, l, { prio: [], tidak: [], hanya: false, lepas: false });
