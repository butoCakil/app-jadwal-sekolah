// Jadwal pekan ini ke Google Sheets: membuat tab Semua Kelas, Semua Guru, Semua Ruang,
// Kelas, Guru, Ruang, dan Kalender.
const LINK = 'https://jadwal.smknbansari.sch.id/api/pekan-ini.json';

// Menu "Jadwal" di Google Sheets, muncul setiap spreadsheet dibuka
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Jadwal').addItem('Perbarui', 'tampilkanJadwal').addToUi();
}

// Jalankan fungsi ini
function tampilkanJadwal() {
  const STATUS = { normal: 'Masuk', libur: 'Libur', diluarSemester: 'Di luar semester' };
  const data = JSON.parse(UrlFetchApp.fetch(LINK).getContentText());
  const guru = (s) => s.guru.map((g) => g.nama).join(', ');
  const ruang = (s) => (s.ruang ? s.ruang.kode : '-');

  // Satu baris per sesi; hari tanpa pelajaran tetap ditulis beserta keterangannya
  const baris = (daftar, isi) => {
    const hasil = [];
    daftar.forEach((x) => x.hari.forEach((h) => {
      h.sesi.forEach((s) => hasil.push([x.kode, h.hari, h.tanggal, s.mulai + '-' + s.selesai].concat(isi(s))));
      if (!h.sesi.length) hasil.push([x.kode, h.hari, h.tanggal, '-', h.keterangan || 'Tidak ada jadwal', '', '']);
    }));
    return hasil;
  };

  tulisSemua(data, 'Semua Kelas', data.kelas, (s) => [s.mapel.kode, s.guru.map((g) => g.kode).join('+'), ruang(s)], 0);
  tulisSemua(data, 'Semua Guru', data.guru, (s) => [s.kelas, s.mapel.kode, ruang(s)], 1);
  tulisSemua(data, 'Semua Ruang', data.ruang, (s) => [s.kelas, s.mapel.kode, s.guru.map((g) => g.kode).join('+')], 1);
  tulis('Kelas', ['Kelas', 'Hari', 'Tanggal', 'Jam', 'Mapel', 'Guru', 'Ruang'], baris(data.kelas, (s) => [s.mapel.nama, guru(s), ruang(s)]));
  tulis('Guru', ['Guru', 'Hari', 'Tanggal', 'Jam', 'Kelas', 'Mapel', 'Ruang'], baris(data.guru, (s) => [s.kelas, s.mapel.nama, ruang(s)]));
  tulis('Ruang', ['Ruang', 'Hari', 'Tanggal', 'Jam', 'Kelas', 'Mapel', 'Guru'], baris(data.ruang, (s) => [s.kelas, s.mapel.nama, guru(s)]));
  tulis('Kalender', ['Hari', 'Tanggal', 'Status', 'Keterangan'], data.kalender.map((h) => [
    h.hari, h.tanggal, STATUS[h.status] || h.status,
    [h.keterangan, h.kegiatan && h.kegiatan.nama].concat(h.agenda.map((a) => a.nama)).filter(Boolean).join(' · '),
  ]));
}

// Mengisi satu tab, lengkap dengan saringan (klik ikon saring di judul kolom untuk memilih)
function tulis(nama, judul, isi) {
  const tab = siapkanTab(nama, isi.length + 1, judul.length);
  const semua = [judul].concat(isi);
  const area = tab.getRange(1, 1, semua.length, judul.length);
  area.setNumberFormat('@'); // semua sebagai teks, agar tanggal dan jam tidak diubah
  area.setValues(semua);
  area.createFilter();
  tab.getRange(1, 1, 1, judul.length).setFontWeight('bold').setBackground('#eef3fa');
  tab.setFrozenRows(1);
  tab.autoResizeColumns(1, judul.length);
}

// Tab kosong yang bersih dan cukup besar
function siapkanTab(nama, jumlahBaris, jumlahKolom) {
  const buku = SpreadsheetApp.getActive();
  const tab = buku.getSheetByName(nama) || buku.insertSheet(nama);
  if (tab.getFilter()) tab.getFilter().remove();
  tab.getRange(1, 1, tab.getMaxRows(), tab.getMaxColumns()).breakApart();
  tab.clear();
  if (tab.getMaxRows() < jumlahBaris) tab.insertRowsAfter(tab.getMaxRows(), jumlahBaris - tab.getMaxRows());
  if (tab.getMaxColumns() < jumlahKolom) tab.insertColumnsAfter(tab.getMaxColumns(), jumlahKolom - tab.getMaxColumns());
  return tab;
}

