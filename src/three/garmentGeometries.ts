import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GarmentType } from '../data/products';

/**
 * Generates realistic, high-poly sculpted hanging 3D garment shells with:
 * - Natural shoulder tenting resting on the contoured walnut hanger
 * - Relaxed gravity-draped sleeves that curve softly downward & inward
 * - Multi-harmonic cathedral pleats deepening organically toward the hem
 * - Subtle armhole pinch folds & inward rolled cloth-thickness returns
 * - Tailored sub-components: interior neck label plate, cowl hood + eyelets +
 *   drawstrings, notched lapels, folded collar wings, buttoned barrel cuffs,
 *   beveled patch/welt pockets, horn/mother-of-pearl buttons, and zipper track
 *
 * UV mapping aligned to `getGarmentDetailMap` / `getGarmentAOMap` (flipY = false):
 *   u = 0.00 / 1.00 : Right side seam
 *   u = 0.25        : Center FRONT chest
 *   u = 0.50        : Left side seam
 *   u = 0.75        : Center BACK
 *   v = 0.00        : Neckline / shoulder
 *   v = 1.00        : Hem
 */
interface LoftSection {
  y: number;
  halfW: number;
  halfD: number;
  foldAmp?: number;
  foldFreq?: number;
  zOffset?: number;
}

export interface GarmentGeometryBundle {
  torso: THREE.BufferGeometry;
  leftSleeve?: THREE.BufferGeometry;
  rightSleeve?: THREE.BufferGeometry;
  collar?: THREE.BufferGeometry;
  hood?: THREE.BufferGeometry;
  trim?: THREE.BufferGeometry;
  detailFabric?: THREE.BufferGeometry;
  strapLeft?: THREE.BufferGeometry;
  strapRight?: THREE.BufferGeometry;
  buttons?: THREE.BufferGeometry;
  hardware?: THREE.BufferGeometry;
  drawstrings?: THREE.BufferGeometry;
  neckLabel?: THREE.BufferGeometry;
  totalHeight: number;
}

const bundleCache = new Map<GarmentType, GarmentGeometryBundle>();

function finalizeHighPolyGeo(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.computeVertexNormals();
  const uv = geo.getAttribute('uv');
  if (uv) {
    geo.setAttribute('uv2', uv.clone());
  }
  if (
    geo.index &&
    geo.getAttribute('position') &&
    geo.getAttribute('normal') &&
    geo.getAttribute('uv')
  ) {
    try {
      geo.computeTangents();
    } catch {
      // Safe fallback if a degenerate ring occurs
    }
  }
  return geo;
}

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const clone = g.index ? g.toNonIndexed() : g.clone();
    clone.deleteAttribute('tangent');
    if (!clone.getAttribute('normal')) clone.computeVertexNormals();
    const uv = clone.getAttribute('uv');
    if (uv && !clone.getAttribute('uv2')) {
      clone.setAttribute('uv2', uv.clone());
    }
    return clone;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    throw new Error('Failed to merge garment sub-geometries');
  }
  return finalizeHighPolyGeo(merged);
}

/**
 * High-poly lofted cloth shell with uniform cubic-spline resampling,
 * natural hanger shoulder ridge, subtle armhole pinch folds, deep organic
 * cathedral gravity pleats, and rolled fabric-thickness returns at neck & hem.
 */
