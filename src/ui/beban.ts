import { BELUM_DIKATEGORIKAN } from '../model/kategoriMapel';
import { grupUtamaGuru, grupUtamaMapel, optgroupGrup, perGrup, urutInduk } from '../model/kategoriGuru';
import { gayaKelas, namaKelas } from './namaKelas';
import type { Beban, Mapel } from '../model/tipe';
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
  if (ampu.length === 0) return awal + optgroupGrup(p, p.master.guru, (g) => grupUtamaGuru(p, g), (isi) => opsi(isi, terpilih, (g) => g.id, label), esc);
  const lain = p.master.guru.filter((g) => !cocok(g));
  return `${awal}<optgroup label="Mengampu ${esc(mapel?.kode ?? '')}">${opsi(ampu, terpilih, (g) => g.id, label)}</optgroup><optgroup label="Guru lain">${opsi(lain, terpilih, (g) => g.id, label)}</optgroup>`;
}

/** Pilihan mapel dikelompokkan menurut kategori. */
export const opsiMapel = (p: Proyek, terpilih: string, label: (m: Mapel) => string): string =>
  optgroupGrup(p, urutInduk(p.master.mapel), (m) => grupUtamaMapel(p, m), (isi) => opsi(isi, terpilih, (m) => m.id, label), esc);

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

/** Kolom tabel beban (lebar tetap agar semua baris sejajar). */
const KOLOM_BEBAN = 'grid-template-columns:4px minmax(150px,1.4fr) minmax(140px,1fr) 56px 128px 104px minmax(70px,auto) 34px';

/** Beban di konteks yang sama (periode ini) dengan mapel dan JP sama, untuk "terapkan pola ke semua". */
function bebanSerupa(k: Konteks, b: Beban): Beban[] {
  return k.turunan.beban.filter((x) => x.mapelId === b.mapelId && x.jp === b.jp && !x.paralel);
}

function popPola(k: Konteks, b: Beban): string {
  const serupa = bebanSerupa(k, b).filter((x) => x.id !== b.id);
  const mapelKode = k.p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?';
  const sama = (x: Beban) => (x.pola ?? []).join(',') === (b.pola ?? []).join(',');
  const beda = serupa.filter((x) => !sama(x));
  const terapkan = fokusInduk(k.ui.fokus) && b.pola?.length && statusPola(b)?.ok && serupa.length
    ? `<div class="mt-2 border-t border-slate-100 pt-2 text-[11px]">${beda.length
        ? `<button class="tombol !px-2 !py-0.5 !text-[11px]" data-aksi="bebanPolaSemua" data-id="${esc(b.id)}" title="${esc(beda.map((x) => k.p.master.rombel.find((r) => r.id === x.rombelId)?.kode ?? '?').join(', '))}">Terapkan ${esc(b.pola.join('+'))} ke semua ${esc(mapelKode)} ${b.jp} JP (${beda.length} kelas lain)</button>`
        : `<span class="text-slate-500">Semua ${esc(mapelKode)} ${b.jp} JP lain (${serupa.length} kelas) sudah memakai pola ini.</span>`}</div>`
    : '';
  return `<div class="absolute left-0 top-full z-30 mt-1 w-[340px] rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-600 shadow-xl">
    <div class="mb-1 flex items-center justify-between"><b class="text-[11px] uppercase tracking-wide text-slate-500">Pola untuk ${b.jp} JP</b><button class="text-slate-400 hover:text-slate-800" data-aksi="bebanPopTutup" title="Tutup (Esc)">✕</button></div>
    ${editorPola(k.p, b)}${terapkan}</div>`;
}

function popMenu(b: Beban): string {
  const item = (aksi: string, teks: string, cls = '') => `<button class="block w-full rounded-md px-3 py-1.5 text-left text-sm hover:bg-slate-100 ${cls}" data-aksi="${aksi}" data-id="${esc(b.id)}">${teks}</button>`;
  return `<div class="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-slate-300 bg-white p-1 shadow-xl">
    ${item('bebanDetail', 'Detail…')}${item('bebanSalinBuka', 'Salin ke kelas lain…')}${item('bebanLihatGrid', 'Lihat di grid')}
    <div class="my-1 border-t border-slate-100"></div>${item('bebanHapusTanya', 'Hapus beban…', 'text-red-600')}</div>`;
}

