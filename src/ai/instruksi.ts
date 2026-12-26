import type { Aturan, AturanAkses, Beban, Kegiatan, Proyek, Semester, StatusAkses } from '../model/tipe';
import { aturMapelBeban, idAkses, prioritasMapel } from '../model/akses';
import { ruangDijadwalkan } from '../model/ruang';
import { NAMA_HARI } from '../model/tipe';
import { kategoriMapel } from '../model/kategoriMapel';
import { kapasitasPola, polaDariId } from '../model/kalender';
import { jpRombel } from '../model/jp';
import { setRuangKelasMutlak } from '../model/ruangKelas';
import { DAFTAR_OP_MASTER, terapkanMaster, uraiMaster, type OpMaster } from './masterAi';
import { DAFTAR_OP_PENGATURAN, terapkanPengaturan, uraiPengaturan, type OpPengaturan } from './pengaturanAi';
import { DAFTAR_OP_SLOT, terapkanSlot, uraiSlot, type OpSlot } from './slotAi';
import { DAFTAR_OP_RUANG, terapkanRuang, tulisAksesSederhana, uraiRuang, type OpRuang } from './ruangAi';
import { DAFTAR_OP_KALENDER, terapkanKalender, uraiKalender, type OpKalender } from './kalenderAi';
import { DAFTAR_OP_SEMESTER, terapkanSemester, uraiSemester, type OpSemester } from './periodeAi';
import { DAFTAR_OP_SKEMA, terapkanSkema, uraiSkema, type OpSkema } from './skemaAi';
import { kosongkanJadwal, rencanaKosongkan } from '../model/kosongkan';
import { ubahBebanWaris, bebanInduk, bebanKegiatan, bebanUntukDiubah, hapusBebanKegiatan, jadikanTerdampak, modelWarisan, semesterKegiatan, tandaBebanInduk, daftarSemester, tanpaPelajaranPada } from '../model/simpul';

/**
 * Instruksi terstruktur: satu-satunya cara AI mengubah data. AI tidak pernah menulis slot jadwal; ia hanya mengusulkan daftar
 * instruksi ini (memakai KODE guru, mapel, rombel, ruang). Kode di sini menerjemahkan kode menjadi id, memvalidasi semuanya,
 * lalu menerapkannya dengan fungsi yang sama dengan yang dipakai tab Beban (salin-saat-diubah pada kegiatan). Bila satu saja
 * instruksi gagal, tidak ada yang diterapkan.
 */

/** Pilihan beban menurut kode. Beberapa nilai dalam satu bidang = salah satu; antarbidang = semuanya harus cocok. Wajib minimal satu bidang. */
export interface Sasaran {
  rombel?: string[];
  tingkat?: string[];
  jurusan?: string[];
  mapel?: string[];
  /** kategori mapel, mis. "Normatif", "Adaptif", "Jurusan TE" */
  kategori?: string[];
  guru?: string[];
}

/**
 * Periode sasaran instruksi beban: "semua" (semua semester dan semua kegiatan), "semuaSemester", "semuaKegiatan", atau daftar
 * "semester:<id>" / "kegiatan:<id>". Tanpa periode = sasaran percakapan. Beban yang hanya diwarisi kegiatan dari induk yang ikut
 * diubah tidak diubah dua kali.
 */
export type PeriodeInstruksi = 'semua' | 'semuaSemester' | 'semuaKegiatan' | string[];
interface DenganPeriode {
  periode?: PeriodeInstruksi;
}

export type Instruksi =
  | ({ op: 'ubahJp'; sasaran: Sasaran; jp?: number; kali?: number; tambah?: number } & DenganPeriode)
  | ({ op: 'hapusBeban'; sasaran: Sasaran } & DenganPeriode)
  | ({ op: 'kurangiKelebihan'; sasaran: Sasaran } & DenganPeriode)
  /** Menyamakan JP beban (kelas + mapel yang ada di kedua periode) dengan periode asal `dari` ("semester:<id>" / "kegiatan:<id>"). */
  | ({ op: 'samakanBeban'; dari: string; sasaran?: Sasaran } & DenganPeriode)
  | ({ op: 'tambahBeban'; rombel: string[]; mapel: string; guru: string; jp: number } & DenganPeriode)
  | ({ op: 'ruangBeban'; sasaran: Sasaran; prioritas?: string[]; terlarang?: string[] } & DenganPeriode)
  /**
   * Mengubah beban yang sudah ada: ganti guru utama, tim teaching (tambah/hapus/ganti), kelompok paralel (null = lepas), atau pola
   * pertemuan (jumlahnya harus sama dengan JP; null = bebas).
   */
  | ({ op: 'ubahBeban'; sasaran: Sasaran; guru?: string; timTambah?: string[]; timHapus?: string[]; timGanti?: string[]; paralel?: string | null; pola?: number[] | null } & DenganPeriode)
  | { op: 'guruTidakTersedia'; guru: string; hari: string[]; jam?: number[] }
  /** Menghapus aturan guru tidak tersedia: tanpa hari = semua hari guru itu; dengan jam = hanya jam itu pada hari itu. */
  | { op: 'hapusGuruTidakTersedia'; guru: string; hari?: string[]; jam?: number[] }
  /** Aturan akses ruang berlapis (Utama/Boleh/Cadangan/Tidak) pada semester atau kegiatan sasaran; `hapusSemua` mengosongkan aturan akses periode itu. `mapel` = aturan mapel (Boleh = ruang prioritas berurutan, Tidak = ruang terlarang mapel itu). */
  | { op: 'aksesRuang'; mapel?: string[]; kategori?: string[]; guru?: string[]; rombel?: string[]; tingkat?: string[]; jurusan?: string[]; ruang?: string[]; status?: StatusAkses; lainnya?: 'tidak' | 'cadangan'; hapusSemua?: boolean }
  | ({ op: 'kunciRuang'; ruang: string[]; hari?: string[]; mulai?: string; selesai?: string } & DenganPeriode)
  | { op: 'susun'; cara?: 'nol' | 'lengkapi' | 'induk' | 'pertahankan'; detik?: number; lunak?: boolean; berani?: number }
  | { op: 'ruangKelas'; kelas?: Record<string, string>; mutlak?: boolean; abaikanPrioritas?: boolean }
  /** Mengosongkan jadwal (semua pertemuan di grid) semester atau kegiatan sasaran; beban, aturan, dan periode lain tetap. */
  | { op: 'kosongkanJadwal' }
  | OpKalender
  | OpSemester
  | OpSkema
  | OpSlot
  | OpRuang
  | OpPengaturan
  | OpMaster;

export const DAFTAR_OP = ['ubahJp', 'hapusBeban', 'kurangiKelebihan', 'samakanBeban', 'tambahBeban', 'ruangBeban', 'ubahBeban', 'guruTidakTersedia', 'hapusGuruTidakTersedia', 'aksesRuang', 'kunciRuang', 'susun', 'ruangKelas', 'kosongkanJadwal', ...DAFTAR_OP_SLOT, ...DAFTAR_OP_RUANG, ...DAFTAR_OP_PENGATURAN, ...DAFTAR_OP_MASTER, ...DAFTAR_OP_KALENDER, ...DAFTAR_OP_SEMESTER, ...DAFTAR_OP_SKEMA] as const;

/** Di mana instruksi diterapkan: kegiatan (bila diisi) atau induk semester. */
export interface KonteksInstruksi {
  kegiatanId?: string;
  semesterId?: string;
}

export const MAKS_JP_BEBAN = 20;

// ----------------------------------------------------------------------------------------------------- penguraian

const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const daftarTeks = (x: unknown): string[] | null => (Array.isArray(x) && x.every((v) => typeof v === 'string' && v.trim() !== '') ? x.map((v) => (v as string).trim()) : null);
const daftarAngka = (x: unknown): number[] | null => (Array.isArray(x) && x.every((v) => typeof v === 'number' && Number.isInteger(v)) ? (x as number[]) : null);

function uraiSasaran(x: unknown, tempat: string, galat: string[]): Sasaran | null {
  if (!adaObjek(x)) {
    galat.push(`${tempat}: sasaran harus berupa objek.`);
    return null;
  }
  const s: Sasaran = {};
  for (const k of ['rombel', 'tingkat', 'jurusan', 'mapel', 'kategori', 'guru'] as const) {
    if (x[k] === undefined) continue;
    const d = daftarTeks(x[k]);
    if (!d) {
      galat.push(`${tempat}: sasaran.${k} harus daftar teks (kode).`);
      return null;
    }
    if (d.length) s[k] = d;
  }
  for (const k of Object.keys(x)) if (!['rombel', 'tingkat', 'jurusan', 'mapel', 'kategori', 'guru'].includes(k)) galat.push(`${tempat}: bidang sasaran tidak dikenal "${k}".`);
  if (Object.keys(s).length === 0) {
    galat.push(`${tempat}: sasaran kosong (wajib menyebut minimal satu bidang: rombel, tingkat, jurusan, mapel, kategori, atau guru).`);
    return null;
  }
  return s;
}

/** Mengurai instruksi mentah (hasil JSON AI) menjadi instruksi bertipe; bentuk yang salah dilaporkan, tidak ditebak. */
function uraiPeriode(v: unknown, t: string, galat: string[]): PeriodeInstruksi | undefined {
  if (v === 'semua' || v === 'semuaSemester' || v === 'semuaKegiatan') return v;
  const l = daftarTeks(v);
  if (!l?.length) {
    galat.push(`${t}: periode harus "semua", "semuaSemester", "semuaKegiatan", atau daftar "semester:<id>" / "kegiatan:<id>".`);
    return undefined;
  }
  const salah = l.filter((x) => !/^(semester|kegiatan):\S+$/.test(x));
  if (salah.length) {
    galat.push(`${t}: periode tidak sah (${salah.join(', ')}); tulis "semester:<id>" atau "kegiatan:<id>".`);
    return undefined;
  }
  return l;
}

/** Konteks yang dimaksud periode, urut: semester dulu, lalu kegiatan menurut tanggal. */
export function perluasPeriode(p: Proyek, periode: PeriodeInstruksi): { konteks: KonteksInstruksi[]; galat: string[]; eksplisit: boolean } {
  const semua = daftarSemester(p).map((s) => ({ semesterId: s.id }));
  const kegiatan = [...p.kalender].filter((g) => !g.agenda).sort((a, b) => a.mulai.localeCompare(b.mulai) || a.id.localeCompare(b.id)).map((g) => ({ kegiatanId: g.id }));
  if (periode === 'semua') return { konteks: [...semua, ...kegiatan], galat: [], eksplisit: false };
  if (periode === 'semuaSemester') return { konteks: semua, galat: [], eksplisit: false };
  if (periode === 'semuaKegiatan') return { konteks: kegiatan, galat: [], eksplisit: false };
  const galat: string[] = [];
  const konteks: KonteksInstruksi[] = [];
  for (const x of periode) {
    const [jenis, ...sisa] = x.split(':');
    const id = sisa.join(':');
    const ada = jenis === 'semester' ? semua.find((k) => k.semesterId === id) : kegiatan.find((k) => k.kegiatanId === id);
    if (!ada) galat.push(`Periode tidak dikenal: "${x}" (lihat daftar SEMESTER dan KALENDER pada DATA; agenda bukan periode).`);
    else if (!konteks.some((k) => k.semesterId === (ada as KonteksInstruksi).semesterId && k.kegiatanId === (ada as KonteksInstruksi).kegiatanId)) konteks.push(ada);
  }
  return { konteks, galat, eksplisit: true };
}

