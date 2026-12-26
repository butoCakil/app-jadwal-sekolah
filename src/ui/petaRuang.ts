// Tampilan utama pengaturan ruang: peta kelas × ruang yang menunjukkan HASIL AKHIR (bukan daftar aturan), disunting dengan "kuas".
// Dipakai di Periode & Jadwal > Ruang (semester atau kegiatan) dan Master Data > Akses ruang. Aturan yang belum punya tempat di matriks ada di Pemeriksaan.

import { namaKelas } from './namaKelas';
import type { Proyek, StatusAkses } from '../model/tipe';
import { NAMA_STATUS, aturanGuru, aturanMapel, cariAkses, idAkses, kekhususan, ringkasSubjek, selesaikanAkses, utamaKembar } from '../model/akses';
import { ambilIsiRuang, hitungIsiRuang, kosongkanIsiRuang, pasangIsiRuang, petaKelompok, ringkasProfil, simpanProfil, ubahSel, ubahSelKelompok, type LingkupKelompok, type UbahanSel } from '../model/petaAkses';
import { daftarSemester } from '../model/simpul';
import type { Konteks } from './konteks';
import { aturModeAkses, kartuAkses, sakelarUtama } from './aksesRuang';
import { esc } from './util';
import { klikMatriks, pasangMatriks, renderGuruMatriks, renderMapelMatriks, tutupMatriks, ubahMatriks } from './matriksRuang';
import { lapisInduk, lapisResolusi, lapisan, kelompokRuang, tidakAktif, ubahWadah, type Lapisan } from './lapisanRuang';

export type SubPeta = 'peta' | 'mapel' | 'pakai' | 'guru' | 'lanjutan';
type Kuas = 'lihat' | StatusAkses | 'hapus';

const st = {
  sub: 'peta' as SubPeta,
  kuas: 'lihat' as Kuas,
  angkatan: '',
  pilih: null as { r: string; u: string } | null,
  namaProfil: null as string | null,
};

const WARNA_SEL: Record<StatusAkses, string> = {
  utama: 'bg-sky-600 text-white',
  boleh: 'bg-emerald-200 text-emerald-900',
  cadangan: 'bg-amber-200 text-amber-900',
  tidak: 'bg-red-100 text-red-500',
};
const HURUF: Record<StatusAkses, string> = { utama: 'U', boleh: '✓', cadangan: 'C', tidak: '×' };
const KUAS: { v: Kuas; label: string; kelas: string; ket: string }[] = [
  { v: 'lihat', label: '🔍 Lihat', kelas: 'text-slate-700', ket: 'Klik sel untuk melihat asal pengaturannya' },
  { v: 'utama', label: 'U Utama', kelas: 'text-sky-700', ket: 'Ruang induk kelas, satu per kelas' },
  { v: 'boleh', label: '✓ Boleh', kelas: 'text-emerald-700', ket: 'Boleh dipakai, termasuk di luar jenis ruang mapel' },
  { v: 'cadangan', label: 'C Cadangan', kelas: 'text-amber-700', ket: 'Hanya bila ruang lain penuh' },
  { v: 'tidak', label: '× Tidak', kelas: 'text-red-600', ket: 'Tidak boleh dipakai' },
  { v: 'hapus', label: '⌫ Ikut induk', kelas: 'text-slate-500', ket: 'Hapus pengaturan sel di sini' },
];

function terapkanSel(k: Konteks, master: boolean, ubahan: UbahanSel[]): void {
  if (!ubahan.length) return;
  ubahWadah(k, master, (w) => {
    const d = ubahSel(w.akses, ubahan);
    if (d.length) w.akses = d;
    else delete w.akses;
  });
}

// ------------------------------------------------------------------ gambar

