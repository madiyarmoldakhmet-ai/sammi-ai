import { ORDER_LIFECYCLE_STEPS, type OrderLifecycleStatus } from '@/features/platform/types';

export function OrderTimeline({ status }: { status: OrderLifecycleStatus }) {
  const activeIdx = ORDER_LIFECYCLE_STEPS.findIndex((s) => s.key === status);

  return (
    <ol aria-label="Статус изготовления и доставки" className="grid grid-cols-2 gap-2 sm:grid-cols-7">
      {ORDER_LIFECYCLE_STEPS.map((step, idx) => {
        const isDone = idx <= activeIdx;
        const isCurrent = idx === activeIdx;
        return (
          <li
            key={step.key}
            className={`min-w-0 border px-2 py-2 text-[11px] transition-colors ${
              isCurrent
                ? 'border-brand-500 bg-brand-50 font-semibold text-brand-600'
                : isDone
                  ? 'border-ink/40 bg-paper text-ink'
                  : 'border-gray-200 bg-milk text-gray-400'
            }`}
          >
            <span className="block text-[10px] uppercase tracking-wider opacity-75">
              {idx + 1}.
            </span>
            <span className="mt-0.5 block break-words leading-tight">{step.shortLabel}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function orderStatusLabel(status: OrderLifecycleStatus): string {
  return ORDER_LIFECYCLE_STEPS.find((s) => s.key === status)?.label ?? status;
}

export function paymentStatusLabel(status: string): string {
  switch (status) {
    case 'paid':
      return 'Оплата подтверждена';
    case 'pending_verification':
      return 'Ожидает проверки перевода';
    case 'pending':
      return 'Ожидает оплаты';
    case 'refunded':
      return 'Возврат';
    default:
      return 'Не оплачен';
  }
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case 'kaspi_qr':
      return 'Kaspi QR / Перевод';
    case 'kaspi_pay':
      return 'Kaspi Pay';
    case 'card':
      return 'Банковская карта';
    default:
      return 'Счёт на оплату';
  }
}
