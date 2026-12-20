import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  CreateGarmentDetails,
  CreateGarmentType,
  FabricItem,
  PlacedGarmentDetail,
} from '@/features/platform/types';
import {
  getClothPhysicsProfile,
  type VerletClothSimulation,
} from './clothPhysics';
import {
  fetchRenderStatus,
  generatePhotorealisticLookbook,
  type RenderStatus,
} from './createRenderClient';
import { buildPlacedDetailMesh } from './detailMeshes';
import {
  applyOrganicHumanMorphs,
  buildShrinkwrappedGarment,
  extractOrganicHumanEnvelope,
  type BodyEnvelope,
} from './garmentMeshBuilder';
import { buildHumanAccessories } from './humanAccessories';
import { Software3DRenderer } from './software3DRenderer';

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

export interface SurfaceHitPoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

interface Props {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  directionIndex: ViewDirectionIndex;
  onRotateClockwise: () => void;
  bodyType?: BodyType;
  heightCm?: number;
  weightKg?: number;
  userPrompt?: string;
  referenceImageUrl?: string | null;
  /** Placed 3D detail accessories attached to the garment */
  placedDetails?: PlacedGarmentDetail[];
  /** Active draggable detail currently being positioned before pressing "Поставить" */
  draftDetail?: PlacedGarmentDetail | null;
  /** Callback when user drags the active draft detail over the 3D garment mesh */
  onMoveDraftDetail?: (hit: SurfaceHitPoint) => void;
  /** When provided, renders the green "Детали" button inside the top-right corner of the 3D canvas */
  onOpenDetails?: () => void;
  /** True inside the Full-Screen Detail Placement Studio */
  fullScreen?: boolean;
}