function kepala(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const nSini = hitungIsiRuang(l.wadah as never);
  const aktif = p.master.rombel.filter((r) => !tidakAktif(k, l).has(r.id)).map((r) => r.id);
  const [s1, g1] = lapisResolusi(l);
  const kembar = utamaKembar(p, s1, g1, aktif);
  const profil = p.profilRuang ?? [];
  const sumber: { id: string; nama: string; n: number }[] = l.master ? [] : [
    ...daftarSemester(p).filter((s) => s.id !== (l.g ? '' : l.sem?.id)).map((s) => ({ id: `sem:${s.id}`, nama: `Semester ${s.nama}`, n: hitungIsiRuang(s) })),
    ...p.kalender.filter((g) => !g.agenda && g.id !== l.g?.id).map((g) => ({ id: `keg:${g.id}`, nama: `${g.nama} (${g.mulai})`, n: hitungIsiRuang(g) })),
  ].filter((x) => x.n > 0);
  const judul = l.master ? 'Akses ruang dasar (Master)' : l.g ? `Ruang untuk kegiatan ${esc(l.g.nama)}` : `Ruang untuk ${esc(l.sem?.nama ?? 'semester')}`;
  const status = l.master
    ? `Berlaku untuk semua semester dan kegiatan, kecuali yang mengubahnya sendiri.`
    : `Mengikuti <b>${l.g ? `induk ${esc(l.sem?.nama ?? '')}` : 'Master'}</b>${nSini ? `, dengan <span class="lencana bg-amber-100 text-amber-800">${nSini} pengaturan khusus</span> di sini` : ', tanpa perubahan khusus'}.`;
  const simpan = st.namaProfil !== null
    ? `<span class="flex w-full flex-wrap items-center gap-1 sm:inline-flex sm:w-auto"><input id="petaNamaProfil" class="isian !w-full min-w-0 sm:!w-44" placeholder="Nama profil, mis. Ujian" value="${esc(st.namaProfil)}"><button class="tombol-utama" data-aksi="petaProfilSimpan">Simpan</button><button class="tombol" data-aksi="petaProfilBatal">Batal</button></span>`
    : `<button class="tombol" data-aksi="petaProfilBaru" title="Simpan pengaturan ruang ${l.master ? 'Master' : 'periode ini'} dengan nama, untuk dipasang di kegiatan lain">Simpan sebagai profil</button>`;
  return `<div class="kartu min-w-0 p-4"><div class="flex flex-wrap items-start gap-3"><div class="min-w-0 flex-1"><div class="text-base font-bold">${judul}</div>
      <div class="mt-0.5 text-sm text-slate-600">${status}${kembar.size ? ` <span class="lencana bg-red-100 text-red-800">${kembar.size} ruang Utama dipakai lebih dari satu kelas</span>` : ''}</div></div>
    <div class="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
      ${profil.length ? `<select class="isian !w-full min-w-0 sm:!w-auto" data-aksi="petaProfil" title="Ganti pengaturan ruang di sini dengan profil tersimpan"><option value="">Pakai profil…</option>${profil.map((x) => `<option value="${esc(x.id)}">${esc(x.nama)} · ${esc(ringkasProfil(x))}</option>`).join('')}</select>` : ''}
      ${sumber.length ? `<select class="isian !w-full min-w-0 sm:!w-auto" data-aksi="petaSalin" title="Ganti pengaturan ruang di sini dengan salinan dari periode lain"><option value="">Salin dari…</option>${sumber.map((x) => `<option value="${esc(x.id)}">${esc(x.nama)} · ${x.n}</option>`).join('')}</select>` : ''}
      ${simpan}
      ${!l.master && nSini ? '<button class="tombol" data-aksi="petaKosong" title="Hapus semua pengaturan ruang khusus di sini">Kembalikan ke induk</button>' : ''}</div></div>
    ${profil.length ? `<details class="mt-2 text-xs"><summary class="cursor-pointer text-slate-500">Profil tersimpan (${profil.length})</summary><div class="mt-1 grid gap-1">${profil.map((x) => `<div class="flex flex-wrap items-center gap-2 rounded bg-slate-50 px-2 py-1"><b>${esc(x.nama)}</b><span class="text-slate-500">${esc(ringkasProfil(x))}</span><button class="tombol ml-auto !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="petaProfilHapus" data-id="${esc(x.id)}">Hapus</button></div>`).join('')}</div></details>` : ''}</div>`;
}

function tabSub(l: Lapisan, k: Konteks): string {
  const p = k.p;
  const [s1, g1] = lapisResolusi(l);
  const semua = [p.akses ?? [], s1?.akses ?? [], g1?.akses ?? []].flat();
  const nMapel = semua.filter(aturanMapel).length;
  const nGuru = semua.filter(aturanGuru).length;
  const daftar: [SubPeta, string][] = [
    ['peta', 'Kelas × ruang'],
    ['mapel', `Mapel × ruang <b>${nMapel}</b>`],
    ...(l.master ? [] : [['pakai', 'Ruang dipakai'] as [SubPeta, string]]),
    ['guru', `Guru × ruang <b>${nGuru}</b>`],
    ['lanjutan', 'Pemeriksaan'],
  ];
  if (l.master && st.sub === 'pakai') st.sub = 'peta';
  return `<div class="pk-seg pk-seg-petak flex-wrap">${daftar.map(([v, t]) => `<button data-aksi="petaSub" data-v="${v}" aria-pressed="${st.sub === v}">${t}</button>`).join('')}</div>`;
}

