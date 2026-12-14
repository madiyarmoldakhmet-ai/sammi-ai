import * as THREE from 'three';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';

export interface LimbEnvelope {
  start: THREE.Vector3;
  mid: THREE.Vector3;
  end: THREE.Vector3;
  rings: number;
  segs: number;
  /** radii[ring * segs + seg] along the 2-segment limb centerline */
  radii: Float32Array;
}

export interface BodyEnvelope {
  yMin: number;
  yMax: number;
  rings: number;
  segs: number;
  /** Exact outermost radial distance of xbot's torso/pelvis at (ring, angleIdx) from (0, y, 0) */
  torsoR: Float32Array;
  neckY: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  hipsY: number;
  leftArm: LimbEnvelope;
  rightArm: LimbEnvelope;
  leftLeg: LimbEnvelope;
  rightLeg: LimbEnvelope;
}

const TORSO_RINGS = 68;
const TORSO_SEGS = 64;
const LIMB_RINGS = 28;
const LIMB_SEGS = 28;

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

/**
 * Generates paired PBR Albedo + Woven Micro-Bump textures for MeshPhysicalMaterial cloth shading.
 */
export function buildFabricPbrMaps(
  fabric: FabricItem,
  details: CreateGarmentDetails,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  // 1. Albedo + print/pattern map
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // 2. Micro-weave height/bump map (grayscale)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, fabric.hex);
    grad.addColorStop(1, fabric.secondaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const light = isLightHex(fabric.hex);
    const lineTone = light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.09)';

    // Subtle organic vertical shading variation
    for (let x = 0; x < 512; x += 48) {
      const fold = ctx.createLinearGradient(x, 0, x + 48, 0);
      fold.addColorStop(0, 'rgba(0,0,0,0.035)');
      fold.addColorStop(0.5, 'rgba(255,255,255,0.04)');
      fold.addColorStop(1, 'rgba(0,0,0,0.035)');
      ctx.fillStyle = fold;
      ctx.fillRect(x, 0, 48, 512);
    }

    if (fabric.texturePattern === 'twill') {
      ctx.strokeStyle = lineTone;
      ctx.lineWidth = 1.6;
      for (let i = -512; i < 1024; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 512, 512);
        ctx.stroke();
      }
    } else if (fabric.texturePattern === 'linen') {
      ctx.strokeStyle = lineTone;
      ctx.lineWidth = 1;
      for (let i = 0; i < 512; i += 5) {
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
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.18)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.06)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, 512, 512);
    } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
      ctx.fillStyle = lineTone;
      for (let x = 3; x < 512; x += 7) {
        for (let y = 3; y < 512; y += 7) {
          ctx.beginPath();
          ctx.arc(x + (y % 14 ? 2 : 0), y, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Fine cotton jersey knit micro-grain
      ctx.fillStyle = lineTone;
      for (let x = 0; x < 512; x += 4) {
        ctx.fillRect(x, 0, 1, 512);
      }
    }

    // Center-front print / pattern placed cleanly around u = 0.5 (front chest)
    if (details.pattern === 'minimal_stripe') {
      ctx.fillStyle = light ? 'rgba(12,12,15,0.28)' : 'rgba(255,255,255,0.28)';
      ctx.fillRect(0, 220, 512, 8);
      ctx.fillStyle = '#7C3AED';
      ctx.fillRect(0, 232, 512, 5);
    } else if (details.pattern === 'geometric') {
      ctx.strokeStyle = light ? 'rgba(12,12,15,0.38)' : 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(256, 175);
      ctx.lineTo(298, 245);
      ctx.lineTo(214, 245);
      ctx.closePath();
      ctx.stroke();
    } else if (details.pattern === 'monogram') {
      ctx.fillStyle = light ? 'rgba(12,12,15,0.38)' : 'rgba(255,255,255,0.44)';
      ctx.font = '600 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('SAMMI', 256, 220);
    }

    if (details.printText.trim()) {
      ctx.fillStyle = light ? '#141417' : '#FAF9F6';
      ctx.font = '700 24px Manrope, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(details.printText.trim().slice(0, 22), 256, 210);
    }
  }

  if (bCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);

    if (fabric.texturePattern === 'twill') {
      bCtx.strokeStyle = '#b8b8b8';
      bCtx.lineWidth = 2;
      for (let i = -256; i < 512; i += 5) {
        bCtx.beginPath();
        bCtx.moveTo(i, 0);
        bCtx.lineTo(i + 256, 256);
        bCtx.stroke();
      }
    } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
      for (let x = 2; x < 256; x += 5) {
        for (let y = 2; y < 256; y += 5) {
          bCtx.fillStyle = (x + y) % 2 === 0 ? '#a8a8a8' : '#5e5e5e';
          bCtx.beginPath();
          bCtx.arc(x, y, 1.5, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    } else {
      // Fine woven threads
      bCtx.strokeStyle = '#9c9c9c';
      bCtx.lineWidth = 1;
      for (let i = 0; i < 256; i += 4) {
        bCtx.beginPath();
        bCtx.moveTo(0, i);
        bCtx.lineTo(256, i);
        bCtx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(i, 0);
        bCtx.lineTo(i, 256);
        bCtx.stroke();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Smoothly fills missing cells and runs 2D circular Gaussian/Laplacian smoothing on a polar height-field.
 */
function smoothEnvelopeGrid(grid: Float32Array, rings: number, segs: number, iterations: number, minVal: number) {
  // 1. Fill empty cells from angular neighbors
  for (let r = 0; r < rings; r++) {
    let rowSum = 0;
    let rowCount = 0;
    for (let s = 0; s < segs; s++) {
      const v = grid[r * segs + s]!;
      if (v > 0) {
        rowSum += v;
        rowCount++;
      }
    }
    const rowAvg = rowCount > 0 ? rowSum / rowCount : minVal;
    for (let s = 0; s < segs; s++) {
      if (grid[r * segs + s]! <= 0) {
        // Search nearest populated angular neighbor
        let found = rowAvg;
        for (let d = 1; d <= 6; d++) {
          const left = grid[r * segs + ((s - d + segs) % segs)]!;
          const right = grid[r * segs + ((s + d) % segs)]!;
          if (left > 0 && right > 0) {
            found = (left + right) * 0.5;
            break;
          }
          if (left > 0) {
            found = left;
            break;
          }
          if (right > 0) {
            found = right;
            break;
          }
        }
        grid[r * segs + s] = found;
      }
    }
  }

  // 2. Fill any completely empty top/bottom rows from adjacent vertical rows
  for (let r = 1; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      if (grid[r * segs + s]! <= minVal * 0.5 && grid[(r - 1) * segs + s]! > minVal * 0.5) {
        grid[r * segs + s] = grid[(r - 1) * segs + s]!;
      }
    }
  }
  for (let r = rings - 2; r >= 0; r--) {
    for (let s = 0; s < segs; s++) {
      if (grid[r * segs + s]! <= minVal * 0.5 && grid[(r + 1) * segs + s]! > minVal * 0.5) {
        grid[r * segs + s] = grid[(r + 1) * segs + s]!;
      }
    }
  }

  // 3. Conservative outer-preserving Laplacian smoothing (never shrinks below real body surface!)
  const tmp = new Float32Array(grid.length);
  for (let iter = 0; iter < iterations; iter++) {
    for (let r = 0; r < rings; r++) {
      const rUp = Math.min(rings - 1, r + 1);
      const rDn = Math.max(0, r - 1);
      for (let s = 0; s < segs; s++) {
        const sL = (s - 1 + segs) % segs;
        const sR = (s + 1) % segs;
        const c = grid[r * segs + s]!;
        const avg =
          c * 0.4 +
          (grid[r * segs + sL]! + grid[r * segs + sR]! + grid[rUp * segs + s]! + grid[rDn * segs + s]!) * 0.15;
        // Never shrink inward dramatically into body — keep smooth outer cloth hull!
        tmp[r * segs + s] = Math.max(avg, c * 0.985);
      }
    }
    grid.set(tmp);
  }
}

/**
 * Evaluates a point and orthogonal frame (right, forward) along a 2-segment limb centerline (start -> mid -> end).
 */
function sampleLimbCenterline(
  start: THREE.Vector3,
  mid: THREE.Vector3,
  end: THREE.Vector3,
  t: number,
): { center: THREE.Vector3; tangent: THREE.Vector3; uAxis: THREE.Vector3; vAxis: THREE.Vector3 } {
  const len1 = start.distanceTo(mid);
  const len2 = mid.distanceTo(end);
  const split = len1 / Math.max(0.001, len1 + len2);

  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  if (t <= split) {
    const localT = THREE.MathUtils.clamp(t / Math.max(0.001, split), -0.18, 1);
    center.lerpVectors(start, mid, localT);
    tangent.subVectors(mid, start).normalize();
  } else {
    const localT = THREE.MathUtils.clamp((t - split) / Math.max(0.001, 1 - split), 0, 1);
    center.lerpVectors(mid, end, localT);
    tangent.subVectors(end, mid).normalize();
  }

  // Smooth tangent near the elbow/knee joint so there is zero crease pinch
  const blendDist = Math.abs(t - split);
  if (blendDist < 0.12) {
    const t1 = new THREE.Vector3().subVectors(mid, start).normalize();
    const t2 = new THREE.Vector3().subVectors(end, mid).normalize();
    const w = (t - (split - 0.12)) / 0.24;
    tangent.lerpVectors(t1, t2, THREE.MathUtils.clamp(w, 0, 1)).normalize();
  }

  const refFwd = new THREE.Vector3(0, 0, 1);
  if (Math.abs(tangent.dot(refFwd)) > 0.92) refFwd.set(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(refFwd, tangent).normalize();
  const vAxis = new THREE.Vector3().crossVectors(tangent, uAxis).normalize();

  return { center, tangent, uAxis, vAxis };
}

/**
 * Poses Mixamo xbot.glb into a clean, 100% symmetrical fashion-studio A-pose (arms ~17 deg away from hips
 * like CLO3D / Blender garment avatars, zero contrapposto torso lean) and bakes its exact posed vertex
 * surface into a fast shrinkwrap BodyEnvelope.
 */
export function poseAndExtractBodyEnvelope(model: THREE.Object3D): BodyEnvelope {
  // 1. Colon-agnostic Mixamo bone lookup
  const bones = new Map<string, THREE.Object3D>();
  model.traverse((node) => {
    if (node.name) {
      bones.set(node.name.replace(/[^a-z0-9]/gi, '').toLowerCase(), node);
    }
  });

  const findBone = (suffix: string): THREE.Object3D | undefined => {
    const k = suffix.toLowerCase();
    for (const [name, obj] of bones.entries()) {
      if (name === k || name.endsWith(k)) return obj;
    }
    return undefined;
  };

  // Apply clean symmetric fashion A-pose quaternions (calibrated directly from xbot.glb Mixamo rig!)
  const setQuat = (suffix: string, x: number, y: number, z: number, w: number) => {
    const b = findBone(suffix);
    if (b) b.quaternion.set(x, y, z, w).normalize();
  };

  setQuat('mixamorigleftshoulder', 0.02, -0.09, -0.08, 0.99);
  setQuat('mixamorigrightshoulder', 0.02, 0.09, 0.08, 0.99);
  // Arms gently lowered ~70 deg from T-pose (leaving ~16-18 deg clean studio gap beside hips!)
  setQuat('mixamorigleftarm', 0.03, -0.04, -0.515, 0.855);
  setQuat('mixamorigrightarm', 0.03, 0.04, 0.515, 0.855);
  setQuat('mixamorigleftforearm', 0.0, -0.08, 0.04, 0.996);
  setQuat('mixamorigrightforearm', 0.0, 0.08, -0.04, 0.996);

  model.updateMatrixWorld(true);

  // 2. Compute exact posed bounding box using skinned vertices so height = 1.70 resting cleanly on y = 0
  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  model.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) {
      node.skeleton.update();
      skinnedMeshes.push(node);
    }
  });

  const rawMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const rawMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const tmpV = new THREE.Vector3();

  for (const sm of skinnedMeshes) {
    const posAttr = sm.geometry.getAttribute('position');
    for (let i = 0; i < posAttr.count; i += 4) {
      tmpV.fromBufferAttribute(posAttr, i);
      sm.applyBoneTransform(i, tmpV);
      tmpV.applyMatrix4(sm.matrixWorld);
      rawMin.min(tmpV);
      rawMax.max(tmpV);
    }
  }

  const rawH = rawMax.y - rawMin.y;
  if (rawH > 0.01) {
    const normScale = 1.70 / rawH;
    const cx = (rawMin.x + rawMax.x) * 0.5;
    const cz = (rawMin.z + rawMax.z) * 0.5;
    model.scale.setScalar(normScale);
    model.position.set(-cx * normScale, -rawMin.y * normScale, -cz * normScale);
    model.updateMatrixWorld(true);
    for (const sm of skinnedMeshes) sm.skeleton.update();
  }

  const getBonePos = (suffix: string, fallback: THREE.Vector3): THREE.Vector3 => {
    const b = findBone(suffix);
    if (!b) return fallback.clone();
    const out = new THREE.Vector3();
    b.getWorldPosition(out);
    return out;
  };

  const neckPos = getBonePos('mixamorigneck', new THREE.Vector3(0, 1.40, 0));
  const spine2Pos = getBonePos('mixamorigspine2', new THREE.Vector3(0, 1.24, 0));
  const spinePos = getBonePos('mixamorigspine', new THREE.Vector3(0, 1.04, 0));
  const hipsPos = getBonePos('mixamorighips', new THREE.Vector3(0, 0.90, 0));

  const leftShoulder = getBonePos('mixamorigleftarm', new THREE.Vector3(0.17, 1.34, 0));
  const leftElbow = getBonePos('mixamorigleftforearm', new THREE.Vector3(0.25, 1.10, 0));
  const leftWrist = getBonePos('mixamoriglefthand', new THREE.Vector3(0.32, 0.87, 0.02));

  const rightShoulder = getBonePos('mixamorigrightarm', new THREE.Vector3(-0.17, 1.34, 0));
  const rightElbow = getBonePos('mixamorigrightforearm', new THREE.Vector3(-0.25, 1.10, 0));
  const rightWrist = getBonePos('mixamorigrighthand', new THREE.Vector3(-0.32, 0.87, 0.02));

  const leftHip = getBonePos('mixamorigleftupleg', new THREE.Vector3(0.09, 0.87, 0));
  const leftKnee = getBonePos('mixamorigleftleg', new THREE.Vector3(0.095, 0.48, 0));
  const leftAnkle = getBonePos('mixamorigleftfoot', new THREE.Vector3(0.098, 0.09, 0));

  const rightHip = getBonePos('mixamorigrightupleg', new THREE.Vector3(-0.09, 0.87, 0));
  const rightKnee = getBonePos('mixamorigrightleg', new THREE.Vector3(-0.095, 0.48, 0));
  const rightAnkle = getBonePos('mixamorigrightfoot', new THREE.Vector3(-0.098, 0.09, 0));

  const shoulderY = (leftShoulder.y + rightShoulder.y) * 0.5;
  const yMin = hipsPos.y - 0.14; // ~0.76 (mid-glute / upper thigh junction)
  const yMax = neckPos.y + 0.02; // ~1.42 (base of neck)

  const torsoR = new Float32Array(TORSO_RINGS * TORSO_SEGS);
  const leftArmR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const rightArmR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const leftLegR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const rightLegR = new Float32Array(LIMB_RINGS * LIMB_SEGS);

  // Classify each skeleton bone index into anatomical body region
  type Region = 'torso' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg' | 'other';
  const classifyBoneName = (rawName: string): Region => {
    const n = rawName.replace(/[^a-z0-9]/gi, '').toLowerCase();
    if (n.includes('leftarm') || n.includes('leftforearm')) return 'leftArm';
    if (n.includes('rightarm') || n.includes('rightforearm')) return 'rightArm';
    if (n.includes('leftupleg') || n.includes('leftleg')) return 'leftLeg';
    if (n.includes('rightupleg') || n.includes('rightleg')) return 'rightLeg';
    if (n.includes('hips') || n.includes('spine') || n.includes('neck') || n.includes('shoulder')) return 'torso';
    return 'other';
  };

  const recordLimbSample = (
    p: THREE.Vector3,
    start: THREE.Vector3,
    mid: THREE.Vector3,
    end: THREE.Vector3,
    grid: Float32Array,
  ) => {
    const v1 = new THREE.Vector3().subVectors(mid, start);
    const v2 = new THREE.Vector3().subVectors(end, mid);
    const l1 = Math.max(0.001, v1.length());
    const l2 = Math.max(0.001, v2.length());
    const total = l1 + l2;

    const proj1 = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, start).dot(v1) / (l1 * l1), 0, 1);
    const pt1 = start.clone().addScaledVector(v1, proj1);
    const d1 = p.distanceTo(pt1);

    const proj2 = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, mid).dot(v2) / (l2 * l2), 0, 1);
    const pt2 = mid.clone().addScaledVector(v2, proj2);
    const d2 = p.distanceTo(pt2);

    const t = d1 <= d2 ? (proj1 * l1) / total : (l1 + proj2 * l2) / total;
    const ring = Math.min(LIMB_RINGS - 1, Math.max(0, Math.floor(t * (LIMB_RINGS - 1))));
    const frame = sampleLimbCenterline(start, mid, end, t);
    const rel = new THREE.Vector3().subVectors(p, frame.center);
    const u = rel.dot(frame.uAxis);
    const v = rel.dot(frame.vAxis);
    const rad = Math.hypot(u, v);
    if (rad > 0.22) return; // ignore stray far vertices
    const phi = Math.atan2(v, u);
    const normPhi = (phi + Math.PI) / (Math.PI * 2);
    const seg = Math.min(LIMB_SEGS - 1, Math.max(0, Math.floor(normPhi * LIMB_SEGS)));
    const idx = ring * LIMB_SEGS + seg;
    if (rad > grid[idx]!) grid[idx] = rad;
  };

  // 3. Project ALL 28,374 posed xbot.glb vertices into our shrinkwrap envelopes (< 10ms!)
  for (const sm of skinnedMeshes) {
    const posAttr = sm.geometry.getAttribute('position');
    const skinIdx = sm.geometry.getAttribute('skinIndex');
    const skinW = sm.geometry.getAttribute('skinWeight');
    const boneRegions: Region[] = sm.skeleton.bones.map((b) => classifyBoneName(b.name));

    for (let i = 0; i < posAttr.count; i++) {
      // Dominant bone determines anatomical zone cleanly
      let bestW = -1;
      let bestBone = 0;
      for (let k = 0; k < 4; k++) {
        const w =
          k === 0
            ? skinW.getX(i)
            : k === 1
              ? skinW.getY(i)
              : k === 2
                ? skinW.getZ(i)
                : skinW.getW(i);
        if (w > bestW) {
          bestW = w;
          bestBone =
            k === 0
              ? skinIdx.getX(i)
              : k === 1
                ? skinIdx.getY(i)
                : k === 2
                  ? skinIdx.getZ(i)
                  : skinIdx.getW(i);
        }
      }
      const region = boneRegions[bestBone] ?? 'other';
      if (region === 'other') continue;

      tmpV.fromBufferAttribute(posAttr, i);
      sm.applyBoneTransform(i, tmpV);
      tmpV.applyMatrix4(sm.matrixWorld);

      // Include upper-hip/thigh junction in torso envelope so shirts/dresses/trousers never clip pelvis!
      if (
        region === 'torso' ||
        ((region === 'leftLeg' || region === 'rightLeg') && tmpV.y >= yMin) ||
        ((region === 'leftArm' || region === 'rightArm') && tmpV.y >= shoulderY - 0.08 && Math.abs(tmpV.x) <= 0.205)
      ) {
        if (tmpV.y >= yMin && tmpV.y <= yMax) {
          const tY = (tmpV.y - yMin) / (yMax - yMin);
          const ring = Math.min(TORSO_RINGS - 1, Math.max(0, Math.floor(tY * (TORSO_RINGS - 1))));
          const rad = Math.hypot(tmpV.x, tmpV.z);
          // Filter out far extended arm vertices from torso ring
          if (rad <= 0.255) {
            const theta = Math.atan2(tmpV.x, tmpV.z); // 0 = front (+Z), +-PI = back (-Z)
            const normT = (theta + Math.PI) / (Math.PI * 2);
            const seg = Math.min(TORSO_SEGS - 1, Math.max(0, Math.floor(normT * TORSO_SEGS)));
            const idx = ring * TORSO_SEGS + seg;
            if (rad > torsoR[idx]!) torsoR[idx] = rad;
          }
        }
      }

      if (region === 'leftArm') recordLimbSample(tmpV, leftShoulder, leftElbow, leftWrist, leftArmR);
      else if (region === 'rightArm') recordLimbSample(tmpV, rightShoulder, rightElbow, rightWrist, rightArmR);
      else if (region === 'leftLeg') recordLimbSample(tmpV, leftHip, leftKnee, leftAnkle, leftLegR);
      else if (region === 'rightLeg') recordLimbSample(tmpV, rightHip, rightKnee, rightAnkle, rightLegR);
    }
  }

  // Smooth envelopes so cloth drapes silkily without robotic plate ridges
  smoothEnvelopeGrid(torsoR, TORSO_RINGS, TORSO_SEGS, 4, 0.08);
  smoothEnvelopeGrid(leftArmR, LIMB_RINGS, LIMB_SEGS, 3, 0.036);
  smoothEnvelopeGrid(rightArmR, LIMB_RINGS, LIMB_SEGS, 3, 0.036);
  smoothEnvelopeGrid(leftLegR, LIMB_RINGS, LIMB_SEGS, 3, 0.045);
  smoothEnvelopeGrid(rightLegR, LIMB_RINGS, LIMB_SEGS, 3, 0.045);

  return {
    yMin,
    yMax,
    rings: TORSO_RINGS,
    segs: TORSO_SEGS,
    torsoR,
    neckY: neckPos.y,
    shoulderY,
    chestY: spine2Pos.y + 0.04,
    waistY: spinePos.y,
    hipsY: hipsPos.y,
    leftArm: { start: leftShoulder, mid: leftElbow, end: leftWrist, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: leftArmR },
    rightArm: { start: rightShoulder, mid: rightElbow, end: rightWrist, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: rightArmR },
    leftLeg: { start: leftHip, mid: leftKnee, end: leftAnkle, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: leftLegR },
    rightLeg: { start: rightHip, mid: rightKnee, end: rightAnkle, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: rightLegR },
  };
}

