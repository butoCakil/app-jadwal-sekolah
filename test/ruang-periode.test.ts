import { describe, expect, it } from 'vitest';
import { proyekContoh } from '../src/model/contoh';
import { aturanEfektif, aturanPekan, kunciEfektif, ruangTerkunciPada } from '../src/model/aturanKegiatan';
import { hapusJendela, kembalikanRuang, kunciBerlaku, menimpaInduk, pecahKunci, setJurusanRuang, setPakai, tambahJendela, ubahHariJendela, ubahJendela } from '../src/model/ruangPeriode';
import { ruangDilarang } from '../src/mesin/validator';
import { bangunTerbit } from '../src/terbit/format';
import type { Kegiatan, Semester } from '../src/model/tipe';

const sem = (): Semester => ({ id: 's1', nama: 'Gasal', mulai: '2026-07-13', selesai: '2026-12-19', rombelTidakAktif: [] });
const keg = (): Kegiatan => ({ id: 'g1', nama: 'Pemadatan', jenis: 'ujian', mulai: '2026-10-26', selesai: '2026-10-30', rombelTidakAktif: [] });

describe('pengaturan ruang per periode', () => {
  it('induk: hapus centang = tidak dipakai; centang lagi = dipakai', () => {
    const s = sem();
    setPakai(s, undefined, 'R1', false);
    expect(kunciBerlaku(s, undefined, 'R1').entri).toHaveLength(1);
    setPakai(s, undefined, 'R1', true);
    expect(s.ruangKunci).toBeUndefined();
  });

  it('kegiatan mewarisi induk; membuka ruang khusus kegiatan tidak mengubah induk', () => {
    const s = sem();
    const g = keg();
    setPakai(s, undefined, 'R1', false);
    expect(kunciBerlaku(s, g, 'R1').warisan).toBe(true);
    expect(kunciEfektif(s, g).flatMap((k) => k.ruangIds)).toEqual(['R1']);
    setPakai(s, g, 'R1', true);
    expect(g.ruangBuka).toEqual(['R1']);
    expect(menimpaInduk(g, 'R1')).toBe(true);
    expect(kunciEfektif(s, g)).toHaveLength(0);
    expect(s.ruangKunci).toHaveLength(1);
    kembalikanRuang(g, 'R1');
    expect(g.ruangBuka).toBeUndefined();
    expect(kunciEfektif(s, g).flatMap((k) => k.ruangIds)).toEqual(['R1']);
  });

  it('kegiatan boleh mengunci ruang yang induk pakai, dengan beberapa jendela hari dan jam', () => {
    const s = sem();
    const g = keg();
    setPakai(s, g, 'R2', false);
    tambahJendela(s, g, 'R2');
    const [a, b] = (g.ruangKunci ?? []).filter((k) => k.ruangIds.includes('R2'));
    expect(g.ruangKunci).toHaveLength(2);
    ubahJendela(g, (a as { id: string }).id, 'mulai', '07:00');
    ubahJendela(g, (a as { id: string }).id, 'selesai', '10:00');
    expect(ubahHariJendela(g, (a as { id: string }).id, 4, 5)).toBe(true);
    expect(ubahHariJendela(g, (b as { id: string }).id, 0, 5)).toBe(true);
    expect(g.ruangKunci?.find((k) => k.id === (a as { id: string }).id)?.hari).toEqual([0, 1, 2, 3]);
    hapusJendela(s, g, (a as { id: string }).id);
    hapusJendela(s, g, (b as { id: string }).id);
    expect(g.ruangKunci).toBeUndefined();
  });

  it('entri multi-ruang lama (mis. dari AI) dipecah per ruang tanpa mengubah artinya', () => {
    const g = keg();
    g.ruangKunci = [{ id: 'k', ruangIds: ['A', 'B'], hari: [0], mulai: '07:00', selesai: '09:00' }];
    const pecah = pecahKunci(g.ruangKunci);
    expect(pecah.map((k) => k.ruangIds)).toEqual([['A'], ['B']]);
    expect(pecah.every((k) => k.hari?.[0] === 0 && k.mulai === '07:00')).toBe(true);
  });

  it('aturanPekan: hari induk memakai kunci semester, hari kegiatan memakai pewarisan', () => {
    const p = proyekContoh();
    const s = sem();
    const g = keg();
    setPakai(s, undefined, 'R1', false); // semua hari, sepanjang hari
    setPakai(s, undefined, 'R2', false);
    setPakai(s, g, 'R2', true); // dibuka khusus kegiatan
    const skemaId = p.skema[0]?.id ?? null;
    const a = aturanPekan(p, [undefined, g, g, undefined, undefined], ['d0', 'd1', 'd2', 'd3', 'd4'], Array(5).fill(skemaId), Array(5).fill(s));
    expect(ruangTerkunciPada(a, 0).has('R1')).toBe(true);
    expect(ruangTerkunciPada(a, 0).has('R2')).toBe(true);
    expect(ruangTerkunciPada(a, 1).has('R1')).toBe(true);
    expect(ruangTerkunciPada(a, 1).has('R2')).toBe(false);
    expect(ruangTerkunciPada(a, 3).has('R2')).toBe(true);
  });
});

