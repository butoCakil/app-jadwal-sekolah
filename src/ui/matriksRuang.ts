// Matriks Guru × Ruang dan Mapel × Ruang (sub-tab Guru dan Mapel terikat ruang di pengaturan ruang). Pola sama dengan peta kelas × ruang:
// sel = hasil akhir, disunting dengan kuas atau jendela detail. Aturan yang lebih rumit tetap di Lanjutan.

import type { AturanAkses, Proyek, Ruang } from '../model/tipe';
import { aturanGuru, aturanMapel, pasanganGuruKelas } from '../model/akses';
import {
  aturanSelGuru, cocokLingkup, efektifGuru, geserPrioritas, keadaanMapel, kosongkanMapel, petaGuruLapis, tulisMapel, ubahSelGuru, ubahSelMapel,
  type AksiMapel, type KeadaanMapel, type LingkupMapel, type UbahanGuru, type UbahanMapel,
} from '../model/matriksAkses';
import type { Konteks } from './konteks';
import { barisAturan, kartuKonflik } from './aksesRuang';
import { kelompokRuang, lapisResolusi, lapisan, tidakAktif, ubahWadah, type Lapisan } from './lapisanRuang';
import { esc } from './util';

type KuasGuru = 'lihat' | 'boleh' | 'tidak' | 'hapus';
type KuasMapel = 'lihat' | 'prioritas' | 'tidak' | 'hapus';

const mx = {
  kuasG: 'lihat' as KuasGuru,
  kuasM: 'lihat' as KuasMapel,
  cari: '',
  hanyaAturan: false,
  tingkat: '',
  jurusan: '',
  pilihG: null as { g: string; u: string } | null,
  pilihM: null as { m: string; u: string } | null,
};

const masterDari = (k: Konteks): boolean => k.ui.tab === 'master';
const kodeRuang = (r: Ruang): string => r.kode.replace(/^RK\./, '');

const KUAS_G: { v: KuasGuru; label: string; kelas: string; ket: string }[] = [
  { v: 'lihat', label: '🔍 Lihat', kelas: 'text-slate-700', ket: 'Klik sel untuk membuka detailnya' },
  { v: 'boleh', label: '✓ Boleh', kelas: 'text-emerald-700', ket: 'Guru boleh memakai ruang ini; ruang itu juga tersedia bagi kelas yang diajarnya' },
  { v: 'tidak', label: '× Tidak', kelas: 'text-red-600', ket: 'Beban guru ini tidak boleh di ruang ini' },
  { v: 'hapus', label: '⌫ Ikut induk', kelas: 'text-slate-500', ket: 'Hapus pengaturan sel di sini' },
];
const KUAS_M: { v: KuasMapel; label: string; kelas: string; ket: string }[] = [
  { v: 'lihat', label: '🔍 Lihat', kelas: 'text-slate-700', ket: 'Klik sel untuk membuka detailnya' },
  { v: 'prioritas', label: '1 Prioritas', kelas: 'text-emerald-700', ket: 'Ruang prioritas mapel; urutan klik/seret = urutan prioritas' },
  { v: 'tidak', label: '× Tidak', kelas: 'text-red-600', ket: 'Mapel ini tidak boleh di ruang ini' },
  { v: 'hapus', label: '⌫ Ikut induk', kelas: 'text-slate-500', ket: 'Hapus pengaturan sel di sini' },
];

function kuasHtml<T extends string>(daftar: { v: T; label: string; kelas: string; ket: string }[], aktif: T, aksi: string): string {
  return daftar.map((x) => `<button data-aksi="${aksi}" data-v="${x.v}" title="${esc(x.ket)}" aria-pressed="${aktif === x.v}" class="rounded-lg border-2 px-2 py-1 text-xs font-bold ${x.kelas} ${aktif === x.v ? 'border-navy-700 bg-white shadow ring-2 ring-navy-600/20' : 'border-slate-200 bg-white'}">${x.label}</button>`).join('');
}

