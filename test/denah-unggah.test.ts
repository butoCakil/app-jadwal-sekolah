import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bersihkanIdentitas } from '../src/model/identitas';
import { BERKAS_DENAH, denahEfektif } from '../src/model/denah';
import { denahHtml } from '../src/ui/denahHtml';
import { bangunTerbit, bacaTerbit } from '../src/terbit/format';
import { terapkanPengaturan, uraiPengaturan } from '../src/ai/pengaturanAi';
import { unggahKeRepo, shaBlobBita } from '../src/terbit/github';

const denah = { berkas: 'berkas/denah-0123456789ab.jpg', lebar: 2000, tinggi: 1000 };

describe('denah unggahan', () => {
  it('rujukan sah ikut terbit dan dipakai; yang aneh dibuang', () => {
    const p = proyekSekolah('tahun');
    expect(denahEfektif(p).berkas).toBe(BERKAS_DENAH);
    p.identitas = { denah };
    const t = bacaTerbit(JSON.stringify(bangunTerbit(p)));
    expect(t.ok && denahEfektif(t.terbit.proyek)).toEqual({ berkas: denah.berkas, rasio: 2, khusus: true });
    for (const buruk of ['https://x.test/a.jpg', 'berkas/../a.jpg', 'berkas/denah-0123456789ab.jpg" onerror="x'])
      expect(bersihkanIdentitas({ denah: { ...denah, berkas: buruk } })).toBeUndefined();
  });

  it('gambar unggahan punya cadangan ke repo, bawaan tidak', () => {
    const p = proyekSekolah('tahun');
    expect(denahHtml(p.master.ruang)).not.toContain('onerror');
    const h = denahHtml(p.master.ruang, undefined, false, false, '', denahEfektif({ identitas: { denah } }));
    expect(h).toContain(`src="${denah.berkas}"`);
    expect(h).toContain(`data/terbit/${denah.berkas}`);
  });

  it('op Asisten: AI tidak bisa mengisi rujukan sendiri; bawaan dan lampiran', () => {
    const galat: string[] = [];
    expect(uraiPengaturan({ op: 'denah', dari: 'lampiran', unggahan: denah }, 't', galat)).toBeNull();
    expect(uraiPengaturan({ op: 'denah', dari: 'lain' }, 't', [])).toBeNull();
    const p = proyekSekolah('tahun');
    terapkanPengaturan(p, { op: 'denah', dari: 'lampiran', unggahan: denah }, 't', []);
    expect(p.identitas?.denah).toEqual(denah);
    terapkanPengaturan(p, { op: 'denah', dari: 'bawaan' }, 't', []);
    expect(p.identitas).toBeUndefined();
  });

  it('unggah: berkas yang sudah ada dengan isi sama tidak ditulis lagi', async () => {
    const isi = new Uint8Array([0xff, 0xd8, 1, 2, 3]);
    const sha = await shaBlobBita(isi);
    const panggilan: string[] = [];
    let ada = false;
    const ambil = (async (_u: string, o?: RequestInit) => {
      panggilan.push(o?.method ?? 'GET');
      if (o?.method === 'PUT') {
        expect(atob(JSON.parse(String(o.body)).content).length).toBe(isi.length);
        return new Response(JSON.stringify({ content: { sha } }), { status: 201 });
      }
      return ada ? new Response(JSON.stringify([{ name: 'a.jpg', sha }])) : new Response('{}', { status: 404 });
    }) as typeof fetch;
    const o = { token: 'x'.repeat(30), berkas: 'data/terbit/berkas/a.jpg', isi, pesan: 'u' };
    expect((await unggahKeRepo(o, ambil)).ok).toBe(true);
    ada = true;
    expect((await unggahKeRepo(o, ambil)).ok).toBe(true);
    expect(panggilan).toEqual(['GET', 'PUT', 'GET']);
  });
});
