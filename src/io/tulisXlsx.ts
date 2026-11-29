import { strToU8, zipSync } from 'fflate';

/** Gaya sel yang tersedia (indeks ke `cellXfs` pada styles.xml di bawah). */
export const GAYA = { biasa: 0, judul: 1, kepala: 2, kepala2: 3, isi: 4, istirahat: 5, abu: 6, labelBaris: 7, teks: 8, warna: 9 } as const;

export interface SelTulis {
  v: string | number | null;
  /** indeks gaya (lihat `GAYA`) */
  s?: number;
  /** warna latar (RRGGBB) khusus sel ini; memakai gaya `warna` */
  warna?: string;
}
export interface LembarTulis {
  /** maksimal 31 karakter tanpa : \ / ? * [ ] (dirapikan otomatis) */
  nama: string;
  baris: (SelTulis | string | number | null)[][];
  /** lebar kolom (satuan karakter) mulai kolom A */
  lebarKolom?: number[];
  /** rentang yang digabung: [barisAwal, kolomAwal, barisAkhir, kolomAkhir], indeks mulai 0 */
  gabung?: [number, number, number, number][];
  /** jumlah baris dan kolom awal yang dibekukan saat digulir */
  beku?: { baris?: number; kolom?: number };
  /** tinggi baris (poin) per indeks baris; kosong = otomatis */
  tinggiBaris?: Record<number, number>;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// karakter kontrol (selain tab, LF, CR) tidak sah di XML 1.0
const bersih = (s: string): string => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** Huruf kolom dari indeks 0: 0 = A, 26 = AA. */
export function hurufKolom(i: number): string {
  let n = i;
  let h = '';
  do {
    h = String.fromCharCode(65 + (n % 26)) + h;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return h;
}

export const namaSheetAman = (s: string): string => bersih(s).replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Sheet';

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="4"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0D1E33"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFCBD5E1"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="10">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function xmlLembar(l: LembarTulis, gayaWarna: Map<string, number>): string {
  const rows = l.baris
    .map((b, r) => {
      const sel = b
        .map((c, k) => {
          if (c === null || c === undefined) return '';
          const o: SelTulis = typeof c === 'object' ? c : { v: c };
          if (o.v === null) return o.s !== undefined || o.warna ? `<c r="${hurufKolom(k)}${r + 1}" s="${o.warna ? (gayaWarna.get(o.warna) ?? 0) : (o.s ?? 0)}"/>` : '';
          const s = o.warna ? (gayaWarna.get(o.warna) ?? GAYA.warna) : (o.s ?? 0);
          const ref = `${hurufKolom(k)}${r + 1}`;
          return typeof o.v === 'number' && Number.isFinite(o.v)
            ? `<c r="${ref}" s="${s}"><v>${o.v}</v></c>`
            : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(bersih(String(o.v)))}</t></is></c>`;
        })
        .join('');
      const tinggi = l.tinggiBaris?.[r];
      return `<row r="${r + 1}"${tinggi ? ` ht="${tinggi}" customHeight="1"` : ''}>${sel}</row>`;
    })
    .join('');
  const kolom = l.lebarKolom?.length ? `<cols>${l.lebarKolom.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const beku = l.beku && ((l.beku.baris ?? 0) > 0 || (l.beku.kolom ?? 0) > 0)
    ? (() => {
        const b = l.beku.baris ?? 0;
        const k = l.beku.kolom ?? 0;
        const panel = b > 0 && k > 0 ? 'bottomRight' : b > 0 ? 'bottomLeft' : 'topRight';
        return `<sheetViews><sheetView workbookViewId="0"><pane ${k > 0 ? `xSplit="${k}" ` : ''}${b > 0 ? `ySplit="${b}" ` : ''}topLeftCell="${hurufKolom(k)}${b + 1}" activePane="${panel}" state="frozen"/></sheetView></sheetViews>`;
      })()
    : '';
  const gabung = l.gabung?.length ? `<mergeCells count="${l.gabung.length}">${l.gabung.map(([r1, c1, r2, c2]) => `<mergeCell ref="${hurufKolom(c1)}${r1 + 1}:${hurufKolom(c2)}${r2 + 1}"/>`).join('')}</mergeCells>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${beku}<sheetFormatPr defaultRowHeight="14"/>${kolom}<sheetData>${rows}</sheetData>${gabung}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

/**
 * Menulis berkas .xlsx tanpa pustaka spreadsheet: paket zip berisi XML minimal (teks sebagai inlineStr).
 * Sel boleh membawa warna latar sendiri (`warna`: RRGGBB); gaya itu ditambahkan ke styles.xml secara otomatis.
 */
export function tulisXlsx(lembar: LembarTulis[], judul = 'Jadwal'): Uint8Array {
  if (lembar.length === 0) throw new Error('Minimal satu lembar.');
  const nama: string[] = [];
  for (const l of lembar) {
    let n = namaSheetAman(l.nama);
    for (let i = 2; nama.some((x) => x.toLowerCase() === n.toLowerCase()); i++) n = `${namaSheetAman(l.nama).slice(0, 28)} ${i}`;
    nama.push(n);
  }
  // gaya warna: satu xf per warna yang dipakai (hanya RRGGBB)
  const warna = [...new Set(lembar.flatMap((l) => l.baris.flatMap((b) => b.map((c) => (c && typeof c === 'object' ? c.warna : undefined)).filter((w): w is string => !!w && /^[0-9a-fA-F]{6}$/.test(w)))))];
  const gayaWarna = new Map<string, number>(warna.map((w, i) => [w, 10 + i]));
  const dasarXf = 10;
  const fillBaru = warna.map((w) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${w.toUpperCase()}"/></patternFill></fill>`).join('');
  const xfBaru = warna.map((_, i) => `<xf numFmtId="0" fontId="0" fillId="${6 + i}" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>`).join('');
  const styles = STYLES.replace('<fills count="6">', `<fills count="${6 + warna.length}">`).replace('</fills>', `${fillBaru}</fills>`).replace('<cellXfs count="10">', `<cellXfs count="${dasarXf + warna.length}">`).replace('</cellXfs>', `${xfBaru}</cellXfs>`);
  const berkas: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'),
    'docProps/core.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(bersih(judul))}</dc:title><dc:creator>Aplikasi Jadwal Sekolah</dc:creator></cp:coreProperties>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nama.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${lembar.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(styles),
  };
  lembar.forEach((l, i) => {
    berkas[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(xmlLembar(l, gayaWarna));
  });
  return zipSync(berkas, { level: 6 });
}
