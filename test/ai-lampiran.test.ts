import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { MAKS_BARIS_TABEL, blokTabel, tabelDariBerkas, tabelKeTeks } from '../src/ai/lampiran';
import { klienGemini, type PermintaanAi } from '../src/ai/klien';
import { SesiAi } from '../src/ai/sesi';
import { proyekSekolah } from '../src/model/sekolahData';

describe('Asisten: lampiran', () => {
  it('CSV dan teks menjadi tabel teks; baris kosong dibuang', () => {
    const t = tabelDariBerkas('wali.csv', strToU8('No,Nama,Kelas\n1,"Puji Hartini, ST",X AT 1\n,,\n2,Sri,X AT 2\n'));
    expect(t.teks).toBe('No | Nama | Kelas\n1 | Puji Hartini, ST | X AT 1\n2 | Sri | X AT 2');
    expect(t.terpotong).toBe(false);
  });

  it('tabel besar dipotong dan ditandai', () => {
    const baris = Array.from({ length: MAKS_BARIS_TABEL + 50 }, (_, i) => [i, 'x']);
    const t = tabelKeTeks('besar.xlsx', [{ baris }]);
    expect(t.terpotong).toBe(true);
    expect(t.teks.split('\n')).toHaveLength(MAKS_BARIS_TABEL);
    expect(blokTabel([t])).toContain('dipotong');
  });

  it('xlsx dibaca per sheet', () => {
    const xlsx = zipSync({
      '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
      'xl/workbook.xml': strToU8('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Wali" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      'xl/_rels/workbook.xml.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>X AT 1</t></is></c><c r="B1" t="inlineStr"><is><t>ABC</t></is></c></row></sheetData></worksheet>'),
    });
    const t = tabelDariBerkas('wali.xlsx', xlsx);
    expect(t.teks).toContain('# Wali');
    expect(t.teks).toContain('X AT 1 | ABC');
  });

  it('gambar dikirim sebagai inlineData pada pesan, bukan disimpan di riwayat', async () => {
    let badan: { contents: { parts: Record<string, unknown>[] }[] } | undefined;
    const klien = klienGemini(async (_u, i) => {
      badan = JSON.parse(String(i?.body));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"jawaban":"| 1 | A | X AT 1 |","instruksi":[]}' }] } }], usageMetadata: {} }), { status: 200 });
    });
    const sesi = new SesiAi({ panggil: async (req: PermintaanAi) => { const r = await klien.hasilkan('k', 'm', req); return r.ok ? { ok: true as const, teks: r.teks, model: 'm', kunciLabel: 'k', token: r.token } : { ok: false as const, alasan: 'lain' as never, pesan: r.pesan }; } } as never);
    const p = proyekSekolah('tahun');
    const g = await sesi.kirim('Baca tabel ini', p, {}, [{ nama: 'wali.jpg', mime: 'image/jpeg', data: 'QUJD' }], [{ nama: 'x.csv', teks: 'a | b', terpotong: false }]);
    const bagian = badan?.contents.at(-1)?.parts ?? [];
    expect(bagian[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
    expect(String(bagian.at(-1)?.text)).toContain('[Lampiran tabel: x.csv]');
    expect(g.peran).toBe('ai');
    const admin = sesi.tampil.find((x) => x.peran === 'admin');
    expect(admin?.lampiran).toEqual(['wali.jpg', 'x.csv']);
    expect(JSON.stringify(sesi.riwayat)).not.toContain('QUJD');
    expect(sesi.riwayat[0]?.teks).toContain('[Lampiran: wali.jpg, x.csv');
  });
});
