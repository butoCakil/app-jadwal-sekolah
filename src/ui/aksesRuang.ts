// Kartu "Akses ruang" (tab Ruang): kelas mana boleh memakai ruang mana pada periode ini. Disusun sebagai kalimat yang bisa
// dibaca siapa saja ("Kelas XII jurusan TE → Utama di D1"), bukan tabel istilah teknis. Aturan berlapis Master → induk → kegiatan.

import type { AturanAkses, Kegiatan, Proyek, Semester, StatusAkses } from '../model/tipe';
import { adaPengaturanLama, migrasiKeAkses, type LaporanMigrasi } from '../model/migrasiAkses';
import { KETERANGAN_STATUS, NAMA_STATUS, aturanGuru, aturanMapel, cariAkses, idAkses, konflikAkses, ringkasSubjek, selesaikanAkses, selesaikanAksesGuru, subjekCocok, usulAkses, usulRuangTetap, utamaKembar } from '../model/akses';
import { daftarSemester, kegiatanFokus, pastikanSemester, semesterFokus, semesterKegiatan } from '../model/simpul';
import { tombolPemilih, ringkasKode } from './pemilih';
import { ruangKelasEfektif } from '../model/ruangKelas';
import type { Konteks } from './konteks';
import { esc } from './util';

const STATUS: StatusAkses[] = ['utama', 'boleh', 'cadangan', 'tidak'];
const WARNA: Record<StatusAkses, string> = {
  utama: 'bg-sky-100 text-sky-800 border-sky-300',
  boleh: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  cadangan: 'bg-amber-100 text-amber-800 border-amber-300',
  tidak: 'bg-red-100 text-red-700 border-red-300',
};
const AKTIF: Record<StatusAkses, string> = {
  utama: 'border-sky-600 bg-sky-50 ring-2 ring-sky-200',
  boleh: 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200',
  cadangan: 'border-amber-500 bg-amber-50 ring-2 ring-amber-200',
  tidak: 'border-red-500 bg-red-50 ring-2 ring-red-200',
};

/** Aturan yang sedang dibuka untuk diubah, dan kelas yang sedang diperiksa (keadaan tampilan, tidak disimpan). */
let sedangUbah: string | null = null;
let kelasPeriksa = '';
let ruangPeriksa = '';
/** Hasil pratinjau pemindahan pengaturan lama (belum diterapkan). */
let pratinjauMigrasi: LaporanMigrasi | null = null;

const kodeRuang = (p: Proyek, ids: string[]) => ids.map((id) => p.master.ruang.find((r) => r.id === id)?.kode ?? '?');

function lencanaStatus(s: StatusAkses): string {
  return `<span class="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${WARNA[s]}">${NAMA_STATUS[s]}</span>`;
}

function kalimat(p: Proyek, a: AturanAkses): string {
  const kodeR = ringkasKode(kodeRuang(p, a.ruangIds), 'ruang', 6);
  const ruang = kodeR ? `<span class="font-mono text-xs">${esc(kodeR)}</span>` : '<i class="text-slate-400">belum ada ruang</i>';
  const lain = a.lainnya === 'tidak' ? ' · <b>ruang lain tidak boleh</b>' : a.lainnya === 'cadangan' ? ' · ruang lain hanya cadangan' : '';
  const status = aturanMapel(a) && a.status !== 'tidak' ? '<span class="inline-flex items-center rounded-md border border-sky-400 bg-sky-50 px-1.5 py-0.5 text-[11px] font-bold text-sky-800">Prioritas</span>' : lencanaStatus(a.status);
  return `<b>${esc(ringkasSubjek(p, a.subjek))}</b> <span class="text-slate-400">→</span> ${status} ${ruang}${lain}${a.catatan ? ` <span class="text-xs text-slate-400">(${esc(a.catatan)})</span>` : ''}`;
}

function chipPilih(aksi: string, id: string, f: string, nilai: string, aktif: boolean, nonaktif: boolean): string {
  return `<button class="rounded-md border px-2 py-0.5 text-xs font-semibold ${aktif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-600'} ${nonaktif ? 'opacity-40' : ''}" data-aksi="${aksi}" data-id="${esc(id)}" data-f="${f}" data-v="${esc(nilai)}" ${nonaktif ? 'disabled' : ''} aria-pressed="${aktif}">${esc(nilai)}</button>`;
}

