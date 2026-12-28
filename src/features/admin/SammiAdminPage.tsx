import { useState, type FormEvent } from 'react';
import { OwnerFinancePanel } from '@/features/admin/OwnerFinancePanel';
import { OwnerStaffAndAuditPanel } from '@/features/admin/OwnerStaffAndAuditPanel';
import { orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { formatMeasurementsList } from '@/features/platform/measurementsHelper';
import { COLOR_FAMILIES } from '@/features/platform/platformData';
import {
  getEffectiveUserRole,
  isOwnerContact,
  usePlatformStore,
} from '@/features/platform/platformStore';
import {
  ORDER_LIFECYCLE_STEPS,
  SAMMI_OWNER_EMAIL,
  formatKzt,
  type ColorFamilyId,
  type FabricMaterialType,
  type OrderLifecycleStatus,
  type PaymentStatus,
  type PlatformUserSummary,
} from '@/features/platform/types';
import { Notice, StatusBadge } from '@/shared/ui/ui';

type AdminTab = 'stats' | 'finance' | 'brands' | 'ateliers' | 'catalog' | 'fabrics' | 'orders' | 'payments' | 'users' | 'staff';

function buildPartnerInviteText(contact: string, role: 'seller' | 'atelier'): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sammi-fashion-tech.web.app';
  if (role === 'atelier') {
    return [
      'Вам открыт доступ партнёра (Ателье + Продавец) на платформе SAMMI!',
      `1. Откройте кабинет ателье: ${origin}/atelier`,
      `2. Войдите по контакту: ${contact} (при первом входе придумайте пароль от 6 символов).`,
      '3. Добавьте фото работ и Kaspi QR во вкладке «О компании и портфолио», а готовые изделия можно публиковать в разделе BUY.',
    ].join('\n');
  }
  return [
    'Вам открыт доступ Продавца на платформе SAMMI BUY!',
    `1. Откройте магазин: ${origin}/buy`,
    `2. Нажмите «Вход для партнёров» и войдите по контакту: ${contact} (при первом входе придумайте пароль от 6 символов).`,
    '3. Нажмите «+ Разместить товар в BUY» и загрузите реальные фото, размеры и реквизиты Kaspi.',
  ].join('\n');
}