function kepalaTabel(grup: { kategori: string; ruang: Ruang[] }[], kolom: Ruang[], judul: string, aksiKolom: string): string {
  return `<tr><th class="sticky left-0 z-20 w-[10.5rem] min-w-[10.5rem] bg-white"></th>${grup.map((x) => `<th colspan="${x.ruang.length}" class="border-l-2 border-white bg-slate-100 px-1 py-0.5 text-[11px] font-bold text-navy-700">${esc(x.kategori)}</th>`).join('')}</tr>
    <tr><th class="sticky left-0 z-20 w-[10.5rem] min-w-[10.5rem] bg-white text-left text-[11px] font-semibold text-slate-500">${judul}</th>${kolom.map((r) => `<th class="px-0 align-bottom"><button data-aksi="${aksiKolom}" data-u="${esc(r.id)}" class="mx-auto block h-12 text-[10px] font-semibold text-slate-600 hover:text-navy-700" style="writing-mode:vertical-rl;transform:rotate(180deg)" title="${esc(`${r.kode} · ${r.nama}`)}: klik untuk mengecat satu kolom (baris yang tampil)">${esc(kodeRuang(r))}</button></th>`).join('')}</tr>`;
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
    .filter((g) => (ajar.has(g.id) || punya.has(g.id)) && (!mx.hanyaAturan || punya.has(g.id)) && (!q || `${g.kode} ${g.nama}`.toLowerCase().includes(q)))
    .sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
}

function detailGuru(k: Konteks, l: Lapisan): string {
  if (!mx.pilihG) return '';
  const p = k.p;
  const { g: gid, u } = mx.pilihG;
  const guru = p.master.guru.find((x) => x.id === gid);
  const ruang = p.master.ruang.find((x) => x.id === u);
  if (!guru || !ruang) return '';
  const [s1, g1] = lapisResolusi(l);
  const ef = efektifGuru(p, s1, g1).get(gid)?.get(u);
  const sini = petaGuruLapis(l.wadah.akses).get(gid)?.get(u);
  const nama = (s?: string) => (s === 'boleh' ? 'Boleh' : s === 'tidak' ? 'Tidak boleh' : 'tidak diatur');
  const tombol = (v: 'boleh' | 'tidak', t: string) => `<button class="tombol" data-aksi="mxSetG" data-v="${v}" ${sini === v ? 'disabled' : ''}>${t}</button>`;
  return modal(`<div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(guru.kode)} · ${esc(ruang.kode)}</b><span class="text-slate-500">${esc(guru.nama)} → ${esc(ruang.nama)}</span><button class="tombol ml-auto" data-aksi="mxTutup">Tutup</button></div>
    <div class="mt-1">Status berlaku: <b>${nama(ef?.status)}</b>${ef?.campur ? ' <span class="text-amber-700">(berbeda antarkelas: ada aturan khusus kelas, lihat di bawah)</span>' : ''}</div>
    <div class="mt-0.5 text-slate-600">${sini ? `Diatur di <b>${l.master ? 'Master' : l.g ? 'kegiatan ini' : 'semester ini'}</b>: ${nama(sini)}.` : `Tanpa pengaturan di ${l.master ? 'Master' : 'sini'}: mengikuti ${l.master ? 'aturan kelas' : 'induk'}.`} Ruang yang Boleh bagi guru otomatis tersedia bagi kelas yang diajarnya.</div>
    <div class="mt-2 flex flex-wrap gap-1.5">${tombol('boleh', '✓ Boleh')}${tombol('tidak', '× Tidak boleh')}<button class="tombol" data-aksi="mxSetG" data-v="hapus" ${sini ? '' : 'disabled'}>⌫ ${l.master ? 'Hapus pengaturan' : 'Ikut induk'}</button></div>
    ${bukaLain(k, l, (a) => aturanGuru(a) && !!a.subjek.guruIds?.includes(gid))}`);
}

