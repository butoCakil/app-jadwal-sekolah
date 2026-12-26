// Halaman inti "Periode & Jadwal": pohon semester (induk) dan kegiatan di dalamnya, dengan sub-tab Info, Kelas, Beban, Grid.

import { namaKelas } from './namaKelas';
import { selesaikanAkses } from '../model/akses';
import { ubahSel } from '../model/petaAkses';
import { ruangDijadwalkan } from '../model/ruang';
import type { Kegiatan, Proyek, Rombel, Semester } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { berlakuPada, daftarPola, dalamRentang, hariPekan, jumlahHariKerja, periodeUntukTanggal } from '../model/kalender';
import { bebanInduk, bebanRombel, daftarSemester, pastikanSemester, fokusInduk, fokusSemester, ikutInduk, jadikanTerdampak, jadikanWarisan, kegiatanFokus, modelWarisan, semesterFokus, semesterKegiatan, semesterPada, terdampak, versiDari, versiSemester, type Fokus } from '../model/simpul';
import { jpRombel } from '../model/jp';
import { salinKegiatan } from '../model/salinKegiatan';
import { hapusSemester, salinBebanSemester, tambahSemester } from '../model/semester';
import type { Konteks, Tab } from './konteks';
import { TAB_HUB } from './konteks';
import { renderGrid, renderModal } from './grid';
import { aturLebarPratinjau, bilahPratinjau, type LebarPratinjau } from './pratinjau';
import { renderBeban } from './beban';
import { bukaDlgKegiatan, tanggalUntukPeriode, WARNA_JENIS } from './kalenderTab';
import { esc, isoLokal, tambahHari } from './util';
import { barisAturan, tombolTambahAturan } from './aturanEditor';
import { klikRuang, ruangTab, ubahRuang } from './ruangTab';
import { klikAmpuan, renderAmpuan, ubahAmpuan } from './ampuan';
import { dariIsian, editorKeterangan, isiKet, keIsian } from './keterangan';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const tgl = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${BULAN[m - 1]} ${y}`;
};
const rentang = (a: string, b: string): string => (!a || !b ? 'tanggal belum diatur' : a === b ? tgl(a) : `${tgl(a)} – ${tgl(b)}`);
const hariTeks = (g: Kegiatan): string => (g.hariBerlaku?.length ? `hanya ${g.hariBerlaku.map((h) => NAMA_HARI[h]).join(', ')}` : '');

const urutTingkat = ['X', 'XI', 'XII'];
const urutRombel = (p: Proyek): Rombel[] => {
  const jur = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  return [...p.master.rombel].sort((a, b) => urutTingkat.indexOf(a.tingkat) - urutTingkat.indexOf(b.tingkat) || jur.indexOf(a.jurusan) - jur.indexOf(b.jurusan) || a.nomor - b.nomor);
};

const daftarKegiatan = (p: Proyek): Kegiatan[] => p.kalender.filter((g) => g.jenis !== 'libur' && !g.agenda).sort((a, b) => a.mulai.localeCompare(b.mulai) || a.selesai.localeCompare(b.selesai));

/** Status waktu kegiatan terhadap hari ini. */
function statusWaktu(mulai: string, selesai: string, hariIni: string): { teks: string; cls: string } {
  if (!mulai || !selesai) return { teks: 'belum bertanggal', cls: 'bg-slate-100 text-slate-500' };
  if (dalamRentang(hariIni, mulai, selesai)) return { teks: 'berlangsung', cls: 'bg-emerald-100 text-emerald-800' };
  if (mulai > hariIni) return { teks: 'akan datang', cls: 'bg-sky-100 text-sky-800' };
  return { teks: 'selesai', cls: 'bg-slate-100 text-slate-500' };
}

/** Tanggal acuan yang masuk akal untuk fokus: di dalam kegiatan (hari berlaku), atau di dalam semester di luar kegiatan. */
export function tanggalUntukFokus(p: Proyek, fokus: Fokus, sekarang: string): string {
  const n = jumlahHariKerja(p);
  const g = kegiatanFokus(p, fokus);
  if (g) {
    let t = tanggalUntukPeriode(g, sekarang, n);
    for (let i = 0; i < 7 && !berlakuPada(g, t); i++) {
      const b = tambahHari(t, 1);
      if (b > g.selesai) break;
      t = b;
    }
    return t;
  }
  const s = semesterFokus(p, fokus);
  if (s?.mulai && s.selesai) {
    const cocok = (t: string) => hariPekan(t) < n && !periodeUntukTanggal(t, p.kalender);
    if (dalamRentang(sekarang, s.mulai, s.selesai) && cocok(sekarang)) return sekarang;
    for (let t = s.mulai, i = 0; t <= s.selesai && i < 400; t = tambahHari(t, 1), i++) if (cocok(t)) return t;
    return s.mulai;
  }
  return sekarang;
}

/** Membatasi tanggal acuan agar tetap di dalam kegiatan atau semester yang sedang dikerjakan. */
export function rentangFokus(k: Konteks): [string, string] {
  const g = kegiatanFokus(k.p, k.ui.fokus);
  const s = semesterFokus(k.p, k.ui.fokus);
  return g ? [g.mulai, g.selesai] : s?.mulai && s.selesai ? [s.mulai, s.selesai] : ['', ''];
}

export function jepitTanggal(k: Konteks, t: string): string {
  const [a, b] = rentangFokus(k);
  if (!a || !b) return t;
  if (t < a) return a;
  if (t > b) return b;
  return t;
}

/** Pohon periode: semester terlipat secara bawaan (juga setelah muat ulang) agar daftar tidak memanjang.
 *  Dibentangkan bila dibuka pengguna, atau bila kegiatan yang sedang dibuka ada di dalamnya (kecuali diciutkan sendiri). */
export function semesterTerlipat(k: Konteks, id: string, fokusDiDalam: boolean): boolean {
  if (k.ui.tutup.has(id)) return true;
  if (k.ui.buka.has(id)) return false;
  // kegiatan yang terpilih otomatis (yang sedang berlangsung) tidak membentangkan semester: ditandai di ringkasan saja
  return !fokusDiDalam || k.ui.fokusHub === fokusBawaan(k.p);
}

/** Kegiatan yang sedang berlangsung hari ini: yang berlaku hari ini (seperti halaman publik), selain itu yang rentang tanggalnya
 *  mencakup hari ini (mis. akhir pekan di tengah kegiatan). */
export function kegiatanBerlangsung(p: Proyek, hariIni = isoLokal(new Date())): Kegiatan | undefined {
  const keg = daftarKegiatan(p);
  return periodeUntukTanggal(hariIni, keg) ?? keg.filter((g) => dalamRentang(hariIni, g.mulai, g.selesai)).at(-1);
}

/** Fokus bawaan halaman Periode & Jadwal: kegiatan yang sedang berlangsung; bila tidak ada, semester yang berlangsung hari ini,
 *  selain itu semester pertama. */
export function fokusBawaan(p: Proyek): Fokus {
  const hariIni = isoLokal(new Date());
  const g = kegiatanBerlangsung(p, hariIni);
  if (g) return g.id;
  const s = semesterPada(p, hariIni) ?? daftarSemester(p)[0];
  return s ? fokusSemester(s.id) : 'induk';
}

/** Membuka sasaran (induk semester atau kegiatan) di halaman Periode & Jadwal. */
export function bukaSimpul(k: Konteks, fokus: Fokus, tab?: Tab): void {
  k.ui.fokus = fokus;
  k.ui.fokusHub = fokus;
  k.ui.tanggal = tanggalUntukFokus(k.p, fokus, isoLokal(new Date()));
  k.ui.modal = null;
  k.ke(tab ?? (TAB_HUB.includes(k.ui.tab) ? k.ui.tab : 'grid'));
}

export const namaFokus = (k: Konteks): string => {
  const g = kegiatanFokus(k.p, k.ui.fokus);
  if (g) return g.nama;
  if (fokusInduk(k.ui.fokus)) return `${semesterFokus(k.p, k.ui.fokus)?.nama ?? 'Jadwal induk'} (jadwal reguler)`;
  return 'Jadwal berlangsung (menurut tanggal)';
};

/** Bilah kecil di tab lain (Inspector, Susun) yang menunjukkan sasaran yang sedang dikerjakan. */
export function bilahSasaran(k: Konteks): string {
  return `<div class="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm text-sky-900">Sasaran: <b>${esc(namaFokus(k))}</b> · pekan ${esc(tgl(k.turunan.senin))}
    <button class="tombol ml-auto !py-0.5 !text-xs" data-tab="grid">Ganti di Periode &amp; Jadwal</button></div>`;
}

// ------------------------------------------------------------------ pohon

function pohon(k: Konteks): string {
  const p = k.p;
  const hariIni = isoLokal(new Date());
  const f = k.ui.fokus;
  const item = (aktif: boolean, isi: string, fokus: string, judul = '') =>
    `<button class="block w-full min-w-0 rounded-lg border px-2 py-1.5 text-left ${aktif ? 'border-navy-600 bg-navy-600/5 ring-1 ring-navy-600/40' : 'border-transparent hover:bg-slate-100'}" data-aksi="simpul" data-fokus="${esc(fokus)}" title="${esc(judul)}">${isi}</button>`;
  const kartuKeg = (g: Kegiatan) => {
    const st = statusWaktu(g.mulai, g.selesai, hariIni);
    const khusus = modelWarisan(g) ? `${g.rombelTerdampak?.length ?? 0} kelas khusus` : 'data lama';
    return item(
      f === g.id,
      `<div class="flex items-center gap-1.5"><i class="inline-block h-2 w-2 shrink-0 rounded-full" style="background:${WARNA_JENIS[g.jenis].titik}"></i><span class="text-[10px] font-bold text-slate-500">${esc(g.jenis)}</span><span class="lencana !px-1.5 !py-0 !text-[10px] ${st.cls}">${st.teks}</span></div>
       <div class="truncate text-[13px] font-medium leading-tight">${esc(g.nama)}</div>
       <div class="text-[11px] text-slate-500">${esc(rentang(g.mulai, g.selesai))}${g.hariBerlaku?.length ? ` · ${esc(hariTeks(g))}` : ''} · ${khusus}</div>`,
      g.id,
      g.nama,
    );
  };
  const semua = daftarKegiatan(p);
  const sems = daftarSemester(p);
  const blokSemester = (s: Semester | undefined) => {
    const fokus = s ? fokusSemester(s.id) : 'induk';
    const keg = semua.filter((g) => (s ? semesterKegiatan(p, g) === s : true));
    const st = s ? statusWaktu(s.mulai, s.selesai, hariIni) : { teks: 'belum bertanggal', cls: 'bg-slate-100 text-slate-500' };
    const tutup = semesterTerlipat(k, s?.id ?? '_', keg.some((g) => g.id === f));
    const aktifKini = keg.filter((g) => berlakuPada(g, hariIni));
    const terpilih = keg.find((g) => g.id === f);
    const ringkas = tutup
      ? `<div class="ml-6 text-[11px] text-slate-500">${keg.length} kegiatan${aktifKini.length && !terpilih ? ` · <b class="text-emerald-700">berlangsung: ${esc(aktifKini.map((g) => g.nama).join(', '))}</b>` : ''}</div>${terpilih ? `<div class="ml-6">${kartuKeg(terpilih)}</div>` : ''}`
      : `<div class="ml-3 space-y-1 border-l-2 border-slate-200 pl-2">${keg.map(kartuKeg).join('') || '<div class="px-2 py-1 text-xs text-slate-400">Belum ada kegiatan.</div>'}
          <button class="tombol mt-1 w-full justify-center !py-1 !text-xs" data-aksi="hubKegBaru" data-sem="${esc(s?.id ?? '')}">+ Kegiatan</button></div>`;
    return `<div class="space-y-1"><div class="flex items-start gap-1"><button class="mt-1.5 w-5 shrink-0 text-xs text-slate-500 hover:text-slate-900" data-aksi="semTutup" data-id="${esc(s?.id ?? '_')}" title="${tutup ? 'Tampilkan kegiatan' : 'Ciutkan'}">${tutup ? '▶' : '▼'}</button>
      <div class="min-w-0 flex-1">${item(
        f === fokus || (!s && f === 'induk'),
        `<div class="flex items-center gap-1.5"><span class="text-[10px] font-bold tracking-wide text-slate-400">INDUK</span><span class="lencana !px-1.5 !py-0 !text-[10px] ${st.cls}">${st.teks}</span></div>
         <div class="text-sm font-semibold leading-tight">${esc(s?.nama ?? 'Jadwal induk')}</div>
         <div class="text-[11px] text-slate-500">${esc(s ? rentang(s.mulai, s.selesai) : 'rentang semester belum diatur')} · reguler</div>`,
        fokus,
        'Jadwal reguler semester: berlaku di luar kegiatan',
      )}</div></div>${ringkas}</div>`;
  };
  const libur = p.kalender.filter((g) => g.jenis === 'libur').length;
  return `<div class="mb-2 flex items-center justify-between"><span class="text-xs font-bold tracking-wide text-slate-500">PERIODE</span><button class="tombol !px-2 !py-0 !text-xs" data-aksi="pohonTutup" title="Sembunyikan daftar periode agar grid selebar layar">◀ Sembunyikan</button></div>
    <div class="space-y-3">${(sems.length ? sems : [undefined]).map(blokSemester).join('')}</div>
    <button class="tombol mt-3 w-full justify-center !py-1 !text-xs" data-aksi="semBaru">+ Semester</button>
    <div class="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">${libur ? `${libur} hari libur di ` : 'Libur diatur di '}<button class="underline" data-tab="skema">Skema &amp; Kalender</button>.</div>`;
}

// ------------------------------------------------------------------ sub-tab Info

function infoInduk(k: Konteks, s: Semester | undefined): string {
  const p = k.p;
  const reg = versiSemester(p, s);
  const tdk = s?.rombelTidakAktif.length ?? 0;
  const pola = daftarPola(p)[0];
  const beban = bebanInduk(p, s);
  const sumberLain = daftarSemester(p).filter((x) => x !== s && bebanInduk(p, x).length);
  const salin = s && !beban.length && sumberLain.length
    ? `<div class="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 p-2 text-xs text-sky-900">Semester ini belum punya beban. <select class="isian !py-0.5 !text-xs" id="semSalinDari">${sumberLain.map((x) => `<option value="${esc(x.id)}">${esc(x.nama)}</option>`).join('')}</select><button class="tombol !py-0.5 !text-xs" data-aksi="semSalinBeban" data-sem="${esc(s.id)}">Salin bebannya</button><span>(jadwal tidak ikut disalin)</span></div>`
    : '';
  const id = esc(s?.id ?? '');
  return `<div class="grid gap-3"><div class="grid gap-3 lg:grid-cols-[1fr_320px]"><div class="kartu p-4">
      <div class="text-sm font-semibold">Periode induk (semester)</div>
      <div class="mt-2 grid gap-3 sm:grid-cols-3">
        <label class="block text-xs font-semibold text-slate-600 sm:col-span-3">Nama semester<input class="isian mt-1 w-full font-normal" value="${esc(s?.nama ?? '')}" placeholder="mis. Gasal 2026/2027" data-aksi="semF" data-f="nama" data-sem="${id}"></label>
        <label class="block text-xs font-semibold text-slate-600">Mulai<input type="date" class="isian mt-1 w-full font-normal" value="${esc(s?.mulai ?? '')}" data-aksi="semF" data-f="mulai" data-sem="${id}"></label>
        <label class="block text-xs font-semibold text-slate-600">Selesai<input type="date" class="isian mt-1 w-full font-normal" value="${esc(s?.selesai ?? '')}" data-aksi="semF" data-f="selesai" data-sem="${id}"></label>
        <div class="self-end pb-1 text-xs text-slate-500">Skema mingguan: <b>${esc(pola?.nama ?? '—')}</b> <button class="underline" data-aksi="hubPola">ubah</button></div></div>
      ${salin}
      ${s ? editorKeterangan(keIsian(s.keteranganTingkat), 'semKet', `data-sem="${id}"`, { kode: 'Lain', nama: 'Tidak belajar di sekolah' }, 'Alasan kelas tidak belajar di sekolah di luar kegiatan', 'Dipakai halaman publik untuk kelas yang tidak aktif sepanjang semester (mis. kelas XI = PKL). Kegiatan bisa punya alasan sendiri yang menggantikan ini.') : ''}
      <div class="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        <button class="rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100" data-tab="beban"><div class="text-xs text-slate-500">Beban</div><b>${jpRombel(beban)} JP</b></button>
        <button class="rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100" data-tab="grid"><div class="text-xs text-slate-500">Terjadwal</div><b>${reg?.slots.length ?? 0} slot</b></button>
        <button class="rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100" data-tab="kelas"><div class="text-xs text-slate-500">Kelas tidak aktif</div><b>${tdk} rombel</b></button></div>
      <div class="mt-3 flex flex-wrap items-center gap-2"><button class="tombol-utama" data-tab="susun" title="Buka tab Susun Otomatis dengan sasaran jadwal induk semester ini">Susun otomatis</button><span class="text-xs text-slate-500">Menyusun atau melengkapi jadwal reguler semester ini.</span></div>
      ${s && daftarSemester(p).length > 1 ? `<div class="mt-3"><button class="tombol !text-red-600" data-aksi="semHapus" data-sem="${id}">Hapus semester ini</button></div>` : ''}</div>
    ${caraKerja()}</div>${renderAmpuan(k, beban, new Set(s?.rombelTidakAktif ?? []))}</div>`;
}

function caraKerja(): string {
  return `<div class="kartu p-4 text-xs leading-relaxed text-slate-600"><div class="mb-1 text-sm font-semibold text-slate-800">Cara kerjanya</div>
    <ol class="list-decimal space-y-1 pl-4">
      <li><b>Induk</b> = satu semester (Gasal, Genap) dengan jadwal reguler dan bebannya. Jadwal ini berlaku di luar kegiatan.</li>
      <li>Tiap <b>kegiatan</b> (TKA, ASAS, UKK, …) berlaku otomatis pada tanggalnya. Di dalamnya, tiap kelas berstatus:
        <b>jadwal reguler</b> (diambil langsung dari induk), <b>jadwal sendiri</b> (jadwal dan beban khusus kegiatan), atau <b>tidak di sekolah</b>.</li>
      <li>Mengubah jadwal atau beban kelas yang ikut induk dari dalam kegiatan otomatis menjadikannya jadwal sendiri. Induk tidak berubah.</li>
      <li>Selesai kegiatan, jadwal kembali ke induk.</li>
      <li>Pemeriksa bentrok menggabungkan kelas berjadwal sendiri dan kelas berjadwal reguler, jadi guru atau ruang yang dipakai di keduanya tetap ketahuan.</li></ol></div>`;
}

/** Isian "Salin ke tanggal lain" yang sedang terbuka (satu per halaman). */
let salinKeg: { id: string; mulai: string; selesai: string; nama: string; galat: string } | null = null;

function panelSalin(g: Kegiatan): string {
  if (!salinKeg || salinKeg.id !== g.id) return '';
  const s = salinKeg;
  return `<div class="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm">
      <div class="mb-2 font-semibold text-sky-900">Salin “${esc(g.nama)}” ke tanggal lain</div>
      <div class="grid gap-2 sm:grid-cols-[1fr_auto_auto]"><label class="text-xs text-slate-600">Nama salinan<input class="isian mt-0.5 w-full" data-aksi="hubSalinIsi" data-f="nama" value="${esc(s.nama)}"></label>
        <label class="text-xs text-slate-600">Mulai<input type="date" class="isian mt-0.5 w-full" data-aksi="hubSalinIsi" data-f="mulai" value="${esc(s.mulai)}"></label>
        <label class="text-xs text-slate-600">Selesai<input type="date" class="isian mt-0.5 w-full" data-aksi="hubSalinIsi" data-f="selesai" value="${esc(s.selesai)}"></label></div>
      <p class="mt-2 text-xs text-slate-600">Semua isi ikut tersalin: kelas yang ikut, status tiap kelas, jadwal dan beban khusus, pengaturan ruang, aturan khusus, dan tugas mengawas. Bila nama harinya berbeda (mis. Kamis ke Jumat), jadwal khusus dan hari berlaku ikut pindah ke hari baru. Kegiatan asal tidak berubah.</p>
      ${s.galat ? `<div class="mt-2 rounded bg-red-50 p-2 text-xs text-red-800">${esc(s.galat)}</div>` : ''}
      <div class="mt-2 flex gap-2"><button class="tombol-utama !py-1 !text-xs" data-aksi="hubSalin">Salin</button><button class="tombol !py-1 !text-xs" data-aksi="hubSalinTutup">Batal</button></div></div>`;
}

function infoKegiatan(k: Konteks, g: Kegiatan): string {
  const p = k.p;
  const pola = g.polaId ? daftarPola(p).find((x) => x.id === g.polaId)?.nama : undefined;
  const aktif = p.master.rombel.filter((r) => !g.rombelTidakAktif.includes(r.id));
  const khusus = aktif.filter((r) => terdampak(g, r.id)).length;
  const warisan = modelWarisan(g);
  const lama = !warisan && g.versiId
    ? `<div class="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"><b>Data lama:</b> jadwal kegiatan ini berupa salinan lengkap untuk semua kelas. Ubah ke model “ikut induk”: kelas yang jadwal dan bebannya sama dengan induk akan mengikuti induk; sisanya menjadi kelas khusus.
        <div class="mt-2"><button class="tombol-utama !py-1 !text-xs" data-aksi="hubWarisan">Ubah ke model ikut induk</button></div></div>`
    : '';
  const bebanKeg = p.master.rombel.flatMap((r) => bebanRombel(p, g, r.id));
  return `<div class="grid gap-3"><div class="grid gap-3 lg:grid-cols-[1fr_320px]"><div class="grid content-start gap-3"><div class="kartu p-4">
      <div class="flex flex-wrap items-center gap-2"><span class="lencana ${WARNA_JENIS[g.jenis].chip}">${esc(g.jenis)}</span><b>${esc(g.nama)}</b></div>
      <dl class="mt-3 grid grid-cols-[120px_1fr] gap-y-1.5 text-sm">
        <dt class="text-slate-500">Tanggal</dt><dd>${esc(rentang(g.mulai, g.selesai))}</dd>
        <dt class="text-slate-500">Hari berlaku</dt><dd>${esc(hariTeks(g) || 'setiap hari kerja')}</dd>
        <dt class="text-slate-500">Skema mingguan</dt><dd>${esc(pola ?? 'ikut induk')}</dd>
        ${g.catatan ? `<dt class="text-slate-500">Catatan</dt><dd>${esc(g.catatan)}</dd>` : ''}</dl>
      <div class="mt-3 flex flex-wrap gap-2"><button class="tombol" data-aksi="kegBuka" data-id="${esc(g.id)}" data-modal="1">Ubah info…</button>
        <button class="tombol" data-aksi="hubSalinBuka" title="Buat salinan kegiatan ini di tanggal lain beserta seluruh isinya">Salin ke tanggal lain…</button>
        <button class="tombol !text-red-600" data-aksi="hubHapus">Hapus kegiatan</button></div>
      ${panelSalin(g)}${lama}
      <div class="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        <button class="rounded-lg bg-amber-50 p-2 text-left hover:bg-amber-100" data-tab="kelas"><div class="text-xs text-amber-800">Jadwal sendiri</div><b>${khusus}</b></button>
        <button class="rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100" data-tab="kelas"><div class="text-xs text-slate-500">Jadwal reguler</div><b>${aktif.length - khusus}</b></button>
        <button class="rounded-lg bg-slate-50 p-2 text-left hover:bg-slate-100" data-tab="kelas"><div class="text-xs text-slate-500">Tidak di sekolah</div><b>${g.rombelTidakAktif.length}</b></button></div>
      <div class="mt-3 flex flex-wrap gap-2 text-xs"><button class="tombol !text-xs" data-tab="susun">Susun Otomatis untuk kegiatan ini →</button></div></div>
    ${aturanKegiatan(k, g)}${aturanGuruRuangKegiatan(k, g)}</div>${caraKerja()}</div>${renderAmpuan(k, bebanKeg, new Set(g.rombelTidakAktif))}</div>`;
}

/** Aturan guru dan ruang khusus kegiatan: aturan global bisa dimatikan selama kegiatan ini, dan aturan baru hanya berlaku di sini. */
function aturanGuruRuangKegiatan(k: Konteks, g: Kegiatan): string {
  const p = k.p;
  const kodeGuru = new Map(p.master.guru.map((x) => [x.id, x.kode]));
  const kodeRuang = new Map(p.master.ruang.map((x) => [x.id, x.kode]));
  const abaikan = new Set(g.aturanDiabaikan ?? []);
  const ringkas = (a: Proyek['aturan'][number]): string => {
    if (a.jenis === 'guruTidakTersedia') return `${esc(kodeGuru.get(a.guruId) ?? '?')} tidak tersedia ${esc(NAMA_HARI[a.hari] ?? '?')} ${a.jam.length ? `jam ${a.jam.join(', ')}` : 'sehari penuh'}`;
    if (a.jenis === 'guruRuang') return `${esc(kodeGuru.get(a.guruId) ?? '?')} hanya di ${esc(a.ruangIds.map((i) => kodeRuang.get(i) ?? '?').join(', ') || '—')}`;
    const sasaran = a.rombelId ? p.master.rombel.find((r) => r.id === a.rombelId)?.kode ?? '?' : `jurusan ${a.jurusan ?? '?'}`;
    return `${esc(sasaran)} tidak boleh di ${esc(a.ruangIds.map((i) => kodeRuang.get(i) ?? '?').join(', ') || '—')}`;
  };
  const global = p.aturan
    .filter((a) => a.jenis !== 'ruangTerlarang' || abaikan.has(a.id))
    .map((a) => `<label class="flex items-start gap-2 rounded-lg px-2 py-1 text-xs ${abaikan.has(a.id) ? 'bg-amber-50 text-slate-500 line-through' : 'bg-slate-50'}"><input type="checkbox" class="mt-0.5" data-aksi="aturanAbaikan" data-keg="${esc(g.id)}" data-id="${esc(a.id)}" ${abaikan.has(a.id) ? '' : 'checked'}><span class="min-w-0 flex-1">${ringkas(a)}${a.catatan ? ` <span class="text-slate-400">· ${esc(a.catatan)}</span>` : ''}</span></label>`)
    .join('');
  return `<div class="kartu p-4"><div class="text-base font-bold">Aturan khusus kegiatan ini</div>
    <div class="mt-0.5 text-xs text-slate-500">Aturan guru atau ruang yang hanya berlaku selama kegiatan ini (pemeriksa bentrok, seret jadwal, Susun Otomatis, dan AI). Pengaturan ruang dan aturan jurusan × ruang ada di tab <button class="underline" data-tab="ruang">Ruang</button>.</div>
    <div class="mt-2 space-y-2">${barisAturan(k, g.aturan ?? [], g.id) || '<div class="text-xs text-slate-400">Belum ada aturan khusus kegiatan ini.</div>'}</div>
    <div class="mt-2 flex flex-wrap gap-2">${tombolTambahAturan(g.id)}</div>
    <details class="mt-4 rounded-lg border border-slate-200 px-2 py-1.5" ${abaikan.size ? 'open' : ''}><summary class="cursor-pointer select-none text-sm font-semibold">Aturan guru dari Master Data${abaikan.size ? ` <span class="lencana bg-amber-100 text-amber-800">${abaikan.size} dimatikan</span>` : ''}</summary>
      <div class="mt-1 text-xs text-slate-500">Centang = berlaku di kegiatan ini. Hilangkan centang untuk mengabaikan aturan itu selama kegiatan ini saja.</div>
      <div class="mt-2 max-h-72 space-y-1 overflow-auto">${global || '<div class="text-xs text-slate-400">Belum ada aturan guru di Master Data.</div>'}</div></details></div>`;
}

/** Kartu tugas mengawas: tersembunyi di balik centang, supaya kegiatan biasa (non-ujian) tidak menampilkannya. */
function aturanKegiatan(k: Konteks, g: Kegiatan): string {
  const p = k.p;
  const kodeRuang = new Map(p.master.ruang.map((r) => [r.id, r.kode]));
  const guru = new Map(p.master.guru.map((x) => [x.id, x]));
  const ada = (g.pengawas?.length ?? 0) > 0;
  const aktif = ada || !!g.pakaiPengawas;
  const cek = `<label class="flex items-start gap-2 text-sm"><input type="checkbox" class="mt-0.5" data-aksi="pakaiPengawas" data-keg="${esc(g.id)}" ${aktif ? 'checked' : ''} ${ada ? 'disabled' : ''}>
      <span><b>Kegiatan ini memakai pengawas</b><br><span class="text-xs text-slate-500">${ada ? 'Sudah ada tugas mengawas; hapus semua tugas untuk menyembunyikan bagian ini.' : 'Centang untuk mencatat guru yang mengawas (mis. ujian) agar tidak dijadwalkan mengajar pada jam itu.'}</span></span></label>`;
  if (!aktif) return `<div class="kartu p-4">${cek}</div>`;
  const tugas = [...(g.pengawas ?? [])].sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.mulai.localeCompare(b.mulai));
  const perTanggal = new Map<string, typeof tugas>();
  for (const t of tugas) perTanggal.set(t.tanggal, [...(perTanggal.get(t.tanggal) ?? []), t]);
  const daftarTugas = [...perTanggal]
    .map(([t, l]) => `<details class="rounded-lg border border-slate-200"><summary class="cursor-pointer px-2 py-1 text-xs font-semibold">${esc(NAMA_HARI[hariPekan(t)] ?? '')}, ${esc(tgl(t))} · ${l.length} tugas</summary>
        <div class="max-h-48 overflow-auto border-t border-slate-100 px-2 py-1 text-xs">${l
          .map((x) => `<div class="flex items-center gap-2 py-0.5"><span class="w-24 shrink-0 font-mono text-slate-500">${esc(x.mulai)}–${esc(x.selesai)}</span><span class="min-w-0 flex-1 truncate">${esc(guru.get(x.guruId)?.kode ?? '?')} · ${esc(guru.get(x.guruId)?.nama ?? '')}${x.ruangId ? ` · ${esc(kodeRuang.get(x.ruangId) ?? '')}` : ''}</span><button class="text-red-600 hover:underline" data-aksi="pawasHapus" data-keg="${esc(g.id)}" data-id="${esc(x.id)}">hapus</button></div>`)
          .join('')}</div></details>`)
    .join('');
  const guruOpsi = [...p.master.guru].sort((a, b) => a.nama.localeCompare(b.nama)).map((x) => `<option value="${esc(x.id)}">${esc(x.kode)} · ${esc(x.nama)}</option>`).join('');
  return `<div class="kartu p-4">${cek}
    <div class="mt-3 text-sm font-semibold">Tugas mengawas</div>
    <div class="text-xs text-slate-500">Guru yang mengawas tidak boleh dijadwalkan mengajar pada JP yang beririsan dengan waktu tugasnya (menurut skema jam hari itu).</div>
    <div class="mt-2 grid gap-1.5">${daftarTugas || '<div class="text-xs text-slate-400">Belum ada tugas mengawas.</div>'}</div>
    <div class="mt-2 flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2 text-xs" id="formPawas">
      <label>Guru<br><select id="pwGuru" class="isian !text-xs"><option value="">Pilih…</option>${guruOpsi}</select></label>
      <label>Tanggal<br><input id="pwTgl" type="date" class="isian !text-xs" min="${esc(g.mulai)}" max="${esc(g.selesai)}" value="${esc(g.mulai)}"></label>
      <label>Mulai<br><input id="pwMulai" type="time" class="isian !text-xs" value="07:30"></label>
      <label>Selesai<br><input id="pwSelesai" type="time" class="isian !text-xs" value="09:30"></label>
      <button class="tombol-utama !py-1 !text-xs" data-aksi="pawasTambah" data-keg="${esc(g.id)}">Tambah tugas</button></div></div>`;
}

// ------------------------------------------------------------------ sub-tab Kelas

function kelasInduk(k: Konteks, sem: Semester | undefined): string {
  const p = k.p;
  const tdk = new Set(sem?.rombelTidakAktif ?? []);
  const reg = versiSemester(p, sem);
  const rb = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  const beban = bebanInduk(p, sem);
  const alasanOpsi = daftarAlasan(p);
  const data = `data-sem="${esc(sem?.id ?? '')}"`;
  const baris = (r: Rombel) => {
    const off = tdk.has(r.id);
    const jp = jpRombel(beban.filter((b) => b.rombelId === r.id));
    const slot = reg?.slots.filter((s) => rb.get(s.bebanId) === r.id).length ?? 0;
    return `<tr class="border-t border-slate-100"><td class="px-2 py-1.5 font-medium">${namaKelas(k.p, r.kode)}</td>
      <td class="px-2 py-1.5"><div class="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">${segmen(!off, 'Aktif', 'kelasInduk', r.id, 'aktif')}${segmen(off, 'Tidak di sekolah', 'kelasInduk', r.id, 'off')}</div></td>
      <td class="px-2 py-1.5 text-xs text-slate-500">${off ? (sem ? pilihAlasan(r, sem.alasanKelas?.[r.id], sem.keteranganTingkat?.[r.tingkat], alasanOpsi, data) : '—') : `${slot} dari ${jp} JP terjadwal`}</td></tr>`;
  };
  // alasan bawaan tingkat (isian yang sama dengan di sub-tab Info semester)
  const alasan = (t: string, rs: Rombel[]) => {
    if (!sem || !rs.some((r) => tdk.has(r.id))) return '';
    const v0 = sem.keteranganTingkat?.[t as 'X' | 'XI' | 'XII'] ?? { kode: '', nama: '' };
    return `<div class="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-xs"><span class="font-semibold text-slate-600">Alasan bawaan kelas ${esc(t)} tidak di sekolah</span>
      <label class="block w-44"><span class="mb-0.5 block text-[11px] text-slate-500">Kode (tampil di kotak jadwal)</span><input class="isian !w-full !py-0.5 !text-xs" maxlength="6" value="${esc(v0.kode)}" placeholder="Kode" aria-label="Kode alasan kelas ${esc(t)}" data-aksi="semKet" ${data} data-tkt="${esc(t)}" data-f="kode"></label>
      <label class="block min-w-[12rem] flex-1"><span class="mb-0.5 block text-[11px] text-slate-500">Nama lengkap</span><input class="isian !py-0.5 !text-xs w-full" value="${esc(v0.nama)}" placeholder="Nama alasan" aria-label="Nama alasan kelas ${esc(t)}" data-aksi="semKet" ${data} data-tkt="${esc(t)}" data-f="nama"></label>
      <span class="text-slate-400">Contoh: kode PKL, nama Praktik Kerja Lapangan. Dipakai kelas yang pilihannya "Bawaan tingkat".</span></div>`;
  };
  return `<div class="kartu p-3"><div class="mb-2 text-sm text-slate-600">Kelas yang tidak aktif sepanjang semester di luar kegiatan (mis. PKL). Tiap kegiatan punya daftar kelasnya sendiri.</div>
    ${tabelKelas(k, baris, undefined, alasan)}</div>`;
}

function segmen(aktif: boolean, label: string, aksi: string, id: string, st: string, judul = '', warnaAktif = 'bg-slate-900'): string {
  return `<button class="rounded-md px-2 py-0.5 font-medium ${aktif ? `${warnaAktif} text-white` : 'text-slate-600 hover:bg-slate-100'}" data-aksi="${aksi}" data-id="${esc(id)}" data-st="${st}" title="${esc(judul)}">${label}</button>`;
}

function tabelKelas(k: Konteks, baris: (r: Rombel) => string, aksiGrup?: (ids: string[], judul: string) => string, ekstra?: (tingkat: string, rs: Rombel[]) => string): string {
  const daftar = urutRombel(k.p);
  return urutTingkat
    .map((t) => {
      const rs = daftar.filter((r) => r.tingkat === t);
      if (!rs.length) return '';
      return `<div class="mb-3"><div class="mb-1 flex flex-wrap items-center gap-2"><span class="text-xs font-bold tracking-wide text-slate-500">TINGKAT ${t}</span>${aksiGrup ? aksiGrup(rs.map((r) => r.id), t) : ''}</div>
        <div class="overflow-x-auto rounded-lg border border-slate-200"><table class="w-full text-sm"><tbody>${rs.map(baris).join('')}</tbody></table></div>${ekstra ? ekstra(t, rs) : ''}</div>`;
    })
    .join('');
}

/** Alasan terdekat sebelumnya untuk tingkat ini (kegiatan lain yang lebih awal, lalu semester): jadi isian awal supaya tidak mengetik ulang. */
function alasanSebelumnya(p: Proyek, g: Kegiatan, tingkat: 'X' | 'XI' | 'XII'): { kode: string; nama: string } | undefined {
  const lain = p.kalender
    .filter((x) => x.id !== g.id && !x.agenda && x.jenis !== 'libur' && x.keteranganTingkat?.[tingkat])
    .sort((a, b) => (a.mulai < g.mulai ? 1 : 0) - (b.mulai < g.mulai ? 1 : 0) || b.mulai.localeCompare(a.mulai));
  return lain[0]?.keteranganTingkat?.[tingkat] ?? semesterKegiatan(p, g)?.keteranganTingkat?.[tingkat];
}

/** Kelas yang baru dijadikan "tidak di sekolah": tingkatnya yang belum punya alasan mengikuti alasan sebelumnya. */
function isiAlasanAwal(p: Proyek, g: Kegiatan, rombelIds: string[]): void {
  for (const id of rombelIds) {
    const r = p.master.rombel.find((x) => x.id === id);
    if (!r || !g.rombelTidakAktif.includes(id) || g.keteranganTingkat?.[r.tingkat]) continue;
    const dulu = alasanSebelumnya(p, g, r.tingkat);
    if (dulu) g.keteranganTingkat = { ...(g.keteranganTingkat ?? {}), [r.tingkat]: { ...dulu } };
  }
}

/**
 * Semua alasan tidak di sekolah yang pernah dipakai (semester, kegiatan, per kelas): pilihan siap pakai, tanpa mengetik ulang.
 * Hanya yang lengkap: "Alasan lain" yang baru separuh diisi tidak boleh dianggap pilihan jadi, nanti kolom isiannya hilang.
 */
function daftarAlasan(p: Proyek): { kode: string; nama: string }[] {
  const semua = [
    ...(p.semesters ?? []).flatMap((s) => [...Object.values(s.keteranganTingkat ?? {}), ...Object.values(s.alasanKelas ?? {})]),
    ...p.kalender.flatMap((g) => [...Object.values(g.keteranganTingkat ?? {}), ...Object.values(g.alasanKelas ?? {})]),
  ].filter((a): a is { kode: string; nama: string } => !!a?.kode && !!a.nama);
  const peta = new Map(semua.map((a) => [`${a.kode}|${a.nama}`, a]));
  return [...peta.values()].sort((x, y) => x.kode.localeCompare(y.kode));
}

/** Alasan bawaan kelas (bila tidak diatur per kelas): tingkat di kegiatan ini, lalu semester. */
function alasanBawaan(p: Proyek, g: Kegiatan, r: Rombel): { kode: string; nama: string } | undefined {
  const sem = semesterKegiatan(p, g);
  return g.keteranganTingkat?.[r.tingkat] ?? sem?.alasanKelas?.[r.id] ?? sem?.keteranganTingkat?.[r.tingkat];
}

/** Ruang Utama kelas pada lapisan kegiatan ini (warisan induk ikut terhitung). */
function ruangUtamaKegiatan(p: Proyek, g: Kegiatan, rombelId: string): string {
  return [...(selesaikanAkses(p, semesterKegiatan(p, g), g).sel.get(rombelId) ?? [])].find(([, st]) => st === 'utama')?.[0] ?? '';
}

/** Pilihan alasan "tidak di sekolah" untuk satu kelas (periode induk maupun kegiatan). `data` = atribut pemilik (kegiatan atau semester). */
function pilihAlasan(r: Rombel, sendiri: { kode: string; nama: string } | undefined, bawaan: { kode: string; nama: string } | undefined, alasanOpsi: { kode: string; nama: string }[], data: string): string {
  const kunci = sendiri ? `${sendiri.kode}|${sendiri.nama}` : '';
  const dikenal = !sendiri || alasanOpsi.some((a) => `${a.kode}|${a.nama}` === kunci);
  const pilih = `<select class="isian !w-auto !py-0.5 !text-xs ${sendiri ? '!border-amber-400 !bg-amber-50' : ''}" data-aksi="alasanKelas" ${data} data-id="${esc(r.id)}" title="Alasan ${esc(r.kode)} tidak di sekolah (tampil di halaman publik)">
        <option value="" ${sendiri ? '' : 'selected'}>Bawaan tingkat${bawaan ? `: kode ${esc(bawaan.kode)} (${esc(bawaan.nama)})` : ' (belum diisi)'}</option>
        ${alasanOpsi.map((a) => `<option value="${esc(`${a.kode}|${a.nama}`)}" ${sendiri && dikenal && kunci === `${a.kode}|${a.nama}` ? 'selected' : ''}>${esc(a.kode)} · ${esc(a.nama)}</option>`).join('')}
        <option value="*" ${sendiri && !dikenal ? 'selected' : ''}>+ Alasan lain…</option></select>`;
  const isian = sendiri && !dikenal
    ? ` <input class="isian !w-16 !py-0.5 !text-xs" maxlength="6" placeholder="Kode" value="${esc(sendiri.kode)}" data-aksi="alasanKelasIsi" ${data} data-id="${esc(r.id)}" data-f="kode"><input class="isian !w-48 !py-0.5 !text-xs" placeholder="Nama alasan" value="${esc(sendiri.nama)}" data-aksi="alasanKelasIsi" ${data} data-id="${esc(r.id)}" data-f="nama">`
    : '';
  return `${pilih}${isian}`;
}

function kelasKegiatan(k: Konteks, g: Kegiatan): string {
  const p = k.p;
  const warisan = modelWarisan(g);
  const v = versiDari(p, g.versiId);
  const rb = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  const tanpa = new Set(g.rombelTanpaRuang ?? []);
  const ds = new Set(g.rombelDiSekolah ?? []);
  const aktif = p.master.rombel.filter((r) => !g.rombelTidakAktif.includes(r.id) && !ds.has(r.id));
  const nSendiri = aktif.filter((r) => terdampak(g, r.id)).length;
  const ringkas = `${warisan ? `<span class="lencana bg-amber-100 text-amber-800">${nSendiri} jadwal sendiri</span> <span class="lencana bg-slate-100 text-slate-700">${aktif.length - nSendiri} jadwal reguler</span> ` : ''}${ds.size ? `<span class="lencana bg-teal-100 text-teal-800">${ds.size} kegiatan di sekolah</span> ` : ''}<span class="lencana bg-slate-100 text-slate-700">${g.rombelTidakAktif.length} tidak di sekolah</span>`;
  const alasanOpsi = daftarAlasan(p);
  const ruangOpsi = p.master.ruang.filter(ruangDijadwalkan);
  const baris = (r: Rombel) => {
    const off = g.rombelTidakAktif.includes(r.id);
    const sekolah = !off && ds.has(r.id);
    const khusus = terdampak(g, r.id);
    const st = off ? 'off' : sekolah ? 'sekolah' : khusus ? 'khusus' : 'induk';
    const slotK = v?.slots.filter((s) => rb.get(s.bebanId) === r.id).length ?? 0;
    const jpBeban = jpRombel(k.turunan.beban.filter((b) => b.rombelId === r.id));
    const segSekolah = segmen(st === 'sekolah', 'Kegiatan', 'kelasSet', r.id, 'sekolah', `Di sekolah mengikuti ${g.nama} tanpa pelajaran: tampil "${g.nama} · ruang"`, 'bg-teal-700');
    const segOff = segmen(st === 'off', 'Tidak di sekolah', 'kelasSet', r.id, 'off', 'Tidak belajar di sekolah selama kegiatan (PKL, PJJ, ujian di tempat lain); alasan bisa dipilih per kelas', 'bg-amber-700');
    const tombol = warisan
      ? `${segmen(st === 'induk', 'Jadwal reguler', 'kelasSet', r.id, 'induk', 'Mengikuti jadwal dan beban induk (semester)')}${segmen(st === 'khusus', 'Jadwal sendiri', 'kelasSet', r.id, 'khusus', 'Jadwal dan beban khusus kegiatan ini; mula-mula disalin dari induk. Otomatis terpilih saat Anda mengubah jadwal kelas ini dari kegiatan.')}${segSekolah}${segOff}`
      : `${segmen(st === 'khusus' || st === 'induk', 'Aktif', 'kelasSet', r.id, 'khusus')}${segSekolah}${segOff}`;
    let ket: string;
    if (off) {
      ket = pilihAlasan(r, g.alasanKelas?.[r.id], alasanBawaan(p, g, r), alasanOpsi, `data-keg="${esc(g.id)}"`);
    } else if (sekolah) {
      const utama = tanpa.has(r.id) ? '' : ruangUtamaKegiatan(p, g, r.id);
      const kode = p.master.ruang.find((u) => u.id === utama)?.kode;
      ket = `<span class="lencana bg-teal-100 text-teal-900">${esc(kode ? `${g.nama} · ${kode}` : g.nama)}</span>
        <select class="isian !ml-1 !w-auto !py-0.5 !text-xs" data-aksi="ruangKegiatanKelas" data-keg="${esc(g.id)}" data-id="${esc(r.id)}" title="Ruang ${esc(r.kode)} selama kegiatan = Ruang utama di sub-tab Ruang (satu pengaturan yang sama)">
          <option value="">tanpa ruang</option>${ruangOpsi.map((u) => `<option value="${esc(u.id)}" ${u.id === utama ? 'selected' : ''}>${esc(u.kode)}</option>`).join('')}</select>`;
    } else ket = khusus ? `${slotK} slot di jadwal sendiri · beban ${jpBeban} JP` : 'memakai jadwal reguler (induk)';
    const aksiLain = warisan && khusus && !off && !sekolah
      ? `<button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="kelasSet" data-id="${esc(r.id)}" data-st="kosong" title="Kosongkan jadwal khusus kelas ini (beban tetap)">Kosongkan</button>
         <button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="kelasGrid" data-id="${esc(r.id)}">Buka grid</button>`
      : '';
    const cekTanpa = off || sekolah ? '' : `<label class="flex items-center gap-1 whitespace-nowrap text-xs text-slate-600" title="Belajar tanpa ruang (mis. daring): jadwalnya tidak dilaporkan belum punya ruang"><input type="checkbox" data-aksi="tanpaRuangKelas" data-keg="${esc(g.id)}" data-id="${esc(r.id)}" ${tanpa.has(r.id) ? 'checked' : ''}>tanpa ruang</label>`;
    const latar = sekolah ? 'bg-teal-50/60' : khusus && !off ? 'bg-amber-50/60' : '';
    return `<tr class="border-t border-slate-100 ${latar}"><td class="w-28 px-2 py-1.5 font-medium">${namaKelas(k.p, r.kode)}</td>
      <td class="px-2 py-1.5"><div class="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">${tombol}</div></td>
      <td class="px-2 py-1.5 text-xs text-slate-500">${ket}</td><td class="px-2 py-1.5">${cekTanpa}</td><td class="whitespace-nowrap px-2 py-1.5 text-right">${aksiLain}</td></tr>`;
  };
  const grup = (ids: string[], t: string) =>
    `<span class="text-[11px] text-slate-400">semua ${t}:</span>${warisan ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="kelasGrup" data-ids="${esc(ids.join(','))}" data-st="induk">jadwal reguler</button><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="kelasGrup" data-ids="${esc(ids.join(','))}" data-st="khusus">jadwal sendiri</button>` : ''}<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="kelasGrup" data-ids="${esc(ids.join(','))}" data-st="sekolah">kegiatan</button><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="kelasGrup" data-ids="${esc(ids.join(','))}" data-st="off">tidak di sekolah</button>`;
  // alasan bawaan tingkat: muncul hanya bila ada kelas tingkat itu yang tidak di sekolah; kelas bisa memilih alasan sendiri
  const alasan = (t: string, rs: Rombel[]) => {
    if (!rs.some((r) => g.rombelTidakAktif.includes(r.id))) return '';
    const tkt = t as 'X' | 'XI' | 'XII';
    const v0 = g.keteranganTingkat?.[tkt] ?? { kode: '', nama: '' };
    const saran = alasanSebelumnya(p, g, tkt) ?? { kode: g.jenis, nama: g.nama };
    return `<div class="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-xs"><span class="font-semibold text-slate-600">Alasan bawaan kelas ${esc(t)} tidak di sekolah</span>
      <label class="block w-44"><span class="mb-0.5 block text-[11px] text-slate-500">Kode (tampil di kotak jadwal)</span><input class="isian !w-full !py-0.5 !text-xs" maxlength="6" value="${esc(v0.kode)}" placeholder="${esc(saran.kode)}" aria-label="Kode alasan kelas ${esc(t)}" data-aksi="kegKet" data-keg="${esc(g.id)}" data-tkt="${esc(t)}" data-f="kode"></label>
      <label class="block min-w-[12rem] flex-1"><span class="mb-0.5 block text-[11px] text-slate-500">Nama lengkap</span><input class="isian !py-0.5 !text-xs w-full" value="${esc(v0.nama)}" placeholder="${esc(saran.nama)}" aria-label="Nama alasan kelas ${esc(t)}" data-aksi="kegKet" data-keg="${esc(g.id)}" data-tkt="${esc(t)}" data-f="nama"></label>
      <span class="text-slate-400">dipakai kelas yang alasannya "Bawaan tingkat"; kosong = isian di samping</span></div>`;
  };
  const ket = warisan
    ? 'Tiap kelas memakai <b>jadwal reguler</b> (ikut induk), <b>jadwal sendiri</b> untuk kegiatan ini, <b>Kegiatan</b> (di sekolah tanpa pelajaran, mis. classmeet atau rapor: tampil "nama kegiatan · ruang"), atau <b>tidak di sekolah</b> (PKL, PJJ, ujian di tempat lain) dengan alasan yang bisa dipilih per kelas. Kelas yang dijadikan jadwal sendiri mula-mula mendapat salinan jadwal induknya.'
    : 'Data lama: semua kelas aktif memakai jadwal kegiatan ini. Ubah ke model ikut induk di sub-tab Info.';
  return `<div class="kartu p-3"><div class="mb-2 text-sm text-slate-600">${ket}</div><div class="mb-3 flex flex-wrap gap-1.5">${ringkas}</div>${tabelKelas(k, baris, grup, alasan)}</div>`;
}

