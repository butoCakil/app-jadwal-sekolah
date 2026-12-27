// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { bacaAi, hapusAi } from '../src/io/simpan';
import { aturIngat, brankasSesi, buatBrankas, bukaDenganPin, gantiPin, kunciSesi, muatBrankas, simpanBrankas } from '../src/ui/brankasSesi';

/** Meniru tab baru: memori sesi dikosongkan, hanya IndexedDB yang tersisa. */
function tabBaru() {
  Object.assign(brankasSesi, { dimuat: false, brankas: null, terbuka: false, pin: '', kunci: [], token: '', kunciKripto: null, kunciLamaMungkin: false, ingatHari: 7, ingatSampai: null });
}
const kunciContoh = { id: 'k1', label: 'Uji', nilai: 'KUNCI-PALSU-UNTUK-UJI-1234567890', aktif: true };

beforeEach(async () => {
  tabBaru();
  for (const k of ['brankas', 'ingat', 'ingatHari', 'kunciAi', 'kunciPerangkat', 'brankasDipindah']) await hapusAi(k);
});

describe('brankas: ingat di perangkat', () => {
  it('PIN sekali; tab baru terbuka tanpa PIN dan isinya utuh; token baru tersimpan lewat kunci yang diingat', async () => {
    await buatBrankas('246801', { kunci: [kunciContoh], token: 'github_pat_UJI' });
    expect(brankasSesi.ingatSampai).toBeGreaterThan(Date.now() + 6 * 86_400_000);
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.terbuka).toBe(true);
    expect(brankasSesi.pin).toBe(''); // PIN tidak pernah disimpan
    expect(brankasSesi.kunci[0]?.nilai).toBe(kunciContoh.nilai);
    expect(brankasSesi.token).toBe('github_pat_UJI');
    // menyimpan perubahan tanpa PIN
    brankasSesi.token = 'github_pat_BARU';
    await simpanBrankas();
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.token).toBe('github_pat_BARU');
    // dan PIN tetap membuka brankas yang sama
    tabBaru();
    await muatBrankas();
    kunciSesi();
    await bukaDenganPin('246801');
    expect(brankasSesi.token).toBe('github_pat_BARU');
  });

  it('kunci sekarang menghapus ingatan: tab baru terkunci; PIN salah ditolak', async () => {
    await buatBrankas('246801', { kunci: [kunciContoh] });
    kunciSesi();
    await new Promise((r) => setTimeout(r, 20));
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.terbuka).toBe(false);
    await expect(bukaDenganPin('0000')).rejects.toThrow(/PIN salah/);
    expect(brankasSesi.terbuka).toBe(false);
    await bukaDenganPin('246801');
    expect(brankasSesi.terbuka).toBe(true);
  });

  it('ingatan kedaluwarsa tidak dipakai; durasi 0 tidak menyimpan; mengubah durasi berlaku saat itu juga', async () => {
    await buatBrankas('246801', { kunci: [kunciContoh] });
    const rekam = (await bacaAi<{ sampai: number }>('ingat')) as { sampai: number };
    const { tulisAi } = await import('../src/io/simpan');
    await tulisAi('ingat', { ...rekam, sampai: Date.now() - 1000 });
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.terbuka).toBe(false);
    expect(await bacaAi('ingat')).toBeUndefined();

    await bukaDenganPin('246801');
    await aturIngat(0);
    expect(await bacaAi('ingat')).toBeUndefined();
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.ingatHari).toBe(0);
    expect(brankasSesi.terbuka).toBe(false);

    await bukaDenganPin('246801');
    expect(await bacaAi('ingat')).toBeUndefined(); // durasi 0 tersimpan sebagai pilihan
    await aturIngat(30);
    expect(brankasSesi.ingatSampai).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  it('ganti PIN: PIN lama tidak berlaku lagi, ingatan diperbarui, isi utuh', async () => {
    await buatBrankas('246801', { kunci: [kunciContoh], token: 'tok' });
    await gantiPin('135791');
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.terbuka).toBe(true);
    expect(brankasSesi.token).toBe('tok');
    kunciSesi();
    await new Promise((r) => setTimeout(r, 20));
    tabBaru();
    await muatBrankas();
    await expect(bukaDenganPin('246801')).rejects.toThrow(/PIN salah/);
    await bukaDenganPin('135791');
    expect(brankasSesi.kunci[0]?.nilai).toBe(kunciContoh.nilai);
  });

  it('ingatan milik brankas lain (garam berbeda) tidak dipakai', async () => {
    await buatBrankas('246801', { kunci: [kunciContoh] });
    const ingatLama = await bacaAi('ingat');
    const { tulisAi } = await import('../src/io/simpan');
    await buatBrankas('246801', { kunci: [] }); // brankas baru, garam baru
    await tulisAi('ingat', ingatLama);
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.terbuka).toBe(false);
  });
});

describe('kunci API tanpa PIN, token ber-PIN (keputusan 17 Des 2026)', () => {
  it('kunci API tersimpan tanpa brankas dan tetap ada setelah token dikunci atau dihapus', async () => {
    const { simpanKunci, hapusBrankasSesi, hapusKunciPerangkat } = await import('../src/ui/brankasSesi');
    brankasSesi.kunci = [kunciContoh];
    await simpanKunci();
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.brankas).toBeNull();
    expect(brankasSesi.kunci[0]?.nilai).toBe(kunciContoh.nilai);
    expect(JSON.stringify(await bacaAi('kunciAi'))).not.toContain(kunciContoh.nilai); // tidak tersimpan mentah
    await buatBrankas('246801', { token: 'github_pat_UJI' });
    kunciSesi();
    expect(brankasSesi.token).toBe('');
    expect(brankasSesi.kunci).toHaveLength(1);
    await hapusBrankasSesi();
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.kunci).toHaveLength(1);
    await hapusKunciPerangkat();
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.kunci).toHaveLength(0);
  });

  it('brankas lama (kunci + token) dipindah saat dibuka: kunci keluar tanpa PIN, token tetap ber-PIN', async () => {
    const { buatBrankasBaru, bukaBrankas } = await import('../src/ai/brankas');
    const { tulisAi } = await import('../src/io/simpan');
    const lama = await buatBrankasBaru('246801', { kunci: [kunciContoh], token: 'github_pat_LAMA' });
    await tulisAi('brankas', lama.brankas);
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.kunciLamaMungkin).toBe(true);
    expect(brankasSesi.kunci).toHaveLength(0);
    await bukaDenganPin('246801');
    expect(brankasSesi.kunciLamaMungkin).toBe(false);
    expect(brankasSesi.kunci[0]?.nilai).toBe(kunciContoh.nilai);
    const isi = await bukaBrankas('246801', (await bacaAi('brankas'))!);
    expect(isi.kunci).toHaveLength(0);
    expect(isi.token).toBe('github_pat_LAMA');
    // tab baru tanpa ingatan PIN: kunci tetap ada, token terkunci
    await aturIngat(0);
    tabBaru();
    await muatBrankas();
    expect(brankasSesi.terbuka).toBe(false);
    expect(brankasSesi.kunciLamaMungkin).toBe(false);
    expect(brankasSesi.kunci[0]?.nilai).toBe(kunciContoh.nilai);
  });
});
