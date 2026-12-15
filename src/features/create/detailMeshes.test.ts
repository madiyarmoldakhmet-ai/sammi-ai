import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildPlacedDetailMesh,
  DETAIL_CATEGORIES,
  DETAIL_COLOR_SWATCHES,
  PLACED_DETAIL_CATALOG,
} from './detailMeshes';
import { getClothPhysicsProfile } from './clothPhysics';
import { COLOR_FAMILIES, SEED_FABRICS } from '@/features/platform/platformData';
import type { FabricMaterialType } from '@/features/platform/types';

describe('detailMeshes & expanded fabrics', () => {
  it('builds a valid Three.js mesh group for all 34 catalog placed details and applies custom colors', () => {
    expect(PLACED_DETAIL_CATALOG.length).toBe(34);
    expect(DETAIL_CATEGORIES.length).toBe(6);
    expect(DETAIL_COLOR_SWATCHES.length).toBe(16);
    expect(PLACED_DETAIL_CATALOG.filter((d) => d.category === 'buttons').length).toBe(12);
    expect(PLACED_DETAIL_CATALOG.filter((d) => d.category === 'bows').length).toBe(6);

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
          colorHex: '#EC4899',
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

    // Verify "fabric" color inheritance works without throwing
    const matchFabricGroup = buildPlacedDetailMesh(
      {
        id: 'test-fabric-match',
        kind: 'pocket_heart',
        label: 'Карман-сердце',
        x: 0,
        y: 1,
        z: 0.15,
        nx: 0,
        ny: 0,
        nz: 1,
        scale: 1,
        colorHex: 'fabric',
      },
      '#DC2626',
      false,
    );
    expect(matchFabricGroup.children.length).toBeGreaterThan(0);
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
