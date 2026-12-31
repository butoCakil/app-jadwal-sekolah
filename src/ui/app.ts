import type { Proyek, Slot } from '../model/tipe';
import { bilahBawahHp } from './bilahBawah';
import { cekSkema } from '../model/skema';
import { cekKegiatan, cekPola, migrasiPola } from '../model/kalender';
import { alihkanPerubahan, pastikanKegiatanNyata } from '../model/simpul';
import { proyekContoh } from '../model/contoh';
import { proyekSekolah, type IdDataSekolah } from '../model/sekolahData';
import { Riwayat } from '../mesin/riwayat';
import { catatDrafDiubah } from './waktuDraf';
import { amankanDrafRusak, hapusDraf, muatDrafRinci, simpanDraf } from '../io/simpan';
import type { Konteks, StatusUI, Tab, Turunan } from './konteks';
import { TAB_HUB } from './konteks';
import { lupakanTayang, segarkanPratinjau } from './pratinjau';
import { bilahSasaran, fokusBawaan, jepitTanggal, klikHub, renderHub, renderLangsung, ubahHub } from './hub';
import { hitungTurunan } from './turunan';
import { PETA_KOSONG, daftarEntitas, hasilSel, klikGrid, lepas, parkirKeKantong, siapkanSeret, ubahGrid } from './grid';
import type { PetaSel, Seret } from './grid';
import { klikInspektur, renderInspektur } from './inspektur';
import { klikBeban, ubahBeban } from './beban';
import { klikMaster, pratinjauWarna, renderMaster, ubahMaster } from './master';
import { klikImpor, renderImpor, ubahImpor } from './imporExcel';
import { klikSusun, renderSusun, ubahSusun } from './susun';
import { pasangAi, segarkanAi } from './ai';
import { klikTerapkan, masukanTerapkan, renderTerapkan, renderTerapkanCepat, tutupTerapkanCepat, ubahTerapkan } from './terapkan';
import { klikSkema, renderDlgSkema, renderSkemaTab, ubahSkema } from './skemaTab';
import { klikPemilih, renderPemilih, segarkanPemilih, ubahPemilih } from './pemilih';
import { klikBawaan, renderBawaan, tutupBawaan } from './bawaan';
import { klikCadangan, imporBerkas, renderCadangan, tutupCadangan } from './cadangan';
import { aturKeadaanDraf, klikSinkron, renderSinkron, spandukSinkron, tutupSinkron, ubahSinkron } from './sinkron';
import { klikIdentitas, ubahIdentitas } from './identitas';
import { klikUmpanBalik, renderUmpanBalik, tutupGambarFeedback, ubahUmpanBalik, muatFeedbackAwal, jumlahBaru } from './umpanBalik';
import { klikKaldik, ubahKaldikAdmin } from './kaldikAdmin';
import { klikDataset, muatDaftarDataset, ubahDataset } from './dataset';
import { bulanDari, renderDlgKegiatan, tanggalUntukPeriode } from './kalenderTab';
import { esc, isoLokal } from './util';
import { salinTeknis } from './galatTeknis';
import { keadaanPanduanAdmin, panduanHtml, pasangPanduan } from '../panduan/tampil';
import { pasangPetaRuang, tutupPeta } from './petaRuang';
import { identitasEfektif, pertahankanIdentitas } from '../model/identitas';
import { logoHtml, namaSekolahKapital, terapkanKeDokumen } from './identitasHtml';
import { IKON_KEPALA, TAB_KEPALA, lampuBentrok, letakkanMenu, renderMenuKepala, tombolIkon, tombolMenu, tombolSinkron, keadaanSambung, type MenuKepala } from './kepala';
import { dengarBrankas, muatBrankas } from './brankasSesi';



