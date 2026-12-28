import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { OrderQrBadge } from '@/features/orders/OrderQrBadge';
import { OrderTimeline, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt, type PaymentMethod } from '@/features/platform/types';
import { useT } from '@/shared/i18n/i18n';
import { Notice } from '@/shared/ui/ui';

export function SammiCartCheckoutPage() {
  const t = useT();
  const cart = usePlatformStore((s) => s.cart);
  const updateCartQty = usePlatformStore((s) => s.updateCartQty);
  const removeFromCart = usePlatformStore((s) => s.removeFromCart);
  const createReadyMadeOrder = usePlatformStore((s) => s.createReadyMadeOrder);
  const markKaspiTransferSent = usePlatformStore((s) => s.markKaspiTransferSent);
  const orders = usePlatformStore((s) => s.orders);

  const [deliveryMode, setDeliveryMode] = useState<'delivery' | 'pickup'>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('kaspi_qr');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('Алматы');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [completedOrderId, setCompletedOrderId] = useState<string | null>(null);

  const total = cart.reduce((sum, item) => sum + item.priceKzt * item.quantity, 0);
  const completedOrder = completedOrderId ? orders.find((o) => o.id === completedOrderId) : null;

  function handleCheckout(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) return setError('Корзина пуста.');
    if (buyerPhone.trim().length < 6) return setError('Введите номер телефона для связи и оплаты.');
    if (deliveryMode === 'delivery' && deliveryAddress.trim().length < 4) {
      return setError('Укажите адрес доставки или выберите «Самовывоз».');
    }

    const order = createReadyMadeOrder({
      buyerName: buyerName.trim() || 'Покупатель SAMMI',
      buyerEmail: '—',
      buyerPhone: buyerPhone.trim(),
      deliveryMode,
      deliveryCity: deliveryCity.trim() || 'Алматы',
      deliveryAddress:
        deliveryMode === 'pickup'
          ? 'Самовывоз (адрес уточняется у продавца)'
          : deliveryAddress.trim(),
      paymentMethod,
      isGuestOrder: true,
    });
    setCompletedOrderId(order.id);
  }

  if (completedOrder) {
    const isPaid = completedOrder.paymentStatus === 'paid';
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-7 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-500">
                BUY · Оформление и оплата заказа
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
                Заказ {completedOrder.orderNumber}
              </h1>
              <p className="mt-1 text-xs text-gray-600">
                Способ получения: <strong>{completedOrder.deliveryMode === 'pickup' ? 'Самовывоз' : 'Доставка'}</strong> ·{' '}
                Телефон: <strong>{completedOrder.buyerPhone}</strong> · Продавец: <strong>{completedOrder.atelierName}</strong>
              </p>
            </div>
            <p className="text-xl font-bold text-ink">{formatKzt(completedOrder.totalKzt)}</p>
          </div>

          <OrderTimeline status={completedOrder.fulfillmentStatus} />

          {/* Payment section: honest Kaspi QR / Kaspi transfer — NEVER auto-confirms without payment! */}
          {!isPaid ? (
            <div className="space-y-3 border border-gray-200 bg-milk p-5 text-sm">
              <p className="font-semibold text-ink">
                Оплата ({paymentMethod === 'kaspi_qr' ? 'Kaspi QR' : 'Kaspi перевод'})
              </p>
              <p className="text-2xl font-bold text-brand-500">{formatKzt(completedOrder.totalKzt)}</p>
              {completedOrder.kaspiQrDataUrl ? (
                <img
                  src={completedOrder.kaspiQrDataUrl}
                  alt="Kaspi QR продавца"
                  className="max-h-52 border border-gray-200 bg-paper p-2"
                />
              ) : null}
              {completedOrder.kaspiPhone ? (
                <p>
                  Номер получателя Kaspi: <strong>{completedOrder.kaspiPhone}</strong>
                </p>
              ) : (
                <p className="text-xs text-gray-600">
                  Продавец уточнит реквизиты Kaspi по вашему номеру {completedOrder.buyerPhone}.
                </p>
              )}
              <p className="text-xs text-gray-600">
                В комментарии к платежу укажите номер заказа: <strong>{completedOrder.orderNumber}</strong>.
                Заказ подтверждается только после фактического подтверждения оплаты.
              </p>
            </div>
          ) : null}

          {completedOrder.paymentStatus === 'pending' ? (
            <button
              type="button"
              onClick={() => markKaspiTransferSent(completedOrder.id)}
              className="w-full bg-brand-500 px-6 py-3.5 text-sm font-semibold text-paper hover:bg-brand-600 sm:w-auto"
            >
              Я оплатил(а) — отправить на проверку платежа
            </button>
          ) : completedOrder.paymentStatus === 'pending_verification' ? (
            <Notice kind="info">
              Статус оплаты: <strong>{paymentStatusLabel(completedOrder.paymentStatus)}</strong>. После подтверждения
              платежа здесь и в истории заказов появится ваш персональный QR-код с уникальным номером заказа.
            </Notice>
          ) : isPaid ? (
            <div className="flex flex-col items-center gap-4 border border-emerald-300 bg-emerald-50/50 p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                ✓ Оплата подтверждена
              </p>
              <OrderQrBadge
                orderNumber={completedOrder.orderNumber}
                publicOrderCode={completedOrder.publicOrderCode}
                qrToken={completedOrder.qrToken}
                subtitle={
                  completedOrder.deliveryMode === 'pickup'
                    ? 'Покажите этот QR-код при самовывозе'
                    : 'Уникальный QR-код вашего заказа'
                }
              />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/account?tab=orders" className="bg-ink px-6 py-3 text-sm text-paper">
              История заказов
            </Link>
            <Link to="/buy" className="border border-gray-300 px-6 py-3 text-sm">
              Вернуться в BUY
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-gray-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">{t('cart_kicker')}</p>
        <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">{t('cart_title')}</h1>
        <p className="mt-1 text-sm text-gray-600">{t('cart_no_reg')}</p>
      </div>

      {cart.length === 0 ? (
        <div className="mt-10 border border-gray-200 bg-paper p-12 text-center">
          <p className="font-display text-2xl font-bold">{t('cart_empty_title')}</p>
          <p className="mt-2 text-sm text-gray-600">{t('cart_empty_desc')}</p>
          <div className="mt-5 flex justify-center gap-3">
            <Link to="/buy" className="bg-ink px-6 py-3 text-sm text-paper">{t('cart_go_buy')}</Link>
            <Link to="/create" className="border border-brand-500 px-6 py-3 text-sm font-semibold text-brand-500">{t('cart_open_create')}</Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-12">
          <section className="lg:col-span-7">
            <ul className="divide-y divide-gray-200 border border-gray-200 bg-paper">
              {cart.map((item) => (
                <li key={item.key} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <img src={item.photo} alt={item.title} className="h-24 w-20 object-cover bg-gray-50" />
                  <div className="flex-1 space-y-1">
                    <p className="text-xs text-gray-600">{item.manufacturerName}</p>
                    <p className="font-medium">{item.title}</p>
                    <p className="text-xs text-gray-600">Размер: {item.size}</p>
                    <p className="text-sm font-semibold">{formatKzt(item.priceKzt)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center border border-gray-200 bg-milk">
                      <button type="button" onClick={() => updateCartQty(item.key, item.quantity - 1)} className="px-3 py-1">−</button>
                      <span className="min-w-8 text-center text-sm">{item.quantity}</span>
                      <button type="button" onClick={() => updateCartQty(item.key, item.quantity + 1)} className="px-3 py-1">+</button>
                    </div>
                    <button type="button" onClick={() => removeFromCart(item.key)} className="text-xs text-danger underline">Удалить</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <aside className="lg:col-span-5">
            <form onSubmit={handleCheckout} className="space-y-5 border border-gray-200 bg-paper p-6 text-sm">
              <h2 className="font-display text-2xl font-bold">{t('cart_checkout_title')}</h2>
              {error ? <Notice kind="error">{error}</Notice> : null}

              {/* Step 1: Pickup vs Delivery */}
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                  {t('cart_step1')}
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('delivery')}
                    className={`border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      deliveryMode === 'delivery'
                        ? 'border-ink bg-ink text-paper'
                        : 'border-gray-200 bg-milk text-ink hover:border-ink'
                    }`}
                  >
                    {t('delivery')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('pickup')}
                    className={`border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      deliveryMode === 'pickup'
                        ? 'border-ink bg-ink text-paper'
                        : 'border-gray-200 bg-milk text-ink hover:border-ink'
                    }`}
                  >
                    {t('pickup')}
                  </button>
                </div>
              </fieldset>

              <div className="space-y-3">
                <div>
                  <label htmlFor="c-phone" className="block text-xs font-semibold">{t('cart_phone')}</label>
                  <input id="c-phone" type="tel" autoComplete="tel" required value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="+7 (701) 000-00-00" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
                </div>
                <div>
                  <label htmlFor="c-name" className="block text-xs font-semibold">{t('cart_name')}</label>
                  <input id="c-name" autoComplete="name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="…" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
                </div>
                {deliveryMode === 'delivery' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="c-city" className="block text-xs font-semibold">{t('cart_city')}</label>
                      <input id="c-city" required autoComplete="address-level2" value={deliveryCity} onChange={(e) => setDeliveryCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                    </div>
                    <div>
                      <label htmlFor="c-addr" className="block text-xs font-semibold">{t('cart_address')}</label>
                      <input id="c-addr" required autoComplete="street-address" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="…" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                    </div>
                  </div>
                ) : (
                  <p className="border border-gray-200 bg-milk px-3.5 py-2.5 text-xs text-gray-700">
                    Самовывоз — после подтверждения оплаты вы получите QR-код с уникальным номером заказа для получения у продавца.
                  </p>
                )}
              </div>

              {/* Step 2: Payment (honest — only actually connected payment methods) */}
              <fieldset className="space-y-2 border-t border-gray-200 pt-4">
                <legend className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                  {t('cart_step2')}
                </legend>
                <div className="space-y-2">
                  <label className={`flex cursor-pointer items-center justify-between border px-3.5 py-2.5 text-xs ${paymentMethod === 'kaspi_qr' ? 'border-brand-500 bg-brand-50 font-semibold text-brand-600' : 'border-gray-200 bg-milk'}`}>
                    <span className="flex items-center gap-2">
                      <input type="radio" name="pay" checked={paymentMethod === 'kaspi_qr'} onChange={() => setPaymentMethod('kaspi_qr')} />
                      Kaspi QR
                    </span>
                    <span className="text-[10px] text-emerald-700">Доступно</span>
                  </label>
                  <label className={`flex cursor-pointer items-center justify-between border px-3.5 py-2.5 text-xs ${paymentMethod === 'kaspi_pay' ? 'border-brand-500 bg-brand-50 font-semibold text-brand-600' : 'border-gray-200 bg-milk'}`}>
                    <span className="flex items-center gap-2">
                      <input type="radio" name="pay" checked={paymentMethod === 'kaspi_pay'} onChange={() => setPaymentMethod('kaspi_pay')} />
                      Kaspi (перевод по номеру)
                    </span>
                    <span className="text-[10px] text-emerald-700">Доступно</span>
                  </label>
                  <div className="flex items-center justify-between border border-dashed border-gray-200 bg-milk/50 px-3.5 py-2 text-xs text-gray-400">
                    <span>Freedom Pay</span>
                    <span className="text-[10px]">Подключается (пока недоступно)</span>
                  </div>
                </div>
              </fieldset>

              <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-bold">
                <span>{t('cart_total')}</span>
                <span>{formatKzt(total)}</span>
              </div>
              <button type="submit" className="w-full bg-brand-500 py-3.5 text-sm font-semibold uppercase tracking-wider text-paper hover:bg-brand-600">
                {t('cart_pay_btn')}
              </button>
            </form>
          </aside>
        </div>
      )}
    </main>
  );
}
