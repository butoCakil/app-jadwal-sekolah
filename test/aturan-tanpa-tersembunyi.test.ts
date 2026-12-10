import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { kompilasiAkses, selesaikanAkses } from '../src/model/akses';
import { aturanSisa, keadaanMapel, rapikanAksesProyek } from '../src/model/matriksAkses';
import { petaKelompok, ubahSel, ubahSelKelompok } from '../src/model/petaAkses';
import { semesterKegiatan } from '../src/model/simpul';
import { tulisAksesSederhana } from '../src/ai/ruangAi';
import type { AturanAkses, Proyek } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-10des.json', 'utf8')).proyek as Proyek;
const id = (p: Proyek, jenis: 'ruang' | 'mapel' | 'rombel', kode: string): string => (p.master[jenis] as { id: string; kode: string }[]).find((x) => x.kode === kode)!.id;
const semua = (p: Proyek): AturanAkses[] => [...(p.akses ?? []), ...(p.semesters ?? []).flatMap((s) => s.akses ?? []), ...p.kalender.flatMap((g) => g.akses ?? [])];
const norm = (v: unknown): unknown => v instanceof Map ? norm(Object.fromEntries(v)) : v instanceof Set ? [...v].sort() : Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, norm(x)])) : v;
/** Hasil akhir yang dipakai mesin dan peta (tanpa id/urutan aturan hasil kompilasi). */
function ringkas(p: Proyek, s?: Proyek['semesters'] extends (infer T)[] | undefined ? T : never, g?: Proyek['kalender'][number]): unknown {
  const k = kompilasiAkses(p, s, g);
  const terlarang = Object.fromEntries(p.master.rombel.map((r) => [r.id, [...new Set(k.aturan.flatMap((a) => (a.jenis === 'ruangTerlarang' && (a.rombelIds ?? []).includes(r.id) ? a.ruangIds : [])))].sort()]));
  const larang = k.larangGuru.flatMap((x) => (x.bebanIds?.length ? x.bebanIds.map((b) => `b:${b}`) : x.guruIds.flatMap((gg) => x.rombelIds.map((r) => `${gg}|${r}`))).flatMap((kunci) => x.ruangIds.map((u) => `${kunci}|${u}`))).sort();
  return norm({ sel: selesaikanAkses(p, s, g).sel, prioritas: k.prioritas, cadanganBeban: k.cadanganBeban, boleh: k.boleh, cadangan: k.cadangan, utama: k.utama, terlarang, larang });
}
const hasil = (p: Proyek): string => JSON.stringify([...(p.semesters ?? []).map((s) => ringkas(p, s)), ...p.kalender.filter((g) => g.akses).map((g) => ringkas(p, semesterKegiatan(p, g), g))]);

describe('tidak ada aturan ruang tersembunyi', () => {
  it('data Benny: setelah dirapikan semua aturan punya tempat di matriks, hasil akhir sama persis', () => {
    const p = structuredClone(asli);
    expect(semua(p).filter(aturanSisa).length).toBeGreaterThan(20);
    const sebelum = hasil(p);
    const r = rapikanAksesProyek(p);
    expect(r.dibuang).toBe(2); // dua aturan kosong di Genap
    expect(semua(p).filter(aturanSisa)).toEqual([]);
    expect(hasil(p)).toBe(sebelum);
    // KIK XI TE + DKV tetap satu aturan, bisa dibuka di lingkup XI + TE, DKV
    const genap = p.semesters!.find((s) => s.nama.startsWith('Genap'))!;
    expect(keadaanMapel(genap.akses, id(p, 'mapel', 'KIK'), { tingkat: ['XI'], jurusan: ['DKV', 'TE'] }).prio).toEqual([id(p, 'ruang', 'I1')]);
  });

  it('asisten: aturan mapel untuk beberapa jurusan ditulis sebagai satu sel lingkup majemuk, beberapa kelas per kelas', () => {
    const p = structuredClone(asli);
    const w: { akses?: AturanAkses[] } = {};
    const kik = id(p, 'mapel', 'KIK');
    const i1 = id(p, 'ruang', 'I1');
    expect(tulisAksesSederhana(w, { mapelIds: [kik], guruIds: [], rombelIds: [], tingkat: ['XI'], jurusan: ['TE', 'DKV'] }, [i1], 'boleh')).toBe(true);
    expect(w.akses).toHaveLength(1);
    expect(keadaanMapel(w.akses, kik, { tingkat: ['XI'], jurusan: ['TE', 'DKV'] }).prio).toEqual([i1]);
    const k2 = [id(p, 'rombel', 'XI TE 2'), id(p, 'rombel', 'XI TE 3')];
    expect(tulisAksesSederhana(w, { mapelIds: [kik], guruIds: [], rombelIds: k2, tingkat: [], jurusan: [] }, [i1], 'cadangan')).toBe(true);
    expect(w.akses!.filter(aturanSisa)).toEqual([]);
    expect(w.akses!.filter((a) => a.status === 'cadangan').map((a) => a.subjek.rombelIds)).toEqual(k2.map((r) => [r]));
  });

  it('asisten: aturan kelas per jurusan/angkatan ke baris kelompok; "ruang lainnya" diuraikan; Utama untuk kelompok ditolak', () => {
    const p = structuredClone(asli);
    const w: { akses?: AturanAkses[] } = {};
    const i1 = id(p, 'ruang', 'I1');
    const b3 = id(p, 'ruang', 'B3');
    const ruang = p.master.ruang.map((u) => u.id);
    expect(tulisAksesSederhana(w, { mapelIds: [], guruIds: [], rombelIds: [], tingkat: ['X', 'XI', 'XII'], jurusan: [] }, [i1], 'tidak')).toBe(true);
    expect(w.akses).toHaveLength(3);
    expect(petaKelompok([w.akses], { tingkat: 'XI' }).get(i1)).toBe('tidak');
    expect(tulisAksesSederhana(w, { mapelIds: [], guruIds: [], rombelIds: [], tingkat: [], jurusan: ['TE'] }, [b3], 'boleh', 'tidak', ruang)).toBe(true);
    const te = petaKelompok([w.akses], { jurusan: 'TE' });
    expect(te.get(b3)).toBe('boleh');
    expect(te.size).toBe(ruang.length);
    expect(w.akses!.filter(aturanSisa)).toEqual([]);
    expect(tulisAksesSederhana(w, { mapelIds: [], guruIds: [], rombelIds: [], tingkat: [], jurusan: ['TE'] }, [b3], 'utama')).toBe(false);
  });

  it('cat baris kelompok menimpa sel kelas di lapisan yang sama dan berlaku untuk kelas baru', () => {
    const p = structuredClone(asli);
    const te1 = id(p, 'rombel', 'X TE 1');
    const k1 = id(p, 'ruang', 'K1');
    let d = ubahSel([], [{ rombelId: te1, ruangId: k1, status: 'boleh' }]);
    d = ubahSelKelompok(d, { jurusan: 'TE' }, [{ ruangId: k1, status: 'tidak' }], [te1]);
    expect(d).toHaveLength(1);
    expect(d[0]!.subjek).toEqual({ jurusan: ['TE'] });
    const q = { ...p, akses: d, semesters: [] } as Proyek;
    expect(selesaikanAkses(q).sel.get(te1)?.get(k1)).toBe('tidak');
    d = ubahSelKelompok(d, { jurusan: 'TE' }, [{ ruangId: k1, status: null }]);
    expect(d).toEqual([]);
  });
});