export function SammiAdminPage() {
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const fabrics = usePlatformStore((s) => s.fabrics);
  const ateliers = usePlatformStore((s) => s.ateliers);
  const brands = usePlatformStore((s) => s.brands);
  const analytics = usePlatformStore((s) => s.analytics);
  const staff = usePlatformStore((s) => s.staff);
  const orders = usePlatformStore((s) => s.orders);
  const payments = usePlatformStore((s) => s.payments);
  const users = usePlatformStore((s) => s.users);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const cloudConnected = usePlatformStore((s) => s.cloudConnected);
  const syncFromCloud = usePlatformStore((s) => s.syncFromCloud);
  const authLoginRemote = usePlatformStore((s) => s.authLoginRemote);
  const signOutCreateUser = usePlatformStore((s) => s.signOutCreateUser);
  const adminSetBrandStatusRemote = usePlatformStore((s) => s.adminSetBrandStatusRemote);

  const adminVerifyAtelier = usePlatformStore((s) => s.adminVerifyAtelier);
  const adminDeleteProduct = usePlatformStore((s) => s.adminDeleteProduct);
  const adminAddFabric = usePlatformStore((s) => s.adminAddFabric);
  const adminDeleteFabric = usePlatformStore((s) => s.adminDeleteFabric);
  const adminToggleUserStatus = usePlatformStore((s) => s.adminToggleUserStatus);
  const adminSetUserRole = usePlatformStore((s) => s.adminSetUserRole);
  const adminGrantPartnerAccess = usePlatformStore((s) => s.adminGrantPartnerAccess);
  const adminUpdatePaymentStatus = usePlatformStore((s) => s.adminUpdatePaymentStatus);
  const updateOrderFulfillmentStatus = usePlatformStore((s) => s.updateOrderFulfillmentStatus);

  const [tab, setTab] = useState<AdminTab>('users');
  const [notice, setNotice] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  // Owner sign-in gate state (real PostgreSQL password auth)
  const [ownerEmailInput, setOwnerEmailInput] = useState<string>(SAMMI_OWNER_EMAIL);
  const [ownerPasswordInput, setOwnerPasswordInput] = useState('');
  const [ownerLoginBusy, setOwnerLoginBusy] = useState(false);
  const [ownerLoginError, setOwnerLoginError] = useState<string | null>(null);

  // YouTube-Studio-style partner permission grant state
  const [partnerContact, setPartnerContact] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [partnerRole, setPartnerRole] = useState<'seller' | 'atelier'>('atelier');
  const [partnerCity, setPartnerCity] = useState('Алматы');
  const [partnerKaspi, setPartnerKaspi] = useState('');
  const [partnerDesc, setPartnerDesc] = useState('');
  const [lastGrantedInvite, setLastGrantedInvite] = useState<{
    name: string;
    contact: string;
    role: 'seller' | 'atelier';
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentRole = getEffectiveUserRole(registeredUser, users);
  const isOwner = currentRole === 'admin';

  const [fName, setFName] = useState('');
  const [fColorFamily, setFColorFamily] = useState<ColorFamilyId>('purple');
  const [fShade, setFShade] = useState('');
  const [fHex, setFHex] = useState('#7C3AED');
  const [fMaterial, setFMaterial] = useState<FabricMaterialType>('Хлопок');
  const [fComposition, setFComposition] = useState('100% хлопок');
  const [fWeight, setFWeight] = useState('320');
  const [fDelta, setFDelta] = useState('5000');

  const paidRevenue = payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amountKzt, 0);
  const totalGmv = orders.reduce((s, o) => s + o.totalKzt, 0);
  const pendingAteliers = ateliers.filter((a) => a.verificationStatus === 'pending').length;

  function handleCopyInvite(contact: string, role: 'seller' | 'atelier', key: string) {
    const text = buildPartnerInviteText(contact, role);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedId(key);
    setNotice(`Приглашение для ${contact} скопировано — отправьте его партнёру в WhatsApp или Telegram.`);
    window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2500);
  }

  function handleAddFabric(e: FormEvent) {
    e.preventDefault();
    if (!fName.trim() || !fShade.trim()) return;
    const famLabel = COLOR_FAMILIES.find((c) => c.id === fColorFamily)?.label ?? 'Цвет';
    adminAddFabric({
      name: fName.trim(),
      colorFamily: fColorFamily,
      colorFamilyLabel: famLabel,
      shadeName: fShade.trim(),
      hex: fHex,
      secondaryHex: fHex,
      materialType: fMaterial,
      composition: fComposition.trim() || '100% хлопок',
      weightGsm: Number(fWeight) || 280,
      texturePattern: 'plain',
      priceDeltaKzt: Number(fDelta) || 4000,
      notes: 'Добавлено через админ-панель SAMMI.',
      active: true,
    });
    setFName('');
    setFShade('');
    setNotice('Новая ткань добавлена в библиотеку CREATE и синхронизирована с облаком.');
  }

  async function handleOwnerSignIn(e: FormEvent) {
    e.preventDefault();
    setOwnerLoginError(null);
    if (!isOwnerContact(ownerEmailInput)) {
      setOwnerLoginError(`Доступ разрешён только главному аккаунту владельца (${SAMMI_OWNER_EMAIL}).`);
      return;
    }
    if (ownerPasswordInput.trim().length < 6) {
      setOwnerLoginError('Введите пароль (минимум 6 символов). При первом входе этот пароль закрепится за аккаунтом.');
      return;
    }
    setOwnerLoginBusy(true);
    try {
      await authLoginRemote({
        contact: SAMMI_OWNER_EMAIL,
        password: ownerPasswordInput,
      });
      setOwnerPasswordInput('');
    } catch (err) {
      setOwnerLoginError(err instanceof Error ? err.message : 'Не удалось войти. Проверьте пароль.');
    } finally {
      setOwnerLoginBusy(false);
    }
  }

  function handleGrantPartner(e: FormEvent) {
    e.preventDefault();
    if (!partnerContact.trim()) return;
    const contactClean = partnerContact.trim();
    const granted = adminGrantPartnerAccess({
      emailOrPhone: contactClean,
      name: partnerName.trim() || contactClean,
      role: partnerRole,
      city: partnerCity.trim() || 'Алматы',
      kaspiPhone: partnerKaspi.trim() || undefined,
      description: partnerDesc.trim() || undefined,
    });
    setLastGrantedInvite({ name: granted.name, contact: contactClean, role: partnerRole });
    setNotice(
      partnerRole === 'atelier'
        ? `Партнёру «${granted.name}» выданы права Ателье + Продавец (CREATE + BUY) в облачной базе. Скопируйте приглашение ниже и отправьте партнёру.`
        : `Партнёру «${granted.name}» выданы права Продавца BUY в облачной базе. Скопируйте приглашение ниже и отправьте партнёру.`,
    );
    setPartnerContact('');
    setPartnerName('');
    setPartnerKaspi('');
    setPartnerDesc('');
  }

  async function handleManualSync() {
    setSyncBusy(true);
    await syncFromCloud();
    setSyncBusy(false);
    setNotice('Данные обновлены из облачной базы PostgreSQL.');
  }

  if (!isOwner) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div className="border border-gray-200 bg-paper p-7">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            SAMMI Studio · Главный администратор
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-ink">Вход владельца</h1>
          <p className="mt-2 text-xs leading-relaxed text-gray-600">
            Управление партнёрами, выдача прав ателье и продавцам (как в YouTube Studio) доступны только главному
            аккаунту <strong>{SAMMI_OWNER_EMAIL}</strong>.
          </p>
          <p className="mt-2 rounded bg-brand-50 px-3 py-2 text-[11px] leading-relaxed text-brand-700">
            При самом первом входе придумайте пароль владельца (минимум 6 символов) — он безопасно сохранится в облачной
            базе PostgreSQL и будет защищать админку на всех устройствах.
          </p>
          <form onSubmit={handleOwnerSignIn} className="mt-5 space-y-3">
            {ownerLoginError ? <Notice kind="error">{ownerLoginError}</Notice> : null}
            <div>
              <label htmlFor="owner-email" className="block text-xs font-semibold text-ink">
                Почта главного администратора
              </label>
              <input
                id="owner-email"
                type="email"
                required
                autoComplete="email"
                value={ownerEmailInput}
                onChange={(e) => setOwnerEmailInput(e.target.value)}
                placeholder={SAMMI_OWNER_EMAIL}
                className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm outline-none focus:border-ink"
              />
            </div>
            <div>
              <label htmlFor="owner-pass" className="block text-xs font-semibold text-ink">
                Пароль владельца
              </label>
              <input
                id="owner-pass"
                type="password"
                required
                minLength={6}
                autoComplete="current-password"
                value={ownerPasswordInput}
                onChange={(e) => setOwnerPasswordInput(e.target.value)}
                placeholder="Минимум 6 символов"
                className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm outline-none focus:border-ink"
              />
            </div>
            <button
              type="submit"
              disabled={ownerLoginBusy}
              className="w-full bg-ink py-3 text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:bg-brand-500 disabled:opacity-50"
            >
              {ownerLoginBusy ? 'Проверка доступа…' : 'Войти как главный администратор'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              Главный администратор · {SAMMI_OWNER_EMAIL}
            </p>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                cloudConnected
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cloudConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {cloudConnected ? 'Облачная база PostgreSQL подключена' : 'Подключение к облаку…'}
            </span>
          </div>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Управление SAMMI</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncBusy}
            onClick={() => void handleManualSync()}
            className="border border-brand-500 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-50"
          >
            {syncBusy ? 'Обновление…' : '↻ Обновить из облака'}
          </button>
          <button
            type="button"
            onClick={() => signOutCreateUser()}
            className="border border-gray-300 bg-paper px-4 py-2 text-xs font-medium text-gray-600 hover:border-ink hover:text-ink"
          >
            Выйти
          </button>
        </div>
      </div>

      <nav aria-label="Разделы администрирования" className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {[
          { id: 'users', label: `Партнёры и роли (${users.length})` },
          { id: 'brands', label: `Магазины (${brands.length})` },
          { id: 'ateliers', label: `Ателье (${ateliers.length}${pendingAteliers ? ` · ${pendingAteliers} новых` : ''})` },
          { id: 'catalog', label: `Товары BUY (${products.length})` },
          { id: 'orders', label: `Заказы (${orders.length})` },
          { id: 'payments', label: `Платежи (${payments.length})` },
          { id: 'finance', label: 'Финансы и комиссии (10%)' },
          { id: 'stats', label: 'Общая статистика' },
          { id: 'staff', label: `Сотрудники и журнал (${staff.length})` },
          { id: 'fabrics', label: `Ткани (${fabrics.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id as AdminTab); setNotice(null); }}
            className={`border px-3.5 py-2 text-xs font-semibold ${
              tab === t.id ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper hover:border-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {notice ? <div className="mt-5"><Notice kind="success">{notice}</Notice></div> : null}

      {/* GENERAL STATS (Separated from Financial Analytics) */}
      {tab === 'stats' ? (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Посетители / Онлайн', value: `${analytics?.totalVisitors ?? 0} / ${analytics?.onlineUsers ?? 0}`, sub: 'Реальные сессии (онлайн за 5 мин)' },
            { label: 'Зарегистрировано пользователей', value: String(analytics?.registeredUsers ?? users.length), sub: `Активных брендов: ${brands.filter((b) => b.status === 'active').length}` },
            { label: 'Сохранённые товары / Дизайны', value: `${analytics?.savedProductsCount ?? 0} / ${analytics?.savedDesignsCount ?? 0}`, sub: 'Отдельный учёт BUY и CREATE' },
            { label: 'Заказы (всего / оплачено / завершено)', value: `${analytics?.totalOrders ?? orders.length} / ${analytics?.paidOrders ?? 0} / ${analytics?.completedOrders ?? 0}`, sub: `Оборот: ${formatKzt(totalGmv)} · Оплачено: ${formatKzt(paidRevenue)}` },
          ].map((kpi) => (
            <div key={kpi.label} className="border border-gray-200 bg-paper p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">{kpi.label}</p>
              <p className="mt-2 font-display text-3xl font-bold text-ink">{kpi.value}</p>
              <p className="mt-1 text-xs text-brand-600">{kpi.sub}</p>
            </div>
          ))}
        </section>
      ) : null}

      {/* SEPARATE FINANCIAL ANALYTICS & 10% SAMMI COMMISSIONS */}
      {tab === 'finance' ? <OwnerFinancePanel /> : null}

      {/* STAFF / CO-AUTHORS & AUDIT LOG */}
      {tab === 'staff' ? <OwnerStaffAndAuditPanel /> : null}

      {/* BRANDS / STORES MANAGEMENT */}
      {tab === 'brands' ? (
        <section className="mt-6 space-y-4">
          {brands.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Подключённых магазинов и брендов пока нет. Выдайте права «Продавец BUY» во вкладке «Партнёры и роли» —
              после этого партнёр заполнит страницу своего бренда в /brand-studio.
            </div>
          ) : (
            brands.map((b) => (
              <article key={b.id} className="flex flex-wrap items-start justify-between gap-4 border border-gray-200 bg-paper p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-500">[{b.partnerCode}]</span>
                    <h2 className="text-base font-bold">{b.name}</h2>
                    <span className="border border-gray-200 bg-milk px-2 py-0.5 text-[11px]">{b.status}</span>
                  </div>
                  <p className="text-xs text-gray-600">{b.city} · {b.ownerContact} · Тариф: {b.placementPlan}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {b.status !== 'active' ? (
                    <button type="button" onClick={() => void adminSetBrandStatusRemote({ brandId: b.id, status: 'active' })} className="bg-brand-500 px-3 py-1.5 font-semibold text-paper">Активировать</button>
                  ) : null}
                  {b.status !== 'paused' ? (
                    <button type="button" onClick={() => void adminSetBrandStatusRemote({ brandId: b.id, status: 'paused' })} className="border border-gray-300 px-3 py-1.5">Приостановить</button>
                  ) : null}
                  {b.status !== 'blocked' ? (
                    <button type="button" onClick={() => void adminSetBrandStatusRemote({ brandId: b.id, status: 'blocked' })} className="border border-danger px-3 py-1.5 text-danger">Заблокировать</button>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </section>
      ) : null}

      {/* ATELIERS */}
      {tab === 'ateliers' ? (
        <section className="mt-6 space-y-4">
          {ateliers.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Заявок от ателье пока нет.
            </div>
          ) : (
            ateliers.map((at) => (
              <article key={at.id} className="flex flex-wrap items-start justify-between gap-4 border border-gray-200 bg-paper p-5">
                <div className="max-w-2xl space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">{at.name}</h2>
                    <StatusBadge tone={at.verificationStatus}>
                      {at.verificationStatus === 'approved' ? 'Одобрено' : at.verificationStatus === 'pending' ? 'Ожидает проверки' : 'Отклонено'}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-gray-600">{at.city} · {at.contactEmail} · {at.contactPhone}</p>
                  <p className="text-sm text-gray-800">{at.description}</p>
                </div>
                <div className="flex gap-2">
                  {at.verificationStatus !== 'approved' ? (
                    <button
                      type="button"
                      onClick={() => { adminVerifyAtelier(at.id, 'approved'); setNotice(`Организация «${at.name}» одобрена.`); }}
                      className="bg-brand-500 px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-600"
                    >
                      Одобрить
                    </button>
                  ) : null}
                  {at.verificationStatus !== 'rejected' ? (
                    <button
                      type="button"
                      onClick={() => { adminVerifyAtelier(at.id, 'rejected', 'Требуется уточнение'); setNotice(`Организация «${at.name}» отклонена.`); }}
                      className="border border-danger px-4 py-2 text-xs font-medium text-danger"
                    >
                      Отклонить
                    </button>
                  ) : null}
                </div>
              </article>
            ))
          )}
        </section>
      ) : null}

      {/* CATALOG */}
      {tab === 'catalog' ? (
        <section className="mt-6">
          {products.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Опубликованных товаров пока нет. Продавцы могут добавлять реальные товары на странице BUY.
            </div>
          ) : (
            <div tabIndex={0} role="region" aria-label="Товары каталога" className="sammi-table-region border border-gray-200 bg-paper">
              <table className="text-left text-sm">
                <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Товар</th>
                    <th className="px-4 py-3">Продавец</th>
                    <th className="px-4 py-3">Категория</th>
                    <th className="px-4 py-3">Цена</th>
                    <th className="px-4 py-3">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <th scope="row" className="px-4 py-3 font-medium">{p.title}</th>
                      <td className="px-4 py-3 text-xs">{p.manufacturerName}</td>
                      <td className="px-4 py-3 text-xs text-gray-600">{categories.find((c) => c.slug === p.category)?.name ?? p.category}</td>
                      <td className="px-4 py-3 font-medium">{formatKzt(p.priceKzt)}</td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => adminDeleteProduct(p.id)} className="text-xs text-danger underline">Удалить</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* FABRICS */}
      {tab === 'fabrics' ? (
        <section className="mt-6 grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleAddFabric} className="h-fit space-y-3 border border-gray-200 bg-paper p-6 text-sm lg:col-span-4">
            <h2 className="font-display text-2xl font-bold">Добавить ткань</h2>
            <input required value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Название ткани" className="w-full border border-gray-200 bg-milk px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <select value={fColorFamily} onChange={(e) => setFColorFamily(e.target.value as ColorFamilyId)} className="border border-gray-200 bg-milk px-2 py-2 text-xs">
                {COLOR_FAMILIES.map((cf) => <option key={cf.id} value={cf.id}>{cf.label}</option>)}
              </select>
              <input type="color" value={fHex} onChange={(e) => setFHex(e.target.value)} className="h-9 w-full border border-gray-200 bg-milk p-1" />
            </div>
            <input required value={fShade} onChange={(e) => setFShade(e.target.value)} placeholder="Оттенок" className="w-full border border-gray-200 bg-milk px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <select value={fMaterial} onChange={(e) => setFMaterial(e.target.value as FabricMaterialType)} className="border border-gray-200 bg-milk px-2 py-2 text-xs">
                {(['Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер'] as FabricMaterialType[]).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input type="number" value={fWeight} onChange={(e) => setFWeight(e.target.value)} placeholder="г/м²" className="border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <input value={fComposition} onChange={(e) => setFComposition(e.target.value)} placeholder="Состав" className="w-full border border-gray-200 bg-milk px-3 py-2" />
            <input type="number" value={fDelta} onChange={(e) => setFDelta(e.target.value)} placeholder="Доплата материала при расчёте ателье (₸)" className="w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
            <button type="submit" className="w-full bg-brand-500 py-2.5 text-sm font-semibold text-paper">Добавить ткань</button>
          </form>

          <div tabIndex={0} role="region" aria-label="База тканей" className="sammi-table-region border border-gray-200 bg-paper lg:col-span-8">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Ткань</th>
                  <th className="px-4 py-3">Оттенок</th>
                  <th className="px-4 py-3">Состав</th>
                  <th className="px-4 py-3">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {fabrics.map((f) => (
                  <tr key={f.id}>
                    <th scope="row" className="px-4 py-3 font-medium">
                      <span className="mr-2 inline-block h-3 w-3 rounded-full border border-gray-300 align-middle" style={{ backgroundColor: f.hex }} />
                      {f.name}
                    </th>
                    <td className="px-4 py-3 text-xs text-gray-600">{f.shadeName}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{f.composition}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => adminDeleteFabric(f.id)} className="text-xs text-danger underline">Удалить</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* ORDERS */}
      {tab === 'orders' ? (
        <section className="mt-6">
          {orders.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">Заказов пока нет.</div>
          ) : (
            <div tabIndex={0} role="region" aria-label="Заказы" className="sammi-table-region border border-gray-200 bg-paper">
              <table className="text-left text-sm">
                <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Номер</th>
                    <th className="px-4 py-3">Покупатель</th>
                    <th className="px-4 py-3">Мерки / Размер</th>
                    <th className="px-4 py-3">Ателье / Продавец</th>
                    <th className="px-4 py-3">Сумма</th>
                    <th className="px-4 py-3">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {orders.map((o) => {
                    const mList = o.customDesign?.sizing.custom
                      ? formatMeasurementsList(o.customDesign.sizing.custom)
                      : [];
                    return (
                    <tr key={o.id}>
                      <th scope="row" className="px-4 py-3 font-semibold">{o.orderNumber}</th>
                      <td className="px-4 py-3 text-xs">{o.buyerName} · {o.buyerPhone}</td>
                      <td className="px-4 py-3 text-xs text-gray-700">
                        {o.customDesign ? (
                          mList.length > 0 ? (
                            <div className="flex max-w-xs flex-wrap gap-1">
                              {mList.map((m) => (
                                <span key={m.label} className="rounded bg-milk px-1.5 py-0.5 text-[10px]">
                                  {m.label}: {m.value}
                                </span>
                              ))}
                            </div>
                          ) : o.customDesign.sizing.standardSize ? (
                            <span>Размер {o.customDesign.sizing.standardSize}</span>
                          ) : (
                            <span className="text-gray-400">Не указаны</span>
                          )
                        ) : (
                          <span>{(o.items ?? []).map((it) => `${it.title} (${it.size})`).join(', ') || '—'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">{o.atelierName}</td>
                      <td className="px-4 py-3 font-medium">{formatKzt(o.totalKzt)}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Статус заказа ${o.orderNumber}`}
                          value={o.fulfillmentStatus}
                          onChange={(e) => updateOrderFulfillmentStatus(o.id, e.target.value as OrderLifecycleStatus)}
                          className="border border-gray-200 bg-milk px-2.5 py-1 text-xs"
                        >
                          {ORDER_LIFECYCLE_STEPS.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}
                        </select>
                        <span className="sr-only">{orderStatusLabel(o.fulfillmentStatus)}</span>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* PAYMENTS */}
      {tab === 'payments' ? (
        <section className="mt-6">
          {payments.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">Транзакций пока нет.</div>
          ) : (
            <div tabIndex={0} role="region" aria-label="Платежи" className="sammi-table-region border border-gray-200 bg-paper">
              <table className="text-left text-sm">
                <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Референс</th>
                    <th className="px-4 py-3">Заказ</th>
                    <th className="px-4 py-3">Способ</th>
                    <th className="px-4 py-3">Сумма</th>
                    <th className="px-4 py-3">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <th scope="row" className="px-4 py-3 font-mono text-xs">{p.reference}</th>
                      <td className="px-4 py-3 text-xs">{p.orderNumber}</td>
                      <td className="px-4 py-3 text-xs">{paymentMethodLabel(p.provider)}</td>
                      <td className="px-4 py-3 font-semibold">{formatKzt(p.amountKzt)}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Статус платежа ${p.reference}`}
                          value={p.status}
                          onChange={(e) => adminUpdatePaymentStatus(p.id, e.target.value as PaymentStatus)}
                          className="border border-gray-200 bg-milk px-2.5 py-1 text-xs"
                        >
                          <option value="pending">Ожидает оплаты</option>
                          <option value="pending_verification">Ожидает проверки перевода</option>
                          <option value="paid">Оплата подтверждена</option>
                          <option value="refunded">Возврат</option>
                        </select>
                        <span className="sr-only">{paymentStatusLabel(p.status)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* USERS & YOUTUBE-STYLE PARTNER PERMISSIONS */}
      {tab === 'users' ? (
        <section className="mt-6 space-y-6">
          <form onSubmit={handleGrantPartner} className="space-y-4 border border-brand-500/40 bg-paper p-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                Доступ и роли (как в YouTube Studio)
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-ink">
                Выдать права партнёра (Ателье / Продавец)
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Добавьте почту или телефон человека — он сразу получит расширенные права и сможет размещать товары в BUY
                (а при роли «Ателье + Продавец» ещё и принимать заказы на пошив из CREATE).
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pt-contact" className="block text-xs font-semibold">Email или телефон партнёра *</label>
                <input
                  id="pt-contact"
                  required
                  value={partnerContact}
                  onChange={(e) => setPartnerContact(e.target.value)}
                  placeholder="partner@mail.ru или +7701..."
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pt-name" className="block text-xs font-semibold">Название ателье / бренда *</label>
                <input
                  id="pt-name"
                  required
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="Ателье Aru / Бренд Almaty"
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pt-role" className="block text-xs font-semibold">Уровень полномочий *</label>
                <select
                  id="pt-role"
                  value={partnerRole}
                  onChange={(e) => setPartnerRole(e.target.value as 'seller' | 'atelier')}
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                >
                  <option value="atelier">Ателье + Продавец (CREATE + BUY)</option>
                  <option value="seller">Продавец (только товары в BUY)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pt-city" className="block text-xs font-semibold">Город</label>
                <input
                  id="pt-city"
                  value={partnerCity}
                  onChange={(e) => setPartnerCity(e.target.value)}
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pt-kaspi" className="block text-xs font-semibold">Kaspi номер (для оплаты)</label>
                <input
                  id="pt-kaspi"
                  value={partnerKaspi}
                  onChange={(e) => setPartnerKaspi(e.target.value)}
                  placeholder="+7 (701) 000-00-00"
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pt-desc" className="block text-xs font-semibold">Краткое описание</label>
                <input
                  id="pt-desc"
                  value={partnerDesc}
                  onChange={(e) => setPartnerDesc(e.target.value)}
                  placeholder="Специализация ателье / бренда"
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="bg-brand-500 px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:bg-brand-600"
            >
              + Выдать права партнёра
            </button>

            {lastGrantedInvite ? (
              <div className="mt-4 space-y-2 border border-emerald-300 bg-emerald-50/70 p-4 text-xs">
                <p className="font-semibold text-emerald-900">
                  Права выданы для «{lastGrantedInvite.name}» ({lastGrantedInvite.contact})!
                </p>
                <p className="text-emerald-800">
                  Отправьте партнёру готовую инструкцию со ссылкой — при первом входе на своём телефоне он сам задаст
                  пароль и сразу сможет загружать товары / портфолио и принимать заказы:
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyInvite(lastGrantedInvite.contact, lastGrantedInvite.role, 'last-granted')}
                  className="bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  {copiedId === 'last-granted'
                    ? '✓ Инструкция скопирована!'
                    : 'Скопировать ссылку-приглашение для WhatsApp / Telegram'}
                </button>
              </div>
            ) : null}
          </form>

          <div tabIndex={0} role="region" aria-label="Пользователи и права доступа" className="sammi-table-region border border-gray-200 bg-paper">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Имя / Ателье</th>
                  <th className="px-4 py-3">Почта / Телефон</th>
                  <th className="px-4 py-3">Полномочия</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => {
                  const isChief = u.email.trim().toLowerCase() === SAMMI_OWNER_EMAIL;
                  return (
                    <tr key={u.id}>
                      <th scope="row" className="px-4 py-3 font-medium">
                        {u.name}
                        {isChief ? (
                          <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                            Главный
                          </span>
                        ) : null}
                      </th>
                      <td className="px-4 py-3 text-xs text-gray-600">{u.email !== '—' ? u.email : u.phone}</td>
                      <td className="px-4 py-3 text-xs">
                        {isChief ? (
                          <span className="font-semibold text-brand-600">Владелец (все права)</span>
                        ) : (
                          <select
                            aria-label={`Полномочия для ${u.name}`}
                            value={u.role}
                            onChange={(e) => {
                              const nextRole = e.target.value as PlatformUserSummary['role'];
                              adminSetUserRole(u.id, nextRole);
                              setNotice(`Права для «${u.name}» обновлены.`);
                            }}
                            className="border border-gray-200 bg-milk px-2 py-1 text-xs font-medium"
                          >
                            <option value="buyer">Покупатель (только покупки)</option>
                            <option value="seller">Продавец BUY (размещает товары)</option>
                            <option value="atelier">Ателье + Продавец (CREATE + BUY)</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">{u.status === 'active' ? 'Активен' : 'Заблокирован'}</td>
                      <td className="px-4 py-3">
                        {isChief ? (
                          <span className="text-xs text-gray-400">—</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3">
                            {u.role === 'atelier' || u.role === 'seller' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyInvite(
                                    u.email !== '—' ? u.email : u.phone,
                                    u.role === 'atelier' ? 'atelier' : 'seller',
                                    u.id,
                                  )
                                }
                                className="text-xs font-semibold text-brand-600 underline"
                              >
                                {copiedId === u.id ? '✓ Скопировано' : 'Пригласить'}
                              </button>
                            ) : null}
                            <button type="button" onClick={() => adminToggleUserStatus(u.id)} className="text-xs underline">
                              {u.status === 'active' ? 'Заблокировать' : 'Разблокировать'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </main>
  );
}