function editor(p: Proyek, a: AturanAkses): string {
  const tingkat = [...new Set(p.master.rombel.map((r) => r.tingkat))];
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const khusus = !!a.subjek.rombelIds?.length;
  const nKelas = p.master.rombel.filter((r) => subjekCocok(a.subjek, r)).length;
  const kelas = a.subjek.rombelIds ?? [];
  const tanpaRuang = a.ruangIds.length === 0 && !a.lainnya;
  const guru = a.subjek.guruIds ?? [];
  const sGuru = guru.length > 0;
  const mapel = a.subjek.mapelIds ?? [];
  const sMapel = mapel.length > 0;
  const statusDipakai = sMapel ? STATUS.filter((s) => s === 'boleh' || s === 'tidak') : sGuru ? STATUS.filter((s) => s === 'boleh' || s === 'tidak') : STATUS;
  const ajar = new Set(p.beban.filter((b) => guru.includes(b.guruId) || b.timGuruIds.some((x) => guru.includes(x))).map((b) => b.rombelId));
  const nKelasGuru = p.master.rombel.filter((r) => subjekCocok(a.subjek, r) && ajar.has(r.id)).length;
  return `<div class="mt-2 grid gap-3 rounded-xl border border-slate-300 bg-white p-3">
    <div><div class="text-xs font-bold text-slate-700">1. Siapa yang diatur?</div>
      <div class="mt-1 flex flex-wrap items-center gap-1.5"><span class="text-xs text-slate-500">Angkatan</span>${tingkat.map((t) => chipPilih('aksesSubjek', a.id, 'tingkat', t, !!a.subjek.tingkat?.includes(t), khusus)).join('')}
        <span class="ml-2 text-xs text-slate-500">Jurusan</span>${jurusan.map((j) => chipPilih('aksesSubjek', a.id, 'jurusan', j, !!a.subjek.jurusan?.includes(j), khusus)).join('')}</div>
      <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">atau kelas tertentu: ${tombolPemilih('aksesKelas', a.id, ringkasKode(kelas.map((id) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?'), 'kelas', 3), 'Pilih kelas…')}
        ${khusus ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="aksesLepasKelas" data-id="${esc(a.id)}">Pakai angkatan/jurusan lagi</button>` : '<span>Tidak ada chip dipilih = semua.</span>'}</div>
      ${khusus ? `<div class="mt-1 flex flex-wrap gap-1">${kelas.map((id) => `<span class="rounded-md border border-slate-900 bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">${esc(p.master.rombel.find((r) => r.id === id)?.kode ?? '?')}</span>`).join('')}</div>` : ''}
      <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">hanya untuk mapel: ${tombolPemilih('aksesMapel', a.id, ringkasKode(mapel.map((id) => p.master.mapel.find((x) => x.id === id)?.kode ?? '?'), 'mapel', 4), 'Semua mapel…')}
        ${sMapel ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="aksesLepasMapel" data-id="${esc(a.id)}">Semua mapel lagi</button>` : '<span>Isi untuk membuat ruang prioritas mapel.</span>'}</div>
      <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">hanya untuk guru: ${tombolPemilih('aksesGuru', a.id, ringkasKode(guru.map((id) => p.master.guru.find((x) => x.id === id)?.kode ?? '?'), 'guru', 4), 'Semua guru…')}
        ${sGuru ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="aksesLepasGuru" data-id="${esc(a.id)}">Semua guru lagi</button>` : '<span>Kosong = aturan untuk kelas, siapa pun gurunya.</span>'}</div>
      <div class="mt-1 text-xs ${(sGuru ? nKelasGuru : nKelas) ? 'text-slate-600' : 'font-semibold text-red-600'}">${sGuru ? `Berlaku untuk beban guru itu di <b>${nKelasGuru}</b> kelas yang diajarnya (dari ${nKelas} kelas yang dipilih).` : `Berlaku untuk <b>${nKelas}</b> kelas.`}</div></div>
    <div><div class="text-xs font-bold text-slate-700">2. Ruang yang mana?</div>
      <div class="mt-1 flex flex-wrap items-center gap-2">${tombolPemilih('aksesRuang', a.id, ringkasKode(kodeRuang(p, a.ruangIds), 'ruang', 6), 'Pilih ruang…')}</div></div>
    <div><div class="text-xs font-bold text-slate-700">3. Statusnya?</div>
      <div class="mt-1 grid gap-1.5 sm:grid-cols-2">${statusDipakai.map((s) => `<button class="rounded-lg border p-2 text-left ${a.status === s ? AKTIF[s] : 'border-slate-200 bg-white hover:bg-slate-50'}" data-aksi="aksesStatus" data-id="${esc(a.id)}" data-v="${s}" aria-pressed="${a.status === s}">${lencanaStatus(s)}<div class="mt-0.5 text-xs text-slate-600">${sMapel ? (s === 'boleh' ? 'Ruang prioritas: dicoba berurutan untuk mapel ini' : 'Mapel ini tidak boleh memakai ruang itu') : sGuru && s === 'boleh' ? 'Guru ini boleh memakai ruang itu; ruang itu juga otomatis tersedia bagi kelasnya' : sGuru ? 'Beban guru ini tidak boleh memakai ruang itu' : KETERANGAN_STATUS[s]}</div></button>`).join('')}</div>
      ${sMapel && a.status !== 'tidak' ? '<div class="mt-1 text-xs text-slate-500">Ruang prioritas: ruang dicoba menurut urutan yang Anda klik. Di Susun Otomatis, "Ruang prioritas boleh diganti" memperbolehkan ruang lain saat daftar penuh. Tanpa ruang = mapel itu tanpa ruang prioritas.</div>' : ''}
      ${sGuru && !sMapel ? '<div class="mt-1 text-xs text-slate-500">Untuk "hanya di ruang ini", pilih Boleh lalu isi langkah 4 dengan "Tidak boleh dipakai".</div>' : ''}
      ${a.status === 'utama' ? `<div class="mt-1 rounded-md px-2 py-1 text-xs ${nKelas > 1 ? 'bg-amber-50 font-semibold text-amber-800' : 'text-slate-500'}">${nKelas > 1 ? `Perhatian: ${nKelas} kelas akan memakai satu ruang Utama yang sama dan saling berebut. Ruang Utama paling tepat untuk satu kelas (pilih "kelas tertentu"); untuk satu angkatan gunakan status Boleh.` : 'Satu kelas hanya punya satu ruang Utama; pilih satu ruang saja.'}</div>` : ''}</div>
    ${sMapel && a.status === 'tidak' ? '' : sMapel ? `<div><div class="text-xs font-bold text-slate-700">4. Ruang lainnya (yang tidak Anda pilih)</div>
      <select class="isian mt-1 max-w-sm" data-aksi="aksesLain" data-id="${esc(a.id)}"><option value="" ${!a.lainnya ? 'selected' : ''}>Tidak diatur (ruang lain boleh bila prioritas penuh)</option><option value="tidak" ${a.lainnya === 'tidak' ? 'selected' : ''}>Tidak boleh dipakai mapel ini ("hanya ruang ini")</option></select></div>` : `<div><div class="text-xs font-bold text-slate-700">4. Ruang lainnya (yang tidak Anda pilih)</div>
      <select class="isian mt-1 max-w-sm" data-aksi="aksesLain" data-id="${esc(a.id)}"><option value="" ${!a.lainnya ? 'selected' : ''}>Tidak diatur (ikut aturan yang sudah ada)</option><option value="tidak" ${a.lainnya === 'tidak' ? 'selected' : ''}>Tidak boleh dipakai ("hanya ruang ini")</option>${sGuru ? '' : `<option value="cadangan" ${a.lainnya === 'cadangan' ? 'selected' : ''}>Hanya cadangan</option>`}</select></div>`}
    ${a.lainnya === 'tidak' && a.ruangIds.length === 0 && a.status === 'boleh' ? '<div class="text-xs font-semibold text-red-600">Awas: tanpa ruang yang dipilih, "ruang lain tidak boleh" berarti SEMUA ruang dilarang. Pilih ruangnya dulu.</div>' : ''}
    ${sMapel && a.status === 'tidak' && !a.ruangIds.length ? '<div class="text-xs font-semibold text-red-600">Pilih ruang yang tidak boleh dipakai mapel ini.</div>' : ''}
    ${tanpaRuang && !sMapel ? '<div class="text-xs font-semibold text-red-600">Pilih setidaknya satu ruang, atau isi "ruang lainnya", agar aturan ini berlaku.</div>' : ''}
    <div class="flex justify-end gap-2"><button class="tombol" data-aksi="aksesHapus" data-id="${esc(a.id)}">Hapus aturan</button><button class="tombol-utama" data-aksi="aksesSelesai">Selesai</button></div></div>`;
}

export function barisAturan(p: Proyek, a: AturanAkses, boleh: boolean, asal?: string): string {
  const buka = sedangUbah === a.id;
  return `<div class="rounded-lg border ${buka ? 'border-slate-400' : 'border-slate-200'} bg-slate-50 px-2.5 py-2 text-sm">
    <div class="flex flex-wrap items-center gap-2"><div class="min-w-0 flex-1">${kalimat(p, a)}</div>
      ${boleh ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="aksesUbah" data-id="${esc(a.id)}">${buka ? 'Tutup' : 'Ubah'}</button>` : `<span class="text-[11px] text-slate-400">${esc(asal ?? '')}</span>`}</div>
    ${boleh && buka ? editor(p, a) : ''}</div>`;
}

