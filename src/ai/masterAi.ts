import { usulKodeGuru, usulKodeMapel } from '../model/kode';
import { hapusMaster, pemakaiMaster, type TabelMaster } from '../model/pemakaiMaster';
import type { Guru, Mapel, Proyek, Rombel, Ruang } from '../model/tipe';
import { idBaru } from '../ui/util';

/**
 * Data master yang boleh diubah asisten: wali kelas, guru wali, mapel yang diampu guru, menambah, mengubah, dan menghapus guru,
 * mapel, rombel, dan ruang. Berlaku global (bukan per periode). Penghapusan memakai pemeriksaan yang sama dengan layar Master
 * Data: data yang masih dipakai (beban, slot, aturan, wali, elemen) ditolak. Guru boleh disebut dengan KODE atau NAMA (nama dicocokkan di
 * perangkat ini, jadi daftar nama tidak pernah dikirim ke Google; hanya yang diketik admin di chat yang ikut terkirim).
 */
export type OpMaster =
  | { op: 'waliKelas'; pasangan?: Record<string, string | null>; rombel?: string[]; guru?: string | null }
  | { op: 'guruWali'; pasangan?: Record<string, string[]>; rombel?: string[]; tambah?: string[]; hapus?: string[]; ganti?: string[] }
  | { op: 'mapelDiampu'; guru: string; tambah?: string[]; hapus?: string[]; ganti?: string[] }
  /** kode, nama, dan induk hanya bila `mapel` berisi satu kode */
  | { op: 'ubahMapel'; mapel: string[]; kategori?: string | null; kode?: string; nama?: string; induk?: string | null }
  /** kode dan nama hanya bila `ruang` berisi satu kode */
  | { op: 'ubahRuang'; ruang: string[]; jenis?: Ruang['jenis']; dijadwalkan?: boolean; bersama?: boolean; kategori?: string | null; kode?: string; nama?: string }
  | { op: 'tambahGuru'; nama: string; kode?: string; mapel?: string[] }
  | { op: 'ubahGuru'; guru: string; nama?: string; kode?: string }
  | { op: 'hapusGuru'; guru: string[] }
  | { op: 'tambahMapel'; nama: string; kode?: string; induk?: string; kategori?: string }
  | { op: 'hapusMapel'; mapel: string[] }
  /** kelas berbentuk "X TE 5" (tingkat, jurusan, nomor) */
  | { op: 'tambahRombel'; kelas: string[]; jpButuh?: number }
  | { op: 'ubahRombel'; rombel: string; kode?: string; tingkat?: Rombel['tingkat']; jurusan?: string; nomor?: number; jpButuh?: number | null }
  | { op: 'hapusRombel'; rombel: string[] }
  | { op: 'tambahRuang'; nama: string; kode?: string; jenis?: Ruang['jenis']; kategori?: string; dijadwalkan?: boolean; bersama?: boolean }
  | { op: 'hapusRuang'; ruang: string[] };

export const DAFTAR_OP_MASTER = ['waliKelas', 'guruWali', 'mapelDiampu', 'ubahMapel', 'ubahRuang', 'tambahGuru', 'ubahGuru', 'hapusGuru', 'tambahMapel', 'hapusMapel', 'tambahRombel', 'ubahRombel', 'hapusRombel', 'tambahRuang', 'hapusRuang'] as const;
const TINGKAT: Rombel['tingkat'][] = ['X', 'XI', 'XII'];

/** "X TE 5" → tingkat X, jurusan TE, nomor 5. */
export function uraiKodeRombel(kode: string): { tingkat: Rombel['tingkat']; jurusan: string; nomor: number } | null {
  const m = /^(XII|XI|X)\s+(\S(?:.*\S)?)\s+(\d+)$/i.exec(kode.trim());
  if (!m) return null;
  return { tingkat: (m[1] as string).toUpperCase() as Rombel['tingkat'], jurusan: (m[2] as string).trim(), nomor: Number(m[3]) };
}
const JENIS: Ruang['jenis'][] = ['teori', 'praktik', 'lab', 'lapangan', 'nonbelajar'];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const teks = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const daftar = (x: unknown): string[] | null => (Array.isArray(x) && x.every(teks) ? (x as string[]).map((v) => v.trim()) : null);

/** Nama tanpa gelar dan tanda baca: "Puji Hartini, ST., M.Pd." → "puji hartini"; "Drs. Budi" → "budi". */
export function namaInti(s: string): string {
  const depan = s.split(',')[0] ?? s;
  return depan.toLowerCase().replace(/\./g, ' ').split(/\s+/).filter((t) => t && !['drs', 'dra', 'dr', 'ir', 'h', 'hj', 'prof'].includes(t)).join(' ');
}