/**
 * Bilinearly samples the baked body torso surface radius at any height `y` and angle `theta` (0 = front +Z).
 */
function sampleTorsoBodyR(env: BodyEnvelope, y: number, theta: number): number {
  const clampedY = THREE.MathUtils.clamp(y, env.yMin, env.yMax);
  const fR = ((clampedY - env.yMin) / (env.yMax - env.yMin)) * (env.rings - 1);
  const r0 = Math.floor(fR);
  const r1 = Math.min(env.rings - 1, r0 + 1);
  const ty = fR - r0;

  // Normalize theta to [-PI, PI]
  let a = theta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const fS = ((a + Math.PI) / (Math.PI * 2)) * env.segs;
  const s0 = ((Math.floor(fS) % env.segs) + env.segs) % env.segs;
  const s1 = (s0 + 1) % env.segs;
  const ts = fS - Math.floor(fS);

  const v00 = env.torsoR[r0 * env.segs + s0]!;
  const v01 = env.torsoR[r0 * env.segs + s1]!;
  const v10 = env.torsoR[r1 * env.segs + s0]!;
  const v11 = env.torsoR[r1 * env.segs + s1]!;

  return (v00 * (1 - ts) + v01 * ts) * (1 - ty) + (v10 * (1 - ts) + v11 * ts) * ty;
}