/** Hasil akhir untuk satu kelas: ruang per status beserta ruang yang tidak diatur. */
function periksaKelas(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const p = k.p;
  const aktif = p.master.rombel.filter((r) => !tidakAktif(k).has(r.id));
  const kelas = aktif.find((r) => r.id === kelasPeriksa) ?? aktif[0];
  if (!kelas) return '';
  const { sel, asal } = selesaikanAkses(p, sem, g);
  const m = sel.get(kelas.id) ?? new Map<string, StatusAkses>();
  const per = (s: StatusAkses) => [...m].filter(([, v]) => v === s).map(([u]) => u);
  const baris = STATUS.map((s) => {
    const ids = per(s);
    return ids.length ? `<div class="flex flex-wrap items-baseline gap-2">${lencanaStatus(s)}<span class="font-mono text-xs">${esc(kodeRuang(p, ids).join(', '))}</span></div>` : '';
  }).join('');
  const sumber = new Set([...(asal.get(kelas.id)?.values() ?? [])].map((id) => cariAkses(p, id)?.lapis).filter(Boolean));
  const barisGuru = [...selesaikanAksesGuru(p, sem, g)].filter(([key]) => key.endsWith(`|${kelas.id}`)).map(([key, mm]) => {
    const gk = p.master.guru.find((x) => x.id === key.split('|')[0])?.kode ?? '?';
    const sebut = (st: StatusAkses) => [...mm].filter(([, v]) => v === st).map(([u]) => u);
    const boleh = sebut('boleh');
    const tidak = sebut('tidak');
    const teks = [boleh.length ? `boleh ${kodeRuang(p, boleh).join(', ')}` : '', tidak.length ? (tidak.length > 8 ? `tidak boleh di ${tidak.length} ruang lain` : `tidak boleh ${kodeRuang(p, tidak).join(', ')}`) : ''].filter(Boolean).join('; ');
    return `<div class="flex flex-wrap items-baseline gap-2"><span class="inline-flex rounded-md border border-violet-300 bg-violet-100 px-1.5 py-0.5 text-[11px] font-bold text-violet-800">Guru ${esc(gk)}</span><span class="text-xs">${esc(teks)}</span></div>`;
  }).join('');
  return `<div class="mt-3 rounded-xl border border-slate-200 p-3"><div class="flex flex-wrap items-center gap-2"><span class="text-sm font-bold">Periksa satu kelas</span>
      <select class="isian !w-auto" data-aksi="aksesPeriksa">${aktif.map((r) => `<option value="${esc(r.id)}" ${r.id === kelas.id ? 'selected' : ''}>${esc(r.kode)}</option>`).join('')}</select></div>
    <div class="mt-2 grid gap-1">${baris}${barisGuru}${baris || barisGuru ? '' : '<div class="text-xs text-slate-500">Belum ada aturan akses untuk kelas ini. Ruang ditentukan jenis ruang mapel dan aturan yang sudah ada (lihat "Aturan ruang yang berlaku" di bawah).</div>'}</div>
    ${baris || barisGuru ? `<div class="mt-2 text-xs text-slate-500">Ruang yang tidak tampil di atas tidak diatur di sini: ikut jenis ruang mapel dan aturan ruang yang sudah ada.${sumber.size > 1 ? ' Aturan berasal dari beberapa lapisan.' : ''}</div>` : ''}</div>`;
}

