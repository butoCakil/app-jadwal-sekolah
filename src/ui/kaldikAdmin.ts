// Skema & Kalender > Kalender: kartu "Kalender pendidikan" (unggah kaldik asli, isi hari efektif per tingkat).

import { TINGKAT_KALDIK, ambilKaldik, bulanDariTahun, efektifSah, kaldikTahun, tahunAjaranProyek, totalEfektif, ubahKaldik, type TingkatKaldik } from '../model/kaldik';
import type { Konteks } from './konteks';
import { unggahKaldik } from './unggahKaldik';
import { esc } from './util';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const namaBulan = (b: string): string => `${BULAN[Number(b.slice(5)) - 1]} ${b.slice(0, 4)}`;

let mengunggah = false;
let tabelTerbuka = false;

const tahunAktif = (k: Konteks): string => tahunAjaranProyek(k.p, k.ui.tanggal);

export function kartuKaldik(k: Konteks): string {
  const tahun = tahunAktif(k);
  const isi = kaldikTahun(k.p, tahun);
  const total = totalEfektif(isi);
  const sel = (bulan: string, t: TingkatKaldik, f: 'heb' | 'meb') => {
    const v = isi?.hari?.find((h) => h.bulan === bulan)?.[t]?.[f];
    return `<td class="p-0.5"><input type="number" inputmode="numeric" min="0" max="${f === 'heb' ? 31 : 6}" class="isian w-14 text-center tabular-nums" data-aksi="kdAngka" data-bulan="${bulan}" data-t="${t}" data-f="${f}" value="${v ?? ''}" aria-label="${f.toUpperCase()} kelas ${t} ${namaBulan(bulan)}"></td>`;
  };
  const tabel = `<div class="mt-2 overflow-x-auto"><table class="text-xs"><thead><tr><th class="pr-2 text-left">Bulan</th>${TINGKAT_KALDIK.map((t) => `<th colspan="2" class="px-1">Kelas ${t}</th>`).join('')}</tr>
      <tr class="text-slate-500"><th></th>${TINGKAT_KALDIK.map(() => '<th title="Hari efektif belajar">HEB</th><th title="Minggu efektif belajar">MEB</th>').join('')}</tr></thead>
    <tbody>${bulanDariTahun(tahun).map((b) => `<tr><td class="whitespace-nowrap pr-2">${namaBulan(b)}</td>${TINGKAT_KALDIK.map((t) => sel(b, t, 'heb') + sel(b, t, 'meb')).join('')}</tr>`).join('')}</tbody></table></div>`;
  return `<section class="kartu mt-5 p-3"><h3 class="text-base font-semibold">Kalender pendidikan ${esc(tahun)}</h3>
    <div class="mt-1 text-xs text-slate-500">Tab Kalender publik menyediakan unduhan kaldik versi aplikasi (dibuat otomatis dari daftar kegiatan) dan kaldik asli yang Anda unggah di sini.</div>
    <div class="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">Berkas yang diunggah tersimpan di repo publik dan bisa diunduh siapa saja. Sensor dulu NIP, tanda tangan, stempel, dan data pribadi lain.</div>
    <div class="mt-2 text-sm">${isi?.asli ? `Kaldik asli terpasang (${esc(isi.asli.berkas.split('.').pop()!.toUpperCase())}, ${Math.round(isi.asli.ukuran / 1024)} KB).` : 'Belum ada kaldik asli.'}</div>
    <div class="mt-2 flex flex-wrap gap-2"><label class="tombol cursor-pointer ${mengunggah ? 'pointer-events-none opacity-40' : ''}">${mengunggah ? 'Mengunggah…' : isi?.asli ? 'Ganti kaldik asli…' : 'Unggah kaldik asli…'}<input type="file" class="hidden" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" data-aksi="kdFile"></label>
      ${isi?.asli ? '<button class="tombol" data-aksi="kdUnduh">Unduh</button><button class="tombol" data-aksi="kdHapus">Hapus dari daftar</button>' : ''}
      <button class="tombol" data-aksi="kdTabel" aria-expanded="${tabelTerbuka}">${tabelTerbuka ? 'Tutup hari efektif' : 'Isi hari efektif (HEB/MEB)'}</button></div>
    <div class="mt-2 text-xs text-slate-600">${total.length ? `Jumlah setahun: ${total.map(([t, e]) => `<b>${t}</b> ${e.heb} hari, ${e.meb} minggu`).join(' · ')}` : 'Hari efektif belum diisi, jadi tidak ditampilkan di kaldik versi aplikasi.'}</div>
    ${tabelTerbuka ? `<div class="mt-1 text-xs text-slate-500">Salin angkanya dari kaldik asli. Sel kosong tidak ditampilkan. HEB dan MEB satu bulan disimpan bila keduanya berupa angka (kosong dihitung 0 bila pasangannya terisi).</div>${tabel}` : ''}</section>`;
}

