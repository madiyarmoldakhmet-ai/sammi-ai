import { useState, type FormEvent } from 'react';
import { orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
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

type AdminTab = 'stats' | 'ateliers' | 'catalog' | 'fabrics' | 'orders' | 'payments' | 'users';

export function SammiAdminPage() {
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const fabrics = usePlatformStore((s) => s.fabrics);
  const ateliers = usePlatformStore((s) => s.ateliers);
  const orders = usePlatformStore((s) => s.orders);
  const payments = usePlatformStore((s) => s.payments);
  const users = usePlatformStore((s) => s.users);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const registerCreateUser = usePlatformStore((s) => s.registerCreateUser);

  const adminVerifyAtelier = usePlatformStore((s) => s.adminVerifyAtelier);
  const adminDeleteProduct = usePlatformStore((s) => s.adminDeleteProduct);
  const adminAddFabric = usePlatformStore((s) => s.adminAddFabric);
  const adminDeleteFabric = usePlatformStore((s) => s.adminDeleteFabric);
  const adminToggleUserStatus = usePlatformStore((s) => s.adminToggleUserStatus);
  const adminSetUserRole = usePlatformStore((s) => s.adminSetUserRole);
  const adminGrantPartnerAccess = usePlatformStore((s) => s.adminGrantPartnerAccess);
  const adminUpdatePaymentStatus = usePlatformStore((s) => s.adminUpdatePaymentStatus);
  const updateOrderFulfillmentStatus = usePlatformStore((s) => s.updateOrderFulfillmentStatus);
  const resetAllData = usePlatformStore((s) => s.resetAllData);

  const [tab, setTab] = useState<AdminTab>('users');
  const [notice, setNotice] = useState<string | null>(null);

  // Owner sign-in gate state
  const [ownerEmailInput, setOwnerEmailInput] = useState('');
  const [ownerLoginError, setOwnerLoginError] = useState<string | null>(null);

  // YouTube-Studio-style partner permission grant state
  const [partnerContact, setPartnerContact] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [partnerRole, setPartnerRole] = useState<'seller' | 'atelier'>('atelier');
  const [partnerCity, setPartnerCity] = useState('Алматы');
  const [partnerKaspi, setPartnerKaspi] = useState('');
  const [partnerDesc, setPartnerDesc] = useState('');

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
    setNotice('Новая ткань добавлена в библиотеку CREATE.');
  }

  function handleOwnerSignIn(e: FormEvent) {
    e.preventDefault();
    setOwnerLoginError(null);
    if (!isOwnerContact(ownerEmailInput)) {
      setOwnerLoginError(`Доступ разрешён только главному аккаунту владельца (${SAMMI_OWNER_EMAIL}).`);
      return;
    }
    registerCreateUser({ contact: SAMMI_OWNER_EMAIL, nickname: 'Symbat (Владелец)' });
    setOwnerEmailInput('');
  }

  function handleGrantPartner(e: FormEvent) {
    e.preventDefault();
    if (!partnerContact.trim()) return;
    const granted = adminGrantPartnerAccess({
      emailOrPhone: partnerContact.trim(),
      name: partnerName.trim() || partnerContact.trim(),
      role: partnerRole,
      city: partnerCity.trim() || 'Алматы',
      kaspiPhone: partnerKaspi.trim() || undefined,
      description: partnerDesc.trim() || undefined,
    });
    setNotice(
      partnerRole === 'atelier'
        ? `Партнёру «${granted.name}» выданы права Ателье + Продавец (CREATE + BUY). Теперь он может размещать товары в BUY и принимать заказы на пошив.`
        : `Партнёру «${granted.name}» выданы права Продавца BUY. Теперь он может размещать товары в каталоге BUY.`,
    );
    setPartnerContact('');
    setPartnerName('');
    setPartnerKaspi('');
    setPartnerDesc('');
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
                value={ownerEmailInput}
                onChange={(e) => setOwnerEmailInput(e.target.value)}
                placeholder={SAMMI_OWNER_EMAIL}
                className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm outline-none focus:border-ink"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-ink py-3 text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:bg-brand-500"
            >
              Войти как главный администратор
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
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            Главный администратор · {SAMMI_OWNER_EMAIL}
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Управление SAMMI</h1>
        </div>
        <button
          type="button"
          onClick={() => { resetAllData(); setNotice('Локальные данные очищены.'); }}
          className="border border-gray-300 bg-paper px-4 py-2 text-xs font-medium text-gray-600 hover:border-ink hover:text-ink"
        >
          Очистить локальные данные
        </button>
      </div>

      <nav aria-label="Разделы администрирования" className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {[
          { id: 'users', label: `Права и партнёры (${users.length})` },
          { id: 'ateliers', label: `Ателье (${ateliers.length}${pendingAteliers ? ` · ${pendingAteliers} новых` : ''})` },
          { id: 'catalog', label: `Товары BUY (${products.length})` },
          { id: 'orders', label: `Заказы (${orders.length})` },
          { id: 'payments', label: `Платежи Kaspi (${payments.length})` },
          { id: 'fabrics', label: `База тканей (${fabrics.length})` },
          { id: 'stats', label: 'Статистика' },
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

      {/* STATS */}
      {tab === 'stats' ? (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Оборот заказов', value: formatKzt(totalGmv), sub: `Подтверждено: ${formatKzt(paidRevenue)}` },
            { label: 'Заказы', value: String(orders.length), sub: `CREATE: ${orders.filter((o) => o.orderType === 'custom_design').length} · BUY: ${orders.filter((o) => o.orderType === 'ready_made').length}` },
            { label: 'Ателье и производители', value: String(ateliers.length), sub: `На проверке: ${pendingAteliers}` },
            { label: 'Товары / Ткани', value: `${products.length} / ${fabrics.length}`, sub: 'В каталоге BUY / В библиотеке' },
          ].map((kpi) => (
            <div key={kpi.label} className="border border-gray-200 bg-paper p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">{kpi.label}</p>
              <p className="mt-2 font-display text-3xl font-bold text-ink">{kpi.value}</p>
              <p className="mt-1 text-xs text-brand-600">{kpi.sub}</p>
            </div>
          ))}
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
                    <th className="px-4 py-3">Ателье / Продавец</th>
                    <th className="px-4 py-3">Сумма</th>
                    <th className="px-4 py-3">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <th scope="row" className="px-4 py-3 font-semibold">{o.orderNumber}</th>
                      <td className="px-4 py-3 text-xs">{o.buyerName} · {o.buyerPhone}</td>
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
                  ))}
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
                          <button type="button" onClick={() => adminToggleUserStatus(u.id)} className="text-xs underline">
                            {u.status === 'active' ? 'Заблокировать' : 'Разблокировать'}
                          </button>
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