function penjelasan(k: Konteks, l: Lapisan, efektif: ReturnType<typeof selesaikanAkses>, kembar: Map<string, string[]>): string {
  if (!st.pilih) return '';
  const p = k.p;
  const { r, u } = st.pilih;
  const kelas = p.master.rombel.find((x) => x.id === r);
  const ruang = p.master.ruang.find((x) => x.id === u);
  if (!kelas || !ruang) return '';
  const s = efektif.sel.get(r)?.get(u);
  const asalId = efektif.asal.get(r)?.get(u);
  const asal = asalId ? cariAkses(p, asalId) : undefined;
  const namaLapis = asal ? (asal.lapis === 'master' ? 'Master Data' : asal.lapis === 'semester' ? 'induk (semester)' : 'kegiatan ini') : '';
  const induk = lapisInduk(l);
  const sInduk = induk ? selesaikanAkses(p, induk[0], induk[1]).sel.get(r)?.get(u) : undefined;
  const rebut = s === 'utama' ? (kembar.get(u) ?? []).filter((x) => x !== r).map((x) => p.master.rombel.find((y) => y.id === x)?.kode ?? '?') : [];
  const tombol = (['utama', 'boleh', 'cadangan', 'tidak'] as StatusAkses[]).map((v) => `<button class="tombol" data-aksi="petaSet" data-r="${esc(r)}" data-u="${esc(u)}" data-v="${v}" ${s === v ? 'disabled' : ''}>${HURUF[v]} ${NAMA_STATUS[v]}</button>`).join('');
  return `<div class="modal-latar" data-aksi="petaTutup"><div class="modal-isi text-sm" data-aksi="petaDiam" role="dialog" aria-modal="true"><div class="flex flex-wrap items-center gap-2"><b class="text-base">${esc(kelas.kode)} · ${esc(ruang.kode)}</b><span class="text-slate-500">${esc(ruang.nama)}</span><button class="tombol ml-auto" data-aksi="petaTutup">Tutup</button></div>
    <div class="mt-1">${s ? `Status: <b>${NAMA_STATUS[s]}</b>${asal ? ` · diatur di <b>${namaLapis}</b>: ${esc(aturanGuru(asal.aturan) ? `aturan guru (${ringkasSubjek(p, asal.aturan.subjek)})` : ringkasSubjek(p, asal.aturan.subjek))}${asal.aturan.catatan ? ` <span class="text-slate-500">(${esc(asal.aturan.catatan)})</span>` : ''}` : ''}` : 'Tidak diatur: ruang ini dipakai bila jenis ruang mapelnya cocok (mis. teori untuk mapel umum), sesuai Master Data › Mapel.'}</div>
    ${induk ? `<div class="mt-0.5 text-slate-600">Tanpa pengaturan di sini: <b>${sInduk ? NAMA_STATUS[sInduk] : 'tidak diatur'}</b>.</div>` : ''}
    ${rebut.length ? `<div class="mt-0.5 font-semibold text-red-700">${esc(ruang.kode)} juga ruang Utama untuk ${esc(rebut.join(', '))}: kelas-kelas itu berebut ruang.</div>` : ''}
    <div class="mt-2 flex flex-wrap gap-1.5">${tombol}<button class="tombol" data-aksi="petaSet" data-r="${esc(r)}" data-u="${esc(u)}" data-v="hapus">⌫ ${l.master ? 'Hapus pengaturan kelas' : 'Ikut induk'}</button></div></div></div>`;
}

