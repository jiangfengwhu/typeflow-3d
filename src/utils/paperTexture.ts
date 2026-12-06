import type { PaperTheme } from '../types/typewriter';

const TILE_SIZE = 512;

export interface PaperTextureSet {
  rawAlbedoCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
  litAlbedoCanvas: HTMLCanvasElement;
  litNightAlbedoCanvas: HTMLCanvasElement;
}

const textureSetCache = new Map<string, PaperTextureSet>();
const litDataUrlCache = new Map<string, string>();

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  const n = parseInt(full, 16) || 0;
  const toLin = (u: number) => {
    const c = u / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return [toLin((n >> 16) & 255), toLin((n >> 8) & 255), toLin(n & 255)];
}

function srgbByteToLinear(b: number): number {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgbByte(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / len, y / len, z / len];
}

// Match Three.js ACESFilmicToneMapping exact shader curve
function acesFilmicChannel(r: number, g: number, b: number, exposure: number): [number, number, number] {
  const scale = exposure / 0.6;
  const sr = r * scale;
  const sg = g * scale;
  const sb = b * scale;

  // Column-major ACESInputMat from Three.js tonemapping_pars_fragment
  const ir = 0.59719 * sr + 0.35458 * sg + 0.04823 * sb;
  const ig = 0.07600 * sr + 0.90834 * sg + 0.01566 * sb;
  const ib = 0.02840 * sr + 0.13383 * sg + 0.83777 * sb;

  const fit = (v: number) => {
    const a = v * (v + 0.0245786) - 0.000090537;
    const denom = v * (0.983729 * v + 0.432951) + 0.238081;
    return a / denom;
  };
  const fr = fit(ir);
  const fg = fit(ig);
  const fb = fit(ib);

  // Column-major ACESOutputMat from Three.js tonemapping_pars_fragment
  const or = Math.max(0, Math.min(1, 1.60475 * fr - 0.53108 * fg - 0.07367 * fb));
  const og = Math.max(0, Math.min(1, -0.10208 * fr + 1.10813 * fg - 0.00605 * fb));
  const ob = Math.max(0, Math.min(1, -0.00327 * fr - 0.07276 * fg + 1.07602 * fb));
  return [or, og, ob];
}

/**
 * Shared heightfield for paper tooth, linen cross-rib embossing, and kraft fibers.
 */
function buildPaperHeightfield(paper: PaperTheme, rand: () => number): Float32Array {
  const size = TILE_SIZE;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = y * size + x;
      const wave1 =
        Math.sin((x / size) * Math.PI * 6) * Math.cos((y / size) * Math.PI * 6) * 0.16;
      const wave2 =
        Math.sin(((x + y) / size) * Math.PI * 18) * 0.09 +
        Math.cos(((x - y) / size) * Math.PI * 22) * 0.08;
      const fine = (rand() - 0.5) * 0.42;

      let h = 0.5 + wave1 + wave2 + fine;

      if (paper.texture === 'linen') {
        const warp = Math.sin((x / size) * Math.PI * 128) * 0.24;
        const weft = Math.sin((y / size) * Math.PI * 128) * 0.24;
        h += warp + weft;
      } else if (paper.texture === 'kraft') {
        const strand = Math.sin(((x * 0.7 + y * 1.4) / size) * Math.PI * 96) * 0.2;
        h += strand + (rand() - 0.5) * 0.28;
      }

      height[idx] = Math.max(0, Math.min(1, h));
    }
  }

  const smoothH = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      smoothH[y * size + x] =
        (height[y * size + x] * 4 +
          height[y * size + xm] +
          height[y * size + xp] +
          height[ym * size + x] +
          height[yp * size + x]) /
        8;
    }
  }
  return smoothH;
}