export function labelKonteks(p: Proyek, k: KonteksInstruksi): string {
  if (k.kegiatanId) return p.kalender.find((g) => g.id === k.kegiatanId)?.nama ?? k.kegiatanId;
  return daftarSemester(p).find((s) => s.id === k.semesterId)?.nama ?? (k.semesterId ?? '?');
}

export function uraiInstruksi(mentah: unknown): { instruksi: Instruksi[]; galat: string[] } {
  const galat: string[] = [];
  const hasil: Instruksi[] = [];
  if (!Array.isArray(mentah)) return { instruksi: [], galat: ['"instruksi" harus berupa daftar.'] };
  mentah.forEach((x, i) => {
    const t = `Instruksi ${i + 1}`;
    if (!adaObjek(x) || typeof x.op !== 'string') {
      galat.push(`${t}: bentuk tidak sah (wajib objek dengan "op").`);
      return;
    }
    const kanPeriode = ['ubahJp', 'hapusBeban', 'kurangiKelebihan', 'samakanBeban', 'tambahBeban', 'ruangBeban', 'ubahBeban', 'kunciRuang'].includes(x.op);
    const tolakBidang = (boleh: string[]) => {
      for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !(kanPeriode && k === 'periode') && !boleh.includes(k)) galat.push(`${t} (${x.op}): bidang tidak dikenal "${k}".`);
    };
    const sebelum = hasil.length;
    const awalGalatX = galat.length;
    const periode = kanPeriode && x.periode !== undefined ? uraiPeriode(x.periode, `${t} (${x.op})`, galat) : undefined;
    switch (x.op) {
      case 'ubahJp': {
        tolakBidang(['sasaran', 'jp', 'kali', 'tambah']);
        const s = uraiSasaran(x.sasaran, `${t} (ubahJp)`, galat);
        const dipakai = (['jp', 'kali', 'tambah'] as const).filter((k) => x[k] !== undefined);
        if (dipakai.length !== 1) galat.push(`${t} (ubahJp): isi tepat satu dari jp, kali, atau tambah.`);
        else if (typeof x[dipakai[0] as string] !== 'number' || !Number.isFinite(x[dipakai[0] as string] as number)) galat.push(`${t} (ubahJp): ${dipakai[0]} harus angka.`);
        else if (dipakai[0] !== 'kali' && !Number.isInteger(x[dipakai[0] as string])) galat.push(`${t} (ubahJp): ${dipakai[0]} harus bilangan bulat.`);
        if (s && dipakai.length === 1) hasil.push({ op: 'ubahJp', sasaran: s, ...Object.fromEntries(dipakai.map((k) => [k, x[k]])) });
        break;
      }
      case 'hapusBeban': {
        tolakBidang(['sasaran']);
        const s = uraiSasaran(x.sasaran, `${t} (hapusBeban)`, galat);
        if (s) hasil.push({ op: 'hapusBeban', sasaran: s });
        break;
      }
      case 'kurangiKelebihan': {
        tolakBidang(['sasaran']);
        const s = uraiSasaran(x.sasaran, `${t} (kurangiKelebihan)`, galat);
        if (s) hasil.push({ op: 'kurangiKelebihan', sasaran: s });
        break;
      }
      case 'samakanBeban': {
        tolakBidang(['dari', 'sasaran']);
        if (typeof x.dari !== 'string' || !/^(semester|kegiatan):\S+$/.test(x.dari.trim())) galat.push(`${t} (samakanBeban): "dari" wajib "semester:<id>" atau "kegiatan:<id>" (periode asal yang dijadikan acuan).`);
        const s = x.sasaran === undefined ? undefined : uraiSasaran(x.sasaran, `${t} (samakanBeban)`, galat);
        if (typeof x.dari === 'string' && /^(semester|kegiatan):\S+$/.test(x.dari.trim()) && s !== null) hasil.push({ op: 'samakanBeban', dari: x.dari.trim(), ...(s ? { sasaran: s } : {}) });
        break;
      }
      case 'tambahBeban': {
        tolakBidang(['rombel', 'mapel', 'guru', 'jp']);
        const rombel = daftarTeks(x.rombel);
        if (!rombel?.length) galat.push(`${t} (tambahBeban): rombel harus daftar kode, minimal satu.`);
        if (typeof x.mapel !== 'string' || !x.mapel.trim()) galat.push(`${t} (tambahBeban): mapel wajib (kode).`);
        if (typeof x.guru !== 'string' || !x.guru.trim()) galat.push(`${t} (tambahBeban): guru wajib (kode).`);
        if (typeof x.jp !== 'number' || !Number.isInteger(x.jp)) galat.push(`${t} (tambahBeban): jp harus bilangan bulat.`);
        if (rombel?.length && typeof x.mapel === 'string' && x.mapel.trim() && typeof x.guru === 'string' && x.guru.trim() && typeof x.jp === 'number' && Number.isInteger(x.jp))
          hasil.push({ op: 'tambahBeban', rombel, mapel: x.mapel.trim(), guru: x.guru.trim(), jp: x.jp });
        break;
      }
      case 'ruangBeban': {
        tolakBidang(['sasaran', 'prioritas', 'terlarang']);
        const s = uraiSasaran(x.sasaran, `${t} (ruangBeban)`, galat);
        const prioritas = x.prioritas === undefined ? undefined : daftarTeks(x.prioritas);
        const terlarang = x.terlarang === undefined ? undefined : daftarTeks(x.terlarang);
        if (prioritas === null) galat.push(`${t} (ruangBeban): prioritas harus daftar kode ruang.`);
        if (terlarang === null) galat.push(`${t} (ruangBeban): terlarang harus daftar kode ruang.`);
        if (x.prioritas === undefined && x.terlarang === undefined) galat.push(`${t} (ruangBeban): isi prioritas dan/atau terlarang.`);
        if (s && prioritas !== null && terlarang !== null && (prioritas || terlarang)) hasil.push({ op: 'ruangBeban', sasaran: s, ...(prioritas ? { prioritas } : {}), ...(terlarang ? { terlarang } : {}) });
        break;
      }
      case 'ubahBeban': {
        tolakBidang(['sasaran', 'guru', 'timTambah', 'timHapus', 'timGanti', 'paralel', 'pola']);
        const s = uraiSasaran(x.sasaran, `${t} (ubahBeban)`, galat);
        const n = galat.length;
        const hasilUb: Extract<Instruksi, { op: 'ubahBeban' }> = { op: 'ubahBeban', sasaran: s ?? {} };
        if (x.guru !== undefined) {
          if (typeof x.guru === 'string' && x.guru.trim()) hasilUb.guru = x.guru.trim();
          else galat.push(`${t} (ubahBeban): guru harus kode guru.`);
        }
        for (const k of ['timTambah', 'timHapus', 'timGanti'] as const) {
          if (x[k] === undefined) continue;
          const d = daftarTeks(x[k]);
          if (d === null || (k !== 'timGanti' && !d.length)) galat.push(`${t} (ubahBeban): ${k} harus daftar kode guru${k === 'timGanti' ? ' (daftar kosong = tanpa tim)' : ', minimal satu'}.`);
          else hasilUb[k] = d;
        }
        if (hasilUb.timGanti && (hasilUb.timTambah || hasilUb.timHapus)) galat.push(`${t} (ubahBeban): timGanti tidak bisa digabung dengan timTambah atau timHapus.`);
        if (x.paralel !== undefined) {
          if (x.paralel === null || x.paralel === '') hasilUb.paralel = null;
          else if (typeof x.paralel === 'string' && x.paralel.trim()) hasilUb.paralel = x.paralel.trim();
          else galat.push(`${t} (ubahBeban): paralel harus nama kelompok (teks), atau null untuk melepas.`);
        }
        if (x.pola !== undefined) {
          const po = x.pola === null ? null : daftarAngka(x.pola);
          if (x.pola === null || (Array.isArray(x.pola) && x.pola.length === 0)) hasilUb.pola = null;
          else if (po && po.every((v) => v >= 1)) hasilUb.pola = po;
          else galat.push(`${t} (ubahBeban): pola harus daftar bilangan bulat 1 atau lebih, mis. [5,5,7], atau null = bebas.`);
        }
        if (hasilUb.guru === undefined && !hasilUb.timTambah && !hasilUb.timHapus && !hasilUb.timGanti && hasilUb.paralel === undefined && hasilUb.pola === undefined)
          galat.push(`${t} (ubahBeban): isi minimal satu: guru, timTambah, timHapus, timGanti, paralel, pola.`);
        if (s && galat.length === n) hasil.push(hasilUb);
        break;
      }
      case 'hapusGuruTidakTersedia': {
        tolakBidang(['guru', 'hari', 'jam']);
        const hari = x.hari === undefined ? undefined : daftarTeks(x.hari);
        const jam = x.jam === undefined ? undefined : daftarAngka(x.jam);
        if (typeof x.guru !== 'string' || !x.guru.trim()) galat.push(`${t} (hapusGuruTidakTersedia): guru wajib (kode).`);
        if (hari === null || (hari && !hari.length)) galat.push(`${t} (hapusGuruTidakTersedia): hari harus daftar nama hari (tanpa hari = semua hari).`);
        if (jam === null) galat.push(`${t} (hapusGuruTidakTersedia): jam harus daftar bilangan bulat (nomor jam pelajaran).`);
        if (jam?.length && !hari?.length) galat.push(`${t} (hapusGuruTidakTersedia): jam hanya bisa dipakai bersama hari.`);
        if (typeof x.guru === 'string' && x.guru.trim() && hari !== null && !(hari && !hari.length) && jam !== null && !(jam?.length && !hari?.length))
          hasil.push({ op: 'hapusGuruTidakTersedia', guru: x.guru.trim(), ...(hari?.length ? { hari } : {}), ...(jam?.length ? { jam } : {}) });
        break;
      }
      case 'guruTidakTersedia': {
        tolakBidang(['guru', 'hari', 'jam']);
        const hari = daftarTeks(x.hari);
        const jam = x.jam === undefined ? undefined : daftarAngka(x.jam);
        if (typeof x.guru !== 'string' || !x.guru.trim()) galat.push(`${t} (guruTidakTersedia): guru wajib (kode).`);
        if (!hari?.length) galat.push(`${t} (guruTidakTersedia): hari harus daftar nama hari, minimal satu.`);
        if (jam === null) galat.push(`${t} (guruTidakTersedia): jam harus daftar bilangan bulat (nomor jam pelajaran).`);
        if (typeof x.guru === 'string' && x.guru.trim() && hari?.length && jam !== null) hasil.push({ op: 'guruTidakTersedia', guru: x.guru.trim(), hari, ...(jam?.length ? { jam } : {}) });
        break;
      }
      case 'ruangTerlarang': {
        tolakBidang(['rombel', 'jurusan', 'ruang']);
        const ruang = daftarTeks(x.ruang);
        if (!ruang?.length) galat.push(`${t} (ruangTerlarang): ruang harus daftar kode, minimal satu.`);
        const ada = [x.rombel, x.jurusan].filter((v) => v !== undefined);
        const rombelDaftar = Array.isArray(x.rombel) && x.rombel.length > 0 && x.rombel.every((v) => typeof v === 'string' && v.trim() !== '') ? (x.rombel as string[]).map((v) => v.trim()) : null;
        if (ada.length !== 1 || !((typeof ada[0] === 'string' && (ada[0] as string).trim()) || rombelDaftar)) galat.push(`${t} (ruangTerlarang): isi tepat satu dari rombel (satu kode atau daftar kode) atau jurusan (kode).`);
        // cara lama: kini ditulis sebagai aturan Akses ruang berstatus "tidak" (satu konsep)
        else if (ruang?.length) hasil.push({ op: 'aksesRuang', ...(rombelDaftar ? { rombel: rombelDaftar } : typeof x.rombel === 'string' ? { rombel: [x.rombel.trim()] } : { jurusan: [(x.jurusan as string).trim()] }), ruang, status: 'tidak' });
        break;
      }
      case 'aksesRuang': {
        tolakBidang(['mapel', 'kategori', 'guru', 'rombel', 'tingkat', 'jurusan', 'ruang', 'status', 'lainnya', 'hapusSemua']);
        if (x.hapusSemua !== undefined) {
          if (x.hapusSemua !== true || Object.keys(x).some((k) => !['op', 'alasan', 'hapusSemua'].includes(k))) galat.push(`${t} (aksesRuang): hapusSemua:true tidak boleh digabung dengan bidang lain.`);
          else hasil.push({ op: 'aksesRuang', hapusSemua: true });
          break;
        }
        const satu = (v: unknown): string[] | null | undefined => (v === undefined ? undefined : typeof v === 'string' && v.trim() ? [v.trim()] : daftarTeks(v) && (v as unknown[]).length ? daftarTeks(v) : null);
        const mp0 = satu(x.mapel);
        const kt = satu(x.kategori);
        // kategori = semua mapel berkategori itu, diperlakukan seperti aturan mapel
        const mp = mp0 === null || kt === null ? null : mp0 || kt ? [...(mp0 ?? [])] : undefined;
        const gr = satu(x.guru);
        const rb = satu(x.rombel);
        const tg = satu(x.tingkat);
        const jr = satu(x.jurusan);
        const rg = x.ruang === undefined ? [] : daftarTeks(x.ruang);
        if (mp === null || gr === null || rb === null || tg === null || jr === null) galat.push(`${t} (aksesRuang): mapel, kategori, guru, rombel, tingkat, jurusan harus kode atau daftar kode, tidak kosong.`);
        else if (rb && (tg || jr)) galat.push(`${t} (aksesRuang): rombel tidak boleh digabung dengan tingkat atau jurusan.`);
        else if (rg === null) galat.push(`${t} (aksesRuang): ruang harus daftar kode.`);
        else if (!['utama', 'boleh', 'cadangan', 'tidak'].includes(x.status as string)) galat.push(`${t} (aksesRuang): status harus utama, boleh, cadangan, atau tidak.`);
        else if (x.lainnya !== undefined && x.lainnya !== 'tidak' && x.lainnya !== 'cadangan') galat.push(`${t} (aksesRuang): lainnya harus "tidak" atau "cadangan".`);
        else if (mp && x.status !== 'boleh' && x.status !== 'tidak' && x.status !== 'cadangan') galat.push(`${t} (aksesRuang): aturan mapel hanya mengenal status boleh (ruang prioritas berurutan), cadangan (dipakai hanya bila ruang lain penuh), atau tidak (ruang terlarang mapel itu).`);
        else if (mp && (x.lainnya === 'cadangan' || (x.lainnya === 'tidak' && x.status === 'tidak'))) galat.push(`${t} (aksesRuang): pada aturan mapel, lainnya hanya "tidak" bersama status boleh ("hanya ruang ini").`);
        else if (mp && (x.status === 'tidak' || x.status === 'cadangan') && !rg.length) galat.push(`${t} (aksesRuang): aturan mapel berstatus ${x.status} perlu daftar ruang.`);
        else if (mp && x.status === 'cadangan' && x.lainnya) galat.push(`${t} (aksesRuang): aturan mapel berstatus cadangan tidak memakai lainnya.`);
        else if (!mp && !rg.length && x.lainnya === undefined) galat.push(`${t} (aksesRuang): isi ruang, atau lainnya.`);
        else if (!mp && gr && (x.status === 'utama' || x.lainnya === 'cadangan' || (x.status === 'cadangan' && x.lainnya))) galat.push(`${t} (aksesRuang): aturan guru hanya mengenal status boleh, cadangan, atau tidak (dan lainnya "tidak" bersama boleh).`);
        else if (x.status === 'utama' && rg.length > 1) galat.push(`${t} (aksesRuang): status utama hanya satu ruang per kelas.`);
        else hasil.push({ op: 'aksesRuang', ...(mp?.length ? { mapel: mp } : {}), ...(kt ? { kategori: kt } : {}), ...(gr ? { guru: gr } : {}), ...(rb ? { rombel: rb } : {}), ...(tg ? { tingkat: tg } : {}), ...(jr ? { jurusan: jr } : {}), ruang: rg, status: x.status as StatusAkses, ...(x.lainnya ? { lainnya: x.lainnya as 'tidak' | 'cadangan' } : {}) });
        break;
      }
      case 'kunciRuang': {
        tolakBidang(['ruang', 'hari', 'mulai', 'selesai']);
        const ruang = daftarTeks(x.ruang);
        const hari = x.hari === undefined ? undefined : daftarTeks(x.hari);
        if (!ruang?.length) galat.push(`${t} (kunciRuang): ruang harus daftar kode, minimal satu.`);
        if (hari === null) galat.push(`${t} (kunciRuang): hari harus daftar nama hari.`);
        const jam = /^\d{1,2}:\d{2}$/;
        if ((x.mulai === undefined) !== (x.selesai === undefined)) galat.push(`${t} (kunciRuang): mulai dan selesai harus diisi bersama.`);
        else if (x.mulai !== undefined && !(typeof x.mulai === 'string' && typeof x.selesai === 'string' && jam.test(x.mulai) && jam.test(x.selesai))) galat.push(`${t} (kunciRuang): mulai dan selesai berbentuk "HH:MM".`);
        else if (ruang?.length && hari !== null) hasil.push({ op: 'kunciRuang', ruang, ...(hari?.length ? { hari } : {}), ...(x.mulai !== undefined ? { mulai: x.mulai as string, selesai: x.selesai as string } : {}) });
        break;
      }
      case 'susun': {
        tolakBidang(['cara', 'detik', 'lunak', 'berani']);
        if (x.cara !== undefined && x.cara !== 'nol' && x.cara !== 'lengkapi' && x.cara !== 'induk' && x.cara !== 'pertahankan') galat.push(`${t} (susun): cara harus nol, lengkapi, induk, atau pertahankan.`);
        else if (x.detik !== undefined && !(typeof x.detik === 'number' && x.detik >= 1 && x.detik <= 120)) galat.push(`${t} (susun): detik harus 1 sampai 120.`);
        else if (x.lunak !== undefined && typeof x.lunak !== 'boolean') galat.push(`${t} (susun): lunak harus true atau false.`);
        else if (x.berani !== undefined && !(typeof x.berani === 'number' && Number.isInteger(x.berani) && x.berani >= 0 && x.berani <= 2)) galat.push(`${t} (susun): berani harus 0 (hati-hati), 1 (sedang), atau 2 (berani).`);
        else hasil.push({ op: 'susun', ...(x.cara ? { cara: x.cara } : {}), ...(typeof x.detik === 'number' ? { detik: x.detik } : {}), ...(typeof x.lunak === 'boolean' ? { lunak: x.lunak } : {}), ...(typeof x.berani === 'number' ? { berani: x.berani } : {}) });
        break;
      }
      case 'ruangKelas': {
        tolakBidang(['kelas', 'mutlak', 'abaikanPrioritas']);
        const kl = x.kelas;
        const ok = kl === undefined || (adaObjek(kl) && Object.keys(kl).length > 0 && Object.values(kl).every((v) => typeof v === 'string'));
        if (!ok) galat.push(`${t} (ruangKelas): kelas harus objek kode kelas → kode ruang (teks kosong = hapus ruang tetap), minimal satu.`);
        else if ((x.mutlak !== undefined && typeof x.mutlak !== 'boolean') || (x.abaikanPrioritas !== undefined && typeof x.abaikanPrioritas !== 'boolean')) galat.push(`${t} (ruangKelas): mutlak dan abaikanPrioritas harus true atau false.`);
        else if (kl === undefined && x.mutlak === undefined && x.abaikanPrioritas === undefined) galat.push(`${t} (ruangKelas): isi kelas, mutlak, atau abaikanPrioritas.`);
        else hasil.push({ op: 'ruangKelas', ...(kl ? { kelas: kl as Record<string, string> } : {}), ...(typeof x.mutlak === 'boolean' ? { mutlak: x.mutlak } : {}), ...(typeof x.abaikanPrioritas === 'boolean' ? { abaikanPrioritas: x.abaikanPrioritas } : {}) });
        break;
      }
      case 'pindahRuang':
      case 'pindahSlot': {
        const sl = uraiSlot(x, t, galat);
        if (sl) hasil.push(sl);
        break;
      }
      case 'hapusAkses':
      case 'profilRuang':
      case 'bagiUtama': {
        const rg2 = uraiRuang(x, t, galat);
        if (rg2) hasil.push(rg2);
        break;
      }
      case 'waliKelas':
      case 'guruWali':
      case 'mapelDiampu':
      case 'ubahMapel':
      case 'ubahRuang':
      case 'tambahGuru':
      case 'ubahGuru':
      case 'hapusGuru':
      case 'tambahMapel':
      case 'hapusMapel':
      case 'tambahRombel':
      case 'ubahRombel':
      case 'hapusRombel':
      case 'tambahRuang':
      case 'hapusRuang': {
        const ms = uraiMaster(x, t, galat);
        if (ms) hasil.push(ms);
        break;
      }
      case 'aturPreferensi':
      case 'jenisRuangMapel':
      case 'identitas':
      case 'denah':
      case 'kaldik':
      case 'hariEfektif':
      case 'warnaKelas': {
        const pg = uraiPengaturan(x, t, galat);
        if (pg) hasil.push(pg);
        break;
      }
      case 'tambahKegiatan':
      case 'ubahKegiatan':
      case 'geserKegiatan':
      case 'salinKegiatan':
      case 'hapusKegiatan': {
        const k = uraiKalender(x, t, galat);
        if (k) hasil.push(k);
        break;
      }
      case 'tambahSemester':
      case 'ubahSemester':
      case 'hapusSemester':
      case 'salinBebanSemester': {
        const sm = uraiSemester(x, t, galat);
        if (sm) hasil.push(sm);
        break;
      }
      case 'tambahSkemaJam':
      case 'ubahSkemaJam':
      case 'hapusSkemaJam':
      case 'tambahSkemaMingguan':
      case 'ubahSkemaMingguan':
      case 'hapusSkemaMingguan':
      case 'hariKerja': {
        const sk = uraiSkema(x, t, galat);
        if (sk) hasil.push(sk);
        break;
      }
      case 'kosongkanJadwal':
        tolakBidang([]);
        if (galat.length === awalGalatX) hasil.push({ op: 'kosongkanJadwal' });
        break;
      default:
        galat.push(`${t}: op tidak dikenal "${x.op}" (yang ada: ${DAFTAR_OP.join(', ')}).`);
    }
    if (periode && hasil.length > sebelum) (hasil[hasil.length - 1] as { periode?: PeriodeInstruksi }).periode = periode;
  });
  return { instruksi: hasil, galat };
}

