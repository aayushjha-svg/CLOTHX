import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RAIL_RADIUS, RAIL_Y } from '../three/hangerGeometry';
import { getBrushedMetalTextures } from '../three/proceduralTextures';

interface ClothingRailProps {
  spanWidth: number;
  wallZ?: number;
  maxAniso?: number;
}

/**
 * Architectural brushed stainless-steel boutique clothing rail with anisotropic
 * PBR finish, machined end finials, wall standoffs, bevelled floor plates, and
 * matte leveling pads sitting flush on the gallery floor.
 */
export function ClothingRail({ spanWidth, wallZ = -1.2, maxAniso = 8 }: ClothingRailProps) {
  const metalTex = useMemo(() => getBrushedMetalTextures(maxAniso), [maxAniso]);

  const { steelMat, satinJointMat, padMat } = useMemo(() => {
    const steel = new THREE.MeshPhysicalMaterial({
      color: '#DADCDE',
      metalness: 0.96,
      roughness: 1.0,
      roughnessMap: metalTex.roughnessMap,
      normalMap: metalTex.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      anisotropy: 0.85,
      clearcoat: 0.25,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.38,
    });
    const joint = new THREE.MeshPhysicalMaterial({
      color: '#C6C9CD',
      metalness: 0.95,
      roughness: 1.0,
      roughnessMap: metalTex.roughnessMap,
      normalMap: metalTex.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      envMapIntensity: 1.28,
    });
    const pad = new THREE.MeshStandardMaterial({
      color: '#2B2B29',
      metalness: 0.05,
      roughness: 0.88,
    });
    return { steelMat: steel, satinJointMat: joint, padMat: pad };
  }, [metalTex]);

  useEffect(() => {
    return () => {
      steelMat.dispose();
      satinJointMat.dispose();
      padMat.dispose();
    };
  }, [steelMat, satinJointMat, padMat]);

  const halfW = spanWidth / 2;
  const legX = halfW - 0.14;
  const standoffLen = Math.abs(wallZ);

  return (
    <group name="clothing-rail">
      {/* Main horizontal brushed steel bar */}
      <mesh position={[0, RAIL_Y, 0]} rotation={[0, 0, Math.PI / 2]} material={steelMat} castShadow receiveShadow>
        <cylinderGeometry args={[RAIL_RADIUS, RAIL_RADIUS, spanWidth, 48]} />
      </mesh>

      {[-1, 1].map((side) => {
        const x = side * legX;
        return (
          <group key={`leg-${side}`}>
            {/* Machined chamfered end cap finial */}
            <mesh position={[side * halfW, RAIL_Y, 0]} rotation={[0, 0, Math.PI / 2]} material={satinJointMat} castShadow>
              <cylinderGeometry args={[RAIL_RADIUS * 1.18, RAIL_RADIUS * 1.24, 0.036, 36]} />
            </mesh>
            <mesh position={[side * (halfW + 0.018), RAIL_Y, 0]} rotation={[0, 0, Math.PI / 2]} material={steelMat}>
              <torusGeometry args={[RAIL_RADIUS * 0.96, 0.004, 14, 32]} />
            </mesh>

            {/* Machined ring collar socket joint */}
            <mesh position={[x, RAIL_Y, 0]} rotation={[0, 0, Math.PI / 2]} material={satinJointMat}>
              <cylinderGeometry args={[RAIL_RADIUS * 1.38, RAIL_RADIUS * 1.38, 0.044, 36]} />
            </mesh>

            {/* Slender wall standoff arm */}
            <mesh position={[x, RAIL_Y, wallZ / 2]} rotation={[Math.PI / 2, 0, 0]} material={steelMat} castShadow>
              <cylinderGeometry args={[0.014, 0.014, standoffLen, 28]} />
            </mesh>

            {/* Turned wall flange escutcheon plate */}
            <mesh position={[x, RAIL_Y, wallZ + 0.014]} rotation={[Math.PI / 2, 0, 0]} material={satinJointMat}>
              <cylinderGeometry args={[0.042, 0.052, 0.028, 36]} />
            </mesh>

            {/* Vertical minimalist floor upright */}
            <mesh position={[x, RAIL_Y / 2, 0]} material={steelMat} castShadow receiveShadow>
              <cylinderGeometry args={[0.016, 0.019, RAIL_Y, 36]} />
            </mesh>

            {/* Base socket collar */}
            <mesh position={[x, 0.032, 0]} material={satinJointMat} castShadow>
              <cylinderGeometry args={[0.024, 0.03, 0.036, 32]} />
            </mesh>

            {/* Minimal steel base runner foot */}
            <mesh position={[x, 0.016, 0]} material={satinJointMat} castShadow receiveShadow>
              <boxGeometry args={[0.068, 0.022, 0.58]} />
            </mesh>

            {/* Matte rubberized leveling pads seated flush at y = 0 */}
            <mesh position={[x, 0.0025, -0.24]} material={padMat}>
              <cylinderGeometry args={[0.022, 0.024, 0.005, 24]} />
            </mesh>
            <mesh position={[x, 0.0025, 0.24]} material={padMat}>
              <cylinderGeometry args={[0.022, 0.024, 0.005, 24]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
