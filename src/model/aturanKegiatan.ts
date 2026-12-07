import type { Aturan, JurusanRuang, Kegiatan, KunciRuang, Proyek, Semester } from './tipe';
import { hitungSkema, keMenit } from './skema';
import { adaAkses, denganPrioritas, kompilasiAkses } from './akses';

/**
 * Aturan kegiatan yang berlaku pada satu pekan, sudah dipecah per hari kerja (0 = Senin). Dipakai bersama oleh validator,
 * penempatan (seret jadwal), dan penyusun otomatis, supaya ketiganya memegang aturan yang sama.
 */
export interface AturanPekan {
  /** Ruang terkunci pada hari tertentu: tidak boleh dipakai pelajaran pada JP yang terkunci (`jam` kosong = sepanjang hari). */
  kunci: { hari: number; ruangId: string; kegiatan: string; jam?: number[] }[];
  /** Guru yang sedang mengawas: JP (nomor KBM) yang beririsan dengan waktu tugas. */
  pengawas: { guruId: string; hari: number; jam: number[]; kegiatan: string; waktu: string }[];
  /** Rombel yang belajar tanpa ruang pada hari tertentu (mis. PJJ). */
  tanpaRuang: { hari: number; rombelId: string; kegiatan: string }[];
}

type PeriodeAturan = Pick<Kegiatan, 'aturan' | 'aturanDiabaikan' | 'akses'> & { jurusanRuang?: JurusanRuang };
type DasarAturan = Pick<Proyek, 'aturan'> & Partial<Pick<Proyek, 'master' | 'akses' | 'beban'>>;

/** Penyesuaian jurusan × ruang yang berlaku: lapisan semester ditimpa lapisan kegiatan, ruang demi ruang. */
export function jurusanRuangEfektif(sem?: Pick<Semester, 'jurusanRuang'>, g?: Pick<Kegiatan, 'jurusanRuang'>): JurusanRuang {
  const h: JurusanRuang = {};
  for (const lapis of [sem?.jurusanRuang, g?.jurusanRuang]) for (const [j, m] of Object.entries(lapis ?? {})) h[j] = { ...(h[j] ?? {}), ...m };
  return h;
}

/**
 * Aturan guru/ruang yang berlaku: aturan global (kecuali yang diabaikan kegiatan itu) ditambah aturan khusus kegiatan, lalu
 * penyesuaian jurusan × ruang semester dan kegiatan (tab Ruang) diterapkan pada aturan "ruang terlarang" per jurusan.
 * Tanpa kegiatan dan semester = aturan global.
 */
export function aturanEfektif(p: DasarAturan, g?: PeriodeAturan, sem?: Pick<Semester, 'jurusanRuang' | 'akses'>): Aturan[] {
  const ov = jurusanRuangEfektif(sem, g);
  const adaOv = Object.values(ov).some((m) => Object.keys(m).length);
  const akses = p.master && adaAkses({ akses: p.akses }, sem, g) ? kompilasiAkses({ master: p.master, akses: p.akses, beban: p.beban }, sem, g) : undefined;
  if (!adaOv && !akses && (!g || (!g.aturan?.length && !g.aturanDiabaikan?.length))) return p.aturan;
  const abaikan = new Set(g?.aturanDiabaikan ?? []);
  let hasil: Aturan[] = [...p.aturan.filter((a) => !abaikan.has(a.id)), ...(g?.aturan ?? [])];
  if (adaOv) {
    hasil = hasil.map((a) => {
      if (a.jenis !== 'ruangTerlarang' || !a.jurusan || !ov[a.jurusan]) return a;
      const m = ov[a.jurusan] as Record<string, 'boleh' | 'tidak'>;
      return { ...a, ruangIds: a.ruangIds.filter((r) => m[r] !== 'boleh') };
    });
    for (const [j, m] of Object.entries(ov)) {
      const tidak = Object.entries(m).filter(([, v]) => v === 'tidak').map(([r]) => r);
      if (tidak.length) hasil.push({ id: `ovr:${j}`, jenis: 'ruangTerlarang', jurusan: j, ruangIds: tidak, catatan: 'penyesuaian tab Ruang' });
    }
  }
  if (akses) hasil.push(...akses.aturan);
  return hasil;
}

