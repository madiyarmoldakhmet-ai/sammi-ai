import { formatAssetLabel, isUuid } from '@/features/assets/assetId';
import type { DesignElement } from '@/shared/schemas/designSpec';
import { newElementId } from '../model/editorState';
import { useEditorStore } from '../model/editorStore';
import { entriesOfKind, findEntry } from '../model/catalog';
import { isImageElement } from '../model/images';
import { CANVAS_H, CANVAS_W, sortedElements } from '../model/scene';
import { ColorField, SliderField, SmallButton } from './controls';

export function EditPanel() {
  const state = useEditorStore((s) => s.state);
  const dispatch = useEditorStore((s) => s.dispatch);
  const elements = sortedElements(state.spec.views[state.view].elements);
  const selected = elements.find((e) => e.id === state.selectedId);

  const update = (id: string, patch: { visible: boolean }, key: string) => dispatch({ type: 'updateElement', id, patch, key: `${id}:${key}` });

  return (
    <div className="space-y-8">
      {selected ? (
        <Properties key={selected.id} />
      ) : (
        <p className="text-sm text-gray-600">Select a part on the garment or in the list below to edit it.</p>
      )}

      <section aria-labelledby="layers-h" className="space-y-2">
        <h3 id="layers-h" className="text-sm font-semibold">
          Parts in the {state.view} view
        </h3>
        {elements.length === 0 ? (
          <p className="text-sm text-gray-600">Nothing added yet. Use the Add tab.</p>
        ) : (
          <ul className="divide-y divide-gray-200 border-y border-gray-200">
            {[...elements].reverse().map((e) => {
              const entry = findEntry(e.kind, e.variant);
              return (
                <li key={e.id} className="flex items-center gap-2 py-1">
                  <button type="button" onClick={() => dispatch({ type: 'select', id: e.id })} aria-pressed={e.id === state.selectedId} className={`flex-1 px-2 py-2 text-left text-sm ${e.id === state.selectedId ? 'font-semibold text-brand-600' : ''}`}>
                    {entry?.label ?? (isImageElement(e) ? `Image${e.assetId && isUuid(e.assetId) ? ` ${formatAssetLabel(e.assetId)}` : ''}` : `${e.kind}/${e.variant}`)}
                    {!e.visible ? <span className="text-gray-600"> (hidden)</span> : null}
                  </button>
                  <SmallButton aria-label={e.visible ? 'Hide part' : 'Show part'} onClick={() => update(e.id, { visible: !e.visible }, 'visible')}>
                    {e.visible ? 'Hide' : 'Show'}
                  </SmallButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Properties() {
  const state = useEditorStore((s) => s.state);
  const dispatch = useEditorStore((s) => s.dispatch);
  const el = Object.values(state.spec.views).flatMap((v) => v.elements).find((e) => e.id === state.selectedId);
  if (!el) return null;
  const image = isImageElement(el);
  const entry = findEntry(el.kind, el.variant);
  const variants = entriesOfKind(el.kind);
  const patch = (p: Partial<Omit<DesignElement, 'id'>>, key: string) => dispatch({ type: 'updateElement', id: el.id, patch: p, key: `${el.id}:${key}` });
  const wPct = el.width * 100;
  const hPct = el.height * 100;

  return (
    <section aria-labelledby="props-h" className="space-y-5">
      <h3 id="props-h" className="text-sm font-semibold">
        {entry?.label ?? (image ? 'Image' : 'Part')}
      </h3>
      {image ? (
        <p className="text-xs text-gray-600">{el.assetId && isUuid(el.assetId) ? formatAssetLabel(el.assetId) : 'No image selected'} · keeps its proportions</p>
      ) : null}

      {variants.length > 1 ? (
        <div className="space-y-2">
          <label htmlFor="variant" className="block text-sm font-medium">
            Style
          </label>
          <select id="variant" value={el.variant} onChange={(e) => patch({ variant: e.target.value }, 'variant')} className="w-full border border-gray-200 bg-paper px-3 py-2">
            {variants.map((v) => (
              <option key={v.variant} value={v.variant}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {image ? null : <ColorField label="Color" value={el.color ?? entry?.color ?? '#999999'} idPrefix="el" onChange={(hex) => patch({ color: hex }, 'color')} />}

      {entry?.text !== undefined ? (
        <div className="space-y-2">
          <label htmlFor="el-text" className="block text-sm font-medium">
            Text
          </label>
          <input id="el-text" value={el.text ?? ''} maxLength={40} onChange={(e) => patch({ text: e.target.value }, 'text')} className="w-full border border-gray-200 bg-paper px-3 py-2" />
        </div>
      ) : null}

      <div className="space-y-3">
        <SliderField id="el-x" label="Left to right" value={el.x * 100} min={0} max={100} step={0.5} unit="%" onChange={(v) => patch({ x: v / 100 }, 'x')} />
        <SliderField id="el-y" label="Top to bottom" value={el.y * 100} min={0} max={100} step={0.5} unit="%" onChange={(v) => patch({ y: v / 100 }, 'y')} />
        {image ? (
          <SliderField id="el-size" label="Size" value={wPct} min={2} max={Math.min(100, 100 * (el.width / el.height))} step={0.5} unit="%" onChange={(v) => patch({ width: v / 100, height: (v / 100) * (el.height / el.width) }, 'size')} />
        ) : entry?.lockAspect ? (
          <SliderField id="el-size" label="Size" value={wPct} min={2} max={40} step={0.5} unit="%" onChange={(v) => patch({ width: v / 100, height: (v / 100) * (CANVAS_W / CANVAS_H) }, 'size')} />
        ) : (
          <>
            <SliderField id="el-w" label="Width" value={wPct} min={2} max={100} step={0.5} unit="%" onChange={(v) => patch({ width: v / 100 }, 'w')} />
            <SliderField id="el-h" label="Height" value={hPct} min={2} max={100} step={0.5} unit="%" onChange={(v) => patch({ height: v / 100 }, 'h')} />
          </>
        )}
        <SliderField id="el-rot" label="Rotation" value={el.rotation} min={-180} max={180} step={1} unit="°" onChange={(v) => patch({ rotation: v }, 'rot')} />
      </div>

      <div className="flex flex-wrap gap-2">
        <SmallButton onClick={() => dispatch({ type: 'reorder', id: el.id, direction: 'forward' })}>Bring forward</SmallButton>
        <SmallButton onClick={() => dispatch({ type: 'reorder', id: el.id, direction: 'backward' })}>Send backward</SmallButton>
        <SmallButton onClick={() => { const id = newElementId(); dispatch({ type: 'duplicateElement', id: el.id, newId: id }); dispatch({ type: 'select', id }); }}>Duplicate</SmallButton>
        <SmallButton aria-pressed={el.locked} onClick={() => patch({ locked: !el.locked }, 'locked')}>{el.locked ? 'Unlock position' : 'Lock position'}</SmallButton>
        <SmallButton className="border-danger text-danger" onClick={() => dispatch({ type: 'removeElement', id: el.id })}>Delete</SmallButton>
      </div>
    </section>
  );
}
