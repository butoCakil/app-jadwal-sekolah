import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { daftarSemester } from '../src/model/simpul';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { ruangDilarang } from '../src/mesin/validator';
import { denganAturan } from '../src/model/aturanKegiatan';
import { kompilasiAkses, konflikAkses, selesaikanAkses, usulAkses, usulRuangTetap, utamaKembar } from '../src/model/akses';
import { ruangKelasEfektif } from '../src/model/ruangKelas';
import { bangunTerbit } from '../src/terbit/format';
import type { AturanAkses, Proyek } from '../src/model/tipe';
import { terapkanInstruksi, uraiInstruksi } from '../src/ai/instruksi';
import { ringkasData } from '../src/ai/prompt';

const rb = (p: Proyek, k: string) => (p.master.rombel.find((x) => x.kode === k) as { id: string }).id;
const ru = (p: Proyek, k: string) => (p.master.ruang.find((x) => x.kode === k) as { id: string }).id;
let n = 0;
const A = (a: Omit<AturanAkses, 'id'>): AturanAkses => ({ id: `t${n++}`, ...a });

describe('akses ruang', () => {
  it('berlapis: yang khusus menimpa yang umum, kegiatan menimpa induk, "lainnya" dan satu Utama per kelas', () => {
    const p = proyekSekolah('tahun');
    const te1 = rb(p, 'XII TE 1');
    p.akses = [
      A({ subjek: { jurusan: ['TE'] }, ruangIds: [ru(p, 'D1')], status: 'boleh', lainnya: 'tidak' }),
      A({ subjek: { rombelIds: [te1] }, ruangIds: [ru(p, 'B3')], status: 'utama' }),
    ];
    const e = selesaikanAkses(p).sel.get(te1) as Map<string, string>;
    expect(e.get(ru(p, 'D1'))).toBe('boleh');
    expect(e.get(ru(p, 'B3'))).toBe('utama');
    expect(e.get(ru(p, 'C1'))).toBe('tidak');
    const g = { id: 'g', akses: [A({ subjek: { tingkat: ['XII'] }, ruangIds: [ru(p, 'C1')], status: 'cadangan' })] };
    const e2 = selesaikanAkses(p, undefined, g).sel.get(te1) as Map<string, string>;
    expect(e2.get(ru(p, 'C1'))).toBe('cadangan');
    // kelas lain (X TE 1) tidak terpengaruh oleh aturan kelas XII TE 1
    expect(selesaikanAkses(p).sel.get(rb(p, 'X TE 1'))?.get(ru(p, 'B3'))).toBe('tidak');
  });

  it('mengganti Utama di kegiatan: Utama warisan kembali ke keadaan semula, tidak tertinggal sebagai Boleh', () => {
    const p = proyekSekolah('tahun');
    const te1 = rb(p, 'XII TE 1');
    p.akses = [A({ subjek: { jurusan: ['TE'] }, ruangIds: [ru(p, 'C1')], status: 'cadangan' })];
    const sem = { id: 's', akses: [A({ subjek: { rombelIds: [te1] }, ruangIds: [ru(p, 'B3')], status: 'utama' }), A({ subjek: { rombelIds: [te1] }, ruangIds: [ru(p, 'C1')], status: 'utama' })] };
    const g = { id: 'g', akses: [A({ subjek: { rombelIds: [te1] }, ruangIds: [ru(p, 'D1')], status: 'utama' })] };
    const e = selesaikanAkses(p, sem, g);
    const m = e.sel.get(te1) as Map<string, string>;
    expect(m.get(ru(p, 'D1'))).toBe('utama');
    expect(m.has(ru(p, 'B3'))).toBe(false); // dulu: 'boleh' (centang hijau yang tak bisa dihapus)
    expect(m.get(ru(p, 'C1'))).toBe('cadangan'); // kembali ke aturan Master sebelum dijadikan Utama
    expect(e.asal.get(te1)?.has(ru(p, 'B3'))).toBe(false);
    expect(kompilasiAkses(p, sem, g).boleh[te1] ?? []).not.toContain(ru(p, 'B3'));
  });

  it('kompilasi: Tidak jadi ruang terlarang, Boleh mengalahkan larangan jurusan lama, Utama jadi ruang tetap', () => {
    const p = proyekSekolah('tahun');
    const te1 = rb(p, 'XII TE 1');
    const lab = p.master.ruang.find((r) => p.aturan.some((a) => a.jenis === 'ruangTerlarang' && a.jurusan === 'TE' && a.ruangIds.includes(r.id))) as { id: string; kode: string };
    const beban = p.beban.find((b) => b.rombelId === te1 && !b.nonTatapMuka) as NonNullable<Proyek['beban'][0]>;
    expect(ruangDilarang(p, beban).has(lab.id)).toBe(true);
    p.akses = [A({ subjek: { rombelIds: [te1] }, ruangIds: [lab.id], status: 'boleh' }), A({ subjek: { rombelIds: [te1] }, ruangIds: [ru(p, 'D1')], status: 'utama' })];
    const sem = daftarSemester(p)[0];
    const efektif = denganAturan(p, undefined, sem);
    expect(ruangDilarang(efektif, beban).has(lab.id)).toBe(false);
    expect(ruangKelasEfektif(sem, undefined, p).peta[te1]).toBe(ru(p, 'D1'));
    // kelas lain tetap kena larangan
    const lain = p.beban.find((b) => b.rombelId === rb(p, 'XII TE 2') && !b.nonTatapMuka) as NonNullable<Proyek['beban'][0]>;
    expect(ruangDilarang(efektif, lain).has(lab.id)).toBe(true);
    // proyek asli tidak tercemar data turunan
    expect(p.izinRuang).toBeUndefined();
    expect(kompilasiAkses(p).boleh[te1]).toContain(lab.id);
  });

  it('tanpa aturan akses, perilaku lama tidak berubah', () => {
    const p = proyekSekolah('tahun');
    const sem = daftarSemester(p)[0];
    expect(denganAturan(p, undefined, sem)).toBe(p);
    expect(kompilasiAkses(p).aturan).toEqual([]);
  });

  it('penyusun: Utama D1 mutlak menempatkan XII TE 1 di D1 dan "tidak" menjauhkan kelas lain', () => {
    const q = structuredClone(proyekSekolah('tahun'));
    const sem = daftarSemester(q)[0] as NonNullable<ReturnType<typeof daftarSemester>[0]>;
    const te1 = rb(q, 'XII TE 1');
    sem.akses = [
      A({ subjek: { rombelIds: [te1] }, ruangIds: [ru(q, 'D1')], status: 'utama' }),
      A({ subjek: { tingkat: ['X', 'XI'], jurusan: ['TE'] }, ruangIds: [ru(q, 'D1')], status: 'tidak' }),
    ];
    const tgl = '2026-09-14';
    const t = hitungTurunan(q, tgl, 'auto');
    const { pesan, beban } = siapkanSusun(q, t, 'auto', tgl, { mode: 'nol', detik: 8, lunak: true });
    expect(pesan.ruangKelas?.[te1]).toBe(ru(q, 'D1'));
    const h = susun(pesan.p, { skemaPerHari: pesan.skemaPerHari, tetap: pesan.tetap, awal: pesan.awal, aturan: pesan.aturan, kedalaman: pesan.kedalaman, prioritasLunak: pesan.prioritasLunak, batasMs: 8000, ruangKelas: pesan.ruangKelas, ruangKelasMutlak: pesan.ruangKelasMutlak });
    const bm = new Map(beban.map((b) => [b.id, b]));
    const d1 = ru(q, 'D1');
    let kelasLain = 0;
    for (const s of h.slots) {
      const b = bm.get(s.bebanId);
      const r = q.master.rombel.find((x) => x.id === b?.rombelId);
      if (s.ruangId === d1 && r && r.jurusan === 'TE' && r.tingkat !== 'XII') kelasLain++;
    }
    expect(kelasLain).toBe(0);
  }, 30000);

  it('usulan dari jadwal: Utama = ruang non-teori yang paling sering, sisanya Boleh', () => {
    const p = proyekSekolah('tahun');
    const sem = daftarSemester(p)[0];
    const t = hitungTurunan(p, '2026-11-10', 'auto');
    const ids = p.master.rombel.filter((r) => r.kode === 'XII TE 1').map((r) => r.id);
    const u = usulAkses(p, t.slots, ids);
    expect(u.filter((a) => a.status === 'utama')).toHaveLength(1);
    expect(sem).toBeTruthy();
    // Boleh tidak pernah membongkar larangan jurusan, dan tidak memuat ruang teori
    const semua = usulAkses(p, t.slots, p.master.rombel.map((r) => r.id));
    for (const a of semua.filter((x) => x.status === 'boleh')) {
      const r = p.master.rombel.find((x) => x.id === a.subjek.rombelIds?.[0]) as NonNullable<(typeof p.master.rombel)[0]>;
      const larang = new Set(p.aturan.flatMap((x) => (x.jenis === 'ruangTerlarang' && x.jurusan === r.jurusan ? x.ruangIds : [])));
      for (const id of a.ruangIds) {
        expect(larang.has(id)).toBe(false);
        expect(p.master.ruang.find((x) => x.id === id)?.jenis).not.toBe('teori');
      }
    }
    // satu bengkel tidak dijadikan Utama dua kelas dengan tingkat dan jurusan sama bila ada pilihan lain
    const [k1, k2] = p.master.rombel.filter((r) => r.tingkat === 'XII' && r.jurusan === 'TE').slice(0, 2) as [(typeof p.master.rombel)[0], (typeof p.master.rombel)[0]];
    const D1 = ru(p, 'D1');
    const B3 = ru(p, 'B3');
    const sl = (rombelId: string, ruangId: string, n: number) => {
      const bb = p.beban.find((x) => x.rombelId === rombelId) as NonNullable<(typeof p.beban)[0]>;
      return Array.from({ length: n }, (_, i) => ({ id: `s${rombelId}${ruangId}${i}`, bebanId: bb.id, hari: 0, jam: i + 1, ruangId, versiId: 'x' }));
    };
    const dua = usulAkses(p, [...sl(k1.id, D1, 5), ...sl(k1.id, B3, 2), ...sl(k2.id, D1, 6), ...sl(k2.id, B3, 3)] as never, [k1.id, k2.id]);
    const u1 = dua.find((x) => x.status === 'utama' && x.subjek.rombelIds?.[0] === k1.id)?.ruangIds[0];
    const u2 = dua.find((x) => x.status === 'utama' && x.subjek.rombelIds?.[0] === k2.id)?.ruangIds[0];
    expect(u1).toBe(D1);
    expect(u2).toBe(B3);
  });

  it('akses ruang adalah data admin: tidak ikut terbit', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const a = A({ subjek: {}, ruangIds: [ru(p, 'D1')], status: 'boleh' });
    p.akses = [a];
    (daftarSemester(p)[0] as NonNullable<ReturnType<typeof daftarSemester>[0]>).akses = [a];
    (p.kalender[0] as NonNullable<(typeof p.kalender)[0]>).akses = [a];
    const t = JSON.stringify(bangunTerbit(p));
    expect(t).not.toContain('"akses"');
  });

  it('asisten AI: op aksesRuang menambah aturan di induk atau kegiatan, ditolak bila salah, tampil di DATA', () => {
    const p = proyekSekolah('tahun');
    const u = uraiInstruksi([
      { op: 'aksesRuang', tingkat: ['XII'], jurusan: ['TE'], ruang: ['D1', 'B3'], status: 'boleh', lainnya: 'tidak' },
      { op: 'aksesRuang', rombel: 'XII TE 1', ruang: ['D1'], status: 'utama' },
    ]);
    expect(u.galat).toEqual([]);
    const r = terapkanInstruksi(p, {}, u.instruksi);
    expect(r.galat).toEqual([]);
    const sem = daftarSemester(p)[0] as NonNullable<ReturnType<typeof daftarSemester>[0]>;
    // "XII TE: D1, B3 boleh, lainnya tidak" ditulis di baris kelompok peta kelas (Boleh + Tidak, ruang lain diuraikan), Utama di sel kelas
    expect(sem.akses).toHaveLength(3);
    expect(sem.akses?.slice(0, 2).map((a) => a.status).sort()).toEqual(['boleh', 'tidak']);
    expect(sem.akses?.slice(0, 2).every((a) => !a.lainnya && JSON.stringify(a.subjek) === JSON.stringify({ tingkat: ['XII'], jurusan: ['TE'] }))).toBe(true);
    expect(sem.akses?.[2]?.subjek.rombelIds).toEqual([rb(p, 'XII TE 1')]);
    expect(ringkasData(p, {})).toContain('AKSES RUANG');
    expect(ringkasData(p, {})).toContain('XII TE 1');
    // kesalahan: utama dengan dua ruang, status salah, rombel digabung dengan tingkat, ruang tak dikenal
    expect(uraiInstruksi([{ op: 'aksesRuang', rombel: 'XII TE 1', ruang: ['D1', 'B3'], status: 'utama' }]).galat).toHaveLength(1);
    expect(uraiInstruksi([{ op: 'aksesRuang', ruang: ['D1'], status: 'mungkin' }]).galat).toHaveLength(1);
    expect(uraiInstruksi([{ op: 'aksesRuang', rombel: 'XII TE 1', tingkat: ['XII'], ruang: ['D1'], status: 'boleh' }]).galat).toHaveLength(1);
    const x = uraiInstruksi([{ op: 'aksesRuang', ruang: ['ZZZ'], status: 'boleh' }]);
    expect(terapkanInstruksi(p, {}, x.instruksi).galat).toHaveLength(1);
    expect(daftarSemester(p)[0]?.akses).toHaveLength(3); // gagal = tidak ada yang berubah (data dipulihkan)
    // hapus semua
    const h = terapkanInstruksi(p, {}, uraiInstruksi([{ op: 'aksesRuang', hapusSemua: true }]).instruksi);
    expect(h.galat).toEqual([]);
    expect(daftarSemester(p)[0]?.akses).toBeUndefined();
  });

  it('aturan guru terhubung: "Pak X hanya di B3" membatasi bebannya DAN membuat B3 tersedia bagi kelasnya; pertentangan dilaporkan', () => {
    const p = proyekSekolah('tahun');
    const te1 = rb(p, 'XII TE 1');
    // guru yang punya beban di XII TE 1, dan guru lain di kelas yang sama
    const bTe1 = p.beban.filter((b) => b.rombelId === te1);
    const guru = bTe1[0]?.guruId as string;
    const lain = bTe1.find((b) => b.guruId !== guru && !b.timGuruIds.includes(guru)) as NonNullable<(typeof bTe1)[0]>;
    const B3 = ru(p, 'B3');
    p.akses = [A({ subjek: { guruIds: [guru], rombelIds: [te1] }, ruangIds: [B3], status: 'boleh', lainnya: 'tidak' })];
    // sisi kelas ikut berubah: B3 tersedia bagi XII TE 1 padahal tak ada aturan kelas
    expect(selesaikanAkses(p).sel.get(te1)?.get(B3)).toBe('boleh');
    // sisi guru: beban guru itu di kelas itu hanya boleh B3; guru lain di kelas yang sama tidak terkena larangan "lainnya"
    const mesin = denganAturan(p);
    const b = bTe1.find((x) => x.guruId === guru) as NonNullable<(typeof bTe1)[0]>;
    const dil = ruangDilarang(mesin, { ...b, ruangPrioritas: [], ruangTerlarang: [] });
    expect(dil.has(B3)).toBe(false);
    expect(dil.has(ru(p, 'D1'))).toBe(true);
    expect(ruangDilarang(mesin, { ...lain, ruangTerlarang: [] }).has(ru(p, 'D1'))).toBe(false);
    // guru yang sama di kelas lain tidak terpengaruh
    const bLain = p.beban.find((x) => x.guruId === guru && x.rombelId !== te1);
    if (bLain) expect(ruangDilarang(mesin, { ...bLain, ruangTerlarang: [] }).has(ru(p, 'D1'))).toBe(ruangDilarang(p, { ...bLain, ruangTerlarang: [] }).has(ru(p, 'D1')));
    expect(konflikAkses(p)).toEqual([]);
    // pertentangan: aturan kelas melarang B3 bagi XII TE 1
    p.akses.push(A({ subjek: { rombelIds: [te1] }, ruangIds: [B3], status: 'tidak' }));
    expect(selesaikanAkses(p).sel.get(te1)?.get(B3)).toBe('tidak');
    const k = konflikAkses(p);
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ guruId: guru, rombelId: te1, ruangId: B3 });
    expect(ringkasData(p, {})).toContain('PERTENTANGAN AKSES');
  });

  it('asisten AI: aturan guru lewat op aksesRuang (guru), dan status yang tidak berlaku bagi guru ditolak', () => {
    const p = proyekSekolah('tahun');
    const b = p.beban.find((x) => p.master.rombel.find((r) => r.id === x.rombelId)?.kode === 'XII TE 1') as NonNullable<(typeof p.beban)[0]>;
    const kodeGuru = p.master.guru.find((x) => x.id === b.guruId)?.kode as string;
    const u = uraiInstruksi([{ op: 'aksesRuang', guru: [kodeGuru], rombel: 'XII TE 1', ruang: ['B3'], status: 'boleh', lainnya: 'tidak' }]);
    expect(u.galat).toEqual([]);
    expect(terapkanInstruksi(p, {}, u.instruksi).galat).toEqual([]);
    expect(daftarSemester(p)[0]?.akses?.[0]?.subjek.guruIds).toEqual([b.guruId]);
    expect(uraiInstruksi([{ op: 'aksesRuang', guru: [kodeGuru], ruang: ['B3'], status: 'utama' }]).galat).toHaveLength(1);
    expect(terapkanInstruksi(p, {}, uraiInstruksi([{ op: 'aksesRuang', guru: ['ZZZ'], ruang: ['B3'], status: 'boleh' }]).instruksi).galat).toHaveLength(1);
  });

  it('penyusun menaati aturan guru: beban guru itu di kelas itu hanya jatuh di ruang yang diizinkan', () => {
    const q = structuredClone(proyekSekolah('tahun'));
    const sem = daftarSemester(q)[0] as NonNullable<ReturnType<typeof daftarSemester>[0]>;
    const te1 = rb(q, 'XII TE 1');
    const guru = (q.beban.find((b) => b.rombelId === te1 && b.jp > 0) as NonNullable<(typeof q.beban)[0]>).guruId;
    const B3 = ru(q, 'B3');
    sem.akses = [A({ subjek: { guruIds: [guru], rombelIds: [te1] }, ruangIds: [B3], status: 'boleh', lainnya: 'tidak' })];
    const tgl = '2026-09-14';
    const t = hitungTurunan(q, tgl, 'auto');
    const { pesan, beban } = siapkanSusun(q, t, 'auto', tgl, { mode: 'nol', detik: 8, lunak: true });
    expect(pesan.p.larangGuru?.length).toBeGreaterThan(0);
    const h = susun(pesan.p, { skemaPerHari: pesan.skemaPerHari, tetap: pesan.tetap, awal: pesan.awal, aturan: pesan.aturan, kedalaman: pesan.kedalaman, prioritasLunak: pesan.prioritasLunak, batasMs: 8000, ruangKelas: pesan.ruangKelas, ruangKelasMutlak: pesan.ruangKelasMutlak });
    const bm = new Map(beban.map((b) => [b.id, b]));
    let milik = 0;
    let diLuar = 0;
    for (const s of h.slots) {
      const b = bm.get(s.bebanId);
      if (!b || b.rombelId !== te1 || b.guruId !== guru) continue;
      milik++;
      if (s.ruangId !== B3) diLuar++;
    }
    expect(milik).toBeGreaterThan(0);
    expect(diLuar).toBe(0);
  }, 30000);
});