/** Mencari guru dari kode atau nama. Mengembalikan guru, atau pesan galat bila tidak ada / ambigu. */
export function cariGuru(p: Proyek, acuan: string): { guru?: Guru; galat?: string } {
  const a = acuan.trim();
  const kode = p.master.guru.filter((g) => norm(g.kode) === norm(a));
  if (kode.length === 1) return { guru: kode[0] };
  const penuh = p.master.guru.filter((g) => norm(g.nama) === norm(a));
  if (penuh.length === 1) return { guru: penuh[0] };
  const inti = namaInti(a);
  if (inti) {
    const sama = p.master.guru.filter((g) => namaInti(g.nama) === inti);
    if (sama.length === 1) return { guru: sama[0] };
    if (sama.length > 1) return { galat: `nama "${a}" cocok dengan ${sama.length} guru (${sama.map((g) => g.kode).join(', ')}); sebut kodenya` };
    const mirip = p.master.guru.filter((g) => namaInti(g.nama).includes(inti) || inti.includes(namaInti(g.nama)));
    if (mirip.length === 1 && inti.length >= 4) return { guru: mirip[0] };
    if (mirip.length > 1) return { galat: `nama "${a}" mirip dengan ${mirip.length} guru (${mirip.map((g) => g.kode).join(', ')}); sebut kodenya` };
  }
  return { galat: `guru "${a}" tidak ditemukan (pakai kode guru atau nama sesuai Master Data)` };
}

const cariRombel = (p: Proyek, kode: string) => p.master.rombel.find((r) => norm(r.kode) === norm(kode));
const cariMapel = (p: Proyek, kode: string) => p.master.mapel.find((m) => norm(m.kode) === norm(kode));

