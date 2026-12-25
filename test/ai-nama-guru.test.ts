import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beriNama, isiNama, tandaiNama } from '../src/ai/namaGuru';
import type { Proyek } from '../src/model/tipe';

const guru = (kode: string, nama: string) => ({ id: `g-${kode}`, kode, nama });
const p = {
  master: {
    guru: [guru('ARF', 'Arif Indra Nugroho, S.Pd'), guru('AFN', 'Arfan Sodik, S.Pd.I'), guru('ANG', 'Anang Hariyarta, S.T'), guru('BUD', 'Budiman, S.Pd.Kor'), guru('WLS', 'Wali kelas')],
    rombel: [{ id: 'r1', kode: 'X TE 1', tingkat: 'X', jurusan: 'TE', nomor: 1, waliKelasId: 'g-AFN' }],
    mapel: [],
    ruang: [],
  },
} as unknown as Proyek;

describe('nama guru dikerjakan di perangkat', () => {
  it('menandai nama yang diketik admin dengan kode yang benar', () => {
    const t = tandaiNama('| 1 | Arif Indra Nugroho, S.Pd | X TE 3 |\n| 2 | arfan sodik | X TE 1 |\nwali kelas Budiman, S.Pd.Kor', p);
    expect(t).toContain('Arif Indra Nugroho, S.Pd [kode ARF]');
    expect(t).toContain('arfan sodik [kode AFN]');
    expect(t).toContain('wali kelas Budiman, S.Pd.Kor [kode BUD]');
    expect(t).not.toContain('[kode WLS]');
    expect(tandaiNama(t, p)).toBe(t);
  });

  it('mengisi token dari Master Data', () => {
    expect(isiNama('Daftar:\n{{daftarGuru}}', p).teks).toContain('- ANG: Anang Hariyarta, S.T');
    expect(isiNama('Wali:\n{{daftarWaliKelas}}', p).teks).toContain('- X TE 1: Arfan Sodik, S.Pd.I (AFN)');
  });

  it('mengganti daftar karangan (kasus nyata 25 Des 2026)', () => {
    const r = isiNama('Berikut daftar:\n\n- PJH: Pujiharti, S.Pd.\n- ARF: Arif Rahman, S.Pd.\n- ANG: Angga Pratama, S.T.', p);
    expect(r.teks).not.toMatch(/Pujiharti|Angga|Rahman/);
    expect(r.teks).toContain('- ARF: Arif Indra Nugroho, S.Pd');
    expect(r.peringatan).toEqual([]);
  });

  it('membetulkan nama salah pada kode yang benar dan menandai nama asing', () => {
    expect(isiNama('ANG: Angga Pratama, S.T.', p).teks).toBe('ANG: Anang Hariyarta, S.T');
    expect(isiNama('Pengampunya Angga Pratama, S.T.', p).peringatan[0]).toContain('Angga Pratama');
    expect(isiNama('ANG: XI TE 2, 4 JP', p).teks).toBe('ANG: XI TE 2, 4 JP');
  });

  it('kartu usulan menampilkan nama di samping kode', () => {
    expect(beriNama('Wali kelas X TE 1: AFN → ARF', p)).toBe('Wali kelas X TE 1: AFN · Arfan Sodik, S.Pd.I → ARF · Arif Indra Nugroho, S.Pd');
  });

  it('data nyata: semua nama di tabel admin mendapat kode yang benar', () => {
    const nyata = JSON.parse(readFileSync('data/admin/proyek.json', 'utf8')).proyek as Proyek;
    for (const g of nyata.master.guru.filter((x) => x.kode !== 'WLS')) expect(tandaiNama(`| 1 | ${g.nama} | X TE 1 |`, nyata)).toBe(`| 1 | ${g.nama} [kode ${g.kode}] | X TE 1 |`);
  });
});
