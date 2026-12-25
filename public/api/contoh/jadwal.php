<?php
// Halaman jadwal pekan ini dengan tab Kelas, Guru, Ruang, Kalender.
$LINK = 'https://jadwal.smknbansari.sch.id/api/pekan-ini.json';

$teks = @file_get_contents($LINK);
if ($teks === false) exit('Gagal memuat jadwal. Periksa internet server, dan pastikan allow_url_fopen aktif.');
$data = json_decode($teks, true);

$daftarTab = ['semua' => 'Semua', 'kelas' => 'Kelas', 'guru' => 'Guru', 'ruang' => 'Ruang', 'kalender' => 'Kalender'];
$tab = isset($_GET['tab'], $daftarTab[$_GET['tab']]) ? $_GET['tab'] : 'semua';
$aman = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$guru = fn($s) => implode(', ', array_column($s['guru'], 'nama'));
$ruang = fn($s) => $s['ruang']['kode'] ?? '-';

$status = ['normal' => 'Masuk', 'libur' => 'Libur', 'diluarSemester' => 'Di luar semester'];

$baris = [];
$info = '';
$item = null;
$pilih = 0;

// Isi kotak di tab Semua
$isiKotak = [
    'kelas' => fn($s) => [$s['mapel']['kode'], implode('+', array_column($s['guru'], 'kode')), $s['ruang']['kode'] ?? '-'],
    'guru' => fn($s) => [$s['kelas'], $s['mapel']['kode'], $s['ruang']['kode'] ?? '-'],
    'ruang' => fn($s) => [$s['kelas'], $s['mapel']['kode'], implode('+', array_column($s['guru'], 'kode'))],
];
$jenis = isset($_GET['pilih'], $isiKotak[$_GET['pilih']]) ? $_GET['pilih'] : 'kelas';

