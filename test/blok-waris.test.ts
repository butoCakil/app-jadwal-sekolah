import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bebanUntukDiubah, jadwalPekan, rambatkanBeban, ubahBebanWaris } from '../src/model/simpul';
import { blokSlot } from '../src/model/blokSlot';
import type { Proyek, Slot } from '../src/model/tipe';

const s = (id: string, bebanId: string, hari: number, jam: number): Slot => ({ id, bebanId, hari, jam, ruangId: 'r1' });

describe('blokSlot', () => {
  const slots = [s('a', 'b1', 0, 1), s('b', 'b1', 0, 2), s('c', 'b1', 0, 3), s('d', 'b1', 0, 5), s('e', 'b2', 0, 4), s('f', 'b1', 1, 2)];
  it('mengumpulkan jam berurutan beban dan hari yang sama, dari jam mana pun', () => {
    for (const id of ['a', 'b', 'c']) expect(blokSlot(slots, slots.find((x) => x.id === id)!).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('jam terpisah celah, beban lain, atau hari lain tidak ikut', () => {
    expect(blokSlot(slots, slots[3]!).map((x) => x.id)).toEqual(['d']);
    expect(blokSlot(slots, slots[4]!).map((x) => x.id)).toEqual(['e']);
    expect(blokSlot(slots, slots[5]!).map((x) => x.id)).toEqual(['f']);
  });
  it('slot yang tidak ada dalam daftar dikembalikan sendiri', () => {
    expect(blokSlot([], s('z', 'b9', 0, 1)).map((x) => x.id)).toEqual(['z']);
  });
});

describe('pewarisan per bidang beban ke salinan kegiatan', () => {
  const siap = (): { p: Proyek; asli: string; salinan: string } => {
    const p = structuredClone(proyekSekolah('tahun'));
    const g = p.kalender.find((k) => k.id === 'k-asas')!;
    const rb = p.master.rombel.find((r) => r.kode === 'XI TE 3')!;
    const eng = p.master.mapel.find((m) => m.kode === 'ENG')!;
    const asli = p.beban.find((b) => b.rombelId === rb.id && b.mapelId === eng.id && b.versiId === 'v-gasal')!;
    const salinan = bebanUntukDiubah(p, g, asli.id);
    return { p, asli: asli.id, salinan };
  };
  const hari = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const guruKode = (p: Proyek, bebanId: string) => p.master.guru.find((g) => g.id === p.beban.find((b) => b.id === bebanId)!.guruId)!.kode;

  it('mengganti guru di beban induk ikut ke salinan ASAS yang belum diubah gurunya', () => {
    const { p, asli, salinan } = siap();
    const wiw = p.master.guru.find((g) => g.kode === 'WIW')!.id;
    // salinan dibuat (mis. karena ruang prioritas diubah), gurunya masih sama dengan induk
    p.beban.find((b) => b.id === salinan)!.ruangPrioritas = [p.master.ruang[0]!.id];
    ubahBebanWaris(p, asli, (b) => void (b.guruId = wiw));
    expect(guruKode(p, salinan)).toBe('WIW');
    // grid pekan ASAS menampilkan guru baru untuk slot ENG kelas itu
    const slot = jadwalPekan(p, hari, 'k-asas').slots.filter((x) => x.bebanId === salinan);
    expect(slot.length).toBeGreaterThan(0);
    // bidang yang sengaja diubah di kegiatan tidak ikut tertimpa
    expect(p.beban.find((b) => b.id === salinan)!.ruangPrioritas).toEqual([p.master.ruang[0]!.id]);
  });

  it('guru yang sengaja diganti khusus ASAS tidak tertimpa perubahan induk', () => {
    const { p, asli, salinan } = siap();
    const yum = p.master.guru.find((g) => g.kode === 'YUM')!.id;
    const wiw = p.master.guru.find((g) => g.kode === 'WIW')!.id;
    const lain = p.master.guru.find((g) => g.kode !== 'YUM' && g.kode !== 'WIW')!.id;
    p.beban.find((b) => b.id === salinan)!.guruId = lain;
    ubahBebanWaris(p, asli, (b) => void (b.guruId = wiw));
    expect(p.beban.find((b) => b.id === salinan)!.guruId).toBe(lain);
    expect(p.beban.find((b) => b.id === asli)!.guruId).toBe(wiw);
    expect(yum).not.toBe(wiw);
  });

  it('rambatkanBeban tidak mengubah apa pun bila tidak ada perubahan, dan salinan tidak merambat ke bawah', () => {
    const { p, asli, salinan } = siap();
    expect(rambatkanBeban(p, asli, structuredClone(p.beban.find((b) => b.id === asli)!))).toBe(0);
    expect(rambatkanBeban(p, salinan, { ...p.beban.find((b) => b.id === salinan)!, jp: 99 })).toBe(0);
  });

  it('JP dan bidang daftar ikut dirambatkan', () => {
    const { p, asli, salinan } = siap();
    ubahBebanWaris(p, asli, (b) => {
      b.jp = 3;
      b.timGuruIds = [p.master.guru[0]!.id];
    });
    const c = p.beban.find((b) => b.id === salinan)!;
    expect(c.jp).toBe(3);
    expect(c.timGuruIds).toEqual([p.master.guru[0]!.id]);
  });
});
