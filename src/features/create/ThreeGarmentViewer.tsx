import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import { GarmentModelPreview, type PreviewAngle } from './GarmentModelPreview';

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

interface BodyAnchors {
  neckY: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  hipsY: number;
  leftShoulder: THREE.Vector3;
  leftElbow: THREE.Vector3;
  leftWrist: THREE.Vector3;
  rightShoulder: THREE.Vector3;
  rightElbow: THREE.Vector3;
  rightWrist: THREE.Vector3;
  leftHip: THREE.Vector3;
  leftKnee: THREE.Vector3;
  leftAnkle: THREE.Vector3;
  rightHip: THREE.Vector3;
  rightKnee: THREE.Vector3;
  rightAnkle: THREE.Vector3;
}

const DEFAULT_ANCHORS: BodyAnchors = {
  neckY: 1.40,
  shoulderY: 1.35,
  chestY: 1.24,
  waistY: 1.04,
  hipsY: 0.90,
  leftShoulder: new THREE.Vector3(0.175, 1.345, -0.015),
  leftElbow: new THREE.Vector3(0.245, 1.105, -0.015),
  leftWrist: new THREE.Vector3(0.295, 0.865, 0.015),
  rightShoulder: new THREE.Vector3(-0.175, 1.345, -0.015),
  rightElbow: new THREE.Vector3(-0.245, 1.105, -0.015),
  rightWrist: new THREE.Vector3(-0.295, 0.865, 0.015),
  leftHip: new THREE.Vector3(0.092, 0.87, 0.0),
  leftKnee: new THREE.Vector3(0.096, 0.48, 0.005),
  leftAnkle: new THREE.Vector3(0.098, 0.09, -0.01),
  rightHip: new THREE.Vector3(-0.092, 0.87, 0.0),
  rightKnee: new THREE.Vector3(-0.096, 0.48, 0.005),
  rightAnkle: new THREE.Vector3(-0.098, 0.09, -0.01),
};

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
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
    grad.addColorStop(0, 'rgba(18, 18, 22, 0.22)');
    grad.addColorStop(0.55, 'rgba(18, 18, 22, 0.08)');
    grad.addColorStop(1, 'rgba(18, 18, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
    fold.addColorStop(0, 'rgba(0,0,0,0.045)');
    fold.addColorStop(0.5, 'rgba(255,255,255,0.055)');
    fold.addColorStop(1, 'rgba(0,0,0,0.045)');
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
    sheen.addColorStop(0.48, 'rgba(255,255,255,0.20)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.07)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 512);
  } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
    ctx.fillStyle = lineTone;
    for (let x = 4; x < 512; x += 9) {
      for (let y = 4; y < 512; y += 9) {
        ctx.beginPath();
        ctx.arc(x + (y % 18 ? 2 : 0), y, 1.2, 0, Math.PI * 2);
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
 * Creates a smooth anatomical lofted garment shell from horizontal elliptical slices.
 * Each slice specifies (y, rx, rz, zOffset, pleatAmp) so garments genuinely hug the human chest,
 * taper cleanly at the waist, flare softly over hips, and drape with realistic pleats on dresses/skirts.
 */
interface GarmentSlice {
  y: number;
  rx: number;
  rz: number;
  zOff?: number;
  pleat?: number;
}

function createLoftedShellGeometry(slices: GarmentSlice[], radialSegs = 48): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < slices.length; i++) {
    const s = slices[i]!;
    const v = i / Math.max(1, slices.length - 1);
    const zOff = s.zOff ?? 0;
    const pleat = s.pleat ?? 0;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const wave = pleat > 0 ? 1 + Math.sin(theta * 10) * pleat : 1;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Front (+Z) gets slight natural chest/drape fullness; back (-Z) follows spine contour
      const x = sinT * s.rx * wave;
      const z = cosT * s.rz * wave + zOff;

      positions.push(x, s.y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < slices.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Helper: builds a tapered cylinder segment aligned exactly from point `from` to point `to`.
 * Used to align sleeves directly along shoulder -> elbow -> wrist bones and trouser legs along hip -> knee -> ankle!
 */
function createLimbTube(
  from: THREE.Vector3,
  to: THREE.Vector3,
  rTop: number,
  rBot: number,
  material: THREE.Material,
  radialSegs = 24,
  openEnded = false,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.02, dir.length());
  const geom = new THREE.CylinderGeometry(rTop, rBot, len, radialSegs, 1, openEnded);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
  return mesh;
}

/**
 * Lightweight sculpted human figure used instantaneously while /models/xbot.glb streams in.
 */
function buildEditorialHumanFigure(): THREE.Group {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd8d5cf,
    roughness: 0.52,
    metalness: 0.04,
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 28, 22), skinMat);
  head.position.set(0, 1.59, 0.005);
  head.scale.set(0.84, 1.08, 0.92);
  group.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.058, 0.14, 20), skinMat);
  neck.position.set(0, 1.43, 0);
  group.add(neck);

  const torsoSlices: GarmentSlice[] = [
    { y: 0.80, rx: 0.145, rz: 0.095 },
    { y: 0.90, rx: 0.162, rz: 0.105 },
    { y: 1.05, rx: 0.128, rz: 0.088 },
    { y: 1.24, rx: 0.158, rz: 0.108 },
    { y: 1.35, rx: 0.172, rz: 0.092 },
    { y: 1.39, rx: 0.068, rz: 0.056 },
  ];
  group.add(new THREE.Mesh(createLoftedShellGeometry(torsoSlices, 32), skinMat));

  // Arms matching DEFAULT_ANCHORS
  group.add(createLimbTube(DEFAULT_ANCHORS.leftShoulder, DEFAULT_ANCHORS.leftElbow, 0.042, 0.036, skinMat, 16));
  group.add(createLimbTube(DEFAULT_ANCHORS.leftElbow, DEFAULT_ANCHORS.leftWrist, 0.034, 0.026, skinMat, 16));
  group.add(createLimbTube(DEFAULT_ANCHORS.rightShoulder, DEFAULT_ANCHORS.rightElbow, 0.042, 0.036, skinMat, 16));
  group.add(createLimbTube(DEFAULT_ANCHORS.rightElbow, DEFAULT_ANCHORS.rightWrist, 0.034, 0.026, skinMat, 16));

  // Legs matching DEFAULT_ANCHORS
  group.add(createLimbTube(DEFAULT_ANCHORS.leftHip, DEFAULT_ANCHORS.leftKnee, 0.072, 0.050, skinMat, 18));
  group.add(createLimbTube(DEFAULT_ANCHORS.leftKnee, DEFAULT_ANCHORS.leftAnkle, 0.048, 0.034, skinMat, 18));
  group.add(createLimbTube(DEFAULT_ANCHORS.rightHip, DEFAULT_ANCHORS.rightKnee, 0.072, 0.050, skinMat, 18));
  group.add(createLimbTube(DEFAULT_ANCHORS.rightKnee, DEFAULT_ANCHORS.rightAnkle, 0.048, 0.034, skinMat, 18));

  return group;
}

