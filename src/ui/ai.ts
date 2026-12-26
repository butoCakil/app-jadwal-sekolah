import { bacaAi, tulisAi } from '../io/simpan';
import { PIN_MINIMAL, samarkan } from '../ai/brankas';
import { aturIngat, brankasSesi, bukaDenganPin, buatBrankas, gantiPin, hapusBrankasSesi, hapusKunciPerangkat, kunciSesi, muatBrankas, PILIHAN_INGAT_HARI, simpanBrankas, simpanKunci } from './brankasSesi';
import { klienGemini, type Lampiran } from '../ai/klien';
import { MAKS_LAMPIRAN, siapkanBerkas, type TabelLampiran } from '../ai/lampiran';
import { MODEL_REKOMENDASI, PENGATURAN_BAWAAN, PengaturRotasi, statusKosong, type PengaturanAi, type StatusRotasi } from '../ai/rotasi';
import { SesiAi, type Giliran } from '../ai/sesi';
import { ringkasSelisihUntukAi, ringkasSisaSusun } from '../ai/prompt';
import { unggahDenah } from './unggahDenah';
import { unggahKaldik } from './unggahKaldik';
import { rencanakan, terapkanInstruksi, type KonteksInstruksi } from '../ai/instruksi';
import { batuNisan, buangSalinanProyek, daftarAktif, gabungPercakapan, jumlahMenunggu, judulTampil, percakapanBaru, type Percakapan, type SasaranAi } from '../ai/percakapan';
import { sinkronkanAi } from '../ai/sinkronAi';
import { daftarSemester, fokusInduk, fokusSemester, semesterKegiatan } from '../model/simpul';
import { bukaSimpul, tanggalUntukFokus } from './hub';
import { ruangDiluarPrioritas } from '../mesin/solver';
import { jalankanPekerja, pasangPengamatSusun, siapkanSusun, type PekerjaSusun } from './susun';
import { hitungTurunan } from './turunan';
import type { Beban, Slot } from '../model/tipe';
import type { Fokus } from '../model/simpul';
import type { HasilSusun, Kemajuan } from '../mesin/solver';
import type { Instruksi } from '../ai/instruksi';
import { esc, isoLokal } from './util';
import { IKON, logoAi } from './aiLogo';
import { formatTeks, kartuUsulan } from './aiKartu';
import { beriNama } from '../ai/namaGuru';
import type { Konteks } from './konteks';

/**
 * Asisten Jadwal: balon mengambang di semua halaman admin yang membuka jendela percakapan. AI hanya mengusulkan instruksi
 * terstruktur; usulan diperiksa validator, lalu admin meninjau butir demi butir dan memutuskan Terapkan atau Tolak. Riwayat
 * percakapan tersimpan di peramban dan bisa disinkronkan ke GitHub bila token GitHub ada. Kunci API cukup dimasukkan sekali
 * (tanpa PIN); token GitHub opsional dan tetap di brankas ber-PIN. Tanpa token, status sinkron "Lokal" (bukan galat).
 */

type Layar = 'chat' | 'riwayat' | 'pengaturan' | 'catatan';

interface StatusSinkron {
  fase: 'diam' | 'jalan' | 'ok' | 'galat';
  waktu?: number;
  pesan?: string;
  otomatis: boolean;
}

interface StatusAi {
  dimuat: boolean;
  memuat: boolean;
  buka: boolean;
  lebar: boolean;
  layar: Layar;
  pengaturan: PengaturanAi;
  pengaturanDiubah: number;
  rotasi: PengaturRotasi | null;
  sesi: SesiAi;
  daftar: Percakapan[];
  aktifId: string;
  teks: string;
  /** lampiran yang menunggu dikirim (berkas gambar/PDF) dan tabel hasil baca Excel/CSV; tidak disimpan */
  lampiran: Lampiran[];
  tabel: TabelLampiran[];
  berkasTerakhir: { lampiran: Lampiran[]; tabel: TabelLampiran[] } | null;
  membacaBerkas: boolean;
  kirim: boolean;
  galat: string;
  info: string;
  uji: Record<string, string>;
  cari: string;
  /** butir usulan yang dicabut centangnya, per nomor giliran */
  dikecualikan: Map<number, Set<number>>;
  terakhir: { id: number; snap: string } | null;
  sinkron: StatusSinkron;
  gulirBawah: boolean;
}

const vs = brankasSesi;
/** Asisten siap dipakai: ada kunci API di perangkat ini (tanpa PIN). */
const siap = (): boolean => vs.kunci.length > 0;
const st: StatusAi = {
  dimuat: false,
  memuat: false,
  buka: false,
  lebar: false,
  layar: 'chat',
  pengaturan: { ...PENGATURAN_BAWAAN, cadangan: [...PENGATURAN_BAWAAN.cadangan] },
  pengaturanDiubah: 0,
  rotasi: null,
  sesi: new SesiAi({ panggil: (req) => (st.rotasi ? st.rotasi.panggil(req) : Promise.resolve({ ok: false as const, alasan: 'tanpa_kunci' as const, pesan: 'Brankas kunci belum dibuka.' })) }),
  daftar: [percakapanBaru()],
  aktifId: '',
  teks: '',
  kirim: false,
  galat: '',
  info: '',
  uji: {},
  cari: '',
  dikecualikan: new Map(),
  terakhir: null,
  sinkron: { fase: 'diam', otomatis: true },
  lampiran: [],
  tabel: [],
  berkasTerakhir: null,
  membacaBerkas: false,
  gulirBawah: true,
};
st.aktifId = st.daftar[0]?.id ?? '';

let kRef: Konteks | null = null;
let akar: HTMLElement | null = null;

