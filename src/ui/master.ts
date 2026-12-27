import { hapusMaster, pemakaiMaster } from '../model/pemakaiMaster';
import { terapkanRuangSekolah } from '../model/ruangSekolah';
import { KATEGORI_BAWAAN, kategoriRuang } from '../model/ruang';
import { denahHtml } from './denahHtml';
import { denahEfektif } from '../model/denah';
import { KATEGORI_MAPEL_BAWAAN, kategoriMapel } from '../model/kategoriMapel';
import { grupUtamaGuru, grupUtamaMapel, perGrup, urutInduk } from '../model/kategoriGuru';
import { gayaKelas } from './namaKelas';
import type { Mapel, Proyek, Guru } from '../model/tipe';
import { kodeGuruBerikut, usulKodeMapel } from '../model/kode';
import { renderDataTab } from './dataset';
import { renderPetaRuang } from './petaRuang';
import { kartuInventaris } from './ruangTab';
import { renderIdentitas } from './identitas';
import type { Konteks, SubMaster } from './konteks';
import { ringkasKode, tombolPemilih } from './pemilih';
import { esc, idBaru, opsi, simpanCek } from './util';
import { klikPenugasan, renderPenugasan, ubahPenugasan } from './penugasan';
import { klikWali, renderWali, ubahWali } from './wali';
import { simpanIdentitas } from '../model/identitas';
import { GAYA_WARNA, NAMA_GAYA, WARNA_PILIHAN, cssWarnaKelas, dariHsl, keHsl, kelompokWarna, type DasarWarnaKelas, type GayaWarnaKelas } from '../model/warnaKelas';
import { barisAturan, klikAturan, tombolTambahAturan, ubahAturan } from './aturanEditor';

type Tabel = 'guru' | 'mapel' | 'rombel' | 'ruang';
type Baris = Record<string, unknown> & { id: string };
interface Kolom {
  /** lebar di ponsel: rentang dari 6 lajur */
  hp: string;
  f: string;
  judul: string;
  tipe: 'teks' | 'angka' | 'pilih' | 'cek' | 'banyak' | 'kategori';
  lebar: string;
  pilihan?: (p: Proyek, baris: Record<string, unknown>) => [string, string][];
  /** nilai centang bila kolom belum terisi */
  bawaan?: boolean;
  /** kolom "banyak": modal pemilih dan ringkasan isinya */
  sasaran?: 'guruMapel' | 'mapelRuang' | 'rombelRuang';
  ringkas?: (p: Proyek, baris: Baris) => string;
}

const kodeRuang = (p: Proyek, ids: unknown): string[] => (Array.isArray(ids) ? ids : []).map((i) => p.master.ruang.find((r) => r.id === i)?.kode ?? '?');