/** Balasan AI: penjelasan, instruksi, pertanyaan balik, dan hal yang diminta tetapi tidak didukung. */
export interface BalasanAi {
  jawaban: string;
  instruksi: Instruksi[];
  pertanyaan?: string;
  tidakBisa: string[];
  galat: string[];
}

/** Mengurai teks balasan AI (JSON, boleh dibungkus pagar kode). Teks yang bukan JSON dianggap jawaban biasa tanpa instruksi. */
export function uraiBalasan(teks: string): BalasanAi {
  let isi = teks.trim();
  const pagar = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(isi);
  if (pagar) isi = (pagar[1] ?? '').trim();
  let j: unknown;
  try {
    j = JSON.parse(isi);
  } catch {
    return { jawaban: teks.trim(), instruksi: [], tidakBisa: [], galat: ['Balasan AI bukan JSON; ditampilkan apa adanya dan tidak ada yang diterapkan.'] };
  }
  if (!adaObjek(j)) return { jawaban: teks.trim(), instruksi: [], tidakBisa: [], galat: ['Balasan AI bukan objek JSON.'] };
  const galat: string[] = [];
  const jawaban = typeof j.jawaban === 'string' ? j.jawaban.trim() : '';
  let instruksi: Instruksi[] = [];
  if (j.instruksi !== undefined) {
    const u = uraiInstruksi(j.instruksi);
    instruksi = u.instruksi;
    galat.push(...u.galat);
  }
  const tidakBisa = j.tidakBisa === undefined ? [] : (daftarTeks(j.tidakBisa) ?? (galat.push('"tidakBisa" harus daftar teks.'), []));
  const pertanyaan = typeof j.pertanyaan === 'string' && j.pertanyaan.trim() ? j.pertanyaan.trim() : undefined;
  return { jawaban, instruksi, ...(pertanyaan ? { pertanyaan } : {}), tidakBisa, galat };
}

