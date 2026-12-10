import type { Beban, Kegiatan, Proyek, Semester, Slot } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { berlakuPada, hariPekan, jumlahHariKerja } from '../model/kalender';
import { alihkanPerubahan, fokusSemester, type Fokus } from '../model/simpul';
import { denganAturan } from '../model/aturanKegiatan';
import { blokSlot } from '../model/blokSlot';
import { cekPenempatan, rencanaPindah, terapkanRencana } from '../mesin/penempatan';
import { hitungTurunan } from '../ui/turunan';
import type { Turunan } from '../ui/konteks';

/**
 * Instruksi tingkat slot: AI menunjuk pertemuan (kelas + mapel + hari + jam) atau ruang yang ada pada jadwal SEKARANG dan
 * meminta perpindahan tertentu, tanpa menyusun ulang apa pun. Penerapannya memakai fungsi yang sama dengan grid
 * (`rencanaPindah`, `cekPenempatan`, `alihkanPerubahan`), jadi aturan, salin-saat-ubah kegiatan, dan pemeriksaan bentrok identik.
 */
export type OpSlot =
  /** Memindahkan ruang pertemuan yang cocok ke ruang `ke`. Tanpa `sebisanya`, satu saja yang gagal = tidak ada yang diterapkan. */
  | { op: 'pindahRuang'; ke: string; dari?: string; kelas?: string[]; mapel?: string[]; guru?: string[]; hari?: string[]; jam?: number[]; sebisanya?: boolean }
  /** Memindahkan satu pertemuan (seluruh JP berurutannya) ke hari dan jam lain; bila sel tujuan terisi, dicoba bertukar. */
  | { op: 'pindahSlot'; kelas: string; mapel: string; guru?: string; dari: { hari: string; jam: number }; ke: { hari: string; jam: number } };

export const DAFTAR_OP_SLOT = ['pindahRuang', 'pindahSlot'] as const;

