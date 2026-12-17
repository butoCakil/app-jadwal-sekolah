// Matriks Guru × Ruang dan Mapel × Ruang (sub-tab Guru dan Mapel terikat ruang di pengaturan ruang). Pola sama dengan peta kelas × ruang:
// sel = hasil akhir, disunting dengan kuas atau jendela detail. Aturan yang lebih rumit tetap di Lanjutan.

import type { AturanAkses, Proyek, Ruang } from '../model/tipe';
import { aturanGuru, aturanMapel, pasanganGuruKelas, ringkasSubjek, subjekCocok } from '../model/akses';
import {
  aturanSisa, cocokLingkup, efektifGuru, geserPrioritas, guruPadaLingkup, hanyaGuruLapis, keadaanMapel, kosongkanMapel, mapelPadaKelas, namaLingkup as namaLingkupModel, pecahAturanKelompok,
  petaGuruLapis, tulisMapel, ubahSelGuru, ubahSelMapel, urutMapel,
  type AksiMapel, type KeadaanMapel, type Lingkup, type UbahanGuru, type UbahanHanya, type UbahanMapel,
} from '../model/matriksAkses';
import type { Konteks } from './konteks';
import { barisAturan, kartuKonflik } from './aksesRuang';
import { kelompokRuang, lapisResolusi, lapisan, tidakAktif, ubahWadah, type Lapisan } from './lapisanRuang';
import { esc } from './util';

type KuasGuru = 'lihat' | 'boleh' | 'hanya' | 'cadangan' | 'tidak' | 'hapus';
type KuasMapel = 'lihat' | 'prioritas' | 'cadangan' | 'tidak' | 'hapus';

const mx = {
  kuasG: 'lihat' as KuasGuru,
  kuasM: 'lihat' as KuasMapel,
  cari: '',
  hanyaAturan: false,
  /** angkatan dan jurusan yang dicentang (kosong = semua); bisa beberapa sekaligus */
  tingkat: [] as string[],
  jurusan: [] as string[],
  rombel: '',
  guruM: '',
  pilihG: null as { g: string; u: string } | null,
  pilihM: null as { m: string; u: string } | null,
  /** formulir "Tambah lingkup" di jendela sel mapel */
  tambahM: null as { t: string[]; j: string[]; r: string; g: string } | null,
};

const masterDari = (k: Konteks): boolean => k.ui.tab === 'master';

/** Lingkup kelas yang sedang dipilih. Satu kelas mengabaikan angkatan/jurusan; guru hanya untuk matriks Mapel. */
const lingkupG = (): Lingkup => (mx.rombel ? { rombelId: mx.rombel } : { ...(mx.tingkat.length ? { tingkat: [...mx.tingkat] } : {}), ...(mx.jurusan.length ? { jurusan: [...mx.jurusan] } : {}) });
/** Kelas termasuk angkatan/jurusan yang dicentang. */
const masukLingkup = (r: { tingkat: string; jurusan: string }): boolean => (!mx.tingkat.length || mx.tingkat.includes(r.tingkat)) && (!mx.jurusan.length || mx.jurusan.includes(r.jurusan));
const lingkup = (): Lingkup => ({ ...lingkupG(), ...(mx.guruM ? { guruId: mx.guruM } : {}) });
const namaLingkup = (p: Proyek, guru = true): string => namaLingkupModel(p, guru ? lingkup() : lingkupG());
const lapisList = (p: Proyek, l: Lapisan): (AturanAkses[] | undefined)[] => lapisanAkses(p, l).map((x) => x.akses);