// ------------------------------------------------------------------ tampilan

const SUB: { id: Tab; label: string }[] = [
  { id: 'info', label: 'Info' },
  { id: 'kelas', label: 'Kelas' },
  { id: 'ruang', label: 'Ruang' },
  { id: 'beban', label: 'Beban' },
  { id: 'grid', label: 'Grid jadwal' },
];

export function renderHub(k: Konteks): string {
  const p = k.p;
  const g = kegiatanFokus(p, k.ui.fokus);
  const sem = semesterFokus(p, k.ui.fokus);
  const tab = SUB.some((x) => x.id === k.ui.tab) ? k.ui.tab : 'grid';
  const judul = g
    ? `<span class="lencana ${WARNA_JENIS[g.jenis].chip}">${esc(g.jenis)}</span> <b>${esc(g.nama)}</b> <span class="text-sm text-slate-500">${esc(rentang(g.mulai, g.selesai))}${g.hariBerlaku?.length ? ` · ${esc(hariTeks(g))}` : ''} · induk: ${esc(semesterKegiatan(p, g)?.nama ?? '—')}</span>`
    : `<span class="lencana bg-slate-200 text-slate-700">INDUK</span> <b>${esc(sem?.nama ?? 'Jadwal induk')}</b> <span class="text-sm text-slate-500">jadwal reguler${sem ? ` · ${esc(rentang(sem.mulai, sem.selesai))}` : ''}</span>`;
  const isi =
    tab === 'info' ? (g ? infoKegiatan(k, g) : infoInduk(k, sem))
    : tab === 'kelas' ? (g ? kelasKegiatan(k, g) : kelasInduk(k, sem))
    : tab === 'ruang' ? ruangTab(k, g, g ? semesterKegiatan(p, g) : sem)
    : tab === 'beban' ? renderBeban(k)
    : renderGrid(k) + renderModal(k);
  const nDs = k.turunan.rombelDiSekolah.size;
  const tdk = k.turunan.rombelTidakAktif.size - nDs;
  const buka = k.ui.pohonTutup ? '<button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="pohonTutup" title="Tampilkan daftar periode">☰ Periode</button>' : '';
  return `<div class="flex flex-col items-start gap-3 lg:flex-row">
    ${k.ui.pohonTutup ? '' : `<aside class="kartu w-full shrink-0 p-2 lg:sticky lg:top-[108px] lg:max-h-[calc(100vh-124px)] lg:w-64 lg:overflow-y-auto">${pohon(k)}</aside>`}
    <section class="w-full min-w-0 flex-1">
      <div class="mb-2 flex flex-wrap items-center gap-2">${buka}${judul}${nDs ? `<span class="lencana bg-teal-100 text-teal-900">${nDs} kelas kegiatan di sekolah</span>` : ''}${tdk ? `<span class="lencana bg-amber-100 text-amber-900">${tdk} kelas tidak di sekolah</span>` : ''}</div>
      <div class="mb-3 flex gap-1 border-b border-slate-200">${SUB.map((x) => `<button data-tab="${x.id}" class="-mb-px border-b-2 px-3 py-1.5 text-sm font-medium ${x.id === tab ? 'border-navy-600 text-navy-600' : 'border-transparent text-slate-500 hover:text-slate-800'}">${x.label}</button>`).join('')}</div>
      ${isi}</section></div>`;
}