/** Satu baris beban: semua isian utama dalam satu garis; detail di panel samping, hapus lewat menu ⋯ + konfirmasi. */
function barisBeban(k: Konteks, b: Beban): string {
  const p = k.p;
  const terjadwal = k.turunan.slots.filter((s) => s.bebanId === b.id).length;
  const persen = b.jp === 0 ? 100 : Math.min(100, Math.round((terjadwal / b.jp) * 100));
  const mapelKode = p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?';
  const w = warnaMapel(mapelKode);
  const status = b.nonTatapMuka ? 'non-tatap-muka' : `${terjadwal}/${b.jp}`;
  const warnaBar = b.nonTatapMuka ? 'bg-slate-300' : terjadwal === b.jp ? 'bg-emerald-500' : terjadwal > b.jp ? 'bg-red-500' : 'bg-amber-400';
  const pop = k.ui.bebanPop?.id === b.id ? k.ui.bebanPop.jenis : undefined;
  const st = statusPola(b);
  const ruangEf = ruangBebanEfektif(p, k.turunan.semester, fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode, b);
  const lencana = (teks: string, judul: string, cls = 'bg-slate-100 text-slate-600') => `<button class="lencana !px-1.5 !py-0 !text-[10px] ${cls}" data-aksi="bebanDetail" data-id="${esc(b.id)}" title="${esc(judul)}">${teks}</button>`;
  const lain = [
    b.timGuruIds.length ? lencana(`👥 ${b.timGuruIds.length}`, `Tim teaching: ${kodeGuruDari(p, b.timGuruIds).join(', ')}`) : '',
    b.paralel ? lencana(`∥ ${esc(b.paralel)}`, `Kelompok paralel ${b.paralel}`) : '',
    ruangEf.prioritas.length || ruangEf.larang.length ? lencana('★ ruang', `${ruangEf.prioritas.length ? `Prioritas: ${kodeRuangDari(p, ruangEf.prioritas).join(' › ')}` : ''}${ruangEf.larang.length ? ` Terlarang: ${kodeRuangDari(p, ruangEf.larang).join(', ')}` : ''}`.trim()) : '',
    b.nonTatapMuka ? lencana('NTM', 'Non-tatap-muka') : '',
    tandaKhusus(k, b),
  ].join('');
  const aktif = k.ui.bebanDetail === b.id;
  const tPola = b.pola?.length
    ? `<span class="truncate ${st?.ok ? '' : 'text-amber-700'}">${esc(b.pola.join('+'))}</span>`
    : '<span class="text-slate-400">otomatis</span>';
  return `<div class="grid items-center gap-1.5 border-b border-slate-100 px-1 py-1 ${aktif ? 'bg-sky-50' : 'hover:bg-slate-50'}" style="${KOLOM_BEBAN}" data-baris-beban="${esc(b.id)}">
    <i class="block h-7 w-1 rounded" style="background:${w.garis}"></i>
    <select class="isian-tipis min-w-0" data-aksi="bf" data-f="mapelId" data-id="${esc(b.id)}" title="Ganti mapel">${opsiMapel(p, b.mapelId, (m) => `${m.induk ? '↳ ' : ''}${m.kode} · ${m.nama}`)}</select>
    <select class="isian-tipis min-w-0" data-aksi="bf" data-f="guruId" data-id="${esc(b.id)}" title="Ganti guru">${opsiGuru(p, b.mapelId, b.guruId)}</select>
    <input type="number" min="0" class="isian w-14 !px-1 text-center" value="${b.jp}" data-aksi="bf" data-f="jp" data-id="${esc(b.id)}" title="JP per pekan">
    <div class="relative" data-beban-pop><button class="flex w-full items-center justify-between gap-1 rounded-md border ${b.pola?.length ? 'border-slate-300' : 'border-dashed border-slate-300'} bg-white px-2 py-1 text-left text-sm" data-aksi="bebanPopPola" data-id="${esc(b.id)}" title="${esc(st?.teks ?? 'Pola pertemuan: kosong = penyusun memecah sendiri')}">${tPola}<span class="text-[10px] text-slate-400">▾</span></button>${pop === 'pola' ? popPola(k, b) : ''}</div>
    <div title="Terjadwal"><div class="h-1.5 overflow-hidden rounded-full bg-slate-200"><div class="h-full ${warnaBar}" style="width:${persen}%"></div></div><div class="mt-0.5 text-[11px] text-slate-500">${status}</div></div>
    <div class="flex flex-wrap items-center gap-1">${lain}</div>
    <div class="relative" data-beban-pop><button class="w-8 rounded-md text-lg leading-none text-slate-500 hover:bg-slate-200" data-aksi="bebanPopMenu" data-id="${esc(b.id)}" title="Detail, salin, lihat di grid, hapus">⋯</button>${pop === 'menu' ? popMenu(b) : ''}</div>
  </div>`;
}

