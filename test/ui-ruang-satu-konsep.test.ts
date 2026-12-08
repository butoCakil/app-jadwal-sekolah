import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { migrasiKeAkses } from '../src/model/migrasiAkses';
import { hitungTurunan } from '../src/ui/turunan';
import { ruangTab, klikRuang } from '../src/ui/ruangTab';
import { kartuAkses } from '../src/ui/aksesRuang';
import { bukaPemilih, klikPemilih } from '../src/ui/pemilih';
import { prioritasMapel } from '../src/model/akses';
import { daftarSemester, semesterKegiatan } from '../src/model/simpul';
import type { Konteks } from '../src/ui/konteks';
import type { Proyek } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;

/** Konteks tiruan secukupnya untuk menggambar dan mengklik kartu tab Ruang tanpa peramban. */
function konteks(p: Proyek, fokus: string, tanggal: string): Konteks {
  let t = hitungTurunan(p, tanggal, fokus);
  const ui = { fokus, pemilih: null, bebanTerbuka: new Set<string>() } as unknown as Konteks['ui'];
  const pesan: string[] = [];
  const k = {
    get p() { return p; },
    get turunan() { return t; },
    ui,
    ubah(fn: (x: Proyek) => void) { fn(p); t = hitungTurunan(p, tanggal, fokus); },
    gambar() {},
    lapor(x: string) { pesan.push(x); },
  } as unknown as Konteks;
  return k;
}
const el = (dataset: Record<string, string>) => ({ dataset, value: '' }) as unknown as HTMLElement;

describe('UI ruang: satu konsep (data admin nyata sesudah dipindah)', () => {
  const q = structuredClone(asli);
  migrasiKeAkses(q);
  const rem = q.kalender.find((g) => g.nama === 'Remidial') as Proyek['kalender'][number];

  it('tab Ruang tidak lagi menampilkan kartu ruang tetap dan jurusan × ruang; sakelar Utama pindah ke kartu Akses', () => {
    const sem = daftarSemester(q)[0];
    const k = konteks(q, `sem:${sem?.id}`, '2026-09-14');
    const html = ruangTab(k, undefined, sem);
    expect(html).toContain('data-aksi="petaSel"');
    expect(html).not.toContain('data-aksi="ruangKelas"');
    expect(html).not.toContain('Ruang menurut jurusan');
    const kr = konteks(q, rem.id, rem.mulai);
    const h2 = ruangTab(kr, rem, semesterKegiatan(q, rem));
    expect(h2).toContain('data-aksi="ruangKelasMutlak"');
    expect(kartuAkses(kr, undefined, undefined, true)).toContain('Tidak ada pengaturan lama yang tersisa');
  });

  it('tab Beban: memilih ruang prioritas menulis aturan mapel di periode itu, dan "Lepas" di tab Ruang melepasnya', () => {
    const p = structuredClone(q);
    const sem = daftarSemester(p).find((s) => s.versiId === 'v-gasal');
    const k = konteks(p, `sem:${sem?.id}`, '2026-09-14');
    const b = k.turunan.beban.find((x) => prioritasMapel(p, sem, undefined)[x.id]?.length) as Proyek['beban'][number];
    expect(b).toBeDefined();
    const d1 = p.master.ruang.find((r) => r.kode === 'D1')!.id;
    bukaPemilih(k, 'bebanPrio', b.id);
    expect([...(k.ui.pemilih?.pilih ?? [])]).toEqual(prioritasMapel(p, sem, undefined)[b.id]);
    k.ui.pemilih!.pilih = new Set([d1]);
    klikPemilih(k, el({ aksi: 'pmTerapkan' }));
    const s2 = daftarSemester(p).find((s) => s.id === sem?.id);
    expect(prioritasMapel(p, s2, undefined)[b.id]).toEqual([d1]);
    expect(p.beban.find((x) => x.id === b.id)?.ruangPrioritas).toEqual([]);
    klikRuang(k, el({ aksi: 'ruangLepasPrio', id: b.id }));
    expect(prioritasMapel(p, s2, undefined)[b.id] ?? []).toEqual([]);
  });
});
