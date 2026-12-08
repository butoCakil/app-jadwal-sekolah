// Memindahkan pengaturan ruang lama ke satu konsep: Akses ruang. Hanya mengubah data yang diberikan (panggil pada salinan untuk pratinjau).
// Pengaturan lama yang dipindah: daftar putih ruang per kelas, aturan "ruang terlarang" (global dan per kegiatan), penyesuaian jurusan × ruang,
// ruang tetap kelas, dan ruang prioritas yang menempel pada beban (menjadi aturan mapel). Hasil dijaga setara: setiap beban diperiksa
// ulang dan, bila ruang prioritasnya tidak bisa ditiru persis oleh aturan, ia dibiarkan sebagai pengecualian per beban.

import type { AturanAkses, Beban, Kegiatan, Proyek, Semester, SubjekAkses } from './tipe';
import { aturMapelBeban, idAkses, kompilasiAkses, prioritasMapel } from './akses';
import { rombelAturan } from './aturanKegiatan';
import { daftarSemester, semesterDariVersi, semesterKegiatan } from './simpul';
import { versiReguler } from './kalender';

export interface LaporanMigrasi {
  daftarPutih: number;
  aturanTerlarang: number;
  jurusanRuang: number;
  ruangTetap: number;
  /** aturan lama "guru hanya boleh di ruang tertentu" yang menjadi aturan guru */
  guruRuang: number;
  /** mapel dengan daftar putih ruang yang menjadi aturan mapel "tidak boleh" */
  mapelPutih: number;
  /** beban dengan ruang terlarang sendiri yang menjadi aturan mapel "tidak boleh" */
  bebanLarang: number;
  /** beban yang ruang prioritasnya kini dilayani aturan mapel */
  prioritasBeban: number;
  /** aturan mapel yang dibuat */
  aturanMapel: number;
  /** beban yang ruang prioritasnya tetap menempel (tidak bisa ditiru aturan) */
  pengecualian: number;
  catatan: string[];
}

type Lapis = { akses?: AturanAkses[] };

const tambah = (l: Lapis, a: Omit<AturanAkses, 'id'>): void => void (l.akses = [...(l.akses ?? []), { id: idAkses(), ...a }]);
const sama = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

