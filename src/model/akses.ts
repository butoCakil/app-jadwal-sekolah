// Akses ruang: satu tempat untuk menyatakan kelas mana boleh memakai ruang mana (Utama / Boleh / Cadangan / Tidak).
// Berlapis Master → semester (induk) → kegiatan. Hasilnya dikompilasi menjadi aturan yang sudah dipahami validator, penyusun
// otomatis, dan asisten AI (ruang terlarang, ruang diizinkan, ruang tetap kelas, ruang cadangan), sehingga ketiganya memegang
// aturan yang sama.

import type { AturanAkses, Aturan, Beban, IzinRuang, Kegiatan, LarangGuru, Proyek, Rombel, Semester, StatusAkses, Slot, SubjekAkses } from './tipe';

export const NAMA_STATUS: Record<StatusAkses, string> = { utama: 'Utama', boleh: 'Boleh', cadangan: 'Cadangan', tidak: 'Tidak boleh' };
export const KETERANGAN_STATUS: Record<StatusAkses, string> = {
  utama: 'Ruang induk kelas: diusahakan sepanjang hari',
  boleh: 'Boleh dipakai, termasuk di luar jenis ruang mapelnya',
  cadangan: 'Hanya bila ruang lain penuh',
  tidak: 'Tidak boleh dipakai',
};

type Lapis = { akses?: AturanAkses[] } | undefined;
type Dasar = Pick<Proyek, 'master'> & { akses?: AturanAkses[]; beban?: Beban[] };

/** Aturan guru (bukan aturan kelas): hanya berlaku bagi beban guru tertentu. */
export const aturanGuru = (a: AturanAkses): boolean => !!a.subjek.guruIds?.length;

/** Pasangan guru + kelas yang benar-benar ada bebannya (guru utama atau tim). */
function pasanganGuruKelas(p: Dasar): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const b of p.beban ?? []) for (const g of [b.guruId, ...b.timGuruIds]) (m.get(g) ?? m.set(g, new Set()).get(g))!.add(b.rombelId);
  return m;
}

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
      if (aturanGuru(a)) continue;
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
  // Aturan guru yang mengizinkan ruang (Boleh) membuat ruang itu tersedia pula bagi kelas yang diajar guru itu, kecuali kelas
  // sudah mengaturnya sendiri (aturan kelas yang eksplisit lebih kuat; pertentangannya dilaporkan `konflikAkses`).
  const ajar = pasanganGuruKelas(p);
  for (const [gid, rid, a] of barisGuru(p, sem, g, ajar)) {
    if (a.status !== 'boleh') continue;
    const m = sel.get(rid) ?? new Map<string, StatusAkses>();
    const mm = asal.get(rid) ?? new Map<string, string>();
    for (const u of a.ruangIds) if (!m.has(u)) { m.set(u, 'boleh'); mm.set(u, a.id); }
    sel.set(rid, m);
    asal.set(rid, mm);
    void gid;
  }
  return { sel, asal };
}

/** Semua (guru, kelas, aturan guru) yang berlaku, urut dari lapisan dan kekhususan terendah. */
function* barisGuru(p: Dasar, sem: Lapis, g: Lapis, ajar: Map<string, Set<string>>): Generator<[string, string, AturanAkses]> {
  for (const lapis of [p.akses, sem?.akses, g?.akses]) {
    if (!lapis?.length) continue;
    const urut = lapis.map((a, i) => ({ a, i })).filter((x) => aturanGuru(x.a)).sort((x, y) => kekhususan(x.a.subjek) - kekhususan(y.a.subjek) || x.i - y.i);
    for (const { a } of urut) for (const gid of a.subjek.guruIds ?? []) for (const r of p.master.rombel) if (subjekCocok(a.subjek, r) && ajar.get(gid)?.has(r.id)) yield [gid, r.id, a];
  }
}

/** Status ruang bagi beban satu guru di satu kelas menurut aturan guru (kosong = tidak diatur). Kunci: `guruId|rombelId`. */
export function selesaikanAksesGuru(p: Dasar, sem?: Lapis, g?: Lapis): Map<string, Map<string, StatusAkses>> {
  const hasil = new Map<string, Map<string, StatusAkses>>();
  const semuaRuang = p.master.ruang.filter((u) => u.dijadwalkan !== false).map((u) => u.id);
  for (const [gid, rid, a] of barisGuru(p, sem, g, pasanganGuruKelas(p))) {
    const k = `${gid}|${rid}`;
    const m = hasil.get(k) ?? new Map<string, StatusAkses>();
    const dalam = new Set(a.ruangIds);
    for (const u of a.ruangIds) m.set(u, a.status);
    if (a.lainnya) for (const u of semuaRuang) if (!dalam.has(u)) m.set(u, a.lainnya);
    hasil.set(k, m);
  }
  return hasil;
}

export interface KonflikAkses {
  guruId: string;
  rombelId: string;
  ruangId: string;
  /** id aturan kelas yang melarang ruang itu */
  aturanKelasId?: string;
}

