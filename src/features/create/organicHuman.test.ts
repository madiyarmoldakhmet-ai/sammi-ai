import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SEED_FABRICS } from '@/features/platform/platformData';
import type { CreateGarmentType } from '@/features/platform/types';
import {
  applyOrganicHumanMorphs,
  buildShrinkwrappedGarment,
  extractOrganicHumanEnvelope,
} from './garmentMeshBuilder';
import { DEFAULT_GARMENT_DETAILS } from './promptParser';
import { Software3DRenderer } from './software3DRenderer';

function loadSammiHumanMeshFromDisk(): THREE.Mesh {
  const glbPath = path.resolve(process.cwd(), 'public/models/sammi-human.glb');
  const buf = fs.readFileSync(glbPath);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;

  const readAccessorFloat = (accIdx: number): Float32Array => {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const start = binStart + bv.byteOffset;
    const copy = buf.subarray(start, start + bv.byteLength);
    return new Float32Array(copy.buffer, copy.byteOffset, copy.byteLength / 4);
  };

  const readAccessorUint16 = (accIdx: number): Uint16Array => {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const start = binStart + bv.byteOffset;
    const copy = buf.subarray(start, start + bv.byteLength);
    return new Uint16Array(copy.buffer, copy.byteOffset, copy.byteLength / 2);
  };

  const geom = new THREE.BufferGeometry();
  geom.setIndex(new THREE.BufferAttribute(readAccessorUint16(0), 1));
  geom.setAttribute('position', new THREE.BufferAttribute(readAccessorFloat(1), 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(readAccessorFloat(2), 3));
  geom.morphAttributes.position = [
    new THREE.BufferAttribute(readAccessorFloat(3), 3),
    new THREE.BufferAttribute(readAccessorFloat(4), 3),
    new THREE.BufferAttribute(readAccessorFloat(5), 3),
    new THREE.BufferAttribute(readAccessorFloat(6), 3),
  ];

  const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial());
  mesh.morphTargetInfluences = [1, 0, 0, 0];
  mesh.userData = { ...gltf.meshes[0].extras };
  return mesh;
}

describe('CC0 MakeHuman sammi-human.glb & all 9 shrinkwrapped garments', () => {
  it('morphs cleanly between female, male, and neutral figures and extracts valid outer BodyEnvelopes', () => {
    const mesh = loadSammiHumanMeshFromDisk();
    const types = ['female', 'male', 'neutral'] as const;
    const shoulderWidths: Record<string, number> = {};

    for (const bt of types) {
      applyOrganicHumanMorphs(mesh, bt, bt === 'male' ? 182 : 168, bt === 'male' ? 78 : 56);
      const env = extractOrganicHumanEnvelope(mesh, bt);

      expect(env.neckY).toBeGreaterThan(1.35);
      expect(env.shoulderY).toBeGreaterThan(1.25);
      expect(env.waistY).toBeGreaterThan(0.85);
      expect(env.hipsY).toBeGreaterThan(0.78);
      expect(env.torsoR.every((r) => Number.isFinite(r) && r > 0.04)).toBe(true);
      expect(env.leftArm.radii.every((r) => Number.isFinite(r) && r > 0.015)).toBe(true);
      expect(env.leftLeg.radii.every((r) => Number.isFinite(r) && r > 0.02)).toBe(true);
      shoulderWidths[bt] = Math.abs(env.leftArm.start.x - env.rightArm.start.x);
    }

    // Male anatomical shoulders must be distinctly wider than female anatomical shoulders
    expect(shoulderWidths.male!).toBeGreaterThan(shoulderWidths.female!);
  });

  it('shrinkwraps all 9 garment types cleanly onto the organic human envelope (including jeans, rhinestones, floral)', () => {
    const mesh = loadSammiHumanMeshFromDisk();
    applyOrganicHumanMorphs(mesh, 'female', 168, 56);
    const env = extractOrganicHumanEnvelope(mesh, 'female');
    const fabric = SEED_FABRICS[0]!;
    const garments: CreateGarmentType[] = [
      'tshirt', 'hoodie', 'shirt', 'trousers', 'jeans', 'skirt', 'dress', 'jacket', 'coat',
    ];

    // Mock minimal 2D canvas for Node vitest environment
    const hadDoc = typeof globalThis.document !== 'undefined';
    if (!hadDoc) {
      (globalThis as unknown as Record<string, unknown>).document = {
        createElement: () => ({ width: 512, height: 512, style: {}, getContext: () => null }),
      };
    }

    try {
      for (const g of garments) {
        const det = {
          ...DEFAULT_GARMENT_DETAILS[g],
          pattern: g === 'dress' ? ('rhinestones' as const) : g === 'skirt' ? ('floral' as const) : ('solid' as const),
          laceZones: g === 'dress' ? (['hem', 'sleeves', 'neckline'] as const).slice() : undefined,
        };
        const built = buildShrinkwrappedGarment(g, fabric, det, env);
        expect(built.group.children.length).toBeGreaterThan(0);
      }
    } finally {
      if (!hadDoc) {
        delete (globalThis as unknown as Record<string, unknown>).document;
      }
    }
  });

  it('rasterizes sammi-human.glb + shrinkwrapped garment in Software3DRenderer without WebGL', () => {
    const hadDoc = typeof globalThis.document !== 'undefined';
    if (!hadDoc) {
      (globalThis as unknown as Record<string, unknown>).document = {
        createElement: () => ({
          width: 340,
          height: 440,
          style: {},
          getContext: () => null,
        }),
      };
    }

    try {
      const mesh = loadSammiHumanMeshFromDisk();
      mesh.material = new THREE.MeshPhysicalMaterial({ color: 0xe2c4ae, roughness: 0.54 });
      applyOrganicHumanMorphs(mesh, 'female', 168, 56);
      const env = extractOrganicHumanEnvelope(mesh, 'female');
      const fabric = SEED_FABRICS[0]!;
      const built = buildShrinkwrappedGarment('coat', fabric, DEFAULT_GARMENT_DETAILS.coat, env);

      const scene = new THREE.Scene();
      scene.add(mesh);
      scene.add(built.group);

      const camera = new THREE.PerspectiveCamera(31, 340 / 440, 0.1, 30);
      camera.position.set(0, 0.96, 3.55);
      camera.lookAt(0, 0.88, 0);

      const renderer = new Software3DRenderer();
      renderer.setSize(340, 440, false);
      const t0 = performance.now();
      renderer.render(scene, camera);
      const elapsedMs = performance.now() - t0;

      // Verify pixels were actually drawn into the framebuffer (not blank)
      const pix = (renderer as unknown as { pixels32: Uint32Array }).pixels32;
      const bgSample = pix[0];
      let drawnPixels = 0;
      for (let i = 0; i < pix.length; i++) {
        if (pix[i] !== bgSample) drawnPixels++;
      }
      expect(drawnPixels).toBeGreaterThan(8000);
      expect(elapsedMs).toBeLessThan(1500);
      renderer.dispose();
    } finally {
      if (!hadDoc) {
        delete (globalThis as unknown as Record<string, unknown>).document;
      }
    }
  });
});