function buildLoftedClothShell(
  sections: LoftSection[],
  radialSegs = 128,
  heightSegs = 52,
  options?: {
    wallThickness?: number;
    neckDip?: number;
    backNeckDip?: number;
    curvedHem?: boolean;
    asymmetrySeed?: number;
    shoulderSlope?: number;
    armholePinch?: number;
    waistGather?: number;
  }
): THREE.BufferGeometry {
  const wallT = options?.wallThickness ?? 0.0052;
  const neckDip = options?.neckDip ?? 0.036;
  const backNeckDip = options?.backNeckDip ?? 0.012;
  const curvedHem = options?.curvedHem ?? false;
  const seed = options?.asymmetrySeed ?? 0.4;
  const shoulderSlope = options?.shoulderSlope ?? 0.032;
  const armholePinch = options?.armholePinch ?? 0.009;
  const waistGather = options?.waistGather ?? 0;

  const yCurve = new THREE.CatmullRomCurve3(
    sections.map((s, i) => new THREE.Vector3(i / (sections.length - 1), s.y, 0))
  );
  const wCurve = new THREE.CatmullRomCurve3(
    sections.map((s, i) => new THREE.Vector3(i / (sections.length - 1), s.halfW, 0))
  );
  const dCurve = new THREE.CatmullRomCurve3(
    sections.map((s, i) => new THREE.Vector3(i / (sections.length - 1), s.halfD, 0))
  );
  const fCurve = new THREE.CatmullRomCurve3(
    sections.map((s, i) => new THREE.Vector3(i / (sections.length - 1), s.foldAmp ?? 0.008, 0))
  );
  const zCurve = new THREE.CatmullRomCurve3(
    sections.map((s, i) => new THREE.Vector3(i / (sections.length - 1), s.zOffset ?? 0, 0))
  );
  const avgFreq = sections[sections.length - 1].foldFreq ?? 7;

  interface RingSpec {
    v: number;
    y: number;
    halfW: number;
    halfD: number;
    foldAmp: number;
    zOff: number;
  }

  const ringSpecs: RingSpec[] = [];

  // Inward turned neckline lip (gives crisp visible cloth thickness when viewed from above)
  const topS = sections[0];
  ringSpecs.push({
    v: 0.025,
    y: topS.y - 0.026,
    halfW: Math.max(0.05, topS.halfW - wallT * 2.2),
    halfD: Math.max(0.02, topS.halfD - wallT * 1.9),
    foldAmp: (topS.foldAmp ?? 0.002) * 0.35,
    zOff: topS.zOffset ?? 0,
  });
  ringSpecs.push({
    v: 0.004,
    y: topS.y - 0.002,
    halfW: Math.max(0.05, topS.halfW - wallT * 0.5),
    halfD: Math.max(0.02, topS.halfD - wallT * 0.45),
    foldAmp: (topS.foldAmp ?? 0.002) * 0.75,
    zOff: topS.zOffset ?? 0,
  });

  // Main exterior garment body rows
  for (let r = 0; r <= heightSegs; r++) {
    const v = r / heightSegs;
    ringSpecs.push({
      v,
      y: yCurve.getPoint(v).y,
      halfW: wCurve.getPoint(v).y,
      halfD: dCurve.getPoint(v).y,
      foldAmp: fCurve.getPoint(v).y,
      zOff: zCurve.getPoint(v).y,
    });
  }

  // Inward rolled bottom hem thickness return (realistic finished edge from every angle)
  const botS = sections[sections.length - 1];
  ringSpecs.push({
    v: 0.996,
    y: botS.y - 0.003,
    halfW: Math.max(0.05, botS.halfW - wallT * 0.55),
    halfD: Math.max(0.02, botS.halfD - wallT * 0.5),
    foldAmp: botS.foldAmp ?? 0.01,
    zOff: botS.zOffset ?? 0,
  });
  ringSpecs.push({
    v: 0.972,
    y: botS.y + 0.028,
    halfW: Math.max(0.05, botS.halfW - wallT * 2.2),
    halfD: Math.max(0.02, botS.halfD - wallT * 2.0),
    foldAmp: (botS.foldAmp ?? 0.01) * 0.85,
    zOff: botS.zOffset ?? 0,
  });

  const rows = ringSpecs.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const spec = ringSpecs[r];
    const v = spec.v;
    const isTopZone = v < 0.24;
    const isBottomZone = v > 0.72;

    for (let c = 0; c < cols; c++) {
      const u = c / radialSegs;
      const angle = u * Math.PI * 2;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);

      // Soft rounded tailored silhouette cross-section (flat across chest/back, rounded sides)
      const squircleX = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72);
      const squircleZ = Math.sign(sa) * Math.pow(Math.abs(sa), 0.82);

      // Multi-harmonic organic gravity pleats deepening toward hem
      const vWeight = 0.16 + 0.84 * Math.pow(v, 0.82);
      const primaryPleat = Math.sin(angle * avgFreq + v * 1.9 + seed) * spec.foldAmp * vWeight;
      const secondaryPleat =
        Math.cos(angle * (avgFreq + 3) - v * 1.45 + seed * 1.7) * (spec.foldAmp * 0.48) * vWeight;
      const broadSwell =
        Math.sin(angle * 2 + seed * 0.8) * (spec.foldAmp * 0.55) * Math.sin(v * Math.PI * 0.9);
      const microRipple =
        Math.sin(angle * (avgFreq * 2 + 1) + v * 3.2 - seed) * (spec.foldAmp * 0.22) * v;

      // Realistic tension creases radiating inward beneath both hanger shoulder tips
      const armholeZone = Math.exp(-Math.pow(v - 0.18, 2) / 0.015);
      const armholeSide = Math.pow(Math.abs(ca), 2.8);
      const pinch = -armholeZone * armholeSide * armholePinch;

      // Subtle diagonal drape fold from left/right shoulder toward center chest
      const chestDiagonal =
        Math.exp(-Math.pow(v - 0.26, 2) / 0.045) *
        Math.sin(Math.abs(ca) * 5.2 - v * 7.5 + seed) *
        0.0042 *
        Math.max(0, sa);

      // Slight waist inward relaxation for coats & dresses
      const waistFactor = Math.exp(-Math.pow(v - 0.42, 2) / 0.03) * waistGather;

      const wave = primaryPleat + secondaryPleat + broadSwell + microRipple + chestDiagonal;

      // Slight natural chest fullness in upper front & graceful back hang
      const chestFullness = Math.exp(-Math.pow(v - 0.25, 2) / 0.042) * Math.max(0, sa) * 0.014;
      const backEase = Math.exp(-Math.pow(v - 0.32, 2) / 0.06) * Math.max(0, -sa) * 0.009;

      // Hem flares gently slightly along peak folds for weighty natural drape
      const hemFlare = Math.pow(v, 2.2) * (primaryPleat * 0.45);

      const x = squircleX * (spec.halfW - waistFactor + pinch + wave * 0.54 + hemFlare * 0.4);
      const z = squircleZ * (spec.halfD - waistFactor * 0.45 + wave + hemFlare) + spec.zOff + chestFullness - backEase;

      let y = spec.y;

      // Natural sloped shoulder contour hugging the walnut hanger arc
      if (isTopZone) {
        const sFade = Math.pow(1 - v / 0.24, 1.55);
        // Shoulders drop naturally outward from the neck
        y -= Math.pow(Math.abs(ca), 1.4) * shoulderSlope * sFade;
        // Graceful neckline scoop front & back
        if (sa > 0.2) {
          y -= Math.pow((sa - 0.2) / 0.8, 1.75) * neckDip * Math.pow(1 - v / 0.24, 2.1);
        } else if (sa < -0.22) {
          y -= Math.pow((-sa - 0.22) / 0.78, 1.75) * backNeckDip * Math.pow(1 - v / 0.24, 2.1);
        }
      }

      // Soft wave along hem edge so bottom line feels organic, not laser-cut
      if (isBottomZone) {
        const hFade = Math.pow((v - 0.72) / 0.28, 1.8);
        y += Math.sin(angle * avgFreq + v * 1.9 + seed) * (spec.foldAmp * 0.48) * hFade;
        if (curvedHem) {
          y += Math.pow(Math.abs(ca), 2.2) * 0.044 * hFade;
        }
      }

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return finalizeHighPolyGeo(geo);
}

