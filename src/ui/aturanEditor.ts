import type { Aturan, Proyek } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { aturanPerKelas, cariAturan, rombelAturan } from '../model/aturanKegiatan';
import type { Konteks } from './konteks';
import { ringkasKode, tombolPemilih } from './pemilih';
import { esc, idBaru, opsi } from './util';

/**
 * Penyunting aturan guru dan ruang (guru tidak tersedia, guru hanya di ruang, ruang terlarang). Dipakai Master Data (aturan global,
 * `scope` kosong) dan Info kegiatan (aturan khusus kegiatan, `scope` = id kegiatan). Id aturan unik di seluruh proyek.
 */
const chipRuang = (p: Proyek, ids: string[]): string => ringkasKode(ids.map((i) => p.master.ruang.find((r) => r.id === i)?.kode ?? '?'), 'ruang', 6);

/** Tempat aturan disimpan: aturan global (scope kosong) atau aturan khusus satu kegiatan. */
function wadahAturan(p: Proyek, scope: string): Aturan[] {
  if (!scope) return p.aturan;
  const g = p.kalender.find((x) => x.id === scope);
  if (!g) return p.aturan;
  g.aturan ??= [];
  return g.aturan;
}

/** Daftar baris aturan yang bisa disunting. */
export function barisAturan(k: Konteks, daftar: Aturan[], scope: string): string {
  const p = k.p;
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  return daftar
    .map((a) => {
      const hapus = `<button class="ml-auto w-8 text-red-600" data-aksi="ahapus" data-id="${esc(a.id)}" data-scope="${esc(scope)}" title="Hapus aturan">✕</button>`;
      const ket = `<input class="isian w-full sm:w-auto sm:min-w-40 sm:flex-1" placeholder="Catatan (opsional)" value="${esc(a.catatan ?? '')}" data-aksi="af" data-f="catatan" data-id="${esc(a.id)}">`;
      const guruPilih = (id: string) => `<select class="isian" data-aksi="af" data-f="guruId" data-id="${esc(a.id)}">${opsi(p.master.guru, id, (g) => g.id, (g) => `${g.kode} · ${g.nama}`)}</select>`;
      if (a.jenis === 'guruTidakTersedia') {
        const jamMaks = 10;
        const jam = Array.from({ length: jamMaks }, (_, i) => i + 1)
          .map((n) => `<label class="flex items-center gap-0.5 rounded bg-white px-1 text-xs"><input type="checkbox" data-aksi="ajam" data-id="${esc(a.id)}" data-jam="${n}" ${a.jam.includes(n) ? 'checked' : ''}>${n}</label>`)
          .join('');
        return `<div class="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2"><span class="lencana bg-violet-100 text-violet-800">Guru tidak tersedia</span>
          ${guruPilih(a.guruId)}
          <select class="isian" data-aksi="af" data-f="hari" data-id="${esc(a.id)}">${NAMA_HARI.slice(0, k.p.polaReguler.length).map((h, i) => `<option value="${i}" ${i === a.hari ? 'selected' : ''}>${h}</option>`).join('')}</select>
          <span class="flex flex-wrap items-center gap-1 text-xs text-slate-500">Pelajaran ke- ${jam}<span class="ml-1">${a.jam.length ? '' : '(tidak ada yang dicentang = sehari penuh)'}</span></span>${ket}${hapus}</div>`;
      }
      if (a.jenis === 'guruRuang') {
        return `<div class="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2"><span class="lencana bg-sky-100 text-sky-800">Guru hanya di ruang (cara lama)</span>
          ${guruPilih(a.guruId)}<span class="text-xs text-slate-500">hanya boleh memakai</span>
          ${tombolPemilih('aturanRuang', a.id, chipRuang(p, a.ruangIds), 'Pilih ruang…')}${a.ruangIds.length === 0 ? '<span class="text-xs text-amber-700">belum ada ruang dipilih, aturan belum berlaku</span>' : ''}${ket}${hapus}</div>`;
      }
      const perKelas = aturanPerKelas(a);
      const sasaran = perKelas ? 'k:' : `j:${a.jurusan ?? ''}`;
      const pil = [...jurusan.map((j) => ({ id: `j:${j}`, label: `Jurusan ${j}` })), { id: 'k:', label: 'Kelas pilihan…' }];
      const kelas = rombelAturan(a).map((id) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?');
      const pilihKelas = perKelas ? `${tombolPemilih('aturanRombel', a.id, ringkasKode(kelas, 'kelas', 4), 'Pilih kelas…')}${kelas.length === 0 ? '<span class="text-xs text-amber-700">belum ada kelas dipilih, aturan belum berlaku</span>' : ''}` : '';
      return `<div class="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2"><span class="lencana bg-rose-100 text-rose-800">Ruang terlarang (cara lama)</span>
        <select class="isian" data-aksi="af" data-f="sasaran" data-id="${esc(a.id)}">${opsi(pil, sasaran, (x) => x.id, (x) => x.label)}</select>${pilihKelas}
        <span class="text-xs text-slate-500">tidak boleh memakai</span>${tombolPemilih('aturanRuang', a.id, chipRuang(p, a.ruangIds), 'Pilih ruang…')}${ket}${hapus}</div>`;
    })
    .join('');
}

/** Tombol penambah aturan. Aturan ruang (guru hanya di ruang tertentu, ruang terlarang) kini dibuat di Akses ruang; yang lama tetap tampil di daftar sampai dipindah. */
export function tombolTambahAturan(scope: string): string {
  const s = esc(scope);
  return `<button class="tombol" data-aksi="atambah" data-scope="${s}" data-jenis="guruTidakTersedia">+ Guru tidak tersedia</button><span class="self-center text-xs text-slate-500">Aturan ruang (ruang terlarang, guru hanya di ruang tertentu) dibuat di Akses ruang: Master Data &gt; Akses ruang atau tab Ruang periode.</span>`;
}

/** Klik tambah dan hapus aturan. */
export function klikAturan(k: Konteks, d: DOMStringMap): boolean {
  if (d.aksi === 'atambah') {
    k.ubah((p) => {
      const g = p.master.guru[0]?.id ?? '';
      const baru: Aturan = d.jenis === 'guruTidakTersedia'
        ? { id: idBaru('a'), jenis: 'guruTidakTersedia', guruId: g, hari: 0, jam: [] }
        : d.jenis === 'guruRuang'
          ? { id: idBaru('a'), jenis: 'guruRuang', guruId: g, ruangIds: [] }
          : { id: idBaru('a'), jenis: 'ruangTerlarang', jurusan: p.master.rombel[0]?.jurusan ?? '', ruangIds: [] };
      wadahAturan(p, d.scope ?? '').push(baru);
    });
    return true;
  }
  if (d.aksi === 'ahapus') {
    k.ubah((p) => {
      p.aturan = p.aturan.filter((a) => a.id !== d.id);
      for (const g of p.kalender) if (g.aturan?.some((a) => a.id === d.id)) {
        g.aturan = g.aturan.filter((a) => a.id !== d.id);
        if (!g.aturan.length) delete g.aturan;
      }
    });
    return true;
  }
  return false;
}

/** Perubahan isian aturan (centang jam, pilihan guru, hari, sasaran, catatan). */
export function ubahAturan(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const d = el.dataset;
  if (d.aksi === 'ajam') {
    const a = cariAturan(k.p, d.id ?? '')?.aturan;
    if (!a || a.jenis !== 'guruTidakTersedia') return true;
    const n = Number(d.jam);
    k.ubah(() => void (a.jam = (el.checked ? [...new Set([...a.jam, n])] : a.jam.filter((x) => x !== n)).sort((x, y) => x - y)));
    return true;
  }
  if (d.aksi === 'af') {
    const a = cariAturan(k.p, d.id ?? '')?.aturan;
    if (!a) return true;
    const f = d.f;
    if (f === 'catatan') k.ubah(() => void (a.catatan = el.value.trim() || undefined));
    else if (a.jenis === 'guruTidakTersedia') {
      if (f === 'guruId') k.ubah(() => void (a.guruId = el.value));
      else if (f === 'hari') k.ubah(() => void (a.hari = Number(el.value)));
    } else if (a.jenis === 'guruRuang') {
      if (f === 'guruId') k.ubah(() => void (a.guruId = el.value));
    } else if (a.jenis === 'ruangTerlarang' && f === 'sasaran') {
      const [jenis, nilai] = el.value.split(/:(.*)/s) as [string, string];
      k.ubah(() => {
        const kelasLama = rombelAturan(a);
        delete a.rombelId;
        delete a.jurusan;
        delete a.rombelIds;
        if (jenis === 'k') a.rombelIds = kelasLama;
        else a.jurusan = nilai;
      });
    }
    return true;
  }
  return false;
}
