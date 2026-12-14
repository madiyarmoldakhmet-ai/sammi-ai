import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import { GarmentModelPreview, type PreviewAngle } from './GarmentModelPreview';
import {
  buildShrinkwrappedGarment,
  poseAndExtractBodyEnvelope,
  type BodyEnvelope,
} from './garmentMeshBuilder';

export type ViewDirectionIndex = 0 | 1 | 2 | 3; // 0: Front, 1: Right, 2: Back, 3: Left
export type BodyType = 'female' | 'male' | 'neutral';

const DIRECTION_LABELS: readonly string[] = [
  'Спереди (0°)',
  'Справа (90°)',
  'Сзади (180°)',
  'Слева (270°)',
];

const BODY_TYPE_LABELS: Record<BodyType, string> = {
  female: 'Женский',
  male: 'Мужской',
  neutral: 'Нейтральный',
};

interface Props {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  directionIndex: ViewDirectionIndex;
  onRotateClockwise: () => void;
  bodyType?: BodyType;
  heightCm?: number;
  weightKg?: number;
}

function computeBodyScale(bodyType: BodyType, heightCm: number, weightKg: number): THREE.Vector3 {
  const safeH = THREE.MathUtils.clamp(heightCm || 168, 145, 205);
  const safeW = THREE.MathUtils.clamp(weightKg || 56, 40, 130);
  const heightScale = THREE.MathUtils.clamp(safeH / 170, 0.85, 1.2);
  const hMeters = safeH / 100;
  const bmi = safeW / (hMeters * hMeters);
  const weightFactor = THREE.MathUtils.clamp(1 + (bmi - 20.5) * 0.022, 0.84, 1.28);

  const genderX = bodyType === 'male' ? 1.07 : bodyType === 'female' ? 0.94 : 1.0;
  const genderZ = bodyType === 'male' ? 1.03 : bodyType === 'female' ? 0.96 : 1.0;

  return new THREE.Vector3(weightFactor * genderX, heightScale, weightFactor * genderZ);
}

function buildFloorShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(18, 18, 22, 0.24)');
    grad.addColorStop(0.55, 'rgba(18, 18, 22, 0.09)');
    grad.addColorStop(1, 'rgba(18, 18, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material?.dispose();
    }
  });
}

