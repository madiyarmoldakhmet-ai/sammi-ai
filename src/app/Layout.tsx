import { useEffect, useId, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { getEffectiveUserRole, usePlatformStore } from '@/features/platform/platformStore';
import { SAMMI_OWNER_EMAIL } from '@/features/platform/types';

const MENU_ITEMS = [
  { to: '/', label: 'Главная страница', end: true },
  { to: '/create', label: 'CREATE — Создать одежду', end: false },
  { to: '/buy', label: 'BUY — Готовая одежда', end: false },
  { to: '/account', label: 'Личный кабинет', end: false },
  { to: '/support', label: 'Поддержка', end: false },
];

export function Layout() {
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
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
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="group flex shrink-0 items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center bg-ink font-display text-sm font-bold tracking-widest text-paper transition-colors group-hover:bg-brand-500">
              S
            </span>
            <span className="font-display text-xl font-bold tracking-[0.16em] text-ink sm:text-2xl">
              SAMMI
            </span>
          </Link>

          {/* Right corner: clean three-line menu button (☰) on all screen sizes */}
          <div className="flex items-center gap-3">
            {registeredUser ? (
              <Link
                to="/account"
                className="hidden items-center gap-2 text-xs font-medium text-gray-700 hover:text-brand-500 sm:inline-flex"
              >
                {buyerProfile.avatarUrl ? (
                  <img
                    src={buyerProfile.avatarUrl}
                    alt={registeredUser.nickname}
                    className="h-7 w-7 rounded-full border border-gray-300 object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-paper">
                    {(registeredUser.nickname || 'S').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>{registeredUser.nickname}</span>
              </Link>
            ) : null}

            <button
              type="button"
              aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center border border-gray-200 bg-paper text-ink transition-colors hover:border-ink hover:text-brand-500"
            >
              {menuOpen ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <line x1="6" y1="6" x2="18" y2="18" />
                  <line x1="18" y1="6" x2="6" y2="18" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <line x1="4" y1="7" x2="20" y2="7" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="17" x2="20" y2="17" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Slide-down clean navigation menu */}
        {menuOpen ? (
          <nav
            id={menuId}
            aria-label="Главное меню SAMMI"
            className="border-t border-gray-200 bg-paper shadow-lg"
          >
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
              <ul className="divide-y divide-gray-100 text-base">
                {MENU_ITEMS.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex items-center justify-between py-3 font-medium transition-colors ${
                          isActive ? 'text-brand-500 font-semibold' : 'text-ink hover:text-brand-500'
                        }`
                      }
                    >
                      <span>{item.label}</span>
                      <span className="text-xs text-gray-400">→</span>
                    </NavLink>
                  </li>
                ))}
                {isOwner ? (
                  <li>
                    <NavLink
                      to="/admin"
                      className={({ isActive }) =>
                        `flex items-center justify-between py-3 font-semibold ${
                          isActive ? 'text-brand-600' : 'text-emerald-700 hover:text-brand-500'
                        }`
                      }
                    >
                      <span>Управление SAMMI (Админ)</span>
                      <span className="text-xs">→</span>
                    </NavLink>
                  </li>
                ) : null}
              </ul>
            </div>
          </nav>
        ) : null}
      </header>

      <div className="flex-1">
        <Outlet />
      </div>

      <footer className="mt-20 border-t border-gray-200 bg-paper">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
          <div className="space-y-3">
            <Link to="/" className="font-display text-2xl font-bold tracking-[0.16em]">
              SAMMI
            </Link>
            <p className="text-sm leading-relaxed text-gray-600">
              CREATE + BUY. Ты придумываешь — SAMMI помогает воплотить.
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Навигация</h2>
            <ul className="space-y-2 text-gray-600">
              <li><Link to="/" className="hover:text-brand-500">Главная страница</Link></li>
              <li><Link to="/create" className="hover:text-brand-500">CREATE — Создать одежду</Link></li>
              <li><Link to="/buy" className="hover:text-brand-500">BUY — Готовая одежда</Link></li>
              <li><Link to="/account" className="hover:text-brand-500">Личный кабинет</Link></li>
              <li><Link to="/support" className="hover:text-brand-500">Поддержка</Link></li>
            </ul>
          </div>

          <div className="space-y-3 text-sm">
            <h2 className="font-semibold uppercase tracking-[0.12em] text-ink">Поддержка и сотрудничество</h2>
            <ul className="space-y-2 text-gray-600">
              <li>Алматы, Казахстан · Доставка и самовывоз</li>
              <li>
                <span className="block text-xs text-gray-500">По вопросам сотрудничества и поддержки:</span>
                <a
                  href={`mailto:${SAMMI_OWNER_EMAIL}`}
                  className="font-semibold text-brand-500 underline underline-offset-4 hover:text-brand-600"
                >
                  {SAMMI_OWNER_EMAIL}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-100 px-4 py-5 text-center text-xs text-gray-600">
          © {new Date().getFullYear()} SAMMI. Все права защищены.
        </div>
      </footer>
    </div>
  );
}