/** Kebalikan dari "periksa satu kelas": untuk satu ruang, kelas mana yang Utama, Boleh, Cadangan, atau Tidak boleh memakainya. */
function periksaRuang(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const p = k.p;
  const ruang = p.master.ruang.find((r) => r.id === ruangPeriksa) ?? p.master.ruang[0];
  if (!ruang) return '';
  const aktif = p.master.rombel.filter((r) => !tidakAktif(k).has(r.id));
  const { sel } = selesaikanAkses(p, sem, g);
  const per = (s: StatusAkses) => aktif.filter((r) => sel.get(r.id)?.get(ruang.id) === s).map((r) => r.kode);
  const tanpa = aktif.filter((r) => !sel.get(r.id)?.has(ruang.id)).length;
  const kodeKelas = (id: string) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
  const perGuru = new Map<string, { st: StatusAkses; kelas: string[] }>();
  for (const [key, mm] of selesaikanAksesGuru(p, sem, g)) {
    const st = mm.get(ruang.id);
    if (!st) continue;
    const [gid, rid] = key.split('|') as [string, string];
    if (tidakAktif(k).has(rid)) continue;
    const kk = `${gid}|${st}`;
    const e = perGuru.get(kk) ?? { st, kelas: [] };
    e.kelas.push(kodeKelas(rid));
    perGuru.set(kk, e);
  }
  const barisGuru = [...perGuru].map(([kk, e]) => `<div class="flex flex-wrap items-baseline gap-2"><span class="inline-flex rounded-md border border-violet-300 bg-violet-100 px-1.5 py-0.5 text-[11px] font-bold text-violet-800">Guru ${esc(p.master.guru.find((x) => x.id === kk.split('|')[0])?.kode ?? '?')}</span><span class="text-xs">${e.st === 'tidak' ? 'tidak boleh' : 'boleh'} di ${esc(e.kelas.join(', '))}</span></div>`).join('');
  const baris = STATUS.map((s) => {
    const kode = per(s);
    return kode.length ? `<div class="flex flex-wrap items-baseline gap-2">${lencanaStatus(s)}<span class="font-mono text-xs">${esc(kode.join(', '))}</span></div>` : '';
  }).join('');
  return `<div class="mt-3 rounded-xl border border-slate-200 p-3"><div class="flex flex-wrap items-center gap-2"><span class="text-sm font-bold">Periksa satu ruang</span>
      <select class="isian !w-auto" data-aksi="aksesPeriksaRuang">${p.master.ruang.map((r) => `<option value="${esc(r.id)}" ${r.id === ruang.id ? 'selected' : ''}>${esc(r.kode)} · ${esc(r.nama)}</option>`).join('')}</select></div>
    <div class="mt-2 grid gap-1">${baris}${barisGuru}${baris || barisGuru ? '' : '<div class="text-xs text-slate-500">Belum ada aturan akses yang menyebut ruang ini.</div>'}</div>
    <div class="mt-2 text-xs text-slate-500">${tanpa} kelas aktif lain tidak diatur untuk ruang ini: mengikuti jenis ruang mapel dan aturan ruang yang sudah ada.</div></div>`;
}