/** Pertentangan: aturan guru mengizinkan ruang, tetapi aturan kelas melarangnya (jadi beban itu tidak akan bisa ditempatkan). */
export function konflikAkses(p: Dasar, sem?: Lapis, g?: Lapis): KonflikAkses[] {
  if (!adaAkses({ akses: p.akses }, sem, g)) return [];
  const { sel, asal } = selesaikanAkses(p, sem, g);
  const hasil: KonflikAkses[] = [];
  for (const [k, m] of selesaikanAksesGuru(p, sem, g)) {
    const [guruId, rombelId] = k.split('|') as [string, string];
    for (const [u, st] of m) if (st === 'boleh' && sel.get(rombelId)?.get(u) === 'tidak') hasil.push({ guruId, rombelId, ruangId: u, aturanKelasId: asal.get(rombelId)?.get(u) });
  }
  return hasil;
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
  /** Ruang yang dilarang bagi beban guru tertentu di kelas tertentu (aturan guru). */
  larangGuru: LarangGuru[];
}

const KOSONG: AksesTerkompilasi = { aturan: [], izin: [], utama: {}, boleh: {}, cadangan: {}, larangGuru: [] };

export function kompilasiAkses(p: Dasar, sem?: Lapis, g?: Lapis): AksesTerkompilasi {
  if (!adaAkses({ akses: p.akses }, sem, g)) return KOSONG;
  const { sel } = selesaikanAkses(p, sem, g);
  const hasil: AksesTerkompilasi = { aturan: [], izin: [], utama: {}, boleh: {}, cadangan: {}, larangGuru: [] };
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
  // aturan guru: ruang yang tidak boleh bagi beban guru itu di kelas itu (dikelompokkan per guru dan kumpulan ruang)
  const lg = new Map<string, { guruId: string; ruang: string[]; rombelIds: string[] }>();
  for (const [k, m] of selesaikanAksesGuru(p, sem, g)) {
    const [guruId, rombelId] = k.split('|') as [string, string];
    const t = [...m].filter(([, st]) => st === 'tidak').map(([u]) => u).sort();
    if (!t.length) continue;
    const kk = `${guruId}|${t.join(',')}`;
    const e = lg.get(kk) ?? { guruId, ruang: t, rombelIds: [] };
    e.rombelIds.push(rombelId);
    lg.set(kk, e);
  }
  for (const e of lg.values()) hasil.larangGuru.push({ guruIds: [e.guruId], rombelIds: e.rombelIds, ruangIds: e.ruang });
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
  const diambil = new Map<string, Set<string>>(); // tingkat+jurusan → ruang yang sudah jadi Utama kelas lain (satu bengkel tidak dijadikan induk dua kelas)
  for (const rb of rombelIds) {
    const m = hitung.get(rb);
    if (!m) continue;
    const kelas = p.master.rombel.find((r) => r.id === rb);
    const kel = `${kelas?.tingkat}|${kelas?.jurusan}`;
    const sudah = diambil.get(kel) ?? new Set<string>();
    const urut = [...m].sort((x, y) => y[1] - x[1]);
    const calon = urut.filter(([id]) => ruang.get(id)?.jenis !== 'teori');
    const induk = (calon.find(([id]) => !sudah.has(id)) ?? calon[0] ?? urut.find(([id]) => !sudah.has(id)) ?? urut[0])![0];
    sudah.add(induk);
    diambil.set(kel, sudah);
    // Boleh hanya untuk ruang non-teori yang tidak dilarang aturan jurusan atau kelas (Boleh mengalahkan larangan, jadi jangan membongkarnya diam-diam)
    const dilarang = new Set<string>();
    for (const a of p.aturan) if (a.jenis === 'ruangTerlarang' && (a.jurusan === kelas?.jurusan || [...(a.rombelIds ?? []), ...(a.rombelId ? [a.rombelId] : [])].includes(rb))) a.ruangIds.forEach((u) => dilarang.add(u));
    const boleh = urut.map(([id]) => id).filter((id) => id !== induk && ruang.get(id)?.jenis !== 'teori' && !dilarang.has(id));
    if (boleh.length) hasil.push({ id: idAkses(), subjek: { rombelIds: [rb] }, ruangIds: boleh, status: 'boleh', catatan: 'Usulan dari jadwal' });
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
  if (s.guruIds?.length) {
    const kode = s.guruIds.map((id) => p.master.guru.find((x) => x.id === id)?.kode ?? '?');
    const sisa = { ...s };
    delete sisa.guruIds;
    const adaKelas = !!(sisa.rombelIds?.length || sisa.tingkat?.length || sisa.jurusan?.length);
    return `Guru ${kode.length > 3 ? `${kode.slice(0, 3).join(', ')} +${kode.length - 3}` : kode.join(', ')} ${adaKelas ? `di ${ringkasSubjek(p, sisa)}` : 'di semua kelas yang diajarnya'}`;
  }
  const cocok = p.master.rombel.filter((r) => subjekCocok(s, r));
  if (s.rombelIds?.length) {
    const kode = s.rombelIds.map((id) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?');
    return kode.length > 3 ? `${kode.slice(0, 3).join(', ')} +${kode.length - 3} kelas` : kode.join(', ');
  }
  const t = s.tingkat?.length ? `Kelas ${s.tingkat.join(' + ')}` : 'Semua kelas';
  const j = s.jurusan?.length ? ` jurusan ${s.jurusan.join(' + ')}` : '';
  return `${t}${j} (${cocok.length} kelas)`;
}
