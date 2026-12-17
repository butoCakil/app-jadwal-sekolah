// Akses ruang: satu tempat untuk menyatakan kelas mana boleh memakai ruang mana (Utama / Boleh / Cadangan / Tidak).
// Berlapis Master → semester (induk) → kegiatan. Hasilnya dikompilasi menjadi aturan yang sudah dipahami validator, penyusun
// otomatis, dan asisten AI (ruang terlarang, ruang diizinkan, ruang tetap kelas, ruang cadangan), sehingga ketiganya memegang
// aturan yang sama.

import type { AturanAkses, Aturan, Beban, IzinRuang, Kegiatan, LarangGuru, Proyek, Rombel, Ruang, Semester, StatusAkses, Slot, SubjekAkses } from './tipe';
import { ruangDijadwalkan } from './ruang';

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
export const aturanGuru = (a: AturanAkses): boolean => !!a.subjek.guruIds?.length && !a.subjek.mapelIds?.length;

/** Aturan mapel: ruang prioritas berurutan bagi beban mapel tertentu (menggantikan ruang prioritas per beban). */
export const aturanMapel = (a: AturanAkses): boolean => !!a.subjek.mapelIds?.length;

/** Pasangan guru + kelas yang benar-benar ada bebannya (guru utama atau tim). */
export function pasanganGuruKelas(p: Dasar): Map<string, Set<string>> {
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
  const semuaRuang = p.master.ruang.filter(ruangDijadwalkan).map((u) => u.id);
  // keadaan sel sebelum ditimpa Utama (kelas|ruang): bila Utama itu kemudian digantikan, sel kembali ke keadaan ini
  const sebelumUtama = new Map<string, { st?: StatusAkses; id?: string }>();
  for (const lapis of [p.akses, sem?.akses, g?.akses]) {
    if (!lapis?.length) continue;
    const urut = lapis.map((a, i) => ({ a, i })).sort((x, y) => kekhususan(x.a.subjek) - kekhususan(y.a.subjek) || x.i - y.i);
    for (const { a } of urut) {
      if (aturanGuru(a) || aturanMapel(a)) continue;
      const dalam = new Set(a.ruangIds);
      for (const r of p.master.rombel) {
        if (!subjekCocok(a.subjek, r)) continue;
        const m = sel.get(r.id) ?? new Map<string, StatusAkses>();
        const mm = asal.get(r.id) ?? new Map<string, string>();
        // "Utama" hanya satu per kelas: yang terbaru menggantikan yang lama. Ruang Utama lama kembali ke keadaannya sebelum
        // dijadikan Utama (biasanya "tidak diatur"), tidak diam-diam menjadi Boleh: tak ada aturan tersembunyi yang tertinggal.
        if (a.status === 'utama') {
          for (const [u, st] of [...m]) {
            if (st !== 'utama' || dalam.has(u)) continue;
            const lama = sebelumUtama.get(`${r.id}|${u}`);
            if (lama?.st) m.set(u, lama.st);
            else m.delete(u);
            if (lama?.id) mm.set(u, lama.id);
            else mm.delete(u);
          }
          for (const u of a.ruangIds) if (m.get(u) !== 'utama') sebelumUtama.set(`${r.id}|${u}`, { st: m.get(u), id: mm.get(u) });
        }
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
  const semuaRuang = p.master.ruang.filter(ruangDijadwalkan).map((u) => u.id);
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
  /** Ruang prioritas berurutan per beban dari aturan mapel (beban yang ruang prioritasnya kosong di data). */
  prioritas: Record<string, string[]>;
  /** Ruang Cadangan per beban dari aturan mapel dan aturan guru: dipakai beban itu hanya bila ruang pilihan utamanya penuh. */
  cadanganBeban: Record<string, string[]>;
}

const KOSONG: AksesTerkompilasi = { aturan: [], izin: [], utama: {}, boleh: {}, cadangan: {}, larangGuru: [], prioritas: {}, cadanganBeban: {} };

export function kompilasiAkses(p: Dasar, sem?: Lapis, g?: Lapis): AksesTerkompilasi {
  if (!adaAkses({ akses: p.akses }, sem, g)) return KOSONG;
  const { sel } = selesaikanAkses(p, sem, g);
  const hasil: AksesTerkompilasi = { aturan: [], izin: [], utama: {}, boleh: {}, cadangan: {}, larangGuru: [], prioritas: prioritasMapel(p, sem, g), cadanganBeban: cadanganBeban(p, sem, g) };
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
  hasil.larangGuru.push(...larangMapel(p, sem, g));
  return hasil;
}

/**
 * Ruang prioritas per beban dari aturan mapel. Urutan penimpaan: lapisan Master, induk, lalu kegiatan; dalam satu lapisan yang lebih
 * khusus (kelas, mapel, guru) menimpa yang umum. Beban yang sudah punya ruang prioritas sendiri tidak dipengaruhi (pengecualian per beban).
 * Aturan tanpa ruang berarti "tanpa ruang prioritas" (membersihkan aturan yang lebih umum).
 */
export function prioritasMapel(p: Dasar, sem?: Lapis, g?: Lapis): Record<string, string[]> {
  const hasil: Record<string, string[]> = {};
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const adaAturan = [p.akses, sem?.akses, g?.akses].some((l) => l?.some((a) => aturanMapel(a) && a.status === 'boleh'));
  if (!adaAturan) return hasil;
  for (const lapis of [p.akses, sem?.akses, g?.akses]) {
    for (const { a } of urutMapel(lapis)) {
      if (a.status !== 'boleh') continue;
      const mapel = new Set(a.subjek.mapelIds);
      const guru = a.subjek.guruIds?.length ? new Set(a.subjek.guruIds) : undefined;
      for (const b of p.beban ?? []) {
        const r = rombel.get(b.rombelId);
        if (!r || !mapel.has(b.mapelId) || !subjekCocok(a.subjek, r)) continue;
        if (guru && !guru.has(b.guruId)) continue;
        if (b.ruangPrioritas.length) continue;
        hasil[b.id] = [...a.ruangIds];
      }
    }
  }
  return hasil;
}

/**
 * Ruang Cadangan per beban: dari aturan mapel berstatus Cadangan (ruang demi ruang, lapisan terdalam dan aturan paling khusus menimpa,
 * sama seperti larangan mapel), lalu dari aturan guru berstatus Cadangan bagi beban guru itu (guru utama atau tim) di kelas yang
 * cocok, kecuali ruang itu sudah diatur aturan mapel beban tersebut (aturan mapel lebih khusus).
 */
export function cadanganBeban(p: Dasar, sem?: Lapis, g?: Lapis): Record<string, string[]> {
  const hasil: Record<string, string[]> = {};
  const lapisan = [p.akses, sem?.akses, g?.akses];
  if (!lapisan.some((l) => l?.some((a) => (aturanMapel(a) || aturanGuru(a)) && (a.status === 'cadangan' || a.lainnya === 'cadangan')))) return hasil;
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const semuaRuang = p.master.ruang.filter(ruangDijadwalkan).map((u) => u.id);
  const per = new Map<string, Map<string, StatusAkses>>();
  for (const lapis of lapisan) {
    for (const { a } of urutMapel(lapis)) {
      const mapel = new Set(a.subjek.mapelIds);
      const guru = a.subjek.guruIds?.length ? new Set(a.subjek.guruIds) : undefined;
      const dalam = new Set(a.ruangIds);
      for (const b of p.beban ?? []) {
        const r = rombel.get(b.rombelId);
        if (!r || !mapel.has(b.mapelId) || !subjekCocok(a.subjek, r)) continue;
        if (guru && !guru.has(b.guruId)) continue;
        const m = per.get(b.id) ?? new Map<string, StatusAkses>();
        for (const u of a.ruangIds) m.set(u, a.status);
        if (a.lainnya) for (const u of semuaRuang) if (!dalam.has(u)) m.set(u, a.lainnya);
        per.set(b.id, m);
      }
    }
  }
  const guruKelas = selesaikanAksesGuru(p, sem, g);
  for (const b of p.beban ?? []) {
    const m = per.get(b.id);
    const ruang = new Set<string>();
    if (m) for (const [u, st] of m) if (st === 'cadangan') ruang.add(u);
    for (const gid of [b.guruId, ...b.timGuruIds]) {
      const mg = guruKelas.get(`${gid}|${b.rombelId}`);
      if (mg) for (const [u, st] of mg) if (st === 'cadangan' && !m?.has(u)) ruang.add(u);
    }
    if (ruang.size) hasil[b.id] = [...ruang];
  }
  return hasil;
}

/** Urutan aturan mapel dalam satu lapisan: yang umum dulu, yang khusus (kelas, guru) menimpa. */
const urutMapel = (lapis: AturanAkses[] | undefined) =>
  (lapis ?? []).map((a, i) => ({ a, i })).filter((x) => aturanMapel(x.a)).sort((x, y) => kekhususan(x.a.subjek) + (x.a.subjek.guruIds?.length ? 1 : 0) - (kekhususan(y.a.subjek) + (y.a.subjek.guruIds?.length ? 1 : 0)) || x.i - y.i);

/**
 * Larangan ruang per beban dari aturan mapel: status Tidak boleh melarang ruang yang disebut; status Boleh dengan "ruang lain tidak
 * boleh" melarang semua ruang di luar daftar ("hanya ruang ini"). Ruang demi ruang, lapisan yang lebih dalam dan aturan yang lebih
 * khusus menimpa. Dipasang setelah izin kelas, jadi tidak dibatalkan oleh status Boleh pada aturan kelas.
 */
export function larangMapel(p: Dasar, sem?: Lapis, g?: Lapis): LarangGuru[] {
  const lapisan = [p.akses, sem?.akses, g?.akses];
  if (!lapisan.some((l) => l?.some((a) => aturanMapel(a) && (a.status === 'tidak' || a.lainnya === 'tidak')))) return [];
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const semuaRuang = p.master.ruang.filter(ruangDijadwalkan).map((u) => u.id);
  const per = new Map<string, Map<string, 'boleh' | 'tidak'>>();
  for (const lapis of lapisan) {
    for (const { a } of urutMapel(lapis)) {
      const mapel = new Set(a.subjek.mapelIds);
      const guru = a.subjek.guruIds?.length ? new Set(a.subjek.guruIds) : undefined;
      const dalam = new Set(a.ruangIds);
      for (const b of p.beban ?? []) {
        const r = rombel.get(b.rombelId);
        if (!r || !mapel.has(b.mapelId) || !subjekCocok(a.subjek, r)) continue;
        if (guru && !guru.has(b.guruId)) continue;
        const m = per.get(b.id) ?? new Map<string, 'boleh' | 'tidak'>();
        for (const u of a.ruangIds) m.set(u, a.status === 'tidak' ? 'tidak' : 'boleh');
        if (a.status !== 'tidak' && a.lainnya === 'tidak') for (const u of semuaRuang) if (!dalam.has(u)) m.set(u, 'tidak');
        per.set(b.id, m);
      }
    }
  }
  const grup = new Map<string, LarangGuru>();
  for (const [bid, m] of per) {
    const t = [...m].filter(([, st]) => st === 'tidak').map(([u]) => u).sort();
    if (!t.length) continue;
    const k = t.join(',');
    const e = grup.get(k) ?? { guruIds: [], rombelIds: [], ruangIds: t, bebanIds: [] };
    (e.bebanIds as string[]).push(bid);
    grup.set(k, e);
  }
  return [...grup.values()];
}

/**
 * Menulis aturan mapel untuk satu beban pada lapisan yang sedang diubah (kegiatan `g`, bila tidak ada semester `sem`, bila tidak ada
 * Master): kelas + mapel beban itu (guru ikut disebut bila kelas itu punya beban mapel yang sama dari guru lain). Aturan dengan subjek
 * dan status persis sama diganti. Status Boleh = ruang prioritas berurutan, Tidak = ruang terlarang. Daftar kosong menghapus aturannya;
 * untuk prioritas, bila lapisan lain masih memberi ruang prioritas, disimpan aturan kosong ("tanpa ruang prioritas") supaya benar-benar lepas.
 */
export function aturMapelBeban(p: Dasar, sem: { akses?: AturanAkses[] } | undefined, g: { akses?: AturanAkses[] } | undefined, b: Pick<Beban, 'id' | 'rombelId' | 'mapelId' | 'guruId'>, status: 'boleh' | 'tidak', ruangIds: string[]): void {
  const l = g ?? sem ?? p;
  const kembar = (p.beban ?? []).some((o) => o.id !== b.id && o.rombelId === b.rombelId && o.mapelId === b.mapelId && o.guruId !== b.guruId);
  const subjek: SubjekAkses = { rombelIds: [b.rombelId], mapelIds: [b.mapelId], ...(kembar ? { guruIds: [b.guruId] } : {}) };
  const satu = (x?: string[]) => (x?.length === 1 ? x[0] : x?.length ? '*' : '');
  const sama = (a: AturanAkses) => aturanMapel(a) && (a.status === 'tidak') === (status === 'tidak') && satu(a.subjek.rombelIds) === b.rombelId && satu(a.subjek.mapelIds) === b.mapelId && satu(a.subjek.guruIds) === (kembar ? b.guruId : '') && !a.subjek.tingkat?.length && !a.subjek.jurusan?.length;
  const lama = (l.akses ?? []).find(sama);
  const sisa = (l.akses ?? []).filter((a) => !sama(a));
  l.akses = sisa;
  let simpanKosong = false;
  if (status === 'boleh' && !ruangIds.length) {
    // ruang prioritas yang masih datang dari lapisan lain (atau aturan lebih umum) bila aturan ini dihapus saja
    const bersih = { ...p, beban: (p.beban ?? []).map((x) => (x.id === b.id ? { ...x, ruangPrioritas: [] } : x)) };
    simpanKosong = !!prioritasMapel(bersih, sem, g)[b.id]?.length;
  }
  if (ruangIds.length || simpanKosong) l.akses = [...sisa, { id: lama?.id ?? idAkses(), subjek, ruangIds: [...ruangIds], status, ...(lama?.lainnya && ruangIds.length ? { lainnya: lama.lainnya } : {}), catatan: lama?.catatan ?? (status === 'tidak' ? 'Ruang terlarang beban' : 'Ruang prioritas beban') }];
  if (!l.akses.length) delete l.akses;
}

/** Ruang prioritas dan ruang terlarang yang berlaku bagi satu beban pada periode: pengecualian lama di beban, atau aturan mapel. */
export function ruangBebanEfektif(p: Dasar, sem: Lapis, g: Lapis, b: Beban): { prioritas: string[]; larang: string[]; cadangan: string[] } {
  const prioritas = b.ruangPrioritas.length ? b.ruangPrioritas : (prioritasMapel(p, sem, g)[b.id] ?? []);
  const larang = new Set(b.ruangTerlarang);
  for (const lg of larangMapel(p, sem, g)) if (lg.bebanIds?.includes(b.id)) for (const u of lg.ruangIds) larang.add(u);
  return { prioritas: [...prioritas], larang: [...larang], cadangan: [...(cadanganBeban(p, sem, g)[b.id] ?? [])] };
}

/** Beban dengan ruang prioritas dari aturan mapel terpasang (objek yang sama bila tidak ada). */
export function denganPrioritas(beban: Beban[], prioritas: Record<string, string[]>): Beban[] {
  if (!Object.keys(prioritas).length) return beban;
  return beban.map((b) => (b.id in prioritas ? { ...b, ruangPrioritas: [...(prioritas[b.id] as string[])] } : b));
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
  if (s.mapelIds?.length) {
    const mk = s.mapelIds.map((id) => p.master.mapel.find((x) => x.id === id)?.kode ?? '?');
    const sisa = { ...s };
    delete sisa.mapelIds;
    delete sisa.guruIds;
    const gk = (s.guruIds ?? []).map((id) => p.master.guru.find((x) => x.id === id)?.kode ?? '?');
    const adaKelas = !!(sisa.rombelIds?.length || sisa.tingkat?.length || sisa.jurusan?.length);
    return `Mapel ${mk.length > 3 ? `${mk.slice(0, 3).join(', ')} +${mk.length - 3}` : mk.join(', ')}${gk.length ? ` (guru ${gk.join(', ')})` : ''} ${adaKelas ? `di ${ringkasSubjek(p, sisa)}` : 'di semua kelas'}`;
  }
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

/** Penugasan biaya minimum (Hungarian) untuk matriks persegi panjang n baris <= m kolom; mengembalikan kolom tiap baris. */
function tugasMinimum(c: number[][], n: number, m: number): number[] {
  const INF = 1e9;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const pp = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    pp[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(INF);
    const dipakai = new Array<boolean>(m + 1).fill(false);
    do {
      dipakai[j0] = true;
      const i0 = pp[j0] as number;
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (dipakai[j]) continue;
        const cur = ((c[i0 - 1] as number[])[j - 1] as number) - (u[i0] as number) - (v[j] as number);
        if (cur < (minv[j] as number)) {
          minv[j] = cur;
          way[j] = j0;
        }
        if ((minv[j] as number) < delta) {
          delta = minv[j] as number;
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (dipakai[j]) {
          u[pp[j] as number] = (u[pp[j] as number] as number) + delta;
          v[j] = (v[j] as number) - delta;
        } else minv[j] = (minv[j] as number) - delta;
      }
      j0 = j1;
    } while (pp[j0] !== 0);
    do {
      const j1 = way[j0] as number;
      pp[j0] = pp[j1] as number;
      j0 = j1;
    } while (j0 !== 0);
  }
  const hasil = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) if ((pp[j] as number) > 0) hasil[(pp[j] as number) - 1] = j - 1;
  return hasil;
}

export interface UsulRuangTetap {
  /** Aturan Utama baru (satu per kelas yang dipindahkan), siap ditambahkan ke lapisan yang diedit. */
  aturan: AturanAkses[];
  /** Kelas yang Utama-nya kembar dan sudah diberi ruang baru. */
  diubah: { rombelId: string; dari?: string; ke: string }[];
  /** Kelas kembar yang tidak kebagian ruang (semua calon ruangnya sudah terpakai kelas lain). */
  gagal: string[];
}

/** Kelas aktif yang Utama-nya dipakai kelas lain juga (kelompok kelas per ruang). */
export function utamaKembar(p: Dasar, sem: Lapis | undefined, g: Lapis | undefined, rombelIds: string[]): Map<string, string[]> {
  const { sel } = selesaikanAkses(p, sem, g);
  const per = new Map<string, string[]>();
  for (const rb of rombelIds) for (const [u, st] of sel.get(rb) ?? []) if (st === 'utama') per.set(u, [...(per.get(u) ?? []), rb]);
  return new Map([...per].filter(([, kelas]) => kelas.length > 1));
}

/**
 * Membagi ruang tetap (Utama) supaya tiap kelas aktif punya ruang sendiri: kelas yang Utama-nya sudah unik dipertahankan; kelas yang
 * berbagi Utama: satu kelas (tingkat XII lebih dulu) tetap memegang ruangnya, lainnya dibagi lewat penugasan biaya minimum dari
 * ruang yang boleh baginya (Utama/Boleh/Cadangan, bukan Tidak boleh). Kelas XII lebih suka bengkel/lab, kelas X dan XI ruang teori. Tidak ada yang ditebak di luar akses yang sudah diatur.
 */
export function usulRuangTetap(p: Dasar, sem: Lapis | undefined, g: Lapis | undefined, rombelIds: string[]): UsulRuangTetap {
  const { sel } = selesaikanAkses(p, sem, g);
  const ruang = new Map(p.master.ruang.map((r) => [r.id, r]));
  const kembar = utamaKembar(p, sem, g, rombelIds);
  const tingkatDari = (rb: string): string => p.master.rombel.find((r) => r.id === rb)?.tingkat ?? '';
  // satu kelas per ruang kembar tetap memegang ruangnya (kelas tingkat XII dulu: mereka menetap di bengkel jurusannya);
  // kelas lain dalam kelompok itu dibagi ulang
  const bebas = new Set<string>();
  const pemegang = new Set<string>();
  for (const [, kls] of kembar) {
    const urut = [...kls].sort((x, y) => Number(tingkatDari(y) === 'XII') - Number(tingkatDari(x) === 'XII'));
    pemegang.add(urut[0] as string);
    for (const rb of urut.slice(1)) bebas.add(rb);
  }
  const utamaDari = (rb: string): string | undefined => [...(sel.get(rb) ?? [])].find(([, st]) => st === 'utama')?.[0];
  const terpakai = new Set<string>();
  for (const rb of rombelIds) if (!bebas.has(rb)) { const u = utamaDari(rb); if (u) terpakai.add(u); }
  const kelas = [...bebas];
  const calon = [...new Set(kelas.flatMap((rb) => [...(sel.get(rb) ?? [])].filter(([u, st]) => st !== 'tidak' && !terpakai.has(u) && (ruang.get(u) ? ruangDijadwalkan(ruang.get(u) as Ruang) : false)).map(([u]) => u)))];
  const hasil: UsulRuangTetap = { aturan: [], diubah: [], gagal: [] };
  if (!kelas.length) return hasil;
  const BESAR = 1e6;
  const n = kelas.length;
  const m = Math.max(calon.length, n);
  const c: number[][] = kelas.map((rb) => Array.from({ length: m }, (_, j) => {
    const u = calon[j];
    const st = u ? sel.get(rb)?.get(u) : undefined;
    if (!u || !st || st === 'tidak') return BESAR;
    // kelas XII menetap di bengkel/lab, kelas X dan XI di ruang teori (sisanya); jenis lain hanya bila tidak ada pilihan
    const teori = ruang.get(u)?.jenis === 'teori';
    const sesuai = tingkatDari(rb) === 'XII' ? !teori : teori;
    return (sesuai ? 0 : 5) + (st === 'utama' ? -1 : st === 'boleh' ? 0 : 2);
  }));
  const pilih = tugasMinimum(c, n, m);
  kelas.forEach((rb, i) => {
    const j = pilih[i] as number;
    if (j < 0 || ((c[i] as number[])[j] as number) >= BESAR) {
      hasil.gagal.push(rb);
      return;
    }
    const ke = calon[j] as string;
    const dari = utamaDari(rb);
    if (ke === dari) return;
    hasil.aturan.push({ id: idAkses(), subjek: { rombelIds: [rb] }, ruangIds: [ke], status: 'utama', catatan: 'Dibagi tanpa kembar' });
    hasil.diubah.push({ rombelId: rb, ...(dari ? { dari } : {}), ke });
  });
  return hasil;
}
