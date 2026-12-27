import { namaKelas } from './namaKelas';
import { aturanEfektif } from '../model/aturanKegiatan';
import { selisihJadwal, teksSelisih } from '../mesin/selisih';
import { ruangDiluarPrioritas, type HasilSusun, type Kemajuan } from '../mesin/solver';
import type { Beban, Proyek, Slot } from '../model/tipe';
import type { AturanPekan } from '../model/aturanKegiatan';
import type { Fokus } from '../model/simpul';
import { ringkasKode, tombolPemilih } from './pemilih';
import { esc } from './util';
import { polaUntukTanggal } from '../model/kalender';
import { kalenderFokus, modelWarisan, terdampak, versiSemester } from '../model/simpul';
import type { Konteks, Turunan } from './konteks';
import { laporanRuang, type LaporanJenis } from '../mesin/laporanRuang';
import { NAMA_HARI } from '../model/tipe';
import { abaikanPrioritasEfektif, ruangKelasEfektif } from '../model/ruangKelas';
import { statistikRuang } from '../mesin/statistikRuang';
import { kartuRuang, statistikRuangHtml, tukarTempat } from './statistikRuang';
import { adaAkses, denganPrioritas, kompilasiAkses } from '../model/akses';
import { denganAturan } from '../model/aturanKegiatan';
import { kategoriMapel } from '../model/kategoriMapel';
import { NAMA_TINGKAT, kategoriKejuruan, PERILAKU_TETAP_PENYUSUN, TINGKAT_BOBOT, preferensiEfektif, ringkasPreferensi, tingkatDari, type KunciBobot } from '../mesin/preferensi';

/** Biaya menggeser pertemuan dari jadwal awal menurut tingkat keberanian (0 hati-hati … 2 berani). */
export const BIAYA_BERANI = [40, 12, 3];
export const NAMA_BERANI = ['Hati-hati (hanya yang perlu bergeser)', 'Sedang (boleh menggeser demi kerapian)', 'Berani (menggeser banyak demi kerapian)'];

type Mode = 'nol' | 'lengkapi' | 'induk' | 'pertahankan';
interface Status {
  mode: Mode;
  detik: number;
  /** ruang prioritas beban boleh diganti ruang lain yang diizinkan bila penuh atau terkunci */
  lunak: boolean;
  /** seberapa berani menggeser jadwal yang ada (mode pertahankan / induk): 0 hati-hati, 1 sedang, 2 berani */
  berani: number;
  jalan: boolean;
  kemajuan: Kemajuan | null;
  hasil: HasilSusun | null;
  /** beban yang dipakai pada penyusunan terakhir (pada kegiatan: beban kegiatan, bukan beban induk) */
  bebanHasil: Beban[];
  /** jadwal sebelum penyusunan terakhir (untuk melaporkan yang bergeser) */
  lama: Slot[];
  galat: string;
}
const st: Status = { mode: 'nol', detik: 0, lunak: true, berani: 0, jalan: false, kemajuan: null, hasil: null, bebanHasil: [], lama: [], galat: '' };
let pekerja: PekerjaSusun | null = null;

const bar = (m: Kemajuan | null) => {
  const pct = m && m.total ? Math.round((m.terjadwal / m.total) * 100) : 0;
  return `<div class="h-2 overflow-hidden rounded-full bg-slate-200"><div class="h-full bg-emerald-500 transition-all" style="width:${pct}%"></div></div>
    <div class="mt-1 text-xs text-slate-600">${m ? `${m.terjadwal} dari ${m.total} JP tertempatkan · biaya ${m.biaya} · ${(m.ms / 1000).toFixed(1)} dtk` : 'Memulai…'}</div>`;
};

const NAMA_JENIS: Record<LaporanJenis['jenis'], string> = { teori: 'Ruang teori', praktik: 'Lab / Bengkel', lab: 'Lab / Bengkel', lapangan: 'Lapangan', nonbelajar: 'Bukan ruang belajar' };

