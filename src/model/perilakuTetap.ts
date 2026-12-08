// Ketentuan tetap sistem soal ruang (tanpa tombol): ditampilkan apa adanya di panel Aturan ruang yang berlaku dan di Panduan.
// Modul ini sengaja tanpa impor supaya halaman Panduan publik tetap ringan.

export const PERILAKU_BAWAAN_RUANG: string[] = [
  'Ruang yang bertanda "dipakai bersama" boleh dipakai banyak kelas sekaligus.',
  'Mapel berjenis ruang lapangan tidak dipaksa ke ruang tetap kelas.',
  'Anggota kelompok paralel (mis. PA) selain yang pertama tidak dipaksa ke ruang tetap kelas.',
  'Ruang tetap (Utama) kelas lain dicadangkan: kelas yang bukan pemiliknya memakainya hanya sebagai pilihan terakhir, berbiaya.',
  'Ruang cadangan hanya dipakai bila ruang utama dan prioritas penuh (jadwal reguler: tahap kedua penyusun; kegiatan: langsung).',
  'Beban dengan ruang prioritas atau mapel tanpa jenis teori dianggap terikat ruang, sehingga mapel lain di hari itu diusahakan memakai ruang yang sama.',
];
