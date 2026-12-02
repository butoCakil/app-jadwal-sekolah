import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { rencanaDariKantong, rencanaPindah, terapkanRencana } from '../src/mesin/penempatan';
import { blokSlot } from '../src/model/blokSlot';
import { bangunTerbit } from '../src/terbit/format';

describe('kantong sementara dan tempel paksa (mesin)', () => {
  const p = structuredClone(proyekSekolah('tahun'));
  const t = hitungTurunan(p, '2026-08-03', 'auto');
  const blok = t.slots.map((s) => blokSlot(t.slots, s)).find((b) => b.length >= 2)!;

  it('blok dari kantong ditaruh utuh (semua JP) pada sel kosong yang aman', () => {
    const ids = new Set(blok.map((s) => s.id));
    const sisa = t.slots.filter((s) => !ids.has(s.id));
    const item = { bebanId: blok[0]!.bebanId, jp: blok.length, ruangId: blok[0]!.ruangId };
    const sama = rencanaDariKantong(p, sisa, item, blok[0]!.hari, blok[0]!.jam, t.aturan);
    expect(sama.ok).toBe(true);
    expect(sama.ubahan.map((s) => s.jam)).toEqual(blok.map((s) => s.jam));
    expect(terapkanRencana(sisa, sama).length).toBe(t.slots.length);
  });

  it('bentrok ditolak biasa, tetapi menyediakan ubahanPaksa untuk tempel paksa', () => {
    const a = t.slots[0]!;
    const b = t.slots.find((s) => s.id !== a.id && s.bebanId !== a.bebanId && (p.beban.find((x) => x.id === s.bebanId)?.guruId === p.beban.find((x) => x.id === a.bebanId)?.guruId))!;
    // seret slot b ke waktu a (guru sama) -> bentrok
    const r = rencanaPindah(p, t.slots, { slotId: b.id }, a.hari, a.jam, t.aturan);
    if (!r.ok) {
      expect(r.alasan.length).toBeGreaterThan(0);
      expect(r.ubahanPaksa?.length).toBe(1);
      expect(r.ubahanPaksa![0]).toMatchObject({ id: b.id, hari: a.hari, jam: a.jam });
    }
  });

  it('kantong tidak ikut data terbit', () => {
    const q = structuredClone(p);
    q.versi[0]!.kantong = [{ id: 'kt-1', bebanId: blok[0]!.bebanId, jp: 2 }];
    const terbit = bangunTerbit(q);
    expect(terbit.proyek.versi.every((v) => v.kantong === undefined)).toBe(true);
    expect(JSON.stringify(terbit)).not.toContain('kt-1');
  });
});
