import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BERKAS_TERBIT, bacaTerbit } from '../src/terbit/format';
import { bangunApi, slug } from '../src/api/bangun';
import { jadwalHariP, matriksP, rombelTidakAktifPekan } from '../src/publik/tampil';
import { barHari } from '../src/publik/kotak';
import { ruangKegiatan } from '../src/model/diSekolah';

// Kegiatan di sekolah tanpa pelajaran (classmeet, rapor): status sendiri `diSekolah`, bukan menumpang `tidakAktif`.
const h = bacaTerbit(readFileSync(BERKAS_TERBIT, 'utf8'));
if (!h.ok) throw new Error(h.galat);
const t = h.terbit;
const p = t.proyek;
const g = p.kalender.find((x) => (x.rombelDiSekolah?.length ?? 0) > 0 && !x.agenda && Object.keys(x.ruangKegiatan ?? {}).length > 0);

describe.skipIf(!g)('kegiatan di sekolah (data terbit nyata)', () => {
  const kg = g!;
  const tgl = g?.mulai ?? '';
  const ruangKelas = g ? ruangKegiatan(p, g) : {};
  const kodeRuang = new Map(p.master.ruang.map((r) => [r.id, r.kode]));

  it('kelas: status diSekolah dengan ruang Utama, tanpa pelajaran; kelas tidak di sekolah tetap tidakAktif', () => {
    let n = 0;
    for (const r of p.master.rombel) {
      const hp = jadwalHariP(p, tgl, 'rombel', r.id);
      expect(['diSekolah', 'tidakAktif']).toContain(hp.status);
      expect(hp.totalJp).toBe(0);
      if (hp.status !== 'diSekolah') continue;
      n++;
      expect(hp.alasan).toBeUndefined();
      expect(hp.ruang).toBe(ruangKelas[r.id] ? kodeRuang.get(ruangKelas[r.id]!) : undefined);
      expect(barHari(hp)?.teks).toBe(hp.ruang ? `${kg.nama} · ${hp.ruang}` : kg.nama);
    }
    expect(n).toBeGreaterThan(0);
  });

  it('ruang: menunjukkan kelas yang menempatinya; guru: tanpa jam pelajaran', () => {
    const [rombelId, ruangId] = Object.entries(ruangKelas).find(([r]) => jadwalHariP(p, tgl, 'rombel', r).status === 'diSekolah')!;
    const hr = jadwalHariP(p, tgl, 'ruang', ruangId);
    expect(hr.status).toBe('diSekolah');
    expect(hr.kelas).toContain(p.master.rombel.find((r) => r.id === rombelId)!.kode);
    expect(matriksP(p, tgl, 'ruang').baris.some((b) => b.id === ruangId)).toBe(true);
    const gr = jadwalHariP(p, tgl, 'guru', p.master.guru[0]!.id);
    expect(gr.status).toBe('diSekolah');
    expect(gr.totalJp).toBe(0);
  });

  it('kelas yang mengikuti kegiatan tidak dihitung tidak aktif sepekan', () => {
    const tdk = rombelTidakAktifPekan(p, tgl);
    for (const r of Object.keys(ruangKelas)) if (jadwalHariP(p, tgl, 'rombel', r).status === 'diSekolah') expect(tdk.has(r)).toBe(false);
  });

  it('API: kelasDiSekolah di hari/, status diSekolah + ruang di kelas/, kelas di ruang/', () => {
    const api = bangunApi(t, 'abc123def456');
    const hari = api.get(`api/v1/hari/${tgl}.json`) as { kelasDiSekolah?: { kelas: string; ruang: { kode: string } | null }[]; kelasTidakAktif: { kelas: string }[]; sesi: unknown[] };
    expect(hari.sesi).toHaveLength(0);
    expect(hari.kelasDiSekolah?.length).toBeGreaterThan(0);
    const ds = hari.kelasDiSekolah!.find((x) => x.ruang)!;
    expect(hari.kelasTidakAktif.some((x) => x.kelas === ds.kelas)).toBe(false);
    const fk = api.get(`api/v1/kelas/${slug(ds.kelas)}.json`) as { hari: { tanggal: string; status: string; ruang?: { kode: string } }[] };
    const hk = fk.hari.find((x) => x.tanggal === tgl)!;
    expect(hk.status).toBe('diSekolah');
    expect(hk.ruang?.kode).toBe(ds.ruang!.kode);
    const fr = api.get(`api/v1/ruang/${slug(ds.ruang!.kode)}.json`) as { hari: { tanggal: string; status: string; kelas?: string[] }[] } | undefined;
    if (fr) expect(fr.hari.find((x) => x.tanggal === tgl)?.kelas).toContain(ds.kelas);
  });
});
