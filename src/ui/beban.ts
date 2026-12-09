import type { Beban } from '../model/tipe';
import { warnaMapel, esc, opsi } from './util';
import { ringkasKode, tombolPemilih } from './pemilih';
import type { Guru, Proyek } from '../model/tipe';
import { jpRombel } from '../model/jp';
import { ruangBebanEfektif } from '../model/akses';
import type { Konteks } from './konteks';
import { ubahBebanWaris, bebanUntukDiubah, hapusBebanKegiatan, jadikanTerdampak, kembalikanBeban, modelWarisan, terdampak, fokusInduk, tandaBebanInduk } from '../model/simpul';
import type { Kegiatan } from '../model/tipe';

/** Kegiatan yang sedang dikerjakan (bukan induk) di dalam proyek `p`. */
const kegiatanKonteks = (k: Konteks, p: Proyek): Kegiatan | undefined => (fokusInduk(k.ui.fokus) ? undefined : p.kalender.find((x) => x.id === k.turunan.periode?.id));

/** Mengubah satu beban; dari dalam kegiatan model warisan, beban induk diganti salinan khusus kegiatan lebih dulu. */
function ubahSatu(k: Konteks, id: string, fn: (b: Beban) => void): void {
  k.ubah((p) => {
    const nid = bebanUntukDiubah(p, kegiatanKonteks(k, p), id);
    ubahBebanWaris(p, nid, fn);
  });
}

const kodeGuruDari = (p: Proyek, ids: string[]) => ids.map((i) => p.master.guru.find((g) => g.id === i)?.kode ?? '?');
const kodeRuangDari = (p: Proyek, ids: string[]) => ids.map((i) => p.master.ruang.find((r) => r.id === i)?.kode ?? '?');

/** Pilihan guru; bila ada guru yang mendaftarkan mapel ini (atau induknya) sebagai mapel yang diampu, mereka dikelompokkan di atas. */
export function opsiGuru(p: Proyek, mapelId: string, terpilih: string, kosong?: string): string {
  const mapel = p.master.mapel.find((m) => m.id === mapelId);
  const cocok = (g: Guru) => !!g.mapelIds && (g.mapelIds.includes(mapelId) || (!!mapel?.induk && g.mapelIds.includes(mapel.induk)));
  const label = (g: Guru) => `${g.kode} · ${g.nama}`;
  const awal = kosong !== undefined ? `<option value="">${esc(kosong)}</option>` : '';
  const ampu = mapelId ? p.master.guru.filter(cocok) : [];
  if (ampu.length === 0) return awal + opsi(p.master.guru, terpilih, (g) => g.id, label);
  const lain = p.master.guru.filter((g) => !cocok(g));
  return `${awal}<optgroup label="Mengampu ${esc(mapel?.kode ?? '')}">${opsi(ampu, terpilih, (g) => g.id, label)}</optgroup><optgroup label="Guru lain">${opsi(lain, terpilih, (g) => g.id, label)}</optgroup>`;
}

/** Tanda asal beban dalam kegiatan model warisan: dari induk, diubah khusus kegiatan, atau tambahan kegiatan. */
function tandaKhusus(k: Konteks, b: Beban): string {
  const g = fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode;
  if (!g?.versiId || !modelWarisan(g)) return '';
  if (b.versiId !== g.versiId) return '<span class="lencana bg-slate-100 text-slate-500" title="Sama dengan induk. Mengubahnya di sini membuat salinan khusus kegiatan ini; induk tidak berubah.">induk</span>';
  if (b.asal) return `<span class="lencana bg-amber-100 text-amber-800">diubah</span><button class="tombol !px-2 !text-xs" data-aksi="bebanKembali" data-id="${esc(b.id)}" title="Kembalikan seperti beban induk">↺ induk</button>`;
  return '<span class="lencana bg-emerald-100 text-emerald-800" title="Beban tambahan khusus kegiatan ini">tambahan</span>';
}

/** Pecah rata: JP dibagi ke pertemuan sesedikit mungkin dengan paling banyak `maks` JP, selisih antarpertemuan paling banyak 1. */
export function pecahRata(jp: number, maks: number): number[] {
  if (jp <= 0 || maks <= 0) return [];
  const n = Math.ceil(jp / maks);
  const dasar = Math.floor(jp / n);
  const lebih = jp % n;
  return Array.from({ length: n }, (_, i) => dasar + (i < lebih ? 1 : 0));
}