/** Panel samping: pengaturan lanjutan satu beban (menggantikan rekap guru selama terbuka). */
function panelDetail(k: Konteks, b: Beban): string {
  const p = k.p;
  const mapel = p.master.mapel.find((m) => m.id === b.mapelId);
  const guru = p.master.guru.find((g) => g.id === b.guruId);
  const rombel = p.master.rombel.find((r) => r.id === b.rombelId);
  const ruangEf = ruangBebanEfektif(p, k.turunan.semester, fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode, b);
  return `<aside class="kartu h-fit min-w-0 p-3 xl:sticky xl:top-4"><div class="flex items-start justify-between gap-2"><div><div class="text-sm font-semibold">Detail beban · ${esc(mapel?.kode ?? '?')}</div>
    <div class="text-[11px] text-slate-500">${esc(mapel?.nama ?? '')} · ${esc(guru?.kode ?? '?')} · ${b.jp} JP · ${esc(rombel?.kode ?? '')}</div></div>
    <button class="text-slate-400 hover:text-slate-800" data-aksi="bebanDetailTutup" title="Tutup, kembali ke rekap JP guru">✕</button></div>
    <div class="mt-3 space-y-3 text-xs text-slate-600">
      <div>Guru tim teaching<div class="mt-1">${tombolPemilih('bebanTim', b.id, ringkasKode(kodeGuruDari(p, b.timGuruIds), 'guru'), 'Pilih guru…', 'w-full')}</div></div>
      <label class="block">Kelompok paralel<input class="isian mt-1 w-full" placeholder="mis. PA" value="${esc(b.paralel ?? '')}" data-aksi="bf" data-f="paralel" data-id="${esc(b.id)}"></label>
      <div>Ruang prioritas (urut)<div class="mt-1">${tombolPemilih('bebanPrio', b.id, kodeRuangDari(p, ruangEf.prioritas).join(' › '), 'Semua yang diperbolehkan', 'w-full')}</div></div>
      <div>Ruang terlarang<div class="mt-1">${tombolPemilih('bebanLarang', b.id, ringkasKode(kodeRuangDari(p, ruangEf.larang), 'ruang'), 'Tidak ada', 'w-full')}</div></div>
      <div class="text-[11px] text-slate-500">Ruang prioritas dan terlarang disimpan sebagai aturan mapel (kelas + mapel) di Akses ruang periode ini; terlihat juga di tab Ruang.</div>
      <label class="flex items-center gap-2"><input type="checkbox" ${b.nonTatapMuka ? 'checked' : ''} data-aksi="bf" data-f="ntm" data-id="${esc(b.id)}"> Non-tatap-muka (mis. pembimbing PKL)</label>
      <div class="border-t border-slate-100 pt-2 text-[11px] text-slate-500">Pola pertemuan diatur di kolom Pola pada barisnya. Hapus beban ada di menu ⋯ dan selalu meminta konfirmasi.</div>
    </div></aside>`;
}