export function ThreeGarmentViewer({
  garmentType,
  fabric,
  details,
  directionIndex,
  onRotateClockwise,
  bodyType = 'female',
  heightCm = 168,
  weightKg = 56,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pivotRef = useRef<THREE.Group | null>(null);
  const figureRootRef = useRef<THREE.Group | null>(null);
  const garmentHolderRef = useRef<THREE.Group | null>(null);
  const targetRotRef = useRef<number>(0);
  const currentRotRef = useRef<number>(0);
  const targetScaleRef = useRef<THREE.Vector3>(computeBodyScale(bodyType, heightCm, weightKg));
  const dragStateRef = useRef<{ active: boolean; startX: number; lastX: number; moved: boolean }>({
    active: false,
    startX: 0,
    lastX: 0,
    moved: false,
  });

  const [webglFailed, setWebglFailed] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [bodyEnvelope, setBodyEnvelope] = useState<BodyEnvelope | null>(null);

  useEffect(() => {
    const desired = -(directionIndex * (Math.PI / 2));
    let next = desired;
    while (next > currentRotRef.current + 0.01) {
      next -= Math.PI * 2;
    }
    targetRotRef.current = next;
  }, [directionIndex]);

  useEffect(() => {
    targetScaleRef.current.copy(computeBodyScale(bodyType, heightCm, weightKg));
  }, [bodyType, heightCm, weightKg]);

  useEffect(() => {
    if (viewMode !== '3d' || webglFailed) return;
    const host = containerRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
      } catch {
        setWebglFailed(true);
        return;
      }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();

    // Real Blender-grade Softbox IBL Studio Environment (zero external HDRI network cost!)
    let pmremTarget: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      pmremTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = pmremTarget.texture;
      scene.environmentIntensity = 0.65;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      // Fallback gracefully if PMREM is unavailable on an older WebGL driver
    }

    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 30);
    camera.position.set(0, 0.96, 3.55);
    camera.lookAt(0, 0.88, 0);

    // Three-point studio softbox lighting complementing IBL
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe2dfd8, 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.15);
    keyLight.position.set(2.4, 3.6, 2.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xede9fe, 0.45);
    fillLight.position.set(-2.6, 1.8, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.72);
    rimLight.position.set(0, 2.5, -3.2);
    scene.add(rimLight);

    // Subtle soft floor shadow disc & minimalist studio turntable
    const shadowTex = buildFloorShadowTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.60, 48),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.002, 0);
    scene.add(shadowDisc);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.57, 0.022, 56),
      new THREE.MeshStandardMaterial({ color: 0xefede8, roughness: 0.88 }),
    );
    pedestal.position.set(0, -0.014, 0);
    scene.add(pedestal);

    const pivot = new THREE.Group();
    const figureRoot = new THREE.Group();
    figureRoot.scale.copy(targetScaleRef.current);

    const bodyHolder = new THREE.Group();
    figureRoot.add(bodyHolder);

    const garmentHolder = new THREE.Group();
    figureRoot.add(garmentHolder);

    pivot.add(figureRoot);
    scene.add(pivot);

    pivotRef.current = pivot;
    figureRootRef.current = figureRoot;
    garmentHolderRef.current = garmentHolder;

    let cancelled = false;
    // Matte studio clay mannequin material (like howheight.com / CLO3D)
    const glbMannequinMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9d5ce,
      roughness: 0.54,
      metalness: 0.02,
      clearcoat: 0.06,
      clearcoatRoughness: 0.65,
    });
    const glbJointMat = new THREE.MeshPhysicalMaterial({
      color: 0xc2beb6,
      roughness: 0.62,
      metalness: 0.04,
    });

    const loader = new GLTFLoader();
    loader.load(
      '/models/xbot.glb',
      (gltf) => {
        if (cancelled) return;
        const model = gltf.scene;
        model.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            const name = (node.name || '').toLowerCase();
            node.material = name.includes('joint') ? glbJointMat : glbMannequinMat;
          }
        });

        // Pose xbot.glb into clean symmetric fashion A-pose & bake exact shrinkwrap surface envelope
        const env = poseAndExtractBodyEnvelope(model);
        bodyHolder.add(model);
        setBodyEnvelope(env);
      },
      undefined,
      () => {
        setWebglFailed(true);
      },
    );

    const resize = () => {
      const w = Math.max(240, host.clientWidth);
      const h = Math.max(360, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer!.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const diff = targetRotRef.current - currentRotRef.current;
      if (Math.abs(diff) > 0.001) {
        currentRotRef.current += diff * 0.16;
      } else {
        currentRotRef.current = targetRotRef.current;
      }
      pivot.rotation.y = currentRotRef.current;
      figureRoot.scale.lerp(targetScaleRef.current, 0.16);
      renderer!.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer!.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposeGroup(bodyHolder);
      glbMannequinMat.dispose();
      glbJointMat.dispose();
      shadowTex.dispose();
      pmremTarget?.dispose();
      renderer!.dispose();
      pivotRef.current = null;
      figureRootRef.current = null;
      garmentHolderRef.current = null;
      setBodyEnvelope(null);
    };
  }, [viewMode, webglFailed]);

  // Rebuild Blender-grade shrinkwrapped garment whenever garment/fabric/details or baked envelope updates
  useEffect(() => {
    const holder = garmentHolderRef.current;
    if (!holder || !bodyEnvelope) return;

    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }

    const { group, textures } = buildShrinkwrappedGarment(garmentType, fabric, details, bodyEnvelope);
    holder.add(group);

    return () => {
      disposeGroup(group);
      textures.forEach((t) => t.dispose());
    };
  }, [garmentType, fabric, details, bodyEnvelope, viewMode, webglFailed]);

  const fallbackAngle: PreviewAngle =
    directionIndex === 0 ? 'front' : directionIndex === 2 ? 'back' : 'side';
  const use2d = webglFailed || viewMode === '2d';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current = { active: true, startX: e.clientX, lastX: e.clientX, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active) return;
    const dx = e.clientX - d.lastX;
    d.lastX = e.clientX;
    if (Math.abs(e.clientX - d.startX) > 6) {
      d.moved = true;
    }
    if (d.moved) {
      targetRotRef.current += dx * 0.012;
      currentRotRef.current += dx * 0.012;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active) return;
    d.active = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (!d.moved) {
      onRotateClockwise();
    }
  };

  return (
    <div className="relative flex h-full min-h-[380px] flex-col items-center justify-between overflow-hidden border border-gray-200 bg-gradient-to-b from-[#FAF9F6] via-[#F6F5F1] to-[#ECEAE4]">
      <div className="z-10 flex w-full flex-wrap items-center justify-between gap-2 border-b border-gray-200/70 bg-paper/90 px-3 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="border border-gray-200 bg-milk px-2.5 py-1 text-xs font-semibold text-ink">
            {DIRECTION_LABELS[directionIndex]}
          </span>
          <span className="inline-flex items-center gap-1.5 border border-gray-200 bg-milk px-2.5 py-1 text-xs text-gray-800">
            <span
              className="h-2.5 w-2.5 rounded-full border border-gray-300"
              style={{ backgroundColor: fabric.hex }}
            />
            {fabric.name}
          </span>
          <span className="hidden border border-gray-200 bg-milk px-2.5 py-1 text-[11px] text-gray-600 sm:inline">
            {BODY_TYPE_LABELS[bodyType]} · {heightCm} см · {weightKg} кг
            {bodyEnvelope && !use2d ? ' · 3D Mesh' : ''}
          </span>
        </div>

        {!webglFailed ? (
          <div className="flex border border-gray-200 bg-milk text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1 ${viewMode === '3d' ? 'bg-ink text-paper' : 'text-gray-600'}`}
            >
              3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1 ${viewMode === '2d' ? 'bg-ink text-paper' : 'text-gray-600'}`}
            >
              2D
            </button>
          </div>
        ) : null}
      </div>

      {use2d ? (
        <div
          key="view-2d"
          onClick={onRotateClockwise}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onRotateClockwise();
            }
          }}
          style={{ touchAction: 'manipulation' }}
          className="w-full cursor-pointer"
        >
          <GarmentModelPreview
            garmentType={garmentType}
            fabric={fabric}
            details={details}
            angle={fallbackAngle}
            bodyType={bodyType}
            heightCm={heightCm}
            weightKg={weightKg}
            hideBadges
          />
        </div>
      ) : (
        <div
          key="view-3d"
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onRotateClockwise();
            }
          }}
          style={{ touchAction: 'pan-y' }}
          aria-label="Потяните для вращения на 360° или нажмите для поворота на 90° по часовой стрелке"
          className="h-[380px] w-full cursor-grab active:cursor-grabbing sm:h-[480px]"
        />
      )}

      <div className="z-10 flex w-full items-center justify-between border-t border-gray-200/80 bg-paper/90 px-4 py-2.5 backdrop-blur-sm">
        <span className="text-[11px] text-gray-600">
          Вращайте свайпом на 360° или нажмите для шага 90°
        </span>
        <button
          type="button"
          onClick={onRotateClockwise}
          className="inline-flex items-center gap-2 border border-ink bg-paper px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-paper"
        >
          <span aria-hidden="true">↻</span>
          <span>Повернуть (90°)</span>
        </button>
      </div>
    </div>
  );
}