/** Pertentangan antara aturan guru dan aturan kelas, ditulis sebagai kalimat yang bisa ditindaklanjuti. */
/** Kelas yang berbagi satu ruang Utama saling berebut; tawarkan pembagian tanpa kembar. */
function kartuKembar(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const p = k.p;
  const aktif = p.master.rombel.filter((r) => !tidakAktif(k).has(r.id)).map((r) => r.id);
  const kembar = utamaKembar(p, sem, g, aktif);
  if (!kembar.size) return '';
  const kelasK = (id: string) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
  const ruangK = (id: string) => p.master.ruang.find((r) => r.id === id)?.kode ?? '?';
  const baris = [...kembar].slice(0, 6).map(([u, kelas]) => `<li>Ruang <b>${esc(ruangK(u))}</b> jadi Utama untuk ${esc(kelas.map(kelasK).join(', '))}</li>`).join('');
  return `<div class="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"><div class="font-bold">Ruang Utama kembar: kelas-kelas ini saling berebut ruang</div><ul class="mt-1 list-disc pl-4">${baris}</ul><div class="mt-1">Selama ruang Utama kembar, kelas tidak bisa menetap di satu ruang; penyusun hanya menempatkan sebagian JP.${kembar.size > 6 ? ` (${kembar.size - 6} ruang kembar lain tidak ditampilkan)` : ''}</div><button class="tombol-utama mt-2" data-aksi="aksesBagi" title="Kelas yang Utama-nya sudah unik tidak diubah; sisanya dibagi dari ruang yang boleh bagi masing-masing kelas (ruang teori lebih dulu)">Bagi ruang tetap tanpa kembar</button></div>`;
}

export function kartuKonflik(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const p = k.p;
  const daftar = konflikAkses(p, sem, g).filter((x) => !tidakAktif(k).has(x.rombelId));
  if (!daftar.length) return '';
  const guruK = (id: string) => p.master.guru.find((x) => x.id === id)?.kode ?? '?';
  const kelasK = (id: string) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
  const ruangK = (id: string) => p.master.ruang.find((r) => r.id === id)?.kode ?? '?';
  const kel = new Map<string, string[]>();
  for (const x of daftar) kel.set(`${x.guruId}|${x.ruangId}`, [...(kel.get(`${x.guruId}|${x.ruangId}`) ?? []), kelasK(x.rombelId)]);
  const baris = [...kel].slice(0, 6).map(([kk, kelas]) => {
    const [gid, uid] = kk.split('|') as [string, string];
    return `<li>Guru <b>${esc(guruK(gid))}</b> diizinkan di <b>${esc(ruangK(uid))}</b>, tetapi ruang itu <b>tidak boleh</b> bagi ${esc(kelas.join(', '))}. Beban guru itu di kelas tersebut tidak akan bisa ditempatkan.</li>`;
  }).join('');
  return `<div class="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800"><div class="font-bold">Perlu diperiksa: aturan guru bertentangan dengan aturan kelas</div><ul class="mt-1 list-disc pl-4">${baris}</ul><div class="mt-1">Ubah salah satu aturannya: hapus larangan ruang di aturan kelas, atau ubah aturan guru.${kel.size > 6 ? ` (${kel.size - 6} pertentangan lain tidak ditampilkan)` : ''}</div></div>`;
}

/** Sedang menampilkan aturan tingkat Master (Master Data > Akses ruang), bukan satu periode. */
let modeMaster = false;
export const aksesModeMaster = (): boolean => modeMaster;
/** Dipanggil tampilan peta: menentukan lapisan yang diubah tombol-tombol Akses ruang (Master atau periode). */
export const aturModeAkses = (master: boolean): void => void (modeMaster = master);
const tidakAktif = (k: Konteks): ReadonlySet<string> => (modeMaster ? new Set<string>() : k.turunan.rombelTidakAktif);

/** Sakelar periode: apakah ruang Utama kelas mengalahkan ruang prioritas mapel dan aturan guru (hanya tampil bila ada kelas ber-Utama). */
export function sakelarUtama(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const { peta, mutlak } = ruangKelasEfektif(sem, g, k.p);
  const n = Object.keys(peta).filter((r) => !tidakAktif(k).has(r)).length;
  if (!n) return '';
  return `<div class="mt-3 rounded-lg bg-slate-50 p-2 text-xs"><label class="flex items-start gap-2"><input type="checkbox" data-aksi="ruangKelasMutlak" ${mutlak ? 'checked' : ''}><span><b>Ruang Utama mengalahkan ruang prioritas mapel dan aturan guru</b> (${n} kelas aktif punya ruang Utama).<br><span class="text-slate-500">${mutlak ? 'Aktif: semua mapel kelas itu diusahakan di ruang Utamanya, kecuali mapel lapangan.' : 'Mati: mapel yang punya ruang prioritas tetap di ruang prioritasnya; ruang Utama hanya untuk mapel lain.'} Berlaku untuk periode ini${g ? ' saja' : ' dan kegiatan yang tidak mengaturnya sendiri'}.</span></span></label></div>`;
}

