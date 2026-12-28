import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { Product } from '../data/products';
import { ClothingRail } from './ClothingRail';
import { GarmentItem } from './GarmentItem';
import { getStudioFloorTextures, getStudioWallTextures } from '../three/proceduralTextures';

const RAIL_SPACING = 0.78;
const WALL_Z = -1.25;

// Initialize RectAreaLight LUT once on module load
let rectAreaInit = false;
function ensureRectAreaInit() {
  if (!rectAreaInit) {
    RectAreaLightUniformsLib.init();
    rectAreaInit = true;
  }
}

// Detect software WebGL strictly for rendering cost (pixel ratio, shadows, RectAreaLight)
function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface ShowroomCanvasProps {
  products: Product[];
  selectedId: string | null;
  colorSelections: Record<string, number>;
  onSelectProduct: (id: string) => void;
  onHoverProduct: (product: Product | null) => void;
  onSceneReady: () => void;
}

function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();
    return () => {
      envRT.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);
  return null;
}

function StudioSoftboxLights({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  if (!isSoftwareGl) {
    ensureRectAreaInit();
  }

  if (isSoftwareGl) return null;

  return (
    <>
      {/* Overhead elongated gallery softbox highlighting brushed chrome, walnut, and fabric drape */}
      <rectAreaLight
        color="#FFFDF8"
        intensity={2.4}
        width={6.5}
        height={1.4}
        position={[0, 3.85, 1.35]}
        rotation={[-Math.PI / 2.25, 0, 0]}
      />
      {/* Front-left soft fill panel carving normal-map weave relief during close inspection */}
      <rectAreaLight
        color="#F1F5FB"
        intensity={1.55}
        width={2.6}
        height={3.2}
        position={[-3.2, 2.0, 3.4]}
        rotation={[0, Math.PI * 0.28, 0]}
      />
    </>
  );
}

function StudioStage({ maxAniso, anySelected }: { maxAniso: number; anySelected: boolean }) {
  const floorTex = useMemo(() => getStudioFloorTextures(maxAniso), [maxAniso]);
  const wallTex = useMemo(() => getStudioWallTextures(maxAniso), [maxAniso]);
  const dimMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const floorGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(24, 14, 1, 1);
    const uv = g.getAttribute('uv');
    if (uv) g.setAttribute('uv2', uv.clone());
    return g;
  }, []);

  const contactShadowTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(256, 64, 10, 256, 64, 240);
    g.addColorStop(0, 'rgba(30,28,24,0.22)');
    g.addColorStop(0.55, 'rgba(30,28,24,0.09)');
    g.addColorStop(1, 'rgba(30,28,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }, []);

  useEffect(() => {
    return () => {
      floorGeo.dispose();
      contactShadowTex.dispose();
    };
  }, [floorGeo, contactShadowTex]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (dimMatRef.current) {
      dimMatRef.current.opacity = THREE.MathUtils.damp(
        dimMatRef.current.opacity,
        anySelected ? 0.56 : 0,
        5,
        dt
      );
    }
  });

  return (
    <group>
      {/* Lime-plaster back gallery wall with subtle PBR micro-relief */}
      <mesh position={[0, 2.5, WALL_Z]} receiveShadow>
        <planeGeometry args={[24, 10]} />
        <meshStandardMaterial
          color="#F6F5F1"
          normalMap={wallTex.normalMap}
          normalScale={new THREE.Vector2(0.18, 0.18)}
          roughnessMap={wallTex.roughnessMap}
          roughness={1.0}
          metalness={0}
        />
      </mesh>
      {/* Honed micro-cement studio floor with full PBR maps & crisp contact shadows */}
      <mesh geometry={floorGeo} position={[0, 0, 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial
          map={floorTex.map}
          normalMap={floorTex.normalMap}
          normalScale={new THREE.Vector2(0.28, 0.28)}
          roughnessMap={floorTex.roughnessMap}
          roughness={1.0}
          aoMap={floorTex.aoMap}
          aoMapIntensity={0.45}
          color="#ECEAE4"
          metalness={0}
        />
      </mesh>
      {/* Soft radial contact shadow grounding the rack & hanging garments */}
      <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[7.4, 1.85]} />
        <meshBasicMaterial map={contactShadowTex} transparent depthWrite={false} opacity={0.85} />
      </mesh>
      {/* Soft dimming scrim behind inspected garment */}
      <mesh position={[0, 1.5, 1.1]} renderOrder={1}>
        <planeGeometry args={[20, 10]} />
        <meshBasicMaterial
          ref={dimMatRef}
          color="#E5E3DC"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function ShowroomSceneContent({
  products,
  selectedId,
  colorSelections,
  onSelectProduct,
  onHoverProduct,
  onSceneReady,
  railScrollTargetRef,
  spinTargetRef,
  zoomTargetRef,
  didDragRef,
  isSoftwareGl,
}: ShowroomCanvasProps & {
  railScrollTargetRef: React.MutableRefObject<number>;
  spinTargetRef: React.MutableRefObject<number>;
  zoomTargetRef: React.MutableRefObject<number>;
  didDragRef: React.MutableRefObject<boolean>;
  isSoftwareGl: boolean;
}) {
  const { gl, camera, size } = useThree();
  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy?.() ?? 4, [gl]);
  const currentScrollRef = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => onSceneReady(), 250);
    return () => window.clearTimeout(t);
  }, [onSceneReady]);

  const spanWidth = (products.length - 1) * RAIL_SPACING + 1.25;
  const isMobile = size.width < 768;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    currentScrollRef.current = THREE.MathUtils.damp(
      currentScrollRef.current,
      railScrollTargetRef.current,
      6.5,
      dt
    );

    const targetX = selectedId ? 0 : currentScrollRef.current;
    const targetY = selectedId ? 1.48 : isMobile ? 1.42 : 1.38;
    const targetZ = selectedId ? 4.35 : isMobile ? 6.2 : 5.15;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetX, 5, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 5, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 5, dt);
    camera.lookAt(targetX, selectedId ? 1.42 : 1.24, selectedId ? 2.38 : 0);
  });

  const startX = -((products.length - 1) * RAIL_SPACING) / 2;

  return (
    <>
      <color attach="background" args={['#F4F3EF']} />
      <fog attach="fog" args={['#F4F3EF', 8.5, 22]} />

      <StudioEnvironment />
      {/* Balanced photographic studio rig: slightly lower ambient fill so drape pleats stay sculpted */}
      <hemisphereLight args={['#FFFFFF', '#D5D1C8', 0.84]} />
      <directionalLight
        position={[4.6, 5.8, 4.4]}
        intensity={1.65}
        color="#FFFDF7"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-4.4}
        shadow-camera-right={4.4}
        shadow-camera-top={3.4}
        shadow-camera-bottom={-1.2}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      {/* Cool side fill light revealing normal-map weave texture in shadow troughs */}
      <directionalLight position={[-4.8, 3.0, 3.2]} intensity={0.46} color="#EBF1FA" />
      {/* Crisp grazing rim backlight separating shoulders, hoods & silk curves from gallery wall */}
      <directionalLight position={[-2.6, 3.8, -2.4]} intensity={0.78} color="#FFFBF4" />
      <StudioSoftboxLights isSoftwareGl={isSoftwareGl} />

      <StudioStage maxAniso={maxAniso} anySelected={selectedId !== null} />

      <ClothingRail spanWidth={spanWidth} wallZ={WALL_Z} maxAniso={maxAniso} />

      {products.map((product, index) => {
        const railX = startX + index * RAIL_SPACING;
        const colorIdx = colorSelections[product.id] ?? product.defaultColorIndex;
        const activeColorHex = product.colors[colorIdx]?.hex ?? '#F3F1EC';

        return (
          <GarmentItem
            key={product.id}
            product={product}
            index={index}
            railX={railX}
            activeColorHex={activeColorHex}
            isSelected={selectedId === product.id}
            anySelected={selectedId !== null}
            onHover={onHoverProduct}
            onSelect={onSelectProduct}
            didDragRef={didDragRef}
            spinTargetRef={spinTargetRef}
            zoomTargetRef={zoomTargetRef}
            maxAniso={maxAniso}
          />
        );
      })}
    </>
  );
}