/**
 * Builds bone-anchored, anatomically tailored 3D garments specifically proportioned
 * for each garmentType (tshirt, hoodie, shirt, jacket, coat, dress, trousers, jeans, skirt).
 */
function buildTailoredGarmentGroup(
  garmentType: CreateGarmentType,
  fabric: FabricItem,
  details: CreateGarmentDetails,
  anchors: BodyAnchors,
): { group: THREE.Group; texture: THREE.CanvasTexture } {
  const group = new THREE.Group();
  const texture = buildFabricTexture(fabric, details);
  const fabricMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: fabric.texturePattern === 'satin' ? 0.28 : fabric.texturePattern === 'fleece' ? 0.88 : 0.72,
    metalness: fabric.texturePattern === 'satin' ? 0.14 : 0.02,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(fabric.secondaryHex),
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const hardwareMat = new THREE.MeshStandardMaterial({
    color: isLightHex(fabric.hex) ? 0x27272a : 0xe4e4e7,
    roughness: 0.28,
    metalness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.42,
  });

  // Fit ease calibrated per garment so T-shirts stay sleek and coats have proper layering room
  const fitEase =
    details.fit === 'oversized'
      ? 1.14
      : details.fit === 'relaxed'
        ? 1.07
        : details.fit === 'slim'
          ? 0.99
          : 1.02;

  const lenDelta =
    details.length === 'cropped'
      ? -0.10
      : details.length === 'elongated'
        ? 0.16
        : details.length === 'midi'
          ? 0.28
          : details.length === 'maxi'
            ? 0.46
            : 0;

  const isBottom = garmentType === 'trousers' || garmentType === 'jeans' || garmentType === 'skirt';

  if (isBottom) {
    const waistY = anchors.waistY - 0.01;
    if (garmentType === 'skirt') {
      const h = THREE.MathUtils.clamp(0.48 + lenDelta * 0.65, 0.30, 0.84);
      const bottomY = Math.max(0.12, waistY - h);
      const slices: GarmentSlice[] = [
        { y: bottomY, rx: 0.265 * fitEase, rz: 0.205 * fitEase, zOff: -0.014, pleat: 0.022 },
        { y: bottomY + h * 0.42, rx: 0.238 * fitEase, rz: 0.185 * fitEase, zOff: -0.016, pleat: 0.014 },
        { y: bottomY + h * 0.78, rx: 0.218 * fitEase, rz: 0.168 * fitEase, zOff: -0.018, pleat: 0.005 },
        { y: waistY - 0.02, rx: 0.186 * fitEase, rz: 0.146 * fitEase, zOff: -0.014 },
        { y: waistY + 0.03, rx: 0.172 * fitEase, rz: 0.136 * fitEase, zOff: -0.010 },
      ];
      group.add(new THREE.Mesh(createLoftedShellGeometry(slices, 52), fabricMat));

      // Contoured high waistband
      const wbSlices: GarmentSlice[] = [
        { y: waistY - 0.01, rx: 0.184 * fitEase, rz: 0.144 * fitEase, zOff: -0.012 },
        { y: waistY + 0.045, rx: 0.170 * fitEase, rz: 0.134 * fitEase, zOff: -0.010 },
      ];
      group.add(new THREE.Mesh(createLoftedShellGeometry(wbSlices, 40), trimMat));
    } else {
      // Trousers & Jeans: seamless tapered pelvis/hip shell + bone-aligned thigh->knee->ankle legs
      const pelvisSlices: GarmentSlice[] = [
        { y: anchors.hipsY - 0.19, rx: 0.192 * fitEase, rz: 0.156 * fitEase, zOff: -0.020 },
        { y: anchors.hipsY - 0.10, rx: 0.204 * fitEase, rz: 0.166 * fitEase, zOff: -0.020 },
        { y: anchors.hipsY, rx: 0.208 * fitEase, rz: 0.168 * fitEase, zOff: -0.020 },
        { y: waistY - 0.01, rx: 0.184 * fitEase, rz: 0.146 * fitEase, zOff: -0.014 },
        { y: waistY + 0.04, rx: 0.170 * fitEase, rz: 0.136 * fitEase, zOff: -0.010 },
      ];
      group.add(new THREE.Mesh(createLoftedShellGeometry(pelvisSlices, 44), fabricMat));

      const isJeans = garmentType === 'jeans';
      const thighR = (isJeans ? 0.118 : 0.124) * fitEase;
      const kneeR = (isJeans ? 0.094 : 0.100) * fitEase;
      const ankleR = (isJeans ? 0.080 : 0.088) * fitEase;

      const legPairs: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
        [anchors.leftHip, anchors.leftKnee, anchors.leftAnkle],
        [anchors.rightHip, anchors.rightKnee, anchors.rightAnkle],
      ];

      for (const [hip, knee, ankle] of legPairs) {
        const hipStart = hip.clone().add(new THREE.Vector3(0, 0.035, -0.012));
        const legEnd = ankle.clone().lerp(knee, details.length === 'cropped' ? 0.28 : 0.02);
        group.add(createLimbTube(hipStart, knee, thighR, kneeR, fabricMat, 26));
        const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(kneeR * 1.0, 20, 14), fabricMat);
        kneeCap.position.copy(knee);
        group.add(kneeCap);
        group.add(createLimbTube(knee, legEnd, kneeR, ankleR, fabricMat, 26));

        if (details.pockets === 'cargo') {
          const midThigh = hip.clone().lerp(knee, 0.52);
          const sideSign = hip.x >= 0 ? 1 : -1;
          const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.088), trimMat);
          cargo.position.set(midThigh.x + sideSign * (thighR * 0.90), midThigh.y, midThigh.z);
          group.add(cargo);
        }
      }
    }

    return { group, texture };
  }

  // ===== TOPS, OUTERWEAR & DRESSES =====
  const isTshirt = garmentType === 'tshirt';
  const isHoodie = garmentType === 'hoodie';
  const isShirt = garmentType === 'shirt';
  const isJacket = garmentType === 'jacket';
  const isCoat = garmentType === 'coat';
  const isDress = garmentType === 'dress';

  // Garment-specific shell thickness ease calibrated for zero chest/shoulder clipping across all types
  const shellEase = isTshirt
    ? 1.04 * fitEase
    : isShirt
      ? 1.05 * fitEase
      : isDress
        ? 1.05 * fitEase
        : isHoodie
          ? 1.07 * fitEase
          : isJacket
            ? 1.09 * fitEase
            : 1.11 * fitEase; // coat

  const baseBottomY = isCoat
    ? 0.44
    : isDress
      ? 0.48
      : isHoodie || isJacket
        ? 0.80
        : 0.82; // tshirt & shirt sit cleanly at mid-hip

  const bottomY = THREE.MathUtils.clamp(baseBottomY - lenDelta * 0.55, 0.18, 1.04);
  const topY = anchors.neckY + 0.015;
  const shoulderY = anchors.shoulderY + 0.015;
  const chestY = anchors.chestY;
  const waistY = anchors.waistY;
  const hipsY = anchors.hipsY;

  // Build anatomically contoured vertical slices with full posterior scapula & pelvis clearance
  const slices: GarmentSlice[] = [];

  if (isDress) {
    const skirtFlare = details.fit === 'slim' ? 1.18 : 1.48;
    slices.push(
      { y: bottomY, rx: 0.215 * shellEase * skirtFlare, rz: 0.170 * shellEase * skirtFlare, zOff: -0.014, pleat: 0.024 },
      { y: THREE.MathUtils.lerp(bottomY, hipsY, 0.55), rx: 0.210 * shellEase * ((skirtFlare + 1) / 2), rz: 0.165 * shellEase * ((skirtFlare + 1) / 2), zOff: -0.016, pleat: 0.014 },
      { y: hipsY, rx: 0.212 * shellEase, rz: 0.164 * shellEase, zOff: -0.018, pleat: 0.005 },
      { y: waistY, rx: 0.174 * shellEase, rz: 0.140 * shellEase, zOff: -0.010 },
      { y: chestY, rx: 0.200 * shellEase, rz: 0.164 * shellEase, zOff: 0.006 },
      { y: shoulderY, rx: 0.212 * shellEase, rz: 0.146 * shellEase, zOff: -0.008 },
      { y: topY, rx: 0.102, rz: 0.094, zOff: -0.008 },
    );
  } else if (isCoat) {
    const hemFlare = 1.18;
    slices.push(
      { y: bottomY, rx: 0.218 * shellEase * hemFlare, rz: 0.168 * shellEase * hemFlare, zOff: -0.012, pleat: 0.008 },
      { y: THREE.MathUtils.lerp(bottomY, hipsY, 0.5), rx: 0.212 * shellEase * 1.1, rz: 0.162 * shellEase * 1.1, zOff: -0.014 },
      { y: hipsY, rx: 0.210 * shellEase, rz: 0.160 * shellEase, zOff: -0.016 },
      { y: waistY, rx: 0.188 * shellEase, rz: 0.146 * shellEase, zOff: -0.012 },
      { y: chestY, rx: 0.204 * shellEase, rz: 0.164 * shellEase, zOff: 0.004 },
      { y: shoulderY, rx: 0.214 * shellEase, rz: 0.148 * shellEase, zOff: -0.008 },
      { y: topY, rx: 0.104, rz: 0.096, zOff: -0.008 },
    );
  } else {
    // T-shirt, Shirt, Hoodie, Jacket: sleek anatomical upper-body drape with zero chest/back/pelvis clipping
    const waistRatio = isTshirt || isShirt ? 0.90 : 0.96;
    const hemRatio = isHoodie || isJacket ? 0.96 : 1.0;
    slices.push(
      { y: bottomY, rx: 0.206 * shellEase * hemRatio, rz: 0.158 * shellEase * hemRatio, zOff: -0.016 },
      { y: Math.max(bottomY + 0.05, hipsY), rx: 0.210 * shellEase, rz: 0.162 * shellEase, zOff: -0.018 },
      { y: waistY, rx: 0.186 * shellEase * waistRatio, rz: 0.146 * shellEase * waistRatio, zOff: -0.010 },
      { y: chestY, rx: 0.202 * shellEase, rz: 0.166 * shellEase, zOff: 0.006 },
      { y: shoulderY, rx: 0.212 * shellEase, rz: 0.148 * shellEase, zOff: -0.008 },
      { y: topY, rx: 0.102, rz: 0.094, zOff: -0.008 },
    );
  }

  // Ensure slices are strictly increasing in Y
  const orderedSlices = slices.sort((a, b) => a.y - b.y);
  group.add(new THREE.Mesh(createLoftedShellGeometry(orderedSlices, 52), fabricMat));

  // Ribbed hem band on Hoodie & Jacket for authentic tailored finish
  if (isHoodie || isJacket) {
    const ribSlices: GarmentSlice[] = [
      { y: bottomY - 0.025, rx: 0.192 * shellEase, rz: 0.146 * shellEase, zOff: -0.015 },
      { y: bottomY + 0.02, rx: 0.200 * shellEase, rz: 0.154 * shellEase, zOff: -0.016 },
    ];
    group.add(new THREE.Mesh(createLoftedShellGeometry(ribSlices, 44), trimMat));
  }

  // ===== BONE-ALIGNED SLEEVES (FOLLOW EXACT SHOULDER -> ELBOW -> WRIST VECTORS!) =====
  if (details.sleeves !== 'sleeveless') {
    const isShort = details.sleeves === 'short';
    const baseSleeveR = (isTshirt ? 0.058 : isShirt ? 0.060 : isHoodie || isCoat || isJacket ? 0.072 : 0.064) * fitEase;
    const elbowR = baseSleeveR * 0.84;
    const wristR = baseSleeveR * (details.cuffs === 'ribbed' ? 0.62 : 0.74);

    const armPairs: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
      [anchors.leftShoulder, anchors.leftElbow, anchors.leftWrist],
      [anchors.rightShoulder, anchors.rightElbow, anchors.rightWrist],
    ];

    for (const [sh, el, wr] of armPairs) {
      // Smooth rounded shoulder cap fully enveloping deltoid dome and blending into torso yoke
      const capR = Math.max(baseSleeveR * 1.18, 0.078 * fitEase);
      const shCap = new THREE.Mesh(new THREE.SphereGeometry(capR, 20, 16), fabricMat);
      shCap.position.copy(sh).add(new THREE.Vector3(sh.x > 0 ? -0.012 : 0.012, 0.018, -0.004));
      shCap.scale.set(1.06, 0.98, 0.96);
      group.add(shCap);

      if (isShort) {
        // Short T-shirt / summer sleeve ends cleanly mid-bicep along the exact upper-arm vector
        const shortEnd = sh.clone().lerp(el, 0.62);
        group.add(createLimbTube(sh, shortEnd, Math.max(baseSleeveR, 0.066 * fitEase), baseSleeveR * 0.94, fabricMat, 24, true));
      } else {
        // Full 2-segment articulated sleeve: shoulder -> elbow -> wrist
        group.add(createLimbTube(sh, el, baseSleeveR, elbowR, fabricMat, 24));
        const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(elbowR * 0.99, 18, 14), fabricMat);
        elbowCap.position.copy(el);
        group.add(elbowCap);

        const cuffStart = el.clone().lerp(wr, details.cuffs !== 'none' ? 0.86 : 0.98);
        group.add(createLimbTube(el, cuffStart, elbowR, wristR, fabricMat, 24));

        if (details.cuffs !== 'none') {
          const cuffEnd = el.clone().lerp(wr, 1.0);
          group.add(createLimbTube(cuffStart, cuffEnd, wristR * 1.02, wristR * 0.88, trimMat, 22));
        }
      }
    }
  }

  // ===== COLLAR / NECKLINE / HOOD =====
  const frontZ = (isCoat || isJacket ? 0.138 : 0.132) * shellEase;

  if (details.hood || details.collar === 'hood') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.142 * fitEase, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
      trimMat,
    );
    hood.position.set(0, topY + 0.02, -0.068);
    hood.rotation.x = -0.52;
    group.add(hood);
  } else if (details.collar === 'stand') {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.086, 0.068, 28, 1, true), trimMat);
    stand.position.set(0, topY + 0.024, -0.004);
    group.add(stand);
  } else if (details.collar === 'lapel' || details.collar === 'classic') {
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.080, 0.014, 12, 28), trimMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.set(0, topY + 0.004, -0.004);
    group.add(collarRing);

    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.064, isShirt ? 0.14 : 0.22, 0.014), trimMat);
      lapel.position.set(side * 0.056, topY - (isShirt ? 0.08 : 0.12), frontZ * 0.94);
      lapel.rotation.z = side * -0.26;
      lapel.rotation.y = side * 0.24;
      group.add(lapel);
    }
    if (details.collar === 'lapel') {
      const piping = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.20, 0.016), accentMat);
      piping.position.set(-0.032, topY - 0.12, frontZ * 0.97);
      piping.rotation.z = 0.24;
      group.add(piping);
    }
  } else {
    // Crisp ribbed crewneck collar (T-shirt / Dress / Crew)
    const neckRib = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 12, 32), trimMat);
    neckRib.rotation.x = Math.PI / 2;
    neckRib.position.set(0, topY + 0.002, -0.004);
    neckRib.scale.set(1.0, 0.85, 1.0);
    group.add(neckRib);
  }

  // ===== FRONT ZIPPER, BUTTONS & POCKETS (CONTOURED TO CHEST/TORSO SURFACE) =====
  const bodyH = topY - bottomY;

  if (details.zipper !== 'none' && details.zipper !== 'hidden_side') {
    const zipH = details.zipper === 'half_zip' ? bodyH * 0.42 : bodyH - 0.04;
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.010, zipH, 0.008), hardwareMat);
    zip.position.set(0, topY - 0.03 - zipH / 2, frontZ * 0.98);
    group.add(zip);
  }

  if (details.buttons !== 'none' && details.buttons !== 'concealed') {
    const count = Math.min(5, Math.max(2, Math.floor(bodyH * 4.5)));
    for (let i = 0; i < count; i++) {
      const btnY = topY - 0.14 - i * 0.105;
      if (btnY < bottomY + 0.06) break;
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.006, 16), hardwareMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, btnY, frontZ * 0.98);
      group.add(btn);
    }
  }

  if (details.pockets !== 'none') {
    if (details.pockets === 'kangaroo') {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.19 * fitEase, 0.12, 0.014), trimMat);
      pouch.position.set(0, bottomY + Math.min(0.18, bodyH * 0.28), frontZ * 0.96);
      group.add(pouch);
    } else {
      const pH = details.pockets === 'cargo' ? 0.11 : details.pockets === 'welt' ? 0.018 : 0.095;
      const pW = details.pockets === 'cargo' ? 0.088 : 0.076;
      const pY = details.pockets === 'patch' ? chestY - 0.04 : bottomY + Math.min(0.24, bodyH * 0.30);
      for (const side of [-1, 1]) {
        const pMesh = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, 0.010), trimMat);
        pMesh.position.set(side * 0.082 * fitEase, pY, frontZ * 0.95);
        pMesh.rotation.y = side * 0.22;
        group.add(pMesh);
      }
    }
  }

  return { group, texture };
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

