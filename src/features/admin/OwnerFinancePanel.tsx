import { useMemo, useState, type FormEvent } from 'react';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt } from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

type PeriodPreset = 'day' | 'week' | 'month' | 'all' | 'custom';

export function OwnerFinancePanel() {
  const commissions = usePlatformStore((s) => s.commissions);
  const placementFees = usePlatformStore((s) => s.placementFees);
  const orders = usePlatformStore((s) => s.orders);
  const adminMarkCommissionPaidRemote = usePlatformStore((s) => s.adminMarkCommissionPaidRemote);
  const adminAddPlacementFeeRemote = usePlatformStore((s) => s.adminAddPlacementFeeRemote);

  const [period, setPeriod] = useState<PeriodPreset>('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add placement fee form (separate revenue stream from 10% sales commission)
  const [feePartnerName, setFeePartnerName] = useState('');
  const [feePlan, setFeePlan] = useState<'free' | 'paid' | 'subscription' | 'promo'>('subscription');
  const [feeAmount, setFeeAmount] = useState('15000');
  const [feePeriod, setFeePeriod] = useState('Месяц');

  const { fromTs, toTs } = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    if (period === 'day') return { fromTs: now - dayMs, toTs: now + 60_000 };
    if (period === 'week') return { fromTs: now - 7 * dayMs, toTs: now + 60_000 };
    if (period === 'month') return { fromTs: now - 30 * dayMs, toTs: now + 60_000 };
    if (period === 'custom') {
      const f = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : 0;
      const t = dateTo ? new Date(`${dateTo}T23:59:59`).getTime() : now + 60_000;
      return { fromTs: f, toTs: t };
    }
    return { fromTs: 0, toTs: now + 60_000 };
  }, [period, dateFrom, dateTo]);

  const inRange = (iso: string) => {
    const ts = new Date(iso).getTime();
    return Number.isFinite(ts) && ts >= fromTs && ts <= toTs;
  };

  const rangeCommissions = useMemo(() => commissions.filter((c) => inRange(c.createdAt)), [commissions, fromTs, toTs]);
  const rangeOrders = useMemo(() => orders.filter((o) => inRange(o.createdAt)), [orders, fromTs, toTs]);
  const rangeFees = useMemo(() => placementFees.filter((f) => inRange(f.createdAt)), [placementFees, fromTs, toTs]);

  const paidSalesKzt = rangeOrders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((s, o) => s + o.totalKzt, 0);
  const refundedKzt = rangeOrders
    .filter((o) => o.paymentStatus === 'refunded')
    .reduce((s, o) => s + o.totalKzt, 0);

  const accruedCommissionKzt = rangeCommissions
    .filter((c) => c.status === 'accrued')
    .reduce((s, c) => s + c.commissionKzt, 0);
  const receivedCommissionKzt = rangeCommissions
    .filter((c) => c.status === 'paid')
    .reduce((s, c) => s + c.commissionKzt, 0);
  const totalCommissionKzt = accruedCommissionKzt + receivedCommissionKzt;
  const placementRevenueKzt = rangeFees
    .filter((f) => f.status === 'paid')
    .reduce((s, f) => s + f.amountKzt, 0);

  // Per-partner breakdown
  const partnerSummary = useMemo(() => {
    const map = new Map<string, { name: string; sales: number; orders: number; commission: number }>();
    for (const o of rangeOrders) {
      if (o.paymentStatus !== 'paid') continue;
      const key = o.atelierName || o.atelierId;
      const cur = map.get(key) ?? { name: key, sales: 0, orders: 0, commission: 0 };
      cur.sales += o.totalKzt;
      cur.orders += 1;
      cur.commission += Math.round(o.totalKzt * 0.1);
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.sales - a.sales);
  }, [rangeOrders]);

  async function handleAddFee(e: FormEvent) {
    e.preventDefault();
    if (!feePartnerName.trim()) return;
    setBusyId('add-fee');
    try {
      await adminAddPlacementFeeRemote({
        partnerId: `partner-${Date.now().toString(36)}`,
        partnerName: feePartnerName.trim(),
        plan: feePlan,
        amountKzt: Number(feeAmount) || 0,
        status: 'paid',
        periodLabel: feePeriod.trim() || 'Месяц',
      });
      setFeePartnerName('');
      setNotice('Плата за размещение зафиксирована отдельно от комиссий с продаж.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="mt-6 space-y-6">
      {/* Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-gray-200 bg-paper p-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'day', label: 'День' },
              { id: 'week', label: 'Неделя' },
              { id: 'month', label: 'Месяц' },
              { id: 'all', label: 'Всё время' },
              { id: 'custom', label: 'Диапазон дат' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`border px-3 py-1.5 font-semibold ${
                period === p.id ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk text-ink'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {period === 'custom' ? (
          <div className="flex items-center gap-2">
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border border-gray-200 bg-milk px-2 py-1" />
            <span>—</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border border-gray-200 bg-milk px-2 py-1" />
          </div>
        ) : null}
      </div>

      {notice ? <Notice kind="success">{notice}</Notice> : null}

      {/* Financial KPIs (strictly separated from visitor traffic stats) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Общая сумма продаж</p>
          <p className="mt-2 font-display text-3xl font-bold">{formatKzt(paidSalesKzt)}</p>
          <p className="mt-1 text-xs text-danger">Возвраты: {formatKzt(refundedKzt)}</p>
        </div>
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Комиссия SAMMI (10%)</p>
          <p className="mt-2 font-display text-3xl font-bold text-brand-500">{formatKzt(totalCommissionKzt)}</p>
          <p className="mt-1 text-xs text-gray-600">Получено: {formatKzt(receivedCommissionKzt)}</p>
        </div>
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Ожидаемые выплаты комиссий</p>
          <p className="mt-2 font-display text-3xl font-bold">{formatKzt(accruedCommissionKzt)}</p>
          <p className="mt-1 text-xs text-gray-500">Начислено по подтверждённым продажам</p>
        </div>
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Плата за размещение / Подписки</p>
          <p className="mt-2 font-display text-3xl font-bold">{formatKzt(placementRevenueKzt)}</p>
          <p className="mt-1 text-xs text-gray-500">Учитывается отдельно от 10% комиссии</p>
        </div>
      </div>

      {/* Per-Partner Sales Breakdown */}
      <div className="border border-gray-200 bg-paper p-5">
        <h2 className="font-display text-2xl font-bold">Продажи и комиссии по партнёрам</h2>
        {partnerSummary.length === 0 ? (
          <p className="mt-3 text-xs text-gray-600">Подтверждённых продаж за выбранный период нет.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-gray-200 bg-milk uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2">Партнёр</th>
                  <th className="px-3 py-2">Заказов</th>
                  <th className="px-3 py-2">Оборот</th>
                  <th className="px-3 py-2">Комиссия SAMMI (10%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {partnerSummary.map((p) => (
                  <tr key={p.name}>
                    <td className="px-3 py-2 font-semibold">{p.name}</td>
                    <td className="px-3 py-2">{p.orders}</td>
                    <td className="px-3 py-2">{formatKzt(p.sales)}</td>
                    <td className="px-3 py-2 font-semibold text-brand-500">{formatKzt(p.commission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Commission Ledger */}
      <div className="border border-gray-200 bg-paper p-5">
        <h2 className="font-display text-2xl font-bold">История начислений 10% комиссии ({rangeCommissions.length})</h2>
        {rangeCommissions.length === 0 ? (
          <p className="mt-3 text-xs text-gray-600">Начислений за выбранный период пока нет.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-gray-200 bg-milk uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2">Заказ</th>
                  <th className="px-3 py-2">Партнёр</th>
                  <th className="px-3 py-2">Сумма заказа</th>
                  <th className="px-3 py-2">Комиссия (10%)</th>
                  <th className="px-3 py-2">Статус</th>
                  <th className="px-3 py-2">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rangeCommissions.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 font-mono">{c.publicOrderCode || c.orderNumber}</td>
                    <td className="px-3 py-2 font-medium">{c.partnerName}</td>
                    <td className="px-3 py-2">{formatKzt(c.orderTotalKzt)}</td>
                    <td className="px-3 py-2 font-bold text-brand-500">{formatKzt(c.commissionKzt)}</td>
                    <td className="px-3 py-2">
                      {c.status === 'paid' ? 'Получена' : c.status === 'reversed' ? 'Сторнирована (возврат)' : 'Начислена (ожидается)'}
                    </td>
                    <td className="px-3 py-2">
                      {c.status === 'accrued' ? (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={async () => {
                            setBusyId(c.id);
                            try {
                              await adminMarkCommissionPaidRemote(c.id);
                              setNotice(`Комиссия по заказу ${c.publicOrderCode || c.orderNumber} отмечена полученной.`);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="text-brand-600 underline font-semibold"
                        >
                          Отметить полученной
                        </button>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Separate Partner Placement & Subscription Accounting */}
      <form onSubmit={(e) => void handleAddFee(e)} className="space-y-3 border border-gray-200 bg-paper p-5 text-xs">
        <h2 className="font-display text-xl font-bold">Учёт платы за размещение и подписки партнёров</h2>
        <div className="grid gap-3 sm:grid-cols-4">
          <input required placeholder="Название магазина / ателье" value={feePartnerName} onChange={(e) => setFeePartnerName(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2" />
          <select value={feePlan} onChange={(e) => setFeePlan(e.target.value as typeof feePlan)} className="border border-gray-200 bg-milk px-3 py-2">
            <option value="free">Бесплатное базовое</option>
            <option value="paid">Платное размещение</option>
            <option value="subscription">Подписка партнёра</option>
            <option value="promo">Продвижение</option>
          </select>
          <input type="number" min={0} placeholder="Сумма (₸)" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2" />
          <input placeholder="Период (напр. Январь 2027)" value={feePeriod} onChange={(e) => setFeePeriod(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2" />
        </div>
        <button type="submit" disabled={busyId === 'add-fee'} className="bg-ink px-5 py-2 font-semibold uppercase tracking-wider text-paper hover:bg-brand-500">
          + Зафиксировать оплату размещения
        </button>
      </form>
    </section>
  );
}
