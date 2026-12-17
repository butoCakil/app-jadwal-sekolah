import { usulKodeGuru } from '../model/kode';
import type { Guru, Proyek, Ruang } from '../model/tipe';
import { idBaru } from '../ui/util';

/**
 * Data master yang boleh diubah asisten: wali kelas, guru wali, mapel yang diampu guru, kategori mapel, jenis/status ruang, serta
 * guru baru dan nama guru. Berlaku global (bukan per periode). Guru boleh disebut dengan KODE atau NAMA (nama dicocokkan di
 * perangkat ini, jadi daftar nama tidak pernah dikirim ke Google; hanya yang diketik admin di chat yang ikut terkirim).
 */
export type OpMaster =
  | { op: 'waliKelas'; pasangan?: Record<string, string | null>; rombel?: string[]; guru?: string | null }
  | { op: 'guruWali'; pasangan?: Record<string, string[]>; rombel?: string[]; tambah?: string[]; hapus?: string[]; ganti?: string[] }
  | { op: 'mapelDiampu'; guru: string; tambah?: string[]; hapus?: string[]; ganti?: string[] }
  | { op: 'ubahMapel'; mapel: string[]; kategori?: string | null }
  | { op: 'ubahRuang'; ruang: string[]; jenis?: Ruang['jenis']; dijadwalkan?: boolean; bersama?: boolean; kategori?: string | null }
  | { op: 'tambahGuru'; nama: string; kode?: string; mapel?: string[] }
  | { op: 'ubahGuru'; guru: string; nama: string };

export const DAFTAR_OP_MASTER = ['waliKelas', 'guruWali', 'mapelDiampu', 'ubahMapel', 'ubahRuang', 'tambahGuru', 'ubahGuru'] as const;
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
    tolak(['mapel', 'kategori']);
    const m = daftar(x.mapel);
    if (!m?.length) kosong('mapel harus daftar kode mapel.');
    const hasil: Extract<OpMaster, { op: 'ubahMapel' }> = { op, mapel: m ?? [] };
    if (x.kategori === null || x.kategori === '') hasil.kategori = null;
    else if (teks(x.kategori)) hasil.kategori = x.kategori.trim();
    else kosong('kategori wajib (teks, atau null = otomatis).');
    return galat.length > n ? null : hasil;
  }
  if (op === 'ubahRuang') {
    tolak(['ruang', 'jenis', 'dijadwalkan', 'bersama', 'kategori']);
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
    if (hasil.jenis === undefined && hasil.dijadwalkan === undefined && hasil.bersama === undefined && hasil.kategori === undefined) kosong('isi minimal satu: jenis, dijadwalkan, bersama, kategori.');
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
  tolak(['guru', 'nama']);
  if (!teks(x.guru)) kosong('guru wajib (kode atau nama lama).');
  if (!teks(x.nama)) kosong('nama baru wajib.');
  return galat.length > n ? null : { op: 'ubahGuru', guru: String(x.guru).trim(), nama: String(x.nama).trim() };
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
      const lama = m.kategori;
      if (ins.kategori) m.kategori = ins.kategori;
      else delete m.kategori;
      if (lama !== m.kategori) baris.push({ teks: `Kategori ${m.kode}: ${lama ?? 'otomatis'} → ${m.kategori ?? 'otomatis'}`, jenis: 'ubah' });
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
  const g = guruDari(ins.guru);
  if (!g) return [];
  const lama = g.nama;
  g.nama = ins.nama;
  return lama === ins.nama ? [] : [{ teks: `Nama guru ${g.kode}: ${lama} → ${ins.nama}`, jenis: 'ubah' }];
}

/** Keadaan wali dan mapel diampu untuk AI (hanya kode). */
export function ringkasMaster(p: Proyek): string {
  const kode = (id?: string) => p.master.guru.find((g) => g.id === id)?.kode;
  const wali = p.master.rombel.filter((r) => r.waliKelasId || r.guruWaliIds?.length).map((r) => `${r.kode}: wali=${kode(r.waliKelasId) ?? '-'}${r.guruWaliIds?.length ? `, guruWali=${r.guruWaliIds.map(kode).join('+')}` : ''}`);
  const diampu = p.master.guru.filter((g) => g.mapelIds?.length).length;
  return `WALI KELAS (satu guru per kelas) & GURU WALI (boleh beberapa): ${wali.length ? wali.join(' | ') : 'belum ada yang diisi'}. Guru yang mengisi "mapel yang diampu": ${diampu} dari ${p.master.guru.length}. Kategori mapel dan jenis ruang tertera pada MAPEL dan RUANG.`;
}
