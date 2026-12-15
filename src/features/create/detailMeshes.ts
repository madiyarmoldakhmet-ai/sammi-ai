import * as THREE from 'three';
import type { PlacedDetailKind, PlacedGarmentDetail } from '@/features/platform/types';

export interface DetailCatalogEntry {
  kind: PlacedDetailKind;
  label: string;
  shortLabel: string;
  icon: string;
  defaultColor: string;
  defaultScale: number;
}

export const PLACED_DETAIL_CATALOG: readonly DetailCatalogEntry[] = [
  { kind: 'button_classic', label: 'Пуговица классическая', shortLabel: 'Пуговица', icon: '🔘', defaultColor: '#27272A', defaultScale: 1.0 },
  { kind: 'button_pearl', label: 'Перламутровая пуговица', shortLabel: 'Жемчуг', icon: '⚪', defaultColor: '#FAF7F0', defaultScale: 1.0 },
  { kind: 'button_gold', label: 'Золотая пуговица', shortLabel: 'Золото', icon: '🟡', defaultColor: '#D4AF37', defaultScale: 1.0 },
  { kind: 'pocket_patch', label: 'Накладной карман', shortLabel: 'Карман', icon: '▢', defaultColor: '#3F3F46', defaultScale: 1.0 },
  { kind: 'pocket_cargo', label: 'Карман карго', shortLabel: 'Карго', icon: '📦', defaultColor: '#3F3F46', defaultScale: 1.0 },
  { kind: 'zipper_silver', label: 'Молния металлическая', shortLabel: 'Молния', icon: '🤐', defaultColor: '#D4D4D8', defaultScale: 1.0 },
  { kind: 'bow_ribbon', label: 'Бант / лента', shortLabel: 'Бант', icon: '🎀', defaultColor: '#DB2777', defaultScale: 1.0 },
  { kind: 'patch_sammi', label: 'Нашивка SAMMI', shortLabel: 'Нашивка', icon: '🏷️', defaultColor: '#141417', defaultScale: 1.0 },
  { kind: 'stud_metal', label: 'Металл. заклёпка', shortLabel: 'Заклёпка', icon: '✦', defaultColor: '#E4E4E7', defaultScale: 1.0 },
  { kind: 'belt_buckle', label: 'Декоративная пряжка', shortLabel: 'Пряжка', icon: '⬜', defaultColor: '#C9A227', defaultScale: 1.0 },
];

/**
 * Builds a clean, sculpted 3D detail mesh (buttons, pockets, zipper, ribbon bow, badge, buckle, stud)
 * oriented flush along the garment surface normal so it sits organically on skirts, coats, T-shirts, etc.
 */
