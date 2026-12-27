import type { Ruang } from './tipe';

/** Penanda kecil jenis ruang pada keterangan (layar dan PDF): huruf singkat berwarna. Diturunkan dari jenis ruang di Master Data. */
export interface TandaRuang {
  huruf: string;
  nama: string;
  bg: string;
  fg: string;
}

export const TANDA_JENIS_RUANG: Record<Ruang['jenis'], TandaRuang> = {
  teori: { huruf: 'K', nama: 'ruang kelas (teori)', bg: '#dbeafe', fg: '#1e40af' },
  praktik: { huruf: 'L', nama: 'lab/bengkel', bg: '#ede9fe', fg: '#5b21b6' },
  lab: { huruf: 'L', nama: 'lab/bengkel', bg: '#ede9fe', fg: '#5b21b6' },
  lapangan: { huruf: 'Lp', nama: 'lapangan', bg: '#dcfce7', fg: '#166534' },
  nonbelajar: { huruf: 'U', nama: 'ruang lain (bukan ruang belajar)', bg: '#e2e8f0', fg: '#334155' },
};

/** Lab = bengkel: jenis lama "praktik" sama dengan "lab" di semua tampilan dan laporan. */
export const satuJenis = <T extends Ruang['jenis']>(j: T): Exclude<T, 'praktik'> | 'lab' => (j === 'praktik' ? 'lab' : (j as Exclude<T, 'praktik'>));

/** Urutan tampil penjelasan penanda. */
export const URUT_JENIS_RUANG: Ruang['jenis'][] = ['teori', 'lab', 'lapangan', 'nonbelajar'];

/** Peta kode ruang -> data ruang di Master Data (kode tidak peka huruf besar/kecil). */
export function petaRuangKode(ruang: Ruang[]): Map<string, Ruang> {
  return new Map(ruang.map((r) => [r.kode.trim().toUpperCase(), r]));
}

export function tandaRuang(peta: Map<string, Ruang>, kode: string): TandaRuang | undefined {
  const r = peta.get(kode.trim().toUpperCase());
  return r ? TANDA_JENIS_RUANG[r.jenis] : undefined;
}
