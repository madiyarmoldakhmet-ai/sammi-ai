import { useMemo } from 'react';
import QRCode from 'qrcode';
import { Link } from 'react-router-dom';
import { useT } from '@/shared/i18n/i18n';

/**
 * Real scannable ISO/IEC 18004 QR code order pass badge containing the protected SAMMI order link.
 * Shown ONLY after payment confirmation (or in order history for confirmed paid orders).
 */
export function OrderQrBadge({
  orderNumber,
  publicOrderCode,
  qrToken,
  subtitle,
}: {
  orderNumber: string;
  publicOrderCode?: string;
  qrToken?: string;
  subtitle?: string;
}) {
  const t = useT();
  const displayCode = publicOrderCode || orderNumber;

  const { size, modules } = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://sammi-fashion-tech.web.app';
    const payload = qrToken ? `${origin}/order/${qrToken}` : `SAMMI:${displayCode}`;
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    return { size: qr.modules.size, modules: qr.modules };
  }, [displayCode, qrToken]);

  const rects: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules.get(r, c)) {
        rects.push({ x: c + 2, y: r + 2 });
      }
    }
  }

  return (
    <div className="inline-flex flex-col items-center border border-ink/20 bg-paper p-4 text-center">
      <svg
        width="148"
        height="148"
        viewBox={`0 0 ${size + 4} ${size + 4}`}
        role="img"
        aria-label={`QR-код заказа ${displayCode}`}
        className="bg-white"
      >
        <rect width={size + 4} height={size + 4} fill="#FFFFFF" />
        {rects.map((pt) => (
          <rect key={`${pt.x}-${pt.y}`} x={pt.x} y={pt.y} width="1" height="1" fill="#14110F" />
        ))}
      </svg>
      <p className="mt-2 font-mono text-sm font-bold tracking-wider text-ink">{displayCode}</p>
      {subtitle ? <p className="mt-0.5 text-[11px] text-gray-600">{subtitle}</p> : null}
      {qrToken ? (
        <Link to={`/order/${qrToken}`} className="mt-1.5 text-[11px] font-semibold text-brand-500 underline">
          {t('qr_protected_link')}
        </Link>
      ) : null}
    </div>
  );
}
