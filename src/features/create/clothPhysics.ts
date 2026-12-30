import * as THREE from 'three';
import type { FabricItem, FabricMaterialType } from '@/features/platform/types';

export interface ClothMaterialPhysics {
  label: string;
  mass: number;
  stiffness: number;
  damping: number;
  windResponsiveness: number;
  gravityScale: number;
}

/**
 * Derives realistic physical cloth parameters from SAMMI fabric material type & GSM weight.
 */
export function getClothPhysicsProfile(
  materialType: FabricMaterialType,
  texturePattern: FabricItem['texturePattern'],
  weightGsm: number,
): ClothMaterialPhysics {
  if (materialType === 'Шёлк' || texturePattern === 'satin') {
    return {
      label: 'Шёлк · текучий лёгкий драп',
      mass: 0.65,
      stiffness: 0.42,
      damping: 0.965,
      windResponsiveness: 1.55,
      gravityScale: 0.85,
    };
  }
  if (materialType === 'Эко-кожа') {
    return {
      label: 'Эко-кожа · плотный структурный силуэт',
      mass: 2.0,
      stiffness: 0.94,
      damping: 0.86,
      windResponsiveness: 0.08,
      gravityScale: 1.05,
    };
  }
  if (
    materialType === 'Деним' ||
    materialType === 'Твид' ||
    (texturePattern === 'twill' && materialType !== 'Шерсть' && materialType !== 'Кашемир' && materialType !== 'Хлопок')
  ) {
    return {
      label: materialType === 'Твид' ? 'Твид · фактурный структурный крой' : 'Деним · плотный структурный крой',
      mass: 1.9,
      stiffness: 0.92,
      damping: 0.87,
      windResponsiveness: 0.12,
      gravityScale: 1.05,
    };
  }
  if (
    materialType === 'Шерсть' ||
    materialType === 'Кашемир' ||
    materialType === 'Вельвет' ||
    texturePattern === 'fleece' ||
    texturePattern === 'boucle'
  ) {
    return {
      label:
        materialType === 'Кашемир'
          ? 'Кашемир · мягкий благородный драп'
          : materialType === 'Вельвет'
            ? 'Вельвет · бархатистый плотный драп'
            : 'Шерсть / Флис · тяжёлый структурный драп',
      mass: materialType === 'Кашемир' ? 1.45 : 1.75,
      stiffness: materialType === 'Кашемир' ? 0.78 : 0.87,
      damping: 0.89,
      windResponsiveness: materialType === 'Кашемир' ? 0.32 : 0.20,
      gravityScale: 1.12,
    };
  }
  if (materialType === 'Лён' || texturePattern === 'linen') {
    return {
      label: 'Лён · воздушный хрустящий драп',
      mass: 0.92,
      stiffness: 0.64,
      damping: 0.94,
      windResponsiveness: 0.95,
      gravityScale: 0.95,
    };
  }
  const heavy = weightGsm >= 260;
  return {
    label: heavy ? 'Тяжёлый хлопок · плотный структурный крой' : 'Хлопок · естественный мягкий драп',
    mass: heavy ? 1.85 : 1.0,
    stiffness: heavy ? 0.90 : 0.60,
    damping: heavy ? 0.88 : 0.94,
    windResponsiveness: heavy ? 0.14 : 0.78,
    gravityScale: 1.02,
  };
}

interface SpringConstraint {
  a: number;
  b: number;
  restLen: number;
  weight: number;
}

/**
 * Real-time Verlet spring-mass cloth simulator operating directly on a closed-ring BufferGeometry
 * (rings x segs cylindrical topology, where column `segs` wraps seamlessly to column `0`).
 *
 * Features:
 * - Real Verlet integration with gravity, ambient studio breeze, wind gusts, and rotational spin inertia
 * - Structural (horizontal + vertical) and shear (diagonal) spring constraints
 * - Hard radial body-envelope collision constraint so cloth NEVER clips inside the mannequin
 * - Per-frame vertex normal recomputation for realistic dynamic softbox & sheen shading
 */
