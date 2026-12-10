import type { Beban, Proyek, Slot } from '../model/tipe';
import { hitungSkema, kapasitasKbm, keMenit } from '../model/skema';
import { kategoriKejuruan, preferensiEfektif, type PreferensiSusun } from './preferensi';
import { jpRombel } from '../model/jp';
import { JENIS_RUANG_BAWAAN } from './penempatan';
import { ruangDilarang } from './validator';
import type { AturanPekan } from '../model/aturanKegiatan';
import { ruangDijadwalkan } from '../model/ruang';
import { kategoriMapel } from '../model/kategoriMapel';

/**
 * Penyusun jadwal otomatis (tahap 4).
 *
 * Satu beban dipecah menjadi pertemuan (chunk) berurutan di satu hari (`pola`, atau pecahan bawaan). Beban satu kelompok
 * paralel di rombel yang sama menjadi satu unit yang berjalan bersamaan. Aturan wajib (tidak pernah dilanggar): guru, rombel,
 * dan ruang tidak ganda; guru tidak tersedia; ruang terlarang; kapasitas jam per hari. Yang tidak muat dilaporkan sebagai sisa
 * beserta alasannya, tidak dipaksakan.
 *
 * Cara kerja: penempatan serakah berurutan dari yang tersulit, perbaikan dengan menggeser satu penghalang (ejeksi), pemecahan
 * pertemuan bila tidak muat, diulang dengan urutan acak; lalu penempatan ulang acak untuk menekan biaya lunak (lubang jam
 * rombel dan guru, pertemuan beban yang sama di hari yang sama, pertemuan yang terpotong istirahat, jam akhir hari).
 */

const LEBAR = 16;
/** biaya memindahkan pertemuan dari posisi jadwal awalnya (agar hanya yang perlu yang bergeser) */
const BIAYA_GESER_AWAL = 40; // bawaan; dapat diganti lewat `OpsiSusun.biayaGeser`
/** biaya berganti ruang dari ruang jadwal awal (lebih murah daripada menggeser jam) */
const BIAYA_GANTI_RUANG_AWAL = 30;
/** Biaya tiap pertemuan di ruang Cadangan atau di luar pilihan utama (tahap pertama); tercantum di PERILAKU_TETAP_PENYUSUN. */
export const BIAYA_RUANG_CADANGAN = 30;

export interface OpsiSusun {
  /** id skema Senin..Jumat (null = tidak ada KBM). Menentukan kapasitas jam per hari. */
  skemaPerHari: (string | null)[];
  /** Slot yang dipertahankan; sisa JP tiap beban dicarikan tempat di sekitarnya. */
  tetap?: Slot[];
  /** Aturan kegiatan: ruang terkunci dianggap terpakai sepanjang hari itu, guru yang mengawas dianggap tidak tersedia pada JP-nya. */
  aturan?: AturanPekan;
  /**
   * Jadwal awal (mis. jadwal induk) yang dipakai sebagai titik mulai: tiap pertemuan ditempatkan di posisi semula bila masih sah
   * menurut aturan; yang tidak sah diganti. Pertemuan yang menjauh dari posisi awal dikenai biaya, sehingga yang bergeser hanya
   * yang perlu. Beda dengan `tetap`: semuanya boleh digeser.
   */
  awal?: Slot[];
  /**
   * true = ruang prioritas beban hanya pilihan utama: bila semuanya terpakai atau terkunci, boleh memakai ruang lain yang diizinkan
   * (menurut jenis ruang mapel, tanpa ruang terlarang), dengan biaya. Bawaan false (ruang prioritas wajib).
   * 'bilaPerlu' = disusun dulu dengan ruang prioritas wajib; hanya bila ada JP yang tidak muat, disusun lagi dengan ruang cadangan
   * (mulai dari hasil pertama, biaya cadangan 60 kecuali ditentukan) dan hasil yang lebih penuh dipakai.
   */
  prioritasLunak?: boolean | 'bilaPerlu';
  /**
   * Biaya tiap pertemuan yang memakai ruang cadangan (hanya berlaku bila `prioritasLunak`). Makin besar makin ketat: ruang cadangan
   * dipakai hanya bila tidak ada pilihan lain. Bawaan 8 (kegiatan: ruang prioritas sekadar pilihan utama).
   */
  biayaRuangCadangan?: number;
  /**
   * Biaya memindahkan pertemuan dari posisi `awal` (jam atau hari). Makin kecil makin berani menggeser jadwal yang ada demi
   * kerapian; bawaan 40 (hanya yang perlu bergeser). Biaya ganti ruang dari awal mengikuti (3/4 dari nilai ini).
   */
  biayaGeser?: number;
  /**
   * Ruang tetap per kelas (id rombel → id ruang). Mapel kelas itu hanya memakai ruang ini; dengan `ruangKelasMutlak` (bawaan true)
   * termasuk mapel yang punya ruang prioritas. Mapel berjenis ruang lapangan dikecualikan. Ruang yang dilarang bagi beban itu diabaikan.
   */
  ruangKelas?: Record<string, string>;
  ruangKelasMutlak?: boolean;
  /** Akses ruang: ruang yang boleh dipakai kelas walau di luar jenis ruang mapel (ikut pilihan utama), dan ruang cadangan (pilihan terakhir). */
  aksesBoleh?: Record<string, string[]>;
  aksesCadangan?: Record<string, string[]>;
  /** Ruang Cadangan per beban (aturan mapel/guru berstatus Cadangan): bebanId → ruangId[]; dipakai hanya bila pilihan utama penuh. */
  cadanganBeban?: Record<string, string[]>;
  /** Kedalaman rantai geser saat menempatkan pertemuan yang buntu (1 = menggeser penghalang langsung). Bawaan 1. */
  kedalaman?: number;
  /** Batas waktu total (milidetik), keras: tidak dilewati (kecuali satu langkah terakhir). Bawaan 8000. */
  batasMs?: number;
  /**
   * Mode otomatis: berhenti bila selama sekian milidetik tidak ada perbaikan (JP tertempatkan bertambah atau biaya turun),
   * walau `batasMs` belum habis. `batasMs` tetap menjadi batas atas.
   */
  sabarMs?: number;
  /** Sertakan salinan jadwal terbaik sementara pada laporan kemajuan (paling sering tiap 1,5 detik), agar penyusunan bisa dihentikan dan hasil terbaiknya dipakai. */
  sertakanSlot?: boolean;
  benih?: number;
  /** Mengganti preferensi lunak (bawaan: `Proyek.preferensiSusun` digabung dengan bawaan aplikasi). */
  preferensi?: Partial<PreferensiSusun>;
  kemajuan?: (m: Kemajuan) => void;
}

export interface Kemajuan {
  tahap: 'awal' | 'perbaiki' | 'selesai';
  terjadwal: number;
  total: number;
  biaya: number;
  ms: number;
  /** jadwal sementara (hanya bila `sertakanSlot`) */
  slots?: Slot[];
}

export interface Sisa {
  bebanId: string;
  jpSisa: number;
  alasan: string;
}

export interface HasilSusun {
  slots: Slot[];
  sisa: Sisa[];
  /** JP tatap muka yang berhasil ditempatkan (termasuk slot `tetap`) */
  terjadwal: number;
  total: number;
  biaya: number;
  peringatan: string[];
  ms: number;
}

/** Biaya dua pertemuan beban berpola (diisi admin) di hari yang sama: jauh di atas preferensi lain (bukan larangan mutlak). */
export const BIAYA_POLA_SEHARI = 400;

/** Memecah JP kejuruan per hari penuh: potongan sebesar `hariPenuh` JP, sisanya satu pertemuan (mis. 17 JP, hari 10 JP = 10 + 7). */
export function pecahPerHari(jp: number, hariPenuh: number): number[] {
  const hasil: number[] = [];
  let sisa = jp;
  while (sisa > hariPenuh) {
    hasil.push(hariPenuh);
    sisa -= hariPenuh;
  }
  if (sisa > 0) hasil.push(sisa);
  return hasil;
}

/** Memecah JP beban menjadi pertemuan. `pola` dipakai bila jumlahnya sama dengan JP. */
export function pecahJp(jp: number, pola?: number[]): number[] {
  if (pola && pola.length > 0 && pola.every((x) => Number.isInteger(x) && x > 0) && pola.reduce((a, b) => a + b, 0) === jp) return [...pola];
  const hasil: number[] = [];
  let sisa = jp;
  if (sisa >= 8 && sisa % 4 === 0) return Array<number>(sisa / 4).fill(4);
  while (sisa >= 8) {
    hasil.push(4);
    sisa -= 4;
  }
  const kecil: Record<number, number[]> = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [4, 3] };
  return [...hasil, ...(kecil[sisa] ?? [])];
}