/** Pilihan angkatan/jurusan berupa tombol centang: bisa beberapa sekaligus (mis. jurusan TE + DKV); "Semua" = tidak dibatasi. */
function chipLingkup(aksi: string, semua: string, daftar: string[], pilih: string[]): string {
  const kecuali = mx.rombel ? ' opacity-50' : '';
  const chip = (v: string, label: string, on: boolean) => `<button type="button" class="rounded-full border px-2 py-0.5 text-[11px] font-bold${on ? ' border-sky-600 bg-sky-600 text-white' : ' border-slate-300 bg-white text-slate-700'}${kecuali}" data-aksi="${aksi}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
  return `<span class="flex flex-wrap items-center gap-1" title="Bisa memilih beberapa sekaligus">${chip('', semua, !pilih.length)}${daftar.map((t) => chip(t, t, pilih.includes(t))).join('')}</span>`;
}

function pilihLingkup(p: Proyek, k: Konteks, denganGuru: boolean): string {
  const tingkat = [...new Set(p.master.rombel.map((r) => r.tingkat))];
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const aktif = tidakAktif(k, lapisan(k, masterDari(k)));
  const kelas = p.master.rombel.filter((r) => !aktif.has(r.id) && masukLingkup(r));
  const ajar = pasanganGuruKelas(p);
  const guru = p.master.guru.filter((g) => ajar.has(g.id)).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
  const opsi = <T,>(daftar: T[], v: (x: T) => string, t: (x: T) => string, pilih: string): string => daftar.map((x) => `<option value="${esc(v(x))}" ${pilih === v(x) ? 'selected' : ''}>${esc(t(x))}</option>`).join('');
  return `<div class="flex min-w-0 flex-wrap items-center gap-1 font-bold">Berlaku untuk
      ${chipLingkup('mxTingkat', 'Semua angkatan', tingkat, mx.tingkat)}
      ${chipLingkup('mxJurusan', 'Semua jurusan', jurusan, mx.jurusan)}
      <select class="isian !w-auto max-w-full" data-aksi="mxKelas"><option value="">Semua kelas</option>${opsi(kelas, (r) => r.id, (r) => r.kode, mx.rombel)}</select>
      ${denganGuru ? `<select class="isian !w-auto max-w-full" data-aksi="mxGuruM"><option value="">Siapa pun gurunya</option>${opsi(guru, (g) => g.id, (g) => `${g.kode} ${g.nama}`, mx.guruM)}</select>` : ''}</div>`;
}
const kodeRuang = (r: Ruang): string => r.kode.replace(/^RK\./, '');

const KUAS_G: { v: KuasGuru; label: string; kelas: string; ket: string }[] = [
  { v: 'lihat', label: '🔍 Lihat', kelas: 'text-slate-700', ket: 'Klik sel untuk membuka detailnya' },
  { v: 'boleh', label: '✓ Boleh', kelas: 'text-emerald-700', ket: 'Guru boleh memakai ruang ini; ruang itu juga tersedia bagi kelas yang diajarnya' },
  { v: 'hanya', label: '★ Hanya', kelas: 'text-violet-700', ket: 'Guru HANYA boleh di ruang yang dicat ini; semua ruang lain tidak boleh (mis. Pak Adin hanya di B3)' },
  { v: 'cadangan', label: 'C Cadangan', kelas: 'text-amber-700', ket: 'Beban guru ini memakai ruang ini hanya bila ruang pilihan utamanya penuh' },
  { v: 'tidak', label: '× Tidak', kelas: 'text-red-600', ket: 'Beban guru ini tidak boleh di ruang ini' },
  { v: 'hapus', label: '⌫ Ikut induk', kelas: 'text-slate-500', ket: 'Hapus pengaturan sel di sini' },
];
const KUAS_M: { v: KuasMapel; label: string; kelas: string; ket: string }[] = [
  { v: 'lihat', label: '🔍 Lihat', kelas: 'text-slate-700', ket: 'Klik sel untuk membuka detailnya' },
  { v: 'prioritas', label: '1 Prioritas', kelas: 'text-emerald-700', ket: 'Ruang prioritas mapel; urutan klik/seret = urutan prioritas' },
  { v: 'cadangan', label: 'C Cadangan', kelas: 'text-amber-700', ket: 'Mapel ini memakai ruang ini hanya bila ruang pilihan utamanya penuh (mis. I1 untuk mapel produktif)' },
  { v: 'tidak', label: '× Tidak', kelas: 'text-red-600', ket: 'Mapel ini tidak boleh di ruang ini' },
  { v: 'hapus', label: '⌫ Ikut induk', kelas: 'text-slate-500', ket: 'Hapus pengaturan sel di sini' },
];

function kuasHtml<T extends string>(daftar: { v: T; label: string; kelas: string; ket: string }[], aktif: T, aksi: string): string {
  return daftar.map((x) => `<button data-aksi="${aksi}" data-v="${x.v}" title="${esc(x.ket)}" aria-pressed="${aktif === x.v}" class="rounded-lg border-2 px-2 py-1 text-xs font-bold ${x.kelas} ${aktif === x.v ? 'border-navy-700 bg-white shadow ring-2 ring-navy-600/20' : 'border-slate-200 bg-white'}">${x.label}</button>`).join('');
}

function kepalaTabel(grup: { kategori: string; ruang: Ruang[] }[], kolom: Ruang[], judul: string, aksiKolom: string): string {
  return `<tr><th class="sticky left-0 z-20 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white"></th>${grup.map((x) => `<th colspan="${x.ruang.length}" class="border-l-2 border-white bg-slate-100 px-1 py-0.5 text-[11px] font-bold text-navy-700">${esc(x.kategori)}</th>`).join('')}</tr>
    <tr><th class="sticky left-0 z-20 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white text-left text-[11px] font-semibold text-slate-500">${judul}</th>${kolom.map((r) => `<th class="px-0 align-bottom"><button data-aksi="${aksiKolom}" data-u="${esc(r.id)}" class="mx-auto block h-12 text-[10px] font-semibold text-slate-600 hover:text-navy-700" style="writing-mode:vertical-rl;transform:rotate(180deg)" title="${esc(`${r.kode} · ${r.nama}`)}: klik untuk mengecat satu kolom (baris yang tampil)">${esc(kodeRuang(r))}</button></th>`).join('')}</tr>`;
}

const SEL = 'peta-sel h-6 w-6 min-w-6 cursor-pointer select-none rounded text-center text-[11px] font-extrabold';
const lapisanAkses = (p: Proyek, l: Lapisan): { nama: string; akses?: AturanAkses[] }[] => {
  const hasil: { nama: string; akses?: AturanAkses[] }[] = [{ nama: 'Master', akses: p.akses }];
  if (!l.master) {
    hasil.push({ nama: l.g ? 'induk' : 'semester ini', akses: l.sem?.akses });
    if (l.g) hasil.push({ nama: 'kegiatan ini', akses: l.g.akses });
  }
  return hasil;
};
/** Aturan yang boleh diubah dari sini: milik lapisan yang sedang dibuka. */
const milikSini = (l: Lapisan): Set<string> => new Set((l.wadah.akses ?? []).map((a) => a.id));
const bukaLain = (k: Konteks, l: Lapisan, saring: (a: AturanAkses) => boolean): string => {
  const sini = milikSini(l);
  const baris = lapisanAkses(k.p, l).flatMap((x) => (x.akses ?? []).filter(saring).map((a) => barisAturan(k.p, a, sini.has(a.id), x.nama === 'Master' && !l.master ? 'dari Master' : `dari ${x.nama}`)));
  return baris.length ? `<div class="mt-3 text-xs font-bold text-slate-600">Aturan lain yang menyangkut ini</div><div class="mt-1 grid gap-1.5">${baris.join('')}</div>` : '';
};

const modal = (isi: string): string => `<div class="modal-latar" data-aksi="mxTutup"><div class="modal-isi text-sm" data-aksi="mxDiam" role="dialog" aria-modal="true">${isi}</div></div>`;

// ------------------------------------------------------------------ Guru × Ruang

function guruTampil(k: Konteks, l: Lapisan): Proyek['master']['guru'] {
  const p = k.p;
  const ajar = pasanganGuruKelas(p);
  const punya = new Set<string>();
  for (const x of lapisanAkses(p, l)) for (const a of x.akses ?? []) if (aturanGuru(a)) for (const g of a.subjek.guruIds ?? []) punya.add(g);
  const q = mx.cari.trim().toLowerCase();
  return p.master.guru
    .filter((g) => (mx.rombel ? ajar.get(g.id)?.has(mx.rombel) : ajar.has(g.id) || punya.has(g.id)) && (!mx.hanyaAturan || punya.has(g.id)) && (!q || `${g.kode} ${g.nama}`.toLowerCase().includes(q)))
    .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
}

interface IsiGuru {
  sel: Map<string, Map<string, { status: string; campur: boolean }>>;
  hanya: Set<string>;
}
/** Isi sel guru pada lingkup yang dipilih: semua kelas = hasil gabungan (ada ~ bila antarkelas berbeda); lingkup lain = aturan lingkup itu. */
function isiGuru(p: Proyek, l: Lapisan): IsiGuru {
  const [s1, g1] = lapisResolusi(l);
  const lap = lapisList(p, l);
  if (lingkupKosongG()) {
    const hanya = new Set<string>();
    for (const d of lap) for (const g of hanyaGuruLapis(d)) hanya.add(g);
    return { sel: efektifGuru(p, s1, g1), hanya };
  }
  const sel: IsiGuru['sel'] = new Map();
  const hanya = new Set<string>();
  for (const [gid, e] of guruPadaLingkup(p, lap, lingkupG(), s1, g1)) {
    sel.set(gid, new Map([...e.sel].map(([u, status]) => [u, { status, campur: false }])));
    if (e.hanya) hanya.add(gid);
  }
  return { sel, hanya };
}
const lingkupKosongG = (): boolean => !mx.rombel && !mx.tingkat.length && !mx.jurusan.length;

function detailGuru(k: Konteks, l: Lapisan): string {
  if (!mx.pilihG) return '';
  const p = k.p;
  const { g: gid, u } = mx.pilihG;
  const guru = p.master.guru.find((x) => x.id === gid);
  const ruang = p.master.ruang.find((x) => x.id === u);
  if (!guru || !ruang) return '';
  const lap = lapisanAkses(p, l);
  const dibuka = l.master ? 'Master' : l.g ? 'kegiatan ini' : 'semester ini';
  const namaLap = (n: string) => (n === 'Master' && !l.master ? 'Master' : n);
  const kodeR = (id: string) => p.master.ruang.find((x) => x.id === id)?.kode ?? '?';
  /** status ruang ini bagi guru ini pada satu lingkup di satu lapisan */
  const stG = (daftar: AturanAkses[] | undefined, lk: Lingkup): { kode: string; teks: string } => {
    const m = petaGuruLapis(daftar, lk).get(gid);
    const st = m?.get(u);
    const hanya = hanyaGuruLapis(daftar, lk).has(gid);
    if (st === 'boleh') return hanya ? { kode: 'hanya', teks: 'boleh (★ hanya ruang Boleh)' } : { kode: 'boleh', teks: 'boleh' };
    if (st === 'cadangan') return { kode: 'cadangan', teks: 'cadangan' };
    if (st === 'tidak') return { kode: 'tidak', teks: 'tidak boleh' };
    if (hanya) return { kode: 'tutup', teks: `tidak boleh (★ hanya ${[...(m ?? [])].filter(([, s]) => s === 'boleh').map(([r]) => kodeR(r)).join(', ')})` };
    return { kode: '', teks: '' };
  };
  const daftar = new Map<string, Lingkup>([[kunciLk(lingkupG()), lingkupG()]]);
  for (const x of lap) for (const a of x.akses ?? []) {
    if (!aturanGuru(a) || !a.subjek.guruIds?.includes(gid)) continue;
    const lk = lkAturan({ ...a, subjek: { ...a.subjek, guruIds: undefined } });
    if (stG(x.akses, lk).kode) daftar.set(kunciLk(lk), lk);
  }
  const kartu = [...daftar.values()].map((lk, i) => {
    const per = lap.map((x) => ({ nama: namaLap(x.nama), st: stG(x.akses, lk), sini: x.akses === l.wadah.akses }));
    const sini = per.find((x) => x.sini)?.st ?? { kode: '', teks: '' };
    const lain = per.filter((x) => !x.sini && x.st.kode);
    const n = kelasLk(k, l, '', { ...lk, guruId: gid }).length;
    return `<div class="rounded-lg border ${i === 0 ? 'border-navy-600/40 bg-navy-600/5' : 'border-slate-200 bg-slate-50'} px-2.5 py-2">
      <div class="flex flex-wrap items-baseline gap-x-2"><b>${esc(namaLingkupModel(p, lk))}</b><span class="text-[11px] text-slate-500">${n} kelas diajar${i === 0 ? ' · lingkup yang dipilih' : ''}</span>${i > 0 ? `<button class="ml-auto text-[11px] underline" data-aksi="mxBukaLingkup" data-lt="${esc(himp(lk.tingkat).join(','))}" data-lj="${esc(himp(lk.jurusan).join(','))}" data-lr="${esc(lk.rombelId ?? '')}" data-lg="">Buka di matriks</button>` : ''}</div>
      <div class="mt-0.5 text-xs">Di ${esc(dibuka)}: <b>${esc(sini.teks || 'tidak diatur')}</b>${lain.map((x) => ` · <span class="text-slate-500">${esc(x.nama)}: ${esc(x.st.teks)}</span>`).join('')}</div>
      ${sini.kode === 'hanya' || sini.kode === 'tutup' ? `<div class="mt-0.5 text-[11px] text-slate-500"><button class="underline" data-aksi="mxHanyaLkG" data-lk="${esc(kunciLk(lk))}">Lepas tanda ★ hanya pada lingkup ini</button></div>` : ''}
      ${tombolLk(lk, sini.kode, !!sini.kode && sini.kode !== 'tutup', l.master ? 'Hapus' : 'Ikut induk', true)}</div>`;
  }).join('');
  const isi = isiGuru(p, l);
  const ef = isi.sel.get(gid)?.get(u);
  const nama = (s?: string) => (s === 'boleh' ? 'Boleh' : s === 'tidak' ? 'Tidak boleh' : s === 'cadangan' ? 'Cadangan (hanya bila ruang lain penuh)' : 'tidak diatur');
  return modal(`<div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(guru.kode)} × ${esc(ruang.kode)}</b><span class="text-slate-500">${esc(guru.nama)} · ${esc(ruang.nama)}</span><button class="tombol ml-auto" data-aksi="mxTutup">Tutup</button></div>
    <div class="mt-1 text-xs text-slate-600">Hasil pada lingkup yang dipilih (${esc(namaLingkup(p, false))}): <b>${nama(ef?.status)}</b>${ef?.campur ? ' <span class="text-amber-700">(berbeda antarkelas)</span>' : ''}. Di bawah ini semua aturan guru ini untuk ${esc(ruang.kode)}, per lingkup; tombol status mengubah lingkup itu di <b>${esc(dibuka)}</b>. Lingkup yang lebih khusus menang. Ruang yang Boleh bagi guru otomatis tersedia bagi kelas yang diajarnya.</div>
    <div class="mt-2 grid gap-1.5">${kartu}</div>
    ${formTambahLk(k, l, '', gid)}
    ${bukaLain(k, l, (a) => aturanGuru(a) && !!a.subjek.guruIds?.includes(gid) && aturanSisa(a))}`);
}

export function renderGuruMatriks(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const isi0 = isiGuru(p, l);
  const sini = petaGuruLapis(l.wadah.akses, lingkupG());
  const hanyaSini = hanyaGuruLapis(l.wadah.akses, lingkupG());
  const grup = kelompokRuang(p);
  const kolom = grup.flatMap((x) => x.ruang);
  const baris = guruTampil(k, l);
  const semua = lapisanAkses(p, l).flatMap((x) => x.akses ?? []);
  const jumlahAturan = semua.filter(aturanGuru).length;
  const isi = baris.map((g) => {
    const e = isi0.sel.get(g.id);
    const hanya = isi0.hanya.has(g.id);
    const sel = kolom.map((r) => {
      const x = e?.get(r.id);
      const s = sini.get(g.id)?.get(r.id);
      const tutup = !x && hanya && !!e && [...e.values()].some((v) => v.status === 'boleh');
      const warna = x ? (x.status === 'tidak' ? 'bg-red-100 text-red-500' : x.status === 'cadangan' ? 'bg-amber-200 text-amber-900' : hanya ? 'bg-violet-200 text-violet-900' : 'bg-emerald-200 text-emerald-900') : tutup ? 'bg-red-50 text-red-300' : 'bg-slate-100 text-transparent';
      const huruf = x ? (x.campur ? '~' : x.status === 'tidak' ? '×' : x.status === 'cadangan' ? 'C' : hanya ? '★' : '✓') : tutup ? '×' : '·';
      const pilih = mx.pilihG?.g === g.id && mx.pilihG?.u === r.id;
      return `<td data-msel="g|${esc(g.id)}|${esc(r.id)}" data-aksi="mxSel" class="${SEL} ${warna} ${s ? 'peta-ubah' : ''} ${x?.campur ? 'border border-dashed border-amber-600' : ''} ${pilih ? 'ring-2 ring-navy-600' : ''}">${huruf}</td>`;
    }).join('');
    return `<tr><th class="sticky left-0 z-10 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white pr-1 text-left"><button data-aksi="mxBarisG" data-g="${esc(g.id)}" class="block w-full truncate text-left text-xs font-bold hover:text-navy-700" title="${esc(g.nama)}: klik untuk mengecat satu baris (kuas Hanya: menandai guru ini hanya di ruang Boleh)">${esc(g.kode)} <span class="hidden font-normal text-slate-500 sm:inline">${esc(g.nama)}</span>${hanya ? ' <span class="rounded bg-violet-100 px-1 text-[10px] font-semibold text-violet-800" title="Hanya di ruang yang Boleh">hanya</span>' : ''}</button></th>${sel}</tr>`;
  }).join('');
  void hanyaSini;
  return `<div class="kartu min-w-0 p-4"><div class="text-base font-bold">Guru × ruang</div>
    <div class="mt-0.5 text-xs text-slate-500">Mis. "Pak Adin hanya di B3": kuas ★ Hanya pada B3. Kosong = tidak membatasi guru. Ruang yang Boleh bagi guru otomatis tersedia bagi kelas yang diajarnya. ${jumlahAturan} aturan guru di lapisan yang terlihat.</div>
    <div class="mt-3 flex flex-wrap items-center gap-2 text-xs">${pilihLingkup(p, k, false)}<span class="text-slate-500">Lingkup lain tetap utuh.</span></div>
    <div class="mt-2 flex flex-wrap items-center gap-2"><span class="text-xs font-bold text-slate-700">Kuas:</span>${kuasHtml(KUAS_G, mx.kuasG, 'mxKuasG')}</div>
    <div class="mt-1 text-xs text-slate-500">${mx.kuasG === 'lihat' ? 'Klik sel untuk membuka detail dan mengubahnya. Pilih kuas lain untuk mengecat: klik atau seret; klik nama guru = satu baris, kode ruang = satu kolom.' : mx.kuasG === 'hanya' ? 'Kuas <b>★ Hanya</b>: klik atau seret ruang yang satu-satunya boleh bagi guru itu; ruang lain otomatis tidak boleh. Klik nama guru = tandai/lepas "hanya" tanpa mengubah ruang.' : `Kuas <b>${esc(KUAS_G.find((x) => x.v === mx.kuasG)?.label ?? '')}</b>: klik atau seret di atas sel; klik nama guru = satu baris, kode ruang = satu kolom (guru yang tampil).`}</div>
    <div class="mt-2 flex flex-wrap items-center gap-3 text-xs">
      <label class="flex items-center gap-1">Cari guru <input id="mxCari" class="isian !w-44" placeholder="kode atau nama, lalu Enter" value="${esc(mx.cari)}"></label>
      <label class="flex items-center gap-1"><input type="checkbox" data-aksi="mxHanyaAturan" ${mx.hanyaAturan ? 'checked' : ''}> hanya guru yang punya aturan</label>
      <span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-slate-100"></i>tidak diatur</span>
      <span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-violet-200"></i>hanya</span>
      <span class="flex items-center gap-1"><b class="rounded bg-amber-200 px-1 text-amber-900">C</b>cadangan (hanya bila ruang lain penuh)</span>
      <span class="flex items-center gap-1"><i class="peta-ubah inline-block h-3.5 w-3.5 rounded bg-white"></i>diatur ${l.master ? 'di Master' : 'di sini'}</span>
      <span class="flex items-center gap-1"><b class="rounded border border-dashed border-amber-600 px-1">~</b>berbeda antarkelas</span>
      <span class="text-slate-500">${baris.length} guru</span></div>
    <div class="mt-3 overflow-auto" data-gulir="matriks-guru"><table class="border-separate" style="border-spacing:2px">${kepalaTabel(grup, kolom, 'Guru', 'mxKolomG')}${isi}</table></div>
    ${kartuKonflik(k, l.sem, l.g)}
    <div class="mt-3 text-xs text-slate-500">Semua aturan guru tampil sebagai sel; ringkasan aturan di luar matriks ada di <button class="underline" data-aksi="petaSub" data-v="lanjutan">Pemeriksaan</button>.</div>${detailGuru(k, l)}</div>`;
}

// ------------------------------------------------------------------ Mapel × Ruang


/** Keadaan akhir mapel pada lingkup ini menurut semua lapisan (lapisan terdalam menimpa prioritas; larangan digabung). */
function efektifMapel(p: Proyek, l: Lapisan, m: string): KeadaanMapel {
  if (mx.rombel) return mapelPadaKelas(p, lapisList(p, l), m, mx.rombel, mx.guruM || undefined);
  let prio: string[] = [];
  let hanya = false;
  let lepas = false;
  const tidak = new Set<string>();
  const cadangan = new Set<string>();
  let ada = false;
  for (const x of lapisanAkses(p, l)) {
    const c = keadaanMapel(x.akses, m, lingkup());
    if (c.ada) ada = true;
    for (const u of c.tidak) { tidak.add(u); cadangan.delete(u); }
    for (const u of c.cadangan) { cadangan.add(u); tidak.delete(u); }
    if (c.prio.length || c.lepas) { prio = c.prio; hanya = c.hanya; lepas = c.lepas; for (const u of c.prio) { cadangan.delete(u); tidak.delete(u); } }
  }
  return { prio: prio.filter((u) => !cadangan.has(u) && !tidak.has(u)), tidak: [...tidak], cadangan: [...cadangan], hanya, lepas, ada };
}

interface LainSel { a: AturanAkses; asal: string }
/** Aturan mapel yang menyentuh sel ini tetapi berlingkup lain dari yang sedang dipilih (kelas tertentu, kelompok, guru, dst.). */
function lainSel(p: Proyek, l: Lapisan, m: string, u: string): LainSel[] {
  const hasil: LainSel[] = [];
  for (const x of lapisanAkses(p, l)) for (const a of x.akses ?? []) if (aturanMapel(a) && a.subjek.mapelIds?.includes(m) && a.ruangIds.includes(u) && !cocokLingkup(a, m, lingkup())) hasil.push({ a, asal: x.nama });
  return hasil;
}
const bisaDibuka = (a: AturanAkses): boolean => (a.subjek.mapelIds?.length ?? 0) <= 1 && (a.subjek.rombelIds?.length ?? 0) <= 1 && (a.subjek.guruIds?.length ?? 0) <= 1 && !(a.subjek.rombelIds?.length && (a.subjek.tingkat?.length || a.subjek.jurusan?.length));
const namaSubjek = (p: Proyek, a: AturanAkses): string => ringkasSubjek(p, a.subjek);

function mapelTampil(k: Konteks, l: Lapisan): Proyek['master']['mapel'] {
  const p = k.p;
  const aktif = tidakAktif(k, l);
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const ada = new Set<string>();
  for (const b of p.beban ?? []) {
    const r = rombel.get(b.rombelId);
    if (!r || aktif.has(r.id) || (mx.rombel && r.id !== mx.rombel) || !masukLingkup(r) || (mx.guruM && b.guruId !== mx.guruM && !b.timGuruIds.includes(mx.guruM))) continue;
    ada.add(b.mapelId);
  }
  for (const x of lapisanAkses(p, l)) for (const a of x.akses ?? []) if (aturanMapel(a) && a.subjek.mapelIds?.length === 1 && cocokLingkup(a, a.subjek.mapelIds[0]!, lingkup())) ada.add(a.subjek.mapelIds[0]!);
  return p.master.mapel.filter((m) => ada.has(m.id)).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
}


// ---- jendela sel Mapel × Ruang: SEMUA lingkup yang mengatur sel ini, masing-masing bisa diubah di tempat

/** Kunci teks sebuah lingkup (untuk atribut data-lk): angkatan;jurusan;kelas;guru. */
const kunciLk = (l: Lingkup): string => [[...himp(l.tingkat)].sort().join(','), [...himp(l.jurusan)].sort().join(','), l.rombelId ?? '', l.guruId ?? ''].join(';');
const lkDari = (s: string): Lingkup => {
  const [t = '', j = '', r = '', g = ''] = s.split(';');
  return r ? { rombelId: r, ...(g ? { guruId: g } : {}) } : { ...(t ? { tingkat: t.split(',') } : {}), ...(j ? { jurusan: j.split(',') } : {}), ...(g ? { guruId: g } : {}) };
};
function himp(v?: string | string[]): string[] {
  return v === undefined ? [] : Array.isArray(v) ? v : v ? [v] : [];
}
const lkAturan = (a: AturanAkses): Lingkup => (a.subjek.rombelIds?.length
  ? { rombelId: a.subjek.rombelIds[0], ...(a.subjek.guruIds?.[0] ? { guruId: a.subjek.guruIds[0] } : {}) }
  : { ...(a.subjek.tingkat?.length ? { tingkat: a.subjek.tingkat } : {}), ...(a.subjek.jurusan?.length ? { jurusan: a.subjek.jurusan } : {}), ...(a.subjek.guruIds?.[0] ? { guruId: a.subjek.guruIds[0] } : {}) });

type KodeSt = 'prioritas' | 'hanya' | 'cadangan' | 'tidak' | 'tutup' | '';
/** Status satu ruang bagi satu mapel pada satu lingkup di satu lapisan. */
function statusLk(p: Proyek, daftar: AturanAkses[] | undefined, m: string, lk: Lingkup, u: string): { kode: KodeSt; teks: string } {
  const c = keadaanMapel(daftar, m, lk);
  const kode = (id: string) => p.master.ruang.find((x) => x.id === id)?.kode ?? '?';
  if (!c.ada) return { kode: '', teks: '' };
  const i = c.prio.indexOf(u);
  if (i >= 0) return c.hanya && c.prio.length === 1 ? { kode: 'hanya', teks: 'hanya ruang ini' } : { kode: 'prioritas', teks: `prioritas ke-${i + 1}${c.prio.length > 1 ? ` dari ${c.prio.map(kode).join(', ')}` : ''}${c.hanya ? ' (ruang lain tidak boleh)' : ''}` };
  if (c.cadangan.includes(u)) return { kode: 'cadangan', teks: 'cadangan' };
  if (c.tidak.includes(u)) return { kode: 'tidak', teks: 'tidak boleh' };
  if (c.hanya && c.prio.length) return { kode: 'tutup', teks: `tidak boleh (hanya ${c.prio.map(kode).join(', ')})` };
  return { kode: '', teks: '' };
}

const TOMBOL_LK: { v: string; label: string; ket: string }[] = [
  { v: 'prioritas', label: '1 Prioritas', ket: 'Jadikan ruang prioritas (urutan terakhir)' },
  { v: 'hanya', label: '★ Hanya ini', ket: 'Hanya ruang ini; ruang lain tertutup bagi mapel ini pada lingkup ini' },
  { v: 'cadangan', label: 'C Cadangan', ket: 'Dipakai hanya bila ruang pilihan utamanya penuh' },
  { v: 'tidak', label: '× Tidak', ket: 'Mapel ini tidak boleh di ruang ini pada lingkup ini' },
];
const TOMBOL_LK_G: { v: string; label: string; ket: string }[] = [
  { v: 'boleh', label: '✓ Boleh', ket: 'Guru boleh memakai ruang ini pada lingkup ini' },
  { v: 'hanya', label: '★ Hanya ini', ket: 'Guru hanya boleh di ruang Boleh pada lingkup ini; ruang lain tertutup' },
  { v: 'cadangan', label: 'C Cadangan', ket: 'Beban guru ini memakai ruang ini hanya bila ruang pilihan utamanya penuh' },
  { v: 'tidak', label: '× Tidak', ket: 'Beban guru ini tidak boleh di ruang ini pada lingkup ini' },
];
const tombolLk = (lk: Lingkup, aktif: KodeSt | string, bolehHapus: boolean, labelHapus: string, guru = false): string =>
  `<div class="mt-1.5 flex flex-wrap gap-1">${(guru ? TOMBOL_LK_G : TOMBOL_LK).map((x) => `<button class="tombol !px-2 !py-0.5 !text-[11px] ${aktif === x.v ? '!border-navy-700 !bg-navy-600 !text-white' : ''}" data-aksi="${guru ? 'mxSetLkG' : 'mxSetLk'}" data-lk="${esc(kunciLk(lk))}" data-v="${x.v}" title="${esc(x.ket)}" aria-pressed="${aktif === x.v}">${x.label}</button>`).join('')}<button class="tombol !px-2 !py-0.5 !text-[11px]" data-aksi="${guru ? 'mxSetLkG' : 'mxSetLk'}" data-lk="${esc(kunciLk(lk))}" data-v="hapus" ${bolehHapus ? '' : 'disabled'}>⌫ ${labelHapus}</button></div>`;

/** Kelas aktif yang punya beban mapel ini dan termasuk lingkup. */
function kelasLk(k: Konteks, l: Lapisan, m: string, lk: Lingkup): Proyek['master']['rombel'] {
  const p = k.p;
  const aktif = tidakAktif(k, l);
  const ada = new Set((p.beban ?? []).filter((b) => (!m || b.mapelId === m) && (!lk.guruId || b.guruId === lk.guruId || b.timGuruIds.includes(lk.guruId))).map((b) => b.rombelId));
  const s = { ...(lk.rombelId ? { rombelIds: [lk.rombelId] } : {}), ...(himp(lk.tingkat).length ? { tingkat: himp(lk.tingkat) } : {}), ...(himp(lk.jurusan).length ? { jurusan: himp(lk.jurusan) } : {}) };
  return p.master.rombel.filter((r) => !aktif.has(r.id) && ada.has(r.id) && subjekCocok(s, r));
}

/** Hasil akhir per kelas untuk sel ini beserta aturan yang menentukannya (aturan tanpa guru tertentu). */
function hasilPerKelas(k: Konteks, l: Lapisan, m: string, u: string): string {
  const p = k.p;
  const lap = lapisanAkses(p, l);
  const per = new Map<string, string[]>();
  for (const r of kelasLk(k, l, m, {})) {
    const h = mapelPadaKelas(p, lap.map((x) => x.akses), m, r.id);
    const i = h.prio.indexOf(u);
    const st = i >= 0 ? `prioritas ke-${i + 1}` : h.cadangan.includes(u) ? 'cadangan' : h.tidak.includes(u) ? 'tidak boleh' : 'tidak diatur';
    let asal = '';
    for (const x of lap) for (const a of urutMapel(x.akses)) {
      if (!a.subjek.mapelIds?.includes(m) || a.subjek.guruIds?.length || !subjekCocok(a.subjek, r)) continue;
      if (a.ruangIds.includes(u) || a.lainnya === 'tidak' || a.status === 'boleh' || a.status === 'utama') asal = `${namaLingkupModel(p, lkAturan(a))} · ${x.nama === 'Master' && !l.master ? 'Master' : x.nama}`;
    }
    const kunci = `${st}|${st === 'tidak diatur' ? '' : asal}`;
    per.set(kunci, [...(per.get(kunci) ?? []), r.kode]);
  }
  if (!per.size) return '';
  return `<div class="mt-3 text-xs font-bold text-slate-600">Hasil akhir per kelas (aturan yang menang)</div><div class="mt-1 grid gap-1 text-xs">${[...per].map(([kunci, kelas]) => {
    const [st, asal] = kunci.split('|') as [string, string];
    return `<div class="rounded bg-slate-50 px-2 py-1"><b>${esc(st)}</b>${asal ? ` <span class="text-slate-500">oleh ${esc(asal)}</span>` : ''}<div class="text-slate-600">${esc(kelas.join(', '))}</div></div>`;
  }).join('')}</div>`;
}

/** Formulir menambah aturan untuk lingkup lain langsung dari jendela sel. */
function formTambahLk(k: Konteks, l: Lapisan, m: string, guruId = ''): string {
  const p = k.p;
  const f = mx.tambahM;
  if (!f) return `<button class="tombol mt-2" data-aksi="mxTambahLk">+ Tambah lingkup (angkatan, jurusan, kelas, atau guru)</button>`;
  const tingkat = [...new Set(p.master.rombel.map((r) => r.tingkat))];
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const chip = (aksi: string, v: string, on: boolean, label = v) => `<button type="button" class="rounded-full border px-2 py-0.5 text-[11px] font-bold ${on ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-300 bg-white text-slate-700'}" data-aksi="${aksi}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
  const g0 = guruId ? '' : f.g;
  const lk: Lingkup = f.r ? { rombelId: f.r, ...(g0 ? { guruId: g0 } : {}) } : { ...(f.t.length ? { tingkat: f.t } : {}), ...(f.j.length ? { jurusan: f.j } : {}), ...(g0 ? { guruId: g0 } : {}) };
  const saring = guruId ? { guruId } : {};
  const kelas = kelasLk(k, l, m, f.r ? saring : { ...lk, ...saring });
  const guruAda = new Set((p.beban ?? []).filter((b) => b.mapelId === m).flatMap((b) => [b.guruId, ...b.timGuruIds]));
  const guru = p.master.guru.filter((g) => guruAda.has(g.id)).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
  const nKelas = kelasLk(k, l, m, { ...lk, ...saring }).length;
  return `<div class="mt-2 rounded-lg border-2 border-dashed border-sky-300 bg-sky-50/50 p-2">
    <div class="flex items-center gap-2 text-xs font-bold text-slate-700">Tambah lingkup<button class="tombol ml-auto !px-2 !py-0 !text-[11px]" data-aksi="mxTambahBatal">Batal</button></div>
    <div class="mt-1.5 flex flex-wrap items-center gap-1 text-[11px]"><span class="w-16 text-slate-500">Angkatan</span>${chip('mxTbT', '', !f.t.length, 'Semua')}${tingkat.map((t) => chip('mxTbT', t, f.t.includes(t))).join('')}</div>
    <div class="mt-1 flex flex-wrap items-center gap-1 text-[11px]"><span class="w-16 text-slate-500">Jurusan</span>${chip('mxTbJ', '', !f.j.length, 'Semua')}${jurusan.map((j) => chip('mxTbJ', j, f.j.includes(j))).join('')}</div>
    <div class="mt-1 flex flex-wrap items-center gap-1 text-[11px]"><span class="w-16 text-slate-500">atau kelas</span><select class="isian !w-auto !py-0 !text-[11px]" data-aksi="mxTbR"><option value="">—</option>${kelas.map((r) => `<option value="${esc(r.id)}" ${f.r === r.id ? 'selected' : ''}>${esc(r.kode)}</option>`).join('')}</select>
      ${guruId ? '' : `<span class="ml-2 text-slate-500">guru</span><select class="isian !w-auto !py-0 !text-[11px]" data-aksi="mxTbG"><option value="">siapa pun</option>${guru.map((g) => `<option value="${esc(g.id)}" ${f.g === g.id ? 'selected' : ''}>${esc(g.kode)} ${esc(g.nama)}</option>`).join('')}</select>`}</div>
    <div class="mt-1.5 text-[11px] text-slate-600">Lingkup: <b>${esc(namaLingkupModel(p, lk))}</b> (${nKelas} kelas ${guruId ? 'yang diajar guru ini' : 'dengan mapel ini'}). Pilih status untuk ruang ini:</div>
    ${tombolLk(lk, '', false, 'Hapus', !!guruId)}</div>`;
}