export function renderGuruMatriks(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const [s1, g1] = lapisResolusi(l);
  const efektif = efektifGuru(p, s1, g1);
  const sini = petaGuruLapis(l.wadah.akses);
  const grup = kelompokRuang(p);
  const kolom = grup.flatMap((x) => x.ruang);
  const baris = guruTampil(k, l);
  const jumlahAturan = lapisanAkses(p, l).flatMap((x) => x.akses ?? []).filter(aturanGuru).length;
  const lain = (gid: string): number => lapisanAkses(p, l).flatMap((x) => x.akses ?? []).filter((a) => aturanGuru(a) && a.subjek.guruIds?.includes(gid) && !aturanSelGuru(a)).length;
  const isi = baris.map((g) => {
    const e = efektif.get(g.id);
    const n = lain(g.id);
    const sel = kolom.map((r) => {
      const x = e?.get(r.id);
      const s = sini.get(g.id)?.get(r.id);
      const warna = !x ? 'bg-slate-100 text-transparent' : x.status === 'tidak' ? 'bg-red-100 text-red-500' : 'bg-emerald-200 text-emerald-900';
      const huruf = !x ? '·' : x.campur ? '~' : x.status === 'tidak' ? '×' : '✓';
      const pilih = mx.pilihG?.g === g.id && mx.pilihG?.u === r.id;
      return `<td data-msel="g|${esc(g.id)}|${esc(r.id)}" data-aksi="mxSel" class="${SEL} ${warna} ${s ? 'peta-ubah' : ''} ${x?.campur ? 'border border-dashed border-amber-600' : ''} ${pilih ? 'ring-2 ring-navy-600' : ''}">${huruf}</td>`;
    }).join('');
    return `<tr><th class="sticky left-0 z-10 w-[10.5rem] min-w-[10.5rem] bg-white pr-1 text-left"><button data-aksi="mxBarisG" data-g="${esc(g.id)}" class="block w-full truncate text-left text-xs font-bold hover:text-navy-700" title="${esc(g.nama)}: klik untuk mengecat satu baris">${esc(g.kode)} <span class="font-normal text-slate-500">${esc(g.nama)}</span>${n ? ` <span class="rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800" title="${n} aturan rinci (khusus kelas/ruang lainnya/catatan), lihat jendela detail atau Lanjutan">+${n}</span>` : ''}</button></th>${sel}</tr>`;
  }).join('');
  return `<div class="kartu min-w-0 p-4"><div class="text-base font-bold">Guru × ruang</div>
    <div class="mt-0.5 text-xs text-slate-500">Mis. "Pak Adin boleh di B3" atau "tidak di lab AT". Ruang yang Boleh bagi guru otomatis tersedia bagi kelas yang diajarnya. ${jumlahAturan} aturan guru di lapisan yang terlihat.</div>
    <div class="mt-3 flex flex-wrap items-center gap-2"><span class="text-xs font-bold text-slate-700">Kuas:</span>${kuasHtml(KUAS_G, mx.kuasG, 'mxKuasG')}</div>
    <div class="mt-1 text-xs text-slate-500">${mx.kuasG === 'lihat' ? 'Klik sel untuk membuka detail dan mengubahnya. Pilih kuas lain untuk mengecat: klik atau seret; klik nama guru = satu baris, kode ruang = satu kolom.' : `Kuas <b>${esc(KUAS_G.find((x) => x.v === mx.kuasG)?.label ?? '')}</b>: klik atau seret di atas sel; klik nama guru = satu baris, kode ruang = satu kolom (guru yang tampil).`}</div>
    <div class="mt-2 flex flex-wrap items-center gap-3 text-xs">
      <label class="flex items-center gap-1">Cari guru <input id="mxCari" class="isian !w-44" placeholder="kode atau nama, lalu Enter" value="${esc(mx.cari)}"></label>
      <label class="flex items-center gap-1"><input type="checkbox" data-aksi="mxHanyaAturan" ${mx.hanyaAturan ? 'checked' : ''}> hanya guru yang punya aturan</label>
      <span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-slate-100"></i>tidak diatur</span>
      <span class="flex items-center gap-1"><i class="peta-ubah inline-block h-3.5 w-3.5 rounded bg-white"></i>diatur ${l.master ? 'di Master' : 'di sini'}</span>
      <span class="flex items-center gap-1"><b class="rounded border border-dashed border-amber-600 px-1">~</b>berbeda antarkelas</span>
      <span class="text-slate-500">${baris.length} guru</span></div>
    <div class="mt-3 overflow-auto" data-gulir="matriks-guru"><table class="border-separate" style="border-spacing:2px">${kepalaTabel(grup, kolom, 'Guru', 'mxKolomG')}${isi}</table></div>
    ${kartuKonflik(k, l.sem, l.g)}
    <div class="mt-3 text-xs text-slate-500">Aturan yang lebih rinci (khusus kelas tertentu, "hanya ruang ini", catatan) tampil sebagai lencana +N di baris guru dan di jendela detail; daftar lengkapnya ada di <button class="underline" data-aksi="petaSub" data-v="lanjutan">Lanjutan</button>.</div>${detailGuru(k, l)}</div>`;
}

