import type { Beban, Proyek, Slot } from '../model/tipe';
import { adalahPelanggaran, periksa, ruangDilarang } from './validator';
import { ruangTerkunciPada, type AturanPekan } from '../model/aturanKegiatan';
import { ruangDijadwalkan } from '../model/ruang';

/** Urutan jenis ruang bila mapel tidak punya pengaturan sendiri (lapangan hanya bila disebut). */
export const JENIS_RUANG_BAWAAN: ('teori' | 'praktik' | 'lab' | 'lapangan')[] = ['teori', 'praktik', 'lab'];

export interface HasilRuang {
  ruangId: string;
  alasan?: string;
}

/**
 * Memilih ruang untuk beban pada hari+jam tertentu.
 * - `pilihan` (ruang yang diminta) dipakai bila bebas dan tidak terlarang.
 * - Selain itu mengikuti `ruangPrioritas` secara berurutan; bila daftar prioritas kosong, semua ruang
 *   yang tidak terlarang dicoba berurutan sesuai master.
 * - Bila daftar prioritas ada tetapi semuanya terpakai, hasilnya kosong dengan alasan (ruang kurang).
 */
export function tentukanRuang(p: Proyek, slotsLain: Slot[], beban: Beban, hari: number, jam: number, pilihan?: string, aturan?: AturanPekan): HasilRuang {
  if (p.master.ruang.length === 0) return { ruangId: '' };
  const terpakai = new Set<string>();
  for (const s of slotsLain) if (s.hari === hari && s.jam === jam) terpakai.add(s.ruangId);
  const dilarang = ruangDilarang(p, beban);
  for (const id of ruangTerkunciPada(aturan, hari, jam)) dilarang.add(id);
  const bersama = new Set(p.master.ruang.filter((r) => r.bersama).map((r) => r.id));
  const ada = new Set(p.master.ruang.map((r) => r.id));
  const bebas = (id: string) => ada.has(id) && !dilarang.has(id) && (!terpakai.has(id) || bersama.has(id));

  if (pilihan && bebas(pilihan)) return { ruangId: pilihan };
  const aktif = p.master.ruang.filter(ruangDijadwalkan);
  const urut = p.master.mapel.find((m) => m.id === beban.mapelId)?.jenisRuang;
  const daftar = beban.ruangPrioritas.length
    ? beban.ruangPrioritas
    : (urut?.length ? urut : JENIS_RUANG_BAWAAN).flatMap((j) => aktif.filter((r) => r.jenis === j).map((r) => r.id));
  for (const id of daftar) if (bebas(id)) return { ruangId: id };
  return { ruangId: '', alasan: beban.ruangPrioritas.length ? 'Semua ruang prioritas sedang terpakai' : 'Tidak ada ruang kosong yang diperbolehkan' };
}

/**
 * Pratinjau perubahan: menaruh `ubahan` (slot baru atau yang berpindah, dikenali dari id) lalu mengembalikan
 * pelanggaran wajib yang melibatkan slot-slot itu. Kosong = penempatan aman.
 */
export function cekPenempatan(p: Proyek, slots: Slot[], ubahan: Slot[], aturan?: AturanPekan): string[] {
  const ids = new Set(ubahan.map((s) => s.id));
  const hipotesis = slots.filter((s) => !ids.has(s.id)).concat(ubahan);
  const pesan = new Set<string>();
  for (const m of periksa(p, hipotesis, aturan ? { aturan } : {})) {
    if (adalahPelanggaran(m) && m.slotIds.some((id) => ids.has(id))) pesan.add(m.pesan);
  }
  return [...pesan];
}

export interface RencanaPindah {
  ok: boolean;
  alasan: string[];
  /** slot hasil (baru atau pindah; pada tukar berisi dua slot) */
  ubahan: Slot[];
  tukar: boolean;
  /** bila `ok` salah hanya karena bentrok/pelanggaran aturan: slot yang tetap bisa ditempel secara paksa (tempel paksa) */
  ubahanPaksa?: Slot[];
}