/**
 * Poses Mixamo xbot.glb into its built-in relaxed standing "idle" stance (arms hanging naturally
 * down at its sides, NEVER T-pose) and extracts normalized world-space joint anchors using
 * colon-agnostic bone lookup (Three.js GLTFLoader strips ":" from Mixamo bone names!).
 */
function applyFashionPoseAndExtractAnchors(
  model: THREE.Object3D,
  animations?: THREE.AnimationClip[],
): { anchors: BodyAnchors; mixer: THREE.AnimationMixer | null } {
  let mixer: THREE.AnimationMixer | null = null;
  const idleClip = animations?.find((clip) => clip.name.toLowerCase() === 'idle') ?? animations?.[0];
  if (idleClip) {
    mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(idleClip);
    action.play();
    mixer.update(0.05);
    model.updateMatrixWorld(true);
  }

  // Normalize GLB height to 1.70 units with feet resting at y = 0
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (size.y > 0.01) {
    const normScale = 1.70 / size.y;
    model.scale.setScalar(normScale);
    model.position.set(
      -center.x * normScale,
      -box.min.y * normScale,
      -center.z * normScale,
    );
    model.updateMatrixWorld(true);
  }

  // Colon-agnostic bone map (handles both "mixamorig:LeftArm" and sanitized "mixamorigLeftArm")
  const bones = new Map<string, THREE.Object3D>();
  model.traverse((node) => {
    if (node.name) {
      bones.set(node.name.replace(/[^a-z0-9]/gi, '').toLowerCase(), node);
    }
  });

  const getPos = (suffix: string, fallback: THREE.Vector3): THREE.Vector3 => {
    const key = suffix.toLowerCase();
    for (const [name, obj] of bones.entries()) {
      if (name === key || name.endsWith(key)) {
        const v = new THREE.Vector3();
        obj.getWorldPosition(v);
        return v;
      }
    }
    return fallback.clone();
  };

  const neck = getPos('mixamorigneck', new THREE.Vector3(0, DEFAULT_ANCHORS.neckY, 0));
  const spine2 = getPos('mixamorigspine2', new THREE.Vector3(0, DEFAULT_ANCHORS.chestY, 0));
  const spine = getPos('mixamorigspine', new THREE.Vector3(0, DEFAULT_ANCHORS.waistY, 0));
  const hips = getPos('mixamorighips', new THREE.Vector3(0, DEFAULT_ANCHORS.hipsY, 0));

  const leftShoulder = getPos('mixamorigleftarm', DEFAULT_ANCHORS.leftShoulder);
  const rightShoulder = getPos('mixamorigrightarm', DEFAULT_ANCHORS.rightShoulder);

  return {
    mixer,
    anchors: {
      neckY: neck.y,
      shoulderY: (leftShoulder.y + rightShoulder.y) / 2,
      chestY: spine2.y + 0.04,
      waistY: spine.y,
      hipsY: hips.y,
      leftShoulder,
      leftElbow: getPos('mixamorigleftforearm', DEFAULT_ANCHORS.leftElbow),
      leftWrist: getPos('mixamoriglefthand', DEFAULT_ANCHORS.leftWrist),
      rightShoulder,
      rightElbow: getPos('mixamorigrightforearm', DEFAULT_ANCHORS.rightElbow),
      rightWrist: getPos('mixamorigrighthand', DEFAULT_ANCHORS.rightWrist),
      leftHip: getPos('mixamorigleftupleg', DEFAULT_ANCHORS.leftHip),
      leftKnee: getPos('mixamorigleftleg', DEFAULT_ANCHORS.leftKnee),
      leftAnkle: getPos('mixamorigleftfoot', DEFAULT_ANCHORS.leftAnkle),
      rightHip: getPos('mixamorigrightupleg', DEFAULT_ANCHORS.rightHip),
      rightKnee: getPos('mixamorigrightleg', DEFAULT_ANCHORS.rightKnee),
      rightAnkle: getPos('mixamorigrightfoot', DEFAULT_ANCHORS.rightAnkle),
    },
  };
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
  const [webglFailed, setWebglFailed] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [glbReady, setGlbReady] = useState(false);
  const [bodyAnchors, setBodyAnchors] = useState<BodyAnchors>(DEFAULT_ANCHORS);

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

    // Resilient WebGL initialization for iOS Safari & Telegram WKWebView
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
    renderer.toneMappingExposure = 1.08;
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

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    camera.position.set(0, 0.96, 3.65);
    camera.lookAt(0, 0.88, 0);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xe5e2dc, 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.25);
    keyLight.position.set(2.2, 3.6, 2.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xede9fe, 0.62);
    fillLight.position.set(-2.6, 1.9, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.78);
    rimLight.position.set(0, 2.6, -3.2);
    scene.add(rimLight);

    const shadowTex = buildFloorShadowTexture();
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 48),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.002, 0);
    scene.add(shadowDisc);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.58, 0.025, 56),
      new THREE.MeshStandardMaterial({ color: 0xefede8, roughness: 0.9 }),
    );
    pedestal.position.set(0, -0.015, 0);
    scene.add(pedestal);

    const pivot = new THREE.Group();
    const figureRoot = new THREE.Group();
    figureRoot.scale.copy(targetScaleRef.current);

    const bodyHolder = new THREE.Group();
    bodyHolder.add(buildEditorialHumanFigure());
    figureRoot.add(bodyHolder);

    const garmentHolder = new THREE.Group();
    figureRoot.add(garmentHolder);

    pivot.add(figureRoot);
    scene.add(pivot);

    pivotRef.current = pivot;
    figureRootRef.current = figureRoot;
    garmentHolderRef.current = garmentHolder;

    let cancelled = false;
    let activeMixer: THREE.AnimationMixer | null = null;
    const glbMannequinMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3cd,
      roughness: 0.48,
      metalness: 0.05,
    });
    const glbAccentMat = new THREE.MeshStandardMaterial({
      color: 0xbcb8b0,
      roughness: 0.52,
      metalness: 0.08,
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
            node.material = name.includes('joint') ? glbAccentMat : glbMannequinMat;
          }
        });

        // Pose xbot.glb into natural standing idle stance and extract exact sanitized bone anchors
        const { anchors: extractedAnchors, mixer } = applyFashionPoseAndExtractAnchors(model, gltf.animations);
        activeMixer = mixer;

        while (bodyHolder.children.length > 0) {
          const child = bodyHolder.children[0]!;
          bodyHolder.remove(child);
          disposeGroup(child);
        }
        bodyHolder.add(model);
        setBodyAnchors(extractedAnchors);
        setGlbReady(true);
      },
      undefined,
      () => {
        // Keep clean sculpted procedural figure if GLB fails to load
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
        currentRotRef.current += diff * 0.14;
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
      activeMixer?.stopAllAction();
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer!.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposeGroup(bodyHolder);
      glbMannequinMat.dispose();
      glbAccentMat.dispose();
      shadowTex.dispose();
      renderer!.dispose();
      pivotRef.current = null;
      figureRootRef.current = null;
      garmentHolderRef.current = null;
    };
  }, [viewMode, webglFailed]);

  useEffect(() => {
    const holder = garmentHolderRef.current;
    if (!holder) return;

    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }

    const { group, texture } = buildTailoredGarmentGroup(garmentType, fabric, details, bodyAnchors);
    holder.add(group);

    return () => {
      disposeGroup(group);
      texture.dispose();
    };
  }, [garmentType, fabric, details, bodyAnchors, viewMode, webglFailed]);

  const fallbackAngle: PreviewAngle =
    directionIndex === 0 ? 'front' : directionIndex === 2 ? 'back' : 'side';
  const use2d = webglFailed || viewMode === '2d';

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
            {glbReady && !use2d ? ' · 3D Mesh' : ''}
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
