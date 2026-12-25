import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BERKAS_TERBIT, bacaTerbit, bangunTerbit, periksaPrivasi, type Terbit } from '../src/terbit/format';
import { bangunApi, slug, type SesiApi } from '../src/api/bangun';
import { jadwalHariP } from '../src/publik/tampil';
import { proyekSekolah } from '../src/model/sekolahData';

type Isi = Record<string, unknown> & { sesi?: SesiApi[]; hari?: { tanggal: string; status: string; sesi: SesiApi[] }[] };

let t: Terbit;
let api: Map<string, unknown>;
const ambil = (jalur: string) => api.get(`api/v1/${jalur}`) as Isi;
const kunciSesi = (s: SesiApi) => `${s.kelas}|${s.mapel.kode}|${s.guru.map((g) => g.kode).join('+')}|${s.ruang?.kode ?? ''}|${s.kbm.dari}-${s.kbm.sampai}`;

beforeAll(() => {
  const h = bacaTerbit(readFileSync(BERKAS_TERBIT, 'utf8'));
  if (!h.ok) throw new Error(h.galat);
  t = h.terbit;
  api = bangunApi(t, 'abc123def456');
});

describe('API /api/v1 dari data terbit nyata', () => {
  it('membuat berkas induk dan satu berkas hari untuk setiap tanggal dalam rentang', () => {
    const meta = ambil('meta.json') as Isi & { rentang: { mulai: string; selesai: string }; jumlah: { tanggal: number; kelas: number; guru: number; ruang: number } };
    expect(meta.api).toBe('jadwal-smknbansari/v1');
    expect(meta.idTerbit).toBe('abc123def456');
    expect(meta.diterapkan).toBe(t.diterapkan);
    for (const b of ['kelas', 'guru', 'ruang', 'mapel', 'skema', 'kalender']) expect(api.has(`api/v1/${b}.json`)).toBe(true);
    const hari = [...api.keys()].filter((k) => k.startsWith('api/v1/hari/'));
    expect(hari.length).toBe(meta.jumlah.tanggal);
    expect(api.has(`api/v1/hari/${meta.rentang.mulai}.json`)).toBe(true);
    expect(api.has(`api/v1/hari/${meta.rentang.selesai}.json`)).toBe(true);
    expect([...api.keys()].filter((k) => k.startsWith('api/v1/kelas/')).length).toBe(meta.jumlah.kelas);
    expect([...api.keys()].filter((k) => k.startsWith('api/v1/guru/')).length).toBe(meta.jumlah.guru);
    expect([...api.keys()].filter((k) => k.startsWith('api/v1/ruang/')).length).toBe(meta.jumlah.ruang);
    // setiap berkas membawa amplop yang sama
    for (const isi of api.values()) expect((isi as Isi).idTerbit).toBe('abc123def456');
  });

  it('isi hari sama dengan yang ditampilkan halaman publik (jadwalHariP)', () => {
    const p = t.proyek;
    for (const tgl of ['2026-12-07', '2026-11-30', '2026-10-27', '2026-09-01']) {
      const hari = ambil(`hari/${tgl}.json`);
      const dariPublik = p.master.rombel.reduce((a, r) => a + jadwalHariP(p, tgl, 'rombel', r.id).totalJp, 0);
      const dariApi = (hari.sesi ?? []).reduce((a, s) => a + s.jp, 0);
      expect(dariApi).toBe(dariPublik);
    }
  });

  it('berkas kelas, guru, dan ruang konsisten dengan berkas hari', () => {
    const tgl = '2026-12-07';
    const semua = new Set((ambil(`hari/${tgl}.json`).sesi ?? []).map(kunciSesi));
    expect(semua.size).toBeGreaterThan(0);
    const darinya = (awal: string) =>
      [...api.entries()].filter(([k]) => k.startsWith(`api/v1/${awal}/`)).flatMap(([, v]) => ((v as Isi).hari ?? []).filter((h) => h.tanggal === tgl).flatMap((h) => h.sesi));
    const kelas = darinya('kelas').map(kunciSesi);
    expect(new Set(kelas)).toEqual(semua);
    for (const s of darinya('guru')) expect(semua.has(kunciSesi(s))).toBe(true);
    for (const s of darinya('ruang')) expect(semua.has(kunciSesi(s))).toBe(true);
  });

  it('berkas pekan memuat hari-hari kerja pekan itu dalam satu permintaan', () => {
    const meta = ambil('meta.json') as Isi & { pekan: string[]; hariKerja: number };
    expect(meta.pekan).toContain('2026-12-07');
    const pekan = ambil('pekan/2026-12-07.json') as Isi & { senin: string; sampai: string; hari: Isi[] };
    expect(pekan).toMatchObject({ senin: '2026-12-07', sampai: '2026-12-11' });
    expect(pekan.hari.length).toBe(meta.hariKerja);
    pekan.hari.forEach((h, i) => {
      const satu = ambil(`hari/${['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'][i]}.json`);
      expect(JSON.stringify(h.sesi)).toBe(JSON.stringify(satu.sesi));
    });
    for (const [jenis, kunci] of [['kelas', slug('X AT 1')], ['guru', slug(t.proyek.master.guru.find((g) => g.id === 'g12')!.kode)], ['ruang', slug('P1')]] as const) {
      const mingguan = ambil(`pekan/2026-12-07/${jenis}/${kunci}.json`);
      const setahun = ambil(`${jenis}/${kunci}.json`);
      const harap = setahun.hari!.filter((h) => h.tanggal >= '2026-12-07' && h.tanggal <= '2026-12-11');
      expect(mingguan.hari).toEqual(harap);
      expect(mingguan[jenis]).toEqual(setahun[jenis]);
    }
    expect(api.has('api/v1/pekan/2026-12-07/kelas/x-at-1.json')).toBe(true);
  });

  it('memakai nomor jam poster dan nomor jam pelajaran (KBM)', () => {
    const s = (ambil('hari/2026-12-07.json').sesi ?? []).find((x) => x.kelas === 'X AT 2' && x.mapel.kode === 'BI')!;
    expect(s).toMatchObject({ jamKe: { dari: 2, sampai: 3 }, kbm: { dari: 1, sampai: 2 }, jp: 2, mulai: '07:40', selesai: '09:00' });
    expect(s.guru[0]!.nama).toBe('Aprisia Khairunnisa, S.Pd');
  });

  it('hari libur dan akhir pekan tetap punya berkas, tanpa sesi', () => {
    expect(ambil('hari/2026-12-25.json')).toMatchObject({ status: 'libur', sesi: [], jam: [] });
    expect(ambil('hari/2026-12-05.json')).toMatchObject({ status: 'akhirPekan', sesi: [] });
  });

  it('kelas yang tidak belajar di sekolah tercatat dengan alasannya', () => {
    const hari = ambil('hari/2026-12-07.json') as Isi & { kelasTidakAktif: { kelas: string; alasan: { kode: string } }[] };
    expect(hari.kelasTidakAktif.find((k) => k.kelas === 'XI TE 1')?.alasan.kode).toBe('PKL');
    const kelas = ambil(`kelas/${slug('XI TE 1')}.json`);
    expect(kelas.hari!.find((h) => h.tanggal === '2026-12-07')).toMatchObject({ status: 'tidakAktif', sesi: [] });
  });

  it('lolos pemeriksaan privasi dan tidak memuat id internal maupun data admin', () => {
    for (const [jalur, isi] of api) expect(periksaPrivasi(isi), jalur).toEqual([]);
    const teks = JSON.stringify([...api.values()]);
    expect(teks).not.toMatch(/"(bebanId|guruId|rombelId|ruangId|pengawas|ruangKunci|catatan|akses)"/);
  });
});

describe('slug berkas', () => {
  it('mengubah kode menjadi nama berkas', () => {
    expect(slug('X AT 1')).toBe('x-at-1');
    expect(slug('RK.P1')).toBe('rk-p1');
    expect(slug('PUJ')).toBe('puj');
  });

  it('menolak dua kode yang menghasilkan berkas sama', () => {
    const p = proyekSekolah('tahun');
    const [a, b] = p.master.rombel;
    const kembar = { ...p, master: { ...p.master, rombel: p.master.rombel.map((r) => (r.id === b!.id ? { ...r, kode: a!.kode.toLowerCase() } : r)) } };
    expect(() => bangunApi(bangunTerbit(kembar, new Date('2026-12-01T00:00:00Z')), 'x')).toThrow(/berkas yang sama/);
  });
});
