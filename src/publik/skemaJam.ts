// Jendela "Skema jam pelajaran" di halaman publik: poster skema (mis. skema 11, 10, 9) dibuat dari data skema dan skema mingguan yang
// berlaku, jadi ikut berubah bila admin mengubah jam. Tanpa DOM sehingga bisa diuji.

import type { PolaMinggu, Proyek, Skema } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { hitungSkema, jumlahJamTampil } from '../model/skema';
import { polaUntukTanggal } from '../model/kalender';
import { esc, seninPekan } from '../ui/util';
import { kodeNonKbm } from './tampil';

/** Menyusun daftar hari: "Senin & Kamis", "Selasa & Rabu", "Senin–Rabu" bila berurutan tiga hari atau lebih. */
export function namaHariBerlaku(hari: number[]): string {
  const n = (i: number) => NAMA_HARI[i] ?? `Hari ${i + 1}`;
  const u = [...new Set(hari)].sort((a, b) => a - b);
  if (u.length === 0) return '';
  if (u.length === 1) return n(u[0] as number);
  const berurutan = u.every((x, i) => i === 0 || x === (u[i - 1] as number) + 1);
  if (berurutan && u.length >= 3) return `${n(u[0] as number)}–${n(u[u.length - 1] as number)}`;
  return `${u.slice(0, -1).map(n).join(', ')} & ${n(u[u.length - 1] as number)}`;
}

export interface KartuSkema {
  skema: Skema;
  /** hari kerja (0 = Senin) tempat skema ini berlaku pada pola */
  hari: number[];
}

/** Skema yang dipakai pola, dari yang terpanjang (11) ke terpendek, beserta hari berlakunya. */
export function kartuSkema(p: Proyek, pola: PolaMinggu): KartuSkema[] {
  const peta = new Map<string, number[]>();
  pola.forEach((id, i) => peta.set(id, [...(peta.get(id) ?? []), i]));
  return [...peta.entries()]
    .flatMap(([id, hari]) => {
      const skema = p.skema.find((s) => s.id === id);
      return skema ? [{ skema, hari }] : [];
    })
    .sort((a, b) => jumlahJamTampil(b.skema) - jumlahJamTampil(a.skema) || (a.hari[0] as number) - (b.hari[0] as number));
}

/** Pola pekan yang memuat tanggal itu. */
export function polaPekan(p: Proyek, tanggal: string): PolaMinggu {
  return polaUntukTanggal(seninPekan(tanggal, p.polaReguler.length), p).pola;
}

const menit = (x: string) => x.replace(':', '.');

/**
 * Poster skema jam sebagai gambar SVG: kolom per hari (Senin sampai Jumat) berisi jam ke-, waktu, dan durasi seperti halaman poster di PDF.
 * `rinci` = versi besar untuk penampil zoom-geser (memuat nama kegiatan dan durasi); tanpa itu = poster mini di halaman.
 */