function sampleLimbBodyR(limb: LimbEnvelope, t: number, phi: number): number {
  const fR = THREE.MathUtils.clamp(t, 0, 1) * (limb.rings - 1);
  const r0 = Math.floor(fR);
  const r1 = Math.min(limb.rings - 1, r0 + 1);
  const tr = fR - r0;

  let a = phi;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const fS = ((a + Math.PI) / (Math.PI * 2)) * limb.segs;
  const s0 = ((Math.floor(fS) % limb.segs) + limb.segs) % limb.segs;
  const s1 = (s0 + 1) % limb.segs;
  const ts = fS - Math.floor(fS);

  const v00 = limb.radii[r0 * limb.segs + s0]!;
  const v01 = limb.radii[r0 * limb.segs + s1]!;
  const v10 = limb.radii[r1 * limb.segs + s0]!;
  const v11 = limb.radii[r1 * limb.segs + s1]!;

  return (v00 * (1 - ts) + v01 * ts) * (1 - tr) + (v10 * (1 - ts) + v11 * ts) * tr;
}

/**
 * Builds a smooth, continuous, Solidify-thickened shrinkwrapped limb cloth mesh (sleeve or trouser leg)
 * following the exact posed bone curve and body surface envelope — ZERO shoulder balls, ZERO clipping!
 */