if ($tab === 'semua') {
    // kolom tiap hari = jam pelajaran hari itu (tanpa istirahat); nomor = urutan jam pelajaran
    $hari = [];
    foreach ($data['kalender'] as $h) {
        $nomor = 0;
        $kolom = [];
        foreach ($h['jam'] as $j) {
            if ($j['tipe'] !== 'istirahat') $kolom[] = ['ke' => $j['ke'], 'nomor' => $j['tipe'] === 'kbm' ? ++$nomor : 0];
        }
        $hari[] = ['nama' => $h['hari'], 'kolom' => $kolom];
    }
} elseif ($tab === 'kalender') {
    $judul = ['Hari', 'Tanggal', 'Status', 'Keterangan'];
    foreach ($data['kalender'] as $h) {
        $ket = array_merge([$h['keterangan'], $h['kegiatan']['nama'] ?? ''], array_column($h['agenda'], 'nama'));
        $baris[] = [$h['hari'], $h['tanggal'], $status[$h['status']] ?? $h['status'], implode(' · ', array_filter($ket))];
    }
} else {
    $pilih = (int) ($_GET['pilih'] ?? 0);
    if (!isset($data[$tab][$pilih])) $pilih = 0;
    $item = $data[$tab][$pilih];

    if ($tab === 'kelas') {
        $judul = ['Hari', 'Jam', 'Mapel', 'Guru', 'Ruang'];
        $isi = fn($s) => [$s['mapel']['nama'], $guru($s), $ruang($s)];
        $info = 'Wali kelas: ' . ($item['waliKelas']['nama'] ?? '-');
    } elseif ($tab === 'guru') {
        $judul = ['Hari', 'Jam', 'Kelas', 'Mapel', 'Ruang'];
        $isi = fn($s) => [$s['kelas'], $s['mapel']['nama'], $ruang($s)];
        $info = 'Mapel: ' . implode(', ', array_column($item['mapel'], 'nama'));
    } else {
        $judul = ['Hari', 'Jam', 'Kelas', 'Mapel', 'Guru'];
        $isi = fn($s) => [$s['kelas'], $s['mapel']['nama'], $guru($s)];
        $info = $item['nama'];
    }
    $info .= ' · ' . $item['totalJp'] . ' JP pekan ini';

    foreach ($item['hari'] as $h) {
        foreach ($h['sesi'] as $s) $baris[] = array_merge([$h['hari'], $s['mulai'] . '-' . $s['selesai']], $isi($s));
        if (!$h['sesi']) $baris[] = [$h['hari'], '-', $h['keterangan'] ?? 'Tidak ada jadwal', '', ''];
    }
}
?>
<!doctype html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Jadwal Pekan Ini</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 12px; color: #10233e; }
  h1 { font-size: 20px; margin: 0; }
  .redup { color: #5d6b80; font-size: 13px; }
  .tab a { display: inline-block; border: 1px solid #c8d4e6; padding: 8px 14px; border-radius: 8px; font-weight: 600; text-decoration: none; color: #10233e; }
  .tab a.aktif { background: #0a376d; color: #fff; }
  select { padding: 8px; font-size: 15px; max-width: 100%; margin-top: 10px; }
  .gulir { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; margin-top: 8px; font-size: 13px; }
  th, td { border: 1px solid #dfe7f1; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eef3fa; }
  table.semua { width: auto; font-size: 11px; }
  table.semua th, table.semua td { text-align: center; vertical-align: middle; padding: 3px 4px; white-space: nowrap; line-height: 1.25; }
  table.semua th.nama, table.semua td.nama { position: sticky; left: 0; background: #eef3fa; font-weight: 700; }
</style>
</head>
<body>
<h1>Jadwal <?= $aman($data['sekolah']) ?></h1>
<p class="redup">Pekan <?= $aman($data['pekan']['senin']) ?> sampai <?= $aman($data['pekan']['sampai']) ?></p>
<div class="tab">
  <?php foreach ($daftarTab as $kunci => $nama): ?>
    <a href="?tab=<?= $kunci ?>" class="<?= $kunci === $tab ? 'aktif' : '' ?>"><?= $nama ?></a>
  <?php endforeach ?>
</div>
<?php if ($tab === 'semua'): ?>
<form>
  <input type="hidden" name="tab" value="semua">
  <select name="pilih" onchange="this.form.submit()">
    <?php foreach (['kelas' => 'Semua kelas', 'guru' => 'Semua guru', 'ruang' => 'Semua ruang'] as $k => $nama): ?>
      <option value="<?= $k ?>" <?= $k === $jenis ? 'selected' : '' ?>><?= $nama ?></option>
    <?php endforeach ?>
  </select>
</form>
<p class="redup">Geser tabel ke samping untuk melihat hari berikutnya.</p>
<?php endif ?>
<?php if ($item): ?>
<form>
  <input type="hidden" name="tab" value="<?= $tab ?>">
  <select name="pilih" onchange="this.form.submit()">
    <?php foreach ($data[$tab] as $i => $x): ?>
      <option value="<?= $i ?>" <?= $i === $pilih ? 'selected' : '' ?>><?= $aman($x['kode'] . (isset($x['nama']) ? ' - ' . $x['nama'] : '')) ?></option>
    <?php endforeach ?>
  </select>
</form>
<p class="redup"><?= $aman($info) ?></p>
<?php endif ?>
<div class="gulir">
<?php if ($tab === 'semua'): ?>
<table class="semua">
  <tr>
    <th class="nama" rowspan="2"><?= ucfirst($jenis) ?></th>
    <?php foreach ($hari as $h): ?><th colspan="<?= count($h['kolom']) ?: 1 ?>"><?= $aman($h['nama']) ?></th><?php endforeach ?>
  </tr>
  <tr>
    <?php foreach ($hari as $h): foreach ($h['kolom'] ?: [['ke' => '-']] as $k): ?><th><?= $aman($k['ke']) ?></th><?php endforeach; endforeach ?>
  </tr>
  <?php foreach ($data[$jenis] as $x): ?>
  <tr>
    <td class="nama"><?= $aman($x['kode']) ?></td>
    <?php foreach ($x['hari'] as $i => $h):
        $kolom = $hari[$i]['kolom'];
        if (!$h['sesi']) {
            $ket = $h['status'] === 'normal' ? '' : ($h['alasan']['kode'] ?? $h['keterangan']);
            echo '<td colspan="' . (count($kolom) ?: 1) . '" class="redup">' . $aman($ket) . '</td>';
            continue;
        }
        // jam berurutan dengan isi yang sama digabung menjadi satu kotak
        $kotak = [];
        foreach ($kolom as $k) {
            $isi = [];
            foreach ($h['sesi'] as $s) {
                if ($k['nomor'] >= $s['kbm']['dari'] && $k['nomor'] <= $s['kbm']['sampai']) $isi[] = implode('|', $isiKotak[$jenis]($s));
            }
            $isi = implode('/', $isi);
            $n = count($kotak) - 1;
            if ($n >= 0 && $kotak[$n][0] === $isi) $kotak[$n][1]++;
            else $kotak[] = [$isi, 1];
        }
        foreach ($kotak as [$isi, $lebar]) {
            $bagian = explode('|', $isi);
            $warna = $isi === '' ? '' : ' style="background:hsl(' . (crc32($bagian[$jenis === 'kelas' ? 0 : 1]) % 360) . ',65%,88%)"';
            echo '<td colspan="' . $lebar . '"' . $warna . '>' . implode('<br>', array_map($aman, $bagian)) . '</td>';
        }
    endforeach ?>
  </tr>
  <?php endforeach ?>
</table>
<?php else: ?>
<table>
  <tr><?php foreach ($judul as $j): ?><th><?= $j ?></th><?php endforeach ?></tr>
  <?php foreach ($baris as $b): ?>
    <tr><?php foreach ($b as $c): ?><td><?= $aman($c) ?></td><?php endforeach ?></tr>
  <?php endforeach ?>
</table>
<?php endif ?>
</div>
</body>
</html>
