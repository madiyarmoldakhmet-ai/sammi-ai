import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getClothPhysicsProfile, VerletClothSimulation } from './clothPhysics';

describe('VerletClothSimulation', () => {
  it('assigns lighter, flowier physics to silk than structured denim', () => {
    const silk = getClothPhysicsProfile('Шёлк', 'satin', 120);
    const denim = getClothPhysicsProfile('Деним', 'twill', 360);
    expect(silk.mass).toBeLessThan(denim.mass);
    expect(silk.stiffness).toBeLessThan(denim.stiffness);
    expect(silk.windResponsiveness).toBeGreaterThan(denim.windResponsiveness);

    // Heavy cotton (e.g. Carbon Heavy 320-380gsm) must be highly structured & barely sway in wind
    const heavyCotton = getClothPhysicsProfile('Хлопок', 'plain', 340);
    expect(heavyCotton.stiffness).toBeGreaterThanOrEqual(0.88);
    expect(heavyCotton.windResponsiveness).toBeLessThanOrEqual(0.2);
  });

  it('keeps top pinned vertices fixed, swings free hem vertices on spin/wind, and never violates body collision radius', () => {
    const rings = 6;
    const segs = 12;
    const stride = segs + 1;
    const positions = new Float32Array((rings + 1) * stride * 3);
    const minRadius = new Float32Array((rings + 1) * stride);

    for (let i = 0; i <= rings; i++) {
      const y = 0.4 + (i / rings) * 0.9;
      for (let j = 0; j <= segs; j++) {
        const theta = (j / segs) * Math.PI * 2;
        const r = 0.22;
        const idx = i * stride + j;
        positions[idx * 3] = Math.sin(theta) * r;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = Math.cos(theta) * r;
        minRadius[idx] = 0.19;
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const sim = new VerletClothSimulation({
      geometry: geom,
      rings,
      segs,
      pinTopRings: 2,
      profile: getClothPhysicsProfile('Шёлк', 'satin', 120),
      minRadiusPerVert: minRadius,
      isLongDrape: true,
    });

    const topIdx = rings * stride;
    const origTopX = positions[topIdx * 3]!;
    const origTopY = positions[topIdx * 3 + 1]!;
    const origHemX = positions[0]!;
    const origHemZ = positions[2]!;

    sim.triggerWindGust(1.5);
    for (let frame = 0; frame < 15; frame++) {
      sim.step(1 / 60, 4.5);
    }

    const updated = geom.getAttribute('position').array as Float32Array;
    // Top pinned ring stays locked to collar/waistband
    expect(updated[topIdx * 3]).toBeCloseTo(origTopX, 5);
    expect(updated[topIdx * 3 + 1]).toBeCloseTo(origTopY, 5);

    // Free bottom hem responds physically to wind & angular spin
    const hemShift = Math.hypot(updated[0]! - origHemX, updated[2]! - origHemZ);
    expect(hemShift).toBeGreaterThan(0.005);

    // Every vertex respects hard body collision constraint (zero skin clipping!)
    for (let i = 0; i <= rings; i++) {
      for (let j = 0; j < segs; j++) {
        const idx = i * stride + j;
        const r = Math.hypot(updated[idx * 3]!, updated[idx * 3 + 2]!);
        expect(r).toBeGreaterThanOrEqual(minRadius[idx]! - 1e-4);
      }
    }
  });
});
