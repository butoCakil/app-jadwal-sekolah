import type { LaporanRuang } from '../mesin/laporanRuang';
import type { StatistikRuang, Sebaran } from '../mesin/statistikRuang';
import type { Ruang } from '../model/tipe';
import { esc } from './util';

type Jenis = Ruang['jenis'];

const PENDEK: Record<Jenis, string> = { teori: 'Teori', praktik: 'Lab/Bengkel', lab: 'Lab/Bengkel', lapangan: 'Lapangan', nonbelajar: 'Lain' };
/** warna tetap per jenis ruang (palet kategorikal tervalidasi) */
const WARNA: Record<Jenis, string> = { teori: '#257de0', praktik: '#f47230', lab: '#f47230', lapangan: '#f2a600', nonbelajar: '#94a3b8' };

const titik = (j: Jenis) => `<span class="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style="background:${WARNA[j]}"></span>`;
const lipat = (id: string, judul: string, ket: string, isi: string, buka = false) =>
  `<details class="mt-2 rounded-lg border border-slate-200 px-2.5 py-1.5" data-statistik="${id}" ${buka ? 'open' : ''}><summary class="cursor-pointer select-none text-xs font-semibold text-slate-700">${judul}</summary><div class="mt-1 text-xs text-slate-500">${ket}</div>${isi}</details>`;

/** Tabel arus: baris = jenis yang diutamakan, kolom = jenis yang ditempati; kaki tabel = terisi, daya tampung, sisa. */
function arus(r: LaporanRuang, s: StatistikRuang): string {
  const jenis = r.jenis.filter((j) => j.kapasitasJp > 0 && (j.kebutuhanJp > 0 || j.terpakaiJp > 0));
  const adaBelum = s.arus.some((a) => a.belum > 0);
  const th = (isi: string) => `<th class="px-1 py-1 text-right font-semibold">${isi}</th>`;
  const td = (isi: string | number, kelas = '') => `<td class="px-1 py-1 text-right ${kelas}">${isi}</td>`;
  const kepala = `<tr class="border-b border-slate-300 text-slate-600"><th class="py-1 text-left font-semibold">Diutamakan ↓ · ditempati →</th>${jenis.map((j) => th(`<span class="inline-flex items-center gap-1">${titik(j.jenis)}${PENDEK[j.jenis]}</span>`)).join('')}${adaBelum ? th('Belum') : ''}${th('Butuh')}</tr>`;
  const badan = s.arus
    .map((a) => `<tr class="border-b border-slate-100"><th class="py-1 text-left font-medium">${PENDEK[a.jenis]}</th>${jenis.map((j) => { const n = a.tempat[j.jenis] ?? 0; return td(n || '·', j.jenis === a.jenis ? 'bg-slate-100 font-bold' : n ? '' : 'text-slate-300'); }).join('')}${adaBelum ? td(a.belum || '·', a.belum ? 'font-bold text-red-700' : 'text-slate-300') : ''}${td(a.butuh, 'font-semibold')}</tr>`)
    .join('');
  const kaki = (judul: string, nilai: (j: (typeof jenis)[number]) => string, kelas = '') => `<tr class="${kelas}"><th class="py-0.5 text-left font-medium">${judul}</th>${jenis.map((j) => td(nilai(j))).join('')}${adaBelum ? td('') : ''}${td('')}</tr>`;
  const tabel = `<table class="mt-1.5 w-full text-xs tabular-nums"><thead>${kepala}</thead><tbody>${badan}</tbody><tfoot class="border-t-2 border-slate-300">${kaki('Terisi', (j) => String(j.terpakaiJp), 'font-bold')}${kaki('Daya tampung', (j) => String(j.kapasitasJp))}${kaki('Sisa', (j) => String(j.kapasitasJp - j.terpakaiJp))}${kaki('Terpakai', (j) => `${Math.round((j.terpakaiJp / j.kapasitasJp) * 100)}%`, 'text-slate-500')}</tfoot></table>`;
  const persamaan = jenis
    .map((j) => {
      const a = s.arus.find((x) => x.jenis === j.jenis);
      const butuh = a?.butuh ?? 0;
      const keluar = Object.entries(a?.tempat ?? {}).reduce((t, [k, n]) => t + (k === j.jenis ? 0 : n), 0);
      const masuk = s.arus.reduce((t, x) => t + (x.jenis === j.jenis ? 0 : (x.tempat[j.jenis] ?? 0)), 0);
      const suku = [`<b>${butuh}</b> butuh`, keluar ? `− <b>${keluar}</b> pindah ke jenis lain` : '', a?.belum ? `− <b>${a.belum}</b> belum dapat ruang` : '', masuk ? `+ <b>${masuk}</b> titipan dari jenis lain` : ''].filter(Boolean).join(' ');
      return `<div class="flex gap-1.5">${titik(j.jenis).replace('shrink-0', 'mt-1 shrink-0')}<div><b>${PENDEK[j.jenis]}:</b> ${suku} = <b>${j.terpakaiJp}</b> terisi<div class="text-slate-500">${j.jumlahRuang - j.jumlahBersama} ruang, daya tampung ${j.kapasitasJp} JP, sisa ${j.kapasitasJp - j.terpakaiJp} JP</div></div></div>`;
    })
    .join('');
  return `<div class="overflow-x-auto">${tabel}</div><div class="mt-2 space-y-1.5 text-xs text-slate-700">${persamaan}</div>`;
}