function computeBodyScale(bodyType: BodyType, heightCm: number, weightKg: number): THREE.Vector3 {
  const safeH = THREE.MathUtils.clamp(heightCm || 168, 145, 205);
  const safeW = THREE.MathUtils.clamp(weightKg || 56, 40, 130);
  const heightScale = THREE.MathUtils.clamp(safeH / 170, 0.85, 1.2);
  const hMeters = safeH / 100;
  const bmi = safeW / (hMeters * hMeters);
  const refBmi = bodyType === 'male' ? 23.0 : bodyType === 'female' ? 20.5 : 21.8;
  // Subtle lateral complement on top of real anatomical GPU morph targets (female / male / heavy / slim)
  const wX = THREE.MathUtils.clamp(1 + (bmi - refBmi) * 0.012, 0.90, 1.18);
  const wZ = THREE.MathUtils.clamp(1 + (bmi - refBmi) * 0.010, 0.92, 1.16);
  return new THREE.Vector3(wX, heightScale, wZ);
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
  userPrompt,
  referenceImageUrl,
  placedDetails = [],
  draftDetail = null,
  onMoveDraftDetail,
  onOpenDetails,
  fullScreen = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pivotRef = useRef<THREE.Group | null>(null);
  const figureRootRef = useRef<THREE.Group | null>(null);
  const accessoriesHolderRef = useRef<THREE.Group | null>(null);
  const garmentHolderRef = useRef<THREE.Group | null>(null);
  const detailsHolderRef = useRef<THREE.Group | null>(null);
  const humanMeshRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const clothSimsRef = useRef<VerletClothSimulation[]>([]);
  const targetRotRef = useRef<number>(0);
  const currentRotRef = useRef<number>(0);
  const targetScaleRef = useRef<THREE.Vector3>(computeBodyScale(bodyType, heightCm, weightKg));
  const softLastMoveRef = useRef<number>(0);
  const softHdDoneRef = useRef<boolean>(false);
  const dragStateRef = useRef<{
    active: boolean;
    mode: 'orbit' | 'place';
    startX: number;
    lastX: number;
    moved: boolean;
  }>({
    active: false,
    mode: 'orbit',
    startX: 0,
    lastX: 0,
    moved: false,
  });

  const [renderEngine, setRenderEngine] = useState<'webgl' | 'software'>('webgl');
  const [viewMode, setViewMode] = useState<'3d' | 'photo'>('3d');
  const [bodyEnvelope, setBodyEnvelope] = useState<BodyEnvelope | null>(null);
  const physicsProfile = useMemo(
    () => getClothPhysicsProfile(fabric.materialType, fabric.texturePattern, fabric.weightGsm),
    [fabric.materialType, fabric.texturePattern, fabric.weightGsm],
  );

  // Photorealistic AI Lookbook state
  const [renderStatus, setRenderStatus] = useState<RenderStatus>({
    configured: true,
    provider: 'flux_space',
    mode: 'server',
  });
  const [aiPhotoUrl, setAiPhotoUrl] = useState<string | null>(null);
  const [aiPhotoMeta, setAiPhotoMeta] = useState<{ model: string; angleLabel: string } | null>(null);
  const [aiPhotoBusy, setAiPhotoBusy] = useState(false);
  const [aiPhotoError, setAiPhotoError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchRenderStatus().then((st) => {
      if (alive) setRenderStatus(st);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const desired = -(directionIndex * (Math.PI / 2));
    let next = desired;
    while (next > currentRotRef.current + 0.01) {
      next -= Math.PI * 2;
    }
    targetRotRef.current = next;
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;
  }, [directionIndex]);

  useEffect(() => {
    targetScaleRef.current.copy(computeBodyScale(bodyType, heightCm, weightKg));
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;
    const hm = humanMeshRef.current;
    if (hm) {
      applyOrganicHumanMorphs(hm, bodyType, heightCm, weightKg);
      setBodyEnvelope(extractOrganicHumanEnvelope(hm, bodyType));
    }
  }, [bodyType, heightCm, weightKg]);

  useEffect(() => {
    if (viewMode !== '3d') return;
    const host = containerRef.current;
    if (!host) return;

    type ActiveRenderer = THREE.WebGLRenderer | Software3DRenderer;
    let webglRenderer: THREE.WebGLRenderer | null = null;
    let renderer: ActiveRenderer;

    if (renderEngine === 'webgl') {
      try {
        webglRenderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        try {
          webglRenderer = new THREE.WebGLRenderer({
            antialias: false,
            alpha: true,
            failIfMajorPerformanceCaveat: false,
          });
        } catch {
          webglRenderer = null;
        }
      }
    }

    if (webglRenderer) {
      webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
      webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      webglRenderer.toneMappingExposure = 1.05;
      webglRenderer.shadowMap.enabled = false;
      renderer = webglRenderer;
    } else {
      if (renderEngine === 'webgl') {
        setRenderEngine('software');
        return;
      }
      renderer = new Software3DRenderer();
    }

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setRenderEngine('software');
    };
    if (webglRenderer) {
      webglRenderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    }

    const scene = new THREE.Scene();

    let pmremTarget: THREE.WebGLRenderTarget | null = null;
    if (webglRenderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(webglRenderer);
        const roomEnv = new RoomEnvironment();
        pmremTarget = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = pmremTarget.texture;
        scene.environmentIntensity = 0.68;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        // Fallback gracefully if PMREM is unavailable
      }
    }

    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 30);
    camera.position.set(0, 0.96, fullScreen ? 3.25 : 3.55);
    camera.lookAt(0, 0.88, 0);
    cameraRef.current = camera;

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

    const accessoriesHolder = new THREE.Group();
    figureRoot.add(accessoriesHolder);

    const garmentHolder = new THREE.Group();
    figureRoot.add(garmentHolder);

    const detailsHolder = new THREE.Group();
    figureRoot.add(detailsHolder);

    pivot.add(figureRoot);
    scene.add(pivot);

    pivotRef.current = pivot;
    figureRootRef.current = figureRoot;
    accessoriesHolderRef.current = accessoriesHolder;
    garmentHolderRef.current = garmentHolder;
    detailsHolderRef.current = detailsHolder;

    let cancelled = false;
    const organicMannequinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, // Multiplies with COLOR_0 realistic warm skin, eyes, brows & natural lips
      vertexColors: true,
      roughness: 0.52,
      metalness: 0.0,
      sheen: 0.22,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xfff1e6),
      clearcoat: 0.06,
      clearcoatRoughness: 0.62,
    });

    const loader = new GLTFLoader();
    loader.load(
      '/models/sammi-human.glb?v=2',
      (gltf) => {
        if (cancelled) return;
        const model = gltf.scene;
        let primaryHumanMesh: THREE.Mesh | null = null;
        model.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            const hasVertexColors = Boolean(node.geometry?.getAttribute('color'));
            organicMannequinMat.vertexColors = hasVertexColors;
            organicMannequinMat.color.setHex(hasVertexColors ? 0xffffff : 0xe4c6b0);
            organicMannequinMat.needsUpdate = true;
            node.material = organicMannequinMat;
            if (!primaryHumanMesh) primaryHumanMesh = node;
          }
        });

        bodyHolder.add(model);
        if (primaryHumanMesh) {
          humanMeshRef.current = primaryHumanMesh;
          applyOrganicHumanMorphs(primaryHumanMesh, bodyType, heightCm, weightKg);
          const env = extractOrganicHumanEnvelope(primaryHumanMesh, bodyType);
          setBodyEnvelope(env);
        }
      },
      undefined,
      () => {
        // Retry once with absolute origin if relative path failed
        if (!cancelled) {
          setRenderEngine('software');
        }
      },
    );

    const resize = () => {
      const w = Math.max(240, host.clientWidth);
      const h = Math.max(300, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      softLastMoveRef.current = performance.now();
      softHdDoneRef.current = false;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let rafId = 0;
    let prevTime = performance.now();
    let lastSoftRender = 0;
    let prevRot = currentRotRef.current;
    const isSoftwareMode = !webglRenderer;
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const now = performance.now();

      const diff = targetRotRef.current - currentRotRef.current;
      const scaleDiff = figureRoot.scale.distanceTo(targetScaleRef.current);
      const isActivelyMoving = Math.abs(diff) > 0.0015 || scaleDiff > 0.002 || dragStateRef.current.active;

      if (isActivelyMoving) {
        softLastMoveRef.current = now;
        softHdDoneRef.current = false;
      }

      if (isSoftwareMode) {
        const settled = !isActivelyMoving && now - softLastMoveRef.current >= 260;
        if (settled && softHdDoneRef.current) {
          return;
        }
        if (!settled && now - lastSoftRender < 32) {
          return;
        }
        lastSoftRender = now;
      }

      const dt = Math.max(0.004, Math.min(0.04, (now - prevTime) / 1000));
      prevTime = now;

      if (Math.abs(diff) > 0.001) {
        currentRotRef.current += diff * 0.16;
      } else {
        currentRotRef.current = targetRotRef.current;
      }

      const angularVelY = (currentRotRef.current - prevRot) / dt;
      prevRot = currentRotRef.current;

      pivot.rotation.y = currentRotRef.current;
      figureRoot.scale.lerp(targetScaleRef.current, 0.18);

      const sims = clothSimsRef.current;
      for (let i = 0; i < sims.length; i++) {
        sims[i]!.step(dt, angularVelY);
      }

      if (renderer instanceof Software3DRenderer) {
        const settled = !isActivelyMoving && now - softLastMoveRef.current >= 260;
        renderer.render(scene, camera, settled);
        if (settled) {
          softHdDoneRef.current = true;
        }
      } else {
        renderer.render(scene, camera);
      }
    };
    animate();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      if (webglRenderer) {
        webglRenderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      }
      clothSimsRef.current = [];
      disposeGroup(bodyHolder);
      disposeGroup(accessoriesHolder);
      disposeGroup(detailsHolder);
      organicMannequinMat.dispose();
      shadowTex.dispose();
      pmremTarget?.dispose();
      renderer.dispose();
      cameraRef.current = null;
      pivotRef.current = null;
      figureRootRef.current = null;
      accessoriesHolderRef.current = null;
      garmentHolderRef.current = null;
      detailsHolderRef.current = null;
      humanMeshRef.current = null;
      setBodyEnvelope(null);
    };
  }, [viewMode, renderEngine, fullScreen]);

  // Build live-fitted 3D editorial hair & minimalist studio shoes on the morphed human figure
  useEffect(() => {
    const holder = accessoriesHolderRef.current;
    const hm = humanMeshRef.current;
    if (!holder || !hm || !bodyEnvelope) return;

    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }

    const { group, textures } = buildHumanAccessories(hm, bodyType);
    holder.add(group);
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;

    return () => {
      disposeGroup(group);
      textures.forEach((t) => t.dispose());
    };
  }, [bodyType, bodyEnvelope, viewMode, renderEngine, fullScreen]);

  // Rebuild shrinkwrapped garment & live Verlet cloth simulation
  useEffect(() => {
    const holder = garmentHolderRef.current;
    if (!holder || !bodyEnvelope) return;

    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }

    const { group, textures, clothSims } = buildShrinkwrappedGarment(
      garmentType,
      fabric,
      details,
      bodyEnvelope,
    );
    holder.add(group);
    clothSimsRef.current = clothSims;
    clothSims.forEach((s) => s.triggerWindGust(0.35));
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;

    return () => {
      clothSimsRef.current = [];
      disposeGroup(group);
      textures.forEach((t) => t.dispose());
    };
  }, [garmentType, fabric, details, bodyEnvelope, viewMode, renderEngine, fullScreen]);

  // Render all placed 3D details + active draggable draft detail directly onto the garment!
  useEffect(() => {
    const holder = detailsHolderRef.current;
    if (!holder) return;

    while (holder.children.length > 0) {
      const child = holder.children[0]!;
      holder.remove(child);
      disposeGroup(child);
    }

    for (const item of placedDetails) {
      holder.add(buildPlacedDetailMesh(item, fabric.hex, false));
    }
    if (draftDetail) {
      holder.add(buildPlacedDetailMesh(draftDetail, fabric.hex, true));
    }
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;

    return () => {
      while (holder.children.length > 0) {
        const child = holder.children[0]!;
        holder.remove(child);
        disposeGroup(child);
      }
    };
  }, [placedDetails, draftDetail, fabric.hex, viewMode, renderEngine, fullScreen, bodyEnvelope]);

  // Raycast pointer onto the live 3D garment mesh and return figureRoot-local surface point + normal
  const raycastGarmentSurface = (clientX: number, clientY: number): SurfaceHitPoint | null => {
    const host = containerRef.current;
    const camera = cameraRef.current;
    const garmentHolder = garmentHolderRef.current;
    const figureRoot = figureRootRef.current;
    if (!host || !camera || !garmentHolder || !figureRoot) return null;

    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );

    const raycaster = raycasterRef.current;
    raycaster.setFromCamera(ndc, camera);
    garmentHolder.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(garmentHolder.children, true);
    if (hits.length === 0) return null;

    const hit = hits[0]!;
    const invFig = figureRoot.matrixWorld.clone().invert();
    const localPoint = hit.point.clone().applyMatrix4(invFig);

    // Compute world normal, then transform into figureRoot local space
    let localNormal = new THREE.Vector3(0, 0, 1);
    if (hit.face) {
      const worldNormal = hit.face.normal
        .clone()
        .transformDirection(hit.object.matrixWorld)
        .normalize();
      localNormal = worldNormal.transformDirection(invFig).normalize();
    } else {
      localNormal.set(localPoint.x, 0, localPoint.z).normalize();
    }

    // Ensure normal faces outward from body spine axis
    const radial = new THREE.Vector3(localPoint.x, 0, localPoint.z);
    if (radial.lengthSq() > 0.0001 && localNormal.dot(radial) < 0) {
      localNormal.negate();
    }

    return {
      x: localPoint.x,
      y: localPoint.y,
      z: localPoint.z,
      nx: localNormal.x,
      ny: localNormal.y,
      nz: localNormal.z,
    };
  };

  const handleWindGust = () => {
    clothSimsRef.current.forEach((s) => s.triggerWindGust(1.4));
    softLastMoveRef.current = performance.now() + 900;
    softHdDoneRef.current = false;
  };

  const handleGenerateAiPhoto = async () => {
    setAiPhotoError(null);
    setAiPhotoBusy(true);
    try {
      const res = await generatePhotorealisticLookbook({
        garmentType,
        fabric,
        details,
        bodyType,
        heightCm,
        weightKg,
        directionIndex,
        userPrompt,
        referenceImageDataUrl: referenceImageUrl,
      });
      setAiPhotoUrl(res.imageDataUrl);
      setAiPhotoMeta({ model: res.model, angleLabel: DIRECTION_LABELS[directionIndex] ?? 'Спереди' });
    } catch (err) {
      setAiPhotoError(err instanceof Error ? err.message : 'Не удалось сгенерировать фото.');
    } finally {
      setAiPhotoBusy(false);
    }
  };

  const effectiveMode = viewMode;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draftDetail && onMoveDraftDetail) {
      const hit = raycastGarmentSurface(e.clientX, e.clientY);
      if (hit) {
        dragStateRef.current = { active: true, mode: 'place', startX: e.clientX, lastX: e.clientX, moved: true };
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onMoveDraftDetail(hit);
        return;
      }
    }
    dragStateRef.current = { active: true, mode: 'orbit', startX: e.clientX, lastX: e.clientX, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active) return;

    if (d.mode === 'place' && draftDetail && onMoveDraftDetail) {
      const hit = raycastGarmentSurface(e.clientX, e.clientY);
      if (hit) onMoveDraftDetail(hit);
      return;
    }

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
    if (d.mode === 'orbit' && !d.moved && !draftDetail) {
      onRotateClockwise();
    }
  };

  return (
    <div
      className={`relative flex flex-col items-center justify-between overflow-hidden border border-gray-200 bg-gradient-to-b from-[#FAF9F6] via-[#F6F5F1] to-[#ECEAE4] ${
        fullScreen ? 'h-full min-h-0 flex-1 border-0' : 'h-full min-h-[380px]'
      }`}
    >
      {/* Top viewer strip (hidden in fullScreen where the Studio renders its own Undo/Redo top bar) */}
      {!fullScreen ? (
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
            {details.pattern !== 'solid' ? (
              <span className="border border-brand-500/40 bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700">
                {details.pattern === 'rhinestones'
                  ? '✨ Стразы 3D'
                  : details.pattern === 'floral'
                    ? '🌸 В цветы'
                    : details.pattern === 'plaid'
                      ? 'Клетка'
                      : details.pattern === 'polka_dot'
                        ? 'Горошек'
                        : details.pattern === 'leopard'
                          ? 'Леопард'
                          : details.pattern === 'minimal_stripe'
                            ? 'Полоска'
                            : details.pattern === 'geometric'
                              ? 'Геометрия'
                              : 'Монограмма'}
              </span>
            ) : null}
            {details.laceZones && details.laceZones.length > 0 ? (
              <span className="border border-pink-400/50 bg-pink-50 px-2 py-1 text-[11px] font-semibold text-pink-700">
                Кружево: {details.laceZones.map((z) => (z === 'hem' ? 'низ' : z === 'sleeves' ? 'рукава' : 'ключицы')).join(' · ')}
              </span>
            ) : null}
            <span className="hidden border border-gray-200 bg-milk px-2.5 py-1 text-[11px] text-gray-600 sm:inline">
              {BODY_TYPE_LABELS[bodyType]} · {heightCm} см · {weightKg} кг
              {bodyEnvelope && effectiveMode === '3d' ? ' · Verlet 3D' : ''}
            </span>
          </div>

          <div className="flex border border-gray-200 bg-milk text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1.5 transition-colors ${
                effectiveMode === '3d' ? 'bg-ink text-paper' : 'text-gray-600 hover:text-ink'
              }`}
            >
              3D Физика
            </button>
            <button
              type="button"
              onClick={() => setViewMode('photo')}
              className={`px-2.5 py-1.5 transition-colors ${
                effectiveMode === 'photo'
                  ? 'bg-brand-500 text-paper'
                  : 'text-brand-600 hover:bg-brand-50'
              }`}
            >
              ✨ AI Фото
            </button>
          </div>
        </div>
      ) : null}

      {effectiveMode === 'photo' && !fullScreen ? (
        <div key="view-photo" className="flex min-h-[380px] w-full flex-col items-center justify-center p-5 sm:min-h-[480px]">
          {aiPhotoUrl ? (
            <div className="flex w-full max-w-sm flex-col items-center gap-3">
              <div className="relative w-full overflow-hidden border border-gray-200 bg-paper shadow-sm">
                <img
                  src={aiPhotoUrl}
                  alt="Фотореалистичный AI-рендер дизайна на живой модели"
                  className="aspect-[3/4] w-full object-cover"
                />
                {aiPhotoMeta ? (
                  <span className="absolute bottom-2.5 left-2.5 bg-ink/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-paper">
                    {aiPhotoMeta.model} · {aiPhotoMeta.angleLabel}
                  </span>
                ) : null}
              </div>
              <div className="flex w-full gap-2">
                <button
                  type="button"
                  disabled={aiPhotoBusy}
                  onClick={() => void handleGenerateAiPhoto()}
                  className="flex-1 bg-brand-500 px-3 py-2 text-xs font-semibold text-paper hover:bg-brand-600 disabled:opacity-50"
                >
                  {aiPhotoBusy ? 'Генерация фото…' : `Перерендерить (${DIRECTION_LABELS[directionIndex]})`}
                </button>
                <a
                  href={aiPhotoUrl}
                  download={`sammi-${garmentType}-${directionIndex}.jpg`}
                  className="border border-gray-300 bg-paper px-3 py-2 text-xs font-semibold text-ink hover:border-ink"
                >
                  Скачать
                </a>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-md space-y-4 border border-gray-200 bg-paper p-5 text-left">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-500">
                  AI Lookbook · Фотореалистичная примерка
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold text-ink">
                  Рендер на живой модели
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  Генерирует настоящее студийное фото с реальными складками ткани, светом и посадкой по вашим
                  выбранным параметрам ({BODY_TYPE_LABELS[bodyType]}, {heightCm} см / {weightKg} кг, {fabric.name}, ракурс {DIRECTION_LABELS[directionIndex]}).
                </p>
              </div>

              {aiPhotoError ? (
                <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {aiPhotoError}
                </div>
              ) : null}

              <div className="space-y-2.5 border-t border-gray-100 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-700">
                    ● AI-студия готова ({renderStatus.provider === 'fal' ? 'FLUX Pro' : 'FLUX.1'})
                  </span>
                  <span className="text-[11px] text-gray-500">Без ключей и регистрации</span>
                </div>
                <button
                  type="button"
                  disabled={aiPhotoBusy}
                  onClick={() => void handleGenerateAiPhoto()}
                  className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:bg-brand-600 disabled:opacity-50"
                >
                  {aiPhotoBusy ? 'Создаём студийное фото (5–15 сек)…' : '✨ Сгенерировать фото на живой модели'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={`relative w-full ${fullScreen ? 'min-h-0 flex-1' : 'h-[380px] sm:h-[480px]'}`}>
          <div
            key={`view-3d-${renderEngine}`}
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
            style={{ touchAction: draftDetail ? 'none' : 'pan-y' }}
            aria-label={
              draftDetail
                ? 'Перетаскивайте деталь по одежде, затем нажмите «Поставить»'
                : 'Потяните для вращения на 360° с физикой ткани или нажмите для поворота на 90°'
            }
            className={`h-full w-full ${draftDetail ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
          />

          {/* GREEN "Детали" button placed directly in the top-right corner of the 3D canvas (per founder sketch!) */}
          {onOpenDetails && !fullScreen ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails();
              }}
              className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-md transition-colors hover:bg-emerald-700 sm:px-5 sm:py-2.5 sm:text-sm"
            >
              <span>Детали</span>
              {placedDetails.length > 0 ? (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
                  {placedDetails.length}
                </span>
              ) : null}
            </button>
          ) : null}

          {/* Helper pill during live full-screen drag-and-place */}
          {fullScreen && draftDetail ? (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 border border-brand-500/40 bg-paper/95 px-3.5 py-1.5 text-center text-xs font-medium text-ink shadow-sm backdrop-blur-sm">
              Тяните <strong>«{draftDetail.label}»</strong> пальцем по изделию и нажмите <strong>«Поставить»</strong>
            </div>
          ) : null}
        </div>
      )}

      {!fullScreen ? (
        <div className="z-10 flex w-full flex-wrap items-center justify-between gap-2 border-t border-gray-200/80 bg-paper/90 px-3 py-2.5 backdrop-blur-sm">
          <span className="text-[11px] text-gray-600">
            {effectiveMode === '3d'
              ? `Физика ткани: ${physicsProfile.label} · вращайте 360°`
              : 'Меняйте ракурс (90°) и перерендеривайте фото с любой стороны'}
          </span>
          <div className="flex items-center gap-1.5">
            {effectiveMode === '3d' ? (
              <button
                type="button"
                onClick={handleWindGust}
                className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-brand-500 hover:text-brand-600"
                title="Порыв ветра для проверки физики драпировки выбранной ткани"
              >
                <span aria-hidden="true">💨</span>
                <span>Ветер</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onRotateClockwise}
              className="inline-flex items-center gap-1.5 border border-ink bg-paper px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-paper"
            >
              <span aria-hidden="true">↻</span>
              <span>Повернуть (90°)</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