export async function mulaiApp(akar: HTMLElement): Promise<void> {
  const keadaanDraf = await muatDrafRinci().catch((): Awaited<ReturnType<typeof muatDrafRinci>> => ({ status: 'kosong' }));
  // draf yang ada tetapi tidak lolos validasi diamankan dulu: simpan otomatis berikutnya tidak boleh menghapusnya diam-diam
  if (keadaanDraf.status === 'rusak') await amankanDrafRusak(keadaanDraf.mentah).catch(() => undefined);
  aturKeadaanDraf(keadaanDraf);
  let p: Proyek = keadaanDraf.status === 'ok' ? keadaanDraf.proyek : proyekSekolah();
  const awalTanggal = (x: Proyek): string => {
    const aktif = x.kalender.find((g) => g.id === x.periodeAktifId);
    return aktif ? tanggalUntukPeriode(aktif, isoLokal(new Date()), x.polaReguler.length) : isoLokal(new Date());
  };
  const ui: StatusUI = {
    tab: 'langsung',
    fokus: 'auto',
    fokusHub: fokusBawaan(p),
    tutup: new Set(),
    buka: new Set(),
    pohonTutup: false,
    tanggal: awalTanggal(p),
    kalBulan: bulanDari(awalTanggal(p)),
    kalTanggal: awalTanggal(p),
    dlg: null,
    dlgSkema: null,
    skemaSub: 'kalender',
    masterTab: 'guru',
    pemilih: null,
    mode: 'rombel',
    tata: 'semua',
    entitasId: p.master.rombel[0]?.id ?? '',
    modal: null,
    bebanRombel: p.master.rombel[0]?.id ?? '',
    saring: 'semua',
  };
  const riwayat = new Riwayat<Proyek>();
  let turunan: Turunan = hitungTurunan(p, ui.tanggal, ui.fokus);
  let galat = '';
  let tabHub: Tab = 'grid';
  let timerSimpan: number | undefined;
  let timerToast: number | undefined;

  const lapor = (pesan: string) => {
    window.clearTimeout(timerToast);
    timerToast = window.setTimeout(() => {
      document.getElementById('toast')?.remove();
    }, 4500);
    const el = document.getElementById('toast');
    if (el) el.textContent = pesan;
    else document.body.insertAdjacentHTML('beforeend', `<div id="toast" class="fixed bottom-4 left-1/2 z-[60] max-w-md -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">${esc(pesan)}</div>`);
  };

  const simpanTertunda = () => {
    catatDrafDiubah();
    window.clearTimeout(timerSimpan);
    timerSimpan = window.setTimeout(() => void simpanDraf(p).catch(() => lapor('Gagal menyimpan draf ke peramban ini.')), 400);
  };

  const periksaProyek = (): string => {
    const g = [
      ...p.skema.flatMap((s) => cekSkema(s).map((x) => `${s.nama}: ${x}`)),
      ...cekPola(p.polaReguler, p.skema).map((x) => `Pola default: ${x}`),
      ...(p.polaLain ?? []).flatMap((q) => cekPola(q.pola, p.skema, p.polaReguler.length).map((x) => `Pola ${q.nama}: ${x}`)),
      ...(p.penggantiManual ? cekPola(p.penggantiManual.pola, p.skema, p.polaReguler.length) : []),
      ...p.kalender.flatMap((x) => cekKegiatan(x).map((y) => `${x.nama}: ${y}`)),
    ];
    return g.length ? `Perlu diperbaiki: ${g.join(' | ')}` : '';
  };

  const ctx: Konteks = {
    get p() { return p; },
    get turunan() { return turunan; },
    ui,
    ubah(fn) {
      riwayat.catat(p);
      fn(p);
      galat = periksaProyek();
      simpanTertunda();
      gambar();
    },
    ubahSlots(fn: (s: Slot[]) => Slot[]) {
      const sesudah = fn(turunan.slots.map((s) => ({ ...s })));
      const uji = structuredClone(p);
      // kegiatan tanpa versi jadwal sendiri diberi versi dulu (tanggal kegiatan tidak ikut menentukan)
      const baru = pastikanKegiatanNyata(uji, ui.fokus);
      const h = baru ? alihkanPerubahan(uji, hitungTurunan(uji, ui.tanggal, ui.fokus).pekan, sesudah, ui.fokus) : alihkanPerubahan(uji, turunan.pekan, sesudah, ui.fokus);
      if (!h.ok) {
        lapor(h.pesan ?? 'Perubahan ditolak.');
        gambar();
        return;
      }
      riwayat.catat(p);
      p = uji;
      galat = periksaProyek();
      simpanTertunda();
      gambar();
      if (h.baruTerdampak.length) {
        const kode = h.baruTerdampak.map((id) => p.master.rombel.find((r) => r.id === id)?.kode ?? id);
        lapor(`${kode.join(', ')} kini punya jadwal khusus untuk kegiatan ${turunan.periode?.nama ?? 'ini'} (tidak lagi ikut induk). Bisa dikembalikan di sub-tab Kelas.`);
      }
    },
    ubahKantong(fn, fnSlots) {
      const uji = structuredClone(p);
      const v = uji.versi.find((x) => x.id === turunan.versi?.id);
      if (!v) {
        lapor('Belum ada versi jadwal untuk menyimpan kantong.');
        return false;
      }
      if (fnSlots) {
        const h = alihkanPerubahan(uji, turunan.pekan, fnSlots(turunan.slots.map((x) => ({ ...x }))), ui.fokus);
        if (!h.ok) {
          lapor(h.pesan ?? 'Perubahan ditolak.');
          gambar();
          return false;
        }
      }
      const baru = fn([...(v.kantong ?? [])]);
      if (baru.length) v.kantong = baru;
      else delete v.kantong;
      riwayat.catat(p);
      p = uji;
      galat = periksaProyek();
      simpanTertunda();
      gambar();
      return true;
    },
    gambar: () => gambar(),
    lapor,
    ganti(baru, pesan) {
      riwayat.catat(p);
      p = baru;
      ui.entitasId = p.master.rombel[0]?.id ?? '';
      ui.mode = 'rombel';
      ui.tanggal = awalTanggal(p);
      ui.fokus = TAB_HUB.includes(ui.tab) ? fokusBawaan(p) : 'auto';
      ui.fokusHub = fokusBawaan(p);
      ui.kalTanggal = ui.tanggal;
      ui.kalBulan = bulanDari(ui.tanggal);
      ui.bebanRombel = p.master.rombel[0]?.id ?? '';
      ui.pemilih = null;
      ui.dlg = null;
      galat = periksaProyek();
      catatDrafDiubah();
      void hapusDraf().then(() => simpanDraf(p)).catch(() => undefined);
      gambar();
      if (pesan) lapor(pesan);
    },
    urungkan() {
      urungkan();
    },
    terapkanSlotsDi(fokus, tanggal, slots) {
      // seperti ubahSlots, tetapi pada sasaran tertentu (bukan tampilan yang sedang dibuka); tampilan tidak berpindah
      const uji = structuredClone(p);
      pastikanKegiatanNyata(uji, fokus);
      const t = hitungTurunan(uji, tanggal, fokus);
      const h = alihkanPerubahan(uji, t.pekan, slots, fokus);
      if (!h.ok) return { ok: false, pesan: h.pesan ?? 'Perubahan ditolak.' };
      riwayat.catat(p);
      p = uji;
      galat = periksaProyek();
      simpanTertunda();
      gambar();
      return { ok: true, baruTerdampak: h.baruTerdampak.map((id) => p.master.rombel.find((r) => r.id === id)?.kode ?? id) };
    },
    ke(tab) {
      // Jadwal Berlangsung selalu menurut tanggal; halaman Periode & Jadwal memulihkan sasaran terakhirnya
      if (tab === 'langsung' && ui.tab !== 'langsung') lupakanTayang();
      if (tab === 'langsung' && ui.fokus !== 'auto') {
        ui.fokusHub = ui.fokus;
        ui.fokus = 'auto';
      } else if (TAB_HUB.includes(tab) && ui.fokus === 'auto') {
        ui.fokus = ui.fokusHub;
        ui.tanggal = jepitTanggal(ctx, ui.tanggal);
      }
      ui.tab = tab;
      ui.modal = null;
      gambar();
    },
  };

  let paksaPratinjau = false;
  let menuKepala: MenuKepala = '';
  /** HP: lembar menu "Lainnya" pada bilah tab bawah terbuka */
  let lainnyaBuka = false;
  function gambar(): void {
    const entitas = daftarEntitas(p, ui.mode);
    if (!entitas.some((e) => e.id === ui.entitasId)) ui.entitasId = entitas[0]?.id ?? '';
    if (!p.master.rombel.some((r) => r.id === ui.bebanRombel)) ui.bebanRombel = p.master.rombel[0]?.id ?? '';
    const fokusSah = (f: string) => f === 'auto' || f === 'induk' || p.kalender.some((g) => g.id === f) || (p.semesters ?? []).some((s) => `sem:${s.id}` === f);
    if (!fokusSah(ui.fokusHub)) ui.fokusHub = fokusBawaan(p);
    if (!fokusSah(ui.fokus)) ui.fokus = TAB_HUB.includes(ui.tab) ? ui.fokusHub : 'auto';
    if (TAB_HUB.includes(ui.tab) && ui.fokus === 'auto') ui.fokus = ui.fokusHub;
    turunan = hitungTurunan(p, ui.tanggal, ui.fokus);
    if (ui.modal?.jenis === 'slot') {
      const id = ui.modal.slotId;
      if (!turunan.slots.some((s) => s.id === id)) ui.modal = null;
    }
    const n = turunan.jumlahPelanggaran;
    const semua = turunan.masalah.filter((m) => !m.diterima).length;
    const status = lampuBentrok(n);
    const badge = semua === 0 ? '' : `<span class="ml-1 rounded-full px-1.5 text-[11px] font-bold ${n > 0 ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-900'}">${semua}</span>`;
    const diHub = TAB_HUB.includes(ui.tab);
    if (diHub) tabHub = ui.tab;
    const isi =
      ui.tab === 'langsung' ? renderLangsung(ctx)
      : diHub ? renderHub(ctx)
      : ui.tab === 'inspektur' ? bilahSasaran(ctx) + renderInspektur(ctx)
      : ui.tab === 'master' ? renderMaster(ctx)
      : ui.tab === 'impor' ? renderImpor(ctx)
      : ui.tab === 'susun' ? bilahSasaran(ctx) + renderSusun(ctx)
      : ui.tab === 'terapkan' ? renderTerapkan(ctx)
      : ui.tab === 'feedback' ? renderUmpanBalik(ctx)
      : ui.tab === 'panduan' ? `<div class="mx-auto max-w-4xl">${panduanHtml(keadaanPanduanAdmin)}</div>`
      : renderSkemaTab(ctx);
    // posisi gulir matriks/tabel hari dipertahankan (mengubah sel di Jumat tidak boleh melempar tampilan kembali ke Senin)
    const gulirGrid = new Map<string, [number, number]>();
    document.querySelectorAll<HTMLElement>('[data-gulir]').forEach((el) => gulirGrid.set(el.dataset.gulir ?? '', [el.scrollLeft, el.scrollTop]));
    const gulirHalaman = window.scrollY;
    const gulirModal = document.getElementById('dlgSkemaIsi')?.scrollTop ?? 0;
    const gulirSinkron = document.getElementById('snIsi')?.scrollTop ?? 0;
    const ident = identitasEfektif(p);
    terapkanKeDokumen(ident);
    akar.innerHTML = `<header class="kepala-gelap sticky top-0 z-40 border-b-[3px] border-navy-600 bg-navy-900 text-white">
        <div class="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2">
          <div class="flex min-w-0 flex-1 items-center gap-3 sm:flex-none">${logoHtml(ident, 'admin')}
            <div class="min-w-0"><div class="hidden truncate text-[10px] font-bold tracking-[0.14em] text-kuning sm:block">${namaSekolahKapital(ident)}</div><div class="truncate text-base font-bold leading-tight">${esc(ident.aplikasi)} <span class="hidden text-xs font-normal text-sky-200/80 md:inline">· ${esc(p.nama)}</span></div></div>
            <div class="ml-auto sm:ml-1">${status}</div></div>
          <div class="flex w-full items-center gap-1.5 overflow-x-auto sm:ml-auto sm:w-auto sm:gap-2 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
            ${tombolIkon({ href: '#/', ikon: IKON_KEPALA.publik, judul: 'Lihat halaman publik' })}
            ${tombolIkon({ aksi: 'undo', ikon: IKON_KEPALA.urungkan, judul: 'Urungkan (Ctrl+Z)', mati: !riwayat.bisaUndo() })}
            ${tombolIkon({ aksi: 'redo', ikon: IKON_KEPALA.ulangi, judul: 'Ulangi (Ctrl+Y)', mati: !riwayat.bisaRedo() })}
            ${tombolSinkron()}
            ${tombolMenu('impor', menuKepala === 'impor')}
            ${tombolMenu('ekspor', menuKepala === 'ekspor')}</div></div>
        <nav class="hidden bg-navy-800 sm:block"><div class="mx-auto flex max-w-[1600px] overflow-x-auto px-1 xl:gap-1 xl:px-3">${TAB_KEPALA.map((t) => {
          const aktif = t.id === ui.tab || (t.id === 'grid' && diHub);
          const kelas = `inline-flex items-center gap-1.5 whitespace-nowrap border-b-[3px] px-1.5 py-2.5 text-sm font-semibold xl:px-3 ${aktif ? 'border-kuning text-white' : 'border-transparent text-[#c8d6ea] hover:text-white'}`;
          return `<button data-tab="${t.id === 'grid' ? tabHub : t.id}" class="${kelas}${t.ikonSaja ? ' ml-auto' : ''}" ${t.ikonSaja ? `title="${t.label}" aria-label="${t.label}"` : ''}><span class="opacity-80">${t.ikon}</span>${t.ikonSaja ? '' : `<span>${t.label}</span>`}${t.id === 'inspektur' ? badge : t.id === 'feedback' && jumlahBaru() ? `<span class="ml-1 rounded-full bg-sky-500 px-1.5 text-[11px] font-bold text-white">${jumlahBaru()}</span>` : ''}</button>`;
        }).join('')}</div></nav></header>
      <main class="mx-auto max-w-[1600px] px-4 pt-4 ${ui.tab === 'langsung' ? 'pb-1' : 'pb-24 sm:pb-4'}">${spandukSinkron()}${galat ? `<div class="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-800">${esc(galat)}</div>` : ''}${isi}</main>${bilahBawahHp(ui.tab, diHub, tabHub, lainnyaBuka)}${renderPemilih(ctx)}${renderDlgKegiatan(ctx)}${renderDlgSkema(ctx)}${renderSinkron(ctx)}${renderCadangan()}${renderBawaan()}${renderTerapkanCepat(ctx)}${renderMenuKepala(menuKepala)}`;
    letakkanMenu();
    gulirGrid.forEach(([kiri, atas], kunci) => {
      const el = document.querySelector<HTMLElement>(`[data-gulir="${kunci}"]`);
      if (el) {
        el.scrollLeft = kiri;
        el.scrollTop = atas;
      }
    });
    if (window.scrollY !== gulirHalaman) window.scrollTo(0, gulirHalaman);
    segarkanPemilih(ctx);
    segarkanAi();
    segarkanPratinjau(akar, ui.tab === 'langsung', gambar, paksaPratinjau);
    paksaPratinjau = false;
    const modalSkema = document.getElementById('dlgSkemaIsi');
    if (modalSkema) modalSkema.scrollTop = gulirModal;
    const modalSinkron = document.getElementById('snIsi');
    if (modalSinkron) modalSinkron.scrollTop = gulirSinkron;
  }

  const urungkan = () => {
    const x = riwayat.undo(p);
    if (!x) return;
    p = x;
    galat = periksaProyek();
    simpanTertunda();
    gambar();
  };
  const ulangi = () => {
    const x = riwayat.redo(p);
    if (!x) return;
    p = x;
    galat = periksaProyek();
    simpanTertunda();
    gambar();
  };

  /** Berkas JSON dari menu Impor: paket cadangan, berkas admin GitHub, atau proyek lama. */
  async function imporJson(f: File): Promise<void> {
    const teks = await f.text();
    const h = await imporBerkas(ctx, teks);
    if (h.jenis === 'proyek') {
      riwayat.catat(p);
      p = h.proyek;
      ui.entitasId = p.master.rombel[0]?.id ?? '';
      ui.mode = 'rombel';
      ui.tanggal = awalTanggal(p);
      ui.bebanRombel = p.master.rombel[0]?.id ?? '';
      galat = '';
      simpanTertunda();
    } else if (h.jenis === 'galat') galat = `Impor ditolak: ${h.galat}`;
    gambar();
  }

  // ---------------------------------------------------------------- klik & ubah
  akar.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-aksi]');
    // popover tab Beban (pola / menu ⋯) tertutup bila mengeklik di luarnya
    if (ui.bebanPop && !(e.target as HTMLElement).closest('[data-beban-pop]')) {
      ui.bebanPop = undefined;
      if (!el) return gambar();
    }
    // menu Impor/Ekspor tertutup oleh klik apa pun di luar tombol pembukanya (termasuk memilih butirnya)
    if (menuKepala && !(el?.dataset.aksi === 'kpMenu')) {
      menuKepala = '';
      if (!el || !(e.target as HTMLElement).closest('#menuKepala')) gambar();
    }
    if (lainnyaBuka && !(el?.dataset.aksi === 'lainnya')) {
      lainnyaBuka = false;
      if (!el) return gambar();
    }
    if (!el) return;
    if (el.dataset.aksi === 'lainnya') {
      lainnyaBuka = !lainnyaBuka;
      return gambar();
    }
    if (el.dataset.tab) return ctx.ke(el.dataset.tab as Tab);
    switch (el.dataset.aksi) {
      case 'kpMenu': {
        const m = el.dataset.menu as MenuKepala;
        menuKepala = menuKepala === m ? '' : m;
        return gambar();
      }
      case 'kpImporJson': {
        // input berkas dibuat di luar akar: gambar ulang tidak boleh menghapusnya sebelum berkas dipilih
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json,.json';
        inp.addEventListener('change', () => {
          const f = inp.files?.[0];
          if (f) void imporJson(f);
        });
        inp.click();
        return gambar();
      }
      case 'kpImporExcel': return ctx.ke('impor');
      case 'undo': return urungkan();
      case 'redo': return ulangi();
      case 'keInspektur': return ctx.ke('inspektur');
      case 'pratinjauMuatUlang':
        paksaPratinjau = true;
        lupakanTayang();
        return gambar();
      case 'salinTeknis': return salinTeknis(el);
      case 'muat': {
        const set = el.dataset.set as IdDataSekolah | 'contoh';
        if (!confirm('Memuat data ini mengganti draf yang ada di peramban ini. Lanjutkan?')) return;
        return ctx.ganti(pertahankanIdentitas(set === 'contoh' ? migrasiPola(proyekContoh()) : proyekSekolah(set), p));
      }
    }
    void (klikBawaan(ctx, el) || klikIdentitas(ctx, el) || klikUmpanBalik(ctx, el) || klikKaldik(ctx, el) || klikCadangan(ctx, el) || klikSinkron(ctx, el) || klikPemilih(ctx, el) || klikHub(ctx, el) || klikDataset(ctx, el) || klikGrid(ctx, el) || klikInspektur(ctx, el) || klikBeban(ctx, el) || klikMaster(ctx, el) || klikImpor(ctx, el) || klikSusun(ctx, el) || klikTerapkan(ctx, el) || klikSkema(ctx, el));
  });

  akar.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    void (ubahSinkron(ctx, el) || ubahPemilih(ctx, el) || ubahHub(ctx, el) || ubahDataset(ctx, el) || ubahGrid(ctx, el) || ubahBeban(ctx, el) || ubahIdentitas(ctx, el) || ubahUmpanBalik(ctx, el) || ubahKaldikAdmin(ctx, el) || ubahMaster(ctx, el) || ubahImpor(ctx, el) || ubahSusun(ctx, el) || ubahTerapkan(ctx, el) || ubahSkema(ctx, el));
  });

  akar.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset.aksi === 'pmCari') ubahPemilih(ctx, el);
    else if (el.dataset.aksi === 'wkGeser') pratinjauWarna(el);
    else if (ubahUmpanBalik(ctx, el)) return;
    else void masukanTerapkan(el);
  });

  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Escape' && menuKepala) {
      menuKepala = '';
      return gambar();
    }
    if (e.key === 'Escape' && (tutupTerapkanCepat() || tutupSinkron() || tutupBawaan() || tutupCadangan() || tutupPeta() || tutupGambarFeedback())) return gambar();
    if (e.key === 'Escape' && (ui.bebanPop || ui.bebanHapus || ui.bebanSalin) && !ui.pemilih) {
      ui.bebanPop = undefined;
      ui.bebanHapus = undefined;
      ui.bebanSalin = undefined;
      return gambar();
    }
    if (e.key === 'Escape' && (ui.modal || ui.pemilih || ui.dlg || ui.dlgSkema)) {
      ui.modal = null;
      ui.dlgSkema = null;
      ui.pemilih = null;
      ui.dlg = null;
      return gambar();
    }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    const z = e.key.toLowerCase() === 'z';
    if ((e.ctrlKey || e.metaKey) && z && !e.shiftKey) {
      e.preventDefault();
      urungkan();
    } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (z && e.shiftKey))) {
      e.preventDefault();
      ulangi();
    }
  });

  // ---------------------------------------------------------------- seret & lepas
  let seret: Seret | null = null;
  let petaSel: PetaSel = PETA_KOSONG;
  const petunjuk = (): HTMLElement => {
    let el = document.getElementById('petunjuk');
    if (!el) {
      document.body.insertAdjacentHTML('beforeend', '<div id="petunjuk" class="pointer-events-none fixed bottom-4 left-1/2 z-[60] hidden"></div>');
      el = document.getElementById('petunjuk');
    }
    return el as HTMLElement;
  };
  const bersihkan = () => {
    akar.querySelectorAll('.sel-ok,.sel-bad,.sel-paksa,.zona-siap,.zona-aktif').forEach((x) => x.classList.remove('sel-ok', 'sel-bad', 'sel-paksa', 'zona-siap', 'zona-aktif'));
    petunjuk().className = 'hidden';
    akar.classList.remove('sedang-seret');
    seret = null;
    petaSel = PETA_KOSONG;
  };
  
  /** Sel jadwal di bawah penunjuk (kartu bisa menutupi sel, jadi dicari lewat koordinat). */
  const selDi = (e: DragEvent): HTMLElement | null => {
    for (const x of document.elementsFromPoint(e.clientX, e.clientY)) if (x instanceof HTMLElement && x.dataset.sel) return x;
    return null;
  };
  const zonaDi = (e: DragEvent): HTMLElement | null => {
    for (const x of document.elementsFromPoint(e.clientX, e.clientY)) if (x instanceof HTMLElement && x.dataset.kantongZona !== undefined) return x;
    return null;
  };
  /** Slot (satu JP) di bawah penunjuk saat mulai menyeret kartu blok. */
  const jamDipegang = (e: DragEvent, kartu: HTMLElement, ids: string[]): string | undefined => {
    const blok = ids.map((id) => ctx.turunan.slots.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.jam - b.jam);
    if (!blok.length) return undefined;
    // tampilan per kelas: sel jam ada di lapisan bawah kartu
    for (const x of document.elementsFromPoint(e.clientX, e.clientY)) {
      if (x instanceof HTMLElement && x.dataset.sel && x.dataset.jam && !x.contains(kartu)) {
        const pas = blok.find((s) => s.jam === Number(x.dataset.jam) && s.hari === Number(x.dataset.hari));
        if (pas) return pas.id;
      }
    }
    // tampilan semua: kartu membentang mendatar sepanjang blok
    const r = kartu.getBoundingClientRect();
    const rasio = r.width > 0 ? (e.clientX - r.left) / r.width : 0;
    return blok[Math.min(blok.length - 1, Math.max(0, Math.floor(rasio * blok.length)))]?.id;
  };
  akar.addEventListener('dragstart', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-seret]');
    if (!el) return;
    seret = el.dataset.seret === 'beban' ? { bebanId: el.dataset.bebanId } : el.dataset.seret === 'kantong' ? { kantongId: el.dataset.itemId } : { slotId: el.dataset.slotId, slotIds: el.dataset.slotIds?.split(',') };
    // geser per 1 JP (sakelar di bilah grid, atau tahan Alt): hanya jam yang dipegang yang ikut, bukan seluruh blok
    if (seret.slotIds && seret.slotIds.length > 1 && (ctx.ui.geserPerJp || e.altKey)) {
      const satu = jamDipegang(e, el, seret.slotIds);
      if (satu) seret = { slotId: satu, slotIds: [satu] };
    }
    window.setTimeout(() => akar.classList.add('sedang-seret'), 0);
    e.dataTransfer?.setData('text/plain', 'jadwal');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    petaSel = siapkanSeret(ctx, seret);
    akar.querySelectorAll<HTMLElement>('[data-sel]').forEach((td) => {
      const h = hasilSel(petaSel, td);
      if (h) td.classList.add(h.ok ? 'sel-ok' : h.paksa && ctx.ui.tempelPaksa ? 'sel-paksa' : 'sel-bad');
    });
    akar.querySelectorAll<HTMLElement>('[data-kantong-zona]').forEach((z) => z.classList.toggle('zona-siap', !!seret?.slotId));
  });
  akar.addEventListener('dragover', (e) => {
    if (!seret) return;
    const td = selDi(e);
    const h = td ? hasilSel(petaSel, td) : undefined;
    const kotak = petunjuk();
    const zona = zonaDi(e);
    akar.querySelectorAll('.zona-aktif').forEach((z) => z !== zona && z.classList.remove('zona-aktif'));
    const gaya = (warna: string) => `pointer-events-none fixed bottom-4 left-1/2 z-[60] max-w-lg -translate-x-1/2 rounded-xl px-4 py-2 text-sm text-white shadow-lg ${warna}`;
    if (zona && seret.slotId) {
      e.preventDefault();
      zona.classList.add('zona-aktif');
      kotak.className = gaya('bg-sky-600');
      kotak.textContent = seret.slotIds?.length === 1 ? 'Lepas untuk memarkir 1 JP ini ke kantong sementara' : 'Lepas untuk memarkir seluruh blok ke kantong sementara';
    } else if (td && h) {
      const paksa = !h.ok && !!h.paksa && (ctx.ui.tempelPaksa || e.shiftKey);
      if (h.ok || paksa) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      }
      kotak.className = gaya(h.ok ? 'bg-emerald-600' : paksa ? 'bg-amber-600' : 'bg-red-600');
      kotak.textContent = h.ok ? 'Lepas untuk menempatkan di sini' : paksa ? `Tempel paksa (akan bentrok): ${h.alasan[0] ?? ''}` : `${h.alasan[0] ?? 'Tidak bisa ditempatkan di sini'}${h.paksa ? ' — aktifkan "Tempel paksa" atau tahan Shift saat melepas' : ''}`;
    } else kotak.className = 'hidden';
  });
  akar.addEventListener('drop', (e) => {
    if (!seret) return;
    const zona = zonaDi(e);
    if (zona && seret.slotId) {
      e.preventDefault();
      const id = seret.slotId;
      const satu = seret.slotIds?.length === 1;
      bersihkan();
      parkirKeKantong(ctx, id, satu ? 'satu' : 'semua');
      return;
    }
    const td = selDi(e);
    if (!td) return;
    e.preventDefault();
    const s = seret;
    const hari = Number(td.dataset.hari);
    const jam = Number(td.dataset.jam);
    bersihkan();
    lepas(ctx, s, hari, jam, !!ctx.ui.tempelPaksa || e.shiftKey);
  });
  akar.addEventListener('dragend', bersihkan);

  gambar();
  pasangPanduan(akar, keadaanPanduanAdmin);
  pasangPetaRuang(akar, ctx);
  pasangAi(ctx);
  void muatDaftarDataset(ctx);
  muatFeedbackAwal(ctx);
  // status Lokal/Repo di tombol Sinkron
  dengarBrankas(() => {
    if (document.querySelector('[data-sambung]')?.getAttribute('data-sambung') !== keadaanSambung()) gambar();
  });
  void muatBrankas().catch(() => undefined);
}
