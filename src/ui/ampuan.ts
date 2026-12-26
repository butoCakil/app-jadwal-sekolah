// Kartu "Pengampu": siapa mengampu mapel apa di kelas mana, beserta JP. Tampil di sub-tab Info tiap periode (induk dan kegiatan).
// Dua sudut pandang: per mapel (guru dan kelas-kelasnya) dan per guru (mapel dan kelasnya); bisa dicari dan disaring per angkatan.

import { BELUM_DIKATEGORIKAN } from '../model/kategoriMapel';
import { grupUtamaGuru, grupUtamaMapel, perGrup, urutInduk } from '../model/kategoriGuru';
import { namaKelas } from './namaKelas';
import type { Beban, Proyek, Rombel } from '../model/tipe';
import type { Konteks } from './konteks';
import { esc } from './util';

const st = { mode: 'mapel' as 'mapel' | 'guru', cari: '', tingkat: '' };
const URUT_TINGKAT = ['X', 'XI', 'XII'];

interface Baris {
  /** kunci pengelompokan utama (mapel atau guru) */
  utama: string;
  /** kunci pengelompokan kedua (guru atau mapel) */
  kedua: string;
  tim: boolean;
  kelas: { r: Rombel; jp: number; non: boolean }[];
}

function urutRombel(p: Proyek): Map<string, number> {
  const jur = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const urut = [...p.master.rombel].sort((a, b) => URUT_TINGKAT.indexOf(a.tingkat) - URUT_TINGKAT.indexOf(b.tingkat) || jur.indexOf(a.jurusan) - jur.indexOf(b.jurusan) || a.nomor - b.nomor);
  return new Map(urut.map((r, i) => [r.id, i]));
}

/** Kelas diringkas: JP sama untuk semua kelas ditulis sekali di belakang, JP berbeda ditulis per kelas. */
function teksKelas(p: Proyek, kelas: Baris['kelas']): string {
  const jp = new Set(kelas.map((x) => x.jp));
  if (jp.size === 1) return `${kelas.map((x) => namaKelas(p, x.r.kode)).join(', ')} <span class="text-slate-400">· ${[...jp][0]} JP/kelas</span>`;
  return kelas.map((x) => `${namaKelas(p, x.r.kode)} <span class="text-slate-400">(${x.jp})</span>`).join(', ');
}

