import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { rencanakan, terapkanInstruksi, uraiInstruksi, type Instruksi } from '../src/ai/instruksi';
import { daftarSemester } from '../src/model/simpul';
import { keadaanMapel, petaGuruLapis } from '../src/model/matriksAkses';
import { petaLapis } from '../src/model/petaAkses';
import { migrasiKeAkses } from '../src/model/migrasiAkses';
import type { Proyek } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;
const baru = (): Proyek => {
  const q = structuredClone(asli);
  migrasiKeAkses(q);
  return q;
};
const ktx = (p: Proyek) => ({ semesterId: daftarSemester(p)[0]!.id });
const kode = (p: Proyek) => ({
  guru: p.master.guru[0]!, ruang: p.master.ruang.filter((r) => r.jenis !== 'lapangan').slice(0, 3), kelas: p.master.rombel[0]!, mapel: p.master.mapel[0]!,
});

function jalankan(p: Proyek, ins: unknown[]) {
  const u = uraiInstruksi(ins);
  expect(u.galat).toEqual([]);
  const r = terapkanInstruksi(p, ktx(p), u.instruksi as Instruksi[]);
  expect(r.galat).toEqual([]);
  return r;
}

describe('AI × matriks ruang', () => {
  it('aksesRuang untuk guru/kelas/mapel ditulis sebagai sel matriks (tidak menumpuk), dan hapusAkses mengembalikan ke induk', () => {
    const p = baru();
    const { guru, ruang, kelas, mapel } = kode(p);
    const sem = daftarSemester(p)[0]!;
    const n0 = sem.akses?.length ?? 0;
    jalankan(p, [{ op: 'aksesRuang', guru: [guru.kode], ruang: [ruang[0]!.kode], status: 'boleh' }, { op: 'aksesRuang', guru: [guru.kode], ruang: [ruang[1]!.kode], status: 'boleh' }]);
    const s1 = daftarSemester(p)[0]!;
    expect(petaGuruLapis(s1.akses).get(guru.id)?.size).toBe(2);
    expect((s1.akses?.length ?? 0) - n0).toBe(1); // dua perintah, satu aturan
    jalankan(p, [{ op: 'aksesRuang', rombel: [kelas.kode], ruang: [ruang[2]!.kode], status: 'tidak' }]);
    expect(petaLapis(daftarSemester(p)[0]!.akses).get(kelas.id)?.get(ruang[2]!.id)).toBe('tidak');
    jalankan(p, [{ op: 'aksesRuang', mapel: [mapel.kode], tingkat: ['X'], ruang: [ruang[0]!.kode, ruang[1]!.kode], status: 'boleh' }, { op: 'aksesRuang', mapel: [mapel.kode], tingkat: ['X'], ruang: [ruang[1]!.kode], status: 'boleh', lainnya: 'tidak' }]);
    expect(keadaanMapel(daftarSemester(p)[0]!.akses, mapel.id, { tingkat: 'X' })).toMatchObject({ prio: [ruang[1]!.id], hanya: true });
    jalankan(p, [{ op: 'hapusAkses', guru: [guru.kode], ruang: [ruang[0]!.kode] }, { op: 'hapusAkses', rombel: [kelas.kode], ruang: [ruang[2]!.kode] }, { op: 'hapusAkses', mapel: [mapel.kode], tingkat: 'X', ruang: [ruang[1]!.kode] }]);
    const s2 = daftarSemester(p)[0]!;
    expect(petaGuruLapis(s2.akses).get(guru.id)?.has(ruang[0]!.id)).toBe(false);
    expect(petaGuruLapis(s2.akses).get(guru.id)?.has(ruang[1]!.id)).toBe(true);
    expect(petaLapis(s2.akses).get(kelas.id)?.has(ruang[2]!.id) ?? false).toBe(false);
    expect(keadaanMapel(s2.akses, mapel.id, { tingkat: 'X' }).prio).toEqual([]);
  });

  it('profilRuang: simpan, kosongkan, lalu pakai mengembalikan pengaturan; profil tak dikenal ditolak', () => {
    const p = baru();
    const { guru, ruang } = kode(p);
    jalankan(p, [{ op: 'aksesRuang', guru: [guru.kode], ruang: [ruang[0]!.kode], status: 'tidak' }, { op: 'profilRuang', aksi: 'simpan', nama: 'Uji' }]);
    expect(p.profilRuang?.[0]?.nama).toBe('Uji');
    jalankan(p, [{ op: 'profilRuang', aksi: 'kosongkan' }]);
    expect(petaGuruLapis(daftarSemester(p)[0]!.akses).size).toBe(0);
    jalankan(p, [{ op: 'profilRuang', aksi: 'pakai', nama: 'uji' }]);
    expect(petaGuruLapis(daftarSemester(p)[0]!.akses).get(guru.id)?.get(ruang[0]!.id)).toBe('tidak');
    const u = uraiInstruksi([{ op: 'profilRuang', aksi: 'pakai', nama: 'Tidak Ada' }]);
    const r = rencanakan(p, ktx(p), u.instruksi as Instruksi[]);
    expect(r.ok).toBe(false);
    expect(r.galat.join()).toMatch(/profil "Tidak Ada" tidak ada/);
  });

  it('bagiUtama dan bidang tidak sah', () => {
    expect(uraiInstruksi([{ op: 'bagiUtama' }]).galat).toEqual([]);
    expect(uraiInstruksi([{ op: 'hapusAkses', ruang: ['B3'] }]).galat.join()).toMatch(/isi mapel, guru, rombel, atau tingkat\/jurusan/);
    expect(uraiInstruksi([{ op: 'hapusAkses', mapel: ['A', 'B'], ruang: ['B3'] }]).galat.join()).toMatch(/satu kode mapel/);
    expect(uraiInstruksi([{ op: 'profilRuang', aksi: 'salin', dari: 'x' }]).galat.join()).toMatch(/semester:<id>/);
  });
});
