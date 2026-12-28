import * as THREE from 'three';

/**
 * Shared dimensional constants so every hanger hook clasps cleanly
 * around the horizontal brushed steel clothing rail.
 */
export const RAIL_Y = 1.94;
export const RAIL_RADIUS = 0.022;
export const HANGER_NECK_Y = -0.115;

export interface SharedHangerGeometries {
  hook: THREE.BufferGeometry;
  hookTip: THREE.BufferGeometry;
  collar: THREE.BufferGeometry;
  yoke: THREE.BufferGeometry;
  crossbar: THREE.BufferGeometry;
  crossbarGrip: THREE.BufferGeometry;
}

let cachedBundle: SharedHangerGeometries | null = null;

function finalizeGeo(geo: THREE.BufferGeometry): THREE.BufferGeometry {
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
      // Safe fallback if degenerate tip triangles exist
    }
  }
  return geo;
}

/**
 * Builds a single continuous high-poly sculpted solid walnut wishbone hanger
 * with anatomical shoulder taper, gentle front-back bow, strap notches near
 * both ends, and rounded chamfered end domes.
 */
function buildSculptedWalnutYoke(): THREE.BufferGeometry {
  const spanSegs = 72;
  const ringSegs = 24;
  const halfSpan = 0.232;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= spanSegs; i++) {
    const s = i / spanSegs; // 0 = left tip, 0.5 = neck center, 1 = right tip
    const t = s * 2 - 1; // -1 .. +1
    const absT = Math.abs(t);

    // Centerline X, Y, Z along ergonomic wishbone curve
    const cx = t * halfSpan;
    // Slight central crown dropping gently to the rounded shoulder tips
    const cy = HANGER_NECK_Y - 0.008 - Math.pow(absT, 1.35) * 0.092;
    // Subtle forward arc matching human trapezius / shoulder curvature
    const cz = Math.pow(absT, 1.7) * 0.024;

    // Cross-section profile: wider & thicker toward shoulder ends, tapered slightly at center
    let heightR = 0.0155 + Math.pow(absT, 1.1) * 0.0045;
    let depthR = 0.0095 + Math.pow(absT, 1.35) * 0.0115;

    // Carved dress-strap notches near |t| ≈ 0.74
    const notchDist = Math.abs(absT - 0.74);
    if (notchDist < 0.042) {
      const notchDepth = Math.cos((notchDist / 0.042) * Math.PI * 0.5);
      heightR *= 1 - notchDepth * 0.26;
    }

    // Smooth chamfered rounded end dome closure
    if (absT > 0.91) {
      const capT = (absT - 0.91) / 0.09;
      const dome = Math.sqrt(Math.max(0.015, 1 - capT * capT));
      heightR *= dome;
      depthR *= dome;
    }

    // Approximate tangent for perpendicular cross-section tilt
    const slopeY = -Math.sign(t || 1) * 1.35 * Math.pow(Math.max(0.001, absT), 0.35) * 0.092 / halfSpan;
    const tx = 1;
    const ty = slopeY;
    const tLen = Math.hypot(tx, ty);
    const nx = -ty / tLen;
    const ny = tx / tLen;

    for (let j = 0; j <= ringSegs; j++) {
      const u = j / ringSegs;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Softly rounded beveled rectangular wood profile
      const localY = Math.sign(ca) * Math.pow(Math.abs(ca), 0.82) * heightR;
      const localZ = Math.sign(sa) * Math.pow(Math.abs(sa), 0.88) * depthR;

      // Slightly flatten underside slightly for classic tailor hanger look
      const adjY = localY < 0 ? localY * 0.84 : localY;

      positions.push(cx + nx * adjY, cy + ny * adjY, cz + localZ);
      uvs.push(s * 2.2, u);
    }
  }

  const cols = ringSegs + 1;
  for (let i = 0; i < spanSegs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return finalizeGeo(geo);
}

/**
 * Multi-step lathe-turned brushed chrome swivel collar & neck ferrule.
 */
function buildSwivelCollar(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.002, -0.012),
    new THREE.Vector2(0.0135, -0.012),
    new THREE.Vector2(0.0145, -0.008),
    new THREE.Vector2(0.0125, -0.004),
    new THREE.Vector2(0.0112, 0.0),
    new THREE.Vector2(0.0128, 0.004),
    new THREE.Vector2(0.0115, 0.009),
    new THREE.Vector2(0.008, 0.013),
    new THREE.Vector2(0.0045, 0.015),
    new THREE.Vector2(0.002, 0.015),
  ];
  return finalizeGeo(new THREE.LatheGeometry(pts, 32));
}

export function getSharedHangerGeometries(): SharedHangerGeometries {
  if (!cachedBundle) {
    const hookRadius = RAIL_RADIUS + 0.0085;
    const arcSteps = 28;
    const yzHookPts: THREE.Vector3[] = [];
    for (let i = 0; i <= arcSteps; i++) {
      const a = -Math.PI * 0.16 + (i / arcSteps) * (Math.PI * 1.28);
      yzHookPts.push(new THREE.Vector3(0, Math.sin(a) * hookRadius, Math.cos(a) * hookRadius));
    }
    yzHookPts.push(new THREE.Vector3(0, -0.048, -0.012));
    yzHookPts.push(new THREE.Vector3(0, -0.082, -0.002));
    yzHookPts.push(new THREE.Vector3(0, HANGER_NECK_Y + 0.006, 0));

    const hookCurve = new THREE.CatmullRomCurve3(yzHookPts);
    const hook = finalizeGeo(new THREE.TubeGeometry(hookCurve, 64, 0.0041, 18, false));

    const tipPos = hookCurve.getPointAt(0);
    const hookTip = finalizeGeo(new THREE.SphereGeometry(0.0056, 16, 12));
    hookTip.translate(tipPos.x, tipPos.y, tipPos.z);

    const collar = buildSwivelCollar();
    const yoke = buildSculptedWalnutYoke();
    const crossbar = finalizeGeo(new THREE.CylinderGeometry(0.0052, 0.0052, 0.34, 24));
    crossbar.rotateZ(Math.PI / 2);

    const crossbarGrip = finalizeGeo(new THREE.CylinderGeometry(0.0064, 0.0064, 0.022, 20));
    crossbarGrip.rotateZ(Math.PI / 2);

    cachedBundle = { hook, hookTip, collar, yoke, crossbar, crossbarGrip };
  }

  return cachedBundle;
}