export class VerletClothSimulation {
  private readonly geometry: THREE.BufferGeometry;
  private readonly rings: number;
  private readonly segs: number;
  private readonly stride: number;
  private readonly count: number;
  private readonly profile: ClothMaterialPhysics;
  private readonly isLongDrape: boolean;

  // Flat Float32Arrays for zero-GC 60 FPS simulation
  private readonly pos: Float32Array;
  private readonly prevPos: Float32Array;
  private readonly restPos: Float32Array;
  /** Per-vertex freedom (0 = pinned firmly to shoulders/waistband, 1 = freely flowing hem/skirt) */
  private readonly mobility: Float32Array;
  /** Per-vertex hard minimum radial distance from body spine axis (prevents skin clipping!) */
  private readonly minRadius: Float32Array;
  private readonly constraints: SpringConstraint[] = [];

  private time = 0;
  private windGust = 0;

  constructor(params: {
    geometry: THREE.BufferGeometry;
    rings: number;
    segs: number;
    pinTopRings: number;
    pinBottomRings?: number;
    profile: ClothMaterialPhysics;
    minRadiusPerVert: Float32Array;
    isLongDrape: boolean;
  }) {
    this.geometry = params.geometry;
    this.rings = params.rings;
    this.segs = params.segs;
    this.stride = params.segs + 1;
    this.profile = params.profile;
    this.isLongDrape = params.isLongDrape;

    const posAttr = params.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.count = posAttr.count;
    this.pos = new Float32Array(posAttr.array.length);
    this.prevPos = new Float32Array(posAttr.array.length);
    this.restPos = new Float32Array(posAttr.array.length);
    this.pos.set(posAttr.array as Float32Array);
    this.prevPos.set(posAttr.array as Float32Array);
    this.restPos.set(posAttr.array as Float32Array);

    this.minRadius = params.minRadiusPerVert;
    this.mobility = new Float32Array(this.count);

    // Assign mobility: top rings (collar/shoulders/waistband) are pinned (0), lower hem/skirt flows freely (up to 1)
    // Ribbed-hem tops (pinBottomRings > 0) also taper smoothly back to 0 at the elastic waist cuff so they never bell-flare!
    const freeMaxRow = Math.max(1, this.rings - params.pinTopRings);
    const pinBot = Math.max(0, params.pinBottomRings ?? 0);
    for (let i = 0; i <= this.rings; i++) {
      // i = 0 is bottom hem, i = rings is top collar/waistband (pinned = 0)
      const distFromPin = Math.max(0, freeMaxRow - i) / freeMaxRow;
      let mob = Math.pow(distFromPin, params.isLongDrape ? 1.45 : 2.1);
      if (!params.isLongDrape) {
        mob *= 0.24; // Tailored structured tops breathe softly without flaring out like a skirt
      }
      if (pinBot > 0) {
        const botEase = THREE.MathUtils.clamp((i - pinBot) / Math.max(1, pinBot + 3), 0, 1);
        mob *= botEase;
      }
      for (let j = 0; j <= this.segs; j++) {
        this.mobility[i * this.stride + j] = mob;
      }
    }

    const addConstraint = (a: number, b: number, weight: number) => {
      const dx = this.restPos[b * 3]! - this.restPos[a * 3]!;
      const dy = this.restPos[b * 3 + 1]! - this.restPos[a * 3 + 1]!;
      const dz = this.restPos[b * 3 + 2]! - this.restPos[a * 3 + 2]!;
      const restLen = Math.hypot(dx, dy, dz);
      if (restLen > 1e-5) {
        this.constraints.push({ a, b, restLen, weight });
      }
    };

    // Build structural (horizontal + vertical) and shear (diagonal) springs
    for (let i = 0; i <= this.rings; i++) {
      for (let j = 0; j < this.segs; j++) {
        const a = i * this.stride + j;
        const bRight = i * this.stride + ((j + 1) % this.segs);
        addConstraint(a, bRight, 0.9);
        if (i < this.rings) {
          const bUp = (i + 1) * this.stride + j;
          const bDiag = (i + 1) * this.stride + ((j + 1) % this.segs);
          addConstraint(a, bUp, 1.0);
          addConstraint(a, bDiag, 0.55);
        }
      }
    }
  }

