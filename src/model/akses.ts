// Akses ruang: satu tempat untuk menyatakan kelas mana boleh memakai ruang mana (Utama / Boleh / Cadangan / Tidak).
// Berlapis Master → semester (induk) → kegiatan. Hasilnya dikompilasi menjadi aturan yang sudah dipahami validator, penyusun
// otomatis, dan asisten AI (ruang terlarang, ruang diizinkan, ruang tetap kelas, ruang cadangan), sehingga ketiganya memegang
// aturan yang sama.

import type { AturanAkses, Aturan, IzinRuang, Kegiatan, Proyek, Rombel, Semester, StatusAkses, Slot, SubjekAkses } from './tipe';

export const NAMA_STATUS: Record<StatusAkses, string> = { utama: 'Utama', boleh: 'Boleh', cadangan: 'Cadangan', tidak: 'Tidak boleh' };
export const KETERANGAN_STATUS: Record<StatusAkses, string> = {
  utama: 'Ruang induk kelas: diusahakan sepanjang hari',
  boleh: 'Boleh dipakai, termasuk di luar jenis ruang mapelnya',
  cadangan: 'Hanya bila ruang lain penuh',
  tidak: 'Tidak boleh dipakai',
};

type Lapis = { akses?: AturanAkses[] } | undefined;
type Dasar = Pick<Proyek, 'master'> & { akses?: AturanAkses[] };

/** Apakah kelas ini termasuk subjek aturan. */
export function subjekCocok(s: SubjekAkses, r: Pick<Rombel, 'id' | 'tingkat' | 'jurusan'>): boolean {
  if (s.rombelIds?.length) return s.rombelIds.includes(r.id);
  if (s.tingkat?.length && !s.tingkat.includes(r.tingkat)) return false;
  if (s.jurusan?.length && !s.jurusan.includes(r.jurusan)) return false;
  return true;
}

/** Tingkat kekhususan subjek: makin besar makin khusus (menimpa yang umum dalam satu lapisan). */
export function kekhususan(s: SubjekAkses): number {
  if (s.rombelIds?.length) return 3;
  return (s.tingkat?.length ? 1 : 0) + (s.jurusan?.length ? 1 : 0);
}

export const adaAkses = (...lapis: Lapis[]): boolean => lapis.some((l) => (l?.akses?.length ?? 0) > 0);

export interface AksesEfektif {
  /** rombelId → ruangId → status (hanya sel yang diatur). */
  sel: Map<string, Map<string, StatusAkses>>;
  /** Asal penetapan tiap sel, untuk penjelasan: rombelId → ruangId → id aturan. */
  asal: Map<string, Map<string, string>>;
}

/** Menyelesaikan seluruh aturan (Master, semester, kegiatan) menjadi status per kelas per ruang. */
export function selesaikanAkses(p: Dasar, sem?: Lapis, g?: Lapis): AksesEfektif {
  const sel = new Map<string, Map<string, StatusAkses>>();
  const asal = new Map<string, Map<string, string>>();
  const semuaRuang = p.master.ruang.filter((u) => u.dijadwalkan !== false).map((u) => u.id);
  for (const lapis of [p.akses, sem?.akses, g?.akses]) {
    if (!lapis?.length) continue;
    const urut = lapis.map((a, i) => ({ a, i })).sort((x, y) => kekhususan(x.a.subjek) - kekhususan(y.a.subjek) || x.i - y.i);
    for (const { a } of urut) {
      const dalam = new Set(a.ruangIds);
      for (const r of p.master.rombel) {
        if (!subjekCocok(a.subjek, r)) continue;
        const m = sel.get(r.id) ?? new Map<string, StatusAkses>();
        const mm = asal.get(r.id) ?? new Map<string, string>();
        // "Utama" hanya satu per kelas: yang terbaru menggantikan yang lama (yang lama turun menjadi Boleh)
        if (a.status === 'utama') for (const [u, st] of m) if (st === 'utama' && !dalam.has(u)) m.set(u, 'boleh');
        for (const u of a.ruangIds) { m.set(u, a.status); mm.set(u, a.id); }
        if (a.lainnya) for (const u of semuaRuang) if (!dalam.has(u)) { m.set(u, a.lainnya); mm.set(u, a.id); }
        sel.set(r.id, m);
        asal.set(r.id, mm);
      }
    }
  }
  return { sel, asal };
}

export interface AksesTerkompilasi {
  /** Aturan ruang terlarang tambahan (dikelompokkan per kumpulan ruang yang sama). */
  aturan: Aturan[];
  /** Ruang yang diizinkan, mengalahkan larangan dan daftar putih lama. */
  izin: IzinRuang[];
  /** Ruang induk per kelas (Utama). */
  utama: Record<string, string>;
  /** Ruang di luar jenis ruang mapel yang boleh dipakai kelas (Boleh + Utama). */
  boleh: Record<string, string[]>;
  /** Ruang yang hanya dipakai bila ruang lain penuh. */
  cadangan: Record<string, string[]>;
}

const KOSONG: AksesTerkompilasi = { aturan: [], izin: [], utama: {}, boleh: {}, cadangan: {} };