function buildRawAlbedoCanvas(paper: PaperTheme, rand: () => number): HTMLCanvasElement {
  const size = TILE_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = paper.paperBg;
  ctx.fillRect(0, 0, size, size);

  // Subtle tonal pulp clouds wrapped seamlessly at edges
  for (let i = 0; i < 36; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 34 + rand() * 82;
    const bright = rand() > 0.45;
    const drawCloud = (ox: number, oy: number) => {
      const g = ctx.createRadialGradient(cx + ox, cy + oy, 2, cx + ox, cy + oy, r);
      g.addColorStop(0, bright ? 'rgba(255, 250, 252, 0.055)' : 'rgba(56, 36, 48, 0.04)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    };
    drawCloud(0, 0);
    if (cx - r < 0) drawCloud(size, 0);
    if (cx + r > size) drawCloud(-size, 0);
    if (cy - r < 0) drawCloud(0, size);
    if (cy + r > size) drawCloud(0, -size);
  }

  // Organic cotton/plant micro-fibers
  const fiberCount = paper.texture === 'kraft' ? 420 : 250;
  for (let i = 0; i < fiberCount; i += 1) {
    const fx = rand() * size;
    const fy = rand() * size;
    const len = 4 + rand() * (paper.texture === 'kraft' ? 14 : 9);
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.36 ? paper.speckleColor : 'rgba(255, 252, 248, 0.2)';
    ctx.lineWidth = 0.55 + rand() * 0.7;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(
      fx + Math.cos(ang + 0.4) * len * 0.5,
      fy + Math.sin(ang + 0.4) * len * 0.5,
      fx + Math.cos(ang) * len,
      fy + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  // Irregular organic paper specks
  const speckCount = paper.texture === 'kraft' ? 380 : 275;
  for (let i = 0; i < speckCount; i += 1) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sr = 0.55 + rand() * 1.65;
    ctx.fillStyle = rand() > 0.28 ? paper.speckleColor : 'rgba(54, 30, 44, 0.44)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr, sr * (0.6 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Texture-specific weave / ruling details
  if (paper.texture === 'linen') {
    ctx.strokeStyle = 'rgba(92, 74, 48, 0.068)';
    ctx.lineWidth = 1;
    for (let k = 0; k < size; k += 4) {
      ctx.beginPath();
      ctx.moveTo(k, 0);
      ctx.lineTo(k, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, k);
      ctx.lineTo(size, k);
      ctx.stroke();
    }
  } else if (paper.texture === 'grid') {
    ctx.strokeStyle = 'rgba(44, 74, 94, 0.14)';
    ctx.lineWidth = 1;
    for (let k = 0; k < size; k += 32) {
      ctx.beginPath();
      ctx.moveTo(k + 0.5, 0);
      ctx.lineTo(k + 0.5, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, k + 0.5);
      ctx.lineTo(size, k + 0.5);
      ctx.stroke();
    }
  } else if (paper.texture === 'ruled') {
    ctx.strokeStyle = 'rgba(72, 58, 104, 0.15)';
    ctx.lineWidth = 1;
    for (let y = 16; y < size; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(size, y + 0.5);
      ctx.stroke();
    }
  }

  return canvas;
}

function buildPaperTextureSet(paper: PaperTheme): PaperTextureSet {
  const size = TILE_SIZE;
  const seedBase =
    paper.texture === 'cotton'
      ? 101
      : paper.texture === 'linen'
      ? 202
      : paper.texture === 'kraft'
      ? 303
      : paper.texture === 'grid'
      ? 404
      : 505;

  const smoothH = buildPaperHeightfield(paper, seededRand(seedBase));
  const rawAlbedoCanvas = buildRawAlbedoCanvas(paper, seededRand(seedBase + 17));

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nctx = normalCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(size, size);

  const roughnessCanvas = document.createElement('canvas');
  roughnessCanvas.width = size;
  roughnessCanvas.height = size;
  const rctx = roughnessCanvas.getContext('2d')!;
  const rImg = rctx.createImageData(size, size);

  const litAlbedoCanvas = document.createElement('canvas');
  litAlbedoCanvas.width = size;
  litAlbedoCanvas.height = size;
  const lctx = litAlbedoCanvas.getContext('2d')!;
  const lImg = lctx.createImageData(size, size);

  const litNightAlbedoCanvas = document.createElement('canvas');
  litNightAlbedoCanvas.width = size;
  litNightAlbedoCanvas.height = size;
  const lnctx = litNightAlbedoCanvas.getContext('2d')!;
  const lnImg = lnctx.createImageData(size, size);

  const rawCtx = rawAlbedoCanvas.getContext('2d')!;
  const rawPixels = rawCtx.getImageData(0, 0, size, size).data;

  const strength = paper.texture === 'linen' ? 3.5 : paper.texture === 'kraft' ? 3.8 : 2.75;
  const normalScale = 1.05;
  const exposure = 0.88;

  // Exact Paper3DCanvas studio lighting vectors & linear colors
  const Lk = normalize3(-1.6, -1.2, 4.2);
  const Lr = normalize3(2.8, 0.2, 2.0);
  const keyCol = hexToLinearRgb('#fff8f3');
  const rimCol = hexToLinearRgb('#ffeef6');
  const skyCol = hexToLinearRgb('#a88f9e');
  const groundCol = hexToLinearRgb('#3d2b36');
  const keyInt = 1.38;
  const rimInt = 0.34;
  const hemiInt = 0.28;
  const envBoost = 1.08;

  // Nocturnal card lighting preserving embossed stock tooth without any center halo
  const nightTint = hexToLinearRgb('#261d28');
  const nightKeyCol = hexToLinearRgb('#cfc0cf');

  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (smoothH[y * size + xp] - smoothH[y * size + xm]) * strength;
      const dY = (smoothH[yp * size + x] - smoothH[ym * size + x]) * strength;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + 1);
      const nx = -dX * invLen;
      const ny = -dY * invLen;
      const nz = invLen;

      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      const roughVal = Math.round((0.86 + smoothH[y * size + x] * 0.13) * 255);
      rImg.data[p] = roughVal;
      rImg.data[p + 1] = roughVal;
      rImg.data[p + 2] = roughVal;
      rImg.data[p + 3] = 255;

      // Perturbed normal with Three.js normalScale (note tangent Y flips sign in screen/texture space)
      const [snx, sny, snz] = normalize3(nx * normalScale, -ny * normalScale, nz);
      const ar = srgbByteToLinear(rawPixels[p]);
      const ag = srgbByteToLinear(rawPixels[p + 1]);
      const ab = srgbByteToLinear(rawPixels[p + 2]);

      const keyDot = Math.max(0, snx * Lk[0] + sny * Lk[1] + snz * Lk[2]);
      const rimDot = Math.max(0, snx * Lr[0] + sny * Lr[1] + snz * Lr[2]);
      const hemiW = 0.5 + 0.5 * sny;

      const hr = (groundCol[0] * (1 - hemiW) + skyCol[0] * hemiW) * hemiInt;
      const hg = (groundCol[1] * (1 - hemiW) + skyCol[1] * hemiW) * hemiInt;
      const hb = (groundCol[2] * (1 - hemiW) + skyCol[2] * hemiW) * hemiInt;

      const irrR = keyCol[0] * keyInt * keyDot + rimCol[0] * rimInt * rimDot + hr * Math.PI;
      const irrG = keyCol[1] * keyInt * keyDot + rimCol[1] * rimInt * rimDot + hg * Math.PI;
      const irrB = keyCol[2] * keyInt * keyDot + rimCol[2] * rimInt * rimDot + hb * Math.PI;

      const radR = (ar / Math.PI) * irrR + ar * envBoost;
      const radG = (ag / Math.PI) * irrG + ag * envBoost;
      const radB = (ab / Math.PI) * irrB + ab * envBoost;

      const [tr, tg, tb] = acesFilmicChannel(radR, radG, radB, exposure);
      lImg.data[p] = linearToSrgbByte(tr);
      lImg.data[p + 1] = linearToSrgbByte(tg);
      lImg.data[p + 2] = linearToSrgbByte(tb);
      lImg.data[p + 3] = 255;

      // Nocturnal embossed cardstock preserving subtle paper stock hue & micro-relief
      const nightIrr = 0.045 + 0.085 * keyDot + 0.025 * rimDot;
      const nr = (ar * 0.42 + nightTint[0] * 0.58) * nightKeyCol[0] * nightIrr * 3.2;
      const ng = (ag * 0.42 + nightTint[1] * 0.58) * nightKeyCol[1] * nightIrr * 3.2;
      const nb = (ab * 0.42 + nightTint[2] * 0.58) * nightKeyCol[2] * nightIrr * 3.2;
      const [ntr, ntg, ntb] = acesFilmicChannel(nr, ng, nb, exposure);
      lnImg.data[p] = linearToSrgbByte(ntr);
      lnImg.data[p + 1] = linearToSrgbByte(ntg);
      lnImg.data[p + 2] = linearToSrgbByte(ntb);
      lnImg.data[p + 3] = 255;
    }
  }

  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);
  lctx.putImageData(lImg, 0, 0);
  lnctx.putImageData(lnImg, 0, 0);

  return {
    rawAlbedoCanvas,
    normalCanvas,
    roughnessCanvas,
    litAlbedoCanvas,
    litNightAlbedoCanvas,
  };
}

export function getPaperTextureSet(paper: PaperTheme): PaperTextureSet {
  const key = `${paper.id}:${paper.paperBg}`;
  const cached = textureSetCache.get(key);
  if (cached) return cached;
  const built = buildPaperTextureSet(paper);
  textureSetCache.set(key, built);
  return built;
}

export function getLitPaperTileCanvas(paper: PaperTheme): HTMLCanvasElement {
  return getPaperTextureSet(paper).litAlbedoCanvas;
}

export function getLitNightPaperTileCanvas(paper: PaperTheme): HTMLCanvasElement {
  return getPaperTextureSet(paper).litNightAlbedoCanvas;
}

export function getLitPaperTileDataUrl(paper: PaperTheme): string {
  const key = `${paper.id}:${paper.paperBg}`;
  const cached = litDataUrlCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const url = getLitPaperTileCanvas(paper).toDataURL('image/png');
  litDataUrlCache.set(key, url);
  return url;
}

export function getPaperTileCanvas(paper: PaperTheme): HTMLCanvasElement {
  return getLitPaperTileCanvas(paper);
}

export function getPaperTileDataUrl(paper: PaperTheme): string {
  return getLitPaperTileDataUrl(paper);
}