/** Tab Jadwal Berlangsung: pratinjau halaman publik dari draf, dengan waktu perubahan terakhir dan status Terapkan. */
export function renderLangsung(k: Konteks): string {
  // isi = halaman publik yang sama, dibangun dari draf (bingkai dipasang app sesudah menggambar: ui/pratinjau.ts)
  return bilahPratinjau(k.p);
}

// ------------------------------------------------------------------ aksi

function aturKelas(p: Proyek, g: Kegiatan, rombelId: string, st: string): void {
  const tdk = new Set(g.rombelTidakAktif);
  // status Kegiatan (di sekolah tanpa pelajaran) berdiri sendiri; status lain melepasnya
  const ds = new Set(g.rombelDiSekolah ?? []);
  if (st === 'sekolah') ds.add(rombelId);
  else if (st !== 'kosong') ds.delete(rombelId);
  if (ds.size) g.rombelDiSekolah = [...ds];
  else delete g.rombelDiSekolah;
  if (st === 'sekolah') {
    tdk.delete(rombelId);
    g.rombelTidakAktif = [...tdk];
    return;
  }
  if (st !== 'off' && g.alasanKelas?.[rombelId]) {
    delete g.alasanKelas[rombelId];
    if (!Object.keys(g.alasanKelas).length) delete g.alasanKelas;
  }
  if (st === 'off') {
    tdk.add(rombelId);
    g.rombelTidakAktif = [...tdk];
    return;
  }
  tdk.delete(rombelId);
  g.rombelTidakAktif = [...tdk];
  if (!modelWarisan(g)) return;
  if (st === 'induk') ikutInduk(p, g, rombelId);
  else if (st === 'khusus') jadikanTerdampak(p, g, rombelId, true);
  else if (st === 'kosong') {
    if (!terdampak(g, rombelId)) jadikanTerdampak(p, g, rombelId, false);
    else {
      const v = versiDari(p, g.versiId);
      const rb = new Map(p.beban.map((b) => [b.id, b.rombelId]));
      if (v) v.slots = v.slots.filter((s) => rb.get(s.bebanId) !== rombelId);
    }
  }
}

