import { ScenePreview } from '@/features/editor/components/ScenePreview';
import type { DesignSpec } from '@/shared/schemas/designSpec';
import type { MappingReport } from '../model/briefToSpec';

function List({ title, items, tone }: { title: string; items: string[]; tone: 'ok' | 'warn' | 'no' }) {
  if (items.length === 0) return null;
  const mark = tone === 'ok' ? '✓' : tone === 'warn' ? '≈' : '✗';
  return (
    <div>
      <h3 className="text-xs font-semibold">{title}</h3>
      <ul className="mt-1 space-y-1 text-sm">
        {items.map((t, i) => (
          <li key={`${i}-${t}`} className="flex gap-2"><span aria-hidden="true" className="w-4 shrink-0 text-gray-600">{mark}</span><span>{t}</span></li>
        ))}
      </ul>
    </div>
  );
}

/** The 2D editor's rendering of the brief, plus an honest list of what it could and could not reproduce. */
export function MappingReportPanel({ spec, report }: { spec: DesignSpec; report: MappingReport }) {
  return (
    <section aria-labelledby="map-h" className="space-y-3">
      <h2 id="map-h" className="text-sm font-semibold">How the 2D editor will show it</h2>
      <ScenePreview spec={spec} alt="Preview of the design in the 2D editor, front view" className="mx-auto aspect-[4/5] w-full max-w-[16rem] border border-gray-200 object-contain" />
      <div className="space-y-3">
        <List title="Reproduced" items={report.applied} tone="ok" />
        <List title="Approximated" items={report.approximated} tone="warn" />
        <List title="Not possible in the 2D editor (kept in the AI image only)" items={report.unsupported} tone="no" />
      </div>
    </section>
  );
}
