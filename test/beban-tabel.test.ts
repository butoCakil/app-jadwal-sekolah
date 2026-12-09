import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hitungTurunan } from '../src/ui/turunan';
import { klikBeban, renderBeban } from '../src/ui/beban';
import { daftarSemester } from '../src/model/simpul';
import type { Konteks } from '../src/ui/konteks';
import type { Proyek } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;

function konteks(p: Proyek, fokus: string, tanggal: string, rombel: string): Konteks & { pesan: string[] } {
  let t = hitungTurunan(p, tanggal, fokus);
  const ui = { fokus, pemilih: null, bebanRombel: rombel } as unknown as Konteks['ui'];
  const pesan: string[] = [];
  return {
    get p() { return p; },
    get turunan() { return t; },
    ui,
    pesan,
    ubah(fn: (x: Proyek) => void) { fn(p); t = hitungTurunan(p, tanggal, fokus); },
    gambar() {},
    ke() {},
    lapor(x: string) { pesan.push(x); },
  } as unknown as Konteks & { pesan: string[] };
}
const el = (dataset: Record<string, string>) => ({ dataset, value: '' }) as unknown as HTMLElement;

describe('tab Beban: tabel padat', () => {
  const sem = daftarSemester(asli).find((s) => s.versiId === 'v-gasal');
  const siapkan = () => {
    const p = structuredClone(asli);
    const r = p.master.rombel[0]!;
    const k = konteks(p, `sem:${sem?.id}`, '2026-09-14', r.id);
    return { p, r, k };
  };

  it('baris tidak lagi memuat tombol hapus langsung; hapus lewat menu ⋯ dan dialog konfirmasi', () => {
    const { p, k } = siapkan();
    const b = k.turunan.beban.find((x) => x.rombelId === k.ui.bebanRombel)!;
    let html = renderBeban(k);
    expect(html).not.toContain('data-aksi="bebanHapus"');
    expect(html).toContain('data-aksi="bebanPopMenu"');
    klikBeban(k, el({ aksi: 'bebanPopMenu', id: b.id }));
    expect(renderBeban(k)).toContain('data-aksi="bebanHapusTanya"');
    klikBeban(k, el({ aksi: 'bebanHapusTanya', id: b.id }));
    html = renderBeban(k);
    expect(html).toContain('data-aksi="bebanHapus"');
    expect(p.beban.some((x) => x.id === b.id)).toBe(true);
    klikBeban(k, el({ aksi: 'bebanHapus', id: b.id }));
    expect(p.beban.some((x) => x.id === b.id)).toBe(false);
    expect(k.ui.bebanHapus).toBeUndefined();
  });

  it('detail tampil di panel samping menggantikan rekap guru', () => {
    const { k } = siapkan();
    const b = k.turunan.beban.find((x) => x.rombelId === k.ui.bebanRombel)!;
    expect(renderBeban(k)).toContain('Rekap JP per guru');
    klikBeban(k, el({ aksi: 'bebanDetail', id: b.id }));
    const html = renderBeban(k);
    expect(html).toContain('Detail beban');
    expect(html).not.toContain('Rekap JP per guru');
  });

  it('salin ke kelas lain melewati kelas yang sudah punya mapel itu dan ikut membawa pola', () => {
    const { p, r, k } = siapkan();
    const b = k.turunan.beban.find((x) => x.rombelId === r.id)!;
    b.pola = [b.jp];
    const punya = new Set(k.turunan.beban.filter((x) => x.mapelId === b.mapelId).map((x) => x.rombelId));
    const kosong = p.master.rombel.find((x) => !punya.has(x.id))!;
    const sudah = p.master.rombel.find((x) => x.id !== r.id && punya.has(x.id));
    klikBeban(k, el({ aksi: 'bebanSalinBuka', id: b.id }));
    k.ui.bebanSalin!.pilih = new Set([kosong.id, ...(sudah ? [sudah.id] : [])]);
    const n = p.beban.length;
    klikBeban(k, el({ aksi: 'bebanSalin' }));
    expect(p.beban.length).toBe(n + 1);
    const baru = p.beban[p.beban.length - 1]!;
    expect(baru).toMatchObject({ rombelId: kosong.id, mapelId: b.mapelId, guruId: b.guruId, jp: b.jp, pola: [b.jp] });
    expect(baru.versiId).toBe(b.versiId);
  });

  it('terapkan pola ke semua beban mapel + JP sama di periode ini', () => {
    const { k } = siapkan();
    const grup = new Map<string, string[]>();
    for (const x of k.turunan.beban) if (!x.paralel && x.jp >= 2) grup.set(`${x.mapelId}|${x.jp}`, [...(grup.get(`${x.mapelId}|${x.jp}`) ?? []), x.id]);
    const ids = [...grup.values()].find((v) => v.length >= 3)!;
    const b = k.turunan.beban.find((x) => x.id === ids[0])!;
    const pola = [b.jp - 1, 1];
    b.pola = pola;
    klikBeban(k, el({ aksi: 'bebanPopPola', id: b.id }));
    expect(renderBeban(k)).toContain('data-aksi="bebanPolaSemua"');
    klikBeban(k, el({ aksi: 'bebanPolaSemua', id: b.id }));
    for (const id of ids) expect(k.turunan.beban.find((x) => x.id === id)?.pola).toEqual(pola);
  });
});