  /** Triggers an interactive studio wind gust so the user sees live cloth dynamics immediately */
  public triggerWindGust(strength = 1.0) {
    this.windGust = Math.min(2.2, this.windGust + strength);
  }

  /**
   * Advances Verlet cloth simulation by `dt` seconds, driven by real angular spin velocity `angularVelY`
   * (rad/s from dragging or 90-degree rotation) + gravity + studio airflow.
   */
  public step(dtRaw: number, angularVelY: number) {
    const dt = Math.min(dtRaw, 1 / 35);
    const dtSq = dt * dt;
    this.time += dt;
    this.windGust *= Math.pow(0.24, dt);

    const { damping, stiffness, windResponsiveness, gravityScale, mass } = this.profile;
    const invMass = 1 / Math.max(0.4, mass);
    const omega = THREE.MathUtils.clamp(angularVelY, -10, 10);

    // 1. Verlet integration step (unique vertices j = 0 .. segs-1; j = segs mirrors j = 0 seamlessly)
    for (let i = 0; i <= this.rings; i++) {
      for (let j = 0; j < this.segs; j++) {
        const idx = i * this.stride + j;
        const mob = this.mobility[idx]!;
        if (mob <= 0.001) continue;

        const ix = idx * 3;
        const px = this.pos[ix]!;
        const py = this.pos[ix + 1]!;
        const pz = this.pos[ix + 2]!;

        const vx = (px - this.prevPos[ix]!) * damping;
        const vy = (py - this.prevPos[ix + 1]!) * damping;
        const vz = (pz - this.prevPos[ix + 2]!) * damping;

        this.prevPos[ix] = px;
        this.prevPos[ix + 1] = py;
        this.prevPos[ix + 2] = pz;

        // Gravity (gentle catenary weight) + elastic shape-memory restoring force (models real woven fabric bending stiffness)
        const rx = this.restPos[ix]!;
        const ry = this.restPos[ix + 1]!;
        const rz = this.restPos[ix + 2]!;

        const restoreK = (14 + stiffness * 34) * (1.15 - mob * 0.45);
        let ax = (rx - px) * restoreK;
        let ay = (ry - py) * restoreK - 1.35 * gravityScale * mob;
        let az = (rz - pz) * restoreK;

        // Real rotational physics when spinning the model:
        // Tangential lag (-omega x r) + outward centrifugal flare (omega^2 * r)!
        const rad = Math.hypot(px, pz);
        if (Math.abs(omega) > 0.05 && rad > 0.02) {
          const tangForce = -omega * 4.5 * mob * invMass;
          ax += -pz * tangForce;
          az += px * tangForce;

          const centrif = Math.min(9.5, omega * omega * 1.15) * mob * invMass;
          ax += (px / rad) * centrif;
          az += (pz / rad) * centrif;
          ay += centrif * 0.16; // billowing skirt rises slightly as it flares!
        }

        // Ambient studio air current + interactive wind gust (heavy structured fabrics stay calm and barely sway!)
        const wave =
          Math.sin(this.time * 2.6 + py * 5.6 + px * 4.8) * 0.55 +
          Math.cos(this.time * 3.9 - pz * 6.2 + py * 3.3) * 0.45;
        const ambientBase = stiffness >= 0.82 ? 0.14 : 0.42;
        const gustWave = (ambientBase + this.windGust * 6.4) * windResponsiveness * mob * invMass;
        ax += (0.55 + wave * 0.6) * gustWave;
        az += (0.25 + Math.cos(this.time * 2.9 + px * 5.0) * 0.5) * gustWave;
        ay += Math.abs(this.windGust) * 0.80 * windResponsiveness * mob * invMass;

        this.pos[ix] = px + vx + ax * dtSq;
        this.pos[ix + 1] = py + vy + ay * dtSq;
        this.pos[ix + 2] = pz + vz + az * dtSq;
      }
    }

    // 2. Iterative spring constraint relaxation (4 passes -> crisp, non-stretchy cloth tension)
    const relaxFactor = 0.35 + stiffness * 0.35;
    for (let iter = 0; iter < 4; iter++) {
      for (let c = 0; c < this.constraints.length; c++) {
        const sp = this.constraints[c]!;
        const mobA = this.mobility[sp.a]!;
        const mobB = this.mobility[sp.b]!;
        const mobSum = mobA + mobB;
        if (mobSum <= 0.0001) continue;

        const ia = sp.a * 3;
        const ib = sp.b * 3;
        const dx = this.pos[ib]! - this.pos[ia]!;
        const dy = this.pos[ib + 1]! - this.pos[ia + 1]!;
        const dz = this.pos[ib + 2]! - this.pos[ia + 2]!;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1e-6) continue;

        const diff = ((dist - sp.restLen) / dist) * sp.weight * relaxFactor;
        const wA = (mobA / mobSum) * diff;
        const wB = (mobB / mobSum) * diff;

        this.pos[ia] = this.pos[ia]! + dx * wA;
        this.pos[ia + 1] = this.pos[ia + 1]! + dy * wA;
        this.pos[ia + 2] = this.pos[ia + 2]! + dz * wA;

        this.pos[ib] = this.pos[ib]! - dx * wB;
        this.pos[ib + 1] = this.pos[ib + 1]! - dy * wB;
        this.pos[ib + 2] = this.pos[ib + 2]! - dz * wB;
      }

      // 3. Hard body-envelope collision constraint + maximum excursion clamp
      for (let i = 0; i <= this.rings; i++) {
        for (let j = 0; j < this.segs; j++) {
          const idx = i * this.stride + j;
          const mob = this.mobility[idx]!;
          if (mob <= 0.001) continue;

          const ix = idx * 3;
          let px = this.pos[ix]!;
          let py = this.pos[ix + 1]!;
          let pz = this.pos[ix + 2]!;

          // Clamp max excursion from rest position so fabric never explodes or bell-flares on structured tops
          const rx = this.restPos[ix]!;
          const ry = this.restPos[ix + 1]!;
          const rz = this.restPos[ix + 2]!;
          const stiffCap = THREE.MathUtils.clamp(1.18 - stiffness * 0.72, 0.35, 1.0);
          const maxShift = (this.isLongDrape ? 0.014 + mob * 0.12 : 0.003 + mob * 0.020) * stiffCap;
          const sdx = px - rx;
          const sdy = py - ry;
          const sdz = pz - rz;
          const shiftLen = Math.hypot(sdx, sdy, sdz);
          if (shiftLen > maxShift) {
            const sc = maxShift / shiftLen;
            px = rx + sdx * sc;
            py = ry + sdy * sc;
            pz = rz + sdz * sc;
          }

          // Enforce hard outer body-envelope collision so cloth NEVER clips into mannequin skin!
          const curR = Math.hypot(px, pz);
          const minR = this.minRadius[idx]!;
          if (curR < minR && curR > 1e-4) {
            const push = minR / curR;
            px *= push;
            pz *= push;
          }

          this.pos[ix] = px;
          this.pos[ix + 1] = py;
          this.pos[ix + 2] = pz;
        }
      }
    }

    // 4. Mirror seam column `j = segs` identically to `j = 0` for watertight UV seam
    for (let i = 0; i <= this.rings; i++) {
      const src = i * this.stride * 3;
      const dst = (i * this.stride + this.segs) * 3;
      this.pos[dst] = this.pos[src]!;
      this.pos[dst + 1] = this.pos[src + 1]!;
      this.pos[dst + 2] = this.pos[src + 2]!;
    }

    // Upload updated vertex positions and recompute smooth dynamic cloth normals
    const posAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    (posAttr.array as Float32Array).set(this.pos);
    posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
