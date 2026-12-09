import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { pecahRata, statusPola } from '../src/ui/beban';

describe('pola pertemuan (pecah JP)', () => {
  it('pecah rata dan status pola', () => {
    expect(pecahRata(17, 5)).toEqual([5, 4, 4, 4]);
    expect(pecahRata(17, 6)).toEqual([6, 6, 5]);
    expect(pecahRata(10, 5)).toEqual([5, 5]);
    expect(statusPola({ jp: 17, pola: [5, 5, 7] })?.ok).toBe(true);
    expect(statusPola({ jp: 17, pola: [5, 5, 6] })?.ok).toBe(false);
    expect(statusPola({ jp: 4, pola: [2, 2], paralel: 'PA' })?.ok).toBe(false);
    expect(statusPola({ jp: 4 })).toBeNull();
  });

  it('penyusun menaruh tiap pertemuan pola sebagai blok di hari berbeda, juga saat Hari kejuruan utuh aktif', () => {
    const p = proyekSekolah();
    const t = hitungTurunan(p, '2026-08-04');
    const b = t.beban.filter((x) => !x.paralel && !x.nonTatapMuka && x.jp >= 6).sort((a, c) => c.jp - a.jp)[0]!;
    const pola = pecahRata(Math.min(b.jp, 15), 5);
    for (const bobot of [0, 50]) {
      const { pesan } = siapkanSusun(p, t, t.fokus, '2026-08-04', { mode: 'nol', detik: 3, lunak: false, berani: 0 });
      pesan.p.preferensiSusun = { ...(pesan.p.preferensiSusun ?? {}), hariKejuruan: bobot };
      const bb = pesan.p.beban.find((x) => x.id === b.id)!;
      bb.pola = pola;
      bb.jp = pola.reduce((x, y) => x + y, 0);
      const h = susun(pesan.p, { ...pesan, batasMs: 3000, sabarMs: undefined });
      const per = new Map<number, number>();
      for (const s of h.slots) if (s.bebanId === b.id) per.set(s.hari, (per.get(s.hari) ?? 0) + 1);
      expect([...per.values()].sort()).toEqual([...pola].sort());
    }
  }, 30000);
});

describe('polaTerpakai', () => {
  it('mengumpulkan pola sah dengan JP sama, paling sering dulu', async () => {
    const { polaTerpakai } = await import('../src/ui/beban');
    const p = {
      master: { mapel: [{ id: 'm1', kode: 'TAV' }, { id: 'm2', kode: 'DAT' }] },
      beban: [
        { id: 'a', mapelId: 'm1', jp: 17, pola: [10, 7] },
        { id: 'b', mapelId: 'm2', jp: 17, pola: [10, 7] },
        { id: 'c', mapelId: 'm2', jp: 17, pola: [5, 5, 7] },
        { id: 'd', mapelId: 'm2', jp: 17, pola: [5, 5] },
        { id: 'e', mapelId: 'm2', jp: 10, pola: [5, 5] },
        { id: 'x', mapelId: 'm1', jp: 17 },
      ],
    } as never;
    const h = polaTerpakai(p, { id: 'x', jp: 17 });
    expect(h.map((v) => v.pola.join('+'))).toEqual(['10+7', '5+5+7']);
    expect(h[0]).toMatchObject({ jumlah: 2, mapel: ['DAT', 'TAV'] });
  });
});