describe('ruang tetap tanpa kembar', () => {
  it('Utama kembar terdeteksi dan dibagi dari ruang yang boleh, yang sudah unik tidak berubah', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const kelas = p.master.rombel.filter((r) => r.tingkat === 'X' && r.jurusan === 'TE').slice(0, 3);
    const teori = p.master.ruang.filter((u) => u.jenis === 'teori' && u.dijadwalkan !== false).slice(0, 4).map((u) => u.id);
    const bengkel = p.master.ruang.find((u) => u.jenis !== 'teori' && u.dijadwalkan !== false)!.id;
    p.akses = [];
    for (const r of kelas) {
      p.akses.push({ id: 'b' + r.id, subjek: { rombelIds: [r.id] }, ruangIds: teori, status: 'boleh' });
      p.akses.push({ id: 'u' + r.id, subjek: { rombelIds: [r.id] }, ruangIds: [bengkel], status: 'utama' });
    }
    const ids = kelas.map((r) => r.id);
    expect(utamaKembar(p, undefined, undefined, ids).get(bengkel)?.length).toBe(3);
    const u = usulRuangTetap(p, undefined, undefined, ids);
    expect(u.gagal).toEqual([]);
    expect(u.diubah.length).toBe(2); // satu kelas tetap memegang ruangnya
    expect(new Set(u.diubah.map((x) => x.ke)).size).toBe(2);
    for (const x of u.diubah) expect(teori).toContain(x.ke);
    p.akses.push(...u.aturan);
    expect(utamaKembar(p, undefined, undefined, ids).size).toBe(0);
    // sudah unik: tidak ada yang diubah lagi
    expect(usulRuangTetap(p, undefined, undefined, ids).aturan).toEqual([]);
  });
});

