import { useState, type FormEvent } from 'react';
import { OrderTimeline, orderStatusLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import { usePlatformStore } from '@/features/platform/platformStore';
import {
  ORDER_LIFECYCLE_STEPS,
  formatKzt,
  type CreateGarmentType,
  type OrderLifecycleStatus,
} from '@/features/platform/types';
import { Notice, StatusBadge } from '@/shared/ui/ui';

export function AtelierPortalPage() {
  const ateliers = usePlatformStore((s) => s.ateliers);
  const activeAtelierId = usePlatformStore((s) => s.activeAtelierId);
  const setActiveAtelierId = usePlatformStore((s) => s.setActiveAtelierId);
  const orders = usePlatformStore((s) => s.orders);
  const atelierDecideOrder = usePlatformStore((s) => s.atelierDecideOrder);
  const updateOrderFulfillmentStatus = usePlatformStore((s) => s.updateOrderFulfillmentStatus);
  const registerAtelierApplication = usePlatformStore((s) => s.registerAtelierApplication);

  const [tab, setTab] = useState<'orders' | 'profile' | 'register'>('orders');
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  // Registration form for new atelier/manufacturer
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<'atelier' | 'manufacturer' | 'designer'>('atelier');
  const [orgCity, setOrgCity] = useState('Алматы');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [orgTurnaround, setOrgTurnaround] = useState('5–7 дней');
  const [orgBasePrice, setOrgBasePrice] = useState('12000');
  const [orgSpecs, setOrgSpecs] = useState<CreateGarmentType[]>(['hoodie', 'coat', 'shirt']);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  const activeAtelier = ateliers.find((a) => a.id === activeAtelierId) ?? ateliers[0]!;
  const atelierOrders = orders.filter((o) => o.atelierId === activeAtelier.id);

  function toggleSpec(id: CreateGarmentType) {
    setOrgSpecs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleRegister(e: FormEvent) {
    e.preventDefault();
    if (!orgName.trim() || !orgDesc.trim() || !orgEmail.trim()) return;
    const created = registerAtelierApplication({
      name: orgName.trim(),
      type: orgType,
      city: orgCity.trim() || 'Алматы',
      country: 'Казахстан',
      description: orgDesc.trim(),
      specializations: orgSpecs.length > 0 ? orgSpecs : ['tshirt', 'hoodie'],
      turnaroundDays: orgTurnaround.trim() || '5–7 дней',
      baseTailoringKzt: Number(orgBasePrice) || 12000,
      portfolio: [{ title: 'Образец портфолио', image: '/images/garment-coat.jpg', category: 'Индивидуальный пошив' }],
      contactEmail: orgEmail.trim(),
      contactPhone: orgPhone.trim() || '+7 (700) 000-00-00',
    });
    setRegSuccess(`Заявка организации «${created.name}» отправлена на проверку администратору SAMMI.`);
    setOrgName('');
    setOrgDesc('');
    setOrgEmail('');
    setOrgPhone('');
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            Кабинет партнёра · Ателье и производители
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">
            {activeAtelier.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-600">
            <span>{activeAtelier.city}, {activeAtelier.country}</span>
            <span>·</span>
            <StatusBadge tone={activeAtelier.verificationStatus}>
              {activeAtelier.verificationStatus === 'approved'
                ? 'Проверено администратором'
                : activeAtelier.verificationStatus === 'pending'
                  ? 'На проверке администратора'
                  : 'Отклонено'}
            </StatusBadge>
          </div>
        </div>

        <label className="space-y-1 text-xs">
          <span className="block font-semibold uppercase tracking-wider text-gray-600">Выбрать организацию (демо)</span>
          <select
            value={activeAtelier.id}
            onChange={(e) => setActiveAtelierId(e.target.value)}
            className="border border-gray-200 bg-paper px-3.5 py-2.5 text-sm font-medium"
          >
            {ateliers.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.verificationStatus === 'approved' ? 'Активно' : a.verificationStatus === 'pending' ? 'Проверка' : 'Отклонено'})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {[
          { id: 'orders', label: `Заявки и заказы (${atelierOrders.length})` },
          { id: 'profile', label: 'О компании и портфолио' },
          { id: 'register', label: 'Регистрация нового ателье' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`border px-4 py-2.5 text-sm font-medium ${
              tab === t.id ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper hover:border-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Incoming Orders & Manufacturing Statuses */}
      {tab === 'orders' ? (
        <section className="mt-6 space-y-6">
          {activeAtelier.verificationStatus !== 'approved' ? (
            <Notice kind="info">
              Организация ещё не прошла проверку администратора. Одобрите её в разделе «Админ», чтобы принимать боевые заказы.
            </Notice>
          ) : null}

          {atelierOrders.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-12 text-center text-sm text-gray-600">
              Для этой организации пока нет поступивших заказов. Оформите заказ в CREATE или BUY.
            </div>
          ) : (
            atelierOrders.map((order) => (
              <article key={order.id} className="space-y-5 border border-gray-200 bg-paper p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-bold">{order.orderNumber}</h2>
                      <span className="bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-600">
                        {order.orderType === 'custom_design' ? 'Индивидуальный пошив (CREATE)' : 'Готовый заказ (BUY)'}
                      </span>
                      <span className="border border-gray-200 px-2.5 py-1 text-xs text-gray-800">
                        Оплата: {paymentStatusLabel(order.paymentStatus)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-600">
                      Покупатель: <strong>{order.buyerName}</strong> · {order.buyerPhone} · {order.deliveryCity}, {order.deliveryAddress}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold">{formatKzt(order.totalKzt)}</p>
                    <p className="text-xs text-gray-600">Статус: <strong>{orderStatusLabel(order.fulfillmentStatus)}</strong></p>
                  </div>
                </div>

                {/* Design & Fabric Specification for Custom Orders */}
                {order.customDesign ? (
                  <div className="grid gap-4 border border-gray-200 bg-milk p-4 text-sm md:grid-cols-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Дизайн и идея</p>
                      <p className="mt-1 font-semibold">{order.customDesign.title}</p>
                      <p className="mt-1 text-xs text-gray-600">{order.customDesign.prompt}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Ткань и детали</p>
                      <p className="mt-1 flex items-center gap-2 font-medium">
                        <span className="h-3.5 w-3.5 rounded-full border border-gray-300" style={{ backgroundColor: order.customDesign.fabricHex }} />
                        {order.customDesign.fabricName} ({order.customDesign.fabricShade})
                      </p>
                      <p className="mt-1 text-xs text-gray-600">{order.customDesign.fabricComposition}</p>
                      <p className="mt-1 text-xs text-gray-600">
                        Посадка: {order.customDesign.details.fit}, длина: {order.customDesign.details.length}, карманы: {order.customDesign.details.pockets}, молния: {order.customDesign.details.zipper}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Размеры / мерки</p>
                      {order.customDesign.sizing.mode === 'standard' ? (
                        <p className="mt-1 font-semibold">Стандартный: {order.customDesign.sizing.standardSize}</p>
                      ) : order.customDesign.sizing.mode === 'custom' && order.customDesign.sizing.custom ? (
                        <ul className="mt-1 space-y-0.5 text-xs text-gray-800">
                          {order.customDesign.sizing.custom.heightCm ? <li>Рост: {order.customDesign.sizing.custom.heightCm} см</li> : null}
                          {order.customDesign.sizing.custom.chestCm ? <li>Грудь: {order.customDesign.sizing.custom.chestCm} см</li> : null}
                          {order.customDesign.sizing.custom.waistCm ? <li>Талия: {order.customDesign.sizing.custom.waistCm} см</li> : null}
                          {order.customDesign.sizing.custom.hipsCm ? <li>Бёдра: {order.customDesign.sizing.custom.hipsCm} см</li> : null}
                          {order.customDesign.sizing.custom.sleeveLengthCm ? <li>Рукав: {order.customDesign.sizing.custom.sleeveLengthCm} см</li> : null}
                        </ul>
                      ) : (
                        <p className="mt-1 text-xs text-gray-600">Клиент пропустил шаг — уточнить по телефону</p>
                      )}
                    </div>
                  </div>
                ) : order.items ? (
                  <ul className="divide-y divide-gray-100 border border-gray-200 bg-milk px-4 text-sm">
                    {order.items.map((it, idx) => (
                      <li key={idx} className="flex justify-between py-2.5">
                        <span>{it.title} ({it.size}, {it.color}) × {it.quantity}</span>
                        <span className="font-medium">{formatKzt(it.priceKzt * it.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <OrderTimeline status={order.fulfillmentStatus} />

                {/* Decision & Stage Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-100 pt-4">
                  {order.atelierDecision === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => atelierDecideOrder(order.id, 'accepted')}
                        className="bg-brand-500 px-5 py-2.5 text-sm font-semibold text-paper hover:bg-brand-600"
                      >
                        Принять заказ в работу
                      </button>
                      <input
                        placeholder="Причина отклонения"
                        value={rejectReason[order.id] ?? ''}
                        onChange={(e) => setRejectReason((prev) => ({ ...prev, [order.id]: e.target.value }))}
                        className="border border-gray-200 bg-milk px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => atelierDecideOrder(order.id, 'rejected', rejectReason[order.id] || 'Загрузка производства')}
                        className="border border-danger px-4 py-2 text-xs font-medium text-danger hover:bg-danger hover:text-paper"
                      >
                        Отклонить
                      </button>
                    </div>
                  ) : order.atelierDecision === 'rejected' ? (
                    <p className="text-sm text-danger">Заказ отклонён: {order.atelierRejectionReason}</p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <label htmlFor={`st-${order.id}`} className="font-medium text-gray-600">Изменить статус изготовления:</label>
                      <select
                        id={`st-${order.id}`}
                        value={order.fulfillmentStatus}
                        onChange={(e) => updateOrderFulfillmentStatus(order.id, e.target.value as OrderLifecycleStatus)}
                        className="border border-ink bg-milk px-3.5 py-2 text-sm font-medium"
                      >
                        {ORDER_LIFECYCLE_STEPS.map((st) => (
                          <option key={st.key} value={st.key}>{st.label}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      ) : null}

      {/* TAB 2: Profile & Portfolio */}
      {tab === 'profile' ? (
        <section className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 border border-gray-200 bg-paper p-6 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold">Информация о компании</h2>
            <p className="text-sm text-gray-800">{activeAtelier.description}</p>
            <dl className="divide-y divide-gray-100 text-sm">
              <div className="flex justify-between py-2.5"><dt className="text-gray-600">Срок пошива</dt><dd className="font-medium">{activeAtelier.turnaroundDays}</dd></div>
              <div className="flex justify-between py-2.5"><dt className="text-gray-600">Базовая работа</dt><dd className="font-medium">{formatKzt(activeAtelier.baseTailoringKzt)}</dd></div>
              <div className="flex justify-between py-2.5"><dt className="text-gray-600">Выполнено заказов</dt><dd className="font-medium">{activeAtelier.completedOrders}</dd></div>
              <div className="flex justify-between py-2.5"><dt className="text-gray-600">Контакты</dt><dd className="font-medium">{activeAtelier.contactEmail}</dd></div>
            </dl>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Специализация</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeAtelier.specializations.map((sp) => (
                  <span key={sp} className="border border-gray-200 bg-milk px-2.5 py-1 text-xs">
                    {CREATE_GARMENT_OPTIONS.find((g) => g.id === sp)?.label ?? sp}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4 border border-gray-200 bg-paper p-6 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold">Портфолио работ</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {activeAtelier.portfolio.map((item, idx) => (
                <figure key={idx} className="overflow-hidden border border-gray-200 bg-milk">
                  <img src={item.image} alt={item.title} className="aspect-[3/4] w-full object-cover" />
                  <figcaption className="p-3">
                    <p className="text-xs text-brand-600">{item.category}</p>
                    <p className="mt-0.5 text-sm font-medium">{item.title}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 3: Register New Atelier/Manufacturer */}
      {tab === 'register' ? (
        <section className="mt-6 max-w-2xl border border-gray-200 bg-paper p-6">
          <h2 className="font-display text-2xl font-bold">Регистрация ателье или производителя</h2>
          <p className="mt-1 text-sm text-gray-600">
            После подачи заявки организация появится в панели администратора для проверки перед началом работы на платформе.
          </p>
          {regSuccess ? <div className="mt-4"><Notice kind="success">{regSuccess}</Notice></div> : null}

          <form onSubmit={handleRegister} className="mt-5 space-y-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-name" className="block font-medium">Название организации</label>
                <input id="at-name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-type" className="block font-medium">Тип</label>
                <select id="at-type" value={orgType} onChange={(e) => setOrgType(e.target.value as typeof orgType)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5">
                  <option value="atelier">Ателье</option>
                  <option value="manufacturer">Швейное производство</option>
                  <option value="designer">Дизайнер / бренд</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="at-desc" className="block font-medium">Описание компании и оборудования</label>
              <textarea id="at-desc" rows={3} required value={orgDesc} onChange={(e) => setOrgDesc(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="at-city" className="block font-medium">Город</label>
                <input id="at-city" required value={orgCity} onChange={(e) => setOrgCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-days" className="block font-medium">Срок пошива</label>
                <input id="at-days" value={orgTurnaround} onChange={(e) => setOrgTurnaround(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-price" className="block font-medium">Базовая работа (₸)</label>
                <input id="at-price" type="number" value={orgBasePrice} onChange={(e) => setOrgBasePrice(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-email" className="block font-medium">Email</label>
                <input id="at-email" type="email" required value={orgEmail} onChange={(e) => setOrgEmail(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-phone" className="block font-medium">Телефон</label>
                <input id="at-phone" type="tel" value={orgPhone} onChange={(e) => setOrgPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <fieldset>
              <legend className="font-medium">Специализация (выберите изделия)</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CREATE_GARMENT_OPTIONS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleSpec(g.id)}
                    className={`border px-3 py-1.5 text-xs ${
                      orgSpecs.includes(g.id) ? 'border-brand-500 bg-brand-50 text-brand-600 font-medium' : 'border-gray-200 bg-milk'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <button type="submit" className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600">
              Отправить заявку на проверку
            </button>
          </form>
        </section>
      ) : null}
    </main>
  );
}