/** Laporan ruang: vonis dulu, lalu satu baris per jenis ruang; peta jam dan mapel pemakai dilipat di Rincian. */
export function laporanRuangHtml(k: Konteks): string {
  const t = k.turunan;
  const p = denganAturan(k.p, t.periode, t.semester);
  const aktif = t.beban.filter((b) => !t.rombelTidakAktif.has(b.rombelId));
  const prio = adaAkses({ akses: k.p.akses }, t.semester, t.periode) ? kompilasiAkses({ master: k.p.master, akses: k.p.akses, beban: k.p.beban }, t.semester, t.periode).prioritas : {};
  // pekan penuh: hari libur tetap dihitung (skemaGrid), agar kebutuhan sepekan tidak dibandingkan dengan pekan terpotong
  const bebanRuang = denganPrioritas(aktif, prio);
  const r = laporanRuang(p, bebanRuang, t.slots, t.skemaGrid, t.aturan);
  const maks = Math.max(0, ...r.jamPerHari);
  const jpSepekan = r.jamPerHari.reduce((a, b) => a + b, 0);
  const adaLibur = t.skemaPerHari.some((s, i) => !s && !!t.skemaGrid[i]);

  // keadaan jadwal sekarang (fakta), terpisah dari perkiraan kapasitas
  const terisi = new Map<string, number>();
  for (const s of t.slots) terisi.set(s.bebanId, (terisi.get(s.bebanId) ?? 0) + 1);
  const tatapMuka = aktif.filter((b) => !b.nonTatapMuka);
  const jpTotal = tatapMuka.reduce((a, b) => a + b.jp, 0);
  const belumMasuk = tatapMuka.reduce((a, b) => a + Math.max(0, b.jp - (terisi.get(b.id) ?? 0)), 0);
  const tanpaRuang = r.tanpaRuangJp;
  const ganda = t.masalah.filter((m) => m.jenis === 'bentrok-ruang' && !m.diterima).length;
  const takMuat = r.jenis.reduce((a, j) => a + j.takMuatJp, 0) + r.tanpaJenis.reduce((a, x) => a + x.jp, 0);

  type Nada = 'aman' | 'awas' | 'gawat';
  const kotak: Record<Nada, string> = { aman: 'border-emerald-300 bg-emerald-50 text-emerald-900', awas: 'border-amber-300 bg-amber-50 text-amber-900', gawat: 'border-red-300 bg-red-50 text-red-900' };
  const lencana: Record<Nada, string> = { aman: 'bg-emerald-100 text-emerald-800', awas: 'bg-amber-100 text-amber-800', gawat: 'bg-red-100 text-red-800' };
  const vonis: { nada: Nada; judul: string; ket: string; singkat: string } = takMuat > 0 && (belumMasuk > 0 || tanpaRuang > 0 || !!r.tanpaJenis.length)
    ? { nada: 'gawat', singkat: `kurang ${takMuat} JP`, judul: `Ruang kurang: sekitar ${takMuat} JP tidak akan muat`, ket: 'Tambah ruang, izinkan jenis ruang cadangan di Master Data › Mapel, atau longgarkan aturan di Akses ruang.' }
    : tanpaRuang > 0 || ganda > 0
      ? { nada: 'gawat', singkat: 'ada yang perlu dibetulkan', judul: 'Ada pelajaran yang ruangnya belum beres', ket: `${[tanpaRuang ? `${tanpaRuang} JP belum punya ruang` : '', ganda ? `${ganda} kali satu ruang dipakai dua kelas sekaligus` : ''].filter(Boolean).join(' dan ')}. Lihat daftarnya di lampu bentrok, atau jalankan Susun dengan cara Pertahankan.` }
      : belumMasuk > 0
        ? { nada: 'awas', singkat: `${belumMasuk} JP belum dijadwalkan`, judul: 'Ruang cukup, tetapi jadwal belum lengkap', ket: `${belumMasuk} dari ${jpTotal} JP belum masuk jadwal. Jalankan Susun dengan cara Lengkapi.` }
        : { nada: 'aman', singkat: 'cukup', judul: 'Ruang cukup, tidak ada yang perlu dikerjakan', ket: `Semua ${jpTotal} JP sepekan sudah dapat ruang dan tidak ada ruang yang dipakai dua kelas sekaligus.` };

  const dipakai = r.jenis.filter((j) => j.kapasitasJp > 0 && (j.kebutuhanJp > 0 || j.terpakaiJp > 0));
  const stat = statistikRuang(p, r, bebanRuang, t.slots, r.muatRuang);
  const lencanaJenis = (jenis: LaporanJenis['jenis']) => {
    const j = dipakai.find((y) => y.jenis === jenis) as LaporanJenis;
    const [nada, label]: [Nada, string] = j.takMuatJp > 0 && vonis.nada === 'gawat' ? ['gawat', 'Kurang'] : j.kebutuhanJp > j.kapasitasJp ? ['awas', 'Dibantu ruang lain'] : j.terpakaiJp / j.kapasitasJp >= 0.85 ? ['awas', 'Padat'] : ['aman', 'Longgar'];
    return `<span class="lencana shrink-0 ${lencana[nada]}">${label}</span>`;
  };
  const sel = (u: number, tersedia: number, ada: boolean): string => {
    if (!ada) return '<td class="border border-white bg-slate-100"></td>';
    const warna = tersedia === 0 ? (u > 0 ? 'bg-red-300 text-red-900' : 'bg-slate-200 text-slate-500') : u >= tersedia ? 'bg-red-200 text-red-900' : u >= tersedia * 0.7 ? 'bg-amber-100 text-amber-900' : u > 0 ? 'bg-emerald-100 text-emerald-900' : 'bg-white text-slate-300';
    return `<td class="border border-white px-0 text-center ${warna}" title="${u} dari ${tersedia} ruang terpakai">${u}</td>`;
  };
  const peta = (j: LaporanJenis) => `<table class="mt-1 text-[10px]"><thead><tr><th></th>${Array.from({ length: maks }, (_, i) => `<th class="w-6 font-medium text-slate-500">${i + 1}</th>`).join('')}</tr></thead><tbody>${r.jamPerHari
    .map((jm, h) => `<tr><th class="pr-1.5 text-left font-medium text-slate-600">${esc(NAMA_HARI[h] ?? `H${h + 1}`)}</th>${Array.from({ length: maks }, (_, i) => sel((j.peta[h] as number[])[i] ?? 0, (j.tersedia[h] as number[])[i] ?? 0, i < jm)).join('')}</tr>`)
    .join('')}</tbody></table>`;
  // legenda peta: batasnya sama dengan warna di sel() (kuning mulai 70% dari ruang yang tersedia, merah = semua)
  const legendaPeta = (j: LaporanJenis) => {
    const n = j.jumlahRuang - j.jumlahBersama;
    if (!n) return '';
    const kuning = Math.ceil(n * 0.7);
    const rentang = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);
    const butir = (warna: string, isi: string) => `<span class="inline-flex items-center gap-1"><span class="inline-block h-3 w-3 shrink-0 rounded-sm ${warna}"></span>${isi}</span>`;
    const adaKunci = j.tersedia.some((h, i) => h.some((t, jam) => jam < (r.jamPerHari[i] as number) && t < n));
    return `<div class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600" data-legenda-peta>${kuning > 1 ? butir('bg-emerald-100', `<b>${rentang(1, kuning - 1)}</b> masih longgar`) : ''}${kuning < n ? butir('bg-amber-100', `<b>${rentang(kuning, n - 1)}</b> hampir penuh`) : ''}${butir('bg-red-200', `<b>${n}</b> penuh`)}</div>${adaKunci ? '<div class="text-xs text-slate-500">Pada jam yang ada ruang dikunci, batas warnanya mengikuti ruang yang tersisa.</div>' : ''}`;
  };
  const rincian = dipakai
    .map((j) => `<div class="mt-3"><div class="text-xs font-semibold">${NAMA_JENIS[j.jenis]} <span class="font-normal text-slate-500">· angka dari ${j.jumlahRuang - j.jumlahBersama} ruang</span></div>${legendaPeta(j)}${j.pemakai.length ? `<div class="text-xs text-slate-500">Mapel terbanyak yang mengutamakannya: ${j.pemakai.map((x) => `${esc(x.mapel)} ${x.jp} JP`).join(', ')}.</div>` : ''}<div class="overflow-x-auto">${peta(j)}</div></div>`)
    .join('');
  const tanpa = r.tanpaJenis.length ? `<div class="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">Beban tanpa ruang yang cocok: ${r.tanpaJenis.map((x) => `${esc(x.mapel)} ${x.jp} JP`).join(', ')}. Periksa jenis ruang mapel atau tambahkan ruang.</div>` : '';
  if (!dipakai.length && !tanpa) return `<details class="mt-3 rounded-lg border border-slate-200 p-3 text-sm"><summary class="cursor-pointer select-none font-semibold">Laporan ruang</summary><div class="mt-2 text-slate-500">Belum ada ruang yang dijadwalkan.</div></details>`;
  return `<details class="mt-3 rounded-lg border border-slate-200 p-3 text-sm" data-laporan-ruang><summary class="cursor-pointer select-none font-semibold">Laporan ruang <span class="font-normal ${vonis.nada === 'aman' ? 'text-emerald-700' : vonis.nada === 'awas' ? 'text-amber-700' : 'text-red-700'}">· ${vonis.singkat}</span></summary>
    <div class="mt-2 rounded-lg border p-3 ${kotak[vonis.nada]}"><div class="font-bold">${vonis.judul}</div><div class="mt-0.5 text-xs">${vonis.ket}</div></div>
    <div class="mt-2">${kartuRuang(r, stat, lencanaJenis)}</div>${tukarTempat(stat)}${tanpa}
    <div class="mt-1 text-xs text-slate-500">JP = jam pelajaran per pekan; sepekan penuh ada ${jpSepekan} jam per ruang.${adaLibur ? ' Pekan yang sedang dibuka ada hari libur, tetapi hitungan tetap memakai pekan penuh.' : ''}</div>
    ${statistikRuangHtml(r, stat, NAMA_HARI, rincian)}</details>`;
}

