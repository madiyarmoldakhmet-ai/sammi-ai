import { Link } from 'react-router-dom';

/**
 * Deterministic visual QR-style order pass badge containing the unique SAMMI public order code & protected link.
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
  const displayCode = publicOrderCode || orderNumber;
  const seedKey = qrToken || orderNumber;
  // Deterministic 21x21 matrix with standard QR finder patterns in 3 corners + hash-seeded data modules
  const size = 21;
  const cells: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  function drawFinder(r0: number, c0: number) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        cells[r0 + r]![c0 + c] = border || inner;
      }
    }
  }
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let seed = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    seed ^= seedKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTL = r < 8 && c < 8;
      const inTR = r < 8 && c >= size - 8;
      const inBL = r >= size - 8 && c < 8;
      if (inTL || inTR || inBL) continue;
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      cells[r]![c] = (seed & 1) === 1;
    }
  }

  return (
    <div className="inline-flex flex-col items-center border border-ink/20 bg-paper p-4 text-center">
      <svg
        width="136"
        height="136"
        viewBox={`0 0 ${size + 2} ${size + 2}`}
        role="img"
        aria-label={`QR-код заказа ${displayCode}`}
        className="bg-white"
      >
        <rect width={size + 2} height={size + 2} fill="#FFFFFF" />
        {cells.map((row, r) =>
          row.map((on, c) =>
            on ? <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width="1" height="1" fill="#14110F" /> : null,
          ),
        )}
      </svg>
      <p className="mt-2 font-mono text-sm font-bold tracking-wider text-ink">{displayCode}</p>
      {subtitle ? <p className="mt-0.5 text-[11px] text-gray-600">{subtitle}</p> : null}
      {qrToken ? (
        <Link to={`/order/${qrToken}`} className="mt-1.5 text-[11px] font-semibold text-brand-500 underline">
          Защищённая страница заказа →
        </Link>
      ) : null}
    </div>
  );
}
