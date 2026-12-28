import * as THREE from 'three';

export type FabricType = 'jersey' | 'fleece' | 'wool' | 'poplin' | 'silk' | 'boucle' | 'linen' | 'rib';
export type GarmentType = 'tshirt' | 'hoodie' | 'overcoat' | 'shirt' | 'dress' | 'bomber' | 'overshirt';

export interface FabricTextureSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  sheenRoughnessMap: THREE.DataTexture;
  repeat: [number, number];
  normalScale: number;
  sheen: number;
  sheenRoughness: number;
  metalness: number;
  iridescence: number;
  iridescenceIOR: number;
  envMapIntensity: number;
  /** Physical weave micro-roughness range baked into roughnessMap (material.roughness = 1.0) */
  baseRoughness: number;
}

export interface WalnutTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

export interface MetalTextureSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

export interface FloorTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

export interface WallTextureSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

const fabricCache = new Map<FabricType, FabricTextureSet>();
const detailMapCache = new Map<GarmentType, THREE.CanvasTexture>();
const garmentAoCache = new Map<GarmentType, THREE.CanvasTexture>();
let woodTextureCache: WalnutTextureSet | null = null;
let brushedMetalCache: MetalTextureSet | null = null;
let floorTextureCache: FloorTextureSet | null = null;
let wallTextureCache: WallTextureSet | null = null;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fast seamless periodic hash noise in [0, 1] for artifact-free tiling */
function periodicHash(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function periodicValueNoise(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = periodicHash(x0, y0, period, seed);
  const n10 = periodicHash(x0 + 1, y0, period, seed);
  const n01 = periodicHash(x0, y0 + 1, period, seed);
  const n11 = periodicHash(x0 + 1, y0 + 1, period, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += periodicValueNoise(u * freq, v * freq, freq, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureCanvasTexture(
  canvas: HTMLCanvasElement,
  repeat: [number, number],
  isColor: boolean,
  anisotropy: number,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeDataTexture(
  data: Uint8Array,
  size: number,
  repeat: [number, number],
  anisotropy: number,
  isColor = false
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a seamless tileable heightfield in [0, 1] into a crisp OpenGL
 * tangent-space RGB normal map using a 3×3 Sobel operator.
 */
function buildNormalDataFromHeight(height: Float32Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      out[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      out[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * High-resolution 2048×1024 garment editorial detail albedo map.
 * Multiplies cleanly with `material.color` so colorway transitions retain
 * micro-weave texture, stitching, seams, labels, and editorial typography.
 *
 * UV mapping from `buildLoftedClothShell` (flipY = false):
 *   u = 0.00 / 1.00 : Right side seam
 *   u = 0.25 (x=512): Center FRONT chest
 *   u = 0.50 (x=1024): Left side seam
 *   u = 0.75 (x=1536): Center BACK
 *   v = 0.00 (y=0)   : Neckline / shoulder
 *   v = 1.00 (y=1024): Hem
 */
export function getGarmentDetailMap(type: GarmentType, maxAnisotropy = 8): THREE.CanvasTexture {
  const existing = detailMapCache.get(type);
  if (existing) {
    existing.anisotropy = Math.max(existing.anisotropy, maxAnisotropy);
    return existing;
  }

  const W = 2048;
  const H = 1024;
  const [canvas, ctx] = makeCanvas(W, H);
  const rand = mulberry32(type.charCodeAt(0) * 919 + type.length * 37);

  // Subtle warm-neutral woven base so material.color carries true swatch hue with depth
  ctx.fillStyle = '#FAFAFA';
  ctx.fillRect(0, 0, W, H);

  // Soft low-frequency yarn dye variation (natural heathering — kills flat CG look)
  for (let i = 0; i < 42; i++) {
    const cx = rand() * W;
    const cy = rand() * H;
    const r = 80 + rand() * 180;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    const dark = rand() > 0.48;
    grad.addColorStop(0, dark ? 'rgba(18,18,16,0.032)' : 'rgba(255,255,255,0.038)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Fine organic yarn slub micro-variation across the whole cloth
  ctx.save();
  for (let i = 0; i < 18000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const alpha = 0.015 + rand() * 0.028;
    ctx.fillStyle = rand() > 0.48 ? `rgba(255,255,255,${alpha})` : `rgba(18,18,16,${alpha})`;
    if (rand() > 0.45) {
      ctx.fillRect(x, y, 3 + rand() * 10, 1);
    } else {
      ctx.fillRect(x, y, 1, 3 + rand() * 8);
    }
  }
  ctx.restore();

  // Soft vertical studio drape shadow bands complementing real high-poly geometry folds
  const foldCount = type === 'dress' ? 18 : type === 'overcoat' ? 12 : 10;
  for (let i = 0; i < foldCount; i++) {
    const fx = (i / foldCount) * W + (rand() - 0.5) * 34;
    const fw = 42 + rand() * 68;
    const grad = ctx.createLinearGradient(fx - fw, 0, fx + fw, 0);
    const depth = type === 'dress' ? 0.115 : 0.068;
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.45, `rgba(14,14,12,${depth})`);
    grad.addColorStop(0.74, `rgba(255,255,255,${depth * 0.52})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(fx - fw, H * 0.08, fw * 2, H * 0.92);
  }

  // Deepen natural armhole/under-sleeve self-occlusion pockets at side seams
  for (const ax of [0, W * 0.5, W]) {
    const ag = ctx.createRadialGradient(ax, H * 0.22, 18, ax, H * 0.22, 220);
    ag.addColorStop(0, 'rgba(10,10,8,0.22)');
    ag.addColorStop(0.55, 'rgba(12,12,10,0.08)');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.fillRect(ax - 220, 0, 440, H * 0.5);
  }

  // Gentle vertical tonal gradient (luminous shoulders, weighty grounded hem)
  const vGrad = ctx.createLinearGradient(0, 0, 0, H);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
  vGrad.addColorStop(0.26, 'rgba(0,0,0,0)');
  vGrad.addColorStop(1, 'rgba(14,14,12,0.11)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, W, H);

  // Tailored French / felled side seams with dual needle topstitching
  const drawSeam = (cx: number) => {
    const sg = ctx.createLinearGradient(cx - 38, 0, cx + 38, 0);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(0.5, 'rgba(12,12,10,0.14)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(cx - 38, 0, 76, H);

    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 4, 0);
    ctx.lineTo(cx - 4, H);
    ctx.moveTo(cx + 4, 0);
    ctx.lineTo(cx + 4, H);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  drawSeam(0);
  drawSeam(W * 0.5);
  drawSeam(W);

  // Double-needle turned bottom hem topstitching
  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(0, H - 40);
  ctx.lineTo(W, H - 40);
  ctx.moveTo(0, H - 28);
  ctx.lineTo(W, H - 28);
  ctx.stroke();
  ctx.setLineDash([]);

  // Garment-specific editorial tailoring & subtle graphic identity
  const frontX = W * 0.25; // 512
  const backX = W * 0.75; // 1536

  // Subtle woven interior neck label hint visible near top back collar
  ctx.fillStyle = 'rgba(20,20,19,0.12)';
  ctx.fillRect(backX - 42, 16, 84, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 13px "DM Sans", sans-serif';
  ctx.fillText('VÉRNE', backX, 33);

  if (type === 'tshirt') {
    ctx.fillStyle = 'rgba(20,20,19,0.88)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 88px "DM Sans", sans-serif';
    ctx.fillText('FORM', frontX, 356);
    ctx.fillText('OVER', frontX, 448);
    ctx.fillText('NOISE.', frontX, 540);

    ctx.font = '500 26px "DM Sans", sans-serif';
    ctx.fillStyle = 'rgba(20,20,19,0.58)';
    ctx.fillText('VÉRNE · EDITION 04', frontX, 628);

    ctx.fillStyle = 'rgba(20,20,19,0.86)';
    ctx.font = '600 256px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('04', backX, 420);
    ctx.font = '500 26px "DM Sans", sans-serif';
    ctx.fillStyle = 'rgba(20,20,19,0.55)';
    ctx.fillText('COPENHAGEN  /  PARIS', backX, 588);

    // Shoulder-to-shoulder chainstitch taping across back neck
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(backX - 240, 88);
    ctx.lineTo(backX + 240, 88);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (type === 'hoodie') {
    ctx.fillStyle = 'rgba(18,18,18,0.84)';
    ctx.fillRect(frontX - 208, 332, 416, 104);
    ctx.fillStyle = 'rgba(248,247,242,0.95)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 56px "DM Sans", sans-serif';
    ctx.fillText('VÉRNE STUDIO', frontX, 386);

    ctx.strokeStyle = 'rgba(20,20,19,0.72)';
    ctx.lineWidth = 5;
    ctx.strokeRect(backX - 176, 320, 352, 260);
    ctx.fillStyle = 'rgba(20,20,19,0.82)';
    ctx.font = '600 116px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('04', backX, 432);
    ctx.font = '500 24px "DM Sans", sans-serif';
    ctx.fillText('PERMANENT ARCHIVE', backX, 532);

    // Twin-needle kangaroo pocket perimeter stitching guide
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(frontX - 172, 650, 344, 190);
    ctx.setLineDash([]);
  } else if (type === 'overcoat') {
    ctx.strokeStyle = 'rgba(0,0,0,0.26)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(frontX - 148, 96);
    ctx.lineTo(frontX - 156, H - 36);
    ctx.moveTo(frontX + 148, 96);
    ctx.lineTo(frontX + 156, H - 36);
    ctx.moveTo(backX, 40);
    ctx.lineTo(backX, H);
    ctx.stroke();

    // Fine pick-stitching along center front overlap
    ctx.fillStyle = 'rgba(0,0,0,0.11)';
    ctx.fillRect(frontX - 9, 280, 18, H - 280);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(frontX - 24, 280);
    ctx.lineTo(frontX - 24, H - 36);
    ctx.moveTo(frontX + 24, 280);
    ctx.lineTo(frontX + 24, H - 36);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center back vent shadow recess
    const ventGrad = ctx.createLinearGradient(backX - 36, 0, backX + 36, 0);
    ventGrad.addColorStop(0, 'rgba(0,0,0,0)');
    ventGrad.addColorStop(0.5, 'rgba(0,0,0,0.32)');
    ventGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ventGrad;
    ctx.fillRect(backX - 36, H * 0.65, 72, H * 0.35);

    ctx.fillStyle = 'rgba(20,20,19,0.58)';
    ctx.textAlign = 'left';
    ctx.font = '500 20px "DM Sans", sans-serif';
    ctx.fillText('VÉRNE / BIELLA', frontX + 94, 330);
  } else if (type === 'shirt' || type === 'overshirt') {
    // Raised placket shading & twin-needle edge stitch
    ctx.fillStyle = 'rgba(0,0,0,0.055)';
    ctx.fillRect(frontX - 28, 0, 56, H);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(frontX - 28, 0, 56, H);

    // Back shoulder yoke seam & double-needle stitch
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(backX - 460, 164);
    ctx.lineTo(backX + 460, 164);
    ctx.moveTo(backX - 36, 164);
    ctx.lineTo(backX - 36, 440);
    ctx.moveTo(backX + 36, 164);
    ctx.lineTo(backX + 36, 440);
    ctx.stroke();

    if (type === 'shirt') {
      // Embroidered atelier rose-crest pin on chest pocket
      ctx.fillStyle = 'rgba(138, 38, 42, 0.78)';
      ctx.beginPath();
      ctx.arc(frontX + 152, 356, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 38, 42, 0.6)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(frontX + 152, 370);
      ctx.lineTo(frontX + 158, 448);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(20,20,19,0.75)';
      ctx.fillRect(frontX - 196, 304, 52, 18);
    }
  } else if (type === 'dress') {
    // Fluid satin bias-cut diagonal sheen gradients for mulberry silk charmeuse
    for (let i = 0; i < 8; i++) {
      const grad = ctx.createLinearGradient(i * 320, 0, i * 320 + 300, H);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(15,15,14,0.09)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(frontX - 176, 240);
    ctx.lineTo(frontX - 236, H);
    ctx.moveTo(frontX + 176, 240);
    ctx.lineTo(frontX + 236, H);
    ctx.stroke();
  } else if (type === 'bomber') {
    ctx.fillStyle = 'rgba(20,20,19,0.14)';
    ctx.fillRect(frontX - 10, 0, 20, H);

    ctx.strokeStyle = 'rgba(244,243,239,0.85)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(frontX + 152, 324, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,243,239,0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 36px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('V', frontX + 152, 326);

    ctx.fillStyle = 'rgba(244,243,239,0.82)';
    ctx.font = '600 88px "DM Sans", sans-serif';
    ctx.fillText('VÉRNE', backX, 376);
    ctx.font = '500 28px "DM Sans", sans-serif';
    ctx.fillText('ATELIER NO. 04', backX, 464);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  detailMapCache.set(type, tex);
  return tex;
}

/**
 * Paired 1024×512 ambient occlusion map (linear) for deep garment drape valleys,
 * under-collar shadows, armhole recesses, seams, and hem grounding.
 * Requires `geometry.attributes.uv2` matching `geometry.attributes.uv`.
 */
export function getGarmentAOMap(type: GarmentType, maxAnisotropy = 8): THREE.CanvasTexture {
  const existing = garmentAoCache.get(type);
  if (existing) {
    existing.anisotropy = Math.max(existing.anisotropy, maxAnisotropy);
    return existing;
  }

  const W = 1024;
  const H = 512;
  const [canvas, ctx] = makeCanvas(W, H);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Darken top collar recess & under-shoulder edge slightly
  const topGrad = ctx.createLinearGradient(0, 0, 0, H * 0.18);
  topGrad.addColorStop(0, 'rgb(142,142,142)');
  topGrad.addColorStop(1, 'rgb(255,255,255)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, H * 0.18);

  // Subtle AO darkening along bottom hem lip
  const botGrad = ctx.createLinearGradient(0, H * 0.85, 0, H);
  botGrad.addColorStop(0, 'rgb(255,255,255)');
  botGrad.addColorStop(1, 'rgb(184,184,184)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H * 0.85, W, H * 0.15);

  // Soft vertical fold valley ambient occlusion matching buildLoftedClothShell harmonics
  const folds = type === 'dress' ? 12 : type === 'overcoat' ? 8 : 7;
  for (let i = 0; i < folds; i++) {
    const cx = (i / folds) * W;
    const fw = W / (folds * 2.1);
    const fg = ctx.createLinearGradient(cx - fw, 0, cx + fw, 0);
    fg.addColorStop(0, 'rgba(0,0,0,0)');
    fg.addColorStop(0.5, type === 'dress' ? 'rgba(0,0,0,0.32)' : 'rgba(0,0,0,0.22)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(cx - fw, H * 0.12, fw * 2, H * 0.88);
  }

  // Deep armhole & side-seam AO creases at u = 0, 0.5, 1.0
  const drawSideAO = (cx: number) => {
    const sg = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(0.5, 'rgba(0,0,0,0.38)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(cx - 72, 0, 144, H);
  };
  drawSideAO(0);
  drawSideAO(W * 0.5);
  drawSideAO(W);

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  garmentAoCache.set(type, tex);
  return tex;
}

/**
 * Generates high-resolution 512×512 seamless PBR weave maps (normal, roughness,
 * ambient occlusion, and microfiber sheen roughness) for all 7 garment fabrics
 * plus ribbed knit trim.
 */
export function getFabricTextures(fabric: FabricType, maxAnisotropy = 8): FabricTextureSet {
  const existing = fabricCache.get(fabric);
  if (existing) {
    existing.normalMap.anisotropy = Math.max(existing.normalMap.anisotropy, maxAnisotropy);
    existing.roughnessMap.anisotropy = Math.max(existing.roughnessMap.anisotropy, maxAnisotropy);
    existing.aoMap.anisotropy = Math.max(existing.aoMap.anisotropy, maxAnisotropy);
    existing.sheenRoughnessMap.anisotropy = Math.max(existing.sheenRoughnessMap.anisotropy, maxAnisotropy);
    return existing;
  }

  const size = 512;
  const height = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  const aoData = new Uint8Array(size * size * 4);
  const sheenData = new Uint8Array(size * size * 4);

  let repeat: [number, number] = [6, 6];
  let normalStrength = 2.6;
  let normalScale = 0.85;
  let sheen = 0.45;
  let sheenRoughness = 0.68;
  let metalness = 0.0;
  let iridescence = 0.0;
  let iridescenceIOR = 1.3;
  let envMapIntensity = 0.55;
  let baseRoughness = 1.0;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      let h = 0.5;
      let r = 0.85; // Physical roughness [0..1]
      let ao = 1.0;
      let sr = 0.72; // Sheen roughness [0..1]

      switch (fabric) {
        case 'jersey': {
          // Interlocking V-stitch cotton jersey knit wales & courses
          const fx = u * 64;
          const fy = v * 48;
          const cellX = fx - Math.floor(fx);
          const cellY = fy - Math.floor(fy);
          const vShape = Math.sin((cellY + Math.abs(cellX - 0.5) * 0.85) * Math.PI * 2) * 0.5 + 0.5;
          const wale = Math.sin(cellX * Math.PI * 2) * 0.5 + 0.5;
          const fiber = periodicFbm(u, v, 32, 3, 101);
          h = Math.max(0, Math.min(1, vShape * 0.46 + wale * 0.34 + fiber * 0.2));
          r = 0.80 + (1 - h) * 0.14 + (fiber - 0.5) * 0.06;
          ao = 0.76 + h * 0.24;
          sr = 0.64 + (1 - h) * 0.2;
          repeat = [5, 5];
          normalStrength = 2.8;
          normalScale = 0.78;
          sheen = 0.46;
          sheenRoughness = 0.72;
          envMapIntensity = 0.5;
          break;
        }
        case 'fleece': {
          // Heavyweight brushed loopback fleece with soft fuzzy loft
          const rib = Math.sin(u * Math.PI * 2 * 48) * 0.5 + 0.5;
          const tuft = periodicFbm(u, v, 24, 4, 202);
          const micro = periodicFbm(u, v, 64, 2, 219);
          h = Math.max(0, Math.min(1, rib * 0.18 + tuft * 0.52 + micro * 0.3));
          r = 0.88 + (1 - tuft) * 0.1;
          ao = 0.68 + h * 0.32;
          sr = 0.78 + (1 - h) * 0.16;
          repeat = [4, 4];
          normalStrength = 3.6;
          normalScale = 0.95;
          sheen = 0.72;
          sheenRoughness = 0.84;
          envMapIntensity = 0.42;
          break;
        }
        case 'wool': {
          // Tailored Biella diagonal 2/2 twill worsted wool with subtle melange nap
          const twill = Math.sin((u * 48 + v * 48) * Math.PI * 2) * 0.5 + 0.5;
          const counter = Math.sin((u * 48 - v * 24) * Math.PI * 2) * 0.5 + 0.5;
          const nap = periodicFbm(u, v, 32, 4, 303);
          const melange = periodicFbm(u, v, 64, 2, 317);
          h = Math.max(0, Math.min(1, twill * 0.48 + counter * 0.16 + nap * 0.24 + melange * 0.12));
          r = 0.82 + (1 - twill) * 0.14 + (nap - 0.5) * 0.08;
          ao = 0.7 + h * 0.3;
          sr = 0.7 + (1 - h) * 0.2;
          repeat = [6, 6];
          normalStrength = 3.2;
          normalScale = 0.92;
          sheen = 0.6;
          sheenRoughness = 0.78;
          envMapIntensity = 0.5;
          break;
        }
        case 'poplin': {
          // High-count crisp plain-weave Egyptian cotton poplin
          const warp = Math.sin(u * Math.PI * 2 * 96) * 0.5 + 0.5;
          const weft = Math.sin(v * Math.PI * 2 * 96) * 0.5 + 0.5;
          const check = (Math.floor(u * 96) + Math.floor(v * 96)) % 2 === 0 ? warp : weft;
          const micro = periodicFbm(u, v, 48, 2, 404);
          h = Math.max(0, Math.min(1, check * 0.7 + micro * 0.3));
          r = 0.68 + (1 - check) * 0.16 + (micro - 0.5) * 0.04;
          ao = 0.84 + h * 0.16;
          sr = 0.5 + (1 - h) * 0.18;
          repeat = [6, 6];
          normalStrength = 1.9;
          normalScale = 0.52;
          sheen = 0.28;
          sheenRoughness = 0.55;
          envMapIntensity = 0.62;
          break;
        }
        case 'silk': {
          // 19-momme bias-cut mulberry silk charmeuse with liquid satin anisotropy
          const satinWarp = Math.sin((u * 80 + Math.sin(v * Math.PI * 2 * 2) * 0.4) * Math.PI * 2) * 0.5 + 0.5;
          const flowRipple = Math.sin((v * 16 + u * 4) * Math.PI * 2) * 0.5 + 0.5;
          const micro = periodicFbm(u, v, 32, 2, 505);
          h = Math.max(0, Math.min(1, satinWarp * 0.32 + flowRipple * 0.48 + micro * 0.2));
          r = 0.24 + (1 - flowRipple) * 0.22 + (1 - satinWarp) * 0.08;
          ao = 0.88 + h * 0.12;
          sr = 0.26 + (1 - h) * 0.16;
          repeat = [4, 4];
          normalStrength = 1.15;
          normalScale = 0.4;
          sheen = 0.92;
          sheenRoughness = 0.3;
          metalness = 0.08;
          iridescence = 0.22;
          iridescenceIOR = 1.38;
          envMapIntensity = 1.15;
          break;
        }
        case 'boucle': {
          // Textured heavy bouclé tweed loops & high-loft nubs
          const loopA = Math.sin(u * Math.PI * 2 * 26 + Math.cos(v * Math.PI * 2 * 18) * 1.6) * 0.5 + 0.5;
          const loopB = Math.cos(v * Math.PI * 2 * 28 - Math.sin(u * Math.PI * 2 * 16) * 1.5) * 0.5 + 0.5;
          const nub = periodicFbm(u, v, 20, 4, 606);
          const peak = nub > 0.62 ? (nub - 0.62) * 1.2 : 0;
          h = Math.max(0, Math.min(1, loopA * 0.36 + loopB * 0.36 + nub * 0.28 + peak));
          r = 0.86 + (1 - loopA) * 0.12;
          ao = 0.62 + h * 0.38;
          sr = 0.78 + (1 - h) * 0.18;
          repeat = [4, 4];
          normalStrength = 4.6;
          normalScale = 1.15;
          sheen = 0.78;
          sheenRoughness = 0.86;
          envMapIntensity = 0.46;
          break;
        }
        case 'linen': {
          // Washed Belgian flax linen with irregular organic slub yarns
          const slubX = periodicFbm(u * 0.3, v, 28, 3, 707);
          const slubY = periodicFbm(u, v * 0.3, 28, 3, 731);
          const warp = Math.sin(u * Math.PI * 2 * 56) * 0.5 + 0.5;
          const weft = Math.sin(v * Math.PI * 2 * 56) * 0.5 + 0.5;
          const basket = (Math.floor(u * 28) + Math.floor(v * 28)) % 2 === 0 ? warp : weft;
          h = Math.max(0, Math.min(1, basket * 0.52 + slubX * 0.26 + slubY * 0.22));
          r = 0.78 + (1 - h) * 0.18;
          ao = 0.72 + h * 0.28;
          sr = 0.65 + (1 - h) * 0.22;
          repeat = [5, 5];
          normalStrength = 3.4;
          normalScale = 0.92;
          sheen = 0.35;
          sheenRoughness = 0.7;
          envMapIntensity = 0.48;
          break;
        }
        case 'rib': {
          // Architectural 1×1 heavyweight ribbed knit for collars, cuffs, and waistbands
          const rib = Math.sin(u * Math.PI * 2 * 40) * 0.5 + 0.5;
          const ribSharp = Math.pow(rib, 0.7);
          const course = Math.sin(v * Math.PI * 2 * 72) * 0.5 + 0.5;
          const fuzz = periodicFbm(u, v, 32, 3, 808);
          h = Math.max(0, Math.min(1, ribSharp * 0.68 + course * 0.18 + fuzz * 0.14));
          r = 0.85 + (1 - ribSharp) * 0.12;
          ao = 0.6 + ribSharp * 0.4;
          sr = 0.74 + (1 - ribSharp) * 0.18;
          repeat = [3, 2];
          normalStrength = 4.4;
          normalScale = 1.05;
          sheen = 0.58;
          sheenRoughness = 0.8;
          envMapIntensity = 0.45;
          break;
        }
      }

      height[idx] = h;
      const rc = Math.max(0, Math.min(255, Math.round(r * 255)));
      const ac = Math.max(0, Math.min(255, Math.round(ao * 255)));
      const sc = Math.max(0, Math.min(255, Math.round(sr * 255)));

      roughData[p] = rc;
      roughData[p + 1] = rc;
      roughData[p + 2] = rc;
      roughData[p + 3] = 255;

      aoData[p] = ac;
      aoData[p + 1] = ac;
      aoData[p + 2] = ac;
      aoData[p + 3] = 255;

      sheenData[p] = sc;
      sheenData[p + 1] = sc;
      sheenData[p + 2] = sc;
      sheenData[p + 3] = 255;
    }
  }

  const normalData = buildNormalDataFromHeight(height, size, normalStrength);

  const set: FabricTextureSet = {
    normalMap: makeDataTexture(normalData, size, repeat, maxAnisotropy, false),
    roughnessMap: makeDataTexture(roughData, size, repeat, maxAnisotropy, false),
    aoMap: makeDataTexture(aoData, size, repeat, maxAnisotropy, false),
    sheenRoughnessMap: makeDataTexture(sheenData, size, repeat, maxAnisotropy, false),
    repeat,
    normalScale,
    sheen,
    sheenRoughness,
    metalness,
    iridescence,
    iridescenceIOR,
    envMapIntensity,
    baseRoughness,
  };

  fabricCache.set(fabric, set);
  return set;
}

/**
 * 512×512 solid oiled American walnut PBR texture set (albedo, open-pore normal,
 * satin lacquer roughness, crevice AO).
 */
export function getWalnutTextures(maxAnisotropy = 8): WalnutTextureSet {
  if (woodTextureCache) return woodTextureCache;
  const size = 512;
  const [colCanvas, cCtx] = makeCanvas(size);
  const cImg = cCtx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  const aoData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      const warp = periodicFbm(u, v, 4, 3, 4211) * 1.4;
      const ring = Math.sin((v * 14 + warp) * Math.PI * 2) * 0.5 + 0.5;
      const fine = Math.sin((v * 46 + warp * 2.2) * Math.PI * 2) * 0.5 + 0.5;
      const pore = periodicFbm(u * 4, v, 16, 2, 4299);
      const t = Math.max(0, Math.min(1, ring * 0.58 + fine * 0.24 + pore * 0.18));

      height[idx] = Math.max(0, Math.min(1, t * 0.65 + (pore > 0.35 ? 0.35 : pore)));

      cImg.data[p] = Math.round(62 + t * 58);
      cImg.data[p + 1] = Math.round(41 + t * 40);
      cImg.data[p + 2] = Math.round(28 + t * 26);
      cImg.data[p + 3] = 255;

      const rv = Math.max(0, Math.min(255, Math.round((0.36 + (1 - t) * 0.26) * 255)));
      roughData[p] = rv;
      roughData[p + 1] = rv;
      roughData[p + 2] = rv;
      roughData[p + 3] = 255;

      const av = Math.max(0, Math.min(255, Math.round((0.8 + height[idx] * 0.2) * 255)));
      aoData[p] = av;
      aoData[p + 1] = av;
      aoData[p + 2] = av;
      aoData[p + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  const normalData = buildNormalDataFromHeight(height, size, 1.8);

  woodTextureCache = {
    map: configureCanvasTexture(colCanvas, [1, 1], true, maxAnisotropy),
    normalMap: makeDataTexture(normalData, size, [1, 1], maxAnisotropy, false),
    roughnessMap: makeDataTexture(roughData, size, [1, 1], maxAnisotropy, false),
    aoMap: makeDataTexture(aoData, size, [1, 1], maxAnisotropy, false),
  };
  return woodTextureCache;
}

/**
 * 512×512 anisotropic brushed stainless steel PBR maps (directional normal & roughness).
 */
export function getBrushedMetalTextures(maxAnisotropy = 8): MetalTextureSet {
  if (brushedMetalCache) return brushedMetalCache;
  const size = 512;
  const height = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  const rand = mulberry32(9001);

  const rowStreak = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    rowStreak[y] = (rand() - 0.5) * 0.55;
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const base = rowStreak[y];
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;
      const micro = periodicFbm(u * 0.25, v * 4, 32, 2, 9043);
      const h = Math.max(0, Math.min(1, 0.5 + base * 0.48 + (micro - 0.5) * 0.35));
      height[idx] = h;
      const rv = Math.max(0, Math.min(255, Math.round((0.14 + h * 0.22) * 255)));
      roughData[p] = rv;
      roughData[p + 1] = rv;
      roughData[p + 2] = rv;
      roughData[p + 3] = 255;
    }
  }

  const normalData = buildNormalDataFromHeight(height, size, 1.35);
  brushedMetalCache = {
    normalMap: makeDataTexture(normalData, size, [4, 2], maxAnisotropy, false),
    roughnessMap: makeDataTexture(roughData, size, [4, 2], maxAnisotropy, false),
  };
  return brushedMetalCache;
}

/**
 * 512×512 honed limestone / Venetian micro-cement gallery floor PBR set
 * (albedo, mineral relief normal, matte-to-satin roughness variation, subtle AO).
 */
export function getStudioFloorTextures(maxAnisotropy = 8): FloorTextureSet {
  if (floorTextureCache) return floorTextureCache;
  const size = 512;
  const [colCanvas, cCtx] = makeCanvas(size);
  const cImg = cCtx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  const aoData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      const broad = periodicFbm(u, v, 4, 4, 7717);
      const aggregate = periodicFbm(u, v, 32, 3, 7789);
      const vein = Math.pow(Math.abs(Math.sin((u * 2 + v + broad * 0.8) * Math.PI * 2)), 6);

      const tone = (broad - 0.5) * 14 + (aggregate - 0.5) * 6 - vein * 5;
      cImg.data[p] = Math.max(222, Math.min(248, Math.round(238 + tone)));
      cImg.data[p + 1] = Math.max(220, Math.min(246, Math.round(236 + tone)));
      cImg.data[p + 2] = Math.max(216, Math.min(242, Math.round(231 + tone)));
      cImg.data[p + 3] = 255;

      height[idx] = Math.max(0, Math.min(1, broad * 0.55 + aggregate * 0.45 - vein * 0.15));

      const rv = Math.max(0, Math.min(255, Math.round((0.72 + broad * 0.18 + (1 - aggregate) * 0.08) * 255)));
      roughData[p] = rv;
      roughData[p + 1] = rv;
      roughData[p + 2] = rv;
      roughData[p + 3] = 255;

      const av = Math.max(0, Math.min(255, Math.round((0.92 + height[idx] * 0.08) * 255)));
      aoData[p] = av;
      aoData[p + 1] = av;
      aoData[p + 2] = av;
      aoData[p + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  const normalData = buildNormalDataFromHeight(height, size, 0.9);

  floorTextureCache = {
    map: configureCanvasTexture(colCanvas, [5, 5], true, maxAnisotropy),
    normalMap: makeDataTexture(normalData, size, [5, 5], maxAnisotropy, false),
    roughnessMap: makeDataTexture(roughData, size, [5, 5], maxAnisotropy, false),
    aoMap: makeDataTexture(aoData, size, [5, 5], maxAnisotropy, false),
  };
  return floorTextureCache;
}

/**
 * 512×512 soft lime-plaster gallery wall PBR normal + roughness maps.
 */
export function getStudioWallTextures(maxAnisotropy = 8): WallTextureSet {
  if (wallTextureCache) return wallTextureCache;
  const size = 512;
  const height = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;
      const trowel = periodicFbm(u, v, 6, 4, 3311);
      const grain = periodicFbm(u, v, 48, 2, 3399);
      const h = trowel * 0.72 + grain * 0.28;
      height[idx] = h;
      const rv = Math.max(0, Math.min(255, Math.round((0.88 + h * 0.1) * 255)));
      roughData[p] = rv;
      roughData[p + 1] = rv;
      roughData[p + 2] = rv;
      roughData[p + 3] = 255;
    }
  }

  const normalData = buildNormalDataFromHeight(height, size, 0.65);
  wallTextureCache = {
    normalMap: makeDataTexture(normalData, size, [4, 2], maxAnisotropy, false),
    roughnessMap: makeDataTexture(roughData, size, [4, 2], maxAnisotropy, false),
  };
  return wallTextureCache;
}