// ------------------------------------------------------------------------------------------------- pencocokan kode

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

interface Peta {
  guru: Map<string, string>;
  mapel: Map<string, string>;
  rombel: Map<string, string>;
  ruang: Map<string, string>;
}
function petaKode(p: Proyek): Peta {
  const bikin = <T extends { id: string; kode: string }>(l: T[]) => new Map(l.map((x) => [norm(x.kode), x.id]));
  return { guru: bikin(p.master.guru), mapel: bikin(p.master.mapel), rombel: bikin(p.master.rombel), ruang: bikin(p.master.ruang) };
}

function idDari(peta: Map<string, string>, kode: string, jenis: string, galat: string[]): string | undefined {
  const id = peta.get(norm(kode));
  if (!id) galat.push(`Kode ${jenis} tidak dikenal: "${kode}".`);
  return id;
}

/** Kegiatan dan semester sasaran instruksi. */
export function bacaKonteks(p: Proyek, ktx: KonteksInstruksi): { g?: Kegiatan; sem?: Semester; galat?: string } {
  if (ktx.kegiatanId) {
    const g = p.kalender.find((x) => x.id === ktx.kegiatanId && !x.agenda);
    if (!g) return { galat: `Kegiatan "${ktx.kegiatanId}" tidak ditemukan.` };
    return { g, sem: semesterKegiatan(p, g) };
  }
  const sem = daftarSemester(p).find((s) => s.id === ktx.semesterId) ?? daftarSemester(p)[0];
  return sem ? { sem } : {};
}

/** Beban yang berlaku pada konteks (kegiatan: beban kegiatan; induk: beban induk semester). Rombel yang tidak aktif dibuang. */
export function bebanKonteks(p: Proyek, ktx: KonteksInstruksi): Beban[] {
  const { g, sem } = bacaKonteks(p, ktx);
  const tidakAktif = tanpaPelajaranPada(p, g, sem);
  return (g ? bebanKegiatan(p, g) : bebanInduk(p, sem)).filter((b) => !tidakAktif.has(b.rombelId));
}

/** Kebutuhan JP tatap muka tiap kelas aktif dibanding kapasitas jam pelajaran per pekan menurut pola jam konteks. */
export function kebutuhanKapasitas(p: Proyek, ktx: KonteksInstruksi): { kapasitas: number; kelas: { id: string; kode: string; butuh: number; selisih: number }[] } {
  const { g } = bacaKonteks(p, ktx);
  const kapasitas = kapasitasPola(polaDariId(p, g?.polaId) ?? p.polaReguler, p.skema).total;
  const beban = bebanKonteks(p, ktx);
  const kelas = p.master.rombel
    .map((r) => ({ id: r.id, kode: r.kode, butuh: jpRombel(beban.filter((b) => b.rombelId === r.id && !b.nonTatapMuka)) }))
    .filter((r) => r.butuh > 0)
    .map((r) => ({ ...r, selisih: r.butuh - kapasitas }));
  return { kapasitas, kelas };
}

/** Beban yang cocok dengan sasaran. Kode yang tidak dikenal atau sasaran yang tidak cocok dengan beban mana pun dilaporkan sebagai galat. */
export function cocokkanBeban(p: Proyek, ktx: KonteksInstruksi, s: Sasaran): { beban: Beban[]; galat: string[] } {
  const galat: string[] = [];
  const peta = petaKode(p);
  const rombelIds = s.rombel ? new Set(s.rombel.map((k) => idDari(peta.rombel, k, 'rombel', galat)).filter((x): x is string => !!x)) : undefined;
  const mapelIds = s.mapel ? new Set(s.mapel.map((k) => idDari(peta.mapel, k, 'mapel', galat)).filter((x): x is string => !!x)) : undefined;
  const guruIds = s.guru ? new Set(s.guru.map((k) => idDari(peta.guru, k, 'guru', galat)).filter((x): x is string => !!x)) : undefined;
  const tingkat = s.tingkat?.map((t) => t.trim().toUpperCase());
  for (const t of tingkat ?? []) if (!['X', 'XI', 'XII'].includes(t)) galat.push(`Tingkat tidak dikenal: "${t}" (X, XI, atau XII).`);
  const jurusan = s.jurusan ? new Set(s.jurusan.map((j) => norm(j))) : undefined;
  for (const j of s.jurusan ?? []) if (!p.master.rombel.some((r) => norm(r.jurusan) === norm(j))) galat.push(`Jurusan tidak dikenal: "${j}".`);
  const kategori = s.kategori ? new Set(s.kategori.map((k) => norm(k))) : undefined;
  if (kategori) {
    const ada = new Set(p.master.mapel.map((m) => norm(kategoriMapel(m, p.master.mapel))));
    for (const k of s.kategori ?? []) if (!ada.has(norm(k))) galat.push(`Kategori mapel tidak dikenal: "${k}".`);
  }
  if (galat.length) return { beban: [], galat };
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const mapel = new Map(p.master.mapel.map((m) => [m.id, m]));
  const cocok = bebanKonteks(p, ktx).filter((b) => {
    const r = rombel.get(b.rombelId);
    const m = mapel.get(b.mapelId);
    if (rombelIds && !rombelIds.has(b.rombelId)) return false;
    if (mapelIds && !mapelIds.has(b.mapelId)) return false;
    if (guruIds && !guruIds.has(b.guruId) && !b.timGuruIds.some((x) => guruIds.has(x))) return false;
    if (tingkat && !(r && tingkat.includes(r.tingkat))) return false;
    if (jurusan && !(r && jurusan.has(norm(r.jurusan)))) return false;
    if (kategori && !(m && kategori.has(norm(kategoriMapel(m, p.master.mapel))))) return false;
    return true;
  });
  if (cocok.length === 0) galat.push('Tidak ada beban yang cocok dengan sasaran itu pada periode ini.');
  return { beban: cocok, galat };
}

// ------------------------------------------------------------------------------------------------------ penerapan

export interface TindakanSusun {
  cara?: 'nol' | 'lengkapi' | 'induk' | 'pertahankan';
  detik?: number;
  lunak?: boolean;
  berani?: number;
}

export type JenisPerubahan = 'tambah' | 'ubah' | 'hapus' | 'geser';

export interface BarisPerubahan {
  /** ringkas, mis. "XI TE 1 · PRE (ABC): 4 → 8 JP" */
  teks: string;
  /** sifat perubahan, untuk penandaan di tinjauan */
  jenis?: JenisPerubahan;
  /** nomor urut instruksi asal (mulai 0), supaya tinjauan bisa dikelompokkan dan diterapkan sebagian */
  instruksi?: number;
}

const JENIS_OP: Partial<Record<Instruksi['op'], JenisPerubahan>> = {
  ubahJp: 'ubah',
  hapusBeban: 'hapus',
  kurangiKelebihan: 'ubah',
  samakanBeban: 'ubah',
  tambahBeban: 'tambah',
  ruangBeban: 'ubah',
  ubahBeban: 'ubah',
  guruTidakTersedia: 'tambah',
  hapusGuruTidakTersedia: 'hapus',
  aksesRuang: 'tambah',
  hapusAkses: 'hapus',
  profilRuang: 'ubah',
  bagiUtama: 'ubah',
  kunciRuang: 'tambah',
  ruangKelas: 'ubah',
  tambahKegiatan: 'tambah',
  ubahKegiatan: 'ubah',
  geserKegiatan: 'geser',
  salinKegiatan: 'tambah',
  hapusKegiatan: 'hapus',
  pindahRuang: 'ubah',
  pindahSlot: 'geser',
  aturPreferensi: 'ubah',
  jenisRuangMapel: 'ubah',
  identitas: 'ubah',
  kosongkanJadwal: 'hapus',
  tambahSemester: 'tambah',
  ubahSemester: 'ubah',
  hapusSemester: 'hapus',
  salinBebanSemester: 'tambah',
  tambahSkemaJam: 'tambah',
  ubahSkemaJam: 'ubah',
  hapusSkemaJam: 'hapus',
  tambahSkemaMingguan: 'tambah',
  ubahSkemaMingguan: 'ubah',
  hapusSkemaMingguan: 'hapus',
  hariKerja: 'ubah',
};