/** Batang bertumpuk: panjang sebanding JP, warna menurut jenis ruang yang ditempati; angkanya tertulis di bawahnya. */
function sebaran(daftar: Sebaran[], jenis: Jenis[]): string {
  const maks = Math.max(1, ...daftar.map((x) => x.jp));
  const legenda = `<div class="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">${jenis.map((j) => `<span class="inline-flex items-center gap-1">${titik(j)}${PENDEK[j]}</span>`).join('')}</div>`;
  return legenda + daftar
    .map((x) => {
      const bagian = jenis.filter((j) => x.tempat[j]);
      return `<div class="mt-1.5 text-xs"><div class="flex justify-between gap-2"><b>${esc(x.nama)}</b><span class="text-slate-600">${x.jp} JP</span></div>
        <div class="flex h-2.5 gap-0.5" style="width:${Math.max(3, Math.round((x.jp / maks) * 100))}%">${bagian.map((j) => `<div class="rounded-sm" style="flex:${x.tempat[j]} 1 0;background:${WARNA[j]}" title="${PENDEK[j]} ${x.tempat[j]} JP"></div>`).join('')}</div>
        <div class="text-slate-500">${bagian.map((j) => `${PENDEK[j]} ${x.tempat[j]}`).join(' · ')}</div></div>`;
    })
    .join('');
}

function perHari(s: StatistikRuang, jenis: Jenis[], namaHari: readonly string[]): string {
  const baris = s.hari
    .map((h, i) => `<tr class="border-b border-slate-100"><th class="py-1 text-left font-medium">${esc(namaHari[i] ?? `H${i + 1}`)}</th>${jenis.map((j) => {
      const x = h[j];
      if (!x?.muat) return '<td class="px-1 text-right text-slate-300">·</td>';
      const pct = Math.round((x.terisi / x.muat) * 100);
      return `<td class="px-1 py-1 text-right"><b>${pct}%</b><div class="text-[10px] text-slate-500">${x.terisi}/${x.muat}</div></td>`;
    }).join('')}</tr>`)
    .join('');
  return `<table class="mt-1.5 w-full text-xs tabular-nums"><thead><tr class="border-b border-slate-300 text-slate-600"><th class="py-1 text-left font-semibold">Hari</th>${jenis.map((j) => `<th class="px-1 text-right font-semibold"><span class="inline-flex items-center gap-1">${titik(j)}${PENDEK[j]}</span></th>`).join('')}</tr></thead><tbody>${baris}</tbody></table>`;
}

