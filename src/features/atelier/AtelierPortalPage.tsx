import { useState, type ChangeEvent, type FormEvent } from 'react';
import { OrderTimeline, orderStatusLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import { usePlatformStore } from '@/features/platform/platformStore';
import {
  ORDER_LIFECYCLE_STEPS,
  averageRating,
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
  const verifyPaymentReceived = usePlatformStore((s) => s.verifyPaymentReceived);
  const registerAtelierApplication = usePlatformStore((s) => s.registerAtelierApplication);

  const [tab, setTab] = useState<'orders' | 'profile' | 'register'>(ateliers.length === 0 ? 'register' : 'orders');
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  // Registration form for real atelier / manufacturer
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<'atelier' | 'manufacturer' | 'designer'>('atelier');
  const [orgCity, setOrgCity] = useState('Алматы');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPhone, setOrgPhone] = useState('');
  const [kaspiPhone, setKaspiPhone] = useState('');
  const [kaspiQrDataUrl, setKaspiQrDataUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [portfolioImage, setPortfolioImage] = useState('');
  const [orgTurnaround, setOrgTurnaround] = useState('5–7 дней');
  const [orgBasePrice, setOrgBasePrice] = useState('12000');
  const [orgSpecs, setOrgSpecs] = useState<CreateGarmentType[]>(['coat', 'hoodie', 'shirt']);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  const activeAtelier = ateliers.find((a) => a.id === activeAtelierId) ?? ateliers[0] ?? null;
  const atelierOrders = activeAtelier ? orders.filter((o) => o.atelierId === activeAtelier.id) : [];

  function toggleSpec(id: CreateGarmentType) {
    setOrgSpecs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleReadFile(e: ChangeEvent<HTMLInputElement>, setter: (v: string) => void) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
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
      portfolio: portfolioImage
        ? [{ title: 'Работа ателье', image: portfolioImage, category: 'Портфолио' }]
        : [],
      contactEmail: orgEmail.trim(),
      contactPhone: orgPhone.trim() || '+7 (700) 000-00-00',
      kaspiPhone: kaspiPhone.trim() || orgPhone.trim() || undefined,
      kaspiQrDataUrl: kaspiQrDataUrl || undefined,
      instagramUrl: instagramUrl.trim() || undefined,
      tiktokUrl: tiktokUrl.trim() || undefined,
    });
    setRegSuccess(
      `Заявка «${created.name}» отправлена на проверку администратору. После одобрения в разделе «Админ» ателье появится в CREATE при нажатии «Готово».`,
    );
    setOrgName('');
    setOrgDesc('');
    setOrgEmail('');
    setOrgPhone('');
    setKaspiPhone('');
    setKaspiQrDataUrl('');
    setInstagramUrl('');
    setTiktokUrl('');
    setPortfolioImage('');
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            ATELIER · Кабинет ателье и производителей
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">
            {activeAtelier ? activeAtelier.name : 'Подключение ателье-партнёров'}
          </h1>
          {activeAtelier ? (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-600">
              <span>{activeAtelier.city}, {activeAtelier.country}</span>
              <span>·</span>
              <StatusBadge tone={activeAtelier.verificationStatus}>
                {activeAtelier.verificationStatus === 'approved'
                  ? 'Одобрено администратором'
                  : activeAtelier.verificationStatus === 'pending'
                    ? 'На проверке администратора'
                    : 'Отклонено'}
              </StatusBadge>
            </div>
          ) : (
            <p className="mt-2 text-sm text-gray-600">
              На SAMMI отображаются только реальные ателье после выдачи прав главным администратором (для сотрудничества напишите на{' '}
              <a href="mailto:symbat11.05@icloud.com" className="font-semibold text-brand-600 underline">
                symbat11.05@icloud.com
              </a>
              ).
            </p>
          )}
        </div>

        {ateliers.length > 0 && activeAtelier ? (
          <label className="space-y-1 text-xs">
            <span className="block font-semibold uppercase tracking-wider text-gray-600">Выбрать организацию</span>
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
        ) : null}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`border px-4 py-2.5 text-sm font-medium ${tab === 'orders' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
        >
          Заявки и заказы ({atelierOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`border px-4 py-2.5 text-sm font-medium ${tab === 'profile' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
        >
          О компании и портфолио
        </button>
        <button
          type="button"
          onClick={() => setTab('register')}
          className={`border px-4 py-2.5 text-sm font-medium ${tab === 'register' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
        >
          + Регистрация ателье
        </button>
      </div>

      {/* TAB 1: ORDERS */}
      {tab === 'orders' ? (
        <section className="mt-6 space-y-6">
          {!activeAtelier ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Зарегистрированных ателье пока нет. Перейдите во вкладку «+ Регистрация ателье».
            </div>
          ) : (
            <>
              {activeAtelier.verificationStatus !== 'approved' ? (
                <Notice kind="info">
                  Организация ожидает проверки администратора. Одобрите её в разделе «Админ», чтобы принимать заказы из CREATE.
                </Notice>
              ) : null}

              {atelierOrders.length === 0 ? (
                <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
                  Поступивших заказов для «{activeAtelier.name}» пока нет.
                </div>
              ) : (
                atelierOrders.map((order) => (
                  <article key={order.id} className="space-y-4 border border-gray-200 bg-paper p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                      <div>
                        <h2 className="font-display text-2xl font-bold">{order.orderNumber}</h2>
                        <p className="mt-1 text-xs text-gray-600">
                          Покупатель: <strong>{order.buyerName}</strong> · {order.buyerPhone} · {order.deliveryCity}
                        </p>
                        {order.authorAge ? (
                          <p className="mt-0.5 text-[11px] text-gray-700">
                            Возраст автора: <strong>{order.authorAge} лет</strong>
                            {order.parentPhone
                              ? ` · Родитель: ${order.parentName || 'представитель'} (${order.parentPhone})`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-lg font-bold">{formatKzt(order.totalKzt)}</p>
                        <p className="text-xs text-gray-600">
                          Оплата: <strong>{paymentStatusLabel(order.paymentStatus)}</strong>
                        </p>
                        <p className="text-xs text-brand-600">{orderStatusLabel(order.fulfillmentStatus)}</p>
                      </div>
                    </div>

                    {order.customDesign ? (
                      <div className="grid gap-4 bg-milk p-4 text-xs md:grid-cols-3">
                        <div>
                          <p className="font-semibold uppercase text-gray-600">Дизайн</p>
                          <p className="mt-1 font-semibold text-ink">{order.customDesign.title}</p>
                          <p className="mt-1 text-gray-600">{order.customDesign.prompt}</p>
                        </div>
                        <div>
                          <p className="font-semibold uppercase text-gray-600">Ткань и детали</p>
                          <p className="mt-1 font-medium">{order.customDesign.fabricName} ({order.customDesign.fabricShade})</p>
                          <p className="mt-0.5 text-gray-600">{order.customDesign.fabricComposition}</p>
                        </div>
                        <div>
                          <p className="font-semibold uppercase text-gray-600">Размеры</p>
                          <p className="mt-1">
                            {order.customDesign.sizing.mode === 'standard'
                              ? `Стандартный: ${order.customDesign.sizing.standardSize}`
                              : order.customDesign.sizing.mode === 'custom'
                                ? 'Индивидуальные мерки указаны'
                                : 'Не указаны — уточнить по телефону'}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    <OrderTimeline status={order.fulfillmentStatus} />

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                      {order.paymentStatus === 'pending_verification' || order.paymentStatus === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => verifyPaymentReceived(order.id)}
                          className="border border-brand-500 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-600 hover:bg-brand-100"
                        >
                          Подтвердить получение перевода Kaspi
                        </button>
                      ) : null}

                      {order.atelierDecision === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => atelierDecideOrder(order.id, 'accepted')}
                            className="bg-ink px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-500"
                          >
                            Принять заказ
                          </button>
                          <input
                            placeholder="Причина отклонения"
                            value={rejectReason[order.id] ?? ''}
                            onChange={(e) => setRejectReason((prev) => ({ ...prev, [order.id]: e.target.value }))}
                            className="border border-gray-200 bg-milk px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => atelierDecideOrder(order.id, 'rejected', rejectReason[order.id] || 'Отклонено')}
                            className="border border-danger px-3 py-1.5 text-xs text-danger"
                          >
                            Отклонить
                          </button>
                        </div>
                      ) : order.atelierDecision === 'rejected' ? (
                        <p className="text-xs text-danger">Отклонён: {order.atelierRejectionReason}</p>
                      ) : (
                        <select
                          aria-label="Статус изготовления"
                          value={order.fulfillmentStatus}
                          onChange={(e) => updateOrderFulfillmentStatus(order.id, e.target.value as OrderLifecycleStatus)}
                          className="border border-ink bg-milk px-3 py-2 text-xs font-medium"
                        >
                          {ORDER_LIFECYCLE_STEPS.map((st) => (
                            <option key={st.key} value={st.key}>{st.label}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </article>
                ))
              )}
            </>
          )}
        </section>
      ) : null}

      {/* TAB 2: PROFILE */}
      {tab === 'profile' ? (
        <section className="mt-6">
          {!activeAtelier ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Сначала зарегистрируйте организацию во вкладке «+ Регистрация ателье».
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 border border-gray-200 bg-paper p-6 text-sm lg:col-span-5">
                <h2 className="font-display text-2xl font-bold">{activeAtelier.name}</h2>
                <p className="text-gray-800">{activeAtelier.description}</p>
                <dl className="divide-y divide-gray-100">
                  <div className="flex justify-between py-2"><dt className="text-gray-600">Рейтинг</dt><dd>{averageRating(activeAtelier.reviews) ?? 'Нет отзывов'}</dd></div>
                  <div className="flex justify-between py-2"><dt className="text-gray-600">Срок пошива</dt><dd>{activeAtelier.turnaroundDays}</dd></div>
                  <div className="flex justify-between py-2"><dt className="text-gray-600">Базовая работа</dt><dd>{formatKzt(activeAtelier.baseTailoringKzt)}</dd></div>
                  <div className="flex justify-between py-2"><dt className="text-gray-600">Kaspi получатель</dt><dd>{activeAtelier.kaspiPhone ?? 'Не указан'}</dd></div>
                  <div className="flex justify-between py-2"><dt className="text-gray-600">Контакты</dt><dd>{activeAtelier.contactPhone} · {activeAtelier.contactEmail}</dd></div>
                </dl>
                <div className="flex gap-3 text-xs">
                  {activeAtelier.instagramUrl ? <a href={activeAtelier.instagramUrl} target="_blank" rel="noreferrer" className="text-brand-600 underline">Instagram ↗</a> : null}
                  {activeAtelier.tiktokUrl ? <a href={activeAtelier.tiktokUrl} target="_blank" rel="noreferrer" className="text-brand-600 underline">TikTok ↗</a> : null}
                </div>
              </div>
              <div className="space-y-4 border border-gray-200 bg-paper p-6 lg:col-span-7">
                <h2 className="font-display text-2xl font-bold">Портфолио работ</h2>
                {activeAtelier.portfolio.length === 0 ? (
                  <p className="text-sm text-gray-600">Фотографии работ пока не загружены.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {activeAtelier.portfolio.map((item, idx) => (
                      <figure key={idx} className="border border-gray-200 bg-milk">
                        <img src={item.image} alt={item.title} className="aspect-[3/4] w-full object-cover" />
                        <figcaption className="p-3 text-sm font-medium">{item.title}</figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 3: REGISTER REAL ATELIER */}
      {tab === 'register' ? (
        <section className="mt-6 max-w-2xl border border-gray-200 bg-paper p-6">
          <h2 className="font-display text-2xl font-bold">Регистрация ателье или производителя</h2>
          <p className="mt-1 text-sm text-gray-600">
            Укажите реальные данные организации и реквизиты Kaspi. Заявка поступает администратору на проверку.
          </p>
          {regSuccess ? <div className="mt-4"><Notice kind="success">{regSuccess}</Notice></div> : null}

          <form onSubmit={handleRegister} className="mt-5 space-y-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-name" className="block font-medium">Название организации *</label>
                <input id="at-name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-type" className="block font-medium">Тип</label>
                <select id="at-type" value={orgType} onChange={(e) => setOrgType(e.target.value as typeof orgType)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5">
                  <option value="atelier">Ателье</option>
                  <option value="manufacturer">Швейное производство</option>
                  <option value="designer">Дизайнер</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="at-desc" className="block font-medium">Описание и специализация *</label>
              <textarea id="at-desc" rows={3} required value={orgDesc} onChange={(e) => setOrgDesc(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="at-city" className="block font-medium">Город</label>
                <input id="at-city" value={orgCity} onChange={(e) => setOrgCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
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

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="at-email" className="block font-medium">Email *</label>
                <input id="at-email" type="email" required value={orgEmail} onChange={(e) => setOrgEmail(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-phone" className="block font-medium">Контактный телефон *</label>
                <input id="at-phone" type="tel" required value={orgPhone} onChange={(e) => setOrgPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-kaspi" className="block font-medium">Номер Kaspi для оплаты</label>
                <input id="at-kaspi" type="tel" value={kaspiPhone} onChange={(e) => setKaspiPhone(e.target.value)} placeholder="+7 (701) ..." className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-ig" className="block font-medium">Instagram</label>
                <input id="at-ig" type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..." className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-tt" className="block font-medium">TikTok</label>
                <input id="at-tt" type="url" value={tiktokUrl} onChange={(e) => setTiktokUrl(e.target.value)} placeholder="https://tiktok.com/@..." className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-port" className="block font-medium">Фото работы (портфолио)</label>
                <input id="at-port" type="file" accept="image/*" onChange={(e) => handleReadFile(e, setPortfolioImage)} className="mt-1 w-full text-xs" />
              </div>
              <div>
                <label htmlFor="at-qr" className="block font-medium">Загрузить Kaspi QR</label>
                <input id="at-qr" type="file" accept="image/*" onChange={(e) => handleReadFile(e, setKaspiQrDataUrl)} className="mt-1 w-full text-xs" />
              </div>
            </div>

            <fieldset>
              <legend className="font-medium">Специализация по изделиям</legend>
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
              Отправить заявку на проверку администратору
            </button>
          </form>
        </section>
      ) : null}
    </main>
  );
}