const KOLOM: Record<Tabel, Kolom[]> = {
  guru: [
    { f: 'kode', hp: 'col-span-2', judul: 'Kode', tipe: 'teks', lebar: 'sm:w-16' },
    { f: 'nama', hp: 'col-span-4', judul: 'Nama', tipe: 'teks', lebar: 'sm:min-w-64 sm:flex-1' },
    {
      f: 'mapelIds', hp: 'col-span-6', judul: 'Mapel yang diampu', tipe: 'banyak', lebar: 'sm:w-56', sasaran: 'guruMapel',
      ringkas: (p, b) => ringkasKode((Array.isArray(b.mapelIds) ? b.mapelIds : []).map((i) => p.master.mapel.find((m) => m.id === i)?.kode ?? '?'), 'mapel', 5),
    },
  ],
  mapel: [
    { f: 'kode', hp: 'col-span-2', judul: 'Kode', tipe: 'teks', lebar: 'sm:w-20' },
    { f: 'nama', hp: 'col-span-4', judul: 'Nama mapel / elemen', tipe: 'teks', lebar: 'sm:min-w-64 sm:flex-1' },
    { f: 'induk', hp: 'col-span-6', judul: 'Induk (untuk elemen)', tipe: 'pilih', lebar: 'sm:w-52', pilihan: (p, b) => p.master.mapel.filter((m) => !m.induk && m.id !== b.id).map((m) => [m.id, `${m.kode} · ${m.nama}`]) },
    { f: 'kategori', hp: 'col-span-3', judul: 'Kategori', tipe: 'kategori', lebar: 'sm:w-36' },
    { f: 'jenisRuang', hp: 'col-span-3', judul: 'Jenis ruang (berurutan)', tipe: 'teks', lebar: 'sm:w-44' },
    { f: 'ruangIds', hp: 'col-span-6', judul: 'Hanya ruang… (cara lama)', tipe: 'banyak', lebar: 'sm:w-44', sasaran: 'mapelRuang', ringkas: (p, b) => ringkasKode(kodeRuang(p, b.ruangIds), 'ruang') },
  ],
  rombel: [
    { f: 'kode', hp: 'col-span-2', judul: 'Kode', tipe: 'teks', lebar: 'sm:w-28' },
    { f: 'tingkat', hp: 'col-span-2', judul: 'Tingkat', tipe: 'pilih', lebar: 'sm:w-20', pilihan: () => [['X', 'X'], ['XI', 'XI'], ['XII', 'XII']] },
    { f: 'jurusan', hp: 'col-span-2', judul: 'Jurusan', tipe: 'teks', lebar: 'sm:w-24' },
    { f: 'nomor', hp: 'col-span-2', judul: 'No.', tipe: 'angka', lebar: 'sm:w-16' },
    { f: 'jpButuh', hp: 'col-span-4', judul: 'JP data sumber', tipe: 'angka', lebar: 'sm:w-28' },
    { f: 'ruangIds', hp: 'col-span-6', judul: 'Hanya ruang… (cara lama)', tipe: 'banyak', lebar: 'sm:w-48', sasaran: 'rombelRuang', ringkas: (p, b) => ringkasKode(kodeRuang(p, b.ruangIds), 'ruang') },
  ],
  ruang: [
    { f: 'kode', hp: 'col-span-2', judul: 'Kode', tipe: 'teks', lebar: 'sm:w-20' },
    { f: 'nama', hp: 'col-span-4', judul: 'Nama ruang', tipe: 'teks', lebar: 'sm:min-w-56 sm:flex-1' },
    { f: 'jenis', hp: 'col-span-6', judul: 'Jenis', tipe: 'pilih', lebar: 'sm:w-44', pilihan: (_p, b) => [['teori', 'teori'], [b.jenis === 'praktik' ? 'praktik' : 'lab', 'lab / bengkel'], ['lapangan', 'lapangan'], ['nonbelajar', 'bukan ruang belajar']] },
    { f: 'kategori', hp: 'col-span-6', judul: 'Kategori', tipe: 'kategori', lebar: 'sm:w-48' },
    { f: 'dijadwalkan', hp: 'col-span-3', judul: 'Ikut dijadwalkan', tipe: 'cek', lebar: 'sm:w-28', bawaan: true },
    { f: 'bersama', hp: 'col-span-3', judul: 'Boleh dipakai bersama', tipe: 'cek', lebar: 'sm:w-32' },
  ],
};

const JUDUL: Record<Tabel, string> = { guru: 'Guru', mapel: 'Mapel & elemen', rombel: 'Rombel', ruang: 'Ruang' };
const KETERANGAN: Record<Tabel, string> = {
  guru: 'Kode otomatis A–Z, lalu AA–ZZ; bisa diubah. “Mapel yang diampu” dipakai menyaring pilihan mapel saat menambah beban.',
  mapel: 'Kode idealnya 3 karakter (kode resmi sekolah seperti PSRT dan PISAV boleh lebih). Elemen (mis. DLE, DRE, TKB di bawah DTE) memilih mapel induknya. Kategori (Normatif, Adaptif, Jurusan TE, …) mengelompokkan mapel di pemilih “Mapel yang diampu”; kosong = ditebak dari kode, dan elemen mengikuti induknya. Jenis ruang berurutan, mis. “teori, lab”: dicoba dari yang pertama; kosong = teori, lab. Lab sama dengan bengkel. Tambahkan “lapangan” untuk PJOK. Ruang prioritas, ruang terlarang, atau “hanya ruang ini” untuk satu mapel diatur di Master Data > Akses ruang (+ Aturan untuk mapel).',
  rombel: 'JP data sumber hanya penanda untuk membandingkan dengan kapasitas dan beban. Ruang yang boleh atau tidak boleh dipakai kelas diatur di Master Data > Akses ruang.',
  ruang: 'Kategori mengelompokkan ruang untuk pemilihan massal (Ruang teori, Lab TE, Lab DKV, Lab AT, …). Jenis “bukan ruang belajar” untuk ruang yang tidak dipakai pembelajaran (ruang guru/instruktur, studio, gudang, server): ruang itu tidak muncul di pilihan ruang mana pun dan tidak dipakai jadwal. “Ikut dijadwalkan” hanya mengatur apakah penyusun otomatis boleh memilih ruang itu. Centang “dipakai bersama” untuk ruang yang boleh dipakai beberapa rombel sekaligus (mis. lapangan).',
};