/** Status pola pertemuan: dipakai penyusun hanya bila jumlahnya sama dengan JP beban. */
export function statusPola(b: Pick<Beban, 'jp' | 'pola' | 'paralel'>): { teks: string; ok: boolean } | null {
  if (!b.pola?.length) return null;
  const jumlah = b.pola.reduce((a, x) => a + x, 0);
  const rumus = `${b.pola.join(' + ')} = ${jumlah} JP`;
  if (jumlah !== b.jp) return { ok: false, teks: `${rumus}, tidak sama dengan ${b.jp} JP beban: pola diabaikan penyusun.` };
  if (b.paralel) return { ok: false, teks: `${rumus}. Beban ini kelompok paralel (${b.paralel}): kelompoknya disusun bersama, pola diabaikan.` };
  return { ok: true, teks: `${rumus} ✓ ${b.pola.length} pertemuan; penyusun menaruh tiap pertemuan sebagai satu blok dan mengusahakan di hari berbeda.` };
}

/** Pola yang sudah dipakai beban lain dengan JP yang sama (semua periode), paling sering dulu.
 *  Hanya pola sah (jumlah = JP). Urutan angka dipertahankan seperti diketik pemakainya. */
export function polaTerpakai(p: Proyek, b: Pick<Beban, 'id' | 'jp'>): { pola: number[]; jumlah: number; mapel: string[] }[] {
  const peta = new Map<string, { pola: number[]; jumlah: number; mapel: Set<string> }>();
  for (const x of p.beban) {
    if (x.id === b.id || !x.pola?.length || x.jp !== b.jp) continue;
    if (x.pola.reduce((s, n) => s + n, 0) !== x.jp) continue;
    const kunci = x.pola.join(',');
    const e = peta.get(kunci) ?? { pola: [...x.pola], jumlah: 0, mapel: new Set<string>() };
    e.jumlah++;
    e.mapel.add(p.master.mapel.find((m) => m.id === x.mapelId)?.kode ?? '?');
    peta.set(kunci, e);
  }
  return [...peta.values()]
    .sort((a, c) => c.jumlah - a.jumlah || a.pola.length - c.pola.length)
    .map((e) => ({ pola: e.pola, jumlah: e.jumlah, mapel: [...e.mapel].sort() }));
}

