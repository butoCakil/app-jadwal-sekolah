// Logo untuk PDF: PDF memasang gambar JPEG apa adanya, jadi logo (PNG/JPG/SVG) digambar ke kanvas persegi berlatar putih lalu dikodekan JPEG.

const SISI = 256;

/** null/gagal = PDF dibuat tanpa logo (tidak menggagalkan cetak). */
export async function logoUntukPdf(dataUrl: string | null): Promise<Uint8Array | undefined> {
  if (!dataUrl) return undefined;
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const w = img.naturalWidth || SISI;
    const h = img.naturalHeight || SISI;
    const skala = Math.min(SISI / w, SISI / h);
    const lw = w * skala;
    const lh = h * skala;
    const kanvas = document.createElement('canvas');
    kanvas.width = SISI;
    kanvas.height = SISI;
    const ctx = kanvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SISI, SISI);
    ctx.drawImage(img, (SISI - lw) / 2, (SISI - lh) / 2, lw, lh);
    const blob = await new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, 'image/jpeg', 0.92));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}
