import * as THREE from 'three';
import type { BodyType } from './ThreeGarmentViewer';

interface Landmarks {
  head?: number[];
  leftEye?: number[];
  rightEye?: number[];
  leftAnkle?: number[];
  rightAnkle?: number[];
}

function getMorphedPositions(mesh: THREE.Mesh): Float32Array {
  const geom = mesh.geometry;
  const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
  const base = posAttr.array as Float32Array;
  const out = new Float32Array(base.length);
  out.set(base);

  const influences = mesh.morphTargetInfluences;
  const morphs = geom.morphAttributes?.position as THREE.BufferAttribute[] | undefined;
  if (influences && morphs) {
    for (let m = 0; m < morphs.length; m++) {
      const w = influences[m] ?? 0;
      if (Math.abs(w) < 1e-5) continue;
      const mArr = morphs[m]!.array as Float32Array;
      for (let i = 0; i < out.length; i++) {
        out[i] = out[i]! + mArr[i]! * w;
      }
    }
  }
  return out;
}

function buildBrushedHairTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2A1D17');
  grad.addColorStop(0.45, '#36261E');
  grad.addColorStop(1, '#1E1410');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Fine silky longitudinal hair strands with subtle studio sheen
  for (let x = 0; x < 256; x += 2) {
    const s = Math.sin(x * 17.3) * 43758.5453;
    const f = s - Math.floor(s);
    ctx.strokeStyle = f > 0.6 ? 'rgba(255,235,220,0.11)' : 'rgba(12,7,5,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (f - 0.5) * 4, 85, x - (f - 0.5) * 4, 170, x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/**
 * Builds anatomical, live-fitted 3D editorial hair (female runway chignon + swept crown,
 * male tailored short crop, neutral sleek sculpted crop) and minimalist studio runway shoes
 * directly from the live morphed MakeHuman `sammi-human.glb` geometry.
 */
export function buildHumanAccessories(
  humanMesh: THREE.Mesh,
  bodyType: BodyType,
): { group: THREE.Group; textures: THREE.Texture[] } {
  const group = new THREE.Group();
  const textures: THREE.Texture[] = [];

  const pos = getMorphedPositions(humanMesh);
  const geom = humanMesh.geometry;
  const index = geom.getIndex();
  if (!index) return { group, textures };

  const allLandmarks = humanMesh.userData?.landmarks as Record<string, Landmarks> | undefined;
  const lm = allLandmarks?.[bodyType] ?? allLandmarks?.female ?? allLandmarks?.neutral;

  const headX = lm?.head?.[0] ?? 0;
  const headY = lm?.head?.[1] ?? 1.56;
  const headZ = lm?.head?.[2] ?? 0.028;
  const eyeY = lm?.leftEye?.[1] ?? headY + 0.032;
  const eyeZ = lm?.leftEye?.[2] ?? headZ + 0.075;

  // =========================================================================
  // 1. SCULPTED 3D EDITORIAL HAIR (EXTRUDED FROM LIVE CRANIUM SCALP)
  // =========================================================================
  const hairTex = buildBrushedHairTexture();
  if (hairTex) textures.push(hairTex);

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: hairTex ? 0xffffff : 0x2a1d17,
    map: hairTex ?? null,
    roughness: 0.42,
    metalness: 0.04,
    sheen: 0.55,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0x6e5144),
    side: THREE.DoubleSide,
  });

  // Compute vertex normals of morphed head region for clean outward scalp extrusion
  const vCount = Math.floor(pos.length / 3);
  const scalpMask = new Uint8Array(vCount);
  const scalpThickness = new Float32Array(vCount);

  for (let i = 0; i < vCount; i++) {
    const vx = pos[i * 3]!;
    const vy = pos[i * 3 + 1]!;
    const vz = pos[i * 3 + 2]!;
    if (vy < headY - 0.095) continue;

    const dx = vx - headX;
    const dy = vy - headY;
    const dz = vz - headZ;
    const ax = Math.abs(dx);

    // Hairline contour: high cleanly above forehead/brows in front, sweeping softly down behind ears to nape
    const frontFactor = THREE.MathUtils.clamp((dz + 0.02) / 0.10, 0, 1);
    const sideTempleDrop = Math.exp(-Math.pow((ax - 0.068) / 0.028, 2)) * 0.018;
    const earCutout = ax > 0.068 && dz > -0.025 && dz < 0.022 && dy < 0.048;
    if (earCutout) continue;

    // Front forehead hairline sits cleanly ~3.6cm above eyes; back sweeps smoothly to nape
    const minYFront = eyeY + 0.036 - sideTempleDrop;
    const minYBack = headY - (bodyType === 'male' ? 0.038 : 0.062);
    const hairlineY = THREE.MathUtils.lerp(minYBack, minYFront, Math.pow(frontFactor, 0.85));

    if (vy >= hairlineY && vz < eyeZ + 0.02) {
      scalpMask[i] = 1;
      const aboveEdge = THREE.MathUtils.clamp((vy - hairlineY) / 0.045, 0, 1);
      const crownBoost = Math.max(0, dy - 0.04) * (bodyType === 'male' ? 0.22 : 0.16);
      const sideFullness = bodyType === 'female' ? 0.014 : bodyType === 'male' ? 0.011 : 0.012;
      const baseThick = (0.005 + aboveEdge * sideFullness + crownBoost) * (1 + Math.sin(ax * 48 + dz * 24) * 0.08);
      scalpThickness[i] = baseThick;
    }
  }

  // Extract scalp triangles and extrude smoothly along radial cranium direction
  const idxArr = index.array;
  const hairVertMap = new Map<number, number>();
  const hairPos: number[] = [];
  const hairUvs: number[] = [];
  const hairIdx: number[] = [];

  const getHairVert = (origIdx: number): number => {
    const existing = hairVertMap.get(origIdx);
    if (existing !== undefined) return existing;

    const vx = pos[origIdx * 3]!;
    const vy = pos[origIdx * 3 + 1]!;
    const vz = pos[origIdx * 3 + 2]!;
    const thick = scalpThickness[origIdx]!;

    // Outward radial normal from cranium center
    let rx = vx - headX;
    let ry = vy - (headY + 0.025);
    let rz = vz - (headZ - 0.012);
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;

    const nx = vx + rx * thick;
    const ny = vy + ry * thick + (bodyType === 'male' ? 0.004 : 0.002);
    const nz = vz + rz * thick;

    const ni = hairPos.length / 3;
    hairPos.push(nx, ny, nz);
    const u = Math.atan2(rx, rz) / (Math.PI * 2) + 0.5;
    const v = THREE.MathUtils.clamp((ny - (headY - 0.08)) / 0.26, 0, 1);
    hairUvs.push(u, v);
    hairVertMap.set(origIdx, ni);
    return ni;
  };

  for (let t = 0; t < idxArr.length; t += 3) {
    const a = idxArr[t]!;
    const b = idxArr[t + 1]!;
    const c = idxArr[t + 2]!;
    if (scalpMask[a] && scalpMask[b] && scalpMask[c]) {
      hairIdx.push(getHairVert(a), getHairVert(b), getHairVert(c));
    }
  }

  if (hairIdx.length > 0) {
    const hairGeom = new THREE.BufferGeometry();
    hairGeom.setAttribute('position', new THREE.Float32BufferAttribute(hairPos, 3));
    hairGeom.setAttribute('uv', new THREE.Float32BufferAttribute(hairUvs, 2));
    hairGeom.setIndex(hairIdx);
    hairGeom.computeVertexNormals();
    const hairCap = new THREE.Mesh(hairGeom, hairMat);
    hairCap.name = 'SAMMI_Hair_Cap';
    group.add(hairCap);
  }

  // Editorial hairstyle silhouette accents
  if (bodyType === 'female') {
    // Sleek chic runway low chignon bun at the back of the head (never collides with collars!)
    const bunGeom = new THREE.SphereGeometry(0.056, 28, 22);
    bunGeom.scale(1.06, 0.92, 0.88);
    const bun = new THREE.Mesh(bunGeom, hairMat);
    bun.position.set(headX, headY + 0.018, headZ - 0.118);
    bun.name = 'SAMMI_Hair_Chignon';
    group.add(bun);

    // Subtle twisted hair wrap band around the bun base
    const wrapGeom = new THREE.TorusGeometry(0.044, 0.011, 12, 24);
    const wrap = new THREE.Mesh(wrapGeom, hairMat);
    wrap.position.set(headX, headY + 0.018, headZ - 0.104);
    group.add(wrap);
  } else if (bodyType === 'neutral') {
    // Sleek sculpted editorial low knot
    const knotGeom = new THREE.SphereGeometry(0.042, 24, 18);
    knotGeom.scale(1.0, 0.88, 0.84);
    const knot = new THREE.Mesh(knotGeom, hairMat);
    knot.position.set(headX, headY + 0.012, headZ - 0.112);
    group.add(knot);
  } else {
    // Male subtle textured top quiff volume
    const quiffGeom = new THREE.SphereGeometry(0.068, 24, 18);
    quiffGeom.scale(1.18, 0.44, 1.32);
    const quiff = new THREE.Mesh(quiffGeom, hairMat);
    quiff.position.set(headX, headY + 0.116, headZ + 0.012);
    quiff.rotation.x = -0.14;
    group.add(quiff);
  }

  // =========================================================================
  // 2. MINIMALIST RUNWAY STUDIO SHOES (FITTED TO LEFT & RIGHT FEET)
  // =========================================================================
  const shoeUpperMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e1d20, // Sleek matte-black editorial studio leather
    roughness: 0.34,
    metalness: 0.06,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
    side: THREE.DoubleSide,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: 0x2e2c30,
    roughness: 0.72,
    metalness: 0.04,
  });

  // Measure left & right foot bounding boxes directly from live morphed vertices (y < 0.075m)
  const feet = [
    { side: 1, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity },
    { side: -1, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity },
  ];

  for (let i = 0; i < vCount; i++) {
    const vx = pos[i * 3]!;
    const vy = pos[i * 3 + 1]!;
    const vz = pos[i * 3 + 2]!;
    if (vy > 0.072) continue;
    const f = vx >= 0 ? feet[0]! : feet[1]!;
    if (vx < f.minX) f.minX = vx;
    if (vx > f.maxX) f.maxX = vx;
    if (vy < f.minY) f.minY = vy;
    if (vy > f.maxY) f.maxY = vy;
    if (vz < f.minZ) f.minZ = vz;
    if (vz > f.maxZ) f.maxZ = vz;
  }

  for (const f of feet) {
    if (!Number.isFinite(f.minX)) continue;
    const cx = (f.minX + f.maxX) * 0.5;
    const cz = (f.minZ + f.maxZ) * 0.5;
    const footW = Math.max(0.075, f.maxX - f.minX) + 0.012;
    const footL = Math.max(0.20, f.maxZ - f.minZ) + 0.014;
    const ankleX = f.side > 0 ? (lm?.leftAnkle?.[0] ?? cx) : (lm?.rightAnkle?.[0] ?? cx);
    const ankleZ = f.side > 0 ? (lm?.leftAnkle?.[2] ?? cz - 0.03) : (lm?.rightAnkle?.[2] ?? cz - 0.03);
    const toeYaw = Math.atan2(cx - ankleX, Math.max(0.05, f.maxZ - ankleZ)) * 0.45;

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(cx, 0, cz);
    shoeGroup.rotation.y = toeYaw;

    // Sleek sculpted rounded runway loafer upper covering toes, arch, and heel cleanly
    const upperGeom = new THREE.SphereGeometry(0.5, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    upperGeom.scale(footW, 0.095, footL);
    const upper = new THREE.Mesh(upperGeom, shoeUpperMat);
    upper.position.set(0, 0.010, 0.004);
    shoeGroup.add(upper);

    // Sculpted minimalist sole platform sitting flush at y = 0.002..0.018
    const soleGeom = new THREE.CylinderGeometry(0.5, 0.52, 0.016, 24);
    soleGeom.scale(footW * 1.04, 1, footL * 1.03);
    const sole = new THREE.Mesh(soleGeom, shoeSoleMat);
    sole.position.set(0, 0.008, 0.003);
    shoeGroup.add(sole);

    // Subtle ankle collar / heel cup wrap
    const heelGeom = new THREE.CylinderGeometry(footW * 0.43, footW * 0.47, 0.058, 20);
    const heel = new THREE.Mesh(heelGeom, shoeUpperMat);
    heel.position.set(0, 0.036, -footL * 0.24);
    shoeGroup.add(heel);

    group.add(shoeGroup);
  }

  return { group, textures };
}
