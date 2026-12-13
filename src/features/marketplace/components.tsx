import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { productImageUrl } from './marketplaceApi';

/** Page frame for the marketplace (wider than the account pages, because of the product grids). */
export function MarketShell({ title, intro, actions, children }: { title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{title}</h1>
          {intro ? <p className="mt-3 max-w-2xl text-gray-600">{intro}</p> : null}
        </div>
        {actions}
      </div>
      <div className="mt-10 space-y-6">{children}</div>
    </main>
  );
}

/** A product photo. With no photo it shows a plain labelled box (an honest empty state, not a stand-in picture). */
export function ProductImage({ path, alt, className = '' }: { path: string | null; alt: string; className?: string }) {
  const url = productImageUrl(path);
  if (url === null) {
    return (
      <div role="img" aria-label={`${alt} (no photo)`} className={`flex items-center justify-center bg-gray-100 text-xs text-gray-600 ${className}`}>
        No photo
      </div>
    );
  }
  return <img src={url} alt={alt} loading="lazy" className={`object-cover ${className}`} />;
}

export function Loading({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <p role="status" className="text-gray-600">
      {children}
    </p>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-gray-200 px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children ? <div className="mt-2 text-sm text-gray-600">{children}</div> : null}
    </div>
  );
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-4 pt-4 text-sm">
      <button type="button" className="border border-gray-200 px-4 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button type="button" className="border border-gray-200 px-4 py-2 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}

export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="underline underline-offset-4">
      {children}
    </Link>
  );
}

export const ghostButton =
  'border border-gray-200 px-4 py-2 text-sm transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';
