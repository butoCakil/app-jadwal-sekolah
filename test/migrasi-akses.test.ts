import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { migrasiKeAkses } from '../src/model/migrasiAkses';
import { ruangDilarang } from '../src/mesin/validator';
import { denganAturan, aturanEfektif } from '../src/model/aturanKegiatan';
import { kompilasiAkses } from '../src/model/akses';
import { daftarSemester, semesterDariVersi, semesterKegiatan } from '../src/model/simpul';
import { versiReguler } from '../src/model/kalender';
import { ruangKelasEfektif } from '../src/model/ruangKelas';
import type { Proyek } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;

/** Ruang yang dilarang dan ruang prioritas efektif tiap beban pada tiap periode, untuk membandingkan sebelum dan sesudah. */
function potret(p: Proyek): Record<string, { larang: string[]; prio: string[]; tetap: string }> {
  const hasil: Record<string, { larang: string[]; prio: string[]; tetap: string }> = {};
  const periode: { g?: (typeof p.kalender)[number]; s?: ReturnType<typeof daftarSemester>[number] }[] = [...daftarSemester(p).map((s) => ({ s })), ...p.kalender.filter((g) => !g.agenda).map((g) => ({ g, s: semesterKegiatan(p, g) }))];
  for (const { g, s } of periode) {
    const pd = denganAturan(p, g, s);
    const tetap = ruangKelasEfektif(s, g, p).peta;
    for (const b of pd.beban) {
      const ver = b.versiId;
      if (g ? ver !== g.versiId : p.kalender.some((k) => k.versiId === ver) || semesterDariVersi(p, ver ?? versiReguler(p)?.id)?.id !== s?.id) continue;
      hasil[`${g?.id ?? s?.id}|${b.id}`] = { larang: [...ruangDilarang(pd, b)].sort(), prio: g?.abaikanPrioritas ? [] : [...b.ruangPrioritas], tetap: tetap[b.rombelId] ?? '' };
    }
  }
  return hasil;
}