/** Proyek yang aturannya sudah disesuaikan dengan periode (kegiatan dan/atau semester); objek yang sama bila tidak ada penyesuaian. Hanya untuk dibaca mesin. */
export function denganAturan<T extends DasarAturan>(p: T, g?: PeriodeAturan, sem?: Pick<Semester, 'jurusanRuang' | 'akses'>): T {
  const a = aturanEfektif(p, g, sem);
  const ak = p.master && adaAkses({ akses: p.akses }, sem, g) ? kompilasiAkses({ master: p.master, akses: p.akses, beban: p.beban }, sem, g) : undefined;
  const izin = ak?.izin ?? [];
  const larang = ak?.larangGuru ?? [];
  const prio = ak?.prioritas ?? {};
  const adaPrio = Object.keys(prio).length > 0;
  if (a === p.aturan && !izin.length && !larang.length && !adaPrio) return p;
  return { ...p, aturan: a, ...(adaPrio ? { beban: denganPrioritas(p.beban ?? [], prio) } : {}), ...(izin.length ? { izinRuang: izin } : {}), ...(larang.length ? { larangGuru: larang } : {}) };
}

/**
 * Jendela ruang tidak dipakai yang berlaku. Induk: pengaturan semester. Kegiatan: ruang yang punya entri sendiri (atau dibuka lewat
 * `ruangBuka`) memakai pengaturan kegiatan saja; ruang lain mengikuti induk.
 */
export function kunciEfektif(sem?: Pick<Semester, 'ruangKunci'>, g?: Pick<Kegiatan, 'ruangKunci' | 'ruangBuka'>): KunciRuang[] {
  const induk = sem?.ruangKunci ?? [];
  if (!g) return induk;
  const timpa = new Set([...(g.ruangBuka ?? []), ...(g.ruangKunci ?? []).flatMap((k) => k.ruangIds)]);
  const turun = induk.map((k) => ({ ...k, ruangIds: k.ruangIds.filter((r) => !timpa.has(r)) })).filter((k) => k.ruangIds.length);
  return [...turun, ...(g.ruangKunci ?? [])];
}

/** Mencari aturan menurut id di aturan global maupun aturan khusus kegiatan. */
export function cariAturan(p: Pick<Proyek, 'aturan' | 'kalender'>, id: string): { aturan: Aturan; kegiatan?: Kegiatan } | undefined {
  const a = p.aturan.find((x) => x.id === id);
  if (a) return { aturan: a };
  for (const g of p.kalender) {
    const b = g.aturan?.find((x) => x.id === id);
    if (b) return { aturan: b, kegiatan: g };
  }
  return undefined;
}

export const ATURAN_KOSONG: AturanPekan = { kunci: [], pengawas: [], tanpaRuang: [] };

/** Nomor KBM (1..) pada skema yang waktunya beririsan dengan rentang jam dinding [mulai, selesai). */
export function jpBeririsan(skema: Pick<Proyek['skema'][number], 'jamMulai' | 'baris'> | undefined, mulai: string, selesai: string): number[] {
  if (!skema) return [];
  const m = keMenit(mulai);
  const s = keMenit(selesai);
  const hasil: number[] = [];
  for (const b of hitungSkema(skema as Proyek['skema'][number])) {
    if (b.nomorKbm === null || b.nomorKbm < 1) continue;
    if (Math.max(m, keMenit(b.mulai)) < Math.min(s, keMenit(b.selesai))) hasil.push(b.nomorKbm);
  }
  return hasil;
}