describe('aturan jurusan × ruang per periode', () => {
  const pasang = () => {
    const p = proyekContoh();
    const r = p.master.rombel[0];
    const ruang = p.master.ruang.slice(0, 3).map((x) => x.id);
    p.aturan = [{ id: 'aj', jenis: 'ruangTerlarang', jurusan: r?.jurusan, ruangIds: [ruang[0] as string, ruang[1] as string] }];
    const beban = p.beban.find((b) => b.rombelId === r?.id);
    return { p, ruang, beban: beban as NonNullable<typeof beban> };
  };

  it('Master melarang, periode memperbolehkan hanya di periode itu', () => {
    const { p, ruang, beban } = pasang();
    const s = sem();
    const g = keg();
    expect(ruangDilarang(p, beban).has(ruang[0] as string)).toBe(true);
    setJurusanRuang(g, p.master.rombel[0]?.jurusan as string, ruang[0] as string, 'boleh');
    const efektif = { ...p, aturan: aturanEfektif(p, g, s) };
    expect(ruangDilarang(efektif, beban).has(ruang[0] as string)).toBe(false);
    expect(ruangDilarang(efektif, beban).has(ruang[1] as string)).toBe(true);
    expect(ruangDilarang(p, beban).has(ruang[0] as string)).toBe(true); // Master tidak berubah
  });

  it('semester menyesuaikan, kegiatan menimpa semester; ruang baru bisa dilarang', () => {
    const { p, ruang, beban } = pasang();
    const j = p.master.rombel[0]?.jurusan as string;
    const s = sem();
    const g = keg();
    setJurusanRuang(s, j, ruang[0] as string, 'boleh');
    setJurusanRuang(s, j, ruang[2] as string, 'tidak');
    expect(ruangDilarang({ ...p, aturan: aturanEfektif(p, undefined, s) }, beban).has(ruang[0] as string)).toBe(false);
    expect(ruangDilarang({ ...p, aturan: aturanEfektif(p, undefined, s) }, beban).has(ruang[2] as string)).toBe(true);
    setJurusanRuang(g, j, ruang[0] as string, 'tidak');
    expect(ruangDilarang({ ...p, aturan: aturanEfektif(p, g, s) }, beban).has(ruang[0] as string)).toBe(true);
    setJurusanRuang(g, j, ruang[0] as string, '');
    expect(g.jurusanRuang).toBeUndefined();
    expect(ruangDilarang({ ...p, aturan: aturanEfektif(p, g, s) }, beban).has(ruang[0] as string)).toBe(false);
  });

  it('tanpa penyesuaian, aturan efektif adalah objek aturan global yang sama', () => {
    const { p } = pasang();
    expect(aturanEfektif(p, keg(), sem())).toBe(p.aturan);
  });
});

describe('data admin tidak ikut terbit', () => {
  it('ruangKunci semester, ruangBuka, jurusanRuang, pakaiPengawas dibuang', () => {
    const p = proyekContoh();
    const s = sem();
    const g = keg();
    setPakai(s, undefined, 'R1', false);
    setPakai(s, g, 'R1', true);
    setJurusanRuang(s, 'TE', 'R1', 'boleh');
    setJurusanRuang(g, 'TE', 'R1', 'tidak');
    g.pakaiPengawas = true;
    p.semesters = [s];
    p.kalender = [g];
    const teks = JSON.stringify(bangunTerbit(p));
    for (const kunci of ['ruangKunci', 'ruangBuka', 'jurusanRuang', 'pakaiPengawas']) expect(teks).not.toContain(kunci);
  });
});