// ------------------------------------------------------------------ Mapel × Ruang

const lingkup = (): LingkupMapel => ({ ...(mx.tingkat ? { tingkat: mx.tingkat } : {}), ...(mx.jurusan ? { jurusan: mx.jurusan } : {}) });
const namaLingkup = (): string => (mx.tingkat || mx.jurusan ? `kelas ${[mx.tingkat, mx.jurusan].filter(Boolean).join(' ')}` : 'semua kelas');

/** Keadaan akhir mapel pada lingkup ini menurut semua lapisan (lapisan terdalam menimpa prioritas; larangan digabung). */
function efektifMapel(p: Proyek, l: Lapisan, m: string): KeadaanMapel {
  let prio: string[] = [];
  let hanya = false;
  let lepas = false;
  const tidak = new Set<string>();
  let ada = false;
  for (const x of lapisanAkses(p, l)) {
    const c = keadaanMapel(x.akses, m, lingkup());
    if (c.ada) ada = true;
    for (const u of c.tidak) tidak.add(u);
    if (c.prio.length || c.lepas) { prio = c.prio; hanya = c.hanya; lepas = c.lepas; }
  }
  return { prio, tidak: [...tidak], hanya, lepas, ada };
}

function mapelTampil(k: Konteks, l: Lapisan): Proyek['master']['mapel'] {
  const p = k.p;
  const aktif = tidakAktif(k, l);
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const ada = new Set<string>();
  for (const b of p.beban ?? []) {
    const r = rombel.get(b.rombelId);
    if (!r || aktif.has(r.id) || (mx.tingkat && r.tingkat !== mx.tingkat) || (mx.jurusan && r.jurusan !== mx.jurusan)) continue;
    ada.add(b.mapelId);
  }
  for (const x of lapisanAkses(p, l)) for (const a of x.akses ?? []) if (aturanMapel(a) && a.subjek.mapelIds?.length === 1 && cocokLingkup(a, a.subjek.mapelIds[0]!, lingkup())) ada.add(a.subjek.mapelIds[0]!);
  return p.master.mapel.filter((m) => ada.has(m.id)).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true }));
}

const lainMapel = (p: Proyek, l: Lapisan, m: string): AturanAkses[] =>
  lapisanAkses(p, l).flatMap((x) => x.akses ?? []).filter((a) => aturanMapel(a) && a.subjek.mapelIds?.includes(m) && !cocokLingkup(a, m, lingkup()));

