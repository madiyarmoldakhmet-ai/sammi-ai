import { useEffect, useId, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { getEffectiveUserRole, usePlatformStore } from '@/features/platform/platformStore';
import { SAMMI_OWNER_EMAIL } from '@/features/platform/types';

const NAV_ITEMS = [
  { to: '/create', label: 'CREATE' },
  { to: '/buy', label: 'BUY' },
  { to: '/atelier', label: 'Ателье' },
];

export function Layout() {
  const cartCount = usePlatformStore((s) => s.cart.reduce((sum, line) => sum + line.quantity, 0));
  const favoritesCount = usePlatformStore((s) => s.favorites.length);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const users = usePlatformStore((s) => s.users);
  const currentRole = getEffectiveUserRole(registeredUser, users);
  const isOwner = currentRole === 'admin';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const location = useLocation();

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
      <header className="sticky top-0 z-40 border-b border-gray-200/80 bg-milk/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-2.5 py-2.5 sm:gap-4 sm:px-6 sm:py-4 lg:px-8">
          <Link to="/" className="group flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="flex h-7 w-7 items-center justify-center bg-ink text-xs font-semibold tracking-widest text-paper transition-colors group-hover:bg-brand-500">
              S
            </span>
            <span className="font-display text-lg font-bold tracking-[0.1em] text-ink sm:text-2xl sm:tracking-[0.14em]">
              SAMMI
            </span>
            <span className="hidden text-[11px] font-medium uppercase tracking-[0.2em] text-gray-600 sm:inline">
              Create + Buy
            </span>
          </Link>

          <nav aria-label="Основная навигация" className="hidden items-center gap-8 md:flex">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `sammi-nav-link text-sm font-medium tracking-wide transition-colors hover:text-brand-500 ${
                    item.to === '/create'
                      ? 'font-semibold text-brand-500'
                      : isActive
                        ? 'text-brand-500'
                        : 'text-ink'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            {isOwner ? (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `sammi-nav-link text-sm font-semibold tracking-wide transition-colors hover:text-brand-500 ${
                    isActive ? 'text-brand-500' : 'text-emerald-700'
                  }`
                }
              >
                Управление
              </NavLink>
            ) : null}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-4">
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
              className="inline-flex items-center gap-1 border border-gray-200 bg-paper px-2 py-1.5 text-xs font-medium transition-colors hover:border-ink sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm"
            >
              <span>Корзина</span>
              <span
                className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold sm:text-xs ${
                  cartCount > 0 ? 'bg-brand-500 text-paper' : 'bg-gray-100 text-gray-600'
                }`}
              >
                {cartCount}
              </span>
            </Link>

            <Link
              to={registeredUser ? '/account' : '/create'}
              className="hidden bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-brand-500 sm:inline-flex"
            >
              {registeredUser ? registeredUser.nickname : 'Войти'}
            </Link>

            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 border border-gray-200 bg-paper px-2 py-1.5 text-xs font-medium md:hidden"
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
            className="border-t border-gray-200 bg-paper px-4 py-5 md:hidden"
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
              {isOwner ? (
                <li>
                  <NavLink to="/admin" className="block py-1.5 font-semibold text-emerald-700">
                    Управление (Админ)
                  </NavLink>
                </li>
              ) : null}
              <li className="border-t border-gray-100 pt-3">
                <Link to="/account" className="block py-1.5 font-medium text-ink">
                  {registeredUser ? `Кабинет (${registeredUser.nickname})` : 'Личный кабинет'}
                </Link>
              </li>
            </ul>
          </nav>
        ) : null}
      </header>

      <div className="flex-1">
        <Outlet />
      </div>

      <footer className="mt-20 border-t border-gray-200 bg-paper">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3 lg:px-8">
          <div className="space-y-4">
            <Link to="/" className="font-display text-2xl font-bold tracking-[0.14em]">
              SAMMI
            </Link>
            <p className="text-sm leading-relaxed text-gray-600">
              Fashion-Tech экосистема: CREATE · BUY · ATELIER. Ты придумываешь — SAMMI помогает воплотить.
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Направления</h2>
            <ul className="space-y-2 text-gray-600">
              <li><Link to="/create" className="hover:text-brand-500">CREATE — AI-конструктор одежды</Link></li>
              <li><Link to="/buy" className="hover:text-brand-500">BUY — Магазин готовой одежды</Link></li>
              <li><Link to="/atelier" className="hover:text-brand-500">ATELIER — Ателье и производители</Link></li>
              <li><Link to="/account" className="hover:text-brand-500">Личный кабинет и заказы</Link></li>
            </ul>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Сотрудничество и контакты</h2>
            <ul className="space-y-2 text-gray-600">
              <li>Алматы, Казахстан · Доставка по всему РК</li>
              <li>
                <span className="block text-xs text-gray-500">По вопросам сотрудничества с SAMMI AI (ателье, бренды, продавцы):</span>
                <a
                  href={`mailto:${SAMMI_OWNER_EMAIL}`}
                  className="font-semibold text-brand-600 underline underline-offset-4 hover:text-brand-500"
                >
                  {SAMMI_OWNER_EMAIL}
                </a>
              </li>
              <li className="pt-1 text-xs text-gray-400">Оплата через Kaspi QR / перевод</li>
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