function detailMapel(k: Konteks, l: Lapisan): string {
  if (mx.pilihM?.u) return detailSelMapel(k, l);
  return detailBarisMapel(k, l);
}

function detailSelMapel(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const { m: mid, u } = mx.pilihM as { m: string; u: string };
  const mapel = p.master.mapel.find((x) => x.id === mid);
  const ruang = p.master.ruang.find((x) => x.id === u);
  if (!mapel || !ruang) return '';
  const lap = lapisanAkses(p, l);
  const namaLap = (n: string) => (n === 'Master' && !l.master ? 'Master' : n);
  const dibuka = l.master ? 'Master' : l.g ? 'kegiatan ini' : 'semester ini';
  // semua lingkup yang punya aturan mapel ini yang menyentuh ruang ini, di lapisan mana pun; lingkup yang dipilih selalu pertama
  const daftar = new Map<string, Lingkup>([[kunciLk(lingkup()), lingkup()]]);
  for (const x of lap) for (const a of x.akses ?? []) {
    if (!aturanMapel(a) || a.subjek.mapelIds?.length !== 1 || a.subjek.mapelIds[0] !== mid) continue;
    const lk = lkAturan(a);
    if (statusLk(p, x.akses, mid, lk, u).kode) daftar.set(kunciLk(lk), lk);
  }
  const kartu = [...daftar.values()].map((lk, i) => {
    const per = lap.map((x) => ({ nama: namaLap(x.nama), st: statusLk(p, x.akses, mid, lk, u), sini: x.akses === l.wadah.akses }));
    const sini = per.find((x) => x.sini)?.st ?? { kode: '' as KodeSt, teks: '' };
    const lain = per.filter((x) => !x.sini && x.st.kode);
    const n = kelasLk(k, l, mid, lk).length;
    const cur = keadaanMapel(l.wadah.akses, mid, lk);
    const bolehHapus = sini.kode !== '' && sini.kode !== 'tutup';
    return `<div class="rounded-lg border ${i === 0 ? 'border-navy-600/40 bg-navy-600/5' : 'border-slate-200 bg-slate-50'} px-2.5 py-2">
      <div class="flex flex-wrap items-baseline gap-x-2"><b>${esc(namaLingkupModel(p, lk))}</b><span class="text-[11px] text-slate-500">${n} kelas${i === 0 ? ' · lingkup yang dipilih' : ''}</span>${i > 0 ? `<button class="ml-auto text-[11px] underline" data-aksi="mxBukaLingkup" data-lt="${esc(himp(lk.tingkat).join(','))}" data-lj="${esc(himp(lk.jurusan).join(','))}" data-lr="${esc(lk.rombelId ?? '')}" data-lg="${esc(lk.guruId ?? '')}" title="Pindah ke lingkup ini di matriks (mis. untuk mengatur urutan prioritas)">Buka di matriks</button>` : ''}</div>
      <div class="mt-0.5 text-xs">Di ${esc(dibuka)}: <b>${esc(sini.teks || 'tidak diatur')}</b>${lain.map((x) => ` · <span class="text-slate-500">${esc(x.nama)}: ${esc(x.st.teks)}</span>`).join('')}</div>
      ${cur.prio.length > 1 && cur.prio.includes(u) ? `<div class="mt-0.5 text-[11px] text-slate-500">Urutan prioritas: ${cur.prio.map((id, j) => `<button class="underline" data-aksi="mxGeserLk" data-lk="${esc(kunciLk(lk))}" data-u="${esc(id)}" data-d="-1" ${j === 0 ? 'disabled' : ''} title="naikkan">${esc(p.master.ruang.find((x) => x.id === id)?.kode ?? '?')}</button>`).join(' → ')} <span>(klik ruang untuk menaikkan urutannya)</span></div>` : ''}
      ${tombolLk(lk, sini.kode, bolehHapus, l.master ? 'Hapus' : 'Ikut induk')}</div>`;
  }).join('');
  return modal(`<div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(mapel.kode)} × ${esc(ruang.kode)}</b><span class="text-slate-500">${esc(mapel.nama)} · ${esc(ruang.nama)}</span><button class="tombol ml-auto" data-aksi="mxTutup">Tutup</button></div>
    <div class="mt-1 text-xs text-slate-600">Semua aturan yang mengatur ${esc(mapel.kode)} di ${esc(ruang.kode)}, per lingkup. Tombol status mengubah lingkup itu di <b>${esc(dibuka)}</b>${l.master ? '' : ' (menimpa Master/induk untuk lingkup yang sama)'}. Lingkup yang lebih khusus (kelas, guru) menang atas yang umum.</div>
    <div class="mt-2 grid gap-1.5">${kartu}</div>
    ${formTambahLk(k, l, mid)}
    ${hasilPerKelas(k, l, mid, u)}`);
}