export function uraiMaster(x: Record<string, unknown>, t: string, galat: string[]): OpMaster | null {
  const n = galat.length;
  const op = String(x.op);
  const tolak = (boleh: string[]) => {
    for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !boleh.includes(k)) galat.push(`${t} (${op}): bidang tidak dikenal "${k}".`);
  };
  const kosong = (pesan: string) => galat.push(`${t} (${op}): ${pesan}`);
  if (op === 'waliKelas') {
    tolak(['pasangan', 'rombel', 'guru']);
    const hasil: Extract<OpMaster, { op: 'waliKelas' }> = { op };
    if (x.pasangan !== undefined) {
      if (!adaObjek(x.pasangan) || !Object.keys(x.pasangan).length) kosong('pasangan harus objek {"kode kelas": "kode atau nama guru"} (null = kosongkan wali kelas).');
      else {
        const ps: Record<string, string | null> = {};
        for (const [k, v] of Object.entries(x.pasangan)) {
          if (v === null || v === '') ps[k] = null;
          else if (teks(v)) ps[k] = v.trim();
          else kosong(`wali kelas ${k} harus kode atau nama guru (satu guru saja), atau null.`);
        }
        hasil.pasangan = ps;
      }
    }
    if (x.rombel !== undefined) {
      const r = daftar(x.rombel);
      if (!r?.length) kosong('rombel harus daftar kode kelas.');
      else hasil.rombel = r;
      if (x.guru === null || x.guru === '') hasil.guru = null;
      else if (teks(x.guru)) hasil.guru = x.guru.trim();
      else kosong('guru wajib diisi (satu kode atau nama guru, atau null untuk mengosongkan).');
    } else if (x.guru !== undefined) kosong('guru hanya bersama rombel.');
    if (!hasil.pasangan && !hasil.rombel) kosong('isi pasangan atau rombel + guru.');
    return galat.length > n ? null : hasil;
  }
  if (op === 'guruWali') {
    tolak(['pasangan', 'rombel', 'tambah', 'hapus', 'ganti']);
    const hasil: Extract<OpMaster, { op: 'guruWali' }> = { op };
    if (x.pasangan !== undefined) {
      if (!adaObjek(x.pasangan) || !Object.keys(x.pasangan).length) kosong('pasangan harus objek {"kode kelas": ["guru", ...]} (menggantikan seluruh guru wali kelas itu).');
      else {
        const ps: Record<string, string[]> = {};
        for (const [k, v] of Object.entries(x.pasangan)) {
          const d = daftar(v);
          if (!d) kosong(`guru wali ${k} harus daftar kode atau nama guru.`);
          else ps[k] = d;
        }
        hasil.pasangan = ps;
      }
    }
    if (x.rombel !== undefined) {
      const r = daftar(x.rombel);
      if (!r?.length) kosong('rombel harus daftar kode kelas.');
      else hasil.rombel = r;
    }
    for (const k of ['tambah', 'hapus', 'ganti'] as const) {
      if (x[k] === undefined) continue;
      const d = daftar(x[k]);
      if (!d) kosong(`${k} harus daftar kode atau nama guru.`);
      else hasil[k] = d;
    }
    const adaAksi = hasil.tambah || hasil.hapus || hasil.ganti;
    if (!hasil.pasangan && !(hasil.rombel && adaAksi)) kosong('isi pasangan, atau rombel dengan tambah/hapus/ganti.');
    if (hasil.pasangan && (hasil.rombel || adaAksi)) kosong('pasangan tidak bisa digabung dengan rombel/tambah/hapus/ganti.');
    return galat.length > n ? null : hasil;
  }
  if (op === 'mapelDiampu') {
    tolak(['guru', 'tambah', 'hapus', 'ganti']);
    if (!teks(x.guru)) kosong('guru wajib (kode atau nama).');
    const hasil: Extract<OpMaster, { op: 'mapelDiampu' }> = { op, guru: teks(x.guru) ? x.guru.trim() : '' };
    for (const k of ['tambah', 'hapus', 'ganti'] as const) {
      if (x[k] === undefined) continue;
      const d = daftar(x[k]);
      if (!d) kosong(`${k} harus daftar kode mapel.`);
      else hasil[k] = d;
    }
    if (!hasil.tambah && !hasil.hapus && !hasil.ganti) kosong('isi tambah, hapus, atau ganti.');
    return galat.length > n ? null : hasil;
  }
  if (op === 'ubahMapel') {
    tolak(['mapel', 'kategori', 'kode', 'nama', 'induk']);
    const m = daftar(x.mapel);
    if (!m?.length) kosong('mapel harus daftar kode mapel.');
    const hasil: Extract<OpMaster, { op: 'ubahMapel' }> = { op, mapel: m ?? [] };
    if (x.kategori !== undefined) {
      if (x.kategori === null || x.kategori === '') hasil.kategori = null;
      else if (teks(x.kategori)) hasil.kategori = x.kategori.trim();
      else kosong('kategori harus teks, atau null = otomatis.');
    }
    for (const k of ['kode', 'nama'] as const) {
      if (x[k] === undefined) continue;
      if (teks(x[k])) hasil[k] = (x[k] as string).trim();
      else kosong(`${k} harus teks.`);
    }
    if (x.induk !== undefined) {
      if (x.induk === null || x.induk === '') hasil.induk = null;
      else if (teks(x.induk)) hasil.induk = x.induk.trim();
      else kosong('induk harus kode mapel induk, atau null = bukan elemen.');
    }
    if ((hasil.kode || hasil.nama || hasil.induk !== undefined) && (m?.length ?? 0) > 1) kosong('kode, nama, dan induk hanya untuk satu mapel per instruksi.');
    if (hasil.kategori === undefined && !hasil.kode && !hasil.nama && hasil.induk === undefined) kosong('isi minimal satu: kategori, kode, nama, induk.');
    return galat.length > n ? null : hasil;
  }
  if (op === 'ubahRuang') {
    tolak(['ruang', 'jenis', 'dijadwalkan', 'bersama', 'kategori', 'kode', 'nama']);
    const r = daftar(x.ruang);
    if (!r?.length) kosong('ruang harus daftar kode ruang.');
    const hasil: Extract<OpMaster, { op: 'ubahRuang' }> = { op, ruang: r ?? [] };
    if (x.jenis !== undefined) {
      if (JENIS.includes(x.jenis as Ruang['jenis'])) hasil.jenis = x.jenis as Ruang['jenis'];
      else kosong(`jenis harus salah satu dari ${JENIS.join(', ')}.`);
    }
    for (const k of ['dijadwalkan', 'bersama'] as const) {
      if (x[k] === undefined) continue;
      if (typeof x[k] === 'boolean') hasil[k] = x[k] as boolean;
      else kosong(`${k} harus true atau false.`);
    }
    if (x.kategori !== undefined) {
      if (x.kategori === null || x.kategori === '') hasil.kategori = null;
      else if (teks(x.kategori)) hasil.kategori = x.kategori.trim();
      else kosong('kategori harus teks atau null (otomatis).');
    }
    for (const k of ['kode', 'nama'] as const) {
      if (x[k] === undefined) continue;
      if (teks(x[k])) hasil[k] = (x[k] as string).trim();
      else kosong(`${k} harus teks.`);
    }
    if ((hasil.kode || hasil.nama) && (r?.length ?? 0) > 1) kosong('kode dan nama hanya untuk satu ruang per instruksi.');
    if (hasil.jenis === undefined && hasil.dijadwalkan === undefined && hasil.bersama === undefined && hasil.kategori === undefined && !hasil.kode && !hasil.nama) kosong('isi minimal satu: jenis, dijadwalkan, bersama, kategori, kode, nama.');
    return galat.length > n ? null : hasil;
  }
  if (op === 'tambahGuru') {
    tolak(['nama', 'kode', 'mapel']);
    if (!teks(x.nama)) kosong('nama wajib.');
    const hasil: Extract<OpMaster, { op: 'tambahGuru' }> = { op, nama: teks(x.nama) ? x.nama.trim() : '' };
    if (x.kode !== undefined) {
      if (teks(x.kode)) hasil.kode = x.kode.trim();
      else kosong('kode harus teks.');
    }
    if (x.mapel !== undefined) {
      const d = daftar(x.mapel);
      if (!d) kosong('mapel harus daftar kode mapel.');
      else hasil.mapel = d;
    }
    return galat.length > n ? null : hasil;
  }
  if (op === 'ubahGuru') {
    tolak(['guru', 'nama', 'kode']);
    if (!teks(x.guru)) kosong('guru wajib (kode atau nama lama).');
    const hasil: Extract<OpMaster, { op: 'ubahGuru' }> = { op, guru: teks(x.guru) ? x.guru.trim() : '' };
    for (const k of ['nama', 'kode'] as const) {
      if (x[k] === undefined) continue;
      if (teks(x[k])) hasil[k] = (x[k] as string).trim();
      else kosong(`${k} baru harus teks.`);
    }
    if (!hasil.nama && !hasil.kode) kosong('isi nama baru dan/atau kode baru.');
    return galat.length > n ? null : hasil;
  }
  if (op === 'hapusGuru' || op === 'hapusMapel' || op === 'hapusRombel' || op === 'hapusRuang') {
    const bidang = op === 'hapusGuru' ? 'guru' : op === 'hapusMapel' ? 'mapel' : op === 'hapusRombel' ? 'rombel' : 'ruang';
    tolak([bidang]);
    const d = typeof x[bidang] === 'string' && teks(x[bidang]) ? [(x[bidang] as string).trim()] : daftar(x[bidang]);
    if (!d?.length) kosong(`${bidang} harus daftar kode${bidang === 'guru' ? ' atau nama guru' : ''}, minimal satu.`);
    return galat.length > n ? null : ({ op, [bidang]: d } as unknown as OpMaster);
  }
  if (op === 'tambahMapel') {
    tolak(['nama', 'kode', 'induk', 'kategori']);
    if (!teks(x.nama)) kosong('nama wajib.');
    const hasil: Extract<OpMaster, { op: 'tambahMapel' }> = { op, nama: teks(x.nama) ? x.nama.trim() : '' };
    for (const k of ['kode', 'induk', 'kategori'] as const) {
      if (x[k] === undefined || x[k] === null || x[k] === '') continue;
      if (teks(x[k])) hasil[k] = (x[k] as string).trim();
      else kosong(`${k} harus teks.`);
    }
    return galat.length > n ? null : hasil;
  }
  if (op === 'tambahRombel') {
    tolak(['kelas', 'jpButuh']);
    const d = typeof x.kelas === 'string' && teks(x.kelas) ? [x.kelas.trim()] : daftar(x.kelas);
    if (!d?.length) kosong('kelas harus daftar kode kelas berbentuk "X TE 5", minimal satu.');
    else for (const k of d) if (!uraiKodeRombel(k)) kosong(`kode kelas "${k}" harus berbentuk tingkat jurusan nomor, mis. "X TE 5".`);
    const hasil: Extract<OpMaster, { op: 'tambahRombel' }> = { op, kelas: d ?? [] };
    if (x.jpButuh !== undefined) {
      if (typeof x.jpButuh === 'number' && Number.isInteger(x.jpButuh) && x.jpButuh >= 0) hasil.jpButuh = x.jpButuh;
      else kosong('jpButuh harus bilangan bulat 0 atau lebih.');
    }
    return galat.length > n ? null : hasil;
  }
  if (op === 'ubahRombel') {
    tolak(['rombel', 'kode', 'tingkat', 'jurusan', 'nomor', 'jpButuh']);
    if (!teks(x.rombel)) kosong('rombel wajib (satu kode kelas).');
    const hasil: Extract<OpMaster, { op: 'ubahRombel' }> = { op, rombel: teks(x.rombel) ? x.rombel.trim() : '' };
    for (const k of ['kode', 'jurusan'] as const) {
      if (x[k] === undefined) continue;
      if (teks(x[k])) hasil[k] = (x[k] as string).trim();
      else kosong(`${k} harus teks.`);
    }
    if (x.tingkat !== undefined) {
      const tg = typeof x.tingkat === 'string' ? x.tingkat.trim().toUpperCase() : '';
      if (TINGKAT.includes(tg as Rombel['tingkat'])) hasil.tingkat = tg as Rombel['tingkat'];
      else kosong('tingkat harus X, XI, atau XII.');
    }
    if (x.nomor !== undefined) {
      if (typeof x.nomor === 'number' && Number.isInteger(x.nomor) && x.nomor >= 1) hasil.nomor = x.nomor;
      else kosong('nomor harus bilangan bulat 1 atau lebih.');
    }
    if (x.jpButuh !== undefined) {
      if (x.jpButuh === null) hasil.jpButuh = null;
      else if (typeof x.jpButuh === 'number' && Number.isInteger(x.jpButuh) && x.jpButuh >= 0) hasil.jpButuh = x.jpButuh;
      else kosong('jpButuh harus bilangan bulat 0 atau lebih, atau null untuk mengosongkan.');
    }
    if (!hasil.kode && !hasil.tingkat && !hasil.jurusan && hasil.nomor === undefined && hasil.jpButuh === undefined) kosong('isi minimal satu: kode, tingkat, jurusan, nomor, jpButuh.');
    return galat.length > n ? null : hasil;
  }
  // tambahRuang
  tolak(['nama', 'kode', 'jenis', 'kategori', 'dijadwalkan', 'bersama']);
  if (!teks(x.nama)) kosong('nama wajib.');
  const hasil: Extract<OpMaster, { op: 'tambahRuang' }> = { op: 'tambahRuang', nama: teks(x.nama) ? x.nama.trim() : '' };
  for (const k of ['kode', 'kategori'] as const) {
    if (x[k] === undefined || x[k] === null || x[k] === '') continue;
    if (teks(x[k])) hasil[k] = (x[k] as string).trim();
    else kosong(`${k} harus teks.`);
  }
  if (x.jenis !== undefined) {
    if (JENIS.includes(x.jenis as Ruang['jenis'])) hasil.jenis = x.jenis as Ruang['jenis'];
    else kosong(`jenis harus salah satu dari ${JENIS.join(', ')}.`);
  }
  for (const k of ['dijadwalkan', 'bersama'] as const) {
    if (x[k] === undefined) continue;
    if (typeof x[k] === 'boolean') hasil[k] = x[k] as boolean;
    else kosong(`${k} harus true atau false.`);
  }
  return galat.length > n ? null : hasil;
}