const SUB: { id: SubMaster; label: string }[] = [
  { id: 'guru', label: 'Guru' },
  { id: 'mapel', label: 'Mapel & elemen' },
  { id: 'rombel', label: 'Rombel' },
  { id: 'wali', label: 'Wali kelas' },
  { id: 'ruang', label: 'Ruang' },
  { id: 'akses', label: 'Akses ruang' },
  { id: 'penugasan', label: 'Penugasan guru' },
  { id: 'aturan', label: 'Aturan & kondisi' },
  { id: 'identitas', label: 'Identitas' },
  { id: 'data', label: 'Data' },
];

function daftar(p: Proyek, t: Tabel): Baris[] {
  return p.master[t] as unknown as Baris[];
}

/** Mapel ditampilkan dengan elemen tepat di bawah induknya (urutan data tidak berubah). */
function urutTampil(p: Proyek, t: Tabel): Baris[] {
  const rows = daftar(p, t);
  if (t !== 'mapel') return rows;
  return urutInduk(p.master.mapel) as unknown as Baris[];
}

function sel(p: Proyek, t: Tabel, baris: Baris, c: Kolom): string {
  const nilai = baris[c.f];
  const attr = `data-aksi="mf" data-t="${t}" data-id="${esc(baris.id)}" data-f="${c.f}"`;
  const warna = t === 'rombel' && c.f === 'kode' ? gayaKelas(p, baris.id) : '';
  if (c.tipe === 'cek') return `<input type="checkbox" ${(nilai ?? c.bawaan) ? 'checked' : ''} ${attr}>`;
  if (c.tipe === 'banyak') return tombolPemilih(c.sasaran as 'guruMapel', baris.id, c.ringkas?.(p, baris) ?? '', 'Semua / belum diatur', 'w-full');
  if (c.tipe === 'pilih') {
    const pil = (c.pilihan?.(p, baris) ?? []).map(([id, label]) => ({ id, label }));
    return `<select class="isian w-full" ${attr}>${opsi(pil, String(nilai ?? ''), (x) => x.id, (x) => x.label, c.f === 'induk' ? '— bukan elemen —' : undefined)}</select>`;
  }
  if (c.tipe === 'kategori') return `<input class="isian w-full" list="daftarKategori${t === 'mapel' ? 'Mapel' : ''}" placeholder="${esc(t === 'mapel' ? kategoriMapel(baris as never, p.master.mapel) : kategoriRuang(baris as never))}" value="${esc(nilai === undefined ? '' : String(nilai))}" ${attr}>`;
  if (c.f === 'jenisRuang') return `<input class="isian w-full" placeholder="bawaan" value="${esc(Array.isArray(nilai) ? [...new Set(nilai.map((x) => (x === 'praktik' ? 'lab' : x)))].join(', ') : '')}" ${attr}>`;
  const elemen = t === 'mapel' && c.f === 'nama' && !!(baris as unknown as Mapel).induk;
  const isian = `<input class="isian ${elemen ? 'min-w-0 flex-1' : 'w-full'}" ${warna ? `style="${warna}"` : ''} ${c.tipe === 'angka' ? 'type="number" min="0"' : ''} value="${esc(nilai === undefined ? '' : String(nilai))}" ${attr}>`;
  // elemen diberi panah agar terlihat mengikuti mapel induk di atasnya
  return elemen ? `<div class="flex items-center gap-1.5"><span class="shrink-0 pl-1 text-base font-bold leading-none text-navy-600" aria-hidden="true">↳</span>${isian}</div>` : isian;
}

