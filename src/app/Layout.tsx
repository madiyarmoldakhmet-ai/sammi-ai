import { useEffect, useId, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useCartCount } from '@/features/marketplace/hooks';
import { usePlatformStore } from '@/features/platform/platformStore';
import { isSupabaseConfigured } from '@/shared/lib/supabase';

const NAV_ITEMS = [
  { to: '/create', label: 'CREATE' },
  { to: '/buy', label: 'BUY' },
  { to: '/studio', label: '2D Студия' },
  { to: '/library', label: 'Ткани и детали' },
  { to: '/atelier', label: 'Ателье' },
  { to: '/admin', label: 'Админ' },
];

export function Layout() {
  const { status } = useAuth();
  const serverCartCount = useCartCount();
  const guestCartCount = usePlatformStore((s) => s.cart.reduce((sum, line) => sum + line.quantity, 0));
  const favoritesCount = usePlatformStore((s) => s.favorites.length);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const location = useLocation();

  const totalCartCount = isSupabaseConfigured && status === 'authenticated'
    ? (serverCartCount.data ?? 0) + guestCartCount
    : guestCartCount;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <div className="flex min-h-dvh flex-col bg-milk text-ink">
      {!isSupabaseConfigured ? (
        <div className="border-b border-gray-200 bg-paper px-4 py-1.5 text-center text-xs text-gray-600">
          <span>
            Автономный режим SAMMI · данные сохраняются в браузере ·{' '}
          </span>
          <Link to="/system-status" className="font-medium text-brand-500 underline underline-offset-4">
            Статус и подключение БД
          </Link>
        </div>
      ) : null}

      <header className="sticky top-0 z-40 border-b border-gray-200/80 bg-milk/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/" className="group flex items-center gap-2.5 shrink-0">
            <span className="flex h-7 w-7 items-center justify-center bg-ink text-xs font-semibold tracking-widest text-paper transition-colors group-hover:bg-brand-500">
              S
            </span>
            <span className="font-display text-2xl font-bold tracking-[0.14em] text-ink">
              SAMMI
            </span>
            <span className="hidden text-[11px] font-medium uppercase tracking-[0.2em] text-gray-600 sm:inline">
              Create + Buy
            </span>
          </Link>

          <nav aria-label="Основная навигация" className="hidden items-center gap-6 lg:flex">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `sammi-nav-link text-sm font-medium tracking-wide transition-colors hover:text-brand-500 ${
                    item.to === '/create'
                      ? 'text-brand-500 font-semibold'
                      : isActive
                        ? 'text-brand-500'
                        : 'text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              to="/account?tab=favorites"
              aria-label={`Избранное (${favoritesCount})`}
              className="hidden items-center gap-1.5 text-sm text-gray-800 transition-colors hover:text-brand-500 sm:inline-flex"
            >
              <span>Избранное</span>
              {favoritesCount > 0 ? (
                <span className="rounded-full bg-brand-100 px-1.5 py-0.5 text-[11px] font-semibold text-brand-600">
                  {favoritesCount}
                </span>
              ) : null}
            </Link>

            <Link
              to="/cart"
              className="inline-flex items-center gap-2 border border-gray-200 bg-paper px-3.5 py-2 text-sm font-medium transition-colors hover:border-ink"
            >
              <span>Корзина</span>
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
                  totalCartCount > 0 ? 'bg-brand-500 text-paper' : 'bg-gray-100 text-gray-600'
                }`}
              >
                {totalCartCount}
              </span>
            </Link>

            {status === 'authenticated' || !isSupabaseConfigured ? (
              <Link
                to="/account"
                className="hidden bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-brand-500 sm:inline-flex"
              >
                Кабинет
              </Link>
            ) : (
              <Link
                to="/login"
                className="hidden bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-brand-500 sm:inline-flex"
              >
                Войти
              </Link>
            )}

            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 border border-gray-200 bg-paper px-3 py-2 text-sm font-medium lg:hidden"
            >
              <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
              <span>Меню</span>
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            id={menuId}
            aria-label="Мобильная навигация"
            className="border-t border-gray-200 bg-paper px-4 py-5 lg:hidden"
          >
            <ul className="space-y-3 text-base">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `sammi-nav-link block py-1.5 font-medium ${isActive ? 'text-brand-500' : 'text-ink'}`
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
              <li className="border-t border-gray-100 pt-3">
                <Link to="/account" className="block py-1.5 font-medium text-ink">
                  Личный кабинет
                </Link>
              </li>
              {isSupabaseConfigured && status !== 'authenticated' ? (
                <li>
                  <Link to="/login" className="block py-1.5 font-medium text-brand-500">
                    Войти / Регистрация
                  </Link>
                </li>
              ) : null}
            </ul>
          </nav>
        ) : null}
      </header>

      <div className="flex-1">
        <Outlet />
      </div>

      <footer className="mt-20 border-t border-gray-200 bg-paper">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div className="space-y-4">
            <Link to="/" className="font-display text-2xl font-bold tracking-[0.14em]">
              SAMMI
            </Link>
            <p className="text-sm leading-relaxed text-gray-600">
              Fashion-Tech экосистема Create + Buy. Ты придумываешь — SAMMI помогает воплотить.
            </p>
            <p className="text-xs uppercase tracking-[0.16em] text-brand-500">
              AI Design · Fabrics · Verified Ateliers
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Платформа</h2>
            <ul className="space-y-2 text-gray-600">
              <li><Link to="/create" className="hover:text-brand-500">CREATE — AI-конструктор</Link></li>
              <li><Link to="/buy" className="hover:text-brand-500">BUY — Готовая одежда</Link></li>
              <li><Link to="/studio" className="hover:text-brand-500">2D-студия лекал</Link></li>
              <li><Link to="/library" className="hover:text-brand-500">Библиотека тканей и деталей</Link></li>
            </ul>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Участникам</h2>
            <ul className="space-y-2 text-gray-600">
              <li><Link to="/account" className="hover:text-brand-500">Личный кабинет и мерки</Link></li>
              <li><Link to="/atelier" className="hover:text-brand-500">Кабинет ателье и производителей</Link></li>
              <li><Link to="/admin" className="hover:text-brand-500">Административная панель</Link></li>
              <li><Link to="/system-status" className="hover:text-brand-500">Технический статус</Link></li>
            </ul>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Контакты</h2>
            <ul className="space-y-2 text-gray-600">
              <li>Алматы, Казахстан · Доставка по всему РК</li>
              <li><a href="mailto:hello@sammi.kz" className="hover:text-brand-500">hello@sammi.kz</a></li>
              <li>+7 (727) 310-44-00</li>
              <li className="pt-1 text-xs text-gray-400">Оплата: Kaspi QR / Kaspi Pay / Банковские карты</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-100 px-4 py-5 text-center text-xs text-gray-600">
          © {new Date().getFullYear()} SAMMI Fashion-Tech. Все права защищены.
        </div>
      </footer>
    </div>
  );
}