/** Kartu "Pindahkan pengaturan lama": hanya di Master Data, hanya bila masih ada pengaturan lama. */
function kartuPindah(k: Konteks): string {
  if (!adaPengaturanLama(k.p)) return '<div class="mt-3 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">Semua pengaturan ruang sudah berada di Akses ruang. Tidak ada pengaturan lama yang tersisa.</div>';
  const l = pratinjauMigrasi;
  const baris = l ? ([
    [l.daftarPutih, 'kelas dengan daftar putih ruang → aturan "tidak boleh" untuk ruang di luar daftar'],
    [l.aturanTerlarang, 'aturan ruang terlarang (jurusan atau kelas) → aturan "tidak boleh"'],
    [l.jurusanRuang, 'penyesuaian jurusan × ruang periode → aturan jurusan di periode itu'],
    [l.ruangTetap, 'ruang tetap kelas → ruang Utama'],
    [l.guruRuang, 'aturan "guru hanya di ruang tertentu" → aturan guru "tidak boleh" untuk ruang lain'],
    [l.mapelPutih, 'mapel dengan daftar putih ruang → aturan mapel "tidak boleh" untuk ruang di luar daftar'],
    [l.bebanLarang, 'beban dengan ruang terlarang sendiri → aturan mapel "tidak boleh"'],
    [l.prioritasBeban, `beban dengan ruang prioritas → ${l.aturanMapel} aturan mapel`],
    [l.pengecualian, 'beban yang ruang prioritasnya tetap menempel sebagai pengecualian (tidak bisa ditiru aturan)'],
  ] as [number, string][]).filter(([n]) => n > 0).map(([n, t]) => `<li><b>${n}</b> ${esc(t)}</li>`).join('') : '';
  return `<div class="mt-3 rounded-lg border border-sky-300 bg-sky-50 p-3 text-xs text-sky-900"><div class="font-bold">Masih ada pengaturan ruang lama</div>
    <div class="mt-1">Daftar putih kelas dan mapel, aturan ruang terlarang, aturan guru-ruang, jurusan × ruang, ruang tetap kelas, serta ruang prioritas dan terlarang per beban dapat dipindah ke Akses ruang agar tinggal satu konsep. Hasil efektifnya dijaga sama; satu-satunya perubahan: pilihan "Boleh" yang dulu ikut tertahan daftar putih kelas kini berlaku.</div>
    ${l ? `<ul class="mt-2 list-disc pl-5">${baris}</ul>${l.catatan.length ? `<details class="mt-1"><summary class="cursor-pointer">${l.catatan.length} catatan</summary><ul class="list-disc pl-5">${l.catatan.slice(0, 20).map((c) => `<li>${esc(c)}</li>`).join('')}</ul></details>` : ''}
      <div class="mt-2 flex flex-wrap gap-2"><button class="tombol-utama" data-aksi="aksesMigrasiJalan">Pindahkan sekarang</button><button class="tombol" data-aksi="aksesMigrasiBatal">Batal</button><span class="self-center text-slate-600">Bisa diurungkan dengan Ctrl+Z.</span></div>`
      : '<div class="mt-2"><button class="tombol" data-aksi="aksesMigrasiLihat">Lihat apa yang akan dipindah</button></div>'}</div>`;
}

export function kartuAkses(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined, master = false): string {
  modeMaster = master;
  const p = k.p;
  const sendiri = master ? (p.akses ?? []) : (g ?? sem)?.akses ?? [];
  const warisan: { a: AturanAkses; asal: string }[] = master ? [] : [
    ...(p.akses ?? []).map((a) => ({ a, asal: 'dari Master' })),
    ...(g ? (sem?.akses ?? []).map((a) => ({ a, asal: 'dari induk' })) : []),
  ];
  const intro = master
    ? 'Aturan dasar untuk SEMUA periode (semester dan kegiatan). Tiap semester atau kegiatan bisa mengubahnya di tab Ruang periode itu tanpa mengubah yang di sini. Tombol "Isi dari riwayat aSc" membaca ruang yang dipakai semua jadwal yang sudah ada.'
    : g
    ? 'Atur kelas mana boleh memakai ruang mana selama kegiatan ini. Aturan di sini menimpa induk; yang tidak Anda ubah mengikuti induk.'
    : 'Atur kelas mana boleh memakai ruang mana pada jadwal reguler. Kegiatan di bawah semester ini mengikuti aturan ini kecuali diubah sendiri.';
  const legenda = STATUS.map((s) => `<span class="flex items-center gap-1">${lencanaStatus(s)}<span class="text-[11px] text-slate-500">${KETERANGAN_STATUS[s]}</span></span>`).join('');
  return `<div class="kartu p-4"><div class="flex flex-wrap items-center gap-2"><div class="text-base font-bold">Akses ruang</div><span class="lencana bg-slate-100 text-slate-700">${sendiri.length} aturan di sini</span></div>
    <div class="mt-0.5 text-xs text-slate-500">${intro}</div>
    <div class="mt-2 grid gap-1 sm:grid-cols-2">${legenda}</div>
    <div class="mt-2 text-xs text-slate-500">Aturan yang lebih khusus (kelas tertentu) menimpa yang umum (angkatan atau jurusan); ${master ? 'aturan semester dan kegiatan menimpa Master.' : 'aturan periode ini menimpa induk dan Master.'}</div>
    <div class="mt-3 grid gap-1.5">${sendiri.map((a) => barisAturan(p, a, true)).join('') || '<div class="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">Belum ada aturan. Tekan "Tambah aturan", atau "Usulkan dari jadwal" untuk mengisi dari jadwal yang sedang tampil.</div>'}
      ${warisan.map((w) => barisAturan(p, w.a, false, w.asal)).join('')}</div>
    ${master ? kartuPindah(k) : sakelarUtama(k, sem, g)}${kartuKonflik(k, sem, g)}${kartuKembar(k, sem, g)}
    <div class="mt-3 flex flex-wrap gap-2"><button class="tombol-utama" data-aksi="aksesTambah">+ Tambah aturan</button>
      <button class="tombol" data-aksi="aksesTambahGuru" title="Aturan untuk guru tertentu, mis. Pak Adin hanya di B3 untuk kelas XI dan XII">+ Aturan untuk guru</button>
      <button class="tombol" data-aksi="aksesTambahMapel" title="Ruang prioritas untuk mapel tertentu di kelas tertentu, mis. PSRT kelas XI TE di D1">+ Aturan untuk mapel</button>
      <button class="tombol" data-aksi="aksesUsul" title="${master ? 'Mengisi Utama dan Boleh tiap kelas dari ruang yang dipakai SEMUA jadwal yang sudah ada (riwayat aSc)' : 'Mengisi Utama dan Boleh tiap kelas dari ruang yang dipakai pada jadwal yang tampil'}">${master ? 'Isi dari riwayat aSc' : 'Usulkan dari jadwal'}</button>
      ${sendiri.length ? '<button class="tombol" data-aksi="aksesKosong" >Hapus semua aturan di sini</button>' : ''}</div>
    ${periksaKelas(k, sem, g)}${periksaRuang(k, sem, g)}</div>`;
}

