// Dialog "Cetak" pada halaman publik: pilih isi, tampilan, dan kertas, lalu buat PDF landscape (A4 atau F4) yang bisa dibuka atau diunduh.

import { esc } from '../ui/util';
import { denganIkon } from '../ui/ikon';
import type { Proyek } from '../model/tipe';
import type { Gaya, Lingkup } from './pdf/buat';
import { daftarEntitasP, type ModeP } from './tampil';
import { putaran } from './putaran';
import { kelompokKelas } from './pemilih';
import type { UkuranKertas } from './pdf/umum';

/** Apa yang dicetak: rekap semua (satu halaman), kelas pilihan, guru, atau ruang. */
export type Sasaran = 'semua' | 'rombel' | 'guru' | 'ruang';

export interface KeadaanCetak {
  sasaran: Sasaran;
  /** jenis baris pada rekap (sasaran semua) */
  baris: ModeP;
  /** kelas yang dicetak (sasaran rombel): satu halaman per kelas */
  kelas: string[];
  /** guru / ruang yang dicetak: id, atau '*' = semua (satu halaman masing-masing) */
  guru?: string;
  ruang?: string;
  gaya: Gaya;
  /** kosong = skema reguler; 'pekan' = mengikuti pengaturan pekan yang sedang dilihat */
  skema?: 'reguler' | 'pekan';
  kertas: UkuranKertas;
  /** sertakan kelas yang sepekan penuh tidak belajar di sekolah (bawaan: tidak) */
  tidakAktif?: boolean;
  /** lampirkan rekap semua kelas satu lembar penuh di akhir (cetak per kelas/guru/ruang). Kosong = ya */
  lampiranRekap?: boolean;
  /** lampirkan denah + penjelasan kode di akhir. Kosong = ya */
  lampiranKode?: boolean;
  status: 'pilih' | 'membuat' | 'selesai' | 'galat';
  /** alamat blob PDF yang sudah jadi */
  url?: string;
  blob?: Blob;
  berkas?: string;
  halaman?: number;
  galat?: string;
}

/** Keadaan awal dialog menurut tab yang sedang dibuka; pilihan tampilan, kertas, dan lampiran dari cetakan sebelumnya dipertahankan. */
export function keadaanCetakAwal(p: Proyek, tab: string, baris: ModeP, id: string, lama?: KeadaanCetak | null): KeadaanCetak {
  const semuaKelas = daftarEntitasP(p, 'rombel').map((e) => e.id);
  const sasaran: Sasaran = tab === 'rombel' ? 'rombel' : tab === 'guru' ? 'guru' : tab === 'ruang' ? 'ruang' : 'semua';
  return {
    sasaran,
    baris: tab === 'semua' ? baris : 'rombel',
    kelas: tab === 'rombel' && id && id !== '*' ? [id] : semuaKelas,
    guru: tab === 'guru' && id ? id : '*',
    ruang: tab === 'ruang' && id ? id : '*',
    gaya: lama?.gaya ?? 'bawaan',
    kertas: lama?.kertas ?? 'A4',
    ...(lama?.tidakAktif ? { tidakAktif: true } : {}),
    ...(lama?.lampiranRekap === false ? { lampiranRekap: false } : {}),
    ...(lama?.lampiranKode === false ? { lampiranKode: false } : {}),
    status: 'pilih',
  };
}

export type RencanaCetak = { mode: ModeP; lingkup: Lingkup; id: string; ids?: string[] } | { galat: string };

/** Menerjemahkan pilihan dialog menjadi parameter pembuat PDF. */
export function rencanaCetak(p: Proyek, c: KeadaanCetak): RencanaCetak {
  if (c.sasaran === 'semua') return { mode: c.baris, lingkup: 'rekap', id: '' };
  if (c.sasaran === 'rombel') {
    const semua = daftarEntitasP(p, 'rombel').map((e) => e.id);
    const pilih = semua.filter((i) => c.kelas.includes(i));
    if (!pilih.length) return { galat: 'Pilih paling sedikit satu kelas.' };
    if (pilih.length === 1) return { mode: 'rombel', lingkup: 'satu', id: pilih[0] as string };
    return { mode: 'rombel', lingkup: 'semua', id: '', ...(pilih.length < semua.length ? { ids: pilih } : {}) };
  }
  const id = c.sasaran === 'guru' ? c.guru : c.ruang;
  if (!id) return { galat: `Pilih ${c.sasaran === 'guru' ? 'guru' : 'ruang'} atau Semua.` };
  return id === '*' ? { mode: c.sasaran, lingkup: 'semua', id: '' } : { mode: c.sasaran, lingkup: 'satu', id };
}