export function renderSusun(k: Konteks): string {
  const p = k.p;
  const versi = k.turunan.versi;
  const kini = k.turunan.slots.length;
  const tdkAktif = k.turunan.rombelTidakAktif;
  const polaAktif = polaUntukTanggal(k.ui.tanggal, { ...p, kalender: kalenderFokus(p, k.ui.fokus) }).pola;
  const pola = polaAktif.map((id) => p.skema.find((s) => s.id === id)?.nama.replace(/ Jam\/Hari/, '') ?? '?').join(' · ');
  const kegiatanAktif = !!k.turunan.periode && modelWarisan(k.turunan.periode);
  const tanpaKelasSendiri = kegiatanAktif && (k.turunan.periode?.rombelTerdampak?.length ?? 0) === 0;
  const peringatanKelas = tanpaKelasSendiri
    ? '<div class="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><b>Belum ada kelas berjadwal sendiri di kegiatan ini.</b> Semua kelas masih mengikuti jadwal induk, jadi tidak ada yang disusun (hasilnya selalu sama dengan jadwal sekarang). Buka <b>Periode &amp; Jadwal → kegiatan ini → Kelas</b> dan pilih <b>Jadwal sendiri</b> untuk kelas yang ikut kegiatan, lalu susun di sini.</div>'
    : '';
  const ubin = (nilai: Mode, judul: string, ket: string) => `<label class="block cursor-pointer"><input type="radio" name="modeSusun" value="${nilai}" class="peer sr-only" ${st.mode === nilai ? 'checked' : ''}><span class="block h-full rounded-xl border border-slate-200 bg-white p-2.5 transition peer-checked:border-navy-600 peer-checked:bg-blue-50 peer-checked:ring-1 peer-checked:ring-navy-600 peer-focus-visible:ring-2 peer-focus-visible:ring-navy-600"><span class="block text-sm font-bold text-slate-800">${judul}</span><span class="mt-0.5 block text-xs leading-snug text-slate-500">${ket}</span></span></label>`;
  const judulKartu = (no: number, judul: string, ket = '') => `<div class="mb-2 flex items-center gap-2"><span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy-600 text-xs font-bold text-white">${no}</span><h3 class="text-base font-bold">${judul}</h3>${ket ? `<span class="ml-auto text-xs text-slate-500">${ket}</span>` : ''}</div>`;
  const barisPilihan = (judul: string, pendek: string, kontrol: string) => `<div class="flex items-center justify-between gap-3 border-t border-slate-100 py-2 first:border-0"><div class="min-w-0"><div class="text-sm font-medium">${judul}</div><div class="text-xs leading-snug text-slate-500">${pendek}</div></div><div class="shrink-0">${kontrol}</div></div>`;
  const opsi = `${peringatanKelas}
    <div class="kartu mt-3 p-3">${judulKartu(1, 'Mode', `${kini} slot sekarang`)}
      <div class="grid gap-2 sm:grid-cols-2 ${kegiatanAktif ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}">
        ${ubin('nol', 'Susun dari nol', `Mengganti seluruh jadwal versi “${esc(versi?.nama ?? '—')}”.`)}
        ${ubin('lengkapi', 'Lengkapi', 'Slot yang ada dipertahankan, hanya sisa JP diisi.')}
        ${ubin('pertahankan', 'Pertahankan jadwal', 'Perubahan seminimal mungkin: hanya yang bentrok, kelebihan, atau belum tertempatkan yang digeser. Cocok setelah mengubah beban, guru, atau aturan.')}
        ${kegiatanAktif ? ubin('induk', 'Mulai dari jadwal induk', 'Kelas terdampak mulai dari jadwal induk; hanya yang melanggar aturan kegiatan (ruang terkunci, pengawas) yang digeser.') : ''}</div>
      ${st.mode === 'pertahankan' || st.mode === 'induk' ? `<div class="mt-2">${barisPilihan('Seberapa berani menggeser', 'Makin berani, penyusun makin leluasa memindahkan pelajaran kelas lain agar rapi, tanpa mulai dari nol.', `<select id="beraniSusun" class="isian !w-36" aria-label="Seberapa berani menggeser jadwal yang ada">${NAMA_BERANI.map((n, i) => `<option value="${i}" ${st.berani === i ? 'selected' : ''}>${n.replace(/ \(.*\)/, '')}</option>`).join('')}</select>`)}<div class="text-[11px] text-slate-500">${esc(NAMA_BERANI[st.berani] ?? '')}</div></div>` : ''}</div>
    <div class="kartu mt-3 p-3">${judulKartu(2, 'Waktu')}
      ${barisPilihan('Batas waktu menyusun', st.detik === 0 ? 'Berhenti sendiri bila 15 detik tanpa perbaikan (paling lama 4 menit). Lebih lama = lebih rapi.' : 'Batas keras: berhenti pada waktu itu dengan hasil terbaik. Lebih lama = lebih rapi.', `<select id="detikSusun" class="isian !w-32" aria-label="Waktu menyusun">${[0, 10, 20, 40, 120].map((x) => `<option value="${x}" ${st.detik === x ? 'selected' : ''}>${x === 0 ? 'Otomatis' : `${x} detik`}</option>`).join('')}</select>`)}
      ${barisPilihan('Ruang prioritas boleh diganti', kegiatanAktif ? 'Pada kegiatan, ruang prioritas hanya pilihan utama: bila penuh atau terkunci, dipakai ruang lain yang diizinkan.' : 'Pada jadwal reguler, ruang prioritas dijaga ketat: ruang lain hanya dipakai bila ada JP yang tidak muat. Matikan agar ruang prioritas wajib.', `<label class="inline-flex min-h-10 min-w-10 items-center justify-center"><input type="checkbox" id="lunakSusun" class="h-5 w-5" ${st.lunak ? 'checked' : ''} aria-label="Ruang prioritas boleh diganti"></label>`)}
      <div class="mt-1 text-[11px] text-slate-500">Ruang terlarang tetap tidak dipakai. Di ponsel penyusunan bisa lebih lambat daripada di komputer.</div></div>`;
  const pref = preferensiEfektif(p.preferensiSusun);
  const kodeMapel = new Set(p.master.mapel.map((m) => m.kode));
  const kodeTakDikenal = pref.kodeMapelPagi.filter((x) => !kodeMapel.has(x));
  const mapelKejuruan = p.master.mapel.filter((m) => kategoriKejuruan(kategoriMapel(m, p.master.mapel), pref.kategoriKejuruan));
  const nKejuruan = mapelKejuruan.length;
  const contohKejuruan = `${mapelKejuruan.slice(0, 6).map((m) => m.kode).join(', ')}${nKejuruan > 6 ? ', …' : ''}`;
  const opsiJam = [...new Set([...Array.from({ length: 9 }, (_, i) => `${String(10 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`), pref.batasPagi])].sort();
  const rinci: { kunci: KunciBobot; judul: string; pendek: string; penuh: string }[] = [
    { kunci: 'lubangGuru', judul: 'Jam kosong guru seminim mungkin', pendek: 'Guru tidak menunggu lama di antara jam mengajar.', penuh: 'Guru tidak menunggu lama di antara dua jam mengajar pada hari yang sama.' },
    { kunci: 'lubangRombel', judul: 'Jam kosong kelas seminim mungkin', pendek: 'Kelas tidak punya jam kosong di tengah hari.', penuh: 'Kelas tidak punya jam kosong di tengah hari.' },
    { kunci: 'ruangTetap', judul: 'Satu kelas satu ruang seharian', pendek: 'Kelas memakai satu ruang sepanjang hari (bawaan Tinggi).', penuh: 'Bawaan Tinggi: kelas memakai satu ruang sepanjang hari dan baru berpindah bila terpaksa. Mapel yang terikat ruang tertentu (ruang prioritas, mis. PMM di B3 atau PSRT di D1) dikecualikan; kelas yang punya mapel seperti itu memakai ruangnya untuk mapel lain pada hari itu.' },
    { kunci: 'hariKejuruan', judul: 'Hari kejuruan utuh', pendek: 'Sehari penuh kejuruan (lab/bengkel) atau penuh teori. Bawaan Abaikan.', penuh: 'Dalam sehari, kelas diusahakan mendapat mapel kejuruan seharian (di lab/bengkel) atau mapel teori seharian (di ruang teori). Mapel teori baru menumpang lab/bengkel kelasnya pada hari yang sebagian besar kejuruan (sisa JP kejuruan). Pertemuan mapel kejuruan yang sama boleh berkumpul di satu hari. Ruang terlarang tetap tidak dipakai. Bawaan Abaikan.' },
    { kunci: 'gantiRuang', judul: 'Kelas tidak sering pindah ruang', pendek: 'Ruang sama pada jam-jam berurutan.', penuh: 'Kelas diusahakan tetap di ruang yang sama pada jam-jam berurutan; berpindah ruang antara dua pelajaran dihitung kurang rapi.' },
    { kunci: 'mapelSamaSehari', judul: 'Mapel yang sama tidak dua kali sehari', pendek: 'Mapel tersebar di hari berbeda (kecuali satu pertemuan berurutan).', penuh: 'Mapel yang sama di satu kelas diusahakan tersebar di hari berbeda (kecuali satu pertemuan berurutan).' },
    { kunci: 'mapelPagi', judul: 'Mapel pagi selesai sebelum batas jam', pendek: 'Mapel di "Kode mapel pagi" selesai sebelum batas pagi.', penuh: 'Mapel di bawah ini diusahakan selesai sebelum batas jam; jam yang melewati batas dihitung kurang rapi.' },
    { kunci: 'kelasMulaiAwal', judul: 'Kelas mulai dari jam pertama', pendek: 'Tidak ada jam kosong di awal hari.', penuh: 'Kelas tidak punya jam kosong di awal hari; pelajaran sedikit didorong ke jam-jam awal.' },
    { kunci: 'potongIstirahat', judul: 'Pertemuan tidak terpotong istirahat', pendek: 'Dua JP atau lebih berurutan tidak dipisah istirahat.', penuh: 'Dua JP atau lebih yang berurutan diusahakan tidak dipisah jam istirahat.' },
    { kunci: 'guruPenuh', judul: 'Guru tidak melebihi batas JP sehari', pendek: 'JP di atas batas dihitung kurang rapi (tidak dilarang).', penuh: 'Tiap JP guru di atas batas di bawah ini dihitung kurang rapi (tidak dilarang).' },
  ];
  const baris = (r: (typeof rinci)[number]) => barisPilihan(r.judul, r.pendek, `<select class="isian !w-28" data-pref="${r.kunci}" aria-label="${esc(r.judul)}">${NAMA_TINGKAT.map((n, i) => `<option value="${i}" ${tingkatDari(r.kunci, pref[r.kunci]) === i ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
  const isian = (judul: string, pendek: string, kelasPendek: string, input: string) => barisPilihan(judul, `<span class="${kelasPendek}">${pendek}</span>`, input);
  const lainnya = `<details class="mt-2 rounded-lg border border-slate-200 px-3 py-1 text-sm" ${p.preferensiSusun ? 'open' : ''}><summary class="cursor-pointer select-none py-1.5 font-semibold">Pengaturan kerapian lainnya</summary>
      ${rinci.slice(4).map(baris).join('')}
      ${isian('Mapel pagi', `${kodeTakDikenal.length ? `Kode lama tidak ada di data mapel: ${esc(kodeTakDikenal.join(', '))} (hilang bila Anda memilih ulang). ` : ''}Dipilih dari data mapel. PJOK memakai kode PJO.`, kodeTakDikenal.length ? 'text-amber-700' : '', tombolPemilih('prefMapelPagi', 'pref', ringkasKode(pref.kodeMapelPagi, 'mapel', 3), 'Belum ada', '!w-36'))}
      ${isian('Batas pagi (jam)', 'Pelajaran pagi diusahakan berakhir paling lambat jam ini.', '', `<select class="isian !w-28" data-pref="batasPagi" aria-label="Batas pagi">${opsiJam.map((j) => `<option value="${j}" ${pref.batasPagi === j ? 'selected' : ''}>${j}</option>`).join('')}</select>`)}
      ${isian('Batas JP guru per hari', 'Bawaan 8 JP.', '', `<select class="isian !w-24" data-pref="batasJpGuru" aria-label="Batas JP guru per hari">${Array.from({ length: 11 }, (_, i) => i + 4).map((n) => `<option value="${n}" ${pref.batasJpGuru === n ? 'selected' : ''}>${n} JP</option>`).join('')}</select>`)}
      ${isian('Kategori mapel kejuruan', `Dipilih dari kategori di Master Data › Mapel. Saat ini cocok dengan ${nKejuruan} mapel${nKejuruan ? ` (${esc(contohKejuruan)})` : ''}.`, nKejuruan ? '' : 'text-amber-700', tombolPemilih('prefKategori', 'pref', ringkasKode(pref.kategoriKejuruan, 'kategori', 2), 'Belum ada', '!w-40'))}</details>`;
  const preferensi = `<div class="kartu mt-3 p-3">${judulKartu(3, 'Kerapian yang diutamakan', p.preferensiSusun ? '<span class="lencana bg-amber-100 text-amber-800">diubah</span>' : '')}
      <div class="mb-1 text-xs text-slate-500">Hal yang diusahakan penyusun, tidak pernah mengalahkan aturan wajib (tanpa bentrok guru, kelas, ruang; guru tidak tersedia; ruang terlarang). Berlaku juga untuk penyusunan lewat asisten AI. Tersimpan di data admin, tidak ikut terbit.</div>
      ${rinci.slice(0, 4).map(baris).join('')}
      ${lainnya}
      <details class="mt-2 rounded-lg bg-slate-50 p-2 text-xs"><summary class="cursor-pointer font-semibold text-slate-700">Penjelasan lengkap setiap pilihan kerapian</summary><dl class="mt-1 space-y-1 text-slate-600">${rinci.map((r) => `<div><dt class="font-semibold text-slate-700">${esc(r.judul)}</dt><dd>${esc(r.penuh)}</dd></div>`).join('')}</dl></details>
      ${p.preferensiSusun ? '<div class="mt-3"><button class="tombol" data-aksi="prefBawaan">Kembalikan ke bawaan</button></div>' : ''}
      <details class="mt-3 rounded-lg bg-slate-50 p-2 text-xs"><summary class="cursor-pointer font-semibold text-slate-700">Perilaku tetap penyusun (tanpa tombol)</summary><ul class="mt-1 list-disc pl-5 text-slate-600">${PERILAKU_TETAP_PENYUSUN.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details></div>`;
  let bagian = '';
  if (st.jalan) {
    bagian = `<div class="mt-4 rounded-lg bg-slate-50 p-3" id="kemajuanSusun">${bar(st.kemajuan)}</div>
      <div class="mt-3"><button class="tombol" data-aksi="susunBatal">Batalkan</button></div>`;
  } else {
    bagian = '';
  }
  if (st.galat) bagian += `<div class="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">${esc(st.galat)}</div>`;
  const h = st.hasil;
  if (h && !st.jalan) {
    const rb = new Map(p.master.rombel.map((r) => [r.id, r.kode]));
    const mp = new Map(p.master.mapel.map((m) => [m.id, m.kode]));
    const gr = new Map(p.master.guru.map((g) => [g.id, g.kode]));
    const bebanById = new Map(st.bebanHasil.map((b) => [b.id, b]));
    const ruangKode = new Map(p.master.ruang.map((r) => [r.id, r.kode]));
    const pindah = ruangDiluarPrioritas({ ...p, beban: st.bebanHasil }, h.slots)
      .map((x) => ({ x, b: bebanById.get(x.bebanId) }))
      .filter((y) => y.b)
      .sort((a, b) => (rb.get(a.b?.rombelId ?? '') ?? '').localeCompare(rb.get(b.b?.rombelId ?? '') ?? ''));
    const pindahJp = pindah.reduce((a, y) => a + y.x.jp, 0);
    const kodeRuang = (ids: string[]) => ids.map((id) => ruangKode.get(id) ?? '?').join(', ');
    const pindahHtml = pindah.length
      ? `<div class="mt-3"><div class="mb-1 text-sm font-semibold">${pindah.length} beban memakai ruang di luar prioritas (${pindahJp} JP) — mohon diperiksa</div>
        <div class="max-h-60 overflow-auto rounded-lg border border-slate-200"><table class="w-full text-xs">${pindah
          .map(({ x, b }) => `<tr class="border-t border-slate-100 first:border-0"><td class="px-2 py-1 font-semibold">${namaKelas(p, rb.get(b?.rombelId ?? '') ?? '?')}</td><td class="px-2 py-1 font-mono">${esc(mp.get(b?.mapelId ?? '') ?? '?')}</td><td class="px-2 py-1 font-mono text-slate-500">${esc(gr.get(b?.guruId ?? '') ?? '?')}</td><td class="px-2 py-1 text-right">${x.jp} JP</td><td class="px-2 py-1 text-slate-600">prioritas ${esc(kodeRuang(b?.ruangPrioritas ?? []))} → dipakai ${esc(kodeRuang(x.ruangIds))}</td></tr>`)
          .join('')}</table></div></div>`
      : '';
    const baris = h.sisa
      .map((s) => ({ s, b: bebanById.get(s.bebanId) }))
      .filter((x) => x.b)
      .sort((a, b) => (rb.get(a.b?.rombelId ?? '') ?? '').localeCompare(rb.get(b.b?.rombelId ?? '') ?? ''));
    const selisihHtml = `<div class="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">${esc(teksSelisih(selisihJadwal(st.lama, h.slots, new Set(st.bebanHasil.map((b) => b.id))), st.lama.length > 0))}</div>`;
    const kapasitas = h.peringatan.length
      ? `<div class="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><div class="mb-1 font-semibold">Kapasitas jam</div><ul class="list-disc space-y-0.5 pl-5">${h.peringatan.slice(0, 40).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`
      : '';
    const sisa = baris.length
      ? `<div class="mt-3"><div class="mb-1 text-sm font-semibold">${baris.length} beban belum penuh (${h.total - h.terjadwal} JP) — perlu keputusan Anda</div>
        <div class="max-h-80 overflow-auto rounded-lg border border-slate-200"><table class="w-full text-xs">${baris
          .map(({ s, b }) => `<tr class="border-t border-slate-100 first:border-0"><td class="px-2 py-1 font-semibold">${namaKelas(p, rb.get(b?.rombelId ?? '') ?? '?')}</td><td class="px-2 py-1 font-mono">${esc(mp.get(b?.mapelId ?? '') ?? '?')}</td><td class="px-2 py-1 font-mono text-slate-500">${esc(gr.get(b?.guruId ?? '') ?? '?')}</td><td class="px-2 py-1 text-right">${s.jpSisa} JP</td><td class="px-2 py-1 text-slate-600">${esc(s.alasan)}</td></tr>`)
          .join('')}</table></div></div>`
      : '<div class="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Semua JP tertempatkan.</div>';
    bagian += `<div class="mt-5 rounded-xl border border-slate-200 p-4">
      <div class="flex flex-wrap items-center gap-3"><div class="text-base font-bold">Hasil: ${h.terjadwal} dari ${h.total} JP tertempatkan</div><div class="text-xs text-slate-500">0 bentrok · ${(h.ms / 1000).toFixed(1)} dtk · biaya kerapian ${h.biaya} (makin kecil makin rapi)</div>
        <div class="ml-auto flex gap-2"><button class="tombol !bg-emerald-600 !text-white" data-aksi="susunTerapkan">Terapkan ke jadwal</button><button class="tombol" data-aksi="susunBuang">Buang</button></div></div>
      ${selisihHtml}${kapasitas}${sisa}${pindahHtml}
      <div class="mt-2 text-xs text-slate-500">Menerapkan dapat dibatalkan dengan Urungkan. Hasil dilihat dulu di Periode & Jadwal (Grid jadwal) setelah diterapkan.</div></div>`;
  }
  void TINGKAT_BOBOT;
  const ringkasMode = { nol: 'Susun dari nol', lengkapi: 'Lengkapi', pertahankan: 'Pertahankan jadwal', induk: 'Mulai dari jadwal induk' }[st.mode];
  const mulai = st.jalan ? '' : `<div class="sticky bottom-20 z-20 mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 p-2.5 max-sm:pr-16 shadow-sm backdrop-blur sm:bottom-2"><div class="min-w-0 flex-1 text-xs text-slate-600"><b class="text-slate-800">${ringkasMode}</b> · ${st.detik === 0 ? 'waktu otomatis' : `${st.detik} detik`} · ${k.turunan.beban.filter((b) => !b.nonTatapMuka).length} beban</div><button class="tombol !bg-navy-600 !text-white" data-aksi="susunMulai" ${k.turunan.beban.length === 0 ? 'disabled' : ''}>Mulai menyusun</button></div>`;
  return `<h2 class="mb-1 text-lg font-bold">Susun Otomatis</h2>
    <div class="text-sm text-slate-600">Sasaran: <b>${esc(versi?.nama ?? '—')}</b> · kapasitas jam mengikuti ${esc(pola)} (Senin–Jum'at, tanggal acuan ${esc(k.ui.tanggal)})${tdkAktif.size ? ` · ${tdkAktif.size} rombel tidak aktif (PKL) dilewati` : ''}.</div>
    <details class="mt-1 text-xs text-slate-500"><summary class="cursor-pointer select-none font-semibold text-slate-600">Cara kerja</summary><div class="mt-1">Menempatkan JP semua beban tatap muka ke versi sasaran tanpa bentrok guru, rombel, atau ruang, dengan memperhatikan guru tidak tersedia, ruang terlarang, jenis ruang per mapel, pola pertemuan, dan kelompok paralel. Yang tidak muat <b>tidak dipaksakan</b>: dilaporkan beserta alasannya. Sasaran (induk atau kegiatan) dipilih di halaman Periode &amp; Jadwal; pada kegiatan, kelas yang ikut induk tidak disusun ulang.</div></details>
    ${opsi}${preferensi}${laporanRuangHtml(k)}${mulai}${bagian}`;
}


/** Mengatur pilihan penyusunan (dipakai asisten AI sebelum menjalankan penyusunan). `cara: 'induk'` hanya berlaku pada kegiatan. */
export function aturSusun(o: { cara?: Mode; detik?: number; lunak?: boolean; berani?: number }, kegiatanAktif: boolean): void {
  if (o.cara) st.mode = o.cara === 'induk' && !kegiatanAktif ? 'nol' : o.cara;
  if (o.detik) st.detik = o.detik;
  if (o.lunak !== undefined) st.lunak = o.lunak;
  if (o.berani !== undefined) st.berani = Math.max(0, Math.min(2, Math.round(o.berani)));
}

/** Pengamat hasil penyusunan (asisten AI melaporkan hasilnya ke percakapan). */
let pengamat: ((h: HasilSusun) => void) | null = null;
export function pasangPengamatSusun(fn: ((h: HasilSusun) => void) | null): void {
  pengamat = fn;
}

/** Pesan untuk pekerja latar solver. */
export interface PesanSusun {
  p: Proyek;
  skemaPerHari: (string | null)[];
  tetap: Slot[];
  awal: Slot[] | undefined;
  aturan: AturanPekan;
  kedalaman: number;
  prioritasLunak: boolean | 'bilaPerlu';
  batasMs: number;
  sabarMs?: number;
  sertakanSlot?: boolean;
  biayaGeser?: number;
  ruangKelas?: Record<string, string>;
  ruangKelasMutlak?: boolean;
  /** Akses ruang: ruang di luar jenis mapel yang boleh dipakai kelas, dan ruang cadangan (rombelId → ruangId[]). */
  aksesBoleh?: Record<string, string[]>;
  aksesCadangan?: Record<string, string[]>;
  cadanganBeban?: Record<string, string[]>;
}

export interface PilihanSusun {
  mode: Mode;
  /** 0 = otomatis (berhenti bila tidak membaik) */
  detik: number;
  lunak: boolean;
  sertakanSlot?: boolean;
  /** 0 hati-hati (bawaan), 1 sedang, 2 berani: makin berani makin murah menggeser jadwal awal demi kerapian */
  berani?: number;
}

/**
 * Menyiapkan penyusunan untuk satu sasaran (turunan `t` pada `fokus` dan `tanggal`) tanpa menyentuh tampilan:
 * beban yang dipakai, slot tetap, jadwal awal, dan pesan untuk pekerja.
 */
export function siapkanSusun(p: Proyek, t: Turunan, fokus: Fokus, tanggal: string, o: PilihanSusun): { pesan: PesanSusun; beban: Beban[]; mode: Mode; lama: Slot[] } {
  const kloning = structuredClone(p);
  const tdk = t.rombelTidakAktif;
  const g = t.periode;
  const ruangKelas = ruangKelasEfektif(t.semester, g, p);
  const kegiatan = !!g && modelWarisan(g);
  const mode: Mode = o.mode === 'induk' && !kegiatan ? 'nol' : o.mode;
  const rombelBeban = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  // pada kegiatan model warisan, kelas yang ikut induk tidak disusun ulang: jadwalnya dipertahankan sebagai slot tetap
  const ikutInduk = (sl: Slot) => !!g && kegiatan && !terdampak(g, rombelBeban.get(sl.bebanId) ?? '');
  // rombel tidak aktif (PKL) tidak ikut disusun
  kloning.beban = structuredClone(t.beban).filter((b) => !tdk.has(b.rombelId));
  // sakelar periode: ruang prioritas beban diabaikan (ruang ditentukan jenis mapel, larangan, dan ruang tetap kelas)
  if (abaikanPrioritasEfektif(t.semester, g)) for (const b of kloning.beban) b.ruangPrioritas = [];
  // aturan guru/ruang khusus kegiatan (dan aturan global yang diabaikannya) berlaku bagi penyusun
  kloning.aturan = structuredClone(aturanEfektif(p, g, t.semester));
  const ak = kompilasiAkses(p, t.semester, g);
  if (ak.izin.length) kloning.izinRuang = structuredClone(ak.izin);
  if (ak.larangGuru.length) kloning.larangGuru = structuredClone(ak.larangGuru);
  // aturan mapel (ruang prioritas dari Akses ruang) berlaku kecuali sakelar "abaikan ruang prioritas" menyala
  if (!abaikanPrioritasEfektif(t.semester, g)) kloning.beban = structuredClone(denganPrioritas(kloning.beban, ak.prioritas));
  const tetap: Slot[] = mode === 'lengkapi' ? t.slots : t.slots.filter(ikutInduk);
  // mulai dari jadwal induk: beban kegiatan yang menggantikan beban induk memakai slot induknya; hanya kelas terdampak
  let awal: Slot[] | undefined;
  // pertahankan jadwal saat ini: semua slot versi aktif milik beban yang disusun menjadi titik awal (jam dan ruang)
  if (mode === 'pertahankan') {
    const ada = new Set(kloning.beban.map((b) => b.id));
    awal = t.slots.filter((sl) => ada.has(sl.bebanId) && !ikutInduk(sl));
  }
  if (mode === 'induk' && g && kegiatan) {
    const peta = new Map(kloning.beban.map((b) => [b.asal ?? b.id, b.id]));
    awal = (versiSemester(p, t.semester)?.slots ?? []).flatMap((sl) => {
      const id = peta.get(sl.bebanId);
      return id && terdampak(g, rombelBeban.get(id) ?? '') ? [{ ...sl, bebanId: id }] : [];
    });
  }
  for (const v of kloning.versi) v.slots = [];
  const skemaPerHari = polaUntukTanggal(tanggal, { ...p, kalender: kalenderFokus(p, fokus) }).pola;
  const pesan: PesanSusun = {
    p: kloning,
    skemaPerHari,
    tetap,
    awal,
    aturan: t.aturan,
    kedalaman: 3,
    prioritasLunak: o.lunak ? (kegiatan ? true : 'bilaPerlu') : false,
    batasMs: o.detik ? o.detik * 1000 : 240_000,
    ...(o.detik ? {} : { sabarMs: 15_000 }),
    ...(o.sertakanSlot ? { sertakanSlot: true } : {}),
    ...(awal && o.berani ? { biayaGeser: BIAYA_BERANI[o.berani] ?? BIAYA_BERANI[0] } : {}),
    ...(Object.keys(ak.boleh).length ? { aksesBoleh: ak.boleh } : {}),
    ...(Object.keys(ak.cadangan).length ? { aksesCadangan: ak.cadangan } : {}),
    ...(Object.keys(ak.cadanganBeban).length ? { cadanganBeban: ak.cadanganBeban } : {}),
    ...(Object.keys(ruangKelas.peta).length ? { ruangKelas: ruangKelas.peta, ruangKelasMutlak: ruangKelas.mutlak } : {}),
  };
  const adaBeban = new Set(kloning.beban.map((b) => b.id));
  return { pesan, beban: kloning.beban, mode, lama: t.slots.filter((sl) => adaBeban.has(sl.bebanId)) };
}

export interface PekerjaSusun {
  batal(): void;
}

/** Menjalankan solver di pekerja latar. Mengembalikan null (dan memanggil `galat`) bila pekerja tidak bisa dibuat. */
export function jalankanPekerja(pesan: PesanSusun, cb: { kemajuan(m: Kemajuan): void; hasil(h: HasilSusun): void; galat(pesan: string): void }): PekerjaSusun | null {
  let w: Worker;
  try {
    w = new Worker(new URL('../mesin/solver.worker.ts', import.meta.url), { type: 'module' });
  } catch (e) {
    cb.galat(`Pekerja latar tidak bisa dibuat: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
  let selesai = false;
  const tutup = () => {
    selesai = true;
    w.terminate();
  };
  w.onmessage = (e: MessageEvent<{ jenis: string; m?: Kemajuan; h?: HasilSusun; pesan?: string }>) => {
    if (selesai) return;
    if (e.data.jenis === 'kemajuan' && e.data.m) cb.kemajuan(e.data.m);
    else {
      tutup();
      if (e.data.jenis === 'hasil' && e.data.h) cb.hasil(e.data.h);
      else cb.galat(e.data.pesan ?? 'Penyusunan gagal.');
    }
  };
  w.onerror = (e) => {
    if (selesai) return;
    tutup();
    cb.galat(`Penyusunan gagal: ${e.message}`);
  };
  w.postMessage(pesan);
  return { batal: () => { if (!selesai) tutup(); } };
}

/** Menjalankan penyusunan di pekerja latar sesuai pilihan saat ini (tab Susun Otomatis). */
export function mulaiSusun(k: Konteks): boolean {
  st.galat = '';
  st.hasil = null;
  st.kemajuan = null;
  st.jalan = true;
  const { pesan, beban, lama } = siapkanSusun(k.p, k.turunan, k.ui.fokus, k.ui.tanggal, { mode: st.mode, detik: st.detik, lunak: st.lunak, berani: st.berani });
  st.bebanHasil = beban;
  st.lama = lama;
  const sendiri = jalankanPekerja(pesan, {
    kemajuan: (m) => {
      st.kemajuan = m;
      const kotak = document.getElementById('kemajuanSusun');
      if (kotak) kotak.innerHTML = bar(st.kemajuan);
    },
    hasil: (h) => {
      st.jalan = false;
      st.hasil = h;
      pekerja = null;
      pengamat?.(h);
      k.gambar();
    },
    galat: (pesanGalat) => {
      st.jalan = false;
      st.galat = pesanGalat;
      pekerja = null;
      k.gambar();
    },
  });
  pekerja = sendiri;
  if (!sendiri) st.jalan = false;
  k.gambar();
  return true;
}

export function klikSusun(k: Konteks, el: HTMLElement): boolean {
  switch (el.dataset.aksi) {
    case 'susunMulai':
      return mulaiSusun(k);
    case 'susunBatal':
      pekerja?.batal();
      pekerja = null;
      st.jalan = false;
      k.gambar();
      return true;
    case 'susunBuang':
      st.hasil = null;
      k.gambar();
      return true;
    case 'prefBawaan':
      k.ubah((p) => {
        delete p.preferensiSusun;
      });
      return true;
    case 'susunTerapkan': {
      const h = st.hasil;
      if (!h) return true;
      k.ubahSlots(() => h.slots);
      st.hasil = null;
      k.ui.mode = 'rombel';
      k.ke('grid');
      k.lapor(`Jadwal diterapkan: ${h.terjadwal} dari ${h.total} JP${h.sisa.length ? `, ${h.sisa.length} beban belum penuh` : ''}.`);
      return true;
    }
  }
  return false;
}

export function ubahSusun(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const kunci = el.dataset.pref;
  if (kunci) {
    const sekarang = preferensiEfektif(k.p.preferensiSusun);
    if (kunci === 'kodeMapelPagi') sekarang.kodeMapelPagi = el.value.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
    else if (kunci === 'kategoriKejuruan') sekarang.kategoriKejuruan = el.value.split(',').map((x) => x.trim()).filter(Boolean);
    else if (kunci === 'batasJpGuru') {
      const n = Number(el.value);
      if (!Number.isInteger(n) || n < 1 || n > 14) return true;
      sekarang.batasJpGuru = n;
    } else if (kunci === 'batasPagi') {
      if (!/^\d{1,2}:\d{2}$/.test(el.value)) return true;
      sekarang.batasPagi = el.value;
    } else if (kunci in TINGKAT_BOBOT) sekarang[kunci as KunciBobot] = TINGKAT_BOBOT[kunci as KunciBobot][Number(el.value)] ?? sekarang[kunci as KunciBobot];
    else return false;
    const simpan = ringkasPreferensi(sekarang);
    k.ubah((p) => {
      if (simpan) p.preferensiSusun = simpan;
      else delete p.preferensiSusun;
    });
    return true;
  }
  if (el.name === 'modeSusun') {
    st.mode = el.value as Mode;
    k.gambar();
    return true;
  }
  if (el.id === 'detikSusun') {
    st.detik = Number(el.value);
    k.gambar();
    return true;
  }
  if (el.id === 'beraniSusun') {
    st.berani = Number(el.value);
    k.gambar();
    return true;
  }
  if (el.id === 'lunakSusun') {
    st.lunak = el.checked;
    k.gambar();
    return true;
  }
  return false;
}
