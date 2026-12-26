import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit, bangunTerbit } from '../src/terbit/format';
import { guruWaliRombel, peranWali, waliKelasGanda } from '../src/model/wali';
import { blokWaliGuru, blokWaliKelas, blokWaliSemua } from '../src/publik/wali';
import type { Proyek } from '../src/model/tipe';

const t = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!t.ok) throw new Error(t.galat);
const dasar = structuredClone(t.terbit.proyek) as Proyek;
// Data terbit adalah data sekolah yang terus berubah: kosongkan isian wali agar tes mulai dari keadaan yang pasti.
for (const r of dasar.master.rombel) {
  delete r.waliKelasId;
  delete r.guruWaliIds;
}

function dengan(): Proyek {
  const p = structuredClone(dasar) as Proyek;
  const [g1, g2, g3] = p.master.guru;
  const [r1, r2] = p.master.rombel;
  if (!g1 || !g2 || !g3 || !r1 || !r2) throw new Error('data kurang');
  r1.waliKelasId = g1.id;
  r1.guruWaliIds = [g2.id, g1.id]; // guru wali boleh wali kelas sendiri
  r2.waliKelasId = g2.id; // guru wali r1 sekaligus wali kelas r2
  return p;
}

describe('wali kelas & guru wali', () => {
  it('peran guru: wali kelas dan guru wali berbeda rombel, tanpa peringatan ganda', () => {
    const p = dengan();
    const [g1, g2] = p.master.guru;
    const [r1, r2] = p.master.rombel;
    expect(peranWali(p, g2!.id).waliDi.map((r) => r.id)).toEqual([r2!.id]);
    expect(peranWali(p, g2!.id).guruWaliDi.map((r) => r.id)).toEqual([r1!.id]);
    expect(peranWali(p, g1!.id).guruWaliDi.map((r) => r.id)).toEqual([r1!.id]);
    expect(guruWaliRombel(p, r1!)).toHaveLength(2);
    expect(waliKelasGanda(p).size).toBe(0);
    p.master.rombel[2]!.waliKelasId = g1!.id;
    expect(waliKelasGanda(p).get(g1!.id)).toHaveLength(2);
  });

  it('halaman publik menampilkan blok Semua, Kelas, Guru; kosong bila tidak ada isian', () => {
    const p = dengan();
    const [g2] = [p.master.guru[1]!];
    const [r1] = p.master.rombel;
    expect(blokWaliSemua(p, false)).toContain('aria-expanded="false"');
    expect(blokWaliSemua(p, false)).not.toContain(g2.nama);
    expect(blokWaliSemua(p, true)).toContain(g2.nama);
    expect(blokWaliKelas(p, r1!.id)).toContain('Guru wali');
    expect(blokWaliKelas(p, r1!.id)).toContain('juga wali kelas');
    expect(blokWaliKelas(p, r1!.id)).toContain(`>${p.master.rombel[1]!.kode}</span>`);
    expect(blokWaliGuru(p, g2.id)).toContain('Guru wali');
    expect(blokWaliSemua(dasar, true)).toBe('');
    expect(blokWaliKelas(dasar, r1!.id)).toBe('');
  });

  it('ikut terbit dan lolos pemeriksaan privasi', () => {
    const p = dengan();
    const hasil = bangunTerbit(p, new Date('2026-12-17T00:00:00Z'));
    const r1 = hasil.proyek.master.rombel[0]!;
    expect(r1.waliKelasId).toBe(p.master.rombel[0]!.waliKelasId);
    expect(r1.guruWaliIds).toHaveLength(2);
    expect(hasil.proyek.master.rombel[3]?.waliKelasId).toBeUndefined();
  });
});