function petaHtml(k: Konteks, l: Lapisan): string {
  const p = k.p;
  const [s1, g1] = lapisResolusi(l);
  const efektif = selesaikanAkses(p, s1, g1);
  const milikSini = new Set((l.wadah.akses ?? []).map((a) => a.id));
  const tAktif = tidakAktif(k, l);
  const grup = kelompokRuang(p);
  const kolom = grup.flatMap((x) => x.ruang);
  const tingkat = [...new Set(p.master.rombel.map((r) => r.tingkat))];
  const rombel = p.master.rombel.filter((r) => !tAktif.has(r.id) && (!st.angkatan || r.tingkat === st.angkatan));
  const nSembunyi = p.master.rombel.filter((r) => tAktif.has(r.id)).length;
  const kembar = utamaKembar(p, s1, g1, p.master.rombel.filter((r) => !tAktif.has(r.id)).map((r) => r.id));
  const kelasKembar = new Set([...kembar.values()].flat());
  const jurusan = [...new Set(rombel.map((r) => r.jurusan))];
  const ditandai = (r: string, u: string): boolean => {
    const id = efektif.asal.get(r)?.get(u);
    if (!id || !milikSini.has(id)) return false;
    if (!l.master) return true;
    const a = (l.wadah.akses ?? []).find((x) => x.id === id);
    return !!a && kekhususan(a.subjek) === 3;
  };
  const sel = (r: string, u: string): string => {
    const s = efektif.sel.get(r)?.get(u);
    const rebut = s === 'utama' && kembar.has(u);
    const pilih = st.pilih?.r === r && st.pilih?.u === u;
    const kelas = s ? (rebut ? 'bg-red-600 text-white' : WARNA_SEL[s]) : 'bg-slate-100 text-transparent';
    return `<td data-psel="${esc(r)}|${esc(u)}" data-aksi="petaSel" class="peta-sel h-6 w-6 min-w-6 cursor-pointer select-none rounded text-center text-[11px] font-extrabold ${kelas} ${ditandai(r, u) ? 'peta-ubah' : ''} ${pilih ? 'ring-2 ring-navy-600' : ''}">${s ? HURUF[s] : '·'}</td>`;
  };
  const kepalaKolom = `<tr><th class="sticky left-0 z-20 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white"></th><th class="sm:hidden"></th>${grup.map((x) => `<th colspan="${x.ruang.length}" class="border-l-2 border-white bg-slate-100 px-1 py-0.5 text-[11px] font-bold text-navy-700">${esc(x.kategori)}</th>`).join('')}</tr>
    <tr><th class="sticky left-0 z-20 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white text-left text-[11px] font-semibold"><span class="inline-block text-slate-500 sm:w-[4.5rem]">Kelas</span><span class="hidden text-sky-700 sm:inline">Ruang utama</span></th><th class="px-1 text-left align-bottom text-[11px] font-semibold text-sky-700 sm:hidden">Utama</th>${kolom.map((r) => `<th class="px-0 align-bottom"><button data-aksi="petaKolom" data-u="${esc(r.id)}" class="mx-auto block h-12 text-[10px] font-semibold text-slate-600 hover:text-navy-700" style="writing-mode:vertical-rl;transform:rotate(180deg)" title="${esc(`${r.kode} · ${r.nama}`)}: klik untuk mengecat satu kolom (kelas yang tampil)">${esc(r.kode.replace(/^RK\./, ''))}</button></th>`).join('')}</tr>`;
  // baris kelompok: aturan untuk semua kelas (angkatan yang tampil) atau satu jurusan; kelas baru otomatis ikut
  const lapisKel = [p.akses, s1?.akses, g1?.akses];
  const lingkupKel = (j: string): LingkupKelompok => ({ ...(st.angkatan ? { tingkat: st.angkatan } : {}), ...(j ? { jurusan: j } : {}) });
  const selKelompok = (j: string, u: string): string => {
    const lk = lingkupKel(j);
    const s = petaKelompok(lapisKel, lk).get(u);
    const sini = petaKelompok([l.wadah.akses], lk).has(u);
    const label = `${j ? `jurusan ${j}` : 'semua kelas'}${st.angkatan ? ` angkatan ${st.angkatan}` : ''}`;
    return `<td class="bg-slate-50 p-0"><button data-aksi="petaGrup" data-j="${esc(j)}" data-u="${esc(u)}" class="block h-5 w-6 rounded-sm text-[10px] font-extrabold ${s ? WARNA_SEL[s] : 'hover:bg-navy-600/20'} ${sini ? 'peta-ubah' : ''}" title="${esc(`${p.master.ruang.find((x) => x.id === u)?.kode ?? ''} untuk ${label}: ${s ? NAMA_STATUS[s] : 'tidak diatur'}. Pilih kuas lalu klik untuk mengatur seluruh ${label} (kelas baru ikut).`)}">${s ? HURUF[s] : ''}</button></td>`;
  };
  const barisSemua = `<tr><th class="sticky left-0 z-10 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] whitespace-nowrap bg-slate-100 px-1 py-1 text-left text-xs font-extrabold text-navy-800">${st.angkatan ? `Angkatan ${esc(st.angkatan)}` : 'Semua kelas'} <span class="hidden font-normal text-slate-500 sm:inline">${rombel.length} kelas</span></th><td class="bg-slate-100 sm:hidden"></td>${kolom.map((u) => selKelompok('', u.id)).join('')}</tr>`;
  const badan = barisSemua + jurusan.map((j) => {
    const anggota = rombel.filter((r) => r.jurusan === j);
    const baris = anggota.map((r) => {
      const utama = [...(efektif.sel.get(r.id) ?? [])].find(([, s]) => s === 'utama')?.[0] ?? '';
      const opsi = `<option value="">—</option>${kolom.map((u) => `<option value="${esc(u.id)}" ${u.id === utama ? 'selected' : ''}>${esc(u.kode)}</option>`).join('')}`;
      return `<tr><th class="sticky left-0 z-10 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] bg-white pr-1 text-left"><div class="flex items-center"><button data-aksi="petaBaris" data-r="${esc(r.id)}" class="w-full truncate sm:w-[4.5rem] text-left text-xs font-bold hover:text-navy-700" title="${esc(r.kode)}: klik untuk mengecat satu baris">${namaKelas(p, r.kode, r.id, true)}</button><select data-aksi="petaUtama" data-r="${esc(r.id)}" class="hidden w-[5.5rem] sm:block rounded border px-1 py-0 text-[11px] font-bold ${kelasKembar.has(r.id) ? 'border-red-400 bg-red-50 text-red-700' : 'border-slate-300 bg-sky-50 text-sky-800'}">${opsi}</select></div></th><td class="px-1 sm:hidden"><select data-aksi="petaUtama" data-r="${esc(r.id)}" class="w-[4.6rem] rounded border px-1 py-0 text-[11px] font-bold ${kelasKembar.has(r.id) ? 'border-red-400 bg-red-50 text-red-700' : 'border-slate-300 bg-sky-50 text-sky-800'}">${opsi}</select></td>${kolom.map((u) => sel(r.id, u.id)).join('')}</tr>`;
    }).join('');
    return `<tr><th class="sticky left-0 z-10 w-[3.4rem] min-w-[3.4rem] sm:w-[10.5rem] sm:min-w-[10.5rem] whitespace-nowrap bg-slate-50 px-1 py-1 text-left text-xs font-extrabold text-navy-800"><span class="sm:hidden">${esc(j)}</span><span class="hidden sm:inline">Jurusan ${esc(j)}</span> <span class="hidden font-normal text-slate-500 sm:inline">${anggota.length} kelas</span></th><td class="bg-slate-50 sm:hidden"></td>${kolom.map((u) => selKelompok(j, u.id)).join('')}</tr>${baris}`;
  }).join('');
  const kuasHtml = KUAS.map((x) => `<button data-aksi="petaKuas" data-v="${x.v}" title="${esc(x.ket)}" aria-pressed="${st.kuas === x.v}" class="rounded-lg border-2 px-2 py-1 text-xs font-bold ${x.kelas} ${st.kuas === x.v ? 'border-navy-700 bg-white shadow ring-2 ring-navy-600/20' : 'border-slate-200 bg-white'}">${x.label}</button>`).join('');
  return `<div class="kartu min-w-0 p-4">
    <div class="flex flex-wrap items-center gap-2"><span class="text-xs font-bold text-slate-700">Kuas:</span>${kuasHtml}</div>
    <div class="mt-1 text-xs text-slate-500">${st.kuas === 'lihat' ? 'Klik sel untuk melihat dari mana pengaturannya. Pilih kuas lain untuk mengubah: klik atau seret di atas sel; klik nama kelas atau kode ruang untuk satu baris atau kolom sekaligus. Baris abu-abu (Semua kelas, Jurusan …) menyimpan satu aturan untuk seluruh kelompok itu; kelas baru ikut.' : `Kuas <b>${esc(KUAS.find((x) => x.v === st.kuas)?.label ?? '')}</b>: klik atau seret di atas sel. Klik nama kelas = satu baris, kode ruang = satu kolom; sel di baris abu-abu (Semua kelas, Jurusan …) = satu aturan untuk seluruh kelompok itu.`}</div>
    <div class="mt-2 flex flex-wrap items-center gap-3 text-xs"><div class="pk-seg">${['', ...tingkat].map((t) => `<button data-aksi="petaAngkatan" data-v="${esc(t)}" aria-pressed="${st.angkatan === t}">${t ? esc(t) : 'Semua'}</button>`).join('')}</div>
      <span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-slate-100"></i>tidak diatur (ikut jenis ruang mapel)</span>
      <span class="flex items-center gap-1"><i class="peta-ubah inline-block h-3.5 w-3.5 rounded bg-white"></i>diatur ${l.master ? 'per kelas' : 'di sini'}</span>
      <span class="flex items-center gap-1"><i class="inline-block h-3.5 w-3.5 rounded bg-red-600"></i>Utama berebut</span>
      ${nSembunyi ? `<span class="text-slate-500">${nSembunyi} kelas tidak di sekolah disembunyikan</span>` : ''}</div>
    ${penjelasan(k, l, efektif, kembar)}
    <div class="overflow-auto" data-gulir="peta-ruang"><table class="border-separate" style="border-spacing:2px">${kepalaKolom}${badan}</table></div>
    ${l.master ? '' : sakelarUtama(k, l.sem, l.g)}
    ${kembar.size ? '<div class="mt-2"><button class="tombol" data-aksi="aksesBagi">Bagi ruang Utama tanpa berebut</button></div>' : ''}
    <div class="mt-3 flex flex-wrap gap-2"><button class="tombol" data-aksi="aksesUsul" title="${l.master ? 'Mengisi Utama dan Boleh tiap kelas dari ruang yang dipakai semua jadwal yang ada' : 'Mengisi Utama dan Boleh tiap kelas dari ruang yang dipakai jadwal yang tampil'}">${l.master ? 'Isi dari semua jadwal' : 'Isi dari jadwal yang tampil'}</button></div></div>`;
}