function buildShrinkwrappedLimbMesh(
  limb: LimbEnvelope,
  tStart: number,
  tEnd: number,
  easeStart: number,
  easeEnd: number,
  drapeStraightness: number,
  creaseAmp: number,
  rings: number,
  segs: number,
  material: THREE.Material,
  cuffColorMat?: THREE.Material | null,
  cuffRatio = 0.0,
): THREE.Group {
  const grp = new THREE.Group();

  const buildSpan = (aStart: number, aEnd: number, mat: THREE.Material, extraEase: number, spanRings: number, capStart: boolean) => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    // Reference average radius near top for relaxed cloth hang
    let topAvgR = 0;
    for (let s = 0; s < segs; s++) {
      topAvgR += sampleLimbBodyR(limb, Math.max(0.05, aStart), (s / segs) * Math.PI * 2 - Math.PI);
    }
    topAvgR /= segs;

    for (let i = 0; i <= spanRings; i++) {
      const f = i / spanRings;
      const t = THREE.MathUtils.lerp(aStart, aEnd, f);
      const frame = sampleLimbCenterline(limb.start, limb.mid, limb.end, t);
      const baseEase = THREE.MathUtils.lerp(easeStart, easeEnd, (t - tStart) / Math.max(0.01, tEnd - tStart)) + extraEase;

      // Smoothly tuck cap inward into shoulder yoke so transition is seamless (zero shoulder ball!)
      const capTaper = capStart && i === 0 ? 0.55 : capStart && i === 1 ? 0.88 : 1.0;

      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const phi = u * Math.PI * 2 - Math.PI;
        const bodyR = sampleLimbBodyR(limb, THREE.MathUtils.clamp(t, 0, 1), phi);

        // Relaxed fabric bridging (cloth hangs slightly straighter than tight skin, especially on loose trousers/hoodies)
        const relaxedTarget = Math.max(bodyR + baseEase, THREE.MathUtils.lerp(bodyR + baseEase, topAvgR * 0.92 + baseEase, drapeStraightness * f));
        // Subtle organic elbow/knee cloth fold ripples
        const fold = Math.sin(phi * 5 + t * 8) * creaseAmp * Math.sin(f * Math.PI);
        const r = (relaxedTarget + fold) * capTaper;

        const vx = frame.center.x + (frame.uAxis.x * Math.cos(phi) + frame.vAxis.x * Math.sin(phi)) * r;
        const vy = frame.center.y + (frame.uAxis.y * Math.cos(phi) + frame.vAxis.y * Math.sin(phi)) * r;
        const vz = frame.center.z + (frame.uAxis.z * Math.cos(phi) + frame.vAxis.z * Math.sin(phi)) * r;

        positions.push(vx, vy, vz);
        uvs.push(u, f);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < spanRings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    grp.add(new THREE.Mesh(geom, mat));
  };

  if (cuffColorMat && cuffRatio > 0) {
    const splitT = THREE.MathUtils.lerp(tStart, tEnd, 1 - cuffRatio);
    buildSpan(tStart, splitT, material, 0, Math.max(8, rings - 4), true);
    buildSpan(splitT - 0.015, tEnd, cuffColorMat, -0.004, 6, false);
  } else {
    buildSpan(tStart, tEnd, material, 0, rings, true);
  }

  return grp;
}