export function migrasiKeAkses(p: Proyek): LaporanMigrasi {
  const lap: LaporanMigrasi = { daftarPutih: 0, aturanTerlarang: 0, jurusanRuang: 0, ruangTetap: 0, guruRuang: 0, mapelPutih: 0, bebanLarang: 0, prioritasBeban: 0, aturanMapel: 0, pengecualian: 0, catatan: [] };
  const nonbelajar = new Set(p.master.ruang.filter((r) => r.jenis === 'nonbelajar').map((r) => r.id));
  const kodeR = (id: string) => p.master.ruang.find((r) => r.id === id)?.kode ?? '?';
  const semuaRuang = p.master.ruang.filter((r) => r.jenis !== 'nonbelajar').map((r) => r.id);
  const semesters = daftarSemester(p);
  const lapisan: { l: Lapis & { ruangKelas?: Record<string, string>; jurusanRuang?: Semester['jurusanRuang'] }; g?: Kegiatan; s?: Semester }[] = [
    ...semesters.map((s) => ({ l: s as Lapis, s })),
    ...p.kalender.filter((g) => !g.agenda).map((g) => ({ l: g as Lapis, g, s: semesterKegiatan(p, g) })),
  ];

  // 1. Daftar putih ruang per kelas -> "tidak boleh" untuk semua ruang di luar daftar (setara; tidak menambah izin)
  const perKomplemen = new Map<string, { ruang: string[]; kelas: string[] }>();
  for (const r of p.master.rombel) {
    if (!r.ruangIds?.length) continue;
    const dalam = new Set(r.ruangIds);
    const luar = semuaRuang.filter((u) => !dalam.has(u));
    const k = luar.join(',');
    const e = perKomplemen.get(k) ?? { ruang: luar, kelas: [] };
    e.kelas.push(r.id);
    perKomplemen.set(k, e);
    delete r.ruangIds;
    lap.daftarPutih++;
  }
  for (const e of perKomplemen.values()) if (e.ruang.length) tambah(p, { subjek: { rombelIds: e.kelas }, ruangIds: e.ruang, status: 'tidak', catatan: 'Dari daftar putih ruang kelas' });

  // 2. Aturan "ruang terlarang" (global dan per kegiatan) -> tidak boleh
  const keTidak = (daftar: Kegiatan['aturan'] | undefined, tujuan: Lapis): typeof daftar => {
    if (!daftar) return daftar;
    const sisa: typeof daftar = [];
    for (const a of daftar) {
      if (a.jenis !== 'ruangTerlarang' || !a.ruangIds.length) { sisa.push(a); continue; }
      const subjek: SubjekAkses = a.jurusan ? { jurusan: [a.jurusan] } : { rombelIds: rombelAturan(a) };
      tambah(tujuan, { subjek, ruangIds: [...a.ruangIds], status: 'tidak', ...(a.catatan ? { catatan: a.catatan } : { catatan: 'Dari aturan ruang terlarang' }) });
      lap.aturanTerlarang++;
    }
    return sisa;
  };
  // 2b. Aturan "guru hanya boleh di ruang tertentu" -> aturan guru "tidak boleh" untuk ruang di luar daftar (setara; tidak menambah izin)
  const keGuru = (daftar: Kegiatan['aturan'] | undefined, tujuan: Lapis): typeof daftar => {
    if (!daftar) return daftar;
    const sisa: typeof daftar = [];
    for (const a of daftar) {
      if (a.jenis !== 'guruRuang' || !a.ruangIds.length) { sisa.push(a); continue; }
      const dalam = new Set(a.ruangIds);
      const luar = semuaRuang.filter((u) => !dalam.has(u));
      if (luar.length) tambah(tujuan, { subjek: { guruIds: [a.guruId] }, ruangIds: luar, status: 'tidak', catatan: a.catatan ?? `Dari aturan guru hanya di ${a.ruangIds.map(kodeR).join(', ')}` });
      lap.guruRuang++;
    }
    return sisa;
  };
  const dipindah = new Set(p.aturan.filter((a) => (a.jenis === 'ruangTerlarang' || a.jenis === 'guruRuang') && a.ruangIds.length).map((a) => a.id));
  p.aturan = (keTidak(p.aturan, p) ?? []) as Proyek['aturan'];
  p.aturan = (keGuru(p.aturan, p) ?? []) as Proyek['aturan'];
  for (const { l, g } of lapisan) if (g) { let sisa = keTidak(g.aturan, l); sisa = keGuru(sisa, l); if (sisa) g.aturan = sisa; }
  for (const g of p.kalender) {
    const kena = (g.aturanDiabaikan ?? []).filter((id) => dipindah.has(id));
    if (kena.length) lap.catatan.push(`Kegiatan ${g.nama} mengabaikan ${kena.length} aturan ruang global yang kini berada di Akses ruang Master; periksa Akses ruang kegiatan itu.`);
  }

  // 2c. Daftar putih ruang per mapel -> aturan mapel "tidak boleh" untuk ruang di luar daftar (Master)
  const perMapel = new Map<string, { ruang: string[]; mapel: string[] }>();
  for (const m of p.master.mapel) {
    if (!m.ruangIds?.length) continue;
    const dalam = new Set(m.ruangIds);
    const luar = semuaRuang.filter((u) => !dalam.has(u));
    const e = perMapel.get(luar.join(',')) ?? { ruang: luar, mapel: [] };
    e.mapel.push(m.id);
    perMapel.set(luar.join(','), e);
    delete m.ruangIds;
    lap.mapelPutih++;
  }
  for (const e of perMapel.values()) if (e.ruang.length) tambah(p, { subjek: { mapelIds: e.mapel }, ruangIds: e.ruang, status: 'tidak', catatan: 'Dari daftar putih ruang mapel' });

  // 2d. Ruang terlarang per beban -> aturan mapel "tidak boleh" (kelas + mapel, guru bila kembar) pada lapisan beban itu
  for (const b of p.beban) {
    const larang = (b.ruangTerlarang ?? []).filter((u) => !nonbelajar.has(u));
    if (!b.ruangTerlarang?.length) continue;
    const g = b.versiId ? p.kalender.find((x) => x.versiId === b.versiId) : undefined;
    const sem = g ? semesterKegiatan(p, g) : b.versiId ? semesterDariVersi(p, b.versiId) : undefined;
    if (larang.length) aturMapelBeban(p, sem, g, b, 'tidak', larang);
    b.ruangTerlarang = [];
    lap.bebanLarang++;
  }
  if (lap.guruRuang + lap.mapelPutih + lap.bebanLarang) lap.catatan.push('Larangan dari aturan guru-ruang, daftar putih mapel, dan ruang terlarang beban kini tidak bisa dibatalkan oleh status Boleh pada aturan kelas (dulu bisa).');

  // 3. Penyesuaian jurusan × ruang -> aturan jurusan pada lapisan yang sama
  for (const { l } of lapisan) {
    const jr = l.jurusanRuang;
    if (!jr) continue;
    for (const [j, m] of Object.entries(jr)) {
      for (const st of ['boleh', 'tidak'] as const) {
        const ids = Object.entries(m).filter(([, v]) => v === st).map(([u]) => u).filter((u) => !nonbelajar.has(u));
        if (ids.length) { tambah(l, { subjek: { jurusan: [j] }, ruangIds: ids, status: st, catatan: 'Dari penyesuaian jurusan × ruang' }); lap.jurusanRuang += ids.length; }
      }
    }
    delete l.jurusanRuang;
  }

  // 4. Ruang tetap kelas -> Utama, kecuali kelas itu sudah punya Utama dari Akses pada periode yang sama
  for (const { l, g, s } of lapisan) {
    const peta = l.ruangKelas;
    if (!peta) continue;
    const sudah = kompilasiAkses(p, s, g).utama;
    for (const [rid, uid] of Object.entries(peta)) {
      if (!uid || sudah[rid]) continue;
      if (nonbelajar.has(uid)) { lap.catatan.push(`Ruang tetap ${p.master.rombel.find((r) => r.id === rid)?.kode ?? '?'} = ${kodeR(uid)} dilewati karena bukan ruang belajar.`); continue; }
      tambah(l, { subjek: { rombelIds: [rid] }, ruangIds: [uid], status: 'utama', catatan: 'Dari ruang tetap kelas' });
      lap.ruangTetap++;
    }
    delete l.ruangKelas;
  }

  // 5. Ruang prioritas per beban -> aturan mapel
  pindahkanPrioritas(p, lap, nonbelajar, kodeR);
  return lap;
}

