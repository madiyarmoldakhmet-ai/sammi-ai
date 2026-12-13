import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import { GarmentModelPreview, type PreviewAngle } from './GarmentModelPreview';

export type ViewDirectionIndex = 0 | 1 | 2 | 3; // 0: Front, 1: Right, 2: Back, 3: Left

const DIRECTION_LABELS: readonly string[] = [
  'Спереди (0°)',
  'Справа (90°)',
  'Сзади (180°)',
  'Слева (270°)',
];

interface Props {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  directionIndex: ViewDirectionIndex;
  onRotateClockwise: () => void;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

function buildFabricTexture(fabric: FabricItem, details: CreateGarmentDetails): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Base gradient
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, fabric.hex);
  grad.addColorStop(1, fabric.secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const light = isLightHex(fabric.hex);
  const lineTone = light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.10)';

  // Weave texture
  if (fabric.texturePattern === 'twill') {
    ctx.strokeStyle = lineTone;
    ctx.lineWidth = 2;
    for (let i = -512; i < 1024; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 512, 512);
      ctx.stroke();
    }
  } else if (fabric.texturePattern === 'linen') {
    ctx.strokeStyle = lineTone;
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 6) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
    }
  } else if (fabric.texturePattern === 'satin') {
    const sheen = ctx.createLinearGradient(0, 0, 512, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 512);
  } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
    ctx.fillStyle = lineTone;
    for (let x = 4; x < 512; x += 10) {
      for (let y = 4; y < 512; y += 10) {
        ctx.beginPath();
        ctx.arc(x + ((y % 20) ? 2 : 0), y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Pattern overlays
  if (details.pattern === 'minimal_stripe') {
    ctx.fillStyle = light ? 'rgba(12,12,15,0.28)' : 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 210, 512, 10);
    ctx.fillStyle = '#7C3AED';
    ctx.fillRect(0, 226, 512, 6);
  } else if (details.pattern === 'geometric') {
    ctx.strokeStyle = light ? 'rgba(12,12,15,0.35)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256, 150);
    ctx.lineTo(310, 240);
    ctx.lineTo(202, 240);
    ctx.closePath();
    ctx.stroke();
  } else if (details.pattern === 'monogram') {
    ctx.fillStyle = light ? 'rgba(12,12,15,0.38)' : 'rgba(255,255,255,0.42)';
    ctx.font = '600 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMMI', 256, 220);
  }

  // Custom print text on chest
  if (details.printText.trim()) {
    ctx.fillStyle = light ? '#141417' : '#FAF9F6';
    ctx.font = '700 28px Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(details.printText.trim().slice(0, 22), 256, 210);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildHumanFigure(): THREE.Group {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6d3c4,
    roughness: 0.62,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x232026,
    roughness: 0.72,
  });
  const baseWearMat = new THREE.MeshStandardMaterial({
    color: 0xe8e6e1,
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x17171b,
    roughness: 0.45,
  });

  // Head & sculpted hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 32, 24), skinMat);
  head.position.set(0, 1.56, 0);
  head.scale.set(0.88, 1.06, 0.94);
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hair.position.set(0, 1.575, -0.015);
  hair.scale.set(0.9, 1.05, 0.96);
  group.add(hair);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.14, 24), skinMat);
  neck.position.set(0, 1.38, 0);
  group.add(neck);

  // Sculpted studio torso (LatheGeometry for organic shoulders/waist/hips)
  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.19, 0.03),
    new THREE.Vector2(0.20, 0.14),
    new THREE.Vector2(0.155, 0.30),
    new THREE.Vector2(0.195, 0.50),
    new THREE.Vector2(0.22, 0.60),
    new THREE.Vector2(0.07, 0.65),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 36), baseWearMat);
  torso.position.set(0, 0.70, 0);
  torso.scale.set(1.06, 1.0, 0.66);
  group.add(torso);

  // Arms
  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 10, 20), skinMat);
    upperArm.position.set(side * 0.275, 1.13, 0);
    upperArm.rotation.z = side * 0.14;
    group.add(upperArm);

    const foreArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.27, 10, 20), skinMat);
    foreArm.position.set(side * 0.315, 0.84, 0.02);
    foreArm.rotation.z = side * 0.06;
    group.add(foreArm);
  }

  // Legs
  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.34, 12, 20), baseWearMat);
    thigh.position.set(side * 0.095, 0.52, 0);
    group.add(thigh);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.36, 12, 20), skinMat);
    calf.position.set(side * 0.098, 0.18, 0);
    group.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.055, 0.20), shoeMat);
    shoe.position.set(side * 0.098, -0.02, 0.045);
    group.add(shoe);
  }

  return group;
}