function detailBarisMapel(k: Konteks, l: Lapisan): string {
  if (!mx.pilihM) return '';
  const p = k.p;
  const { m: mid, u } = mx.pilihM;
  const mapel = p.master.mapel.find((x) => x.id === mid);
  if (!mapel) return '';
  const ruang = p.master.ruang.find((x) => x.id === u);
  const sini = keadaanMapel(l.wadah.akses, mid, lingkup());
  const ef = efektifMapel(p, l, mid);
  const kode = (id: string) => p.master.ruang.find((x) => x.id === id)?.kode ?? '?';
  const stSel = !u ? '' : ef.prio.includes(u) ? `Prioritas ke-${ef.prio.indexOf(u) + 1}` : ef.tidak.includes(u) ? 'Tidak boleh' : ef.cadangan.includes(u) ? 'Cadangan (dipakai hanya bila ruang pilihan utama penuh)' : ef.hanya && ef.prio.length ? 'Tidak boleh (mapel ini hanya di ruang prioritas)' : 'tidak diatur';
  const sel = ruang ? `<div class="mt-1">Ruang <b>${esc(ruang.kode)}</b> (${esc(ruang.nama)}): <b>${esc(stSel)}</b>.</div>
    <div class="mt-2 flex flex-wrap gap-1.5"><button class="tombol" data-aksi="mxSetM" data-v="prioritas" ${sini.prio.includes(u) ? 'disabled' : ''}>1 Jadikan prioritas (urutan terakhir)</button><button class="tombol" data-aksi="mxSetM" data-v="hanya" title="Hanya ruang ini; semua ruang lain tertutup bagi mapel ini" ${sini.prio.length === 1 && sini.prio[0] === u && sini.hanya ? 'disabled' : ''}>★ Hanya ruang ini</button><button class="tombol" data-aksi="mxSetM" data-v="cadangan" title="Dipakai mapel ini hanya bila ruang pilihan utamanya penuh" ${sini.cadangan.includes(u) ? 'disabled' : ''}>C Cadangan</button><button class="tombol" data-aksi="mxSetM" data-v="tidak" ${sini.tidak.includes(u) ? 'disabled' : ''}>× Tidak boleh</button><button class="tombol" data-aksi="mxSetM" data-v="hapus" ${sini.prio.includes(u) || sini.tidak.includes(u) || sini.cadangan.includes(u) ? '' : 'disabled'}>⌫ ${l.master ? 'Hapus' : 'Ikut induk'}</button></div>` : '';
  const urutan = sini.prio.length
    ? `<div class="mt-3 text-xs font-bold text-slate-600">Urutan prioritas di sini (dicoba dari atas)</div><div class="mt-1 grid gap-1">${sini.prio.map((id, i) => `<div class="flex items-center gap-1 rounded bg-slate-50 px-2 py-1"><b class="w-5">${i + 1}</b><span class="font-mono">${esc(kode(id))}</span><button class="tombol ml-auto !px-2 !py-0 !text-[11px]" data-aksi="mxGeser" data-u="${esc(id)}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="mxGeser" data-u="${esc(id)}" data-d="1" ${i === sini.prio.length - 1 ? 'disabled' : ''}>↓</button><button class="tombol !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="mxGeser" data-u="${esc(id)}" data-d="0">Buang</button></div>`).join('')}</div>
      <label class="mt-2 flex items-start gap-2"><input type="checkbox" data-aksi="mxHanya" ${sini.hanya ? 'checked' : ''}><span><b>Hanya ruang prioritas ini</b><br><span class="text-xs text-slate-500">Semua ruang lain tidak boleh dipakai mapel ini.</span></span></label>`
    : `<div class="mt-3 text-xs text-slate-500">${ef.prio.length ? `Mengikuti induk: prioritas ${esc(ef.prio.map(kode).join(', '))}.` : 'Belum ada ruang prioritas.'}${ef.prio.length && !sini.lepas && !l.master ? ' <button class="underline" data-aksi="mxLepas">Lepas prioritas induk di sini</button>' : ''}${sini.lepas ? ' Dilepas di sini: <button class="underline" data-aksi="mxKosongM">batalkan</button>' : ''}</div>`;
  return modal(`<div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(mapel.kode)}</b><span class="text-slate-500">${esc(mapel.nama)} · ${esc(namaLingkup(p))}</span><button class="tombol ml-auto" data-aksi="mxTutup">Tutup</button></div>
    ${sel}${urutan}
    <div class="mt-3"><button class="tombol" data-aksi="mxKosongM" ${sini.ada ? '' : 'disabled'}>${l.master ? 'Hapus semua pengaturan mapel ini' : 'Mapel ini ikut induk (hapus pengaturan di sini)'}</button></div>
    ${lainModal(k, l, mid, u)}`);
}