/** Ikon printer untuk tombol tunggal di kepala halaman. */
export const IKON_CETAK =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="9" rx="2"/><path d="M7 14h10v7H7z" fill="#fff"/></svg>';

/** Nama berkas PDF, mis. jadwal-kelas.pdf (tanpa tanggal: jadwal utuh) */
export function namaBerkas(lingkup: Lingkup, mode: 'rombel' | 'guru' | 'ruang', terpilih = false): string {
  const jenis = { rombel: 'kelas', guru: 'guru', ruang: 'ruang' }[mode];
  return `jadwal-${lingkup === 'rekap' ? `rekap-${jenis}` : lingkup === 'semua' ? `${terpilih ? 'pilihan' : 'semua'}-${jenis}` : jenis}.pdf`;
}

export function htmlDialogCetak(c: KeadaanCetak, o: { p: Proyek; pekan?: string; peringatan?: string; bisaBagikan?: boolean }): string {
  const { p } = o;
  const seg = (kunci: string, daftar: [string, string][], aktif: string, kelas = '') =>
    `<div class="flex overflow-hidden rounded-lg border border-slate-300 ${kelas}" role="group">${daftar.map(([nilai, label], i) => `<button data-aksi="cetakPilih" data-kunci="${kunci}" data-nilai="${nilai}" aria-pressed="${aktif === nilai}" class="min-h-9 flex-1 px-2 text-[13px] font-semibold ${i ? 'border-l border-slate-300' : ''} ${aktif === nilai ? 'bg-navy-800 text-white' : 'bg-white text-slate-700'}">${label}</button>`).join('')}</div>`;
  const cek = (kunci: string, aktif: boolean, label: string) =>
    `<button data-aksi="cetakPilih" data-kunci="${kunci}" data-nilai="${aktif ? 'tidak' : 'ya'}" role="switch" aria-checked="${aktif}" class="flex min-h-9 w-full items-center gap-2 text-left text-[13px] text-slate-700"><span aria-hidden="true" class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold ${aktif ? 'border-navy-800 bg-navy-800 text-white' : 'border-slate-300 bg-white text-transparent'}">✓</span><span>${label}</span></button>`;
  const rekap = c.sasaran === 'semua';
  const nama = (mode: 'guru' | 'ruang', id?: string) => daftarEntitasP(p, mode).find((e) => e.id === id)?.label;
  const judul = (t: string) => `<div class="mb-1 mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">${t}</div>`;
  const tombolPilih = (aksi: string, teks: string) => `<button data-aksi="${aksi}" class="mt-1.5 flex min-h-10 w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 text-left text-sm font-semibold text-slate-800"><span class="truncate">${teks}</span><span class="shrink-0 pl-2 text-xs text-slate-500">Pilih ›</span></button>`;
  let sub = '';
  if (rekap) {
    sub = `${judul('Rekap semua dalam satu halaman')}${seg('baris', [['rombel', 'Kelas'], ['guru', 'Guru'], ['ruang', 'Ruang']], c.baris)}`;
  } else if (c.sasaran === 'rombel') {
    const set = new Set(c.kelas);
    const semua = daftarEntitasP(p, 'rombel').map((e) => e.id);
    const chip = (kunci: string, label: string, aktif: boolean) => `<button data-aksi="cetakKelasGrup" data-nilai="${esc(kunci)}" aria-pressed="${aktif}" class="min-h-8 rounded-lg border px-2.5 text-[13px] font-semibold ${aktif ? 'border-navy-800 bg-navy-800 text-white' : 'border-slate-300 bg-white text-slate-700'}">${esc(label)}</button>`;
    const grup = kelompokKelas(p);
    sub = `${judul('Kelas')}<div class="flex flex-wrap gap-1.5">${chip('semua', 'Semua', semua.length > 0 && semua.every((i) => set.has(i)))}${grup.map((g) => chip(g.kunci, g.kunci.startsWith('t:') ? `Kelas ${g.label}` : g.label, g.ids.every((i) => set.has(i)))).join('')}</div>
      ${tombolPilih('cetakKelasBuka', c.kelas.length === 0 ? 'Belum ada kelas dipilih' : c.kelas.length === 1 ? esc(daftarEntitasP(p, 'rombel').find((e) => e.id === c.kelas[0])?.label ?? '1 kelas') : `${c.kelas.length} kelas dipilih (satu halaman per kelas)`)}`;
  } else {
    const jenis = c.sasaran === 'guru' ? 'guru' : 'ruang';
    const id = c.sasaran === 'guru' ? c.guru : c.ruang;
    sub = `${judul(jenis === 'guru' ? 'Guru' : 'Ruang')}${seg('semuaSatu', [['*', `Semua ${jenis}`], ['satu', `Satu ${jenis}`]], id === '*' ? '*' : 'satu')}
      ${id !== '*' ? tombolPilih(jenis === 'guru' ? 'cetakGuruBuka' : 'cetakRuangBuka', esc(nama(jenis, id) ?? `Pilih ${jenis}`)) : `<p class="mt-1 text-[11px] text-slate-500">Satu halaman per ${jenis}.</p>`}`;
  }
  const hasil =
    c.status === 'membuat'
      ? ''
      : c.status === 'galat'
        ? `<div class="rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-800">PDF gagal dibuat: ${esc(c.galat ?? 'kesalahan tidak dikenal')}</div>`
        : c.status === 'selesai' && c.url
          ? `<div class="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><div class="mb-2 text-sm text-emerald-900">PDF siap · ${c.halaman ?? 1} halaman · landscape ${esc(c.kertas)}</div>
              <button type="button" data-aksi="cetakPratinjau" class="w-full rounded-xl bg-navy-800 px-3 py-2.5 text-center text-sm font-semibold text-white">Lihat pratinjau lagi</button></div>`
          : '';
  const judulDialog = o.bisaBagikan ? 'Cetak &amp; bagikan jadwal' : 'Cetak jadwal';
  const kelasTerlibat = c.sasaran === 'rombel' || (rekap && c.baris === 'rombel');
  return `<div class="fixed inset-0 z-40 bg-black/30" data-aksi="cetakTutup"></div>
    <div class="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[94vh] max-w-lg overflow-auto rounded-t-2xl bg-white px-4 pb-4 pt-3 shadow-2xl" role="dialog" aria-label="${judulDialog}">
      <div class="flex items-center gap-2"><div class="min-w-0 flex-1"><div class="text-base font-bold">${judulDialog}</div><div class="text-[11px] text-slate-500">Lihat pratinjau dulu, lalu ${o.bisaBagikan ? 'bagikan atau unduh' : 'unduh'} PDF-nya.</div></div><button class="h-8 w-8 shrink-0 rounded-full bg-slate-100 text-slate-600" data-aksi="cetakTutup" aria-label="Tutup">✕</button></div>
      ${judul('Cetak')}${seg('sasaran', [['semua', 'Semua'], ['rombel', 'Kelas'], ['guru', 'Guru'], ['ruang', 'Ruang']], c.sasaran)}
      ${sub}
      <div class="mt-2.5 grid grid-cols-2 gap-x-3"><div>${judul('Tampilan')}${rekap ? '<div class="flex min-h-9 items-center text-[13px] text-slate-500">Bawaan (padat)</div>' : seg('gaya', [['bawaan', 'Bawaan'], ['asc', 'Timetable']], c.gaya)}</div><div>${judul('Kertas (mendatar)')}${seg('kertas', [['A4', 'A4'], ['F4', 'F4']], c.kertas)}</div></div>
      ${judul('Skema')}${seg('skema', [['reguler', 'Reguler'], ['pekan', o.pekan ? `Ikut pekan ${esc(o.pekan)}` : 'Ikut pekan dipilih']], c.skema ?? 'reguler')}
      <div class="mt-2 space-y-0.5 border-t border-slate-100 pt-1.5">${kelasTerlibat ? cek('tidakAktif', !!c.tidakAktif, 'Sertakan kelas yang tidak belajar (PKL, PJJ, dll.)') : ''}${rekap ? '' : cek('lampiranRekap', c.lampiranRekap !== false, 'Lampiran: rekap semua kelas (1 lembar)')}${cek('lampiranKode', c.lampiranKode !== false, 'Lampiran: denah dan keterangan kode')}</div>
      ${o.peringatan ?? ''}
      <button data-aksi="cetakBuat" ${c.status === 'membuat' ? 'disabled' : ''} class="mt-3 w-full rounded-xl bg-amber-500 px-4 py-3 text-base font-bold text-white disabled:opacity-80">${c.status === 'membuat' ? `<span class="inline-flex items-center justify-center gap-2">${putaran('h-5 w-5')}<span>Membuat PDF…</span></span>` : denganIkon('cetak', 'Buat pratinjau PDF', 18)}</button>
      <div class="mt-2">${hasil}</div>
    </div>`;
}