export function buildPlacedDetailMesh(
  detail: PlacedGarmentDetail,
  fabricHex: string,
  isDraft = false,
): THREE.Group {
  const group = new THREE.Group();
  const tone = detail.colorHex || fabricHex;

  if (detail.kind === 'button_classic' || detail.kind === 'button_pearl' || detail.kind === 'button_gold') {
    const isPearl = detail.kind === 'button_pearl';
    const isGold = detail.kind === 'button_gold';
    const mat = new THREE.MeshPhysicalMaterial({
      color: isPearl ? 0xfaf7ef : isGold ? 0xd9b23c : new THREE.Color(detail.colorHex || '#1f1f24'),
      roughness: isPearl ? 0.18 : isGold ? 0.24 : 0.42,
      metalness: isGold ? 0.85 : isPearl ? 0.08 : 0.15,
      clearcoat: isPearl ? 0.8 : 0.2,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.006, 22), mat);
    disc.rotation.x = Math.PI / 2;
    group.add(disc);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0022, 10, 22), mat);
    rim.position.z = 0.003;
    group.add(rim);

    // 4 tiny thread holes
    const holeMat = new THREE.MeshBasicMaterial({ color: isPearl ? 0x9ca3af : 0x09090b });
    for (const [hx, hy] of [[-0.0035, 0.0035], [0.0035, 0.0035], [-0.0035, -0.0035], [0.0035, -0.0035]] as const) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.0015, 8), holeMat);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(hx, hy, 0.0035);
      group.add(hole);
    }
  } else if (detail.kind === 'pocket_patch' || detail.kind === 'pocket_cargo') {
    const isCargo = detail.kind === 'pocket_cargo';
    const baseColor = new THREE.Color(fabricHex).multiplyScalar(0.86);
    const mat = new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness: 0.78,
      sheen: 0.45,
      sheenRoughness: 0.7,
    });
    const w = isCargo ? 0.095 : 0.082;
    const h = isCargo ? 0.115 : 0.092;
    const d = isCargo ? 0.018 : 0.009;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    body.position.z = d * 0.5;
    group.add(body);

    // Top stitched flap / hem
    const flap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.03, isCargo ? 0.032 : 0.014, d * 0.5 + 0.004),
      new THREE.MeshPhysicalMaterial({ color: baseColor.clone().multiplyScalar(0.92), roughness: 0.75 }),
    );
    flap.position.set(0, h * 0.5 - (isCargo ? 0.015 : 0.007), d * 0.75);
    group.add(flap);

    if (isCargo) {
      const snap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.004, 14),
        new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.8, roughness: 0.25 }),
      );
      snap.rotation.x = Math.PI / 2;
      snap.position.set(0, h * 0.5 - 0.022, d + 0.005);
      group.add(snap);
    }
  } else if (detail.kind === 'zipper_silver') {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.85, roughness: 0.22 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.004), tapeMat);
    tape.position.z = 0.002;
    group.add(tape);

    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.155, 0.007), metalMat);
    teeth.position.z = 0.004;
    group.add(teeth);

    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.022, 0.008), metalMat);
    pull.position.set(0, 0.068, 0.008);
    group.add(pull);
  } else if (detail.kind === 'bow_ribbon') {
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tone === fabricHex ? '#DB2777' : tone),
      roughness: 0.36,
      sheen: 0.7,
      sheenRoughness: 0.45,
    });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), ribbonMat);
    knot.scale.set(0.9, 0.85, 0.7);
    knot.position.z = 0.008;
    group.add(knot);

    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0065, 10, 20), ribbonMat);
      loop.position.set(side * 0.024, 0.004, 0.007);
      loop.scale.set(1.25, 0.78, 0.65);
      loop.rotation.z = side * 0.18;
      group.add(loop);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.048, 0.003), ribbonMat);
      tail.position.set(side * 0.014, -0.028, 0.005);
      tail.rotation.z = side * 0.24;
      group.add(tail);
    }
  } else if (detail.kind === 'patch_sammi') {
    const badgeMat = new THREE.MeshStandardMaterial({ color: 0x141417, roughness: 0.68 });
    const borderMat = new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.45 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.005), badgeMat);
    plate.position.z = 0.003;
    group.add(plate);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.032, 0.003), borderMat);
    frame.position.z = 0.0015;
    group.add(frame);
  } else if (detail.kind === 'belt_buckle') {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.22 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 10, 4), metalMat);
    ring.rotation.z = Math.PI / 4;
    ring.scale.set(1.2, 0.85, 0.6);
    ring.position.z = 0.005;
    group.add(ring);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0035, 0.004), metalMat);
    pin.position.z = 0.007;
    group.add(pin);
  } else {
    // stud_metal
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.88, roughness: 0.2 });
    const stud = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.009, 6), metalMat);
    stud.rotation.x = Math.PI / 2;
    stud.position.z = 0.0045;
    group.add(stud);
  }

  // Highlight active draggable ghost with a crisp SAMMI violet placement halo
  if (isDraft) {
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.032, 0.038, 28),
      new THREE.MeshBasicMaterial({ color: 0x7c3aed, side: THREE.DoubleSide }),
    );
    halo.position.z = 0.006;
    group.add(halo);
  }

  const normal = new THREE.Vector3(detail.nx, detail.ny, detail.nz);
  if (normal.lengthSq() < 0.0001) normal.set(0, 0, 1);
  normal.normalize();

  group.position.set(detail.x, detail.y, detail.z).addScaledVector(normal, 0.003);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  group.scale.setScalar(detail.scale || 1);

  return group;
}