const nilai = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null)?.value ?? '';
const aktif = (): Percakapan => {
  let c = st.daftar.find((x) => x.id === st.aktifId && x.dihapus === undefined);
  if (!c) {
    c = st.daftar.find((x) => x.dihapus === undefined) ?? percakapanBaru();
    if (!st.daftar.includes(c)) st.daftar.unshift(c);
    st.aktifId = c.id;
  }
  return c;
};

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const jam = (ms: number) => new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const tanggalPendek = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${jam(ms)}`;
};
function rentang(mulai: string, selesai: string): string {
  const [, m1, d1] = mulai.split('-').map(Number) as [number, number, number];
  const [, m2, d2] = selesai.split('-').map(Number) as [number, number, number];
  if (mulai === selesai) return `${d1} ${BULAN[m1 - 1]}`;
  return m1 === m2 ? `${d1}–${d2} ${BULAN[m1 - 1]}` : `${d1} ${BULAN[m1 - 1]} – ${d2} ${BULAN[m2 - 1]}`;
}

// ------------------------------------------------------------------------------------------------- sasaran

/** Kegiatan atau semester tempat instruksi diterapkan menurut tampilan aplikasi (dipakai bila sasaran percakapan = ikuti tampilan). */
export function konteksInstruksi(k: Konteks): KonteksInstruksi {
  const g = fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode;
  return g ? { kegiatanId: g.id } : { ...(k.turunan.semester ? { semesterId: k.turunan.semester.id } : {}) };
}

/** Sasaran percakapan aktif; sasaran tetap yang sudah tidak ada (kegiatan dihapus) kembali mengikuti tampilan. */
function ktxAktif(k: Konteks): KonteksInstruksi {
  const s = aktif().sasaran;
  if (s.mode === 'tetap') {
    if (s.kegiatanId && k.p.kalender.some((g) => g.id === s.kegiatanId && !g.agenda)) return { kegiatanId: s.kegiatanId };
    if (s.semesterId && daftarSemester(k.p).some((x) => x.id === s.semesterId)) return { semesterId: s.semesterId };
  }
  return konteksInstruksi(k);
}

function labelKtx(k: Konteks, ktx: KonteksInstruksi): string {
  const g = ktx.kegiatanId ? k.p.kalender.find((x) => x.id === ktx.kegiatanId) : undefined;
  if (g) return `kegiatan ${g.nama}`;
  const sem = daftarSemester(k.p).find((x) => x.id === ktx.semesterId) ?? daftarSemester(k.p)[0];
  return `jadwal induk ${sem?.nama ?? ''}`.trim();
}

function opsiSasaran(k: Konteks): string {
  const s = aktif().sasaran;
  const tetap = s.mode === 'tetap' ? (s.kegiatanId ? `keg:${s.kegiatanId}` : s.semesterId ? `sem:${s.semesterId}` : 'ikut') : 'ikut';
  const sel = (v: string) => (v === tetap ? ' selected' : '');
  const ikut = `<option value="ikut"${sel('ikut')}>Ikuti tampilan · ${esc(labelKtx(k, konteksInstruksi(k)))}</option>`;
  const grup = daftarSemester(k.p)
    .map((sem) => {
      const kegiatan = k.p.kalender.filter((g) => !g.agenda && semesterKegiatan(k.p, g)?.id === sem.id).sort((a, b) => a.mulai.localeCompare(b.mulai));
      return `<optgroup label="${esc(sem.nama)}"><option value="sem:${esc(sem.id)}"${sel(`sem:${sem.id}`)}>Jadwal induk ${esc(sem.nama)}</option>${kegiatan.map((g) => `<option value="keg:${esc(g.id)}"${sel(`keg:${g.id}`)}>${esc(g.nama)} · ${esc(rentang(g.mulai, g.selesai))}</option>`).join('')}</optgroup>`;
    })
    .join('');
  return ikut + grup;
}

// -------------------------------------------------------------------------------------------- simpan dan sinkron

interface PenyimpanPercakapan {
  daftar: Percakapan[];
  aktifId?: string;
}

const adaIsi = (c: Percakapan) => c.dihapus !== undefined || c.tampil.length > 0;
const untukDisimpan = () => st.daftar.filter(adaIsi).map(buangSalinanProyek);

let pewaktuSimpan: ReturnType<typeof setTimeout> | undefined;
let pewaktuSinkron: ReturnType<typeof setTimeout> | undefined;

/** Menyalin keadaan sesi ke percakapan aktif dan menjadwalkan penyimpanan. */
function tandaiUbah(): void {
  const c = aktif();
  const e = st.sesi.ekspor();
  if (e.tampil.length === 0 && c.tampil.length === 0) return;
  Object.assign(c, { riwayat: e.riwayat, tampil: e.tampil, urut: e.urut, catatan: e.catatan, diubah: Date.now() });
  simpanSegera();
}

function simpanSegera(): void {
  if (pewaktuSimpan) clearTimeout(pewaktuSimpan);
  pewaktuSimpan = setTimeout(() => void simpanLokal(), 300);
}

async function simpanLokal(): Promise<void> {
  const data: PenyimpanPercakapan = { daftar: untukDisimpan(), aktifId: st.aktifId };
  await tulisAi('percakapan', data).catch(() => undefined);
  jadwalkanSinkron();
}

function jadwalkanSinkron(): void {
  if (!st.sinkron.otomatis || !vs.terbuka || !vs.token) return;
  if (pewaktuSinkron) clearTimeout(pewaktuSinkron);
  pewaktuSinkron = setTimeout(() => void jalankanSinkron(false), 45_000);
}

async function jalankanSinkron(manual: boolean): Promise<void> {
  if (st.sinkron.fase === 'jalan') return;
  if (!vs.terbuka || !vs.token) {
    if (manual) {
      // tanpa token bukan galat: riwayat memang hanya di perangkat ini
      st.layar = 'pengaturan';
      st.galat = '';
      st.info = vs.brankas && !vs.terbuka
        ? 'Lokal: token GitHub terkunci. Buka dengan PIN di bagian Token GitHub untuk menyinkronkan.'
        : 'Lokal: riwayat percakapan hanya tersimpan di perangkat ini. Sinkron ke GitHub memerlukan token GitHub (opsional, untuk admin pemegang data).';
      gambarAi();
    }
    return;
  }
  st.sinkron = { ...st.sinkron, fase: 'jalan' };
  gambarAi();
  const h = await sinkronkanAi({ token: vs.token, lokal: { percakapan: untukDisimpan(), pengaturan: { nilai: st.pengaturan, diubah: st.pengaturanDiubah } } });
  if (!h.ok) {
    st.sinkron = { ...st.sinkron, fase: 'galat', pesan: h.galat };
    gambarAi();
    return;
  }
  const kosong = st.daftar.filter((c) => !adaIsi(c));
  const lama = aktif();
  const gabung = gabungPercakapan(untukDisimpan(), h.data.percakapan);
  st.daftar = [...gabung, ...kosong];
  const baru = st.daftar.find((c) => c.id === lama.id);
  if (baru && baru !== lama && !st.kirim) {
    if (baru.dihapus !== undefined) st.aktifId = '';
    else st.sesi.pulihkan(baru);
  } else if (baru && baru !== lama && st.kirim) st.daftar = st.daftar.map((c) => (c.id === lama.id ? lama : c));
  aktif();
  if (h.data.pengaturan && h.data.pengaturan.diubah > st.pengaturanDiubah) {
    st.pengaturan = { ...PENGATURAN_BAWAAN, ...h.data.pengaturan.nilai };
    st.pengaturanDiubah = h.data.pengaturan.diubah;
    await tulisAi('pengaturan', st.pengaturan).catch(() => undefined);
    await tulisAi('pengaturanDiubah', st.pengaturanDiubah).catch(() => undefined);
  }
  await tulisAi('percakapan', { daftar: untukDisimpan(), aktifId: st.aktifId } satisfies PenyimpanPercakapan).catch(() => undefined);
  st.sinkron = { ...st.sinkron, fase: 'ok', waktu: Date.now(), pesan: h.dilewati ? `${h.dilewati} butir rusak di GitHub dilewati.` : '' };
  if (manual) st.info = h.baruDariRemote ? `Sinkron selesai: ${h.baruDariRemote} percakapan diperbarui dari GitHub.` : 'Sinkron selesai.';
  gambarAi();
}

function buatRotasi(): void {
  st.rotasi = new PengaturRotasi({
    pengaturan: () => st.pengaturan,
    kunci: () => vs.kunci,
    klien: klienGemini(),
    penyimpan: { baca: async () => (await bacaAi<StatusRotasi>('status')) ?? null, tulis: (s) => tulisAi('status', s) },
  });
}

const ringkasHasil = (h: HasilSusun) => `${h.terjadwal} dari ${h.total} JP tertempatkan, ${h.sisa.length} beban belum penuh${h.sisa.length ? ` (${h.sisa.slice(0, 5).map((s) => `${s.jpSisa} JP: ${s.alasan.slice(0, 80)}`).join(' | ')})` : ''}`;

/** Brankas bisa dibuka dari tab Terapkan atau otomatis saat dimuat; sinkronkan rotasi dan pengamat bila perlu. */
function selaraskan(): void {
  if (siap() && !st.rotasi) {
    buatRotasi();
    pasangPengamatSusun((h) => st.sesi.catatHasilSusun(ringkasHasil(h)));
  } else if (!siap() && st.rotasi) {
    st.rotasi = null;
    pasangPengamatSusun(null);
  }
}

const simpanPengaturan = async () => {
  st.pengaturanDiubah = Date.now();
  await tulisAi('pengaturan', st.pengaturan);
  await tulisAi('pengaturanDiubah', st.pengaturanDiubah);
  jadwalkanSinkron();
};

function bacaPrefJendela(): { buka: boolean; lebar: boolean } {
  try {
    const j = JSON.parse(localStorage.getItem('aiJendela') ?? '{}') as { buka?: unknown; lebar?: unknown };
    return { buka: j.buka === true, lebar: j.lebar === true };
  } catch {
    return { buka: false, lebar: false };
  }
}
function simpanPrefJendela(): void {
  try {
    localStorage.setItem('aiJendela', JSON.stringify({ buka: st.buka, lebar: st.lebar }));
  } catch {
    /* peramban menolak penyimpanan: pilihan jendela tidak diingat */
  }
}

const UKURAN_BALON = 56;
const TEPI_BALON = 8;
interface PosBalon {
  /** jarak balon dari tepi kanan dan bawah layar (piksel) */
  kanan: number;
  bawah: number;
}
let posBalon: PosBalon | null = null;
let geserTerakhir = 0;

/** Menjaga balon tetap di dalam layar (mis. setelah layar diperkecil atau diputar). */
export function jepitBalon(p: PosBalon, lebar: number, tinggi: number): PosBalon {
  const maks = (total: number) => Math.max(TEPI_BALON, total - UKURAN_BALON - TEPI_BALON);
  return { kanan: Math.min(maks(lebar), Math.max(TEPI_BALON, Math.round(p.kanan))), bawah: Math.min(maks(tinggi), Math.max(TEPI_BALON, Math.round(p.bawah))) };
}
function bacaPosBalon(): PosBalon | null {
  try {
    const j = JSON.parse(localStorage.getItem('aiBalonPos') ?? 'null') as Partial<PosBalon> | null;
    return j && Number.isFinite(j.kanan) && Number.isFinite(j.bawah) ? { kanan: j.kanan as number, bawah: j.bawah as number } : null;
  } catch {
    return null;
  }
}
function simpanPosBalon(): void {
  try {
    if (posBalon) localStorage.setItem('aiBalonPos', JSON.stringify(posBalon));
    else localStorage.removeItem('aiBalonPos');
  } catch {
    /* penyimpanan ditolak: posisi tidak diingat */
  }
}
const stilBalon = (): string => {
  if (!posBalon) return '';
  const p = jepitBalon(posBalon, innerWidth, innerHeight);
  return `right:${p.kanan}px;bottom:${p.bawah}px;`;
};

/** Balon bisa digeser (tahan lalu seret); sentuhan singkat tetap membuka jendela. Dobel-klik mengembalikan ke pojok kanan bawah. */
function pasangGeserBalon(el: HTMLElement): void {
  let awal: { x: number; y: number; kanan: number; bawah: number } | null = null;
  let bergerak = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const r = el.getBoundingClientRect();
    awal = { x: e.clientX, y: e.clientY, kanan: innerWidth - r.right, bawah: innerHeight - r.bottom };
    bergerak = false;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!awal) return;
    const dx = e.clientX - awal.x;
    const dy = e.clientY - awal.y;
    if (!bergerak && Math.hypot(dx, dy) < 6) return;
    bergerak = true;
    posBalon = jepitBalon({ kanan: awal.kanan - dx, bawah: awal.bawah - dy }, innerWidth, innerHeight);
    el.style.right = `${posBalon.kanan}px`;
    el.style.bottom = `${posBalon.bawah}px`;
  });
  const selesai = (e: PointerEvent) => {
    if (!awal) return;
    awal = null;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (bergerak) {
      geserTerakhir = Date.now();
      simpanPosBalon();
    }
  };
  el.addEventListener('pointerup', selesai);
  el.addEventListener('pointercancel', selesai);
  el.addEventListener('dblclick', () => {
    posBalon = null;
    simpanPosBalon();
    el.style.right = '';
    el.style.bottom = '';
  });
}

async function muat(k: Konteks): Promise<void> {
  if (st.memuat || st.dimuat) return;
  st.memuat = true;
  try {
    await muatBrankas();
    const png = await bacaAi<PengaturanAi>('pengaturan');
    if (png) st.pengaturan = { ...PENGATURAN_BAWAAN, ...png };
    st.pengaturanDiubah = (await bacaAi<number>('pengaturanDiubah')) ?? 0;
    const simpan = await bacaAi<PenyimpanPercakapan>('percakapan');
    if (simpan && Array.isArray(simpan.daftar)) {
      const kosong = st.daftar.filter((c) => !adaIsi(c));
      st.daftar = [...simpan.daftar.map(buangSalinanProyek), ...kosong];
      const pilih = st.daftar.find((c) => c.id === simpan.aktifId && c.dihapus === undefined) ?? daftarAktif(st.daftar).find(adaIsi);
      if (pilih) {
        st.aktifId = pilih.id;
        st.sesi.pulihkan(pilih);
      }
    }
    const sk = await bacaAi<{ otomatis?: boolean }>('sinkronAi');
    if (sk && typeof sk.otomatis === 'boolean') st.sinkron.otomatis = sk.otomatis;
  } catch (e) {
    st.galat = `Tidak bisa membaca data asisten: ${e instanceof Error ? e.message : String(e)}`;
  }
  st.dimuat = true;
  st.memuat = false;
  selaraskan();
  gambarAi();
  if (vs.terbuka && vs.token && st.sinkron.otomatis) void jalankanSinkron(false);
  void k;
}

// ------------------------------------------------------------------------------------------------------ tampilan

const KELAS_TOMBOL_IKON = 'grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-200 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60';

function tombolIkon(aksi: string, ikon: string, judul: string, tambahan = ''): string {
  return `<button class="${KELAS_TOMBOL_IKON}" data-aksi="${aksi}" title="${esc(judul)}" aria-label="${esc(judul)}" ${tambahan}>${ikon}</button>`;
}

function statusKepala(): string {
  if (!st.dimuat) return 'Memuat…';
  if (!siap()) return 'Belum disiapkan';
  return `<span class="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle"></span>Siap · ${esc(st.pengaturan.model)}`;
}

function chipSinkron(): string {
  if (!st.dimuat || !siap()) return '';
  const s = st.sinkron;
  if (!vs.terbuka || !vs.token) {
    const terkunci = !!vs.brankas && !vs.terbuka;
    const judul = terkunci ? 'Riwayat hanya di perangkat ini; token GitHub terkunci (buka dengan PIN di Pengaturan)' : 'Riwayat hanya di perangkat ini; sinkron ke GitHub perlu token (opsional)';
    return `<button class="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-white/20" data-aksi="aiSinkron" title="${esc(judul)}">${IKON.sinkron}${terkunci ? 'Lokal · token terkunci' : 'Lokal'}</button>`;
  }
  const teks =
    s.fase === 'jalan' ? 'Menyinkronkan…'
    : s.fase === 'ok' ? `Tersinkron ${jam(s.waktu ?? Date.now())}`
    : s.fase === 'galat' ? 'Gagal sinkron'
    : 'Belum disinkron';
  const warna = s.fase === 'galat' ? 'bg-red-500/20 text-red-100' : s.fase === 'ok' ? 'bg-emerald-500/20 text-emerald-100' : 'bg-white/10 text-slate-200';
  return `<button class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${warna} hover:bg-white/20" data-aksi="aiSinkron" title="${esc(s.pesan || 'Sinkronkan riwayat dan pengaturan dengan GitHub')}">${IKON.sinkron}${esc(teks)}</button>`;
}

function kepala(): string {
  const dalam = st.layar !== 'chat';
  const kiri = dalam
    ? `<button class="${KELAS_TOMBOL_IKON}" data-aksi="aiLayar" data-layar="chat" title="Kembali ke percakapan" aria-label="Kembali ke percakapan">${IKON.kembali}</button>`
    : logoAi(34, 'shrink-0');
  const judul = st.layar === 'catatan' ? 'Catatan: belum bisa' : st.layar === 'riwayat' ? 'Riwayat percakapan' : st.layar === 'pengaturan' ? 'Pengaturan asisten' : 'Asisten Jadwal';
  // dua baris: judul utuh bersama tombol, status dan sinkron di baris bawah selebar jendela (judul tidak terpotong di jendela sempit)
  return `<div class="shrink-0 bg-navy-800 px-3 py-2 text-white"><div class="flex items-center gap-1">
    ${kiri}
    <div class="ml-1 min-w-0 flex-1 truncate text-[15px] font-bold leading-tight" title="${esc(judul)}">${judul}</div>
    ${siap() && st.layar !== 'riwayat' ? tombolIkon('aiLayar', IKON.riwayat, 'Riwayat percakapan', 'data-layar="riwayat"') : ''}
    ${siap() ? tombolIkon('aiBaru', IKON.baru, 'Percakapan baru') : ''}
    ${siap() && st.layar !== 'pengaturan' ? tombolIkon('aiLayar', IKON.atur, 'Pengaturan', 'data-layar="pengaturan"') : ''}
    <span class="hidden sm:inline-grid">${tombolIkon('aiLebar', IKON.lebar, st.lebar ? 'Persempit jendela' : 'Lebarkan jendela')}</span>
    ${tombolIkon('aiTutupJendela', IKON.tutup, 'Tutup (percakapan tersimpan)')}
  </div><div class="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300"><span class="min-w-0 truncate">${statusKepala()}</span>${chipSinkron()}</div></div>`;
}

const KELAS_KOTAK = 'mx-auto w-full max-w-md p-4';

function opsiIngat(): string {
  return PILIHAN_INGAT_HARI.map((h) => `<option value="${h}" ${h === vs.ingatHari ? 'selected' : ''}>${h === 0 ? 'Jangan ingat (PIN setiap sesi)' : `Ingat ${h} hari`}</option>`).join('');
}

/** Siapkan asisten: cukup kunci API, tanpa PIN. Bila ada brankas lama yang mungkin masih berisi kunci, tawarkan membukanya. */
function formBuat(): string {
  const lama = vs.kunciLamaMungkin
    ? `<div class="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3"><div class="text-sm font-semibold">Sudah pernah menyiapkan asisten dengan PIN?</div>
        <p class="mt-0.5 text-xs text-slate-500">Masukkan PIN lama: kunci API di brankas lama dipindahkan ke sini (tanpa PIN lagi), token GitHub tetap ber-PIN.</p>
        <div class="mt-2 flex flex-wrap gap-2"><input id="aiPin" type="password" class="isian min-w-0 flex-1" placeholder="PIN lama" autocomplete="current-password"><button class="tombol" data-aksi="aiBuka">Buka</button></div>
        <div class="mt-2"><button class="text-xs text-red-700 underline" data-aksi="aiHapusBrankas">Lupa PIN: hapus brankas lama</button></div></div>`
    : '';
  return `<div class="${KELAS_KOTAK}"><div class="mb-3 flex items-center gap-3">${logoAi(44)}<div><h2 class="text-lg font-bold leading-tight">Siapkan Asisten Jadwal</h2><p class="text-xs text-slate-500">Sekali saja di perangkat ini, cukup kunci API</p></div></div>
    <p class="text-sm text-slate-600">Asisten memakai Gemini dari akun Google Anda sendiri. Kunci API disimpan <b>hanya di peramban ini</b>; tidak pernah dikirim ke repo atau ke orang lain. Kunci gratis dibuat di <b>aistudio.google.com/apikey</b>.</p>
    <div class="mt-3 grid gap-2">
      <label class="text-sm">Label kunci<input id="aiLabel" class="isian mt-1 w-full" placeholder="mis. Akun pribadi"></label>
      <label class="text-sm">Kunci API Gemini<input id="aiKunciBaru" type="password" class="isian mt-1 w-full" autocomplete="off"></label></div>
    <div class="mt-3"><button class="tombol !bg-navy-600 !text-white" data-aksi="aiBuat">Simpan dan mulai</button></div>
    <p class="mt-2 text-xs text-slate-500">Siapa pun yang memakai peramban ini bisa memakai kunci Anda. Di komputer bersama, hapus kunci lewat Pengaturan setelah selesai. Tanpa token GitHub, perubahan hanya tersimpan di perangkat ini dan riwayat tidak disinkron (status Lokal).</p>${lama}</div>`;
}