function perRuang(s: StatistikRuang, jenis: Jenis[]): string {
  return jenis
    .map((j) => `<div class="mt-2 text-xs font-semibold">${PENDEK[j]}</div>${s.ruang
      .filter((x) => x.jenis === j)
      .map((x) => `<div class="mt-1 flex items-center gap-2 text-xs"><span class="w-28 shrink-0 truncate" title="${esc(x.nama)}">${esc(x.nama)}</span><div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"><div class="h-full" style="width:${x.muat ? Math.round((x.terisi / x.muat) * 100) : 0}%;background:${WARNA[j]}"></div></div><span class="w-12 shrink-0 text-right tabular-nums text-slate-600">${x.terisi}/${x.muat}</span></div>`)
      .join('')}`)
    .join('');
}

export function statistikRuangHtml(r: LaporanRuang, s: StatistikRuang, namaHari: readonly string[], petaJam: string): string {
  const jenis = r.jenis.filter((j) => j.kapasitasJp > 0 && (j.kebutuhanJp > 0 || j.terpakaiJp > 0)).map((j) => j.jenis);
  return `<details class="mt-1" data-statistik="semua"><summary class="cursor-pointer select-none text-sm font-semibold text-slate-700">Statistik lengkap</summary>
    ${lipat('arus', 'Hubungan angka: butuh, pindah, terisi, sisa', 'Satuan JP (jam pelajaran per pekan). Baca per baris: pelajaran yang mengutamakan jenis itu akhirnya ditaruh di mana. Baca per kolom: isi jenis ruang itu datang dari mana.', arus(r, s), true)}
    ${lipat('hari', 'Per hari', 'Persen ruang-jam yang terisi (terisi / tersedia).', perHari(s, jenis, namaHari))}
    ${lipat('mapel', `Per mapel (${s.mapel.length})`, 'Di jenis ruang mana tiap mapel berlangsung.', sebaran(s.mapel, jenis))}
    ${lipat('jurusan', `Per jurusan (${s.jurusan.length})`, 'Di jenis ruang mana kelas tiap jurusan belajar.', sebaran(s.jurusan, jenis))}
    ${lipat('ruang', `Per ruang (${s.ruang.length})`, 'Jam terisi dari jam tersedia tiap ruang, dari yang paling sibuk.', perRuang(s, jenis))}
    ${lipat('jam', 'Per jam (peta hari × jam)', 'Angka = jumlah ruang yang terpakai pada hari dan jam itu (baris = hari, kolom = jam ke-). Warnanya menunjukkan seberapa penuh. Merah bukan masalah selama semua pelajaran sudah dapat ruang.', petaJam)}</details>`;
}

const NAMA_PANJANG: Record<Jenis, string> = { teori: 'Ruang teori', praktik: 'Lab / Bengkel', lab: 'Lab / Bengkel', lapangan: 'Lapangan', nonbelajar: 'Lain' };
const PELAJARAN: Record<Jenis, string> = { teori: 'pelajaran teori', praktik: 'pelajaran lab/bengkel', lab: 'pelajaran lab/bengkel', lapangan: 'pelajaran lapangan', nonbelajar: 'pelajaran lain' };

/** Kartu ringkas per jenis ruang: satu batang selebar daya tampung (pelajaran sendiri, titipan, kosong). */
export function kartuRuang(r: LaporanRuang, s: StatistikRuang, lencana: (jenis: Jenis) => string): string {
  return r.jenis
    .filter((j) => j.kapasitasJp > 0 && (j.kebutuhanJp > 0 || j.terpakaiJp > 0))
    .map((j) => {
      const masuk = s.pinjaman.filter((x) => x.ke === j.jenis);
      const titipan = masuk.reduce((a, x) => a + x.jp, 0);
      const sendiri = j.terpakaiJp - titipan;
      const kosong = Math.max(0, j.kapasitasJp - j.terpakaiJp);
      const potongan = [
        { jp: sendiri, warna: WARNA[j.jenis], ket: `${PELAJARAN[j.jenis]} sendiri` },
        ...masuk.map((x) => ({ jp: x.jp, warna: WARNA[x.dari], ket: `titipan ${PELAJARAN[x.dari]}` })),
        { jp: kosong, warna: '#e2e8f0', ket: 'kosong' },
      ].filter((x) => x.jp > 0);
      const batang = potongan.map((x) => `<div class="flex items-center justify-center overflow-hidden text-[11px] font-bold ${x.ket === 'kosong' ? 'text-slate-600' : 'text-white'}" style="flex:${x.jp} 1 0;background:${x.warna}" title="${x.jp} JP ${x.ket}">${x.jp / j.kapasitasJp >= 0.08 ? x.jp : ''}</div>`).join('');
      const legenda = potongan.map((x) => `<div class="flex items-center gap-1.5"><span class="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style="background:${x.warna}"></span><span><b class="tabular-nums">${x.jp}</b> JP ${x.ket}</span></div>`).join('');
      const lebih = j.kebutuhanJp - j.kapasitasJp;
      const catatan = lebih > 0 ? `<div class="mt-1 text-xs text-amber-800">${PELAJARAN[j.jenis][0]!.toUpperCase()}${PELAJARAN[j.jenis].slice(1)} butuh ${j.kebutuhanJp} JP, lebih ${lebih} JP dari daya tampungnya.</div>` : '';
      return `<div class="border-t border-slate-100 py-2.5 first:border-0" data-kartu="${j.jenis}"><div class="flex items-center justify-between gap-2"><span class="font-semibold">${NAMA_PANJANG[j.jenis]} <span class="text-xs font-normal text-slate-500">${j.jumlahRuang} ruang</span></span>${lencana(j.jenis)}</div>
        <div class="text-xs text-slate-600">Terisi <b>${j.terpakaiJp}</b> dari <b>${j.kapasitasJp}</b> JP sepekan</div>
        <div class="mt-1.5 flex h-6 gap-0.5 overflow-hidden rounded-md">${batang}</div>
        <div class="mt-1 space-y-0.5 text-xs text-slate-700">${legenda}</div>${catatan}</div>`;
    })
    .join('');
}

