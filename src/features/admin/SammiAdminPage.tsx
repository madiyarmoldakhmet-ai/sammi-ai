import { useState, type FormEvent } from 'react';
import { orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { COLOR_FAMILIES } from '@/features/platform/platformData';
import { usePlatformStore } from '@/features/platform/platformStore';
import {
  ORDER_LIFECYCLE_STEPS,
  formatKzt,
  type BuyCategorySlug,
  type ColorFamilyId,
  type FabricMaterialType,
  type OrderLifecycleStatus,
  type PaymentStatus,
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

  const adminVerifyAtelier = usePlatformStore((s) => s.adminVerifyAtelier);
  const adminAddProduct = usePlatformStore((s) => s.adminAddProduct);
  const adminDeleteProduct = usePlatformStore((s) => s.adminDeleteProduct);
  const adminAddFabric = usePlatformStore((s) => s.adminAddFabric);
  const adminDeleteFabric = usePlatformStore((s) => s.adminDeleteFabric);
  const adminToggleUserStatus = usePlatformStore((s) => s.adminToggleUserStatus);
  const adminUpdatePaymentStatus = usePlatformStore((s) => s.adminUpdatePaymentStatus);
  const updateOrderFulfillmentStatus = usePlatformStore((s) => s.updateOrderFulfillmentStatus);
  const resetDemoData = usePlatformStore((s) => s.resetDemoData);

  const [tab, setTab] = useState<AdminTab>('stats');
  const [notice, setNotice] = useState<string | null>(null);

  // Add Product form
  const [pTitle, setPTitle] = useState('');
  const [pCategory, setPCategory] = useState<BuyCategorySlug>('hoodies');
  const [pPrice, setPPrice] = useState('39000');
  const [pFabric, setPFabric] = useState('100% органический хлопок · 420 г/м²');

  // Add Fabric form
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

  function handleAddProduct(e: FormEvent) {
    e.preventDefault();
    if (!pTitle.trim()) return;
    adminAddProduct({
      title: pTitle.trim(),
      category: pCategory,
      priceKzt: Number(pPrice) || 29000,
      description: 'Новое изделие каталога SAMMI.',
      fabricComposition: pFabric.trim() || '100% хлопок',
      fabricCare: 'Деликатная стирка 30°C.',
      manufacturerId: ateliers[0]?.id ?? 'atelier-qazaq-couture',
      manufacturerName: ateliers[0]?.name ?? 'Qazaq Couture Lab',
      manufacturerCity: ateliers[0]?.city ?? 'Алматы',
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
      colors: [{ name: 'Базовый', hex: '#141417' }],
      photos: [{ url: '/images/create-showcase.jpg', label: 'Вид спереди' }],
      popular: false,
      inStock: true,
      stockCount: 10,
    });
    setPTitle('');
    setNotice('Товар добавлен в каталог BUY.');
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
    setNotice('Новая ткань добавлена в базу CREATE.');
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            Административная панель SAMMI
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Управление платформой</h1>
        </div>
        <button
          type="button"
          onClick={() => { resetDemoData(); setNotice('Демо-данные сброшены к исходному состоянию.'); }}
          className="border border-gray-300 bg-paper px-4 py-2 text-xs font-medium text-gray-600 hover:border-ink hover:text-ink"
        >
          Сбросить демо-данные
        </button>
      </div>

      {/* Admin Tabs */}
      <nav aria-label="Разделы администрирования" className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {[
          { id: 'stats', label: 'Статистика' },
          { id: 'ateliers', label: `Ателье (${ateliers.length}${pendingAteliers ? ` · ${pendingAteliers} новых` : ''})` },
          { id: 'catalog', label: `Каталог и категории (${products.length})` },
          { id: 'fabrics', label: `База тканей (${fabrics.length})` },
          { id: 'orders', label: `Заказы (${orders.length})` },
          { id: 'payments', label: `Платежи Kaspi (${payments.length})` },
          { id: 'users', label: `Пользователи (${users.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id as AdminTab); setNotice(null); }}
            className={`border px-3.5 py-2 text-xs font-semibold transition-colors ${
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
        <section className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Оборот заказов (GMV)', value: formatKzt(totalGmv), sub: `Оплачено: ${formatKzt(paidRevenue)}` },
              { label: 'Всего заказов', value: String(orders.length), sub: `CREATE: ${orders.filter((o) => o.orderType === 'custom_design').length} · BUY: ${orders.filter((o) => o.orderType === 'ready_made').length}` },
              { label: 'Ателье и производители', value: String(ateliers.length), sub: `На проверке: ${pendingAteliers}` },
              { label: 'База каталога', value: `${products.length} / ${fabrics.length}`, sub: 'Готовых товаров / Тканей' },
            ].map((kpi) => (
              <div key={kpi.label} className="border border-gray-200 bg-paper p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">{kpi.label}</p>
                <p className="mt-2 font-display text-3xl font-bold text-ink">{kpi.value}</p>
                <p className="mt-1 text-xs text-brand-600">{kpi.sub}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ATELIERS VERIFICATION */}
      {tab === 'ateliers' ? (
        <section className="mt-6 space-y-4">
          {ateliers.map((at) => (
            <article key={at.id} className="flex flex-wrap items-start justify-between gap-4 border border-gray-200 bg-paper p-5">
              <div className="max-w-2xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{at.name}</h2>
                  <StatusBadge tone={at.verificationStatus}>
                    {at.verificationStatus === 'approved' ? 'Одобрено' : at.verificationStatus === 'pending' ? 'Ожидает проверки' : 'Отклонено'}
                  </StatusBadge>
                </div>
                <p className="text-xs text-gray-600">{at.city}, {at.country} · {at.contactEmail} · {at.contactPhone}</p>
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
                    onClick={() => { adminVerifyAtelier(at.id, 'rejected', 'Требуется уточнение документов'); setNotice(`Организация «${at.name}» отклонена.`); }}
                    className="border border-danger px-4 py-2 text-xs font-medium text-danger hover:bg-danger hover:text-paper"
                  >
                    Отклонить
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {/* CATALOG & CATEGORIES */}
      {tab === 'catalog' ? (
        <section className="mt-6 grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleAddProduct} className="space-y-4 border border-gray-200 bg-paper p-6 text-sm lg:col-span-4 h-fit">
            <h2 className="font-display text-2xl font-bold">Добавить товар в BUY</h2>
            <div>
              <label htmlFor="adm-ptitle" className="block font-medium">Название</label>
              <input id="adm-ptitle" required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Свитшот Minimal Violet" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="adm-pcat" className="block font-medium">Категория</label>
              <select id="adm-pcat" value={pCategory} onChange={(e) => setPCategory(e.target.value as BuyCategorySlug)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2">
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="adm-pprice" className="block font-medium">Цена (₸)</label>
              <input id="adm-pprice" type="number" required value={pPrice} onChange={(e) => setPPrice(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="adm-pfab" className="block font-medium">Состав ткани</label>
              <input id="adm-pfab" value={pFabric} onChange={(e) => setPFabric(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <button type="submit" className="w-full bg-brand-500 py-2.5 text-sm font-semibold text-paper hover:bg-brand-600">
              Добавить товар
            </button>
          </form>

          <div tabIndex={0} role="region" aria-label="Таблица товаров каталога" className="sammi-table-region border border-gray-200 bg-paper lg:col-span-8">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Товар</th>
                  <th className="px-4 py-3">Категория</th>
                  <th className="px-4 py-3">Цена</th>
                  <th className="px-4 py-3">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="px-4 py-3 font-medium text-ink">{p.title}</th>
                    <td className="px-4 py-3 text-xs text-gray-600">{categories.find((c) => c.slug === p.category)?.name ?? p.category}</td>
                    <td className="px-4 py-3 font-medium">{formatKzt(p.priceKzt)}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => adminDeleteProduct(p.id)} className="text-xs text-danger underline">
                        Удалить
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* FABRICS DB */}
      {tab === 'fabrics' ? (
        <section className="mt-6 grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleAddFabric} className="space-y-3 border border-gray-200 bg-paper p-6 text-sm lg:col-span-4 h-fit">
            <h2 className="font-display text-2xl font-bold">Добавить ткань в базу</h2>
            <div>
              <label htmlFor="adm-fname" className="block font-medium">Название ткани</label>
              <input id="adm-fname" required value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Шёлк Royal Violet" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="adm-fcf" className="block font-medium">Цветовая группа</label>
                <select id="adm-fcf" value={fColorFamily} onChange={(e) => setFColorFamily(e.target.value as ColorFamilyId)} className="mt-1 w-full border border-gray-200 bg-milk px-2.5 py-2">
                  {COLOR_FAMILIES.map((cf) => <option key={cf.id} value={cf.id}>{cf.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="adm-fhex" className="block font-medium">HEX цвет</label>
                <input id="adm-fhex" type="color" value={fHex} onChange={(e) => setFHex(e.target.value)} className="mt-1 h-10 w-full border border-gray-200 bg-milk p-1" />
              </div>
            </div>
            <div>
              <label htmlFor="adm-fshade" className="block font-medium">Оттенок</label>
              <input id="adm-fshade" required value={fShade} onChange={(e) => setFShade(e.target.value)} placeholder="Глубокий аметист" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="adm-fmat" className="block font-medium">Тип материала</label>
                <select id="adm-fmat" value={fMaterial} onChange={(e) => setFMaterial(e.target.value as FabricMaterialType)} className="mt-1 w-full border border-gray-200 bg-milk px-2.5 py-2">
                  {(['Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер'] as FabricMaterialType[]).map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="adm-fgsm" className="block font-medium">Плотность (г/м²)</label>
                <input id="adm-fgsm" type="number" value={fWeight} onChange={(e) => setFWeight(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
              </div>
            </div>
            <div>
              <label htmlFor="adm-fcomp" className="block font-medium">Состав</label>
              <input id="adm-fcomp" value={fComposition} onChange={(e) => setFComposition(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="adm-fdelta" className="block font-medium">Наценка (₸)</label>
              <input id="adm-fdelta" type="number" value={fDelta} onChange={(e) => setFDelta(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <button type="submit" className="w-full bg-brand-500 py-2.5 text-sm font-semibold text-paper hover:bg-brand-600">
              Добавить ткань
            </button>
          </form>

          <div tabIndex={0} role="region" aria-label="База тканей" className="sammi-table-region border border-gray-200 bg-paper lg:col-span-8">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Ткань</th>
                  <th className="px-4 py-3">Оттенок</th>
                  <th className="px-4 py-3">Состав</th>
                  <th className="px-4 py-3">Наценка</th>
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
                    <td className="px-4 py-3 text-xs font-semibold">+{formatKzt(f.priceDeltaKzt)}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => adminDeleteFabric(f.id)} className="text-xs text-danger underline">
                        Удалить
                      </button>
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
          <div tabIndex={0} role="region" aria-label="Все заказы платформы" className="sammi-table-region border border-gray-200 bg-paper">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Номер</th>
                  <th className="px-4 py-3">Тип</th>
                  <th className="px-4 py-3">Покупатель</th>
                  <th className="px-4 py-3">Ателье</th>
                  <th className="px-4 py-3">Сумма</th>
                  <th className="px-4 py-3">Статус изготовления</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <th scope="row" className="px-4 py-3 font-semibold">{o.orderNumber}</th>
                    <td className="px-4 py-3 text-xs">{o.orderType === 'custom_design' ? 'CREATE' : 'BUY'}</td>
                    <td className="px-4 py-3 text-xs">{o.buyerName} ({o.deliveryCity})</td>
                    <td className="px-4 py-3 text-xs">{o.atelierName}</td>
                    <td className="px-4 py-3 font-medium">{formatKzt(o.totalKzt)}</td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Статус заказа ${o.orderNumber}`}
                        value={o.fulfillmentStatus}
                        onChange={(e) => updateOrderFulfillmentStatus(o.id, e.target.value as OrderLifecycleStatus)}
                        className="border border-gray-200 bg-milk px-2.5 py-1 text-xs"
                      >
                        {ORDER_LIFECYCLE_STEPS.map((st) => (
                          <option key={st.key} value={st.key}>{st.label}</option>
                        ))}
                      </select>
                      <span className="sr-only">{orderStatusLabel(o.fulfillmentStatus)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* PAYMENTS */}
      {tab === 'payments' ? (
        <section className="mt-6">
          <div tabIndex={0} role="region" aria-label="Транзакции и платежи" className="sammi-table-region border border-gray-200 bg-paper">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Референс</th>
                  <th className="px-4 py-3">Заказ</th>
                  <th className="px-4 py-3">Провайдер</th>
                  <th className="px-4 py-3">Сумма</th>
                  <th className="px-4 py-3">Статус</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="px-4 py-3 font-mono text-xs">{p.reference}</th>
                    <td className="px-4 py-3 text-xs font-medium">{p.orderNumber}</td>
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
                        <option value="paid">Оплачен</option>
                        <option value="refunded">Возврат</option>
                      </select>
                      <span className="sr-only">{paymentStatusLabel(p.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* USERS */}
      {tab === 'users' ? (
        <section className="mt-6">
          <div tabIndex={0} role="region" aria-label="Пользователи платформы" className="sammi-table-region border border-gray-200 bg-paper">
            <table className="text-left text-sm">
              <thead className="border-b border-gray-200 bg-milk text-xs uppercase tracking-wider text-gray-600">
                <tr>
                  <th className="px-4 py-3">Имя</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Роль</th>
                  <th className="px-4 py-3">Город</th>
                  <th className="px-4 py-3">Статус</th>
                  <th className="px-4 py-3">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <th scope="row" className="px-4 py-3 font-medium">{u.name}</th>
                    <td className="px-4 py-3 text-xs text-gray-600">{u.email}</td>
                    <td className="px-4 py-3 text-xs uppercase">{u.role}</td>
                    <td className="px-4 py-3 text-xs">{u.city}</td>
                    <td className="px-4 py-3 text-xs font-medium">{u.status === 'active' ? 'Активен' : 'Заблокирован'}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => adminToggleUserStatus(u.id)}
                        className="text-xs underline underline-offset-4 hover:text-brand-600"
                      >
                        {u.status === 'active' ? 'Заблокировать' : 'Разблокировать'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </main>
  );
}
