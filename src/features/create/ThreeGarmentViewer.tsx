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

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, fabric.hex);
  grad.addColorStop(1, fabric.secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const light = isLightHex(fabric.hex);
  const lineTone = light ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.09)';

  // Subtle vertical drapery folds for realistic fabric shading
  for (let x = 0; x < 512; x += 64) {
    const fold = ctx.createLinearGradient(x, 0, x + 64, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0.05)');
    fold.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    fold.addColorStop(1, 'rgba(0,0,0,0.05)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 64, 512);
  }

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
    sheen.addColorStop(0, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(0.48, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 512);
  } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
    ctx.fillStyle = lineTone;
    for (let x = 4; x < 512; x += 9) {
      for (let y = 4; y < 512; y += 9) {
        ctx.beginPath();
        ctx.arc(x + (y % 18 ? 2 : 0), y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (details.pattern === 'minimal_stripe') {
    ctx.fillStyle = light ? 'rgba(12,12,15,0.28)' : 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 210, 512, 9);
    ctx.fillStyle = '#7C3AED';
    ctx.fillRect(0, 224, 512, 5);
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
    ctx.fillStyle = light ? 'rgba(12,12,15,0.36)' : 'rgba(255,255,255,0.4)';
    ctx.font = '600 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAMMI', 256, 220);
  }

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

/**
 * Anatomically proportioned editorial fashion model built with smooth Lathe profiles
 * (natural shoulders, bust, tapered waist, sculpted hips, articulated arms & legs, sleek hair bun).
 */
function buildEditorialHumanFigure(): THREE.Group {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe8d3c3,
    roughness: 0.56,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1f1c22,
    roughness: 0.65,
  });
  const baseBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf1efe9,
    roughness: 0.82,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x16161a,
    roughness: 0.35,
    metalness: 0.15,
  });

  // Sculpted oval head + jawline
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 36, 28), skinMat);
  head.position.set(0, 1.62, 0.008);
  head.scale.set(0.84, 1.08, 0.92);
  head.castShadow = true;
  group.add(head);

  // Subtle nose profile so front vs side vs back orientation is unmistakable
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.042, 12), skinMat);
  nose.position.set(0, 1.605, 0.118);
  nose.rotation.x = Math.PI * 0.42;
  group.add(nose);

  // Sleek editorial hair + low chignon bun on back
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat,
  );
  hairCap.position.set(0, 1.635, -0.008);
  hairCap.scale.set(0.88, 1.08, 0.98);
  group.add(hairCap);

  const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 24, 18), hairMat);
  hairBun.position.set(0, 1.59, -0.115);
  group.add(hairBun);

  // Graceful neck & trapezius transition
  const neckPts = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.052, 0.04),
    new THREE.Vector2(0.046, 0.12),
    new THREE.Vector2(0.048, 0.16),
  ];
  const neck = new THREE.Mesh(new THREE.LatheGeometry(neckPts, 28), skinMat);
  neck.position.set(0, 1.37, 0);
  group.add(neck);

  // Smooth anatomical torso (hips -> waist -> ribcage -> bust -> collarbone)
  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.155, 0.03),
    new THREE.Vector2(0.188, 0.12),
    new THREE.Vector2(0.175, 0.21),
    new THREE.Vector2(0.132, 0.32), // natural waist
    new THREE.Vector2(0.156, 0.43),
    new THREE.Vector2(0.184, 0.52), // bust / chest
    new THREE.Vector2(0.198, 0.61), // shoulder line
    new THREE.Vector2(0.135, 0.66),
    new THREE.Vector2(0.068, 0.68),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 44), baseBodyMat);
  torso.position.set(0, 0.72, 0);
  torso.scale.set(1.06, 1.0, 0.64);
  torso.castShadow = true;
  group.add(torso);

  // Natural sloped shoulders, upper arms, forearms, and hands
  for (const side of [-1, 1]) {
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.058, 22, 18), skinMat);
    deltoid.position.set(side * 0.205, 1.33, 0);
    group.add(deltoid);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.26, 12, 20), skinMat);
    upperArm.position.set(side * 0.238, 1.17, -0.005);
    upperArm.rotation.z = side * 0.11;
    upperArm.castShadow = true;
    group.add(upperArm);

    const foreArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.25, 12, 20), skinMat);
    foreArm.position.set(side * 0.268, 0.89, 0.025);
    foreArm.rotation.z = side * 0.05;
    foreArm.rotation.x = -0.09;
    foreArm.castShadow = true;
    group.add(foreArm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 14), skinMat);
    hand.position.set(side * 0.275, 0.73, 0.042);
    hand.scale.set(0.75, 1.35, 0.55);
    group.add(hand);
  }

  // Sculpted legs & sleek minimalist ankle boots
  const legPts = [
    new THREE.Vector2(0.036, 0.0),  // ankle
    new THREE.Vector2(0.048, 0.14),
    new THREE.Vector2(0.058, 0.27), // calf
    new THREE.Vector2(0.050, 0.40), // knee
    new THREE.Vector2(0.068, 0.54),
    new THREE.Vector2(0.086, 0.72), // upper thigh
    new THREE.Vector2(0.075, 0.78),
  ];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.LatheGeometry(legPts, 28), skinMat);
    leg.position.set(side * 0.086, 0.02, 0);
    leg.castShadow = true;
    group.add(leg);

    // Minimalist ankle boot
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.040, 0.10, 20), bootMat);
    bootShaft.position.set(side * 0.086, 0.05, 0);
    group.add(bootShaft);

    const bootFoot = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.11, 10, 16), bootMat);
    bootFoot.rotation.x = Math.PI / 2;
    bootFoot.position.set(side * 0.086, 0.012, 0.048);
    bootFoot.scale.set(1.0, 0.85, 0.68);
    group.add(bootFoot);
  }

  return group;
}