interface SleeveResult {
  geometry: THREE.BufferGeometry;
  wristX: number;
  wristY: number;
  wristZ: number;
}

/**
 * Natural gravity-hung sleeve with relaxed dropped shoulder transition,
 * catenary inward curve toward the torso at the wrist (just like real clothes
 * hanging vertically on a rack), subtle elbow tension wrinkles, optional
 * blouson puff volume for bombers, and inward hollow cuff return.
 */
function buildSleeve(
  side: -1 | 1,
  shoulderY: number,
  shoulderX: number,
  length: number,
  topRadius: number,
  cuffRadius: number,
  flareOut: number,
  zCurve = 0.014,
  options?: {
    tubularSegs?: number;
    radialSegs?: number;
    creaseAmp?: number;
    wallT?: number;
    inwardTuck?: number;
    puffAmp?: number;
  }
): SleeveResult {
  const tubularSegs = options?.tubularSegs ?? 36;
  const radialSegs = options?.radialSegs ?? 36;
  const creaseAmp = options?.creaseAmp ?? 0.0048;
  const wallT = options?.wallT ?? 0.0046;
  const inwardTuck = options?.inwardTuck ?? 0.035;
  const puffAmp = options?.puffAmp ?? 0;

  // Natural gravity curve: sweeps out over the shoulder cap, bows softly,
  // then falls nearly plumb & slightly tucked in toward the garment hem.
  const midX = shoulderX + length * Math.sin(flareOut) * 0.42;
  const elbowX = shoulderX + length * Math.sin(flareOut) * 0.56 - inwardTuck * 0.3;
  const wristX = shoulderX + length * Math.sin(flareOut) * 0.48 - inwardTuck;
  const wristY = shoulderY - length * 0.93;
  const wristZ = zCurve * 1.15;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * (shoulderX - 0.036), shoulderY + 0.022, -0.004),
    new THREE.Vector3(side * midX, shoulderY - length * 0.24, zCurve * 0.3),
    new THREE.Vector3(side * elbowX, shoulderY - length * 0.6, zCurve * 0.95),
    new THREE.Vector3(side * wristX, wristY, wristZ),
  ]);

  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const ringList: { t: number; rScale: number; inwardOffset: number; insetAlong: number }[] = [];
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    ringList.push({ t, rScale: 1, inwardOffset: 0, insetAlong: 0 });
  }
  // Turned-in hollow cuff thickness return
  ringList.push({ t: 1, rScale: 0.99, inwardOffset: -wallT * 0.5, insetAlong: -0.004 });
  ringList.push({ t: 1, rScale: 0.93, inwardOffset: -wallT * 1.7, insetAlong: -0.028 });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const center = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const T = new THREE.Vector3();

  for (let r = 0; r < ringList.length; r++) {
    const { t, rScale, inwardOffset, insetAlong } = ringList[r];
    curve.getPoint(t, center);
    const fIdx = Math.min(tubularSegs, Math.round(t * tubularSegs));
    N.copy(frames.normals[fIdx]);
    B.copy(frames.binormals[fIdx]);
    T.copy(frames.tangents[fIdx]);

    // Natural rounded shoulder cap blending softly inside torso armhole
    const shoulderCap = Math.exp(-Math.pow(t, 2) / 0.036) * 0.011;
    // Classic subtle blouson puff volume above cuffed bomber/hoodie wrists
    const blousonPuff = puffAmp * Math.sin(Math.pow(t, 0.72) * Math.PI);
    const baseRadius =
      THREE.MathUtils.lerp(topRadius, cuffRadius, Math.pow(t, 0.88)) + shoulderCap + blousonPuff;

    // Gentle catenary elbow drape ripples & subtle stacking above wrist cuff
    const elbowRipple =
      Math.sin(t * Math.PI * 7.5) * creaseAmp * Math.sin(t * Math.PI) +
      Math.cos(t * Math.PI * 13) * (creaseAmp * 0.35) * t;

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const ang = u * Math.PI * 2;
      const fold = Math.sin(ang * 4 + t * 2.8) * creaseAmp * 0.78 * t;
      const radius = Math.max(0.012, (baseRadius + fold + elbowRipple) * rScale + inwardOffset);

      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Flatten front-to-back softly so sleeve hangs like draped woven fabric, not a pipe
      const vx = (N.x * ca + B.x * sa) * radius;
      const vy = (N.y * ca + B.y * sa) * radius;
      const vz = (N.z * ca + B.z * sa) * radius * 0.78;

      positions.push(
        center.x + vx + T.x * insetAlong,
        center.y + vy + T.y * insetAlong,
        center.z + vz + T.z * insetAlong
      );
      uvs.push(u, t);
    }
  }

  const cols = radialSegs + 1;
  for (let r = 0; r < ringList.length - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return {
    geometry: finalizeHighPolyGeo(geo),
    wristX,
    wristY,
    wristZ,
  };
}