const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const daftarTeks = (x: unknown): string[] | null => (Array.isArray(x) && x.length > 0 && x.every((v) => typeof v === 'string' && v.trim() !== '') ? x.map((v) => (v as string).trim()) : null);
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const normHari = (s: string) => norm(s).replace(/['’]/g, '');
const teks = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';

// ----------------------------------------------------------------------------------------------------- penguraian

export function uraiSlot(x: Record<string, unknown>, t: string, galat: string[]): OpSlot | null {
  const tolak = (boleh: string[]) => {
    for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !boleh.includes(k)) galat.push(`${t} (${String(x.op)}): bidang tidak dikenal "${k}".`);
  };
  if (x.op === 'pindahRuang') {
    tolak(['ke', 'dari', 'kelas', 'mapel', 'guru', 'hari', 'jam', 'sebisanya']);
    const n = galat.length;
    if (!teks(x.ke)) galat.push(`${t} (pindahRuang): ke wajib (kode ruang tujuan).`);
    if (x.dari !== undefined && !teks(x.dari)) galat.push(`${t} (pindahRuang): dari harus satu kode ruang.`);
    const daftar: Record<string, string[] | undefined> = {};
    for (const k of ['kelas', 'mapel', 'guru', 'hari'] as const) {
      if (x[k] === undefined) continue;
      const d = daftarTeks(x[k]);
      if (!d) galat.push(`${t} (pindahRuang): ${k} harus daftar teks tidak kosong.`);
      else daftar[k] = d;
    }
    let jam: number[] | undefined;
    if (x.jam !== undefined) {
      if (Array.isArray(x.jam) && x.jam.length > 0 && x.jam.every((v) => Number.isInteger(v) && (v as number) >= 1)) jam = x.jam as number[];
      else galat.push(`${t} (pindahRuang): jam harus daftar nomor jam pelajaran (bilangan bulat mulai 1).`);
    }
    if (x.sebisanya !== undefined && typeof x.sebisanya !== 'boolean') galat.push(`${t} (pindahRuang): sebisanya harus true atau false.`);
    if (!teks(x.dari) && !daftar.kelas && !daftar.mapel && !daftar.guru && !daftar.hari && !jam) galat.push(`${t} (pindahRuang): beri minimal satu penyaring (dari, kelas, mapel, guru, hari, atau jam) agar tidak memindahkan seluruh jadwal.`);
    if (galat.length > n) return null;
    return {
      op: 'pindahRuang',
      ke: (x.ke as string).trim(),
      ...(teks(x.dari) ? { dari: x.dari.trim() } : {}),
      ...(daftar.kelas ? { kelas: daftar.kelas } : {}),
      ...(daftar.mapel ? { mapel: daftar.mapel } : {}),
      ...(daftar.guru ? { guru: daftar.guru } : {}),
      ...(daftar.hari ? { hari: daftar.hari } : {}),
      ...(jam ? { jam } : {}),
      ...(x.sebisanya === true ? { sebisanya: true } : {}),
    };
  }
  // pindahSlot
  tolak(['kelas', 'mapel', 'guru', 'dari', 'ke']);
  const n = galat.length;
  if (!teks(x.kelas)) galat.push(`${t} (pindahSlot): kelas wajib (kode rombel).`);
  if (!teks(x.mapel)) galat.push(`${t} (pindahSlot): mapel wajib (kode).`);
  if (x.guru !== undefined && !teks(x.guru)) galat.push(`${t} (pindahSlot): guru harus kode guru.`);
  const titik = (v: unknown, nama: string): { hari: string; jam: number } | null => {
    if (adaObjek(v) && teks(v.hari) && typeof v.jam === 'number' && Number.isInteger(v.jam) && v.jam >= 1) return { hari: v.hari.trim(), jam: v.jam };
    galat.push(`${t} (pindahSlot): ${nama} harus berupa {"hari":"Senin","jam":3}.`);
    return null;
  };
  const dari = titik(x.dari, 'dari');
  const ke = titik(x.ke, 'ke');
  if (galat.length > n || !dari || !ke) return null;
  return { op: 'pindahSlot', kelas: (x.kelas as string).trim(), mapel: (x.mapel as string).trim(), ...(teks(x.guru) ? { guru: x.guru.trim() } : {}), dari, ke };
}

// ------------------------------------------------------------------------------------------------------ konteks slot

/** Tanggal acuan pekan untuk satu kegiatan atau semester (hari kerja pertama yang berlaku). */
export function tanggalAcuan(p: Proyek, g: Kegiatan | undefined, sem: Semester | undefined): string | null {
  const n = jumlahHariKerja(p);
  const tambah = (iso: string, d: number) => {
    const [y, m, dd] = iso.split('-').map(Number) as [number, number, number];
    const t = new Date(Date.UTC(y, m - 1, dd + d));
    return t.toISOString().slice(0, 10);
  };
  const [a, b] = g ? [g.mulai, g.selesai] : [sem?.mulai ?? '', sem?.selesai ?? ''];
  if (!a || !b) return null;
  for (let t = a, i = 0; t <= b && i < 400; t = tambah(t, 1), i++) {
    if (hariPekan(t) >= n) continue;
    if (g && !berlakuPada(g, t)) continue;
    return t;
  }
  return a;
}

export interface KonteksSlot {
  fokus: Fokus;
  tanggal: string;
  turunan: Turunan;
}

/** Jadwal efektif (slot yang tampil, beban, aturan) untuk kegiatan atau semester sasaran. Null bila sasaran belum punya tanggal. */
export function konteksSlot(p: Proyek, g: Kegiatan | undefined, sem: Semester | undefined): KonteksSlot | null {
  const fokus: Fokus | null = g ? g.id : sem ? fokusSemester(sem.id) : null;
  if (!fokus) return null;
  const tanggal = tanggalAcuan(p, g, sem);
  if (!tanggal) return null;
  return { fokus, tanggal, turunan: hitungTurunan(p, tanggal, fokus) };
}

// ------------------------------------------------------------------------------------------------------ penerapan

interface Keluaran {
  galat: string[];
  peringatan: string[];
  perubahan: { teks: string; jenis?: 'tambah' | 'ubah' | 'hapus' | 'geser'; instruksi?: number }[];
}

const kodeRombel = (p: Proyek, id: string) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
const kodeMapel = (p: Proyek, id: string) => p.master.mapel.find((m) => m.id === id)?.kode ?? '?';
const kodeGuru = (p: Proyek, id: string) => p.master.guru.find((x) => x.id === id)?.kode ?? '?';
const kodeRuang = (p: Proyek, id: string) => p.master.ruang.find((r) => r.id === id)?.kode ?? (id || '—');

/** Merangkum jam berurutan: [1,2,3,5] → "1–3, 5". */
function rentang(jam: number[]): string {
  const u = [...new Set(jam)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < u.length; ) {
    let j = i;
    while (j + 1 < u.length && (u[j + 1] as number) === (u[j] as number) + 1) j++;
    out.push(j > i ? `${u[i]}–${u[j]}` : `${u[i]}`);
    i = j + 1;
  }
  return out.join(', ');
}

function cariKode<T extends { id: string; kode: string }>(daftar: T[], kode: string): T | undefined {
  return daftar.find((x) => norm(x.kode) === norm(kode));
}

function simpanSlot(p: Proyek, ks: KonteksSlot, sesudah: Slot[], hasil: Keluaran, t: string): boolean {
  const h = alihkanPerubahan(p, ks.turunan.pekan, sesudah, ks.fokus);
  if (!h.ok) {
    hasil.galat.push(`${t}: ${h.pesan ?? 'perubahan ditolak.'}`);
    return false;
  }
  if (h.baruTerdampak.length) {
    hasil.peringatan.push(`${t}: ${h.baruTerdampak.map((id) => kodeRombel(p, id)).join(', ')} kini punya jadwal khusus untuk kegiatan ini (tidak lagi ikut induk).`);
  }
  return true;
}

/**
 * Menerapkan satu instruksi slot pada `p` (diubah di tempat). Galat dicatat ke `hasil.galat`; bila ada galat, tidak ada slot yang diubah.
 * `idx` = nomor urut instruksi (untuk pengelompokan tinjauan).
 */
export function terapkanSlot(p: Proyek, g: Kegiatan | undefined, sem: Semester | undefined, ins: OpSlot, idx: number, hasil: Keluaran): void {
  const t = `Instruksi ${idx + 1} (${ins.op})`;
  const ks = konteksSlot(p, g, sem);
  if (!ks) return void hasil.galat.push(`${t}: sasaran belum punya rentang tanggal, jadi jadwalnya tidak bisa dibaca.`);
  const { turunan } = ks;
  const pa = denganAturan(p, turunan.periode, turunan.semester);
  const slots = turunan.slots;
  if (slots.length === 0) return void hasil.galat.push(`${t}: belum ada jadwal pada sasaran ini (jalankan penyusunan dulu).`);
  const bebanById = new Map([...turunan.beban, ...p.beban].map((b) => [b.id, b]));
  const jumlahHari = p.polaReguler.length;
  const idHari = (nama: string): number => {
    const i = NAMA_HARI.findIndex((h) => normHari(h) === normHari(nama));
    return i >= 0 && i < jumlahHari ? i : -1;
  };

  if (ins.op === 'pindahRuang') {
    const ke = cariKode(p.master.ruang, ins.ke);
    if (!ke) return void hasil.galat.push(`${t}: ruang tujuan "${ins.ke}" tidak ada.`);
    const dari = ins.dari ? cariKode(p.master.ruang, ins.dari) : undefined;
    if (ins.dari && !dari) return void hasil.galat.push(`${t}: ruang asal "${ins.dari}" tidak ada.`);
    const idKode = <T extends { id: string; kode: string }>(daftar: T[], kodeList: string[] | undefined, nama: string): Set<string> | undefined => {
      if (!kodeList) return undefined;
      const s = new Set<string>();
      for (const k of kodeList) {
        const x = cariKode(daftar, k);
        if (x) s.add(x.id);
        else hasil.galat.push(`${t}: ${nama} "${k}" tidak ada.`);
      }
      return s;
    };
    const rombel = idKode(p.master.rombel, ins.kelas, 'kelas');
    const mapel = idKode(p.master.mapel, ins.mapel, 'mapel');
    const guru = idKode(p.master.guru, ins.guru, 'guru');
    let hariSet: Set<number> | undefined;
    if (ins.hari) {
      hariSet = new Set();
      for (const h of ins.hari) {
        const i = idHari(h);
        if (i < 0) hasil.galat.push(`${t}: hari "${h}" tidak dikenal atau di luar hari sekolah.`);
        else hariSet.add(i);
      }
    }
    if (hasil.galat.length) return;
    const cocok = slots.filter((s) => {
      const b = bebanById.get(s.bebanId);
      if (!b) return false;
      if (dari && s.ruangId !== dari.id) return false;
      if (rombel && !rombel.has(b.rombelId)) return false;
      if (mapel && !mapel.has(b.mapelId)) return false;
      if (guru && !(guru.has(b.guruId) || b.timGuruIds.some((x) => guru.has(x)))) return false;
      if (hariSet && !hariSet.has(s.hari)) return false;
      if (ins.jam && !ins.jam.includes(s.jam)) return false;
      return true;
    });
    const perlu = cocok.filter((s) => s.ruangId !== ke.id);
    if (cocok.length === 0) return void hasil.galat.push(`${t}: tidak ada pertemuan pada jadwal sekarang yang cocok dengan penyaring itu${dari ? ` (ruang ${dari.kode})` : ''}.`);
    if (perlu.length === 0) return void hasil.peringatan.push(`${t}: semua pertemuan yang cocok sudah di ruang ${ke.kode}; tidak ada yang berubah.`);
    // sisipkan satu per satu pada jadwal yang terus berkembang: slot yang bentrok dicatat dengan alasannya
    let kini = slots.map((s) => ({ ...s }));
    const pindah: Slot[] = [];
    const gagal: string[] = [];
    const urut = [...perlu].sort((a, b) => a.hari - b.hari || a.jam - b.jam);
    for (const s of urut) {
      const baru: Slot = { ...s, ruangId: ke.id };
      const alasan = cekPenempatan(pa, kini, [baru], turunan.aturan);
      if (alasan.length) {
        const b = bebanById.get(s.bebanId);
        gagal.push(`${b ? kodeRombel(p, b.rombelId) : '?'} ${b ? kodeMapel(p, b.mapelId) : '?'} ${NAMA_HARI[s.hari]} jam ${s.jam}: ${alasan[0]}`);
      } else {
        pindah.push(baru);
        kini = kini.map((x) => (x.id === s.id ? baru : x));
      }
    }
    if (gagal.length && !ins.sebisanya) {
      hasil.galat.push(`${t}: ${gagal.length} dari ${perlu.length} pertemuan tidak bisa pindah ke ${ke.kode} (tidak ada yang diterapkan): ${gagal.slice(0, 6).join(' ; ')}${gagal.length > 6 ? ` ; …dan ${gagal.length - 6} lain` : ''}. Gunakan "sebisanya": true untuk memindahkan yang bisa saja.`);
      return;
    }
    if (pindah.length === 0) return void hasil.galat.push(`${t}: tidak ada pertemuan yang bisa pindah ke ${ke.kode}: ${gagal.slice(0, 6).join(' ; ')}.`);
    if (!simpanSlot(p, ks, kini, hasil, t)) return;
    // satu baris per beban dan hari
    const per = new Map<string, Slot[]>();
    for (const s of pindah) per.set(`${s.bebanId}|${s.hari}`, [...(per.get(`${s.bebanId}|${s.hari}`) ?? []), s]);
    for (const [, l] of per) {
      const b = bebanById.get((l[0] as Slot).bebanId);
      const lama = new Map(slots.map((s) => [s.id, s]));
      const asal = [...new Set(l.map((s) => kodeRuang(p, lama.get(s.id)?.ruangId ?? '')))].join('/');
      hasil.perubahan.push({
        teks: `${b ? `${kodeRombel(p, b.rombelId)} · ${kodeMapel(p, b.mapelId)} (${kodeGuru(p, b.guruId)})` : '?'}: ${NAMA_HARI[(l[0] as Slot).hari]} jam ${rentang(l.map((s) => s.jam))} ruang ${asal} → ${ke.kode}`,
        jenis: 'ubah',
        instruksi: idx,
      });
    }
    if (gagal.length) hasil.peringatan.push(`${t}: ${gagal.length} pertemuan tidak dipindah karena bentrok: ${gagal.slice(0, 6).join(' ; ')}${gagal.length > 6 ? ` ; …dan ${gagal.length - 6} lain` : ''}.`);
    return;
  }

  // pindahSlot
  const rb = cariKode(p.master.rombel, ins.kelas);
  const mp = cariKode(p.master.mapel, ins.mapel);
  const gr = ins.guru ? cariKode(p.master.guru, ins.guru) : undefined;
  if (!rb) hasil.galat.push(`${t}: kelas "${ins.kelas}" tidak ada.`);
  if (!mp) hasil.galat.push(`${t}: mapel "${ins.mapel}" tidak ada.`);
  if (ins.guru && !gr) hasil.galat.push(`${t}: guru "${ins.guru}" tidak ada.`);
  const hDari = idHari(ins.dari.hari);
  const hKe = idHari(ins.ke.hari);
  if (hDari < 0) hasil.galat.push(`${t}: hari asal "${ins.dari.hari}" tidak dikenal atau di luar hari sekolah.`);
  if (hKe < 0) hasil.galat.push(`${t}: hari tujuan "${ins.ke.hari}" tidak dikenal atau di luar hari sekolah.`);
  if (hasil.galat.length || !rb || !mp) return;
  const kandidat = new Set([...bebanById.values()].filter((b: Beban) => b.rombelId === rb.id && b.mapelId === mp.id && (!gr || b.guruId === gr.id || b.timGuruIds.includes(gr.id))).map((b) => b.id));
  const asal = slots.find((s) => kandidat.has(s.bebanId) && s.hari === hDari && s.jam === ins.dari.jam);
  if (!asal) {
    const ada = slots.filter((s) => kandidat.has(s.bebanId)).sort((a, b) => a.hari - b.hari || a.jam - b.jam);
    const daftar = ada.length ? ada.map((s) => `${NAMA_HARI[s.hari]} jam ${s.jam}`).join(', ') : 'tidak ada pertemuan pada jadwal sekarang';
    return void hasil.galat.push(`${t}: ${rb.kode} ${mp.kode} tidak ada pada ${ins.dari.hari} jam ${ins.dari.jam}. Yang ada: ${daftar}.`);
  }
  const blok = blokSlot(slots, asal);
  const r = rencanaPindah(pa, slots, blok.length > 1 ? { slotIds: blok.map((s) => s.id) } : { slotId: asal.id }, hKe, ins.ke.jam, turunan.aturan);
  if (!r.ok) return void hasil.galat.push(`${t}: ${rb.kode} ${mp.kode} tidak bisa dipindah ke ${ins.ke.hari} jam ${ins.ke.jam}: ${r.alasan.slice(0, 3).join('; ')}.`);
  const sesudah = terapkanRencana(slots.map((s) => ({ ...s })), r);
  if (!simpanSlot(p, ks, sesudah, hasil, t)) return;
  const b = bebanById.get(asal.bebanId);
  const baruRuang = r.ubahan.map((s) => kodeRuang(p, s.ruangId))[0] ?? '';
  const nama = b ? `${kodeRombel(p, b.rombelId)} · ${kodeMapel(p, b.mapelId)} (${kodeGuru(p, b.guruId)})` : `${rb.kode} · ${mp.kode}`;
  hasil.perubahan.push({
    teks: `${nama}: ${NAMA_HARI[hDari]} jam ${rentang(blok.map((s) => s.jam))} → ${NAMA_HARI[hKe]} jam ${rentang(r.ubahan.filter((s) => kandidat.has(s.bebanId)).map((s) => s.jam))}${baruRuang ? ` (ruang ${baruRuang})` : ''}${r.tukar ? ' · bertukar dengan pertemuan di sel tujuan' : ''}`,
    jenis: 'geser',
    instruksi: idx,
  });
  if (r.tukar) {
    const lain = r.ubahan.find((s) => !kandidat.has(s.bebanId));
    const bl = lain ? bebanById.get(lain.bebanId) : undefined;
    if (lain && bl) hasil.perubahan.push({ teks: `${kodeRombel(p, bl.rombelId)} · ${kodeMapel(p, bl.mapelId)} (${kodeGuru(p, bl.guruId)}): ${NAMA_HARI[hKe]} jam ${ins.ke.jam} → ${NAMA_HARI[hDari]} jam ${asal.jam} (bertukar)`, jenis: 'geser', instruksi: idx });
  }
}

// ----------------------------------------------------------------------------------------------- ringkasan untuk AI

const SINGKAT_HARI = (i: number) => (NAMA_HARI[i] ?? '?').slice(0, 3);

/**
 * Jadwal saat ini per kelas dan per ruang untuk AI: hanya kode. Jam berurutan beban dan ruang yang sama digabung. Dipotong bila terlalu
 * panjang (`batas` karakter per bagian) dan bagian terpotong diberi tanda, supaya AI tidak mengira datanya lengkap.
 */
export function ringkasJadwal(p: Proyek, turunan: Turunan, batas = 14000): string {
  const bebanById = new Map([...turunan.beban, ...p.beban].map((b) => [b.id, b]));
  const slots = turunan.slots.filter((s) => bebanById.has(s.bebanId));
  if (slots.length === 0) return 'JADWAL SAAT INI: belum ada slot.';
  const ruang = (id: string) => kodeRuang(p, id);
  // per kelas
  const perKelas: string[] = [];
  for (const r of p.master.rombel) {
    const sl = slots.filter((s) => bebanById.get(s.bebanId)?.rombelId === r.id);
    if (!sl.length) continue;
    const hari: string[] = [];
    for (let h = 0; h < p.polaReguler.length; h++) {
      const blok: string[] = [];
      const hh = sl.filter((s) => s.hari === h).sort((a, b) => a.jam - b.jam);
      for (let i = 0; i < hh.length; ) {
        const a = hh[i] as Slot;
        let j = i;
        while (j + 1 < hh.length && (hh[j + 1] as Slot).bebanId === a.bebanId && (hh[j + 1] as Slot).ruangId === a.ruangId && (hh[j + 1] as Slot).jam === (hh[j] as Slot).jam + 1) j++;
        const b = bebanById.get(a.bebanId);
        blok.push(`${j > i ? `${a.jam}-${(hh[j] as Slot).jam}` : a.jam} ${b ? kodeMapel(p, b.mapelId) : '?'}(${b ? kodeGuru(p, b.guruId) : '?'})@${ruang(a.ruangId)}`);
        i = j + 1;
      }
      if (blok.length) hari.push(`${SINGKAT_HARI(h)}: ${blok.join(', ')}`);
    }
    perKelas.push(`${r.kode} | ${hari.join(' | ')}`);
  }
  // per ruang
  const perRuang: string[] = [];
  for (const rm of p.master.ruang) {
    const sl = slots.filter((s) => s.ruangId === rm.id);
    if (!sl.length) continue;
    const hari: string[] = [];
    for (let h = 0; h < p.polaReguler.length; h++) {
      const hh = sl.filter((s) => s.hari === h).sort((a, b) => a.jam - b.jam);
      if (!hh.length) continue;
      const blok: string[] = [];
      for (let i = 0; i < hh.length; ) {
        const a = hh[i] as Slot;
        const kelas = bebanById.get(a.bebanId)?.rombelId;
        let j = i;
        while (j + 1 < hh.length && bebanById.get((hh[j + 1] as Slot).bebanId)?.rombelId === kelas && (hh[j + 1] as Slot).jam === (hh[j] as Slot).jam + 1) j++;
        blok.push(`${j > i ? `${a.jam}-${(hh[j] as Slot).jam}` : a.jam} ${kelas ? kodeRombel(p, kelas) : '?'}`);
        i = j + 1;
      }
      hari.push(`${SINGKAT_HARI(h)} ${blok.join(', ')}`);
    }
    perRuang.push(`${rm.kode} | ${hari.join(' | ')}`);
  }
  const potong = (baris: string[], nama: string) => {
    let n = 0;
    const out: string[] = [];
    for (const b of baris) {
      if (n + b.length > batas) break;
      out.push(b);
      n += b.length + 1;
    }
    return out.join('\n') + (out.length < baris.length ? `\n(…${baris.length - out.length} ${nama} lain dipotong karena panjang; minta admin menyebut yang dimaksud)` : '');
  };
  return `JADWAL SAAT INI PER KELAS (format: jam mapel(guru)@ruang; hari disingkat):\n${potong(perKelas, 'kelas')}\n\nPEMAKAIAN RUANG SAAT INI (ruang | hari jam kelas):\n${potong(perRuang, 'ruang')}`;
}

/**
 * Perpindahan ruang kelas dalam sehari, dihitung kode dari jadwal yang sama dengan JADWAL SAAT INI. Pertanyaan "masih ada kelas yang
 * moving/pindah ruang dalam sehari?" dijawab dari baris ini, bukan dari tafsiran model atas grid panjang (model kecil terbukti
 * keliru menyimpulkannya sendiri).
 */
export function ringkasPindahRuang(p: Proyek, turunan: Turunan): string {
  const bebanById = new Map([...turunan.beban, ...p.beban].map((b) => [b.id, b]));
  const slots = turunan.slots.filter((s) => bebanById.has(s.bebanId));
  if (!slots.length) return '';
  const jenis = new Map(p.master.ruang.map((r) => [r.id, r.jenis]));
  const pindah: string[] = [];
  const tetap: string[] = [];
  let jumlah = 0;
  for (const r of p.master.rombel) {
    const sl = slots.filter((s) => bebanById.get(s.bebanId)?.rombelId === r.id);
    if (!sl.length) continue;
    const hari: string[] = [];
    for (let h = 0; h < p.polaReguler.length; h++) {
      const hh = sl.filter((s) => s.hari === h).sort((a, b) => a.jam - b.jam);
      const urut: { ruang: string; dari: number; sampai: number }[] = [];
      for (const s of hh) {
        const akhir = urut.at(-1);
        if (akhir && akhir.ruang === s.ruangId) akhir.sampai = s.jam;
        else urut.push({ ruang: s.ruangId, dari: s.jam, sampai: s.jam });
      }
      if (urut.length < 2) continue;
      jumlah += urut.length - 1;
      hari.push(`${SINGKAT_HARI(h)} ${urut.map((u) => `${kodeRuang(p, u.ruang)}${jenis.get(u.ruang) ? `:${jenis.get(u.ruang)}` : ''}(${u.dari === u.sampai ? u.dari : `${u.dari}-${u.sampai}`})`).join('→')} [${urut.length - 1}x]`);
    }
    if (hari.length) pindah.push(`${r.kode}: ${hari.join(' | ')}`);
    else tetap.push(r.kode);
  }
  return [
    `PINDAH RUANG DALAM SEHARI (dihitung kode dari JADWAL SAAT INI; tiap hari: urutan ruang:jenis(jam) dan jumlah pindah; hari yang tidak tertulis = satu ruang seharian). Total ${jumlah} kali pindah. Jawab pertanyaan "kelas yang moving/pindah ruang" HANYA dari daftar ini; bila admin mengecualikan ruang tertentu (mis. G1), saring sendiri dari daftar ini dan sebut kelas serta harinya:`,
    ...(pindah.length ? pindah : ['- tidak ada kelas yang pindah ruang dalam sehari.']),
    `Kelas yang tidak pernah pindah ruang dalam sehari: ${tetap.join(', ') || '—'}.`,
  ].join('\n');
}

/**
 * Ruang dipakai kelas mana pada jadwal induk semester LAIN (bukan sasaran chat), dihitung kode, supaya pertanyaan "di semester Gasal
 * apakah AT pernah memakai S1?" dijawab dari data, bukan dikarang.
 */
export function ringkasRuangSemester(p: Proyek, turunan: Turunan, nama: string): string {
  const bebanById = new Map([...turunan.beban, ...p.beban].map((b) => [b.id, b]));
  const slots = turunan.slots.filter((s) => bebanById.has(s.bebanId));
  if (!slots.length) return `PEMAKAIAN RUANG jadwal induk ${nama}: belum ada slot.`;
  const per = new Map<string, Set<string>>();
  for (const s of slots) {
    const k = bebanById.get(s.bebanId)?.rombelId;
    if (!k || !s.ruangId) continue;
    per.set(s.ruangId, (per.get(s.ruangId) ?? new Set()).add(k));
  }
  const baris = p.master.ruang
    .filter((rm) => per.has(rm.id))
    .map((rm) => `${rm.kode}: ${[...(per.get(rm.id) as Set<string>)].map((id) => kodeRombel(p, id)).sort((a, b) => a.localeCompare(b, 'id', { numeric: true })).join(', ')}`);
  const tak = p.master.ruang.filter((rm) => !per.has(rm.id) && rm.jenis !== 'nonbelajar').map((rm) => rm.kode);
  return `PEMAKAIAN RUANG jadwal induk ${nama} (BUKAN sasaran chat; hanya ruang → kelas yang memakainya sepekan, dihitung kode dari jadwal induk; jadwal kegiatan di semester itu tidak termasuk): ${baris.join('; ')}. Ruang belajar yang tidak dipakai: ${tak.join(', ') || '—'}.`;
}
