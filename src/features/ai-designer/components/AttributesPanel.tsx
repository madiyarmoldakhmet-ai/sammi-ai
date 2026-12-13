import { ColorField, SmallButton } from '@/features/editor/components/controls';
import { SelectField } from '@/shared/ui/ui';
import {
  CLOSURES, COLLARS, FITS, GARMENT_TYPES, LENGTHS, POCKET_KINDS, POCKET_PLACEMENTS, SLEEVE_LENGTHS,
  type DesignBrief, type GarmentType,
} from '@/shared/schemas/designBrief';
import type { DesignerAsset } from '../assets/assetRegistry';
import {
  MAX_POCKETS, addPocket, removeDetail, removePocket, setClosure, setCollar, setCuffs, setFabric, setFit, setGarmentType, setLength,
  setPrimaryColor, setSecondaryColor, setSleeveLength,
} from '../model/briefEdit';

type Edit = (key: string, brief: DesignBrief) => void;
const NONE = '';
const label = (s: string) => s.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** `value` of a select that may be unspecified in the brief. */
const opt = <T extends string>(all: readonly T[]) => all.map((v) => <option key={v} value={v}>{label(v)}</option>);

/**
 * Block 4: change single characteristics by hand. Each control edits ONE field of the brief (briefEdit.ts); the 2D preview
 * updates at once, and an existing AI image is marked outdated until the user generates it again.
 */
export function AttributesPanel({ brief, fabrics, onEdit }: { brief: DesignBrief; fabrics: readonly DesignerAsset[]; onEdit: Edit }) {
  const fabricValue = brief.material?.fabricId !== undefined && fabrics.some((f) => f.id === `fabric:${brief.material?.fabricId}`) ? brief.material.fabricId : NONE;
  const closure = brief.closure?.type ?? 'none';
  return (
    <section aria-labelledby="attr-h" className="space-y-4">
      <h2 id="attr-h" className="text-sm font-semibold">Details you can change</h2>
      <SelectField id="attr-garment" label="Garment" value={brief.garment.type} onChange={(e) => onEdit('garment', setGarmentType(brief, e.target.value as GarmentType))}>
        {GARMENT_TYPES.map((g) => <option key={g} value={g}>{g === 'other' ? (brief.garment.customName ?? 'Other') : label(g)}</option>)}
      </SelectField>

      <ColorField label="Main color" idPrefix="attr-primary" value={brief.colors.primary} onChange={(hex) => onEdit('primary', setPrimaryColor(brief, hex))} />
      <div className="space-y-2">
        <ColorField label="Second color (optional, used for stripes and trims)" idPrefix="attr-secondary" value={brief.colors.secondary ?? '#111111'} onChange={(hex) => onEdit('secondary', setSecondaryColor(brief, hex))} />
        {brief.colors.secondary ? <SmallButton onClick={() => onEdit('secondary-clear', setSecondaryColor(brief, undefined))}>Remove second color</SmallButton> : null}
      </div>

      <SelectField id="attr-fabric" label="Fabric" value={fabricValue} onChange={(e) => onEdit('fabric', setFabric(brief, e.target.value === NONE ? undefined : e.target.value))}>
        <option value={NONE}>{brief.material?.description && fabricValue === NONE ? `Not in library: ${brief.material.description}` : 'Not specified'}</option>
        {fabrics.map((f) => <option key={f.id} value={f.id.replace(/^fabric:/, '')}>{f.name}</option>)}
      </SelectField>

      <div className="grid grid-cols-2 gap-3">
        <SelectField id="attr-fit" label="Fit" value={brief.fit ?? NONE} onChange={(e) => onEdit('fit', setFit(brief, e.target.value === NONE ? undefined : (e.target.value as DesignBrief['fit'])))}>
          <option value={NONE}>Not specified</option>{opt(FITS)}
        </SelectField>
        <SelectField id="attr-length" label="Length" value={brief.length ?? NONE} onChange={(e) => onEdit('length', setLength(brief, e.target.value === NONE ? undefined : (e.target.value as DesignBrief['length'])))}>
          <option value={NONE}>Not specified</option>{opt(LENGTHS)}
        </SelectField>
        <SelectField id="attr-collar" label="Collar" value={brief.collar ?? NONE} onChange={(e) => onEdit('collar', setCollar(brief, e.target.value === NONE ? undefined : (e.target.value as DesignBrief['collar'])))}>
          <option value={NONE}>Not specified</option>{opt(COLLARS)}
        </SelectField>
        <SelectField id="attr-sleeves" label="Sleeves" value={brief.sleeves?.length ?? NONE} onChange={(e) => onEdit('sleeves', setSleeveLength(brief, e.target.value === NONE ? undefined : (e.target.value as NonNullable<DesignBrief['sleeves']>['length'])))}>
          <option value={NONE}>Not specified</option>{opt(SLEEVE_LENGTHS)}
        </SelectField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={brief.sleeves?.cuffs === true} onChange={(e) => onEdit('cuffs', setCuffs(brief, e.target.checked))} /> Cuffs
      </label>

      <div className="grid grid-cols-2 gap-3">
        <SelectField id="attr-closure" label="Closure" value={closure} onChange={(e) => onEdit('closure', setClosure(brief, e.target.value as NonNullable<DesignBrief['closure']>['type']))}>
          {opt(CLOSURES)}
        </SelectField>
        {closure === 'buttons' || closure === 'snaps' ? (
          <div className="space-y-2">
            <label htmlFor="attr-count" className="block text-sm font-medium">How many</label>
            <input id="attr-count" type="number" min={0} max={12} value={brief.closure?.count ?? 5} onChange={(e) => onEdit('closure-count', setClosure(brief, closure, Number(e.target.value)))} className="w-full border border-gray-200 bg-paper px-4 py-3 text-base outline-none focus:border-ink" />
          </div>
        ) : null}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Pockets ({brief.pockets.length}/{MAX_POCKETS})</legend>
        {brief.pockets.length === 0 ? <p className="text-sm text-gray-600">No pockets.</p> : (
          <ul className="space-y-2">
            {brief.pockets.map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-2 border border-gray-200 px-3 py-2 text-sm">
                <span>{label(p.kind)} · {label(p.placement)}</span>
                <SmallButton aria-label={`Remove pocket ${i + 1}`} onClick={() => onEdit(`pocket-rm-${i}`, removePocket(brief, i))}>Remove</SmallButton>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          {POCKET_KINDS.map((k) => (
            <SmallButton key={k} disabled={brief.pockets.length >= MAX_POCKETS} onClick={() => onEdit(`pocket-add-${brief.pockets.length}`, addPocket(brief, k, POCKET_PLACEMENTS[brief.pockets.length % 2 === 0 ? 0 : 1]))}>
              Add {k} pocket
            </SmallButton>
          ))}
        </div>
      </fieldset>

      {brief.details.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Other details</legend>
          <ul className="space-y-2">
            {brief.details.map((d, i) => (
              <li key={`${i}-${d.description}`} className="flex items-center justify-between gap-2 border border-gray-200 px-3 py-2 text-sm">
                <span className="min-w-0 break-words">{d.description}</span>
                <SmallButton aria-label={`Remove detail ${d.description}`} onClick={() => onEdit(`detail-rm-${i}`, removeDetail(brief, i))}>Remove</SmallButton>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
    </section>
  );
}