/** Dialog konfirmasi hapus beban (tidak memakai confirm() peramban). */
function dlgHapus(k: Konteks, b: Beban): string {
  const p = k.p;
  const n = k.turunan.slots.filter((s) => s.bebanId === b.id).length;
  const mapel = p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?';
  const guru = p.master.guru.find((g) => g.id === b.guruId)?.kode ?? '?';
  const rombel = p.master.rombel.find((r) => r.id === b.rombelId)?.kode ?? '?';
  const g = kegiatanKonteks(k, p);
  return `<div class="modal-latar" data-aksi="bebanDlgTutup"><div class="modal-isi" data-aksi="diam">
    <div class="text-base font-semibold">Hapus beban ${esc(mapel)} · ${esc(guru)} (${b.jp} JP) dari ${esc(rombel)}?</div>
    <p class="mt-2 text-sm text-slate-600">${n ? `Beban ini sudah terjadwal <b>${n} jam</b>; slotnya ikut dihapus.` : 'Beban ini belum terjadwal.'}${g && modelWarisan(g) ? ' Hanya berlaku di kegiatan ini; beban induk tidak berubah.' : ''} Bisa dibatalkan dengan Urungkan (Ctrl+Z).</p>
    <div class="mt-4 flex justify-end gap-2"><button class="tombol" data-aksi="bebanDlgTutup">Batal</button><button class="tombol !border-red-600 !bg-red-600 !text-white" data-aksi="bebanHapus" data-id="${esc(b.id)}">Hapus</button></div></div></div>`;
}

/** Dialog salin beban ke kelas lain: centang kelas tujuan; kelas yang sudah punya mapel itu dilewati. */
function dlgSalin(k: Konteks, b: Beban, pilih: Set<string>): string {
  const p = k.p;
  const mapel = p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?';
  const guru = p.master.guru.find((g) => g.id === b.guruId)?.kode ?? '?';
  const punya = new Set(k.turunan.beban.filter((x) => x.mapelId === b.mapelId).map((x) => x.rombelId));
  const jur = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  const baris = (['X', 'XI', 'XII'] as const).map((t) => {
    const daftar = jur.flatMap((j) => p.master.rombel.filter((r) => r.tingkat === t && r.jurusan === j));
    if (!daftar.length) return '';
    return `<div class="flex flex-wrap items-center gap-1.5"><span class="w-7 text-[11px] font-bold text-slate-500">${t}</span>${daftar.map((r) => {
      const ada = punya.has(r.id);
      return `<label class="flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs ${ada ? 'border-slate-100 text-slate-400' : pilih.has(r.id) ? 'border-navy-600 bg-navy-600/5' : 'border-slate-200'}" title="${ada ? `${esc(r.kode)} sudah punya ${esc(mapel)}` : esc(r.kode)}"><input type="checkbox" ${ada ? 'disabled' : ''} ${pilih.has(r.id) ? 'checked' : ''} data-aksi="bebanSalinPilih" data-rombel="${esc(r.id)}">${esc(r.kode)}</label>`;
    }).join('')}</div>`;
  }).join('');
  return `<div class="modal-latar" data-aksi="bebanDlgTutup"><div class="modal-isi !max-w-3xl" data-aksi="diam">
    <div class="text-base font-semibold">Salin ${esc(mapel)} · ${esc(guru)} · ${b.jp} JP${b.pola?.length ? ` (pola ${esc(b.pola.join('+'))})` : ''} ke kelas lain</div>
    <p class="mt-1 text-xs text-slate-500">Yang disalin: mapel, guru, JP, pola, kelompok paralel, tim teaching. Aturan ruang tidak ikut (atur di tab Ruang). Kelas abu-abu sudah punya ${esc(mapel)}.</p>
    <div class="mt-3 space-y-1.5">${baris}</div>
    <div class="mt-4 flex justify-end gap-2"><button class="tombol" data-aksi="bebanDlgTutup">Batal</button><button class="tombol-utama" data-aksi="bebanSalin" ${pilih.size ? '' : 'disabled'}>Salin ke ${pilih.size} kelas</button></div></div></div>`;
}

