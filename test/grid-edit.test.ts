import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { parkirKeKantong, pemilihRuangSlot } from '../src/ui/grid';
import { blokSlot } from '../src/model/blokSlot';
import type { Konteks } from '../src/ui/konteks';
import type { KantongItem, Slot } from '../src/model/tipe';

function konteks() {
  const p = proyekSekolah();
  const turunan = hitungTurunan(p, '2026-08-04');
  const catatan: { kantong: KantongItem[]; slots: Slot[] } = { kantong: [], slots: turunan.slots };
  const k = {
    p, turunan,
    ui: { mode: 'rombel', tata: 'semua', fokus: turunan.fokus },
    lapor: () => undefined, gambar: () => undefined,
    ubahKantong: (fn: (i: KantongItem[]) => KantongItem[], fnSlots?: (s: Slot[]) => Slot[]) => {
      catatan.kantong = fn(catatan.kantong);
      if (fnSlots) catatan.slots = fnSlots(catatan.slots);
      return true;
    },
  } as unknown as Konteks;
  return { k, catatan };
}

describe('edit kartu di grid', () => {
  const blokPanjang = (k: Konteks) => k.turunan.slots.map((s) => blokSlot(k.turunan.slots, s)).find((b) => b.length >= 3)!;

  it('pecah kartu: jam ini saja / jam ini sampai akhir ke kantong', () => {
    const { k, catatan } = konteks();
    const blok = blokPanjang(k).sort((a, b) => a.jam - b.jam);
    const tengah = blok[1]!;
    parkirKeKantong(k, tengah.id, 'satu');
    expect(catatan.kantong[0]?.jp).toBe(1);
    expect(catatan.slots.length).toBe(k.turunan.slots.length - 1);
    const b = konteks();
    parkirKeKantong(b.k, tengah.id, 'sisa');
    expect(b.catatan.kantong[0]?.jp).toBe(blok.length - 1);
    const c = konteks();
    parkirKeKantong(c.k, tengah.id);
    expect(c.catatan.kantong[0]?.jp).toBe(blok.length);
  });

  it('pemilih ruang: kartu per ruang, menandai ruang terisi beserta kelas dan mapel pemakainya', () => {
    const { k } = konteks();
    const s = k.turunan.slots.find((x) => x.ruangId)!;
    const lain = k.turunan.slots.find((x) => x.hari === s.hari && x.jam === s.jam && x.ruangId && x.ruangId !== s.ruangId)!;
    const h = pemilihRuangSlot(k, s);
    expect(h).toContain(`data-ruang="${s.ruangId}"`);
    expect(h).toContain('dipakai sekarang');
    const ruangLain = k.p.master.ruang.find((r) => r.id === lain.ruangId)!;
    const kartuLain = h.slice(h.indexOf(`data-ruang="${ruangLain.id}"`), h.indexOf('</button>', h.indexOf(`data-ruang="${ruangLain.id}"`)));
    if (!ruangLain.bersama) expect(kartuLain).toMatch(/text-(red|amber)/);
    expect(h).toContain('kosong');
  });
});
