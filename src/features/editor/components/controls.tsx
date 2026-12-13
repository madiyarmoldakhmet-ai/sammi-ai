import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { HEX_COLOR, SWATCHES } from '../model/color';

export function ColorField({ label, value, onChange, idPrefix }: { label: string; value: string; onChange: (hex: string) => void; idPrefix: string }) {
  const safe = HEX_COLOR.test(value) ? value : '#000000';
  return (
    <div className="space-y-2">
      <label htmlFor={`${idPrefix}-color`} className="block text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {SWATCHES.map((c) => (
          <button
            key={c} type="button" onClick={() => onChange(c)} aria-label={`Use color ${c}`} aria-pressed={safe.toUpperCase() === c}
            className={`h-8 w-8 border ${safe.toUpperCase() === c ? 'border-ink ring-2 ring-brand-500 ring-offset-1' : 'border-gray-200'}`}
            style={{ backgroundColor: c }}
          />
        ))}
        <input id={`${idPrefix}-color`} type="color" value={safe} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-12 cursor-pointer border border-gray-200 bg-paper p-0.5" />
      </div>
    </div>
  );
}

export function SliderField({ label, value, min, max, step, unit, onChange, id }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void; id: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <span className="text-gray-600">
          {Math.round(value)}
          {unit}
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-brand-500" />
    </div>
  );
}

export function SmallButton({ children, className = '', ...props }: { children: ReactNode; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`border border-gray-200 px-3 py-2 text-sm transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 ${className}`} {...props}>
      {children}
    </button>
  );
}