function buildGarmentGroup(
  garmentType: CreateGarmentType,
  fabric: FabricItem,
  details: CreateGarmentDetails,
): { group: THREE.Group; texture: THREE.CanvasTexture } {
  const group = new THREE.Group();
  const texture = buildFabricTexture(fabric, details);
  const fabricMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: fabric.texturePattern === 'satin' ? 0.32 : fabric.texturePattern === 'fleece' ? 0.92 : 0.74,
    metalness: fabric.texturePattern === 'satin' ? 0.14 : 0.02,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(fabric.secondaryHex),
    roughness: 0.78,
  });
  const hardwareMat = new THREE.MeshStandardMaterial({
    color: isLightHex(fabric.hex) ? 0x27272a : 0xe4e4e7,
    roughness: 0.28,
    metalness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.45,
  });

  const fitScale =
    details.fit === 'oversized' ? 1.18 : details.fit === 'relaxed' ? 1.09 : details.fit === 'slim' ? 0.96 : 1.02;
  const lenDelta =
    details.length === 'cropped'
      ? -0.14
      : details.length === 'elongated'
        ? 0.24
        : details.length === 'midi'
          ? 0.36
          : details.length === 'maxi'
            ? 0.56
            : 0;

  const isBottom = garmentType === 'trousers' || garmentType === 'jeans' || garmentType === 'skirt';
  const isLongBody = garmentType === 'coat' || garmentType === 'dress';

  if (isBottom) {
    if (garmentType === 'skirt') {
      const h = Math.max(0.32, Math.min(0.84, 0.52 + lenDelta * 0.55));
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.195 * fitScale, 0.265 * fitScale, h, 36, 1, true),
        fabricMat,
      );
      skirt.position.set(0, 0.74 - h / 2, 0);
      skirt.scale.set(1.06, 1, 0.74);
      group.add(skirt);
    } else {
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * fitScale, 0.20 * fitScale, 0.12, 32), fabricMat);
      waist.position.set(0, 0.70, 0);
      waist.scale.set(1.05, 1, 0.72);
      group.add(waist);

      const legH = Math.max(0.55, Math.min(0.80, 0.72 + lenDelta * 0.2));
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095 * fitScale, 0.082 * fitScale, legH, 24),
          fabricMat,
        );
        leg.position.set(side * 0.098, 0.68 - legH / 2, 0);
        group.add(leg);

        if (details.pockets === 'cargo') {
          const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.10), trimMat);
          cargo.position.set(side * (0.175 * fitScale), 0.44, 0.01);
          group.add(cargo);
        }
      }
    }
  } else {
    const baseHeight = isLongBody ? 0.98 : 0.64;
    const bodyHeight = Math.max(0.42, Math.min(1.24, baseHeight + lenDelta * 0.6));
    const topY = 1.34;
    const centerY = topY - bodyHeight / 2;

    const topR = 0.22 * fitScale;
    const botR = (garmentType === 'dress' ? 0.30 : garmentType === 'coat' ? 0.26 : 0.215) * fitScale;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, bodyHeight, 40), fabricMat);
    body.position.set(0, centerY, 0);
    body.scale.set(1.06, 1.0, 0.70);
    group.add(body);

    // Rounded shoulders
    const shoulderBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.072 * fitScale, 0.36 * fitScale, 10, 20), fabricMat);
    shoulderBar.rotation.z = Math.PI / 2;
    shoulderBar.position.set(0, 1.31, 0);
    shoulderBar.scale.set(1, 1, 0.78);
    group.add(shoulderBar);

    // Sleeves
    if (details.sleeves !== 'sleeveless') {
      const isShort = details.sleeves === 'short';
      const sleeveLen = isShort ? 0.24 : 0.56;
      const sleeveR = (details.fit === 'oversized' || details.sleeves === 'dropped' ? 0.082 : 0.068) * fitScale;

      for (const side of [-1, 1]) {
        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(sleeveR, sleeveR * 0.82, sleeveLen, 24),
          fabricMat,
        );
        const yPos = isShort ? 1.19 : 1.04;
        const xPos = side * (0.265 * fitScale + (isShort ? 0.0 : 0.035));
        sleeve.position.set(xPos, yPos, 0.01);
        sleeve.rotation.z = side * 0.13;
        group.add(sleeve);

        if (!isShort && details.cuffs !== 'none') {
          const cuff = new THREE.Mesh(
            new THREE.CylinderGeometry(sleeveR * 0.84, sleeveR * 0.78, 0.07, 24),
            trimMat,
          );
          cuff.position.set(xPos + side * 0.036, yPos - sleeveLen / 2 - 0.02, 0.015);
          cuff.rotation.z = side * 0.13;
          group.add(cuff);
        }
      }
    }

    // Collar / Lapels / Hood
    if (details.hood || details.collar === 'hood') {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.165 * fitScale, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
        trimMat,
      );
      hood.position.set(0, 1.38, -0.075);
      hood.rotation.x = -0.55;
      group.add(hood);
    } else if (details.collar === 'stand') {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.09, 24, 1, true), trimMat);
      stand.position.set(0, 1.38, 0);
      group.add(stand);
    } else if (details.collar === 'lapel' || details.collar === 'classic') {
      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.24, 0.025), trimMat);
        lapel.position.set(side * 0.075, 1.24, 0.155 * fitScale);
        lapel.rotation.z = side * -0.26;
        lapel.rotation.y = side * 0.2;
        group.add(lapel);
      }
      if (details.collar === 'lapel') {
        const piping = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.22, 0.028), accentMat);
        piping.position.set(-0.04, 1.24, 0.158 * fitScale);
        piping.rotation.z = 0.24;
        group.add(piping);
      }
    }

    // Front Zipper
    if (details.zipper !== 'none' && details.zipper !== 'hidden_side') {
      const zipH = details.zipper === 'half_zip' ? bodyHeight * 0.45 : bodyHeight - 0.06;
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.016, zipH, 0.018), hardwareMat);
      zip.position.set(0, topY - 0.03 - zipH / 2, topR * 0.72 + 0.008);
      group.add(zip);
    }

    // Front Buttons
    if (details.buttons !== 'none' && details.buttons !== 'concealed') {
      const count = Math.min(5, Math.max(2, Math.floor(bodyHeight * 5)));
      for (let i = 0; i < count; i++) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 16), hardwareMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(0, topY - 0.14 - i * 0.11, topR * 0.72 + 0.01);
        group.add(btn);
      }
    }

    // Pockets
    if (details.pockets !== 'none') {
      const zFront = botR * 0.72 + 0.008;
      if (details.pockets === 'kangaroo') {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.24 * fitScale, 0.14, 0.035), trimMat);
        pouch.position.set(0, centerY - bodyHeight * 0.22, zFront);
        group.add(pouch);
      } else {
        const pH = details.pockets === 'cargo' ? 0.14 : details.pockets === 'welt' ? 0.025 : 0.11;
        const pW = details.pockets === 'cargo' ? 0.11 : 0.09;
        const pY = details.pockets === 'patch' ? topY - 0.22 : centerY - bodyHeight * 0.22;
        for (const side of [-1, 1]) {
          const pMesh = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, 0.025), trimMat);
          pMesh.position.set(side * 0.11 * fitScale, pY, zFront);
          group.add(pMesh);
        }
      }
    }

    // Subtle back tailoring seam (visible when rotated to Back 180°)
    const backSeam = new THREE.Mesh(new THREE.BoxGeometry(0.006, bodyHeight - 0.08, 0.008), trimMat);
    backSeam.position.set(0, centerY, -(topR * 0.70 + 0.005));
    group.add(backSeam);
  }

  return { group, texture };
}