// ------------------------------------------------------------------ aksi

function periodeAktif(k: Konteks): { gId?: string; semId?: string } {
  const g = kegiatanFokus(k.p, k.ui.fokus);
  if (g) return { gId: g.id, semId: semesterKegiatan(k.p, g)?.id };
  return { semId: semesterFokus(k.p, k.ui.fokus)?.id ?? daftarSemester(k.p)[0]?.id };
}

function ubahLapis(k: Konteks, isi: (daftar: AturanAkses[], simpan: (d: AturanAkses[]) => void) => void): void {
  if (modeMaster) {
    k.ubah((x) => {
      isi(x.akses ?? [], (d) => {
        if (d.length) x.akses = d;
        else delete x.akses;
      });
    });
    return;
  }
  const { gId, semId } = periodeAktif(k);
  k.ubah((x) => {
    const g = gId ? x.kalender.find((y) => y.id === gId) : undefined;
    const sem = g ? daftarSemester(x).find((y) => y.id === semId) : pastikanSemester(x, semId);
    const t = g ?? sem;
    if (!t) return;
    isi(t.akses ?? [], (d) => {
      if (d.length) t.akses = d;
      else delete t.akses;
    });
  });
}

function ubahAturan(k: Konteks, id: string, isi: (a: AturanAkses) => void): void {
  k.ubah((x) => {
    const a = cariAkses(x, id)?.aturan;
    if (a) isi(a);
  });
}