function kartuTabel(k: Konteks, t: Tabel): string {
  const p = k.p;
  // "Hanya ruang…" adalah cara lama (kini Akses ruang); kolomnya hanya tampil selama masih ada isian lama yang belum dipindah
  const adaLama = (t === 'mapel' ? p.master.mapel : t === 'rombel' ? p.master.rombel : []).some((x) => x.ruangIds?.length);
  const kol = KOLOM[t].filter((c) => c.f !== 'ruangIds' || adaLama);
  const rows = urutTampil(p, t);
  const kategori = t === 'ruang' ? `<datalist id="daftarKategori">${[...new Set([...KATEGORI_BAWAAN, ...p.master.ruang.map(kategoriRuang)])].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : '';
  const kategoriM = t === 'mapel' ? `<datalist id="daftarKategoriMapel">${[...new Set([...KATEGORI_MAPEL_BAWAAN, ...p.master.rombel.map((r) => `Jurusan ${r.jurusan}`), ...p.master.mapel.map((m) => kategoriMapel(m, p.master.mapel))])].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : '';
  const isiBaris = (b: Baris): string => `<div class="grid grid-cols-[repeat(6,minmax(0,1fr))_2rem] items-end gap-x-1.5 gap-y-1.5 rounded-lg border border-slate-200 p-2 sm:flex sm:items-center sm:gap-2 sm:rounded-none sm:border-0 sm:p-0">${kol.map((c) => `<div class="min-w-0 ${c.hp} ${c.tipe === 'cek' ? 'flex flex-row-reverse items-center justify-end gap-2 sm:block' : ''} ${c.lebar}"><div class="${c.tipe === 'cek' ? '' : 'mb-0.5'} text-[10px] font-medium leading-tight text-slate-500 sm:hidden">${c.judul}</div>${sel(p, t, b, c)}</div>`).join('')}<button class="col-start-7 row-start-1 grid h-9 w-8 shrink-0 place-items-center self-end rounded text-base text-red-600 hover:bg-red-50 sm:h-8 sm:self-auto" data-aksi="mhapus" data-t="${t}" data-id="${esc(b.id)}" title="Hapus" aria-label="Hapus"><span>✕</span></button></div>`;
  // guru dan mapel dikelompokkan menurut kategori, sama dengan keterangan di halaman publik
  const kelompok = t === 'guru' ? perGrup(p, rows, (b) => grupUtamaGuru(p, b as unknown as Guru))
    : t === 'mapel' ? perGrup(p, rows, (b) => grupUtamaMapel(p, b as unknown as Mapel)) : [{ nama: '', isi: rows }];
  return `<div class="kartu p-3"><div class="mb-1 flex items-baseline gap-2"><h3 class="text-base font-semibold">${JUDUL[t]}</h3><span class="text-xs text-slate-500">${rows.length} data</span></div>
    <div class="mb-2 text-xs text-slate-500">${KETERANGAN[t]}</div>${kategori}${kategoriM}
    ${t === 'ruang' ? `<details class="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-2"><summary class="cursor-pointer select-none text-sm font-semibold text-slate-700">Denah sekolah dan ruang per gedung</summary><div class="mt-2">${denahHtml(p.master.ruang, undefined, false, true, '', denahEfektif(p))}</div></details>` : ''}
    <div class="space-y-2 pb-1 sm:space-y-1.5 sm:overflow-x-auto">
      <div class="hidden gap-2 text-[11px] font-medium text-slate-500 sm:flex">${kol.map((c) => `<div class="${c.lebar}">${c.judul}</div>`).join('')}<div class="w-8"></div></div>
      ${kelompok.map((g) => `${g.nama ? `<div class="pt-2 text-xs font-bold text-navy-800">${esc(g.nama)} <span class="font-normal text-slate-500">${g.isi.length}</span></div>` : ''}${g.isi.map(isiBaris).join('')}`).join('')}
    </div>
    <button class="tombol mt-3" data-aksi="mtambah" data-t="${t}">+ Tambah</button></div>`;
}

/** Kelompok yang panel warnanya sedang terbuka (tetap terbuka saat layar digambar ulang). */
let warnaTerbuka = '';

const latarSaturasi = (h: number, l: number): string => `linear-gradient(90deg,${dariHsl(h, 0, l)},${dariHsl(h, 100, l)})`;
const latarTerang = (h: number, s: number): string => `linear-gradient(90deg,#000,${dariHsl(h, s, 50)},#fff)`;

/** Nilai ketiga penggeser pada panel yang sama. */
function nilaiGeser(el: HTMLElement): { h: number; s: number; l: number } {
  const nilai = (b: string) => Number(el.closest('div')?.querySelector<HTMLInputElement>(`[data-bagian="${b}"]`)?.value ?? 0);
  return { h: nilai('h'), s: nilai('s'), l: nilai('l') };
}

/**
 * Selagi penggeser ditarik: contoh warna, kode, dan latar penggeser ikut berubah tanpa menggambar ulang layar
 * (gambar ulang akan memutus tarikan). Data baru disimpan saat dilepas, jadi Urungkan tetap satu langkah.
 */
export function pratinjauWarna(el: HTMLInputElement): void {
  if (el.dataset.aksi !== 'wkGeser') return;
  const kartu = el.closest('.kartu');
  if (!kartu) return;
  const { h, s, l } = nilaiGeser(el);
  const warna = dariHsl(h, s, l);
  const kode = kartu.querySelector('[data-wk-kode]');
  if (kode) kode.textContent = warna;
  const tombol = kartu.querySelector<HTMLElement>('[data-aksi="wkBuka"][aria-expanded="true"]');
  const [kotak, chip] = (tombol ? [...tombol.children] : []) as HTMLElement[];
  const gaya = kartu.querySelector<HTMLSelectElement>('[data-aksi="wkGaya"]')?.value as GayaWarnaKelas | undefined;
  if (kotak) kotak.style.background = warna;
  if (chip && gaya) chip.style.cssText = cssWarnaKelas({ gaya, warna });
  const latar = (b: string, isi: string) => {
    const x = el.closest('div')?.querySelector<HTMLElement>(`[data-bagian="${b}"]`);
    if (x) x.style.background = isi;
  };
  latar('s', latarSaturasi(h, l));
  latar('l', latarTerang(h, s));
}

/**
 * Pemilih warna sendiri, bukan `input type=color`: pemilih bawaan Android selalu memulai penggeser dari nol, sehingga pilihan
 * sebelumnya tampak hilang. Di sini penggeser mulai dari warna yang tersimpan.
 */
function panelWarna(n: string, warna: string): string {
  const [h, s, l] = keHsl(warna);
  const geser = (bagian: string, label: string, maks: number, nilai: number, latar: string) =>
    `<label class="block text-[11px] text-slate-500">${label}<input type="range" min="0" max="${maks}" value="${nilai}" data-aksi="wkGeser" data-kel="${esc(n)}" data-bagian="${bagian}" class="mt-0.5 block h-6 w-full cursor-pointer appearance-none rounded-full border border-slate-300 accent-slate-800" style="background:${latar}"></label>`;
  const pelangi = `linear-gradient(90deg,${[0, 60, 120, 180, 240, 300, 360].map((x) => dariHsl(x, 80, 50)).join(',')})`;
  return `<div class="mt-2 w-full max-w-sm rounded-lg border border-slate-200 bg-slate-50 p-2">
    <div class="mb-1 text-xs font-semibold text-slate-700">Warna ${esc(n)} <span class="font-normal text-slate-500" data-wk-kode>${warna}</span></div>
    <div class="grid grid-cols-6 gap-1.5">${WARNA_PILIHAN.map((c) => `<button type="button" data-aksi="wkPilih" data-kel="${esc(n)}" data-warna="${c}" aria-label="Warna ${c}" aria-pressed="${c === warna}" class="h-8 rounded border ${c === warna ? 'border-slate-900 ring-2 ring-slate-900 ring-offset-1' : 'border-slate-300'}" style="background:${c}"></button>`).join('')}</div>
    <div class="mt-2 space-y-1">${geser('h', 'Rona', 360, h, pelangi)}${geser('s', 'Saturasi', 100, s, latarSaturasi(h, l))}${geser('l', 'Terang', 100, l, latarTerang(h, s))}</div></div>`;
}

/** Warna kolom nama kelas (tabel semua kelas di halaman publik dan PDF rekap). */
function kartuWarnaKelas(p: Proyek): string {
  const w = p.identitas?.warnaKelas;
  const aktif = w && !w.mati ? w : undefined;
  const opsi = (daftarOpsi: [string, string][], dipilih: string) => daftarOpsi.map(([v, l]) => `<option value="${v}" ${v === dipilih ? 'selected' : ''}>${l}</option>`).join('');
  const kelompok = aktif ? kelompokWarna(p, aktif) : [];
  const contoh = kelompok.map(([n, warna]) => `<button type="button" data-aksi="wkBuka" data-kel="${esc(n)}" aria-expanded="${warnaTerbuka === n}" aria-label="Atur warna ${esc(n)}" class="flex items-center gap-1.5 rounded-lg border p-1 ${warnaTerbuka === n ? 'border-slate-800' : 'border-slate-200'}"><span class="h-8 w-10 rounded border border-slate-300" style="background:${warna}"></span><span class="inline-block min-w-16 rounded border border-slate-200 px-2 py-1 text-left text-[11px] font-bold text-slate-700" style="${cssWarnaKelas({ gaya: aktif!.gaya, warna })}">${esc(n)}</span></button>`).join('');
  const terbuka = kelompok.find(([n]) => n === warnaTerbuka);
  return `<div class="kartu mb-3 p-3"><h3 class="text-base font-semibold">Warna kolom kelas</h3>
    <div class="mb-2 text-xs text-slate-500">Untuk kolom nama kelas pada tabel semua kelas di halaman publik dan PDF rekap. Publik berubah setelah Terapkan.</div>
    <div class="flex flex-wrap items-end gap-3">
      <label class="text-xs text-slate-600">Warna menurut<select class="isian mt-0.5 block" data-aksi="wkMenurut">${opsi([['tanpa', 'Tanpa warna'], ['tingkat', 'Tingkat'], ['jurusan', 'Jurusan']], aktif?.menurut ?? 'tanpa')}</select></label>
      ${aktif ? `<label class="text-xs text-slate-600">Gaya<select class="isian mt-0.5 block" data-aksi="wkGaya">${opsi(GAYA_WARNA.map((g) => [g, NAMA_GAYA[g]]), aktif.gaya)}</select></label>` : ''}
    </div>
    ${contoh ? `<div class="mt-2 flex flex-wrap gap-2">${contoh}</div>` : ''}${terbuka ? panelWarna(terbuka[0], terbuka[1]) : ''}</div>`;
}

function setelWarna(k: Konteks, kelompok: string, warna: string): void {
  k.ubah((p) =>
    simpanIdentitas(p, (i) => {
      if (i.warnaKelas) i.warnaKelas = { ...i.warnaKelas, warna: { ...i.warnaKelas.warna, [kelompok]: warna } };
    }),
  );
}

function ubahWarnaKelas(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const aksi = el.dataset.aksi;
  if (aksi === 'wkGeser') {
    const { h, s, l } = nilaiGeser(el);
    setelWarna(k, el.dataset.kel as string, dariHsl(h, s, l));
    return true;
  }
  if (aksi !== 'wkMenurut' && aksi !== 'wkGaya') return false;
  warnaTerbuka = '';
  k.ubah((p) =>
    simpanIdentitas(p, (i) => {
      const w = i.warnaKelas;
      if (aksi === 'wkGaya') {
        if (w) i.warnaKelas = { ...w, gaya: el.value as GayaWarnaKelas };
        return;
      }
      // "Tanpa warna" hanya mematikan; warna tiap tingkat dan jurusan tetap diingat (kuncinya tidak bertabrakan)
      if (el.value === 'tanpa') {
        if (w) i.warnaKelas = { ...w, mati: true };
        return;
      }
      i.warnaKelas = { menurut: el.value as DasarWarnaKelas, gaya: w?.gaya ?? 'palet', ...(w?.warna ? { warna: w.warna } : {}) };
    }),
  );
  return true;
}

function kartuAturan(k: Konteks): string {
  return `<div class="kartu p-3"><h3 class="text-base font-semibold">Aturan & kondisi</h3>
    <div class="mb-2 text-xs text-slate-500">Dibaca oleh pemeriksa bentrok, penempatan ruang, solver, dan AI. Berlaku untuk SEMUA periode; aturan yang hanya untuk satu kegiatan dibuat di Periode &amp; Jadwal &gt; kegiatan &gt; Info (bagian Aturan guru &amp; ruang). Semua isian memilih dari data master (tidak diketik), jadi tidak ada kode yang salah. Ruang prioritas per beban diatur di tab Beban & JP.</div>
    <div class="space-y-2">${barisAturan(k, k.p.aturan, '') || '<div class="text-sm text-slate-500">Belum ada aturan.</div>'}</div>
    <div class="mt-3 flex flex-wrap gap-2">${tombolTambahAturan('')}</div></div>`;
}

export function renderMaster(k: Konteks): string {
  const t = k.ui.masterTab;
  const isi = t === 'penugasan' ? renderPenugasan(k) : t === 'akses' ? renderPetaRuang(k, true, { lanjutan: kartuInventaris(k.p, undefined, undefined) }) : t === 'aturan' ? kartuAturan(k) : t === 'data' ? renderDataTab(k) : t === 'identitas' ? renderIdentitas(k) : t === 'wali' ? renderWali(k) : t === 'rombel' ? kartuWarnaKelas(k.p) + kartuTabel(k, t) : kartuTabel(k, t);
  return `<div class="mb-3 text-lg font-semibold">Master Data</div>
    <div class="mb-3 grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-1 sm:border-b sm:border-slate-200 sm:[&>*]:whitespace-nowrap">${SUB.map((s) => {
      const n = s.id === 'aturan' ? k.p.aturan.length : s.id === 'penugasan' ? '' : s.id === 'akses' ? (k.p.akses?.length ?? 0) : s.id === 'data' || s.id === 'identitas' ? '' : s.id === 'wali' ? k.p.master.rombel.filter((r) => r.waliKelasId).length : daftar(k.p, s.id).length;
      return `<button data-aksi="subMaster" data-sub="${s.id}" aria-pressed="${s.id === t}" class="min-h-11 last:col-span-3 rounded-lg border px-1.5 py-1 text-xs font-semibold leading-tight sm:-mb-px sm:min-h-0 sm:rounded-none sm:border-0 sm:border-b-2 sm:bg-transparent sm:px-3 sm:py-1.5 sm:text-sm sm:font-medium ${s.id === t ? 'border-navy-800 bg-navy-800 text-white sm:border-navy-600 sm:text-navy-600' : 'border-slate-200 bg-white text-slate-600 sm:border-transparent sm:text-slate-500 sm:hover:text-slate-800'}">${s.label}${n === '' ? '' : ` <span class="text-[11px] font-normal opacity-70 sm:text-xs">${n}</span>`}</button>`;
    }).join('')}</div>${isi}`;
}


export function klikMaster(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  const t = d.t as Tabel;
  if (d.aksi === 'subMaster') {
    k.ui.masterTab = d.sub as SubMaster;
    k.gambar();
    return true;
  }
  if (d.aksi === 'mtambah') {
    k.ubah((p) => {
      if (t === 'guru') p.master.guru.push({ id: idBaru('g'), nama: 'Guru baru', kode: kodeGuruBerikut(p.master.guru.map((g) => g.kode)) });
      else if (t === 'mapel') p.master.mapel.push({ id: idBaru('m'), nama: 'Mapel baru', kode: usulKodeMapel('Mapel baru', p.master.mapel.map((m) => m.kode)) });
      else if (t === 'rombel') {
        const akhir = p.master.rombel.at(-1);
        const tingkat = akhir?.tingkat ?? 'X';
        const jurusan = akhir?.jurusan ?? 'TE';
        const nomor = p.master.rombel.filter((r) => r.tingkat === tingkat && r.jurusan === jurusan).length + 1;
        p.master.rombel.push({ id: idBaru('r'), tingkat, jurusan, nomor, kode: `${tingkat} ${jurusan} ${nomor}` });
      } else {
        const n = p.master.ruang.length + 1;
        p.master.ruang.push({ id: idBaru('u'), kode: `R${n}`, nama: `Ruang ${n}`, jenis: 'teori' });
      }
    });
    return true;
  }
  if (d.aksi === 'isiRuang') {
    if (!confirm('Ganti daftar ruang dengan ruang menurut site plan 2026 (42 ruang)? Rujukan ke ruang lama dipertahankan bila kodenya sama; ruang slot yang hilang dicarikan pengganti.')) return true;
    k.ubah((p) => terapkanRuangSekolah(p));
    k.lapor('Daftar ruang diganti menurut site plan.');
    return true;
  }
  if (d.aksi === 'mhapus') {
    const pakai = pemakaiMaster(k.p, t, d.id ?? '');
    if (pakai.length) {
      k.lapor(`Tidak bisa dihapus: masih dipakai oleh ${pakai.join(', ')}. Lepas dulu pemakainya.`);
      return true;
    }
    k.ubah((p) => hapusMaster(p, t, d.id ?? ''));
    return true;
  }
  if (d.aksi === 'wkBuka') {
    warnaTerbuka = warnaTerbuka === d.kel ? '' : (d.kel ?? '');
    k.gambar();
    return true;
  }
  if (d.aksi === 'wkPilih') {
    setelWarna(k, d.kel ?? '', d.warna ?? '');
    return true;
  }
  if (d.aksi === 'waliLepas') return klikWali(k, el);
  if (d.aksi === 'atambah' || d.aksi === 'ahapus') return klikAturan(k, d);
  if (d.aksi === 'pnLihat' || d.aksi === 'pnTambah') return klikPenugasan(k, el);
  return false;
}

export function ubahMaster(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const d = el.dataset;
  if (ubahWali(k, el) || ubahWarnaKelas(k, el)) return true;
  const tolak = (pesan: string) => {
    k.lapor(pesan);
    k.gambar();
    return true;
  };
  if (d.aksi === 'mf') {
    const t = d.t as Tabel;
    const baris = daftar(k.p, t).find((x) => x.id === d.id);
    if (!baris) return true;
    const kol = KOLOM[t].find((c) => c.f === d.f);
    if (!kol) return true;
    let nilai: unknown = el.value;
    if (kol.tipe === 'cek') nilai = el.checked;
    if (kol.tipe === 'angka') {
      if (el.value === '') nilai = undefined;
      else {
        const n = Number(el.value);
        if (!Number.isInteger(n) || n < 0) return tolak('Isi dengan bilangan bulat 0 atau lebih.');
        nilai = n;
      }
    }
    if (d.f === 'kode') {
      const kode = el.value.trim().toUpperCase();
      if (!kode) return tolak('Kode tidak boleh kosong.');
      if (t === 'guru' && !/^[A-Z]{1,3}$/.test(kode)) return tolak('Kode guru berupa 1–3 huruf (A–Z).');
      if (daftar(k.p, t).some((x) => x.id !== baris.id && String(x.kode).toUpperCase() === kode)) return tolak(`Kode ${kode} sudah dipakai.`);
      nilai = kode;
    }
    if (d.f === 'nama' && !el.value.trim()) return tolak('Nama tidak boleh kosong.');
    if (d.f === 'jurusan') nilai = el.value.trim().toUpperCase();
    if (d.f === 'kategori') nilai = el.value.trim();
    if (d.f === 'jenisRuang') {
      const kata = el.value.toLowerCase().split(/[\s,;/]+/).filter(Boolean).map((x) => (x === 'bengkel' || x === 'praktik' ? 'lab' : x));
      const sah = ['teori', 'lab', 'lapangan'];
      const salah = kata.filter((x) => !sah.includes(x));
      if (salah.length) return tolak(`Jenis ruang tidak dikenal: ${salah.join(', ')}. Pilihan: ${sah.join(', ')}.`);
      nilai = kata.length ? [...new Set(kata)] : undefined;
    }
    k.ubah(() => {
      const f = d.f ?? '';
      // centang disimpan hanya bila berbeda dari nilai bawaannya (bawaan true: yang disimpan "false"); bawaan kolom lain dihapus
      if (kol.tipe === 'cek') simpanCek(baris, f, nilai as boolean, kol.bawaan ?? false);
      else if (nilai === undefined || nilai === '' || (Array.isArray(nilai) && nilai.length === 0)) delete baris[f];
      else baris[f] = f === 'nama' ? String(nilai).trim() : nilai;
    });
    return true;
  }
  if (d.aksi === 'ajam' || d.aksi === 'af') return ubahAturan(k, el);
  if (d.aksi?.startsWith('pn')) return ubahPenugasan(k, el);
  return false;
}