export function kompilasiAkses(p: Dasar, sem?: Lapis, g?: Lapis): AksesTerkompilasi {
  if (!adaAkses({ akses: p.akses }, sem, g)) return KOSONG;
  const { sel } = selesaikanAkses(p, sem, g);
  const hasil: AksesTerkompilasi = { aturan: [], izin: [], utama: {}, boleh: {}, cadangan: {} };
  const tidak = new Map<string, string[]>();
  const izin = new Map<string, string[]>();
  for (const [rid, m] of sel) {
    const t: string[] = [];
    const iz: string[] = [];
    for (const [u, st] of m) {
      if (st === 'tidak') t.push(u);
      else {
        iz.push(u);
        if (st === 'utama') hasil.utama[rid] = u;
        if (st === 'cadangan') (hasil.cadangan[rid] ??= []).push(u);
        else (hasil.boleh[rid] ??= []).push(u);
      }
    }
    if (t.length) { const k = t.sort().join(','); tidak.set(k, [...(tidak.get(k) ?? []), rid]); }
    if (iz.length) { const k = iz.sort().join(','); izin.set(k, [...(izin.get(k) ?? []), rid]); }
  }
  let n = 0;
  for (const [k, rombelIds] of tidak) hasil.aturan.push({ id: `akses:t${n++}`, jenis: 'ruangTerlarang', rombelIds, ruangIds: k.split(','), catatan: 'Akses ruang' });
  for (const [k, rombelIds] of izin) hasil.izin.push({ rombelIds, ruangIds: k.split(',') });
  return hasil;
}

let cacheId = 0;
export const idAkses = (): string => `ak${Date.now().toString(36)}${(cacheId++).toString(36)}`;

/** Lapis tempat aturan disimpan: Master (proyek), semester (induk), atau kegiatan. */
export function lapisAkses(p: Proyek, sem: Semester | undefined, g: Kegiatan | undefined): { akses?: AturanAkses[] } {
  return g ?? sem ?? p;
}

/** Usulan akses dari jadwal yang sedang tampil: Utama = ruang non-teori (atau teori) yang paling sering dipakai kelas; Boleh = ruang lain yang pernah dipakainya. */
export function usulAkses(p: Proyek, slots: Slot[], rombelIds: string[]): AturanAkses[] {
  const rombelBeban = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  const ruang = new Map(p.master.ruang.map((r) => [r.id, r]));
  const hitung = new Map<string, Map<string, number>>();
  for (const s of slots) {
    const rb = rombelBeban.get(s.bebanId);
    if (!rb || !s.ruangId || !ruang.has(s.ruangId)) continue;
    const m = hitung.get(rb) ?? new Map<string, number>();
    m.set(s.ruangId, (m.get(s.ruangId) ?? 0) + 1);
    hitung.set(rb, m);
  }
  const hasil: AturanAkses[] = [];
  for (const rb of rombelIds) {
    const m = hitung.get(rb);
    if (!m) continue;
    const urut = [...m].sort((a, b) => b[1] - a[1]);
    const induk = (urut.find(([id]) => ruang.get(id)?.jenis !== 'teori') ?? urut[0])![0];
    hasil.push({ id: idAkses(), subjek: { rombelIds: [rb] }, ruangIds: urut.map(([id]) => id).filter((id) => id !== induk), status: 'boleh', catatan: 'Usulan dari jadwal' });
    hasil.push({ id: idAkses(), subjek: { rombelIds: [rb] }, ruangIds: [induk], status: 'utama', catatan: 'Usulan dari jadwal' });
  }
  return hasil;
}

/** Mencari aturan akses menurut id di semua lapisan (Master, semester, kegiatan). */
export function cariAkses(p: Proyek, id: string): { aturan: AturanAkses; daftar: AturanAkses[]; lapis: 'master' | 'semester' | 'kegiatan' } | undefined {
  const cek = (daftar: AturanAkses[] | undefined, lapis: 'master' | 'semester' | 'kegiatan') => {
    const a = daftar?.find((x) => x.id === id);
    return a && daftar ? { aturan: a, daftar, lapis } : undefined;
  };
  const m = cek(p.akses, 'master');
  if (m) return m;
  for (const s of p.semesters ?? []) {
    const r = cek(s.akses, 'semester');
    if (r) return r;
  }
  for (const g of p.kalender) {
    const r = cek(g.akses, 'kegiatan');
    if (r) return r;
  }
  return undefined;
}

/** Kalimat ringkas siapa yang diatur, mis. "Kelas XII jurusan TE (4 kelas)". */
export function ringkasSubjek(p: Pick<Proyek, 'master'>, s: SubjekAkses): string {
  const cocok = p.master.rombel.filter((r) => subjekCocok(s, r));
  if (s.rombelIds?.length) {
    const kode = s.rombelIds.map((id) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?');
    return kode.length > 3 ? `${kode.slice(0, 3).join(', ')} +${kode.length - 3} kelas` : kode.join(', ');
  }
  const t = s.tingkat?.length ? `Kelas ${s.tingkat.join(' + ')}` : 'Semua kelas';
  const j = s.jurusan?.length ? ` jurusan ${s.jurusan.join(' + ')}` : '';
  return `${t}${j} (${cocok.length} kelas)`;
}
