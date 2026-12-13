import { useMemo } from 'react';
import { createEmptyDesignSpec } from '@/shared/schemas/designSpec';
import { useEditorStore } from '../model/editorStore';
import { DEFAULT_MATERIAL, MATERIALS } from '../model/materials';
import { TEMPLATES } from '../model/templates';
import { ColorField } from './controls';
import { ScenePreview } from './ScenePreview';

export function GarmentPanel() {
  const spec = useEditorStore((s) => s.state.spec);
  const dispatch = useEditorStore((s) => s.dispatch);
  const color = spec.base.color;
  const material = spec.base.materialId ?? DEFAULT_MATERIAL;
  const previews = useMemo(() => TEMPLATES.map((t) => ({ t, spec: createEmptyDesignSpec(t.id, color) })), [color]);

  return (
    <div className="space-y-8">
      <section aria-labelledby="tpl-h" className="space-y-3">
        <h3 id="tpl-h" className="text-sm font-semibold">
          Garment
        </h3>
        <p className="text-sm text-gray-600">Changing the garment starts a clean design (you can undo). Color and fabric are kept.</p>
        <div className="grid grid-cols-2 gap-3">
          {previews.map(({ t, spec: p }) => (
            <button
              key={t.id} type="button" aria-pressed={spec.templateId === t.id} onClick={() => dispatch({ type: 'setTemplate', templateId: t.id })}
              className={`border p-2 text-left transition-colors hover:bg-gray-50 ${spec.templateId === t.id ? 'border-ink ring-1 ring-brand-500' : 'border-gray-200'}`}
            >
              <ScenePreview spec={p} alt="" className="aspect-[4/5] w-full object-contain" />
              <span className="mt-2 block text-sm font-medium">{t.name}</span>
              <span className="block text-xs text-gray-600">{t.description}</span>
            </button>
          ))}
        </div>
      </section>

      <ColorField label="Garment color" value={color} idPrefix="base" onChange={(hex) => dispatch({ type: 'setBase', color: hex })} />

      <section aria-labelledby="fab-h" className="space-y-3">
        <h3 id="fab-h" className="text-sm font-semibold">
          Fabric
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {MATERIALS.map((m) => (
            <button
              key={m.id} type="button" aria-pressed={material === m.id} onClick={() => dispatch({ type: 'setBase', materialId: m.id })}
              className={`border px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50 ${material === m.id ? 'border-ink ring-1 ring-brand-500' : 'border-gray-200'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
