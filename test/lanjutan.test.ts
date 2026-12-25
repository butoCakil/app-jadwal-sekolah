import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bagikanTautan, sekarangBerikut, tautanKelas } from '../src/publik/lanjutan';
import { daftarEntitasP, jadwalHariP } from '../src/publik/tampil';

const p = proyekSekolah('tahun');
const id = daftarEntitasP(p, 'rombel')[0]!.id;

describe('sekarang dan berikutnya', () => {
  const tanggal = '2026-07-20';
  const blok = jadwalHariP(p, tanggal, 'rombel', id).elemen.filter((e) => e.jenis === 'blok');
  const menit = (j: string) => Number(j.slice(0, 2)) * 60 + Number(j.slice(3, 5));

  it('di tengah pelajaran pertama: sekarang = pelajaran itu, berikutnya = sesudahnya', () => {
    expect(blok.length).toBeGreaterThan(1);
    const s = sekarangBerikut(p, 'rombel', id, tanggal, menit(blok[0]!.mulai) + 1);
    expect(s.sekarang && 'blok' in s.sekarang && s.sekarang.blok.mulai).toBe(blok[0]!.mulai);
    expect(s.berikut?.blok.mulai).toBe(blok[1]!.mulai);
  });

  it('malam hari: tidak ada yang sedang berjalan, berikutnya di hari lain', () => {
    const s = sekarangBerikut(p, 'rombel', id, tanggal, 23 * 60);
    expect(s.sekarang).toBeUndefined();
    expect(s.berikut!.tanggal > tanggal).toBe(true);
  });
});

describe('tautan jadwal kelas', () => {
  it('membuang hash lama dan tidak membawa tanggal', () => {
    expect(tautanKelas('https://x.test/#/?m=guru&t=2026-01-01', 'r8')).toBe('https://x.test/#/?m=rombel&b=rombel&id=r8');
  });

  it('tanpa menu Bagikan tautan disalin; dibatalkan pengguna tidak menyalin', async () => {
    const salinan: string[] = [];
    const clipboard = { writeText: async (t: string) => void salinan.push(t) } as Clipboard;
    expect(await bagikanTautan('j', 'u', { clipboard })).toBe('Tautan disalin');
    const batal = async () => { throw Object.assign(new Error(), { name: 'AbortError' }); };
    expect(await bagikanTautan('j', 'u', { share: batal, clipboard })).toBe('');
    expect(salinan).toEqual(['u']);
  });
});
