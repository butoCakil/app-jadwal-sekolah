import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaBerkasAdmin } from '../../src/sinkron/format';
import { rencanakan, uraiInstruksi } from '../../src/ai/instruksi';
import { ringkasData } from '../../src/ai/prompt';

describe('wali kelas dengan data dan riwayat nyata', () => {
  it('tabel dari chat Benny menjadi satu instruksi yang lolos', () => {
    const b = bacaBerkasAdmin(readFileSync('data/admin/proyek.json', 'utf8'));
    if (!b.ok) throw new Error(b.galat);
    const p = b.berkas.proyek;
    const ai = JSON.parse(readFileSync('data/admin/ai.json', 'utf8'));
    const c = ai.percakapan.find((x: { id: string }) => x.id === 'pmxrpgpavb09');
    const teks: string = c.riwayat[0].teks;
    const pasangan: Record<string, string> = {};
    for (const m of teks.matchAll(/\|\s*\d+\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/g)) pasangan[m[2]!.trim()] = m[1]!.trim();
    console.log('baris', Object.keys(pasangan).length);
    const u = uraiInstruksi([{ op: 'waliKelas', pasangan }]);
    expect(u.galat).toEqual([]);
    const ktx = { semesterId: undefined as string | undefined };
    const h = rencanakan(p, ktx, u.instruksi);
    console.log(h.ok, h.galat.slice(0, 40), h.perubahan.length);
    const data = ringkasData(p, ktx, '2026-12-18');
    console.log('prompt memuat WALI:', data.includes('WALI KELAS'));
  });
});