/** Siapa memakai ruang siapa: satu kotak per arah, dengan mapelnya. */
export function tukarTempat(s: StatistikRuang): string {
  if (!s.pinjaman.length) return '';
  const chip = (dari: Jenis, x: { kode: string; jp: number }) => `<span class="rounded-full border bg-white px-2 py-0.5 text-xs" style="border-color:${WARNA[dari]}"><b>${esc(x.kode)}</b> ${x.jp}</span>`;
  const kotak = s.pinjaman
    .map((p) => `<div class="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <div class="flex items-center gap-2 text-xs font-semibold"><span class="rounded px-1.5 py-0.5 text-white" style="background:${WARNA[p.dari]}">${PELAJARAN[p.dari]}</span><span class="text-base leading-none">→</span><span class="rounded border-2 px-1.5 py-0.5" style="border-color:${WARNA[p.ke]}">${NAMA_PANJANG[p.ke]}</span><span class="ml-auto shrink-0 text-sm font-bold tabular-nums">${p.jp} JP</span></div>
      <div class="mt-1.5 flex flex-wrap gap-1">${p.mapel.map((x) => chip(p.dari, x)).join('')}</div></div>`)
    .join('');
  return `<div class="mt-3" data-tukar><div class="font-semibold">Siapa memakai ruang siapa</div><div class="text-xs text-slate-500">Pelajaran yang berlangsung di luar jenis ruang pilihannya (angka = JP per pekan).</div>${kotak}</div>`;
}