export interface BagianLama {
  /** kartu "Ruang yang dipakai" (hanya periode) */
  pakai?: string;
  /** kartu tambahan di Lanjutan (inventaris, aturan ruang yang berlaku) */
  lanjutan: string;
}

/** Seluruh tampilan pengaturan ruang untuk satu lapisan. */
export function renderPetaRuang(k: Konteks, master: boolean, lama: BagianLama): string {
  aturModeAkses(master);
  const l = lapisan(k, master);
  if (st.pilih && !k.p.master.rombel.some((r) => r.id === st.pilih?.r)) st.pilih = null;
  const isi = st.sub === 'mapel' ? renderMapelMatriks(k, l)
    : st.sub === 'guru' ? renderGuruMatriks(k, l)
    : st.sub === 'pakai' && lama.pakai ? lama.pakai
    : st.sub === 'lanjutan' ? `<div class="grid gap-3"><div class="rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Bagian ini untuk memeriksa, bukan mengatur: semua pengaturan dibuat di matriks. Tampil aturan yang belum punya tempat di matriks, hasil akhir per kelas/ruang, uraian pembatas per mapel, dan ketentuan tetap sistem.</div>${kartuAkses(k, l.sem, l.g, master)}${lama.lanjutan}</div>`
    : petaHtml(k, l);
  return `<div class="grid content-start gap-3">${kepala(k, l)}<div>${tabSub(l, k)}</div>${isi}</div>`;
}