export function ShowroomCanvas(props: ShowroomCanvasProps) {
  const { products, selectedId } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);

  const maxScroll = Math.max(0, ((products.length - 1) * RAIL_SPACING) / 2 - 0.85);
  const railScrollTargetRef = useRef(0);
  const spinTargetRef = useRef(0);
  const zoomTargetRef = useRef(1);
  const dragRef = useRef({ active: false, lastX: 0, totalDist: 0 });
  const didDragRef = useRef(false);
  const pinchDistRef = useRef<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragRef.current = { active: true, lastX: e.clientX, totalDist: 0 };
      didDragRef.current = false;
      document.body.style.cursor = 'grabbing';
    };

    const onMove = (e: PointerEvent) => {
      const ds = dragRef.current;
      if (!ds.active) return;
      const dx = e.clientX - ds.lastX;
      ds.lastX = e.clientX;
      ds.totalDist += Math.abs(dx);
      if (ds.totalDist > 6) didDragRef.current = true;

      if (selectedId) {
        spinTargetRef.current += dx * 0.011;
      } else {
        railScrollTargetRef.current = THREE.MathUtils.clamp(
          railScrollTargetRef.current - dx * 0.0065,
          -maxScroll,
          maxScroll
        );
      }
    };

    const onUp = () => {
      if (!dragRef.current.active) return;
      dragRef.current.active = false;
      document.body.style.cursor = 'grab';
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 45);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (selectedId) {
        zoomTargetRef.current = THREE.MathUtils.clamp(
          zoomTargetRef.current - e.deltaY * 0.0012,
          0.75,
          1.65
        );
      } else {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        railScrollTargetRef.current = THREE.MathUtils.clamp(
          railScrollTargetRef.current + delta * 0.0032,
          -maxScroll,
          maxScroll
        );
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (selectedId && e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (pinchDistRef.current !== null) {
          zoomTargetRef.current = THREE.MathUtils.clamp(
            zoomTargetRef.current + (dist - pinchDistRef.current) * 0.004,
            0.75,
            1.65
          );
        }
        pinchDistRef.current = dist;
      }
    };
    const onTouchEnd = () => {
      pinchDistRef.current = null;
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd);

    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [selectedId, maxScroll]);

  if (contextLost) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#F4F3EF] px-6 text-center">
        <p className="font-display text-3xl text-[#141413] mb-3">Showroom Display Interrupted</p>
        <button
          onClick={() => window.location.reload()}
          className="px-6 py-2.5 text-sm bg-[#1F4268] text-white"
        >
          Reload Showroom
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full select-none cursor-grab active:cursor-grabbing"
      style={{ touchAction: 'none' }}
    >
      <Canvas
        shadows={!isSoftwareGl}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        camera={{ fov: 35, near: 0.1, far: 40, position: [0, 1.38, 5.15] }}
        gl={{
          antialias: !isSoftwareGl,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          const canvas = gl.domElement;
          canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener('webglcontextrestored', () => setContextLost(false));
        }}
      >
        <ShowroomSceneContent
          {...props}
          railScrollTargetRef={railScrollTargetRef}
          spinTargetRef={spinTargetRef}
          zoomTargetRef={zoomTargetRef}
          didDragRef={didDragRef}
          isSoftwareGl={isSoftwareGl}
        />
      </Canvas>
    </div>
  );
}