describe('pindah ke akses ruang', () => {
  it('data nyata: larangan, prioritas, dan ruang tetap efektif tidak berubah', () => {
    const sebelum = potret(asli);
    const q = structuredClone(asli);
    const lap = migrasiKeAkses(q);
    expect(lap.daftarPutih).toBeGreaterThan(0);
    const sesudah = potret(q);
    let beda = 0;
    const dilonggarkan = new Set<string>();
    const contoh: string[] = [];
    for (const [k, v] of Object.entries(sebelum)) {
      const w = sesudah[k];
      // ruang nonbelajar tidak lagi dipilih sehingga dikecualikan dari perbandingan prioritas
      const nonb = new Set(asli.master.ruang.filter((r) => r.jenis === 'nonbelajar').map((r) => r.id));
      const prioLama = v.prio.filter((u) => !nonb.has(u));
      const tanpaNonb = (x: string[]) => x.filter((u) => !nonb.has(u));
      const a = tanpaNonb(w?.larang ?? []);
      const b = tanpaNonb(v.larang);
      // Satu-satunya selisih yang dibenarkan: izin "boleh" yang dulu terkunci daftar putih kelas kini berlaku (ruang dilonggarkan, bukan diperketat)
      const longgar = a.every((u) => b.includes(u)) && a.length < b.length;
      const sama = !!w && (JSON.stringify(a) === JSON.stringify(b) || longgar) && JSON.stringify(w.prio) === JSON.stringify(prioLama) && w.tetap === v.tetap;
      if (longgar) dilonggarkan.add(`${k.split('|')[0]}:${b.filter((u) => !a.includes(u)).join(',')}`);
      if (!sama) { beda++; if (contoh.length < 5) contoh.push(`${k} ${JSON.stringify(v)} -> ${JSON.stringify(w)}`); }
    }
    console.log('LAPORAN', JSON.stringify(lap, null, 1), 'beda', beda, contoh, 'dilonggarkan', [...dilonggarkan]);
    expect(q.akses?.length).toBeGreaterThan(0);
    expect(beda).toBe(0);
  });
  it('idempoten: dijalankan dua kali tidak menambah aturan', () => {
    const q = structuredClone(asli);
    migrasiKeAkses(q);
    const n = q.akses?.length ?? 0;
    const lap2 = migrasiKeAkses(q);
    expect(lap2.daftarPutih + lap2.aturanTerlarang + lap2.jurusanRuang + lap2.ruangTetap + lap2.prioritasBeban).toBe(0);
    expect(q.akses?.length).toBe(n);
  });
  it('aturan guru-ruang, daftar putih mapel, dan ruang terlarang beban ikut dipindah dengan hasil sama', () => {
    const q = structuredClone(asli);
    // tanpa Akses lama supaya tidak ada izin yang dulu membatalkan larangan lama (sekarang larangan itu lebih kuat)
    delete q.akses;
    for (const s of q.semesters ?? []) delete s.akses;
    for (const g of q.kalender) delete g.akses;
    const ruangBelajar = q.master.ruang.filter((r) => r.jenis !== 'nonbelajar').map((r) => r.id);
    const b0 = q.beban.find((b) => !b.nonTatapMuka && !q.kalender.some((g) => g.versiId === b.versiId)) as Proyek['beban'][number];
    const b1 = q.beban.find((b) => !b.nonTatapMuka && b.versiId && q.kalender.some((g) => g.versiId === b.versiId)) as Proyek['beban'][number];
    const m = q.master.mapel.find((x) => x.id !== b0.mapelId && q.beban.some((b) => b.mapelId === x.id)) as Proyek['master']['mapel'][number];
    q.aturan.push({ id: 'uji-gr', jenis: 'guruRuang', guruId: b0.guruId, ruangIds: ruangBelajar.slice(0, 5) });
    m.ruangIds = ruangBelajar.slice(2, 9);
    b0.ruangTerlarang = [ruangBelajar[10] as string];
    b1.ruangTerlarang = [ruangBelajar[11] as string, ruangBelajar[12] as string];
    const sebelum = potret(q);
    const lap = migrasiKeAkses(q);
    expect(lap.guruRuang).toBe(1);
    expect(lap.mapelPutih).toBe(1);
    expect(lap.bebanLarang).toBe(2);
    expect(q.aturan.some((a) => a.jenis === 'guruRuang')).toBe(false);
    expect(q.master.mapel.some((x) => x.ruangIds?.length)).toBe(false);
    expect(q.beban.some((b) => b.ruangTerlarang.length)).toBe(false);
    const sesudah = potret(q);
    const nonb = new Set(q.master.ruang.filter((r) => r.jenis === 'nonbelajar').map((r) => r.id));
    const tanpa = (x: string[]) => x.filter((u) => !nonb.has(u));
    let diperketat = 0;
    const contoh: string[] = [];
    for (const [k, v] of Object.entries(sebelum)) {
      const a = tanpa(sesudah[k]?.larang ?? []);
      const b = tanpa(v.larang);
      const longgar = a.every((u) => b.includes(u)) && a.length < b.length; // izin jurusan "boleh" yang dulu tertahan daftar putih kelas
      if (JSON.stringify(a) !== JSON.stringify(b) && !longgar) { diperketat++; if (contoh.length < 5) contoh.push(`${k}: ${b.length} -> ${a.length}`); }
    }
    expect(contoh).toEqual([]);
    expect(diperketat).toBe(0);
    // uji ini benar-benar peka: larangan dari ketiga sumber tampak sesudah dipindah
    const k0 = Object.keys(sesudah).find((k) => k.endsWith(`|${b0.id}`)) as string;
    const k1 = Object.keys(sesudah).find((k) => k.endsWith(`|${b1.id}`)) as string;
    expect(sesudah[k0]?.larang).toEqual(expect.arrayContaining([ruangBelajar[10], ruangBelajar[20]]));
    expect(sesudah[k1]?.larang).toEqual(expect.arrayContaining([ruangBelajar[11], ruangBelajar[12]]));
    const bm = Object.entries(sesudah).find(([k]) => q.beban.find((b) => b.id === k.split('|')[1])?.mapelId === m.id);
    expect(bm?.[1].larang).toEqual(expect.arrayContaining([ruangBelajar[0], ruangBelajar[1]]));
  });
  void aturanEfektif; void kompilasiAkses;
});
