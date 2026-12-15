import { Link, Navigate, useLocation } from 'react-router-dom';

const KNOWN_ROUTES = ['/create', '/buy', '/atelier', '/account', '/cart', '/admin', '/library'] as const;

export function NotFound() {
  const { pathname, search } = useLocation();

  // Telegram/chat auto-linkers often attach trailing punctuation like ")", ".", ",", "]", or whitespace
  const cleaned = decodeURIComponent(pathname)
    .trim()
    .toLowerCase()
    .replace(/[)\]}.,!?;:'"«»\s]+$/g, '')
    .replace(/\/+$/g, '');

  if (cleaned === '' || cleaned === '/index.html') {
    return <Navigate to={`/${search}`} replace />;
  }

  for (const route of KNOWN_ROUTES) {
    if (cleaned === route || cleaned.startsWith(`${route}/`)) {
      return <Navigate to={`${route}${search}`} replace />;
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-500">SAMMI</p>
      <h1 className="mt-2 font-display text-4xl font-bold text-ink">Страница не найдена</h1>
      <p className="mt-4 text-sm text-gray-600">
        Похоже, в ссылке оказался лишний символ или устаревший адрес. Перейдите в нужный раздел:
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/create" className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600">
          CREATE — 3D-конструктор
        </Link>
        <Link to="/buy" className="border border-ink bg-paper px-6 py-3 text-sm font-semibold text-ink hover:bg-ink hover:text-paper">
          BUY — Магазин
        </Link>
        <Link to="/" className="border border-gray-300 px-6 py-3 text-sm font-medium text-ink hover:border-ink">
          На главную
        </Link>
      </div>
    </main>
  );
}
