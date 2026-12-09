import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { tambahHari } from '../src/ui/util';

describe('hari libur di grid admin', () => {
  it('jadwal reguler tetap tampil di hari libur; KBM hari itu tetap 0 dan tidak jadi masalah', () => {
    const p = proyekSekolah();
    // cari pekan yang punya slot di hari Selasa dan tanpa libur
    const awal = hitungTurunan(p, '2026-08-04');
    expect(awal.hari[1]!.info.alasan).toBe('normal');
    const selasa = awal.hari[1]!.tgl;
    const slotSelasa = awal.slots.filter((s) => s.hari === 1).length;
    expect(slotSelasa).toBeGreaterThan(0);
    const skemaSelasa = awal.skemaPerHari[1];

    p.kalender.push({ id: 'libur-uji', nama: 'Libur uji', jenis: 'libur', mulai: selasa, selesai: selasa, rombelTidakAktif: [], agenda: true, untuk: 'semua' });
    const t = hitungTurunan(p, selasa);
    expect(t.hari[1]!.info.alasan).toBe('libur');
    expect(t.skemaPerHari[1]).toBeNull(); // KBM nyata: tidak ada
    expect(t.skemaGrid[1]).toBe(skemaSelasa); // grid admin: skema hari itu seandainya tidak libur
    expect(t.slots.filter((s) => s.hari === 1).length).toBe(slotSelasa);
    expect(t.masalah.filter((m) => m.jenis === 'di-luar-kapasitas')).toHaveLength(0);
    // pekan berikutnya tidak terpengaruh
    expect(hitungTurunan(p, tambahHari(selasa, 7)).skemaGrid[1]).toBe(skemaSelasa);
  });
});
