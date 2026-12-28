import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { OrderTimeline, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { fetchProtectedOrderByQrToken, type ProtectedQrOrderView } from '@/features/platform/platformApi';
import { formatKzt, type OrderLifecycleStatus } from '@/features/platform/types';

/**
 * Protected QR order verification & tracking page (/order/:qrToken).
 * Security: NEVER exposes buyer PII (name, phone, address).
 * Confirms partner ownership, public order code (e.g. A-864), payment confirmation status, and fulfillment progress.
 */
export function ProtectedOrderPage() {
  const { qrToken = '' } = useParams();
  const [order, setOrder] = useState<ProtectedQrOrderView | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void fetchProtectedOrderByQrToken(qrToken).then((res) => {
      if (!alive) return;
      setOrder(res);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [qrToken]);

  if (loading) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-gray-600">
        Проверка защищённого QR-кода заказа…
      </main>
    );
  }

  if (!order) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold">Заказ не найден</h1>
        <p className="mt-2 text-sm text-gray-600">
          Проверьте ссылку из QR-кода или номер заказа.
        </p>
        <Link to="/" className="mt-6 inline-block bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper">
          На главную SAMMI
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="space-y-6 border border-gray-200 bg-paper p-7 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              Защищённая карточка заказа SAMMI
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold">{order.publicOrderCode}</h1>
            <p className="mt-1 font-mono text-xs text-gray-500">{order.orderNumber}</p>
          </div>
          <span
            className={`px-3 py-1 text-xs font-semibold ${
              order.isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
            }`}
          >
            {order.isPaid ? '✓ Оплата подтверждена' : paymentStatusLabel(order.paymentStatus)}
          </span>
        </div>

        <dl className="divide-y divide-gray-100 text-sm">
          <div className="flex justify-between py-2.5">
            <dt className="text-gray-600">Партнёр (магазин / ателье)</dt>
            <dd className="font-semibold text-ink">{order.partnerName}</dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-gray-600">Направление</dt>
            <dd className="font-medium">{order.orderType === 'custom_design' ? 'CREATE · Индивидуальный пошив' : 'BUY · Готовая одежда'}</dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-gray-600">Сумма заказа</dt>
            <dd className="font-bold text-ink">{formatKzt(order.totalKzt)}</dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-gray-600">Заказ завершён</dt>
            <dd className="font-semibold">{order.isCompleted ? 'Да (получен)' : 'В процессе'}</dd>
          </div>
        </dl>

        <OrderTimeline status={order.fulfillmentStatus as OrderLifecycleStatus} />

        <p className="border-t border-gray-100 pt-3 text-[11px] text-gray-500">
          Личные данные покупателя скрыты в целях безопасности. QR-код служит идентификатором заказа и не заменяет подтверждение оплаты.
        </p>
      </div>
    </main>
  );
}
