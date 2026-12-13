import {
  ASSET_SOURCES, CLOSURES, COLLARS, DETAIL_PLACEMENTS, FITS, GARMENT_TYPES, LENGTHS, NECKLINES, PATTERNS, POCKET_KINDS, POCKET_PLACEMENTS,
  SILHOUETTES, SLEEVE_LENGTHS, SLEEVE_STYLES,
} from '../src/shared/schemas/designBrief';

/**
 * JSON Schema (draft 2020-12) of DesignBrief v1, built from the SAME constants as the Zod schema.
 * Zod (src/shared/schemas/designBrief.ts) is the source of truth; a test fails if docs/design-brief.schema.json drifts from this.
 * Regenerate the file with `npx tsx scripts/printDesignBriefSchema.ts > docs/design-brief.schema.json`.
 * Note: the Zod schema is more lenient on input from the model (an unknown enum word drops that field); this schema describes the VALID, normalized shape.
 */
const hex = { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' };
const en = (v: readonly string[]) => ({ enum: [...v] });
const str = (max: number) => ({ type: 'string', minLength: 1, maxLength: max });

export function designBriefJsonSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://sammi.ai/schemas/design-brief-v1.json',
    title: 'DesignBrief v1',
    type: 'object',
    required: ['schemaVersion', 'summary', 'language', 'garment', 'colors', 'pockets', 'details', 'style', 'assetRefs'],
    additionalProperties: false,
    properties: {
      schemaVersion: { const: 1 },
      summary: str(200),
      language: { type: 'string', minLength: 2, maxLength: 12 },
      garment: { type: 'object', required: ['type'], additionalProperties: false, properties: { type: en(GARMENT_TYPES), customName: str(40) } },
      fit: en(FITS),
      silhouette: en(SILHOUETTES),
      length: en(LENGTHS),
      colors: { type: 'object', required: ['primary'], additionalProperties: false, properties: { primary: hex, primaryName: str(40), secondary: hex, accent: hex } },
      material: { type: 'object', additionalProperties: false, properties: { fabricId: str(30), description: str(80) } },
      neckline: en(NECKLINES),
      collar: en(COLLARS),
      sleeves: { type: 'object', additionalProperties: false, properties: { length: en(SLEEVE_LENGTHS), style: en(SLEEVE_STYLES), cuffs: { type: 'boolean' } } },
      pockets: { type: 'array', maxItems: 6, items: { type: 'object', required: ['kind', 'placement'], additionalProperties: false, properties: { kind: en(POCKET_KINDS), placement: en(POCKET_PLACEMENTS), color: hex } } },
      closure: { type: 'object', required: ['type'], additionalProperties: false, properties: { type: en(CLOSURES), count: { type: 'integer', minimum: 0, maximum: 12 } } },
      pattern: { type: 'object', required: ['type'], additionalProperties: false, properties: { type: en(PATTERNS), description: str(100) } },
      details: {
        type: 'array', maxItems: 8,
        items: { type: 'object', required: ['description'], additionalProperties: false, properties: { description: str(160), libraryId: { type: 'string', maxLength: 80 }, color: hex, text: str(40), placement: en(DETAIL_PLACEMENTS) } },
      },
      style: { type: 'array', maxItems: 6, items: str(30) },
      assetRefs: { type: 'array', maxItems: 6, items: { type: 'object', required: ['id', 'source'], additionalProperties: false, properties: { id: str(80), source: en(ASSET_SOURCES), role: { type: 'string', maxLength: 30 } } } },
      notes: str(300),
    },
  };
}