/** Ada isian khusus (slot/beban) yang akan hilang bila rombel dikembalikan ke induk. */
function adaIsianKhusus(p: Proyek, g: Kegiatan, rombelId: string): boolean {
  if (!terdampak(g, rombelId)) return false;
  const v = versiDari(p, g.versiId);
  const rb = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  return (v?.slots.some((s) => rb.get(s.bebanId) === rombelId) ?? false) || p.beban.some((b) => b.versiId === g.versiId && b.rombelId === rombelId);
}

export function klikHub(k: Konteks, el: HTMLElement): boolean {
  if (klikRuang(k, el) || klikAmpuan(k, el)) return true;
  const d = el.dataset;
  const p = k.p;
  const g = kegiatanFokus(p, k.ui.fokus);
  switch (d.aksi) {
    case 'pratinjauLebar':
      aturLebarPratinjau(d.v as LebarPratinjau);
      k.gambar();
      return true;
    case 'simpul':
      bukaSimpul(k, d.fokus ?? fokusBawaan(p));
      return true;
    case 'hubKegBaru': {
      const s = daftarSemester(p).find((x) => x.id === d.sem);
      const hariIni = isoLokal(new Date());
      bukaDlgKegiatan(k, { tgl: s?.mulai && s.selesai && !dalamRentang(hariIni, s.mulai, s.selesai) ? s.mulai : hariIni });
      return true;
    }
    case 'semTutup': {
      const id = d.id ?? '_';
      const fokusDi = daftarKegiatan(p).some((g) => g.id === k.ui.fokus && (semesterKegiatan(p, g)?.id ?? '_') === id);
      if (semesterTerlipat(k, id, fokusDi)) {
        k.ui.tutup.delete(id);
        k.ui.buka.add(id);
      } else {
        k.ui.buka.delete(id);
        k.ui.tutup.add(id);
      }
      k.gambar();
      return true;
    }
    case 'pohonTutup':
      k.ui.pohonTutup = !k.ui.pohonTutup;
      k.gambar();
      return true;
    case 'pekanIni':
      k.ui.tanggal = isoLokal(new Date());
      k.gambar();
      return true;
    case 'semBaru': {
      let id = '';
      k.ubah((x) => void (id = tambahSemester(x).id));
      bukaSimpul(k, fokusSemester(id), 'info');
      k.lapor('Semester baru dibuat. Isi nama dan tanggalnya, lalu salin beban dari semester lain bila perlu.');
      return true;
    }
    case 'semHapus': {
      const s = daftarSemester(p).find((x) => x.id === d.sem);
      if (!s || daftarSemester(p).length < 2) return true;
      if (!confirm(`Hapus semester “${s.nama}” beserta jadwal reguler dan bebannya? Kegiatan di dalamnya pindah ke semester lain menurut tanggalnya.`)) return true;
      k.ubah((x) => void hapusSemester(x, s.id));
      bukaSimpul(k, fokusBawaan(k.p), 'info');
      return true;
    }
    case 'semSalinBeban': {
      const tujuan = daftarSemester(p).find((x) => x.id === d.sem);
      const dari = daftarSemester(p).find((x) => x.id === (document.getElementById('semSalinDari') as HTMLSelectElement | null)?.value);
      if (!tujuan || !dari) return true;
      k.ubah((x) => void salinBebanSemester(x, dari.id, tujuan.id));
      k.lapor(`Beban disalin dari ${dari.nama}.`);
      return true;
    }
    case 'pawasHapus':
      k.ubah((x) => {
        const kg = x.kalender.find((y) => y.id === d.keg);
        if (!kg) return;
        kg.pengawas = (kg.pengawas ?? []).filter((y) => y.id !== d.id);
        if (!kg.pengawas.length) delete kg.pengawas;
      });
      return true;
    case 'pawasTambah': {
      const nilai = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value ?? '';
      const t = { guruId: nilai('pwGuru'), tanggal: nilai('pwTgl'), mulai: nilai('pwMulai'), selesai: nilai('pwSelesai') };
      if (!t.guruId || !t.tanggal || !t.mulai || !t.selesai) {
        k.lapor('Lengkapi guru, tanggal, dan waktu mengawas.');
        return true;
      }
      if (t.mulai >= t.selesai) {
        k.lapor('Waktu selesai harus setelah waktu mulai.');
        return true;
      }
      k.ubah((x) => {
        const kg = x.kalender.find((y) => y.id === d.keg);
        if (kg) kg.pengawas = [...(kg.pengawas ?? []), { id: `pw${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, ...t }];
      });
      return true;
    }
    case 'hubDataset':
      k.ui.masterTab = 'data';
      k.ke('master');
      return true;
    case 'hubPola':
      k.ui.skemaSub = 'pola';
      k.ke('skema');
      return true;
    case 'hubSalinBuka': {
      if (!g) return true;
      const lama = Math.round((Date.parse(g.selesai) - Date.parse(g.mulai)) / 86_400_000);
      const mulai = tambahHari(g.mulai, 1);
      salinKeg = { id: g.id, mulai, selesai: tambahHari(mulai, lama), nama: g.nama, galat: '' };
      k.gambar();
      return true;
    }
    case 'hubSalinTutup':
      salinKeg = null;
      k.gambar();
      return true;
    case 'hubSalin': {
      if (!g || !salinKeg) return true;
      const isi = salinKeg;
      let hasil: ReturnType<typeof salinKegiatan> | undefined;
      try {
        // diuji dulu pada salinan agar galat tidak meninggalkan langkah kosong di riwayat Urungkan
        salinKegiatan(structuredClone(p), g.id, { mulai: isi.mulai, selesai: isi.selesai, nama: isi.nama });
      } catch (e) {
        isi.galat = e instanceof Error ? e.message : String(e);
        k.gambar();
        return true;
      }
      k.ubah((x) => {
        hasil = salinKegiatan(x, g.id, { mulai: isi.mulai, selesai: isi.selesai, nama: isi.nama });
      });
      salinKeg = null;
      if (hasil) {
        bukaSimpul(k, hasil.kegiatan.id, 'info');
        k.lapor(`Kegiatan disalin ke ${hasil.kegiatan.mulai}${hasil.peringatan.length ? `. ${hasil.peringatan.join(' ')}` : '.'}`);
      }
      return true;
    }
    case 'hubHapus':
      if (!g || !confirm(`Hapus kegiatan “${g.nama}” beserta jadwal dan beban khususnya?`)) return true;
      k.ui.fokus = fokusBawaan(p);
      k.ubah((x) => {
        x.kalender = x.kalender.filter((y) => y.id !== g.id);
        const dipakai = new Set(x.kalender.map((y) => y.versiId));
        if (g.versiId && !dipakai.has(g.versiId) && x.versi.find((v) => v.id === g.versiId)?.jenis !== 'reguler') {
          x.versi = x.versi.filter((v) => v.id !== g.versiId);
          x.beban = x.beban.filter((b) => b.versiId !== g.versiId);
        }
        if (x.periodeAktifId === g.id) delete x.periodeAktifId;
      });
      k.ke('info');
      return true;
    case 'hubWarisan': {
      if (!g) return true;
      let h = { terdampak: [] as string[], ikut: [] as string[] };
      k.ubah((x) => {
        const gx = x.kalender.find((y) => y.id === g.id);
        if (gx) h = jadikanWarisan(x, gx);
      });
      k.lapor(`Diubah: ${h.terdampak.length} kelas khusus, ${h.ikut.length} kelas ikut induk.`);
      return true;
    }
    case 'kelasSet': {
      if (!g) return true;
      const id = d.id ?? '';
      const kode = p.master.rombel.find((r) => r.id === id)?.kode ?? id;
      if (d.st === 'induk' && adaIsianKhusus(p, g, id) && !confirm(`Jadwal dan beban khusus ${kode} pada kegiatan ini akan dihapus, lalu ${kode} mengikuti induk. Lanjutkan?`)) return true;
      if (d.st === 'kosong' && !confirm(`Kosongkan jadwal khusus ${kode} pada kegiatan ini? Bebannya tetap.`)) return true;
      k.ubah((x) => {
        const gx = x.kalender.find((y) => y.id === g.id);
        if (gx) {
          aturKelas(x, gx, id, d.st ?? '');
          if (d.st === 'off') isiAlasanAwal(x, gx, [id]);
        }
      });
      return true;
    }
    case 'kelasGrup': {
      if (!g) return true;
      const ids = (d.ids ?? '').split(',').filter(Boolean);
      if (d.st === 'induk' && ids.some((id) => adaIsianKhusus(p, g, id)) && !confirm('Jadwal dan beban khusus kelas-kelas ini pada kegiatan ini akan dihapus. Lanjutkan?')) return true;
      k.ubah((x) => {
        const gx = x.kalender.find((y) => y.id === g.id);
        if (gx) {
          for (const id of ids) aturKelas(x, gx, id, d.st ?? '');
          if (d.st === 'off') isiAlasanAwal(x, gx, ids);
        }
      });
      return true;
    }
    case 'kelasGrid':
      k.ui.mode = 'rombel';
      k.ui.tata = 'hari';
      k.ui.entitasId = d.id ?? k.ui.entitasId;
      k.ke('grid');
      return true;
    case 'kelasInduk': {
      const id = d.id ?? '';
      const semId = semesterFokus(p, k.ui.fokus)?.id;
      k.ubah((x) => {
        const sem = pastikanSemester(x, semId);
        const s = new Set(sem.rombelTidakAktif);
        if (d.st === 'off') s.add(id);
        else {
          s.delete(id);
          delete sem.alasanKelas?.[id];
          if (sem.alasanKelas && !Object.keys(sem.alasanKelas).length) delete sem.alasanKelas;
        }
        sem.rombelTidakAktif = [...s];
      });
      return true;
    }
  }
  return false;
}

export function ubahHub(k: Konteks, el: HTMLInputElement): boolean {
  if (ubahRuang(k, el) || ubahAmpuan(k, el)) return true;
  if (el.dataset.aksi === 'hubSalinIsi' && salinKeg) {
    const f = el.dataset.f as 'nama' | 'mulai' | 'selesai';
    if (f === 'mulai' && salinKeg.mulai && salinKeg.selesai) {
      // mengubah tanggal mulai ikut menggeser tanggal selesai (lama kegiatan tetap)
      const lama = Math.round((Date.parse(salinKeg.selesai) - Date.parse(salinKeg.mulai)) / 86_400_000);
      if (el.value) salinKeg.selesai = tambahHari(el.value, lama);
    }
    salinKeg[f] = el.value;
    // nama: tanpa gambar ulang, supaya klik Salin yang memicu blur/change tidak hilang karena tombolnya diganti
    if (f !== 'nama' || salinKeg.galat) {
      salinKeg.galat = '';
      k.gambar();
    }
    return true;
  }
  if (el.dataset.aksi === 'aturanAbaikan') {
    const idKeg = el.dataset.keg;
    const idAturan = el.dataset.id ?? '';
    k.ubah((x) => {
      const kg = x.kalender.find((y) => y.id === idKeg);
      if (!kg) return;
      const s = new Set(kg.aturanDiabaikan ?? []);
      if (el.checked) s.delete(idAturan);
      else s.add(idAturan);
      if (s.size) kg.aturanDiabaikan = [...s];
      else delete kg.aturanDiabaikan;
    });
    return true;
  }
  if (el.dataset.aksi === 'kegKet') {
    const g0 = k.p.kalender.find((y) => y.id === el.dataset.keg);
    if (!g0) return true;
    const baru = dariIsian(isiKet(keIsian(g0.keteranganTingkat), el.dataset.tkt ?? '', el.dataset.f ?? '', el.value), alasanSebelumnya(k.p, g0, (el.dataset.tkt ?? 'X') as 'X' | 'XI' | 'XII') ?? { kode: g0.jenis, nama: g0.nama });
    k.ubah((x) => {
      const kg = x.kalender.find((y) => y.id === el.dataset.keg);
      if (kg) kg.keteranganTingkat = baru;
    });
    return true;
  }
  if (el.dataset.aksi === 'pakaiPengawas') {
    k.ubah((x) => {
      const kg = x.kalender.find((y) => y.id === el.dataset.keg);
      if (!kg) return;
      if (el.checked) kg.pakaiPengawas = true;
      else delete kg.pakaiPengawas;
    });
    return true;
  }
  if (el.dataset.aksi === 'alasanKelas' || el.dataset.aksi === 'alasanKelasIsi') {
    const id = el.dataset.id ?? '';
    const nilai = el.value;
    k.ubah((x) => {
      // pemiliknya kegiatan (data-keg) atau periode induk (data-sem)
      const kg = el.dataset.sem ? pastikanSemester(x, el.dataset.sem) : x.kalender.find((y) => y.id === el.dataset.keg);
      if (!kg) return;
      const peta = { ...(kg.alasanKelas ?? {}) };
      if (el.dataset.aksi === 'alasanKelasIsi') {
        const lama = peta[id] ?? { kode: '', nama: '' };
        peta[id] = { ...lama, [el.dataset.f === 'kode' ? 'kode' : 'nama']: nilai.trim() };
      } else if (!nilai) delete peta[id];
      else if (nilai === '*') peta[id] = { kode: '', nama: '' };
      else {
        const [kode = '', ...nama] = nilai.split('|');
        peta[id] = { kode, nama: nama.join('|') };
      }
      if (Object.keys(peta).length) kg.alasanKelas = peta;
      else delete kg.alasanKelas;
    });
    return true;
  }
  if (el.dataset.aksi === 'ruangKegiatanKelas') {
    const id = el.dataset.id ?? '';
    const ruangId = el.value;
    k.ubah((x) => {
      const kg = x.kalender.find((y) => y.id === el.dataset.keg);
      if (!kg) return;
      const tanpa = new Set(kg.rombelTanpaRuang ?? []);
      if (ruangId) {
        tanpa.delete(id);
        // satu pengaturan dengan "Ruang utama" di sub-tab Ruang (lapisan kegiatan ini)
        const akses = ubahSel(kg.akses, [{ rombelId: id, ruangId, status: 'utama' }]);
        if (akses.length) kg.akses = akses;
        else delete kg.akses;
      } else tanpa.add(id);
      if (tanpa.size) kg.rombelTanpaRuang = [...tanpa];
      else delete kg.rombelTanpaRuang;
    });
    return true;
  }
  if (el.dataset.aksi === 'tanpaRuangKelas') {
    k.ubah((x) => {
      const kg = x.kalender.find((y) => y.id === el.dataset.keg);
      if (!kg) return;
      const s = new Set(kg.rombelTanpaRuang ?? []);
      if (el.checked) s.add(el.dataset.id ?? '');
      else s.delete(el.dataset.id ?? '');
      if (s.size) kg.rombelTanpaRuang = [...s];
      else delete kg.rombelTanpaRuang;
    });
    return true;
  }
  if (el.dataset.aksi === 'semKet') {
    const s0 = daftarSemester(k.p).find((x) => x.id === el.dataset.sem);
    if (!s0) return true;
    const baru = dariIsian(isiKet(keIsian(s0.keteranganTingkat), el.dataset.tkt ?? '', el.dataset.f ?? '', el.value), { kode: 'Lain', nama: 'Tidak belajar di sekolah' });
    k.ubah((x) => {
      const sem = pastikanSemester(x, el.dataset.sem);
      sem.keteranganTingkat = baru;
    });
    return true;
  }
  if (el.dataset.aksi !== 'semF') return false;
  const f = el.dataset.f as 'nama' | 'mulai' | 'selesai';
  const nilai = el.value.trim();
  const s = daftarSemester(k.p).find((x) => x.id === el.dataset.sem);
  const mulai = f === 'mulai' ? nilai : (s?.mulai ?? '');
  const selesai = f === 'selesai' ? nilai : (s?.selesai ?? '');
  if (mulai && selesai && selesai < mulai) {
    k.lapor('Tanggal selesai lebih awal dari tanggal mulai.');
    k.gambar();
    return true;
  }
  k.ubah((x) => {
    const sem = pastikanSemester(x, el.dataset.sem);
    sem[f] = nilai;
  });
  return true;
}
