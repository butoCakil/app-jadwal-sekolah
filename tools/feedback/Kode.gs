/**
 * Penerima Feedback aplikasi jadwal (Google Apps Script).
 * Data disimpan di akun Google yang memasang skrip ini: satu Google Sheet dan satu folder Drive untuk screenshot.
 * Berkas di Drive tetap pribadi. Membaca, menandai, dan menghapus feedback hanya bisa dengan KUNCI ADMIN.
 *
 * Pasang: jalankan fungsi `siapkan` sekali, lalu Terapkan sebagai Aplikasi web (Jalankan sebagai: Saya; Akses: Siapa saja).
 */
var NAMA = 'Feedback Jadwal';
var KOLOM = ['id', 'waktu', 'jenis', 'pesan', 'nama', 'halaman', 'versi', 'perangkat', 'gambar', 'status'];
// tiga nama terakhir = kategori lama, tetap diterima dari halaman yang belum dimuat ulang
var JENIS = ['Kritik & Saran', 'Komentar', 'Laporkan Masalah', 'Kritik', 'Saran', 'Masalah tampilan'];
var STATUS = ['baru', 'dibaca', 'selesai'];
var BATAS_PESAN = 2000;
var BATAS_NAMA = 80;
var BATAS_GAMBAR = 2;
var BATAS_BASE64 = 800000;   // per gambar, sekitar 600 KB
var BATAS_PER_MENIT = 8;     // seluruh pengirim
var BATAS_PER_HARI = 150;    // seluruh pengirim

/** Jalankan sekali dari editor. Membuat Sheet, folder, dan kunci admin, lalu menuliskannya di Log. */
function siapkan() {
  var sifat = PropertiesService.getScriptProperties();
  if (!sifat.getProperty('SHEET')) {
    var buku = SpreadsheetApp.create(NAMA);
    var lembar = buku.getSheets()[0];
    lembar.appendRow(KOLOM);
    lembar.setFrozenRows(1);
    sifat.setProperty('SHEET', buku.getId());
  }
  if (!sifat.getProperty('FOLDER')) sifat.setProperty('FOLDER', DriveApp.createFolder(NAMA + ' - screenshot').getId());
  if (!sifat.getProperty('KUNCI')) sifat.setProperty('KUNCI', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 32));
  Logger.log('Sheet  : ' + SpreadsheetApp.openById(sifat.getProperty('SHEET')).getUrl());
  Logger.log('Folder : ' + DriveApp.getFolderById(sifat.getProperty('FOLDER')).getUrl());
  Logger.log('KUNCI ADMIN (salin ke halaman admin > Feedback): ' + sifat.getProperty('KUNCI'));
}

/** Jalankan bila kunci admin bocor atau lupa: membuat kunci baru. */
function gantiKunci() {
  PropertiesService.getScriptProperties().deleteProperty('KUNCI');
  siapkan();
}

function doGet() {
  return jawab({ ok: true, layanan: NAMA });
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.aksi === 'kirim') return jawab(kirim(d));
    var kunci = PropertiesService.getScriptProperties().getProperty('KUNCI');
    if (!kunci || d.kunci !== kunci) return jawab({ ok: false, pesan: 'Kunci admin salah.' });
    if (d.aksi === 'daftar') return jawab(daftar());
    if (d.aksi === 'gambar') return jawab(gambar(d));
    if (d.aksi === 'status') return jawab(denganKunci(function () { return ubahStatus(d); }));
    if (d.aksi === 'hapus') return jawab(denganKunci(function () { return hapus(d); }));
    return jawab({ ok: false, pesan: 'Permintaan tidak dikenal.' });
  } catch (err) {
    console.error(err);
    return jawab({ ok: false, pesan: 'Terjadi galat di penerima feedback.' });
  }
}

function jawab(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function denganKunci(fn) {
  var gembok = LockService.getScriptLock();
  gembok.waitLock(20000);
  try { return fn(); } finally { gembok.releaseLock(); }
}

function lembarData() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET')).getSheets()[0];
}

/** Teks dari luar: dirapikan dan dipotong. */
function teks(x, batas) {
  return String(x == null ? '' : x).replace(/\r/g, '').trim().slice(0, batas);
}

/**
 * Tanda petik di depan membuat Sheets menyimpan isi sebagai teks apa adanya. Tanpa itu "1.3.0" menjadi tanggal,
 * nomor HP kehilangan angka 0, dan isian berawalan = dijalankan sebagai rumus.
 */
function sebagaiTeks(x) {
  return x === '' ? '' : "'" + x;
}