/**
 * Mengumpulkan aturan kegiatan untuk satu pekan. `kegiatanHari[i]` = kegiatan yang berlaku pada hari ke-i (atau tidak ada),
 * `tanggalHari[i]` = tanggalnya, `skemaPerHari[i]` = id skema hari itu (untuk mengubah waktu mengawas menjadi nomor JP).
 */
export function aturanPekan(p: Pick<Proyek, 'skema'>, kegiatanHari: (Kegiatan | undefined)[], tanggalHari: string[], skemaPerHari: (string | null)[], semesterHari: (Semester | undefined)[] = []): AturanPekan {
  const hasil: AturanPekan = { kunci: [], pengawas: [], tanpaRuang: [] };
  kegiatanHari.forEach((g, i) => {
    const skema = skemaPerHari[i] ? p.skema.find((x) => x.id === skemaPerHari[i]) : undefined;
    for (const kr of kunciEfektif(semesterHari[i], g)) {
      if (kr.hari?.length && !kr.hari.includes(i)) continue;
      const jam = kr.mulai && kr.selesai ? jpBeririsan(skema, kr.mulai, kr.selesai) : undefined;
      if (jam && jam.length === 0) continue; // jendela waktu tidak beririsan dengan JP mana pun hari itu
      for (const ruangId of kr.ruangIds) hasil.kunci.push({ hari: i, ruangId, kegiatan: g?.nama ?? semesterHari[i]?.nama ?? 'Jadwal induk', ...(jam ? { jam } : {}) });
    }
    if (!g) return;
    for (const rombelId of g.rombelTanpaRuang ?? []) hasil.tanpaRuang.push({ hari: i, rombelId, kegiatan: g.nama });
    for (const t of g.pengawas ?? []) {
      if (t.tanggal !== tanggalHari[i]) continue;
      const jam = jpBeririsan(skema, t.mulai, t.selesai);
      if (jam.length) hasil.pengawas.push({ guruId: t.guruId, hari: i, jam, kegiatan: g.nama, waktu: `${t.mulai}–${t.selesai}` });
    }
  });
  return hasil;
}

/** Ruang yang terkunci pada hari tertentu; dengan `jam`, hanya yang terkunci pada JP itu. Tanpa `jam` = terkunci pada JP mana pun hari itu. */
export function ruangTerkunciPada(a: AturanPekan | undefined, hari: number, jam?: number): Set<string> {
  const r = new Set<string>();
  for (const k of a?.kunci ?? []) if (k.hari === hari && (jam === undefined || !k.jam || k.jam.includes(jam))) r.add(k.ruangId);
  return r;
}

/** Kegiatan yang mengunci ruang pada hari dan JP itu (untuk pesan). */
export function pengunciRuang(a: AturanPekan | undefined, hari: number, jam: number, ruangId: string): string | undefined {
  return a?.kunci.find((k) => k.hari === hari && k.ruangId === ruangId && (!k.jam || k.jam.includes(jam)))?.kegiatan;
}

/** true = rombel belajar tanpa ruang pada hari itu. */
export function tanpaRuangPada(a: AturanPekan | undefined, hari: number, rombelId: string): boolean {
  return !!a?.tanpaRuang.some((x) => x.hari === hari && x.rombelId === rombelId);
}

/** Kelas yang dituju aturan ruang terlarang (bentuk lama satu `rombelId` dan bentuk baru `rombelIds`); kosong bila aturan per jurusan atau belum ada kelas dipilih. */
export function rombelAturan(a: { rombelId?: string; rombelIds?: string[] }): string[] {
  return [...new Set([...(a.rombelId ? [a.rombelId] : []), ...(a.rombelIds ?? [])])];
}

/** Aturan ruang terlarang ini ditujukan ke kelas (bukan jurusan). */
export const aturanPerKelas = (a: { rombelId?: string; rombelIds?: string[] }): boolean => a.rombelId !== undefined || a.rombelIds !== undefined;
