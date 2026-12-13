import { describe, expect, it } from 'vitest';
import { DesignSpecSchema, createEmptyDesignSpec } from './designSpec';

const pocket = {
  id: 'el-1',
  kind: 'pocket',
  variant: 'patch',
  x: 0.3,
  y: 0.5,
  width: 0.2,
  height: 0.15,
};

describe('DesignSpecSchema', () => {
  it('accepts an empty design with all three views', () => {
    expect(DesignSpecSchema.safeParse(createEmptyDesignSpec('tee-basic')).success).toBe(true);
  });

  it('accepts an element and fills defaults', () => {
    const spec = createEmptyDesignSpec('tee-basic');
    spec.views.front.elements.push(pocket as never);
    const parsed = DesignSpecSchema.parse(spec);
    expect(parsed.views.front.elements[0]?.visible).toBe(true);
    expect(parsed.views.front.elements[0]?.rotation).toBe(0);
  });

  it('rejects an invalid base color', () => {
    const spec = { ...createEmptyDesignSpec('tee-basic'), base: { color: 'purple' } };
    expect(DesignSpecSchema.safeParse(spec).success).toBe(false);
  });

  it('rejects out-of-range coordinates', () => {
    const spec = createEmptyDesignSpec('tee-basic');
    spec.views.back.elements.push({ ...pocket, x: 1.4 } as never);
    expect(DesignSpecSchema.safeParse(spec).success).toBe(false);
  });

  it('rejects duplicate element ids across views', () => {
    const spec = createEmptyDesignSpec('tee-basic');
    spec.views.front.elements.push(pocket as never);
    spec.views.side.elements.push(pocket as never);
    expect(DesignSpecSchema.safeParse(spec).success).toBe(false);
  });

  it('rejects an unknown schema version', () => {
    const spec = { ...createEmptyDesignSpec('tee-basic'), schemaVersion: 2 };
    expect(DesignSpecSchema.safeParse(spec).success).toBe(false);
  });

  it('rejects a spec missing a view', () => {
    const spec = createEmptyDesignSpec('tee-basic') as unknown as { views: Record<string, unknown> };
    delete spec.views.side;
    expect(DesignSpecSchema.safeParse(spec).success).toBe(false);
  });
});