// ------------------------------------------------------------------ aksi

const masterDari = (k: Konteks): boolean => k.ui.tab === 'master';

function cat(k: Konteks, sel: [string, string][]): void {
  if (st.kuas === 'lihat') return;
  const status = st.kuas === 'hapus' ? null : st.kuas;
  let daftar = sel;
  if (status === 'utama') {
    // satu Utama per kelas: ambil sel terakhir tiap kelas
    const per = new Map<string, string>();
    for (const [r, u] of sel) per.set(r, u);
    daftar = [...per];
  }
  terapkanSel(k, masterDari(k), daftar.map(([rombelId, ruangId]) => ({ rombelId, ruangId, status })));
}

function rombelTampil(k: Konteks): string[] {
  const l = lapisan(k, masterDari(k));
  const t = tidakAktif(k, l);
  return k.p.master.rombel.filter((r) => !t.has(r.id) && (!st.angkatan || r.tingkat === st.angkatan)).map((r) => r.id);
}

function sumberIsi(p: Proyek, id: string) {
  if (id.startsWith('sem:')) return daftarSemester(p).find((s) => `sem:${s.id}` === id);
  if (id.startsWith('keg:')) return p.kalender.find((g) => `keg:${g.id}` === id);
  return undefined;
}

const tanya = (pesan: string): boolean => typeof window === 'undefined' || typeof window.confirm !== 'function' || window.confirm(pesan);