export interface HasilTerapkan {
  ok: boolean;
  galat: string[];
  peringatan: string[];
  perubahan: BarisPerubahan[];
  susun?: TindakanSusun;
}

const kodeBeban = (p: Proyek, b: Beban) => {
  const r = p.master.rombel.find((x) => x.id === b.rombelId)?.kode ?? '?';
  const m = p.master.mapel.find((x) => x.id === b.mapelId)?.kode ?? '?';
  const g = p.master.guru.find((x) => x.id === b.guruId)?.kode ?? '?';
  return `${r} · ${m} (${g})`;
};
const kodeRuang = (p: Proyek, ids: string[]) => (ids.length ? ids.map((i) => p.master.ruang.find((r) => r.id === i)?.kode ?? '?').join(', ') : '—');

function hariKeIndeks(nama: string, jumlah: number): number {
  const i = NAMA_HARI.findIndex((h) => norm(h).replace(/['’]/g, '') === norm(nama).replace(/['’]/g, ''));
  return i >= 0 && i < jumlah ? i : -1;
}

const idAturan = () => `ar${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/**
 * Menerapkan instruksi pada `p` (diubah di tempat, seperti pemanggilan k.ubah). Semua-atau-tidak-sama-sekali: bila ada galat,
 * `p` dikembalikan ke keadaan semula dan hasilnya `ok: false`.
 */
export function terapkanInstruksi(p: Proyek, ktx: KonteksInstruksi, daftar: Instruksi[]): HasilTerapkan {
  const cadangan = structuredClone(p);
  const hasil: HasilTerapkan = { ok: true, galat: [], peringatan: [], perubahan: [] };
  const awal = bacaKonteks(p, ktx);
  if (awal.galat) return { ...hasil, ok: false, galat: [awal.galat] };
  // konteks yang sedang dikerjakan; berganti-ganti bila instruksi memakai `periode` (lintas semester dan kegiatan)
  let g = awal.g;
  let sem = awal.sem;
  let warisan = !!g && modelWarisan(g);
  let ktxKini = ktx;
  let saring: ((b: Beban) => boolean) | undefined;
  let lintas = false;
  const pakaiKonteks = (k: KonteksInstruksi): boolean => {
    const r = bacaKonteks(p, k);
    if (r.galat) return false;
    g = r.g;
    sem = r.sem;
    warisan = !!g && modelWarisan(g);
    ktxKini = k;
    return true;
  };
  const cocok = (sasaran: Sasaran) => {
    const c = cocokkanBeban(p, ktxKini, sasaran);
    // lintas periode: tidak ada yang cocok di satu periode bukan kesalahan (kode yang tidak dikenal tetap kesalahan)
    if (lintas && c.galat.length && c.galat.every((x) => x.startsWith('Tidak ada beban yang cocok'))) return { ...c, galat: [], beban: [] };
    return saring ? { ...c, beban: c.beban.filter(saring) } : c;
  };
  const hariKerja = p.polaReguler.length;
  // diperbarui setelah op master yang menambah, mengubah kode, atau menghapus data master
  let peta = petaKode(p);
  const slotLama = new Set<string>();
  let adaUbahJp = false;

  const ubahSatu = (id: string, fn: (b: Beban) => void) => {
    const nid = bebanUntukDiubah(p, g, id);
    ubahBebanWaris(p, nid, fn);
    return nid;
  };
  const kegiatanSaja = (t: string) => {
    if (!g) hasil.galat.push(`${t}: hanya berlaku pada kegiatan (kunci ruang kegiatan). Pilih kegiatan dulu.`);
    return !!g;
  };

  const setJp = (b: Beban, baru: number, t: string): void => {
    if (!Number.isInteger(baru) || baru < 0 || baru > MAKS_JP_BEBAN) {
      hasil.galat.push(`${t}: ${kodeBeban(p, b)} akan menjadi ${baru} JP (harus bilangan bulat 0 sampai ${MAKS_JP_BEBAN}).`);
      return;
    }
    if (baru === b.jp) return;
    const label = kodeBeban(p, b);
    const lama = b.jp;
    const tandaRombel = g && warisan && !g.rombelTerdampak?.includes(b.rombelId);
    const nid = ubahSatu(b.id, (x) => {
      x.jp = baru;
      if (x.pola && x.pola.reduce((a, n) => a + n, 0) !== baru) {
        delete x.pola;
        hasil.peringatan.push(`${label}: pola pertemuan dihapus karena tidak cocok dengan ${baru} JP.`);
      }
    });
    hasil.perubahan.push({ teks: `${label}: ${lama} → ${baru} JP${tandaRombel ? ` (kelas ${p.master.rombel.find((r) => r.id === b.rombelId)?.kode ?? '?'} menjadi kelas terdampak kegiatan)` : ''}` });
    adaUbahJp = true;
    for (const v of p.versi) for (const sl of v.slots) if (sl.bebanId === b.id || sl.bebanId === nid) slotLama.add(sl.id);
  };

  const proses = (ins: Instruksi, idx: number): void => {
    const t = `Instruksi ${idx + 1} (${ins.op})`;
    switch (ins.op) {
      case 'ubahJp': {
        const c = cocok(ins.sasaran);
        if (c.galat.length) return void hasil.galat.push(...c.galat.map((x) => `${t}: ${x}`));
        for (const b of c.beban) {
          const baru = ins.jp !== undefined ? ins.jp : ins.kali !== undefined ? Math.round(b.jp * ins.kali) : b.jp + (ins.tambah ?? 0);
          setJp(b, baru, t);
        }
        break;
      }
      case 'kurangiKelebihan': {
        const c = cocok(ins.sasaran);
        if (c.galat.length) return void hasil.galat.push(...c.galat.map((x) => `${t}: ${x}`));
        const kk = kebutuhanKapasitas(p, ktxKini);
        const lebih = new Map(kk.kelas.filter((x) => x.selisih > 0).map((x) => [x.id, x]));
        const perKelas = new Map<string, Beban[]>();
        for (const b of c.beban) if (lebih.has(b.rombelId) && !b.nonTatapMuka && !b.paralel) perKelas.set(b.rombelId, [...(perKelas.get(b.rombelId) ?? []), b]);
        if (!perKelas.size) {
          if (!lintas) hasil.peringatan.push(`${t}: tidak ada kelas yang kebutuhan JP-nya melebihi kapasitas (${kk.kapasitas} JP) dengan beban yang cocok sasaran, jadi tidak ada yang dikurangi.`);
          break;
        }
        for (const [rombelId, pool] of perKelas) {
          const info = lebih.get(rombelId) as { kode: string; butuh: number; selisih: number };
          // kurangi satu JP demi satu JP dari beban yang JP-nya terbesar; tiap beban tetap sisa minimal 1 JP
          const jp = new Map(pool.map((b) => [b.id, b.jp]));
          let sisa = info.selisih;
          while (sisa > 0) {
            const calon = [...pool].filter((b) => (jp.get(b.id) as number) > 1).sort((a, b) => (jp.get(b.id) as number) - (jp.get(a.id) as number) || a.id.localeCompare(b.id))[0];
            if (!calon) break;
            jp.set(calon.id, (jp.get(calon.id) as number) - 1);
            sisa -= 1;
          }
          if (sisa > 0) hasil.peringatan.push(`${info.kode}: kebutuhan ${info.butuh} JP, kapasitas ${kk.kapasitas} JP; dari beban yang cocok hanya bisa dikurangi ${info.selisih - sisa} JP, ${sisa} JP masih melebihi kapasitas.`);
          for (const b of pool) setJp(b, jp.get(b.id) as number, t);
        }
        hasil.peringatan.push(`${t}: JP dikurangi hanya pada kelas yang melebihi kapasitas, sebesar selisihnya, dari beban yang cocok sasaran (JP terbesar dikurangi lebih dulu, tiap beban minimal 1 JP, beban paralel tidak disentuh).`);
        break;
      }
      case 'samakanBeban': {
        const [jenisDari, ...sisaDari] = ins.dari.split(':');
        const idDari2 = sisaDari.join(':');
        const ktxDari: KonteksInstruksi = jenisDari === 'kegiatan' ? { kegiatanId: idDari2 } : { semesterId: idDari2 };
        if (jenisDari === 'semester' && !daftarSemester(p).some((x) => x.id === idDari2)) return void hasil.galat.push(`${t}: semester asal "${idDari2}" tidak dikenal (lihat daftar SEMESTER pada DATA).`);
        const bacaDari = bacaKonteks(p, ktxDari);
        if (bacaDari.galat) return void hasil.galat.push(`${t}: ${bacaDari.galat}`);
        const sama = jenisDari === 'kegiatan' ? g?.id === idDari2 : !g && sem?.id === idDari2;
        if (sama) {
          if (!lintas) hasil.galat.push(`${t}: periode asal sama dengan periode yang diubah. Pilih periode asal yang berbeda.`);
          break;
        }
        const labelDari = labelKonteks(p, ktxDari);
        const sasar = ins.sasaran ?? {};
        const tujuan = cocok(sasar);
        if (tujuan.galat.length) return void hasil.galat.push(...tujuan.galat.map((x) => `${t}: ${x}`));
        const asal = cocokkanBeban(p, ktxDari, sasar).beban.filter((b) => !b.nonTatapMuka);
        const target = tujuan.beban.filter((b) => !b.nonTatapMuka);
        const kelompok = (l: Beban[]) => {
          const m = new Map<string, Beban[]>();
          for (const b of l) m.set(`${b.rombelId}|${b.mapelId}`, [...(m.get(`${b.rombelId}|${b.mapelId}`) ?? []), b]);
          return m;
        };
        const mAsal = kelompok(asal);
        const mTarget = kelompok(target);
        const kodeR = (id: string) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
        const kodeM = (id: string) => p.master.mapel.find((m) => m.id === id)?.kode ?? '?';
        // per kelas: daftar "MAPEL JP" yang hanya ada di satu sisi, lalu kelas dengan daftar sama dikelompokkan
        const hanyaTujuan = new Map<string, string[]>();
        const hanyaAsal = new Map<string, string[]>();
        const tidakPasti: string[] = [];
        const kelasTarget = new Set(target.map((b) => b.rombelId));
        let disamakan = 0;
        let sudahSama = 0;
        for (const [kunci, lt] of [...mTarget].sort(([a], [b]) => a.localeCompare(b))) {
          const [rombelId, mapelId] = kunci.split('|') as [string, string];
          const la = mAsal.get(kunci);
          if (!la) {
            hanyaTujuan.set(rombelId, [...(hanyaTujuan.get(rombelId) ?? []), `${kodeM(mapelId)} ${jpRombel(lt)}`]);
            continue;
          }
          const totalAsal = jpRombel(la);
          if (jpRombel(lt) === totalAsal) {
            sudahSama++;
            continue;
          }
          // satu beban di periode ini: ikut total JP mapel itu di periode asal (mis. dipecah per guru di sana)
          if (lt.length === 1) {
            setJp(lt[0] as Beban, totalAsal, t);
            disamakan++;
            continue;
          }
          const sisaA = [...la];
          const pasangan: [Beban, Beban][] = [];
          for (const b of lt) {
            const i = sisaA.findIndex((x) => x.guruId === b.guruId);
            if (i >= 0) pasangan.push([b, sisaA.splice(i, 1)[0] as Beban]);
          }
          if (pasangan.length !== lt.length || sisaA.length) {
            tidakPasti.push(`${kodeR(rombelId)} · ${kodeM(mapelId)}`);
            continue;
          }
          for (const [b, a] of pasangan)
            if (b.jp !== a.jp) {
              setJp(b, a.jp, t);
              disamakan++;
            } else sudahSama++;
        }
        for (const [kunci, la] of [...mAsal].sort(([a], [b]) => a.localeCompare(b))) {
          const [rombelId, mapelId] = kunci.split('|') as [string, string];
          if (mTarget.has(kunci) || !kelasTarget.has(rombelId)) continue;
          hanyaAsal.set(rombelId, [...(hanyaAsal.get(rombelId) ?? []), `${kodeM(mapelId)} ${jpRombel(la)}`]);
        }
        const daftarKelas = (m: Map<string, string[]>) => {
          const grup = new Map<string, string[]>();
          for (const [rombelId, l] of m) {
            const k = [...l].sort().join(', ');
            grup.set(k, [...(grup.get(k) ?? []), kodeR(rombelId)]);
          }
          return [...grup].map(([k, kelas]) => `${kelas.sort((x, y) => x.localeCompare(y, 'id', { numeric: true })).join(', ')}: ${k}`).join('; ');
        };
        hasil.peringatan.push(`${disamakan} beban disamakan JP-nya dengan ${labelDari}${sudahSama ? `, ${sudahSama} mapel kelas sudah sama` : ''}.`);
        if (hanyaTujuan.size) hasil.peringatan.push(`Hanya ada di periode ini, tidak ada di ${labelDari}, jadi TIDAK diubah (hapus atau ubah dengan instruksi tersendiri bila perlu); format "mapel JP": ${daftarKelas(hanyaTujuan)}.`);
        if (hanyaAsal.size) hasil.peringatan.push(`Hanya ada di ${labelDari}, tidak ada di periode ini, jadi TIDAK ditambahkan (tambahkan dengan instruksi tersendiri bila perlu); format "mapel JP": ${daftarKelas(hanyaAsal)}.`);
        if (tidakPasti.length) hasil.peringatan.push(`Tidak bisa dipasangkan dengan pasti (jumlah atau guru beban berbeda), tidak diubah: ${[...new Set(tidakPasti)].join(', ')}.`);
        const kk = kebutuhanKapasitas(p, ktxKini);
        const masih = new Map<number, string[]>();
        for (const x of kk.kelas) if (x.selisih > 0 && kelasTarget.has(x.id)) masih.set(x.butuh, [...(masih.get(x.butuh) ?? []), x.kode]);
        if (masih.size) hasil.peringatan.push(`Setelah disamakan, kebutuhan JP masih melebihi kapasitas (${kk.kapasitas} JP): ${[...masih].map(([b, l]) => `${l.join(', ')} = ${b} JP`).join('; ')}.`);
        break;
      }
      case 'hapusBeban': {
        const c = cocok(ins.sasaran);
        if (c.galat.length) return void hasil.galat.push(...c.galat.map((x) => `${t}: ${x}`));
        for (const b of c.beban) {
          hasil.perubahan.push({ teks: `${kodeBeban(p, b)}: dihapus (${b.jp} JP)` });
          if (g && warisan) hapusBebanKegiatan(p, g, b.id);
          else {
            p.beban = p.beban.filter((x) => x.id !== b.id);
            for (const v of p.versi) v.slots = v.slots.filter((s) => s.bebanId !== b.id);
          }
        }
        break;
      }
      case 'tambahBeban': {
        const galatLokal: string[] = [];
        const mapelId = idDari(peta.mapel, ins.mapel, 'mapel', galatLokal);
        const guruId = idDari(peta.guru, ins.guru, 'guru', galatLokal);
        const rombelIds = ins.rombel.map((k) => idDari(peta.rombel, k, 'rombel', galatLokal));
        if (ins.jp < 0 || ins.jp > MAKS_JP_BEBAN) galatLokal.push(`jp harus 0 sampai ${MAKS_JP_BEBAN}.`);
        if (galatLokal.length || !mapelId || !guruId) return void hasil.galat.push(...galatLokal.map((x) => `${t}: ${x}`));
        const tdk = tanpaPelajaranPada(p, g, sem);
        for (const rombelId of rombelIds) {
          if (!rombelId) continue;
          const kodeR = p.master.rombel.find((r) => r.id === rombelId)?.kode ?? '?';
          if (tdk.has(rombelId)) {
            // pada instruksi lintas periode, kelas yang tidak aktif di satu periode dilewati; pada satu periode itu kesalahan
            if (lintas) hasil.peringatan.push(`${t}: kelas ${kodeR} tidak aktif pada periode ini, dilewati.`);
            else hasil.galat.push(`${t}: kelas ${kodeR} tidak aktif pada periode ini.`);
            continue;
          }
          const versiId = g?.versiId && (warisan || p.beban.some((b) => b.versiId)) ? g.versiId : g ? undefined : tandaBebanInduk(p, sem);
          if (g && warisan) jadikanTerdampak(p, g, rombelId);
          const b: Beban = { id: `b${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, rombelId, mapelId, guruId, jp: ins.jp, timGuruIds: [], ruangPrioritas: [], ruangTerlarang: [], ...(versiId ? { versiId } : {}) };
          p.beban.push(b);
          hasil.perubahan.push({ teks: `${kodeBeban(p, b)}: beban baru ${ins.jp} JP` });
        }
        break;
      }
      case 'ruangBeban': {
        // satu konsep: ruang prioritas/terlarang beban ditulis sebagai aturan mapel Akses ruang (kelas + mapel) pada periode sasaran
        const t2 = g ?? sem;
        if (!t2) return void hasil.galat.push(`${t}: tidak ada semester atau kegiatan sasaran.`);
        const c = cocok(ins.sasaran);
        const gl: string[] = [...c.galat];
        const prioritas = ins.prioritas?.map((k) => idDari(peta.ruang, k, 'ruang', gl));
        const terlarang = ins.terlarang?.map((k) => idDari(peta.ruang, k, 'ruang', gl));
        if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        const pr = prioritas?.filter((x): x is string => !!x);
        const tl = terlarang?.filter((x): x is string => !!x);
        if (pr && tl && pr.some((x) => tl.includes(x))) return void hasil.galat.push(`${t}: ruang yang sama tidak boleh menjadi prioritas sekaligus terlarang.`);
        const tujuan = g ? ` (hanya kegiatan ${g.nama})` : '';
        for (const b of c.beban) {
          const sebelum = prioritasMapel(p, sem, g)[b.id] ?? b.ruangPrioritas;
          const bagian: string[] = [];
          if (pr) {
            aturMapelBeban(p, sem, g, b, 'boleh', pr);
            bagian.push(`prioritas ${kodeRuang(p, sebelum)} → ${kodeRuang(p, pr)}`);
          }
          if (tl) {
            aturMapelBeban(p, sem, g, b, 'tidak', tl);
            bagian.push(`terlarang → ${kodeRuang(p, tl)}`);
          }
          // pengecualian lama yang menempel di beban dilepas supaya aturan mapel yang berlaku
          if (b.ruangPrioritas.length || b.ruangTerlarang.length) ubahSatu(b.id, (x) => { if (pr) x.ruangPrioritas = []; if (tl) x.ruangTerlarang = []; });
          hasil.perubahan.push({ teks: `${kodeBeban(p, b)}: aturan mapel ${bagian.join('; ')}${tujuan}` });
        }
        break;
      }
      case 'guruTidakTersedia': {
        const gl: string[] = [];
        const guruId = idDari(peta.guru, ins.guru, 'guru', gl);
        const hari = ins.hari.map((h) => {
          const i = hariKeIndeks(h, hariKerja);
          if (i < 0) gl.push(`Hari tidak dikenal atau di luar hari kerja: "${h}".`);
          return i;
        });
        for (const j of ins.jam ?? []) if (j < 1 || j > 14) gl.push(`Nomor jam harus 1 sampai 14 (nomor jam pelajaran), bukan ${j}.`);
        if (gl.length || !guruId) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        for (const h of hari) {
          const a: Aturan = { id: idAturan(), jenis: 'guruTidakTersedia', guruId, hari: h, jam: ins.jam ? [...ins.jam] : [] };
          (g ? (g.aturan ??= []) : p.aturan).push(a);
          hasil.perubahan.push({ teks: `Guru ${ins.guru} tidak tersedia ${NAMA_HARI[h]}${ins.jam?.length ? ` jam ${ins.jam.join(', ')}` : ' sehari penuh'}${g ? ` (hanya kegiatan ${g.nama})` : ''}` });
        }
        break;
      }
      case 'hapusGuruTidakTersedia': {
        const gl: string[] = [];
        const guruId = idDari(peta.guru, ins.guru, 'guru', gl);
        const hari = ins.hari?.map((h) => {
          const i = hariKeIndeks(h, hariKerja);
          if (i < 0) gl.push(`Hari tidak dikenal atau di luar hari kerja: "${h}".`);
          return i;
        });
        if (gl.length || !guruId) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        const tempat = g ? g.aturan ?? [] : p.aturan;
        const tujuan = g ? ` (hanya kegiatan ${g.nama})` : '';
        const kena = tempat.filter((a): a is Extract<Aturan, { jenis: 'guruTidakTersedia' }> => a.jenis === 'guruTidakTersedia' && a.guruId === guruId && (!hari || hari.includes(a.hari)));
        if (!kena.length) return void hasil.galat.push(`${t}: tidak ada aturan guru ${ins.guru} tidak tersedia${hari ? ` pada ${ins.hari?.join(', ')}` : ''}${g ? ` di kegiatan ${g.nama}` : ' di jadwal induk'}.`);
        const buang = new Set<string>();
        const awal = hasil.perubahan.length;
        for (const a of kena) {
          if (!ins.jam?.length) {
            buang.add(a.id);
            hasil.perubahan.push({ teks: `Guru ${ins.guru} tersedia lagi ${NAMA_HARI[a.hari]}${a.jam.length ? ` jam ${a.jam.join(', ')}` : ' sehari penuh'}${tujuan}` });
            continue;
          }
          if (!a.jam.length) return void hasil.galat.push(`${t}: guru ${ins.guru} tidak tersedia sehari penuh pada ${NAMA_HARI[a.hari]}. Hapus hari itu seluruhnya, lalu tambahkan lagi jam yang tetap tidak tersedia dengan guruTidakTersedia.`);
          const sisa = a.jam.filter((j) => !ins.jam?.includes(j));
          const lepas = a.jam.filter((j) => ins.jam?.includes(j));
          if (!lepas.length) continue;
          if (sisa.length) a.jam = sisa;
          else buang.add(a.id);
          hasil.perubahan.push({ teks: `Guru ${ins.guru} tersedia lagi ${NAMA_HARI[a.hari]} jam ${lepas.join(', ')}${sisa.length ? ` (masih tidak tersedia jam ${sisa.join(', ')})` : ''}${tujuan}` });
        }
        if (g && g.aturan) g.aturan = g.aturan.filter((a) => !buang.has(a.id));
        else if (!g) p.aturan = p.aturan.filter((a) => !buang.has(a.id));
        if (hasil.perubahan.length === awal) hasil.galat.push(`${t}: guru ${ins.guru} memang tidak punya aturan tidak tersedia pada jam ${ins.jam?.join(', ')} hari itu.`);
        break;
      }
      case 'ubahBeban': {
        const c = cocok(ins.sasaran);
        const gl: string[] = [...c.galat];
        const guruId = ins.guru ? idDari(peta.guru, ins.guru, 'guru', gl) : undefined;
        const timId = (l?: string[]) => l?.map((k) => idDari(peta.guru, k, 'guru', gl)).filter((x): x is string => !!x);
        const tambahTim = timId(ins.timTambah), hapusTim = timId(ins.timHapus), gantiTim = timId(ins.timGanti);
        if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        const kodeG = (id: string) => p.master.guru.find((x) => x.id === id)?.kode ?? '?';
        const guruBaru = guruId ? p.master.guru.find((x) => x.id === guruId) : undefined;
        for (const b of c.beban) {
          const label = kodeBeban(p, b);
          const bagian: string[] = [];
          if (ins.pola && ins.pola.reduce((a, n) => a + n, 0) !== b.jp) {
            hasil.galat.push(`${t}: pola ${ins.pola.join('+')} berjumlah ${ins.pola.reduce((a, n) => a + n, 0)} JP, tidak sama dengan ${label} (${b.jp} JP).`);
            continue;
          }
          const utama = guruId ?? b.guruId;
          let tim = gantiTim ? [...new Set(gantiTim)] : [...new Set([...b.timGuruIds, ...(tambahTim ?? [])])].filter((i) => !(hapusTim ?? []).includes(i));
          if (tim.includes(utama)) {
            tim = tim.filter((i) => i !== utama);
            if (guruId && b.timGuruIds.includes(guruId)) hasil.peringatan.push(`${label}: ${kodeG(guruId)} dilepas dari tim karena menjadi guru utama.`);
            else if (tambahTim?.includes(utama) || gantiTim?.includes(utama)) hasil.peringatan.push(`${label}: ${kodeG(utama)} adalah guru utama, jadi tidak dimasukkan ke tim.`);
          }
          const gantiGuru = !!guruId && guruId !== b.guruId;
          const gantiTimnya = tim.join() !== b.timGuruIds.join();
          const gantiParalel = ins.paralel !== undefined && (ins.paralel ?? undefined) !== b.paralel;
          const gantiPola = ins.pola !== undefined && (ins.pola ?? []).join() !== (b.pola ?? []).join();
          if (gantiGuru) bagian.push(`guru ${kodeG(b.guruId)} → ${kodeG(guruId as string)}`);
          if (gantiTimnya) bagian.push(`tim ${b.timGuruIds.map(kodeG).join('+') || 'kosong'} → ${tim.map(kodeG).join('+') || 'kosong'}`);
          if (gantiParalel) bagian.push(`paralel ${b.paralel ?? 'tidak'} → ${ins.paralel ?? 'tidak'}`);
          if (gantiPola) bagian.push(`pola ${b.pola?.join('+') ?? 'bebas'} → ${ins.pola?.join('+') ?? 'bebas'}`);
          if (!bagian.length) continue;
          const nid = ubahSatu(b.id, (x) => {
            if (gantiGuru) x.guruId = guruId as string;
            if (gantiTimnya) x.timGuruIds = [...tim];
            if (gantiParalel) {
              if (ins.paralel) x.paralel = ins.paralel;
              else delete x.paralel;
            }
            if (gantiPola) {
              if (ins.pola) x.pola = [...ins.pola];
              else delete x.pola;
            }
          });
          hasil.perubahan.push({ teks: `${label}: ${bagian.join('; ')}${g ? ` (hanya kegiatan ${g.nama})` : ''}` });
          if (guruBaru?.mapelIds?.length && !guruBaru.mapelIds.includes(b.mapelId)) hasil.peringatan.push(`${label}: mapel ini tidak ada di daftar "mapel yang diampu" ${guruBaru.kode}.`);
          const ber = p.versi.some((v) => v.slots.some((sl) => sl.bebanId === b.id || sl.bebanId === nid));
          if (ber && (guruId || tambahTim?.length || gantiTim?.length)) hasil.peringatan.push(`${label}: jadwal yang sudah tersusun ikut memakai guru baru dan bisa bentrok. Periksa Conflict Inspector, atau jalankan Susun dengan cara Pertahankan.`);
          if (ins.pola && (ins.paralel ?? b.paralel)) hasil.peringatan.push(`${label}: beban kelompok paralel, jadi pola pertemuan diabaikan penyusun.`);
          if (ins.pola && ber) hasil.peringatan.push(`${label}: pola dipakai saat Susun dari nol; blok yang sudah ada di grid tidak berubah.`);
        }
        break;
      }
      case 'aksesRuang': {
        const t2 = g ?? sem;
        if (!t2) return void hasil.galat.push(`${t}: tidak ada semester atau kegiatan sasaran.`);
        const tujuan = g ? `hanya kegiatan ${g.nama}` : 'jadwal induk';
        if (ins.hapusSemua) {
          if (t2.akses?.length) hasil.perubahan.push({ teks: `Semua aturan akses ruang (${t2.akses.length}) dihapus (${tujuan})` });
          delete t2.akses;
          break;
        }
        const gl: string[] = [];
        const ruangIds = (ins.ruang ?? []).map((k) => idDari(peta.ruang, k, 'ruang', gl)).filter((x): x is string => !!x);
        const rombelIds = (ins.rombel ?? []).map((k) => idDari(peta.rombel, k, 'rombel', gl)).filter((x): x is string => !!x);
        const guruIds = (ins.guru ?? []).map((k) => idDari(peta.guru, k, 'guru', gl)).filter((x): x is string => !!x);
        const mapelIds = (ins.mapel ?? []).map((k) => idDari(peta.mapel, k, 'mapel', gl)).filter((x): x is string => !!x);
        // kategori diuraikan menjadi mapel berkategori itu yang punya beban (mapel tanpa beban tidak dijadwalkan); mapel baru kelak tidak ikut otomatis
        const dariKategori: string[] = [];
        for (const k of ins.kategori ?? []) {
          const semua = p.master.mapel.filter((m) => norm(kategoriMapel(m, p.master.mapel)) === norm(k));
          if (!semua.length) {
            const ada = [...new Set(p.master.mapel.map((m) => kategoriMapel(m, p.master.mapel)))];
            gl.push(`Kategori mapel tidak dikenal: "${k}" (yang ada: ${ada.join(', ')}).`);
            continue;
          }
          const dipakai = semua.filter((m) => p.beban.some((b) => b.mapelId === m.id));
          if (!dipakai.length) gl.push(`Kategori "${k}" tidak punya mapel yang dijadwalkan (belum ada beban).`);
          for (const m of dipakai) if (!mapelIds.includes(m.id)) (mapelIds.push(m.id), dariKategori.push(m.kode));
        }
        const tingkat = (ins.tingkat ?? []).map((v) => p.master.rombel.find((r) => norm(r.tingkat) === norm(v))?.tingkat ?? (gl.push(`Angkatan tidak dikenal: "${v}".`), ''));
        const jurusan = (ins.jurusan ?? []).map((v) => p.master.rombel.find((r) => norm(r.jurusan) === norm(v))?.jurusan ?? (gl.push(`Jurusan tidak dikenal: "${v}".`), ''));
        if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        // bentuk sederhana ditulis sebagai sel matriks (kelas/guru/mapel × ruang) supaya tidak menumpuk aturan kembar; selebihnya satu aturan baru
        // semua bentuk ditulis sebagai sel matriks (tidak ada aturan yang hanya tampil di Pemeriksaan); yang tidak punya tempat ditolak
        const semuaRuang = p.master.ruang.filter(ruangDijadwalkan).map((u) => u.id);
        if (!tulisAksesSederhana(t2, { mapelIds, guruIds, rombelIds, tingkat, jurusan }, ruangIds, ins.status as StatusAkses, ins.lainnya, semuaRuang)) {
          return void hasil.galat.push(`${t} (aksesRuang): bentuk aturan ini tidak punya tempat di matriks (${ins.status === 'utama' && !rombelIds.length ? 'Utama hanya untuk kelas tertentu, satu ruang per kelas' : 'isi ruang, atau ubah lingkupnya'}). Tidak ditulis.`);
        }
        const siapaKelas = ins.rombel?.length ? ins.rombel.join(', ') : `${ins.tingkat?.length ? `kelas ${ins.tingkat.join('+')}` : 'semua kelas'}${ins.jurusan?.length ? ` jurusan ${ins.jurusan.join('+')}` : ''}`;
        const siapaGuru = ins.guru?.length ? `guru ${ins.guru.join(', ')} di ${ins.rombel?.length || ins.tingkat?.length || ins.jurusan?.length ? siapaKelas : 'semua kelas yang diajarnya'}` : siapaKelas;
        const namaMapel = [...(ins.mapel ?? []), ...(ins.kategori?.length ? [`kategori ${ins.kategori.join(', ')} (${dariKategori.join(', ') || '—'})`] : [])];
        const siapa = namaMapel.length ? `mapel ${namaMapel.join(', ')}${ins.guru?.length ? ` (guru ${ins.guru.join(', ')})` : ''} di ${siapaKelas}` : siapaGuru;
        const statusTeks = namaMapel.length ? (ins.status === 'tidak' ? 'ruang terlarang' : ins.status === 'cadangan' ? 'ruang cadangan (dipakai hanya bila ruang lain penuh)' : ins.ruang?.length ? 'ruang prioritas' : 'tanpa ruang prioritas') : ins.status;
        hasil.perubahan.push({ teks: `Akses ruang ${siapa}: ${statusTeks}${ins.ruang?.length ? ` ${ins.ruang.join(', ')}` : ''}${ins.lainnya ? `; ruang lain ${ins.lainnya === 'tidak' ? 'tidak boleh' : 'hanya cadangan'}` : ''} (${tujuan})` });
        break;
      }
      case 'kunciRuang': {
        if (!kegiatanSaja(t) || !g) return;
        const gl: string[] = [];
        const ruangIds = ins.ruang.map((k) => idDari(peta.ruang, k, 'ruang', gl)).filter((x): x is string => !!x);
        const hari = ins.hari?.map((h) => {
          const i = hariKeIndeks(h, hariKerja);
          if (i < 0) gl.push(`Hari tidak dikenal atau di luar hari kerja: "${h}".`);
          return i;
        });
        if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        g.ruangKunci = [...(g.ruangKunci ?? []), { id: `kr${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, ruangIds, ...(hari?.length ? { hari } : {}), ...(ins.mulai ? { mulai: ins.mulai, selesai: ins.selesai } : {}) }];
        hasil.perubahan.push({ teks: `Ruang dikunci selama ${g.nama}: ${ins.ruang.join(', ')}${ins.hari?.length ? ` (${ins.hari.join(', ')})` : ''}${ins.mulai ? ` ${ins.mulai}–${ins.selesai}` : ''}` });
        break;
      }
      case 'pindahRuang':
      case 'pindahSlot':
        terapkanSlot(p, g, sem, ins, idx, hasil);
        break;
      case 'hapusAkses':
      case 'profilRuang':
      case 'bagiUtama':
        terapkanRuang(p, g, sem, ins, t, peta, hasil);
        break;
      case 'waliKelas':
      case 'guruWali':
      case 'mapelDiampu':
      case 'ubahMapel':
      case 'ubahRuang':
      case 'tambahGuru':
      case 'ubahGuru':
      case 'hapusGuru':
      case 'tambahMapel':
      case 'hapusMapel':
      case 'tambahRombel':
      case 'ubahRombel':
      case 'hapusRombel':
      case 'tambahRuang':
      case 'hapusRuang': {
        hasil.perubahan.push(...terapkanMaster(p, ins, t, hasil.galat));
        peta = petaKode(p);
        break;
      }
      case 'aturPreferensi':
      case 'jenisRuangMapel':
      case 'identitas':
      case 'denah':
      case 'kaldik':
      case 'hariEfektif': {
        const baris = terapkanPengaturan(p, ins, t, hasil.galat);
        hasil.perubahan.push(...baris);
        break;
      }
      case 'tambahKegiatan':
      case 'ubahKegiatan':
      case 'geserKegiatan':
      case 'salinKegiatan':
      case 'hapusKegiatan':
        terapkanKalender(p, ins, t, hasil);
        break;
      case 'tambahSemester':
      case 'ubahSemester':
      case 'hapusSemester':
      case 'salinBebanSemester':
        terapkanSemester(p, ins, t, hasil, ktxKini);
        break;
      case 'tambahSkemaJam':
      case 'ubahSkemaJam':
      case 'hapusSkemaJam':
      case 'tambahSkemaMingguan':
      case 'ubahSkemaMingguan':
      case 'hapusSkemaMingguan':
      case 'hariKerja':
        terapkanSkema(p, ins, t, hasil);
        break;
      case 'kosongkanJadwal': {
        const fokus = g ? g.id : sem ? `sem:${sem.id}` : '';
        const r = fokus ? rencanaKosongkan(p, fokus) : null;
        if (!r) return void hasil.galat.push(`${t}: tidak ada semester atau kegiatan sasaran yang punya jadwal untuk dikosongkan.`);
        if (!r.hapus) return void hasil.peringatan.push(`${t}: jadwal ${r.nama} sudah kosong, tidak ada yang dihapus.`);
        const n = kosongkanJadwal(p, fokus);
        hasil.perubahan.push({ teks: `Jadwal ${r.nama} dikosongkan: ${n} pertemuan dihapus dari grid (beban, aturan, dan periode lain tetap)${g && modelWarisan(g) ? '; kelas yang ikut jadwal induk tidak berubah' : ''}` });
        break;
      }
      case 'susun':
        if (ins.cara === 'induk' && !(g && warisan)) return void hasil.galat.push(`${t}: cara "induk" (mulai dari jadwal induk) hanya untuk kegiatan; pada jadwal induk pakai "nol" atau "lengkapi".`);
        hasil.susun = { ...(ins.cara ? { cara: ins.cara } : {}), ...(ins.detik ? { detik: ins.detik } : {}), ...(ins.lunak !== undefined ? { lunak: ins.lunak } : {}), ...(ins.berani !== undefined ? { berani: ins.berani } : {}) };
        break;
      case 'ruangKelas': {
        const t2 = g ?? sem;
        if (!t2) return void hasil.galat.push(`${t}: tidak ada semester atau kegiatan sasaran.`);
        const gl: string[] = [];
        const baru: [string, string, string, string][] = [];
        for (const [kodeKelas, kodeRuang] of Object.entries(ins.kelas ?? {})) {
          const rid = idDari(peta.rombel, kodeKelas, 'rombel', gl);
          const uid = kodeRuang.trim() === '' ? '' : idDari(peta.ruang, kodeRuang, 'ruang', gl);
          if (rid !== undefined && uid !== undefined) baru.push([rid, uid, kodeKelas, kodeRuang.trim()]);
        }
        if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
        for (const [rid, uid, kk, kr] of baru) {
          // satu konsep: ruang tetap kelas = aturan Akses ruang berstatus Utama untuk kelas itu pada periode sasaran
          const utamaKelas = (a: AturanAkses) => a.status === 'utama' && !a.subjek.guruIds?.length && !a.subjek.mapelIds?.length && a.subjek.rombelIds?.length === 1 && a.subjek.rombelIds[0] === rid;
          const sisa = (t2.akses ?? []).filter((a) => !utamaKelas(a));
          t2.akses = uid ? [...sisa, { id: idAkses(), subjek: { rombelIds: [rid] }, ruangIds: [uid], status: 'utama', catatan: 'Ruang tetap kelas (asisten)' }] : sisa;
          if (!t2.akses.length) delete t2.akses;
          if (t2.ruangKelas && rid in t2.ruangKelas) { delete t2.ruangKelas[rid]; if (!Object.keys(t2.ruangKelas).length) delete t2.ruangKelas; }
          hasil.perubahan.push({ teks: `Ruang tetap ${kk}: ${kr || 'dikosongkan'}${g ? ` (hanya kegiatan ${g.nama})` : ''}` });
        }
        if (ins.mutlak !== undefined) {
          setRuangKelasMutlak(t2, g ? ins.mutlak : ins.mutlak ? undefined : false);
          hasil.perubahan.push({ teks: `Ruang tetap kelas ${ins.mutlak ? 'mengalahkan' : 'tidak mengalahkan'} ruang prioritas mapel` });
        }
        if (ins.abaikanPrioritas !== undefined) {
          if (g) g.abaikanPrioritas = ins.abaikanPrioritas;
          else if (ins.abaikanPrioritas) t2.abaikanPrioritas = true;
          else delete t2.abaikanPrioritas;
          hasil.perubahan.push({ teks: `Ruang prioritas beban ${ins.abaikanPrioritas ? 'diabaikan' : 'dipakai lagi'}${g ? ` (hanya kegiatan ${g.nama})` : ''}` });
        }
        break;
      }
    }
  };
  /** Menjalankan satu instruksi pada setiap konteks periodenya; baris hasil diberi nama periode. */
  const jalankanLintas = (ins: Instruksi, idx: number, periode: PeriodeInstruksi): void => {
    const t = `Instruksi ${idx + 1} (${ins.op})`;
    const { konteks, galat: gl, eksplisit } = perluasPeriode(p, periode);
    if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
    const adaSemester = new Set(konteks.filter((k) => !k.kegiatanId).map((k) => k.semesterId));
    lintas = true;
    const sudah = new Set<string>();
    const lihatUmum = new Set<string>();
    const awalUbah = hasil.perubahan.length;
    for (const k of konteks) {
      if (!pakaiKonteks(k)) continue;
      const indukIkut = !!g && !!adaSemester.has(semesterKegiatan(p, g)?.id);
      if (ins.op === 'kunciRuang' && !g && !eksplisit) continue; // "semua": kunci ruang hanya untuk kegiatan
      if (ins.op === 'tambahBeban' && g && indukIkut) continue; // beban baru di induk otomatis diwarisi kegiatan
      const idKegiatan = g?.versiId;
      saring = ins.op === 'kurangiKelebihan'
        ? (b) => !(g && warisan && indukIkut && b.versiId !== idKegiatan)
        : (b) => {
            if (sudah.has(b.id)) return false;
            if (g && warisan && indukIkut && b.versiId !== idKegiatan) return false; // diwarisi dari induk yang ikut diubah
            sudah.add(b.id);
            return true;
          };
      const label = labelKonteks(p, k);
      const awalBaris = hasil.perubahan.length;
      const awalPer = hasil.peringatan.length;
      proses(ins, idx);
      for (let i = awalBaris; i < hasil.perubahan.length; i++) {
        const b = hasil.perubahan[i] as BarisPerubahan;
        b.teks = `[${label}] ${b.teks}`;
      }
      const baru = hasil.peringatan.splice(awalPer);
      for (const x of baru) {
        if (x.startsWith(t)) {
          if (!lihatUmum.has(x)) {
            lihatUmum.add(x);
            hasil.peringatan.push(x);
          }
        } else hasil.peringatan.push(`[${label}] ${x}`);
      }
    }
    saring = undefined;
    lintas = false;
    if (hasil.perubahan.length === awalUbah && !hasil.galat.length) hasil.peringatan.push(`${t}: tidak ada beban atau kegiatan yang cocok pada periode yang dipilih, jadi tidak ada yang berubah.`);
  };

  daftar.forEach((ins, idx) => {
    const awalBaris = hasil.perubahan.length;
    const per = 'periode' in ins ? ins.periode : undefined;
    if (per) jalankanLintas(ins, idx, per);
    else proses(ins, idx);
    for (let i = awalBaris; i < hasil.perubahan.length; i++) {
      const b = hasil.perubahan[i] as BarisPerubahan;
      b.instruksi = idx;
      b.jenis ??= JENIS_OP[ins.op];
    }
  });

  if (adaUbahJp && slotLama.size) hasil.peringatan.push('Slot jadwal yang sudah ada tidak diubah oleh perubahan JP. Jalankan Susun Otomatis (Lengkapi atau Mulai dari jadwal induk) agar jadwal mengikuti JP baru.');
  if (hasil.galat.length) {
    // semua-atau-tidak-sama-sekali: kembalikan keadaan semula
    for (const k of Object.keys(p) as (keyof Proyek)[]) delete (p as unknown as Record<string, unknown>)[k];
    Object.assign(p, cadangan);
    return { ...hasil, ok: false, perubahan: [] };
  }
  return hasil;
}

/** Pratinjau: menerapkan instruksi pada salinan, `p` tidak berubah. `proyek` hanya ada bila berhasil. */
export function rencanakan(p: Proyek, ktx: KonteksInstruksi, daftar: Instruksi[]): HasilTerapkan & { proyek?: Proyek } {
  const salinan = structuredClone(p);
  const h = terapkanInstruksi(salinan, ktx, daftar);
  return h.ok ? { ...h, proyek: salinan } : h;
}
