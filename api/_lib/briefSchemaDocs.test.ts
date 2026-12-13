import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { designBriefJsonSchema } from '../../scripts/designBriefJsonSchema';

// Lives in api/ because only the api tsconfig has Node types (the app tsconfig deliberately has none).
describe('docs/design-brief.schema.json', () => {
  it('matches the schema generated from the code (no drift)', () => {
    const file: unknown = JSON.parse(readFileSync(new URL('../../docs/design-brief.schema.json', import.meta.url), 'utf8'));
    expect(file).toEqual(designBriefJsonSchema());
  });
  it('lists every enum of the Zod schema', () => {
    const text = JSON.stringify(designBriefJsonSchema());
    for (const w of ['hoodie', 'oversized', 'three-quarter', 'lace-up', 'polka-dots', 'chest-right', 'builtin']) expect(text).toContain(w);
  });
});
