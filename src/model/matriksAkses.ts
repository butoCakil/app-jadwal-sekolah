// Matriks Guru × Ruang dan Mapel × Ruang: cara menyunting aturan guru dan aturan mapel sel demi sel.
// Sama dengan peta kelas × ruang: sel disimpan sebagai aturan sederhana pada lapisan yang sedang dibuka; aturan yang lebih rumit
// (khusus kelas, ada catatan, "hanya ruang ini" pada guru) tidak disentuh dan tetap tampil di Lanjutan.

import type { AturanAkses, Proyek, StatusAkses, SubjekAkses } from './tipe';
import { aturanGuru, aturanMapel, idAkses, kekhususan, pasanganGuruKelas, selesaikanAksesGuru, subjekCocok } from './akses';
import { ruangDijadwalkan } from './ruang';

type Dasar = Pick<Proyek, 'master'> & { akses?: AturanAkses[]; beban?: Proyek['beban'] };
type Lapis = { akses?: AturanAkses[] } | undefined;

// ------------------------------------------------------------------ Lingkup

/**
 * Lingkup kelas yang diatur sekaligus: kosong = semua kelas. Bisa beberapa angkatan, beberapa jurusan, atau satu kelas;
 * `guruId` hanya dipakai aturan mapel (mapel itu bila diajar guru tertentu).
 */
export interface Lingkup {
  tingkat?: string | string[];
  jurusan?: string | string[];
  rombelId?: string;
  guruId?: string;
}
export type LingkupMapel = Lingkup;

