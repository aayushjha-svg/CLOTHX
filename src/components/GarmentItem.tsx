import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import gsap from 'gsap';
import type { Product } from '../data/products';
import { getGarmentGeometryBundle } from '../three/garmentGeometries';
import { getSharedHangerGeometries, HANGER_NECK_Y, RAIL_Y } from '../three/hangerGeometry';
import {
  getBrushedMetalTextures,
  getFabricTextures,
  getGarmentAOMap,
  getGarmentDetailMap,
  getWalnutTextures,
} from '../three/proceduralTextures';

// Pre-allocated helpers to avoid GC allocations inside useFrame
const _railPos = new THREE.Vector3();
const _heroPos = new THREE.Vector3();
const _white = new THREE.Color('#FFFFFF');

interface ClothShaderUniforms {
  uClothTime: { value: number };
  uClothSwayAmp: { value: number };
  uClothPhase: { value: number };
  uRimStrength: { value: number };
}

/**
 * Extends MeshPhysicalMaterial with:
 * 1) Subtle live GPU breeze ripple pinned at the hanger shoulders (`y >= -0.19`)
 *    and deepening smoothly down toward the hem, weighted by fabric drape.
 * 2) Realistic shadowed interior lining (`!gl_FrontFacing` darkens inside collars,
 *    sleeves, and hems so garments look volumetric instead of glowing hollow).
 * 3) Soft velvet/silk grazing Fresnel rim scatter for crisp silhouette folds.
 */
function enhanceClothMaterial(
  mat: THREE.MeshPhysicalMaterial,
  uniforms: ClothShaderUniforms,
  cacheKey: string
) {
  mat.customProgramCacheKey = () => `verne-cloth-${cacheKey}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClothTime = uniforms.uClothTime;
    shader.uniforms.uClothSwayAmp = uniforms.uClothSwayAmp;
    shader.uniforms.uClothPhase = uniforms.uClothPhase;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uClothTime;
        uniform float uClothSwayAmp;
        uniform float uClothPhase;
        varying float vClothHeightMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Pin shoulders tightly to the walnut hanger; allow soft living drape toward hem
        float clothDrop = clamp((-position.y - 0.19) / 0.95, 0.0, 1.0);
        float clothMask = clothDrop * clothDrop;
        vClothHeightMask = clothMask;
        float w1 = sin(uClothTime * 1.18 + position.x * 5.4 + position.y * 2.8 + uClothPhase);
        float w2 = cos(uClothTime * 0.86 - position.x * 3.7 + position.y * 4.1 + uClothPhase * 1.7);
        transformed.z += (w1 * 0.65 + w2 * 0.35) * uClothSwayAmp * clothMask;
        transformed.x += w2 * 0.25 * uClothSwayAmp * clothMask;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uRimStrength;
        varying float vClothHeightMask;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Deepen interior faces (inside collar, sleeves, and hem cavity) for volumetric realism
        if (!gl_FrontFacing) {
          diffuseColor.rgb *= 0.34;
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (gl_FrontFacing) {
          vec3 nV = normalize(vNormal);
          vec3 vDir = normalize(vViewPosition);
          float fres = pow(1.0 - clamp(abs(dot(nV, vDir)), 0.0, 1.0), 3.0);
          // Subtle microfiber fuzz scatter along grazing fabric edges
          gl_FragColor.rgb += gl_FragColor.rgb * fres * uRimStrength * 0.42;
        }
        #include <dithering_fragment>`
      );
  };
}

function createNeckLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F2EFE8';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = 'rgba(20,20,19,0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 80);
  ctx.fillStyle = '#181816';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 32px Georgia, serif';
  ctx.fillText('VÉRNE', 128, 42);
  ctx.font = '500 13px sans-serif';
  ctx.fillStyle = 'rgba(24,24,22,0.68)';
  ctx.fillText('PARIS · ATELIER', 128, 69);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let sharedNeckLabelTex: THREE.CanvasTexture | null = null;
function getNeckLabelTexture() {
  if (!sharedNeckLabelTex) sharedNeckLabelTex = createNeckLabelTexture();
  return sharedNeckLabelTex;
}

