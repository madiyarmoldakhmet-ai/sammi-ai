import { describe, expect, it } from 'vitest';
import { createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import { parseDesignRow, validateForSave } from './designRows';

const id = '3f2b8d3e-6a3b-4c51-9d9e-0a1b2c3d4e5f';
const row = (spec: unknown) => ({ id, title: 'Mine', template_id: 'tee', spec, created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T01:00:00Z' });

describe('parseDesignRow', () => {
  it('reads a valid row', () => {
    const d = parseDesignRow(row(createEmptyDesignSpec('shirt')));
    expect(d?.templateId).toBe('shirt');
    expect(d?.title).toBe('Mine');
  });
  it('returns null for corrupt or unsupported specs instead of throwing', () => {
    expect(parseDesignRow(row({ schemaVersion: 99 }))).toBe(null);
    expect(parseDesignRow(row(null))).toBe(null);
    expect(parseDesignRow({ nope: true })).toBe(null);
    expect(parseDesignRow('x')).toBe(null);
  });
});

describe('validateForSave', () => {
  const spec = createEmptyDesignSpec('tee');
  it('accepts a good design and trims the title', () => {
    const r = validateForSave('  My tee ', spec);
    expect(r.ok && r.title).toBe('My tee');
  });
  it('rejects empty or over-long titles and invalid specs', () => {
    expect(validateForSave('   ', spec).ok).toBe(false);
    expect(validateForSave('x'.repeat(121), spec).ok).toBe(false);
    expect(validateForSave('ok', { schemaVersion: 1 }).ok).toBe(false);
  });
});