describe('akses ruang: aturan mapel (ruang prioritas)', () => {
  const siap = () => {
    const p = proyekSekolah('tahun');
    const b = p.beban.find((x) => !x.nonTatapMuka)!;
    b.ruangPrioritas = [];
    const u1 = p.master.ruang.find((r) => r.jenis === 'praktik')!;
    const u2 = p.master.ruang.find((r) => r.jenis === 'lab')!;
    return { p, b, u1, u2 };
  };
  it('mengisi ruang prioritas beban, berurutan, dan beban dengan prioritas sendiri tidak ditimpa', () => {
    const { p, b, u1, u2 } = siap();
    p.akses = [A({ subjek: { rombelIds: [b.rombelId], mapelIds: [b.mapelId] }, ruangIds: [u2.id, u1.id], status: 'boleh' })];
    const ak = kompilasiAkses(p, daftarSemester(p)[0], undefined);
    expect(ak.prioritas[b.id]).toEqual([u2.id, u1.id]);
    expect(denganAturan(p, undefined, daftarSemester(p)[0]).beban.find((x) => x.id === b.id)?.ruangPrioritas).toEqual([u2.id, u1.id]);
    b.ruangPrioritas = [u1.id];
    expect(kompilasiAkses(p, daftarSemester(p)[0], undefined).prioritas[b.id]).toBeUndefined();
  });
  it('lapisan kegiatan menimpa induk dan aturan mapel tidak mengubah status ruang kelas', () => {
    const { p, b, u1, u2 } = siap();
    const s = daftarSemester(p)[0]!;
    p.akses = [A({ subjek: { rombelIds: [b.rombelId], mapelIds: [b.mapelId] }, ruangIds: [u1.id], status: 'boleh' })];
    const g = p.kalender[0]!;
    g.akses = [A({ subjek: { rombelIds: [b.rombelId], mapelIds: [b.mapelId] }, ruangIds: [u2.id], status: 'boleh' })];
    expect(kompilasiAkses(p, s, undefined).prioritas[b.id]).toEqual([u1.id]);
    expect(kompilasiAkses(p, s, g).prioritas[b.id]).toEqual([u2.id]);
    expect(selesaikanAkses(p, s, g).sel.get(b.rombelId)?.size ?? 0).toBe(0);
  });
});