function editorPola(p: Proyek, b: Beban): string {
  const st = statusPola(b);
  const kini = (b.pola ?? []).join(',');
  const dipakai = polaTerpakai(p, b).filter((x) => x.pola.join(',') !== kini).slice(0, 8);
  const sudah = new Set<string>([kini, ...dipakai.map((x) => x.pola.join(','))]);
  const tombolDipakai = dipakai.map((x) => `<button class="tombol !px-2 !py-0 !text-[11px] !border-navy-600/40" data-aksi="bebanPola" data-id="${esc(b.id)}" data-pola="${x.pola.join(',')}" title="Sudah dipakai ${x.jumlah} beban ${b.jp} JP lain (${esc(x.mapel.join(', '))})">${x.pola.join('+')} <span class="text-slate-400">×${x.jumlah}</span></button>`).join('');
  const cepat = [2, 3, 4, 5, 6].filter((m) => m < b.jp).map((m) => pecahRata(b.jp, m)).filter((pola) => {
    const k = pola.join(',');
    if (sudah.has(k)) return false;
    sudah.add(k);
    return true;
  }).map((pola) => {
    const m = Math.max(...pola);
    return `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="bebanPola" data-id="${esc(b.id)}" data-pola="${pola.join(',')}" title="Pecah rata, paling banyak ${m} JP per pertemuan">${pola.join('+')}</button>`;
  }).join('');
  return `<label class="block">Pola pertemuan (pecah JP), mis. 5+5+7 atau 4,4,4,5<input class="isian mt-1 w-full" placeholder="kosong = dipecah otomatis" value="${esc((b.pola ?? []).join(' + '))}" data-aksi="bf" data-f="pola" data-id="${esc(b.id)}"></label>
    ${st ? `<div class="mt-1 rounded px-2 py-1 text-[11px] ${st.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}">${esc(st.teks)}</div>` : `<div class="mt-1 text-[11px] text-slate-500">Kosong: penyusun memecah sendiri${b.jp >= 8 ? '; dengan Hari kejuruan utuh, mapel kejuruan dipecah per hari penuh' : ''}.</div>`}
    ${tombolDipakai ? `<div class="mt-1 flex flex-wrap items-center gap-1 text-[11px]">Sudah dipakai: ${tombolDipakai}</div>` : ''}
    ${b.jp > 2 ? `<div class="mt-1 flex flex-wrap items-center gap-1 text-[11px]">${cepat ? `Pecah rata: ${cepat}` : ''}${b.pola?.length ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="bebanPola" data-id="${esc(b.id)}" data-pola="" title="Kembali dipecah otomatis">Hapus pola</button>` : ''}</div>` : ''}`;
}

function barisBeban(k: Konteks, b: Beban): string {
  const p = k.p;
  const terjadwal = k.turunan.slots.filter((s) => s.bebanId === b.id).length;
  const persen = b.jp === 0 ? 100 : Math.min(100, Math.round((terjadwal / b.jp) * 100));
  const mapelKode = p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?';
  const w = warnaMapel(mapelKode);
  const status = b.nonTatapMuka ? 'non-tatap-muka' : `${terjadwal}/${b.jp}`;
  const warnaBar = b.nonTatapMuka ? 'bg-slate-300' : terjadwal === b.jp ? 'bg-emerald-500' : terjadwal > b.jp ? 'bg-red-500' : 'bg-amber-400';
  const buka = k.ui.bebanTerbuka.has(b.id);
  const ruangEf = buka ? ruangBebanEfektif(p, k.turunan.semester, fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode, b) : { prioritas: [], larang: [] };
  const lanjut = buka
    ? `<div class="mt-2 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3">
        <div class="text-xs text-slate-600 sm:col-span-2 lg:col-span-3">${editorPola(p, b)}</div>
        <div class="text-xs text-slate-600">Guru tim teaching<div class="mt-1">${tombolPemilih('bebanTim', b.id, ringkasKode(kodeGuruDari(p, b.timGuruIds), 'guru'), 'Pilih guru…', 'w-full')}</div></div>
        <label class="text-xs text-slate-600">Kelompok paralel<input class="isian mt-1 w-full" placeholder="mis. PA" value="${esc(b.paralel ?? '')}" data-aksi="bf" data-f="paralel" data-id="${esc(b.id)}"></label>
        <div class="text-xs text-slate-600">Ruang prioritas (urut)<div class="mt-1">${tombolPemilih('bebanPrio', b.id, kodeRuangDari(p, ruangEf.prioritas).join(' › '), 'Semua yang diperbolehkan', 'w-full')}</div></div>
        <div class="text-xs text-slate-600">Ruang terlarang<div class="mt-1">${tombolPemilih('bebanLarang', b.id, ringkasKode(kodeRuangDari(p, ruangEf.larang), 'ruang'), 'Tidak ada', 'w-full')}</div></div>
        <div class="text-[11px] text-slate-500 sm:col-span-2 lg:col-span-3">Ruang prioritas dan terlarang disimpan sebagai aturan mapel (kelas + mapel) di Akses ruang periode ini; terlihat juga di tab Ruang.</div>
        <label class="flex items-end gap-2 pb-1 text-xs text-slate-600"><input type="checkbox" ${b.nonTatapMuka ? 'checked' : ''} data-aksi="bf" data-f="ntm" data-id="${esc(b.id)}"> Non-tatap-muka (mis. pembimbing PKL)</label></div>`
    : '';
  return `<div class="rounded-lg border border-slate-200 p-2" style="border-left:4px solid ${w.garis}">
    <div class="flex flex-wrap items-center gap-2">
      <select class="isian min-w-40 flex-1" data-aksi="bf" data-f="mapelId" data-id="${esc(b.id)}">${opsi(p.master.mapel, b.mapelId, (m) => m.id, (m) => `${m.induk ? '   ↳ ' : ''}${m.kode} · ${m.nama}`)}</select>
      <select class="isian min-w-36" data-aksi="bf" data-f="guruId" data-id="${esc(b.id)}">${opsiGuru(p, b.mapelId, b.guruId)}</select>
      <label class="text-xs text-slate-500">JP <input type="number" min="0" class="isian w-14" value="${b.jp}" data-aksi="bf" data-f="jp" data-id="${esc(b.id)}"></label>
      <div class="w-28"><div class="h-2 overflow-hidden rounded-full bg-slate-200"><div class="h-full ${warnaBar}" style="width:${persen}%"></div></div><div class="mt-0.5 text-[11px] text-slate-500">${status}${b.paralel ? ` · ${esc(b.paralel)}` : ''}</div></div>
      ${b.pola?.length ? `<button class="lencana ${statusPola(b)?.ok ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}" data-aksi="bebanBuka" data-id="${esc(b.id)}" title="${esc(statusPola(b)?.teks ?? '')}">${esc(b.pola.join('+'))}</button>` : ''}
      ${tandaKhusus(k, b)}<button class="tombol !px-2" data-aksi="bebanBuka" data-id="${esc(b.id)}" title="Pengaturan lanjutan">${buka ? '▲' : '⚙'}</button>
      <button class="tombol !px-2 !text-red-600" data-aksi="bebanHapus" data-id="${esc(b.id)}" title="Hapus beban">✕</button></div>${lanjut}</div>`;
}

/** Navigasi rombel yang ringkas: satu baris per tingkat (X, XI, XII), chip kecil per rombel, plus panah ◀ ▶ untuk berpindah rombel. */
function tabRombel(k: Konteks, aktif: string): string {
  const p = k.p;
  const urutJurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const urut = (['X', 'XI', 'XII'] as const).flatMap((t) => urutJurusan.flatMap((j) => p.master.rombel.filter((r) => r.tingkat === t && r.jurusan === j)));
  const idx = urut.findIndex((r) => r.id === aktif);
  const chip = (r: (typeof p.master.rombel)[number]) => {
    const total = jpRombel(k.turunan.beban.filter((b) => b.rombelId === r.id));
    const tdkAktif = k.turunan.rombelTidakAktif.has(r.id);
    const pilih = r.id === aktif;
    const g = fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode;
    const khusus = !!g && modelWarisan(g) && terdampak(g, r.id) && !tdkAktif;
    return `<button data-aksi="bebanTab" data-id="${esc(r.id)}" class="shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium ${khusus ? 'underline decoration-amber-500 decoration-2 underline-offset-2' : ''} ${pilih ? 'border-navy-600 bg-navy-600 text-white' : `border-slate-200 bg-slate-50 hover:bg-slate-100 ${tdkAktif ? 'text-slate-400' : 'text-slate-700'}`}" title="${esc(r.kode)} · ${total} JP${tdkAktif ? ' · tidak aktif' : ''}${khusus ? ' · beban/jadwal khusus kegiatan ini' : ''}">${esc(String(r.nomor))}</button>`;
  };
  const baris = (['X', 'XI', 'XII'] as const)
    .map((tingkat) => {
      const grup = urutJurusan
        .map((j) => ({ j, daftar: p.master.rombel.filter((r) => r.tingkat === tingkat && r.jurusan === j) }))
        .filter((x) => x.daftar.length)
        .map(({ j, daftar }) => `<div class="flex shrink-0 items-center gap-1"><span class="text-[10px] font-semibold text-slate-400">${esc(j)}</span>${daftar.map(chip).join('')}</div>`)
        .join('<span class="shrink-0 text-slate-200">|</span>');
      return grup ? `<div class="flex items-center gap-2"><span class="w-7 shrink-0 text-[11px] font-bold text-slate-500">${tingkat}</span><div class="flex items-center gap-2 overflow-x-auto pb-0.5">${grup}</div></div>` : '';
    })
    .join('');
  const r = urut[idx];
  const sebelum = idx > 0 ? urut[idx - 1] : undefined;
  const sesudah = idx >= 0 && idx < urut.length - 1 ? urut[idx + 1] : undefined;
  const panah = (arah: -1 | 1, tujuan: typeof r | undefined, simbol: string) =>
    `<button class="tombol !px-2" data-aksi="bebanGeser" data-arah="${arah}" ${tujuan ? `title="${esc(tujuan.kode)}"` : 'disabled'}>${simbol}</button>`;
  return `<div class="kartu mb-3 p-2.5"><div class="mb-2 flex items-center gap-2">${panah(-1, sebelum, '◀')}<span class="min-w-24 text-center text-sm font-semibold">${r ? esc(r.kode) : '—'}</span>${panah(1, sesudah, '▶')}<span class="text-[11px] text-slate-400">klik nomor rombel atau gunakan panah</span></div>
    <div class="space-y-1">${baris}</div></div>`;
}

export function renderBeban(k: Konteks): string {
  const p = k.p;
  const aktif = p.master.rombel.some((r) => r.id === k.ui.bebanRombel) ? k.ui.bebanRombel : (p.master.rombel[0]?.id ?? '');
  const r = p.master.rombel.find((x) => x.id === aktif);
  const kartu = !r
    ? ''
    : (() => {
        const daftar = k.turunan.beban.filter((b) => b.rombelId === r.id);
        const total = jpRombel(daftar);
        const jadi = daftar.filter((b) => !b.nonTatapMuka).reduce((a, b) => a + Math.min(b.jp, k.turunan.slots.filter((s) => s.bebanId === b.id).length), 0);
        const ket = r.jpButuh !== undefined ? ` · data sumber: ${r.jpButuh} JP${r.jpButuh !== total ? ` <span class="text-red-600">(selisih ${total - r.jpButuh >= 0 ? '+' : ''}${total - r.jpButuh})</span>` : ''}` : '';
        const nonaktif = k.turunan.rombelTidakAktif.has(r.id) ? ' <span class="lencana bg-amber-100 text-amber-800">tidak aktif pada tanggal acuan (mis. PKL)</span>' : '';
        return `<div class="kartu p-3"><div class="mb-2 flex flex-wrap items-baseline gap-2"><h3 class="text-base font-semibold">${esc(r.kode)}</h3>
        <span class="text-sm text-slate-500">Beban ${total} JP · terjadwal ${jadi}${ket}</span>${nonaktif}</div>
        <div class="space-y-2">${daftar.map((b) => barisBeban(k, b)).join('') || '<div class="text-sm text-slate-500">Belum ada beban.</div>'}</div>
        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3" data-form="${esc(r.id)}">
          <select class="isian min-w-40 flex-1" data-nb="mapel">${opsi(p.master.mapel, '', (m) => m.id, (m) => `${m.induk ? '   ↳ ' : ''}${m.kode} · ${m.nama}`, '— pilih mapel —')}</select>
          <select class="isian min-w-36" data-nb="guru">${opsiGuru(p, '', '', '— pilih guru —')}</select>
          <label class="text-xs text-slate-500">JP <input type="number" min="0" value="2" class="isian w-14" data-nb="jp"></label>
          <button class="tombol-utama" data-aksi="bebanTambah" data-rombel="${esc(r.id)}">+ Tambah beban</button></div></div>`;
      })();

  const guruRekap = p.master.guru
    .map((g) => {
      const milik = k.turunan.beban.filter((b) => b.guruId === g.id || b.timGuruIds.includes(g.id));
      const tatap = milik.filter((b) => !b.nonTatapMuka).reduce((a, b) => a + b.jp, 0);
      const non = milik.filter((b) => b.nonTatapMuka).reduce((a, b) => a + b.jp, 0);
      return { g, tatap, non, rombel: new Set(milik.map((b) => b.rombelId)).size };
    })
    .filter((x) => x.tatap + x.non > 0);

  const g = fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode;
  let infoVersi = '';
  if (g?.versiId && modelWarisan(g) && r) {
    const tdk = k.turunan.rombelTidakAktif.has(r.id);
    const khususR = p.beban.filter((b) => b.versiId === g.versiId && b.rombelId === r.id);
    const dihapus = khususR.filter((b) => b.dihapus);
    const ket = tdk
      ? `<b>${esc(r.kode)}</b> tidak aktif pada kegiatan ini; bebannya tidak dipakai.`
      : terdampak(g, r.id)
        ? `<b>${esc(r.kode)}</b> punya beban khusus kegiatan ini: ${khususR.filter((b) => b.asal && !b.dihapus).length} diubah, ${khususR.filter((b) => !b.asal).length} tambahan, ${dihapus.length} tidak dipakai. Beban lain tetap mengikuti induk.`
        : `<b>${esc(r.kode)}</b> ikut induk: beban di bawah sama dengan jadwal reguler. Mengubah, menambah, atau menghapus di sini membuat salinan khusus kegiatan ini; induk tidak berubah.`;
    const pulih = dihapus.length
      ? `<div class="mt-1.5 flex flex-wrap items-center gap-1.5">Tidak dipakai: ${dihapus.map((b) => `<button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="bebanKembali" data-id="${esc(b.id)}" title="Pakai lagi seperti induk">↺ ${esc(p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?')} · ${esc(p.master.guru.find((x) => x.id === b.guruId)?.kode ?? '?')}</button>`).join('')}</div>`
      : '';
    infoVersi = `<div class="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">Beban pada kegiatan <b>${esc(g.nama)}</b>. ${ket}${pulih}</div>`;
  } else if (g?.versiId && p.beban.some((b) => b.versiId === g.versiId)) {
    infoVersi = `<div class="mb-3 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">Beban untuk jadwal <b>${esc(k.turunan.versi?.nama ?? '—')}</b> (data lama: salinan lengkap). Ubah ke model “ikut induk” di sub-tab Info agar kelas yang sama dengan induk tidak perlu diurus dua kali.</div>`;
  } else if (fokusInduk(k.ui.fokus) || !g) {
    infoVersi = '<div class="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">Beban induk (jadwal reguler semester). Kegiatan yang belum mengubah beban sebuah kelas ikut memakai perubahan di sini.</div>';
  }
  return `<div class="mb-2 text-lg font-semibold">Beban mengajar</div>${infoVersi}${tabRombel(k, aktif)}
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,1fr)_300px]"><div class="min-w-0 space-y-3">${kartu || '<div class="kartu p-6 text-center text-sm text-slate-500">Belum ada rombel. Tambahkan di Master Data.</div>'}</div>
    <aside class="kartu h-fit min-w-0 p-3"><div class="mb-2 text-sm font-semibold">Rekap JP per guru</div>
      <table class="w-full text-sm"><thead class="text-left text-xs text-slate-500"><tr><th>Guru</th><th class="text-right">JP</th><th class="text-right">Non-tatap</th><th class="text-right">Rombel</th></tr></thead>
      <tbody>${guruRekap.map((x) => `<tr class="border-t border-slate-100"><td class="py-1">${esc(x.g.kode)} · ${esc(x.g.nama)}</td><td class="text-right font-semibold">${x.tatap}</td><td class="text-right text-slate-500">${x.non || ''}</td><td class="text-right text-slate-500">${x.rombel}</td></tr>`).join('') || '<tr><td colspan="4" class="py-2 text-slate-500">Belum ada.</td></tr>'}</tbody></table></aside></div>`;
}

export function klikBeban(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  if (d.aksi === 'bebanTab') {
    k.ui.bebanRombel = d.id ?? '';
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanGeser') {
    const jur = [...new Set(k.p.master.rombel.map((r) => r.jurusan))];
    const urut = (['X', 'XI', 'XII'] as const).flatMap((t) => jur.flatMap((j) => k.p.master.rombel.filter((r) => r.tingkat === t && r.jurusan === j)));
    const i = urut.findIndex((r) => r.id === k.ui.bebanRombel);
    const tujuan = urut[Math.max(0, Math.min(urut.length - 1, (i < 0 ? 0 : i) + Number(d.arah ?? 0)))];
    if (tujuan) k.ui.bebanRombel = tujuan.id;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanPola') {
    const angka = (d.pola ?? '').split(',').filter(Boolean).map(Number);
    ubahSatu(k, d.id ?? '', (x) => {
      if (angka.length) x.pola = angka;
      else delete x.pola;
    });
    return true;
  }
  if (d.aksi === 'bebanBuka') {
    const s = k.ui.bebanTerbuka;
    if (s.has(d.id ?? '')) s.delete(d.id ?? '');
    else s.add(d.id ?? '');
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanHapus') {
    const b = k.p.beban.find((x) => x.id === d.id);
    if (!b) return true;
    const n = k.turunan.slots.filter((s) => s.bebanId === b.id).length;
    if (n > 0 && !confirm(`Beban ini sudah terjadwal ${n} slot. Hapus beban beserta slotnya?`)) return true;
    k.ubah((p) => {
      const g = kegiatanKonteks(k, p);
      if (g && modelWarisan(g)) return hapusBebanKegiatan(p, g, b.id);
      p.beban = p.beban.filter((x) => x.id !== b.id);
      for (const v of p.versi) v.slots = v.slots.filter((s) => s.bebanId !== b.id);
    });
    return true;
  }
  if (d.aksi === 'bebanKembali') {
    k.ubah((p) => {
      const g = kegiatanKonteks(k, p);
      if (g) kembalikanBeban(p, g, d.id ?? '');
    });
    return true;
  }
  if (d.aksi === 'bebanTambah') {
    const f = el.closest<HTMLElement>('[data-form]');
    const mapelId = f?.querySelector<HTMLSelectElement>('[data-nb=mapel]')?.value ?? '';
    const guruId = f?.querySelector<HTMLSelectElement>('[data-nb=guru]')?.value ?? '';
    const jp = Number(f?.querySelector<HTMLInputElement>('[data-nb=jp]')?.value ?? 0);
    if (!mapelId || !guruId) {
      k.lapor('Pilih mapel dan guru dulu.');
      return true;
    }
    if (!Number.isInteger(jp) || jp < 0) {
      k.lapor('JP harus bilangan bulat 0 atau lebih.');
      return true;
    }
    k.ubah((p) => {
      const g = kegiatanKonteks(k, p);
      const rombelId = d.rombel ?? '';
      // di dalam kegiatan: beban tambahan khusus kegiatan itu (rombelnya menjadi terdampak); di induk: beban induk
      const versiId = g?.versiId && (modelWarisan(g) || p.beban.some((b) => b.versiId)) ? g.versiId : g ? undefined : tandaBebanInduk(p, (p.semesters ?? []).find((s) => s.id === k.turunan.semester?.id));
      if (g && modelWarisan(g)) jadikanTerdampak(p, g, rombelId);
      p.beban.push({ id: `b${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, rombelId, mapelId, guruId, jp, timGuruIds: [], ruangPrioritas: [], ruangTerlarang: [], ...(versiId ? { versiId } : {}) });
    });
    return true;
  }
  return false;
}