/**
 * Woven interior brand label sitting softly against the inside back collar.
 */
function buildNeckLabel(yPos = -0.175, zPos = -0.056): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(0.058, 0.022, 0.0022);
  geo.translate(0, yPos, zPos);
  return finalizeHighPolyGeo(geo);
}

/**
 * High-poly lathe-turned button (horn / mother-of-pearl / corozo) with beveled rim
 * and softly dished center face.
 */
function buildButtonGeo(radius = 0.0085, thickness = 0.0032): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0005, -thickness * 0.5),
    new THREE.Vector2(radius * 0.92, -thickness * 0.5),
    new THREE.Vector2(radius, -thickness * 0.15),
    new THREE.Vector2(radius, thickness * 0.35),
    new THREE.Vector2(radius * 0.82, thickness * 0.52),
    new THREE.Vector2(radius * 0.62, thickness * 0.32),
    new THREE.Vector2(0.0005, thickness * 0.28),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.rotateX(Math.PI / 2);
  return finalizeHighPolyGeo(geo);
}

/**
 * Sculpted rounded double-layer cowl hood draping naturally behind the neck.
 */
function buildStructuredHood(): THREE.BufferGeometry {
  const rows = 28;
  const cols = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const baseY = THREE.MathUtils.lerp(-0.15, -0.34, Math.pow(v, 1.1));
    const baseZ = THREE.MathUtils.lerp(-0.022, -0.155, Math.pow(v, 0.86));
    const rx = THREE.MathUtils.lerp(0.122, 0.048, Math.pow(v, 1.55)) + Math.sin(v * Math.PI) * 0.032;
    const ry = THREE.MathUtils.lerp(0.035, 0.015, v) + Math.sin(v * Math.PI) * 0.058;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const ang = -Math.PI * 0.16 + u * Math.PI * 1.32;
      const crease =
        Math.sin(u * Math.PI * 5 + v * 2.1) * 0.0058 * Math.sin(v * Math.PI) +
        Math.cos(u * Math.PI * 3 - v * 1.5) * 0.003 * Math.sin(v * Math.PI);
      const x = Math.cos(ang) * (rx + crease);
      const z = baseZ - Math.sin(ang) * (0.048 + Math.sin(v * Math.PI) * 0.075);
      const y = baseY + Math.sin(u * Math.PI) * ry + crease * 0.4;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return finalizeHighPolyGeo(geo);
}

/**
 * Rounded beveled pocket panel sculpted slightly curved to hug the garment chest/torso.
 */
function buildCurvedPatchPocket(
  width: number,
  height: number,
  depth: number,
  zBase: number,
  yCenter: number,
  xCenter = 0,
  curveFactor = 0.22
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const rad = Math.min(0.012, width * 0.12);
  shape.moveTo(-hw + rad, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + rad);
  shape.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0032,
    bevelSize: 0.0032,
    bevelSegments: 4,
    curveSegments: 8,
  });

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) + xCenter;
    const py = pos.getY(i) + yCenter;
    const bendZ = -Math.pow(px, 2) * curveFactor;
    pos.setXYZ(i, px, py, pos.getZ(i) + zBase + bendZ);
  }
  return finalizeHighPolyGeo(geo);
}

/**
 * Structured two-piece spread shirt / overshirt collar with gently curled wing tips.
 */
function buildFoldedCollar(radius = 0.088, height = 0.048, wingSpread = 0.022): THREE.BufferGeometry {
  const stand = new THREE.CylinderGeometry(radius * 0.88, radius * 1.04, height, 64, 6, true);
  stand.translate(0, 0.004, 0);

  const wings: THREE.BufferGeometry[] = [stand];
  for (const dir of [-1, 1] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.02, 0.022, radius * 0.96),
      new THREE.Vector3(dir * 0.068, 0.015, radius * 0.86),
      new THREE.Vector3(dir * 0.1, 0.01, 0.018),
      new THREE.Vector3(dir * 0.072, 0.018, -radius * 0.72),
      new THREE.Vector3(0, 0.024, -radius * 0.96),
    ]);
    const flap = new THREE.TubeGeometry(curve, 32, wingSpread * 0.44, 12, false);
    const fp = flap.getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Vector3();
    for (let i = 0; i < fp.count; i++) {
      const ring = Math.floor(i / 13);
      const t = Math.min(1, ring / 32);
      curve.getPoint(t, c);
      const dy = (fp.getY(i) - c.y) * 1.85;
      const dz = (fp.getZ(i) - c.z) * 0.52;
      fp.setY(i, c.y + dy - (1 - t) * 0.011);
      fp.setZ(i, c.z + dz + (1 - t) * 0.005);
    }
    wings.push(flap);
  }
  return safeMerge(wings);
}

/**
 * Wide notched overcoat lapel wings layered softly over the front chest.
 */