function buildTailoredGarmentGroup(
  garmentType: CreateGarmentType,
  fabric: FabricItem,
  details: CreateGarmentDetails,
): { group: THREE.Group; texture: THREE.CanvasTexture } {
  const group = new THREE.Group();
  const texture = buildFabricTexture(fabric, details);
  const fabricMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: fabric.texturePattern === 'satin' ? 0.28 : fabric.texturePattern === 'fleece' ? 0.90 : 0.72,
    metalness: fabric.texturePattern === 'satin' ? 0.16 : 0.02,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(fabric.secondaryHex),
    roughness: 0.74,
  });
  const hardwareMat = new THREE.MeshStandardMaterial({
    color: isLightHex(fabric.hex) ? 0x27272a : 0xe4e4e7,
    roughness: 0.25,
    metalness: 0.75,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.42,
  });

  const fitScale =
    details.fit === 'oversized' ? 1.18 : details.fit === 'relaxed' ? 1.08 : details.fit === 'slim' ? 0.97 : 1.02;
  const lenDelta =
    details.length === 'cropped'
      ? -0.14
      : details.length === 'elongated'
        ? 0.26
        : details.length === 'midi'
          ? 0.36
          : details.length === 'maxi'
            ? 0.56
            : 0;

  const isBottom = garmentType === 'trousers' || garmentType === 'jeans' || garmentType === 'skirt';
  const isLongBody = garmentType === 'coat' || garmentType === 'dress';

  if (isBottom) {
    if (garmentType === 'skirt') {
      const h = Math.max(0.32, Math.min(0.86, 0.54 + lenDelta * 0.55));
      const pts = [
        new THREE.Vector2(0.26 * fitScale, 0),
        new THREE.Vector2(0.22 * fitScale, h * 0.45),
        new THREE.Vector2(0.195 * fitScale, h * 0.82),
        new THREE.Vector2(0.148 * fitScale, h),
      ];
      const skirt = new THREE.Mesh(new THREE.LatheGeometry(pts, 44), fabricMat);
      skirt.position.set(0, 0.94 - h, 0);
      skirt.scale.set(1.06, 1, 0.72);
      skirt.castShadow = true;
      group.add(skirt);
    } else {
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.155 * fitScale, 0.195 * fitScale, 0.18, 36), fabricMat);
      waist.position.set(0, 0.85, 0);
      waist.scale.set(1.06, 1, 0.70);
      group.add(waist);

      const legH = Math.max(0.56, Math.min(0.82, 0.74 + lenDelta * 0.18));
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095 * fitScale, 0.076 * fitScale, legH, 28),
          fabricMat,
        );
        leg.position.set(side * 0.088, 0.78 - legH / 2, 0);
        leg.castShadow = true;
        group.add(leg);

        if (details.pockets === 'cargo') {
          const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.13, 0.095), trimMat);
          cargo.position.set(side * (0.165 * fitScale), 0.48, 0.01);
          group.add(cargo);
        }
      }
    }
  } else {
    const baseHeight = isLongBody ? 1.02 : 0.62;
    const bodyHeight = Math.max(0.42, Math.min(1.26, baseHeight + lenDelta * 0.58));
    const topY = 1.38;
    const bottomY = topY - bodyHeight;

    // Contoured garment drape profile (waist shaping on slim/dress, straight/flared drape on coat/oversized)
    const waistFactor =
      details.fit === 'oversized'
        ? 1.04
        : details.fit === 'relaxed'
          ? 0.96
          : garmentType === 'dress'
            ? 0.80
            : 0.88;
    const hemFactor =
      garmentType === 'dress' ? 1.48 : garmentType === 'coat' ? 1.24 : details.fit === 'oversized' ? 1.08 : 1.0;

    const garmentPts = [
      new THREE.Vector2(0.195 * fitScale * hemFactor, 0),
      new THREE.Vector2(0.192 * fitScale * ((hemFactor + 1) / 2), bodyHeight * 0.28),
      new THREE.Vector2(0.175 * fitScale * waistFactor, bodyHeight * 0.58),
      new THREE.Vector2(0.198 * fitScale, bodyHeight * 0.82),
      new THREE.Vector2(0.205 * fitScale, bodyHeight * 0.95),
      new THREE.Vector2(0.092, bodyHeight),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(garmentPts, 48), fabricMat);
    body.position.set(0, bottomY, 0);
    body.scale.set(1.06, 1.0, 0.68);
    body.castShadow = true;
    group.add(body);

    // Sculpted shoulder pads / drape connecting torso seamlessly to sleeves
    const shoulder = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * fitScale, 0.36 * fitScale, 12, 24), fabricMat);
    shoulder.rotation.z = Math.PI / 2;
    shoulder.position.set(0, 1.355, 0);
    shoulder.scale.set(1, 0.94, 0.78);
    group.add(shoulder);

    // Tailored sleeves snug against shoulder deltoid
    if (details.sleeves !== 'sleeveless') {
      const isShort = details.sleeves === 'short';
      const sleeveLen = isShort ? 0.25 : 0.56;
      const sleeveTopR = (details.fit === 'oversized' || details.sleeves === 'dropped' ? 0.076 : 0.062) * fitScale;
      const sleeveBotR = sleeveTopR * (details.cuffs === 'ribbed' ? 0.68 : 0.82);

      for (const side of [-1, 1]) {
        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(sleeveTopR, sleeveBotR, sleeveLen, 26),
          fabricMat,
        );
        const yPos = isShort ? 1.235 : 1.085;
        const xPos = side * (0.205 * fitScale + (isShort ? 0.006 : 0.022));
        sleeve.position.set(xPos, yPos, 0.008);
        sleeve.rotation.z = side * 0.105;
        sleeve.castShadow = true;
        group.add(sleeve);

        if (!isShort && details.cuffs !== 'none') {
          const cuff = new THREE.Mesh(
            new THREE.CylinderGeometry(sleeveBotR * 1.02, sleeveBotR * 0.92, 0.065, 24),
            trimMat,
          );
          cuff.position.set(xPos + side * 0.030, yPos - sleeveLen / 2 - 0.022, 0.012);
          cuff.rotation.z = side * 0.105;
          group.add(cuff);
        }
      }
    }

    // Collar / Lapels / Hood
    if (details.hood || details.collar === 'hood') {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.155 * fitScale, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.64),
        trimMat,
      );
      hood.position.set(0, 1.41, -0.072);
      hood.rotation.x = -0.52;
      group.add(hood);
    } else if (details.collar === 'stand') {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.095, 0.085, 28, 1, true), trimMat);
      stand.position.set(0, 1.41, 0);
      group.add(stand);
    } else if (details.collar === 'lapel' || details.collar === 'classic') {
      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.25, 0.022), trimMat);
        lapel.position.set(side * 0.068, 1.255, 0.138 * fitScale);
        lapel.rotation.z = side * -0.24;
        lapel.rotation.y = side * 0.22;
        group.add(lapel);
      }
      if (details.collar === 'lapel') {
        const piping = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.23, 0.025), accentMat);
        piping.position.set(-0.036, 1.255, 0.142 * fitScale);
        piping.rotation.z = 0.22;
        group.add(piping);
      }
    }

    // Front Zipper
    if (details.zipper !== 'none' && details.zipper !== 'hidden_side') {
      const zipH = details.zipper === 'half_zip' ? bodyHeight * 0.42 : bodyHeight - 0.06;
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.014, zipH, 0.016), hardwareMat);
      zip.position.set(0, topY - 0.04 - zipH / 2, 0.142 * fitScale);
      group.add(zip);
    }

    // Front Buttons
    if (details.buttons !== 'none' && details.buttons !== 'concealed') {
      const count = Math.min(5, Math.max(2, Math.floor(bodyHeight * 4.5)));
      for (let i = 0; i < count; i++) {
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.010, 18), hardwareMat);
        btn.rotation.x = Math.PI / 2;
        btn.position.set(0, topY - 0.16 - i * 0.115, 0.142 * fitScale);
        group.add(btn);
      }
    }

    // Pockets
    if (details.pockets !== 'none') {
      const zFront = 0.138 * fitScale * ((hemFactor + 1) / 2);
      if (details.pockets === 'kangaroo') {
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.22 * fitScale, 0.135, 0.030), trimMat);
        pouch.position.set(0, bottomY + bodyHeight * 0.26, zFront);
        group.add(pouch);
      } else {
        const pH = details.pockets === 'cargo' ? 0.13 : details.pockets === 'welt' ? 0.022 : 0.105;
        const pW = details.pockets === 'cargo' ? 0.10 : 0.085;
        const pY = details.pockets === 'patch' ? topY - 0.24 : bottomY + bodyHeight * 0.30;
        for (const side of [-1, 1]) {
          const pMesh = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, 0.022), trimMat);
          pMesh.position.set(side * 0.098 * fitScale, pY, zFront);
          group.add(pMesh);
        }
      }
    }

    // Tailoring center back seam
    const backSeam = new THREE.Mesh(new THREE.BoxGeometry(0.005, bodyHeight - 0.10, 0.007), trimMat);
    backSeam.position.set(0, bottomY + bodyHeight / 2, -(0.138 * fitScale));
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

  useEffect(() => {
    const desired = -(directionIndex * (Math.PI / 2));
    let next = desired;
    while (next > currentRotRef.current + 0.01) {
      next -= Math.PI * 2;
    }
    targetRotRef.current = next;
  }, [directionIndex]);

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
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    camera.position.set(0, 0.96, 3.55);
    camera.lookAt(0, 0.88, 0);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xe6e1d8, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.3);
    keyLight.position.set(2.2, 3.8, 2.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xede9fe, 0.55);
    fillLight.position.set(-2.6, 1.9, 1.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.7);
    rimLight.position.set(0, 2.6, -3.2);
    scene.add(rimLight);

    // Subtle studio floor podium receiving soft shadow
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.56, 0.03, 56),
      new THREE.MeshStandardMaterial({ color: 0xf0eee9, roughness: 0.9 }),
    );
    pedestal.position.set(0, -0.025, 0);
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const pivot = new THREE.Group();
    pivot.add(buildEditorialHumanFigure());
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

  useEffect(() => {
    const holder = garmentHolderRef.current;
    if (!holder) return;

    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }

    const { group, texture } = buildTailoredGarmentGroup(garmentType, fabric, details);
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
      {/* Dedicated non-overlapping top header bar for angle, fabric, and 3D/2D toggle */}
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
            hideBadges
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
