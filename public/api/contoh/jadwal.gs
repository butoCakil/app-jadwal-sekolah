// Jadwal pekan ini ke Google Sheets: membuat 4 tab (Kelas, Guru, Ruang, Kalender).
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
  const buku = SpreadsheetApp.getActive();
  const tab = buku.getSheetByName(nama) || buku.insertSheet(nama);
  if (tab.getFilter()) tab.getFilter().remove();
  tab.clear();
  const semua = [judul].concat(isi);
  const area = tab.getRange(1, 1, semua.length, judul.length);
  area.setNumberFormat('@'); // semua sebagai teks, agar tanggal dan jam tidak diubah
  area.setValues(semua);
  area.createFilter();
  tab.getRange(1, 1, 1, judul.length).setFontWeight('bold').setBackground('#eef3fa');
  tab.setFrozenRows(1);
  tab.autoResizeColumns(1, judul.length);
}