export function ubahBeban(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const d = el.dataset;
  if (d.nb === 'mapel') {
    // memilih mapel: guru yang mengampu mapel itu dikelompokkan di atas
    const guru = el.closest<HTMLElement>('[data-form]')?.querySelector<HTMLSelectElement>('[data-nb=guru]');
    if (guru) guru.innerHTML = opsiGuru(k.p, el.value, guru.value, '— pilih guru —');
    return true;
  }
  if (d.aksi !== 'bf') return false;
  const b = k.p.beban.find((x) => x.id === d.id);
  if (!b) return true;
  const tolak = (pesan: string) => {
    k.lapor(pesan);
    k.gambar();
    return true;
  };
  const f = d.f;
  if (f === 'jp') {
    const n = Number(el.value);
    if (!Number.isInteger(n) || n < 0) return tolak('JP harus bilangan bulat 0 atau lebih.');
    ubahSatu(k, b.id, (x) => void (x.jp = n));
  } else if (f === 'mapelId' || f === 'guruId') {
    ubahSatu(k, b.id, (x) => void (x[f] = el.value));
  } else if (f === 'pola') {
    const angka = el.value.split(/[,+\s]+/).filter(Boolean).map(Number);
    if (angka.some((n) => !Number.isInteger(n) || n < 1)) return tolak('Pola harus berupa bilangan bulat dipisah + atau koma, mis. 5+5+7.');
    ubahSatu(k, b.id, (x) => {
      if (angka.length) x.pola = angka;
      else delete x.pola;
    });
  } else if (f === 'paralel') {
    const v = el.value.trim();
    ubahSatu(k, b.id, (x) => {
      if (v) x.paralel = v;
      else delete x.paralel;
    });
  } else if (f === 'ntm') {
    ubahSatu(k, b.id, (x) => {
      if (el.checked) x.nonTatapMuka = true;
      else delete x.nonTatapMuka;
    });
  }
  return true;
}
