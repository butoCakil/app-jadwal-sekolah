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
  void aturanEfektif; void kompilasiAkses;
});