/** Menambah beban baru pada kelas di konteks yang sedang dibuka (induk atau kegiatan). */
function tambahBeban(k: Konteks, p: Proyek, rombelId: string, isi: Pick<Beban, 'mapelId' | 'guruId' | 'jp'> & Partial<Pick<Beban, 'pola' | 'paralel' | 'timGuruIds'>>): void {
  const g = kegiatanKonteks(k, p);
  // di dalam kegiatan: beban tambahan khusus kegiatan itu (rombelnya menjadi terdampak); di induk: beban induk
  const versiId = g?.versiId && (modelWarisan(g) || p.beban.some((b) => b.versiId)) ? g.versiId : g ? undefined : tandaBebanInduk(p, (p.semesters ?? []).find((s) => s.id === k.turunan.semester?.id));
  if (g && modelWarisan(g)) jadikanTerdampak(p, g, rombelId);
  p.beban.push({
    id: `b${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`,
    rombelId, mapelId: isi.mapelId, guruId: isi.guruId, jp: isi.jp,
    timGuruIds: [...(isi.timGuruIds ?? [])], ruangPrioritas: [], ruangTerlarang: [],
    ...(isi.pola?.length ? { pola: [...isi.pola] } : {}),
    ...(isi.paralel ? { paralel: isi.paralel } : {}),
    ...(versiId ? { versiId } : {}),
  });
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
    return `<button data-aksi="bebanTab" data-id="${esc(r.id)}" class="shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium ${khusus ? 'underline decoration-amber-500 decoration-2 underline-offset-2' : ''} ${pilih ? 'border-navy-600 bg-navy-600 text-white' : `border-slate-200 bg-slate-50 hover:bg-slate-100 ${tdkAktif ? 'text-slate-400' : 'text-slate-700'}`}" ${pilih || !gayaKelas(p, r.id, true) ? '' : `style="${gayaKelas(p, r.id, true)}"`} title="${esc(r.kode)} · ${total} JP${tdkAktif ? ' · tidak aktif' : ''}${khusus ? ' · beban/jadwal khusus kegiatan ini' : ''}">${esc(String(r.nomor))}</button>`;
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
  return `<div class="kartu mb-3 p-2.5"><div class="mb-2 flex items-center gap-2">${panah(-1, sebelum, '◀')}<span class="min-w-24 text-center text-sm font-semibold">${r ? namaKelas(p, r.kode) : '—'}</span>${panah(1, sesudah, '▶')}<span class="text-[11px] text-slate-400">klik nomor rombel atau gunakan panah</span></div>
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
        const urut = urutInduk(p.master.mapel).map((m) => m.id);
        const urutMapel = (id: string) => urut.indexOf(id);
        const jadi = daftar.filter((b) => !b.nonTatapMuka).reduce((a, b) => a + Math.min(b.jp, k.turunan.slots.filter((s) => s.bebanId === b.id).length), 0);
        const ket = r.jpButuh !== undefined ? ` · data sumber: ${r.jpButuh} JP${r.jpButuh !== total ? ` <span class="text-red-600">(selisih ${total - r.jpButuh >= 0 ? '+' : ''}${total - r.jpButuh})</span>` : ''}` : '';
        const nonaktif = k.turunan.rombelTidakAktif.has(r.id) ? ' <span class="lencana bg-amber-100 text-amber-800">tidak aktif pada tanggal acuan (mis. PKL)</span>' : '';
        return `<div class="kartu p-3"><div class="mb-2 flex flex-wrap items-baseline gap-2"><h3 class="text-base font-semibold">${namaKelas(p, r.kode)}</h3>
        <span class="text-sm text-slate-500">Beban ${total} JP · terjadwal ${jadi}${ket} · tersimpan otomatis</span>${nonaktif}</div>
        <div class="overflow-x-auto pb-1"><div class="min-w-[780px]">
          <div class="grid items-end gap-1.5 border-b border-slate-200 px-1 pb-1 text-[11px] font-semibold text-slate-500" style="${KOLOM_BEBAN}"><span></span><span class="px-1.5">Mapel</span><span class="px-1.5">Guru</span><span class="text-center">JP</span><span>Pola pertemuan</span><span>Terjadwal</span><span>Lainnya</span><span></span></div>
          ${perGrup(p, [...daftar].sort((a, b) => urutMapel(a.mapelId) - urutMapel(b.mapelId)), (b) => { const m = p.master.mapel.find((x) => x.id === b.mapelId); return m ? grupUtamaMapel(p, m) : BELUM_DIKATEGORIKAN; }).map((g) => `<div class="px-1 pt-2 text-[11px] font-bold text-navy-800">${esc(g.nama)}</div>${g.isi.map((b) => barisBeban(k, b)).join('')}`).join('') || '<div class="px-2 py-3 text-sm text-slate-500">Belum ada beban.</div>'}
          <div class="grid items-center gap-1.5 rounded-b-lg bg-slate-50 px-1 py-1.5" style="${KOLOM_BEBAN}" data-form="${esc(r.id)}">
            <span class="text-center text-slate-400">+</span>
            <select class="isian min-w-0" data-nb="mapel"><option value="">— mapel baru —</option>${opsiMapel(p, '', (m) => `${m.induk ? '↳ ' : ''}${m.kode} · ${m.nama}`)}</select>
            <select class="isian min-w-0" data-nb="guru">${opsiGuru(p, '', '', '— guru —')}</select>
            <input type="number" min="0" value="2" class="isian w-14 !px-1 text-center" data-nb="jp" title="JP per pekan">
            <button class="tombol-utama col-span-2 justify-center !py-1" data-aksi="bebanTambah" data-rombel="${esc(r.id)}">+ Tambah beban</button>
          </div></div></div></div>`;
      })();

  const guruRekap = p.master.guru
    .map((g) => {
      const milik = k.turunan.beban.filter((b) => b.guruId === g.id || b.timGuruIds.includes(g.id));
      const tatap = milik.filter((b) => !b.nonTatapMuka).reduce((a, b) => a + b.jp, 0);
      const non = milik.filter((b) => b.nonTatapMuka).reduce((a, b) => a + b.jp, 0);
      return { g, tatap, non, rombel: new Set(milik.map((b) => b.rombelId)).size };
    })
    .filter((x) => x.tatap + x.non > 0);

  const detail = k.turunan.beban.find((b) => b.id === k.ui.bebanDetail && b.rombelId === aktif);
  const bHapus = k.ui.bebanHapus ? k.p.beban.find((b) => b.id === k.ui.bebanHapus) : undefined;
  const bSalin = k.ui.bebanSalin ? k.p.beban.find((b) => b.id === k.ui.bebanSalin?.id) : undefined;
  const dlg = bHapus ? dlgHapus(k, bHapus) : bSalin && k.ui.bebanSalin ? dlgSalin(k, bSalin, k.ui.bebanSalin.pilih) : '';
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
    ${detail ? panelDetail(k, detail) : `<aside class="kartu h-fit min-w-0 p-3"><div class="mb-2 text-sm font-semibold">Rekap JP per guru</div>
      <table class="w-full text-sm"><thead class="text-left text-xs text-slate-500"><tr><th>Guru</th><th class="text-right">JP</th><th class="text-right">Non-tatap</th><th class="text-right">Rombel</th></tr></thead>
      <tbody>${perGrup(p, guruRekap, (x) => grupUtamaGuru(p, x.g)).map((gr) => `<tr><th colspan="4" class="pt-2 text-left text-[11px] font-bold text-navy-800">${esc(gr.nama)}</th></tr>${gr.isi.map((x) => `<tr class="border-t border-slate-100"><td class="py-1">${esc(x.g.kode)} · ${esc(x.g.nama)}</td><td class="text-right font-semibold">${x.tatap}</td><td class="text-right text-slate-500">${x.non || ''}</td><td class="text-right text-slate-500">${x.rombel}</td></tr>`).join('')}`).join('') || '<tr><td colspan="4" class="py-2 text-slate-500">Belum ada.</td></tr>'}</tbody></table></aside>`}</div>${dlg}`;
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
  if (d.aksi === 'bebanPopPola' || d.aksi === 'bebanPopMenu') {
    const jenis = d.aksi === 'bebanPopPola' ? 'pola' : 'menu';
    const sama = k.ui.bebanPop?.id === d.id && k.ui.bebanPop?.jenis === jenis;
    k.ui.bebanPop = sama ? undefined : { jenis, id: d.id ?? '' };
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanPopTutup') {
    k.ui.bebanPop = undefined;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanDetail') {
    k.ui.bebanDetail = d.id;
    k.ui.bebanPop = undefined;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanDetailTutup') {
    k.ui.bebanDetail = undefined;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanHapusTanya') {
    k.ui.bebanHapus = d.id;
    k.ui.bebanPop = undefined;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanDlgTutup') {
    k.ui.bebanHapus = undefined;
    k.ui.bebanSalin = undefined;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanHapus') {
    const b = k.p.beban.find((x) => x.id === d.id);
    k.ui.bebanHapus = undefined;
    if (!b) return k.gambar(), true;
    if (k.ui.bebanDetail === b.id) k.ui.bebanDetail = undefined;
    k.ubah((p) => {
      const g = kegiatanKonteks(k, p);
      if (g && modelWarisan(g)) return hapusBebanKegiatan(p, g, b.id);
      p.beban = p.beban.filter((x) => x.id !== b.id);
      for (const v of p.versi) v.slots = v.slots.filter((s) => s.bebanId !== b.id);
    });
    return true;
  }
  if (d.aksi === 'bebanSalinBuka') {
    k.ui.bebanSalin = { id: d.id ?? '', pilih: new Set() };
    k.ui.bebanPop = undefined;
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanSalinPilih') {
    const s = k.ui.bebanSalin?.pilih;
    const r = d.rombel ?? '';
    if (s) {
      if (s.has(r)) s.delete(r);
      else s.add(r);
    }
    k.gambar();
    return true;
  }
  if (d.aksi === 'bebanSalin') {
    const sal = k.ui.bebanSalin;
    const b = sal ? k.p.beban.find((x) => x.id === sal.id) : undefined;
    k.ui.bebanSalin = undefined;
    if (!sal || !b || !sal.pilih.size) return k.gambar(), true;
    const punya = new Set(k.turunan.beban.filter((x) => x.mapelId === b.mapelId).map((x) => x.rombelId));
    const tujuan = [...sal.pilih].filter((r) => !punya.has(r));
    k.ubah((p) => {
      for (const r of tujuan) tambahBeban(k, p, r, { mapelId: b.mapelId, guruId: b.guruId, jp: b.jp, pola: b.pola, paralel: b.paralel, timGuruIds: b.timGuruIds });
    });
    k.lapor(`Disalin ke ${tujuan.length} kelas.`);
    return true;
  }
  if (d.aksi === 'bebanLihatGrid') {
    const b = k.p.beban.find((x) => x.id === d.id);
    k.ui.bebanPop = undefined;
    if (b) {
      k.ui.mode = 'rombel';
      k.ui.tata = 'hari';
      k.ui.entitasId = b.rombelId;
    }
    k.ke('grid');
    return true;
  }
  if (d.aksi === 'bebanPolaSemua') {
    const b = k.turunan.beban.find((x) => x.id === d.id);
    if (!b?.pola?.length) return true;
    const pola = [...b.pola];
    const ids = bebanSerupa(k, b).filter((x) => x.id !== b.id && (x.pola ?? []).join(',') !== pola.join(',')).map((x) => x.id);
    k.ubah((p) => {
      for (const id of ids) ubahBebanWaris(p, id, (x) => void (x.pola = [...pola]));
    });
    k.lapor(`Pola ${pola.join('+')} diterapkan ke ${ids.length} beban lain.`);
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
    k.ubah((p) => tambahBeban(k, p, d.rombel ?? '', { mapelId, guruId, jp }));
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