export function klikPeta(k: Konteks, el: HTMLElement): boolean {
  if (klikMatriks(k, el)) return true;
  const d = el.dataset;
  const master = masterDari(k);
  switch (d.aksi) {
    case 'petaSub':
      st.sub = d.v as SubPeta;
      k.gambar();
      return true;
    case 'petaKuas':
      st.kuas = d.v as Kuas;
      if (st.kuas !== 'lihat') st.pilih = null;
      k.gambar();
      return true;
    case 'petaAngkatan':
      st.angkatan = d.v ?? '';
      k.gambar();
      return true;
    case 'petaSel': {
      if (st.kuas !== 'lihat') return true; // pengecatan diproses saat tombol tetikus dilepas
      const [r, u] = (el.dataset.psel ?? '').split('|') as [string, string];
      st.pilih = st.pilih?.r === r && st.pilih?.u === u ? null : { r, u };
      k.gambar();
      return true;
    }
    case 'petaDiam':
      return true;
    case 'petaTutup':
      st.pilih = null;
      k.gambar();
      return true;
    case 'petaSet': {
      const v = d.v === 'hapus' ? null : (d.v as StatusAkses);
      st.pilih = null;
      terapkanSel(k, master, [{ rombelId: d.r ?? '', ruangId: d.u ?? '', status: v }]);
      return true;
    }
    case 'petaGrup': {
      const lk: LingkupKelompok = { ...(st.angkatan ? { tingkat: st.angkatan } : {}), ...(d.j ? { jurusan: d.j } : {}) };
      const label = `${d.j ? `jurusan ${d.j}` : 'semua kelas'}${st.angkatan ? ` angkatan ${st.angkatan}` : ''}`;
      if (st.kuas === 'lihat') {
        k.lapor(`Baris ${label}: pilih kuas (Boleh, Cadangan, Tidak, atau Ikut induk) lalu klik sel ruang untuk mengatur seluruh ${label}; kelas baru otomatis ikut.`);
        return true;
      }
      if (st.kuas === 'utama') {
        k.lapor('Ruang Utama hanya untuk satu kelas: atur lewat pilihan "Ruang utama" di tiap baris kelas.');
        return true;
      }
      const status = st.kuas === 'hapus' ? null : st.kuas;
      const kelas = rombelTampil(k).filter((r) => !d.j || k.p.master.rombel.find((x) => x.id === r)?.jurusan === d.j);
      ubahWadah(k, master, (w) => {
        const hasil = ubahSelKelompok(w.akses, lk, [{ ruangId: d.u ?? '', status }], kelas);
        if (hasil.length) w.akses = hasil;
        else delete w.akses;
      });
      return true;
    }
    case 'petaBaris':
    case 'petaKolom': {
      if (st.kuas === 'lihat') {
        k.lapor('Pilih kuas dulu (Utama, Boleh, Cadangan, Tidak, atau Ikut induk), lalu klik lagi.');
        return true;
      }
      if (st.kuas === 'utama' && d.aksi !== 'petaBaris') {
        k.lapor('Ruang Utama hanya untuk satu kelas: atur lewat pilihan "Ruang utama" di tiap baris.');
        return true;
      }
      if (st.kuas === 'utama') {
        k.lapor('Satu kelas hanya punya satu ruang Utama: pilih lewat kolom "Ruang utama".');
        return true;
      }
      const ruang = kelompokRuang(k.p).flatMap((x) => x.ruang).map((r) => r.id);
      const kelas = rombelTampil(k);
      const sel: [string, string][] = d.aksi === 'petaBaris' ? ruang.map((u) => [d.r ?? '', u])
        : kelas.map((r) => [r, d.u ?? '']);
      cat(k, sel);
      return true;
    }
    case 'petaProfilBaru':
      st.namaProfil = '';
      k.gambar();
      window.setTimeout(() => document.getElementById('petaNamaProfil')?.focus(), 0);
      return true;
    case 'petaProfilBatal':
      st.namaProfil = null;
      k.gambar();
      return true;
    case 'petaProfilSimpan': {
      const nama = (document.getElementById('petaNamaProfil') as HTMLInputElement | null)?.value.trim() ?? st.namaProfil ?? '';
      if (!nama) {
        k.lapor('Isi nama profil dulu, mis. "Ujian" atau "Remedial".');
        return true;
      }
      const l = lapisan(k, master);
      const isi = ambilIsiRuang(l.wadah as never, master);
      k.ubah((x) => void simpanProfil(x, nama, isi));
      st.namaProfil = null;
      k.lapor(`Profil "${nama}" disimpan (${ringkasProfil(isi)}). Pasang di kegiatan lain lewat "Pakai profil…".`);
      return true;
    }
    case 'petaProfilHapus': {
      const x = k.p.profilRuang?.find((y) => y.id === d.id);
      if (!x || !tanya(`Hapus profil "${x.nama}"? Periode yang sudah memakainya tidak berubah.`)) return true;
      k.ubah((p) => {
        p.profilRuang = (p.profilRuang ?? []).filter((y) => y.id !== d.id);
        if (!p.profilRuang.length) delete p.profilRuang;
      });
      return true;
    }
    case 'petaKosong':
      if (!tanya('Hapus semua pengaturan ruang khusus di sini (akses, ruang tidak dipakai, sakelar)? Periode ini lalu mengikuti induk. Bisa diurungkan.')) return true;
      ubahWadah(k, master, (w) => kosongkanIsiRuang(w as never));
      st.pilih = null;
      return true;
    case 'petaLepasMapel': {
      const a = cariAkses(k.p, d.id ?? '')?.aturan;
      if (!a) return true;
      ubahWadah(k, master, (w) => {
        w.akses = [...(w.akses ?? []), { id: idAkses(), subjek: structuredClone(a.subjek), ruangIds: [], status: 'boleh', catatan: 'Tanpa ruang prioritas di periode ini' }];
      });
      return true;
    }
  }
  return false;
}

