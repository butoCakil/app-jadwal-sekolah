import { BELUM_DIKATEGORIKAN } from '../model/kategoriMapel';
import { grupUtamaGuru, perGrup } from '../model/kategoriGuru';
import { namaKelas } from './namaKelas';
import type { Beban, Proyek, Semester } from '../model/tipe';
import { bebanInduk, daftarSemester, tandaBebanInduk, ubahBebanWaris } from '../model/simpul';
import { jpRombel } from '../model/jp';
import type { Konteks } from './konteks';
import { opsiGuru, opsiMapel } from './beban';
import { esc, idBaru, opsi } from './util';

/**
 * Master Data > Penugasan: siapa mengajar apa di kelas mana (guru × kelas × mapel × JP) untuk satu semester. Sumbernya beban jadwal induk,
 * jadi sama dengan tab Beban & JP, hanya disusun menurut guru atau kelas. Mengganti guru di sini ikut ke salinan beban kegiatan yang
 * belum diubah gurunya (lihat `ubahBebanWaris`), sehingga jadwal kegiatan langsung mengikuti.
 */
const st = { sem: '', lihat: 'guru' as 'guru' | 'kelas', cari: '' };

const semesterDipilih = (p: Proyek): Semester | undefined => daftarSemester(p).find((s) => s.id === st.sem) ?? daftarSemester(p)[0];
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function renderPenugasan(k: Konteks): string {
  const p = k.p;
  const sem = semesterDipilih(p);
  const semua = bebanInduk(p, sem).filter((b) => !b.dihapus);
  const guru = new Map(p.master.guru.map((g) => [g.id, g]));
  const rombel = new Map(p.master.rombel.map((r) => [r.id, r]));
  const mapel = new Map(p.master.mapel.map((m) => [m.id, m]));
  const cari = norm(st.cari);
  const cocok = (b: Beban): boolean => {
    if (!cari) return true;
    const g = guru.get(b.guruId);
    return [g?.kode, g?.nama, rombel.get(b.rombelId)?.kode, mapel.get(b.mapelId)?.kode, mapel.get(b.mapelId)?.nama].some((x) => x && norm(x).includes(cari));
  };
  const daftar = semua.filter(cocok);
  const baris = (b: Beban, tampil: 'guru' | 'kelas'): string => {
    const r = rombel.get(b.rombelId);
    const m = mapel.get(b.mapelId);
    const tim = b.timGuruIds.map((i) => guru.get(i)?.kode ?? '?').join('+');
    const kiri = tampil === 'guru' ? `<span class="w-24 shrink-0 font-semibold">${namaKelas(p, r?.kode ?? '?')}</span><span class="w-20 shrink-0 font-mono text-xs">${esc(m?.kode ?? '?')}</span>` : `<span class="w-20 shrink-0 font-mono text-xs">${esc(m?.kode ?? '?')}</span><span class="min-w-0 flex-1 truncate text-xs text-slate-500 sm:max-w-48">${esc(m?.nama ?? '')}</span>`;
    return `<div class="flex flex-wrap items-center gap-2 border-t border-slate-100 py-1 text-sm first:border-0">${kiri}
      <select class="isian !w-auto !py-0.5 text-xs" data-aksi="pnGuru" data-id="${esc(b.id)}">${opsiGuru(p, b.mapelId, b.guruId)}</select>
      <input class="isian !w-16 !py-0.5 text-xs" type="number" min="0" max="20" value="${b.jp}" data-aksi="pnJp" data-id="${esc(b.id)}" title="JP per pekan">
      <span class="text-xs text-slate-400">JP${tim ? ` · tim ${esc(tim)}` : ''}${b.nonTatapMuka ? ' · non tatap muka' : ''}</span></div>`;
  };
  let isi = '';
  if (st.lihat === 'guru') {
    const per = new Map<string, Beban[]>();
    for (const b of daftar) per.set(b.guruId, [...(per.get(b.guruId) ?? []), b]);
    const urut = [...per].sort((a, b) => (guru.get(a[0])?.nama ?? '').localeCompare(guru.get(b[0])?.nama ?? ''));
    const kartuGuru = ([gid, l]: [string, Beban[]]): string => {
        const rb = [...l].sort((a, b) => (rombel.get(a.rombelId)?.kode ?? '').localeCompare(rombel.get(b.rombelId)?.kode ?? '') || (mapel.get(a.mapelId)?.kode ?? '').localeCompare(mapel.get(b.mapelId)?.kode ?? ''));
        const jp = l.filter((x) => !x.nonTatapMuka).reduce((a, x) => a + x.jp, 0);
        const kelas = [...new Set(l.map((x) => rombel.get(x.rombelId)?.kode ?? '?'))];
        return `<details class="rounded-lg border border-slate-200" ${cari ? 'open' : ''}><summary class="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-sm"><b>${esc(guru.get(gid)?.kode ?? '?')}</b><span class="min-w-0 flex-1 truncate text-slate-600">${esc(guru.get(gid)?.nama ?? '')}</span><span class="lencana bg-slate-100 text-slate-700">${jp} JP</span><span class="text-xs text-slate-500">${kelas.length} kelas</span></summary>
          <div class="px-3 pb-2">${rb.map((b) => baris(b, 'guru')).join('')}</div></details>`;
    };
    isi = perGrup(p, urut, ([gid]) => { const g = guru.get(gid); return g ? grupUtamaGuru(p, g) : BELUM_DIKATEGORIKAN; })
      .map((g) => `<div class="pt-1 text-xs font-bold text-navy-800">${esc(g.nama)} <span class="font-normal text-slate-500">${g.isi.length} guru</span></div>${g.isi.map(kartuGuru).join('')}`)
      .join('');
    const tanpa = p.master.guru.filter((g) => !per.has(g.id) && !cari).length;
    if (tanpa) isi += `<div class="text-xs text-slate-500">${tanpa} guru di master belum punya penugasan pada semester ini.</div>`;
  } else {
    const per = new Map<string, Beban[]>();
    for (const b of daftar) per.set(b.rombelId, [...(per.get(b.rombelId) ?? []), b]);
    isi = p.master.rombel
      .filter((r) => per.has(r.id))
      .map((r) => {
        const l = (per.get(r.id) ?? []).sort((a, b) => (mapel.get(a.mapelId)?.kode ?? '').localeCompare(mapel.get(b.mapelId)?.kode ?? ''));
        return `<details class="rounded-lg border border-slate-200" ${cari ? 'open' : ''}><summary class="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-sm"><b>${namaKelas(p, r.kode)}</b><span class="lencana bg-slate-100 text-slate-700">${jpRombel(l)} JP</span><span class="text-xs text-slate-500">${l.length} mapel</span></summary>
          <div class="px-3 pb-2">${l.map((b) => baris(b, 'kelas')).join('')}</div></details>`;
      })
      .join('');
  }
  const segmen = (v: 'guru' | 'kelas', label: string) => `<button class="rounded-md px-2 py-0.5 font-medium ${st.lihat === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}" data-aksi="pnLihat" data-v="${v}">${label}</button>`;
  return `<div class="kartu p-3"><h3 class="text-base font-semibold">Penugasan guru × kelas</h3>
    <div class="mb-2 text-xs text-slate-500">Siapa mengajar mapel apa di kelas mana pada jadwal induk semester. Sama dengan tab Beban &amp; JP di Periode &amp; Jadwal, disusun menurut guru atau kelas. Mengganti guru di sini ikut ke jadwal kegiatan yang belum diubah khusus (misalnya ASAS), tanpa susun otomatis ulang.</div>
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <select class="isian !w-auto" data-aksi="pnSem">${opsi(daftarSemester(p), sem?.id ?? '', (s) => s.id, (s) => s.nama)}</select>
      <div class="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">${segmen('guru', 'Per guru')}${segmen('kelas', 'Per kelas')}</div>
      <input class="isian !w-48" placeholder="Cari guru, kelas, mapel…" value="${esc(st.cari)}" data-aksi="pnCari">
      <span class="text-xs text-slate-500">${daftar.length} dari ${semua.length} penugasan</span></div>
    <div class="space-y-2">${isi || '<div class="text-sm text-slate-500">Tidak ada penugasan yang cocok.</div>'}</div>
    <details class="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3" data-form><summary class="cursor-pointer text-sm font-semibold">+ Tambah penugasan</summary>
      <div class="mt-2 flex flex-wrap items-end gap-2 text-xs">
        <label>Kelas<br><select class="isian" data-pn="rombel">${opsi(p.master.rombel, '', (r) => r.id, (r) => r.kode)}</select></label>
        <label>Mapel<br><select class="isian" data-pn="mapel" data-aksi="pnMapel"><option value="">— pilih —</option>${opsiMapel(p, '', (m) => `${m.kode} · ${m.nama}`)}</select></label>
        <label>Guru<br><select class="isian" data-pn="guru">${opsiGuru(p, '', '', '— pilih guru —')}</select></label>
        <label>JP<br><input class="isian !w-16" type="number" min="0" max="20" value="2" data-pn="jp"></label>
        <button class="tombol-utama !py-1" data-aksi="pnTambah">Tambah</button></div></details></div>`;
}

