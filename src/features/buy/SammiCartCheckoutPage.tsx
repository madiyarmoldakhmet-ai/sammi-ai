import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { OrderTimeline, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt } from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

export function SammiCartCheckoutPage() {
  const cart = usePlatformStore((s) => s.cart);
  const updateCartQty = usePlatformStore((s) => s.updateCartQty);
  const removeFromCart = usePlatformStore((s) => s.removeFromCart);
  const createReadyMadeOrder = usePlatformStore((s) => s.createReadyMadeOrder);
  const markKaspiTransferSent = usePlatformStore((s) => s.markKaspiTransferSent);
  const orders = usePlatformStore((s) => s.orders);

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
    if (buyerPhone.trim().length < 6) return setError('Введите номер телефона для заказа и оплаты через Kaspi.');

    const order = createReadyMadeOrder({
      buyerName: buyerName.trim() || 'Покупатель SAMMI',
      buyerEmail: '—',
      buyerPhone: buyerPhone.trim(),
      deliveryCity: deliveryCity.trim() || 'Алматы',
      deliveryAddress: deliveryAddress.trim() || 'Уточнить по телефону',
      paymentMethod: 'kaspi_qr',
      isGuestOrder: true,
    });
    setCompletedOrderId(order.id);
  }

  if (completedOrder) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-500">Заказ зафиксирован</p>
          <h1 className="font-display text-4xl font-bold">Заказ {completedOrder.orderNumber}</h1>
          <p className="text-sm text-gray-600">
            Телефон покупателя: <strong>{completedOrder.buyerPhone}</strong> · Продавец: <strong>{completedOrder.atelierName}</strong>
          </p>

          <OrderTimeline status={completedOrder.fulfillmentStatus} />

          <div className="space-y-3 border border-gray-200 bg-milk p-5 text-sm">
            <p className="font-semibold">Данные для оплаты через Kaspi</p>
            <p className="text-xl font-bold text-brand-600">{formatKzt(completedOrder.totalKzt)}</p>
            {completedOrder.kaspiQrDataUrl ? (
              <img src={completedOrder.kaspiQrDataUrl} alt="Kaspi QR продавца" className="max-h-52 border border-gray-200 bg-paper p-2" />
            ) : null}
            {completedOrder.kaspiPhone ? (
              <p>Номер получателя Kaspi: <strong>{completedOrder.kaspiPhone}</strong></p>
            ) : (
              <p className="text-xs text-gray-600">Продавец не указал реквизиты Kaspi — свяжитесь с ним для получения QR.</p>
            )}
            <p className="text-xs text-gray-600">
              В комментарии к переводу укажите номер заказа: <strong>{completedOrder.orderNumber}</strong>.
            </p>
          </div>

          {completedOrder.paymentStatus === 'pending' ? (
            <button
              type="button"
              onClick={() => markKaspiTransferSent(completedOrder.id)}
              className="bg-brand-500 px-6 py-3.5 text-sm font-semibold text-paper hover:bg-brand-600"
            >
              Я оплатил(а) через Kaspi — отправить на проверку
            </button>
          ) : (
            <Notice kind="info">
              Статус оплаты: <strong>{paymentStatusLabel(completedOrder.paymentStatus)}</strong>.
            </Notice>
          )}

          <div className="flex flex-wrap gap-3">
            <Link to="/account?tab=orders" className="bg-ink px-6 py-3 text-sm text-paper">Мои заказы</Link>
            <Link to="/buy" className="border border-gray-300 px-6 py-3 text-sm">В каталог BUY</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-gray-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">Корзина BUY</p>
        <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Корзина</h1>
      </div>

      {cart.length === 0 ? (
        <div className="mt-10 border border-gray-200 bg-paper p-12 text-center">
          <p className="font-display text-2xl font-bold">Корзина пуста</p>
          <div className="mt-5 flex justify-center gap-3">
            <Link to="/buy" className="bg-ink px-6 py-3 text-sm text-paper">Перейти в BUY</Link>
            <Link to="/create" className="border border-brand-500 px-6 py-3 text-sm font-semibold text-brand-600">Открыть CREATE</Link>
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
            <form onSubmit={handleCheckout} className="space-y-4 border border-gray-200 bg-paper p-6 text-sm">
              <h2 className="font-display text-2xl font-bold">Оформление через Kaspi</h2>
              {error ? <Notice kind="error">{error}</Notice> : null}
              <div>
                <label htmlFor="c-phone" className="block font-medium">Номер телефона *</label>
                <input id="c-phone" type="tel" autoComplete="tel" required value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="+7 (701) 000-00-00" className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="c-name" className="block font-medium">Имя</label>
                <input id="c-name" autoComplete="name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-city" className="block font-medium">Город</label>
                  <input id="c-city" autoComplete="address-level2" value={deliveryCity} onChange={(e) => setDeliveryCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                </div>
                <div>
                  <label htmlFor="c-addr" className="block font-medium">Адрес</label>
                  <input id="c-addr" autoComplete="street-address" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                </div>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-bold">
                <span>Итого к оплате</span>
                <span>{formatKzt(total)}</span>
              </div>
              <button type="submit" className="w-full bg-brand-500 py-3.5 text-sm font-semibold uppercase tracking-wider text-paper hover:bg-brand-600">
                Получить реквизиты Kaspi
              </button>
            </form>
          </aside>
        </div>
      )}
    </main>
  );
}