export function ubahPeta(k: Konteks, el: HTMLInputElement | HTMLSelectElement): boolean {
  if (ubahMatriks(k, el)) return true;
  const d = el.dataset;
  const master = masterDari(k);
  switch (d.aksi) {
    case 'petaUtama': {
      const r = d.r ?? '';
      const u = el.value;
      if (u) {
        terapkanSel(k, master, [{ rombelId: r, ruangId: u, status: 'utama' }]);
        return true;
      }
      // tanpa Utama: hapus Utama di lapisan ini; bila masih ada Utama warisan, turunkan menjadi Boleh di sini
      const l = lapisan(k, master);
      const sendiri = ubahSel(l.wadah.akses, []);
      const ubahan: UbahanSel[] = [];
      for (const a of sendiri) if (a.status === 'utama' && a.subjek.rombelIds?.includes(r) && !a.subjek.mapelIds?.length) for (const x of a.ruangIds) ubahan.push({ rombelId: r, ruangId: x, status: null });
      const induk = lapisInduk(l);
      if (induk) {
        const warisan = [...(selesaikanAkses(k.p, induk[0], induk[1]).sel.get(r) ?? [])].find(([, s]) => s === 'utama')?.[0];
        if (warisan) ubahan.push({ rombelId: r, ruangId: warisan, status: 'boleh' });
      }
      terapkanSel(k, master, ubahan);
      return true;
    }
    case 'petaProfil': {
      const x = k.p.profilRuang?.find((y) => y.id === el.value);
      el.value = '';
      if (!x || !tanya(`Ganti pengaturan ruang di sini dengan profil "${x.nama}" (${ringkasProfil(x)})? Bisa diurungkan.`)) return true;
      ubahWadah(k, master, (w) => pasangIsiRuang(w as never, x, master));
      k.lapor(`Profil "${x.nama}" dipasang.`);
      return true;
    }
    case 'petaSalin': {
      const src = sumberIsi(k.p, el.value);
      el.value = '';
      if (!src) return true;
      const isi = ambilIsiRuang(src as never);
      if (!tanya(`Ganti pengaturan ruang di sini dengan salinan dari ${src.nama} (${ringkasProfil(isi)})? Bisa diurungkan.`)) return true;
      ubahWadah(k, master, (w) => pasangIsiRuang(w as never, isi, master));
      k.lapor(`Pengaturan ruang disalin dari ${src.nama}.`);
      return true;
    }
  }
  if (el.id === 'petaNamaProfil') {
    st.namaProfil = el.value;
    return true;
  }
  return false;
}

/** Pengecatan dengan menyeret: dipasang sekali pada akar aplikasi. */
export function pasangPetaRuang(akar: HTMLElement, k: Konteks): void {
  pasangMatriks(akar, k);
  let lukis: Map<string, [string, string]> | null = null;
  const tandai = (td: HTMLElement) => {
    const key = td.dataset.psel ?? '';
    if (!lukis || lukis.has(key)) return;
    const [r, u] = key.split('|') as [string, string];
    lukis.set(key, [r, u]);
    td.classList.add('peta-lukis');
  };
  akar.addEventListener('mousedown', (e) => {
    const td = (e.target as HTMLElement).closest<HTMLElement>('[data-psel]');
    if (!td || st.kuas === 'lihat' || e.button !== 0) return;
    e.preventDefault();
    lukis = new Map();
    tandai(td);
  });
  akar.addEventListener('mouseover', (e) => {
    if (!lukis) return;
    const td = (e.target as HTMLElement).closest<HTMLElement>('[data-psel]');
    if (td) tandai(td);
  });
  window.addEventListener('mouseup', () => {
    if (!lukis) return;
    const sel = [...lukis.values()];
    lukis = null;
    cat(k, sel);
  });
}

/** Untuk tes: keadaan tampilan. */
/** Esc: menutup jendela detail sel bila terbuka. */
export function tutupPeta(): boolean {
  if (tutupMatriks()) return true;
  if (!st.pilih) return false;
  st.pilih = null;
  return true;
}

export const keadaanPeta = st;
