import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildPlacedDetailMesh, PLACED_DETAIL_CATALOG } from './detailMeshes';
import { getClothPhysicsProfile } from './clothPhysics';
import { COLOR_FAMILIES, SEED_FABRICS } from '@/features/platform/platformData';
import type { FabricMaterialType } from '@/features/platform/types';

describe('detailMeshes & expanded fabrics', () => {
  it('builds a valid Three.js mesh group for every catalog placed detail', () => {
    expect(PLACED_DETAIL_CATALOG.length).toBeGreaterThanOrEqual(10);

    for (const item of PLACED_DETAIL_CATALOG) {
      const group = buildPlacedDetailMesh(
        {
          id: `test-${item.kind}`,
          kind: item.kind,
          label: item.label,
          x: 0.05,
          y: 1.05,
          z: 0.14,
          nx: 0,
          ny: 0,
          nz: 1,
          scale: 1,
        },
        '#7C3AED',
        true,
      );

      expect(group).toBeInstanceOf(THREE.Group);
      expect(group.children.length).toBeGreaterThan(0);
      expect(Number.isFinite(group.position.x)).toBe(true);
      expect(Number.isFinite(group.position.y)).toBe(true);
      expect(Number.isFinite(group.position.z)).toBe(true);
    }
  });

  it('covers all 16 color families and 10 material types with cloth physics profiles', () => {
    expect(COLOR_FAMILIES.length).toBe(16);
    expect(SEED_FABRICS.length).toBeGreaterThanOrEqual(40);

    for (const cf of COLOR_FAMILIES) {
      const matching = SEED_FABRICS.filter((f) => f.colorFamily === cf.id && f.active);
      expect(matching.length).toBeGreaterThanOrEqual(2);
    }

    const expectedMaterials: FabricMaterialType[] = [
      'Хлопок',
      'Шерсть',
      'Деним',
      'Шёлк',
      'Лён',
      'Полиэстер',
      'Кашемир',
      'Вельвет',
      'Эко-кожа',
      'Твид',
    ];
    for (const mat of expectedMaterials) {
      expect(SEED_FABRICS.some((f) => f.materialType === mat)).toBe(true);
      const profile = getClothPhysicsProfile(mat, 'plain', 260);
      expect(profile.label.length).toBeGreaterThan(0);
      expect(profile.gravityScale).toBeGreaterThan(0);
      expect(profile.stiffness).toBeGreaterThan(0);
    }
  });
});
