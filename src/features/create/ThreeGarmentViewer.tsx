import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  CreateGarmentDetails,
  CreateGarmentType,
  FabricItem,
  PlacedGarmentDetail,
} from '@/features/platform/types';
import { localizeFabricName, useI18nStore, useT } from '@/shared/i18n/i18n';
import { type VerletClothSimulation } from './clothPhysics';
import {
  fetchRenderStatus,
  generatePhotorealisticLookbook,
  type RenderStatus,
} from './createRenderClient';
import { buildPlacedDetailMesh, getDetailShortLabel } from './detailMeshes';
import {
  buildShrinkwrappedGarment,
  poseAndExtractBodyEnvelope,
  type BodyEnvelope,
} from './garmentMeshBuilder';
import { Software3DRenderer } from './software3DRenderer';

export type ViewDirectionIndex = 0 | 1 | 2 | 3; // 0: Front, 1: Right, 2: Back, 3: Left
export type BodyType = 'female' | 'male' | 'neutral';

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
  /** True on initial CREATE entry before the user creates/selects a garment (shows fitted black basewear only) */
  basewearOnly?: boolean;
  /** Optional ref populated with a synchronous 3D snapshot capturer for any view angle (0°/90°/180°/270°) */
  captureAngleSnapshotRef?: React.MutableRefObject<((dir: ViewDirectionIndex) => string | null) | null>;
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
  userPrompt,
  referenceImageUrl,
  placedDetails = [],
  draftDetail = null,
  onMoveDraftDetail,
  onOpenDetails,
  fullScreen = false,
  basewearOnly = false,
  captureAngleSnapshotRef,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pivotRef = useRef<THREE.Group | null>(null);
  const figureRootRef = useRef<THREE.Group | null>(null);
  const garmentHolderRef = useRef<THREE.Group | null>(null);
  const detailsHolderRef = useRef<THREE.Group | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const clothSimsRef = useRef<VerletClothSimulation[]>([]);
  const localCaptureRef = useRef<((dir: ViewDirectionIndex) => string | null) | null>(null);
  const cachedAngleSnapshotsRef = useRef<Partial<Record<ViewDirectionIndex, string>>>({});
  const isFullLengthSnapshotRef = useRef<boolean>(true);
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

  const t = useT();
  const lang = useI18nStore((s) => s.lang);
  const [renderEngine, setRenderEngine] = useState<'webgl' | 'software'>('webgl');
  const [viewMode, setViewMode] = useState<'3d' | 'photo'>('3d');
  const [bodyEnvelope, setBodyEnvelope] = useState<BodyEnvelope | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [focusZone, setFocusZone] = useState<'top' | 'center' | 'bottom'>('center');
  const targetZoomRef = useRef<number>(1);
  const targetFocusYRef = useRef<number>(0.88);
  const lastSnappedDraftIdRef = useRef<string | null>(null);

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

  // Auto-clear stale AI photo & cached snapshots whenever user changes garment, fabric, details, or placed buttons/bows
  const placedSig = placedDetails
    .map((d) => `${d.id}:${d.kind}:${d.colorHex ?? ''}:${d.x.toFixed(2)},${d.y.toFixed(2)},${d.z.toFixed(2)}`)
    .join('|');
  const detailsSig = JSON.stringify(details);
  const isFullLengthSnapshot =
    garmentType === 'jeans' ||
    garmentType === 'trousers' ||
    garmentType === 'coat' ||
    garmentType === 'dress' ||
    details.length === 'maxi' ||
    details.length === 'midi' ||
    ['jumpsuit', 'romper', 'overalls', 'catsuit', 'kimono', 'abaya', 'kaftan', 'sari'].includes(
      details.garmentForm ?? 'standard',
    );
  isFullLengthSnapshotRef.current = isFullLengthSnapshot;

  useEffect(() => {
    setAiPhotoUrl(null);
    setAiPhotoMeta(null);
    setAiPhotoError(null);
  }, [garmentType, fabric.id, detailsSig, placedSig, directionIndex]);

  useEffect(() => {
    cachedAngleSnapshotsRef.current = {};
  }, [garmentType, fabric.id, detailsSig, placedSig]);

  useEffect(() => {
    if (!captureAngleSnapshotRef) return;
    captureAngleSnapshotRef.current = (dir: ViewDirectionIndex) =>
      localCaptureRef.current?.(dir) ?? cachedAngleSnapshotsRef.current[dir] ?? null;
    return () => {
      captureAngleSnapshotRef.current = null;
    };
  }, [captureAngleSnapshotRef]);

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
  }, [bodyType, heightCm, weightKg]);

  useEffect(() => {
    targetZoomRef.current = THREE.MathUtils.clamp(zoomLevel, 1, 2.6);
    targetFocusYRef.current = focusZone === 'top' ? 1.24 : focusZone === 'bottom' ? 0.56 : 0.88;
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;
  }, [zoomLevel, focusZone]);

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
          preserveDrawingBuffer: true,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
        });
      } catch {
        try {
          webglRenderer = new THREE.WebGLRenderer({
            antialias: false,
            alpha: true,
            preserveDrawingBuffer: true,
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

    const garmentHolder = new THREE.Group();
    figureRoot.add(garmentHolder);

    const detailsHolder = new THREE.Group();
    figureRoot.add(detailsHolder);

    pivot.add(figureRoot);
    scene.add(pivot);

    pivotRef.current = pivot;
    figureRootRef.current = figureRoot;
    garmentHolderRef.current = garmentHolder;
    detailsHolderRef.current = detailsHolder;

    let cancelled = false;
    const glbMannequinMat = new THREE.MeshPhysicalMaterial({
      color: 0xdad6cf,
      roughness: 0.50,
      metalness: 0.02,
      clearcoat: 0.08,
      clearcoatRoughness: 0.58,
    });
    const glbJointMat = new THREE.MeshPhysicalMaterial({
      color: 0xc5c1b9,
      roughness: 0.58,
      metalness: 0.03,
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

        const env = poseAndExtractBodyEnvelope(model);
        bodyHolder.add(model);
        setBodyEnvelope(env);
        softLastMoveRef.current = performance.now();
        softHdDoneRef.current = false;
      },
      undefined,
      () => {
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

    const captureSnapshot = (dir: ViewDirectionIndex): string | null => {
      try {
        const prevRotY = pivot.rotation.y;
        const prevCamPos = camera.position.clone();
        const prevPedestalVis = pedestal.visible;
        const prevShadowVis = shadowDisc.visible;
        const targetRotY = -(dir * (Math.PI / 2));
        pivot.rotation.y = targetRotY;
        figureRoot.scale.copy(targetScaleRef.current);
        // Reset camera zoom cleanly to full-body framing for snapshot, then restore user's active zoom!
        camera.position.set(0, 0.96, fullScreen ? 3.25 : 3.55);
        camera.lookAt(0, 0.88, 0);
        camera.updateProjectionMatrix();
        // Hide 3D pedestal ring during snapshot so FLUX.2 renders a clean seamless studio floor under the model's feet
        pedestal.visible = false;
        shadowDisc.visible = false;
        scene.updateMatrixWorld(true);

        if (renderer instanceof Software3DRenderer) {
          renderer.render(scene, camera, true);
        } else {
          renderer.render(scene, camera);
        }

        const src = renderer.domElement;
        const sw = src.width;
        const sh = src.height;
        if (!sw || !sh) {
          pedestal.visible = prevPedestalVis;
          shadowDisc.visible = prevShadowVis;
          pivot.rotation.y = prevRotY;
          return null;
        }

        const out = document.createElement('canvas');
        out.width = 512;
        out.height = 682;
        const ctx = out.getContext('2d');
        if (!ctx) {
          pedestal.visible = prevPedestalVis;
          shadowDisc.visible = prevShadowVis;
          pivot.rotation.y = prevRotY;
          return null;
        }
        ctx.fillStyle = '#F3EFE8';
        ctx.fillRect(0, 0, out.width, out.height);

        // Project lower neck (y = 1.425 * scaleY) through the live camera so pixel row y=0
        // slices tightly across the solid lower neck (ZERO room for a generated face AND ZERO empty space above a severed neck!).
        const scaleY = figureRoot.scale.y || 1;
        const neckNdc = new THREE.Vector3(0, 1.425 * scaleY, 0).project(camera);
        const botTargetY = isFullLengthSnapshotRef.current ? 0.01 : 0.56 * scaleY;
        const botNdc = new THREE.Vector3(0, botTargetY, 0).project(camera);
        const vNeck = THREE.MathUtils.clamp((1 - neckNdc.y) / 2, 0.17, 0.37);
        const vBot = THREE.MathUtils.clamp((1 - botNdc.y) / 2, vNeck + 0.42, 0.98);
        const cropTop = Math.round(sh * vNeck);
        const cropBot = Math.round(sh * vBot);
        const cropH = Math.max(1, cropBot - cropTop);
        const targetAspect = out.width / out.height;
        let sx = 0;
        let sWidth = sw;
        if (sw / cropH > targetAspect) {
          sWidth = Math.round(cropH * targetAspect);
          sx = Math.round((sw - sWidth) / 2);
        }
        ctx.drawImage(src, sx, cropTop, sWidth, cropH, 0, 0, out.width, out.height);
        const dataUrl = out.toDataURL('image/jpeg', 0.86);

        // Restore live 3D mannequin angle, zoom & pedestal cleanly without flicker
        pedestal.visible = prevPedestalVis;
        shadowDisc.visible = prevShadowVis;
        camera.position.copy(prevCamPos);
        camera.lookAt(0, targetFocusYRef.current, 0);
        pivot.rotation.y = prevRotY;
        scene.updateMatrixWorld(true);
        if (renderer instanceof Software3DRenderer) {
          renderer.render(scene, camera, true);
        } else {
          renderer.render(scene, camera);
        }
        return dataUrl;
      } catch {
        return null;
      }
    };

    localCaptureRef.current = captureSnapshot;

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

      // Smooth interactive zoom & vertical zone focus (so users can zoom 2.6x into sleeve cuffs, collar, buttons, or hem!)
      const baseZ = fullScreen ? 3.25 : 3.55;
      const desiredZ = baseZ / targetZoomRef.current;
      const desiredCamY = targetFocusYRef.current + 0.08 / targetZoomRef.current;
      camera.position.z += (desiredZ - camera.position.z) * 0.18;
      camera.position.y += (desiredCamY - camera.position.y) * 0.18;
      camera.lookAt(0, targetFocusYRef.current, 0);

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
      disposeGroup(detailsHolder);
      glbMannequinMat.dispose();
      glbJointMat.dispose();
      shadowTex.dispose();
      pmremTarget?.dispose();
      renderer.dispose();
      cameraRef.current = null;
      pivotRef.current = null;
      figureRootRef.current = null;
      garmentHolderRef.current = null;
      detailsHolderRef.current = null;
      localCaptureRef.current = null;
      setBodyEnvelope(null);
    };
  }, [viewMode, renderEngine, fullScreen]);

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
      bodyType,
      basewearOnly,
      referenceImageUrl,
      () => {
        softLastMoveRef.current = performance.now();
        softHdDoneRef.current = false;
      },
    );
    holder.add(group);
    clothSimsRef.current = clothSims;
    // Keep Details Studio rock-steady when placing buttons/bows; apply gentle breeze on main viewer only
    if (!fullScreen) {
      const isLongDrape = garmentType === 'coat' || garmentType === 'dress' || garmentType === 'skirt';
      clothSims.forEach((s) => s.triggerWindGust(isLongDrape ? 0.30 : 0.10));
    }
    softLastMoveRef.current = performance.now();
    softHdDoneRef.current = false;

    return () => {
      clothSimsRef.current = [];
      disposeGroup(group);
      textures.forEach((t) => t.dispose());
    };
  }, [garmentType, fabric, details, bodyEnvelope, bodyType, basewearOnly, referenceImageUrl, viewMode, renderEngine, fullScreen]);

  // Auto-snap newly spawned draftDetail flush onto the real 3D garment mesh surface (NEVER floating 6cm in mid-air!)
  useEffect(() => {
    if (!draftDetail || !onMoveDraftDetail) {
      lastSnappedDraftIdRef.current = null;
      return;
    }
    if (lastSnappedDraftIdRef.current === draftDetail.id) return;
    const garmentHolder = garmentHolderRef.current;
    const figureRoot = figureRootRef.current;
    if (!garmentHolder || !figureRoot || garmentHolder.children.length === 0) return;

    lastSnappedDraftIdRef.current = draftDetail.id;
    garmentHolder.updateMatrixWorld(true);
    figureRoot.updateMatrixWorld(true);
    const invFig = figureRoot.matrixWorld.clone().invert();
    const angleRad = directionIndex * (Math.PI / 2);
    const dirLocal = new THREE.Vector3(-Math.sin(angleRad), 0, -Math.cos(angleRad)).normalize();
    const originLocal = new THREE.Vector3(Math.sin(angleRad) * 0.9, draftDetail.y, Math.cos(angleRad) * 0.9);
    const originWorld = originLocal.clone().applyMatrix4(figureRoot.matrixWorld);
    const dirWorld = dirLocal.clone().transformDirection(figureRoot.matrixWorld).normalize();

    const rc = new THREE.Raycaster(originWorld, dirWorld, 0.05, 2.0);
    const hits = rc.intersectObjects(garmentHolder.children, true);
    if (hits.length > 0) {
      const hit = hits[0]!;
      const localPt = hit.point.clone().applyMatrix4(invFig);
      let localNormal = new THREE.Vector3(Math.sin(angleRad), 0, Math.cos(angleRad));
      if (hit.face) {
        const wn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
        localNormal = wn.transformDirection(invFig).normalize();
        const radial = new THREE.Vector3(localPt.x, 0, localPt.z);
        if (radial.lengthSq() > 0.0001 && localNormal.dot(radial) < 0) localNormal.negate();
      }
      onMoveDraftDetail({
        x: localPt.x,
        y: localPt.y,
        z: localPt.z,
        nx: localNormal.x,
        ny: localNormal.y,
        nz: localNormal.z,
      });
    }
  }, [draftDetail, directionIndex, onMoveDraftDetail, bodyEnvelope]);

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
      const liveSnap =
        localCaptureRef.current?.(directionIndex) ?? cachedAngleSnapshotsRef.current[directionIndex] ?? null;
      const res = await generatePhotorealisticLookbook({
        garmentType,
        fabric,
        details,
        bodyType,
        heightCm,
        weightKg,
        directionIndex,
        userPrompt,
        placedDetails,
        garmentSnapshotDataUrl: liveSnap,
        referenceImageDataUrl: referenceImageUrl,
      });
      setAiPhotoUrl(res.imageDataUrl);
      setAiPhotoMeta({ model: res.model, angleLabel: t(`create_dir_${directionIndex}`) });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      setAiPhotoError(rawMsg === 'STUDIO_OVERLOADED' || !rawMsg ? t('pm_studio_busy') : rawMsg);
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
              {t(`create_dir_${directionIndex}`)}
            </span>
            {!basewearOnly && details.styleName ? (
              <span className="border border-ink/20 bg-paper px-2.5 py-1 text-xs font-semibold text-ink">
                {details.styleName}
              </span>
            ) : null}
            {!basewearOnly ? (
              <span className="inline-flex items-center gap-1.5 border border-gray-200 bg-milk px-2.5 py-1 text-xs text-gray-800">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-gray-300"
                  style={{ backgroundColor: fabric.hex }}
                />
                {localizeFabricName(fabric.name, fabric.materialType, lang)}
              </span>
            ) : null}
            {details.pattern !== 'solid' ? (
              <span className="border border-brand-500/40 bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700">
                {t(`pat_${details.pattern}`)}
              </span>
            ) : null}
            {details.laceZones && details.laceZones.length > 0 ? (
              <span className="border border-pink-400/50 bg-pink-50 px-2 py-1 text-[11px] font-semibold text-pink-700">
                {t('create_lace_label')}: {details.laceZones.map((z) => t(`lace_${z}`)).join(' · ')}
              </span>
            ) : null}
            <span className="hidden border border-gray-200 bg-milk px-2.5 py-1 text-[11px] text-gray-600 sm:inline">
              {t(bodyType)} · {heightCm} {t('cm')} · {weightKg} {t('kg')}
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
              {t('create_3d_physics')}
            </button>
            <button
              type="button"
              onClick={() => {
                // Synchronously cache clean headless 3D snapshots for all 4 angles BEFORE unmounting the 3D canvas!
                if (localCaptureRef.current) {
                  const snaps: Partial<Record<ViewDirectionIndex, string>> = {};
                  for (const dir of [0, 1, 2, 3] as const) {
                    const shot = localCaptureRef.current(dir);
                    if (shot) snaps[dir] = shot;
                  }
                  cachedAngleSnapshotsRef.current = snaps;
                }
                setViewMode('photo');
              }}
              className={`px-2.5 py-1.5 transition-colors ${
                effectiveMode === 'photo'
                  ? 'bg-brand-500 text-paper'
                  : 'text-brand-600 hover:bg-brand-50'
              }`}
            >
              {t('create_ai_photo')}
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
                  {aiPhotoBusy ? t('pm_generating') : `${t('pm_regenerate')} (${t(`create_dir_${directionIndex}`)})`}
                </button>
                <a
                  href={aiPhotoUrl}
                  download={`sammi-${garmentType}-${directionIndex}.jpg`}
                  className="border border-gray-300 bg-paper px-3 py-2 text-xs font-semibold text-ink hover:border-ink"
                >
                  {t('download')}
                </a>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-md space-y-4 border border-gray-200 bg-paper p-5 text-left">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-500">
                  {t('pm_kicker')}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold text-ink">
                  {t('pm_title')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  {t('pm_desc')} ({t(bodyType)}, {heightCm} {t('cm')} / {weightKg} {t('kg')}, {fabric.name}, {t(`create_dir_${directionIndex}`)}).
                </p>
                {placedDetails.length > 0 ? (
                  <div className="mt-2.5 border border-brand-500/25 bg-brand-50/50 p-2">
                    <p className="text-[11px] font-semibold text-ink">
                      {t('create_details')} ({placedDetails.length}):
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {placedDetails.map((d) => (
                        <span
                          key={d.id}
                          className="inline-flex items-center gap-1 border border-brand-500/30 bg-paper px-1.5 py-0.5 text-[10px] font-medium text-brand-700"
                        >
                          {d.colorHex && d.colorHex !== 'fabric' ? (
                            <span
                              className="h-2 w-2 rounded-full border border-gray-300"
                              style={{ backgroundColor: d.colorHex }}
                            />
                          ) : null}
                          {getDetailShortLabel(d.kind, lang)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              {aiPhotoError ? (
                <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {aiPhotoError}
                </div>
              ) : null}

              <div className="space-y-2.5 border-t border-gray-100 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-700">
                    ● {t('ai_studio_ready')} ({renderStatus.provider === 'fal' ? 'FLUX Pro' : 'FLUX.1'})
                  </span>
                  <span className="text-[11px] text-gray-500">{t('ai_studio_nokey')}</span>
                </div>
                <button
                  type="button"
                  disabled={aiPhotoBusy}
                  onClick={() => void handleGenerateAiPhoto()}
                  className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:bg-brand-600 disabled:opacity-50"
                >
                  {aiPhotoBusy ? t('pm_generating') : `✨ ${t('pm_generate')}`}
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
            onWheel={(e) => {
              if (Math.abs(e.deltaY) < 2) return;
              const step = e.deltaY < 0 ? 0.18 : -0.18;
              setZoomLevel((z) => Number(THREE.MathUtils.clamp(z + step, 1, 2.6).toFixed(2)));
            }}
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
              <span>{t('create_details')}</span>
              {placedDetails.length > 0 ? (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
                  {placedDetails.length}
                </span>
              ) : null}
            </button>
          ) : null}

          {/* Interactive Precision Zoom & Focus Strip (lets user zoom 1x–2.6x right onto cuffs, collar, waist, or hem!) */}
          <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1 border border-gray-200 bg-paper/92 px-1.5 py-1 text-[10px] font-semibold text-ink shadow-xs backdrop-blur-sm">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel((z) => Number(Math.max(1, z - 0.3).toFixed(2)));
              }}
              className="border border-gray-200 bg-milk px-1.5 py-0.5 hover:border-ink"
              title="Отдалить"
            >
              −
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel(1);
                setFocusZone('center');
              }}
              className="min-w-9 text-center text-[10px] hover:text-brand-600"
              title="Сбросить масштаб"
            >
              {Math.round(zoomLevel * 100)}%
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoomLevel((z) => Number(Math.min(2.6, z + 0.3).toFixed(2)));
              }}
              className="border border-gray-200 bg-milk px-1.5 py-0.5 hover:border-ink"
              title="Приблизить"
            >
              +
            </button>
            {zoomLevel > 1.05 ? (
              <div className="ml-1 flex items-center gap-0.5 border-l border-gray-200 pl-1">
                {(['top', 'center', 'bottom'] as const).map((zKey) => (
                  <button
                    key={zKey}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFocusZone(zKey);
                    }}
                    className={`px-1.5 py-0.5 ${
                      focusZone === zKey ? 'bg-ink text-paper' : 'bg-milk text-gray-600 hover:text-ink'
                    }`}
                  >
                    {zKey === 'top' ? 'Верх' : zKey === 'center' ? 'Центр' : 'Низ'}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Helper pill positioned cleanly at bottom-16 so it NEVER covers the mannequin's head! */}
          {fullScreen && draftDetail ? (
            <div className="pointer-events-none absolute bottom-16 left-1/2 z-20 max-w-[calc(100%-1.5rem)] -translate-x-1/2 border border-brand-500/40 bg-paper/95 px-3 py-1 text-center text-[11px] font-medium text-ink shadow-sm backdrop-blur-sm">
              <strong>«{getDetailShortLabel(draftDetail.kind, lang)}»</strong> → <strong>{t('create_place_btn')}</strong>
            </div>
          ) : null}
        </div>
      )}

      {!fullScreen ? (
        <div className="z-10 flex w-full flex-wrap items-center justify-between gap-2 border-t border-gray-200/80 bg-paper/90 px-3 py-2.5 backdrop-blur-sm">
          <span className="text-[11px] text-gray-600">
            {effectiveMode === '3d' ? t('create_physics_hint') : t('create_photo_hint')}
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
                <span>{t('create_wind')}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onRotateClockwise}
              className="inline-flex items-center gap-1.5 border border-ink bg-paper px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-paper"
            >
              <span aria-hidden="true">↻</span>
              <span>{t('create_rotate')}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
