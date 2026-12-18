import { pecahCsv } from '../io/imporKalender';
import { bacaLembar, daftarLembar, type Sel } from '../io/xlsx';
import type { Lampiran } from './klien';

/**
 * Lampiran di chat Asisten. Gambar (diperkecil di perangkat) dan PDF dikirim ke Gemini sebagai berkas; Excel, CSV, dan teks
 * dibaca di perangkat menjadi tabel teks (isinya tetap ikut terkirim sebagai teks). Berkas TIDAK disimpan di riwayat percakapan.
 */
export const MAKS_LAMPIRAN = 3;
export const MAKS_PDF = 8 * 1024 * 1024;
export const MAKS_TABEL_KARAKTER = 40_000;
export const MAKS_BARIS_TABEL = 500;
const SISI_GAMBAR = 1600;

export interface TabelLampiran {
  nama: string;
  teks: string;
  /** sebagian isi dipotong karena terlalu besar */
  terpotong: boolean;
}

export type HasilBerkas =
  | { ok: true; lampiran?: Lampiran; tabel?: TabelLampiran }
  | { ok: false; galat: string };

const sel = (x: Sel | undefined) => (x === null || x === undefined ? '' : String(x).replace(/\s+/g, ' ').trim());

/** Baris tabel menjadi teks "a | b | c" (baris kosong dibuang), dipotong bila melewati batas. */
export function tabelKeTeks(nama: string, bagian: { judul?: string; baris: Sel[][] }[]): TabelLampiran {
  const keluar: string[] = [];
  let terpotong = false;
  let n = 0;
  let panjang = 0;
  for (const b of bagian) {
    if (b.judul) keluar.push(`# ${b.judul}`);
    for (const r of b.baris) {
      const s = r.map(sel);
      if (s.every((x) => x === '')) continue;
      const baris = s.join(' | ').replace(/(?:\s\|)+$/, '');
      if (++n > MAKS_BARIS_TABEL || panjang + baris.length > MAKS_TABEL_KARAKTER) {
        terpotong = true;
        break;
      }
      panjang += baris.length + 1;
      keluar.push(baris);
    }
    if (terpotong) break;
  }
  return { nama, teks: keluar.join('\n'), terpotong };
}

/** Membaca Excel (.xlsx), CSV/TSV, atau teks menjadi tabel teks. */
export function tabelDariBerkas(nama: string, isi: Uint8Array): TabelLampiran {
  const ekst = (nama.split('.').pop() ?? '').toLowerCase();
  if (ekst === 'xlsx') return tabelKeTeks(nama, daftarLembar(isi).map((s) => ({ judul: s, baris: bacaLembar(isi, s).baris })));
  const teks = new TextDecoder('utf-8').decode(isi);
  const baris: string[][] = ekst === 'tsv' ? teks.split(/\r?\n/).map((l) => l.split('\t')) : ekst === 'txt' ? teks.split(/\r?\n/).map((l) => [l]) : pecahCsv(teks);
  return tabelKeTeks(nama, [{ baris }]);
}

const base64 = (u8: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};

async function gambarKeLampiran(berkas: File): Promise<Lampiran> {
  const bmp = await createImageBitmap(berkas);
  const skala = Math.min(1, SISI_GAMBAR / Math.max(bmp.width, bmp.height));
  const kanvas = document.createElement('canvas');
  kanvas.width = Math.max(1, Math.round(bmp.width * skala));
  kanvas.height = Math.max(1, Math.round(bmp.height * skala));
  const g = kanvas.getContext('2d');
  if (!g) throw new Error('kanvas tidak tersedia');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, kanvas.width, kanvas.height);
  g.drawImage(bmp, 0, 0, kanvas.width, kanvas.height);
  bmp.close();
  const url = kanvas.toDataURL('image/jpeg', 0.85);
  return { nama: berkas.name, mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
}

/** Menyiapkan satu berkas pilihan admin (di perangkat). */
export async function siapkanBerkas(berkas: File): Promise<HasilBerkas> {
  const ekst = (berkas.name.split('.').pop() ?? '').toLowerCase();
  try {
    if (berkas.type.startsWith('image/')) return { ok: true, lampiran: await gambarKeLampiran(berkas) };
    if (ekst === 'pdf' || berkas.type === 'application/pdf') {
      if (berkas.size > MAKS_PDF) return { ok: false, galat: `${berkas.name}: PDF lebih dari ${MAKS_PDF / 1024 / 1024} MB.` };
      return { ok: true, lampiran: { nama: berkas.name, mime: 'application/pdf', data: base64(new Uint8Array(await berkas.arrayBuffer())) } };
    }
    if (['xlsx', 'csv', 'tsv', 'txt'].includes(ekst)) {
      if (berkas.size > 5 * 1024 * 1024) return { ok: false, galat: `${berkas.name}: berkas lebih dari 5 MB.` };
      const t = tabelDariBerkas(berkas.name, new Uint8Array(await berkas.arrayBuffer()));
      return t.teks ? { ok: true, tabel: t } : { ok: false, galat: `${berkas.name}: tidak ada isi yang terbaca.` };
    }
    return { ok: false, galat: `${berkas.name}: jenis berkas belum didukung (pakai foto, PDF, Excel .xlsx, CSV, atau teks).` };
  } catch (e) {
    return { ok: false, galat: `${berkas.name}: gagal dibaca (${e instanceof Error ? e.message : String(e)}).` };
  }
}

/** Blok teks tabel yang ditempelkan pada pesan yang dikirim ke AI. */
export function blokTabel(tabel: TabelLampiran[]): string {
  return tabel.map((t) => `\n\n[Lampiran tabel: ${t.nama}${t.terpotong ? ` (dipotong: hanya ${MAKS_BARIS_TABEL} baris atau ${MAKS_TABEL_KARAKTER} karakter pertama)` : ''}]\n${t.teks}`).join('');
}