const himpunan = (v?: string | string[]): string[] => (v === undefined ? [] : Array.isArray(v) ? [...v] : v ? [v] : []).sort();
const samaHim = (a: string[] | undefined, b?: string | string[]): boolean => {
  const x = [...(a ?? [])].sort();
  const y = himpunan(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
};
const lingkupSama = (s: SubjekAkses, l: Lingkup): boolean => samaHim(s.tingkat, l.tingkat) && samaHim(s.jurusan, l.jurusan) && samaHim(s.rombelIds, l.rombelId);
const subjekLingkup = (l: Lingkup): SubjekAkses => {
  const t = himpunan(l.tingkat);
  const j = himpunan(l.jurusan);
  return { ...(t.length ? { tingkat: t } : {}), ...(j.length ? { jurusan: j } : {}), ...(l.rombelId ? { rombelIds: [l.rombelId] } : {}) };
};
/** Kalimat lingkup untuk judul dan jendela. */
export function namaLingkup(p: Pick<Proyek, 'master'>, l: Lingkup): string {
  const kelas = l.rombelId ? p.master.rombel.find((r) => r.id === l.rombelId)?.kode : '';
  const bag = kelas ? `kelas ${kelas}` : [himpunan(l.tingkat).length ? `angkatan ${himpunan(l.tingkat).join(', ')}` : '', himpunan(l.jurusan).length ? `jurusan ${himpunan(l.jurusan).join(', ')}` : ''].filter(Boolean).join(' ') || 'semua kelas';
  const guru = l.guruId ? ` (guru ${p.master.guru.find((g) => g.id === l.guruId)?.kode ?? '?'})` : '';
  return bag + guru;
}
export const lingkupKosong = (l: Lingkup): boolean => !himpunan(l.tingkat).length && !himpunan(l.jurusan).length && !l.rombelId;

// ------------------------------------------------------------------ Guru × Ruang

export type StatusGuru = 'boleh' | 'tidak' | 'cadangan';

/**
 * Aturan yang mewakili sel matriks guru pada satu lingkup: satu guru atau lebih, tanpa catatan. Status Boleh atau Tidak; aturan
 * "hanya" (Boleh dengan ruang lain Tidak) hanya untuk satu guru.
 */
export const aturanSelGuru = (a: AturanAkses, l: Lingkup = {}): boolean =>
  aturanGuru(a) && (a.status === 'boleh' || a.status === 'tidak' || a.status === 'cadangan') && !a.catatan && lingkupSama(a.subjek, l)
  && (!a.lainnya || (a.lainnya === 'tidak' && a.status === 'boleh' && a.subjek.guruIds?.length === 1));

export type PetaGuru = Map<string, Map<string, StatusGuru>>;

export function petaGuruLapis(daftar: AturanAkses[] | undefined, l: Lingkup = {}): PetaGuru {
  const peta: PetaGuru = new Map();
  for (const a of daftar ?? []) {
    if (!aturanSelGuru(a, l)) continue;
    for (const gid of a.subjek.guruIds ?? []) {
      const m = peta.get(gid) ?? new Map<string, StatusGuru>();
      for (const u of a.ruangIds) m.set(u, a.status as StatusGuru);
      peta.set(gid, m);
    }
  }
  return peta;
}

/** Guru yang bertanda "hanya" (ruang lain tidak boleh) pada lapisan dan lingkup ini. */
export function hanyaGuruLapis(daftar: AturanAkses[] | undefined, l: Lingkup = {}): Set<string> {
  const hasil = new Set<string>();
  for (const a of daftar ?? []) if (aturanSelGuru(a, l) && a.lainnya === 'tidak') for (const g of a.subjek.guruIds ?? []) hasil.add(g);
  return hasil;
}

export interface UbahanGuru {
  guruId: string;
  ruangId: string;
  /** null = hapus pengaturan sel ini di lapisan ini */
  status: StatusGuru | null;
}
export interface UbahanHanya {
  guruId: string;
  hanya: boolean;
}

function aturanDariPetaGuru(peta: PetaGuru, hanya: Set<string>, lama: AturanAkses[], l: Lingkup): AturanAkses[] {
  const per = new Map<string, { status: StatusGuru; ruang: string[]; guru: string[]; hanya: boolean }>();
  for (const [gid, m] of [...peta].sort(([a], [b]) => a.localeCompare(b))) {
    // urutan penting: Cadangan terakhir agar tidak tertutup tanda "hanya" (Boleh + ruang lain tidak boleh) pada guru yang sama
    for (const status of ['tidak', 'boleh', 'cadangan'] as StatusGuru[]) {
      const ruang = [...m].filter(([, s]) => s === status).map(([u]) => u).sort();
      if (!ruang.length) continue;
      const h = status === 'boleh' && hanya.has(gid);
      const kunci = `${status}|${h ? `hanya:${gid}` : ''}|${ruang.join(',')}`;
      const e = per.get(kunci) ?? { status, ruang, guru: [], hanya: h };
      e.guru.push(gid);
      per.set(kunci, e);
    }
  }
  const kunciLama = (a: AturanAkses) => `${a.status}|${a.lainnya ? `hanya:${a.subjek.guruIds?.[0]}` : ''}|${[...a.ruangIds].sort().join(',')}|${[...(a.subjek.guruIds ?? [])].sort().join(',')}`;
  const idLama = new Map(lama.filter((a) => aturanSelGuru(a, l)).map((a) => [kunciLama(a), a.id]));
  const lingkup = subjekLingkup(l);
  return [...per.values()].map((e) => {
    const k = `${e.status}|${e.hanya ? `hanya:${e.guru[0]}` : ''}|${e.ruang.join(',')}|${[...e.guru].sort().join(',')}`;
    return { id: idLama.get(k) ?? idAkses(), subjek: { guruIds: e.guru, ...lingkup }, ruangIds: e.ruang, status: e.status, ...(e.hanya ? { lainnya: 'tidak' as const } : {}) };
  });
}

/** Menerapkan perubahan sel (dan tanda "hanya") pada daftar aturan satu lapisan; aturan lain tetap di tempatnya. */
export function ubahSelGuru(daftar: AturanAkses[] | undefined, ubahan: UbahanGuru[], l: Lingkup = {}, hanyaUbah: UbahanHanya[] = []): AturanAkses[] {
  const semua = daftar ?? [];
  const peta = petaGuruLapis(semua, l);
  const hanya = hanyaGuruLapis(semua, l);
  for (const u of ubahan) {
    const m = peta.get(u.guruId) ?? new Map<string, StatusGuru>();
    if (u.status) m.set(u.ruangId, u.status);
    else m.delete(u.ruangId);
    if (m.size) peta.set(u.guruId, m);
    else peta.delete(u.guruId);
  }
  for (const h of hanyaUbah) {
    if (h.hanya) hanya.add(h.guruId);
    else hanya.delete(h.guruId);
  }
  // "hanya" tanpa satu pun ruang Boleh akan menutup semua ruang: dibuang
  for (const g of [...hanya]) if (![...(peta.get(g) ?? [])].some(([, s]) => s === 'boleh')) hanya.delete(g);
  return [...semua.filter((a) => !aturanSelGuru(a, l)), ...aturanDariPetaGuru(peta, hanya, semua, l)];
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

export interface GuruLingkup {
  sel: Map<string, StatusAkses>;
  hanya: boolean;
}

/**
 * Status ruang bagi tiap guru pada SATU lingkup. Lingkup satu kelas: hasil akhir untuk kelas itu (semua aturan yang mengenai kelas itu).
 * Lingkup lain: aturan yang persis berlingkup itu, lapisan terdalam menimpa.
 */
export function guruPadaLingkup(p: Dasar, lapis: (AturanAkses[] | undefined)[], l: Lingkup, sem?: Lapis, g?: Lapis): Map<string, GuruLingkup> {
  const hasil = new Map<string, GuruLingkup>();
  if (l.rombelId) {
    const kelas = p.master.rombel.find((r) => r.id === l.rombelId);
    for (const [k, m] of selesaikanAksesGuru(p, sem, g)) {
      const [gid, rid] = k.split('|') as [string, string];
      if (rid === l.rombelId) hasil.set(gid, { sel: new Map(m), hanya: false });
    }
    if (kelas) for (const daftar of lapis) for (const a of daftar ?? []) if (aturanGuru(a) && a.lainnya === 'tidak' && subjekCocok(a.subjek, kelas)) for (const gid of a.subjek.guruIds ?? []) { const e = hasil.get(gid); if (e) e.hanya = true; }
    return hasil;
  }
  for (const daftar of lapis) {
    const peta = petaGuruLapis(daftar, l);
    const hanya = hanyaGuruLapis(daftar, l);
    for (const [gid, m] of peta) {
      const e = hasil.get(gid) ?? { sel: new Map<string, StatusAkses>(), hanya: false };
      for (const [u, st] of m) e.sel.set(u, st);
      hasil.set(gid, e);
    }
    for (const gid of hanya) { const e = hasil.get(gid); if (e) e.hanya = true; }
  }
  return hasil;
}

// ------------------------------------------------------------------ Mapel × Ruang

export const cocokLingkup = (a: AturanAkses, mapelId: string, l: Lingkup): boolean =>
  aturanMapel(a) && a.subjek.mapelIds?.length === 1 && a.subjek.mapelIds[0] === mapelId && samaHim(a.subjek.guruIds, l.guruId) && lingkupSama(a.subjek, l);

export interface KeadaanMapel {
  /** ruang prioritas berurutan */
  prio: string[];
  tidak: string[];
  /** ruang Cadangan: dipakai mapel ini hanya bila ruang pilihan utamanya penuh */
  cadangan: string[];
  /** ruang lain tidak boleh (hanya ruang prioritas) */
  hanya: boolean;
  /** aturan "tanpa ruang prioritas" (melepas prioritas dari induk) */
  lepas: boolean;
  ada: boolean;
}

export function keadaanMapel(daftar: AturanAkses[] | undefined, mapelId: string, l: Lingkup): KeadaanMapel {
  const cocok = (daftar ?? []).filter((a) => cocokLingkup(a, mapelId, l));
  const pr = cocok.find((a) => a.status === 'boleh' || a.status === 'utama');
  const tk = cocok.find((a) => a.status === 'tidak');
  const cd = cocok.find((a) => a.status === 'cadangan');
  return { prio: [...(pr?.ruangIds ?? [])], tidak: [...(tk?.ruangIds ?? [])], cadangan: [...(cd?.ruangIds ?? [])], hanya: pr?.lainnya === 'tidak', lepas: !!pr && !pr.ruangIds.length, ada: !!(pr || tk || cd) };
}

/** Urutan aturan mapel dalam satu lapisan seperti di mesin: yang umum dulu, kelas dan guru menimpa. */
export const urutMapel = (daftar: AturanAkses[] | undefined): AturanAkses[] =>
  (daftar ?? []).map((a, i) => ({ a, i })).filter((x) => aturanMapel(x.a))
    .sort((x, y) => kekhususan(x.a.subjek) + (x.a.subjek.guruIds?.length ? 1 : 0) - (kekhususan(y.a.subjek) + (y.a.subjek.guruIds?.length ? 1 : 0)) || x.i - y.i)
    .map((x) => x.a);

/**
 * Hasil akhir untuk satu mapel di satu kelas (dan guru tertentu bila disebut) menurut semua lapisan, dengan aturan yang sama seperti
 * mesin (prioritas: lapisan terdalam menimpa; larangan: ruang demi ruang).
 */
export function mapelPadaKelas(p: Dasar, lapis: (AturanAkses[] | undefined)[], mapelId: string, rombelId: string, guruId?: string): KeadaanMapel {
  const kelas = p.master.rombel.find((r) => r.id === rombelId);
  const hasil: KeadaanMapel = { prio: [], tidak: [], cadangan: [], hanya: false, lepas: false, ada: false };
  if (!kelas) return hasil;
  const semuaRuang = p.master.ruang.filter(ruangDijadwalkan).map((u) => u.id);
  const larang = new Map<string, 'boleh' | 'tidak' | 'cadangan'>();
  for (const daftar of lapis) {
    for (const a of urutMapel(daftar)) {
      if (!a.subjek.mapelIds?.includes(mapelId) || !subjekCocok(a.subjek, kelas)) continue;
      if (a.subjek.guruIds?.length && !(guruId && a.subjek.guruIds.includes(guruId))) continue;
      hasil.ada = true;
      if (a.status === 'boleh' || a.status === 'utama') {
        hasil.prio = [...a.ruangIds];
        hasil.hanya = a.lainnya === 'tidak' && a.ruangIds.length > 0;
        hasil.lepas = !a.ruangIds.length;
      }
      for (const u of a.ruangIds) larang.set(u, a.status === 'tidak' ? 'tidak' : a.status === 'cadangan' ? 'cadangan' : 'boleh');
      if (a.status !== 'tidak' && a.lainnya === 'tidak') for (const u of semuaRuang) if (!a.ruangIds.includes(u)) larang.set(u, 'tidak');
    }
  }
  hasil.tidak = [...larang].filter(([, st]) => st === 'tidak').map(([u]) => u);
  hasil.cadangan = [...larang].filter(([, st]) => st === 'cadangan').map(([u]) => u);
  hasil.prio = hasil.prio.filter((u) => larang.get(u) !== 'cadangan' && larang.get(u) !== 'tidak');
  return hasil;
}

/** Menulis ulang dua aturan (prioritas dan larangan) milik satu mapel pada satu lingkup; id dan catatan lama dipertahankan. */
export function tulisMapel(daftar: AturanAkses[] | undefined, mapelId: string, l: Lingkup, n: Partial<Pick<KeadaanMapel, 'prio' | 'tidak' | 'cadangan' | 'hanya' | 'lepas'>>): AturanAkses[] {
  const semua = daftar ?? [];
  const cur = keadaanMapel(semua, mapelId, l);
  const prio = n.prio ?? cur.prio;
  const tidak = n.tidak ?? cur.tidak;
  const cadangan = n.cadangan ?? cur.cadangan;
  const hanya = n.hanya ?? cur.hanya;
  const lepas = n.lepas ?? cur.lepas;
  const subjek: SubjekAkses = { mapelIds: [mapelId], ...subjekLingkup(l), ...(l.guruId ? { guruIds: [l.guruId] } : {}) };
  const iP = semua.findIndex((a) => cocokLingkup(a, mapelId, l) && (a.status === 'boleh' || a.status === 'utama'));
  const iC = semua.findIndex((a) => cocokLingkup(a, mapelId, l) && a.status === 'cadangan');
  const lamaC = semua[iC];
  const iT = semua.findIndex((a) => cocokLingkup(a, mapelId, l) && a.status === 'tidak');
  const lamaP = semua[iP];
  const lamaT = semua[iT];
  const baruP: AturanAkses | undefined = prio.length || lepas
    ? { id: lamaP?.id ?? idAkses(), subjek, ruangIds: [...prio], status: 'boleh', ...(hanya && prio.length ? { lainnya: 'tidak' as const } : {}), ...(lamaP?.catatan ? { catatan: lamaP.catatan } : {}) }
    : undefined;
  const baruT: AturanAkses | undefined = tidak.length
    ? { id: lamaT?.id ?? idAkses(), subjek, ruangIds: [...tidak], status: 'tidak', ...(lamaT?.catatan ? { catatan: lamaT.catatan } : {}) }
    : undefined;
  const baruC: AturanAkses | undefined = cadangan.length
    ? { id: lamaC?.id ?? idAkses(), subjek, ruangIds: [...cadangan], status: 'cadangan', ...(lamaC?.catatan ? { catatan: lamaC.catatan } : {}) }
    : undefined;
  const hasil: AturanAkses[] = [];
  semua.forEach((a, i) => {
    if (i === iP) { if (baruP) hasil.push(baruP); }
    else if (i === iT) { if (baruT) hasil.push(baruT); }
    else if (i === iC) { /* Cadangan ditulis ulang sesudah prioritas (lihat di bawah) */ }
    else hasil.push(a);
  });
  // pada lingkup satu kelas, aturan baru harus di akhir lapisan agar menimpa aturan kelompok (beberapa kelas) yang lebih dulu
  if (iP < 0 && baruP) hasil.push(baruP);
  if (iT < 0 && baruT) hasil.push(baruT);
  // Cadangan selalu sesudah aturan prioritas mapel ini, agar tidak tertutup "hanya ruang prioritas" (ruang lain tidak boleh)
  if (baruC) {
    const j = baruP ? hasil.indexOf(baruP) : -1;
    if (j >= 0) hasil.splice(j + 1, 0, baruC);
    else if (iC >= 0) hasil.splice(Math.min(iC, hasil.length), 0, baruC);
    else hasil.push(baruC);
  }
  return hasil;
}

export type AksiMapel = 'prioritas' | 'tidak' | 'cadangan' | 'hapus';
export interface UbahanMapel {
  mapelId: string;
  ruangId: string;
  aksi: AksiMapel;
}

/** Menerapkan beberapa perubahan sel Mapel × Ruang (berurutan: urutan prioritas mengikuti urutan perubahan). */
export function ubahSelMapel(daftar: AturanAkses[] | undefined, l: Lingkup, ubahan: UbahanMapel[]): AturanAkses[] {
  let d = daftar ?? [];
  for (const u of ubahan) {
    const c = keadaanMapel(d, u.mapelId, l);
    const tanpa = (xs: string[]) => xs.filter((x) => x !== u.ruangId);
    if (u.aksi === 'prioritas') d = tulisMapel(d, u.mapelId, l, { prio: c.prio.includes(u.ruangId) ? c.prio : [...c.prio, u.ruangId], tidak: tanpa(c.tidak), cadangan: tanpa(c.cadangan), lepas: false });
    else if (u.aksi === 'tidak') d = tulisMapel(d, u.mapelId, l, { tidak: c.tidak.includes(u.ruangId) ? c.tidak : [...c.tidak, u.ruangId], prio: tanpa(c.prio), cadangan: tanpa(c.cadangan) });
    else if (u.aksi === 'cadangan') d = tulisMapel(d, u.mapelId, l, { cadangan: c.cadangan.includes(u.ruangId) ? c.cadangan : [...c.cadangan, u.ruangId], prio: tanpa(c.prio), tidak: tanpa(c.tidak) });
    else d = tulisMapel(d, u.mapelId, l, { prio: tanpa(c.prio), tidak: tanpa(c.tidak), cadangan: tanpa(c.cadangan) });
  }
  return d;
}

/** Menggeser satu ruang dalam urutan prioritas (-1 naik, +1 turun). */
export function geserPrioritas(daftar: AturanAkses[] | undefined, mapelId: string, l: Lingkup, ruangId: string, arah: -1 | 1): AturanAkses[] {
  const prio = keadaanMapel(daftar, mapelId, l).prio;
  const i = prio.indexOf(ruangId);
  const j = i + arah;
  if (i < 0 || j < 0 || j >= prio.length) return daftar ?? [];
  [prio[i], prio[j]] = [prio[j]!, prio[i]!];
  return tulisMapel(daftar, mapelId, l, { prio });
}

/** Hapus semua pengaturan baris ini di lapisan ini (ikut induk). */
export const kosongkanMapel = (daftar: AturanAkses[] | undefined, mapelId: string, l: Lingkup): AturanAkses[] =>
  tulisMapel(daftar, mapelId, l, { prio: [], tidak: [], cadangan: [], hanya: false, lepas: false });

// ------------------------------------------------------------------ rapikan aturan kelompok

/**
 * Aturan yang tidak bisa disunting sebagai satu sel: aturan mapel atau guru yang menyebut beberapa mapel, beberapa kelas tertentu,
 * atau beberapa guru sekaligus; aturan kelas (tanpa mapel/guru) yang menyebut beberapa angkatan atau beberapa jurusan. Aturan mapel
 * dan guru untuk beberapa angkatan/jurusan BUKAN kelompok: lingkup matriks bisa memilih beberapa angkatan/jurusan sekaligus.
 */
export const aturanKelompok = (a: AturanAkses): boolean => {
  if (aturanMapel(a) || aturanGuru(a)) return (a.subjek.mapelIds?.length ?? 0) > 1 || (a.subjek.rombelIds?.length ?? 0) > 1 || (a.subjek.guruIds?.length ?? 0) > 1;
  return !a.subjek.rombelIds?.length && ((a.subjek.tingkat?.length ?? 0) > 1 || (a.subjek.jurusan?.length ?? 0) > 1);
};

/** Aturan tanpa isi (bukan aturan mapel; tanpa ruang dan tanpa "ruang lainnya"): tidak berpengaruh apa pun. */
export const aturanHampa = (a: AturanAkses): boolean => !aturanMapel(a) && !a.ruangIds.length && !a.lainnya;

/**
 * Memecah aturan kelompok menjadi aturan satu sel di tempat yang sama dan urutan yang sama. Hasil akhirnya persis sama (urutan dan
 * kekhususan terjaga: kelas per kelas tetap kelas, angkatan per angkatan tetap angkatan); gunanya supaya tiap aturan tampil dan bisa
 * disunting di matriks. Aturan mapel/guru tetap memakai beberapa angkatan/jurusan sekaligus (bisa dipilih di lingkup matriks).
 */
export function pecahAturanKelompok(daftar: AturanAkses[] | undefined): { daftar: AturanAkses[]; dipecah: number; jadi: number } {
  let dipecah = 0;
  let jadi = 0;
  const hasil: AturanAkses[] = [];
  for (const a of daftar ?? []) {
    if (!aturanKelompok(a)) {
      hasil.push(a);
      continue;
    }
    const mg = aturanMapel(a) || aturanGuru(a);
    const mapel: (string | undefined)[] = a.subjek.mapelIds?.length ? a.subjek.mapelIds : [undefined];
    const kelas: (string | undefined)[] = a.subjek.rombelIds?.length ? a.subjek.rombelIds : [undefined];
    const guru: (string | undefined)[] = a.subjek.guruIds?.length ? a.subjek.guruIds : [undefined];
    // aturan mapel/guru: angkatan dan jurusan tetap berupa daftar; aturan kelas: dipecah per angkatan dan per jurusan
    const tingkat: (string[] | undefined)[] = !a.subjek.tingkat?.length ? [undefined] : mg ? [a.subjek.tingkat] : a.subjek.tingkat.map((t) => [t]);
    const jurusan: (string[] | undefined)[] = !a.subjek.jurusan?.length ? [undefined] : mg ? [a.subjek.jurusan] : a.subjek.jurusan.map((j) => [j]);
    dipecah++;
    // aturan mapel dengan beberapa guru berarti "salah satu dari guru itu": dipecah per guru juga
    for (const m of mapel) for (const k of kelas) for (const g of guru) for (const t of tingkat) for (const j of jurusan) {
      const subjek: SubjekAkses = { ...(t ? { tingkat: [...t] } : {}), ...(j ? { jurusan: [...j] } : {}), ...(m ? { mapelIds: [m] } : {}), ...(k ? { rombelIds: [k] } : {}), ...(g ? { guruIds: [g] } : {}) };
      hasil.push({ ...a, id: idAkses(), subjek, ruangIds: [...a.ruangIds] });
      jadi++;
    }
  }
  return { daftar: hasil, dipecah, jadi };
}

/** Merapikan satu lapisan: aturan kelompok dipecah per sel (hasil sama) dan aturan hampa dibuang. */
export function rapikanAkses(daftar: AturanAkses[] | undefined): { daftar: AturanAkses[]; dipecah: number; dibuang: number } {
  const isi = daftar ?? [];
  const tanpaHampa = isi.filter((a) => !aturanHampa(a));
  const h = pecahAturanKelompok(tanpaHampa);
  return { daftar: h.daftar, dipecah: h.dipecah, dibuang: isi.length - tanpaHampa.length };
}

/**
 * Merapikan semua lapisan proyek (Master, semester, kegiatan) saat dimuat: tidak ada aturan yang hanya bisa dilihat di Pemeriksaan
 * karena bentuknya kelompok. Mengembalikan jumlah aturan yang dipecah dan dibuang.
 */
export function rapikanAksesProyek(p: Pick<Proyek, 'akses' | 'semesters' | 'kalender'>): { dipecah: number; dibuang: number } {
  let dipecah = 0;
  let dibuang = 0;
  for (const w of [p as { akses?: AturanAkses[] }, ...(p.semesters ?? []), ...(p.kalender ?? [])]) {
    if (!w.akses?.length) continue;
    const h = rapikanAkses(w.akses);
    if (!h.dipecah && !h.dibuang) continue;
    dipecah += h.dipecah;
    dibuang += h.dibuang;
    if (h.daftar.length) w.akses = h.daftar;
    else delete w.akses;
  }
  return { dipecah, dibuang };
}

/** Aturan yang tidak punya tempat di matriks mana pun (kelas berlingkup angkatan/jurusan atau "ruang lainnya", dan aturan kelompok). */
export function aturanSisa(a: AturanAkses): boolean {
  if (aturanKelompok(a)) return true;
  if (aturanMapel(a)) return !(a.subjek.mapelIds?.length === 1 && (a.subjek.guruIds?.length ?? 0) <= 1 && (a.subjek.rombelIds?.length ?? 0) <= 1 && (!a.subjek.rombelIds?.length || (!a.subjek.tingkat?.length && !a.subjek.jurusan?.length)));
  if (aturanGuru(a)) return !(a.status === 'boleh' || a.status === 'tidak' || a.status === 'cadangan') || !!a.catatan || (a.subjek.rombelIds?.length ?? 0) > 1 || (a.subjek.rombelIds?.length === 1 && (!!a.subjek.tingkat?.length || !!a.subjek.jurusan?.length)) || (!!a.lainnya && (a.lainnya !== 'tidak' || a.status !== 'boleh'));
  // aturan kelas: sel peta = kelas tertentu, atau baris kelompok (semua kelas / satu angkatan / satu jurusan / keduanya), tanpa "lainnya"
  if (a.lainnya) return true;
  if (a.subjek.rombelIds?.length) return !!(a.subjek.tingkat?.length || a.subjek.jurusan?.length);
  return (a.subjek.tingkat?.length ?? 0) > 1 || (a.subjek.jurusan?.length ?? 0) > 1;
}