export function klikKaldik(k: Konteks, el: HTMLElement): boolean {
  const aksi = el.dataset.aksi;
  const tahun = tahunAktif(k);
  if (aksi === 'kdTabel') {
    tabelTerbuka = !tabelTerbuka;
    k.gambar();
    return true;
  }
  if (aksi === 'kdHapus') {
    k.ubah((p) => ubahKaldik(p, tahun, (x) => delete x.asli));
    k.lapor('Kaldik asli dilepas dari daftar. Tekan Terapkan agar halaman publik ikut berubah. Berkas lama masih ada di riwayat repo.');
    return true;
  }
  if (aksi === 'kdUnduh') {
    const asli = kaldikTahun(k.p, tahun)?.asli;
    if (!asli) return true;
    void ambilKaldik(asli.berkas).then((blob) => {
      if (!blob) return k.lapor('Kaldik tidak bisa diunduh. Periksa koneksi internet.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `kaldik-${tahun.replace('/', '-')}.${asli.berkas.split('.').pop()}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    });
    return true;
  }
  return false;
}

export function ubahKaldikAdmin(k: Konteks, el: HTMLInputElement): boolean {
  const { aksi, bulan, t, f } = el.dataset;
  const tahun = tahunAktif(k);
  if (aksi === 'kdFile') {
    const berkas = el.files?.[0];
    if (!berkas || mengunggah) return true;
    mengunggah = true;
    k.gambar();
    void unggahKaldik(berkas)
      .then((h) => {
        if (!h.ok) return k.lapor(h.pesan);
        k.ubah((p) => ubahKaldik(p, tahun, (x) => (x.asli = h.asli)));
        k.lapor(`Kaldik asli diunggah: ${h.info}. Tekan Terapkan agar halaman publik ikut berubah.`);
      })
      .catch((e) => k.lapor(`Kaldik gagal diunggah: ${e instanceof Error ? e.message : String(e)}`))
      .finally(() => {
        mengunggah = false;
        el.value = '';
        k.gambar();
      });
    return true;
  }
  if (aksi !== 'kdAngka') return false;
  const tingkat = t as TingkatKaldik;
  const lama = kaldikTahun(k.p, tahun)?.hari?.find((h) => h.bulan === bulan)?.[tingkat];
  const teks = el.value.trim();
  const baru = { heb: lama?.heb ?? 0, meb: lama?.meb ?? 0 };
  if (teks !== '') baru[f as 'heb' | 'meb'] = Number(teks);
  else baru[f as 'heb' | 'meb'] = 0;
  const kosong = teks === '' && baru.heb === 0 && baru.meb === 0;
  if (!kosong && !efektifSah(baru)) {
    k.lapor('Isi angka bulat: HEB 0 sampai 31, MEB 0 sampai 6.');
    k.gambar();
    return true;
  }
  // Disimpan sesudah fokus berpindah (Tab atau sentuhan ke sel lain): menggambar ulang menghapus fokus, jadi sel itu difokuskan lagi.
  setTimeout(() => {
    const aktif = document.activeElement as HTMLElement | null;
    const d = aktif?.dataset.aksi === 'kdAngka' ? { ...aktif.dataset } : null;
    k.ubah((p) =>
      ubahKaldik(p, tahun, (x) => {
        const hari = x.hari ?? [];
        let h = hari.find((v) => v.bulan === bulan);
        if (!h) hari.push((h = { bulan: bulan as string }));
        if (kosong) delete h[tingkat];
        else h[tingkat] = baru;
        x.hari = hari;
      }),
    );
    if (d) document.querySelector<HTMLInputElement>(`[data-aksi="kdAngka"][data-bulan="${d.bulan}"][data-t="${d.t}"][data-f="${d.f}"]`)?.select();
  }, 0);
  return true;
}