function buildOvercoatLapels(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const dir of [-1, 1] as const) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(dir * 0.048, -0.028);
    shape.lineTo(dir * 0.092, -0.074);
    shape.lineTo(dir * 0.07, -0.106);
    shape.lineTo(dir * 0.1, -0.135);
    shape.lineTo(dir * 0.048, -0.295);
    shape.lineTo(0, -0.355);
    shape.lineTo(-dir * 0.006, -0.02);
    shape.closePath();

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.0088,
      bevelEnabled: true,
      bevelThickness: 0.0038,
      bevelSize: 0.003,
      bevelSegments: 4,
    });
    g.rotateY(dir * 0.15);
    g.translate(dir * 0.011, -0.148, 0.08);
    parts.push(g);
  }
  const stand = new THREE.TorusGeometry(0.093, 0.018, 18, 56, Math.PI * 1.18);
  stand.rotateX(Math.PI * 0.46);
  stand.rotateZ(-Math.PI * 0.09);
  stand.translate(0, -0.145, -0.008);
  parts.push(stand);
  return safeMerge(parts);
}

function buildRibbedBand(
  radiusX: number,
  radiusZ: number,
  height: number,
  yPos: number,
  ribCount = 56
): THREE.BufferGeometry {
  const segs = ribCount * 2;
  const geo = new THREE.CylinderGeometry(radiusX, radiusX * 1.015, height, segs, 6, true);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ang = Math.atan2(pz, px);
    const rib = Math.sin(ang * ribCount) * 0.0028;
    const ny = py / (height * 0.5);
    const bulge = 1 + (1 - ny * ny) * 0.028;
    pos.setX(i, px * bulge + Math.cos(ang) * rib);
    pos.setZ(i, pz * (radiusZ / radiusX) * bulge + Math.sin(ang) * rib * (radiusZ / radiusX));
    pos.setY(i, py + yPos);
  }
  return finalizeHighPolyGeo(geo);
}