/** Daftar aturan lingkup lain pada sel yang dibuka, dengan tombol membuka lingkupnya atau merapikan kelompok. */
function lainModal(k: Konteks, l: Lapisan, mid: string, u: string): string {
  const p = k.p;
  const daftar = u ? lainSel(p, l, mid, u) : lapisanAkses(p, l).flatMap((x) => (x.akses ?? []).filter((a) => aturanMapel(a) && a.subjek.mapelIds?.includes(mid) && !cocokLingkup(a, mid, lingkup())).map((a) => ({ a, asal: x.nama })));
  if (!daftar.length) return '';
  const sini = milikSini(l);
  const kode = (ids: string[]) => ids.map((id) => p.master.ruang.find((x) => x.id === id)?.kode ?? '?').join(', ');
  return `<div class="mt-3 text-xs font-bold text-slate-600">Aturan lingkup lain ${u ? 'pada sel ini' : 'untuk mapel ini'}</div><div class="mt-1 grid gap-1.5">${daftar.map(({ a, asal }) => {
    const bisa = bisaDibuka(a);
    const milik = sini.has(a.id);
    const aksi = bisa
      ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="mxBukaLingkup" data-lt="${esc((a.subjek.tingkat ?? []).join(','))}" data-lj="${esc((a.subjek.jurusan ?? []).join(','))}" data-lr="${esc(a.subjek.rombelIds?.[0] ?? '')}" data-lg="${esc(a.subjek.guruIds?.[0] ?? '')}">Buka lingkup ini</button>`
      : milik ? '<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="mxRapikan" title="Pecah menjadi satu aturan per kelas/angkatan/jurusan/guru; hasil jadwal sama">Rapikan agar bisa disunting</button>'
      : `<span class="text-[11px] text-amber-700">aturan kelompok dari ${esc(asal)}: rapikan di ${esc(asal)}</span>`;
    return `<div class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"><div>${esc(namaSubjek(p, a))}: <b>${a.status === 'tidak' ? 'tidak boleh' : a.status === 'cadangan' ? 'cadangan' : 'prioritas'}</b> <span class="font-mono">${esc(kode(a.ruangIds))}</span>${a.lainnya === 'tidak' ? ' (hanya ruang itu)' : ''}${a.catatan ? ` <span class="text-slate-500">· ${esc(a.catatan)}</span>` : ''}</div><div class="mt-1 flex flex-wrap items-center gap-2"><span class="text-[11px] text-slate-400">${esc(asal === 'Master' && !l.master ? 'dari Master' : asal === 'induk' ? 'dari induk' : asal)}</span>${aksi}</div></div>`;
  }).join('')}</div>`;
}

export function renderMapelMatriks(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const grup = kelompokRuang(p);
  const kolom = grup.flatMap((x) => x.ruang);
  const baris = mapelTampil(k, l);
  const isi = baris.map((m) => {
    const ef = efektifMapel(p, l, m.id);
    const sini = keadaanMapel(l.wadah.akses, m.id, lingkup());
    const sel = kolom.map((r) => {
      const i = ef.prio.indexOf(r.id);
      const tdk = ef.tidak.includes(r.id);
      const cad = ef.cadangan.includes(r.id);
      const hanyaTutup = !tdk && !cad && i < 0 && ef.hanya && ef.prio.length > 0;
      const lain = i < 0 && !tdk && !cad && !hanyaTutup && !mx.rombel ? lainSel(p, l, m.id, r.id) : [];
      const l1 = lain[0]?.a;
      const warna = i >= 0 ? 'bg-emerald-200 text-emerald-900' : tdk ? 'bg-red-100 text-red-500' : cad ? 'bg-amber-200 text-amber-900' : hanyaTutup ? 'bg-red-50 text-red-300' : l1 ? 'border border-dashed border-amber-600 bg-amber-50 text-amber-800' : 'bg-slate-100 text-transparent';
      const huruf = i >= 0 ? String(i + 1) : tdk || hanyaTutup ? '×' : cad ? 'C' : l1 ? (l1.status === 'tidak' ? '×' : l1.status === 'cadangan' ? 'C' : String(l1.ruangIds.indexOf(r.id) + 1)) : '·';
      const ditandai = sini.prio.includes(r.id) || sini.tidak.includes(r.id) || sini.cadangan.includes(r.id);
      const pilih = mx.pilihM?.m === m.id && mx.pilihM?.u === r.id;
      return `<td data-msel="m|${esc(m.id)}|${esc(r.id)}" data-aksi="mxSel" class="${SEL} ${warna} ${ditandai ? 'peta-ubah' : ''} ${pilih ? 'ring-2 ring-navy-600' : ''}">${huruf}</td>`;
    }).join('');
    const lencana = [ef.hanya && ef.prio.length ? '<span class="rounded bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-800" title="Hanya di ruang prioritas">hanya</span>' : '', ef.lepas ? '<span class="rounded bg-slate-200 px-1 text-[10px] font-semibold text-slate-700" title="Prioritas dari induk dilepas">lepas</span>' : ''].filter(Boolean).join(' ');
    return `<tr><th class="sticky left-0 z-10 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white pr-1 text-left"><div class="flex items-center gap-1"><button data-aksi="mxBarisM" data-m="${esc(m.id)}" class="min-w-0 flex-1 truncate text-left text-xs font-bold hover:text-navy-700" title="${esc(m.nama)}: klik untuk membuka pengaturan baris ini">${esc(m.kode)} <span class="hidden font-normal text-slate-500 sm:inline">${esc(m.nama)}</span></button>${lencana}</div></th>${sel}</tr>`;
  }).join('');
  return `<div class="kartu min-w-0 p-4"><div class="text-base font-bold">Mapel terikat ruang</div>
    <div class="mt-0.5 text-xs text-slate-500">Satu baris per mapel: angka = ruang prioritas (dicoba berurutan), C = cadangan (dipakai hanya bila ruang pilihan utama penuh), × = tidak boleh. Berlaku untuk ${esc(namaLingkup(p))}.</div>
    ${l.master ? '' : `<label class="mt-2 flex items-start gap-2 text-sm"><input type="checkbox" data-aksi="ruangAbaikanPrio" ${(l.g ?? l.sem)?.abaikanPrioritas ? 'checked' : ''}><span><b>Abaikan semua ruang prioritas mapel selama ${l.g ? 'kegiatan' : 'semester'} ini</b><br><span class="text-xs text-slate-500">Ruang lalu ditentukan peta kelas × ruang dan jenis ruang mapel. Larangan tetap berlaku.</span></span></label>`}
    <div class="mt-3 flex flex-wrap items-center gap-2 text-xs">${pilihLingkup(p, k, true)}<span class="text-slate-500">${mx.rombel ? 'Sel = hasil akhir untuk kelas itu (semua aturan yang mengenainya); mengecat menulis aturan khusus kelas itu.' : 'Aturan lingkup lain (kelas tertentu, guru, kelompok) tampil sebagai sel berbingkai kuning putus-putus; klik untuk melihat dan membukanya.'}</span></div>
    <div class="mt-3 flex flex-wrap items-center gap-2"><span class="text-xs font-bold text-slate-700">Kuas:</span>${kuasHtml(KUAS_M, mx.kuasM, 'mxKuasM')}</div>
    <div class="mt-1 text-xs text-slate-500">${mx.kuasM === 'lihat' ? 'Klik sel atau nama mapel untuk membuka detail (urutan, "hanya ruang ini", lepas dari induk). Pilih kuas untuk mengecat: klik atau seret.' : mx.kuasM === 'prioritas' ? 'Kuas Prioritas: klik atau seret; urutan klik = urutan prioritas. Mengubah urutan: buka detail baris.' : `Kuas <b>${esc(KUAS_M.find((x) => x.v === mx.kuasM)?.label ?? '')}</b>: klik atau seret; nama mapel = satu baris, kode ruang = satu kolom.`}</div>
    <div class="mt-2 flex flex-wrap items-center gap-3 text-xs"><span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-slate-100"></i>tidak diatur</span><span class="flex items-center gap-1"><b class="rounded bg-amber-200 px-1 text-amber-900">C</b>cadangan</span><span class="flex items-center gap-1"><i class="peta-ubah inline-block h-3.5 w-3.5 rounded bg-white"></i>diatur ${l.master ? 'di Master' : 'di sini'}</span><span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded border border-dashed border-amber-600 bg-amber-50"></i>diatur untuk lingkup lain (klik untuk melihat)</span><span class="text-slate-500">${baris.length} mapel</span></div>
    <div class="mt-3 overflow-auto" data-gulir="matriks-mapel"><table class="border-separate" style="border-spacing:2px">${kepalaTabel(grup, kolom, 'Mapel', 'mxKolomM')}${isi}</table></div>
    <div class="mt-3 text-xs text-slate-500">Tidak ada aturan tersembunyi: semua aturan mapel tampil sebagai sel; yang berlingkup lain berbingkai putus-putus. Pemeriksaan: <button class="underline" data-aksi="petaSub" data-v="lanjutan">Pemeriksaan</button>.</div>${detailMapel(k, l)}</div>`;
}

// ------------------------------------------------------------------ aksi

function terapkanGuru(k: Konteks, ubahan: UbahanGuru[], hanya: UbahanHanya[] = [], lk: Lingkup = lingkupG()): void {
  if (!ubahan.length && !hanya.length) return;
  ubahWadah(k, masterDari(k), (w) => {
    const d = ubahSelGuru(w.akses, ubahan, lk, hanya);
    if (d.length) w.akses = d;
    else delete w.akses;
  });
}

function terapkanMapel(k: Konteks, fn: (d: AturanAkses[] | undefined) => AturanAkses[]): void {
  ubahWadah(k, masterDari(k), (w) => {
    const d = fn(w.akses);
    if (d.length) w.akses = d;
    else delete w.akses;
  });
}

function catGuru(k: Konteks, sel: [string, string][]): void {
  if (mx.kuasG === 'lihat') return;
  const status = mx.kuasG === 'hapus' ? null : mx.kuasG === 'hanya' ? 'boleh' : mx.kuasG;
  const hanya: UbahanHanya[] = mx.kuasG === 'hanya' ? [...new Set(sel.map(([g]) => g))].map((guruId) => ({ guruId, hanya: true })) : [];
  terapkanGuru(k, sel.map(([guruId, ruangId]) => ({ guruId, ruangId, status })), hanya);
}

function catMapel(k: Konteks, sel: [string, string][]): void {
  if (mx.kuasM === 'lihat') return;
  const aksi: AksiMapel = mx.kuasM;
  const ubahan: UbahanMapel[] = sel.map(([mapelId, ruangId]) => ({ mapelId, ruangId, aksi }));
  terapkanMapel(k, (d) => ubahSelMapel(d, lingkup(), ubahan));
}

const semuaRuang = (k: Konteks): string[] => kelompokRuang(k.p).flatMap((x) => x.ruang).map((r) => r.id);

/** Penangan klik matriks. Mengembalikan true bila aksi dikenali. */
export function klikMatriks(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  const l = lapisan(k, masterDari(k));
  switch (d.aksi) {
    case 'mxDiam':
      return true;
    case 'mxTutup':
      mx.pilihG = null;
      mx.pilihM = null;
      mx.tambahM = null;
      k.gambar();
      return true;
    case 'mxKuasG':
      mx.kuasG = d.v as KuasGuru;
      mx.pilihG = null;
      k.gambar();
      return true;
    case 'mxKuasM':
      mx.kuasM = d.v as KuasMapel;
      mx.pilihM = null;
      mx.tambahM = null;
      k.gambar();
      return true;
    case 'mxHanyaAturan':
      mx.hanyaAturan = !mx.hanyaAturan;
      k.gambar();
      return true;
    case 'mxSel': {
      const [jenis, id, u] = (el.dataset.msel ?? '').split('|') as [string, string, string];
      if (jenis === 'g') {
        if (mx.kuasG !== 'lihat') return true; // pengecatan diproses saat tetikus dilepas
        mx.pilihG = { g: id, u };
        mx.tambahM = null;
      } else {
        if (mx.kuasM !== 'lihat') return true;
        mx.pilihM = { m: id, u };
        mx.tambahM = null;
      }
      k.gambar();
      return true;
    }
    case 'mxSetLkG': {
      if (!mx.pilihG) return true;
      const { g, u } = mx.pilihG;
      const lk = lkDari(d.lk ?? '');
      mx.tambahM = null;
      if (d.v === 'hanya') terapkanGuru(k, [{ guruId: g, ruangId: u, status: 'boleh' }], [{ guruId: g, hanya: true }], lk);
      else terapkanGuru(k, [{ guruId: g, ruangId: u, status: d.v === 'hapus' ? null : (d.v as 'boleh' | 'tidak' | 'cadangan') }], [], lk);
      return true;
    }
    case 'mxHanyaLkG': {
      if (!mx.pilihG) return true;
      terapkanGuru(k, [], [{ guruId: mx.pilihG.g, hanya: false }], lkDari(d.lk ?? ''));
      return true;
    }
    case 'mxSetG': {
      if (!mx.pilihG) return true;
      const { g, u } = mx.pilihG;
      mx.pilihG = null;
      if (d.v === 'hanya') terapkanGuru(k, [{ guruId: g, ruangId: u, status: 'boleh' }], [{ guruId: g, hanya: true }]);
      else terapkanGuru(k, [{ guruId: g, ruangId: u, status: d.v === 'hapus' ? null : (d.v as 'boleh' | 'tidak' | 'cadangan') }]);
      return true;
    }
    case 'mxBarisG':
    case 'mxKolomG': {
      if (mx.kuasG === 'lihat') {
        k.lapor('Pilih kuas dulu (Boleh, Tidak, atau Ikut induk), lalu klik lagi.');
        return true;
      }
      if (mx.kuasG === 'hanya' && d.aksi === 'mxBarisG') {
        const sekarang = hanyaGuruLapis(l.wadah.akses, lingkupG()).has(d.g ?? '');
        terapkanGuru(k, [], [{ guruId: d.g ?? '', hanya: !sekarang }]);
        return true;
      }
      const guru = guruTampil(k, l).map((x) => x.id);
      catGuru(k, d.aksi === 'mxBarisG' ? semuaRuang(k).map((u) => [d.g ?? '', u]) : guru.map((g) => [g, d.u ?? '']));
      return true;
    }
    case 'mxHanyaG': {
      if (!mx.pilihG) return true;
      const { g } = mx.pilihG;
      const sekarang = hanyaGuruLapis(l.wadah.akses, lingkupG()).has(g);
      terapkanGuru(k, [], [{ guruId: g, hanya: !sekarang }]);
      return true;
    }
    case 'mxRapikan': {
      const n = (l.wadah.akses ?? []).filter((a) => pecahAturanKelompok([a]).dipecah).length;
      if (!n) {
        k.lapor('Tidak ada aturan kelompok di lapisan ini.');
        return true;
      }
      ubahWadah(k, masterDari(k), (w) => {
        const h = pecahAturanKelompok(w.akses);
        w.akses = h.daftar;
      });
      k.lapor(`${n} aturan kelompok dipecah per kelas/mapel/guru. Hasil jadwal tetap sama; bisa diurungkan.`);
      return true;
    }
    case 'mxBarisM':
      if (mx.kuasM === 'lihat') {
        mx.pilihM = { m: d.m ?? '', u: '' };
        mx.tambahM = null;
        k.gambar();
        return true;
      }
      if (mx.kuasM === 'prioritas') {
        k.lapor('Prioritas dipilih per ruang (urutannya penting): klik atau seret sel, atau buka detail baris dengan kuas Lihat.');
        return true;
      }
      catMapel(k, semuaRuang(k).map((u) => [d.m ?? '', u]));
      return true;
    case 'mxKolomM': {
      if (mx.kuasM === 'lihat') {
        k.lapor('Pilih kuas dulu (Tidak atau Ikut induk), lalu klik lagi.');
        return true;
      }
      if (mx.kuasM === 'prioritas') {
        k.lapor('Prioritas dipilih per mapel (urutannya penting): klik atau seret sel pada barisnya.');
        return true;
      }
      catMapel(k, mapelTampil(k, l).map((m) => [m.id, d.u ?? '']));
      return true;
    }
    case 'mxTingkat':
    case 'mxJurusan': {
      const daftar = d.aksi === 'mxTingkat' ? mx.tingkat : mx.jurusan;
      const v = d.v ?? '';
      const baru = !v ? [] : daftar.includes(v) ? daftar.filter((x) => x !== v) : [...daftar, v];
      if (d.aksi === 'mxTingkat') mx.tingkat = baru;
      else mx.jurusan = baru;
      if (mx.rombel && !k.p.master.rombel.some((r) => r.id === mx.rombel && masukLingkup(r))) mx.rombel = '';
      mx.pilihM = null;
      mx.tambahM = null;
      mx.pilihG = null;
      k.gambar();
      return true;
    }
    case 'mxBukaLingkup':
      mx.tingkat = (d.lt ?? '').split(',').filter(Boolean);
      mx.jurusan = (d.lj ?? '').split(',').filter(Boolean);
      mx.rombel = d.lr ?? '';
      mx.guruM = d.lg ?? '';
      k.gambar();
      return true;
    case 'mxSetM': {
      if (!mx.pilihM?.u) return true;
      const { m, u } = mx.pilihM;
      if (d.v === 'hanya') {
        terapkanMapel(k, (x) => tulisMapel(x, m, lingkup(), { prio: [u], tidak: keadaanMapel(x, m, lingkup()).tidak.filter((t) => t !== u), hanya: true, lepas: false }));
        return true;
      }
      terapkanMapel(k, (x) => ubahSelMapel(x, lingkup(), [{ mapelId: m, ruangId: u, aksi: d.v as AksiMapel }]));
      return true;
    }
    case 'mxSetLk': {
      if (!mx.pilihM?.u) return true;
      const { m, u } = mx.pilihM;
      const lk = lkDari(d.lk ?? '');
      mx.tambahM = null;
      if (d.v === 'hanya') terapkanMapel(k, (x) => tulisMapel(x, m, lk, { prio: [u], tidak: keadaanMapel(x, m, lk).tidak.filter((t) => t !== u), cadangan: keadaanMapel(x, m, lk).cadangan.filter((t) => t !== u), hanya: true, lepas: false }));
      else terapkanMapel(k, (x) => ubahSelMapel(x, lk, [{ mapelId: m, ruangId: u, aksi: d.v as AksiMapel }]));
      return true;
    }
    case 'mxGeserLk': {
      if (!mx.pilihM) return true;
      const { m } = mx.pilihM;
      terapkanMapel(k, (x) => geserPrioritas(x, m, lkDari(d.lk ?? ''), d.u ?? '', -1));
      return true;
    }
    case 'mxTambahLk':
      mx.tambahM = { t: [...mx.tingkat], j: [...mx.jurusan], r: '', g: '' };
      k.gambar();
      return true;
    case 'mxTambahBatal':
      mx.tambahM = null;
      k.gambar();
      return true;
    case 'mxTbT':
    case 'mxTbJ': {
      if (!mx.tambahM) return true;
      const kunci = d.aksi === 'mxTbT' ? 't' : 'j';
      const v = d.v ?? '';
      const lama = mx.tambahM[kunci];
      mx.tambahM = { ...mx.tambahM, [kunci]: !v ? [] : lama.includes(v) ? lama.filter((x) => x !== v) : [...lama, v], r: '' };
      k.gambar();
      return true;
    }
    case 'mxGeser': {
      if (!mx.pilihM) return true;
      const { m } = mx.pilihM;
      const arah = Number(d.d);
      terapkanMapel(k, (x) => (arah === 0 ? ubahSelMapel(x, lingkup(), [{ mapelId: m, ruangId: d.u ?? '', aksi: 'hapus' }]) : geserPrioritas(x, m, lingkup(), d.u ?? '', arah as -1 | 1)));
      return true;
    }
    case 'mxHanya': {
      if (!mx.pilihM) return true;
      const { m } = mx.pilihM;
      const sekarang = keadaanMapel(l.wadah.akses, m, lingkup()).hanya;
      terapkanMapel(k, (x) => tulisMapel(x, m, lingkup(), { hanya: !sekarang }));
      return true;
    }
    case 'mxLepas': {
      if (!mx.pilihM) return true;
      const { m } = mx.pilihM;
      terapkanMapel(k, (x) => tulisMapel(x, m, lingkup(), { prio: [], hanya: false, lepas: true }));
      return true;
    }
    case 'mxKosongM': {
      if (!mx.pilihM) return true;
      const { m } = mx.pilihM;
      terapkanMapel(k, (x) => kosongkanMapel(x, m, lingkup()));
      return true;
    }
  }
  return false;
}

export function ubahMatriks(k: Konteks, el: HTMLInputElement | HTMLSelectElement): boolean {
  if (el.id === 'mxCari') {
    mx.cari = el.value;
    k.gambar();
    return true;
  }
  switch (el.dataset.aksi) {
    case 'mxTbR':
    case 'mxTbG':
      if (!mx.tambahM) return true;
      mx.tambahM = el.dataset.aksi === 'mxTbR' ? { ...mx.tambahM, r: el.value } : { ...mx.tambahM, g: el.value };
      k.gambar();
      return true;
    case 'mxKelas':
    case 'mxGuruM': {
      const a = el.dataset.aksi;
      if (a === 'mxKelas') mx.rombel = el.value;
      else mx.guruM = el.value;
      mx.pilihM = null;
      mx.tambahM = null;
      mx.pilihG = null;
      k.gambar();
      return true;
    }

  }
  return false;
}

/** Esc: menutup jendela detail bila terbuka. */
export function tutupMatriks(): boolean {
  if (!mx.pilihG && !mx.pilihM) return false;
  mx.pilihG = null;
  mx.pilihM = null;
  mx.tambahM = null;
  return true;
}

/** Pengecatan dengan menyeret pada kedua matriks. */
const SEL_MATRIKS = 'td[data-msel], td[data-psel]';

/**
 * Penunjuk baris dan kolom: sel yang disorot (tetikus) atau disentuh/dipilih menyalakan nama baris, kode ruang, serta seluruh
 * baris dan kolomnya. Tetap menyala sampai sel lain dipilih, karena di ponsel tidak ada hover.
 */
function pasangPenunjuk(akar: HTMLElement): void {
  let kunci = '';
  const terapkan = () => {
    akar.querySelectorAll('.xh, .xh-aktif').forEach((e) => e.classList.remove('xh', 'xh-aktif'));
    akar.querySelectorAll<HTMLElement>('[data-gulir^="peta"], [data-gulir^="matriks-"]').forEach((w) => {
      const t = w.querySelector('table');
      const r1 = t?.rows[0];
      if (r1) w.style.setProperty('--xh-t1', `${r1.offsetHeight + 2}px`);
    });
    if (!kunci) return;
    const td = [...akar.querySelectorAll<HTMLElement>(SEL_MATRIKS)].find((x) => (x.dataset.msel ?? x.dataset.psel) === kunci);
    const tabel = td?.closest('table');
    if (!td || !tabel) return;
    const kol = (td as HTMLTableCellElement).cellIndex;
    const baris = td.parentElement as HTMLTableRowElement;
    td.classList.add('xh-aktif');
    baris.querySelectorAll('td').forEach((x) => x.classList.add('xh'));
    baris.cells[0]?.classList.add('xh');
    for (const tr of Array.from(tabel.rows)) {
      const c = tr.cells[kol];
      if (c && c.tagName === 'TD') c.classList.add('xh');
    }
    tabel.rows[1]?.cells[kol]?.classList.add('xh');
  };
  const pilih = (e: Event) => {
    const td = (e.target as HTMLElement).closest<HTMLElement>(SEL_MATRIKS);
    if (!td) return;
    const baru = td.dataset.msel ?? td.dataset.psel ?? '';
    if (baru === kunci) return;
    kunci = baru;
    terapkan();
  };
  akar.addEventListener('mouseover', pilih);
  akar.addEventListener('pointerdown', pilih);
  akar.addEventListener('touchstart', pilih, { passive: true });
  akar.addEventListener('click', (e) => {
    pilih(e);
    queueMicrotask(terapkan);
  });
  new MutationObserver(() => terapkan()).observe(akar, { childList: true, subtree: true });
}

export function pasangMatriks(akar: HTMLElement, k: Konteks): void {
  pasangPenunjuk(akar);
  let lukis: { jenis: string; sel: Map<string, [string, string]> } | null = null;
  const tandai = (td: HTMLElement) => {
    const key = td.dataset.msel ?? '';
    const [jenis, id, u] = key.split('|') as [string, string, string];
    if (!lukis || lukis.jenis !== jenis || lukis.sel.has(key)) return;
    lukis.sel.set(key, [id, u]);
    td.classList.add('peta-lukis');
  };
  akar.addEventListener('mousedown', (e) => {
    const td = (e.target as HTMLElement).closest<HTMLElement>('[data-msel]');
    if (!td || e.button !== 0) return;
    const jenis = td.dataset.msel?.startsWith('g|') ? 'g' : 'm';
    if ((jenis === 'g' ? mx.kuasG : mx.kuasM) === 'lihat') return;
    e.preventDefault();
    lukis = { jenis, sel: new Map() };
    tandai(td);
  });
  akar.addEventListener('mouseover', (e) => {
    if (!lukis) return;
    const td = (e.target as HTMLElement).closest<HTMLElement>('[data-msel]');
    if (td) tandai(td);
  });
  window.addEventListener('mouseup', () => {
    if (!lukis) return;
    const { jenis, sel } = lukis;
    lukis = null;
    if (jenis === 'g') catGuru(k, [...sel.values()]);
    else catMapel(k, [...sel.values()]);
  });
}
