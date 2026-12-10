import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderAmpuan, klikAmpuan } from '../src/ui/ampuan';
import { bebanInduk } from '../src/model/simpul';
import type { Konteks } from '../src/ui/konteks';
import type { Proyek } from '../src/model/tipe';

const p = JSON.parse(readFileSync('test/fixtures/proyek-admin-10des.json', 'utf8')).proyek as Proyek;
const sem = p.semesters!.find((s) => s.nama.startsWith('Genap'))!;
const k = { p, gambar: () => undefined } as unknown as Konteks;
const beban = bebanInduk(p, sem);
const tidak = new Set(sem.rombelTidakAktif);
const tombol = (aksi: string, v: string) => ({ dataset: { aksi, v } }) as unknown as HTMLElement;

describe('kartu Pengampu', () => {
  it('per mapel: tiap guru dan kelasnya; kelas tidak aktif tidak tampil; JP dijumlah', () => {
    const h = renderAmpuan(k, beban, tidak);
    expect(h).toContain('Per mapel');
    const mtk = p.master.mapel.find((m) => m.kode === 'MTK')!;
    const jpMtk = beban.filter((b) => b.mapelId === mtk.id && !tidak.has(b.rombelId) && !b.nonTatapMuka).reduce((a, b) => a + b.jp, 0);
    expect(jpMtk).toBeGreaterThan(0);
    const tidakAktifKode = p.master.rombel.find((r) => tidak.has(r.id))!.kode;
    expect(h).not.toContain(`>${tidakAktifKode}<`);
  });
  it('per guru dan saringan angkatan', () => {
    klikAmpuan(k, tombol('ampMode', 'guru'));
    const guru = renderAmpuan(k, beban, tidak);
    expect(guru).toContain('Per guru');
    expect(guru).toMatch(/guru · sesuai beban/);
    klikAmpuan(k, tombol('ampTingkat', 'X'));
    const x = renderAmpuan(k, beban, tidak);
    expect(x).not.toMatch(/XI TE 1/);
    klikAmpuan(k, tombol('ampTingkat', ''));
    klikAmpuan(k, tombol('ampMode', 'mapel'));
  });
});
