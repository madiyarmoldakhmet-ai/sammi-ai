/**
 * Asset IDs (Stage 6.2). One parser for every id the app can meet. Pure: no imports, no I/O.
 *
 *   built-in part     part:<kind>/<variant>     (Stage 6.1, used in /studio?add= links and by the AI Designer)
 *   built-in fabric   fabric:<material>         (Stage 6.1)
 *   user image        asset:<uuid>              canonical form
 *                     ASSET-<uuid>              accepted alias (prefix as shown in the UI; case-insensitive)
 *                     <uuid>                    accepted too: that is how DesignSpec (`assetId`) and the AI brief store it
 *
 * Old ids keep working unchanged. The only widening is for built-in segments, which may now contain digits, `-` and `_`
 * after a first letter (they were limited to letters a-z, so an id such as `part:pocket/patch2` could never be opened).
 * Everything is still matched in full (anchored), case-sensitively for built-ins, with a length cap.
 */

/** Same shape as zod's `.uuid()` (8-4-4-4-12 hex), so every `assetId` the DesignSpec accepts is understood here, and the reverse. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEGMENT = '[a-z][a-z0-9_-]{0,29}';
const PART_RE = new RegExp(`^part:(${SEGMENT})/(${SEGMENT})$`);
const FABRIC_RE = new RegExp(`^fabric:(${SEGMENT})$`);
/** `asset:<uuid>` or `ASSET-<uuid>`; the word `asset` is case-insensitive, the uuid is captured for validation. */
const USER_PREFIXED_RE = /^asset[:-]([0-9a-f-]{36})$/i;

/** Longest id accepted anywhere (the AI brief caps ids at 80 characters). */
export const MAX_ASSET_ID_LENGTH = 80;

export type AssetRef =
  | { source: 'builtin'; type: 'part'; kind: string; variant: string }
  | { source: 'builtin'; type: 'fabric'; materialId: string }
  | { source: 'user'; type: 'image'; assetId: string };

export const isUuid = (v: unknown): v is string => typeof v === 'string' && v.length === 36 && UUID_RE.test(v);

/** Built-in ids only (`part:` / `fabric:`). `null` for anything else. */
export function parseBuiltinAssetId(raw: unknown): Extract<AssetRef, { source: 'builtin' }> | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_ASSET_ID_LENGTH) return null;
  const part = PART_RE.exec(raw);
  if (part) return { source: 'builtin', type: 'part', kind: part[1]!, variant: part[2]! };
  const fabric = FABRIC_RE.exec(raw);
  return fabric ? { source: 'builtin', type: 'fabric', materialId: fabric[1]! } : null;
}

/** The lowercase uuid of a user asset from `asset:<uuid>`, `ASSET-<uuid>` or a bare uuid; `null` otherwise (short labels are NOT ids). */
export function normalizeUserAssetId(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_ASSET_ID_LENGTH) return null;
  const prefixed = USER_PREFIXED_RE.exec(raw);
  const candidate = prefixed ? prefixed[1]! : raw;
  return isUuid(candidate) ? candidate.toLowerCase() : null;
}

/** Any asset id the app knows. `null` for anything unexpected: never throws. */
export function parseAssetId(raw: unknown): AssetRef | null {
  const builtin = parseBuiltinAssetId(raw);
  if (builtin) return builtin;
  const uuid = normalizeUserAssetId(raw);
  return uuid ? { source: 'user', type: 'image', assetId: uuid } : null;
}

/** Canonical string for a user asset, used in links and in the library: `asset:<uuid>`. */
export const userAssetKey = (uuid: string): string => `asset:${uuid.toLowerCase()}`;

/** Short label shown in the UI: `ASSET-` + the first 8 hex digits, uppercase. For people to recognise an asset; it cannot be parsed back. */
export function formatAssetLabel(uuid: string): string {
  const head = uuid.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `ASSET-${head}`;
}
/** Matches exactly what `formatAssetLabel` produces. */
export const isAssetLabel = (v: unknown): boolean => typeof v === 'string' && /^ASSET-[0-9A-F]{8}$/.test(v);