/** Kartu token GitHub (opsional, ber-PIN) di Pengaturan. */
function kartuToken(kartu: string): string {
  const intro = `<h3 class="mb-1 font-bold">Token GitHub <span class="text-xs font-normal text-slate-500">(opsional)</span></h3>
      <p class="text-xs text-slate-500">Hanya untuk admin pemegang data asli: dipakai untuk menyinkronkan riwayat asisten, tombol Sinkron, dan tab Terapkan. Token disimpan terenkripsi dengan PIN. Tanpa token, asisten tetap bisa dipakai; statusnya Lokal.</p>`;
  if (!vs.brankas) {
    return `<div class="${kartu}">${intro}
      <div class="mt-2 grid gap-2"><input id="aiToken" type="password" class="isian w-full" placeholder="Token GitHub (github_pat_…)" autocomplete="off">
        <div class="grid grid-cols-2 gap-2"><input id="aiPin" type="password" class="isian min-w-0" placeholder="PIN (min. ${PIN_MINIMAL})" autocomplete="new-password"><input id="aiPin2" type="password" class="isian min-w-0" placeholder="Ulangi PIN" autocomplete="new-password"></div>
        <label class="text-sm">PIN diingat perangkat ini<select id="aiIngat" class="isian mt-1 w-full">${opsiIngat()}</select></label>
        <button class="tombol" data-aksi="aiBuatToken">Simpan token</button></div>
      <p class="mt-1 text-xs text-slate-500">PIN tidak bisa dipulihkan. Bila lupa, hapus token lalu masukkan lagi.</p></div>`;
  }
  if (!vs.terbuka) {
    return `<div class="${kartu}">${intro}
      <div class="mt-2 grid gap-2"><input id="aiPin" type="password" class="isian w-full" placeholder="PIN" autocomplete="current-password"><select id="aiIngat" class="isian w-full" aria-label="Lama PIN diingat">${opsiIngat()}</select><button class="tombol" data-aksi="aiBuka">Buka token</button></div>
      <div class="mt-2"><button class="text-xs text-red-700 underline" data-aksi="aiHapusBrankas">Lupa PIN: hapus token</button></div></div>`;
  }
  return `<div class="${kartu}">${intro}
      <div class="mt-2 text-xs text-slate-600">${vs.token ? `Token tersimpan (<span class="font-mono">${esc(samarkan(vs.token))}</span>), dipakai juga oleh tab Terapkan dan tombol Sinkron.` : 'Brankas terbuka, tetapi belum ada token.'}</div>
      <div class="mt-1 flex flex-wrap gap-2"><input id="aiToken" type="password" class="isian min-w-0 flex-1" placeholder="${vs.token ? 'Ganti token (github_pat_…)' : 'Token GitHub (github_pat_…)'}" autocomplete="off"><button class="tombol" data-aksi="aiSimpanToken">Simpan token</button></div>
      <p class="mt-2 text-xs text-slate-500">${vs.ingatSampai ? `PIN diingat sampai ${esc(new Date(vs.ingatSampai).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}.` : 'PIN tidak diingat; diminta setiap peramban dibuka.'} Yang tersimpan hanya kunci turunan yang tidak bisa diekspor, bukan PIN dan bukan token.</p>
      <label class="mt-2 block text-sm">Lama PIN diingat<select id="aiIngat" class="isian mt-1 w-full">${opsiIngat()}</select></label>
      <div class="mt-2 flex flex-wrap items-end gap-2"><button class="tombol" data-aksi="aiKunci">Kunci token sekarang</button><button class="tombol !text-red-700" data-aksi="aiHapusBrankas">Hapus token</button></div>
      <div class="mt-2 flex flex-wrap items-end gap-2"><label class="min-w-0 flex-1 text-sm">PIN baru<input id="aiPinBaru" type="password" class="isian mt-1 w-full" autocomplete="new-password"></label><button class="tombol" data-aksi="aiGantiPin">Ganti PIN</button></div></div>`;
}

const CONTOH = [
  { judul: 'Tanya data', daftar: ['Kapan ASAS dimulai dan kelas apa saja yang libur saat itu?', 'Kegiatan apa saja yang ada di bulan Desember?'] },
  { judul: 'Ubah kalender', daftar: ['Tanggal 5 Desember ada rapat dinas', 'UKK diundur 1 minggu', 'Buat kegiatan ASTS dari 7 sampai 11 Desember, kelas XII tidak aktif'] },
  { judul: 'Ubah jadwal', daftar: ['Jadikan PRE kelas XII TE 1 enam JP', 'Guru BEN tidak tersedia Senin jam 1 dan 2', 'Susun rekomendasi jadwal untuk semester ini'] },
];

function keadaanKosong(): string {
  return `<div class="px-3 py-4 text-center">${logoAi(56, 'mx-auto')}<h3 class="mt-2 text-base font-bold">Apa yang ingin Anda ketahui atau ubah?</h3>
    <p class="mx-auto mt-1 max-w-xs text-xs text-slate-500">Tulis dengan bahasa sehari-hari. Asisten menjawab dari data tersimpan dan mengusulkan perubahan. <b>Tidak ada yang berubah sebelum Anda menekan Terapkan.</b></p>
    <div class="mt-3 space-y-3 text-left">${CONTOH.map((c) => `<div><div class="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">${c.judul}</div><div class="flex flex-wrap gap-1.5">${c.daftar.map((t) => `<button class="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-left text-xs text-slate-700 shadow-sm hover:border-navy-600 hover:text-navy-600" data-aksi="aiContoh" data-teks="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`).join('')}</div></div>`;
}

const IKON_SALIN = '<svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="9" height="10" rx="2"/><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>';
const tombolSalin = (g: Giliran, kelas = 'text-slate-400 hover:text-slate-700') => `<button type="button" class="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] ${kelas}" data-aksi="aiSalin" data-id="${g.id}" title="Salin pesan ini" aria-label="Salin pesan ini">${IKON_SALIN}<span>Salin</span></button>`;

/** Teks polos satu pesan untuk disalin: isi pesan ditambah pertanyaan dan catatan "belum bisa" bila ada. */
export function teksUntukSalin(g: Giliran): string {
  return [g.teks, g.pertanyaan ? `Asisten bertanya: ${g.pertanyaan}` : '', ...(g.tidakBisa?.length ? ['Belum bisa:', ...g.tidakBisa.map((x) => `- ${x}`)] : [])].filter(Boolean).join('\n');
}

function giliranHtml(g: Giliran, terakhir: boolean): string {
  const waktu = g.waktu ? `<div class="mt-0.5 text-[10px] text-slate-400">${jam(g.waktu)}</div>` : '';
  if (g.peran === 'admin') return `<div class="flex flex-col items-end"><div class="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-navy-600 px-3 py-2 text-sm text-white">${g.lampiran?.length ? `<div class="mb-1 text-[11px] opacity-80">📎 ${esc(g.lampiran.join(', '))}</div>` : ''}${esc(g.teks)}</div><div class="flex items-center gap-1">${waktu}${tombolSalin(g)}</div></div>`;
  if (g.peran === 'sistem')
    return `<div class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"><div class="font-semibold">Pesan belum terkirim</div><div class="mt-0.5">${formatTeks(g.teks)}</div><div class="mt-1">${tombolSalin(g, 'text-red-700 hover:text-red-900')}</div>${terakhir ? '<div class="mt-2"><button class="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-800 hover:bg-red-100" data-aksi="aiUlang">Coba lagi</button></div>' : ''}</div>`;
  const galat = g.galat.length ? `<div class="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800"><div class="font-semibold">Usulan belum bisa dipakai</div>${g.galat.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : '';
  const tanya = g.pertanyaan ? `<div class="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900"><span class="font-semibold">Asisten bertanya:</span> ${esc(g.pertanyaan)}</div>` : '';
  const tb = g.tidakBisa?.length ? `<div class="mt-2 rounded-lg bg-slate-100 p-2 text-xs text-slate-700"><div class="font-semibold">Belum bisa, dicatat untuk dibahas:</div>${g.tidakBisa.map((x) => `<div>• ${esc(x)}</div>`).join('')}</div>` : '';
  const kartu = g.rencana
    ? kartuUsulan(g, { dikecualikan: st.dikecualikan.get(g.id) ?? new Set(), bisaUrungkan: st.terakhir?.id === g.id && !!kRef && JSON.stringify(kRef.p) === st.terakhir.snap, waktu: jam, lengkapi: kRef ? (t) => beriNama(t, kRef!.p) : undefined })
    : '';
  const susun = kRef ? panelSusun(kRef, g) : '';
  return `<div class="flex items-start gap-2">${logoAi(24, 'mt-1 shrink-0')}<div class="min-w-0 max-w-[92%]"><div class="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm"><div class="break-words">${formatTeks(g.teks)}</div>${tanya}${tb}${kartu}${susun}${galat}</div><div class="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400"><span>${g.waktu ? `${jam(g.waktu)} · ` : ''}${esc(g.sumber ?? '')}</span>${tombolSalin(g)}</div></div></div>${waktu ? '' : ''}`;
}

const IKON_KLIP = '<svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 9.5l-6 6a4 4 0 0 1-5.7-5.7l6.4-6.4a2.7 2.7 0 0 1 3.8 3.8l-6.4 6.4a1.3 1.3 0 0 1-1.9-1.9l5.7-5.7"/></svg>';

/** Lampiran yang menunggu dikirim, sebagai pil yang bisa dilepas. */
function chipLampiran(): string {
  const item = [...st.lampiran.map((l, i) => ({ nama: l.nama, jenis: 'l', i })), ...st.tabel.map((t, i) => ({ nama: t.nama + (t.terpotong ? ' (dipotong)' : ''), jenis: 't', i }))];
  const baca = st.membacaBerkas ? '<span class="text-xs text-slate-500">Membaca berkas…</span>' : '';
  if (!item.length && !baca) return '';
  return `<div class="mb-1.5 flex flex-wrap items-center gap-1.5">${item.map((x) => `<span class="inline-flex max-w-full items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2 pr-0.5 text-xs"><span class="truncate">${esc(x.nama)}</span><button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-full text-red-600 hover:bg-red-50" data-aksi="aiLampirHapus" data-j="${x.jenis}" data-i="${x.i}" aria-label="Lepas ${esc(x.nama)}">✕</button></span>`).join('')}${baca}</div>`;
}

function renderChat(k: Konteks): string {
  const c = aktif();
  const ktx = ktxAktif(k);
  const adaTampil = st.sesi.tampil.length > 0;
  const terakhirId = st.sesi.tampil.at(-1)?.id;
  const riwayat = adaTampil ? st.sesi.tampil.map((g) => giliranHtml(g, g.id === terakhirId)).join('') : keadaanKosong();
  const berpikir = st.kirim
    ? `<div class="flex items-center gap-2 text-sm text-slate-500">${logoAi(24, 'shrink-0')}<span class="rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm">Asisten sedang menyusun jawaban<span class="animate-pulse">…</span></span></div>`
    : '';
  return `<div class="shrink-0 border-b border-slate-200 bg-slate-50 px-3 py-2"><label class="flex items-center gap-2 text-xs text-slate-600"><span class="shrink-0 font-semibold">Sasaran</span>
      <select id="aiSasaran" class="isian min-w-0 flex-1 !py-1 text-xs" aria-label="Sasaran perubahan beban dan aturan">${opsiSasaran(k)}</select></label>
      <div class="mt-1 text-[11px] leading-snug text-slate-500">Beban dan aturan diterapkan pada <b>${esc(labelKtx(k, ktx))}</b>; kalender berlaku untuk seluruh tahun. Perintah boleh menyebut periode lain atau semua semester dan kegiatan (mis. "di semua periode").${c.sasaran.mode === 'tetap' ? '' : ' Sasaran mengikuti tampilan di belakang.'}</div></div>
    <div id="aiRiwayat" class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-100/70 p-3" aria-live="polite">${riwayat}${berpikir}</div>
    ${st.galat ? `<div class="shrink-0 bg-red-50 px-3 py-1.5 text-xs text-red-800">${esc(st.galat)}</div>` : ''}
    <div class="shrink-0 border-t border-slate-200 bg-white p-2">${chipLampiran()}<div class="flex items-end gap-2"><button class="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40" data-aksi="aiLampir" ${st.kirim || st.membacaBerkas || st.lampiran.length + st.tabel.length >= MAKS_LAMPIRAN ? 'disabled' : ''} title="Lampirkan foto, PDF, Excel, CSV, atau teks" aria-label="Lampirkan berkas">${IKON_KLIP}</button><textarea id="aiTeks" rows="2" class="isian max-h-40 min-h-[44px] w-full resize-none" placeholder="${st.lampiran.length + st.tabel.length ? 'Tulis perintah untuk lampiran (boleh kosong: hanya dibaca)…' : 'Tulis permintaan atau pertanyaan…'}" ${st.kirim ? 'disabled' : ''}>${esc(st.teks)}</textarea>
      <button class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-600 text-white shadow-sm hover:bg-[#1c3a98] disabled:opacity-40" data-aksi="aiKirim" ${st.kirim ? 'disabled' : ''} title="Kirim (Ctrl+Enter)" aria-label="Kirim">${IKON.kirim}</button></div>
      ${st.lampiran.length + st.tabel.length ? '<div class="mt-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] leading-snug text-amber-900"><b>Lampiran dikirim ke Google dengan seluruh isinya</b> (nama, NIP, atau data pribadi yang tampak di gambar atau dokumen ikut terkirim). Pastikan aman. Berkas tidak disimpan di riwayat; asisten membacanya dulu sebagai tabel untuk Anda periksa.</div>' : '<div class="mt-1 text-[10px] leading-snug text-slate-400">Yang dikirim ke Google hanya kode guru, mapel, kelas, ruang, beban, aturan, dan kalender; nama lengkap, NIP, dan tanggal lahir tidak ikut. Lampiran (foto, PDF, Excel) dikirim utuh bila Anda menambahkannya.</div>'}</div>`;
}

interface EntriCatatan {
  id: string;
  judul: string;
  waktu: number;
  permintaan: string;
  daftar: string[];
}

/** Permintaan yang dijawab asisten dengan "belum bisa", dikumpulkan dari semua percakapan (ikut tersinkron bersama riwayat). */
function kumpulCatatan(): EntriCatatan[] {
  const hasil: EntriCatatan[] = [];
  for (const c of daftarAktif(st.daftar)) {
    let admin = '';
    for (const g of c.tampil) {
      if (g.peran === 'admin') admin = g.teks;
      else if (g.peran === 'ai' && g.tidakBisa?.length) hasil.push({ id: c.id, judul: judulTampil(c), waktu: g.waktu ?? c.diubah, permintaan: admin, daftar: g.tidakBisa });
    }
  }
  return hasil.sort((a, b) => b.waktu - a.waktu);
}

function teksCatatan(daftar: EntriCatatan[]): string {
  return daftar.map((e) => `[${new Date(e.waktu).toLocaleString('id-ID')}] Permintaan: ${e.permintaan}\n${e.daftar.map((x) => `- ${x}`).join('\n')}`).join('\n\n');
}

function renderCatatan(): string {
  const daftar = kumpulCatatan();
  const kartu = daftar.map((e) => `<div class="rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm"><div class="flex items-center gap-2 text-[11px] text-slate-400"><span>${esc(new Date(e.waktu).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}</span><span class="min-w-0 flex-1 truncate">${esc(e.judul)}</span><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="aiBukaPercakapan" data-id="${esc(e.id)}">Buka</button></div>
    <div class="mt-1 whitespace-pre-wrap break-words font-semibold">${esc(e.permintaan || '(permintaan tidak tercatat)')}</div>
    <ul class="mt-1 list-disc pl-4 text-slate-700">${e.daftar.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
  return `<div class="shrink-0 border-b border-slate-200 p-3 text-xs text-slate-600">Permintaan yang dijawab asisten dengan "belum bisa". Tidak perlu dicatat manual: semuanya diambil dari riwayat percakapan (ikut tersinkron ke repo), jadi bisa dibedah bersama nanti.<div class="mt-2 flex items-center gap-2"><span class="text-slate-500">${daftar.length} catatan</span>${daftar.length ? '<button class="tombol !py-0.5 !text-xs" data-aksi="aiSalinCatatan">Salin semua</button>' : ''}</div></div>
    <div class="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-100/70 p-3">${kartu || '<p class="py-6 text-center text-sm text-slate-500">Belum ada permintaan yang tidak bisa dipenuhi.</p>'}</div>`;
}

function renderRiwayat(): string {
  const q = st.cari.trim().toLowerCase();
  const semua = daftarAktif(st.daftar).filter(adaIsi).filter((c) => !q || judulTampil(c).toLowerCase().includes(q) || c.tampil.some((g) => g.teks.toLowerCase().includes(q)));
  const baris = semua
    .map((c) => {
      const menunggu = jumlahMenunggu(c);
      const pesan = c.tampil.filter((g) => g.peran === 'admin').length;
      const sama = c.id === st.aktifId;
      return `<div class="group flex items-stretch gap-1 rounded-xl border ${sama ? 'border-navy-600 bg-sky-50' : 'border-slate-200 bg-white'} shadow-sm">
        <button class="min-w-0 flex-1 px-3 py-2 text-left" data-aksi="aiBukaPercakapan" data-id="${esc(c.id)}"><div class="truncate text-sm font-semibold">${esc(judulTampil(c))}</div><div class="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500"><span>${esc(tanggalPendek(c.diubah))}</span><span>${pesan} pesan</span>${menunggu ? `<span class="rounded-full bg-amber-100 px-1.5 text-amber-800">${menunggu} usulan menunggu</span>` : ''}${sama ? '<span class="rounded-full bg-navy-600 px-1.5 text-white">aktif</span>' : ''}</div></button>
        <div class="flex shrink-0 flex-col justify-center border-l border-slate-100 px-1"><button class="rounded p-1 text-xs text-slate-500 hover:bg-slate-100" data-aksi="aiGantiNama" data-id="${esc(c.id)}" title="Ganti nama" aria-label="Ganti nama">✎</button><button class="rounded p-1 text-xs text-red-600 hover:bg-red-50" data-aksi="aiHapusPercakapan" data-id="${esc(c.id)}" title="Hapus percakapan" aria-label="Hapus percakapan">✕</button></div></div>`;
    })
    .join('');
  return `<div class="shrink-0 border-b border-slate-200 p-3"><div class="flex gap-2"><input id="aiCari" class="isian min-w-0 flex-1" placeholder="Cari percakapan…" value="${esc(st.cari)}"><button class="tombol !bg-navy-600 !text-white" data-aksi="aiBaru">+ Baru</button></div>
      <div class="mt-1 text-[11px] text-slate-500"><button class="mr-2 underline" data-aksi="aiLayar" data-layar="catatan">Catatan: belum bisa (${kumpulCatatan().length})</button>${semua.length} percakapan${st.sinkron.fase === 'ok' ? ` · tersinkron ${jam(st.sinkron.waktu ?? Date.now())}` : vs.token ? ' · belum disinkron' : ''}</div></div>
    <div class="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-100/70 p-3">${baris || '<p class="py-6 text-center text-sm text-slate-500">Belum ada percakapan tersimpan.</p>'}</div>`;
}

function renderPengaturan(): string {
  const ringkas = st.rotasi?.ringkas() ?? [];
  const tidakSah = st.rotasi?.status.tidakSah ?? {};
  const barisKunci = vs.kunci
    .map((x) => `<div class="border-t border-slate-100 py-2 text-sm">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="min-w-0 max-w-full break-words font-semibold">${esc(x.label)}</span><span class="font-mono text-xs text-slate-500">${esc(samarkan(x.nilai))}</span>${tidakSah[x.id] ? '<span class="lencana bg-red-100 text-red-800">tidak sah</span>' : x.aktif ? '<span class="lencana bg-emerald-100 text-emerald-800">aktif</span>' : '<span class="lencana bg-slate-200 text-slate-700">nonaktif</span>'}</div>
      ${st.uji[x.id] ? `<div class="mt-0.5 break-words text-xs text-slate-600">${esc(st.uji[x.id] ?? '')}</div>` : ''}
      <div class="mt-1.5 flex flex-wrap gap-1.5"><button class="tombol !py-0.5 !text-xs" data-aksi="aiUji" data-id="${esc(x.id)}">Uji</button><button class="tombol !py-0.5 !text-xs" data-aksi="aiAktif" data-id="${esc(x.id)}">${x.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button><button class="tombol !py-0.5 !text-xs !text-red-700" data-aksi="aiHapusKunci" data-id="${esc(x.id)}">Hapus</button></div></div>`)
    .join('');
  const pakai = ringkas
    .map((r) => `<tr class="border-t border-slate-100"><td class="py-0.5 pr-2">${esc(r.label)}</td><td class="pr-2 font-mono text-xs">${esc(r.model)}</td><td class="pr-2 text-right">${r.permintaanHariIni} / ${r.batasHarian}</td></tr>`)
    .join('');
  const galat = (st.rotasi?.status.galat ?? []).slice(0, 5).map((g) => `<div>${esc(new Date(g.t).toLocaleTimeString('id-ID'))} · ${esc(g.kunci)} · ${esc(g.model)} · ${g.status}: ${esc(g.pesan)}</div>`).join('');
  const sk = st.sinkron;
  const adaToken = vs.terbuka && !!vs.token;
  const kartu = 'rounded-xl border border-slate-200 bg-white p-3 shadow-sm';
  return `<div class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-100/70 p-3">
    ${st.info ? `<div class="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">${esc(st.info)}</div>` : ''}
    <div class="${kartu}"><h3 class="mb-1 font-bold">Sinkron ke GitHub</h3>
      <p class="text-xs text-slate-600">Riwayat percakapan dan pengaturan model disalin ke <span class="font-mono">data/admin/ai.json</span> di repo (digabung per percakapan; yang terakhir diubah menang). Kunci API dan token tidak ikut. <b>Repo ini publik: isi percakapan dapat dibaca siapa pun yang tahu alamatnya, jadi jangan menulis data pribadi di chat.</b></p>
      ${adaToken ? '' : '<p class="mt-2 rounded bg-slate-50 p-2 text-xs text-slate-600"><b>Status: Lokal.</b> Riwayat hanya tersimpan di perangkat ini sampai token GitHub diisi di bawah. Ini bukan galat.</p>'}
      <label class="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" id="aiOtomatis" ${sk.otomatis ? 'checked' : ''}> Sinkron otomatis setelah percakapan berubah</label>
      <div class="mt-2 flex flex-wrap items-center gap-2"><button class="tombol !bg-navy-600 !text-white" data-aksi="aiSinkron" ${sk.fase === 'jalan' || !adaToken ? 'disabled' : ''}>${sk.fase === 'jalan' ? 'Menyinkronkan…' : 'Sinkron sekarang'}</button><span class="text-xs ${sk.fase === 'galat' ? 'text-red-700' : 'text-slate-500'}">${esc(sk.fase === 'galat' ? (sk.pesan ?? '') : sk.fase === 'ok' ? `Terakhir ${jam(sk.waktu ?? Date.now())}${sk.pesan ? ` · ${sk.pesan}` : ''}` : '')}</span></div>
</div>
    ${kartuToken(kartu)}
    <div class="${kartu}"><h3 class="mb-2 font-bold">Kunci API</h3>
      <div>${barisKunci || '<p class="text-sm text-slate-500">Belum ada kunci.</p>'}</div>
      <div class="mt-3 grid min-w-0 gap-2 border-t border-slate-100 pt-3"><input id="aiLabel" class="isian min-w-0" placeholder="Label"><input id="aiKunciBaru" type="password" class="isian min-w-0" placeholder="Kunci API Gemini" autocomplete="off"><button class="tombol" data-aksi="aiTambahKunci">Tambah kunci</button></div>
      <p class="mt-1 text-xs text-slate-500">Banyak kunci dari akun berbeda memperbesar jatah gratis: model utama dicoba di semua kunci dulu sebelum turun ke model cadangan.</p>
      <p class="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-500">Kunci API disimpan tanpa PIN di peramban ini saja. Siapa pun yang memakai peramban ini bisa memakainya; di komputer bersama, hapus setelah selesai.</p>
      <div class="mt-1"><button class="tombol !text-xs !text-red-700" data-aksi="aiHapusSemuaKunci">Hapus semua kunci dari perangkat ini</button></div></div>
    <div class="${kartu}"><h3 class="mb-2 font-bold">Model dan batas</h3>
      <label class="text-sm">Model utama<input id="aiModel" list="aiDaftarModel" class="isian mt-1 w-full" value="${esc(st.pengaturan.model)}"></label>
      <datalist id="aiDaftarModel">${MODEL_REKOMENDASI.map((m) => `<option value="${esc(m.model)}">`).join('')}</datalist>
      <label class="mt-2 block text-sm">Model cadangan (satu per baris, berurutan)<textarea id="aiCadangan" rows="4" class="isian mt-1 w-full font-mono text-xs">${esc(st.pengaturan.cadangan.join('\n'))}</textarea></label>
      <div class="mt-2 grid grid-cols-2 gap-2"><label class="text-sm">Batas per menit<input id="aiRpm" type="number" min="1" class="isian mt-1 w-full" value="${st.pengaturan.rpm}"></label><label class="text-sm">Batas per hari<input id="aiRpd" type="number" min="1" class="isian mt-1 w-full" value="${st.pengaturan.rpd}"></label></div>
      <div class="mt-2 flex gap-2"><button class="tombol" data-aksi="aiSimpanModel">Simpan</button><button class="tombol" data-aksi="aiBawaan">Kembalikan bawaan</button></div>
      <p class="mt-1 text-xs text-slate-500">Batas per kunci per model. Bila Google melaporkan batas yang lebih kecil, batas itu yang dipakai. Pengaturan ini ikut tersinkron.</p></div>
    <div class="${kartu}"><h3 class="mb-2 font-bold">Pemakaian hari ini</h3>
      <table class="w-full text-sm"><thead class="text-left text-xs text-slate-500"><tr><th>Kunci</th><th>Model</th><th class="text-right">Permintaan / batas</th></tr></thead><tbody>${pakai || '<tr><td colspan="3" class="py-1 text-slate-500">Belum ada pemakaian.</td></tr>'}</tbody></table>
      ${galat ? `<div class="mt-2 rounded bg-slate-50 p-2 text-xs text-slate-600"><div class="font-semibold">Galat terakhir</div>${galat}</div>` : ''}
      <div class="mt-2"><button class="tombol !text-xs" data-aksi="aiResetStatus">Reset catatan batas</button></div></div></div>`;
}

/** Isi jendela (kepala dan badan) menurut keadaan sekarang; dipakai juga oleh uji. */
export function renderAi(k: Konteks): string {
  kRef = k;
  if (!st.dimuat) {
    void muat(k);
    return '<div class="p-4 text-sm text-slate-500">Memuat…</div>';
  }
  selaraskan();
  const banner = !siap() && (st.galat || st.info) ? `<div class="mx-auto w-full max-w-md px-4 pt-3"><div class="rounded-lg ${st.galat ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'} p-2 text-sm">${esc(st.galat || st.info)}</div></div>` : '';
  let badan: string;
  if (!siap()) badan = `<div class="min-h-0 flex-1 overflow-y-auto">${banner}${formBuat()}</div>`;
  else if (st.layar === 'pengaturan') badan = renderPengaturan();
  else if (st.layar === 'riwayat') badan = renderRiwayat();
  else if (st.layar === 'catatan') badan = renderCatatan();
  else badan = renderChat(k);
  return `${kepala()}${badan}`;
}

function balon(): string {
  const menunggu = jumlahMenunggu(aktif()) + kerjaMenunggu();
  return `<button style="touch-action:none;${stilBalon()}" class="pointer-events-auto fixed bottom-20 right-4 z-[70] sm:bottom-4 grid h-14 w-14 touch-none select-none place-items-center rounded-full bg-navy-800 shadow-xl ring-2 ring-white hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-navy-600 ${st.kirim || kerjaJalan() ? 'animate-pulse' : ''}" data-aksi="aiBalon" title="Asisten Jadwal (tahan lalu seret untuk memindahkan; klik dua kali untuk mengembalikan)" aria-label="Buka Asisten Jadwal">${logoAi(46)}${menunggu ? `<span class="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[11px] font-bold text-slate-900 ring-2 ring-white">${menunggu}</span>` : ''}</button>`;
}

function jendela(k: Konteks): string {
  const lebar = st.lebar ? 'sm:w-[min(55vw,860px)]' : 'sm:w-[min(32vw,520px)]';
  return `<section id="aiJendela" role="dialog" aria-label="Asisten Jadwal" class="pointer-events-auto fixed inset-x-2 bottom-2 top-14 z-[70] flex flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/15 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-[4.5rem] sm:min-w-[380px] ${lebar}">${renderAi(k)}</section>`;
}

const layarKecil = () => typeof matchMedia === 'function' && matchMedia('(max-width: 639px)').matches;

/** Di ponsel, jendela mengikuti area yang terlihat (papan ketik tidak menutupi kolom pesan). */
function aturViewport(): void {
  const el = document.getElementById('aiJendela');
  if (!el) return;
  const vv = typeof visualViewport !== 'undefined' ? visualViewport : null;
  if (vv && layarKecil()) {
    el.style.top = `${Math.round(vv.offsetTop + 56)}px`;
    el.style.bottom = 'auto';
    el.style.height = `${Math.max(240, Math.round(vv.height - 56 - 8))}px`;
  } else {
    el.style.top = '';
    el.style.bottom = '';
    el.style.height = '';
  }
}

/** Menggambar ulang balon dan jendela sambil mempertahankan fokus, kursor, dan posisi gulir. */
function gambarAi(): void {
  if (!akar || !kRef) return;
  const k = kRef;
  const aktifEl = document.activeElement as (HTMLInputElement | HTMLTextAreaElement | null);
  const idFokus = aktifEl && akar.contains(aktifEl) ? aktifEl.id : '';
  const awal = idFokus ? aktifEl?.selectionStart : null;
  const akhir = idFokus ? aktifEl?.selectionEnd : null;
  const lama = document.getElementById('aiRiwayat');
  const gulirLama = lama?.scrollTop ?? 0;
  const dasarLama = lama ? lama.scrollHeight - lama.clientHeight - lama.scrollTop < 40 : true;
  const gulirIsi = akar.querySelector<HTMLElement>('#aiJendela > .overflow-y-auto')?.scrollTop ?? 0;
  akar.innerHTML = st.buka ? jendela(k) : balon();
  if (!st.buka) {
    const b = akar.querySelector<HTMLElement>('[data-aksi=aiBalon]');
    if (b) pasangGeserBalon(b);
  }
  aturViewport();
  const baru = document.getElementById('aiRiwayat');
  if (baru) baru.scrollTop = st.gulirBawah || dasarLama ? baru.scrollHeight : gulirLama;
  const isi = akar.querySelector<HTMLElement>('#aiJendela > .overflow-y-auto');
  if (isi) isi.scrollTop = gulirIsi;
  st.gulirBawah = false;
  const ta = document.getElementById('aiTeks') as HTMLTextAreaElement | null;
  if (ta) aturTinggi(ta);
  if (idFokus) {
    const el = document.getElementById(idFokus) as HTMLInputElement | HTMLTextAreaElement | null;
    if (el) {
      el.focus();
      if (awal !== null && awal !== undefined && akhir !== null && akhir !== undefined && 'setSelectionRange' in el && el.type !== 'password' && el.type !== 'checkbox') {
        try {
          el.setSelectionRange(awal, akhir);
        } catch {
          /* jenis isian tanpa seleksi */
        }
      }
    }
  }
}

function aturTinggi(ta: HTMLTextAreaElement): void {
  ta.style.height = 'auto';
  ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
}

let tandaTerakhir = '';
/** Dipanggil setelah aplikasi menggambar ulang: memperbarui jendela hanya bila sasaran atau lencana berubah (tidak mengganggu pengetikan). */
export function segarkanAi(): void {
  if (!akar || !kRef || !st.dimuat) return;
  const k = kRef;
  const tanda = [st.buka, st.layar, labelKtx(k, konteksInstruksi(k)), vs.terbuka, siap(), aktif().sasaran.mode, jumlahMenunggu(aktif()), daftarSemester(k.p).length, k.p.kalender.length].join('|');
  if (tanda === tandaTerakhir) return;
  tandaTerakhir = tanda;
  if (document.activeElement && akar.contains(document.activeElement) && (document.activeElement as HTMLElement).id === 'aiTeks') return;
  gambarAi();
}

/** Entri riwayat penjaga: tombol/gestur Kembali di HP menutup jendela Asisten, bukan meninggalkan halaman. */
let penjagaRiwayat = false;
let menungguKembali = false;

function selaraskanRiwayat(): void {
  if (st.buka && !penjagaRiwayat) {
    history.pushState({ ...(history.state ?? {}), aiJendela: 1 }, '', location.href);
    penjagaRiwayat = true;
  } else if (!st.buka && penjagaRiwayat) {
    penjagaRiwayat = false;
    menungguKembali = true;
    history.back();
  }
}

function bukaJendela(buka: boolean): void {
  st.buka = buka;
  selaraskanRiwayat();
  simpanPrefJendela();
  st.gulirBawah = true;
  gambarAi();
  if (buka && !layarKecil()) document.getElementById('aiTeks')?.focus();
}

// --------------------------------------------------------------------------------------------------- aksi

async function bukaDengan(k: Konteks, pin: string): Promise<void> {
  // kotak "PIN lama" di layar siapkan tidak punya pilihan lama ingat: pakai setelan yang ada
  const hari = document.getElementById('aiIngat') ? Number(nilai('aiIngat')) : NaN;
  if (Number.isInteger(hari) && PILIHAN_INGAT_HARI.includes(hari as (typeof PILIHAN_INGAT_HARI)[number])) await aturIngat(hari);
  await bukaDenganPin(pin);
  selaraskan();
  st.galat = '';
  gambarAi();
  if (vs.token && st.sinkron.otomatis) void jalankanSinkron(false);
  void k;
}

/** Membaca berkas pilihan admin di perangkat (gambar diperkecil, Excel/CSV menjadi tabel) lalu menaruhnya sebagai lampiran. */
async function tambahBerkas(berkas: File[]): Promise<void> {
  if (!berkas.length) return;
  st.membacaBerkas = true;
  st.galat = '';
  gambarAi();
  for (const b of berkas) {
    if (st.lampiran.length + st.tabel.length >= MAKS_LAMPIRAN) {
      st.galat = `Paling banyak ${MAKS_LAMPIRAN} lampiran sekali kirim.`;
      break;
    }
    const h = await siapkanBerkas(b);
    if (!h.ok) st.galat = h.galat;
    else {
      if (h.lampiran) st.lampiran.push(h.lampiran);
      if (h.tabel) st.tabel.push(h.tabel);
    }
  }
  st.membacaBerkas = false;
  gambarAi();
}

async function kirim(k: Konteks, teksUlang?: string, ulang?: { lampiran: Lampiran[]; tabel: TabelLampiran[] }): Promise<void> {
  const lampiran = ulang?.lampiran ?? st.lampiran;
  const tabel = ulang?.tabel ?? st.tabel;
  const adaLampiran = lampiran.length + tabel.length > 0;
  const teks = (teksUlang ?? st.teks).trim() || (adaLampiran ? 'Baca lampiran ini dan tulis isinya sebagai tabel.' : '');
  if (!teks || st.kirim) return;
  st.berkasTerakhir = adaLampiran ? { lampiran, tabel } : null;
  if (!ulang) {
    st.lampiran = [];
    st.tabel = [];
  }
  st.teks = '';
  st.kirim = true;
  st.galat = '';
  st.gulirBawah = true;
  const janji = st.sesi.kirim(teks, k.p, ktxAktif(k), lampiran, tabel);
  gambarAi();
  try {
    await janji;
    const usulan = st.sesi.tampil.at(-1);
    if (usulan && lampiran.length) lampiranUsulan.set(`${st.aktifId}:${usulan.id}`, lampiran);
  } catch (e) {
    st.galat = `Gagal: ${e instanceof Error ? e.message : String(e)}`;
    st.teks = teks;
    if (!ulang) {
      st.lampiran = lampiran;
      st.tabel = tabel;
    }
  }
  st.kirim = false;
  st.gulirBawah = true;
  tandaiUbah();
  gambarAi();
}

function terapkan(k: Konteks, g: Giliran): void {
  const r = g.rencana;
  if (!r || r.status !== 'menunggu') return;
  const ktx = ktxAktif(k);
  const dik = st.dikecualikan.get(g.id) ?? new Set<number>();
  const pilih = r.balasan.instruksi.filter((_, i) => !dik.has(i));
  if (!pilih.length) return;
  // data bisa berubah sejak usulan dibuat: periksa lagi pada keadaan sekarang
  const cek = rencanakan(k.p, ktx, pilih);
  if (!cek.ok) {
    g.galat = [`Usulan tidak bisa diterapkan pada keadaan sekarang (data atau sasaran berubah sejak usulan dibuat): ${cek.galat.join(' | ')}`];
    gambarAi();
    return;
  }
  // denah/kaldik dari lampiran: unggah dulu berkasnya, lalu terapkan lagi dengan rujukannya
  const unggah = pilih.find((x): x is OpBerkas => (x.op === 'denah' || x.op === 'kaldik') && x.dari === 'lampiran' && !x.unggahan);
  if (unggah) {
    void unggahLampiranOp(k, g, unggah);
    return;
  }
  const adaDataBerubah = pilih.some((x) => x.op !== 'susun');
  if (adaDataBerubah) k.ubah((p) => void terapkanInstruksi(p, ktx, pilih));
  st.sesi.catatDiterapkan(g, cek, [...dik]);
  st.sesi.segarkanPotret(k.p, ktx);
  st.terakhir = adaDataBerubah ? { id: g.id, snap: JSON.stringify(k.p) } : null;
  st.dikecualikan.delete(g.id);
  tandaiUbah();
  k.lapor(cek.perubahan.length ? `Diterapkan: ${cek.perubahan.length} perubahan.` : 'Diterapkan.');
  const susun = pilih.find((x): x is Extract<Instruksi, { op: 'susun' }> => x.op === 'susun');
  if (cek.susun && susun) mulaiSusunChat(k, g, ktx, susun);
  gambarAi();
}

type OpBerkas = Extract<Instruksi, { op: 'denah' | 'kaldik' }>;

async function unggahLampiranOp(k: Konteks, g: Giliran, op: OpBerkas): Promise<void> {
  if (mengunggahBerkas) return;
  const berkas = lampiranUsulan.get(`${st.aktifId}:${g.id}`)?.[0];
  if (!berkas) {
    g.galat = [`Berkas lampiran usulan ini sudah tidak ada di memori. Lampirkan lagi lalu kirim ulang perintahnya, atau unggah di ${op.op === 'denah' ? 'Master Data › Identitas' : 'Skema & Kalender'}.`];
    gambarAi();
    return;
  }
  mengunggahBerkas = true;
  k.lapor(op.op === 'denah' ? 'Mengunggah denah…' : 'Mengunggah kaldik…');
  try {
    const isi = Uint8Array.from(atob(berkas.data), (c) => c.charCodeAt(0));
    const f = new File([isi], berkas.nama, { type: berkas.mime });
    let galat: string | null = null;
    if (op.op === 'denah') {
      const h = await unggahDenah(f);
      if (h.ok) op.unggahan = h.denah;
      else galat = h.pesan;
    } else {
      const h = await unggahKaldik(f);
      if (h.ok) op.unggahan = h.asli;
      else galat = h.pesan;
    }
    if (galat) {
      g.galat = [galat];
      gambarAi();
      return;
    }
    terapkan(k, g);
  } finally {
    mengunggahBerkas = false;
  }
}

// ---------------------------------------------------------------------------------- penyusunan di dalam chat

interface KerjaSusun {
  fase: 'jalan' | 'selesai' | 'galat' | 'diterapkan' | 'dibuang';
  pid: string;
  gid: number;
  fokus: Fokus;
  tanggal: string;
  label: string;
  snapData: string;
  snapSesudah?: string;
  kemajuan: Kemajuan | null;
  terbaik: { slots: Slot[]; nilai: number; terjadwal: number; total: number; biaya: number } | null;
  hasil: HasilSusun | null;
  dihentikan: boolean;
  beban: Beban[];
  /** jadwal sebelum penyusunan (untuk melaporkan apa yang bergeser) */
  lama?: Slot[];
  galat: string;
  pekerja: PekerjaSusun | null;
  mulai: number;
}
const kerja = new Map<string, KerjaSusun>();
/** Lampiran milik tiap usulan, untuk op yang memakai berkasnya (denah, kaldik). Hanya di memori: hilang bila halaman dimuat ulang. */
const lampiranUsulan = new Map<string, Lampiran[]>();
let mengunggahBerkas = false;
const kunciKerja = (gid: number, pid = st.aktifId) => `${pid}:${gid}`;
const kerjaJalan = (): boolean => [...kerja.values()].some((x) => x.fase === 'jalan');
const kerjaMenunggu = (): number => [...kerja.values()].filter((x) => x.fase === 'selesai').length;

/** Menggulir daftar chat agar panel penyusunan terakhir terlihat dari atasnya (hasil baru tidak tersembunyi di bawah). */
function tampilkanPanelSusun(): void {
  if (typeof document === 'undefined' || !document.querySelectorAll) return;
  const semua = document.querySelectorAll('[data-panel-susun]');
  (semua[semua.length - 1] as HTMLElement | undefined)?.scrollIntoView?.({ block: 'start' });
}

function cariGiliran(kj: KerjaSusun): Giliran | undefined {
  if (kj.pid === st.aktifId) return st.sesi.tampil.find((x) => x.id === kj.gid);
  return st.daftar.find((c) => c.id === kj.pid)?.tampil.find((x) => x.id === kj.gid);
}

/** Mengubah catatan penyusunan pada usulan asal dan menyimpannya (juga bila percakapan itu sedang tidak dibuka). */
function catatRencana(kj: KerjaSusun, f: (r: NonNullable<Giliran['rencana']>) => void): void {
  const g = cariGiliran(kj);
  if (g?.rencana) f(g.rencana);
  if (kj.pid === st.aktifId) tandaiUbah();
  else {
    const c = st.daftar.find((x) => x.id === kj.pid);
    if (c) c.diubah = Date.now();
    simpanSegera();
  }
}

function ringkasSusun(h: Pick<HasilSusun, 'terjadwal' | 'total' | 'sisa'>, dihentikan = false): string {
  return `${h.terjadwal} dari ${h.total} JP tertempatkan, ${h.sisa.length} beban belum penuh${dihentikan ? ' (dihentikan lebih awal)' : ''}`;
}

/** Versi untuk AI: sisa per kelas dan alasan terbanyak (yang tampil ke admin tetap ringkas). */
function ringkasUntukAi(h: Pick<HasilSusun, 'terjadwal' | 'total' | 'sisa'> & { slots?: Slot[] }, dihentikan: boolean, beban: Beban[], lama?: Slot[]): string {
  const dasar = kRef ? ringkasSisaSusun(kRef.p, beban, h.sisa, h.terjadwal, h.total, dihentikan) : ringkasSusun(h, dihentikan);
  if (!lama || !h.slots) return dasar;
  return `${dasar}. ${ringkasSelisihUntukAi(kRef?.p, beban, lama, h.slots)}`;
}

function mulaiSusunChat(k: Konteks, g: Giliran, ktx: KonteksInstruksi, op: Extract<Instruksi, { op: 'susun' }>): void {
  if (kerjaJalan()) {
    st.galat = 'Penyusunan lain masih berjalan. Tunggu selesai atau hentikan dulu.';
    return;
  }
  const fokus: Fokus = ktx.kegiatanId ?? (ktx.semesterId ? fokusSemester(ktx.semesterId) : k.ui.fokus);
  const tanggal = fokus === 'auto' ? k.ui.tanggal : tanggalUntukFokus(k.p, fokus, isoLokal(new Date()));
  const t = hitungTurunan(k.p, tanggal, fokus);
  const kj: KerjaSusun = { fase: 'jalan', pid: st.aktifId, gid: g.id, fokus, tanggal, label: labelKtx(k, ktx), snapData: JSON.stringify(k.p), kemajuan: null, terbaik: null, hasil: null, dihentikan: false, beban: [], galat: '', pekerja: null, mulai: Date.now() };
  kerja.set(kunciKerja(g.id), kj);
  if (t.beban.filter((b) => !b.nonTatapMuka).length === 0) {
    kj.fase = 'galat';
    kj.galat = 'Tidak ada beban tatap muka pada sasaran ini, jadi tidak ada yang disusun.';
    return;
  }
  const { pesan, beban, lama } = siapkanSusun(k.p, t, fokus, tanggal, { mode: op.cara ?? 'lengkapi', detik: op.detik ?? 0, lunak: op.lunak ?? true, ...(op.berani !== undefined ? { berani: op.berani } : {}), sertakanSlot: true });
  kj.beban = beban;
  kj.lama = lama;
  const sendiri = jalankanPekerja(pesan, {
    kemajuan: (m) => {
      kj.kemajuan = m;
      if (m.slots) {
        const nilai = (m.total - m.terjadwal) * 1000 + m.biaya;
        if (!kj.terbaik || nilai < kj.terbaik.nilai) kj.terbaik = { slots: m.slots, nilai, terjadwal: m.terjadwal, total: m.total, biaya: m.biaya };
      }
      const kotak = typeof document !== 'undefined' ? document.getElementById('aiKemajuan') : null;
      if (kotak) kotak.innerHTML = batangSusun(kj);
    },
    hasil: (h) => {
      kj.fase = 'selesai';
      kj.hasil = h;
      kj.pekerja = null;
      const ringkas = ringkasSusun(h);
      if (kj.pid === st.aktifId) st.sesi.catatHasilSusun(ringkasUntukAi(h, false, kj.beban, kj.lama));
      catatRencana(kj, (r) => {
        r.susunRingkas = ringkas;
      });
      gambarAi();
      tampilkanPanelSusun();
    },
    galat: (pesanGalat) => {
      kj.fase = 'galat';
      kj.galat = pesanGalat;
      kj.pekerja = null;
      gambarAi();
      tampilkanPanelSusun();
    },
  });
  if (kj.fase === 'jalan') kj.pekerja = sendiri;
}

/** Menghentikan penyusunan dan memakai jadwal terbaik sementara. */
function hentikanSusun(kj: KerjaSusun): void {
  if (kj.fase !== 'jalan') return;
  kj.pekerja?.batal();
  kj.pekerja = null;
  const b = kj.terbaik;
  if (!b) {
    kj.fase = 'galat';
    kj.galat = 'Dihentikan sebelum ada hasil yang bisa dipakai. Jalankan lagi dan beri waktu sedikit lebih lama.';
    return;
  }
  const hitung = new Map<string, number>();
  for (const sl of b.slots) hitung.set(sl.bebanId, (hitung.get(sl.bebanId) ?? 0) + 1);
  const sisa = kj.beban
    .filter((x) => !x.nonTatapMuka)
    .flatMap((x) => {
      const kurang = x.jp - (hitung.get(x.id) ?? 0);
      return kurang > 0 ? [{ bebanId: x.id, jpSisa: kurang, alasan: 'Penyusunan dihentikan sebelum selesai; bisa ditempatkan bila dijalankan lebih lama.' }] : [];
    });
  kj.hasil = { slots: b.slots, sisa, terjadwal: b.terjadwal, total: b.total, biaya: b.biaya, peringatan: [], ms: Date.now() - kj.mulai };
  kj.dihentikan = true;
  kj.fase = 'selesai';
  const ringkas = ringkasSusun(kj.hasil, true);
  if (kj.pid === st.aktifId) st.sesi.catatHasilSusun(ringkasUntukAi(kj.hasil, true, kj.beban, kj.lama));
  catatRencana(kj, (r) => {
    r.susunRingkas = ringkas;
  });
}

function terapkanSusun(k: Konteks, kj: KerjaSusun): void {
  const h = kj.hasil;
  if (kj.fase !== 'selesai' || !h) return;
  if (JSON.stringify(k.p) !== kj.snapData) {
    kj.galat = 'Data berubah sejak penyusunan dimulai, jadi hasil ini tidak diterapkan. Minta asisten menyusun lagi.';
    return;
  }
  const r = k.terapkanSlotsDi(kj.fokus, kj.tanggal, h.slots);
  if (!r.ok) {
    kj.galat = r.pesan;
    return;
  }
  kj.fase = 'diterapkan';
  kj.galat = '';
  kj.snapSesudah = JSON.stringify(k.p);
  if (kj.pid === st.aktifId) st.sesi.catatSistem(`Admin MENERAPKAN hasil penyusunan otomatis: ${ringkasSusun(h, kj.dihentikan)}.`);
  catatRencana(kj, (x) => {
    x.susunStatus = 'diterapkan';
    x.susunDiputuskan = Date.now();
  });
  k.lapor(`Jadwal diterapkan: ${h.terjadwal} dari ${h.total} JP${h.sisa.length ? `, ${h.sisa.length} beban belum penuh` : ''}.`);
  if (r.baruTerdampak.length) k.lapor(`${r.baruTerdampak.join(', ')} kini punya jadwal khusus untuk kegiatan ini (tidak lagi ikut induk).`);
}

function urungkanSusun(k: Konteks, kj: KerjaSusun): void {
  if (kj.fase !== 'diterapkan' || JSON.stringify(k.p) !== kj.snapSesudah) return;
  k.urungkan();
  kj.fase = 'selesai';
  kj.snapSesudah = undefined;
  if (kj.pid === st.aktifId) st.sesi.catatSistem('Admin MENGURUNGKAN penerapan hasil penyusunan otomatis; jadwal kembali seperti sebelumnya.');
  catatRencana(kj, (x) => {
    x.susunStatus = 'diurungkan';
  });
  k.lapor('Penerapan hasil penyusunan diurungkan.');
}

const batangSusun = (kj: KerjaSusun): string => {
  const m = kj.kemajuan;
  const pct = m && m.total ? Math.round((m.terjadwal / m.total) * 100) : 0;
  const detik = ((m?.ms ?? Date.now() - kj.mulai) / 1000).toFixed(0);
  return `<div class="h-2 overflow-hidden rounded-full bg-slate-200"><div class="h-full bg-emerald-500 transition-all" style="width:${pct}%"></div></div>
    <div class="mt-1 text-xs text-slate-600">${m ? `${m.terjadwal} dari ${m.total} JP tertempatkan (${pct}%) · ${detik} dtk` : 'Memulai…'}</div>`;
};

/** Panel penyusunan di bawah kartu usulan: progres, hasil, tombol terapkan, dan urungkan. */
function panelSusun(k: Konteks, g: Giliran): string {
  const kj = kerja.get(kunciKerja(g.id));
  const r = g.rencana;
  if (!kj) {
    if (!r?.susunRingkas) return '';
    const status = r.susunStatus === 'diterapkan' ? ' · hasil diterapkan' : r.susunStatus === 'diurungkan' ? ' · penerapan diurungkan' : r.susunStatus === 'dibuang' ? ' · hasil dibuang' : '';
    return `<div class="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600"><b>Penyusunan otomatis:</b> ${esc(r.susunRingkas)}${status}</div>`;
  }
  const id = g.id;
  const tombolSekunder = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50';
  const kepala = `<div class="text-sm font-bold text-slate-900">Penyusunan otomatis · ${esc(kj.label)}</div>`;
  const bungkus = (isi: string, warna = 'border-violet-200 bg-violet-50/60') => `<div data-panel-susun class="mt-2 rounded-xl border ${warna} p-3">${kepala}${isi}</div>`;
  if (kj.fase === 'jalan')
    return bungkus(`<div id="aiKemajuan" class="mt-2">${batangSusun(kj)}</div>
      <div class="mt-2 flex flex-wrap gap-2"><button class="rounded-lg bg-navy-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1c3a98]" data-aksi="aiSusunHenti" data-id="${id}">Hentikan dan pakai hasil terbaik</button><button class="${tombolSekunder}" data-aksi="aiSusunBatal" data-id="${id}">Batalkan</button></div>
      <div class="mt-1.5 text-[11px] text-slate-500">Berhenti sendiri bila sudah tidak membaik. Jendela boleh ditutup; penyusunan tetap berjalan di latar.</div>`);
  if (kj.fase === 'galat') return bungkus(`<div class="mt-1 rounded-lg bg-red-50 p-2 text-xs text-red-800">${esc(kj.galat)}</div>`, 'border-red-200 bg-red-50/40');
  if (kj.fase === 'dibuang') return bungkus('<div class="mt-1 text-xs text-slate-600">Hasil dibuang; jadwal tidak berubah.</div>', 'border-slate-200 bg-slate-50');
  const h = kj.hasil as HasilSusun;
  const rb = new Map(k.p.master.rombel.map((x) => [x.id, x.kode]));
  const mp = new Map(k.p.master.mapel.map((x) => [x.id, x.kode]));
  const gr = new Map(k.p.master.guru.map((x) => [x.id, x.kode]));
  const bebanById = new Map(kj.beban.map((x) => [x.id, x]));
  const sisaTampil = h.sisa
    .map((x) => ({ x, b: bebanById.get(x.bebanId) }))
    .filter((y) => y.b)
    .sort((a, b) => (rb.get(a.b?.rombelId ?? '') ?? '').localeCompare(rb.get(b.b?.rombelId ?? '') ?? ''));
  const sisaHtml = sisaTampil.length
    ? `<div class="mt-2 text-xs font-semibold text-slate-700">${sisaTampil.length} beban belum penuh (${h.total - h.terjadwal} JP)</div><div class="mt-1 max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white"><table class="w-full text-[11px]">${sisaTampil
        .slice(0, 12)
        .map(({ x, b }) => `<tr class="border-t border-slate-100 first:border-0"><td class="px-2 py-1 font-semibold">${esc(rb.get(b?.rombelId ?? '') ?? '?')}</td><td class="px-2 py-1 font-mono">${esc(mp.get(b?.mapelId ?? '') ?? '?')}</td><td class="px-2 py-1 font-mono text-slate-500">${esc(gr.get(b?.guruId ?? '') ?? '?')}</td><td class="px-2 py-1 text-right">${x.jpSisa} JP</td></tr>`)
        .join('')}</table></div>${sisaTampil.length > 12 ? `<div class="mt-0.5 text-[11px] text-slate-500">…dan ${sisaTampil.length - 12} beban lain. Alasan lengkap ada di tab Susun Otomatis bila dijalankan dari sana.</div>` : ''}`
    : '<div class="mt-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">Semua JP tertempatkan.</div>';
  const pindah = ruangDiluarPrioritas({ ...k.p, beban: kj.beban }, h.slots);
  const pindahHtml = pindah.length ? `<div class="mt-1 text-[11px] text-amber-800">⚠ ${pindah.length} beban memakai ruang di luar prioritas (${pindah.reduce((a, y) => a + y.jp, 0)} JP); periksa di Grid setelah diterapkan.</div>` : '';
  const kapasitas = h.peringatan.length ? `<div class="mt-1 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">${h.peringatan.slice(0, 3).map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : '';
  const ringkasan = `<div class="mt-1 text-sm"><b>${h.terjadwal} dari ${h.total} JP</b> tertempatkan${kj.dihentikan ? ' <span class="text-xs text-slate-500">(dihentikan lebih awal)</span>' : ''}</div><div class="text-[11px] text-slate-500">0 bentrok · ${(h.ms / 1000).toFixed(0)} dtk · biaya kerapian ${h.biaya} (makin kecil makin rapi)</div>`;
  if (kj.fase === 'diterapkan') {
    const bisa = JSON.stringify(k.p) === kj.snapSesudah;
    return bungkus(`${ringkasan}<div class="mt-1"><span class="lencana bg-emerald-100 text-emerald-800">✓ Jadwal diterapkan</span></div>${sisaHtml}${pindahHtml}
      <div class="mt-2 flex flex-wrap gap-2">${bisa ? `<button class="${tombolSekunder}" data-aksi="aiSusunUrungkan" data-id="${id}">↶ Urungkan penerapan</button>` : ''}<button class="${tombolSekunder}" data-aksi="aiSusunLihat" data-id="${id}">Lihat di Grid</button></div>`, 'border-emerald-200 bg-emerald-50/60');
  }
  const usang = JSON.stringify(k.p) !== kj.snapData;
  return bungkus(`${ringkasan}${kapasitas}${sisaHtml}${pindahHtml}
    ${kj.galat ? `<div class="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-800">${esc(kj.galat)}</div>` : ''}${usang ? '<div class="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Data berubah sejak penyusunan dimulai; hasil ini sudah tidak cocok dan tidak bisa diterapkan.</div>' : ''}
    <div class="sticky bottom-0 -mx-3 -mb-3 mt-2 flex flex-wrap items-center gap-2 rounded-b-xl border-t border-violet-200 bg-violet-50 px-3 py-2"><button class="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40" data-aksi="aiSusunTerapkan" data-id="${id}" ${usang ? 'disabled' : ''}>Terapkan jadwal ini</button><button class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" data-aksi="aiSusunBuang" data-id="${id}">Buang</button><span class="text-[11px] text-slate-500">Belum ada yang berubah sebelum Anda menerapkan.</span></div>`);
}

function bukaPercakapan(id: string): void {
  st.lampiran = [];
  st.tabel = [];
  st.berkasTerakhir = null;
  if (st.kirim) return;
  tandaiUbah();
  const c = st.daftar.find((x) => x.id === id && x.dihapus === undefined);
  if (!c) return;
  st.aktifId = c.id;
  st.sesi.pulihkan(c);
  st.layar = 'chat';
  st.teks = '';
  st.galat = '';
  st.terakhir = null;
  st.gulirBawah = true;
  simpanSegera();
  gambarAi();
}

function percakapanBaruAktif(): void {
  st.lampiran = [];
  st.tabel = [];
  st.berkasTerakhir = null;
  if (st.kirim) return;
  tandaiUbah();
  const kosong = st.daftar.find((c) => c.dihapus === undefined && c.tampil.length === 0);
  const c = kosong ?? percakapanBaru(Date.now(), { mode: 'ikut' });
  if (!kosong) st.daftar.unshift(c);
  st.aktifId = c.id;
  st.sesi.reset();
  st.layar = 'chat';
  st.teks = '';
  st.galat = '';
  st.terakhir = null;
  st.gulirBawah = true;
  simpanSegera();
  gambarAi();
  if (!layarKecil()) document.getElementById('aiTeks')?.focus();
}

export function klikAi(k: Konteks, el: HTMLElement): boolean {
  const a = el.dataset.aksi ?? '';
  if (!a.startsWith('ai')) return false;
  const lakukan = (f: () => Promise<void>) => {
    void f().catch((e) => {
      st.galat = e instanceof Error ? e.message : String(e);
      gambarAi();
    });
  };
  switch (a) {
    case 'aiBalon':
      if (Date.now() - geserTerakhir < 400) return true; // akhir dari menyeret, bukan ketukan
      bukaJendela(true);
      return true;
    case 'aiTutupJendela':
      tandaiUbah();
      bukaJendela(false);
      return true;
    case 'aiLebar':
      st.lebar = !st.lebar;
      simpanPrefJendela();
      gambarAi();
      return true;
    case 'aiBuat':
      lakukan(async () => {
        const kunci = nilai('aiKunciBaru').trim();
        if (kunci.length < 20) throw new Error('Kunci API terlalu pendek.');
        vs.kunci = [...vs.kunci.filter((x) => x.nilai !== kunci), { id: `k${Date.now().toString(36)}`, label: nilai('aiLabel').trim() || 'Kunci 1', nilai: kunci, aktif: true }];
        await simpanKunci();
        await simpanPengaturan();
        selaraskan();
        st.info = 'Kunci tersimpan di peramban ini. Asisten siap dipakai.';
        st.galat = '';
        gambarAi();
      });
      return true;
    case 'aiBuatToken':
      lakukan(async () => {
        const token = nilai('aiToken').trim();
        const pin = nilai('aiPin');
        if (token.length < 20) throw new Error('Token GitHub terlalu pendek.');
        if (pin.length < PIN_MINIMAL) throw new Error(`PIN minimal ${PIN_MINIMAL} karakter.`);
        if (pin !== nilai('aiPin2')) throw new Error('Kedua PIN tidak sama.');
        const hari = Number(nilai('aiIngat'));
        if (PILIHAN_INGAT_HARI.includes(hari as (typeof PILIHAN_INGAT_HARI)[number])) await aturIngat(hari);
        await buatBrankas(pin, { token });
        st.info = 'Token GitHub disimpan terenkripsi dengan PIN.';
        st.galat = '';
        gambarAi();
        void jalankanSinkron(false);
      });
      return true;
    case 'aiHapusSemuaKunci':
      if (!confirm('Semua kunci API dihapus dari peramban ini. Token GitHub tidak ikut terhapus. Lanjutkan?')) return true;
      lakukan(async () => {
        await hapusKunciPerangkat();
        selaraskan();
        st.layar = 'chat';
        st.info = 'Kunci API dihapus dari perangkat ini.';
        gambarAi();
      });
      return true;
    case 'aiBuka':
      lakukan(async () => bukaDengan(k, nilai('aiPin')));
      return true;
    case 'aiKunci':
      kunciSesi();
      selaraskan();
      st.info = 'Token GitHub dikunci dan ingatan PIN di perangkat ini dihapus. Asisten tetap bisa dipakai (Lokal).';
      gambarAi();
      return true;
    case 'aiHapusBrankas':
      if (!confirm('Token GitHub (brankas ber-PIN) di peramban ini akan dihapus. Kunci API yang sudah dipindahkan tidak ikut terhapus. Lanjutkan?')) return true;
      lakukan(async () => {
        await hapusBrankasSesi();
        selaraskan();
        st.info = 'Token GitHub dihapus. Asisten tetap bisa dipakai (Lokal).';
        gambarAi();
      });
      return true;
    case 'aiLayar':
    case 'aiSub': {
      const tujuan = el.dataset.layar ?? el.dataset.sub;
      st.layar = tujuan === 'pengaturan' ? 'pengaturan' : tujuan === 'riwayat' ? 'riwayat' : tujuan === 'catatan' ? 'catatan' : 'chat';
      st.info = '';
      st.gulirBawah = st.layar === 'chat';
      gambarAi();
      return true;
    }
    case 'aiContoh':
      st.teks = el.dataset.teks ?? '';
      gambarAi();
      document.getElementById('aiTeks')?.focus();
      return true;
    case 'aiBaru':
      percakapanBaruAktif();
      return true;
    case 'aiKirim':
      st.teks = nilai('aiTeks') || st.teks;
      void kirim(k);
      return true;
    case 'aiUlang': {
      const teks = st.sesi.batalkanGagal();
      if (teks) void kirim(k, teks, st.berkasTerakhir ?? undefined);
      return true;
    }
    case 'aiLampir': {
      st.teks = nilai('aiTeks') || st.teks;
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = 'image/*,.pdf,.xlsx,.csv,.tsv,.txt';
      input.addEventListener('change', () => void tambahBerkas(Array.from(input.files ?? [])));
      input.click();
      return true;
    }
    case 'aiLampirHapus': {
      const i = Number(el.dataset.i);
      if (el.dataset.j === 'l') st.lampiran.splice(i, 1);
      else st.tabel.splice(i, 1);
      gambarAi();
      return true;
    }
    case 'aiPilih': {
      const id = Number(el.dataset.id);
      const i = Number(el.dataset.i);
      const dik = st.dikecualikan.get(id) ?? new Set<number>();
      if ((el as HTMLInputElement).checked) dik.delete(i);
      else dik.add(i);
      st.dikecualikan.set(id, dik);
      gambarAi();
      return true;
    }
    case 'aiSalin': {
      const g = st.sesi.tampil.find((x) => x.id === Number(el.dataset.id));
      if (!g) return true;
      const teks = teksUntukSalin(g);
      const label = el.querySelector('span');
      const tandai = (t: string) => {
        if (label) label.textContent = t;
        setTimeout(() => { if (label) label.textContent = 'Salin'; }, 1800);
      };
      const cadangan = () => {
        const ta = document.createElement('textarea');
        ta.value = teks;
        ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
        document.body.appendChild(ta);
        ta.select();
        const ok = (() => { try { return document.execCommand('copy'); } catch { return false; } })();
        ta.remove();
        tandai(ok ? 'Tersalin' : 'Gagal menyalin');
      };
      if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(teks).then(() => tandai('Tersalin'), cadangan);
      else cadangan();
      return true;
    }
    case 'aiTerapkan':
    case 'aiTolak': {
      const g = st.sesi.tampil.find((x) => x.id === Number(el.dataset.id));
      if (!g) return true;
      if (a === 'aiTerapkan') terapkan(k, g);
      else {
        st.sesi.catatDitolak(g);
        st.dikecualikan.delete(g.id);
        tandaiUbah();
        gambarAi();
      }
      return true;
    }
    case 'aiUrungkan': {
      const t = st.terakhir;
      const g = t ? st.sesi.tampil.find((x) => x.id === t.id) : undefined;
      if (!t || !g || JSON.stringify(k.p) !== t.snap) return true;
      k.urungkan();
      st.sesi.catatDiurungkan(g);
      st.terakhir = null;
      tandaiUbah();
      k.lapor('Perubahan dari asisten diurungkan.');
      gambarAi();
      return true;
    }
    case 'aiSusunHenti':
    case 'aiSusunBatal':
    case 'aiSusunTerapkan':
    case 'aiSusunBuang':
    case 'aiSusunUrungkan':
    case 'aiSusunLihat': {
      const kj = kerja.get(kunciKerja(Number(el.dataset.id)));
      if (!kj) return true;
      if (a === 'aiSusunHenti') {
        hentikanSusun(kj);
        queueMicrotask(tampilkanPanelSusun);
      }
      else if (a === 'aiSusunBatal') {
        kj.pekerja?.batal();
        kj.pekerja = null;
        kj.fase = 'dibuang';
        catatRencana(kj, (r) => {
          r.susunRingkas = 'dibatalkan sebelum selesai';
          r.susunStatus = 'dibuang';
        });
      } else if (a === 'aiSusunTerapkan') terapkanSusun(k, kj);
      else if (a === 'aiSusunBuang') {
        kj.fase = 'dibuang';
        catatRencana(kj, (r) => {
          r.susunStatus = 'dibuang';
        });
        if (kj.pid === st.aktifId) st.sesi.catatSistem('Admin MEMBUANG hasil penyusunan otomatis; jadwal tidak berubah.');
      } else if (a === 'aiSusunUrungkan') urungkanSusun(k, kj);
      else {
        bukaSimpul(k, kj.fokus, 'grid');
        if (layarKecil()) bukaJendela(false);
      }
      gambarAi();
      return true;
    }
    case 'aiBukaPercakapan':
      bukaPercakapan(el.dataset.id ?? '');
      return true;
    case 'aiSalinCatatan':
      void navigator.clipboard?.writeText(teksCatatan(kumpulCatatan())).then(() => { st.info = 'Catatan disalin.'; gambarAi(); });
      return true;
    case 'aiGantiNama': {
      const c = st.daftar.find((x) => x.id === el.dataset.id);
      if (!c) return true;
      const baru = prompt('Nama percakapan', judulTampil(c));
      if (baru === null) return true;
      c.judul = baru.trim();
      c.diubah = Date.now();
      simpanSegera();
      gambarAi();
      return true;
    }
    case 'aiHapusPercakapan': {
      const c = st.daftar.find((x) => x.id === el.dataset.id);
      if (!c || !confirm(`Hapus percakapan “${judulTampil(c)}”? Penghapusan ikut tersinkron ke GitHub.`)) return true;
      st.daftar = st.daftar.map((x) => (x.id === c.id ? batuNisan(c) : x));
      if (st.aktifId === c.id) {
        const lain = daftarAktif(st.daftar).find(adaIsi);
        if (lain) {
          st.aktifId = lain.id;
          st.sesi.pulihkan(lain);
        } else {
          const baru = percakapanBaru();
          st.daftar.unshift(baru);
          st.aktifId = baru.id;
          st.sesi.reset();
        }
      }
      simpanSegera();
      gambarAi();
      return true;
    }
    case 'aiSinkron':
      void jalankanSinkron(true);
      return true;
    case 'aiSimpanToken':
      lakukan(async () => {
        const t = nilai('aiToken').trim();
        if (t.length < 20) throw new Error('Token GitHub terlalu pendek.');
        if (!vs.terbuka) throw new Error('Buka token dengan PIN dulu.');
        vs.token = t;
        await simpanBrankas();
        st.info = 'Token GitHub disimpan di brankas.';
        st.galat = '';
        gambarAi();
        void jalankanSinkron(false);
      });
      return true;
    case 'aiTambahKunci':
      lakukan(async () => {
        const kunci = nilai('aiKunciBaru').trim();
        if (kunci.length < 20) throw new Error('Kunci API terlalu pendek.');
        if (vs.kunci.some((x) => x.nilai === kunci)) throw new Error('Kunci itu sudah ada.');
        vs.kunci = [...vs.kunci, { id: `k${Date.now().toString(36)}`, label: nilai('aiLabel').trim() || `Kunci ${vs.kunci.length + 1}`, nilai: kunci, aktif: true }];
        await simpanKunci();
        st.galat = '';
        gambarAi();
      });
      return true;
    case 'aiHapusKunci':
      if (!confirm('Hapus kunci ini dari perangkat ini?')) return true;
      lakukan(async () => {
        vs.kunci = vs.kunci.filter((x) => x.id !== el.dataset.id);
        await simpanKunci();
        selaraskan();
        gambarAi();
      });
      return true;
    case 'aiAktif':
      lakukan(async () => {
        const x = vs.kunci.find((y) => y.id === el.dataset.id);
        if (x) {
          x.aktif = !x.aktif;
          if (x.aktif && st.rotasi) delete st.rotasi.status.tidakSah[x.id];
        }
        await simpanKunci();
        gambarAi();
      });
      return true;
    case 'aiUji':
      lakukan(async () => {
        const x = vs.kunci.find((y) => y.id === el.dataset.id);
        if (!x) return;
        st.uji[x.id] = 'menguji…';
        gambarAi();
        const h = await klienGemini().daftarModel(x.nilai);
        st.uji[x.id] = h.ok ? `sah (${h.model.length} model)` : `gagal: ${h.pesan.slice(0, 80)}`;
        if (h.ok && st.rotasi) delete st.rotasi.status.tidakSah[x.id];
        gambarAi();
      });
      return true;
    case 'aiSimpanModel':
      lakukan(async () => {
        const model = nilai('aiModel').trim();
        const cadangan = nilai('aiCadangan').split('\n').map((x) => x.trim()).filter(Boolean);
        const rpm = Number(nilai('aiRpm'));
        const rpd = Number(nilai('aiRpd'));
        if (!/^[A-Za-z0-9._-]{3,80}$/.test(model) || cadangan.some((x) => !/^[A-Za-z0-9._-]{3,80}$/.test(x))) throw new Error('Nama model hanya huruf, angka, titik, garis bawah, atau strip.');
        if (!Number.isInteger(rpm) || rpm < 1 || !Number.isInteger(rpd) || rpd < 1) throw new Error('Batas per menit dan per hari harus bilangan bulat positif.');
        st.pengaturan = { model, cadangan, rpm, rpd };
        await simpanPengaturan();
        st.info = 'Pengaturan disimpan.';
        st.galat = '';
        gambarAi();
      });
      return true;
    case 'aiBawaan':
      lakukan(async () => {
        st.pengaturan = { ...PENGATURAN_BAWAAN, cadangan: [...PENGATURAN_BAWAAN.cadangan] };
        await simpanPengaturan();
        gambarAi();
      });
      return true;
    case 'aiResetStatus':
      lakukan(async () => {
        if (st.rotasi) st.rotasi.status = statusKosong();
        await tulisAi('status', statusKosong());
        gambarAi();
      });
      return true;
    case 'aiGantiPin':
      lakukan(async () => {
        const baru = nilai('aiPinBaru');
        if (baru.length < PIN_MINIMAL) throw new Error(`PIN minimal ${PIN_MINIMAL} karakter.`);
        await gantiPin(baru);
        st.info = 'PIN diganti.';
        st.galat = '';
        gambarAi();
      });
      return true;
  }
  return false;
}

/** Perubahan isian (pilihan sasaran, lama PIN diingat, sinkron otomatis). */
export function ubahAi(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  switch (el.id) {
    case 'aiSasaran': {
      const v = el.value;
      const s: SasaranAi = v.startsWith('keg:') ? { mode: 'tetap', kegiatanId: v.slice(4) } : v.startsWith('sem:') ? { mode: 'tetap', semesterId: v.slice(4) } : { mode: 'ikut' };
      aktif().sasaran = s;
      tandaiUbah();
      if (aktif().tampil.length === 0) simpanSegera();
      gambarAi();
      void k;
      return true;
    }
    case 'aiIngat':
      if (vs.terbuka) {
        const hari = Number(el.value);
        void aturIngat(hari).then(() => {
          st.info = hari > 0 ? `PIN diingat ${hari} hari di perangkat ini.` : 'PIN tidak lagi diingat; diminta setiap peramban dibuka.';
          gambarAi();
        });
      }
      return true;
    case 'aiOtomatis':
      st.sinkron = { ...st.sinkron, otomatis: el.checked };
      void tulisAi('sinkronAi', { otomatis: el.checked });
      if (el.checked) jadwalkanSinkron();
      return true;
  }
  return false;
}

/** Ketikan di kolom pesan dan pencarian disimpan tanpa menggambar ulang jendela. */
export function masukanAi(el: HTMLInputElement): boolean {
  if (el.id === 'aiTeks') {
    st.teks = el.value;
    aturTinggi(el as unknown as HTMLTextAreaElement);
    return true;
  }
  if (el.id === 'aiCari') {
    st.cari = el.value;
    gambarAi();
    return true;
  }
  return false;
}

/** Ctrl+Enter pada kolom pesan mengirim; Enter pada kolom PIN membuka brankas; Escape menutup jendela. */
export function tombolAi(k: Konteks, e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement;
  if (t.id === 'aiTeks' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    st.teks = (t as HTMLTextAreaElement).value;
    void kirim(k);
    return true;
  }
  if (t.id === 'aiPin' && e.key === 'Enter' && vs.brankas && !vs.terbuka && !document.getElementById('aiPin2')) {
    e.preventDefault();
    void bukaDengan(k, (t as HTMLInputElement).value).catch((err) => {
      st.galat = err instanceof Error ? err.message : String(err);
      gambarAi();
    });
    return true;
  }
  if (e.key === 'Escape' && st.buka && akar?.contains(t)) {
    bukaJendela(false);
    return true;
  }
  return false;
}

/** Memasang balon dan jendela di halaman admin (satu kali) dan memuat riwayat serta brankas. */
export function pasangAi(k: Konteks): void {
  if (akar) return;
  kRef = k;
  const pref = bacaPrefJendela();
  st.buka = pref.buka;
  st.lebar = pref.lebar;
  posBalon = bacaPosBalon();
  akar = document.createElement('div');
  akar.id = 'aiAkar';
  akar.className = 'pointer-events-none';
  document.body.appendChild(akar);
  akar.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-aksi]');
    if (el) klikAi(k, el);
  });
  akar.addEventListener('change', (e) => void ubahAi(k, e.target as HTMLInputElement & HTMLSelectElement));
  akar.addEventListener('input', (e) => void masukanAi(e.target as HTMLInputElement));
  akar.addEventListener('keydown', (e) => void tombolAi(k, e));
  addEventListener('popstate', () => {
    if (menungguKembali) {
      menungguKembali = false;
      return;
    }
    if (penjagaRiwayat) {
      penjagaRiwayat = false; // entri penjaga sudah dibuang oleh Kembali
      if (st.buka) bukaJendela(false);
    }
  });
  // PC: klik di luar jendela Asisten menutupnya (HP memakai tombol ✕ atau Kembali)
  document.addEventListener(
    'click',
    (e) => {
      if (!st.buka || layarKecil()) return;
      const t = e.target as Node | null;
      if (!t || !t.isConnected) return;
      if (akar?.contains(t)) return;
      if ((t as HTMLElement).closest?.('[role="dialog"],[data-menu-kepala],#menuKepala')) return;
      bukaJendela(false);
    },
    true,
  );
  // klik di dalam bingkai pratinjau tidak sampai ke dokumen ini; yang terjadi hanyalah fokus pindah ke bingkai
  addEventListener('blur', () => {
    setTimeout(() => {
      if (st.buka && !layarKecil() && document.activeElement?.tagName === 'IFRAME') bukaJendela(false);
    }, 0);
  });
  if (st.buka) selaraskanRiwayat();
  addEventListener('resize', () => {
    if (!st.buka && posBalon) {
      posBalon = jepitBalon(posBalon, innerWidth, innerHeight);
      const b = akar?.querySelector<HTMLElement>('[data-aksi=aiBalon]');
      if (b) {
        b.style.right = `${posBalon.kanan}px`;
        b.style.bottom = `${posBalon.bawah}px`;
      }
    }
  });
  if (typeof visualViewport !== 'undefined' && visualViewport) {
    visualViewport.addEventListener('resize', aturViewport);
    visualViewport.addEventListener('scroll', aturViewport);
  }
  gambarAi();
  void muat(k);
}