export function ThreeGarmentViewer({
  garmentType,
  fabric,
  details,
  directionIndex,
  onRotateClockwise,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pivotRef = useRef<THREE.Group | null>(null);
  const garmentHolderRef = useRef<THREE.Group | null>(null);
  const targetRotRef = useRef<number>(0);
  const currentRotRef = useRef<number>(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');

  // Rotate +90° clockwise smoothly whenever directionIndex advances
  useEffect(() => {
    const desired = -(directionIndex * (Math.PI / 2));
    let next = desired;
    while (next > currentRotRef.current + 0.01) {
      next -= Math.PI * 2;
    }
    targetRotRef.current = next;
  }, [directionIndex]);

  // Mount Three.js scene whenever 3D mode is active
  useEffect(() => {
    if (viewMode !== '3d' || webglFailed) return;
    const host = containerRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    // CRITICAL FOR MOBILE (2x/3x DPR iPhones): always constrain CSS size to 100% of container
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

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0.92, 3.35);
    camera.lookAt(0, 0.82, 0);

    // Editorial 3-point studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe8e4dc, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.25);
    keyLight.position.set(2.4, 3.6, 2.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xede9fe, 0.55);
    fillLight.position.set(-2.6, 1.8, 1.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.65);
    rimLight.position.set(0, 2.5, -3.0);
    scene.add(rimLight);

    // Subtle studio pedestal disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.58, 0.04, 48),
      new THREE.MeshStandardMaterial({ color: 0xefede8, roughness: 0.88 }),
    );
    pedestal.position.set(0, -0.07, 0);
    scene.add(pedestal);

    const pivot = new THREE.Group();
    pivot.add(buildHumanFigure());
    const garmentHolder = new THREE.Group();
    pivot.add(garmentHolder);
    scene.add(pivot);

    pivotRef.current = pivot;
    garmentHolderRef.current = garmentHolder;

    const resize = () => {
      const w = Math.max(240, host.clientWidth);
      const h = Math.max(360, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let rafId = 0;
    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const diff = targetRotRef.current - currentRotRef.current;
      if (Math.abs(diff) > 0.001) {
        currentRotRef.current += diff * 0.14;
      } else {
        currentRotRef.current = targetRotRef.current;
      }
      pivot.rotation.y = currentRotRef.current;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      pivotRef.current = null;
      garmentHolderRef.current = null;
    };
  }, [viewMode, webglFailed]);

  // Rebuild only the garment mesh whenever garmentType, fabric, or details change
  useEffect(() => {
    const holder = garmentHolderRef.current;
    if (!holder) return;

    while (holder.children.length > 0) {
      const child = holder.children[0]!;
      holder.remove(child);
    }

    const { group, texture } = buildGarmentGroup(garmentType, fabric, details);
    holder.add(group);

    return () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      texture.dispose();
    };
  }, [garmentType, fabric, details, viewMode, webglFailed]);

  const fallbackAngle: PreviewAngle =
    directionIndex === 0 ? 'front' : directionIndex === 2 ? 'back' : 'side';
  const use2d = webglFailed || viewMode === '2d';

  return (
    <div className="relative flex h-full min-h-[380px] flex-col items-center justify-between overflow-hidden border border-gray-200 bg-gradient-to-b from-[#FAF9F6] via-[#F6F5F1] to-[#ECEAE4]">
      {/* Current view angle indicator & 3D/2D switch */}
      <div className="absolute left-3 right-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-none flex flex-wrap items-center gap-1.5">
          <span className="border border-gray-200 bg-paper/95 px-2.5 py-1 text-xs font-semibold text-ink">
            {DIRECTION_LABELS[directionIndex]}
          </span>
          <span className="inline-flex items-center gap-1.5 border border-gray-200 bg-paper/95 px-2.5 py-1 text-xs text-gray-800">
            <span
              className="h-2.5 w-2.5 rounded-full border border-gray-300"
              style={{ backgroundColor: fabric.hex }}
            />
            {fabric.name}
          </span>
        </div>

        {!webglFailed ? (
          <div className="flex border border-gray-200 bg-paper/95 text-[11px] font-semibold">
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
          className="w-full cursor-pointer pt-10"
        >
          <GarmentModelPreview
            garmentType={garmentType}
            fabric={fabric}
            details={details}
            angle={fallbackAngle}
          />
        </div>
      ) : (
        <div
          key="view-3d"
          ref={containerRef}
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
          aria-label="Нажмите на модель, чтобы плавно повернуть её на 90° по часовой стрелке"
          className="h-[380px] w-full cursor-pointer sm:h-[480px]"
        />
      )}

      {/* Curved clockwise rotation control right under the figure (matching wireframe sketch) */}
      <div className="z-10 flex w-full items-center justify-between border-t border-gray-200/80 bg-paper/90 px-4 py-2.5 backdrop-blur-sm">
        <span className="text-[11px] text-gray-600">
          Нажмите на модель или кнопку для поворота на 90° по часовой стрелке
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
