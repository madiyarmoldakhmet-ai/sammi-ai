import { Link, Navigate, useLocation } from 'react-router-dom';

const KNOWN_ROUTES = [
  '/create',
  '/buy',
  '/atelier',
  '/account',
  '/cart',
  '/support',
  '/brand-studio',
  '/admin',
  '/library',
  '/studio',
  '/designs',
] as const;

const ROUTE_ALIASES: Record<string, string> = {
  '/home': '/',
  '/main': '/',
  '/index': '/',
  '/index.html': '/',
  '/shop': '/buy',
  '/shops': '/buy',
  '/catalog': '/buy',
  '/store': '/buy',
  '/products': '/buy',
  '/marketplace': '/buy',
  '/ateliers': '/atelier',
  '/tailor': '/atelier',
  '/partner': '/atelier',
  '/partners': '/atelier',
  '/profile': '/account',
  '/cabinet': '/account',
  '/orders': '/account',
  '/help': '/support',
  '/contact': '/support',
  '/contacts': '/support',
  '/checkout': '/cart',
  '/basket': '/cart',
  '/creator': '/create',
  '/designer': '/create',
  '/editor': '/create',
};

export function NotFound() {
  const { pathname, search } = useLocation();

  // Telegram/WhatsApp/ChatGPT auto-linkers often attach trailing punctuation, quotes, or whitespace
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  const cleaned = decoded
    .trim()
    .toLowerCase()
    .replace(/[)\]}.,!?;:'"«»\s]+$/g, '')
    .replace(/\/+$/g, '');

  if (cleaned === '' || cleaned === '/') {
    return <Navigate to={`/${search}`} replace />;
  }

  if (ROUTE_ALIASES[cleaned]) {
    return <Navigate to={`${ROUTE_ALIASES[cleaned]}${search}`} replace />;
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
          CREATE — AI-студия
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