interface GarmentItemProps {
  product: Product;
  index: number;
  railX: number;
  activeColorHex: string;
  isSelected: boolean;
  anySelected: boolean;
  onHover: (product: Product | null) => void;
  onSelect: (id: string) => void;
  didDragRef: React.MutableRefObject<boolean>;
  spinTargetRef: React.MutableRefObject<number>;
  zoomTargetRef: React.MutableRefObject<number>;
  maxAniso: number;
}

export function GarmentItem({
  product,
  index,
  railX,
  activeColorHex,
  isSelected,
  anySelected,
  onHover,
  onSelect,
  didDragRef,
  spinTargetRef,
  zoomTargetRef,
  maxAniso,
}: GarmentItemProps) {
  const rootRef = useRef<THREE.Group>(null);
  const swingRef = useRef<THREE.Group>(null);
  const spinRef = useRef<THREE.Group>(null);

  const [hovered, setHovered] = useState(false);

  const geoBundle = useMemo(() => getGarmentGeometryBundle(product.type), [product.type]);
  const hangerGeo = useMemo(() => getSharedHangerGeometries(), []);
  const fabricTex = useMemo(() => getFabricTextures(product.fabric, maxAniso), [product.fabric, maxAniso]);
  const ribTex = useMemo(() => getFabricTextures('rib', maxAniso), [maxAniso]);
  const detailMap = useMemo(() => getGarmentDetailMap(product.type, maxAniso), [product.type, maxAniso]);
  const garmentAo = useMemo(() => getGarmentAOMap(product.type, maxAniso), [product.type, maxAniso]);
  const walnutTex = useMemo(() => getWalnutTextures(maxAniso), [maxAniso]);
  const metalTex = useMemo(() => getBrushedMetalTextures(maxAniso), [maxAniso]);

  // Weight-based live cloth ripple amplitude (silk flows, heavy wool barely drifts)
  const baseSwayAmp = useMemo(() => {
    switch (product.fabric) {
      case 'silk':
        return 0.0115;
      case 'poplin':
      case 'linen':
        return 0.0068;
      case 'jersey':
        return 0.0058;
      case 'fleece':
      case 'boucle':
        return 0.0036;
      case 'wool':
        return 0.003;
      default:
        return 0.005;
    }
  }, [product.fabric]);

  const clothUniforms = useMemo<ClothShaderUniforms>(
    () => ({
      uClothTime: { value: 0 },
      uClothSwayAmp: { value: baseSwayAmp },
      uClothPhase: { value: index * 1.37 },
      uRimStrength: {
        value:
          product.fabric === 'silk'
            ? 0.52
            : product.fabric === 'fleece' || product.fabric === 'boucle' || product.fabric === 'wool'
              ? 0.44
              : 0.28,
      },
    }),
    [baseSwayAmp, index, product.fabric]
  );

  // Shared PBR materials so the whole garment transitions color and opacity uniformly
  const materials = useMemo(() => {
    const initialColor = new THREE.Color(activeColorHex);

    const torsoMat = new THREE.MeshPhysicalMaterial({
      color: initialColor.clone(),
      map: detailMap,
      normalMap: fabricTex.normalMap,
      normalScale: new THREE.Vector2(fabricTex.normalScale, fabricTex.normalScale),
      roughnessMap: fabricTex.roughnessMap,
      roughness: fabricTex.baseRoughness,
      aoMap: garmentAo,
      aoMapIntensity: 0.85,
      metalness: fabricTex.metalness,
      sheen: fabricTex.sheen,
      sheenRoughness: fabricTex.sheenRoughness,
      sheenRoughnessMap: fabricTex.sheenRoughnessMap,
      sheenColor: _white.clone(),
      iridescence: fabricTex.iridescence,
      iridescenceIOR: fabricTex.iridescenceIOR,
      envMapIntensity: fabricTex.envMapIntensity,
      side: THREE.DoubleSide,
    });
    enhanceClothMaterial(torsoMat, clothUniforms, `torso-${product.fabric}`);

    const partMat = new THREE.MeshPhysicalMaterial({
      color: initialColor.clone(),
      normalMap: fabricTex.normalMap,
      normalScale: new THREE.Vector2(fabricTex.normalScale, fabricTex.normalScale),
      roughnessMap: fabricTex.roughnessMap,
      roughness: fabricTex.baseRoughness,
      aoMap: fabricTex.aoMap,
      aoMapIntensity: 0.72,
      metalness: fabricTex.metalness,
      sheen: fabricTex.sheen,
      sheenRoughness: fabricTex.sheenRoughness,
      sheenRoughnessMap: fabricTex.sheenRoughnessMap,
      sheenColor: _white.clone(),
      iridescence: fabricTex.iridescence,
      iridescenceIOR: fabricTex.iridescenceIOR,
      envMapIntensity: fabricTex.envMapIntensity,
      side: THREE.DoubleSide,
    });
    enhanceClothMaterial(partMat, clothUniforms, `part-${product.fabric}`);

    const trimMat = new THREE.MeshPhysicalMaterial({
      color: initialColor.clone(),
      normalMap: ribTex.normalMap,
      normalScale: new THREE.Vector2(ribTex.normalScale, ribTex.normalScale),
      roughnessMap: ribTex.roughnessMap,
      roughness: ribTex.baseRoughness,
      aoMap: ribTex.aoMap,
      aoMapIntensity: 0.9,
      metalness: 0,
      sheen: ribTex.sheen,
      sheenRoughness: ribTex.sheenRoughness,
      sheenRoughnessMap: ribTex.sheenRoughnessMap,
      sheenColor: _white.clone(),
      envMapIntensity: ribTex.envMapIntensity,
      side: THREE.DoubleSide,
    });
    enhanceClothMaterial(trimMat, clothUniforms, 'trim-rib');

    const woodMat = new THREE.MeshPhysicalMaterial({
      map: walnutTex.map,
      normalMap: walnutTex.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: walnutTex.roughnessMap,
      roughness: 1.0,
      aoMap: walnutTex.aoMap,
      aoMapIntensity: 0.6,
      clearcoat: 0.3,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.9,
    });

    const chromeMat = new THREE.MeshPhysicalMaterial({
      color: '#D8DBDE',
      metalness: 0.96,
      roughness: 1.0,
      roughnessMap: metalTex.roughnessMap,
      normalMap: metalTex.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      anisotropy: 0.82,
      envMapIntensity: 1.38,
    });

    const buttonMat =
      product.type === 'shirt'
        ? new THREE.MeshPhysicalMaterial({
            color: '#F5F2EB',
            roughness: 0.14,
            metalness: 0.06,
            iridescence: 0.62,
            iridescenceIOR: 1.48,
            clearcoat: 0.9,
            clearcoatRoughness: 0.1,
          })
        : product.type === 'overcoat'
          ? new THREE.MeshPhysicalMaterial({
              color: '#2A221B',
              roughness: 0.28,
              metalness: 0.05,
              clearcoat: 0.5,
              clearcoatRoughness: 0.24,
            })
          : new THREE.MeshPhysicalMaterial({
              color: '#5C5042',
              roughness: 0.48,
              metalness: 0.02,
            });

    const hardwareMat =
      product.type === 'dress'
        ? new THREE.MeshPhysicalMaterial({
            color: '#D4B678',
            metalness: 0.95,
            roughness: 0.18,
            envMapIntensity: 1.45,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#525559',
            metalness: 0.92,
            roughness: 0.24,
            normalMap: metalTex.normalMap,
            normalScale: new THREE.Vector2(0.28, 0.28),
            envMapIntensity: 1.35,
          });

    const drawstringMat = new THREE.MeshPhysicalMaterial({
      color: '#ECE9E1',
      roughness: 0.94,
      metalness: 0,
      normalMap: ribTex.normalMap,
      normalScale: new THREE.Vector2(0.68, 0.68),
      sheen: 0.52,
      sheenRoughness: 0.8,
    });

    const neckLabelMat = new THREE.MeshStandardMaterial({
      map: getNeckLabelTexture(),
      roughness: 0.88,
      metalness: 0,
    });

    return {
      torsoMat,
      partMat,
      trimMat,
      woodMat,
      chromeMat,
      buttonMat,
      hardwareMat,
      drawstringMat,
      neckLabelMat,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailMap, fabricTex, garmentAo, ribTex, walnutTex, metalTex, product.type, product.fabric, clothUniforms]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  const targetColor = useMemo(() => new THREE.Color(activeColorHex), [activeColorHex]);
  const currentColorRef = useRef(new THREE.Color(activeColorHex));

  const progressRef = useRef({ t: 0 });
  const hoverLiftRef = useRef(0);
  const hoverImpulseRef = useRef(0);
  const currentSpinRef = useRef(0);
  const currentZoomRef = useRef(1);

  useEffect(() => {
    gsap.killTweensOf(progressRef.current);
    gsap.to(progressRef.current, {
      t: isSelected ? 1 : 0,
      duration: 1.0,
      ease: 'power3.inOut',
    });
    if (isSelected) {
      spinTargetRef.current = 0;
      zoomTargetRef.current = 1;
    }
  }, [isSelected, spinTargetRef, zoomTargetRef]);

  const restYaw = 0.56;

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const root = rootRef.current;
    const swing = swingRef.current;
    const spin = spinRef.current;
    if (!root || !swing || !spin) return;

    const p = progressRef.current.t;

    // Advance live cloth breeze shader uniform
    clothUniforms.uClothTime.value = t;
    clothUniforms.uClothSwayAmp.value = baseSwayAmp * (1 - p * 0.55);

    // Smooth color fade across the entire garment
    currentColorRef.current.lerp(targetColor, Math.min(1, dt * 6.5));
    materials.torsoMat.color.copy(currentColorRef.current);
    materials.partMat.color.copy(currentColorRef.current);
    materials.trimMat.color.copy(currentColorRef.current);

    // Subtle unified dim for background garments when another piece is inspected
    const targetOpacity = anySelected && !isSelected ? 0.28 : 1;
    const nextOpacity = THREE.MathUtils.damp(materials.torsoMat.opacity, targetOpacity, 6, dt);
    const isTrans = nextOpacity < 0.99;

    const syncOpacity = (m: THREE.Material) => {
      m.opacity = nextOpacity;
      m.transparent = isTrans;
      m.depthWrite = !isTrans;
    };
    syncOpacity(materials.torsoMat);
    syncOpacity(materials.partMat);
    syncOpacity(materials.trimMat);
    syncOpacity(materials.buttonMat);
    syncOpacity(materials.hardwareMat);
    syncOpacity(materials.drawstringMat);
    syncOpacity(materials.neckLabelMat);

    // Smooth hover lift & damped swing impulse on the rail
    hoverLiftRef.current = THREE.MathUtils.damp(
      hoverLiftRef.current,
      hovered && !anySelected ? 0.065 : 0,
      10,
      dt
    );
    hoverImpulseRef.current = THREE.MathUtils.damp(hoverImpulseRef.current, 0, 4.2, dt);

    // Interpolate rail position -> front & center facing visitor
    _railPos.set(railX, RAIL_Y + hoverLiftRef.current, 0);
    const heroY = product.type === 'overcoat' || product.type === 'dress' ? 2.18 : 2.02;
    _heroPos.set(0, heroY, 2.38);
    root.position.lerpVectors(_railPos, _heroPos, p);

    // Smooth gentle scale & scroll/pinch zoom when selected
    const baseZoom = isSelected ? zoomTargetRef.current : 1;
    currentZoomRef.current = THREE.MathUtils.damp(currentZoomRef.current, baseZoom, 8, dt);
    const scale = THREE.MathUtils.lerp(1, 1.08 * currentZoomRef.current, p);
    root.scale.setScalar(scale);

    // Turn from angled rail stance to straight forward facing visitor
    const targetYaw = THREE.MathUtils.lerp(restYaw, 0, p);
    const targetSpin = isSelected ? spinTargetRef.current : 0;
    currentSpinRef.current = THREE.MathUtils.damp(currentSpinRef.current, targetSpin, 8, dt);
    spin.rotation.y = targetYaw + currentSpinRef.current;

    // Gentle living breeze sway (calms softly when inspected closely)
    const swayAmt = 1 - p * 0.8;
    const swayZ = Math.sin(t * 0.95 + index * 1.15) * 0.02 * swayAmt + hoverImpulseRef.current;
    const swayX = Math.cos(t * 0.72 + index * 0.8) * 0.009 * swayAmt;
    swing.rotation.set(swayX, 0, swayZ);
  });

  return (
    <group
      ref={rootRef}
      position={[railX, RAIL_Y, 0]}
      onPointerOver={(e) => {
        if (anySelected) return;
        e.stopPropagation();
        setHovered(true);
        hoverImpulseRef.current = index % 2 === 0 ? 0.065 : -0.065;
        document.body.style.cursor = 'pointer';
        onHover(product);
      }}
      onPointerOut={(e) => {
        if (anySelected) return;
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = 'grab';
        onHover(null);
      }}
      onClick={(e) => {
        if (didDragRef.current) return;
        if (anySelected && !isSelected) return;
        e.stopPropagation();
        setHovered(false);
        onHover(null);
        onSelect(product.id);
      }}
    >
      <group ref={swingRef}>
        <group ref={spinRef}>
          {/* Anisotropic brushed-chrome hook wrapping around the steel rail */}
          <mesh geometry={hangerGeo.hook} material={materials.chromeMat} castShadow />
          <mesh geometry={hangerGeo.hookTip} material={materials.chromeMat} />
          <mesh
            geometry={hangerGeo.collar}
            material={materials.chromeMat}
            position={[0, HANGER_NECK_Y, 0]}
          />

          {/* Sculpted continuous solid oiled walnut wishbone yoke */}
          <mesh geometry={hangerGeo.yoke} material={materials.woodMat} castShadow receiveShadow />

          {/* High-poly sculpted 3D garment shell & tailored sub-components */}
          <mesh geometry={geoBundle.torso} material={materials.torsoMat} castShadow receiveShadow />
          {geoBundle.leftSleeve && (
            <mesh geometry={geoBundle.leftSleeve} material={materials.partMat} castShadow receiveShadow />
          )}
          {geoBundle.rightSleeve && (
            <mesh geometry={geoBundle.rightSleeve} material={materials.partMat} castShadow receiveShadow />
          )}
          {geoBundle.collar && (
            <mesh
              geometry={geoBundle.collar}
              material={product.type === 'bomber' || product.type === 'tshirt' ? materials.trimMat : materials.partMat}
              castShadow
              receiveShadow
            />
          )}
          {geoBundle.hood && (
            <mesh geometry={geoBundle.hood} material={materials.partMat} castShadow receiveShadow />
          )}
          {geoBundle.trim && (
            <mesh geometry={geoBundle.trim} material={materials.trimMat} castShadow receiveShadow />
          )}
          {geoBundle.detailFabric && (
            <mesh geometry={geoBundle.detailFabric} material={materials.partMat} castShadow receiveShadow />
          )}
          {geoBundle.strapLeft && (
            <mesh geometry={geoBundle.strapLeft} material={materials.partMat} castShadow />
          )}
          {geoBundle.strapRight && (
            <mesh geometry={geoBundle.strapRight} material={materials.partMat} castShadow />
          )}
          {geoBundle.buttons && (
            <mesh geometry={geoBundle.buttons} material={materials.buttonMat} castShadow />
          )}
          {geoBundle.hardware && (
            <mesh geometry={geoBundle.hardware} material={materials.hardwareMat} castShadow />
          )}
          {geoBundle.drawstrings && (
            <mesh geometry={geoBundle.drawstrings} material={materials.drawstringMat} castShadow />
          )}
          {geoBundle.neckLabel && (
            <mesh geometry={geoBundle.neckLabel} material={materials.neckLabelMat} />
          )}
        </group>
      </group>
    </group>
  );
}
