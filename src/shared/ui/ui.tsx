import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

type FieldProps = { label: string; id: string; error?: string | undefined; hint?: string } & InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, id, error, hint, ...input }: FieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {hint ? <p className="text-xs text-gray-600">{hint}</p> : null}
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="w-full border border-gray-200 bg-paper px-4 py-3 text-base outline-none transition-colors focus:border-ink aria-[invalid=true]:border-danger"
        {...input}
      />
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`w-full bg-ink px-6 py-3.5 text-base font-medium text-paper transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

export function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const tone =
    kind === 'error' ? 'border-danger text-danger' : kind === 'success' ? 'border-brand-500 text-ink' : 'border-gray-200 text-gray-800';
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`border-l-2 px-4 py-3 text-sm ${tone}`}>
      {children}
    </div>
  );
}

export function PageShell({ title, intro, children, wide = false }: { title: string; intro?: string; children: ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto w-full px-6 py-14 sm:py-20 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{title}</h1>
      {intro ? <p className="mt-4 text-gray-600">{intro}</p> : null}
      <div className="mt-10 space-y-6">{children}</div>
    </main>
  );
}

const control =
  'w-full border border-gray-200 bg-paper px-4 py-3 text-base outline-none focus:border-ink aria-[invalid=true]:border-danger';

type TextareaProps = { label: string; id: string; error?: string | undefined; hint?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextareaField({ label, id, error, hint, ...props }: TextareaProps) {
  const errorId = `${id}-error`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {hint ? <p className="text-sm text-gray-600">{hint}</p> : null}
      <textarea id={id} rows={4} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} className={control} {...props} />
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SelectProps = { label: string; id: string; error?: string | undefined; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>;

export function SelectField({ label, id, error, children, ...props }: SelectProps) {
  const errorId = `${id}-error`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} className={control} {...props}>
        {children}
      </select>
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function StatusBadge({ tone, children }: { tone: 'pending' | 'approved' | 'rejected'; children: ReactNode }) {
  const style =
    tone === 'approved'
      ? 'border-brand-500 bg-brand-100 text-ink'
      : tone === 'rejected'
        ? 'border-gray-400 text-gray-800'
        : 'border-gray-200 bg-gray-50 text-gray-800';
  return <span className={`inline-block border px-2.5 py-1 text-xs font-medium ${style}`}>{children}</span>;
}