export function klikAkses(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  switch (d.aksi) {
    case 'aksesTambah': {
      const baru: AturanAkses = { id: idAkses(), subjek: {}, ruangIds: [], status: 'boleh' };
      sedangUbah = baru.id;
      ubahLapis(k, (daftar, simpan) => simpan([...daftar, baru]));
      return true;
    }
    case 'aksesTambahGuru': {
      const baru: AturanAkses = { id: idAkses(), subjek: {}, ruangIds: [], status: 'boleh' };
      sedangUbah = baru.id;
      ubahLapis(k, (daftar, simpan) => simpan([...daftar, baru]));
      k.lapor('Aturan baru: pilih guru di langkah 1 ("hanya untuk guru"), lalu ruangnya.');
      return true;
    }
    case 'aksesUbah':
      sedangUbah = sedangUbah === d.id ? null : (d.id ?? null);
      k.gambar();
      return true;
    case 'aksesSelesai':
      sedangUbah = null;
      k.gambar();
      return true;
    case 'aksesHapus':
      ubahLapis(k, (daftar, simpan) => simpan(daftar.filter((a) => a.id !== d.id)));
      sedangUbah = null;
      return true;
    case 'aksesKosong':
      if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm('Hapus semua aturan akses ruang di periode ini?')) return true;
      ubahLapis(k, (_d, simpan) => simpan([]));
      sedangUbah = null;
      return true;
    case 'aksesSubjek': {
      const f = d.f as 'tingkat' | 'jurusan';
      ubahAturan(k, d.id ?? '', (a) => {
        const sekarang = new Set(a.subjek[f] ?? []);
        if (sekarang.has(d.v ?? '')) sekarang.delete(d.v ?? '');
        else sekarang.add(d.v ?? '');
        if (sekarang.size) a.subjek[f] = [...sekarang];
        else delete a.subjek[f];
      });
      return true;
    }
    case 'aksesMigrasiLihat':
      pratinjauMigrasi = migrasiKeAkses(structuredClone(k.p));
      k.gambar();
      return true;
    case 'aksesMigrasiBatal':
      pratinjauMigrasi = null;
      k.gambar();
      return true;
    case 'aksesMigrasiJalan': {
      let lap: LaporanMigrasi | undefined;
      k.ubah((x) => void (lap = migrasiKeAkses(x)));
      pratinjauMigrasi = null;
      if (lap) k.lapor(`Dipindah ke Akses ruang: ${lap.daftarPutih} daftar putih kelas, ${lap.aturanTerlarang} aturan terlarang, ${lap.jurusanRuang} penyesuaian jurusan, ${lap.ruangTetap} ruang tetap, ${lap.guruRuang} aturan guru-ruang, ${lap.mapelPutih} daftar putih mapel, ${lap.bebanLarang} ruang terlarang beban, ${lap.prioritasBeban} beban (ruang prioritas) menjadi ${lap.aturanMapel} aturan mapel.`);
      return true;
    }
    case 'aksesTambahMapel': {
      const baru: AturanAkses = { id: idAkses(), subjek: {}, ruangIds: [], status: 'boleh' };
      sedangUbah = baru.id;
      ubahLapis(k, (daftar, simpan) => simpan([...daftar, baru]));
      k.lapor('Aturan baru: pilih mapel di langkah 1 ("hanya untuk mapel") dan kelasnya, lalu ruang prioritasnya.');
      return true;
    }
    case 'aksesLepasMapel':
      ubahAturan(k, d.id ?? '', (a) => delete a.subjek.mapelIds);
      return true;
    case 'aksesLepasGuru':
      ubahAturan(k, d.id ?? '', (a) => delete a.subjek.guruIds);
      return true;
    case 'aksesLepasKelas':
      ubahAturan(k, d.id ?? '', (a) => delete a.subjek.rombelIds);
      return true;
    case 'aksesStatus':
      ubahAturan(k, d.id ?? '', (a) => {
        a.status = d.v as StatusAkses;
        if ((aturanGuru(a) || aturanMapel(a)) && (a.status === 'utama' || a.status === 'cadangan')) a.status = 'boleh';
        if (aturanMapel(a) && a.status === 'tidak') delete a.lainnya;
        if (a.status === 'utama' && a.ruangIds.length > 1) a.ruangIds = [a.ruangIds[0] as string];
      });
      return true;
    case 'aksesBagi': {
      const { semId, gId } = modeMaster ? ({} as { semId?: string; gId?: string }) : periodeAktif(k);
      const sem = semId ? daftarSemester(k.p).find((x) => x.id === semId) : undefined;
      const keg = gId ? k.p.kalender.find((x) => x.id === gId) : undefined;
      const aktif = k.p.master.rombel.filter((r) => !tidakAktif(k).has(r.id)).map((r) => r.id);
      const usul = usulRuangTetap(k.p, sem, keg, aktif);
      const kode = (id: string) => k.p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
      if (!usul.aturan.length) {
        k.lapor(usul.gagal.length ? `Tidak ada ruang tersisa untuk ${usul.gagal.map(kode).join(', ')}. Tambahkan ruang Boleh untuk kelas itu.` : 'Tidak ada ruang Utama yang kembar.');
        return true;
      }
      const baru = usul.aturan;
      ubahLapis(k, (daftar, simpan) => simpan([...daftar, ...baru]));
      k.lapor(`Ruang tetap dibagi untuk ${usul.diubah.length} kelas.${usul.gagal.length ? ` Belum kebagian ruang: ${usul.gagal.map(kode).join(', ')}.` : ''}`);
      return true;
    }
    case 'aksesUsul': {
      const aktif = k.p.master.rombel.filter((r) => !tidakAktif(k).has(r.id)).map((r) => r.id);
      const slotRiwayat = modeMaster ? k.p.versi.flatMap((v) => v.slots) : k.turunan.slots;
      const usul = usulAkses(k.p, slotRiwayat, aktif);
      if (!usul.length) {
        k.lapor('Belum ada jadwal dengan ruang terisi, jadi tidak ada yang bisa diusulkan.');
        return true;
      }
      ubahLapis(k, (daftar, simpan) => simpan([...daftar.filter((a) => a.catatan !== 'Usulan dari jadwal'), ...usul]));
      k.lapor(`Aturan diisi untuk ${aktif.filter((id) => usul.some((u) => u.subjek.rombelIds?.[0] === id)).length} kelas ${modeMaster ? 'dari ruang yang dipakai semua jadwal yang ada (riwayat aSc)' : 'dari ruang yang dipakai jadwal yang tampil'}. Periksa, ubah, atau hapus bila perlu.`);
      return true;
    }
  }
  return false;
}

export function ubahAksesInput(k: Konteks, el: HTMLInputElement): boolean {
  const d = el.dataset;
  switch (d.aksi) {
    case 'aksesLain':
      ubahAturan(k, d.id ?? '', (a) => {
        if (el.value === 'tidak' || el.value === 'cadangan') a.lainnya = el.value;
        else delete a.lainnya;
      });
      return true;
    case 'aksesPeriksa':
      kelasPeriksa = el.value;
      k.gambar();
      return true;
    case 'aksesPeriksaRuang':
      ruangPeriksa = el.value;
      k.gambar();
      return true;
  }
  return false;
}