export function klikPenugasan(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  if (d.aksi === 'pnLihat') {
    st.lihat = d.v === 'kelas' ? 'kelas' : 'guru';
    k.gambar();
    return true;
  }
  if (d.aksi === 'pnTambah') {
    const f = el.closest<HTMLElement>('[data-form]');
    const nilai = (n: string) => f?.querySelector<HTMLSelectElement | HTMLInputElement>(`[data-pn=${n}]`)?.value ?? '';
    const [rombelId, mapelId, guruId, jp] = [nilai('rombel'), nilai('mapel'), nilai('guru'), Number(nilai('jp'))];
    if (!rombelId || !mapelId || !guruId) {
      k.lapor('Pilih kelas, mapel, dan guru dulu.');
      return true;
    }
    if (!Number.isInteger(jp) || jp < 0 || jp > 20) {
      k.lapor('JP harus bilangan bulat 0 sampai 20.');
      return true;
    }
    const sem = semesterDipilih(k.p);
    if (bebanInduk(k.p, sem).some((b) => !b.dihapus && b.rombelId === rombelId && b.mapelId === mapelId && b.guruId === guruId)) {
      k.lapor('Penugasan itu sudah ada; ubah JP-nya di daftar.');
      return true;
    }
    k.ubah((p) => {
      const versiId = tandaBebanInduk(p, (p.semesters ?? []).find((s) => s.id === sem?.id));
      p.beban.push({ id: idBaru('b'), rombelId, mapelId, guruId, jp, timGuruIds: [], ruangPrioritas: [], ruangTerlarang: [], ...(versiId ? { versiId } : {}) });
    });
    return true;
  }
  return false;
}

