import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BERKAS_TERBIT, bacaTerbit, periksaPrivasi, type Terbit } from '../src/terbit/format';
import { bangunApi } from '../src/api/bangun';
import { bangunPekanIni, tanggalWib } from '../src/api/pekanIni';

let t: Terbit;
beforeAll(() => {
  const h = bacaTerbit(readFileSync(BERKAS_TERBIT, 'utf8'));
  if (!h.ok) throw new Error(h.galat);
  t = h.terbit;
});
const buat = (hariIni: string) => bangunPekanIni(t, 'abc123def456', hariIni, new Date('2026-12-01T00:00:00Z'));
/** Membuang kunci tambahan v1 (nama kegiatan/skema per hari) agar isi hari bisa dibandingkan. */
const inti = (h: object) => {
  const { kegiatan: _k, skema: _s, ...sisa } = h as Record<string, unknown>;
  return sisa;
};

describe('API satu link api/pekan-ini.json', () => {
  it('memilih pekan menurut tanggal WIB; Sabtu dan Minggu sudah pekan berikutnya', () => {
    expect(buat('2026-12-09').pekan).toEqual({ senin: '2026-12-07', sampai: '2026-12-11' });
    expect(buat('2026-12-12').pekan.senin).toBe('2026-12-14');
    expect(tanggalWib(new Date('2026-12-11T17:07:00Z'))).toBe('2026-12-12');
  });

  it('isi jadwal kelas, guru, dan ruang sama dengan berkas pekan /api/v1', () => {
    const isi = buat('2026-12-07');
    const v1 = bangunApi(t, 'abc123def456');
    for (const [jenis, daftar] of [['kelas', isi.kelas], ['guru', isi.guru], ['ruang', isi.ruang]] as const) {
      expect(daftar.length).toBe([...v1.keys()].filter((k) => k.startsWith(`api/v1/${jenis}/`)).length);
      for (const e of daftar) {
        const lama = [...v1.entries()].find(([k, v]) => k.startsWith(`api/v1/pekan/2026-12-07/${jenis}/`) && (v as Record<string, { kode: string }>)[jenis]!.kode === e.kode)![1] as { hari: object[] };
        expect(e.hari.map(inti), e.kode).toEqual(lama.hari.map(inti));
      }
    }
    expect(isi.kalender.map((h) => h.tanggal)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
  });

  it('tetap terbit di luar semester, tanpa sesi', () => {
    const isi = buat('2030-01-07');
    expect(isi.kalender.every((h) => h.status === 'diluarSemester')).toBe(true);
    expect(isi.kelas.flatMap((k) => k.hari.flatMap((h) => h.sesi))).toEqual([]);
  });

  it('lolos pemeriksaan privasi dan tanpa id internal', () => {
    const isi = buat('2026-12-07');
    expect(periksaPrivasi(isi)).toEqual([]);
    expect(JSON.stringify(isi)).not.toMatch(/"(bebanId|guruId|rombelId|ruangId|waliKelasId|guruWaliIds|mapelIds|pengawas|catatan|akses)"/);
  });
});
