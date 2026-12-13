import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { OrderTimeline } from '@/features/orders/OrderTimeline';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt, type PaymentMethod } from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

export function SammiCartCheckoutPage() {
  const cart = usePlatformStore((s) => s.cart);
  const updateCartQty = usePlatformStore((s) => s.updateCartQty);
  const removeFromCart = usePlatformStore((s) => s.removeFromCart);
  const createReadyMadeOrder = usePlatformStore((s) => s.createReadyMadeOrder);
  const confirmDemoPayment = usePlatformStore((s) => s.confirmDemoPayment);
  const orders = usePlatformStore((s) => s.orders);

  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('Алматы');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('kaspi_qr');
  const [error, setError] = useState<string | null>(null);
  const [completedOrderId, setCompletedOrderId] = useState<string | null>(null);

  const subtotal = cart.reduce((sum, item) => sum + item.priceKzt * item.quantity, 0);
  const delivery = subtotal >= 50000 || subtotal === 0 ? 0 : 2500;
  const total = subtotal + delivery;

  const completedOrder = completedOrderId ? orders.find((o) => o.id === completedOrderId) : null;

  function handleCheckout(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) {
      setError('Корзина пуста.');
      return;
    }
    if (!buyerName.trim() || !buyerPhone.trim() || !deliveryCity.trim() || !deliveryAddress.trim()) {
      setError('Укажите имя, телефон, город и адрес доставки.');
      return;
    }
    const order = createReadyMadeOrder({
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim() || 'guest@sammi.kz',
      buyerPhone: buyerPhone.trim(),
      deliveryCity: deliveryCity.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryNotes: deliveryNotes.trim() || undefined,
      paymentMethod,
      isGuestOrder: true,
    });
    setCompletedOrderId(order.id);
  }

  if (completedOrder) {
    const isPaid = completedOrder.paymentStatus === 'paid';
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-500">
            Заказ оформлен без регистрации
          </p>
          <h1 className="font-display text-4xl font-bold">Заказ {completedOrder.orderNumber}</h1>
          <p className="text-sm text-gray-600">
            Получатель: <strong>{completedOrder.buyerName}</strong> · {completedOrder.deliveryCity}, {completedOrder.deliveryAddress}
          </p>

          <OrderTimeline status={completedOrder.fulfillmentStatus} />

          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-gray-200 py-4 text-sm">
            <span>Сумма заказа: <strong className="text-lg">{formatKzt(completedOrder.totalKzt)}</strong></span>
            <span>Статус оплаты: <strong>{isPaid ? 'Оплачено' : 'Ожидает оплаты'}</strong></span>
          </div>

          {!isPaid ? (
            <div className="space-y-3 border border-brand-500/30 bg-brand-50/50 p-5">
              <p className="text-sm font-semibold">Оплата через Kaspi ({paymentMethod === 'kaspi_qr' ? 'Kaspi QR' : paymentMethod === 'kaspi_pay' ? 'Kaspi Pay' : 'Карта'})</p>
              <p className="text-xs text-gray-600">
                Платёж привязан к заказу {completedOrder.orderNumber}. Подтвердите тестовую транзакцию для проверки полного цикла заказа.
              </p>
              <button
                type="button"
                onClick={() => confirmDemoPayment(completedOrder.id)}
                className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600"
              >
                Оплатить через Kaspi · {formatKzt(completedOrder.totalKzt)}
              </button>
            </div>
          ) : (
            <Notice kind="success">Оплата успешно подтверждена и привязана к заказу {completedOrder.orderNumber}.</Notice>
          )}

          <div className="flex flex-wrap gap-3">
            <Link to="/account?tab=orders" className="bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-brand-500">
              История заказов
            </Link>
            <Link to="/buy" className="border border-gray-300 px-6 py-3 text-sm font-medium hover:border-ink">
              Продолжить покупки
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-gray-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">Корзина и оформление</p>
        <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Корзина</h1>
        <p className="mt-2 text-sm text-gray-600">
          Оформление готовой одежды доступно без обязательной регистрации. Бесплатная доставка по РК от 50 000 ₸.
        </p>
      </div>

      {cart.length === 0 ? (
        <div className="mt-10 border border-gray-200 bg-paper p-12 text-center">
          <p className="font-display text-2xl font-bold">Корзина пока пуста</p>
          <p className="mt-2 text-sm text-gray-600">Выберите готовые вещи в разделе BUY или создайте своё изделие в CREATE.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/buy" className="bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-brand-500">
              Перейти в BUY
            </Link>
            <Link to="/create" className="border border-brand-500 px-6 py-3 text-sm font-semibold text-brand-600 hover:bg-brand-50">
              Открыть CREATE
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-12">
          {/* Cart lines */}
          <section className="space-y-4 lg:col-span-7">
            <ul className="divide-y divide-gray-200 border border-gray-200 bg-paper">
              {cart.map((item) => (
                <li key={item.key} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <img src={item.photo} alt={item.title} className="h-28 w-22 shrink-0 object-cover bg-gray-50" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs text-gray-600">{item.manufacturerName}</p>
                    <Link to={`/buy/product/${item.productId}`} className="font-medium text-ink hover:text-brand-500">
                      {item.title}
                    </Link>
                    <p className="text-xs text-gray-600">Размер: {item.size} · Цвет: {item.color}</p>
                    <p className="text-sm font-semibold">{formatKzt(item.priceKzt)}</p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <div className="flex items-center border border-gray-200 bg-milk">
                      <button type="button" onClick={() => updateCartQty(item.key, item.quantity - 1)} className="px-3 py-1.5">−</button>
                      <span className="min-w-8 text-center text-sm">{item.quantity}</span>
                      <button type="button" onClick={() => updateCartQty(item.key, item.quantity + 1)} className="px-3 py-1.5">+</button>
                    </div>
                    <p className="text-sm font-semibold">{formatKzt(item.priceKzt * item.quantity)}</p>
                    <button type="button" onClick={() => removeFromCart(item.key)} className="text-xs text-gray-600 underline underline-offset-4 hover:text-danger">
                      Удалить
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Guest checkout form */}
          <aside className="lg:col-span-5">
            <form onSubmit={handleCheckout} className="space-y-5 border border-gray-200 bg-paper p-6">
              <h2 className="font-display text-2xl font-bold">Оформление заказа</h2>
              {error ? <Notice kind="error">{error}</Notice> : null}

              <div className="space-y-3 text-sm">
                <div>
                  <label htmlFor="chk-name" className="block font-medium">Имя и фамилия</label>
                  <input id="chk-name" name="name" autoComplete="name" required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="Алина Нурланова" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 outline-none focus:border-ink" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="chk-phone" className="block font-medium">Телефон</label>
                    <input id="chk-phone" name="tel" type="tel" autoComplete="tel" required value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="+7 (701) 000-00-00" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 outline-none focus:border-ink" />
                  </div>
                  <div>
                    <label htmlFor="chk-email" className="block font-medium">Email (для чека)</label>
                    <input id="chk-email" name="email" type="email" autoComplete="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} placeholder="name@example.kz" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 outline-none focus:border-ink" />
                  </div>
                </div>
                <div>
                  <label htmlFor="chk-city" className="block font-medium">Город</label>
                  <input id="chk-city" name="city" autoComplete="address-level2" required value={deliveryCity} onChange={(e) => setDeliveryCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 outline-none focus:border-ink" />
                </div>
                <div>
                  <label htmlFor="chk-addr" className="block font-medium">Адрес доставки</label>
                  <textarea id="chk-addr" name="address" rows={2} autoComplete="street-address" required value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Улица, дом, квартира" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 outline-none focus:border-ink" />
                </div>
                <div>
                  <label htmlFor="chk-note" className="block font-medium">Комментарий курьеру</label>
                  <input id="chk-note" value={deliveryNotes} onChange={(e) => setDeliveryNotes(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5 outline-none focus:border-ink" />
                </div>
              </div>

              <fieldset className="space-y-2 border-t border-gray-100 pt-4">
                <legend className="text-sm font-semibold">Способ оплаты</legend>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'kaspi_qr', label: 'Kaspi QR' },
                    { id: 'kaspi_pay', label: 'Kaspi Pay' },
                    { id: 'card', label: 'Карта' },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id as PaymentMethod)}
                      className={`border py-2 text-xs font-semibold ${
                        paymentMethod === pm.id ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <dl className="space-y-2 border-t border-gray-200 pt-4 text-sm">
                <div className="flex justify-between text-gray-600">
                  <dt>Товары</dt>
                  <dd>{formatKzt(subtotal)}</dd>
                </div>
                <div className="flex justify-between text-gray-600">
                  <dt>Доставка</dt>
                  <dd>{delivery === 0 ? 'Бесплатно' : formatKzt(delivery)}</dd>
                </div>
                <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-semibold">
                  <dt>Итого</dt>
                  <dd>{formatKzt(total)}</dd>
                </div>
              </dl>

              <button
                type="submit"
                className="w-full bg-brand-500 py-4 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600"
              >
                Оформить и перейти к оплате · {formatKzt(total)}
              </button>
            </form>
          </aside>
        </div>
      )}
    </main>
  );
}