function lewatBatas() {
  var cache = CacheService.getScriptCache();
  var menit = 'm' + Math.floor(Date.now() / 60000);
  var hari = 'h' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMMdd');
  var sifat = PropertiesService.getScriptProperties();
  var nMenit = Number(cache.get(menit) || 0);
  var nHari = sifat.getProperty('HARI') === hari ? Number(sifat.getProperty('JUMLAH_HARI') || 0) : 0;
  if (nMenit >= BATAS_PER_MENIT || nHari >= BATAS_PER_HARI) return true;
  cache.put(menit, String(nMenit + 1), 120);
  sifat.setProperties({ HARI: hari, JUMLAH_HARI: String(nHari + 1) });
  return false;
}

function kirim(d) {
  if (d.situs) return { ok: true }; // kolom jebakan terisi: robot, dibuang diam-diam
  var jenis = JENIS.indexOf(d.jenis) >= 0 ? d.jenis : null;
  var pesan = teks(d.pesan, BATAS_PESAN);
  if (!jenis || pesan.length < 5) return { ok: false, pesan: 'Isian belum lengkap.' };
  var daftarGambar = Array.isArray(d.gambar) ? d.gambar.slice(0, BATAS_GAMBAR) : [];
  var isi = [];
  for (var i = 0; i < daftarGambar.length; i++) {
    var g = String(daftarGambar[i]);
    if (g.length > BATAS_BASE64) return { ok: false, pesan: 'Gambar terlalu besar.' };
    var byte = Utilities.base64Decode(g);
    // hanya JPEG (aplikasi selalu mengubah gambar menjadi JPEG)
    if (byte.length < 4 || (byte[0] & 255) !== 0xff || (byte[1] & 255) !== 0xd8) return { ok: false, pesan: 'Lampiran harus gambar.' };
    isi.push(byte);
  }
  return denganKunci(function () {
    if (lewatBatas()) return { ok: false, pesan: 'Sedang banyak kiriman. Coba lagi nanti.' };
    var id = Utilities.getUuid().slice(0, 8) + Date.now().toString(36);
    var folder = isi.length ? DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER')) : null;
    var berkas = isi.map(function (byte, n) {
      return folder.createFile(Utilities.newBlob(byte, 'image/jpeg', id + '-' + (n + 1) + '.jpg')).getId();
    });
    lembarData().appendRow([id, new Date().toISOString(), jenis, pesan, teks(d.nama, BATAS_NAMA), teks(d.halaman, 60), teks(d.versi, 20), teks(d.perangkat, 120), berkas.join(' '), 'baru'].map(sebagaiTeks));
    return { ok: true };
  });
}

function baris() {
  var v = lembarData().getDataRange().getValues();
  return v.slice(1).map(function (r, i) {
    var o = { nomor: i + 2 };
    KOLOM.forEach(function (k, j) { o[k] = r[j] instanceof Date ? r[j].toISOString() : String(r[j]); });
    return o;
  });
}

function cari(id) {
  return baris().filter(function (r) { return r.id === id; })[0];
}

function daftar() {
  var semua = baris().reverse().slice(0, 300).map(function (r) {
    return {
      id: r.id, waktu: r.waktu, jenis: r.jenis, pesan: r.pesan, nama: r.nama, halaman: r.halaman, versi: r.versi,
      perangkat: r.perangkat, gambar: r.gambar ? r.gambar.split(' ').length : 0, status: r.status
    };
  });
  return { ok: true, daftar: semua };
}

/** Hanya gambar yang tercatat pada satu feedback yang bisa dibaca (bukan sembarang berkas Drive). */
function gambar(d) {
  var r = cari(d.id);
  var id = r && r.gambar ? r.gambar.split(' ')[Number(d.ke)] : null;
  if (!id) return { ok: false, pesan: 'Gambar tidak ditemukan.' };
  return { ok: true, data: Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes()) };
}

function ubahStatus(d) {
  var r = cari(d.id);
  if (!r || STATUS.indexOf(d.status) < 0) return { ok: false, pesan: 'Feedback tidak ditemukan.' };
  lembarData().getRange(r.nomor, KOLOM.indexOf('status') + 1).setValue(d.status);
  return { ok: true };
}

function hapus(d) {
  var r = cari(d.id);
  if (!r) return { ok: false, pesan: 'Feedback tidak ditemukan.' };
  if (r.gambar) r.gambar.split(' ').forEach(function (id) {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (err) { console.warn(err); }
  });
  lembarData().deleteRow(r.nomor);
  return { ok: true };
}