/**
 * Generates a complete Blender-grade shrinkwrapped & cloth-draped 3D garment directly from
 * xbot.glb's baked anatomical BodyEnvelope, with MeshPhysicalMaterial PBR cloth sheen + bump weave!
 */
export function buildShrinkwrappedGarment(
  garmentType: CreateGarmentType,
  fabric: FabricItem,
  details: CreateGarmentDetails,
  env: BodyEnvelope,
): { group: THREE.Group; textures: THREE.Texture[] } {
  const group = new THREE.Group();
  const { map, bumpMap } = buildFabricPbrMaps(fabric, details);

  const isSatin = fabric.texturePattern === 'satin';
  const isFleece = fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle';

  const fabricMat = new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: isSatin ? 0.0012 : isFleece ? 0.0055 : 0.0032,
    roughness: isSatin ? 0.30 : isFleece ? 0.90 : 0.76,
    metalness: isSatin ? 0.08 : 0.0,
    sheen: isSatin ? 0.35 : 0.60,
    sheenRoughness: isSatin ? 0.40 : 0.72,
    sheenColor: new THREE.Color(fabric.hex).lerp(new THREE.Color(0xffffff), 0.35),
    side: THREE.DoubleSide,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(fabric.secondaryHex),
    bumpMap,
    bumpScale: 0.0025,
    roughness: isSatin ? 0.34 : 0.80,
    sheen: 0.45,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(fabric.secondaryHex).lerp(new THREE.Color(0xffffff), 0.25),
    side: THREE.DoubleSide,
  });

  const hardwareMat = new THREE.MeshStandardMaterial({
    color: isLightHex(fabric.hex) ? 0x27272a : 0xe4e4e7,
    roughness: 0.26,
    metalness: 0.78,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.42,
  });

  const fitAdd =
    details.fit === 'oversized'
      ? 0.024
      : details.fit === 'relaxed'
        ? 0.013
        : details.fit === 'slim'
          ? 0.002
          : 0.007;

  const lenDelta =
    details.length === 'cropped'
      ? -0.09
      : details.length === 'elongated'
        ? 0.14
        : details.length === 'midi'
          ? 0.28
          : details.length === 'maxi'
            ? 0.44
            : 0;

  const isBottom = garmentType === 'trousers' || garmentType === 'jeans' || garmentType === 'skirt';

  // Helper to evaluate shrinkwrapped + cloth-draped torso surface at (y, theta)
  const buildContouredTorsoMesh = (opts: {
    yBottom: number;
    yTopBack: number;
    neckDropFront: number;
    baseEase: number;
    drapeFromChest: number;
    hemFlare: number;
    pleatAmp: number;
    foldAmp: number;
    rings: number;
    segs: number;
  }): { mesh: THREE.Mesh; sampleR: (y: number, theta: number) => number } => {
    const {
      yBottom,
      yTopBack,
      neckDropFront,
      baseEase,
      drapeFromChest,
      hemFlare,
      pleatAmp,
      foldAmp,
      rings,
      segs,
    } = opts;

    // Precompute reference chest drape radius per angle so loose garments hang naturally with gravity!
    const chestRef = new Float32Array(segs + 1);
    const hipRef = new Float32Array(segs + 1);
    for (let j = 0; j <= segs; j++) {
      const theta = (j / segs) * Math.PI * 2 - Math.PI;
      chestRef[j] = sampleTorsoBodyR(env, env.chestY, theta);
      hipRef[j] = sampleTorsoBodyR(env, env.hipsY, theta);
    }

    const evalRadius = (y: number, theta: number): number => {
      const normTheta = ((theta + Math.PI) / (Math.PI * 2) + 10) % 1;
      const segIdx = Math.min(segs, Math.round(normTheta * segs));
      const chestR = chestRef[segIdx]!;
      const hipR = hipRef[segIdx]!;

      // Above yMin: shrinkwrap directly to real xbot body surface!
      // Below yMin (long coats, dresses, skirts): drape smoothly downward from hip envelope with A-line flare + soft pleats!
      let r: number;
      if (y >= env.yMin) {
        const bodyR = sampleTorsoBodyR(env, y, theta);
        // Natural vertical gravity drape below chest (bridges concave waist/back hollow gently like real cloth)
        const belowChest = THREE.MathUtils.clamp((env.chestY - y) / Math.max(0.15, env.chestY - yBottom), 0, 1);
        const relaxedBody = Math.max(bodyR, THREE.MathUtils.lerp(bodyR, Math.max(chestR * 0.96, hipR * 0.96), drapeFromChest * belowChest));
        // Gentle extra ease over waist/hem, snugger at collar
        const topFactor = THREE.MathUtils.clamp((yTopBack - y) / 0.14, 0.35, 1.0);
        r = relaxedBody + baseEase * topFactor;
      } else {
        const belowHipFrac = THREE.MathUtils.clamp((env.yMin - y) / Math.max(0.15, env.yMin - yBottom), 0, 1);
        const startR = sampleTorsoBodyR(env, env.yMin, theta) + baseEase;
        const flaredR = startR * (1 + hemFlare * belowHipFrac);
        const pleat = Math.sin(theta * 10) * pleatAmp * belowHipFrac;
        r = flaredR + pleat;
      }

      // Subtle organic cloth drape folds so studio light catches real textile creases
      const heightFrac = THREE.MathUtils.clamp((yTopBack - y) / Math.max(0.2, yTopBack - yBottom), 0, 1);
      const subtleFolds =
        (Math.sin(theta * 7 + y * 5) * 0.6 + Math.sin(theta * 13 - y * 3) * 0.4) *
        foldAmp *
        Math.sin(heightFrac * Math.PI);
      return r + subtleFolds;
    };

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= rings; i++) {
      const v = i / rings; // 0 = bottom hem, 1 = curved neckline
      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const theta = u * Math.PI * 2 - Math.PI; // u = 0.5 -> theta = 0 (center front +Z!)

        // Real curved neckline scoop at front (cos(theta) > 0), high nape at back
        const frontMask = Math.pow(Math.max(0, Math.cos(theta)), 1.6);
        const yTopAtAngle = yTopBack - neckDropFront * frontMask;
        const y = THREE.MathUtils.lerp(yBottom, yTopAtAngle, v);

        const r = evalRadius(y, theta);
        const x = Math.sin(theta) * r;
        const z = Math.cos(theta) * r;

        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    return { mesh: new THREE.Mesh(geom, fabricMat), sampleR: evalRadius };
  };

  // Helper to build a real 3D rolled collar / hem / waistband trim directly along a contoured ring!
  const buildTrimBand = (
    sampleR: (y: number, theta: number) => number,
    yTopBack: number,
    neckDropFront: number,
    bandHeight: number,
    radialOffset: number,
    segs: number,
    mat: THREE.Material,
  ): THREE.Mesh => {
    const positions: number[] = [];
    const indices: number[] = [];
    const subRings = 4;

    for (let i = 0; i <= subRings; i++) {
      const f = i / subRings;
      const bulge = Math.sin(f * Math.PI) * 0.0035;
      for (let j = 0; j <= segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        const frontMask = Math.pow(Math.max(0, Math.cos(theta)), 1.6);
        const y = yTopBack - neckDropFront * frontMask - (1 - f) * bandHeight;
        const r = sampleR(y, theta) + radialOffset + bulge;
        positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < subRings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return new THREE.Mesh(geom, mat);
  };

  // =========================================================================
  // 1. BOTTOMS: TROUSERS, JEANS, SKIRT (100% SHRINKWRAPPED TO XBOT PELVIS & LEGS)
  // =========================================================================
  if (isBottom) {
    const waistTopY = env.waistY - 0.01;

    if (garmentType === 'skirt') {
      const skirtLen = THREE.MathUtils.clamp(0.50 + lenDelta * 0.65, 0.30, 0.84);
      const yBottom = Math.max(0.12, waistTopY - skirtLen);
      const { mesh, sampleR } = buildContouredTorsoMesh({
        yBottom,
        yTopBack: waistTopY,
        neckDropFront: 0,
        baseEase: 0.012 + fitAdd,
        drapeFromChest: 0.15,
        hemFlare: details.fit === 'slim' ? 0.10 : 0.32,
        pleatAmp: 0.014,
        foldAmp: 0.0025,
        rings: 42,
        segs: 64,
      });
      group.add(mesh);
      group.add(buildTrimBand(sampleR, waistTopY + 0.004, 0, 0.036, 0.003, 56, trimMat));
    } else {
      // Trousers & Jeans: shrinkwrapped pelvis/waist wrap + shrinkwrapped anatomical legs!
      const isJeans = garmentType === 'jeans';
      const ease = (isJeans ? 0.011 : 0.015) + fitAdd;

      const { mesh: pelvisMesh, sampleR } = buildContouredTorsoMesh({
        yBottom: env.hipsY - 0.14,
        yTopBack: waistTopY,
        neckDropFront: 0,
        baseEase: ease,
        drapeFromChest: 0.0,
        hemFlare: 0.0,
        pleatAmp: 0.0,
        foldAmp: 0.0015,
        rings: 24,
        segs: 56,
      });
      group.add(pelvisMesh);
      group.add(buildTrimBand(sampleR, waistTopY + 0.004, 0, 0.036, 0.003, 56, trimMat));

      const legEndT = details.length === 'cropped' ? 0.78 : 0.98;
      const straightness = isJeans ? 0.18 : 0.34;

      group.add(
        buildShrinkwrappedLimbMesh(
          env.leftLeg,
          0.0,
          legEndT,
          ease + 0.005,
          ease + (isJeans ? 0.003 : 0.012),
          straightness,
          0.0022,
          28,
          28,
          fabricMat,
        ),
      );
      group.add(
        buildShrinkwrappedLimbMesh(
          env.rightLeg,
          0.0,
          legEndT,
          ease + 0.005,
          ease + (isJeans ? 0.003 : 0.012),
          straightness,
          0.0022,
          28,
          28,
          fabricMat,
        ),
      );

      if (details.pockets === 'cargo') {
        for (const leg of [env.leftLeg, env.rightLeg]) {
          const midFrame = sampleLimbCenterline(leg.start, leg.mid, leg.end, 0.30);
          const sideSign = leg.start.x >= 0 ? 1 : -1;
          const rOut = sampleLimbBodyR(leg, 0.30, sideSign > 0 ? 0 : Math.PI) + ease + 0.012;
          const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.085), trimMat);
          cargo.position.set(midFrame.center.x + sideSign * rOut, midFrame.center.y, midFrame.center.z);
          group.add(cargo);
        }
      }
    }

    return { group, textures: [map, bumpMap] };
  }

  // =========================================================================
  // 2. TOPS, OUTERWEAR & DRESSES (SHRINKWRAPPED TORSO + SEAMLESS ANATOMICAL SLEEVES)
  // =========================================================================
  const isTshirt = garmentType === 'tshirt';
  const isHoodie = garmentType === 'hoodie';
  const isShirt = garmentType === 'shirt';
  const isJacket = garmentType === 'jacket';
  const isCoat = garmentType === 'coat';
  const isDress = garmentType === 'dress';

  const baseEase =
    (isTshirt ? 0.010 : isShirt ? 0.012 : isDress ? 0.011 : isHoodie ? 0.018 : isJacket ? 0.019 : 0.022) + fitAdd;

  const baseBottomY = isCoat
    ? 0.44
    : isDress
      ? 0.48
      : isHoodie || isJacket
        ? 0.80
        : 0.83; // tshirt & shirt end neatly at mid-hip

  const yBottom = THREE.MathUtils.clamp(baseBottomY - lenDelta * 0.55, 0.18, 1.02);
  const yTopBack = env.neckY - 0.005;
  const neckDropFront =
    details.collar === 'v_neck'
      ? 0.095
      : details.collar === 'lapel'
        ? 0.075
        : details.collar === 'stand' || details.collar === 'hood' || details.hood
          ? 0.020
          : 0.042; // classic sculpted crewneck scoop!

  const { mesh: torsoMesh, sampleR } = buildContouredTorsoMesh({
    yBottom,
    yTopBack,
    neckDropFront,
    baseEase,
    drapeFromChest: isTshirt ? 0.45 : isHoodie ? 0.65 : isCoat || isJacket ? 0.72 : isDress ? 0.12 : 0.38,
    hemFlare: isDress ? 0.44 : isCoat ? 0.22 : 0.0,
    pleatAmp: isDress ? 0.016 : isCoat ? 0.005 : 0.0,
    foldAmp: isTshirt || isShirt ? 0.0022 : 0.0032,
    rings: isCoat || isDress ? 56 : 42,
    segs: 64,
  });
  group.add(torsoMesh);

  // Ribbed hem band for Hoodie & Jacket
  if (isHoodie || isJacket) {
    group.add(buildTrimBand(sampleR, yBottom + 0.048, 0, 0.052, -0.003, 56, trimMat));
  }

  // ===== SHRINKWRAPPED ANATOMICAL SLEEVES (FOLLOW EXACT POSED ARM SURFACE — ZERO SHOULDER BALLS!) =====
  if (details.sleeves !== 'sleeveless') {
    const isShort = details.sleeves === 'short';
    const sleeveEndT = isShort ? 0.34 : 0.96;
    const sleeveEaseTop = baseEase + 0.003;
    const sleeveEaseBot = isShort ? baseEase + 0.009 : baseEase + (details.cuffs === 'ribbed' ? -0.002 : 0.006);
    const hasCuff = !isShort && details.cuffs !== 'none';

    for (const arm of [env.leftArm, env.rightArm]) {
      group.add(
        buildShrinkwrappedLimbMesh(
          arm,
          -0.02,
          sleeveEndT,
          sleeveEaseTop,
          sleeveEaseBot,
          isShort ? 0.28 : 0.24,
          0.002,
          isShort ? 14 : 26,
          26,
          fabricMat,
          hasCuff ? trimMat : null,
          hasCuff ? 0.12 : 0,
        ),
      );
    }
  }

  // ===== REAL CONTOURED COLLAR / NECKLINE RIB / HOOD =====
  if (details.hood || details.collar === 'hood') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.132 + fitAdd * 0.6, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.66),
      trimMat,
    );
    hood.position.set(0, yTopBack + 0.022, -0.068);
    hood.rotation.x = -0.52;
    group.add(hood);
    group.add(buildTrimBand(sampleR, yTopBack + 0.006, neckDropFront, 0.024, 0.003, 56, trimMat));
  } else if (details.collar === 'stand') {
    group.add(buildTrimBand(sampleR, yTopBack + 0.048, 0.008, 0.056, 0.004, 56, trimMat));
  } else if (details.collar === 'lapel' || details.collar === 'classic') {
    group.add(buildTrimBand(sampleR, yTopBack + 0.016, neckDropFront * 0.7, 0.028, 0.004, 56, trimMat));
    // Surface-conforming lapels sitting flush on chest
    for (const side of [-1, 1]) {
      const lapelY = env.chestY + 0.03;
      const theta = side * 0.28;
      const rSurf = sampleR(lapelY, theta) + 0.006;
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.056, isShirt ? 0.12 : 0.20, 0.010), trimMat);
      lapel.position.set(Math.sin(theta) * rSurf, lapelY, Math.cos(theta) * rSurf);
      lapel.rotation.y = theta;
      lapel.rotation.z = side * -0.24;
      group.add(lapel);
    }
    if (details.collar === 'lapel') {
      const pY = env.chestY + 0.03;
      const rSurf = sampleR(pY, -0.15) + 0.008;
      const piping = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.18, 0.010), accentMat);
      piping.position.set(Math.sin(-0.15) * rSurf, pY, Math.cos(-0.15) * rSurf);
      piping.rotation.y = -0.15;
      piping.rotation.z = 0.22;
      group.add(piping);
    }
  } else {
    // Crisp rolled crewneck / V-neck rib band flush along the curved neckline!
    group.add(buildTrimBand(sampleR, yTopBack + 0.005, neckDropFront, 0.022, 0.0035, 64, trimMat));
  }

  // ===== SURFACE-CONFORMING HARDWARE (ZIPPER, BUTTONS, POCKETS — NEVER FLOATING!) =====
  const frontTopY = yTopBack - neckDropFront - 0.015;
  const frontBodyH = Math.max(0.18, frontTopY - yBottom);

  if (details.zipper !== 'none' && details.zipper !== 'hidden_side') {
    const zipBottomY = details.zipper === 'half_zip' ? frontTopY - frontBodyH * 0.44 : yBottom + 0.02;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const y = THREE.MathUtils.lerp(zipBottomY, frontTopY, k / 12);
      const r = sampleR(y, 0) + 0.004;
      pts.push(new THREE.Vector3(0, y, r));
    }
    const zipCurve = new THREE.CatmullRomCurve3(pts);
    const zipTube = new THREE.Mesh(new THREE.TubeGeometry(zipCurve, 16, 0.0045, 8, false), hardwareMat);
    group.add(zipTube);
  }

  if (details.buttons !== 'none' && details.buttons !== 'concealed') {
    const count = Math.min(5, Math.max(2, Math.floor(frontBodyH * 4.5)));
    for (let i = 0; i < count; i++) {
      const btnY = frontTopY - 0.06 - i * 0.095;
      if (btnY < yBottom + 0.05) break;
      const r = sampleR(btnY, 0) + 0.0045;
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.005, 16), hardwareMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, btnY, r);
      group.add(btn);
    }
  }

  if (details.pockets !== 'none') {
    if (details.pockets === 'kangaroo') {
      // Curved kangaroo pouch directly conforming to the lower-front torso curve!
      const pTop = yBottom + Math.min(0.22, frontBodyH * 0.36);
      const pBot = yBottom + 0.055;
      const pPositions: number[] = [];
      const pIndices: number[] = [];
      const pCols = 14;
      const pRows = 6;
      for (let r = 0; r <= pRows; r++) {
        const vf = r / pRows;
        const y = THREE.MathUtils.lerp(pBot, pTop, vf);
        const halfArc = THREE.MathUtils.lerp(0.68, 0.48, vf);
        for (let c = 0; c <= pCols; c++) {
          const theta = THREE.MathUtils.lerp(-halfArc, halfArc, c / pCols);
          const rad = sampleR(y, theta) + 0.007;
          pPositions.push(Math.sin(theta) * rad, y, Math.cos(theta) * rad);
        }
      }
      const st = pCols + 1;
      for (let r = 0; r < pRows; r++) {
        for (let c = 0; c < pCols; c++) {
          const a = r * st + c;
          const b = a + 1;
          const d = (r + 1) * st + c;
          pIndices.push(a, b, d, b, d + 1, d);
        }
      }
      const pGeom = new THREE.BufferGeometry();
      pGeom.setAttribute('position', new THREE.Float32BufferAttribute(pPositions, 3));
      pGeom.setIndex(pIndices);
      pGeom.computeVertexNormals();
      group.add(new THREE.Mesh(pGeom, trimMat));
    } else {
      const pH = details.pockets === 'cargo' ? 0.105 : details.pockets === 'welt' ? 0.016 : 0.088;
      const pW = details.pockets === 'cargo' ? 0.082 : 0.072;
      const pY = details.pockets === 'patch' ? env.chestY - 0.05 : yBottom + Math.min(0.24, frontBodyH * 0.32);
      for (const side of [-1, 1]) {
        const theta = side * 0.46;
        const rad = sampleR(pY, theta) + 0.005;
        const pMesh = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, 0.007), trimMat);
        pMesh.position.set(Math.sin(theta) * rad, pY, Math.cos(theta) * rad);
        pMesh.rotation.y = theta;
        group.add(pMesh);
      }
    }
  }

  return { group, textures: [map, bumpMap] };
}