function pindahkanPrioritas(p: Proyek, lap: LaporanMigrasi, nonbelajar: Set<string>, kodeR: (id: string) => string): void {
  const semesters = daftarSemester(p);
  const regulerId = versiReguler(p)?.id;
  const keg = (b: Beban): Kegiatan | undefined => (b.versiId ? p.kalender.find((g) => g.versiId === b.versiId) : undefined);
  const semDari = (b: Beban): Semester | undefined => { const g = keg(b); return g ? semesterKegiatan(p, g) : semesterDariVersi(p, b.versiId ?? regulerId); };
  const diinginkan = new Map<string, string[]>();
  let dilepas = 0;
  for (const b of p.beban) {
    if (!b.ruangPrioritas.length) { diinginkan.set(b.id, []); continue; }
    const daftar = b.ruangPrioritas.filter((u) => !nonbelajar.has(u));
    if (daftar.length !== b.ruangPrioritas.length) { dilepas++; lap.catatan.push(`Prioritas ${p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?'} ${p.master.rombel.find((r) => r.id === b.rombelId)?.kode ?? '?'}: ${b.ruangPrioritas.filter((u) => nonbelajar.has(u)).map(kodeR).join(', ')} dilepas (bukan ruang belajar).`); }
    diinginkan.set(b.id, daftar);
  }
  if (![...diinginkan.values()].some((x) => x.length) ) return;
  // beban tanpa ruang prioritas sendiri, untuk menguji hasil aturan
  const bersih = p.beban.map((b) => ({ ...b, ruangPrioritas: [] as string[] }));
  const dasar = { master: p.master, get akses() { return p.akses; }, beban: bersih };
  const butuhGuru = (b: Beban, daftarSama: Beban[]): boolean => daftarSama.some((o) => o.id !== b.id && o.rombelId === b.rombelId && o.mapelId === b.mapelId && !sama(diinginkan.get(o.id) ?? [], diinginkan.get(b.id) ?? []));
  const buatAturan = (entri: Beban[], lapis: Lapis, semuaDiLapis: Beban[]): number => {
    // kelompokkan per (mapel, guru bila perlu, daftar ruang) dan kumpulkan kelasnya
    const grup = new Map<string, { mapel: string; guru?: string; ruang: string[]; kelas: Set<string> }>();
    for (const b of entri) {
      const g = butuhGuru(b, semuaDiLapis) ? b.guruId : undefined;
      const ruang = diinginkan.get(b.id) ?? [];
      const k = `${b.mapelId}|${g ?? ''}|${ruang.join(',')}`;
      const e = grup.get(k) ?? { mapel: b.mapelId, ...(g ? { guru: g } : {}), ruang, kelas: new Set<string>() };
      e.kelas.add(b.rombelId);
      grup.set(k, e);
    }
    for (const e of grup.values()) tambah(lapis, { subjek: { rombelIds: [...e.kelas], mapelIds: [e.mapel], ...(e.guru ? { guruIds: [e.guru] } : {}) }, ruangIds: e.ruang, status: 'boleh', catatan: 'Dari ruang prioritas beban' });
    return grup.size;
  };
  // 5a. beban induk: satu aturan Master bila semua semester yang memuat (kelas, mapel) sepakat, selain itu aturan semester
  const induk = p.beban.filter((b) => !keg(b));
  const kunci = (b: Beban) => `${b.rombelId}|${b.mapelId}|${b.guruId}`;
  const perKunci = new Map<string, Map<string, string[]>>();
  for (const b of induk) {
    const s = semDari(b);
    const m = perKunci.get(kunci(b)) ?? new Map<string, string[]>();
    m.set(s?.id ?? '', diinginkan.get(b.id) ?? []);
    perKunci.set(kunci(b), m);
  }
  const keMaster: Beban[] = [];
  const perSemester = new Map<string, Beban[]>();
  const sudahMaster = new Set<string>();
  for (const b of induk) {
    const d = diinginkan.get(b.id) ?? [];
    if (!d.length) continue;
    const m = perKunci.get(kunci(b)) as Map<string, string[]>;
    const semua = [...m.values()];
    if (semua.length > 1 && semua.every((x) => sama(x, d))) {
      if (!sudahMaster.has(kunci(b))) { sudahMaster.add(kunci(b)); keMaster.push(b); }
    } else {
      const sid = semDari(b)?.id ?? '';
      perSemester.set(sid, [...(perSemester.get(sid) ?? []), b]);
    }
  }
  let nAturan = 0;
  if (keMaster.length) nAturan += buatAturan(keMaster, p, induk);
  for (const [sid, daftar] of perSemester) { const s = semesters.find((x) => x.id === sid); if (s) nAturan += buatAturan(daftar, s, induk); }
  // 5b. beban kegiatan: aturan kegiatan hanya bila hasil aturan induk berbeda dari yang diinginkan
  for (const g of p.kalender) {
    if (!g.versiId) continue;
    const s = semesterKegiatan(p, g);
    const hasilInduk = prioritasMapel({ ...dasar, beban: bersih }, s, undefined);
    const bk = p.beban.filter((b) => b.versiId === g.versiId);
    const beda = bk.filter((b) => !sama(diinginkan.get(b.id) ?? [], hasilInduk[b.id] ?? []));
    if (beda.length && !g.abaikanPrioritas) nAturan += buatAturan(beda, g, bk);
  }
  // 5c. verifikasi tiap beban; yang tidak sama persis tetap membawa ruang prioritasnya sendiri
  for (const b of p.beban) {
    const g = keg(b);
    const s = semDari(b);
    const dapat = prioritasMapel({ ...dasar, beban: bersih }, s, g)[b.id] ?? [];
    const mau = diinginkan.get(b.id) ?? [];
    const lepasSakelar = (g?.abaikanPrioritas ?? s?.abaikanPrioritas) && !!g;
    if (sama(dapat, mau) || (lepasSakelar && !mau.length)) {
      if (b.ruangPrioritas.length) lap.prioritasBeban++;
      b.ruangPrioritas = [];
    } else if (b.ruangPrioritas.length || mau.length) {
      b.ruangPrioritas = [...mau];
      lap.pengecualian++;
    }
  }
  lap.aturanMapel = nAturan;
  void dilepas;
}

/** Apakah masih ada pengaturan ruang lama yang bisa dipindah (pemeriksaan murah, tanpa pratinjau). */
export function adaPengaturanLama(p: Proyek): boolean {
  if (p.master.rombel.some((r) => r.ruangIds?.length)) return true;
  if (p.aturan.some((a) => a.jenis === 'ruangTerlarang' && a.ruangIds.length)) return true;
  if (p.beban.some((b) => b.ruangPrioritas.length || b.ruangTerlarang?.length)) return true;
  if (p.master.mapel.some((m) => m.ruangIds?.length)) return true;
  if (p.aturan.some((a) => a.jenis === 'guruRuang' && a.ruangIds.length)) return true;
  const lapis: { ruangKelas?: Record<string, string>; jurusanRuang?: Semester['jurusanRuang']; aturan?: Kegiatan['aturan'] }[] = [...daftarSemester(p), ...p.kalender];
  return lapis.some((l) => Object.values(l.ruangKelas ?? {}).some(Boolean) || Object.keys(l.jurusanRuang ?? {}).length > 0 || (l.aturan ?? []).some((a) => (a.jenis === 'ruangTerlarang' || a.jenis === 'guruRuang') && a.ruangIds.length));
}