export function posterSkemaSvg(p: Proyek, pola: PolaMinggu, rinci = false): string {
  const hari = pola.flatMap((id, i) => {
    const skema = p.skema.find((x) => x.id === id);
    return skema ? [{ nama: NAMA_HARI[i] ?? `Hari ${i + 1}`, skema, baris: hitungSkema(skema) }] : [];
  });
  const u = rinci
    ? { W: 1400, m: 20, gap: 14, banner: 62, head: 42, rh: 28, fBanner: 26, fHari: 20, fJp: 12.5, fLabel: 11, fWaktu: 12, fKeg: 11, fDur: 10.5, badge: 19 }
    : { W: 842, m: 12, gap: 8, banner: 34, head: 24, rh: 14, fBanner: 14, fHari: 11, fJp: 8, fLabel: 7, fWaktu: 7, fKeg: 0, fDur: 0, badge: 10 };
  const { W, m, gap, banner, head, rh } = u;
  const n = Math.max(1, hari.length);
  const wKol = (W - 2 * m - gap * (n - 1)) / n;
  const maks = Math.max(1, ...hari.map((h) => h.baris.length));
  const y0 = m + banner + (rinci ? 12 : 8);
  const H = y0 + head + maks * rh + m + (rinci ? 4 : 0);
  const kolom = hari
    .map((h, i) => {
      const x = m + i * (wKol + gap);
      const tKartu = head + h.baris.length * rh;
      const baris = h.baris
        .map((b, bi) => {
          const y = y0 + head + bi * rh;
          const ist = b.baris.tipe === 'istirahat';
          const non = b.baris.tipe === 'nonKbm';
          const label = non ? kodeNonKbm(b.baris.kegiatan) : b.label;
          const lb = non || label.length > 1 ? u.badge * 1.45 : u.badge * 1.1;
          const by = y + (rh - u.badge) / 2;
          const keg = rinci && (ist || non) ? `<text x="${x + 10 + lb + 6}" y="${y + rh / 2 + u.fKeg * 0.35}" font-size="${u.fKeg}" font-weight="${ist ? 700 : 500}" fill="${ist ? '#78350f' : '#13376e'}">${esc(b.baris.kegiatan)}</text>` : '';
          const dur = rinci ? `<text x="${x + wKol - 10}" y="${y + rh / 2 + u.fDur * 0.35}" text-anchor="end" font-size="${u.fDur}" font-weight="${ist ? 700 : 500}" fill="${ist ? '#78350f' : '#64748b'}">${b.baris.durasi} mnt</text>` : '';
          const xw = rinci ? x + wKol - 58 : x + wKol - 6;
          return `<rect x="${x}" y="${y}" width="${wKol}" height="${rh}" fill="${ist ? '#fefce8' : non ? '#eef4fb' : '#ffffff'}" stroke="#f1f5f9" stroke-width=".6"/>
            <rect x="${x + (rinci ? 10 : 6)}" y="${by}" width="${lb}" height="${u.badge}" rx="${u.badge * 0.3}" fill="${ist ? '#facc15' : non ? '#0e7490' : '#0c2854'}"/>
            <text x="${x + (rinci ? 10 : 6) + lb / 2}" y="${by + u.badge / 2 + u.fLabel * 0.35}" text-anchor="middle" font-size="${u.fLabel}" font-weight="700" fill="${ist ? '#0c2854' : '#ffffff'}">${esc(label)}</text>${keg}
            <text x="${xw}" y="${y + rh / 2 + u.fWaktu * 0.35}" text-anchor="end" font-size="${u.fWaktu}" font-weight="600" fill="#0c2854">${menit(b.mulai)}–${menit(b.selesai)}</text>${dur}`;
        })
        .join('');
      return `<g><rect x="${x}" y="${y0}" width="${wKol}" height="${tKartu}" rx="7" fill="#ffffff" stroke="#cbd5e1" stroke-width="${rinci ? 1.2 : 0.8}"/>
        <rect x="${x}" y="${y0}" width="${wKol}" height="${head}" rx="7" fill="#eef4fb"/><rect x="${x}" y="${y0 + head / 2}" width="${wKol}" height="${head / 2}" fill="#eef4fb"/>
        <text x="${x + 10}" y="${y0 + head / 2 + u.fHari * 0.35}" font-size="${u.fHari}" font-weight="800" fill="#0c2854">${esc(h.nama)}</text>
        <text x="${x + wKol - 10}" y="${y0 + head / 2 + u.fJp * 0.35}" text-anchor="end" font-size="${u.fJp}" font-weight="700" fill="#13376e">${jumlahJamTampil(h.skema)} JP</text>${baris}</g>`;
    })
    .join('');
  const ukuran = rinci ? ` width="${W}" height="${H}"` : '';
  return `<svg viewBox="0 0 ${W} ${H}"${ukuran} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Skema pembagian jam jadwal pelajaran, ${hari.map((h) => h.nama).join(', ')}" class="block h-auto w-full" font-family="Inter, system-ui, sans-serif">
    <rect width="${W}" height="${H}" fill="#ffffff"/>
    <rect x="${m}" y="${m}" width="${W - 2 * m}" height="${banner}" rx="${rinci ? 12 : 8}" fill="#0c2854"/>
    <rect x="${m + (rinci ? 18 : 12)}" y="${m + (rinci ? 13 : 9)}" width="${rinci ? 18 : 12}" height="${rinci ? 3 : 2}" rx="1" fill="#facc15"/>
    <text x="${m + (rinci ? 18 : 12)}" y="${m + banner - (rinci ? 14 : 9)}" font-size="${u.fBanner}" font-weight="800" fill="#ffffff">SKEMA PEMBAGIAN JAM <tspan fill="#facc15">JADWAL PELAJARAN</tspan></text>${kolom}</svg>`;
}

/** Poster mini untuk halaman (SVG satu baris Senin sampai Jumat). */
export const posterMiniSvg = (p: Proyek, pola: PolaMinggu): string => posterSkemaSvg(p, pola, false);

/** Alamat data (data URI) poster rinci untuk penampil zoom-geser. */
export function posterSkemaUrl(p: Proyek, tanggal: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(posterSkemaSvg(p, polaPekan(p, tanggal), true))}`;
}

/**
 * Skema jam di atas tabel: poster mini dari skema yang berlaku pada pekan yang dilihat (pekan dengan kegiatan khusus memakai skemanya,
 * selain itu skema reguler). Disentuh = penampil layar penuh yang bisa digeser dan di-zoom, seperti denah.
 */
export function skemaBarHtml(p: Proyek, tanggal: string): string {
  const pola = polaPekan(p, tanggal);
  const khusus = pola.join('|') !== p.polaReguler.join('|');
  return `<section class="mb-3"><button type="button" data-aksi="skemaBuka" aria-label="Skema jam pelajaran${khusus ? ' pekan ini' : ''}: buka layar penuh untuk memperbesar dan menggeser" title="Sentuh untuk memperbesar" class="group relative block w-full max-w-xl overflow-hidden rounded-xl border border-garis bg-white p-1.5 text-left shadow-sm transition hover:border-navy-600 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy-600">${posterMiniSvg(p, pola)}
<span class="mt-1.5 flex items-center justify-between gap-2 px-0.5 pb-0.5">${khusus ? '<span class="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Skema khusus pekan ini</span>' : '<span class="text-[11px] font-medium text-abu">Skema jam pelajaran</span>'}<span class="inline-flex items-center gap-1.5 rounded-full bg-navy-800 px-3 py-1 text-[11px] font-semibold text-white shadow-sm transition group-hover:bg-navy-600"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/></svg>Perbesar</span></span></button></section>`;
}