export function ubahPenugasan(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const d = el.dataset;
  if (d.aksi === 'pnMapel') {
    const guru = el.closest<HTMLElement>('[data-form]')?.querySelector<HTMLSelectElement>('[data-pn=guru]');
    if (guru) guru.innerHTML = opsiGuru(k.p, el.value, guru.value, '— pilih guru —');
    return true;
  }
  if (d.aksi === 'pnSem') {
    st.sem = el.value;
    k.gambar();
    return true;
  }
  if (d.aksi === 'pnCari') {
    st.cari = el.value;
    k.gambar();
    return true;
  }
  if (d.aksi === 'pnGuru') {
    if (!el.value) return true;
    k.ubah((p) => void ubahBebanWaris(p, d.id ?? '', (b) => void (b.guruId = el.value)));
    return true;
  }
  if (d.aksi === 'pnJp') {
    const jp = Number(el.value);
    if (!Number.isInteger(jp) || jp < 0 || jp > 20) {
      k.lapor('JP harus bilangan bulat 0 sampai 20.');
      k.gambar();
      return true;
    }
    k.ubah((p) =>
      ubahBebanWaris(p, d.id ?? '', (b) => {
        b.jp = jp;
        if (b.pola && b.pola.reduce((a, n) => a + n, 0) !== jp) delete b.pola;
      }),
    );
    return true;
  }
  return false;
}