export function renderAmpuan(k: Konteks, beban: Beban[], tidakAktif: ReadonlySet<string>): string {
  const p = k.p;
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const mapel = new Map(p.master.mapel.map((m) => [m.id, m]));
  const guru = new Map(p.master.guru.map((g) => [g.id, g]));
  const urut = urutRombel(p);
  const q = st.cari.trim().toLowerCase();
  const aktif = beban.filter((b) => !tidakAktif.has(b.rombelId) && rombel.has(b.rombelId) && (!st.tingkat || rombel.get(b.rombelId)?.tingkat === st.tingkat));

  // kumpulkan (mapel, guru) -> kelas; guru tim dicatat terpisah dan ditandai
  const peta = new Map<string, Baris>();
  for (const b of aktif) {
    const r = rombel.get(b.rombelId) as Rombel;
    for (const [gid, tim] of [[b.guruId, false], ...b.timGuruIds.map((x) => [x, true] as [string, boolean])] as [string, boolean][]) {
      const utama = st.mode === 'mapel' ? b.mapelId : gid;
      const kedua = st.mode === 'mapel' ? gid : b.mapelId;
      const kunci = `${utama}|${kedua}|${tim ? 1 : 0}`;
      const e = peta.get(kunci) ?? { utama, kedua, tim, kelas: [] };
      e.kelas.push({ r, jp: b.jp, non: !!b.nonTatapMuka });
      peta.set(kunci, e);
    }
  }
  const namaMapel = (id: string) => { const m = mapel.get(id); return m ? `${m.kode} · ${m.nama}` : '?'; };
  const namaGuru = (id: string) => { const g = guru.get(id); return g ? `${g.kode} · ${g.nama}` : '?'; };
  const namaUtama = st.mode === 'mapel' ? namaMapel : namaGuru;
  const namaKedua = st.mode === 'mapel' ? namaGuru : namaMapel;

  // pencarian cocok pada nama mapel, nama guru, atau kode kelas
  const cocok = (e: Baris): boolean => !q || `${namaMapel(st.mode === 'mapel' ? e.utama : e.kedua)} ${namaGuru(st.mode === 'mapel' ? e.kedua : e.utama)} ${e.kelas.map((x) => x.r.kode).join(' ')}`.toLowerCase().includes(q);
  const grup = new Map<string, Baris[]>();
  for (const e of peta.values()) if (cocok(e)) grup.set(e.utama, [...(grup.get(e.utama) ?? []), e]);
  // per mapel: urutan Master Data (elemen di bawah induknya); per guru: menurut kode
  const posisi = new Map(urutInduk(p.master.mapel).map((m, i) => [m.id, i]));
  const urutan = [...grup].sort(([a], [b]) => (st.mode === 'mapel' ? (posisi.get(a) ?? 0) - (posisi.get(b) ?? 0) : namaUtama(a).localeCompare(namaUtama(b), 'id', { numeric: true })));

  const satu = ([utama, daftar]: [string, Baris[]]): string => {
    daftar.sort((a, b) => Number(a.tim) - Number(b.tim) || namaKedua(a.kedua).localeCompare(namaKedua(b.kedua), 'id', { numeric: true }));
    for (const e of daftar) e.kelas.sort((a, b) => (urut.get(a.r.id) ?? 0) - (urut.get(b.r.id) ?? 0));
    const totalJp = daftar.filter((e) => !e.tim).reduce((a, e) => a + e.kelas.filter((x) => !x.non).reduce((s, x) => s + x.jp, 0), 0);
    const nKelas = new Set(daftar.flatMap((e) => e.kelas.map((x) => x.r.id))).size;
    return daftar.map((e, i) => `<tr class="${i === 0 ? 'border-t-2 border-slate-200' : 'border-t border-slate-100'} align-top">
      ${i === 0 ? `<td class="py-1.5 pr-2 font-semibold" rowspan="${daftar.length}">${esc(namaUtama(utama))}<div class="text-[11px] font-normal text-slate-500">${nKelas} kelas${st.mode === 'guru' ? ` · ${totalJp} JP/pekan` : ''}</div></td>` : ''}
      <td class="py-1.5 pr-2">${esc(namaKedua(e.kedua))}${e.tim ? ' <span class="lencana bg-violet-100 text-violet-800">tim</span>' : ''}${e.kelas.some((x) => x.non) ? ' <span class="lencana bg-slate-200 text-slate-700">non-tatap</span>' : ''}</td>
      <td class="py-1.5 pr-2">${teksKelas(p, e.kelas)}</td>
      <td class="py-1.5 text-right font-semibold">${e.tim ? '' : e.kelas.filter((x) => !x.non).reduce((a, x) => a + x.jp, 0) || '–'}</td></tr>`).join('');
  };
  const grupUtama = (id: string): string => {
    const m = st.mode === 'mapel' ? mapel.get(id) : undefined;
    const g = st.mode === 'guru' ? guru.get(id) : undefined;
    return m ? grupUtamaMapel(p, m) : g ? grupUtamaGuru(p, g) : BELUM_DIKATEGORIKAN;
  };
  const baris = perGrup(p, urutan, ([id]) => grupUtama(id)).map((g) => `<tr><th colspan="4" class="bg-slate-100 px-1 py-1 text-left text-xs font-bold text-navy-800">${esc(g.nama)}</th></tr>${g.isi.map(satu).join('')}`).join('');

  const tingkat = [...new Set(p.master.rombel.map((r) => r.tingkat))].sort((a, b) => URUT_TINGKAT.indexOf(a) - URUT_TINGKAT.indexOf(b));
  const seg = (aktifSeg: boolean, label: string, aksi: string, v: string) => `<button data-aksi="${aksi}" data-v="${esc(v)}" aria-pressed="${aktifSeg}" class="rounded-lg border px-2 py-1 text-xs font-bold ${aktifSeg ? 'border-navy-600 bg-navy-600 text-white' : 'border-slate-300 bg-white text-slate-700'}">${label}</button>`;
  const judulKolom = st.mode === 'mapel' ? ['Mapel', 'Guru pengampu', 'Kelas'] : ['Guru', 'Mapel', 'Kelas'];
  return `<div class="kartu p-4" id="ampuan">
    <div class="flex flex-wrap items-center gap-2"><div class="text-sm font-semibold">Pengampu: siapa mengajar apa di kelas mana</div>
      <div class="ml-auto flex flex-wrap items-center gap-1.5">${seg(st.mode === 'mapel', 'Per mapel', 'ampMode', 'mapel')}${seg(st.mode === 'guru', 'Per guru', 'ampMode', 'guru')}</div></div>
    <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <input id="ampCari" class="isian !w-60" placeholder="cari mapel, guru, atau kelas (Enter)" value="${esc(st.cari)}">
      <span class="flex flex-wrap items-center gap-1">${seg(!st.tingkat, 'Semua', 'ampTingkat', '')}${tingkat.map((t) => seg(st.tingkat === t, t, 'ampTingkat', t)).join('')}</span>
      <span class="text-slate-500">${urutan.length} ${st.mode === 'mapel' ? 'mapel' : 'guru'} · sesuai beban periode yang dipilih (kelas tidak aktif tidak dihitung)</span></div>
    <div class="mt-2 overflow-auto"><table class="w-full text-sm"><thead class="text-left text-xs text-slate-500"><tr><th class="w-[22%]">${judulKolom[0]}</th><th class="w-[25%]">${judulKolom[1]}</th><th>${judulKolom[2]}</th><th class="text-right" title="Total JP tatap muka per pekan pada baris ini">Total JP</th></tr></thead>
      <tbody>${baris || '<tr><td colspan="4" class="py-3 text-slate-500">Tidak ada yang cocok.</td></tr>'}</tbody></table></div>
    <div class="mt-2 text-[11px] text-slate-500">JP = jam tatap muka per pekan per baris (guru tim tidak dihitung ulang). Mapel paralel (mis. PA) tampil per guru. Beban diubah di sub-tab Beban.</div></div>`;
}

export function klikAmpuan(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  if (d.aksi === 'ampMode') {
    st.mode = d.v === 'guru' ? 'guru' : 'mapel';
    k.gambar();
    return true;
  }
  if (d.aksi === 'ampTingkat') {
    st.tingkat = d.v ?? '';
    k.gambar();
    return true;
  }
  return false;
}

export function ubahAmpuan(k: Konteks, el: HTMLInputElement): boolean {
  if (el.id !== 'ampCari') return false;
  st.cari = el.value;
  k.gambar();
  window.setTimeout(() => {
    const i = document.getElementById('ampCari') as HTMLInputElement | null;
    i?.focus();
    i?.setSelectionRange(i.value.length, i.value.length);
  }, 0);
  return true;
}