export function getGarmentGeometryBundle(type: GarmentType): GarmentGeometryBundle {
  const existing = bundleCache.get(type);
  if (existing) return existing;

  let bundle: GarmentGeometryBundle;

  switch (type) {
    case 'tshirt': {
      const collarGeo = new THREE.TorusGeometry(0.084, 0.0145, 24, 72);
      collarGeo.rotateX(Math.PI * 0.48);
      collarGeo.scale(1.06, 1, 0.88);
      collarGeo.translate(0, -0.152, 0.006);

      const sL = buildSleeve(-1, -0.215, 0.212, 0.255, 0.084, 0.072, 0.56, 0.012, {
        creaseAmp: 0.0044,
        inwardTuck: 0.022,
      });
      const sR = buildSleeve(1, -0.215, 0.212, 0.255, 0.084, 0.072, 0.56, 0.012, {
        creaseAmp: 0.0044,
        inwardTuck: 0.022,
      });

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.145, halfW: 0.215, halfD: 0.056, foldAmp: 0.002, foldFreq: 5 },
            { y: -0.25, halfW: 0.246, halfD: 0.07, foldAmp: 0.0055, foldFreq: 6 },
            { y: -0.46, halfW: 0.242, halfD: 0.075, foldAmp: 0.0105, foldFreq: 6 },
            { y: -0.68, halfW: 0.252, halfD: 0.08, foldAmp: 0.0145, foldFreq: 7 },
            { y: -0.82, halfW: 0.256, halfD: 0.082, foldAmp: 0.0165, foldFreq: 7 },
          ],
          128,
          52,
          { wallThickness: 0.0048, neckDip: 0.044, backNeckDip: 0.014, shoulderSlope: 0.036, armholePinch: 0.01, asymmetrySeed: 0.3 }
        ),
        leftSleeve: sL.geometry,
        rightSleeve: sR.geometry,
        collar: finalizeHighPolyGeo(collarGeo),
        neckLabel: buildNeckLabel(-0.172, -0.052),
        totalHeight: 0.72,
      };
      break;
    }

    case 'hoodie': {
      const sL = buildSleeve(-1, -0.22, 0.222, 0.56, 0.096, 0.054, 0.3, 0.018, {
        creaseAmp: 0.0055,
        inwardTuck: 0.048,
        puffAmp: 0.012,
      });
      const sR = buildSleeve(1, -0.22, 0.222, 0.56, 0.096, 0.054, 0.3, 0.018, {
        creaseAmp: 0.0055,
        inwardTuck: 0.048,
        puffAmp: 0.012,
      });

      const cuffL = new THREE.TorusGeometry(0.053, 0.0145, 18, 42);
      cuffL.rotateX(Math.PI * 0.48);
      cuffL.rotateZ(-0.16);
      cuffL.translate(-sL.wristX, sL.wristY + 0.006, sL.wristZ);

      const cuffR = new THREE.TorusGeometry(0.053, 0.0145, 18, 42);
      cuffR.rotateX(Math.PI * 0.48);
      cuffR.rotateZ(0.16);
      cuffR.translate(sR.wristX, sR.wristY + 0.006, sR.wristZ);

      // Braided cotton drawstrings emerging from metallic hood eyelets
      const dsL = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.042, -0.184, 0.079),
          new THREE.Vector3(-0.048, -0.28, 0.096),
          new THREE.Vector3(-0.044, -0.4, 0.097),
        ]),
        24,
        0.0046,
        12,
        false
      );
      const dsR = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.042, -0.184, 0.079),
          new THREE.Vector3(0.046, -0.29, 0.097),
          new THREE.Vector3(0.05, -0.42, 0.095),
        ]),
        24,
        0.0046,
        12,
        false
      );

      // Metallic eyelets + aglet tips
      const eyeL = new THREE.TorusGeometry(0.0082, 0.0022, 12, 24);
      eyeL.translate(-0.042, -0.184, 0.078);
      const eyeR = new THREE.TorusGeometry(0.0082, 0.0022, 12, 24);
      eyeR.translate(0.042, -0.184, 0.078);
      const agletL = new THREE.CylinderGeometry(0.0052, 0.0052, 0.018, 16);
      agletL.translate(-0.044, -0.408, 0.097);
      const agletR = new THREE.CylinderGeometry(0.0052, 0.0052, 0.018, 16);
      agletR.translate(0.05, -0.428, 0.095);

      // Sculpted 3D kangaroo front pocket
      const pocket = buildCurvedPatchPocket(0.28, 0.148, 0.012, 0.092, -0.66, 0, 0.35);

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.15, halfW: 0.228, halfD: 0.072, foldAmp: 0.003, foldFreq: 5 },
            { y: -0.28, halfW: 0.272, halfD: 0.09, foldAmp: 0.0065, foldFreq: 6 },
            { y: -0.5, halfW: 0.264, halfD: 0.096, foldAmp: 0.0115, foldFreq: 6 },
            { y: -0.74, halfW: 0.256, halfD: 0.088, foldAmp: 0.013, foldFreq: 7 },
            { y: -0.835, halfW: 0.232, halfD: 0.075, foldAmp: 0.0065, foldFreq: 7 },
          ],
          128,
          52,
          { wallThickness: 0.0056, neckDip: 0.032, shoulderSlope: 0.034, armholePinch: 0.011, asymmetrySeed: 1.1 }
        ),
        leftSleeve: sL.geometry,
        rightSleeve: sR.geometry,
        hood: buildStructuredHood(),
        trim: safeMerge([buildRibbedBand(0.23, 0.078, 0.062, -0.84, 60), cuffL, cuffR]),
        detailFabric: pocket,
        drawstrings: safeMerge([dsL, dsR]),
        hardware: safeMerge([eyeL, eyeR, agletL, agletR]),
        neckLabel: buildNeckLabel(-0.185, -0.066),
        totalHeight: 0.78,
      };
      break;
    }

    case 'overcoat': {
      const buttonParts: THREE.BufferGeometry[] = [];
      for (const bx of [-0.048, 0.048]) {
        for (const by of [-0.46, -0.6, -0.74]) {
          const btn = buildButtonGeo(0.0125, 0.0044);
          btn.translate(bx, by, 0.106);
          buttonParts.push(btn);
        }
      }

      const pocketL = buildCurvedPatchPocket(0.118, 0.038, 0.0085, 0.104, -0.8, -0.145, 0.25);
      const pocketR = buildCurvedPatchPocket(0.118, 0.038, 0.0085, 0.104, -0.8, 0.145, 0.25);
      const backBelt = buildCurvedPatchPocket(0.29, 0.04, 0.0075, -0.104, -0.64, 0, -0.22);

      const sL = buildSleeve(-1, -0.215, 0.232, 0.62, 0.086, 0.06, 0.24, 0.016, {
        creaseAmp: 0.0048,
        inwardTuck: 0.038,
      });
      const sR = buildSleeve(1, -0.215, 0.232, 0.62, 0.086, 0.06, 0.24, 0.016, {
        creaseAmp: 0.0048,
        inwardTuck: 0.038,
      });

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.145, halfW: 0.232, halfD: 0.074, foldAmp: 0.002, foldFreq: 5 },
            { y: -0.32, halfW: 0.272, halfD: 0.089, foldAmp: 0.006, foldFreq: 6 },
            { y: -0.62, halfW: 0.268, halfD: 0.095, foldAmp: 0.012, foldFreq: 7 },
            { y: -0.96, halfW: 0.294, halfD: 0.105, foldAmp: 0.0165, foldFreq: 7 },
            { y: -1.24, halfW: 0.32, halfD: 0.116, foldAmp: 0.02, foldFreq: 8 },
          ],
          128,
          58,
          { wallThickness: 0.006, neckDip: 0.046, shoulderSlope: 0.028, waistGather: 0.012, armholePinch: 0.008, asymmetrySeed: 0.7 }
        ),
        leftSleeve: sL.geometry,
        rightSleeve: sR.geometry,
        collar: buildOvercoatLapels(),
        detailFabric: safeMerge([pocketL, pocketR, backBelt]),
        buttons: safeMerge(buttonParts),
        neckLabel: buildNeckLabel(-0.185, -0.068),
        totalHeight: 1.15,
      };
      break;
    }

    case 'shirt': {
      const placket = buildCurvedPatchPocket(0.032, 0.72, 0.005, 0.077, -0.52, 0, 0.12);
      const pocket = buildCurvedPatchPocket(0.092, 0.102, 0.0045, 0.077, -0.37, 0.108, 0.22);

      const btns: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 7; i++) {
        const b = buildButtonGeo(0.0068, 0.0028);
        const by = -0.22 - i * 0.095;
        const bz = 0.084 + Math.sin((i / 6) * Math.PI) * 0.005;
        b.translate(0, by, bz);
        btns.push(b);
      }

      const sL = buildSleeve(-1, -0.21, 0.215, 0.56, 0.074, 0.046, 0.28, 0.014, {
        creaseAmp: 0.0042,
        inwardTuck: 0.038,
      });
      const sR = buildSleeve(1, -0.21, 0.215, 0.56, 0.074, 0.046, 0.28, 0.014, {
        creaseAmp: 0.0042,
        inwardTuck: 0.038,
      });

      // Tailored buttoned barrel cuffs at sleeve wrists
      const cuffL = new THREE.CylinderGeometry(0.047, 0.046, 0.044, 36, 2, true);
      cuffL.rotateZ(-0.14);
      cuffL.translate(-sL.wristX, sL.wristY + 0.018, sL.wristZ);
      const cuffR = new THREE.CylinderGeometry(0.047, 0.046, 0.044, 36, 2, true);
      cuffR.rotateZ(0.14);
      cuffR.translate(sR.wristX, sR.wristY + 0.018, sR.wristZ);

      const cBtnL = buildButtonGeo(0.0055, 0.0024);
      cBtnL.translate(-sL.wristX - 0.005, sL.wristY + 0.018, sL.wristZ + 0.038);
      const cBtnR = buildButtonGeo(0.0055, 0.0024);
      cBtnR.translate(sR.wristX + 0.005, sR.wristY + 0.018, sR.wristZ + 0.038);
      btns.push(cBtnL, cBtnR);

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.15, halfW: 0.215, halfD: 0.056, foldAmp: 0.002, foldFreq: 5 },
            { y: -0.28, halfW: 0.244, halfD: 0.07, foldAmp: 0.0055, foldFreq: 6 },
            { y: -0.52, halfW: 0.238, halfD: 0.074, foldAmp: 0.01, foldFreq: 6 },
            { y: -0.78, halfW: 0.248, halfD: 0.078, foldAmp: 0.013, foldFreq: 7 },
            { y: -0.89, halfW: 0.244, halfD: 0.076, foldAmp: 0.0125, foldFreq: 7 },
          ],
          128,
          52,
          { wallThickness: 0.004, neckDip: 0.022, shoulderSlope: 0.034, curvedHem: true, armholePinch: 0.009, asymmetrySeed: 2.0 }
        ),
        leftSleeve: sL.geometry,
        rightSleeve: sR.geometry,
        collar: (() => {
          const c = buildFoldedCollar(0.088, 0.048, 0.023);
          c.translate(0, -0.155, 0);
          return c;
        })(),
        detailFabric: safeMerge([placket, pocket, cuffL, cuffR]),
        buttons: safeMerge(btns),
        neckLabel: buildNeckLabel(-0.172, -0.052),
        totalHeight: 0.82,
      };
      break;
    }

    case 'dress': {
      const makeStrap = (dir: number) =>
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(dir * 0.095, -0.162, -0.004),
            new THREE.Vector3(dir * 0.098, -0.228, 0.032),
            new THREE.Vector3(dir * 0.1, -0.292, 0.048),
          ]),
          22,
          0.0046,
          12,
          false
        );

      const ringL = new THREE.TorusGeometry(0.0072, 0.0018, 12, 24);
      ringL.translate(-0.098, -0.258, 0.043);
      const ringR = new THREE.TorusGeometry(0.0072, 0.0018, 12, 24);
      ringR.translate(0.098, -0.258, 0.043);

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.285, halfW: 0.175, halfD: 0.054, foldAmp: 0.005, foldFreq: 7 },
            { y: -0.45, halfW: 0.162, halfD: 0.059, foldAmp: 0.0095, foldFreq: 8 },
            { y: -0.68, halfW: 0.2, halfD: 0.075, foldAmp: 0.016, foldFreq: 9 },
            { y: -0.96, halfW: 0.24, halfD: 0.09, foldAmp: 0.023, foldFreq: 10 },
            { y: -1.28, halfW: 0.288, halfD: 0.108, foldAmp: 0.03, foldFreq: 11 },
          ],
          144,
          64,
          { wallThickness: 0.0032, neckDip: 0.056, backNeckDip: 0.072, shoulderSlope: 0.012, waistGather: 0.014, armholePinch: 0.004, asymmetrySeed: 1.5 }
        ),
        strapLeft: finalizeHighPolyGeo(makeStrap(-1)),
        strapRight: finalizeHighPolyGeo(makeStrap(1)),
        hardware: safeMerge([ringL, ringR]),
        totalHeight: 1.2,
      };
      break;
    }

    case 'bomber': {
      const collarGeo = buildRibbedBand(0.088, 0.078, 0.046, -0.145, 40);
      const sL = buildSleeve(-1, -0.22, 0.226, 0.54, 0.098, 0.053, 0.34, 0.018, {
        creaseAmp: 0.0054,
        inwardTuck: 0.048,
        puffAmp: 0.018,
      });
      const sR = buildSleeve(1, -0.22, 0.226, 0.54, 0.098, 0.053, 0.34, 0.018, {
        creaseAmp: 0.0054,
        inwardTuck: 0.048,
        puffAmp: 0.018,
      });

      const cuffL = new THREE.TorusGeometry(0.053, 0.0145, 18, 42);
      cuffL.rotateX(Math.PI * 0.48);
      cuffL.rotateZ(-0.18);
      cuffL.translate(-sL.wristX, sL.wristY + 0.006, sL.wristZ);

      const cuffR = new THREE.TorusGeometry(0.053, 0.0145, 18, 42);
      cuffR.rotateX(Math.PI * 0.48);
      cuffR.rotateZ(0.18);
      cuffR.translate(sR.wristX, sR.wristY + 0.006, sR.wristZ);

      // Center brushed gunmetal zipper track + slider pull tab
      const zipTrack = new THREE.BoxGeometry(0.011, 0.61, 0.007);
      zipTrack.translate(0, -0.47, 0.104);
      const zipPull = new THREE.BoxGeometry(0.019, 0.034, 0.009);
      zipPull.translate(0, -0.225, 0.111);

      const weltL = buildCurvedPatchPocket(0.024, 0.125, 0.0075, 0, 0, 0, 0.18);
      weltL.rotateZ(0.24);
      weltL.translate(-0.155, -0.61, 0.099);
      const weltR = buildCurvedPatchPocket(0.024, 0.125, 0.0075, 0, 0, 0, 0.18);
      weltR.rotateZ(-0.24);
      weltR.translate(0.155, -0.61, 0.099);

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.15, halfW: 0.23, halfD: 0.074, foldAmp: 0.002, foldFreq: 5 },
            { y: -0.28, halfW: 0.274, halfD: 0.092, foldAmp: 0.0055, foldFreq: 6 },
            { y: -0.5, halfW: 0.282, halfD: 0.1, foldAmp: 0.0085, foldFreq: 6 },
            { y: -0.68, halfW: 0.262, halfD: 0.09, foldAmp: 0.0065, foldFreq: 7 },
            { y: -0.765, halfW: 0.226, halfD: 0.072, foldAmp: 0.0035, foldFreq: 7 },
          ],
          128,
          52,
          { wallThickness: 0.0056, neckDip: 0.026, shoulderSlope: 0.032, armholePinch: 0.011, asymmetrySeed: 0.9 }
        ),
        leftSleeve: sL.geometry,
        rightSleeve: sR.geometry,
        collar: collarGeo,
        trim: safeMerge([buildRibbedBand(0.226, 0.074, 0.058, -0.775, 58), cuffL, cuffR]),
        detailFabric: safeMerge([weltL, weltR]),
        hardware: safeMerge([zipTrack, zipPull]),
        neckLabel: buildNeckLabel(-0.18, -0.068),
        totalHeight: 0.72,
      };
      break;
    }

    case 'overshirt': {
      const placket = buildCurvedPatchPocket(0.036, 0.74, 0.006, 0.087, -0.53, 0, 0.14);
      const pL = buildCurvedPatchPocket(0.105, 0.115, 0.007, 0.084, -0.37, -0.115, 0.24);
      const pR = buildCurvedPatchPocket(0.105, 0.115, 0.007, 0.084, -0.37, 0.115, 0.24);
      const fL = buildCurvedPatchPocket(0.11, 0.034, 0.009, 0.09, -0.32, -0.115, 0.24);
      const fR = buildCurvedPatchPocket(0.11, 0.034, 0.009, 0.09, -0.32, 0.115, 0.24);

      const btns: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const b = buildButtonGeo(0.0092, 0.0034);
        b.translate(0, -0.24 - i * 0.11, 0.095);
        btns.push(b);
      }
      const bFL = buildButtonGeo(0.0076, 0.003);
      bFL.translate(-0.115, -0.322, 0.097);
      const bFR = buildButtonGeo(0.0076, 0.003);
      bFR.translate(0.115, -0.322, 0.097);
      btns.push(bFL, bFR);

      const sL = buildSleeve(-1, -0.215, 0.222, 0.58, 0.081, 0.052, 0.29, 0.015, {
        creaseAmp: 0.0046,
        inwardTuck: 0.038,
      });
      const sR = buildSleeve(1, -0.215, 0.222, 0.58, 0.081, 0.052, 0.29, 0.015, {
        creaseAmp: 0.0046,
        inwardTuck: 0.038,
      });

      bundle = {
        torso: buildLoftedClothShell(
          [
            { y: -0.15, halfW: 0.224, halfD: 0.064, foldAmp: 0.002, foldFreq: 5 },
            { y: -0.29, halfW: 0.258, halfD: 0.078, foldAmp: 0.006, foldFreq: 6 },
            { y: -0.54, halfW: 0.258, halfD: 0.085, foldAmp: 0.0105, foldFreq: 6 },
            { y: -0.82, halfW: 0.266, halfD: 0.088, foldAmp: 0.013, foldFreq: 7 },
            { y: -0.92, halfW: 0.264, halfD: 0.087, foldAmp: 0.0125, foldFreq: 7 },
          ],
          128,
          52,
          { wallThickness: 0.0048, neckDip: 0.024, shoulderSlope: 0.034, curvedHem: true, armholePinch: 0.01, asymmetrySeed: 1.4 }
        ),
        leftSleeve: sL.geometry,
        rightSleeve: sR.geometry,
        collar: (() => {
          const c = buildFoldedCollar(0.092, 0.05, 0.026);
          c.translate(0, -0.155, 0);
          return c;
        })(),
        detailFabric: safeMerge([placket, pL, pR, fL, fR]),
        buttons: safeMerge(btns),
        neckLabel: buildNeckLabel(-0.175, -0.058),
        totalHeight: 0.85,
      };
      break;
    }
  }

  bundleCache.set(type, bundle);
  return bundle;
}