function acak(benih: number): () => number {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Anggota {
  beban: Beban;
  /** indeks ruang yang boleh dipakai, berurutan; [-1] bila master tidak punya ruang */
  calon: number[];
  /** banyaknya ruang pertama di `calon` yang termasuk pilihan utama; ruang sesudahnya hanya cadangan (berbiaya) */
  prio: number;
  /** ruang tetap kelas: satu-satunya calon; ditempatkan lebih dulu */
  rumah?: boolean;
  /** ruang yang dilarang bagi beban ini (indeks), untuk menumpang ruang kejuruan kelas pada hari kejuruan */
  larang?: Set<number>;
  /** ruang Cadangan beban ini (indeks): tidak dipakai menumpang ruang kejuruan pada hari kejuruan */
  cadangan?: Set<number>;
}
interface Unit {
  id: number;
  anggota: Anggota[];
  rombel: number;
  guru: number[];
  /** JP unit (satu kelompok paralel dihitung sekali) */
  jp: number;
  bebanIds: string[];
  /** rombel + mapel induk: pertemuan berkunci sama dihitung sebagai mapel yang sama di hari yang sama */
  kunciMapel: string;
  /** mapel yang diusahakan pagi (preferensi `mapelPagi`) */
  pagi: boolean;
  /** mapel terikat ruang tertentu (ruang prioritas atau tanpa ruang teori): tidak ikut aturan satu ruang seharian */
  terikat: boolean;
  /** mapel kejuruan (kategori mapel berawalan salah satu `kategoriKejuruan`), untuk preferensi hari kejuruan utuh */
  kejuruan: boolean;
  /** pola pertemuan diisi admin (dan dipakai): pertemuannya tetap diusahakan di hari berbeda walau Hari kejuruan utuh aktif */
  polaManual: boolean;
}
interface Chunk {
  id: number;
  unit: Unit;
  size: number;
  hari: number;
  mulai: number;
  ruang: number[];
  /** posisi pada jadwal awal (bila ada); `r` = indeks ruang semula (-1 bila tidak diketahui) */
  awal?: { h: number; m: number; r?: number };
}
interface Potret {
  unit: number;
  size: number;
  hari: number;
  mulai: number;
  ruang: number[];
  awal?: { h: number; m: number; r?: number };
}

class Mesin {
  readonly units: Unit[] = [];
  readonly cap: number[];
  readonly istirahat: Set<number>[];
  chunks: Chunk[] = [];
  private cacahChunk = 0;
  readonly guruOcc: Int32Array[];
  readonly rombelOcc: Int32Array[];
  /** ruang (indeks) tempat tiap kelas berada pada tiap jam; -1 = kosong atau tanpa ruang */
  readonly rombelRuang: Int32Array[];
  /** 1 bila jam itu diisi mapel yang terikat ruang tertentu (lihat Unit.terikat) */
  readonly rombelTerikat: Uint8Array[];
  /** isi jam kelas untuk hari kejuruan: 0 kosong, 1 mapel kejuruan, 2 mapel lain */
  readonly rombelKej: Uint8Array[];
  /** ruang yang dipakai mapel kejuruan kelas pada jam itu (-1 bila bukan kejuruan) */
  readonly rombelKejRuang: Int32Array[];
  /** ruang berjenis teori */
  readonly ruangTeori: boolean[];
  readonly ruangOcc: Int32Array[];
  readonly guruTutup: Uint8Array[];
  /** subset guruTutup yang berasal dari tugas mengawas (untuk alasan sisa) */
  readonly guruMengawas: Uint8Array[];
  /** sel ruang yang dikunci kegiatan (untuk alasan sisa) */
  readonly ruangKunci: Uint8Array[];
  /** [rombel][hari] = 1 bila rombel belajar tanpa ruang pada hari itu (PJJ) */
  readonly tanpaRuang: Uint8Array[];
  readonly bersama: boolean[];
  readonly kodeRuang: string[];
  readonly ruangIds: string[];
  readonly rombelKode: string[];
  readonly guruKode: string[];
  readonly tetap: Slot[] = [];
  readonly peringatan: string[] = [];
  jpTetap = 0;
  total = 0;
  readonly kedalaman: number;
  readonly biayaCadangan: number;
  readonly biayaGeser: number;
  readonly biayaGantiRuangAwal: number;
  readonly pref: PreferensiSusun;
  /** menit selesai tiap jam KBM (indeks 1..) per hari */
  readonly selesaiJam: number[][];
  readonly batasPagiMenit: number;

  /** jumlah hari kerja per pekan (dari panjang skemaPerHari) */
  readonly hari: number;

  constructor(readonly p: Proyek, opsi: OpsiSusun) {
    this.hari = opsi.skemaPerHari.length || 5;
    this.kedalaman = Math.max(1, Math.floor(opsi.kedalaman ?? 1));
    this.biayaCadangan = opsi.biayaRuangCadangan ?? BIAYA_RUANG_CADANGAN;
    this.biayaGeser = opsi.biayaGeser ?? BIAYA_GESER_AWAL;
    this.biayaGantiRuangAwal = Math.round(this.biayaGeser * (BIAYA_GANTI_RUANG_AWAL / BIAYA_GESER_AWAL));
    this.pref = preferensiEfektif(opsi.preferensi ?? p.preferensiSusun);
    this.batasPagiMenit = keMenit(this.pref.batasPagi);
    const HARI = this.hari;
    const skemaById = new Map(p.skema.map((s) => [s.id, s]));
    this.cap = opsi.skemaPerHari.map((id) => {
      const s = id ? skemaById.get(id) : undefined;
      return s ? Math.min(kapasitasKbm(s), LEBAR - 2) : 0;
    });
    this.selesaiJam = opsi.skemaPerHari.map((id) => {
      const s = id ? skemaById.get(id) : undefined;
      const hasil: number[] = [0];
      for (const b of s ? hitungSkema(s) : []) if (b.nomorKbm !== null && b.nomorKbm > 0) hasil[b.nomorKbm] = keMenit(b.selesai);
      return hasil;
    });
    this.istirahat = opsi.skemaPerHari.map((id) => {
      const s = id ? skemaById.get(id) : undefined;
      const hasil = new Set<number>();
      let n = 0;
      for (const b of s?.baris ?? []) {
        if (b.tipe === 'kbm') n += 1;
        else if (b.tipe === 'istirahat' && n > 0) hasil.add(n);
      }
      return hasil;
    });
    const guruIdx = new Map(p.master.guru.map((g, i) => [g.id, i]));
    const rombelIdx = new Map(p.master.rombel.map((r, i) => [r.id, i]));
    const ruangIdx = new Map(p.master.ruang.map((r, i) => [r.id, i]));
    this.ruangIds = p.master.ruang.map((r) => r.id);
    this.kodeRuang = p.master.ruang.map((r) => r.kode);
    this.rombelKode = p.master.rombel.map((r) => r.kode);
    this.guruKode = p.master.guru.map((g) => g.kode);
    this.bersama = p.master.ruang.map((r) => !!r.bersama);
    const baru = (n: number) => Array.from({ length: n }, () => new Int32Array(HARI * LEBAR).fill(-1));
    this.guruOcc = baru(p.master.guru.length);
    this.rombelOcc = baru(p.master.rombel.length);
    this.rombelRuang = baru(p.master.rombel.length);
    this.rombelTerikat = p.master.rombel.map(() => new Uint8Array(HARI * LEBAR));
    this.rombelKej = p.master.rombel.map(() => new Uint8Array(HARI * LEBAR));
    this.rombelKejRuang = baru(p.master.rombel.length);
    this.ruangTeori = p.master.ruang.map((r) => r.jenis === 'teori');
    this.ruangOcc = baru(p.master.ruang.length);
    this.guruTutup = p.master.guru.map(() => new Uint8Array(HARI * LEBAR));
    this.guruMengawas = p.master.guru.map(() => new Uint8Array(HARI * LEBAR));
    this.ruangKunci = p.master.ruang.map(() => new Uint8Array(HARI * LEBAR));
    this.tanpaRuang = p.master.rombel.map(() => new Uint8Array(HARI));
    for (const t of opsi.aturan?.tanpaRuang ?? []) {
      const r = rombelIdx.get(t.rombelId);
      if (r !== undefined && t.hari >= 0 && t.hari < HARI) (this.tanpaRuang[r] as Uint8Array)[t.hari] = 1;
    }
    for (const a of p.aturan) {
      if (a.jenis !== 'guruTidakTersedia') continue;
      const g = guruIdx.get(a.guruId);
      if (g === undefined || a.hari < 0 || a.hari >= HARI) continue;
      const jams = a.jam.length ? a.jam : Array.from({ length: LEBAR }, (_, i) => i);
      for (const j of jams) if (j >= 0 && j < LEBAR) (this.guruTutup[g] as Uint8Array)[a.hari * LEBAR + j] = 1;
    }

    for (const k of opsi.aturan?.kunci ?? []) {
      const u = ruangIdx.get(k.ruangId);
      if (u === undefined || k.hari < 0 || k.hari >= HARI) continue;
      const jams = k.jam ?? Array.from({ length: LEBAR }, (_, i) => i);
      for (const j of jams) {
        if (j < 0 || j >= LEBAR) continue;
        (this.ruangOcc[u] as Int32Array)[k.hari * LEBAR + j] = -2;
        (this.ruangKunci[u] as Uint8Array)[k.hari * LEBAR + j] = 1;
      }
    }
    for (const t of opsi.aturan?.pengawas ?? []) {
      const g = guruIdx.get(t.guruId);
      if (g === undefined || t.hari < 0 || t.hari >= HARI) continue;
      for (const j of t.jam) {
        if (j < 0 || j >= LEBAR) continue;
        (this.guruTutup[g] as Uint8Array)[t.hari * LEBAR + j] = 1;
        (this.guruMengawas[g] as Uint8Array)[t.hari * LEBAR + j] = 1;
      }
    }

    // slot tetap menempati sumber daya lebih dulu
    const bebanById = new Map(p.beban.map((b) => [b.id, b]));
    const mapelById = new Map(p.master.mapel.map((m) => [m.id, m]));
    const bebanKejuruan = (b: Beban): boolean => {
      const m = mapelById.get(b.mapelId);
      return !!m && kategoriKejuruan(kategoriMapel(m, p.master.mapel), this.pref.kategoriKejuruan);
    };
    const sudah = new Map<string, number>();
    for (const s of opsi.tetap ?? []) {
      const b = bebanById.get(s.bebanId);
      if (!b || b.nonTatapMuka || s.hari < 0 || s.hari >= HARI || s.jam < 1 || s.jam >= LEBAR) continue;
      const g = [b.guruId, ...b.timGuruIds].map((x) => guruIdx.get(x)).filter((x): x is number => x !== undefined);
      const r = rombelIdx.get(b.rombelId);
      const u = ruangIdx.get(s.ruangId);
      const k = s.hari * LEBAR + s.jam;
      for (const gi of g) (this.guruOcc[gi] as Int32Array)[k] = -2;
      if (r !== undefined) {
        (this.rombelOcc[r] as Int32Array)[k] = -2;
        const kej = bebanKejuruan(b);
        (this.rombelKej[r] as Uint8Array)[k] = kej ? 1 : 2;
        if (kej && u !== undefined) (this.rombelKejRuang[r] as Int32Array)[k] = u;
      }
      if (u !== undefined && !this.bersama[u]) (this.ruangOcc[u] as Int32Array)[k] = -2;
      this.tetap.push(s);
      sudah.set(b.id, (sudah.get(b.id) ?? 0) + 1);
    }
    this.jpTetap = this.tetap.length;

    // jadwal awal: pertemuan berurutan per beban (hanya beban tanpa slot tetap)
    const awalPerBeban = new Map<string, { h: number; m: number; size: number; r: string }[]>();
    {
      const per = new Map<string, Slot[]>();
      for (const sl of opsi.awal ?? []) {
        if (sl.hari < 0 || sl.hari >= HARI || sl.jam < 1 || sl.jam >= LEBAR) continue;
        const l = per.get(sl.bebanId);
        if (l) l.push(sl);
        else per.set(sl.bebanId, [sl]);
      }
      for (const [bid, l] of per) {
        const runs: { h: number; m: number; size: number; r: string }[] = [];
        l.sort((a, b) => a.hari - b.hari || a.jam - b.jam);
        for (const sl of l) {
          const akhir = runs[runs.length - 1];
          // pertemuan berurutan di ruang yang sama = satu pertemuan
          if (akhir && akhir.h === sl.hari && akhir.m + akhir.size === sl.jam && akhir.r === sl.ruangId) akhir.size += 1;
          else runs.push({ h: sl.hari, m: sl.jam, size: 1, r: sl.ruangId });
        }
        awalPerBeban.set(bid, runs);
      }
    }

    // unit: kelompok paralel di rombel yang sama dijadikan satu
    const kelompok = new Map<string, Beban[]>();
    for (const b of p.beban) {
      if (b.nonTatapMuka || b.jp <= 0) continue;
      const kunci = b.paralel ? `p|${b.rombelId}|${b.paralel}` : `b|${b.id}`;
      const l = kelompok.get(kunci);
      if (l) l.push(b);
      else kelompok.set(kunci, [b]);
    }
    const aktif = p.master.ruang.map((r, i) => ({ r, i })).filter((x) => ruangDijadwalkan(x.r));
    // kelompok paralel yang sebagian anggotanya sudah punya slot tetap dipecah per beban (sisa JP tiap anggota bisa berbeda)
    const daftarKelompok: Beban[][] = [];
    for (const l of kelompok.values()) {
      if (l.length > 1 && l.some((b) => sudah.has(b.id))) for (const b of l) daftarKelompok.push([b]);
      else daftarKelompok.push(l);
    }
    const homeLain = new Set<number>();
    for (const rid of Object.values(opsi.ruangKelas ?? {})) { const ix = ruangIdx.get(rid); if (ix !== undefined) homeLain.add(ix); }
    for (const anggotaB of daftarKelompok) {
      const rb = rombelIdx.get((anggotaB[0] as Beban).rombelId);
      if (rb === undefined) continue;
      const anggota: Anggota[] = anggotaB.map((beban, ia) => {
        const dilarang = ruangDilarang(p, beban);
        const mapel = p.master.mapel.find((m) => m.id === beban.mapelId);
        const urut = mapel?.jenisRuang?.length ? mapel.jenisRuang : JENIS_RUANG_BAWAAN;
        const jenisIds = urut.flatMap((j) => aktif.filter((x) => x.r.jenis === j).map((x) => x.r.id));
        // ruang Cadangan (aturan kelas, mapel, atau guru) keluar dari pilihan utama dan baru dipakai bila pilihan utama penuh;
        // ruang prioritas yang disebut sendiri oleh beban/aturan mapel tetap prioritas walau kelasnya menandai ruang itu Cadangan
        const cadB = new Set(opsi.cadanganBeban?.[beban.id] ?? []);
        const cadK = new Set((opsi.aksesCadangan?.[beban.rombelId] ?? []).filter((id) => !beban.ruangPrioritas.includes(id)));
        const utama = [...(beban.ruangPrioritas.length ? beban.ruangPrioritas : jenisIds), ...(opsi.aksesBoleh?.[beban.rombelId] ?? [])].filter((id) => !cadB.has(id) && !cadK.has(id));
        const lunak = !!opsi.prioritasLunak && beban.ruangPrioritas.length > 0;
        const ambil = (ids: string[]) => [...new Set(ids)].filter((id) => ruangIdx.has(id) && !dilarang.has(id)).map((id) => ruangIdx.get(id) as number);
        const calonUtama = ambil(utama);
        const cadanganAkses = ambil([...cadK, ...cadB]).filter((r) => !calonUtama.includes(r));
        const calonDasar = lunak ? [...calonUtama, ...ambil(jenisIds.filter((id) => !cadB.has(id) && !cadK.has(id))).filter((r) => !calonUtama.includes(r))] : calonUtama;
        const calon = [...calonDasar, ...cadanganAkses.filter((r) => !calonDasar.includes(r))];
        // ruang tetap kelas: semua mapel kelas ini di satu ruang (mapel lapangan dikecualikan; ruang yang dilarang bagi beban ini diabaikan)
        const rumah = opsi.ruangKelas?.[beban.rombelId];
        const rumahIdx = rumah && !dilarang.has(rumah) ? ruangIdx.get(rumah) : undefined;
        if (rumahIdx !== undefined && ia === 0 && p.master.ruang.length > 0 && urut[0] !== 'lapangan') {
          const terikatB = beban.ruangPrioritas.length > 0 || !urut.includes('teori');
          if ((opsi.ruangKelasMutlak ?? true) || !terikatB) return { beban, calon: [rumahIdx], prio: 1, rumah: true };
        }
        // ruang tetap kelas lain dicadangkan: kelas yang bukan pemiliknya baru memakainya sebagai pilihan terakhir (sisa setelah pemilik terpenuhi)
        let utamaAkhir = calonUtama;
        let calonAkhir = calon;
        if (homeLain.size) {
          const milikLain = (r: number) => homeLain.has(r) && !(rumah && ruangIdx.get(rumah) === r);
          const bebas = calonUtama.filter((r) => !milikLain(r));
          if (bebas.length) {
            const geser = calonUtama.filter(milikLain);
            utamaAkhir = bebas;
            calonAkhir = [...bebas, ...calon.filter((r) => !calonUtama.includes(r) && !milikLain(r)), ...geser, ...calon.filter((r) => !calonUtama.includes(r) && milikLain(r))];
          }
        }
        return { beban, calon: p.master.ruang.length === 0 ? [-1] : calonAkhir, prio: p.master.ruang.length === 0 ? 1 : utamaAkhir.length, larang: new Set([...dilarang].map((id) => ruangIdx.get(id)).filter((x): x is number => x !== undefined)), cadangan: new Set(cadanganAkses) };
      });
      const guru = [...new Set(anggotaB.flatMap((b) => [b.guruId, ...b.timGuruIds]).map((x) => guruIdx.get(x)).filter((x): x is number => x !== undefined))];
      const sisaJp = Math.max(0, Math.max(...anggotaB.map((b) => b.jp - (sudah.get(b.id) ?? 0))));
      const mapelDari = (b: Beban) => p.master.mapel.find((m) => m.id === b.mapelId);
      const indukDari = (b: Beban) => {
        const m = mapelDari(b);
        return (m?.induk ? p.master.mapel.find((x) => x.id === m.induk) : undefined) ?? m;
      };
      const kodePagi = new Set(this.pref.kodeMapelPagi);
      const pagi = this.pref.mapelPagi > 0 && anggotaB.some((b) => kodePagi.has(mapelDari(b)?.kode ?? '') || kodePagi.has(indukDari(b)?.kode ?? ''));
      const terikat = anggotaB.some((b) => {
        if (b.ruangPrioritas.length > 0) return true;
        const urutB = mapelDari(b)?.jenisRuang?.length ? (mapelDari(b)?.jenisRuang ?? []) : JENIS_RUANG_BAWAAN;
        return !urutB.includes('teori');
      });
      const unit: Unit = { id: this.units.length, anggota, rombel: rb, guru, jp: sisaJp, bebanIds: anggotaB.map((b) => b.id), kunciMapel: `${rb}|${indukDari(anggotaB[0] as Beban)?.id ?? (anggotaB[0] as Beban).mapelId}`, pagi, terikat, kejuruan: anggotaB.some(bebanKejuruan), polaManual: false };
      this.units.push(unit);
      this.total += anggotaB.reduce((a, b) => a + b.jp, 0);
      if (sisaJp > 0) {
        const pola = anggotaB.length === 1 && !(sudah.get((anggotaB[0] as Beban).id)) ? (anggotaB[0] as Beban).pola : undefined;
        unit.polaManual = !!pola?.length && pola.reduce((x, y) => x + y, 0) === sisaJp;
        const runs = anggotaB.some((b) => sudah.has(b.id)) ? [] : awalPerBeban.get((anggotaB[0] as Beban).id) ?? [];
        let sisaPecah = sisaJp;
        for (const r of runs) {
          if (sisaPecah <= 0) break;
          const size = Math.min(r.size, sisaPecah);
          this.chunkBaru(unit, size).awal = { h: r.h, m: r.m, r: ruangIdx.get(r.r) ?? -1 };
          sisaPecah -= size;
        }
        // hari kejuruan utuh: mapel kejuruan tanpa pola dipecah per hari penuh (mis. 10 JP = satu hari), sisanya satu pertemuan
        const hariPenuh = Math.max(0, ...this.cap);
        const perHari = !pola && !runs.length && unit.kejuruan && this.pref.hariKejuruan > 0 && hariPenuh > 0;
        if (sisaPecah > 0) for (const size of perHari ? pecahPerHari(sisaPecah, hariPenuh) : pecahJp(sisaPecah, runs.length ? undefined : pola)) this.chunkBaru(unit, size);
      }
    }
    // peringatan kapasitas
    const kapPekan = this.cap.reduce((a, b) => a + b, 0);
    p.master.rombel.forEach((r) => {
      const butuh = jpRombel(p.beban.filter((b) => b.rombelId === r.id && !b.nonTatapMuka));
      if (butuh > kapPekan) this.peringatan.push(`${r.kode} butuh ${butuh} JP per pekan, kapasitas pekan ini ${kapPekan} JP: ${butuh - kapPekan} JP pasti tidak muat.`);
    });
    const guruJp = new Map<string, number>();
    for (const b of p.beban) if (!b.nonTatapMuka) for (const g of [b.guruId, ...b.timGuruIds]) guruJp.set(g, (guruJp.get(g) ?? 0) + b.jp);
    for (const g of p.master.guru) {
      const n = guruJp.get(g.id) ?? 0;
      if (n > kapPekan) this.peringatan.push(`Guru ${g.kode} mengajar ${n} JP per pekan, melebihi kapasitas ${kapPekan} JP.`);
    }
    this.terapkanAwal();
  }

  /** Menempatkan tiap pertemuan di posisi jadwal awalnya bila masih sah; yang tidak sah dibiarkan belum tertempatkan. */
  terapkanAwal(): void {
    for (const c of this.chunks) {
      if (!c.awal || c.hari >= 0) continue;
      const r = this.muat(c, c.awal.h, c.awal.m);
      if (r) this.pasang(c, c.awal.h, c.awal.m, r);
    }
  }

  chunkBaru(unit: Unit, size: number): Chunk {
    const c: Chunk = { id: this.cacahChunk++, unit, size, hari: -1, mulai: 0, ruang: [] };
    this.chunks.push(c);
    return c;
  }

  // ------------------------------------------------------------ pemeriksaan & pemasangan
  /** Ruang untuk tiap anggota bila chunk muat di (hari, mulai); null bila tidak muat. `sebab` diisi alasan pertama yang gagal. */
  muat(c: Chunk, hari: number, mulai: number, sebab?: { v: string }): number[] | null {
    if (mulai < 1 || mulai + c.size - 1 > (this.cap[hari] ?? 0)) {
      if (sebab) sebab.v = 'kapasitas';
      return null;
    }
    const u = c.unit;
    const k0 = hari * LEBAR + mulai;
    const ro = this.rombelOcc[u.rombel] as Int32Array;
    for (let j = 0; j < c.size; j++) {
      if ((ro[k0 + j] as number) !== -1) {
        if (sebab) sebab.v = 'rombel';
        return null;
      }
    }
    for (const g of u.guru) {
      const go = this.guruOcc[g] as Int32Array;
      const gt = this.guruTutup[g] as Uint8Array;
      for (let j = 0; j < c.size; j++) {
        if (gt[k0 + j]) {
          if (sebab) sebab.v = 'tutup';
          return null;
        }
        if ((go[k0 + j] as number) !== -1) {
          if (sebab) sebab.v = 'guru';
          return null;
        }
      }
    }
    if ((this.tanpaRuang[u.rombel] as Uint8Array)[hari]) return u.anggota.map(() => -1);
    const dipakai = new Set<number>();
    const hasil: number[] = [];
    for (const [ia, a] of u.anggota.entries()) {
      let dapat = -2;
      // ruang semula lebih dulu (jadwal awal): perpindahan ruang diminimalkan
      const pref: number[] = [];
      if (ia === 0 && c.awal?.r !== undefined && c.awal.r >= 0 && a.calon.includes(c.awal.r)) pref.push(c.awal.r);
      // hari kejuruan utuh: mapel teori menumpang ruang kejuruan kelas pada hari yang sebagian besar kejuruan; selain itu ruang teori
      let calonA = a.calon;
      if (ia === 0 && this.pref.hariKejuruan > 0 && !u.kejuruan && !a.rumah) {
        if (this.hariDominanKejuruan(u.rombel, hari)) {
          for (const r of this.ruangKejuruanHari(u.rombel, hari)) if (!a.larang?.has(r) && !a.cadangan?.has(r) && !pref.includes(r)) pref.push(r);
        } else if (a.calon.some((r) => r >= 0 && this.ruangTeori[r])) {
          calonA = [...a.calon.filter((r) => r >= 0 && this.ruangTeori[r]), ...a.calon.filter((r) => !(r >= 0 && this.ruangTeori[r]))];
        }
      }
      // ruang yang sudah dipakai kelas ini hari itu (satu kelas satu ruang seharian) dicoba lebih dulu untuk mapel yang tidak terikat ruang
      if (ia === 0 && this.pref.ruangTetap > 0 && !u.terikat) {
        for (const r of this.ruangHariKelas(u.rombel, hari)) if (a.calon.includes(r) && !a.cadangan?.has(r) && !pref.includes(r) && !this.teoriDiLuarHariKejuruan(u, hari, r)) pref.push(r);
      }
      // ruang yang sama dengan jam sebelum/sesudahnya (kelas tidak berpindah ruang) lebih dulu dicoba
      if (ia === 0 && this.pref.gantiRuang > 0) {
        const rr = this.rombelRuang[u.rombel] as Int32Array;
        for (const r of [rr[k0 - 1], rr[k0 + c.size]]) if (r !== undefined && r >= 0 && a.calon.includes(r) && !a.cadangan?.has(r) && !pref.includes(r) && !this.teoriDiLuarHariKejuruan(u, hari, r)) pref.push(r);
      }
      for (const r of [...pref, ...calonA]) {
        if (r === -1) {
          dapat = -1;
          break;
        }
        if (dipakai.has(r)) continue;
        if (!this.bersama[r]) {
          const oc = this.ruangOcc[r] as Int32Array;
          let ok = true;
          for (let j = 0; j < c.size; j++) if ((oc[k0 + j] as number) !== -1) { ok = false; break; }
          if (!ok) continue;
        }
        dapat = r;
        break;
      }
      if (dapat === -2) {
        if (sebab) sebab.v = 'ruang';
        return null;
      }
      if (dapat >= 0) dipakai.add(dapat);
      hasil.push(dapat);
    }
    return hasil;
  }

  pasang(c: Chunk, hari: number, mulai: number, ruang: number[]): void {
    c.hari = hari;
    c.mulai = mulai;
    c.ruang = ruang;
    const k0 = hari * LEBAR + mulai;
    for (let j = 0; j < c.size; j++) {
      (this.rombelOcc[c.unit.rombel] as Int32Array)[k0 + j] = c.id;
      (this.rombelRuang[c.unit.rombel] as Int32Array)[k0 + j] = ruang[0] ?? -1;
      (this.rombelTerikat[c.unit.rombel] as Uint8Array)[k0 + j] = c.unit.terikat ? 1 : 0;
      (this.rombelKej[c.unit.rombel] as Uint8Array)[k0 + j] = c.unit.kejuruan ? 1 : 2;
      (this.rombelKejRuang[c.unit.rombel] as Int32Array)[k0 + j] = c.unit.kejuruan ? (ruang[0] ?? -1) : -1;
      for (const g of c.unit.guru) (this.guruOcc[g] as Int32Array)[k0 + j] = c.id;
      for (const r of ruang) if (r >= 0 && !this.bersama[r]) (this.ruangOcc[r] as Int32Array)[k0 + j] = c.id;
    }
  }

  lepas(c: Chunk): void {
    if (c.hari < 0) return;
    const k0 = c.hari * LEBAR + c.mulai;
    for (let j = 0; j < c.size; j++) {
      (this.rombelOcc[c.unit.rombel] as Int32Array)[k0 + j] = -1;
      (this.rombelRuang[c.unit.rombel] as Int32Array)[k0 + j] = -1;
      (this.rombelTerikat[c.unit.rombel] as Uint8Array)[k0 + j] = 0;
      (this.rombelKej[c.unit.rombel] as Uint8Array)[k0 + j] = 0;
      (this.rombelKejRuang[c.unit.rombel] as Int32Array)[k0 + j] = -1;
      for (const g of c.unit.guru) (this.guruOcc[g] as Int32Array)[k0 + j] = -1;
      for (const r of c.ruang) if (r >= 0 && !this.bersama[r]) (this.ruangOcc[r] as Int32Array)[k0 + j] = -1;
    }
    c.hari = -1;
  }

  // ------------------------------------------------------------ biaya lunak
  private lubang(occ: Int32Array, hari: number): number {
    let min = -1;
    let max = -1;
    let n = 0;
    for (let j = 1; j < LEBAR; j++) {
      if ((occ[hari * LEBAR + j] as number) !== -1) {
        if (min < 0) min = j;
        max = j;
        n += 1;
      }
    }
    return n === 0 ? 0 : max - min + 1 - n;
  }
  private awal(occ: Int32Array, hari: number): number {
    for (let j = 1; j < LEBAR; j++) if ((occ[hari * LEBAR + j] as number) !== -1) return j - 1;
    return 0;
  }
  private muatanGuru(occ: Int32Array, hari: number): number {
    let n = 0;
    for (let j = 1; j < LEBAR; j++) if ((occ[hari * LEBAR + j] as number) !== -1) n += 1;
    return n;
  }
  biayaHari(unit: Unit, hari: number): number {
    return this.biayaRombelHari(unit.rombel, hari) + unit.guru.reduce((a, g) => a + this.biayaGuruHari(this.guruOcc[g] as Int32Array, hari), 0);
  }
  private biayaRombelHari(ri: number, hari: number): number {
    const ro = this.rombelOcc[ri] as Int32Array;
    return this.lubang(ro, hari) * this.pref.lubangRombel + this.awal(ro, hari) * this.pref.kelasMulaiAwal + this.gantiRuangHari(ri, hari) * this.pref.gantiRuang + this.ruangTambahanHari(ri, hari) * this.pref.ruangTetap + this.campuranKejuruan(ri, hari) * this.pref.hariKejuruan;
  }
  /**
   * Ukuran campuran hari kelas: (JP kejuruan × JP lain atau kosong) / 10, 0 bila harinya murni. Bentuk perkalian membuat tiap JP yang pindah
   * ke hari sejenisnya selalu menurunkan biaya, sehingga perbaikan acak bisa mengumpulkan hari kejuruan sedikit demi sedikit.
   */
  private campuranKejuruan(ri: number, hari: number): number {
    if (this.pref.hariKejuruan <= 0) return 0;
    const [k, n] = this.hitungKejuruan(ri, hari);
    // jam yang belum terisi dianggap kelak berisi mapel lain: kejuruan terdorong berkumpul sejak penempatan awal
    const cap = Math.max(this.cap[hari] ?? 0, k + n);
    return (k * Math.max(n, cap - k)) / 10;
  }
  private hitungKejuruan(ri: number, hari: number): [number, number] {
    const kj = this.rombelKej[ri] as Uint8Array;
    let k = 0;
    let n = 0;
    for (let j = 1; j < LEBAR; j++) {
      const v = kj[hari * LEBAR + j] as number;
      if (v === 1) k += 1;
      else if (v === 2) n += 1;
    }
    return [k, n];
  }
  /** Hari kelas yang sebagian besar (lebih dari separuh JP terisi) mapel kejuruan. */
  hariDominanKejuruan(ri: number, hari: number): boolean {
    const [k, n] = this.hitungKejuruan(ri, hari);
    return k > 0 && k > n;
  }
  /** Ruang yang dipakai mapel kejuruan kelas pada hari itu, yang paling sering lebih dulu. */
  private ruangKejuruanHari(ri: number, hari: number): number[] {
    const rr = this.rombelKejRuang[ri] as Int32Array;
    const hitung = new Map<number, number>();
    for (let j = 1; j < LEBAR; j++) {
      const r = rr[hari * LEBAR + j] as number;
      if (r >= 0) hitung.set(r, (hitung.get(r) ?? 0) + 1);
    }
    return [...hitung.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }
  /** Mapel non-kejuruan di ruang bukan teori pada hari yang tidak dominan kejuruan (dihindari bila hari kejuruan utuh aktif). */
  private teoriDiLuarHariKejuruan(u: Unit, hari: number, r: number): boolean {
    return this.pref.hariKejuruan > 0 && !u.kejuruan && r >= 0 && !this.ruangTeori[r] && !this.hariDominanKejuruan(u.rombel, hari);
  }
  /**
   * Ruang tambahan yang dipakai kelas pada hari itu: jumlah ruang berbeda dikurangi ruang yang memang tak terhindarkan
   * (ruang mapel terikat; minimal satu). Mapel terikat tidak dihukum, mapel biasa diusahakan di ruang yang sama sepanjang hari.
   */
  private ruangTambahanHari(ri: number, hari: number): number {
    if (this.pref.ruangTetap <= 0) return 0;
    const rr = this.rombelRuang[ri] as Int32Array;
    const tk = this.rombelTerikat[ri] as Uint8Array;
    const semua = new Set<number>();
    const terikat = new Set<number>();
    for (let j = 1; j < LEBAR; j++) {
      const r = rr[hari * LEBAR + j] as number;
      if (r < 0) continue;
      semua.add(r);
      if (tk[hari * LEBAR + j]) terikat.add(r);
    }
    return Math.max(0, semua.size - Math.max(1, terikat.size));
  }
  /** Ruang yang sudah dipakai kelas pada hari itu, ruang mapel terikat lebih dulu lalu yang paling sering. */
  private ruangHariKelas(ri: number, hari: number): number[] {
    const rr = this.rombelRuang[ri] as Int32Array;
    const tk = this.rombelTerikat[ri] as Uint8Array;
    const hitung = new Map<number, number>();
    for (let j = 1; j < LEBAR; j++) {
      const r = rr[hari * LEBAR + j] as number;
      if (r < 0) continue;
      hitung.set(r, (hitung.get(r) ?? 0) + (tk[hari * LEBAR + j] ? 1000 : 1));
    }
    return [...hitung.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }
  /**
   * Merapikan ruang tanpa mengubah waktu: untuk tiap kelas dan hari yang memakai ruang tambahan, mapel biasa dipindahkan ke satu ruang
   * yang kosong pada jam-jam itu (ruang mapel terikat lebih dulu). Tidak pernah melanggar aturan; hanya ruang pilihan utama yang dipakai.
   */
  /**
   * Menukar ruang dua kelas pada jam yang sama (pertemuan sejajar: mulai dan panjangnya sama) bila keduanya jadi lebih jarang
   * berpindah ruang. Mis. kelas A memakai S1 lalu S2, kelas B memakai S2 lalu S1: setelah ditukar keduanya menetap.
   * Hanya ruang pilihan utama masing-masing yang dipakai; waktu tidak berubah, jadi tidak pernah menimbulkan bentrok.
   */
  tukarRuangAntarKelas(): void {
    if (this.pref.ruangTetap <= 0 && this.pref.gantiRuang <= 0) return;
    const bebas = (c: Chunk) => c.hari >= 0 && !c.unit.terikat && !c.awal && c.unit.anggota.length === 1 && (c.ruang[0] ?? -1) >= 0;
    const boleh = (c: Chunk, r: number) => {
      const a = c.unit.anggota[0] as Anggota;
      const i = a.calon.indexOf(r);
      return i >= 0 && i < a.prio && !this.teoriDiLuarHariKejuruan(c.unit, c.hari, r);
    };
    const nilai = (ri: number, h: number) => this.ruangTambahanHari(ri, h) * this.pref.ruangTetap + this.gantiRuangHari(ri, h) * this.pref.gantiRuang;
    for (let putaran = 0; putaran < 3; putaran++) {
      let berubah = false;
      for (const c of this.chunks) {
        if (!bebas(c)) continue;
        const ri = c.unit.rombel;
        const h = c.hari;
        if (this.ruangTambahanHari(ri, h) <= 0 && this.gantiRuangHari(ri, h) <= 0) continue;
        const rc = c.ruang[0] as number;
        for (const target of this.ruangHariKelas(ri, h)) {
          if (target === rc || this.bersama[target] || !boleh(c, target)) continue;
          const o = this.chunks.find((x) => x !== c && bebas(x) && x.hari === h && x.mulai === c.mulai && x.size === c.size && x.ruang[0] === target && x.unit.rombel !== ri);
          if (!o || !boleh(o, rc)) continue;
          const ro = o.unit.rombel;
          const sebelum = nilai(ri, h) + nilai(ro, h);
          this.lepas(c);
          this.lepas(o);
          this.pasang(c, h, c.mulai, [target]);
          this.pasang(o, h, o.mulai, [rc]);
          if (nilai(ri, h) + nilai(ro, h) < sebelum - 1e-9) {
            berubah = true;
            break;
          }
          this.lepas(c);
          this.lepas(o);
          this.pasang(c, h, c.mulai, [rc]);
          this.pasang(o, h, o.mulai, [target]);
        }
      }
      if (!berubah) break;
    }
  }
  rapikanRuang(): void {
    if (this.pref.ruangTetap <= 0) return;
    for (let putaran = 0; putaran < 3; putaran++) {
      let berubah = false;
      for (let ri = 0; ri < this.rombelOcc.length; ri++) {
        for (let hari = 0; hari < this.hari; hari++) {
          if (this.ruangTambahanHari(ri, hari) <= 0) continue;
          const bebas = this.chunks.filter((c) => c.hari === hari && c.unit.rombel === ri && !c.unit.terikat && !c.awal && c.unit.anggota.length === 1 && (c.ruang[0] ?? -1) >= 0);
          if (!bebas.length) continue;
          const kandidat = new Set<number>(this.ruangHariKelas(ri, hari));
          for (const c of bebas) (c.unit.anggota[0] as Anggota).calon.slice(0, (c.unit.anggota[0] as Anggota).prio).forEach((r) => r >= 0 && kandidat.add(r));
          const awalRuang = bebas.map((c) => c.ruang[0] as number);
          const pindahKe = (r: number): number => {
            let n = 0;
            for (const c of bebas) {
              const a = c.unit.anggota[0] as Anggota;
              if ((c.ruang[0] as number) === r) continue;
              const idx = a.calon.indexOf(r);
              if (idx < 0 || idx >= a.prio) continue;
              if (this.teoriDiLuarHariKejuruan(c.unit, hari, r)) continue;
              const k0 = c.hari * LEBAR + c.mulai;
              if (!this.bersama[r]) {
                const oc = this.ruangOcc[r] as Int32Array;
                let ok = true;
                for (let j = 0; j < c.size; j++) if ((oc[k0 + j] as number) !== -1) { ok = false; break; }
                if (!ok) continue;
              }
              const mulai = c.mulai;
              this.lepas(c);
              this.pasang(c, hari, mulai, [r]);
              n += 1;
            }
            return n;
          };
          const pulihkan = () => {
            bebas.forEach((c, i) => {
              if ((c.ruang[0] as number) === awalRuang[i]) return;
              const mulai = c.mulai;
              this.lepas(c);
              this.pasang(c, hari, mulai, [awalRuang[i] as number]);
            });
          };
          let terbaik = { r: -1, nilai: this.ruangTambahanHari(ri, hari) };
          for (const r of [...kandidat].slice(0, 14)) {
            pindahKe(r);
            const nilai = this.ruangTambahanHari(ri, hari);
            if (nilai < terbaik.nilai) terbaik = { r, nilai };
            pulihkan();
          }
          if (terbaik.r >= 0) {
            pindahKe(terbaik.r);
            berubah = true;
          }
        }
      }
      if (!berubah) break;
    }
  }
  /** Nilai ruang satu kelas pada satu hari: ruang tambahan (di luar ruang mapel terikat) dan banyaknya pindah ruang. */
  private nilaiRuangHari(ri: number, h: number): number {
    return this.ruangTambahanHari(ri, h) * this.pref.ruangTetap + this.gantiRuangHari(ri, h) * this.pref.gantiRuang;
  }
  /** Chunk yang ruangnya boleh diganti tanpa mengubah waktu: mapel tidak terikat ruang, satu anggota, sudah punya ruang. */
  private ruangLentur(c: Chunk): boolean {
    return c.hari >= 0 && !c.unit.terikat && c.unit.anggota.length === 1 && (c.ruang[0] ?? -1) >= 0 && !(c.unit.anggota[0] as Anggota).rumah;
  }
  /** Ruang r termasuk pilihan utama chunk (bukan cadangan) dan tidak melanggar hari kejuruan utuh. */
  private bolehRuang(c: Chunk, r: number, ia = 0): boolean {
    const a = c.unit.anggota[ia] as Anggota;
    const i = a.calon.indexOf(r);
    return i >= 0 && i < a.prio && !(ia === 0 && this.teoriDiLuarHariKejuruan(c.unit, c.hari, r));
  }
  /** Chunk lain yang menempati ruang r selama jam-jam chunk c (tanpa c sendiri); null bila ada sel terkunci/tetap. */
  private penghuniRuang(r: number, hari: number, mulai: number, size: number, peta: Map<number, Chunk>, kecuali?: Chunk): Chunk[] | null {
    if (this.bersama[r]) return [];
    const oc = this.ruangOcc[r] as Int32Array;
    const hasil = new Set<Chunk>();
    for (let j = 0; j < size; j++) {
      const id = oc[hari * LEBAR + mulai + j] as number;
      if (id === -1 || (kecuali && id === kecuali.id)) continue;
      const o = peta.get(id);
      if (!o) return null;
      hasil.add(o);
    }
    return [...hasil];
  }
  /**
   * Satu kelas satu ruang seharian, ditegakkan sesudah menyusun tanpa mengubah waktu (jadi tidak pernah menimbulkan bentrok):
   * untuk tiap kelas-hari yang masih berpindah ruang, mapel tidak terikat dipindah ke ruang yang paling banyak dipakainya hari itu
   * (atau ruang pilihan utama lain). Bila ruang itu sedang dipakai kelas lain, kelas lain itu digeser ke ruang pilihan utama lain
   * yang kosong. Diterima hanya bila jumlah ruang tambahan dan pindah ruang semua kelas yang tersentuh berkurang. Mapel kelompok
   * paralel ditukar ruangnya antaranggota agar anggota pertama (ruang yang tercatat untuk kelas) memakai ruang kelas hari itu.
   * Berlaku juga untuk jadwal awal (mode Pertahankan): hanya ruangnya yang berubah.
   */
  satukanRuang(): void {
    if (this.pref.ruangTetap <= 0 && this.pref.gantiRuang <= 0) return;
    const peta = new Map(this.chunks.map((c) => [c.id, c]));
    const pindah = (c: Chunk, ruang: number[], log: { c: Chunk; r: number[] }[]) => {
      log.push({ c, r: [...c.ruang] });
      const h = c.hari;
      const m = c.mulai;
      this.lepas(c);
      this.pasang(c, h, m, ruang);
    };
    const urungkan = (log: { c: Chunk; r: number[] }[]) => {
      for (let i = log.length - 1; i >= 0; i--) {
        const { c, r } = log[i] as { c: Chunk; r: number[] };
        const h = c.hari;
        const m = c.mulai;
        this.lepas(c);
        this.pasang(c, h, m, r);
      }
    };
    for (let putaran = 0; putaran < 4; putaran++) {
      let berubah = false;
      for (let ri = 0; ri < this.rombelOcc.length; ri++) {
        for (let h = 0; h < this.hari; h++) {
          if (this.nilaiRuangHari(ri, h) <= 0) continue;
          const milik = this.chunks.filter((c) => c.hari === h && c.unit.rombel === ri && !c.unit.terikat && (c.ruang[0] ?? -1) >= 0);
          // kandidat ruang: yang sudah dipakai kelas hari itu (paling sering dulu), lalu pilihan utama bersama mapel-mapelnya
          const kandidat: number[] = [];
          for (const r of this.ruangHariKelas(ri, h)) if (!kandidat.includes(r)) kandidat.push(r);
          const lentur = milik.filter((c) => this.ruangLentur(c));
          for (const c of lentur) for (const r of (c.unit.anggota[0] as Anggota).calon.slice(0, (c.unit.anggota[0] as Anggota).prio)) if (r >= 0 && !kandidat.includes(r) && lentur.every((x) => this.bolehRuang(x, r))) kandidat.push(r);
          let terbaik: { log: { c: Chunk; r: number[] }[]; nilai: number } | null = null;
          for (const T of kandidat.slice(0, 16)) {
            const log: { c: Chunk; r: number[] }[] = [];
            const tersentuh = new Set<number>([ri]);
            const sebelum = new Map<number, number>([[ri, this.nilaiRuangHari(ri, h)]]);
            const catat = (rj: number) => { if (!sebelum.has(rj)) sebelum.set(rj, this.nilaiRuangHari(rj, h)); tersentuh.add(rj); };
            for (const x of milik) {
              if ((x.ruang[0] ?? -1) === T) continue;
              if (x.unit.anggota.length > 1) {
                // kelompok paralel: tukar ruang antaranggota, atau pindahkan anggota pertama ke T bila kosong
                const a0 = x.unit.anggota[0] as Anggota;
                if (!a0.calon.includes(T)) continue;
                const j = x.ruang.indexOf(T);
                if (j > 0) {
                  const aj = x.unit.anggota[j] as Anggota;
                  if (!aj.calon.includes(x.ruang[0] as number)) continue;
                  const baru = [...x.ruang];
                  baru[j] = x.ruang[0] as number;
                  baru[0] = T;
                  pindah(x, baru, log);
                } else if ((this.penghuniRuang(T, h, x.mulai, x.size, peta)?.length ?? 1) === 0) {
                  pindah(x, [T, ...x.ruang.slice(1)], log);
                }
                continue;
              }
              if (!this.ruangLentur(x) || !this.bolehRuang(x, T)) continue;
              const penghuni = this.penghuniRuang(T, h, x.mulai, x.size, peta, x);
              if (!penghuni) continue;
              const panjang = log.length;
              let ok = true;
              for (const y of penghuni) {
                if (y.unit.rombel === ri || !this.ruangLentur(y)) { ok = false; break; }
                const rj = y.unit.rombel;
                catat(rj);
                // ruang pengganti bagi kelas lain: pilihan utamanya yang kosong di jam itu, yang paling sedikit menambah pindah ruangnya
                let pilih: { r: number; n: number } | null = null;
                const ay = y.unit.anggota[0] as Anggota;
                for (const R of ay.calon.slice(0, ay.prio)) {
                  if (R < 0 || R === T || R === y.ruang[0] || !this.bolehRuang(y, R)) continue;
                  const ph = this.penghuniRuang(R, h, y.mulai, y.size, peta, y);
                  if (!ph || ph.length) continue;
                  pindah(y, [R], log);
                  const n = this.nilaiRuangHari(rj, h);
                  urungkan(log.splice(log.length - 1, 1));
                  if (!pilih || n < pilih.n) pilih = { r: R, n };
                }
                if (!pilih) { ok = false; break; }
                pindah(y, [pilih.r], log);
              }
              if (!ok) { urungkan(log.splice(panjang)); continue; }
              if ((this.penghuniRuang(T, h, x.mulai, x.size, peta, x)?.length ?? 1) !== 0) { urungkan(log.splice(panjang)); continue; }
              pindah(x, [T], log);
            }
            if (!log.length) continue;
            let selisih = 0;
            for (const rj of tersentuh) selisih += this.nilaiRuangHari(rj, h) - (sebelum.get(rj) ?? 0);
            // jadwal awal (mode Pertahankan): tiap pertemuan yang ruangnya jadi berbeda dari semula berbiaya seperti ganti ruang awal
            for (const c of new Set(log.map((x) => x.c))) {
              const r0 = c.awal?.r;
              if (r0 === undefined || r0 < 0) continue;
              const dulu = log.find((x) => x.c === c)?.r[0];
              if (dulu === r0 && c.ruang[0] !== r0) selisih += this.biayaGantiRuangAwal;
              else if (dulu !== r0 && c.ruang[0] === r0) selisih -= this.biayaGantiRuangAwal;
            }
            if (selisih < -1e-9 && (!terbaik || selisih < terbaik.nilai)) {
              // simpan hasil terbaik: catat ruang akhir lalu kembalikan agar kandidat lain dinilai dari keadaan yang sama
              terbaik = { log: log.map(({ c }) => ({ c, r: [...c.ruang] })), nilai: selisih };
            }
            urungkan(log);
          }
          if (terbaik) {
            const akhir = new Map<Chunk, number[]>();
            for (const { c, r } of terbaik.log) akhir.set(c, r);
            // terapkan dalam dua langkah agar tidak saling menimpa: lepas semua, lalu pasang di ruang akhirnya
            const posisi = [...akhir.keys()].map((c) => ({ c, h: c.hari, m: c.mulai }));
            for (const { c } of posisi) this.lepas(c);
            for (const { c, h: hh, m } of posisi) this.pasang(c, hh, m, akhir.get(c) as number[]);
            berubah = true;
          }
        }
      }
      if (!berubah) break;
    }
    // pertemuan di ruang Cadangan (di luar pilihan utama) pindah ke ruang pilihan utama yang kosong di jam itu, bila kelasnya tidak jadi
    // lebih sering berpindah ruang
    for (const c of this.chunks) {
      if (c.hari < 0 || c.unit.anggota.length !== 1 || (c.unit.anggota[0] as Anggota).rumah) continue;
      const a = c.unit.anggota[0] as Anggota;
      const r0 = c.ruang[0] ?? -1;
      if (r0 < 0 || a.calon.indexOf(r0) < a.prio) continue;
      const ri = c.unit.rombel;
      const h = c.hari;
      const m = c.mulai;
      const awalNilai = this.nilaiRuangHari(ri, h);
      let pilih: { r: number; n: number } | null = null;
      for (const R of a.calon.slice(0, a.prio)) {
        if (R < 0 || !this.bolehRuang(c, R)) continue;
        const ph = this.penghuniRuang(R, h, m, c.size, peta, c);
        if (!ph || ph.length) continue;
        this.lepas(c);
        this.pasang(c, h, m, [R]);
        const n = this.nilaiRuangHari(ri, h);
        this.lepas(c);
        this.pasang(c, h, m, [r0]);
        if (n <= awalNilai + 1e-9 && (!pilih || n < pilih.n)) pilih = { r: R, n };
      }
      if (pilih) {
        this.lepas(c);
        this.pasang(c, h, m, [pilih.r]);
      }
    }
  }
  /** Berapa kali kelas berpindah ruang antara dua jam yang bersebelahan (keduanya berisi pelajaran dengan ruang) pada hari itu. */
  private gantiRuangHari(ri: number, hari: number): number {
    if (this.pref.gantiRuang <= 0) return 0;
    const rr = this.rombelRuang[ri] as Int32Array;
    let n = 0;
    for (let j = 1; j < LEBAR - 1; j++) {
      const a = rr[hari * LEBAR + j] as number;
      const b = rr[hari * LEBAR + j + 1] as number;
      if (a >= 0 && b >= 0 && a !== b) n += 1;
    }
    return n;
  }
  private biayaGuruHari(go: Int32Array, hari: number): number {
    return this.lubang(go, hari) * this.pref.lubangGuru + Math.max(0, this.muatanGuru(go, hari) - this.pref.batasJpGuru) * this.pref.guruPenuh;
  }
  /** Biaya yang melekat pada chunk bila ditaruh di (hari, mulai): terpotong istirahat, sehari dengan pertemuan beban yang sama, jam akhir. */
  biayaChunk(c: Chunk, hari: number, mulai: number): number {
    let b = mulai * 0.1 * this.pref.kelasMulaiAwal;
    if (c.awal && (c.awal.h !== hari || c.awal.m !== mulai)) b += this.biayaGeser;
    const ist = this.istirahat[hari] as Set<number>;
    for (let j = mulai; j < mulai + c.size - 1; j++) if (ist.has(j)) b += this.pref.potongIstirahat;
    // hari kejuruan utuh: pertemuan mapel kejuruan yang sama boleh berkumpul di satu hari
    // pola pertemuan dari admin: pertemuannya sengaja dipisah, jadi dua pertemuannya di hari yang sama sangat dihindari
    if (c.unit.polaManual) {
      for (const o of this.chunks) if (o !== c && o.hari === hari && o.unit === c.unit) b += BIAYA_POLA_SEHARI;
    }
    if (!(c.unit.kejuruan && this.pref.hariKejuruan > 0 && !c.unit.polaManual)) for (const o of this.chunks) if (o !== c && o.hari === hari && o.unit.kunciMapel === c.unit.kunciMapel) b += this.pref.mapelSamaSehari;
    if (this.teoriDiLuarHariKejuruan(c.unit, hari, c.ruang[0] ?? -1) && c.unit.anggota[0]?.calon.some((r) => r >= 0 && this.ruangTeori[r])) b += c.size * this.pref.hariKejuruan * 0.5;
    if (c.unit.pagi) {
      const selesai = this.selesaiJam[hari] as number[];
      for (let j = mulai; j < mulai + c.size; j++) if ((selesai[j] ?? 0) > this.batasPagiMenit) b += this.pref.mapelPagi;
    }
    return b;
  }
  /** Biaya setempat sekumpulan chunk sekelas pada hari-hari tertentu (untuk menilai tukar posisi). */
  private biayaSetempat(cs: Chunk[], hariList: number[]): number {
    const guru = [...new Set(cs.flatMap((c) => c.unit.guru))];
    let n = 0;
    for (const h of new Set(hariList)) {
      n += this.biayaRombelHari((cs[0] as Chunk).unit.rombel, h);
      for (const g of guru) n += this.biayaGuruHari(this.guruOcc[g] as Int32Array, h);
    }
    for (const c of cs) if (c.hari >= 0) n += this.biayaChunk(c, c.hari, c.mulai) + this.biayaRuang(c, c.ruang);
    return n;
  }
  /**
   * Menukar posisi chunk dengan sederet chunk sekelas yang berurutan di hari lain dan sama panjang totalnya (mis. 5 JP kejuruan
   * dengan 2 + 3 JP teori), bila sah dan lebih murah. Perlu untuk preferensi yang mengumpulkan pelajaran per hari (hari kejuruan
   * utuh): pada kelas yang jamnya penuh, memindah satu chunk saja tidak pernah muat.
   */
  cobaTukar(c: Chunk, acakFn: () => number): boolean {
    if (c.hari < 0 || c.awal) return false;
    const ri = c.unit.rombel;
    const calon: Chunk[][] = [];
    for (let h = 0; h < this.hari; h++) {
      if (h === c.hari) continue;
      const di = this.chunks.filter((o) => o.hari === h && o.unit.rombel === ri).sort((a, b) => a.mulai - b.mulai);
      for (let i = 0; i < di.length; i++) {
        const deret: Chunk[] = [];
        let total = 0;
        for (let k = i; k < di.length && total < c.size; k++) {
          const o = di[k] as Chunk;
          const akhir = deret[deret.length - 1];
          if (o.awal || o.unit.kejuruan === c.unit.kejuruan || (akhir && akhir.mulai + akhir.size !== o.mulai)) break;
          deret.push(o);
          total += o.size;
        }
        if (total === c.size) calon.push(deret);
      }
    }
    if (!calon.length) return false;
    const deret = calon[Math.floor(acakFn() * calon.length)] as Chunk[];
    const semua = [c, ...deret];
    const hari = [c.hari, (deret[0] as Chunk).hari];
    const sebelum = this.biayaSetempat(semua, hari);
    const asal = semua.map((x) => ({ x, h: x.hari, m: x.mulai, r: x.ruang }));
    const tujuanC = { h: (deret[0] as Chunk).hari, m: (deret[0] as Chunk).mulai };
    for (const x of semua) this.lepas(x);
    let ok = true;
    const rc = this.muat(c, tujuanC.h, tujuanC.m);
    if (rc) this.pasang(c, tujuanC.h, tujuanC.m, rc);
    else ok = false;
    let mulai = (asal[0] as { m: number }).m;
    const hariC = (asal[0] as { h: number }).h;
    for (const o of deret) {
      if (!ok) break;
      const r = this.muat(o, hariC, mulai);
      if (!r) { ok = false; break; }
      this.pasang(o, hariC, mulai, r);
      mulai += o.size;
    }
    if (ok && this.biayaSetempat(semua, hari) < sebelum - 1e-9) return true;
    for (const x of semua) this.lepas(x);
    for (const a of asal) this.pasang(a.x, a.h, a.m, a.r);
    return false;
  }
  /** Selisih biaya bila chunk (yang belum terpasang) dipasang di (hari, mulai). */
  skor(c: Chunk, hari: number, mulai: number, ruang: number[]): number {
    const sebelum = this.biayaHari(c.unit, hari);
    this.pasang(c, hari, mulai, ruang);
    const sesudah = this.biayaHari(c.unit, hari);
    this.lepas(c);
    return sesudah - sebelum + this.biayaChunk(c, hari, mulai) + this.biayaRuang(c, ruang);
  }
  /** Biaya memakai ruang cadangan (di luar pilihan utama beban). */
  biayaRuang(c: Chunk, ruang: number[]): number {
    let b = 0;
    c.unit.anggota.forEach((a, i) => {
      const r = ruang[i];
      if (r !== undefined && r >= 0 && a.calon.indexOf(r) >= a.prio) b += this.biayaCadangan;
      if (i === 0 && r !== undefined && r >= 0 && c.awal?.r !== undefined && c.awal.r >= 0 && c.awal.r !== r) b += this.biayaGantiRuangAwal;
    });
    return b;
  }

  // ------------------------------------------------------------ penempatan
  terbaik(c: Chunk, acakFn: () => number): { hari: number; mulai: number; ruang: number[] } | null {
    let terbaik: { hari: number; mulai: number; ruang: number[] } | null = null;
    let nilai = Infinity;
    for (let h = 0; h < this.hari; h++) {
      for (let m = 1; m + c.size - 1 <= (this.cap[h] as number); m++) {
        const r = this.muat(c, h, m);
        if (!r) continue;
        const s = this.skor(c, h, m, r) + acakFn() * 0.5;
        if (s < nilai) {
          nilai = s;
          terbaik = { hari: h, mulai: m, ruang: r };
        }
      }
    }
    return terbaik;
  }

  /** Chunk-chunk yang menghalangi (hari, mulai); null bila terhalang secara tetap (guru tidak tersedia, slot tetap, kapasitas). */
  penghalang(c: Chunk, hari: number, mulai: number): Set<number> | null {
    if (mulai < 1 || mulai + c.size - 1 > (this.cap[hari] as number)) return null;
    const k0 = hari * LEBAR + mulai;
    const hasil = new Set<number>();
    const catat = (v: number): boolean => {
      if (v === -2) return false;
      if (v >= 0 && v !== c.id) hasil.add(v);
      return true;
    };
    for (let j = 0; j < c.size; j++) {
      if (!catat((this.rombelOcc[c.unit.rombel] as Int32Array)[k0 + j] as number)) return null;
      for (const g of c.unit.guru) {
        if ((this.guruTutup[g] as Uint8Array)[k0 + j]) return null;
        if (!catat((this.guruOcc[g] as Int32Array)[k0 + j] as number)) return null;
      }
    }
    if ((this.tanpaRuang[c.unit.rombel] as Uint8Array)[hari]) return hasil;
    for (const a of c.unit.anggota) {
      let sedikit: Set<number> | null = null;
      for (const r of a.calon) {
        if (r < 0 || this.bersama[r]) { sedikit = new Set(); break; }
        const s = new Set<number>();
        let tetap = false;
        for (let j = 0; j < c.size; j++) {
          const v = (this.ruangOcc[r] as Int32Array)[k0 + j] as number;
          if (v === -2) { tetap = true; break; }
          if (v >= 0) s.add(v);
        }
        if (!tetap && (!sedikit || s.size < sedikit.size)) sedikit = s;
      }
      if (!sedikit) return null;
      for (const v of sedikit) hasil.add(v);
    }
    return hasil;
  }

  /** Foto posisi semua chunk, untuk membatalkan rantai geser yang gagal. */
  private foto(): { c: Chunk; h: number; m: number; r: number[] }[] {
    return this.chunks.map((c) => ({ c, h: c.hari, m: c.mulai, r: c.ruang }));
  }
  private pulihkan(f: { c: Chunk; h: number; m: number; r: number[] }[]): void {
    for (const x of f) this.lepas(x.c);
    for (const x of f) if (x.h >= 0) this.pasang(x.c, x.h, x.m, x.r);
  }

  /**
   * Menempatkan chunk: langsung, lalu dengan menggeser satu atau dua penghalang. Bila penghalang yang digeser juga buntu dan
   * `kedalaman` > 1, penghalang itu ikut menggeser penghalangnya sendiri (rantai geser), tanpa menyentuh chunk yang sudah dalam rantai.
   * true bila berhasil; bila gagal, semua posisi dipulihkan.
   */
  tempatkan(c: Chunk, acakFn: () => number, ejeksi: boolean, kedalaman = 1, larang: Set<number> = new Set()): boolean {
    const t = this.terbaik(c, acakFn);
    if (t) {
      this.pasang(c, t.hari, t.mulai, t.ruang);
      return true;
    }
    if (!ejeksi) return false;
    const lar = new Set(larang);
    lar.add(c.id);
    const calon: { h: number; m: number; hal: number[] }[] = [];
    for (let h = 0; h < this.hari; h++) {
      for (let m = 1; m + c.size - 1 <= (this.cap[h] as number); m++) {
        const hal = this.penghalang(c, h, m);
        if (hal && hal.size > 0 && hal.size <= 2 && ![...hal].some((id) => lar.has(id))) calon.push({ h, m, hal: [...hal] });
      }
    }
    calon.sort((a, b) => a.hal.length - b.hal.length || acakFn() - 0.5);
    const dalam = kedalaman > 1;
    for (const k of calon.slice(0, dalam ? 40 : 60)) {
      const foto = dalam ? this.foto() : null;
      const lawan = k.hal.map((id) => this.chunks.find((x) => x.id === id)).filter((x): x is Chunk => !!x);
      const asal = lawan.map((x) => ({ x, h: x.hari, m: x.mulai, r: x.ruang }));
      for (const x of lawan) this.lepas(x);
      const r = this.muat(c, k.h, k.m);
      if (!r) {
        for (const a of asal) this.pasang(a.x, a.h, a.m, a.r);
        continue;
      }
      this.pasang(c, k.h, k.m, r);
      const ditempat: Chunk[] = [];
      let ok = true;
      for (const x of lawan) {
        const tt = this.terbaik(x, acakFn);
        if (tt) {
          this.pasang(x, tt.hari, tt.mulai, tt.ruang);
        } else if (dalam && this.tempatkan(x, acakFn, true, kedalaman - 1, lar)) {
          // x sudah dipasang oleh rantai yang lebih dalam
        } else {
          ok = false;
          break;
        }
        ditempat.push(x);
      }
      if (ok) return true;
      if (foto) {
        this.pulihkan(foto);
      } else {
        for (const x of ditempat) this.lepas(x);
        this.lepas(c);
        for (const a of asal) this.pasang(a.x, a.h, a.m, a.r);
      }
    }
    return false;
  }

  /** Menempatkan chunk, dan bila tidak muat memecahnya menjadi dua. */
  usahakan(c: Chunk, acakFn: () => number): boolean {
    if (this.tempatkan(c, acakFn, true, this.kedalaman)) return true;
    if (c.size <= 1) return false;
    const a = Math.ceil(c.size / 2);
    const idx = this.chunks.indexOf(c);
    this.chunks.splice(idx, 1);
    const c1 = this.chunkBaru(c.unit, a);
    const c2 = this.chunkBaru(c.unit, c.size - a);
    const ok1 = this.usahakan(c1, acakFn);
    const ok2 = this.usahakan(c2, acakFn);
    return ok1 && ok2;
  }

  // ------------------------------------------------------------ ringkasan
  belum(): Chunk[] {
    return this.chunks.filter((c) => c.hari < 0);
  }
  jpBelum(): number {
    return this.belum().reduce((a, c) => a + c.size * c.unit.anggota.length, 0);
  }
  biayaTotal(): number {
    let b = 0;
    for (const c of this.chunks) if (c.hari >= 0) b += this.biayaChunk(c, c.hari, c.mulai);
    // jam kosong rombel dan guru dihitung per hari untuk semua rombel dan guru (bukan hanya guru pertemuan pertama tiap kelas)
    for (let h = 0; h < this.hari; h++) {
      for (let ri = 0; ri < this.rombelOcc.length; ri++) b += this.biayaRombelHari(ri, h);
      for (const go of this.guruOcc) b += this.biayaGuruHari(go, h);
    }
    return b;
  }
  potret(): Potret[] {
    return this.chunks.map((c) => ({ unit: c.unit.id, size: c.size, hari: c.hari, mulai: c.mulai, ruang: [...c.ruang], ...(c.awal ? { awal: c.awal } : {}) }));
  }
  muatPotret(ps: Potret[]): void {
    for (const c of [...this.chunks]) this.lepas(c);
    this.chunks = [];
    for (const q of ps) {
      const c = this.chunkBaru(this.units[q.unit] as Unit, q.size);
      if (q.awal) c.awal = q.awal;
      if (q.hari >= 0) this.pasang(c, q.hari, q.mulai, q.ruang);
    }
  }

  /**
   * Alasan sebuah pertemuan tidak tertempatkan. Setiap waktu yang mungkin diperiksa terhadap SEMUA penyebab (bukan hanya yang
   * pertama gagal), lalu penyebab dilaporkan beserta jumlah waktu yang terhalang olehnya.
   */
  diagnosa(c: Chunk): string {
    const u = c.unit;
    const rb = this.rombelKode[u.rombel];
    const gk = u.guru.map((g) => this.guruKode[g]).join('/');
    const calon = [...new Set(u.anggota.flatMap((a) => a.calon))].filter((r) => r >= 0);
    const kodeCalon = calon.map((r) => this.kodeRuang[r]);
    const ruangTxt = `${kodeCalon.slice(0, 6).join(', ')}${kodeCalon.length > 6 ? ', ...' : ''}`;
    const n = { rombel: 0, guru: 0, tutup: 0, mengawas: 0, kunci: 0, ruang: 0 };
    let total = 0;
    for (let h = 0; h < this.hari; h++) {
      for (let m = 1; m + c.size - 1 <= (this.cap[h] as number); m++) {
        total += 1;
        const k0 = h * LEBAR + m;
        const ro = this.rombelOcc[u.rombel] as Int32Array;
        if (Array.from({ length: c.size }, (_, j) => ro[k0 + j] !== -1).some(Boolean)) n.rombel += 1;
        const ada = { guru: false, tutup: false, mengawas: false };
        for (const g of u.guru) {
          for (let j = 0; j < c.size; j++) {
            if ((this.guruMengawas[g] as Uint8Array)[k0 + j]) ada.mengawas = true;
            else if ((this.guruTutup[g] as Uint8Array)[k0 + j]) ada.tutup = true;
            if ((this.guruOcc[g] as Int32Array)[k0 + j] !== -1) ada.guru = true;
          }
        }
        if (ada.guru) n.guru += 1;
        if (ada.tutup) n.tutup += 1;
        if (ada.mengawas) n.mengawas += 1;
        if ((this.tanpaRuang[u.rombel] as Uint8Array)[h]) continue;
        // ruang: terhalang bila ada anggota yang semua calon ruangnya terisi; 'kunci' bila setiap calon yang terisi itu terkunci kegiatan
        for (const a of u.anggota) {
          if (a.calon.includes(-1)) continue;
          let bebas = false;
          let semuaKunci = true;
          for (const r of a.calon) {
            if (this.bersama[r]) { bebas = true; break; }
            const oc = this.ruangOcc[r] as Int32Array;
            const kc = this.ruangKunci[r] as Uint8Array;
            let terisi = false;
            let kunci = false;
            for (let j = 0; j < c.size; j++) {
              if (oc[k0 + j] !== -1) terisi = true;
              if (kc[k0 + j]) kunci = true;
            }
            if (!terisi) { bebas = true; break; }
            if (!kunci) semuaKunci = false;
          }
          if (!bebas) {
            if (semuaKunci) n.kunci += 1;
            else n.ruang += 1;
            break;
          }
        }
      }
    }
    if (total === 0) return `Kapasitas hari tidak cukup untuk ${c.size} JP berurutan.`;
    const bagian: [number, string][] = [
      [n.rombel, `jam ${rb} sudah terisi`],
      [n.guru, `guru ${gk} sudah mengajar`],
      [n.mengawas, `guru ${gk} sedang mengawas`],
      [n.tutup, `guru ${gk} tidak tersedia`],
      [n.kunci, `ruang (${ruangTxt}) terkunci kegiatan`],
      [n.ruang, `ruang (${ruangTxt}) terpakai`],
    ];
    const rinci = bagian.filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]).map(([x, t]) => `${t} pada ${x}`).join('; ');
    const dibatasi = u.anggota.some((a) => a.beban.ruangPrioritas.length > 0) && n.kunci + n.ruang > 0;
    return `Tidak ada waktu ${c.size} JP berurutan yang muat (dari ${total} kemungkinan): ${rinci}.${dibatasi ? ` Ruang beban ini dibatasi ke ${ruangTxt}; bila boleh ruang lain, ubah ruang prioritasnya di tab Beban.` : ''}`;
  }

  hasilSlot(): Slot[] {
    const slots: Slot[] = [...this.tetap];
    for (const c of this.chunks) {
      if (c.hari < 0) continue;
      c.unit.anggota.forEach((a, i) => {
        const r = c.ruang[i] ?? -1;
        for (let j = 0; j < c.size; j++) {
          const jam = c.mulai + j;
          slots.push({ id: `${a.beban.id}-${c.hari}-${jam}`, bebanId: a.beban.id, hari: c.hari, jam, ruangId: r >= 0 ? (this.ruangIds[r] as string) : '' });
        }
      });
    }
    return slots;
  }
}

/** Menyusun jadwal untuk seluruh beban tatap muka. Murni dan dapat diulang bila `benih` sama (batas waktu memengaruhi hasil). */
/** Beban yang sebagian pertemuannya memakai ruang di luar ruang prioritasnya (hanya beban yang punya ruang prioritas). */
export interface RuangPindah {
  bebanId: string;
  /** JP yang berada di ruang non-prioritas */
  jp: number;
  /** ruang yang dipakai di luar prioritas (id, tanpa duplikat) */
  ruangIds: string[];
}
export function ruangDiluarPrioritas(p: Proyek, slots: Slot[]): RuangPindah[] {
  const prio = new Map(p.beban.filter((b) => b.ruangPrioritas.length > 0).map((b) => [b.id, new Set(b.ruangPrioritas)]));
  const hasil = new Map<string, RuangPindah>();
  for (const s of slots) {
    const ok = prio.get(s.bebanId);
    if (!ok || !s.ruangId || ok.has(s.ruangId)) continue;
    const x = hasil.get(s.bebanId) ?? { bebanId: s.bebanId, jp: 0, ruangIds: [] };
    x.jp++;
    if (!x.ruangIds.includes(s.ruangId)) x.ruangIds.push(s.ruangId);
    hasil.set(s.bebanId, x);
  }
  return [...hasil.values()];
}

export function susun(p: Proyek, opsi: OpsiSusun): HasilSusun {
  if (opsi.prioritasLunak !== 'bilaPerlu') return susunSekali(p, { ...opsi, prioritasLunak: !!opsi.prioritasLunak });
  const t0 = Date.now();
  const batas = opsi.batasMs ?? 8000;
  const ketat = susunSekali(p, { ...opsi, prioritasLunak: false, batasMs: batas * 0.6 });
  // tahap kedua hanya bila masih ada JP yang tidak muat dan waktu tersisa; tidak pernah melewati batas total
  const sisaWaktu = batas - (Date.now() - t0);
  if (ketat.sisa.length === 0 || sisaWaktu < 200) return { ...ketat, ms: Date.now() - t0 };
  const lunak = susunSekali(p, { ...opsi, prioritasLunak: true, biayaRuangCadangan: opsi.biayaRuangCadangan ?? 60, awal: ketat.slots, batasMs: sisaWaktu });
  return { ...(lunak.terjadwal > ketat.terjadwal ? lunak : ketat), ms: Date.now() - t0 };
}

function susunSekali(p: Proyek, opsi: OpsiSusun & { prioritasLunak?: boolean }): HasilSusun {
  const t0 = Date.now();
  const batas = opsi.batasMs ?? 8000;
  let terakhirSlot = 0;
  const laporan = (tahap: Kemajuan['tahap'], m: Mesin) => {
    const sertakan = !!opsi.sertakanSlot && tahap !== 'selesai' && Date.now() - terakhirSlot > 1500;
    if (sertakan) terakhirSlot = Date.now();
    opsi.kemajuan?.({ tahap, terjadwal: m.total - m.jpBelum(), total: m.total, biaya: Math.round(m.biayaTotal()), ms: Date.now() - t0, ...(sertakan ? { slots: m.hasilSlot() } : {}) });
  };

  // --- tahap awal: beberapa kali penempatan serakah dengan urutan acak, ambil yang terbaik
  const dasar = new Mesin(p, opsi);
  const rnd = acak(opsi.benih ?? 20260126);
  const beban = new Map<string, number>();
  for (const u of dasar.units) for (const g of u.guru) beban.set(String(g), (beban.get(String(g)) ?? 0) + u.jp);
  const sulit = (c: Chunk) =>
    c.size * 100 + (c.unit.anggota.length === 1 && (c.unit.anggota[0] as Anggota).rumah ? 500 : 0) + Math.max(...c.unit.guru.map((g) => beban.get(String(g)) ?? 0), 0) * 2 + (30 - Math.min(30, Math.min(...c.unit.anggota.map((a) => a.calon.length)))) * 3;

  let terbaik: Potret[] | null = null;
  let nilaiTerbaik = Infinity;
  const otomatis = !!opsi.sabarMs;
  const awalMs = otomatis ? 0 : Math.max(300, batas * 0.3);
  const maksPutaran = otomatis ? 3 : 40;
  const lewat = () => Date.now() - t0 >= batas;
  let putaran = 0;
  let laporAwal = 0;
  // putaran pertama selalu dikerjakan; putaran berikutnya hanya selama masih dalam jatah awal. Batas keras dicek di tiap penempatan.
  while (putaran < 1 || (putaran < maksPutaran && Date.now() - t0 < awalMs) || (otomatis && putaran < 2 && !lewat())) {
    putaran += 1;
    const m = new Mesin(p, opsi);
    const daftar = [...m.chunks].sort((a, b) => sulit(b) - sulit(a) + (rnd() - 0.5) * (putaran === 1 ? 0 : 160));
    for (const c of daftar) {
      if (c.hari >= 0) continue; // sudah tertempatkan dari jadwal awal
      if (lewat() && putaran > 1) break;
      if (!m.usahakan(c, rnd)) { /* tetap belum; dilaporkan di akhir */ }
      if (Date.now() - laporAwal > 400) {
        laporAwal = Date.now();
        laporan('awal', m);
      }
      if (lewat()) break;
    }
    const nilai = m.jpBelum() * 1000 + m.biayaTotal();
    if (nilai < nilaiTerbaik) {
      nilaiTerbaik = nilai;
      terbaik = m.potret();
    }
    laporan('awal', m);
    if (lewat()) break;
  }

  // --- perbaikan: tempatkan ulang chunk acak pada tempat terbaiknya (tidak pernah memburuk)
  const m = new Mesin(p, opsi);
  m.muatPotret(terbaik ?? []);
  let langkah = 0;
  let terakhirLapor = Date.now();
  let nilaiMembaik = m.jpBelum() * 1000 + m.biayaTotal();
  let waktuMembaik = Date.now();
  while (!lewat()) {
    langkah += 1;
    const belum = m.belum();
    if (belum.length > 0 && langkah % 25 === 0) {
      const c = belum[Math.floor(rnd() * belum.length)] as Chunk;
      m.usahakan(c, rnd);
    }
    const pasang = m.chunks.filter((c) => c.hari >= 0);
    if (pasang.length === 0) break;
    const c = pasang[Math.floor(rnd() * pasang.length)] as Chunk;
    // hari kejuruan utuh: separuh langkah berupa tukar posisi chunk kejuruan dan non-kejuruan sekelas
    if (m.pref.hariKejuruan > 0 && langkah % 2 === 0) {
      m.cobaTukar(c, rnd);
      continue;
    }
    const asal = { h: c.hari, m: c.mulai, r: c.ruang };
    m.lepas(c);
    const t = m.terbaik(c, rnd);
    if (t) {
      const skor = m.skor(c, t.hari, t.mulai, t.ruang);
      const awalSkor = m.skor(c, asal.h, asal.m, asal.r);
      if (skor < awalSkor - 1e-9) m.pasang(c, t.hari, t.mulai, t.ruang);
      else m.pasang(c, asal.h, asal.m, asal.r);
    } else m.pasang(c, asal.h, asal.m, asal.r);
    if (Date.now() - terakhirLapor > 250) {
      terakhirLapor = Date.now();
      laporan('perbaiki', m);
      if (opsi.sabarMs) {
        const nilai = m.jpBelum() * 1000 + m.biayaTotal();
        if (nilai < nilaiMembaik - 1e-9) {
          nilaiMembaik = nilai;
          waktuMembaik = Date.now();
        } else if (Date.now() - waktuMembaik > opsi.sabarMs) break;
      }
    }
    if (langkah > 400000) break;
  }
  m.rapikanRuang();
  m.tukarRuangAntarKelas();
  m.satukanRuang();
  laporan('selesai', m);

  const sisaMap = new Map<string, { jp: number; alasan: string }>();
  for (const c of m.belum()) {
    const alasan = m.diagnosa(c);
    for (const a of c.unit.anggota) {
      const kini = sisaMap.get(a.beban.id);
      sisaMap.set(a.beban.id, { jp: (kini?.jp ?? 0) + c.size, alasan: kini?.alasan ?? alasan });
    }
  }
  const sisa: Sisa[] = [...sisaMap].map(([bebanId, v]) => ({ bebanId, jpSisa: v.jp, alasan: v.alasan }));
  return {
    slots: m.hasilSlot(),
    sisa,
    terjadwal: m.total - m.jpBelum(),
    total: m.total,
    biaya: Math.round(m.biayaTotal()),
    peringatan: m.peringatan,
    ms: Date.now() - t0,
  };
}
