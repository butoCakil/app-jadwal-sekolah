import { denganAturan } from '../src/model/aturanKegiatan';
import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { ruangDilarang } from '../src/mesin/validator';
import { abaikanPrioritasEfektif } from '../src/model/ruangKelas';
import { terapkanInstruksi, uraiInstruksi } from '../src/ai/instruksi';
import { daftarSemester } from '../src/model/simpul';
import { uraiPembatas } from '../src/model/ruangAturan';
import { ruangKelasEfektif, setRuangKelas } from '../src/model/ruangKelas';

const KELAS: Record<string, string> = { 'XII TE 1': 'D1', 'XII TE 2': 'B3', 'XII TE 3': 'C1', 'XII TE 4': 'I1' };

describe('ruang tetap kelas', () => {
  it('berlapis: kegiatan menimpa induk, "" = tidak diatur', () => {
    const p = proyekSekolah('tahun');
    const sem = daftarSemester(p)[0] as NonNullable<ReturnType<typeof daftarSemester>[0]>;
    setRuangKelas(sem, false, 'a', 'r1');
    setRuangKelas(sem, false, 'b', 'r2');
    const g = { id: 'g' } as Parameters<typeof ruangKelasEfektif>[1];
    setRuangKelas(g as NonNullable<typeof g>, true, 'a', 'r3');
    setRuangKelas(g as NonNullable<typeof g>, true, 'b', '');
    expect(ruangKelasEfektif(sem, g).peta).toEqual({ a: 'r3' });
    expect(ruangKelasEfektif(sem, undefined).peta).toEqual({ a: 'r1', b: 'r2' });
    expect(ruangKelasEfektif(sem, undefined).mutlak).toBe(true);
  });

  it('op AI ruangKelas menetapkan ruang, menolak kode tak dikenal', () => {
    const p = proyekSekolah('tahun');
    const { instruksi, galat } = uraiInstruksi([{ op: 'ruangKelas', kelas: KELAS, mutlak: true }]);
    expect(galat).toEqual([]);
    const r = terapkanInstruksi(p, {}, instruksi);
    expect(r.galat).toEqual([]);
    const sem = daftarSemester(p)[0];
    // satu konsep: ruang tetap = aturan Akses ruang berstatus Utama di semester itu
    expect(sem?.akses?.filter((a) => a.status === 'utama')).toHaveLength(4);
    expect(sem?.ruangKelas).toBeUndefined();
    const peta = ruangKelasEfektif(sem, undefined, p).peta;
    expect(Object.keys(peta)).toHaveLength(4);
    // mengganti ruang tetap satu kelas tidak menumpuk aturan Utama
    terapkanInstruksi(p, {}, uraiInstruksi([{ op: 'ruangKelas', kelas: { 'XII TE 1': 'B3' } }]).instruksi);
    expect(sem?.akses?.filter((a) => a.status === 'utama')).toHaveLength(4);
    terapkanInstruksi(p, {}, uraiInstruksi([{ op: 'ruangKelas', kelas: { 'XII TE 1': '' } }]).instruksi);
    expect(sem?.akses?.filter((a) => a.status === 'utama')).toHaveLength(3);
    const buruk = terapkanInstruksi(structuredClone(p), {}, uraiInstruksi([{ op: 'ruangKelas', kelas: { 'XII TE 1': 'ZZZ' } }]).instruksi);
    expect(buruk.galat.join(' ')).toMatch(/ruang tidak dikenal/);
  });

  it('solver: semua mapel (non-lapangan) kelas XII TE di ruang tetapnya, termasuk mapel berruang prioritas', () => {
    const q = structuredClone(proyekSekolah('tahun'));
    const sem = daftarSemester(q)[0];
    const peta: Record<string, string> = {};
    for (const [k, r] of Object.entries(KELAS)) peta[(q.master.rombel.find((x) => x.kode === k) as { id: string }).id] = (q.master.ruang.find((x) => x.kode === r) as { id: string }).id;
    if (sem) sem.ruangKelas = peta;
    const tgl = '2026-09-14';
    const t = hitungTurunan(q, tgl, 'auto');
    const { pesan, beban } = siapkanSusun(q, t, 'auto', tgl, { mode: 'nol', detik: 8, lunak: true });
    expect(pesan.ruangKelas).toEqual(peta);
    const h = susun(pesan.p, { skemaPerHari: pesan.skemaPerHari, tetap: pesan.tetap, awal: pesan.awal, aturan: pesan.aturan, kedalaman: pesan.kedalaman, prioritasLunak: pesan.prioritasLunak, batasMs: pesan.batasMs, ruangKelas: pesan.ruangKelas, ruangKelasMutlak: pesan.ruangKelasMutlak, sertakanSlot: true });
    const rb = new Map(beban.map((b) => [b.id, b.rombelId]));
    const lap = new Set(q.master.ruang.filter((r) => r.jenis === 'lapangan').map((r) => r.id));
    let diperiksa = 0;
    for (const s of h.slots) {
      const rid = rb.get(s.bebanId) as string;
      const rumah = peta[rid];
      if (!rumah || !s.ruangId || lap.has(s.ruangId)) continue;
      diperiksa++;
      expect(s.ruangId).toBe(rumah);
    }
    expect(diperiksa).toBeGreaterThan(50);
  }, 120_000);

  it('biayaGeser kecil lebih berani: lebih banyak pertemuan bergeser dari jadwal awal', () => {
    const q = structuredClone(proyekSekolah('tahun'));
    const tgl = '2026-09-14';
    const t = hitungTurunan(q, tgl, 'auto');
    const dasar = siapkanSusun(q, t, 'auto', tgl, { mode: 'nol', detik: 5, lunak: true });
    const h0 = susun(dasar.pesan.p, { skemaPerHari: dasar.pesan.skemaPerHari, tetap: [], aturan: dasar.pesan.aturan, kedalaman: 2, prioritasLunak: 'bilaPerlu', batasMs: 5000, sertakanSlot: true });
    const awal = h0.slots;
    const jalan = (biayaGeser: number) => {
      const h = susun(dasar.pesan.p, { skemaPerHari: dasar.pesan.skemaPerHari, tetap: [], awal, aturan: dasar.pesan.aturan, kedalaman: 2, prioritasLunak: 'bilaPerlu', batasMs: 5000, biayaGeser, preferensi: { ruangTetap: 0, lubangGuru: 60, lubangRombel: 60 }, sertakanSlot: true });
      const lama = new Map(awal.map((s) => [s.bebanId + '|' + s.hari + '|' + s.jam, 1]));
      return h.slots.filter((s) => !lama.has(s.bebanId + '|' + s.hari + '|' + s.jam)).length;
    };
    expect(jalan(3)).toBeGreaterThanOrEqual(jalan(40));
  }, 120_000);

  it('abaikanPrioritas mengosongkan ruang prioritas beban untuk penyusun, dan uraiPembatas menampilkannya', () => {
    const q = structuredClone(proyekSekolah('tahun'));
    const sem = daftarSemester(q)[0] as NonNullable<ReturnType<typeof daftarSemester>[0]>;
    const tgl = '2026-09-14';
    const ada = (pp: typeof q) => pp.beban.filter((b) => b.ruangPrioritas.length > 0).length;
    const t0 = hitungTurunan(q, tgl, 'auto');
    const s0 = siapkanSusun(q, t0, 'auto', tgl, { mode: 'nol', detik: 1, lunak: true });
    expect(ada(s0.pesan.p)).toBeGreaterThan(0);
    const bPrio = t0.beban.find((b) => b.ruangPrioritas.length > 0) as NonNullable<(typeof t0.beban)[0]>;
    const uraian = uraiPembatas(q, undefined, sem, bPrio);
    expect(uraian.some((x) => x.sumber === 'prioritas' && x.ruang.length > 0)).toBe(true);
    expect(uraian.some((x) => x.sumber === 'jenisMapel')).toBe(true);
    sem.abaikanPrioritas = true;
    const t1 = hitungTurunan(q, tgl, 'auto');
    const s1 = siapkanSusun(q, t1, 'auto', tgl, { mode: 'nol', detik: 1, lunak: true });
    expect(ada(s1.pesan.p)).toBe(0);
    expect(uraiPembatas(q, undefined, sem, bPrio).find((x) => x.sumber === 'prioritas')?.teks).toMatch(/DIABAIKAN/);
  });

  it('aturan ruang terlarang untuk beberapa kelas sekaligus (satu aturan), lewat AI maupun model', () => {
    const p = proyekSekolah('tahun');
    const { instruksi, galat } = uraiInstruksi([{ op: 'ruangTerlarang', rombel: ['XII TE 1', 'XII TE 2'], ruang: ['B1'] }]);
    expect(galat).toEqual([]);
    const r = terapkanInstruksi(p, {}, instruksi);
    expect(r.galat).toEqual([]);
    // cara lama "ruangTerlarang" kini ditulis sebagai satu aturan Akses ruang berstatus Tidak boleh
    expect(p.aturan.filter((x) => x.jenis === 'ruangTerlarang' && 'rombelIds' in x && x.rombelIds)).toHaveLength(0);
    const sem = daftarSemester(p)[0];
    const a = (sem?.akses ?? []).filter((x) => x.status === 'tidak' && x.subjek.rombelIds?.length === 2);
    expect(a).toHaveLength(1);
    const pd = denganAturan(p, undefined, sem);
    const b1 = p.beban.find((b) => p.master.rombel.find((x) => x.id === b.rombelId)?.kode === 'XII TE 2') as NonNullable<(typeof p.beban)[0]>;
    const b3 = p.beban.find((b) => p.master.rombel.find((x) => x.id === b.rombelId)?.kode === 'XII TE 3') as NonNullable<(typeof p.beban)[0]>;
    const b1id = p.master.ruang.find((x) => x.kode === 'B1')?.id as string;
    expect(ruangDilarang(pd, b1).has(b1id)).toBe(true);
    expect(ruangDilarang(pd, { ...b3, ruangTerlarang: [] }).has(b1id)).toBe(ruangDilarang(p, { ...b3, ruangTerlarang: [] }).has(b1id));
  });

  it('sakelar abaikanPrioritas tidak diwarisi kegiatan', () => {
    expect(abaikanPrioritasEfektif({ abaikanPrioritas: true }, {})).toBe(false);
    expect(abaikanPrioritasEfektif({ abaikanPrioritas: true }, undefined)).toBe(true);
    expect(abaikanPrioritasEfektif({}, { abaikanPrioritas: true })).toBe(true);
  });
});