// Satu tabel besar: semua kelas (atau guru, atau ruang) sepekan penuh
function tulisSemua(data, nama, daftar, isiKotak, bagianWarna) {
  // kolom tiap hari = jam pelajaran hari itu (tanpa istirahat); nomor = urutan jam pelajaran
  const hari = data.kalender.map((h) => {
    let nomor = 0;
    const kolom = h.jam.filter((j) => j.tipe !== 'istirahat').map((j) => ({ ke: j.ke, nomor: j.tipe === 'kbm' ? ++nomor : 0 }));
    return { nama: h.hari, kolom: kolom.length ? kolom : [{ ke: '-', nomor: 0 }] };
  });
  const lebar = 1 + hari.reduce((a, h) => a + h.kolom.length, 0);
  const tinggi = 2 + daftar.length;
  const nilai = Array.from({ length: tinggi }, () => Array(lebar).fill(''));
  const latar = Array.from({ length: tinggi }, (_, i) => Array(lebar).fill(i < 2 ? '#eef3fa' : '#ffffff'));
  const gabung = []; // [baris, kolom, banyak kolom]

  nilai[0][0] = nama.replace('Semua ', '');
  let mulai = 1;
  hari.forEach((h) => {
    nilai[0][mulai] = h.nama;
    gabung.push([0, mulai, h.kolom.length]);
    h.kolom.forEach((k, i) => (nilai[1][mulai + i] = k.ke));
    mulai += h.kolom.length;
  });

  daftar.forEach((x, n) => {
    const b = n + 2;
    nilai[b][0] = x.kode;
    let c = 1;
    x.hari.forEach((h, i) => {
      const kolom = hari[i].kolom;
      if (!h.sesi.length) {
        nilai[b][c] = h.status === 'normal' ? '' : h.alasan ? h.alasan.kode : h.keterangan;
        gabung.push([b, c, kolom.length]);
      } else {
        // jam berurutan dengan isi yang sama digabung menjadi satu kotak
        const kotak = [];
        kolom.forEach((k) => {
          const isi = h.sesi.filter((s) => k.nomor >= s.kbm.dari && k.nomor <= s.kbm.sampai).map((s) => isiKotak(s).join('\n')).join('\n');
          const akhir = kotak[kotak.length - 1];
          if (akhir && akhir.isi === isi) akhir.lebar++;
          else kotak.push({ isi, lebar: 1 });
        });
        let p = c;
        kotak.forEach((k) => {
          nilai[b][p] = k.isi;
          if (k.isi) {
            const kunci = k.isi.split('\n')[bagianWarna];
            const warna = warnaDari(kunci);
            for (let j = 0; j < k.lebar; j++) latar[b][p + j] = warna;
          }
          gabung.push([b, p, k.lebar]);
          p += k.lebar;
        });
      }
      c += kolom.length;
    });
  });

  const tab = siapkanTab(nama, tinggi, lebar);
  const area = tab.getRange(1, 1, tinggi, lebar);
  area.setNumberFormat('@');
  area.setValues(nilai);
  area.setBackgrounds(latar);
  area.setFontSize(8).setHorizontalAlignment('center').setVerticalAlignment('middle');
  area.setBorder(true, true, true, true, true, true, '#c8d4e6', SpreadsheetApp.BorderStyle.SOLID);
  gabung.filter((g) => g[2] > 1).forEach((g) => tab.getRange(g[0] + 1, g[1] + 1, 1, g[2]).merge());
  tab.getRange(1, 1, 2, lebar).setFontWeight('bold');
  tab.setFrozenRows(2);
  tab.setFrozenColumns(1);
  tab.setColumnWidth(1, 70);
  tab.setColumnWidths(2, lebar - 1, 42);
}

// Warna lembut yang tetap untuk satu mapel
function warnaDari(teks) {
  const pilihan = ['#fde2e2', '#fdebd3', '#fff5c2', '#e6f4d7', '#d9f2e6', '#d6eef8', '#dfe6fb', '#ece2fa', '#f9e0f1', '#e8e8e8'];
  let angka = 0;
  for (let i = 0; i < teks.length; i++) angka = (angka * 31 + teks.charCodeAt(i)) % 100000;
  return pilihan[angka % pilihan.length];
}