let cacah = 0;
export function idSlotBaru(): string {
  cacah += 1;
  return `s${Date.now().toString(36)}${cacah.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/**
 * Rencana menaruh beban baru (`dari.bebanId`) atau memindah slot (`dari.slotId`) ke hari+jam tujuan.
 * Bila memindah slot ke sel yang hanya berisi satu slot lain dan perpindahan biasa gagal, dicoba tukar posisi.
 */
/** Memindah satu blok (beberapa JP berurutan) agar jam pertamanya jatuh di `jamAwal` pada `hari`; semua JP ikut dan harus muat. */
export function rencanaPindahBlok(p: Proyek, slots: Slot[], blok: Slot[], hari: number, jamAwal: number, aturan?: AturanPekan): RencanaPindah {
  const beban = p.beban.find((b) => b.id === blok[0]?.bebanId);
  if (!beban || blok.length === 0) return { ok: false, alasan: ['Beban tidak ditemukan.'], ubahan: [], tukar: false };
  const urut = [...blok].sort((a, b) => a.jam - b.jam);
  if (urut.every((s, i) => s.hari === hari && s.jam === jamAwal + i)) return { ok: false, alasan: ['Sudah berada di sel ini.'], ubahan: [], tukar: false };
  const ids = new Set(urut.map((s) => s.id));
  let kini = slots.filter((s) => !ids.has(s.id));
  const baru: Slot[] = [];
  const alasan: string[] = [];
  const paksaRuang: number[] = [];
  urut.forEach((s, i) => {
    const r = tentukanRuang(p, kini, beban, hari, jamAwal + i, s.ruangId, aturan);
    if (r.alasan) alasan.push(`Jam ${jamAwal + i}: ${r.alasan}`);
    const b: Slot = { ...s, hari, jam: jamAwal + i, ruangId: r.ruangId };
    if (!r.ruangId && s.ruangId) paksaRuang.push(i);
    baru.push(b);
    kini = [...kini, b];
  });
  alasan.push(...cekPenempatan(p, slots, baru, aturan));
  const unik = [...new Set(alasan)];
  // untuk tempel paksa: ruang yang semula dibawa dipertahankan walau tidak ada ruang bebas
  const paksa = baru.map((b, i) => (paksaRuang.includes(i) ? { ...b, ruangId: urut[i]?.ruangId ?? '' } : b));
  return unik.length ? { ok: false, alasan: unik, ubahan: [], tukar: false, ubahanPaksa: paksa } : { ok: true, alasan: [], ubahan: baru, tukar: false };
}

/**
 * Rencana menaruh blok dari kantong (`jp` JP berurutan milik `bebanId`) di `hari`+`jamAwal`.
 * Slot dibuat baru; `ruangId` kantong dipakai sebagai pilihan awal.
 */
export function rencanaDariKantong(p: Proyek, slots: Slot[], item: { bebanId: string; jp: number; ruangId?: string }, hari: number, jamAwal: number, aturan?: AturanPekan): RencanaPindah {
  const virtual: Slot[] = Array.from({ length: item.jp }, (_, i) => ({ id: idSlotBaru(), bebanId: item.bebanId, hari: -1, jam: i + 1, ruangId: item.ruangId ?? '' }));
  return rencanaPindahBlok(p, slots, virtual, hari, jamAwal, aturan);
}

export function rencanaPindah(p: Proyek, slots: Slot[], dari: { bebanId?: string; slotId?: string; slotIds?: string[] }, hari: number, jam: number, aturan?: AturanPekan): RencanaPindah {
  if (dari.slotIds && dari.slotIds.length > 1) {
    const blok = dari.slotIds.map((id) => slots.find((s) => s.id === id)).filter((s): s is Slot => !!s);
    if (blok.length > 1) return rencanaPindahBlok(p, slots, blok, hari, jam, aturan);
  }
  const bebanById = new Map(p.beban.map((b) => [b.id, b]));
  const asal = dari.slotId ? slots.find((s) => s.id === dari.slotId) : undefined;
  const beban = bebanById.get(asal ? asal.bebanId : (dari.bebanId ?? ''));
  if (!beban) return { ok: false, alasan: ['Beban tidak ditemukan.'], ubahan: [], tukar: false };
  if (beban.nonTatapMuka) return { ok: false, alasan: ['Beban non-tatap-muka tidak menempati slot.'], ubahan: [], tukar: false };
  if (asal && asal.hari === hari && asal.jam === jam) return { ok: false, alasan: ['Sudah berada di sel ini.'], ubahan: [], tukar: false };

  const lain = slots.filter((s) => s.id !== asal?.id);
  const ruang = tentukanRuang(p, lain, beban, hari, jam, asal?.ruangId, aturan);
  const baru: Slot = { id: asal?.id ?? idSlotBaru(), bebanId: beban.id, hari, jam, ruangId: ruang.ruangId };
  const alasan = cekPenempatan(p, slots, [baru], aturan);
  if (ruang.alasan) alasan.unshift(ruang.alasan);
  if (alasan.length === 0) return { ok: true, alasan: [], ubahan: [baru], tukar: false };
  const paksa: Slot = { ...baru, ruangId: baru.ruangId || asal?.ruangId || '' };

  if (asal) {
    const dihuni = slots.filter((s) => s.hari === hari && s.jam === jam && s.id !== asal.id);
    const t = dihuni.length === 1 ? dihuni[0] : undefined;
    const bT = t ? bebanById.get(t.bebanId) : undefined;
    if (t && bT && bT.rombelId === beban.rombelId && !bT.paralel) {
      const sisa = slots.filter((s) => s.id !== asal.id && s.id !== t.id);
      const rA = tentukanRuang(p, sisa, beban, hari, jam, asal.ruangId, aturan);
      const a2: Slot = { ...asal, hari, jam, ruangId: rA.ruangId };
      const rT = tentukanRuang(p, [...sisa, a2], bT, asal.hari, asal.jam, t.ruangId, aturan);
      const t2: Slot = { ...t, hari: asal.hari, jam: asal.jam, ruangId: rT.ruangId };
      const alasanTukar = cekPenempatan(p, slots, [a2, t2], aturan);
      if (rA.alasan) alasanTukar.unshift(rA.alasan);
      if (rT.alasan) alasanTukar.unshift(rT.alasan);
      if (alasanTukar.length === 0) return { ok: true, alasan: [], ubahan: [a2, t2], tukar: true };
    }
  }
  return { ok: false, alasan, ubahan: [], tukar: false, ubahanPaksa: [paksa] };
}

/** Menerapkan hasil rencana ke daftar slot (menimpa slot berid sama, menambah yang baru). */
export function terapkanRencana(slots: Slot[], r: RencanaPindah): Slot[] {
  const ganti = new Map(r.ubahan.map((s) => [s.id, s]));
  const hasil = slots.map((s) => ganti.get(s.id) ?? s);
  for (const s of r.ubahan) if (!slots.some((x) => x.id === s.id)) hasil.push(s);
  return hasil;
}
