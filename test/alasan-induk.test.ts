import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { jadwalHariP } from '../src/publik/tampil';
import { alasanPerRombel, gabungAlasanKelas, uraiAlasanKelas } from '../src/ai/alasanAi';

const p = proyekSekolah('tahun');
const sem = p.semesters!.find((s) => s.rombelTidakAktif.length)!;
const [a, b] = sem.rombelTidakAktif as [string, string];
// hari sekolah pertama semester itu yang tidak tertimpa kegiatan
const hari = (() => {
  const d = new Date(`${sem.mulai}T00:00:00Z`);
  for (let i = 0; i < 120; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const t = d.toISOString().slice(0, 10);
    const h = jadwalHariP(p, t, 'rombel', a);
    if (h.status === 'tidakAktif' && !h.kegiatan) return t;
  }
  throw new Error('tidak ada hari uji');
})();

describe('alasan per kelas di periode induk', () => {
  it('menimpa alasan tingkat hanya untuk kelas itu', () => {
    const q = structuredClone(p);
    const s = q.semesters!.find((x) => x.id === sem.id)!;
    const t = q.master.rombel.find((r) => r.id === a)!.tingkat;
    s.keteranganTingkat = { [t]: { kode: 'PKL', nama: 'Praktik Kerja Lapangan' } };
    s.alasanKelas = { [a]: { kode: 'PJJ', nama: 'Pembelajaran Jarak Jauh' } };
    expect(jadwalHariP(q, hari, 'rombel', a).alasan?.kode).toBe('PJJ');
    if (q.master.rombel.find((r) => r.id === b)!.tingkat === t) expect(jadwalHariP(q, hari, 'rombel', b).alasan?.kode).toBe('PKL');
  });

  it('isian Asisten: diurai, dicocokkan dengan kode kelas, null menghapus', () => {
    const galat: string[] = [];
    const kode = p.master.rombel.find((r) => r.id === a)!.kode;
    const isi = uraiAlasanKelas({ [kode]: { kode: 'PJJ', nama: 'Jarak Jauh' } }, 'i', galat)!;
    expect(gabungAlasanKelas({}, alasanPerRombel(p, isi, sem.rombelTidakAktif, 'i', galat))).toEqual({ [a]: { kode: 'PJJ', nama: 'Jarak Jauh' } });
    expect(gabungAlasanKelas({ [a]: { kode: 'PJJ', nama: 'x' } }, [[a, null]])).toEqual({});
    expect(galat).toEqual([]);
    alasanPerRombel(p, { 'Z 9': null }, sem.rombelTidakAktif, 'i', galat);
    expect(uraiAlasanKelas({ [kode]: { kode: 'PANJANGSEKALI', nama: 'x' } }, 'i', galat)).toBeUndefined();
    expect(galat).toHaveLength(2);
  });
});