function detailMapel(k: Konteks, l: Lapisan): string {
  if (!mx.pilihM) return '';
  const p = k.p;
  const { m: mid, u } = mx.pilihM;
  const mapel = p.master.mapel.find((x) => x.id === mid);
  if (!mapel) return '';
  const ruang = p.master.ruang.find((x) => x.id === u);
  const sini = keadaanMapel(l.wadah.akses, mid, lingkup());
  const ef = efektifMapel(p, l, mid);
  const kode = (id: string) => p.master.ruang.find((x) => x.id === id)?.kode ?? '?';
  const stSel = !u ? '' : ef.prio.includes(u) ? `Prioritas ke-${ef.prio.indexOf(u) + 1}` : ef.tidak.includes(u) ? 'Tidak boleh' : ef.hanya && ef.prio.length ? 'Tidak boleh (mapel ini hanya di ruang prioritas)' : 'tidak diatur';
  const sel = ruang ? `<div class="mt-1">Ruang <b>${esc(ruang.kode)}</b> (${esc(ruang.nama)}): <b>${esc(stSel)}</b>.</div>
    <div class="mt-2 flex flex-wrap gap-1.5"><button class="tombol" data-aksi="mxSetM" data-v="prioritas" ${sini.prio.includes(u) ? 'disabled' : ''}>1 Jadikan prioritas (urutan terakhir)</button><button class="tombol" data-aksi="mxSetM" data-v="tidak" ${sini.tidak.includes(u) ? 'disabled' : ''}>× Tidak boleh</button><button class="tombol" data-aksi="mxSetM" data-v="hapus" ${sini.prio.includes(u) || sini.tidak.includes(u) ? '' : 'disabled'}>⌫ ${l.master ? 'Hapus' : 'Ikut induk'}</button></div>` : '';
  const urutan = sini.prio.length
    ? `<div class="mt-3 text-xs font-bold text-slate-600">Urutan prioritas di sini (dicoba dari atas)</div><div class="mt-1 grid gap-1">${sini.prio.map((id, i) => `<div class="flex items-center gap-1 rounded bg-slate-50 px-2 py-1"><b class="w-5">${i + 1}</b><span class="font-mono">${esc(kode(id))}</span><button class="tombol ml-auto !px-2 !py-0 !text-[11px]" data-aksi="mxGeser" data-u="${esc(id)}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="mxGeser" data-u="${esc(id)}" data-d="1" ${i === sini.prio.length - 1 ? 'disabled' : ''}>↓</button><button class="tombol !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="mxGeser" data-u="${esc(id)}" data-d="0">Buang</button></div>`).join('')}</div>
      <label class="mt-2 flex items-start gap-2"><input type="checkbox" data-aksi="mxHanya" ${sini.hanya ? 'checked' : ''}><span><b>Hanya ruang prioritas ini</b><br><span class="text-xs text-slate-500">Semua ruang lain tidak boleh dipakai mapel ini.</span></span></label>`
    : `<div class="mt-3 text-xs text-slate-500">${ef.prio.length ? `Mengikuti induk: prioritas ${esc(ef.prio.map(kode).join(', '))}.` : 'Belum ada ruang prioritas.'}${ef.prio.length && !sini.lepas && !l.master ? ' <button class="underline" data-aksi="mxLepas">Lepas prioritas induk di sini</button>' : ''}${sini.lepas ? ' Dilepas di sini: <button class="underline" data-aksi="mxKosongM">batalkan</button>' : ''}</div>`;
  return modal(`<div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(mapel.kode)}</b><span class="text-slate-500">${esc(mapel.nama)} · ${esc(namaLingkup())}</span><button class="tombol ml-auto" data-aksi="mxTutup">Tutup</button></div>
    ${sel}${urutan}
    <div class="mt-3"><button class="tombol" data-aksi="mxKosongM" ${sini.ada ? '' : 'disabled'}>${l.master ? 'Hapus semua pengaturan mapel ini' : 'Mapel ini ikut induk (hapus pengaturan di sini)'}</button></div>
    ${bukaLain(k, l, (a) => aturanMapel(a) && !!a.subjek.mapelIds?.includes(mid) && !cocokLingkup(a, mid, lingkup()))}`);
}