type Baris = { teks: string; jenis: 'ubah' | 'tambah' | 'hapus' };

/** Menerapkan op master pada `p` (diubah di tempat). Galat ditambahkan ke `galat`; baris perubahan dikembalikan. */
export function terapkanMaster(p: Proyek, ins: OpMaster, t: string, galat: string[]): Baris[] {
  const baris: Baris[] = [];
  const guruDari = (acuan: string): Guru | undefined => {
    const r = cariGuru(p, acuan);
    if (r.galat) galat.push(`${t}: ${r.galat}.`);
    return r.guru;
  };
  const rombelDari = (kode: string) => {
    const r = cariRombel(p, kode);
    if (!r) galat.push(`${t}: kelas "${kode}" tidak ada.`);
    return r;
  };
  const kodeGuru = (id?: string) => p.master.guru.find((g) => g.id === id)?.kode ?? '—';
  if (ins.op === 'waliKelas') {
    const pasangan = ins.pasangan ?? Object.fromEntries((ins.rombel ?? []).map((k) => [k, ins.guru ?? null]));
    for (const [kode, acuan] of Object.entries(pasangan)) {
      const r = rombelDari(kode);
      const g = acuan === null ? undefined : guruDari(acuan);
      if (!r || (acuan !== null && !g)) continue;
      const lama = r.waliKelasId;
      if ((g?.id ?? undefined) === lama) continue;
      if (g) r.waliKelasId = g.id;
      else delete r.waliKelasId;
      baris.push({ teks: `Wali kelas ${r.kode}: ${kodeGuru(lama)} → ${g ? g.kode : 'kosong'}`, jenis: 'ubah' });
    }
    return baris;
  }
  if (ins.op === 'guruWali') {
    const aksi = (kode: string, mode: 'ganti' | 'tambah' | 'hapus', acuan: string[]) => {
      const r = rombelDari(kode);
      if (!r) return;
      const gs = acuan.map(guruDari);
      if (gs.some((g) => !g)) return;
      const ids = (gs as Guru[]).map((g) => g.id);
      const lama = r.guruWaliIds ?? [];
      const baru = mode === 'ganti' ? [...new Set(ids)] : mode === 'tambah' ? [...new Set([...lama, ...ids])] : lama.filter((i) => !ids.includes(i));
      if (baru.join() === lama.join()) return;
      if (baru.length) r.guruWaliIds = baru;
      else delete r.guruWaliIds;
      baris.push({ teks: `Guru wali ${r.kode}: ${lama.map(kodeGuru).join(', ') || 'kosong'} → ${baru.map(kodeGuru).join(', ') || 'kosong'}`, jenis: 'ubah' });
    };
    if (ins.pasangan) for (const [kode, gs] of Object.entries(ins.pasangan)) aksi(kode, 'ganti', gs);
    else for (const kode of ins.rombel ?? []) for (const mode of ['ganti', 'tambah', 'hapus'] as const) if (ins[mode]) aksi(kode, mode, ins[mode] as string[]);
    return baris;
  }
  if (ins.op === 'mapelDiampu') {
    const g = guruDari(ins.guru);
    if (!g) return [];
    const ubah = (l: string[] | undefined) => (l ?? []).map((k) => {
      const m = cariMapel(p, k);
      if (!m) galat.push(`${t}: mapel "${k}" tidak ada.`);
      return m?.id;
    });
    const tambah = ubah(ins.tambah), hapus = ubah(ins.hapus), ganti = ins.ganti ? ubah(ins.ganti) : undefined;
    if ([...tambah, ...hapus, ...(ganti ?? [])].some((x) => !x)) return [];
    const lama = g.mapelIds ?? [];
    const baru = ganti ? (ganti as string[]) : [...lama, ...(tambah as string[])].filter((i, n, a) => a.indexOf(i) === n && !(hapus as string[]).includes(i));
    const kode = (ids: string[]) => ids.map((i) => p.master.mapel.find((m) => m.id === i)?.kode ?? '?').join(', ') || 'tidak dibatasi';
    if (baru.join() === lama.join()) return [];
    if (baru.length) g.mapelIds = baru;
    else delete g.mapelIds;
    return [{ teks: `Mapel yang diampu ${g.kode}: ${kode(lama)} → ${kode(baru)}`, jenis: 'ubah' }];
  }
  if (ins.op === 'ubahMapel') {
    for (const k of ins.mapel) {
      const m = cariMapel(p, k);
      if (!m) {
        galat.push(`${t}: mapel "${k}" tidak ada.`);
        continue;
      }
      const ubah: string[] = [];
      if (ins.kode !== undefined) {
        const kode = ins.kode.toUpperCase();
        if (p.master.mapel.some((x) => x.id !== m.id && norm(x.kode) === norm(kode))) {
          galat.push(`${t}: kode mapel "${kode}" sudah dipakai.`);
          continue;
        }
        if (kode !== m.kode) ubah.push(`kode ${m.kode} → ${kode}`);
      }
      let induk: Mapel | null | undefined;
      if (ins.induk !== undefined && ins.induk !== null) {
        induk = cariMapel(p, ins.induk);
        if (!induk) {
          galat.push(`${t}: mapel induk "${ins.induk}" tidak ada.`);
          continue;
        }
        if (induk.id === m.id || induk.induk) {
          galat.push(`${t}: ${induk.kode} tidak bisa menjadi induk (${induk.id === m.id ? 'mapel itu sendiri' : `${induk.kode} sendiri elemen`}).`);
          continue;
        }
        if (p.master.mapel.some((x) => x.induk === m.id)) {
          galat.push(`${t}: ${m.kode} punya elemen sendiri, jadi tidak bisa dijadikan elemen mapel lain.`);
          continue;
        }
      } else if (ins.induk === null) induk = null;
      if (ins.kode !== undefined) m.kode = ins.kode.toUpperCase();
      if (ins.nama !== undefined && ins.nama !== m.nama) {
        ubah.push(`nama ${m.nama} → ${ins.nama}`);
        m.nama = ins.nama;
      }
      if (induk !== undefined && (induk?.id ?? undefined) !== m.induk) {
        const kodeLama = p.master.mapel.find((x) => x.id === m.induk)?.kode;
        ubah.push(`induk ${kodeLama ?? 'bukan elemen'} → ${induk?.kode ?? 'bukan elemen'}`);
        if (induk) m.induk = induk.id;
        else delete m.induk;
      }
      if (ins.kategori !== undefined) {
        const lama = m.kategori;
        if (ins.kategori) m.kategori = ins.kategori;
        else delete m.kategori;
        if (lama !== m.kategori) ubah.push(`kategori ${lama ?? 'otomatis'} → ${m.kategori ?? 'otomatis'}`);
      }
      if (ubah.length) baris.push({ teks: `Mapel ${m.kode}: ${ubah.join('; ')}`, jenis: 'ubah' });
    }
    return baris;
  }
  if (ins.op === 'ubahRuang') {
    for (const k of ins.ruang) {
      const r = p.master.ruang.find((x) => norm(x.kode) === norm(k));
      if (!r) {
        galat.push(`${t}: ruang "${k}" tidak ada.`);
        continue;
      }
      const ubah: string[] = [];
      if (ins.kode !== undefined) {
        const kode = ins.kode.toUpperCase();
        if (p.master.ruang.some((x) => x.id !== r.id && norm(x.kode) === norm(kode))) {
          galat.push(`${t}: kode ruang "${kode}" sudah dipakai.`);
          continue;
        }
        if (kode !== r.kode) {
          ubah.push(`kode ${r.kode} → ${kode}`);
          r.kode = kode;
        }
      }
      if (ins.nama !== undefined && ins.nama !== r.nama) {
        ubah.push(`nama ${r.nama} → ${ins.nama}`);
        r.nama = ins.nama;
      }
      if (ins.jenis && ins.jenis !== r.jenis) {
        ubah.push(`jenis ${r.jenis} → ${ins.jenis}`);
        r.jenis = ins.jenis;
      }
      if (ins.dijadwalkan !== undefined && ins.dijadwalkan !== (r.dijadwalkan !== false)) {
        ubah.push(`ikut dijadwalkan ${ins.dijadwalkan ? 'ya' : 'tidak'}`);
        if (ins.dijadwalkan) delete r.dijadwalkan;
        else r.dijadwalkan = false;
      }
      if (ins.bersama !== undefined && ins.bersama !== !!r.bersama) {
        ubah.push(`dipakai bersama ${ins.bersama ? 'ya' : 'tidak'}`);
        if (ins.bersama) r.bersama = true;
        else delete r.bersama;
      }
      if (ins.kategori !== undefined && (ins.kategori ?? undefined) !== r.kategori) {
        ubah.push(`kategori ${r.kategori ?? 'otomatis'} → ${ins.kategori ?? 'otomatis'}`);
        if (ins.kategori) r.kategori = ins.kategori;
        else delete r.kategori;
      }
      if (ubah.length) baris.push({ teks: `Ruang ${r.kode}: ${ubah.join('; ')}`, jenis: 'ubah' });
    }
    return baris;
  }
  if (ins.op === 'tambahGuru') {
    const kode = ins.kode ?? usulKodeGuru(ins.nama, p.master.guru.map((g) => g.kode));
    if (p.master.guru.some((g) => norm(g.kode) === norm(kode))) {
      galat.push(`${t}: kode guru "${kode}" sudah dipakai.`);
      return [];
    }
    const mapelIds = (ins.mapel ?? []).map((k) => {
      const m = cariMapel(p, k);
      if (!m) galat.push(`${t}: mapel "${k}" tidak ada.`);
      return m?.id;
    });
    if (mapelIds.some((x) => !x)) return [];
    p.master.guru.push({ id: idBaru('g'), nama: ins.nama, kode, ...(mapelIds.length ? { mapelIds: mapelIds as string[] } : {}) });
    return [{ teks: `Guru baru ${kode} · ${ins.nama}`, jenis: 'tambah' }];
  }
  if (ins.op === 'ubahGuru') {
    const g = guruDari(ins.guru);
    if (!g) return [];
    const ubah: string[] = [];
    if (ins.kode !== undefined) {
      const kode = ins.kode.toUpperCase();
      if (!/^[A-Z]{1,3}$/.test(kode)) {
        galat.push(`${t}: kode guru berupa 1–3 huruf (A–Z), bukan "${ins.kode}".`);
        return [];
      }
      if (p.master.guru.some((x) => x.id !== g.id && x.kode.toUpperCase() === kode)) {
        galat.push(`${t}: kode guru "${kode}" sudah dipakai.`);
        return [];
      }
      if (kode !== g.kode) ubah.push(`kode ${g.kode} → ${kode}`);
      g.kode = kode;
    }
    if (ins.nama !== undefined && ins.nama !== g.nama) {
      ubah.push(`nama ${g.nama} → ${ins.nama}`);
      g.nama = ins.nama;
    }
    return ubah.length ? [{ teks: `Guru ${g.kode}: ${ubah.join('; ')}`, jenis: 'ubah' }] : [];
  }
  if (ins.op === 'hapusGuru' || ins.op === 'hapusMapel' || ins.op === 'hapusRombel' || ins.op === 'hapusRuang') {
    const tabel: TabelMaster = ins.op === 'hapusGuru' ? 'guru' : ins.op === 'hapusMapel' ? 'mapel' : ins.op === 'hapusRombel' ? 'rombel' : 'ruang';
    const label = { guru: 'Guru', mapel: 'Mapel', rombel: 'Kelas', ruang: 'Ruang' }[tabel];
    const acuan: string[] = ins.op === 'hapusGuru' ? ins.guru : ins.op === 'hapusMapel' ? ins.mapel : ins.op === 'hapusRombel' ? ins.rombel : ins.ruang;
    for (const a of acuan) {
      let item: { id: string; kode: string; nama?: string } | undefined;
      if (tabel === 'guru') item = guruDari(a);
      else {
        item = (p.master[tabel] as { id: string; kode: string; nama?: string }[]).find((x) => norm(x.kode) === norm(a));
        if (!item) galat.push(`${t}: ${label.toLowerCase()} "${a}" tidak ada.`);
      }
      if (!item) continue;
      const pakai = pemakaiMaster(p, tabel, item.id);
      if (pakai.length) {
        galat.push(`${t}: ${label} ${item.kode} masih dipakai (${pakai.join('; ')}), jadi tidak dihapus. Lepaskan pemakaiannya dulu.`);
        continue;
      }
      hapusMaster(p, tabel, item.id);
      baris.push({ teks: `${label} ${item.kode}${item.nama ? ` · ${item.nama}` : ''} dihapus`, jenis: 'hapus' });
    }
    return baris;
  }
  if (ins.op === 'tambahMapel') {
    const kode = (ins.kode ?? usulKodeMapel(ins.nama, p.master.mapel.map((m) => m.kode))).toUpperCase();
    if (p.master.mapel.some((m) => norm(m.kode) === norm(kode))) {
      galat.push(`${t}: kode mapel "${kode}" sudah dipakai.`);
      return [];
    }
    let induk: Mapel | undefined;
    if (ins.induk) {
      induk = cariMapel(p, ins.induk);
      if (!induk) {
        galat.push(`${t}: mapel induk "${ins.induk}" tidak ada.`);
        return [];
      }
      if (induk.induk) {
        galat.push(`${t}: ${induk.kode} sendiri elemen, jadi tidak bisa menjadi induk.`);
        return [];
      }
    }
    p.master.mapel.push({ id: idBaru('m'), nama: ins.nama, kode, ...(induk ? { induk: induk.id } : {}), ...(ins.kategori ? { kategori: ins.kategori } : {}) });
    return [{ teks: `Mapel baru ${kode} · ${ins.nama}${induk ? ` (elemen ${induk.kode})` : ''}`, jenis: 'tambah' }];
  }
  if (ins.op === 'tambahRombel') {
    for (const k of ins.kelas) {
      const u = uraiKodeRombel(k);
      if (!u) continue;
      const kode = `${u.tingkat} ${u.jurusan.toUpperCase()} ${u.nomor}`;
      if (p.master.rombel.some((r) => norm(r.kode) === norm(kode))) {
        galat.push(`${t}: kelas "${kode}" sudah ada.`);
        continue;
      }
      p.master.rombel.push({ id: idBaru('r'), tingkat: u.tingkat, jurusan: u.jurusan.toUpperCase(), nomor: u.nomor, kode, ...(ins.jpButuh !== undefined ? { jpButuh: ins.jpButuh } : {}) });
      baris.push({ teks: `Kelas baru ${kode}`, jenis: 'tambah' });
    }
    return baris;
  }
  if (ins.op === 'ubahRombel') {
    const r = rombelDari(ins.rombel);
    if (!r) return [];
    const ubah: string[] = [];
    const kodeLamaPola = norm(r.kode) === norm(`${r.tingkat} ${r.jurusan} ${r.nomor}`);
    if (ins.tingkat && ins.tingkat !== r.tingkat) {
      ubah.push(`tingkat ${r.tingkat} → ${ins.tingkat}`);
      r.tingkat = ins.tingkat;
    }
    if (ins.jurusan && ins.jurusan.toUpperCase() !== r.jurusan) {
      ubah.push(`jurusan ${r.jurusan} → ${ins.jurusan.toUpperCase()}`);
      r.jurusan = ins.jurusan.toUpperCase();
    }
    if (ins.nomor !== undefined && ins.nomor !== r.nomor) {
      ubah.push(`nomor ${r.nomor} → ${ins.nomor}`);
      r.nomor = ins.nomor;
    }
    // Kode ikut berubah bila sebelumnya mengikuti pola "tingkat jurusan nomor" dan tidak diberi kode baru.
    const kode = ins.kode !== undefined ? ins.kode.toUpperCase() : ubah.length && kodeLamaPola ? `${r.tingkat} ${r.jurusan} ${r.nomor}` : r.kode;
    if (p.master.rombel.some((x) => x.id !== r.id && norm(x.kode) === norm(kode))) {
      galat.push(`${t}: kode kelas "${kode}" sudah dipakai.`);
      return [];
    }
    if (kode !== r.kode) {
      ubah.push(`kode ${r.kode} → ${kode}`);
      r.kode = kode;
    }
    if (ins.jpButuh !== undefined && (ins.jpButuh ?? undefined) !== r.jpButuh) {
      ubah.push(`JP data sumber ${r.jpButuh ?? 'kosong'} → ${ins.jpButuh ?? 'kosong'}`);
      if (ins.jpButuh === null) delete r.jpButuh;
      else r.jpButuh = ins.jpButuh;
    }
    return ubah.length ? [{ teks: `Kelas ${r.kode}: ${ubah.join('; ')}`, jenis: 'ubah' }] : [];
  }
  // tambahRuang
  const n = p.master.ruang.length + 1;
  let kodeRuang = (ins.kode ?? `R${n}`).toUpperCase();
  if (!ins.kode) for (let i = n; p.master.ruang.some((r) => norm(r.kode) === norm(kodeRuang)); i++) kodeRuang = `R${i + 1}`;
  if (p.master.ruang.some((r) => norm(r.kode) === norm(kodeRuang))) {
    galat.push(`${t}: kode ruang "${kodeRuang}" sudah dipakai.`);
    return [];
  }
  const ruang: Ruang = { id: idBaru('u'), kode: kodeRuang, nama: ins.nama, jenis: ins.jenis ?? 'teori' };
  if (ins.kategori) ruang.kategori = ins.kategori;
  if (ins.bersama) ruang.bersama = true;
  if (ins.dijadwalkan === false) ruang.dijadwalkan = false;
  p.master.ruang.push(ruang);
  return [{ teks: `Ruang baru ${kodeRuang} · ${ins.nama} (${ruang.jenis})`, jenis: 'tambah' }];
}

/** Keadaan wali dan mapel diampu untuk AI (hanya kode). */
export function ringkasMaster(p: Proyek): string {
  const kode = (id?: string) => p.master.guru.find((g) => g.id === id)?.kode;
  const wali = p.master.rombel.filter((r) => r.waliKelasId || r.guruWaliIds?.length).map((r) => `${r.kode}: wali=${kode(r.waliKelasId) ?? '-'}${r.guruWaliIds?.length ? `, guruWali=${r.guruWaliIds.map(kode).join('+')}` : ''}`);
  const diampu = p.master.guru.filter((g) => g.mapelIds?.length).length;
  return `WALI KELAS (satu guru per kelas) & GURU WALI (boleh beberapa): ${wali.length ? wali.join(' | ') : 'belum ada yang diisi'}. Guru yang mengisi "mapel yang diampu": ${diampu} dari ${p.master.guru.length}. Kategori mapel dan jenis ruang tertera pada MAPEL dan RUANG.`;
}
