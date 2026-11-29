import { batasi, geserSebesar, persenZoom, tampilanPas, zoomDi, type Tampilan, type Ukuran } from './zoomGeser';

/**
 * Penampil gambar layar penuh: seret untuk menggeser ke segala arah, cubit atau roda tetikus atau tombol +/- untuk memperbesar
 * dan memperkecil, ketuk dua kali untuk memperbesar cepat. Dipasang di <body> (di luar akar halaman) sehingga tidak ikut tergambar ulang.
 */
export function bukaPenampil(sumber: string, judul: string): void {
  if (typeof document === 'undefined' || document.getElementById('penampilGambar')) return;
  const akar = document.createElement('div');
  akar.id = 'penampilGambar';
  akar.setAttribute('role', 'dialog');
  akar.setAttribute('aria-modal', 'true');
  akar.setAttribute('aria-label', judul);
  akar.style.cssText = 'position:fixed;inset:0;z-index:70;background:#0b1220;display:flex;flex-direction:column;';
  const tombol = 'width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;font-size:20px;line-height:1;cursor:pointer;';
  akar.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;color:#fff;">
      <div style="flex:1;min-width:0;font:600 14px/1.2 Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${judul.replace(/</g, '&lt;')}</div>
      <button type="button" data-pg="tutup" aria-label="Tutup" style="${tombol}">✕</button>
    </div>
    <div data-pg="bingkai" style="position:relative;flex:1;overflow:hidden;touch-action:none;cursor:grab;background:#0b1220;">
      <img data-pg="gambar" alt="${judul.replace(/"/g, '&quot;')}" draggable="false" style="position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;user-select:none;-webkit-user-drag:none;visibility:hidden;">
      <div data-pg="muat" style="position:absolute;inset:0;display:grid;place-items:center;color:#cbd5e1;font:14px Inter,system-ui,sans-serif;">Memuat gambar…</div>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px calc(8px + env(safe-area-inset-bottom));color:#fff;font:12px Inter,system-ui,sans-serif;">
      <button type="button" data-pg="kecil" aria-label="Perkecil" style="${tombol}">−</button>
      <span data-pg="persen" style="min-width:48px;text-align:center;font-weight:600;">100%</span>
      <button type="button" data-pg="besar" aria-label="Perbesar" style="${tombol}">+</button>
      <button type="button" data-pg="pas" aria-label="Pas layar" style="${tombol}width:auto;padding:0 12px;font-size:13px;margin-left:8px;">Pas layar</button>
    </div>
    <div style="text-align:center;color:#94a3b8;font:11px Inter,system-ui,sans-serif;padding:0 12px 6px;">Seret untuk menggeser · cubit atau roda tetikus untuk zoom · ketuk dua kali untuk memperbesar</div>`;
  const awalOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.body.appendChild(akar);

  const $ = <T extends HTMLElement>(n: string) => akar.querySelector(`[data-pg="${n}"]`) as T;
  const bingkai = $<HTMLDivElement>('bingkai');
  const img = $<HTMLImageElement>('gambar');
  const persen = $<HTMLSpanElement>('persen');
  let u: Ukuran = { vw: 1, vh: 1, iw: 1, ih: 1 };
  let t: Tampilan = { s: 1, x: 0, y: 0 };
  let siap = false;

  const gambar = () => {
    img.style.transform = `translate(${t.x}px, ${t.y}px) scale(${t.s})`;
    persen.textContent = `${persenZoom(t, u)}%`;
  };
  const ukur = (): Ukuran => ({ vw: bingkai.clientWidth || 1, vh: bingkai.clientHeight || 1, iw: img.naturalWidth || 1, ih: img.naturalHeight || 1 });
  const pas = () => {
    u = ukur();
    t = tampilanPas(u);
    gambar();
  };
  const tengah = () => ({ cx: u.vw / 2, cy: u.vh / 2 });
  const zoom = (faktor: number, cx?: number, cy?: number) => {
    if (!siap) return;
    const c = tengah();
    t = zoomDi(t, faktor, cx ?? c.cx, cy ?? c.cy, u);
    gambar();
  };

  img.onload = () => {
    siap = true;
    img.width = img.naturalWidth;
    img.height = img.naturalHeight;
    $('muat').style.display = 'none';
    img.style.visibility = 'visible';
    pas();
  };
  img.onerror = () => {
    $('muat').textContent = 'Gambar tidak dapat dimuat.';
  };
  img.src = sumber;
  if (img.complete && img.naturalWidth) img.onload(new Event('load'));

  // ---- pointer: satu jari/tetikus = geser, dua jari = cubit
  const titik = new Map<number, { x: number; y: number }>();
  let awalCubit: { jarak: number; tengahX: number; tengahY: number; t: Tampilan } | null = null;
  const lokal = (e: PointerEvent) => {
    const r = bingkai.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const dua = () => {
    const [a, b] = [...titik.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { jarak: Math.hypot(a.x - b.x, a.y - b.y) || 1, tengahX: (a.x + b.x) / 2, tengahY: (a.y + b.y) / 2 };
  };
  bingkai.addEventListener('pointerdown', (e) => {
    if (!siap) return;
    bingkai.setPointerCapture(e.pointerId);
    titik.set(e.pointerId, lokal(e));
    bingkai.style.cursor = 'grabbing';
    if (titik.size === 2) awalCubit = { ...dua(), t };
  });
  bingkai.addEventListener('pointermove', (e) => {
    const lama = titik.get(e.pointerId);
    if (!lama || !siap) return;
    const baru = lokal(e);
    titik.set(e.pointerId, baru);
    if (titik.size >= 2 && awalCubit) {
      const d = dua();
      const faktor = d.jarak / awalCubit.jarak;
      const dasar = zoomDi(awalCubit.t, faktor, awalCubit.tengahX, awalCubit.tengahY, u);
      t = geserSebesar(dasar, d.tengahX - awalCubit.tengahX, d.tengahY - awalCubit.tengahY, u);
    } else {
      t = geserSebesar(t, baru.x - lama.x, baru.y - lama.y, u);
    }
    gambar();
  });
  const lepas = (e: PointerEvent) => {
    titik.delete(e.pointerId);
    awalCubit = null;
    if (!titik.size) bingkai.style.cursor = 'grab';
  };
  bingkai.addEventListener('pointerup', lepas);
  bingkai.addEventListener('pointercancel', lepas);
  bingkai.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = bingkai.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
  bingkai.addEventListener('dblclick', (e) => {
    if (!siap) return;
    const r = bingkai.getBoundingClientRect();
    const sudahBesar = t.s > tampilanPas(u).s * 1.5;
    if (sudahBesar) pas();
    else zoom(3, e.clientX - r.left, e.clientY - r.top);
  });

  // ---- tombol dan papan ketik
  const tutup = () => {
    document.removeEventListener('keydown', tombolKunci, true);
    window.removeEventListener('resize', ubahUkuran);
    document.body.style.overflow = awalOverflow;
    akar.remove();
  };
  const tombolKunci = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      tutup();
    } else if (e.key === '+' || e.key === '=') zoom(1.4);
    else if (e.key === '-' || e.key === '_') zoom(1 / 1.4);
    else if (e.key === '0') pas();
    else if (e.key.startsWith('Arrow') && siap) {
      const j = 60;
      t = geserSebesar(t, e.key === 'ArrowLeft' ? j : e.key === 'ArrowRight' ? -j : 0, e.key === 'ArrowUp' ? j : e.key === 'ArrowDown' ? -j : 0, u);
      gambar();
      e.preventDefault();
    }
  };
  const ubahUkuran = () => {
    if (!siap) return;
    const lama = u;
    const wasPas = Math.abs(t.s - tampilanPas(lama).s) < 1e-6;
    u = ukur();
    t = wasPas ? tampilanPas(u) : batasi(t, u);
    gambar();
  };
  document.addEventListener('keydown', tombolKunci, true);
  window.addEventListener('resize', ubahUkuran);
  akar.addEventListener('click', (e) => {
    const n = (e.target as HTMLElement).closest('[data-pg]')?.getAttribute('data-pg');
    if (n === 'tutup') tutup();
    else if (n === 'besar') zoom(1.5);
    else if (n === 'kecil') zoom(1 / 1.5);
    else if (n === 'pas') pas();
  });
  (akar.querySelector('[data-pg="tutup"]') as HTMLElement).focus();
}