export function renderMapelMatriks(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const grup = kelompokRuang(p);
  const kolom = grup.flatMap((x) => x.ruang);
  const tingkat = [...new Set(p.master.rombel.map((r) => r.tingkat))];
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const baris = mapelTampil(k, l);
  const isi = baris.map((m) => {
    const ef = efektifMapel(p, l, m.id);
    const sini = keadaanMapel(l.wadah.akses, m.id, lingkup());
    const n = lainMapel(p, l, m.id).length;
    const sel = kolom.map((r) => {
      const i = ef.prio.indexOf(r.id);
      const tdk = ef.tidak.includes(r.id);
      const hanyaTutup = !tdk && i < 0 && ef.hanya && ef.prio.length > 0;
      const warna = i >= 0 ? 'bg-emerald-200 text-emerald-900' : tdk ? 'bg-red-100 text-red-500' : hanyaTutup ? 'bg-red-50 text-red-300' : 'bg-slate-100 text-transparent';
      const huruf = i >= 0 ? String(i + 1) : tdk || hanyaTutup ? '×' : '·';
      const ditandai = sini.prio.includes(r.id) || sini.tidak.includes(r.id);
      const pilih = mx.pilihM?.m === m.id && mx.pilihM?.u === r.id;
      return `<td data-msel="m|${esc(m.id)}|${esc(r.id)}" data-aksi="mxSel" class="${SEL} ${warna} ${ditandai ? 'peta-ubah' : ''} ${pilih ? 'ring-2 ring-navy-600' : ''}">${huruf}</td>`;
    }).join('');
    const lencana = [ef.hanya && ef.prio.length ? '<span class="rounded bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-800" title="Hanya di ruang prioritas">hanya</span>' : '', ef.lepas ? '<span class="rounded bg-slate-200 px-1 text-[10px] font-semibold text-slate-700" title="Prioritas dari induk dilepas">lepas</span>' : '', n ? `<span class="rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800" title="${n} aturan lain (khusus kelas, guru, angkatan/jurusan lain)">+${n}</span>` : ''].filter(Boolean).join(' ');
    return `<tr><th class="sticky left-0 z-10 w-[10.5rem] min-w-[10.5rem] bg-white pr-1 text-left"><div class="flex items-center gap-1"><button data-aksi="mxBarisM" data-m="${esc(m.id)}" class="min-w-0 flex-1 truncate text-left text-xs font-bold hover:text-navy-700" title="${esc(m.nama)}: klik untuk membuka pengaturan baris ini">${esc(m.kode)} <span class="font-normal text-slate-500">${esc(m.nama)}</span></button>${lencana}</div></th>${sel}</tr>`;
  }).join('');
  return `<div class="kartu min-w-0 p-4"><div class="text-base font-bold">Mapel terikat ruang</div>
    <div class="mt-0.5 text-xs text-slate-500">Satu baris per mapel: angka = ruang prioritas (dicoba berurutan), × = tidak boleh. Berlaku untuk ${esc(namaLingkup())}, siapa pun gurunya.</div>
    ${l.master ? '' : `<label class="mt-2 flex items-start gap-2 text-sm"><input type="checkbox" data-aksi="ruangAbaikanPrio" ${(l.g ?? l.sem)?.abaikanPrioritas ? 'checked' : ''}><span><b>Abaikan semua ruang prioritas mapel selama ${l.g ? 'kegiatan' : 'semester'} ini</b><br><span class="text-xs text-slate-500">Ruang lalu ditentukan peta kelas × ruang dan jenis ruang mapel. Larangan tetap berlaku.</span></span></label>`}
    <div class="mt-3 flex flex-wrap items-center gap-2 text-xs"><label class="flex min-w-0 flex-wrap items-center gap-1 font-bold">Berlaku untuk
      <select class="isian !w-auto max-w-full" data-aksi="mxTingkat"><option value="">Semua angkatan</option>${tingkat.map((t) => `<option value="${esc(t)}" ${mx.tingkat === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select class="isian !w-auto max-w-full" data-aksi="mxJurusan"><option value="">Semua jurusan</option>${jurusan.map((j) => `<option value="${esc(j)}" ${mx.jurusan === j ? 'selected' : ''}>${esc(j)}</option>`).join('')}</select></label>
      <span class="text-slate-500">Aturan untuk lingkup lain tetap utuh; ditandai +N pada baris.</span></div>
    <div class="mt-3 flex flex-wrap items-center gap-2"><span class="text-xs font-bold text-slate-700">Kuas:</span>${kuasHtml(KUAS_M, mx.kuasM, 'mxKuasM')}</div>
    <div class="mt-1 text-xs text-slate-500">${mx.kuasM === 'lihat' ? 'Klik sel atau nama mapel untuk membuka detail (urutan, "hanya ruang ini", lepas dari induk). Pilih kuas untuk mengecat: klik atau seret.' : mx.kuasM === 'prioritas' ? 'Kuas Prioritas: klik atau seret; urutan klik = urutan prioritas. Mengubah urutan: buka detail baris.' : `Kuas <b>${esc(KUAS_M.find((x) => x.v === mx.kuasM)?.label ?? '')}</b>: klik atau seret; nama mapel = satu baris, kode ruang = satu kolom.`}</div>
    <div class="mt-2 flex flex-wrap items-center gap-3 text-xs"><span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-slate-100"></i>tidak diatur</span><span class="flex items-center gap-1"><i class="peta-ubah inline-block h-3.5 w-3.5 rounded bg-white"></i>diatur ${l.master ? 'di Master' : 'di sini'}</span><span class="text-slate-500">${baris.length} mapel</span></div>
    <div class="mt-3 overflow-auto" data-gulir="matriks-mapel"><table class="border-separate" style="border-spacing:2px">${kepalaTabel(grup, kolom, 'Mapel', 'mxKolomM')}${isi}</table></div>
    <div class="mt-3 text-xs text-slate-500">Aturan yang lebih rinci (khusus satu kelas atau guru tertentu, biasanya dari tab Beban) tampil sebagai lencana +N dan di jendela detail; daftar lengkapnya ada di <button class="underline" data-aksi="petaSub" data-v="lanjutan">Lanjutan</button>.</div>${detailMapel(k, l)}</div>`;
}

// ------------------------------------------------------------------ aksi

function terapkanGuru(k: Konteks, ubahan: UbahanGuru[]): void {
  if (!ubahan.length) return;
  ubahWadah(k, masterDari(k), (w) => {
    const d = ubahSelGuru(w.akses, ubahan);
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
  const status = mx.kuasG === 'hapus' ? null : mx.kuasG;
  terapkanGuru(k, sel.map(([guruId, ruangId]) => ({ guruId, ruangId, status })));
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
      } else {
        if (mx.kuasM !== 'lihat') return true;
        mx.pilihM = { m: id, u };
      }
      k.gambar();
      return true;
    }
    case 'mxSetG': {
      if (!mx.pilihG) return true;
      const { g, u } = mx.pilihG;
      mx.pilihG = null;
      terapkanGuru(k, [{ guruId: g, ruangId: u, status: d.v === 'hapus' ? null : (d.v as 'boleh' | 'tidak') }]);
      return true;
    }
    case 'mxBarisG':
    case 'mxKolomG': {
      if (mx.kuasG === 'lihat') {
        k.lapor('Pilih kuas dulu (Boleh, Tidak, atau Ikut induk), lalu klik lagi.');
        return true;
      }
      const guru = guruTampil(k, l).map((x) => x.id);
      catGuru(k, d.aksi === 'mxBarisG' ? semuaRuang(k).map((u) => [d.g ?? '', u]) : guru.map((g) => [g, d.u ?? '']));
      return true;
    }
    case 'mxBarisM':
      if (mx.kuasM === 'lihat') {
        mx.pilihM = { m: d.m ?? '', u: '' };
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
    case 'mxSetM': {
      if (!mx.pilihM?.u) return true;
      const { m, u } = mx.pilihM;
      terapkanMapel(k, (x) => ubahSelMapel(x, lingkup(), [{ mapelId: m, ruangId: u, aksi: d.v as AksiMapel }]));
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
    case 'mxTingkat':
      mx.tingkat = el.value;
      mx.pilihM = null;
      k.gambar();
      return true;
    case 'mxJurusan':
      mx.jurusan = el.value;
      mx.pilihM = null;
      k.gambar();
      return true;
  }
  return false;
}

/** Esc: menutup jendela detail bila terbuka. */
export function tutupMatriks(): boolean {
  if (!mx.pilihG && !mx.pilihM) return false;
  mx.pilihG = null;
  mx.pilihM = null;
  return true;
}

/** Pengecatan dengan menyeret pada kedua matriks. */
export function pasangMatriks(akar: HTMLElement, k: Konteks): void {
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
